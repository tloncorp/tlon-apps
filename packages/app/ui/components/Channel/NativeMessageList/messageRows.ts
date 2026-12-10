import type * as db from '@tloncorp/shared/db';
import {
  type BlockData,
  type InlineData,
  convertContent,
  isToday,
  makePrettyDay,
  makePrettyTime,
} from '@tloncorp/shared/logic';

import { getHeldBackPost, getPostRowPlacement } from '../postRowPlacement';

/**
 * A run of text with one style. Optional fields are left out rather than set
 * to false, which keeps the rows small on their way to the native list.
 */
export type NativeTextRun = {
  text: string;
  bold?: true;
  italic?: true;
  strike?: true;
  code?: true;
  link?: string;
  mention?: string;
};

/**
 * One block of a message as the native list draws it. Blocks the native list
 * does not draw yet arrive as a `placeholder` with a short label.
 */
export type NativeMessageBlock =
  | { type: 'text'; runs: NativeTextRun[] }
  | { type: 'code'; text: string }
  | { type: 'placeholder'; label: string };

export type NativeMessageRow = {
  key: string;
  /** Changes whenever anything the row draws changes. */
  hash: string;
  authorId: string;
  /** Present only on the first message of an author's run. */
  author: { name: string; time: string } | null;
  dayDivider: string | null;
  unreadDivider: string | null;
  /** Extra space above a row that starts a new author's run. */
  startsBlock: boolean;
  blocks: NativeMessageBlock[];
};

export type BuildMessageRowsOptions = {
  firstUnreadId?: string | null;
  unreadCount?: number | null;
  anchorPostId?: string | null;
  /** Older posts remain to load, so the oldest given is held back. */
  hasOlderPosts?: boolean;
  showDividers?: boolean;
  resolveName: (contactId: string, contact?: db.Contact | null) => string;
};

/**
 * Turns posts, oldest first, into the rows the native message list draws.
 */
export function buildNativeMessageRows(
  posts: db.Post[],
  {
    firstUnreadId,
    unreadCount,
    anchorPostId,
    hasOlderPosts = false,
    showDividers = true,
    resolveName,
  }: BuildMessageRowsOptions
): NativeMessageRow[] {
  const heldBack = getHeldBackPost({
    posts,
    hasOlderPosts,
    anchorPostId,
    firstUnreadId,
  });
  const shown = heldBack ? posts.slice(1) : posts;
  return shown.map((post, index) => {
    const previous = index > 0 ? shown[index - 1] : heldBack;
    const placement = getPostRowPlacement({
      post,
      previous,
      firstUnreadId,
      anchorPostId,
    });
    const showUnread = showDividers && placement.isFirstUnread;
    const showDay = showDividers && placement.isFirstPostOfDay;
    const row: Omit<NativeMessageRow, 'hash'> = {
      key: post.id,
      authorId: post.authorId,
      author: placement.showAuthor
        ? {
            name: resolveName(post.authorId, post.author),
            time: post.sentAt ? makePrettyTime(new Date(post.sentAt)) : '',
          }
        : null,
      dayDivider:
        showDay && !showUnread
          ? makePrettyDay(new Date(post.receivedAt))
          : null,
      unreadDivider: showUnread
        ? unreadDividerLabel(post, unreadCount ?? 0, placement.isFirstPostOfDay)
        : null,
      startsBlock: placement.isFirstPostOfBlock,
      blocks: post.isDeleted
        ? [{ type: 'placeholder', label: 'Message deleted' }]
        : toNativeBlocks(post, resolveName),
    };
    return { ...row, hash: hashString(JSON.stringify(row)) };
  });
}

// Matches ChannelDivider's label.
function unreadDividerLabel(
  post: db.Post,
  unreadCount: number,
  isFirstPostOfDay: boolean
) {
  const hideTime = unreadCount && isToday(post.receivedAt) && !isFirstPostOfDay;
  const parts = [
    hideTime ? null : makePrettyDay(new Date(post.receivedAt)),
    unreadCount
      ? `${unreadCount} new message${unreadCount === 1 ? '' : 's below'}`
      : null,
  ].filter(Boolean);
  return parts.join(' • ');
}

function toNativeBlocks(
  post: db.Post,
  resolveName: BuildMessageRowsOptions['resolveName']
): NativeMessageBlock[] {
  let blocks: BlockData[];
  try {
    blocks = convertContent(post.content, post.blob ?? undefined);
  } catch (e) {
    console.error('Failed to convert post content:', e);
    return [];
  }
  return blocks.map((block) => toNativeBlock(block, resolveName));
}

function toNativeBlock(
  block: BlockData,
  resolveName: BuildMessageRowsOptions['resolveName']
): NativeMessageBlock {
  switch (block.type) {
    case 'paragraph':
    case 'blockquote':
      return { type: 'text', runs: toRuns(block.content, {}, resolveName) };
    case 'header':
      return {
        type: 'text',
        runs: toRuns(block.children, { bold: true }, resolveName),
      };
    case 'bigEmoji':
      return { type: 'text', runs: [{ text: block.emoji }] };
    case 'code':
      return { type: 'code', text: block.content };
    default:
      return { type: 'placeholder', label: placeholderLabel(block) };
  }
}

function placeholderLabel(block: BlockData) {
  switch (block.type) {
    case 'image':
      return 'Image';
    case 'video':
      return 'Video';
    case 'file':
      return 'File';
    case 'voicememo':
      return 'Voice memo';
    case 'link':
      return 'Link';
    case 'list':
      return 'List';
    case 'table':
      return 'Table';
    case 'rule':
      return 'Rule';
    case 'a2ui':
    case 'browser-card':
      return 'Card';
    default:
      return 'Quote';
  }
}

type RunStyle = Omit<NativeTextRun, 'text'>;

function toRuns(
  inlines: InlineData[],
  style: RunStyle,
  resolveName: BuildMessageRowsOptions['resolveName']
): NativeTextRun[] {
  const runs: NativeTextRun[] = [];
  const push = (text: string, extra: RunStyle = {}) => {
    if (text.length > 0) {
      runs.push({ text, ...style, ...extra });
    }
  };
  for (const inline of inlines) {
    switch (inline.type) {
      case 'text':
        push(inline.text);
        break;
      case 'lineBreak':
        push('\n');
        break;
      case 'link':
        push(inline.text || inline.href, { link: inline.href });
        break;
      case 'mention':
        push(resolveName(inline.contactId), { mention: inline.contactId });
        break;
      case 'groupMention':
        push(`@${inline.group}`, { mention: inline.group });
        break;
      case 'style': {
        const key = inline.style === 'strikethrough' ? 'strike' : inline.style;
        runs.push(
          ...toRuns(inline.children, { ...style, [key]: true }, resolveName)
        );
        break;
      }
      case 'task':
        push(inline.checked ? '☑ ' : '☐ ');
        runs.push(...toRuns(inline.children, style, resolveName));
        break;
      case 'blockquote':
        runs.push(...toRuns(inline.children, style, resolveName));
        break;
    }
  }
  return runs;
}

// FNV-1a. Only compared for equality; a collision would leave one row stale.
function hashString(value: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
