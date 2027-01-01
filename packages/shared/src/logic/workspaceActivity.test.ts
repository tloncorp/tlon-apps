import type * as db from '@tloncorp/api/types/models';
import { describe, expect, test } from 'vitest';

import {
  WORKSPACE_ACTIVITY_QUIET_MS,
  bucketFileActivityItem,
  countWorkspaceActivityLines,
  describeWorkspaceActivityLine,
  getLatestWorkspaceActivityLine,
  getUnreadWorkspaceActivityLines,
  getWorkspaceActivityLines,
  groupWorkspaceActivity,
  isWorkspaceActivityRowUnread,
  notesNoteActivityItem,
  placeWorkspaceActivityLines,
  postMentions,
  workspaceActivityShownMessages,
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

describe('workspaceActivityShownMessages', () => {
  test('shows the first messages with text, where tapping the row opens', () => {
    const [row] = groupWorkspaceActivity([
      post({ sentAt: 0, textContent: '' }),
      post({ sentAt: MIN, textContent: 'first words' }),
      post({ sentAt: 2 * MIN, textContent: 'second' }),
      post({ sentAt: 3 * MIN, textContent: 'latest' }),
    ]);
    expect(
      workspaceActivityShownMessages(row).map((shown) => shown.textContent)
    ).toEqual(['first words', 'second']);
  });
});

describe('groupWorkspaceActivity', () => {
  test('a channel shares a row until 15 quiet minutes pass', () => {
    const rows = groupWorkspaceActivity([
      post({ sentAt: 0 }),
      post({ sentAt: 14 * MIN }),
      post({ sentAt: 28 * MIN }),
      post({ sentAt: 28 * MIN + QUIET }),
    ]);
    expect(rows.map((row) => row.posts.length)).toEqual([1, 3]);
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
    expect(thread?.posts).toHaveLength(2);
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
    expect(rows.find((row) => row.isMention)?.posts).toEqual([mention]);
    expect(rows.find((row) => !row.isMention)?.posts).toHaveLength(2);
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

  test.each([
    ['one message', { type: 'chat' as const }, '1 new message'],
    [
      'one reply',
      { type: 'reply' as const, parentId: 'parent' },
      '1 new reply in a thread',
    ],
    ['one gallery post', { type: 'block' as const }, 'New post'],
    [
      'one mention of the viewer',
      { content: '[{"ship":"~zod"}]' },
      'New mention',
    ],
  ])('%s is enough for a line', (_, fields, text) => {
    const lines = getWorkspaceActivityLines(
      groupWorkspaceActivity([post({ sentAt: 0, ...fields })], {
        currentUserId: ME,
      }),
      { now: QUIET, mainChatId: 'chat/~zod/main' }
    );
    expect(lines.map(describeWorkspaceActivityLine)).toEqual([text]);
  });
});

describe('getLatestWorkspaceActivityLine', () => {
  const mainChatId = 'chat/~zod/main';
  const rows = groupWorkspaceActivity([post({ sentAt: 0 })]);

  test('is the line when the main chat has nothing newer', () => {
    const latest = (now: number, lastPostSentAt: number | null) =>
      getLatestWorkspaceActivityLine(rows, { now, mainChatId, lastPostSentAt });
    // Sent after the burst, but before its line appeared.
    expect(latest(QUIET, MIN)).toEqual(rows[0]);
    expect(latest(QUIET, null)).toEqual(rows[0]);
    expect(latest(QUIET - 1, null)).toBeNull();
    expect(latest(2 * QUIET, QUIET + 1)).toBeNull();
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

  test('newest-first lines go before the first tied post at their close time', () => {
    const start = new Date(2026, 11, 14, 12).getTime();
    const [newer, older] = groupWorkspaceActivity(
      burst(2, { start, every: QUIET })
    );
    const { beforePost, trailing } = placeWorkspaceActivityLines(
      [newer, older],
      [
        { id: 'latest', sentAt: newer.closesAt },
        { id: 'z', sentAt: older.closesAt },
        { id: 'a', sentAt: older.closesAt },
        { id: 'previous', sentAt: older.closesAt - 1 },
      ]
    );
    expect([...beforePost.entries()]).toEqual([
      ['latest', [newer]],
      ['z', [older]],
    ]);
    expect(trailing).toEqual([]);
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

  test("a channel's repeats add up until someone posts in the main chat", () => {
    const rows = groupWorkspaceActivity([
      post({ sentAt: 0, authorId: '~ten' }),
      post({ sentAt: 1 * 60 * MIN, channelId: 'chat/~zod/eng' }),
      post({ sentAt: 2 * 60 * MIN, authorId: '~bus' }),
      post({ sentAt: 4 * 60 * MIN }),
    ]);
    const placed = placeWorkspaceActivityLines(
      getWorkspaceActivityLines(rows, {
        now: 5 * 60 * MIN,
        mainChatId: 'chat/~zod/main',
      }),
      [{ id: 'main', sentAt: 3 * 60 * MIN }],
      { hasOlderPosts: false }
    );
    const [eng, design] = placed.beforePost.get('main')!;
    expect(eng.channelId).toBe('chat/~zod/eng');
    expect(design.posts).toHaveLength(2);
    expect(design.authorIds).toEqual(['~bus', '~ten']);
    expect([design.firstAt, design.lastAt]).toEqual([0, 2 * 60 * MIN]);
    expect(placed.trailing.map((row) => row.posts.length)).toEqual([1]);
  });

  test('replies in several threads share a line, mentions do not', () => {
    const reply = (parentId: string, sentAt: number, content?: string) =>
      post({ type: 'reply', parentId, sentAt, content });
    const rows = groupWorkspaceActivity(
      [
        reply('a', 0),
        reply('b', MIN),
        reply('b', 2 * MIN),
        reply('b', 3 * MIN, '[{"ship":"~zod"}]'),
      ],
      { currentUserId: ME }
    );
    const { trailing } = placeWorkspaceActivityLines(
      getWorkspaceActivityLines(rows, { now: 60 * MIN, mainChatId: 'main' }),
      []
    );
    expect(trailing.map(describeWorkspaceActivityLine)).toEqual([
      '3 new replies in 2 threads',
      'New mention',
    ]);
    expect(trailing[0].parentId).toBeNull();
    expect(countWorkspaceActivityLines(rows)).toBe(2);
  });

  test('overlapping threads keep tied posts in row order and authors newest first', () => {
    const start = new Date(2026, 11, 14, 12).getTime();
    const reply = (id: string, parentId: string, authorId: string, n: number) =>
      post({ id, type: 'reply', parentId, authorId, sentAt: start + n * MIN });
    const rows = groupWorkspaceActivity([
      reply('a', 'two', '~zod', 0),
      reply('z', 'one', '~ten', 0),
      reply('b', 'one', '~bus', 3),
      post({ sentAt: start + 4 * MIN }),
      reply('c', 'three', '~zod', 4),
      reply('d', 'two', '~ten', 5),
      reply('e', 'three', '~nec', 6),
    ]);
    const original = structuredClone(rows);
    const { trailing } = placeWorkspaceActivityLines(rows, []);
    const [single, merged] = trailing;
    expect(single).toBe(rows[2]);
    expect(merged.posts.map((item) => item.id)).toEqual([
      'z',
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    expect(merged.authorIds).toEqual(['~nec', '~zod', '~ten', '~bus']);
    expect(merged.key).toBe(rows[3].key);
    expect(merged.parentId).toBeNull();
    expect(merged.closesAt).toBe(rows[0].closesAt);
    expect(countWorkspaceActivityLines(rows)).toBe(2);
    expect(
      getLatestWorkspaceActivityLine(rows, {
        now: start + 60 * MIN,
        mainChatId: 'main',
        lastPostSentAt: null,
      })
    ).toEqual(merged);
    expect(rows).toEqual(original);
  });

  test('every line trails an empty chat', () => {
    const placed = placeWorkspaceActivityLines([line], []);
    expect(placed.beforePost.size).toBe(0);
    expect(placed.trailing).toEqual([line]);
  });
});

describe('workspace activity across days', () => {
  // Local times, away from midnight, as the chat's day dividers count days.
  const at = (day: number, hour: number) =>
    new Date(2026, 11, day, hour).getTime();
  const lines = (posts: db.Post[]) =>
    getWorkspaceActivityLines(groupWorkspaceActivity(posts), {
      now: at(20, 12),
      mainChatId: 'main',
    });

  test("a channel's rows from two days stay apart", () => {
    const { trailing } = placeWorkspaceActivityLines(
      lines([post({ sentAt: at(14, 20) }), post({ sentAt: at(15, 9) })]),
      []
    );
    expect(trailing.map((row) => row.lastAt)).toEqual([at(14, 20), at(15, 9)]);
  });

  test('a row still open at midnight goes above the next day’s first post', () => {
    const lastAt = new Date(2026, 11, 14, 23, 55).getTime();
    const afterMidnight = new Date(2026, 11, 15, 0, 5).getTime();
    const { beforePost, trailing } = placeWorkspaceActivityLines(
      lines([post({ sentAt: lastAt })]),
      [
        { id: 'first', sentAt: afterMidnight },
        { id: 'second', sentAt: new Date(2026, 11, 15, 0, 20).getTime() },
      ],
      { hasOlderPosts: false }
    );
    expect([...beforePost.keys()]).toEqual(['first']);
    expect(trailing).toEqual([]);
    expect(
      getLatestWorkspaceActivityLine(
        groupWorkspaceActivity([post({ sentAt: lastAt })]),
        {
          now: at(20, 12),
          mainChatId: 'main',
          lastPostSentAt: afterMidnight,
        }
      )
    ).toBeNull();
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

  test('a post sent earlier can arrive after the unread boundary', () => {
    const [outOfOrder] = groupWorkspaceActivity([
      post({ sentAt: 100, receivedAt: 300 }),
      post({ sentAt: 200, receivedAt: 200 }),
    ]);
    expect(isWorkspaceActivityRowUnread(outOfOrder, channel(1, 300))).toBe(
      true
    );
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

describe('files and notes', () => {
  const BUCKET = 'buckets/~zod/docs';
  const file = (entryId: number, parentId: number | null, seconds: number) =>
    bucketFileActivityItem({
      channelId: BUCKET,
      entryId,
      parentId,
      createdBy: '~ten',
      createdAt: seconds,
    });
  const note = (noteId: string, at: number) =>
    notesNoteActivityItem({
      channelId: 'notes/~zod/plans',
      noteId,
      authorId: '~ten',
      at,
      title: `Note ${noteId}`,
      edited: false,
    });

  test('a file is timed in milliseconds from the manifest’s seconds', () => {
    const item = file(7, 3, 1_700_000_000);
    expect(item).toMatchObject({ id: '7', parentId: '3', type: 'file' });
    expect(item.sentAt).toBe(1_700_000_000_000);
  });

  test('files share a row per folder until 15 quiet minutes pass', () => {
    const rows = groupWorkspaceActivity([
      file(1, 3, 0),
      file(2, 3, 60),
      file(3, null, 120),
      file(4, 3, 120 + QUIET / 1000),
    ]);
    expect(
      rows.map((row) => [row.kind, row.posts.map((item) => item.id)])
    ).toEqual([
      ['files', ['4']],
      ['files', ['3']],
      ['files', ['1', '2']],
    ]);
  });

  test('every note is a row of its own, and stays one in the main chat', () => {
    const rows = groupWorkspaceActivity([note('1', 0), note('2', MIN)]);
    expect(rows).toHaveLength(2);
    expect(countWorkspaceActivityLines(rows)).toBe(2);
    const { trailing } = placeWorkspaceActivityLines(
      getWorkspaceActivityLines(rows, { now: 60 * MIN, mainChatId: 'main' }),
      []
    );
    expect(trailing.map((row) => row.posts[0].title)).toEqual([
      'Note 1',
      'Note 2',
    ]);
  });

  test('a folder’s files add up in the main chat; other folders stay apart', () => {
    const rows = groupWorkspaceActivity([
      file(1, 3, 0),
      file(2, 4, 60),
      file(3, 3, 3600),
    ]);
    const { trailing } = placeWorkspaceActivityLines(
      getWorkspaceActivityLines(rows, {
        now: 3 * 3600 * 1000,
        mainChatId: 'main',
      }),
      []
    );
    expect(trailing.map(describeWorkspaceActivityLine)).toEqual([
      'New file',
      '2 new files',
    ]);
    expect(trailing[1].posts.map((item) => item.id)).toEqual(['1', '3']);
    expect(countWorkspaceActivityLines(rows)).toBe(2);
  });
});

describe('unread lines in the main chat', () => {
  const MAIN = 'chat/~zod/home';
  const design = burst(2, { start: 0 });
  const thread = [
    post({ sentAt: 0, type: 'reply', parentId: 'root', receivedAt: 5 }),
    post({ sentAt: 2 * MIN, type: 'reply', parentId: 'root' }),
  ];
  const open = post({ channelId: 'chat/~zod/plans', sentAt: 30 * MIN });
  const home = post({ channelId: MAIN, sentAt: 0 });
  const rows = groupWorkspaceActivity([...design, ...thread, open, home]);
  const now = 30 * MIN + 1;
  const unreads = {
    channels: [
      {
        channelId: 'chat/~zod/design',
        countWithoutThreads: 2,
        firstUnreadPostReceivedAt: 0,
      },
      {
        channelId: 'chat/~zod/plans',
        countWithoutThreads: 1,
        firstUnreadPostReceivedAt: 30 * MIN,
      },
    ],
    threads: [
      {
        channelId: 'chat/~zod/design',
        threadId: 'root',
        count: 2,
        firstUnreadPostReceivedAt: 5,
      },
    ],
  };

  test('only lines that have closed, outside the main chat, and are unread', () => {
    const lines = getUnreadWorkspaceActivityLines(rows, {
      now,
      mainChatId: MAIN,
      unreads,
    });
    expect(lines.map((line) => line.kind).sort()).toEqual([
      'messages',
      'replies',
    ]);
    expect(
      getUnreadWorkspaceActivityLines(rows, {
        now,
        mainChatId: MAIN,
        unreads: { channels: [], threads: [] },
      })
    ).toEqual([]);
  });

  test.each([0, 40])(
    'uses the first matching channel and thread marks with %i old threads',
    (older) => {
      const activity = groupWorkspaceActivity([
        post({ sentAt: 0, channelId: 'a' }),
        post({ sentAt: 1, channelId: 'a', type: 'reply', parentId: 'root' }),
        post({ sentAt: 2, channelId: 'b', type: 'reply', parentId: 'root' }),
        post({ sentAt: 3, channelId: 'b' }),
      ]);
      const lines = getUnreadWorkspaceActivityLines(activity, {
        now,
        mainChatId: MAIN,
        unreads: {
          channels: [
            { channelId: 'a', countWithoutThreads: 1 },
            { channelId: 'a', countWithoutThreads: 0 },
          ],
          threads: [
            ...Array.from({ length: older }, (_, i) => ({
              channelId: 'a',
              threadId: `old-${i}`,
              count: 0,
            })),
            { channelId: null, threadId: 'root', count: 1 },
            { channelId: 'a', threadId: 'root', count: null },
            { channelId: 'a', threadId: 'root', count: 1 },
            { channelId: 'b', threadId: 'root', count: 1 },
            { channelId: 'b', threadId: null, count: 1 },
          ],
        },
      });
      expect(lines.map((line) => [line.channelId, line.parentId])).toEqual([
        ['a', null],
        ['b', 'root'],
      ]);
    }
  );

  test.each([0, 40])(
    'checks each line against its receipt boundary with %i old threads',
    (older) => {
      const replies = burst(4, {
        type: 'reply',
        parentId: 'root',
        every: QUIET,
      });
      replies[0].receivedAt = 2 * QUIET;
      const lines = getUnreadWorkspaceActivityLines(
        groupWorkspaceActivity(replies),
        {
          now: 4 * QUIET,
          mainChatId: MAIN,
          unreads: {
            channels: [],
            threads: [
              ...Array.from({ length: older }, (_, i) => ({
                channelId: replies[0].channelId,
                threadId: `old-${i}`,
                count: 0,
              })),
              {
                channelId: replies[0].channelId,
                threadId: 'root',
                count: 3,
                firstUnreadPostReceivedAt: 2 * QUIET,
              },
            ],
          },
        }
      );
      expect(lines.map((line) => line.firstAt)).toEqual([
        0,
        2 * QUIET,
        3 * QUIET,
      ]);
    }
  );

  test('a channel counts once however many of its lines are unread', () => {
    const later = groupWorkspaceActivity(burst(1, { start: 40 * MIN }));
    const lines = getUnreadWorkspaceActivityLines([...rows, ...later], {
      now: 40 * MIN + QUIET,
      mainChatId: MAIN,
      unreads,
    });
    const designMessages = lines.filter(
      (line) =>
        line.kind === 'messages' && line.channelId === 'chat/~zod/design'
    );
    expect(designMessages).toHaveLength(2);
    // Design's messages, its thread, and Plans.
    expect(countWorkspaceActivityLines(lines)).toBe(3);
  });
});
