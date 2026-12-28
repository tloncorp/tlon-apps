import * as api from '@tloncorp/api';
import { afterEach, expect, test, vi } from 'vitest';

import * as db from '../db';
import { setupDatabaseTestSuite } from '../test/helpers';
import {
  muteThread,
  setGroupVolumeLevel,
  unmuteThread,
} from './activityActions';

setupDatabaseTestSuite();

const channel = {
  id: 'chat/~zod/threads',
  type: 'chat',
  groupId: '~zod/threads',
} as db.Channel;

const parent = {
  id: '170141184507216766447025954526838505472',
  channelId: channel.id,
  type: 'chat',
  authorId: '~zod',
  sentAt: 1000,
  receivedAt: 1000,
  sequenceNum: 1,
  replyCount: 1,
} as db.Post;

const reply = {
  id: '170141184507216766447025954526838571008',
  parentId: parent.id,
  channelId: channel.id,
  type: 'reply',
  authorId: '~zod',
  sentAt: 2000,
  receivedAt: 2000,
  sequenceNum: 0,
} as db.Post;

afterEach(() => {
  vi.restoreAllMocks();
});

test('muting and unmuting from a reply set the volume of its root', async () => {
  const adjust = vi.spyOn(api, 'adjustVolumeSetting').mockResolvedValue(0);
  await db.insertChannels([{ id: channel.id, type: channel.type }]);
  await db.insertChannelPosts({ posts: [{ ...parent, replies: [reply] }] });
  const rootSource = api.getThreadSource({ channel, post: parent }).source;

  await muteThread({ channel, thread: reply });
  expect((await db.getVolumeSetting(parent.id))?.level).toBe('soft');
  expect(await db.getVolumeSetting(reply.id)).toBeUndefined();
  expect(adjust).toHaveBeenLastCalledWith(rootSource, expect.anything());

  await unmuteThread({ channel, thread: reply });
  expect((await db.getVolumeSetting(parent.id))?.level).toBe('default');
  expect(adjust).toHaveBeenLastCalledWith(rootSource, null);
});

test('a rejected group volume change restores the previous override or its absence', async () => {
  const group = {
    id: '~zod/chat',
    hostUserId: '~zod',
    currentUserIsMember: true,
    currentUserIsHost: true,
  };
  await db.insertGroups({ groups: [group] });
  vi.spyOn(api, 'adjustVolumeSetting').mockRejectedValue(new Error('offline'));
  expect(await setGroupVolumeLevel({ group, level: 'soft' })).toBe(false);
  expect(await db.getVolumeSetting(group.id)).toBeUndefined();
  const previous = {
    itemId: group.id,
    itemType: 'group',
    level: 'soft',
  } as const;
  await db.setVolumes({ volumes: [previous] });
  expect(await setGroupVolumeLevel({ group, level: null })).toBe(false);
  expect(await db.getVolumeSetting(group.id)).toEqual(previous);
});
