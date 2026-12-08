import { createContext } from 'react';

// The native list owns the clipped scroll area and any overlaid keyboard/composer.
export const PresenceViewport = createContext<{
  subscribe: (redraw: () => void) => () => void;
  measure: (done: (y: number, bottom: number) => void) => void;
} | null>(null);

export function intersectsVisibleArea(
  y: number,
  height: number,
  top: number,
  bottom: number
) {
  return height > 0 && Math.min(y + height, bottom) > Math.max(y, top);
}
