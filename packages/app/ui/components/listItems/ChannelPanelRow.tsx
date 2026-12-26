import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { View, isWeb } from 'tamagui';

import { useNavigation } from '../../contexts/navigation';
import { getChannelRowIcon, useChannelTitle } from '../../utils';
import { Badge } from '../Badge';
import { ChatOptionsSheet } from '../ChatOptionsSheet';
import { ListItem } from '../ListItem';
import { PanelRow } from '../PanelRow';
import { useRowOptionsMenu } from './useRowOptionsMenu';

/**
 * A channel in the workspace panel beside the chat, on wide web: the mobile
 * panel's one-line row, with the sidebar rows' full options menu.
 */
export function ChannelPanelRow({
  channel,
  isMainChat,
  onPress,
  onLongPress,
}: {
  channel: db.Channel;
  isMainChat: boolean;
  onPress: (channel: db.Channel) => void;
  onLongPress: (channel: db.Channel) => void;
}) {
  const selected = useNavigation().focusedChannelId === channel.id;
  const channelTitle = useChannelTitle(channel) ?? '';
  const { containerRef, open, onOpenChange, showTrigger, hoverHandlers } =
    useRowOptionsMenu({ type: 'channel', id: channel.id, disabled: false });
  const unreadCount = channel.unread?.count ?? 0;
  const muted = logic.isMuted(channel.volumeSettings?.level, 'channel');

  return (
    <View ref={containerRef} {...hoverHandlers}>
      <PanelRow
        icon={getChannelRowIcon(channel)}
        title={isMainChat ? 'Home' : channelTitle}
        selected={selected}
        onPress={open ? undefined : () => onPress(channel)}
        onLongPress={isWeb ? undefined : () => onLongPress(channel)}
        testID={`ChannelListItem-${channel.title}`}
        end={
          showTrigger ? (
            <ChatOptionsSheet
              open={open}
              onOpenChange={onOpenChange}
              chat={{ type: 'channel', id: channel.id }}
            />
          ) : unreadCount > 0 || muted ? (
            <ListItem.Count
              count={unreadCount}
              notified={channel.unread?.notify ?? false}
              muted={muted}
            />
          ) : null
        }
      />
    </View>
  );
}

/** A channel the user can join, but hasn't. */
export function AvailableChannelRow({
  channel,
  onPress,
}: {
  channel: db.Channel;
  onPress: (channel: db.Channel) => void;
}) {
  return (
    <PanelRow
      icon={getChannelRowIcon(channel)}
      title={useChannelTitle(channel) ?? ''}
      onPress={() => onPress(channel)}
      testID={`ChannelListItem-${channel.title}`}
      end={<Badge text="Join" />}
    />
  );
}
