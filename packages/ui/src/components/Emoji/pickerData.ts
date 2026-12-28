import { searchEmojis } from './emojiSearch';
import { searchTerms } from './searchTerms';

export const glyphs = Object.fromEntries(
  Object.entries(searchTerms).map(([id, emoji]) => [id, emoji.skins[0].native])
);

export function useEmojiSearch(_open: boolean) {
  return searchEmojis;
}
