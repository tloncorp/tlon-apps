import { useEffect, useState } from 'react';
import type { ViewStyle } from 'react-native';

// Opening a workspace also mounts its chat. The slide waits that out, as the
// frames it drops would show as a jump.
const OPENING_DELAY_MS = 100;

/** How the sidebars move: `durationMs` is 0 for reduced motion. */
export interface SidebarSlide {
  durationMs: number;
  delayMs: number;
}

export function getSidebarSlide(
  durationMs: number,
  toWorkspace: boolean
): SidebarSlide {
  return {
    durationMs,
    delayMs: toWorkspace && durationMs > 0 ? OPENING_DELAY_MS : 0,
  };
}

/** A CSS transition: this tree is laid out by the browser. */
export function slideStyle(
  property: 'width' | 'left',
  { durationMs, delayMs }: SidebarSlide
) {
  return {
    transitionProperty: property,
    transitionDuration: `${durationMs}ms`,
    transitionDelay: `${delayMs}ms`,
    transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
  } as unknown as ViewStyle;
}

/** `open`, but still true while the slide that follows its end plays out. */
export function usePresentUntilClosed(
  open: boolean,
  { durationMs, delayMs }: SidebarSlide
) {
  const [isPresent, setIsPresent] = useState(open);
  useEffect(() => {
    if (open) {
      setIsPresent(true);
      return;
    }
    const timer = setTimeout(() => setIsPresent(false), delayMs + durationMs);
    return () => clearTimeout(timer);
  }, [delayMs, durationMs, open]);
  return open || isPresent;
}

/** Clipped, not hidden: focusing something inside can scroll a hidden overflow. */
export function slideWidth(slide: SidebarSlide) {
  return {
    overflow: 'clip',
    ...slideStyle('width', slide),
  } as unknown as ViewStyle;
}
