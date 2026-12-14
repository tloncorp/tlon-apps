import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { View, useTheme } from 'tamagui';

import { BrushFlower } from './BrushFlower';
import { LEAVE_MS, SHOW_DELAY_MS, appLoading } from './appLoading';
import {
  BRUSH_FLOWER_DRAW_MS,
  BRUSH_FLOWER_TRACINGS,
} from './brushFlowerPaths';

const FLOWER_SIZE = 48;
const TRACING_MS = 140;

/**
 * Full-screen loading state for app launch and login. It holds the page blank
 * while `AppLoadingOverlay`, above the whole app, draws the flower.
 */
export function AppLoadingScreen() {
  useLayoutEffect(() => appLoading.hold(), []);

  return (
    <View flex={1} backgroundColor="$background" testID="AppLoadingScreen" />
  );
}

/**
 * Draws the Sato flower for as long as any `AppLoadingScreen` is mounted, then
 * lets the brush run dry over the app as it appears. It sits above the app so
 * one drawing carries on from each loading screen to the next, and so leaving
 * doesn't hold the app back. Runs on the UI thread, so it keeps moving while
 * the JS thread is busy starting sync.
 */
export function AppLoadingOverlay() {
  const { phase, wait } = useSyncExternalStore(
    appLoading.subscribe,
    appLoading.getState
  );
  const reduceMotion = useReducedMotion();

  if (phase === 'hidden' || (phase === 'leaving' && reduceMotion)) {
    return null;
  }

  return (
    <LoadingFlower
      key={wait}
      leaving={phase === 'leaving'}
      reduceMotion={reduceMotion}
    />
  );
}

function LoadingFlower({
  leaving,
  reduceMotion,
}: {
  leaving: boolean;
  reduceMotion: boolean;
}) {
  const theme = useTheme();
  const drawnMs = useSharedValue(0);
  const tracing = useSharedValue(0);
  const dryness = useSharedValue(0);

  useEffect(() => {
    drawnMs.value = withDelay(
      SHOW_DELAY_MS,
      withTiming(BRUSH_FLOWER_DRAW_MS, {
        duration: reduceMotion ? 0 : BRUSH_FLOWER_DRAW_MS,
        easing: Easing.linear,
      })
    );
    if (reduceMotion) {
      return;
    }
    tracing.value = withRepeat(
      withTiming(BRUSH_FLOWER_TRACINGS, {
        duration: BRUSH_FLOWER_TRACINGS * TRACING_MS,
        easing: Easing.linear,
      }),
      -1
    );
  }, [drawnMs, reduceMotion, tracing]);

  useEffect(() => {
    if (!leaving) {
      return;
    }
    // Leave with whatever is on the page, even if the drawing isn't finished.
    cancelAnimation(drawnMs);
    dryness.value = withTiming(1, {
      duration: LEAVE_MS,
      easing: Easing.linear,
    });
  }, [dryness, drawnMs, leaving]);

  const pageStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dryness.value, [0.4, 1], [1, 0], 'clamp'),
  }));

  return (
    <View
      // Without its own native view from the start, changing `pointerEvents`
      // gives it one and moves the canvas into it, and Skia drops what it was
      // drawing when its view moves.
      collapsable={false}
      style={StyleSheet.absoluteFill}
      alignItems="center"
      justifyContent="center"
      pointerEvents={leaving ? 'none' : 'auto'}
      testID="AppLoadingOverlay"
    >
      <Animated.View style={[StyleSheet.absoluteFill, pageStyle]}>
        <View flex={1} backgroundColor="$background" />
      </Animated.View>
      <BrushFlower
        size={FLOWER_SIZE}
        color={theme.primaryText.val}
        drawnMs={drawnMs}
        tracing={tracing}
        dryness={dryness}
      />
    </View>
  );
}
