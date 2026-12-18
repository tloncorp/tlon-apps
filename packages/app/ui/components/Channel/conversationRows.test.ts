import type * as db from '@tloncorp/shared/db';
import type * as logic from '@tloncorp/shared/logic';
import { describe, expect, test } from 'vitest';

import { getPostListKey } from './PostList/shared';
import { type PlacedActivity, buildConversationRows } from './conversationRows';

const at = (day: number, hour: number) =>
  new Date(2026, 11, day, hour).getTime();

const post = (id: string, sentAt: number, authorId = '~zod') =>
  ({ id, authorId, sentAt, receivedAt: sentAt, type: 'chat' }) as db.Post;

const activity = (key: string, lastAt: number) => ({
  kind: 'activity' as const,
  row: { key, lastAt } as logic.WorkspaceActivityRow,
  channel: { id: 'chat/~zod/eng' } as db.Channel,
  signature: key,
});

const placed = (
  beforePost: Record<string, ReturnType<typeof activity>[]>,
  trailing: ReturnType<typeof activity>[] = []
): PlacedActivity => ({
  beforePost: new Map(Object.entries(beforePost)),
  trailing,
});

const describeRows = (rows: ReturnType<typeof buildConversationRows>) =>
  rows.map((row) => [
    row.kind === 'post' ? row.post.id : row.row.key,
    row.opensDay,
    row.opensUnread,
  ]);

describe('buildConversationRows', () => {
  test('places each activity row as a row of its own, in order', () => {
    const rows = buildConversationRows({
      posts: [post('a', at(14, 9)), post('b', at(14, 12))],
      heldBack: null,
      activity: placed(
        { b: [activity('x', at(14, 10)), activity('y', at(14, 11))] },
        [activity('z', at(14, 13))]
      ),
    });
    expect(rows.map(getPostListKey)).toEqual([
      `~zod:${at(14, 9)}`,
      'activity:x',
      'activity:y',
      `~zod:${at(14, 12)}`,
      'activity:z',
    ]);
    const b = rows[3];
    expect(b.kind === 'post' && b.followsActivity).toBe(true);
    expect(b.kind === 'post' && b.previous?.id).toBe('a');
  });

  test('a day divider opens a day on whichever row starts it', () => {
    const rows = buildConversationRows({
      posts: [post('before', at(13, 18)), post('next', at(15, 10))],
      heldBack: null,
      activity: placed(
        {
          next: [
            activity('yesterday', at(14, 20)),
            activity('also yesterday', at(14, 21)),
            activity('today', at(15, 8)),
          ],
        },
        [activity('later', at(16, 9))]
      ),
    });
    expect(describeRows(rows)).toEqual([
      ['before', true, false],
      ['yesterday', true, false],
      ['also yesterday', false, false],
      ['today', true, false],
      ['next', false, false],
      ['later', true, false],
    ]);
  });

  test('activity on the post above’s day opens nothing', () => {
    const rows = buildConversationRows({
      posts: [post('a', at(14, 18))],
      heldBack: null,
      activity: placed({}, [activity('x', at(14, 20))]),
    });
    expect(describeRows(rows).at(-1)).toEqual(['x', false, false]);
  });

  test('the unread divider goes above same-day activity just before the first unread post', () => {
    const rows = buildConversationRows({
      posts: [post('read', at(13, 9)), post('unread', at(15, 10))],
      heldBack: null,
      firstUnreadId: 'unread',
      activity: placed({
        unread: [
          activity('yesterday', at(14, 9)),
          activity('today', at(15, 9)),
        ],
      }),
    });
    expect(describeRows(rows)).toEqual([
      ['read', true, false],
      ['yesterday', true, false],
      ['today', true, true],
      ['unread', false, false],
    ]);
  });

  test('the first shown post is compared with the one held back', () => {
    const rows = buildConversationRows({
      posts: [post('b', at(14, 12), '~zod')],
      heldBack: post('a', at(14, 9), '~zod'),
      activity: placed({ a: [activity('above held back', at(14, 8))] }),
    });
    expect(describeRows(rows)).toEqual([['b', false, false]]);
    const b = rows[0];
    expect(b.kind === 'post' && b.previous?.id).toBe('a');
  });
});
