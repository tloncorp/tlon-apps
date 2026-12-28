import AsyncStorage from '@react-native-async-storage/async-storage';

import type { BucketUpload } from './queries';
import { registerStorageItemForReset } from './storageItem';

// SQLite is a disposable cache. On web its snapshot can lag a write by
// several seconds. Save the recovery point before each call that can reserve
// quota or publish a file. Progress ticks only update the UI's SQLite row.
export type BucketUploadCheckpoint = {
  owner: string;
  batchId: string;
  row: BucketUpload;
  // A host can reuse a deleted Bucket's name for another workspace.
  bucketId?: number;
  cachePath?: string;
  grantExpiresAt?: string;
  cancelRequestId?: string;
  retryAt?: number;
  // Dismissal hides the row without forgetting an unresolved reservation.
  dismissed?: boolean;
  // A transfer failure releases the reservation but keeps a retryable row.
  keepForRetry?: boolean;
};

// A key per outstanding job keeps the cost of a grant independent of the
// length of the waiting list. No File, signed URL, or headers go here.
const prefix = 'bucketUpload:';

async function keys() {
  return (await AsyncStorage.getAllKeys()).filter((key) =>
    key.startsWith(prefix)
  );
}

export async function saveBucketUploads(records: BucketUploadCheckpoint[]) {
  if (!records.length) return;
  await AsyncStorage.multiSet(
    records.map((record) => [prefix + record.row.id, JSON.stringify(record)])
  );
}

export async function getPendingBucketUploads(
  owner: string,
  snapshot: BucketUpload[] = []
) {
  const pending = await keys();
  const records = pending.length ? await AsyncStorage.multiGet(pending) : [];
  const owned = records.flatMap(([, value]) => {
    if (!value) return [];
    const record: BucketUploadCheckpoint = JSON.parse(value);
    return record.owner === owner ? [record] : [];
  });
  // Older clients only kept the account's SQLite row. A stale snapshot
  // cannot override an id already claimed by any account's journal.
  const claimed = new Set(pending);
  for (const row of snapshot) {
    if (
      row.id.startsWith('local-upload-') &&
      row.state !== 'completed' &&
      !claimed.has(prefix + row.id)
    ) {
      owned.push({ owner, batchId: 'legacy-' + row.startedAt, row });
    }
  }
  return owned;
}

export async function forgetBucketUploads(ids: string[]) {
  if (ids.length) await AsyncStorage.multiRemove(ids.map((id) => prefix + id));
}

registerStorageItemForReset({
  // A later login to the same ship must still be able to release its quota.
  config: { persistAfterLogout: true },
  async resetValue() {
    const pending = await keys();
    if (pending.length) await AsyncStorage.multiRemove(pending);
  },
});
