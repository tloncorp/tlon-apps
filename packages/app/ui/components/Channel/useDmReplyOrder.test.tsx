import type { Post } from '@tloncorp/shared/db';
import React from 'react';
import { type ReactTestRenderer, act, create } from 'react-test-renderer';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { getPostListKey, getPostRowType } from './PostList/shared';
import { orderDmReplies, useDmReplyOrder } from './useDmReplyOrder';

const memory = vi.hoisted(() => ({
  value: [] as { peer: string; reply: number; before: number }[],
}));
vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackError: vi.fn() }),
}));
vi.mock('@tloncorp/shared/db', () => ({
  createStorageItem: () => ({
    useValue: () => memory.value,
    setValue: async (
      update: (prev: typeof memory.value) => typeof memory.value
    ) => {
      memory.value = update(memory.value);
    },
  }),
}));

const viewer = '~nec';
const peer = '~zod';
const post = (authorId: string, sentAt: number, id = String(sentAt)) =>
  ({ id, authorId, sentAt, type: 'chat' }) as Post;
const first = post(viewer, 1);
const followUp = post(viewer, 3);
const another = post(viewer, 4);
const answer = post(peer, 5);
const stream = { peer, id: 'a/1', startedAt: 2 };

function mount() {
  let root: ReactTestRenderer;
  let value: ReturnType<typeof useDmReplyOrder>;
  function List({
    posts,
    preview,
    channel,
  }: {
    posts: Post[];
    preview: typeof stream | null;
    channel: string | null;
  }) {
    const layout = useDmReplyOrder(posts, viewer, channel, preview);
    React.useLayoutEffect(() => {
      value = layout;
    });
    return null;
  }
  return {
    show(
      posts: Post[],
      preview: typeof stream | null = null,
      channel: string | null = peer
    ) {
      const tree = <List posts={posts} preview={preview} channel={channel} />;
      act(() => {
        if (root) root.update(tree);
        else root = create(tree);
      });
      return { ids: value.ordered?.map((p) => p.id), before: value.beforeId };
    },
    layout: () => value,
    close: () => act(() => root.unmount()),
  };
}

describe('DM reply positions', () => {
  beforeAll(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  });
  afterAll(() => {
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT;
  });
  beforeEach(() => {
    memory.value = [];
  });
  it('leaves the stream before the first follow-up through confirmation, delivery and reopen', () => {
    const chat = mount();
    expect(chat.show([first], stream).before).toBeUndefined();
    expect(chat.show([post(viewer, 3, 'pending'), first], stream).before).toBe(
      'pending'
    );
    expect(chat.show([another, followUp, first], stream).before).toBe('3');
    expect(memory.value).toEqual([]);
    const history = [answer, another, followUp, first];
    expect(chat.show(history)).toEqual({
      ids: ['4', '3', '5', '1'],
      before: undefined,
    });
    expect(history.map((p) => p.id)).toEqual(['5', '4', '3', '1']);
    expect(memory.value).toEqual([{ peer, reply: 5, before: 3 }]);
    chat.close();
    const reopened = mount();
    expect(reopened.show([post(peer, 7), ...history]).ids).toEqual([
      '7',
      '4',
      '3',
      '5',
      '1',
    ]);
    reopened.close();
  });
  it('keeps the measured cell through an optimistic send and a batch of replies', () => {
    const chat = mount();
    chat.show([first], stream);
    chat.show([post(viewer, 3, 'pending'), first], stream);
    const preview = chat.layout();
    const slot = preview.placeholderId!;
    expect(slot).toBeTruthy();
    expect(preview.ordered?.map((row) => row.id)).toEqual([
      'pending',
      slot,
      '1',
    ]);
    const key = preview.rowKeys.get(slot)!;
    expect(key).toBeTruthy();
    const streamingRow = {
      post: preview.ordered![1],
      previous: first,
      next: followUp,
      presentation: { key, element: <></> },
    };
    expect(getPostListKey(streamingRow)).toBe(key);
    const previewType = getPostRowType(streamingRow);
    expect(previewType).not.toEqual(
      getPostRowType({ post: followUp, previous: first, next: null })
    );
    chat.show([another, followUp, first], stream);
    expect(chat.layout().rowKeys.get(chat.layout().placeholderId!)).toBe(key);
    const history = [post(peer, 7), answer, another, followUp, first];
    expect(chat.show(history).ids).toEqual(['7', '4', '3', '5', '1']);
    const savedRow = {
      post: answer,
      previous: first,
      next: followUp,
      presentation: { key: chat.layout().rowKeys.get(answer.id)! },
    };
    expect(getPostListKey(savedRow)).toBe(key);
    expect(getPostRowType(savedRow)).toBe(previewType);
    expect(chat.layout().placeholderId).toBeUndefined();
    expect(memory.value).toEqual([{ peer, reply: 5, before: 3 }]);
    chat.close();
  });
  it('does not move another message across a notice or between conversations', () => {
    const chat = mount();
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    const rows = [
      answer,
      { ...another, type: 'notice' as const },
      followUp,
      first,
    ];
    expect(chat.show(rows).ids).toEqual(['5', '4', '3', '1']);
    expect(memory.value).toEqual([]);
    expect(chat.show([first], stream, null).before).toBeUndefined();
    expect(chat.layout().rowKeys.size).toBe(0);
    chat.close();
  });
  it('keeps the order when both queued turns have their own follow-ups', () => {
    const chat = mount();
    chat.show([first], stream);
    const saved = [answer, another, followUp, first];
    chat.show([another, followUp, first], stream);
    chat.show(saved);
    const nextStream = { ...stream, id: 'a/2', startedAt: 6 };
    chat.show(saved, nextStream);
    const last = post(viewer, 7);
    chat.show([last, ...saved], nextStream);
    const rows = [post(peer, 8), last, ...saved];
    expect(chat.show(rows).ids).toEqual(['7', '8', '4', '3', '5', '1']);
    expect(chat.layout().rowKeys.size).toBe(2);
    chat.close();
    const reopened = mount();
    expect(reopened.show(rows).ids).toEqual(['7', '8', '4', '3', '5', '1']);
    reopened.close();
  });
  it('drops abandoned streams and isolates DMs', () => {
    const chat = mount();
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    expect(chat.show([followUp, first], null, '~bud').before).toBeUndefined();
    expect(chat.show([answer, followUp, first]).ids).toEqual(['5', '3', '1']);
    expect(memory.value).toEqual([]);
    chat.close();
  });
  it('does not cross another answer, a notice or a page boundary', () => {
    const hints = [{ peer, reply: 5, before: 3 }];
    for (const rows of [
      [answer, post(peer, 4), followUp],
      [answer, { ...another, type: 'notice' as const }, followUp],
      [answer, another],
      [followUp, answer],
    ]) {
      expect(orderDmReplies(rows, viewer, peer, hints)).toBe(rows);
    }
  });
});
