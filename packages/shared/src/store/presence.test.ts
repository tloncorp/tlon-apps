import type { PresenceEvent, PresenceStatus } from '@tloncorp/api';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import {
  clearPresenceState,
  getConversationPresence,
  getOptimisticThinkingCancelForReply,
  handlePresenceEvent,
  isOptimisticallyThinking,
  reducePresenceState,
  startOptimisticThinking,
} from './presence';

const FIRST_SINCE = new Date('2026-04-07T10:00:00.000Z').getTime();
const SECOND_SINCE = new Date('2026-04-07T10:00:30.000Z').getTime();

const typingStatus: PresenceStatus = {
  key: {
    context: '/channel/chat/~bus/general',
    ship: '~nec',
    topic: 'typing',
  },
  timing: { since: FIRST_SINCE, timeout: '~s30' },
  display: { icon: null, text: 'Typing...', blob: null },
  contextId: 'chat/~bus/general',
};

const computingStatus: PresenceStatus = {
  key: {
    context: '/dm/~zod',
    ship: '~nec',
    topic: 'computing',
  },
  timing: { since: SECOND_SINCE, timeout: '~m1' },
  display: { icon: null, text: 'Thinking...', blob: null },
  contextId: '~nec',
};

beforeEach(() => {
  clearPresenceState();
});

afterEach(() => {
  clearPresenceState();
  vi.useRealTimers();
});

test('only the latest send owns the three-second window in its DM', () => {
  vi.useFakeTimers();
  const cancelFirst = startOptimisticThinking('~nec');
  expect(isOptimisticallyThinking('~nec')).toBe(true);
  expect(isOptimisticallyThinking('~bus')).toBe(false);
  vi.advanceTimersByTime(1000);
  startOptimisticThinking('~nec');
  cancelFirst?.();
  vi.advanceTimersByTime(2999);
  expect(isOptimisticallyThinking('~nec')).toBe(true);
  vi.advanceTimersByTime(1);
  expect(isOptimisticallyThinking('~nec')).toBe(false);
});

test('only the sending DM thread and its parent show the pending reply', () => {
  startOptimisticThinking('~nec', 'draft');
  expect(isOptimisticallyThinking('~nec')).toBe(true);
  expect(isOptimisticallyThinking('~nec', 'draft')).toBe(true);
  expect(isOptimisticallyThinking('~nec', 'other')).toBe(false);
  getOptimisticThinkingCancelForReply('~nec', Date.now(), 'other')?.();
  expect(isOptimisticallyThinking('~nec', 'draft')).toBe(true);
  getOptimisticThinkingCancelForReply('~nec', Date.now(), 'draft')?.();
  expect(isOptimisticallyThinking('~nec')).toBe(false);
  startOptimisticThinking('~nec');
  expect(isOptimisticallyThinking('~nec', 'draft')).toBe(false);
});

test('an unmatched computing clear leaves the next send visible', () => {
  startOptimisticThinking('~nec');
  handlePresenceEvent({
    type: 'clear',
    key: computingStatus.key,
    contextId: '~nec',
  });
  expect(isOptimisticallyThinking('~nec')).toBe(true);
});

test('computing takes over until cleared, even within the optimistic window', () => {
  vi.useFakeTimers();
  startOptimisticThinking('~nec');
  handlePresenceEvent({ type: 'set', state: typingStatus });
  expect(isOptimisticallyThinking('~nec')).toBe(true);
  handlePresenceEvent({ type: 'set', state: computingStatus });
  expect(isOptimisticallyThinking('~nec')).toBe(false);
  startOptimisticThinking('~nec');
  handlePresenceEvent({
    type: 'clear',
    key: computingStatus.key,
    contextId: '~nec',
  });
  expect(isOptimisticallyThinking('~nec')).toBe(false);
  expect(getConversationPresence('~nec')).toEqual([]);
});

test('a restored computing status survives the optimistic deadline', () => {
  vi.useFakeTimers();
  startOptimisticThinking('~nec');
  handlePresenceEvent({ type: 'init', states: [computingStatus] });
  expect(isOptimisticallyThinking('~nec')).toBe(false);
  vi.advanceTimersByTime(3000);
  expect(getConversationPresence('~nec')).toEqual([computingStatus]);
});

test('reducePresenceState buckets init states by normalized context id', () => {
  const event: PresenceEvent = {
    type: 'init',
    states: [
      typingStatus,
      computingStatus,
      {
        ...computingStatus,
        key: {
          context: '/dm/~someone',
          ship: '~else',
          topic: 'typing',
        },
        contextId: null,
      },
    ],
  };

  expect(reducePresenceState({}, event)).toStrictEqual({
    'chat/~bus/general': {
      '/channel/chat/~bus/general|~nec|typing': typingStatus,
    },
    '~nec': {
      '/dm/~zod|~nec|computing': computingStatus,
    },
  });
});

test('presence store scopes set and clear events to a single conversation', () => {
  handlePresenceEvent({
    type: 'init',
    states: [typingStatus],
  });

  handlePresenceEvent({
    type: 'set',
    state: computingStatus,
  });

  expect(getConversationPresence('chat/~bus/general')).toStrictEqual([
    typingStatus,
  ]);
  expect(getConversationPresence('~nec')).toStrictEqual([computingStatus]);

  handlePresenceEvent({
    type: 'clear',
    key: computingStatus.key,
    contextId: computingStatus.contextId,
  });

  expect(getConversationPresence('~nec')).toStrictEqual([]);
  expect(getConversationPresence('chat/~bus/general')).toStrictEqual([
    typingStatus,
  ]);
});
