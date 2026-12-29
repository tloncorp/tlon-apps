import { expect, type Route } from '@playwright/test';
import type { BucketUploadCheckpoint } from '@tloncorp/shared/db';

import { test } from './test-fixtures';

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
    startedAt: 1,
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

test('a second tab without Web Locks leaves a live PUT alone at Home', async ({
  zodPage: page,
}) => {
  const put = Promise.withResolvers<Route>();
  await page.route('**/active-upload', (route) => put.resolve(route));
  await page.evaluate((job) => {
    Object.defineProperty(navigator, 'locks', { value: undefined });
    localStorage.setItem('bucketUpload:' + job.row.id, JSON.stringify(job));
    void fetch('/active-upload', { method: 'PUT', body: 'example file' });
  }, uploading);
  const pending = await put.promise;
  const tab = await page.context().newPage();
  // Wait for connected recovery to check ownership, even on a slow startup.
  await tab.addInitScript(() => {
    Object.defineProperty(navigator, 'locks', {
      get() {
        performance.mark('checked-upload-locks');
        return undefined;
      },
    });
  });
  const requests: string[] = [];
  await tab.route('**/buckets/~/v1', async (route) => {
    const { action, requestId } = route.request().postDataJSON();
    requests.push(action.type);
    await route.fulfill({ json: { requestId, body: { ok: null } } });
  });
  await tab.goto(page.url());
  await expect(tab.getByTestId('HomeSidebarHeader')).toBeVisible();
  await tab.waitForFunction(
    () => performance.getEntriesByName('checked-upload-locks').length > 0
  );
  await pending.fulfill({ status: 200 });
  const stored = await tab.evaluate(
    (id) => localStorage.getItem('bucketUpload:' + id),
    uploading.row.id
  );
  expect(stored).toEqual(JSON.stringify(uploading));
  expect(requests).toEqual([]);
  await tab.close();
});

test('reload reconciles this account’s uploads without opening a Bucket', async ({
  zodPage: page,
}) => {
  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();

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
