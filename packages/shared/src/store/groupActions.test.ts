import * as api from '@tloncorp/api';
import { afterEach, expect, test, vi } from 'vitest';

import {
  addChatMembers,
  addGroupInvites,
  getChatMember,
  getGroupInvites,
  getGroupPreviews,
} from '../db/queries';
import * as schema from '../db/schema';
import { getClient, setupDatabaseTestSuite } from '../test/helpers';
import {
  createGroupFromTemplate,
  revokeGroupMemberInvites,
  updateGroupBlob,
  updateWorkspaceConfig,
} from './groupActions';

setupDatabaseTestSuite();

const groupId = '~bus/blob-actions';

async function insertGroup(blob: string | null) {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: '~bus',
    blob,
  });
}

function mockShipBlob(blob: string | null) {
  vi.spyOn(api, 'getGroup').mockResolvedValue({ id: groupId, blob } as never);
}

afterEach(() => {
  vi.restoreAllMocks();
});

test('a failed revocation keeps the invite and a later revoke cannot remove a joined member', async () => {
  await insertGroup(null);
  const args = { groupId, contactIds: ['~ten'] };
  const member = { chatId: groupId, contactId: '~ten' };
  await addGroupInvites(args);
  await addChatMembers({
    chatId: groupId,
    type: 'group',
    contactIds: args.contactIds,
    joinStatus: 'invited',
  });
  const revoke = vi
    .spyOn(api, 'revokeGroupMemberInvites')
    .mockRejectedValueOnce(new Error('offline'));

  expect(await revokeGroupMemberInvites(args)).toBe(false);
  expect(await getGroupInvites(groupId)).toHaveLength(1);
  expect((await getChatMember(member))?.status).toBe('invited');

  revoke.mockImplementationOnce(async () => {
    await addChatMembers({
      chatId: groupId,
      type: 'group',
      contactIds: args.contactIds,
      joinStatus: 'joined',
    });
  });
  expect(await revokeGroupMemberInvites(args)).toBe(true);
  expect(await getGroupInvites(groupId)).toHaveLength(0);
  expect((await getChatMember(member))?.status).toBe('joined');
});

// The host's %blob arm short-circuits when the value is unchanged, emitting no
// update, so a tracked poke would wait out its 20s timeout and then roll back a
// write that was already correct. The action must not poke at all.
test('updateGroupBlob does not poke when the blob is unchanged', async () => {
  await insertGroup('{"k":1}');
  const updateGroupBlobApi = vi
    .spyOn(api, 'updateGroupBlob')
    .mockResolvedValue(undefined as never);

  await updateGroupBlob({ id: groupId } as never, '{"k":1}');

  expect(updateGroupBlobApi).not.toHaveBeenCalled();
});

test('updateGroupBlob does not poke when both sides are empty', async () => {
  await insertGroup(null);
  const updateGroupBlobApi = vi
    .spyOn(api, 'updateGroupBlob')
    .mockResolvedValue(undefined as never);

  await updateGroupBlob({ id: groupId } as never, null);

  expect(updateGroupBlobApi).not.toHaveBeenCalled();
});

test('updateGroupBlob pokes when the blob changes', async () => {
  await insertGroup('{"k":1}');
  const updateGroupBlobApi = vi
    .spyOn(api, 'updateGroupBlob')
    .mockResolvedValue(undefined as never);

  await updateGroupBlob({ id: groupId } as never, '{"k":2}');

  expect(updateGroupBlobApi).toHaveBeenCalledWith({
    groupId,
    blob: '{"k":2}',
  });
});

test('updateGroupBlob pokes when clearing an existing blob', async () => {
  await insertGroup('{"k":1}');
  const updateGroupBlobApi = vi
    .spyOn(api, 'updateGroupBlob')
    .mockResolvedValue(undefined as never);

  await updateGroupBlob({ id: groupId } as never, null);

  expect(updateGroupBlobApi).toHaveBeenCalledWith({ groupId, blob: null });
});

test('updateWorkspaceConfig merges into the ship’s blob', async () => {
  await insertGroup('{"version":2,"bot":"~bot","future":1}');
  mockShipBlob('{"version":2,"bot":"~bot","future":1}');
  const updateGroupBlobApi = vi
    .spyOn(api, 'updateGroupBlob')
    .mockResolvedValue(undefined as never);

  await updateWorkspaceConfig(groupId, (config) => ({
    ...config,
    instructions: 'Be brief.',
  }));

  expect(updateGroupBlobApi).toHaveBeenCalledTimes(1);
  const { blob } = updateGroupBlobApi.mock.calls[0][0];
  expect(JSON.parse(blob!)).toEqual({
    version: 2,
    bot: '~bot',
    future: 1,
    instructions: 'Be brief.',
  });
});

test('updateWorkspaceConfig does not merge onto a stale local blob', async () => {
  await insertGroup(null);
  mockShipBlob('{"version":2,"layout":"project"}');
  const updateGroupBlobApi = vi
    .spyOn(api, 'updateGroupBlob')
    .mockResolvedValue(undefined as never);

  await updateWorkspaceConfig(groupId, (config) => ({
    ...config,
    instructions: 'Be brief.',
  }));

  expect(JSON.parse(updateGroupBlobApi.mock.calls[0][0].blob!)).toEqual({
    version: 2,
    layout: 'project',
    instructions: 'Be brief.',
  });
});

test('updateWorkspaceConfig never overwrites a foreign blob', async () => {
  await insertGroup('{"k":1}');
  mockShipBlob('{"k":1}');
  const updateGroupBlobApi = vi
    .spyOn(api, 'updateGroupBlob')
    .mockResolvedValue(undefined as never);

  await expect(
    updateWorkspaceConfig(groupId, (config) => ({
      ...config,
      instructions: 'x',
    }))
  ).rejects.toBeInstanceOf(api.WorkspaceConfigWriteError);
  expect(updateGroupBlobApi).not.toHaveBeenCalled();
});

test('a failed workspace config edit restores the blob used for the merge', async () => {
  const blob = '{"version":2,"bot":"~bot","future":1}';
  await insertGroup(null);
  mockShipBlob(blob);
  const failure = new Error('write failed');
  vi.spyOn(api, 'updateGroupBlob').mockRejectedValue(failure);
  await expect(
    updateWorkspaceConfig(
      groupId,
      (config) => ({ ...config, instructions: 'Edited' }),
      { shouldThrow: true }
    )
  ).rejects.toBe(failure);
  expect((await getGroupPreviews([groupId]))[0].blob).toBe(blob);
});

// A %notes notebook can't ride the %groups create poke; it has to be created
// against the %notes API once the group exists. Templates name 'notes' rather
// than the retired 'notebook' (%diary), so the split has to hold.
test('createGroupFromTemplate keeps notes out of the group poke and creates it after', async () => {
  const createGroupApi = vi
    .spyOn(api, 'createGroup')
    .mockImplementation(async ({ group }) => group);
  const createGroupNotebook = vi
    .spyOn(api.notes, 'createGroupNotebook')
    .mockResolvedValue({
      id: '~solfer-magfed/reviews',
      host: '~solfer-magfed',
      flagName: 'reviews',
      notebookId: 1,
      title: 'Reviews',
    });
  vi.spyOn(api, 'getGroup').mockImplementation(
    async (id) =>
      ({
        id,
        channels: [
          {
            id: 'notes/~solfer-magfed/reviews',
            title: 'Reviews',
            type: 'notes',
            groupId: id,
            currentUserIsMember: true,
            currentUserIsHost: true,
            contentConfiguration: { draftInput: 'disabled' },
            lastPostSequenceNum: 0,
            readerRoles: [],
          },
        ],
      }) as never
  );

  const group = await createGroupFromTemplate({ templateId: 'book-club' });

  const { iconImage, channels } = createGroupApi.mock.calls[0][0].group;
  expect(iconImage).toBeUndefined();
  expect((channels ?? []).map((channel) => channel.type)).toEqual([
    'chat',
    'gallery',
  ]);
  expect(createGroupNotebook).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'Reviews' })
  );
  expect(group.channels?.map((channel) => channel.type)).toEqual([
    'chat',
    'gallery',
    'notes',
  ]);
});

// The group is already created by the time the notebook is attempted, so a
// failure there must not reject and leave the caller thinking nothing happened.
test('createGroupFromTemplate returns the group when its notebook fails', async () => {
  vi.spyOn(api, 'createGroup').mockImplementation(async ({ group }) => group);
  vi.spyOn(api.notes, 'createGroupNotebook').mockRejectedValue(
    new Error('create failed')
  );

  const group = await createGroupFromTemplate({ templateId: 'book-club' });

  expect(group.channels?.map((channel) => channel.type)).toEqual([
    'chat',
    'gallery',
  ]);
});
