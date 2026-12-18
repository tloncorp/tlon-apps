import { QueryObserver } from '@tanstack/react-query';
import {
  ACTIVITY_SOURCE_PAGESIZE,
  directoryToClientProfiles,
} from '@tloncorp/api';
import { scry, toClientGroups } from '@tloncorp/api';
import type { ContactsDirectoryScryResult1 } from '@tloncorp/api/urbit/contact';
import type * as ub from '@tloncorp/api/urbit/groups';
import type { Database } from 'better-sqlite3';
import * as $ from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { afterEach, describe, expect, test, vi } from 'vitest';

import * as schema from '../db/schema';
import { useDebugStore } from '../debug';
import { AnalyticsEvent } from '../domain';
import { getProjectMainChat } from '../logic/projectWorkspace';
import { perfRefresh } from '../perfLog';
import { countUnseenActivity } from '../store/activityBadges';
import { syncContacts, syncGroup, syncInitData } from '../store/sync';
import {
  getInitializedClient,
  updateInitializedClient,
} from '../store/session';
import { keyFromQueryDeps } from '../store/useKeyFromQueryDeps';
import contactBookResponse from '../test/contactBook.json';
import contactsDirectoryResponse from '../test/contactsDirectory.json';
import groupsResponse from '../test/groups.json';
import {
  getClient,
  resetDb,
  setScryOutputs,
  setupDatabaseTestSuite,
} from '../test/helpers';
import initResponse from '../test/init.json';
import { makeNotesNote, makeNotesNotebook } from '../test/notesFixtures';
import suggestedContactsResponse from '../test/suggestedContacts.json';
import { flush } from './changeListener';
import { setClient } from './client';
import * as queries from './queries';
import { batchEffects } from './query';
import { queryClient } from './reactQuery';
import {
  ActivityEvent,
  Attestation,
  ChannelUnread,
  Chat,
  Contact,
  GroupUnread,
  Post,
  ThreadUnreadState,
  VolumeSettings,
} from './types';

const groupsData = toClientGroups(
  groupsResponse as unknown as Record<string, ub.GroupV11>,
  true
);

setupDatabaseTestSuite();
afterEach(() => useDebugStore.setState({ errorLogger: null }));

test('inserts a group', async () => {
  const groupData = groupsData[3];
  await queries.insertGroups({ groups: [groupData] });
  const roles = await queries.getAllGroupRoles();
  expect(roles.length).toEqual(groupData.roles?.length);
  const result = await queries.getGroup({ id: groupData.id });
  expect(result?.id).toBe(groupData.id);
  await queries.insertGroups({ groups: [groupData] });
});

test('post analytics classify groups using at most two joined channels', async () => {
  const groupId = '~zod/conversation';
  const id = 'chat/~zod/general';
  await queries.insertGroups({
    groups: [
      {
        id: groupId,
        hostUserId: '~zod',
        currentUserIsMember: true,
        currentUserIsHost: true,
        privacy: 'secret',
        channels: [
          { id, groupId, type: 'chat', currentUserIsMember: true },
          {
            id: 'chat/~zod/closed',
            groupId,
            type: 'chat',
            currentUserIsMember: false,
          },
        ],
      },
    ],
  });
  expect((await queries.getPostActionChannel(id))?.group).toEqual({
    id: groupId,
    privacy: 'secret',
    channels: [{ id }],
  });
  await queries.insertChannels(
    ['one', 'two'].map((name) => ({
      id: 'chat/~zod/' + name,
      type: 'chat' as const,
      groupId,
      currentUserIsMember: true,
    }))
  );
  expect(
    (await queries.getPostActionChannel(id))?.group?.channels
  ).toHaveLength(2);
});

test('suggestion candidates keep contact order and omit known or unnamed people', async () => {
  await getClient()!
    .insert(schema.contacts)
    .values([
      { id: '~zod', peerNickname: 'Zod' },
      { id: '~bud', peerNickname: 'Bud', isContact: true },
      { id: '~bus', peerNickname: 'Bus', isContactSuggestion: true },
      { id: '~nec', peerNickname: '' },
      {
        id: '~ten',
        customNickname: 'Ten',
        isContact: false,
        isContactSuggestion: false,
      },
      { id: '~wes', peerNickname: 'Wes' },
    ]);
  expect(
    await queries.getContactSuggestionCandidates([
      '~ten',
      '~bus',
      '~bud',
      '~nec',
      '~zod',
      '~ten',
    ])
  ).toEqual(['~zod', '~ten']);
});

test('batched group updates preserve omitted reader lists and clear empty ones', async () => {
  const groupId = '~zod/readers';
  const group = {
    id: groupId,
    hostUserId: '~zod',
    currentUserIsMember: true,
    currentUserIsHost: true,
  };
  const channels = ['keep', 'clear', 'replace'].map((id) => ({
    id,
    groupId,
    type: 'chat' as const,
  }));
  await queries.insertGroups({
    groups: [
      {
        ...group,
        channels: channels.map((channel) => ({
          ...channel,
          readerRoles: [{ channelId: channel.id, roleId: 'admin' }],
        })),
      },
    ],
  });
  await queries.insertGroups({
    groups: [
      {
        ...group,
        channels: [
          channels[0],
          { ...channels[1], readerRoles: [] },
          {
            ...channels[2],
            readerRoles: [{ channelId: 'replace', roleId: 'reader' }],
          },
        ],
      },
    ],
  });
  const readers = await getClient()!.query.channelReaders.findMany({
    orderBy: $.asc(schema.channelReaders.channelId),
  });
  expect(readers).toEqual([
    { channelId: 'keep', roleId: 'admin' },
    { channelId: 'replace', roleId: 'reader' },
  ]);
});

// `group_roles` is keyed on the composite `(group_id, id)`, with only a
// non-unique index on `group_id`. An upsert targeting `id` alone is rejected
// outright by SQLite, so the insert must conflict on the composite key (or not
// declare a target at all).
test('addGroupRole inserts a role into an already-joined group', async () => {
  const groupId = '~bus/test-group';
  const otherGroupId = '~bus/other-group';
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');

  await client.insert(schema.groups).values([
    {
      id: groupId,
      currentUserIsMember: true,
      currentUserIsHost: false,
      hostUserId: '~bus',
    },
    {
      id: otherGroupId,
      currentUserIsMember: true,
      currentUserIsHost: false,
      hostUserId: '~bus',
    },
  ]);
  // Same role id in a different group: the insert must not collide with it.
  await client
    .insert(schema.groupRoles)
    .values({ id: 'moderator', groupId: otherGroupId, title: 'Elsewhere' });

  await queries.addGroupRole({
    groupId,
    roleId: 'moderator',
    meta: { title: 'Moderator', description: 'Keeps the peace' },
  });

  const roles = await queries.getGroupRoles({ groupId });
  expect(roles.map((r) => r.id)).toEqual(['moderator']);
  expect(roles[0]?.title).toBe('Moderator');

  // The row in the other group is untouched.
  const otherRoles = await queries.getGroupRoles({ groupId: otherGroupId });
  expect(otherRoles.map((r) => r.title)).toEqual(['Elsewhere']);

  // A second add for the same (groupId, id) carrying newer metadata wins.
  await queries.addGroupRole({
    groupId,
    roleId: 'moderator',
    meta: { title: 'Steward', description: 'Now keeps the peace politely' },
  });

  const updatedRoles = await queries.getGroupRoles({ groupId });
  expect(updatedRoles).toHaveLength(1);
  expect(updatedRoles[0]?.title).toBe('Steward');
  expect(updatedRoles[0]?.description).toBe('Now keeps the peace politely');

  // ...but an add that supplies no metadata must not blank the stored row.
  await queries.addGroupRole({ groupId, roleId: 'moderator' });

  const preservedRoles = await queries.getGroupRoles({ groupId });
  expect(preservedRoles[0]?.title).toBe('Steward');
  expect(preservedRoles[0]?.description).toBe('Now keeps the peace politely');
});

test('inserts all groups', async () => {
  await queries.insertGroups({ groups: groupsData });
  const groups = await queries.getGroups({});
  expect(groups.length).toEqual(groupsData.length);
});

test('insertGroups only invalidates posts when payloads include channels', () => {
  const tableEffects = queries.insertGroups.meta.tableEffects;
  if (typeof tableEffects !== 'function') {
    throw new Error('insertGroups should declare dynamic table effects');
  }

  const groupWithoutChannels = {
    id: '~bus/no-channels',
  } as unknown as Parameters<typeof queries.insertGroups>[0]['groups'][number];
  const groupWithChannels = {
    id: '~bus/with-channels',
    channels: [
      {
        id: 'chat/~bus/with-channels/general',
        groupId: '~bus/with-channels',
        type: 'chat',
      },
    ],
  } as unknown as Parameters<typeof queries.insertGroups>[0]['groups'][number];

  expect(tableEffects({ groups: [groupWithoutChannels] })).not.toContain(
    'posts'
  );
  expect(tableEffects({ groups: [groupWithChannels] })).toContain('posts');
});

// A full group payload is authoritative for nav-section memberships, so
// the local `group_nav_section_channels` rows for those sections must
// match the incoming payload exactly. Without an explicit delete in
// `insertGroups`, an additive `onConflictDoNothing` insert would leave
// any stale local row in place even when the backend's view differs.
test('full group payload reconciles stale duplicate nav-section memberships', async () => {
  const groupId = '~bus/reconcile-test';
  const channelId = 'chat/~bus/reconcile-test/general';
  const sectionADbId = `${groupId}-default`;
  const sectionBDbId = `${groupId}-abc`;

  // Helper to build a synthetic group payload. The cast through unknown
  // avoids dragging in the full inferred Group relation tree; only the
  // fields read by `insertGroups` (id, hostUserId, channels, navSections,
  // and membership flags) need to be present.
  const makeGroup = (
    sectionAChannels: Array<{ channelIndex: number }>,
    sectionBChannels: Array<{ channelIndex: number }>
  ) =>
    ({
      id: groupId,
      currentUserIsMember: true,
      currentUserIsHost: false,
      hostUserId: '~bus',
      channels: [{ id: channelId, type: 'chat', groupId }],
      navSections: [
        {
          id: sectionADbId,
          sectionId: 'default',
          groupId,
          channels: sectionAChannels.map((c) => ({
            groupNavSectionId: sectionADbId,
            channelId,
            channelIndex: c.channelIndex,
          })),
        },
        {
          id: sectionBDbId,
          sectionId: 'abc',
          groupId,
          channels: sectionBChannels.map((c) => ({
            groupNavSectionId: sectionBDbId,
            channelId,
            channelIndex: c.channelIndex,
          })),
        },
      ],
    }) as unknown as Parameters<
      typeof queries.insertGroups
    >[0]['groups'][number];

  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  // Seed: local rows have the channel in BOTH sections.
  await queries.insertGroups({
    groups: [makeGroup([{ channelIndex: 0 }], [{ channelIndex: 0 }])],
  });
  const seeded = await client.query.groupNavSectionChannels.findMany({
    where: $.eq(schema.groupNavSectionChannels.channelId, channelId),
  });
  expect(seeded).toHaveLength(2);

  // Process a clean payload: backend says the channel is in 'abc' only,
  // at channelIndex 5.
  await queries.insertGroups({
    groups: [makeGroup([], [{ channelIndex: 5 }])],
  });

  const afterReconcile = await client.query.groupNavSectionChannels.findMany({
    where: $.eq(schema.groupNavSectionChannels.channelId, channelId),
  });
  expect(afterReconcile).toHaveLength(1);
  expect(afterReconcile[0]).toMatchObject({
    groupNavSectionId: sectionBDbId,
    channelId,
    channelIndex: 5,
  });

  // Idempotency: replaying the same clean payload leaves the same single
  // row in place.
  await queries.insertGroups({
    groups: [makeGroup([], [{ channelIndex: 5 }])],
  });
  const afterReplay = await client.query.groupNavSectionChannels.findMany({
    where: $.eq(schema.groupNavSectionChannels.channelId, channelId),
  });
  expect(afterReplay).toHaveLength(1);
  expect(afterReplay[0]).toMatchObject({
    groupNavSectionId: sectionBDbId,
    channelId,
    channelIndex: 5,
  });
});

// Rows land in the table in the order this device learned of them, such as
// a section made here after the rest, which needn't be their saved order.
test('group readers refresh when a navigation section changes', () => {
  for (const query of [
    queries.getGroup,
    queries.getPersonalGroup,
    queries.getBotHomeGroup,
  ]) {
    expect(query.meta.tableDependencies).toContain('groupNavSections');
  }
});

test('getGroup returns nav sections in their saved order', async () => {
  const groupId = '~bus/section-order-test';
  const section = (sectionId: string, sectionIndex: number) => ({
    id: `${groupId}-${sectionId}`,
    sectionId,
    groupId,
    sectionIndex,
    channels: [],
  });
  await queries.insertGroups({
    groups: [
      {
        id: groupId,
        currentUserIsMember: true,
        currentUserIsHost: false,
        hostUserId: '~bus',
        channels: [],
        navSections: [
          section('default', 2),
          section('outdoors', 1),
          section('indoors', 0),
        ],
      } as unknown as Parameters<
        typeof queries.insertGroups
      >[0]['groups'][number],
    ],
  });

  // Added since the last full sync, so it has no saved index yet.
  await queries.addNavSectionToGroup({
    id: `${groupId}-new`,
    sectionId: 'new',
    groupId,
    meta: { title: 'New' },
  });

  const group = await queries.getGroup({ id: groupId });
  expect(group?.navSections.map((s) => s.sectionId)).toEqual([
    'new',
    'indoors',
    'outdoors',
    'default',
  ]);
});

test('updateNavSectionOrder skips a missing section list', async () => {
  await expect(
    queries.updateNavSectionOrder({
      groupId: '~zod/test',
      sectionIds: undefined as unknown as string[],
    })
  ).resolves.toBeUndefined();
});

test('uses init data to get chat list', async () => {
  setScryOutputs([initResponse]);
  await syncInitData();

  const result = await queries.getChats({});

  expect(result.pinned.map((r) => r.id)).toEqual([
    '0v4.00000.qd6oi.a3f6t.5sd9v.fjmp2',
  ]);

  const ids = result.unpinned.map((r) => r.id).slice(0, 7);
  expect(ids).toEqual([
    'chat/~nibset-napwyn/commons',
    '~nocsyx-lassul',
    'chat/~pondus-watbel/new-channel',
    'chat/~nibset-napwyn/intros',
    '~ravseg-nosduc',
    '~solfer-magfed',
    '~hansel-ribbur',
  ]);

  expect(result.pending.map((r) => r.id)).toEqual([
    '~fabled-faster/new-york',
    '~barmyl-sigted/network-being',
    '~salfer-biswed/gamers',
  ]);
});

test('chat titles get the effective nickname without fetching full profiles', async () => {
  const client = getClient()!;
  const groupId = '~zod/team';
  const contactId = '~bus';
  await client.insert(schema.contacts).values({
    id: contactId,
    peerNickname: 'Bus',
    customNickname: 'Buddy',
    bio: 'Profile text',
  });
  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~zod',
  });
  await client.insert(schema.channels).values({ id: contactId, type: 'dm' });
  await client.insert(schema.chatMembers).values([
    { chatId: groupId, membershipType: 'group', contactId },
    { chatId: contactId, membershipType: 'channel', contactId },
  ]);

  const { unpinned } = await queries.getChats({});
  expect(unpinned).toHaveLength(2);
  for (const chat of unpinned) {
    const model = chat.type === 'group' ? chat.group : chat.channel;
    expect(model.members?.[0].contact).toEqual({
      id: contactId,
      nickname: 'Buddy',
    });
  }
});

test("the chat list picks a workspace's main chat the way opening it does", async () => {
  const client = getClient()!;
  const groupId = '~zod/team';
  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~zod',
  });
  // The oldest chat is the main chat, though another had the last word.
  await client.insert(schema.channels).values([
    {
      id: 'chat/~zod/home',
      type: 'chat',
      groupId,
      currentUserIsMember: true,
      addedToGroupAt: 1000,
      lastPostAt: 1,
    },
    {
      id: 'chat/~zod/busy',
      type: 'chat',
      groupId,
      currentUserIsMember: true,
      addedToGroupAt: 2000,
      lastPostAt: 9000,
    },
  ]);

  const { unpinned } = await queries.getChats({});
  const chat = unpinned.find((item) => item.type === 'group');
  expect(chat?.type).toBe('group');
  const group = chat?.type === 'group' ? chat.group : null;
  expect(getProjectMainChat(group)?.id).toBe('chat/~zod/home');
});

test('web reads keep fixed limits out of the bindings and preserve placeholders', () => {
  const db = drizzle(vi.fn(), { schema });
  const id = '~zod/team';
  const query = db.query.groups
    .findFirst({
      where: $.eq(schema.groups.id, id),
      with: { lastPost: true },
    })
    .toSQL();
  expect(query.params).toEqual([id]);
  expect(query.sql.match(/limit 1\b/g)).toHaveLength(2);

  const limit = $.placeholder('limit');
  const page = db.select().from(schema.groups).limit(limit).toSQL();
  expect(page.params).toEqual([limit]);
});

function setupWebReads() {
  const client = getClient()!;
  const { $client } = client as typeof client & { $client: Database };
  const db = drizzle(
    async (sql, params, method) => {
      const rows = $client
        .prepare(sql)
        .raw()
        .all(...params) as unknown[][];
      return { rows: method === 'get' ? rows[0] : rows };
    },
    { schema }
  );
  setClient(db);
  return client;
}

test('web group refreshes reuse only unchanged relations on the same query', async () => {
  const client = setupWebReads();
  const id = '~zod/team';
  const channelId = 'chat/~zod/main';
  const contactId = '~bus';
  const roleId = 'writer';
  const queryKey = [['group', id]];
  const read = () => queries.getGroup({ id, queryKey });
  await client.insert(schema.groups).values({
    id,
    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: '~zod',
  });
  await client.insert(schema.channels).values([
    { id: channelId, groupId: id, type: 'chat', currentUserIsMember: true },
    {
      id: 'chat/~zod/other',
      groupId: id,
      type: 'chat',
      currentUserIsMember: false,
    },
  ]);
  await client.insert(schema.chatMembers).values([
    { chatId: id, contactId, membershipType: 'group', joinedAt: 1 },
    { chatId: id, contactId: '~ten', membershipType: 'group', joinedAt: 2 },
  ]);
  const original = await read();
  expect(original?.channels).toHaveLength(1);
  expect(
    (await queries.getGroup({ id, includeUnjoinedChannels: true }))?.channels
  ).toHaveLength(2);
  await client
    .insert(schema.groupUnreads)
    .values({ groupId: id, count: 3, updatedAt: 1 });
  const unread = await read();
  expect(unread?.unread?.count).toBe(3);
  expect(unread?.channels).toBe(original?.channels);
  expect(unread?.members).toBe(original?.members);

  await client
    .insert(schema.chatMemberGroupRoles)
    .values({ groupId: id, contactId, roleId });
  const member = await read();
  expect(
    member?.members.find((m) => m.contactId === contactId)?.roles
  ).toMatchObject([{ roleId }]);
  expect(member?.members.find((m) => m.contactId === '~ten')).toBe(
    original?.members.find((m) => m.contactId === '~ten')
  );
  expect(member?.channels).toBe(original?.channels);
  await client.insert(schema.channelWriters).values({ channelId, roleId });
  const channel = await read();
  expect(channel?.channels[0].writerRoles).toMatchObject([{ roleId }]);
  expect(channel?.members).toBe(member?.members);
  expect(channel).toEqual(await queries.getGroup({ id }));

  await client.delete(schema.chatMemberGroupRoles);
  await client.delete(schema.channelWriters);
  const revoked = await read();
  expect(revoked?.channels[0].writerRoles).toEqual([]);
  expect(
    revoked?.members.find((m) => m.contactId === contactId)?.roles
  ).toEqual([]);
  await client
    .delete(schema.chatMembers)
    .where($.eq(schema.chatMembers.contactId, contactId));
  const shifted = await read();
  expect(shifted?.members).toMatchObject([{ contactId: '~ten' }]);
  const fresh = await queries.getGroup({ id, queryKey: [...queryKey] });
  expect(fresh).toEqual(shifted);
  expect(fresh?.members).not.toBe(shifted?.members);
  resetDb();
  expect(await read()).toBeNull();
});

test('web chat rows reuse unchanged channels without missing joined edits or removals', async () => {
  const client = setupWebReads();
  const queryKey = ['currentChats'];
  const read = (key = queryKey) => queries.getChats({ queryKey: key });
  await client.insert(schema.channels).values([
    { id: '~bus', type: 'dm', lastPostAt: 2 },
    { id: '~ten', type: 'dm', lastPostAt: 1 },
  ]);
  await client
    .insert(schema.contacts)
    .values({ id: '~bus', peerNickname: 'Bus' });
  await client.insert(schema.chatMembers).values({
    chatId: '~bus',
    membershipType: 'channel',
    contactId: '~bus',
  });

  const before = await read();
  await client
    .update(schema.contacts)
    .set({ customNickname: 'Buddy' })
    .where($.eq(schema.contacts.id, '~bus'));
  const edited = await read();
  expect(edited).toEqual(await queries.getChats({}));
  expect(edited.unpinned[0]).toMatchObject({
    channel: { members: [{ contact: { nickname: 'Buddy' } }] },
  });
  const channel = (chat: Chat) => {
    if (chat.type !== 'channel') throw new Error('Expected a DM');
    return chat.channel;
  };
  const unchanged = channel(before.unpinned[1]);
  expect(channel(edited.unpinned[1])).toBe(unchanged);
  const fresh = await read([...queryKey]);
  expect(channel(fresh.unpinned[1])).not.toBe(unchanged);

  await client.delete(schema.channels).where($.eq(schema.channels.id, '~bus'));
  await client
    .insert(schema.channels)
    .values({ id: '~nec', type: 'dm', lastPostAt: 3 });
  const shifted = await read();
  expect(shifted.unpinned.map((chat) => chat.id)).toEqual(['~nec', '~ten']);
  expect(shifted).toEqual(await queries.getChats({}));
  expect(channel(shifted.unpinned[1])).toBe(unchanged);

  // A prepared statement from the old client would still return both DMs.
  resetDb();
  expect((await read()).unpinned).toEqual([]);
});

test('chat previews keep visibility and author without loading post bodies', async () => {
  const client = getClient()!;
  const groupId = '~zod/team';
  const preview = {
    id: 'preview',
    channelId: 'chat/~zod/general',
    authorId: '~bus',
    type: 'chat' as const,
    sentAt: 1000,
    receivedAt: 1001,
    textContent: 'Hidden message',
    hidden: true,
  };
  await client.insert(schema.groups).values({
    id: groupId,
    hostUserId: '~zod',
    currentUserIsMember: true,
    currentUserIsHost: false,
    lastPostId: preview.id,
    lastPostAt: preview.receivedAt,
    title: 'Team',
    iconImage: 'team.png',
    privacy: 'secret',
    blob: '{"version":2,"instructions":"Workspace instructions"}',
  });
  await client.insert(schema.channels).values({
    id: preview.channelId,
    type: 'chat',
    groupId,
    lastPostId: preview.id,
    order: [preview.id],
  });
  await client.insert(schema.posts).values({
    ...preview,
    groupId,
    content: [{ inline: [preview.textContent] }],
  });

  const { unpinned } = await queries.getChats({});
  expect(unpinned).toHaveLength(2);
  for (const chat of unpinned) {
    if (chat.type === 'group') {
      expect(chat.group.lastPost).toEqual(preview);
      expect(chat.group.channels?.[0].lastPost).toEqual(preview);
    } else {
      expect(chat.channel.lastPost).toEqual(preview);
      expect(chat.channel).not.toHaveProperty('order');
      expect(chat.channel.group).toMatchObject({
        title: 'Team',
        iconImage: 'team.png',
        privacy: 'secret',
        currentUserIsMember: true,
      });
      expect(chat.channel.group).not.toHaveProperty('lastPostAt');
      expect(chat.channel.group).not.toHaveProperty('blob');
    }
  }
});

describe('getChats group recency workaround', () => {
  type TestGroup = Parameters<typeof queries.insertGroups>[0]['groups'][number];

  function testGroup(id: string, lastPostAt: number): TestGroup {
    return {
      id,
      currentUserIsMember: true,
      currentUserIsHost: false,
      hostUserId: '~zod',
      lastPostAt,
      channels: [],
    } as unknown as TestGroup;
  }

  function noteActivityEvent({
    id,
    channelId,
    groupId,
    postId = '42',
    title,
    timestamp,
    type = 'note-create',
  }: {
    id: string;
    channelId: string;
    groupId: string;
    postId?: string;
    title: string;
    timestamp: number;
    type?: 'note-create' | 'note-edit';
  }): ActivityEvent {
    return {
      id,
      bucketId: 'all',
      sourceId: `channel/${channelId}`,
      type,
      timestamp,
      postId,
      authorId: '~bus',
      channelId,
      groupId,
      content: [{ inline: [title] }],
    } as ActivityEvent;
  }

  async function insertNoteActivityEvent(event: ActivityEvent) {
    const client = getClient();
    if (!client) throw new Error('test db not initialized');

    // The legacy activity-event contact-group FK names only `id` even though
    // the parent key is `(id, bucketId)`. FK enforcement therefore rejects
    // any direct activity event insert while FK enforcement is enabled. This
    // focused selector seed does not exercise that unrelated legacy relation.
    client.run($.sql`PRAGMA foreign_keys = OFF`);
    await client.insert(schema.activityEvents).values(event);
  }

  test('breaks ties by event id and bucket after filtering for Notes events', async () => {
    const groupId = '~zod/tied-notes';
    const channelId = 'notes/~zod/tied-notes';
    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      { id: channelId, type: 'notes', groupId, currentUserIsMember: true },
    ]);
    const event = noteActivityEvent({
      id: 'event-b',
      groupId,
      channelId,
      title: 'Newest note',
      timestamp: 300_000,
      type: 'note-edit',
    });
    await insertNoteActivityEvent({ ...event, bucketId: 'mentions' });
    await insertNoteActivityEvent({ ...event, postId: '43' });
    await insertNoteActivityEvent({ ...event, id: 'event-a', postId: '44' });
    await insertNoteActivityEvent({
      ...event,
      id: 'event-c',
      postId: '45',
      timestamp: 400_000,
      type: 'post',
    });
    const chat = (await queries.getChats({})).unpinned.find(
      (c) => c.id === groupId
    );
    expect(chat).toMatchObject({
      type: 'group',
      notesActivity: { noteId: '42', timestamp: 300_000 },
    });
  });

  test('ignores broad group activity and legacy notebook activity', async () => {
    const recentGroupId = '~zod/recent-post';
    const noisyGroupId = '~zod/noisy-activity';
    const legacyNotebookId = 'diary/~zod/noisy-activity/notebook';

    await queries.insertGroups({
      groups: [testGroup(recentGroupId, 200), testGroup(noisyGroupId, 100)],
    });
    await queries.insertChannels([
      { id: legacyNotebookId, type: 'notebook', groupId: noisyGroupId },
    ]);
    await queries.insertGroupUnreads([
      makeGroupUnread({ groupId: noisyGroupId, updatedAt: 400 }),
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId: legacyNotebookId, updatedAt: 300 }),
    ]);

    const groupIds = (await queries.getChats({})).unpinned
      .filter((chat) => chat.type === 'group')
      .map((chat) => chat.id);

    expect(groupIds).toEqual([recentGroupId, noisyGroupId]);
  });

  test('reorders groups from a persisted Notes summary without local activity events', async () => {
    const recentGroupId = '~zod/recent-post';
    const notesGroupId = '~zod/notes-activity';
    const notesChannelId = 'notes/~zod/notes-activity';

    await queries.insertGroups({
      groups: [testGroup(recentGroupId, 200), testGroup(notesGroupId, 100)],
    });
    await queries.insertChannels([
      {
        id: notesChannelId,
        type: 'notes',
        groupId: notesGroupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId: notesChannelId, updatedAt: 300 }),
    ]);

    const chats = (await queries.getChats({})).unpinned;
    const groupIds = chats
      .filter((chat) => chat.type === 'group')
      .map((chat) => chat.id);

    expect(groupIds).toEqual([notesGroupId, recentGroupId]);
    const notesChat = chats.find((chat) => chat.id === notesGroupId);
    expect(notesChat?.type).toBe('group');
    if (notesChat?.type === 'group') {
      expect(notesChat.notesActivity).toMatchObject({
        channelId: notesChannelId,
        noteTitle: null,
        isNew: true,
        timestamp: 300,
      });
    }
  });

  test('uses the newest local note for own activity and converts seconds to milliseconds', async () => {
    const groupId = '~zod/local-note';
    const channelId = 'notes/~zod/local-note';
    const notebookFlag = '~zod/local-note';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 299_000 }),
    ]);
    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'local-note',
        title: 'Journal',
      }),
      folders: [],
      notes: [
        makeNotesNote(42, 1, 'Weekly plan', {
          id: `${notebookFlag}/note/42`,
          notebookFlag,
          createdAt: 250,
          updatedAt: 300,
          updatedBy: '~zod',
        }),
      ],
      members: [],
    });

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.timestamp).toBe(300_000);
      expect(chat.notesActivity).toEqual({
        channelId,
        notebookTitle: 'Journal',
        noteId: '42',
        noteTitle: 'Weekly plan',
        authorId: '~zod',
        isNew: false,
        timestamp: 300_000,
      });
    }
  });

  test('prefers a newer persisted note event over an older local note', async () => {
    const groupId = '~zod/remote-note';
    const channelId = 'notes/~zod/remote-note';
    const notebookFlag = '~zod/remote-note';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        title: 'Team notebook',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 300_000 }),
    ]);
    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'remote-note',
        title: 'Team notebook',
      }),
      folders: [],
      notes: [
        makeNotesNote(1, 1, 'Old local note', {
          id: `${notebookFlag}/note/1`,
          notebookFlag,
          createdAt: 200,
          updatedAt: 200,
        }),
      ],
      members: [],
    });
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'remote-note-event',
        channelId,
        groupId,
        title: 'Launch checklist',
        timestamp: 299_000,
        type: 'note-edit',
      })
    );

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.notesActivity).toMatchObject({
        noteId: '42',
        noteTitle: 'Launch checklist',
        authorId: '~bus',
        isNew: false,
        timestamp: 300_000,
      });
    }
  });

  test('uses a fresh edit event over a stale row for the same note', async () => {
    const groupId = '~zod/fresh-edit-event';
    const channelId = 'notes/~zod/fresh-edit-event';
    const notebookFlag = '~zod/fresh-edit-event';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        title: 'Journal',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 400_000 }),
    ]);
    // An edit to a note already in notesNotes leaves the snapshot alone (see
    // markNotesNotebookStaleForNoteEvent), so the row keeps the pre-edit
    // title and its equal createdAt/updatedAt would read as a creation. The
    // event is the current copy and has to win.
    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'fresh-edit-event',
        title: 'Journal',
      }),
      folders: [],
      notes: [
        makeNotesNote(42, 1, 'Title before the edit', {
          id: `${notebookFlag}/note/42`,
          notebookFlag,
          createdAt: 300,
          updatedAt: 300,
          updatedBy: '~zod',
        }),
      ],
      members: [],
    });
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'fresh-edit-event',
        channelId,
        groupId,
        postId: '42',
        title: 'Title after the edit',
        timestamp: 399_000,
        type: 'note-edit',
      })
    );

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.notesActivity).toMatchObject({
        noteId: '42',
        noteTitle: 'Title after the edit',
        isNew: false,
        timestamp: 400_000,
      });
    }
  });

  test('selects only the newest persisted note event for each notebook', async () => {
    const groupId = '~zod/latest-note-event';
    const channelId = 'notes/~zod/latest-note-event';
    const notebookFlag = '~zod/latest-note-event';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 400_000 }),
    ]);
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'older-note-event',
        channelId,
        groupId,
        postId: '41',
        title: 'Old title',
        timestamp: 300_000,
      })
    );
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'newest-note-event',
        channelId,
        groupId,
        postId: '42',
        title: 'Newest title',
        timestamp: 399_000,
        type: 'note-edit',
      })
    );

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.notesActivity).toMatchObject({
        noteId: '42',
        noteTitle: 'Newest title',
        isNew: false,
        timestamp: 400_000,
      });
    }

    await queries.confirmNotesActivityEventsDeleted({
      notebookFlag,
      noteIds: [42],
    });
    const afterConfirmedDelete = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(afterConfirmedDelete?.type).toBe('group');
    if (afterConfirmedDelete?.type === 'group') {
      expect(afterConfirmedDelete.notesActivity).toMatchObject({
        noteId: null,
        noteTitle: null,
        isNew: true,
        timestamp: 400_000,
      });
    }

    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'latest-note-event',
        title: 'Journal',
      }),
      folders: [],
      notes: [
        makeNotesNote(43, 1, 'Newer local note', {
          id: `${notebookFlag}/note/43`,
          notebookFlag,
          createdAt: 500,
          updatedAt: 500,
        }),
      ],
      members: [],
    });
    const afterNewerLocalNote = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(afterNewerLocalNote?.type).toBe('group');
    if (afterNewerLocalNote?.type === 'group') {
      expect(afterNewerLocalNote.notesActivity).toMatchObject({
        noteId: '43',
        noteTitle: 'Newer local note',
        timestamp: 500_000,
      });
    }
  });

  test('does not infer deletion from a fetch-stamped snapshot', async () => {
    const groupId = '~zod/deleted-note';
    const channelId = 'notes/~zod/deleted-note';
    const notebookFlag = '~zod/deleted-note';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 400_000 }),
    ]);
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'deleted-note-event',
        channelId,
        groupId,
        title: 'Deleted secret title',
        timestamp: 399_000,
      })
    );
    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'deleted-note',
        title: 'Journal',
        // Fetch completion is later than the event, but the read replica may
        // still lag and this timestamp is not causal deletion evidence.
        syncedAt: 500,
      }),
      folders: [],
      notes: [],
      members: [],
    });

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.notesActivity).toEqual({
        channelId,
        notebookTitle: 'Journal',
        noteId: '42',
        noteTitle: 'Deleted secret title',
        authorId: '~bus',
        isNew: true,
        timestamp: 400_000,
      });
    }
  });

  test('suppresses activity after a later snapshot removes a synced note', async () => {
    const groupId = '~zod/remote-deleted-note';
    const channelId = 'notes/~zod/remote-deleted-note';
    const notebookFlag = '~zod/remote-deleted-note';
    const notebook = makeNotesNotebook({
      id: notebookFlag,
      flagName: 'remote-deleted-note',
      title: 'Journal',
    });

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 400_000 }),
    ]);
    await queries.saveNotesNotebookSnapshot({
      notebook,
      folders: [],
      notes: [
        makeNotesNote(42, 1, 'Removed remotely', {
          id: `${notebookFlag}/note/42`,
          notebookFlag,
          syncedAt: 100,
        }),
      ],
      members: [],
    });
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'remote-deleted-note-event',
        channelId,
        groupId,
        title: 'Removed remotely',
        timestamp: 399_000,
      })
    );

    await queries.saveNotesNotebookSnapshot({
      notebook: { ...notebook, syncedAt: 500 },
      folders: [],
      notes: [],
      members: [],
    });

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.notesActivity).toMatchObject({
        noteId: null,
        noteTitle: null,
        authorId: null,
        timestamp: 400_000,
      });
    }
  });

  test('uses createdAt when a local note has no updatedAt', async () => {
    const groupId = '~zod/created-note';
    const channelId = 'notes/~zod/created-note';
    const notebookFlag = '~zod/created-note';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 299_000 }),
    ]);
    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'created-note',
        title: 'Journal',
      }),
      folders: [],
      notes: [
        makeNotesNote(42, 1, 'Fresh draft', {
          id: `${notebookFlag}/note/42`,
          notebookFlag,
          createdAt: 300,
          updatedAt: null,
          updatedBy: '~zod',
        }),
      ],
      members: [],
    });

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.timestamp).toBe(300_000);
      expect(chat.notesActivity).toEqual({
        channelId,
        notebookTitle: 'Journal',
        noteId: '42',
        noteTitle: 'Fresh draft',
        authorId: '~zod',
        isNew: true,
        timestamp: 300_000,
      });
    }
  });

  test('normalizes mixed timestamp units before choosing the newest note', async () => {
    const groupId = '~zod/mixed-note-times';
    const channelId = 'notes/~zod/mixed-note-times';
    const notebookFlag = '~zod/mixed-note-times';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 1_999_999_900_000 }),
    ]);
    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'mixed-note-times',
        title: 'Journal',
      }),
      folders: [],
      notes: [
        makeNotesNote(1, 1, 'Newer seconds note', {
          id: `${notebookFlag}/note/1`,
          notebookFlag,
          createdAt: 2_000_000_000,
          updatedAt: 2_000_000_000_000,
        }),
        makeNotesNote(2, 1, 'Older milliseconds note', {
          id: `${notebookFlag}/note/2`,
          notebookFlag,
          createdAt: 1_900_000_000_000,
          updatedAt: 1_900_000_000_000,
        }),
      ],
      members: [],
    });

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.timestamp).toBe(2_000_000_000_000);
      expect(chat.notesActivity).toMatchObject({
        noteId: '1',
        noteTitle: 'Newer seconds note',
        isNew: true,
        timestamp: 2_000_000_000_000,
      });
    }
  });

  test('does not label a new bump with a stale note event', async () => {
    const groupId = '~zod/stale-detail';
    const channelId = 'notes/~zod/stale-detail';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        title: 'Journal',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 400_000 }),
    ]);
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'stale-note-event',
        channelId,
        groupId,
        title: 'Wrong old title',
        timestamp: 99_000,
      })
    );

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.notesActivity).toMatchObject({
        noteId: null,
        noteTitle: null,
        timestamp: 400_000,
      });
    }
  });

  test('does not use a far-future note detail as group recency', async () => {
    const groupId = '~zod/future-detail';
    const channelId = 'notes/~zod/future-detail';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        title: 'Journal',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 400_000 }),
    ]);
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'future-note-event',
        channelId,
        groupId,
        title: 'Future title',
        timestamp: 701_000,
      })
    );

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.timestamp).toBe(400_000);
      expect(chat.notesActivity).toMatchObject({
        noteId: null,
        noteTitle: null,
        timestamp: 400_000,
      });
    }
  });

  test('bounds a local note timestamp when notebook recency is absent', async () => {
    const groupId = '~zod/no-notes-recency';
    const channelId = 'notes/~zod/no-notes-recency';
    const notebookFlag = '~zod/no-notes-recency';
    const futureTimestamp =
      Date.now() + queries.NOTES_ACTIVITY_DETAIL_WINDOW_MS + 10_000;

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'no-notes-recency',
      }),
      folders: [],
      notes: [
        makeNotesNote(42, 1, 'Future local note', {
          id: `${notebookFlag}/note/42`,
          notebookFlag,
          createdAt: futureTimestamp,
          updatedAt: futureTimestamp,
        }),
      ],
      members: [],
    });

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.timestamp).toBeLessThanOrEqual(Date.now());
      expect(chat.notesActivity).toBeNull();
    }
  });

  test('scopes a tombstone to its own notes channel', async () => {
    const groups = ['tomb-scoped-a', 'tomb-scoped-b'];

    await queries.insertGroups({
      groups: groups.map((name) => testGroup(`~zod/${name}`, 100_000)),
    });
    await queries.insertChannels(
      groups.map((name) => ({
        id: `notes/~zod/${name}`,
        type: 'notes' as const,
        groupId: `~zod/${name}`,
        currentUserIsMember: true,
      }))
    );
    await queries.insertChannelUnreads(
      groups.map((name) =>
        makeChannelUnread({
          channelId: `notes/~zod/${name}`,
          updatedAt: 400_000,
        })
      )
    );
    // The same note id in both notebooks, so a tombstone lookup that ignored
    // the channel would suppress each channel's event.
    for (const name of groups) {
      await insertNoteActivityEvent(
        noteActivityEvent({
          id: `${name}-note-event`,
          channelId: `notes/~zod/${name}`,
          groupId: `~zod/${name}`,
          postId: '42',
          title: `${name} title`,
          timestamp: 399_000,
        })
      );
    }
    await queries.confirmNotesActivityEventsDeleted({
      notebookFlag: '~zod/tomb-scoped-a',
      noteIds: [42],
    });

    const chats = (await queries.getChats({})).unpinned;
    const deleted = chats.find((c) => c.id === '~zod/tomb-scoped-a');
    const kept = chats.find((c) => c.id === '~zod/tomb-scoped-b');
    expect(deleted?.type).toBe('group');
    if (deleted?.type === 'group') {
      expect(deleted.notesActivity).toMatchObject({
        noteId: null,
        noteTitle: null,
      });
    }
    expect(kept?.type).toBe('group');
    if (kept?.type === 'group') {
      expect(kept.notesActivity).toMatchObject({
        noteId: '42',
        noteTitle: 'tomb-scoped-b title',
      });
    }
  });

  test('keeps a local note the deleted event outranks on a lagging host clock', async () => {
    const groupId = '~zod/lagging-host-clock';
    const channelId = 'notes/~zod/lagging-host-clock';
    const notebookFlag = '~zod/lagging-host-clock';

    await queries.insertGroups({ groups: [testGroup(groupId, 100_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    // Recency matches the surviving note, so it is the authority on what the
    // bump describes even though the deleted event carries a higher stamp.
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 399_000 }),
    ]);
    await insertNoteActivityEvent(
      noteActivityEvent({
        id: 'deleted-note-event',
        channelId,
        groupId,
        postId: '42',
        title: 'Deleted title',
        timestamp: 400_000,
      })
    );
    await queries.confirmNotesActivityEventsDeleted({
      notebookFlag,
      noteIds: [42],
    });
    // Written after the deletion, but the notebook host's clock trails the
    // activity ship's, so its stamp lands below the deleted event's.
    await queries.saveNotesNotebookSnapshot({
      notebook: makeNotesNotebook({
        id: notebookFlag,
        flagName: 'lagging-host-clock',
        title: 'Journal',
      }),
      folders: [],
      notes: [
        makeNotesNote(43, 1, 'Written after the delete', {
          id: `${notebookFlag}/note/43`,
          notebookFlag,
          createdAt: 399,
          updatedAt: 399,
          updatedBy: '~zod',
        }),
      ],
      members: [],
    });

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.notesActivity).toMatchObject({
        noteId: '43',
        noteTitle: 'Written after the delete',
        isNew: true,
        timestamp: 399_000,
      });
    }
  });

  test('keeps a newer post as the group recency when notebook activity is older', async () => {
    const groupId = '~zod/post-wins';
    const channelId = 'notes/~zod/post-wins';

    await queries.insertGroups({ groups: [testGroup(groupId, 400_000)] });
    await queries.insertChannels([
      {
        id: channelId,
        type: 'notes',
        title: 'Journal',
        groupId,
        currentUserIsMember: true,
      },
    ]);
    const client = getClient();
    if (!client) throw new Error('test db not initialized');
    await client
      .update(schema.groups)
      .set({ lastPostAt: 400_000 })
      .where($.eq(schema.groups.id, groupId));
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId, updatedAt: 300_000 }),
    ]);

    const chat = (await queries.getChats({})).unpinned.find(
      (candidate) => candidate.id === groupId
    );
    expect(chat?.type).toBe('group');
    if (chat?.type === 'group') {
      expect(chat.timestamp).toBe(400_000);
      expect(chat.notesActivity?.timestamp).toBe(300_000);
    }
  });

  test('ignores stale Notes summaries after leaving a notebook', async () => {
    const recentGroupId = '~zod/recent-post';
    const leftNotesGroupId = '~zod/left-notes';
    const leftNotesChannelId = 'notes/~zod/left-notes';

    await queries.insertGroups({
      groups: [testGroup(recentGroupId, 200), testGroup(leftNotesGroupId, 100)],
    });
    await queries.insertChannels([
      {
        id: leftNotesChannelId,
        type: 'notes',
        groupId: leftNotesGroupId,
        currentUserIsMember: false,
      },
    ]);
    await queries.insertChannelUnreads([
      makeChannelUnread({ channelId: leftNotesChannelId, updatedAt: 300 }),
    ]);

    const groupIds = (await queries.getChats({})).unpinned
      .filter((chat) => chat.type === 'group')
      .map((chat) => chat.id);

    expect(groupIds).toEqual([recentGroupId, leftNotesGroupId]);
  });
});

test('update channel: new writer roles with existing writer roles', async () => {
  //setup
  setScryOutputs([initResponse]);
  await syncInitData();

  const channelId = 'diary/~nibset-napwyn/getting-started';
  const existingChannel = await queries.getChannel({
    id: channelId,
    includeWriters: true,
  });

  expect(existingChannel?.writerRoles.map((r) => r.roleId)).toEqual(['admin']);
  await queries.updateChannel({
    id: channelId,
    writerRoles: [
      {
        channelId,
        roleId: 'admin',
      },
      { channelId, roleId: 'writer' },
    ],
    readerRoles: [],
  });

  const updatedChannel = await queries.getChannel({
    id: channelId,
    includeWriters: true,
  });
  expect(updatedChannel?.writerRoles.map((r) => r.roleId)).toEqual([
    'admin',
    'writer',
  ]);
});

test('update channel: new writer roles with no existing writer roles', async () => {
  //setup
  setScryOutputs([initResponse]);
  await syncInitData();

  const channelId = 'chat/~nibset-napwyn/intros';
  const existingChannel = await queries.getChannel({
    id: channelId,
    includeWriters: true,
  });

  expect(existingChannel?.writerRoles).toEqual([]);
  await queries.updateChannel({
    id: channelId,
    writerRoles: [{ channelId, roleId: 'writer' }],
    readerRoles: [],
  });

  const updatedChannel = await queries.getChannel({
    id: channelId,
    includeWriters: true,
  });
  expect(updatedChannel?.writerRoles.map((r) => r.roleId)).toEqual(['writer']);
});

test('update channel: cleared out writer roles with existing roles', async () => {
  //setup
  setScryOutputs([initResponse]);
  await syncInitData();
  const channelId = 'diary/~nibset-napwyn/getting-started';
  const existingChannel = await queries.getChannel({
    id: channelId,
    includeWriters: true,
  });
  expect(existingChannel?.writerRoles.map((r) => r.roleId)).toEqual(['admin']);
  await queries.updateChannel({
    id: channelId,
    writerRoles: [],
    readerRoles: [],
  });
  const updatedChannel = await queries.getChannel({
    id: channelId,
    includeWriters: true,
  });
  expect(updatedChannel?.writerRoles).toEqual([]);
});

test('update channel: new reader roles with existing reader roles', async () => {
  //setup
  setScryOutputs([initResponse]);
  await syncInitData();
  const channelId = 'heap/~nibset-napwyn/bulletin-board-53';
  const group = await queries.getGroup({
    id: '~nibset-napwyn/tlon',
    includeUnjoinedChannels: true,
  });

  if (!group) {
    throw new Error('Group not found');
  }
  console.log(
    'group channels',
    group.channels.map((c) => c.id)
  );
  const existingChannel = group.channels.find((c) => c.id === channelId);
  if (!existingChannel) {
    throw new Error('Channel not found');
  }
  expect(existingChannel.readerRoles.map((r) => r.roleId)).toEqual(['admin']);

  await queries.updateChannel({
    id: channelId,
    readerRoles: [
      {
        channelId,
        roleId: 'admin',
      },
      { channelId, roleId: 'reader' },
    ],
    writerRoles: [],
  });

  const updatedGroup = await queries.getGroup({
    id: '~nibset-napwyn/tlon',
    includeUnjoinedChannels: true,
  });
  if (!updatedGroup) {
    throw new Error('Group not found after update');
  }
  const updatedChannel = updatedGroup.channels.find((c) => c.id === channelId);
  if (!updatedChannel) {
    throw new Error('Channel not found after update');
  }
  expect(updatedChannel.readerRoles.map((r) => r.roleId)).toEqual([
    'admin',
    'reader',
  ]);
});

test('update channel: new reader roles with no existing reader roles', async () => {
  //setup
  setScryOutputs([initResponse]);
  await syncInitData();
  const channelId = 'chat/~nibset-napwyn/intros';
  const group = await queries.getGroup({
    id: '~nibset-napwyn/tlon',
    includeUnjoinedChannels: true,
  });
  if (!group) {
    throw new Error('Group not found');
  }
  const existingChannel = group.channels.find((c) => c.id === channelId);
  if (!existingChannel) {
    throw new Error('Channel not found');
  }
  expect(existingChannel.readerRoles).toEqual([]);
  await queries.updateChannel({
    id: channelId,
    readerRoles: [{ channelId, roleId: 'reader' }],
    writerRoles: [],
  });
  const updatedGroup = await queries.getGroup({
    id: '~nibset-napwyn/tlon',
    includeUnjoinedChannels: true,
  });
  if (!updatedGroup) {
    throw new Error('Group not found after update');
  }
  const updatedChannel = updatedGroup.channels.find((c) => c.id === channelId);
  if (!updatedChannel) {
    throw new Error('Channel not found after update');
  }
  expect(updatedChannel.readerRoles.map((r) => r.roleId)).toEqual(['reader']);
});

test('update channel: cleared out reader roles with existing roles', async () => {
  //setup
  setScryOutputs([initResponse]);
  await syncInitData();
  const channelId = 'heap/~nibset-napwyn/bulletin-board-53';
  const group = await queries.getGroup({
    id: '~nibset-napwyn/tlon',
    includeUnjoinedChannels: true,
  });
  if (!group) {
    throw new Error('Group not found');
  }
  const existingChannel = group.channels.find((c) => c.id === channelId);
  if (!existingChannel) {
    throw new Error('Channel not found');
  }
  expect(existingChannel.readerRoles.map((r) => r.roleId)).toEqual(['admin']);
  await queries.updateChannel({
    id: channelId,
    readerRoles: [],
    writerRoles: [],
  });
  const updatedGroup = await queries.getGroup({
    id: '~nibset-napwyn/tlon',
    includeUnjoinedChannels: true,
  });
  if (!updatedGroup) {
    throw new Error('Group not found after update');
  }
  const updatedChannel = updatedGroup.channels.find((c) => c.id === channelId);
  if (!updatedChannel) {
    throw new Error('Channel not found after update');
  }
  expect(updatedChannel.readerRoles).toEqual([]);
});

test('inserts contacts without overriding block data', async () => {
  // setup
  setScryOutputs([initResponse]);
  await syncInitData();

  const blocks = [
    '~nocsyx-lassul',
    '~ravmel-ropdyl',
    '~fonrym-radfur-nocsyx-lassul',
  ];
  const blockedUsers = await queries.getBlockedUsers();
  expect(blockedUsers.map((b) => b.id)).toEqual(blocks);

  const contacts = directoryToClientProfiles(
    contactsDirectoryResponse as unknown as ContactsDirectoryScryResult1
  );
  // nocsyx and ravmel are in contacts, but blocked
  expect(
    contacts.filter(
      (c) => c.id === '~nocsyx-lassul' || c.id === '~ravmel-ropdyl'
    )
  ).toBeTruthy();
  // fonrym is blocked, but not in contacts
  expect(
    contacts.find((c) => c.id === '~fonrym-radfur-nocsyx-lassul')
  ).toBeFalsy();
  // insert contacts
  await queries.insertContacts(contacts);
  const newBlockedUsers = await queries.getBlockedUsers();
  expect(newBlockedUsers.map((b) => b.id)).toEqual(blocks);
});

describe('contact snapshots', () => {
  const sync = (rows: Contact[], write = queries.insertContacts) =>
    batchEffects('contacts', async (ctx) => {
      await write(rows, ctx);
      return ctx.pendingEffects;
    });

  test('a cached profile fills gaps without replacing live edits', async () => {
    const id = '~bus';
    const profile = {
      id,
      peerNickname: 'A "quoted" name 🪴',
      customNickname: 'Local',
      peerAvatarImage: 'avatar',
      isContact: true,
      isBlocked: false,
    };
    await sync([profile]);
    await queries.updateContact({ id, customNickname: null, isBlocked: true });
    expect((await sync([profile], queries.insertMissingContacts)).size).toBe(0);
    expect(await queries.getContact({ id })).toMatchObject({
      nickname: profile.peerNickname,
      avatarImage: 'avatar',
      isBlocked: true,
    });

    const rows = [
      ...Array.from({ length: 500 }, (_, i) => ({ id: '~cached-' + i })),
      profile,
    ];
    await sync(rows, queries.insertMissingContacts);
    expect(await queries.getContactsCount()).toBe(rows.length);
    expect(await sync(rows)).toEqual(new Set(['contacts']));
    expect(await queries.getContact({ id })).toMatchObject({
      nickname: 'Local',
      isBlocked: true,
    });
    expect((await sync(rows)).size).toBe(0);
  });

  test('a nickname change refreshes group details without rewriting groups', async () => {
    const id = '~bus';
    await sync([{ id, peerNickname: 'Old name' }]);
    const effects = await sync([{ id, peerNickname: 'New name' }]);
    expect(effects).toEqual(new Set(['contacts']));
    for (const query of [
      queries.getGroup,
      queries.getPersonalGroup,
      queries.getBotHomeGroup,
    ]) {
      expect(keyFromQueryDeps(query).has('contacts')).toBe(true);
    }
  });

  test('a pin or verification alone still refreshes joined profiles', async () => {
    const id = '~bus';
    const groupId = '~zod/garden';
    const contact = { id, pinnedGroups: [{ contactId: id, groupId }] };
    await sync([contact]);
    await getClient()!.delete(schema.contactGroups);
    const pinned = await sync([contact]);
    expect(pinned).toEqual(new Set(['contactGroups']));
    expect((await queries.getContact({ id }))?.pinnedGroups[0].groupId).toBe(
      groupId
    );
    for (const query of [
      queries.getContact,
      queries.getContacts,
      queries.getUserContacts,
      queries.getSuggestedContacts,
    ]) {
      expect(keyFromQueryDeps(query).has('contactGroups')).toBe(true);
    }

    const attestation = {
      id: 'phone',
      contactId: id,
      provider: 'test',
      type: 'phone',
      value: 'hash',
      discoverability: 'public',
      status: 'verified',
    } as const;
    const verified = {
      ...contact,
      attestations: [
        { contactId: id, attestationId: attestation.id, attestation },
      ],
    };
    expect(await sync([verified])).toEqual(
      new Set(['attestations', 'contactAttestations'])
    );
    expect((await sync([verified])).size).toBe(0);
    expect((await sync([contact], queries.insertMissingContacts)).size).toBe(0);
    expect((await queries.getContact({ id }))?.attestations).toHaveLength(1);
    expect((await sync([contact])).has('attestations')).toBe(true);
    expect((await queries.getContact({ id }))?.attestations).toHaveLength(0);
  });
});

describe('insertContacts botInfo', () => {
  const ship = '~bot-info-provenance';
  const claim = JSON.stringify({
    v: 1,
    harness: 'openclaw',
    version: '0.19.0',
  });
  const updatedClaim = JSON.stringify({
    v: 1,
    harness: 'openclaw',
    version: '0.20.0',
  });

  // Every bulk source is lossless since the /v1/directory migration, so
  // insertContacts writes the column unconditionally: present replaces,
  // absent clears. (The old v0 `/all` path required an exclusion-list guard
  // here; it died with the endpoint.)
  test('a synced row replaces an existing claim', async () => {
    await queries.insertContacts([{ id: ship, botInfo: claim }]);
    await queries.insertContacts([{ id: ship, botInfo: updatedClaim }]);
    expect((await queries.getContact({ id: ship }))?.botInfo).toBe(
      updatedClaim
    );
  });

  test('a synced row clears the claim when the key is missing', async () => {
    await queries.insertContacts([{ id: ship, botInfo: claim }]);
    // The bot stopped advertising: the row arrives without the key.
    await queries.insertContacts([{ id: ship }]);
    expect((await queries.getContact({ id: ship }))?.botInfo).toBeNull();
  });

  test('upsertContact sets and clears the claim (subscription path)', async () => {
    await queries.upsertContact({ id: ship, botInfo: claim });
    expect((await queries.getContact({ id: ship }))?.botInfo).toBe(claim);
    await queries.upsertContact({ id: ship, botInfo: null });
    expect((await queries.getContact({ id: ship }))?.botInfo).toBeNull();
  });
});

const refDate = Date.now();

test('all channel pagination modes seek by sequence without a temporary sort', async () => {
  const client = getClient()!;
  const reads = vi.spyOn(client.query.posts, 'findMany');
  try {
    for (const mode of ['newest', 'older', 'newer', 'around'] as const) {
      await queries.getSequencedChannelPosts({
        channelId: 'test',
        mode,
        cursorSequenceNum: 50,
      });
      const query = reads.mock.results.at(-1)!.value as $.SQLWrapper;
      const plan = await client.all<{ detail: string }>(
        $.sql`EXPLAIN QUERY PLAN ${query.getSQL()}`
      );
      const steps = plan.map((step) => step.detail).join('\n');
      expect(steps).toContain('posts_channel_last_seq');
      expect(steps).not.toContain('TEMP B-TREE');
    }
  } finally {
    reads.mockRestore();
  }
});

test('getWorkspaceActivityPosts reads the countable posts of joined channels', async () => {
  const groupId = '~zod/kitchen';
  await getClient()!.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: '~zod',
  });
  await queries.insertChannels([
    {
      id: 'chat/~zod/joined',
      type: 'chat',
      groupId,
      currentUserIsMember: true,
    },
    { id: 'chat/~zod/left', type: 'chat', groupId, currentUserIsMember: false },
  ]);
  const post = (id: string, fields: Partial<Post> = {}): Post => ({
    id,
    type: 'chat',
    channelId: 'chat/~zod/joined',
    groupId,
    authorId: '~ten',
    sentAt: refDate,
    receivedAt: refDate,
    textContent: id,
    syncedAt: 0,
    ...fields,
  });
  await queries.insertChannelPosts({
    posts: [
      post('mention', {
        sentAt: refDate + 1,
        // Stringified, as ingest and sends store content.
        content: JSON.stringify([{ inline: ['hi ', { ship: '~zod' }] }]),
      }),
      post('everyone', {
        type: 'reply',
        parentId: 'mention',
        sentAt: refDate + 2,
        content: JSON.stringify([{ inline: [{ sect: null }, ' look'] }]),
      }),
      post('long', {
        sentAt: refDate + 3,
        textContent: 'x'.repeat(300),
        content: JSON.stringify([{ inline: ['x'.repeat(300)] }]),
      }),
      post('deleted', { isDeleted: true }),
      post('failed', { deliveryStatus: 'failed' }),
      post('notice', { type: 'notice' }),
      post('old', { sentAt: refDate - 10 }),
      post('elsewhere', { channelId: 'chat/~zod/left' }),
      post('blocked', { authorId: '~mus' }),
    ],
  });
  await getClient()!
    .insert(schema.contacts)
    .values({ id: '~mus', isBlocked: true });

  const posts = await queries.getWorkspaceActivityPosts({
    groupId,
    since: refDate,
    currentUserId: '~zod',
  });

  expect(posts.map((p) => p.id)).toEqual(['mention', 'everyone', 'long']);
  expect(posts.map((p) => p.mentionsViewer)).toEqual([true, true, false]);
  expect(posts[2].textContent).toHaveLength(200);
  expect(posts[1]).toMatchObject({ type: 'reply', parentId: 'mention' });
});

test('getWorkspaceActivityItems reads new files and notes of joined channels', async () => {
  const groupId = '~zod/kitchen';
  const seconds = Math.floor(refDate / 1000);
  await getClient()!.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: '~zod',
  });
  await queries.insertChannels([
    {
      id: 'buckets/~zod/docs',
      type: 'buckets',
      groupId,
      currentUserIsMember: true,
    },
    {
      id: 'buckets/~zod/left',
      type: 'buckets',
      groupId,
      currentUserIsMember: false,
    },
    {
      id: 'notes/~zod/plans',
      type: 'notes',
      groupId,
      currentUserIsMember: true,
    },
  ]);
  const entry = (
    id: number,
    createdAt: number,
    kind: 'file' | 'folder' = 'file',
    status: 'ready' | 'pending' = 'ready'
  ) => ({
    id,
    parentId: kind === 'file' ? 1 : null,
    name: `entry ${id}`,
    createdBy: '~ten',
    createdAt,
    updatedBy: '~ten',
    updatedAt: createdAt,
    ...(kind === 'file'
      ? {
          kind,
          file: {
            mime: 'application/pdf',
            size: 10,
            checksum: null,
            objectKey: `objects/${id}`,
            status,
          },
        }
      : { kind }),
  });
  await queries.replaceBucketEntries({
    channelId: 'buckets/~zod/docs',
    revision: 1,
    entries: [
      entry(1, seconds, 'folder'),
      entry(2, seconds),
      entry(3, seconds, 'file', 'pending'),
      entry(4, seconds - 3600),
      { ...entry(6, seconds), createdBy: '~mus' },
    ] as Parameters<typeof queries.replaceBucketEntries>[0]['entries'],
  });
  await queries.replaceBucketEntries({
    channelId: 'buckets/~zod/left',
    revision: 1,
    entries: [entry(5, seconds)] as Parameters<
      typeof queries.replaceBucketEntries
    >[0]['entries'],
  });
  const noteEvent = (
    id: string,
    noteId: string,
    type: 'note-create' | 'note-edit' = 'note-create',
    timestamp = refDate
  ) => ({
    id,
    bucketId: 'all' as const,
    sourceId: 'notes/~zod/plans',
    type,
    timestamp,
    postId: noteId,
    authorId: '~ten',
    channelId: 'notes/~zod/plans',
    groupId,
    content: [{ inline: [`Note ${noteId}`] }],
  });
  // The legacy contact-group FK rejects a direct activity event insert, as in
  // insertNoteActivityEvent above.
  getClient()!.run($.sql`PRAGMA foreign_keys = OFF`);
  await getClient()!
    .insert(schema.activityEvents)
    .values([
      noteEvent('e1', '11'),
      noteEvent('e2', '12'),
      { ...noteEvent('e3', '13'), authorId: '~mus' },
      // Created and edited inside %notes' debounce, so reported as an edit.
      noteEvent('e4', '14', 'note-edit'),
      // Created, then edited later: one item, for the edit.
      noteEvent('e5', '15'),
      noteEvent('e6', '15', 'note-edit', refDate + 1000),
    ]);
  await getClient()!
    .insert(schema.contacts)
    .values({ id: '~mus', isBlocked: true });
  await getClient()!
    .insert(schema.notesActivityEventTombstones)
    .values({ channelId: 'notes/~zod/plans', noteId: '12' });

  const items = await queries.getWorkspaceActivityItems({
    groupId,
    since: refDate - 60_000,
  });

  expect(items.files).toEqual([
    {
      channelId: 'buckets/~zod/docs',
      entryId: 2,
      parentId: 1,
      createdBy: '~ten',
      createdAt: seconds,
    },
  ]);
  const note = (noteId: string, at: number, edited: boolean) => ({
    channelId: 'notes/~zod/plans',
    noteId,
    authorId: '~ten',
    at,
    title: `Note ${noteId}`,
    edited,
  });
  expect(
    [...items.notes].sort((a, b) => a.noteId.localeCompare(b.noteId))
  ).toEqual([
    note('11', refDate, false),
    note('14', refDate, true),
    note('15', refDate + 1000, true),
  ]);
  expect(items.missingNotes).toEqual([]);
});

test('getWorkspaceActivityItems reports changed notes with no stored event', async () => {
  const groupId = '~zod/kitchen';
  await getClient()!.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: '~zod',
  });
  await queries.insertChannels([
    {
      id: 'notes/~zod/plans',
      type: 'notes',
      groupId,
      currentUserIsMember: true,
    },
  ]);
  getClient()!.run($.sql`PRAGMA foreign_keys = OFF`);
  await getClient()!
    .insert(schema.activityEvents)
    .values({
      id: 'e1',
      bucketId: 'all',
      sourceId: 'notes/~zod/plans',
      type: 'note-create',
      timestamp: refDate,
      postId: '11',
      authorId: '~ten',
      channelId: 'notes/~zod/plans',
      groupId,
      content: [{ inline: ['Note 11'] }],
    });
  const summary = (noteId: string, updatedAt: number) => ({
    channelId: 'notes/~zod/plans',
    threadId: noteId,
    notify: false,
    count: 0,
    updatedAt,
  });
  await getClient()!
    .insert(schema.threadUnreads)
    .values([
      // Its stored event is its latest change.
      summary('11', refDate),
      // Changed again since its stored event.
      summary('12', refDate),
      // No stored event at all.
      summary('13', refDate + 1000),
      // Before the window.
      summary('14', refDate - 3_600_000),
      // Deleted.
      summary('15', refDate),
    ]);
  await getClient()!
    .insert(schema.activityEvents)
    .values({
      id: 'e2',
      bucketId: 'all',
      sourceId: 'notes/~zod/plans',
      type: 'note-create',
      timestamp: refDate - 1000,
      postId: '12',
      authorId: '~ten',
      channelId: 'notes/~zod/plans',
      groupId,
      content: [{ inline: ['Note 12'] }],
    });
  await getClient()!
    .insert(schema.notesActivityEventTombstones)
    .values({ channelId: 'notes/~zod/plans', noteId: '15' });

  const items = await queries.getWorkspaceActivityItems({
    groupId,
    since: refDate - 60_000,
  });

  expect(items.notes.map((note) => note.noteId).sort()).toEqual(['11', '12']);
  expect(
    [...items.missingNotes].sort((a, b) => a.noteId.localeCompare(b.noteId))
  ).toEqual([
    { channelId: 'notes/~zod/plans', noteId: '12', at: refDate },
    { channelId: 'notes/~zod/plans', noteId: '13', at: refDate + 1000 },
  ]);
});

test('sequenced posts: gets newest posts', async () => {
  const channelId = 'test';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const posts = getRangedPosts(channelId, 10, 20);
  await queries.insertChannelPosts({ posts });
  const newestPosts = await queries.getSequencedChannelPosts({
    mode: 'newest',
    channelId,
    count: 5,
  });
  expect(newestPosts.length).toEqual(5);
  expect(newestPosts[0].sequenceNum).toEqual(19);
  expect(newestPosts[4].sequenceNum).toEqual(15);
});

test('sequenced posts: ignores posts without a positive server sequence', async () => {
  const channelId = 'unsequenced';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  await queries.insertChannelPosts({
    posts: [
      {
        id: 'optimistic',
        type: 'chat',
        channelId,
        receivedAt: refDate,
        sentAt: refDate,
        sequenceNum: 0,
        authorId: 'test',
        syncedAt: 0,
      },
      {
        id: 'unsequenced',
        type: 'chat',
        channelId,
        receivedAt: refDate + 1,
        sentAt: refDate + 1,
        sequenceNum: null,
        authorId: 'test',
        syncedAt: 0,
      },
    ],
  });

  await expect(
    queries.getSequencedChannelPosts({
      mode: 'newest',
      channelId,
      count: 5,
    })
  ).resolves.toEqual([]);
});

test('sequenced posts: older mode stops at sequence one', async () => {
  const channelId = 'older-with-optimistic';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  await queries.insertChannelPosts({
    posts: getRangedPosts(channelId, 0, 2),
  });

  const posts = await queries.getSequencedChannelPosts({
    mode: 'older',
    channelId,
    cursorSequenceNum: 2,
    count: 5,
  });

  expect(posts.map((post) => post.sequenceNum)).toEqual([1]);
});

test('sequenced posts: around mode excludes sequence zero', async () => {
  const channelId = 'around-with-optimistic';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  await queries.insertChannelPosts({
    posts: getRangedPosts(channelId, 0, 2),
  });

  const posts = await queries.getSequencedChannelPosts({
    mode: 'around',
    channelId,
    cursorSequenceNum: 1,
    count: 5,
  });

  expect(posts.map((post) => post.sequenceNum)).toEqual([1]);
});

test('sequenced posts: gets newer posts', async () => {
  const channelId = 'test';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const posts = getRangedPosts(channelId, 1, 20);
  await queries.insertChannelPosts({ posts });
  const newestPosts = await queries.getSequencedChannelPosts({
    mode: 'newer',
    channelId,
    cursorSequenceNum: 5,
    count: 7,
  });
  expect(newestPosts.length).toEqual(7);
  expect(newestPosts[0].sequenceNum).toEqual(12);
  expect(newestPosts[6].sequenceNum).toEqual(6);
});

test('sequenced posts: gets older posts', async () => {
  const channelId = 'test';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const posts = getRangedPosts(channelId, 1, 20);
  await queries.insertChannelPosts({ posts });
  const newestPosts = await queries.getSequencedChannelPosts({
    mode: 'older',
    channelId,
    cursorSequenceNum: 12,
    count: 10,
  });
  expect(newestPosts.length).toEqual(10);
  expect(newestPosts[0].sequenceNum).toEqual(11);
  expect(newestPosts[9].sequenceNum).toEqual(2);
});

test('sequenced posts: gets older posts', async () => {
  const channelId = 'test';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const posts = getRangedPosts(channelId, 1, 20);
  await queries.insertChannelPosts({ posts });
  const newestPosts = await queries.getSequencedChannelPosts({
    mode: 'around',
    channelId,
    cursorSequenceNum: 8,
    count: 10,
  });
  expect(newestPosts.length).toEqual(10);
  expect(newestPosts[0].sequenceNum).toEqual(13);
  expect(newestPosts[9].sequenceNum).toEqual(4);
});

test('sequenced posts: does not find newer out of bounds posts', async () => {
  const channelId = 'test';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const posts = getRangedPosts(channelId, 1, 20);
  await queries.insertChannelPosts({ posts });
  const newestPosts = await queries.getSequencedChannelPosts({
    mode: 'newer',
    channelId,
    cursorSequenceNum: 28,
    count: 10,
  });
  expect(newestPosts.length).toEqual(0);
});

test('sequenced posts: does not find older out of bounds posts', async () => {
  const channelId = 'test';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const posts = getRangedPosts(channelId, 10, 20);
  await queries.insertChannelPosts({ posts });
  const newestPosts = await queries.getSequencedChannelPosts({
    mode: 'older',
    channelId,
    cursorSequenceNum: 5,
    count: 10,
  });
  expect(newestPosts.length).toEqual(0);
});

test('sequenced posts: does not find out of bounds around posts', async () => {
  const channelId = 'test';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const window1 = getRangedPosts(channelId, 1, 10);
  const window2 = getRangedPosts(channelId, 20, 30);
  await queries.insertChannelPosts({ posts: [...window1, ...window2] });
  const newestPosts = await queries.getSequencedChannelPosts({
    mode: 'around',
    channelId,
    cursorSequenceNum: 15,
    count: 10,
  });
  expect(newestPosts.length).toEqual(0);
});

test('sequenced posts: respects contiguous boundary in newer mode', async () => {
  const channelId = 'test';
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const posts = getRangedPosts(channelId, 1, 20);
  await queries.insertChannelPosts({ posts });
  const newestPosts = await queries.getSequencedChannelPosts({
    mode: 'newer',
    channelId,
    cursorSequenceNum: 15,
    count: 10,
  });
  expect(newestPosts.length).toEqual(4);
  expect(newestPosts[0].sequenceNum).toEqual(19);
});

function getRangedPosts(channelId: string, start: number, end: number): Post[] {
  const posts: Post[] = [];
  for (let i = start; i < end; i++) {
    posts.push({
      id: i.toString().padStart(4, '0'),
      type: 'chat',
      channelId,
      receivedAt: refDate + i,
      sentAt: refDate + i,
      sequenceNum: i,
      authorId: 'test',
      syncedAt: 0,
    });
  }
  return posts;
}

test('getA2UISelections: returns the author’s live selections newest first', async () => {
  const channelId = '~zod/dm';
  const selectionBlob = (surfaceId: string) =>
    JSON.stringify([
      { type: 'tlon-context-lens', version: 1, lensId: 'other-entry' },
      {
        type: 'tlon-a2ui-selection',
        version: 1,
        surfaceId,
        componentId: 'topics',
        values: ['Weather'],
      },
    ]);
  await queries.insertChannels([{ id: channelId, type: 'dm' }]);
  const base = {
    type: 'chat' as const,
    channelId,
    syncedAt: 0,
  };
  await queries.insertChannelPosts({
    posts: [
      {
        ...base,
        id: 'mine',
        authorId: '~zod',
        receivedAt: refDate + 1,
        sentAt: refDate + 1,
        blob: selectionBlob('s-mine'),
      },
      // Another member posting a matching blob must not consume the
      // viewer's control (or fake their answer).
      {
        ...base,
        id: 'theirs',
        authorId: '~ten',
        receivedAt: refDate + 2,
        sentAt: refDate + 2,
        blob: selectionBlob('s-theirs'),
      },
      // Deleting the reply un-consumes the control.
      {
        ...base,
        id: 'mine-deleted',
        authorId: '~zod',
        receivedAt: refDate + 3,
        sentAt: refDate + 3,
        isDeleted: true,
        blob: selectionBlob('s-deleted'),
      },
      {
        ...base,
        id: 'mine-failed',
        authorId: '~zod',
        receivedAt: refDate + 4,
        sentAt: refDate + 4,
        deliveryStatus: 'failed' as const,
        blob: selectionBlob('s-failed'),
      },
      {
        ...base,
        id: 'mine-no-blob',
        authorId: '~zod',
        receivedAt: refDate + 5,
        sentAt: refDate + 5,
      },
    ],
  });

  const selections = await queries.getA2UISelections({
    channelId,
    authorId: '~zod',
  });
  expect(selections).toEqual([
    {
      type: 'tlon-a2ui-selection',
      version: 1,
      surfaceId: 's-failed',
      componentId: 'topics',
      values: ['Weather'],
    },
    {
      type: 'tlon-a2ui-selection',
      version: 1,
      surfaceId: 's-mine',
      componentId: 'topics',
      values: ['Weather'],
    },
  ]);
});

test('getAgentA2UIProtocolReceipts: returns the latest live owner receipts', async () => {
  const channelId = '~zod/dm';
  const blob = (entry: Record<string, unknown>) => JSON.stringify([entry]);
  await queries.insertChannels([{ id: channelId, type: 'dm' }]);
  const base = {
    type: 'chat' as const,
    channelId,
    authorId: '~zod',
    sentAt: refDate,
    syncedAt: 0,
  };
  await queries.insertChannelPosts({
    posts: [
      {
        ...base,
        id: 'provision-old',
        receivedAt: refDate + 30,
        sequenceNum: 1,
        blob: blob({
          type: 'tlon-agent-provision',
          version: 1,
          provisionId: 'provision-old',
          groupId: '~zod/group',
          purposeId: 'agent-daily-digest',
          purpose: 'Daily digest',
          topics: ['Weather'],
          timezone: 'UTC',
          scheduleHour: 8,
          scheduleMinute: 0,
          notebookNest: '~zod/notebook',
        }),
      },
      {
        ...base,
        id: 'provider-old-cycle',
        receivedAt: refDate + 20,
        sequenceNum: 2,
        blob: blob({
          type: 'tlon-agent-provider-config',
          version: 1,
          provisionId: 'provision-old',
          groupId: '~zod/group',
          providerIds: ['calendar'],
        }),
      },
      {
        ...base,
        id: 'provider-live',
        receivedAt: refDate + 2,
        sequenceNum: 3,
        blob: blob({
          type: 'tlon-agent-provider-config',
          version: 1,
          provisionId: 'provision-new',
          groupId: '~zod/group',
          providerIds: ['gmail'],
        }),
      },
      {
        ...base,
        id: 'provision-new',
        receivedAt: refDate + 3,
        sequenceNum: 4,
        blob: JSON.stringify([
          {
            type: 'tlon-agent-provision',
            version: 1,
            provisionId: 'provision-new',
            groupId: '~zod/group',
            purposeId: 'agent-research',
            purpose: 'Research',
            topics: ['Robotics'],
            timezone: 'UTC',
            scheduleHour: 9,
            scheduleMinute: 30,
            notebookNest: '~zod/notebook',
          },
          {
            type: 'tlon-a2ui-selection',
            version: 1,
            sourcePostId: 'source-post',
            surfaceId: 'topics-surface',
            componentId: 'topics',
            values: ['Robotics'],
          },
        ]),
      },
      {
        ...base,
        id: 'provider-deleted',
        receivedAt: refDate + 4,
        isDeleted: true,
        blob: blob({
          type: 'tlon-agent-provider-config',
          version: 1,
          provisionId: 'provision-new',
          groupId: '~zod/group',
          providerIds: ['github'],
        }),
      },
      {
        ...base,
        id: 'provider-other-author',
        authorId: '~ten',
        receivedAt: refDate + 5,
        blob: blob({
          type: 'tlon-agent-provider-config',
          version: 1,
          provisionId: 'provision-new',
          groupId: '~zod/group',
          providerIds: ['notion'],
        }),
      },
    ],
  });

  const receipts = await queries.getAgentA2UIProtocolReceipts({
    channelId,
    authorId: '~zod',
  });
  expect(receipts.provision).toMatchObject({
    postId: 'provision-new',
    receivedAt: refDate + 3,
    entry: { topics: ['Robotics'] },
    selection: {
      sourcePostId: 'source-post',
      surfaceId: 'topics-surface',
      componentId: 'topics',
    },
  });
  expect(receipts.provisions).toMatchObject([
    { postId: 'provision-old', entry: { topics: ['Weather'] } },
    {
      postId: 'provision-new',
      entry: { topics: ['Robotics'] },
      selection: { sourcePostId: 'source-post' },
    },
  ]);
  expect(receipts.providerConfig).toMatchObject({
    postId: 'provider-live',
    receivedAt: refDate + 2,
    entry: { providerIds: ['gmail'] },
  });
  expect(receipts.providerConfigs).toMatchObject([
    {
      postId: 'provider-old-cycle',
      entry: { provisionId: 'provision-old', providerIds: ['calendar'] },
    },
    {
      postId: 'provider-live',
      entry: { provisionId: 'provision-new', providerIds: ['gmail'] },
    },
  ]);
});

test('getMemberGroupRoles and the channel role queries: what decides where a member may post', async () => {
  const moon = '~doznec-dozzod-zod';
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  const group = {
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~zod',
  };
  await client.insert(schema.groups).values([
    { ...group, id: '~zod/one' },
    { ...group, id: '~zod/two' },
  ]);
  await client.insert(schema.chatMemberGroupRoles).values([
    { groupId: '~zod/one', contactId: moon, roleId: 'admin' },
    { groupId: '~zod/one', contactId: moon, roleId: 'helper' },
    { groupId: '~zod/two', contactId: '~bus', roleId: 'admin' },
  ]);
  await queries.insertChannelPerms([
    { channelId: 'chat/~zod/announcements', writers: ['admin'], readers: [] },
    { channelId: 'chat/~zod/general', writers: [], readers: [] },
    { channelId: 'notes/~zod/staff', writers: [], readers: ['helper'] },
  ]);

  const byRole = (a: { roleId: string }, b: { roleId: string }) =>
    a.roleId.localeCompare(b.roleId);
  expect(
    (await queries.getMemberGroupRoles({ contactId: moon })).sort(byRole)
  ).toEqual([
    { groupId: '~zod/one', roleId: 'admin' },
    { groupId: '~zod/one', roleId: 'helper' },
  ]);
  expect(await queries.getMemberGroupRoles({ contactId: '~nec' })).toEqual([]);
  expect(await queries.getChannelWriterRoles()).toEqual([
    { channelId: 'chat/~zod/announcements', roleId: 'admin' },
  ]);
  expect(await queries.getChannelReaderRoles()).toEqual([
    { channelId: 'notes/~zod/staff', roleId: 'helper' },
  ]);
});

test('Context Lens checks only joined bots in the current group or group DM', async () => {
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  await client.insert(schema.chatMembers).values([
    { chatId: '~zod/team', contactId: 'bus', membershipType: 'group' },
    {
      chatId: '~zod/team',
      contactId: '~ten',
      membershipType: 'group',
      status: 'invited',
    },
    {
      chatId: 'dm',
      contactId: '~ten',
      membershipType: 'channel',
      status: 'joined',
    },
  ]);
  const hasBot = (chatId: string, botShips: string[]) =>
    queries.hasContextLensBotInChat({ chatId, botShips });

  expect(await hasBot('~zod/team', ['~ten'])).toBe(false);
  expect(await hasBot('~zod/team', ['~ten', '~bus'])).toBe(true);
  expect(await hasBot('dm', ['ten'])).toBe(true);
  expect(await hasBot('dm', ['~bus'])).toBe(false);
});

test('getJoinedGroupSeats: returns joined group seats for the given contacts', async () => {
  const user = '~zod';
  const moon = '~doznec-dozzod-zod';
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  // Rows written outside invite flows can leave status unset; they're joined.
  await client.insert(schema.chatMembers).values({
    chatId: '~zod/legacy',
    contactId: moon,
    membershipType: 'group',
    status: null,
  });
  await queries.addChatMembers({
    chatId: '~zod/shared',
    contactIds: [user, moon, '~bus'],
    type: 'group',
    joinStatus: 'joined',
  });
  await queries.addChatMembers({
    chatId: '~zod/pending',
    contactIds: [moon],
    type: 'group',
    joinStatus: 'invited',
  });
  await queries.addChatMembers({
    chatId: 'chat/~zod/general',
    contactIds: [moon],
    type: 'channel',
    joinStatus: 'joined',
  });

  type Seat = { groupId: string | null; contactId: string };
  const bySeat = (a: Seat, b: Seat) =>
    a.contactId.localeCompare(b.contactId) ||
    (a.groupId ?? '').localeCompare(b.groupId ?? '');
  const seats = await queries.getJoinedGroupSeats({
    contactIds: [user, moon],
  });
  expect(seats.sort(bySeat)).toEqual([
    { groupId: '~zod/legacy', contactId: moon, syncedAt: null },
    { groupId: '~zod/shared', contactId: moon, syncedAt: null },
    { groupId: '~zod/shared', contactId: user, syncedAt: null },
  ]);

  // A kick arrives as a seat removal.
  await queries.removeChatMembers({
    chatId: '~zod/shared',
    contactIds: [moon],
  });
  expect(await queries.getJoinedGroupSeats({ contactIds: [moon] })).toEqual([
    { groupId: '~zod/legacy', contactId: moon, syncedAt: null },
  ]);
  expect(await queries.getJoinedGroupSeats({ contactIds: [] })).toEqual([]);
});

test('getSharedGroups: joined groups the contact also sits in, by title', async () => {
  const them = '~bus';
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  const group = (id: string, title: string, currentUserIsMember = true) => ({
    id,
    title,
    currentUserIsMember,
    currentUserIsHost: false,
    hostUserId: '~zod',
  });
  await client
    .insert(schema.groups)
    .values([
      group('~zod/zeta', 'Zeta'),
      group('~zod/alpha', 'Alpha'),
      group('~zod/invited', 'Invited'),
      group('~zod/left', 'Left', false),
      group('~zod/without', 'Without'),
    ]);
  for (const chatId of ['~zod/zeta', '~zod/alpha', '~zod/left']) {
    await queries.addChatMembers({
      chatId,
      contactIds: [them],
      type: 'group',
      joinStatus: 'joined',
    });
  }
  await queries.addChatMembers({
    chatId: '~zod/invited',
    contactIds: [them],
    type: 'group',
    joinStatus: 'invited',
  });
  await queries.addChatMembers({
    chatId: '~zod/without',
    contactIds: ['~ten'],
    type: 'group',
    joinStatus: 'joined',
  });

  const shared = await queries.getSharedGroups({ contactId: them });
  expect(shared.map((g) => g.id)).toEqual(['~zod/alpha', '~zod/zeta']);
});

test('deleteAbsentGroupMembers: drops only candidate seats the roster omits', async () => {
  const user = '~zod';
  const moon = '~doznec-dozzod-zod';
  await queries.addChatMembers({
    chatId: '~zod/kicked',
    contactIds: [user, moon, '~bus'],
    type: 'group',
    joinStatus: 'joined',
  });
  await queries.addChatMembers({
    chatId: 'chat/~zod/general',
    contactIds: [moon],
    type: 'channel',
    joinStatus: 'joined',
  });

  // ~bus joined after the roster was requested, so it isn't a candidate.
  await queries.deleteAbsentGroupMembers({
    groupId: '~zod/kicked',
    keepIds: [user],
    candidateIds: [user, moon],
  });

  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  const remaining = await client.query.chatMembers.findMany();
  expect(
    remaining.map((row) => `${row.chatId} ${row.contactId}`).sort()
  ).toEqual([
    'chat/~zod/general ~doznec-dozzod-zod',
    '~zod/kicked ~bus',
    '~zod/kicked ~zod',
  ]);
});

test('syncGroup: clears seats the full roster no longer lists', async () => {
  const groupId = '~fabled-faster/new-york';
  const member = '~solfer-magfed';
  const moon = '~doznec-dozzod-zod';
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~fabled-faster',
  });
  // The stored roster predates the bot's kick.
  await queries.addChatMembers({
    chatId: groupId,
    contactIds: [member, moon],
    type: 'group',
    joinStatus: 'joined',
  });

  const response = (groupsResponse as unknown as Record<string, ub.GroupV11>)[
    groupId
  ];
  setScryOutputs([
    { ...response, seats: { [member]: { roles: [], joined: 1 } } },
  ]);
  await syncGroup(groupId, undefined, { force: true });

  expect(await queries.getJoinedGroupSeats({ contactIds: [moon] })).toEqual([]);
  const [seat] = await queries.getJoinedGroupSeats({ contactIds: [member] });
  expect(seat.groupId).toBe(groupId);
  expect(seat.syncedAt).not.toBeNull();
});

test('syncGroup: does not restore a seat removed while the fetch was in flight', async () => {
  const groupId = '~fabled-faster/new-york';
  const member = '~solfer-magfed';
  const moon = '~doznec-dozzod-zod';
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~fabled-faster',
  });
  await queries.addChatMembers({
    chatId: groupId,
    contactIds: [member, moon],
    type: 'group',
    joinStatus: 'joined',
  });

  const response = (groupsResponse as unknown as Record<string, ub.GroupV11>)[
    groupId
  ];
  vi.mocked(scry).mockImplementationOnce(async () => {
    // The kick event lands after the server built its snapshot.
    await queries.removeChatMembers({ chatId: groupId, contactIds: [moon] });
    return {
      ...response,
      seats: {
        [member]: { roles: [], joined: 1 },
        [moon]: { roles: [], joined: 1 },
      },
    };
  });
  await syncGroup(groupId, undefined, { force: true });

  expect(await queries.getJoinedGroupSeats({ contactIds: [moon] })).toEqual([]);
  expect(
    await queries.getJoinedGroupSeats({ contactIds: [member] })
  ).toHaveLength(1);
});

test('syncGroup: drops a response that arrives after the client changed', async () => {
  const groupId = '~fabled-faster/new-york';
  const member = '~solfer-magfed';
  const moon = '~doznec-dozzod-zod';
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~fabled-faster',
  });
  await queries.addChatMembers({
    chatId: groupId,
    contactIds: [member, moon],
    type: 'group',
    joinStatus: 'joined',
  });

  const response = (groupsResponse as unknown as Record<string, ub.GroupV11>)[
    groupId
  ];
  vi.mocked(scry).mockImplementationOnce(async () => {
    // A logout or account switch lands mid-fetch.
    updateInitializedClient(getInitializedClient());
    return { ...response, seats: { [member]: { roles: [], joined: 1 } } };
  });
  await syncGroup(groupId, undefined, { force: true });

  const [moonSeat] = await queries.getJoinedGroupSeats({ contactIds: [moon] });
  expect(moonSeat.groupId).toBe(groupId);
  expect(moonSeat.syncedAt).toBeNull();
});

test("syncGroup: a new client doesn't wait on the previous client's sync", async () => {
  const groupId = '~fabled-faster/new-york';
  const response = (groupsResponse as unknown as Record<string, ub.GroupV11>)[
    groupId
  ];
  let releaseFirst: (value: unknown) => void = () => {};
  vi.mocked(scry).mockClear();
  vi.mocked(scry).mockImplementationOnce(
    () => new Promise((resolve) => (releaseFirst = resolve))
  );
  const first = syncGroup(groupId, undefined, { force: true });
  await vi.waitFor(() => expect(vi.mocked(scry)).toHaveBeenCalledTimes(1));

  // The account switches while the first fetch is still in flight.
  updateInitializedClient(getInitializedClient());
  vi.mocked(scry).mockImplementationOnce(async () => response);
  await syncGroup(groupId, undefined, { force: true });
  expect(vi.mocked(scry)).toHaveBeenCalledTimes(2);

  releaseFirst(response);
  await first;
});

test('syncGroup: keeps a pending invite the roster predates', async () => {
  const groupId = '~fabled-faster/new-york';
  const member = '~solfer-magfed';
  const moon = '~doznec-dozzod-zod';
  const invitee = '~bus';
  const client = getClient();
  if (!client) throw new Error('test db client not initialized');
  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: false,
    hostUserId: '~fabled-faster',
  });
  await queries.addChatMembers({
    chatId: groupId,
    contactIds: [member, moon],
    type: 'group',
    joinStatus: 'joined',
  });
  // An optimistic invite whose request is still in flight.
  await queries.addChatMembers({
    chatId: groupId,
    contactIds: [invitee],
    type: 'group',
    joinStatus: 'invited',
  });

  const response = (groupsResponse as unknown as Record<string, ub.GroupV11>)[
    groupId
  ];
  setScryOutputs([
    { ...response, seats: { [member]: { roles: [], joined: 1 } } },
  ]);
  await syncGroup(groupId, undefined, { force: true });

  const rows = await client.query.chatMembers.findMany({
    where: $.eq(schema.chatMembers.chatId, groupId),
  });
  expect(rows.map((row) => `${row.contactId} ${row.status}`).sort()).toEqual([
    `${invitee} invited`,
    `${member} joined`,
  ]);
});

test('getMentionCandidates: returns candidates in priority order', async () => {
  // Setup
  setScryOutputs([initResponse]);
  await syncInitData();
  setScryOutputs([
    contactsDirectoryResponse,
    contactBookResponse,
    suggestedContactsResponse,
  ]);
  await syncContacts();

  // Get a group with members
  const chatId = '~nibset-napwyn/tlon';
  const query = 'no';

  await queries.addChatMembers({
    chatId,
    contactIds: ['~notestor'],
    joinStatus: 'joined',
    type: 'group',
  });

  // Test the mention candidates query
  const candidates = await queries.getMentionCandidates({ chatId, query });

  // Shouldn't contain duplicates
  expect(new Set(candidates.map((c) => c.id)).size).toBe(candidates.length);

  // Should return results matching the query
  expect(candidates.length).toBeGreaterThan(0);

  // Check that results contain the search term
  const hasMatchingResults = candidates.every(
    (candidate) =>
      candidate.id.toLowerCase().includes(query.toLowerCase()) ||
      candidate.nickname?.toLowerCase().includes(query.toLowerCase())
  );
  expect(hasMatchingResults).toBe(true);

  // Check priority ordering: group members (1) should come before others (2,3)
  let lastPriority = 0;
  for (const candidate of candidates) {
    expect(candidate.priority).toBeGreaterThanOrEqual(lastPriority);
    lastPriority = candidate.priority;
  }

  // Test empty query returns empty array
  const emptyResults = await queries.getMentionCandidates({
    chatId,
    query: '',
  });
  expect(emptyResults).toEqual([]);

  // Test whitespace-only query returns empty array
  const whitespaceResults = await queries.getMentionCandidates({
    chatId,
    query: '   ',
  });
  expect(whitespaceResults).toEqual([]);
});

test('getMentionCandidates: limits results to 6', async () => {
  // Setup
  setScryOutputs([initResponse]);
  await syncInitData();
  setScryOutputs([
    contactsDirectoryResponse,
    contactBookResponse,
    suggestedContactsResponse,
  ]);
  await syncContacts();

  const chatId = '~nibset-napwyn/tlon';
  const query = 'a'; // Broad query that might match many results

  const candidates = await queries.getMentionCandidates({
    chatId,
    query,
    limit: 6,
  });

  // Should not return more than 6 results
  expect(candidates.length).toBeLessThanOrEqual(6);
});

test('post batches preserve Drizzle defaults, nulls and encoded fields', async () => {
  const client = getClient()!;
  const groupId = '~zod/team';
  const channelId = 'chat/~zod/team';
  await client.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: '~zod',
  });
  await queries.insertChannels([{ id: channelId, groupId, type: 'chat' }]);
  const posts = getRangedPosts(channelId, 1, 302);
  const rich = {
    content: JSON.stringify([{ inline: ['A "quote" 🪴'] }]),
    textContent: 'A "quote" 🪴',
    title: 'A title\nwith a newline',
    blob: '{"version":1}',
    draft: { attachments: ['photo'] },
    lastEditContent: 'Edited draft',
    replyContactIds: ['~ten', '~bus'],
    isBot: null,
    hasImage: true,
    optimisticReplyBumpCount: 2,
  };
  Object.assign(posts[0], rich);
  Object.assign(posts[300], rich);
  await client
    .insert(schema.posts)
    .values(posts.map((p) => ({ ...p, groupId })));
  const read = () =>
    client.select().from(schema.posts).orderBy(schema.posts.id);
  const expected = await read();
  await client.delete(schema.posts);
  await queries.insertChannelPosts({ posts });
  expect(await read()).toEqual(expected);
});

test('a page matches optimistic sends by cache_id without deleting replies', async () => {
  const client = getClient()!;
  const posts = getRangedPosts('chat/~zod/page', 1, 33);
  await client.insert(schema.posts).values([
    { ...posts[0], id: 'first', sequenceNum: 0 },
    { ...posts[31], id: 'last', sequenceNum: 0 },
    { ...posts[0], id: 'other-channel', channelId: '~ten', sequenceNum: 0 },
    {
      ...posts[1],
      id: 'reply',
      type: 'reply',
      parentId: posts[0].id,
      sequenceNum: 0,
    },
  ]);
  const deletes = vi.spyOn(client, 'delete');
  try {
    await queries.insertChannelPosts({ posts });
    const cleanup = deletes.mock.results[0].value as $.SQLWrapper;
    const plan = await client.all<{ detail: string }>(
      $.sql`EXPLAIN QUERY PLAN ${cleanup.getSQL()}`
    );
    expect(plan.some(({ detail }) => detail.includes('cache_id'))).toBe(true);
  } finally {
    deletes.mockRestore();
  }
  const remaining = await client
    .select({ id: schema.posts.id })
    .from(schema.posts)
    .where($.eq(schema.posts.sequenceNum, 0))
    .orderBy(schema.posts.id);
  expect(remaining).toEqual([{ id: 'other-channel' }, { id: 'reply' }]);
});

test('insertPosts: removes cached posts when real posts arrive', async () => {
  const channelId = 'test-channel';
  const authorId = '~zod';
  const sentAt = Date.now();

  // Setup channel
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);

  // Insert a cached post (sequenceNum: 0 indicates cached/optimistic post)
  const cachedPost: Post = {
    id: 'cached-post-id',
    type: 'chat',
    channelId,
    authorId,
    sentAt,
    receivedAt: sentAt,
    sequenceNum: 0, // This marks it as a cached post
    content: JSON.stringify([{ inline: ['Cached message'] }]),
    syncedAt: Date.now(),
  };

  await queries.insertChannelPosts({ posts: [cachedPost] });

  // Verify cached post exists
  const postsBeforeReal = await queries.getChanPosts({ channelId });
  expect(postsBeforeReal.length).toBe(1);
  expect(postsBeforeReal[0].id).toBe('cached-post-id');
  expect(postsBeforeReal[0].sequenceNum).toBe(0);

  // Insert a real post from server with same channel, author, and sentAt
  const realPost: Post = {
    id: 'real-post-id',
    type: 'chat',
    channelId,
    authorId,
    sentAt, // Same sentAt as cached post
    receivedAt: sentAt,
    sequenceNum: 5, // Real sequence number from server
    content: JSON.stringify([{ inline: ['Real message'] }]),
    syncedAt: Date.now(),
  };

  await queries.insertChannelPosts({ posts: [realPost] });

  // Verify cached post is removed and only real post remains
  const postsAfterReal = await queries.getChanPosts({ channelId });
  expect(postsAfterReal.length).toBe(1);
  expect(postsAfterReal[0].id).toBe('real-post-id');
  expect(postsAfterReal[0].sequenceNum).toBe(5);
  expect((await queries.getChannel({ id: channelId }))?.lastPostId).toBe(
    realPost.id
  );
});

test('insertPosts: keeps cached posts when no matching real post arrives', async () => {
  const channelId = 'test-channel-2';
  const authorId = '~zod';

  // Setup channel
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);

  // Insert cached posts with different sentAt times
  const cachedPost1: Post = {
    id: 'cached-post-1',
    type: 'chat',
    channelId,
    authorId,
    sentAt: 1000,
    receivedAt: 1000,
    sequenceNum: 0,
    content: JSON.stringify([{ inline: ['Cached message 1'] }]),
    syncedAt: Date.now(),
  };

  const cachedPost2: Post = {
    id: 'cached-post-2',
    type: 'chat',
    channelId,
    authorId,
    sentAt: 2000,
    receivedAt: 2000,
    sequenceNum: 0,
    content: JSON.stringify([{ inline: ['Cached message 2'] }]),
    syncedAt: Date.now(),
  };

  await queries.insertChannelPosts({ posts: [cachedPost1, cachedPost2] });

  // Insert a real post that doesn't match either cached post
  const realPost: Post = {
    id: 'real-post-different',
    type: 'chat',
    channelId,
    authorId,
    sentAt: 3000, // Different sentAt
    receivedAt: 3000,
    sequenceNum: 10,
    content: JSON.stringify([{ inline: ['Real message'] }]),
    syncedAt: Date.now(),
  };

  await queries.insertChannelPosts({ posts: [realPost] });

  // Verify all posts remain (cached posts not removed since no match)
  const posts = await queries.getChanPosts({ channelId });
  expect(posts.length).toBe(3);

  const cachedPosts = posts.filter((p) => p.sequenceNum === 0);
  const realPosts = posts.filter((p) => p.sequenceNum !== 0);

  expect(cachedPosts.length).toBe(2);
  expect(realPosts.length).toBe(1);
  expect(realPosts[0].id).toBe('real-post-different');
});

describe('insertPosts: cache_id collisions', () => {
  const channelId = 'chat/~zod/cache-id';
  const authorId = '~zod';

  function makePost(
    id: string,
    sentAt: number,
    sequenceNum: number,
    overrides: Partial<Post> = {}
  ): Post {
    return {
      id,
      type: 'chat',
      channelId,
      authorId,
      sentAt,
      receivedAt: sentAt,
      sequenceNum,
      content: JSON.stringify([{ inline: [id] }]),
      syncedAt: Date.now(),
      ...overrides,
    };
  }

  async function storedPosts() {
    const client = getClient();
    if (!client) throw new Error('test db not initialized');
    return client.query.posts.findMany({
      where: $.eq(schema.posts.channelId, channelId),
      orderBy: $.asc(schema.posts.id),
    });
  }

  function uniqueViolationReports(capture: ReturnType<typeof vi.fn>) {
    return capture.mock.calls.filter(
      ([event, props]) =>
        event === 'app_error' &&
        props?.errorTitle === 'insertPostsBatch unique violation'
    );
  }

  // perfTime reports through console.log when perf logging is on.
  async function perfLabels(run: () => Promise<unknown>) {
    const g = globalThis as { __TLON_PERF__?: boolean };
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    g.__TLON_PERF__ = true;
    perfRefresh();
    try {
      await run();
      return log.mock.calls
        .map(([line]) => line)
        .filter((line) => typeof line === 'string' && line.startsWith('[perf]'))
        .map((line: string) => line.split(' ')[1]);
    } finally {
      delete g.__TLON_PERF__;
      perfRefresh();
      log.mockRestore();
    }
  }

  test('an id match plus a cache_id match on another row replaces the stale row', async () => {
    const capture = vi.fn();
    useDebugStore.getState().initializeErrorLogger({ capture });
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await queries.insertChannelPosts({
      posts: [makePost('post-i', 1000, 1), makePost('post-j', 2000, 2)],
    });

    const labels = await perfLabels(() =>
      queries.insertChannelPosts({ posts: [makePost('post-i', 2000, 2)] })
    );

    expect(labels).toContain('insertPostsBatch.replaceStaleCacheIdHolders');
    const rows = await storedPosts();
    expect(rows.map((r) => [r.id, r.sentAt, r.sequenceNum])).toEqual([
      ['post-i', 2000, 2],
    ]);
    await vi.waitFor(() =>
      expect(uniqueViolationReports(capture)).toHaveLength(1)
    );
    expect(uniqueViolationReports(capture)[0][1]).toMatchObject({
      channelKinds: ['chat'],
      batchSize: 1,
      replyCount: 0,
      topLevelCount: 1,
      distinctAuthors: 1,
    });
  });

  test('a replaced stale row does not pass on its hidden flag', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await queries.insertChannelPosts({
      posts: [makePost('post-a', 1000, 1), makePost('post-b', 2000, 2)],
    });
    await queries.updatePost({ id: 'post-b', hidden: true });

    await queries.insertChannelPosts({ posts: [makePost('post-a', 2000, 2)] });

    // Accepted: the server re-applies hidden posts on the next sync.
    const rows = await storedPosts();
    expect(rows.map((r) => [r.id, r.hidden])).toEqual([['post-a', false]]);
  });

  test('replacing the channel preview row repoints lastPostId', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await queries.insertChannelPosts({
      posts: [makePost('post-a', 1000, 1), makePost('post-b', 2000, 2)],
    });
    await queries.updateChannel({
      id: channelId,
      lastPostId: 'post-b',
      lastPostAt: 2000,
    });

    await queries.insertChannelPosts({ posts: [makePost('post-a', 2000, 2)] });

    expect((await storedPosts()).map((r) => r.id)).toEqual(['post-a']);
    const channel = await queries.getChannel({ id: channelId });
    expect(channel!.lastPostId).toBe('post-a');
    expect(channel!.lastPostAt).toBe(2000);
  });

  test('re-inserting an unchanged post deletes nothing', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await queries.insertChannelPosts({
      posts: [makePost('post-i', 1000, 1), makePost('post-j', 2000, 2)],
    });
    const labels = await perfLabels(() =>
      queries.insertChannelPosts({ posts: [makePost('post-i', 1000, 1)] })
    );

    expect(labels).toContain('insertPostsBatch.insertPosts');
    expect(labels).not.toContain('insertPostsBatch.replaceStaleCacheIdHolders');
    const rows = await storedPosts();
    expect(rows.map((r) => [r.id, r.sentAt, r.sequenceNum])).toEqual([
      ['post-i', 1000, 1],
      ['post-j', 2000, 2],
    ]);
  });

  test('two incoming rows sharing a cache_id collapse to the later one', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);

    await queries.insertChannelPosts({
      posts: [makePost('post-x', 3000, 3), makePost('post-y', 3000, 3)],
    });

    const rows = await storedPosts();
    expect(rows.map((r) => r.id)).toEqual(['post-y']);
  });

  test('a collision with a row inserted earlier in the same batch recovers', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await queries.insertChannelPosts({ posts: [makePost('post-a', 1000, 1)] });

    await queries.insertChannelPosts({
      posts: [makePost('post-b', 2000, 2), makePost('post-a', 2000, 2)],
    });

    const rows = await storedPosts();
    expect(rows.map((r) => [r.id, r.sentAt, r.sequenceNum])).toEqual([
      ['post-a', 2000, 2],
    ]);
  });

  async function insertGroupChannel() {
    const groupId = '~zod/cache-id-group';
    await queries.insertGroups({
      groups: [
        {
          id: groupId,
          currentUserIsMember: true,
          currentUserIsHost: false,
          hostUserId: '~zod',
        } as unknown as Parameters<
          typeof queries.insertGroups
        >[0]['groups'][number],
      ],
    });
    await queries.insertChannels([{ id: channelId, type: 'chat', groupId }]);
    return groupId;
  }

  test('a replaced row newer than the survivor does not become the preview', async () => {
    const groupId = await insertGroupChannel();
    await queries.insertChannelPosts({ posts: [makePost('post-a', 1000, 1)] });

    await queries.insertChannelPosts({
      posts: [
        makePost('post-b', 2000, 2, { receivedAt: 3000 }),
        makePost('post-a', 2000, 2, { receivedAt: 1000 }),
      ],
    });

    expect((await storedPosts()).map((r) => r.id)).toEqual(['post-a']);
    const channel = await queries.getChannel({ id: channelId });
    expect([channel!.lastPostId, channel!.lastPostAt]).toEqual([
      'post-a',
      1000,
    ]);
    const group = await queries.getGroup({ id: groupId });
    expect([group!.lastPostId, group!.lastPostAt]).toEqual(['post-a', 1000]);
  });

  test('a batch row renamed by a later cache_id match does not become the preview', async () => {
    const groupId = await insertGroupChannel();
    await queries.insertChannelPosts({
      posts: [makePost('post-a', 1000, 1), makePost('post-b', 2000, 2)],
    });

    await queries.insertChannelPosts({
      posts: [
        makePost('post-a', 2000, 2, { receivedAt: 1000 }),
        makePost('post-c', 2000, 2, { receivedAt: 500 }),
      ],
    });

    expect((await storedPosts()).map((r) => r.id)).toEqual(['post-c']);
    const channel = await queries.getChannel({ id: channelId });
    expect([channel!.lastPostId, channel!.lastPostAt]).toEqual(['post-c', 500]);
    const group = await queries.getGroup({ id: groupId });
    expect([group!.lastPostId, group!.lastPostAt]).toEqual(['post-c', 500]);
  });

  test('replacing the preview row falls back to the newest remaining post', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await queries.insertChannelPosts({
      posts: [
        makePost('post-a', 1000, 1),
        makePost('post-c', 1500, 3),
        makePost('post-b', 2000, 2),
      ],
    });

    await queries.insertChannelPosts({
      posts: [makePost('post-a', 2000, 2, { receivedAt: 1000 })],
    });

    expect((await storedPosts()).map((r) => r.id)).toEqual([
      'post-a',
      'post-c',
    ]);
    const channel = await queries.getChannel({ id: channelId });
    expect([channel!.lastPostId, channel!.lastPostAt]).toEqual([
      'post-c',
      1500,
    ]);
  });

  test('replacing the only top-level row clears a channel left with replies', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const reply = { type: 'reply' as const, parentId: 'absent-parent' };
    await queries.insertChannelPosts({
      posts: [makePost('post-a', 1000, 0, reply), makePost('post-b', 2000, 0)],
    });
    await queries.updateChannel({
      id: channelId,
      lastPostId: 'post-b',
      lastPostAt: 2000,
    });

    await queries.insertChannelPosts({
      posts: [makePost('post-a', 2000, 0, reply)],
    });

    expect((await storedPosts()).map((r) => r.id)).toEqual(['post-a']);
    const channel = await queries.getChannel({ id: channelId });
    expect([channel!.lastPostId, channel!.lastPostAt]).toEqual([null, null]);
  });
});

async function seedFailedEdit(id: string) {
  const channelId = `${id}-channel`;
  const editedContent = JSON.stringify([{ inline: ['Edited message'] }]);
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);
  const post: Post = {
    id,
    type: 'chat',
    channelId,
    authorId: '~zod',
    sentAt: 1000,
    receivedAt: 1000,
    sequenceNum: 1,
    content: JSON.stringify([{ inline: ['Original message'] }]),
    title: '',
    image: '',
    syncedAt: Date.now(),
  };
  await queries.insertChannelPosts({ posts: [post] });
  await queries.updatePost({
    id: post.id,
    editStatus: 'failed',
    lastEditContent: editedContent,
    lastEditTitle: 'Edited title',
    lastEditImage: 'edited-image',
  });
  return { editedContent, post };
}

test('insertPosts: tracks a failed edit once matching server content arrives', async () => {
  const capture = vi.fn();
  useDebugStore.getState().initializeErrorLogger({ capture });
  const { editedContent, post } = await seedFailedEdit('edited-post');
  await queries.insertChannelPosts({
    posts: [
      {
        ...post,
        content: editedContent,
        title: 'Edited title',
        image: 'edited-image',
        isEdited: true,
      },
    ],
  });

  expect(capture).toHaveBeenCalledWith(AnalyticsEvent.PostEditCompleted, {});
  expect(await queries.getPost({ postId: post.id })).toMatchObject({
    content: editedContent,
    editStatus: null,
    lastEditContent: null,
  });
});

test('insertPosts: retains a failed edit marker across older server content', async () => {
  const capture = vi.fn();
  useDebugStore.getState().initializeErrorLogger({ capture });
  const { editedContent, post } = await seedFailedEdit('pending-edited-post');
  await queries.insertChannelPosts({
    posts: [{ ...post, isEdited: true }],
  });

  expect(capture).not.toHaveBeenCalledWith(
    AnalyticsEvent.PostEditCompleted,
    expect.anything()
  );
  expect(await queries.getPost({ postId: post.id })).toMatchObject({
    editStatus: 'failed',
    lastEditContent: editedContent,
    lastEditTitle: 'Edited title',
    lastEditImage: 'edited-image',
  });
});

test('insertPosts: removes only matching cached posts', async () => {
  const channelId = 'test-channel-3';
  const authorId = '~zod';
  const otherAuthorId = '~bus';
  const sentAt = 5000;

  // Setup channel
  await queries.insertChannels([{ id: channelId, type: 'chat' }]);

  // Insert cached posts - one that will match, one that won't
  const cachedPostMatching: Post = {
    id: 'cached-matching',
    type: 'chat',
    channelId,
    authorId,
    sentAt,
    receivedAt: sentAt,
    sequenceNum: 0,
    content: JSON.stringify([{ inline: ['Cached matching'] }]),
    syncedAt: Date.now(),
  };

  const cachedPostNonMatching: Post = {
    id: 'cached-non-matching',
    type: 'chat',
    channelId,
    authorId: otherAuthorId, // Different author
    sentAt,
    receivedAt: sentAt,
    sequenceNum: 0,
    content: JSON.stringify([{ inline: ['Cached non-matching'] }]),
    syncedAt: Date.now(),
  };

  await queries.insertChannelPosts({
    posts: [cachedPostMatching, cachedPostNonMatching],
  });

  // Insert real post that matches only the first cached post
  const realPost: Post = {
    id: 'real-post-matching',
    type: 'chat',
    channelId,
    authorId, // Matches first cached post
    sentAt, // Matches first cached post
    receivedAt: sentAt,
    sequenceNum: 15,
    content: JSON.stringify([{ inline: ['Real matching'] }]),
    syncedAt: Date.now(),
  };

  await queries.insertChannelPosts({ posts: [realPost] });

  // Verify only the matching cached post was removed
  const posts = await queries.getChanPosts({ channelId });
  expect(posts.length).toBe(2);

  const cachedPosts = posts.filter((p) => p.sequenceNum === 0);
  const realPosts = posts.filter((p) => p.sequenceNum !== 0);

  expect(cachedPosts.length).toBe(1);
  expect(cachedPosts[0].id).toBe('cached-non-matching');
  expect(cachedPosts[0].authorId).toBe(otherAuthorId);

  expect(realPosts.length).toBe(1);
  expect(realPosts[0].id).toBe('real-post-matching');
});

test('reconcileJoinedGroupChannels: two-way reconcile across all channel kinds', async () => {
  setScryOutputs([initResponse]);
  await syncInitData();

  const groupId = '~nibset-napwyn/tlon';
  const groupBefore = await queries.getGroup({
    id: groupId,
    includeUnjoinedChannels: true,
  });
  const joinedBefore = groupBefore!.channels.filter(
    (c) => c.currentUserIsMember === true
  );
  expect(joinedBefore.length).toBeGreaterThan(1);

  // Reconcile to a single joined channel: every other group channel — of any
  // kind — must be marked left, and the one in the list kept joined.
  const keepJoined = joinedBefore[0].id;
  const nowLeft = joinedBefore.slice(1).map((c) => c.id);

  await queries.reconcileJoinedGroupChannels({
    joinedChannelIds: [keepJoined],
  });

  const groupAfter = await queries.getGroup({
    id: groupId,
    includeUnjoinedChannels: true,
  });
  expect(
    groupAfter!.channels.find((c) => c.id === keepJoined)?.currentUserIsMember
  ).toBe(true);
  for (const channelId of nowLeft) {
    expect(
      groupAfter!.channels.find((c) => c.id === channelId)?.currentUserIsMember,
      `channel ${channelId} should now be left`
    ).toBe(false);
  }
});

const unreadTestChannelId = 'chat/~zod/react-clear/general';
const unreadTestGroupId = '~zod/react-clear';

function makeChannelUnread(
  overrides: Partial<ChannelUnread> = {}
): ChannelUnread {
  return {
    channelId: unreadTestChannelId,
    type: 'channel',
    count: 0,
    countWithoutThreads: 0,
    notify: true,
    updatedAt: 100,
    firstUnreadPostId: null,
    firstUnreadPostReceivedAt: null,
    ...overrides,
  };
}

function makeGroupUnread(overrides: Partial<GroupUnread> = {}): GroupUnread {
  return {
    groupId: unreadTestGroupId,
    count: 0,
    notify: true,
    notifyCount: 1,
    updatedAt: 100,
    ...overrides,
  };
}

function makeThreadUnread(
  overrides: Partial<ThreadUnreadState> = {}
): ThreadUnreadState {
  return {
    channelId: unreadTestChannelId,
    threadId: 'thread-react',
    count: 0,
    notify: true,
    updatedAt: 100,
    firstUnreadPostId: null,
    firstUnreadPostReceivedAt: null,
    ...overrides,
  };
}

test('repeated unread snapshots skip unchanged rows but keep thread-only changes', async () => {
  const apply = (thread: ThreadUnreadState) =>
    batchEffects('unreads', async (ctx) => {
      await queries.insertGroupUnreads([makeGroupUnread()], ctx);
      await queries.insertChannelUnreads(
        [makeChannelUnread({ threadUnreads: [thread] })],
        ctx
      );
      return ctx.pendingEffects;
    });
  const thread = makeThreadUnread({ firstUnreadPostId: 'first' });
  expect(await apply(thread)).toEqual(
    new Set(['groupUnreads', 'channelUnreads', 'threadUnreads'])
  );
  expect((await apply(thread)).size).toBe(0);
  expect(await apply(makeThreadUnread())).toEqual(
    new Set(['channelUnreads', 'threadUnreads'])
  );
  expect(
    await queries.getThreadUnreadsByChannel({ channelId: unreadTestChannelId })
  ).toMatchObject([{ firstUnreadPostId: null }]);
  await batchEffects('standalone thread', async (ctx) => {
    await queries.insertThreadUnreads([makeThreadUnread()], ctx);
    expect(ctx.pendingEffects.size).toBe(0);
    await queries.insertThreadUnreads([thread], ctx);
    expect(ctx.pendingEffects.has('threadUnreads')).toBe(true);
  });
});

test('a post only joins the thread unread from its own channel', async () => {
  const [post] = getRangedPosts('first', 1, 2);
  await queries.insertChannels([
    { id: 'first', type: 'chat' },
    { id: 'second', type: 'chat' },
  ]);
  await queries.insertChannelPosts({ posts: [post] });
  await queries.insertThreadUnreads([
    makeThreadUnread({ channelId: 'second', threadId: post.id }),
  ]);
  expect(
    (await queries.getPostWithRelations({ id: post.id }))?.threadUnread
  ).toBeNull();
  await queries.insertThreadUnreads([
    makeThreadUnread({ channelId: 'first', threadId: post.id }),
  ]);
  expect(
    (await queries.getPostWithRelations({ id: post.id }))?.threadUnread
      ?.channelId
  ).toBe('first');
});

test('clearChannelUnread clears notification-only channel activity', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  await queries.insertChannelUnreads([makeChannelUnread()]);

  await queries.clearChannelUnread(unreadTestChannelId);

  const unread = await client.query.channelUnreads.findFirst({
    where: $.eq(schema.channelUnreads.channelId, unreadTestChannelId),
  });
  expect(unread).toMatchObject({
    count: 0,
    countWithoutThreads: 0,
    notify: false,
  });
});

test('channel unread clears preserve notify while a thread notification remains', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  await queries.insertChannelUnreads([
    makeChannelUnread({ count: 1, countWithoutThreads: 1 }),
  ]);
  await queries.insertThreadUnreads([makeThreadUnread()]);

  await queries.clearChannelUnread(unreadTestChannelId);

  const unread = await client.query.channelUnreads.findFirst({
    where: $.eq(schema.channelUnreads.channelId, unreadTestChannelId),
  });
  expect(unread).toMatchObject({
    count: 0,
    countWithoutThreads: 0,
    notify: true,
  });

  const decrementChannelId = 'chat/~zod/decrement-preserve-thread/general';
  await queries.insertChannelUnreads([
    makeChannelUnread({ channelId: decrementChannelId, count: 3 }),
  ]);
  await queries.insertThreadUnreads([
    makeThreadUnread({ channelId: decrementChannelId }),
  ]);

  await queries.updateChannelUnreadCount({
    channelId: decrementChannelId,
    decrement: 3,
  });

  const decrementedUnread = await client.query.channelUnreads.findFirst({
    where: $.eq(schema.channelUnreads.channelId, decrementChannelId),
  });
  expect(decrementedUnread).toMatchObject({
    count: 0,
    notify: true,
  });
});

test('notifying unread source count includes notification-only sources', async () => {
  await queries.insertGroupUnreads([makeGroupUnread()]);
  await queries.insertChannelUnreads([makeChannelUnread()]);
  await queries.insertThreadUnreads([makeThreadUnread()]);

  expect(await queries.getNotifyingUnreadSourceCount()).toBe(3);
});

test('group unread count updates clear notification state when count reaches zero', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  const groupId = '~zod/decrement-clear';
  await queries.insertGroupUnreads([
    makeGroupUnread({ groupId, count: 3, notify: true, notifyCount: 2 }),
  ]);

  await queries.updateGroupUnreadCount({ groupId, decrement: 3 });

  const unread = await client.query.groupUnreads.findFirst({
    where: $.eq(schema.groupUnreads.groupId, groupId),
  });
  expect(unread).toMatchObject({
    count: 0,
    notify: false,
    notifyCount: 0,
  });
});

test('group unread count updates preserve notification state while a thread notification remains', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  const groupId = groupsData[0].id;
  const channelId = 'chat/~zod/decrement-preserve-thread/general';
  await queries.insertGroups({ groups: [groupsData[0]] });
  await queries.insertChannels([{ id: channelId, type: 'chat', groupId }]);
  await queries.insertGroupUnreads([
    makeGroupUnread({ groupId, count: 3, notify: true, notifyCount: 1 }),
  ]);
  await queries.insertChannelUnreads([
    makeChannelUnread({ channelId, count: 0, notify: true }),
  ]);
  await queries.insertThreadUnreads([makeThreadUnread({ channelId })]);

  await queries.updateGroupUnreadCount({ groupId, decrement: 3 });

  const unread = await client.query.groupUnreads.findFirst({
    where: $.eq(schema.groupUnreads.groupId, groupId),
  });
  expect(unread).toMatchObject({
    count: 0,
    notify: true,
    notifyCount: 1,
  });
});

test('channel unread count updates clear notification state when count reaches zero', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  const channelId = 'chat/~zod/decrement-clear/general';
  await queries.insertChannelUnreads([
    makeChannelUnread({ channelId, count: 3, notify: true }),
  ]);

  await queries.updateChannelUnreadCount({ channelId, decrement: 3 });

  const unread = await client.query.channelUnreads.findFirst({
    where: $.eq(schema.channelUnreads.channelId, channelId),
  });
  expect(unread).toMatchObject({
    count: 0,
    notify: false,
  });
});

test('a batch of previews preserves missing fields, clears explicit nulls and skips joined groups', async () => {
  const preview = {
    id: '~bus/preview',
    currentUserIsMember: false,
    currentUserIsHost: false,
    hostUserId: '~bus',
  };
  const other = { ...preview, id: '~bus/other' };
  const joined = { ...preview, id: '~bus/joined', currentUserIsMember: true };
  await getClient()!
    .insert(schema.groups)
    .values([
      { ...preview, memberCount: 12, title: 'Previous', iconImage: 'icon.png' },
      { ...other, title: 'Other', memberCount: 42 },
      { ...joined, title: 'Joined' },
    ]);

  await queries.insertUnjoinedGroups([
    { ...preview, title: 'Updated', iconImage: null },
    { ...other, haveInvite: true },
    { ...preview, id: joined.id, title: 'Outdated' },
  ]);
  const groups = await queries.getGroupPreviews([
    preview.id,
    other.id,
    joined.id,
  ]);
  expect(groups.find((group) => group.id === preview.id)).toMatchObject({
    memberCount: 12,
    title: 'Updated',
    iconImage: null,
  });
  expect(groups.find((group) => group.id === other.id)).toMatchObject({
    title: 'Other',
    memberCount: 42,
    haveInvite: true,
  });
  expect(groups.find((group) => group.id === joined.id)).toMatchObject({
    currentUserIsMember: true,
    title: 'Joined',
  });
});

test('group unread writes invalidate group detail queries', () => {
  expect(queries.getGroup.meta.tableDependencies).toEqual(
    expect.arrayContaining(['groupUnreads'])
  );
  expect(queries.getPersonalGroup.meta.tableDependencies).toEqual(
    expect.arrayContaining(['groupUnreads'])
  );
  expect(queries.getBotHomeGroup.meta.tableDependencies).toEqual(
    expect.arrayContaining(['groupUnreads'])
  );
});

test('channel unread count updates invalidate channel unreads', () => {
  expect(queries.updateChannelUnreadCount.meta.tableEffects).toEqual([
    'channelUnreads',
  ]);
});

// The group-channel bot popup gates on group.members (via useGroup), so member
// churn must refresh getGroup. Assert both sides of the invalidation relation:
// the member writers declare the 'groups' effect AND getGroup depends on it.
// Either side regressing silently breaks popup reactivity.
test('membership writes invalidate group detail queries', async () => {
  const chatId = '~zod/group';
  const contactId = '~bus';
  await batchEffects('join', async (ctx) => {
    await queries.insertMembers(
      { members: [{ chatId, contactId, membershipType: 'group' }] },
      ctx
    );
    expect(ctx.pendingEffects.has('groups')).toBe(true);
  });
  await batchEffects('leave', async (ctx) => {
    await queries.removeChatMembers({ chatId, contactIds: [contactId] }, ctx);
    expect(ctx.pendingEffects.has('groups')).toBe(true);
  });
  expect(queries.addChatMembers.meta.tableEffects).toEqual(
    expect.arrayContaining(['groups'])
  );
  expect(queries.getGroup.meta.tableDependencies).toEqual(
    expect.arrayContaining(['groups'])
  );
});

test('insertChannelUnreads updates nested thread unread conflicts', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  const threadId = 'nested-thread-react';
  await queries.insertChannelUnreads([
    makeChannelUnread({
      count: 1,
      threadUnreads: [
        makeThreadUnread({
          threadId,
          count: 1,
        }),
      ],
    }),
  ]);

  await queries.insertChannelUnreads([
    makeChannelUnread({
      notify: false,
      updatedAt: 200,
      threadUnreads: [
        makeThreadUnread({
          threadId,
          notify: false,
          updatedAt: 200,
        }),
      ],
    }),
  ]);

  const unread = await client.query.threadUnreads.findFirst({
    where: $.and(
      $.eq(schema.threadUnreads.channelId, unreadTestChannelId),
      $.eq(schema.threadUnreads.threadId, threadId)
    ),
  });
  expect(unread).toMatchObject({
    count: 0,
    notify: false,
    updatedAt: 200,
  });
});

test('init batches per-channel post order, including clears, without adding channels', async () => {
  const channels = Array.from({ length: 201 }, (_, i) => ({
    channelId: `chat/~zod/order-${i}`,
    order: i === 0 ? [] : [`post-${i}`, 'another-post'],
  }));
  const client = getClient()!;
  await client.insert(schema.channels).values(
    channels.map(({ channelId }) => ({
      id: channelId,
      type: 'chat' as const,
      order: ['old'],
    }))
  );
  await queries.insertChannelOrder([
    ...channels,
    { channelId: 'absent', order: [] },
  ]);
  const rows = await client
    .select({
      id: schema.channels.id,
      order: schema.channels.order,
    })
    .from(schema.channels);
  expect(new Map(rows.map(({ id, order }) => [id, order]))).toEqual(
    new Map(channels.map(({ channelId, order }) => [channelId, order]))
  );
});

test('empty changes do not invalidate chats or start a transaction', async () => {
  const client = getClient()!;
  const run = vi.spyOn(client, 'run');
  try {
    await batchEffects('empty changes', async (ctx) => {
      await queries.insertGroups({ groups: [] }, ctx);
      await queries.insertChannels([], ctx);
      await queries.insertPinnedItems([], ctx);
      await queries.insertMembers({ members: [] }, ctx);
      await queries.insertBlockedContacts({ blockedIds: [] }, ctx);
      await queries.insertContextLensRuns([], ctx);
      await queries.insertChanges(
        {
          posts: [],
          groups: [],
          contacts: [],
          deletedChannelIds: [],
          unreads: { groupUnreads: [], channelUnreads: [], threadActivity: [] },
        },
        ctx
      );
      expect(ctx.pendingEffects.size).toBe(0);
    });
    expect(run).not.toHaveBeenCalled();
  } finally {
    run.mockRestore();
  }
});

test('insertChanges writes unreads inside its existing transaction', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  await queries.insertChanges({
    posts: [],
    groups: [],
    contacts: [],
    deletedChannelIds: [],
    unreads: {
      groupUnreads: [makeGroupUnread()],
      channelUnreads: [makeChannelUnread()],
      threadActivity: [makeThreadUnread()],
    },
  });

  expect(await client.$count(schema.groupUnreads)).toBe(1);
  expect(await client.$count(schema.channelUnreads)).toBe(1);
  expect(await client.$count(schema.threadUnreads)).toBe(1);
});

test('unread inserts take more rows than one statement can bind', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  // Enough rows to pass SQLite's 32,766 bound parameters in all three tables.
  const rowCount = 7000;
  const ids = Array.from({ length: rowCount }, (_, i) => `${i}`);

  await queries.insertGroupUnreads(
    ids.map((id) => makeGroupUnread({ groupId: `~zod/bulk-${id}` }))
  );
  await queries.insertChannelUnreads(
    ids.map((id) =>
      makeChannelUnread({
        channelId: `chat/~zod/bulk/${id}`,
        threadUnreads: [makeThreadUnread({ threadId: `nested-${id}` })],
      })
    )
  );
  await queries.insertThreadUnreads(
    ids.map((id) => makeThreadUnread({ threadId: `direct-${id}` }))
  );

  expect(await client.$count(schema.groupUnreads)).toBe(rowCount);
  expect(await client.$count(schema.channelUnreads)).toBe(rowCount);
  expect(await client.$count(schema.threadUnreads)).toBe(rowCount * 2);
});

test('thread unread queries treat notification-only activity as unread until cleared', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  const threadId = 'thread-react';
  await queries.insertThreadUnreads([makeThreadUnread({ threadId })]);

  expect(
    await queries.getThreadUnreadsByChannel({
      channelId: unreadTestChannelId,
      excludeRead: true,
    })
  ).toHaveLength(1);

  await queries.clearThreadUnread({ channelId: unreadTestChannelId, threadId });

  const unread = await client.query.threadUnreads.findFirst({
    where: $.and(
      $.eq(schema.threadUnreads.channelId, unreadTestChannelId),
      $.eq(schema.threadUnreads.threadId, threadId)
    ),
  });
  expect(unread).toMatchObject({
    count: 0,
    notify: false,
  });
  expect(
    await queries.getThreadUnreadsByChannel({
      channelId: unreadTestChannelId,
      excludeRead: true,
    })
  ).toHaveLength(0);
});

// TLON-5606: `getPendingPosts` feeds the main-channel pending-merge layer.
// Once a failed optimistic row is marked deleted, it must not come back as a
// "pending" row and ghost the bottom of the chat scroller.
describe('getPendingPosts', () => {
  const channelId = 'pending-test-channel';
  const authorId = '~zod';
  // Keep seeded rows distinct on the (channelId, authorId, sentAt,
  // sequenceNum) cache_id unique index, even when inserts happen in the same
  // millisecond on fast CI runners.
  let seedCounter = 0;

  async function seedPost(overrides: Partial<Post>): Promise<Post> {
    const t = Date.now() + seedCounter++;
    const base: Post = {
      id: `post-${overrides.sentAt ?? t}-${Math.random()}`,
      type: 'chat',
      channelId,
      authorId,
      sentAt: t,
      receivedAt: t,
      sequenceNum: 0,
      content: JSON.stringify([{ inline: ['seed'] }]),
      syncedAt: t,
      ...overrides,
    } as Post;
    await queries.insertChannelPosts({ posts: [base] });
    return base;
  }

  test('includes optimistic enqueued and pending rows', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const enqueued = await seedPost({
      id: 'enq',
      deliveryStatus: 'enqueued',
      isDeleted: false,
    });
    const pending = await seedPost({
      id: 'pend',
      deliveryStatus: 'pending',
      isDeleted: false,
    });
    const ids = (await queries.getPendingPosts(channelId)).map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining([enqueued.id, pending.id]));
  });

  test('includes failed rows that have not been cleared (Retry sheet must surface these)', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const failed = await seedPost({
      id: 'failed',
      deliveryStatus: 'failed',
      isDeleted: false,
    });
    const ids = (await queries.getPendingPosts(channelId)).map((p) => p.id);
    expect(ids).toContain(failed.id);
  });

  test('excludes truly local-only deleted failed sends (TLON-5606 ghost-row fix)', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const failedCleared = await seedPost({
      id: 'failed-cleared',
      deliveryStatus: 'failed',
      isDeleted: true,
    });
    const ids = (await queries.getPendingPosts(channelId)).map((p) => p.id);
    expect(ids).not.toContain(failedCleared.id);
  });

  test('includes deleted markPostSent / needs_verification rows so the remount path still has a tombstone source', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    // `markPostSent` catch-up: server already acknowledged, sequenced
    // `addPost` hasn't arrived yet, and the user deleted in the gap.
    const sentCatchUp = await seedPost({
      id: 'sent-catchup',
      deliveryStatus: 'sent',
      sequenceNum: 0,
      isDeleted: true,
    });
    // `needs_verification` may also have reached the server.
    const verifyCleared = await seedPost({
      id: 'verify-cleared',
      deliveryStatus: 'needs_verification',
      sequenceNum: 0,
      isDeleted: true,
    });
    const ids = (await queries.getPendingPosts(channelId)).map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([sentCatchUp.id, verifyCleared.id])
    );
  });

  test('includes deleted in-flight rows (enqueued / pending) so the tombstone stays visible while delivery polling resolves', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const enqueuedCleared = await seedPost({
      id: 'enqueued-cleared',
      deliveryStatus: 'enqueued',
      sequenceNum: 0,
      isDeleted: true,
    });
    const pendingCleared = await seedPost({
      id: 'pending-cleared',
      deliveryStatus: 'pending',
      sequenceNum: 0,
      isDeleted: true,
    });
    const ids = (await queries.getPendingPosts(channelId)).map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([enqueuedCleared.id, pendingCleared.id])
    );
  });

  test('excludes confirmed rows (null deliveryStatus) regardless of isDeleted', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const confirmed = await seedPost({
      id: 'confirmed',
      sequenceNum: 5,
      deliveryStatus: null,
      isDeleted: false,
    });
    const confirmedTombstone = await seedPost({
      id: 'confirmed-tombstone',
      sequenceNum: 6,
      deliveryStatus: null,
      isDeleted: true,
    });
    const ids = (await queries.getPendingPosts(channelId)).map((p) => p.id);
    expect(ids).not.toContain(confirmed.id);
    expect(ids).not.toContain(confirmedTombstone.id);
  });

  test('excludes replies regardless of isDeleted', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const reply = await seedPost({
      id: 'reply',
      type: 'reply',
      parentId: 'some-parent',
      deliveryStatus: 'pending',
      isDeleted: false,
    });
    const ids = (await queries.getPendingPosts(channelId)).map((p) => p.id);
    expect(ids).not.toContain(reply.id);
  });
});

// TLON-5606: `undoOptimisticReplyBump` must undo a single optimistic reply
// add without clobbering server-sourced reply summary state. Two regimes:
// complete local cache → full recompute; partial local cache → decrement
// only.
describe('undoOptimisticReplyBump', () => {
  const channelId = 'undo-reply-bump-channel';
  const parentId = 'undo-reply-bump-parent';

  async function seedParent(overrides: Partial<Post>) {
    await queries.insertChannelPosts({
      posts: [
        {
          id: parentId,
          type: 'chat',
          channelId,
          authorId: '~parent',
          sentAt: 1000,
          receivedAt: 1000,
          sequenceNum: 1,
          content: JSON.stringify([{ inline: ['parent'] }]),
          syncedAt: Date.now(),
          ...overrides,
        } as unknown as Post,
      ],
    });
  }

  async function seedReply(
    authorId: string,
    sentAt: number,
    overrides: Partial<Post> = {}
  ) {
    await queries.insertChannelPosts({
      posts: [
        {
          id: `${authorId}-${sentAt}`,
          type: 'reply',
          parentId,
          channelId,
          authorId,
          sentAt,
          receivedAt: sentAt,
          sequenceNum: 0,
          content: JSON.stringify([{ inline: [`reply at ${sentAt}`] }]),
          syncedAt: Date.now(),
          isDeleted: false,
          ...overrides,
        } as unknown as Post,
      ],
    });
  }

  test('complete local cache: A -> B -> A after deleting the last A recomputes to ["A", "B"] recency (most-recent last)', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    // The third A has already been hard-deleted by the caller. At this
    // point the parent still reflects the pre-delete count (3) because
    // `addReplyToPost` incremented it. `aliveCount + 1 === replyCount`
    // means we are in the complete-cache regime.
    await seedParent({
      replyCount: 3,
      replyTime: 1300,
      replyContactIds: ['~bravo', '~alfa'],
      optimisticReplyBumpCount: 1,
    });
    await seedReply('~alfa', 1100);
    await seedReply('~bravo', 1200);

    await queries.undoOptimisticReplyBump({ parentId });

    const parent = await queries.getPost({ postId: parentId });
    expect(parent!.replyCount).toBe(2);
    expect(parent!.replyTime).toBe(1200);
    // Surviving A@1100, B@1200 → appendContactIdToReplies semantics yield
    // ['~alfa', '~bravo'] (most recent at the end, not the clobbered
    // pre-delete ordering).
    expect(parent!.replyContactIds).toEqual(['~alfa', '~bravo']);
  });

  test('complete local cache: recompute preserves recency semantics after undo', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    // Parent's replyCount = aliveCount + 1 → complete regime.
    await seedParent({
      replyCount: 3,
      replyTime: 1300,
      replyContactIds: ['~alfa', '~bravo'],
      optimisticReplyBumpCount: 1,
    });
    // Surviving replies after the failed-optimistic delete, in chronological
    // order: alfa @1100, bravo @1200. Recompute must yield ['~alfa', '~bravo'].
    await seedReply('~alfa', 1100);
    await seedReply('~bravo', 1200);

    await queries.undoOptimisticReplyBump({ parentId });

    const parent = await queries.getPost({ postId: parentId });
    expect(parent!.replyCount).toBe(2);
    expect(parent!.replyTime).toBe(1200);
    expect(parent!.replyContactIds).toEqual(['~alfa', '~bravo']);
    expect(parent!.optimisticReplyBumpCount).toBe(0);
  });

  test('partial local cache: preserves server-sourced replyTime / replyContactIds, decrements replyCount', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    // Server says 8 replies. Only 1 is locally cached — the one we are
    // about to pretend we just hard-deleted. After delete, aliveCount === 0.
    // The parent still carries server-known replyTime / replyContactIds.
    const serverContactIds = ['~remote-1', '~remote-2', '~remote-3'];
    await seedParent({
      replyCount: 8,
      replyTime: 9999,
      replyContactIds: serverContactIds,
      optimisticReplyBumpCount: 1,
    });
    // No local replies — simulating the one local reply having just been
    // hard-deleted by `clearUnsentPost`.

    await queries.undoOptimisticReplyBump({ parentId });

    const parent = await queries.getPost({ postId: parentId });
    // Count decremented by 1 (undoes the optimistic +1 from addReplyToPost).
    expect(parent!.replyCount).toBe(7);
    // Server-sourced fields left intact.
    expect(parent!.replyTime).toBe(9999);
    expect(parent!.replyContactIds).toEqual(serverContactIds);
    expect(parent!.optimisticReplyBumpCount).toBe(0);
  });

  test('partial local cache with alive local replies: still preserves server fields', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await seedParent({
      replyCount: 5,
      replyTime: 9999,
      replyContactIds: ['~remote-1', '~remote-2'],
      optimisticReplyBumpCount: 1,
    });
    // 2 local undeleted replies. The parent's replyCount (5) is greater
    // than aliveCount (2) + 1 (the deleted one) = 3, so we're still in the
    // partial regime.
    await seedReply('~alfa', 1100);
    await seedReply('~bravo', 1200);

    await queries.undoOptimisticReplyBump({ parentId });

    const parent = await queries.getPost({ postId: parentId });
    expect(parent!.replyCount).toBe(4);
    expect(parent!.replyTime).toBe(9999);
    expect(parent!.replyContactIds).toEqual(['~remote-1', '~remote-2']);
    expect(parent!.optimisticReplyBumpCount).toBe(0);
  });

  test('replyCount never goes below 0', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await seedParent({ replyCount: 0, optimisticReplyBumpCount: 1 });

    await queries.undoOptimisticReplyBump({ parentId });

    const parent = await queries.getPost({ postId: parentId });
    expect(parent!.replyCount).toBe(0);
    expect(parent!.optimisticReplyBumpCount).toBe(0);
  });

  test('server-authoritative replyMeta override clears optimistic bump tracking, so undo is a no-op', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await seedParent({
      replyCount: 4,
      replyTime: 9999,
      replyContactIds: ['~remote-1', '~remote-2', '~remote-3'],
      optimisticReplyBumpCount: 0,
    });
    await seedReply('~alfa', 1100, { sequenceNum: 101 });
    await seedReply('~bravo', 1200, { sequenceNum: 102 });
    await seedReply('~charlie', 1300, { sequenceNum: 103 });

    await queries.undoOptimisticReplyBump({ parentId });

    const parent = await queries.getPost({ postId: parentId });
    expect(parent!.replyCount).toBe(4);
    expect(parent!.replyTime).toBe(9999);
    expect(parent!.replyContactIds).toEqual([
      '~remote-1',
      '~remote-2',
      '~remote-3',
    ]);
    expect(parent!.optimisticReplyBumpCount).toBe(0);
  });
});

// TLON-5606: `recomputeChannelLastPost` must repoint `lastPostId` and
// `lastPostAt` to the newest previewable top-level post after a hard delete.
describe('recomputeChannelLastPost', () => {
  const channelId = 'preview-test-channel';

  async function seedTopLevel(
    id: string,
    receivedAt: number,
    overrides: Partial<Post> = {}
  ) {
    await queries.insertChannelPosts({
      posts: [
        {
          id,
          type: 'chat',
          channelId,
          authorId: '~zod',
          sentAt: receivedAt,
          receivedAt,
          sequenceNum: receivedAt,
          content: JSON.stringify([{ inline: [`post ${receivedAt}`] }]),
          syncedAt: Date.now(),
          ...overrides,
        } as unknown as Post,
      ],
    });
  }

  test('repoints to the newest remaining non-deleted top-level post', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await seedTopLevel('post-old', 1000);
    await seedTopLevel('post-new', 2000);
    await queries.updateChannel({
      id: channelId,
      lastPostId: 'post-new',
      lastPostAt: 2000,
    });

    // Simulate the hard-delete of post-new (caller removed the row first).
    await queries.deletePost('post-new');
    await queries.recomputeChannelLastPost({ channelId });

    const channel = await queries.getChannel({ id: channelId });
    expect(channel!.lastPostId).toBe('post-old');
    expect(channel!.lastPostAt).toBe(1000);
  });

  test('clears lastPostId / lastPostAt when no previewable posts remain', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await seedTopLevel('only-post', 1500);
    await queries.updateChannel({
      id: channelId,
      lastPostId: 'only-post',
      lastPostAt: 1500,
    });

    await queries.deletePost('only-post');
    await queries.recomputeChannelLastPost({ channelId });

    const channel = await queries.getChannel({ id: channelId });
    expect(channel!.lastPostId).toBeNull();
    expect(channel!.lastPostAt).toBeNull();
  });

  test('skips deleted and reply rows when choosing the channel head', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    await seedTopLevel('top-old', 1000);
    await seedTopLevel('top-new-deleted', 2000, { isDeleted: true });
    await queries.insertChannelPosts({
      posts: [
        {
          id: 'reply-newest',
          type: 'reply',
          parentId: 'top-old',
          channelId,
          authorId: '~zod',
          sentAt: 3000,
          receivedAt: 3000,
          sequenceNum: 99,
          content: JSON.stringify([{ inline: ['reply'] }]),
          syncedAt: Date.now(),
        } as unknown as Post,
      ],
    });

    await queries.recomputeChannelLastPost({ channelId });

    const channel = await queries.getChannel({ id: channelId });
    // Skips reply-newest (reply) and top-new-deleted (isDeleted=true).
    expect(channel!.lastPostId).toBe('top-old');
    expect(channel!.lastPostAt).toBe(1000);
  });

  test('also repairs parent group lastPostId / lastPostAt when the channel belongs to a group', async () => {
    const groupId = '~zod/group-with-preview';
    await queries.insertGroups({
      groups: [
        {
          id: groupId,
          currentUserIsMember: true,
          currentUserIsHost: false,
          hostUserId: '~zod',
          lastPostId: 'to-be-replaced',
          lastPostAt: 2000,
        } as unknown as Parameters<
          typeof queries.insertGroups
        >[0]['groups'][number],
      ],
    });
    await queries.insertChannels([{ id: channelId, type: 'chat', groupId }]);
    await seedTopLevel('group-old', 1000);
    await seedTopLevel('group-new', 2000);
    await queries.updateChannel({
      id: channelId,
      lastPostId: 'group-new',
      lastPostAt: 2000,
    });

    // Hard-delete the newest post, then recompute.
    await queries.deletePost('group-new');
    await queries.recomputeChannelLastPost({ channelId });

    const channel = await queries.getChannel({ id: channelId });
    expect(channel!.lastPostId).toBe('group-old');
    expect(channel!.lastPostAt).toBe(1000);

    const group = await queries.getGroup({ id: groupId });
    // Group last-post metadata must follow the channel head back down.
    expect(group!.lastPostId).toBe('group-old');
    expect(group!.lastPostAt).toBe(1000);
  });

  test('clears parent group lastPostId / lastPostAt when no channel in the group has any previewable post', async () => {
    const groupId = '~zod/empty-group';
    await queries.insertGroups({
      groups: [
        {
          id: groupId,
          currentUserIsMember: true,
          currentUserIsHost: false,
          hostUserId: '~zod',
          lastPostId: 'stale',
          lastPostAt: 5000,
        } as unknown as Parameters<
          typeof queries.insertGroups
        >[0]['groups'][number],
      ],
    });
    await queries.insertChannels([{ id: channelId, type: 'chat', groupId }]);
    await seedTopLevel('only-post', 3000);
    await queries.updateChannel({
      id: channelId,
      lastPostId: 'only-post',
      lastPostAt: 3000,
    });

    await queries.deletePost('only-post');
    await queries.recomputeChannelLastPost({ channelId });

    const group = await queries.getGroup({ id: groupId });
    expect(group!.lastPostId).toBeNull();
    expect(group!.lastPostAt).toBeNull();
  });

  test('group-head recomputation skips sibling channels with lastPostId = null even when their stale lastPostAt is newest', async () => {
    const groupId = '~zod/group-sibling-repair';
    const validSiblingId = 'chat/~zod/group-sibling-valid';
    const nulledSiblingId = 'chat/~zod/group-sibling-nulled';
    await queries.insertGroups({
      groups: [
        {
          id: groupId,
          currentUserIsMember: true,
          currentUserIsHost: false,
          hostUserId: '~zod',
        } as unknown as Parameters<
          typeof queries.insertGroups
        >[0]['groups'][number],
      ],
    });
    await queries.insertChannels([
      { id: channelId, type: 'chat', groupId },
      { id: validSiblingId, type: 'chat', groupId },
      { id: nulledSiblingId, type: 'chat', groupId },
    ]);

    // Seed the channel we're about to delete from.
    await seedTopLevel('channel-head', 1000);
    await queries.updateChannel({
      id: channelId,
      lastPostId: 'channel-head',
      lastPostAt: 1000,
    });
    // Valid sibling still has a real preview.
    await queries.insertChannelPosts({
      posts: [
        {
          id: 'valid-sibling-head',
          type: 'chat',
          channelId: validSiblingId,
          authorId: '~zod',
          sentAt: 2000,
          receivedAt: 2000,
          sequenceNum: 2,
          content: JSON.stringify([{ inline: ['still valid'] }]),
          syncedAt: Date.now(),
        } as unknown as Post,
      ],
    });
    await queries.updateChannel({
      id: validSiblingId,
      lastPostId: 'valid-sibling-head',
      lastPostAt: 2000,
    });
    // Nulled sibling still carries a stale newer `lastPostAt` but its
    // `lastPostId` is already null. This is the exact shape prior delete
    // paths can leave behind.
    await queries.updateChannel({
      id: nulledSiblingId,
      lastPostId: null,
      lastPostAt: 9999,
    });

    // Delete the head on `channelId`, then recompute.
    await queries.deletePost('channel-head');
    await queries.recomputeChannelLastPost({ channelId });

    const group = await queries.getGroup({ id: groupId });
    // Must pick the valid sibling's preview, NOT the stale
    // `{ lastPostId: null, lastPostAt: 9999 }` from the nulled sibling.
    expect(group!.lastPostId).toBe('valid-sibling-head');
    expect(group!.lastPostAt).toBe(2000);
  });
});

// TLON-6252: channels deliver a delete as a tombstone on the add-post path,
// so the head must fall back to the previous post rather than stay on the
// emptied row.
test('a tombstone for the channel head repoints channel and group to the previous post', async () => {
  const groupId = '~zod/tombstone-head';
  const channelId = 'chat/~zod/tombstone-head';
  await queries.insertGroups({
    groups: [
      {
        id: groupId,
        currentUserIsMember: true,
        currentUserIsHost: false,
        hostUserId: '~zod',
      } as unknown as Parameters<
        typeof queries.insertGroups
      >[0]['groups'][number],
    ],
  });
  await queries.insertChannels([{ id: channelId, type: 'chat', groupId }]);
  const post = (id: string, at: number) =>
    ({
      id,
      type: 'chat',
      channelId,
      authorId: '~zod',
      sentAt: at,
      receivedAt: at,
      sequenceNum: at,
      content: JSON.stringify([{ inline: [id] }]),
      syncedAt: at,
    }) as unknown as Post;
  await queries.insertChannelPosts({ posts: [post('previous', 1000)] });
  await queries.insertChannelPosts({ posts: [post('head', 2000)] });

  // The shape `toPostData` builds from a tombstone: no content.
  await queries.insertChannelPosts({
    posts: [
      {
        id: 'head',
        type: 'chat',
        channelId,
        authorId: '~zod',
        sentAt: 2000,
        receivedAt: 2000,
        sequenceNum: 2000,
        isDeleted: true,
        deletedAt: 3000,
      } as Post,
    ],
  });

  const channel = await queries.getChannel({ id: channelId });
  expect(channel!.lastPostId).toBe('previous');
  expect(channel!.lastPostAt).toBe(1000);
  expect(channel!.lastPostSequenceNum).toBe(2000);
  const group = await queries.getGroup({ id: groupId });
  expect(group!.lastPostId).toBe('previous');
  expect(group!.lastPostAt).toBe(1000);
});

describe('last post repair after channel metadata insert', () => {
  type TestGroup = Parameters<typeof queries.insertGroups>[0]['groups'][number];

  function testClient() {
    const client = getClient();
    if (!client) throw new Error('test db not initialized');
    return client;
  }

  function testGroup(groupId: string, channelId?: string): TestGroup {
    return {
      id: groupId,
      currentUserIsMember: true,
      currentUserIsHost: false,
      hostUserId: '~zod',
      channels: channelId ? [{ id: channelId, type: 'chat', groupId }] : [],
    } as unknown as TestGroup;
  }

  function testPost({
    id,
    channelId,
    groupId,
    at,
    sequenceNum,
  }: {
    id: string;
    channelId: string;
    groupId?: string;
    at: number;
    sequenceNum: number;
  }): Post {
    return {
      id,
      type: 'chat',
      channelId,
      groupId,
      authorId: '~zod',
      sentAt: at,
      receivedAt: at,
      sequenceNum,
      content: JSON.stringify([{ inline: ['preview'] }]),
      syncedAt: at,
    } as unknown as Post;
  }

  async function expectPreview({
    groupId,
    channelId,
    postId,
    at,
  }: {
    groupId: string;
    channelId: string;
    postId: string;
    at: number;
  }) {
    const post = await testClient().query.posts.findFirst({
      where: $.eq(schema.posts.id, postId),
    });
    expect(post!.groupId).toBe(groupId);

    const channel = await queries.getChannel({ id: channelId });
    expect(channel!.lastPostId).toBe(postId);
    expect(channel!.lastPostAt).toBe(at);

    const group = await queries.getGroup({ id: groupId });
    expect(group!.lastPostId).toBe(postId);
    expect(group!.lastPostAt).toBe(at);
  }

  async function insertCachedHead(post: Post) {
    await queries.insertChannelPosts({ posts: [post] });
    const inserted = await testClient().query.posts.findFirst({
      where: $.eq(schema.posts.id, post.id),
    });
    expect(inserted!.groupId).toBeNull();
  }

  test('channel insertion repairs posts that were already cached locally', async () => {
    const groupId = '~zod/channel-insert-preview-repair';
    const channelId = 'chat/~zod/channel-insert-preview-repair/general';
    const post = testPost({
      id: 'channel-insert-preview-repair-head',
      channelId,
      at: 3000,
      sequenceNum: 8,
    });

    await insertCachedHead(post);
    await queries.insertGroups({ groups: [testGroup(groupId)] });
    await queries.insertChannels([{ id: channelId, type: 'chat', groupId }]);
    await expectPreview({
      groupId,
      channelId,
      postId: post.id,
      at: post.receivedAt,
    });
  });

  test('group insertion repairs embedded channel posts that were already cached locally', async () => {
    const groupId = '~zod/group-insert-preview-repair';
    const channelId = 'chat/~zod/group-insert-preview-repair/general';
    const post = testPost({
      id: 'group-insert-preview-repair-head',
      channelId,
      at: 4000,
      sequenceNum: 9,
    });

    await insertCachedHead(post);
    await queries.insertGroups({ groups: [testGroup(groupId, channelId)] });
    await expectPreview({
      groupId,
      channelId,
      postId: post.id,
      at: post.receivedAt,
    });
  });

  test('a delayed page cannot rewind or invalidate a newer channel head', async () => {
    const channelId = 'chat/~zod/delayed/general';
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const update = (sequenceNum: number) =>
      batchEffects('channel head', async (ctx) => {
        await queries.setLatestChannelSequenceNum(
          { channelId, sequenceNum },
          ctx
        );
        return ctx.pendingEffects.has('channels');
      });
    expect(await update(101)).toBe(true);
    expect(await update(100)).toBe(false);
    expect(await update(101)).toBe(false);
    expect(
      (await queries.getChannel({ id: channelId }))?.lastPostSequenceNum
    ).toBe(101);
    expect(await update(102)).toBe(true);
  });

  test('metadata repair preserves newer server sequence watermarks', async () => {
    const groupId = '~zod/sequence-watermark-repair';
    const channelId = 'chat/~zod/sequence-watermark-repair/general';
    const post = testPost({
      id: 'sequence-watermark-repair-local-head',
      channelId,
      at: 5000,
      sequenceNum: 50,
    });

    await insertCachedHead(post);
    await queries.insertGroups({ groups: [testGroup(groupId)] });
    await queries.insertChannels([{ id: channelId, type: 'chat', groupId }]);
    await queries.setLatestChannelSequenceNum({
      channelId,
      sequenceNum: 100,
    });

    await queries.insertGroups({ groups: [testGroup(groupId, channelId)] });

    const channel = await queries.getChannel({ id: channelId });
    expect(channel!.lastPostSequenceNum).toBe(100);
  });

  test('older pages refresh messages without refreshing unchanged previews', async () => {
    const groupId = '~zod/history';
    const channelId = 'chat/~zod/history/general';
    const head = { channelId, sequenceNum: 100 };
    const preview = testPost({
      id: 'preview',
      channelId,
      at: 2000,
      sequenceNum: 90,
    });
    const previous = testPost({
      id: 'previous',
      channelId,
      at: 1000,
      sequenceNum: 89,
    });
    await queries.insertGroups({ groups: [testGroup(groupId, channelId)] });
    const page = (posts: Post[], sequenceNum = head.sequenceNum) =>
      batchEffects('page', async (ctx) => {
        await queries.insertChannelPosts(
          { posts, head: { channelId, sequenceNum } },
          ctx
        );
        return ctx.pendingEffects;
      });

    expect(await page([preview])).toContain('channels');
    expect(await page([previous])).toEqual(new Set(['postHistory']));
    await expectPreview({ groupId, channelId, postId: preview.id, at: 2000 });
    expect(await page([previous], 101)).toContain('channels');
    expect(await queries.getLatestChannelSequenceNum({ channelId })).toBe(101);

    // A visible preview can be older than the server head after deletions.
    const edited = {
      ...preview,
      content: JSON.stringify([{ inline: ['edited'] }]),
    };
    expect(await page([edited], 101)).toContain('channels');
    expect(
      (await queries.getChannelWithRelations({ id: channelId }))?.lastPost
        ?.content
    ).toBe(edited.content);
    expect(await page([{ ...edited, isDeleted: true }], 101)).toContain(
      'channels'
    );
    await expectPreview({ groupId, channelId, postId: previous.id, at: 1000 });
    expect(await queries.getLatestChannelSequenceNum({ channelId })).toBe(101);
  });

  test('paging history skips a mounted sidebar but still publishes posts and edits', async () => {
    const channelId = '~bus';
    const head = { channelId, sequenceNum: 10 };
    const preview = testPost({
      id: 'preview',
      channelId,
      at: 2000,
      sequenceNum: 10,
    });
    const older = testPost({
      id: 'older',
      channelId,
      at: 1000,
      sequenceNum: 9,
    });
    await queries.insertChannels([{ id: channelId, type: 'dm' }]);
    await queries.insertChannelPosts({ posts: [preview], head });
    flush();

    const queryKey = ['currentChats', keyFromQueryDeps(queries.getChats)];
    const posts = ['messages', new Set(['posts'])];
    queryClient.setQueryData(posts, []);
    const read = vi.fn(() => queries.getChats({ queryKey }));
    const observer = new QueryObserver(queryClient, {
      queryKey,
      queryFn: read,
    });
    const unsubscribe = observer.subscribe(() => {});
    try {
      await observer.refetch({ cancelRefetch: false });
      expect(read).toHaveBeenCalledOnce();
      await queries.insertChannelPosts({ posts: [older], head });
      flush();
      expect(queryClient.getQueryState(posts)?.isInvalidated).toBe(true);
      expect(read).toHaveBeenCalledOnce();

      // A posts-only edit in the same batch must still reach the preview.
      await queries.insertChannelPosts({ posts: [older], head });
      await queries.updatePost({ id: preview.id, hidden: true });
      flush();
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data?.unpinned[0]).toMatchObject({
          channel: { lastPost: { id: preview.id, hidden: true } },
        });
      });
      expect(read).toHaveBeenCalledTimes(2);
    } finally {
      unsubscribe();
      queryClient.clear();
    }
  });

  test('a historical send timestamp cannot clear another chat’s pending preview', async () => {
    const channelId = '~bus';
    await queries.insertChannels([
      { id: channelId, type: 'dm' },
      { id: '~ten', type: 'dm' },
    ]);
    const head = { channelId, sequenceNum: 10 };
    const newest = testPost({
      id: 'head',
      channelId,
      at: 2000,
      sequenceNum: 10,
    });
    const pending = testPost({
      id: 'pending',
      channelId: '~ten',
      at: 1000,
      sequenceNum: 0,
    });
    await queries.insertChannelPosts({ posts: [newest], head });
    await queries.insertChannelPosts({
      posts: [{ ...pending, deliveryStatus: 'pending' }],
    });
    const older = testPost({ id: 'past', channelId, at: 1000, sequenceNum: 9 });
    await queries.insertChannelPosts({ posts: [older], head });
    expect(
      (await queries.getChannelWithRelations({ id: '~ten' }))?.lastPost?.id
    ).toBe(pending.id);

    const confirmed = { ...pending, id: 'confirmed', sequenceNum: 1 };
    await queries.insertChannelPosts({ posts: [confirmed] });
    expect(
      (await queries.getChannelWithRelations({ id: '~ten' }))?.lastPost?.id
    ).toBe(confirmed.id);
    expect(await queries.getPendingPosts('~ten')).toHaveLength(0);
  });

  test('DM posts skip group details while group posts and member edits refresh them', async () => {
    const groupId = '~zod/roster';
    const channelId = 'chat/~zod/roster/general';
    await queries.insertGroups({ groups: [testGroup(groupId, channelId)] });
    await queries.insertChannels([{ id: '~bus', type: 'dm' }]);
    flush();
    const group = [['group', groupId], keyFromQueryDeps(queries.getGroup)];
    const channels = ['channels', new Set(['channels'])];
    const unreads = ['unreads', new Set(['channelUnreads'])];
    queryClient.setQueryData(group, null);
    queryClient.setQueryData(channels, null);
    queryClient.setQueryData(unreads, null);
    try {
      const dm = testPost({
        id: 'dm',
        channelId: '~bus',
        at: 1000,
        sequenceNum: 1,
      });
      await queries.insertChannelPosts({ posts: [dm] });
      const dmUnread = makeChannelUnread({ channelId: '~bus', type: 'dm' });
      await queries.insertChannelUnreads([dmUnread]);
      await queries.insertThreadUnreads([
        makeThreadUnread({ channelId: '~bus' }),
      ]);
      flush();
      expect(queryClient.getQueryState(channels)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(unreads)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(group)?.isInvalidated).toBe(false);
      await queries.insertChannelUnreads([
        dmUnread,
        makeChannelUnread({ channelId }),
      ]);
      flush();
      expect(queryClient.getQueryState(group)?.isInvalidated).toBe(true);
      queryClient.setQueryData(group, null);
      const post = testPost({
        id: 'group',
        channelId,
        at: 2000,
        sequenceNum: 1,
      });
      await queries.insertChannelPosts({ posts: [post] });
      flush();
      expect(queryClient.getQueryState(group)?.isInvalidated).toBe(true);
      queryClient.setQueryData(group, null);
      await queries.insertContacts([{ id: '~bus', peerNickname: 'Bus' }]);
      flush();
      expect(queryClient.getQueryState(group)?.isInvalidated).toBe(true);
    } finally {
      queryClient.clear();
    }
  });
});

// TLON-5606: the delivery-polling query must keep in-flight rows visible
// even when the user has locally cleared them, so the backoff can still
// reconcile against the server. `failed` and `needs_verification` are
// handled separately and should not drive the delivery loop.
describe('getDeliveryPendingPosts', () => {
  const channelId = 'delivery-test-channel';
  // Monotonic counter ensures every seeded row gets a unique sentAt so it
  // can't collide with a sibling on the (channelId, authorId, sentAt,
  // sequenceNum) cache_id unique index. Date.now() alone collides when
  // successive inserts complete inside the same millisecond.
  let seedCounter = 0;

  async function seedPost(overrides: Partial<Post>) {
    const t = Date.now() + seedCounter++;
    const base: Post = {
      id: `d-${overrides.id ?? Math.random()}`,
      type: 'chat',
      channelId,
      authorId: '~zod',
      sentAt: t,
      receivedAt: t,
      sequenceNum: 0,
      content: JSON.stringify([{ inline: ['seed'] }]),
      syncedAt: t,
      ...overrides,
    } as Post;
    await queries.insertChannelPosts({ posts: [base] });
    return base;
  }

  test('includes enqueued and pending rows regardless of isDeleted', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const enqueuedLive = await seedPost({
      id: 'enq-live',
      deliveryStatus: 'enqueued',
      isDeleted: false,
    });
    const enqueuedCleared = await seedPost({
      id: 'enq-cleared',
      deliveryStatus: 'enqueued',
      isDeleted: true,
    });
    const pendingLive = await seedPost({
      id: 'pend-live',
      deliveryStatus: 'pending',
      isDeleted: false,
    });
    const pendingCleared = await seedPost({
      id: 'pend-cleared',
      deliveryStatus: 'pending',
      isDeleted: true,
    });

    const ids = (await queries.getDeliveryPendingPosts(channelId)).map(
      (p) => p.id
    );
    expect(ids).toEqual(
      expect.arrayContaining([
        enqueuedLive.id,
        enqueuedCleared.id,
        pendingLive.id,
        pendingCleared.id,
      ])
    );
  });

  test('excludes failed and needs_verification rows', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const failedRow = await seedPost({
      id: 'failed-row',
      deliveryStatus: 'failed',
      isDeleted: false,
    });
    const verifyRow = await seedPost({
      id: 'verify-row',
      deliveryStatus: 'needs_verification',
      isDeleted: false,
    });

    const ids = (await queries.getDeliveryPendingPosts(channelId)).map(
      (p) => p.id
    );
    expect(ids).not.toContain(failedRow.id);
    expect(ids).not.toContain(verifyRow.id);
  });

  test('excludes replies and confirmed rows', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const reply = await seedPost({
      id: 'reply',
      type: 'reply',
      parentId: 'parent',
      deliveryStatus: 'pending',
      isDeleted: false,
    });
    const confirmed = await seedPost({
      id: 'confirmed',
      sequenceNum: 5,
      deliveryStatus: null,
      isDeleted: false,
    });

    const ids = (await queries.getDeliveryPendingPosts(channelId)).map(
      (p) => p.id
    );
    expect(ids).not.toContain(reply.id);
    expect(ids).not.toContain(confirmed.id);
  });

  test('includes markPostSent catch-up rows (sent + sequenceNum === 0) so the backoff keeps polling', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const catchUp = await seedPost({
      id: 'sent-catchup',
      deliveryStatus: 'sent',
      sequenceNum: 0,
      isDeleted: false,
    });
    const ids = (await queries.getDeliveryPendingPosts(channelId)).map(
      (p) => p.id
    );
    expect(ids).toContain(catchUp.id);
  });

  test('excludes sequenced sent rows (the sequenced addPost has already reconciled the row)', async () => {
    await queries.insertChannels([{ id: channelId, type: 'chat' }]);
    const reconciled = await seedPost({
      id: 'sent-reconciled',
      deliveryStatus: 'sent',
      sequenceNum: 42,
      isDeleted: false,
    });
    const ids = (await queries.getDeliveryPendingPosts(channelId)).map(
      (p) => p.id
    );
    expect(ids).not.toContain(reconciled.id);
  });
});

test('pin toggles distinguish an unpinned chat from a missing one', async () => {
  const group = { type: 'group', id: '~zod/team' } as const;
  const channel = { type: 'channel', id: 'chat/~zod/team' } as const;
  expect(await queries.getChatForPin(group)).toBeUndefined();
  await queries.insertGroups({
    groups: [
      {
        id: group.id,
        currentUserIsMember: true,
        currentUserIsHost: true,
        hostUserId: '~zod',
      },
    ],
  });
  await queries.insertChannels([
    { id: channel.id, type: 'chat', groupId: group.id },
  ]);
  for (const chat of [group, channel]) {
    expect(await queries.getChatForPin(chat)).toEqual({
      id: chat.id,
      pin: null,
    });
    await queries.insertPinnedItem({ itemId: chat.id, type: chat.type });
    expect((await queries.getChatForPin(chat))?.pin?.itemId).toBe(chat.id);
  }
});

describe('pins reordering (TLON-5948)', () => {
  async function seedPins(ids: string[]) {
    await queries.insertPinnedItems(
      ids.map((itemId, index) => ({ type: 'group' as const, index, itemId }))
    );
  }

  test('setPinnedItemsOrder rewrites each pin index to its list position', async () => {
    await seedPins(['A', 'B', 'C']);

    await queries.setPinnedItemsOrder(['C', 'A', 'B']);

    const pins = await queries.getPinnedItems();
    const indexById = Object.fromEntries(pins.map((p) => [p.itemId, p.index]));
    // The new index is the position in the supplied list, not the old order.
    expect(indexById).toEqual({ C: 0, A: 1, B: 2 });
  });

  test('clearPinnedItems removes all pinned rows', async () => {
    await seedPins(['A', 'B', 'C']);

    await queries.clearPinnedItems();

    expect(await queries.getPinnedItems()).toHaveLength(0);
  });

  test('clearPinnedItems invalidates pins, groups, and channels', async () => {
    // Some read paths expose pin state via group/channel deps (e.g. getGroup
    // reads `pin`), so clearing pins must invalidate those too — matching the
    // single-pin mutators insertPinnedItem/deletePinnedItem.
    expect(queries.clearPinnedItems.meta.tableEffects).toEqual(
      expect.arrayContaining(['pins', 'groups', 'channels'])
    );
  });

  test('setPinnedItemsOrder only touches ids present in the list', async () => {
    await seedPins(['A', 'B', 'C']);

    // 'Z' isn't pinned (no row to update); A/B/C keep their positions.
    await queries.setPinnedItemsOrder(['A', 'Z', 'B', 'C']);

    const pins = await queries.getPinnedItems();
    const indexById = Object.fromEntries(pins.map((p) => [p.itemId, p.index]));
    expect(indexById).toEqual({ A: 0, B: 2, C: 3 });
    // The phantom id didn't create a row.
    expect(pins.map((p) => p.itemId).sort()).toEqual(['A', 'B', 'C']);
  });

  describe('getChats invalidation', () => {
    afterEach(() => {
      queryClient.clear();
    });

    test('getChats declares a dependency on pins', () => {
      // The reorder UI re-reads via getChats, so a pins write must invalidate it.
      expect(queries.getChats.meta.tableDependencies).toContain('pins');
    });

    test('getChats refreshes when notebook activity details change', () => {
      expect(queries.getChats.meta.tableDependencies).toEqual(
        expect.arrayContaining([
          'activityEvents',
          'notesNotebooks',
          'notesNotes',
        ])
      );
    });

    test('a pins write invalidates an in-flight getChats query', async () => {
      await seedPins(['A', 'B', 'C']);

      // Model getChats' react-query key: queryKey[1] is the Set of table deps the
      // invalidation predicate scans (see query.ts withCtxOrDefault).
      const queryKey = [
        'getChats',
        new Set(queries.getChats.meta.tableDependencies as string[]),
      ];
      let calls = 0;
      let resolveFetch!: () => void;
      const fetchGate = new Promise<void>((resolve) => {
        resolveFetch = resolve;
      });
      queryClient.setQueryData(queryKey, 'cached');

      const observer = new QueryObserver(queryClient, {
        queryKey,
        queryFn: async () => {
          calls++;
          await fetchGate;
          return `fresh-${calls}`;
        },
      });
      const unsubscribe = observer.subscribe(() => {});
      const refetch = observer.refetch({ cancelRefetch: false });
      await Promise.resolve();

      const query = queryClient.getQueryCache().find({ queryKey });
      expect(query?.state.fetchStatus).toBe('fetching');

      // A real pins write (effects ['pins']) should flag the in-flight query.
      await queries.setPinnedItemsOrder(['C', 'B', 'A']);
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(query?.state.isInvalidated).toBe(true);
      expect(query?.isStale()).toBe(true);
      // Refetched at least once more after the invalidation (exact count is
      // incidental — the pins write flushes through a transaction).
      expect(calls).toBeGreaterThanOrEqual(2);

      resolveFetch();
      await refetch;
      unsubscribe();
    });
  });
});

describe('thread unreads by channel', () => {
  const channelId = 'chat/~zod/thread-unread-contract';

  function threadUnread(
    threadId: string,
    overrides: Partial<ThreadUnreadState> = {}
  ): ThreadUnreadState {
    return {
      channelId,
      threadId,
      count: 1,
      notify: false,
      updatedAt: 1,
      firstUnreadPostId: null,
      firstUnreadPostReceivedAt: null,
      ...overrides,
    } as ThreadUnreadState;
  }

  test.each([undefined, channelId])(
    'returns null for an absent thread unread (channel: %s)',
    async (scope) => {
      const result = await queryClient.fetchQuery({
        queryKey: ['missing-thread-unread', scope],
        queryFn: () =>
          queries.getThreadUnreadState({
            parentId: 'missing-parent',
            channelId: scope,
          }),
        retry: false,
      });
      expect(result).toBeNull();
    }
  );

  test('observes unread activity inserted after a thread is opened', async () => {
    const parentId = 'newly-active-thread';
    const observer = new QueryObserver(queryClient, {
      queryKey: [
        'liveUnreadCount',
        keyFromQueryDeps(queries.getThreadUnreadState),
        'thread',
        parentId,
      ],
      queryFn: () => queries.getThreadUnreadState({ parentId }),
    });
    const unsubscribe = observer.subscribe(() => {});
    try {
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().status).toBe('success');
        expect(observer.getCurrentResult().data).toBeNull();
      });

      await queries.insertThreadUnreads([threadUnread(parentId, { count: 2 })]);

      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data?.count).toBe(2);
      });
    } finally {
      unsubscribe();
    }
  });

  // The channel-scoped thread-unread overlay keys its map on threadId and
  // matches it against post ids, so these rows have to come back keyed that
  // way. If this contract moves, the reply-summary dot silently stops
  // resolving.
  test('returns rows keyed by the parent post id', async () => {
    await queries.insertThreadUnreads([threadUnread('parent-post-1')]);

    const result = await queries.getThreadUnreadsByChannel({ channelId });

    expect(result.map((u) => u.threadId)).toEqual(['parent-post-1']);
    expect(result[0].count).toBe(1);
  });

  test('excludeRead drops threads with no unread activity', async () => {
    await queries.insertThreadUnreads([
      threadUnread('unread-thread', { count: 2 }),
      threadUnread('read-thread', { count: 0, notify: false }),
      threadUnread('notifying-thread', { count: 0, notify: true }),
    ]);

    const active = await queries.getThreadUnreadsByChannel({
      channelId,
      excludeRead: true,
    });

    // A read thread drops out entirely — which is why the overlay treats a
    // missing entry as "no dot" rather than falling back to the post's own
    // stale copy. A notifying row is kept but carries count 0, so it still
    // renders no dot.
    expect(active.map((u) => u.threadId).sort()).toEqual([
      'notifying-thread',
      'unread-thread',
    ]);
  });

  test('scopes results to the requested channel', async () => {
    await queries.insertThreadUnreads([
      threadUnread('mine'),
      threadUnread('theirs', { channelId: 'chat/~zod/other' }),
    ]);

    const result = await queries.getThreadUnreadsByChannel({ channelId });

    expect(result.map((u) => u.threadId)).toEqual(['mine']);
  });
});

describe('insertSettings', () => {
  test('ignores a payload with no defined values', async () => {
    // Optimistic rollbacks pass the previous value back in, and that value is
    // undefined whenever the setting had never been written. Drizzle drops
    // undefined entries and then throws `No values to set` on the empty
    // remainder, so the write has to be skipped before it reaches drizzle.
    await expect(
      queries.insertSettings({ messagesFilter: undefined })
    ).resolves.toBeUndefined();

    expect(await queries.getSettings()).toBeUndefined();
  });

  test('leaves stored settings alone when every value is undefined', async () => {
    await queries.insertSettings({ messagesFilter: 'all' });

    await expect(
      queries.insertSettings({ messagesFilter: undefined })
    ).resolves.toBeUndefined();

    expect((await queries.getSettings())?.messagesFilter).toBe('all');
  });
});

test('volume sync refreshes chats on changes, including a removed override', async () => {
  const base = { itemId: 'base', itemType: 'base', level: 'medium' } as const;
  const dm = { itemId: '~bus', itemType: 'channel', level: 'hush' } as const;
  const sync = (volumes: VolumeSettings[]) =>
    batchEffects('volumes', async (ctx) => {
      await queries.setVolumes({ volumes, deleteOthers: true }, ctx);
      return ctx.pendingEffects.has('volumeSettings');
    });

  expect(await sync([base, dm])).toBe(true);
  expect(await sync([base, dm])).toBe(false);
  expect(await sync([{ ...base, level: 'soft' }, dm])).toBe(true);
  expect(await sync([{ ...base, level: 'soft' }])).toBe(true);
  expect(await queries.getVolumeSetting(dm.itemId)).toBeUndefined();
});

test('verification sync refreshes joined profiles without rereading chat previews', async () => {
  const id = '~solfer-magfed';
  const phone = {
    id: 'phone',
    contactId: id,
    provider: 'test',
    type: 'phone',
    value: 'phone-hash',
    discoverability: 'public',
    status: 'verified',
  } as const;
  await getClient()!.insert(schema.contacts).values({ id, isContact: true });
  const sync = (attestations: Attestation[]) =>
    batchEffects('verification', async (ctx) => {
      await queries.insertCurrentUserAttestations({ attestations }, ctx);
      return ctx.pendingEffects;
    });
  const added = await sync([phone]);
  expect((await queries.getContact({ id }))?.attestations).toHaveLength(1);
  expect((await sync([phone])).size).toBe(0);
  const edited = await sync([{ ...phone, statusMessage: 'updated' }]);
  expect(
    (await queries.getUserContacts())[0].attestations[0].attestation
      ?.statusMessage
  ).toBe('updated');
  const removed = await sync([]);
  expect((await queries.getContact({ id }))?.attestations).toHaveLength(0);
  for (const effects of [added, edited, removed]) {
    for (const query of [
      queries.getContact,
      queries.getUserContacts,
      queries.getContacts,
    ]) {
      expect(
        [...keyFromQueryDeps(query)].some((table) => effects.has(table))
      ).toBe(true);
    }
    expect(
      [...keyFromQueryDeps(queries.getChats)].some((table) =>
        effects.has(table)
      )
    ).toBe(false);
  }
  expect((await sync([])).size).toBe(0);
});

const activityMembershipGroupId = '~zod/activity-membership';

async function insertActivityMembershipFixtures(
  channels: Parameters<typeof queries.insertChannels>[0]
) {
  await queries.insertGroups({
    groups: [
      {
        id: activityMembershipGroupId,
        currentUserIsMember: true,
        currentUserIsHost: false,
        hostUserId: '~zod',
      } as Parameters<typeof queries.insertGroups>[0]['groups'][number],
    ],
  });
  await queries.insertChannels(channels);
  const client = getClient();
  if (!client) throw new Error('test db not initialized');
  // See insertNoteActivityEvent: the legacy contact-group FK rejects activity
  // event inserts while FK enforcement is on.
  client.run($.sql`PRAGMA foreign_keys = OFF`);
}

function makeActivityPostEvents(channelIds: string[]) {
  return channelIds.map(
    (channelId, i) =>
      ({
        id: `event-${i}`,
        bucketId: 'all',
        sourceId: `channel/${channelId}`,
        type: 'post',
        timestamp: 100 + i,
        channelId,
        groupId: channelId.includes('/') ? activityMembershipGroupId : null,
      }) as ActivityEvent
  );
}

test('unseen activity excludes posts in groups with their own tab badge', async () => {
  const channelId = 'chat/~zod/pinned/general';
  const ids = [channelId, '~bus'];
  await insertActivityMembershipFixtures([
    { id: channelId, type: 'chat', groupId: activityMembershipGroupId },
    { id: '~bus', type: 'dm' },
  ]);
  await queries.insertActivityEvents(
    makeActivityPostEvents(ids).map((event) => ({
      ...event,
      shouldNotify: true,
    }))
  );
  await queries.insertChannelUnreads(
    ids.map((id) => makeChannelUnread({ channelId: id, count: 1 }))
  );
  const rows = await queries.getUnreadUnseenActivityEvents({ seenMarker: 0 });
  expect(countUnseenActivity(rows)).toBe(2);
  expect(
    countUnseenActivity(rows, { excludeIds: [activityMembershipGroupId] })
  ).toBe(1);
});

test('activity batches only refresh channel membership on the first join', async () => {
  await insertActivityMembershipFixtures([{ id: '~bus', type: 'dm' }]);
  await batchEffects('empty batch', async (ctx) => {
    await queries.setVolumes({ volumes: [] }, ctx);
    await queries.insertActivityEvents([], ctx);
    expect(ctx.pendingEffects.size).toBe(0);
  });
  const events = makeActivityPostEvents(['~bus', '~bus']);
  const apply = () =>
    batchEffects('activity', async (ctx) => {
      await queries.insertActivityEvents(events, ctx);
      return ctx.pendingEffects;
    });
  expect((await apply()).has('channels')).toBe(true);
  expect(await apply()).toEqual(new Set(['activityEvents']));
});

test('an empty activity reset only refreshes readers when it clears the feed', async () => {
  await insertActivityMembershipFixtures([]);
  const clear = () =>
    batchEffects('reset', async (ctx) => {
      await queries.replaceActivityEvents([], ctx);
      return ctx.pendingEffects.has('activityEvents');
    });
  expect(await clear()).toBe(false);
  await queries.replaceActivityEvents(makeActivityPostEvents(['~bus']));
  expect(await queries.checkActivityEmpty()).toBe(false);
  expect(await clear()).toBe(true);
  expect(await queries.checkActivityEmpty()).toBe(true);
  expect(await clear()).toBe(false);
});

test('a failed activity reset keeps the previous feed', async () => {
  await insertActivityMembershipFixtures([]);
  const [prior] = makeActivityPostEvents(['~bus']);
  await queries.replaceActivityEvents([{ ...prior, shouldNotify: true }]);
  getClient()!
    .run($.sql`CREATE TRIGGER fail_reset BEFORE INSERT ON activity_events
    BEGIN SELECT RAISE(ABORT, 'feed write failed'); END`);
  await expect(
    queries.replaceActivityEvents(makeActivityPostEvents(['~bud']))
  ).rejects.toThrow('feed write failed');
  expect(await queries.getLatestActivityEvent()).toMatchObject({
    channelId: '~bus',
  });
});

test('recent activity brings an old source back onto the first page', async () => {
  const ids = Array.from(
    { length: ACTIVITY_SOURCE_PAGESIZE + 1 },
    (_, i) => `~dm${i}`
  );
  await insertActivityMembershipFixtures(ids.map((id) => ({ id, type: 'dm' })));
  const events = makeActivityPostEvents([...ids, ids[0]]);
  await queries.insertActivityEvents(
    events.map((event) => ({ ...event, shouldNotify: true }))
  );
  const page = await queries.getAllOrRepliesPage({
    bucket: 'all',
    existingSourceIds: [],
  });
  expect(page).toHaveLength(ACTIVITY_SOURCE_PAGESIZE);
  expect(page[0].newest.id).toBe(events.at(-1)!.id);
  const next = await queries.getAllOrRepliesPage({
    bucket: 'all',
    startCursor: page.at(-1)!.newest.timestamp,
    existingSourceIds: page.map((source) => source.sourceId),
  });
  expect(next.map((source) => source.newest.id)).toEqual([events[1].id]);
});

test('activity pages keep six newest events per source within the chosen bucket', async () => {
  await insertActivityMembershipFixtures([{ id: '~bus', type: 'dm' }]);
  const events = makeActivityPostEvents(Array(8).fill('~bus')).map((event) => ({
    ...event,
    shouldNotify: true,
  }));
  await queries.insertActivityEvents([
    ...events,
    { ...events[7], bucketId: 'replies', type: 'reply', timestamp: 500 },
  ]);
  const page = await queries.getAllOrRepliesPage({
    bucket: 'all',
    existingSourceIds: [],
  });
  expect(page).toHaveLength(1);
  expect(page[0].all.map((event) => event.timestamp)).toEqual([
    107, 106, 105, 104, 103, 102,
  ]);
  expect(
    await queries.getAllOrRepliesPage({
      bucket: 'all',
      existingSourceIds: [page[0].sourceId],
    })
  ).toEqual([]);
});

test('insertActivityEvents marks DMs joined, but not group channels', async () => {
  const groupId = activityMembershipGroupId;
  const groupChannels = [
    { id: 'chat/~zod/activity-chat', type: 'chat' },
    { id: 'heap/~zod/activity-heap', type: 'gallery' },
    { id: 'diary/~zod/activity-diary', type: 'notebook' },
    { id: 'notes/~zod/activity-notebook', type: 'notes' },
  ] as const;
  const groupChannelIds = groupChannels.map((c) => c.id);
  const dmId = '~bus';
  const groupDmId = '0v4.00000.activity-club';
  await insertActivityMembershipFixtures([
    ...groupChannels.map((c) => ({
      ...c,
      groupId,
      currentUserIsMember: false,
    })),
    { id: dmId, type: 'dm', currentUserIsMember: false },
    { id: groupDmId, type: 'groupDm', currentUserIsMember: false },
  ]);

  await queries.insertActivityEvents(
    makeActivityPostEvents([...groupChannelIds, dmId, groupDmId])
  );

  for (const id of groupChannelIds) {
    await expect(queries.getChannel({ id })).resolves.toMatchObject({
      currentUserIsMember: false,
    });
  }
  for (const id of [dmId, groupDmId]) {
    await expect(queries.getChannel({ id })).resolves.toMatchObject({
      currentUserIsMember: true,
    });
  }
});

test('a left group channel stays unjoined when its activity is reset', async () => {
  // syncInitData reconciles membership from %groups' active-channels, then
  // resetActivity rewrites the feed. Leaving drops the channel's own
  // %activity source, but a group-sourced event naming it (an admin's flag
  // report) stays in the feed, so the reset brings it back.
  const groupId = activityMembershipGroupId;
  const leftChatId = 'chat/~zod/activity-left';
  const joinedChatId = 'chat/~zod/activity-joined';
  await insertActivityMembershipFixtures([
    { id: leftChatId, type: 'chat', groupId, currentUserIsMember: true },
    { id: joinedChatId, type: 'chat', groupId, currentUserIsMember: true },
  ]);

  await queries.reconcileJoinedGroupChannels({
    joinedChannelIds: [joinedChatId],
  });
  const [flagReport, post] = makeActivityPostEvents([leftChatId, joinedChatId]);
  await queries.replaceActivityEvents([
    { ...flagReport, type: 'flag-post', sourceId: `group/${groupId}` },
    post,
  ]);

  const unjoined = await queries.getUnjoinedGroupChannels(groupId);
  expect(unjoined.map((c) => c.id)).toEqual([leftChatId]);
  await expect(queries.getChannel({ id: joinedChatId })).resolves.toMatchObject(
    { currentUserIsMember: true }
  );
});

test('getMentionCandidates matches Unicode nickname prefixes in either case', async () => {
  await queries.upsertContact({ id: '~zod', peerNickname: 'Élodie' });
  for (const query of ['éLo', 'Élo']) {
    const candidates = await queries.getMentionCandidates({
      chatId: '~nec',
      query,
    });
    expect(candidates.map((contact) => contact.id)).toContain('~zod');
  }
});
