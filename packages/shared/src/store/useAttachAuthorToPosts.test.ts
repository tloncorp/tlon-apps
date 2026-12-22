import { QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { type Post, upsertContact } from '../db';
import { queryClient } from '../db/reactQuery';
import { setupDatabaseTestSuite } from '../test/helpers';
import { useAttachAuthorToPosts } from './useAttachAuthorToPosts';

setupDatabaseTestSuite();

let renderer: ReactTestRenderer | undefined;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  queryClient.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Results({ ids, phrase }: { ids: string[]; phrase?: string }) {
  const posts: Post[] = ids.map((id) => ({
    id,
    authorId: '~zod',
    type: 'chat',
    channelId: 'chat/~zod/test',
    sentAt: 1,
    receivedAt: 1,
    content: JSON.stringify([{ inline: ['hello ', { ship: '~ten' }] }]),
  }));
  const results = useAttachAuthorToPosts(posts, phrase);
  if (phrase && results.loading) return 'loading';
  return results.posts.map((post) => post.id).join(',');
}

function render(ids: string[], phrase?: string) {
  act(() => {
    const tree = React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(Results, { ids, phrase })
    );
    if (renderer) renderer.update(tree);
    else renderer = create(tree);
  });
}

test('cached results follow the active query when rows shrink or change at the same length', () => {
  for (const ids of [['a', 'b', 'c'], ['b', 'c'], ['x', 'y'], [], ['a']]) {
    render(ids);
    expect(renderer!.toJSON() ?? '').toEqual(ids.join(','));
  }
});

test('an open phrase search follows a mentioned contact arriving and changing', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const expectRows = async (ids: string) => {
    // Flush the deferred table invalidation and React Query notifications.
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    expect(renderer!.toJSON() ?? '').toBe(ids);
  };
  render(['a'], 'hello @Astra');
  await expectRows('');
  await upsertContact({ id: '~ten', peerNickname: 'Astra' });
  await expectRows('a');
  await upsertContact({ id: '~ten', peerNickname: 'Orion' });
  await expectRows('');
});
