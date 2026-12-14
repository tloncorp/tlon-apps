import type { Chat } from '@tloncorp/shared/db';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';

import { setupReactTestEnvironment } from '../test/sheetTestUtils';
import { getGroupTitle } from '../ui/utils/channelUtils';
import { useChatSearch } from './useChatSearch';

vi.mock('@tloncorp/shared', () => ({}));
vi.mock('../ui/utils/channelUtils', () => ({
  getGroupTitle: vi.fn((group) => group.title),
}));

setupReactTestEnvironment();

test('idle sidebars skip indexing and searches reuse documents until chats change', () => {
  let tree: ReactTestRenderer | undefined;
  const chats = [
    {
      type: 'group',
      id: '~zod/test',
      group: { title: 'Orchard' },
      timestamp: 1,
    },
  ] as Chat[];
  function Probe({ query, items }: { query: string; items: Chat[] }) {
    const { results } = useChatSearch({
      chats: items,
      searchQuery: query,
      debounceMs: 0,
      disableNicknames: false,
    });
    return <>{results.map((chat) => chat.id).join(',')}</>;
  }
  function search(query: string, items = chats) {
    act(() => {
      const element = <Probe query={query} items={items} />;
      if (tree) tree.update(element);
      else tree = create(element);
    });
    return tree!.toJSON();
  }
  try {
    search('  ');
    expect(getGroupTitle).not.toHaveBeenCalled();
    expect(search('orchard')).toBe('~zod/test');
    expect(search('orchrd')).toBe('~zod/test');
    expect(getGroupTitle).toHaveBeenCalledOnce();
    expect(search('orchard', [])).toBeNull();
  } finally {
    act(() => tree?.unmount());
  }
});
