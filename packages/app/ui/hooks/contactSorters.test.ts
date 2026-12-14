import { expect, test, vi } from 'vitest';

import { sortContacts } from './contactSorters';

vi.mock('@tloncorp/ui', () => ({}));
vi.mock('@tloncorp/shared/db', () => ({}));
vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({}),
  logSyncDuration: (_name: string, _logger: unknown, run: () => unknown) =>
    run(),
}));

test('contacts sort by nickname kind and spelling, preserving ties and cached order', () => {
  const contacts = Object.freeze([
    { id: '~bus' },
    { id: '~ten', nickname: ' ~nec ' },
    { id: '~bud', nickname: 'Zoe' },
    { id: '~zod', nickname: 'A-li' },
    { id: '~mug', nickname: 'Ali' },
    { id: '~nec', nickname: null },
  ]);
  expect(sortContacts(contacts).map((c) => c.id)).toEqual([
    '~zod',
    '~mug',
    '~bud',
    '~ten',
    '~bus',
    '~nec',
  ]);
});
