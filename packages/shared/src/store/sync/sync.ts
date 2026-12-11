import * as api from '@tloncorp/api';
import { GetChangedPostsOptions } from '@tloncorp/api';
import { extractClientVolumes } from '@tloncorp/api/client/activity';
import { fetchChangesSince } from '@tloncorp/api/client/changesApi';
import { isLanyardMockEnabled } from '@tloncorp/api/dev/lanyardMock';
import { ChannelStatus } from '@tloncorp/api/http-api';
import { backOff } from 'exponential-backoff';
import _ from 'lodash';

import * as db from '../../db';
import { QueryCtx, batchEffects, withTransactionCtx } from '../../db/query';
import { queryClient } from '../../db/reactQuery';
import { SETTINGS_SINGLETON_KEY } from '../../db/schema';
import { runIfDev } from '../../debug';
import { AnalyticsEvent, AnalyticsSeverity } from '../../domain';
import { httpStatusFromError, isIgnoredError } from '../../errorReporting';
import {
  MIN_GROUPS_VERSION,
  activityVersionSupportsNotes,
  deskVersionSupportsAutomations,
  deskVersionCountsAllSeats,
  deskVersionServesRosterPages,
  deskVersionSupportsBuckets,
  deskVersionSupportsStewardPrompts,
  deskVersionSupportsTaskRuns,
  deskVersionSupportsStewardBots,
  deskVersionKeepsDiscoveryCursor,
  activityVersionSupportsReactions,
  classifyDeskVersion,
} from '../../logic';
import { perfMark, perfTime } from '../../perfLog';
import {
  INFINITE_ACTIVITY_QUERY_KEY,
  resetActivityFetchers,
} from '../../store/useActivityFetchers';
import { createDeferred } from '../../utils/deferred';
import { persistUnreads } from '../activityActions';
import {
  getPostIdFromBotReplyMessageId,
  setCachedBotReplyFeedback,
  toCachedBotReplyFeedback,
} from '../botReplyFeedback';
import { createBatchHandler, createHandler } from '../bufferedSubscription';
import * as LocalCache from '../cachedData';
import { addContacts, updateContactMetadata } from '../contactActions';
import { updateChannelSections } from '../groupActions';
import { verifyUserInviteLink } from '../inviteActions';
import {
  discoverContacts,
  invokeContactsMatchedHandler,
  isContactDiscoveryRateLimited,
  partitionDiscoveryMatches,
} from '../lanyardActions';
import { useLureState } from '../lure';
import {
  markNotesNotebookStaleForNoteEvent,
  recheckAllNotesNotebooksJoined,
  recheckNotesNotebookJoined,
} from '../notesActions';
import { verifyPostDelivery } from '../postActions/verifyPostDelivery';
import { clearPresenceState, handlePresenceEvent } from '../presence';
import {
  getClientGeneration,
  getSession,
  isDeskGated,
  setSession,
  updateSession,
} from '../session';
import { migrateLegacyContextLensFlag } from '../settingsActions';
import { SyncCtx, SyncPriority, syncQueue } from '../syncQueue';
import { getSystemContacts } from '../systemContactsApi';
import {
  recordThreadPostsReceived,
  recordThreadPostDeleted,
} from '../threadSyncTelemetry';
import { clearChannelPostsQueries } from '../useChannelPosts/queries';
import { addToChannelPosts } from '../useChannelPosts/subscriptions';
import { logger } from './logger';
import { syncContacts } from './syncContacts';
import { syncGroup } from './syncGroup';
import { updateLastActivityTime } from './updateLastActivityTime';

// Used to keep track of which groups/channels we're a part of. If we
// see something new, we refetch init data. Fallback in case we miss
// something over %channels or %groups
const joinedGroupsAndChannels = new Set<string>();

type ForegroundDmPage = {
  channelId: string;
  generation: number;
  signal: AbortSignal;
  loaded: Promise<void>;
  firstScreen?: Promise<void>;
  page?: Awaited<ReturnType<typeof api.getChannelPosts>>;
};
let foregroundDm: ForegroundDmPage | undefined;
let foregroundQueueSlot: { generation: number; queued: () => void } | undefined;

// Give an already opening bot tab a short window before bulk work takes all
// three queue workers. A slow page or a different starting tab must never
// hold the rest of startup indefinitely.
async function brieflyWaitForForegroundData(
  work: Promise<unknown>,
  timeoutMs = 500
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      work,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// The bot tab already knows its address on first login. Fetch its first page
// alongside init. Only init can confirm membership and publish it to SQLite.
export function prefetchMissingBotDm(
  channelId: string,
  signal: AbortSignal,
  firstScreen?: Promise<void>
) {
  const pending = syncQueue.add(
    'foreground bot DM',
    { priority: SyncPriority.High + 1, abortSignal: signal },
    // The first screen asks for 20 visible rows. Leave room for deleted
    // rows and let normal sequence-based paging fetch older history.
    () => api.getChannelPosts({ channelId, mode: 'newest', count: 24 })
  );
  const generation = getClientGeneration();
  const request: ForegroundDmPage = {
    channelId,
    signal,
    generation,
    firstScreen,
    loaded: pending.then((page) => {
      if (!signal.aborted && getClientGeneration() === generation)
        request.page = page;
    }),
  };
  if (foregroundQueueSlot?.generation === generation)
    foregroundQueueSlot.queued();
  foregroundDm = request;
  signal.addEventListener(
    'abort',
    () => {
      if (foregroundDm === request) foregroundDm = undefined;
    },
    { once: true }
  );
  return request.loaded;
}

async function publishForegroundDm(
  init: Awaited<ReturnType<typeof api.getInitData>>,
  cachedDmIds: string[]
) {
  const request = foregroundDm;
  if (
    !request ||
    request.signal.aborted ||
    request.generation !== getClientGeneration() ||
    cachedDmIds.includes(request.channelId)
  )
    return;
  const { channelId } = request;
  const channel = init.channels.find(
    (c) => c.id === channelId && c.type === 'dm' && !c.isDmInvite
  );
  if (!channel || init.blockedUsers.includes(channelId)) return;

  // Init and history race on a fresh login. If the snapshot wins narrowly,
  // let the focused page finish before bulk roster writes occupy SQLite.
  if (!request.page)
    await brieflyWaitForForegroundData(request.loaded.catch(() => {}));
  const page = request.page;
  if (!page) return;

  // Commit and notify before unrelated workspace roster writes. The list
  // needs the channel, its unread anchor, and its messages in the same commit.
  return batchEffects('initial foreground DM', (ctx) =>
    withTransactionCtx(ctx, async (tx) => {
      if (
        foregroundDm !== request ||
        request.signal.aborted ||
        request.generation !== getClientGeneration() ||
        (await db.getChannel({ id: channelId }, tx))
      )
        return;
      await db.insertChannels([channel], tx);
      const unread = init.unreads.channelUnreads.find(
        (item) => item.channelId === channelId
      );
      if (unread && !(await db.getChannelUnread({ channelId }, tx)))
        await db.insertChannelUnreads([unread], tx);
      await db.insertChannelPosts({ posts: page.posts }, tx);
      if (page.newestSequenceNum != null) {
        await db.setLatestChannelSequenceNum(
          { channelId, sequenceNum: page.newestSequenceNum },
          tx
        );
      }
      await db.insertBlockedContacts({ blockedIds: init.blockedUsers }, tx);
      const hidden = new Set(init.hiddenPostIds);
      for (const post of page.posts.flatMap((p) => [p, ...(p.replies ?? [])])) {
        if (hidden.has(post.id))
          await db.updatePost({ id: post.id, hidden: true }, tx);
      }
      return channelId;
    })
  );
}

export const syncInitData = async (
  syncCtx?: SyncCtx,
  queryCtx?: QueryCtx,
  yieldWriter?: boolean,
  startup?: {
    onInitQueued?: () => void;
    beforeRosterWrites?: (firstScreen?: Promise<void>) => Promise<void>;
    onRosterStart?: () => void;
  }
): Promise<() => Promise<void>> => {
  // the init endpoint version is capability-picked, and while sync start now
  // resolves a fresh version before it gets here, that probe is allowed to fail
  // — apply the persisted capabilities first so this never runs on the defaults
  const generation = getClientGeneration();
  await syncReactionSupport();
  // captured before the fetch: only dms that existed when the snapshot was
  // requested can be reconciled away by it
  const dmCandidateIds = await db.getDmChannelIds(queryCtx);
  const pendingInit = syncQueue.add('init', syncCtx, () => api.getInitData());
  startup?.onInitQueued?.();
  const initData = await pendingInit;
  logger.crumb('got init data from api');
  initializeJoinedSet(initData.unreads);
  useLureState.getState().start();

  const writer = async () => {
    // A missing page falls back to the normal posts query.
    let publishedDm: string | undefined;
    if (
      yieldWriter &&
      !queryCtx?.rootTransaction &&
      generation === getClientGeneration()
    ) {
      try {
        const firstScreen = foregroundDm?.firstScreen;
        publishedDm = await publishForegroundDm(initData, dmCandidateIds);
        if (publishedDm) await startup?.beforeRosterWrites?.(firstScreen);
      } catch (error) {
        logger.trackError('Failed to publish initial DM', error);
      }
    }
    startup?.onRosterStart?.();
    await db
      .insertGroups({ groups: initData.groups }, queryCtx)
      .then(() => logger.crumb('inserted groups'));
    await db
      .setLeftGroups({ joinedGroupIds: initData.joinedGroups }, queryCtx)
      .then(() => logger.crumb('set left groups'));
    await db
      .insertUnjoinedGroups(initData.unjoinedGroups, queryCtx)
      .then(() => logger.crumb('inserted unjoined groups'));

    await db
      .insertChannels(
        publishedDm
          ? initData.channels.filter((c) => c.id !== publishedDm)
          : initData.channels,
        queryCtx
      )
      .then(() => logger.crumb('inserted channels'));
    // init carries the complete dm set, so anything missing from it is gone
    await db
      .deleteAbsentDmChannels(
        {
          keepIds: initData.channels.map((c) => c.id),
          candidateIds: dmCandidateIds,
        },
        queryCtx
      )
      .then(() => logger.crumb('reconciled dm channels'));
    await persistUnreads({
      unreads: publishedDm
        ? {
            ...initData.unreads,
            channelUnreads: initData.unreads.channelUnreads.filter(
              (u) => u.channelId !== publishedDm
            ),
          }
        : initData.unreads,
      ctx: queryCtx,
    }).then(() => logger.crumb('persisted unreads'));

    await db
      .insertPinnedItems(initData.pins, queryCtx)
      .then(() => logger.crumb('inserted pinned items'));

    // Store hidden post IDs to apply after posts are synced
    // This avoids the race condition where IDs arrive before posts exist
    if (initData.hiddenPostIds && initData.hiddenPostIds.length > 0) {
      (globalThis as any).__tempHiddenPostIds = initData.hiddenPostIds;
      logger.crumb(
        `stored ${initData.hiddenPostIds.length} hidden post IDs for later`
      );
    }
    await db
      .insertBlockedContacts({ blockedIds: initData.blockedUsers }, queryCtx)
      .then(() => logger.crumb('inserted blocked users'));

    await db
      .insertChannelPerms(initData.channelPerms, queryCtx)
      .then(() => logger.crumb('inserted channel perms'));
    // Straight from init now, alongside the channels whose writers arrive the
    // same way. Reading them separately meant a Bucket that appeared after
    // startup never got its writer roles at all.
    const buckets = initData.buckets;
    if (buckets.length > 0) {
      // Writers only. %groups does not model a channel's writer roles, so a
      // bucket keeps its own and this is the only place they come from --
      // but readability is %groups' alone, and insertGroups above has
      // already written those. updateChannel preserves them; passing them
      // here as [] would wipe every reader role off the channel.
      for (const snapshot of buckets) {
        const channelId = api.formatBucketsChannelId(snapshot.flag);
        // The init fetch and the %buckets subscription run concurrently, so a
        // writer change can already have been reduced from a fact by the time
        // this delayed init write runs. Writing unconditionally reinstalls the
        // older set, and with infinite staleness it stays visible until a
        // reconnect -- long enough for an admin to open permissions and save
        // the removed role back to the host.
        const held = await db.getBucket({ channelId }, queryCtx);
        if (held && held.revision > snapshot.state.revision) {
          continue;
        }
        await db.updateChannel(
          {
            id: channelId,
            writerRoles: snapshot.state.writers.map((roleId) => ({
              channelId,
              roleId,
            })),
          },
          queryCtx
        );
      }
      logger.crumb('inserted Bucket channel writers');
    }
    await db
      .insertChannelOrder(initData.channelPerms, queryCtx)
      .then(() => logger.crumb('inserted channel order'));
    await db
      .reconcileJoinedGroupChannels(
        { joinedChannelIds: initData.joinedGroupChannels },
        queryCtx
      )
      .then(() => logger.crumb('reconciled group channel membership'));
    void recheckAllNotesNotebooksJoined();
    updateLastActivityTime();
  };

  if (yieldWriter) {
    return writer;
  } else {
    await writer();
    return () => Promise.resolve();
  }
};

async function syncAddedGroupChannel(channel: db.Channel) {
  if (!channel.groupId) return;

  await syncGroup(channel.groupId, undefined, { force: true });
  await syncUnreads();
}

function initializeJoinedSet({
  channelUnreads,
  groupUnreads,
}: {
  channelUnreads: db.ChannelUnread[];
  groupUnreads: db.GroupUnread[];
}) {
  channelUnreads.forEach((u) => joinedGroupsAndChannels.add(u.channelId));
  groupUnreads.forEach((u) => joinedGroupsAndChannels.add(u.groupId));
}

const debouncedSyncInit = _.debounce(syncInitData, 3000, {
  leading: true,
  trailing: true,
});

function checkForNewlyJoined({
  channelUnreads,
  groupUnreads,
}: {
  channelUnreads: db.ChannelUnread[];
  groupUnreads: db.GroupUnread[];
}) {
  const unreadItems = [
    ...channelUnreads.map((u) => u.channelId),
    ...groupUnreads.map((u) => u.groupId),
  ];
  let atLeastOneNew = false;
  for (const item of unreadItems) {
    if (!joinedGroupsAndChannels.has(item)) {
      joinedGroupsAndChannels.add(item);
      atLeastOneNew = true;
    }
  }

  if (atLeastOneNew) {
    logger.log('found newly joined channel or group, resyncing init data');
    debouncedSyncInit();
  }
}

export const syncBlockedUsers = async (ctx?: SyncCtx) => {
  const blockedIds = await syncQueue.add('getBlockedUsers', ctx, () =>
    api.getBlockedUsers()
  );
  await db.insertBlockedContacts({ blockedIds });
};

/**
 * Thrown by `syncLatestChanges` when the fetch it was awaiting outlived the
 * freshness threshold, whatever held it up -- a slow or wedged request as well
 * as a suspension, since JS timers freeze while the app is backgrounded and the
 * elapsed time only says the threshold expired. Either way the data in hand may
 * no longer be current, and discarding it is the designed behaviour rather than
 * a failure, so `syncSince` reports this as an event instead of an error.
 */
export class StaleSyncDataError extends Error {
  readonly runningForMs: number;

  constructor(runningForMs: number) {
    super(`discarded fetched data, had been running for ${runningForMs}ms`);
    this.name = 'StaleSyncDataError';
    this.runningForMs = runningForMs;
  }
}

export const syncSince = async ({
  queryCtx,
  syncCtx = { priority: SyncPriority.High },
  callCtx = {},
  since,
  onFirstSyncQueued,
  pendingStartupPosts,
}: {
  pendingStartupPosts?: () => Promise<void> | undefined;
  queryCtx?: QueryCtx;
  syncCtx?: SyncCtx;
  callCtx?: { cause?: string; taskExecutionId?: string };
  since?: number;
  onFirstSyncQueued?: () => void;
} = {}) => {
  logger.log(`syncing since...`);
  const startedAt = Date.now();
  let result: 'success' | 'error' = 'success';
  let hadChanges: boolean | null = null;
  let unreadTargets: {
    channelUnreadCounts: Record<string, number>;
    groupUnreadCounts: Record<string, number>;
  } | null = null;
  let nodeBusyStatus: string | null = null;
  let postsCount: number | null = null;
  let neededToSyncLatestPosts = false;
  const generation = getClientGeneration();
  const ensureLatestPosts = async (ctx: QueryCtx) => {
    if (
      !(await db.headsSyncedAt.getValue()) &&
      generation === getClientGeneration()
    ) {
      neededToSyncLatestPosts = true;
      await syncLatestPosts(syncCtx, ctx, false, { throwOnError: true });
    }
  };
  let startupPosts: Promise<void> | undefined;
  try {
    await (queryCtx
      ? syncLatestChanges({
          since,
          syncCtx,
          queryCtx,
          callCtx,
          onFirstSyncQueued,
        }).then((summary) => {
          hadChanges = summary.hadChanges;
          unreadTargets = summary.unreadTargets;
          nodeBusyStatus = summary.nodeBusyStatus;
          postsCount = summary.postsCount;
        })
      : batchEffects('syncSince', async (batchCtx) => {
          const summary = await syncLatestChanges({
            since,
            syncCtx,
            queryCtx: batchCtx,
            callCtx,
            onFirstSyncQueued,
          });
          hadChanges = summary.hadChanges;
          unreadTargets = summary.unreadTargets;
          nodeBusyStatus = summary.nodeBusyStatus;
          postsCount = summary.postsCount;

          // Publish changes immediately. On a fresh login the startup writer
          // owns heads until it commits or fails, so retry only afterwards.
          startupPosts = pendingStartupPosts?.();
          if (!startupPosts) await ensureLatestPosts(batchCtx);
        }));
    if (startupPosts) {
      await startupPosts;
      if (generation === getClientGeneration())
        await batchEffects('startup heads fallback', ensureLatestPosts);
    }
  } catch (e) {
    result = 'error';
    if (e instanceof StaleSyncDataError) {
      // Expected: the fetch outlived the freshness threshold. Discarding is
      // the point, so report it as an event rather than an error.
      logger.trackEvent('sync since discarded stale data', {
        sync: 'syncLatestChanges',
        runningForMs: e.runningForMs,
        ...callCtx,
      });
    } else {
      logger.trackError('sync since failed', {
        error: e,
        ...callCtx,
      });
    }
  } finally {
    notifySyncSinceCompletion({
      cause: callCtx.cause,
      result,
      durationMs: Date.now() - startedAt,
      hadChanges,
      unreadTargets,
      nodeBusyStatus,
      postsCount,
      neededToSyncLatestPosts,
    });
  }
  logger.log(`sync since complete`);
  updateSession({ isSyncing: false });
  return result;
};

type SyncSinceCompletion = {
  cause?: string;
  result: 'success' | 'error';
  durationMs: number;
  hadChanges: boolean | null;
  nodeBusyStatus: string | null;
  postsCount: number | null;
  neededToSyncLatestPosts: boolean;
  unreadTargets: {
    channelUnreadCounts: Record<string, number>;
    groupUnreadCounts: Record<string, number>;
  } | null;
};

const syncSinceCompletionObservers = new Set<
  (event: SyncSinceCompletion) => void
>();

function notifySyncSinceCompletion(event: SyncSinceCompletion) {
  syncSinceCompletionObservers.forEach((observer) => observer(event));
}

export function observeSyncSinceCompletion(
  observer: (event: SyncSinceCompletion) => void
) {
  syncSinceCompletionObservers.add(observer);
  return () => {
    syncSinceCompletionObservers.delete(observer);
  };
}

export const syncLatestChanges = async ({
  syncCtx,
  queryCtx,
  callCtx = {},
  since,
  onFirstSyncQueued,
}: {
  syncCtx?: SyncCtx;
  queryCtx?: QueryCtx;
  callCtx?: { cause?: string; taskExecutionId?: string };
  since?: number;
  onFirstSyncQueued?: () => void;
  yieldWriter?: boolean;
}): Promise<{
  hadChanges: boolean;
  nodeBusyStatus: string | null;
  postsCount: number | null;
  unreadTargets: {
    channelUnreadCounts: Record<string, number>;
    groupUnreadCounts: Record<string, number>;
  } | null;
}> => {
  const start = Date.now();
  const savedCursor = await db.changesSyncedAt.getValue();
  const syncFrom = since || (savedCursor ?? start);

  const threeDaysAgo = start - 3 * 24 * 60 * 60 * 1000;
  if (syncFrom < threeDaysAgo) {
    logger.trackEvent('Sync latest stale, falling back');
    try {
      await debouncedSyncInit(syncCtx);
      await db.changesSyncedAt.setValue(start);
    } catch (e) {
      logger.trackError('Failed latest changes fallback', e);
      throw e;
    }
    return {
      hadChanges: true,
      nodeBusyStatus: null,
      postsCount: null,
      unreadTargets: null,
    };
  }

  // the changes endpoint version is capability-picked, and this also runs
  // outside sync start (background sync, foregrounding) where nothing has
  // resolved a fresh version — apply the persisted capabilities first so a
  // notes-capable ship's first window doesn't fetch v8 (which drops note
  // sources) and advance the cursor past them
  await syncReactionSupport();

  const perfStop = perfMark('syncLatestChanges.total');
  const result = await perfTime(
    'syncLatestChanges.fetch',
    () => {
      const changes = syncQueue.add('latestChanges', syncCtx, () =>
        fetchChangesSince(syncFrom)
      );
      if (savedCursor === null && since === undefined) onFirstSyncQueued?.();
      return changes;
    },
    (r) => ({
      posts: r.posts.length,
      groups: r.groups.length,
      contacts: r.contacts.length,
      channelUnreads: r.unreads.channelUnreads.length,
      groupUnreads: r.unreads.groupUnreads.length,
      threadUnreads: r.unreads.threadActivity.length,
    })
  );
  logger.trackEvent('sync changes debug', {
    context: 'fetched changes',
    ...callCtx,
  });
  const msToFetch = Date.now() - start;
  const doneFetching = Date.now();
  logger.log(`fetched latest changes: ${doneFetching - start}ms`, result);

  // before we insert the changes, confirm they're not stale from a delayed bg sync
  // or previous app open. Use time since method began as delayed bg sync or previous
  // app open. Use time since method began as a heuristic
  const FRESHNESS_THRESHOLD = 2 * 60 * 1000; // 2 minutes
  const runningForMs = Date.now() - start;
  if (runningForMs > FRESHNESS_THRESHOLD) {
    throw new StaleSyncDataError(runningForMs);
  }

  recordThreadPostsReceived(result.posts, 'changes');
  await perfTime(
    'syncLatestChanges.insertChanges',
    () => db.insertChanges(result, queryCtx),
    { posts: result.posts.length }
  );
  const topLevelPosts = await perfTime(
    'syncLatestChanges.notifyListeners',
    () => notifyChannelPostListenersFromLatestChanges(result.posts),
    (topLevelPosts) => ({ topLevelPosts })
  );
  logger.trackEvent('sync changes debug', {
    context: 'inserted changes',
    ...callCtx,
  });
  const msToWrite = Date.now() - doneFetching;
  await db.changesSyncedAt.setValue(start);
  updateLastActivityTime();
  logger.trackEvent('sync changes debug', {
    context: 'updated timestamp',
    ...callCtx,
  });
  logger.log(`inserted latest changes: ${Date.now() - doneFetching}ms`);

  const duration = Date.now() - start;
  logger.trackEvent('synced latest changes', {
    ...callCtx,
    duration,
    nodeBusyStatus: result.nodeBusyStatus,
    hints: result.hints,
    spinOutcome: result.spinOutcome,
    spinDurationMs: result.spinDurationMs,
    spinErrorClass: result.spinErrorClass ?? null,
    syncWindow: Date.now() - syncFrom,
    numPosts: result.posts.length,
    numGroups: result.groups.length,
    msToFetch,
    msToWrite,
  });
  const hadChanges =
    result.posts.length > 0 ||
    result.groups.length > 0 ||
    result.contacts.length > 0 ||
    result.deletedChannelIds.length > 0 ||
    result.unreads.channelUnreads.length > 0 ||
    result.unreads.groupUnreads.length > 0 ||
    result.unreads.threadActivity.length > 0 ||
    !!result.unreads.baseUnread;
  const channelUnreadCounts = Object.fromEntries(
    result.unreads.channelUnreads.map((u) => [u.channelId, u.count ?? 0])
  );
  const groupUnreadCounts = Object.fromEntries(
    result.unreads.groupUnreads.map((u) => [u.groupId, u.count ?? 0])
  );
  perfStop({
    posts: result.posts.length,
    topLevelPosts,
    hadChanges: String(hadChanges),
  });
  return {
    hadChanges,
    nodeBusyStatus: result.nodeBusyStatus ?? null,
    postsCount: result.posts.length,
    unreadTargets: {
      channelUnreadCounts,
      groupUnreadCounts,
    },
  };
};

function notifyChannelPostListenersFromLatestChanges(posts: db.Post[]) {
  const seenIds = new Set<string>();
  let notified = 0;
  for (const post of posts) {
    if (
      post.parentId ||
      post.type === 'reply' ||
      post.sequenceNum == null ||
      seenIds.has(post.id)
    ) {
      continue;
    }
    seenIds.add(post.id);
    addToChannelPosts(post);
    notified++;
  }
  return notified;
}

export const syncCachedChanges = async (input: {
  begin: number;
  end: number;
  changes: db.ChangesResult;
}): Promise<boolean> => {
  const syncedAt = await db.changesSyncedAt.getValue();
  if (syncedAt && input.begin <= syncedAt && input.end > syncedAt) {
    // cached changes are valid, insert them
    recordThreadPostsReceived(input.changes.posts, 'changes');
    await db.insertChanges(input.changes);
    notifyChannelPostListenersFromLatestChanges(input.changes.posts);
    await db.changesSyncedAt.setValue(input.end);
    return true;
  }
  return false;
};

export const syncLatestPosts = async (
  ctx?: SyncCtx,
  queryCtx?: QueryCtx,
  yieldWriter?: boolean,
  options?: { throwOnError?: boolean }
): Promise<() => Promise<void>> => {
  try {
    const syncedAt = await db.headsSyncedAt.getValue();
    const result = await syncQueue.add('latestPosts', ctx, () =>
      api.getLatestPosts({
        afterCursor: new Date(syncedAt),
        throwOnError: options?.throwOnError,
      })
    );
    logger.crumb('got latest posts from api');
    const allPosts = result.map((p) => p.latestPost);
    const writer = async (): Promise<void> => {
      await db.insertLatestPosts(allPosts, queryCtx);
      await db.headsSyncedAt.setValue(Date.now());
      updateLastActivityTime();
    };

    if (yieldWriter) {
      return writer;
    } else {
      await writer();
      return () => Promise.resolve();
    }
  } catch (e) {
    logger.trackError('failed to sync latest posts', {
      error: e,
    });
    if (options?.throwOnError) throw e;
    return () => Promise.resolve();
  }
};

export const syncSettings = async (ctx?: SyncCtx) => {
  const result = await syncQueue.add('settings', ctx, () => api.getSettings());
  logger.log('got settings from api', result);
  await db.insertSettings(result.settings);
  await db.dismissedPinnedPostBannerIds.setValue(
    result.dismissedPinnedPostBannerIds
  );
  await db.replaceBotReplyFeedback(
    result.botReplyFeedback.map(toCachedBotReplyFeedback)
  );
  await queryClient.invalidateQueries({ queryKey: ['botReplyFeedback'] });

  if (result.pendingMemberDismissals?.length) {
    await db.insertPendingMemberDismissals({
      dismissals: result.pendingMemberDismissals,
    });
  }
};

export const syncAppInfo = async (
  ctx?: SyncCtx,
  options?: {
    timeout?: number;
    /**
     * Checked once the fetch lands. When it says the caller has moved on —
     * logged out, replaced the client, given up waiting — nothing is applied or
     * persisted and this resolves to null, so a late answer can't leak into the
     * next session.
     */
    isStale?: () => boolean;
  }
) => {
  let readDiagnostics: (() => ReturnType<typeof api.getAppInfo>) | undefined;
  const appInfo = await syncQueue.add('appInfo', ctx, () =>
    api.getAppInfo({
      timeout: options?.timeout,
      deferDiagnostics: options?.isStale
        ? (read) => {
            readDiagnostics = read;
          }
        : undefined,
    })
  );
  if (options?.isStale?.()) {
    return null;
  }
  const probe = {
    generation: getClientGeneration(),
    groupsVersion: appInfo?.groupsVersion,
  };
  fetchedGroupsVersion = probe;
  api.setActivitySupportsReactions(
    activityVersionSupportsReactions(appInfo?.groupsVersion)
  );
  api.setActivitySupportsNotes(
    activityVersionSupportsNotes(appInfo?.groupsVersion)
  );
  api.setDeskSupportsBuckets(
    deskVersionSupportsBuckets(appInfo?.groupsVersion)
  );
  api.setDeskSupportsAutomations(
    deskVersionSupportsAutomations(appInfo?.groupsVersion)
  );
  api.setDeskCountsAllSeats(deskVersionCountsAllSeats(appInfo?.groupsVersion));
  api.setDeskServesRosterPages(
    deskVersionServesRosterPages(appInfo?.groupsVersion)
  );
  api.setDeskSupportsStewardPrompts(
    deskVersionSupportsStewardPrompts(appInfo?.groupsVersion)
  );
  api.setDeskSupportsTaskRuns(
    deskVersionSupportsTaskRuns(appInfo?.groupsVersion)
  );
  api.setDeskSupportsStewardBots(
    deskVersionSupportsStewardBots(appInfo?.groupsVersion)
  );
  api.setDeskKeepsDiscoveryCursor(
    deskVersionKeepsDiscoveryCursor(appInfo?.groupsVersion)
  );
  // Awaited so the App Info screen and the notes-search gate see it promptly.
  // The capability flags don't depend on it landing: what protects those is
  // the in-memory version recorded above.
  try {
    await db.appInfo.setValue(appInfo);
  } catch (err) {
    logger.trackError('Failed to persist app info', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  if (
    readDiagnostics &&
    !options?.isStale?.() &&
    fetchedGroupsVersion === probe
  ) {
    void readDiagnostics()
      .then(async (full) => {
        if (options?.isStale?.() || fetchedGroupsVersion !== probe) return;
        if (
          full.groupsHash !== appInfo.groupsHash ||
          full.groupsSyncNode !== appInfo.groupsSyncNode
        )
          await db.appInfo.setValue(full);
      })
      .catch((error) =>
        logger.trackError('Failed to persist app diagnostics', error)
      );
  }
  return appInfo;
};

// The version this client lifetime actually fetched, which outranks whatever
// is persisted: the write can fail or lag, and re-deriving the flags from a
// stale value would drop the ship back to legacy activity endpoints for the
// rest of the session.
let fetchedGroupsVersion: {
  generation: number;
  groupsVersion?: string;
} | null = null;

// Resolves the backend's reaction/notes capabilities and applies them to the
// activity client before it picks endpoint versions. Prefers the version this
// client lifetime fetched, falling back to the last-known persisted one on a
// fresh launch, before any fetch has happened.
export const syncReactionSupport = async () => {
  const groupsVersion =
    fetchedGroupsVersion?.generation === getClientGeneration()
      ? fetchedGroupsVersion.groupsVersion
      : (await db.appInfo.getValue())?.groupsVersion;
  api.setActivitySupportsReactions(
    activityVersionSupportsReactions(groupsVersion)
  );
  api.setActivitySupportsNotes(activityVersionSupportsNotes(groupsVersion));
  api.setDeskSupportsBuckets(deskVersionSupportsBuckets(groupsVersion));
  api.setDeskSupportsAutomations(deskVersionSupportsAutomations(groupsVersion));
  api.setDeskCountsAllSeats(deskVersionCountsAllSeats(groupsVersion));
  api.setDeskServesRosterPages(deskVersionServesRosterPages(groupsVersion));
  api.setDeskSupportsStewardPrompts(
    deskVersionSupportsStewardPrompts(groupsVersion)
  );
  api.setDeskSupportsTaskRuns(deskVersionSupportsTaskRuns(groupsVersion));
  api.setDeskSupportsStewardBots(deskVersionSupportsStewardBots(groupsVersion));
  api.setDeskKeepsDiscoveryCursor(
    deskVersionKeepsDiscoveryCursor(groupsVersion)
  );
};

export const syncVolumeSettings = async (ctx?: SyncCtx) => {
  const clientVolumes = await perfTime(
    'syncVolumeSettings.fetch',
    async () => {
      const volumeSettings = await syncQueue.add('volumeSettings', ctx, () =>
        api.getVolumeSettings()
      );
      return extractClientVolumes(volumeSettings);
    },
    (cv) => ({
      total: cv.length,
      threadScoped: cv.filter((v) => v.itemType === 'thread').length,
    })
  );
  await perfTime('syncVolumeSettings.setVolumes', () =>
    db.setVolumes({ volumes: clientVolumes, deleteOthers: true })
  );
};

export const syncSystemContacts = async (
  _ctx?: SyncCtx
): Promise<db.SystemContact[]> => {
  const systemContacts = await getSystemContacts();
  try {
    await db.insertSystemContacts({ systemContacts });
    logger.trackEvent(AnalyticsEvent.DebugSystemContacts, {
      context: 'inserted system contacts',
      numContacts: systemContacts.length,
    });
    return systemContacts;
  } catch (error) {
    logger.trackEvent(AnalyticsEvent.ErrorSystemContacts, {
      context: 'failed to insert system contacts',
      severity: AnalyticsSeverity.Critical,
      numContacts: systemContacts.length,
      error,
    });
    // we throw here so that we can avoid showing the "Success" alert
    throw error;
  }
};

export type ContactDiscoveryResult = {
  didSucceed: boolean;
  didDiscover: boolean;
  newMatches: [string, string][];
};

// Overlapping callers share one run, so a proof is never spent twice and each
// caller still sees the run's matches. The joining caller's opts are ignored.
let contactDiscoveryRun: {
  generation: number;
  promise: Promise<ContactDiscoveryResult>;
} | null = null;

export const syncContactDiscovery = (
  ctx?: SyncCtx,
  opts?: { invokeHandler?: boolean }
): Promise<ContactDiscoveryResult> => {
  const generation = getClientGeneration();
  if (contactDiscoveryRun?.generation === generation) {
    return contactDiscoveryRun.promise;
  }
  const promise = syncContactDiscoveryOnce(generation, ctx, opts).finally(
    () => {
      if (contactDiscoveryRun?.promise === promise) contactDiscoveryRun = null;
    }
  );
  contactDiscoveryRun = { generation, promise };
  return promise;
};

const syncContactDiscoveryOnce = async (
  generation: number,
  ctx?: SyncCtx,
  opts?: { invokeHandler?: boolean }
): Promise<ContactDiscoveryResult> => {
  logger.log('syncContactDiscovery: starting');
  const invokeHandler = opts?.invokeHandler !== false;
  const empty: ContactDiscoveryResult = {
    didSucceed: true,
    didDiscover: false,
    newMatches: [],
  };
  const isMocked = isLanyardMockEnabled();
  const currentUserId = api.getCurrentUserId();
  const currentUserAttestations = await db.getUserAttestations({
    userId: currentUserId,
  });
  logger.log('got current user attestations', currentUserAttestations);
  const hasPhoneAttestation = currentUserAttestations.some(
    (attestation) => attestation.type === 'phone' && attestation.value
  );
  if (!hasPhoneAttestation && !isMocked) {
    logger.log(
      'syncContactDiscovery: skipping contact discovery since no phone attestation found'
    );
    logger.trackEvent(AnalyticsEvent.DebugSystemContacts, {
      context: 'no phone attestation found, skipping discovery',
    });
    return empty;
  }
  if (!isMocked && (await isContactDiscoveryRateLimited())) {
    logger.log('syncContactDiscovery: skipping while rate limited');
    return empty;
  }
  let systemContacts: db.SystemContact[];
  try {
    systemContacts = await getSystemContacts();
  } catch (error) {
    logger.trackEvent(AnalyticsEvent.ErrorContactMatching, {
      context: 'failed to read system contacts for discovery',
      severity: AnalyticsSeverity.Critical,
      error,
    });
    return { ...empty, didSucceed: false };
  }
  const phoneNumbers = systemContacts
    .map((contact) => contact.phoneNumber)
    .filter((phoneNumber) => phoneNumber && phoneNumber.length > 0) as string[];

  if (!phoneNumbers.length) {
    logger.log(
      'syncContactDiscovery: skipping contact discovery since no phone numbers found'
    );
    logger.trackEvent(AnalyticsEvent.DebugSystemContacts, {
      context: 'no phone numbers found, skipping discovery',
    });
    // this should also mean we no-op on web since we don't have any
    // system contacts
    return empty;
  }

  let didDiscover = false;
  let didSucceed = true;
  try {
    const matches = (
      await syncQueue.add('discoverContacts', ctx, () => {
        if (generation !== getClientGeneration()) {
          throw new Error('Contact discovery session changed');
        }
        return discoverContacts(phoneNumbers);
      })
    ).filter((match) => match[1] !== currentUserId);
    if (generation !== getClientGeneration()) {
      throw new Error('Contact discovery session changed');
    }
    didDiscover = true;
    logger.log('syncContactDiscovery: got contact discovery matches', matches);

    const { newMatches } = await partitionDiscoveryMatches(matches, {
      isMocked,
    });
    const newMatchIds = newMatches.map(([, id]) => id);
    let addedMatches: [string, string][] = [];
    const failedNewIds = new Set<string>();

    await db.linkSystemContacts({ matches }).catch((e) => {
      didSucceed = false;
      logger.trackEvent(AnalyticsEvent.ErrorContactMatching, {
        context: 'failed to link system contacts',
        severity: AnalyticsSeverity.Critical,
        error: e,
      });
    });
    logger.log(
      'syncContactDiscovery: inserted contact discovery matches',
      matches
    );

    if (newMatchIds.length > 0) {
      const { addedContactIds, failedContactIds } =
        await addContacts(newMatchIds);
      if (failedContactIds.length > 0) {
        didSucceed = false;
        for (const id of failedContactIds) failedNewIds.add(id);
      }
      const addedIds = new Set(addedContactIds);
      addedMatches = newMatches.filter(([, id]) => addedIds.has(id));
      logger.log('syncContactDiscovery: added contacts', addedContactIds);

      await db
        .markContactsAsMatched({
          contactIds: addedContactIds,
          matchedAt: Date.now(),
        })
        .catch((e) => {
          didSucceed = false;
          logger.trackEvent(AnalyticsEvent.ErrorContactMatching, {
            context: 'failed to mark contacts as matched',
            error: e,
          });
        });
    }

    // Failed additions must stay skeletal so rediscovery can retry them.
    const contactsToName = await db.getSystemContactsBatchByContactId(
      matches.map(([, id]) => id).filter((id) => !failedNewIds.has(id))
    );
    const namesByContactId = new Map<string, string>();
    for (const systemContact of contactsToName) {
      const nickname =
        `${systemContact.firstName || ''} ${systemContact.lastName || ''}`.trim();
      if (
        nickname &&
        systemContact.contactId &&
        !namesByContactId.has(systemContact.contactId)
      ) {
        namesByContactId.set(systemContact.contactId, nickname);
      }
    }
    const metadataResults = await Promise.all(
      Array.from(namesByContactId, async ([contactId, nickname]) => {
        const contact = await db.getContact({ id: contactId });
        // Existing names may be user-chosen; discovery only fills empty names.
        if (!contact || contact.customNickname) return true;
        // Only saved contacts have a ship address-book entry to edit.
        if (contact.isContact) {
          return updateContactMetadata(contact.id, { nickname });
        }
        await db.updateContact({ id: contact.id, customNickname: nickname });
        return true;
      })
    ).catch((e) => {
      didSucceed = false;
      logger.trackEvent(AnalyticsEvent.ErrorContactMatching, {
        context: 'failed to update contact metadata',
        severity: AnalyticsSeverity.Critical,
        error: e,
      });
      return [];
    });
    if (metadataResults.some((didUpdate) => !didUpdate)) {
      didSucceed = false;
    }

    if (invokeHandler && addedMatches.length > 0) {
      await invokeContactsMatchedHandler(addedMatches.map(([, id]) => id));
    }

    return { didDiscover, didSucceed, newMatches: addedMatches };
  } catch (error) {
    if (generation !== getClientGeneration()) {
      return { ...empty, didDiscover, didSucceed: false };
    }
    logger.error('error discovering contacts', error);
    logger.trackEvent(AnalyticsEvent.ErrorContactMatching, {
      context: 'failed to discover contacts',
      severity: AnalyticsSeverity.Critical,
      error,
    });
    return { ...empty, didDiscover, didSucceed: false };
  }
};

export const syncUserAttestations = async (ctx?: SyncCtx) => {
  logger.log('syncing verifications');
  try {
    const attestations = await syncQueue.add('attestations', ctx, () =>
      api.fetchUserAttestations()
    );

    try {
      await db.insertCurrentUserAttestations({ attestations });
    } catch (e) {
      logger.trackEvent('Error Inserting Lanyard Verifications', {
        message: e.message,
      });
    }
  } catch (e) {
    logger.trackError('Error Fetching Lanyard Verifications', e);
  }
};

export const syncPinnedItems = async (ctx?: SyncCtx) => {
  logger.log('syncing pinned items');
  const pinnedItems = await syncQueue.add('pinnedItems', ctx, () =>
    api.getPinnedItems()
  );
  logger.log('got pinned items from api', pinnedItems.length);
  await db.insertPinnedItems(pinnedItems);
};

export const syncGroups = async (ctx?: SyncCtx) => {
  const groups = await syncQueue.add('groups', ctx, () => api.getGroups());
  await db.insertGroups({ groups: groups });
};

// insert-only: these three scries aren't a consistent snapshot (a dm can
// move between lists while they're in flight), so only init, which reads the
// dm set in one scry, gets to delete what it doesn't list
export const syncDms = async (ctx?: SyncCtx) => {
  const [dms, groupDms, dmInvites] = await syncQueue.add('dms', ctx, () =>
    Promise.all([api.getDms(), api.getGroupDms(), api.getDmInvites()])
  );
  const regularDmIds = new Set(dms.map((dm) => dm.id));
  const pendingInvites = dmInvites.filter(
    (invite) => !regularDmIds.has(invite.id)
  );
  await db.insertChannels([...dms, ...groupDms, ...pendingInvites]);
};

export type EnsureDmInviteChannelResult =
  | { found: true; state: 'regular-dm' }
  | { found: true; state: 'pending-invite' }
  | { found: false; state: 'missing' };

export const ensureDmInviteChannel = async ({
  channelId,
  syncCtx,
  queryCtx,
}: {
  channelId: string;
  syncCtx?: SyncCtx;
  queryCtx?: QueryCtx;
}): Promise<EnsureDmInviteChannelResult> => {
  const { dms, invites } = await syncQueue.add(
    'ensureDmInviteChannel',
    syncCtx,
    async () => {
      const [dms, invites] = await Promise.all([
        api.getDms(),
        api.getDmInvites(),
      ]);
      return { dms, invites };
    }
  );

  const write = async (ctx: QueryCtx): Promise<EnsureDmInviteChannelResult> => {
    const regularDm = dms.find((dm) => dm.id === channelId);
    if (regularDm) {
      await db.insertChannels([regularDm], ctx);
      return { found: true, state: 'regular-dm' };
    }

    const invite = invites.find((dmInvite) => dmInvite.id === channelId);
    if (invite) {
      await db.insertChannels([invite], ctx);
      return { found: true, state: 'pending-invite' };
    }

    const localChannel = await db.getChannel({ id: channelId }, ctx);
    if (localChannel?.isDmInvite) {
      await db.deleteChannels([channelId], ctx);
    }

    return { found: false, state: 'missing' };
  };

  return queryCtx
    ? write(queryCtx)
    : batchEffects('ensureDmInviteChannel', write);
};

export const syncUnreads = async (ctx?: SyncCtx, queryCtx?: QueryCtx) => {
  const unreads = await syncQueue.add('unreads', ctx, () =>
    api.getGroupAndChannelUnreads()
  );
  checkForNewlyJoined(unreads);
  return queryCtx
    ? persistUnreads({ unreads, ctx: queryCtx })
    : batchEffects('initialUnreads', (ctx) => persistUnreads({ unreads, ctx }));
};

export const syncChannelThreadUnreads = async (
  channelId: string,
  ctx?: SyncCtx
) => {
  const channel = await db.getChannel({ id: channelId });
  if (!channel) {
    console.warn(
      'cannot get thread unreads for non-existent channel',
      channelId
    );
    return;
  }
  // Buckets are file manifests, not post collections. They have no activity
  // thread endpoint, so never enqueue a thread-unread scry for them.
  if (channel.type === 'buckets') {
    return;
  }
  const unreads = await syncQueue.add('thread unreads', ctx, () =>
    api.getThreadUnreadsByChannel(channel)
  );
  if (unreads === null) {
    // the backend couldn't be queried (e.g. notes capability not yet
    // resolved at startup) — bail rather than reconciling against an
    // answer we never got
    return;
  }
  const existingUnreads = await db.getThreadUnreadsByChannel({ channelId });

  // filter out any unreads that we already have in the db so we can avoid
  // invalidating queries that don't need to be invalidated
  const newUnreads = unreads.filter((unread) => {
    const existing = existingUnreads.find(
      (u) => u.threadId === unread.threadId
    );

    if (!existing) {
      return true;
    }

    return !_.isEqual(unread, existing);
  });

  // the notes scry returns the notebook's full set of per-note unreads, so
  // a local row missing from the response is stale (read from another
  // client) and must be cleared or its note/folder dots stay lit
  const staleUnreads =
    channel.type === 'notes'
      ? existingUnreads.filter(
          (existing) =>
            (existing.count ?? 0) > 0 &&
            !unreads.some((u) => u.threadId === existing.threadId)
        )
      : [];

  if (newUnreads.length === 0 && staleUnreads.length === 0) {
    return;
  }

  for (const stale of staleUnreads) {
    if (stale.threadId) {
      await db.clearThreadUnread({ channelId, threadId: stale.threadId });
    }
  }
  // the cleared rows were rolled up into the channel/group counts too. A
  // notebook's channel count is by construction the sum of its notes
  // (notebooks have no events of their own) and the scry response is the
  // authoritative full set, so SET the channel row from it rather than
  // decrementing by the stale rows — the rollup may already have been
  // corrected by a summary push or changes sync, and arithmetic would
  // double-subtract. The group rollup has no cheap authoritative read, so
  // apply the channel row's own correction as a bounded delta (channel
  // and group staleness always move together in the summary pushes).
  if (staleUnreads.length > 0) {
    const authoritativeCount = unreads.reduce(
      (sum, unread) => sum + (unread.count ?? 0),
      0
    );
    const existingChannelUnread = await db.getChannelUnread({ channelId });
    const existingCount = existingChannelUnread?.count ?? 0;
    if (existingChannelUnread && existingCount > authoritativeCount) {
      await db.insertChannelUnreads([
        { ...existingChannelUnread, count: authoritativeCount },
      ]);
      if (channel.groupId) {
        await db.updateGroupUnreadCount({
          groupId: channel.groupId,
          decrement: existingCount - authoritativeCount,
        });
      }
    }
  }
  if (newUnreads.length > 0) {
    await db.insertThreadUnreads(newUnreads);
  }
};

export async function syncPostReference(options: {
  postId: string;
  channelId: string;
  replyId?: string;
}) {
  // We exclude this from the sync queue as these operations can take quite a
  // while; they're also not blocking as we're just waiting on a subscription
  // event.
  const response = await api.getPostReference(options);
  await db.insertChannelPosts({
    posts: [response],
  });
  updateLastActivityTime();
}

export async function syncUpdatedPosts(
  options: GetChangedPostsOptions,
  ctx?: SyncCtx
) {
  // DMs and group DMs receive updates through syncLatestChanges. Reject
  // cursor-bounded refreshes before they enter the group-channel sync queue.
  if (!api.isGroupChannelId(options.channelId)) {
    return;
  }

  logger.log(
    'syncing updated posts',
    runIfDev(() => JSON.stringify(options))
  );
  const response = await syncQueue.add('syncUpdatedPosts', ctx, async () =>
    api.getChangedPosts(options)
  );
  logger.log(`got ${response.posts.length} updated posts, inserting...`);

  // ignore cursors since we're always fetching from old posts we have
  await db.insertChannelPosts({
    posts: response.posts,
  });
  updateLastActivityTime();

  return response;
}

export { syncThreadPosts } from './syncThreadPosts';

export const syncStorageSettings = (ctx?: SyncCtx) => {
  return Promise.all([
    syncQueue
      .add('storageSettings', ctx, () => api.getStorageConfiguration())
      .then((config) => db.storageConfiguration.setValue(config)),
    syncQueue
      .add('storageCredentials', ctx, () => api.getStorageCredentials())
      .then((creds) => db.storageCredentials.setValue(creds)),
  ]);
};

export const resetActivity = async (syncCtx?: SyncCtx) => {
  const { relevantUnreads, events } = await perfTime(
    'resetActivity.fetch',
    () =>
      syncQueue.add('getInitialActivity', syncCtx, () =>
        api.getInitialActivity()
      ),
    (r) => ({
      events: r.events.length,
      threadUnreads: r.relevantUnreads.threadActivity.length,
      channelUnreads: r.relevantUnreads.channelUnreads.length,
      groupUnreads: r.relevantUnreads.groupUnreads.length,
    })
  );
  await perfTime('resetActivity.write', () =>
    batchEffects('resetActivity', async (ctx) => {
      await db.clearActivityEvents(ctx);
      await db.insertActivityEvents(events, ctx);
      await persistUnreads({ unreads: relevantUnreads, ctx });
    })
  );
  resetActivityFetchers();
};

export const syncPushNotificationsSetting = async (ctx?: SyncCtx) => {
  const setting = await syncQueue.add('getPushNotificationSettings', ctx, () =>
    api.getPushNotificationsSetting()
  );
  await db.pushNotificationSettings.setValue(setting);
};

// %steward pushes nothing when its trusted bots change, so sync start reads
// them each time.
export const syncStewardBots = async (ctx?: SyncCtx) => {
  if (!api.getDeskSupportsStewardBotsState()) {
    return;
  }
  const bots = await syncQueue.add('stewardBots', ctx, () =>
    api.getStewardBots()
  );
  await db.stewardBots.setValue(bots);
};

export async function handleLensUpdate(runs: api.LensRun[]) {
  logger.log('received lens update', runs.length);
  await db.insertContextLensRuns(runs);
}

export const syncLensRuns = async (ctx?: SyncCtx) => {
  const runs = await syncQueue.add('lensRuns', ctx, async () => {
    try {
      return await api.getRecentLensRuns();
    } catch (e) {
      // older ships don't have the %steward agent
      if (e instanceof api.BadResponseError && e.status === 404) {
        return null;
      }
      throw e;
    }
  });
  if (runs) {
    await db.insertContextLensRuns(runs);
  }
};

async function handleLanyardUpdate(update: api.LanyardUpdate) {
  logger.log('received lanyard update', update.type);
  updateLastActivityTime();
  switch (update.type) {
    // for right now, we'll handle any subscription event as a signal to resync
    default:
      logger.log('resyncing attestations');
      await syncUserAttestations();
  }
}

export async function handleGroupUpdate(
  update: api.GroupUpdate,
  ctx: QueryCtx
) {
  logger.log('received group update', update.type);
  updateLastActivityTime();

  let channelNavSection: db.GroupNavSectionChannel | null | undefined;
  let group: db.Group | null | undefined;
  const currentUserId = api.getCurrentUserId();

  switch (update.type) {
    case 'addGroup':
      await db.insertGroups({ groups: [update.group] }, ctx);
      break;
    case 'editGroup':
      await db.updateGroup({ id: update.groupId, ...update.meta }, ctx);
      break;
    case 'editGroupBlob':
      await db.updateGroup({ id: update.groupId, blob: update.blob }, ctx);
      break;
    case 'deleteGroup':
      await db.deletePinnedItem({ itemId: update.groupId }, ctx);
      await db.deleteGroup(update.groupId, ctx);
      break;
    case 'inviteGroupMembers':
      await db.addGroupInvites(
        {
          groupId: update.groupId,
          contactIds: update.ships,
        },
        ctx
      );
      break;
    case 'revokeGroupMemberInvites':
      await db.deleteGroupInvites(
        {
          groupId: update.groupId,
          contactIds: update.ships,
        },
        ctx
      );
      break;
    case 'groupJoinRequest':
      await db.insertGroupJoinRequests([update.request], ctx);
      break;
    case 'revokeGroupJoinRequests':
      await db.deleteGroupJoinRequests(
        {
          groupId: update.groupId,
          contactIds: update.ships,
        },
        ctx
      );
      break;
    case 'banGroupMembers': {
      await db.addGroupMemberBans(
        {
          groupId: update.groupId,
          contactIds: update.ships,
        },
        ctx
      );
      await db.removeChatMembers(
        {
          chatId: update.groupId,
          contactIds: update.ships,
        },
        ctx
      );
      if (update.ships.includes(currentUserId)) {
        await db.updateGroup(
          { id: update.groupId, currentUserIsMember: false },
          ctx
        );
      }
      break;
    }
    case 'unbanGroupMembers':
      await db.deleteGroupMemberBans(
        {
          groupId: update.groupId,
          contactIds: update.ships,
        },
        ctx
      );
      break;
    case 'banAzimuthRanks':
      await db.addGroupRankBans(
        {
          groupId: update.groupId,
          ranks: update.ranks,
        },
        ctx
      );
      break;
    case 'unbanAzimuthRanks':
      await db.deleteGroupRankBans(
        {
          groupId: update.groupId,
          ranks: update.ranks,
        },
        ctx
      );
      break;
    case 'flagGroupPost':
      await db.insertFlaggedPosts(
        [
          {
            groupId: update.groupId,
            channelId: update.channelId,
            flaggedByContactId: update.flaggingUser,
            postId: update.postId,
          },
        ],
        ctx
      );
      break;
    case 'setGroupAsPublic':
      await db.updateGroup({ id: update.groupId, privacy: 'public' }, ctx);
      break;
    case 'setGroupAsPrivate':
      group = await db.getGroup({ id: update.groupId }, ctx);

      if (group?.privacy !== 'secret') {
        await db.updateGroup({ id: update.groupId, privacy: 'private' }, ctx);
      }
      break;
    case 'setGroupAsSecret':
      await db.updateGroup({ id: update.groupId, privacy: 'secret' }, ctx);
      break;
    case 'setGroupAsNotSecret':
      group = await db.getGroup({ id: update.groupId }, ctx);
      await db.updateGroup(
        {
          id: update.groupId,
          privacy: group?.privacy === 'public' ? 'public' : 'private',
        },
        ctx
      );
      break;
    // The stored roster can't tell whether a seat event changed the count:
    // init keeps only 15 seats, and kicks and accepted joins are written
    // optimistically before their event arrives. So trust the event; a no-op
    // one (re-adding a member) drifts the count until init resets it.
    case 'addGroupMembers':
      await db.addChatMembers(
        {
          chatId: update.groupId,
          contactIds: update.ships,
          type: 'group',
          joinStatus: 'joined',
        },
        ctx
      );
      await db.adjustGroupMemberCount(
        { groupId: update.groupId, delta: update.ships.length },
        ctx
      );
      break;
    case 'removeGroupMembers': {
      await db.removeChatMembers(
        {
          chatId: update.groupId,
          contactIds: update.ships,
        },
        ctx
      );
      await db.adjustGroupMemberCount(
        { groupId: update.groupId, delta: -update.ships.length },
        ctx
      );
      if (update.ships.includes(currentUserId)) {
        await db.updateGroup(
          { id: update.groupId, currentUserIsMember: false },
          ctx
        );
      }
      break;
    }
    case 'addRole':
      await db.addGroupRole(
        {
          groupId: update.groupId,
          roleId: update.roleId,
          meta: update.meta,
        },
        ctx
      );
      break;
    case 'editRole':
      await db.updateGroupRole(
        {
          groupId: update.groupId,
          roleId: update.roleId,
          meta: update.meta,
        },
        ctx
      );
      break;
    case 'deleteRole':
      await db.deleteGroupRole(
        { groupId: update.groupId, roleId: update.roleId },
        ctx
      );
      break;
    case 'addGroupMembersToRole': {
      await db.addChatMembersToRoles(
        {
          groupId: update.groupId,
          contactIds: update.ships,
          roleIds: update.roles,
        },
        ctx
      );
      await syncGroup(update.groupId);
      await syncUnreads();
      break;
    }
    case 'removeGroupMembersFromRole': {
      await db.removeChatMembersFromRoles(
        {
          groupId: update.groupId,
          contactIds: update.ships,
          roleIds: update.roles,
        },
        ctx
      );
      await syncGroup(update.groupId);
      await syncUnreads();
      break;
    }
    case 'addChannel': {
      await db.insertChannels([update.channel], ctx);
      await syncAddedGroupChannel(update.channel);
      break;
    }
    case 'updateChannel': {
      // A channel edit (metadata / readers) must not redefine the current
      // user's membership. The r-group reducer builds this channel with no
      // role context, so currentUserIsMember is computed from readers ∩ {} —
      // which wrongly marks a now-restricted channel as "left". Membership is
      // owned by the full group sync (which has the user's roles) and the
      // active-channels join/leave path, so strip it from this update.
      const channelUpdate: Partial<db.Channel> & { id: string } = {
        ...update.channel,
      };
      delete channelUpdate.currentUserIsMember;
      await db.updateChannel(channelUpdate, ctx);
      if (update.channel.groupId) {
        await syncGroup(update.channel.groupId, undefined, { force: true });
        await syncUnreads();
      }
      break;
    }
    case 'deleteChannel':
      channelNavSection = await db.getChannelNavSection(
        {
          channelId: update.channelId,
        },
        ctx
      );

      if (channelNavSection && channelNavSection.groupNavSectionId) {
        await db.deleteChannelFromNavSection(
          {
            channelId: update.channelId,
            groupNavSectionId: channelNavSection.groupNavSectionId,
          },
          ctx
        );
      }

      await db.deleteChannels([update.channelId], ctx);
      break;
    case 'joinChannel':
      await db.addJoinedGroupChannel({ channelId: update.channelId }, ctx);
      void recheckNotesNotebookJoined(update.channelId);
      break;
    case 'leaveChannel':
      await db.removeJoinedGroupChannel({ channelId: update.channelId }, ctx);
      void recheckNotesNotebookJoined(update.channelId);
      break;
    case 'addNavSection':
      logger.log('adding nav section', update);
      await db.addNavSectionToGroup(
        {
          id: update.navSectionId,
          sectionId: update.sectionId,
          groupId: update.groupId,
          meta: update.clientMeta,
        },
        ctx
      );
      break;
    case 'editNavSection':
      await db.updateNavSection(
        {
          id: update.navSectionId,
          ...update.clientMeta,
        },
        ctx
      );
      break;
    case 'deleteNavSection':
      await db.deleteNavSection(update.navSectionId, ctx);
      break;
    case 'moveNavSection':
      await db.updateNavSection(
        {
          id: update.navSectionId,
          sectionIndex: update.index,
        },
        ctx
      );
      break;
    case 'updateSectionOrder':
      await db.updateNavSectionOrder(
        {
          groupId: update.groupId,
          sectionIds: update.sectionIds,
        },
        ctx
      );
      break;
    case 'moveChannel':
      logger.log('moving channel', update);
      await updateChannelSections({
        ...update,
        navSectionId: update.sectionId,
      });
      break;
    case 'addChannelToNavSection':
      logger.log('adding channel to nav section', update);

      // Treat the event as authoritative: the channel's nav section is now
      // `update.navSectionId`. Remove it from any other nav section it may
      // be persisted in locally before adding, so the local DB doesn't end
      // up with the same channelId in multiple sections (the schema
      // tolerates this; the product invariant doesn't).
      //
      // The remove+add is wrapped in a single transaction so an FK
      // failure on the insert (e.g. the target nav section row doesn't
      // exist locally yet) rolls back the dedup delete instead of
      // leaving the channel orphaned in no section.
      //
      // Note: the event carries both `sectionId` (bare backend zone id) and
      // `navSectionId` (`${groupId}-${sectionId}`, which is the local PK
      // and the FK target on `group_nav_section_channels`). All DB writes
      // here use `navSectionId`.
      await withTransactionCtx(ctx, async (txCtx) => {
        await db.removeChannelFromOtherNavSections(
          {
            channelId: update.channelId,
            keepInSectionId: update.navSectionId,
          },
          txCtx
        );
        await db.addChannelToNavSection(
          {
            channelId: update.channelId,
            groupNavSectionId: update.navSectionId,
            index: 0,
          },
          txCtx
        );
      });
      break;
    case 'setUnjoinedGroups':
      await db.insertUnjoinedGroups(update.groups, ctx);
      break;
    case 'unknown':
    default:
      break;
  }
}

const handleActivityUpdate = async (
  activityEvents: api.ActivityEvent[],
  ctx: QueryCtx
) => {
  const activitySnapshot: api.ActivityUpdateQueue = activityEvents.reduce(
    (memo, event) => {
      switch (event.type) {
        case 'updateBaseUnread':
          memo.baseUnread = event.unread;
          break;
        case 'updateGroupUnread':
          memo.groupUnreads.push(event.unread);
          break;
        case 'updateChannelUnread':
          memo.channelUnreads.push(event.activity);
          break;
        case 'updateThreadUnread':
          memo.threadUnreads.push(event.activity);
          break;
        case 'updateItemVolume':
          memo.volumeUpdates.push(event.volumeUpdate);
          break;
        case 'removeItemVolume':
          memo.volumeRemovals.push(event.itemId);
          break;
        case 'clearChannelThreadUnreads':
          memo.threadUnreadChannelClears.push(event.channelId);
          break;
        case 'addActivityEvent':
          memo.activityEvents.push(...event.events);
          break;
        case 'updatePushNotificationsSetting':
          db.pushNotificationSettings.setValue(event.value);
          break;
      }
      return memo;
    },
    {
      baseUnread: undefined,
      groupUnreads: [],
      channelUnreads: [],
      threadUnreads: [],
      threadUnreadChannelClears: [],
      volumeUpdates: [],
      volumeRemovals: [],
      activityEvents: [],
    } as api.ActivityUpdateQueue
  );

  logger.log(
    `processing activity queue`,
    activitySnapshot.baseUnread,
    activitySnapshot.groupUnreads.length,
    activitySnapshot.channelUnreads.length,
    activitySnapshot.threadUnreads.length,
    activitySnapshot.volumeUpdates.length,
    activitySnapshot.activityEvents.length
  );

  if (activitySnapshot.baseUnread) {
    await db.insertBaseUnread(activitySnapshot.baseUnread, ctx);
  }
  await db.insertGroupUnreads(activitySnapshot.groupUnreads, ctx);
  await db.insertChannelUnreads(activitySnapshot.channelUnreads, ctx);
  // clears before upserts so a delete and an update for the same channel
  // in one batch resolve to the update
  for (const channelId of activitySnapshot.threadUnreadChannelClears) {
    await db.clearChannelThreadUnreads({ channelId }, ctx);
  }
  await db.insertThreadUnreads(activitySnapshot.threadUnreads, ctx);
  await db.setVolumes({ volumes: activitySnapshot.volumeUpdates }, ctx);

  if (activitySnapshot.volumeRemovals.length > 0) {
    await db.removeVolumeLevels(
      { itemIds: activitySnapshot.volumeRemovals },
      ctx
    );
  }

  await db.insertActivityEvents(activitySnapshot.activityEvents, ctx);
  updateLastActivityTime();

  // if we inserted new activity, invalidate the activity page
  // data loader
  if (activitySnapshot.activityEvents.length > 0) {
    queryClient.invalidateQueries({
      queryKey: [INFINITE_ACTIVITY_QUERY_KEY],
      refetchType: 'active',
    });
  }
  // a note someone else added changes the counts the channel list renders
  // for that notebook. Deliberately narrower than "any notes activity": a
  // body edit bumps the notebook's recency (and its channel unread) without
  // changing either count, and refetching the whole notebook on every
  // autosave isn't worth it — but %notes reports a create plus its first
  // edits as one %note-edit, so the edits are checked against what we've
  // stored rather than skipped. Deletions and folder changes carry no usable
  // signal at all; those land when the snapshot ages out. Marking rather
  // than fetching keeps the work with whoever is displaying the counts.
  for (const event of activitySnapshot.activityEvents) {
    if (
      event.channelId &&
      (event.type === 'note-create' || event.type === 'note-edit')
    ) {
      await markNotesNotebookStaleForNoteEvent({
        channelId: event.channelId,
        noteId: event.postId,
        created: event.type === 'note-create',
      });
    }
  }

  // check for any newly joined groups and channels
  // WARNING -- removing this will break loading of initial channnels on
  // group join. Shouldn't be the case, but here we are.
  checkForNewlyJoined({
    groupUnreads: activitySnapshot.groupUnreads,
    channelUnreads: activitySnapshot.channelUnreads,
  });
};

export const handleContactUpdate = async (
  update: api.ContactsUpdate,
  ctx?: QueryCtx
) => {
  updateLastActivityTime();
  switch (update.type) {
    case 'upsertContact':
      await db.upsertContact(update.contact, ctx);
      break;

    case 'removeContact':
      await db.updateContact(
        {
          id: update.contactId,
          isContact: false,
          customNickname: null,
          customAvatarImage: null,
        },
        ctx
      );
      break;
  }
};

export const handleStorageUpdate = async (update: api.StorageUpdate) => {
  updateLastActivityTime();
  switch (update.type) {
    case 'storageCredentialsChanged': {
      await db.storageCredentials.setValue(update.credentials);
      break;
    }
    case 'storageCongfigurationChanged': {
      await db.storageConfiguration.setValue(update.configuration);
      break;
    }
    case 'storageAccessKeyIdChanged': {
      await db.updateStorageCredentials({
        accessKeyId: update.setAccessKeyId,
      });
      break;
    }
    case 'storageSecretAccessKeyChanged': {
      await db.updateStorageCredentials({
        secretAccessKey: update.setSecretAccessKey,
      });
      break;
    }
    case 'storageRegionChanged': {
      await db.updateStorageConfiguration({
        region: update.setRegion,
      });
      break;
    }
    case 'storageServiceToggled': {
      // TODO: is this right???
      await db.toggleStorageService(update.toggleService);
      break;
    }
    case 'storagePresignedUrlChanged': {
      await db.updateStorageConfiguration({
        presignedUrl: update.setPresignedUrl,
      });
      break;
    }
    case 'storageCurrentBucketChanged': {
      await db.updateStorageConfiguration({
        currentBucket: update.setCurrentBucket,
      });
      break;
    }
    case 'storageBucketAdded': {
      await db.addStorageBucket(update.addBucket);
      break;
    }
    case 'storageBucketRemoved': {
      await db.removeStorageBucket(update.removeBucket);
      break;
    }
    case 'storageEndpointChanged': {
      await db.updateStorageCredentials({
        endpoint: update.setEndpoint,
      });
      break;
    }
  }
};

export const handleSettingsUpdate = async (
  update: api.SettingsUpdate,
  ctx?: QueryCtx
) => {
  updateLastActivityTime();
  switch (update.type) {
    case 'updateSetting':
      await db.insertSettings(
        {
          id: SETTINGS_SINGLETON_KEY,
          ...update.setting,
        },
        ctx
      );
      break;
    case 'dismissPinnedPostBanner':
      await db.dismissedPinnedPostBannerIds.setValue((current) => {
        if (update.dismissed) {
          if (current.includes(update.postId)) {
            return current;
          }
          return [...current, update.postId];
        }
        return current.filter((postId) => postId !== update.postId);
      });
      break;
    case 'botReplyFeedback':
      if (update.entry) {
        const cachedEntry = {
          messageId: update.messageId,
          postId: getPostIdFromBotReplyMessageId(update.messageId),
          ...update.entry,
        };
        await db.upsertBotReplyFeedback(cachedEntry, ctx);
        setCachedBotReplyFeedback(update.messageId, cachedEntry);
      } else {
        await db.deleteBotReplyFeedback(update.messageId, ctx);
        setCachedBotReplyFeedback(update.messageId, null);
      }
      break;
  }
};

/**
 * The one place %buckets responses are applied.
 *
 * A Bucket's manifest and its writer roles arrive only here -- no other agent
 * models either -- so this reduces them into the database and views read what
 * has been reduced. Panes used to hold their own copy of the snapshot and
 * reduce into it, which meant two subscriptions to the same firehose, state
 * that died when a pane unmounted, and no shared view between two panes on
 * the same Bucket.
 *
 * A snapshot carries the whole manifest, so it replaces; the entry arms carry
 * one entry, so they upsert.
 */
export const handleBucketsUpdate = async (
  response: api.BucketsResponse,
  ctx: QueryCtx
) => {
  const channelId = api.formatBucketsChannelId(response.flag);

  if (response.type === 'snapshot') {
    await db.replaceBucketEntries(
      {
        channelId,
        entries: response.state.entries,
        revision: response.state.revision,
      },
      ctx
    );
    await writeBucketWriters(
      channelId,
      response.state.writers,
      response.state.revision,
      ctx
    );
    return;
  }

  const { revision, update } = response;
  switch (update.type) {
    case 'bucket-deleted':
      await db.deleteBucket(channelId, ctx);
      return;
    case 'writers-updated':
      await writeBucketWriters(channelId, update.writers, revision, ctx);
      return;
    case 'entry-created':
    case 'entry-updated':
      await db.upsertBucketEntry(
        { channelId, entry: update.entry, revision },
        ctx
      );
      return;
    case 'entries-deleted':
      await db.deleteBucketEntries(
        { channelId, entryIds: update.ids, revision },
        ctx
      );
      return;
    // Metadata lives on the channel, which %groups already maintains.
    case 'bucket-created':
    case 'bucket-updated':
      return;
  }
};

/**
 * Writers are a channel column, as they are for every channel type.
 *
 * Empty is meaningful rather than absent -- it is what "any reader may write"
 * looks like -- so it is written through as given.
 */
async function writeBucketWriters(
  channelId: string,
  writers: string[],
  revision: number,
  ctx: QueryCtx
) {
  await db.updateChannel(
    {
      id: channelId,
      writerRoles: writers.map((roleId) => ({ channelId, roleId })),
    },
    ctx
  );
  // Advanced with the writers, not just with entry writes. The init guard
  // skips summaries older than the stored revision, so a writer update that
  // left the revision behind made the stale summary look current and let it
  // reinstall the roles this event just removed.
  await db.setBucketRevision({ channelId, revision }, ctx);
}

export const handleChannelsUpdate = async (
  update: api.ChannelsUpdate,
  ctx: QueryCtx
) => {
  logger.log('event: channels update', update);
  updateLastActivityTime();
  switch (update.type) {
    case 'addPost':
      await handleAddPost(update.post, undefined, ctx);
      break;
    case 'updateWriters':
      await db.updateChannel(
        {
          id: update.channelId,
          writerRoles: update.writers.map((r) => ({
            channelId: update.channelId,
            roleId: r,
          })),
        },
        ctx
      );
      break;
    case 'updateOrder':
      await db.updateChannel(
        {
          id: update.channelId,
          order: update.order,
        },
        ctx
      );
      // When a post is pinned (or re-pinned), clear its dismissal so the
      // banner shows again.
      {
        const newPinnedPostId = update.order?.[0];
        if (newPinnedPostId) {
          const dismissedIds = await db.dismissedPinnedPostBannerIds.getValue();
          if (dismissedIds.includes(newPinnedPostId)) {
            await db.dismissedPinnedPostBannerIds.setValue(
              dismissedIds.filter((id) => id !== newPinnedPostId)
            );
            const settingKey =
              api.getDismissedPinnedPostBannerKey(newPinnedPostId);
            api.setSetting(settingKey, false).catch(() => {});
          }
        }
      }
      break;
    case 'deletePost':
      recordThreadPostDeleted(update.postId);
      await db.markPostAsDeleted(update.postId, ctx);
      await db.recomputeChannelLastPost({ channelId: update.channelId }, ctx);
      break;
    case 'hidePost':
      await db.updatePost({ id: update.postId, hidden: true }, ctx);
      break;
    case 'showPost':
      await db.updatePost({ id: update.postId, hidden: false }, ctx);
      break;
    case 'updateReactions': {
      // Check if any reactions contain shortcodes
      const shortcodeReactions = update.reactions.filter((r) =>
        /^:[a-zA-Z0-9_+-]+:?$/.test(r.value)
      );

      if (shortcodeReactions.length > 0) {
        logger.trackError('Shortcode reactions in updateReactions sync', {
          postId: update.postId,
          shortcodeReactions: shortcodeReactions.map((r) => ({
            user: r.contactId,
            value: r.value,
          })),
          totalReactions: update.reactions.length,
          context: 'channel_sync_updateReactions',
        });
      }

      await db.replacePostReactions(
        {
          postId: update.postId,
          reactions: update.reactions,
        },
        ctx
      );
      break;
    }
    case 'markPostSent':
      await db.updatePost({ id: update.cacheId, deliveryStatus: 'sent' }, ctx);
      break;
    case 'initialPostsOnChannelJoin':
      await db.insertChannelPosts(
        {
          posts: update.posts,
        },
        ctx
      );
      break;
    case 'unknown':
      logger.log('unknown channels update', update);
      break;
    default:
      break;
  }
};

export const handleChatUpdate = async (
  update: api.ChatEvent,
  ctx: QueryCtx
) => {
  logger.log('event: chat update', update);
  updateLastActivityTime();

  switch (update.type) {
    case 'showPost':
      await db.updatePost({ id: update.postId, hidden: false }, ctx);
      break;
    case 'hidePost':
      await db.updatePost({ id: update.postId, hidden: true }, ctx);
      break;
    case 'addPost':
      await handleAddPost(update.post, update.replyMeta, ctx);
      break;
    case 'deletePost':
      recordThreadPostDeleted(update.postId);
      await db.deletePosts({ ids: [update.postId] }, ctx);
      await db.recomputeChannelLastPost({ channelId: update.channelId }, ctx);
      break;
    case 'addReaction':
      // Check if we're inserting a shortcode reaction from chat/DM
      if (/^:[a-zA-Z0-9_+-]+:?$/.test(update.react)) {
        logger.trackError('Shortcode reaction being inserted from chat sync', {
          postId: update.postId,
          userId: update.userId,
          react: update.react,
          context: 'chat_sync_addReaction',
        });
      }

      await db.insertPostReactions(
        {
          reactions: [
            {
              postId: update.postId,
              contactId: update.userId,
              value: update.react,
            },
          ],
        },
        ctx
      );
      break;
    case 'deleteReaction':
      await db.deletePostReaction(
        {
          postId: update.postId,
          contactId: update.userId,
        },
        ctx
      );
      break;
    case 'dmStatus':
      await handleDmStatus(update.channelId, update.net, ctx);
      break;
    case 'groupDmsUpdate':
      syncDms();
      break;
  }
};

/**
 * Keep the local channel row in step with the backend's dm set. Without this
 * a dm we didn't start from this client only ever arrives as posts, and the
 * chat list (built from the channels table) can't show it until the next
 * init sync.
 */
export async function handleDmStatus(
  channelId: string,
  net: api.DmNet | null,
  ctx?: QueryCtx
) {
  switch (net) {
    case 'inviting':
    case 'done':
      await db.insertChannels([api.toClientDm(channelId, false)], ctx);
      break;
    case 'invited':
      await db.insertChannels([api.toClientDm(channelId, true)], ctx);
      break;
    case 'archive':
    case null:
      // the dm list we sync from (`/dm`) excludes archived dms, so locally
      // an archived dm and a removed one look the same
      await db.deleteChannels([channelId], ctx);
      break;
  }
}

let lastAdded: string;

export async function handleAddPost(
  post: db.Post,
  replyMeta?: db.ReplyMeta | null,
  ctx?: QueryCtx
) {
  recordThreadPostsReceived([post], 'subscription');
  logger.log('event: add post', post);
  await perfTime(
    'handleAddPost.total',
    async () => {
      // We frequently get duplicate addPost events from the api,
      // so skip if we've just added this.
      if (post.id === lastAdded) {
        logger.log('skipping duplicate post.');
      } else {
        lastAdded = post.id;
      }

      // first check if it's a reply. If it is and we haven't already cached
      // it, we need to add it to the parent post
      if (post.parentId) {
        // Serialize the cache check with both writes. A snapshot or another
        // event may otherwise insert the reply after this check but before
        // the count update, causing the same reply to be counted twice.
        await batchEffects('handleAddPost.reply', (defaultCtx) =>
          withTransactionCtx(ctx ?? defaultCtx, async (txCtx) => {
            const cachedReply = await db.getPostByCacheId(
              {
                channelId: post.channelId,
                sentAt: post.sentAt,
                authorId: post.authorId,
              },
              txCtx
            );
            if (!cachedReply) {
              await perfTime('handleAddPost.addReplyToPost', () =>
                db.addReplyToPost(
                  {
                    parentId: post.parentId!,
                    replyAuthor: post.authorId,
                    replyTime: post.sentAt,
                    replyMeta,
                  },
                  txCtx
                )
              );
            }
            await perfTime(
              'handleAddPost.insertChannelPosts',
              () => db.insertChannelPosts({ posts: [post] }, txCtx),
              { isReply: 'true' }
            );
          })
        );
      } else {
        addToChannelPosts(post);
        await perfTime(
          'handleAddPost.insertChannelPosts',
          () => db.insertChannelPosts({ posts: [post] }, ctx),
          { isReply: 'false' }
        );
      }
      updateLastActivityTime();
    },
    {
      isReply: post.parentId ? 'true' : 'false',
      channelId: post.channelId,
    }
  );
}

export async function syncSequencedPosts(
  options: {
    channelId: string;
    cursorSequenceNum: number;
    mode: 'newer' | 'older' | 'around';
    count?: number;
  },
  ctx?: SyncCtx
) {
  let start, end: number;
  if (options.mode === 'newer') {
    start = options.cursorSequenceNum;
    end = options.cursorSequenceNum + (options.count ?? 50);
  } else if (options.mode === 'older') {
    start = Math.max(1, options.cursorSequenceNum - (options.count ?? 50));
    end = options.cursorSequenceNum;
  } else {
    const halfCount = Math.floor((options.count ?? 50) / 2);
    start = Math.max(1, options.cursorSequenceNum - halfCount);
    end = options.cursorSequenceNum + halfCount;
  }

  const result = await syncQueue.add('sequencedChannelPosts', ctx, () =>
    api.getSequencedChannelPosts({ channelId: options.channelId, start, end })
  );

  if (result.posts.length) {
    await db.insertChannelPosts({
      posts: result.posts,
    });
    updateLastActivityTime();
  }

  if (result.newestSequenceNum != null) {
    await db.setLatestChannelSequenceNum({
      channelId: options.channelId,
      sequenceNum: result.newestSequenceNum,
    });
  }

  return result;
}

export async function syncInitialPosts(config: {
  syncSize: 'heavy' | 'light';
}) {
  if (isDeskGated(getSession()?.deskCompat)) {
    // Startup is gated on desk compatibility. Return without marking the first
    // sync done, so it still runs once the ship is updated.
    return;
  }

  try {
    const params = {
      // TODO: set defaults once we have perf data that's not
      // tainted with base64
      channelCount: config.syncSize === 'heavy' ? 30 : 10,
      postCount: config.syncSize === 'heavy' ? 50 : 30,
    };
    const posts = await syncQueue.add(
      'initialPosts',
      { priority: SyncPriority.Medium },
      () => api.getInitialPosts(params)
    );
    if (posts.length) {
      await db.insertChannelPosts({ posts });
    }

    await db.didSyncInitialPosts.setValue(true);

    logger.trackEvent('Synced Initial Posts', {
      syncSize: config.syncSize,
      numPostsSynced: posts.length,
    });
  } catch (err) {
    logger.trackError('Failed to sync initial posts', {
      errorMessage: err.toString(),
    });
  }
}

export async function syncPosts(
  options: api.GetChannelPostsOptions,
  ctx?: SyncCtx
) {
  logger.log(
    'syncing posts',
    `${options.channelId}/${options.cursor}/${options.mode}`
  );
  const response = await syncQueue.add('channelPosts', ctx, () =>
    api.getChannelPosts(options)
  );

  if (response.posts.length) {
    await db.insertChannelPosts({
      posts: response.posts,
    });
    updateLastActivityTime();
  }

  if (response.newestSequenceNum != null) {
    await db.setLatestChannelSequenceNum({
      channelId: options.channelId,
      sequenceNum: response.newestSequenceNum,
    });
  }

  if (response.deletedPosts?.length) {
    if (options.count && response.deletedPosts.length === options.count) {
      // if the number of deleted ("null") posts matches the requested count,
      // we should fetch more posts to ensure we're not missing any.
      // if we don't do this, we may assume we're up to date when we're not.
      await syncPosts(
        {
          ...options,
          count: options.count * 2,
        },
        ctx
      );
    }
  }

  if (!response.newer) {
    await db.updateChannel({
      id: options.channelId,
      syncedAt: Date.now(),
    });
  }

  return response;
}

export async function syncChannelPreivews(channelIds: string[]) {
  const promises = channelIds.map(async (channelId) => {
    const channel = await db.getChannelWithRelations({ id: channelId });
    if (channel) {
      return channel;
    }

    const channelPreview = await api.getChannelPreview(channelId);
    if (!channelPreview) {
      return;
    }
    await db.insertChannels([channelPreview]);
    return channelPreview;
  });

  return Promise.all(promises);
}

const currentPendingMessageSyncs = new Map<string, Promise<boolean>>();
export async function syncChannelMessageDelivery({
  channelId,
}: {
  channelId: string;
}) {
  // Dedupe: if a delivery-sync is already in flight for this channel, reuse
  // it. The existing loop's isStillPending check already covers any messages
  // sent while it was running. Without this guard, rapid sends stack up
  // independent backoff loops, each firing its own syncPosts poll under load.
  const existing = currentPendingMessageSyncs.get(channelId);
  if (existing) {
    logger.log(`message delivery sync already in progress for ${channelId}`);
    return existing;
  }

  const syncPromise = (async () => {
    try {
      logger.log(`syncing messsage delivery for ${channelId}`);
      const result = await syncChannelWithBackoff({ channelId });
      logger.crumb(`all messages in channel are delivered`);
      logger.sensitiveCrumb(`channelId: ${channelId}`);
      return result;
    } catch (e) {
      logger.error(
        `some messages in ${channelId} still undelivered, is the channel offline?`
      );
      return false;
    } finally {
      currentPendingMessageSyncs.delete(channelId);
    }
  })();
  currentPendingMessageSyncs.set(channelId, syncPromise);
  return syncPromise;
}

export async function syncChannelWithBackoff({
  channelId,
}: {
  channelId: string;
}): Promise<boolean> {
  async function isStillPending() {
    // Delivery polling uses the dedicated `getDeliveryPendingPosts` query:
    // it keeps in-flight `enqueued` / `pending` rows visible even when the
    // user has locally cleared them, so mid-flight deletes still reconcile
    // against the server. UI ghost-row filtering lives in `getPendingPosts`.
    return (await db.getDeliveryPendingPosts(channelId)).length > 0;
  }

  const checkDelivered = async () => {
    if (!(await isStillPending())) {
      return true;
    }

    logger.log(`still have undelivered messages, syncing...`);
    await syncPosts(
      { channelId, mode: 'newest' },
      { priority: SyncPriority.High }
    );

    if (await isStillPending()) {
      throw new Error('Keep going');
    }

    return true;
  };

  return backOff(checkDelivered, {
    delayFirstAttempt: true,
    startingDelay: 3000, // 3 seconds
    maxDelay: 3 * 60 * 1000, // 3 minutes
    numOfAttempts: 20,
  });
}

export const clearSyncQueue = () => {
  // TODO: Model all sync functions as syncQueue.add calls so that this works on
  // more than just `syncStaleChannels`
  syncQueue.clear();
};

/*
  If there's a gap in time where we weren't subscribed to changes, we need to
  make sure our local data remains up to date. For now, this focuses on immediate
  concerns and punts on full correctness.
*/
export const handleDiscontinuity = async (config: {
  retainChannelStatus?: boolean;
  context?: string;
}) => {
  logger.trackEvent(AnalyticsEvent.SyncDiscontinuity, config);
  if (isSyncing) {
    // we probably don't want to do this while we're already syncing
    return;
  }

  const session = getSession();
  // The verdict has to survive the reset in either direction: a gate because
  // the notice is still the right UI until the re-probe says otherwise, and a
  // clean verdict because dropping it reads as "not probed yet" and tears down
  // whatever the shells only show on a known-good desk.
  const deskCompat = session?.deskCompat;
  if (session?.channelStatus && config.retainChannelStatus) {
    setSession({ channelStatus: session.channelStatus, deskCompat });
  } else if (deskCompat) {
    setSession({ deskCompat });
  } else {
    updateSession(null);
  }

  // clear any existing channel queries
  clearChannelPostsQueries();

  // finally, refetch start data. A session gated before it ever subscribed has
  // to recover as a cold start, or a newly compatible desk would never get its
  // subscriptions set up.
  const outcome = await syncStart(
    isDeskGated(deskCompat) ? deskCompat.subscribed : true
  );

  if (isDeskGated(deskCompat) && outcome === 'ok') {
    // The gate cleared on this restart, so the shells' post-start prefetch —
    // which returned as a no-op while it was up — has to be redone here.
    syncInitialPosts({ syncSize: 'light' }).catch(() => {});
  }
};

export const handleChannelStatusChange = async (status: ChannelStatus) => {
  updateSession({ channelStatus: status });

  // Trigger verification for posts marked as 'needs_verification' when connection becomes active
  if (status === 'active') {
    logger.log('Connection active, verifying pending posts...');
    db.getPostsByStatus({
      deliveryStatus: 'needs_verification',
    })
      .then((postsToVerify) => {
        if (postsToVerify.length > 0) {
          logger.log(
            `Found ${postsToVerify.length} posts needing verification.`
          );
          const channelsSet = new Set();
          postsToVerify.forEach((post) => {
            channelsSet.add(post.channelId);
          });
          logger.trackEvent('Verifying Unsent Posts', {
            numPosts: postsToVerify.length,
            numChannels: channelsSet.size,
          });
          postsToVerify.forEach((post) => {
            verifyPostDelivery(post).catch((err) => {
              logger.error('Error during post verification:', {
                postId: post.id,
                error: err,
              });
            });
          });
        } else {
          logger.log('No posts need verification.');
        }
      })
      .catch((err) => {
        logger.trackEvent('Error Verifying Unsent Posts', {
          error: err.toString(),
        });
        logger.error('Error fetching posts needing verification:', err);
      });
  }
};

let isSyncing = false;
// Which client lifetime took the lock, so a start that outlives its own login
// can't release a lock a newer one now holds.
let syncLockGeneration: number | null = null;
// Which client lifetime already has live subscriptions. A remount starts a
// fresh sync while the previous mount's subscriptions are still up, and
// registering a second set on top of them doubles every event. Logout bumps the
// generation (session.ts), so a genuinely new login subscribes again.
let subscribedGeneration: number | null = null;
export function clearSyncStartLock() {
  isSyncing = false;
  syncLockGeneration = null;
}

// Long enough to survive a slow ship, short enough that a hanging one doesn't
// hold the cold-start spinner indefinitely.
const DESK_PROBE_TIMEOUT = 10 * 1000;

/**
 * What a `syncStart` call actually did, so its callers can decide what to do
 * next without re-reading the session to work it out.
 *
 * - `ok`: the whole of sync start ran.
 * - `gated`: the desk probe refused the ship's %groups desk and recorded that
 *   verdict itself; nothing past the probe ran.
 * - `busy`: another start held the sync lock, so this call did nothing at all —
 *   in particular it did not re-probe.
 * - `abandoned`: the login ended mid-probe, so there is no one left to report
 *   to and the session was deliberately left alone.
 */
export type SyncStartOutcome = 'ok' | 'gated' | 'busy' | 'abandoned';

/**
 * Startup probe: is the ship's %groups desk new enough to serve the paths the
 * rest of sync start depends on? Anything other than `'ok'` means startup
 * should stop, and the non-`'ok'` outcomes are already recorded in the session
 * (or deliberately not, for `'abandoned'`) by the time this returns.
 *
 * Version only, and it fails open: a network error, a timeout, a missing docket
 * charge or anything else unparseable proceeds exactly as before. The docket
 * label is a proxy for path availability, not proof of it, so this errs towards
 * the pre-existing behaviour rather than towards blocking.
 *
 * It doubles as the app-info sync that used to run at low priority, so this
 * costs no extra requests: it still resolves the backend's reaction/notes
 * capabilities before the activity feed and subscriptions pick their endpoint
 * versions, falling back to the last-known persisted version if the fetch
 * fails.
 */
const checkDeskCompatibility = async (
  alreadySubscribed: boolean | undefined,
  syncStartPriority: { high: number; low: number }
): Promise<Exclude<SyncStartOutcome, 'busy'>> => {
  const existingDeskCompat = getSession()?.deskCompat;
  const priorGate = isDeskGated(existingDeskCompat)
    ? existingDeskCompat
    : undefined;
  if (priorGate) {
    // A retry from the notice. Keep the verdict it's displaying — the version,
    // and whether the gated run was a recovery — so the shell keeps the notice
    // on screen instead of dropping back to the cold-start spinner.
    if (priorGate.status !== 'probing') {
      updateSession({
        deskCompat: { ...priorGate, status: 'probing' },
      });
    }
  } else if (!alreadySubscribed && !existingDeskCompat) {
    // First probe of this session: the shell holds a spinner while it runs, so
    // the app never flashes on before the notice. A recovery sync already has a
    // rendered app, and an existing verdict stays put until this one replaces
    // it — re-probing must not read as "not probed yet".
    updateSession({
      deskCompat: {
        status: 'probing',
        current: null,
        minimum: MIN_GROUPS_VERSION,
        subscribed: false,
      },
    });
  }

  // Whatever comes back has to belong to the login that asked for it: logout
  // tears the client down mid-probe, and the next login — even to the same ship,
  // which internalConfigureClient serves with the same Urbit object and ship
  // name — must not inherit this one's verdict or persisted app info.
  const probeGeneration = getClientGeneration();
  const loginEnded = () =>
    getSession() === null || getClientGeneration() !== probeGeneration;
  let abandoned = false;
  const isAbandoned = () => abandoned || loginEnded();

  // Each scry is bounded on its own, but a 403 costs a reauth and a second
  // request, so bound the wait for the pair here too — startup shouldn't sit
  // behind the worst case of both.
  let probeTimer: ReturnType<typeof setTimeout> | undefined;
  const probeTimedOut = new Promise<null>((resolve) => {
    probeTimer = setTimeout(() => {
      abandoned = true;
      resolve(null);
    }, DESK_PROBE_TIMEOUT);
  });

  const appInfo = await Promise.race([
    syncAppInfo(
      { priority: syncStartPriority.high, retry: false },
      { timeout: DESK_PROBE_TIMEOUT, isStale: isAbandoned }
    ).catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      // Transient network failures are expected here, and the persisted desk
      // version covers them.
      if (isIgnoredError(err)) {
        logger.crumb('Desk compatibility probe failed', message);
      } else {
        logger.trackError('Desk compatibility probe failed', {
          error: message,
          status: httpStatusFromError(err),
        });
      }
      return null;
    }),
    probeTimedOut,
  ]).finally(() => clearTimeout(probeTimer));

  if (loginEnded()) {
    // Logged out, or re-clientted, while we waited. Leave the session alone and
    // stop: whoever comes next runs their own sync start.
    return 'abandoned';
  }

  if (!appInfo) {
    // Failed, or timed out and gave up. Fall back to the last-known persisted
    // version for the capability flags; what that means for startup is decided
    // by the classification below.
    syncReactionSupport().catch(() => {});
  }

  const classification = classifyDeskVersion(appInfo?.groupsVersion);

  if (classification === 'unknown' && priorGate?.current) {
    // A retry that learned nothing — the probe failed, timed out, or came back
    // unreadable. Keep the verdict we already have: failing open is for a first
    // probe with nothing to fall back on, not for discarding a version we did
    // observe. Only seeing a good version clears this.
    updateSession({
      deskCompat: { ...priorGate, status: 'incompatible' },
    });
    logger.crumb('desk compatibility retry was inconclusive; keeping the gate');
    return 'gated';
  }

  if (classification === 'outdated') {
    const current = appInfo?.groupsVersion ?? null;
    updateSession({
      deskCompat: {
        status: 'incompatible',
        current,
        minimum: MIN_GROUPS_VERSION,
        subscribed: !!alreadySubscribed,
      },
    });
    logger.trackEvent(AnalyticsEvent.DeskIncompatible, {
      current,
      minimum: MIN_GROUPS_VERSION,
      recovery: !!alreadySubscribed,
    });
    return 'gated';
  }

  // A recorded verdict, not a clear: until this lands, nothing else in the app
  // may assume the desk is usable — and a previously gated session has to be
  // able to recover in place once the ship updates.
  updateSession({ deskCompat: { status: 'ok' } });
  logger.crumb(`finished syncing app info`);
  return 'ok';
};

/**
 * Re-run startup after the ship has (hopefully) been updated. Keeps the current
 * client — dropping it would abort the SSE channel and any live subscriptions
 * for no gain — and resumes with the same alreadySubscribed semantics the gated
 * run had, so a recovery-time gate never double-subscribes.
 *
 * `onRecovered` is the caller's own post-start work. The shells chain it off
 * their one `syncStart` call, which already resolved `'gated'`, so a successful
 * retry has to run it again — and they don't agree on what it is (mobile picks
 * a sync size from the network, web always asks for a light one).
 */
export const retryDeskCompatibility = async (options?: {
  onRecovered?: () => void | Promise<void>;
}) => {
  const deskCompat = getSession()?.deskCompat;
  if (!isDeskGated(deskCompat)) {
    return;
  }

  // Both the restore and the continuation below belong to the login that
  // pressed the button: after a logout there is nothing to restore the notice
  // for, and after a re-login the gate on screen is the new login's.
  const retryGeneration = getClientGeneration();
  const isSameLogin = () => getClientGeneration() === retryGeneration;

  // Nothing re-probed, so put the notice back rather than leaving Try again
  // spinning.
  const restoreNotice = () => {
    if (isSameLogin()) {
      updateSession({ deskCompat: { ...deskCompat, status: 'incompatible' } });
    }
  };

  updateSession({ deskCompat: { ...deskCompat, status: 'probing' } });

  let outcome: SyncStartOutcome;
  try {
    outcome = await syncStart(deskCompat.subscribed);
  } catch (err) {
    // A throw carries no outcome, so this is the one place that still has to
    // ask the session what happened: sync start can also fail well *after* the
    // probe cleared the desk, and that verdict stands — the failure was
    // somewhere else, and the notice must not come back and claim otherwise.
    if (getSession()?.deskCompat?.status === 'probing') {
      restoreNotice();
    }
    throw err;
  }

  if (outcome === 'busy') {
    // Another sync start held the lock, so the retry's own start never reached
    // the probe.
    restoreNotice();
    return;
  }

  if (outcome === 'ok' && isSameLogin()) {
    // 'gated' needs nothing more — the probe wrote its own verdict — and
    // 'abandoned' means the login that pressed the button is gone.
    await options?.onRecovered?.();
  }
};

export const syncStart = async (
  alreadySubscribed?: boolean
): Promise<SyncStartOutcome> => {
  if (isSyncing) {
    // we probably don't want multiple sync starts
    return 'busy';
  }
  isSyncing = true;
  const startGeneration = getClientGeneration();
  syncLockGeneration = startGeneration;
  // A caller that thinks it's starting cold may be a remount over subscriptions
  // this client lifetime already established; treat that as a warm start.
  const isSubscribed =
    alreadySubscribed || subscribedGeneration === startGeneration;
  updateSession({ phase: 'high' });

  if (!isSubscribed) {
    // Only clear cached presence on a fresh startup. During recovery syncs we keep
    // the current snapshot until new presence events arrive to avoid UI flicker
    clearPresenceState();
  }

  const startTime = Date.now();
  logger.crumb(`sync start running${isSubscribed ? ' (recovery)' : ''}`);

  try {
    let didLoadCachedContacts = false;
    // Only meaningful on the subscribing path: the marker below needs to know
    // that this set went up, and both its failure and the writers' are caught
    // out of reach of it.
    let didSubscribeHighPriority = false;

    // if running while already subscribed, execute the sync with lower priority. It's
    // needed for correctness, but expensive and usually inconsequential
    const syncStartPriority = {
      high: isSubscribed ? SyncPriority.Medium : SyncPriority.High,
      low: isSubscribed ? SyncPriority.Low : SyncPriority.Medium,
    };

    const deskOutcome = await checkDeskCompatibility(
      isSubscribed,
      syncStartPriority
    );
    if (deskOutcome !== 'ok') {
      // The ship's desk is too old to serve the paths the rest of this function
      // needs, or the login it was running for has gone. Stop before init,
      // subscriptions and first-sync bookkeeping, and resolve rather than throw
      // so every caller's success path is a no-op.
      return deskOutcome;
    }

    if (isSubscribed) {
      subscribeToBucketsIfMissed();
    }

    // Returning sessions give missed changes a head start before the bulk
    // writers compete for SQLite. A fresh login has no saved cursor: once
    // its changes request is queued, its initial snapshot can start too.
    let firstSync = false;
    const startupPosts = createDeferred<void>();
    await new Promise<void>((ready) => {
      const isE2eRun = (globalThis as any).TLON_IS_E2E === true;
      const timer = setTimeout(ready, isE2eRun ? 0 : 1000);
      const onFirstSyncQueued = () => {
        firstSync = true;
        clearTimeout(timer);
        ready();
      };
      void syncSince({
        syncCtx: { priority: SyncPriority.High },
        callCtx: { cause: 'sync-start' },
        onFirstSyncQueued,
        pendingStartupPosts: () =>
          firstSync ? startupPosts.promise : undefined,
      }).catch((error) =>
        logger.trackError('sync start: changes sync failed', { error })
      );
    });
    if (getClientGeneration() !== startGeneration) {
      startupPosts.resolve();
      return 'abandoned';
    }

    try {
      await batchEffects('sync start (high)', async (queryCtx) => {
        // this allows us to run the api calls first in parallel but handle
        // writing the data in a specific order
        const yieldWriter = true;
        const highPrioritySyncCtx = {
          priority: syncStartPriority.high,
          retry: true,
        };

        // first kickoff the fetching
        const initQueued = firstSync ? createDeferred<void>() : undefined;
        const syncInitPromise = syncInitData(
          highPrioritySyncCtx,
          queryCtx,
          yieldWriter,
          initQueued && {
            onInitQueued: initQueued.resolve,
            onRosterStart: () => {
              if (getClientGeneration() === startGeneration)
                syncLatestPostsPromise ??= fetchHeads();
            },
            // Let the visible conversation read its committed rows and lay
            // out before bulk writes. A tab change or a stalled layout must
            // not block the rest of sync.
            beforeRosterWrites: (firstScreen) =>
              brieflyWaitForForegroundData(
                Promise.all([
                  firstScreen,
                  Promise.resolve(syncContactsPromise).catch(() => {}),
                ]),
                1000
              ),
          }
        );
        if (initQueued) {
          // Reserve init's worker first. On hosted bot logins also give the
          // focused screen a chance to queue its own read before bulk requests.
          await Promise.race([initQueued.promise, syncInitPromise]);
          if (
            (await db.hostingBotEnabled.getValue()) &&
            getClientGeneration() === startGeneration &&
            foregroundDm?.generation !== startGeneration &&
            api.getCurrentUserIsHosted()
          ) {
            const queued = createDeferred<void>();
            const slot = {
              generation: startGeneration,
              queued: queued.resolve,
            };
            foregroundQueueSlot = slot;
            try {
              await brieflyWaitForForegroundData(
                Promise.race([queued.promise, syncInitPromise])
              );
            } finally {
              if (foregroundQueueSlot === slot) foregroundQueueSlot = undefined;
            }
          }
          if (getClientGeneration() !== startGeneration) return;
        }
        didLoadCachedContacts = await LocalCache.loadCachedContacts();
        // if we don't have cached contacts, we need to load them with high priority
        const syncContactsPromise = didLoadCachedContacts
          ? () => Promise.resolve()
          : syncContacts(
              highPrioritySyncCtx,
              queryCtx,
              yieldWriter,
              () =>
                foregroundDm?.generation === startGeneration &&
                !foregroundDm.signal.aborted
                  ? foregroundDm.channelId
                  : undefined,
              firstSync
            );

        const openingBot =
          firstSync &&
          foregroundDm?.generation === startGeneration &&
          !foregroundDm.signal.aborted;
        // The focused page already supplies this DM. Keep the bulk preview
        // request out of its first layout and the directory fetch.
        const fetchHeads = () =>
          syncLatestPosts(highPrioritySyncCtx, queryCtx, yieldWriter);
        let syncLatestPostsPromise = openingBot ? undefined : fetchHeads();
        const subsPromise = isSubscribed
          ? Promise.resolve()
          : setupHighPrioritySubscriptions({
              priority: syncStartPriority.high - 1,
            }).then(() => logger.crumb('subscribed high priority'));
        // Recorded from this promise's own fulfillment, not after the `await`
        // below: the writers in between can throw into the batch's catch, and
        // this set is already live by then. The empty rejection handler is only
        // here so this derived promise doesn't go unhandled — the `await` is
        // still what surfaces a failed subscribe into the catch.
        subsPromise.then(
          () => {
            didSubscribeHighPriority = true;
          },
          () => {}
        );

        const trackStep = (function () {
          let last = Date.now();
          return (event: AnalyticsEvent) => {
            const now = Date.now();
            logger.trackEvent(event, { duration: now - last });
            last = now;
          };
        })();

        // then enforce the ordering of writes to avoid race conditions
        const initWriter = await syncInitPromise;
        trackStep(AnalyticsEvent.InitDataFetched);
        await initWriter();
        trackStep(AnalyticsEvent.InitDataWritten);
        logger.crumb('finished writing init data');

        if (getClientGeneration() !== startGeneration) return;
        const latestPostsWriter = await (syncLatestPostsPromise ??
          fetchHeads());
        trackStep(AnalyticsEvent.LatestPostsFetched);
        await latestPostsWriter();
        startupPosts.resolve();
        trackStep(AnalyticsEvent.LatestPostsWritten);
        logger.crumb('finished writing latest posts');

        // Now that posts are synced, apply any hidden post IDs we stored earlier
        const hiddenPostIds = (globalThis as any).__tempHiddenPostIds;
        if (hiddenPostIds && hiddenPostIds.length > 0) {
          try {
            await db.resetHiddenPosts(hiddenPostIds, queryCtx);
            logger.crumb(
              `applied ${hiddenPostIds.length} hidden post IDs after sync`
            );
          } catch (e) {
            logger.error('Failed to apply hidden posts after sync:', e);
            // Don't fail the entire sync if this fails
          } finally {
            delete (globalThis as any).__tempHiddenPostIds;
          }
        }

        const contactsWriter = await syncContactsPromise;
        await contactsWriter();

        await subsPromise;
        trackStep(AnalyticsEvent.SubscriptionsEstablished);
        logger.crumb('finished initializing high priority subs');

        logger.crumb(`finished high priority init sync`);
        logger.trackEvent(AnalyticsEvent.SessionInitialized, {
          duration: Date.now() - startTime,
        });
        updateSession({ startTime: Date.now() });
      });
    } catch (err) {
      logger.trackError(AnalyticsEvent.ErrorSyncStartHighPriority, err);
    } finally {
      startupPosts.resolve();
    }

    if (getClientGeneration() !== startGeneration) return 'abandoned';
    updateSession({ phase: 'low' });
    const lowPriorityPromises = [
      isSubscribed
        ? Promise.resolve()
        : setupLowPrioritySubscriptions({
            priority: syncStartPriority.low,
          }).then(() => {
            if (didSubscribeHighPriority) {
              // Both sets are confirmed up for this client lifetime, so a later
              // start in the same lifetime skips them. If either failed the
              // marker stays unset and the next start registers again — it may
              // duplicate the set that did work, which is what happens today,
              // but it never leaves an event stream missing for the session.
              subscribedGeneration = startGeneration;
            }
            logger.crumb('subscribed low priority');
          }),
      // On recovery the live subscription persists across the discontinuity,
      // so setupLowPrioritySubscriptions (and its post-subscribe lens
      // backfill) is skipped. Rescry /v1/lens directly to recover any events
      // missed while the SSE connection was down. No-ops on ships without
      // %steward (syncLensRuns swallows the 404).
      isSubscribed
        ? syncLensRuns({ priority: syncStartPriority.low + 1 }).then(() =>
            logger.crumb('finished recovery lens backfill')
          )
        : Promise.resolve(),
      resetActivity({ priority: syncStartPriority.low + 1, retry: true }).then(
        () => logger.crumb(`finished resetting activity`)
      ),
      // if we had cached contacts, we refresh them here with low priority
      didLoadCachedContacts
        ? syncContacts({
            priority: syncStartPriority.low + 1,
            retry: true,
          }).then(() => logger.crumb(`finished syncing contacts`))
        : Promise.resolve(),
      syncSettings({ priority: syncStartPriority.low + 1 })
        .then(() => migrateLegacyContextLensFlag())
        .then(() => logger.crumb(`finished syncing settings`)),
      syncVolumeSettings({ priority: syncStartPriority.low + 1 }).then(() =>
        logger.crumb(`finished syncing volume settings`)
      ),
      syncStorageSettings({ priority: syncStartPriority.low + 1 }).then(() =>
        logger.crumb(`finished initializing storage`)
      ),
      syncPushNotificationsSetting({
        priority: syncStartPriority.low + 1,
      }).then(() =>
        logger.crumb(`finished syncing push notifications setting`)
      ),
      syncStewardBots({ priority: syncStartPriority.low + 1 }).then(() =>
        logger.crumb(`finished syncing steward bots`)
      ),
      syncSystemContacts({ priority: syncStartPriority.low + 1 }).then(() => {
        logger.crumb(`finished syncing system contacts`);
      }),
      syncContactDiscovery({ priority: syncStartPriority.low + 1 }).then(() => {
        logger.crumb(`finished syncing contact discovery`);
      }),
    ];

    await Promise.all(lowPriorityPromises)
      .then(() => {
        logger.crumb(`finished low priority sync`);
      })
      .catch((e) => {
        logger.trackError(AnalyticsEvent.ErrorSyncStartLowPriority, e);
      });

    updateSession({ phase: 'ready' });

    await failEnqueuedPosts();

    // post sync initialization work
    await verifyUserInviteLink();
    db.userHasCompletedFirstSync.setValue(true);

    return 'ok';
  } finally {
    if (getClientGeneration() === startGeneration) {
      // Only the login that started this run gets to mark it done; otherwise
      // this resurrects a session the user has logged out of.
      updateSession({ phase: 'ready' });
    }
    if (syncLockGeneration === startGeneration) {
      // A newer login's start may already hold the lock (logout clears it, and
      // the next start takes it) — that one releases it itself.
      isSyncing = false;
      syncLockGeneration = null;
    }
  }
};

// Which client lifetime has its %buckets subscription open or opening, so the
// high-priority set and the late path below never both open it.
let bucketsSubscribedGeneration: number | null = null;
// Which client lifetime's high-priority set has already read the capability.
// Until then a change is that set's to pick up when it reads it; from then on,
// only the late path below can open %buckets for the lifetime.
let bucketsCheckedGeneration: number | null = null;

async function subscribeToBucketsOnce() {
  const generation = getClientGeneration();
  if (
    !api.getDeskSupportsBuckets() ||
    bucketsSubscribedGeneration === generation
  ) {
    return;
  }
  bucketsSubscribedGeneration = generation;
  // Not open after all, so the next chance in this lifetime tries again. A
  // watch %buckets nacks lands here after the subscribe has already resolved.
  const reopen = () => {
    if (bucketsSubscribedGeneration === generation) {
      bucketsSubscribedGeneration = null;
    }
  };
  try {
    await api.subscribeToBuckets(createHandler(handleBucketsUpdate), reopen);
  } catch (err) {
    reopen();
    throw err;
  }
}

// A ship upgraded to a Buckets desk while the app stays open is found by the
// recovery sync's re-probe, and that sync skips subscribing because everything
// it would watch is still up. %buckets is the exception: it was never watched,
// and useLiveBucket reads only what this subscription reduces into the
// database, so the Bucket the capability now opens would stay empty until a
// restart. Run when the capability changes, and by every recovery sync, since
// a failed attempt leaves the capability on and nothing would change it again.
function subscribeToBucketsIfMissed() {
  if (
    getSession() === null ||
    bucketsCheckedGeneration !== getClientGeneration()
  ) {
    return;
  }
  subscribeToBucketsOnce().catch((error) =>
    logger.trackError('buckets: late subscribe failed', { error })
  );
}

let watchingBucketsSupport = false;

// Registered on first use rather than on import, so the modules that import
// sync under a partial api mock never reach it.
function watchBucketsSupport() {
  if (watchingBucketsSupport) {
    return;
  }
  watchingBucketsSupport = true;
  api.onDeskSupportsBucketsChange(subscribeToBucketsIfMissed);
}

export const setupHighPrioritySubscriptions = async (ctx?: SyncCtx) => {
  return syncQueue.add('setupHighPrioritySubscriptions', ctx, () => {
    bucketsCheckedGeneration = getClientGeneration();
    watchBucketsSupport();
    return Promise.all([
      api.subscribeToChannelsUpdates(createHandler(handleChannelsUpdate)),
      // Gated on the same capability that picks the init endpoint. The desk
      // gate admits anything at or above MIN_GROUPS_VERSION (12.2.0) while
      // %buckets arrives at 12.3.0, so there is a supported band where the
      // agent is simply absent: watching it there is nacked, and one
      // rejection in this Promise.all takes every high-priority subscription
      // down with it.
      subscribeToBucketsOnce(),
      api.subscribeToChatUpdates(createHandler(handleChatUpdate)),
      api.subscribeGroups(createHandler(handleGroupUpdate)),
      api.subscribeToPresenceUpdates(handlePresenceEvent),
    ]);
  });
};

export const setupLowPrioritySubscriptions = async (ctx?: SyncCtx) => {
  return syncQueue.add('setupLowPrioritySubscription', ctx, async () => {
    // returns null (and skips backfill) when the ship lacks the %steward agent
    const lensSubscription = api.subscribeToLensUpdates(handleLensUpdate);
    await Promise.all([
      api.subscribeToActivity(createBatchHandler(handleActivityUpdate)),
      api.subscribeToContactUpdates(createHandler(handleContactUpdate)),
      api.subscribeToStorageUpdates(createHandler(handleStorageUpdate)),
      api.subscribeToLanyardUpdates(handleLanyardUpdate),
      api.subscribeToSettings(createHandler(handleSettingsUpdate)),
      lensSubscription,
    ]);

    // Backfill, not subscription. Callers read this function's result as
    // "are the subscriptions up?", so a failed backfill must not answer no.
    if ((await lensSubscription) !== null) {
      syncLensRuns().catch((e) =>
        logger.trackError('post-subscribe lens backfill failed', { error: e })
      );
    }
  });
};

async function failEnqueuedPosts() {
  const enqueuedPosts = await db.getEnqueuedPosts();
  await Promise.all(
    enqueuedPosts.map(async (post) => {
      await db.updatePost({ id: post.id, deliveryStatus: 'failed' });
    })
  );
}
