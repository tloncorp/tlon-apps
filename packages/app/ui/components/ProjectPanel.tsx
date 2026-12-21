import type * as db from '@tloncorp/shared/db';
import type * as logic from '@tloncorp/shared/logic';
import {
  Icon,
  type IconType,
  LoadingSpinner,
  Pressable,
  Text,
} from '@tloncorp/ui';
import { Fragment, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollView, View, YStack } from 'tamagui';

import { useProjectChannelMenu } from '../../hooks/useProjectChannelMenu';
import { getChannelTypeIcon, useChannelTitle, useGroupTitle } from '../utils';
import { Badge } from './Badge';
import { GroupAvatar } from './GroupAvatar';
import { HoldMenu } from './HoldMenu';
import { ListItem } from './ListItem';
import { ScreenHeader, ScreenHeaderPausedProvider } from './ScreenHeader';
import SystemNotices from './SystemNotices';

const PANEL_EDGE = 20;
const ROW_EDGE = 10;

export interface ProjectPanelProps {
  onPressBack: () => void;
  /**
   * Whether the panel has the screen's native header now. A panel over a chat
   * takes it only while it is open.
   */
  ownsHeader?: boolean;
  /** Clears a header that floats over the panel. */
  topInset?: number;
  /** Clears a tab bar that floats over the panel. */
  bottomInset?: number;
  group: db.Group;
  mainChat: db.Channel | null;
  sections: logic.ProjectNavSection[];
  /** Channels the user can join but hasn't. */
  available: db.Channel[];
  currentChannelId: string;
  canEditChannels: boolean;
  /** The conversation underneath, when it can be searched. */
  searchChannel?: db.Channel | null;
  onPressInfo: () => void;
  onPressChannel: (channel: db.Channel) => void;
  onPressJoin: (channel: db.Channel) => void;
  onPressAdd: () => void;
  onPressEditChannels: () => void;
  onPressJoinRequests: () => void;
  onPressSearch?: () => void;
  onPressActivity?: () => void;
}

export function ProjectPanel({
  onPressBack,
  ownsHeader = true,
  topInset = 0,
  bottomInset = 0,
  group,
  mainChat,
  sections,
  available,
  currentChannelId,
  canEditChannels,
  searchChannel,
  onPressInfo,
  onPressChannel,
  onPressJoin,
  onPressAdd,
  onPressEditChannels,
  onPressJoinRequests,
  onPressSearch,
  onPressActivity,
}: ProjectPanelProps) {
  const insets = useSafeAreaInsets();
  const title = useGroupTitle(group);

  const renderChannel = (channel: db.Channel) => (
    <PanelChannelRow
      key={channel.id}
      channel={channel}
      group={group}
      isMainChat={channel.id === mainChat?.id}
      selected={channel.id === currentChannelId}
      onPress={onPressChannel}
    />
  );

  return (
    <YStack flex={1} backgroundColor="$background" paddingTop={topInset}>
      {/* The same header as the workspace's chat, so the page reads as a
          step into it. */}
      <ScreenHeaderPausedProvider value={!ownsHeader}>
        <ScreenHeader
          title={title ?? undefined}
          titleIcon={<GroupAvatar model={group} size="$2xl" />}
          testID="ProjectPanelInfo"
          onTitlePress={onPressInfo}
          backAction={onPressBack}
          rightActions={[
            {
              id: 'edit-channels',
              icon: 'EditList',
              label: 'Edit channels',
              onPress: onPressEditChannels,
              testID: 'ProjectPanelEditChannels',
              visible: canEditChannels,
            },
          ]}
          placement="navigation"
        />
      </ScreenHeaderPausedProvider>
      {group.joinStatus === 'joining' ? (
        <YStack flex={1} justifyContent="center" alignItems="center">
          <LoadingSpinner />
        </YStack>
      ) : (
        <ScrollView
          flex={1}
          contentContainerStyle={{
            flexGrow: 1,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, bottomInset) + 8,
          }}
        >
          <SystemNotices.ConnectedJoinRequestNotice
            group={group}
            onViewRequests={onPressJoinRequests}
          />
          {searchChannel && onPressSearch ? (
            // Search lives here rather than in the header, which then has room
            // for the workspace's full name.
            <PanelSearchRow onPress={onPressSearch} />
          ) : null}
          {onPressActivity ? (
            <View marginHorizontal={ROW_EDGE}>
              <PanelRow
                icon="Notifications"
                title="Activity"
                onPress={onPressActivity}
                testID="ProjectPanelActivity"
              />
            </View>
          ) : null}
          {mainChat ? renderChannel(mainChat) : null}
          {sections.map((section) => (
            <Fragment key={section.id}>
              <PanelSection title={section.title} />
              {section.channels.map(renderChannel)}
            </Fragment>
          ))}
          {available.length > 0 ? <PanelSection title="Available" /> : null}
          {available.map((channel) => (
            <PanelAvailableRow
              key={channel.id}
              channel={channel}
              onPress={onPressJoin}
            />
          ))}
          {canEditChannels ? (
            // Channels read from the top; New channel stays at the bottom,
            // where a thumb reaches it.
            <View marginHorizontal={ROW_EDGE} marginTop="auto">
              <PanelRow
                icon="Add"
                title="New channel"
                onPress={onPressAdd}
                testID="ProjectPanelAddChannel"
              />
            </View>
          ) : null}
        </ScrollView>
      )}
    </YStack>
  );
}

function PanelSection({ title }: { title: string }) {
  if (!title) {
    return <View height="$m" />;
  }
  return (
    <Text
      size="$label/m"
      marginTop={0}
      marginBottom={0}
      paddingHorizontal={PANEL_EDGE}
      paddingTop={14}
      paddingBottom="$xs"
      lineHeight={18}
      color="$tertiaryText"
      numberOfLines={1}
    >
      {title}
    </Text>
  );
}

function PanelRow({
  icon,
  title,
  selected,
  end,
  onPress,
  onLongPress,
  testID,
}: {
  icon: IconType;
  title: string;
  selected?: boolean;
  end?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      paddingHorizontal={ROW_EDGE}
      height={44}
      borderRadius="$l"
      flexDirection="row"
      alignItems="center"
      gap="$l"
      backgroundColor={selected ? '$secondaryBackground' : undefined}
      pressStyle={{ backgroundColor: '$secondaryBackground' }}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      testID={testID}
    >
      <Icon type={icon} customSize={[20, 20]} color="$secondaryText" />
      <Text
        flex={1}
        minWidth={0}
        size="$label/l"
        lineHeight={21}
        color="$primaryText"
        numberOfLines={1}
      >
        {title}
      </Text>
      {end}
    </Pressable>
  );
}

function PanelSearchRow({ onPress }: { onPress: () => void }) {
  return (
    <View marginHorizontal={ROW_EDGE}>
      <PanelRow
        icon="Search"
        title="Search"
        onPress={onPress}
        testID="ProjectPanelSearch"
      />
    </View>
  );
}

function PanelChannelRow({
  channel,
  group,
  isMainChat,
  selected,
  onPress,
}: {
  channel: db.Channel;
  group: db.Group;
  isMainChat: boolean;
  selected: boolean;
  onPress: (channel: db.Channel) => void;
}) {
  const menuItems = useProjectChannelMenu({ channel, group, from: 'panel' });
  const channelTitle = useChannelTitle(channel) ?? '';
  const title = isMainChat ? 'Home' : channelTitle;
  const unreadCount = channel.unread?.count ?? 0;
  const row = {
    icon:
      channel.type === 'chat' && channel.readerRoles?.length
        ? ('Lock' as const)
        : getChannelTypeIcon(channel.type),
    title,
    end:
      unreadCount > 0 ? (
        <ListItem.Count
          count={unreadCount}
          notified={channel.unread?.notify ?? false}
        />
      ) : null,
  };
  return (
    <HoldMenu
      items={menuItems}
      align="end"
      gap={12}
      menuWidth={250}
      liftedRadius={12}
      style={styles.row}
      renderLifted={() => <PanelRow {...row} />}
    >
      {(openMenu) => (
        <PanelRow
          {...row}
          selected={selected}
          onPress={() => onPress(channel)}
          onLongPress={openMenu}
          testID={`ProjectPanelChannel-${title}`}
        />
      )}
    </HoldMenu>
  );
}

function PanelAvailableRow({
  channel,
  onPress,
}: {
  channel: db.Channel;
  onPress: (channel: db.Channel) => void;
}) {
  const title = useChannelTitle(channel) ?? '';
  return (
    <View marginHorizontal={ROW_EDGE}>
      <PanelRow
        icon={getChannelTypeIcon(channel.type)}
        title={title}
        onPress={() => onPress(channel)}
        testID={`ProjectPanelAvailable-${title}`}
        end={<Badge text="Join" />}
      />
    </View>
  );
}

// For HoldMenu's React Native view. Tamagui views take the margin as a prop:
// on web they pass `style` through as CSS, which has no marginHorizontal.
const styles = StyleSheet.create({
  row: {
    marginHorizontal: ROW_EDGE,
  },
});
