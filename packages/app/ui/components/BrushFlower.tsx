import {
  Canvas,
  Group,
  Mask,
  Path,
  Skia,
  type SkPath,
} from '@shopify/react-native-skia';
import {
  Easing,
  type SharedValue,
  interpolate,
  useDerivedValue,
} from 'react-native-reanimated';

import {
  BRUSH_FLOWER_HEIGHT,
  BRUSH_FLOWER_INK,
  BRUSH_FLOWER_LINES,
  BRUSH_FLOWER_TRACINGS,
  BRUSH_FLOWER_VIEW_BOX,
} from './brushFlowerPaths';

const DRY_DRAWINGS = BRUSH_FLOWER_INK.length - BRUSH_FLOWER_TRACINGS;
// Just wider than the brush, so a line drawn close to another doesn't uncover it.
const REVEAL_WIDTH = 48;

// When the brush starts and ends each stroke, in ms.
const STROKE_TIMES = [
  [0, 140],
  [140, 400],
  [400, 500],
  [600, 800],
  [780, 980],
  [480, 620],
  [920, 990],
  [880, 950],
  [840, 910],
  [970, 1040],
];

let drawings: { ink: SkPath[][]; lines: SkPath[][] } | null = null;

function getDrawings() {
  const parse = (paths: string[]) =>
    paths.map((d) => Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make());
  drawings ??= {
    ink: BRUSH_FLOWER_INK.map(parse),
    lines: BRUSH_FLOWER_LINES.map(parse),
  };
  return drawings;
}

export interface BrushFlowerProps {
  size: number;
  color: string;
  /** How long the brush has been drawing, 0 to `BRUSH_FLOWER_DRAW_MS`. */
  drawnMs: SharedValue<number>;
  /** Which tracing shows, from 0 up to the number of tracings. */
  tracing: SharedValue<number>;
  /** How dry the brush has run: 0 is full, 1 is nothing left on the page. */
  dryness: SharedValue<number>;
}

/** The Sato flower, drawn by a brush that runs dry when it leaves. */
export function BrushFlower({
  size,
  color,
  drawnMs,
  tracing,
  dryness,
}: BrushFlowerProps) {
  const canvasSize = (size * BRUSH_FLOWER_VIEW_BOX) / BRUSH_FLOWER_HEIGHT;
  const drawing = useDerivedValue(() =>
    dryness.value > 0
      ? BRUSH_FLOWER_TRACINGS +
        Math.min(DRY_DRAWINGS - 1, Math.floor(dryness.value * DRY_DRAWINGS))
      : Math.floor(tracing.value) % BRUSH_FLOWER_TRACINGS
  );

  return (
    <Canvas style={{ width: canvasSize, height: canvasSize }}>
      <Group transform={[{ scale: canvasSize / BRUSH_FLOWER_VIEW_BOX }]}>
        {STROKE_TIMES.map((_, index) => (
          <BrushStroke
            key={index}
            index={index}
            color={color}
            drawing={drawing}
            drawnMs={drawnMs}
          />
        ))}
      </Group>
    </Canvas>
  );
}

function BrushStroke({
  index,
  color,
  drawing,
  drawnMs,
}: {
  index: number;
  color: string;
  drawing: SharedValue<number>;
  drawnMs: SharedValue<number>;
}) {
  const { ink, lines } = getDrawings();
  const inkPaths = ink.map((strokes) => strokes[index]);
  const linePaths = lines.map((strokes) => strokes[index]);
  const [start, end] = STROKE_TIMES[index];

  const inkPath = useDerivedValue(() => inkPaths[drawing.value]);
  const linePath = useDerivedValue(
    () => linePaths[drawing.value % BRUSH_FLOWER_TRACINGS]
  );
  const drawn = useDerivedValue(() => {
    const t = interpolate(drawnMs.value, [start, end], [0, 1], 'clamp');
    return 0.6 * t + 0.4 * Easing.inOut(Easing.cubic)(t);
  });
  // A finished stroke shows all of its ink, rough edges included.
  const revealWidth = useDerivedValue(() =>
    drawn.value >= 1 ? BRUSH_FLOWER_VIEW_BOX : REVEAL_WIDTH
  );

  return (
    <Mask
      mask={
        <Path
          path={linePath}
          end={drawn}
          style="stroke"
          strokeWidth={revealWidth}
          strokeCap="round"
          strokeJoin="round"
        />
      }
    >
      <Path path={inkPath} color={color} />
    </Mask>
  );
}
