import { eq } from 'drizzle-orm';
import React from 'react';
import { ReactTestRenderer, act, create } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';

import { QueryClientProvider, queryClient, schema } from '../db';
import { getClient, setupDatabaseTestSuite } from '../test/helpers';
import { useCurrentChats } from './dbHooks';

setupDatabaseTestSuite();

test('a DM moving to the top preserves the other chat rows', async () => {
  const client = getClient()!;
  await client.insert(schema.channels).values([
    { id: '~bus', type: 'dm', lastPostAt: 2 },
    { id: '~ten', type: 'dm', lastPostAt: 1 },
  ]);

  let tree: ReactTestRenderer | undefined;
  function Chats() {
    const { refetch } = useCurrentChats({ enabled: false });
    return React.createElement('output', { refetch });
  }

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    act(() => {
      tree = create(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(Chats)
        )
      );
    });
    const refetch: ReturnType<typeof useCurrentChats>['refetch'] =
      tree!.root.findByType('output').props.refetch;
    const before = (await refetch()).data!;
    await client
      .update(schema.channels)
      .set({ lastPostAt: 3 })
      .where(eq(schema.channels.id, '~ten'));
    const after = (await refetch()).data!;
    expect(after.unpinned[0]).toMatchObject({ id: '~ten', timestamp: 3 });
    expect(after.unpinned[1]).toBe(before.unpinned[0]);
    expect((await refetch()).data).toBe(after);
  } finally {
    act(() => tree?.unmount());
    queryClient.clear();
    vi.unstubAllGlobals();
  }
});
