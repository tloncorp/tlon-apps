import {
  ACTIVITY_SOURCE_PAGESIZE,
  type BucketsEntry,
  ChannelInit,
  formatNotesFlag,
  getCurrentUserId,
  getTextContent,
  isGroupChannelId,
  parseNotesChannelId,
} from '@tloncorp/api';
import { parseGroupId } from '@tloncorp/api';
import {
  type PostBlobDataEntryA2UISelection,
  type PostBlobDataEntryAgentProviderConfig,
  type PostBlobDataEntryAgentProvision,
  parsePostBlob,
} from '@tloncorp/api';
import {
  SourceActivityEvents,
  interleaveActivityEvents,
  toSourceActivityEvents,
} from '@tloncorp/api/client/activity';
import { desig, preSig } from '@tloncorp/api/lib/urbit';
import { Rank } from '@tloncorp/api/urbit';
import {
  AnyColumn,
  Column,
  SQLChunk,
  SQLWrapper,
  Subquery,
  Table,
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  lte,
  max,
  min,
  ne,
  not,
  notExists,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { type AnySQLiteColumn, alias } from 'drizzle-orm/sqlite-core';
import { RemotePreparedQuery } from 'drizzle-orm/sqlite-proxy/session';
import { isEqual } from 'lodash';

import { trackEvent } from '../analytics';
import { createDevLogger } from '../debug';
import {
  type WorkspaceActivityPost,
  noteChangeFromEvent,
} from '../logic/workspaceActivity';
import * as domain from '../domain';
import { appendContactIdToReplies, noteTimestampMs } from '../logic';
import { perfTime } from '../perfLog';
import { omit } from '../utils/omit';
import {
  canReadCachedChannel,
  canReadGroupChannel,
  hasNoChannelReaders,
} from './channelAccess';
import { processBatchOperation } from './dbUtils';
import { createDmChannelsForNewContacts } from './modelBuilders';
import {
  QueryCtx,
  createReadQuery,
  createWriteQuery,
  withTransactionCtx,
} from './query';
import {
  activityEventContactGroups as $activityEventContactGroups,
  activityEvents as $activityEvents,
  attestations as $attestations,
  baseUnreads as $baseUnreads,
  botReplyFeedback as $botReplyFeedback,
  channelReaders as $channelReaders,
  channelUnreads as $channelUnreads,
  bucketEntries as $bucketEntries,
  bucketUploads as $bucketUploads,
  buckets as $buckets,
  channelWriters as $channelWriters,
  channels as $channels,
  chatMemberGroupRoles as $chatMemberGroupRoles,
  chatMembers as $chatMembers,
  contactAttestations as $contactAttestations,
  contactGroups as $contactGroups,
  contacts as $contacts,
  contextLensRuns as $contextLensRuns,
  groupFlaggedPosts as $groupFlaggedPosts,
  groupJoinRequests as $groupJoinRequests,
  groupMemberBans as $groupMemberBans,
  groupMemberInvites as $groupMemberInvites,
  groupNavSectionChannels as $groupNavSectionChannels,
  groupNavSections as $groupNavSections,
  groupRankBans as $groupRankBans,
  groupRoles as $groupRoles,
  groupUnreads as $groupUnreads,
  groups as $groups,
  notesActivityEventTombstones as $notesActivityEventTombstones,
  notesFolders as $notesFolders,
  notesMembers as $notesMembers,
  notesNotebooks as $notesNotebooks,
  notesNotes as $notesNotes,
  pins as $pins,
  postReactions as $postReactions,
  posts as $posts,
  settings as $settings,
  systemContactSentInvites as $systemContactSentInvites,
  systemContacts as $systemContacts,
  threadUnreads as $threadUnreads,
  volumeSettings as $volumeSettings,
  BASE_UNREADS_SINGLETON_KEY,
  SETTINGS_SINGLETON_KEY,
} from './schema';
import {
  ActivityBucket,
  ActivityEvent,
  Attestation,
  BaseUnread,
  BotReplyFeedback,
  ChangesResult,
  Channel,
  ChannelUnread,
  Chat,
  ChatMember,
  ClientMeta,
  Contact,
  ContactAttestation,
  ContextLensRun,
  Group,
  GroupJoinRequest,
  GroupNavSection,
  GroupNotesActivity,
  GroupUnread,
  NotesFolder,
  NotesMember,
  NotesNote,
  NotesNotebook,
  PendingMemberDismissals,
  Pin,
  PinType,
  Post,
  Reaction,
  ReplyMeta,
  Settings,
  SystemContact,
  SystemContactSentInvite,
  TableName,
  ThreadUnreadState,
  VolumeSettings,
} from './types';
import { ObservableField, notifyWriteObservers } from './writeObservers';

const logger = createDevLogger('queries', false);

const GROUP_META_COLUMNS = [
  'title',
  'description',
  'iconImage',
  'iconImageColor',
  'coverImage',
  'coverImageColor',
  'memberCount',
] as const;

export interface GetGroupsOptions {
  includeUnjoined?: boolean;
  includeUnreads?: boolean;
  includeLastPost?: boolean;
}

export const insertPendingMemberDismissals = createWriteQuery(
  'insertPendingMemberDismissals',
  async (params: { dismissals: PendingMemberDismissals }, ctx: QueryCtx) => {
    if (params.dismissals.length === 0) {
      return;
    }

    return batchAction(params.dismissals, async (subset) => {
      if (subset.length === 0) return;

      const sqlChunks: SQLChunk[] = [];
      const groupIds = subset.map((d) => d.groupId);

      sqlChunks.push(sql`(CASE`);
      subset.forEach((dismissal) => {
        sqlChunks.push(
          sql` WHEN ${$groups.id} = ${dismissal.groupId} THEN ${dismissal.dismissedAt}`
        );
      });
      sqlChunks.push(sql` END)`);

      const statement = sql.join(sqlChunks, sql.raw(' '));

      await ctx.db
        .update($groups)
        .set({ pendingMembersDismissedAt: statement })
        .where(inArray($groups.id, groupIds));
    });
  },
  ({ dismissals }) => (dismissals.length ? ['groups'] : [])
);

export const insertSettings = createWriteQuery(
  'insertSettings',
  async (settings: Partial<Settings>, ctx: QueryCtx) => {
    // Drizzle drops undefined entries when building the update set and throws
    // `No values to set` on the empty remainder. Optimistic rollbacks pass the
    // previous value back in, which is undefined whenever the setting had never
    // been written, so there is nothing to write here either.
    if (Object.values(settings).every((value) => value === undefined)) {
      return;
    }
    return ctx.db
      .insert($settings)
      .values({ ...settings, id: SETTINGS_SINGLETON_KEY })
      .onConflictDoUpdate({
        target: $settings.id,
        set: settings,
      });
  },
  ['settings']
);

export const getSettings = createReadQuery(
  'getSettings',
  async (ctx: QueryCtx) => {
    return ctx.db.query.settings.findFirst({
      where(fields) {
        return eq(fields.id, SETTINGS_SINGLETON_KEY);
      },
    });
  },
  ['settings']
);

export const getBotReplyFeedback = createReadQuery(
  'getBotReplyFeedback',
  async (messageId: string, ctx: QueryCtx) => {
    return (
      (await ctx.db.query.botReplyFeedback.findFirst({
        where: eq($botReplyFeedback.messageId, messageId),
      })) ?? null
    );
  },
  ['botReplyFeedback']
);

export const upsertBotReplyFeedback = createWriteQuery(
  'upsertBotReplyFeedback',
  async (entry: BotReplyFeedback, ctx: QueryCtx) => {
    return ctx.db.insert($botReplyFeedback).values(entry).onConflictDoUpdate({
      target: $botReplyFeedback.messageId,
      set: entry,
    });
  },
  ['botReplyFeedback']
);

export const deleteBotReplyFeedback = createWriteQuery(
  'deleteBotReplyFeedback',
  async (messageId: string, ctx: QueryCtx) => {
    return ctx.db
      .delete($botReplyFeedback)
      .where(eq($botReplyFeedback.messageId, messageId));
  },
  ['botReplyFeedback']
);

export const replaceBotReplyFeedback = createWriteQuery(
  'replaceBotReplyFeedback',
  async (entries: BotReplyFeedback[], ctx: QueryCtx) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      await txCtx.db.delete($botReplyFeedback);
      if (entries.length > 0) {
        await txCtx.db.insert($botReplyFeedback).values(entries);
      }
    });
  },
  ['botReplyFeedback']
);

export const getBotReplyConversationExcerptPosts = createReadQuery(
  'getBotReplyConversationExcerptPosts',
  async (
    {
      channelId,
      parentId,
      sentAt,
      limit,
    }: {
      channelId: string;
      parentId: string | null;
      sentAt: number;
      limit: number;
    },
    ctx: QueryCtx
  ) => {
    const conversationCondition = parentId
      ? or(eq($posts.id, parentId), eq($posts.parentId, parentId))
      : isNull($posts.parentId);
    const rows = await ctx.db.query.posts.findMany({
      where: and(
        eq($posts.channelId, channelId),
        lt($posts.sentAt, sentAt),
        conversationCondition
      ),
      orderBy: desc($posts.sentAt),
      limit,
    });
    return rows.reverse();
  },
  ['posts']
);

export const getGroupPreviews = createReadQuery(
  'getGroupPreviews',
  async (groupIds: string[], ctx: QueryCtx) => {
    if (groupIds.length === 0) return [];
    return ctx.db.query.groups.findMany({
      where: inArray($groups.id, groupIds),
    });
  },
  ['groups']
);

// Contact suggestions only run for accounts in one to three groups.
// A fourth membership rules the account out without reading the rest.
export const getSuggestionGroupIds = createReadQuery(
  'getSuggestionGroupIds',
  async (ctx: QueryCtx) => {
    const groups = await ctx.db
      .select({ id: $groups.id })
      .from($groups)
      .where(eq($groups.currentUserIsMember, true))
      .limit(4);
    return groups.length < 4 ? groups.map((group) => group.id) : [];
  },
  ['groups']
);

export const getGroupsWithMemberThreshold = createReadQuery(
  'getGroupsWithMemberThreshold',
  async (threshold: number, ctx: QueryCtx) => {
    // Large groups can have partial rosters. The stored count excludes
    // invites, so one extra local row can also put a group over the limit.
    const groups = await ctx.db.query.groups.findMany({
      columns: { id: true },
      where: and(
        eq($groups.currentUserIsMember, true),
        or(isNull($groups.memberCount), lte($groups.memberCount, threshold))
      ),
      with: {
        members: { columns: { contactId: true }, limit: threshold + 1 },
      },
    });
    return groups.filter((group) => group.members.length <= threshold);
  },
  ['groups', 'chatMembers']
);

// Only invite flows set status. An unset status counts as joined.
const joinedMember = or(
  isNull($chatMembers.status),
  ne($chatMembers.status, 'invited')
);

/**
 * The joined groups someone else is also a member of, by title. A big group's
 * stored roster is partial, so a group can be missing until its full roster
 * has been fetched.
 */
export const getSharedGroups = createReadQuery(
  'getSharedGroups',
  async ({ contactId }: { contactId: string }, ctx: QueryCtx) => {
    const rows = await ctx.db
      .select(getTableColumns($groups))
      .from($chatMembers)
      .innerJoin($groups, eq($groups.id, $chatMembers.chatId))
      .where(
        and(
          eq($chatMembers.membershipType, 'group'),
          eq($chatMembers.contactId, contactId),
          joinedMember,
          eq($groups.currentUserIsMember, true)
        )
      );
    return rows.sort((a, b) => (a.title ?? '').localeCompare(b.title ?? ''));
  },
  ['chatMembers', 'groups']
);

export const getGroups = createReadQuery(
  'getGroups',
  async (
    { includeUnjoined, includeLastPost, includeUnreads }: GetGroupsOptions,
    ctx: QueryCtx
  ): Promise<Group[]> => {
    const unreadCounts = ctx.db
      .select({
        groupId: $channels.groupId,
        count: count().as('count'),
      })
      .from($channels)
      .rightJoin($channelUnreads, eq($channels.id, $channelUnreads.channelId))
      .groupBy($channels.groupId)
      .having(gt($channelUnreads.count, 0))
      .as('unreadCounts');
    const query = ctx.db
      .select({
        ...getTableColumns($groups),
        ...(includeUnreads ? { unreadCount: unreadCounts.count } : undefined),
        ...(includeLastPost
          ? { lastPost: getTableColumns($posts) }
          : undefined),
      })
      .from($groups)
      .where(() =>
        includeUnjoined ? undefined : eq($groups.currentUserIsMember, true)
      );
    if (includeLastPost) {
      query.leftJoin($posts, eq($groups.lastPostId, $posts.id));
    }
    if (includeUnreads) {
      query.leftJoin(unreadCounts, eq($groups.id, unreadCounts.groupId));
    }
    return query;
  },
  ({ includeLastPost, includeUnreads }: GetGroupsOptions): TableName[] => [
    'groups',
    ...(includeLastPost ? (['posts'] as TableName[]) : []),
    ...(includeUnreads ? (['channelUnreads'] as TableName[]) : []),
  ]
);

const channelJoinTables: TableName[] = [
  'channels',
  'groups',
  'channelReaders',
  'chatMemberGroupRoles',
  'groupRoles',
];

export const getUnjoinedGroupChannels = createReadQuery(
  'getUnjoinedGroupChannels',
  async (groupId: string, ctx: QueryCtx) => {
    return ctx.db.query.channels.findMany({
      where: and(
        inArray(
          $channels.groupId,
          ctx.db
            .select({ id: $groups.id })
            .from($groups)
            .where(eq($groups.id, groupId))
        ),
        eq($channels.currentUserIsMember, false),
        canReadGroupChannel(ctx.db, getCurrentUserId())
      ),
      with: { readerRoles: true },
    });
  },
  channelJoinTables
);

// A missing channel may be a public preview or a workspace we left. Only
// the ship can resolve that case. Don't trust an orphaned post in SQLite.
export const getChannelReferenceAccess = createReadQuery(
  'getChannelReferenceAccess',
  async (channelId: string, ctx: QueryCtx) => {
    const user = getCurrentUserId();
    const [channel] = await ctx.db
      .select({
        member: $groups.currentUserIsMember,
        privacy: $groups.privacy,
        banned: $groupMemberBans.contactId,
        readable: sql<boolean>`${canReadCachedChannel(ctx.db, user)}`.mapWith(
          Boolean
        ),
        open: sql<boolean>`${hasNoChannelReaders(ctx.db)}`.mapWith(Boolean),
      })
      .from($channels)
      .innerJoin($groups, eq($groups.id, $channels.groupId))
      .leftJoin(
        $groupMemberBans,
        and(
          eq($groupMemberBans.groupId, $groups.id),
          eq($groupMemberBans.contactId, user)
        )
      )
      .where(eq($channels.id, channelId));
    if (!channel) return null;
    if (channel.banned) return false;
    // Removing a member can leave old roles cached. Nonmembers only have
    // access to unrestricted channels in public workspaces.
    return channel.member
      ? channel.readable
      : channel.privacy === 'public' && channel.open;
  },
  [...channelJoinTables, 'groupMemberBans']
);

export const getChannelJoinState = createReadQuery(
  'getChannelJoinState',
  async (channelId: string, ctx: QueryCtx) => {
    const [channel] = await ctx.db
      .select({
        groupId: $channels.groupId,
        currentUserIsMember: $channels.currentUserIsMember,
        canJoin: sql<boolean>`case
          when ${$groups.currentUserIsMember} and ${$channels.currentUserIsMember} = 0
          then ${canReadGroupChannel(ctx.db, getCurrentUserId())} else 0 end`
          .mapWith(Boolean)
          .as('canJoin'),
      })
      .from($channels)
      .leftJoin($groups, eq($groups.id, $channels.groupId))
      .where(eq($channels.id, channelId));
    return channel ?? null;
  },
  channelJoinTables
);

export const getAnalyticsDigest = createReadQuery(
  'getAnalyticsDigest',
  async (ctx: QueryCtx): Promise<domain.AnalyticsDigest> => {
    const numContacts = await ctx.db
      .select({ count: count() })
      .from($contacts)
      .where(eq($contacts.isContact, true));

    const numSystemContacts = await ctx.db
      .select({ count: count() })
      .from($systemContacts);

    const groups = await ctx.db.query.groups.findMany({
      where: eq($groups.currentUserIsMember, true),
      with: {
        channels: true,
      },
    });
    const numGroups = groups.length;
    const numGroupchats = groups.filter((g) => g.channels.length === 1).length;
    const numGroupsHosted = groups.filter((g) => g.currentUserIsHost).length;

    const channels = await ctx.db.query.channels.findMany({
      where: eq($channels.currentUserIsMember, true),
    });

    const numChannels = channels.length;
    const numDms = channels.filter((c) => c.type === 'dm').length;
    const numLegacyGroupDms = channels.filter(
      (c) => c.type === 'groupDm'
    ).length;
    const numGalleries = channels.filter((c) => c.type === 'gallery').length;
    const numNotebooks = channels.filter((c) => c.type === 'notebook').length;

    return {
      numContacts: numContacts[0]?.count ?? 0,
      numSystemContacts: numSystemContacts[0]?.count ?? 0,
      numGroups,
      numGroupchats,
      numGroupsHosted,
      numChannels,
      numDms,
      numLegacyGroupDms,
      numGalleries,
      numNotebooks,
    };
  },
  []
);

export const getNotesNotebook = createReadQuery(
  'getNotesNotebook',
  async ({ notebookFlag }: { notebookFlag: string }, ctx: QueryCtx) => {
    return ctx.db.query.notesNotebooks
      .findFirst({
        where: eq($notesNotebooks.id, notebookFlag),
      })
      .then(returnNullIfUndefined);
  },
  ['notesNotebooks']
);

export const getNotesNotebookWithRelations = createReadQuery(
  'getNotesNotebookWithRelations',
  async ({ notebookFlag }: { notebookFlag: string }, ctx: QueryCtx) => {
    return ctx.db.query.notesNotebooks
      .findFirst({
        where: eq($notesNotebooks.id, notebookFlag),
        with: {
          folders: true,
          notes: true,
          members: true,
        },
      })
      .then(returnNullIfUndefined);
  },
  ['notesNotebooks', 'notesFolders', 'notesNotes', 'notesMembers']
);

export const getNotesFolders = createReadQuery(
  'getNotesFolders',
  async ({ notebookFlag }: { notebookFlag: string }, ctx: QueryCtx) => {
    return ctx.db.query.notesFolders.findMany({
      where: eq($notesFolders.notebookFlag, notebookFlag),
      orderBy: [asc($notesFolders.name)],
    });
  },
  ['notesFolders']
);

export const getNotesNotes = createReadQuery(
  'getNotesNotes',
  async ({ notebookFlag }: { notebookFlag: string }, ctx: QueryCtx) => {
    return ctx.db.query.notesNotes.findMany({
      where: eq($notesNotes.notebookFlag, notebookFlag),
      orderBy: [desc($notesNotes.updatedAt), asc($notesNotes.title)],
    });
  },
  ['notesNotes']
);

export interface NotesNotebookCounts {
  noteCount: number;
  folderCount: number;
}

// Counts every notebook at once: the channel list needs a count per notes
// channel, and one grouped read beats a query per row. Folder counts skip
// each notebook's root folder — it's the notebook itself in the UI, not a
// folder anyone created. Every synced notebook gets an entry, zeroes
// included, so callers can tell an empty notebook from an unsynced one.
export const getNotesCountsByNotebook = createReadQuery(
  'getNotesCountsByNotebook',
  async (ctx: QueryCtx): Promise<Record<string, NotesNotebookCounts>> => {
    // One statement rather than three reads. `saveNotesNotebookSnapshot`
    // replaces each table wholesale inside a transaction, and plain reads
    // aren't gated against it — `enqueueTransaction` only serializes
    // transactions against each other — so separate reads can land between
    // that save's DELETE and its re-INSERT and report a combination that
    // never existed. Under the global `staleTime: Infinity` such a value then
    // sticks until the next invalidation. Driving both counts off
    // `notesNotebooks` also keeps an empty notebook reporting zeroes rather
    // than dropping out of the result entirely.
    const rows = await ctx.db
      .select({
        notebookFlag: $notesNotebooks.id,
        noteCount: sql<number>`${ctx.db
          .select({ value: count() })
          .from($notesNotes)
          .where(eq($notesNotes.notebookFlag, $notesNotebooks.id))}`,
        folderCount: sql<number>`${ctx.db
          .select({ value: count() })
          .from($notesFolders)
          .where(
            and(
              eq($notesFolders.notebookFlag, $notesNotebooks.id),
              isNotNull($notesFolders.parentFolderId)
            )
          )}`,
      })
      .from($notesNotebooks);

    const counts: Record<string, NotesNotebookCounts> = {};
    for (const row of rows) {
      counts[row.notebookFlag] = {
        noteCount: row.noteCount,
        folderCount: row.folderCount,
      };
    }
    return counts;
  },
  ['notesNotebooks', 'notesNotes', 'notesFolders']
);

export const getNotesNote = createReadQuery(
  'getNotesNote',
  async (
    { notebookFlag, noteId }: { notebookFlag: string; noteId: number },
    ctx: QueryCtx
  ) => {
    return ctx.db.query.notesNotes
      .findFirst({
        where: and(
          eq($notesNotes.notebookFlag, notebookFlag),
          eq($notesNotes.noteId, noteId)
        ),
      })
      .then(returnNullIfUndefined);
  },
  ['notesNotes']
);

export const getNotesMembers = createReadQuery(
  'getNotesMembers',
  async ({ notebookFlag }: { notebookFlag: string }, ctx: QueryCtx) => {
    return ctx.db.query.notesMembers.findMany({
      where: eq($notesMembers.notebookFlag, notebookFlag),
      orderBy: [asc($notesMembers.contactId), asc($notesMembers.role)],
    });
  },
  ['notesMembers']
);

export const saveNotesNotebookSnapshot = createWriteQuery(
  'saveNotesNotebookSnapshot',
  async (
    {
      notebook,
      folders,
      notes,
      members,
    }: {
      notebook: NotesNotebook;
      folders: NotesFolder[];
      notes: NotesNote[];
      members: NotesMember[];
    },
    ctx: QueryCtx
  ) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      await txCtx.db
        .insert($notesNotebooks)
        .values(notebook)
        .onConflictDoUpdate({
          target: $notesNotebooks.id,
          set: conflictUpdateSetAll($notesNotebooks, ['lastOpenedAt']),
        });

      await txCtx.db
        .delete($notesFolders)
        .where(eq($notesFolders.notebookFlag, notebook.id));
      await batchAction(
        folders,
        async (batch) => {
          await txCtx.db.insert($notesFolders).values(batch);
        },
        NOTES_SNAPSHOT_BATCH_SIZE
      );

      // Snapshots race the save path's immediate write-through (which
      // persists a note the moment a PUT succeeds): a sync that fetched
      // before the save but lands after it would silently regress the row.
      // Revisions are monotonic per note, so an incoming revision below the
      // stored one proves the snapshot is stale for that note — keep the
      // stored row wholesale. Splicing only some newer fields onto the
      // stale copy would fabricate a row that never existed on the host
      // (e.g. new revision + old title). Read inside the transaction so
      // the comparison can't itself race the write-through.
      const currentNotes = await txCtx.db.query.notesNotes.findMany({
        where: eq($notesNotes.notebookFlag, notebook.id),
      });
      const currentByNoteId = new Map(
        currentNotes.map((note) => [note.noteId, note])
      );
      const incomingNoteIds = new Set(notes.map((note) => note.noteId));
      const channelId = `notes/${notebook.id}`;
      // A previously synced row disappearing from a later serialized snapshot
      // is the remote-deletion signal. Rows created locally have no syncedAt
      // until the replica observes them, so a lagging post-create snapshot
      // cannot incorrectly tombstone their activity.
      const remotelyDeletedNotes = currentNotes.filter(
        (note) => note.syncedAt != null && !incomingNoteIds.has(note.noteId)
      );
      await batchAction(
        notes,
        async (batch) => {
          await txCtx.db.delete($notesActivityEventTombstones).where(
            and(
              eq($notesActivityEventTombstones.channelId, channelId),
              inArray(
                $notesActivityEventTombstones.noteId,
                batch.map((note) => String(note.noteId))
              )
            )
          );
        },
        NOTES_SNAPSHOT_BATCH_SIZE
      );
      await batchAction(
        remotelyDeletedNotes,
        async (batch) => {
          await txCtx.db
            .insert($notesActivityEventTombstones)
            .values(
              batch.map((note) => ({
                channelId,
                noteId: String(note.noteId),
              }))
            )
            .onConflictDoNothing();
        },
        NOTES_SNAPSHOT_BATCH_SIZE
      );
      // Renames and moves don't bump the revision, so equal revisions are
      // ordered by updatedAt (both stamped by the host clock).
      const mergedNotes = notes.map((incoming) => {
        const current = currentByNoteId.get(incoming.noteId);
        const currentIsNewer =
          current &&
          (current.revision > incoming.revision ||
            (current.revision === incoming.revision &&
              (current.updatedAt ?? 0) > (incoming.updatedAt ?? 0)));
        return currentIsNewer
          ? { ...current, syncedAt: incoming.syncedAt }
          : incoming;
      });

      await txCtx.db
        .delete($notesNotes)
        .where(eq($notesNotes.notebookFlag, notebook.id));
      await batchAction(
        mergedNotes,
        async (batch) => {
          await txCtx.db.insert($notesNotes).values(batch);
        },
        NOTES_SNAPSHOT_BATCH_SIZE
      );

      await txCtx.db
        .delete($notesMembers)
        .where(eq($notesMembers.notebookFlag, notebook.id));
      await batchAction(
        members,
        async (batch) => {
          await txCtx.db.insert($notesMembers).values(batch);
        },
        NOTES_SNAPSHOT_BATCH_SIZE
      );
    });
  },
  [
    'notesNotebooks',
    'notesFolders',
    'notesNotes',
    'notesMembers',
    'notesActivityEventTombstones',
  ]
);

/** Persist one authoritative note without replacing concurrent notebook data. */
export const upsertNotesNote = createWriteQuery(
  'upsertNotesNote',
  async (note: NotesNote, ctx: QueryCtx) => {
    await ctx.db
      .insert($notesNotes)
      .values(note)
      .onConflictDoUpdate({
        target: $notesNotes.id,
        set: conflictUpdateSetAll($notesNotes),
        setWhere: or(
          lt($notesNotes.revision, note.revision),
          and(
            eq($notesNotes.revision, note.revision),
            lte(sql`coalesce(${$notesNotes.updatedAt}, 0)`, note.updatedAt ?? 0)
          )
        ),
      });
  },
  ['notesNotes']
);

// Revision-monotonic note write. When the update carries a `revision`, the
// row is only written if it hasn't already advanced past it (equal revisions
// break ties on `updatedAt` when the update carries one, mirroring the
// snapshot merge — renames/moves don't bump the revision). The guard lives
// in the UPDATE's WHERE clause so the comparison and the write are one
// atomic statement: a check-then-write across separate queries would race
// concurrent sync writes. Updates without a `revision` (metadata-only
// fallbacks) apply unconditionally.
export const updateNotesNote = createWriteQuery(
  'updateNotesNote',
  async (
    {
      notebookFlag,
      noteId,
      ...update
    }: {
      notebookFlag: string;
      noteId: number;
    } & Partial<
      Pick<
        NotesNote,
        'bodyMd' | 'folderId' | 'revision' | 'title' | 'updatedAt' | 'updatedBy'
      >
    >,
    ctx: QueryCtx
  ) => {
    const conditions = [
      eq($notesNotes.notebookFlag, notebookFlag),
      eq($notesNotes.noteId, noteId),
    ];
    if (update.revision != null) {
      const equalRevision =
        update.updatedAt != null
          ? and(
              eq($notesNotes.revision, update.revision),
              or(
                isNull($notesNotes.updatedAt),
                lte($notesNotes.updatedAt, update.updatedAt)
              )
            )
          : eq($notesNotes.revision, update.revision);
      conditions.push(
        or(lt($notesNotes.revision, update.revision), equalRevision)!
      );
    }
    return ctx.db
      .update($notesNotes)
      .set(update)
      .where(and(...conditions));
  },
  ['notesNotes']
);

export const deleteNotesNote = createWriteQuery(
  'deleteNotesNote',
  async (
    { notebookFlag, noteId }: { notebookFlag: string; noteId: number },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .delete($notesNotes)
      .where(
        and(
          eq($notesNotes.notebookFlag, notebookFlag),
          eq($notesNotes.noteId, noteId)
        )
      );
  },
  ['notesNotes']
);

export const confirmNotesActivityEventsDeleted = createWriteQuery(
  'confirmNotesActivityEventsDeleted',
  async (
    { notebookFlag, noteIds }: { notebookFlag: string; noteIds: number[] },
    ctx: QueryCtx
  ) => {
    if (noteIds.length === 0) {
      return;
    }
    return withTransactionCtx(ctx, async (txCtx) => {
      await batchAction(
        noteIds,
        async (batch) => {
          await txCtx.db
            .insert($notesActivityEventTombstones)
            .values(
              batch.map((noteId) => ({
                channelId: `notes/${notebookFlag}`,
                noteId: String(noteId),
              }))
            )
            .onConflictDoNothing();
        },
        NOTES_SNAPSHOT_BATCH_SIZE
      );
    });
  },
  ({ noteIds }) => (noteIds.length ? ['notesActivityEventTombstones'] : [])
);

export const deleteNotesFolders = createWriteQuery(
  'deleteNotesFolders',
  async (
    { notebookFlag, folderIds }: { notebookFlag: string; folderIds: number[] },
    ctx: QueryCtx
  ) => {
    if (folderIds.length === 0) {
      return;
    }

    return withTransactionCtx(ctx, async (txCtx) => {
      await txCtx.db
        .delete($notesNotes)
        .where(
          and(
            eq($notesNotes.notebookFlag, notebookFlag),
            inArray($notesNotes.folderId, folderIds)
          )
        );
      await txCtx.db
        .delete($notesFolders)
        .where(
          and(
            eq($notesFolders.notebookFlag, notebookFlag),
            inArray($notesFolders.folderId, folderIds)
          )
        );
    });
  },
  ({ folderIds }) => (folderIds.length ? ['notesFolders', 'notesNotes'] : [])
);

export const setNotesNotebookLastOpened = createWriteQuery(
  'setNotesNotebookLastOpened',
  async (
    { notebookFlag, openedAt }: { notebookFlag: string; openedAt: number },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .update($notesNotebooks)
      .set({ lastOpenedAt: openedAt })
      .where(eq($notesNotebooks.id, notebookFlag));
  },
  ['notesNotebooks']
);

export const deleteNotesNotebook = createWriteQuery(
  'deleteNotesNotebook',
  async (notebookFlag: string, ctx: QueryCtx) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      await txCtx.db
        .delete($notesNotes)
        .where(eq($notesNotes.notebookFlag, notebookFlag));
      await txCtx.db
        .delete($notesFolders)
        .where(eq($notesFolders.notebookFlag, notebookFlag));
      await txCtx.db
        .delete($notesMembers)
        .where(eq($notesMembers.notebookFlag, notebookFlag));
      await txCtx.db
        .delete($notesActivityEventTombstones)
        .where(
          eq($notesActivityEventTombstones.channelId, `notes/${notebookFlag}`)
        );
      await txCtx.db
        .delete($notesNotebooks)
        .where(eq($notesNotebooks.id, notebookFlag));
    });
  },
  [
    'notesNotebooks',
    'notesFolders',
    'notesNotes',
    'notesMembers',
    'notesActivityEventTombstones',
  ]
);

const NOTES_SNAPSHOT_BATCH_SIZE = 50;
const BATCH_SIZE = 200;
async function batchAction<T>(
  items: T[],
  handler: (subset: T[]) => Promise<void>,
  batchSize = BATCH_SIZE
) {
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    await handler(batch);
  }
}

export const insertSystemContacts = createWriteQuery(
  'insertSystemContacts',
  async (params: { systemContacts: SystemContact[] }, ctx: QueryCtx) => {
    const { systemContacts } = params;
    if (!systemContacts.length) return;

    await withTransactionCtx(ctx, async (txCtx) => {
      // Keep the import atomic if a later batch fails.
      const batchSize = 200;
      for (let i = 0; i < systemContacts.length; i += batchSize) {
        const batch = systemContacts.slice(i, i + batchSize);
        await txCtx.db
          .insert($systemContacts)
          .values(batch)
          .onConflictDoUpdate({
            target: [$systemContacts.id],
            set: conflictUpdateSetAll($systemContacts, ['contactId']),
          });
        logger.trackEvent(domain.AnalyticsEvent.DebugSystemContacts, {
          context: 'inserted system contacts batch',
          count: batch.length,
          startIndex: i,
        });
      }
    });
  },
  ({ systemContacts }) =>
    systemContacts.length
      ? ['systemContacts', 'systemContactSentInvites', 'contacts']
      : []
);

export async function updateSystemContactIds(
  matches: [string, string][],
  txCtx: QueryCtx,
  batchSize: number
): Promise<void> {
  const contactIdUpdates = matches.map(([phoneNumber, contactId]) => ({
    phoneNumber,
    contactId,
  }));

  await processBatchOperation(
    contactIdUpdates,
    batchSize,
    async (batch) => {
      return Promise.all(
        batch.map(({ phoneNumber, contactId }) =>
          txCtx.db
            .update($systemContacts)
            .set({ contactId })
            .where(eq($systemContacts.phoneNumber, phoneNumber))
        )
      );
    },
    'Error updating system contact contactId'
  );
}

export const linkSystemContacts = createWriteQuery(
  'linkSystemContacts',
  async (params: { matches: [string, string][] }, ctx: QueryCtx) => {
    if (!params.matches.length) return;
    const { matches } = params;

    const systemContactPhoneNumbers = matches.map((m) => m[0]);

    const contactIds = matches.map((m) => m[1]);

    return withTransactionCtx(ctx, async (txCtx) => {
      const [existingContacts, linkedSystemContacts] = await Promise.all([
        txCtx.db.query.contacts.findMany({
          where: and(
            inArray($contacts.id, contactIds),
            eq($contacts.isContact, true)
          ),
        }),
        txCtx.db.query.systemContacts.findMany({
          where: and(
            inArray($systemContacts.phoneNumber, systemContactPhoneNumbers),
            isNotNull($systemContacts.contactId)
          ),
        }),
      ]);

      // determine which contacts and phone links are new
      const existingContactIds = new Set(existingContacts.map((c) => c.id));
      const alreadyLinkedPhoneNumbers = new Set(
        linkedSystemContacts.map((sc) => sc.phoneNumber)
      );

      const newContactMatches = matches.filter(
        ([phoneNumber, contactId]) =>
          !existingContactIds.has(contactId) ||
          !alreadyLinkedPhoneNumbers.has(phoneNumber)
      );

      const batchSize = 200;

      // update system contact IDs
      await updateSystemContactIds(matches, txCtx, batchSize);

      // create channels for new contacts
      const newChannels = createDmChannelsForNewContacts(newContactMatches);

      // we use insertChannelsInternal so that we can create the channels within
      // the transaction
      await insertChannelsInternal(newChannels, txCtx);
    });
  },
  ({ matches }) =>
    matches.length
      ? ['systemContacts', 'systemContactSentInvites', 'contacts']
      : []
);

export const insertSystemContactSentInvites = createWriteQuery(
  'insertSystemContactSentInvites',
  async (params: { sentInvites: SystemContactSentInvite[] }, ctx: QueryCtx) => {
    const { sentInvites } = params;
    if (!sentInvites.length) return;
    await ctx.db
      .insert($systemContactSentInvites)
      .values(sentInvites)
      .onConflictDoUpdate({
        target: [
          $systemContactSentInvites.systemContactId,
          $systemContactSentInvites.invitedTo,
        ],
        set: conflictUpdateSetAll($systemContactSentInvites),
      });
  },
  ({ sentInvites }) =>
    sentInvites.length
      ? ['systemContacts', 'systemContactSentInvites', 'contacts']
      : []
);

export const getSystemContacts = createReadQuery(
  'getSystemContacts',
  async (ctx: QueryCtx): Promise<SystemContact[]> => {
    try {
      logger.log('getSystemContacts: getting system contacts');
      const result = await ctx.db.query.systemContacts.findMany({
        with: { sentInvites: true },
      });
      logger.log('getSystemContacts: got system contacts', result);
      return result;
    } catch (e) {
      console.log(`Error getting system contacts`, e);
      throw e;
    }
  },
  ['systemContacts', 'systemContactSentInvites']
);

export const getSystemContactsBatchByContactId = createReadQuery(
  'getSystemContactsBatchByContactId',
  async (contactIds: string[], ctx: QueryCtx): Promise<SystemContact[]> => {
    if (!contactIds.length) return [];
    try {
      const result = await ctx.db.query.systemContacts.findMany({
        where: inArray($systemContacts.contactId, contactIds),
        with: { sentInvites: true },
      });
      return result;
    } catch (e) {
      console.log(`Error getting system contacts`, e);
      throw e;
    }
  },
  ['systemContacts', 'systemContactSentInvites']
);

export const getUninvitedSystemContactsShortlist = createReadQuery(
  'getUninvitedSystemContactsShortlist',
  async (ctx: QueryCtx): Promise<SystemContact[]> => {
    try {
      const result = await ctx.db.query.systemContacts.findMany({
        with: { sentInvites: true },
      });

      const uninvitedContacts = result.filter(
        (contact) => contact.sentInvites?.length === 0
      );

      return uninvitedContacts.slice(0, 10);
    } catch (e) {
      console.log(`Error getting uninvited system contacts`, e);
      throw e;
    }
  },
  ['systemContacts', 'systemContactSentInvites']
);

// With .get(), only one marker crosses the worker boundary even when a
// snapshot changes thousands of rows. No marker means no invalidation.
const changeMarker = { changed: sql`1` };

export const insertCurrentUserAttestations = createWriteQuery(
  'insertCurrentUserAttestations',
  async ({ attestations }: { attestations: Attestation[] }, ctx: QueryCtx) => {
    const currentUserId = getCurrentUserId();

    return withTransactionCtx(ctx, async (txCtx) => {
      const removed = await txCtx.db
        .delete($attestations)
        .where(
          and(
            eq($attestations.contactId, currentUserId),
            notInArray(
              $attestations.id,
              attestations.map((v) => v.id)
            )
          )
        )
        .returning(changeMarker)
        .get();
      if (!attestations.length) return !!removed;

      const contactAttestations = attestations.map((v) => ({
        contactId: v.contactId,
        attestationId: v.id,
      }));

      const updated = await txCtx.db
        .insert($attestations)
        .values(attestations)
        .onConflictDoUpdate({
          target: [$attestations.id],
          ...conflictUpdateIfChanged($attestations),
        })
        .returning(changeMarker)
        .get();

      const linked = await txCtx.db
        .insert($contactAttestations)
        .values(contactAttestations)
        .onConflictDoNothing()
        .returning(changeMarker)
        .get();
      return !!(removed || updated || linked);
    });
  },
  (_, changed) => (changed ? ['attestations', 'contactAttestations'] : [])
);

export const deleteAttestation = createWriteQuery(
  'deleteAttestation',
  async (
    { type, value }: { type: Attestation['type']; value: string },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .delete($attestations)
      .where(and(eq($attestations.type, type), eq($attestations.value, value)));
  },
  ['attestations', 'contactAttestations']
);

export const getAttestations = createReadQuery(
  'getAttestations',
  async (ctx: QueryCtx) => {
    return ctx.db.query.attestations.findMany();
  },
  ['attestations']
);

export const getAttestation = createReadQuery(
  'getAttestation',
  async ({ attestation }: { attestation: Attestation }, ctx: QueryCtx) => {
    return ctx.db.query.attestations.findFirst({
      where: eq($attestations.id, attestation.id),
    });
  },
  ['attestations']
);

export const updateAttestation = createWriteQuery(
  'updateAttestations',
  async ({ attestation }: { attestation: Attestation }, ctx: QueryCtx) => {
    return ctx.db
      .update($attestations)
      .set(attestation)
      .where(eq($attestations.id, attestation.id));
  },
  ['attestations']
);

export const getUserAttestations = createReadQuery(
  'getUserAttestations',
  async ({ userId }: { userId: string }, ctx: QueryCtx) => {
    return ctx.db.query.attestations.findMany({
      where: eq($attestations.contactId, userId),
    });
  },
  ['attestations']
);

export const getChatForPin = createReadQuery(
  'getChatForPin',
  async ({ type, id }: Pick<Chat, 'type' | 'id'>, ctx: QueryCtx) => {
    const fields = { columns: { id: true }, with: { pin: true } } as const;
    return type === 'group'
      ? ctx.db.query.groups.findFirst({ ...fields, where: eq($groups.id, id) })
      : ctx.db.query.channels.findFirst({
          ...fields,
          where: eq($channels.id, id),
        });
  },
  ['groups', 'channels', 'pins']
);

export const getPins = createReadQuery(
  'getPins',
  async (ctx: QueryCtx): Promise<Pin[]> => {
    return ctx.db.query.pins.findMany();
  },
  ['pins']
);

export const getAllChannels = createReadQuery(
  'getAllChannels',
  async (ctx: QueryCtx) => {
    return ctx.db.query.channels.findMany();
  },
  ['channels']
);

export const getMentionCandidates = createReadQuery(
  'getMentionCandidates',
  async (
    {
      chatId,
      limit = 8,
      query,
    }: { chatId: string; limit?: number; query: string },
    ctx: QueryCtx
  ) => {
    if (!(query = query.trim())) return [];

    const idSearchTerm = `~${query.toLowerCase()}%`;
    // SQLite LIKE only folds ASCII. GLOB character classes let a nickname
    // match either case of a Unicode letter without changing stored names.
    const nicknamePattern = Array.from(query, (char) => {
      if ('[*?'.includes(char)) return `[${char}]`;
      const lower = char.toLowerCase();
      const upper = char.toUpperCase();
      return lower !== upper &&
        [...lower].length === 1 &&
        [...upper].length === 1
        ? `[${lower}${upper}]`
        : char;
    }).join('');
    const nicknameMatch = sql`${$contacts.nickname} GLOB ${`*${nicknamePattern}*`}`;

    const $candidates = ctx.db
      .select({
        id: sql<string>`COALESCE(${$contacts.id}, ${$chatMembers.contactId})`.as(
          'id'
        ),
        nickname: $contacts.nickname,
        avatarImage: $contacts.avatarImage,
        bio: $contacts.bio,
        status: $contacts.status,
        color: $contacts.color,
        membershipType: $chatMembers.membershipType,
        joinedAt: $chatMembers.joinedAt,
        isBlocked: $contacts.isBlocked,
        // Priority: nickname matches rank higher than ship-id-only matches
        // Within each match type: channel members > contacts > others
        priority: sql<number>`
          CASE 
            WHEN ${nicknameMatch} AND ${$chatMembers.chatId} = ${chatId} THEN 1
            WHEN ${nicknameMatch} AND ${$contacts.isContact} = true THEN 2
            WHEN ${nicknameMatch} THEN 3
            WHEN ${$chatMembers.chatId} = ${chatId} THEN 4
            WHEN ${$contacts.isContact} = true THEN 5
            ELSE 6
          END
        `.as('priority'),
      })
      .from($contacts)
      .fullJoin(
        $chatMembers,
        and(
          eq($chatMembers.contactId, $contacts.id),
          eq($chatMembers.chatId, chatId)
        )
      )
      .where(
        and(
          // Match the search term against id or nickname
          or(
            sql`${$chatMembers.contactId} LIKE ${idSearchTerm}`,
            sql`${$contacts.id} LIKE ${idSearchTerm}`,
            nicknameMatch
          ),
          or(isNull($contacts.isBlocked), eq($contacts.isBlocked, false))
        )
      )
      .as('candidates');

    return (
      ctx.db
        .select({
          id: $candidates.id,
          nickname: $candidates.nickname,
          avatarImage: $candidates.avatarImage,
          bio: $candidates.bio,
          status: $candidates.status,
          color: $candidates.color,
          membershipType: $candidates.membershipType,
          joinedAt: $candidates.joinedAt,
          isBlocked: $candidates.isBlocked,
          priority: min($candidates.priority)
            .mapWith((p) => parseInt(p))
            .as('priority'),
        })
        .from($candidates)
        // This call to sql is only necessary because of a drizzle type inference issue
        .groupBy(sql`${$candidates.id}`)
        .orderBy(sql`priority ASC`, ascNullsLast($candidates.nickname))
        .limit(limit)
    );
  },
  ['chatMembers', 'contacts']
);

// A note detail must be close to the notebook recency before we claim that it
// describes that bump. Own edits use the host's note timestamp and the local
// ship's activity timestamp, so exact equality is not expected.
export const NOTES_ACTIVITY_DETAIL_WINDOW_MS = 5 * 60 * 1000;

type NotesActivityDetail = Pick<
  GroupNotesActivity,
  'noteId' | 'noteTitle' | 'authorId' | 'isNew' | 'timestamp'
>;

type NotesActivityEventDetail = NotesActivityDetail & {
  isConfirmedDeleted: boolean;
};

type NotesActivityGroup = {
  id: string;
  channels: (Pick<Channel, 'id' | 'type' | 'title' | 'currentUserIsMember'> & {
    unread?: Pick<ChannelUnread, 'updatedAt'> | null;
  })[];
};

/**
 * Find the newest joined notebook activity in each group. Notebook recency is
 * authoritative for ordering, while the note identity can come from either a
 * persisted activity event or the locally synced notebook snapshot.
 */
async function getGroupNotesActivity(
  groups: NotesActivityGroup[],
  ctx: QueryCtx
): Promise<Map<string, GroupNotesActivity>> {
  const notesChannels = groups.flatMap((group) =>
    group.channels
      .filter(
        (channel) =>
          channel.type === 'notes' && channel.currentUserIsMember === true
      )
      .map((channel) => {
        const flag = parseNotesChannelId(channel.id);
        return {
          groupId: group.id,
          channel,
          notebookFlag: flag ? formatNotesFlag(flag) : null,
        };
      })
  );
  const activityByGroup = new Map<string, GroupNotesActivity>();
  if (notesChannels.length === 0) {
    return activityByGroup;
  }

  const notebookFlags = notesChannels.flatMap(({ notebookFlag }) =>
    notebookFlag ? [notebookFlag] : []
  );
  const [eventsByChannel, notesByNotebook, notebookTitlesByFlag] =
    await Promise.all([
      getLatestNoteEventsByChannel(
        notesChannels.map(({ channel }) => channel.id),
        ctx
      ),
      getLatestNotesByNotebook(notebookFlags, ctx),
      getNotesNotebookTitles(notebookFlags, ctx),
    ]);

  for (const { groupId, channel, notebookFlag } of notesChannels) {
    const recency = channel.unread?.updatedAt ?? 0;
    const event = eventsByChannel.get(channel.id);
    const localNote = notebookFlag
      ? notesByNotebook.get(notebookFlag)
      : undefined;
    // A confirmed deletion disqualifies only the event describing it. The
    // local candidate is not ranked against that event's timestamp: the note
    // stamp comes from the notebook host and the event stamp from the
    // activity ship, so ordering them directly would drop a valid note
    // whenever the host's clock lags. Channel recency arbitrates below.
    const detail = newestNotesActivityDetail(
      event?.isConfirmedDeleted ? undefined : event,
      localNote
    );
    const now = Date.now();
    const describes =
      detail &&
      (recency > 0
        ? Math.abs(detail.timestamp - recency) <=
          NOTES_ACTIVITY_DETAIL_WINDOW_MS
        : detail.timestamp <= now + NOTES_ACTIVITY_DETAIL_WINDOW_MS)
        ? detail
        : null;
    const detailTimestamp = describes
      ? recency > 0
        ? describes.timestamp
        : Math.min(describes.timestamp, now)
      : 0;
    const timestamp = Math.max(recency, detailTimestamp);
    if (timestamp <= 0) {
      continue;
    }

    const current = activityByGroup.get(groupId);
    if (current && current.timestamp >= timestamp) {
      continue;
    }

    activityByGroup.set(groupId, {
      channelId: channel.id,
      notebookTitle:
        channel.title ??
        (notebookFlag ? notebookTitlesByFlag.get(notebookFlag) : null) ??
        null,
      noteId: describes?.noteId ?? null,
      noteTitle: describes?.noteTitle ?? null,
      authorId: describes?.authorId ?? null,
      // Without a record of the note, the only safe generic copy is "New
      // note"; the title can fill in when the notebook snapshot is warmed.
      isNew: describes?.isNew ?? true,
      timestamp,
    });
  }

  return activityByGroup;
}

// The event stamp comes from the activity ship and the note stamp from the
// notebook host, so this comparison spans two clocks. Newest-wins is still
// the right rule for a note both sources describe: an edit event carries the
// note's current title, and markNotesNotebookStaleForNoteEvent deliberately
// leaves the snapshot alone for a note it already stores, so the row can sit
// on a stale title for minutes while the event is current. A rename bumps
// updatedAt, which already lifts the row above an older event. The recency
// window in getGroupNotesActivity bounds how stale either choice can be.
function newestNotesActivityDetail(
  event: NotesActivityDetail | undefined,
  localNote: NotesActivityDetail | undefined
): NotesActivityDetail | undefined {
  if (!event || !localNote) {
    return event ?? localNote;
  }
  return event.timestamp > localNote.timestamp ? event : localNote;
}

async function getLatestNoteEventsByChannel(
  channelIds: string[],
  ctx: QueryCtx
): Promise<Map<string, NotesActivityEventDetail>> {
  const $newerEvents = alias($activityEvents, 'newerNoteActivityEvents');
  const rows = await ctx.db
    .select({
      channelId: $activityEvents.channelId,
      type: $activityEvents.type,
      postId: $activityEvents.postId,
      authorId: $activityEvents.authorId,
      content: $activityEvents.content,
      timestamp: $activityEvents.timestamp,
    })
    .from($activityEvents)
    .where(
      and(
        inArray($activityEvents.type, ['note-create', 'note-edit']),
        inArray($activityEvents.channelId, channelIds),
        notExists(
          ctx.db
            .select({ id: $newerEvents.id })
            .from($newerEvents)
            .where(
              and(
                eq($newerEvents.channelId, $activityEvents.channelId),
                inArray($newerEvents.type, ['note-create', 'note-edit']),
                or(
                  gt($newerEvents.timestamp, $activityEvents.timestamp),
                  and(
                    eq($newerEvents.timestamp, $activityEvents.timestamp),
                    gt($newerEvents.id, $activityEvents.id)
                  ),
                  and(
                    eq($newerEvents.timestamp, $activityEvents.timestamp),
                    eq($newerEvents.id, $activityEvents.id),
                    gt($newerEvents.bucketId, $activityEvents.bucketId)
                  )
                )
              )
            )
        )
      )
    );

  // Only the selected events can be suppressed, and the filter above leaves
  // at most one per channel. Tombstones outlive the notes they suppress, so
  // scope the lookup to those ids -- a seek on the (channel_id, note_id)
  // primary key -- instead of loading a notebook's whole deletion history.
  const selectedNoteIds = rows.flatMap((row) =>
    row.postId ? [row.postId] : []
  );
  const tombstones = selectedNoteIds.length
    ? await ctx.db
        .select()
        .from($notesActivityEventTombstones)
        .where(
          and(
            inArray($notesActivityEventTombstones.channelId, channelIds),
            inArray($notesActivityEventTombstones.noteId, selectedNoteIds)
          )
        )
    : [];
  const tombstoneKeys = new Set(
    tombstones.map(({ channelId, noteId }) =>
      notesActivityEventKey(channelId, noteId)
    )
  );

  const latest = new Map<string, NotesActivityEventDetail>();
  for (const row of rows) {
    if (!row.channelId || latest.has(row.channelId)) {
      continue;
    }
    const title = row.content
      ? getTextContent(
          row.content as Parameters<typeof getTextContent>[0]
        )?.trim() || null
      : null;
    latest.set(row.channelId, {
      noteId: row.postId ?? null,
      noteTitle: title,
      authorId: row.authorId ?? null,
      isNew: row.type === 'note-create',
      timestamp: row.timestamp,
      isConfirmedDeleted: Boolean(
        row.postId &&
        tombstoneKeys.has(notesActivityEventKey(row.channelId, row.postId))
      ),
    });
  }

  return latest;
}

function notesActivityEventKey(channelId: string, noteId: string) {
  return `${channelId}\0${noteId}`;
}

async function getNotesNotebookTitles(
  notebookFlags: string[],
  ctx: QueryCtx
): Promise<Map<string, string>> {
  if (notebookFlags.length === 0) {
    return new Map();
  }

  const rows = await ctx.db
    .select({ id: $notesNotebooks.id, title: $notesNotebooks.title })
    .from($notesNotebooks)
    .where(inArray($notesNotebooks.id, notebookFlags));
  return new Map(rows.map((row) => [row.id, row.title]));
}

// A notebook can contain thousands of notes, so select only the newest row
// per notebook in SQLite instead of paging every note through JavaScript.
async function getLatestNotesByNotebook(
  notebookFlags: string[],
  ctx: QueryCtx
): Promise<Map<string, NotesActivityDetail>> {
  const latest = new Map<string, NotesActivityDetail>();
  if (notebookFlags.length === 0) {
    return latest;
  }

  const effectiveAt = sql<number>`coalesce(${$notesNotes.updatedAt}, ${$notesNotes.createdAt})`;
  // Normalize before ranking so mixed seconds/milliseconds rows compare by
  // their actual time, then let SQLite rank each notebook in one pass.
  const normalizedEffectiveAt = sql<number>`case when ${effectiveAt} < 10000000000 then ${effectiveAt} * 1000 else ${effectiveAt} end`;
  const $rankedNotes = ctx.db
    .select({
      notebookFlag: $notesNotes.notebookFlag,
      noteId: $notesNotes.noteId,
      title: $notesNotes.title,
      updatedBy: $notesNotes.updatedBy,
      createdAt: $notesNotes.createdAt,
      updatedAt: $notesNotes.updatedAt,
      effectiveAt: normalizedEffectiveAt.as('effectiveAt'),
      rank: sql<number>`row_number() over (
        partition by ${$notesNotes.notebookFlag}
        order by ${normalizedEffectiveAt} desc, ${$notesNotes.noteId} desc
      )`.as('rank'),
    })
    .from($notesNotes)
    .where(
      and(
        inArray($notesNotes.notebookFlag, notebookFlags),
        isNotNull(effectiveAt)
      )
    )
    .as('rankedNotes');
  const rows = await ctx.db
    .select()
    .from($rankedNotes)
    .where(eq($rankedNotes.rank, 1));

  for (const row of rows) {
    latest.set(row.notebookFlag, {
      noteId: String(row.noteId),
      noteTitle: row.title.trim() || null,
      authorId: row.updatedBy ?? null,
      isNew:
        row.updatedAt == null ||
        (row.createdAt != null &&
          noteTimestampMs(row.createdAt) === noteTimestampMs(row.updatedAt)),
      timestamp: row.effectiveAt,
    });
  }

  return latest;
}

const standaloneChannelRelations = new Set([
  'group',
  'members',
  'volumeSettings',
  'pin',
] as const);

// Titles and search use the effective nickname. Avatars look up the
// profile by contactId, so avoid copying it into every conversation.
const chatListContact = { columns: { id: true, nickname: true } } as const;

// The preview uses plain text and must still mask hidden posts and
// blocked authors. Leave rich content and edit drafts in the post query.
const chatListPost = {
  columns: {
    id: true,
    channelId: true,
    authorId: true,
    type: true,
    receivedAt: true,
    sentAt: true,
    textContent: true,
    hidden: true,
  },
} as const;

const chatChannelSelection = {
  columns: {
    id: true,
    type: true,
    groupId: true,
    contactId: true,
    title: true,
    description: true,
    iconImage: true,
    iconImageColor: true,
    currentUserIsMember: true,
    currentUserIsHost: true,
    lastPostId: true,
    lastPostAt: true,
    // A workspace's main chat defaults to its oldest chat, which its row
    // previews and counts.
    addedToGroupAt: true,
    isPendingChannel: true,
    isNewMatchedContact: true,
    isDmInvite: true,
  },
  with: {
    // Only the workspace title and avatar are shown here. Including
    // group.lastPostAt would change every sibling row on a new post.
    group: {
      columns: {
        id: true,
        hostUserId: true,
        currentUserIsMember: true,
        currentUserIsHost: true,
        title: true,
        iconImage: true,
        iconImageColor: true,
        privacy: true,
        haveInvite: true,
        joinStatus: true,
      },
    },
    volumeSettings: true,
    unread: true,
    members: {
      with: {
        contact: chatListContact,
      },
    },
    pin: true,
    lastPost: chatListPost,
  },
} as const;

// Give the CTE and json_array the same column list to preserve Drizzle's
// result order without depending on the schema's physical column names.
const chatChannelFields = sql.join(
  [
    ...Object.keys(chatChannelSelection.columns),
    ...Object.keys(chatChannelSelection.with),
  ].map((name) => sql.identifier(name)),
  sql`, `
);

function memberGroupIds(db: QueryCtx['db']) {
  return db
    .select({ id: $groups.id })
    .from($groups)
    .where(eq($groups.currentUserIsMember, true));
}

function prepareChatQueries(db: QueryCtx['db'], user: string) {
  const groups = db.query.groups
    .findMany({
      where: or(
        eq($groups.currentUserIsMember, true),
        eq($groups.isNew, true),
        eq($groups.haveInvite, true),
        eq($groups.haveRequestedInvite, true),
        isNotNull($groups.joinStatus)
      ),
      with: {
        volumeSettings: true,
        unread: true,
        // Just need the first 4 members for avatar display
        members: {
          limit: 4,
          orderBy: [asc($chatMembers.joinedAt)],
          with: {
            contact: chatListContact,
          },
        },
        pin: true,
        lastPost: chatListPost,
      },
    })
    .prepare();
  const query = db.query.channels.findMany({
    ...chatChannelSelection,
    where: and(
      or(
        isNull($channels.groupId),
        inArray($channels.groupId, memberGroupIds(db))
      ),
      canReadCachedChannel(db, user)
    ),
  });
  const channels = query.prepare();
  if (!(channels instanceof RemotePreparedQuery)) {
    return { groups, readChannels: () => channels.all() };
  }

  // One string per channel avoids copying every field through WASM and
  // the worker. It covers all joined data, even edits to a post in place.
  const encoded = db.values<[string]>(sql`
    WITH chats(${chatChannelFields}) AS ${query}
    SELECT json_array(${chatChannelFields}) FROM chats
  `);
  type Channels = Awaited<typeof query>;

  // The query key stays the same across refetches. Keep only the latest
  // rows while that key and this database are still live.
  const previous = new WeakMap<
    readonly unknown[],
    Map<string, Channels[number]>
  >();
  async function readChannels(
    queryKey?: readonly unknown[]
  ): Promise<Channels> {
    if (!queryKey) return channels.all();
    const rows = await encoded;
    const last = previous.get(queryKey);
    const next = new Map<string, Channels[number]>();
    const result = rows.map(([row]) => {
      const channel =
        last?.get(row) ??
        (channels.mapAllResult([JSON.parse(row)]) as Channels)[0];
      next.set(row, channel);
      return channel;
    });
    previous.set(queryKey, next);
    return result;
  }
  return { groups, readChannels };
}

// The client is a long-lived proxy. Its query builders change on reset.
// The prepared permission checks also bind the current account.
function preparePerDatabase<T>(
  prepare: (db: QueryCtx['db'], user: string) => T
) {
  const cache = new WeakMap<
    QueryCtx['db']['query'],
    { user: string; value: T }
  >();
  return (db: QueryCtx['db']) => {
    const user = getCurrentUserId();
    const cached = cache.get(db.query);
    if (cached?.user === user) return cached.value;
    const value = prepare(db, user);
    cache.set(db.query, { user, value });
    return value;
  };
}

const getChatQueries = preparePerDatabase(prepareChatQueries);

export const getChats = createReadQuery(
  'getChats',
  async (
    { queryKey }: { queryKey?: readonly unknown[] },
    ctx: QueryCtx
  ): Promise<{ pinned: Chat[]; pending: Chat[]; unpinned: Chat[] }> => {
    const queries = getChatQueries(ctx.db);
    const [groupRows, channels] = await Promise.all([
      queries.groups.all(),
      queries.readChannels(queryKey),
    ]);

    // The channel list already includes lastPost and unread. Reuse them
    // instead of joining and serializing both relations again for each group.
    const channelsByGroup = new Map<string, Channel[]>();
    for (const channel of channels) {
      if (!channel.groupId) continue;
      const summary = omit(channel, standaloneChannelRelations);
      const list = channelsByGroup.get(channel.groupId);
      if (list) list.push(summary);
      else channelsByGroup.set(channel.groupId, [summary]);
    }
    const groups = groupRows.map((group) => {
      const visible = (channelsByGroup.get(group.id) ?? []).sort(
        (a, b) => (b.lastPostAt ?? -1) - (a.lastPostAt ?? -1)
      );
      const last = group.lastPost;
      if (!last || visible.some((channel) => channel.id === last.channelId)) {
        return { ...group, channels: visible };
      }
      // A saved workspace preview can point into a revoked channel.
      // Fall back to the most recent readable post without rewriting the cache.
      const head = visible.find((channel) => channel.lastPost);
      return {
        ...group,
        channels: visible,
        lastPost: head?.lastPost ?? null,
        lastPostId: head?.lastPost?.id ?? null,
        lastPostAt: head?.lastPostAt ?? null,
      };
    });

    const notesActivityByGroup = await getGroupNotesActivity(groups, ctx);

    const groupChats: Chat[] = groups.map((g) => {
      // Temporary client-side workaround for TLON-6417. Group activity
      // recency includes membership and other events that should not reorder
      // the chat list. Keep the old post-based ordering, plus the narrower
      // Notes source recency, until the backend provides a sidebar-specific
      // recency value.
      const notesActivity = notesActivityByGroup.get(g.id) ?? null;

      return {
        id: g.id,
        type: 'group',
        pin: g.pin,
        timestamp: g.haveInvite
          ? (g.unread?.updatedAt ?? 0)
          : Math.max(g.lastPostAt ?? 0, notesActivity?.timestamp ?? 0),
        volumeSettings: g.volumeSettings,
        unreadCount: g.unread?.count ?? 0,
        group: g,
        notesActivity,
        isPending:
          g.haveInvite === true ||
          !!g.joinStatus ||
          g.haveRequestedInvite ||
          false,
      };
    });

    const channelChats: Chat[] = channels.map((c) => ({
      id: c.id,
      type: 'channel',
      channel: c,
      pin: c.pin,
      volumeSettings: c.volumeSettings,
      unreadCount: c.unread?.count ?? 0,
      timestamp: c.unread?.updatedAt ?? c.lastPostAt ?? 0,
      isPending: !!c.isDmInvite,
    }));

    const { pinnedChats, pendingChats, otherChats } = [
      ...channelChats,
      ...groupChats,
    ].reduce(
      (acc, chat) => {
        if (chat.pin) {
          acc.pinnedChats.push(chat);
        } else if (chat.isPending) {
          acc.pendingChats.push(chat);
        } else {
          acc.otherChats.push(chat);
        }
        return acc;
      },
      {
        pinnedChats: [],
        pendingChats: [],
        otherChats: [],
      } as Record<string, Chat[]>
    );

    return {
      pinned: pinnedChats.sort(
        (a, b) => (a.pin?.index ?? 0) - (b.pin?.index ?? 0)
      ),
      pending: pendingChats,
      unpinned: otherChats.sort((a, b) => b.timestamp - a.timestamp),
    };
  },
  [
    ...channelJoinTables,
    'posts',
    'contacts',
    'channelUnreads',
    'groupUnreads',
    'threadUnreads',
    'volumeSettings',
    'pins',
    'activityEvents',
    'notesActivityEventTombstones',
    'notesNotebooks',
    'notesNotes',
  ]
);

export const insertMembers = createWriteQuery(
  'insertMembers',
  async (params: { members: ChatMember[] }, ctx: QueryCtx) => {
    const batchSize = 200;
    for (let i = 0; i < params.members.length; i += batchSize) {
      const batch = params.members.slice(i, i + batchSize);
      if (!batch.length) continue;
      await ctx.db
        .insert($chatMembers)
        .values(batch)
        .onConflictDoUpdate({
          target: [$chatMembers.chatId, $chatMembers.contactId],
          set: conflictUpdateSetAll($chatMembers),
        });
    }
  },
  ({ members }) => (members.length ? ['groups', 'chatMembers'] : [])
);

export const insertGroups = createWriteQuery(
  'insertGroups',
  async (
    { groups, overWrite = true }: { groups: Group[]; overWrite?: boolean },
    ctx: QueryCtx
  ) => {
    if (groups.length === 0) return;
    return withTransactionCtx(ctx, async (txCtx) => {
      logger.log(
        'insertGroups: attempting to insert',
        groups.map((g) => g.id)
      );
      for (const group of groups) {
        logger.log('insertGroups: inserting group', group.id);
        if (overWrite) {
          await txCtx.db
            .insert($groups)
            .values(group)
            .onConflictDoUpdate({
              target: $groups.id,
              set: conflictUpdateSet(
                $groups.iconImage,
                $groups.coverImage,
                $groups.title,
                $groups.description,
                // only overwrite when the source carried a blob; omitting
                // the key must not clear a stored one
                ...(group.blob !== undefined ? [$groups.blob] : []),
                $groups.privacy,
                $groups.joinStatus,
                $groups.currentUserIsMember,
                $groups.haveInvite,
                $groups.haveRequestedInvite,
                // same for the count, which most group payloads don't carry
                ...(group.memberCount !== undefined
                  ? [$groups.memberCount]
                  : [])
              ),
            });
        } else {
          await txCtx.db.insert($groups).values(group).onConflictDoNothing();
        }
        if (group.channels?.length) {
          logger.log(
            'insertGroups: inserting channels for group',
            group.id,
            group.channels.map((c) => ({
              id: c.id,
              readerRoles: c.readerRoles,
              group: c.groupId,
            }))
          );

          // First insert/update the channels
          await txCtx.db
            .insert($channels)
            .values(group.channels)
            .onConflictDoUpdate({
              target: [$channels.id],
              set: conflictUpdateSet(
                $channels.iconImage,
                $channels.coverImage,
                $channels.title,
                $channels.description,
                $channels.addedToGroupAt,
                $channels.type,
                $channels.isPendingChannel,
                $channels.contentConfiguration,
                $channels.currentUserIsHost
              ),
            });

          await txCtx.db.delete($channels).where(
            and(
              eq($channels.groupId, group.id),
              notInArray(
                $channels.id,
                group.channels.map((channel) => channel.id)
              )
            )
          );

          // An omitted role list leaves existing permissions alone. An
          // explicit empty list clears them.
          const channelsWithReaders = group.channels.filter(
            (channel) => channel.readerRoles != null
          );
          if (channelsWithReaders.length) {
            await txCtx.db.delete($channelReaders).where(
              inArray(
                $channelReaders.channelId,
                channelsWithReaders.map((channel) => channel.id)
              )
            );
            const readers = channelsWithReaders.flatMap(
              (channel) => channel.readerRoles ?? []
            );
            await batchAction(readers, async (batch) => {
              await txCtx.db.insert($channelReaders).values(batch);
            });
          }

          logger.log('insertGroups: finished inserting channels');
        }
        if (group.flaggedPosts?.length) {
          logger.log(
            'insertGroups: inserting flagged posts',
            group.flaggedPosts
          );
          await txCtx.db
            .insert($groupFlaggedPosts)
            .values(group.flaggedPosts)
            .onConflictDoNothing();
        }
        if (group.navSections?.length) {
          logger.log('insertGroups: inserting nav sections', group.navSections);
          await txCtx.db
            .insert($groupNavSections)
            .values(
              group.navSections.map((s) => ({
                id: s.id,
                sectionId: s.sectionId,
                groupId: group.id,
                title: s.title,
                description: s.description,
                sectionIndex: s.sectionIndex,
              }))
            )
            .onConflictDoUpdate({
              target: $groupNavSections.id,
              set: conflictUpdateSet(
                $groupNavSections.iconImage,
                $groupNavSections.coverImage,
                $groupNavSections.title,
                $groupNavSections.description
              ),
            });

          // Authoritative reconciliation: a full group payload represents
          // the backend's complete view of nav-section memberships for this
          // group, so the local join rows for these sections must match
          // exactly. Delete any existing rows for this group's nav sections
          // before inserting the incoming ones — without this, an additive
          // `onConflictDoNothing` insert would leave stale duplicate
          // memberships in place if the backend has since moved a channel
          // between sections.
          const navSectionIds = group.navSections.map((s) => s.id);
          await txCtx.db
            .delete($groupNavSectionChannels)
            .where(
              inArray($groupNavSectionChannels.groupNavSectionId, navSectionIds)
            );

          const navSectionChannels = group.navSections.flatMap(
            (s) => s.channels
          );
          if (navSectionChannels.length) {
            await txCtx.db
              .insert($groupNavSectionChannels)
              .values(
                navSectionChannels.map((s) => ({
                  channelIndex: s?.channelIndex,
                  groupNavSectionId: s?.groupNavSectionId,
                  channelId: s?.channelId,
                }))
              )
              .onConflictDoNothing();
          }
        }
        if (group.roles?.length) {
          logger.log('insertGroups: inserting roles', group.roles);
          await txCtx.db
            .insert($groupRoles)
            .values(group.roles)
            .onConflictDoUpdate({
              target: [$groupRoles.groupId, $groupRoles.id],
              set: conflictUpdateSet(
                $groupRoles.groupId,
                $groupRoles.isAdmin,
                $groupRoles.iconImage,
                $groupRoles.coverImage,
                $groupRoles.title,
                $groupRoles.description
              ),
            });
        }
        if (group.members?.length) {
          logger.log('insertGroups: inserting members', group.members);
          await insertMembers({ members: group.members }, txCtx);

          const validRoleNames = group.roles?.map((r) => r.id);
          // Init can carry just a few seats, but each supplied role list is
          // complete. An empty list must revoke a grant saved before reload.
          if (overWrite && group.roles) {
            const seats = group.members
              .filter((member) => member.roles != null)
              .map((member) => member.contactId);
            await batchAction(seats, async (ids) => {
              await txCtx.db
                .delete($chatMemberGroupRoles)
                .where(
                  and(
                    eq($chatMemberGroupRoles.groupId, group.id),
                    inArray($chatMemberGroupRoles.contactId, ids)
                  )
                );
            });
          }
          const memberRoles = group.members.flatMap((m) => {
            return (m.roles ?? []).flatMap((r) => {
              // TODO: This is here because I've seen at least one instance (in
              // Galen's TD group) where a member is assigned a role that doesn't
              // exist in the group's cabals. Should figure out if this is expected
              // behavior if we should try retain the role.
              if (!validRoleNames?.includes(r.roleId)) {
                return [];
              }
              return {
                groupId: group.id,
                contactId: m.contactId,
                roleId: r.roleId,
              };
            });
          });
          if (memberRoles.length) {
            logger.log('insertGroups: inserting member roles', memberRoles);
            await txCtx.db
              .insert($chatMemberGroupRoles)
              .values(memberRoles)
              .onConflictDoNothing();
          }
        }

        if (group.bannedMembers?.length) {
          logger.log('insertGroups: inserting bans', group.bannedMembers);
          await txCtx.db
            .insert($groupMemberBans)
            .values(
              group.bannedMembers.map((m) => ({
                groupId: group.id,
                contactId: m.contactId,
              }))
            )
            .onConflictDoNothing();
        }

        if (group.joinRequests?.length) {
          logger.log(
            'insertGroups: inserting join requests',
            group.joinRequests
          );
          await txCtx.db
            .insert($groupJoinRequests)
            .values(group.joinRequests)
            .onConflictDoUpdate({
              target: [
                $groupJoinRequests.groupId,
                $groupJoinRequests.contactId,
              ],
              set: conflictUpdateSetAll($groupJoinRequests),
            });
        }
      }
      const channelIds = groups.flatMap(
        (g) => g.channels?.map((c) => c.id) ?? []
      );
      await setLastPosts(null, txCtx, channelIds);
    });
  },
  ({ groups }) => {
    if (!groups.length) {
      return [];
    }
    const effects: TableName[] = [
      'groups',
      'groupRoles',
      'contacts',
      'chatMembers',
      'chatMemberGroupRoles',
      'channels',
      'channelReaders',
      'pins',
    ];
    if (groups.some((group) => group.channels?.length)) {
      effects.push('posts');
    }
    return effects;
  }
);

export const insertGroupPreviews = createWriteQuery(
  'insert group previews',
  ({ groups }: { groups: Group[] }, ctx: QueryCtx) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      if (groups.length === 0) return;
      for (const group of groups) {
        await txCtx.db
          .insert($groups)
          .values(group)
          .onConflictDoUpdate({
            target: $groups.id,
            set: conflictUpdateSet(
              $groups.iconImage,
              $groups.coverImage,
              $groups.title,
              $groups.description,
              $groups.privacy
            ),
          });
      }
    });
  },
  ({ groups }) => (groups.length ? ['groups'] : [])
);

export const updateGroup = createWriteQuery(
  'updateGroup',
  async (group: Partial<Group> & { id: string }, ctx: QueryCtx) => {
    return ctx.db.update($groups).set(group).where(eq($groups.id, group.id));
  },
  ['groups', 'channels', 'groupNavSections', 'groupNavSectionChannels']
);

// A live seat event moves the count without carrying it. A null count is
// unknown, not zero, so it stays null until a payload carries one.
export const adjustGroupMemberCount = createWriteQuery(
  'adjustGroupMemberCount',
  async (
    { groupId, delta }: { groupId: string; delta: number },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .update($groups)
      .set({ memberCount: sql`max(${$groups.memberCount} + ${delta}, 0)` })
      .where(and(eq($groups.id, groupId), isNotNull($groups.memberCount)));
  },
  ['groups']
);

export const deleteGroup = createWriteQuery(
  'deleteGroup',
  async (groupId: string, ctx: QueryCtx) => {
    return ctx.db.delete($groups).where(eq($groups.id, groupId));
  },
  ['groups', 'channels']
);

export const deleteGroupWithPins = createWriteQuery(
  'deleteGroupWithPins',
  async (groupId: string, ctx: QueryCtx) =>
    withTransactionCtx(ctx, async (txCtx) => {
      // Pins have no foreign key. Resolve them before deleting the group
      // can cascade to its channels.
      const channels = txCtx.db
        .select({ id: $channels.id })
        .from($channels)
        .where(eq($channels.groupId, groupId));
      const pins = await txCtx.db
        .delete($pins)
        .where(or(eq($pins.itemId, groupId), inArray($pins.itemId, channels)))
        .returning();
      await deleteGroup(groupId, txCtx);
      return pins;
    }),
  (_, pins) => (pins.length ? ['pins'] : [])
);

export const insertUnjoinedGroups = createWriteQuery(
  'insertUnjoinedGroups',
  async (groups: Group[], ctx: QueryCtx) => {
    if (groups.length === 0) return;
    logger.log('insertUnjoinedGroups', groups.length);

    // Foreigns can omit the whole preview, and /gangs previews omit the
    // member count. Keep omitted fields on conflict, but apply explicit nulls.
    const batches = new Map<string, { omitted: string[]; rows: Group[] }>();
    for (const group of groups) {
      const omitted = GROUP_META_COLUMNS.filter((key) => !(key in group));
      const key = omitted.join(',');
      const batch = batches.get(key);
      if (batch) {
        batch.rows.push(group);
      } else {
        batches.set(key, { omitted, rows: [group] });
      }
    }

    return withTransactionCtx(ctx, async (txCtx) => {
      for (const { omitted, rows } of batches.values()) {
        await txCtx.db
          .insert($groups)
          .values(rows)
          .onConflictDoUpdate({
            target: $groups.id,
            setWhere: eq($groups.currentUserIsMember, false),
            set: conflictUpdateSetAll($groups, omitted),
          });
      }
    });
  },
  (groups) => (groups.length ? ['groups'] : [])
);

export const getUnjoinedGroups = createReadQuery(
  'getUnjoinedGroups',
  async (ctx: QueryCtx) => {
    return ctx.db.query.groups.findMany({
      where: eq($groups.currentUserIsMember, false),
    });
  },
  ['groups']
);

export const insertFlaggedPosts = createWriteQuery(
  'insertFlaggedPosts',
  async (
    content: {
      groupId: string;
      postId: string;
      channelId: string;
      flaggedByContactId: string;
    }[],
    ctx: QueryCtx
  ) => {
    return ctx.db
      .insert($groupFlaggedPosts)
      .values(content)
      .onConflictDoNothing();
  },
  ['groupFlaggedPosts']
);

export const getFlaggedPosts = createReadQuery(
  'getFlaggedPosts',
  async (groupId: string, ctx: QueryCtx) => {
    return ctx.db.query.groupFlaggedPosts.findMany({
      where: eq($groupFlaggedPosts.groupId, groupId),
    });
  },
  ['groupFlaggedPosts']
);

export const insertContextLensRuns = createWriteQuery(
  'insertContextLensRuns',
  async (runs: ContextLensRun[], ctx: QueryCtx) => {
    if (runs.length === 0) return;
    return ctx.db
      .insert($contextLensRuns)
      .values(runs)
      .onConflictDoUpdate({
        target: [$contextLensRuns.botShip, $contextLensRuns.lensId],
        set: conflictUpdateSetAll($contextLensRuns, ['botShip', 'lensId']),
        // The owner ship stamps each record of a run as it stores it, so a
        // snapshot fetched earlier that lands after a newer record, from the
        // feed, carries an older stamp and must not undo it.
        setWhere: lte($contextLensRuns.receivedAt, sql`excluded.received_at`),
      });
  },
  (runs) => (runs.length ? ['contextLensRuns'] : [])
);

export const getContextLensRun = createReadQuery(
  'getContextLensRun',
  async (
    { botShip, lensId }: { botShip: string; lensId: string },
    ctx: QueryCtx
  ) => {
    const run = await ctx.db.query.contextLensRuns.findFirst({
      where: and(
        eq($contextLensRuns.botShip, botShip),
        eq($contextLensRuns.lensId, lensId)
      ),
    });
    // findFirst resolves to undefined on a miss; normalize to null so React
    // Query doesn't treat a not-yet-synced run as a query error.
    return run ?? null;
  },
  ['contextLensRuns']
);

export const getRecentContextLensRuns = createReadQuery(
  'getRecentContextLensRuns',
  async ({ count: limit = 50 }: { count?: number }, ctx: QueryCtx) => {
    return ctx.db.query.contextLensRuns.findMany({
      orderBy: [desc($contextLensRuns.receivedAt)],
      limit,
    });
  },
  ['contextLensRuns']
);

/**
 * The synced runs of one scheduled task, newest first. Matched the way the
 * owner ship's /v1/lens/cron scry matches them (lensRunCronJobId): by the
 * gateway's `cron.jobId`, or for runs recorded before it stamped one, by the
 * "cron job <id>" trigger preview.
 */
export const getContextLensRunsForCronJob = createReadQuery(
  'getContextLensRunsForCronJob',
  async (
    {
      botShip,
      jobId,
      since,
      limit,
    }: { botShip: string; jobId: string; since?: number; limit?: number },
    ctx: QueryCtx
  ) => {
    const field = (path: string) =>
      sql`json_extract(${$contextLensRuns.payload}, ${path})`;
    return ctx.db.query.contextLensRuns.findMany({
      where: and(
        eq($contextLensRuns.botShip, botShip),
        since === undefined
          ? undefined
          : gte($contextLensRuns.receivedAt, since),
        or(
          sql`${field('$.lens.cron.jobId')} = ${jobId}`,
          and(
            sql`${field('$.lens.cron')} IS NULL`,
            sql`${field('$.lens.runKind')} = 'cron'`,
            sql`${field('$.lens.triggerDetails.preview')} = ${`cron job ${jobId}`}`
          )
        )
      ),
      orderBy: [desc($contextLensRuns.receivedAt)],
      ...(limit === undefined ? {} : { limit }),
    });
  },
  ['contextLensRuns']
);

export const getContextLensBotShips = createReadQuery(
  'getContextLensBotShips',
  async (ctx: QueryCtx) => {
    const rows = await ctx.db
      .selectDistinct({ botShip: $contextLensRuns.botShip })
      .from($contextLensRuns);
    return rows.map((row) => preSig(row.botShip));
  },
  ['contextLensRuns']
);

export const hasContextLensBotInChat = createReadQuery(
  'hasContextLensBotInChat',
  async (
    { chatId, botShips }: { chatId: string; botShips: string[] },
    ctx: QueryCtx
  ) => {
    // Probe both ship spellings by (chat, contact) so the lookup can use
    // the membership key without normalizing every member of a large group.
    const ids = botShips.flatMap((ship) => [preSig(ship), desig(ship)]);
    const [member] = await ctx.db
      .select({ contactId: $chatMembers.contactId })
      .from($chatMembers)
      .where(
        and(
          eq($chatMembers.chatId, chatId),
          inArray($chatMembers.contactId, ids),
          joinedMember
        )
      )
      .limit(1);
    return !!member;
  },
  ['chatMembers']
);

type BucketEntryRow = typeof $bucketEntries.$inferInsert;

function toBucketEntryRow(
  channelId: string,
  entry: BucketsEntry
): BucketEntryRow {
  return {
    channelId,
    entryId: entry.id,
    parentId: entry.parentId,
    name: entry.name,
    kind: entry.kind,
    createdBy: entry.createdBy,
    createdAt: entry.createdAt,
    updatedBy: entry.updatedBy,
    updatedAt: entry.updatedAt,
    mime: entry.kind === 'file' ? entry.file.mime : null,
    size: entry.kind === 'file' ? entry.file.size : null,
    checksum: entry.kind === 'file' ? entry.file.checksum : null,
    objectKey: entry.kind === 'file' ? entry.file.objectKey : null,
    status: entry.kind === 'file' ? entry.file.status : null,
  };
}

/**
 * Replace a Bucket's manifest wholesale.
 *
 * For a snapshot, which carries the whole thing: anything not in it is gone,
 * so the entries are deleted and rewritten rather than merged.
 */
export const replaceBucketEntries = createWriteQuery(
  'replaceBucketEntries',
  async (
    {
      channelId,
      entries,
      revision,
    }: { channelId: string; entries: BucketsEntry[]; revision: number },
    ctx: QueryCtx
  ) => {
    await ctx.db
      .insert($buckets)
      .values({ channelId, revision })
      .onConflictDoUpdate({ target: $buckets.channelId, set: { revision } });
    await ctx.db
      .delete($bucketEntries)
      .where(eq($bucketEntries.channelId, channelId));
    if (entries.length === 0) return;
    await ctx.db
      .insert($bucketEntries)
      .values(entries.map((entry) => toBucketEntryRow(channelId, entry)));
  },
  ['buckets', 'bucketEntries']
);

/** Upsert one entry, from a create or an update. */
/**
 * Advance a Bucket's revision on its own.
 *
 * Entry writes carry the revision with them, but a writers-updated event
 * changes no entries — and the revision is what tells a late init summary it
 * is stale, so leaving it behind makes that summary look current.
 */
export const setBucketRevision = createWriteQuery(
  'setBucketRevision',
  async (
    { channelId, revision }: { channelId: string; revision: number },
    ctx: QueryCtx
  ) => {
    await ctx.db
      .insert($buckets)
      .values({ channelId, revision })
      .onConflictDoUpdate({ target: $buckets.channelId, set: { revision } });
  },
  ['buckets']
);

export const upsertBucketEntry = createWriteQuery(
  'upsertBucketEntry',
  async (
    {
      channelId,
      entry,
      revision,
    }: { channelId: string; entry: BucketsEntry; revision: number },
    ctx: QueryCtx
  ) => {
    const row = toBucketEntryRow(channelId, entry);
    await ctx.db
      .insert($buckets)
      .values({ channelId, revision })
      .onConflictDoUpdate({ target: $buckets.channelId, set: { revision } });
    await ctx.db
      .insert($bucketEntries)
      .values(row)
      .onConflictDoUpdate({
        target: [$bucketEntries.channelId, $bucketEntries.entryId],
        set: row,
      });
  },
  ['buckets', 'bucketEntries']
);

export const deleteBucketEntries = createWriteQuery(
  'deleteBucketEntries',
  async (
    {
      channelId,
      entryIds,
      revision,
    }: { channelId: string; entryIds: number[]; revision: number },
    ctx: QueryCtx
  ) => {
    await ctx.db
      .insert($buckets)
      .values({ channelId, revision })
      .onConflictDoUpdate({ target: $buckets.channelId, set: { revision } });
    if (entryIds.length === 0) return;
    await ctx.db
      .delete($bucketEntries)
      .where(
        and(
          eq($bucketEntries.channelId, channelId),
          inArray($bucketEntries.entryId, entryIds)
        )
      );
  },
  ['buckets', 'bucketEntries']
);

/** Forget a Bucket we no longer hold. */
export const deleteBucket = createWriteQuery(
  'deleteBucket',
  async (channelId: string, ctx: QueryCtx) => {
    await ctx.db
      .delete($bucketEntries)
      .where(eq($bucketEntries.channelId, channelId));
    // Queued, failed and active transfers go with it. Left behind, a pane
    // still mounted on the Bucket goes on showing uploads for something the
    // ship no longer holds, and rejoining in the same process resurrects
    // those rows over newly published entries.
    await ctx.db
      .delete($bucketUploads)
      .where(eq($bucketUploads.channelId, channelId));
    await ctx.db.delete($buckets).where(eq($buckets.channelId, channelId));
  },
  ['buckets', 'bucketEntries', 'bucketUploads']
);

/**
 * Put back what an optimistic channel delete took with it.
 *
 * Deleting a channel clears its Bucket's rows too, so a delete the server
 * then refuses would otherwise leave the restored channel with an empty
 * manifest and no record of the uploads that were running.
 * Existing rows win: by the time a rollback runs, the subscription may
 * already have written something newer than this snapshot.
 */
export const restoreBucket = createWriteQuery(
  'restoreBucket',
  async (
    {
      bucket,
      entries,
      uploads,
    }: {
      bucket: typeof $buckets.$inferInsert;
      entries: (typeof $bucketEntries.$inferInsert)[];
      uploads: (typeof $bucketUploads.$inferInsert)[];
    },
    ctx: QueryCtx
  ) => {
    await ctx.db.insert($buckets).values(bucket).onConflictDoNothing();
    if (entries.length) {
      await ctx.db.insert($bucketEntries).values(entries).onConflictDoNothing();
    }
    if (uploads.length) {
      await ctx.db.insert($bucketUploads).values(uploads).onConflictDoNothing();
    }
  },
  ['buckets', 'bucketEntries', 'bucketUploads']
);

export type BucketUpload = typeof $bucketUploads.$inferSelect;

export const upsertBucketUploads = createWriteQuery(
  'upsertBucketUploads',
  async (rows: (typeof $bucketUploads.$inferInsert)[], ctx: QueryCtx) =>
    batchAction(
      rows,
      async (batch) => {
        await ctx.db
          .insert($bucketUploads)
          .values(batch)
          .onConflictDoUpdate({
            target: $bucketUploads.id,
            set: conflictUpdateSetAll($bucketUploads),
          });
      },
      50
    ),
  (rows) => (rows.length ? ['bucketUploads'] : [])
);

// Match the manifest's compound key. Reading a whole Bucket per job makes
// restarting a large batch quadratic.
export const isBucketEntryReady = createReadQuery(
  'isBucketEntryReady',
  async (
    { channelId, entryId }: { channelId: string; entryId: number },
    ctx: QueryCtx
  ) => {
    const entry = await ctx.db.query.bucketEntries.findFirst({
      columns: { status: true },
      where: and(
        eq($bucketEntries.channelId, channelId),
        eq($bucketEntries.entryId, entryId)
      ),
    });
    return entry?.status === 'ready';
  },
  ['bucketEntries']
);

// Test and transition together. A stale Retry, a progress callback, or a
// delayed host answer must not revive a canceled or completed upload.
export const updateBucketUpload = createWriteQuery(
  'updateBucketUpload',
  async (
    {
      id,
      from,
      ...patch
    }: { id: string; from?: BucketUpload['state'] } & Partial<
      typeof $bucketUploads.$inferInsert
    >,
    ctx: QueryCtx
  ): Promise<BucketUpload | undefined> => {
    const [changed] = await ctx.db
      .update($bucketUploads)
      .set(patch)
      .where(
        and(eq($bucketUploads.id, id), from && eq($bucketUploads.state, from))
      )
      .returning();
    return changed;
  },
  (_, changed) => (changed ? ['bucketUploads'] : [])
);

export const deleteBucketUploads = createWriteQuery(
  'deleteBucketUploads',
  async (ids: string[], ctx: QueryCtx) =>
    batchAction(ids, async (batch) => {
      await ctx.db
        .delete($bucketUploads)
        .where(inArray($bucketUploads.id, batch));
    }),
  (ids) => (ids.length ? ['bucketUploads'] : [])
);

/**
 * Dismiss only the failures selected, still failed when the write runs.
 * Rows with work outstanding *are* the cleanup record. A crash between this
 * write and the first host call must leave their identifiers intact.
 */
export const dismissFailedBucketUploads = createWriteQuery(
  'dismissFailedBucketUploads',
  async (ids: string[], ctx: QueryCtx) => {
    const targets: BucketUpload[] = [];
    await batchAction(ids, async (batch) => {
      const selected = and(
        inArray($bucketUploads.id, batch),
        eq($bucketUploads.state, 'failed')
      );
      targets.push(
        ...(await ctx.db
          .delete($bucketUploads)
          .where(
            and(
              selected,
              isNull($bucketUploads.sessionId),
              isNull($bucketUploads.openRequestId)
            )
          )
          .returning()),
        ...(await ctx.db
          .update($bucketUploads)
          .set({ state: 'canceling', error: null })
          .where(selected)
          .returning())
      );
    });
    return targets;
  },
  (_, targets) => (targets.length ? ['bucketUploads'] : [])
);

export const getBucketUploads = createReadQuery(
  'getBucketUploads',
  async ({ channelId }: { channelId: string }, ctx: QueryCtx) => {
    return ctx.db.query.bucketUploads.findMany({
      where: eq($bucketUploads.channelId, channelId),
      orderBy: asc($bucketUploads.startedAt),
    });
  },
  ['bucketUploads']
);

/** Recovery runs across all Buckets, including ones without a mounted pane. */
export const getAllBucketUploads = createReadQuery(
  'getAllBucketUploads',
  async (_: undefined, ctx: QueryCtx) => {
    return ctx.db.query.bucketUploads.findMany({});
  },
  ['bucketUploads']
);

/** One Bucket's manifest, or null if this ship does not hold it. */
export const getBucket = createReadQuery(
  'getBucket',
  async ({ channelId }: { channelId: string }, ctx: QueryCtx) => {
    const bucket = await ctx.db.query.buckets.findFirst({
      where: eq($buckets.channelId, channelId),
    });
    if (!bucket) return null;
    const entries = await ctx.db.query.bucketEntries.findMany({
      where: eq($bucketEntries.channelId, channelId),
    });
    return { ...bucket, entries };
  },
  ['buckets', 'bucketEntries']
);

export interface BucketCounts {
  fileCount: number;
  folderCount: number;
}

// Counts every held Bucket at once, as getNotesCountsByNotebook does for
// notebooks: the channel list needs a count per Buckets channel. Only files
// that have finished uploading count -- a pending or failed entry is not a
// file anyone can open. Every Bucket we hold a manifest for gets an entry,
// zeroes included, so callers can tell an empty Bucket from one that hasn't
// arrived yet. One statement, so a snapshot's delete-then-reinsert in
// replaceBucketEntries can't land between two separate counts.
export const getBucketCountsByChannel = createReadQuery(
  'getBucketCountsByChannel',
  async (ctx: QueryCtx): Promise<Record<string, BucketCounts>> => {
    const rows = await ctx.db
      .select({
        channelId: $buckets.channelId,
        fileCount: sql<number>`${ctx.db
          .select({ value: count() })
          .from($bucketEntries)
          .where(
            and(
              eq($bucketEntries.channelId, $buckets.channelId),
              eq($bucketEntries.kind, 'file'),
              eq($bucketEntries.status, 'ready')
            )
          )}`,
        folderCount: sql<number>`${ctx.db
          .select({ value: count() })
          .from($bucketEntries)
          .where(
            and(
              eq($bucketEntries.channelId, $buckets.channelId),
              eq($bucketEntries.kind, 'folder')
            )
          )}`,
      })
      .from($buckets);

    const counts: Record<string, BucketCounts> = {};
    for (const row of rows) {
      counts[row.channelId] = {
        fileCount: row.fileCount,
        folderCount: row.folderCount,
      };
    }
    return counts;
  },
  ['buckets', 'bucketEntries']
);

export const insertChannelPerms = createWriteQuery(
  'insertChannelPerms',
  async (channelsInit: Omit<ChannelInit, 'order'>[], ctx: QueryCtx) => {
    if (!channelsInit.length) return;
    const writers = channelsInit.flatMap((chanInit) =>
      (chanInit.writers || []).map((writer) => ({
        channelId: chanInit.channelId,
        roleId: writer,
      }))
    );

    const readers = channelsInit.flatMap((chanInit) =>
      (chanInit.readers || []).map((reader) => ({
        channelId: chanInit.channelId,
        roleId: reader,
      }))
    );

    // clear out existing readers for these channels
    await ctx.db.delete($channelReaders).where(
      inArray(
        $channelReaders.channelId,
        channelsInit.map((c) => c.channelId)
      )
    );

    // insert any new readers
    if (readers.length > 0) {
      await ctx.db
        .insert($channelReaders)
        .values(readers)
        .onConflictDoUpdate({
          target: [$channelReaders.channelId, $channelReaders.roleId],
          set: conflictUpdateSetAll($channelReaders),
        });
    }

    // clear out existing writers for these channels
    await ctx.db.delete($channelWriters).where(
      inArray(
        $channelWriters.channelId,
        channelsInit.map((c) => c.channelId)
      )
    );

    // insert any new writers
    if (writers.length > 0) {
      await ctx.db
        .insert($channelWriters)
        .values(writers)
        .onConflictDoUpdate({
          target: [$channelWriters.channelId, $channelWriters.roleId],
          set: conflictUpdateSetAll($channelWriters),
        });
    }
  },
  (channels) =>
    channels.length ? ['channelWriters', 'channelReaders', 'channels'] : []
);

export const insertChannelOrder = createWriteQuery(
  'insertChannelOrder',
  async (
    channelsInit: Pick<ChannelInit, 'channelId' | 'order'>[],
    ctx: QueryCtx
  ) => {
    if (!channelsInit.length) return;
    await withTransactionCtx(ctx, (txCtx) =>
      batchAction(channelsInit, async (batch) => {
        // Init includes an order for every channel, usually an empty array.
        // Update existing rows together without creating absent channels.
        const rows = batch.map(
          ({ channelId, order }) =>
            sql`(${channelId}, ${sql.param(order, $channels.order)})`
        );
        await txCtx.db.run(sql`
          WITH orders(channel_id, value) AS (VALUES ${sql.join(rows, sql`, `)})
          UPDATE ${$channels} SET posts_order = orders.value
          FROM orders WHERE ${$channels.id} = orders.channel_id
            AND ${$channels.order} IS NOT orders.value
        `);
      })
    );
  },
  (channels) => (channels.length ? ['channels'] : [])
);

export const getChannelHasBotPost = createReadQuery(
  'getChannelHasBotPost',
  async (
    { channelId, authorId }: { channelId: string; authorId: string },
    ctx: QueryCtx
  ) => {
    const post = await ctx.db.query.posts.findFirst({
      where: and(
        eq($posts.channelId, channelId),
        eq($posts.authorId, authorId),
        eq($posts.isBot, true)
      ),
      columns: { id: true },
    });
    return !!post;
  },
  ['posts']
);

type ThreadQuery = { channelId: string; parentId: string };

function repliesInThread({ channelId, parentId }: ThreadQuery) {
  return and(eq($posts.parentId, parentId), eq($posts.channelId, channelId));
}

// Content-free, unjoined read for thread sync diagnostics. This reads SQLite
// directly so it can detect a stale React Query result without refreshing it.
export const getThreadPostDiagnostics = createReadQuery(
  'getThreadPostDiagnostics',
  (thread: ThreadQuery, ctx: QueryCtx) =>
    ctx.db.query.posts.findMany({
      where: repliesInThread(thread),
      columns: { id: true, isDeleted: true, deliveryStatus: true },
    }),
  ['posts']
);

export const getThreadPosts = createReadQuery(
  'getThreadPosts',
  (thread: ThreadQuery, ctx: QueryCtx) => {
    return ctx.db.query.posts.findMany({
      where: repliesInThread(thread),
      with: {
        author: true,
        reactions: {
          with: {
            contact: true,
          },
        },
      },
      orderBy: [desc($posts.receivedAt)],
    });
  },
  ['posts']
);

export const getThreadUnreadState = createReadQuery(
  'getThreadUnreadState',
  async (
    { parentId, channelId }: { parentId: string; channelId?: string },
    ctx: QueryCtx
  ) => {
    if (!parentId) return null;

    // note thread ids are small decimals that repeat across notebooks, so
    // callers that know the channel should pin it to avoid collisions
    const unread = await ctx.db.query.threadUnreads.findFirst({
      where: channelId
        ? and(
            eq($threadUnreads.threadId, parentId),
            eq($threadUnreads.channelId, channelId)
          )
        : eq($threadUnreads.threadId, parentId),
    });
    return unread ?? null;
  },
  ['threadUnreads']
);

export const getAllGroupRoles = createReadQuery(
  'getGroupRoles',
  async (ctx: QueryCtx) => {
    return ctx.db.query.groupRoles.findMany();
  },
  ['groupRoles']
);

export const getChatMember = createReadQuery(
  'getChatMember',
  async (
    { chatId, contactId }: { chatId: string; contactId: string },
    ctx: QueryCtx
  ) => {
    return ctx.db.query.chatMembers
      .findFirst({
        where: and(
          eq($chatMembers.chatId, chatId),
          eq($chatMembers.contactId, contactId)
        ),
        with: {
          roles: true,
        },
      })
      .then(returnNullIfUndefined);
  },
  ['chatMembers', 'chatMemberGroupRoles']
);

export const getJoinedGroupSeats = createReadQuery(
  'getJoinedGroupSeats',
  async ({ contactIds }: { contactIds: string[] }, ctx: QueryCtx) => {
    if (contactIds.length === 0) return [];
    return ctx.db
      .select({
        groupId: $chatMembers.chatId,
        contactId: $chatMembers.contactId,
        // When the group's full roster was last fetched (see syncGroup).
        syncedAt: $groups.syncedAt,
      })
      .from($chatMembers)
      .leftJoin($groups, eq($groups.id, $chatMembers.chatId))
      .where(
        and(
          eq($chatMembers.membershipType, 'group'),
          joinedMember,
          inArray($chatMembers.contactId, contactIds)
        )
      );
  },
  ['chatMembers', 'groups']
);

// A member's roles in every group, and below, every channel's writer and
// reader roles. Together they answer where that member may post (see
// useCanWrite, and notesPermissionsCompat for notebooks) for a whole list of
// channels at once, without loading each one's relations.
export const getMemberGroupRoles = createReadQuery(
  'getMemberGroupRoles',
  async ({ contactId }: { contactId: string }, ctx: QueryCtx) => {
    return ctx.db
      .select({
        groupId: $chatMemberGroupRoles.groupId,
        roleId: $chatMemberGroupRoles.roleId,
      })
      .from($chatMemberGroupRoles)
      .where(eq($chatMemberGroupRoles.contactId, contactId));
  },
  ['chatMemberGroupRoles']
);

// Only channels that restrict writing have rows here.
export const getChannelWriterRoles = createReadQuery(
  'getChannelWriterRoles',
  async (ctx: QueryCtx) => {
    return ctx.db
      .select({
        channelId: $channelWriters.channelId,
        roleId: $channelWriters.roleId,
      })
      .from($channelWriters);
  },
  ['channelWriters']
);

// Only channels that restrict reading have rows here.
export const getChannelReaderRoles = createReadQuery(
  'getChannelReaderRoles',
  async (ctx: QueryCtx) => {
    return ctx.db
      .select({
        channelId: $channelReaders.channelId,
        roleId: $channelReaders.roleId,
      })
      .from($channelReaders);
  },
  ['channelReaders']
);

export const addChatMembers = createWriteQuery(
  'addChatMembers',
  async (
    {
      chatId,
      contactIds,
      type,
      joinStatus,
    }: {
      chatId: string;
      contactIds: string[];
      type: 'group' | 'channel';
      joinStatus: 'invited' | 'joined';
    },
    ctx: QueryCtx
  ) => {
    return withTransactionCtx(ctx, (txCtx) => {
      return txCtx.db
        .insert($chatMembers)
        .values(
          contactIds.map((contactId) => ({
            chatId,
            contactId,
            membershipType: type,
            status: joinStatus,
          }))
        )
        .onConflictDoUpdate({
          target: [$chatMembers.chatId, $chatMembers.contactId],
          set: {
            status: joinStatus as 'invited' | 'joined',
            // A re-invite is an optimistic send again until it appears on the ship.
            ...(joinStatus === 'invited' ? { joinedAt: null } : {}),
          },
        });
    });
  },
  ['chatMembers', 'groups']
);

export const addGroupInvites = createWriteQuery(
  'addGroupInvites',
  async (invites: { groupId: string; contactIds: string[] }, ctx: QueryCtx) => {
    if (invites.contactIds.length === 0) return;
    return ctx.db
      .insert($groupMemberInvites)
      .values(
        invites.contactIds.map((contactId) => ({
          groupId: invites.groupId,
          contactId,
        }))
      )
      .onConflictDoNothing();
  },
  ({ contactIds }) => (contactIds.length ? ['groupMemberInvites'] : [])
);

export const getGroupInvites = createReadQuery(
  'getGroupInvites',
  async (groupId: string, ctx: QueryCtx) => {
    return ctx.db.query.groupMemberInvites.findMany({
      where: eq($groupMemberInvites.groupId, groupId),
    });
  },
  ['groupMemberInvites']
);

export const deleteGroupInvites = createWriteQuery(
  'deleteGroupInvites',
  async (invites: { groupId: string; contactIds: string[] }, ctx: QueryCtx) => {
    return ctx.db
      .delete($groupMemberInvites)
      .where(
        and(
          eq($groupMemberInvites.groupId, invites.groupId),
          inArray($groupMemberInvites.contactId, invites.contactIds)
        )
      );
  },
  ['groupMemberInvites']
);

export const insertGroupJoinRequests = createWriteQuery(
  'insertGroupJoinRequests',
  async (requests: GroupJoinRequest[], ctx: QueryCtx) => {
    if (requests.length === 0) return;
    return ctx.db
      .insert($groupJoinRequests)
      .values(requests)
      .onConflictDoUpdate({
        target: [$groupJoinRequests.groupId, $groupJoinRequests.contactId],
        set: conflictUpdateSetAll($groupJoinRequests),
      });
  },
  (requests) => (requests.length ? ['groupJoinRequests'] : [])
);

export const getGroupJoinRequests = createReadQuery(
  'getGroupJoinRequests',
  async (groupId: string, ctx: QueryCtx) => {
    return ctx.db.query.groupJoinRequests.findMany({
      where: eq($groupJoinRequests.groupId, groupId),
    });
  },
  ['groupJoinRequests']
);

export const deleteGroupJoinRequests = createWriteQuery(
  'deleteGroupJoinRequests',
  async (
    requests: { groupId: string; contactIds: string[] },
    ctx: QueryCtx
  ) => {
    if (requests.contactIds.length === 0) return;
    return ctx.db
      .delete($groupJoinRequests)
      .where(
        and(
          eq($groupJoinRequests.groupId, requests.groupId),
          inArray($groupJoinRequests.contactId, requests.contactIds)
        )
      );
  },
  ({ contactIds }) => (contactIds.length ? ['groupJoinRequests'] : [])
);

export const addGroupMemberBans = createWriteQuery(
  'addGroupMemberBans',
  async (bans: { groupId: string; contactIds: string[] }, ctx: QueryCtx) => {
    if (bans.contactIds.length === 0) return;
    return ctx.db
      .insert($groupMemberBans)
      .values(
        bans.contactIds.map((contactId) => ({
          groupId: bans.groupId,
          contactId,
        }))
      )
      .onConflictDoNothing();
  },
  ({ contactIds }) => (contactIds.length ? ['groupMemberBans'] : [])
);

export const getGroupMemberBans = createReadQuery(
  'getGroupMemberBans',
  async (groupId: string, ctx: QueryCtx) => {
    return ctx.db.query.groupMemberBans.findMany({
      where: eq($groupMemberBans.groupId, groupId),
    });
  },
  ['groupMemberBans']
);

export const deleteGroupMemberBans = createWriteQuery(
  'deleteGroupMemberBans',
  async (bans: { groupId: string; contactIds: string[] }, ctx: QueryCtx) => {
    if (bans.contactIds.length === 0) return;
    return ctx.db
      .delete($groupMemberBans)
      .where(
        and(
          eq($groupMemberBans.groupId, bans.groupId),
          inArray($groupMemberBans.contactId, bans.contactIds)
        )
      );
  },
  ({ contactIds }) => (contactIds.length ? ['groupMemberBans'] : [])
);

export const addGroupRankBans = createWriteQuery(
  'addGroupRankBans',
  async (bans: { groupId: string; ranks: Rank[] }, ctx: QueryCtx) => {
    if (bans.ranks.length === 0) return;
    return ctx.db
      .insert($groupRankBans)
      .values(
        bans.ranks.map((rank) => ({
          groupId: bans.groupId,
          rankId: rank,
        }))
      )
      .onConflictDoNothing();
  },
  ({ ranks }) => (ranks.length ? ['groupRankBans'] : [])
);

export const getGroupRankBans = createReadQuery(
  'getGroupRankBans',
  async (groupId: string, ctx: QueryCtx) => {
    return ctx.db.query.groupRankBans.findMany({
      where: eq($groupRankBans.groupId, groupId),
    });
  },
  ['groupRankBans']
);

export const deleteGroupRankBans = createWriteQuery(
  'deleteGroupRankBans',
  async (bans: { groupId: string; ranks: Rank[] }, ctx: QueryCtx) => {
    if (bans.ranks.length === 0) return;
    return ctx.db
      .delete($groupRankBans)
      .where(
        and(
          eq($groupRankBans.groupId, bans.groupId),
          inArray($groupRankBans.rankId, bans.ranks)
        )
      );
  },
  ({ ranks }) => (ranks.length ? ['groupRankBans'] : [])
);

export const addChatMembersToRoles = createWriteQuery(
  'addChatMembersToRoles',
  async (
    {
      groupId,
      contactIds,
      roleIds,
    }: {
      groupId: string;
      contactIds: string[];
      roleIds: string[];
    },
    ctx: QueryCtx
  ) => {
    if (contactIds.length === 0 || roleIds.length === 0) return;
    return ctx.db
      .insert($chatMemberGroupRoles)
      .values(
        contactIds.flatMap((contactId) =>
          roleIds.map((roleId) => ({
            groupId,
            contactId,
            roleId,
          }))
        )
      )
      .onConflictDoNothing({
        target: [
          $chatMemberGroupRoles.groupId,
          $chatMemberGroupRoles.contactId,
          $chatMemberGroupRoles.roleId,
        ],
      });
  },
  ({ contactIds, roleIds }) =>
    contactIds.length && roleIds.length
      ? ['chatMembers', 'chatMemberGroupRoles']
      : []
);

export const removeChatMembersFromRoles = createWriteQuery(
  'removeChatMembersFromRoles',
  async (
    {
      groupId,
      contactIds,
      roleIds,
    }: {
      groupId: string;
      contactIds: string[];
      roleIds: string[];
    },
    ctx: QueryCtx
  ) => {
    if (contactIds.length === 0 || roleIds.length === 0) return;
    return ctx.db
      .delete($chatMemberGroupRoles)
      .where(
        and(
          eq($chatMemberGroupRoles.groupId, groupId),
          inArray($chatMemberGroupRoles.contactId, contactIds),
          inArray($chatMemberGroupRoles.roleId, roleIds)
        )
      );
  },
  ({ contactIds, roleIds }) =>
    contactIds.length && roleIds.length ? ['chatMemberGroupRoles'] : []
);

export const removeChatMembers = createWriteQuery(
  'removeChatMembers',
  async (
    {
      chatId,
      contactIds,
      onlyInvited,
    }: { chatId: string; contactIds: string[]; onlyInvited?: boolean },
    ctx: QueryCtx
  ) => {
    if (contactIds.length === 0) return;
    return ctx.db
      .delete($chatMembers)
      .where(
        and(
          eq($chatMembers.chatId, chatId),
          inArray($chatMembers.contactId, contactIds),
          onlyInvited ? eq($chatMembers.status, 'invited') : undefined
        )
      );
  },
  ({ contactIds }) => (contactIds.length ? ['chatMembers', 'groups'] : [])
);

// Stores the members of one roster page. A page carries every role each of
// its members holds, so their stored roles are replaced, not added to.
export const insertGroupMembersPage = createWriteQuery(
  'insertGroupMembersPage',
  async (
    { groupId, members }: { groupId: string; members: ChatMember[] },
    ctx: QueryCtx
  ) => {
    if (members.length === 0) return;
    return withTransactionCtx(ctx, async (txCtx) => {
      await insertMembers({ members }, txCtx);
      await txCtx.db.delete($chatMemberGroupRoles).where(
        and(
          eq($chatMemberGroupRoles.groupId, groupId),
          inArray(
            $chatMemberGroupRoles.contactId,
            members.map((member) => member.contactId)
          )
        )
      );
      // like insertGroups, skip roles the group doesn't define
      const roleIds = new Set(
        (
          await txCtx.db
            .select({ id: $groupRoles.id })
            .from($groupRoles)
            .where(eq($groupRoles.groupId, groupId))
        ).map((role) => role.id)
      );
      const memberRoles = members.flatMap((member) =>
        (member.roles ?? [])
          .filter((role) => roleIds.has(role.roleId))
          .map((role) => ({
            groupId,
            contactId: member.contactId,
            roleId: role.roleId,
          }))
      );
      if (memberRoles.length) {
        await txCtx.db
          .insert($chatMemberGroupRoles)
          .values(memberRoles)
          .onConflictDoNothing();
      }
    });
  },
  ({ members }) =>
    members.length ? ['groups', 'chatMembers', 'chatMemberGroupRoles'] : []
);

// Checking whether a group needs a sync must not hydrate its roster.
export const getGroupSyncState = createReadQuery(
  'getGroupSyncState',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    return ctx.db.query.groups.findFirst({
      where: eq($groups.id, groupId),
      columns: { memberCount: true, syncedAt: true },
    });
  },
  ['groups']
);

// Every stored role assignment in a group.
export const getGroupMemberRoles = createReadQuery(
  'getGroupMemberRoles',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    return ctx.db
      .select({
        contactId: $chatMemberGroupRoles.contactId,
        roleId: $chatMemberGroupRoles.roleId,
      })
      .from($chatMemberGroupRoles)
      .where(eq($chatMemberGroupRoles.groupId, groupId));
  },
  ['chatMemberGroupRoles']
);

export const getGroupMemberIds = createReadQuery(
  'getGroupMemberIds',
  async (
    // seatedOnly leaves out invited ships, which hold no seat yet
    { groupId, seatedOnly }: { groupId: string; seatedOnly?: boolean },
    ctx: QueryCtx
  ) => {
    const rows = await ctx.db
      .select({ contactId: $chatMembers.contactId })
      .from($chatMembers)
      .where(
        and(
          eq($chatMembers.chatId, groupId),
          eq($chatMembers.membershipType, 'group'),
          seatedOnly ? joinedMember : undefined
        )
      );
    return rows.map((row) => row.contactId);
  },
  ['chatMembers']
);

// insertGroups only upserts members, so a seat removed while this client
// wasn't listening (a kick or leave during a long offline stretch) is never
// deleted. Given a group's full roster (`keepIds`), drop the stored seats it
// omits. Only `candidateIds` — seats stored before the roster was requested —
// can go, so a seat added by a live event in the meantime survives. Init and
// changes truncate large groups' seats, so only pass a full per-group fetch.
export const deleteAbsentGroupMembers = createWriteQuery(
  'deleteAbsentGroupMembers',
  async (
    {
      groupId,
      keepIds,
      candidateIds,
    }: { groupId: string; keepIds: string[]; candidateIds: string[] },
    ctx: QueryCtx
  ) => {
    const keep = new Set(keepIds);
    const absent = candidateIds.filter((contactId) => !keep.has(contactId));
    const batchSize = 200;
    for (let i = 0; i < absent.length; i += batchSize) {
      await ctx.db
        .delete($chatMembers)
        .where(
          and(
            eq($chatMembers.chatId, groupId),
            eq($chatMembers.membershipType, 'group'),
            inArray($chatMembers.contactId, absent.slice(i, i + batchSize))
          )
        );
    }
  },
  ['chatMembers', 'groups']
);

export const getNotifyingUnreadSourceCount = createReadQuery(
  'getNotifyingUnreadSourceCount',
  async (ctx: QueryCtx) => {
    const channelCountResult = await ctx.db
      .select({ count: count() })
      .from($channelUnreads)
      .where(eq($channelUnreads.notify, true));

    const groupCountResult = await ctx.db
      .select({ count: count() })
      .from($groupUnreads)
      .where(eq($groupUnreads.notify, true));
    const threadCountResult = await ctx.db
      .select({ count: count() })
      .from($threadUnreads)
      .where(eq($threadUnreads.notify, true));

    // Each query returns one aggregate row; sum the row counts.
    return (
      (channelCountResult[0]?.count ?? 0) +
      (groupCountResult[0]?.count ?? 0) +
      (threadCountResult[0]?.count ?? 0)
    );
  },
  ['channelUnreads', 'groupUnreads', 'threadUnreads']
);

function threadUnreadActivityPredicate() {
  return or(ne($threadUnreads.count, 0), eq($threadUnreads.notify, true));
}

async function hasNotifyingThreadUnreadByChannel(
  ctx: QueryCtx,
  channelId: string
) {
  const result = await ctx.db
    .select({ channelId: $threadUnreads.channelId })
    .from($threadUnreads)
    .where(
      and(
        eq($threadUnreads.channelId, channelId),
        eq($threadUnreads.notify, true)
      )
    )
    .limit(1);

  return result.length > 0;
}

async function getNotifyingChildChannelCountByGroup(
  ctx: QueryCtx,
  groupId: string
) {
  const channelResult = await ctx.db
    .select({ channelId: $channelUnreads.channelId })
    .from($channelUnreads)
    .innerJoin($channels, eq($channelUnreads.channelId, $channels.id))
    .where(
      and(eq($channels.groupId, groupId), eq($channelUnreads.notify, true))
    );

  const threadResult = await ctx.db
    .selectDistinct({ channelId: $threadUnreads.channelId })
    .from($threadUnreads)
    .innerJoin($channels, eq($threadUnreads.channelId, $channels.id))
    .where(
      and(eq($channels.groupId, groupId), eq($threadUnreads.notify, true))
    );

  return new Set(
    [...channelResult, ...threadResult].map((row) => row.channelId)
  ).size;
}

export interface GetUnreadsOptions {
  orderBy?: 'updatedAt';
  includeFullyRead?: boolean;
  type?: ChannelUnread['type'];
}

export const getUnreads = createReadQuery(
  'getUnreads',
  async (
    { orderBy = 'updatedAt', includeFullyRead = true, type }: GetUnreadsOptions,
    ctx: QueryCtx
  ) => {
    return ctx.db.query.channelUnreads.findMany({
      where: and(
        type ? eq($channelUnreads.type, type) : undefined,
        includeFullyRead ? undefined : gt($channelUnreads.count, 0)
      ),
      orderBy:
        orderBy === 'updatedAt' ? desc($channelUnreads.updatedAt) : undefined,
    });
  },
  ['channelUnreads']
);

export type ChannelVolume = {
  channelId: string;
  isMuted?: boolean;
  isNoisy?: boolean;
};

export const setVolumes = createWriteQuery(
  'setVolumes',
  async (
    {
      volumes,
      deleteOthers,
    }: { volumes: VolumeSettings[]; deleteOthers?: boolean },
    ctx: QueryCtx
  ) => {
    if (!volumes.length) return false;
    const updated = await ctx.db
      .insert($volumeSettings)
      .values(volumes)
      .onConflictDoUpdate({
        target: $volumeSettings.itemId,
        ...conflictUpdateIfChanged($volumeSettings),
      })
      .returning(changeMarker)
      .get();

    if (!deleteOthers) return !!updated;
    const removed = await ctx.db
      .delete($volumeSettings)
      .where(
        notInArray(
          $volumeSettings.itemId,
          volumes.map((v) => v.itemId)
        )
      )
      .returning(changeMarker)
      .get();
    return !!(updated || removed);
  },
  (_, changed) => (changed ? ['volumeSettings'] : [])
);

export const removeVolumeLevels = createWriteQuery(
  'removeVolumeLevel',
  async ({ itemIds }: { itemIds: string[] }, ctx: QueryCtx) => {
    return ctx.db
      .delete($volumeSettings)
      .where(inArray($volumeSettings.itemId, itemIds))
      .returning(changeMarker)
      .get();
  },
  (_, removed) => (removed ? ['volumeSettings'] : [])
);

export const getVolumeSetting = createReadQuery(
  'getVolume',
  (itemId: string, ctx: QueryCtx) => {
    return ctx.db.query.volumeSettings.findFirst({
      where: eq($volumeSettings.itemId, itemId),
    });
  },
  ['volumeSettings']
);

export const getGroupVolumeSetting = createReadQuery(
  'getGroupVolumeSetting',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    const groupSetting = await ctx.db.query.volumeSettings.findFirst({
      where: and(
        eq($volumeSettings.itemId, groupId),
        eq($volumeSettings.itemType, 'group')
      ),
    });

    // if we have a group level, return it
    if (groupSetting) {
      return groupSetting.level;
    }

    // otherwise, fallback to base
    const baseSetting = await ctx.db.query.volumeSettings.findFirst({
      where: and(eq($volumeSettings.itemType, 'base')),
    });
    return baseSetting?.level ?? 'medium';
  },
  ['volumeSettings']
);

export const getChannelVolumeSetting = createReadQuery(
  'getChannelVolumeSetting',
  async ({ channelId }: { channelId: string }, ctx: QueryCtx) => {
    const channelSetting = await ctx.db.query.volumeSettings.findFirst({
      where: and(
        eq($volumeSettings.itemId, channelId),
        eq($volumeSettings.itemType, 'channel')
      ),
    });

    // if we have a channel level, return it
    if (channelSetting) {
      return channelSetting.level;
    }

    // if it's a group channel, check the group volume
    // TODO: right now, this is only called for dm channels

    // otherwise, fallback to base
    const baseSetting = await ctx.db.query.volumeSettings.findFirst({
      where: and(eq($volumeSettings.itemType, 'base')),
    });
    return baseSetting?.level ?? 'medium';
  },
  ['volumeSettings']
);

export const getVolumeExceptions = createReadQuery(
  'getVolumeExceptions',
  async (ctx: QueryCtx) => {
    const exceptions = await ctx.db.query.volumeSettings.findMany({
      where: or(
        eq($volumeSettings.itemType, 'group'),
        eq($volumeSettings.itemType, 'channel')
      ),
    });

    const groupIds = [];
    const channelIds = [];
    for (const exception of exceptions) {
      if (exception.itemType === 'group') {
        groupIds.push(exception.itemId);
      }
      if (exception.itemType === 'channel') {
        channelIds.push(exception.itemId);
      }
    }

    let channels: Channel[] = [];
    if (channelIds.length) {
      channels = await ctx.db.query.channels.findMany({
        where: inArray($channels.id, channelIds),
        with: {
          group: true,
          volumeSettings: true,
        },
      });
    }

    let groups: Group[] = [];
    if (groupIds.length) {
      groups = await ctx.db.query.groups.findMany({
        where: inArray($groups.id, groupIds),
        with: {
          volumeSettings: true,
        },
      });
    }

    return { channels, groups };
  },
  ['volumeSettings']
);

export const clearVolumeSetting = createWriteQuery(
  'clearVolumeSettings',
  (itemId: string, ctx: QueryCtx) => {
    return ctx.db
      .delete($volumeSettings)
      .where(eq($volumeSettings.itemId, itemId));
  },
  ['volumeSettings']
);

export const getChannelUnread = createReadQuery(
  'getChannelUnread',
  async ({ channelId }: { channelId: string }, ctx: QueryCtx) => {
    if (!channelId) return Promise.resolve(null);
    return ctx.db.query.channelUnreads.findFirst({
      where: and(eq($channelUnreads.channelId, channelId)),
    });
  },
  ['channelUnreads']
);

export const getNotifyingChannelUnreadsByGroup = createReadQuery(
  'getNotifyingChannelUnreadsByGroup',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    return ctx.db
      .select(getTableColumns($channelUnreads))
      .from($channelUnreads)
      .innerJoin($channels, eq($channelUnreads.channelId, $channels.id))
      .where(
        and(eq($channels.groupId, groupId), eq($channelUnreads.notify, true))
      );
  },
  ['channelUnreads', 'channels']
);

export const getGroupUnread = createReadQuery(
  'getGroupUnread',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    if (!groupId) return Promise.resolve(null);
    return (
      (await ctx.db.query.groupUnreads.findFirst({
        where: and(eq($groupUnreads.groupId, groupId)),
      })) ?? null
    );
  },
  ['groupUnreads']
);

export const getGroupWithUnread = createReadQuery(
  'getGroupWithUnread',
  async (groupId: string, ctx: QueryCtx) =>
    ctx.db.query.groups.findFirst({
      where: eq($groups.id, groupId),
      with: { unread: true },
    }),
  ['groups', 'groupUnreads']
);

export const getBaseUnread = createReadQuery(
  'getBaseUnread',
  async (ctx: QueryCtx) => {
    return (
      (await ctx.db.query.baseUnreads.findFirst({
        where: eq($baseUnreads.id, BASE_UNREADS_SINGLETON_KEY),
      })) ?? null
    );
  },
  ['baseUnreads']
);

export const getThreadActivity = createReadQuery(
  'getThreadActivity',
  async (
    { channelId, postId }: { channelId: string; postId: string },
    ctx: QueryCtx
  ) => {
    return ctx.db.query.threadUnreads.findFirst({
      where: and(
        eq($threadUnreads.channelId, channelId),
        eq($threadUnreads.threadId, postId)
      ),
    });
  },
  ['channelUnreads', 'threadUnreads']
);

// Navigation restores before the API client has a user. Init can leave the
// workspace and its channels cached after marking the membership inactive.
export const workspaceTargetsExist = createReadQuery(
  'workspaceTargetsExist',
  async (
    { channelIds, groupIds }: { channelIds: string[]; groupIds: string[] },
    ctx: QueryCtx
  ) => {
    const channels = ctx.db
      .select({ id: $channels.id })
      .from($channels)
      .innerJoin($groups, eq($groups.id, $channels.groupId))
      .where(
        and(
          inArray($channels.id, channelIds),
          eq($groups.currentUserIsMember, true)
        )
      );
    const groups = ctx.db
      .select({ id: $groups.id })
      .from($groups)
      .where(
        and(
          inArray($groups.id, groupIds),
          eq($groups.currentUserIsMember, true)
        )
      );
    const found = await channels.unionAll(groups);
    return found.length === channelIds.length + groupIds.length;
  },
  ['channels', 'groups']
);

export const getChannel = createReadQuery(
  'getChannel',
  async (
    {
      id,
      includeMembers,
      includeWriters,
    }: { id: string; includeMembers?: boolean; includeWriters?: boolean },
    ctx: QueryCtx
  ) => {
    return ctx.db.query.channels
      .findFirst({
        where: eq($channels.id, id),
        with: {
          ...(includeMembers ? { members: { with: { contact: true } } } : {}),
          ...(includeWriters ? { writerRoles: true } : {}),
        },
      })
      .then(returnNullIfUndefined);
  },
  ['channels']
);

/**
 * The dm rows the server is expected to know about: pending rows (a dm the
 * user opened but hasn't messaged) are excluded, since the server has never
 * seen them.
 */
export const getDmChannelIds = createReadQuery(
  'getDmChannelIds',
  async (ctx: QueryCtx): Promise<string[]> => {
    const rows = await ctx.db.query.channels.findMany({
      where: and(
        inArray($channels.type, ['dm', 'groupDm']),
        // null is the common case: the flag is only ever set on local rows
        or(
          isNull($channels.isPendingChannel),
          eq($channels.isPendingChannel, false)
        )
      ),
      columns: { id: true },
    });
    return rows.map((row) => row.id);
  },
  ['channels']
);

/**
 * The backend's dm list is authoritative: a dm or group dm we have locally
 * but the backend no longer lists was left, declined, or archived while we
 * weren't subscribed.
 *
 * Only rows in `candidateIds` can go. Callers capture that set (via
 * getDmChannelIds, which already leaves out pending rows) before they fetch
 * the snapshot, so a row a live fact inserted while the fetch was in flight,
 * or a pending dm that got its first message during it, is never mistaken for
 * one the snapshot omitted. A dm whose first message is still unsent is
 * exempt as well.
 */
export const deleteAbsentDmChannels = createWriteQuery(
  'deleteAbsentDmChannels',
  async (
    { keepIds, candidateIds }: { keepIds: string[]; candidateIds: string[] },
    ctx: QueryCtx
  ): Promise<string[]> => {
    const keep = new Set(keepIds);
    const absent = candidateIds.filter((id) => !keep.has(id));
    if (!absent.length) {
      return [];
    }
    const local = await ctx.db.query.channels.findMany({
      where: and(
        inArray($channels.id, absent),
        inArray($channels.type, ['dm', 'groupDm'])
      ),
      columns: { id: true },
    });
    if (!local.length) {
      return [];
    }
    const unsent = await ctx.db.query.posts.findMany({
      where: and(
        inArray(
          $posts.channelId,
          local.map((c) => c.id)
        ),
        inArray($posts.deliveryStatus, ['enqueued', 'pending', 'failed'])
      ),
      columns: { channelId: true },
    });
    const unsentChannelIds = new Set(unsent.map((p) => p.channelId));
    const toDelete = local
      .map((c) => c.id)
      .filter((id) => !unsentChannelIds.has(id));
    if (toDelete.length) {
      logger.log('deleteAbsentDmChannels', toDelete);
      await deleteChannels(toDelete, ctx);
    }
    return toDelete;
  },
  ['channels', 'posts', 'chatMembers']
);

export const getMultiDm = createReadQuery(
  'getMultiDm',
  async (memberIds: string[], ctx: QueryCtx) => {
    // Membership is unique per (chat, contact). These chats include every
    // participant, but may also include others who must not see this DM.
    const candidates = ctx.db
      .select({ chatId: $chatMembers.chatId })
      .from($chatMembers)
      .where(inArray($chatMembers.contactId, memberIds))
      .groupBy($chatMembers.chatId)
      .having(eq(count(), memberIds.length));
    const dms = await ctx.db.query.channels.findMany({
      where: and(
        eq($channels.type, 'groupDm'),
        inArray($channels.id, candidates)
      ),
      with: { members: true },
    });
    return dms.find((dm) => dm.members.length === memberIds.length);
  },
  ['channels', 'chatMembers']
);

export const getSingleDm = createReadQuery(
  'getSingleDm',
  async (id: string, ctx: QueryCtx) => {
    return ctx.db.query.channels.findFirst({
      where: and(eq($channels.id, id), eq($channels.type, 'dm')),
      with: { members: true },
    });
  },
  ['channels', 'chatMembers']
);

export const getPostActionChannel = createReadQuery(
  'getPostActionChannel',
  async (id: string, ctx: QueryCtx) => {
    return ctx.db.query.channels.findFirst({
      where: eq($channels.id, id),
      columns: {
        id: true,
        type: true,
        groupId: true,
        contactId: true,
        isPendingChannel: true,
      },
      with: {
        contact: { columns: { id: true, botInfo: true, botLiveness: true } },
        group: {
          columns: { id: true, privacy: true },
          // getModelAnalytics only distinguishes single and multi-topic
          // groups. Match getGroup's joined channels without its roster.
          with: {
            channels: {
              where: eq($channels.currentUserIsMember, true),
              columns: { id: true },
              limit: 2,
            },
          },
        },
      },
    });
  },
  ['channels', 'groups', 'contacts']
);

export const getChannelWithRelations = createReadQuery(
  'getChannelWithRelations',
  async ({ id }: { id: string }, ctx: QueryCtx): Promise<Channel | null> => {
    const result = await ctx.db.query.channels.findFirst({
      where: eq($channels.id, id),
      with: {
        lastPost: true,
        members: {
          with: {
            contact: true,
          },
        },
        volumeSettings: true,
        pin: true,
        unread: true,
        group: true,
        contact: true,
        writerRoles: {
          with: {
            role: true,
          },
        },
        readerRoles: {
          with: {
            role: true,
          },
        },
      },
    });
    return returnNullIfUndefined(result);
  },
  [
    'channels',
    'volumeSettings',
    'pins',
    'groups',
    'contacts',
    'channelUnreads',
    'channelWriters',
    'channelReaders',
  ]
);

async function insertChannelsInternal(channels: Channel[], ctx: QueryCtx) {
  if (channels.length === 0) {
    return;
  }

  logger.log(
    'insertChannelsInternal',
    channels.length,
    channels.map((c) => c.id)
  );

  const batchSize = 200;
  for (let i = 0; i < channels.length; i += batchSize) {
    const batch = channels.slice(i, i + batchSize);
    if (batch.length === 0) {
      continue;
    }

    await ctx.db
      .insert($channels)
      .values(batch)
      .onConflictDoUpdate({
        target: $channels.id,
        set: conflictUpdateSetAll($channels, [
          'lastPostId',
          'lastPostAt',
          'lastPostSequenceNum',
          'currentUserIsMember',
        ]),
      });
  }

  for (const channel of channels) {
    logger.log('insertChannels: members', channel.id, channel.members);
    if (channel.members && channel.members.length > 0) {
      await ctx.db
        .delete($chatMembers)
        .where(eq($chatMembers.chatId, channel.id));
      await insertMembers({ members: channel.members }, ctx);
    }
  }
  await setLastPosts(
    null,
    ctx,
    channels.map((c) => c.id)
  );
}

export const insertChannels = createWriteQuery(
  'insertChannels',
  async (channels: Channel[], ctx: QueryCtx) => {
    if (channels.length === 0) {
      return;
    }

    logger.log(
      'insertChannels',
      channels.length,
      channels.map((c) => c.id),
      'skipTransaction'
    );

    return withTransactionCtx(ctx, async (txCtx) => {
      await insertChannelsInternal(channels, txCtx);
    });
  },
  (channels) => (channels.length ? ['channels', 'posts', 'groups'] : [])
);

export const updateChannel = createWriteQuery(
  'updateChannel',
  async (update: Partial<Channel> & { id: string }, ctx: QueryCtx) => {
    logger.log('updateChannel', update.id, update);

    return withTransactionCtx(ctx, async (txCtx) => {
      if (update.writerRoles || update.readerRoles) {
        let writers = update.writerRoles?.map((role) => role.roleId as string);
        let readers = update.readerRoles?.map((role) => role.roleId as string);

        // If we only have one type of roles, get the existing roles for the other type
        if (update.writerRoles && !update.readerRoles) {
          // Only updating writers, preserve existing readers
          const existingReaders = await txCtx.db.query.channelReaders.findMany({
            where: eq($channelReaders.channelId, update.id),
          });
          readers = existingReaders.map((r) => r.roleId);
        } else if (update.readerRoles && !update.writerRoles) {
          // Only updating readers, preserve existing writers
          const existingWriters = await txCtx.db.query.channelWriters.findMany({
            where: eq($channelWriters.channelId, update.id),
          });
          writers = existingWriters.map((w) => w.roleId);
        }

        await insertChannelPerms(
          [
            {
              channelId: update.id,
              writers: writers || [],
              readers: readers || [],
            },
          ],
          txCtx
        );
      }

      return txCtx.db
        .update($channels)
        .set(update)
        .where(eq($channels.id, update.id));
    });
  },
  ['channels', 'channelWriters', 'channelReaders']
);

export const deleteChannels = createWriteQuery(
  'deleteChannels',
  async (channels: string[], ctx: QueryCtx) => {
    if (!channels.length) return;
    logger.log(`deleteChannels`, channels);
    await ctx.db.delete($posts).where(inArray($posts.channelId, channels));
    await ctx.db
      .delete($chatMembers)
      .where(inArray($chatMembers.chatId, channels));
    // A Bucket's rows are keyed by channel but not foreign-keyed to it, so
    // they are cleared here rather than by a cascade -- which fires or not
    // depending on a PRAGMA the drivers do not agree on.
    await ctx.db
      .delete($bucketEntries)
      .where(inArray($bucketEntries.channelId, channels));
    await ctx.db
      .delete($bucketUploads)
      .where(inArray($bucketUploads.channelId, channels));
    await ctx.db.delete($buckets).where(inArray($buckets.channelId, channels));
    await ctx.db.delete($channels).where(inArray($channels.id, channels));
    return;
  },
  (channels) =>
    channels.length
      ? [
          'channels',
          'posts',
          'chatMembers',
          'buckets',
          'bucketEntries',
          'bucketUploads',
        ]
      : []
);

export const addNavSectionToGroup = createWriteQuery(
  'addNavSectionToGroup',
  async (
    {
      id,
      sectionId,
      groupId,
      meta,
    }: {
      id: string;
      sectionId: string;
      groupId: string;
      meta: ClientMeta;
    },
    ctx: QueryCtx
  ) => {
    logger.log('addNavSectionToGroup', id, sectionId, groupId, meta);

    return ctx.db
      .insert($groupNavSections)
      .values({
        id,
        sectionId: sectionId,
        title: meta.title,
        description: meta.description,
        iconImage: meta.iconImage,
        coverImage: meta.coverImage,
        iconImageColor: meta.iconImageColor,
        coverImageColor: meta.coverImageColor,
        groupId,
      })
      .onConflictDoUpdate({
        target: $groupNavSections.id,
        set: conflictUpdateSetAll($groupNavSections),
      });
  },
  ['groups', 'groupNavSections', 'groupNavSectionChannels']
);

export const updateNavSectionChannel = createWriteQuery(
  'updateNavSectionChannel',
  async (
    {
      channelId,
      groupNavSectionId,
      channelIndex,
    }: {
      channelId: string;
      groupNavSectionId: string;
      channelIndex: number;
    },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .update($groupNavSectionChannels)
      .set({ channelIndex })
      .where(
        and(
          eq($groupNavSectionChannels.channelId, channelId),
          eq($groupNavSectionChannels.groupNavSectionId, groupNavSectionId)
        )
      );
  },
  ['groupNavSectionChannels']
);

export const updateNavSection = createWriteQuery(
  'updateNavSection',
  async (
    navSection: Partial<GroupNavSection> & { id: string },
    ctx: QueryCtx
  ) => {
    logger.log('updateNavSection', navSection);
    return ctx.db
      .update($groupNavSections)
      .set(navSection)
      .where(eq($groupNavSections.id, navSection.id));
  },
  ['groupNavSections']
);

export const deleteNavSection = createWriteQuery(
  'deleteNavSection',
  async (navSectionId: string, ctx: QueryCtx) => {
    return ctx.db
      .delete($groupNavSections)
      .where(eq($groupNavSections.id, navSectionId));
  },
  ['groupNavSections']
);

export const updateNavSectionOrder = createWriteQuery(
  'updateNavSectionOrder',
  async (
    { groupId, sectionIds }: { groupId: string; sectionIds: string[] },
    ctx: QueryCtx
  ) => {
    // A desk/client fact-shape drift (TLON-6696) should skip the reorder, not abort the group update.
    if (!Array.isArray(sectionIds)) {
      logger.trackError('updateNavSectionOrder: sectionIds is not an array', {
        groupId,
        type: typeof sectionIds,
      });
      return;
    }
    // Update each section's index based on position in array
    for (let i = 0; i < sectionIds.length; i++) {
      const navSectionId = `${groupId}-${sectionIds[i]}`;
      await ctx.db
        .update($groupNavSections)
        .set({ sectionIndex: i })
        .where(eq($groupNavSections.id, navSectionId));
    }
  },
  ['groupNavSections']
);

export const addChannelToNavSection = createWriteQuery(
  'addChannelToNavSection',
  async (
    {
      channelId,
      groupNavSectionId,
      index,
    }: {
      channelId: string;
      groupNavSectionId: string;
      index: number;
    },
    ctx: QueryCtx
  ) => {
    logger.log('addChannelToNavSection', channelId, groupNavSectionId, index);
    return withTransactionCtx(ctx, async (txCtx) => {
      // Idempotency: if the exact membership already exists, return early.
      // Otherwise the index-shift below would mutate ordering metadata on
      // every replay even though the subsequent insert would no-op via
      // onConflictDoNothing.
      const existing = await txCtx.db.query.groupNavSectionChannels.findFirst({
        where: and(
          eq($groupNavSectionChannels.groupNavSectionId, groupNavSectionId),
          eq($groupNavSectionChannels.channelId, channelId)
        ),
      });
      if (existing) {
        return;
      }

      await txCtx.db
        .update($groupNavSectionChannels)
        .set({
          channelIndex: sql`${$groupNavSectionChannels.channelIndex} + 1`,
        })
        .where(
          and(
            eq($groupNavSectionChannels.groupNavSectionId, groupNavSectionId),
            gte($groupNavSectionChannels.channelIndex, index)
          )
        );

      return txCtx.db
        .insert($groupNavSectionChannels)
        .values({
          channelId,
          groupNavSectionId,
          channelIndex: index,
        })
        .onConflictDoNothing();
    });
  },
  ['groupNavSectionChannels', 'groups']
);

export const deleteChannelFromNavSection = createWriteQuery(
  'deleteChannelFromNavSection',
  async (
    {
      channelId,
      groupNavSectionId,
    }: {
      channelId: string;
      groupNavSectionId: string;
    },
    ctx: QueryCtx
  ) => {
    logger.log('deleteChannelFromNavSection', channelId, groupNavSectionId);
    return ctx.db
      .delete($groupNavSectionChannels)
      .where(
        and(
          eq($groupNavSectionChannels.channelId, channelId),
          eq($groupNavSectionChannels.groupNavSectionId, groupNavSectionId)
        )
      );
  },
  ['groupNavSectionChannels']
);

// A channel is intended to live in exactly one nav section, but the schema
// composite-PKs on (groupNavSectionId, channelId), so the DB will tolerate
// duplicate memberships if writers don't clean up first. Use this when an
// incoming event names the new section authoritatively, to remove the
// channel from any other section it might still be persisted in.
export const removeChannelFromOtherNavSections = createWriteQuery(
  'removeChannelFromOtherNavSections',
  async (
    {
      channelId,
      keepInSectionId,
    }: {
      channelId: string;
      keepInSectionId: string;
    },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .delete($groupNavSectionChannels)
      .where(
        and(
          eq($groupNavSectionChannels.channelId, channelId),
          ne($groupNavSectionChannels.groupNavSectionId, keepInSectionId)
        )
      );
  },
  ['groupNavSectionChannels']
);

export const getChannelNavSection = createReadQuery(
  'getChannelNavSection',
  async ({ channelId }: { channelId: string }, ctx: QueryCtx) => {
    return ctx.db.query.groupNavSectionChannels
      .findFirst({
        where: eq($groupNavSectionChannels.channelId, channelId),
        with: {
          groupNavSection: true,
        },
      })
      .then(returnNullIfUndefined);
  },
  ['groupNavSectionChannels']
);

export const addJoinedGroupChannel = createWriteQuery(
  'addJoinedGroupChannel',
  async ({ channelId }: { channelId: string }, ctx: QueryCtx) => {
    logger.log('addJoinedGroupChannel', channelId);

    // First update the channel membership
    await ctx.db
      .update($channels)
      .set({
        currentUserIsMember: true,
      })
      .where(eq($channels.id, channelId));

    // Then check if channel exists in any section
    const existingInAnySection = await ctx.db
      .select()
      .from($groupNavSectionChannels)
      .where(eq($groupNavSectionChannels.channelId, channelId));

    // Only add to default if it's not
    if (existingInAnySection.length === 0) {
      await ctx.db.insert($groupNavSectionChannels).values({
        channelId,
        groupNavSectionId: 'default',
      });
    }

    return;
  },
  ['channels']
);

export const removeJoinedGroupChannel = createWriteQuery(
  'removeJoinedGroupChannel',
  async ({ channelId }: { channelId: string }, ctx: QueryCtx) => {
    return await ctx.db
      .update($channels)
      .set({
        currentUserIsMember: false,
      })
      .where(eq($channels.id, channelId));
  },
  ['channels']
);

// Single source of truth for group-channel membership. %groups tracks our
// membership in every group's active-channels set, across all channel kinds —
// first-party chat/diary/heap and third-party (e.g. notes) alike.
// joinedChannelIds is the union of those sets. We mark those channels joined
// and every other group channel left, so this two-way reconcile handles join,
// leave, revoke, and re-gain in one pass.
export const reconcileJoinedGroupChannels = createWriteQuery(
  'reconcileJoinedGroupChannels',
  async (
    { joinedChannelIds }: { joinedChannelIds: string[] },
    ctx: QueryCtx
  ) => {
    if (joinedChannelIds.length) {
      await ctx.db
        .update($channels)
        .set({ currentUserIsMember: true })
        .where(inArray($channels.id, joinedChannelIds));
    }
    return await ctx.db
      .update($channels)
      .set({ currentUserIsMember: false })
      .where(
        and(
          isNotNull($channels.groupId),
          eq($channels.currentUserIsMember, true),
          joinedChannelIds.length
            ? notInArray($channels.id, joinedChannelIds)
            : undefined
        )
      );
  },
  ['channels']
);

export const setLeftGroups = createWriteQuery(
  'setLeftGroups',
  async ({ joinedGroupIds }: { joinedGroupIds: string[] }, ctx: QueryCtx) => {
    if (joinedGroupIds.length === 0) {
      return await ctx.db
        .update($groups)
        .set({ currentUserIsMember: false })
        .where(eq($groups.currentUserIsMember, true));
    }
    return await ctx.db
      .update($groups)
      .set({
        currentUserIsMember: false,
      })
      .where(
        and(
          notInArray($groups.id, joinedGroupIds),
          eq($groups.currentUserIsMember, true)
        )
      );
  },
  ['groups', 'channels']
);

// SQLite only uses the partial channel indexes when it can prove their
// predicates at prepare time. Keep these constants literal, including the
// != operator (NOT (type = ?) doesn't match posts_channel_last_seq).
const nonReplyPost = sql`${$posts.type} != 'reply'`;
const previewablePost = and(
  nonReplyPost,
  or(isNull($posts.isDeleted), sql`${$posts.isDeleted} = 0`)
);

export const checkUnreadChannelBackfill = createReadQuery(
  'checkUnreadChannelBackfill',
  async (
    {
      channelId,
      postId,
    }: {
      channelId: string;
      postId: string;
    },
    ctx: QueryCtx
  ) => {
    const post = await ctx.db.query.posts.findFirst({
      columns: { id: true, sequenceNum: true },
      where: eq($posts.id, postId),
    });
    if (!post?.sequenceNum) {
      return null;
    }

    const newerPosts = await ctx.db.query.posts.findMany({
      columns: { id: true, sequenceNum: true },
      where: and(
        eq($posts.channelId, channelId),
        nonReplyPost,
        gte($posts.sequenceNum, post.sequenceNum)
      ),
      orderBy: [asc($posts.sequenceNum)],
      limit: 1000, // reasonable limit to avoid huge queries
    });

    if (newerPosts.length === 0) {
      return null;
    }

    // Find the newest contiguous sequence number starting from unread post
    let newestContiguousSeq = post.sequenceNum;
    let newestContiguousPostId = post.id;
    for (let i = 0; i < newerPosts.length; i++) {
      if (
        !newerPosts[i].sequenceNum ||
        newerPosts[i].sequenceNum !== newestContiguousSeq + 1
      ) {
        break;
      }
      newestContiguousSeq = newerPosts[i].sequenceNum!;
      newestContiguousPostId = newerPosts[i].id;
    }

    return {
      unreadSequenceNum: post.sequenceNum,
      newestContiguousSequenceNum: newestContiguousSeq,
      newestContiguousPostId: newestContiguousPostId,
      numberContiguous: newestContiguousSeq - post.sequenceNum + 1,
    };
  },
  ['posts']
);

export type GetChannelPostsOptions = {
  channelId: string;
  count?: number;
  mode: 'newest' | 'older' | 'newer' | 'around';
  cursor?: string;
};

export type GetSequencedPostsOptions = {
  channelId: string;
  count?: number;
  mode: 'newest' | 'older' | 'newer' | 'around';
  cursorSequenceNum?: number;
};

const seqLogger = createDevLogger('seqPosts', false);

export const getLatestChannelSequenceNum = createReadQuery(
  'getLatestChannelSequenceNum',
  async (
    options: { channelId: string },
    ctx: QueryCtx
  ): Promise<number | null> => {
    const channel = await ctx.db.query.channels.findFirst({
      columns: { lastPostSequenceNum: true },
      where: eq($channels.id, options.channelId),
    });

    return channel?.lastPostSequenceNum ?? null;
  },
  ['channels']
);

export const getLatestChannelSequenceNums = createReadQuery(
  'getLatestChannelSequenceNums',
  async (
    options: { channelIds: string[] },
    ctx: QueryCtx
  ): Promise<Map<string, number | null>> => {
    const result = new Map<string, number | null>(
      options.channelIds.map((channelId) => [channelId, null])
    );
    if (!options.channelIds.length) {
      return result;
    }

    const channels = await ctx.db.query.channels.findMany({
      where: inArray($channels.id, options.channelIds),
      columns: {
        id: true,
        lastPostSequenceNum: true,
      },
    });

    channels.forEach((channel) => {
      result.set(channel.id, channel.lastPostSequenceNum ?? null);
    });

    return result;
  },
  ['channels']
);

type ChannelHead = { channelId: string; sequenceNum: number };

export const setLatestChannelSequenceNum = createWriteQuery(
  'setLatestChannelSequenceNum',
  async (options: ChannelHead, ctx: QueryCtx) => {
    // A delayed page can describe an older head than a live post already stored.
    const changed = await ctx.db
      .update($channels)
      .set({ lastPostSequenceNum: options.sequenceNum })
      .where(
        and(
          eq($channels.id, options.channelId),
          or(
            isNull($channels.lastPostSequenceNum),
            lt($channels.lastPostSequenceNum, options.sequenceNum)
          )
        )
      )
      .returning(changeMarker)
      .get();
    return !!changed;
  },
  (_, changed) => (changed ? ['channels'] : [])
);

export const getNextSequenceNumber = createReadQuery(
  'getNextSequenceNumber',
  async (options: { channelId: string }, ctx: QueryCtx): Promise<number> => {
    const channel = await ctx.db.query.channels.findFirst({
      columns: {},
      where: eq($channels.id, options.channelId),
      with: {
        lastPost: { columns: { sequenceNum: true } },
      },
    });

    const nextSeq = channel?.lastPost?.sequenceNum ?? Infinity;
    seqLogger.log(
      `got next sequence number (${nextSeq}) for channel`,
      options.channelId
    );

    if (nextSeq === Infinity) {
      // we sync latest posts for all channels, so this shouldn't happen
      logger.trackError('Optimistic sequence number fallback hit');
    }

    return nextSeq + 1;
  },
  ['channels', 'posts']
);

export const getSequencedChannelPosts = createReadQuery(
  'getSequencedChannelPosts',
  async (options: GetSequencedPostsOptions, ctx: QueryCtx): Promise<Post[]> => {
    seqLogger.log('getting sequenced channel posts', options);
    const count = options.count || 50;
    if (options.mode !== 'newest' && !options.cursorSequenceNum) {
      throw new Error(
        'cursorSequenceNum is required for mode other than newest'
      );
    }

    // mode: newest
    if (options.mode === 'newest') {
      const dbPosts = await ctx.db.query.posts.findMany({
        where: and(
          eq($posts.channelId, options.channelId),
          nonReplyPost,
          gt($posts.sequenceNum, 0),
          isNull($posts.deliveryStatus)
        ),
        with: {
          reactions: true,
        },
        orderBy: [desc($posts.sequenceNum)],
        limit: count,
      });
      seqLogger.log(`grabbed newest ${dbPosts.length} db posts`, dbPosts);

      if (dbPosts.length === 0) {
        return [];
      }

      const newestContiguousPosts: Post[] = [];
      const newestPost = dbPosts[0];
      newestContiguousPosts.push(newestPost);

      let seq = newestPost.sequenceNum!;
      seqLogger.log(`newest post is ${seq}`);
      for (let i = 1; i < dbPosts.length; i++) {
        const post = dbPosts[i];
        // If the sequence number is not continuous, we stop.
        if (post.sequenceNum !== seq - 1) {
          break;
        }
        newestContiguousPosts.push(post);
        seq--;
      }

      seqLogger.log(
        `found ${newestContiguousPosts.length} contiguous posts from newest`,
        newestContiguousPosts.map((p) => p.sequenceNum)
      );

      return newestContiguousPosts.slice(0, count);
    }

    // mode: older
    if (options.mode === 'older' && options.cursorSequenceNum) {
      const dbPosts = await ctx.db.query.posts.findMany({
        where: and(
          eq($posts.channelId, options.channelId),
          nonReplyPost,
          gt($posts.sequenceNum, 0),
          lt($posts.sequenceNum, options.cursorSequenceNum),
          isNull($posts.deliveryStatus)
        ),
        with: {
          reactions: true,
        },
        orderBy: [desc($posts.sequenceNum)],
        limit: count,
      });
      seqLogger.log(
        `grabbed ${dbPosts.length} db posts older than ${options.cursorSequenceNum}`,
        dbPosts
      );

      if (dbPosts.length === 0) {
        return [];
      }

      const contiguousOlderPosts: Post[] = [];
      const firstPost = dbPosts[0];

      if (firstPost.sequenceNum !== options.cursorSequenceNum - 1) {
        seqLogger.log('do not have next oldest post locally', {
          needed: options.cursorSequenceNum - 1,
          found: firstPost.sequenceNum,
        });
        return [];
      }

      contiguousOlderPosts.push(firstPost);

      let seq = firstPost.sequenceNum!;
      seqLogger.log(`next post is ${seq}`);
      for (let i = 1; i < dbPosts.length; i++) {
        const post = dbPosts[i];
        // If the sequence number is not continuous, we stop.
        if (post.sequenceNum !== seq - 1) {
          break;
        }
        contiguousOlderPosts.push(post);
        seq--;
      }

      seqLogger.log(
        `found ${contiguousOlderPosts.length} contiguous older posts from ${options.cursorSequenceNum}`,
        contiguousOlderPosts.map((p) => p.sequenceNum)
      );

      return contiguousOlderPosts;
    }

    // mode: newer
    if (options.mode === 'newer' && options.cursorSequenceNum) {
      const dbPosts = await ctx.db.query.posts.findMany({
        where: and(
          eq($posts.channelId, options.channelId),
          nonReplyPost,
          gt($posts.sequenceNum, options.cursorSequenceNum),
          isNull($posts.deliveryStatus)
        ),
        with: {
          reactions: true,
        },
        orderBy: [asc($posts.sequenceNum)],
        limit: count,
      });
      seqLogger.log(
        `grabbed ${dbPosts.length} db posts newer than ${options.cursorSequenceNum}`,
        dbPosts
      );

      if (dbPosts.length === 0) {
        return [];
      }

      const contiguousNewerPosts: Post[] = [];
      const firstPost = dbPosts[0];

      if (firstPost.sequenceNum !== options.cursorSequenceNum + 1) {
        seqLogger.log('do not have next newest post locally', {
          needed: options.cursorSequenceNum + 1,
          found: firstPost.sequenceNum,
        });
        return [];
      }

      contiguousNewerPosts.push(firstPost);

      let seq = firstPost.sequenceNum!;
      seqLogger.log(`next post is ${seq}`);
      for (let i = 1; i < dbPosts.length; i++) {
        const post = dbPosts[i];
        // If the sequence number is not continuous, we stop.
        if (post.sequenceNum !== seq + 1) {
          break;
        }
        contiguousNewerPosts.push(post);
        seq++;
      }

      seqLogger.log(
        `found ${contiguousNewerPosts.length} contiguous newer posts from ${options.cursorSequenceNum}`,
        contiguousNewerPosts
      );

      return contiguousNewerPosts.reverse();
    }

    // mode: around
    if (options.mode === 'around' && options.cursorSequenceNum) {
      const halfWindow = Math.ceil(count / 2);
      const upperBound = options.cursorSequenceNum + halfWindow;
      const lowerBound = Math.max(options.cursorSequenceNum - halfWindow, 0);

      const dbPosts = await ctx.db.query.posts.findMany({
        where: and(
          eq($posts.channelId, options.channelId),
          nonReplyPost,
          gt($posts.sequenceNum, 0),
          gte($posts.sequenceNum, lowerBound),
          lte($posts.sequenceNum, upperBound),
          isNull($posts.deliveryStatus)
        ),
        with: {
          reactions: true,
        },
        orderBy: [desc($posts.sequenceNum)],
      });
      seqLogger.log(
        `grabbed ${dbPosts.length} db posts around ${options.cursorSequenceNum}`,
        dbPosts
      );

      if (dbPosts.length === 0) {
        return [];
      }

      const cursorIndex = dbPosts.findIndex(
        (p) => p.sequenceNum === options.cursorSequenceNum
      );

      if (cursorIndex === -1) {
        seqLogger.log('cursor post not found in db posts', {
          cursorSequenceNum: options.cursorSequenceNum,
        });
        return [];
      }

      // Get posts newer than the cursor (they come before cursor in desc order)
      const newerCandidates = dbPosts.slice(0, cursorIndex).reverse();
      const contiguousNewerPosts: Post[] = [];

      // Build contiguous newer posts (working backwards from cursor + 1)
      let expectedSeq = options.cursorSequenceNum + 1;
      for (const post of newerCandidates) {
        if (post.sequenceNum !== expectedSeq) {
          break; // Gap found, stop
        }
        contiguousNewerPosts.push(post);
        expectedSeq++;
      }

      // Get posts older than the cursor (they come after cursor in desc order)
      const olderCandidates = dbPosts.slice(cursorIndex + 1);
      const contiguousOlderPosts: Post[] = [];

      // Build contiguous older posts (working forwards from cursor - 1)
      expectedSeq = options.cursorSequenceNum - 1;
      for (const post of olderCandidates) {
        if (post.sequenceNum !== expectedSeq) {
          break; // Gap found, stop
        }
        contiguousOlderPosts.push(post);
        expectedSeq--;
      }

      const newerToTake = Math.min(contiguousNewerPosts.length, halfWindow);
      const olderToTake = Math.min(
        contiguousOlderPosts.length,
        count - 1 - newerToTake
      );

      const aroundPosts = [
        ...contiguousNewerPosts.slice(0, newerToTake).reverse(),
        dbPosts[cursorIndex],
        ...contiguousOlderPosts.slice(0, olderToTake),
      ];

      seqLogger.log(
        `found ${aroundPosts.length} posts around cursor`,
        aroundPosts
      );
      return aroundPosts;
    }

    throw new Error('Invalid mode');
  },
  ['posts']
);

export const getPostsByStatus = createReadQuery(
  'getPostsByStatus',
  async (
    { deliveryStatus }: { deliveryStatus: Post['deliveryStatus'] },
    ctx: QueryCtx
  ) => {
    if (!deliveryStatus) return [];
    return ctx.db.query.posts.findMany({
      where: eq($posts.deliveryStatus, deliveryStatus),
    });
  },
  ['posts']
);

export interface GetChannelPostsAroundOptions {
  channelId: string;
  postId: string;
}

export const getChannelPostsAround = createReadQuery(
  'getChannelPosts',
  async (
    { channelId, postId }: { channelId: string; postId: string },
    ctx: QueryCtx
  ) => {
    if (!postId) return [];

    // Get desired post
    const referencePost = await ctx.db.query.posts.findFirst({
      where: eq($posts.id, postId),
      with: {
        author: true,
        reactions: {
          with: {
            contact: true,
          },
        },
      },
    });

    if (!referencePost) {
      throw new Error('Reference post not found');
    }

    const receivedAt = referencePost.receivedAt;

    // Get before posts
    const beforePosts = await ctx.db.query.posts.findMany({
      where: and(
        eq($posts.channelId, channelId),
        lt($posts.receivedAt, receivedAt!)
      ),
      orderBy: [desc($posts.receivedAt)],
      limit: 25,
      with: {
        author: true,
        reactions: {
          with: {
            contact: true,
          },
        },
      },
    });

    // Get after posts
    const afterPosts = await ctx.db.query.posts.findMany({
      where: and(
        eq($posts.channelId, channelId),
        gt($posts.receivedAt, receivedAt!)
      ),
      orderBy: [asc($posts.receivedAt)],
      limit: 25,
      with: {
        author: true,
        reactions: {
          with: {
            contact: true,
          },
        },
      },
    });

    // Return all posts in order
    return [...beforePosts.reverse(), referencePost, ...afterPosts];
  },
  ['posts', 'channels']
);

export const getChannelSearchResults = createReadQuery(
  'getChannelSearchResults',
  async (
    { channelId, postIds }: { channelId: string; postIds: string[] },
    ctx: QueryCtx
  ) => {
    if (postIds.length === 0) return [];
    return ctx.db.query.posts.findMany({
      where: and(eq($posts.channelId, channelId), inArray($posts.id, postIds)),
      orderBy: [desc($posts.receivedAt)],
      with: {
        author: true,
        reactions: {
          with: {
            contact: true,
          },
        },
      },
    });
  },
  []
);

export function hasChanges(result: ChangesResult) {
  return (
    result.posts.length > 0 ||
    result.groups.length > 0 ||
    result.contacts.length > 0 ||
    result.deletedChannelIds.length > 0 ||
    result.unreads.channelUnreads.length > 0 ||
    result.unreads.groupUnreads.length > 0 ||
    result.unreads.threadActivity.length > 0 ||
    !!result.unreads.baseUnread
  );
}

export const insertChanges = createWriteQuery(
  'insertChanges',
  async (input: ChangesResult, ctx: QueryCtx) => {
    if (!hasChanges(input)) return;
    try {
      await perfTime(
        'insertChanges.transaction',
        () =>
          withTransactionCtx(ctx, async (txCtx) => {
            await perfTime(
              'insertChanges.channelPosts',
              () => insertChannelPosts({ posts: input.posts }, txCtx),
              { count: input.posts.length }
            );
            await perfTime(
              'insertChanges.groups',
              () => insertGroups({ groups: input.groups }, txCtx),
              { count: input.groups.length }
            );
            await perfTime(
              'insertChanges.contacts',
              () => insertContacts(input.contacts, txCtx),
              { count: input.contacts.length }
            );
            await perfTime(
              'insertChanges.deleteChannels',
              () => deleteChannels(input.deletedChannelIds, txCtx),
              { count: input.deletedChannelIds.length }
            );
            await perfTime(
              'insertChanges.groupUnreads',
              () => insertGroupUnreads(input.unreads.groupUnreads, txCtx),
              { count: input.unreads.groupUnreads.length }
            );
            await perfTime(
              'insertChanges.channelUnreads',
              () => insertChannelUnreads(input.unreads.channelUnreads, txCtx),
              { count: input.unreads.channelUnreads.length }
            );
            await perfTime(
              'insertChanges.threadUnreads',
              () => insertThreadUnreads(input.unreads.threadActivity, txCtx),
              { count: input.unreads.threadActivity.length }
            );
            if (input.unreads.baseUnread) {
              await perfTime('insertChanges.baseUnread', () =>
                insertBaseUnread(input.unreads.baseUnread!, txCtx)
              );
            }
          }),
        { posts: input.posts.length }
      );
    } catch (e) {
      logger.trackError('failed to insert changes', {
        errorMessage: e instanceof Error ? e.message : e.toString(),
      });
      throw e;
    }
  },
  ({ posts }) => (posts.length ? ['channels'] : [])
);

// A range can include a changed preview even when the server head is
// unchanged. Only skip preview maintenance for a page strictly behind both
// stored previews. Read their keys in the same transaction as the insert.
async function isHistoryOnly(posts: Post[], head: ChannelHead, ctx: QueryCtx) {
  if (
    posts.some(
      (p) =>
        p.channelId !== head.channelId ||
        (p.sequenceNum ?? 0) >= head.sequenceNum ||
        p.replies?.length
    )
  ) {
    return false;
  }
  const [preview] = await ctx.db
    .select({
      id: $posts.id,
      sentAt: $posts.sentAt,
      at: $channels.lastPostAt,
      groupAt: $groups.lastPostAt,
      groupId: $channels.groupId,
    })
    .from($channels)
    .innerJoin($posts, eq($channels.lastPostId, $posts.id))
    .leftJoin($groups, eq($channels.groupId, $groups.id))
    .where(
      and(
        eq($channels.id, head.channelId),
        gte($channels.lastPostSequenceNum, head.sequenceNum)
      )
    );
  if (!preview?.at || (preview.groupId && !preview.groupAt)) return false;
  const cutoff = Math.min(preview.at, preview.groupAt ?? preview.at);
  return posts.every(
    (p) =>
      p.receivedAt < cutoff &&
      p.id !== preview.id &&
      // A confirmed post can replace a pending one under a different id.
      p.sentAt !== preview.sentAt
  );
}

export const insertChannelPosts = createWriteQuery(
  'insertChannelPosts',
  async (
    {
      posts,
      head,
    }: {
      posts: Post[];
      head?: ChannelHead;
    },
    ctx: QueryCtx
  ) => {
    if (!posts.length) {
      if (head) await setLatestChannelSequenceNum(head, ctx);
      return;
    }
    return withTransactionCtx(ctx, async (txCtx) => {
      logger.log(
        'inserting posts',
        posts.map((p) => p.id)
      );
      const historyOnly = head && (await isHistoryOnly(posts, head, txCtx));
      await insertPosts(posts, txCtx, historyOnly);
      if (head && !historyOnly) await setLatestChannelSequenceNum(head, txCtx);
      logger.log('inserted posts');
    });
  },
  ({ posts }) => (posts.length ? ['posts'] : [])
);

export const insertLatestPosts = createWriteQuery(
  'insertLatestPosts',
  async (posts: Post[], ctx: QueryCtx) => {
    if (!posts.length) {
      return;
    }
    return withTransactionCtx(ctx, async (txCtx) => {
      logger.log(
        'inserting latest posts to',
        posts.map((p) => p.channelId)
      );
      await insertPosts(posts, txCtx);
    });
  },
  (posts) => (posts.length ? ['posts', 'channels'] : [])
);

const insertPostsBatchSize = 300;

async function insertPosts(posts: Post[], ctx: QueryCtx, historyOnly = false) {
  // Snapshots can include nested replies already reflected in the parent's
  // replyCount. Persist both in the same transaction so later reply events
  // recognize those rows instead of incrementing the count a second time.
  const postsWithReplies = posts.flatMap((post) => [
    post,
    ...(post.replies ?? []),
  ]);
  for (let i = 0; i < postsWithReplies.length; i += insertPostsBatchSize) {
    const batch = postsWithReplies.slice(i, i + insertPostsBatchSize);
    await insertPostsBatch(batch, ctx, historyOnly);
  }
}

async function insertPostsBatch(
  posts: Post[],
  ctx: QueryCtx,
  historyOnly: boolean
) {
  logger.log(
    'inserting post batch',
    posts.map((p) => [p.id, p.channelId])
  );

  const failedEdits = await ctx.db
    .select({
      id: $posts.id,
      editStatus: $posts.editStatus,
      lastEditContent: $posts.lastEditContent,
      lastEditTitle: $posts.lastEditTitle,
      lastEditImage: $posts.lastEditImage,
    })
    .from($posts)
    .where(
      and(
        inArray(
          $posts.id,
          posts.map((post) => post.id)
        ),
        eq($posts.editStatus, 'failed'),
        isNotNull($posts.lastEditContent)
      )
    );
  const incomingPosts = new Map(posts.map((post) => [post.id, post]));
  const confirmedEdits = failedEdits.filter((edit) => {
    const incoming = incomingPosts.get(edit.id);
    return (
      incoming?.isEdited === true &&
      incoming.content === edit.lastEditContent &&
      (incoming.title ?? '') === (edit.lastEditTitle ?? '') &&
      (incoming.image ?? '') === (edit.lastEditImage ?? '')
    );
  });
  const confirmedEditIds = new Set(confirmedEdits.map((edit) => edit.id));
  const unconfirmedEdits = failedEdits.filter(
    (edit) => !confirmedEditIds.has(edit.id)
  );

  const uniqueChannels = new Set(posts.map((p) => p.channelId)).size;
  let recovered = false;
  await perfTime(
    'insertPostsBatch.total',
    async () => {
      try {
        await perfTime(
          'insertPostsBatch.insertPosts',
          () => upsertPosts(posts, ctx),
          { count: posts.length, channels: uniqueChannels }
        );
      } catch (e) {
        if (!isPostsUniqueViolation(e)) throw e;
        logger.trackError('insertPostsBatch unique violation', {
          channelKinds: [
            ...new Set(posts.map((p) => channelKind(p.channelId))),
          ],
          batchSize: posts.length,
          replyCount: posts.filter((p) => p.type === 'reply').length,
          topLevelCount: posts.filter((p) => p.type !== 'reply').length,
          distinctAuthors: new Set(posts.map((p) => p.authorId)).size,
        });
        await perfTime('insertPostsBatch.replaceStaleCacheIdHolders', () =>
          replaceStaleCacheIdHolders(posts, ctx)
        );
        recovered = true;
      }

      // A sync can carry an older server copy before a timed-out edit lands.
      // Keep the retry marker until the incoming post matches that edit.
      await Promise.all(
        unconfirmedEdits.map((edit) =>
          ctx.db
            .update($posts)
            .set({
              editStatus: edit.editStatus,
              lastEditContent: edit.lastEditContent,
              lastEditTitle: edit.lastEditTitle,
              lastEditImage: edit.lastEditImage,
            })
            .where(eq($posts.id, edit.id))
        )
      );

      const reactions = posts
        .filter((p) => p.reactions && p.reactions.length > 0)
        .flatMap((p) => p.reactions) as Reaction[];
      logger.log('inserting post reactions', reactions);
      if (reactions.length) {
        await perfTime(
          'insertPostsBatch.insertReactions',
          () =>
            ctx.db
              .insert($postReactions)
              .values(reactions)
              .onConflictDoUpdate({
                target: [$postReactions.contactId, $postReactions.postId],
                set: conflictUpdateSetAll($postReactions),
              }),
          { count: reactions.length }
        );
      }

      // Only real top-level posts (sequenceNum > 0) can replace an optimistic
      // cached row. Optimistic-send batches and reply-only batches are all
      // sequenceNum = 0 and can skip the scan entirely.
      const cacheReplacers = posts.filter(
        (p) => p.type !== 'reply' && (p.sequenceNum ?? 0) > 0
      );
      if (cacheReplacers.length) {
        await perfTime(
          'insertPostsBatch.deleteReplacedCachedPosts',
          () => deleteReplacedCachedPosts(cacheReplacers, ctx),
          { candidates: cacheReplacers.length }
        );
      }

      logger.log('inserted posts');
      if (!historyOnly || recovered) {
        await perfTime(
          'insertPostsBatch.setLastPosts',
          () =>
            recovered
              ? reconcileLastPosts(
                  [...new Set(posts.map((p) => p.channelId))],
                  ctx
                )
              : setLastPosts(posts, ctx),
          { channels: uniqueChannels }
        );
        // Edits can change the visible preview without advancing the server head.
        ctx.pendingEffects.add('channels');
      }
      logger.log('set last posts');
      await perfTime('insertPostsBatch.clearMatchedPendingPosts', () =>
        clearMatchedPendingPosts(
          posts.filter((p) => p.deliveryStatus !== 'pending'),
          ctx
        )
      );
      logger.log('clear matched pending');
      confirmedEdits.forEach(() =>
        trackEvent(domain.AnalyticsEvent.PostEditCompleted)
      );
    },
    { count: posts.length, channels: uniqueChannels }
  );
}

// Keep large bodies out of the JSON metadata. SQLite would otherwise read
// the whole message for every json_extract, even to get a single flag.
const postBodies = [
  'content',
  'textContent',
  'blob',
  'draft',
  'lastEditContent',
] as const;
const postColumns = Object.entries(getTableColumns($posts)).filter(
  ([, column]) => !column.generated
);
const postFields = postColumns.filter(
  ([key]) => !['groupId', ...postBodies].includes(key)
);
const postValues = Object.fromEntries(
  postFields.map(([key], i) => [key, snapshotValue(i)])
);

function postGroupId(channelId: string | SQLWrapper) {
  return sql`(SELECT ${$channels.groupId} FROM ${$channels} WHERE ${$channels.id} = ${channelId})`;
}

const postProjection = sql.join(
  postColumns.map(([key]) => {
    if (key === 'groupId') return postGroupId(postValues.channelId);
    return postValues[key] ?? sql.identifier(key);
  }),
  sql`, `
);
const postBodyNames = sql.join(
  postBodies.map((key) => sql.identifier(key)),
  sql`, `
);
const postUpdate = conflictUpdateSetAll($posts, ['hidden']);

function postInsert(posts: Post[], ctx: QueryCtx) {
  const insert = ctx.db.insert($posts);
  if (posts.length === 1) {
    const post = posts[0];
    return insert.values({ ...post, groupId: postGroupId(post.channelId) });
  }

  const rows = posts.map((post) => {
    const values = postFields.map(([key, column]) => {
      const field = post[key as keyof Post];
      const value = field === undefined ? column.default : field;
      return value == null ? null : column.mapToDriverValue(value);
    });
    const bodies = postBodies.map((key) =>
      sql.param(post[key] ?? null, $posts[key])
    );
    return sql`(${JSON.stringify(values)}, ${sql.join(bodies, sql`, `)})`;
  });
  // Match Drizzle's column order, scalar defaults and JSON encoders. SQLite
  // requires WHERE before ON CONFLICT in INSERT ... SELECT.
  return insert.select(sql`
    WITH snapshot(value, ${postBodyNames}) AS (VALUES ${sql.join(rows, sql`, `)})
    SELECT ${postProjection} FROM snapshot WHERE true
  `);
}

function upsertPosts(posts: Post[], ctx: QueryCtx) {
  return postInsert(posts, ctx)
    .onConflictDoUpdate({
      target: $posts.id,
      set: postUpdate,
    })
    .onConflictDoUpdate({
      target: [
        $posts.authorId,
        $posts.channelId,
        $posts.sentAt,
        $posts.sequenceNum,
      ],
      set: postUpdate,
    });
}

// When an incoming row matches one row by id and a different row by cache_id,
// the upsert takes the id clause and that update collides with the second row,
// aborting the statement — and every later sync of the same window. The other
// row may be stored or inserted earlier in the same batch, so recover row by
// row: the server copy is authoritative, so drop the other holder of the
// cache_id and retry that row once. SQLite's default ABORT undoes only the
// failed statement, so the enclosing transaction is still usable. Rows with a
// NULL sequence number can't collide (the index treats NULLs as distinct).
// A deleted row's `hidden` flag is not carried over because the server
// re-applies hidden posts on the next sync.
async function replaceStaleCacheIdHolders(posts: Post[], ctx: QueryCtx) {
  for (const post of posts) {
    try {
      await upsertPosts([post], ctx);
      continue;
    } catch (e) {
      if (!isPostsUniqueViolation(e) || post.sequenceNum == null) throw e;
    }
    await ctx.db
      .delete($posts)
      .where(
        and(
          eq($posts.channelId, post.channelId),
          eq($posts.authorId, post.authorId),
          eq($posts.sentAt, post.sentAt),
          eq($posts.sequenceNum, post.sequenceNum),
          ne($posts.id, post.id)
        )
      );
    await upsertPosts([post], ctx);
  }
}

// After recovery, rows from the batch may have been deleted or renamed by the
// cache_id clause, so the batch can't drive the monotonic update. Clear
// pointers to rows that no longer exist (the recompute skips channels left
// with only replies), then rebuild channel and group previews from local rows.
async function reconcileLastPosts(channelIds: string[], ctx: QueryCtx) {
  await ctx.db
    .update($channels)
    .set({ lastPostId: null, lastPostAt: null })
    .where(
      and(
        inArray($channels.id, channelIds),
        isNotNull($channels.lastPostId),
        notInArray(
          $channels.lastPostId,
          ctx.db.select({ id: $posts.id }).from($posts)
        )
      )
    );
  await setLastPosts(null, ctx, channelIds);
}

function isPostsUniqueViolation(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  return (
    message.includes('UNIQUE constraint failed') && message.includes('posts.')
  );
}

function channelKind(channelId: string) {
  if (channelId.startsWith('~')) return 'dm';
  if (channelId.startsWith('0v')) return 'club';
  const prefix = channelId.split('/')[0];
  return ['chat', 'diary', 'heap', 'notes', 'buckets'].includes(prefix)
    ? prefix
    : 'other';
}

async function deleteReplacedCachedPosts(replacers: Post[], ctx: QueryCtx) {
  if (!replacers.length) return;
  // Look up each incoming tuple in cache_id before excluding replies (which
  // also have sequence_number = 0). With parent_id IS NULL inside the lookup,
  // SQLite can scan every top-level message for a single page.
  const keys = replacers.map((p) => [p.channelId, p.authorId, p.sentAt]);
  await ctx.db.delete($posts).where(
    and(
      isNull($posts.parentId),
      sql`rowid IN (
          SELECT ${$posts}.rowid FROM json_each(${JSON.stringify(keys)}) AS incoming
          JOIN ${$posts} ON ${$posts.channelId} = json_extract(incoming.value, '$[0]')
            AND ${$posts.authorId} = json_extract(incoming.value, '$[1]')
            AND ${$posts.sentAt} = json_extract(incoming.value, '$[2]')
            AND ${$posts.sequenceNum} = 0
        )`
    )
  );
}

export const resetHiddenPosts = createWriteQuery(
  'resetHiddenPosts',
  async (postIds: string[], ctx: QueryCtx) => {
    if (postIds.length === 0) return;

    logger.log('resetHiddenPosts', postIds);

    // Update posts to match the hidden state
    // Set hidden=true for posts in the list, hidden=false for posts not in the list
    await ctx.db
      .update($posts)
      .set({ hidden: inArray($posts.id, postIds) })
      .where(or($posts.hidden, inArray($posts.id, postIds)));
  },
  (postIds) => (postIds.length ? ['posts'] : [])
);

export const getHiddenPosts = createReadQuery(
  'getHiddenPosts',
  async (ctx: QueryCtx) => {
    return ctx.db.query.posts.findMany({
      where: eq($posts.hidden, true),
    });
  },
  ['posts']
);

async function setLastPosts(
  newPosts: Post[] | null,
  ctx: QueryCtx,
  affectedChannelIds?: string[]
) {
  const channelIds =
    affectedChannelIds ??
    (newPosts ? [...new Set(newPosts.map((p) => p.channelId))] : undefined);

  // Single-channel fast path — the common receive case.
  // Monotonic UPDATE driven by the incoming batch avoids correlated subqueries
  // and only advances lastPost* forward.
  if (
    newPosts?.length &&
    channelIds?.length === 1 &&
    !(await tombstonesChannelHead(newPosts, channelIds[0], ctx))
  ) {
    await setLastPostsMonotonic(newPosts, ctx);
    return;
  }

  // Multi-channel batches, metadata-only calls (e.g. channels inserted after
  // heads posts) and batches that tombstone a channel's head recompute from
  // local rows. This keeps the result idempotent no matter whether posts or
  // channel/group metadata were written first, and lets a deleted head fall
  // back to the previous post.
  if (channelIds && channelIds.length === 0) {
    return;
  }

  const channelIdFilter = channelIds?.length
    ? inArray($channels.id, channelIds)
    : undefined;
  const latestLocalSequenceNum = ctx.db
    .select({ sequenceNum: $posts.sequenceNum })
    .from($posts)
    .where(
      and(
        eq($posts.channelId, $channels.id),
        nonReplyPost,
        isNotNull($posts.sequenceNum)
      )
    )
    .orderBy(desc($posts.sequenceNum))
    .limit(1);

  // Only channel metadata can fill in a previously missing group.
  // Normal post batches already resolve it in upsertPosts. Scanning all
  // ungrouped rows on those batches would also revisit every DM.
  if (!newPosts) {
    await ctx.db
      .update($posts)
      .set({
        groupId: postGroupId($posts.channelId),
      })
      .where(
        and(
          isNull($posts.groupId),
          inArray(
            $posts.channelId,
            ctx.db
              .select({ id: $channels.id })
              .from($channels)
              .where(and(channelIdFilter, isNotNull($channels.groupId)))
          )
        )
      );
  }

  // lastPostId/lastPostAt: newest previewable post (not deleted).
  // lastPostSequenceNum: newest sequenced non-reply post for sync tracking,
  // but only if it advances the existing server-known watermark. Local rows
  // can be a partial window behind the backend head.
  await ctx.db
    .update($channels)
    .set({
      lastPostId: sql`${ctx.db
        .select({ id: $posts.id })
        .from($posts)
        .where(and(eq($posts.channelId, $channels.id), previewablePost))
        .orderBy(desc($posts.receivedAt))
        .limit(1)}`,
      lastPostAt: sql`${ctx.db
        .select({ receivedAt: $posts.receivedAt })
        .from($posts)
        .where(and(eq($posts.channelId, $channels.id), previewablePost))
        .orderBy(desc($posts.receivedAt))
        .limit(1)}`,
      // Scalar max returns NULL if either input is NULL.
      lastPostSequenceNum: sql`coalesce(
        max(${latestLocalSequenceNum}, ${$channels.lastPostSequenceNum}),
        ${$channels.lastPostSequenceNum}, ${latestLocalSequenceNum}
      )`,
    })
    .where(
      and(
        channelIdFilter,
        sql`EXISTS (
          SELECT 1 FROM ${$posts}
          WHERE ${$posts.channelId} = ${$channels.id}
            AND ${$posts.type} != 'reply'
        )`
      )
    );

  // Update only groups touched by the channel set when possible. When doing a
  // bulk repair, leave the filter undefined and recompute all groups.
  let groupIdFilter;
  if (channelIds?.length) {
    const affectedGroups = await ctx.db
      .select({ id: $channels.groupId })
      .from($channels)
      .where(
        and(inArray($channels.id, channelIds), isNotNull($channels.groupId))
      );
    const affectedGroupIds = [
      ...new Set(
        affectedGroups
          .map((group) => group.id)
          .filter((id): id is string => id != null)
      ),
    ];
    if (affectedGroupIds.length === 0) {
      return;
    }
    groupIdFilter = inArray($groups.id, affectedGroupIds);
  }

  await ctx.db
    .update($groups)
    .set({
      lastPostId: sql`${ctx.db
        .select({ lastPostId: $channels.lastPostId })
        .from($channels)
        .where(
          and(
            eq($channels.groupId, $groups.id),
            isNotNull($channels.lastPostId),
            sql`EXISTS (
              SELECT 1 FROM ${$posts}
              WHERE ${$posts.id} = ${$channels.lastPostId}
            )`
          )
        )
        .orderBy(desc($channels.lastPostAt))
        .limit(1)}`,
      lastPostAt: sql`${ctx.db
        .select({ lastPostAt: $channels.lastPostAt })
        .from($channels)
        .where(
          and(
            eq($channels.groupId, $groups.id),
            isNotNull($channels.lastPostId),
            sql`EXISTS (
              SELECT 1 FROM ${$posts}
              WHERE ${$posts.id} = ${$channels.lastPostId}
            )`
          )
        )
        .orderBy(desc($channels.lastPostAt))
        .limit(1)}`,
    })
    .where(groupIdFilter);
}

async function tombstonesChannelHead(
  newPosts: Post[],
  channelId: string,
  ctx: QueryCtx
) {
  const deletedIds = newPosts
    .filter((p) => p.isDeleted && p.type !== 'reply')
    .map((p) => p.id);
  if (!deletedIds.length) return false;
  const [head] = await ctx.db
    .select({ id: $channels.id })
    .from($channels)
    .where(
      and(
        eq($channels.id, channelId),
        inArray($channels.lastPostId, deletedIds)
      )
    )
    .limit(1);
  return !!head;
}

async function setLastPostsMonotonic(newPosts: Post[], ctx: QueryCtx) {
  const channelId = newPosts[0].channelId;

  // Find the newest relevant posts in the batch:
  // - `previewable`: newest non-reply non-deleted post (drives lastPostId/At)
  // - `sequenced`: newest non-reply post with a sequenceNum (drives
  //   lastPostSequenceNum — a delete still counts for seq tracking, matching
  //   the original subquery semantics)
  let previewable: Post | undefined;
  let sequenced: Post | undefined;
  for (const p of newPosts) {
    if (p.type === 'reply') continue;
    if (!p.isDeleted) {
      if (!previewable || p.receivedAt > previewable.receivedAt) {
        previewable = p;
      }
    }
    if (p.sequenceNum != null) {
      if (!sequenced || (p.sequenceNum ?? 0) > (sequenced.sequenceNum ?? 0)) {
        sequenced = p;
      }
    }
  }

  if (!previewable && !sequenced) return;

  const setClauses: Parameters<
    ReturnType<typeof ctx.db.update<typeof $channels>>['set']
  >[0] = {};
  if (previewable) {
    const newAt = previewable.receivedAt;
    const newId = previewable.id;
    setClauses.lastPostId = sql`CASE WHEN ${$channels.lastPostAt} IS NULL OR ${newAt} > ${$channels.lastPostAt} THEN ${newId} ELSE ${$channels.lastPostId} END`;
    setClauses.lastPostAt = sql`CASE WHEN ${$channels.lastPostAt} IS NULL OR ${newAt} > ${$channels.lastPostAt} THEN ${newAt} ELSE ${$channels.lastPostAt} END`;
  }
  if (sequenced && sequenced.sequenceNum != null) {
    const newSeq = sequenced.sequenceNum;
    setClauses.lastPostSequenceNum = sql`CASE WHEN ${$channels.lastPostSequenceNum} IS NULL OR ${newSeq} > ${$channels.lastPostSequenceNum} THEN ${newSeq} ELSE ${$channels.lastPostSequenceNum} END`;
  }

  const [channel] = await ctx.db
    .update($channels)
    .set(setClauses)
    .where(eq($channels.id, channelId))
    .returning({ groupId: $channels.groupId });

  // Mirror to the parent group only when the batch has a visible newest post.
  if (!previewable) return;
  const groupId = channel?.groupId;
  if (!groupId) return;

  const newAt = previewable.receivedAt;
  const newId = previewable.id;
  await ctx.db
    .update($groups)
    .set({
      lastPostId: sql`CASE WHEN ${$groups.lastPostAt} IS NULL OR ${newAt} > ${$groups.lastPostAt} THEN ${newId} ELSE ${$groups.lastPostId} END`,
      lastPostAt: sql`CASE WHEN ${$groups.lastPostAt} IS NULL OR ${newAt} > ${$groups.lastPostAt} THEN ${newAt} ELSE ${$groups.lastPostAt} END`,
    })
    .where(eq($groups.id, groupId));
}

// Delete any pending posts whose sentAt matches the incoming sentAt.
// We do this manually as pending post ids do not correspond to server-side post ids.
async function clearMatchedPendingPosts(posts: Post[], ctx: QueryCtx) {
  if (!posts.length) {
    return;
  }
  return await ctx.db.delete($posts).where(
    and(
      eq($posts.deliveryStatus, 'pending'),
      inArray(
        $posts.sentAt,
        posts.map((p) => p.sentAt)
      )
    )
  );
}

export const updatePost = createWriteQuery(
  'updateChannelPost',
  async (post: Partial<Post> & { id: string }, ctx: QueryCtx) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      return txCtx.db.update($posts).set(post).where(eq($posts.id, post.id));
    });
  },
  ['posts']
);

export const markPostSent = createWriteQuery(
  'markPostSent',
  async (postId: string, ctx: QueryCtx) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      return txCtx.db
        .update($posts)
        .set({ deliveryStatus: 'sent' })
        .where(
          and(
            eq($posts.id, postId),
            inArray($posts.deliveryStatus, [
              'enqueued',
              'pending',
              'needs_verification',
            ])
          )
        );
    });
  },
  ['posts']
);

export const deletePost = createWriteQuery(
  'deleteChannelPost',
  async (postId: string, ctx: QueryCtx) => {
    return ctx.db.delete($posts).where(eq($posts.id, postId));
  },
  ['posts']
);

export const markPostAsDeleted = createWriteQuery(
  'markPostAsDeleted',
  async (postId: string, ctx: QueryCtx) => {
    return ctx.db
      .update($posts)
      .set({
        isDeleted: true,
        content: null,
        textContent: null,
        authorId: undefined,
        title: null,
        image: null,
      })
      .where(eq($posts.id, postId));
  },
  ['posts']
);

export const getPostReaction = createReadQuery(
  'getPostReaction',
  async (
    { postId, contactId }: { postId: string; contactId: string },
    ctx: QueryCtx
  ) => {
    return ctx.db.query.postReactions
      .findFirst({
        where: and(
          eq($postReactions.postId, postId),
          eq($postReactions.contactId, contactId)
        ),
      })
      .then(returnNullIfUndefined);
  },
  []
);

export const insertPostReactions = createWriteQuery(
  'insertPostReactions',
  async ({ reactions }: { reactions: Reaction[] }, ctx: QueryCtx) => {
    return ctx.db
      .insert($postReactions)
      .values(reactions)
      .onConflictDoUpdate({
        target: [$postReactions.postId, $postReactions.contactId],
        set: conflictUpdateSetAll($postReactions),
      });
  },
  ['posts', 'postReactions', 'contacts']
);

export const replacePostReactions = createWriteQuery(
  'setPostReactions',
  async (
    { postId, reactions }: { postId: string; reactions: Reaction[] },
    ctx: QueryCtx
  ) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      await txCtx.db
        .delete($postReactions)
        .where(eq($postReactions.postId, postId));
      if (reactions.length === 0) return;
      await txCtx.db.insert($postReactions).values(reactions);
    });
  },
  ['posts', 'postReactions']
);

export const deletePostReaction = createWriteQuery(
  'deletePostReaction',
  async (
    { postId, contactId }: { postId: string; contactId: string },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .delete($postReactions)
      .where(
        and(
          eq($postReactions.postId, postId),
          eq($postReactions.contactId, contactId)
        )
      );
  },
  ['posts', 'postReactions']
);

export const deletePosts = createWriteQuery(
  'deletePosts',
  async ({ ids }: { ids: string[] }, ctx: QueryCtx) => {
    return ctx.db.delete($posts).where(inArray($posts.id, ids));
  },
  ['posts']
);

export const getPosts = createReadQuery(
  'getPosts',
  (ctx: QueryCtx) => {
    return ctx.db.select().from($posts);
  },
  ['posts']
);

export const getChanPosts = createReadQuery(
  'getPosts',
  (params: { channelId: string }, ctx: QueryCtx) => {
    return ctx.db
      .select()
      .from($posts)
      .where(eq($posts.channelId, params.channelId));
  },
  ['posts']
);

/**
 * Durable A2UI selection entries in a channel, scoped to one author.
 *
 * A one-shot A2UI control is consumed iff a live post by the viewer carries a
 * `tlon-a2ui-selection` entry matching the source post, surface, and component
 * ids, so consumption survives remount, restart, and other devices. The
 * author scope is load-bearing: without it, any channel member could post a
 * matching blob to lock or fake-answer someone else's control.
 */
export const getA2UISelections = createReadQuery(
  'getA2UISelections',
  async (
    params: { channelId: string; authorId: string },
    ctx: QueryCtx
  ): Promise<PostBlobDataEntryA2UISelection[]> => {
    const rows = await ctx.db
      .select({ blob: $posts.blob })
      .from($posts)
      .where(
        and(
          eq($posts.channelId, params.channelId),
          eq($posts.authorId, params.authorId),
          isNotNull($posts.blob),
          // Cheap prefilter; parsePostBlob below is the real check.
          like($posts.blob, '%tlon-a2ui-selection%'),
          or(isNull($posts.isDeleted), eq($posts.isDeleted, false))
        )
      )
      // Controls use the first matching entry, so a successful retry must
      // supersede an older failed attempt for the same component.
      .orderBy(desc($posts.receivedAt), desc($posts.id));
    return rows.flatMap((row) =>
      row.blob
        ? parsePostBlob(row.blob).filter(
            (entry): entry is PostBlobDataEntryA2UISelection =>
              entry.type === 'tlon-a2ui-selection'
          )
        : []
    );
  },
  ['posts']
);

type AgentProtocolReceipt<T> = {
  entry: T;
  postId: string;
  receivedAt: number;
  sequenceNum: number | null;
  selection?: PostBlobDataEntryA2UISelection;
};

export type AgentA2UIProtocolReceipts = {
  provision?: AgentProtocolReceipt<PostBlobDataEntryAgentProvision>;
  provisions: AgentProtocolReceipt<PostBlobDataEntryAgentProvision>[];
  providerConfig?: AgentProtocolReceipt<PostBlobDataEntryAgentProviderConfig>;
  providerConfigs: AgentProtocolReceipt<PostBlobDataEntryAgentProviderConfig>[];
};

/**
 * Latest owner-authored agent protocol receipts across the whole channel.
 *
 * These actions can sit beyond the currently rendered post page. Returning
 * their post position lets a surface count only receipts that followed it.
 */
export const getAgentA2UIProtocolReceipts = createReadQuery(
  'getAgentA2UIProtocolReceipts',
  async (
    params: { channelId: string; authorId: string },
    ctx: QueryCtx
  ): Promise<AgentA2UIProtocolReceipts> => {
    const rows = await ctx.db
      .select({
        id: $posts.id,
        receivedAt: $posts.receivedAt,
        sequenceNum: $posts.sequenceNum,
        blob: $posts.blob,
      })
      .from($posts)
      .where(
        and(
          eq($posts.channelId, params.channelId),
          eq($posts.authorId, params.authorId),
          isNotNull($posts.blob),
          or(
            like($posts.blob, '%tlon-agent-provision%'),
            like($posts.blob, '%tlon-agent-provider-config%')
          ),
          or(isNull($posts.isDeleted), eq($posts.isDeleted, false)),
          or(
            isNull($posts.deliveryStatus),
            not(eq($posts.deliveryStatus, 'failed'))
          )
        )
      );

    rows.sort((a, b) => {
      const aSequence =
        typeof a.sequenceNum === 'number' && a.sequenceNum > 0
          ? a.sequenceNum
          : null;
      const bSequence =
        typeof b.sequenceNum === 'number' && b.sequenceNum > 0
          ? b.sequenceNum
          : null;
      if (aSequence !== null && bSequence !== null) {
        return aSequence - bSequence || a.id.localeCompare(b.id);
      }
      // Optimistic/unsequenced receipts follow server-ordered history and use
      // local receipt time only among themselves until the host sequences them.
      if (aSequence !== null) return -1;
      if (bSequence !== null) return 1;
      return a.receivedAt - b.receivedAt || a.id.localeCompare(b.id);
    });

    const receipts: AgentA2UIProtocolReceipts = {
      provisions: [],
      providerConfigs: [],
    };
    for (const row of rows) {
      if (!row.blob) continue;
      const entries = parsePostBlob(row.blob);
      const selection = entries.find(
        (entry): entry is PostBlobDataEntryA2UISelection =>
          entry.type === 'tlon-a2ui-selection'
      );
      for (const entry of entries) {
        if (entry.type === 'tlon-agent-provision') {
          const receipt = {
            entry,
            postId: row.id,
            receivedAt: row.receivedAt,
            sequenceNum: row.sequenceNum,
            selection,
          };
          receipts.provision = receipt;
          receipts.provisions.push(receipt);
        } else if (entry.type === 'tlon-agent-provider-config') {
          const receipt = {
            entry,
            postId: row.id,
            receivedAt: row.receivedAt,
            sequenceNum: row.sequenceNum,
            selection,
          };
          receipts.providerConfig = receipt;
          receipts.providerConfigs.push(receipt);
        }
      }
    }
    return receipts;
  },
  ['posts']
);

export const getPost = createReadQuery(
  'getPost',
  async ({ postId }: { postId: string }, ctx: QueryCtx) => {
    const postData = await ctx.db
      .select()
      .from($posts)
      .where(eq($posts.id, postId));
    if (!postData.length) return null;
    return postData[0];
  },
  ['posts']
);

export const getPostByBackendTime = createReadQuery(
  'getPostByBackendTime',
  async ({ backendTime }: { backendTime: string }, ctx: QueryCtx) => {
    const postData = await ctx.db
      .select()
      .from($posts)
      .where(eq($posts.backendTime, backendTime));
    if (!postData.length) return null;
    return postData[0];
  },
  ['posts']
);

export const getPostByCacheId = createReadQuery(
  'getPostByCacheId',
  async (
    {
      channelId,
      sentAt,
      authorId,
    }: { channelId: string; sentAt: number; authorId: string },
    ctx: QueryCtx
  ) => {
    const postData = await ctx.db
      .select()
      .from($posts)
      .where(
        and(
          eq($posts.sentAt, sentAt),
          eq($posts.authorId, authorId),
          eq($posts.channelId, channelId)
        )
      );
    if (!postData.length) return null;
    return postData[0];
  },
  ['posts']
);

export const addReplyToPost = createWriteQuery(
  'addReplyToPost',
  async (
    {
      parentId,
      replyAuthor,
      replyTime,
      replyMeta,
    }: {
      parentId: string;
      replyAuthor: string;
      replyTime: number;
      replyMeta?: ReplyMeta | null; // sometimes passed via API, preferred over derived values
    },
    ctx: QueryCtx
  ) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      const parentData = await ctx.db
        .select()
        .from($posts)
        .where(eq($posts.id, parentId));
      if (parentData.length) {
        const parentPost = parentData[0];
        const newReplyContacts = appendContactIdToReplies(
          parentPost.replyContactIds ?? [],
          replyAuthor
        );
        const nextOptimisticReplyBumpCount = replyMeta
          ? 0
          : (parentPost.optimisticReplyBumpCount ?? 0) + 1;
        // Never regress `replyTime` below the server-known value: the parent
        // should always reflect the newest known reply time. When this is an
        // optimistic add for a reply older than the parent's current
        // `replyTime` (e.g., server-sourced `replyMeta` already set a newer
        // timestamp for replies we do not have locally), keep the existing
        // value so `undoOptimisticReplyBump` does not have to reconstruct it.
        const derivedReplyTime = Math.max(parentPost.replyTime ?? 0, replyTime);
        return txCtx.db
          .update($posts)
          .set({
            replyCount:
              replyMeta?.replyCount ?? (parentPost.replyCount ?? 0) + 1,
            replyTime: replyMeta?.replyTime ?? derivedReplyTime,
            replyContactIds: replyMeta?.replyContactIds ?? newReplyContacts,
            optimisticReplyBumpCount: nextOptimisticReplyBumpCount,
          })
          .where(eq($posts.id, parentId));
      }
    });
  },
  ['posts']
);

/**
 * Undo a single optimistic reply bump on a parent post after the optimistic
 * reply row has been hard-deleted.
 *
 * This is the inverse of the optimistic side of `addReplyToPost` (which
 * increments `replyCount`, sets `replyTime`, and appends to
 * `replyContactIds` when the caller does not provide server-sourced
 * `replyMeta`).
 *
 * Server-authoritative `replyMeta` updates reset `optimisticReplyBumpCount`
 * to 0. When that has already happened, this helper becomes a no-op: the
 * parent's reply summary no longer includes the failed local reply.
 *
 * Otherwise there are two regimes:
 *
 * 1. **Local cache is complete** — the parent's `replyCount` equals the
 *    number of local undeleted replies + 1 (the one we just deleted). In
 *    that case the local rows are authoritative and we can recompute all
 *    three fields from them, using `appendContactIdToReplies` so ordering
 *    matches the incremental path.
 *
 * 2. **Local cache is partial** — the parent's `replyCount` is larger than
 *    (local undeleted replies + 1). That means the parent carries
 *    server-sourced `replyMeta` for replies we have not cached locally.
 *    We decrement `replyCount` by 1 (the optimistic +1 we applied at send
 *    time) and leave `replyTime` / `replyContactIds` untouched so we do
 *    not collapse server-known thread summary to a partial local view.
 *
 * Caller must have already removed the deleted reply row from the `posts`
 * table before invoking this helper; the "alive replies" count is taken
 * from the current DB state.
 */
export const undoOptimisticReplyBump = createWriteQuery(
  'undoOptimisticReplyBump',
  async ({ parentId }: { parentId: string }, ctx: QueryCtx) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      const parentRows = await txCtx.db
        .select()
        .from($posts)
        .where(eq($posts.id, parentId));
      const parent = parentRows[0];
      if (!parent) return;

      const optimisticReplyBumpCount = parent.optimisticReplyBumpCount ?? 0;
      if (optimisticReplyBumpCount <= 0) {
        return;
      }

      const aliveReplies = await txCtx.db
        .select({
          authorId: $posts.authorId,
          sentAt: $posts.sentAt,
        })
        .from($posts)
        .where(
          and(
            eq($posts.parentId, parentId),
            or(isNull($posts.isDeleted), eq($posts.isDeleted, false))
          )
        );

      const currentReplyCount = parent.replyCount ?? 0;
      const aliveCount = aliveReplies.length;
      // The deleted failed reply row has already been removed from the DB by
      // the time this helper runs. If the local cache fully backs the parent's
      // current reply summary, the parent should still be exactly one ahead of
      // the surviving reply rows; other still-alive optimistic replies are
      // already included in `aliveCount`.
      const localCacheIsComplete = currentReplyCount === aliveCount + 1;

      if (localCacheIsComplete) {
        // Preserve the same recency semantics as the incremental path in
        // `addReplyToPost` → `appendContactIdToReplies`: fold surviving
        // replies in chronological order, and for each author remove any
        // prior occurrence and re-append. Most recent distinct replier
        // ends up at the end.
        const sortedReplies = [...aliveReplies].sort(
          (a, b) => (a.sentAt ?? 0) - (b.sentAt ?? 0)
        );
        let replyTime: number | null = null;
        let replyContactIds: string[] = [];
        for (const reply of sortedReplies) {
          if (
            reply.sentAt != null &&
            (replyTime == null || reply.sentAt > replyTime)
          ) {
            replyTime = reply.sentAt;
          }
          if (reply.authorId) {
            replyContactIds = appendContactIdToReplies(
              replyContactIds,
              reply.authorId
            );
          }
        }
        return txCtx.db
          .update($posts)
          .set({
            replyCount: aliveCount,
            replyTime,
            replyContactIds,
            optimisticReplyBumpCount: Math.max(optimisticReplyBumpCount - 1, 0),
          })
          .where(eq($posts.id, parentId));
      }

      // Partial cache: server-sourced reply summary may cover replies we
      // never cached locally. Only undo the optimistic `+1` bump and leave
      // `replyTime` / `replyContactIds` intact.
      return txCtx.db
        .update($posts)
        .set({
          replyCount: Math.max(currentReplyCount - 1, 0),
          optimisticReplyBumpCount: Math.max(optimisticReplyBumpCount - 1, 0),
        })
        .where(eq($posts.id, parentId));
    });
  },
  ['posts']
);

/**
 * Repoint `channels.lastPostId` / `lastPostAt` to the newest remaining
 * previewable (non-reply, non-deleted) top-level post, or null them if no
 * such post exists. Used after a delete to keep chat-list / channel
 * preview state in sync without waiting for a sync repair.
 */
export const recomputeChannelLastPost = createWriteQuery(
  'recomputeChannelLastPost',
  async ({ channelId }: { channelId: string }, ctx: QueryCtx) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      const newest = await txCtx.db
        .select({ id: $posts.id, receivedAt: $posts.receivedAt })
        .from($posts)
        .where(and(eq($posts.channelId, channelId), previewablePost))
        .orderBy(desc($posts.receivedAt))
        .limit(1);
      const head = newest[0];
      await txCtx.db
        .update($channels)
        .set({
          lastPostId: head?.id ?? null,
          lastPostAt: head?.receivedAt ?? null,
        })
        .where(eq($channels.id, channelId));

      // If the channel belongs to a group, re-derive the group's
      // `lastPostId` / `lastPostAt` from the channel with the newest
      // updated `lastPostAt` in that group. Needed so chat-list and
      // group-list previews stay consistent immediately after a local
      // hard-delete, without waiting for a later sync repair.
      const channelRow = await txCtx.db
        .select({ groupId: $channels.groupId })
        .from($channels)
        .where(eq($channels.id, channelId))
        .limit(1);
      const groupId = channelRow[0]?.groupId;
      if (!groupId) return;

      // Only consider sibling channels that still have a valid preview.
      // A channel can be in a stale shape where `lastPostId` has already
      // been nulled but `lastPostAt` still carries the old timestamp; that
      // row must not win the group-head race and blank out a sibling that
      // still has a real preview to offer.
      const newestGroupChannel = await txCtx.db
        .select({
          lastPostId: $channels.lastPostId,
          lastPostAt: $channels.lastPostAt,
        })
        .from($channels)
        .where(
          and(eq($channels.groupId, groupId), isNotNull($channels.lastPostId))
        )
        .orderBy(desc($channels.lastPostAt))
        .limit(1);
      const groupHead = newestGroupChannel[0];
      await txCtx.db
        .update($groups)
        .set({
          lastPostId: groupHead?.lastPostId ?? null,
          lastPostAt: groupHead?.lastPostAt ?? null,
        })
        .where(eq($groups.id, groupId));
    });
  },
  ['channels', 'groups']
);

export const getPendingPosts = createReadQuery(
  'getPendingPosts',
  (channelId: string, ctx: QueryCtx) => {
    return ctx.db.query.posts.findMany({
      where: and(
        eq($posts.channelId, channelId),
        isNotNull($posts.deliveryStatus),
        nonReplyPost,
        // Exclude only truly local-only deleted sends. Deleted rows whose
        // `deliveryStatus` is `'sent'` or `'needs_verification'` may still
        // be server-backed but not yet sequenced; keep them as a DB-backed
        // tombstone source so the channel remount path still renders them
        // before the sequenced `addPost` arrives. Enqueued / pending rows
        // are still in-flight and also remain visible — they either reach
        // `'sent'` (stay as tombstone) or `'failed'` (vanish on next tick).
        //
        // SQL NULL handling: `isDeleted` is a nullable boolean. A bare
        // `not(and(eq(isDeleted, true), ...))` would evaluate to NULL for
        // rows where `isDeleted IS NULL`, which SQL treats as filter-out.
        // Enumerate the keep condition explicitly instead.
        or(
          isNull($posts.isDeleted),
          eq($posts.isDeleted, false),
          not(eq($posts.deliveryStatus, 'failed'))
        )
      ),
    });
  },
  ['posts']
);

/**
 * Rows that are still in-flight from the sender's perspective, used by
 * `syncChannelWithBackoff` to decide whether delivery polling should
 * continue. Unlike `getPendingPosts` (UI merge input), this does NOT
 * exclude `isDeleted` rows — a user can delete a post mid-flight, and the
 * server still needs to acknowledge the original send before anything is
 * truly settled. `failed` and `needs_verification` are handled by dedicated
 * retry / verification flows, so they are not treated as "still delivering".
 *
 * Server-acknowledged but unsequenced rows (`deliveryStatus: 'sent'` while
 * still `sequenceNum === 0`) are also included: `markPostSent` sets the
 * status before the sequenced `addPost` event arrives with a real sequence
 * number, and if that follow-up event is delayed or lost the delivery loop
 * must keep polling `syncPosts` until the row reconciles. Once the
 * sequenced `addPost` lands (`sequenceNum > 0`), the row drops out of this
 * query and the backoff can settle.
 */
export const getDeliveryPendingPosts = createReadQuery(
  'getDeliveryPendingPosts',
  (channelId: string, ctx: QueryCtx) => {
    return ctx.db.query.posts.findMany({
      where: and(
        eq($posts.channelId, channelId),
        nonReplyPost,
        isNotNull($posts.deliveryStatus),
        or(
          eq($posts.deliveryStatus, 'enqueued'),
          eq($posts.deliveryStatus, 'pending'),
          and(eq($posts.deliveryStatus, 'sent'), eq($posts.sequenceNum, 0))
        )
      ),
    });
  },
  ['posts']
);

export const getEnqueuedPosts = createReadQuery(
  'getEnqueuedPosts',
  (ctx: QueryCtx) => {
    return ctx.db.query.posts.findMany({
      where: eq($posts.deliveryStatus, 'enqueued'),
      with: {
        channel: true,
      },
    });
  },
  ['posts']
);

export const getPostWithRelations = createReadQuery(
  'getPostWithRelations',
  async ({ id }: { id: string }, ctx: QueryCtx): Promise<Post | null> => {
    return ctx.db.query.posts
      .findFirst({
        where: eq($posts.id, id),
        with: {
          author: true,
          reactions: {
            with: {
              contact: true,
            },
          },
          threadUnread: true,
          volumeSettings: true,
        },
      })
      .then(returnNullIfUndefined);
  },
  // Invalidation for ['post', id] queries is driven by changeListener's
  // per-post events (see db/changeListener.ts). The broad table-level
  // invalidation path would re-stale every cached per-post entry on any
  // posts-table mutation; the targeted path only touches the specific post.
  []
);

// Resolves a post by the author's send time when the canonical id is
// unknown — e.g. context lens output ids encode the bot's send time, while
// channel posts are keyed by host receipt time.
export const getPostBySentAt = createReadQuery(
  'getPostBySentAt',
  async (
    {
      channelId,
      authorId,
      sentAt,
    }: { channelId: string; authorId: string; sentAt: number },
    ctx: QueryCtx
  ): Promise<Post | null> => {
    return ctx.db.query.posts
      .findFirst({
        where: and(
          eq($posts.channelId, channelId),
          eq($posts.authorId, authorId),
          eq($posts.sentAt, sentAt)
        ),
      })
      .then(returnNullIfUndefined);
  },
  ['posts']
);

// All three readers join members.contact, which can change independently of membership.
const groupDetailDependencies: TableName[] = [
  ...channelJoinTables,
  'contacts',
  'channelUnreads',
  'groupUnreads',
  'volumeSettings',
  'groupJoinRequests',
  'groupMemberBans',
  'groupNavSections',
  'groupNavSectionChannels',
];

export const getPersonalGroup = createReadQuery(
  'getPersonalGroup',
  async (ctx: QueryCtx) => {
    const currentUserId = getCurrentUserId();
    const groupId = `${currentUserId}/${domain.PersonalGroupSlugs.slug}`;
    const group = await getGroup({ id: groupId }, ctx);
    return group;
  },
  groupDetailDependencies
);

export const getBotHomeGroup = createReadQuery(
  'getBotHomeGroup',
  async (ctx: QueryCtx) => {
    const currentUserId = getCurrentUserId();
    const groupId = `${currentUserId}/${domain.BotHomeGroupSlugs.slug}`;
    const group = await getGroup({ id: groupId }, ctx);
    return group;
  },
  groupDetailDependencies
);

function groupRelations(
  db: QueryCtx['db'],
  user: string,
  includeUnjoinedChannels: boolean
) {
  return {
    unread: true,
    pin: true,
    channels: {
      where: includeUnjoinedChannels
        ? undefined
        : (channel: typeof $channels._.columns) =>
            and(
              eq(channel.currentUserIsMember, true),
              canReadCachedChannel(db, user, channel)
            ),
      with: {
        lastPost: true,
        unread: true,
        volumeSettings: true,
        writerRoles: true,
        readerRoles: true,
      },
    },
    roles: true,
    members: {
      with: {
        contact: true,
        roles: true,
      },
    },
    joinRequests: true,
    bannedMembers: true,
    // In their saved order: rows land in the table in whatever order
    // this device learned of them, such as a new section after the rest.
    // A section added since the last full sync has no index yet and
    // sorts first, which is where the backend puts a new section.
    navSections: {
      orderBy: asc($groupNavSections.sectionIndex),
      with: {
        channels: true,
      },
    },
    volumeSettings: true,
  } as const;
}

// Drizzle accepts either JSON or parsed rows for a relation. Give it only
// the changed rows, then put the mapped results back in SQL order. A grant
// to one member should not rebuild thousands of unrelated profiles.
function reuseGroupRows<T>(
  row: unknown[],
  index: number,
  previousRow: unknown[],
  previous: T[]
) {
  if (row[index] === previousRow[index]) {
    row[index] = [];
    return () => previous;
  }

  const before: unknown[] = JSON.parse(previousRow[index] as string);
  const current: unknown[] = JSON.parse(row[index] as string);
  const same = current.map((item, i) => isEqual(item, before[i]));
  row[index] = current.filter((_, i) => !same[i]);
  return (changed: T[]) => {
    let next = 0;
    return same.map((reuse, i) => (reuse ? previous[i] : changed[next++]));
  };
}

function prepareGroupRead(db: QueryCtx['db'], user: string) {
  const relations = groupRelations(db, user, false);
  const query = db.query.groups.findFirst({
    where: eq($groups.id, sql.placeholder('id')),
    with: relations,
  });
  const statement = query.prepare();
  if (!(statement instanceof RemotePreparedQuery)) {
    return async (id: string) => (await statement.get({ id })) ?? null;
  }

  // Drizzle returns the relations as JSON columns after the group's own
  // columns, in the order of the with clause. Compare the complete JSON so
  // edits to a contact, permission or last post also invalidate the array.
  const fields = [
    ...Object.keys(getTableColumns($groups)),
    ...Object.keys(relations),
  ];
  const membersIndex = fields.indexOf('members');
  const channelsIndex = fields.indexOf('channels');
  type Result = NonNullable<Awaited<typeof query>>;
  const previous = new WeakMap<
    readonly unknown[],
    { row: unknown[]; value: Result }
  >();

  async function read(id: string, queryKey: readonly unknown[]) {
    const [row] = (await statement.values({ id })) as unknown[][];
    if (!row) {
      previous.delete(queryKey);
      return null;
    }
    const last = previous.get(queryKey);
    const input = row.slice();
    const restoreMembers =
      last && reuseGroupRows(input, membersIndex, last.row, last.value.members);
    const restoreChannels =
      last &&
      reuseGroupRows(input, channelsIndex, last.row, last.value.channels);
    const value = statement.mapGetResult(input) as Result;
    if (restoreMembers) value.members = restoreMembers(value.members);
    if (restoreChannels) value.channels = restoreChannels(value.channels);
    previous.set(queryKey, { row, value });
    return value;
  }
  return read;
}

const getGroupRead = preparePerDatabase(prepareGroupRead);

export const getGroup = createReadQuery(
  'getGroup',
  async (
    {
      id,
      includeUnjoinedChannels = false,
      queryKey,
    }: {
      id: string;
      includeUnjoinedChannels?: boolean;
      queryKey?: readonly unknown[];
    },
    ctx: QueryCtx
  ) => {
    if (queryKey && !includeUnjoinedChannels) {
      const read = getGroupRead(ctx.db);
      return read(id, queryKey);
    }
    return ctx.db.query.groups
      .findFirst({
        where: eq($groups.id, id),
        with: groupRelations(
          ctx.db,
          getCurrentUserId(),
          includeUnjoinedChannels
        ),
      })
      .then(returnNullIfUndefined);
  },
  groupDetailDependencies
);

export const getGroupByChannel = createReadQuery(
  'getGroupByChannel',
  async (channelId: string, ctx: QueryCtx) => {
    const channel = await ctx.db.query.channels.findFirst({
      where: (channels, { eq }) => eq(channels.id, channelId),
    });

    if (!channel || !channel.groupId) return null;

    return ctx.db.query.groups
      .findFirst({
        where: (groups, { eq }) => eq(groups.id, channel.groupId!),
        with: {
          channels: true,
          roles: true,
          members: true,
        },
      })
      .then(returnNullIfUndefined);
  },
  ['channels', 'groups']
);

export const insertBlockedContacts = createWriteQuery(
  'insertBlockedContacts',
  async ({ blockedIds }: { blockedIds: string[] }, ctx: QueryCtx) => {
    if (blockedIds.length === 0) return;

    const blockedContacts: Contact[] = blockedIds.map((id) => ({
      id,
      isBlocked: true,
    }));

    return ctx.db
      .insert($contacts)
      .values(blockedContacts)
      .onConflictDoUpdate({
        target: $contacts.id,
        set: conflictUpdateSet($contacts.isBlocked),
      });
  },
  ({ blockedIds }) => (blockedIds.length ? ['contacts'] : [])
);

export const getBlockedUsers = createReadQuery(
  'getBlockedUsers',
  async (ctx: QueryCtx) => {
    return ctx.db.query.contacts.findMany({
      where: eq($contacts.isBlocked, true),
    });
  },
  ['contacts']
);

export const getContacts = createReadQuery(
  'getContacts',
  async (ctx: QueryCtx) => {
    return ctx.db.query.contacts.findMany({
      with: {
        pinnedGroups: {
          with: {
            group: true,
          },
        },
        attestations: {
          with: {
            attestation: true,
          },
        },
      },
    });
  },
  ['contacts', 'contactGroups', 'contactAttestations', 'attestations']
);

export const getContactsBatch = createReadQuery(
  'getContactsBatch',
  async ({ contactIds }: { contactIds: string[] }, ctx: QueryCtx) => {
    if (contactIds.length === 0) return [];
    return ctx.db.query.contacts.findMany({
      where: (contacts, { inArray }) => inArray(contacts.id, contactIds),
    });
  },
  ['contacts']
);

export const getContactSuggestionCandidates = createReadQuery(
  'getContactSuggestionCandidates',
  async (contactIds: string[], ctx: QueryCtx) => {
    if (!contactIds.length) return [];
    const rows = await ctx.db
      .select({ id: $contacts.id })
      .from($contacts)
      .where(
        and(
          inArray($contacts.id, contactIds),
          or(isNull($contacts.isContact), eq($contacts.isContact, false)),
          or(
            isNull($contacts.isContactSuggestion),
            eq($contacts.isContactSuggestion, false)
          ),
          ne($contacts.nickname, '')
        )
      )
      // Keep the original contact list order when taking the first six.
      .orderBy(sql`rowid`);
    return rows.map((row) => row.id);
  },
  ['contacts']
);

export const getContactsCount = createReadQuery(
  'getContactsCount',
  async (ctx: QueryCtx) => {
    const result = await ctx.db.select({ count: count() }).from($contacts);
    return result[0].count;
  },
  ['contacts']
);

export const markContactSuggestions = createWriteQuery(
  'markContactSuggestions',
  async (contactIds: string[], ctx: QueryCtx) => {
    if (!contactIds.length) return;
    await ctx.db
      .update($contacts)
      .set({ isContactSuggestion: true })
      .where(inArray($contacts.id, contactIds));
  },
  (ids) => (ids.length ? ['contacts'] : [])
);

export const getContact = createReadQuery(
  'getContact',
  async ({ id }: { id: string }, ctx: QueryCtx) => {
    return ctx.db.query.contacts
      .findFirst({
        where: (contacts, { eq }) => eq(contacts.id, id),
        with: {
          pinnedGroups: {
            with: {
              group: true,
            },
          },
          attestations: {
            with: {
              attestation: true,
            },
          },
        },
      })
      .then(returnNullIfUndefined);
  },
  ['contacts', 'contactGroups', 'groups', 'contactAttestations', 'attestations']
);

export const getProfileFields = createReadQuery(
  'getProfileFields',
  async (id: string, ctx: QueryCtx) =>
    ctx.db
      .select({
        peerNickname: $contacts.peerNickname,
        status: $contacts.status,
        bio: $contacts.bio,
        peerAvatarImage: $contacts.peerAvatarImage,
        coverImage: $contacts.coverImage,
        color: $contacts.color,
      })
      .from($contacts)
      .where(eq($contacts.id, id))
      .get(),
  ['contacts']
);

export const updateContact = createWriteQuery(
  'updateContact',
  async (contact: Partial<Contact> & { id: string }, ctx: QueryCtx) => {
    return ctx.db
      .update($contacts)
      .set(contact)
      .where(eq($contacts.id, contact.id));
  },
  ['contacts']
);

export const markContactsAsMatched = createWriteQuery(
  'markContactsAsMatched',
  async (
    { contactIds, matchedAt }: { contactIds: string[]; matchedAt: number },
    ctx: QueryCtx
  ) => {
    if (!contactIds.length) return;
    return ctx.db
      .update($contacts)
      .set({ matchedAt })
      .where(inArray($contacts.id, contactIds));
  },
  ({ contactIds }) => (contactIds.length ? ['contacts'] : [])
);

export const clearContactsMatchedAt = createWriteQuery(
  'clearContactsMatchedAt',
  async (_: void, ctx: QueryCtx) => {
    return ctx.db
      .update($contacts)
      .set({ matchedAt: null })
      .where(isNotNull($contacts.matchedAt));
  },
  ['contacts']
);

export const resetContactAttestations = createWriteQuery(
  'resetContactAttestations',
  async (
    {
      contactId,
      attestations,
    }: { contactId: string; attestations?: ContactAttestation[] | null },
    ctx: QueryCtx
  ) => {
    if (attestations?.length) {
      await ctx.db.delete($attestations).where(
        and(
          notInArray(
            $attestations.id,
            attestations.map((a) => a.attestationId)
          ),
          eq($attestations.contactId, contactId)
        )
      );
      await ctx.db
        .insert($attestations)
        .values(attestations.map((a) => a.attestation as Attestation))
        .onConflictDoNothing();
      await ctx.db
        .insert($contactAttestations)
        .values(attestations)
        .onConflictDoNothing();
    } else {
      await ctx.db
        .delete($contactAttestations)
        .where(eq($contactAttestations.contactId, contactId));
    }
  },
  ['contactAttestations']
);

export const upsertContactFields = createWriteQuery(
  'upsertContactFields',
  async (contact: Contact, ctx: QueryCtx) => {
    // A peer update can omit isContact. Only default it on insert.
    const { isContact = false } = contact;
    await ctx.db
      .insert($contacts)
      .values({ ...contact, isContact })
      .onConflictDoUpdate({ target: $contacts.id, set: contact });
  },
  ['contacts']
);

export const upsertContact = createWriteQuery(
  'upsertContact',
  async (contact: Contact, ctx: QueryCtx) => {
    await withTransactionCtx(ctx, async (txCtx) => {
      await upsertContactFields(contact, txCtx);
      await resetContactAttestations(
        { contactId: contact.id, attestations: contact.attestations },
        txCtx
      );
    });
  },
  ['contacts', 'contactAttestations']
);

export const getUserContacts = createReadQuery(
  'getUserContacts',
  async (ctx: QueryCtx) => {
    return ctx.db.query.contacts.findMany({
      where: and(eq($contacts.isContact, true)),
      with: {
        pinnedGroups: {
          with: {
            group: true,
          },
        },
        attestations: {
          with: {
            attestation: true,
          },
        },
      },
    });
  },
  ['contacts', 'contactGroups', 'contactAttestations', 'attestations']
);

export const getSuggestedContacts = createReadQuery(
  'getSuggestedContacts',
  async (ctx: QueryCtx) => {
    const currentUserId = getCurrentUserId();
    return ctx.db.query.contacts.findMany({
      where: and(
        eq($contacts.isContact, false),
        eq($contacts.isContactSuggestion, true),
        not(eq($contacts.id, currentUserId))
      ),
      with: {
        pinnedGroups: {
          with: {
            group: true,
          },
        },
      },
    });
  },
  ['contacts', 'contactGroups']
);

export const addPinnedGroup = createWriteQuery(
  'addPinnedGroup',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    const currentUserId = getCurrentUserId();
    return ctx.db.insert($contactGroups).values({
      contactId: currentUserId,
      groupId,
    });
  },
  ['contactGroups', 'contacts']
);

export const removePinnedGroup = createWriteQuery(
  'removePinnedGroup',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    const currentUserId = getCurrentUserId();
    return ctx.db.delete($contactGroups).values({
      contactId: currentUserId,
      groupId,
    });
  },
  ['contactGroups', 'contacts']
);

export const setPinnedGroups = createWriteQuery(
  'setPinnedGroups',
  async ({ groupIds }: { groupIds: string[] }, ctx: QueryCtx) => {
    const currentUserId = getCurrentUserId();
    await ctx.db
      .delete($contactGroups)
      .where(eq($contactGroups.contactId, currentUserId));

    if (groupIds.length !== 0) {
      const newGroups = groupIds.map((groupId) => ({
        contactId: currentUserId,
        groupId,
      }));
      await ctx.db.insert($contactGroups).values(newGroups);
    }
  },
  ['contactGroups', 'contacts']
);

export const insertContact = createWriteQuery(
  'insertContact',
  async (contact: Contact, ctx: QueryCtx) => {
    await withTransactionCtx(ctx, async (txCtx) => {
      await txCtx.db
        .insert($contacts)
        .values(contact)
        .onConflictDoUpdate({
          target: $contacts.id,
          set: conflictUpdateSetAll($contacts),
        });

      await resetContactAttestations(
        { contactId: contact.id, attestations: contact.attestations },
        txCtx
      );
    });
  },
  ['contacts']
);

type UnreadTable =
  | typeof $groupUnreads
  | typeof $channelUnreads
  | typeof $threadUnreads;
type SnapshotTable = typeof $contacts | UnreadTable;

// These snapshots contain only text, integers and booleans, with no column
// defaults. Match Drizzle's insert order and leave generated fields to SQLite.
// One JSON parameter replaces thousands of bindings on the main thread.
function snapshotRows<T extends SnapshotTable>(table: T) {
  const fields = Object.entries(getTableColumns(table))
    .filter(([, column]) => !column.generated)
    .map(([key]) => key as keyof T['$inferInsert']);
  const values = fields.map((_, i) => snapshotValue(i));
  const projection = sql.join(values, sql`, `);
  return {
    column: (key: keyof T['$inferInsert']) => values[fields.indexOf(key)],
    insert(db: QueryCtx['db'], batch: T['$inferInsert'][], filter = sql`true`) {
      const insert = db.insert<SnapshotTable>(table);
      if (batch.length === 1) return insert.values(batch);
      const rows = batch.map((row) => fields.map((key) => row[key]));
      // SQLite requires WHERE before ON CONFLICT in INSERT ... SELECT.
      return insert.select(sql`
        SELECT ${projection} FROM json_each(${JSON.stringify(rows)}) AS snapshot
        WHERE ${filter}
      `);
    },
  };
}

const contactRows = snapshotRows($contacts);
const SNAPSHOT_BATCH_SIZE = 500;

async function writeContacts(
  contactsData: Contact[],
  ctx: QueryCtx,
  // `fillMissingOnly` writes rows we don't have and leaves the ones we do
  // alone. It exists for sources that are not authoritative — a snapshot of an
  // earlier sync, whose fields may already have been superseded by a live
  // update (see loadCachedContacts).
  { fillMissingOnly }: { fillMissingOnly: boolean }
) {
  const currentUserId = getCurrentUserId();
  if (!contactsData.length) return [];

  const contactGroups = contactsData.flatMap(
    (contact) => contact.pinnedGroups || []
  );

  const contactAttestations = contactsData.flatMap(
    (contact) =>
      contact.attestations?.filter(
        (a) => a.attestation && a.contactId !== currentUserId
      ) || []
  );

  const targetGroups = contactGroups.map((g): Group => {
    const { host: hostUserId } = parseGroupId(g.groupId);
    return {
      id: g.groupId,
      hostUserId,
      privacy: g.group?.privacy,
      currentUserIsMember: false,
      currentUserIsHost: currentUserId === hostUserId,
    };
  });

  return withTransactionCtx(ctx, async (txCtx) => {
    const effects = new Set<TableName>();
    // Check the id first so a cache hit skips decoding the rest of the
    // profile.
    const filter = fillMissingOnly
      ? notExists(
          txCtx.db
            .select({ id: $contacts.id })
            .from($contacts)
            .where(eq($contacts.id, contactRows.column('id')))
        )
      : sql`true`;
    const current = conflictUpdateIfChanged($contacts, ['isBlocked']);
    await batchAction(
      contactsData,
      async (batch) => {
        const insert = contactRows.insert(txCtx.db, batch, filter);
        const changed = await (
          fillMissingOnly
            ? insert.onConflictDoNothing()
            : insert.onConflictDoUpdate({ target: $contacts.id, ...current })
        )
          .returning(changeMarker)
          .get();
        if (changed) effects.add('contacts');
      },
      SNAPSHOT_BATCH_SIZE
    );

    await batchAction(
      targetGroups,
      async (batch) => {
        const added = await txCtx.db
          .insert($groups)
          .values(batch)
          .onConflictDoNothing()
          .returning(changeMarker)
          .get();
        if (added) {
          effects.add('groups');
          effects.add('contactGroups');
        }
      },
      100
    );
    // TODO: Remove stale pinned groups
    await batchAction(contactGroups, async (batch) => {
      const added = await txCtx.db
        .insert($contactGroups)
        .values(batch)
        .onConflictDoNothing()
        .returning(changeMarker)
        .get();
      if (added) effects.add('contactGroups');
    });

    const attestations = contactAttestations.map(
      (a) => a.attestation as Attestation
    );
    // Only the ship can tell us a verification disappeared. Keep existing
    // ids so their contact links survive an unchanged sync.
    if (!fillMissingOnly) {
      const ids = JSON.stringify(attestations.map((a) => a.id));
      const removed = await txCtx.db
        .delete($attestations)
        .where(
          and(
            ne($attestations.contactId, currentUserId),
            sql`${$attestations.id} NOT IN (SELECT value FROM json_each(${ids}))`
          )
        )
        .returning(changeMarker)
        .get();
      if (removed) {
        effects.add('attestations');
        effects.add('contactAttestations');
      }
    }

    await batchAction(
      attestations,
      async (batch) => {
        const insert = txCtx.db.insert($attestations).values(batch);
        const changed = await (
          fillMissingOnly
            ? insert.onConflictDoNothing()
            : insert.onConflictDoUpdate({
                target: $attestations.id,
                ...conflictUpdateIfChanged($attestations),
              })
        )
          .returning(changeMarker)
          .get();
        if (changed) effects.add('attestations');
      },
      100
    );
    await batchAction(contactAttestations, async (batch) => {
      const added = await txCtx.db
        .insert($contactAttestations)
        .values(batch)
        .onConflictDoNothing()
        .returning(changeMarker)
        .get();
      if (added) effects.add('contactAttestations');
    });
    return [...effects];
  });
}

export const insertContacts = createWriteQuery(
  'insertContacts',
  (contactsData: Contact[], ctx: QueryCtx) =>
    writeContacts(contactsData, ctx, { fillMissingOnly: false }),
  (_, effects) => effects
);

// Contacts from a source that may be out of date: rows we lack are inserted,
// rows we already hold are left as they are.
export const insertMissingContacts = createWriteQuery(
  'insertMissingContacts',
  (contactsData: Contact[], ctx: QueryCtx) =>
    writeContacts(contactsData, ctx, { fillMissingOnly: true }),
  (_, effects) => effects
);

export const deleteContact = createWriteQuery(
  'deleteContact',
  async (contactId: string, ctx: QueryCtx) => {
    return ctx.db.delete($contacts).where(eq($contacts.id, contactId));
  },
  ['contacts']
);

function unreadWriter<T extends UnreadTable>(
  table: T,
  target: AnySQLiteColumn[]
) {
  const rows = snapshotRows(table);
  const update = conflictUpdateIfChanged(table);
  return async (unreads: T['$inferInsert'][], ctx: QueryCtx) => {
    let changed = false;
    await batchAction(
      unreads,
      async (batch) => {
        const result = await rows
          .insert(ctx.db, batch)
          .onConflictDoUpdate({ target, ...update })
          .returning(changeMarker)
          .get();
        if (result) changed = true;
      },
      SNAPSHOT_BATCH_SIZE
    );
    return changed;
  };
}

const writeGroupUnreads = unreadWriter($groupUnreads, [$groupUnreads.groupId]);
const writeChannelUnreads = unreadWriter($channelUnreads, [
  $channelUnreads.channelId,
]);
const writeThreadUnreads = unreadWriter($threadUnreads, [
  $threadUnreads.channelId,
  $threadUnreads.threadId,
]);

export const insertGroupUnreads = createWriteQuery(
  'insertGroupUnreads',
  async (unreads: GroupUnread[], ctx: QueryCtx) => {
    if (!unreads.length) return false;
    return withTransactionCtx(ctx, (txCtx) =>
      writeGroupUnreads(unreads, txCtx)
    );
  },
  (_, changed) => (changed ? ['groupUnreads'] : [])
);

export const insertBaseUnread = createWriteQuery(
  'insertBaseUnread',
  async (unread: BaseUnread, ctx: QueryCtx) => {
    logger.log('insertBaseUnread', unread);
    const result = await ctx.db
      .insert($baseUnreads)
      .values([unread])
      .onConflictDoUpdate({
        target: $baseUnreads.id,
        set: unread,
      });

    notifyWriteObservers(ObservableField.BaseUnread, unread);

    return result;
  },
  ['baseUnreads']
);

export const updateGroupUnreadCount = createWriteQuery(
  'updateGroupUnreadCount',
  async (
    { groupId, decrement }: { groupId: string; decrement: number },
    ctx: QueryCtx
  ) => {
    const existingUnread = await ctx.db.query.groupUnreads.findFirst({
      where: eq($groupUnreads.groupId, groupId),
    });

    if (existingUnread) {
      const existingCount = existingUnread.count ?? 0;
      const nextCount = existingCount - decrement;
      if (existingCount && nextCount >= 0) {
        const remainingNotifyCount =
          nextCount === 0
            ? await getNotifyingChildChannelCountByGroup(ctx, groupId)
            : null;
        return ctx.db
          .update($groupUnreads)
          .set({
            count: nextCount,
            ...(remainingNotifyCount !== null
              ? {
                  notify: remainingNotifyCount > 0,
                  notifyCount: remainingNotifyCount,
                }
              : {}),
          })
          .where(eq($groupUnreads.groupId, groupId));
      }
    }
  },
  ['groupUnreads']
);

export const clearGroupUnread = createWriteQuery(
  'clearGroupUnread',
  async (groupId: string, ctx: QueryCtx) => {
    return ctx.db
      .update($groupUnreads)
      .set({ notifyCount: 0, count: 0, notify: false })
      .where(eq($groupUnreads.groupId, groupId));
  },
  ['groupUnreads']
);

export const insertChannelUnreads = createWriteQuery(
  'insertChannelUnreads',
  async (unreads: ChannelUnread[], ctx: QueryCtx) => {
    if (!unreads.length) return false;

    logger.log('insertChannelUnreads', unreads.length);
    return withTransactionCtx(ctx, async (txCtx) => {
      const changed = await writeChannelUnreads(unreads, txCtx);
      const threads = unreads.flatMap((u) => u.threadUnreads ?? []);
      const threadsChanged = await writeThreadUnreads(threads, txCtx);
      return { changed, threadsChanged };
    });
  },
  (_, result) => {
    if (!result) return [];
    if (result.threadsChanged) return ['channelUnreads', 'threadUnreads'];
    return result.changed ? ['channelUnreads'] : [];
  }
);

export const clearChannelUnread = createWriteQuery(
  'clearChannelUnread',
  async (channelId: string, ctx: QueryCtx) => {
    const hasThreadNotification = await hasNotifyingThreadUnreadByChannel(
      ctx,
      channelId
    );
    return ctx.db
      .update($channelUnreads)
      .set({
        count: 0,
        countWithoutThreads: 0,
        notify: hasThreadNotification,
        firstUnreadPostId: null,
      })
      .where(eq($channelUnreads.channelId, channelId));
  },
  ['channelUnreads']
);

export const updateChannelUnreadCount = createWriteQuery(
  'updateChannelUnreadCount',
  async (
    { channelId, decrement }: { channelId: string; decrement: number },
    ctx: QueryCtx
  ) => {
    const existingUnread = await ctx.db.query.channelUnreads.findFirst({
      where: eq($channelUnreads.channelId, channelId),
    });

    if (existingUnread) {
      const existingCount = existingUnread.count ?? 0;
      const nextCount = existingCount - decrement;
      if (existingCount && nextCount >= 0) {
        const hasThreadNotification =
          nextCount === 0
            ? await hasNotifyingThreadUnreadByChannel(ctx, channelId)
            : null;
        return ctx.db
          .update($channelUnreads)
          .set({
            count: nextCount,
            ...(hasThreadNotification !== null
              ? { notify: hasThreadNotification }
              : {}),
          })
          .where(eq($channelUnreads.channelId, channelId));
      }
    }
  },
  ['channelUnreads']
);

export const insertThreadUnreads = createWriteQuery(
  'insertThreadUnreads',
  async (unreads: ThreadUnreadState[], ctx: QueryCtx) => {
    if (!unreads.length) return false;
    return withTransactionCtx(ctx, (txCtx) =>
      writeThreadUnreads(unreads, txCtx)
    );
  },
  (_, changed) => (changed ? ['threadUnreads', 'channelUnreads'] : [])
);

type ChannelThreads = { channelId: string; threadIds?: string[] };

function channelThreadsPredicate({ channelId, threadIds }: ChannelThreads) {
  // A snapshot can exceed SQLite's parameter limit. Use the composite
  // channel/thread key without binding a separate parameter per thread.
  return and(
    eq($threadUnreads.channelId, channelId),
    threadIds &&
      sql`${$threadUnreads.threadId} IN (SELECT value FROM json_each(${JSON.stringify(threadIds)}))`
  );
}

export const getThreadUnreadsByChannel = createReadQuery(
  'getThreadUnreadsByChannel',
  async (
    { excludeRead, ...threads }: ChannelThreads & { excludeRead?: boolean },
    ctx: QueryCtx
  ): Promise<ThreadUnreadState[]> => {
    return ctx.db.query.threadUnreads.findMany({
      where: and(
        channelThreadsPredicate(threads),
        excludeRead ? threadUnreadActivityPredicate() : undefined
      ),
    });
  },
  ['threadUnreads']
);

/** The preview an activity row shows is two lines; this is plenty for that. */
const WORKSPACE_ACTIVITY_PREVIEW_CHARS = 200;
const workspaceActivityPreviewText = sql<
  string | null
>`substr(${$posts.textContent}, 1, ${WORKSPACE_ACTIVITY_PREVIEW_CHARS})`;

function joinedChannelIds(ctx: QueryCtx, groupId?: string) {
  return ctx.db
    .select({ id: $channels.id })
    .from($channels)
    .innerJoin($groups, eq($groups.id, $channels.groupId))
    .where(
      and(
        groupId === undefined ? undefined : eq($channels.groupId, groupId),
        eq($groups.currentUserIsMember, true),
        eq($channels.currentUserIsMember, true),
        canReadCachedChannel(ctx.db, getCurrentUserId())
      )
    );
}

async function getJoinedChannelIds(groupId: string, ctx: QueryCtx) {
  const channels = await joinedChannelIds(ctx, groupId);
  return channels.map((channel) => channel.id);
}

/**
 * Whether `authorId` is someone the viewer blocked. Activity leaves their
 * posts, files and notes out, as the chat hides their messages.
 */
function authorIsBlocked(authorId: SQLWrapper) {
  return sql`EXISTS (SELECT 1 FROM ${$contacts} WHERE ${$contacts.id} = ${authorId} AND ${$contacts.isBlocked} = 1)`;
}

/** The posts workspace activity counts, the same rule as its grouping uses. */
function workspaceActivityPostsWhere(channelIds: string[], since: number) {
  return and(
    not(authorIsBlocked($posts.authorId)),
    inArray($posts.channelId, channelIds),
    gte($posts.sentAt, since),
    inArray($posts.type, ['chat', 'reply', 'block', 'note']),
    or(isNull($posts.isDeleted), eq($posts.isDeleted, false)),
    or(isNull($posts.hidden), eq($posts.hidden, false)),
    or(isNull($posts.isSequenceStub), eq($posts.isSequenceStub, false)),
    or(isNull($posts.deliveryStatus), ne($posts.deliveryStatus, 'failed'))
  );
}

/**
 * Whether a post mentions `currentUserId`: the same test as
 * logic.postMentions, by name or through @all, stored as a `sect` of null.
 */
function mentionsViewerSql(currentUserId: string | null) {
  return currentUserId
    ? sql<boolean>`(instr(${$posts.content}, ${asStoredContent(`"ship":"${currentUserId}"`)}) > 0 OR instr(${$posts.content}, ${asStoredContent('"sect":null')}) > 0)`.mapWith(
        Boolean
      )
    : sql<boolean>`0`.mapWith(Boolean);
}

/**
 * How `text` appears in a post's stored content. Posts are written with their
 * story already stringified into a JSON column, so the column holds a JSON
 * string and the story's quotes are escaped.
 */
function asStoredContent(text: string) {
  return JSON.stringify(text).slice(1, -1);
}

/**
 * The posts a group's Activity screen and main chat lines are built from:
 * those sent in its joined channels since `since`, oldest first, optionally
 * only those sent after `after` and up to `until`. Only the columns the rows use are read; mentions of
 * `currentUserId` are found in SQL rather than by returning every post's
 * content, and the preview text is shortened.
 */
export const getWorkspaceActivityPosts = createReadQuery(
  'getWorkspaceActivityPosts',
  async (
    {
      groupId,
      since,
      after,
      until,
      currentUserId,
    }: {
      groupId: string;
      since: number;
      after?: number;
      until?: number;
      currentUserId: string | null;
    },
    ctx: QueryCtx
  ): Promise<WorkspaceActivityPost[]> => {
    const channelIds = await getJoinedChannelIds(groupId, ctx);
    if (!channelIds.length) {
      return [];
    }
    const mentionsViewer = mentionsViewerSql(currentUserId);
    return ctx.db
      .select({
        id: $posts.id,
        channelId: $posts.channelId,
        parentId: $posts.parentId,
        type: $posts.type,
        authorId: $posts.authorId,
        sentAt: $posts.sentAt,
        receivedAt: $posts.receivedAt,
        title: $posts.title,
        textContent: workspaceActivityPreviewText,
        mentionsViewer,
      })
      .from($posts)
      .where(
        and(
          workspaceActivityPostsWhere(channelIds, since),
          after === undefined ? undefined : gt($posts.sentAt, after),
          until === undefined ? undefined : lte($posts.sentAt, until)
        )
      )
      .orderBy(asc($posts.sentAt), asc($posts.id));
  },
  ['posts', ...channelJoinTables, 'contacts']
);

/** A file added to one of a workspace's Buckets. Times are in seconds. */
export interface WorkspaceActivityFile {
  channelId: string;
  entryId: number;
  parentId: number | null;
  createdBy: string;
  createdAt: number;
}

/** A note created or changed in one of a workspace's Notes channels. */
export interface WorkspaceActivityNote {
  channelId: string;
  noteId: string;
  authorId: string;
  /** When its latest event was. */
  at: number;
  title: string | null;
  /** The latest event is an edit, not the note's creation. */
  edited: boolean;
}

/**
 * What a workspace's Buckets and Notes channels added since `since`: files
 * that finished uploading, from the manifests the %buckets subscription keeps,
 * and notes, from their activity events, since a notebook's notes are only
 * fetched when it is opened. A note whose deletion was confirmed is left out.
 *
 * A note comes once, as its latest event. Edits count as well as creations:
 * %notes reports a note created and then edited within its two-minute
 * debounce as one `note-edit`, which is how most new notes arrive.
 *
 * Which notes changed comes from their activity summaries, which sync keeps
 * for every note. The events themselves are kept only for the newest sources
 * of the activity feed and are replaced at every sync start, so a note whose
 * latest change has no stored event is returned in `missingNotes`, with the
 * time of that change, for the caller to look up.
 */
export const getWorkspaceActivityItems = createReadQuery(
  'getWorkspaceActivityItems',
  async (
    { groupId, since }: { groupId: string; since: number },
    ctx: QueryCtx
  ): Promise<{
    files: WorkspaceActivityFile[];
    notes: WorkspaceActivityNote[];
    missingNotes: { channelId: string; noteId: string; at: number }[];
  }> => {
    const channelIds = await getJoinedChannelIds(groupId, ctx);
    if (!channelIds.length) {
      return { files: [], notes: [], missingNotes: [] };
    }
    const files = await ctx.db
      .select({
        channelId: $bucketEntries.channelId,
        entryId: $bucketEntries.entryId,
        parentId: $bucketEntries.parentId,
        createdBy: $bucketEntries.createdBy,
        createdAt: $bucketEntries.createdAt,
      })
      .from($bucketEntries)
      .where(
        and(
          inArray($bucketEntries.channelId, channelIds),
          eq($bucketEntries.kind, 'file'),
          eq($bucketEntries.status, 'ready'),
          gte($bucketEntries.createdAt, Math.floor(since / 1000)),
          not(authorIsBlocked($bucketEntries.createdBy))
        )
      );
    const events = await ctx.db
      .select({
        channelId: $activityEvents.channelId,
        postId: $activityEvents.postId,
        authorId: $activityEvents.authorId,
        type: $activityEvents.type,
        timestamp: $activityEvents.timestamp,
        content: $activityEvents.content,
      })
      .from($activityEvents)
      .where(
        and(
          eq($activityEvents.bucketId, 'all'),
          inArray($activityEvents.type, ['note-create', 'note-edit']),
          inArray($activityEvents.channelId, channelIds),
          gte($activityEvents.timestamp, since),
          not(authorIsBlocked($activityEvents.authorId)),
          notExists(
            ctx.db
              .select()
              .from($notesActivityEventTombstones)
              .where(
                and(
                  eq(
                    $notesActivityEventTombstones.channelId,
                    $activityEvents.channelId
                  ),
                  eq(
                    $notesActivityEventTombstones.noteId,
                    $activityEvents.postId
                  )
                )
              )
          )
        )
      );
    const latest = new Map<string, WorkspaceActivityNote>();
    for (const event of events) {
      const note = noteChangeFromEvent(event);
      if (!note) {
        continue;
      }
      const key = `${note.channelId}/${note.noteId}`;
      const held = latest.get(key);
      if (held && held.at >= note.at) {
        continue;
      }
      latest.set(key, note);
    }
    const notesChannelIds = channelIds.filter((id) => id.startsWith('notes/'));
    const summaries = notesChannelIds.length
      ? await ctx.db
          .select({
            channelId: $threadUnreads.channelId,
            noteId: $threadUnreads.threadId,
            at: $threadUnreads.updatedAt,
          })
          .from($threadUnreads)
          .where(
            and(
              inArray($threadUnreads.channelId, notesChannelIds),
              gte($threadUnreads.updatedAt, since),
              notExists(
                ctx.db
                  .select()
                  .from($notesActivityEventTombstones)
                  .where(
                    and(
                      eq(
                        $notesActivityEventTombstones.channelId,
                        $threadUnreads.channelId
                      ),
                      eq(
                        $notesActivityEventTombstones.noteId,
                        $threadUnreads.threadId
                      )
                    )
                  )
              )
            )
          )
      : [];
    const missingNotes = summaries.flatMap(({ channelId, noteId, at }) => {
      if (!channelId || !noteId) {
        return [];
      }
      // Event times and summary times are both cut to the millisecond.
      const held = latest.get(`${channelId}/${noteId}`);
      return held && held.at >= at ? [] : [{ channelId, noteId, at }];
    });
    return { files, notes: [...latest.values()], missingNotes };
  },
  [
    'bucketEntries',
    'activityEvents',
    'threadUnreads',
    'notesActivityEventTombstones',
    ...channelJoinTables,
    'contacts',
  ]
);

/** Posts by id, for previews of what activity rows point to. */
export const getPostsByIds = createReadQuery(
  'getPostsByIds',
  async ({ postIds }: { postIds: string[] }, ctx: QueryCtx) => {
    if (!postIds.length) {
      return [];
    }
    return ctx.db.query.posts.findMany({
      where: and(
        inArray($posts.id, postIds),
        or(isNull($posts.isDeleted), eq($posts.isDeleted, false)),
        or(isNull($posts.hidden), eq($posts.hidden, false))
      ),
    });
  },
  ['posts']
);

/** A cheap description of a set of posts that changes when the set does. */
export interface WorkspaceActivityPostsSummary {
  count: number;
  /** Sent times, as offsets from `since` so the sum stays exact. */
  sentSum: number;
  /** Text and title lengths, which move when most edits change a post. */
  textLength: number;
}

/** The part of a post an activity row shows as its preview. */
export interface WorkspaceActivityPreview {
  id: string;
  textContent: string | null;
  title: string | null;
}

/**
 * Summaries of the posts getWorkspaceActivityPosts would return: all of
 * them, and those sent up to `upTo`. Reading these costs a few milliseconds
 * where reading the posts costs far more, so a caller holding posts up to
 * `upTo` can tell whether anything changed, and whether the change is only
 * newer posts.
 *
 * Counts and lengths miss an edit that keeps a post's length, so for a
 * caller holding rows this also reads exactly what those rows show from
 * post content: the previews of `previewIds` (the posts the rows show), and
 * which posts up to `upTo` mention `currentUserId`.
 */
export const getWorkspaceActivitySummary = createReadQuery(
  'getWorkspaceActivitySummary',
  async (
    {
      groupId,
      since,
      upTo,
      currentUserId,
      previewIds,
    }: {
      groupId: string;
      since: number;
      upTo: number;
      currentUserId: string | null;
      previewIds: string[];
    },
    ctx: QueryCtx
  ) => {
    const channelIds = await getJoinedChannelIds(groupId, ctx);
    const empty = { count: 0, sentSum: 0, textLength: 0 };
    if (!channelIds.length) {
      return {
        channelIds,
        all: empty,
        upTo: empty,
        latestSentAt: null,
        previews: [],
        mentionIdsUpTo: [],
      };
    }
    const sentOffset = sql`(${$posts.sentAt} - ${since})`;
    const textLength = sql`(length(coalesce(${$posts.textContent}, '')) + length(coalesce(${$posts.title}, '')))`;
    const before = sql`FILTER (WHERE ${$posts.sentAt} <= ${upTo})`;
    const [row] = await ctx.db
      .select({
        count: sql<number>`count(*)`.mapWith(Number),
        sentSum: sql<number>`total(${sentOffset})`.mapWith(Number),
        textLength: sql<number>`total(${textLength})`.mapWith(Number),
        latestSentAt: sql<number | null>`max(${$posts.sentAt})`,
        countUpTo: sql<number>`count(*) ${before}`.mapWith(Number),
        sentSumUpTo: sql<number>`total(${sentOffset}) ${before}`.mapWith(
          Number
        ),
        textLengthUpTo: sql<number>`total(${textLength}) ${before}`.mapWith(
          Number
        ),
      })
      .from($posts)
      .where(workspaceActivityPostsWhere(channelIds, since));
    const [previews, mentions] = previewIds.length
      ? await Promise.all([
          ctx.db
            .select({
              id: $posts.id,
              textContent: workspaceActivityPreviewText,
              title: $posts.title,
            })
            .from($posts)
            // One JSON parameter, however many rows there are.
            .where(
              and(
                inArray($posts.channelId, channelIds),
                sql`${$posts.id} IN (SELECT value FROM json_each(${JSON.stringify(previewIds)}))`
              )
            ),
          currentUserId
            ? ctx.db
                .select({ id: $posts.id })
                .from($posts)
                .where(
                  and(
                    workspaceActivityPostsWhere(channelIds, since),
                    lte($posts.sentAt, upTo),
                    ne($posts.authorId, currentUserId),
                    mentionsViewerSql(currentUserId)
                  )
                )
                .orderBy(asc($posts.id))
            : [],
        ])
      : [[], []];
    return {
      channelIds,
      previews: previews as WorkspaceActivityPreview[],
      mentionIdsUpTo: mentions.map((post) => post.id),
      all: {
        count: row?.count ?? 0,
        sentSum: row?.sentSum ?? 0,
        textLength: row?.textLength ?? 0,
      },
      upTo: {
        count: row?.countUpTo ?? 0,
        sentSum: row?.sentSumUpTo ?? 0,
        textLength: row?.textLengthUpTo ?? 0,
      },
      latestSentAt: row?.latestSentAt ?? null,
    };
  },
  ['posts', ...channelJoinTables, 'contacts']
);

/** A group's joined channel and thread unread rows, for tinting its activity. */
export const getWorkspaceUnreads = createReadQuery(
  'getWorkspaceUnreads',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    const channelIds = await getJoinedChannelIds(groupId, ctx);
    if (!channelIds.length) {
      return { channels: [], threads: [] };
    }
    const [channelRows, threadRows] = await Promise.all([
      ctx.db.query.channelUnreads.findMany({
        where: inArray($channelUnreads.channelId, channelIds),
      }),
      ctx.db.query.threadUnreads.findMany({
        where: inArray($threadUnreads.channelId, channelIds),
      }),
    ]);
    return { channels: channelRows, threads: threadRows };
  },
  ['channelUnreads', 'threadUnreads', ...channelJoinTables]
);

export const clearThreadUnread = createWriteQuery(
  'clearThreadUnread',
  async (
    { channelId, threadId }: { channelId: string; threadId: string },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .update($threadUnreads)
      .set({ count: 0, notify: false, firstUnreadPostId: null })
      .where(
        and(
          eq($threadUnreads.channelId, channelId),
          eq($threadUnreads.threadId, threadId)
        )
      );
  },
  ['threadUnreads']
);

export const clearChannelThreadUnreads = createWriteQuery(
  'clearChannelThreadUnreads',
  async (threads: ChannelThreads, ctx: QueryCtx) => {
    if (threads.threadIds?.length === 0) return;
    return ctx.db
      .update($threadUnreads)
      .set({ count: 0, notify: false, firstUnreadPostId: null })
      .where(channelThreadsPredicate(threads));
  },
  ({ threadIds }) => (threadIds?.length === 0 ? [] : ['threadUnreads'])
);

export const insertActivityEvents = createWriteQuery(
  'insertActivityEvents',
  async (events: ActivityEvent[], ctx: QueryCtx) => {
    if (!events.length) return false;
    const currentUserId = getCurrentUserId();

    // Only DMs and group DMs. %groups' active-channels owns group-channel
    // membership (reconcileJoinedGroupChannels, active-channel deltas), and
    // an event naming a channel doesn't mean we're in it: a group-sourced
    // flag report outlives our leaving the channel it names.
    const activityEventChannels = events.flatMap((e) =>
      e.channelId && !isGroupChannelId(e.channelId) ? e.channelId : []
    );

    const activityEventGroups = events.flatMap(
      (contact) => contact.contactUpdateGroups || []
    );

    const targetGroups = activityEventGroups.map((g): Group => {
      const { host: hostUserId } = parseGroupId(g.groupId);
      return {
        id: g.groupId,
        hostUserId,
        privacy: g.group?.privacy,
        currentUserIsMember: false,
        currentUserIsHost: currentUserId === hostUserId,
      };
    });

    return withTransactionCtx(ctx, async (txCtx) => {
      await txCtx.db
        .insert($activityEvents)
        .values(events)
        .onConflictDoUpdate({
          target: [$activityEvents.id, $activityEvents.bucketId],
          set: conflictUpdateSetAll($activityEvents),
        });

      if (targetGroups.length) {
        await txCtx.db
          .insert($groups)
          .values(targetGroups)
          .onConflictDoNothing();
      }

      if (activityEventGroups.length) {
        await txCtx.db
          .insert($activityEventContactGroups)
          .values(activityEventGroups)
          .onConflictDoNothing();
      }

      let joined = false;
      await batchAction([...new Set(activityEventChannels)], async (ids) => {
        const updated = await txCtx.db
          .update($channels)
          .set({ currentUserIsMember: true })
          .where(
            and(
              inArray($channels.id, ids),
              sql`${$channels.currentUserIsMember} IS NOT 1`
            )
          )
          .returning(changeMarker)
          .get();
        if (updated) joined = true;
      });
      return joined;
    });
  },
  (events, joined) => {
    if (!events.length) return [];
    return joined ? ['activityEvents', 'channels'] : ['activityEvents'];
  }
);

export const replaceActivityEvents = createWriteQuery(
  'replaceActivityEvents',
  async (events: ActivityEvent[], ctx: QueryCtx) => {
    if (!events.length) {
      return !!(await ctx.db
        .delete($activityEvents)
        .returning(changeMarker)
        .get());
    }

    // Keep the fast whole-table delete for populated feeds. The insert
    // already invalidates activity readers in this transaction.
    await withTransactionCtx(ctx, async (txCtx) => {
      await txCtx.db.delete($activityEvents);
      await insertActivityEvents(events, txCtx);
    });
    return true;
  },
  (_, changed) => (changed ? ['activityEvents'] : [])
);

export const getLatestActivityEvent = createReadQuery(
  'getLatestActivityEvent',
  async (ctx: QueryCtx) => {
    return ctx.db.query.activityEvents
      .findFirst({
        orderBy: desc($activityEvents.timestamp),
        where: and(
          eq($activityEvents.shouldNotify, true),
          eq($activityEvents.bucketId, 'all')
        ),
      })
      .then(returnNullIfUndefined);
  },
  ['activityEvents']
);

// A group alert can target the workspace itself (a join request) or a
// particular channel (a flag). Give each event the narrowest applicable scope.
function joinedActivityIds(ctx: QueryCtx) {
  return memberGroupIds(ctx.db).unionAll(joinedChannelIds(ctx));
}

export const getActivityAccessIds = createReadQuery(
  'getActivityAccessIds',
  async (ctx: QueryCtx) => (await joinedActivityIds(ctx)).map(({ id }) => id),
  channelJoinTables
);

function visibleActivityEvent(ctx: QueryCtx) {
  return or(
    isNull($activityEvents.groupId),
    inArray(
      sql<string>`coalesce(${$activityEvents.channelId}, ${$activityEvents.groupId})`,
      joinedActivityIds(ctx)
    )
  );
}

export const getUnreadUnseenActivityEvents = createReadQuery(
  'getUnreadUnseenActivityEvents',
  async ({ seenMarker }: { seenMarker: number }, ctx: QueryCtx) => {
    // note events carry their per-note unread as a thread row keyed by the
    // note id (postId), not parentId, so they need their own join
    const $noteThreadUnreads = alias($threadUnreads, 'noteThreadUnreads');
    return ctx.db
      .select({
        activity_events: {
          id: $activityEvents.id,
          channelId: $activityEvents.channelId,
          groupId: $activityEvents.groupId,
        },
      })
      .from($activityEvents)
      .leftJoin(
        $channelUnreads,
        eq($activityEvents.channelId, $channelUnreads.channelId)
      )
      .leftJoin(
        $threadUnreads,
        and(
          eq($threadUnreads.channelId, $activityEvents.channelId),
          eq($threadUnreads.threadId, $activityEvents.parentId)
        )
      )
      .leftJoin(
        $noteThreadUnreads,
        and(
          eq($noteThreadUnreads.channelId, $activityEvents.channelId),
          eq($noteThreadUnreads.threadId, $activityEvents.postId)
        )
      )
      .leftJoin(
        $groupUnreads,
        eq($activityEvents.groupId, $groupUnreads.groupId)
      )
      .where(
        and(
          gt($activityEvents.timestamp, seenMarker),
          visibleActivityEvent(ctx),
          or(
            eq($activityEvents.type, 'contact'),
            and(
              eq($activityEvents.shouldNotify, true),
              or(
                and(
                  eq($activityEvents.type, 'reply'),
                  gt($threadUnreads.count, 0)
                ),
                and(
                  eq($activityEvents.type, 'post'),
                  gt($channelUnreads.count, 0)
                ),
                and(
                  or(
                    eq($activityEvents.type, 'note-create'),
                    eq($activityEvents.type, 'note-edit')
                  ),
                  gt($noteThreadUnreads.count, 0)
                ),
                // reacts don't bump an unread count (unreads=|), so gate on the
                // source's notify flag instead: a notified react lights the bell
                // and clears once the source is read (notify -> false), mirroring
                // how posts clear via channelUnreads.count. reply reacts carry the
                // notify bit on the thread, top-level reacts on the channel/dm.
                and(
                  eq($activityEvents.type, 'react'),
                  or(
                    eq($channelUnreads.notify, true),
                    eq($threadUnreads.notify, true)
                  )
                ),
                and(
                  gt($groupUnreads.notifyCount, 0),
                  or(
                    eq($activityEvents.type, 'group-ask'),
                    eq($activityEvents.type, 'flag-post'),
                    eq($activityEvents.type, 'flag-reply')
                  )
                )
              )
            )
          )
        )
      );
  },
  // the predicate reads all three unread tables, so clearing an unread
  // (e.g. reading a note) must re-run this even when no activity event
  // row changed
  [
    'activityEvents',
    'channelUnreads',
    'threadUnreads',
    'groupUnreads',
    ...channelJoinTables,
  ]
);

export const checkActivityEmpty = createReadQuery(
  'checkActivityEmpty',
  async (ctx: QueryCtx) => {
    const first = await ctx.db
      .select({ id: $activityEvents.id })
      .from($activityEvents)
      .where(visibleActivityEvent(ctx))
      .limit(1)
      .get();
    return !first;
  },
  ['activityEvents', ...channelJoinTables]
);

export type BucketedActivity = {
  all: ActivityEvent[];
  threads: ActivityEvent[];
  mentions: ActivityEvent[];
};

export const getMentionEvents = createReadQuery(
  'getMentionsPage',
  async (
    {
      startCursor,
      stopCursor,
    }: { startCursor?: number | null; stopCursor?: number | null },
    ctx: QueryCtx
  ) => {
    const resolvedCursor = startCursor ?? Date.now();
    const events = await ctx.db.query.activityEvents.findMany({
      where: and(
        eq($activityEvents.bucketId, 'mentions'),
        lt($activityEvents.timestamp, resolvedCursor),
        gt($activityEvents.timestamp, stopCursor ?? 0)
      ),
      orderBy: desc($activityEvents.timestamp),
      with: {
        group: true,
        post: true,
        channel: {
          with: {
            unread: true,
          },
        },
        parent: {
          with: {
            threadUnread: true,
          },
        },
      },
      limit: !stopCursor ? ACTIVITY_SOURCE_PAGESIZE : undefined,
    });
    return events;
  },
  ['activityEvents']
);

export const getBucketedMentionsPage = async ({
  startCursor,
}: {
  startCursor?: number | null;
}) => {
  const events = await getMentionEvents({ startCursor });
  const sourceEvents = toSourceActivityEvents(events);
  return sourceEvents;
};

export const getBucketedActivityPage = async ({
  startCursor,
  bucket,
  existingSourceIds,
}: {
  startCursor?: number | null;
  bucket: ActivityBucket;
  existingSourceIds: string[];
}): Promise<SourceActivityEvents[]> => {
  if (bucket === 'mentions') {
    return getBucketedMentionsPage({ startCursor });
  }

  return getAllOrRepliesPage({ startCursor, bucket, existingSourceIds });
};

export const getAllOrRepliesPage = createReadQuery(
  'getBucketedActivityPage',
  async (
    {
      startCursor,
      bucket,
      existingSourceIds,
    }: {
      startCursor?: number | null;
      bucket: ActivityBucket;
      existingSourceIds: string[];
    },
    ctx: QueryCtx
  ) => {
    logger.log(
      `getBucketedActivityPage ${bucket} ${startCursor}`,
      existingSourceIds
    );

    const resolvedCursor = startCursor ?? Date.now();

    try {
      // DISTINCT before ORDER BY can pick a source's oldest event. Read
      // newest first so a previously quiet source makes it onto this page.
      const orderedEvents = ctx.db
        .select({ sourceId: $activityEvents.sourceId })
        .from($activityEvents)
        .where(
          and(
            eq($activityEvents.bucketId, bucket),
            or(
              eq($activityEvents.shouldNotify, true),
              eq($activityEvents.type, 'contact')
            ),
            lt($activityEvents.timestamp, resolvedCursor),
            bucket === 'all'
              ? gt($activityEvents.timestamp, 0) // noop
              : eq($activityEvents.type, 'reply'),
            notInArray($activityEvents.sourceId, [
              'throwsIfEmpty',
              ...existingSourceIds,
            ])
          )
        )
        .orderBy(desc($activityEvents.timestamp))
        // An unbounded LIMIT prevents SQLite flattening the inner sort
        // into DISTINCT. The outer limit stops the index walk after one page.
        .limit(Number.MAX_SAFE_INTEGER)
        .as('orderedEvents');

      const sources = ctx.db
        .selectDistinct({ sourceId: orderedEvents.sourceId })
        .from(orderedEvents)
        .limit(ACTIVITY_SOURCE_PAGESIZE)
        .as('sources');

      // Seek to the newest six events in each source. Ranking every row
      // in a busy source would sort its entire history to return six rows.
      const newestInSource = ctx.db
        .select({ eventRow: sql<number>`rowid` })
        .from($activityEvents)
        .where(
          and(
            eq($activityEvents.sourceId, sources.sourceId),
            eq($activityEvents.bucketId, bucket),
            or(
              eq($activityEvents.shouldNotify, true),
              eq($activityEvents.type, 'contact')
            )
          )
        )
        .orderBy(desc($activityEvents.timestamp))
        .limit(6);

      const eventRow = sql<number>`${$activityEvents}.rowid`;
      const limitedEvents = ctx.db
        .select({ eventRow })
        .from(sources)
        .innerJoin($activityEvents, inArray(eventRow, newestInSource));

      const sourceEvents = await ctx.db.query.activityEvents.findMany({
        where: inArray(sql`rowid`, limitedEvents),
        orderBy: desc($activityEvents.timestamp),
        with: {
          group: {
            with: {
              unread: true,
            },
          },
          post: true,
          channel: {
            with: {
              unread: true,
            },
          },
          parent: {
            with: {
              threadUnread: true,
            },
          },
          groupEventUser: true,
          contactUpdateGroups: {
            with: {
              group: true,
            },
          },
        },
      });
      let allEvents: ActivityEvent[];
      if (sourceEvents.length === 0) {
        return [];
      } else if (bucket === 'all') {
        // the set of source events doesn't necessarily encompass all mentions,
        // but we need them all to accurately represent an "all" timeline so we
        // grab separately
        const stopCursor = sourceEvents[sourceEvents.length - 1]?.timestamp;
        const mentionEvents = await getMentionEvents(
          { startCursor, stopCursor },
          ctx
        );
        allEvents = interleaveActivityEvents(sourceEvents, mentionEvents);
      } else {
        allEvents = sourceEvents;
      }

      const sourceActivity = toSourceActivityEvents(allEvents);
      return sourceActivity;
    } catch (e) {
      logger.error('getBucketedActivityPage query error', e);
      return [];
    }
  },
  ['activityEvents']
);

export const getBucketedActivity = createReadQuery(
  'getActivityEvents',
  async (ctx: QueryCtx): Promise<BucketedActivity> => {
    const allQuery = ctx.db.query.activityEvents.findMany({
      orderBy: desc($activityEvents.timestamp),
      with: {
        group: true,
        channel: true,
        post: true,
        author: true,
        parent: true,
      },
    });

    const threadsQuery = ctx.db.query.activityEvents.findMany({
      where: eq($activityEvents.type, 'reply'),
      orderBy: desc($activityEvents.timestamp),
      with: {
        group: true,
        channel: true,
        post: true,
        author: true,
        parent: true,
      },
    });

    const mentionsQuery = ctx.db.query.activityEvents.findMany({
      where: eq($activityEvents.isMention, true),
      orderBy: desc($activityEvents.timestamp),
      with: {
        group: true,
        channel: true,
        post: {
          with: {
            threadUnread: true,
          },
        },
        author: true,
        parent: true,
      },
    });

    const [all, threads, mentions] = await Promise.all([
      allQuery,
      threadsQuery,
      mentionsQuery,
    ]);
    return { all, threads, mentions };
  },
  ['activityEvents']
);

export const insertPinnedItems = createWriteQuery(
  'insertPinnedItems',
  async (pinnedItems: Pin[], ctx: QueryCtx) => {
    if (!pinnedItems.length) return;
    return withTransactionCtx(
      { ...ctx, meta: { ...ctx.meta, label: 'pins' } },
      async (txCtx) => {
        const pinnedItemIds = pinnedItems.map((item) => item.itemId);

        await txCtx.db
          .insert($pins)
          .values(pinnedItems)
          .onConflictDoUpdate({
            target: $pins.itemId,
            set: conflictUpdateSetAll($pins),
          });
        await txCtx.db
          .delete($pins)
          .where(notInArray($pins.itemId, pinnedItemIds));
      }
    );
  },
  (pinnedItems) => (pinnedItems.length ? ['pins', 'groups'] : [])
);

// Rewrites each pin's index to its position in `orderedItemIds`. Expects the
// full, unique local pin set (see reorderPinnedItems / normalizeOrder); only
// rows whose ids appear in the list are updated.
export const setPinnedItemsOrder = createWriteQuery(
  'setPinnedItemsOrder',
  async (orderedItemIds: string[], ctx: QueryCtx) => {
    return withTransactionCtx(
      { ...ctx, meta: { ...ctx.meta, label: 'pins' } },
      async (txCtx) => {
        for (let i = 0; i < orderedItemIds.length; i++) {
          await txCtx.db
            .update($pins)
            .set({ index: i })
            .where(eq($pins.itemId, orderedItemIds[i]));
        }
      }
    );
  },
  ['pins']
);

export const insertPinnedItem = createWriteQuery(
  'insertPinnedItem',
  async (
    {
      itemId,
      type,
      index,
    }: {
      itemId: string;
      type: PinType;
      index?: number;
    },
    ctx: QueryCtx
  ) => {
    return withTransactionCtx(ctx, async (txCtx) => {
      const maxResult = await txCtx.db
        .select({ value: max($pins.index) })
        .from($pins);
      const maxIndex = maxResult[0]?.value ?? 0;
      await txCtx.db
        .insert($pins)
        .values({ itemId, type, index: index ?? maxIndex + 1 });
    });
  },
  ['pins', 'groups', 'channels']
);

export const deletePinnedItem = createWriteQuery(
  'deletePinnedItem',
  async ({ itemId }: { itemId: string }, ctx: QueryCtx) => {
    return ctx.db.delete($pins).where(eq($pins.itemId, itemId));
  },
  ['pins', 'groups', 'channels']
);

// Delete every pinned item. Unlike `insertPinnedItems([])` (a no-op), this is an
// explicit clear — used by the reorder failure reconcile when the authoritative
// backend snapshot is empty. Emits the same effects as the single-pin mutators
// (`insertPinnedItem`/`deletePinnedItem`): some read paths surface pin state via
// group/channel query deps (e.g. `getGroup` reads `pin`), so clearing pins must
// invalidate those too, not just `pins`.
export const clearPinnedItems = createWriteQuery(
  'clearPinnedItems',
  async (ctx: QueryCtx) => {
    return ctx.db.delete($pins);
  },
  ['pins', 'groups', 'channels']
);

export const getPinnedItems = createReadQuery(
  'getPinnedItems',
  async (ctx: QueryCtx) => {
    return ctx.db.query.pins.findMany({});
  },
  ['pins']
);

export const getGroupRole = createReadQuery(
  'getGroupRole',
  async (
    { groupId, roleId }: { groupId: string; roleId: string },
    ctx: QueryCtx
  ) => {
    return ctx.db.query.groupRoles.findFirst({
      where: and(eq($groupRoles.groupId, groupId), eq($groupRoles.id, roleId)),
    });
  },
  ['groupRoles']
);

export const getGroupRoles = createReadQuery(
  'getGroupRoles',
  async ({ groupId }: { groupId: string }, ctx: QueryCtx) => {
    return ctx.db.query.groupRoles.findMany({
      where: eq($groupRoles.groupId, groupId),
    });
  },
  ['groupRoles']
);

export const addGroupRole = createWriteQuery(
  'addGroupRole',
  async (
    {
      groupId,
      roleId,
      meta,
    }: { groupId: string; roleId: string; meta?: ClientMeta },
    ctx: QueryCtx
  ) => {
    const insert = ctx.db
      .insert($groupRoles)
      .values({ groupId, id: roleId, ...meta });

    // A role add can legitimately arrive for an id we already hold carrying
    // newer metadata (the desk only rejects a batch whose ids *all* exist, and
    // a client that missed a deletion keeps the stale row through a recreate),
    // so the insert has to upsert on the composite key rather than do nothing.
    // Overwrite only the fields the caller actually supplied: a set-all would
    // null out an existing row for the metadata-free callers.
    const columns = getTableColumns($groupRoles);
    const providedColumns = Object.entries(meta ?? {})
      .filter(([key, value]) => value !== undefined && key in columns)
      .map(([key]) => columns[key as keyof typeof columns]);

    if (providedColumns.length === 0) {
      return insert.onConflictDoNothing();
    }

    return insert.onConflictDoUpdate({
      target: [$groupRoles.groupId, $groupRoles.id],
      set: conflictUpdateSet(...providedColumns),
    });
  },
  ['groupRoles']
);

export const setGroupRoleAdmin = createWriteQuery(
  'setGroupRoleAdmin',
  async (
    {
      groupId,
      roleIds,
      isAdmin,
    }: {
      groupId: string;
      roleIds: string[];
      isAdmin: boolean;
    },
    ctx
  ) =>
    ctx.db
      .update($groupRoles)
      .set({ isAdmin })
      .where(
        and(eq($groupRoles.groupId, groupId), inArray($groupRoles.id, roleIds))
      ),
  ['groupRoles']
);

export const deleteGroupRole = createWriteQuery(
  'deleteGroupRole',
  async ({ groupId, roleId }: { groupId: string; roleId: string }, ctx) => {
    return ctx.db
      .delete($groupRoles)
      .where(and(eq($groupRoles.groupId, groupId), eq($groupRoles.id, roleId)));
  },
  ['groupRoles']
);

export const updateGroupRole = createWriteQuery(
  'updateGroupRole',
  async (
    {
      groupId,
      roleId,
      meta,
    }: { groupId: string; roleId: string; meta: ClientMeta },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .update($groupRoles)
      .set(meta)
      .where(and(eq($groupRoles.groupId, groupId), eq($groupRoles.id, roleId)));
  },
  ['groupRoles']
);

export const addMembersToRole = createWriteQuery(
  'addMembersToRole',
  async (
    {
      groupId,
      roleId,
      contactIds,
    }: { groupId: string; roleId: string; contactIds: string[] },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .insert($chatMemberGroupRoles)
      .values(
        contactIds.map((contactId) => ({
          groupId,
          roleId,
          contactId,
        }))
      )
      .onConflictDoNothing();
  },
  ['chatMemberGroupRoles', 'groupRoles']
);

export const removeMembersFromRole = createWriteQuery(
  'removeMembersFromRole',
  async (
    {
      groupId,
      roleId,
      contactIds,
    }: { groupId: string; roleId: string; contactIds: string[] },
    ctx: QueryCtx
  ) => {
    return ctx.db
      .delete($chatMemberGroupRoles)
      .where(
        and(
          eq($chatMemberGroupRoles.groupId, groupId),
          eq($chatMemberGroupRoles.roleId, roleId),
          inArray($chatMemberGroupRoles.contactId, contactIds)
        )
      );
  },
  ['chatMemberGroupRoles', 'groupRoles']
);

// Helpers

function allQueryColumns<T extends Subquery>(
  subquery: T
): T['_']['selectedFields'] {
  return subquery._.selectedFields;
}

function snapshotValue(index: number) {
  return sql.raw(`json_extract(snapshot.value, '$[${index}]')`);
}

function conflictUpdateSetAll(table: Table, exclude?: string[]) {
  const columns = getTableColumns(table);
  return conflictUpdateSet(
    ...Object.entries(columns)
      .filter(([k]) => !exclude?.includes(k))
      .filter(([_, c]) => c.generated === undefined)
      .map(([_, v]) => v)
  );
}

// IS NOT also detects a change to or from NULL in optional fields.
function conflictUpdateIfChanged(table: Table, exclude?: string[]) {
  const columns = getTableColumns(table);
  const set = conflictUpdateSetAll(table, exclude);
  const setWhere = or(
    ...Object.entries(set).map(
      ([key, excluded]) => sql`${columns[key]} IS NOT ${excluded}`
    )
  );
  return { set, setWhere };
}

function conflictUpdateSet(...columns: Column[]) {
  return Object.fromEntries(
    columns.map((c) => {
      return [getColumnTsName(c), sql.raw(`excluded.${c.name}`)];
    })
  );
}

function getColumnTsName(c: Column) {
  const name = Object.keys(c.table).find(
    (k) => c.table[k as keyof typeof c.table] === c
  );
  if (!name) {
    throw new Error('unable to find column name');
  }
  return name;
}

function ascNullsLast(column: SQLWrapper | AnyColumn) {
  return sql`${column} ASC NULLS LAST`;
}

function returnNullIfUndefined<T>(input: T | undefined): T | null {
  return input ?? null;
}
