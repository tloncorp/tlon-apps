import type * as db from '@tloncorp/shared/db';
import {
  type BlockData,
  type InlineData,
  type ListData,
  convertContent,
  isToday,
  makePrettyDay,
  makePrettyTime,
} from '@tloncorp/shared/logic';

import {
  isValidUrl,
  makePrettyDurationFromSeconds,
  makePrettyTimeFromMs,
} from '@tloncorp/api/lib/utils';
import { getChannelType } from '@tloncorp/api/urbit';
import { formatMemorySize } from '@tloncorp/shared/utils';
import { FilePreview, getNativeEmoji, makeSigil } from '@tloncorp/ui';
import { formatDistanceToNow } from 'date-fns';

import {
  adjustColorContrastForTheme,
  getContrastingColor,
} from '../../../utils/colorUtils';
import { computeReactionDetails } from '../../../utils/postUtils';
import {
  DUMMY_WAVEFORM_VALUES,
  listItemMarkerType,
} from '../../PostContent/BlockRenderer';
import {
  type HighlightedCodeRun,
  highlightCodeRuns,
} from '../../HighlightedCode';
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
  /** In $tertiaryText, as an inline quote is. */
  quiet?: true;
};

/**
 * One block of a message as the native list draws it. Blocks the native list
 * does not draw yet arrive as a `placeholder` with a short label.
 */
export type NativeMessageBlock =
  | { type: 'text'; runs: NativeTextRun[] }
  | { type: 'header'; level: number; runs: NativeTextRun[] }
  | { type: 'blockquote'; runs: NativeTextRun[] }
  | { type: 'list'; list: NativeList }
  | { type: 'rule' }
  | { type: 'bigEmoji'; text: string }
  | { type: 'code'; runs: HighlightedCodeRun[] }
  /** Width and height are the image's pixels, 0 when the post did not say. */
  | { type: 'image'; src: string; width: number; height: number }
  /** LinkBlock: a card with the domain, an optional picture and the page's details. */
  | {
      type: 'link';
      domain: string;
      /** False when the URL does not parse; the card then shows it as text. */
      valid: boolean;
      siteName: string;
      title: string;
      description: string | null;
      image: string | null;
    }
  /** VoiceMemoBlock, before it is played. */
  | {
      type: 'voicememo';
      duration: string | null;
      waveform: number[];
      transcription: string | null;
    }
  /** VideoPreview: the poster or a grey box, with a play badge. */
  | {
      type: 'video';
      poster: string | null;
      /** 0 when unknown; the box is then square. */
      width: number;
      height: number;
      duration: string | null;
    }
  /** FileUploadPreview. */
  | {
      type: 'file';
      name: string;
      size: string | null;
      ext: string | null;
      uploading: boolean;
    }
  /** A reference to a post, channel, workspace or note, as ContentReference draws it. */
  | {
      type: 'reference';
      label: string;
      icon: NativeReferenceIcon;
      body: NativeReferenceBody;
    }
  /** A wrapper with nothing in it, as a reference inside a reference leaves. */
  | { type: 'empty' }
  | { type: 'placeholder'; label: string };

/** The icon in a reference's header, named as in typeMeta. */
export type NativeReferenceIcon = 'chat' | 'gallery' | 'notebook' | 'group';

/** What a reference shows under its header. */
export type NativeReferenceBody =
  /** ReferenceSkeleton, in a frame of its own; `error` adds its icon. */
  | { kind: 'skeleton'; message: string; error?: true }
  /** ChatReferenceContent: the author's line, then the post's own blocks. */
  | {
      kind: 'post';
      authorId: string;
      author: string;
      blocks: NativeMessageBlock[];
    };

type ReferenceBlockData = Extract<BlockData, { type: 'reference' }>;

/**
 * What a reference resolved to, as the loaders in ContentReference see it.
 * Each state is one object for as long as it lasts, so rows can tell whether
 * a reference they drew has changed by identity.
 */
export type NativeReferenceData =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'post'; post: db.Post };

export const LOADING_REFERENCE: NativeReferenceData = { status: 'loading' };

export type NativeReferenceLookup = (
  reference: ReferenceBlockData
) => NativeReferenceData;

/** A list level as ListBlock draws it: its own line, then its items. */
export type NativeList = {
  runs: NativeTextRun[] | null;
  items: {
    /** "1.", "•︎", or null for a task, whose checkbox is in its line. */
    marker: string | null;
    list: NativeList;
  }[];
};

export type NativeMessageRow = {
  key: string;
  /** Changes whenever anything the row draws changes. */
  hash: string;
  authorId: string;
  /** Present only on the first message of an author's run. */
  author: { name: string; time: string; edited?: true } | null;
  dayDivider: string | null;
  unreadDivider: string | null;
  /** Extra space above a row that starts a new author's run. */
  startsBlock: boolean;
  /**
   * Drawn in place of the message: it was deleted, hidden or sent by a
   * blocked author. `action` is the button beside the label.
   */
  notice?: { label: string; action?: string };
  blocks: NativeMessageBlock[];
  reactions?: { value: string; count: number; mine?: true }[];
  /** The line under a message: its replies, an edit, a failed send. */
  summary?: {
    replies?: { label: string; time: string; contactIds: string[] };
    edited?: true;
    failed?: string;
  };
  /** The ticks at the top right while a message is on its way. */
  delivery?: Exclude<db.PostDeliveryStatus, 'failed'>;
};

/**
 * How an author's avatar is drawn, keyed by contact id and sent once rather
 * than with every row. Colours are final, already adjusted for the theme.
 */
export type NativeAvatar = {
  background: string;
  /**
   * Sigil SVGs, drawn when there is no image or it cannot load: one for the
   * author line's avatar and a smaller one for reply summaries.
   */
  sigil: string | null;
  smallSigil: string | null;
  image: string | null;
};

export type BuildMessageRowsOptions = {
  firstUnreadId?: string | null;
  unreadCount?: number | null;
  anchorPostId?: string | null;
  /** Older posts remain to load, so the oldest given is held back. */
  hasOlderPosts?: boolean;
  showDividers?: boolean;
  resolveName: (contactId: string, contact?: db.Contact | null) => string;
  currentUserId: string;
  /** Show reply counts under messages; off inside a thread. */
  showReplies?: boolean;
  isAuthorBlocked?: (authorId: string) => boolean;
  /** What each reference resolved to; references load until it is given. */
  lookupReference?: NativeReferenceLookup;
  /**
   * Rows from earlier builds, reused while the post, the post before it,
   * these options and the references the row drew are unchanged. Keep one per
   * list; pass a stable `resolveName`.
   */
  cache?: NativeMessageRowCache;
};

export type NativeMessageRowCache = WeakMap<
  db.Post,
  {
    previous: db.Post | null;
    options: BuildMessageRowsOptions;
    references: [ReferenceBlockData, NativeReferenceData][];
    row: NativeMessageRow;
  }
>;

export function createNativeMessageRowCache(): NativeMessageRowCache {
  return new WeakMap();
}

/**
 * Turns posts, oldest first, into the rows the native message list draws.
 */
export function buildNativeMessageRows(
  posts: db.Post[],
  options: BuildMessageRowsOptions
): NativeMessageRow[] {
  const { firstUnreadId, anchorPostId, hasOlderPosts = false, cache } = options;
  const heldBack = getHeldBackPost({
    posts,
    hasOlderPosts,
    anchorPostId,
    firstUnreadId,
  });
  const shown = heldBack ? posts.slice(1) : posts;
  return shown.map((post, index) => {
    const previous = index > 0 ? shown[index - 1] : heldBack;
    const cached = cache?.get(post);
    if (
      cached &&
      cached.previous === previous &&
      sameRowOptions(cached.options, options) &&
      cached.references.every(
        ([reference, data]) => lookup(options, reference) === data
      )
    ) {
      return cached.row;
    }
    const references: [ReferenceBlockData, NativeReferenceData][] = [];
    const row = buildRow(post, previous, options, (reference) => {
      const data = lookup(options, reference);
      references.push([reference, data]);
      return data;
    });
    cache?.set(post, { previous, options, references, row });
    return row;
  });
}

function lookup(
  options: BuildMessageRowsOptions,
  reference: ReferenceBlockData
) {
  return options.lookupReference?.(reference) ?? LOADING_REFERENCE;
}

function sameRowOptions(
  a: BuildMessageRowsOptions,
  b: BuildMessageRowsOptions
) {
  return (
    a.firstUnreadId === b.firstUnreadId &&
    a.unreadCount === b.unreadCount &&
    a.anchorPostId === b.anchorPostId &&
    a.showDividers === b.showDividers &&
    a.showReplies === b.showReplies &&
    a.currentUserId === b.currentUserId &&
    a.isAuthorBlocked === b.isAuthorBlocked &&
    a.resolveName === b.resolveName
  );
}

function buildRow(
  post: db.Post,
  previous: db.Post | null,
  {
    firstUnreadId,
    unreadCount,
    anchorPostId,
    showDividers = true,
    showReplies = true,
    currentUserId,
    isAuthorBlocked,
    resolveName,
  }: BuildMessageRowsOptions,
  lookupReference: NativeReferenceLookup
): NativeMessageRow {
  const placement = getPostRowPlacement({
    post,
    previous,
    firstUnreadId,
    anchorPostId,
  });
  const showUnread = showDividers && placement.isFirstUnread;
  const showDay = showDividers && placement.isFirstPostOfDay;
  const notice = moderationNotice(post, isAuthorBlocked);
  // Notices and notes stand in for the whole message, author line included.
  const showAuthor = placement.showAuthor && !notice && post.type !== 'notice';
  const row: Omit<NativeMessageRow, 'hash'> = {
    key: post.id,
    authorId: post.authorId,
    author: showAuthor
      ? {
          name: resolveName(post.authorId, post.author),
          time: post.sentAt ? makePrettyTime(new Date(post.sentAt)) : '',
          ...(post.isEdited ? { edited: true as const } : {}),
        }
      : null,
    dayDivider:
      showDay && !showUnread ? makePrettyDay(new Date(post.receivedAt)) : null,
    unreadDivider: showUnread
      ? unreadDividerLabel(post, unreadCount ?? 0, placement.isFirstPostOfDay)
      : null,
    startsBlock: placement.isFirstPostOfBlock,
    ...(notice ? { notice } : {}),
    blocks: notice
      ? []
      : toNativeBlocks(post, { resolveName, lookupReference }),
    ...(notice
      ? {}
      : auxiliary(post, { showAuthor, showReplies, currentUserId })),
  };
  return { ...row, hash: hashString(JSON.stringify(row)) };
}

// As PostModeration chooses what to show in place of a message.
function moderationNotice(
  post: db.Post,
  isAuthorBlocked: BuildMessageRowsOptions['isAuthorBlocked']
): NativeMessageRow['notice'] {
  if (post.isDeleted) {
    return { label: 'Message deleted' };
  }
  if (post.hidden) {
    return { label: 'Message hidden or flagged.', action: 'Show anyway' };
  }
  if (isAuthorBlocked?.(post.authorId)) {
    return { label: 'Message from a blocked user.', action: 'Show anyway' };
  }
  return undefined;
}

// As StaticChatMessage shows reactions, the reply summary and delivery.
function auxiliary(
  post: db.Post,
  {
    showAuthor,
    showReplies,
    currentUserId,
  }: { showAuthor: boolean; showReplies: boolean; currentUserId: string }
): Pick<NativeMessageRow, 'reactions' | 'summary' | 'delivery'> {
  const result: Pick<NativeMessageRow, 'reactions' | 'summary' | 'delivery'> =
    {};
  if (post.reactions?.length) {
    const details = computeReactionDetails(post.reactions, currentUserId);
    result.reactions = details.list.map((reaction) => ({
      value: getNativeEmoji(reaction.value) || '❓',
      count: reaction.count,
      ...(reaction.value === details.self.value ? { mine: true as const } : {}),
    }));
  }
  const { replyCount, replyTime, replyContactIds } = post;
  const summary: NonNullable<NativeMessageRow['summary']> = {};
  if (showReplies && replyCount && replyTime && replyContactIds) {
    summary.replies = {
      label: `${replyCount} ${replyCount > 1 ? 'replies' : 'reply'}`,
      time: `${formatDistanceToNow(replyTime)} ago`,
      contactIds: replyContactIds,
    };
  }
  if (!showAuthor && post.isEdited) {
    summary.edited = true;
  }
  if (
    post.deliveryStatus === 'failed' ||
    post.editStatus === 'failed' ||
    post.deleteStatus === 'failed'
  ) {
    summary.failed = 'Send failed, tap to retry';
  }
  if (Object.keys(summary).length > 0) {
    result.summary = summary;
  }
  if (post.deliveryStatus && post.deliveryStatus !== 'failed') {
    result.delivery = post.deliveryStatus;
  }
  return result;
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

type BlockContext = {
  resolveName: BuildMessageRowsOptions['resolveName'];
  lookupReference: NativeReferenceLookup;
  /** Inside a reference, where references are left out (ReferenceBlock). */
  nested?: boolean;
};

function toNativeBlocks(
  post: db.Post,
  context: BlockContext
): NativeMessageBlock[] {
  let blocks: BlockData[];
  try {
    blocks = convertContent(post.content, post.blob ?? undefined);
  } catch (e) {
    console.error('Failed to convert post content:', e);
    return [];
  }
  return blocks.map((block) => toNativeBlock(block, context));
}

function toNativeBlock(
  block: BlockData,
  context: BlockContext
): NativeMessageBlock {
  const { resolveName } = context;
  switch (block.type) {
    case 'reference':
      return context.nested
        ? { type: 'empty' }
        : toNativeReference(block, context);
    case 'paragraph':
      return { type: 'text', runs: toRuns(block.content, {}, resolveName) };
    case 'blockquote':
      return {
        type: 'blockquote',
        runs: toRuns(block.content, {}, resolveName),
      };
    case 'header':
      return {
        type: 'header',
        level: Number(block.level.slice(1)),
        runs: toRuns(block.children, {}, resolveName),
      };
    case 'list':
      return { type: 'list', list: toNativeList(block.list, resolveName) };
    case 'rule':
      return { type: 'rule' };
    case 'link':
      return toNativeLink(block);
    case 'file':
      return toNativeFile(block.file);
    case 'voicememo': {
      const memo = block.voiceMemo;
      return {
        type: 'voicememo',
        duration:
          memo.duration != null
            ? makePrettyTimeFromMs(memo.duration * 1000)
            : null,
        waveform: memo.waveformPreview ?? DUMMY_WAVEFORM_VALUES,
        transcription: memo.transcription || null,
      };
    }
    case 'video':
      return {
        type: 'video',
        poster: block.video.posterUri ?? null,
        width: block.video.width ?? 0,
        height: block.video.height ?? 0,
        duration: makePrettyDurationFromSeconds(block.video.duration) ?? null,
      };
    case 'image':
      return {
        type: 'image',
        src: block.src,
        width: block.width || 0,
        height: block.height || 0,
      };
    case 'bigEmoji':
      return { type: 'bigEmoji', text: block.emoji };
    case 'code':
      return {
        type: 'code',
        runs: highlightCodeRuns(block.content, block.lang),
      };
    default:
      return { type: 'placeholder', label: placeholderLabel(block) };
  }
}

// As ContentReference's typeMeta labels a reference's header.
const REFERENCE_HEADERS: Record<
  string,
  { label: string; icon: NativeReferenceIcon }
> = {
  gallery: { label: 'Gallery Post', icon: 'gallery' },
  notebook: { label: 'Notebook Post', icon: 'notebook' },
  chat: { label: 'Chat Post', icon: 'chat' },
  group: { label: 'Workspace', icon: 'group' },
};

function toNativeReference(
  reference: ReferenceBlockData,
  context: BlockContext
): NativeMessageBlock {
  if (reference.referenceType !== 'channel') {
    return { type: 'placeholder', label: 'Reference' };
  }
  const header =
    REFERENCE_HEADERS[getChannelType(reference.channelId)] ??
    REFERENCE_HEADERS.chat;
  const data = context.lookupReference(reference);
  const body: NativeReferenceBody =
    data.status === 'post'
      ? {
          kind: 'post',
          authorId: data.post.authorId,
          author: context.resolveName(data.post.authorId, data.post.author),
          blocks: toNativeBlocks(data.post, { ...context, nested: true }),
        }
      : referenceSkeleton(data);
  return { type: 'reference', ...header, body };
}

// The skeleton Reference shows while it loads, fails or finds nothing.
function referenceSkeleton(data: NativeReferenceData): NativeReferenceBody {
  switch (data.status) {
    case 'loading':
      return { kind: 'skeleton', message: 'Loading remote content...' };
    case 'error':
      return {
        kind: 'skeleton',
        message: 'Content not available',
        error: true,
      };
    default:
      return { kind: 'skeleton', message: 'Content not available' };
  }
}

function toNativeLink(
  block: Extract<BlockData, { type: 'link' }>
): NativeMessageBlock {
  const valid = isValidUrl(block.url);
  const domain = valid ? new URL(block.url).hostname : block.url;
  return {
    type: 'link',
    domain,
    valid,
    siteName: block.siteName || domain,
    title: block.title || block.url,
    description: block.description || null,
    image: block.previewImageUrl || null,
  };
}

function toNativeFile(
  file: Extract<BlockData, { type: 'file' }>['file']
): NativeMessageBlock {
  const extension = FilePreview.fileExtensionFrom({
    filename: file.name,
    mimeType: file.mimeType,
    uri: file.fileUri,
  });
  return {
    type: 'file',
    name: file.name ?? '',
    size: file.size < 0 ? null : formatMemorySize(file.size),
    // FilePreview shows the extension only when it is short.
    ext: extension && extension.length <= 4 ? extension.toUpperCase() : null,
    uploading:
      file.fileUri == null ||
      file.fileUri.startsWith('file://') ||
      file.fileUri.startsWith('blob:'),
  };
}

function toNativeList(
  list: ListData,
  resolveName: BuildMessageRowsOptions['resolveName']
): NativeList {
  return {
    runs: list.content.length ? toRuns(list.content, {}, resolveName) : null,
    items: (list.children ?? []).map((child, index) => {
      const marker = listItemMarkerType(list.type ?? 'unordered', child);
      return {
        marker:
          marker === 'ordered'
            ? `${index + 1}.`
            : marker === 'unordered'
              ? '•︎'
              : null,
        list: toNativeList(child, resolveName),
      };
    }),
  };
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
        // InlineBlockquote: " > " and the quote, in $tertiaryText.
        runs.push(
          { text: ' > ', ...style, quiet: true },
          ...toRuns(inline.children, { ...style, quiet: true }, resolveName),
          { text: ' ', ...style, quiet: true }
        );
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

// ContactAvatar's sizes: $2xl (24pt, a 16pt sigil) on the author line and
// $xl (16pt, a 12pt sigil) in reply summaries.
const SIGIL_SIZE = 16;
const SMALL_SIGIL_SIZE = 12;

/** As ContactAvatar and SigilAvatar choose an author's image and colours. */
export function buildNativeAvatar(
  contactId: string,
  contact: db.Contact | null | undefined,
  { themeName, disableAvatars }: { themeName: string; disableAvatars: boolean }
): NativeAvatar {
  const background = adjustColorContrastForTheme(
    contact?.color || '#000000',
    themeName === 'dark' ? 'dark' : 'light'
  );
  const image = contact?.avatarImage;
  // Planets and larger only; longer ids have no sigil.
  const sigil = (size: number) =>
    contactId.length <= 14
      ? makeSigil({
          point: contactId,
          detail: 'none',
          size,
          space: 'none',
          foreground: getContrastingColor(background),
          background,
        })
      : null;
  return {
    background,
    sigil: sigil(SIGIL_SIZE),
    smallSigil: sigil(SMALL_SIGIL_SIZE),
    image: image && !disableAvatars && !image.endsWith('.svg') ? image : null,
  };
}
