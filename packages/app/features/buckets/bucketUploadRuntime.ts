import type { BucketsFlag } from '@tloncorp/api';
import type { BucketUploadCheckpoint } from '@tloncorp/shared/db';

import type { BucketUploadCandidate } from '../../ui';
import type { UploadBatch } from './bucketUploadOwnership';
import type { BucketUploadTask } from './bucketUploadTask.types';

export type Job = {
  record: BucketUploadCheckpoint;
  batch: UploadBatch;
  flag: BucketsFlag;
  generation: number;
  source?: BucketUploadCandidate;
  task?: BucketUploadTask;
  opening?: boolean;
  stopping?: boolean;
  retiring?: boolean;
  writing?: Promise<unknown>;
};

export type Run = () => Promise<unknown>;

function createUploadRuntime() {
  return {
    jobs: new Map<string, Job>(),
    pending: new Map<Job, { at: number; attempt: number }>(),
    resolving: new Set<Job>(),
    listeners: new Set<() => void>(),
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    recovery: undefined as Promise<void> | undefined,
    generation: undefined as number | undefined,
    restored: false,
    queue: {
      runs: new Map<string, Run>(),
      waiting: [] as string[],
      active: new Map<string, Run>(),
      refusals: new Map<string, number>(),
      backoffLevel: 0,
      pausedUntil: 0,
      wakeTimer: null as ReturnType<typeof setTimeout> | null,
    },
  };
}

// A Fast Refresh replaces a module without killing its native transfers.
// Keep the queue and ownership together until logout or a real restart.
const runtime = globalThis as typeof globalThis & {
  __tlonBucketUploads?: ReturnType<typeof createUploadRuntime>;
};
export const uploads =
  process.env.NODE_ENV === 'production'
    ? createUploadRuntime()
    : (runtime.__tlonBucketUploads ??= createUploadRuntime());
