import { open } from '@op-engineering/op-sqlite';
import { AnalyticsEvent, AnalyticsSeverity, escapeLog } from '@tloncorp/shared';
import { activeProfile, schema, setClient } from '@tloncorp/shared/db';
import { getTableName, sql } from 'drizzle-orm';

import {
  BaseDb,
  enableLogger,
  logger,
  resetDbSyncState,
  useMigrations as useMigrationsBase,
} from './baseDb';
import { ACTIVITY_PAGE_INDEXES } from './dbIndexes';
import {
  type ForegroundTimeout,
  startForegroundTimeout,
} from './foregroundTimeout';
import {
  getNativeCacheGeneration,
  NativeCacheGeneration,
} from './nativeCacheGeneration';
import { OPSQLite$SQLiteConnection } from './opsqliteConnection';
import { SQLiteConnection } from './sqliteConnection';
import { TRIGGER_SETUP } from './triggers';

export const REQUIRED_SENTINEL_TABLES = [
  schema.groups,
  schema.channels,
  schema.posts,
  schema.activityEvents,
].map((table) => getTableName(table));

type NativeDbOptions = {
  databaseName?: string;
  resetSyncStateOnPurge?: boolean;
  cacheGeneration?: NativeCacheGeneration;
};

/**
 * Closing a connection we are already unwinding from is best-effort: the
 * failure that got us here is the one worth reporting.
 */
function closeQuietly(connection: SQLiteConnection | null) {
  if (!connection) {
    return;
  }
  try {
    connection.close();
  } catch (e) {
    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'closeQuietly: failed to close discarded connection',
      errorMessage: e.message,
    });
  }
}

/**
 * What `abandonDbInit` was able to do.
 *
 * - `abandoned`: the in-flight initialization was detached; the next
 *   `ensureDbReady` starts fresh.
 * - `nothing-in-flight`: there was nothing to detach, so the deadline raced a
 *   settled attempt rather than finding a hang.
 * - `setup-owns-connection`: a native handle is open but unpublished, so
 *   detaching would leave the replacement to open a second one on the same
 *   file. Nothing was detached and only restarting the app can recover.
 */
export type AbandonDbInitOutcome =
  | 'abandoned'
  | 'nothing-in-flight'
  | 'setup-owns-connection';

/**
 * Thrown by the remains of an initialization that `abandonDbInit` detached. It
 * is not a database failure -- a replacement initialization owns the state now
 * -- so it exists to stop the abandoned attempt rather than to be recovered
 * from.
 */
export class DbInitAbandonedError extends Error {
  constructor(context: string) {
    super(`${context}: database initialization was abandoned and replaced`);
    this.name = 'DbInitAbandonedError';
  }
}

export class NativeDb extends BaseDb {
  private connection: SQLiteConnection | null = null;
  private isProcessingChanges: boolean = false;
  private changesPending: boolean = false;
  private didMigrate: boolean = false;
  private setupPromise: Promise<void> | null = null;
  private purgeInFlight: {
    generation: number;
    promise: Promise<void>;
  } | null = null;
  private readyPromise: Promise<void> | null = null;
  // Bumped by `abandonDbInit`. An attempt captures this when it starts and
  // stops writing shared state once it no longer matches, so an attempt that
  // was given up on can't clobber the one that replaced it if it settles late.
  private generation: number = 0;
  private readonly databaseName: string;
  private readonly resetSyncStateOnPurge: boolean;
  private readonly cacheGeneration?: NativeCacheGeneration;
  private cacheGenerationChecked: boolean;

  constructor({
    databaseName = 'tlon.sqlite',
    resetSyncStateOnPurge = true,
    cacheGeneration,
  }: NativeDbOptions = {}) {
    super();
    this.databaseName = databaseName;
    this.resetSyncStateOnPurge = resetSyncStateOnPurge;
    this.cacheGeneration = cacheGeneration;
    this.cacheGenerationChecked = !cacheGeneration;
  }

  async setupDb() {
    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'setupDb: starting setup',
    });
    if (this.connection && this.client) {
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'setupDb: already have existing connection, ignoring',
      });
      return;
    }

    if (this.setupPromise) {
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'setupDb: setup already in progress, awaiting existing setup',
      });
      await this.setupPromise;
      return;
    }

    const setupPromise = (async () => {
      // Held locally until it is ready to publish, so a setup that fails part
      // way closes the handle it opened instead of leaving it on the instance
      // with no client.
      let connection: SQLiteConnection | null = null;
      try {
        if (this.connection && !this.client) {
          logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
            context:
              'setupDb: found connection without client, resetting stale connection',
          });
          this.connection.close();
          this.connection = null;
        }

        connection = new OPSQLite$SQLiteConnection(
          // NB: the iOS code in SQLiteDB.swift relies on this path - if you change
          // this, you should change that too.
          open({ location: 'default', name: this.databaseName })
        );
        // Experimental SQLite settings. May cause crashes. More here:
        // https://ospfranco.notion.site/Configuration-6b8b9564afcc4ac6b6b377fe34475090
        await connection.execute('PRAGMA mmap_size=268435456');
        await connection.execute('PRAGMA journal_mode=DELETE');
        await connection.execute('PRAGMA synchronous=OFF');

        connection.updateHook(() => this.handleUpdate());

        this.connection = connection;
        this.client = connection.createClient({
          schema,
          logger: enableLogger
            ? {
                logQuery(query, params) {
                  logger.log(escapeLog(query), params);
                },
              }
            : undefined,
        });
        setClient(this.client);
        logger.log('SQLite database opened at', connection.getDbPath());
      } catch (e) {
        // Only ours to close while it is still unpublished; once it is on
        // `this.connection` the stale-connection reset above owns it.
        if (connection !== this.connection) {
          closeQuietly(connection);
        }
        logger.trackEvent(AnalyticsEvent.ErrorNativeDb, {
          context: 'setupDb: error setting up db',
          error: e,
          errorMessage: e.message,
          severity: AnalyticsSeverity.Critical,
        });
        throw e;
      }
    })();
    this.setupPromise = setupPromise;

    try {
      await setupPromise;
    } finally {
      this.setupPromise = null;
    }
  }

  async handleUpdate() {
    if (this.isProcessingChanges) {
      this.changesPending = true;
      return;
    }
    this.isProcessingChanges = true;
    await this.processChanges();
    this.isProcessingChanges = false;
    if (this.changesPending) {
      this.changesPending = false;
      this.handleUpdate();
    }
  }

  // `generation` defaults to the current one for the public callers (the dev
  // menu, `resetDb`), which have no attempt of their own; `runMigrationsInternal`
  // passes its own so an abandoned attempt can't finish this purge.
  async purgeDb(generation: number = this.generation) {
    // Two purges in the same generation must not interleave: the second would
    // null the connection under the first, or delete the database the first
    // just recreated. A purge from another generation is not shared: one of
    // the two is stale and stops at its generation check before deleting
    // anything, and its abandonment is not the other caller's outcome.
    const inFlight = this.purgeInFlight;
    if (inFlight && inFlight.generation === generation) {
      await inFlight.promise;
      return;
    }

    const promise = this.runPurge(generation);
    if (generation === this.generation) {
      this.purgeInFlight = { generation, promise };
    }
    try {
      await promise;
    } finally {
      if (this.purgeInFlight?.promise === promise) {
        this.purgeInFlight = null;
      }
    }
  }

  private async runPurge(generation: number) {
    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'purgeDb: purging db',
    });
    if (!this.connection) {
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context:
          'purgeDb: attempted before connection connection was set up, skipping',
      });
      return;
    }
    try {
      // Before the delete, not after: these cursors live in AsyncStorage, so
      // emptying the database doesn't touch them. Reset last, a purge that
      // stopped here left an empty database with pre-purge cursors, and the
      // next session skipped the historical and initial-post sync and came up
      // silently missing data.
      if (this.resetSyncStateOnPurge) {
        await resetDbSyncState();
      }

      // That reset is the only await before anything destructive, so this is
      // the last point at which stopping is still free -- and the only one an
      // abandoning deadline can reach before the delete below. By now a
      // replacement may have adopted this very connection (`setupDb`
      // short-circuits while it is still published) and migrated it, so
      // deleting would take the database out from under a running app.
      // Stopping here leaves an intact database with reset cursors, which
      // over-syncs rather than under-syncing.
      this.throwIfAbandoned(generation, 'purgeDb');

      // `delete()` closes the connection itself; closing first would hand
      // op-sqlite a freed `sqlite3*` to close a second time.
      this.connection.delete();
      this.connection = null;
      this.client = null;
      this.didMigrate = false;

      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'purgeDb: closed the connection, cleared the client',
      });

      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'purgeDb: completed purge, recreating',
      });
      await this.setupDb();
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'purgeDb: post-purge setup complete',
      });
    } catch (e) {
      // `purgeDb` is public and has no generation of its own, so it recognises
      // an abandoned initialization unwinding through it by the error type.
      if (e instanceof DbInitAbandonedError) {
        throw e;
      }
      logger.trackEvent(AnalyticsEvent.ErrorNativeDb, {
        context: 'purgeDb: error purging db',
        error: e,
        errorMessage: e.message,
        severity: AnalyticsSeverity.Critical,
      });
      throw e;
    }
  }

  async getDbPath(): Promise<string | undefined> {
    return this.connection?.getDbPath();
  }

  async exportDb(destinationPath: string): Promise<void> {
    await this.ensureDbReady();

    if (!this.connection) {
      throw new Error('exportDb: attempted before connection was set up');
    }

    await this.connection.execute(
      `VACUUM INTO '${destinationPath.replace(/'/g, "''")}'`
    );
  }

  // A heartbeat must not start a destructive recovery without the foreground
  // startup sync. Returning false leaves recovery pending for the next launch.
  async ensureDbReadyForBackgroundSync(): Promise<boolean> {
    if (!this.cacheGenerationChecked && this.cacheGeneration) {
      try {
        const previous = await this.cacheGeneration.getVersion();
        if (
          !Number.isFinite(previous) ||
          previous < this.cacheGeneration.version
        ) {
          return false;
        }
      } catch (error) {
        this.logCacheGenerationStorageFailure('background read', error);
        return false;
      }
    }
    await this.ensureDbReady();
    return true;
  }

  private logCacheGenerationStorageFailure(operation: string, error: unknown) {
    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'cache generation: marker storage failed',
      operation,
      errorMessage: error instanceof Error ? error.message : String(error),
    });
  }

  async ensureDbReady() {
    if (
      this.didMigrate &&
      this.cacheGenerationChecked &&
      this.connection &&
      this.client
    ) {
      return;
    }

    if (this.readyPromise) {
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'ensureDbReady: awaiting in-flight db initialization',
      });
      await this.readyPromise;
      return;
    }

    const generation = this.generation;

    const readyPromise = (async () => {
      await this.setupDb();
      this.throwIfAbandoned(generation, 'ensureDbReady');
      let recordCacheGeneration = false;
      if (!this.cacheGenerationChecked && this.cacheGeneration) {
        let previous: number | undefined;
        try {
          previous = await this.cacheGeneration.getVersion();
        } catch (error) {
          // Don't strand an otherwise healthy database behind marker storage.
          // Skip recovery for this process and try again on the next launch.
          this.logCacheGenerationStorageFailure('read', error);
        }
        this.throwIfAbandoned(generation, 'cache generation read');
        if (
          previous !== undefined &&
          (!Number.isFinite(previous) ||
            previous < this.cacheGeneration.version)
        ) {
          // Only a successfully read, empty schema proves this DB is fresh.
          // Missing sentinel tables alone can indicate a damaged existing DB.
          const tables = await this.client
            .all(sql`SELECT name FROM sqlite_master
            WHERE type = 'table' AND name NOT LIKE 'sqlite_%' LIMIT 1`);
          this.throwIfAbandoned(generation, 'cache generation schema read');
          const isFresh = tables.length === 0;
          logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
            context: isFresh
              ? 'cache generation: initializing fresh database'
              : 'cache generation: rebuilding local database',
            previousCacheGeneration: previous,
            cacheGeneration: this.cacheGeneration.version,
          });
          await this.cacheGeneration.clearNativeCache();
          this.throwIfAbandoned(generation, 'cache generation native reset');
          // Reuse the existing purge, including its persisted sync-cursor and
          // initial-sync-flag reset. Never call resetDb here: it reenters init.
          if (isFresh) {
            // Even an empty file may have survived a previous interrupted purge
            // with cursors in AsyncStorage. Clear those before recording success.
            if (this.resetSyncStateOnPurge) await resetDbSyncState();
          } else {
            await this.purgeDb(generation);
          }
          this.throwIfAbandoned(generation, 'cache generation purge');
          recordCacheGeneration = true;
        }
      }
      if (!this.didMigrate) {
        await this.runMigrationsInternal(generation);
      }
      this.throwIfAbandoned(generation, 'cache generation migration');
      if (recordCacheGeneration && this.cacheGeneration) {
        // A failed purge/migration must leave the old marker retryable. This
        // marks a rebuilt cache, not completion of the subsequent ship sync.
        try {
          await this.cacheGeneration.setVersion(this.cacheGeneration.version);
        } catch (error) {
          // The DB is already healthy. Don't purge it again on every retry just
          // because the marker could not be saved; retry next process launch.
          this.logCacheGenerationStorageFailure('write', error);
        }
        this.throwIfAbandoned(generation, 'cache generation completion');
        logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
          context: 'cache generation: database ready',
          cacheGeneration: this.cacheGeneration.version,
        });
      }
      this.cacheGenerationChecked = true;
    })();
    this.readyPromise = readyPromise;

    try {
      await readyPromise;
    } finally {
      // A newer generation owns `readyPromise` now; clearing it here would
      // strand the initialization that replaced this one.
      if (generation === this.generation) {
        this.readyPromise = null;
      }
    }
  }

  /**
   * Detach the in-flight initialization so the next `ensureDbReady` starts a
   * fresh one rather than awaiting work that may never settle.
   *
   * The abandoned attempt keeps running -- nothing here can cancel native work
   * -- but the generation bump makes every shared-state write it has left
   * inert, so it can't publish a connection over its replacement or, worse,
   * reach its purge and delete the database file out from under one.
   *
   * Setup is the exception and is never abandoned: while `setupPromise` is in
   * flight the native handle exists only in that call's local, so there is
   * nothing for a replacement to adopt and nothing safe to close -- the
   * abandoned call still has statements out on it. Detaching would leave the
   * replacement to `open()` a second connection on the same file, which is the
   * race this whole design exists to avoid, so the caller is told to ask for a
   * restart instead. That is also what keeps the generation stable for the
   * lifetime of a setup, which is why `setupDb` needs no generation checks.
   */
  abandonDbInit(): AbandonDbInitOutcome {
    if (this.setupPromise) {
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context:
          'abandonDbInit: setup owns an unpublished connection, not detaching',
        severity: AnalyticsSeverity.Low,
      });
      return 'setup-owns-connection';
    }

    if (!this.readyPromise) {
      return 'nothing-in-flight';
    }

    this.generation += 1;
    this.readyPromise = null;

    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'abandonDbInit: detached in-flight db initialization',
      generation: this.generation,
      severity: AnalyticsSeverity.Low,
    });

    return 'abandoned';
  }

  private throwIfAbandoned(generation: number, context: string) {
    if (generation === this.generation) {
      return;
    }
    throw new DbInitAbandonedError(context);
  }

  async runMigrations() {
    await this.ensureDbReady();
    if (!this.didMigrate) {
      throw new Error(
        'runMigrations: completed without recording successful migration'
      );
    }
  }

  private async verifyRequiredTables(
    generation: number,
    opts?: {
      attemptId?: string;
      elapsedMs?: () => number;
      migrationPhase?: 'initial' | 'retry';
    }
  ) {
    if (!this.connection) {
      throw new Error(
        'runMigrations: schema check attempted without connection'
      );
    }

    const missingTables: string[] = [];

    for (const tableName of REQUIRED_SENTINEL_TABLES) {
      try {
        await this.connection.execute(`SELECT 1 FROM "${tableName}" LIMIT 1`);
      } catch {
        missingTables.push(tableName);
      }
    }

    if (missingTables.length > 0) {
      // A probe can fail because the replacement closed or deleted this
      // connection out from under us. That is abandonment, not a broken schema,
      // and it must not page.
      this.throwIfAbandoned(generation, 'runMigrations');

      const error = new Error(
        `runMigrations: schema health check failed. Missing required tables: ${missingTables.join(
          ', '
        )}`
      );
      // The initial attempt is recoverable by design (the caller purges and
      // retries), so only a failure on the retry path pages.
      const isInitial = opts?.migrationPhase === 'initial';
      logger.trackEvent(
        isInitial ? AnalyticsEvent.NativeDbDebug : AnalyticsEvent.ErrorNativeDb,
        {
          context: 'runMigrations: schema health check failed',
          error,
          errorMessage: error.message,
          missingTables,
          attemptId: opts?.attemptId,
          elapsedMs: opts?.elapsedMs?.(),
          migrationPhase: opts?.migrationPhase,
          severity: isInitial
            ? AnalyticsSeverity.Low
            : AnalyticsSeverity.Critical,
        }
      );
      throw error;
    }

    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'runMigrations: schema health check passed',
      attemptId: opts?.attemptId,
      elapsedMs: opts?.elapsedMs?.(),
      migrationPhase: opts?.migrationPhase,
    });
  }

  private async runMigrationsInternal(generation: number) {
    if (this.didMigrate) {
      return;
    }

    const attemptId = `native-db-migrate-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    const migrationStartTimeMs = Date.now();
    const getElapsedMs = () => Date.now() - migrationStartTimeMs;

    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'runMigrations: starting migrations',
      attemptId,
      elapsedMs: getElapsedMs(),
    });

    if (!this.client || !this.connection) {
      const error = new Error(
        'runMigrations: connection/client missing after setup'
      );
      logger.trackEvent(AnalyticsEvent.ErrorNativeDb, {
        context: 'runMigrations: setup incomplete before migration',
        error,
        errorMessage: error.message,
        severity: AnalyticsSeverity.Critical,
      });
      throw error;
    }

    // Foreground time only, so a suspension mid-migration doesn't count
    // against it.
    const MIGRATION_TIMEOUT = 5000; // 5 seconds
    const runMigrationAttempt = async (
      timeoutMessage: string,
      migrationPhase: 'initial' | 'retry'
    ) => {
      if (!this.client || !this.connection) {
        throw new Error(
          'runMigrations: connection/client missing before migration attempt'
        );
      }

      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'runMigrations: migrate attempt start',
        attemptId,
        elapsedMs: getElapsedMs(),
        migrationPhase,
      });

      let timeout: ForegroundTimeout | undefined;
      try {
        await Promise.race([
          this.connection.migrateClient(this.client),
          new Promise((_, reject) => {
            timeout = startForegroundTimeout(MIGRATION_TIMEOUT, () =>
              reject(new Error(timeoutMessage))
            );
          }),
        ]);
      } finally {
        timeout?.cancel();
      }

      // Rechecked after every await from here on, not just once: the deadline
      // can land in any of these gaps, and past this point `this.connection`
      // may already be the replacement's. Declaring `didMigrate` on its behalf
      // is the damaging one -- the replacement skips migrations entirely and
      // the app runs on an unmigrated database.
      this.throwIfAbandoned(generation, 'runMigrations');

      await this.verifyRequiredTables(generation, {
        attemptId,
        elapsedMs: getElapsedMs,
        migrationPhase,
      });
      this.throwIfAbandoned(generation, 'runMigrations');

      await this.connection.execute(TRIGGER_SETUP);
      this.throwIfAbandoned(generation, 'runMigrations');

      // The shared activity page seeks six rows per source. An index build
      // failure should never send an otherwise healthy cache through purge.
      try {
        await this.connection.execute(ACTIVITY_PAGE_INDEXES);
      } catch (error) {
        this.throwIfAbandoned(generation, 'runMigrations');
        logger.trackError('Failed to install activity page indexes', { error });
      }
      this.throwIfAbandoned(generation, 'runMigrations');
      this.didMigrate = true;
    };

    try {
      await runMigrationAttempt('Migration timeout exceeded', 'initial');
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context:
          'runMigrations: successfully migrated DB and passed schema health check',
        attemptId,
        elapsedMs: getElapsedMs(),
        migrationPhase: 'initial',
      });
      return;
    } catch (e) {
      // A replacement initialization owns the database now. Falling through
      // would purge and delete the file out from under it, so stop here -- and
      // don't report an abandoned attempt as a migration failure.
      this.throwIfAbandoned(generation, 'runMigrations');

      // The initial attempt failing is recovered by design: the repo keeps a
      // single regenerated baseline migration, so on every existing install
      // drizzle replays it against a populated DB and collides, and purging and
      // re-migrating is the only route that install has to the new schema.
      // Nothing downstream branches on why this attempt failed -- every error
      // falls through to the same purge and retry -- and a failure that is not
      // recovered is reported Critical and rethrown by the purge and retry
      // catches below. So count this at Low rather than paging on it.
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'runMigrations: initial migrate failed. Purging and retrying',
        error: e,
        errorMessage: e.message,
        attemptId,
        elapsedMs: getElapsedMs(),
        migrationPhase: 'initial',
        severity: AnalyticsSeverity.Low,
      });
    }
    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'runMigrations: retry start',
      attemptId,
      elapsedMs: getElapsedMs(),
    });

    try {
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'runMigrations: retry purge start',
        attemptId,
        elapsedMs: getElapsedMs(),
      });
      await this.purgeDb(generation);
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context: 'runMigrations: retry purge success',
        attemptId,
        elapsedMs: getElapsedMs(),
      });
    } catch (e) {
      this.throwIfAbandoned(generation, 'runMigrations');

      logger.trackEvent(AnalyticsEvent.ErrorNativeDb, {
        context: 'runMigrations: retry purge failed',
        error: e,
        errorMessage: e.message,
        attemptId,
        elapsedMs: getElapsedMs(),
        severity: AnalyticsSeverity.Critical,
      });
      throw e;
    }

    this.throwIfAbandoned(generation, 'runMigrations');

    if (!this.client || !this.connection) {
      throw new Error(
        'runMigrations: connection/client missing after purge retry setup'
      );
    }

    logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
      context: 'runMigrations: retry migrate start',
      attemptId,
      elapsedMs: getElapsedMs(),
      migrationPhase: 'retry',
    });

    try {
      await runMigrationAttempt('Migration timeout exceeded on retry', 'retry');
      logger.trackEvent(AnalyticsEvent.NativeDbDebug, {
        context:
          'runMigrations: retry migrate success (schema health check passed)',
        attemptId,
        elapsedMs: getElapsedMs(),
        migrationPhase: 'retry',
      });
    } catch (e) {
      // Same as the initial catch: a late settlement after the user pressed
      // retry is the intended control flow, not a production migration failure
      // worth paging on.
      this.throwIfAbandoned(generation, 'runMigrations');

      logger.trackEvent(AnalyticsEvent.ErrorNativeDb, {
        context: 'runMigrations: retry migrate failed',
        error: e,
        errorMessage: e.message,
        attemptId,
        elapsedMs: getElapsedMs(),
        migrationPhase: 'retry',
        severity: AnalyticsSeverity.Critical,
      });
      throw e;
    }
  }
}

// Create singleton instance
const nativeDb = new NativeDb({
  databaseName: activeProfile.databaseName,
  cacheGeneration: getNativeCacheGeneration(),
});
export const setupDb = () => nativeDb.setupDb();
export const ensureDbReady = () => nativeDb.ensureDbReady();
export const ensureDbReadyForBackgroundSync = () =>
  nativeDb.ensureDbReadyForBackgroundSync();
export const abandonDbInit = () => nativeDb.abandonDbInit();
export const purgeDb = () => nativeDb.purgeDb();
export const getDbPath = () => nativeDb.getDbPath();
export const exportDb = (destinationPath: string) =>
  nativeDb.exportDb(destinationPath);
export const resetDb = () => nativeDb.resetDb();
export const runMigrations = () => nativeDb.runMigrations();
export const useMigrations = () => useMigrationsBase(nativeDb);
