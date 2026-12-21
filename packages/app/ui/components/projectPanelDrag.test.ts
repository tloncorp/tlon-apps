import { describe, expect, it } from 'vitest';

import { settleSpring, shouldSettleOpen } from './projectPanelDrag';

describe('shouldSettleOpen', () => {
  it.each([
    ['let go short of halfway', 0.4, 0, false],
    ['let go past halfway', 0.6, 0, true],
    ['flicked open from a short pull', 0.15, 3, true],
    ['flicked shut from nearly open', 0.85, -3, false],
    ['pulled most of the way, then drifting back', 0.9, -0.5, true],
  ])('%s', (_, progress, velocity, open) => {
    expect(shouldSettleOpen(progress, velocity)).toBe(open);
  });
});

describe('settleSpring', () => {
  it('is stiffer the faster the flick, either way, up to a limit', () => {
    const stiffness = (velocity: number) => settleSpring(velocity).stiffness;
    expect(stiffness(3)).toBeGreaterThan(stiffness(0));
    expect(stiffness(-3)).toBe(stiffness(3));
    expect(stiffness(50)).toBe(stiffness(20));
  });

  it('never bounces', () => {
    for (const velocity of [0, 3, -8]) {
      const { mass, stiffness, damping } = settleSpring(velocity);
      expect(damping / (2 * Math.sqrt(stiffness * mass))).toBeCloseTo(1);
    }
  });
});
