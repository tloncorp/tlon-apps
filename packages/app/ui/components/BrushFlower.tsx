import { Canvas, Group, Path, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { type SharedValue, useDerivedValue } from 'react-native-reanimated';

import { ICON_BOX_PER_FLOWER, SATO_FLOWER_SIZE } from './SatoFlower';
import {
  BRUSH_FLOWER_DRYING,
  BRUSH_FLOWER_TRACINGS,
  BRUSH_FLOWER_VIEW_BOX,
} from './brushFlowerPaths';

const CANVAS_SIZE = SATO_FLOWER_SIZE * ICON_BOX_PER_FLOWER;

const parse = (d: string) => Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();

export interface BrushFlowerProps {
  color: string;
  /** Which tracing shows, counting up and around. Below zero shows nothing. */
  tracing: SharedValue<number>;
  /** How dry the brush has run: 0 is full, 1 is nothing left on the page. */
  dryness: SharedValue<number>;
}

/** The Sato flower, traced over and over by a brush that can run dry. */
export function BrushFlower({ color, tracing, dryness }: BrushFlowerProps) {
  const tracings = useMemo(() => BRUSH_FLOWER_TRACINGS.map(parse), []);
  const drying = useMemo(() => BRUSH_FLOWER_DRYING.map(parse), []);

  const path = useDerivedValue(() =>
    dryness.value > 0
      ? drying[
          Math.min(drying.length - 1, Math.floor(dryness.value * drying.length))
        ]
      : tracings[Math.max(0, Math.floor(tracing.value)) % tracings.length]
  );
  const opacity = useDerivedValue(() =>
    tracing.value < 0 || dryness.value >= 1 ? 0 : 1
  );

  return (
    <Canvas style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}>
      <Group transform={[{ scale: CANVAS_SIZE / BRUSH_FLOWER_VIEW_BOX }]}>
        <Path path={path} color={color} opacity={opacity} />
      </Group>
    </Canvas>
  );
}
