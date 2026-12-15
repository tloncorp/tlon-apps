import { Canvas, Group, Path, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from 'tamagui';

import {
  ICON_BOX_PER_FLOWER,
  SATO_FLOWER_SIZE,
  SatoFlower,
} from './SatoFlower';
import {
  BRUSH_FLOWER_DRYING,
  BRUSH_FLOWER_TRACINGS,
  BRUSH_FLOWER_VIEW_BOX,
} from './brushFlowerPaths';
import { LEAVE_MS } from './appLoading';

const CANVAS_SIZE = SATO_FLOWER_SIZE * ICON_BOX_PER_FLOWER;
const TRACING_MS = 140;
// Launch's own flower, drawn over this one on the same clock, has to be gone
// first, or the two would show different drawings.
const SETTLE_AFTER_MS = LEAVE_MS + 350;
const SETTLE_FLIPS_MS = [170, 230, 310, 420];

const parse = (d: string) => Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();

export interface BrushFlowerProps {
  /** Stops the flipping, for a screen that is covered. */
  paused?: boolean;
  /** How dry the brush has run: 0 is full, 1 is nothing left on the page. */
  dryness?: SharedValue<number>;
  /**
   * Slows the wiggle soon after the screen appears and comes to rest on the
   * Sato icon, pressed down like a seal.
   */
  settles?: boolean;
}

/**
 * The Sato flower wiggling, as if flipping between three tracings of it, with
 * a brush that can run dry. Keeps still when the phone asks for less motion.
 */
export function BrushFlower(props: BrushFlowerProps) {
  return useReducedMotion() ? <SatoFlower /> : <WigglingFlower {...props} />;
}

function WigglingFlower({
  paused = false,
  dryness,
  settles = false,
}: BrushFlowerProps) {
  const theme = useTheme();
  const tracings = useMemo(() => BRUSH_FLOWER_TRACINGS.map(parse), []);
  const drying = useMemo(() => BRUSH_FLOWER_DRYING.map(parse), []);
  const tracing = useSharedValue(0);
  const ranMs = useSharedValue(0);
  const settleFlips = useSharedValue(0);
  const settled = useSharedValue(0);
  const scale = useSharedValue(1);

  const clock = useFrameCallback(({ timestamp, timeSincePreviousFrame }) => {
    if (settled.value) {
      return;
    }
    ranMs.value += timeSincePreviousFrame ?? 0;
    let settling = settles ? ranMs.value - SETTLE_AFTER_MS : -1;
    if (settling < 0) {
      // Picked from the clock, so the loading flower and the welcome screen's
      // one under it are always on the same drawing.
      tracing.value = Math.floor(timestamp / TRACING_MS) % tracings.length;
      return;
    }
    let flips = 0;
    while (
      flips < SETTLE_FLIPS_MS.length &&
      settling >= SETTLE_FLIPS_MS[flips]
    ) {
      settling -= SETTLE_FLIPS_MS[flips];
      flips++;
    }
    if (flips === SETTLE_FLIPS_MS.length) {
      settled.value = 1;
      scale.value = withSequence(
        withTiming(1.08, { duration: 110, easing: Easing.out(Easing.quad) }),
        withSpring(1, { damping: 8, stiffness: 260, mass: 0.6 })
      );
    } else if (flips > settleFlips.value) {
      settleFlips.value = flips;
      tracing.value = (tracing.value + 1) % tracings.length;
    }
  }, false);
  useEffect(() => {
    clock.setActive(!paused);
  }, [clock, paused]);

  const path = useDerivedValue(() => {
    const dry = dryness?.value ?? 0;
    return dry > 0
      ? drying[Math.min(drying.length - 1, Math.floor(dry * drying.length))]
      : tracings[tracing.value];
  });
  const opacity = useDerivedValue(() => ((dryness?.value ?? 0) >= 1 ? 0 : 1));
  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const canvasStyle = useAnimatedStyle(() => ({ opacity: 1 - settled.value }));
  const iconStyle = useAnimatedStyle(() => ({ opacity: settled.value }));

  return (
    <Animated.View style={scaleStyle}>
      <Animated.View style={canvasStyle}>
        <Canvas style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}>
          <Group transform={[{ scale: CANVAS_SIZE / BRUSH_FLOWER_VIEW_BOX }]}>
            <Path path={path} color={theme.primaryText.val} opacity={opacity} />
          </Group>
        </Canvas>
      </Animated.View>
      {settles && (
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.icon, iconStyle]}
        >
          <SatoFlower />
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
