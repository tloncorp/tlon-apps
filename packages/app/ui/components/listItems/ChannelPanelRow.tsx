import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { View, isWeb } from 'tamagui';

import { useNavigation } from '../../contexts/navigation';
import { getChannelRowIcon, useChannelTitle } from '../../utils';
import { Badge } from '../Badge';
import { ChatOptionsSheet, useChatRowMenu } from '../ChatOptionsSheet';
import { ListItem } from '../ListItem';
import { PANEL_ROW_EDGE, PanelRow } from '../PanelRow';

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
  const title = isMainChat ? 'Home' : channelTitle;
  const {
    open,
    contextMenu,
    containerRef,
    showMenu,
    onEscapeKeyDown,
    handleHoverIn,
    handleHoverOut,
    handleOpenChange,
  } = useChatRowMenu(channel.id, 'channel', false);
  const unreadCount = channel.unread?.count ?? 0;
  const muted = logic.isMuted(channel.volumeSettings?.level, 'channel');

  return (
    <View
      ref={containerRef}
      onMouseEnter={handleHoverIn}
      onMouseLeave={handleHoverOut}
    >
      <PanelRow
        icon={getChannelRowIcon(channel)}
        title={title}
        selected={selected}
        onPress={open ? undefined : () => onPress(channel)}
        onLongPress={isWeb ? undefined : () => onLongPress(channel)}
        testID={`ChannelListItem-${channel.title}`}
        end={
          showMenu ? (
            // Holds the title clear of the menu's button.
            <View width="$2xl" />
          ) : unreadCount > 0 || muted ? (
            <ListItem.Count
              count={unreadCount}
              notified={channel.unread?.notify ?? false}
              muted={muted}
            />
          ) : null
        }
      />
      {showMenu && (
        <View
          position="absolute"
          right={PANEL_ROW_EDGE}
          top={0}
          bottom={0}
          justifyContent="center"
        >
          <ChatOptionsSheet
            onEscapeKeyDown={onEscapeKeyDown}
            triggerLabel={`Actions for ${title}`}
            open={open}
            contextMenu={contextMenu}
            onOpenChange={handleOpenChange}
            chat={{ type: 'channel', id: channel.id }}
          />
        </View>
      )}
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
