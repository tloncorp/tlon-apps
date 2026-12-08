import type * as db from '@tloncorp/shared/db';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';

import { DetailView } from './DetailView';
import { ThinkingState } from './Channel/ThinkingState';

vi.mock('@tloncorp/ui', () => ({ Text: 'Text' }));
vi.mock('tamagui', () => ({
  View: 'View',
  YStack: 'YStack',
  getTokenValue: () => 0,
}));
vi.mock('./Channel/ThinkingState', () => ({ ThinkingState: () => null }));
vi.mock('./Channel/useShouldShowThinkingState', () => ({
  useShouldShowThinkingState: () => true,
}));
vi.mock('./Channel/Scroller', () => ({
  default: ({
    listBottomComponent,
  }: {
    listBottomComponent: React.ReactElement;
  }) => listBottomComponent,
}));
vi.mock('./ChatMessage', () => ({ ChatMessage: () => null }));
vi.mock('./GalleryPost/GalleryPost', () => ({
  GalleryPostDetailView: () => null,
}));
vi.mock('./NotebookPost/NotebookPost', () => ({
  NotebookPostDetailView: () => null,
}));

test('switching threads while replies are loading attributes the mounted footer to the new parent', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const channel = { id: 'chat/~zod/general', type: 'chat' } as db.Channel;
  const detail = (id: string) => (
    <DetailView
      channel={channel}
      post={{ id } as db.Post}
      activeMessage={null}
      onPressDelete={vi.fn()}
      setActiveMessage={vi.fn()}
    />
  );
  let tree: ReactTestRenderer | undefined;
  try {
    act(() => {
      tree = create(detail('post-a'));
    });
    const footer = () => tree!.root.findByType(ThinkingState).props;
    expect(footer()).toMatchObject({
      threadId: 'post-a',
      latestPostId: undefined,
    });
    act(() => tree!.update(detail('post-b')));
    expect(footer()).toMatchObject({
      threadId: 'post-b',
      latestPostId: undefined,
    });
  } finally {
    act(() => tree?.unmount());
    vi.unstubAllGlobals();
  }
});
