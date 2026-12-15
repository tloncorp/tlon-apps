import { getTextContent } from '@tloncorp/api';

import type * as db from '../db';

type SearchPost = Pick<
  db.Post,
  'content' | 'textContent' | 'title' | 'description'
>;

// The ship matches one inline span at a time and stores mentions as
// ship IDs. Look for a word outside a trailing display name, then verify
// the whole phrase locally. Keep one search cursor per query.
export function searchToken(
  query: string,
  contacts?: readonly Pick<db.Contact, 'nickname'>[] | null
) {
  const words = query.trim().split(/\s+/);
  if (words.length < 2) return query;
  const phrase = normalize(query);
  let end = words.length;
  for (const { nickname } of contacts ?? []) {
    if (!nickname) continue;
    const name = normalize(nickname);
    if (phrase.endsWith(' ' + name) || phrase.endsWith(' @' + name)) {
      end = Math.min(end, words.length - name.split(' ').length);
    }
  }
  return words.slice(0, end).findLast((word) => !word.startsWith('@')) ?? query;
}

function normalize(text: string) {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function mentionedContacts(post: SearchPost) {
  if (typeof post.content !== 'string' || !post.content.includes('"ship"'))
    return [];
  const ids: string[] = [];
  JSON.parse(post.content, (key, value) => {
    if (key === 'ship' && typeof value === 'string') ids.push(value);
    return value;
  });
  return ids;
}

export function matchesPhrase(
  post: SearchPost,
  query: string,
  contacts: ReadonlyMap<string, Pick<db.Contact, 'nickname'>>
) {
  const phrase = normalize(query);
  const matches = (text: string | null | undefined) =>
    !!text && normalize(text).includes(phrase);
  if ([post.textContent, post.title, post.description].some(matches))
    return true;
  if (typeof post.content !== 'string' || !post.content.includes('"ship"'))
    return false;
  // Substitute only structured mentions. Leave literal ship names untouched.
  const story = JSON.parse(post.content, (key, value) => {
    if (key !== 'ship' || typeof value !== 'string') return value;
    const nickname = contacts.get(value)?.nickname;
    if (!nickname) return value;
    return phrase.includes('@' + normalize(nickname))
      ? '@' + nickname
      : nickname;
  });
  return matches(getTextContent(story));
}
