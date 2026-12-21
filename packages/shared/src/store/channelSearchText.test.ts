import { getTextContent } from '@tloncorp/api';
import { expect, test } from 'vitest';

import {
  matchesPhrase,
  mentionedContacts,
  searchToken,
} from './channelSearchText';

const contacts = new Map([['~zod', { nickname: 'bill' }]]);
function fromStory(story: NonNullable<Parameters<typeof getTextContent>[0]>) {
  return {
    content: JSON.stringify(story),
    textContent: getTextContent(story),
    title: null,
    description: null,
  };
}

test('checks a whole phrase across inline style boundaries', () => {
  const post = fromStory([{ inline: ['Apricot ', { bold: ['lantern'] }] }]);
  expect(searchToken('apricot lantern')).toBe('lantern');
  expect(matchesPhrase(post, 'apricot lantern', contacts)).toBe(true);
  expect(matchesPhrase(post, 'pear lantern', contacts)).toBe(false);
});
test('matches display names and original IDs for native mentions', () => {
  const post = fromStory([{ inline: [{ ship: '~zod' }, ' M20-received'] }]);
  expect(searchToken('bill M20')).toBe('M20');
  expect(mentionedContacts(post)).toEqual(['~zod']);
  for (const q of ['bill M20', '@bill M20', '~zod M20'])
    expect(matchesPhrase(post, q, contacts)).toBe(true);
  expect(matchesPhrase(post, 'bill M20', new Map())).toBe(false);
});
test('does not rewrite literal IDs or unrelated hits', () => {
  expect(searchToken('M20')).toBe('M20');
  expect(searchToken('hello @bill')).toBe('hello');
  const post = fromStory([{ inline: ['~zod M20'] }]);
  expect(mentionedContacts(post)).toEqual([]);
  expect(matchesPhrase(post, 'bill M20', contacts)).toBe(false);
});

test.each(['Astra', 'Astra Moon'])(
  'finds a visible trailing mention named %s across styled spans',
  (nickname) => {
    const people = new Map([['~zod', { nickname }]]);
    const post = fromStory([
      { inline: [{ bold: ['bright'] }, ' violet ', { ship: '~zod' }, ' fin.'] },
    ]);
    for (const name of [nickname, '@' + nickname, nickname.toUpperCase()]) {
      const phrase = 'bright violet ' + name;
      expect(searchToken(phrase, [...people.values()])).toBe('violet');
      expect(matchesPhrase(post, phrase, people)).toBe(true);
      expect(matchesPhrase(post, phrase + ' fin', people)).toBe(true);
      expect(matchesPhrase(post, 'dark violet ' + name, people)).toBe(false);
    }
    expect(matchesPhrase(post, 'violet ~zod', people)).toBe(true);
    expect(searchToken('bright violet', [...people.values()])).toBe('violet');
  }
);
