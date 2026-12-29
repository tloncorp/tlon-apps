import type * as db from '@tloncorp/shared/db';
import type { A2UIBlockData } from '@tloncorp/shared/logic';
import { describe, expect, it, vi } from 'vitest';

import {
  LOADING_REFERENCE,
  type NativeReferenceData,
  type BuildMessageRowsOptions,
  buildNativeMessageRows,
  createNativeMessageRowCache,
  nativeRowContactIds,
  nativeRowsJson,
} from './messageRows';
import type { NativeCard } from './nativeCards';
import {
  type PlacedActivity,
  buildConversationRows,
} from '../conversationRows';
import { getHeldBackPost } from '../postRowPlacement';

vi.hoisted(() => {
  Object.assign(globalThis, { __DEV__: false });
});

// BlockRenderer pulls in the whole React renderer; only its list helper is used.
vi.mock('../../PostContent/BlockRenderer', () => ({
  DUMMY_WAVEFORM_VALUES: [1, 0.5],
  listItemMarkerType: (
    listType: 'ordered' | 'unordered' | 'tasklist',
    child: { content: { type: string }[] }
  ) =>
    listType !== 'tasklist'
      ? listType
      : child.content.some((inline) => inline.type === 'task')
        ? 'tasklist'
        : 'unordered',
}));
vi.mock('@tloncorp/ui', () => ({
  Text: 'Text',
  makeSigil: () => '<svg/>',
  getNativeEmoji: (value: string) => (value === ':+1:' ? '👍' : value),
  FilePreview: { fileExtensionFrom: () => 'pdf' },
}));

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
const currentUserId = '~zod';

/** The native rows for posts, as Scroller builds the list's rows from them. */
function buildRows(
  posts: db.Post[],
  {
    hasOlderPosts,
    activity,
    ...options
  }: BuildMessageRowsOptions & {
    hasOlderPosts?: boolean;
    activity?: PlacedActivity;
  }
) {
  const { firstUnreadId, anchorPostId } = options;
  const heldBack = getHeldBackPost({
    posts,
    hasOlderPosts,
    anchorPostId,
    firstUnreadId,
  });
  return buildNativeMessageRows(
    buildConversationRows({
      posts: heldBack ? posts.slice(1) : posts,
      heldBack,
      activity,
      firstUnreadId,
    }),
    options
  );
}

describe('buildNativeMessageRows', () => {
  it('holds back the oldest post so shown rows do not change when its page lands', () => {
    const page = [
      post('2', '~zod', DAY + 1000, [text('b')]),
      post('3', '~zod', DAY + 2000, [text('c')]),
      post('4', '~bus', DAY + 3000, [text('d')]),
    ];
    const before = buildRows(page, {
      resolveName,
      currentUserId,
      hasOlderPosts: true,
    });
    const after = buildRows([post('1', '~zod', DAY, [text('a')]), ...page], {
      resolveName,
      currentUserId,
      hasOlderPosts: true,
    });
    expect(before.map((row) => row.key)).toEqual(['3', '4']);
    expect(before[0].author).toBeNull();
    expect(after.map((row) => row.key)).toEqual(['2', '3', '4']);
    expect(after.slice(1)).toEqual(before);
  });

  it('shows the oldest post when it is the one the conversation opens on', () => {
    const rows = buildRows(
      [
        post('1', '~zod', DAY, [text('a')]),
        post('2', '~zod', DAY + 1000, [text('b')]),
      ],
      { resolveName, currentUserId, hasOlderPosts: true, anchorPostId: '1' }
    );
    expect(rows.map((row) => row.key)).toEqual(['1', '2']);
  });

  it('gives an activity row its own hosted row and lets it open the day', () => {
    const activityRow = {
      kind: 'activity' as const,
      row: { key: 'files:1', lastAt: DAY + 1000 },
      channel: { id: 'c' },
      signature: 's',
    } as unknown as PlacedActivity['trailing'][number];
    const posts = [
      post('1', '~zod', DAY - 86_400_000, [text('a')]),
      post('2', '~zod', DAY + 2000, [text('b')]),
    ];
    const cache = createNativeMessageRowCache();
    const alone = buildRows(posts, { resolveName, currentUserId, cache });
    expect(alone[1].dayDivider).not.toBeNull();
    const rows = buildRows(posts, {
      resolveName,
      currentUserId,
      cache,
      activity: {
        beforePost: new Map([['2', [activityRow]]]),
        trailing: [],
      },
    });
    expect(rows.map((row) => row.key)).toEqual(['1', 'activity:files:1', '2']);
    expect(rows[1]).toMatchObject({ hosted: true, noMenu: true, blocks: [] });
    // The activity row carries the day divider, and the message under it
    // names its author without a gap of its own.
    expect(rows[2].dayDivider).toBeNull();
    expect(rows[2].author).not.toBeNull();
    expect(rows[2].startsBlock).toBe(false);
    expect([...nativeRowContactIds(rows)]).toEqual(['~zod']);
  });

  it('writes one line per row and keeps the lines of rows that stay', () => {
    const cache = createNativeMessageRowCache();
    const posts = [
      post('1', '~zod', DAY, [text('two\nlines')]),
      post('2', '~zod', DAY + 1000, [text('b')]),
    ];
    const options = { resolveName, currentUserId, cache };
    const rows = buildRows(posts, options);
    const lines = nativeRowsJson(rows).split('\n');
    expect(lines.map((line) => JSON.parse(line))).toEqual(rows);

    const edited = buildRows(
      [posts[0], post('2', '~zod', DAY + 1000, [text('c')])],
      options
    );
    const editedLines = nativeRowsJson(edited).split('\n');
    expect(editedLines[0]).toBe(lines[0]);
    expect(editedLines[1]).not.toBe(lines[1]);
  });

  it('names the author once per run and starts a block on a new author', () => {
    const rows = buildRows(
      [
        post('1', '~zod', DAY, [text('a')]),
        post('2', '~zod', DAY + 1000, [text('b')]),
        post('3', '~bus', DAY + 2000, [text('c')]),
      ],
      { resolveName, currentUserId }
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
    const [row] = buildRows(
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
      { resolveName, currentUserId }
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
    const rows = buildRows(
      [
        post('1', '~zod', DAY, [text('a')]),
        post('2', '~bus', DAY + 1, [text('b')]),
      ],
      { resolveName, currentUserId, firstUnreadId: '2', unreadCount: 1 }
    );
    expect(rows[1].unreadDivider).toMatch(/ • 1 new message$/);
    expect(rows[1].dayDivider).toBeNull();
    expect(rows[1].author?.name).toBe('~BUS');
  });

  it('changes the hash only when the row changes', () => {
    const build = (body: string) =>
      buildRows([post('1', '~zod', DAY, [text(body)])], {
        resolveName,
        currentUserId,
      })[0].hash;
    expect(build('a')).toBe(build('a'));
    expect(build('a')).not.toBe(build('b'));
  });

  it('reuses cached rows until the post, its neighbour or the options change', () => {
    const cache = createNativeMessageRowCache();
    const a = post('1', '~zod', DAY, [text('a')]);
    const b = post('2', '~zod', DAY + 1000, [text('b')]);
    const first = buildRows([a, b], {
      resolveName,
      currentUserId,
      cache,
    });
    const again = buildRows([a, b], {
      resolveName,
      currentUserId,
      cache,
    });
    expect(again[0]).toBe(first[0]);
    expect(again[1]).toBe(first[1]);

    const edited = { ...a, content: JSON.stringify([text('a2')]) };
    const afterEdit = buildRows([edited, b], {
      resolveName,
      currentUserId,
      cache,
    });
    expect(afterEdit[0]).not.toBe(first[0]);
    expect(afterEdit[1]).not.toBe(first[1]);

    const unread = buildRows([edited, b], {
      resolveName,
      currentUserId,
      cache,
      firstUnreadId: '2',
    });
    expect(unread[1].unreadDivider).not.toBeNull();
  });

  it('presses a legacy shortcode reaction by its stored value', () => {
    // ReactionsDisplay removes the user's reaction only when the pressed value
    // equals the stored one, so the row must send the shortcode, not the emoji.
    const [row] = buildRows(
      [
        {
          ...post('1', '~bus', DAY, [text('a')]),
          reactions: [{ contactId: '~zod', postId: '1', value: ':+1:' }],
        },
      ],
      { resolveName, currentUserId }
    );
    expect(row.reactions).toEqual([
      { value: ':+1:', emoji: '👍', count: 1, mine: true },
    ]);
  });

  it('opens no menu on a deleted message, and shows a failed edit as it was', () => {
    const rows = buildRows(
      [
        { ...post('1', '~bus', DAY, [text('a')]), isDeleted: true },
        {
          ...post('2', '~bus', DAY + 1000, [text('new')]),
          editStatus: 'failed',
          lastEditContent: JSON.stringify([text('old')]),
        },
      ],
      { resolveName, currentUserId }
    );
    expect(rows[0].noMenu).toBe(true);
    expect(rows[1].noMenu).toBeUndefined();
    expect(rows[1].blocks).toEqual([{ type: 'text', runs: [{ text: 'old' }] }]);
  });

  it('marks my reaction and summarises replies and edits under a message', () => {
    const [row] = buildRows(
      [
        {
          ...post('1', '~bus', DAY, [text('a')]),
          reactions: [
            { contactId: '~zod', postId: '1', value: '👍' },
            { contactId: '~bus', postId: '1', value: '👍' },
            { contactId: '~bus', postId: '1', value: '❤️' },
          ],
          replyCount: 2,
          replyTime: DAY + 1000,
          replyContactIds: ['~bus'],
        },
      ],
      { resolveName, currentUserId }
    );
    expect(row.reactions).toEqual([
      { value: '👍', emoji: '👍', count: 2, mine: true },
      { value: '❤️', emoji: '❤️', count: 1 },
    ]);
    expect(row.summary?.replies).toMatchObject({
      label: '2 replies',
      contactIds: ['~bus'],
    });
    expect(row.summary?.edited).toBeUndefined();
  });

  it('puts "Edited" on the author line when there is one, under the message when not', () => {
    const rows = buildRows(
      [
        { ...post('1', '~zod', DAY, [text('a')]), isEdited: true },
        { ...post('2', '~zod', DAY + 1000, [text('b')]), isEdited: true },
      ],
      { resolveName, currentUserId }
    );
    expect(rows[0].author?.edited).toBe(true);
    expect(rows[0].summary).toBeUndefined();
    expect(rows[1].author).toBeNull();
    expect(rows[1].summary?.edited).toBe(true);
  });

  it('shows a hidden message as a notice, without its author or content', () => {
    const [row] = buildRows(
      [{ ...post('1', '~zod', DAY, [text('secret')]), hidden: true }],
      { resolveName, currentUserId }
    );
    expect(row.notice).toEqual({
      label: 'Message hidden or flagged.',
      action: 'Show anyway',
    });
    expect(row.author).toBeNull();
    expect(row.blocks).toEqual([]);
  });

  it('maps headers, quotes, lists, rules, big emoji and images to their own blocks', () => {
    const [row] = buildRows(
      [
        post('1', '~zod', DAY, [
          { block: { header: { tag: 'h2', content: ['Title'] } } },
          { inline: [{ blockquote: ['quoted'] }] },
          {
            block: {
              listing: {
                list: {
                  type: 'ordered',
                  contents: [],
                  items: [{ item: ['one'] }, { item: ['two'] }],
                },
              },
            },
          },
          { block: { rule: null } },
          {
            block: {
              image: { src: 'https://x/y.png', width: 0, height: 0, alt: '' },
            },
          },
        ]),
      ],
      { resolveName, currentUserId }
    );
    expect(row.blocks.map((b) => b.type)).toEqual([
      'header',
      'blockquote',
      'list',
      'rule',
      'image',
    ]);
    expect(row.blocks[0]).toMatchObject({
      level: 2,
      runs: [{ text: 'Title' }],
    });
    const list = row.blocks[2];
    expect(
      list.type === 'list' && list.list.items.map((i) => i.marker)
    ).toEqual(['1.', '2.']);
    expect(row.blocks[4]).toEqual({
      type: 'image',
      src: 'https://x/y.png',
      width: 0,
      height: 0,
      press: 'image\u001fhttps://x/y.png',
    });
  });

  it('describes link previews by domain, falling back to it for the site name', () => {
    const [row] = buildRows(
      [
        post('1', '~zod', DAY, [
          { block: { link: { url: 'https://tlon.io/a', meta: {} } } },
          { block: { link: { url: 'not a url', meta: {} } } },
        ]),
      ],
      { resolveName, currentUserId }
    );
    expect(row.blocks[0]).toEqual({
      type: 'link',
      domain: 'tlon.io',
      valid: true,
      siteName: 'tlon.io',
      title: 'https://tlon.io/a',
      description: null,
      image: null,
      press: 'url\u001fhttps://tlon.io/a',
    });
    expect(row.blocks[1]).toMatchObject({ type: 'link', valid: false });
    expect(row.blocks[1]).not.toHaveProperty('press');
  });

  it('draws a quote from its lookup, rebuilding only rows whose quote changed', () => {
    const quoted = post('9', '~bus', DAY - 5000, [text('original')]);
    const cite = {
      block: { cite: { chan: { nest: 'chat/~bus/general', where: '/msg/9' } } },
    };
    const posts = [
      post('1', '~zod', DAY, [cite, text('look')]),
      post('2', '~zod', DAY + 1000, [text('plain')]),
    ];
    const cache = createNativeMessageRowCache();
    let data: NativeReferenceData = LOADING_REFERENCE;
    const build = () =>
      buildRows(posts, {
        resolveName,
        currentUserId,
        cache,
        // A new lookup each build, as the hook's is whenever a result lands.
        lookupReference: () => data,
      });

    const loading = build();
    expect(loading[0].blocks[0]).toEqual({
      type: 'reference',
      header: { label: 'Chat Post', icon: 'chat' },
      skeleton: { message: 'Loading remote content...' },
      press: 'ref\u001fpost:chat/~bus/general:9:',
    });
    expect(build()[0]).toBe(loading[0]);

    data = {
      status: 'post',
      post: quoted,
      channelTitle: null,
      isLoading: false,
      isError: false,
    };
    const loaded = build();
    expect(loaded[0].blocks[0]).toEqual({
      type: 'reference',
      header: { label: 'Chat Post', icon: 'chat' },
      content: {
        kind: 'post',
        authorId: '~bus',
        author: '~BUS',
        blocks: [{ type: 'text', runs: [{ text: 'original' }] }],
      },
      press: 'ref\u001fpost:chat/~bus/general:9:',
    });
    expect(loaded[0]).not.toBe(loading[0]);
    expect(loaded[1]).toBe(loading[1]);

    data = { ...data, channelTitle: 'General' };
    const titled = build();
    expect(titled[0].blocks[0]).toMatchObject({
      header: { label: 'General', icon: 'chat' },
    });
    expect(titled[1]).toBe(loaded[1]);

    data = { ...data, post: null };
    expect(build()[0].blocks[0]).toMatchObject({
      header: { label: 'Chat Post', icon: 'chat' },
      skeleton: { message: 'Content not available' },
    });
  });

  it('leaves a quote inside a quote out, keeping its wrapper', () => {
    const inner = {
      block: { cite: { chan: { nest: 'chat/~bus/general', where: '/msg/8' } } },
    };
    const quoted = post('9', '~bus', DAY - 5000, [inner, text('original')]);
    const [row] = buildRows(
      [
        post('1', '~zod', DAY, [
          {
            block: {
              cite: { chan: { nest: 'heap/~bus/pics', where: '/curio/9' } },
            },
          },
        ]),
      ],
      {
        resolveName,
        currentUserId,
        lookupReference: () => ({
          status: 'post',
          channelTitle: 'Photos',
          post: quoted,
          isLoading: false,
          isError: false,
        }),
      }
    );
    expect(row.blocks[0]).toMatchObject({
      header: { label: 'Photos', icon: 'gallery' },
      content: { blocks: [{ type: 'empty' }, { type: 'text' }] },
    });
  });

  it('shows a skeleton under a reference as Reference does', () => {
    const item = {
      icon: {
        image: null,
        fallback: { kind: 'faces' as const, contactIds: ['~nec', '~bud'] },
      },
      title: 'Tlon Local',
      subtitle: 'Building',
    };
    const story = [
      { block: { cite: { group: '~bus/tlon' } } },
      { block: { cite: { chan: { nest: 'chat/~bus/gone', where: '/' } } } },
      { block: { cite: { desk: { flag: '~zod/diary', where: '~zod' } } } },
    ];
    const [row] = buildRows([post('1', '~zod', DAY, story)], {
      resolveName,
      currentUserId,
      lookupReference: (reference) =>
        reference.referenceType === 'group'
          ? { status: 'group', item, isLoading: false, isError: true }
          : { status: 'channel', item: null, title: 'gone', isLoading: false },
    });
    expect(row.blocks).toEqual([
      {
        type: 'reference',
        header: { label: 'Workspace', icon: 'group' },
        content: { kind: 'listItem', ...item },
        skeleton: { message: 'Content not available', error: true },
        press: 'ref\u001fgroup:~bus/tlon',
      },
      {
        type: 'reference',
        header: { label: 'Channel', icon: 'chat' },
        skeleton: { message: 'gone', error: true },
        press: 'ref\u001fchannel:chat/~bus/gone',
      },
      {
        type: 'reference',
        header: null,
        skeleton: {
          message: 'App references are not yet supported',
          error: true,
        },
      },
    ]);
    expect([...nativeRowContactIds([row])]).toEqual(['~zod', '~nec', '~bud']);
  });

  it('turns a Markdown table into rows of cells with their alignment', () => {
    const table = {
      inline: [
        '| Item | Due |',
        { break: null },
        '| :--- | ---: |',
        { break: null },
        '| **Ship** | Friday |',
      ],
    };
    const [row] = buildRows([post('1', '~zod', DAY, [table])], {
      resolveName,
      currentUserId,
    });
    expect(row.blocks).toEqual([
      {
        type: 'table',
        cells: [
          [[{ text: 'Item' }], [{ text: 'Due' }]],
          [[{ text: 'Ship', bold: true }], [{ text: 'Friday' }]],
        ],
        align: ['left', 'right'],
      },
    ]);
  });

  it("shows a post's cards once its controller reports, and none before", () => {
    const a2ui = { type: 'a2ui', a2ui: [] } as unknown as A2UIBlockData;
    const card: NativeCard = {
      node: { kind: 'divider', color: '#e5e5e5' },
      retry: null,
    };
    const message = post('1', '~zod', DAY, [text('fallback')]);
    const without = buildRows([message], {
      resolveName,
      currentUserId,
      lookupCards: () => null,
    });
    expect(without[0].blocks).toEqual([
      { type: 'text', runs: [{ text: 'fallback' }] },
    ]);
    const [row] = buildRows([message], {
      resolveName,
      currentUserId,
      lookupCards: () => ({ content: [a2ui], cards: new Map([[a2ui, card]]) }),
    });
    expect(row.blocks).toEqual([
      { type: 'card', node: card.node, retry: null },
      { type: 'space' },
    ]);
  });
});
