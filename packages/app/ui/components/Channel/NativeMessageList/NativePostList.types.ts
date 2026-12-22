import type { ChannelAction } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import type { ReactElement } from 'react';

import type { A2UIActionCompletion } from '../../../contexts/componentsKits';
import type { ConversationContentInsets } from '../../conversationInsets';
import type { ConversationRow } from '../PostList/shared';
import type { ScrollAnchor } from '../scrollerTypes';

export type NativePostListProps = {
  /** The conversation's rows, oldest first, as PostList takes them. */
  rows: ConversationRow[];
  anchor: ScrollAnchor | null | undefined;
  hasNewerPosts?: boolean;
  isLoading?: boolean;
  /** Whether the conversation follows its end (Scroller's anchorToEnd). */
  anchorToEnd?: boolean;
  firstUnreadId?: string | null;
  unreadCount?: number | null;
  showDividers?: boolean;
  showReplies?: boolean;
  contentInsets: ConversationContentInsets;
  /** The composer's opened keyboard offset (useConversationBottomInset). */
  keyboardOpenedOffset?: number;
  /** False holds the list still (while a post is edited). */
  scrollEnabled?: boolean;
  /** Posts shown highlighted (Scroller's selected rows). */
  highlightPostIds?: string[];
  postActionIds: ChannelAction.Id[];
  canWrite: boolean;
  a2uiActionCompletions?: ReadonlyMap<string, A2UIActionCompletion>;
  renderEmptyComponent?: () => ReactElement;
  /** Drawn after the last post (Scroller's listBottomComponent). */
  footer?: ReactElement;
  onPressPost?: (post: db.Post) => void;
  onStartReached?: () => void;
  onEndReached?: () => void;
  onInitialScrollPending?: () => void;
  onInitialScrollCompleted?: () => void;
  onScrolledToBottom?: () => void;
  onScrolledAwayFromBottom?: () => void;
  onPressImage?: (post: db.Post, imageUri?: string) => void;
  onPressReplies?: (post: db.Post) => void;
  onPressRetry?: (post: db.Post) => Promise<void>;
  onPressBotRun?: (post: db.Post) => void;
  onPressEdit?: (post: db.Post) => void;
  /** Opens the app's own message actions, where the list has no menu (Android). */
  onLongPressPost?: (post: db.Post) => void;
  onViewReactions?: (post: db.Post) => void;
  onShowEmojiPicker?: (post: db.Post) => void;
};
