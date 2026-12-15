import _ from 'lodash';

import { invalidateTables } from '../db/changeListener';
import { QueryCtx, batchEffects } from '../db/query';
import type { TableName } from '../db/types';
import { createDevLogger } from '../debug';
import { getClientGeneration } from './session';

const logger = createDevLogger('bufferedSubscription', false);

// Only retain subscriptions with work to do. The flag means that at least
// one buffered event needs the short timer.
type Drain = (early: boolean) => Promise<void>;
const pending = new Map<Drain, boolean>();
let pendingTables = new Set<TableName>();
let urgentTimer: ReturnType<typeof setTimeout> | undefined;
const triggerPending = _.debounce(() => flushPending(false), 200, {
  maxWait: 1000,
});

export function createHandler<T>(
  handler: (update: T, ctx: QueryCtx) => Promise<void>,
  isUrgent?: (update: T) => boolean
) {
  return createBatchHandler<T>(async (updates, ctx) => {
    const generation = getClientGeneration();
    for (const update of updates) {
      if (generation !== getClientGeneration()) return;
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
  const generation = getClientGeneration();
  let buffered: T[] = [];
  let running = false;
  let due: 'early' | 'regular' | undefined;

  // Serialize each stream so a delete can't overtake an insert. Other streams
  // can keep receiving messages while this handler waits for the network.
  async function drain(early: boolean) {
    if (running) {
      if (!early) due = 'regular';
      else due ??= 'early';
      return;
    }
    pending.delete(drain);
    const updates = buffered;
    buffered = [];
    if (generation !== getClientGeneration()) return;
    running = true;
    const tables = pendingTables;
    try {
      await batchEffects('pendingSubscriptions', async (ctx) => {
        try {
          await handler(updates, { ...ctx, queryAccess: 'queued' });
        } catch (e) {
          logger.trackError('failed to process buffered event', e);
        }
        // If the regular flush already ran while this handler was busy,
        // let batchEffects publish the changes immediately.
        if (early && tables === pendingTables) {
          ctx.pendingEffects.forEach((table) => tables.add(table));
          ctx.pendingEffects.clear();
        }
      });
    } finally {
      running = false;
      if (due) {
        const next = due;
        due = undefined;
        void drain(next === 'early');
      }
    }
  }

  return (update: T) => {
    if (generation !== getClientGeneration()) return;
    buffered.push(update);
    const urgent = isUrgent?.(update) ?? false;
    pending.set(drain, urgent || pending.get(drain) === true);
    triggerPending();
    if (urgent) urgentTimer ??= setTimeout(() => flushPending(true), 16);
  };
}

function flushPending(early: boolean) {
  clearTimeout(urgentTimer);
  urgentTimer = undefined;
  if (!early) {
    invalidateTables(pendingTables, 'pendingSubscriptions');
    pendingTables = new Set();
  }
  for (const [drain, urgent] of pending) {
    if (!early || urgent) void drain(early);
  }
}
