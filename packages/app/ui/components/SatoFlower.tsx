import { Icon } from '@tloncorp/ui';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { View } from 'tamagui';

/**
 * The flower's height on the native splash. Launch keeps one flower in place
 * from the splash to the first screen, so every screen on the way draws it at
 * this size, in `SatoFlowerSpot`.
 */
export const SATO_FLOWER_SIZE = 112;

/**
 * How far the flower's middle sits above the middle of the window. The iOS
 * splash has the same number in `SplashScreen.storyboard`.
 */
export const SATO_FLOWER_RISE = 97;

// The Sato icon draws the flower 17 units high in its 24-unit box.
export const ICON_BOX_PER_FLOWER = 24 / 17;

export function SatoFlower() {
  return (
    <Icon
      type="Sato"
      color="$primaryText"
      customSize={[SATO_FLOWER_SIZE, SATO_FLOWER_SIZE * ICON_BOX_PER_FLOWER]}
    />
  );
}

/** Fills the window and puts its child where launch keeps the flower. */
export function SatoFlowerSpot({ children }: { children: ReactNode }) {
  return (
    <View
      style={StyleSheet.absoluteFill}
      alignItems="center"
      justifyContent="center"
      paddingBottom={SATO_FLOWER_RISE * 2}
    >
      {children}
    </View>
  );
}
