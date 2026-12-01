import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useMemo } from 'react';

import type { HoldMenuItem } from '../ui/components/HoldMenu';
import { useChatOptions } from '../ui/contexts/chatOptions';
import { useProjectPinActions } from './useProjectPinActions';

/** What holding a project's channel offers, in its panel or pinned to its chat. */
export function useProjectChannelMenu({
  channel,
  group,
  from,
}: {
  channel: db.Channel;
  group: db.Group | null | undefined;
  from: 'panel' | 'pin';
}): HoldMenuItem[] {
  const { onPressChatDetails } = useChatOptions();
  const pinActions = useProjectPinActions({ channel, group });
  const channelId = channel.id;
  const groupId = group?.id;

  return useMemo(() => {
    const markRead: HoldMenuItem = {
      key: 'read',
      title: 'Mark as read',
      icon: 'Checkmark',
      onPress: async () => {
        const marked = await store.markChannelRead({
          id: channelId,
          groupId,
          includeThreads: true,
        });
        if (marked) {
          trackEvent(AnalyticsEvent.ChatMarkedRead);
        }
      },
    };
    const info: HoldMenuItem = {
      key: 'info',
      title: 'Channel info',
      icon: 'Info',
      onPress: () => onPressChatDetails({ type: 'channel', id: channelId }),
    };
    const pins = pinActions
      // Order is the bar's, so the panel leaves it alone.
      .filter((action) => from === 'pin' || action.id !== 'moveToFront')
      .map(({ id, title, icon, action }) => ({
        key: id,
        title,
        icon,
        onPress: action,
      }));
    return from === 'pin' ? [...pins, info] : [...pins, markRead, info];
  }, [channelId, from, groupId, onPressChatDetails, pinActions]);
}
