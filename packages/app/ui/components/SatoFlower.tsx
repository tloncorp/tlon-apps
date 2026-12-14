import { Icon } from '@tloncorp/ui';

/**
 * The flower's height on the native splash. Launch keeps one flower in place
 * from the splash to the first screen, so every screen on the way draws it at
 * this size in the middle of the window.
 */
export const SATO_FLOWER_SIZE = 112;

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
