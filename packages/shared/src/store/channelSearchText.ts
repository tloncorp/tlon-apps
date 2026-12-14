import { getTextContent } from '@tloncorp/api';

import type * as db from '../db';

type SearchPost = Pick<
  db.Post,
  'content' | 'textContent' | 'title' | 'description'
>;

// The channels agent searches each inline span in isolation. Fetch one
// bounded page of candidates, then check the phrase across span boundaries.
// Prefer the last word so a leading display name need not exist on the ship.
export function searchToken(query: string) {
  const words = query.split(/\s+/);
  return words.findLast((word) => !word.startsWith('@')) ?? query;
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
  const story = JSON.parse(post.content, (key, value) =>
    key === 'ship' && typeof value === 'string' && contacts.get(value)?.nickname
      ? '@' + contacts.get(value)?.nickname
      : value
  );
  return matches(getTextContent(story));
}
