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

async function getUpload(id: string) {
  return (await db.getBucketUploads({ channelId })).find(
    (row) => row.id === id
  );
}

function upload(
  id: string,
  state: 'queued' | 'uploading' | 'failed' | 'completed'
) {
  return {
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
  };
}

test('checkpoints survive a stale SQLite snapshot only for their own account', async () => {
  await db.upsertBucketUploads([upload('file', 'uploading')]);
  const row = await getUpload('file');
  const job = {
    owner: '~zod',
    batchId: 'batch',
    row: row!,
    grantExpiresAt: 'expiry',
  };
  await db.saveBucketUploads([job]);
  await db.deleteBucketUploads(['file']);
  await db.clearSessionStorageItems();
  expect(await db.getPendingBucketUploads('~ten')).toEqual([]);
  expect(await db.getPendingBucketUploads('~zod')).toEqual([job]);
  await db.forgetBucketUploads(['file']);
  expect(await db.getPendingBucketUploads('~zod')).toEqual([]);
});

test('an old SQLite row cannot transfer ownership of a journaled upload', async () => {
  const id = 'local-upload-issued';
  await db.upsertBucketUploads([upload(id, 'uploading')]);
  const row = (await getUpload(id))!;
  const jobs = await db.getPendingBucketUploads('~zod', [row]);
  expect(jobs).toEqual([{ owner: '~zod', batchId: 'legacy-1', row }]);
  await db.saveBucketUploads(jobs);
  expect(await db.getPendingBucketUploads('~ten', [row])).toEqual([]);
  expect(await db.getPendingBucketUploads('~zod', [row])).toEqual(jobs);
  await db.forgetBucketUploads([id]);
});

test('dismissal keeps unresolved sessions and cannot revoke a retry', async () => {
  await db.upsertBucketUploads([upload('failed', 'failed')]);
  await db.upsertBucketUploads([upload('failed-locally', 'failed')]);
  await db.updateBucketUpload({ id: 'failed-locally', sessionId: null });
  await db.upsertBucketUploads([upload('retried', 'queued')]);
  await db.upsertBucketUploads([upload('new', 'failed')]);
  await db.upsertBucketUploads([upload('published', 'completed')]);

  const ids = ['failed', 'failed-locally', 'retried', 'published'];
  const removed = await db.dismissFailedBucketUploads(ids);
  expect(removed.map((row) => row.id).sort()).toEqual([
    'failed',
    'failed-locally',
  ]);
  expect(await db.dismissFailedBucketUploads(ids)).toEqual([]);
  expect(await getUpload('failed-locally')).toBeUndefined();
  expect(await getUpload('failed')).toMatchObject({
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
  expect(await getUpload('retried')).toMatchObject({
    state: 'queued',
  });
  expect(await getUpload('new')).toMatchObject({ state: 'failed' });
  expect(await getUpload('published')).toMatchObject({
    state: 'completed',
  });
});

test('dismissing 1,087 failures captures each target once, across SQLite batches', async () => {
  const ids = Array.from({ length: 1087 }, (_, i) => String(i));
  await db.upsertBucketUploads(ids.map((id) => upload(id, 'failed')));
  await db.updateBucketUpload({
    id: '1000',
    sessionId: null,
    openRequestId: 'begin',
  });
  await db.upsertBucketUploads([upload('other', 'uploading')]);
  const targets = await db.dismissFailedBucketUploads([...ids, ids[0]]);
  expect(targets).toHaveLength(ids.length);
  expect(await getUpload('1000')).toMatchObject({
    state: 'canceling',
    openRequestId: 'begin',
  });
  expect(await getUpload('other')).toMatchObject({
    state: 'uploading',
  });
});
