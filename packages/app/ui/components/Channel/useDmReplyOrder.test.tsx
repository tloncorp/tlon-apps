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
import {
  getSavedDmReplies,
  orderDmReplies,
  useDmReplyOrder,
} from './useDmReplyOrder';

const memory = vi.hoisted(() => ({
  value: [] as { peer: string; reply: string; before: number }[],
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
const savedPost = (sentAt: number, reply: string) => ({
  ...post(peer, sentAt),
  blob: JSON.stringify([
    { type: 'metadata', version: 1, data: { 'tlon.client': {} } },
    { type: 'metadata', version: 1, data: { 'tlon.harness.reply': reply } },
  ]),
});
const answer = savedPost(5, 'a/1');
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
    const layout = useDmReplyOrder(
      posts,
      viewer,
      channel,
      preview,
      getSavedDmReplies(posts, channel)
    );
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
    expect(memory.value).toEqual([{ peer, reply: stream.id, before: 3 }]);
    const history = [answer, another, followUp, first];
    expect(chat.show(history)).toEqual({
      ids: ['4', '3', '5', '1'],
      before: undefined,
    });
    expect(history.map((p) => p.id)).toEqual(['5', '4', '3', '1']);
    expect(memory.value).toEqual([{ peer, reply: stream.id, before: 3 }]);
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
    expect(memory.value).toEqual([{ peer, reply: stream.id, before: 3 }]);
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
    expect(memory.value).toEqual([{ peer, reply: stream.id, before: 3 }]);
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
    const rows = [savedPost(8, nextStream.id), last, ...saved];
    expect(chat.show(rows).ids).toEqual(['7', '8', '4', '3', '5', '1']);
    expect(chat.layout().rowKeys.size).toBe(2);
    chat.close();
    const reopened = mount();
    expect(reopened.show(rows).ids).toEqual(['7', '8', '4', '3', '5', '1']);
    reopened.close();
  });
  it('ignores a different reply after abandoning a stream and isolates DMs', () => {
    const chat = mount();
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    expect(chat.show([followUp, first], null, '~bud').before).toBeUndefined();
    expect(chat.show([savedPost(5, 'other'), followUp, first]).ids).toEqual([
      '5',
      '3',
      '1',
    ]);
    expect(memory.value).toEqual([{ peer, reply: stream.id, before: 3 }]);
    chat.close();
  });
  it('reopens before delivery with the first question still below the stream', () => {
    const chat = mount();
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    chat.close();
    const reopened = mount();
    expect(reopened.show([followUp, first], stream).before).toBe('3');
    expect(reopened.show([answer, followUp, first]).ids).toEqual([
      '3',
      '5',
      '1',
    ]);
    reopened.close();
  });
  it('restores a reply that finishes with the DM closed', () => {
    const chat = mount();
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    chat.close();
    const reopened = mount();
    expect(reopened.show([answer, followUp, first]).ids).toEqual([
      '3',
      '5',
      '1',
    ]);
    reopened.close();
  });
  it('matches delivery after the next stream has already started', () => {
    const chat = mount();
    const next = { ...stream, id: 'a/2', startedAt: 6 };
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    chat.show([followUp, first], next);
    expect(chat.show([answer, followUp, first], next).ids).toEqual([
      '3',
      '5',
      '1',
    ]);
    chat.close();
  });
  it('keeps the position after a gap in computing status', () => {
    const chat = mount();
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    chat.show([followUp, first]);
    expect(chat.show([answer, followUp, first]).ids).toEqual(['3', '5', '1']);
    chat.close();
  });
  it('keeps a command result with its command and only moves the identified answer', () => {
    const chat = mount();
    const commandResult = post(peer, 4);
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    const pending = chat.show([commandResult, followUp, first], stream);
    expect(pending.ids).toEqual(['4', '3', chat.layout().placeholderId, '1']);
    expect(chat.show([answer, commandResult, followUp, first]).ids).toEqual([
      '4',
      '3',
      '5',
      '1',
    ]);
    chat.close();
  });
  it('ignores malformed metadata, unrelated senders and ordinary posts', () => {
    const bad = { ...answer, blob: '{"tlon.harness.reply"' };
    const wrong = { ...answer, authorId: viewer };
    const notice = { ...answer, type: 'notice' as const };
    const other = {
      ...answer,
      blob: JSON.stringify([
        { type: 'metadata', version: 1, data: { 'tlon.harness.reply': 12 } },
      ]),
    };
    expect(
      getSavedDmReplies([bad, wrong, notice, other, first], peer).size
    ).toBe(0);
    expect(getSavedDmReplies([answer], null).size).toBe(0);
    expect(getSavedDmReplies([answer], peer).get(stream.id)).toBe(answer);
  });
  it('orders two interrupted turns that both save in one delayed batch', () => {
    const chat = mount();
    const next = { ...stream, id: 'a/2', startedAt: 6 };
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    chat.show([followUp, first], next);
    const later = post(viewer, 7);
    chat.show([later, followUp, first], next);
    const history = [savedPost(8, next.id), answer, later, followUp, first];
    expect(chat.show(history).ids).toEqual(['7', '8', '3', '5', '1']);
    chat.close();
    const reopened = mount();
    expect(reopened.show(history).ids).toEqual(['7', '8', '3', '5', '1']);
    reopened.close();
  });
  it('captures a follow-up when it renders with the saved answer', () => {
    const chat = mount();
    chat.show([first], stream);
    expect(chat.show([answer, followUp, first]).ids).toEqual(['3', '5', '1']);
    expect(memory.value).toEqual([{ peer, reply: stream.id, before: 3 }]);
    chat.close();
  });
  it('moves the pin to the remaining question when the first is deleted', () => {
    const chat = mount();
    chat.show([first], stream);
    chat.show([followUp, first], stream);
    chat.show([another, followUp, first], stream);
    expect(chat.show([another, first], stream).before).toBe(another.id);
    expect(chat.show([answer, another, first]).ids).toEqual(['4', '5', '1']);
    chat.close();
  });
  it('does not cross another answer, a notice or a page boundary', () => {
    const hints = [{ peer, reply: stream.id, before: 3 }];
    for (const rows of [
      [answer, savedPost(4, 'b/1'), followUp],
      [answer, { ...another, type: 'notice' as const }, followUp],
      [answer, another],
      [followUp, answer],
    ]) {
      expect(
        orderDmReplies(rows, viewer, peer, hints, getSavedDmReplies(rows, peer))
      ).toBe(rows);
    }
  });
});
