import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { BrushFlowerProps } from './BrushFlower';
import { SatoFlower } from './SatoFlower';

/** Skia isn't in the web bundle, so here the flower only keeps still and goes. */
export function BrushFlower({ tracing, dryness }: BrushFlowerProps) {
  const style = useAnimatedStyle(() => ({
    opacity: tracing.value < 0 ? 0 : 1 - dryness.value,
  }));
  return (
    <Animated.View style={style}>
      <SatoFlower />
    </Animated.View>
  );
}
