import { LoadingSpinner } from '@tloncorp/ui';
import { type ComponentProps, Suspense, lazy } from 'react';

// The notebook and gallery editor embeds a complete web app. Keep it out
// of the ordinary chat composer and the initial navigation bundle.
const Editor = lazy(() =>
  import('./BigInput').then(({ BigInput }) => ({ default: BigInput }))
);

export function BigInput(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Editor {...props} />
    </Suspense>
  );
}
