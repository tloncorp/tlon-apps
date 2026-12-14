import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { BrushFlowerProps } from './BrushFlower';
import { SatoFlower } from './SatoFlower';

/** Skia isn't in the web bundle, so here the flower only keeps still and goes. */
export function BrushFlower({ dryness }: BrushFlowerProps) {
  const style = useAnimatedStyle(() => ({
    opacity: 1 - (dryness?.value ?? 0),
  }));
  return (
    <Animated.View style={style}>
      <SatoFlower />
    </Animated.View>
  );
}
