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

// How quickly the panel settles: about 310 ms for a tap, under 200 for a hard
// flick.
const SETTLE_RATE = 26;
const SETTLE_RATE_PER_SPEED = 2.5;
const MAX_SETTLE_RATE = 40;

/**
 * The spring that carries a panel on from `velocity`, in panel widths per
 * second: stiffer the faster it was flicked, and never past the end. It takes
 * no `duration`, for which Reanimated softens the spring as the speed goes up,
 * so that a flick takes as long as a tap.
 */
export function settleSpring(velocity: number) {
  'worklet';
  const rate = Math.min(
    MAX_SETTLE_RATE,
    SETTLE_RATE + Math.abs(velocity) * SETTLE_RATE_PER_SPEED
  );
  return {
    mass: 1,
    stiffness: rate * rate,
    // Critically damped: as quick as it gets without a bounce.
    damping: 2 * rate,
    overshootClamping: true,
    velocity,
  };
}
