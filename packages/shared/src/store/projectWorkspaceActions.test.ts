import * as api from '@tloncorp/api';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import * as db from '../db';
import * as schema from '../db/schema';
import { getClient, setupDatabaseTestSuite } from '../test/helpers';
import {
  pinChannelToProject,
  setMainChat,
  unpinChannelFromProject,
} from './projectWorkspaceActions';

setupDatabaseTestSuite();

const groupId = '~bus/kitchen';
const chatId = 'chat/~bus/general';
let shipBlob: string | null = null;

async function insertGroup(title: string, blob: string | null = null) {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');
  await client.insert(schema.groups).values({
    id: groupId,
    title,
    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: '~bus',
    blob,
  });
  shipBlob = blob;
}

const storedConfig = async () =>
  JSON.parse((await db.getGroup({ id: groupId }))!.blob!);

beforeEach(() => {
  shipBlob = null;
  vi.spyOn(api, 'updateGroupBlob').mockImplementation(async ({ blob }) => {
    shipBlob = blob;
    return undefined as never;
  });
  vi.spyOn(api, 'getGroup').mockImplementation(
    async () => ({ id: groupId, blob: shipBlob }) as never
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

test('setting the main chat keeps the rest of the config', async () => {
  await insertGroup(
    'Kitchen',
    JSON.stringify({ version: 2, instructions: 'Be brief.' })
  );

  await setMainChat(groupId, 'chat/~bus/talk');

  expect(await storedConfig()).toEqual({
    version: 2,
    instructions: 'Be brief.',
    mainChat: 'chat/~bus/talk',
  });
});

test('pinning and unpinning keep the rest of the config', async () => {
  await insertGroup(
    'Kitchen',
    JSON.stringify({
      version: 2,
      mainChat: chatId,
      instructions: 'Be brief.',
    })
  );

  await pinChannelToProject(groupId, 'notes/~bus/quotes');
  expect(await storedConfig()).toEqual({
    version: 2,
    mainChat: chatId,
    instructions: 'Be brief.',
    pins: ['notes/~bus/quotes'],
  });

  await unpinChannelFromProject(groupId, 'notes/~bus/quotes');
  expect(await storedConfig()).toEqual({
    version: 2,
    mainChat: chatId,
    instructions: 'Be brief.',
  });
});

test('a pin made while the local row is stale keeps the main chat', async () => {
  const layout = { version: 2, mainChat: chatId };
  await insertGroup('Kitchen', JSON.stringify(layout));
  // A group fetched before the layout was written landed after it.
  await db.updateGroup({ id: groupId, blob: null });

  await pinChannelToProject(groupId, 'notes/~bus/quotes');

  expect(JSON.parse(shipBlob!)).toEqual({
    ...layout,
    pins: ['notes/~bus/quotes'],
  });
});

test('pins made together all land', async () => {
  await insertGroup(
    'Kitchen',
    JSON.stringify({ version: 2, mainChat: chatId })
  );

  await Promise.all([
    pinChannelToProject(groupId, 'notes/~bus/quotes'),
    pinChannelToProject(groupId, 'heap/~bus/ideas'),
  ]);

  expect(JSON.parse(shipBlob!).pins).toEqual([
    'notes/~bus/quotes',
    'heap/~bus/ideas',
  ]);
});

test('a failed write does not hold up the next one', async () => {
  await insertGroup(
    'Kitchen',
    JSON.stringify({ version: 2, mainChat: chatId })
  );
  vi.mocked(api.updateGroupBlob).mockRejectedValueOnce(new Error('offline'));

  await expect(
    pinChannelToProject(groupId, 'notes/~bus/quotes')
  ).rejects.toThrow('offline');
  await pinChannelToProject(groupId, 'heap/~bus/ideas');

  expect(JSON.parse(shipBlob!).pins).toEqual(['heap/~bus/ideas']);
});
