import * as db from '@tloncorp/shared/db';
import { appendToPostBlob } from '@tloncorp/shared/logic';
import { describe, expect, it } from 'vitest';

import {
  getA2UIActionCompletions,
  isPendingProvisionSuperseded,
} from './a2uiActionCompletion';

const ownerId = '~owner';

function post(overrides: Partial<db.Post>): db.Post {
  return {
    id: overrides.id ?? 'post',
    authorId: overrides.authorId ?? '~agent',
    blob: '[]',
    ...overrides,
  } as db.Post;
}

describe('getA2UIActionCompletions', () => {
  it('keeps only the nearest live owner text in each suffix', () => {
    const posts = [
      post({ id: 'surface' }),
      post({
        id: 'failed-choice',
        authorId: ownerId,
        textContent: 'Failed',
        deliveryStatus: 'failed',
      }),
      post({ id: 'choice', authorId: ownerId, textContent: 'Research' }),
      post({ id: 'follow-up' }),
      post({ id: 'topics', authorId: ownerId, textContent: 'Mycology' }),
    ];
    expect(getA2UIActionCompletions(posts, ownerId)).toEqual([
      { sentMessageText: 'Research' },
      { sentMessageText: 'Research' },
      { sentMessageText: 'Mycology' },
      { sentMessageText: 'Mycology' },
      { sentMessageText: undefined },
    ]);
  });

  it('does not use selection-aware replies as legacy positional completions', () => {
    const posts = [
      post({ id: 'older-surface' }),
      post({ id: 'newer-surface' }),
      post({
        id: 'selection-reply',
        authorId: ownerId,
        textContent: 'Yes',
        blob: appendToPostBlob(undefined, {
          type: 'tlon-a2ui-selection',
          version: 1,
          surfaceId: 'newer',
          componentId: 'answer',
          values: ['yes'],
        }),
      }),
    ];

    expect(getA2UIActionCompletions(posts, ownerId)).toEqual([
      { sentMessageText: undefined },
      { sentMessageText: undefined },
      { sentMessageText: undefined },
    ]);
  });

  it('leaves posts that carry no card as they are when the owner sends', () => {
    const posts = [
      post({ id: 'surface' }),
      post({ id: 'plain', blob: null }),
      post({ id: 'choice', authorId: ownerId, textContent: 'Research' }),
    ];
    const before = getA2UIActionCompletions(posts.slice(0, 2), ownerId);
    const after = getA2UIActionCompletions(posts, ownerId);

    expect(after[0]).toEqual({ sentMessageText: 'Research' });
    expect(after[1]).toBe(before[1]);
  });

  it('handles the newest-first order used by bottom-anchored chats', () => {
    const posts = [
      post({ id: 'topics', authorId: ownerId, textContent: 'Mycology' }),
      post({ id: 'follow-up' }),
      post({ id: 'choice', authorId: ownerId, textContent: 'Research' }),
      post({ id: 'surface' }),
    ];

    expect(getA2UIActionCompletions(posts, ownerId, true)).toEqual([
      { sentMessageText: undefined },
      { sentMessageText: 'Mycology' },
      { sentMessageText: 'Mycology' },
      { sentMessageText: 'Research' },
    ]);
  });
});

describe('isPendingProvisionSuperseded', () => {
  it('invalidates a plan after an ordinary owner message', () => {
    expect(
      isPendingProvisionSuperseded({
        sentMessageText: 'Actually, make it shorter',
      })
    ).toBe(true);
    expect(isPendingProvisionSuperseded({ sentMessageText: '   ' })).toBe(
      false
    );
    expect(isPendingProvisionSuperseded(undefined)).toBe(false);
  });
});
