import {
  BUCKETS_AUTH_FAILURE_STATUSES,
  BucketsActionFailed,
  BucketsEntry,
  BucketsFileEntry,
  BucketsFlag,
  formatBucketsChannelId,
  getBucketReadToken,
  getCurrentUserId,
  requestBucketReadToken,
  requestBucketsGrant,
  sendBucketsAction,
  BucketsBrokerError,
  deleteBucketObject,
  grantBucketRead,
  isBucketObjectAlreadyDeleted,
} from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import { useBucket, useBucketUploads } from '@tloncorp/shared/store';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

import type { BucketItem, BucketUploadCandidate } from '../../ui';
import { calculateBucketUploadProgress } from '../../utils/bucketUploadProgress';
import { deletePrivateBucketFiles } from './bucketDeletion';
import * as uploadJobs from './bucketUploadJobs';

type StoredBucketEntry = NonNullable<
  Awaited<ReturnType<typeof db.getBucket>>
>['entries'][number];

/**
 * A stored row as the entry shape everything downstream already speaks.
 *
 * The file columns are null on a folder, which is what distinguishes the two
 * once they share a table.
 */
function toBucketsEntry(row: StoredBucketEntry): BucketsEntry {
  const base = {
    id: row.entryId,
    parentId: row.parentId,
    name: row.name,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt,
  };
  if (row.kind === 'folder') {
    return { ...base, kind: 'folder' };
  }
  return {
    ...base,
    kind: 'file',
    file: {
      mime: row.mime ?? 'application/octet-stream',
      size: row.size ?? 0,
      checksum: row.checksum ?? null,
      objectKey: row.objectKey ?? '',
      status: row.status ?? 'pending',
    },
  };
}

export function useLiveBucket(requestedFlag: BucketsFlag) {
  const flag = useMemo(
    () => ({ host: requestedFlag.host, name: requestedFlag.name }),
    [requestedFlag.host, requestedFlag.name]
  );
  const channelId = useMemo(() => formatBucketsChannelId(flag), [flag]);
  // Read, not held. The app-wide %buckets subscription reduces every response
  // into the database, so a pane reads what has been reduced -- rather than
  // opening its own subscription and reducing into private state, which meant
  // two subscriptions to one firehose and no shared view between two panes on
  // the same Bucket.
  const { data: bucket, isLoading: loading } = useBucket({ channelId });
  const entries = useMemo<BucketsEntry[]>(
    () => (bucket?.entries ?? []).map(toBucketsEntry),
    [bucket?.entries]
  );
  const entriesRef = useRef<BucketsEntry[]>([]);
  entriesRef.current = entries;
  const { data: uploadRows } = useBucketUploads({ channelId });
  // An old snapshot can precede authentication or belong to a second tab.
  // Only offer controls once this process can act on the job.
  const recovered = useSyncExternalStore(
    uploadJobs.onUploadRecoveryChange,
    uploadJobs.hasRecoveredUploads
  );
  const manifestKnown = bucket != null;
  const { folders, published } = useMemo(() => {
    const folders = new Set<number>();
    const published = new Set<number>();
    for (const entry of entries) {
      if (entry.kind === 'folder') folders.add(entry.id);
      else if (entry.file.status === 'ready') published.add(entry.id);
    }
    return { folders, published };
  }, [entries]);
  const uploads = useMemo(() => {
    const visible: db.BucketUpload[] = [];
    for (const row of uploadRows ?? []) {
      if (row.state !== 'completed' && !uploadJobs.hasUploadJob(row.id))
        continue;
      // The pane and reselection must agree if a folder disappeared while
      // the tab was closed. Leave the saved destination intact.
      const missingFolder =
        manifestKnown &&
        row.parentId !== null &&
        (row.state === 'interrupted' ||
          row.state === 'cleanup-pending' ||
          row.state === 'cleanup-blocked') &&
        !folders.has(row.parentId);
      visible.push(missingFolder ? { ...row, parentId: null } : row);
    }
    return visible;
  }, [uploadRows, recovered, manifestKnown, folders]);

  // Sync may deliver the manifest before the grant or before finish returns.
  // Always show the real file immediately, even while its row is settling.
  useEffect(() => {
    const active = uploads.some(
      (upload) =>
        upload.state === 'queued' ||
        upload.state === 'uploading' ||
        upload.state === 'confirming'
    );
    const completed: string[] = [];
    for (const upload of uploads) {
      if (upload.state === 'completed') {
        if (!active) completed.push(upload.id);
      } else if (
        upload.serverEntryId !== null &&
        published.has(upload.serverEntryId)
      ) {
        void uploadJobs.observePublishedUpload(upload);
      }
    }
    if (completed.length) uploadJobs.clearCompletedUploads(completed);
  }, [uploads, published]);

  const localItems = useMemo<BucketItem[]>(
    () =>
      uploads.flatMap((upload) => {
        if (
          upload.state === 'completed' ||
          (upload.serverEntryId !== null && published.has(upload.serverEntryId))
        )
          return [];
        return [
          {
            author: getCurrentUserId(),
            id: upload.id,
            kind: 'file' as const,
            mimeType: upload.mime ?? undefined,
            modifiedLabel: upload.state,
            name: upload.name,
            sizeLabel: formatFileSize(upload.size),
            uploadSize: upload.size,
            uploadError: upload.error ?? undefined,
            uploadProgress: upload.progress,
            uploadState:
              upload.state === 'failed' && upload.openRequestId
                ? 'unconfirmed'
                : upload.state,
          },
        ];
      }),
    [uploads, published]
  );

  const uploadAggregateProgress = useMemo(() => {
    const transfers = uploads.filter(
      (upload) =>
        upload.state === 'queued' ||
        upload.state === 'uploading' ||
        upload.state === 'confirming' ||
        upload.state === 'completed'
    );
    return transfers.length
      ? calculateBucketUploadProgress(transfers)
      : undefined;
  }, [uploads]);

  const byId = useMemo(
    () => new Map(uploads.map((row) => [row.id, row])),
    [uploads]
  );
  const cancelUpload = async (id: string) => {
    const row = byId.get(id);
    if (row) await uploadJobs.cancelUpload(row);
  };
  return {
    addUploads: (
      candidates: BucketUploadCandidate[],
      parentId: number | null
    ) => uploadJobs.addUploads(flag, candidates, parentId),
    reselectUpload: async (id: string, candidate: BucketUploadCandidate) => {
      const row = byId.get(id);
      if (row) await uploadJobs.reselectUpload(row, candidate);
    },
    cancelUpload,
    createFolder: (parentId: number | null, name: string) =>
      sendBucketsAction({ type: 'create-folder', flag, name, parentId }),
    // Both verbs existed in the protocol and in the row's action menu, but
    // nothing outside the fixture supplied the callbacks, so neither was
    // reachable from a real Bucket.
    renameEntry: (id: number, name: string) =>
      sendBucketsAction({ type: 'rename-entry', flag, id, name }),
    moveEntry: (id: number, parentId: number | null) =>
      sendBucketsAction({ type: 'move-entry', flag, id, parentId }),
    deleteEntry: async (id: number, recursive: boolean) => {
      const current = entriesRef.current;
      const root = current.find((entry) => entry.id === id);
      const ids = new Set<number>([id]);
      if (root?.kind === 'folder' && recursive) {
        let changed = true;
        while (changed) {
          changed = false;
          current.forEach((entry) => {
            if (entry.parentId !== null && ids.has(entry.parentId)) {
              if (!ids.has(entry.id)) changed = true;
              ids.add(entry.id);
            }
          });
        }
      }
      // Local rows are not in the snapshot, so the traversal above cannot see
      // them. The host drops their sessions with the folder, so left alone
      // each keeps transferring, fails, and settles as a row under a folder
      // that no longer exists -- unreachable from the pane, and stuck in the
      // batch's aggregate progress for as long as the Bucket is open.
      const doomedUploads = uploads.filter(
        (upload) =>
          (upload.parentId !== null && ids.has(upload.parentId)) ||
          (upload.serverEntryId !== null && ids.has(upload.serverEntryId))
      );
      await Promise.all(doomedUploads.map((upload) => cancelUpload(upload.id)));

      const privateFiles = current.filter(
        (entry): entry is BucketsFileEntry =>
          ids.has(entry.id) &&
          entry.kind === 'file' &&
          entry.file.status === 'ready'
      );
      await deletePrivateBucketFiles(privateFiles ?? [], flag, {
        deleteManifestEntry: (deletedId) =>
          sendBucketsAction({
            type: 'delete-entry',
            flag,
            id: deletedId,
            recursive: false,
          }),
        deleteObject: deleteBucketObject,
        isAlreadyDeleted: isBucketObjectAlreadyDeleted,
        isMissingEntry: (cause) =>
          cause instanceof BucketsActionFailed && cause.type === 'not-found',
        issueDelete: async (entryId) => {
          const issued = await requestBucketsGrant({
            type: 'issue-delete',
            flag,
            id: entryId,
          });
          return issued.token;
        },
      });
      if (
        root?.kind === 'file' &&
        privateFiles?.some((entry) => entry.id === id)
      ) {
        return;
      }
      return sendBucketsAction({ type: 'delete-entry', flag, id, recursive });
    },
    loading,
    localItems,
    readGrant: async (id: number) => {
      const entry = entriesRef.current.find((candidate) => candidate.id === id);
      if (!entry || entry.kind !== 'file' || entry.file.status !== 'ready') {
        throw new Error('This file is not ready to open');
      }
      // One token covers the whole bucket, and our own ship keeps it fresh —
      // so this is a local read, and only a cold start has to ask for one.
      // requestBucketReadToken shares one in-flight mint per bucket across
      // callers, so opening several files at once asks for it once.
      const held =
        (await getBucketReadToken(flag)) ??
        (await requestBucketReadToken(flag));
      // The entry name is the only place the file's name exists by this point:
      // the token is bucket-wide and the broker never stored one.
      //
      // Retried once on a refused token, because the one we just read can stop
      // being the one the broker holds between reading it and using it: the
      // host rotates on its own timer, and the local scry will hand back a
      // token whose replacement has already been pushed. That is a stale read,
      // not a permission problem, and the reader should not see it as one.
      const openWith = (token: string) =>
        grantBucketRead(token, flag.host, entry.file.objectKey, entry.name);
      try {
        return await openWith(held.token);
      } catch (cause) {
        if (
          !(cause instanceof BucketsBrokerError) ||
          !BUCKETS_AUTH_FAILURE_STATUSES.includes(cause.status)
        ) {
          throw cause;
        }
        const minted = await requestBucketReadToken(flag);
        return await openWith(minted.token);
      }
    },
    removeFailedUploads: uploadJobs.removeFailedUploads,
    retryUpload: async (id: string) => {
      const row = byId.get(id);
      if (row) await uploadJobs.retryUpload(row);
    },
    // The manifest as read, plus the revision it is at. No `snapshot`: there
    // is no private copy of one any more.
    entries,
    // False until the subscription has reduced this Bucket's first snapshot:
    // the local read finishes either way, so only this says an entry missing
    // from the manifest is gone rather than not yet heard of.
    manifestKnown,
    revision: bucket?.revision ?? 0,
    uploadAggregateProgress,
    uploads,
  };
}

export function formatFileSize(size: number) {
  if (size < 0) return 'Unknown size';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  if (size < 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function formatBucketTimestamp(timestamp: number) {
  const milliseconds =
    timestamp < 1_000_000_000_000 ? timestamp * 1000 : timestamp;
  const elapsed = Math.max(0, Date.now() - milliseconds);
  if (elapsed < 60_000) return 'Just now';
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)} min ago`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)} hr ago`;
  if (elapsed < 172_800_000) return 'Yesterday';
  return new Date(milliseconds).toLocaleDateString();
}
