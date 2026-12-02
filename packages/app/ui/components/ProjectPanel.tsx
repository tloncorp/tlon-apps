import type * as db from '@tloncorp/shared/db';
import { Icon, type IconType, Pressable, Text } from '@tloncorp/ui';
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

import { useIsDarkMode } from '../../hooks/useDarkMode';
import { useProjectChannelMenu } from '../../hooks/useProjectChannelMenu';
import {
  getChannelTypeIcon,
  getGroupMemberCount,
  useChannelTitle,
  useGroupTitle,
} from '../utils';
import { ContactAvatar } from './Avatar';
import { Badge } from './Badge';
import { useContactName } from './ContactNameV2';
import { GroupAvatar } from './GroupAvatar';
import { HoldMenu } from './HoldMenu';
import { ListItem } from './ListItem';

const PANEL_MAX_WIDTH = 336;
const PANEL_WIDTH_RATIO = 0.84;
const PANEL_RADIUS = 32;
const PANEL_EDGE = 20;
const ROW_EDGE = 10;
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
  const isDark = useIsDarkMode();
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
            isDark ? styles.scrimDark : styles.scrim,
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
          <View style={styles.panelContent}>{children(close)}</View>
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
  mainChatId: string | undefined;
  currentChannelId: string;
  pinnedChannelIds: ReadonlySet<string>;
  canAddChannels: boolean;
  /** The bot in the workspace, if it can be told apart. */
  botId?: string;
  canEditInstructions: boolean;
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
  botId,
  canEditInstructions,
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

  const renderChannel = (channel: db.Channel) => (
    <PanelChannelRow
      key={channel.id}
      channel={channel}
      group={group}
      isMainChat={channel.id === mainChatId}
      selected={channel.id === currentChannelId}
      pinned={pinnedChannelIds.has(channel.id)}
      onPress={onPressChannel}
    />
  );

  return (
    <YStack flex={1} paddingTop={Math.max(insets.top - 4, 16)}>
      <XStack
        paddingHorizontal={PANEL_EDGE}
        paddingBottom={6}
        alignItems="center"
        gap={10}
      >
        <Pressable
          flex={1}
          minWidth={0}
          flexDirection="row"
          alignItems="center"
          gap={10}
          onPress={onPressInfo}
          accessibilityRole="button"
          testID="ProjectPanelInfo"
        >
          <GroupAvatar
            model={group}
            // Not a named small size, which draws faces loose at 24.
            size="custom"
            width={32}
            height={32}
            borderRadius="$xs"
            membersLayout="compact"
          />
          <YStack flex={1} minWidth={0}>
            <Text
              size="$label/xl"
              marginTop={0}
              marginBottom={0}
              lineHeight={22}
              color="$primaryText"
              numberOfLines={1}
            >
              {title}
            </Text>
            <Text
              size="$label/s"
              marginTop={0}
              marginBottom={0}
              fontSize={13}
              color="$tertiaryText"
              numberOfLines={1}
            >
              {memberCount === 1 ? '1 person' : `${memberCount} people`} · Info
              and settings
            </Text>
          </YStack>
        </Pressable>
        <Pressable
          hitSlop={12}
          onPress={onPressClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID="ProjectPanelClose"
        >
          <Icon type="Close" customSize={[20, 20]} color="$primaryText" />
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
      {canEditInstructions || showContextLens ? (
        <BotRow
          botId={botId}
          subtitle={
            canEditInstructions ? `Instructions for ${title}` : 'Context lens'
          }
          onPress={
            canEditInstructions ? onPressInstructions : onPressContextLens
          }
          onPressContextLens={
            canEditInstructions && showContextLens
              ? onPressContextLens
              : undefined
          }
        />
      ) : null}
    </YStack>
  );
}

function BotRow({
  botId,
  subtitle,
  onPress,
  onPressContextLens,
}: {
  botId?: string;
  subtitle: string;
  onPress: () => void;
  onPressContextLens?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <YStack
      borderTopWidth={1}
      borderTopColor="$border"
      paddingTop="$m"
      paddingBottom={Math.max(insets.bottom - 4, 8)}
    >
      <XStack alignItems="center" marginHorizontal={ROW_EDGE}>
        <Pressable
          flex={1}
          minWidth={0}
          height={52}
          paddingHorizontal={ROW_EDGE}
          flexDirection="row"
          alignItems="center"
          gap="$l"
          onPress={onPress}
          accessibilityRole="button"
          testID="ProjectPanelBot"
        >
          {botId ? (
            <ContactAvatar contactId={botId} size="$2xl" />
          ) : (
            <Icon type="SmushStar" customSize={[24, 24]} color="$primaryText" />
          )}
          <YStack flex={1} minWidth={0}>
            <Text
              size="$label/l"
              marginTop={0}
              marginBottom={0}
              lineHeight={21}
              color="$primaryText"
            >
              {botId ? <BotName botId={botId} /> : 'Tlonbot'}
            </Text>
            <Text
              size="$label/s"
              marginTop={0}
              marginBottom={0}
              fontSize={13}
              color="$tertiaryText"
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          </YStack>
          {onPressContextLens ? null : <RowChevron />}
        </Pressable>
        {onPressContextLens ? (
          <Pressable
            padding={ROW_EDGE}
            onPress={onPressContextLens}
            accessibilityRole="button"
            accessibilityLabel="Context lens"
            testID="ProjectPanelContextLens"
          >
            <Icon
              type="RightSidebar"
              customSize={[20, 20]}
              color="$secondaryText"
            />
          </Pressable>
        ) : null}
      </XStack>
    </YStack>
  );
}

function BotName({ botId }: { botId: string }) {
  const name = useContactName(botId);
  // Until its profile arrives a bot is a ship's name, which says less.
  return <>{name === botId ? 'Tlonbot' : name}</>;
}

function RowChevron() {
  return (
    <Icon type="ChevronRight" customSize={[16, 16]} color="$tertiaryText" />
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
      paddingHorizontal={PANEL_EDGE}
      paddingTop={14}
      paddingBottom="$xs"
      alignItems="center"
      justifyContent="space-between"
    >
      <Text
        size="$label/m"
        marginTop={0}
        marginBottom={0}
        lineHeight={18}
        color="$tertiaryText"
      >
        {title}
      </Text>
      {onPressAdd ? (
        <Pressable
          hitSlop={12}
          onPress={onPressAdd}
          accessibilityRole="button"
          accessibilityLabel={`Add to ${title}`}
          testID={`ProjectPanelAdd-${title}`}
        >
          <Icon type="Add" customSize={[18, 18]} color="$secondaryText" />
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

function PanelChannelRow({
  channel,
  group,
  isMainChat,
  selected,
  pinned,
  onPress,
}: {
  channel: db.Channel;
  group: db.Group;
  isMainChat: boolean;
  selected: boolean;
  pinned: boolean;
  onPress: (channel: db.Channel) => void;
}) {
  const menuItems = useProjectChannelMenu({ channel, group, from: 'panel' });
  const channelTitle = useChannelTitle(channel) ?? '';
  const title = isMainChat ? 'Main chat' : channelTitle;
  const unreadCount = channel.unread?.count ?? 0;
  const row = {
    icon:
      channel.type === 'chat' && channel.readerRoles?.length
        ? ('Lock' as const)
        : getChannelTypeIcon(channel.type),
    title,
    end: (
      <XStack alignItems="center" gap="$l">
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
    ),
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
    <View style={styles.row}>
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

const styles = StyleSheet.create({
  scrim: {
    backgroundColor: 'rgba(26, 24, 24, 0.12)',
  },
  // A dark screen hardly changes at the light one's strength, and a panel of
  // the same color over it would have no edge.
  scrimDark: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    borderTopLeftRadius: PANEL_RADIUS,
    borderBottomLeftRadius: PANEL_RADIUS,
    boxShadow: '-8px 0 32px rgba(0, 0, 0, 0.12)',
  },
  row: {
    marginHorizontal: ROW_EDGE,
  },
  panelContent: {
    flex: 1,
    borderTopLeftRadius: PANEL_RADIUS,
    borderBottomLeftRadius: PANEL_RADIUS,
    overflow: 'hidden',
  },
});
