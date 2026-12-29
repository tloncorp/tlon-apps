import * as $ from 'drizzle-orm';
import { describe, expect, test } from 'vitest';

import { getClient, setupDatabaseTestSuite } from '../test/helpers';
import * as queries from './queries';
import * as schema from './schema';
import type { Group } from './types';

setupDatabaseTestSuite();

const groupId = '~bus/role-memberships';
const membership = { groupId, contactId: '~zod', roleId: 'moderator' };
const baseGroup: Group = {
  id: groupId,
  currentUserIsMember: true,
  currentUserIsHost: false,
  hostUserId: '~bus',
};
const group: Group = {
  ...baseGroup,
  roles: [{ id: membership.roleId, groupId }],
  members: [
    {
      chatId: groupId,
      contactId: membership.contactId,
      membershipType: 'group',
      roles: [membership],
    },
  ],
};

async function memberships() {
  return getClient()!.query.chatMemberGroupRoles.findMany({
    orderBy: [
      $.asc(schema.chatMemberGroupRoles.groupId),
      $.asc(schema.chatMemberGroupRoles.contactId),
      $.asc(schema.chatMemberGroupRoles.roleId),
    ],
  });
}

test('a refreshed seat drops a revoked role without clearing other seats or groups', async () => {
  const otherGroup = '~bus/other';
  const otherMember = { ...membership, contactId: '~ten' };
  const otherSeat = { ...membership, groupId: otherGroup };
  await queries.insertGroups({
    groups: [group, { ...baseGroup, id: otherGroup }],
  });
  await getClient()!
    .insert(schema.chatMemberGroupRoles)
    .values([otherMember, otherSeat]);
  const seat = group.members![0];
  const snapshot = (roles: typeof seat.roles) =>
    queries.insertGroups({
      groups: [{ ...group, members: [{ ...seat, roles }] }],
    });
  // A partial update can omit roles. An explicit empty list is authoritative.
  await snapshot(undefined);
  expect(await memberships()).toContainEqual(membership);
  await snapshot([]);
  expect(await memberships()).toEqual([otherSeat, otherMember]);
  await snapshot([membership]);
  expect(await memberships()).toContainEqual(membership);
});

test('a rolled-back member write stops the snapshot before it replaces roles', async () => {
  await queries.insertGroups({ groups: [group] });
  // A disk I/O error can end the transaction inside SQLite. Another write
  // would then commit on its own, outside the failed snapshot.
  await getClient()!
    .run($.sql`CREATE TRIGGER reject_member BEFORE INSERT ON group_members
    BEGIN SELECT RAISE(ROLLBACK, 'member write failed'); END`);

  const seat = { ...group.members![0], roles: [] };
  await expect(
    queries.insertGroups({ groups: [{ ...group, members: [seat] }] })
  ).rejects.toThrow('member write failed');
  expect(await memberships()).toEqual([membership]);
});

describe('addChatMembersToRoles', () => {
  test.each(['optimistic assignment', 'group snapshot'])(
    'accepts a repeated assignment after %s',
    async (source) => {
      if (source === 'optimistic assignment') {
        await queries.insertGroups({ groups: [baseGroup] });
        await queries.addMembersToRole({
          groupId,
          roleId: membership.roleId,
          contactIds: [membership.contactId],
        });
      } else {
        await queries.insertGroups({ groups: [group] });
      }
      expect(await memberships()).toEqual([membership]);

      for (let i = 0; i < 2; i++) {
        await queries.addChatMembersToRoles({
          groupId,
          contactIds: [membership.contactId],
          roleIds: [membership.roleId],
        });
      }
      expect(await memberships()).toEqual([membership]);
    }
  );

  test('retains existing memberships and inserts every new pair in a mixed batch', async () => {
    const otherGroupId = '~bus/other-group';
    await queries.insertGroups({
      groups: [group, { ...baseGroup, id: otherGroupId }],
    });
    await queries.addMembersToRole({
      groupId: otherGroupId,
      contactIds: [membership.contactId],
      roleId: membership.roleId,
    });

    await queries.addChatMembersToRoles({
      groupId,
      contactIds: ['~zod', '~nec', '~nec'],
      roleIds: ['moderator', 'writer', 'writer'],
    });

    expect(await memberships()).toEqual([
      { ...membership, groupId: otherGroupId },
      { groupId, contactId: '~nec', roleId: 'moderator' },
      { groupId, contactId: '~nec', roleId: 'writer' },
      membership,
      { groupId, contactId: '~zod', roleId: 'writer' },
    ]);
  });

  test.each([
    { contactIds: [], roleIds: ['moderator'] },
    { contactIds: ['~zod'], roleIds: [] },
    { contactIds: [], roleIds: [] },
  ])('accepts an empty assignment: %j', async (assignment) => {
    await queries.insertGroups({ groups: [group] });
    await queries.addChatMembersToRoles({ groupId, ...assignment });
    expect(await memberships()).toEqual([membership]);
  });

  test('still rejects a genuine foreign-key violation', async () => {
    const client = getClient()!;
    client.run($.sql`PRAGMA foreign_keys = ON`);
    try {
      await expect(
        queries.addChatMembersToRoles({
          groupId: '~bus/missing-group',
          contactIds: ['~zod'],
          roleIds: ['moderator'],
        })
      ).rejects.toThrow(/FOREIGN KEY constraint failed/);
      expect(await memberships()).toEqual([]);
    } finally {
      client.run($.sql`PRAGMA foreign_keys = OFF`);
    }
  });
});
