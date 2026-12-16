import { beforeEach, expect, test, vi } from 'vitest';

import type * as ub from '../urbit';
import { getStretchesFeed, subscribeToStretches } from './stretchesApi';
import { scry, setDeskSupportsStretches, subscribe } from './urbit';

vi.mock('./urbit', async () => {
  const actual = await vi.importActual<typeof import('./urbit')>('./urbit');
  return { ...actual, scry: vi.fn(), subscribe: vi.fn() };
});

const FIRST = '170.141.184.508.297.921.000.000.000.000.000.000.000';
const LAST = '170.141.184.508.297.922.000.000.000.000.000.000.000';

const stretch: ub.Stretch = {
  stream: { channel: 'chat/~zod/contractors', parent: null },
  group: '~zod/kitchen',
  first: { id: `~ten/${FIRST}`, time: FIRST },
  last: { id: `~bus/${LAST}`, time: LAST },
  count: 9,
  authors: ['~bus', '~ten'],
  start: '~2026.12.9..16.09.24',
  end: '~2026.12.9..16.17.24',
  preview: [{ inline: ['see you there'] }],
};

beforeEach(() => {
  vi.mocked(scry).mockReset();
  vi.mocked(subscribe).mockReset();
  setDeskSupportsStretches(true);
});

test('reads a feed page into items', async () => {
  vi.mocked(scry).mockResolvedValueOnce([
    { at: '~2026.12.9..16.32.24', item: { stretch } },
    {
      at: '~2026.12.9..16.44.24',
      item: {
        mention: {
          key: { id: `~ten/${LAST}`, time: LAST },
          stream: { channel: 'chat/~zod/appliances', parent: null },
          group: '~zod/kitchen',
          content: [{ inline: ['hi'] }],
        },
      },
    },
  ] satisfies ub.StretchesFiled);

  const items = await getStretchesFeed('~zod/kitchen', {
    count: 20,
    before: Date.UTC(2026, 11, 10),
  });

  expect(vi.mocked(scry).mock.calls[0][0]).toMatchObject({
    app: 'stretches',
    path: '/v1/feed/~zod/kitchen/20/~2026.12.10',
  });
  expect(items[0]).toMatchObject({
    isMention: false,
    groupId: '~zod/kitchen',
    channelId: 'chat/~zod/contractors',
    parentId: null,
    count: 9,
    authorIds: ['~bus', '~ten'],
    at: Date.UTC(2026, 11, 9, 16, 32, 24),
    firstAt: Date.UTC(2026, 11, 9, 16, 9, 24),
    lastAt: Date.UTC(2026, 11, 9, 16, 17, 24),
    previewText: 'see you there',
  });
  expect(items[1]).toMatchObject({
    isMention: true,
    count: 1,
    authorIds: ['~ten'],
    previewText: 'hi',
  });
});

test('refuses to read a desk without %stretches', async () => {
  setDeskSupportsStretches(false);
  await expect(
    getStretchesFeed('~zod/kitchen', { count: 20, before: 0 })
  ).rejects.toThrow('deskSupportsStretches is off');
  expect(scry).not.toHaveBeenCalled();
});

test('an open stretch and a ready arrive as events', async () => {
  const events: unknown[] = [];
  vi.mocked(subscribe).mockImplementationOnce(async (_endpoint, onUpdate) => {
    const send = onUpdate as (update: ub.StretchesUpdate) => void;
    send({ open: { at: '~2026.12.9..16.32.24', stretch } });
    send({ ready: null });
    return 1;
  });
  await subscribeToStretches((event) => events.push(event));
  expect(events).toMatchObject([
    { type: 'item', item: { count: 9, isMention: false } },
    { type: 'ready' },
  ]);
});
