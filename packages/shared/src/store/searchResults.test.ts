import { expect, test } from 'vitest';
import { resolveSearchMentions, searchTerms } from './searchResults';
import { deskVersionSupportsSearch } from '../logic/searchSupport';

test('only resolves unique, explicit nicknames', () => {
  const person = { id: '~zod', name: 'Bill', blocked: false };
  const { query, phrase } = searchTerms('  "@Bill   M20"');
  expect(phrase).toBe(true);
  expect(resolveSearchMentions(query, [person])).toBe('~zod m20');
  expect(
    resolveSearchMentions(query, [person, { ...person, id: '~ten' }])
  ).toBe(query);
  expect(resolveSearchMentions('bill m20', [person])).toBe('bill m20');
});

test('old and unknown desks use cached content only', () => {
  for (const v of [null, undefined, '', 'invalid', '12.6.0'])
    expect(deskVersionSupportsSearch(v)).toBe(false);
  expect(deskVersionSupportsSearch('12.7.0')).toBe(true);
});
