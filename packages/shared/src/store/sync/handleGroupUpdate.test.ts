import * as api from '@tloncorp/api';
import * as $ from 'drizzle-orm';
import { expect, test, vi } from 'vitest';

import { batchEffects } from '../../db/query';
import * as queries from '../../db/queries';
import * as schema from '../../db/schema';
import { getClient, setupDatabaseTestSuite } from '../../test/helpers';
import { handleGroupUpdate } from './sync';

setupDatabaseTestSuite();

async function insertWorkspace() {
  const groupId = '~bus/work';
  const channelId = 'chat/~bus/general';
  await queries.insertGroups({
    groups: [
      {
        id: groupId,
        hostUserId: '~bus',
        currentUserIsHost: false,
        currentUserIsMember: true,
        channels: [
          { id: channelId, groupId, type: 'chat', currentUserIsMember: true },
        ],
      },
    ],
  });
  return { groupId, channelId };
}

test('a workspace deleted on another client loses its channel pins', async () => {
  const db = getClient()!;
  db.run($.sql`PRAGMA foreign_keys = OFF`);
  const { groupId, channelId } = await insertWorkspace();
  await queries.insertPinnedItem({ itemId: channelId, type: 'channel' });
  await batchEffects('delete group', (ctx) =>
    handleGroupUpdate({ type: 'deleteGroup', groupId }, ctx)
  );
  expect(await queries.getPinnedItems()).toEqual([]);
  expect(
    await queries.workspaceTargetsExist({
      channelIds: [channelId],
      groupIds: [],
    })
  ).toBe(false);
});

test('cached workspace screens stop restoring when init reports a lost membership', async () => {
  const { groupId, channelId } = await insertWorkspace();
  const group = { channelIds: [], groupIds: [groupId] };
  const channel = { channelIds: [channelId], groupIds: [] };
  expect(await queries.workspaceTargetsExist(group)).toBe(true);
  expect(await queries.workspaceTargetsExist(channel)).toBe(true);
  await queries.setLeftGroups({ joinedGroupIds: [] });
  expect(await queries.workspaceTargetsExist(group)).toBe(false);
  expect(await queries.workspaceTargetsExist(channel)).toBe(false);
});

test('admin role changes update only the named roles in this group', async () => {
  const db = getClient()!;
  const groupId = '~bus/first';
  const otherId = '~bus/second';
  await queries.insertGroups({
    groups: [groupId, otherId].map((id) => ({
      id,
      hostUserId: '~bus',
      currentUserIsHost: false,
      currentUserIsMember: true,
      roles: ['owners', 'leads', 'design'].map((roleId) => ({
        id: roleId,
        groupId: id,
        isAdmin: false,
      })),
    })),
  });
  for (const isAdmin of [true, false]) {
    await batchEffects('test:setRoleAdmin', (ctx) =>
      handleGroupUpdate(
        {
          type: 'setRoleAdmin',
          groupId,
          roleIds: ['owners', 'leads'],
          isAdmin,
        },
        ctx
      )
    );
    const changed = await db.query.groupRoles.findMany({
      where: $.eq(schema.groupRoles.isAdmin, true),
    });
    expect(changed.map((role) => [role.groupId, role.id]).sort()).toEqual(
      isAdmin
        ? [
            [groupId, 'leads'],
            [groupId, 'owners'],
          ]
        : []
    );
  }
});

test('duplicate role assignments still refresh the group and unreads', async () => {
  const groupId = '~bus/role-echo';
  const membership = { groupId, contactId: '~zod', roleId: 'moderator' };
  const group = {
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  };
  await queries.insertGroups({ groups: [group] });
  await queries.addMembersToRole({
    groupId,
    roleId: membership.roleId,
    contactIds: [membership.contactId],
  });
  const getGroup = vi.spyOn(api, 'getGroup').mockResolvedValue({
    ...group,
    title: 'Refreshed group',
  });
  const getUnreads = vi
    .spyOn(api, 'getGroupAndChannelUnreads')
    .mockResolvedValue({
      groupUnreads: [],
      channelUnreads: [],
      threadActivity: [],
    });

  try {
    for (let i = 0; i < 2; i++) {
      await batchEffects('test:role-assignment-echo', (ctx) =>
        handleGroupUpdate(
          {
            type: 'addGroupMembersToRole',
            groupId,
            ships: [membership.contactId, '~nec'],
            roles: [membership.roleId],
          },
          ctx
        )
      );
    }

    expect(getGroup).toHaveBeenCalledTimes(2);
    expect(getGroup).toHaveBeenCalledWith(groupId);
    expect(getUnreads).toHaveBeenCalledTimes(2);
    expect((await queries.getGroup({ id: groupId }))?.title).toBe(
      'Refreshed group'
    );
    expect(await getClient()!.query.chatMemberGroupRoles.findMany()).toEqual(
      expect.arrayContaining([membership, { ...membership, contactId: '~nec' }])
    );
    expect(
      await getClient()!.query.chatMemberGroupRoles.findMany()
    ).toHaveLength(2);
  } finally {
    getGroup.mockRestore();
    getUnreads.mockRestore();
  }
});

// `addChannelToNavSection` events carry both a bare backend zone id
// (`sectionId`) and a prefixed local DB id (`navSectionId =
// `${groupId}-${sectionId}``). The handler must use `navSectionId` for
// every DB write — the FK on `group_nav_section_channels.groupNavSectionId`
// targets `group_nav_sections.id`, which is the prefixed form.
test('addChannelToNavSection writes the prefixed nav-section-id and removes existing dupes', async () => {
  const groupId = '~bus/test-group';
  const channelId = 'chat/~bus/example';
  const defaultNavSectionId = `${groupId}-default`;
  const customNavSectionId = `${groupId}-abc`;

  const client = getClient();
  if (!client) throw new Error('test db client not initialized');

  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  });
  await client.insert(schema.groupNavSections).values([
    { id: defaultNavSectionId, sectionId: 'default', groupId },
    { id: customNavSectionId, sectionId: 'abc', groupId },
  ]);
  await client.insert(schema.channels).values({
    id: channelId,
    type: 'chat',
    groupId,
  });
  // Seed the duplicate state we want the handler to clean up.
  await client.insert(schema.groupNavSectionChannels).values([
    {
      groupNavSectionId: defaultNavSectionId,
      channelId,
      channelIndex: 0,
    },
    {
      groupNavSectionId: customNavSectionId,
      channelId,
      channelIndex: 0,
    },
  ]);

  await batchEffects('test:addChannelToNavSection', async (ctx) => {
    await handleGroupUpdate(
      {
        type: 'addChannelToNavSection',
        channelId,
        groupId,
        navSectionId: customNavSectionId,
        sectionId: 'abc',
      },
      ctx
    );
  });

  const allRowsForChannel = await client.query.groupNavSectionChannels.findMany(
    {
      where: $.eq(schema.groupNavSectionChannels.channelId, channelId),
    }
  );

  // Exactly one row for the channel after the dedupe.
  expect(allRowsForChannel).toHaveLength(1);
  // ...and it points at the prefixed nav-section-id, not the bare zone id.
  expect(allRowsForChannel[0]?.groupNavSectionId).toBe(customNavSectionId);

  // Defensive: no row was written under the bare backend zone id.
  const rowsWithBareZoneId =
    await client.query.groupNavSectionChannels.findMany({
      where: $.eq(schema.groupNavSectionChannels.groupNavSectionId, 'abc'),
    });
  expect(rowsWithBareZoneId).toHaveLength(0);
});

// When the channel named by an `addChannelToNavSection` event is already
// persisted in `update.navSectionId`, processing the event must be a no-op
// — including not perturbing the `channelIndex` of any other channels in
// the target section. Without idempotency, replayed subscription events
// repeatedly shift indices via the helper's UPDATE-then-INSERT-onConflict
// pattern and corrupt ordering metadata.
test('addChannelToNavSection is idempotent on replay and does not shift target-section indexes', async () => {
  const groupId = '~bus/test-group';
  const channelA = 'chat/~bus/alpha';
  const channelB = 'chat/~bus/bravo';
  const customNavSectionId = `${groupId}-abc`;

  const client = getClient();
  if (!client) throw new Error('test db client not initialized');

  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  });
  await client
    .insert(schema.groupNavSections)
    .values([{ id: customNavSectionId, sectionId: 'abc', groupId }]);
  await client.insert(schema.channels).values([
    { id: channelA, type: 'chat', groupId },
    { id: channelB, type: 'chat', groupId },
  ]);
  // Both channels are already in the target section.
  await client.insert(schema.groupNavSectionChannels).values([
    {
      groupNavSectionId: customNavSectionId,
      channelId: channelA,
      channelIndex: 0,
    },
    {
      groupNavSectionId: customNavSectionId,
      channelId: channelB,
      channelIndex: 1,
    },
  ]);

  const snapshotIndexes = async () => {
    const rows = await client.query.groupNavSectionChannels.findMany({
      where: $.eq(
        schema.groupNavSectionChannels.groupNavSectionId,
        customNavSectionId
      ),
    });
    return Object.fromEntries(
      rows.map((r) => [r.channelId as string, r.channelIndex])
    );
  };

  const before = await snapshotIndexes();
  expect(before).toEqual({ [channelA]: 0, [channelB]: 1 });

  // Process the event twice.
  for (let i = 0; i < 2; i++) {
    await batchEffects(`test:replay-${i}`, async (ctx) => {
      await handleGroupUpdate(
        {
          type: 'addChannelToNavSection',
          channelId: channelA,
          groupId,
          navSectionId: customNavSectionId,
          sectionId: 'abc',
        },
        ctx
      );
    });
  }

  // Membership row count for the target section is stable.
  const targetRowsAfter = await client.query.groupNavSectionChannels.findMany({
    where: $.eq(
      schema.groupNavSectionChannels.groupNavSectionId,
      customNavSectionId
    ),
  });
  expect(targetRowsAfter).toHaveLength(2);

  // No new row was created under the bare backend zone id.
  const rowsWithBareZoneId =
    await client.query.groupNavSectionChannels.findMany({
      where: $.eq(schema.groupNavSectionChannels.groupNavSectionId, 'abc'),
    });
  expect(rowsWithBareZoneId).toHaveLength(0);

  // All target-section channelIndex values are unchanged from the seed.
  const after = await snapshotIndexes();
  expect(after).toEqual(before);
});

// The handler dedups other-section memberships before inserting into the
// target section. Both writes must share a transaction: if the insert
// fails (e.g. the target nav section row hasn't been applied locally yet
// and FK enforcement rejects the insert), the dedup delete must roll back
// so the channel isn't left orphaned in no section.
test('addChannelToNavSection rolls back the dedup delete if the insert fails', async () => {
  const groupId = '~bus/test-group';
  const channelId = 'chat/~bus/example';
  const sectionADbId = `${groupId}-default`;
  const missingSectionDbId = `${groupId}-not-yet-synced`;

  const client = getClient();
  if (!client) throw new Error('test db client not initialized');

  // Enable FK enforcement so the insert against a nonexistent target
  // nav-section row triggers a real FK violation. The migration setup
  // doesn't enable foreign_keys by default; enabling here keeps the
  // toggle scoped to this test.
  client.run($.sql`PRAGMA foreign_keys = ON`);

  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  });
  // Only section A exists locally — the event will name a section that
  // hasn't been applied yet.
  await client
    .insert(schema.groupNavSections)
    .values([{ id: sectionADbId, sectionId: 'default', groupId }]);
  await client.insert(schema.channels).values({
    id: channelId,
    type: 'chat',
    groupId,
  });
  await client.insert(schema.groupNavSectionChannels).values([
    {
      groupNavSectionId: sectionADbId,
      channelId,
      channelIndex: 0,
    },
  ]);

  await expect(
    batchEffects('test:rollback-fk', async (ctx) => {
      await handleGroupUpdate(
        {
          type: 'addChannelToNavSection',
          channelId,
          groupId,
          navSectionId: missingSectionDbId,
          sectionId: 'not-yet-synced',
        },
        ctx
      );
    })
  ).rejects.toThrow();

  // The dedup delete was rolled back — the channel still belongs to
  // section A locally instead of being orphaned in no section.
  const rows = await client.query.groupNavSectionChannels.findMany({
    where: $.eq(schema.groupNavSectionChannels.channelId, channelId),
  });
  expect(rows).toHaveLength(1);
  expect(rows[0]?.groupNavSectionId).toBe(sectionADbId);
});

test('addChannel propagates group sync failures for normal channels', async () => {
  const groupId = '~bus/test-group';
  const channelId = 'chat/~bus/example';

  const client = getClient();
  if (!client) throw new Error('test db client not initialized');

  const getGroup = vi
    .spyOn(api, 'getGroup')
    .mockRejectedValue(new Error('missing v2 group scry'));
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  });

  try {
    await expect(
      batchEffects('test:add-channel-sync-failure', async (ctx) => {
        await handleGroupUpdate(
          {
            type: 'addChannel',
            channel: {
              id: channelId,
              type: 'chat',
              groupId,
              currentUserIsMember: false,
            },
          },
          ctx
        );
      })
    ).rejects.toThrow('missing v2 group scry');
  } finally {
    consoleError.mockRestore();
    getGroup.mockRestore();
  }
});

test('editGroupBlob writes and clears the group blob column', async () => {
  const groupId = '~bus/blob-group';

  const client = getClient();
  if (!client) throw new Error('test db client not initialized');

  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  });

  const blob = '{"custom":"payload"}';
  await batchEffects('test:editGroupBlob', async (ctx) => {
    await handleGroupUpdate({ type: 'editGroupBlob', groupId, blob }, ctx);
  });

  let group = await client.query.groups.findFirst({
    where: $.eq(schema.groups.id, groupId),
  });
  expect(group?.blob).toBe(blob);

  await batchEffects('test:editGroupBlob-clear', async (ctx) => {
    await handleGroupUpdate(
      { type: 'editGroupBlob', groupId, blob: null },
      ctx
    );
  });

  group = await client.query.groups.findFirst({
    where: $.eq(schema.groups.id, groupId),
  });
  expect(group?.blob).toBeNull();
});

// Omitting the blob key must not clear a stored blob; an explicit null must.
test('addGroup preserves the blob on blob-less upserts and clears on null', async () => {
  const groupId = '~bus/blob-upsert-group';
  const base = {
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  };

  const client = getClient();
  if (!client) throw new Error('test db client not initialized');

  const blob = '{"custom":"payload"}';
  await batchEffects('test:addGroup-blob', async (ctx) => {
    await handleGroupUpdate(
      { type: 'addGroup', group: { ...base, blob } },
      ctx
    );
  });

  // blob-less upsert leaves it alone
  await batchEffects('test:addGroup-no-blob', async (ctx) => {
    await handleGroupUpdate({ type: 'addGroup', group: { ...base } }, ctx);
  });
  let group = await client.query.groups.findFirst({
    where: $.eq(schema.groups.id, groupId),
  });
  expect(group?.blob).toBe(blob);

  // explicit null clears
  await batchEffects('test:addGroup-null-blob', async (ctx) => {
    await handleGroupUpdate(
      { type: 'addGroup', group: { ...base, blob: null } },
      ctx
    );
  });
  group = await client.query.groups.findFirst({
    where: $.eq(schema.groups.id, groupId),
  });
  expect(group?.blob).toBeNull();
});

// A role created after a member has already joined only ever reaches that
// member as an `addRole` subscription event — it is not in the group snapshot
// they synced at join time. If the insert throws, the role stays invisible to
// every existing member.
test('addRole lands a group_roles row for a group the user already joined', async () => {
  const groupId = '~bus/late-role-group';

  const client = getClient();
  if (!client) throw new Error('test db client not initialized');

  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  });

  await batchEffects('test:addRole', async (ctx) => {
    await handleGroupUpdate(
      {
        type: 'addRole',
        groupId,
        roleId: 'moderator',
        meta: {
          title: 'Moderator',
          description: 'Keeps the peace',
          iconImage: 'https://example.com/icon.png',
          iconImageColor: null,
          coverImage: null,
          coverImageColor: '#ff0000',
        },
      },
      ctx
    );
  });

  const roles = await client.query.groupRoles.findMany({
    where: $.eq(schema.groupRoles.groupId, groupId),
  });
  expect(roles.map((r) => r.id)).toEqual(['moderator']);
  expect(roles[0]?.title).toBe('Moderator');
  // Images land under the client column names, not the wire's image/cover.
  expect(roles[0]?.iconImage).toBe('https://example.com/icon.png');
  expect(roles[0]?.coverImageColor).toBe('#ff0000');

  // `editRole` on the same role updates it in place rather than duplicating,
  // and an edit that clears the images clears the stored columns.
  await batchEffects('test:editRole', async (ctx) => {
    await handleGroupUpdate(
      {
        type: 'editRole',
        groupId,
        roleId: 'moderator',
        meta: {
          title: 'Mod',
          description: 'Still keeps the peace',
          iconImage: null,
          iconImageColor: null,
          coverImage: null,
          coverImageColor: null,
        },
      },
      ctx
    );
  });

  const editedRoles = await client.query.groupRoles.findMany({
    where: $.eq(schema.groupRoles.groupId, groupId),
  });
  expect(editedRoles).toHaveLength(1);
  expect(editedRoles[0]?.title).toBe('Mod');
  expect(editedRoles[0]?.description).toBe('Still keeps the peace');
  expect(editedRoles[0]?.iconImage).toBeNull();
  expect(editedRoles[0]?.coverImageColor).toBeNull();

  await batchEffects('test:deleteRole', async (ctx) => {
    await handleGroupUpdate(
      { type: 'deleteRole', groupId, roleId: 'moderator' },
      ctx
    );
  });

  const remainingRoles = await client.query.groupRoles.findMany({
    where: $.eq(schema.groupRoles.groupId, groupId),
  });
  expect(remainingRoles).toEqual([]);
});

// Most group payloads carry no member count; upserting one must not clear the
// count init stored, since the roster init stores is truncated to 15.
test('addGroup keeps a stored member count when the payload has none', async () => {
  const groupId = '~bus/count-upsert-group';
  const base = {
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  };

  await queries.insertGroups({ groups: [{ ...base, memberCount: 40 }] });
  await batchEffects('test:addGroup-no-count', (ctx) =>
    handleGroupUpdate({ type: 'addGroup', group: { ...base } }, ctx)
  );
  expect((await queries.getGroup({ id: groupId }))?.memberCount).toBe(40);

  await batchEffects('test:addGroup-count', (ctx) =>
    handleGroupUpdate(
      { type: 'addGroup', group: { ...base, memberCount: 41 } },
      ctx
    )
  );
  expect((await queries.getGroup({ id: groupId }))?.memberCount).toBe(41);
});

test('seat events move a known member count and leave an unknown one null', async () => {
  const known = '~bus/count-seat-known';
  const unknown = '~bus/count-seat-unknown';
  const base = {
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~bus',
  };
  await queries.insertGroups({
    groups: [
      { ...base, id: known, memberCount: 40 },
      { ...base, id: unknown },
    ],
  });

  for (const groupId of [known, unknown]) {
    await batchEffects('test:seat-add', (ctx) =>
      handleGroupUpdate(
        { type: 'addGroupMembers', groupId, ships: ['~nec', '~wes'] },
        ctx
      )
    );
    await batchEffects('test:seat-del', (ctx) =>
      handleGroupUpdate(
        { type: 'removeGroupMembers', groupId, ships: ['~nec'] },
        ctx
      )
    );
  }

  expect((await queries.getGroup({ id: known }))?.memberCount).toBe(41);
  expect((await queries.getGroup({ id: unknown }))?.memberCount).toBeNull();
});

// Only foreign previews carry a count; the /gangs preview syncGroupPreviews
// fetches doesn't, and must not clear it.
test('setUnjoinedGroups keeps a member count through a count-less preview', async () => {
  const groupId = '~bus/count-unjoined-group';
  const base = {
    id: groupId,
    currentUserIsMember: false,
    currentUserIsHost: false,
    hostUserId: '~bus',
  };

  await batchEffects('test:unjoined-count', (ctx) =>
    handleGroupUpdate(
      { type: 'setUnjoinedGroups', groups: [{ ...base, memberCount: 40 }] },
      ctx
    )
  );
  await batchEffects('test:unjoined-no-count', (ctx) =>
    handleGroupUpdate(
      { type: 'setUnjoinedGroups', groups: [{ ...base, title: 'Previewed' }] },
      ctx
    )
  );

  const group = await queries.getGroup({ id: groupId });
  expect(group?.title).toBe('Previewed');
  expect(group?.memberCount).toBe(40);
});
