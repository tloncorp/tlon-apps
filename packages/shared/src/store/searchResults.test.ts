import { expect, test } from 'vitest';
import { resolveSearchMentions, searchTerms } from './searchResults';
import { deskVersionSupportsSearch } from '../logic/searchSupport';

test('only resolves unique, explicit nicknames', () => {
  const person = { id: '~zod', name: 'Bill', blocked: false };
  const { query, phrase } = searchTerms('  "@Bill   M20"');
  expect(phrase).toBe(true);
  expect(resolveSearchMentions(query, [person]).lookup).toBe('~zod m20');
  expect(
    resolveSearchMentions(query, [person, { ...person, id: '~ten' }]).lookup
  ).toBe(query);
  expect(resolveSearchMentions('bill m20', [person]).lookup).toBe('bill m20');
});

test('matches the longest complete @name and leaves the rest of a phrase intact', () => {
  const people = [
    { id: '~ten', name: 'Astra', blocked: false },
    { id: '~zod', name: 'Astra   Moon', blocked: false },
  ];
  const { query } = searchTerms('"ask @ASTRA  Moon and @Astra today"');
  expect(resolveSearchMentions(query, people).lookup).toBe(
    'ask ~zod and ~ten today'
  );
  expect(resolveSearchMentions('@astra moonlight', people).lookup).toBe(
    '~ten moonlight'
  );
  expect(
    resolveSearchMentions('astra moon mail@astra moon', people).lookup
  ).toBe('astra moon mail@astra moon');
});

test('a shared full name never falls back to a shorter nickname', () => {
  const people = [
    { id: '~zod', name: 'Astra Moon', blocked: false },
    { id: '~ten', name: 'Astra', blocked: false },
    { id: '~bus', name: 'astra moon', blocked: false },
  ];
  expect(resolveSearchMentions('@astra moon', people).lookup).toBe(
    '@astra moon'
  );
  people[2].blocked = true;
  expect(resolveSearchMentions('@astra moon', people).lookup).toBe('~zod');
});

test('old and unknown desks use cached content only', () => {
  for (const v of [null, undefined, '', 'invalid', '12.6.0'])
    expect(deskVersionSupportsSearch(v)).toBe(false);
  expect(deskVersionSupportsSearch('12.7.0')).toBe(true);
});
