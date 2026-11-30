import { describe, expect, test } from 'vitest';

import type * as db from '@tloncorp/api/types/models';
import {
  MAX_PROJECT_PINS,
  ProjectPinLimitError,
  getProjectChannelSections,
  getProjectMainChat,
  getProjectPinnedChannels,
  getVisibleProjectPins,
  projectHasUnreads,
  withProjectLayout,
  withProjectPin,
  withProjectPinFirst,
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
    blob: JSON.stringify({ version: 2, layout: 'project', ...config }),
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
  test('is null for a group that is not a project', () => {
    expect(getProjectMainChat(null)).toBeNull();
    expect(
      getProjectMainChat({ blob: null, channels: [main], navSections: [] })
    ).toBeNull();
  });

  test('is the chat the project names', () => {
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

  test('ignores pins on a group that is not a project', () => {
    expect(
      getProjectPinnedChannels({
        blob: JSON.stringify({ version: 2, pins: [talk.id] }),
        channels: [main, talk],
        navSections: [],
      })
    ).toEqual([]);
  });
});

test('an unread on a pin the bar has no room for still counts', () => {
  const unread = (one: db.Channel) =>
    ({ ...one, unread: { count: 2 } }) as db.Channel;
  const fourth = channel('chat/~zod/fourth');
  const pins = [talk, notes, photos, fourth];
  const shown = getVisibleProjectPins(pins, true).map(({ id }) => id);

  expect(shown).toEqual([talk.id, notes.id, photos.id]);
  expect(getVisibleProjectPins(pins, false)).toEqual(pins);
  expect(
    projectHasUnreads({ channels: [main, unread(talk), fourth] }, shown)
  ).toBe(false);
  expect(
    projectHasUnreads({ channels: [main, talk, unread(fourth)] }, shown)
  ).toBe(true);
});

test('sections put the main chat first and everything else in order', () => {
  const group = project(
    { mainChat: main.id },
    [photos, talk, main, notes],
    [notes.id, talk.id, photos.id, main.id]
  );
  const { chats, library } = getProjectChannelSections(group);
  expect(chats.map(({ id }) => id)).toEqual([main.id, talk.id]);
  expect(library.map(({ id }) => id)).toEqual([notes.id, photos.id]);
});

describe('config updates', () => {
  const config = { version: 2 as const, instructions: 'Be brief.' };

  test('keep the rest of the document', () => {
    expect(withProjectLayout(config, main.id)).toEqual({
      ...config,
      layout: 'project',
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
