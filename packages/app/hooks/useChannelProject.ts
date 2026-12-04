import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { useMemo, useRef } from 'react';

import type { ChannelProject } from '../ui/components/Channel/ProjectPinsBar';
import { useProjectMainChat } from './useProjectWorkspace';

/** A channel's workspace, or undefined when it isn't in one. */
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
  // Picked once the group is known, so the bar holds still while it is read.
  const autoPins = useRef<{ channelId: string; ids: string[] } | null>(null);
  if (
    channelId &&
    group?.channels?.length &&
    autoPins.current?.channelId !== channelId
  ) {
    autoPins.current = {
      channelId,
      ids: logic.getProjectAutoPins(group, Date.now()),
    };
  }
  const autoPinIds = autoPins.current?.ids;

  return useMemo(() => {
    if (!group || !channelId || channel?.groupId !== group.id) {
      return undefined;
    }
    const isMainChat = channelId === mainChatId;
    const barChannels = isMainChat
      ? logic.getProjectBarChannels(group, autoPinIds ?? [])
      : [];
    // Pins carry their own dots.
    const visiblePins = logic.getVisibleProjectPins(
      barChannels,
      !!onPressPanel
    );
    return {
      group,
      isMainChat,
      barChannels,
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
    autoPinIds,
    channel?.groupId,
    channelId,
    group,
    mainChatId,
    onPressAddChannel,
    onPressPanel,
    onPressPin,
  ]);
}
