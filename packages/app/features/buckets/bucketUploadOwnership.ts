import * as db from '@tloncorp/shared/db';

// The web journal is shared across tabs, while each tab has its own live PUTs
// and SQLite snapshot. Only the tab holding the selection's lock may recover it.
// Closing the tab releases the lock even when no unload handler runs.
export type UploadBatch = {
  remaining: number;
  release?: () => void;
};

export function claimUploadBatch(id: string): Promise<UploadBatch | null> {
  if (typeof document === 'undefined' || !navigator.locks) {
    return Promise.resolve({ remaining: 0 });
  }

  return new Promise((resolve, reject) => {
    void navigator.locks
      .request('bucket-upload:' + id, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(null);
          return;
        }
        return new Promise<void>((release) => {
          resolve({ remaining: 0, release });
        });
      })
      .catch(reject);
  });
}

// Recovery and sign-out must both skip transfers a different tab still owns.
export async function withPendingUploads(
  owner: string,
  rows: db.BucketUpload[],
  visit: (
    owned: { record: db.BucketUploadCheckpoint; batch: UploadBatch }[]
  ) => Promise<void>
) {
  let records = await db.getPendingBucketUploads(owner);
  const legacy = rows.filter(
    (row) => row.state !== 'completed' && row.id.startsWith('local-upload-')
  );
  const batches = new Map<string, UploadBatch>();
  try {
    const ids = new Set(records.map((record) => record.batchId));
    for (const row of legacy) ids.add('legacy-' + row.startedAt);
    for (const id of ids) {
      const batch = await claimUploadBatch(id);
      if (batch) batches.set(id, batch);
    }
    if ([...batches.values()].some((batch) => batch.release)) {
      // A different tab could have finished while we were acquiring its lock.
      records = await db.getPendingBucketUploads(owner);
    }
    const byId = new Map(records.map((record) => [record.row.id, record]));
    for (const row of legacy) {
      // Older versions kept only the account's SQLite row.
      if (!byId.has(row.id)) {
        byId.set(row.id, { owner, batchId: 'legacy-' + row.startedAt, row });
      }
    }
    await visit(
      [...byId.values()].flatMap((record) => {
        const batch = batches.get(record.batchId);
        return batch ? [{ record, batch }] : [];
      })
    );
  } finally {
    for (const batch of batches.values()) {
      if (!batch.remaining) batch.release?.();
    }
  }
}
