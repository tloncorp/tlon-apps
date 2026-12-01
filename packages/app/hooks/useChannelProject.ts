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
  onPressAddChannel,
}: {
  channel: db.Channel | null | undefined;
  group: db.Group | null | undefined;
  /** Absent where there is no side panel. */
  onPressPanel?: () => void;
  onPressPin: (channel: db.Channel) => void;
  onPressAddChannel?: () => void;
}): ChannelProject | undefined {
  const mainChatId = useProjectMainChat(group)?.id;
  const channelId = channel?.id;

  return useMemo(() => {
    if (!mainChatId || !channelId || channel?.groupId !== group?.id) {
      return undefined;
    }
    const isMainChat = channelId === mainChatId;
    const pinnedChannels = logic.getProjectPinnedChannels(group);
    // Pins carry their own dots, but only those in the main chat's bar.
    const visiblePins = isMainChat
      ? logic.getVisibleProjectPins(pinnedChannels, !!onPressPanel)
      : [];
    return {
      group,
      isMainChat,
      pinnedChannels,
      panel: onPressPanel
        ? {
            onPress: onPressPanel,
            hasUnreads: logic.projectHasUnreads(group, [
              channelId,
              ...visiblePins.map((pin) => pin.id),
            ]),
          }
        : undefined,
      onPressPin,
      onPressAddChannel,
    };
  }, [
    channel?.groupId,
    channelId,
    group,
    mainChatId,
    onPressAddChannel,
    onPressPanel,
    onPressPin,
  ]);
}
