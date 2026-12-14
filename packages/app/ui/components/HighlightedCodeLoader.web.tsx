import { createDevLogger } from '@tloncorp/shared/debug';
import { type ComponentProps, Suspense, lazy } from 'react';

type Props = ComponentProps<typeof import('./HighlightedCode').HighlightedCode>;

// Code remains readable and copyable even if the language bundle is unavailable.
const Syntax = lazy(async () => {
  try {
    const { HighlightedCode } = await import('./HighlightedCode');
    return { default: HighlightedCode };
  } catch (error) {
    createDevLogger('HighlightedCode', false).trackError(
      'Failed to load syntax highlighting',
      error
    );
    return { default: ({ code }: Props) => code };
  }
});

export function HighlightedCode(props: Props) {
  if (!props.lang || props.lang === 'plaintext') return props.code;
  return (
    <Suspense fallback={props.code}>
      <Syntax {...props} />
    </Suspense>
  );
}
