import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  BackHandler,
  Keyboard,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from 'tamagui';

import { ScreenHeaderPausedProvider } from './ScreenHeader';
import { settleSpring, shouldSettleOpen } from './projectPanelDrag';

/** How far the chat moves aside, as a share of the screen. */
const CHAT_SHIFT = 0.3;
const WARM_AFTER_MS = 600;

/**
 * Slides a workspace's channels in from the right over its chat, following the
 * finger both ways. The native header stays where it is and changes to the
 * panel's once the panel is on its way in.
 */
export function ProjectPanelDrawer({
  enabled,
  open,
  onOpenChange,
  renderPanel,
  children,
}: {
  /** Whether the chat has a panel to pull in. */
  enabled: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  renderPanel: () => ReactNode;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const background = useTheme().background?.val;
  const reduceMotion = useReducedMotion();
  // 0 is closed and 1 is open.
  const progress = useSharedValue(open ? 1 : 0);
  const dragStart = useSharedValue(0);
  const dragOffset = useSharedValue(0);
  const dragging = useSharedValue(false);
  // Screen widths per second, positive toward open; set by a drag's release.
  const releaseVelocity = useSharedValue(0);
  // Where the panel last set out for, so an `open` that only reports a drag's
  // release doesn't start the slide over.
  const target = useSharedValue(open);
  // Kept while it slides out, after the chat under it may have changed.
  const [visible, setVisible] = useState(open);
  // Drawn off screen once the chat has settled, so a drag has it at once.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => setWarm(true), WARM_AFTER_MS);
    return () => clearTimeout(timer);
  }, [enabled]);

  const settle = useCallback(
    (toOpen: boolean) => {
      'worklet';
      const finish = (finished?: boolean) => {
        'worklet';
        if (finished && !toOpen) runOnJS(setVisible)(false);
      };
      target.value = toOpen;
      const velocity = releaseVelocity.value;
      releaseVelocity.value = 0;
      if (reduceMotion) {
        progress.value = toOpen ? 1 : 0;
        finish(true);
        return;
      }
      progress.value = withSpring(
        toOpen ? 1 : 0,
        settleSpring(velocity),
        finish
      );
    },
    [progress, reduceMotion, releaseVelocity, target]
  );

  useEffect(() => {
    if (open) {
      Keyboard.dismiss();
      setVisible(true);
    }
    if (!dragging.value && target.value !== open) settle(open);
  }, [dragging, open, settle, target]);

  // A screen pushed over the chat, such as Activity from the panel, leaves the
  // panel open underneath; Back there belongs to that screen.
  const isFocused = useIsFocused();
  useEffect(() => {
    if (!open || !isFocused) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        onOpenChange(false);
        return true;
      }
    );
    return () => subscription.remove();
  }, [isFocused, onOpenChange, open]);

  const handleDragStart = useCallback(() => {
    Keyboard.dismiss();
    setVisible(true);
  }, []);

  const pan = useMemo(() => {
    const gesture = Gesture.Pan()
      .enabled(enabled || open)
      .failOffsetY([-16, 16])
      .onStart(({ translationX }) => {
        cancelAnimation(progress);
        dragging.value = true;
        dragStart.value = progress.value;
        // From where the drag was recognized, so the panel doesn't jump there.
        dragOffset.value = translationX;
        runOnJS(handleDragStart)();
      })
      .onUpdate(({ translationX }) => {
        const moved = (dragOffset.value - translationX) / width;
        progress.value = Math.min(1, Math.max(0, dragStart.value + moved));
      })
      .onFinalize(({ velocityX }) => {
        if (!dragging.value) return;
        dragging.value = false;
        const velocity = -velocityX / width;
        const toOpen = shouldSettleOpen(progress.value, velocity);
        releaseVelocity.value = velocity;
        settle(toOpen);
        runOnJS(onOpenChange)(toOpen);
      });
    // Rightward over a chat is the system's back swipe. Sideways scrolling
    // inside either one, such as the pins, starts first and wins.
    return open
      ? gesture.activeOffsetX(12).failOffsetX(-12)
      : gesture.activeOffsetX(-12).failOffsetX(12);
  }, [
    dragOffset,
    dragStart,
    dragging,
    enabled,
    handleDragStart,
    onOpenChange,
    open,
    progress,
    releaseVelocity,
    settle,
    width,
  ]);

  const chatStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -progress.value * width * CHAT_SHIFT }],
  }));
  const dimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 0.1]),
  }));
  const panelStyle = useAnimatedStyle(() => ({
    // Closed, it waits just off screen, where its shadow would still show.
    opacity: progress.value > 0 ? 1 : 0,
    transform: [{ translateX: (1 - progress.value) * width }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.fill} collapsable={false}>
        <Animated.View
          style={[styles.fill, chatStyle]}
          pointerEvents={open ? 'none' : 'auto'}
          accessibilityElementsHidden={open}
          importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
        >
          <ScreenHeaderPausedProvider value={open}>
            {children}
          </ScreenHeaderPausedProvider>
        </Animated.View>
        {visible || (enabled && warm) ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, styles.dim, dimStyle]}
            />
            <Animated.View
              testID="ProjectPanelDrawer"
              pointerEvents={open ? 'auto' : 'none'}
              accessibilityElementsHidden={!open}
              importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
              style={[
                StyleSheet.absoluteFill,
                styles.panel,
                { backgroundColor: background },
                panelStyle,
              ]}
            >
              {renderPanel()}
            </Animated.View>
          </>
        ) : null}
      </View>
    </GestureDetector>
  );
}

/** Whether the panel is pulled in over the chat, or opens as its own page. */
export const usesProjectPanelDrawer = Platform.OS !== 'web';

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dim: { backgroundColor: '#000' },
  panel: { boxShadow: '0 0 24px rgba(0, 0, 0, 0.12)' },
});
