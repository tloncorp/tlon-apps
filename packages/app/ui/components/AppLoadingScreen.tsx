import {
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { Platform, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { View } from 'tamagui';

import { BrushFlower } from './BrushFlower';
import { SATO_FLOWER_RISE, SatoFlower, SatoFlowerSpot } from './SatoFlower';
import { LEAVE_MS, appLoading } from './appLoading';

// Shorter waits fade the flower out: the brush running dry would hold up the
// app for too much of the time it took.
const RUNS_DRY_AFTER_MS = 1200;
// The splash's still flower stays up until the canvas has drawn.
const CANVAS_READY_MS = 200;
// After launch there's no splash to carry on from, so don't flash the flower.
const SHOW_DELAY_MS = 150;
const SLIDE_MS = 350;

// Android 12 and later always put the splash's icon in the middle, so there
// the flower slides up from it once the splash has faded.
const SPLASH_IS_CENTERED =
  Platform.OS === 'android' && Number(Platform.Version) >= 31;
const SPLASH_FADE_MS = 400;

/**
 * Full-screen loading state for app launch and login. It holds the page blank
 * while `AppLoadingOverlay`, above the whole app, shows the flower.
 */
export function AppLoadingScreen() {
  useLayoutEffect(() => appLoading.hold(), []);

  return (
    <View flex={1} backgroundColor="$background" testID="AppLoadingScreen" />
  );
}

/**
 * For a screen that shows `BrushFlower` in `SatoFlowerSpot`: launch leaves its
 * flower there and fades the rest of the screen in around it.
 */
export function useKeepLoadingFlower() {
  useLayoutEffect(() => appLoading.keepFlower(), []);
}

/**
 * What shows while the database migrates, before `AppLoadingOverlay` can mount:
 * the native splash's flower, still.
 */
export function SplashFlower() {
  return (
    <View flex={1} backgroundColor="$background">
      <SatoFlowerSpot>
        <View marginTop={SPLASH_IS_CENTERED ? SATO_FLOWER_RISE * 2 : 0}>
          <SatoFlower />
        </View>
      </SatoFlowerSpot>
    </View>
  );
}

/**
 * Keeps the native splash's flower in place, wiggling, for as long as any
 * `AppLoadingScreen` is mounted. After a long wait its brush runs dry before
 * the app appears. It sits above the app so it carries on from each loading
 * screen to the next, and runs on the UI thread so it keeps moving while the
 * JS thread is busy starting sync.
 */
export function AppLoadingOverlay() {
  const { phase, wait, keepsFlower } = useSyncExternalStore(
    appLoading.subscribe,
    appLoading.getState
  );

  if (phase === 'hidden') {
    return null;
  }

  return (
    <LoadingFlower
      key={wait}
      followsSplash={wait === 1}
      leaving={phase === 'leaving'}
      keepsFlower={keepsFlower}
    />
  );
}

const slideUp = (reduceMotion: boolean) =>
  withTiming(0, {
    duration: reduceMotion ? 0 : SLIDE_MS,
    easing: Easing.inOut(Easing.ease),
  });

function LoadingFlower({
  followsSplash,
  leaving,
  keepsFlower,
}: {
  followsSplash: boolean;
  leaving: boolean;
  keepsFlower: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [startedAt] = useState(() => Date.now());
  const shown = useSharedValue(followsSplash ? 1 : 0);
  const canvasReady = useSharedValue(0);
  const slidesUp = followsSplash && SPLASH_IS_CENTERED;
  const belowSpot = useSharedValue(slidesUp ? SATO_FLOWER_RISE : 0);
  const runsDry = useSharedValue(false);
  const leftMs = useSharedValue(0);

  useEffect(() => {
    shown.value = withDelay(SHOW_DELAY_MS, withTiming(1, { duration: 0 }));
    canvasReady.value = withDelay(
      CANVAS_READY_MS,
      withTiming(1, { duration: 0 })
    );
    belowSpot.value = withDelay(SPLASH_FADE_MS, slideUp(reduceMotion));
  }, [belowSpot, canvasReady, reduceMotion, shown]);

  useEffect(() => {
    if (!leaving) {
      return;
    }
    cancelAnimation(shown);
    if (keepsFlower) {
      canvasReady.value = 1;
      belowSpot.value = slideUp(reduceMotion);
    }
    runsDry.value =
      !keepsFlower &&
      !reduceMotion &&
      Date.now() - startedAt >= RUNS_DRY_AFTER_MS;
    leftMs.value = withTiming(LEAVE_MS, {
      duration: LEAVE_MS,
      easing: Easing.linear,
    });
  }, [
    belowSpot,
    canvasReady,
    keepsFlower,
    leaving,
    leftMs,
    reduceMotion,
    runsDry,
    shown,
    startedAt,
  ]);

  const dryness = useDerivedValue(() =>
    runsDry.value ? interpolate(leftMs.value, [0, 500], [0, 1], 'clamp') : 0
  );
  const flowerStyle = useAnimatedStyle(() => ({
    opacity:
      keepsFlower || runsDry.value
        ? shown.value
        : shown.value * interpolate(leftMs.value, [0, 130], [1, 0], 'clamp'),
    transform: [{ translateY: belowSpot.value }],
  }));
  const stillStyle = useAnimatedStyle(() => ({
    opacity: 1 - canvasReady.value,
  }));
  const canvasStyle = useAnimatedStyle(() => ({
    opacity: canvasReady.value,
  }));
  // The flower is gone before the app shows through, so the two never overlap.
  const pageStyle = useAnimatedStyle(() => {
    const [from, to] = keepsFlower
      ? slidesUp
        ? [SLIDE_MS, LEAVE_MS]
        : [0, 350]
      : runsDry.value
        ? [430, LEAVE_MS]
        : [120, 300];
    return { opacity: interpolate(leftMs.value, [from, to], [1, 0], 'clamp') };
  });

  return (
    <View
      // Without its own native view from the start, changing `pointerEvents`
      // gives it one and moves the canvas into it, and Skia drops what it was
      // drawing when its view moves.
      collapsable={false}
      style={StyleSheet.absoluteFill}
      pointerEvents={leaving ? 'none' : 'auto'}
      testID="AppLoadingOverlay"
    >
      <Animated.View style={[StyleSheet.absoluteFill, pageStyle]}>
        <View flex={1} backgroundColor="$background" />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, flowerStyle]}>
        <Animated.View style={[StyleSheet.absoluteFill, canvasStyle]}>
          <SatoFlowerSpot>
            <BrushFlower dryness={dryness} />
          </SatoFlowerSpot>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, stillStyle]}>
          <SatoFlowerSpot>
            <SatoFlower />
          </SatoFlowerSpot>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
