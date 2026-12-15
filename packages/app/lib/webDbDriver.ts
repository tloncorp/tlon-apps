import {
  type DriverStatement,
  type RawResultData,
  SQLiteMemoryDriver,
  type Sqlite3Db,
} from 'sqlocal';

const MAX_STATEMENTS = 32;
const MAX_SQL_LENGTH = 8192;

// Sending a message repeats both reads and writes. SQLocal's db.exec compiles
// them every time. Keep only statements, never their rows or bindings.
export class WebDbDriver extends SQLiteMemoryDriver {
  private statements = new Map<string, ReturnType<Sqlite3Db['prepare']>>();

  protected override execOnDb(
    db: Sqlite3Db,
    query: DriverStatement
  ): RawResultData {
    const { sql, params, method } = query;
    // prepare() only runs the first statement of a script.
    if (
      sql.length > MAX_SQL_LENGTH ||
      sql.includes(';') ||
      !/^\s*(select|with|insert|update|delete|begin|commit)\b/i.test(sql)
    ) {
      return super.execOnDb(db, query);
    }

    const statement = this.statements.get(sql) ?? db.prepare(sql);
    this.statements.delete(sql);
    try {
      if (params && statement.parameterCount) statement.bind(params);
      const rows: unknown[][] = [];
      // Finish RETURNING writes, but only copy the rows the caller will use.
      while (statement.step()) {
        if (method !== 'run' && (method !== 'get' || !rows.length)) {
          rows.push(statement.get([]));
        }
      }
      const columns = statement.columnCount ? statement.getColumnNames([]) : [];
      statement.reset(true);
      if (this.statements.size === MAX_STATEMENTS) {
        const oldest = this.statements.keys().next().value!;
        this.statements.get(oldest)!.finalize();
        this.statements.delete(oldest);
      }
      this.statements.set(sql, statement);
      return { columns, rows: method === 'get' ? (rows[0] ?? []) : rows };
    } catch (error) {
      statement.finalize();
      throw error;
    }
  }

  private clearStatements() {
    for (const statement of this.statements.values()) statement.finalize();
    this.statements.clear();
  }

  override import(database: Parameters<SQLiteMemoryDriver['import']>[0]) {
    this.clearStatements();
    return super.import(database);
  }

  protected override closeDb() {
    this.clearStatements();
    super.closeDb();
  }
}
