import { expect } from '@playwright/test';
import type { BucketUploadCheckpoint } from '@tloncorp/shared/db';

import { test } from './test-fixtures';

test('reload reconciles this account’s uploads without opening a Bucket', async ({
  zodPage: page,
}) => {
  await expect(page.getByText('Home')).toBeVisible();

  // Neither the browser File nor the last SQLite snapshot survived the tab.
  const queued: BucketUploadCheckpoint = {
    owner: '~zod',
    batchId: 'test',
    row: {
      id: 'bucket-upload-queued',
      channelId: 'buckets/~zod/files',
      parentId: null,
      name: 'example.txt',
      size: 12,
      mime: 'text/plain',
      startedAt: Date.now(),
      progress: 0,
      state: 'queued',
      sessionId: null,
      serverEntryId: null,
      openRequestId: null,
      error: null,
    },
  };
  const stopping: BucketUploadCheckpoint = {
    ...queued,
    row: {
      ...queued.row,
      id: 'bucket-upload-stopping',
      state: 'canceling',
      sessionId: '0v1',
      serverEntryId: 1,
    },
  };
  const otherShip = {
    ...stopping,
    owner: '~ten',
    row: { ...stopping.row, id: 'bucket-upload-other', sessionId: '0v2' },
  };
  const uploading: BucketUploadCheckpoint = {
    ...stopping,
    batchId: 'other-tab',
    row: {
      ...stopping.row,
      id: 'bucket-upload-active',
      sessionId: '0v3',
      state: 'uploading',
    },
  };
  const holder = await page.context().newPage();
  await holder.route('**/hold-upload', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<title>Other tab</title>',
    })
  );
  await holder.goto(new URL('/hold-upload', page.url()).href);
  await holder.evaluate(
    (id) =>
      new Promise<void>((ready) => {
        void navigator.locks.request('bucket-upload:' + id, () => {
          ready();
          return new Promise<void>(() => {});
        });
      }),
    uploading.batchId
  );

  await page.evaluate(
    (jobs) => {
      for (const job of jobs) {
        localStorage.setItem('bucketUpload:' + job.row.id, JSON.stringify(job));
      }
    },
    [queued, stopping, otherShip, uploading]
  );

  const requests: { type: string; sessionId: string }[] = [];
  await page.route('**/buckets/~/v1', async (route) => {
    const { action, requestId } = route.request().postDataJSON();
    requests.push(action);
    await route.fulfill({ json: { requestId, body: { ok: null } } });
  });
  await page.reload();
  const read = (job: BucketUploadCheckpoint) =>
    page.evaluate(
      (id) => localStorage.getItem('bucketUpload:' + id),
      job.row.id
    );
  await expect.poll(() => read(stopping), { timeout: 30000 }).toBeNull();
  await expect.poll(() => read(queued)).toContain('"state":"interrupted"');
  expect(await read(otherShip)).toEqual(JSON.stringify(otherShip));
  expect(await read(uploading)).toEqual(JSON.stringify(uploading));
  expect(requests).toEqual([
    expect.objectContaining({ type: 'cancel-upload', sessionId: '0v1' }),
  ]);

  await holder.close();
  await page.reload();
  await expect
    .poll(() => read(uploading), { timeout: 30000 })
    .toContain('"state":"interrupted"');
  expect(requests).toEqual([
    expect.objectContaining({ type: 'cancel-upload', sessionId: '0v1' }),
    expect.objectContaining({ type: 'cancel-upload', sessionId: '0v3' }),
  ]);
  expect(await read(otherShip)).toEqual(JSON.stringify(otherShip));
});
