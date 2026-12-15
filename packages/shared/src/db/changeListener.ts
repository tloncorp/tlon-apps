import { createDevLogger } from '../debug';
import { perfEnabled, perfMark } from '../perfLog';
import { queryClient } from './reactQuery';
import type { QueryTable } from './types';

const logger = createDevLogger('db:changeListener', false);

let postEvents = new Set<string>();
let tableEffects = new Set<QueryTable>();
let pendingFlush: ReturnType<typeof setTimeout> | undefined;
let writeLabel: string | undefined;

type ChangeRow = {
  id?: string;
  post_id?: string;
  thread_id?: string;
  item_type?: string;
  item_id?: string;
};

function scheduleFlush() {
  pendingFlush ??= setTimeout(flush, 0);
}

// A full table write refreshes every reader. Scoped writes skip only the
// projections they are known to leave unchanged.
const affectedReaders: Partial<Record<QueryTable, QueryTable[]>> = {
  posts: ['posts', 'postPreviews'],
  postHistory: ['posts'],
  channels: ['channels', 'groupChannels'],
  dmChannels: ['channels'],
  channelUnreads: ['channelUnreads', 'groupChannelUnreads'],
  dmUnreads: ['channelUnreads'],
};

export function invalidateTables(effects: Set<QueryTable>, label?: string) {
  if (!effects.size) return;
  writeLabel = tableEffects.size ? 'batch' : label;
  // Expand each write independently. A history page and a preview edit can
  // arrive in the same tick, in either order.
  for (const effect of effects) {
    const readers = affectedReaders[effect];
    if (readers) readers.forEach((table) => tableEffects.add(table));
    else tableEffects.add(effect);
  }
  scheduleFlush();
}

// React Query scans its cache for every invalidateQueries call, including
// exact-key calls. Match the whole batch in one pass over each candidate set.
export function flush() {
  if (pendingFlush == null) return;
  clearTimeout(pendingFlush);
  pendingFlush = undefined;
  const posts = postEvents;
  const tables = tableEffects;
  const label = writeLabel;
  writeLabel = undefined;
  postEvents = new Set();
  tableEffects = new Set();

  const stop = perfMark('invalidateQueries');
  let scanned = 0;
  let invalidated = 0;
  queryClient.invalidateQueries({
    predicate: ({ queryKey }) => {
      scanned++;
      const [key, deps] = queryKey;
      // The prefix also covers ['post', id, 'reference']. Inactive entries
      // must be marked stale so they refetch on their next mount.
      if (key === 'post' && typeof deps === 'string' && posts.has(deps)) {
        invalidated++;
        return true;
      }
      if (tables.size && deps instanceof Set) {
        for (const table of deps) {
          if (tables.has(table)) {
            invalidated++;
            return true;
          }
        }
      }
      return false;
    },
  });
  if (perfEnabled()) {
    stop({
      label: label ?? 'postChanges',
      scanned,
      invalidated,
      posts: posts.size,
      effects: Array.from(tables).join(','),
    });
  }
}

export function handleChange({
  table,
  operation,
  row,
}: {
  table: string;
  operation: 'INSERT' | 'UPDATE' | 'DELETE';
  /** Raw row data with snake case keys, including the old row on delete. */
  row?: ChangeRow;
}) {
  logger.log('handleChange, Received change', { table, operation, row });
  if (!row) return;

  // A post can already be cached as null before its first insert. Reactions,
  // unreads and thread volume settings are joined into the same post query.
  let postId: string | undefined;
  if (table === 'posts') postId = row.id;
  if (table === 'post_reactions') postId = row.post_id;
  if (table === 'thread_unreads') postId = row.thread_id;
  if (table === 'volume_settings' && row.item_type === 'thread') {
    postId = row.item_id;
  }
  if (postId) {
    postEvents.add(postId);
    // The platform may drain the change log after the write's own tick.
    scheduleFlush();
  }
}
