import { Icon } from '@tloncorp/ui';
import { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { View } from 'tamagui';

const LOGO_SIZE = 48;
// The Sato icon draws the mark 17 units across its longer side in its
// 24-unit box.
const ICON_BOX_PER_MARK = 24 / 17;
// Waits shorter than this never show the mark, so a fast launch doesn't flash it.
const GROW_DELAY_MS = 150;
const GROW_MS = 700;
const BREATHE_MS = 1100;

// Launch passes through several loading screens in a row (routing, hosting
// auth, session start, navigation restore). Grow the mark only on the first,
// so each handoff continues the same breathing mark instead of restarting.
let hasGrown = false;

/**
 * Full-screen loading state for app launch and login: the Sato mark grows in,
 * then breathes until the app is ready. Runs on the UI thread, so it keeps
 * moving while the JS thread is busy starting sync.
 */
export function AppLoadingScreen() {
  const reduceMotion = useReducedMotion();
  const grown = hasGrown;
  const scale = useSharedValue(grown || reduceMotion ? 1 : 0.3);
  const opacity = useSharedValue(grown || reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    hasGrown = true;
    const breathe = withRepeat(
      withTiming(0.9, {
        duration: BREATHE_MS,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
    const fade = withRepeat(
      withTiming(0.55, {
        duration: BREATHE_MS,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
    if (grown) {
      scale.value = breathe;
      opacity.value = fade;
      return;
    }
    scale.value = withDelay(
      GROW_DELAY_MS,
      withSequence(
        withTiming(1, {
          duration: GROW_MS,
          easing: Easing.out(Easing.back(1.6)),
        }),
        breathe
      )
    );
    opacity.value = withDelay(
      GROW_DELAY_MS,
      withSequence(
        withTiming(1, {
          duration: GROW_MS / 2,
          easing: Easing.out(Easing.quad),
        }),
        withTiming(1, { duration: GROW_MS / 2 }),
        fade
      )
    );
  }, [grown, opacity, reduceMotion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <View
      flex={1}
      alignItems="center"
      justifyContent="center"
      testID="AppLoadingScreen"
    >
      <Animated.View style={animatedStyle}>
        <Icon
          type="Sato"
          color="$primaryText"
          customSize={[LOGO_SIZE, LOGO_SIZE * ICON_BOX_PER_MARK]}
        />
      </Animated.View>
    </View>
  );
}
