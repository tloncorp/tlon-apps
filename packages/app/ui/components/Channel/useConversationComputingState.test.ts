import { type PresenceStatus, serializeComputingStatus } from '@tloncorp/api';
import { describe, expect, it, vi } from 'vitest';

import {
  botDisplayNames,
  readComputingStatus,
  thinkingLabel,
} from './useConversationComputingState';

// Only the pure reader is under test; keep the hook's app context out.
vi.mock('@tloncorp/shared', () => ({ useConversationPresence: () => [] }));
vi.mock('../../contexts/appDataContext', () => ({
  useCalm: () => ({}),
  useContactIndex: () => ({}),
}));
vi.mock('../contactNameResolver', () => ({
  resolveContactNameProps: ({
    contactId,
    calmDisableNicknames,
  }: {
    contactId: string;
    calmDisableNicknames: boolean;
  }) => ({
    children: calmDisableNicknames
      ? contactId
      : (
          { '~a': 'Quill', '~b': 'quill ', '~c': 'Jim' } as Record<
            string,
            string
          >
        )[contactId],
  }),
}));

describe('shared Thinking and Lens attribution', () => {
  it('keeps repeated runs by the same moon together, including hidden nicknames', () => {
    expect(botDisplayNames(['~a', '~c', '~a'], {}, false)).toEqual([
      'Quill',
      'Jim',
      'Quill',
    ]);
    expect(botDisplayNames(['~a', '~c'], {}, true)).toEqual(['~a', '~c']);
  });
  it('distinguishes different moons with the same display name on every row', () => {
    expect(botDisplayNames(['~a', '~c', '~a', '~b'], {}, false)).toEqual([
      '~a',
      'Jim',
      '~a',
      '~b',
    ]);
  });
});

function presence(
  toolCalls: { toolName: string; label?: string }[],
  text: string | null = null
): PresenceStatus {
  return {
    key: { context: '/dm/~bot', ship: '~bot', topic: 'computing' },
    timing: { since: 0, timeout: '~m1' },
    display: {
      icon: null,
      text,
      blob: serializeComputingStatus({ thinking: true, toolCalls }),
    },
    contextId: '~bot',
  };
}

describe('readComputingStatus', () => {
  it('keeps a lone tool call that the label already names', () => {
    const state = readComputingStatus(
      presence([{ toolName: 'web_fetch', label: 'Checking the web' }])
    );
    expect(state?.label).toBe('Checking the web');
    expect(state?.toolCalls).toEqual([]);
    expect(state?.activeToolCalls).toHaveLength(1);
  });

  it('lists several tool calls in both', () => {
    const state = readComputingStatus(
      presence([
        { toolName: 'web_fetch', label: 'Checking the web' },
        { toolName: 'read', label: 'Reading a file' },
      ])
    );
    expect(state?.toolCalls).toHaveLength(2);
    expect(state?.activeToolCalls).toHaveLength(2);
  });

  it('ignores presence that is not computing', () => {
    const status = presence([]);
    expect(
      readComputingStatus({
        ...status,
        key: { ...status.key, topic: 'typing' },
      })
    ).toBeNull();
  });
});

describe('per-bot working status', () => {
  it('uses only the requested thread and never another thread’s tools', () => {
    const active = presence([{ toolName: 'read' }], 'Reading files');
    const state = JSON.parse(active.display.blob!);
    state.threads = [
      { parentId: '1.234', toolCalls: [{ toolName: 'read' }] },
      { parentId: '3.456', toolCalls: [] },
    ];
    active.display.blob = JSON.stringify(state);
    expect(readComputingStatus(active, '1.234')?.label).toBe('Reading files');
    expect(readComputingStatus(active, '3.456')?.label).toBe('Thinking...');
    expect(readComputingStatus(active, '3.456')?.activeToolCalls).toEqual([]);
    expect(readComputingStatus(active, '9.999')).toBeNull();
    expect(readComputingStatus(active)?.inThread).toBe(true);
    state.threads.push({ parentId: null, toolCalls: [] });
    active.display.blob = JSON.stringify(state);
    expect(readComputingStatus(active)?.inThread).toBeFalsy();
  });
  it('keeps legacy presence and drops invalid scopes', () => {
    const active = presence([]);
    expect(readComputingStatus(active, '4')?.ship).toBe('~bot');
    active.display.blob = JSON.stringify({
      ...JSON.parse(active.display.blob!),
      threads: [{ parentId: '../x', toolCalls: [] }],
    });
    expect(readComputingStatus(active, '4')).toBeNull();
  });
  it('identifies the remaining bot in a group and keeps DM labels short', () => {
    const s = readComputingStatus(presence([]))!;
    const q = { ...s, ship: '~quill' };
    const j = { ...s, ship: '~jim' };
    expect(thinkingLabel([j, q, s], ['Jim', 'Quill', 'Scout'], true)).toBe(
      'Jim, Quill and Scout are thinking...'
    );
    expect(thinkingLabel([q, s], ['Quill', 'Scout'], true)).toBe(
      'Quill and Scout are thinking...'
    );
    expect(thinkingLabel([s], ['Scout'], true)).toBe('Scout is thinking...');
    expect(thinkingLabel([s], ['Scout'], false)).toBe('Thinking...');
    expect(thinkingLabel([{ ...s, inThread: true }], ['Scout'], true)).toBe(
      'Scout is thinking in a thread...'
    );
    expect(
      thinkingLabel([{ ...s, label: 'Reading files' }], ['Scout'], true)
    ).toBe('Scout · Reading files');
  });
});
