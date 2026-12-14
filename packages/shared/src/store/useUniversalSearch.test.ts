import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { searchIndex } from '@tloncorp/api';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { getSearchMessages } from '../db';
import { useUniversalSearch } from './useUniversalSearch';

vi.mock('@tloncorp/api', () => ({
  getSearchIndexStatus: async () => ({ pending: 0 }),
  searchIndex: vi.fn(async () => ({ hits: [] })),
}));

vi.mock('../db', () => {
  const meta = { tableDependencies: [] };
  return {
    appInfo: { useStorageItem: () => ({ value: { groupsVersion: '12.7.0' } }) },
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
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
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
  await advance(30);
  expect(getSearchMessages).not.toHaveBeenCalled();
  expect(searchIndex).not.toHaveBeenCalled();
  expect(renderer?.toJSON()).toBe('loading');
  await advance(30);
  await advance(10);
  expect(getSearchMessages).toHaveBeenCalledTimes(1);
  expect(vi.mocked(searchIndex).mock.calls.map(([q]) => q)).toEqual(['serach']);
  await advance(200);
  expect(searchIndex).toHaveBeenCalledTimes(1);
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

test('continuous typing limits speculative requests and sends the final term', async () => {
  const word = 'nonsensequery';
  for (let i = 1; i <= word.length; i++) {
    render(word.slice(0, i));
    await advance(50);
    await advance(30);
  }
  await advance(180);
  const sent = vi.mocked(searchIndex).mock.calls.map(([q]) => q);
  expect(sent.at(-1)).toBe(word);
  expect(sent.length).toBeLessThanOrEqual(5);
});

test('a late correction cannot put a superseded result back on screen', async () => {
  vi.mocked(searchIndex).mockImplementationOnce(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return {
      hits: [
        {
          kind: 'message',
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
  });
  render('serch');
  await advance(60);
  render('orchard');
  await advance(200);
  await advance(10);
  expect(renderer?.toJSON()).toBe('empty');
  await advance(150);
  expect(renderer?.toJSON()).toBe('empty');
});
