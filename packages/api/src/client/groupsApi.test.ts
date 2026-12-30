import { type Mock, beforeEach, expect, test, vi } from 'vitest';

import { ThreadResponseBodyError } from '../http-api';
import type { Group } from '../types/models';
import {
  createGroup,
  getPersonalInviteToken,
  revokeGroupMemberInvites,
  revokePersonalGroupInvite,
  subscribeGroups,
  toGroupsUpdate,
  updateGroupMeta,
} from './groupsApi';
import {
  getCurrentUserId,
  poke,
  scry,
  subscribe,
  thread,
  trackedPoke,
} from './urbit';

vi.mock('./urbit', async () => {
  const actual = await vi.importActual<typeof import('./urbit')>('./urbit');
  return {
    ...actual,
    getCurrentUserId: vi.fn(),
    poke: vi.fn(),
    scry: vi.fn(),
    thread: vi.fn(),
    subscribe: vi.fn(),
    trackedPoke: vi.fn(),
  };
});

const scryMock = scry as unknown as Mock;
const subscribeMock = subscribe as unknown as Mock;
const trackedPokeMock = trackedPoke as unknown as Mock;
const threadMock = thread as unknown as Mock;

const group: Group = {
  id: '~zod/test-group',
  title: 'Test group',
  currentUserIsMember: true,
  currentUserIsHost: true,
  hostUserId: '~zod',
};

beforeEach(() => {
  vi.clearAllMocks();
});

const invitation = { groupId: '~zod/private', contactIds: ['~ten'] };

test('hosts still revoke by removing the pending seat', async () => {
  vi.mocked(getCurrentUserId).mockReturnValue('~zod');
  await revokeGroupMemberInvites(invitation);
  expect(scryMock).not.toHaveBeenCalled();
  expect(vi.mocked(poke).mock.calls[0][0].json).toEqual({
    group: {
      flag: invitation.groupId,
      'a-group': {
        entry: { pending: { ships: ['~ten'], 'a-pending': { del: null } } },
      },
    },
  });
});

test.each([{ forever: null }, { personal: '~bud' }, undefined])(
  'a non-host cannot revoke a shared, unrelated or missing token (%j)',
  async (scheme) => {
    vi.mocked(getCurrentUserId).mockReturnValue('~bus');
    scryMock.mockResolvedValueOnce({
      admissions: {
        invited: { '~ten': { token: '0v1' } },
        tokens: scheme ? { '0v1': { scheme } } : {},
      },
    });

    expect(await getPersonalInviteToken(invitation.groupId, '~ten')).toBeNull();
    expect(poke).not.toHaveBeenCalled();
    expect(trackedPokeMock).not.toHaveBeenCalled();
  }
);

test('an admin waits for the matching token deletion from the right group', async () => {
  vi.mocked(getCurrentUserId).mockReturnValue('~bus');
  scryMock.mockResolvedValueOnce({
    admissions: {
      invited: { '~ten': { token: '0v1' } },
      tokens: { '0v1': { scheme: { personal: '~ten' } } },
    },
  });
  expect(await getPersonalInviteToken(invitation.groupId, '~ten')).toBe('0v1');
  await revokePersonalGroupInvite(invitation.groupId, '0v1');
  const [request, , matches] = trackedPokeMock.mock.calls[0];
  expect(request.redactPayload).toBe(true);
  expect(request.json.group['a-group']).toEqual({
    entry: { token: { del: '0v1' } },
  });
  const deleted = (flag: string, token: string) => ({
    flag,
    'r-group': { entry: { token: { del: { token } } } },
  });
  expect(matches(deleted(invitation.groupId, '0v2'))).toBe(false);
  expect(matches(deleted('~zod/other', '0v1'))).toBe(false);
  const event = deleted(invitation.groupId, '0v1');
  expect(matches(event)).toBe(true);
  expect(toGroupsUpdate(event)).toEqual({
    type: 'deleteGroupToken',
    groupId: invitation.groupId,
    token: '0v1',
  });
});

test('createGroup does not recover when the thread times out before headers', async () => {
  threadMock.mockRejectedValue(new DOMException('Aborted', 'AbortError'));

  await expect(createGroup({ group })).rejects.toThrow('Aborted');

  // The create thread may still be creating channels, so the group must not
  // be scried and returned merely because its record already exists.
  expect(scryMock).not.toHaveBeenCalled();
});

test('createGroup recovers only when a response body stalls after headers', async () => {
  threadMock.mockRejectedValue(new ThreadResponseBodyError(new Error('Abort')));
  scryMock.mockRejectedValue(new Error('Group not found'));

  await expect(createGroup({ group })).rejects.toBeInstanceOf(
    ThreadResponseBodyError
  );

  expect(scryMock).toHaveBeenCalledWith({
    app: 'groups',
    path: '/v3/ui/groups/~zod/test-group',
  });
});

async function createGroupBody(params: Parameters<typeof createGroup>[0]) {
  threadMock.mockRejectedValueOnce(new Error('stop after the request'));
  await expect(createGroup(params)).rejects.toThrow('stop after the request');
  return threadMock.mock.calls[0][0].body;
}

test('createGroup sends explicit metadata in place of the group fields', async () => {
  const meta = {
    title: 'Design',
    description: 'Shared work',
    image: 'https://example.com/icon.png',
    cover: '#123456',
  };
  const body = await createGroupBody({ group, meta, placeHolderTitle: 'Zod' });

  expect(body.meta).toEqual(meta);
});

test('createGroup converts group and channel images and colors to metadata', async () => {
  const channel = {
    id: 'chat/~zod/general',
    title: 'General',
    description: 'Introductions',
    iconImage: 'https://example.com/chat.png',
    coverImageColor: '#abcdef',
  };
  const body = await createGroupBody({
    group: {
      ...group,
      description: 'Shared work',
      iconImageColor: '#123456',
      coverImage: 'https://example.com/cover.png',
      channels: [channel],
    },
    placeHolderTitle: 'Zod',
  });

  expect(body.meta).toEqual({
    title: group.title,
    description: 'Shared work',
    image: '#123456',
    cover: 'https://example.com/cover.png',
  });
  expect(body.channels[0].meta).toEqual({
    title: channel.title,
    description: channel.description,
    image: channel.iconImage,
    cover: channel.coverImageColor,
  });
});

test.each([
  ['Zod, Bus', 'Zod, Bus\u2060'],
  [undefined, ''],
])(
  'createGroup defaults missing metadata with placeholder %s',
  async (placeHolderTitle, title) => {
    const body = await createGroupBody({
      group: { ...group, title: '' },
      placeHolderTitle,
    });

    expect(body.meta).toEqual({ title, description: '', image: '', cover: '' });
  }
);

test('toGroupsUpdate maps blob responses to editGroupBlob', () => {
  expect(
    toGroupsUpdate({
      flag: '~zod/test-group',
      'r-group': { blob: '{"custom":"payload"}' },
    })
  ).toEqual({
    type: 'editGroupBlob',
    groupId: '~zod/test-group',
    blob: '{"custom":"payload"}',
  });

  expect(
    toGroupsUpdate({
      flag: '~zod/test-group',
      'r-group': { blob: null },
    })
  ).toEqual({
    type: 'editGroupBlob',
    groupId: '~zod/test-group',
    blob: null,
  });
});

// A trackedPoke resolves only when its watch endpoint receives an event, and
// events arrive solely through that endpoint's own subscription. So the lane
// tracked pokes watch must be the lane we subscribe to, or every group
// mutation hangs until it times out and throws.
test('tracked group pokes watch the lane subscribeGroups subscribes to', async () => {
  subscribeMock.mockResolvedValue(1);
  trackedPokeMock.mockResolvedValue(undefined);

  await subscribeGroups(() => {});
  const subscribedPaths = subscribeMock.mock.calls
    .map(([endpoint]) => endpoint.path)
    .filter((path: string) => path.endsWith('/groups'));

  await updateGroupMeta({
    groupId: '~zod/test-group',
    meta: { title: 't', description: '', image: '', cover: '' },
  });
  const [, watchEndpoint] = trackedPokeMock.mock.calls[0];

  expect(subscribedPaths).toContain(watchEndpoint.path);
});
