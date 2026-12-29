import { getClientGeneration, onClientSessionChange } from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import {
  useConnectionStatus,
  useDeskSupportsBuckets,
} from '@tloncorp/shared/store';
import { useEffect, useSyncExternalStore } from 'react';

import { recoverBucketUploads } from '../features/buckets/bucketUploadJobs';

const logger = createDevLogger('BucketUploadRecovery', false);

export function useBucketUploadRecovery() {
  const status = useConnectionStatus();
  const supported = useDeskSupportsBuckets();
  const generation = useSyncExternalStore(
    onClientSessionChange,
    getClientGeneration
  );
  useEffect(() => {
    if (status !== 'Connected' || !supported) return;
    void recoverBucketUploads().catch((cause) => {
      logger.trackError('Failed to restore Bucket uploads', {
        kind: cause instanceof Error ? cause.name : 'unknown',
      });
    });
  }, [generation, status, supported]);
}
