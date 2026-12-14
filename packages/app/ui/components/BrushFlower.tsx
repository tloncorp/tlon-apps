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
import {
  BRUSH_FLOWER_DRYING,
  BRUSH_FLOWER_TRACINGS,
  BRUSH_FLOWER_VIEW_BOX,
} from './brushFlowerPaths';

const CANVAS_SIZE = SATO_FLOWER_SIZE * ICON_BOX_PER_FLOWER;
const TRACING_MS = 140;

const parse = (d: string) => Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();

export interface BrushFlowerProps {
  /** Stops the flipping, for a screen that is covered. */
  paused?: boolean;
  /** How dry the brush has run: 0 is full, 1 is nothing left on the page. */
  dryness?: SharedValue<number>;
}

/**
 * The Sato flower wiggling, as if flipping between three tracings of it, with
 * a brush that can run dry. Keeps still when the phone asks for less motion.
 */
export function BrushFlower(props: BrushFlowerProps) {
  return useReducedMotion() ? <SatoFlower /> : <WigglingFlower {...props} />;
}

function WigglingFlower({ paused = false, dryness }: BrushFlowerProps) {
  const theme = useTheme();
  const tracings = useMemo(() => BRUSH_FLOWER_TRACINGS.map(parse), []);
  const drying = useMemo(() => BRUSH_FLOWER_DRYING.map(parse), []);
  const tracing = useSharedValue(0);

  // Picked from the clock, so the loading flower and the welcome screen's one
  // under it are always on the same drawing.
  const clock = useFrameCallback(({ timestamp }) => {
    tracing.value = Math.floor(timestamp / TRACING_MS) % tracings.length;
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

  return (
    <Canvas style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}>
      <Group transform={[{ scale: CANVAS_SIZE / BRUSH_FLOWER_VIEW_BOX }]}>
        <Path path={path} color={theme.primaryText.val} opacity={opacity} />
      </Group>
    </Canvas>
  );
}
