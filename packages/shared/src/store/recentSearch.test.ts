import type { Post } from '@tloncorp/api';
import { expect, test } from 'vitest';

import {
  mergeChannelPreview,
  recentMessages,
  searchPreview,
} from './recentSearch';
import {
  combineSearchHits,
  type Directory,
  type SearchFilters,
} from './searchResults';
import { oneEdit } from './searchText';

const post: Post = {
  id: '10',
  type: 'chat',
  channelId: 'chat/~bus/work',
  textContent: 'Search plan for launch',
  authorId: '~bus',
  sentAt: 10,
  receivedAt: 10,
};
const other = { ...post, channelId: 'chat/~bus/other' };
const reply: Post = {
  ...post,
  id: '11',
  parentId: '10',
  authorId: '~zod',
  type: 'reply',
  sentAt: 11,
  textContent: 'Reserve samples Monday',
};
const directory: Directory = {
  rooms: [post, other].map((p) => ({
    id: p.channelId,
    groupId: p.channelId.slice(5),
    type: 'chat',
    groupTitle: null,
    title: null,
  })),
  people: [{ id: '~zod', name: 'Zed', blocked: false }],
};
const all: SearchFilters = { kind: 'all', since: 0, from: '' };
const find = recentMessages(
  searchPreview([{ ...post, replies: [reply] }, other])
);

test.each([
  'serch',
  'searh',
  'saerch',
  'ssearch',
  'searche',
  'searxh',
  'esarch',
])('recognizes a single edit in %s', (word) => {
  expect(oneEdit(word, 'search')).toBe(true);
  expect(oneEdit('search', word)).toBe(true);
  expect(find(word, false)).toHaveLength(2);
});
test.each(['', 'serc', 'searrhc', 'searxxx', 'xearchy', 'search', 'srecah'])(
  'rejects non-edits and multiple edits in %s',
  (word) => {
    expect(oneEdit(word, 'search')).toBe(false);
  }
);
test('requires every term, keeps quotes literal and leaves identifiers intact', () => {
  expect(find('serch luanch', false)).toHaveLength(2);
  expect(find('serch monday', false)).toEqual([]);
  expect(find('serch', true)).toEqual([]);
  expect(find('search plan', true)).toHaveLength(2);
  expect(find('plan for launch', true)).toHaveLength(2);
  expect(find('plna', false)).toEqual([]);
  const onIds = recentMessages(
    searchPreview([
      {
        ...post,
        textContent: '~search @search #5search ops-search search_1 searché',
      },
    ])
  );
  expect(onIds('serch', false)).toEqual([]);
  expect(onIds('search', false)).toHaveLength(1);
});
test('same id in two rooms, literal ranking, scope and duplicate hits', () => {
  const hits = find('serch', false);
  const exact = { ...hits[0], id: '9', snippet: 'serch', time: 4 };
  const remote = { ...hits[0], score: 10002 };
  const results = combineSearchHits(
    directory,
    all,
    'serch',
    [],
    [remote],
    [...hits, exact]
  );
  expect(results).toHaveLength(3);
  expect(results[0].id).toBe('9');
  expect(new Set(results.map((r) => r.key))).toHaveLength(3);
  const filters = { ...all, groupId: '~bus/other' };
  expect(
    combineSearchHits(directory, filters, 'serch', [], [remote], hits)
  ).toMatchObject([{ channelId: other.channelId }]);
  expect(
    combineSearchHits(
      { ...directory, rooms: [] },
      all,
      'serch',
      [],
      [remote],
      hits
    )
  ).toEqual([]);
});
test.each(['dicsussed inventory', 'discussed inventory'])(
  'prefers the topic to a later reference for %s, including after the index responds',
  (query) => {
    const preview = recentMessages(
      searchPreview([
        {
          ...post,
          id: '1',
          textContent:
            'We discussed the poster and checked inventory twice. Inventory.',
        },
        {
          ...post,
          id: '2',
          sentAt: 2,
          textContent: 'We discussed the inventory.',
        },
        {
          ...post,
          id: '3',
          sentAt: 1,
          textContent: 'We discussed the inventory and adjusted inventory.',
        },
      ])
    )(query, false);
    const indexed = preview.map((hit) => ({
      ...hit,
      score: hit.id === '2' ? 20202 : 20210,
    }));
    const rank = (hits: typeof indexed) =>
      combineSearchHits(directory, all, query, [], hits, preview).map(
        (r) => r.id
      );
    expect(rank([])).toEqual(['2', '3', '1']);
    expect(rank(indexed)).toEqual(['3', '2', '1']);
  }
);
test('literal spelling wins, followed by adjacent and then close corrected words', () => {
  const query = 'dicsussed inventory';
  const rows = [
    'We discussed. Later we counted inventory.',
    'We discussed the inventory.',
    'We discussed funding and then discussed inventory.',
    'We dicsussed a poster and later counted inventory.',
  ];
  const local = recentMessages(
    searchPreview(
      rows.map((textContent, i) => ({
        ...post,
        id: String(i),
        sentAt: 10 - i,
        textContent,
      }))
    )
  )(query, false);
  expect(
    combineSearchHits(directory, all, query, [], [], local).map((r) => r.id)
  ).toEqual(['3', '2', '1', '0']);
});
test('does not reward reversed words, mentions or matches split across title and text', () => {
  const hit = find('serch', false)[0];
  const hits = [
    { ...hit, id: '1', snippet: 'Discussed the inventory.' },
    { ...hit, id: '2', snippet: 'Inventory discussed.' },
    { ...hit, id: '3', snippet: '@discussed inventory.' },
    { ...hit, id: '4', title: 'Discussed', snippet: 'Inventory.' },
  ].map((row, i) => ({ ...row, time: i, score: 20202 }));
  expect(
    combineSearchHits(directory, all, 'dicsussed inventory', [], hits, []).map(
      (r) => r.id
    )
  ).toEqual(['1', '4', '3', '2']);
});
test('corrected replies retain navigation and respect date, author, blocked contacts and hidden parents', () => {
  const hits = find('sampels', false);
  const run = (filters: Partial<SearchFilters>, dir = directory) =>
    combineSearchHits(dir, { ...all, ...filters }, 'sampels', [], [], hits);
  expect(run({ from: 'zed' })).toMatchObject([
    { parentId: '10', parentAuthor: '~bus', authorId: '~zod', id: '11' },
  ]);
  expect(run({ since: 12 })).toEqual([]);
  expect(run({ from: 'bus' })).toEqual([]);
  expect(run({ kind: 'dms' })).toEqual([]);
  expect(
    run(
      {},
      { ...directory, people: [{ ...directory.people[0], blocked: true }] }
    )
  ).toEqual([]);
  for (const hidden of [
    { hidden: true },
    { isDeleted: true },
    { deletedAt: 9 },
  ]) {
    expect(searchPreview([{ ...post, ...hidden, replies: [reply] }])).toEqual(
      []
    );
    expect(
      searchPreview([{ ...post, replies: [{ ...reply, ...hidden }] }])
    ).toHaveLength(1);
  }
});

test.each(['dm', 'groupDm'] as const)(
  '%s replies need the parent author to open a thread',
  (type) => {
    const channelId = type === 'dm' ? '~bus' : '0v4';
    const room = { ...directory.rooms[0], id: channelId, groupId: null, type };
    const hit = { ...find('samples', false)[0], channelId };
    const cached = { ...hit, parentAuthor: undefined };
    const search = (indexed: (typeof hit)[]) =>
      combineSearchHits(
        { ...directory, rooms: [room] },
        { ...all, channelId },
        'samples',
        [],
        indexed,
        [cached]
      );
    expect(search([])).toEqual([]);
    expect(search([hit])).toMatchObject([
      { parentId: '10', parentAuthor: '~bus', authorId: '~zod' },
    ]);
  }
);

test('a chat outline updates the same post once without dropping live replies', () => {
  const initial = searchPreview([{ ...post, replies: [reply] }, other]);
  expect(mergeChannelPreview(initial, undefined)).toBe(initial);
  const outline = {
    channelId: post.channelId,
    rows: searchPreview([{ ...post, textContent: 'Revised' }]),
    postIds: [post.id],
  };
  expect(mergeChannelPreview(initial, outline)).toMatchObject([
    { id: post.id, snippet: 'Revised' },
    { id: reply.id, parentId: post.id },
  ]);
  // A tombstone in the outline wins over both the old parent and reply.
  expect(mergeChannelPreview(initial, { ...outline, rows: [] })).toEqual([]);
  expect(
    mergeChannelPreview(initial, { ...outline, rows: [], postIds: [] })
  ).toEqual(initial.slice(0, 2));
});
