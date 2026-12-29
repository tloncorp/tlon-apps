import type { ContentReference } from '@tloncorp/shared/domain';
import type * as db from '@tloncorp/shared/db';
import {
  ALL_MENTION_ID,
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
import type { BrowserCardBlockData } from '@tloncorp/api/client/postContent';
import { browserSessionLinkCard } from '../../../../features/browser/browserSessionLinkCard';
import { computeReactionDetails } from '../../../utils/postUtils';
import {
  DUMMY_WAVEFORM_VALUES,
  listItemMarkerType,
} from '../../PostContent/BlockRenderer';
import {
  type HighlightedCodeRun,
  highlightCodeRuns,
} from '../../HighlightedCode';
import {
  type ConversationRow,
  type PostWithNeighbors,
  getPostListKey,
} from '../PostList/shared';
import { getPostRowPlacement } from '../postRowPlacement';
import type {
  NativeCardLookup,
  NativeCardNode,
  NativeCardPost,
} from './nativeCards';
import type { NativeFeedback, NativeFeedbackLookup } from './nativeFeedback';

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
  /** A group mention (@all or a role); pressing it opens the group. */
  groupMention?: true;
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
  /**
   * A bot's browser card, drawn by BrowserCard where the list hosts
   * it; the row keeps its space. `key` is "<post id><US><block index>".
   */
  | { type: 'hosted'; key: string; block: BrowserCardBlockData }
  | { type: 'bigEmoji'; text: string }
  /**
   * CodeBlock. `index` counts a message's own code blocks, naming the one
   * Copy copies; `copied` while its Copy reads "Copied".
   */
  | {
      type: 'code';
      runs: HighlightedCodeRun[];
      index?: number;
      copied?: true;
    }
  /** Width and height are the image's pixels, 0 when the post did not say. */
  | {
      type: 'image';
      src: string;
      width: number;
      height: number;
      press?: string;
    }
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
      /** What a press opens (NativeRowPress); absent when it opens nothing. */
      press?: string;
    }
  /** VoiceMemoBlock; how playback is going comes separately (voiceMemo). */
  | {
      type: 'voicememo';
      /** The memo's file, which playback is keyed by. */
      src: string;
      duration: string | null;
      /** Its length in seconds, for seeking before it has loaded. */
      seconds: number | null;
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
      press?: string;
    }
  /** FileUploadPreview. */
  | {
      type: 'file';
      name: string;
      size: string | null;
      ext: string | null;
      uploading: boolean;
      press?: string;
    }
  /**
   * A reference to a post, channel, workspace or note, as ContentReference
   * draws it: the header, what it resolved to, then any skeleton, in that
   * order. With no header it is a lone skeleton (an app reference).
   */
  | {
      type: 'reference';
      header: { label: string; icon: NativeReferenceIcon } | null;
      content?: NativeReferenceContent;
      skeleton?: NativeReferenceSkeleton;
      press?: string;
    }
  /**
   * TableBlock: each row's cells (the header first) and each column's
   * alignment; it scrolls sideways when wider than the message.
   */
  | {
      type: 'table';
      cells: NativeTextRun[][][];
      align: ('left' | 'center' | 'right' | null)[];
    }
  /** A bot card (A2UIBlock), described for the native list to draw. */
  | {
      type: 'card';
      node: NativeCardNode | null;
      /** "Retry setup", when automatic provisioning failed. */
      retry: { pending: boolean; button: NativeCardNode } | null;
    }
  /** $l of space after content that is only cards (ChatContentRenderer). */
  | { type: 'space' }
  /** A wrapper with nothing in it, as a reference inside a reference leaves. */
  | { type: 'empty' }
  | { type: 'placeholder'; label: string };

/** An icon in a reference's header, named for the Icon it stands for. */
export type NativeReferenceIcon =
  | 'chat'
  | 'gallery'
  | 'notebook'
  | 'group'
  | 'face'
  | 'bulletin'
  | 'folder';

/** ReferenceSkeleton, in a frame of its own; `error` adds its icon. */
export type NativeReferenceSkeleton = { message: string; error?: true };

/** What a reference shows under its header. */
export type NativeReferenceContent =
  /** ChatReferenceContent: the author's line, then the post's own blocks. */
  | {
      kind: 'post';
      authorId: string;
      author: string;
      blocks: NativeMessageBlock[];
    }
  /**
   * GalleryContentRenderer, large and embedded: a post's images alone if it
   * has any, else its blocks in the gallery's wider wrappers.
   */
  | { kind: 'gallery'; blocks: NativeMessageBlock[] }
  /** A workspace or channel as a ListItem: its icon, title and subtitle. */
  | ({ kind: 'listItem' } & NativeListItem)
  /**
   * NoteReferenceContent and NotesSaidReferenceContent: the title, the
   * author's line, then six lines of text or the note's snippet.
   */
  | {
      kind: 'notebook';
      title: string | null;
      authorId: string;
      author: string;
      text?: string;
      blocks?: NativeMessageBlock[];
    };

export type NativeListItem = {
  icon: NativeGroupIcon;
  title: string;
  subtitle: string | null;
};

/**
 * A workspace's or channel's icon, as GroupAvatar and ChannelAvatar choose
 * it: the image when there is one, over the fallback shown if it fails.
 */
export type NativeGroupIcon = {
  image: string | null;
  fallback:
    | { kind: 'faces'; contactIds: string[] }
    | { kind: 'text'; text: string; background: string; color: string };
};

type ReferenceBlockData = Extract<BlockData, { type: 'reference' }>;

/**
 * What a reference's loader saw, as the loaders in ContentReference see it.
 * Each state is one object for as long as it lasts, so rows can tell whether
 * a reference they drew has changed by identity.
 */
export type NativeReferenceData =
  /** Before its loader has reported. */
  | { status: 'loading' }
  | {
      status: 'post';
      channelTitle: string | null;
      post: db.Post | null;
      isLoading: boolean;
      isError: boolean;
    }
  | {
      status: 'group';
      item: NativeListItem | null;
      isLoading: boolean;
      isError: boolean;
    }
  | {
      status: 'channel';
      item: NativeListItem | null;
      /** Shown in the skeleton when the channel can't be found. */
      title: string;
      isLoading: boolean;
    }
  | {
      status: 'note';
      note: { title: string; author: string; snippet: BlockData[] } | null;
      isLoading: boolean;
      isError: boolean;
    };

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
  /**
   * Present only on the first message of an author's run; `bot` is a bot's
   * badge (BotBadge), `offline` drawing it as a warning.
   */
  author: {
    name: string;
    time: string;
    edited?: true;
    bot?: { text: string; offline: boolean };
  } | null;
  dayDivider: string | null;
  unreadDivider: string | null;
  /** Extra space above a row that starts a new author's run. */
  startsBlock: boolean;
  /**
   * Drawn in place of the message: it was deleted, hidden or sent by a
   * blocked author. `action` is the button beside the label.
   */
  notice?: { label: string; action?: string };
  /** Holding it opens no menu, as for a notice or a message that is gone. */
  noMenu?: true;
  blocks: NativeMessageBlock[];
  /** `value` is what a press sends, `emoji` what is drawn. */
  reactions?: { value: string; emoji: string; count: number; mine?: true }[];
  /** The line under a message: its replies, an edit, a failed send. */
  summary?: {
    /** `unread`: the thread has unread replies, `notify` for ones that notify. */
    replies?: {
      label: string;
      time: string;
      contactIds: string[];
      unread?: 'notify' | 'quiet';
    };
    edited?: true;
    failed?: string;
  };
  /** The ticks at the top right while a message is on its way. */
  delivery?: Exclude<db.PostDeliveryStatus, 'failed'>;
  /** The controls under a reply from the user's own bot. */
  feedback?: NativeFeedback;
  /** Drawn by React instead (an activity row); the list keeps its space. */
  hosted?: true;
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
  showDividers?: boolean;
  resolveName: (contactId: string, contact?: db.Contact | null) => string;
  /** A role's title, for group mentions; pass a stable one. */
  resolveRole?: (roleId: string) => string | undefined;
  /** A bot's badge (botBadgeLabel); pass a stable one. */
  resolveBotBadge?: (
    authorId: string
  ) => { text: string; offline: boolean } | null;
  /** Whether a post's thread has unread replies, and whether they notify. */
  lookupThreadUnread?: (post: db.Post) => 'notify' | 'quiet' | null;
  /** Which of a post's code blocks was just copied, if any. */
  lookupCopiedCode?: (postId: string) => number | null;
  currentUserId: string;
  /** Show reply counts under messages; off inside a thread. */
  showReplies?: boolean;
  isAuthorBlocked?: (authorId: string) => boolean;
  /** What each reference resolved to; references load until it is given. */
  lookupReference?: NativeReferenceLookup;
  /** Each post's bot cards; without them a post shows none (useNativeCards). */
  lookupCards?: NativeCardLookup;
  /** The feedback controls under the user's own bot's replies (useNativeFeedback). */
  lookupFeedback?: NativeFeedbackLookup;
  /** Hidden or blocked messages the user chose to see ("Show anyway"). */
  isRevealed?: (postId: string) => boolean;
  /**
   * Rows from earlier builds, reused while the post, its place in the list,
   * these options and the references the row drew are unchanged. Keep one per
   * list; pass a stable `resolveName`.
   */
  cache?: NativeMessageRowCache;
};

export type NativeMessageRowCache = WeakMap<
  db.Post,
  {
    item: PostWithNeighbors;
    options: BuildMessageRowsOptions;
    references: [ReferenceBlockData, NativeReferenceData][];
    cards: NativeCardPost | null;
    feedback: NativeFeedback | null;
    threadUnread: 'notify' | 'quiet' | null;
    copiedCode: number | null;
    row: NativeMessageRow;
  }
>;

export function createNativeMessageRowCache(): NativeMessageRowCache {
  return new WeakMap();
}

/**
 * Turns a conversation's rows, oldest first, into the rows the native message
 * list draws.
 */
export function buildNativeMessageRows(
  items: ConversationRow[],
  options: BuildMessageRowsOptions
): NativeMessageRow[] {
  const { cache } = options;
  return items.map((item) => {
    if (item.kind === 'activity') {
      return hostedRow(nativeRowKey(item));
    }
    const { post } = item;
    const cached = cache?.get(post);
    if (
      cached &&
      samePlace(cached.item, item) &&
      sameRowOptions(cached.options, options) &&
      cached.references.every(
        ([reference, data]) => lookup(options, reference) === data
      ) &&
      (options.lookupCards?.(post) ?? null) === cached.cards &&
      (options.lookupFeedback?.(post) ?? null) === cached.feedback &&
      (options.lookupThreadUnread?.(post) ?? null) === cached.threadUnread &&
      (options.lookupCopiedCode?.(post.id) ?? null) === cached.copiedCode
    ) {
      return cached.row;
    }
    const references: [ReferenceBlockData, NativeReferenceData][] = [];
    const cards = options.lookupCards?.(post) ?? null;
    const feedback = options.lookupFeedback?.(post) ?? null;
    const threadUnread = options.lookupThreadUnread?.(post) ?? null;
    const copiedCode = options.lookupCopiedCode?.(post.id) ?? null;
    const row = buildRow(
      item,
      options,
      cards,
      feedback,
      threadUnread,
      copiedCode,
      (reference) => {
        const data = lookup(options, reference);
        references.push([reference, data]);
        return data;
      }
    );
    cache?.set(post, {
      item,
      options,
      references,
      cards,
      feedback,
      threadUnread,
      copiedCode,
      row,
    });
    return row;
  });
}

function lookup(
  options: BuildMessageRowsOptions,
  reference: ReferenceBlockData
) {
  return options.lookupReference?.(reference) ?? LOADING_REFERENCE;
}

function samePlace(a: PostWithNeighbors, b: PostWithNeighbors) {
  return (
    a.previous === b.previous &&
    a.followsActivity === b.followsActivity &&
    a.opensDay === b.opensDay &&
    a.opensUnread === b.opensUnread
  );
}

/**
 * A message is keyed by its post's id, which presses and menus answer with;
 * activity rows as in the other lists.
 */
export function nativeRowKey(item: ConversationRow) {
  return item.kind === 'post' ? item.post.id : getPostListKey(item);
}

/** A row React draws; its content and height change without the row. */
function hostedRow(key: string): NativeMessageRow {
  return {
    key,
    hash: 'hosted',
    hosted: true,
    noMenu: true,
    authorId: '',
    author: null,
    dayDivider: null,
    unreadDivider: null,
    startsBlock: false,
    blocks: [],
  };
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
    a.isRevealed === b.isRevealed &&
    a.resolveName === b.resolveName &&
    a.resolveRole === b.resolveRole &&
    a.resolveBotBadge === b.resolveBotBadge
  );
}

function buildRow(
  item: PostWithNeighbors,
  {
    firstUnreadId,
    unreadCount,
    anchorPostId,
    showDividers = true,
    showReplies = true,
    currentUserId,
    isAuthorBlocked,
    isRevealed,
    resolveName,
    resolveRole,
    resolveBotBadge,
  }: BuildMessageRowsOptions,
  cards: NativeCardPost | null,
  feedback: NativeFeedback | null,
  threadUnread: 'notify' | 'quiet' | null,
  copiedCode: number | null,
  lookupReference: NativeReferenceLookup
): NativeMessageRow {
  const { post, opensDay } = item;
  const placement = getPostRowPlacement(item, { firstUnreadId, anchorPostId });
  const showUnread = showDividers && item.opensUnread;
  const showDay = showDividers && opensDay;
  const notice = moderationNotice(post, isAuthorBlocked, isRevealed);
  // Notices and notes stand in for the whole message, author line included.
  const showAuthor = placement.showAuthor && !notice && post.type !== 'notice';
  const bot = post.isBot ? (resolveBotBadge?.(post.authorId) ?? null) : null;
  const row: Omit<NativeMessageRow, 'hash'> = {
    key: nativeRowKey(item),
    authorId: post.authorId,
    author: showAuthor
      ? {
          name: resolveName(post.authorId, post.author),
          time: post.sentAt ? makePrettyTime(new Date(post.sentAt)) : '',
          ...(post.isEdited ? { edited: true as const } : {}),
          ...(bot ? { bot } : {}),
        }
      : null,
    dayDivider:
      showDay && !showUnread ? makePrettyDay(new Date(post.receivedAt)) : null,
    unreadDivider: showUnread
      ? unreadDividerLabel(post, unreadCount ?? 0, opensDay)
      : null,
    startsBlock: placement.isFirstPostOfBlock,
    ...(notice ? { notice } : {}),
    // As Scroller and ChatMessage: no menu for a note or a masked message.
    ...(notice || post.type === 'notice' ? { noMenu: true as const } : {}),
    blocks: notice
      ? []
      : numberCodeBlocks(
          messageBlocks(post, cards, {
            resolveName,
            resolveRole,
            lookupReference,
          }),
          copiedCode
        ),
    ...(notice
      ? {}
      : auxiliary(post, {
          showAuthor,
          showReplies,
          currentUserId,
          threadUnread,
        })),
    ...(feedback && !notice ? { feedback } : {}),
  };
  return { ...row, hash: hashString(JSON.stringify(row)) };
}

function numberCodeBlocks(
  blocks: NativeMessageBlock[],
  copied: number | null
): NativeMessageBlock[] {
  let index = -1;
  return blocks.map((block) => {
    if (block.type !== 'code') return block;
    index += 1;
    return {
      ...block,
      index,
      ...(index === copied ? { copied: true as const } : {}),
    };
  });
}

const rowJson = new WeakMap<NativeMessageRow, string>();

/**
 * The rows as the native list reads them: a line of JSON each, so it can tell
 * which changed without decoding the rest. Rows kept from an earlier build
 * keep their line. JSON escapes line breaks, so a line is always one row.
 */
export function nativeRowsJson(rows: NativeMessageRow[]): string {
  return rows
    .map((row) => {
      let json = rowJson.get(row);
      if (json === undefined) {
        json = JSON.stringify(row);
        rowJson.set(row, json);
      }
      return json;
    })
    .join('\n');
}

/** The text of a row's `index`th code block, as its Copy copies it. */
export function nativeCodeBlockText(
  row: NativeMessageRow,
  index: number
): string | null {
  const block = row.blocks.filter((item) => item.type === 'code')[index];
  return block?.type === 'code'
    ? block.runs.map((run) => run.text).join('')
    : null;
}

// As PostModeration chooses what to show in place of a message.
function moderationNotice(
  post: db.Post,
  isAuthorBlocked: BuildMessageRowsOptions['isAuthorBlocked'],
  isRevealed: BuildMessageRowsOptions['isRevealed']
): NativeMessageRow['notice'] {
  if (post.isDeleted) {
    return { label: 'Message deleted' };
  }
  if (isRevealed?.(post.id)) {
    return undefined;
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
    threadUnread,
  }: {
    showAuthor: boolean;
    showReplies: boolean;
    currentUserId: string;
    threadUnread: 'notify' | 'quiet' | null;
  }
): Pick<NativeMessageRow, 'reactions' | 'summary' | 'delivery'> {
  const result: Pick<NativeMessageRow, 'reactions' | 'summary' | 'delivery'> =
    {};
  if (post.reactions?.length) {
    const details = computeReactionDetails(post.reactions, currentUserId);
    result.reactions = details.list.map((reaction) => ({
      // ReactionsDisplay presses with the stored value, which can be a
      // legacy shortcode, and draws it as its emoji.
      value: reaction.value,
      emoji: getNativeEmoji(reaction.value) || '❓',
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
      ...(threadUnread ? { unread: threadUnread } : {}),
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

/** A press on a block or inline run: what it opens, as "<kind><US><value>". */
function rowPress(kind: string, value: string) {
  return `${kind}\u001f${value}`;
}

/** The one key a reference is loaded and pressed by. */
export function nativeReferenceKey(reference: ContentReference) {
  switch (reference.referenceType) {
    case 'channel':
      return `post:${reference.channelId}:${reference.postId}:${reference.replyId ?? ''}`;
    case 'channelLink':
      return `channel:${reference.channelId}`;
    case 'group':
      return `group:${reference.groupId}`;
    case 'note':
      return `note:${reference.channelId}:${reference.noteId}`;
    case 'app':
      return `app:${reference.userId}:${reference.appId}`;
  }
}

/** How names in text are shown: contacts, and roles in group mentions. */
type Names = Pick<BuildMessageRowsOptions, 'resolveName' | 'resolveRole'>;

type BlockContext = Names & {
  lookupReference: NativeReferenceLookup;
  /** Inside a reference, where references are left out (ReferenceBlock). */
  nested?: boolean;
};

// A message's blocks: those its cards chose (StaticChatMessage's content),
// or, before they report, its content without cards.
function messageBlocks(
  post: db.Post,
  cards: NativeCardPost | null,
  context: BlockContext
): NativeMessageBlock[] {
  if (!cards) {
    return toNativeBlocks(post, context);
  }
  const blocks = cards.content.map(
    (block, index): NativeMessageBlock =>
      block.type === 'a2ui'
        ? {
            type: 'card',
            node: cards.cards.get(block)?.node ?? null,
            retry: cards.cards.get(block)?.retry ?? null,
          }
        : toNativeMessageBlock(post, block, index, context)
  );
  const onlyCards =
    cards.content.length > 0 &&
    cards.content.every((block) => block.type === 'a2ui');
  return onlyCards ? [...blocks, { type: 'space' }] : blocks;
}

function toNativeBlocks(
  post: db.Post,
  context: BlockContext
): NativeMessageBlock[] {
  let blocks: BlockData[];
  try {
    if (post.editStatus === 'failed') {
      // A failed edit shows the message as it was (StaticChatMessage).
      blocks = convertContent(post.lastEditContent, post.blob ?? undefined);
    } else {
      blocks = convertContent(post.content, post.blob ?? undefined);
      // A post with a browser card shows only its attachments
      // (selectA2UIPostContent).
      if (blocks.some((block) => block.type === 'browser-card')) {
        blocks = convertContent(undefined, post.blob ?? undefined);
      }
    }
  } catch (e) {
    console.error('Failed to convert post content:', e);
    return [];
  }
  // Cards show only once their post's context says they may (useNativeCards).
  return blocks
    .filter((block) => block.type !== 'a2ui')
    .map((block, index) => toNativeMessageBlock(post, block, index, context));
}

/**
 * A message's own block. Chats show the link a bot shares for its browser
 * session as that browser's card (ChatContentRenderer), and browser cards are
 * hosted: BrowserCard draws them.
 */
function toNativeMessageBlock(
  post: db.Post,
  block: BlockData,
  index: number,
  context: BlockContext
): NativeMessageBlock {
  const shown = browserSessionLinkCard(block, `browser-link-${index}`);
  if (shown.type === 'browser-card') {
    return {
      type: 'hosted',
      key: `${post.id}\u001f${index}`,
      block: shown,
    };
  }
  return toNativeBlock(shown, context);
}

function toNativeContentBlocks(
  blocks: BlockData[],
  context: BlockContext
): NativeMessageBlock[] {
  return blocks.map((block) => toNativeBlock(block, context));
}

function toNativeBlock(
  block: BlockData,
  context: BlockContext
): NativeMessageBlock {
  switch (block.type) {
    case 'reference':
      return context.nested
        ? { type: 'empty' }
        : {
            ...toNativeReference(block, context),
            ...(block.referenceType === 'app'
              ? {}
              : { press: rowPress('ref', nativeReferenceKey(block)) }),
          };
    case 'paragraph':
      return { type: 'text', runs: toRuns(block.content, {}, context) };
    case 'blockquote':
      return {
        type: 'blockquote',
        runs: toRuns(block.content, {}, context),
      };
    case 'header':
      return {
        type: 'header',
        level: Number(block.level.slice(1)),
        runs: toRuns(block.children, {}, context),
      };
    case 'list':
      return { type: 'list', list: toNativeList(block.list, context) };
    case 'rule':
      return { type: 'rule' };
    case 'link':
      return toNativeLink(block, context);
    case 'file':
      return toNativeFile(block.file, context);
    case 'voicememo': {
      const memo = block.voiceMemo;
      return {
        type: 'voicememo',
        src: memo.fileUri,
        seconds: memo.duration ?? null,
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
        ...(context.nested
          ? {}
          : { press: rowPress('video', block.video.src) }),
      };
    case 'image':
      return {
        type: 'image',
        src: block.src,
        width: block.width || 0,
        height: block.height || 0,
        ...(context.nested ? {} : { press: rowPress('image', block.src) }),
      };
    case 'bigEmoji':
      return { type: 'bigEmoji', text: block.emoji };
    case 'table':
      return {
        type: 'table',
        cells: [block.header, ...block.rows].map((row) =>
          row.cells.map((cell) => toRuns(cell.content, {}, context))
        ),
        align: block.align,
      };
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
  notes: { label: 'Note', icon: 'notebook' },
};

// getChannelTypeIcon, for a channel link's header.
const CHANNEL_TYPE_ICONS: Record<string, NativeReferenceIcon> = {
  dm: 'face',
  groupDm: 'face',
  chat: 'chat',
  notebook: 'bulletin',
  notes: 'notebook',
  gallery: 'gallery',
  buckets: 'folder',
};

// What Reference shows under its children while loading, on an error, or
// with no data.
const LOADING_SKELETON: NativeReferenceSkeleton = {
  message: 'Loading remote content...',
};
const ERROR_SKELETON: NativeReferenceSkeleton = {
  message: 'Content not available',
  error: true,
};
const MISSING_SKELETON: NativeReferenceSkeleton = {
  message: 'Content not available',
};

function referenceSkeleton({
  isLoading,
  isError,
  hasData,
}: {
  isLoading: boolean;
  isError: boolean;
  hasData: boolean;
}) {
  return isLoading
    ? LOADING_SKELETON
    : isError
      ? ERROR_SKELETON
      : !hasData
        ? MISSING_SKELETON
        : undefined;
}

function toNativeReference(
  reference: ReferenceBlockData,
  context: BlockContext
): NativeMessageBlock {
  if (reference.referenceType === 'app') {
    return {
      type: 'reference',
      header: null,
      skeleton: {
        message: 'App references are not yet supported',
        error: true,
      },
    };
  }
  const data = context.lookupReference(reference);
  const loading = data.status === 'loading';
  switch (reference.referenceType) {
    case 'channel': {
      const header =
        REFERENCE_HEADERS[getChannelType(reference.channelId)] ??
        REFERENCE_HEADERS.chat;
      const post = data.status === 'post' ? data.post : null;
      const title = data.status === 'post' && post && data.channelTitle?.trim();
      return withoutUndefined({
        type: 'reference',
        header: title ? { ...header, label: title } : header,
        content: post ? postContent(post, context) : undefined,
        skeleton: referenceSkeleton({
          isLoading: loading || (data.status === 'post' && data.isLoading),
          isError: data.status === 'post' && data.isError,
          hasData: !!post,
        }),
      });
    }
    case 'group': {
      const item = data.status === 'group' ? data.item : null;
      return withoutUndefined({
        type: 'reference',
        header: REFERENCE_HEADERS.group,
        content: item ? { kind: 'listItem', ...item } : undefined,
        skeleton: referenceSkeleton({
          isLoading: loading || (data.status === 'group' && data.isLoading),
          isError: data.status === 'group' && data.isError,
          hasData: !!item,
        }),
      });
    }
    case 'channelLink': {
      // ChannelLinkReference always has data; it shows its own skeleton,
      // with the channel's name, when the channel can't be found.
      const isLoading =
        loading || (data.status === 'channel' && data.isLoading);
      const item = data.status === 'channel' ? data.item : null;
      return withoutUndefined({
        type: 'reference',
        header: {
          label: 'Channel',
          icon:
            CHANNEL_TYPE_ICONS[getChannelType(reference.channelId)] ?? 'chat',
        },
        content: item ? { kind: 'listItem', ...item } : undefined,
        skeleton: isLoading
          ? LOADING_SKELETON
          : item || data.status !== 'channel'
            ? undefined
            : { message: data.title, error: true },
      });
    }
    case 'note': {
      const note = data.status === 'note' ? data.note : null;
      return withoutUndefined({
        type: 'reference',
        header: REFERENCE_HEADERS.notes,
        content: note
          ? {
              kind: 'notebook',
              title: note.title || null,
              authorId: note.author,
              author: context.resolveName(note.author),
              blocks: toNativeContentBlocks(note.snippet, {
                ...context,
                nested: true,
              }),
            }
          : undefined,
        skeleton: referenceSkeleton({
          isLoading: loading || (data.status === 'note' && data.isLoading),
          isError: data.status === 'note' && data.isError,
          hasData: !!note,
        }),
      });
    }
  }
}

// PostReference's content for each kind of post.
function postContent(
  post: db.Post,
  context: BlockContext
): NativeReferenceContent {
  const author = context.resolveName(post.authorId, post.author);
  if (post.type === 'block') {
    let blocks: BlockData[];
    try {
      blocks = convertContent(post.content, post.blob ?? undefined);
    } catch (e) {
      console.error('Failed to convert post content:', e);
      blocks = [];
    }
    const images = blocks.filter((block) => block.type === 'image');
    return {
      kind: 'gallery',
      blocks: toNativeContentBlocks(images.length ? images : blocks, {
        ...context,
        nested: true,
      }),
    };
  }
  if (post.type === 'note') {
    return {
      kind: 'notebook',
      title: post.title || null,
      authorId: post.authorId,
      author,
      text: post.textContent ?? '',
    };
  }
  return {
    kind: 'post',
    authorId: post.authorId,
    author,
    blocks: toNativeBlocks(post, { ...context, nested: true }),
  };
}

// Optional fields are left out rather than sent as undefined.
function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined)
  ) as T;
}

/** Every contact a row draws an avatar for, so the list can be sent them. */
export function nativeRowContactIds(rows: NativeMessageRow[]): Set<string> {
  const ids = new Set<string>();
  const visit = (blocks: NativeMessageBlock[]) => {
    for (const block of blocks) {
      if (block.type !== 'reference' || !block.content) continue;
      const content = block.content;
      if (content.kind === 'post') {
        ids.add(content.authorId);
        visit(content.blocks);
      } else if (content.kind === 'notebook') {
        ids.add(content.authorId);
      } else if (content.kind === 'gallery') {
        visit(content.blocks);
      } else if (content.icon.fallback.kind === 'faces') {
        content.icon.fallback.contactIds.forEach((id) => ids.add(id));
      }
    }
  };
  for (const row of rows) {
    if (row.hosted) continue;
    ids.add(row.authorId);
    row.summary?.replies?.contactIds.forEach((id) => ids.add(id));
    visit(row.blocks);
  }
  return ids;
}

function toNativeLink(
  block: Extract<BlockData, { type: 'link' }>,
  context: BlockContext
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
    ...(valid && !context.nested ? { press: rowPress('url', block.url) } : {}),
  };
}

function toNativeFile(
  file: Extract<BlockData, { type: 'file' }>['file'],
  context: BlockContext
): NativeMessageBlock {
  const uploading =
    file.fileUri == null ||
    file.fileUri.startsWith('file://') ||
    file.fileUri.startsWith('blob:');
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
    uploading,
    ...(file.fileUri && !uploading && !context.nested
      ? { press: rowPress('file', file.fileUri) }
      : {}),
  };
}

function toNativeList(list: ListData, names: Names): NativeList {
  return {
    runs: list.content.length ? toRuns(list.content, {}, names) : null,
    items: (list.children ?? []).map((child, index) => {
      const marker = listItemMarkerType(list.type ?? 'unordered', child);
      return {
        marker:
          marker === 'ordered'
            ? `${index + 1}.`
            : marker === 'unordered'
              ? '•︎'
              : null,
        list: toNativeList(child, names),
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
  names: Names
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
        push(names.resolveName(inline.contactId), {
          mention: inline.contactId,
        });
        break;
      case 'groupMention':
        // As InlineGroupMention: "all" for everyone, else the role's title.
        push(
          `@${
            inline.group === ALL_MENTION_ID || inline.group === 'all'
              ? 'all'
              : (names.resolveRole?.(inline.group) ?? inline.group)
          }`,
          { mention: inline.group, groupMention: true }
        );
        break;
      case 'style': {
        const key = inline.style === 'strikethrough' ? 'strike' : inline.style;
        runs.push(...toRuns(inline.children, { ...style, [key]: true }, names));
        break;
      }
      case 'task':
        push(inline.checked ? '☑ ' : '☐ ');
        runs.push(...toRuns(inline.children, style, names));
        break;
      case 'blockquote':
        // InlineBlockquote: " > " and the quote, in $tertiaryText.
        runs.push(
          { text: ' > ', ...style, quiet: true },
          ...toRuns(inline.children, { ...style, quiet: true }, names),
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

/** A contact's sigil as SigilAvatar draws it, `size` across, on `background`. */
export function nativeSigil(
  contactId: string,
  background: string,
  size: number
) {
  // Planets and larger only; longer ids have no sigil.
  return contactId.length <= 14
    ? makeSigil({
        point: contactId,
        detail: 'none',
        size,
        space: 'none',
        foreground: getContrastingColor(background),
        background,
      })
    : null;
}

/** A contact's background colour as SigilAvatar draws it. */
export function nativeAvatarBackground(
  contact: db.Contact | null | undefined,
  themeName: string
) {
  return adjustColorContrastForTheme(
    contact?.color || '#000000',
    themeName === 'dark' ? 'dark' : 'light'
  );
}

/** As ContactAvatar and SigilAvatar choose an author's image and colours. */
export function buildNativeAvatar(
  contactId: string,
  contact: db.Contact | null | undefined,
  { themeName, disableAvatars }: { themeName: string; disableAvatars: boolean }
): NativeAvatar {
  const background = nativeAvatarBackground(contact, themeName);
  const image = contact?.avatarImage;
  const sigil = (size: number) => nativeSigil(contactId, background, size);
  return {
    background,
    sigil: sigil(SIGIL_SIZE),
    smallSigil: sigil(SMALL_SIGIL_SIZE),
    image: image && !disableAvatars && !image.endsWith('.svg') ? image : null,
  };
}
