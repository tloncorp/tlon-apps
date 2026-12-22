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
