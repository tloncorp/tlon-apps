import type * as db from '@tloncorp/api/types/models';
import { describe, expect, test } from 'vitest';

import {
  WORKSPACE_ACTIVITY_QUIET_MS,
  getWorkspaceActivityLines,
  groupWorkspaceActivity,
  isLineWorthy,
  isWorkspaceActivityRowUnread,
  placeWorkspaceActivityLines,
  postMentions,
  rowFromStretchItem,
} from './workspaceActivity';

const MIN = 60 * 1000;
const QUIET = WORKSPACE_ACTIVITY_QUIET_MS;
const ME = '~zod';

let nextId = 0;
function post(partial: Partial<db.Post> & { sentAt: number }): db.Post {
  nextId += 1;
  return {
    id: `p${nextId}`,
    authorId: '~ten',
    channelId: 'chat/~zod/design',
    type: 'chat',
    content: null,
    receivedAt: partial.sentAt,
    ...partial,
  } as db.Post;
}

function burst(
  count: number,
  {
    start = 0,
    every = MIN,
    authors = ['~ten', '~bus'],
    ...rest
  }: Partial<db.Post> & { start?: number; every?: number; authors?: string[] }
) {
  return Array.from({ length: count }, (_, i) =>
    post({
      ...rest,
      sentAt: start + i * every,
      authorId: authors[i % authors.length],
    })
  );
}

describe('groupWorkspaceActivity', () => {
  test('a channel shares a row until 15 quiet minutes pass', () => {
    const rows = groupWorkspaceActivity([
      post({ sentAt: 0 }),
      post({ sentAt: 14 * MIN }),
      post({ sentAt: 28 * MIN }),
      post({ sentAt: 28 * MIN + QUIET }),
    ]);
    expect(rows.map((row) => row.count)).toEqual([1, 3]);
    expect(rows[1].closesAt).toBe(28 * MIN + QUIET);
  });

  test('channels and threads are separate streams', () => {
    const rows = groupWorkspaceActivity([
      post({ sentAt: 0 }),
      post({ sentAt: MIN, channelId: 'chat/~zod/eng' }),
      post({ sentAt: 2 * MIN, type: 'reply', parentId: 'root' }),
      post({ sentAt: 3 * MIN, type: 'reply', parentId: 'root' }),
    ]);
    expect(rows).toHaveLength(3);
    const thread = rows.find((row) => row.parentId === 'root');
    expect(thread?.kind).toBe('replies');
    expect(thread?.count).toBe(2);
  });

  test('a mention of the viewer is a row of its own', () => {
    const mention = post({
      sentAt: MIN,
      content: [{ inline: [{ ship: ME }] }] as unknown as db.Post['content'],
    });
    const rows = groupWorkspaceActivity(
      [post({ sentAt: 0 }), mention, post({ sentAt: 2 * MIN })],
      { currentUserId: ME }
    );
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.isMention)).toMatchObject({
      count: 1,
      firstPostId: mention.id,
    });
    expect(rows.find((row) => !row.isMention)?.count).toBe(2);
  });

  test('a mention flag from the database wins over the content', () => {
    const rows = groupWorkspaceActivity(
      [
        { ...post({ sentAt: 0 }), mentionsViewer: true },
        {
          ...post({
            sentAt: MIN,
            content: [
              { inline: [{ ship: ME }] },
            ] as unknown as db.Post['content'],
          }),
          mentionsViewer: false,
        },
      ],
      { currentUserId: ME }
    );
    expect(rows.map((row) => row.isMention)).toEqual([false, true]);
  });

  test('my own mention of myself is ordinary chatter', () => {
    const rows = groupWorkspaceActivity(
      [
        post({
          sentAt: 0,
          authorId: ME,
          content: [
            { inline: [{ ship: ME }] },
          ] as unknown as db.Post['content'],
        }),
      ],
      { currentUserId: ME }
    );
    expect(rows[0].isMention).toBe(false);
  });

  test('deleted, hidden, stub and failed posts are left out', () => {
    const rows = groupWorkspaceActivity([
      post({ sentAt: 0, isDeleted: true }),
      post({ sentAt: 0, hidden: true }),
      post({ sentAt: 0, isSequenceStub: true }),
      post({ sentAt: 0, deliveryStatus: 'failed' }),
      post({ sentAt: 0, type: 'notice' }),
    ]);
    expect(rows).toEqual([]);
  });

  test('authors are listed most recent first', () => {
    const rows = groupWorkspaceActivity([
      post({ sentAt: 0, authorId: '~a' }),
      post({ sentAt: MIN, authorId: '~b' }),
      post({ sentAt: 2 * MIN, authorId: '~a' }),
    ]);
    expect(rows[0].authorIds).toEqual(['~a', '~b']);
  });

  test('a returning author moves to the front without dropping others', () => {
    const rows = groupWorkspaceActivity([
      post({ sentAt: 0, authorId: '~a' }),
      post({ sentAt: MIN, authorId: '~b' }),
      post({ sentAt: 2 * MIN, authorId: '~c' }),
      post({ sentAt: 3 * MIN, authorId: '~b' }),
      post({ sentAt: 4 * MIN, authorId: '~b' }),
    ]);
    expect(rows[0].authorIds).toEqual(['~b', '~c', '~a']);
  });
});

describe('isLineWorthy', () => {
  test('chat needs 8 messages from 2 people', () => {
    const [seven] = groupWorkspaceActivity(burst(7, {}));
    const [eight] = groupWorkspaceActivity(burst(8, {}));
    const [solo] = groupWorkspaceActivity(burst(12, { authors: ['~ten'] }));
    expect(isLineWorthy(seven)).toBe(false);
    expect(isLineWorthy(eight)).toBe(true);
    expect(isLineWorthy(solo)).toBe(false);
  });

  test('a gallery needs 3 posts close together', () => {
    const [two] = groupWorkspaceActivity(burst(2, { type: 'block' }));
    const [three] = groupWorkspaceActivity(burst(3, { type: 'block' }));
    expect(isLineWorthy(two)).toBe(false);
    expect(isLineWorthy(three)).toBe(true);
  });
});

describe('getWorkspaceActivityLines', () => {
  const rows = groupWorkspaceActivity([
    ...burst(8, { channelId: 'chat/~zod/eng' }),
    ...burst(8, { channelId: 'chat/~zod/main' }),
  ]);
  const closesAt = 7 * MIN + QUIET;

  test('a line appears once its row has gone quiet', () => {
    const lines = (now: number) =>
      getWorkspaceActivityLines(rows, { now, mainChatId: 'chat/~zod/main' });
    expect(lines(closesAt - 1)).toEqual([]);
    expect(lines(closesAt).map((row) => row.channelId)).toEqual([
      'chat/~zod/eng',
    ]);
  });
});

describe('placeWorkspaceActivityLines', () => {
  const [line] = groupWorkspaceActivity(burst(8, {}));

  test('a line goes before the first post after it appeared', () => {
    const before = { id: 'before', sentAt: line.closesAt - 1 };
    const after = { id: 'after', sentAt: line.closesAt + 1 };
    const later = { id: 'later', sentAt: line.closesAt + 2 };
    const placed = placeWorkspaceActivityLines([line], [later, after, before]);
    expect(placed.beforePost.get('after')).toEqual([line]);
    expect(placed.trailing).toEqual([]);
  });

  test('a line newer than every post trails the chat', () => {
    const placed = placeWorkspaceActivityLines(
      [line],
      [{ id: 'old', sentAt: 0 }]
    );
    expect(placed.trailing).toEqual([line]);
  });

  test('a line older than the loaded posts is skipped', () => {
    const placed = placeWorkspaceActivityLines(
      [line],
      [{ id: 'new', sentAt: line.closesAt + 1000 * MIN }]
    );
    expect(placed.beforePost.size).toBe(0);
    expect(placed.trailing).toEqual([]);
  });

  test('with all history loaded, an older line goes before the first post', () => {
    const first = { id: 'first', sentAt: line.closesAt + 1000 * MIN };
    const placed = placeWorkspaceActivityLines([line], [first], {
      hasOlderPosts: false,
    });
    expect(placed.beforePost.get('first')).toEqual([line]);
    expect(placed.trailing).toEqual([]);
  });

  test('every line trails an empty chat', () => {
    const placed = placeWorkspaceActivityLines([line], []);
    expect(placed.beforePost.size).toBe(0);
    expect(placed.trailing).toEqual([line]);
  });
});

describe('postMentions', () => {
  test('matches the ship in inline content', () => {
    const content = [{ inline: ['hi ', { ship: ME }] }];
    expect(
      postMentions(
        post({ sentAt: 0, content: content as unknown as db.Post['content'] }),
        ME
      )
    ).toBe(true);
    expect(postMentions(post({ sentAt: 0, content: '[]' }), ME)).toBe(false);
  });

  test('an @all mention counts, a role mention does not', () => {
    const mention = (sect: string | null) =>
      postMentions(
        post({
          sentAt: 0,
          content: [{ inline: [{ sect }] }] as unknown as db.Post['content'],
        }),
        ME
      );
    expect(mention(null)).toBe(true);
    expect(mention('admin')).toBe(false);
  });
});

describe('isWorkspaceActivityRowUnread', () => {
  const [row] = groupWorkspaceActivity(burst(3, { start: 10 * MIN }));
  const newestAt = row.lastAt;
  const channel = (
    count: number,
    firstUnreadPostReceivedAt: number | null
  ) => ({
    channels: [
      {
        channelId: row.channelId,
        countWithoutThreads: count,
        firstUnreadPostReceivedAt,
      },
    ],
    threads: [],
  });

  test('unread when the newest post came at or after the first unread', () => {
    expect(isWorkspaceActivityRowUnread(row, channel(2, newestAt))).toBe(true);
    expect(isWorkspaceActivityRowUnread(row, channel(2, null))).toBe(true);
  });

  test('read when the unread posts came later, or there are none', () => {
    expect(isWorkspaceActivityRowUnread(row, channel(2, newestAt + 1))).toBe(
      false
    );
    expect(isWorkspaceActivityRowUnread(row, channel(0, 0))).toBe(false);
  });

  test('a thread row reads its thread', () => {
    const [thread] = groupWorkspaceActivity([
      post({ sentAt: 0, type: 'reply', parentId: 'root' }),
    ]);
    const unreads = {
      channels: [],
      threads: [
        {
          channelId: thread.channelId,
          threadId: 'root',
          count: 1,
          firstUnreadPostReceivedAt: 0,
        },
      ],
    };
    expect(isWorkspaceActivityRowUnread(thread, unreads)).toBe(true);
    expect(isWorkspaceActivityRowUnread(row, unreads)).toBe(false);
  });
});

describe('rowFromStretchItem', () => {
  const item = {
    id: 'chat/~zod/design::170.1',
    at: 40 * MIN,
    isMention: false,
    channelId: 'chat/~zod/design',
    parentId: null,
    firstPostId: '170.1',
    lastPostId: '170.9',
    count: 9,
    authorIds: ['~bus', '~ten'],
    firstAt: 10 * MIN,
    lastAt: 25 * MIN,
    previewText: 'see you there',
  };

  test('a stretch closes when the ship filed it', () => {
    expect(rowFromStretchItem(item)).toMatchObject({
      key: item.id,
      kind: 'messages',
      count: 9,
      firstPostId: '170.1',
      newest: { id: '170.9', textContent: 'see you there' },
      closesAt: 40 * MIN,
      isMention: false,
    });
    expect(isLineWorthy(rowFromStretchItem(item))).toBe(true);
  });

  test('the channel and thread give the kind', () => {
    const kinds = [
      { channelId: 'heap/~zod/ideas', parentId: null },
      { channelId: 'diary/~zod/notes', parentId: null },
      { channelId: 'chat/~zod/design', parentId: '170.0' },
    ].map((where) => rowFromStretchItem({ ...item, ...where }).kind);
    expect(kinds).toEqual(['posts', 'notes', 'replies']);
  });
});
