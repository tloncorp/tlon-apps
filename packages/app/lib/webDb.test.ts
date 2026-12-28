import { createDeferred } from '@tloncorp/shared/utils/deferred';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WEB_DB_INDEXES } from './dbIndexes';
import { WebDb } from './webDb';
import { connectWebDb } from './webDbConnection';

type SqlocalOptions = {
  databasePath: string;
  processor?: Worker;
  verbose: boolean;
  onConnect: () => void;
};

const sqlocalRuntime = vi.hoisted(() => {
  // Whether the constructed instance ever calls `onConnect`. SQLocal calls it
  // asynchronously once the WASM driver is up; a driver that never loads is
  // what the init timeout exists for.
  let shouldConnect = true;
  let sqlBehavior: (query: unknown) => Promise<unknown> = async () => [];
  let deleteBehavior: () => Promise<void> = async () => undefined;
  // SQLocal's origin-wide `_sqlocal_mutation_(:memory:)` Web Lock. destroy()
  // on an instance that never connected takes it and never settles, so every
  // later overwriteDatabaseFile, on any instance, waits forever.
  let mutationLockLeaked = false;
  const never = () => new Promise<never>(() => undefined);

  const makeInstance = (options: SqlocalOptions) => {
    const instance = {
      options,
      connected: false,
      bypassMutationLock: false,
      connect: () => {
        instance.connected = true;
        options.onConnect();
      },
      driver: { __driver: true },
      sql: vi.fn((query: unknown) => sqlBehavior(query)),
      createCallbackFunction: vi.fn(
        async (_name: string, _fn: () => void) => undefined
      ),
      getDatabaseInfo: vi.fn(async () => ({
        databasePath: ':memory:',
        databaseSizeBytes: 1024,
      })),
      overwriteDatabaseFile: vi.fn(() =>
        mutationLockLeaked ? never() : Promise.resolve()
      ),
      deleteDatabaseFile: vi.fn(() => deleteBehavior()),
      getDatabaseFile: vi.fn(async () => new Blob(['snapshot'])),
      destroy: vi.fn(() => {
        if (!instance.connected) {
          mutationLockLeaked = true;
          return never();
        }
        return Promise.resolve();
      }),
    };
    return instance;
  };

  const instances: ReturnType<typeof makeInstance>[] = [];

  const create = (options: SqlocalOptions) => {
    const instance = makeInstance(options);
    instances.push(instance);
    if (shouldConnect) {
      // Mirror the real driver: onConnect never fires synchronously.
      queueMicrotask(() => instance.connect());
    }
    return instance;
  };

  return {
    create,
    instances,
    setShouldConnect: (value: boolean) => {
      shouldConnect = value;
    },
    setSqlBehavior: (behavior: (query: unknown) => Promise<unknown>) => {
      sqlBehavior = behavior;
    },
    setDeleteBehavior: (behavior: () => Promise<void>) => {
      deleteBehavior = behavior;
    },
    reset: () => {
      instances.length = 0;
      shouldConnect = true;
      sqlBehavior = async () => [];
      deleteBehavior = async () => undefined;
      mutationLockLeaked = false;
    },
  };
});

const loggerSpies = vi.hoisted(() => ({
  trackEvent: vi.fn(),
  trackError: vi.fn(),
  log: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

const sharedDbSpies = vi.hoisted(() => ({
  setClient: vi.fn(),
  getSqliteContent: vi.fn(async () => null as ArrayBuffer | null),
  saveSqliteContent: vi.fn(async () => undefined),
  resetValue: vi.fn(async () => undefined),
}));

const webMigratorSpies = vi.hoisted(() => ({
  migrate: vi.fn(async () => ({ applied: [] as string[] })),
}));

vi.mock('sqlocal/drizzle', () => ({
  SQLocalDrizzle: function MockSQLocalDrizzle(options: SqlocalOptions) {
    return sqlocalRuntime.create(options);
  },
}));

vi.mock('drizzle-orm/sqlite-proxy', () => ({
  drizzle: vi.fn(() => ({
    __client: true,
    delete: () => ({ returning: async () => [] }),
  })),
}));

vi.mock('@tloncorp/shared', () => ({
  AnalyticsEvent: { ErrorWebDb: 'ErrorWebDb' },
  AnalyticsSeverity: { Critical: 'Critical' },
  createDevLogger: () => loggerSpies,
}));

vi.mock('@tloncorp/shared/perfLog', () => ({
  perfMark: () => () => undefined,
}));

vi.mock('@tloncorp/shared/db', () => ({
  changesSyncedAt: { resetValue: sharedDbSpies.resetValue },
  didSyncInitialPosts: { resetValue: sharedDbSpies.resetValue },
  handleChange: vi.fn(),
  headsSyncedAt: { resetValue: sharedDbSpies.resetValue },
  schema: {},
  setClient: sharedDbSpies.setClient,
  sqliteContent: {
    getValue: sharedDbSpies.getSqliteContent,
    setValue: sharedDbSpies.saveSqliteContent,
    resetValue: sharedDbSpies.resetValue,
  },
  userHasCompletedFirstSync: { resetValue: sharedDbSpies.resetValue },
}));

vi.mock('@tloncorp/shared/db/migrations', () => ({
  migrations: { journal: { entries: [] }, migrations: {} },
}));

vi.mock('./webMigrator', () => ({
  default: webMigratorSpies.migrate,
}));

const errorEvents = () =>
  loggerSpies.trackEvent.mock.calls.filter(([event]) => event === 'ErrorWebDb');

const onlyErrorEvent = () => {
  const events = errorEvents();
  expect(events).toHaveLength(1);
  return events[0][1] as Record<string, unknown>;
};

const failingSql = async () => {
  throw new Error('PRAGMA failed');
};

describe('WebDb', () => {
  beforeEach(() => {
    sqlocalRuntime.reset();
    loggerSpies.trackEvent.mockClear();
    loggerSpies.log.mockClear();
    loggerSpies.warn.mockClear();
    sharedDbSpies.setClient.mockClear();
    sharedDbSpies.getSqliteContent.mockResolvedValue(null);
    sharedDbSpies.saveSqliteContent.mockClear();
    webMigratorSpies.migrate.mockClear();
    webMigratorSpies.migrate.mockResolvedValue({ applied: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('registers the shared client on a successful setup', async () => {
    const db = new WebDb({ enableStoragePersistence: false });

    await db.setupDb();

    expect(sharedDbSpies.setClient).toHaveBeenCalledTimes(1);
    expect(sqlocalRuntime.instances[0].bypassMutationLock).toBe(true);
    expect(errorEvents()).toHaveLength(0);
  });

  async function setupSnapshot() {
    vi.useFakeTimers();
    const tab = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('window', tab);
    vi.stubGlobal('document', tab);
    const db = new WebDb();
    await db.setupDb();
    const [client] = sqlocalRuntime.instances;
    const [, change] = client.createCallbackFunction.mock.calls[0];
    sqlocalRuntime.setSqlBehavior(async () => [
      { page_count: 4000, freelist_count: 2000, page_size: 4096 },
    ]);
    change();
    await vi.advanceTimersByTimeAsync(0);
    return { tab, db, client, change };
  }

  it('yields compaction and export to a channel click without scheduling saves for input alone', async () => {
    const { tab, client } = await setupSnapshot();
    await vi.advanceTimersByTimeAsync(950);
    tab.dispatchEvent(new Event('pointerdown'));
    await vi.advanceTimersByTimeAsync(100);
    expect(client.sql).not.toHaveBeenCalledWith('VACUUM');
    expect(client.getDatabaseFile).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(900);
    expect(client.sql).toHaveBeenCalledWith('VACUUM');
    tab.dispatchEvent(new Event('popstate'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(sharedDbSpies.saveSqliteContent).toHaveBeenCalledOnce();
  });

  it('defers an export when input arrives during the free-page check', async () => {
    const { tab, client } = await setupSnapshot();
    const stats = createDeferred<unknown[]>();
    client.sql.mockReturnValueOnce(stats.promise);
    await vi.advanceTimersByTimeAsync(1000);
    tab.dispatchEvent(new Event('pointerdown'));
    stats.resolve([
      { page_count: 4000, freelist_count: 2000, page_size: 4096 },
    ]);
    await vi.advanceTimersByTimeAsync(100);
    expect(client.sql).not.toHaveBeenCalledWith('VACUUM');
    expect(client.getDatabaseFile).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(900);
    expect(sharedDbSpies.saveSqliteContent).toHaveBeenCalledOnce();
  });

  it('saves without compacting during continuous input and when the tab hides', async () => {
    const { tab, client, change } = await setupSnapshot();
    for (let i = 0; i < 9; i++) {
      await vi.advanceTimersByTimeAsync(500);
      tab.dispatchEvent(new Event('keydown'));
    }
    expect(client.getDatabaseFile).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(sharedDbSpies.saveSqliteContent).toHaveBeenCalledOnce();

    change();
    await vi.advanceTimersByTimeAsync(0);
    tab.hidden = true;
    tab.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(sharedDbSpies.saveSqliteContent).toHaveBeenCalledTimes(2);
    expect(client.sql).not.toHaveBeenCalledWith('VACUUM');
  });

  it('coalesces changes made during an outstanding snapshot into one more save', async () => {
    const { client, change } = await setupSnapshot();
    const snapshot = createDeferred<Blob>();
    client.getDatabaseFile.mockReturnValueOnce(snapshot.promise);
    await vi.advanceTimersByTimeAsync(1000);
    change();
    await vi.advanceTimersByTimeAsync(500);
    change();
    await vi.advanceTimersByTimeAsync(1200);
    expect(client.getDatabaseFile).toHaveBeenCalledOnce();
    snapshot.resolve(new Blob(['first']));
    await vi.advanceTimersByTimeAsync(1000);
    expect(sharedDbSpies.saveSqliteContent).toHaveBeenCalledTimes(2);
  });

  it('discards an outstanding export and queued changes on reset', async () => {
    const { db, client, change } = await setupSnapshot();
    const snapshot = createDeferred<Blob>();
    client.getDatabaseFile.mockReturnValueOnce(snapshot.promise);
    await vi.advanceTimersByTimeAsync(1000);
    change();
    await vi.advanceTimersByTimeAsync(1100);
    expect(client.getDatabaseFile).toHaveBeenCalledOnce();
    await db.resetDb();
    snapshot.resolve(new Blob(['old session']));
    await vi.advanceTimersByTimeAsync(5000);
    expect(sharedDbSpies.saveSqliteContent).not.toHaveBeenCalled();
    expect(client.getDatabaseFile).toHaveBeenCalledOnce();
  });

  it('retries a blocked worker on the main thread with the persisted snapshot', async () => {
    const terminate = vi.fn();
    vi.stubGlobal(
      'Worker',
      class {
        onerror?: (event: { message: string }) => void;
        terminate = terminate;
        constructor() {
          queueMicrotask(() => this.onerror?.({ message: 'worker blocked' }));
        }
      }
    );
    const snapshot = new ArrayBuffer(8);
    sharedDbSpies.getSqliteContent.mockResolvedValue(snapshot);
    sqlocalRuntime.setShouldConnect(false);
    const pending = connectWebDb(true);
    // The browser can block the worker before setupDb has even loaded.
    await pending;
    const db = new WebDb();
    await db.setupDb(pending);

    expect(terminate).toHaveBeenCalledOnce();
    const [failedWorker] = sqlocalRuntime.instances;
    failedWorker.connect();
    expect(failedWorker.destroy).not.toHaveBeenCalled();
    expect(onlyErrorEvent()).toMatchObject({ phase: 'connect' });
    sqlocalRuntime.setShouldConnect(true);
    await db.runMigrations();

    const retry = sqlocalRuntime.instances[1];
    expect(retry.options.processor).toBeUndefined();
    expect(retry.overwriteDatabaseFile).toHaveBeenCalledWith(snapshot);
    expect(retry.sql).toHaveBeenCalledWith(WEB_DB_INDEXES);
    expect(retry.deleteDatabaseFile).not.toHaveBeenCalled();
  });

  it('reinstalls triggers after a restored snapshot passes the journal check but fails trigger setup', async () => {
    sharedDbSpies.getSqliteContent.mockResolvedValueOnce(new ArrayBuffer(8));
    let attempts = 0;
    sqlocalRuntime.setSqlBehavior(async (query) => {
      if (String(query).includes('after_changes_insert') && ++attempts === 1) {
        throw new Error('no such table: main.posts');
      }
    });
    const db = new WebDb();
    await db.runMigrations();
    const [restored, fresh] = sqlocalRuntime.instances;
    expect(restored.destroy).toHaveBeenCalledOnce();
    expect(attempts).toBe(2);
    expect(fresh.sql).toHaveBeenCalledWith(
      expect.stringContaining('after_changes_insert')
    );
    expect(fresh.sql).toHaveBeenCalledWith(WEB_DB_INDEXES);
  });

  it('keeps a migrated cache when an optional index cannot be built', async () => {
    sqlocalRuntime.setSqlBehavior(async (query) => {
      if (query === WEB_DB_INDEXES) throw new Error('out of space');
    });
    const db = new WebDb();
    await db.runMigrations();
    expect(loggerSpies.trackError).toHaveBeenCalledWith(
      'Failed to install web database indexes',
      { error: expect.any(Error) }
    );
    expect(
      sqlocalRuntime.instances[0].deleteDatabaseFile
    ).not.toHaveBeenCalled();
    expect(sqlocalRuntime.instances).toHaveLength(1);
  });

  it('reports a setup failure without throwing, so the splash screen stays up', async () => {
    sqlocalRuntime.setSqlBehavior(failingSql);
    const db = new WebDb({ enableStoragePersistence: false });

    await expect(db.setupDb()).resolves.toBeUndefined();

    expect(sharedDbSpies.setClient).not.toHaveBeenCalled();
    expect(onlyErrorEvent()).toMatchObject({
      context: 'setupDb: failed to set up SQLite db',
      phase: 'configure',
      clientRegistered: false,
      errorMessage: 'PRAGMA failed',
      severity: 'Critical',
    });
  });

  it('reports the connect phase when the driver never comes up', async () => {
    vi.useFakeTimers();
    sqlocalRuntime.setShouldConnect(false);
    const db = new WebDb({ enableStoragePersistence: false });

    const setup = db.setupDb();
    await vi.advanceTimersByTimeAsync(15000);
    await setup;

    expect(sharedDbSpies.setClient).not.toHaveBeenCalled();
    expect(onlyErrorEvent()).toMatchObject({
      phase: 'connect',
      clientRegistered: false,
      errorMessage: 'SQLocal init timed out',
    });
  });

  it('reports the phase when loading a persisted database fails', async () => {
    sharedDbSpies.getSqliteContent.mockResolvedValue(new ArrayBuffer(8));
    sqlocalRuntime.setSqlBehavior(failingSql);
    sqlocalRuntime.setDeleteBehavior(async () => {
      throw new Error('deleteDatabaseFile failed');
    });
    const db = new WebDb({ enableStoragePersistence: true });

    await db.setupDb();

    expect(onlyErrorEvent()).toMatchObject({
      phase: 'load-persisted',
      clientRegistered: false,
      storagePersistenceEnabled: true,
      errorMessage: 'deleteDatabaseFile failed',
    });
  });

  it('retries setup, then throws when migrations still have no database', async () => {
    vi.useFakeTimers();
    sqlocalRuntime.setShouldConnect(false);
    const db = new WebDb({ enableStoragePersistence: false });

    const run = expect(db.runMigrations()).rejects.toThrow('no database');
    await vi.advanceTimersByTimeAsync(15000);
    await run;

    expect(webMigratorSpies.migrate).not.toHaveBeenCalled();
    expect(errorEvents().map(([, e]) => e.context)).toEqual([
      'setupDb: failed to set up SQLite db',
      'runMigrations: called without a database',
    ]);
  });

  it('validates the restored schema once when the setup retry connects', async () => {
    vi.useFakeTimers();
    sharedDbSpies.getSqliteContent.mockResolvedValue(new ArrayBuffer(8));
    sqlocalRuntime.setShouldConnect(false);
    const db = new WebDb({ enableStoragePersistence: true });
    const setup = db.setupDb();
    await vi.advanceTimersByTimeAsync(15000);
    await setup;
    sqlocalRuntime.setShouldConnect(true);

    const outcome = Promise.race([
      db.runMigrations().then(() => 'done'),
      new Promise((resolve) => setTimeout(() => resolve('wedged'), 20000)),
    ]);
    await vi.advanceTimersByTimeAsync(20000);

    expect(await outcome).toBe('done');
    const retry = sqlocalRuntime.instances[1];
    expect(retry.overwriteDatabaseFile).toHaveBeenCalledTimes(1);
    expect(retry.bypassMutationLock).toBe(true);
    expect(sharedDbSpies.setClient).toHaveBeenCalledTimes(1);
    expect(webMigratorSpies.migrate).toHaveBeenCalledTimes(1);
    expect(webMigratorSpies.migrate).toHaveBeenCalledWith(
      sharedDbSpies.setClient.mock.calls[0][0],
      expect.anything(),
      { dryRun: true }
    );
    expect(retry.sql).toHaveBeenCalledWith(WEB_DB_INDEXES);
  });

  it('migrates a fresh database after purging a validated snapshot', async () => {
    sharedDbSpies.getSqliteContent.mockResolvedValueOnce(new ArrayBuffer(8));
    const db = new WebDb();
    await db.runMigrations();
    await db.resetDb();

    expect(webMigratorSpies.migrate).toHaveBeenCalledTimes(2);
    expect(webMigratorSpies.migrate).toHaveBeenLastCalledWith(
      sharedDbSpies.setClient.mock.calls[1][0],
      expect.anything()
    );
  });

  it('rebuilds an outdated snapshot before installing indexes', async () => {
    sharedDbSpies.getSqliteContent.mockResolvedValueOnce(new ArrayBuffer(8));
    webMigratorSpies.migrate.mockResolvedValueOnce({ applied: ['pending'] });
    let bypassDuringDelete: boolean | undefined;
    sqlocalRuntime.setDeleteBehavior(async () => {
      bypassDuringDelete = sqlocalRuntime.instances[0].bypassMutationLock;
    });
    const db = new WebDb();
    await db.runMigrations();

    const [instance] = sqlocalRuntime.instances;
    expect(instance.deleteDatabaseFile).toHaveBeenCalledOnce();
    expect(bypassDuringDelete).toBe(false);
    expect(instance.bypassMutationLock).toBe(true);
    expect(webMigratorSpies.migrate).toHaveBeenLastCalledWith(
      sharedDbSpies.setClient.mock.calls[0][0],
      expect.anything()
    );
    expect(instance.sql).toHaveBeenCalledWith(WEB_DB_INDEXES);
  });

  it('destroys an abandoned instance only once it connects, leaving the retry in place', async () => {
    vi.useFakeTimers();
    sqlocalRuntime.setShouldConnect(false);
    const db = new WebDb({ enableStoragePersistence: false });
    const setup = db.setupDb();
    await vi.advanceTimersByTimeAsync(15000);
    await setup;
    const [abandoned] = sqlocalRuntime.instances;
    expect(abandoned.destroy).not.toHaveBeenCalled();
    sqlocalRuntime.setShouldConnect(true);
    await db.runMigrations();
    const retry = sqlocalRuntime.instances[1];

    abandoned.connect();
    await vi.advanceTimersByTimeAsync(0);

    expect(abandoned.destroy).toHaveBeenCalledTimes(1);
    expect(retry.destroy).not.toHaveBeenCalled();
    const fields = db as unknown as { sqlocal: unknown; client: unknown };
    expect(fields.sqlocal).toBe(retry);
    expect(fields.client).toBe(sharedDbSpies.setClient.mock.calls[0][0]);
    expect(sharedDbSpies.setClient).toHaveBeenCalledTimes(1);
  });

  it('swallows a failing destroy() of an instance that connects late', async () => {
    vi.useFakeTimers();
    sqlocalRuntime.setShouldConnect(false);
    const db = new WebDb({ enableStoragePersistence: false });
    const setup = db.setupDb();
    await vi.advanceTimersByTimeAsync(15000);
    await setup;
    const [abandoned] = sqlocalRuntime.instances;
    abandoned.destroy.mockImplementation(() =>
      Promise.reject(new Error('destroy failed'))
    );
    sqlocalRuntime.setShouldConnect(true);
    await db.runMigrations();
    const retry = sqlocalRuntime.instances[1];
    vi.useRealTimers();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);

    try {
      abandoned.connect();
      // Unhandled rejections are reported only after a macrotask turn.
      await new Promise((resolve) => setTimeout(resolve, 10));
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }

    expect(abandoned.destroy).toHaveBeenCalledTimes(1);
    expect(unhandled).toEqual([]);
    expect(retry.destroy).not.toHaveBeenCalled();
    const fields = db as unknown as { sqlocal: unknown; client: unknown };
    expect(fields.sqlocal).toBe(retry);
    expect(fields.client).toBe(sharedDbSpies.setClient.mock.calls[0][0]);
  });

  describe('setup failure diagnostics', () => {
    const ORIGIN = 'https://ship.example';
    const SETUP_STARTED_AT = 1000;

    const resourceEntry = (
      name: string,
      startTime: number,
      extra: Record<string, unknown> = {}
    ) => ({
      name,
      startTime,
      responseStatus: 200,
      transferSize: 856328,
      encodedBodySize: 856028,
      duration: 40,
      ...extra,
    });

    const failSetup = async (entries: () => unknown[]) => {
      vi.stubGlobal('location', { origin: ORIGIN });
      vi.spyOn(performance, 'now').mockReturnValue(SETUP_STARTED_AT);
      vi.spyOn(performance, 'getEntriesByType').mockImplementation(
        entries as () => PerformanceEntryList
      );
      sqlocalRuntime.setSqlBehavior(failingSql);
      await new WebDb({ enableStoragePersistence: false }).setupDb();
      return onlyErrorEvent();
    };

    it('reports the sqlite WASM fetched during this attempt from this origin', async () => {
      vi.stubGlobal('navigator', {
        onLine: false,
        serviceWorker: { controller: {} },
      });

      const event = await failSetup(() => [
        resourceEntry(`${ORIGIN}/apps/groups/assets/sqlite3-old1.wasm`, 900),
        resourceEntry(
          `${ORIGIN}/apps/groups/assets/sqlite3-bhtvbrz5.wasm`,
          1100,
          {
            responseStatus: 502,
            transferSize: 300,
            encodedBodySize: 0,
            duration: 12,
          }
        ),
        resourceEntry(`${ORIGIN}/apps/groups/assets/other-abc.wasm`, 1200),
        resourceEntry('https://cdn.example/assets/sqlite3-bhtvbrz5.wasm', 1300),
      ]);

      expect(event).toMatchObject({
        wasmResource: {
          file: 'sqlite3-bhtvbrz5.wasm',
          responseStatus: 502,
          transferSize: 300,
          encodedBodySize: 0,
          duration: 12,
          startedAfterSetupMs: 100,
        },
        swControlled: true,
        online: false,
      });
    });

    it('reports the latest-starting sqlite WASM when several match', async () => {
      const event = await failSetup(() => [
        resourceEntry(`${ORIGIN}/apps/groups/assets/sqlite3-first.wasm`, 1100),
        resourceEntry(`${ORIGIN}/apps/groups/assets/sqlite3-latest.wasm`, 1400),
        resourceEntry(`${ORIGIN}/apps/groups/assets/sqlite3-middle.wasm`, 1200),
      ]);

      expect(event.wasmResource).toMatchObject({
        file: 'sqlite3-latest.wasm',
        startedAfterSetupMs: 400,
      });
    });

    it('reports no WASM resource when nothing matches', async () => {
      const event = await failSetup(() => [
        resourceEntry(`${ORIGIN}/apps/groups/assets/sqlite3-old1.wasm`, 900),
        resourceEntry(`${ORIGIN}/apps/groups/assets/other-abc.wasm`, 1200),
        resourceEntry(`${ORIGIN}/apps/groups/assets/sqlite3-a.b.wasm`, 1250),
        resourceEntry('https://cdn.example/assets/sqlite3-bhtvbrz5.wasm', 1300),
      ]);

      expect(event.wasmResource).toBeNull();
    });

    it('still reports the failure when the diagnostics APIs are missing or throw', async () => {
      vi.stubGlobal('navigator', { onLine: true });

      const event = await failSetup(() => {
        throw new Error('getEntriesByType unavailable');
      });

      expect(event).toMatchObject({
        phase: 'configure',
        errorMessage: 'PRAGMA failed',
        wasmResource: null,
        online: true,
      });
      expect(event.swControlled).toBeUndefined();
    });
  });

  it('re-runs setup from migrations after a failure past connect', async () => {
    sqlocalRuntime.setSqlBehavior(failingSql);
    const db = new WebDb({ enableStoragePersistence: false });
    await db.setupDb();
    sqlocalRuntime.setSqlBehavior(async () => []);

    await db.runMigrations();

    expect(sharedDbSpies.setClient).toHaveBeenCalledTimes(1);
    expect(webMigratorSpies.migrate).toHaveBeenCalledTimes(1);
  });

  it('runs migrations once the database is set up', async () => {
    const db = new WebDb({ enableStoragePersistence: false });
    await db.setupDb();

    await db.runMigrations();

    expect(webMigratorSpies.migrate).toHaveBeenCalledTimes(1);
    expect(errorEvents()).toHaveLength(0);
  });
});
