import { LoadingSpinner } from '@tloncorp/ui';
import { type ComponentProps, Suspense } from 'react';

import { lazyWithReload } from '../../lib/lazyWithReload';

// Keep the file preview parser out of startup and ordinary chat channels.
const Channel = lazyWithReload(() =>
  import('./BucketsLiveChannel').then(({ BucketsLiveChannel }) => ({
    default: BucketsLiveChannel,
  }))
);
const File = lazyWithReload(() =>
  import('./BucketsLiveFile').then(({ BucketsLiveFile }) => ({
    default: BucketsLiveFile,
  }))
);

export function BucketsLiveChannel(props: ComponentProps<typeof Channel>) {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Channel {...props} />
    </Suspense>
  );
}

export function BucketsLiveFile(props: ComponentProps<typeof File>) {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <File {...props} />
    </Suspense>
  );
}
