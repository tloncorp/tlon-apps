import { scry } from '@tloncorp/api';
import { da } from '@urbit/aura';
import { expect, test, vi } from 'vitest';

import * as db from '../db';
import * as schema from '../db/schema';
import { getClient, setupDatabaseTestSuite } from '../test/helpers';
import {
  findMissingNoteChanges,
  getWorkspaceNoteChanges,
  loadWorkspaceActivity,
} from './workspaceActivity';

setupDatabaseTestSuite();

const MIN = 60 * 1000;
const since = 1_000_000;
const me = '~zod';
let groupCount = 0;

// Each test gets its own workspace: the loader keeps rows per workspace
// between calls, and the database is emptied between tests.
async function setupWorkspace() {
  groupCount += 1;
  const groupId = `~zod/space-${groupCount}`;
  await getClient()!.insert(schema.groups).values({
    id: groupId,
    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: me,
  });
  const channelIds = [`chat/~zod/a-${groupCount}`, `chat/~zod/b-${groupCount}`];
  await db.insertChannels(
    channelIds.map((id) => ({
      id,
      type: 'chat' as const,
      groupId,
      currentUserIsMember: true,
    }))
  );
  let postCount = 0;
  const post = (
    channel: 0 | 1,
    sentAt: number,
    fields: Partial<db.Post> = {}
  ) => {
    postCount += 1;
    return {
      id: `${groupCount}-p${postCount}`,
      type: 'chat' as const,
      channelId: channelIds[channel],
      groupId,
      authorId: '~ten',
      sentAt,
      receivedAt: sentAt,
      textContent: `message ${postCount}`,
      syncedAt: 0,
      ...fields,
    };
  };
  const load = () =>
    loadWorkspaceActivity({ groupId, since, currentUserId: me });
  return { post, load };
}

test('nothing changed: the same rows come back', async () => {
  const { post, load } = await setupWorkspace();
  await db.insertChannelPosts({
    posts: [post(0, since + MIN), post(1, since + 2 * MIN)],
  });
  const first = await load();
  expect(first).toHaveLength(2);
  expect(await load()).toBe(first);
});

test('a newer post joins its open row and leaves the others alone', async () => {
  const { post, load } = await setupWorkspace();
  await db.insertChannelPosts({
    posts: [post(0, since + MIN), post(1, since + 2 * MIN)],
  });
  const [b, a] = await load();

  await db.insertChannelPosts({
    posts: [post(0, since + 3 * MIN, { authorId: '~bus' })],
  });
  const after = await load();

  const grown = after.find((row) => row.channelId === a.channelId)!;
  expect(grown.posts.map((p) => p.sentAt)).toEqual([
    since + MIN,
    since + 3 * MIN,
  ]);
  expect(grown.authorIds).toEqual(['~bus', '~ten']);
  expect(a.posts).toHaveLength(1);
  expect(after.find((row) => row.channelId === b.channelId)).toBe(b);
});

test('a newer post after a quiet gap starts a row', async () => {
  const { post, load } = await setupWorkspace();
  await db.insertChannelPosts({ posts: [post(0, since + MIN)] });
  await load();
  await db.insertChannelPosts({ posts: [post(0, since + 30 * MIN)] });
  expect((await load()).map((row) => row.posts.length)).toEqual([1, 1]);
});

test('an older post arriving late regroups the rows', async () => {
  const { post, load } = await setupWorkspace();
  await db.insertChannelPosts({
    posts: [post(0, since + MIN), post(0, since + 25 * MIN)],
  });
  expect(await load()).toHaveLength(2);
  // Fills the gap, so the two rows become one.
  await db.insertChannelPosts({ posts: [post(0, since + 13 * MIN)] });
  const rows = await load();
  expect(rows).toHaveLength(1);
  expect(rows[0].posts).toHaveLength(3);
});

test('deleting and editing older posts show up', async () => {
  const { post, load } = await setupWorkspace();
  const old = post(0, since + MIN);
  const edited = post(1, since + 2 * MIN);
  await db.insertChannelPosts({
    posts: [old, edited, post(0, since + 40 * MIN)],
  });
  expect(await load()).toHaveLength(3);

  await db.deletePosts({ ids: [old.id] });
  await db.updatePost({ id: edited.id, textContent: 'changed later on' });
  const rows = await load();
  expect(rows).toHaveLength(2);
  expect(
    rows.find((row) => row.channelId === edited.channelId)?.posts[0]
  ).toMatchObject({ textContent: 'changed later on' });
});

test('an edit that keeps the length still updates the preview', async () => {
  const { post, load } = await setupWorkspace();
  const edited = post(0, since + MIN, { textContent: 'hello' });
  await db.insertChannelPosts({ posts: [edited] });
  expect((await load())[0].posts[0].textContent).toBe('hello');

  await db.updatePost({ id: edited.id, textContent: 'world' });
  expect((await load())[0].posts[0].textContent).toBe('world');
});

test('a same-length edit to the older of two shown messages updates it', async () => {
  const { post, load } = await setupWorkspace();
  const older = post(0, since + MIN, { textContent: 'hello' });
  const newer = post(0, since + 2 * MIN, { textContent: 'later' });
  await db.insertChannelPosts({ posts: [older, newer] });
  expect((await load())[0].posts[0].textContent).toBe('hello');

  await db.updatePost({ id: older.id, textContent: 'world' });
  expect((await load())[0].posts[0].textContent).toBe('world');
});

test('an edit that keeps the length still moves a mention', async () => {
  const { post, load } = await setupWorkspace();
  const edited = post(0, since + MIN, {
    content: JSON.stringify([{ inline: [{ ship: '~nec' }] }]),
  });
  await db.insertChannelPosts({ posts: [edited] });
  expect((await load())[0].isMention).toBe(false);

  await db.updatePost({
    id: edited.id,
    content: JSON.stringify([{ inline: [{ ship: me }] }]),
  });
  expect((await load())[0].isMention).toBe(true);
});

test('findMissingNoteChanges reads the event at a note change from the stream', async () => {
  const at = 1_765_000_000_123;
  const ud = (ms: number) => da.fromUnix(ms).toString();
  const noteEvent = (id: string, notebook = '~zod/plans') => ({
    'note-edit': {
      id,
      folder: '1',
      notebook,
      group: '~zod/space',
      title: `Note ${id}`,
      author: '~ten',
    },
    notified: false,
  });
  const paths: string[] = [];
  vi.mocked(scry).mockImplementation(async ({ path }) => {
    paths.push(path);
    // The change itself, and an older event in another notebook.
    return {
      [ud(at)]: noteEvent('7'),
      [ud(at - 5000)]: noteEvent('8', '~zod/other'),
    };
  });

  const found = await findMissingNoteChanges([
    { channelId: 'notes/~zod/plans', noteId: '7', at },
    // Nothing in the reply matches it.
    { channelId: 'notes/~zod/plans', noteId: '9', at: at - 5000 },
  ]);

  expect(found).toEqual([
    {
      channelId: 'notes/~zod/plans',
      noteId: '7',
      authorId: '~ten',
      at,
      title: 'Note 7',
      edited: true,
    },
  ]);
  expect(paths[0]).toMatch(/^\/v6\/all\/5\//);

  // Kept for the session: asking again sends nothing.
  await findMissingNoteChanges([
    { channelId: 'notes/~zod/plans', noteId: '7', at },
  ]);
  expect(paths).toHaveLength(2);
});

test('getWorkspaceNoteChanges keeps one change per note and leaves blocked authors out', async () => {
  const at = 1_765_100_000_456;
  const ud = (ms: number) => da.fromUnix(ms).toString();
  const noteEvent = (id: string, author: string) => ({
    'note-edit': {
      id,
      folder: '1',
      notebook: '~zod/plans',
      group: '~zod/space',
      title: `Note ${id}`,
      author,
    },
    notified: false,
  });
  vi.mocked(scry).mockImplementation(async () => ({
    [ud(at)]: noteEvent('12', '~ten'),
    [ud(at + 1000)]: noteEvent('13', '~mus'),
  }));
  await getClient()!
    .insert(schema.contacts)
    .values({ id: '~mus', isBlocked: true });
  const stored = {
    channelId: 'notes/~zod/plans',
    noteId: '12',
    authorId: '~ten',
    at: at - 60_000,
    title: 'Note 12',
    edited: false,
  };

  const changes = await getWorkspaceNoteChanges({
    notes: [stored],
    missingNotes: [
      // Changed again since its stored event.
      { channelId: 'notes/~zod/plans', noteId: '12', at },
      // Changed by someone the viewer blocked.
      { channelId: 'notes/~zod/plans', noteId: '13', at: at + 1000 },
    ],
  });

  expect(changes).toEqual([{ ...stored, at, edited: true }]);
});
