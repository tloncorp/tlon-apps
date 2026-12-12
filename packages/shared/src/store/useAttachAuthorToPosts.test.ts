import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';

import type { Post } from '../db';
import { useAttachAuthorToPosts } from './useAttachAuthorToPosts';

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({
    data: [{ id: '~zod', nickname: 'Author' }],
    isLoading: false,
    isError: false,
  }),
}));

function Results({ ids }: { ids: string[] }) {
  const posts: Post[] = ids.map((id) => ({
    id,
    authorId: '~zod',
    type: 'chat',
    channelId: 'chat/~zod/test',
    sentAt: 1,
    receivedAt: 1,
    content: null,
  }));
  return useAttachAuthorToPosts(posts)
    .posts.map((post) => post.id)
    .join(',');
}

test('cached results follow the active query when rows shrink or change at the same length', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let renderer: ReactTestRenderer | undefined;
  try {
    for (const ids of [['a', 'b', 'c'], ['b', 'c'], ['x', 'y'], [], ['a']]) {
      act(() => {
        const element = React.createElement(Results, { ids });
        if (renderer) renderer.update(element);
        else renderer = create(element);
      });
      expect(renderer!.toJSON() ?? '').toEqual(ids.join(','));
    }
  } finally {
    act(() => renderer?.unmount());
    vi.unstubAllGlobals();
  }
});
