import {
  BUCKETS_AUTH_FAILURE_STATUSES,
  BadResponseError,
  BucketsActionFailed,
  type BucketsFlag,
  type BucketsUploadGrant,
  formatBucketsChannelId,
  getBuckets,
  getBucketsRequest,
  getClientGeneration,
  getCurrentUserId,
  mintRequestId,
  parseBucketsChannelId,
  requestBucketsUpload,
  sendBucketsAction,
} from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';

import type { BucketUploadCandidate } from '../../ui';
import {
  pickerCachePath,
  removePickerFile,
  restorePickerFile,
} from './bucketUploadCache';
import {
  FINISH_UNCONFIRMED,
  canRepeatUploadRequest,
  finishUpload,
  isFinishRefusal,
} from './bucketUploadFinish';
import {
  type UploadBatch,
  claimUploadBatch,
  withPendingUploads,
} from './bucketUploadOwnership';
import { uploadCandidateProblem } from './bucketUploadPreflight';
import {
  MAX_CONCURRENT_UPLOADS,
  dequeueUpload,
  enqueueUpload,
  holdUploadQueue,
  noteUploadOpened,
  requeueRefusedUpload,
  releaseUploadSlot,
  resetUploadQueue,
} from './bucketUploadQueue';
import { type Job, uploads } from './bucketUploadRuntime';
import { createBucketUploadTask } from './bucketUploadTask';
import type { BucketUploadTask } from './bucketUploadTask.types';

const logger = createDevLogger('BucketUploads', false);
const PROGRESS_WRITE_INTERVAL_MS = 250;
const RETRY_DELAYS = [5000, 15000, 60000];
const INTERRUPTED = 'Interrupted — select the file again';
const SAVE_ERROR =
  'Could not save upload progress. Check device storage and retry.';

type Row = db.BucketUpload;
type Checkpoint = db.BucketUploadCheckpoint;
// One run per local id across every pane. A stale callback holds the old
// object even when the same account logs back in and recovers the same id.
const { jobs, pending, resolving, listeners } = uploads;

function owns(job: Job) {
  return (
    job.generation === getClientGeneration() &&
    jobs.get(job.record.row.id) === job
  );
}

function current(job: Job) {
  return owns(job) && !job.retiring;
}

function uploading(job: Job) {
  return current(job) && !job.stopping;
}

function report(operation: string, cause: unknown) {
  // Network and filesystem errors may include a capability or a local path.
  logger.trackError('Bucket upload failed', {
    operation,
    kind: cause instanceof Error ? cause.name : 'unknown',
  });
}

function remember(
  record: Checkpoint,
  flag: BucketsFlag,
  batch: UploadBatch,
  source?: BucketUploadCandidate
) {
  batch.remaining++;
  const job: Job = {
    record,
    flag,
    batch,
    source,
    generation: getClientGeneration(),
  };
  jobs.set(record.row.id, job);
  return job;
}

function forget(job: Job) {
  if (jobs.get(job.record.row.id) !== job) return;
  jobs.delete(job.record.row.id);
  if (--job.batch.remaining === 0) job.batch.release?.();
}

export function hasUploadJob(id: string) {
  const job = jobs.get(id);
  return job !== undefined && owns(job);
}

// A grant and a Cancel can cross in either order. Serialize only their
// checkpoints, so neither write overwrites the other's session or intent.
// Each caller handles its own rejection. Cleanup can follow a failed write.
function serialize<T>(job: Job, commit: () => Promise<T>) {
  const done = job.writing ? job.writing.then(commit, commit) : commit();
  job.writing = done;
  return done;
}

function write(
  job: Job,
  patch: Partial<Row>,
  metadata: Partial<Omit<Checkpoint, 'row'>> = {},
  from?: Row['state']
) {
  return serialize(job, async () => {
    if (
      !current(job) ||
      (from && (job.stopping || from !== job.record.row.state))
    )
      return false;
    const { id, state } = job.record.row;
    const row = { ...job.record.row, ...patch };
    const record = { ...job.record, ...metadata, row };
    // Persist intent first. On a crash the journal can rebuild a missing
    // or older row, even if the browser never saved its SQLite snapshot.
    try {
      await db.saveBucketUploads([record]);
    } catch (cause) {
      if (!current(job)) throw cause;
      // Stop before the next host call. The last durable id still lets the
      // user check a grant or finish once the device has room again.
      const failed = {
        state: job.stopping ? 'cleanup-pending' : 'failed',
        error: SAVE_ERROR,
      } as const;
      Object.assign(job.record.row, failed);
      await db.updateBucketUpload({ id, from: state, ...failed });
      throw cause;
    }
    if (!current(job)) return false;
    job.record = record;
    if (record.dismissed) return true;
    const changed = await db.updateBucketUpload({ id, from: state, ...patch });
    return !!changed && current(job);
  });
}

async function retire(job: Job, published: boolean) {
  if (!current(job)) return;
  job.retiring = true;
  dequeueUpload(job.record.row.id);
  pending.delete(job);
  try {
    await serialize(job, async () => {
      if (!owns(job)) return;
      const { row, cachePath } = job.record;
      if (published) {
        // Keep completed bytes in the aggregate until the batch settles.
        await db.updateBucketUpload({
          id: row.id,
          state: 'completed',
          progress: 100,
          error: null,
        });
      } else {
        await db.deleteBucketUploads([row.id]);
      }
      if (!owns(job)) return;
      await removePickerFile(cachePath);
      if (!owns(job)) return;
      await db.forgetBucketUploads([row.id]);
      if (!owns(job)) return;
      forget(job);
      logger.trackEvent('Bucket upload settled', {
        outcome: published ? 'published' : 'removed',
      });
    });
  } finally {
    job.retiring = false;
  }
}

export async function observePublishedUpload(row: Row) {
  const job = jobs.get(row.id);
  if (
    job &&
    row.serverEntryId !== null &&
    row.serverEntryId === job.record.row.serverEntryId
  ) {
    await retire(job, true).catch((cause) => report('publish', cause));
  }
}

export function clearCompletedUploads(ids: string[]) {
  void db
    .deleteBucketUploads(ids)
    .catch((cause) => report('clear completed', cause));
}

async function published(job: Job) {
  const { channelId, serverEntryId } = job.record.row;
  if (serverEntryId === null) return false;
  if (!(await db.isBucketEntryReady({ channelId, entryId: serverEntryId })))
    return false;
  await retire(job, true);
  return true;
}

function start(job: Job) {
  enqueueUpload(job.record.row.id, () =>
    run(job).catch((error) => report('transfer', error))
  );
}

// A local replica may still describe a deleted remote Bucket. Only the
// host's own summaries can authorize restarting a saved picker copy.
async function hostedBucketIds(owner: string) {
  const ids = new Map<string, number>();
  try {
    for (const { flag, state } of await getBuckets()) {
      if (flag.host === owner)
        ids.set(formatBucketsChannelId(flag), state.bucket.id);
    }
  } catch (cause) {
    report('verify upload destination', cause);
  }
  return ids;
}

export async function addUploads(
  flag: BucketsFlag,
  candidates: BucketUploadCandidate[],
  parentId: number | null
) {
  if (!candidates.length) return;
  const session = enterSession();
  const owner = getCurrentUserId();
  const batchId = mintRequestId();
  const channelId = formatBucketsChannelId(flag);
  const paths = candidates.map((candidate) => pickerCachePath(candidate.uri));
  const bucketId =
    flag.host === owner && paths.some(Boolean)
      ? (await hostedBucketIds(owner)).get(channelId)
      : undefined;
  const batch = await claimUploadBatch(batchId);
  if (!batch) throw new Error('This selection is already being uploaded');
  if (session !== getClientGeneration() || session !== uploads.generation) {
    batch.release?.();
    return;
  }
  const startedAt = Date.now();
  const selected = candidates.map((candidate, index) => {
    const problem = uploadCandidateProblem(candidate);
    return remember(
      {
        owner,
        batchId,
        cachePath: paths[index],
        bucketId,
        row: {
          id: `bucket-upload-${batchId}-${index}`,
          channelId,
          parentId,
          name: candidate.name,
          mime: candidate.mimeType ?? null,
          size: candidate.size,
          startedAt,
          state: problem ? 'failed' : 'queued',
          progress: 0,
          error: problem,
          sessionId: null,
          serverEntryId: null,
          openRequestId: null,
        },
      },
      flag,
      batch,
      candidate
    );
  });
  const rows = selected.map((job) => job.record);
  try {
    await db.saveBucketUploads(rows);
    if (!current(selected[0])) return;
    await db.upsertBucketUploads(rows.map(({ row }) => row));
  } catch (cause) {
    // AsyncStorage can reject partway through a multiSet. No grant has
    // been requested, so none of this selection should run on next launch.
    try {
      await db.forgetBucketUploads(rows.map(({ row }) => row.id));
    } finally {
      selected.forEach(forget);
    }
    throw cause;
  }
  logger.trackEvent('Bucket uploads selected', { count: selected.length });
  for (const job of selected) {
    if (uploading(job) && job.record.row.state === 'queued') start(job);
  }
}

async function granted(job: Job, grant: BucketsUploadGrant) {
  return write(
    job,
    {
      sessionId: grant.session,
      serverEntryId: grant.entryId,
      openRequestId: null,
      progress: 5,
    },
    { grantExpiresAt: grant.expiresAt }
  );
}

// A failed reauth can surface a raw response rather than BadResponseError.
function responseStatus(cause: unknown) {
  return cause instanceof BadResponseError || cause instanceof Response
    ? cause.status
    : 0;
}

async function begin(job: Job) {
  const { row } = job.record;
  const openRequestId = row.openRequestId ?? mintRequestId();
  if (
    !(await write(job, {
      state: 'uploading',
      progress: 1,
      error: null,
      openRequestId,
    }))
  )
    return;
  if (!uploading(job)) {
    // Cancel landed during the local write, before this new request left.
    if (current(job) && !row.openRequestId)
      await write(job, { openRequestId: null });
    return;
  }
  const open = () =>
    requestBucketsUpload(
      {
        type: 'begin-upload',
        flag: job.flag,
        checksum: null,
        mime: row.mime ?? 'application/octet-stream',
        name: row.name,
        size: row.size,
        parentId: row.parentId,
      },
      openRequestId
    );

  let grant: BucketsUploadGrant;
  let repeated = !!row.openRequestId;
  try {
    grant = await open().catch((cause) => {
      if (!uploading(job) || !canRepeatUploadRequest(cause)) throw cause;
      repeated = true;
      return open();
    });
  } catch (cause) {
    if (!current(job)) return;
    const refused = cause instanceof BucketsActionFailed;
    const status = responseStatus(cause);
    const denied = !repeated && BUCKETS_AUTH_FAILURE_STATUSES.includes(status);
    const definite = (refused && cause.type !== 'unknown') || denied;
    if (job.stopping) {
      if (definite) await write(job, { openRequestId: null });
      return;
    }
    // A forwarded request can also answer "unknown" after losing a grant.
    // Check its receipt on Retry or Remove. Never mint another id for it.
    const retryAfter =
      cause instanceof BadResponseError ? cause.retryAfterMs : undefined;
    if (refused && !definite) holdUploadQueue();
    if (
      (status === 429 || (status === 503 && retryAfter)) &&
      requeueRefusedUpload(row.id, retryAfter)
    ) {
      await write(job, { state: 'queued', progress: 0 });
    } else {
      await write(job, {
        state: 'failed',
        error: denied
          ? 'Access denied'
          : refused && definite
            ? cause.message
            : 'The host did not confirm the upload request',
        openRequestId: definite ? null : openRequestId,
      });
      report('begin', cause);
    }
    return;
  }
  if (!current(job)) return;
  noteUploadOpened(row.id);
  if (await granted(job, grant)) return grant;
}

async function run(job: Job) {
  if (!uploading(job)) return;
  const { source } = job;
  const { id, state } = job.record.row;
  if (!source || state !== 'queued') return;
  job.opening = true;
  let grant: BucketsUploadGrant | undefined;
  try {
    grant = await begin(job);
  } finally {
    job.opening = false;
    if (current(job) && job.stopping) schedule(job);
  }
  if (!grant || !uploading(job)) return;
  let writtenAt = 0;
  let writtenProgress = 5;
  try {
    let task: BucketUploadTask;
    task = createBucketUploadTask(
      grant.url,
      source,
      Object.fromEntries(grant.headers),
      (progress) => {
        if (!uploading(job) || !job.task || job.task !== task) return;
        const next = Math.max(5, Math.round(5 + progress * 0.9));
        const now = Date.now();
        if (
          next <= writtenProgress ||
          now - writtenAt < PROGRESS_WRITE_INTERVAL_MS
        )
          return;
        writtenAt = now;
        writtenProgress = next;
        job.record.row.progress = next;
        void db
          .updateBucketUpload({ id, from: 'uploading', progress: next })
          .catch((cause) => report('progress', cause));
      }
    );
    job.task = task;
    await task.upload;
  } catch (cause) {
    if (uploading(job)) {
      report('transfer', cause);
      await release(job, { keepForRetry: true });
    }
    return;
  } finally {
    job.task = undefined;
  }

  if (!uploading(job)) return;
  const requestId = mintRequestId();
  if (
    !(await write(job, {
      state: 'confirming',
      openRequestId: requestId,
      progress: 96,
    })) ||
    !uploading(job)
  )
    return;
  await confirm(job);
}

function retryDeadline(cause: unknown) {
  return cause instanceof BadResponseError && cause.retryAfterMs
    ? Date.now() + cause.retryAfterMs
    : undefined;
}

async function confirm(job: Job) {
  const { sessionId, openRequestId } = job.record.row;
  if (!sessionId || !openRequestId || !uploading(job)) return;
  try {
    await finishUpload(
      job.flag,
      sessionId,
      openRequestId,
      (action, requestId) => {
        if (!uploading(job)) throw new Error('Stopped');
        return sendBucketsAction(action, requestId);
      }
    );
  } catch (cause) {
    if (!uploading(job) || (await published(job)) || !uploading(job)) return;
    if (isFinishRefusal(cause)) {
      // Already settled sessions can also refuse a repeat finish. Never
      // start another PUT until the original session has been checked.
      await release(job, { keepForRetry: true });
    } else {
      await write(
        job,
        { state: 'failed', error: FINISH_UNCONFIRMED },
        { retryAt: retryDeadline(cause) }
      );
    }
    report('finish', cause);
    return;
  }
  // The host only answers OK after publishing. It can win a race with
  // Cancel even if the subscription hasn't delivered the entry yet.
  if (current(job)) await retire(job, true);
}

// Releasing quota must not occupy a transfer slot while an offline host
// times out. One bounded pool covers abandoned sessions and bulk dismissal.
function schedule(job: Job) {
  if (!current(job) || job.opening || resolving.has(job) || pending.has(job))
    return;
  pending.set(job, { at: job.record.retryAt ?? Date.now(), attempt: 0 });
  drain();
}

function drain() {
  if (uploads.timer) clearTimeout(uploads.timer);
  let next = Infinity;
  for (const [job, { at, attempt }] of pending) {
    if (resolving.size >= MAX_CONCURRENT_UPLOADS) break;
    if (at > Date.now()) {
      next = Math.min(at, next);
      continue;
    }
    pending.delete(job);
    if (!current(job)) continue;
    if (!job.stopping) {
      // A deferred finish rejoins the transfer queue only at its deadline.
      resumeFinish(job);
      continue;
    }
    resolving.add(job);
    void resolveUpload(job)
      .catch(async (cause) => {
        if (!current(job)) return;
        const refused = cause instanceof BucketsActionFailed;
        const status = responseStatus(cause);
        const denied =
          (refused && cause.type === 'not-authorized') ||
          BUCKETS_AUTH_FAILURE_STATUSES.includes(status);
        const permanent = refused
          ? cause.type !== 'unknown'
          : status >= 400 && status < 500 && ![408, 429].includes(status);
        const delay = RETRY_DELAYS[attempt];
        const retryAt = retryDeadline(cause);
        await write(
          job,
          {
            state: permanent ? 'cleanup-blocked' : 'cleanup-pending',
            error: denied
              ? 'Access revoked. Cleanup could not be confirmed.'
              : permanent
                ? 'The host could not confirm cleanup'
                : delay === undefined
                  ? 'Cleanup pending. Automatic retries paused.'
                  : null,
          },
          {
            retryAt,
            cancelRequestId: refused ? undefined : job.record.cancelRequestId,
          }
        );
        if (!current(job)) return;
        if (!permanent && delay !== undefined) {
          pending.set(job, {
            at: Math.max(Date.now() + delay, retryAt ?? 0),
            attempt: attempt + 1,
          });
        } else {
          report('cleanup', cause);
        }
      })
      .catch((cause) => report('record cleanup', cause))
      .finally(() => {
        resolving.delete(job);
        drain();
      });
  }
  if (next < Infinity)
    uploads.timer = setTimeout(drain, Math.max(0, next - Date.now()));
}

async function release(job: Job, { keepForRetry = false } = {}) {
  if (!current(job) || job.stopping) return;
  job.stopping = true;
  const { id } = job.record.row;
  dequeueUpload(id);
  pending.delete(job);
  // Even a queued native selection must stop being restartable before a
  // cache deletion can fail or the process can exit.
  // The user can cancel before a grant arrives. The runner that owns that
  // call records the returned session and hands it to the same worker.
  const task = job.task;
  // A held begin or finish may outlive Cancel. Its callback still owns the
  // original request id, but it must not block the next file.
  if (!task) releaseUploadSlot(id);
  const stop = task
    ?.cancel()
    .then(() => {
      if (current(job) && job.task === task) releaseUploadSlot(id);
    })
    .catch((error) => report('abort', error));
  let changed;
  try {
    changed = await write(
      job,
      { state: 'canceling', error: null },
      { keepForRetry, retryAt: undefined }
    );
    if (!keepForRetry) job.source = undefined;
  } catch (cause) {
    job.stopping = job.record.row.state === 'cleanup-pending';
    throw cause;
  }
  await stop;
  if (!changed || !current(job) || job.opening) return;
  const row = job.record.row;
  if (!row.openRequestId && !row.sessionId) await released(job);
  else schedule(job);
}

async function released(job: Job) {
  if (!current(job)) return;
  if (!job.record.keepForRetry) return retire(job, false);
  // Keep the entry id. A pruned session can precede a late manifest from
  // a lost finish, which must still win over an explicit retry.
  const state = job.source ? 'failed' : 'interrupted';
  if (
    await write(
      job,
      {
        state,
        sessionId: null,
        openRequestId: null,
        error: state === 'failed' ? 'Transfer interrupted' : INTERRUPTED,
      },
      {
        retryAt: undefined,
        grantExpiresAt: undefined,
        keepForRetry: undefined,
        cancelRequestId: undefined,
      }
    )
  ) {
    if (job.record.dismissed) return retire(job, false);
    job.stopping = false;
  }
}

async function resolveUpload(job: Job) {
  if (!current(job) || (await published(job)) || !current(job)) return;
  const { openRequestId, sessionId } = job.record.row;
  if (openRequestId) {
    // Looking up a lost begin is read-only. Replaying it after the host
    // forgets the id would reserve quota for a canceled file.
    const result = await getBucketsRequest(openRequestId);
    if (!current(job)) return;
    if (sessionId) {
      if (result && 'ok' in result) return retire(job, true);
      // Pending finish can race cancellation. Withdraw only the original
      // session. A late completion remains a real file.
    } else if (result && 'upload' in result) {
      if (!(await granted(job, result.upload))) return;
    } else if (result && 'error' in result) {
      if (result.error.type !== 'unknown') return released(job);
      // A terminal error never turns into a grant. No PUT was possible,
      // but the forwarding ship cannot prove the host released quota.
      const interrupted = job.record.keepForRetry && !job.record.dismissed;
      if (
        await write(
          job,
          {
            state: interrupted ? 'interrupted' : 'cleanup-blocked',
            error: interrupted
              ? 'No upload link received. Select the file again.'
              : 'No upload link received. Cleanup unconfirmed.',
          },
          { keepForRetry: false }
        )
      ) {
        job.source = undefined;
        job.stopping = !interrupted;
      }
      return;
    } else {
      throw new Error('The host has not confirmed the grant');
    }
  }
  const session = job.record.row.sessionId;
  if (!session) return released(job);
  const requestId = job.record.cancelRequestId ?? mintRequestId();
  if (
    !job.record.cancelRequestId &&
    !(await write(job, { error: null }, { cancelRequestId: requestId }))
  )
    return;
  if (!current(job) || (await published(job)) || !current(job)) return;
  try {
    await sendBucketsAction(
      {
        type: 'cancel-upload',
        flag: job.flag,
        sessionId: session,
        reason: 'Upload stopped',
      },
      requestId
    );
  } catch (cause) {
    if (!current(job) || (await published(job))) return;
    // For a remote Bucket the local replica can be missing after a leave.
    // Its not-found says nothing about the reservation still on the host.
    if (
      job.flag.host !== job.record.owner ||
      !(cause instanceof BucketsActionFailed && cause.type === 'not-found')
    )
      throw cause;
  }
  if (current(job)) await released(job);
}

function dismissNotice(job: Job, row: Row) {
  return serialize(job, async () => {
    if (!current(job) || job.record.row.state !== row.state) return;
    const record: Checkpoint = {
      ...job.record,
      dismissed: true,
      keepForRetry: false,
    };
    if (row.state !== 'cleanup-pending' && record.cachePath) {
      // The user removed the selection and no transfer can still read the
      // temporary copy. Its contents are never needed to check a session.
      await removePickerFile(record.cachePath);
      record.cachePath = undefined;
    }
    await db.saveBucketUploads([record]);
    if (!current(job)) return;
    job.record = record;
    job.source = undefined;
    await db.deleteBucketUploads([row.id]);
  });
}

export async function cancelUpload(row: Row) {
  const job = jobs.get(row.id);
  if (!job || !current(job)) return;
  if (
    row.state === 'cleanup-pending' ||
    row.state === 'cleanup-blocked' ||
    (row.state === 'interrupted' && row.openRequestId)
  )
    return dismissNotice(job, row);
  if (job.stopping) return;
  if (
    (row.state === 'failed' || row.state === 'interrupted') &&
    job.record.row.state !== row.state
  )
    return;
  if (job.record.row.progress === 100 && job.record.row.state === 'confirming')
    return;
  await release(job);
}

export async function removeFailedUploads(ids: string[]) {
  // Capture the visible failures once. Claim them synchronously so a second
  // tap or Retry All cannot also start work on the same selections.
  const selected = new Map<string, Job>();
  for (const id of ids) {
    const job = jobs.get(id);
    if (!job || !uploading(job) || job.record.row.state !== 'failed') continue;
    job.stopping = true;
    pending.delete(job);
    selected.set(id, job);
  }
  if (!selected.size) return 0;
  const cleanup: Job[] = [];
  const removed: Job[] = [];
  try {
    const targets = await db.dismissFailedBucketUploads([...selected.keys()]);
    for (const row of targets) {
      const job = selected.get(row.id);
      if (!job || !current(job)) continue;
      selected.delete(row.id);
      dequeueUpload(row.id);
      job.record = {
        ...job.record,
        row,
        keepForRetry: false,
        retryAt: undefined,
      };
      job.source = undefined;
      if (row.state === 'canceling') cleanup.push(job);
      else removed.push(job);
    }
    try {
      await db.saveBucketUploads(cleanup.map((job) => job.record));
      cleanup.forEach(schedule);
    } catch (cause) {
      // A partial batch write can leave an old finish in the journal. Save
      // each cancellation independently. Even if storage stays full, write
      // leaves a retryable cleanup row in SQLite.
      const results = await Promise.allSettled(
        cleanup.map((job) =>
          write(job, { state: 'cleanup-pending', error: SAVE_ERROR })
        )
      );
      throw (
        results.find((result) => result.status === 'rejected')?.reason ?? cause
      );
    } finally {
      for (const job of removed) {
        if (current(job) && job.record.cachePath)
          await removePickerFile(job.record.cachePath);
      }
      await db.forgetBucketUploads(removed.map((job) => job.record.row.id));
      removed.forEach(forget);
    }
    return removed.length;
  } finally {
    for (const job of selected.values()) job.stopping = false;
  }
}

export async function retryUpload(row: Row) {
  const job = jobs.get(row.id);
  if (!job || !current(job) || row.state !== job.record.row.state) return;
  if (row.state === 'cleanup-pending' || row.state === 'cleanup-blocked') {
    pending.delete(job);
    schedule(job);
    return;
  }
  if (
    row.state !== 'failed' ||
    job.stopping ||
    (await published(job)) ||
    !uploading(job) ||
    job.record.row.state !== 'failed'
  )
    return;
  if (row.sessionId && row.openRequestId) {
    if (
      (await write(job, { state: 'confirming', error: null }, {}, 'failed')) &&
      uploading(job)
    )
      resumeFinish(job);
    return;
  }
  if (row.sessionId || row.openRequestId)
    return release(job, { keepForRetry: true });
  if (uploadCandidateProblem(row)) return;
  if (!job.source) {
    await write(
      job,
      { state: 'interrupted', error: INTERRUPTED },
      {},
      'failed'
    );
    return;
  }
  if (
    (await write(
      job,
      {
        state: 'queued',
        error: null,
        progress: 0,
        serverEntryId: null,
      },
      {},
      'failed'
    )) &&
    uploading(job)
  )
    start(job);
}

function resumeFinish(job: Job) {
  if (job.record.retryAt && job.record.retryAt > Date.now()) {
    schedule(job);
    return;
  }
  enqueueUpload(job.record.row.id, () =>
    confirm(job).catch((cause) => report('confirm', cause))
  );
}

export async function reselectUpload(
  row: Row,
  candidate: BucketUploadCandidate
) {
  const job = jobs.get(row.id);
  if (
    !job ||
    !uploading(job) ||
    job.record.row.state !== 'interrupted' ||
    (await published(job)) ||
    !uploading(job)
  ) {
    await removePickerFile(pickerCachePath(candidate.uri));
    return;
  }
  if (candidate.name !== row.name || candidate.size !== row.size) {
    await removePickerFile(pickerCachePath(candidate.uri));
    throw new Error('Select the same file with its original name and size');
  }
  // A reselection is a fresh full PUT, never a continuation of a reservation.
  job.stopping = true;
  try {
    await addUploads(job.flag, [candidate], row.parentId);
    if (row.openRequestId) await dismissNotice(job, row);
    else await retire(job, false);
  } finally {
    job.stopping = false;
  }
}

export function onUploadRecoveryChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const hasRecoveredUploads = () => uploads.restored;

function setRestored(value: boolean) {
  if (value === uploads.restored) return;
  uploads.restored = value;
  for (const listener of listeners) listener();
}

export function resetBucketUploads() {
  uploads.generation = undefined;
  uploads.recovery = undefined;
  resetUploadQueue();
  pending.clear();
  resolving.clear();
  if (uploads.timer) clearTimeout(uploads.timer);
  uploads.timer = undefined;
  for (const job of jobs.values()) {
    void job.task?.cancel().catch((cause) => report('abort on logout', cause));
    forget(job);
  }
  setRestored(false);
}

export async function logoutBucketUploads(owner?: string) {
  const account = owner ?? jobs.values().next().value?.record.owner;
  const writes = [...jobs.values()].map((job) => job.writing);
  resetBucketUploads();
  if (!account) return;
  // A grant being checkpointed can still supply the session to cancel.
  // Writes report their own errors. Never wait on the network on logout.
  await Promise.allSettled(writes);
  try {
    await withPendingUploads(account, [], async (owned) => {
      const local: Checkpoint[] = [];
      const cleanup: Checkpoint[] = [];
      for (const { record } of owned) {
        const { row } = record;
        if (!row.openRequestId && !row.sessionId) {
          local.push(record);
          continue;
        }
        // Retain only what a later login needs to reconcile the reservation.
        cleanup.push({
          ...record,
          keepForRetry: false,
          // A new login can restore write access. Offer a manual check of
          // blocked sessions again without retrying the refusal on a timer.
          dismissed:
            row.sessionId && row.state === 'cleanup-blocked'
              ? false
              : record.dismissed,
          row: {
            ...row,
            name: 'Previous upload',
            mime: null,
            parentId: null,
            size: 0,
            state:
              row.state === 'cleanup-blocked' || row.state === 'interrupted'
                ? 'cleanup-blocked'
                : 'canceling',
          },
        });
      }
      await db.forgetBucketUploads(local.map(({ row }) => row.id));
      await db.saveBucketUploads(cleanup);
      for (const { cachePath } of local) {
        if (cachePath)
          await removePickerFile(cachePath).catch((cause) =>
            report('remove cached copy', cause)
          );
      }
    });
  } catch (cause) {
    report('stop uploads on logout', cause);
  }
}

function enterSession() {
  const session = getClientGeneration();
  if (uploads.generation !== undefined && uploads.generation !== session)
    resetBucketUploads();
  uploads.generation = session;
  return session;
}

export async function recoverBucketUploads() {
  const session = enterSession();
  if (uploads.recovery) return uploads.recovery;
  if (uploads.restored) {
    // Reconnect wakes exhausted work without scanning either store again.
    for (const job of jobs.values()) {
      if (job.record.row.state === 'cleanup-pending') schedule(job);
    }
    return;
  }
  const run = restore(session);
  uploads.recovery = run;
  try {
    await run;
    if (uploads.recovery === run) setRestored(true);
  } finally {
    if (uploads.recovery === run) uploads.recovery = undefined;
  }
}

function isCleaning(row: Row) {
  return (
    row.state === 'canceling' ||
    row.state === 'cleanup-pending' ||
    row.state === 'cleanup-blocked'
  );
}

function retryableCopy({ cachePath, row, keepForRetry }: Checkpoint) {
  if (isCleaning(row)) return keepForRetry ? cachePath : undefined;
  if (
    row.state === 'completed' ||
    row.state === 'interrupted' ||
    (row.sessionId && row.openRequestId)
  )
    return;
  return cachePath;
}

async function restore(session: number) {
  const owner = getCurrentUserId();
  const rows = await db.getAllBucketUploads(undefined);
  const active = () =>
    session === getClientGeneration() && uploads.generation === session;
  if (!active()) return;
  const stored = new Map(rows.map((row) => [row.id, row]));
  const restoreJobs: { job: Job; cachePath?: string }[] = [];
  try {
    await withPendingUploads(owner, rows, async (owned) => {
      if (!active()) return;
      const ids = owned.some(
        ({ record }) => record.bucketId !== undefined && retryableCopy(record)
      )
        ? await hostedBucketIds(owner)
        : undefined;
      if (!active()) return;
      const changed: Checkpoint[] = [];
      for (const { record, batch } of owned) {
        const row = record.row;
        if (jobs.has(row.id)) continue;
        const flag = parseBucketsChannelId(row.channelId);
        if (!flag) continue;
        const cached = stored.get(row.id);
        if (cached?.state === 'completed') row.state = 'completed';
        // Bulk Remove commits to SQLite first. Honor that cancellation even
        // if the journal is still full. Cleanup checkpoints before sending.
        if (
          cached &&
          isCleaning(cached) &&
          !isCleaning(row) &&
          row.state !== 'completed' &&
          cached.sessionId === row.sessionId &&
          cached.openRequestId === row.openRequestId
        ) {
          row.state = cached.state;
          row.error = cached.error;
          record.keepForRetry = false;
          record.retryAt = undefined;
        }
        if (cached?.sessionId === row.sessionId && cached.state === row.state) {
          row.progress = Math.max(cached.progress, row.progress);
        }
        // Keep the path on the checkpoint for deletion. Only a verified copy
        // can become a source, including after an old session is released.
        const copy = retryableCopy(record);
        const verified =
          record.bucketId !== undefined &&
          ids?.get(row.channelId) === record.bucketId;
        const cachePath = verified ? copy : undefined;
        const lostFolder = copy && !verified && row.parentId !== null;
        if (lostFolder) {
          // Show the controls at the root without making it a retry target
          // if a subsequent restart can reach the original host again.
          row.parentId = null;
          record.bucketId = undefined;
        }
        // Interrupt the waiting list in one batch. Outstanding requests
        // still need reconciliation even when we cannot reuse the file.
        const interrupted =
          !cachePath &&
          !row.openRequestId &&
          !row.sessionId &&
          (row.state === 'queued' ||
            (record.cachePath && row.state === 'failed'));
        if (interrupted) {
          row.state = 'interrupted';
          row.error = record.cachePath
            ? 'Destination unverified. Select the file again to upload here.'
            : INTERRUPTED;
        }
        if (lostFolder || interrupted) changed.push(record);
        restoreJobs.push({ job: remember(record, flag, batch), cachePath });
      }
      // A retired job or another tab's live job can be in this SQLite snapshot.
      const stale = rows.filter((row) => {
        const job = jobs.get(row.id);
        return !job || job.record.dismissed;
      });
      if (stale.length) await db.deleteBucketUploads(stale.map(({ id }) => id));
      if (!active() || !restoreJobs.length) return;
      if (changed.length) await db.saveBucketUploads(changed);
      if (!active()) return;
      await db.upsertBucketUploads(
        restoreJobs.flatMap(({ job: { record } }) =>
          record.dismissed ? [] : [record.row]
        )
      );
    });
  } catch (cause) {
    restoreJobs.forEach(({ job }) => forget(job));
    throw cause;
  }

  for (const { job, cachePath } of restoreJobs) {
    if (!active()) return;
    if (!uploading(job)) continue;
    try {
      await resume(job, cachePath);
    } catch (cause) {
      report('recover upload', cause);
    }
  }
  logger.trackEvent('Bucket uploads recovered', { count: restoreJobs.length });
}

async function resume(job: Job, cachePath?: string) {
  const { row } = job.record;
  if (
    row.state === 'completed' ||
    (row.sessionId && row.openRequestId && row.progress === 100)
  ) {
    await retire(job, true);
    return;
  }
  if ((await published(job)) || !uploading(job)) return;
  if (row.state === 'interrupted') return;
  const cleaning = isCleaning(row);
  if (!cleaning && row.sessionId && row.openRequestId) {
    // Repeat only the same finish, never the PUT or the grant.
    resumeFinish(job);
    return;
  }
  if (cachePath) {
    const uri = await restorePickerFile(cachePath, row.size).catch((cause) => {
      report('check cached copy', cause);
      return undefined;
    });
    if (!uploading(job)) return;
    if (uri)
      job.source = {
        uri,
        name: row.name,
        size: row.size,
        mimeType: row.mime ?? undefined,
      };
  }
  if (cleaning) {
    job.stopping = true;
    if (row.state !== 'cleanup-blocked') schedule(job);
  } else if (row.sessionId || row.openRequestId) {
    await release(job, { keepForRetry: true });
  } else if (job.source && row.state === 'queued') {
    start(job);
  } else if (!job.source && !uploadCandidateProblem(row)) {
    await write(job, { state: 'interrupted', error: INTERRUPTED });
  }
}
