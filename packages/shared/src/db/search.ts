import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';

import { canReadCachedChannel } from './channelAccess';
import { type QueryCtx, createReadQuery } from './query';
import {
  bucketEntries,
  channels,
  chatMembers,
  contacts,
  groups,
  notesNotes,
  posts,
} from './schema';

// Check access independently of posts. A leave or role change can precede
// removal of the channel's cached content.
export const getSearchDirectory = createReadQuery(
  'getSearchDirectory',
  async (user: string, ctx: QueryCtx) => {
    const rooms = await ctx.db
      .select({
        id: channels.id,
        title: channels.title,
        type: channels.type,
        groupId: channels.groupId,
        groupTitle: groups.title,
      })
      .from(channels)
      .leftJoin(groups, eq(groups.id, channels.groupId))
      .where(
        and(
          sql`not coalesce(${channels.isPendingChannel},0) and not coalesce(${channels.isDmInvite},0)`,
          or(
            and(isNull(channels.groupId), eq(channels.type, 'dm')),
            and(
              isNull(channels.groupId),
              eq(channels.type, 'groupDm'),
              sql`exists (select 1 from ${chatMembers} where ${chatMembers.chatId}=${channels.id} and ${chatMembers.contactId}=${user} and ${chatMembers.status}='joined')`
            ),
            and(
              eq(channels.currentUserIsMember, true),
              eq(groups.currentUserIsMember, true),
              canReadCachedChannel(ctx.db, user)
            )
          )
        )
      );
    const people = await ctx.db
      .select({
        id: contacts.id,
        name: contacts.nickname,
        blocked: contacts.isBlocked,
      })
      .from(contacts);
    return { rooms, people };
  },
  [
    'channels',
    'groups',
    'channelReaders',
    'groupRoles',
    'chatMemberGroupRoles',
    'chatMembers',
    'contacts',
  ]
);

const parent = alias(posts, 'search_parent');
// Even a sender row marked 'sent' can still have a temporary ID. Search
// needs the ship ID to open a result and to join it with the same preview.
const available = (p: typeof posts | typeof parent) =>
  sql`${p.deliveryStatus} is null and not coalesce(${p.isDeleted},0) and not coalesce(${p.hidden},0) and ${p.deletedAt} is null and ${p.type}<>'delete'`;

const messageFields = {
  id: posts.id,
  channelId: posts.channelId,
  parentId: posts.parentId,
  parentAuthor: parent.authorId,
  title: posts.title,
  snippet: posts.textContent,
  author: posts.authorId,
  time: posts.sentAt,
};
const sameThread = and(
  eq(parent.id, posts.parentId),
  eq(parent.channelId, posts.channelId)
);
const visible = and(available(posts), or(isNull(parent.id), available(parent)));

function authorPredicate(
  column: typeof posts.authorId | typeof notesNotes.updatedBy,
  authors: string[] | null | undefined,
  from: string
) {
  if (!from && !authors) return undefined;
  return or(
    authors?.length ? inArray(column, authors) : undefined,
    from ? sql`instr(lower(${column}),${from}) > 0` : undefined
  );
}

export const getSearchMessages = createReadQuery(
  'getSearchMessages',
  async (
    {
      ids,
      everywhere = false,
      words,
      since,
      authors,
      from = '',
      limit,
    }: {
      ids: string[];
      everywhere?: boolean;
      words: string[];
      since: number;
      authors: string[] | null;
      from?: string;
      limit: number;
    },
    ctx: QueryCtx
  ) => {
    if (!ids.length || !words.length) return [];
    const authorFilter = authorPredicate(posts.authorId, authors, from);
    if ((from || authors) && !authorFilter) return [];
    return ctx.db
      .select(messageFields)
      .from(posts)
      .leftJoin(parent, sameThread)
      .where(
        and(
          // An Everywhere query visits nearly all channels. SQLite otherwise
          // walks the channel index and reads the table out of order for
          // each one. Unary + disqualifies this index for the broad scan
          // while keeping the very same allowed-channel predicate.
          everywhere && ids.length > 1 && !authors && !from
            ? inArray(sql`+${posts.channelId}`, ids)
            : inArray(posts.channelId, ids),
          visible,
          sql`${posts.sentAt} >= ${since}`,
          authorFilter,
          ...words.map(
            (word) =>
              sql`(instr(lower(${posts.textContent}),${word}) or instr(lower(${posts.title}),${word}))`
          )
        )
      )
      .orderBy(desc(posts.sentAt), desc(posts.id))
      .limit(limit);
  },
  ['posts']
);

export type SearchMessage = Awaited<
  ReturnType<typeof getSearchMessages>
>[number];

// Read a bounded window of recently synced rows once, independent of typing.
// The recent-chats snapshot can include a reply we haven't synced, or two
// channels with the same post id. SQLite only stores one row per id. Check
// every snapshot id (including its parent) against current local visibility
// and prefer the device's version of a message, including edits and deletes.
export const getRecentSearchMessages = createReadQuery(
  'getRecentSearchMessages',
  async (
    { ids, preview }: { ids: string[]; preview: SearchMessage[] },
    ctx: QueryCtx
  ) => {
    if (!ids.length) return [];
    const rooms = new Set(ids);
    const extra = preview.filter((row) => rooms.has(row.channelId));
    const keys = extra.flatMap((row) =>
      row.parentId ? [row.id, row.parentId] : [row.id]
    );
    const rows = await ctx.db
      .select({
        ...messageFields,
        title: sql<string | null>`substr(${posts.title},1,512)`,
        snippet: sql<string | null>`substr(${posts.textContent},1,512)`,
        visible: sql<number>`${visible}`,
      })
      .from(posts)
      .leftJoin(parent, sameThread)
      .where(
        and(
          inArray(sql`+${posts.channelId}`, ids),
          or(
            sql`${posts.id} in (select id from posts order by rowid desc limit 512)`,
            keys.length ? inArray(posts.id, keys) : undefined
          )
        )
      );
    const saved = new Map(rows.map((row) => [row.id, row]));
    const result: SearchMessage[] = rows.filter((row) => row.visible);
    for (const row of extra) {
      if (saved.get(row.id)?.channelId === row.channelId) continue;
      const thread = row.parentId ? saved.get(row.parentId) : undefined;
      if (thread?.channelId === row.channelId && !thread.visible) continue;
      result.push(row);
    }
    return result;
  },
  ['posts']
);

// Bucket manifests and Notes snapshots use Unix seconds. Optimistic
// records can already have JS millisecond timestamps.
function modifiedAt(
  column: typeof bucketEntries.updatedAt | typeof notesNotes.updatedAt
) {
  return sql<
    number | null
  >`case when ${column} < 1000000000000 then ${column} * 1000 else ${column} end`;
}

export const getSearchFiles = createReadQuery(
  'getSearchFiles',
  async (ids: string[], ctx: QueryCtx) => {
    if (!ids.length) return [];
    return ctx.db
      .select({
        id: bucketEntries.entryId,
        channelId: bucketEntries.channelId,
        parentId: bucketEntries.parentId,
        kind: bucketEntries.kind,
        title: bucketEntries.name,
        mime: bucketEntries.mime,
        author: bucketEntries.createdBy,
        time: modifiedAt(bucketEntries.updatedAt).mapWith(Number),
      })
      .from(bucketEntries)
      .where(
        and(
          inArray(bucketEntries.channelId, ids),
          or(
            eq(bucketEntries.kind, 'folder'),
            eq(bucketEntries.status, 'ready')
          )
        )
      );
  },
  ['bucketEntries', 'buckets']
);

export const getSearchNotes = createReadQuery(
  'getSearchNotes',
  async (
    {
      ids,
      words,
      since = 0,
      authors = null,
      from = '',
      limit,
    }: {
      ids: string[];
      words: string[];
      since?: number;
      authors?: string[] | null;
      from?: string;
      limit: number;
    },
    ctx: QueryCtx
  ) => {
    if (!ids.length || !words.length) return [];
    const authorFilter = authorPredicate(notesNotes.updatedBy, authors, from);
    if ((from || authors) && !authorFilter) return [];
    const updated = modifiedAt(notesNotes.updatedAt);
    return ctx.db
      .select({
        id: notesNotes.noteId,
        flag: notesNotes.notebookFlag,
        title: notesNotes.title,
        snippet: notesNotes.bodyMd,
        author: notesNotes.updatedBy,
        time: updated,
      })
      .from(notesNotes)
      .where(
        and(
          inArray(
            notesNotes.notebookFlag,
            ids.map((id) => id.slice('notes/'.length))
          ),
          since > 0 ? sql`${updated} >= ${since}` : undefined,
          authorFilter,
          ...words.map(
            (word) =>
              sql`(instr(lower(${notesNotes.bodyMd}),${word}) or instr(lower(${notesNotes.title}),${word}))`
          )
        )
      )
      .orderBy(desc(updated))
      .limit(limit);
  },
  ['notesNotes', 'notesNotebooks']
);
