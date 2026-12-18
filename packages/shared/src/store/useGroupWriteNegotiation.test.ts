import React from 'react';
import { act, create } from 'react-test-renderer';
import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  return { enabled: true, supported: false, clash: false };
});
vi.mock('@tloncorp/api', () => ({
  getExperimentalHttpPostRequests: () => mocks.enabled,
  getClientGeneration: () => 1,
  getCurrentUserId: () => '~nec',
}));
vi.mock('@tloncorp/api/client/requests', () => ({
  chat: {},
  channels: {},
  groups: {},
  subscribeRequest: () => () => Promise.resolve(1),
  scryRequest: vi.fn(),
  pokeRequest: vi.fn(),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data:
      queryKey[0] === 'requestResultSupport'
        ? mocks.supported
        : {
            '~bus/chat': 'match',
            '~bud/chat': mocks.clash ? 'clash' : undefined,
          },
    isLoading: false,
    isError: false,
  }),
}));
vi.mock('../db', () => ({ queryClient: {} }));
vi.mock('./session', () => ({ getClientGeneration: () => 1 }));

import { useNegotiateMulti } from './useNegotiation';

function canCompose() {
  let result = false;
  function Harness() {
    result = useNegotiateMulti(['~nec', '~bus', '~bud'], 'chat', 'chat', {
      allowHttpCompletion: true,
    }).matchedOrPending;
    return null;
  }
  let renderer: ReturnType<typeof create>;
  act(() => {
    renderer = create(React.createElement(Harness));
  });
  act(() => renderer.unmount());
  return result;
}

beforeEach(() => {
  mocks.enabled = true;
  mocks.clash = false;
  mocks.supported = false;
});

test('allows a mixed group only with confirmed HTTP completion support', () => {
  expect(canCompose()).toBe(false);
  mocks.supported = true;
  expect(canCompose()).toBe(true);
});

test('keeps the legacy group gate when the experiment is disabled', () => {
  mocks.enabled = false;
  mocks.supported = true;
  expect(canCompose()).toBe(false);
});

test('does not override a known legacy protocol clash', () => {
  mocks.supported = true;
  mocks.clash = true;
  expect(canCompose()).toBe(false);
});
