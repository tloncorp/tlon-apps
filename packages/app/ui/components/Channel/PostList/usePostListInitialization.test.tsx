import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { usePostListInitialization } from './postListInitialization';

type Input = Parameters<typeof usePostListInitialization>[0];

let result: ReturnType<typeof usePostListInitialization>;
function List(props: Input) {
  result = usePostListInitialization(props);
  return null;
}

let renderer: ReactTestRenderer | undefined;
beforeAll(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});
afterAll(() => {
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  vi.useRealTimers();
});

const missing: Input = {
  scopeKey: 'chat:selected:a',
  anchorKey: 'selected:a',
  anchorIndex: -1,
};

function show(props: Input) {
  act(() => {
    if (renderer) renderer.update(<List {...props} />);
    else renderer = create(<List {...props} />);
  });
}
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('usePostListInitialization', () => {
  it('gives up on an anchor that never arrives', () => {
    show(missing);
    wait(1_999);
    expect(result.isAnchorReady).toBe(false);
    wait(1);
    expect(result.isAnchorReady).toBe(true);
    expect(result.didTimeoutWaitingForAnchor).toBe(true);
  });

  it('waits for loading to settle first', () => {
    show({ ...missing, isLoading: true });
    wait(10_000);
    expect(result.isAnchorReady).toBe(false);
    show(missing);
    wait(2_000);
    expect(result.didTimeoutWaitingForAnchor).toBe(true);
  });

  it('keeps an anchor that arrives in time', () => {
    show(missing);
    wait(1_000);
    show({ ...missing, anchorIndex: 3 });
    wait(10_000);
    expect(result.isAnchorReady).toBe(true);
    expect(result.didTimeoutWaitingForAnchor).toBe(false);
  });

  it('waits afresh for the next anchor', () => {
    show(missing);
    wait(2_000);
    show({
      scopeKey: 'chat:selected:b',
      anchorKey: 'selected:b',
      anchorIndex: -1,
    });
    expect(result.didTimeoutWaitingForAnchor).toBe(false);
    expect(result.isAnchorReady).toBe(false);
  });
});
