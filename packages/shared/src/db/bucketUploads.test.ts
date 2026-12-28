import { expect, test, vi } from 'vitest';

import * as db from '../db';
import { setupDatabaseTestSuite } from '../test/helpers';

vi.mock('@react-native-async-storage/async-storage', () => {
  const items = new Map<string, string>();
  return {
    default: {
      getAllKeys: async () => [...items.keys()],
      multiGet: async (keys: string[]) =>
        keys.map((key) => [key, items.get(key)]),
      multiSet: async (pairs: [string, string][]) =>
        pairs.forEach(([key, value]) => items.set(key, value)),
      multiRemove: async (keys: string[]) =>
        keys.forEach((key) => items.delete(key)),
    },
  };
});

setupDatabaseTestSuite();

const channelId = 'buckets/~zod/files';

function upload(
  id: string,
  state: 'queued' | 'uploading' | 'failed' | 'completed'
) {
  return db.upsertBucketUpload({
    id,
    channelId,
    parentId: null,
    name: `${id}.txt`,
    size: 10,
    mime: 'text/plain',
    progress: 0,
    state,
    sessionId: `session-${id}`,
    startedAt: 1,
  });
}

test('checkpoints survive a stale SQLite snapshot only for their own account', async () => {
  await upload('file', 'uploading');
  const row = await db.getBucketUpload('file');
  const job = {
    owner: '~zod',
    batchId: 'batch',
    row: row!,
    grantExpiresAt: 'expiry',
  };
  await db.saveBucketUploads([job]);
  await db.deleteBucketUpload('file');
  expect(await db.getPendingBucketUploads('~ten')).toEqual([]);
  expect(await db.getPendingBucketUploads('~zod')).toEqual([job]);
  await db.forgetBucketUploads(['file']);
  expect(await db.getPendingBucketUploads('~zod')).toEqual([]);
});

test('dismissal keeps unresolved sessions and cannot revoke a retry', async () => {
  await upload('failed', 'failed');
  await upload('failed-locally', 'failed');
  await db.updateBucketUpload({ id: 'failed-locally', sessionId: null });
  await upload('retried', 'queued');
  await upload('new', 'failed');
  await upload('published', 'completed');

  const ids = ['failed', 'failed-locally', 'retried', 'published'];
  const removed = await db.dismissFailedBucketUploads(ids);
  expect(removed.map((row) => row.id).sort()).toEqual([
    'failed',
    'failed-locally',
  ]);
  expect(await db.dismissFailedBucketUploads(ids)).toEqual([]);
  expect(await db.getBucketUpload('failed-locally')).toBeUndefined();
  expect(await db.getBucketUpload('failed')).toMatchObject({
    state: 'canceling',
    sessionId: 'session-failed',
  });
  expect(
    await db.updateBucketUpload({
      id: 'failed',
      from: 'failed',
      state: 'queued',
    })
  ).toBeUndefined();
  expect(await db.getBucketUpload('retried')).toMatchObject({
    state: 'queued',
  });
  expect(await db.getBucketUpload('new')).toMatchObject({ state: 'failed' });
  expect(await db.getBucketUpload('published')).toMatchObject({
    state: 'completed',
  });
});

test('dismissing 1,087 failures captures each target once, across SQLite batches', async () => {
  const ids = Array.from({ length: 1087 }, (_, i) => String(i));
  for (const id of ids) await upload(id, 'failed');
  await db.updateBucketUpload({
    id: '1000',
    sessionId: null,
    openRequestId: 'begin',
  });
  await upload('other', 'uploading');
  const targets = await db.dismissFailedBucketUploads([...ids, ids[0]]);
  expect(targets).toHaveLength(ids.length);
  expect(await db.getBucketUpload('1000')).toMatchObject({
    state: 'canceling',
    openRequestId: 'begin',
  });
  expect(await db.getBucketUpload('other')).toMatchObject({
    state: 'uploading',
  });
});
