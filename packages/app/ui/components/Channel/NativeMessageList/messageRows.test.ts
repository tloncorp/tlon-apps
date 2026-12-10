import type * as db from '@tloncorp/shared/db';
import { describe, expect, it } from 'vitest';

import { buildNativeMessageRows } from './messageRows';

const DAY = Date.UTC(2026, 0, 15, 15, 0, 0);

function post(id: string, authorId: string, at: number, story: unknown[]) {
  return {
    id,
    authorId,
    type: 'chat',
    sentAt: at,
    receivedAt: at,
    content: JSON.stringify(story),
    blob: null,
    isDeleted: false,
  } as unknown as db.Post;
}

const text = (value: string) => ({ inline: [value] });
const resolveName = (id: string) => id.toUpperCase();

describe('buildNativeMessageRows', () => {
  it('holds back the oldest post so shown rows do not change when its page lands', () => {
    const page = [
      post('2', '~zod', DAY + 1000, [text('b')]),
      post('3', '~zod', DAY + 2000, [text('c')]),
      post('4', '~bus', DAY + 3000, [text('d')]),
    ];
    const before = buildNativeMessageRows(page, {
      resolveName,
      hasOlderPosts: true,
    });
    const after = buildNativeMessageRows(
      [post('1', '~zod', DAY, [text('a')]), ...page],
      { resolveName, hasOlderPosts: true }
    );
    expect(before.map((row) => row.key)).toEqual(['3', '4']);
    expect(before[0].author).toBeNull();
    expect(after.map((row) => row.key)).toEqual(['2', '3', '4']);
    expect(after.slice(1)).toEqual(before);
  });

  it('shows the oldest post when it is the one the conversation opens on', () => {
    const rows = buildNativeMessageRows(
      [
        post('1', '~zod', DAY, [text('a')]),
        post('2', '~zod', DAY + 1000, [text('b')]),
      ],
      { resolveName, hasOlderPosts: true, anchorPostId: '1' }
    );
    expect(rows.map((row) => row.key)).toEqual(['1', '2']);
  });

  it('names the author once per run and starts a block on a new author', () => {
    const rows = buildNativeMessageRows(
      [
        post('1', '~zod', DAY, [text('a')]),
        post('2', '~zod', DAY + 1000, [text('b')]),
        post('3', '~bus', DAY + 2000, [text('c')]),
      ],
      { resolveName }
    );
    expect(rows.map((row) => row.author?.name ?? null)).toEqual([
      '~ZOD',
      null,
      '~BUS',
    ]);
    expect(rows.map((row) => row.startsBlock)).toEqual([false, false, true]);
    expect(rows[0].dayDivider).not.toBeNull();
    expect(rows[1].dayDivider).toBeNull();
  });

  it('flattens styled text, links and mentions into runs', () => {
    const [row] = buildNativeMessageRows(
      [
        post('1', '~zod', DAY, [
          {
            inline: [
              'hi ',
              { bold: ['there'] },
              ' ',
              { ship: '~bus' },
              ' ',
              { link: { href: 'https://tlon.io', content: 'tlon' } },
            ],
          },
        ]),
      ],
      { resolveName }
    );
    expect(row.blocks).toEqual([
      {
        type: 'text',
        runs: [
          { text: 'hi ' },
          { text: 'there', bold: true },
          { text: ' ' },
          { text: '~BUS', mention: '~bus' },
          { text: ' ' },
          { text: 'tlon', link: 'https://tlon.io' },
        ],
      },
    ]);
  });

  it('replaces the day divider with the unread divider on the first unread', () => {
    const rows = buildNativeMessageRows(
      [
        post('1', '~zod', DAY, [text('a')]),
        post('2', '~bus', DAY + 1, [text('b')]),
      ],
      { resolveName, firstUnreadId: '2', unreadCount: 1 }
    );
    expect(rows[1].unreadDivider).toMatch(/ • 1 new message$/);
    expect(rows[1].dayDivider).toBeNull();
    expect(rows[1].author?.name).toBe('~BUS');
  });

  it('changes the hash only when the row changes', () => {
    const build = (body: string) =>
      buildNativeMessageRows([post('1', '~zod', DAY, [text(body)])], {
        resolveName,
      })[0].hash;
    expect(build('a')).toBe(build('a'));
    expect(build('a')).not.toBe(build('b'));
  });
});
