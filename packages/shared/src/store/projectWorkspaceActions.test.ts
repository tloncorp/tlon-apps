import * as api from '@tloncorp/api';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import * as db from '../db';
import * as schema from '../db/schema';
import { getClient, setupDatabaseTestSuite } from '../test/helpers';
import * as furnishing from './agentGroupOnboarding';
import {
  pinChannelToProject,
  startProjectWorkspace,
  unpinChannelFromProject,
} from './projectWorkspaceActions';

setupDatabaseTestSuite();

const groupId = '~bus/kitchen';
const chatId = 'chat/~bus/general';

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
}

function mockFurnishing(title: string) {
  vi.spyOn(furnishing, 'startAgentGroupFurnishing').mockResolvedValue({
    group: { id: groupId, title, blob: null } as db.Group,
    chatChannel: { id: chatId } as db.Channel,
    agentShipId: '~bot',
    complete: Promise.resolve() as never,
  });
}

const storedConfig = async () =>
  JSON.parse((await db.getGroup({ id: groupId }))!.blob!);

beforeEach(() => {
  vi.spyOn(api, 'updateGroupBlob').mockResolvedValue(undefined as never);
  vi.spyOn(api, 'updateGroupMeta').mockResolvedValue(undefined as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

test('a new project is laid out around its chat', async () => {
  await insertGroup('Kitchen');
  mockFurnishing('Kitchen');

  const started = await startProjectWorkspace({
    title: 'Kitchen',
    requestId: 'r',
  });

  expect(started.isProject).toBe(true);
  expect(await storedConfig()).toEqual({
    version: 2,
    layout: 'project',
    mainChat: chatId,
  });
  expect(api.updateGroupMeta).not.toHaveBeenCalled();
});

test('naming a resumed workspace keeps the layout just written', async () => {
  await insertGroup('My agent workspace');
  mockFurnishing('My agent workspace');

  await startProjectWorkspace({ title: 'Kitchen', requestId: 'r' });

  const group = await db.getGroup({ id: groupId });
  expect(group?.title).toBe('Kitchen');
  expect((await storedConfig()).layout).toBe('project');
});

test('a layout that cannot be written leaves a usable workspace', async () => {
  await insertGroup('Kitchen');
  mockFurnishing('Kitchen');
  vi.mocked(api.updateGroupBlob).mockRejectedValue(new Error('offline'));

  const started = await startProjectWorkspace({
    title: 'Kitchen',
    requestId: 'r',
  });

  expect(started.isProject).toBe(false);
  expect(started.chatChannel.id).toBe(chatId);
  expect((await db.getGroup({ id: groupId }))?.blob ?? null).toBeNull();
});

test('pinning and unpinning keep the rest of the config', async () => {
  await insertGroup(
    'Kitchen',
    JSON.stringify({
      version: 2,
      layout: 'project',
      mainChat: chatId,
      instructions: 'Be brief.',
    })
  );

  await pinChannelToProject(groupId, 'notes/~bus/quotes');
  expect(await storedConfig()).toEqual({
    version: 2,
    layout: 'project',
    mainChat: chatId,
    instructions: 'Be brief.',
    pins: ['notes/~bus/quotes'],
  });

  await unpinChannelFromProject(groupId, 'notes/~bus/quotes');
  expect(await storedConfig()).toEqual({
    version: 2,
    layout: 'project',
    mainChat: chatId,
    instructions: 'Be brief.',
  });
});
