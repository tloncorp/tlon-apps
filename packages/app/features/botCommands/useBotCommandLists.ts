import { useQuery } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { createDevLogger, queryClient } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useEffect } from 'react';

import { createSharedFeed, readAlongsideFeed } from '../automations/sharedFeed';

const logger = createDevLogger('botCommandLists', false);

export const botCommandListsQueryKey = ['botCommandLists'] as const;

// Every list the user's ship holds, or null when its desk does not serve
// them.
type CommandLists = api.StewardCommandLists | null;

function cachedLists() {
  return queryClient.getQueryData<CommandLists>(botCommandListsQueryKey);
}

// Facts the feed has delivered, so a read of the lists can tell that one
// arrived while it was out.
let feedFacts = 0;

// Advances with every new watch and every gap. A change made while no watch
// was in place reaches neither the feed nor a read made before the new watch,
// so a read that sees this move is made again.
let watchGeneration = 0;

function applyUpdate(update: api.StewardCommandsUpdate) {
  if (update.type === 'unknown') return;
  feedFacts += 1;
  // Before the first read lands there is no map to change, and a map built
  // from changes alone would read as complete. The read that is out sees
  // this fact and reads again.
  const lists = cachedLists();
  if (!lists) return;
  const next = { ...lists };
  if (update.type === 'set') {
    next[update.ship] = update.commands;
  } else {
    delete next[update.ship];
  }
  queryClient.setQueryData<CommandLists>(botCommandListsQueryKey, next);
}

// The feed sends nothing on subscribe, so every time its watch may have
// missed a change the lists are read again.
const retainCommandsFeed = createSharedFeed<api.StewardCommandsUpdate>({
  open: (onUpdate, onRejected, onReplaced) => {
    watchGeneration += 1;
    return api.subscribeToStewardCommands(onUpdate, onRejected, onReplaced);
  },
  close: (id) => api.unsubscribe(id),
  onUpdate: applyUpdate,
  onGap: () => {
    watchGeneration += 1;
    void queryClient.invalidateQueries({ queryKey: botCommandListsQueryKey });
  },
  shouldReopen: () =>
    api.getDeskSupportsBotCommandsState() === true && cachedLists() !== null,
});

// A desk that does not serve the lists: one known to be older than the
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

async function readCommandLists(): Promise<CommandLists> {
  for (;;) {
    // Subscribe first: a change the ship makes after this read but before
    // the watch was taken would reach neither.
    await retainCommandsFeed.ready();
    const generation = watchGeneration;
    const lists = await readUnderWatch();
    // React Query joins a read already out rather than starting one for a
    // new watch, so this one checks for itself.
    if (lists === null || generation === watchGeneration) return lists;
  }
}

async function readUnderWatch(): Promise<CommandLists> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const lists = await readAlongsideFeed(
        api.getStewardCommandLists,
        () => feedFacts,
        { keptByFeed: () => cachedLists() ?? undefined }
      );
      // The feed gives up on a ship that turned it down; this read has just
      // shown the ship serves the lists.
      retainCommandsFeed.wake();
      return lists;
    } catch (error) {
      if (isNotServed(error)) {
        return null;
      }
      if (attempt < READ_RETRY_DELAYS_MS.length) {
        await new Promise((resolve) =>
          setTimeout(resolve, READ_RETRY_DELAYS_MS[attempt])
        );
        continue;
      }
      logger.trackError('Failed to read bot command lists', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}

/**
 * The command list a Harness bot published, as the user's own ship mirrors
 * it, while a DM with a bot the user owns is open. Undefined elsewhere, and
 * until a read has succeeded, which leaves the popup on the static list; after
 * that, a failed read keeps the list last read. Nothing is sent until sync
 * start has set the capability flag to true.
 */
export function useBotCommandList(
  channel: db.Channel | null | undefined
): api.StewardCommand[] | undefined {
  const supported = store.useDeskSupportsBotCommands() === true;
  const bot = store.useOwnedHarnessBotDm(channel);
  const enabled = supported && bot !== null;

  useEffect(() => {
    if (!enabled) return undefined;
    const release = retainCommandsFeed();
    // Lists cached before were not followed while the feed was closed, and
    // nothing goes stale with time. A read the mount already started is
    // joined, not repeated.
    void queryClient.invalidateQueries(
      { queryKey: botCommandListsQueryKey },
      { cancelRefetch: false }
    );
    return release;
  }, [enabled]);

  const { data } = useQuery<CommandLists>({
    queryKey: botCommandListsQueryKey,
    queryFn: readCommandLists,
    enabled,
    refetchOnMount: 'always',
    retry: false,
  });

  return enabled && bot && data ? data[api.preSig(bot)] : undefined;
}
