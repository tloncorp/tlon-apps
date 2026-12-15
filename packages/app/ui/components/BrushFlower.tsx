import { Canvas, Group, Path, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import {
  type SharedValue,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { useTheme } from 'tamagui';

import {
  ICON_BOX_PER_FLOWER,
  SATO_FLOWER_SIZE,
  SatoFlower,
} from './SatoFlower';
import { LEAVE_MS } from './appLoading';
import {
  BRUSH_FLOWER_DRYING,
  BRUSH_FLOWER_SETTLING,
  BRUSH_FLOWER_TRACINGS,
  BRUSH_FLOWER_VIEW_BOX,
} from './brushFlowerPaths';

const CANVAS_SIZE = SATO_FLOWER_SIZE * ICON_BOX_PER_FLOWER;
const TRACING_MS = 140;
// Launch's own flower, drawn over this one on the same clock, has to be gone
// first, or the two would show different drawings.
const SETTLE_AFTER_MS = LEAVE_MS + 350;
// How long each drawing stays up as the wiggle calms, the last before the
// drawing at rest.
const SETTLE_FLIPS_MS = [180, 220, 280, 360];

const parse = (d: string) => Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();

export interface BrushFlowerProps {
  /** Stops the flipping, for a screen that is covered. */
  paused?: boolean;
  /** How dry the brush has run: 0 is full, 1 is nothing left on the page. */
  dryness?: SharedValue<number>;
  /**
   * Calms the wiggle soon after the screen appears, until the drawing keeps
   * still.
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
  const settling = useMemo(() => BRUSH_FLOWER_SETTLING.map(parse), []);
  const tracing = useSharedValue(0);
  const ranMs = useSharedValue(0);
  // How far the wiggle has calmed: 0 is not at all, 4 is still.
  const calm = useSharedValue(0);

  const clock = useFrameCallback(({ timestamp, timeSincePreviousFrame }) => {
    if (calm.value === SETTLE_FLIPS_MS.length) {
      return;
    }
    ranMs.value += timeSincePreviousFrame ?? 0;
    let calmingMs = settles ? ranMs.value - SETTLE_AFTER_MS : -1;
    if (calmingMs < 0) {
      // Picked from the clock, so the loading flower and the welcome screen's
      // one under it are always on the same drawing.
      tracing.value = Math.floor(timestamp / TRACING_MS) % tracings.length;
      return;
    }
    let step = 0;
    while (
      step < SETTLE_FLIPS_MS.length &&
      calmingMs >= SETTLE_FLIPS_MS[step]
    ) {
      calmingMs -= SETTLE_FLIPS_MS[step];
      step++;
    }
    if (step > calm.value) {
      calm.value = step;
      tracing.value = (tracing.value + 1) % tracings.length;
    }
  }, false);
  useEffect(() => {
    clock.setActive(!paused);
  }, [clock, paused]);

  const path = useDerivedValue(() => {
    const dry = dryness?.value ?? 0;
    if (dry > 0) {
      return drying[
        Math.min(drying.length - 1, Math.floor(dry * drying.length))
      ];
    }
    if (calm.value === 0) {
      return tracings[tracing.value];
    }
    return calm.value > SETTLE_FLIPS_MS.length - 1
      ? settling[settling.length - 1]
      : settling[(calm.value - 1) * tracings.length + tracing.value];
  });
  const opacity = useDerivedValue(() => ((dryness?.value ?? 0) >= 1 ? 0 : 1));

  return (
    <Canvas style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}>
      <Group transform={[{ scale: CANVAS_SIZE / BRUSH_FLOWER_VIEW_BOX }]}>
        <Path path={path} color={theme.primaryText.val} opacity={opacity} />
      </Group>
    </Canvas>
  );
}
