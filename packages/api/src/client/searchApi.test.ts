import { da, render } from '@urbit/aura';
import { test, expect } from 'vitest';
import { fromSearchHit } from './searchApi';

const t = da.fromUnix(1700000000000);
const time = render('da', t);
const reply = render('da', t + 1n);
const fields = { title: '', snippet: 'hi', author: '~zod', time, context: '' };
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
