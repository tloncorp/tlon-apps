import { da, render } from '@urbit/aura';
import { test, expect, vi } from 'vitest';
import { fromSearchHit, searchIndex } from './searchApi';
import { scry } from './urbit';

vi.mock('./urbit', async () => ({
  ...(await vi.importActual<typeof import('./urbit')>('./urbit')),
  getDeskSupportsSearchState: () => true,
  scry: vi.fn(),
}));

const t = da.fromUnix(1700000000000);
const time = render('da', t);
const reply = render('da', t + 1n);
const fields = { title: '', snippet: 'hi', author: '~zod', time, context: '' };
test('request a small first page and continue at the actual number returned', async () => {
  const channel = { nest: 'chat/~zod/room', post: time, reply: null };
  const record = { doc: { ...fields, target: { channel } }, score: 2 };
  vi.mocked(scry)
    .mockResolvedValueOnce({ skip: 0, total: 3, hits: [record, record] })
    .mockResolvedValueOnce({ skip: 2, total: 3, hits: [record] });
  const page = await searchIndex('serch', 0, {}, 5);
  expect(page.next).toBe(2);
  expect((await searchIndex('serch', page.next, {}, 48)).next).toBeUndefined();
  expect(vi.mocked(scry).mock.calls.map(([call]) => call.path)).toEqual([
    expect.stringContaining('/v1/matches/all/all/all/all/0/5/'),
    expect.stringContaining('/v1/matches/all/all/all/all/2/48/'),
  ]);
});
test('keeps submillisecond parent and reply ids distinct', () => {
  const channel = { nest: 'chat/~zod/room', post: time, reply };
  const hit = fromSearchHit({
    doc: { ...fields, target: { channel } },
    score: 8,
  });
  expect(hit).toMatchObject({
    channelId: channel.nest,
    parentId: render('ud', t),
    id: render('ud', t + 1n),
    time: 1700000000000,
  });
});
test('preserves a DM reply parent author and a notebook target', () => {
  const chat = {
    whom: '0v1',
    id: { ship: '~bus', time },
    reply: { ship: '~zod', time: reply },
  };
  expect(
    fromSearchHit({ doc: { ...fields, target: { chat } }, score: 2 })
  ).toMatchObject({
    channelId: '0v1',
    parentAuthor: '~bus',
    parentId: render('ud', t),
  });
  expect(
    fromSearchHit({
      doc: { ...fields, target: { note: { book: '~bus/travel', id: 3 } } },
      score: 1,
    })
  ).toMatchObject({ channelId: 'notes/~bus/travel', id: 3 });
});
