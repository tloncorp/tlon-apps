import { AnalyticsEvent, AnalyticsSeverity } from '@tloncorp/shared';
import type { Schema } from '@tloncorp/shared/db';
import { schema, setClient, sqliteContent } from '@tloncorp/shared/db';
import { migrations } from '@tloncorp/shared/db/migrations';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import type { SQLocalDrizzle } from 'sqlocal/drizzle';

import {
  BaseDb,
  enableLogger,
  logger,
  resetDbSyncState,
  useMigrations as useMigrationsBase,
} from './baseDb';
import { WEB_DB_INDEXES } from './dbIndexes';
import { TRIGGER_SETUP } from './triggers';
import { connectWebDb, type WebDbConnection } from './webDbConnection';
import migrate from './webMigrator';

const IS_SECURE_CONTEXT =
  typeof globalThis !== 'undefined' && globalThis.isSecureContext !== false;
const ENABLE_DB_FILE_LOAD = IS_SECURE_CONTEXT;
const ENABLE_DB_FILE_SAVE = IS_SECURE_CONTEXT;
const SNAPSHOT_QUIET_MS = 1000;
const MAX_SNAPSHOT_WAIT_MS = 5000;
const MIN_FREE_BYTES_BEFORE_VACUUM = 4 * 1024 * 1024;
const MIN_FREE_RATIO_BEFORE_VACUUM = 0.25;
const SQLITE_WASM_BASENAME = /^sqlite3-[A-Za-z0-9_-]+\.wasm$/;

/** Stage of `setupDb` in progress, reported when setup fails. */
type SetupPhase =
  | 'connect'
  | 'load-persisted'
  | 'reset-sync-state'
  | 'configure'
  | 'register-client'
  | 'read-db-info';

type WebDbOptions = {
  enableStoragePersistence?: boolean;
};

type WasmResourceDiagnostics = {
  file: string;
  responseStatus: number | undefined;
  transferSize: number;
  encodedBodySize: number;
  duration: number;
  startedAfterSetupMs: number;
};

function readNow(): number | null {
  try {
    return typeof performance === 'undefined' ? null : performance.now();
  } catch {
    return null;
  }
}

// The sqlite WASM fetch fails inside SQLocal, out of reach of our catch, so its
// resource timing is the only trace of it we can attach to the setup failure.
// Only a validated basename is reported, never a URL.
function findWasmResource(
  setupStartedAt: number | null
): WasmResourceDiagnostics | null {
  if (setupStartedAt == null) {
    return null;
  }
  try {
    if (typeof performance === 'undefined' || typeof location === 'undefined') {
      return null;
    }
    let match: { entry: PerformanceResourceTiming; file: string } | null = null;
    for (const entry of performance.getEntriesByType(
      'resource'
    ) as PerformanceResourceTiming[]) {
      if (entry.startTime < setupStartedAt) {
        continue;
      }
      if (match && entry.startTime < match.entry.startTime) {
        continue;
      }
      const url = new URL(entry.name);
      const file = url.pathname.split('/').pop() ?? '';
      if (url.origin === location.origin && SQLITE_WASM_BASENAME.test(file)) {
        match = { entry, file };
      }
    }
    if (!match) {
      return null;
    }
    const { entry, file } = match;
    return {
      file,
      responseStatus: entry.responseStatus,
      transferSize: entry.transferSize,
      encodedBodySize: entry.encodedBodySize,
      duration: entry.duration,
      startedAfterSetupMs: entry.startTime - setupStartedAt,
    };
  } catch {
    return null;
  }
}

function readSwControlled(): boolean | undefined {
  try {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) {
      return undefined;
    }
    return Boolean(navigator.serviceWorker.controller);
  } catch {
    return undefined;
  }
}

function readOnline(): boolean | undefined {
  try {
    return typeof navigator === 'undefined' ? undefined : navigator.onLine;
  } catch {
    return undefined;
  }
}

export class WebDb extends BaseDb {
  private sqlocal: SQLocalDrizzle | null = null;
  private snapshots?: ReturnType<WebDb['createSnapshotWriter']>;
  private restoredCurrentSchema = false;
  private useWorker = typeof Worker !== 'undefined';
  private readonly enableStoragePersistence: boolean;

  constructor({ enableStoragePersistence = true }: WebDbOptions = {}) {
    super();
    this.enableStoragePersistence = enableStoragePersistence;
  }

  async setupDb(pending?: WebDbConnection) {
    if (this.sqlocal || this.client) {
      logger.warn('setupDb called multiple times, ignoring');
      return;
    }
    // Setup spans a worker handshake, a snapshot read and a batch of pragmas, and
    // the resulting error rarely says which one gave out. Tracking the phase is
    // what makes the reported failure diagnosable.
    let phase: SetupPhase = 'connect';
    const setupStartedAt = readNow();
    // Whether the shared client ever got registered decides whether the rest of
    // the session has a database at all, so report it outright.
    let clientRegistered = false;
    try {
      // If a browser blocks the worker, the existing migration retry can
      // still open the same snapshot with SQLocal's main-thread processor.
      const connection = await (pending ?? connectWebDb(this.useWorker));
      if ('error' in connection) throw connection.error;
      const { sqlocal } = connection;
      this.sqlocal = sqlocal;

      const { driver } = sqlocal;
      this.client = drizzle(driver, { schema });
      phase = 'load-persisted';

      // Immediately try to load DB from persisted file.
      // If successful, this will `overwriteDatabaseFile` which will reset the
      // connection to the DB - so make sure we don't do anything until this
      // promise resolves.
      let loadedFromFile = false;
      if (this.enableStoragePersistence && ENABLE_DB_FILE_LOAD) {
        try {
          loadedFromFile = await this.loadDbFromFile();
          if (loadedFromFile) {
            // run a query to get a SQLITE_CORRUPT if loaded DB is corrupt
            await this.sqlocal.sql`select null`;

            const { applied } = await migrate(this.client, migrations, {
              dryRun: true,
            });
            if (applied.length > 0) {
              // We need to apply migrations - since we don't do delta
              // migrations, we need to purge the DB and start fresh.
              // We can do this by throwing to the catch below.
              throw new Error('Loaded DB is outdated, needs migrations');
            }
          }
        } catch (e) {
          console.warn(
            'Failed to load DB from file, continuing with empty DB',
            e
          );
          await this.sqlocal.deleteDatabaseFile();
          loadedFromFile = false;
        }
      }

      sqlocal.enableDirectQueries();

      // No persisted DB carried sync state forward, so anything we previously
      // tracked in localStorage about "what has been synced" is meaningless.
      // Reset the sync markers so the initial sync hydrates the new DB.
      if (!loadedFromFile && this.enableStoragePersistence) {
        phase = 'reset-sync-state';
        await resetDbSyncState();
      }

      logger.log('sqlocal instance created', { sqlocal: this.sqlocal });

      // Expose devtools helper for diagnosing migration/schema state.
      // Arbitrary SQL is available via __sql / __sqlRaw from
      // shared/db/client.ts (registered in setClient).
      try {
        const sqlocal = this.sqlocal;
        const g: any = globalThis;
        g.__tlonDbState = async () => {
          const migrations = await sqlocal.sql(
            `SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at DESC`
          );
          const postsIndexes = await sqlocal.sql(
            `SELECT name, sql FROM sqlite_master WHERE type='index' AND tbl_name='posts' ORDER BY name`
          );
          const [postsCount] = await sqlocal.sql(
            `SELECT COUNT(*) as n FROM posts`
          );
          // eslint-disable-next-line no-console
          console.log('Applied migrations:');
          // eslint-disable-next-line no-console
          console.table(migrations);
          // eslint-disable-next-line no-console
          console.log('Posts table indexes:');
          // eslint-disable-next-line no-console
          console.table(postsIndexes);
          // eslint-disable-next-line no-console
          console.log('Posts row count:', postsCount);
          return { migrations, postsIndexes, postsCount };
        };
      } catch (e) {
        logger.warn('Failed to register devtools DB helpers', e);
      }

      // Experimental SQLite settings. May cause crashes. More here:
      // https://ospfranco.notion.site/Configuration-6b8b9564afcc4ac6b6b377fe34475090
      phase = 'configure';
      await this.sqlocal.sql(`
        PRAGMA mmap_size=268435456;
        PRAGMA synchronous=OFF;
        PRAGMA journal_mode=WAL;
      `);

      await this.sqlocal.createCallbackFunction('processChanges', () => {
        this.enqueueProcessChanges();
      });

      phase = 'register-client';
      this.restoredCurrentSchema = loadedFromFile;
      setClient(this.client);
      clientRegistered = true;
      if (this.enableStoragePersistence && ENABLE_DB_FILE_SAVE) {
        this.snapshots = this.createSnapshotWriter(sqlocal);
      }

      if (enableLogger) {
        phase = 'read-db-info';
        logger.log(
          'SQLite database opened:',
          await this.sqlocal.getDatabaseInfo()
        );
      }
    } catch (e) {
      if (phase === 'connect') this.useWorker = false;
      // `logger.error` only records a breadcrumb, so this failure never reached
      // Sentry — the only visible trace was thousands of downstream
      // `Database not set.` reports with no sign of what actually broke.
      logger.trackEvent(AnalyticsEvent.ErrorWebDb, {
        context: 'setupDb: failed to set up SQLite db',
        phase,
        clientRegistered,
        storagePersistenceEnabled: this.enableStoragePersistence,
        secureContext: IS_SECURE_CONTEXT,
        error: e,
        errorMessage: e.message,
        wasmResource: findWasmResource(setupStartedAt),
        swControlled: readSwControlled(),
        online: readOnline(),
        severity: AnalyticsSeverity.Critical,
      });
      // An instance without a registered client is useless, and leaving it set
      // would make runMigrations' retry hit the re-entry guard above.
      if (!clientRegistered) {
        await this.sqlocal?.destroy().catch(() => undefined);
        this.sqlocal = null;
        this.client = null;
      }
    }
  }

  /** Returns true if a persisted DB was loaded, false if none was found. */
  private async loadDbFromFile(): Promise<boolean> {
    if (this.sqlocal == null) {
      return false;
    }

    const loaded = await sqliteContent.getValue();
    if (loaded == null) {
      return false;
    }
    await this.sqlocal.overwriteDatabaseFile(loaded);
    return true;
  }

  private createSnapshotWriter(sqlocal: SQLocalDrizzle) {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let deadline: number | undefined;
    let saving = false;
    let quietAt = 0;
    const canCompact = () =>
      !signal.aborted && !globalThis.document?.hidden && Date.now() >= quietAt;

    // Export and VACUUM share the worker with channel reads. Input can push
    // back the quiet period, but never the first pending change's deadline.
    const schedule = () => {
      if (saving || timer !== undefined || deadline === undefined) return;
      timer = setTimeout(
        save,
        Math.max(0, Math.min(quietAt, deadline) - Date.now())
      );
    };

    const save = async () => {
      if (saving || deadline === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      saving = true;
      try {
        if (canCompact()) {
          await this.maybeCompactBeforeSave(sqlocal, canCompact);
        }
        if (signal.aborted) return;
        // Input may have arrived while the worker was checking free pages.
        if (
          !globalThis.document?.hidden &&
          Date.now() < Math.min(quietAt, deadline)
        ) {
          return;
        }
        deadline = undefined;
        const dbFile = await sqlocal.getDatabaseFile();
        if (dbFile && !signal.aborted) await sqliteContent.setValue(dbFile);
      } catch (e) {
        console.error('Failed to save to file', e);
      } finally {
        saving = false;
        schedule();
      }
    };
    const onInput = () => {
      quietAt = Date.now() + SNAPSHOT_QUIET_MS;
    };
    for (const event of ['pointerdown', 'keydown', 'popstate', 'wheel']) {
      globalThis.window?.addEventListener(event, onInput, {
        signal,
        capture: true,
        passive: true,
      });
    }
    globalThis.document?.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) void save();
      },
      { signal }
    );

    return {
      request() {
        deadline ??= Date.now() + MAX_SNAPSHOT_WAIT_MS;
        quietAt = Date.now() + SNAPSHOT_QUIET_MS;
        schedule();
      },
      cancel() {
        controller.abort();
        deadline = undefined;
        clearTimeout(timer);
      },
    };
  }

  private async maybeCompactBeforeSave(
    sqlocal: SQLocalDrizzle,
    canCompact: () => boolean
  ) {
    try {
      const [stats] = await sqlocal.sql<{
        page_count: number;
        freelist_count: number;
        page_size: number;
      }>(`
        SELECT page_count AS page_count, freelist_count AS freelist_count, page_size AS page_size
        FROM pragma_page_count(), pragma_freelist_count(), pragma_page_size()
      `);
      if (!stats || stats.page_count <= 0 || !canCompact()) return;

      const { page_count, freelist_count, page_size } = stats;
      const freeBytes = freelist_count * page_size;
      const freeRatio = freelist_count / page_count;

      if (
        freeBytes < MIN_FREE_BYTES_BEFORE_VACUUM &&
        freeRatio < MIN_FREE_RATIO_BEFORE_VACUUM
      ) {
        return;
      }

      logger.log('Vacuuming SQLite database before export', {
        page_count,
        freelist_count,
        page_size,
        freeBytes,
        freeRatio,
      });
      await sqlocal.sql('VACUUM');
    } catch (e) {
      console.warn('Failed to compact SQLite database before export', e);
    }
  }

  // Group notifications from consecutive statements before draining.
  private pendingProcessChanges: ReturnType<typeof setTimeout> | null = null;

  private enqueueProcessChanges() {
    if (this.pendingProcessChanges != null) return;
    this.pendingProcessChanges = setTimeout(async () => {
      this.pendingProcessChanges = null;
      const snapshots = this.snapshots;
      await this.processChanges();
      if (snapshots === this.snapshots) snapshots?.request();
    }, 0);
  }

  async checkDb() {
    if (!this.sqlocal) {
      logger.warn('checkDb called before setupDb, ignoring');
      return;
    }
    const dbInfo = await this.sqlocal.getDatabaseInfo();
    logger.log('SQLite database info:', dbInfo);
    return dbInfo;
  }

  async purgeDb() {
    if (!this.sqlocal) {
      logger.warn('purgeDb called before setupDb, ignoring');
      if (this.enableStoragePersistence) {
        await sqliteContent.resetValue();
        await resetDbSyncState();
      }
      return;
    }
    logger.log('purging sqlite database');
    this.snapshots?.cancel();
    this.snapshots = undefined;
    if (this.enableStoragePersistence) {
      await sqliteContent.resetValue();
      await resetDbSyncState();
    }
    await this.sqlocal.destroy();
    this.sqlocal = null;
    this.client = null;
    logger.log('purged sqlite database, recreating');
    await this.setupDb();
  }

  async getDbPath() {
    return this.sqlocal?.getDatabaseInfo().then((info) => info.databasePath);
  }

  async runMigrations() {
    if (!this.client || !this.sqlocal) {
      // A failed setup leaves both unset, so setupDb's re-entry guard lets this
      // retry through.
      await this.setupDb();
    }
    if (!this.client || !this.sqlocal) {
      logger.trackEvent(AnalyticsEvent.ErrorWebDb, {
        context: 'runMigrations: called without a database',
        hasClient: this.client != null,
        hasSqlocal: this.sqlocal != null,
        severity: AnalyticsSeverity.Critical,
      });
      // Throwing fails MigrationCheck into the root error boundary; returning
      // would let sync and subscriptions start against a missing database.
      throw new Error('runMigrations: no database after retrying setupDb');
    }

    // A current journal doesn't guarantee that every trigger target survived.
    const triggers = `
      ${TRIGGER_SETUP}
      CREATE TRIGGER IF NOT EXISTS after_changes_insert
      AFTER INSERT ON __change_log
      BEGIN
        SELECT processChanges();
      END;
    `;
    try {
      if (!this.restoredCurrentSchema)
        await migrate<Schema>(this.client, migrations);
      await this.sqlocal.sql(triggers);
    } catch (error) {
      logger.log('schema setup failed, purging db and retrying', error);
      await this.purgeDb();
      await migrate(this.client, migrations);
      await this.sqlocal.sql(triggers);
    }
    try {
      await this.sqlocal.sql(WEB_DB_INDEXES);
    } catch (error) {
      logger.trackError('Failed to install web database indexes', { error });
    }
  }
}

// Create singleton instance
const webDb = new WebDb();
export const setupDb = (pending?: WebDbConnection) => webDb.setupDb(pending);
export const checkDb = () => webDb.checkDb();
export const purgeDb = () => webDb.purgeDb();
export const getDbPath = () => webDb.getDbPath();
export const resetDb = () => webDb.resetDb();
export const useMigrations = () => useMigrationsBase(webDb);
