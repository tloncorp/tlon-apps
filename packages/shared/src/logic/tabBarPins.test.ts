import { describe, expect, test } from 'vitest';

import {
  TabBarFullError,
  getTabBarPinSlots,
  isGroupTabBarPin,
  withTabBarPin,
  withoutTabBarPin,
} from './tabBarPins';

describe('tab bar pins', () => {
  test('the bot tab takes a slot', () => {
    expect(getTabBarPinSlots(true)).toBe(1);
    expect(getTabBarPinSlots(false)).toBe(2);
  });

  test('tells groups from channels', () => {
    expect(isGroupTabBarPin('~zod/kitchen')).toBe(true);
    expect(isGroupTabBarPin('chat/~zod/general')).toBe(false);
  });

  test('pins to the end, once', () => {
    expect(withTabBarPin(['a'], 'b', 2)).toEqual(['a', 'b']);
    expect(withTabBarPin(['a', 'b'], 'a', 2)).toEqual(['b', 'a']);
  });

  test('a full bar needs a pin to replace', () => {
    expect(() => withTabBarPin(['a', 'b'], 'c', 2)).toThrow(TabBarFullError);
    expect(withTabBarPin(['a', 'b'], 'c', 2, 'a')).toEqual(['c', 'b']);
  });

  test('keeps pins past the shown slots', () => {
    expect(withTabBarPin(['a', 'b', 'c'], 'd', 2, 'b')).toEqual([
      'a',
      'd',
      'c',
    ]);
    expect(withTabBarPin(['a', 'b'], 'c', 1, 'a')).toEqual(['c', 'b']);
    expect(withoutTabBarPin(['a', 'b'], 'a')).toEqual(['b']);
  });

  test('a hidden pin moves into a free slot', () => {
    expect(withTabBarPin(['a', 'b', 'c'], 'c', 3)).toEqual(['a', 'b', 'c']);
    expect(withTabBarPin(['a', 'b'], 'b', 1, 'a')).toEqual(['b']);
  });

  test('unpins', () => {
    expect(withoutTabBarPin(['a', 'b'], 'a')).toEqual(['b']);
  });
});
