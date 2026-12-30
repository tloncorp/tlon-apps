import { QueryObserver } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import {
  StructuredChannelDescriptionPayload,
  scry,
  subscribe,
  toClientGroup,
} from '@tloncorp/api';
import '@tloncorp/api';
import {
  CollectionRendererId,
  DraftInputId,
  PostContentRendererId,
} from '@tloncorp/api';
import {
  CombinedHeads,
  GroupsInit10,
  PagedPosts,
  PostDataResponse,
} from '@tloncorp/api/urbit';
import {
  ContactBookScryResult1,
  ContactsDirectoryScryResult1,
} from '@tloncorp/api/urbit/contact';
import { GroupV11 as UrbitGroup } from '@tloncorp/api/urbit/groups';
import * as $ from 'drizzle-orm';
import { pick } from 'lodash';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import type { MockInstance } from 'vitest';

import rawChannelPostWithRepliesData from '../../../../api/src/__tests__/fixtures/channelPostWithReplies.json';
import rawChannelPostsData from '../../../../api/src/__tests__/fixtures/channelPosts.json';
import * as db from '../../db';
import { queryClient } from '../../db/reactQuery';
import { useDebugStore } from '../../debug';
import { BUCKETS_MIN_GROUPS_VERSION, MIN_GROUPS_VERSION } from '../../logic';
import rawNewestPostData from '../../test/channelNewestPost.json';
import rawAfterNewestPostData from '../../test/channelPostsAfterNewest.json';
import rawContactsData from '../../test/contactsDirectory.json';
import rawGroupsData from '../../test/groups.json';
import rawGroupsInitData from '../../test/groupsInit.json';
import rawHeadsData from '../../test/heads.json';
import {
  getClient,
  setScryOutput,
  setScryOutputs,
  setupDatabaseTestSuite,
} from '../../test/helpers';
import { batchEffects } from '../../db/query';
import rawGroupsInit2 from '../../test/init.json';
import {
  DeskCompatibility,
  getSession,
  subscribeToSession,
  updateInitializedClient,
  updateSession,
} from '../session';
import { syncQueue } from '../syncQueue';
import * as threadSyncTelemetry from '../threadSyncTelemetry';
import {
  clearSyncStartLock,
  ensureDmInviteChannel,
  fetchPushTapHead,
  prefetchMissingBotDm,
  syncChannelThreadUnreads,
  handleAddPost,
  handleChannelsUpdate,
  handleChatUpdate,
  handleDiscontinuity,
  handleDmStatus,
  retryDeskCompatibility,
  syncChannelWithBackoff,
  syncDms,
  syncGroups,
  handleBucketsUpdate,
  syncInitData,
  syncInitialPosts,
  syncCachedChanges,
  syncLatestPosts,
  syncPinnedItems,
  syncPosts,
  syncStart,
  syncThreadPosts,
  syncUpdatedPosts,
} from './sync';
import { syncContacts } from './syncContacts';

const rawContactsData2 = {};
const rawContactSuggestionsData: string[] = [];

const channelPostWithRepliesData =
  rawChannelPostWithRepliesData as unknown as PostDataResponse;
const contactsData = rawContactsData as unknown as ContactsDirectoryScryResult1;
const contactBookData = rawContactsData2 as unknown as ContactBookScryResult1;
const suggestionsData = rawContactSuggestionsData as unknown as string[];
const groupsData = rawGroupsData as unknown as Record<string, UrbitGroup>;
const groupsInitData = rawGroupsInitData as unknown as GroupsInit10;
const groupsInitData2 = rawGroupsInit2 as unknown as GroupsInit10;
const headsData = rawHeadsData as unknown as CombinedHeads;

function setInitSyncScryOutputs({
  heads,
  init,
}: {
  heads?: CombinedHeads;
  init: GroupsInit10;
}) {
  vi.mocked(scry).mockImplementation(async ({ app, path }) => {
    if (app === 'groups-ui' && /^\/v\d+\/init$/.test(path)) {
      return init;
    }
    if (app === 'groups-ui' && path.startsWith('/v4/heads')) {
      if (!heads) throw new Error(`Unexpected heads scry: ${app}${path}`);
      return heads;
    }
    throw new Error(`Unexpected scry: ${app}${path}`);
  });
}

setupDatabaseTestSuite();

test('does not sync thread unreads for Buckets', async () => {
  const getThreadUnreads = vi.spyOn(api, 'getThreadUnreadsByChannel');
  await syncChannelThreadUnreads({
    id: 'buckets/~zod/project-files',
    type: 'buckets',
  });

  expect(getThreadUnreads).not.toHaveBeenCalled();
  getThreadUnreads.mockRestore();
});

test('chat sync reads only incoming threads and leaves omitted activity alone', async () => {
  const channelId = 'chat/~zod/general';
  const channel = {
    id: channelId,
    type: 'chat',
    groupId: '~zod/test',
  } as const;
  const thread = { channelId, threadId: 'a', count: 1, updatedAt: 1 };
  const other = { ...thread, threadId: 'b' };
  const changed = { ...thread, count: 2, updatedAt: 2 };
  await db.insertThreadUnreads([thread, other]);
  const fetch = vi
    .spyOn(api, 'getThreadUnreadsByChannel')
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([changed]);
  const read = vi.spyOn(db, 'getThreadUnreadsByChannel');
  try {
    await syncChannelThreadUnreads(channel);
    expect(fetch).toHaveBeenCalledWith(channel);
    expect(read).not.toHaveBeenCalled();

    await syncChannelThreadUnreads(channel);
    expect(read).toHaveBeenCalledTimes(1);
    expect(await read.mock.results[0].value).toMatchObject([thread]);
  } finally {
    read.mockRestore();
    fetch.mockRestore();
  }
  expect(await db.getThreadUnreadsByChannel({ channelId })).toEqual(
    expect.arrayContaining([
      expect.objectContaining(changed),
      expect.objectContaining(other),
    ])
  );
});

test('only an authoritative notes snapshot clears missing notes and corrects rollups', async () => {
  const channelId = 'notes/~zod/book';
  const groupId = '~zod/test';
  const channel = { id: channelId, type: 'notes', groupId } as const;
  const note = {
    channelId,
    threadId: 'a',
    count: 1,
    notify: true,
    updatedAt: 1,
    firstUnreadPostId: '1',
    firstUnreadPostReceivedAt: 1,
  };
  const other = { ...note, channelId: 'notes/~zod/other' };
  await db.insertThreadUnreads([
    note,
    { ...note, threadId: 'b' },
    { ...note, threadId: 'c' },
    other,
  ]);
  await db.insertChannelUnreads([
    {
      channelId,
      type: 'channel',
      count: 3,
      countWithoutThreads: 0,
      notify: true,
      updatedAt: 1,
    },
  ]);
  await db.insertGroupUnreads([{ groupId, count: 4, updatedAt: 1 }]);
  const changed = { ...note, count: 2, updatedAt: 2 };
  const fetch = vi
    .spyOn(api, 'getThreadUnreadsByChannel')
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce([changed])
    .mockResolvedValueOnce([]);
  try {
    await syncChannelThreadUnreads(channel);
    expect(
      await db.getThreadUnreadsByChannel({ channelId, excludeRead: true })
    ).toHaveLength(3);
    await syncChannelThreadUnreads(channel);
    expect(
      await db.getThreadUnreadsByChannel({ channelId, excludeRead: true })
    ).toEqual([changed]);
    expect((await db.getChannelUnread({ channelId }))?.count).toBe(2);
    expect((await db.getGroupUnread({ groupId }))?.count).toBe(3);
    await syncChannelThreadUnreads(channel);
    expect(
      await db.getThreadUnreadsByChannel({ channelId, excludeRead: true })
    ).toEqual([]);
    expect((await db.getChannelUnread({ channelId }))?.count).toBe(0);
    expect((await db.getGroupUnread({ groupId }))?.count).toBe(1);
    expect(
      await db.getThreadUnreadsByChannel({ channelId: other.channelId })
    ).toEqual([other]);
  } finally {
    fetch.mockRestore();
  }
});

// A Bucket's writers live in %buckets alone, so nothing else can supply
// them. Init covers startup; this covers a Bucket created or edited while
// the app is running. Without it the settings form cannot tell "no writers"
// from "not yet known" and saving unrelated metadata submits set-writers [],
// which opens a restricted Bucket to every reader.
test('hydrates Bucket writers from a live subscription update', async () => {
  const channelId = 'buckets/~zod/live-added';
  await db.insertChannels([{ id: channelId, type: 'buckets' }]);

  const before = await db.getChannel({ id: channelId, includeWriters: true });
  expect(before?.writerRoles ?? []).toEqual([]);

  // A Bucket arriving whole, as one created while we are running does.
  await batchEffects('test:bucketSnapshot', (ctx) =>
    handleBucketsUpdate(
      {
        type: 'snapshot',
        flag: { host: '~zod', name: 'live-added' },
        state: {
          bucket: {
            id: 1,
            title: 'Live',
            createdBy: '~zod',
            createdAt: 0,
            updatedBy: '~zod',
            updatedAt: 0,
          },
          group: { host: '~zod', name: 'group' },
          writers: ['admin'],
          entries: [],
          revision: 1,
        },
      } as unknown as api.BucketsResponse,
      ctx
    )
  );

  const hydrated = await db.getChannel({ id: channelId, includeWriters: true });
  expect(hydrated?.writerRoles?.map((r) => r.roleId)).toEqual(['admin']);

  // And an edit afterwards replaces the set rather than adding to it.
  await batchEffects('test:bucketWriters', (ctx) =>
    handleBucketsUpdate(
      {
        type: 'update',
        flag: { host: '~zod', name: 'live-added' },
        revision: 2,
        update: { type: 'writers-updated', writers: ['editor'] },
      } as unknown as api.BucketsResponse,
      ctx
    )
  );

  const edited = await db.getChannel({ id: channelId, includeWriters: true });
  expect(edited?.writerRoles?.map((r) => r.roleId)).toEqual(['editor']);
});

// Subscriptions are set up alongside the init fetch, not after it, so on a
// cold start the first snapshot can land before init has written any channel
// rows. It has to be kept: a rejected write is swallowed by the subscription
// handler, and nothing asks again, so the Bucket would read as empty for the
// rest of the connection.
// Codex claimed a writer update landing before insertChannels is lost, on the
// grounds that updateChannel no-ops without a channel row. It writes perms
// through insertChannelPerms before it touches $channels, so this pins down
// what actually survives.
test('keeps a writer update that arrives before the channel row', async () => {
  const channelId = 'buckets/~zod/early-writers';
  const flag = { host: '~zod', name: 'early-writers' };

  await batchEffects('test:earlyWriters', (ctx) =>
    handleBucketsUpdate(
      {
        type: 'update',
        flag,
        revision: 2,
        update: { type: 'writers-updated', writers: ['admin'] },
      } as unknown as api.BucketsResponse,
      ctx
    )
  );

  // the channel row shows up afterwards, as a cold start would have it
  await db.insertChannels([{ id: channelId, type: 'buckets' }]);

  const channel = await db.getChannelWithRelations({ id: channelId });
  expect(channel?.writerRoles?.map((role) => role.roleId)).toEqual(['admin']);
});

// A writer update carries a revision like any other event. If it is not
// persisted, the stale-init guard compares against a revision the row never
// reached and lets the old roles back in.
test('advances the stored revision on a writers-updated event', async () => {
  const channelId = 'buckets/~zod/revisions';
  const flag = { host: '~zod', name: 'revisions' };

  await db.insertChannels([{ id: channelId, type: 'buckets' }]);
  await batchEffects('test:writerRevision', (ctx) =>
    handleBucketsUpdate(
      {
        type: 'snapshot',
        flag,
        state: {
          bucket: {
            id: 1,
            title: 'Revisions',
            createdBy: '~zod',
            createdAt: 0,
            updatedBy: '~zod',
            updatedAt: 0,
          },
          group: { host: '~zod', name: 'group' },
          writers: ['admin', 'editor'],
          entries: [],
          revision: 1,
        },
      } as unknown as api.BucketsResponse,
      ctx
    )
  );

  await batchEffects('test:writerRevision2', (ctx) =>
    handleBucketsUpdate(
      {
        type: 'update',
        flag,
        revision: 2,
        update: { type: 'writers-updated', writers: ['admin'] },
      } as unknown as api.BucketsResponse,
      ctx
    )
  );

  const stored = await db.getBucket({ channelId });
  expect(stored?.revision).toBe(2);
});

// The init fetch and the %buckets subscription race on startup, and init is
// the slower of the two. Writing its summary unconditionally reinstalls a
// writer set the subscription has already superseded.
test('does not let init data overwrite a newer Bucket writer set', async () => {
  const channelId = 'buckets/~zod/writers';
  const flag = { host: '~zod', name: 'writers' };
  const bucket = {
    id: 1,
    title: 'Writers',
    createdBy: '~zod',
    createdAt: 0,
    updatedBy: '~zod',
    updatedAt: 0,
  };

  await db.insertChannels([{ id: channelId, type: 'buckets' }]);

  // the subscription has already reduced revision 9, dropping %editor
  await batchEffects('test:newerWriters', (ctx) =>
    handleBucketsUpdate(
      {
        type: 'snapshot',
        flag,
        state: {
          bucket,
          group: { host: '~zod', name: 'group' },
          writers: ['admin'],
          entries: [],
          revision: 9,
        },
      } as unknown as api.BucketsResponse,
      ctx
    )
  );

  // init arrives late, still carrying revision 3 with %editor present
  const getInitData = vi.spyOn(api, 'getInitData').mockResolvedValue({
    groups: [],
    joinedGroups: [],
    unjoinedGroups: [],
    channels: [],
    channelPerms: [],
    joinedGroupChannels: [],
    unreads: {
      baseUnread: null,
      groupUnreads: [],
      channelUnreads: [],
      threadActivity: [],
    },
    channelUnreads: [],
    groupUnreads: [],
    pins: [],
    blockedUsers: [],
    contacts: [],
    channelOrder: [],
    buckets: [
      {
        flag,
        state: {
          bucket,
          group: { host: '~zod', name: 'group' },
          writers: ['admin', 'editor'],
          entries: [],
          revision: 3,
        },
      },
    ],
  } as unknown as api.InitData);
  await syncInitData();
  getInitData.mockRestore();

  const channel = await db.getChannelWithRelations({ id: channelId });
  expect(channel?.writerRoles?.map((role) => role.roleId).sort()).toEqual([
    'admin',
  ]);
});

test('keeps a Bucket manifest that arrives before its channel row', async () => {
  const channelId = 'buckets/~zod/early';

  await batchEffects('test:earlyBucket', (ctx) =>
    handleBucketsUpdate(
      {
        type: 'snapshot',
        flag: { host: '~zod', name: 'early' },
        state: {
          bucket: {
            id: 1,
            title: 'Early',
            createdBy: '~zod',
            createdAt: 0,
            updatedBy: '~zod',
            updatedAt: 0,
          },
          group: { host: '~zod', name: 'group' },
          writers: [],
          entries: [
            {
              id: 1,
              parentId: null,
              name: 'plans',
              kind: 'folder',
              createdBy: '~zod',
              createdAt: 0,
              updatedBy: '~zod',
              updatedAt: 0,
            },
          ],
          revision: 4,
        },
      } as unknown as api.BucketsResponse,
      ctx
    )
  );

  const stored = await db.getBucket({ channelId });
  expect(stored?.revision).toBe(4);
  expect(stored?.entries.map((entry) => entry.name)).toEqual(['plans']);
});

// A Bucket's manifest arrives only through this subscription, so the database
// is where it lands and views read it from there.
test('reduces a Bucket manifest into the database', async () => {
  const channelId = 'buckets/~zod/files';
  await db.insertChannels([{ id: channelId, type: 'buckets' }]);

  const folder = {
    id: 1,
    parentId: null,
    name: 'plans',
    kind: 'folder' as const,
    createdBy: '~zod',
    createdAt: 1,
    updatedBy: '~zod',
    updatedAt: 1,
  };
  const file = {
    id: 2,
    parentId: 1,
    name: 'q3.pdf',
    kind: 'file' as const,
    createdBy: '~zod',
    createdAt: 2,
    updatedBy: '~zod',
    updatedAt: 2,
    file: {
      mime: 'application/pdf',
      size: 42,
      checksum: null,
      objectKey: 'object-2',
      status: 'ready' as const,
    },
  };

  const send = (response: unknown) =>
    batchEffects('test:buckets', (ctx) =>
      handleBucketsUpdate(response as api.BucketsResponse, ctx)
    );

  // A snapshot carries the whole manifest.
  await send({
    type: 'snapshot',
    flag: { host: '~zod', name: 'files' },
    state: {
      bucket: {
        id: 1,
        title: 'Files',
        createdBy: '~zod',
        createdAt: 1,
        updatedBy: '~zod',
        updatedAt: 1,
      },
      group: { host: '~zod', name: 'group' },
      writers: ['admin'],
      entries: [folder, file],
      revision: 4,
    },
  });

  const stored = await db.getBucket({ channelId });
  expect(stored?.revision).toBe(4);
  expect(stored?.entries.map((entry) => entry.entryId).sort()).toEqual([1, 2]);
  // A file's fields come along; a folder leaves them null.
  const storedFile = stored?.entries.find((entry) => entry.entryId === 2);
  expect(storedFile?.objectKey).toBe('object-2');
  expect(storedFile?.status).toBe('ready');
  const storedFolder = stored?.entries.find((entry) => entry.entryId === 1);
  expect(storedFolder?.objectKey).toBeNull();

  // An entry update replaces just that entry.
  await send({
    type: 'update',
    flag: { host: '~zod', name: 'files' },
    revision: 5,
    update: {
      type: 'entry-updated',
      id: 2,
      entry: { ...file, name: 'q3-final.pdf' },
    },
  });
  const renamed = await db.getBucket({ channelId });
  expect(renamed?.revision).toBe(5);
  expect(renamed?.entries.find((e) => e.entryId === 2)?.name).toBe(
    'q3-final.pdf'
  );

  // A delete removes it, and the rest stay.
  await send({
    type: 'update',
    flag: { host: '~zod', name: 'files' },
    revision: 6,
    update: { type: 'entries-deleted', ids: [2] },
  });
  const pruned = await db.getBucket({ channelId });
  expect(pruned?.entries.map((entry) => entry.entryId)).toEqual([1]);

  // Losing the Bucket forgets it entirely.
  await send({
    type: 'update',
    flag: { host: '~zod', name: 'files' },
    revision: 7,
    update: { type: 'bucket-deleted' },
  });
  expect(await db.getBucket({ channelId })).toBeNull();
});
test.each(['before', 'concurrently with'] as const)(
  'does not double-count a reply when the snapshot arrives %s the event',
  async (order) => {
    const channelId = 'chat/~zod/reply-snapshot';
    await db.insertChannels([{ id: channelId, type: 'chat' }]);
    const parent = {
      id: 'snapshot-parent',
      channelId,
      type: 'chat',
      authorId: '~zod',
      sentAt: 1000,
      receivedAt: 1000,
      sequenceNum: 1,
      content: JSON.stringify([{ inline: ['parent'] }]),
      replyCount: 3,
      replyTime: 4000,
      replyContactIds: ['~ten', '~zod'],
    } as db.Post;
    const replies = [2000, 3000, 4000].map(
      (sentAt) =>
        ({
          id: `snapshot-reply-${sentAt}`,
          parentId: parent.id,
          channelId,
          type: 'reply',
          authorId: '~zod',
          sentAt,
          receivedAt: sentAt,
          sequenceNum: 0,
          content: JSON.stringify([{ inline: [`reply ${sentAt}`] }]),
        }) as db.Post
    );

    // /init-posts includes both the server count and nested reply rows.
    const snapshot = db.insertChannelPosts({ posts: [{ ...parent, replies }] });
    if (order === 'before') {
      await snapshot;
      await handleAddPost(replies[2]);
    } else {
      await Promise.all([snapshot, handleAddPost(replies[2])]);
    }

    expect((await db.getPost({ postId: parent.id }))?.replyCount).toBe(3);
    for (const reply of replies) {
      expect(await db.getPost({ postId: reply.id })).toMatchObject({
        id: reply.id,
        parentId: parent.id,
      });
    }

    const nextReply = {
      ...replies[2],
      id: 'next-reply',
      sentAt: 5000,
      receivedAt: 5000,
    };
    await handleAddPost(nextReply);
    await handleAddPost(nextReply);
    expect((await db.getPost({ postId: parent.id }))?.replyCount).toBe(4);
  }
);

test('a deleted reply sets the parent count from the host summary', async () => {
  const channelId = 'chat/~zod/reply-delete';
  await db.insertChannels([{ id: channelId, type: 'chat' }]);
  const parent = {
    id: 'delete-parent',
    channelId,
    type: 'chat',
    authorId: '~zod',
    sentAt: 1000,
    receivedAt: 1000,
    sequenceNum: 1,
    content: JSON.stringify([{ inline: ['parent'] }]),
    replyCount: 2,
    replyTime: 3000,
    replyContactIds: ['~zod'],
  } as db.Post;
  // A confirmed reply keeps the time it was sent, under the host's id.
  const replies = [2000, 3000].map(
    (sentAt) =>
      ({
        id: `delete-reply-${sentAt}`,
        parentId: parent.id,
        channelId,
        type: 'reply',
        authorId: '~zod',
        sentAt,
        receivedAt: sentAt + 50,
        sequenceNum: 0,
        content: JSON.stringify([{ inline: [`reply ${sentAt}`] }]),
      }) as db.Post
  );
  await db.insertChannelPosts({ posts: [{ ...parent, replies }] });

  // The host's tombstone dates the reply by its id, not by when it was sent.
  const tombstone = {
    id: replies[1].id,
    parentId: parent.id,
    channelId,
    type: 'reply',
    authorId: '~zod',
    sentAt: 3050,
    receivedAt: 3050,
    sequenceNum: null,
    isDeleted: true,
  } as db.Post;
  await batchEffects('test:replyTombstone', (ctx) =>
    handleChannelsUpdate(
      {
        type: 'addPost',
        post: tombstone,
        replyMeta: {
          replyCount: 1,
          replyTime: 2000,
          replyContactIds: ['~zod'],
        },
      },
      ctx
    )
  );

  expect((await db.getPost({ postId: parent.id }))?.replyCount).toBe(1);
});

const inputData = [
  '0v4.00000.qd4mk.d4htu.er4b8.eao21',
  '~solfer-magfed',
  '~nibset-napwyn/tlon',
];

vi.mock('../lure', () => ({
  useLureState: {
    getState: () => ({
      start: () => ({}),
    }),
  },
}));

const DEFAULT_USER_ID = '~solfer-magfed';
// Mutable so a test can switch ships mid-flight; hoisted because vi.mock's
// factory runs before the module body.
const urbitMockState = vi.hoisted(() => ({ currentUserId: '~solfer-magfed' }));

// Extends the shared mock in test/setup.ts: the sync start lifecycle tests
// below need to see whether subscriptions were established.
vi.mock('../../../../api/src/client/urbit', async (importOriginal) => {
  const mod = (await importOriginal()) as Record<string, unknown>;

  return {
    ...mod,
    scry: vi.fn(),
    poke: vi.fn(),
    trackedPoke: vi.fn(),
    subscribe: vi.fn(),
    subscribeOnce: vi.fn(),
    getCurrentUserId: () => urbitMockState.currentUserId,
  };
});

const outputData = [
  {
    type: 'groupDm',
    index: 0,
    itemId: inputData[0],
  },
  {
    type: 'dm',
    index: 1,
    itemId: inputData[1],
  },
  {
    type: 'group',
    index: 2,
    itemId: inputData[2],
  },
];

const dmChannel = (id: string, isDmInvite: boolean): db.Channel => ({
  id,
  type: 'dm',
  title: '',
  description: '',
  isDmInvite,
  contactId: id,
  members: [{ chatId: id, contactId: id, membershipType: 'channel' }],
});

test('syncs pins', async () => {
  setScryOutput(inputData);
  await syncPinnedItems();
  const savedItems = (await db.getPinnedItems()).sort(
    (a, b) => a.index - b.index
  );
  expect(savedItems).toEqual(outputData);
});

test.each(['cached', 'inserted'])(
  'refreshes a stale push tap from the %s head',
  async (source) => {
    const channelId = 'chat/~zod/push';
    const post: db.Post = {
      id: 'push-head',
      channelId,
      type: 'chat',
      authorId: '~zod',
      sequenceNum: 38,
      sentAt: 38,
      receivedAt: 38,
    };
    await db.insertChannels([{ id: channelId, type: 'chat' }]);
    await db.insertChannelPosts({
      posts: [
        {
          ...post,
          id: 'previous',
          sequenceNum: 37,
          sentAt: 37,
          receivedAt: 37,
        },
      ],
    });
    const page = vi.spyOn(api, 'getChannelPosts').mockResolvedValue({
      posts: [post],
      deletedPosts: [],
      numStubs: 0,
      numDeletes: 0,
      newestSequenceNum: 38,
    });
    const observer = new QueryObserver(queryClient, {
      queryKey: ['channelPosts', channelId, undefined, true, 123],
      queryFn: () =>
        db.getSequencedChannelPosts({ channelId, mode: 'newest', count: 2 }),
    });
    const unsubscribe = observer.subscribe(() => {});
    try {
      await observer.refetch();
      const head = await fetchPushTapHead(channelId);
      if (source === 'cached') {
        await db.insertChannelPosts({
          posts: [{ ...post, textContent: 'edited' }],
        });
      }
      expect(observer.getCurrentResult().data?.[0].sequenceNum).toBe(37);
      expect(await head.refresh()).toBe(source);
      const posts = observer.getCurrentResult().data;
      expect(posts?.map((p) => p.sequenceNum)).toEqual([38, 37]);
      if (source === 'cached') expect(posts?.[0].textContent).toBe('edited');
      expect(page).toHaveBeenCalledOnce();
    } finally {
      unsubscribe();
      page.mockRestore();
      queryClient.clear();
    }
  }
);

test('records cached change reply evidence before inserting it', async () => {
  const reply = {
    id: 'cached-reply',
    parentId: 'cached-parent',
    channelId: 'chat/~zod/cached',
    type: 'reply',
    authorId: '~zod',
    sentAt: 1,
    receivedAt: 1,
  } as db.Post;
  const changes: db.ChangesResult = {
    groups: [],
    posts: [reply],
    contacts: [],
    deletedChannelIds: [],
    unreads: {
      groupUnreads: [],
      channelUnreads: [],
      threadActivity: [],
    },
  };
  const calls: string[] = [];
  const syncedAt = vi
    .spyOn(db.changesSyncedAt, 'getValue')
    .mockResolvedValue(100);
  const evidence = vi
    .spyOn(threadSyncTelemetry, 'recordThreadPostsReceived')
    .mockImplementation(() => {
      calls.push('evidence');
    });
  const insert = vi.spyOn(db, 'insertChanges').mockImplementation(async () => {
    calls.push('insert');
  });

  try {
    await expect(
      syncCachedChanges({ begin: 50, end: 150, changes })
    ).resolves.toBe(true);
    expect(evidence).toHaveBeenCalledWith([reply], 'changes');
    expect(calls).toEqual(['evidence', 'insert']);
  } finally {
    syncedAt.mockRestore();
    evidence.mockRestore();
    insert.mockRestore();
  }
});

// TLON-5606: after a user clears a failed send, `syncChannelWithBackoff`
// must not treat the deleted optimistic row as a still-pending message.
// The invariant the backoff relies on is
// `getDeliveryPendingPosts(channelId).length` going to zero once the only
// failed row has `isDeleted: true`.
test('syncChannelWithBackoff resolves when the only failed post was locally cleared', async () => {
  const channelId = 'backoff-test-channel';
  await db.insertChannels([{ id: channelId, type: 'chat' }]);

  // Seed a row that would have ghosted the backoff loop before the fix.
  await db.insertChannelPosts({
    posts: [
      {
        id: 'cleared-failed',
        type: 'chat',
        channelId,
        authorId: '~zod',
        sentAt: Date.now(),
        receivedAt: Date.now(),
        sequenceNum: 0,
        content: JSON.stringify([{ inline: ['will be cleared'] }]),
        deliveryStatus: 'failed',
        isDeleted: true,
        syncedAt: Date.now(),
      } as unknown as db.Post,
    ],
  });

  // Delivery polling explicitly excludes `failed` rows (they are handled
  // by the retry/delete flow), so the backoff's `isStillPending` short-
  // circuits on the first tick.
  expect((await db.getDeliveryPendingPosts(channelId)).length).toBe(0);

  // `backOff` uses setTimeout, so fake timers let the test resolve without
  // waiting for the 3s startingDelay.
  vi.useFakeTimers();
  try {
    const promise = syncChannelWithBackoff({ channelId });
    await vi.advanceTimersByTimeAsync(3_100);
    await expect(promise).resolves.toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

// TLON-5606 / post-review 5: a user can delete an optimistic post while its
// original send is still in flight (`enqueued` or `pending`). Those rows
// must stay visible to the delivery-polling path so the server round trip
// still reconciles — otherwise the delete silently strands the in-flight
// message until some unrelated sync repairs it. Under the post-review 8
// contract, they also surface from `getPendingPosts` as a DB-backed
// tombstone source (only `failed + isDeleted` is excluded from the UI).
test('syncChannelWithBackoff keeps polling when a deleted row is still in flight', async () => {
  const channelId = 'backoff-inflight-channel';
  await db.insertChannels([{ id: channelId, type: 'chat' }]);

  await db.insertChannelPosts({
    posts: [
      {
        id: 'deleted-but-still-pending',
        type: 'chat',
        channelId,
        authorId: '~zod',
        sentAt: Date.now(),
        receivedAt: Date.now(),
        sequenceNum: 0,
        content: JSON.stringify([{ inline: ['in flight'] }]),
        deliveryStatus: 'pending',
        // User deleted the optimistic post mid-flight.
        isDeleted: true,
        syncedAt: Date.now(),
      } as unknown as db.Post,
    ],
  });

  // Delivery polling query keeps the row visible — still in flight.
  expect((await db.getDeliveryPendingPosts(channelId)).length).toBe(1);
  // UI query also surfaces it as a tombstone source so remount renders a
  // "Message deleted" row instead of a gap while the send reconciles.
  expect((await db.getPendingPosts(channelId)).length).toBe(1);
});

// TLON-5606 regression guard: deleted rows with the final local-only shape
// (`failed + isDeleted`) must stay out of BOTH the UI pending source AND
// the delivery-polling source — failed sends do not re-poll, and leaving
// them in the UI would re-introduce the original ghost-at-bottom bug.
test('deleted failed rows are excluded from both UI and delivery queries', async () => {
  const channelId = 'backoff-failed-channel';
  await db.insertChannels([{ id: channelId, type: 'chat' }]);

  await db.insertChannelPosts({
    posts: [
      {
        id: 'deleted-failed',
        type: 'chat',
        channelId,
        authorId: '~zod',
        sentAt: Date.now(),
        receivedAt: Date.now(),
        sequenceNum: 0,
        content: JSON.stringify([{ inline: ['failed'] }]),
        deliveryStatus: 'failed',
        isDeleted: true,
        syncedAt: Date.now(),
      } as unknown as db.Post,
    ],
  });

  expect((await db.getPendingPosts(channelId)).length).toBe(0);
  expect((await db.getDeliveryPendingPosts(channelId)).length).toBe(0);
});

// TLON-5606 / post-review 9: after `markPostSent` flips a row to
// `deliveryStatus: 'sent'` the sequenced `addPost` event carries the real
// sequence number. If that follow-up event is delayed or missed, the row
// can strand as `sent + sequenceNum:0`. The delivery loop must keep
// polling across that catch-up window and only settle once the row is
// reconciled with a real `sequenceNum`.
test('syncChannelWithBackoff keeps polling across the markPostSent catch-up window', async () => {
  const channelId = 'backoff-catchup-channel';
  await db.insertChannels([{ id: channelId, type: 'chat' }]);

  const catchUpId = 'sent-catchup';
  await db.insertChannelPosts({
    posts: [
      {
        id: catchUpId,
        type: 'chat',
        channelId,
        authorId: '~zod',
        sentAt: Date.now(),
        receivedAt: Date.now(),
        sequenceNum: 0,
        content: JSON.stringify([{ inline: ['server acked, no seq yet'] }]),
        deliveryStatus: 'sent',
        syncedAt: Date.now(),
      } as unknown as db.Post,
    ],
  });

  // Precondition: the row is still visible to the delivery-polling path.
  expect(
    (await db.getDeliveryPendingPosts(channelId)).map((p) => p.id)
  ).toContain(catchUpId);

  // Simulate the sequenced `addPost` finally arriving: the row is
  // reconciled in place with a real `sequenceNum` and the deliveryStatus
  // transition that normally follows.
  await db.updatePost({
    id: catchUpId,
    sequenceNum: 42,
    deliveryStatus: null,
  });

  // The polling query must now drop the row — nothing left to reconcile.
  expect(
    (await db.getDeliveryPendingPosts(channelId)).map((p) => p.id)
  ).not.toContain(catchUpId);
});

test('markPostSent transitions provisional rows to sent without overwriting failed or sequenced posts', async () => {
  const channelId = 'mark-post-sent-channel';
  await db.insertChannels([{ id: channelId, type: 'chat' }]);

  const now = Date.now();
  const basePost = {
    type: 'chat' as const,
    channelId,
    authorId: '~zod',
    sentAt: now,
    receivedAt: now,
    sequenceNum: 0,
    content: JSON.stringify([{ inline: ['hello'] }]),
    syncedAt: now,
  };

  await db.insertChannelPosts({
    posts: [
      {
        ...basePost,
        id: 'post-enqueued',
        sentAt: now,
        deliveryStatus: 'enqueued',
      },
      {
        ...basePost,
        id: 'post-pending',
        sentAt: now + 1,
        deliveryStatus: 'pending',
      },
      {
        ...basePost,
        id: 'post-needs-verification',
        sentAt: now + 2,
        deliveryStatus: 'needs_verification',
      },
      {
        ...basePost,
        id: 'post-failed',
        sentAt: now + 3,
        deliveryStatus: 'failed',
      },
      {
        ...basePost,
        id: 'post-sequenced',
        sentAt: now + 4,
        sequenceNum: 7,
        deliveryStatus: null,
      },
    ] as unknown as db.Post[],
  });

  await batchEffects('markPostSentTest', async (ctx) => {
    for (const cacheId of [
      'post-enqueued',
      'post-pending',
      'post-needs-verification',
      'post-failed',
      'post-sequenced',
    ]) {
      await handleChannelsUpdate({ type: 'markPostSent', cacheId }, ctx);
    }
  });

  expect((await db.getPost({ postId: 'post-enqueued' }))?.deliveryStatus).toBe(
    'sent'
  );
  expect((await db.getPost({ postId: 'post-pending' }))?.deliveryStatus).toBe(
    'sent'
  );
  expect(
    (await db.getPost({ postId: 'post-needs-verification' }))?.deliveryStatus
  ).toBe('sent');
  expect((await db.getPost({ postId: 'post-failed' }))?.deliveryStatus).toBe(
    'failed'
  );
  expect(
    (await db.getPost({ postId: 'post-sequenced' }))?.deliveryStatus
  ).toBeNull();
});

test('syncs contacts', async () => {
  setScryOutputs([contactsData, contactBookData, suggestionsData]);
  await syncContacts();
  const storedContacts = await db.getContacts();
  expect(storedContacts.length).toEqual(Object.keys(contactsData).length);
  storedContacts.forEach((c) => {
    const original = contactsData[c.id];
    expect(original).toBeTruthy();
    expect(original.contact.groups?.value.length ?? 0).toEqual(
      c.pinnedGroups.length
    );
  });
  setScryOutputs([contactsData, contactBookData, suggestionsData]);
  await syncContacts();
});

test('publishes the open bot profile before the directory and preserves later edits', async () => {
  const id = '~sampel-palnet';
  const other = '~wicdev-wisryt';
  const fetch = vi.spyOn(api, 'getContacts').mockResolvedValue([
    {
      id,
      customNickname: 'My bot',
      peerAvatarImage: 'https://example.test/peer.png',
      customAvatarImage: 'https://example.test/mine.png',
    },
    { id: other, peerNickname: 'Other' },
  ]);
  try {
    const writeDirectory = await syncContacts(
      undefined,
      undefined,
      true,
      () => id
    );
    expect(await db.getContact({ id })).toMatchObject({
      nickname: 'My bot',
      avatarImage: 'https://example.test/mine.png',
    });
    expect(await db.getContact({ id: other })).toBeNull();
    await db.updateContact({ id, customNickname: 'New name' });
    await writeDirectory();
    expect((await db.getContact({ id }))?.nickname).toBe('New name');
    expect((await db.getContact({ id: other }))?.nickname).toBe('Other');
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    fetch.mockRestore();
  }
});

test('sync groups', async () => {
  setScryOutput(groupsData);
  await syncGroups();
  const pins = Object.keys(groupsData).slice(0, 3);
  setScryOutput(pins);
  await syncPinnedItems();
  const storedGroups = await db.getGroups({});
  expect(storedGroups.length).toEqual(Object.values(groupsData).length);
});

test('syncs dms', async () => {
  const groupDmId = '0v4.00000.qd4p2.it253.qs53q.s53qs';
  setScryOutputs([
    ['~solfer-magfed'],
    {
      [groupDmId]: {
        net: 'done',
        hive: ['~latter-bolden'],
        team: [
          '~nocsyx-lassul',
          '~rilfun-lidlen',
          '~pondus-watbel',
          '~solfer-magfed',
          '~finned-palmer',
          '~palfun-foslup',
        ],
        meta: {
          image: '#f0ebbd',
          title: 'Pensacola 2024-04',
          cover: '',
          description: '',
        },
      },
    },
    ['~sampel-palnet'],
  ]);
  await syncDms();

  const singleChannel = await db.getChannel({
    id: '~solfer-magfed',
    includeMembers: true,
  });
  expect(singleChannel).toEqual(
    db.buildChannel({
      id: '~solfer-magfed',
      type: 'dm',
      contactId: '~solfer-magfed',
      title: '',
      description: '',
      lastPostSequenceNum: null,
      currentUserIsMember: null,
      members: [
        {
          chatId: '~solfer-magfed',
          contactId: '~solfer-magfed',
          contact: null,
          joinedAt: null,
          membershipType: 'channel',
          status: null,
        },
      ],
    })
  );
  const groupDmChannel = await db.getChannel({
    id: groupDmId,
    includeMembers: true,
  });
  expect(groupDmChannel).toEqual(
    db.buildChannel({
      id: '0v4.00000.qd4p2.it253.qs53q.s53qs',
      type: 'groupDm',
      contactId: null,
      iconImageColor: '#f0ebbd',
      title: 'Pensacola 2024-04',
      // nb: we coerce empty description strings to null
      description: null,
      lastPostSequenceNum: null,
      currentUserIsMember: null,
      members: db
        .buildChatMembers({
          chatId: '0v4.00000.qd4p2.it253.qs53q.s53qs',
          membershipType: 'channel',
        })
        .add(
          { contactId: '~nocsyx-lassul', status: 'joined' },
          { contactId: '~rilfun-lidlen', status: 'joined' },
          { contactId: '~pondus-watbel', status: 'joined' },
          { contactId: '~solfer-magfed', status: 'joined' },
          { contactId: '~finned-palmer', status: 'joined' },
          { contactId: '~palfun-foslup', status: 'joined' },
          { contactId: '~latter-bolden', status: 'invited' }
        )
        .build(),
    })
  );

  const inviteChannel = await db.getChannel({
    id: '~sampel-palnet',
    includeMembers: true,
  });
  expect(inviteChannel).toEqual(
    db.buildChannel({
      id: '~sampel-palnet',
      type: 'dm',
      contactId: '~sampel-palnet',
      title: '',
      description: '',
      isDmInvite: true,
      lastPostSequenceNum: null,
      currentUserIsMember: null,
      members: [
        {
          chatId: '~sampel-palnet',
          contactId: '~sampel-palnet',
          contact: null,
          joinedAt: null,
          membershipType: 'channel',
          status: null,
        },
      ],
    })
  );
});

test('syncDms lets regular DMs win when backend invite state overlaps', async () => {
  setScryOutputs([['~sampel-palnet'], {}, ['~sampel-palnet']]);

  await syncDms();

  const channel = await db.getChannel({ id: '~sampel-palnet' });
  expect(channel?.type).toBe('dm');
  expect(channel?.isDmInvite).toBe(false);
});

describe('publishing the first open DM during startup', () => {
  const channelId = '~sampel-palnet';
  const post: db.Post = {
    id: 'foreground-message',
    channelId,
    authorId: channelId,
    type: 'chat',
    sequenceNum: 7,
    sentAt: 123,
    receivedAt: 123,
  };
  test.each([
    'regular',
    'invite',
    'blocked',
    'aborted',
    'account changed',
    'missing',
    'cached',
  ] as const)('handles a %s DM before workspace writes', async (scenario) => {
    const abort = new AbortController();
    const resolvedInit = api.toInitData(groupsInitData, {
      currentUserId: '~zod',
    });
    const init = vi.spyOn(api, 'getInitData').mockResolvedValue({
      ...resolvedInit,
      groups: [],
      channels:
        scenario === 'missing'
          ? []
          : [dmChannel(channelId, scenario === 'invite')],
      hiddenPostIds: [post.id],
      blockedUsers: scenario === 'blocked' ? [channelId] : [],
      unreads: {
        ...resolvedInit.unreads,
        channelUnreads: [
          {
            channelId,
            type: 'dm',
            count: 1,
            countWithoutThreads: 1,
            firstUnreadPostId: post.id,
            notify: true,
            updatedAt: 100,
          },
        ],
      },
    });
    const page = vi.spyOn(api, 'getChannelPosts').mockResolvedValue({
      posts: [post],
      deletedPosts: [],
      numStubs: 0,
      numDeletes: 0,
      newestSequenceNum: 7,
    });
    let observed:
      | { present: boolean; hidden?: boolean | null; cursor?: string | null }
      | undefined;
    const groups = vi
      .spyOn(db, 'insertGroups')
      .mockImplementationOnce(async () => {
        const channel = await db.getChannel({ id: channelId });
        const entry = await db.getPost({ postId: post.id });
        const unread = await db.getChannelUnread({ channelId });
        observed = {
          present: !!channel,
          hidden: entry?.hidden,
          cursor: unread?.firstUnreadPostId,
        };
        if (scenario === 'regular') await db.clearChannelUnread(channelId);
      });
    try {
      if (scenario === 'cached')
        await db.insertChannels([dmChannel(channelId, false)]);
      await prefetchMissingBotDm(channelId, abort.signal);
      const write = await syncInitData(undefined, undefined, true);
      if (scenario === 'aborted') abort.abort();
      if (scenario === 'account changed') updateInitializedClient(false);
      await write();
      if (scenario === 'regular') {
        expect(observed).toEqual({
          present: true,
          hidden: true,
          cursor: post.id,
        });
        expect((await db.getChannelUnread({ channelId }))?.count).toBe(0);
      } else {
        expect(observed).toEqual({
          present: scenario === 'cached',
          hidden: undefined,
          cursor: undefined,
        });
      }
    } finally {
      abort.abort();
      groups.mockRestore();
      page.mockRestore();
      init.mockRestore();
    }
  });
});

test('hidden IDs survive missing SQLite rows and track both chat and channel updates', async () => {
  const init = api.toInitData(groupsInitData, { currentUserId: '~zod' });
  const fetch = vi.spyOn(api, 'getInitData').mockResolvedValue({
    ...init,
    hiddenPostIds: ['1'],
  });
  try {
    await syncInitData();
    expect(getSession()?.hiddenPostIds).toEqual(new Set(['1']));
    await batchEffects('test:hide', async (ctx) => {
      await handleChannelsUpdate({ type: 'hidePost', postId: '2' }, ctx);
      await handleChatUpdate({ type: 'showPost', postId: '1' }, ctx);
    });
    expect(getSession()?.hiddenPostIds).toEqual(new Set(['2']));
    await batchEffects('test:show', async (ctx) => {
      await handleChannelsUpdate({ type: 'showPost', postId: '2' }, ctx);
      await handleChatUpdate({ type: 'hidePost', postId: '3' }, ctx);
    });
    expect(getSession()?.hiddenPostIds).toEqual(new Set(['3']));
    fetch.mockResolvedValue({ ...init, hiddenPostIds: [] });
    await syncInitData();
    expect(getSession()?.hiddenPostIds).toEqual(new Set());
    const delayed = await syncInitData(undefined, undefined, true);
    await batchEffects('test:lateHide', (ctx) =>
      handleChannelsUpdate({ type: 'hidePost', postId: '4' }, ctx)
    );
    await delayed();
    expect(getSession()?.hiddenPostIds).toEqual(new Set(['4']));
    const write = await syncInitData(undefined, undefined, true);
    updateInitializedClient(false);
    await write();
    expect(getSession()?.hiddenPostIds).toBeUndefined();
  } finally {
    fetch.mockRestore();
    updateSession(null);
  }
});

test('ensureDmInviteChannel inserts a pending single-DM invite from backend invites', async () => {
  setScryOutputs([[], ['~sampel-palnet']]);

  const result = await ensureDmInviteChannel({
    channelId: '~sampel-palnet',
  });

  expect(result).toEqual({ found: true, state: 'pending-invite' });
  const channel = await db.getChannel({ id: '~sampel-palnet' });
  expect(channel?.type).toBe('dm');
  expect(channel?.isDmInvite).toBe(true);
  expect(channel?.contactId).toBe('~sampel-palnet');
});

test('ensureDmInviteChannel refreshes the target as a regular DM from backend DMs', async () => {
  await db.insertChannels([dmChannel('~sampel-palnet', true)]);
  setScryOutputs([['~sampel-palnet'], []]);

  const result = await ensureDmInviteChannel({
    channelId: '~sampel-palnet',
  });

  expect(result).toEqual({ found: true, state: 'regular-dm' });
  const channel = await db.getChannel({ id: '~sampel-palnet' });
  expect(channel?.type).toBe('dm');
  expect(channel?.isDmInvite).toBe(false);
  expect(channel?.contactId).toBe('~sampel-palnet');
});

test('ensureDmInviteChannel deletes the target when a local invite is stale', async () => {
  await db.insertChannels([
    dmChannel('~sampel-palnet', true),
    {
      ...dmChannel('~wicdev-wisryt', true),
      title: 'Unrelated request',
    },
  ]);
  setScryOutputs([[], []]);

  const result = await ensureDmInviteChannel({
    channelId: '~sampel-palnet',
  });

  expect(result).toEqual({ found: false, state: 'missing' });
  expect(await db.getChannel({ id: '~sampel-palnet' })).toBeNull();

  const unrelated = await db.getChannel({ id: '~wicdev-wisryt' });
  expect(unrelated?.isDmInvite).toBe(true);
  expect(unrelated?.title).toBe('Unrelated request');
});

test('ensureDmInviteChannel returns missing without deleting a non-invite local channel', async () => {
  await db.insertChannels([dmChannel('~sampel-palnet', false)]);
  setScryOutputs([[], []]);

  const result = await ensureDmInviteChannel({
    channelId: '~sampel-palnet',
  });

  expect(result).toEqual({ found: false, state: 'missing' });
  const channel = await db.getChannel({ id: '~sampel-palnet' });
  expect(channel?.isDmInvite).toBe(false);
});

// the %chat-dm-status fact is the only live signal for a dm this client
// didn't start (e.g. the reciprocal dm %grouper creates when someone redeems
// our personal invite): posts alone never create the channel row
test('handleDmStatus keeps the channel row in step with the backend dm set', async () => {
  // on the wire the writ fact precedes the status fact, so the post is
  // already in the db when the row gets created
  await db.insertChannelPosts({
    posts: [
      {
        id: 'first-post',
        type: 'chat',
        channelId: '~sampel-palnet',
        authorId: '~sampel-palnet',
        sentAt: 1700000000000,
        receivedAt: 1700000000000,
        sequenceNum: 1,
        content: JSON.stringify([{ inline: ['hi'] }]),
        syncedAt: 1700000000000,
      } as unknown as db.Post,
    ],
  });
  expect(await db.getChannel({ id: '~sampel-palnet' })).toBeNull();

  // a dm we started, not yet accepted, is a regular dm on our side
  await handleDmStatus('~sampel-palnet', 'inviting');
  let channel = await db.getChannel({ id: '~sampel-palnet' });
  expect(channel?.type).toBe('dm');
  expect(channel?.isDmInvite).toBe(false);
  expect(channel?.contactId).toBe('~sampel-palnet');
  // and the chat list has something to sort and preview
  expect(channel?.lastPostId).toBe('first-post');
  expect(channel?.lastPostAt).toBe(1700000000000);

  // a pending invite to us shows as an invite until we accept
  await handleDmStatus('~wicdev-wisryt', 'invited');
  channel = await db.getChannel({ id: '~wicdev-wisryt' });
  expect(channel?.isDmInvite).toBe(true);
  await handleDmStatus('~wicdev-wisryt', 'done');
  channel = await db.getChannel({ id: '~wicdev-wisryt' });
  expect(channel?.isDmInvite).toBe(false);

  // accepting elsewhere must not wipe what we already know about the dm
  await db.insertChannelPosts({
    posts: [
      {
        id: 'kept-post',
        type: 'chat',
        channelId: '~wicdev-wisryt',
        authorId: '~wicdev-wisryt',
        sentAt: 1700000000000,
        receivedAt: 1700000000000,
        sequenceNum: 1,
        content: JSON.stringify([{ inline: ['hi'] }]),
        syncedAt: 1700000000000,
      } as unknown as db.Post,
    ],
  });
  await handleDmStatus('~wicdev-wisryt', 'done');
  channel = await db.getChannel({ id: '~wicdev-wisryt' });
  expect(channel?.lastPostId).toBe('kept-post');

  // gone (declined or left) and archived both drop out of the dm list
  await handleDmStatus('~sampel-palnet', null);
  expect(await db.getChannel({ id: '~sampel-palnet' })).toBeNull();
  await handleDmStatus('~wicdev-wisryt', 'archive');
  expect(await db.getChannel({ id: '~wicdev-wisryt' })).toBeNull();
});

// TLON-6252: a dm delete removes the row outright, so the preview has to
// move back to the previous message instead of pointing at nothing
test('a dm delete event repoints the preview to the previous message', async () => {
  await db.insertChannels([dmChannel('~sampel-palnet', false)]);
  const channel = (await db.getChannel({ id: '~sampel-palnet' }))!;
  const [previous, head] = ['previous', 'head'].map((text, i) =>
    db.buildPost({
      authorId: '~sampel-palnet',
      author: null,
      channel,
      sequenceNum: i + 1,
      content: [{ inline: [text] }],
      deliveryStatus: 'sent',
    })
  );
  await db.insertChannelPosts({ posts: [previous] });
  await db.insertChannelPosts({ posts: [head] });

  await batchEffects('test:dmDelete', (ctx) =>
    handleChatUpdate(
      { type: 'deletePost', postId: head.id, channelId: channel.id },
      ctx
    )
  );

  const after = await db.getChannel({ id: channel.id });
  expect(after?.lastPostId).toBe(previous.id);
  expect(after?.lastPostAt).toBe(previous.receivedAt);
});

test('a DM deletion evicts the message and its replies from the open search preview', async () => {
  const key = ['searchPreview', api.getCurrentUserId()];
  const channelId = '~sampel-palnet';
  const post = { id: 'head', channelId, parentId: null, snippet: 'deleted' };
  const reply = { ...post, parentId: post.id, id: 'reply' };
  const sibling = { ...reply, id: 'sibling' };
  const other = { ...post, channelId: '~ten' };
  queryClient.setQueryData(key, [post, reply, sibling, other]);
  const remove = (postId: string) =>
    batchEffects('test:deleteSearchPreview', (ctx) =>
      handleChatUpdate({ type: 'deletePost', postId, channelId }, ctx)
    );
  try {
    await remove(reply.id);
    expect(queryClient.getQueryData(key)).toEqual([post, sibling, other]);
    await remove(post.id);
    expect(queryClient.getQueryData(key)).toEqual([other]);
  } finally {
    queryClient.removeQueries({ queryKey: key });
  }
});

test('a DM deletion discards a search preview already in flight', async () => {
  const key = ['searchPreview', api.getCurrentUserId()];
  const channelId = '~sampel-palnet';
  const pending = Promise.withResolvers<{ id: string; channelId: string }[]>();
  const request = queryClient
    .fetchQuery({
      queryKey: key,
      queryFn: () => pending.promise,
    })
    .catch(() => undefined);
  try {
    await batchEffects('test:deleteDuringPreview', (ctx) =>
      handleChatUpdate({ type: 'deletePost', postId: 'head', channelId }, ctx)
    );
    pending.resolve([{ id: 'head', channelId }]);
    await request;
    expect(queryClient.getQueryData(key)).toBeUndefined();
  } finally {
    queryClient.removeQueries({ queryKey: key });
  }
});

// the backend's dm list is authoritative: a dm left, declined, or archived
// from another client while this one had no live channel is only ever
// noticed by the next full snapshot
test('syncInitData drops dms the backend no longer lists', async () => {
  await db.insertChannels([
    dmChannel('~stale-dm', false),
    dmChannel('~draft-dm', false),
  ]);
  // a dm we just started locally isn't on the backend until its first
  // message lands, so an unsent post keeps the row
  await db.insertChannelPosts({
    posts: [
      {
        id: 'draft',
        type: 'chat',
        channelId: '~draft-dm',
        authorId: '~zod',
        sentAt: Date.now(),
        receivedAt: Date.now(),
        sequenceNum: 0,
        content: JSON.stringify([{ inline: ['first message'] }]),
        deliveryStatus: 'pending',
        syncedAt: Date.now(),
      } as unknown as db.Post,
    ],
  });

  setScryOutput(rawGroupsInitData);
  await syncInitData();

  expect(await db.getChannel({ id: '~stale-dm' })).toBeNull();
  expect((await db.getChannel({ id: '~draft-dm' }))?.type).toBe('dm');
  const kept = await getClient()
    ?.select({ count: $.count() })
    .from(db.schema.channels)
    .where($.eq(db.schema.channels.type, 'dm'));
  expect(kept?.[0].count).toEqual(groupsInitData.chat.dms.length + 1);
});

// the two ways a row can look absent from a snapshot without being gone on
// the backend: it was created locally and not sent yet, or a live fact
// inserted it while the snapshot fetch was in flight
test('deleteAbsentDmChannels leaves unconfirmed and newly arrived dms alone', async () => {
  await db.insertChannels([
    dmChannel('~stale-dm', false),
    { ...dmChannel('~pending-dm', false), isPendingChannel: true },
  ]);
  // the pending row is never a candidate: the server has never seen it
  const candidateIds = await db.getDmChannelIds();
  expect(candidateIds).toEqual(['~stale-dm']);
  // ...and while the snapshot is in flight its first message goes out, so by
  // the time we reconcile it looks like any other confirmed dm
  await db.updateChannel({ id: '~pending-dm', isPendingChannel: false });
  await db.insertChannelPosts({
    posts: [
      {
        id: 'first-sent',
        type: 'chat',
        channelId: '~pending-dm',
        authorId: '~zod',
        sentAt: Date.now(),
        receivedAt: Date.now(),
        sequenceNum: 1,
        content: JSON.stringify([{ inline: ['hello'] }]),
        deliveryStatus: 'sent',
        syncedAt: Date.now(),
      } as unknown as db.Post,
    ],
  });
  // arrives (via a status fact) after the snapshot was requested
  await db.insertChannels([dmChannel('~arrived-dm', false)]);

  const deleted = await db.deleteAbsentDmChannels({
    keepIds: [],
    candidateIds,
  });

  expect(deleted).toEqual(['~stale-dm']);
  expect(await db.getChannel({ id: '~stale-dm' })).toBeNull();
  expect((await db.getChannel({ id: '~pending-dm' }))?.type).toBe('dm');
  expect((await db.getChannel({ id: '~arrived-dm' }))?.type).toBe('dm');
});

// syncDms composes three scries that aren't a consistent snapshot, so it must
// never delete: a dm accepted between `/dm` and `/dm/invited` returning would
// be in neither list
test('syncDms is insert-only', async () => {
  await db.insertChannels([
    dmChannel('~sampel-palnet', false),
    dmChannel('~stale-dm', true),
  ]);
  setScryOutputs([['~sampel-palnet'], {}, []]);

  await syncDms();

  expect((await db.getChannel({ id: '~stale-dm' }))?.type).toBe('dm');
  expect((await db.getChannel({ id: '~sampel-palnet' }))?.type).toBe('dm');
});

const groupId = '~solfer-magfed/test-group';
const channelId = 'chat/~solfer-magfed/test-channel';

const testGroupData: db.Group = {
  ...toClientGroup(
    groupId,
    Object.values(rawGroupsData)[0] as unknown as UrbitGroup,
    true
  ),
  navSections: [
    {
      id: 'abc',
      sectionId: `${groupId}-abc`,
      groupId,
      channels: [{ channelIndex: 0, channelId, groupNavSectionId: 'abc' }],
    },
  ],
  channels: [{ id: channelId, groupId, type: 'chat' }],
};

// test('sync posts', async () => {
//   const channelId = 'chat/~solfer-magfed/test-channel';
//   setScryOutputs([rawNewestPostData, rawAfterNewestPostData]);
//   await db.insertChannels([{ id: channelId, type: 'chat' }]);
//   await syncPosts({
//     channelId,
//     count: 1,
//     cursor: 'x',
//     mode: 'older',
//   });
//   await syncPosts({
//     channelId,
//     count: 1,
//     cursor: 'x',
//     mode: 'older',
//   });
//   const posts = await db.getChannelPosts({
//     channelId,
//     count: 100,
//     mode: 'newest',
//   });
//   expect(posts.length).toEqual(11);
// });

// test('deletes removed posts', async () => {
//   await db.insertGroups({ groups: [testGroupData] });
//   const insertedChannel = await db.getChannel({ id: channelId });
//   expect(insertedChannel).toBeTruthy();
//   const deletedPosts = Object.fromEntries(
//     Object.entries(rawChannelPostsData.posts).map(([id, _post]) => [
//       id,
//       { ..._post, type: 'tombstone' },
//     ])
//   );
//   const deleteResponse = { ...rawChannelPostsData, posts: deletedPosts };
//   setScryOutput(deleteResponse as PagedPosts);
//   await syncPosts({ channelId, mode: 'newest' });
//   const posts = await db.getPosts();
//   expect(posts.length).toEqual(0);
// });

test('syncs init data', async () => {
  setInitSyncScryOutputs({ init: groupsInitData });
  await syncInitData();
  const groups = await db.getGroups({});
  expect(groups.length).toEqual(Object.values(groupsInitData.groups).length);
  const pins = await db.getPinnedItems();
  expect(pins.length).toEqual(groupsInitData.pins.length);
  const dmsAndClubs = await getClient()
    ?.select({ count: $.count() })
    .from(db.schema.channels)
    .where(
      $.or(
        $.eq(db.schema.channels.type, 'dm'),
        $.eq(db.schema.channels.type, 'groupDm')
      )
    );
  expect(dmsAndClubs?.[0].count).toEqual(
    groupsInitData.chat.dms.length +
      Object.keys(groupsInitData.chat.clubs).length
  );
});

test('syncs last posts', async () => {
  setInitSyncScryOutputs({ init: groupsInitData2, heads: headsData });
  await syncInitData();
  await syncLatestPosts();
  const chats = await db.getChats({});
  const NUM_EMPTY_TEST_GROUPS = 6;
  // now that channels are included by default, we need to account for them
  const NUM_EMPTY_TEST_CHANNELS = 8;
  console.log('unpinned chats', chats.unpinned.length);
  console.log(
    'unpinned chats types',
    chats.unpinned.map((c) => [
      c.type,
      'channel' in c ? c.channel?.type : undefined,
    ])
  );
  const chatsWithLatestPosts = chats.unpinned.filter((c) => {
    const should = c.type === 'channel' ? c.channel.lastPost : c.group.lastPost;
    console.log(Boolean(should), c.id);
    return should;
  });
  expect(chatsWithLatestPosts.length).toEqual(
    chats.unpinned.length - (NUM_EMPTY_TEST_GROUPS + NUM_EMPTY_TEST_CHANNELS)
  );
});

test('init data repairs latest posts that arrived before channel rows', async () => {
  const client = getClient();
  if (!client) throw new Error('test db not initialized');

  await db.headsSyncedAt.resetValue();
  setInitSyncScryOutputs({ init: groupsInitData2, heads: headsData });

  await syncLatestPosts();
  await syncInitData();

  const missingAfterInit = await client
    .select({ count: $.countDistinct(db.schema.channels.id) })
    .from(db.schema.channels)
    .innerJoin(
      db.schema.posts,
      $.eq(db.schema.posts.channelId, db.schema.channels.id)
    )
    .where(
      $.and(
        $.isNull(db.schema.channels.lastPostId),
        $.ne(db.schema.posts.type, 'reply'),
        $.or(
          $.isNull(db.schema.posts.isDeleted),
          $.eq(db.schema.posts.isDeleted, false)
        )
      )
    );
  expect(missingAfterInit[0].count).toBe(0);
});

test('syncs thread posts', async () => {
  setScryOutput(channelPostWithRepliesData);
  await db.insertChannels([{ id: channelId, type: 'chat' }]);
  await syncThreadPosts({
    postId: channelPostWithRepliesData.seal.id,
    authorId: channelPostWithRepliesData.essay.author as string,
    channelId,
  });
  const posts = await db.getPosts();
  expect(posts.length).toEqual(
    Object.keys(channelPostWithRepliesData.seal.replies).length + 1
  );
});

test.each([
  ['DM', '~pinser-botter-podfyl-parseb'],
  ['group DM', '0v4.00000.qd4mk.d4htu.er4b8.eao21'],
])('syncUpdatedPosts skips %s before queueing', async (_label, channelId) => {
  const enqueue = vi.spyOn(syncQueue, 'add');
  vi.mocked(scry).mockClear();
  try {
    await expect(
      syncUpdatedPosts(
        {
          channelId,
          startCursor: '1',
          endCursor: '2',
          afterTime: new Date(0),
        },
        { priority: 4 }
      )
    ).resolves.toBeUndefined();

    expect(enqueue).not.toHaveBeenCalled();
    expect(scry).not.toHaveBeenCalled();
    expect(await db.getPosts()).toEqual([]);
  } finally {
    enqueue.mockRestore();
  }
});

test('syncUpdatedPosts fetches and persists changed group-channel posts', async () => {
  await db.insertChannels([{ id: channelId, type: 'chat' }]);
  vi.mocked(scry).mockClear();
  setScryOutput(rawChannelPostsData);

  const response = await syncUpdatedPosts({
    channelId,
    startCursor: '1',
    endCursor: '2',
    afterTime: new Date(0),
  });

  expect(scry).toHaveBeenCalledOnce();
  expect(scry).toHaveBeenCalledWith({
    app: 'channels',
    path: `/v4/${channelId}/posts/changes/1/2/~1970.1.1`,
  });
  expect(response?.posts.length).toBeGreaterThan(0);
  const savedPosts = await db.getPosts();
  expect(savedPosts.map((post) => post.id).sort()).toEqual(
    response?.posts
      .flatMap((post) => [post, ...(post.replies ?? [])])
      .map((post) => post.id)
      .sort()
  );
  expect(savedPosts.every((post) => post.channelId === channelId)).toBe(true);
});

test('syncs groups, decoding structured description payloads', async () => {
  const groupId = '~fabled-faster/new-york';
  const groupWithScdp = pick(groupsData, groupId);
  const channelId = 'chat/~tormut-bolpub/nyc-housing-7361';
  const channel = groupWithScdp['~fabled-faster/new-york'].channels[channelId];
  const descriptionText = 'cheers';
  const channelContentConfiguration = {
    draftInput: { id: DraftInputId.chat },
    defaultPostContentRenderer: { id: PostContentRendererId.notebook },
    defaultPostCollectionRenderer: { id: CollectionRendererId.gallery },
  };
  channel.meta.description = StructuredChannelDescriptionPayload.encode({
    description: descriptionText,
    channelContentConfiguration,
  })!;
  setScryOutput(groupsData);
  await syncGroups();
  const pins = Object.keys(groupsData).slice(0, 3);
  setScryOutput(pins);
  await syncPinnedItems();
  const channelFromDb = await db.getChannel({ id: channelId });
  expect(channelFromDb).toBeTruthy();
  expect(channelFromDb!.description).toEqual(descriptionText);
  expect(channelFromDb!.contentConfiguration).toMatchObject(
    channelContentConfiguration
  );
});

// Desk compatibility gate: startup probes the ship's %groups version before it
// touches any path an old desk can't serve.
describe('desk compatibility gate', () => {
  // Anything that gets past the gate runs the whole of sync start, including
  // the init-data writes, which take longer than the default per-test budget.
  // The gated cases are fast, but they get the same budget so a regression
  // that lets sync through fails on an assertion rather than on the clock.
  const FULL_SYNC_TIMEOUT = 30_000;
  const PROBE_TIMEOUT = 10 * 1000;
  const pikesData = { groups: { hash: '0v1.abc', sync: { ship: '~zod' } } };

  let reportedDeskVersion: string | null = MIN_GROUPS_VERSION;
  let probeError: Error | null = null;
  let pikesError: Error | null = null;
  let pikesHangs = false;
  let heldProbe: { wait: Promise<void>; release: () => void } | null = null;
  let scryCalls: { app: string; path: string; timeout?: number }[] = [];
  type SetValueSpy<
    T extends { setValue: (...args: never[]) => Promise<void> },
  > = MockInstance<Parameters<T['setValue']>, Promise<void>>;
  let setAppInfo: SetValueSpy<typeof db.appInfo>;
  let setDidSyncInitialPosts: SetValueSpy<typeof db.didSyncInitialPosts>;
  let setUserHasCompletedFirstSync: SetValueSpy<
    typeof db.userHasCompletedFirstSync
  >;

  const scryPaths = () => scryCalls.map(({ app, path }) => `${app}${path}`);
  const didScry = (fragment: string) =>
    scryPaths().some((path) => path.includes(fragment));
  const probeCount = () =>
    scryCalls.filter(({ path }) => path === '/kiln/pikes').length;
  const bucketsSubscribeCalls = () =>
    vi.mocked(subscribe).mock.calls.filter(([{ app }]) => app === 'buckets');
  const bucketsSubscribeCount = () => bucketsSubscribeCalls().length;

  // Lets a test keep the probe in flight while it does something else (log out,
  // let the timeout fire) and then decide what a late answer does.
  const holdProbe = () => {
    let release = () => {};
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    const gate = { wait, release };
    heldProbe = gate;
    return () => {
      if (heldProbe === gate) {
        heldProbe = null;
      }
      release();
    };
  };

  // What useHandleLogout does: drops the client, clears the session, releases
  // the sync lock. updateInitializedClient is the lifecycle call underneath
  // clientActions' configureClient/removeClient.
  const logOut = () => {
    updateInitializedClient(false);
    updateSession(null);
    clearSyncStartLock();
  };
  const logIn = (userId = DEFAULT_USER_ID) => {
    urbitMockState.currentUserId = userId;
    updateInitializedClient(true);
  };

  const installScryMock = () => {
    vi.mocked(scry).mockImplementation((async (args: {
      app: string;
      path: string;
      timeout?: number;
    }) => {
      scryCalls.push(args);
      const { app, path } = args;
      const isProbePath =
        (app === 'hood' && path === '/kiln/pikes') ||
        (app === 'docket' && path === '/charges');
      if (isProbePath) {
        // Captured synchronously: a second probe gets its own gate, and this
        // one keeps waiting on the gate it was issued under.
        const gate = heldProbe;
        if (gate) {
          await gate.wait;
        }
        if (probeError) {
          throw probeError;
        }
        if (app === 'hood' && pikesError) {
          throw pikesError;
        }
        if (app === 'hood' && pikesHangs) {
          // Mirrors the client: the timeout it was given is the only thing
          // that ends a hung scry.
          return new Promise((_resolve, reject) => {
            if (args.timeout != null) {
              setTimeout(
                () => reject(new Error('pikes timed out')),
                args.timeout
              );
            }
          });
        }
        if (app === 'hood') {
          return pikesData;
        }
        return {
          initial:
            reportedDeskVersion === null
              ? {}
              : { groups: { version: reportedDeskVersion } },
        };
      }
      if (app === 'groups-ui' && /^\/v1[01]\/init$/.test(path)) {
        return groupsInitData;
      }
      if (app === 'groups-ui' && path.includes('/changes/')) {
        return {
          groups: {},
          channels: {},
          chat: {},
          contacts: {},
          activity: {},
        };
      }
      if (app === 'groups-ui' && path.startsWith('/v4/heads')) {
        return headsData;
      }
      if (app === 'groups-ui' && path.startsWith('/v6/init-posts/')) {
        return { channels: {}, chat: {} };
      }
      // The remaining paths are incidental to the gate, but the ones whose
      // sync contexts set retry: true cost seconds of backoff if they throw,
      // so hand them an empty-but-valid response.
      if (app === 'contacts') {
        return {};
      }
      if (app === 'groups-ui' && path === '/suggested-contacts') {
        return [];
      }
      if (app === 'activity' && path.includes('/feed/init/')) {
        return { all: [], mentions: [], replies: [], summaries: {} };
      }
      return undefined;
    }) as unknown as typeof scry);
  };

  afterAll(() => {
    updateSession(null);
    clearSyncStartLock();
  });

  beforeEach(() => {
    reportedDeskVersion = MIN_GROUPS_VERSION;
    probeError = null;
    pikesError = null;
    pikesHangs = false;
    heldProbe = null;
    scryCalls = [];
    updateSession(null);
    clearSyncStartLock();
    // Without a live client the lifetime token never changes, and the guards
    // that depend on it would go untested.
    logIn();
    // What removing the client resets it to, so a Buckets desk seen by an
    // earlier test can't leave this one's subscriptions already decided.
    api.setDeskSupportsBuckets(false);
    vi.mocked(subscribe).mockClear();
    // The shared storage mock discards writes, so reads always come back as
    // the default: assert on the writes instead.
    setAppInfo = vi.spyOn(db.appInfo, 'setValue');
    setDidSyncInitialPosts = vi.spyOn(db.didSyncInitialPosts, 'setValue');
    setUserHasCompletedFirstSync = vi.spyOn(
      db.userHasCompletedFirstSync,
      'setValue'
    );
    // Sync start ends by making sure the user has an invite link. Without one
    // cached it creates one through a retry that fails here, which costs every
    // start seven seconds and put the four-start cases at the timeout.
    vi.spyOn(db.personalInviteLink, 'getValue').mockResolvedValue(
      'https://join.tlon.io/0v1.abc'
    );
    installScryMock();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test.each(['fresh', 'stalled', 'returning'] as const)(
    'applies the startup head start for a %s cursor',
    async (cursor) => {
      vi.useFakeTimers();
      let release!: () => void;
      const hold = new Promise<null>((resolve) => {
        release = () => resolve(null);
      });
      const readCursor = vi
        .spyOn(db.changesSyncedAt, 'getValue')
        .mockImplementationOnce(() =>
          cursor === 'stalled'
            ? hold
            : Promise.resolve(
                cursor === 'returning' ? Date.now() - 60000 : null
              )
        );
      const queued = vi.spyOn(syncQueue, 'add');
      const started = syncStart();
      try {
        await vi.advanceTimersByTimeAsync(0);
        expect(readCursor).toHaveBeenCalled();
        const labels = () => queued.mock.calls.map(([label]) => label);
        if (cursor !== 'fresh') {
          await vi.advanceTimersByTimeAsync(999);
          expect(labels()).not.toContain('init');
          await vi.advanceTimersByTimeAsync(1);
          expect(labels()).toContain('init');
        } else {
          expect(labels()).toContain('latestChanges');
          expect(labels()).toContain('init');
          expect(labels().indexOf('latestChanges')).toBeLessThan(
            labels().indexOf('init')
          );
        }
      } finally {
        release();
        vi.useRealTimers();
        await started;
        expect(
          queued.mock.calls.filter(([name]) => name === 'latestPosts')
        ).toHaveLength(1);
      }
    },
    FULL_SYNC_TIMEOUT
  );

  test('a failed cursor read does not block startup', async () => {
    vi.spyOn(db.changesSyncedAt, 'getValue').mockRejectedValueOnce(
      new Error('storage unavailable')
    );
    await expect(syncStart()).resolves.toBe('ok');
    expect(didScry('/heads/')).toBe(true);
    expect(didScry('/init')).toBe(true);
  });

  test(
    'gates startup when the ship reports an outdated desk',
    async () => {
      reportedDeskVersion = '12.1.0';

      // Reported, not left for the caller to reconstruct from the session.
      await expect(syncStart()).resolves.toBe('gated');

      expect(getSession()?.deskCompat).toEqual({
        status: 'incompatible',
        current: '12.1.0',
        minimum: MIN_GROUPS_VERSION,
        subscribed: false,
      });
      // Nothing an old desk would reject was attempted.
      expect(didScry('/v10/init')).toBe(false);
      expect(vi.mocked(subscribe)).not.toHaveBeenCalled();
      expect(setDidSyncInitialPosts).not.toHaveBeenCalled();
      expect(setUserHasCompletedFirstSync).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a failing pikes scry does not fail the gate open',
    async () => {
      // The pike is only diagnostics; the charge carries the version the gate
      // reads, so losing the pike must not discard a definitive verdict.
      reportedDeskVersion = '12.1.0';
      pikesError = new Error('pikes unavailable');

      await syncStart();

      expect(getSession()?.deskCompat).toMatchObject({
        status: 'incompatible',
        current: '12.1.0',
      });
      expect(didScry('/v10/init')).toBe(false);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'gates on the charge even when the pike scry hangs',
    async () => {
      // The pike is bounded well inside the probe's own deadline, so a hung
      // one can't hold the version past the point where startup gives up and
      // fails open.
      reportedDeskVersion = '12.1.0';
      pikesHangs = true;
      vi.useFakeTimers();
      try {
        const started = syncStart();
        let finished = false;
        void started.then(() => {
          finished = true;
        });

        await vi.advanceTimersByTimeAsync(PROBE_TIMEOUT / 2);

        expect(getSession()?.deskCompat).toMatchObject({
          status: 'incompatible',
          current: '12.1.0',
        });
        expect(finished).toBe(true);
        expect(didScry('/v10/init')).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'leaves the fetched version driving the activity endpoints',
    async () => {
      // The shared storage mock discards writes, so give this case working
      // storage: what's under test is that the write lands before
      // syncReactionSupport re-derives the same flags from it.
      let persisted: Awaited<ReturnType<typeof db.appInfo.getValue>> = null;
      setAppInfo.mockImplementation(async (value) => {
        // Real storage settles on a later tick; an instant stub would hide
        // whether the write is actually awaited.
        await new Promise((resolve) => setTimeout(resolve, 0));
        persisted = value as typeof persisted;
      });
      vi.spyOn(db.appInfo, 'getValue').mockImplementation(
        async () => persisted
      );

      await syncStart();

      expect(persisted).toMatchObject({ groupsVersion: MIN_GROUPS_VERSION });
      // v5 is the pre-reaction feed: asking for it would mean the capability
      // flags had been re-derived from a value that wasn't written yet.
      expect(didScry('/v5/feed/init/')).toBe(false);
      expect(didScry('/v7/feed/init/')).toBe(true);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a desk that serves Buckets gets /v11/init',
    async () => {
      reportedDeskVersion = '12.3.0';
      await syncStart();
      expect(didScry('/v11/init')).toBe(true);
      expect(didScry('/v10/init')).toBe(false);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'an unwritable version still drives the activity endpoints',
    async () => {
      // Storage is broken and what's already there is older than the ship, so
      // re-deriving the flags from it would drop us to legacy endpoints.
      setAppInfo.mockRejectedValue(new Error('storage unavailable'));
      vi.spyOn(db.appInfo, 'getValue').mockImplementation(async () => ({
        groupsVersion: '11.0.0',
        groupsHash: 'n/a',
        groupsSyncNode: 'n/a',
      }));

      await syncStart();

      expect(didScry('/v5/feed/init/')).toBe(false);
      expect(didScry('/v7/feed/init/')).toBe(true);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'gates on a version it could not persist',
    async () => {
      reportedDeskVersion = '12.1.0';
      setAppInfo.mockRejectedValue(new Error('storage unavailable'));

      await syncStart();

      // The write is best effort; the version it carried still decides.
      expect(setAppInfo).toHaveBeenCalled();
      expect(getSession()?.deskCompat).toMatchObject({
        status: 'incompatible',
        current: '12.1.0',
      });
      expect(didScry('/v10/init')).toBe(false);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'has no verdict before the probe reports, and a clean one after',
    async () => {
      // 'undefined' is "not probed yet", which the shells must not read as
      // compatible: the overlay they mount talks to the desk immediately.
      expect(getSession()?.deskCompat).toBeUndefined();

      const release = holdProbe();
      const started = syncStart();
      await vi.waitFor(() => expect(probeCount()).toBe(1));
      expect(getSession()?.deskCompat).toEqual({
        status: 'probing',
        current: null,
        minimum: MIN_GROUPS_VERSION,
        subscribed: false,
      });

      release();
      await expect(started).resolves.toBe('ok');

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a retry whose probe fails keeps the notice',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();
      const gated = getSession()?.deskCompat;

      probeError = new Error('network down');
      const onRecovered = vi.fn();
      await retryDeskCompatibility({ onRecovered });

      // Nothing was learned, so the version we did observe still stands —
      // failing open here would swap a useful notice for a broken app.
      expect(getSession()?.deskCompat).toEqual(gated);
      expect(didScry('/v10/init')).toBe(false);
      expect(onRecovered).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a retry whose probe times out keeps the notice',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();
      const gated = getSession()?.deskCompat;

      const release = holdProbe();
      vi.useFakeTimers();
      try {
        const onRecovered = vi.fn();
        const retrying = retryDeskCompatibility({ onRecovered });
        let finished = false;
        void retrying.then(() => {
          finished = true;
        });

        await vi.advanceTimersByTimeAsync(PROBE_TIMEOUT + 1);
        for (let i = 0; i < 30 && !finished; i++) {
          await vi.advanceTimersByTimeAsync(1000);
        }
        expect(finished).toBe(true);

        expect(getSession()?.deskCompat).toEqual(gated);
        expect(didScry('/v10/init')).toBe(false);
        expect(onRecovered).not.toHaveBeenCalled();

        release();
        await vi.advanceTimersByTimeAsync(1000);
      } finally {
        vi.useRealTimers();
      }
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'probes with a bounded timeout and no retries',
    async () => {
      reportedDeskVersion = '12.1.0';

      await syncStart();

      const probeCalls = scryCalls.filter(
        ({ app }) => app === 'hood' || app === 'docket'
      );
      expect(probeCalls).toHaveLength(2);
      // The charge carries the version the gate reads, so it gets the whole
      // budget; the pike is diagnostics and gets a much shorter one, so it
      // can't hold the pair past the gate's own deadline.
      const charges = probeCalls.find(({ app }) => app === 'docket');
      const pikes = probeCalls.find(({ app }) => app === 'hood');
      expect(charges?.timeout).toBe(PROBE_TIMEOUT);
      expect(pikes?.timeout).toBeLessThan(PROBE_TIMEOUT);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'releases the sync lock, so a later start probes again',
    async () => {
      reportedDeskVersion = '12.1.0';

      await syncStart();
      expect(probeCount()).toBe(1);

      await syncStart();
      expect(probeCount()).toBe(2);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'concurrent cold starts share one probe',
    async () => {
      reportedDeskVersion = '12.1.0';

      const [first, second] = await Promise.all([syncStart(), syncStart()]);

      expect(probeCount()).toBe(1);
      // The second call took the lock's word for it and did nothing — which is
      // not the same thing as finding the desk outdated itself.
      expect(first).toBe('gated');
      expect(second).toBe('busy');
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a second cold start in the same login does not re-subscribe',
    async () => {
      // What a remount looks like: the previous mount's subscriptions are
      // still live, and a second set on top of them doubles every event.
      // Note the lens backfill fails under this mock (no %steward fixture),
      // which must not count as a failed subscribe.
      await syncStart();
      const afterFirst = vi.mocked(subscribe).mock.calls.length;
      expect(afterFirst).toBeGreaterThan(0);

      await syncStart();

      expect(vi.mocked(subscribe).mock.calls.length).toBe(afterFirst);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a failed high-priority subscribe leaves the next start to retry',
    async () => {
      vi.mocked(subscribe).mockImplementation((async (endpoint: {
        app: string;
      }) => {
        // Presence is the high-priority subscribe whose rejection actually
        // propagates; the others are fire-and-forget by design.
        if (endpoint.app === 'presence') {
          throw new Error('subscribe failed');
        }
        return 1;
      }) as unknown as typeof subscribe);

      await syncStart();
      const afterFirst = vi.mocked(subscribe).mock.calls.length;

      // The set that failed has to be registered again rather than being
      // treated as live for the rest of the session.
      await syncStart();

      expect(vi.mocked(subscribe).mock.calls.length).toBeGreaterThan(
        afterFirst
      );
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a failed write does not cost the next start its live subscriptions',
    async () => {
      // The high-priority subscriptions go up early in the batch, but the
      // writers that follow can throw into the batch's catch long afterwards.
      // What matters is whether the set is live, not whether everything else in
      // the batch finished — otherwise a remount in the same login registers a
      // second set on top of the one still running and doubles every event.
      const insertGroups = vi
        .spyOn(db, 'insertGroups')
        .mockRejectedValueOnce(new Error('db gone'));

      await syncStart();
      expect(insertGroups).toHaveBeenCalled();
      const afterFirst = vi.mocked(subscribe).mock.calls.length;
      expect(afterFirst).toBeGreaterThan(0);

      await syncStart();

      expect(vi.mocked(subscribe).mock.calls.length).toBe(afterFirst);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a failed low-priority subscribe leaves the next start to retry',
    async () => {
      vi.mocked(subscribe).mockImplementation((async (endpoint: {
        app: string;
      }) => {
        if (endpoint.app === 'activity') {
          throw new Error('subscribe failed');
        }
        return 1;
      }) as unknown as typeof subscribe);

      await syncStart();
      const afterFirst = vi.mocked(subscribe).mock.calls.length;

      await syncStart();

      expect(vi.mocked(subscribe).mock.calls.length).toBeGreaterThan(
        afterFirst
      );
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a new login subscribes again',
    async () => {
      await syncStart();
      const afterFirst = vi.mocked(subscribe).mock.calls.length;

      logOut();
      logIn();
      await syncStart();

      expect(vi.mocked(subscribe).mock.calls.length).toBeGreaterThan(
        afterFirst
      );
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a gated start subscribes once it recovers, and not again',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();
      // Nothing was registered while the gate was up, so the marker must not
      // claim otherwise.
      expect(vi.mocked(subscribe)).not.toHaveBeenCalled();

      reportedDeskVersion = MIN_GROUPS_VERSION;
      await retryDeskCompatibility();
      const afterRetry = vi.mocked(subscribe).mock.calls.length;
      expect(afterRetry).toBeGreaterThan(0);

      await syncStart();

      expect(vi.mocked(subscribe).mock.calls.length).toBe(afterRetry);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'recovers in place once the ship is updated, without a reload',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();
      expect(getSession()?.deskCompat?.status).toBe('incompatible');

      reportedDeskVersion = MIN_GROUPS_VERSION;
      const onRecovered = vi.fn();
      await retryDeskCompatibility({ onRecovered });

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
      expect(didScry('/v10/init')).toBe(true);
      expect(vi.mocked(subscribe)).toHaveBeenCalled();
      expect(getSession()?.phase).toBe('ready');
      // The shells' post-start work ran as a no-op while gated, so the retry has
      // to run it again.
      expect(onRecovered).toHaveBeenCalledTimes(1);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a retry that stays outdated keeps the notice and skips the follow-up',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();

      const onRecovered = vi.fn();
      await retryDeskCompatibility({ onRecovered });

      expect(getSession()?.deskCompat).toMatchObject({
        status: 'incompatible',
        current: '12.1.0',
      });
      expect(onRecovered).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a gated retry leaves its own verdict standing, not the one it started from',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();

      // A different outdated version, so the two ways the notice can end up
      // saying 'incompatible' are told apart: the probe's fresh verdict, or the
      // retry putting back the gate it was showing before. A retry that reached
      // the probe must never do the latter.
      reportedDeskVersion = '12.0.0';
      const onRecovered = vi.fn();
      await retryDeskCompatibility({ onRecovered });

      expect(getSession()?.deskCompat).toMatchObject({
        status: 'incompatible',
        current: '12.0.0',
      });
      expect(onRecovered).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a retry blocked by a sync already in flight restores the notice',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();

      // Another sync start holds the lock, so the retry's own start bails before
      // it can re-probe. The notice has to come back rather than stay disabled.
      const release = holdProbe();
      const inFlight = syncStart();
      const onRecovered = vi.fn();
      await retryDeskCompatibility({ onRecovered });

      expect(getSession()?.deskCompat).toMatchObject({
        status: 'incompatible',
        current: '12.1.0',
      });
      expect(onRecovered).not.toHaveBeenCalled();

      release();
      await inFlight;
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a gate during recovery retries as a recovery',
    async () => {
      reportedDeskVersion = '12.1.0';

      await syncStart(true);

      expect(getSession()?.deskCompat).toMatchObject({
        status: 'incompatible',
        subscribed: true,
      });

      reportedDeskVersion = MIN_GROUPS_VERSION;
      await retryDeskCompatibility();

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
      expect(didScry('/v10/init')).toBe(true);
      // alreadySubscribed was preserved, so the live subscriptions weren't
      // established on top of themselves.
      expect(vi.mocked(subscribe)).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a retry keeps the version it is showing while it re-probes',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();

      const release = holdProbe();
      const retrying = retryDeskCompatibility();
      await vi.waitFor(() =>
        expect(getSession()?.deskCompat?.status).toBe('probing')
      );

      // Not reset to a bare cold-start probe: the shell keeps the notice up
      // (its `current` is what tells it apart from a first-run probe).
      expect(getSession()?.deskCompat).toMatchObject({
        status: 'probing',
        current: '12.1.0',
        subscribed: false,
      });

      release();
      await retrying;
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'fails open when the probe itself fails',
    async () => {
      probeError = new Error('network down');

      await syncStart();

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
      expect(didScry('/v10/init')).toBe(true);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'records a transient probe failure as a breadcrumb, not an error',
    async () => {
      probeError = new Error(
        'HTTP request failed: fetch failed: FetchRequestCanceledException: Fetch request has been canceled (at Expo/NativeResponse.swift:63)'
      );
      const capture = vi.fn();
      useDebugStore.getState().initializeErrorLogger({ capture });

      try {
        await syncStart();
      } finally {
        useDebugStore.setState({ errorLogger: null });
      }

      expect(capture).not.toHaveBeenCalledWith(
        'app_error',
        expect.objectContaining({
          errorTitle: 'Desk compatibility probe failed',
        })
      );
      expect(
        useDebugStore
          .getState()
          .getBreadcrumbs()
          .some((crumb) => crumb.includes('Desk compatibility probe failed'))
      ).toBe(true);
      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
      expect(didScry('/v10/init')).toBe(true);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'reports a probe HTTP failure with its status',
    async () => {
      probeError = new Error('HTTP 403');
      const capture = vi.fn();
      useDebugStore.getState().initializeErrorLogger({ capture });

      try {
        await syncStart();
      } finally {
        useDebugStore.setState({ errorLogger: null });
      }

      expect(capture).toHaveBeenCalledWith(
        'app_error',
        expect.objectContaining({
          errorTitle: 'Desk compatibility probe failed',
          error: 'HTTP 403',
          status: 403,
        })
      );
      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'fails open when the ship reports no version at all',
    async () => {
      // A missing docket charge is reported as 'n/a' by getAppInfo.
      reportedDeskVersion = null;

      await syncStart();

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
      expect(didScry('/v10/init')).toBe(true);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'gives up on a hanging probe and lets a late answer change nothing',
    async () => {
      const release = holdProbe();
      vi.useFakeTimers();
      try {
        const started = syncStart();
        let finished = false;
        void started.then(() => {
          finished = true;
        });

        // The per-scry timeout lives inside the client; this is the ceiling on
        // the whole probe, reauth round trips included.
        await vi.advanceTimersByTimeAsync(PROBE_TIMEOUT + 1);
        expect(getSession()?.deskCompat).toEqual({ status: 'ok' });

        // Let the rest of a failed-open startup run to completion.
        for (let i = 0; i < 30 && !finished; i++) {
          await vi.advanceTimersByTimeAsync(1000);
        }
        expect(finished).toBe(true);
        expect(didScry('/v10/init')).toBe(true);
        expect(setAppInfo).not.toHaveBeenCalled();

        // The ship finally answers, with a version that would have gated. Too
        // late: startup already went ahead without it.
        reportedDeskVersion = '12.1.0';
        release();
        await vi.advanceTimersByTimeAsync(1000);

        expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
        expect(setAppInfo).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'releases the queue thread a hanging probe held, once it settles',
    async () => {
      const release = holdProbe();
      vi.useFakeTimers();
      try {
        const started = syncStart();
        let finished = false;
        void started.then(() => {
          finished = true;
        });

        await vi.advanceTimersByTimeAsync(PROBE_TIMEOUT + 1);
        for (let i = 0; i < 30 && !finished; i++) {
          await vi.advanceTimersByTimeAsync(1000);
        }
        expect(finished).toBe(true);

        // Startup gave up on it, but the probe is still running inside the
        // queue: Promise.race doesn't cancel the loser, so it keeps its worker
        // thread until the request itself settles.
        expect(syncQueue.activeThreads).toBeGreaterThan(0);

        release();
        await vi.advanceTimersByTimeAsync(1000);

        // Settling is what hands the thread back — which is why every scry,
        // including the one a 403 retries, has to be bounded.
        expect(syncQueue.activeThreads).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'drops a probe answer that arrives after logout',
    async () => {
      reportedDeskVersion = '12.1.0';
      const release = holdProbe();
      const started = syncStart();
      await vi.waitFor(() => expect(probeCount()).toBe(1));

      logOut();
      release();
      // Reported as abandoned rather than as a clean or gated start: there is
      // no verdict to act on, because there is no longer anyone to act for.
      await expect(started).resolves.toBe('abandoned');

      // Not just "no gate": startup must not resurrect the session it was
      // running for, either.
      expect(getSession()).toBeNull();
      // Suppressed at the same point as the capability flags, inside
      // syncAppInfo.
      expect(setAppInfo).not.toHaveBeenCalled();
      // Startup stopped rather than syncing on behalf of a logged-out session.
      expect(didScry('/v10/init')).toBe(false);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a probe answering after a re-login to the same ship changes nothing',
    async () => {
      reportedDeskVersion = '12.1.0';
      const releaseFirst = holdProbe();
      const first = syncStart();
      await vi.waitFor(() => expect(probeCount()).toBe(1));

      // Same ship, same session shape — only the client's lifetime differs.
      logOut();
      logIn();
      const releaseSecond = holdProbe();
      const second = syncStart();
      await vi.waitFor(() => expect(probeCount()).toBe(2));

      // The previous login's answer lands last, carrying a version that would
      // have gated this one.
      releaseFirst();
      await first;

      expect(setAppInfo).not.toHaveBeenCalled();
      expect(getSession()?.deskCompat).toEqual({
        status: 'probing',
        current: null,
        minimum: MIN_GROUPS_VERSION,
        subscribed: false,
      });

      // The live login's own probe is still the one that decides.
      reportedDeskVersion = MIN_GROUPS_VERSION;
      releaseSecond();
      await second;

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a probe answering after a switch to another ship changes nothing',
    async () => {
      reportedDeskVersion = '12.1.0';
      const releaseFirst = holdProbe();
      const first = syncStart();
      await vi.waitFor(() => expect(probeCount()).toBe(1));

      logOut();
      logIn('~nibset-napwyn');
      const releaseSecond = holdProbe();
      const second = syncStart();
      await vi.waitFor(() => expect(probeCount()).toBe(2));

      releaseFirst();
      await first;

      expect(setAppInfo).not.toHaveBeenCalled();
      expect(getSession()?.deskCompat).toEqual({
        status: 'probing',
        current: null,
        minimum: MIN_GROUPS_VERSION,
        subscribed: false,
      });

      reportedDeskVersion = MIN_GROUPS_VERSION;
      releaseSecond();
      await second;

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a retry interrupted by logout neither restores the notice nor prefetches',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();

      // The gated start above already persisted the version it read; only the
      // retry's own answer is under test here.
      setAppInfo.mockClear();
      const release = holdProbe();
      const onRecovered = vi.fn();
      const retrying = retryDeskCompatibility({ onRecovered });
      await vi.waitFor(() => expect(probeCount()).toBe(2));

      logOut();
      release();
      await retrying;

      // There is no notice to restore and no one to prefetch for.
      expect(getSession()).toBeNull();
      expect(onRecovered).not.toHaveBeenCalled();
      expect(setAppInfo).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a retry finishing after a new login leaves that login alone',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();

      setAppInfo.mockClear();
      const releaseRetry = holdProbe();
      const onRecovered = vi.fn();
      const retrying = retryDeskCompatibility({ onRecovered });
      await vi.waitFor(() => expect(probeCount()).toBe(2));

      // Logged out and back in while Retry was still waiting; the new login is
      // part-way through its own cold probe.
      logOut();
      logIn();
      const releaseNew = holdProbe();
      const newStart = syncStart();
      await vi.waitFor(() => expect(probeCount()).toBe(3));

      releaseRetry();
      await retrying;

      // The new login is still deciding for itself: the old retry must not
      // stamp its verdict, or its version, onto it.
      expect(getSession()?.deskCompat).toEqual({
        status: 'probing',
        current: null,
        minimum: MIN_GROUPS_VERSION,
        subscribed: false,
      });
      expect(onRecovered).not.toHaveBeenCalled();
      expect(setAppInfo).not.toHaveBeenCalled();

      // Nor may it hand the sync lock to a third start while the new login is
      // still using it.
      const probesBefore = probeCount();
      await syncStart();
      expect(probeCount()).toBe(probesBefore);

      reportedDeskVersion = MIN_GROUPS_VERSION;
      releaseNew();
      await newStart;

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a retry that fails after a clean verdict leaves the desk marked ok',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();

      reportedDeskVersion = MIN_GROUPS_VERSION;
      vi.spyOn(db, 'getEnqueuedPosts').mockRejectedValueOnce(
        new Error('db gone')
      );
      const onRecovered = vi.fn();

      await expect(retryDeskCompatibility({ onRecovered })).rejects.toThrow(
        'db gone'
      );

      // The desk turned out to be fine; the failure was somewhere else, so the
      // verdict stands and the notice must not come back and claim otherwise.
      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
      expect(onRecovered).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'keeps the gate across a discontinuity',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart(true);

      const seen: (DeskCompatibility | undefined)[] = [];
      const unsubscribe = subscribeToSession((session) =>
        seen.push(session?.deskCompat)
      );
      await handleDiscontinuity({ context: 'test' });
      unsubscribe();

      // The notice must not blink off while the session is reset and re-probed.
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.every((deskCompat) => deskCompat != null)).toBe(true);
      expect(getSession()?.deskCompat?.status).toBe('incompatible');
      expect(setDidSyncInitialPosts).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a discontinuity in a clean session keeps the ok verdict throughout',
    async () => {
      await syncStart();
      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });

      const seen: (DeskCompatibility | undefined)[] = [];
      const unsubscribe = subscribeToSession((session) =>
        seen.push(session?.deskCompat)
      );
      await handleDiscontinuity({ context: 'test' });
      unsubscribe();

      // Never absent and never back to probing: the shells read either as
      // "not usable yet" and tear down what they only show on a good desk.
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.every((deskCompat) => deskCompat?.status === 'ok')).toBe(
        true
      );
      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a discontinuity whose reprobe finds an outdated desk still gates',
    async () => {
      await syncStart();
      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });

      reportedDeskVersion = '12.1.0';
      await handleDiscontinuity({ context: 'test' });

      expect(getSession()?.deskCompat).toMatchObject({
        status: 'incompatible',
        current: '12.1.0',
      });
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'opens %buckets once when a discontinuity finds the ship upgraded to Buckets',
    async () => {
      await syncStart();
      expect(bucketsSubscribeCount()).toBe(0);
      expect(didScry('/v10/init')).toBe(true);

      // Upgraded from 12.2 while the app stayed open. Recovery subscribes to
      // nothing, since the rest of the set is still up.
      reportedDeskVersion = BUCKETS_MIN_GROUPS_VERSION;
      scryCalls = [];
      await handleDiscontinuity({ context: 'test' });

      expect(api.getDeskSupportsBuckets()).toBe(true);
      expect(bucketsSubscribeCount()).toBe(1);
      // The recovery's own init already moves to /v11: it reads the version
      // its re-probe fetched, not the one the session started with.
      expect(didScry('/v11/init')).toBe(true);
      expect(didScry('/v10/init')).toBe(false);

      // The capability is already on, so nothing opens a second one.
      await handleDiscontinuity({ context: 'test' });
      await syncStart();

      expect(bucketsSubscribeCount()).toBe(1);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a later recovery retries a late %buckets subscribe that failed',
    async () => {
      await syncStart();

      let failSubscribe: (error: Error) => void = () => {};
      let failNext = true;
      vi.mocked(subscribe).mockImplementation((async (endpoint: {
        app: string;
      }) => {
        if (endpoint.app === 'buckets' && failNext) {
          failNext = false;
          return new Promise((_resolve, reject) => {
            failSubscribe = reject;
          });
        }
        return 1;
      }) as unknown as typeof subscribe);

      reportedDeskVersion = BUCKETS_MIN_GROUPS_VERSION;
      await handleDiscontinuity({ context: 'test' });
      expect(bucketsSubscribeCount()).toBe(1);

      // The capability stays on, so no change will open it again: the next
      // recovery is the only chance this login gets.
      failSubscribe(new Error('subscribe failed'));
      await handleDiscontinuity({ context: 'test' });
      expect(bucketsSubscribeCount()).toBe(2);

      await handleDiscontinuity({ context: 'test' });
      expect(bucketsSubscribeCount()).toBe(2);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a later recovery reopens a %buckets watch the ship nacked',
    async () => {
      await syncStart();
      reportedDeskVersion = BUCKETS_MIN_GROUPS_VERSION;
      await handleDiscontinuity({ context: 'test' });
      expect(bucketsSubscribeCount()).toBe(1);

      // The subscribe resolved when its PUT landed. %buckets nacks the watch
      // afterwards, which only the rejection callback hears.
      const rejectWatch = bucketsSubscribeCalls()[0][2];
      expect(rejectWatch).toBeDefined();
      rejectWatch?.('watch nacked');
      await handleDiscontinuity({ context: 'test' });
      expect(bucketsSubscribeCount()).toBe(2);

      await handleDiscontinuity({ context: 'test' });
      expect(bucketsSubscribeCount()).toBe(2);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a start on a Buckets desk opens %buckets once per login',
    async () => {
      // The probe turns the capability on before the high-priority set reads
      // it, and the set opens %buckets itself; the change must not open a
      // second one.
      reportedDeskVersion = BUCKETS_MIN_GROUPS_VERSION;
      await syncStart();

      expect(bucketsSubscribeCount()).toBe(1);

      // Removing the client turns the capability off. That change, and any
      // late one after it, belong to a login that is gone.
      logOut();
      api.setDeskSupportsBuckets(false);
      api.setDeskSupportsBuckets(true);
      api.setDeskSupportsBuckets(false);

      expect(bucketsSubscribeCount()).toBe(1);

      logIn();
      await syncStart();

      expect(bucketsSubscribeCount()).toBe(2);
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'a cold-gated session recovers through a discontinuity as a cold start',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();
      expect(getSession()?.deskCompat).toMatchObject({
        status: 'incompatible',
        subscribed: false,
      });
      expect(vi.mocked(subscribe)).not.toHaveBeenCalled();

      reportedDeskVersion = MIN_GROUPS_VERSION;
      await handleDiscontinuity({ context: 'test' });

      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
      // It never subscribed while gated, so recovery has to do it now.
      expect(vi.mocked(subscribe)).toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'recovers the initial-post prefetch a gate skipped',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();
      // The shells' post-start call already ran, as a no-op.
      expect(setDidSyncInitialPosts).not.toHaveBeenCalled();

      reportedDeskVersion = MIN_GROUPS_VERSION;
      await handleDiscontinuity({ context: 'test' });

      // Nothing re-invokes the shells here, so the recovery owes them the
      // prefetch they lost.
      expect(getSession()?.deskCompat).toEqual({ status: 'ok' });
      await vi.waitFor(() =>
        expect(setDidSyncInitialPosts).toHaveBeenCalledWith(true)
      );
    },
    FULL_SYNC_TIMEOUT
  );

  test(
    'syncInitialPosts is a no-op while gated',
    async () => {
      reportedDeskVersion = '12.1.0';
      await syncStart();
      const callsBefore = scryCalls.length;

      await syncInitialPosts({ syncSize: 'light' });

      expect(scryCalls.length).toBe(callsBefore);
      expect(setDidSyncInitialPosts).not.toHaveBeenCalled();
    },
    FULL_SYNC_TIMEOUT
  );
});
