import type { StretchItem } from '@tloncorp/api';
import type * as db from '@tloncorp/api/types/models';

// A workspace's activity, grouped the way its Activity screen and the system
// lines in its main chat show it. Posts in one channel, or one thread, share a
// row until 15 minutes pass with nothing new. A mention of the viewer is
// always a row of its own. Everything here is a rule over posts the app
// already has; nothing depends on what the viewer has seen.

export const WORKSPACE_ACTIVITY_QUIET_MS = 15 * 60 * 1000;

/** A chat or thread stretch needs this many messages for a system line. */
export const LINE_MIN_MESSAGES = 8;
/** ...from at least this many people. */
export const LINE_MIN_PEOPLE = 2;
/** Gallery posts close together that earn a system line. */
export const LINE_MIN_GALLERY_POSTS = 3;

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
  textContent: string | null;
  title: string | null;
  sentAt: number;
  receivedAt: number;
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
  /** The latest post, for the row's preview and its unread state. */
  newest: WorkspaceActivityNewest;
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
    textContent: post.textContent ?? null,
    title: post.title ?? null,
    sentAt: post.sentAt,
    receivedAt: post.receivedAt ?? post.sentAt,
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
      textContent: item.previewText ?? null,
      title: null,
      sentAt: item.lastAt,
      receivedAt: item.lastAt,
    },
    authorIds: item.authorIds,
    firstAt: item.firstAt,
    lastAt: item.lastAt,
    closesAt: item.at,
    isMention: item.isMention,
  };
}

/** Whether a row is busy enough to be shown as a line in the main chat. */
export function isLineWorthy(row: WorkspaceActivityRow) {
  if (row.isMention) {
    return false;
  }
  switch (row.kind) {
    case 'messages':
    case 'replies':
      return (
        row.count >= LINE_MIN_MESSAGES &&
        row.authorIds.length >= LINE_MIN_PEOPLE
      );
    case 'posts':
      return row.count >= LINE_MIN_GALLERY_POSTS;
    case 'notes':
      return true;
  }
}

/**
 * The rows the main chat shows as system lines at `now`: busy rows from other
 * channels that have gone quiet, oldest first. A line appears when its row
 * closes and never changes after that.
 */
export function getWorkspaceActivityLines(
  rows: WorkspaceActivityRow[],
  { now, mainChatId }: { now: number; mainChatId: string }
): WorkspaceActivityRow[] {
  return rows
    .filter(
      (row) =>
        row.channelId !== mainChatId && row.closesAt <= now && isLineWorthy(row)
    )
    .sort((a, b) => a.closesAt - b.closesAt);
}

/**
 * Places lines among a chat's posts. Each line goes before the first post sent
 * after it appeared; lines newer than every post, or every line when the chat
 * has no posts, come back as `trailing`. Lines older than the loaded posts are
 * left out while `hasOlderPosts` (unloaded history) remains, and otherwise go
 * before the first post. `posts` may be in either order.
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
    return { beforePost, trailing: [...lines] };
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
  return { beforePost, trailing };
}

interface UnreadMark {
  channelId: string | null;
  count?: number | null;
  firstUnreadPostReceivedAt?: number | null;
}

/**
 * Whether a row holds a post the channel, or for replies the thread, still
 * counts as unread: its newest post arrived at or after the first unread one.
 */
export function isWorkspaceActivityRowUnread(
  row: WorkspaceActivityRow,
  unreads: {
    channels: (UnreadMark & { countWithoutThreads: number })[];
    threads: (UnreadMark & { threadId: string | null })[];
  }
) {
  const arrivedAt = row.newest.receivedAt;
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
  return (
    mark.firstUnreadPostReceivedAt == null ||
    arrivedAt >= mark.firstUnreadPostReceivedAt
  );
}
