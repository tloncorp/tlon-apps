import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { handleChange } from '../db/changeListener';
import { getSettings, insertSettings } from '../db/queries';
import { batchEffects, withTransactionCtx } from '../db/query';
import { queryClient } from '../db/reactQuery';
import { getClient, setupDb } from '../test/helpers';
import { createDeferred } from '../utils/deferred';
import { createBatchHandler, createHandler } from './bufferedSubscription';
import { updateInitializedClient } from './session';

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

test('a workspace refresh cannot hold up messages on another subscription', async () => {
  const refresh = createDeferred<void>();
  const workspace = vi.fn(() => refresh.promise);
  const messages = vi.fn(async (_id: number) => {});
  const update = createHandler(workspace);
  const post = createHandler(messages, (id) => id === 1);

  update('renamed');
  await vi.advanceTimersByTimeAsync(200);
  expect(workspace).toHaveBeenCalledOnce();
  post(1);
  await vi.advanceTimersByTimeAsync(16);
  const early = messages.mock.calls.length;
  post(2);
  await vi.advanceTimersByTimeAsync(200);
  const delivered = messages.mock.calls.map(([id]) => id);
  refresh.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(early).toBe(1);
  expect(delivered).toEqual([1, 2]);
});

test('a post arriving during a write keeps its urgency and waits only for that write', async () => {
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
  await vi.advanceTimersByTimeAsync(0);
  const delivered = handler.mock.calls.map(([id]) => id);
  await vi.advanceTimersByTimeAsync(200);
  expect(delivered).toEqual([1, 2]);
});

test('buffered events from a previous login cannot drain into the next client', async () => {
  const handler = vi.fn(async (_id: number) => {});
  const previous = createHandler(handler);
  previous(1);
  updateInitializedClient(false);
  const current = createHandler(handler);
  previous(2);
  current(3);
  await vi.advanceTimersByTimeAsync(200);
  expect(handler.mock.calls.map(([id]) => id)).toEqual([3]);
});

test('a write queued behind another transaction expires on logout', async () => {
  setupDb();
  const gate = createDeferred<void>();
  const blocker = batchEffects('blocker', (ctx) =>
    withTransactionCtx(ctx, () => gate.promise)
  );
  const started = vi.fn();
  const save = createHandler(async (_, ctx) => {
    started();
    await insertSettings({ messagesFilter: 'all' }, ctx);
  });
  save(1);
  await vi.advanceTimersByTimeAsync(200);
  updateInitializedClient(false);
  gate.resolve();
  await blocker;
  await vi.advanceTimersByTimeAsync(0);
  expect(started).toHaveBeenCalledOnce();
  expect((await getSettings())?.messagesFilter).toBeUndefined();
});

test('an active transaction cannot follow a login into its new database', async () => {
  setupDb();
  const previous = getClient()!;
  const gate = createDeferred<void>();
  const started = vi.fn();
  const save = createHandler(async (_, ctx) => {
    await withTransactionCtx(ctx, async (tx) => {
      await insertSettings({ messagesFilter: 'all' }, tx);
      started();
      await gate.promise;
      await insertSettings({ messagesFilter: 'all' }, tx);
    });
  });
  save(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(started).toHaveBeenCalledOnce();
  updateInitializedClient(false);
  setupDb();
  updateInitializedClient(true);
  gate.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect((await getSettings())?.messagesFilter).toBeUndefined();
  expect(await previous.query.settings.findFirst()).toBeUndefined();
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

test('one subscription cannot roll back a concurrent subscription’s write', async () => {
  setupDb();
  const release = createDeferred<void>();
  const events: string[] = [];
  const first = createHandler(async (_, ctx) => {
    try {
      await withTransactionCtx(ctx, async () => {
        events.push('begin');
        await release.promise;
        throw new Error('abort');
      });
    } catch {
      events.push('rollback');
    }
  });
  const second = createHandler(
    async (_, ctx) => {
      events.push('received');
      await insertSettings({ messagesFilter: 'all' }, ctx);
      events.push('saved');
    },
    () => true
  );

  first(1);
  await vi.advanceTimersByTimeAsync(200);
  second(2);
  await vi.advanceTimersByTimeAsync(16);
  const beforeRollback = events.slice();
  release.resolve();
  await vi.advanceTimersByTimeAsync(200);
  expect(beforeRollback).toEqual(['begin', 'received']);
  expect(events).toEqual(['begin', 'received', 'rollback', 'saved']);
  expect((await getSettings())?.messagesFilter).toBe('all');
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
