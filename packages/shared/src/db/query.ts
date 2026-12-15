import { sql } from 'drizzle-orm';

import { createDevLogger } from '../debug';
import { AnalyticsEvent, AnalyticsSeverity } from '../domain';
import { invalidateTables } from './changeListener';
import {
  AnySqliteDatabase,
  AnySqliteTransaction,
  client,
  shouldReportQueryError,
} from './client';
import { QueryTable } from './types';

const logger = createDevLogger('query', false);

export interface QueryMeta<TOptions, TReturn> {
  /**
   * Used to label logs.
   */
  label?: string;
  /**
   * Tables which should be considered changed after this query is executed.
   */
  tableEffects: TableParam<TOptions, TReturn>;
  /**
   * Tables where changes cause this query to become stale. (If it's a live
   * query, changes to these tables should trigger a re-fetch)
   */
  tableDependencies: TableParam<TOptions>;
}

export interface QueryCtx {
  db: AnySqliteTransaction | AnySqliteDatabase;
  pendingEffects: Set<QueryTable>;
  meta: QueryMeta<any, never>;
  /**
   * Label of the outermost transaction on this ctx. Lives on the ctx (not
   * meta) because meta is shared across concurrent invocations of the same
   * wrapped query — storing the flag on meta caused concurrent calls to
   * falsely detect each other as "nested", bypassing the transaction queue.
   */
  rootTransaction?: string | null;
  /**
   * Subscription handlers can overlap while awaiting the network. Serialize
   * their database calls on the transaction queue so even a single-statement
   * write cannot accidentally join another handler's transaction.
   */
  queryAccess?: 'queued' | 'exclusive';
  /** Recheck the owner of a subscription before starting work and committing. */
  isCurrent?: () => boolean;
}

export type WrappedQuery<TOptions, TReturn> = (TOptions extends QueryCtx
  ? (ctx?: QueryCtx) => Promise<TReturn>
  : (options: TOptions, ctx?: QueryCtx) => Promise<TReturn>) & {
  meta: QueryMeta<TOptions, TReturn>;
};

type QueryFn<TOptions, TReturn> = TOptions extends QueryCtx
  ? (ctx: QueryCtx) => Promise<TReturn>
  : (options: TOptions, ctx: QueryCtx) => Promise<TReturn>;

type TableParam<TOptions, TReturn = void> =
  | QueryTable[]
  | (TOptions extends QueryCtx
      ? () => QueryTable[]
      : (options: TOptions, result: TReturn) => QueryTable[]);

export const createReadQuery = <TOptions, TReturn>(
  label: string,
  queryFn: QueryFn<TOptions, TReturn>,
  tableDependencies: TableParam<TOptions>
): WrappedQuery<TOptions, TReturn> => {
  return createQuery<TOptions, TReturn>(queryFn, {
    label,
    tableEffects: [],
    tableDependencies,
  });
};

export const createWriteQuery = <TOptions, TReturn>(
  label: string,
  queryFn: QueryFn<TOptions, TReturn>,
  tableEffects: TableParam<TOptions, TReturn>
): WrappedQuery<TOptions, TReturn> => {
  return createQuery(queryFn, {
    label,
    tableEffects,
    tableDependencies: [],
  });
};

export const createQuery = <TOptions, TReturn>(
  queryFn: QueryFn<TOptions, TReturn>,
  meta: QueryMeta<TOptions, TReturn>
): WrappedQuery<TOptions, TReturn> => {
  if (queryFn.length === 0) {
    console.warn(
      'invalid queryFn:',
      meta.label,
      'missing context arg. this can also be caused by query functions having default parameters.'
    );
  }
  // Wrap query function to trigger table events
  async function wrappedQuery(
    options?: TOptions,
    ctx?: QueryCtx
  ): Promise<TReturn> {
    const startTime = Date.now();
    // Resolve arguments based on parameter count of query function
    const [ctxArg, runQuery] = hasNoOptions(queryFn)
      ? [
          options as QueryCtx | undefined,
          (innerCtx: QueryCtx) => queryFn(innerCtx),
        ]
      : [
          ctx as QueryCtx | undefined,
          (innerCtx: QueryCtx) => queryFn(options as TOptions, innerCtx),
        ];
    // Run the query, ensuring that we have a context set.
    return withCtxOrDefault(meta, ctxArg, async (resolvedCtx) => {
      try {
        const result =
          resolvedCtx.queryAccess === 'queued' && !resolvedCtx.rootTransaction
            ? await enqueueQuery(resolvedCtx, () =>
                runQuery({ ...resolvedCtx, queryAccess: 'exclusive' })
              )
            : await runQuery(resolvedCtx);
        logger.log(meta.label + ':end', Date.now() - startTime + 'ms');
        // Pass pending table effects to query context
        if (meta?.tableEffects) {
          const effects =
            typeof meta.tableEffects === 'function'
              ? meta.tableEffects(options!, result)
              : meta.tableEffects;
          if (effects.length) {
            effects.forEach((e) => resolvedCtx.pendingEffects.add(e));
          }
        }
        return result;
      } catch (e) {
        if (resolvedCtx.isCurrent?.() !== false && shouldReportQueryError(e)) {
          logger.trackEvent(AnalyticsEvent.ErrorDatabaseQuery, {
            label: meta.label,
            error: e,
            errorMessage: e.message,
            severity: AnalyticsSeverity.Critical,
          });
        }
        throw e;
      }
    });
  }
  return Object.assign(wrappedQuery, {
    meta,
  }) as WrappedQuery<TOptions, TReturn>;
};

function hasNoOptions<TReturn>(
  fn: QueryFn<any, TReturn>
): fn is QueryFn<QueryCtx, TReturn> {
  return fn.length !== 2;
}

/**
 * Shorthand method to run a callback against a new write context.
 */
export async function batchEffects<T>(
  label: string,
  queryFn: (ctx: QueryCtx) => Promise<T>
) {
  return withCtxOrDefault(
    { label, tableDependencies: [], tableEffects: [] },
    null,
    queryFn
  );
}

/**
 * Executes queryFn, ensuring ctx is set. Will use the supplied context, or
 * create one if missing.
 */
export async function withCtxOrDefault<T>(
  meta: QueryCtx['meta'],
  ctx: QueryCtx | null | undefined,
  queryFn: (ctx: QueryCtx) => T
) {
  // If called with a context, just execute the query directly
  if (ctx) {
    return queryFn(ctx);
  }

  // Run query, passing pendingEffects with context to collect effects.
  const pendingEffects = new Set<QueryTable>();
  const result = await queryFn({ meta, pendingEffects, db: client });

  invalidateTables(pendingEffects, meta.label);
  return result;
}

const pendingQueries: (() => Promise<void>)[] = [];
let isRunning = false;

async function runQueries() {
  if (isRunning) return;
  isRunning = true;
  while (pendingQueries.length) {
    await pendingQueries.shift()!();
  }
  isRunning = false;
}

function checkOwner(ctx: QueryCtx) {
  if (ctx.isCurrent?.() === false) {
    throw new Error('Query cancelled after client change');
  }
}

function enqueueQuery<T>(ctx: QueryCtx, fn: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    pendingQueries.push(async () => {
      try {
        checkOwner(ctx);
        resolve(await fn());
      } catch (error) {
        reject(error);
      }
    });
    void runQueries();
  });
}

const txLogger = createDevLogger('tx', false);

/**
 * Creates a new context that will run operations against a transaction.
 * Executes the handler directly if already in a transaction.
 */
export async function withTransactionCtx<T>(
  ctx: QueryCtx,
  handler: (ctx: QueryCtx) => Promise<T>
): Promise<T> {
  txLogger.log(ctx.meta.label, 'tx:enqueue');

  // If we're already in a transaction on THIS ctx, run the handler directly.
  // This flag lives on ctx (not meta) so it only reflects the current
  // invocation — see note in QueryCtx.
  if (ctx.rootTransaction) {
    txLogger.log(ctx.meta.label, 'tx:already-in');
    try {
      txLogger.trackEvent('running nested transaction', {
        isNested: true,
        rootTransactionLabel: ctx.rootTransaction,
        label: ctx.meta.label,
      });
      const result = await handler(ctx);
      txLogger.log(ctx.meta.label, 'tx:run');
      return result;
    } catch (e) {
      txLogger.log(ctx.meta.label, 'tx:error', e);
      if (shouldReportQueryError(e)) {
        txLogger.trackError('transaction error', {
          isNested: true,
          rootTransactionLabel: ctx.rootTransaction,
          label: ctx.meta.label,
          error: e,
        });
      }
      throw e;
    }
  }

  // A queued query already owns its turn on this connection.
  async function runTransaction() {
    txLogger.log(ctx.meta.label, 'tx:handler');

    try {
      await ctx.db.run(sql`BEGIN`);
      ctx.rootTransaction = ctx.meta.label;
      txLogger.log(ctx.meta.label, 'tx:begin');

      const result = await handler(ctx);
      txLogger.log(ctx.meta.label, 'tx:run');

      checkOwner(ctx);
      await ctx.db.run(sql`COMMIT`);
      ctx.rootTransaction = null;
      txLogger.log(ctx.meta.label, 'tx:commit');
      return result;
    } catch (e) {
      txLogger.log('tx:error', e);
      if (ctx.isCurrent?.() !== false && shouldReportQueryError(e)) {
        txLogger.trackError('DB Transaction Error', {
          label: ctx.meta.label,
          error: e,
        });
      }
      try {
        await ctx.db.run(sql`ROLLBACK`);
      } catch (rollbackError) {
        if (shouldReportQueryError(rollbackError)) {
          txLogger.trackError('DB Transaction Rollback Error', {
            label: ctx.meta.label,
            error: rollbackError,
          });
        }
      }
      ctx.rootTransaction = null;
      throw e;
    }
  }
  return ctx.queryAccess === 'exclusive'
    ? runTransaction()
    : enqueueQuery(ctx, runTransaction);
}
