import { describe, expect, it } from 'vitest';

import {
  canRetryLens,
  formatToolArguments,
  formatWallDateTime,
  modelLabel,
} from './format';
import { triggerFacts } from './runFacts';
import {
  runIdentity,
  uniqueRunAuthors,
  type ContextLens,
  type ContextLensStatus,
} from './types';

function makeLens(overrides: Partial<ContextLens> = {}): ContextLens {
  return {
    lensId: 'lens-1',
    messageId: 'message-1',
    chatType: 'dm',
    trigger: 'dm',
    model: null,
    provider: null,
    status: 'completed',
    error: null,
    createdAt: 0,
    updatedAt: 0,
    context: {
      currentMessage: true,
      threadMessages: 0,
      channelMessages: 0,
      citedPosts: 0,
      attachments: 0,
      pendingNudge: false,
    },
    persistence: {
      postsReply: false,
      updatesSettings: false,
      writesMedia: false,
      emitsTelemetry: false,
      cachesHistory: false,
    },
    tools: {
      ownerOnlyAvailable: [],
      called: [],
      callCount: 0,
      lastStartedAt: null,
    },
    lifecycle: {
      queuedMs: 0,
      durationMs: null,
      timeoutMs: null,
      timedOut: false,
      deliveredMessageCount: 0,
      queuedFinal: false,
      queuedFinalCount: 0,
      queuedBlockCount: 0,
    },
    ...overrides,
  };
}

describe('canRetryLens', () => {
  it('allows failed terminal statuses', () => {
    const statuses: ContextLensStatus[] = [
      'no_reply',
      'timed_out',
      'aborted',
      'error',
    ];
    for (const status of statuses) {
      expect(canRetryLens(makeLens({ status }))).toBe(true);
    }
  });

  it('refuses completed and in-flight runs', () => {
    const statuses: ContextLensStatus[] = [
      'completed',
      'assembling',
      'queued',
      'dispatching',
      'tool_running',
      'delivering',
    ];
    for (const status of statuses) {
      expect(canRetryLens(makeLens({ status }))).toBe(false);
    }
  });

  it('refuses internal runs even when failed', () => {
    expect(
      canRetryLens(makeLens({ status: 'error', chatType: 'internal' }))
    ).toBe(false);
    expect(
      canRetryLens(makeLens({ status: 'error', runKind: 'internal' }))
    ).toBe(false);
  });
});

describe('formatWallDateTime', () => {
  it('includes the run date and time', () => {
    const timestamp = new Date(2026, 6, 15, 13, 32, 27).getTime();

    expect(formatWallDateTime(timestamp)).toBe(
      new Date(timestamp).toLocaleString([], {
        year: '2-digit',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  });

  it('handles missing timestamps', () => {
    expect(formatWallDateTime()).toBe('unknown');
  });
});

describe('formatToolArguments', () => {
  it('indents arguments and the JSON strings nested in them', () => {
    expect(
      formatToolArguments(
        '{"name":"search","arguments":"{\\"query\\":\\"news\\"}","note":"{not json"}'
      )
    ).toBe(
      [
        '{',
        '  "name": "search",',
        '  "arguments": {',
        '    "query": "news"',
        '  },',
        '  "note": "{not json"',
        '}',
      ].join('\n')
    );
  });

  it('shows clipped arguments as sent', () => {
    expect(formatToolArguments('{"query":"ne')).toBe('{"query":"ne');
  });
});

describe('Context Lens attribution', () => {
  it('keeps two bots with the same run id distinct and an unknown event anonymous', () => {
    const lens = makeLens();
    const row = { seq: 1, at: 1, phase: 'start', lens };
    expect(
      new Set([
        runIdentity(row),
        runIdentity({ ...row, botShip: '~nec' }),
        runIdentity({ ...row, botShip: '~bud' }),
      ]).size
    ).toBe(3);
    expect(runIdentity({ ...row, lens: { ...lens, botShip: '~bud' } })).toBe(
      runIdentity({ ...row, botShip: '~bud' })
    );
  });
  it('does not restore an ambiguous attribution on a repeated row', () => {
    const rows = [
      { lensId: 'one', botShip: '~nec' },
      { lensId: 'two', botShip: '~bud' },
    ];
    expect(uniqueRunAuthors([...rows, ...rows]).get('one')).toBe('~nec');
    const authors = uniqueRunAuthors([
      ...rows,
      { lensId: 'one', botShip: '~bud' },
      ...rows,
    ]);
    expect(authors.get('one')).toBeFalsy();
    expect(authors.get('two')).toBe('~bud');
  });
  const message = (id: string, overrides: Partial<ContextLens> = {}) =>
    triggerFacts(
      makeLens({
        lensId: 'virtual-0v1',
        threadId: '12.345',
        chatType: 'channel',
        triggerDetails: {
          type: 'unknown',
          messageId: id,
          authorShip: '~zod',
          conversationId: 'chat/~zod/group',
          conversationKind: 'channel',
        },
        ...overrides,
      })
    ).find((x) => x.label === 'Message');
  it('navigates to the original author, post and parent', () => {
    const fact = message('74.589');
    expect(fact?.target).toEqual({
      channelId: 'chat/~zod/group',
      postId: '74.589',
      authorId: '~zod',
      parentId: '12.345',
    });
  });
  it('does not link synthetic, unsigned legacy or internal trigger keys', () => {
    for (const id of ['channel-0v1', '~zod/~2026.12.18', 'welcome-project', ''])
      expect(message(id)?.target).toBeUndefined();
    expect(message('74.589', { runKind: 'cron' })?.target).toBeUndefined();
    expect(message('74.589', { chatType: 'internal' })?.target).toBeUndefined();
    expect(message('~zod/74.589', { lensId: 'ordinary' })?.target?.postId).toBe(
      '~zod/74.589'
    );
  });
});

it('uses the dispatch in a private run, never the current default or a previous attempt', () => {
  const record = makeLens({
    lensId: 'virtual-0v3',
    visibility: 'owner',
    botShip: '~bus',
    provider: 'custom',
    model: 'fallback',
  });
  expect(modelLabel(record)).toBe('custom / fallback');
  expect(modelLabel({ ...record, botRoute: null })).toBeNull();
  expect(
    modelLabel({
      ...record,
      botRoute: { provider: 'claude-code', model: 'claude-sonnet' },
    })
  ).toBe('Claude Code · claude-sonnet');
  expect(
    modelLabel({
      ...record,
      botRoute: { provider: 'xai-device', model: 'grok-model' },
    })
  ).toBe('Grok · grok-model');
  expect(
    modelLabel({
      ...record,
      botRoute: { provider: 'xai', model: 'grok-model' },
    })
  ).toBe('xAI API · grok-model');
  expect(
    modelLabel({
      ...record,
      botRoute: { provider: 'openai-device', model: '' },
    })
  ).toBeNull();
  expect(
    modelLabel({
      ...record,
      botRoute: { provider: 'made-up' as never, model: 'other' },
    })
  ).toBeNull();
  expect(
    modelLabel({
      ...record,
      visibility: 'participants',
      botRoute: { provider: 'openai-device', model: 'gpt-x' },
    })
  ).toBe('custom / fallback');
});
