import * as api from '@tloncorp/api';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import * as db from '../db';
import * as schema from '../db/schema';
import { getClient, setupDatabaseTestSuite } from '../test/helpers';
import * as furnishing from './agentGroupOnboarding';
import {
  finishProjectLayout,
  pinChannelToProject,
  startProjectWorkspace,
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
  shipBlob = null;
  let pending: Record<string, string> = {};
  vi.spyOn(db.pendingProjectLayouts, 'getValue').mockImplementation(
    async () => pending
  );
  vi.spyOn(db.pendingProjectLayouts, 'setValue').mockImplementation(
    async (next) => {
      pending = typeof next === 'function' ? next(pending) : next;
    }
  );
  vi.spyOn(api, 'updateGroupBlob').mockImplementation(async ({ blob }) => {
    shipBlob = blob;
    return undefined as never;
  });
  vi.spyOn(api, 'getGroup').mockImplementation(
    async () => ({ id: groupId, blob: shipBlob }) as never
  );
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
  // It starts with the one chat.
  expect(furnishing.startAgentGroupFurnishing).toHaveBeenCalledWith(
    expect.objectContaining({ skipNotebook: true })
  );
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

  // Opening it tries again, and then there is nothing left to try.
  vi.mocked(api.updateGroupBlob).mockImplementation(async ({ blob }) => {
    shipBlob = blob;
    return undefined as never;
  });
  await finishProjectLayout(groupId);
  expect(await storedConfig()).toMatchObject({
    layout: 'project',
    mainChat: chatId,
  });
  vi.mocked(api.updateGroupBlob).mockClear();
  await finishProjectLayout(groupId);
  expect(api.updateGroupBlob).not.toHaveBeenCalled();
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

test('a pin made while the local row is stale keeps the project', async () => {
  const layout = { version: 2, layout: 'project', mainChat: chatId };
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
    JSON.stringify({ version: 2, layout: 'project', mainChat: chatId })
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
    JSON.stringify({ version: 2, layout: 'project', mainChat: chatId })
  );
  vi.mocked(api.updateGroupBlob).mockRejectedValueOnce(new Error('offline'));

  await expect(
    pinChannelToProject(groupId, 'notes/~bus/quotes')
  ).rejects.toThrow('offline');
  await pinChannelToProject(groupId, 'heap/~bus/ideas');

  expect(JSON.parse(shipBlob!).pins).toEqual(['heap/~bus/ideas']);
});
