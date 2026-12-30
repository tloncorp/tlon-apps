import * as api from '@tloncorp/api';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import * as dbIndex from '../../db';
import * as queries from '../../db/queries';
import { batchEffects, withTransactionCtx } from '../../db/query';
import type * as db from '../../db/types';
import { getClient, setupDatabaseTestSuite } from '../../test/helpers';
import { createDeferred } from '../../utils/deferred';
import { revokeGroupMemberInvite } from '../groupActions';
import { updateInitializedClient, updateSession } from '../session';
import { SyncPriority, syncQueue } from '../syncQueue';
import { compareShips, syncGroupMembersPage } from './rosterPages';
import { handleGroupUpdate } from './sync';
import { syncGroup } from './syncGroup';

setupDatabaseTestSuite();

const groupId = '~zod/big';

function member(
  contactId: string,
  {
    status = 'joined',
    roleIds = [],
  }: { status?: 'joined' | 'invited'; roleIds?: string[] } = {}
): db.ChatMember {
  return {
    membershipType: 'group',
    contactId,
    chatId: groupId,
    status,
    joinedAt: 1700000000000,
    roles: roleIds.map((roleId) => ({ groupId, contactId, roleId })),
  } as db.ChatMember;
}

function group(overrides: Partial<db.Group> = {}): db.Group {
  return {
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~zod',
    roles: [{ id: 'admin', groupId, title: 'Admin' }],
    ...overrides,
  } as db.Group;
}

// the api's ChatMember is the db one with a required chatId
function pageOf(page: {
  total: number;
  members: db.ChatMember[];
  next: string | null;
}): api.GroupMembersPage {
  return page as api.GroupMembersPage;
}

async function storedMemberIds() {
  return (await queries.getGroupMemberIds({ groupId })).sort(compareShips);
}

function applyUpdates(...updates: api.GroupUpdate[]) {
  return batchEffects('live changes', async (ctx) => {
    for (const update of updates) await handleGroupUpdate(update, ctx);
  });
}

beforeEach(() => {
  api.setDeskServesRosterPages(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  api.setDeskServesRosterPages(null);
});

describe('live changes during group sync', () => {
  const channel = (id: string) => ({
    id: `chat/~zod/${id}`,
    groupId,
    type: 'chat' as const,
    currentUserIsMember: true,
  });

  beforeEach(() => {
    vi.spyOn(api, 'getGroupAndChannelUnreads').mockResolvedValue({
      groupUnreads: [],
      channelUnreads: [],
      threadActivity: [],
    });
  });

  test('a revoked personal invitation stays revoked when an older response arrives', async () => {
    const before = group({ members: [member('~nec', { status: 'invited' })] });
    await queries.insertGroups({ groups: [before] });
    vi.spyOn(api, 'getCurrentUserId').mockReturnValue('~bus');
    vi.spyOn(api, 'getPersonalInviteToken').mockResolvedValue('0v1');
    vi.spyOn(api, 'revokePersonalGroupInvite').mockImplementationOnce(
      (groupId, token) =>
        applyUpdates({ type: 'deleteGroupToken', groupId, token })
    );
    vi.spyOn(api, 'getGroup')
      .mockImplementationOnce(async () => {
        await revokeGroupMemberInvite(groupId, '~nec');
        return before;
      })
      .mockResolvedValue(group());
    await syncGroup(groupId);
    expect(await storedMemberIds()).not.toContain('~nec');
  });

  test('a caller waiting for a whole roster can retry two superseded reads', async () => {
    await queries.insertGroups({ groups: [group({ memberCount: 600 })] });
    const outdated = async () => {
      await applyUpdates({
        type: 'editGroup',
        groupId,
        meta: { title: 'New' },
      });
      return group();
    };
    const fetch = vi
      .spyOn(api, 'getGroup')
      .mockImplementationOnce(outdated)
      .mockImplementationOnce(outdated)
      .mockResolvedValue(group({ title: 'New', members: [member('~nec')] }));
    await syncGroup(
      groupId,
      { priority: SyncPriority.High, retry: { startingDelay: 1 } },
      { wholeRoster: true }
    );
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(
      (await queries.getGroupSyncState({ groupId }))?.syncedAt
    ).toBeTruthy();
    expect(await storedMemberIds()).toContain('~nec');
  });

  test('an edit before the first queued fetch does not require a second read', async () => {
    await queries.insertGroups({ groups: [group()] });
    const pending = createDeferred<void>();
    const start = syncQueue.add.bind(syncQueue);
    const queued = vi
      .spyOn(syncQueue, 'add')
      .mockImplementationOnce(async (...args) => {
        await pending.promise;
        return start(...args);
      });
    const fetch = vi
      .spyOn(api, 'getGroup')
      .mockResolvedValue(group({ title: 'New' }));
    const sync = syncGroup(groupId);
    await vi.waitFor(() => expect(queued).toHaveBeenCalledOnce());
    await applyUpdates({ type: 'editGroup', groupId, meta: { title: 'New' } });
    pending.resolve();
    await sync;
    expect(fetch).toHaveBeenCalledOnce();
  });

  test('a live edit lets a started sync prune departed members and finish', async () => {
    await queries.insertGroups({
      groups: [group({ members: [member('~zod'), member('~nec')] })],
    });
    const fetch = vi
      .spyOn(api, 'getGroup')
      .mockResolvedValue(group({ title: 'Before', members: [member('~zod')] }));
    let edit: Promise<void> | undefined;
    const insert = dbIndex.insertGroups;
    vi.spyOn(dbIndex, 'insertGroups').mockImplementationOnce(
      async (...args) => {
        const result = await insert(...args);
        edit = applyUpdates({
          type: 'editGroup',
          groupId,
          meta: { title: 'After' },
        });
        return result;
      }
    );
    await syncGroup(groupId);
    await edit;
    expect(await storedMemberIds()).toEqual(['~zod']);
    const stored = await queries.getGroup({ id: groupId });
    expect(stored?.syncedAt).toBeTruthy();
    expect(stored?.title).toBe('After');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('a channel event and its own refresh invalidate a snapshot once', async () => {
    const before = group({ title: 'Before' });
    const added = channel('new');
    await queries.insertGroups({ groups: [before] });
    const finish = createDeferred<db.Group>();
    const fetch = vi
      .spyOn(api, 'getGroup')
      .mockReturnValueOnce(finish.promise)
      .mockResolvedValue({ ...before, title: 'After', channels: [added] });
    const sync = syncGroup(groupId);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    const update = applyUpdates({ type: 'addChannel', channel: added });
    finish.resolve(before);
    await Promise.all([sync, update]);
    expect((await queries.getGroup({ id: groupId }))?.title).toBe('After');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('a forced refresh during a write still reads the new state', async () => {
    await queries.insertGroups({ groups: [group()] });
    const fetch = vi
      .spyOn(api, 'getGroup')
      .mockResolvedValueOnce(group({ title: 'Before' }))
      .mockResolvedValue(group({ title: 'After' }));
    let refresh: Promise<void> | undefined;
    const insert = dbIndex.insertGroups;
    vi.spyOn(dbIndex, 'insertGroups').mockImplementationOnce(
      async (...args) => {
        refresh = syncGroup(groupId, undefined, { force: true });
        return insert(...args);
      }
    );
    await syncGroup(groupId);
    await refresh;
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((await queries.getGroup({ id: groupId }))?.title).toBe('After');
  });

  test.each([25, 600])(
    'an independent refresh replaces an abortable whole read (%i members)',
    async (memberCount) => {
      const before = group({ title: 'Before', memberCount });
      await queries.insertGroups({ groups: [before] });
      const light = vi
        .spyOn(api, 'getGroupLight')
        .mockResolvedValue({ ...before, title: 'After' });
      const finish = createDeferred<db.Group>();
      const fetch = vi
        .spyOn(api, 'getGroup')
        .mockReturnValueOnce(finish.promise)
        .mockResolvedValue({ ...before, title: 'After' });
      const first = syncGroup(
        groupId,
        {
          priority: SyncPriority.Low,
          abortSignal: new AbortController().signal,
        },
        { wholeRoster: true }
      );
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
      await syncGroup(groupId, undefined, { force: true });
      finish.resolve(before);
      await first;
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(light).not.toHaveBeenCalled();
      expect((await queries.getGroup({ id: groupId }))?.title).toBe('After');
    }
  );

  test('a second live edit cannot hide a failed follow-up read', async () => {
    await queries.insertGroups({ groups: [group()] });
    const failure = new Error('refresh failed');
    const edit = () =>
      applyUpdates({ type: 'editGroup', groupId, meta: { title: 'New' } });
    const fetch = vi
      .spyOn(api, 'getGroup')
      .mockImplementationOnce(async () => {
        await edit();
        return group();
      })
      .mockImplementationOnce(async () => {
        await edit();
        throw failure;
      })
      .mockResolvedValue(group());
    await expect(syncGroup(groupId)).rejects.toBe(failure);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((await queries.getGroup({ id: groupId }))?.title).toBe('New');
  });

  test('a role deleted while a snapshot waits for SQLite stays deleted', async () => {
    await queries.insertGroups({ groups: [group()] });
    const unlock = createDeferred<void>();
    const held = batchEffects('hold writer', (ctx) =>
      withTransactionCtx(ctx, () => unlock.promise)
    );
    const fetch = vi
      .spyOn(api, 'getGroup')
      .mockResolvedValueOnce(group())
      .mockResolvedValue(group({ roles: [] }));
    const sync = syncGroup(groupId);
    let remove: Promise<void> | undefined;
    try {
      await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
      remove = applyUpdates({ type: 'deleteRole', groupId, roleId: 'admin' });
    } finally {
      unlock.resolve();
    }
    await Promise.all([held, sync, remove]);
    expect((await queries.getGroup({ id: groupId }))?.roles).toHaveLength(0);
  });

  test('a live delete follows a snapshot already writing to SQLite', async () => {
    getClient()!.run(sql`PRAGMA foreign_keys = OFF`);
    await queries.insertGroups({ groups: [group()] });
    const start = createDeferred<void>();
    const resume = createDeferred<void>();
    const insert = dbIndex.insertGroups;
    vi.spyOn(dbIndex, 'insertGroups').mockImplementationOnce(
      async (...args) => {
        start.resolve();
        await resume.promise;
        return insert(...args);
      }
    );
    const fetch = vi.spyOn(api, 'getGroup').mockResolvedValue(group());
    const sync = syncGroup(groupId);
    await start.promise;
    const remove = applyUpdates({ type: 'deleteGroup', groupId });
    resume.resolve();
    await Promise.all([sync, remove]);
    expect(await queries.getGroupSyncState({ groupId })).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('closing a roster screen does not cancel an independent forced refresh', async () => {
    const before = group({ memberCount: 600 });
    await queries.insertGroups({ groups: [before] });
    const controller = new AbortController();
    const finish = createDeferred<db.Group>();
    const fetch = vi.spyOn(api, 'getGroup').mockReturnValueOnce(finish.promise);
    vi.spyOn(api, 'getGroupLight').mockResolvedValue({
      ...before,
      title: 'New',
    });
    const whole = syncGroup(
      groupId,
      { priority: SyncPriority.Medium, abortSignal: controller.signal },
      { wholeRoster: true }
    );
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    const refresh = syncGroup(groupId, undefined, { force: true });
    controller.abort();
    await expect(whole).rejects.toThrow('Operation aborted');
    finish.resolve(before);
    await refresh;
    expect((await queries.getGroup({ id: groupId }))?.title).toBe('New');
  });

  test('only a live edit to the group being read invalidates the response', async () => {
    const otherId = '~zod/other';
    const before = group({ title: 'Before', memberCount: 600 });
    await queries.insertGroups({
      groups: [before, group({ id: otherId, roles: [] })],
    });
    const edit = (id: string) =>
      applyUpdates({
        type: 'editGroup',
        groupId: id,
        meta: { title: 'After' },
      });
    const fetch = vi
      .spyOn(api, 'getGroupLight')
      .mockImplementationOnce(async () => {
        await edit(groupId);
        return before;
      })
      .mockImplementationOnce(async () => {
        expect((await queries.getGroup({ id: groupId }))?.title).toBe('After');
        await edit(otherId);
        return { ...before, title: 'After' };
      });
    await syncGroup(groupId);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('coalesces forced refreshes even when the first read fails', async () => {
    await queries.insertGroups({ groups: [group({ memberCount: 600 })] });
    const fetch = vi
      .spyOn(api, 'getGroupLight')
      .mockImplementationOnce(async () => {
        await syncGroup(groupId, undefined, { force: true });
        await syncGroup(groupId, undefined, { force: true });
        throw new Error('superseded read failed');
      })
      .mockImplementationOnce(async () => {
        await syncGroup(groupId);
        return group({ title: 'After', memberCount: 600 });
      });
    await syncGroup(groupId, undefined, { force: true });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((await queries.getGroup({ id: groupId }))?.title).toBe('After');
  });

  test.each(['getGroup', 'getGroupLight'] as const)(
    '%s leaves a live channel, metadata edit and role deletion intact',
    async (method) => {
      const original = channel('general');
      const added = channel('new');
      const before = group({
        memberCount: method === 'getGroupLight' ? 600 : 10,
        channels: [original],
        title: 'Before',
      });
      await queries.insertGroups({ groups: [before] });
      const fetch = vi
        .spyOn(api, method)
        .mockImplementationOnce(async () => {
          await applyUpdates(
            { type: 'addChannel', channel: added },
            { type: 'editGroup', groupId, meta: { title: 'After' } },
            { type: 'deleteRole', groupId, roleId: 'admin' }
          );
          return before;
        })
        .mockResolvedValue({
          ...before,
          title: 'After',
          channels: [original, added],
          roles: [],
        });

      await syncGroup(groupId, undefined, { force: true });
      const stored = await queries.getGroup({ id: groupId });
      expect(stored?.channels.map((c) => c.id)).toContain(added.id);
      expect(stored?.title).toBe('After');
      expect(stored?.roles).toHaveLength(0);
      expect(fetch).toHaveBeenCalledTimes(2);
    }
  );
});

describe('syncGroup on a big group', () => {
  test('reopening a synced group does not reload the roster', async () => {
    const now = Date.now();
    await queries.insertGroups({
      groups: [group({ memberCount: 600, syncedAt: now })],
    });
    updateSession({ startTime: now - 1000 });
    const hydrate = vi.spyOn(dbIndex, 'getGroup');
    const seats = vi.spyOn(dbIndex, 'getGroupMemberIds');
    const fetch = vi.spyOn(api, 'getGroup');
    try {
      await syncGroup(groupId, undefined, { wholeRoster: true });
      expect(hydrate).not.toHaveBeenCalled();
      expect(seats).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      updateSession(null);
    }
  });

  test('syncs light, without pruning or claiming a whole roster', async () => {
    await queries.insertGroups({
      groups: [
        group({
          memberCount: 600,
          members: [member('~zod'), member('~nec'), member('~bud')],
        }),
      ],
    });
    const getGroupLight = vi
      .spyOn(api, 'getGroupLight')
      .mockResolvedValue(
        group({ memberCount: 601, members: [member('~zod')] })
      );
    const getGroup = vi.spyOn(api, 'getGroup');

    await syncGroup(groupId);

    expect(getGroupLight).toHaveBeenCalledWith(groupId);
    expect(getGroup).not.toHaveBeenCalled();
    const stored = await queries.getGroup({ id: groupId });
    expect(stored?.memberCount).toBe(601);
    // the light roster is partial: nothing it lacks was removed
    expect(await storedMemberIds()).toEqual(['~zod', '~nec', '~bud']);
    expect(stored?.syncedAt ?? null).toBeNull();
  });

  // role management and bot settings judge membership from the stored roster
  test('syncs whole for a caller that needs every seat', async () => {
    await queries.insertGroups({ groups: [group({ memberCount: 600 })] });
    const getGroupLight = vi.spyOn(api, 'getGroupLight');
    const getGroup = vi
      .spyOn(api, 'getGroup')
      .mockResolvedValue(
        group({ memberCount: 600, members: [member('~zod')] })
      );

    await syncGroup(groupId, undefined, { wholeRoster: true });

    expect(getGroup).toHaveBeenCalledWith(groupId);
    expect(getGroupLight).not.toHaveBeenCalled();
  });

  test('a whole roster that did not fully land is fetched again', async () => {
    await queries.insertGroups({ groups: [group({ memberCount: 600 })] });
    const getGroup = vi
      .spyOn(api, 'getGroup')
      .mockResolvedValue(
        group({ memberCount: 600, members: [member('~zod'), member('~nec')] })
      );
    const memberIds = dbIndex.getGroupMemberIds;
    let reads = 0;
    vi.spyOn(dbIndex, 'getGroupMemberIds').mockImplementation(
      async (...args) => {
        const ids = await memberIds(...args);
        if (args[0].seatedOnly) return ids;
        // the first attempt's completeness check finds ~nec missing
        return ++reads === 2 ? ids.filter((id) => id !== '~nec') : ids;
      }
    );

    await syncGroup(
      groupId,
      { priority: SyncPriority.High, retry: { startingDelay: 1 } },
      { wholeRoster: true }
    );

    expect(getGroup).toHaveBeenCalledTimes(2);
    expect((await queries.getGroup({ id: groupId }))?.syncedAt).toBeTruthy();
  });

  test.each([false, true])(
    'a whole sync covers an earlier light read (forced: %s)',
    async (force) => {
      await queries.insertGroups({ groups: [group({ memberCount: 600 })] });
      const finish = createDeferred<db.Group>();
      const getLight = vi
        .spyOn(api, 'getGroupLight')
        .mockReturnValueOnce(finish.promise)
        .mockResolvedValue(group({ memberCount: 600, title: 'New' }));
      const getGroup = vi
        .spyOn(api, 'getGroup')
        .mockResolvedValue(
          group({ memberCount: 600, title: 'New', members: [member('~zod')] })
        );

      const light = syncGroup(groupId);
      await vi.waitFor(() => expect(getLight).toHaveBeenCalled());
      await syncGroup(groupId, undefined, { force, wholeRoster: true });
      finish.resolve(group({ memberCount: 600, title: 'Before' }));
      await light;

      expect(getGroup).toHaveBeenCalledWith(groupId);
      expect(getLight).toHaveBeenCalledTimes(1);
      const stored = await queries.getGroup({ id: groupId });
      expect(stored?.title).toBe('New');
      expect(stored?.syncedAt).toBeTruthy();
    }
  );

  test('a light sync leaves seats and counts that moved while it was in flight', async () => {
    await queries.insertGroups({
      groups: [
        group({
          memberCount: 600,
          members: [member('~zod'), member('~nec'), member('~bud')],
        }),
      ],
    });
    vi.spyOn(api, 'getGroupLight').mockImplementation(async () => {
      await queries.removeChatMembers({
        chatId: groupId,
        contactIds: ['~nec'],
      });
      await queries.adjustGroupMemberCount({ groupId, delta: -1 });
      return group({
        memberCount: 600,
        members: [member('~zod'), member('~nec')],
      });
    });

    await syncGroup(groupId);

    expect(await storedMemberIds()).toEqual(['~zod', '~bud']);
    expect((await queries.getGroup({ id: groupId }))?.memberCount).toBe(599);
  });

  test('a light sync whose members did not land runs again', async () => {
    // a session that started after earlier tests' light syncs of this group
    updateSession({ startTime: Date.now() });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await queries.insertGroups({ groups: [group({ memberCount: 600 })] });
    const getGroupLight = vi
      .spyOn(api, 'getGroupLight')
      .mockResolvedValue(
        group({ memberCount: 600, members: [member('~zod'), member('~nec')] })
      );
    vi.spyOn(dbIndex, 'insertGroupMembersPage').mockRejectedValueOnce(
      new Error('write failed')
    );

    try {
      await expect(syncGroup(groupId)).rejects.toThrow('write failed');
      await syncGroup(groupId);
    } finally {
      updateSession(null);
    }

    expect(getGroupLight).toHaveBeenCalledTimes(2);
    expect(await storedMemberIds()).toEqual(['~zod', '~nec']);
  });

  test('a light sync stops writing once the account changes', async () => {
    await queries.insertGroups({
      groups: [group({ memberCount: 600, title: 'Before' })],
    });
    vi.spyOn(api, 'getGroupLight').mockResolvedValue(
      group({
        title: 'After',
        memberCount: 600,
        members: [member('~zod'), member('~nec')],
      })
    );
    const insert = dbIndex.insertGroups;
    vi.spyOn(dbIndex, 'insertGroups').mockImplementation(async (...args) => {
      const result = await insert(...args);
      updateInitializedClient(false);
      return result;
    });
    const writeMembers = vi.spyOn(dbIndex, 'insertGroupMembersPage');

    await syncGroup(groupId);

    expect(writeMembers).not.toHaveBeenCalled();
    expect((await queries.getGroup({ id: groupId }))?.title).toBe('Before');
  });

  test('syncs whole when the desk serves no pages', async () => {
    api.setDeskServesRosterPages(false);
    await queries.insertGroups({ groups: [group({ memberCount: 600 })] });
    const getGroupLight = vi.spyOn(api, 'getGroupLight');
    const getGroup = vi
      .spyOn(api, 'getGroup')
      .mockResolvedValue(
        group({ memberCount: 600, members: [member('~zod')] })
      );

    await syncGroup(groupId);

    expect(getGroup).toHaveBeenCalledWith(groupId);
    expect(getGroupLight).not.toHaveBeenCalled();
  });

  test('syncs a group under the threshold whole', async () => {
    await queries.insertGroups({ groups: [group({ memberCount: 40 })] });
    const getGroup = vi
      .spyOn(api, 'getGroup')
      .mockResolvedValue(group({ memberCount: 40, members: [member('~zod')] }));

    await syncGroup(groupId);

    expect(getGroup).toHaveBeenCalledWith(groupId);
  });
});

describe('syncGroupMembersPage', () => {
  // ~zod ~nec ~bud ~wes ~sev are 0 1 2 3 4 by @p value
  beforeEach(async () => {
    await queries.insertGroups({
      groups: [
        group({
          memberCount: 600,
          members: [
            member('~zod', { roleIds: ['admin'] }),
            member('~nec'),
            member('~bud'),
            member('~sev'),
            member('~per', { status: 'invited' }),
          ],
        }),
      ],
    });
  });

  test('drops seats the page should have held, and no others', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockResolvedValue(
      pageOf({
        total: 598,
        members: [
          member('~zod', { roleIds: ['admin'] }),
          member('~nec'),
          member('~wes'),
        ],
        next: '~wes',
      })
    );

    await syncGroupMembersPage({ groupId });

    // ~bud fell inside ~zod..~wes but wasn't on the page; ~sev lies past it,
    // and an invite holds no seat to page
    expect(await storedMemberIds()).toEqual([
      '~zod',
      '~nec',
      '~wes',
      '~sev',
      '~per',
    ]);
    const stored = await queries.getGroup({ id: groupId });
    expect(stored?.memberCount).toBe(598);
  });

  test('a last page reaches the end of the roster', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockResolvedValue(
      pageOf({
        total: 600,
        members: [member('~wes')],
        next: null,
      })
    );

    await syncGroupMembersPage({ groupId, after: '~nec' });

    expect(await storedMemberIds()).toEqual(['~zod', '~nec', '~wes', '~per']);
  });

  test('a role page replaces its members roles and removes no seats', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockResolvedValue(
      pageOf({
        total: 1,
        members: [member('~nec', { roleIds: ['admin'] })],
        next: null,
      })
    );

    await syncGroupMembersPage({ groupId, roleId: 'admin' });

    expect(await storedMemberIds()).toEqual([
      '~zod',
      '~nec',
      '~bud',
      '~sev',
      '~per',
    ]);
    const stored = await queries.getGroup({ id: groupId });
    const nec = stored?.members?.find((m) => m.contactId === '~nec');
    expect(nec?.roles?.map((role) => role.roleId)).toEqual(['admin']);
    expect(stored?.memberCount).toBe(600);
  });

  test('a role page takes the role from holders in its range it lacks', async () => {
    await queries.addChatMembersToRoles({
      groupId,
      contactIds: ['~nec', '~sev'],
      roleIds: ['admin'],
    });
    vi.spyOn(api, 'getGroupMembersPage').mockResolvedValue(
      pageOf({
        total: 3,
        members: [
          member('~zod', { roleIds: ['admin'] }),
          member('~bud', { roleIds: ['admin'] }),
        ],
        next: '~bud',
      })
    );

    await syncGroupMembersPage({ groupId, roleId: 'admin' });

    // ~nec is inside the page and missing from it; ~sev is past it
    const holders = await queries.getGroupMemberRoles({ groupId });
    expect(holders.map((row) => row.contactId).sort(compareShips)).toEqual([
      '~zod',
      '~bud',
      '~sev',
    ]);
    expect(await storedMemberIds()).toEqual([
      '~zod',
      '~nec',
      '~bud',
      '~sev',
      '~per',
    ]);
  });
});

describe('syncGroupMembersPage while the roster changes', () => {
  // ~zod ~nec ~bud ~wes ~sev ~per ~sut ~let ~ful are 0 through 8 by @p value
  beforeEach(async () => {
    await queries.insertGroups({
      groups: [
        group({
          memberCount: 600,
          members: [member('~zod'), member('~nec'), member('~bud')],
        }),
      ],
    });
  });

  // the page snapshots the roster before a live event lands, then arrives
  test('a repeatedly superseded page never advances the cursor', async () => {
    const stale = async () => {
      await applyUpdates({
        type: 'removeGroupMembers',
        groupId,
        ships: ['~let'],
      });
      return pageOf({ total: 600, next: '~let', members: [member('~let')] });
    };
    const fetch = vi
      .spyOn(api, 'getGroupMembersPage')
      .mockImplementationOnce(stale)
      .mockImplementationOnce(stale)
      .mockResolvedValue(pageOf({ total: 600, next: null, members: [] }));

    await expect(
      syncGroupMembersPage({ groupId, after: '~bud' })
    ).rejects.toThrow(/roster changed/i);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await storedMemberIds()).not.toContain('~let');
  });

  test('an old page cannot restore a role missing from a fresh roster', async () => {
    const page = { total: 600, next: '~nec' };
    vi.spyOn(api, 'getGroupMembersPage')
      .mockImplementationOnce(async () => {
        await applyUpdates({
          type: 'addGroup',
          group: group({ members: [member('~nec')] }),
        });
        return pageOf({
          ...page,
          members: [member('~nec', { roleIds: ['admin'] })],
        });
      })
      .mockResolvedValue(pageOf({ ...page, members: [member('~nec')] }));
    await syncGroupMembersPage({ groupId, after: '~zod' });
    const roles = await queries.getGroupMemberRoles({ groupId });
    expect(roles.some((role) => role.contactId === '~nec')).toBe(false);
  });

  test('a ship that joined and left during the fetch stays out of the page', async () => {
    vi.spyOn(api, 'getGroupMembersPage')
      .mockImplementationOnce(async () => {
        const ships = ['~let'];
        await applyUpdates(
          { type: 'addGroupMembers', groupId, ships },
          { type: 'removeGroupMembers', groupId, ships }
        );
        return pageOf({ total: 601, members: [member('~let')], next: '~let' });
      })
      .mockResolvedValue(
        pageOf({ total: 600, members: [member('~ful')], next: '~ful' })
      );

    const page = await syncGroupMembersPage({ groupId, after: '~bud' });
    expect(page.next).toBe('~ful');
    const ids = await storedMemberIds();
    expect(ids).toContain('~ful');
    expect(ids).not.toContain('~let');
    expect((await queries.getGroupSyncState({ groupId }))?.memberCount).toBe(
      600
    );
  });

  test('keeps a seat added while the page was in flight', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockImplementation(async () => {
      await queries.addChatMembers({
        chatId: groupId,
        contactIds: ['~let'],
        type: 'group',
        joinStatus: 'joined',
      });
      return pageOf({
        total: 600,
        members: [member('~zod'), member('~nec')],
        next: '~ful',
      });
    });

    await syncGroupMembersPage({ groupId });

    // ~bud was stored before the fetch and missing from it, so it left
    expect(await storedMemberIds()).toEqual(['~zod', '~nec', '~let']);
  });

  test('does not bring back a seat removed while the page was in flight', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockImplementation(async () => {
      await queries.removeChatMembers({
        chatId: groupId,
        contactIds: ['~nec'],
      });
      return pageOf({
        total: 600,
        members: [member('~zod'), member('~nec'), member('~bud')],
        next: '~ful',
      });
    });

    await syncGroupMembersPage({ groupId });

    expect(await storedMemberIds()).toEqual(['~zod', '~bud']);
  });

  test('leaves a count a live event moved while the page was in flight', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockImplementation(async () => {
      await queries.adjustGroupMemberCount({ groupId, delta: 1 });
      return pageOf({
        total: 598,
        members: [member('~zod'), member('~nec'), member('~bud')],
        next: '~ful',
      });
    });

    await syncGroupMembersPage({ groupId });

    expect((await queries.getGroup({ id: groupId }))?.memberCount).toBe(601);
  });

  test('keeps roles a live event changed while the page was in flight', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockImplementation(async () => {
      await queries.addChatMembersToRoles({
        groupId,
        contactIds: ['~nec'],
        roleIds: ['admin'],
      });
      return pageOf({
        total: 600,
        members: [
          member('~zod'),
          member('~nec'),
          member('~bud', { roleIds: ['admin'] }),
        ],
        next: '~ful',
      });
    });

    await syncGroupMembersPage({ groupId });

    const roles = await queries.getGroupMemberRoles({ groupId });
    expect(roles.map((row) => row.contactId).sort(compareShips)).toEqual([
      '~nec',
      '~bud',
    ]);
  });

  test('keeps a role a live event granted while a role page was in flight', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockImplementation(async () => {
      await queries.addChatMembersToRoles({
        groupId,
        contactIds: ['~bud'],
        roleIds: ['admin'],
      });
      return pageOf({
        total: 1,
        members: [member('~nec', { roleIds: ['admin'] })],
        next: null,
      });
    });

    await syncGroupMembersPage({ groupId, roleId: 'admin' });

    const holders = await queries.getGroupMemberRoles({ groupId });
    expect(holders.map((row) => row.contactId).sort(compareShips)).toEqual([
      '~nec',
      '~bud',
    ]);
  });

  test('applies role changes made mid-fetch one role at a time', async () => {
    const roles = ['admin', 'mods', 'ops'].map((id) => ({
      id,
      groupId,
      title: id,
    }));
    await queries.insertGroups({
      groups: [
        group({
          memberCount: 600,
          roles,
          members: [
            member('~zod'),
            member('~nec', { roleIds: ['admin'] }),
            member('~bud'),
          ],
        }),
      ],
    });
    vi.spyOn(api, 'getGroupMembersPage').mockImplementation(async () => {
      await queries.removeChatMembersFromRoles({
        groupId,
        contactIds: ['~nec'],
        roleIds: ['admin'],
      });
      await queries.addChatMembersToRoles({
        groupId,
        contactIds: ['~nec'],
        roleIds: ['mods'],
      });
      // the page predates both, and knows of a grant made while we were away
      return pageOf({
        total: 600,
        members: [
          member('~zod'),
          member('~nec', { roleIds: ['admin', 'ops'] }),
          member('~bud'),
        ],
        next: '~ful',
      });
    });

    await syncGroupMembersPage({ groupId });

    const nec = (await queries.getGroupMemberRoles({ groupId }))
      .filter((row) => row.contactId === '~nec')
      .map((row) => row.roleId)
      .sort();
    expect(nec).toEqual(['mods', 'ops']);
  });

  // the members screen gives up on its pages when it closes
  test('writes nothing for a caller that gave up on the page', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.spyOn(api, 'getGroupMembersPage').mockResolvedValue(
      pageOf({
        total: 598,
        members: [member('~zod'), member('~wes')],
        next: '~wes',
      })
    );

    await syncGroupMembersPage(
      { groupId },
      { priority: SyncPriority.Medium, abortSignal: controller.signal }
    );

    expect(await storedMemberIds()).toEqual(['~zod', '~nec', '~bud']);
    expect((await queries.getGroup({ id: groupId }))?.memberCount).toBe(600);
  });

  test('a page write that fails throws', async () => {
    const unwritable = {
      ...member('~wes'),
      contactId: null,
    } as unknown as db.ChatMember;

    await expect(
      queries.insertGroupMembersPage({
        groupId,
        members: [member('~nec'), unwritable],
      })
    ).rejects.toThrow();
  });

  test('stops writing once the account changes mid-page', async () => {
    vi.spyOn(api, 'getGroupMembersPage').mockResolvedValue(
      pageOf({
        total: 598,
        members: [member('~zod'), member('~wes')],
        next: '~wes',
      })
    );
    const insert = dbIndex.insertGroupMembersPage;
    vi.spyOn(dbIndex, 'insertGroupMembersPage').mockImplementation(
      async (...args) => {
        const result = await insert(...args);
        updateInitializedClient(false);
        return result;
      }
    );

    await syncGroupMembersPage({ groupId });

    // ~nec would have been reconciled away, and the count updated
    expect(await storedMemberIds()).toEqual(['~zod', '~nec', '~bud']);
    expect((await queries.getGroup({ id: groupId }))?.memberCount).toBe(600);
  });
});

test('compareShips orders by @p value, non-ships last', () => {
  expect(
    ['~sampel-palnet', 'nope', '~wes', '~zod', '~nec'].sort(compareShips)
  ).toEqual(['~zod', '~nec', '~wes', '~sampel-palnet', 'nope']);
});

test('suggestions include three joined groups but stop at the fourth', async () => {
  const ids = ['~zod/a', '~zod/b', '~zod/c'];
  await queries.insertGroups({
    groups: [
      ...ids.map((id) => group({ id, roles: [] })),
      group({ id: '~zod/d', roles: [], currentUserIsMember: false }),
    ],
  });
  expect((await queries.getSuggestionGroupIds()).sort()).toEqual(ids);
  await queries.updateGroup({ id: '~zod/d', currentUserIsMember: true });
  expect(await queries.getSuggestionGroupIds()).toEqual([]);
});

test('a group at the local threshold is eligible when its count is unknown', async () => {
  await queries.insertGroups({
    groups: [
      group({ memberCount: null, members: [member('~zod'), member('~bus')] }),
    ],
  });
  const [small] = await queries.getGroupsWithMemberThreshold(2);
  expect(small.members.map((m) => m.contactId).sort()).toEqual([
    '~bus',
    '~zod',
  ]);
  expect(await queries.getGroupsWithMemberThreshold(1)).toEqual([]);
});

test('getGroupsWithMemberThreshold reads the count, not the stored roster', async () => {
  await queries.insertGroups({
    groups: [group({ memberCount: 11000, members: [member('~zod')] })],
  });
  expect(await queries.getGroupsWithMemberThreshold(14)).toEqual([]);
});

// invites count toward the stored rows but not the seat count
test('getGroupsWithMemberThreshold keeps out a group padded with invites', async () => {
  const invited = Array.from({ length: 20 }, (_, i) =>
    member(`~invited-${i}`, { status: 'invited' })
  );
  await queries.insertGroups({
    groups: [group({ memberCount: 3, members: [member('~zod'), ...invited] })],
  });
  expect(await queries.getGroupsWithMemberThreshold(14)).toEqual([]);
});
