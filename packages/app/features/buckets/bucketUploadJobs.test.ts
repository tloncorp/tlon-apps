import * as api from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { removePickerFile } from './bucketUploadCache';
import { createBucketUploadTask } from './bucketUploadTask';
import {
  addUploads,
  logoutBucketUploads,
  cancelUpload,
  recoverBucketUploads,
  resetBucketUploads,
  retryUpload,
  removeFailedUploads,
  reselectUpload,
  observePublishedUpload,
} from './bucketUploadJobs';

const state = vi.hoisted(() => ({
  owner: '~zod',
  generation: 1,
  rows: new Map<string, db.BucketUpload>(),
  pending: new Map<string, db.BucketUploadCheckpoint>(),
  entries: [] as { entryId: number; status: string }[],
  cache: undefined as string | undefined,
}));

vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackError: vi.fn(), trackEvent: vi.fn() }),
}));
vi.mock('@tloncorp/api', async (importOriginal) => ({
  ...(await importOriginal<typeof api>()),
  getCurrentUserId: () => state.owner,
  getClientGeneration: () => state.generation,
  requestBucketsUpload: vi.fn(),
  sendBucketsAction: vi.fn(),
  getBuckets: vi.fn(),
  getBucketsRequest: vi.fn(),
}));

vi.mock('@tloncorp/shared/db', () => ({
  getAllBucketUploads: async () => [...state.rows.values()],
  isBucketEntryReady: async ({ entryId }: { entryId: number }) =>
    state.entries.some(
      (entry) => entry.entryId === entryId && entry.status === 'ready'
    ),
  upsertBucketUploads: async (rows: db.BucketUpload[]) =>
    rows.forEach((row) => state.rows.set(row.id, { ...row })),
  updateBucketUpload: async ({
    id,
    from,
    ...patch
  }: Partial<db.BucketUpload> & { id: string; from?: string }) => {
    const row = state.rows.get(id);
    if (!row || (from && row.state !== from)) return;
    const updated = { ...row, ...patch };
    state.rows.set(id, updated);
    return updated;
  },
  deleteBucketUploads: async (ids: string[]) =>
    ids.forEach((id) => state.rows.delete(id)),
  dismissFailedBucketUploads: async (ids: string[]) =>
    ids.flatMap((id) => {
      const row = state.rows.get(id);
      if (row?.state !== 'failed') return [];
      if (!row.openRequestId && !row.sessionId) {
        state.rows.delete(id);
        return [row];
      }
      const updated: db.BucketUpload = {
        ...row,
        state: 'canceling',
        error: null,
      };
      state.rows.set(id, updated);
      return [updated];
    }),
  getPendingBucketUploads: async (owner: string) =>
    structuredClone(
      [...state.pending.values()].filter((job) => job.owner === owner)
    ),
  saveBucketUploads: async (records: db.BucketUploadCheckpoint[]) =>
    records.forEach((job) =>
      state.pending.set(job.row.id, structuredClone(job))
    ),
  forgetBucketUploads: async (ids: string[]) =>
    ids.forEach((id) => state.pending.delete(id)),
}));
vi.mock('./bucketUploadTask', () => ({ createBucketUploadTask: vi.fn() }));
vi.mock('./bucketUploadCache', () => ({
  pickerCachePath: () => state.cache,
  restorePickerFile: async () => state.cache,
  removePickerFile: vi.fn(),
}));

const flag = { host: '~zod', name: 'files' };
const summary = (id: number): api.BucketsSummary => ({
  flag,
  state: {
    bucket: {
      id,
      title: 'Files',
      createdBy: flag.host,
      createdAt: 1,
      updatedBy: flag.host,
      updatedAt: 1,
    },
    group: flag,
    revision: 1,
    writers: [],
  },
});
const file = { name: 'example.txt', size: 12 };
const grant = {
  session: 'session',
  entryId: 7,
  url: 'PRIVATE',
  headers: [],
  expiresAt: 'expiry',
};
const open = vi.mocked(api.requestBucketsUpload);
const send = vi.mocked(api.sendBucketsAction);
const lookup = vi.mocked(api.getBucketsRequest);
const transfer = vi.mocked(createBucketUploadTask);
const first = () => [...state.rows.values()][0];
const until = async (phase: string) =>
  vi.waitFor(() => expect(first()?.state).toBe(phase));

beforeEach(() => {
  state.owner = '~zod';
  state.entries = [];
  state.cache = undefined;
  vi.mocked(api.getBuckets).mockResolvedValue([summary(1)]);
  open.mockResolvedValue(grant);
  vi.mocked(removePickerFile).mockResolvedValue(undefined);
  transfer.mockReturnValue({
    cancel: vi.fn().mockResolvedValue(undefined),
    upload: Promise.resolve(),
  });
  send.mockResolvedValue({ ok: null });
});

afterEach(() => {
  resetBucketUploads();
  state.rows.clear();
  state.pending.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

test('a queued cancel never opens a grant and a late grant is released exactly once', async () => {
  const gate = Promise.withResolvers<typeof grant>();
  open.mockReturnValue(gate.promise);
  await addUploads(flag, Array(4).fill(file), null);
  await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(3));
  const [active, , , queued] = [...state.rows.values()];
  await cancelUpload(queued);
  expect(state.rows.has(queued.id)).toBe(false);
  await Promise.all([cancelUpload(active), cancelUpload(active)]);
  gate.resolve(grant);
  await vi.waitFor(() => expect(state.rows.has(active.id)).toBe(false));
  expect(open).toHaveBeenCalledTimes(3);
  expect(transfer).toHaveBeenCalledTimes(2);
  expect(
    send.mock.calls.filter(([action]) => action.type === 'cancel-upload')
  ).toHaveLength(1);
});

test('aborts an active PUT, ignores late progress and preserves the session across offline restart', async () => {
  const next = Promise.withResolvers<void>();
  const cancel = vi.fn(async () => next.reject(new Error('aborted')));
  transfer.mockReturnValue({ upload: next.promise, cancel });
  send.mockRejectedValueOnce(new api.BadResponseError(503, 'unavailable'));
  await addUploads(flag, [file], null);
  await vi.waitFor(() => expect(transfer).toHaveBeenCalled());
  const row = first();
  await cancelUpload(row);
  await until('cleanup-pending');
  expect(cancel).toHaveBeenCalledTimes(1);
  transfer.mock.calls[0][3](90);
  expect(first().progress).toBe(row.progress);
  expect(state.pending.get(row.id)?.row.sessionId).toBe(grant.session);
  expect(JSON.stringify([...state.pending.values()])).not.toContain(grant.url);
  resetBucketUploads();
  state.rows.clear();
  await Promise.all([recoverBucketUploads(), recoverBucketUploads()]);
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
  expect(send.mock.calls.map(([action]) => action.type)).toEqual([
    'cancel-upload',
    'cancel-upload',
  ]);
  expect(send.mock.calls[0][1]).toBe(send.mock.calls[1][1]);
});

test('a published file wins over a lost finish, dismissal and late callbacks', async () => {
  const response = Promise.withResolvers<api.BucketsResponseBody>();
  send.mockImplementation(async (action) =>
    action.type === 'finish-upload' ? response.promise : { ok: null }
  );
  await addUploads(flag, [file], null);
  await vi.waitFor(() => expect(send).toHaveBeenCalled());
  const row = first();
  state.entries = [{ entryId: 7, status: 'ready' }];
  await Promise.all([cancelUpload(row), observePublishedUpload(row)]);
  response.reject(new Error('lost'));
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
  expect(send.mock.calls.map(([action]) => action.type)).toEqual([
    'finish-upload',
  ]);
  expect(open).toHaveBeenCalledTimes(1);
});

test('a late grant after logout cannot transfer or cancel as the next ship', async () => {
  const gate = Promise.withResolvers<typeof grant>();
  open.mockReturnValue(gate.promise);
  await addUploads(flag, [file], null);
  await vi.waitFor(() => expect(open).toHaveBeenCalled());
  await logoutBucketUploads(state.owner);
  state.owner = '~ten';
  state.generation++;
  gate.resolve(grant);
  await recoverBucketUploads();
  expect(transfer).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  expect(lookup).not.toHaveBeenCalled();
});

function checkpoint(
  patch: Partial<db.BucketUpload>,
  extra: Partial<db.BucketUploadCheckpoint> = {}
) {
  const row: db.BucketUpload = {
    id: 'saved',
    channelId: api.formatBucketsChannelId(flag),
    parentId: 12,
    name: file.name,
    size: file.size,
    mime: null,
    startedAt: 1,
    state: 'uploading',
    progress: 45,
    error: null,
    sessionId: grant.session,
    serverEntryId: grant.entryId,
    openRequestId: null,
    ...patch,
  };
  state.pending.set(row.id, { row, owner: '~zod', batchId: 'batch', ...extra });
  return row;
}

test('restores only verified native copies and never puts the same file twice', async () => {
  state.cache = 'file://cache/DocumentPicker/copy.txt';
  checkpoint(
    { state: 'queued', progress: 0, sessionId: null, serverEntryId: null },
    { cachePath: 'DocumentPicker/copy.txt', bucketId: 1 }
  );
  await Promise.all([recoverBucketUploads(), recoverBucketUploads()]);
  await until('completed');
  await recoverBucketUploads();
  expect(open).toHaveBeenCalledTimes(1);
  expect(open.mock.calls[0][0]).toMatchObject({
    name: file.name,
    parentId: 12,
  });
  expect(transfer.mock.calls[0][1]).toMatchObject({
    ...file,
    uri: state.cache,
  });
  expect(send).toHaveBeenCalledTimes(1);
  expect(state.pending.size).toBe(0);
});

test('a queued picker copy cannot follow a reused Bucket slug to a new workspace', async () => {
  state.cache = 'DocumentPicker/copy.txt';
  const gate = Promise.withResolvers<typeof grant>();
  open.mockReturnValue(gate.promise);
  await addUploads(flag, Array(4).fill(file), null);
  await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(3));
  const queued = [...state.rows.values()][3];
  expect(state.pending.get(queued.id)?.bucketId).toBe(1);
  resetBucketUploads();
  gate.resolve(grant);
  lookup.mockResolvedValue({ upload: grant });
  vi.mocked(api.getBuckets).mockResolvedValue([summary(2)]);
  await recoverBucketUploads();
  expect(state.rows.get(queued.id)?.state).toBe('interrupted');
  expect(open).toHaveBeenCalledTimes(3);
  expect(transfer).not.toHaveBeenCalled();
  expect(api.getBuckets).toHaveBeenCalledTimes(2);
});

test.each([
  { bucketId: 2, expected: 'interrupted', parentId: null, retries: 0 },
  { bucketId: 1, expected: 'failed', parentId: 42, retries: 1 },
])(
  'after a lost PUT to Bucket 1, cleanup leaves the file $expected in Bucket $bucketId',
  async ({ bucketId, expected, parentId, retries }) => {
    state.cache = 'DocumentPicker/copy.txt';
    checkpoint({ parentId: 42 }, { cachePath: state.cache, bucketId: 1 });
    vi.mocked(api.getBuckets).mockResolvedValue([summary(bucketId)]);
    send.mockRejectedValueOnce(
      new api.BucketsActionFailed('not-found', 'expired')
    );

    await recoverBucketUploads();
    await until(expected);
    expect(send.mock.calls[0][0]).toMatchObject({
      type: 'cancel-upload',
      sessionId: grant.session,
    });
    expect(first().parentId).toBe(parentId);
    expect(state.pending.get(first().id)?.row.parentId).toBe(parentId);
    await retryUpload(first());
    if (retries) await until('completed');
    expect(open).toHaveBeenCalledTimes(retries);
    expect(transfer).toHaveBeenCalledTimes(retries);
  }
);

test('finding the original Bucket again cannot retry a folder upload at the root', async () => {
  state.cache = 'DocumentPicker/copy.txt';
  checkpoint({ parentId: 42 }, { cachePath: state.cache, bucketId: 1 });
  vi.mocked(api.getBuckets).mockRejectedValueOnce(new Error('offline'));
  send.mockRejectedValueOnce(new Error('offline'));
  await recoverBucketUploads();
  await until('cleanup-pending');
  resetBucketUploads();
  await recoverBucketUploads();
  await until('interrupted');
  expect(first().parentId).toBeNull();
  expect(open).not.toHaveBeenCalled();
});

test.each(['unavailable', 'unknown', 'remote'])(
  'a fresh destination is required when the Bucket identity is %s',
  async (identity) => {
    state.cache = 'DocumentPicker/copy.txt';
    checkpoint(
      {
        state: 'queued',
        sessionId: null,
        serverEntryId: null,
        channelId:
          identity === 'remote'
            ? 'buckets/~ten/files'
            : api.formatBucketsChannelId(flag),
      },
      {
        cachePath: state.cache,
        bucketId: identity === 'unknown' ? undefined : 1,
      }
    );
    if (identity === 'unavailable')
      vi.mocked(api.getBuckets).mockRejectedValue(new Error('offline'));
    if (identity === 'remote')
      vi.mocked(api.getBuckets).mockResolvedValue([
        { ...summary(1), flag: { ...flag, host: '~ten' } },
      ]);
    await recoverBucketUploads();
    expect(first()).toMatchObject({ state: 'interrupted', parentId: null });
    expect(open).not.toHaveBeenCalled();
    expect(transfer).not.toHaveBeenCalled();
  }
);

test('a lockless web tab leaves another tab’s PUT alone on recovery and logout', async () => {
  vi.stubGlobal('document', {});
  vi.stubGlobal('navigator', {});
  const row = checkpoint({});
  await recoverBucketUploads();
  expect(state.rows.size).toBe(0);
  await addUploads(flag, [file], null);
  await until('completed');
  await logoutBucketUploads(state.owner);
  expect(state.pending.get(row.id)?.row).toEqual(row);
  expect(send.mock.calls.map(([action]) => action.type)).toEqual([
    'finish-upload',
  ]);
});

test('browser reload and evicted native cache require matching reselection into a fresh job', async () => {
  const row = checkpoint({
    state: 'queued',
    sessionId: null,
    serverEntryId: null,
  });
  checkpoint(
    { ...row, id: 'evicted' },
    { cachePath: 'ImagePicker/missing.txt', bucketId: 1 }
  );
  await recoverBucketUploads();
  expect([...state.rows.values()].map((x) => x.state)).toEqual([
    'interrupted',
    'interrupted',
  ]);
  expect(open).not.toHaveBeenCalled();
  const interrupted = first();
  await expect(
    reselectUpload(interrupted, { ...file, size: 13 })
  ).rejects.toThrow('original name and size');
  await expect(
    reselectUpload(interrupted, { ...file, name: 'other' })
  ).rejects.toThrow('original name and size');
  await Promise.all([
    reselectUpload(interrupted, file),
    reselectUpload(interrupted, file),
  ]);
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(open).toHaveBeenCalledTimes(1);
  expect(state.rows.has(row.id)).toBe(false);
  expect(state.rows.get('evicted')?.state).toBe('interrupted');
});

test('a lost begin is looked up without reserving again, then released before reselection', async () => {
  checkpoint({ sessionId: null, serverEntryId: null, openRequestId: 'begin' });
  lookup.mockResolvedValue({ upload: grant });
  await recoverBucketUploads();
  await until('interrupted');
  expect(lookup).toHaveBeenCalledWith('begin');
  expect(open).not.toHaveBeenCalled();
  expect(send.mock.calls[0][0]).toMatchObject({
    type: 'cancel-upload',
    sessionId: grant.session,
  });
  expect(first()).toMatchObject({
    sessionId: null,
    serverEntryId: grant.entryId,
    openRequestId: null,
  });
});

test.each(['confirming', 'failed'] as const)(
  'reconciles a %s finish with the same request and no second transfer',
  async (stateName) => {
    checkpoint({ state: stateName, progress: 96, openRequestId: 'finish' });
    await recoverBucketUploads();
    await until('completed');
    expect(send.mock.calls).toEqual([
      [{ type: 'finish-upload', flag, sessionId: grant.session }, 'finish'],
    ]);
    expect(open).not.toHaveBeenCalled();
    expect(transfer).not.toHaveBeenCalled();
  }
);

test('a published manifest wins on restart even if the previous process died while canceling', async () => {
  checkpoint({ state: 'canceling', openRequestId: 'finish' });
  state.entries = [{ entryId: 7, status: 'ready' }];
  await recoverBucketUploads();
  await until('completed');
  expect(send).not.toHaveBeenCalled();
  expect(state.pending.size).toBe(0);
});

test('a successful finish reply overtakes Cancel before the manifest arrives', async () => {
  const receipt = Promise.withResolvers<api.BucketsResponseBody>();
  const check = Promise.withResolvers<api.BucketsResponseBody | null>();
  lookup.mockReturnValue(check.promise);
  send.mockReturnValueOnce(receipt.promise);
  await addUploads(flag, [file], null);
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  await cancelUpload(first());
  await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
  receipt.resolve({ ok: null });
  await until('completed');
  check.resolve(null);
  expect(send).toHaveBeenCalledTimes(1);
  expect(state.pending.size).toBe(0);
});

test('revoked permission retains the session, stops automatic attempts and allows explicit retry', async () => {
  checkpoint({});
  send.mockRejectedValueOnce(
    new api.BucketsActionFailed('not-authorized', 'revoked')
  );
  await recoverBucketUploads();
  await until('cleanup-blocked');
  expect(first().error).toContain('Access revoked');
  resetBucketUploads();
  await recoverBucketUploads();
  await recoverBucketUploads();
  expect(send).toHaveBeenCalledTimes(1);
  expect(first().sessionId).toBe(grant.session);
  await Promise.all([retryUpload(first()), retryUpload(first())]);
  await until('interrupted');
  expect(send).toHaveBeenCalledTimes(2);
});

test('cancel frees a native slot even if the PUT never settles', async () => {
  const stalled = Promise.withResolvers<void>();
  transfer.mockReturnValue({
    cancel: async () => {},
    upload: stalled.promise,
  });
  await addUploads(flag, Array(4).fill(file), null);
  await vi.waitFor(() => expect(transfer).toHaveBeenCalledTimes(3));
  const row = first();
  await cancelUpload(row);
  await vi.waitFor(() => expect(transfer).toHaveBeenCalledTimes(4));
  expect(state.rows.has(row.id)).toBe(false);
  stalled.resolve();
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
  expect(
    send.mock.calls.filter(([a]) => a.type === 'finish-upload')
  ).toHaveLength(3);
});

test('cancel during a grant checkpoint retains the session and never starts the PUT', async () => {
  const barrier = Promise.withResolvers<void>();
  const save = db.saveBucketUploads;
  vi.spyOn(db, 'saveBucketUploads').mockImplementation(async (records) => {
    if (records[0].row.sessionId) await barrier.promise;
    await save(records);
  });
  const gate = Promise.withResolvers<api.BucketsResponseBody>();
  send.mockReturnValue(gate.promise);
  await addUploads(flag, [file], null);
  await vi.waitFor(() => expect(db.saveBucketUploads).toHaveBeenCalledTimes(3));
  const cancel = cancelUpload(first());
  barrier.resolve();
  await cancel;
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(transfer).not.toHaveBeenCalled();
  expect(state.pending.get(first().id)).toMatchObject({
    cancelRequestId: send.mock.calls[0][1],
    row: { sessionId: grant.session, state: 'canceling' },
  });
  gate.resolve({ ok: null });
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
});

test('a retry racing removal cannot requeue the captured failure', async () => {
  open.mockRejectedValueOnce(
    new api.BucketsActionFailed('not-authorized', 'denied')
  );
  await addUploads(flag, [file], null);
  await until('failed');
  const row = first();
  const retry = retryUpload(row);
  await Promise.all([retry, cancelUpload(row), retryUpload(row)]);
  expect(state.rows.size).toBe(0);
  expect(state.pending.size).toBe(0);
  expect(open).toHaveBeenCalledTimes(1);
  expect(send).not.toHaveBeenCalled();
});

test('missing begin receipt stays visible and can be checked without another grant', async () => {
  checkpoint({
    sessionId: null,
    serverEntryId: null,
    openRequestId: 'missing',
  });
  lookup.mockResolvedValueOnce(null).mockResolvedValueOnce({ upload: grant });
  await recoverBucketUploads();
  await until('cleanup-pending');
  expect(first().openRequestId).toBe('missing');
  await retryUpload(first());
  await until('interrupted');
  expect(open).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledOnce();
});

test('Check and restart both honor the original finish retry deadline', async () => {
  vi.useFakeTimers();
  send.mockRejectedValueOnce(new api.BadResponseError(503, 'busy', 45_000));
  await addUploads(flag, [file], null);
  await vi.advanceTimersByTimeAsync(0);
  expect(first().state).toBe('failed');
  await retryUpload(first());
  await vi.advanceTimersByTimeAsync(10_000);
  expect(send).toHaveBeenCalledOnce();
  resetBucketUploads();
  await recoverBucketUploads();
  await vi.advanceTimersByTimeAsync(34_999);
  expect(send).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  expect(send.mock.calls).toEqual([send.mock.calls[0], send.mock.calls[0]]);
  expect(transfer).toHaveBeenCalledOnce();
  expect(first().state).toBe('completed');
});

test('removing a deferred finish cancels the session and its scheduled Check', async () => {
  vi.useFakeTimers();
  checkpoint(
    { state: 'failed', openRequestId: 'finish' },
    { retryAt: Date.now() + 45_000 }
  );
  await recoverBucketUploads();
  await removeFailedUploads([first().id]);
  await vi.advanceTimersByTimeAsync(45_000);
  expect(send.mock.calls.map(([action]) => action.type)).toEqual([
    'cancel-upload',
  ]);
  expect(state.pending.size).toBe(0);
});

test('cleanup honors Retry-After across process restarts and manual retries', async () => {
  vi.useFakeTimers();
  checkpoint({ state: 'canceling' });
  send.mockRejectedValueOnce(new api.BadResponseError(503, 'busy', 45_000));
  await recoverBucketUploads();
  await vi.advanceTimersByTimeAsync(0);
  expect(first().state).toBe('cleanup-pending');
  resetBucketUploads();
  await recoverBucketUploads();
  await retryUpload(first());
  await vi.advanceTimersByTimeAsync(44_999);
  expect(send).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  expect(send).toHaveBeenCalledTimes(2);
  expect(state.pending.size).toBe(0);
});

test('an auth failure after reauthentication needs manual intervention', async () => {
  vi.useFakeTimers();
  checkpoint({ state: 'canceling' });
  send.mockRejectedValueOnce(new Response(null, { status: 403 }));
  await recoverBucketUploads();
  await vi.advanceTimersByTimeAsync(90_000);
  expect(send).toHaveBeenCalledOnce();
  expect(first().state).toBe('cleanup-blocked');
});

test.each(['restart', 'reconnect', 'stale snapshot', 'storage still full'])(
  'bulk removal survives a journal failure and %s without repeating finish',
  async (next) => {
    send.mockRejectedValueOnce(new api.BadResponseError(403, 'denied'));
    await recoverBucketUploads();
    await addUploads(flag, [file], null);
    await until('failed');
    const row = first();
    const save = vi.spyOn(db, 'saveBucketUploads');
    if (next === 'stale snapshot')
      save.mockRejectedValueOnce(new Error('quota'));
    else save.mockRejectedValue(new Error('quota'));
    await expect(removeFailedUploads([row.id])).rejects.toThrow('quota');
    expect(first()).toMatchObject({
      state: 'cleanup-pending',
      error: expect.stringContaining('storage'),
    });
    if (next === 'stale snapshot') state.rows.clear();
    else expect(state.pending.get(row.id)?.row.state).toBe('failed');
    if (next === 'storage still full') {
      vi.useFakeTimers();
      resetBucketUploads();
      await recoverBucketUploads();
      await vi.advanceTimersByTimeAsync(0);
      vi.useRealTimers();
      expect(lookup).toHaveBeenCalledOnce();
      expect(first().state).toBe('cleanup-pending');
      expect(send).toHaveBeenCalledOnce();
    }
    save.mockRestore();
    if (next === 'restart' || next === 'stale snapshot') resetBucketUploads();
    await recoverBucketUploads();
    await vi.waitFor(() => expect(state.pending.size).toBe(0));
    expect(send.mock.calls.map(([action]) => action.type)).toEqual([
      'finish-upload',
      'cancel-upload',
    ]);
    expect(send.mock.calls[1][0]).toMatchObject({ sessionId: grant.session });
    expect(transfer).toHaveBeenCalledOnce();
  }
);

test('a bulk dismissal targets only captured failures and bounds remote work', async () => {
  const active = Promise.withResolvers<void>();
  transfer.mockReturnValueOnce({
    upload: active.promise,
    cancel: async () => {},
  });
  await addUploads(flag, [file], null);
  await vi.waitFor(() => expect(transfer).toHaveBeenCalled());
  const failed = Array(6).fill(file);
  open.mockRejectedValue(new Error('offline'));
  await addUploads(flag, failed, null);
  await vi.waitFor(() =>
    expect(
      [...state.rows.values()].filter((r) => r.state === 'failed')
    ).toHaveLength(6)
  );
  await addUploads(flag, Array(1081).fill({ ...file, size: 0 }), null);
  const ids = [...state.rows.keys()];
  const gate = Promise.withResolvers<api.BucketsResponseBody>();
  lookup.mockReturnValue(gate.promise);
  const dismiss = removeFailedUploads(ids);
  await addUploads(flag, [{ ...file, name: 'late', size: 0 }], null);
  expect(await removeFailedUploads(ids)).toBe(0);
  expect(await dismiss).toBe(1081);
  await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(3));
  gate.resolve({ upload: grant });
  await vi.waitFor(() => expect(state.rows.size).toBe(2));
  expect(send.mock.calls.map(([a]) => a.type)).toEqual(
    Array(6).fill('cancel-upload')
  );
  active.resolve();
  await until('completed');
  expect([...state.rows.values()].at(-1)?.name).toBe('late');
});

test('cancel during the local begin write needs no host or receipt lookup', async () => {
  const barrier = Promise.withResolvers<void>();
  const update = db.updateBucketUpload;
  vi.spyOn(db, 'updateBucketUpload').mockImplementationOnce(async (patch) => {
    await barrier.promise;
    return update(patch);
  });
  await addUploads(flag, [file], null);
  await vi.waitFor(() => expect(db.updateBucketUpload).toHaveBeenCalledOnce());
  const cancel = cancelUpload(first());
  barrier.resolve();
  await cancel;
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
  expect(lookup).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

test('a cancel during a pending finish withdraws only that session', async () => {
  checkpoint({ state: 'canceling', openRequestId: 'finish' });
  lookup.mockResolvedValueOnce({ pending: null });
  await recoverBucketUploads();
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
  expect(send.mock.calls.map(([action]) => action)).toEqual([
    expect.objectContaining({
      type: 'cancel-upload',
      sessionId: grant.session,
    }),
  ]);
});

test('logout stops local selections and retains only this ship’s cleanup until its next login', async () => {
  state.cache = 'DocumentPicker/queued';
  checkpoint(
    { id: 'selected', state: 'queued', sessionId: null, serverEntryId: null },
    { cachePath: state.cache }
  );
  checkpoint(
    { id: 'issued', state: 'confirming', openRequestId: 'finish' },
    { cachePath: 'DocumentPicker/issued' }
  );
  checkpoint(
    { id: 'other', state: 'queued', sessionId: null },
    { owner: '~ten', batchId: 'theirs' }
  );
  await logoutBucketUploads(state.owner);
  expect(state.pending.has('selected')).toBe(false);
  expect(state.pending.get('issued')?.row).toMatchObject({
    state: 'canceling',
    sessionId: grant.session,
    openRequestId: 'finish',
  });
  expect(state.pending.get('issued')?.row.name).not.toBe(file.name);
  expect(state.pending.get('other')?.row.state).toBe('queued');
  expect(removePickerFile).toHaveBeenCalledOnce();
  expect(removePickerFile).toHaveBeenCalledWith(state.cache);
  expect(send).not.toHaveBeenCalled();

  state.generation++;
  lookup.mockResolvedValue(null);
  await recoverBucketUploads();
  await vi.waitFor(() => expect(state.pending.has('issued')).toBe(false));
  expect(lookup).toHaveBeenCalledWith('finish');
  expect(send.mock.calls.map(([action]) => action.type)).toEqual([
    'cancel-upload',
  ]);
  expect(open).not.toHaveBeenCalled();
  expect(removePickerFile).toHaveBeenCalledWith('DocumentPicker/issued');
});

test('a lost HTTP response stays bound to the same request through Check and Remove', async () => {
  open.mockRejectedValue(new Error('offline'));
  lookup.mockResolvedValueOnce({ upload: grant });
  await addUploads(flag, [file], null);
  await until('failed');
  const requestId = open.mock.calls[0][1];
  expect(first().openRequestId).toEqual(requestId);
  await retryUpload(first());
  await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
  await until('failed');
  expect(lookup).toHaveBeenCalledWith(requestId);
  expect(send.mock.calls[0][0]).toMatchObject({
    type: 'cancel-upload',
    sessionId: grant.session,
  });
  await cancelUpload(first());
  expect(open.mock.calls.map(([, id]) => id)).toEqual([requestId, requestId]);
  expect(state.pending.size).toBe(0);
});

test('auth denied before dispatch creates no cleanup obligation', async () => {
  open.mockRejectedValueOnce(new Response(null, { status: 403 }));
  await addUploads(flag, [file], null);
  await until('failed');
  expect(first().openRequestId).toBeNull();
  await cancelUpload(first());
  expect(lookup).not.toHaveBeenCalled();
  expect(state.pending.size).toBe(0);
});

test('a rate limit pauses and retries the original grant id', async () => {
  vi.useFakeTimers();
  open.mockRejectedValueOnce(new api.BadResponseError(429, '', 25000));
  await addUploads(flag, [file], null);
  await vi.advanceTimersByTimeAsync(24000);
  expect(open).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(6500);
  expect(open).toHaveBeenCalledTimes(2);
  expect(open.mock.calls[1][1]).toBe(open.mock.calls[0][1]);
  expect(transfer).toHaveBeenCalledOnce();
});

test('a late manifest after a missing session wins over reselection', async () => {
  checkpoint(
    { openRequestId: 'finish', state: 'cleanup-pending' },
    { keepForRetry: true }
  );
  lookup.mockResolvedValue(null);
  send.mockRejectedValueOnce(
    new api.BucketsActionFailed('not-found', 'expired')
  );
  await recoverBucketUploads();
  await until('interrupted');
  state.entries.push({ entryId: grant.entryId, status: 'ready' });
  await reselectUpload(first(), file);
  await until('completed');
  expect(open).not.toHaveBeenCalled();
  expect(transfer).not.toHaveBeenCalled();
});

test('a failed local cache removal does not prevent recovery of the next session', async () => {
  checkpoint(
    { id: 'settled', state: 'completed' },
    { cachePath: 'DocumentPicker/old' }
  );
  checkpoint({
    id: 'other',
    state: 'canceling',
    sessionId: 'another',
    serverEntryId: 9,
  });
  vi.mocked(removePickerFile).mockRejectedValueOnce(new Error('busy'));
  await recoverBucketUploads();
  await vi.waitFor(() => expect(state.pending.has('other')).toBe(false));
  expect(state.pending.has('settled')).toBe(true);
  expect(send.mock.calls[0][0]).toMatchObject({
    type: 'cancel-upload',
    sessionId: 'another',
  });
});

test('a partial selection write cannot start a surprise upload on restart', async () => {
  const save = db.saveBucketUploads;
  vi.spyOn(db, 'saveBucketUploads').mockImplementationOnce(async (records) => {
    await save(records.slice(0, 1));
    throw new Error('quota');
  });
  state.cache = 'DocumentPicker/queued';
  await expect(addUploads(flag, [file, file], null)).rejects.toThrow('quota');
  resetBucketUploads();
  await recoverBucketUploads();
  expect(state.pending.size).toBe(0);
  expect(open).not.toHaveBeenCalled();
});

test('when a grant cannot be saved, the failed row can still release it by its durable id', async () => {
  const save = db.saveBucketUploads;
  let full = true;
  vi.spyOn(db, 'saveBucketUploads').mockImplementation(async (records) => {
    if (full && records[0]?.row.sessionId) throw new Error('quota');
    await save(records);
  });
  await addUploads(flag, [file], null);
  await until('failed');
  expect(transfer).not.toHaveBeenCalled();
  const id = open.mock.calls[0][1];
  expect(first().error).toContain('storage');
  expect(state.pending.get(first().id)?.row.openRequestId).toBe(id);
  full = false;
  lookup.mockResolvedValue({ upload: grant });
  await cancelUpload(first());
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
  expect(lookup).toHaveBeenCalledWith(id);
  expect(send.mock.calls[0][0]).toMatchObject({
    type: 'cancel-upload',
    sessionId: grant.session,
  });
  expect(open).toHaveBeenCalledOnce();
});

test('dismissal after bounded attempts keeps one cleanup id and no visible row across restart', async () => {
  vi.useFakeTimers();
  checkpoint({ state: 'canceling' }, { cachePath: 'DocumentPicker/failed' });
  send.mockRejectedValue(new Error('offline'));
  await recoverBucketUploads();
  await vi.advanceTimersByTimeAsync(180000);
  expect(send).toHaveBeenCalledTimes(4);
  expect(first().error).toContain('retries paused');
  const id = send.mock.calls[0][1];
  expect(send.mock.calls.map(([, requestId]) => requestId)).toEqual([
    id,
    id,
    id,
    id,
  ]);
  const stale = first();
  await cancelUpload(stale);
  expect(state.rows.size).toBe(0);
  expect(state.pending.get(stale.id)).toMatchObject({
    dismissed: true,
    cancelRequestId: id,
  });
  expect(removePickerFile).not.toHaveBeenCalled();

  resetBucketUploads();
  state.rows.set(stale.id, stale);
  const gate = Promise.withResolvers<api.BucketsResponseBody>();
  send.mockReturnValue(gate.promise);
  await recoverBucketUploads();
  await vi.advanceTimersByTimeAsync(0);
  expect(state.rows.size).toBe(0);
  expect(send.mock.calls[4][1]).toBe(id);
  gate.resolve({ ok: null });
  await vi.advanceTimersByTimeAsync(0);
  expect(state.pending.size).toBe(0);
  expect(removePickerFile).toHaveBeenCalledWith('DocumentPicker/failed');
});

test('dismissing a revoked upload never retries the refusal in the background', async () => {
  checkpoint(
    { state: 'cleanup-blocked', error: 'Access revoked' },
    { cachePath: 'DocumentPicker/blocked' }
  );
  await recoverBucketUploads();
  await cancelUpload(first());
  resetBucketUploads();
  await recoverBucketUploads();
  expect(state.rows.size).toBe(0);
  expect(state.pending.get('saved')?.row.sessionId).toBe(grant.session);
  expect(removePickerFile).toHaveBeenCalledWith('DocumentPicker/blocked');
  expect(state.pending.get('saved')?.cachePath).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
  await logoutBucketUploads(state.owner);
  state.generation++;
  await recoverBucketUploads();
  expect(first().state).toBe('cleanup-blocked');
  expect(send).not.toHaveBeenCalled();
  await retryUpload(first());
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
});

test('a canceled grant releases its slot before a late reply', async () => {
  const gate = Promise.withResolvers<typeof grant>();
  open.mockReturnValue(gate.promise);
  await addUploads(flag, Array(4).fill(file), null);
  await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(3));
  await cancelUpload(first());
  await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(4));
  gate.resolve(grant);
  await vi.waitFor(() => expect(state.pending.size).toBe(0));
  expect(
    send.mock.calls.filter(([action]) => action.type === 'cancel-upload')
  ).toHaveLength(1);
  expect(transfer).toHaveBeenCalledTimes(3);
});

test('a remote Bucket disappearing locally cannot confirm release of a host session', async () => {
  checkpoint({ channelId: 'buckets/~ten/files', state: 'canceling' });
  send.mockRejectedValueOnce(
    new api.BucketsActionFailed('not-found', 'no such bucket')
  );
  await recoverBucketUploads();
  await until('cleanup-blocked');
  expect(state.pending.get('saved')?.row.sessionId).toBe(grant.session);
  expect(removePickerFile).not.toHaveBeenCalled();
});

test('a queued native cancellation stays canceled if picker cleanup fails before restart', async () => {
  const gate = Promise.withResolvers<typeof grant>();
  open.mockReturnValue(gate.promise);
  state.cache = 'DocumentPicker/queued';
  await addUploads(flag, Array(4).fill(file), null);
  await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(3));
  const queued = [...state.rows.values()][3];
  vi.mocked(removePickerFile).mockRejectedValueOnce(new Error('cache busy'));
  await expect(cancelUpload(queued)).rejects.toThrow('cache busy');
  expect(state.pending.get(queued.id)?.row.state).toBe('canceling');
  resetBucketUploads();
  gate.resolve(grant);
  lookup.mockResolvedValue({ upload: grant });
  await recoverBucketUploads();
  await vi.waitFor(() => expect(state.pending.has(queued.id)).toBe(false));
  expect(open).toHaveBeenCalledTimes(3);
  expect(transfer).not.toHaveBeenCalled();
});

test('Fast Refresh keeps the same live native transfer and worker', async () => {
  const put = Promise.withResolvers<void>();
  state.cache = 'DocumentPicker/live';
  transfer.mockReturnValueOnce({ upload: put.promise, cancel: async () => {} });
  await addUploads(flag, [file], null);
  await vi.waitFor(() => expect(transfer).toHaveBeenCalledOnce());
  vi.resetModules();
  const refreshed = await import('./bucketUploadJobs');
  await refreshed.recoverBucketUploads();
  expect(refreshed.hasUploadJob(first().id)).toBe(true);
  expect(first().state).toBe('uploading');
  expect(send).not.toHaveBeenCalled();
  put.resolve();
  await until('completed');
  expect(transfer).toHaveBeenCalledOnce();
  expect(send.mock.calls.map(([action]) => action.type)).toEqual([
    'finish-upload',
  ]);
});

test('a terminal unknown grant only starts over after explicit reselection', async () => {
  vi.useFakeTimers();
  open.mockRejectedValueOnce(
    new api.BucketsActionFailed('unknown', 'no reply')
  );
  lookup.mockResolvedValue({ error: { type: 'unknown', message: 'no reply' } });
  await addUploads(flag, [file], null);
  await vi.advanceTimersByTimeAsync(10000);
  expect(open).toHaveBeenCalledOnce();
  const original = first();
  await retryUpload(original);
  await vi.advanceTimersByTimeAsync(180000);
  expect(first().state).toBe('interrupted');
  expect(lookup).toHaveBeenCalledOnce();
  expect(transfer).not.toHaveBeenCalled();
  resetBucketUploads();
  await recoverBucketUploads();
  expect(lookup).toHaveBeenCalledOnce();
  await reselectUpload(first(), file);
  await vi.advanceTimersByTimeAsync(0);
  expect(transfer).toHaveBeenCalledOnce();
  expect(open.mock.calls[1][1]).not.toBe(original.openRequestId);
  expect(state.pending.get(original.id)).toMatchObject({
    dismissed: true,
    row: { openRequestId: original.openRequestId },
  });
});
