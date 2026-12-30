import type { PostBlobDataEntryA2UISelection } from '@tloncorp/api';
import { Post } from '@tloncorp/shared/db';
import { type A2UI, BlockData, convertContent } from '@tloncorp/shared/logic';
import { useContext, useMemo } from 'react';
import { createStyledContext } from 'tamagui';

export function usePostContent(post: Post): BlockData[] {
  const { content, blob, channelId } = post;
  return useMemo(() => {
    try {
      return convertContent(content, blob, channelId);
    } catch (e) {
      console.error('Failed to convert post content:', e);
      return [];
    }
  }, [content, blob, channelId]);
}

export function usePostLastEditContent(post: Post): BlockData[] {
  const { lastEditContent, blob, editStatus } = post;
  return useMemo(() => {
    if (editStatus !== 'failed' && editStatus !== 'pending') return [];
    try {
      return convertContent(lastEditContent, blob);
    } catch (e) {
      console.error('Failed to convert post content:', e);
      return [];
    }
  }, [lastEditContent, blob, editStatus]);
}

export interface ContentContextProps {
  groupId?: string | null;
  canUseBrowserCards?: boolean;
  browserCardBot?: string;
  isNotice?: boolean;
  onPressImage?: (src: string) => void;
  getImageViewerId?: (src: string) => string | undefined;
  onLongPress?: () => void;
  onA2UIAction?: (
    action: A2UI.Action,
    selection?: PostBlobDataEntryA2UISelection
  ) => void | Promise<void>;
  isA2UIActionAvailable?: (action: A2UI.Action) => boolean;
  isA2UIActionConsumed?: (action: A2UI.Button['action']) => boolean;
  canSendA2UIResponse?: boolean;
  /** Consumable controls stay locked until durable selections finish loading. */
  areA2UISelectionsPending?: boolean;
  /** Post containing the rendered A2UI surface. */
  a2uiSourcePostId?: string;
  /** Whether this post is trusted to display authenticated provider state. */
  canUseAgentProviderControls?: boolean;
  getConfiguredAgentProviderIds?: (
    action: A2UI.ConfigureAgentProvidersAction
  ) => string[] | undefined;
  provisionedAgentTopics?: string[];
  consumedA2UIMessageText?: string;
  /**
   * Durable selection the viewer already submitted for a control, recovered
   * from their own posts in this channel. Presence marks the control
   * consumed; without this, an answered control forgets on remount.
   */
  getConsumedA2UISelection?: (
    surfaceId: string,
    componentId: string
  ) => PostBlobDataEntryA2UISelection | undefined;
  searchQuery?: string;
}

export const ContentContext = createStyledContext<ContentContextProps>();

export const useContentContext = () => useContext(ContentContext);
