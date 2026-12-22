import { describe, expect, it } from 'vitest';

import {
  getPostListAnchorKey,
  getPostListScopeKey,
} from './postListInitialization';

describe('getPostListAnchorKey', () => {
  it('distinguishes anchor intent when the post stays the same', () => {
    expect(
      getPostListAnchorKey({ type: 'unread', postId: 'same-post' })
    ).not.toBe(getPostListAnchorKey({ type: 'selected', postId: 'same-post' }));
  });
});

describe('getPostListScopeKey', () => {
  it('distinguishes the same anchor intent across channels', () => {
    const anchor = { type: 'unread' as const, postId: 'same-post' };

    expect(getPostListScopeKey('channel-a', anchor)).not.toBe(
      getPostListScopeKey('channel-b', anchor)
    );
  });
});
