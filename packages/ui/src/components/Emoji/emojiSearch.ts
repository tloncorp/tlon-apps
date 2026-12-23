import Fuse from 'fuse.js';

import { searchTerms } from './searchTerms';

type Emoji = { id: string; name: string; keywords: string[] };

const emojiSearchOptions = {
  keys: [
    { name: 'id', weight: 1 },
    { name: 'name', weight: 2 },
    { name: 'keywords', weight: 1.5 },
  ],
  threshold: 0.2,
};

// Defer indexing until the user types, even if they have opened the picker.
let fuse: Fuse<Emoji> | undefined;

export function searchEmojis(query: string, ids: readonly string[]): string[] {
  fuse ??= new Fuse(
    ids.map((id) => ({
      id,
      name: searchTerms[id].name,
      keywords: searchTerms[id].keywords,
    })),
    emojiSearchOptions
  );
  return fuse.search(query).map(({ item }) => item.id);
}
