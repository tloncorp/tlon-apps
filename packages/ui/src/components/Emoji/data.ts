import { createDevLogger } from '@tloncorp/shared';
import { useMemo } from 'react';

import { glyphs, useEmojiSearch } from './pickerData';

const logger = createDevLogger('EmojiData', false);

function orderedShortcodes() {
  const keys = Object.keys(glyphs);
  // handle exceptions in the default ordering
  const [hundredEmoji, countingEmoj] = keys.splice(0, 2);

  const boomIndex = keys.indexOf('boom');
  if (boomIndex !== -1) {
    keys.splice(boomIndex + 1, 0, hundredEmoji);
  }

  const abcdIndex = keys.indexOf('abcd');
  if (abcdIndex !== -1) {
    keys.splice(abcdIndex + 1, 0, countingEmoj);
  }

  return Object.freeze(keys);
}

export const ALL_EMOJIS = orderedShortcodes();

export function usePreloadedEmojis(
  { open, query } = { open: false, query: '' }
) {
  const search = useEmojiSearch(open);
  return useMemo(
    () => (query ? search(query, ALL_EMOJIS) : ALL_EMOJIS),
    [query, search]
  );
}

export function getNativeEmoji(input: string): string | undefined {
  try {
    // if it's a shortcode, transform it to a native emoji
    const sanitizedShortcode = input.replace(/^:|:$/g, '');
    const shortcodeEmoji = glyphs[sanitizedShortcode];
    if (typeof shortcodeEmoji === 'string') {
      return shortcodeEmoji;
    }

    // If input looks like a shortcode but wasn't found, return undefined
    if (input.includes(':') || /^[a-zA-Z0-9_+-]+$/.test(input)) {
      return undefined;
    }

    // otherwise just make sure it's vaguely "emoji shaped" (i.e. not long
    // text). ZWJ sequences like \ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67\u200d\ud83d\udc66 are one emoji spread over many code
    // points, so measure each joined segment rather than the whole string \u2014
    // counting the whole thing rejects them as if they were a sentence.
    const segments = input
      .split(/[\ufe00-\ufe0f]/)
      .join('')
      .split('\u200d');
    const conservativeEmojiMaxLength = 4;
    const conservativeMaxJoinedSegments = 5;
    if (
      segments.length > conservativeMaxJoinedSegments ||
      segments.some(
        (segment) => Array.from(segment).length > conservativeEmojiMaxLength
      )
    ) {
      return undefined;
    }
    return input;
  } catch (e) {
    logger.trackError('Error parsing emoji shortcode', {
      input,
      error: e.toString(),
    });
    return undefined;
  }
}
