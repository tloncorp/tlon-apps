import { describe, expect, it } from 'vitest';

import { shouldSettleOpen } from './projectPanelDrag';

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
