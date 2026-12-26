use rusqlite::{
    Connection,
    hooks::{Action, AuthAction, AuthContext, Authorization},
    params_from_iter,
    types::Value as SqlValue,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};
use tauri::{AppHandle, Manager, State};

// Drizzle issues BEGIN, individual statements and COMMIT as separate calls.
#[derive(Default)]
pub struct Database(Mutex<Option<Cache>>);

struct Cache {
    connection: Connection,
    changed: Arc<AtomicBool>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbInfo {
    database_path: PathBuf,
    applied: Vec<String>,
}

#[derive(Deserialize)]
pub struct Migration {
    tag: String,
    sql: String,
}

#[derive(Serialize)]
pub struct QueryResult {
    rows: Vec<Vec<Value>>,
    changed: bool,
}

#[derive(Deserialize)]
#[serde(untagged)]
pub enum Param {
    Integer(i64),
    Real(f64),
    Text(String),
    Boolean(bool),
    Null,
}

impl From<Param> for SqlValue {
    fn from(param: Param) -> Self {
        match param {
            Param::Integer(i) => i.into(),
            Param::Real(r) => r.into(),
            Param::Text(s) => s.into(),
            Param::Boolean(b) => b.into(),
            Param::Null => Self::Null,
        }
    }
}

impl Cache {
    fn open(path: &Path) -> rusqlite::Result<Self> {
        let connection = Connection::open(path)?;
        connection.execute_batch(
            "PRAGMA journal_mode=WAL;
             PRAGMA synchronous=NORMAL;
             PRAGMA foreign_keys=OFF;
             PRAGMA mmap_size=268435456;
             CREATE TABLE IF NOT EXISTS __migrations (tag TEXT PRIMARY KEY);",
        )?;
        // Renderer SQL can only access this cache. ATTACH and VACUUM INTO
        // would otherwise let it name other files on the host.
        connection.authorizer(Some(|ctx: AuthContext<'_>| match ctx.action {
            AuthAction::Attach { .. } | AuthAction::Unknown { .. } => Authorization::Deny,
            _ => Authorization::Allow,
        }));

        let changed = Arc::new(AtomicBool::new(false));
        let flag = changed.clone();
        connection.update_hook(Some(move |action, _: &str, table: &str, _| {
            if action == Action::SQLITE_INSERT && table == "__change_log" {
                flag.store(true, Ordering::Relaxed);
            }
        }));
        Ok(Self {
            connection,
            changed,
        })
    }

    fn applied(&self) -> rusqlite::Result<Vec<String>> {
        self.connection
            .prepare("SELECT tag FROM __migrations ORDER BY rowid")?
            .query_map([], |row| row.get(0))?
            .collect()
    }

    fn migrate(&mut self, migrations: Vec<Migration>, setup: &str) -> rusqlite::Result<()> {
        let tx = self.connection.transaction()?;
        for migration in migrations {
            tx.execute_batch(&migration.sql)?;
            tx.execute("INSERT INTO __migrations VALUES (?)", [migration.tag])?;
        }
        tx.execute_batch(setup)?;
        tx.commit()
    }

    fn execute(&self, sql: &str, params: Vec<Param>, first: bool) -> rusqlite::Result<QueryResult> {
        let mut stmt = self.connection.prepare_cached(sql)?;
        let columns = stmt.column_count();
        let mut rows = Vec::new();
        let mut cursor = stmt.query(params_from_iter(params.into_iter().map(SqlValue::from)))?;
        while let Some(row) = cursor.next()? {
            // Drizzle maps by position, including columns with duplicate names.
            let mut values = Vec::with_capacity(columns);
            for i in 0..columns {
                values.push(match row.get::<_, SqlValue>(i)? {
                    SqlValue::Null => Value::Null,
                    SqlValue::Integer(n) => n.into(),
                    SqlValue::Real(n) => n.into(),
                    SqlValue::Text(s) => s.into(),
                    SqlValue::Blob(bytes) => bytes.into(),
                });
            }
            rows.push(values);
            if first {
                break;
            }
        }
        drop(cursor);
        // Let BaseDb drain the shared change log only after the transaction ends.
        let changed =
            self.connection.is_autocommit() && self.changed.swap(false, Ordering::Relaxed);
        Ok(QueryResult { rows, changed })
    }
}

impl Database {
    fn with_cache<T>(
        &self,
        f: impl FnOnce(&mut Cache) -> rusqlite::Result<T>,
    ) -> Result<T, String> {
        let mut state = self.0.lock().map_err(|e| e.to_string())?;
        f(state.as_mut().ok_or("Database is not open")?).map_err(|e| e.to_string())
    }
}

fn cache_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(if cfg!(debug_assertions) {
        "tlon-dev.sqlite"
    } else {
        "tlon.sqlite"
    }))
}

#[tauri::command(async)]
pub fn db_init(app: AppHandle, db: State<'_, Database>) -> Result<DbInfo, String> {
    let database_path = cache_path(&app)?;
    let mut state = db.0.lock().map_err(|e| e.to_string())?;
    // A webview reload can leave an unfinished transaction on the old handle.
    *state = None;
    let cache = Cache::open(&database_path).map_err(|e| e.to_string())?;
    let applied = cache.applied().map_err(|e| e.to_string())?;
    *state = Some(cache);
    Ok(DbInfo {
        database_path,
        applied,
    })
}

#[tauri::command(async)]
pub fn db_execute(
    db: State<'_, Database>,
    sql: String,
    params: Vec<Param>,
    first: bool,
) -> Result<QueryResult, String> {
    db.with_cache(|cache| cache.execute(&sql, params, first))
}

#[tauri::command(async)]
pub fn db_migrate(
    db: State<'_, Database>,
    migrations: Vec<Migration>,
    setup: String,
) -> Result<(), String> {
    db.with_cache(|cache| cache.migrate(migrations, &setup))
}

#[tauri::command(async)]
pub fn db_purge(app: AppHandle, db: State<'_, Database>) -> Result<(), String> {
    let path = cache_path(&app)?;
    let mut state = db.0.lock().map_err(|e| e.to_string())?;
    *state = None;
    for file in [
        path.with_extension("sqlite-wal"),
        path.with_extension("sqlite-shm"),
        path,
    ] {
        match fs::remove_file(file) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e.to_string()),
            _ => {}
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn binds_parameters_and_preserves_duplicate_column_names() -> rusqlite::Result<()> {
        let db = Cache::open(Path::new(":memory:"))?;
        let params = serde_json::from_value(json!(["~zod", null, 3.5, true, 123])).unwrap();
        let result = db.execute(
            "SELECT ? AS id, ? AS id, ?, ?, ? UNION ALL SELECT 1,2,3,4,5",
            params,
            true,
        )?;
        assert_eq!(json!(result.rows), json!([["~zod", null, 3.5, 1, 123]]));
        Ok(())
    }

    #[test]
    fn migration_is_atomic_and_log_drains_after_commit() -> rusqlite::Result<()> {
        let mut db = Cache::open(Path::new(":memory:"))?;
        let migration = || Migration {
            tag: "0000_test".into(),
            sql: "CREATE TABLE posts(id TEXT);--> statement-breakpoint
                  CREATE TABLE __change_log(id TEXT);"
                .into(),
        };
        assert!(db.migrate(vec![migration()], "INVALID").is_err());
        assert!(db.applied()?.is_empty());
        db.migrate(
            vec![migration()],
            "CREATE TRIGGER on_post AFTER INSERT ON posts BEGIN
               INSERT INTO __change_log VALUES (NEW.id);
             END;",
        )?;
        assert_eq!(db.applied()?, ["0000_test"]);

        let run = |sql| db.execute(sql, vec![], false);
        run("BEGIN")?;
        assert!(!run("INSERT INTO posts VALUES ('a'), ('b')")?.changed);
        assert!(run("COMMIT")?.changed);
        let drained = run("DELETE FROM __change_log RETURNING id")?;
        assert_eq!(json!(drained.rows), json!([["a"], ["b"]]));
        assert!(!drained.changed);
        Ok(())
    }

    #[test]
    fn renderer_cannot_open_another_database() -> rusqlite::Result<()> {
        let db = Cache::open(Path::new(":memory:"))?;
        assert!(
            db.execute("ATTACH ':memory:' AS other", vec![], false)
                .is_err()
        );
        assert!(
            db.execute(
                "ATTACH ? AS other",
                vec![Param::Text(":memory:".into())],
                false
            )
            .is_err()
        );
        assert!(db.execute("VACUUM INTO ':memory:'", vec![], false).is_err());
        Ok(())
    }
}
