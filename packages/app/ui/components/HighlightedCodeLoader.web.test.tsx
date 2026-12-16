import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';

import { HighlightedCode } from './HighlightedCodeLoader.web';

const { trackError } = vi.hoisted(() => ({ trackError: vi.fn() }));
vi.mock('@tloncorp/shared/debug', () => ({
  createDevLogger: () => ({ trackError }),
}));
vi.mock('./HighlightedCode', () => {
  throw new Error('Offline');
});

setupReactTestEnvironment();

it('loads syntax only for tagged blocks and keeps the source on failure', async () => {
  const code = 'const answer = 42;';
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<HighlightedCode code={code} lang="plaintext" />);
  });
  expect(tree.toJSON()).toBe(code);
  expect(trackError).not.toHaveBeenCalled();

  await act(async () => {
    tree.update(<HighlightedCode code={code} lang="js" />);
    await vi.dynamicImportSettled();
  });
  expect(trackError).toHaveBeenCalledOnce();
  expect(tree.toJSON()).toBe(code);
  act(() => tree.unmount());
});
