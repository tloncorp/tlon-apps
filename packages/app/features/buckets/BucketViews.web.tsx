import { LoadingSpinner } from '@tloncorp/ui';
import { type ComponentProps, Suspense, lazy } from 'react';

// Keep the file preview parser out of startup and ordinary chat channels.
const Channel = lazy(() =>
  import('./BucketsLiveChannel').then(({ BucketsLiveChannel }) => ({
    default: BucketsLiveChannel,
  }))
);
const File = lazy(() =>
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
