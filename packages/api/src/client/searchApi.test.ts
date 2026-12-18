import { da, render } from '@urbit/aura';
import { afterEach, expect, test } from 'vitest';
import { Urbit } from '../http-api';
import { fromSearchHit, getSearchIndexStatus, searchIndex } from './searchApi';
import { setClientResolver } from './urbit';

const t = da.fromUnix(1700000000000);
const time = render('da', t);
const reply = render('da', t + 1n);
const fields = { title: '', snippet: 'hi', author: '~zod', time, context: '' };
afterEach(() => setClientResolver(null));

function captureRequests(pages: unknown[]) {
  const calls: { url: string; encoding: string | null }[] = [];
  const client = new Urbit(
    'http://example.test',
    undefined,
    'groups',
    async (url, init) => {
      calls.push({
        url: String(url),
        encoding: new Headers(init?.headers).get('Accept-Encoding'),
      });
      return new Response(JSON.stringify(pages.shift()));
    }
  );
  setClientResolver(() => client);
  return calls;
}

test('request a small first page and continue at the actual number returned', async () => {
  const channel = { nest: 'chat/~zod/room', post: time, reply: null };
  const record = { doc: { ...fields, target: { channel } }, score: 2 };
  const calls = captureRequests([
    { skip: 0, total: 3, hits: [record, record] },
    { skip: 2, total: 3, hits: [record] },
  ]);
  const page = await searchIndex('serch', 0, {}, 5);
  expect(page.next).toBe(2);
  expect((await searchIndex('serch', page.next, {}, 48)).next).toBeUndefined();
  expect(calls.map((call) => call.url)).toEqual([
    expect.stringContaining('/v1/matches/all/all/all/all/0/5/'),
    expect.stringContaining('/v1/matches/all/all/all/all/2/48/'),
  ]);
  expect(calls.map((call) => call.encoding)).toEqual(['identity', null]);
});
test.each([
  ['some Chars!', '~~some.~43.hars~21.'],
  ['café 春 🐈', '~~caf~e9..~6625..~1f408.'],
])(
  'sends the complete search text %s as a URL-safe cord',
  async (query, encoded) => {
    const calls = captureRequests([{ skip: 0, total: 0, hits: [] }]);
    await searchIndex(query, 0);
    expect(calls[0].url).toContain('/' + encoded + '.json');
  }
);

test('only small first pages opt out of compression outside the browser', async () => {
  const page = { skip: 0, total: 0, hits: [] };
  const calls = captureRequests([page, page, page, page, { pending: 0 }]);
  await searchIndex('serch', 0, {}, 1);
  await searchIndex('serch', 0, {}, 6);
  await searchIndex('serch', 5, {}, 5);
  await searchIndex('serch');
  await getSearchIndexStatus();
  expect(calls.map((c) => c.encoding)).toEqual([
    'identity',
    null,
    null,
    null,
    null,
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
