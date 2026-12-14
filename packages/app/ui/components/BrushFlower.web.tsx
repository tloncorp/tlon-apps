import Svg, { Path } from 'react-native-svg';

import type { BrushFlowerProps } from './BrushFlower';
import {
  BRUSH_FLOWER_HEIGHT,
  BRUSH_FLOWER_INK,
  BRUSH_FLOWER_VIEW_BOX,
} from './brushFlowerPaths';

/** The finished flower. Skia isn't in the web bundle, so it doesn't draw itself. */
export function BrushFlower({ size, color }: BrushFlowerProps) {
  const canvasSize = (size * BRUSH_FLOWER_VIEW_BOX) / BRUSH_FLOWER_HEIGHT;
  return (
    <Svg
      width={canvasSize}
      height={canvasSize}
      viewBox={`0 0 ${BRUSH_FLOWER_VIEW_BOX} ${BRUSH_FLOWER_VIEW_BOX}`}
    >
      <Path d={BRUSH_FLOWER_INK[0].join('')} fill={color} />
    </Svg>
  );
}
