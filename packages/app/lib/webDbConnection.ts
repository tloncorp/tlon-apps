import { SQLocalDrizzle } from 'sqlocal/drizzle';

// crypto.randomUUID() is only available in secure contexts. Polyfill it
// for plain HTTP so that SQLocal (which uses it internally) can function.
if (typeof crypto !== 'undefined' && !crypto.randomUUID) {
  crypto.randomUUID = () =>
    '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c: string) =>
      (
        +c ^
        (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))
      ).toString(16)
    ) as `${string}-${string}-${string}-${string}-${string}`;
}

class MemoryClient extends SQLocalDrizzle {
  // Each tab owns its SQLiteMemoryDriver. Once snapshot import or deletion
  // has finished, an origin-wide lock just adds a browser round trip to every
  // statement. SQLocalProcessor still serializes queries in the worker.
  enableDirectQueries = () => {
    this.bypassMutationLock = true;
  };
}

// The worker can fail before the store and its logger have loaded. Hold
// either outcome for setupDb so the same retry and reporting apply.
export function connectWebDb(useWorker: boolean) {
  return new Promise<MemoryClient>((resolve, reject) => {
    let abandoned = false;
    const worker = useWorker
      ? new Worker(new URL('./webDb.worker.ts', import.meta.url), {
          type: 'module',
        })
      : undefined;
    const instance = new MemoryClient({
      databasePath: ':memory:',
      processor: worker,
      verbose: false,
      onConnect: () => {
        if (abandoned) {
          // A terminated worker cannot answer destroy(), which takes the
          // origin lock. Only a late main-thread connection can be closed here.
          if (!worker) instance.destroy().catch(() => undefined);
          return;
        }
        clearTimeout(timeout);
        if (worker) worker.onerror = null;
        resolve(instance);
      },
    });
    const timeout = setTimeout(() => {
      // No destroy() here: on an instance that never connected it never
      // settles and holds SQLocal's origin-wide mutation lock, which wedges
      // the retry's overwriteDatabaseFile and every later query.
      abandoned = true;
      worker?.terminate();
      reject(new Error('SQLocal init timed out'));
    }, 15000);
    if (worker) {
      worker.onerror = (event) => {
        abandoned = true;
        clearTimeout(timeout);
        worker.terminate();
        reject(new Error(event.message || 'SQLocal worker failed to load'));
      };
    }
  }).then(
    (sqlocal) => ({ sqlocal }),
    (error: unknown) => ({ error })
  );
}

export type WebDbConnection = ReturnType<typeof connectWebDb>;
