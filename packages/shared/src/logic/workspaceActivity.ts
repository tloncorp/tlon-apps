import type { StretchItem } from '@tloncorp/api';
import type * as db from '@tloncorp/api/types/models';

// A workspace's activity, grouped the way its Activity screen and the system
// lines in its main chat show it. Posts in one channel, or one thread, share a
// row until 15 minutes pass with nothing new. A mention of the viewer is
// always a row of its own. Everything here is a rule over posts the app
// already has; nothing depends on what the viewer has seen.

export const WORKSPACE_ACTIVITY_QUIET_MS = 15 * 60 * 1000;

export type WorkspaceActivityKind = 'messages' | 'replies' | 'posts' | 'notes';

/**
 * What activity rows need from a post. The database query returns only these
 * fields, with `mentionsViewer` worked out in SQL; full posts work too, and
 * are checked for mentions from their content.
 */
export type WorkspaceActivityPost = Pick<
  db.Post,
  | 'id'
  | 'channelId'
  | 'parentId'
  | 'type'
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
  > & { mentionsViewer?: boolean };

export interface WorkspaceActivityNewest {
  id: string;
  authorId: string;
  textContent: string | null;
  title: string | null;
  sentAt: number;
}

export interface WorkspaceActivityRow {
  /** Stable while the row grows: channel, thread and first post. */
  key: string;
  channelId: string;
  /** The thread's parent post, for replies. */
  parentId: string | null;
  kind: WorkspaceActivityKind;
  /** How many posts the row holds. */
  count: number;
  /** Where the row starts, for opening it. */
  firstPostId: string;
  /** The latest post, for the row's preview. */
  newest: WorkspaceActivityNewest;
  /** When its last post arrived, which can be later than the newest one's. */
  lastReceivedAt: number;
  /** The threads its replies are in, oldest first. */
  threadIds: string[];
  /** Everyone who posted, the most recent first. */
  authorIds: string[];
  firstAt: number;
  lastAt: number;
  /** When the row stops taking posts: the quiet gap after its last one. */
  closesAt: number;
  /** A post that mentions the viewer. Such a row holds that post alone. */
  isMention: boolean;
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

function newestOf(post: WorkspaceActivityPost): WorkspaceActivityNewest {
  return {
    id: post.id,
    authorId: post.authorId,
    textContent: post.textContent ?? null,
    title: post.title ?? null,
    sentAt: post.sentAt,
  };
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
    count: 1,
    firstPostId: post.id,
    newest: newestOf(post),
    lastReceivedAt: post.receivedAt ?? post.sentAt,
    threadIds: parentId ? [parentId] : [],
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
    const streamKey = `${post.channelId}:${
      post.type === 'reply' ? (post.parentId ?? '') : ''
    }`;
    const index = latest.get(streamKey);
    if (index !== undefined && post.sentAt - rows[index].lastAt < quietMs) {
      if (!ownRows.has(index)) {
        rows[index] = { ...rows[index] };
        ownRows.add(index);
      }
      const row = rows[index];
      row.count += 1;
      row.newest = newestOf(post);
      row.lastReceivedAt = Math.max(
        row.lastReceivedAt,
        post.receivedAt ?? post.sentAt
      );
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

/** The row kind for a channel's posts, or replies in one of its threads. */
function kindOfChannel(
  channelId: string,
  parentId: string | null
): WorkspaceActivityKind {
  if (parentId) {
    return 'replies';
  }
  if (channelId.startsWith('heap/')) {
    return 'posts';
  }
  if (channelId.startsWith('diary/')) {
    return 'notes';
  }
  return 'messages';
}

/**
 * A row from an item %stretches keeps on the ship. A stretch closes at
 * `item.at`; a mention was sent then.
 */
export function rowFromStretchItem(
  item: Pick<
    StretchItem,
    | 'id'
    | 'at'
    | 'isMention'
    | 'channelId'
    | 'parentId'
    | 'firstPostId'
    | 'lastPostId'
    | 'count'
    | 'authorIds'
    | 'firstAt'
    | 'lastAt'
    | 'previewText'
  >
): WorkspaceActivityRow {
  return {
    key: item.id,
    channelId: item.channelId,
    parentId: item.parentId ?? null,
    kind: kindOfChannel(item.channelId, item.parentId ?? null),
    count: item.count,
    firstPostId: item.firstPostId,
    newest: {
      id: item.lastPostId,
      authorId: item.authorIds[0],
      textContent: item.previewText ?? null,
      title: null,
      sentAt: item.lastAt,
    },
    lastReceivedAt: item.lastAt,
    threadIds: item.parentId ? [item.parentId] : [],
    authorIds: item.authorIds,
    firstAt: item.firstAt,
    lastAt: item.lastAt,
    closesAt: item.at,
    isMention: item.isMention,
  };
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
 * line for its messages and one for its replies, so a quiet main chat doesn't
 * fill with them. Mentions stay apart. Replies from more than one thread have
 * no `parentId`.
 */
function mergeWorkspaceActivityLines(
  lines: WorkspaceActivityRow[]
): WorkspaceActivityRow[] {
  const merged = new Map<string, WorkspaceActivityRow>();
  for (const line of lines) {
    const key = line.isMention ? line.key : `${line.channelId}:${line.kind}`;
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
      count: held.count + line.count,
      firstPostId:
        held.firstAt <= line.firstAt ? held.firstPostId : line.firstPostId,
      newest: held.lastAt > line.lastAt ? held.newest : line.newest,
      lastReceivedAt: Math.max(held.lastReceivedAt, line.lastReceivedAt),
      threadIds: [...new Set([...held.threadIds, ...line.threadIds])],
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
  const count = line.count;
  if (line.isMention) {
    return 'New mention';
  }
  switch (line.kind) {
    case 'messages':
      return count === 1 ? '1 new message' : `${count} new messages`;
    case 'replies': {
      const replies = count === 1 ? '1 new reply' : `${count} new replies`;
      const threads = line.threadIds.length;
      return threads === 1
        ? `${replies} in a thread`
        : `${replies} in ${threads} threads`;
    }
    case 'posts':
    case 'notes':
      return count === 1 ? 'New post' : `${count} new posts`;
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
    (line) => lastPostSentAt === null || line.closesAt > lastPostSentAt
  );
  return mergeWorkspaceActivityLines(lines).at(-1) ?? null;
}

/**
 * Places lines among a chat's posts. Each line goes before the first post sent
 * after it appeared; lines newer than every post, or every line when the chat
 * has no posts, come back as `trailing`. Lines older than the loaded posts are
 * left out while `hasOlderPosts` (unloaded history) remains, and otherwise go
 * before the first post. Lines that land together are merged. `posts` may be in
 * either order.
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
    return { beforePost, trailing: mergeWorkspaceActivityLines(lines) };
  }
  const trailing: WorkspaceActivityRow[] = [];
  const oldest = ascending[0].sentAt;
  for (const line of lines) {
    // A line older than the loaded posts belongs to history not on screen.
    if (hasOlderPosts && line.closesAt < oldest) {
      continue;
    }
    const next = ascending.find((post) => post.sentAt >= line.closesAt);
    if (!next) {
      trailing.push(line);
      continue;
    }
    const list = beforePost.get(next.id) ?? [];
    list.push(line);
    beforePost.set(next.id, list);
  }
  beforePost.forEach((list, postId) =>
    beforePost.set(postId, mergeWorkspaceActivityLines(list))
  );
  return { beforePost, trailing: mergeWorkspaceActivityLines(trailing) };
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
  return boundary == null || row.lastReceivedAt >= boundary;
}
