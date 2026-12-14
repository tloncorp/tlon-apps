import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getSearchIndexStatus, searchIndex } from '@tloncorp/api';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { getSearchMessages } from '../db';
import { useUniversalSearch } from './useUniversalSearch';

vi.mock('@tloncorp/api', () => ({
  getSearchIndexStatus: vi.fn(async () => ({ pending: 0 })),
  searchIndex: vi.fn(async () => ({ hits: [] })),
}));

let groupsVersion: string | undefined;
vi.mock('../db', () => {
  const meta = { tableDependencies: [] };
  return {
    appInfo: { useStorageItem: () => ({ value: { groupsVersion } }) },
    getSearchDirectory: Object.assign(
      async () => ({
        rooms: [{ id: 'chat/~zod/test', type: 'chat' }],
        people: [],
      }),
      { meta }
    ),
    getSearchMessages: Object.assign(
      vi.fn(async () => []),
      { meta }
    ),
    getSearchNotes: { meta },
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

function Search({ input }: { input: string }) {
  const { results, loading } = useUniversalSearch('~zod', input, {
    kind: 'all',
    from: '',
    since: 0,
  });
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
  client.clear();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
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
