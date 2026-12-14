import { QueryClientProvider } from '@tanstack/react-query';
import type { MatchingEvent } from '@tloncorp/api/urbit/negotiation';
import React from 'react';
import { ReactTestRenderer, act, create } from 'react-test-renderer';
import { beforeAll, expect, test, vi } from 'vitest';

import { queryClient } from '../db';
import { updateInitializedClient } from './session';
import { useNegotiation } from './useNegotiation';

const subscribe = vi.hoisted(() =>
  vi.fn(
    async (
      _params: object,
      _event: (event: MatchingEvent) => void,
      _reject?: (error: unknown) => void
    ) => 1
  )
);

vi.mock('@tloncorp/api/client/requests', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tloncorp/api/client/requests')>()),
  subscribeRequest: () => subscribe,
  scryRequest: () => async () => ({}),
}));

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});

function Channel() {
  useNegotiation('channels');
  useNegotiation('channels');
  return null;
}

async function visit() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        React.createElement(Channel)
      )
    );
  });
  act(() => tree.unmount());
}

test('chat visits share one watch per client and ignore events from a replaced client', async () => {
  updateInitializedClient(true);
  await visit();
  await visit();
  expect(subscribe).toHaveBeenCalledTimes(1);
  updateInitializedClient(false);
  updateInitializedClient(true);
  await visit();
  expect(subscribe).toHaveBeenCalledTimes(2);
  const key = ['negotiation', 'channels'];
  const gill = '~ten/channels-server';
  subscribe.mock.calls[1][1]({ gill, match: true });
  subscribe.mock.calls[0][1]({ gill, match: false });
  expect(queryClient.getQueryData(key)).toEqual({ [gill]: 'match' });

  subscribe.mock.calls[1][2]?.(new Error('watch rejected'));
  await visit();
  expect(subscribe).toHaveBeenCalledTimes(3);
  updateInitializedClient(false);
  queryClient.clear();
});
