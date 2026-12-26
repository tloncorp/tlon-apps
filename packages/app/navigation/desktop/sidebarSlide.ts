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

/** Whether a sidebar still has something to draw: until it has slid closed. */
export function useMountedUntilClosed(
  open: boolean,
  { durationMs, delayMs }: SidebarSlide
) {
  const [isMounted, setIsMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setIsMounted(true);
      return;
    }
    const timer = setTimeout(() => setIsMounted(false), delayMs + durationMs);
    return () => clearTimeout(timer);
  }, [delayMs, durationMs, open]);
  return open || isMounted;
}
