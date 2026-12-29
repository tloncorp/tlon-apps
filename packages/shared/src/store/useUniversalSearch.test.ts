import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  getChannelPosts,
  getInitialPosts,
  getSearchIndexStatus,
  searchIndex,
} from '@tloncorp/api';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { getRecentSearchMessages, getSearchMessages } from '../db';
import { invalidateTables } from '../db/changeListener';
import type { Directory } from './searchResults';
import { updateSession } from './session';
import { useUniversalSearch } from './useUniversalSearch';

vi.mock('@tloncorp/api', () => ({
  getChannelPosts: vi.fn(async () => ({ posts: [] })),
  getInitialPosts: vi.fn(async () => []),
  getSearchIndexStatus: vi.fn(async () => ({ pending: 0 })),
  searchIndex: vi.fn(async () => ({ hits: [] })),
}));

let groupsVersion: string | undefined;
vi.mock('../db/reactQuery', () => ({
  get queryClient() {
    return client;
  },
}));
vi.mock('../db', () => {
  const meta = { tableDependencies: [] };
  return {
    appInfo: { useStorageItem: () => ({ value: { groupsVersion } }) },
    getSearchDirectory: Object.assign(
      async () => ({
        rooms: testRooms,
        people: testPeople,
      }),
      { meta }
    ),
    getSearchMessages: Object.assign(
      vi.fn(async () => []),
      { meta: { tableDependencies: ['posts'] } }
    ),
    getRecentSearchMessages: Object.assign(
      vi.fn(async () => []),
      { meta }
    ),
    getSearchNotes: Object.assign(
      vi.fn(async () => []),
      { meta: { tableDependencies: ['notesNotes', 'notesNotebooks'] } }
    ),
    getSearchFiles: { meta },
  };
});

const matchPage = {
  hits: [
    {
      kind: 'message' as const,
      id: '1',
      channelId: 'chat/~zod/test',
      score: 1,
      author: '~zod',
      time: 1,
      title: '',
      snippet: 'search plan',
      context: '',
      parentId: undefined,
      parentAuthor: undefined,
    },
  ],
  next: undefined,
};

const chat = { id: 'chat/~zod/test', groupId: '~zod/test', type: 'chat' };
let testRooms: (typeof chat)[];
let testPeople: Directory['people'];
let selected: { groupId?: string; channelId?: string; from?: string };
let prefetchChannel: boolean;
let disableNicknames: boolean;
let enabled: boolean;
let current: ReturnType<typeof useUniversalSearch>;
function Search({ input }: { input: string }) {
  const search = useUniversalSearch(
    '~zod',
    input,
    {
      kind: 'all',
      from: '',
      since: 0,
      ...selected,
    },
    { prefetchChannel, disableNicknames, enabled }
  );
  React.useLayoutEffect(() => {
    current = search;
  });
  const { results, loading } = search;
  return (
    results.map((r) => r.snippet).join(',') || (loading ? 'loading' : 'empty')
  );
}

let client: QueryClient;
let renderer: ReactTestRenderer | undefined;
function render(input: string) {
  const tree = React.createElement(
    QueryClientProvider,
    { client },
    React.createElement(Search, { input })
  );
  act(() => {
    if (renderer) renderer.update(tree);
    else renderer = create(tree);
  });
}
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(async () => {
  groupsVersion = '12.7.0';
  testRooms = [chat];
  testPeople = [];
  selected = {};
  prefetchChannel = false;
  disableNicknames = false;
  enabled = true;
  updateSession({ hiddenPostIds: new Set() });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({
    toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'],
  });
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  render('');
  await advance(5);
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  updateSession(null);
  client.clear();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a multiword @mention uses one ship ID for the preview, SQLite and the ship index', async () => {
  testPeople = [
    { id: '~zod', name: 'Astra Moon', blocked: false },
    { id: '~ten', name: 'Alice', blocked: false },
  ];
  const cached = {
    ...matchPage.hits[0],
    author: '~ten',
    snippet: 'bright violet ~zod',
    parentId: null,
    parentAuthor: null,
  };
  vi.mocked(getRecentSearchMessages).mockResolvedValueOnce([cached]);
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['searchDirectory'] });
    await client.invalidateQueries({ queryKey: ['recentSearchMessages'] });
  });
  await advance(10);
  render('@Astra Moon');
  expect(renderer?.toJSON()).toBe('bright violet @Astra Moon');
  await advance(200);
  expect(getSearchMessages).toHaveBeenCalledWith(
    expect.objectContaining({ words: ['~zod'] })
  );
  expect(vi.mocked(searchIndex).mock.calls[0][0]).toBe('~zod');

  disableNicknames = true;
  render('@Astra Moon');
  expect(current.results[0]).toMatchObject({
    author: '~ten',
    snippet: 'bright violet ~zod',
  });
  disableNicknames = false;

  testPeople = [{ id: '~zod', name: 'Orion Finch', blocked: false }];
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['searchDirectory'] });
  });
  await advance(200);
  expect(renderer?.toJSON()).toBe('empty');
  render('"bright violet @Orion Finch"');
  expect(renderer?.toJSON()).toBe('bright violet @Orion Finch');
});

test.each(['notesNotes', 'notesNotebooks', 'posts'] as const)(
  'an open search drops a deleted indexed result after a %s write',
  async (table) => {
    const book = { ...chat, id: 'notes/~zod/book', type: 'notes' };
    testRooms = [chat, book];
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['searchDirectory'] });
    });
    await advance(10);
    const hit = matchPage.hits[0];
    vi.mocked(searchIndex).mockResolvedValueOnce({
      ...matchPage,
      hits: [
        table === 'posts'
          ? hit
          : { ...hit, kind: 'note', channelId: book.id, id: 1 },
      ],
    });
    render('search');
    await advance(300);
    expect(renderer?.toJSON()).toBe('search plan');

    invalidateTables(new Set([table]));
    await advance(60);
    expect(searchIndex).toHaveBeenCalledTimes(2);
    expect(renderer?.toJSON()).toBe('empty');
  }
);

test('a covered search refreshes invalidated hits only when it regains focus', async () => {
  vi.mocked(searchIndex).mockResolvedValueOnce(matchPage);
  render('search');
  await advance(300);
  enabled = false;
  render('search');
  invalidateTables(new Set(['posts']));
  await advance(300);
  expect(searchIndex).toHaveBeenCalledTimes(1);
  enabled = true;
  render('search');
  await advance(300);
  expect(searchIndex).toHaveBeenCalledTimes(2);
  expect(current.results).toEqual([]);
});

test('a failed refresh does not restore the old indexed result', async () => {
  vi.mocked(searchIndex)
    .mockResolvedValueOnce(matchPage)
    .mockRejectedValueOnce(new Error('offline'));
  render('search');
  await advance(300);
  expect(renderer?.toJSON()).toBe('search plan');
  invalidateTables(new Set(['posts']));
  await advance(60);
  expect(current.error).toBeTruthy();
  expect(current.results).toEqual([]);
});

test('a typing burst starts only the final word on disk and on the ship', async () => {
  render('serac');
  await advance(20);
  render('serach');
  await advance(20);
  expect(getSearchMessages).not.toHaveBeenCalled();
  expect(searchIndex).not.toHaveBeenCalled();
  expect(renderer?.toJSON()).toBe('loading');
  await advance(10);
  expect(searchIndex).toHaveBeenCalledTimes(1);
  expect(getSearchMessages).not.toHaveBeenCalled();
  await advance(30);
  await advance(10);
  expect(getSearchMessages).toHaveBeenCalledTimes(1);
  expect(vi.mocked(searchIndex).mock.calls.map(([q]) => q)).toEqual(['serach']);
  await advance(200);
  expect(searchIndex).toHaveBeenCalledTimes(1);
});

test.each([undefined, '12.6.0'])(
  'spelling lookups stay local on an unsupported desk (%s)',
  async (version) => {
    groupsVersion = version;
    render('serach');
    await advance(60);
    await advance(10);
    expect(renderer?.toJSON()).toBe('empty');
    await advance(190);
    expect(getSearchMessages).toHaveBeenCalledTimes(1);
    expect(getSearchIndexStatus).not.toHaveBeenCalled();
    expect(searchIndex).not.toHaveBeenCalled();
  }
);

test('clearing a pending typo cancels it without delaying the next word', async () => {
  render('serach');
  await advance(20);
  render('');
  await advance(25);
  expect(searchIndex).not.toHaveBeenCalled();
  render('orhcard');
  await advance(60);
  expect(vi.mocked(searchIndex).mock.calls.map(([q]) => q)).toEqual([
    'orhcard',
  ]);
});

test('a short prefix does not reserve the next spelling request', async () => {
  render('sea');
  await advance(100);
  expect(searchIndex).not.toHaveBeenCalled();
  await advance(80);
  expect(searchIndex).toHaveBeenCalledTimes(1);
  vi.mocked(getSearchMessages).mockImplementationOnce(
    () => new Promise(() => {})
  );
  render('orhcard');
  await advance(60);
  expect(vi.mocked(searchIndex).mock.calls.map(([q]) => q)).toEqual([
    'sea',
    'orhcard',
  ]);
});

test('a quoted phrase still displays cached matches before requesting the index', async () => {
  vi.mocked(getSearchMessages).mockResolvedValueOnce([
    {
      id: '1',
      channelId: 'chat/~zod/test',
      author: '~zod',
      time: 1,
      parentId: null,
      parentAuthor: null,
      title: null,
      snippet: 'search plan',
    },
  ]);
  render('"search"');
  await advance(60);
  await advance(10);
  expect(searchIndex).not.toHaveBeenCalled();
  expect(renderer?.toJSON()).toBe('search plan');
  await advance(110);
  expect(searchIndex).toHaveBeenCalledTimes(1);
});

test('completed prefixes do not make a new correction wait', async () => {
  render('serac');
  await advance(50);
  render('serach');
  await advance(50);
  render('seraches');
  await advance(50);
  expect(vi.mocked(searchIndex).mock.calls.map(([q]) => q)).toEqual([
    'serac',
    'serach',
    'seraches',
  ]);
});

test('an empty prefix stays pending while a correction can show immediately', async () => {
  render('serac');
  await advance(60);
  await advance(175);
  expect(renderer?.toJSON()).toBe('loading');
  vi.mocked(searchIndex).mockResolvedValueOnce(matchPage);
  render('serach');
  await advance(60);
  await advance(10);
  expect(renderer?.toJSON()).toBe('search plan');
});

test('a scoped Android prefix stays pending across paced keys without holding hits', async () => {
  selected = { groupId: chat.groupId };
  prefetchChannel = true;
  render('serac');
  await advance(70);
  await advance(250);
  expect(renderer?.toJSON()).toBe('loading');
  vi.mocked(searchIndex).mockResolvedValueOnce(matchPage);
  render('serach');
  await advance(70);
  await advance(10);
  expect(renderer?.toJSON()).toBe('search plan');
  expect(searchIndex).toHaveBeenCalledTimes(2);
});

test('a scoped Android miss settles once after the last edit', async () => {
  selected = { channelId: chat.id };
  prefetchChannel = true;
  render('nonse');
  await advance(70);
  await advance(245);
  render('nonsen');
  await advance(70);
  await advance(250);
  expect(renderer?.toJSON()).toBe('loading');
  await advance(65);
  expect(renderer?.toJSON()).toBe('empty');
  expect(searchIndex).toHaveBeenCalledTimes(2);
});

test('a genuine miss appears after the last edit settles', async () => {
  render('nonse');
  await advance(110);
  render('nonsen');
  await advance(100);
  await advance(120);
  expect(renderer?.toJSON()).toBe('loading');
  await advance(40);
  expect(renderer?.toJSON()).toBe('empty');
  expect(searchIndex).toHaveBeenCalledTimes(2);
});

test('retyping a cleared miss starts a fresh pause', async () => {
  render('serac');
  await advance(60);
  await advance(210);
  expect(renderer?.toJSON()).toBe('empty');
  render('');
  await advance(10);
  render('serac');
  await advance(70);
  expect(renderer?.toJSON()).toBe('loading');
  await advance(200);
  expect(renderer?.toJSON()).toBe('empty');
});

test('two slow prefixes defer later edits until a pause, even if neither settles', async () => {
  vi.mocked(searchIndex)
    .mockImplementationOnce(() => new Promise(() => {}))
    .mockImplementationOnce(() => new Promise(() => {}));
  const word = 'nonsensical';
  for (let i = 1; i <= word.length; i++) {
    render(word.slice(0, i));
    await advance(50);
    await advance(30);
  }
  expect(searchIndex).toHaveBeenCalledTimes(2);
  await advance(100);
  expect(vi.mocked(searchIndex).mock.calls.map(([q]) => q)).toEqual([
    'nonse',
    'nonsen',
    word,
  ]);
});

test('a failed prefix releases the next correction without failing it', async () => {
  vi.mocked(searchIndex)
    .mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      throw new Error('prefix failed');
    })
    .mockImplementationOnce(() => new Promise(() => {}));
  for (const word of ['orhca', 'orhcar', 'orhcard']) {
    render(word);
    await advance(50);
  }
  expect(searchIndex).toHaveBeenCalledTimes(2);
  await advance(50);
  expect(vi.mocked(searchIndex).mock.calls.at(-1)?.[0]).toBe('orhcard');
  expect(renderer?.toJSON()).toBe('loading');
  await advance(160);
  expect(renderer?.toJSON()).toBe('empty');
});

test('a long sequence of edits cannot delay a new search after a pause', async () => {
  for (const word of [
    'alpha',
    'alphe',
    'alphas',
    'alphan',
    'alphabet',
    'alphabets',
  ]) {
    render(word);
    await advance(110);
  }
  render('');
  await advance(450);
  render('serach');
  await advance(60);
  expect(vi.mocked(searchIndex).mock.calls.at(-1)?.[0]).toBe('serach');
});

test('a late correction cannot put a superseded result back on screen', async () => {
  vi.mocked(searchIndex).mockImplementationOnce(async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return matchPage;
  });
  render('serch');
  await advance(60);
  render('orchard');
  await advance(200);
  expect(renderer?.toJSON()).toBe('loading');
  await advance(60);
  expect(renderer?.toJSON()).toBe('empty');
  await advance(150);
  expect(renderer?.toJSON()).toBe('empty');
});

test('short prefixes wait for the burst to finish without delaying a local correction', async () => {
  const cached = { ...matchPage.hits[0], parentId: null, parentAuthor: null };
  vi.mocked(getRecentSearchMessages).mockResolvedValueOnce([cached]);
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['recentSearchMessages'] });
  });
  await advance(10);
  render('s');
  await advance(20);
  expect(renderer?.toJSON()).toBe('loading');
  render('sear');
  await advance(20);
  expect(renderer?.toJSON()).toBe('loading');
  render('serch');
  expect(renderer?.toJSON()).toBe('search plan');
  expect(searchIndex).not.toHaveBeenCalled();
  render('sear');
  await advance(45);
  expect(renderer?.toJSON()).toBe('search plan');
});

test('a local correction stays visible through the exact scan and slow, overlapping pages', async () => {
  const cached = { ...matchPage.hits[0], parentId: null, parentAuthor: null };
  vi.mocked(getRecentSearchMessages).mockResolvedValueOnce([cached]);
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['recentSearchMessages'] });
  });
  await advance(10);
  const page = Array.from({ length: 5 }, (_, i) => ({
    ...matchPage.hits[0],
    id: String(i + 1),
    time: 10 - i,
    score: 10002,
    snippet: 'search plan ' + (i + 1),
  }));
  page[0].snippet = cached.snippet;
  vi.mocked(searchIndex)
    .mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { hits: page, next: 5 };
    })
    .mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return {
        hits: [
          page[2],
          { ...page[0], id: '6', snippet: 'search plan 6', time: 1 },
        ],
        next: 50,
      };
    });
  render('serch');
  expect(renderer?.toJSON()).toBe('search plan');
  const key = current.results[0].key;
  await advance(260);
  expect(renderer?.toJSON()).toBe('search plan');
  expect(searchIndex).toHaveBeenCalledWith('serch', 0, expect.anything(), 5);
  await advance(300);
  await advance(10);
  expect(current.results).toHaveLength(5);
  expect(current.results[0].key).toBe(key);
  expect(searchIndex).toHaveBeenCalledTimes(1);
  act(() => {
    current.fillFirstPage();
    current.fillFirstPage();
  });
  await advance(40);
  expect(searchIndex).toHaveBeenCalledTimes(2);
  expect(searchIndex).toHaveBeenLastCalledWith(
    'serch',
    5,
    expect.anything(),
    45
  );
  expect(current.results[0].key).toBe(key);
  await advance(320);
  await advance(10);
  expect(current.results).toHaveLength(6);
  expect(current.results[0].key).toBe(key);
  act(() => current.loadMore());
  await advance(20);
  expect(searchIndex).toHaveBeenLastCalledWith(
    'serch',
    50,
    expect.anything(),
    50
  );
  render('orchard');
  expect(current.results).toEqual([]);
  render('"serch"');
  expect(current.results).toEqual([]);
  expect(getInitialPosts).toHaveBeenCalledTimes(1);
});

test.each([false, true])(
  'continues past a filtered first page with channel preview %s',
  async (scoped) => {
    if (scoped) {
      prefetchChannel = true;
      selected = { groupId: chat.groupId };
    }
    const hidden = { ...matchPage.hits[0], channelId: 'elsewhere' };
    vi.mocked(searchIndex)
      .mockResolvedValueOnce({ hits: [hidden], next: 5 })
      .mockResolvedValueOnce(matchPage);
    render('serch');
    await advance(75);
    expect(renderer?.toJSON()).toBe('loading');
    await advance(215);
    await advance(10);
    expect(searchIndex).toHaveBeenLastCalledWith(
      'serch',
      5,
      expect.anything(),
      45
    );
    expect(renderer?.toJSON()).toBe('search plan');
  }
);

test('only a selected chat warms a deeper outline, once across edits', async () => {
  prefetchChannel = true;
  render('');
  await advance(10);
  expect(getChannelPosts).not.toHaveBeenCalled();
  selected = { groupId: chat.groupId };
  render('');
  await advance(10);
  expect(getChannelPosts).toHaveBeenCalledWith({
    channelId: chat.id,
    mode: 'newest',
    count: 200,
    includeReplies: false,
    skipGapFill: true,
  });
  render('singed');
  await advance(100);
  render('schedlued');
  await advance(100);
  expect(getChannelPosts).toHaveBeenCalledTimes(1);
  expect(getInitialPosts).toHaveBeenCalledTimes(1);
});

test('skip the preview on other clients, unsupported desks, DMs and multi-chat groups', async () => {
  selected = { groupId: chat.groupId };
  render('');
  await advance(10);
  groupsVersion = '12.6.0';
  prefetchChannel = true;
  render('');
  await advance(10);
  testRooms = [
    chat,
    { ...chat, id: 'chat/~zod/second' },
    { id: '~bus', groupId: '', type: 'dm' },
  ];
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['searchDirectory'] });
  });
  await advance(10);
  groupsVersion = '12.7.0';
  render('');
  await advance(10);
  selected = { channelId: '~bus' };
  render('');
  await advance(10);
  expect(getChannelPosts).not.toHaveBeenCalled();
  selected = { channelId: chat.id };
  render('');
  await advance(10);
  expect(getChannelPosts).toHaveBeenCalledTimes(1);
});

test.each(['pending', 'failed'])(
  'a %s outline cannot delay index results',
  async (state) => {
    prefetchChannel = true;
    selected = { channelId: chat.id };
    if (state === 'failed')
      vi.mocked(getChannelPosts).mockRejectedValueOnce(new Error('offline'));
    else
      vi.mocked(getChannelPosts).mockImplementationOnce(
        () => new Promise(() => {})
      );
    vi.mocked(searchIndex).mockResolvedValueOnce(matchPage);
    render('serach');
    await advance(65);
    await advance(10);
    expect(getChannelPosts).toHaveBeenCalledTimes(1);
    expect(current.error).toBeFalsy();
    expect(renderer?.toJSON()).toBe('search plan');
  }
);

test('a rapid edit in a deeper chat preview never paints the earlier word', async () => {
  const cached = { ...matchPage.hits[0], parentId: null, parentAuthor: null };
  vi.mocked(getRecentSearchMessages).mockResolvedValueOnce([
    { ...cached, id: '2', time: 2, snippet: 'schedule the meeting' },
    { ...cached, snippet: 'scheduled already' },
  ]);
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['recentSearchMessages'] });
  });
  await advance(10);
  prefetchChannel = true;
  selected = { channelId: chat.id };
  vi.mocked(getChannelPosts).mockImplementationOnce(
    () => new Promise(() => {})
  );
  render('schedule');
  await advance(15);
  expect(renderer?.toJSON()).toBe('loading');
  render('scheduled');
  await advance(25);
  expect(renderer?.toJSON()).toBe('loading');
  await advance(20);
  expect(current.results[0]?.snippet).toBe('scheduled already');
});

test('uncached previews require ship visibility and follow live hides without downloading again', async () => {
  const post = (id: string) => ({
    id,
    type: 'chat' as const,
    channelId: chat.id,
    authorId: '~zod',
    textContent: 'reviewed ' + id,
    sentAt: Number(id),
    receivedAt: Number(id),
  });
  act(() => updateSession({ hiddenPostIds: undefined }));
  vi.mocked(getInitialPosts).mockResolvedValueOnce([
    { ...post('1'), replies: [post('2')] },
    { ...post('3'), replies: [post('4'), post('5')] },
  ]);
  vi.mocked(getChannelPosts).mockResolvedValueOnce({
    posts: [post('1'), post('3'), post('6')],
    numStubs: 0,
    numDeletes: 0,
    newestSequenceNum: 6,
  });
  // No SQLite rows exist for these IDs after a local cache rebuild.
  vi.mocked(getRecentSearchMessages).mockImplementation(
    async ({ preview }) => preview
  );
  prefetchChannel = true;
  selected = { channelId: chat.id };
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['searchPreview'] });
  });
  render('reveiwed');
  await advance(100);
  expect(current.results).toEqual([]);
  act(() => updateSession({ hiddenPostIds: new Set(['1', '4', '6']) }));
  await advance(20);
  expect(current.results.map((r) => r.id)).toEqual(['5', '3']);
  act(() => updateSession({ hiddenPostIds: new Set(['1', '3', '6']) }));
  expect(current.results).toEqual([]);
  act(() => updateSession({ hiddenPostIds: new Set(['1', '3']) }));
  expect(current.results.map((r) => r.id)).toEqual(['6']);
  act(() => updateSession(null));
  expect(current.results).toEqual([]);
  expect(getChannelPosts).toHaveBeenCalledTimes(1);
  vi.mocked(getRecentSearchMessages).mockReset();
});

test('a preview goes through local visibility checks and disappears on leaving the chat', async () => {
  vi.mocked(getChannelPosts).mockResolvedValueOnce({
    posts: [
      {
        id: '101',
        type: 'chat',
        channelId: chat.id,
        authorId: '~zod',
        textContent: 'reviewed yesterday',
        sentAt: 42,
        receivedAt: 43,
      },
    ],
    numStubs: 0,
    numDeletes: 0,
    newestSequenceNum: 101,
  });
  vi.mocked(getRecentSearchMessages).mockImplementationOnce(
    async ({ preview }) => preview
  );
  prefetchChannel = true;
  selected = { groupId: chat.groupId };
  render('');
  await advance(20);
  expect(getRecentSearchMessages).toHaveBeenLastCalledWith({
    ids: [chat.id],
    preview: [
      expect.objectContaining({ id: '101', snippet: 'reviewed yesterday' }),
    ],
  });
  render('reveiwed');
  await advance(60);
  expect(renderer?.toJSON()).toBe('reviewed yesterday');
  selected = { channelId: 'chat/~zod/elsewhere' };
  render('reveiwed');
  expect(current.results).toEqual([]);
  await advance(60);
  expect(current.results).toEqual([]);
  expect(getChannelPosts).toHaveBeenCalledTimes(1);
});

test('substring From filter keeps indexed hits from unprofiled ship IDs', async () => {
  testPeople = [{ id: '~zod', name: 'Nec', blocked: false }];
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['searchDirectory'] });
  });
  await advance(10);
  vi.mocked(searchIndex).mockResolvedValueOnce({
    hits: [
      {
        kind: 'message',
        id: '8',
        channelId: chat.id,
        score: 10000,
        author: '~zod',
        time: 10,
        title: '',
        context: '',
        snippet: 'archive note from contact',
        parentId: undefined,
        parentAuthor: undefined,
      },
      {
        kind: 'message',
        id: '9',
        channelId: chat.id,
        score: 10000,
        author: '~nec',
        time: 9,
        title: '',
        context: '',
        snippet: 'archive note',
        parentId: undefined,
        parentAuthor: undefined,
      },
      {
        kind: 'message',
        id: '10',
        channelId: chat.id,
        score: 10000,
        author: '~bus',
        time: 8,
        title: '',
        context: '',
        snippet: 'archive note from bus',
        parentId: undefined,
        parentAuthor: undefined,
      },
    ],
    next: undefined,
  });
  selected = { from: 'nec' };
  render('archive');
  await advance(250);
  expect(searchIndex).toHaveBeenCalledWith(
    'archive',
    0,
    { source: undefined, scope: undefined, since: 0 },
    5
  );
  expect(current.results.map((hit) => hit.authorId)).toEqual(['~zod', '~nec']);
});
