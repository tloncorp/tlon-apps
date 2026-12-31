import {
  QueryFunctionContext,
  UseQueryOptions,
  UseQueryResult,
  skipToken,
  useQueries,
  useQuery,
} from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { getMessagesFilter } from '@tloncorp/api';
import { referenceLookupId } from '@tloncorp/api/client/references';
import * as ub from '@tloncorp/api/urbit';
import { isMatch, pick } from 'lodash';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import * as db from '../db';
import { GroupedChats } from '../db/types';
import * as logic from '../logic';
import {
  getWorkspaceNoteChanges,
  loadWorkspaceActivity,
} from './workspaceActivity';
import {
  type UnseenActivityExclusions,
  countUnseenActivity,
} from './activityBadges';
import { getBotReplyFeedbackQueryKey } from './botReplyFeedback';
import { hasCustomS3Creds, hasHostingUploadCreds } from './storage';
import { syncChannelPreivews, syncPostReference } from './sync';
import { keyFromQueryDeps, useKeyFromQueryDeps } from './useKeyFromQueryDeps';

export type CustomQueryConfig<T> = Pick<
  UseQueryOptions<T, Error, T>,
  'enabled'
>;

export const useAllChannels = ({ enabled }: { enabled?: boolean }) => {
  const querykey = useKeyFromQueryDeps(db.getAllChannels);
  return useQuery({
    queryKey: ['allChannels', querykey],
    queryFn: () => db.getAllChannels(),
    enabled,
  });
};

/**
 * The viewer's durable A2UI selections in a channel. Depends on the posts
 * table, so the optimistic insert of a reply invalidates it immediately and a
 * just-answered control locks in the same tick it posts.
 */
export const useA2UISelections = ({
  channelId,
  authorId,
  enabled,
}: {
  channelId: string;
  authorId: string;
  enabled?: boolean;
}) => {
  const deps = useKeyFromQueryDeps(db.getA2UISelections);
  return useQuery({
    queryKey: ['a2uiSelections', deps, channelId, authorId],
    queryFn: () => db.getA2UISelections({ channelId, authorId }),
    enabled,
  });
};

export const useAgentA2UIProtocolReceipts = ({
  channelId,
  authorId,
  enabled,
}: {
  channelId: string;
  authorId: string;
  enabled?: boolean;
}) => {
  const deps = useKeyFromQueryDeps(db.getAgentA2UIProtocolReceipts);
  return useQuery({
    queryKey: ['agentA2UIProtocolReceipts', deps, channelId, authorId],
    queryFn: () => db.getAgentA2UIProtocolReceipts({ channelId, authorId }),
    enabled,
  });
};

// A new message can move a chat to the top. Comparing by position would
// replace every row it passed, defeating the memoized chat list items.
function shareChats(previous: unknown, next: unknown): GroupedChats {
  const old = previous as GroupedChats | undefined;
  const chats = next as GroupedChats;
  if (!old) return chats;

  const pinned = logic.shareRows(old.pinned, chats.pinned);
  const pending = logic.shareRows(old.pending, chats.pending);
  const unpinned = logic.shareRows(old.unpinned, chats.unpinned);
  return pinned === old.pinned &&
    pending === old.pending &&
    unpinned === old.unpinned
    ? old
    : { pinned, pending, unpinned };
}

export const useCurrentChats = (
  queryConfig?: CustomQueryConfig<GroupedChats>
): UseQueryResult<GroupedChats | null> => {
  return useQuery({
    queryFn: ({ queryKey }) => db.getChats({ queryKey }),
    queryKey: ['currentChats', useKeyFromQueryDeps(db.getChats)],
    structuralSharing: shareChats,
    ...queryConfig,
  });
};

export const useUnjoinedGroupChannels = (groupId: string) => {
  const deps = useKeyFromQueryDeps(db.getUnjoinedGroupChannels);
  return useQuery({
    queryKey: [['unjoinedChannels', groupId], deps],
    queryFn: async () => {
      if (!groupId) {
        return [];
      }
      const unjoined = await db.getUnjoinedGroupChannels(groupId);
      return unjoined;
    },
  });
};

export const usePins = (
  queryConfig?: CustomQueryConfig<db.Pin[]>
): UseQueryResult<db.Pin[] | null> => {
  return useQuery({
    queryFn: async () => {
      return db.getPins();
    },
    queryKey: ['pins', useKeyFromQueryDeps(db.getPins)],
    ...queryConfig,
  });
};

// All settings live in one row. Cache it once and let each observer select
// its own fields. A fresh database has no row until the first settings sync.
async function readSettings() {
  return (await db.getSettings()) ?? null;
}

type SettingsRow = Awaited<ReturnType<typeof readSettings>>;

function useSettingsQuery<T = SettingsRow>(
  select?: (row: SettingsRow) => T,
  enabled = true
) {
  const deps = useKeyFromQueryDeps(db.getSettings);
  return useQuery({
    queryKey: ['settings', deps],
    queryFn: readSettings,
    select,
    enabled,
  });
}

export const useSettings = () => useSettingsQuery();

export const useContextLensRun = ({
  botShip,
  lensId,
}: {
  botShip: string;
  lensId: string;
}) => {
  const deps = useKeyFromQueryDeps(db.getContextLensRun);
  return useQuery({
    queryKey: ['contextLensRun', deps, botShip, lensId],
    queryFn: () => db.getContextLensRun({ botShip, lensId }),
  });
};

/** One scheduled task's synced runs, newest first. */
export const useCronJobRuns = ({
  botShip,
  jobId,
  since,
  limit,
}: {
  botShip: string;
  jobId: string;
  /** Only runs received at or after this time. */
  since?: number;
  /** The newest this many; all of them when unset. */
  limit?: number;
}) => {
  const deps = useKeyFromQueryDeps(db.getContextLensRunsForCronJob);
  return useQuery({
    queryKey: ['cronJobRuns', deps, botShip, jobId, since, limit],
    queryFn: () =>
      db.getContextLensRunsForCronJob({ botShip, jobId, since, limit }),
  });
};

export const useRecentContextLensRuns = (count?: number) => {
  const deps = useKeyFromQueryDeps(db.getRecentContextLensRuns);
  return useQuery({
    queryKey: ['recentContextLensRuns', deps, count],
    queryFn: () => db.getRecentContextLensRuns({ count }),
  });
};

export const useContextLensBotShips = () => {
  const deps = useKeyFromQueryDeps(db.getContextLensBotShips);
  return useQuery({
    queryKey: ['contextLensBotShips', deps],
    queryFn: () => db.getContextLensBotShips(),
  });
};

export const useHasContextLensBotInChat = ({
  chatId,
  botShips,
}: {
  chatId: string | null;
  botShips?: string[];
}) => {
  const deps = useKeyFromQueryDeps(db.hasContextLensBotInChat);
  return useQuery({
    queryKey: ['hasContextLensBotInChat', deps, chatId, botShips],
    queryFn:
      chatId && botShips?.length
        ? () => db.hasContextLensBotInChat({ chatId, botShips })
        : skipToken,
  });
};

export const useCalmSettings = () =>
  useSettingsQuery((settings) => ({
    disableAvatars: settings?.disableAvatars ?? false,
    disableNicknames: settings?.disableNicknames ?? false,
    disableRemoteContent: settings?.disableRemoteContent ?? false,
  }));

export const useMessagesFilter = () =>
  useSettingsQuery((settings) => getMessagesFilter(settings?.messagesFilter));

export const useActivitySeenMarker = () =>
  useSettingsQuery((settings) => settings?.activitySeenTimestamp ?? 1);

export const useCanUpload = () => {
  return (
    useQuery({
      queryKey: db.STORAGE_SETTINGS_QUERY_KEY,
      queryFn: async () => {
        const [config, credentials] = await Promise.all([
          db.storageConfiguration.getValue(),
          db.storageCredentials.getValue(),
        ]);
        return (
          !config ||
          hasHostingUploadCreds(config, credentials) ||
          hasCustomS3Creds(config, credentials)
        );
      },
    }).data ?? true
  );
};

export const useContact = (options: { id: string; enabled?: boolean }) => {
  const deps = useKeyFromQueryDeps(db.getContact, options);
  const { enabled = true, ...queryOptions } = options;
  return useQuery({
    enabled,
    queryKey: [['contact', options.id], deps],
    queryFn: () => db.getContact(queryOptions),
  });
};

export const useBlockedContacts = () => {
  const depsKey = useKeyFromQueryDeps(db.getBlockedUsers);
  return useQuery({
    queryKey: ['blockedContacts', depsKey],
    queryFn: () => db.getBlockedUsers(),
  });
};

export const useContacts = () => {
  const deps = useKeyFromQueryDeps(db.getContacts);
  return useQuery({
    queryKey: ['contacts', deps],
    queryFn: () => db.getContacts(),
  });
};

export const useMentionCandidates = ({
  chatId,
  query,
  enabled,
}: {
  chatId: string;
  query: string;
  enabled?: boolean;
}) => {
  const deps = useKeyFromQueryDeps(db.getMentionCandidates);
  return useQuery({
    queryKey: ['mentionCandidates', deps, chatId, query],
    queryFn: () => db.getMentionCandidates({ chatId, query }),
    enabled,
  });
};

export const useNotifyingUnreadSourceCount = () => {
  return useQuery({
    queryKey: [
      'notifyingUnreadSourceCount',
      useKeyFromQueryDeps(db.getNotifyingUnreadSourceCount),
    ],
    queryFn: () => db.getNotifyingUnreadSourceCount(),
  });
};

export const useGroupVolumeLevel = (groupId: string) => {
  const deps = useKeyFromQueryDeps(db.getGroupVolumeSetting);
  return useQuery({
    queryKey: ['groupVolumeLevel', deps, groupId],
    queryFn: () => db.getGroupVolumeSetting({ groupId }),
  });
};

export const useChannelVolumeLevel = (channelId: string) => {
  const deps = useKeyFromQueryDeps(db.getChannelVolumeSetting);
  return useQuery({
    queryKey: ['channelVolumeLevel', deps, channelId],
    queryFn: () => db.getChannelVolumeSetting({ channelId }),
  });
};

export const useVolumeExceptions = () => {
  const deps = useKeyFromQueryDeps(db.getVolumeExceptions);
  return useQuery({
    queryKey: ['volumeExceptions', deps],
    queryFn: () => db.getVolumeExceptions(),
  });
};

export const useBaseVolumeLevel = (): ub.NotificationLevel => {
  const deps = useKeyFromQueryDeps(db.getVolumeSetting);

  const { data } = useQuery({
    queryKey: ['baseVolumeLevel', deps],
    queryFn: () => db.getVolumeSetting('base'),
  });

  if (data) {
    return data.level;
  }

  return 'medium';
};

export const useActivityIsEmpty = () => {
  const depsKey = useKeyFromQueryDeps(db.checkActivityEmpty);
  return useQuery({
    queryKey: ['activityIsEmpty', depsKey],
    queryFn: () => db.checkActivityEmpty(),
  });
};

/**
 * Unseen activity that deserves a badge. Pass `excludeChannelId` for a
 * surface that already badges that channel on its own, so one message does
 * not light several indicators at once.
 */
export const useUnreadUnseenActivityCount = ({
  excludeChannelId,
  excludeIds,
}: UnseenActivityExclusions = {}) => {
  const depsKey = useKeyFromQueryDeps(db.getUnreadUnseenActivityEvents);
  const { data: seenMarker } = useActivitySeenMarker();
  const { data: meaningfulUnseenActivity } = useQuery({
    queryKey: ['unseenUnreadActivity', depsKey, seenMarker],
    queryFn: () =>
      db.getUnreadUnseenActivityEvents({ seenMarker: seenMarker ?? Infinity }),
  });

  return countUnseenActivity(meaningfulUnseenActivity, {
    excludeChannelId,
    excludeIds,
  });
};

export const useHaveUnreadUnseenActivity = () =>
  useUnreadUnseenActivityCount() > 0;

const channelUnreadOptions = (channelId?: string | null) => ({
  queryKey: ['channelUnread', keyFromQueryDeps(db.getChannelUnread), channelId],
  queryFn: async () =>
    (await db.getChannelUnread({ channelId: channelId ?? '' })) ?? null,
});

// A missing cache entry and a checked channel with no unread row are distinct.
export function getCachedChannelUnread(channelId: string) {
  const entry = db.queryClient.getQueryState<db.ChannelUnread | null>(
    channelUnreadOptions(channelId).queryKey
  );
  return entry?.status === 'success' && !entry.isInvalidated
    ? entry.data
    : undefined;
}

// The entry snapshot and the live observer mount together. Share the first
// read, but always ask SQLite again when returning to a cached channel.
export const fetchChannelUnread = (channelId: string) => {
  const options = channelUnreadOptions(channelId);
  // A live invalidation can cancel a refetch of a populated query. The
  // snapshot still needs its own answer in that case.
  return db.queryClient.getQueryData(options.queryKey) === undefined
    ? db.queryClient.fetchQuery(options)
    : options.queryFn();
};

const useChannelUnreadRow = (channelId?: string | null) => {
  const { data } = useQuery({
    ...channelUnreadOptions(channelId),
    enabled: !!channelId,
  });
  return data ?? null;
};

/** A channel's unread row as it is stored now, for comparing with a snapshot. */
export const useChannelUnread = (channelId?: string | null) =>
  useChannelUnreadRow(channelId);

export const useChannelUnreadCount = (channelId?: string | null) =>
  useChannelUnreadRow(channelId)?.count ?? 0;

/**
 * Whether a channel should read as unread. New posts raise `count`; a
 * notification-only event such as a reaction raises `notify` and leaves
 * `count` alone, and a badge keyed on the count alone would miss it.
 */
export const useChannelHasUnread = (channelId?: string | null) => {
  const row = useChannelUnreadRow(channelId);
  // A reply or reaction inside a thread is recorded in thread_unreads alone;
  // the channel row keeps count and notify untouched.
  const threadDepsKey = useKeyFromQueryDeps(db.getThreadUnreadsByChannel);
  const { data: threadUnreads } = useQuery({
    enabled: !!channelId,
    queryKey: ['channelThreadUnreads', threadDepsKey, channelId],
    queryFn: () =>
      db.getThreadUnreadsByChannel({
        channelId: channelId ?? '',
        excludeRead: true,
      }),
  });
  return (
    (row?.count ?? 0) > 0 ||
    row?.notify === true ||
    (threadUnreads?.length ?? 0) > 0
  );
};

export const useLiveThreadUnread = (unread: db.ThreadUnreadState | null) => {
  const depsKey = useMemo(
    () => (unread ? keyFromQueryDeps(db.getThreadUnreadState) : null),
    [unread]
  );

  return useQuery({
    queryKey: [
      'liveUnreadCount',
      depsKey,
      'thread',
      unread ? unread.threadId : null,
      unread ? unread.channelId : null,
    ],
    queryFn: async () => {
      if (unread) {
        return db.getThreadUnreadState({
          parentId: unread.threadId ?? '',
          channelId: unread.channelId ?? undefined,
        });
      }
      return null;
    },
  });
};

/**
 * Reactively tracks the unread state for a thread, keyed by the parent post's
 * ID. Unlike `useLiveThreadUnread` (which requires a `ThreadUnreadState` seed
 * and goes dormant when the seed is null), this hook always tracks reactively
 * as long as `parentPostId` is non-null — even when the thread starts with no
 * unread row.
 */
export const useLiveThreadUnreadByParentId = (parentPostId: string | null) => {
  const depsKey = useMemo(
    () => (parentPostId ? keyFromQueryDeps(db.getThreadUnreadState) : null),
    [parentPostId]
  );

  return useQuery({
    queryKey: ['liveUnreadCount', depsKey, 'thread', parentPostId],
    queryFn: async () => {
      if (parentPostId) {
        return db.getThreadUnreadState({ parentId: parentPostId });
      }
      return null;
    },
  });
};

export const useLiveThreadUnreadsByChannel = (channelId: string | null) => {
  const depsKey = useKeyFromQueryDeps(db.getThreadUnreadsByChannel);

  return useQuery({
    enabled: !!channelId,
    queryKey: ['liveThreadUnreadsByChannel', depsKey, channelId],
    queryFn: async () => {
      if (!channelId) {
        return [];
      }
      return db.getThreadUnreadsByChannel({
        channelId,
        excludeRead: true,
      });
    },
  });
};

export const useChannelHasBotPost = ({
  channelId,
  authorId,
}: {
  channelId?: string | null;
  authorId?: string | null;
}) => {
  const depsKey = useKeyFromQueryDeps(db.getChannelHasBotPost);

  return useQuery({
    enabled: !!channelId && !!authorId,
    queryKey: ['channelHasBotPost', depsKey, channelId, authorId],
    queryFn: async () => {
      if (!channelId || !authorId) {
        return false;
      }
      return db.getChannelHasBotPost({ channelId, authorId });
    },
  });
};

export const useLiveChannelUnread = (unread: db.ChannelUnread | null) => {
  const depsKey = useMemo(
    () => (unread ? keyFromQueryDeps(db.getChannelUnread) : null),
    [unread]
  );

  return useQuery({
    queryKey: [
      'liveUnreadCount',
      depsKey,
      'channel',
      unread ? unread.channelId : null,
    ],
    queryFn: async () => {
      if (unread) {
        return db.getChannelUnread({ channelId: unread.channelId ?? '' });
      }
      return null;
    },
  });
};

export const useLiveGroupUnread = (unread: db.GroupUnread | null) => {
  const depsKey = useMemo(
    () => (unread ? keyFromQueryDeps(db.getGroupUnread) : null),
    [unread]
  );

  return useQuery({
    queryKey: [
      'liveUnreadCount',
      depsKey,
      'group',
      unread ? unread.groupId : null,
    ],
    queryFn: async () => {
      if (unread) {
        return db.getGroupUnread({ groupId: unread.groupId ?? '' });
      }
      return null;
    },
  });
};

export const useBaseUnread = () => {
  const depsKey = useKeyFromQueryDeps(db.getBaseUnread);
  return useQuery({
    queryKey: ['baseUnreads', depsKey],
    queryFn: async () => {
      return db.getBaseUnread();
    },
  });
};

export const useLiveUnread = (
  unread: db.ChannelUnread | db.ThreadUnreadState | db.GroupUnread | null
) => {
  const isGroup = useMemo(() => unread && 'groupId' in unread, [unread]);
  const isThread = useMemo(() => unread && 'threadId' in unread, [unread]);
  const threadUnread = useLiveThreadUnread(
    isThread ? (unread as db.ThreadUnreadState) : null
  );
  const channelUnread = useLiveChannelUnread(
    isThread ? null : (unread as db.ChannelUnread | null)
  );
  const groupUnread = useLiveGroupUnread(
    isGroup ? (unread as db.GroupUnread) : null
  );
  return isThread ? threadUnread : isGroup ? groupUnread : channelUnread;
};

export const useGroups = (options: db.GetGroupsOptions) => {
  return useQuery({
    queryKey: ['groups', useKeyFromQueryDeps(db.getGroups, options)],
    queryFn: () => db.getGroups(options).then((r) => r ?? null),
  });
};

export const useSharedGroups = ({ contactId }: { contactId?: string }) => {
  return useQuery({
    queryKey: [
      ['sharedGroups', contactId],
      useKeyFromQueryDeps(db.getSharedGroups, { contactId: contactId ?? '' }),
    ],
    queryFn: () => db.getSharedGroups({ contactId: contactId! }),
    enabled: !!contactId,
  });
};

const getGroupQueryOptions = (id?: string) => ({
  queryKey: [['group', id], keyFromQueryDeps(db.getGroup, id)],
  queryFn: ({ queryKey }: QueryFunctionContext) => {
    if (!id) {
      throw new Error('missing group id');
    }
    return db.getGroup({ id, queryKey });
  },
});

export const useGroup = ({ id }: { id?: string }) => {
  return useQuery({
    ...getGroupQueryOptions(id),
    enabled: !!id,
  });
};

export const fetchGroup = (id: string) =>
  db.queryClient.fetchQuery(getGroupQueryOptions(id));

export const useGroupUnread = ({ groupId }: { groupId: string }) => {
  return useQuery({
    queryKey: [
      ['groupUnread', { groupId: groupId }],
      useKeyFromQueryDeps(db.getGroupUnread, { groupId: groupId }),
    ],
    queryFn: async () => db.getGroupUnread({ groupId: groupId }),
    // An empty slot, such as a tab bar pin that isn't a group, asks for ''.
    enabled: !!groupId,
  });
};

/** How far back a workspace's Activity screen and chat lines look. */
export const WORKSPACE_ACTIVITY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Rounded to the hour so a query key holds still between renders. */
function workspaceActivitySince() {
  return (
    Math.floor((Date.now() - WORKSPACE_ACTIVITY_WINDOW_MS) / HOUR_MS) * HOUR_MS
  );
}

/** A workspace's activity rows over the last week, newest first. */
export const useWorkspaceActivity = (groupId?: string | null) => {
  const depsKey = useKeyFromQueryDeps(db.getWorkspaceActivitySummary);
  const currentUserId = api.getCurrentUserId();
  const since = workspaceActivitySince();
  const { data } = useQuery({
    enabled: !!groupId,
    queryKey: ['workspaceActivity', depsKey, groupId, since, currentUserId],
    queryFn: () =>
      loadWorkspaceActivity({ groupId: groupId ?? '', since, currentUserId }),
  });
  return data ?? noWorkspaceActivity;
};

const noWorkspaceActivity: logic.WorkspaceActivityRow[] = [];

/**
 * Activity rows for what a workspace's Buckets and Notes channels added:
 * files by folder, and a row per note. Kept apart from useWorkspaceActivity,
 * which the Activity screen lists; the main chat shows both.
 */
export const useWorkspaceItemActivity = (groupId?: string | null) => {
  const depsKey = useKeyFromQueryDeps(db.getWorkspaceActivityItems);
  const since = workspaceActivitySince();
  const { data } = useQuery({
    enabled: !!groupId,
    queryKey: ['workspaceItemActivity', depsKey, groupId, since],
    queryFn: async () => {
      const { files, notes, missingNotes } = await db.getWorkspaceActivityItems(
        {
          groupId: groupId ?? '',
          since,
        }
      );
      const noteChanges = await getWorkspaceNoteChanges({
        notes,
        missingNotes,
      });
      return logic.groupWorkspaceActivity([
        ...files.map(logic.bucketFileActivityItem),
        ...noteChanges.map(logic.notesNoteActivityItem),
      ]);
    },
  });
  return data ?? noWorkspaceActivity;
};

/**
 * Posts by id, without deleted or hidden ones, in the order asked for. Each
 * refreshes only when it changes, through the per-post invalidation that
 * ['post', id] keys get, so a message elsewhere doesn't reload them all.
 */
export const usePostsByIds = (postIds: string[]) =>
  useQueries({
    queries: postIds.map((id) => ({
      queryKey: ['post', id, 'byId'],
      staleTime: Infinity,
      gcTime: PER_POST_GC_TIME_MS,
      queryFn: async () =>
        (await db.getPostsByIds({ postIds: [id] }))[0] ?? null,
    })),
    combine: combinePostsByIds,
  });

type PostById = Awaited<ReturnType<typeof db.getPostsByIds>>[number];

/** Declared once, so useQueries can keep its result between renders. */
function combinePostsByIds(results: UseQueryResult<PostById | null>[]) {
  return {
    data: results.every((result) => result.isSuccess)
      ? results.flatMap((result) => (result.data ? [result.data] : []))
      : undefined,
  };
}

/** A workspace's channel and thread unread rows. */
export const useWorkspaceUnreads = (groupId?: string | null) => {
  const depsKey = useKeyFromQueryDeps(db.getWorkspaceUnreads);
  const { data } = useQuery({
    enabled: !!groupId,
    queryKey: ['workspaceUnreads', depsKey, groupId],
    queryFn: () => db.getWorkspaceUnreads({ groupId: groupId ?? '' }),
  });
  return data ?? null;
};

export const useSuggestionGroupIds = () => {
  const deps = useKeyFromQueryDeps(db.getSuggestionGroupIds);
  return useQuery({
    queryKey: ['suggestionGroupIds', deps],
    queryFn: () => db.getSuggestionGroupIds(),
  });
};

export const useGroupByChannel = (channelId: string) => {
  return useQuery({
    queryKey: [
      ['group', channelId],
      useKeyFromQueryDeps(db.getGroupByChannel, channelId),
    ],
    queryFn: () => db.getGroupByChannel(channelId).then((r) => r ?? null),
  });
};

export const useMemberRoles = (chatId: string, userId: string) => {
  const { data: chatMember } = useQuery({
    queryKey: [
      ['memberRoles', chatId, userId],
      useKeyFromQueryDeps(db.getChatMember),
    ],
    queryFn: () => db.getChatMember({ chatId, contactId: userId }),
  });

  const memberRoles = useMemo(
    () => chatMember?.roles.map((role) => role.roleId) ?? [],
    [chatMember]
  );

  return memberRoles;
};

export const useJoinedGroupSeats = (
  contactIds: string[],
  { enabled = true }: { enabled?: boolean } = {}
) => {
  const deps = useKeyFromQueryDeps(db.getJoinedGroupSeats);
  return useQuery({
    queryKey: ['joinedGroupSeats', deps, contactIds],
    queryFn: () => db.getJoinedGroupSeats({ contactIds }),
    enabled,
  });
};

export const useMemberGroupRoles = (
  contactId: string,
  { enabled = true }: { enabled?: boolean } = {}
) => {
  const deps = useKeyFromQueryDeps(db.getMemberGroupRoles);
  return useQuery({
    queryKey: ['memberGroupRoles', deps, contactId],
    queryFn: () => db.getMemberGroupRoles({ contactId }),
    enabled,
  });
};

export const useChannelWriterRoles = ({
  enabled = true,
}: { enabled?: boolean } = {}) => {
  const deps = useKeyFromQueryDeps(db.getChannelWriterRoles);
  return useQuery({
    queryKey: ['channelWriterRoles', deps],
    queryFn: () => db.getChannelWriterRoles(),
    enabled,
  });
};

export const useChannelReaderRoles = ({
  enabled = true,
}: { enabled?: boolean } = {}) => {
  const deps = useKeyFromQueryDeps(db.getChannelReaderRoles);
  return useQuery({
    queryKey: ['channelReaderRoles', deps],
    queryFn: () => db.getChannelReaderRoles(),
    enabled,
  });
};

export const useGroupPreview = (groupId: string) => {
  const deps = useKeyFromQueryDeps(db.getGroup, groupId);
  const { data: group } = useGroup({ id: groupId });

  const { data: groupPreview, ...rest } = useQuery({
    queryKey: [['groupPreview', groupId], deps],
    refetchOnReconnect: false,
    refetchOnMount: false,
    enabled: !!groupId && !group,
    queryFn: async () => await api.getGroupPreview(groupId),
    placeholderData: group ?? undefined,
  });

  useEffect(() => {
    const unknownGroup = groupId && !group && groupPreview;
    const fields = [
      'title',
      'description',
      'privacy',
      'iconImage',
      'coverImage',
      'iconImageColor',
      'coverImageColor',
    ] as const;
    const groupDiff =
      group && groupPreview && !isMatch(group, pick(groupPreview, fields));
    if (unknownGroup || groupDiff) {
      db.insertUnjoinedGroups([groupPreview]);
    }
  }, [groupId, group, groupPreview]);

  return {
    data: group ?? groupPreview ?? undefined,
    ...rest,
  };
};

export const useSystemContacts = () => {
  const deps = useKeyFromQueryDeps(db.getSystemContacts);
  return useQuery({
    queryKey: ['systemContacts', deps],
    queryFn: () => db.getSystemContacts(),
  });
};

export const useSystemContactShortlist = () => {
  const deps = useKeyFromQueryDeps(db.getUninvitedSystemContactsShortlist);
  return useQuery({
    queryKey: ['systemContactsShortlist', deps],
    queryFn: () => db.getUninvitedSystemContactsShortlist(),
  });
};

export const useUserContacts = () => {
  const deps = useKeyFromQueryDeps(db.getUserContacts);
  return useQuery({
    queryKey: ['userContacts', deps],
    queryFn: () => db.getUserContacts(),
  });
};

export const useSuggestedContacts = () => {
  const deps = useKeyFromQueryDeps(db.getSuggestedContacts);
  return useQuery({
    queryKey: ['suggestedContacts', deps],
    queryFn: () => db.getSuggestedContacts(),
  });
};

export const useChannelPreview = ({ id }: { id: string }) => {
  const deps = useKeyFromQueryDeps(db.getChannelWithRelations, id);
  return useQuery({
    queryKey: [['channelPreview', id], deps],
    refetchOnReconnect: false,
    refetchOnMount: false,
    queryFn: async () => {
      const [channel] = await syncChannelPreivews([id]);
      return channel;
    },
  });
};

export const usePostReference = ({
  channelId,
  postId,
  replyId,
  enabled = true,
}: {
  channelId: string;
  postId: string;
  replyId?: string;
  enabled?: boolean;
}) => {
  const isGroupChannel = api.isGroupChannelId(channelId);
  // Share the role check across all the cards from this channel. Per-post
  // invalidation alone cannot see a change in the viewer's membership.
  const access = useQuery({
    queryKey: [
      ['channelReferenceAccess', channelId],
      useKeyFromQueryDeps(db.getChannelReferenceAccess),
    ],
    gcTime: 0,
    enabled: enabled && !!postId && isGroupChannel,
    queryFn: () => db.getChannelReferenceAccess(channelId),
  });
  const readable = isGroupChannel ? access.data : true;
  const id = referenceLookupId({ postId, replyId });
  const postQuery = useQuery({
    // Share the ['post', id] prefix with usePostWithRelations /
    // usePostWithThreadUnreads so changeListener's per-post invalidations
    // (keyed on ['post', id]) partial-match references via React Query's
    // prefix semantics. The 'reference' suffix keeps this a distinct cache
    // entry from the plain per-post hooks, since the queryFn has a
    // syncPostReference fallback that the others don't.
    queryKey: [
      'post',
      id,
      'reference',
      channelId,
      readable === null ? 'external' : !!readable,
    ],
    gcTime: PER_POST_GC_TIME_MS,
    enabled: enabled && !!postId && (readable === true || readable === null),
    queryFn: async () => {
      if (readable === null) {
        // Resolve external previews without reviving a cached private post.
        return api.getPostReference({ postId, channelId, replyId });
      }
      let post = await db.getPostWithRelations({ id });
      if (!post) {
        await syncPostReference({ postId, channelId, replyId });
        post = await db.getPostWithRelations({ id });
      }
      return post?.channelId === channelId ? post : null;
    },
  });
  return postQuery;
};

export const useNoteReference = ({
  channelId,
  noteId,
  enabled = true,
}: {
  channelId: string;
  noteId: string;
  enabled?: boolean;
}) => {
  return useQuery({
    queryKey: ['noteReference', channelId, noteId],
    enabled: enabled && !!noteId,
    // null = denied or missing, which can flip once the user joins the
    // notebook or gains group access — let remounts refetch after 30s
    staleTime: 30_000,
    queryFn: () => api.getNoteReference({ channelId, noteId }),
  });
};

export const useGroupsHostedBy = (userId: string, disabled?: boolean) => {
  return useQuery({
    queryKey: ['groupsHostedBy', userId],
    queryFn: async () => {
      // query backend for all groups the ship hosts
      const groups = await api.findGroupsHostedBy(userId);
      // insert any we didn't already have
      await db.insertGroupPreviews({ groups });

      const groupIds = groups.map((g) => g.id);
      const groupPreviews = await db.getGroupPreviews(groupIds);
      return groupPreviews;
    },
    // this query's data rarely changes and is never invalidated elsewhere,
    // so we set stale time manually
    staleTime: 1000 * 60 * 30,
    enabled: !disabled,
  });
};

export const useChannelSearchResults = (
  channelId: string,
  postIds: string[]
) => {
  const deps = useKeyFromQueryDeps(db.getChannelSearchResults, {
    channelId,
    postIds,
  });
  return useQuery({
    queryKey: [['channelSearchResults', channelId, postIds], deps],
    queryFn: () => db.getChannelSearchResults({ channelId, postIds }),
  });
};

/**
 * Whether this ship runs %buckets, for gating the views that talk to it.
 *
 * A group's channel list comes from its host, so a 12.3-hosted group lists
 * its Buckets to members whose own ship is still on 12.2.x. Everything a
 * Bucket view does goes through the local %buckets agent, which those ships
 * do not have.
 *
 * The client capability wins once sync start has resolved it from the
 * version it fetched, and it stands even when persisting that version failed.
 * Before then it is null, and the stored app info is the only answer: gating
 * on the capability alone would tell a 12.3 ship it needs an update.
 * Undefined while the capability is unresolved and the stored value has not
 * been read, so a gate can wait instead of flashing the unsupported state.
 */
export const useDeskSupportsBuckets = (): boolean | undefined => {
  const clientSupports = useSyncExternalStore(
    api.onDeskSupportsBucketsChange,
    api.getDeskSupportsBucketsState
  );
  const { value: appInfo, isLoading } = db.appInfo.useStorageItem();
  if (clientSupports !== null) {
    return clientSupports;
  }
  if (isLoading) {
    return undefined;
  }
  return logic.deskVersionSupportsBuckets(appInfo?.groupsVersion);
};

/**
 * Whether this ship's %steward serves scheduled tasks the way the app uses
 * them, for showing the ways into the task screens. Resolved the same way as
 * useDeskSupportsBuckets: the client capability once sync start has set it,
 * the stored app info before then, and undefined while neither is known.
 */
export const useDeskSupportsAutomations = (): boolean | undefined => {
  const clientSupports = useSyncExternalStore(
    api.onDeskSupportsAutomationsChange,
    api.getDeskSupportsAutomationsState
  );
  const { value: appInfo, isLoading } = db.appInfo.useStorageItem();
  if (clientSupports !== null) {
    return clientSupports;
  }
  if (isLoading) {
    return undefined;
  }
  return logic.deskVersionSupportsAutomations(appInfo?.groupsVersion);
};

/**
 * Whether this ship's %steward pages a scheduled task's runs and relays test
 * runs, resolved the same way as useDeskSupportsAutomations.
 */
export const useDeskSupportsTaskRuns = (): boolean | undefined => {
  const clientSupports = useSyncExternalStore(
    api.onDeskSupportsTaskRunsChange,
    api.getDeskSupportsTaskRunsState
  );
  const { value: appInfo, isLoading } = db.appInfo.useStorageItem();
  if (clientSupports !== null) {
    return clientSupports;
  }
  if (isLoading) {
    return undefined;
  }
  return logic.deskVersionSupportsTaskRuns(appInfo?.groupsVersion);
};

/**
 * Whether the user's own ship serves %steward's trusted bots, which editing
 * workspace instructions needs. Resolved as useDeskSupportsBuckets is: the
 * client capability once sync start sets it, else the stored app info, and
 * undefined until either is known.
 */
export const useDeskSupportsStewardBots = (): boolean | undefined => {
  const clientSupports = useSyncExternalStore(
    api.onDeskSupportsStewardBotsChange,
    api.getDeskSupportsStewardBotsState
  );
  const { value: appInfo, isLoading } = db.appInfo.useStorageItem();
  if (clientSupports !== null) {
    return clientSupports;
  }
  if (isLoading) {
    return undefined;
  }
  return logic.deskVersionSupportsStewardBots(appInfo?.groupsVersion);
};

/**
 * Whether the user's own ship serves the slash command lists of its trusted
 * bots, as the client capability has it: set at sync start from the fetched
 * desk version, or from the stored one when that fetch fails, and null until
 * then. Unlike its siblings it does not read the stored app info itself, so
 * nothing goes to the commands module before sync start has set the flag.
 */
export const useDeskSupportsBotCommands = (): boolean | null =>
  useSyncExternalStore(
    api.onDeskSupportsBotCommandsChange,
    api.getDeskSupportsBotCommandsState
  );

/**
 * Whether the user's own desk mirrors its trusted bots' models and relays a
 * change to one, as the client capability has it: null until sync start has
 * set it. Like useDeskSupportsBotCommands it does not read the stored app
 * info, so nothing goes to the models module before sync start.
 */
export const useDeskSupportsBotModels = (): boolean | null =>
  useSyncExternalStore(
    api.onDeskSupportsBotModelsChange,
    api.getDeskSupportsBotModelsState
  );

/**
 * Whether the user's own desk reads a trusted bot's live command argument
 * values from the bot, as the client capability has it: null until sync
 * start has set it. Like useDeskSupportsBotCommands it does not read the
 * stored app info, so no read is sent before sync start.
 */
export const useDeskSupportsCommandCompletions = (): boolean | null =>
  useSyncExternalStore(
    api.onDeskSupportsCommandCompletionsChange,
    api.getDeskSupportsCommandCompletionsState
  );

/**
 * One Bucket's manifest, as reduced from the %buckets subscription.
 *
 * Invalidated by the tables the reducer writes, so an update arriving on that
 * subscription refreshes every pane looking at the Bucket -- rather than each
 * pane holding a copy it reduced itself.
 */
export const useBucket = (options: { channelId?: string }) => {
  const { channelId } = options;
  return useQuery({
    enabled: !!channelId,
    queryKey: ['bucket', useKeyFromQueryDeps(db.getBucket), channelId],
    queryFn: () => {
      if (!channelId) {
        throw new Error('missing channel id');
      }
      return db.getBucket({ channelId });
    },
  });
};

/**
 * One Bucket's file and folder counts, or null until its manifest has
 * arrived.
 *
 * Every caller shares one query over all Buckets, so a channel list reads
 * once per change rather than once per row; `select` narrows it so a caller
 * rerenders only when its own Bucket's counts move. Nothing needs warming:
 * the app-wide %buckets subscription keeps every held manifest current.
 */
export const useBucketCounts = (options: { channelId?: string | null }) => {
  const { channelId } = options;
  const deps = useKeyFromQueryDeps(db.getBucketCountsByChannel);
  const select = useCallback(
    (counts: Record<string, db.BucketCounts>) =>
      (channelId ? counts[channelId] : null) ?? null,
    [channelId]
  );
  return useQuery({
    enabled: !!channelId,
    queryKey: ['bucketCountsByChannel', deps],
    queryFn: () => db.getBucketCountsByChannel(),
    select,
  });
};

/** One Bucket's in-flight uploads. */
export const useBucketUploads = (options: { channelId?: string }) => {
  const { channelId } = options;
  return useQuery({
    enabled: !!channelId,
    queryKey: [
      'bucketUploads',
      useKeyFromQueryDeps(db.getBucketUploads),
      channelId,
    ],
    queryFn: () => {
      if (!channelId) {
        throw new Error('missing channel id');
      }
      return db.getBucketUploads({ channelId });
    },
  });
};

const getChannelQueryOptions = (id?: string) => ({
  queryKey: [
    'channelWithRelations',
    keyFromQueryDeps(db.getChannelWithRelations),
    id,
  ],
  queryFn: () => {
    if (!id) {
      throw new Error('missing channel id');
    }
    return db.getChannelWithRelations({ id });
  },
});

export const useChannel = ({ id }: { id?: string }) => {
  const options = useMemo(() => getChannelQueryOptions(id), [id]);
  return useQuery({ ...options, enabled: !!id });
};

// Start the same local read as the destination, once the tap has chosen a channel.
export const prefetchChannel = (id: string) =>
  db.queryClient.prefetchQuery(getChannelQueryOptions(id));

/** Reads a channel into the cache useChannel reads from. */
export const fetchChannel = (id: string) =>
  db.queryClient.fetchQuery(getChannelQueryOptions(id));

// Transient per-post queries can accumulate in the cache after threads/action
// menus close. The default 5m gcTime keeps them sitting in the invalidation
// scan set. Shorten so unused entries age out quickly.
const PER_POST_GC_TIME_MS = 30_000;

// Per-post queries invalidate via changeListener's per-post events instead of
// the table-level invalidation path. The queryKey must be a flat
// ['post', id] prefix so the batched predicate can match the post id.
export const usePostWithThreadUnreads = (options: { id: string }) => {
  return useQuery({
    queryKey: ['post', options.id],
    staleTime: Infinity,
    gcTime: PER_POST_GC_TIME_MS,
    queryFn: () => db.getPostWithRelations(options),
  });
};

export const usePostWithRelations = (
  options: { id: string } | null,
  initialData?: db.Post
) => {
  return useQuery({
    enabled: options != null,
    queryKey: ['post', options?.id],
    staleTime: Infinity,
    gcTime: PER_POST_GC_TIME_MS,
    ...(initialData ? { initialData } : {}),
    queryFn: () => (options == null ? null : db.getPostWithRelations(options)),
  });
};

export const usePostBySentAt = (
  options: { channelId: string; authorId: string; sentAt: number } | null
) => {
  const deps = useKeyFromQueryDeps(db.getPostBySentAt);
  return useQuery({
    enabled: options != null,
    queryKey: [
      'postBySentAt',
      options?.channelId,
      options?.authorId,
      options?.sentAt,
      deps,
    ],
    gcTime: PER_POST_GC_TIME_MS,
    queryFn: () => (options == null ? null : db.getPostBySentAt(options)),
  });
};

export const useAttestations = () => {
  const deps = useKeyFromQueryDeps(db.getAttestations);
  return useQuery({
    queryKey: ['attestations', deps],
    queryFn: () => db.getAttestations(),
  });
};

export const useCurrentUserAttestations = () => {
  const currentUserId = api.getCurrentUserId();
  const deps = useKeyFromQueryDeps(db.getUserAttestations);
  return useQuery({
    queryKey: ['attestations', deps],
    queryFn: () => db.getUserAttestations({ userId: currentUserId }),
  });
};

export const useCurrentUserPhoneAttestation = () => {
  const { data: attests } = useCurrentUserAttestations();
  const phoneAttest = useMemo(() => {
    return attests?.find((a) => a.type === 'phone' && a.status === 'verified');
  }, [attests]);

  return phoneAttest ?? null;
};

export const usePersonalGroup = ({ enabled = true } = {}) => {
  const deps = useKeyFromQueryDeps(db.getPersonalGroup);
  return useQuery({
    queryKey: ['personalGroup', deps],
    enabled,
    queryFn: async () => {
      const currentUserId = api.getCurrentUserId();
      const group = await db.getPersonalGroup();
      return logic.personalGroupIsValid({ group, currentUserId })
        ? group
        : null;
    },
  });
};

export const useWayfindingCompletion = () =>
  useSettingsQuery((settings) => ({
    completedSplash: settings?.completedWayfindingSplash,
    completedPersonalGroupTutorial: settings?.completedWayfindingTutorial,
  }));

export const useShowChatInputWayfinding = (channelId: string) => {
  const wayfindingProgress = db.wayfindingProgress.useValue();
  const isCorrectChan = useMemo(() => {
    return logic.isPersonalChatChannel(channelId);
  }, [channelId]);

  return isCorrectChan && !wayfindingProgress.tappedChatInput;
};

export const useShowBotMentionWayfinding = (channelId: string) => {
  const wayfindingProgress = db.wayfindingProgress.useValue();
  // The user's own bot only: another user's Tlonbot is a bot-shaped DM too,
  // and the coach mark speaks of "your Tlonbot".
  const { botId } = useOwnBot(api.getCurrentUserId());
  const isCorrectChan = botId !== null && channelId === botId;

  return isCorrectChan && !wayfindingProgress.tappedHomeGroupHint;
};

export const useShowHomeAddTooltip = () => {
  const wayfindingProgress = db.wayfindingProgress.useValue();
  return wayfindingProgress.tappedHomeAdd === false;
};

export const useShowCollectionAddTooltip = (channelId: string) => {
  const wayfindingProgress = db.wayfindingProgress.useValue();
  const isCorrectChan = useMemo(() => {
    return logic.isPersonalCollectionChannel(channelId);
  }, [channelId]);
  return isCorrectChan && !wayfindingProgress.tappedAddCollection;
};

export const useShowNotebookAddTooltip = (channelId: string) => {
  const wayfindingProgress = db.wayfindingProgress.useValue();
  const isCorrectChan = useMemo(() => {
    return logic.isPersonalNotebookChannel(channelId);
  }, [channelId]);
  return isCorrectChan && !wayfindingProgress.tappedAddNote;
};

export const useThemeSettings = ({
  enabled = true,
}: { enabled?: boolean } = {}) =>
  useSettingsQuery((settings) => settings?.theme || null, enabled);

export const useTelemetryEnabled = () =>
  useSettingsQuery((settings) => settings?.enableTelemetry ?? false);

// Legacy setting retained for older clients. Current clients make Context Lens
// available by default and do not use this value as an availability gate.
export const useContextLensEnabled = () =>
  useSettingsQuery((settings) => settings?.contextLensEnabled ?? false);

/** Groups and channels pinned to the phone's tab bar, in order. */
export const useTabBarPins = () =>
  useSettingsQuery((settings) =>
    Array.isArray(settings?.tabBarPins) ? settings.tabBarPins : []
  );

export const useBotCommandCompletionsDisabled = () =>
  useSettingsQuery(
    (settings) => settings?.disableBotCommandCompletions ?? false
  );

export const useShowDeleteMarkers = () =>
  useSettingsQuery((settings) => settings?.showDeleteMarkers ?? false);

export const useTelemetrySettings = () =>
  useSettingsQuery((settings) => ({
    enableTelemetry: settings?.enableTelemetry,
    logActivity: settings?.logActivity,
  }));

export const useBotReplyFeedback = (messageId: string) => {
  return useQuery({
    queryKey: getBotReplyFeedbackQueryKey(messageId),
    queryFn: () => db.getBotReplyFeedback(messageId),
    enabled: Boolean(messageId),
  });
};

const emptyPendingPosts: db.Post[] = [];

export const usePendingPostsInChannel = (channelId: string) => {
  const deps = useKeyFromQueryDeps(db.getPendingPosts);
  const { data } = useQuery({
    queryKey: [['pendingPosts', channelId], deps],
    queryFn: () => db.getPendingPosts(channelId),
    enabled: Boolean(channelId),
  });

  const pendingPosts = logic.useOptimizedQueryResults(data);
  return pendingPosts ?? emptyPendingPosts;
};

/**
 * The user's own bot, as `botId`. The ship's %steward trust names it on every
 * platform, without a Hosting session and whoever runs it. Hosting's flag also
 * counts: Hosting sign-in and onboarding write it before the steward bots
 * first sync, and it is the only signal on desks without steward bots.
 *
 * `hasHostedBot` is whether that bot is the one Hosting runs, the only one
 * Hosting's own settings (model, subscription, usage) can manage.
 * `isLoading` is true while either stored value is still being read.
 */
/**
 * Resolves the user's bot when called, not during render, so hooks mounted
 * before sign-in can hold it: the api's user getters throw without a ship.
 */
export function useOwnBotResolver() {
  const { value: trustedBots } = db.stewardBots.useStorageItem();
  const { value: hostingBotEnabled } = db.hostingBotEnabled.useStorageItem();
  return useCallback(
    (currentUserId: string): string | null => {
      const hostedBotId = api.getBotUserIdForUser(currentUserId);
      return (
        logic.ownBotFromTrusted(trustedBots, currentUserId) ??
        (hostingBotEnabled && hostedBotId && api.getCurrentUserIsHosted()
          ? hostedBotId
          : null)
      );
    },
    [hostingBotEnabled, trustedBots]
  );
}

export function useOwnBot(currentUserId: string) {
  const isHostedUser = api.getCurrentUserIsHosted();
  const { isLoading: botsLoading } = db.stewardBots.useStorageItem();
  const { isLoading: hostingLoading } = db.hostingBotEnabled.useStorageItem();
  const resolveOwnBot = useOwnBotResolver();
  const hostedBotId = api.getBotUserIdForUser(currentUserId);
  const botId = useMemo(
    () => resolveOwnBot(currentUserId),
    [currentUserId, resolveOwnBot]
  );
  return {
    botId,
    hasBot: botId !== null,
    hasHostedBot: botId !== null && botId === hostedBotId,
    isLoading: botsLoading || (isHostedUser && hostingLoading),
  };
}
