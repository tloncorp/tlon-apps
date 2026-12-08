import type * as db from '@tloncorp/shared/db';
import type * as logic from '@tloncorp/shared/logic';
import {
  Icon,
  type IconType,
  LoadingSpinner,
  Pressable,
  Text,
} from '@tloncorp/ui';
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
} from 'react';
import {
  Platform,
  Pressable as RNPressable,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  makeMutable,
  runOnJS,
  useAnimatedReaction,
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
import SystemNotices from './SystemNotices';

const PANEL_MAX_WIDTH = 336;
const PANEL_WIDTH_RATIO = 0.84;
const PANEL_RADIUS = 32;
const PANEL_EDGE = 20;
const ROW_EDGE = 10;
const TRANSITION_MS = 240;

// A swipe in a channel opens the panel, which is its own screen, and the
// finger keeps moving it until it lifts. The two share these.
const DRAG_IDLE = 0;
const DRAG_MOVING = 1;
const DRAG_RELEASED = 2;
const drag = {
  phase: makeMutable(DRAG_IDLE),
  translationX: makeMutable(0),
  velocityX: makeMutable(0),
};

/** Call before opening the panel any way but a swipe. */
export function resetProjectPanelDrag() {
  drag.phase.value = DRAG_IDLE;
}

function panelWidth(windowWidth: number) {
  return Math.min(PANEL_MAX_WIDTH, windowWidth * PANEL_WIDTH_RATIO);
}

/**
 * Lets a leftward swipe over `children` pull the panel in from the right,
 * following the finger. A swipe that starts sideways scrolling inside, or
 * moves more up and down than across, is left alone.
 */
export function ProjectPanelSwipeArea({
  onOpen,
  children,
}: {
  /** Opens the panel's screen. Absent where there is no panel. */
  onOpen?: () => void;
  children: ReactNode;
}) {
  // A mouse drag on the web selects text.
  const enabled = !!onOpen && Platform.OS !== 'web';
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .activeOffsetX(-20)
        // Rightward is the system's back swipe.
        .failOffsetX(12)
        .failOffsetY([-16, 16])
        .onStart(() => {
          drag.translationX.value = 0;
          drag.velocityX.value = 0;
          drag.phase.value = DRAG_MOVING;
          if (onOpen) runOnJS(onOpen)();
        })
        .onUpdate(({ translationX }) => {
          drag.translationX.value = translationX;
        })
        .onFinalize(({ velocityX }) => {
          if (drag.phase.value === DRAG_MOVING) {
            drag.velocityX.value = velocityX;
            drag.phase.value = DRAG_RELEASED;
          }
        }),
    [enabled, onOpen]
  );
  return (
    <GestureDetector gesture={pan}>
      <View flex={1} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  );
}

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
  const width = panelWidth(windowWidth);
  const reduceMotion = useReducedMotion();
  const duration = reduceMotion ? 0 : TRANSITION_MS;
  const theme = useTheme();
  const background = theme.background?.val;
  const isDark = useIsDarkMode();
  // 0 is closed and 1 is open.
  const progress = useSharedValue(0);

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

  // Opened by a button, it slides in by itself; opened by a swipe, it follows
  // the finger, then settles open or closed by where and how fast it let go.
  useEffect(() => {
    if (drag.phase.value === DRAG_IDLE) {
      progress.value = withTiming(1, {
        duration,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [duration, progress]);
  useAnimatedReaction(
    () => [drag.phase.value, drag.translationX.value] as const,
    ([phase, translationX]) => {
      if (phase === DRAG_MOVING) {
        progress.value = Math.min(1, Math.max(0, -translationX / width));
      } else if (phase === DRAG_RELEASED) {
        drag.phase.value = DRAG_IDLE;
        // The panel can mount after the finger lifts, having seen none of the
        // move, so judge by how far the finger went.
        const reached = Math.min(
          1,
          Math.max(progress.value, -translationX / width)
        );
        progress.value = reached;
        const velocityX = drag.velocityX.value;
        const flungOpen = velocityX < -600;
        const flungShut = velocityX > 600;
        if (flungOpen || (reached > 1 / 3 && !flungShut)) {
          progress.value = withTiming(1, {
            duration,
            easing: Easing.out(Easing.cubic),
          });
        } else {
          runOnJS(close)();
        }
      }
    },
    [close, duration, width]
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
  mainChat: db.Channel | null;
  sections: logic.ProjectNavSection[];
  /** Channels the user can join but hasn't. */
  available: db.Channel[];
  currentChannelId: string;
  pinnedChannelIds: ReadonlySet<string>;
  canEditChannels: boolean;
  /** The bot in the workspace, if it can be told apart. */
  botId?: string;
  canEditInstructions: boolean;
  showContextLens: boolean;
  onPressInfo: () => void;
  onPressChannel: (channel: db.Channel) => void;
  onPressJoin: (channel: db.Channel) => void;
  onPressAdd: () => void;
  onPressEditChannels: () => void;
  onPressJoinRequests: () => void;
  onPressInstructions: () => void;
  onPressContextLens: () => void;
}

export function ProjectPanel({
  group,
  mainChat,
  sections,
  available,
  currentChannelId,
  pinnedChannelIds,
  canEditChannels,
  botId,
  canEditInstructions,
  showContextLens,
  onPressInfo,
  onPressChannel,
  onPressJoin,
  onPressAdd,
  onPressEditChannels,
  onPressJoinRequests,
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
      isMainChat={channel.id === mainChat?.id}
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
            {/* The caret says the title opens the workspace's info, as it
                does on a channel's header. */}
            <XStack alignItems="center" gap="$xs" minWidth={0}>
              <Text
                size="$label/xl"
                marginTop={0}
                marginBottom={0}
                lineHeight={22}
                color="$primaryText"
                numberOfLines={1}
                flexShrink={1}
              >
                {title}
              </Text>
              <Icon type="ChevronDown" color="$primaryText" size="$s" />
            </XStack>
            <Text
              size="$label/s"
              marginTop={0}
              marginBottom={0}
              fontSize={13}
              color="$tertiaryText"
              numberOfLines={1}
            >
              {memberCount === 1 ? '1 person' : `${memberCount} people`}
            </Text>
          </YStack>
        </Pressable>
        {canEditChannels ? (
          <Pressable
            hitSlop={12}
            onPress={onPressEditChannels}
            accessibilityRole="button"
            accessibilityLabel="Edit channels"
            testID="ProjectPanelEditChannels"
          >
            {/* The size of a header's icons, as on the screen beneath. */}
            <Icon
              type="EditList"
              customSize={['$3xl', '$2xl']}
              color="$primaryText"
            />
          </Pressable>
        ) : null}
      </XStack>
      {group.joinStatus === 'joining' ? (
        <YStack flex={1} justifyContent="center" alignItems="center">
          <LoadingSpinner />
        </YStack>
      ) : (
        <ScrollView
          flex={1}
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom:
              canEditInstructions || showContextLens ? 8 : insets.bottom + 8,
          }}
        >
          <SystemNotices.ConnectedJoinRequestNotice
            group={group}
            onViewRequests={onPressJoinRequests}
          />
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
            <View style={styles.row} marginTop="auto">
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

function PanelSection({ title }: { title: string }) {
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
