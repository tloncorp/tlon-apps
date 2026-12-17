import { describe, expect, test } from 'vitest';

import {
  VENTER_MIN_GROUPS_VERSION,
  deskVersionSupportsVenter,
} from './venterSupport';

describe('deskVersionSupportsVenter', () => {
  test('supports the minimum release and anything above it', () => {
    expect(deskVersionSupportsVenter(VENTER_MIN_GROUPS_VERSION)).toBe(true);
    expect(deskVersionSupportsVenter('12.6.1')).toBe(true);
    expect(deskVersionSupportsVenter('13.0.0')).toBe(true);
  });

  test('rejects versions below the minimum release', () => {
    expect(deskVersionSupportsVenter('12.5.0')).toBe(false);
    expect(deskVersionSupportsVenter('12.5.9')).toBe(false);
    expect(deskVersionSupportsVenter('11.4.0')).toBe(false);
  });

  test('rejects a version it cannot fully parse rather than guessing', () => {
    expect(deskVersionSupportsVenter('12.6.0 dirty')).toBe(false);
    expect(deskVersionSupportsVenter('12.6')).toBe(false);
    expect(deskVersionSupportsVenter('')).toBe(false);
    expect(deskVersionSupportsVenter(null)).toBe(false);
    expect(deskVersionSupportsVenter(undefined)).toBe(false);
  });
});
