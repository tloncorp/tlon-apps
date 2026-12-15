import { describe, expect, test } from 'vitest';

import type * as db from '@tloncorp/api/types/models';
import {
  MAX_PROJECT_PINS,
  ProjectPinLimitError,
  getProjectAutoPins,
  getProjectBarChannels,
  getProjectNavSections,
  getProjectUnreads,
  getProjectMainChat,
  getProjectPinnedChannels,
  withMainChat,
  withProjectPin,
  withProjectPinFirst,
  withProjectPins,
  withoutProjectPin,
} from './projectWorkspace';

const channel = (id: string, type: db.ChannelType = 'chat') =>
  ({ id, type }) as db.Channel;

const main = channel('chat/~zod/main');
const talk = channel('chat/~zod/talk');
const notes = channel('notes/~zod/quotes', 'notes');
const photos = channel('heap/~zod/photos', 'gallery');

function project(
  config: Record<string, unknown>,
  channels: db.Channel[],
  order?: string[]
) {
  return {
    blob: JSON.stringify({ version: 2, ...config }),
    channels,
    navSections: order
      ? [
          {
            channels: order.map((channelId, channelIndex) => ({
              channelId,
              channelIndex,
            })),
          },
        ]
      : [],
  } as unknown as db.Group;
}

describe('getProjectMainChat', () => {
  test('is the first chat of a group without a config', () => {
    expect(getProjectMainChat(null)).toBeNull();
    expect(
      getProjectMainChat({
        blob: null,
        channels: [notes, main],
        navSections: [],
      })?.id
    ).toBe(main.id);
  });

  test('is the chat an admin set', () => {
    expect(
      getProjectMainChat(project({ mainChat: talk.id }, [main, talk]))?.id
    ).toBe(talk.id);
  });

  test('falls back to the first chat in the listed order', () => {
    const group = project(
      { mainChat: 'chat/~zod/deleted' },
      [main, notes, talk],
      [notes.id, talk.id, main.id]
    );
    expect(getProjectMainChat(group)?.id).toBe(talk.id);
  });

  test('falls back to the oldest chat, not the first listed', () => {
    const older = { ...talk, addedToGroupAt: 1000 };
    const newer = { ...main, addedToGroupAt: 2000 };
    const making = channel('chat/~zod/making');
    const group = project(
      {},
      [newer, older, making],
      [making.id, newer.id, older.id]
    );
    expect(getProjectMainChat(group)?.id).toBe(older.id);
  });

  test('never falls back to a channel that is not a chat', () => {
    expect(getProjectMainChat(project({}, [notes, photos]))).toBeNull();
    expect(
      getProjectMainChat(project({ mainChat: notes.id }, [notes]))
    ).toBeNull();
  });
});

describe('getProjectPinnedChannels', () => {
  test('keeps the stored order and skips what the user cannot open', () => {
    const group = project(
      {
        mainChat: main.id,
        pins: [photos.id, 'notes/~zod/gone', main.id, talk.id],
      },
      [main, talk, photos]
    );
    expect(getProjectPinnedChannels(group).map(({ id }) => id)).toEqual([
      photos.id,
      talk.id,
    ]);
  });

  test('is empty for a group without a config', () => {
    expect(
      getProjectPinnedChannels({
        blob: null,
        channels: [main],
        navSections: [],
      })
    ).toEqual([]);
  });
});

test('an unread on a channel off the bar still counts', () => {
  const unread = (one: db.Channel, notify = false) =>
    ({ ...one, unread: { count: 2, notify } }) as db.Channel;
  const fourth = channel('chat/~zod/fourth');
  const shown = [talk.id, notes.id, photos.id];

  expect(
    getProjectUnreads({ channels: [main, unread(talk), fourth] }, shown)
  ).toBe(null);
  expect(
    getProjectUnreads({ channels: [main, talk, unread(fourth)] }, shown)
  ).toBe('quiet');
  expect(
    getProjectUnreads(
      { channels: [main, unread(main), unread(fourth, true)] },
      shown
    )
  ).toBe('notify');
});

test('the bar holds at most eight picked channels', () => {
  const many = Array.from({ length: 12 }, (_, index) =>
    channel(`chat/~zod/c${index}`)
  );
  const group = project({}, [main, ...many]);
  expect(
    getProjectBarChannels(
      group,
      many.map(({ id }) => id)
    )
  ).toHaveLength(MAX_PROJECT_PINS);
});

describe('auto pins', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = 100 * day;
  const made = (one: db.Channel, daysAgo: number, lastPostAt = 0) =>
    ({ ...one, addedToGroupAt: now - daysAgo * day, lastPostAt }) as db.Channel;
  const muted = {
    ...made(channel('chat/~zod/muted'), 1, now),
    volumeSettings: {
      itemId: 'chat/~zod/muted',
      itemType: 'channel',
      level: 'hush',
    },
  } as db.Channel;

  test('new channels first, then the most recently active', () => {
    const group = project({ mainChat: main.id, pins: [photos.id] }, [
      made(main, 30, now),
      made(talk, 20, 5),
      made(notes, 2),
      made(photos, 1),
      made(channel('chat/~zod/newer'), 1),
      made(channel('chat/~zod/busy'), 40, 50),
      muted,
    ]);
    expect(getProjectAutoPins(group, now)).toEqual([
      photos.id,
      'chat/~zod/newer',
      notes.id,
      'chat/~zod/busy',
      talk.id,
    ]);
  });

  test('a chat made the main chat since leaves the bar', () => {
    const group = project({ mainChat: talk.id }, [main, talk, notes]);
    expect(
      getProjectBarChannels(group, [talk.id, notes.id]).map(({ id }) => id)
    ).toEqual([notes.id]);
  });

  test('pins replace what was picked', () => {
    const group = project({ pins: [notes.id] }, [main, talk, notes, photos]);
    expect(
      getProjectBarChannels(group, [photos.id, talk.id]).map(({ id }) => id)
    ).toEqual([notes.id]);
  });

  test('without pins the bar keeps what was picked that still exists', () => {
    const group = project({}, [main, talk, notes, photos]);
    expect(
      getProjectBarChannels(group, [notes.id, talk.id, 'chat/~zod/gone']).map(
        ({ id }) => id
      )
    ).toEqual([notes.id, talk.id]);
  });
});

describe('getProjectNavSections', () => {
  const at = (one: db.Channel, lastPostAt: number) =>
    ({ ...one, lastPostAt }) as db.Channel;

  test('lists the rest by recency, unreads included', () => {
    const recentNotes = {
      ...notes,
      unread: { updatedAt: 30 },
    } as unknown as db.Channel;
    const group = project({ mainChat: main.id }, [
      at(talk, 10),
      at(main, 99),
      recentNotes,
      at(photos, 20),
    ]);
    const { mainChat, sections } = getProjectNavSections(group, 'recency');
    expect(mainChat?.id).toBe(main.id);
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe('');
    expect(sections[0].channels.map(({ id }) => id)).toEqual([
      notes.id,
      photos.id,
      talk.id,
    ]);
  });

  test('keeps the workspace sections when arranged', () => {
    const group = {
      ...project({ mainChat: main.id }, [photos, talk, main, notes]),
      navSections: [
        {
          id: 'work',
          title: 'Work',
          channels: [
            { channelId: photos.id, channelIndex: 1 },
            { channelId: main.id, channelIndex: 0 },
            { channelId: talk.id, channelIndex: 0 },
          ],
        },
      ],
    } as unknown as db.Group;
    const { sections } = getProjectNavSections(group, 'arranged');
    expect(
      sections.map(({ title, channels }) => [title, channels.map((c) => c.id)])
    ).toEqual([
      ['Work', [talk.id, photos.id]],
      ['All channels', [notes.id]],
    ]);
  });

  test('a group with only its main chat has no sections', () => {
    expect(
      getProjectNavSections(project({}, [main]), 'recency').sections
    ).toEqual([]);
  });
});

describe('config updates', () => {
  const config = { version: 2 as const, instructions: 'Be brief.' };

  test('keep the rest of the document', () => {
    expect(withMainChat(config, main.id)).toEqual({
      ...config,
      mainChat: main.id,
    });
    expect(withProjectPin(config, talk.id)).toEqual({
      ...config,
      pins: [talk.id],
    });
  });

  test('pinning twice moves the pin to the end', () => {
    const pinned = withProjectPin(
      { ...config, pins: [talk.id, notes.id] },
      talk.id
    );
    expect(pinned.pins).toEqual([notes.id, talk.id]);
  });

  test('unpinning and moving to the front', () => {
    const pins = [talk.id, notes.id, photos.id];
    expect(withoutProjectPin({ ...config, pins }, notes.id).pins).toEqual([
      talk.id,
      photos.id,
    ]);
    expect(withProjectPinFirst({ ...config, pins }, photos.id).pins).toEqual([
      photos.id,
      talk.id,
      notes.id,
    ]);
    expect(withProjectPinFirst({ ...config, pins }, 'chat/~zod/no').pins).toBe(
      pins
    );
  });

  test('pinning several keeps their order, once each, up to the limit', () => {
    expect(withProjectPins(config, [notes.id, talk.id, notes.id]).pins).toEqual(
      [notes.id, talk.id]
    );
    const many = Array.from({ length: 10 }, (_, i) => `chat/~zod/c${i}`);
    expect(withProjectPins(config, many).pins).toEqual(many.slice(0, 8));
  });

  test('pinning several keeps the pins already there first', () => {
    // An admin who hasn't joined `photos` sees automatic pins on the bar, but
    // the stored pin is still everyone else's.
    expect(
      withProjectPins({ ...config, pins: [photos.id] }, [notes.id, talk.id])
        .pins
    ).toEqual([photos.id, notes.id, talk.id]);
  });

  test('keeps a pin for a channel this client has not heard of', () => {
    expect(
      withProjectPin({ ...config, pins: [notes.id] }, talk.id, new Set()).pins
    ).toEqual([notes.id, talk.id]);
  });

  test('pins for deleted channels do not use up the limit', () => {
    const pins = Array.from(
      { length: MAX_PROJECT_PINS },
      (_, index) => `chat/~zod/${index}`
    );
    expect(() => withProjectPin({ ...config, pins }, talk.id)).toThrow(
      ProjectPinLimitError
    );
    const existing = new Set([...pins.slice(1), talk.id]);
    expect(withProjectPin({ ...config, pins }, talk.id, existing).pins).toEqual(
      [...pins.slice(1), talk.id]
    );
  });

  test('replaces a malformed pin list', () => {
    expect(withProjectPin({ ...config, pins: 'oops' }, talk.id).pins).toEqual([
      talk.id,
    ]);
  });
});
