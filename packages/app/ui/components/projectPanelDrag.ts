/** How far ahead a release looks, in seconds, so a flick carries through. */
const LOOKAHEAD = 0.15;

/**
 * Whether a panel let go at `progress` (0 closed, 1 open) ends up open.
 * `velocity` is in panel widths per second, positive toward open.
 */
export function shouldSettleOpen(progress: number, velocity: number) {
  'worklet';
  return progress + velocity * LOOKAHEAD > 0.5;
}
