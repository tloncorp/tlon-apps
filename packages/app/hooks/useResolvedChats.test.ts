import type * as db from '@tloncorp/shared/db';
import { expect, test } from 'vitest';

import { useResolvedChats as resolveChats } from './useResolvedChats';

function makeGroupChat(timestamp: number): db.Chat {
  return {
    id: '~zod/test-group',
    type: 'group',
    pin: null,
    volumeSettings: null,
    timestamp,
    isPending: false,
    unreadCount: 0,
    group: {
      id: '~zod/test-group',
      title: 'Test group',
      lastPostAt: 100,
    } as db.Group,
  };
}

test('shares the loading fallback and forwards the current query result', () => {
  const chats = { pinned: [], unpinned: [makeGroupChat(100)], pending: [] };
  expect(resolveChats(undefined)).toBe(resolveChats(null));
  expect(resolveChats(chats)).toBe(chats);
  const newer = { ...chats, unpinned: [makeGroupChat(200)] };
  expect(resolveChats(newer).unpinned[0].timestamp).toBe(200);
});

test('forwards a new note title even at the same recency', () => {
  const before = makeGroupChat(200);
  const after = makeGroupChat(200);
  if (before.type !== 'group' || after.type !== 'group') {
    throw new Error('expected group chats');
  }
  before.notesActivity = {
    channelId: 'notes/~zod/journal',
    notebookTitle: 'Journal',
    noteId: null,
    noteTitle: null,
    authorId: null,
    isNew: true,
    timestamp: 200,
  };
  after.notesActivity = {
    ...before.notesActivity,
    noteId: '42',
    noteTitle: 'Weekly plan',
  };

  const previous = resolveChats({
    pinned: [before],
    unpinned: [],
    pending: [],
  });
  const next = resolveChats({ ...previous, pinned: [after] });
  expect(next.pinned[0]).toMatchObject({
    notesActivity: { noteTitle: 'Weekly plan' },
  });
});
