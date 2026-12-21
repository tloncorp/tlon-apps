import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useMemo } from 'react';

import type { HoldMenuItem } from '../ui/components/HoldMenu';
import { useChatOptions } from '../ui/contexts/chatOptions';
import { channelSupportsNotifications } from '../ui/utils/channelUtils';
import { useProjectPinActions } from './useProjectPinActions';
import { useTabBarPinToggle } from './useTabBarPins';

/** What holding a project's channel offers, in its panel or pinned to its chat. */
export function useProjectChannelMenu({
  channel,
  group,
  from,
  barChannelIds,
}: {
  channel: db.Channel;
  group: db.Group | null | undefined;
  from: 'panel' | 'pin';
  /** The main chat's bar, for a channel held there. */
  barChannelIds?: readonly string[];
}): HoldMenuItem[] {
  const { onPressChatDetails } = useChatOptions();
  const pinActions = useProjectPinActions({ channel, group, barChannelIds });
  // The side nav is where a phone lists a workspace's channels, so it is
  // where one is put on the tab bar.
  const tabBarToggle = useTabBarPinToggle(
    from === 'panel' ? channel.id : undefined,
    { title: channel.title || 'this channel' }
  );
  const channelId = channel.id;
  // A bucket has no unreads to clear.
  const canMarkRead = channelSupportsNotifications(channel);
  const hasUnreads = (channel.unread?.count ?? 0) > 0;
  const groupId = group?.id;

  return useMemo(() => {
    const markRead: HoldMenuItem = {
      key: 'read',
      title: 'Mark as read',
      icon: 'Checkmark',
      systemImage: 'checkmark.circle',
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
      systemImage: 'info.circle',
      onPress: () => onPressChatDetails({ type: 'channel', id: channelId }),
    };
    const pins = pinActions
      // Order is the bar's, so the panel leaves it alone.
      .filter((action) => from === 'pin' || action.id !== 'moveToFront')
      .map(({ id, title, icon, systemImage, action }) => ({
        key: id,
        title,
        icon,
        systemImage,
        onPress: action,
      }));
    const tabBar: HoldMenuItem[] = tabBarToggle
      ? [
          {
            key: 'tabBar',
            title: tabBarToggle.title,
            icon: 'Home',
            systemImage: 'menubar.dock.rectangle',
            onPress: tabBarToggle.action,
          },
        ]
      : [];
    return from === 'pin'
      ? [...pins, ...(canMarkRead && hasUnreads ? [markRead] : []), info]
      : [...pins, ...tabBar, ...(canMarkRead ? [markRead] : []), info];
  }, [
    canMarkRead,
    channelId,
    from,
    groupId,
    hasUnreads,
    onPressChatDetails,
    pinActions,
    tabBarToggle,
  ]);
}
