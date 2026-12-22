import type { PostCollectionLayoutType } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import type * as logic from '@tloncorp/shared/logic';
import * as React from 'react';
import { StyleProp, ViewStyle } from 'react-native';

import type { ConversationContentInsets } from '../../conversationInsets';
import type { ScrollAnchor } from '../scrollerTypes';

/** A row of a conversation list: a message or a line of workspace activity. */
export type ConversationRow = PostWithNeighbors | ActivityListRow;

export interface PostWithNeighbors {
  kind: 'post';
  post: db.Post;
  /** The message before this one, past any activity rows between them. */
  previous: db.Post | null;
  next: db.Post | null;
  /** The row above is an activity row. */
  followsActivity: boolean;
  /** Nothing above is on this post's day. */
  opensDay: boolean;
  /** The unread divider goes above this row. */
  opensUnread: boolean;
}

/** One line of workspace activity, as a main chat shows other channels. */
export interface ActivityListRow {
  kind: 'activity';
  row: logic.WorkspaceActivityRow;
  channel: db.Channel;
  /** Changes whenever what the row shows does. */
  signature: string;
  opensDay: boolean;
  opensUnread: boolean;
}

/**
 * The host assigns a new id when it confirms an optimistic post, but keeps the
 * client's `sentAt`, so keying rows by it keeps a row mounted and measured
 * across confirmation.
 */
export function getPostListKey(row: ConversationRow) {
  return row.kind === 'activity'
    ? `activity:${row.row.key}`
    : `${row.post.authorId}:${row.post.sentAt}`;
}

/** The list index of a post's row, or -1. */
export function findPostRowIndex(
  rows: readonly ConversationRow[],
  postId: string
) {
  return rows.findIndex((row) => row.kind === 'post' && row.post.id === postId);
}

/** The newest message's row; activity rows after it are not messages. */
export function findNewestPostRow(rows: readonly ConversationRow[]) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.kind === 'post') {
      return row;
    }
  }
  return undefined;
}

const TEXT_LENGTH_STEPS = [60, 180, 400, 900];

/**
 * A row's item type for the list, grouping rows of about the same height.
 *
 * The list sizes a row it has not measured from the average of measured rows
 * of the same type. With one type for every message, a page of short replies
 * arriving under a few long messages was laid out at the long messages'
 * height, then shrank by thousands of points as it was measured, and the
 * corrections for that reached the scroll view late enough to drop the
 * message the reader was looking at. Grouping by what most changes a row's
 * height (media, references, text length) keeps that first guess close.
 */
export function getPostRowType(row: ConversationRow) {
  if (row.kind === 'activity') {
    return 'activity';
  }
  // A row keeps the type it was first given. One whose type changed (the post
  // above it arriving, or the post itself updating after it was first shown)
  // would be moved to another container and remounted on screen. Keyed like
  // the list's rows, so a post confirmed or edited in place keeps its type.
  //
  // Kept least recently used first, and trimmed from that end: the rows a
  // list is asking about are the ones it is showing, so they are never the
  // ones dropped.
  const key = getPostListKey(row);
  let type = rowTypes.get(key);
  if (type === undefined) {
    type = computePostRowType(row.post);
  } else {
    rowTypes.delete(key);
  }
  rowTypes.set(key, type);
  if (rowTypes.size > MAX_ROW_TYPES) {
    const oldest = rowTypes.keys().next().value;
    if (oldest !== undefined) {
      rowTypes.delete(oldest);
    }
  }
  return type;
}

const MAX_ROW_TYPES = 5000;
const rowTypes = new Map<string, string>();

function computePostRowType(post: db.Post) {
  if (post.isDeleted) {
    return `${post.type}:deleted`;
  }
  const length = post.textContent?.length ?? 0;
  const lengthStep = TEXT_LENGTH_STEPS.findIndex((step) => length <= step);
  return [
    post.type,
    lengthStep === -1 ? TEXT_LENGTH_STEPS.length : lengthStep,
    post.hasImage ? 'image' : '',
    post.hasAppReference || post.hasChannelReference || post.hasGroupReference
      ? 'ref'
      : '',
    post.hasLink ? 'link' : '',
    post.blob ? 'blob' : '',
    (post.replyCount ?? 0) > 0 ? 'replies' : '',
  ].join(':');
}

export interface PostListMethods {
  scrollToStart: (opts: { animated?: boolean }) => void;
  scrollToEnd: (opts: { animated?: boolean }) => void;
  /**
   * Shows the newest messages when they are not loaded yet, before the
   * channel loads them; lists without it scroll to their end instead.
   */
  jumpToNewest?: () => void;
  scrollToPost: (opts: {
    postId: string;
    animated?: boolean;
    viewPosition?: number;
  }) => void;
}

export type PostListComponentProps = {
  anchor: ScrollAnchor | null | undefined;
  channel: db.Channel;
  collectionLayoutType: PostCollectionLayoutType;
  columnWrapperStyle?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  contentInsets?: ConversationContentInsets;
  hasNewerPosts?: boolean;
  isLoading?: boolean;
  /** Pins short content and new items to the visual end of the list. */
  anchorToEnd?: boolean;
  // This should take precedence over the `collectionLayoutType`'s intrinsic column count
  numColumns: number;
  onEndReached?: () => void;
  onEndReachedThreshold?: number;
  onInitialScrollPending?: () => void;
  onInitialScrollCompleted?: () => void;
  /**
   * Called once each time the list is scrolled to the visual bottom. This is
   * different from `onEndReached`, which prevents itself from firing until the scroll's
   * content height has changed.
   */
  onScrolledToBottom?: () => void;
  /**
   * Ratio of viewport height to distance from bottom for triggering
   * `onScrolledToBottomThreshold` and `onScrolledAwayFromBottomThreshold`.
   * On native, viewport height is the screen height; on web, it is the scroll viewport.
   * @default 0
   */
  onScrolledToBottomThreshold?: number;
  onScrolledAwayFromBottom?: () => void;
  onStartReached?: () => void;
  onStartReachedThreshold?: number;
  rows: ConversationRow[];
  renderEmptyComponent?: () => React.ReactElement;
  renderItem: (opts: {
    item: ConversationRow;
    index: number;
  }) => React.ReactElement | null;
  scrollEnabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /**
   * Content to display at the visual top of the list (above all items).
   * Used to render gallery/notebook headers inside the PostList, avoiding
   * nested FlatLists which break on Android.
   */
  listHeaderComponent?: React.ReactElement;
  /**
   * Content to display at the visual bottom of the list (below all items).
   */
  listBottomComponent?: React.ReactElement;
};

export type PostListComponent = ReturnType<
  typeof React.forwardRef<PostListMethods, PostListComponentProps>
>;

/**
 * How a data change reshapes the window of loaded posts. Posts are in visual
 * order, oldest first.
 *
 * - `changesTop`: the oldest post is different, because older posts arrived
 *   above or posts were dropped from the top (a cached page replaced by a
 *   fresh one).
 * - `changesEnd`: the newest post is different.
 */
export function describeWindowChange(
  before: readonly ConversationRow[],
  after: readonly ConversationRow[]
) {
  if (before.length === 0 || after.length === 0) {
    return { changesTop: false, changesEnd: false };
  }
  // Compared by row key, so the host confirming an optimistic post (a new id
  // for the same row) is not a change of window: in a one-row conversation it
  // would read as both ends changing.
  return {
    changesTop: getPostListKey(after[0]) !== getPostListKey(before[0]),
    changesEnd:
      getPostListKey(after[after.length - 1]) !==
      getPostListKey(before[before.length - 1]),
  };
}

export function usesConversationPostList({
  collectionLayoutType,
  listHeaderComponent,
}: Pick<
  PostListComponentProps,
  'collectionLayoutType' | 'listHeaderComponent'
>) {
  // A gallery or notebook post's page starts at its post, not at its end.
  return (
    collectionLayoutType === 'compact-list-bottom-to-top' &&
    !listHeaderComponent
  );
}

export function usePostListBottomCallbacks(
  isAtBottom: boolean,
  {
    onScrolledToBottom,
    onScrolledAwayFromBottom,
  }: Pick<
    PostListComponentProps,
    'onScrolledToBottom' | 'onScrolledAwayFromBottom'
  >
) {
  React.useEffect(() => {
    if (isAtBottom) {
      onScrolledToBottom?.();
    } else {
      onScrolledAwayFromBottom?.();
    }
  }, [isAtBottom, onScrolledAwayFromBottom, onScrolledToBottom]);
}
