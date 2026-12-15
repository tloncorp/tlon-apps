import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { AnalyticsEvent } from '../../domain';
import { CursorNormalizationError } from './cursorError';
import { useChannelPosts } from './useChannelPosts';

const mocks = vi.hoisted(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  return {
    read: vi.fn(),
    sync: vi.fn(),
    syncRange: vi.fn(),
    watermark: vi.fn(),
    posts: vi.fn(),
    error: vi.fn(),
    event: vi.fn(),
    empty: [],
  };
});
vi.mock('../../debug', () => ({
  addCustomEnabledLoggers: vi.fn(),
  createDevLogger: () => ({
    log: vi.fn(),
    trackError: mocks.error,
    trackEvent: mocks.event,
  }),
}));
vi.mock('../../db', () => ({
  getPost: mocks.read,
  getSequencedChannelPosts: mocks.posts,
  getLatestChannelSequenceNum: mocks.watermark,
}));
vi.mock('../sync', () => ({
  syncPosts: mocks.sync,
  syncSequencedPosts: mocks.syncRange,
  syncUpdatedPosts: vi.fn(),
}));
vi.mock('../dbHooks', () => ({ usePendingPostsInChannel: () => mocks.empty }));
vi.mock('../session', () => ({ useCurrentSession: () => null }));
vi.mock('../useDetectSequenceRegression', () => ({
  useDetectSequenceRegression: vi.fn(),
}));
vi.mock('./subscriptions', () => ({
  useNewPostListener: vi.fn(),
  useDeletedPosts: () => mocks.empty,
}));
vi.mock('./queries', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./queries')>()),
  getLatestChannelPostsInitialPage: () => undefined,
}));

let client: QueryClient;
let renderer: ReactTestRenderer;
let result: ReturnType<typeof useChannelPosts>;
function Harness({
  cursor = 'anchor',
  prefetchFirstPage,
}: {
  cursor?: string | null;
  prefetchFirstPage?: boolean;
}) {
  const queryResult = useChannelPosts({
    enabled: true,
    channelId: 'chat/~zod/test',
    count: 30,
    firstPageCount: prefetchFirstPage ? 36 : 50,
    prefetchFirstPage,
    mode: cursor ? 'around' : 'newest',
    cursorPostId: cursor,
  });
  React.useEffect(() => {
    result = queryResult;
  }, [queryResult]);
  return null;
}
function tree(cursor?: string | null, prefetchFirstPage?: boolean) {
  return React.createElement(
    QueryClientProvider,
    { client },
    React.createElement(Harness, { cursor, prefetchFirstPage })
  );
}
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  mocks.read.mockResolvedValue(null);
  mocks.watermark.mockResolvedValue(1);
  mocks.sync.mockResolvedValue({ posts: [], deletedPosts: [] });
  mocks.posts.mockResolvedValue([
    {
      id: 'newest',
      channelId: 'chat/~zod/test',
      sequenceNum: 1,
      type: 'chat',
      receivedAt: 10,
    },
  ]);
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
});
afterEach(() => {
  act(() => renderer?.unmount());
  client.clear();
  vi.useRealTimers();
});

test('screen fill and scroll boundary share one older page before React rerenders', async () => {
  mocks.watermark.mockResolvedValue(10);
  mocks.posts.mockResolvedValueOnce([
    { id: 'newest', sequenceNum: 10, receivedAt: 10 },
  ]);
  await act(async () => {
    renderer = create(tree(null));
  });
  await advance(1);
  expect(result.query.hasNextPage).toBe(true);

  const older = { id: 'older', sequenceNum: 9, receivedAt: 9 };
  mocks.posts.mockImplementation(async () =>
    mocks.syncRange.mock.calls.length ? [older] : []
  );
  await act(async () => {
    result.loadOlder();
    result.loadOlder();
  });
  await advance(1);

  expect(mocks.syncRange).toHaveBeenCalledOnce();
  expect(mocks.syncRange.mock.calls[0][0].count).toBe(30);
  expect(mocks.watermark).toHaveBeenCalledOnce();
  expect(result.posts?.map((post) => post.id)).toEqual(['newest', 'older']);
});

test('a cached preview can fill the first two history pages with one range request', async () => {
  const posts = Array.from({ length: 50 }, (_, i) => ({
    id: String(50 - i),
    sequenceNum: 50 - i,
    receivedAt: 50 - i,
  }));
  mocks.watermark.mockResolvedValue(50);
  let cached = posts.slice(0, 1);
  mocks.posts.mockImplementation(async ({ count, cursorSequenceNum = 51 }) =>
    cached.filter((p) => p.sequenceNum < cursorSequenceNum).slice(0, count)
  );
  mocks.syncRange.mockImplementation(async ({ count }) => {
    cached = posts.slice(0, count + 1);
  });

  await act(async () => {
    renderer = create(tree(null, true));
  });
  await advance(1);
  expect(result.posts).toHaveLength(1);
  expect(mocks.syncRange).not.toHaveBeenCalled();
  await act(async () => result.loadOlder());
  await advance(1);
  expect(result.posts).toHaveLength(31);
  await act(async () => result.loadOlder());
  await advance(1);
  expect(result.posts).toEqual(posts);
  expect(result.query.hasNextPage).toBe(false);
  expect(mocks.syncRange).toHaveBeenCalledOnce();
  expect(mocks.syncRange.mock.calls[0][0]).toMatchObject({
    mode: 'older',
    cursorSequenceNum: 50,
    count: 49,
  });
});

test('a short page around an anchor can load both visible boundaries', async () => {
  mocks.watermark.mockResolvedValue(3);
  mocks.read.mockResolvedValue({ id: 'anchor', sequenceNum: 2 });
  mocks.posts.mockImplementation(async ({ mode }) => {
    const seq = mode === 'older' ? 1 : mode === 'newer' ? 3 : 2;
    return [{ id: mode, sequenceNum: seq, receivedAt: seq }];
  });
  await act(async () => {
    renderer = create(tree());
  });
  await advance(1);
  await act(async () => {
    result.loadOlder();
    result.loadNewer();
  });
  await advance(1);
  await advance(1);
  expect(result.posts?.map((post) => post.id)).toEqual([
    'newer',
    'around',
    'older',
  ]);
});

test('reports one exhausted missing-anchor load, then can load newest successfully', async () => {
  await act(async () => {
    renderer = create(tree());
  });
  // The ship answered without the anchor, so one retry is all it waits for.
  await advance(400);
  expect(result.isLoading).toBe(true);
  await advance(200);
  expect(result.query.isError).toBe(true);
  expect(result.query.error).toBeInstanceOf(CursorNormalizationError);
  expect(result.isLoading).toBe(false);
  expect(mocks.sync).toHaveBeenCalledTimes(2);
  expect(mocks.error).toHaveBeenCalledOnce();
  expect(mocks.error.mock.calls[0][1]).toMatchObject({
    cursorPostId: 'anchor',
    retryCount: 1,
    fetchedPostCount: 0,
  });
  expect(mocks.event).not.toHaveBeenCalledWith(
    AnalyticsEvent.ChannelLoadComplete,
    expect.anything()
  );

  await act(async () => {
    renderer.update(tree(null));
  });
  await advance(1);
  expect(result.query.isSuccess).toBe(true);
  expect(result.posts?.map((p) => p.id)).toEqual(['newest']);
  expect(mocks.event).toHaveBeenCalledWith(
    AnalyticsEvent.ChannelLoadComplete,
    expect.anything()
  );

  // Revisiting the same anchor uses the cached failed query. It must retry
  // rather than remain stuck on that error or inherit the newest-page result.
  await act(async () => {
    renderer.update(tree('anchor'));
  });
  await advance(2500);
  expect(result.query.error).toBeInstanceOf(CursorNormalizationError);
  expect(mocks.error).toHaveBeenCalledTimes(2);
  expect(mocks.sync).toHaveBeenCalledTimes(4);
});

test('an anchor the ship returned without a sequence number keeps every retry', async () => {
  mocks.sync.mockResolvedValue({
    posts: [{ id: 'anchor', sequenceNum: null }],
    deletedPosts: [],
  });
  await act(async () => {
    renderer = create(tree());
  });
  await advance(2500);
  expect(result.query.error).toBeInstanceOf(CursorNormalizationError);
  expect(result.isLoading).toBe(false);
  expect(mocks.sync).toHaveBeenCalledTimes(5);
  expect(mocks.error.mock.calls[0][1]).toMatchObject({ retryCount: 4 });
});

test('a temporarily unavailable anchor can recover during retries without a terminal report', async () => {
  let reads = 0;
  mocks.read.mockImplementation(async () =>
    ++reads <= 2 ? null : { id: 'anchor', sequenceNum: 7 }
  );
  await act(async () => {
    renderer = create(tree());
  });
  await advance(600);
  expect(result.query.isSuccess).toBe(true);
  expect(mocks.error).not.toHaveBeenCalled();
  expect(mocks.posts).toHaveBeenCalledWith(
    expect.objectContaining({
      cursorPostId: null,
      cursorSequenceNum: 7,
      mode: 'around',
    })
  );
});

test.each(['network', 'database'])(
  'exhausted %s failures retain the original error',
  async (stage) => {
    const error = new Error(stage);
    if (stage === 'network') mocks.sync.mockRejectedValue(error);
    else mocks.read.mockRejectedValue(error);
    await act(async () => {
      renderer = create(tree());
    });
    await advance(2500);
    expect(result.query.isError).toBe(true);
    expect(result.query.error).toBe(error);
    expect(result.isLoading).toBe(false);
    expect(mocks.posts).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith('failed to load posts', error);
    expect(mocks.event).not.toHaveBeenCalledWith(
      AnalyticsEvent.ChannelLoadComplete,
      expect.anything()
    );
  }
);
