import { createDevLogger } from '@tloncorp/shared';
import { useEffect, useState } from 'react';

// Vite extracts the default glyphs so reactions never wait on search.
declare const __TLON_EMOJI_GLYPHS__: Record<string, string>;
export const glyphs = __TLON_EMOJI_GLYPHS__;

const logger = createDevLogger('EmojiSearch', false);
const loadSearch = () => import('./emojiSearch');
type Search = Awaited<ReturnType<typeof loadSearch>>['searchEmojis'];

function matchShortcode(query: string, ids: readonly string[]) {
  const term = query.toLowerCase();
  return ids.filter((id) => id.includes(term));
}

export function useEmojiSearch(open: boolean) {
  const [search, setSearch] = useState<Search>();

  // Closed sheets mount with the reaction toolbar. Only an open picker needs
  // keywords, and the grid and shortcode matches work while they load.
  useEffect(() => {
    if (!open || search) return;
    let active = true;
    loadSearch().then(
      ({ searchEmojis }) => {
        if (active) setSearch(() => searchEmojis);
      },
      (error) => logger.trackError('Could not load emoji search', { error })
    );
    return () => {
      active = false;
    };
  }, [open, search]);

  return search ?? matchShortcode;
}
