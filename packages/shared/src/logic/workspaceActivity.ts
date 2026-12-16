import { isSameDay } from '@tloncorp/api/lib/utils';
import type * as db from '@tloncorp/api/types/models';

// A workspace's activity, grouped the way its Activity screen and the rows in
// its main chat show it. Posts in one channel, or one thread, share a row
// until 15 minutes pass with nothing new; files share one per folder. A
// mention of the viewer, and a note, is always a row of its own. Everything
// here is a rule over what the app already has; nothing depends on what the
// viewer has seen.

export const WORKSPACE_ACTIVITY_QUIET_MS = 15 * 60 * 1000;

export type WorkspaceActivityKind =
  | 'messages'
  | 'replies'
  | 'posts'
  | 'notes'
  | 'files';

/**
 * What activity rows need from a post. The database query returns only these
 * fields, with `mentionsViewer` worked out in SQL; full posts work too, and
 * are checked for mentions from their content.
 *
 * A file added to a Bucket is an item of type `file`: its id is the entry id
 * and its `parentId` the folder it is in. A note in a Notes channel is a
 * `note` whose id is the note id.
 */
export type WorkspaceActivityPost = Pick<
  db.Post,
  | 'id'
  | 'channelId'
  | 'parentId'
  | 'authorId'
  | 'sentAt'
  | 'receivedAt'
  | 'title'
  | 'textContent'
> &
  Partial<
    Pick<
      db.Post,
      'content' | 'isDeleted' | 'hidden' | 'isSequenceStub' | 'deliveryStatus'
    >
  > & {
    type: db.PostType | 'file';
    mentionsViewer?: boolean;
    /** A note item for an edit rather than the note's creation. */
    edited?: boolean;
  };

export interface WorkspaceActivityRow {
  /** Stable while the row grows: channel, thread and first post. */
  key: string;
  channelId: string;
  /** The thread's parent post, for replies. */
  parentId: string | null;
  kind: WorkspaceActivityKind;
  /** Oldest first. */
  posts: WorkspaceActivityPost[];
  /** Everyone who posted, the most recent first. */
  authorIds: string[];
  firstAt: number;
  lastAt: number;
  /** When the row stops taking posts: the quiet gap after its last one. */
  closesAt: number;
  /** A post that mentions the viewer. Such a row holds that post alone. */
  isMention: boolean;
}

/** How many of a chat row's messages it shows. */
export const WORKSPACE_ACTIVITY_SHOWN_MESSAGES = 2;

/** The messages a chat row shows: its last ones with text. */
export function workspaceActivityShownMessages(row: WorkspaceActivityRow) {
  return row.posts
    .filter((post) => post.textContent)
    .slice(-WORKSPACE_ACTIVITY_SHOWN_MESSAGES);
}

function kindOf(post: WorkspaceActivityPost): WorkspaceActivityKind | null {
  switch (post.type) {
    case 'chat':
      return 'messages';
    case 'reply':
      return 'replies';
    case 'block':
      return 'posts';
    case 'note':
      return 'notes';
    case 'file':
      return 'files';
    default:
      return null;
  }
}

function isCountable(post: WorkspaceActivityPost) {
  return (
    !post.isDeleted &&
    !post.hidden &&
    !post.isSequenceStub &&
    post.deliveryStatus !== 'failed'
  );
}

/**
 * Whether a post's content mentions `userId`, by name or through an @all
 * mention (stored as a `sect` of null).
 */
export function postMentions(
  post: Pick<db.Post, 'content'>,
  userId: string | null | undefined
) {
  if (!userId || !post.content) {
    return false;
  }
  const text =
    typeof post.content === 'string'
      ? post.content
      : JSON.stringify(post.content);
  return text.includes(`"ship":"${userId}"`) || text.includes('"sect":null');
}

/** A row's authors, newest first, after `authorId` posts again. */
function withNewestAuthor(authorIds: string[], authorId: string) {
  return authorIds[0] === authorId
    ? authorIds
    : [authorId, ...authorIds.filter((id) => id !== authorId)];
}

function makeRow(
  post: WorkspaceActivityPost,
  kind: WorkspaceActivityKind,
  quietMs: number
) {
  const parentId = post.type === 'reply' ? (post.parentId ?? null) : null;
  return {
    key: `${post.channelId}:${parentId ?? ''}:${post.id}`,
    channelId: post.channelId,
    parentId,
    kind,
    posts: [post],
    authorIds: [post.authorId],
    firstAt: post.sentAt,
    lastAt: post.sentAt,
    closesAt: post.sentAt + quietMs,
    isMention: false,
  } satisfies WorkspaceActivityRow;
}

/** Activity rows, kept so that later posts can be added to them. */
export interface WorkspaceActivityGrouping {
  /** Rows in the order they started. */
  rows: WorkspaceActivityRow[];
  /** Each channel's or thread's latest row, by its place in `rows`. */
  latest: Map<string, number>;
  /** The rows newest first, as the Activity screen lists them. */
  newestFirst: WorkspaceActivityRow[];
}

/**
 * Adds posts to a grouping, or starts one. The posts must all be newer than
 * those already grouped. Rows the posts don't touch are kept as they were, so
 * screens showing them have nothing to redraw.
 */
export function extendWorkspaceActivity(
  grouping: WorkspaceActivityGrouping | null,
  posts: WorkspaceActivityPost[],
  {
    currentUserId,
    quietMs = WORKSPACE_ACTIVITY_QUIET_MS,
  }: { currentUserId?: string | null; quietMs?: number } = {}
): WorkspaceActivityGrouping {
  const sorted = posts
    .filter(isCountable)
    .sort((a, b) => a.sentAt - b.sentAt || a.id.localeCompare(b.id));
  const rows = grouping ? [...grouping.rows] : [];
  const latest = new Map(grouping?.latest);
  // Rows this call made or copied, and so may change in place.
  const ownRows = new Set<number>();
  for (const post of sorted) {
    const kind = kindOf(post);
    if (!kind) {
      continue;
    }
    const mentionsViewer =
      post.mentionsViewer ?? postMentions(post, currentUserId);
    if (post.authorId !== currentUserId && mentionsViewer) {
      rows.push({ ...makeRow(post, kind, quietMs), isMention: true });
      continue;
    }
    if (kind === 'notes') {
      rows.push(makeRow(post, kind, quietMs));
      continue;
    }
    // Replies group by thread and files by folder.
    const streamKey = `${post.channelId}:${
      post.type === 'reply' || post.type === 'file' ? (post.parentId ?? '') : ''
    }`;
    const index = latest.get(streamKey);
    if (index !== undefined && post.sentAt - rows[index].lastAt < quietMs) {
      if (!ownRows.has(index)) {
        rows[index] = { ...rows[index], posts: [...rows[index].posts] };
        ownRows.add(index);
      }
      const row = rows[index];
      row.posts.push(post);
      row.lastAt = post.sentAt;
      row.closesAt = post.sentAt + quietMs;
      row.authorIds = withNewestAuthor(row.authorIds, post.authorId);
      continue;
    }
    rows.push(makeRow(post, kind, quietMs));
    latest.set(streamKey, rows.length - 1);
    ownRows.add(rows.length - 1);
  }
  if (grouping && !sorted.length) {
    return grouping;
  }
  return {
    rows,
    latest,
    newestFirst: [...rows].sort((a, b) => b.lastAt - a.lastAt),
  };
}

/**
 * Groups posts into activity rows, newest row first. Rows are keyed by channel
 * and thread; a gap of `quietMs` or more starts a new row.
 */
export function groupWorkspaceActivity(
  posts: WorkspaceActivityPost[],
  options: { currentUserId?: string | null; quietMs?: number } = {}
): WorkspaceActivityRow[] {
  return extendWorkspaceActivity(null, posts, options).newestFirst;
}

/**
 * The rows the main chat shows as system lines at `now`: every row from
 * another channel that has gone quiet, however small, oldest first.
 */
export function getWorkspaceActivityLines(
  rows: WorkspaceActivityRow[],
  { now, mainChatId }: { now: number; mainChatId: string }
): WorkspaceActivityRow[] {
  return rows
    .filter((row) => row.channelId !== mainChatId && row.closesAt <= now)
    .sort((a, b) => a.closesAt - b.closesAt);
}

/**
 * Lines with no message between them, with a channel's repeats added up: one
 * line for its messages, one for its replies and one per folder for its files,
 * so a quiet main chat doesn't fill with them. Mentions and notes stay apart.
 * Replies from more than one thread have no `parentId`.
 */
function mergeWorkspaceActivityLines(
  lines: WorkspaceActivityRow[]
): WorkspaceActivityRow[] {
  const merged = new Map<string, WorkspaceActivityRow>();
  for (const line of lines) {
    const key =
      line.isMention || line.kind === 'notes'
        ? line.key
        : line.kind === 'files'
          ? `${line.channelId}:files:${line.posts[0].parentId ?? ''}`
          : `${line.channelId}:${line.kind}`;
    const held = merged.get(key);
    if (!held) {
      merged.set(key, line);
      continue;
    }
    // Moved to the end, where its newest activity belongs.
    merged.delete(key);
    merged.set(key, {
      ...held,
      parentId: held.parentId === line.parentId ? held.parentId : null,
      posts: [...held.posts, ...line.posts].sort((a, b) => a.sentAt - b.sentAt),
      authorIds: [...new Set([...line.authorIds, ...held.authorIds])],
      firstAt: Math.min(held.firstAt, line.firstAt),
      lastAt: Math.max(held.lastAt, line.lastAt),
      closesAt: line.closesAt,
    });
  }
  return [...merged.values()];
}

/** What a line says happened, without where. */
export function describeWorkspaceActivityLine(line: WorkspaceActivityRow) {
  const count = line.posts.length;
  if (line.isMention) {
    return 'New mention';
  }
  switch (line.kind) {
    case 'messages':
      return count === 1 ? '1 new message' : `${count} new messages`;
    case 'replies': {
      const replies = count === 1 ? '1 new reply' : `${count} new replies`;
      const threads = new Set(line.posts.map((post) => post.parentId)).size;
      return threads === 1
        ? `${replies} in a thread`
        : `${replies} in ${threads} threads`;
    }
    case 'notes':
      if (line.posts[0].edited) {
        return 'Updated note';
      }
      return count === 1 ? 'New post' : `${count} new posts`;
    case 'posts':
      return count === 1 ? 'New post' : `${count} new posts`;
    case 'files':
      return count === 1 ? 'New file' : `${count} new files`;
  }
}

/**
 * The line at the end of the main chat, or null when its last post is newer
 * than every line.
 */
export function getLatestWorkspaceActivityLine(
  rows: WorkspaceActivityRow[],
  {
    now,
    mainChatId,
    lastPostSentAt,
  }: { now: number; mainChatId: string; lastPostSentAt: number | null }
): WorkspaceActivityRow | null {
  const lines = getWorkspaceActivityLines(rows, { now, mainChatId }).filter(
    (line) => lastPostSentAt === null || !goesBefore(line, lastPostSentAt)
  );
  return mergeWorkspaceActivityLines(lines).at(-1) ?? null;
}

/**
 * Whether a line goes before a post sent at `sentAt`: the post came after the
 * line appeared, or on a later day than the line's last post. A line still
 * open at midnight would otherwise land among the next day's posts.
 */
function goesBefore(line: WorkspaceActivityRow, sentAt: number) {
  return (
    sentAt >= line.closesAt ||
    (sentAt > line.lastAt && !isSameDay(sentAt, line.lastAt))
  );
}

/**
 * Places lines among a chat's posts. Each line goes before the first post sent
 * after it appeared, or the first on a later day; lines newer than every post, or every line when the chat
 * has no posts, come back as `trailing`. Lines older than the loaded posts are
 * left out while `hasOlderPosts` (unloaded history) remains, and otherwise go
 * before the first post. Lines that land together are merged, a day at a time.
 * `posts` may be in either order.
 */
export function placeWorkspaceActivityLines(
  lines: WorkspaceActivityRow[],
  posts: Pick<db.Post, 'id' | 'sentAt'>[],
  { hasOlderPosts = true }: { hasOlderPosts?: boolean } = {}
): {
  beforePost: Map<string, WorkspaceActivityRow[]>;
  trailing: WorkspaceActivityRow[];
} {
  const ascending = [...posts].sort((a, b) => a.sentAt - b.sentAt);
  const beforePost = new Map<string, WorkspaceActivityRow[]>();
  if (!ascending.length) {
    return { beforePost, trailing: mergeWorkspaceActivityDays(lines) };
  }
  const trailing: WorkspaceActivityRow[] = [];
  const oldest = ascending[0].sentAt;
  for (const line of lines) {
    // A line older than the loaded posts belongs to history not on screen.
    if (hasOlderPosts && line.closesAt < oldest) {
      continue;
    }
    const next = ascending.find((post) => goesBefore(line, post.sentAt));
    if (!next) {
      trailing.push(line);
      continue;
    }
    const list = beforePost.get(next.id) ?? [];
    list.push(line);
    beforePost.set(next.id, list);
  }
  beforePost.forEach((list, postId) =>
    beforePost.set(postId, mergeWorkspaceActivityDays(list))
  );
  return { beforePost, trailing: mergeWorkspaceActivityDays(trailing) };
}

/**
 * Merges lines that land together within each day of their last posts, so a
 * row never spans a day divider. Days come back in order.
 */
function mergeWorkspaceActivityDays(lines: WorkspaceActivityRow[]) {
  const days: WorkspaceActivityRow[][] = [];
  for (const line of [...lines].sort((a, b) => a.closesAt - b.closesAt)) {
    const day = days.at(-1);
    if (day && isSameDay(day[0].lastAt, line.lastAt)) {
      day.push(line);
    } else {
      days.push([line]);
    }
  }
  return days.flatMap(mergeWorkspaceActivityLines);
}

/** Rows placed together that share a day. */
export interface WorkspaceActivityDay {
  /** A time on the day. */
  at: number;
  rows: WorkspaceActivityRow[];
  /** On the day of the post after the rows, so under that post's divider. */
  withNextPost: boolean;
  /** Nothing above is on this day, so the rows need the day's divider. */
  opensDay: boolean;
}

/**
 * Splits rows placed together, as `placeWorkspaceActivityLines` returns them,
 * at their day changes, so the chat can date them with the dividers it draws
 * between posts. `previousAt` and `nextAt` are the times of the posts above and
 * below the rows, null where there is none.
 */
export function splitWorkspaceActivityDays(
  rows: WorkspaceActivityRow[],
  { previousAt, nextAt }: { previousAt: number | null; nextAt: number | null }
): WorkspaceActivityDay[] {
  const days: WorkspaceActivityDay[] = [];
  for (const row of rows) {
    const day = days.at(-1);
    if (day && isSameDay(day.at, row.lastAt)) {
      day.rows.push(row);
      continue;
    }
    const above = day ? day.at : previousAt;
    const withNextPost = nextAt !== null && isSameDay(nextAt, row.lastAt);
    days.push({
      at: row.lastAt,
      rows: [row],
      withNextPost,
      opensDay:
        !withNextPost && (above === null || !isSameDay(above, row.lastAt)),
    });
  }
  return days;
}

interface UnreadMark {
  channelId: string | null;
  count?: number | null;
  firstUnreadPostReceivedAt?: number | null;
}

/**
 * Whether a row holds a post the channel, or for replies the thread, still
 * counts as unread. Receipt order can differ from the order of the posts.
 */
export function isWorkspaceActivityRowUnread(
  row: WorkspaceActivityRow,
  unreads: {
    channels: (UnreadMark & { countWithoutThreads: number })[];
    threads: (UnreadMark & { threadId: string | null })[];
  }
) {
  const mark = row.parentId
    ? unreads.threads.find(
        (thread) =>
          thread.channelId === row.channelId && thread.threadId === row.parentId
      )
    : unreads.channels.find((channel) => channel.channelId === row.channelId);
  const count = row.parentId
    ? (mark?.count ?? 0)
    : ((mark as { countWithoutThreads?: number } | undefined)
        ?.countWithoutThreads ?? 0);
  if (!mark || count <= 0) {
    return false;
  }
  const boundary = mark.firstUnreadPostReceivedAt;
  return (
    boundary == null ||
    row.posts.some((post) => (post.receivedAt ?? post.sentAt) >= boundary)
  );
}

/**
 * The main chat's lines whose posts the viewer hasn't read. A workspace's
 * unread count adds one for each line as the main chat shows them, and
 * reading the main chat reads what they cover.
 */
export function getUnreadWorkspaceActivityLines(
  rows: WorkspaceActivityRow[],
  {
    now,
    mainChatId,
    unreads,
  }: {
    now: number;
    mainChatId: string;
    unreads: Parameters<typeof isWorkspaceActivityRowUnread>[1];
  }
): WorkspaceActivityRow[] {
  return getWorkspaceActivityLines(rows, { now, mainChatId }).filter((line) =>
    isWorkspaceActivityRowUnread(line, unreads)
  );
}

/** How many lines the main chat shows for `lines`, a channel's repeats added up. */
export function countWorkspaceActivityLines(lines: WorkspaceActivityRow[]) {
  return mergeWorkspaceActivityLines(lines).length;
}

/**
 * What reading `lines` reads: each channel, or thread for replies, up to the
 * newest post the lines hold there.
 */
export function workspaceActivityLineReads(lines: WorkspaceActivityRow[]): {
  channelId: string;
  parentId: string | null;
  upTo: number;
}[] {
  const reads = new Map<
    string,
    { channelId: string; parentId: string | null; upTo: number }
  >();
  for (const line of lines) {
    for (const post of line.posts) {
      const parentId = line.kind === 'replies' ? (post.parentId ?? null) : null;
      const key = `${line.channelId}/${parentId ?? ''}`;
      const at = post.receivedAt ?? post.sentAt;
      const held = reads.get(key);
      if (!held || held.upTo < at) {
        reads.set(key, { channelId: line.channelId, parentId, upTo: at });
      }
    }
  }
  return [...reads.values()];
}

/** A Bucket file as an activity item. The manifest stores seconds. */
export function bucketFileActivityItem(file: {
  channelId: string;
  entryId: number;
  parentId: number | null;
  createdBy: string;
  createdAt: number;
}): WorkspaceActivityPost {
  const sentAt = file.createdAt * 1000;
  return {
    id: String(file.entryId),
    channelId: file.channelId,
    parentId: file.parentId === null ? null : String(file.parentId),
    type: 'file',
    authorId: file.createdBy,
    sentAt,
    receivedAt: sentAt,
    title: null,
    textContent: null,
  };
}

/** A note created or edited in a Notes channel as an activity item. */
export function notesNoteActivityItem(note: {
  channelId: string;
  noteId: string;
  authorId: string;
  at: number;
  title: string | null;
  edited: boolean;
}): WorkspaceActivityPost {
  return {
    id: note.noteId,
    channelId: note.channelId,
    parentId: null,
    type: 'note',
    authorId: note.authorId,
    sentAt: note.at,
    receivedAt: note.at,
    title: note.title,
    textContent: null,
    edited: note.edited,
  };
}
