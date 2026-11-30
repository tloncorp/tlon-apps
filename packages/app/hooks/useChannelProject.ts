import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { useMemo } from 'react';

import type { ChannelProject } from '../ui/components/Channel/ProjectPinsBar';
import { useProjectMainChat } from './useProjectWorkspace';

/** A channel's project, or undefined when it isn't in one. */
export function useChannelProject({
  channel,
  group,
  onPressPanel,
  onPressPin,
}: {
  channel: db.Channel | null | undefined;
  group: db.Group | null | undefined;
  /** Absent where there is no side panel. */
  onPressPanel?: () => void;
  onPressPin: (channel: db.Channel) => void;
}): ChannelProject | undefined {
  const mainChatId = useProjectMainChat(group)?.id;
  const channelId = channel?.id;

  return useMemo(() => {
    if (!mainChatId || !channelId || channel?.groupId !== group?.id) {
      return undefined;
    }
    const isMainChat = channelId === mainChatId;
    const pinnedChannels = logic.getProjectPinnedChannels(group);
    // Pins carry their own dots, but only the main chat shows them.
    const seen = new Set([
      channelId,
      ...(isMainChat ? pinnedChannels.map((pinned) => pinned.id) : []),
    ]);
    return {
      isMainChat,
      pinnedChannels,
      panel: onPressPanel
        ? {
            onPress: onPressPanel,
            hasUnreads:
              group?.channels?.some(
                (other) => !seen.has(other.id) && (other.unread?.count ?? 0) > 0
              ) ?? false,
          }
        : undefined,
      onPressPin,
    };
  }, [
    channel?.groupId,
    channelId,
    group,
    mainChatId,
    onPressPanel,
    onPressPin,
  ]);
}
