import { JSONValue } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { type ReactElement, createContext, useContext } from 'react';

import type { ConversationContentInsets } from '../components/conversationInsets';
import type { MinimalRenderItemType, RenderItemType } from './componentsKits';

export interface PostCollectionContextValue {
  contentInsets?: ConversationContentInsets;
  contentMaxWidth?: number;
  channel: db.Channel;
  collectionConfiguration?: Record<string, JSONValue>;
  editingPost?: db.Post;
  goToMediaViewer: (post: db.Post, imageUri?: string) => void;
  goToPost: (post: db.Post) => void;
  inspectContextLensPost?: (post: db.Post) => void;
  openContextLensForPost?: (post: db.Post) => void;
  contextLensSelectedPostId?: string | null;
  goToBotRun?: (params: { botShip: string; lensId: string }) => void;
  hasNewerPosts?: boolean;
  hasOlderPosts?: boolean;
  initialChannelUnread?: db.ChannelUnread | null;
  /** Called once the list's first screen of posts is on display. */
  onFirstScreenShown?: () => void;
  isLoadingPosts: boolean;
  loadPostsError?: Error | null;
  onPressDelete: (post: db.Post) => void;
  onPressRetryLoad: () => void;
  onPressRetrySend: (post: db.Post) => Promise<void>;
  onLoadNewerPosts?: () => void;
  onLoadOlderPosts?: () => void;
  posts?: db.Post[];
  pendingThinkingLabel?: string;
  suppressEmptyState?: boolean;
  /** Shown in place of the usual notice when the channel has no posts. */
  emptyState?: ReactElement;
  scrollToBottom?: () => void;
  selectedPostId?: string | null;
  setEditingPost?: (post: db.Post | undefined) => void;

  /**
   * Perfectly fine to use - you'll just need to pass more props than `PostView`.
   */
  LegacyPostView: RenderItemType;

  PostView: MinimalRenderItemType;
}

export const PostCollectionContext =
  createContext<PostCollectionContextValue | null>(null);

export function usePostCollectionContext() {
  const ctx = useContext(PostCollectionContext);
  if (ctx == null) {
    throw new Error('Missing PostCollectionContext');
  }
  return ctx;
}
