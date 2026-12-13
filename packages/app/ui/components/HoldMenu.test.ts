import { describe, expect, it, vi } from 'vitest';

vi.mock('@tloncorp/ui', () => ({}));
vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  StyleSheet: { create: (styles: unknown) => styles },
}));
vi.mock('react-native-safe-area-context', () => ({}));
vi.mock('tamagui', () => ({}));
vi.mock('../../hooks/useDarkMode', () => ({}));

import { getHoldMenuPosition } from './HoldMenu';

const base = {
  gap: 12,
  itemCount: 3,
  menuWidth: 250,
  window: { width: 402, height: 874 },
  insets: { top: 62, bottom: 34 },
};

describe('getHoldMenuPosition', () => {
  it('opens under a panel row, in from its right edge', () => {
    expect(
      getHoldMenuPosition({
        ...base,
        align: 'end',
        anchor: { x: 76, y: 306, width: 316, height: 44 },
      })
    ).toEqual({ left: 130, top: 362 });
  });

  it('stays on screen beside an edge', () => {
    expect(
      getHoldMenuPosition({
        ...base,
        align: 'center',
        anchor: { x: 18, y: 124, width: 120, height: 44 },
      }).left
    ).toBe(12);
  });

  it('opens above when there is no room below', () => {
    expect(
      getHoldMenuPosition({
        ...base,
        align: 'end',
        anchor: { x: 76, y: 760, width: 316, height: 44 },
      }).top
    ).toBe(760 - 12 - 146);
  });
});
