import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { Icon, IconType } from '@tloncorp/ui';
import React, {
  ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type AccessibilityActionEvent, StyleSheet } from 'react-native';
import Swipeable, {
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { ColorTokens, View, getTokenValue, isWeb, useTheme } from 'tamagui';

import * as utils from '../../utils';
import { ListItemProps } from '../ListItem';
import { ChatListItem } from './ChatListItem';
import { useBoundHandler } from './listItemUtils';

const leftActionsStaticStyle = StyleSheet.create({
  container: {
    flexDirection: 'row',
    overflow: 'hidden',
    borderBottomLeftRadius: getTokenValue('$m', 'radius'),
    borderTopLeftRadius: getTokenValue('$m', 'radius'),
  },
}).container;

const rightActionsStaticStyle = StyleSheet.create({
  container: {
    flexDirection: 'row',
    overflow: 'hidden',
    borderBottomRightRadius: getTokenValue('$m', 'radius'),
    borderTopRightRadius: getTokenValue('$m', 'radius'),
  },
}).container;

function BaseInteractableChatRow({
  model,
  onPress,
  onLongPress,
  onLayout,
  ...props
}: ListItemProps<db.Chat> & { onLayout?: (e: any) => void }) {
  const swipeableRef = useRef<SwipeableMethods>(null);
  const theme = useTheme();
  const [isSwipeActive, setIsSwipeActive] = useState(false);

  const swipeableRowStyle = useMemo(
    () => ({
      backgroundColor: isSwipeActive
        ? theme.secondaryBackground.val
        : theme.background.val,
      borderRadius: getTokenValue('$m', 'radius'),
    }),
    [isSwipeActive, theme.background.val, theme.secondaryBackground.val]
  );

  const showSwipeFeedback = useCallback(() => setIsSwipeActive(true), []);
  const hideSwipeFeedback = useCallback(() => setIsSwipeActive(false), []);

  useEffect(() => {
    setIsSwipeActive(false);
  }, [model.id, model.pin?.itemId]);

  const isMuted = useMemo(() => {
    return logic.isMuted(model.volumeSettings?.level, model.type);
  }, [model]);

  const isPinned = !!model.pin;
  const hasUnread = model.unreadCount > 0;

  // prevent color flicker when unmuting
  const [mutedState, setMutedState] = useState(isMuted);
  useEffect(() => {
    if (mutedState === false && isMuted === true) {
      const timer = setTimeout(() => setMutedState(isMuted), 500);
      return () => clearTimeout(timer);
    } else {
      setMutedState(isMuted);
    }
  }, [isMuted, mutedState]);

  const handleAction = logic.useMutableCallback(
    async (actionId: 'pin' | 'mute' | 'markRead') => {
      utils.triggerHaptic('swipeAction');
      switch (actionId) {
        case 'pin':
          model.pin ? store.unpinItem(model.pin) : store.pinChat(model);
          break;
        case 'mute':
          isMuted ? store.unmuteChat(model) : store.muteChat(model);
          break;
        case 'markRead':
          if (model.type === 'group') {
            store.markGroupRead(model.id, true);
          } else {
            store.markChannelRead({
              id: model.id,
              groupId: model.channel.groupId ?? undefined,
            });
          }
          break;
        default:
          break;
      }
      swipeableRef.current?.close();
    }
  );

  const renderLeftActions = useCallback(
    (progress: SharedValue<number>, drag: SharedValue<number>) => {
      if (!hasUnread) {
        return <View />;
      }

      return (
        <LeftActions
          progress={progress}
          drag={drag}
          handleAction={handleAction}
        />
      );
    },
    [hasUnread, handleAction]
  );

  const renderRightActions = useCallback(
    (progress: SharedValue<number>, drag: SharedValue<number>) => {
      return (
        <RightActions
          progress={progress}
          drag={drag}
          isMuted={mutedState}
          isPinned={isPinned}
          handleAction={handleAction}
        />
      );
    },
    [handleAction, mutedState, isPinned]
  );

  if (!isWeb) {
    return (
      <Swipeable
        ref={swipeableRef}
        renderLeftActions={renderLeftActions}
        renderRightActions={renderRightActions}
        childrenContainerStyle={swipeableRowStyle}
        onSwipeableOpenStartDrag={showSwipeFeedback}
        onSwipeableCloseStartDrag={showSwipeFeedback}
        onSwipeableWillOpen={showSwipeFeedback}
        onSwipeableOpen={hideSwipeFeedback}
        onSwipeableClose={hideSwipeFeedback}
        leftThreshold={1}
        rightThreshold={1}
        friction={1.5}
        overshootLeft={false}
        overshootRight={false}
      >
        <ChatListItem
          accessibilityActions={[
            { name: 'pin', label: isPinned ? 'Unpin' : 'Pin' },
            { name: 'mute', label: isMuted ? 'Unmute' : 'Mute' },
            ...(hasUnread ? [{ name: 'markRead', label: 'Mark read' }] : []),
          ]}
          onAccessibilityAction={({
            nativeEvent,
          }: AccessibilityActionEvent) => {
            const { actionName } = nativeEvent;
            if (
              actionName === 'pin' ||
              actionName === 'mute' ||
              (actionName === 'markRead' && hasUnread)
            ) {
              handleAction(actionName);
            }
          }}
          model={model}
          onPress={onPress}
          onLongPress={onLongPress}
          onLayout={onLayout}
          {...props}
        />
      </Swipeable>
    );
  } else {
    return (
      <ChatListItem
        model={model}
        onPress={onPress}
        onLongPress={onLongPress}
        onLayout={onLayout}
        {...props}
      />
    );
  }
}

export const InteractableChatListItem = React.memo(BaseInteractableChatRow);

function BaseLeftActions({
  drag,
  handleAction,
}: {
  drag: SharedValue<number>;
  progress: SharedValue<number>;
  handleAction: (actionId: 'markRead') => void;
}) {
  const handleRead = useBoundHandler('markRead', handleAction);

  const containerWidthStyle = useAnimatedStyle(
    () => ({
      width: Math.abs(drag.value),
    }),
    [drag]
  );

  const containerStyle = useMemo(
    () => [containerWidthStyle, leftActionsStaticStyle],
    [containerWidthStyle]
  );

  return (
    <View width={80} justifyContent="flex-start" flexDirection="row">
      <Animated.View style={containerStyle}>
        <Action
          backgroundColor="$positiveBackground"
          color="$darkBackground"
          label="Mark read"
          iconType="Checkmark"
          handleAction={handleRead}
        />
      </Animated.View>
    </View>
  );
}

export const LeftActions = React.memo(BaseLeftActions);

function BaseRightActions({
  isPinned,
  isMuted,
  drag,
  handleAction,
}: {
  isMuted: boolean;
  isPinned: boolean;
  progress: SharedValue<number>;
  drag: SharedValue<number>;
  handleAction: (actionId: 'pin' | 'mute') => void;
}) {
  const handlePin = useBoundHandler('pin', handleAction);
  const handleMute = useBoundHandler('mute', handleAction);

  const containerWidthStyle = useAnimatedStyle(
    () => ({
      width: Math.abs(drag.value),
    }),
    [drag]
  );

  const containerStyle = useMemo(
    () => [containerWidthStyle, rightActionsStaticStyle],
    [containerWidthStyle]
  );

  return (
    <View width={160} justifyContent="flex-end" flexDirection="row">
      <Animated.View style={containerStyle}>
        <Action
          backgroundColor="$systemNoticeBackground"
          color="$darkBackground"
          label={isPinned ? 'Unpin' : 'Pin'}
          iconType="Pin"
          handleAction={handlePin}
        />
        <Action
          backgroundColor={
            (isMuted
              ? '$darkBackground'
              : '$secondaryBackground') as ColorTokens
          }
          color={'$secondaryText' as ColorTokens}
          label={isMuted ? 'Unmute' : 'Mute'}
          iconType={isMuted ? 'Notifications' : 'Muted'}
          handleAction={handleMute}
        />
      </Animated.View>
    </View>
  );
}

export const RightActions = React.memo(BaseRightActions);

function Action({
  label,
  backgroundColor,
  handleAction,
  color,
  iconType,
}: ComponentProps<typeof View> & {
  backgroundColor: string;
  color: string;
  label: string;
  iconType: IconType;
  handleAction?: () => void;
}) {
  return (
    <View flex={1}>
      <Icon
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        minWidth={80}
        type={iconType}
        color={color as ColorTokens}
        flex={1}
        alignItems="center"
        justifyContent="center"
        backgroundColor={backgroundColor as ColorTokens}
        onPress={handleAction}
        pressStyle={{
          opacity: 0.8,
        }}
      />
    </View>
  );
}
