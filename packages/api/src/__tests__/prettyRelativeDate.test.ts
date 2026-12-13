import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makePrettyRelativeDate } from '../lib/utils';

describe('makePrettyRelativeDate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 1, 9, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('names the last three calendar days, then shows an Urbit-style date', () => {
    expect(makePrettyRelativeDate(new Date(2026, 11, 1, 0, 5))).toBe('Today');
    expect(makePrettyRelativeDate(new Date(2026, 10, 30, 23, 55))).toBe(
      'Yesterday'
    );
    expect(makePrettyRelativeDate(new Date(2026, 10, 29, 0, 1))).toBe(
      '2 days ago'
    );
    expect(makePrettyRelativeDate(new Date(2026, 10, 28, 23, 59))).toBe(
      '~2026.11.28'
    );
    expect(makePrettyRelativeDate(new Date(2026, 0, 5, 12, 0))).toBe(
      '~2026.1.5'
    );
  });
});
