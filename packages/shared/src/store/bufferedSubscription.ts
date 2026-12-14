import _ from 'lodash';

import { QueryCtx, batchEffects } from '../db/query';
import type { TableName } from '../db/types';
import { createDevLogger } from '../debug';

const logger = createDevLogger('bufferedSubscription', false);

type BufferedSubscription<T> = {
  handler: (update: T[], ctx: QueryCtx) => Promise<void>;
  buffered: T[];
  urgent: boolean;
};

const bufferedSubscriptions: BufferedSubscription<any>[] = [];

export function createHandler<T>(
  handler: (update: T, ctx: QueryCtx) => Promise<void>,
  isUrgent?: (update: T) => boolean
) {
  return createBatchHandler<T>(async (updates, ctx) => {
    for (const update of updates) {
      try {
        await handler(update, ctx);
      } catch (e) {
        logger.trackError('failed to process buffered event', e);
      }
    }
  }, isUrgent);
}

export function createBatchHandler<T>(
  handler: (update: T[], ctx: QueryCtx) => Promise<void>,
  isUrgent?: (update: T) => boolean
) {
  const bufferedSubscription: BufferedSubscription<T> = {
    handler,
    buffered: [],
    urgent: false,
  };
  bufferedSubscriptions.push(bufferedSubscription);
  return (update: T) => {
    bufferedSubscription.buffered.push(update);
    triggerPending();
    if (isUrgent?.(update) && !flushing) {
      bufferedSubscription.urgent = true;
      urgentTimer ??= setTimeout(() => flushPending(true), 16);
      // Keep table refreshes bounded even in a continuous stream of posts.
      deadlineTimer ??= setTimeout(() => {
        triggerPending.cancel();
        return flushPending(false);
      }, 1000);
    }
  };
}

const triggerPending = _.debounce(() => flushPending(false), 200);
const pendingTables = new Set<TableName>();
let urgentTimer: ReturnType<typeof setTimeout> | undefined;
let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
let flushing = false;
let regularFlushDue = false;

async function flushPending(urgent: boolean) {
  clearTimeout(urgentTimer);
  urgentTimer = undefined;
  if (!urgent) {
    clearTimeout(deadlineTimer);
    deadlineTimer = undefined;
  }
  // A later delete must not overtake an insert waiting for its transaction.
  if (flushing) {
    regularFlushDue = true;
    return;
  }
  flushing = true;
  try {
    await batchEffects('pendingSubscriptions', async (ctx) => {
      if (!urgent) {
        pendingTables.forEach((table) => ctx.pendingEffects.add(table));
        pendingTables.clear();
      }
      logger.log('processing pending events');
      for (const bufferedSubscription of bufferedSubscriptions) {
        // Preserve order within the subscription carrying the post. Other
        // subscriptions, especially unread counters, can still batch writes.
        if (urgent && !bufferedSubscription.urgent) continue;
        bufferedSubscription.urgent = false;
        const { handler, buffered } = bufferedSubscription;
        if (buffered.length > 0) {
          logger.log('processing buffered events', buffered);
          bufferedSubscription.buffered = [];
          try {
            await handler(buffered, ctx);
          } catch (e) {
            logger.trackError('failed to process buffered event', e);
          }
        }
      }
      // Row changes update individual posts immediately. Share table reads
      // with the regular batch unless it came due during a slow handler.
      if (urgent && deadlineTimer !== undefined) {
        ctx.pendingEffects.forEach((table) => pendingTables.add(table));
        ctx.pendingEffects.clear();
      }
    });
  } finally {
    flushing = false;
    if (regularFlushDue) {
      regularFlushDue = false;
      void flushPending(false);
    }
  }
}
