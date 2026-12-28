import { describe, expect, test } from 'vitest';

import { ALL_EMOJIS, getNativeEmoji } from './data';
import { searchEmojis } from './emojiSearch';

describe('getNativeEmoji', () => {
  test('resolves shortcodes to native glyphs', () => {
    expect(getNativeEmoji('+1')).toBe('👍');
    expect(getNativeEmoji(':heart:')).toBe('❤️');
  });

  test('rejects unknown shortcodes', () => {
    expect(getNativeEmoji('not_an_emoji')).toBeUndefined();
    expect(getNativeEmoji(':nope:')).toBeUndefined();
  });

  test('passes through simple native glyphs', () => {
    expect(getNativeEmoji('👍')).toBe('👍');
    expect(getNativeEmoji('❤️')).toBe('❤️');
    expect(getNativeEmoji('👍🏽')).toBe('👍🏽');
  });

  test('passes through ZWJ sequences', () => {
    // Regression: these are one emoji spread over many code points, and
    // measuring the whole string rejected them as if they were text.
    expect(getNativeEmoji('👨‍👩‍👧‍👦')).toBe('👨‍👩‍👧‍👦');
    expect(getNativeEmoji('❤️‍🔥')).toBe('❤️‍🔥');
    expect(getNativeEmoji('🏳️‍🌈')).toBe('🏳️‍🌈');
    expect(getNativeEmoji('👨🏽‍💻')).toBe('👨🏽‍💻');
  });

  test('still rejects prose', () => {
    expect(getNativeEmoji('this is a whole sentence')).toBeUndefined();
    expect(getNativeEmoji('👍 and some trailing words')).toBeUndefined();
  });
});

test('the picker keeps numeric shortcodes in their usual positions', () => {
  expect(ALL_EMOJIS[0]).toBe('grinning');
  expect(ALL_EMOJIS[ALL_EMOJIS.indexOf('boom') + 1]).toBe('100');
  expect(ALL_EMOJIS[ALL_EMOJIS.indexOf('abcd') + 1]).toBe('1234');
});

test('emoji search resolves shortcodes and keywords after loading the picker', () => {
  expect(searchEmojis('rocket', ALL_EMOJIS)).toContain('rocket');
  expect(searchEmojis('thumb', ALL_EMOJIS)).toContain('+1');
});
