import type * as db from '@tloncorp/shared/db';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { useWorkspaceActivityLines } from './WorkspaceActivityLines';

const loading = vi.hoisted(() => ({ group: true, posts: true, items: true }));
const mainChat = { id: 'chat/~zod/main', groupId: '~zod/group' } as db.Channel;

vi.mock('@tloncorp/shared/store', () => ({
  useGroup: ({ id }: { id: string }) => ({
    data: loading.group || !id ? undefined : { id, channels: [] },
    isPending: loading.group || !id,
  }),
  useWorkspaceActivity: (groupId: string | null) => ({
    data: [],
    isPending: loading.posts || !groupId,
  }),
  useWorkspaceItemActivity: (groupId: string | null) => ({
    data: [],
    isPending: loading.items || !groupId,
  }),
}));
vi.mock('../../../hooks/useWorkspaceLineClock', () => ({
  useWorkspaceLineClock: () => 0,
}));
vi.mock('../../contexts/appDataContext', () => ({
  useCurrentUserId: () => '~zod',
}));
vi.mock('../../../hooks/useProjectWorkspace', () => ({
  useProjectMainChat: (group?: db.Group) => (group ? mainChat : undefined),
}));

let isPending: boolean | undefined;
function Chat({ channel }: { channel: db.Channel }) {
  isPending = useWorkspaceActivityLines(channel, []).isPending;
  return null;
}
function open(channel: db.Channel) {
  let view: ReturnType<typeof create>;
  act(() => {
    view = create(<Chat channel={channel} />);
  });
  return {
    update: (next = channel) => act(() => view.update(<Chat channel={next} />)),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  Object.assign(loading, { group: true, posts: true, items: true });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('a main chat waits for its group and then for both kinds of rows', () => {
  const chat = open(mainChat);
  expect(isPending).toBe(true);
  loading.group = false;
  chat.update();
  expect(isPending).toBe(true);
  loading.posts = false;
  chat.update();
  expect(isPending).toBe(true);
  loading.items = false;
  chat.update();
  expect(isPending).toBe(false);
});

test('a main chat shows without rows that take too long', () => {
  const chat = open(mainChat);
  act(() => void vi.advanceTimersByTime(299));
  expect(isPending).toBe(true);
  act(() => void vi.advanceTimersByTime(1));
  expect(isPending).toBe(false);

  chat.update({ ...mainChat, id: 'chat/~zod/another' });
  expect(isPending).toBe(true);
});

test('chats that show no rows do not wait for them', () => {
  loading.group = false;
  open({ ...mainChat, id: 'chat/~zod/side' });
  expect(isPending).toBe(false);

  loading.group = true;
  open({ id: '~ten', groupId: null } as db.Channel);
  expect(isPending).toBe(false);
});
