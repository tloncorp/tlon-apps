import type { ChannelAction } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import type { ReactElement } from 'react';

import type { A2UIActionCompletion } from '../../../contexts/componentsKits';
import type { ConversationContentInsets } from '../../conversationInsets';
import type { ScrollAnchor } from '../scrollerTypes';

export type NativePostListProps = {
  /** The channel's visible posts, oldest first; the list holds one back. */
  posts: db.Post[];
  anchor: ScrollAnchor | null | undefined;
  hasOlderPosts?: boolean;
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
  /**
   * Drawn before a post (activity lines): `element` between its divider and
   * the post, `aboveDivider` over the divider.
   */
  itemsBeforePost?: Map<
    string,
    {
      key: string;
      element: ReactElement | null;
      aboveDivider: ReactElement | null;
    }
  >;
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
  onViewReactions?: (post: db.Post) => void;
  onShowEmojiPicker?: (post: db.Post) => void;
};
