import { getCurrentUserId } from '@tloncorp/api';
import { eq } from 'drizzle-orm';
import { expect, test } from 'vitest';

import { combineSearchHits, type SearchFilters } from '../store/searchResults';
import { getClient, setupDatabaseTestSuite } from '../test/helpers';
import {
  getActivityAccessIds,
  getChannelReferenceAccess,
  getChats,
  getGroup,
  getThreadPosts,
  getWorkspaceActivityPosts,
  getWorkspaceActivitySummary,
  insertGroups,
  removeChatMembersFromRoles,
} from './queries';
import * as s from './schema';
import {
  getRecentSearchMessages,
  getSearchDirectory,
  getSearchFiles,
  getSearchMessages,
  getSearchNotes,
} from './search';

setupDatabaseTestSuite();
const user = '~zod';
const groupId = '~bus/work';
const channelId = 'chat/~bus/general';
const base = {
  id: channelId,
  type: 'chat',
  groupId,
  currentUserIsMember: true,
} as const;
const filters: SearchFilters = { kind: 'all', from: '', since: 0 };
async function seed() {
  const db = getClient()!;
  await db.insert(s.groups).values({
    id: groupId,
    title: 'Work',
    hostUserId: '~bus',
    currentUserIsMember: true,
    currentUserIsHost: false,
  });
  await db.insert(s.channels).values(base);
  return db;
}
test('membership and reader role changes remove even an indexed reply', async () => {
  const db = await seed();
  const hit = {
    kind: 'message',
    id: '99',
    parentId: '80',
    parentAuthor: '~bus',
    channelId,
    author: user,
    score: 8,
    snippet: 'Apricot lantern',
    time: 20,
    context: 'general',
    title: '',
  } as const;
  const search = async () =>
    combineSearchHits(
      await getSearchDirectory(user),
      filters,
      'lantern',
      [],
      [hit],
      []
    );
  expect(await search()).toHaveLength(1);
  await db.insert(s.groupRoles).values({ groupId, id: 'design' });
  await db.insert(s.channelReaders).values({ channelId, roleId: 'design' });
  expect(await search()).toHaveLength(0);
  await db
    .insert(s.chatMemberGroupRoles)
    .values({ groupId, contactId: user, roleId: 'design' });
  expect(await search()).toHaveLength(1);
  await db
    .update(s.channels)
    .set({ currentUserIsMember: false })
    .where(eq(s.channels.id, channelId));
  expect(await search()).toHaveLength(0);
  await db.update(s.channels).set({ currentUserIsMember: true });
  await db.update(s.groups).set({ currentUserIsMember: false });
  expect(await search()).toHaveLength(0);
});
test('a joined admin keeps a restricted channel until the group revokes admin authority', async () => {
  const db = await seed();
  const viewer = getCurrentUserId();
  const [group] = await db.select().from(s.groups);
  const setAdmin = async (isAdmin: boolean) =>
    insertGroups({
      groups: [
        {
          ...group,
          roles: [
            { groupId, id: 'design', isAdmin: false },
            { groupId, id: 'owners', isAdmin },
          ],
        },
      ],
    });
  const visible = async (allowed: boolean) => {
    const expected = allowed ? [channelId] : [];
    expect(await getChannelReferenceAccess(channelId)).toBe(allowed);
    expect(await getActivityAccessIds()).toEqual([groupId, ...expected]);
    const directory = await getSearchDirectory(viewer);
    expect(directory.rooms.map((room) => room.id)).toEqual(expected);
    const workspace = await getGroup({ id: groupId });
    expect(workspace?.channels.map((channel) => channel.id)).toEqual(expected);
  };

  await setAdmin(true);
  await db.insert(s.chatMemberGroupRoles).values({
    groupId,
    contactId: viewer,
    roleId: 'owners',
  });
  await db.insert(s.channelReaders).values({ channelId, roleId: 'design' });
  await visible(true);
  expect((await getSearchDirectory('~nec')).rooms).toEqual([]);
  await setAdmin(false);
  await visible(false);
  await setAdmin(true);
  await visible(true);
  await removeChatMembersFromRoles({
    groupId,
    contactIds: [viewer],
    roleIds: ['owners'],
  });
  await visible(false);
});

test('a former member only sees public references and no stale activity', async () => {
  const db = await seed();
  const contactId = getCurrentUserId();
  await db
    .insert(s.pins)
    .values({ itemId: channelId, type: 'channel', index: 0 });
  expect((await getChats({})).pinned.map((chat) => chat.id)).toEqual([
    channelId,
  ]);
  expect(await getActivityAccessIds()).toEqual([groupId, channelId]);
  await db.update(s.channels).set({ currentUserIsMember: false });
  expect(await getActivityAccessIds()).toEqual([groupId]);
  await db.update(s.channels).set({ currentUserIsMember: true });
  await db
    .update(s.groups)
    .set({ privacy: 'private', currentUserIsMember: false });
  expect(await getActivityAccessIds()).toEqual([]);
  expect((await getChats({})).pinned).toEqual([]);
  expect(await getChannelReferenceAccess(channelId)).toBe(false);
  expect(await getChannelReferenceAccess('chat/~bus/unseen')).toBeNull();

  await db.update(s.groups).set({ privacy: 'public' });
  expect(await getChannelReferenceAccess(channelId)).toBe(true);
  await db.insert(s.groupMemberBans).values({ groupId, contactId });
  expect(await getChannelReferenceAccess(channelId)).toBe(false);
  await db.delete(s.groupMemberBans);

  // A leftover admin assignment doesn't make a removed member an admin.
  const roleId = 'admin';
  await db.insert(s.groupRoles).values({ groupId, id: roleId, isAdmin: true });
  await db
    .insert(s.chatMemberGroupRoles)
    .values({ groupId, contactId, roleId });
  await db.insert(s.channelReaders).values({ channelId, roleId });
  expect(await getChannelReferenceAccess(channelId)).toBe(false);
});

test('a role downgrade hides the cached channel and its last post in both sidebars', async () => {
  const db = await seed();
  const viewer = getCurrentUserId();
  const archive = 'chat/~bus/archive';
  const post = { type: 'chat' as const, authorId: user, receivedAt: 1 };
  await db.insert(s.posts).values([
    { ...post, channelId, id: '10', sentAt: 10, textContent: 'public' },
    {
      ...post,
      channelId: archive,
      id: '20',
      sentAt: 20,
      textContent: 'private',
    },
  ]);
  await db.update(s.channels).set({ lastPostId: '10', lastPostAt: 10 });
  await db.insert(s.channels).values({
    ...base,
    id: archive,
    lastPostId: '20',
    lastPostAt: 20,
  });
  await db.update(s.groups).set({ lastPostId: '20', lastPostAt: 20 });
  const roles = ['reviewer', 'designer'];
  await db.insert(s.groupRoles).values(roles.map((id) => ({ id, groupId })));
  await db
    .insert(s.channelReaders)
    .values(roles.map((roleId) => ({ channelId: archive, roleId })));
  await db
    .insert(s.chatMemberGroupRoles)
    .values(roles.map((roleId) => ({ groupId, roleId, contactId: viewer })));
  const queryKey = ['live', groupId];
  const verify = async (allowed: boolean) => {
    const visible = allowed ? [archive, channelId] : [channelId];
    expect(await getChannelReferenceAccess(archive)).toBe(allowed);
    expect(await getChannelReferenceAccess(channelId)).toBe(true);
    expect((await getActivityAccessIds()).sort()).toEqual(
      [...visible, groupId].sort()
    );
    const directory = await getSearchDirectory(viewer);
    expect(directory.rooms.map((c) => c.id).sort()).toEqual(visible);
    const group = await getGroup({ id: groupId, queryKey });
    expect(group?.channels.map((c) => c.id).sort()).toEqual(visible);
    const { unpinned } = await getChats({ queryKey });
    expect(
      unpinned
        .filter((c) => c.type === 'channel')
        .map((c) => c.id)
        .sort()
    ).toEqual(visible);
    const workspace = unpinned.find((c) => c.type === 'group');
    expect(workspace?.group?.lastPost?.textContent).toBe(
      allowed ? 'private' : 'public'
    );
    expect(workspace?.group?.channels?.[0].id).toBe(visible[0]);

    const activity = { groupId, since: 0, currentUserId: viewer };
    const rows = await getWorkspaceActivityPosts(activity);
    expect(rows.map((row) => row.channelId).sort()).toEqual(visible);
    const summary = await getWorkspaceActivitySummary({
      ...activity,
      upTo: 20,
      previewIds: ['10', '20'],
    });
    expect(summary.previews.map((post) => post.id).sort()).toEqual(
      allowed ? ['10', '20'] : ['10']
    );
  };
  await verify(true);
  for (const roleId of roles) {
    await removeChatMembersFromRoles({
      groupId,
      contactIds: [viewer],
      roleIds: [roleId],
    });
    await verify(roleId === 'reviewer');
  }
  // An obsolete assignment alone cannot restore a deleted role.
  await db
    .insert(s.chatMemberGroupRoles)
    .values({ groupId, roleId: roles[0], contactId: viewer });
  await verify(true);
  await db.delete(s.groupRoles).where(eq(s.groupRoles.id, roles[0]));
  await verify(false);
  await db.update(s.groups).set({ currentUserIsHost: true });
  await verify(true);
});

test('a matching parent id cannot pull another channel’s replies into a thread', async () => {
  const db = await seed();
  const archive = 'chat/~bus/archive';
  await db.insert(s.channels).values({ ...base, id: archive });
  await db
    .insert(s.channelReaders)
    .values({ channelId: archive, roleId: 'design' });
  const post = { channelId, authorId: user, sentAt: 10, receivedAt: 10 };
  await db.insert(s.posts).values([
    { ...post, id: '10', type: 'chat' },
    { ...post, id: '11', parentId: '10', type: 'reply' },
    { ...post, id: '12', parentId: '10', type: 'reply', channelId: archive },
  ]);
  const thread = { parentId: '10', channelId };
  expect((await getThreadPosts(thread)).map((p) => p.id)).toEqual(['11']);
});

test('a matching post id cannot leak a private snippet through a public channel', async () => {
  const db = await seed();
  const archive = 'chat/~bus/archive';
  await db.insert(s.channels).values({ ...base, id: archive });
  await db
    .insert(s.channelReaders)
    .values({ channelId: archive, roleId: 'design' });
  await db.insert(s.posts).values({
    id: '20',
    channelId: archive,
    type: 'chat',
    authorId: user,
    sentAt: 20,
    receivedAt: 20,
    textContent: 'private',
  });
  // Two channels can name the same id while SQLite holds only one post.
  await db.update(s.channels).set({ lastPostId: '20', lastPostAt: 20 });
  await db.update(s.groups).set({ lastPostId: '20', lastPostAt: 20 });
  const group = await getGroup({ id: groupId });
  expect(group?.channels.map((channel) => channel.id)).toEqual([channelId]);
  expect(group?.channels[0].lastPost).toBeNull();
  const { unpinned } = await getChats({});
  for (const chat of unpinned) {
    const item = chat.type === 'channel' ? chat.channel : chat.group;
    expect(item.lastPost).toBeNull();
  }
});

test('keeps DMs, pending invitations and group chats out of workspace results', async () => {
  const db = await seed();
  await db.insert(s.channels).values([
    { type: 'dm', id: '~bus' },
    { type: 'dm', id: '~nec', isDmInvite: true },
    { type: 'groupDm', id: '0v1' },
    { type: 'groupDm', id: '0v2' },
  ]);
  await db.insert(s.chatMembers).values({
    membershipType: 'channel',
    chatId: '0v1',
    contactId: user,
    status: 'joined',
  });
  const directory = await getSearchDirectory(user);
  expect(directory.rooms.map((r) => r.id).sort()).toEqual([
    '0v1',
    channelId,
    '~bus',
  ]);
  const hits = directory.rooms.map((r) => ({
    kind: 'message' as const,
    id: '99',
    parentId: undefined,
    parentAuthor: undefined,
    channelId: r.id,
    author: user,
    score: 8,
    snippet: 'launch',
    time: 20,
    context: '',
    title: '',
  }));
  expect(
    combineSearchHits(
      directory,
      { ...filters, groupId },
      'launch',
      [],
      hits,
      []
    ).map((h) => h.channelId)
  ).toEqual([channelId]);
  expect(
    combineSearchHits(
      directory,
      { ...filters, kind: 'dms' },
      'launch',
      [],
      hits,
      []
    )
  ).toHaveLength(2);
});
test('searches in SQLite, excludes hidden and deleted parents and treats wildcards literally', async () => {
  const db = await seed();
  const post = {
    channelId,
    authorId: user,
    receivedAt: 1,
    textContent: 'Budget 90%_complete',
    type: 'chat' as const,
  };
  await db.insert(s.posts).values([
    { ...post, id: '1', sentAt: 1, hidden: true },
    { ...post, id: '2', sentAt: 2, parentId: '1' },
    { ...post, id: '3', sentAt: 3, isDeleted: true },
    { ...post, id: '4', sentAt: 4 },
    { ...post, id: '5', sentAt: 5, textContent: 'Budget 999' },
  ]);
  const run = (since: number) =>
    getSearchMessages({
      ids: [channelId],
      words: ['budget', '%_'],
      authors: null,
      since,
      limit: 10,
    });
  expect((await run(0)).map((r) => r.id)).toEqual(['4']);
  expect(await run(5)).toEqual([]);
});
test('search only links to confirmed sends and preserves repeated messages', async () => {
  const db = await seed();
  const post = {
    authorId: user,
    channelId,
    textContent: 'juniper',
    type: 'chat' as const,
    sentAt: 4,
    receivedAt: 4,
    sequenceNum: 0,
  };
  await db.insert(s.posts).values([
    { ...post, id: 'local', deliveryStatus: 'sent' },
    { ...post, id: 'queued', sentAt: 5, deliveryStatus: 'pending' },
    { ...post, id: 'retry', sentAt: 6, deliveryStatus: 'failed' },
    { ...post, id: 'earlier', sentAt: 1, sequenceNum: 1 },
  ]);
  const confirmed = {
    id: 'confirmed',
    channelId,
    time: post.sentAt,
    author: user,
    title: null,
    snippet: post.textContent,
    parentId: null,
    parentAuthor: null,
  };
  const recent = () =>
    getRecentSearchMessages({ ids: [channelId], preview: [confirmed] });
  const saved = () =>
    getSearchMessages({
      ids: [channelId],
      words: ['juniper'],
      since: 0,
      authors: null,
      limit: 10,
    });
  expect((await recent()).map((r) => r.id).sort()).toEqual([
    'confirmed',
    'earlier',
  ]);
  expect((await saved()).map((r) => r.id)).toEqual(['earlier']);
  await db
    .insert(s.posts)
    .values({ ...post, id: confirmed.id, sequenceNum: 2 });
  expect((await recent()).map((r) => r.id).sort()).toEqual([
    'confirmed',
    'earlier',
  ]);
  expect((await saved()).map((r) => r.id)).toEqual(['confirmed', 'earlier']);
});

test('recent search preserves colliding ids and never revives removed or edited rows from a snapshot', async () => {
  const db = await seed();
  const other = 'chat/~bus/other';
  await db.insert(s.channels).values({ ...base, id: other });
  const basePost = {
    authorId: user,
    channelId,
    textContent: 'edited',
    type: 'chat' as const,
    sentAt: 4,
    receivedAt: 4,
  };
  await db.insert(s.posts).values([
    { ...basePost, id: '1' },
    { ...basePost, id: '2', hidden: true },
    { ...basePost, id: '3', isDeleted: true },
    { ...basePost, id: '4', parentId: '2' },
    { ...basePost, id: '5', parentId: '1', type: 'reply' },
  ]);
  const row = {
    channelId,
    time: 4,
    author: user,
    title: null,
    snippet: 'stale',
    parentId: null,
    parentAuthor: null,
  };
  const preview = [
    ...['1', '2', '3', '4'].map((id) => ({ ...row, id })),
    { ...row, id: '6', parentId: '2' },
    { ...row, id: '1', channelId: other, snippet: 'other' },
    {
      ...row,
      id: '7',
      channelId: other,
      parentId: '1',
      snippet: 'visible reply',
    },
  ];
  const results = await getRecentSearchMessages({
    ids: [channelId, other],
    preview,
  });
  expect(results.map((r) => r.snippet).sort()).toEqual([
    'edited',
    'edited',
    'other',
    'visible reply',
  ]);
  expect(results.find((r) => r.id === '5')?.parentAuthor).toBe(user);
  expect(await getRecentSearchMessages({ ids: [other], preview })).toHaveLength(
    2
  );
  await db.update(s.posts).set({ hidden: true }).where(eq(s.posts.id, '1'));
  expect(await getRecentSearchMessages({ ids: [channelId], preview })).toEqual(
    []
  );
  expect(await getRecentSearchMessages({ ids: [], preview })).toEqual([]);
});
test('Everywhere preserves the allowed channels and newest-first limit', async () => {
  const db = await seed();
  const other = 'chat/~bus/other';
  const revoked = 'chat/~bus/revoked';
  await db.insert(s.channels).values([
    { ...base, id: other },
    { ...base, id: revoked, currentUserIsMember: false },
  ]);
  const post = {
    authorId: user,
    receivedAt: 1,
    textContent: 'Apricot',
    type: 'chat' as const,
  };
  await db.insert(s.posts).values([
    { ...post, id: '1', channelId, sentAt: 1 },
    { ...post, id: '2', channelId: other, sentAt: 2 },
    { ...post, id: '3', channelId, sentAt: 3 },
    { ...post, id: '4', channelId: revoked, sentAt: 4 },
    { ...post, id: '5', channelId, sentAt: 5, hidden: true },
    { ...post, id: '6', channelId, sentAt: 6, parentId: '5' },
  ]);
  const directory = await getSearchDirectory(user);
  const ids = directory.rooms.map((room) => room.id);
  expect(ids.sort()).toEqual([channelId, other]);
  const query = { ids, words: ['apricot'], authors: null, since: 0, limit: 2 };
  const hits = await getSearchMessages({ ...query, everywhere: true });
  expect(hits.map((hit) => hit.id)).toEqual(['3', '2']);
  expect(hits).toEqual(await getSearchMessages(query));
});
test('file path matches stay within their Bucket and exclude pending files', async () => {
  const db = await seed();
  const fileId = 'buckets/~bus/files';
  await db.insert(s.channels).values({ ...base, id: fileId, type: 'buckets' });
  const item = {
    channelId: fileId,
    createdBy: user,
    updatedBy: user,
    updatedAt: 1700000000,
    createdAt: 2,
  };
  await db.insert(s.bucketEntries).values([
    { ...item, entryId: 1, name: 'Design', kind: 'folder' },
    {
      ...item,
      entryId: 2,
      parentId: 1,
      name: 'Plan.pdf',
      kind: 'file',
      status: 'ready',
    },
    {
      ...item,
      entryId: 3,
      parentId: 1,
      name: 'Plan.pdf',
      kind: 'file',
      status: 'pending',
    },
  ]);
  const files = await getSearchFiles([fileId]);
  expect(files).toHaveLength(2);
  expect(
    combineSearchHits(
      await getSearchDirectory(user),
      filters,
      'design',
      files,
      [],
      []
    )
  ).toMatchObject([{ kind: 'folder', id: 1 }]);
  expect(files[0].time).toBe(1700000000000);
  const result = combineSearchHits(
    await getSearchDirectory(user),
    filters,
    'design plan',
    files,
    [],
    []
  );
  expect(result).toMatchObject([{ kind: 'file', id: 2, snippet: 'Design' }]);
});
test('matches note body in a notebook with a scoped id', async () => {
  const db = await seed();
  const flag = '~bus/notes';
  await db.insert(s.notesNotebooks).values({
    id: flag,
    notebookId: 1,
    host: '~bus',
    flagName: 'notes',
    title: 'Docs',
  });
  await db.insert(s.notesNotes).values({
    notebookFlag: flag,
    notebookId: 1,
    noteId: 2,
    folderId: 1,
    id: 'n',
    title: 'Roadmap',
    bodyMd: 'Launch party',
    updatedBy: '~nec',
    updatedAt: 1700000000,
    revision: 1,
  });
  expect(
    await getSearchNotes({
      ids: ['notes/' + flag],
      words: ['party'],
      limit: 10,
    })
  ).toMatchObject([{ id: 2, time: 1700000000000 }]);
  expect(
    await getSearchNotes({
      ids: ['notes/' + flag],
      words: ['party'],
      authors: [],
      from: '~nec',
      limit: 10,
    })
  ).toMatchObject([{ id: 2, author: '~nec' }]);
  expect(
    await getSearchNotes({
      ids: ['notes/' + flag],
      words: ['party'],
      authors: [],
      from: '~bus',
      limit: 10,
    })
  ).toEqual([]);
});

test('merges cached and indexed hits, ranks exact matches first and respects author, time and phrase filters', async () => {
  await seed();
  const directory = await getSearchDirectory(user);
  directory.people.push({ id: user, name: 'Bill', blocked: false });
  const post = {
    kind: 'message' as const,
    id: 'm',
    channelId,
    time: 20,
    score: 0,
    title: '',
    context: '',
    author: user,
    snippet: 'x'.repeat(300) + ' silver apricot project',
    parentId: undefined,
    parentAuthor: undefined,
  };
  const fuzzy = {
    ...post,
    id: 'f',
    time: 30,
    snippet: 'apricOtS project',
    score: 10008,
  };
  const search = (q: string, extra: Partial<SearchFilters> = {}) =>
    combineSearchHits(
      directory,
      { ...filters, ...extra },
      q,
      [],
      [fuzzy, { ...post, score: 20016 }],
      [post]
    );
  const hits = search('apricot project');
  expect(hits.map((h) => h.id)).toEqual(['m', 'f']);
  expect(hits[0].snippet).toContain('silver apricot');
  expect(hits[0].authorId).toBe(user);
  expect(search('"apricot project"', { from: 'Bill' })).toHaveLength(1);
  expect(search('"apricot project"', { since: 21 })).toHaveLength(0);
  expect(search('apricot', { from: 'someone else' })).toHaveLength(0);
  directory.people[0].blocked = true;
  expect(search('apricot')).toHaveLength(0);
});
