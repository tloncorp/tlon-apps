import type * as db from '@tloncorp/shared/db';
import { Icon, type IconType, Pressable, Text, pluralize } from '@tloncorp/ui';
import { type ReactNode, useCallback, useEffect } from 'react';
import {
  Pressable as RNPressable,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollView, View, XStack, YStack, useTheme } from 'tamagui';

import { useChatOptions } from '../contexts/chatOptions';
import {
  getChannelTypeIcon,
  getGroupMemberCount,
  useChannelTitle,
  useGroupTitle,
} from '../utils';
import { Badge } from './Badge';
import { GroupAvatar } from './GroupAvatar';
import { ListItem } from './ListItem';

const PANEL_MAX_WIDTH = 336;
const PANEL_WIDTH_RATIO = 0.84;
const PANEL_RADIUS = 32;
const TRANSITION_MS = 240;

/**
 * Slides its content in from the right over a dimmed screen. `children` gets a
 * `close` that slides it out before running what the press was for, so the
 * next screen doesn't arrive over a panel that is still open.
 */
export function ProjectPanelFrame({
  onClosed,
  children,
}: {
  onClosed: () => void;
  children: (close: (then?: () => void) => void) => ReactNode;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(PANEL_MAX_WIDTH, windowWidth * PANEL_WIDTH_RATIO);
  const reduceMotion = useReducedMotion();
  const duration = reduceMotion ? 0 : TRANSITION_MS;
  const theme = useTheme();
  const background = theme.background?.val;
  const scrimColor = theme.overlayBackground?.val;
  // 0 is closed and 1 is open.
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(1, {
      duration,
      easing: Easing.out(Easing.cubic),
    });
  }, [duration, progress]);

  const close = useCallback(
    (then?: () => void) => {
      const finish = then ?? onClosed;
      progress.value = withTiming(
        0,
        { duration, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(finish)();
        }
      );
    },
    [duration, onClosed, progress]
  );

  const pan = Gesture.Pan()
    .activeOffsetX(16)
    .failOffsetY([-12, 12])
    .onUpdate(({ translationX }) => {
      progress.value = Math.min(1, Math.max(0, 1 - translationX / width));
    })
    .onEnd(({ translationX, velocityX }) => {
      if (translationX > width / 3 || velocityX > 600) {
        runOnJS(close)();
      } else {
        progress.value = withTiming(1, { duration });
      }
    });

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - progress.value) * width }],
  }));

  return (
    <View flex={1} testID="ProjectPanel">
      <Animated.View style={[StyleSheet.absoluteFill, scrimStyle]}>
        <RNPressable
          style={[
            StyleSheet.absoluteFill,
            styles.scrim,
            { backgroundColor: scrimColor },
          ]}
          onPress={() => close()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID="ProjectPanelScrim"
        />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            styles.panel,
            { width, backgroundColor: background },
            panelStyle,
          ]}
        >
          {children(close)}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export interface ProjectPanelProps {
  group: db.Group;
  chats: db.Channel[];
  library: db.Channel[];
  /** Channels the user can join but hasn't. */
  available: db.Channel[];
  mainChatId: string;
  currentChannelId: string;
  pinnedChannelIds: ReadonlySet<string>;
  canAddChannels: boolean;
  /** Whether the bot's instructions are set; absent when they can't be edited. */
  instructions?: 'On' | 'Off';
  showContextLens: boolean;
  onPressClose: () => void;
  onPressInfo: () => void;
  onPressChannel: (channel: db.Channel) => void;
  onPressJoin: (channel: db.Channel) => void;
  onPressAdd: () => void;
  onPressInstructions: () => void;
  onPressContextLens: () => void;
}

export function ProjectPanel({
  group,
  chats,
  library,
  available,
  mainChatId,
  currentChannelId,
  pinnedChannelIds,
  canAddChannels,
  instructions,
  showContextLens,
  onPressClose,
  onPressInfo,
  onPressChannel,
  onPressJoin,
  onPressAdd,
  onPressInstructions,
  onPressContextLens,
}: ProjectPanelProps) {
  const insets = useSafeAreaInsets();
  const title = useGroupTitle(group);
  const memberCount = getGroupMemberCount(group);
  const chatOptions = useChatOptions();
  const handleLongPressChannel = useCallback(
    (channel: db.Channel) => chatOptions.open(channel.id, 'channel'),
    [chatOptions]
  );

  const renderChannel = (channel: db.Channel) => (
    <PanelChannelRow
      key={channel.id}
      channel={channel}
      isMainChat={channel.id === mainChatId}
      selected={channel.id === currentChannelId}
      pinned={pinnedChannelIds.has(channel.id)}
      onPress={onPressChannel}
      onLongPress={handleLongPressChannel}
    />
  );

  return (
    <YStack flex={1} paddingTop={insets.top + 8}>
      <XStack paddingLeft="$xl" paddingRight="$l" alignItems="center" gap="$m">
        <Pressable
          flex={1}
          minWidth={0}
          flexDirection="row"
          alignItems="center"
          gap="$m"
          paddingVertical="$m"
          onPress={onPressInfo}
          accessibilityRole="button"
          testID="ProjectPanelInfo"
        >
          <GroupAvatar model={group} size="$3xl" />
          <YStack flex={1} minWidth={0} gap="$m">
            <Text size="$label/xl" color="$primaryText" numberOfLines={1}>
              {title}
            </Text>
            <Text size="$label/s" color="$tertiaryText" numberOfLines={1}>
              {memberCount} {pluralize(memberCount, 'member')} · Info and
              settings
            </Text>
          </YStack>
        </Pressable>
        <Pressable
          padding="$m"
          onPress={onPressClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID="ProjectPanelClose"
        >
          <Icon type="Close" customSize={[20, 20]} color="$secondaryText" />
        </Pressable>
      </XStack>
      <ScrollView
        flex={1}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      >
        <PanelSection
          title="Chats"
          onPressAdd={canAddChannels ? onPressAdd : undefined}
        />
        {chats.map(renderChannel)}
        {library.length > 0 || canAddChannels ? (
          <PanelSection
            title="Library"
            onPressAdd={canAddChannels ? onPressAdd : undefined}
          />
        ) : null}
        {library.map(renderChannel)}
        {available.length > 0 ? <PanelSection title="Available" /> : null}
        {available.map((channel) => (
          <PanelAvailableRow
            key={channel.id}
            channel={channel}
            onPress={onPressJoin}
          />
        ))}
      </ScrollView>
      {instructions || showContextLens ? (
        <YStack
          borderTopWidth={1}
          borderTopColor="$border"
          paddingTop="$m"
          paddingBottom={insets.bottom + 8}
        >
          {showContextLens ? (
            <PanelRow
              icon="RightSidebar"
              title="Context lens"
              onPress={onPressContextLens}
              testID="ProjectPanelContextLens"
            />
          ) : null}
          {instructions ? (
            <PanelRow
              icon="SmushStar"
              title="Tlonbot instructions"
              onPress={onPressInstructions}
              testID="ProjectPanelInstructions"
              end={
                <XStack alignItems="center" gap="$s">
                  <Text size="$label/m" color="$tertiaryText">
                    {instructions}
                  </Text>
                  <Icon
                    type="ChevronRight"
                    customSize={[16, 16]}
                    color="$tertiaryText"
                  />
                </XStack>
              }
            />
          ) : null}
        </YStack>
      ) : null}
    </YStack>
  );
}

function PanelSection({
  title,
  onPressAdd,
}: {
  title: string;
  onPressAdd?: () => void;
}) {
  return (
    <XStack
      paddingLeft="$xl"
      paddingRight="$l"
      paddingTop="$l"
      alignItems="center"
      justifyContent="space-between"
      minHeight={40}
    >
      <Text size="$label/m" color="$tertiaryText">
        {title}
      </Text>
      {onPressAdd ? (
        <Pressable
          padding="$s"
          hitSlop={8}
          onPress={onPressAdd}
          accessibilityRole="button"
          accessibilityLabel={`Add to ${title}`}
          testID={`ProjectPanelAdd-${title}`}
        >
          <Icon type="Add" customSize={[20, 20]} color="$secondaryText" />
        </Pressable>
      ) : null}
    </XStack>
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
  onPress: () => void;
  onLongPress?: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      marginHorizontal="$m"
      paddingHorizontal="$m"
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
        color="$primaryText"
        numberOfLines={1}
      >
        {title}
      </Text>
      {end}
    </Pressable>
  );
}

function PanelChannelRow({
  channel,
  isMainChat,
  selected,
  pinned,
  onPress,
  onLongPress,
}: {
  channel: db.Channel;
  isMainChat: boolean;
  selected: boolean;
  pinned: boolean;
  onPress: (channel: db.Channel) => void;
  onLongPress: (channel: db.Channel) => void;
}) {
  const channelTitle = useChannelTitle(channel) ?? '';
  const title = isMainChat ? 'Main chat' : channelTitle;
  const unreadCount = channel.unread?.count ?? 0;
  return (
    <PanelRow
      icon={
        channel.type === 'chat' && channel.readerRoles?.length
          ? 'Lock'
          : getChannelTypeIcon(channel.type)
      }
      title={title}
      selected={selected}
      onPress={() => onPress(channel)}
      onLongPress={() => onLongPress(channel)}
      testID={`ProjectPanelChannel-${title}`}
      end={
        <XStack alignItems="center" gap="$m">
          {pinned ? (
            <Icon type="Pin" customSize={[16, 16]} color="$tertiaryText" />
          ) : null}
          {unreadCount > 0 ? (
            <ListItem.Count
              count={unreadCount}
              notified={channel.unread?.notify ?? false}
            />
          ) : null}
        </XStack>
      }
    />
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
    <PanelRow
      icon={getChannelTypeIcon(channel.type)}
      title={title}
      onPress={() => onPress(channel)}
      testID={`ProjectPanelAvailable-${title}`}
      end={<Badge text="Join" />}
    />
  );
}

const styles = StyleSheet.create({
  scrim: {
    opacity: 0.4,
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    borderTopLeftRadius: PANEL_RADIUS,
    borderBottomLeftRadius: PANEL_RADIUS,
    overflow: 'hidden',
  },
});
