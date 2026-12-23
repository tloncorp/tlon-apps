import { useQuery } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { createDevLogger, queryClient } from '@tloncorp/shared';
import { useEffect } from 'react';

import { createSharedFeed, readAlongsideFeed } from './sharedFeed';

/** A change to one ship's entry in a mirror %steward keeps. */
export type StewardMirrorUpdate<Entry> =
  | { type: 'set'; ship: string; entry: Entry }
  | { type: 'gone'; ship: string }
  | { type: 'unknown' };

// The entries the user's ship holds, keyed by `~ship`, or null when its desk
// does not serve them.
type Entries<Entry> = Record<string, Entry> | null;

// A desk that does not serve the mirror: one known to be older than the
// module, which the request is never sent to, or one that answers "not
// found".
function isNotServed(error: unknown) {
  return (
    error instanceof api.DeskUnsupportedError ||
    (error instanceof api.BadResponseError && error.status === 404)
  );
}

// The waits before reading again after a failed read.
const READ_RETRY_DELAYS_MS = [1_000, 3_000];

/**
 * A read-only copy of one of the mirrors %steward keeps of its trusted bots,
 * held in the React Query cache under `queryKey` while anything uses it. Its
 * feed sends nothing on subscribe, so the entries are read once the watch is
 * taken, and read again whenever the watch may have missed a change.
 */
export function createStewardMirror<Entry>({
  name,
  queryKey,
  subscribe,
  read,
  isSupported,
}: {
  /** Names the mirror in the logs and in the one error a failed read reports. */
  name: string;
  queryKey: readonly unknown[];
  subscribe: (
    onUpdate: (update: StewardMirrorUpdate<Entry>, id?: number) => void,
    onRejected: (error: unknown) => void,
    onQuit: (landed?: Promise<() => unknown>) => void
  ) => Promise<number>;
  read: () => Promise<Record<string, Entry>>;
  /** The client capability for the mirror: null until sync start sets it. */
  isSupported: () => boolean | null;
}) {
  const logger = createDevLogger(name, false);

  function cachedEntries() {
    return queryClient.getQueryData<Entries<Entry>>(queryKey);
  }

  // Facts the feed has delivered, so a read can tell that one arrived while
  // it was out.
  let feedFacts = 0;

  // Advances with every new watch and every gap. A change made while no
  // watch was in place reaches neither the feed nor a read made before the
  // new watch, so a read that sees this move is made again.
  let watchGeneration = 0;

  function applyUpdate(update: StewardMirrorUpdate<Entry>) {
    if (update.type === 'unknown') return;
    feedFacts += 1;
    // Before the first read lands there is no map to change, and a map
    // built from changes alone would read as complete. The read that is out
    // sees this fact and reads again.
    const entries = cachedEntries();
    if (!entries) return;
    const next = { ...entries };
    if (update.type === 'set') {
      next[update.ship] = update.entry;
    } else {
      delete next[update.ship];
    }
    queryClient.setQueryData<Entries<Entry>>(queryKey, next);
  }

  const retainFeed = createSharedFeed<StewardMirrorUpdate<Entry>>({
    open: (onUpdate, onRejected, onReplaced) => {
      watchGeneration += 1;
      return subscribe(onUpdate, onRejected, onReplaced);
    },
    close: (id) => api.unsubscribe(id),
    onUpdate: applyUpdate,
    onGap: () => {
      watchGeneration += 1;
      void queryClient.invalidateQueries({ queryKey });
    },
    shouldReopen: () => isSupported() === true && cachedEntries() !== null,
  });

  async function readEntries(): Promise<Entries<Entry>> {
    for (;;) {
      // Subscribe first: a change the ship makes after this read but before
      // the watch was taken would reach neither.
      await retainFeed.ready();
      const generation = watchGeneration;
      const entries = await readUnderWatch();
      // React Query joins a read already out rather than starting one for a
      // new watch, so this one checks for itself.
      if (entries === null || generation === watchGeneration) return entries;
    }
  }

  async function readUnderWatch(): Promise<Entries<Entry>> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const entries = await readAlongsideFeed(read, () => feedFacts, {
          keptByFeed: () => cachedEntries() ?? undefined,
        });
        // The feed gives up on a ship that turned it down; this read has
        // just shown the ship serves the mirror.
        retainFeed.wake();
        return entries;
      } catch (error) {
        if (isNotServed(error)) {
          return null;
        }
        if (attempt < READ_RETRY_DELAYS_MS.length) {
          await new Promise((resolve) =>
            setTimeout(resolve, READ_RETRY_DELAYS_MS[attempt])
          );
          await retainFeed.ready();
          continue;
        }
        logger.trackError(`Failed to read ${name}`, {
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    }
  }

  /**
   * Every entry the user's ship holds, while `enabled`. Undefined until a
   * read has succeeded; after that, a failed read keeps the entries last
   * read. Null on a desk that does not serve the mirror.
   */
  function useEntries(enabled: boolean): Entries<Entry> | undefined {
    useEffect(() => {
      if (!enabled) return undefined;
      const release = retainFeed();
      // Entries cached before were not followed while the feed was closed,
      // and nothing goes stale with time. A read the mount already started
      // is joined, not repeated.
      void queryClient.invalidateQueries(
        { queryKey },
        { cancelRefetch: false }
      );
      return release;
    }, [enabled]);

    const { data } = useQuery<Entries<Entry>>({
      queryKey,
      queryFn: readEntries,
      enabled,
      refetchOnMount: 'always',
      retry: false,
    });
    return enabled ? data : undefined;
  }

  return { useEntries };
}
