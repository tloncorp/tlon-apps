import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { handleChange } from '../db/changeListener';
import { queryClient } from '../db/reactQuery';
import { createDeferred } from '../utils/deferred';
import { createBatchHandler, createHandler } from './bufferedSubscription';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  queryClient.clear();
  vi.useRealTimers();
});

test('a visible post brings its subscription forward but keeps activity batched', async () => {
  const posts = vi.fn(async (_id: number) => {});
  const activity = vi.fn(async (_ids: number[]) => {});
  const post = createHandler(posts, (id) => id === 2);
  const update = createBatchHandler(activity);

  update(1);
  post(1);
  await vi.advanceTimersByTimeAsync(50);
  post(2);
  await vi.advanceTimersByTimeAsync(12);
  post(3);
  update(4);
  expect(posts).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(4);
  expect(posts.mock.calls.map(([id]) => id)).toEqual([1, 2, 3]);
  expect(activity).not.toHaveBeenCalled();

  update(5);
  await vi.advanceTimersByTimeAsync(150);
  update(6);
  await vi.advanceTimersByTimeAsync(199);
  expect(activity).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(activity.mock.calls.map(([ids]) => ids)).toEqual([[1, 4, 5, 6]]);
});

test('a new post does not start an early flush during an active handler', async () => {
  const gate = createDeferred<void>();
  const handler = vi.fn(async (id: number) => {
    if (id === 1) await gate.promise;
  });
  const post = createHandler(handler, () => true);
  post(1);
  await vi.advanceTimersByTimeAsync(16);
  post(2);
  await vi.advanceTimersByTimeAsync(50);
  expect(handler).toHaveBeenCalledTimes(1);
  gate.resolve();
  await vi.advanceTimersByTimeAsync(150);
  expect(handler.mock.calls.map(([id]) => id)).toEqual([1, 2]);
});

test('a regular flush waits for an urgent insert before applying its delete', async () => {
  const gate = createDeferred<void>();
  const applied: string[] = [];
  const update = createHandler(
    async (event: string) => {
      if (event === 'insert') await gate.promise;
      applied.push(event);
    },
    (event) => event === 'insert'
  );
  update('insert');
  await vi.advanceTimersByTimeAsync(16);
  update('delete');
  await vi.advanceTimersByTimeAsync(1000);
  gate.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(applied).toEqual(['insert', 'delete']);
});

test('post changes arrive immediately while a burst shares one table refresh', async () => {
  const post = ['post', 'one'];
  const channels = ['channels', new Set(['channels'])];
  const groups = ['groups', new Set(['groups'])];
  for (const key of [post, channels, groups]) {
    queryClient.setQueryData(key, null);
  }
  const update = createHandler(
    async (id: string, ctx) => {
      handleChange({ table: 'posts', operation: 'INSERT', row: { id } });
      ctx.pendingEffects.add(id === 'one' ? 'channels' : 'groups');
    },
    () => true
  );

  update('one');
  await vi.advanceTimersByTimeAsync(100);
  expect(queryClient.getQueryState(post)?.isInvalidated).toBe(true);
  update('two');
  await vi.advanceTimersByTimeAsync(150);
  for (const key of [channels, groups]) {
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
  }
  await vi.advanceTimersByTimeAsync(100);
  for (const key of [channels, groups]) {
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  }
});

test('continuous messages cannot postpone table refreshes indefinitely', async () => {
  const key = ['channels', new Set(['channels'])];
  queryClient.setQueryData(key, null);
  const update = createHandler(
    async (_id: number, ctx) => {
      ctx.pendingEffects.add('channels');
    },
    () => true
  );
  for (let i = 0; i < 10; i++) {
    update(i);
    await vi.advanceTimersByTimeAsync(110);
  }
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

test('a slow post still refreshes tables if the regular batch has already run', async () => {
  const key = ['channels', new Set(['channels'])];
  queryClient.setQueryData(key, null);
  const gate = createDeferred<void>();
  const update = createHandler(
    async (_id: number, ctx) => {
      await gate.promise;
      ctx.pendingEffects.add('channels');
    },
    () => true
  );
  update(1);
  await vi.advanceTimersByTimeAsync(250);
  gate.resolve();
  await vi.advanceTimersByTimeAsync(10);
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
});
