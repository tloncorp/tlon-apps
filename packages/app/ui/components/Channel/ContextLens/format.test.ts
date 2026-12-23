import { describe, expect, it } from 'vitest';

import {
  canRetryLens,
  formatToolArguments,
  formatWallDateTime,
  modelLabel,
} from './format';
import { contextSourceItems, triggerFacts } from './runFacts';
import {
  runIdentity,
  uniqueRunAuthors,
  type ContextLens,
  type ContextLensSource,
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

describe('teammate messages in Context Lens', () => {
  const source: ContextLensSource = {
    kind: 'message',
    label: 'Scout',
    teammate: true,
    authorShip: '~nec',
    sourceId: '67.890',
    preview: 'Weekly Merge Snapshot',
    included: true,
  };
  const triggerDetails = {
    type: 'unknown',
    messageId: '87.654',
    authorShip: '~zod',
    conversationKind: 'channel' as const,
    conversationId: 'chat/~zod/team',
  };
  const workspace = makeLens({
    lensId: 'virtual-0v1',
    visibility: 'owner',
    botShip: '~bud',
    chatType: 'channel',
    triggerDetails,
  });
  const item = (
    overrides: Partial<ContextLensSource> = {},
    lens: Partial<ContextLens> = {}
  ) =>
    contextSourceItems({
      ...workspace,
      ...lens,
      context: { ...workspace.context, sources: [{ ...source, ...overrides }] },
    })[0];

  it('credits the quoted bot and opens its own message in the same thread', () => {
    expect(item({}, { threadId: '12.345' })).toMatchObject({
      title: 'Scout',
      meta: 'Teammate message',
      detail: 'Weekly Merge Snapshot',
      target: {
        postId: '67.890',
        authorId: '~nec',
        channelId: 'chat/~zod/team',
        parentId: '12.345',
      },
    });
    expect(item().target).not.toHaveProperty('parentId');
  });

  it('opens a quoted thread root as the original post', () => {
    expect(item({}, { threadId: '67.890' }).target).toEqual({
      postId: '67.890',
      authorId: '~nec',
      channelId: 'chat/~zod/team',
    });
  });

  it('keeps teammate attribution within the visible context limit', () => {
    const older: ContextLensSource = {
      kind: 'message',
      label: 'user',
      included: true,
    };
    const rows = contextSourceItems({
      ...workspace,
      context: {
        ...workspace.context,
        sources: [source, ...Array(12).fill(older)],
      },
    });
    expect(rows).toHaveLength(8);
    expect(rows[0].target?.authorId).toBe('~nec');
    expect(rows[1].meta).toBe('message');
    expect(rows[1].target).toBeUndefined();
  });

  it('shows a withheld teammate message without linking or retrieving its post', () => {
    const unavailable = item({ sourceId: undefined, preview: undefined });
    expect(unavailable.detail).toBe('Message unavailable');
    expect(unavailable.target).toBeUndefined();
    expect(item({ preview: undefined }).target).toBeUndefined();
    expect(item({ included: false }).target).toBeUndefined();
    expect(item({ teammate: undefined }).target).toBeUndefined();
    expect(item({ sourceId: '~bud/67.890' }).target).toBeUndefined();
  });

  it('never navigates to a DM or an unrelated conversation from a teammate source', () => {
    expect(item({}, { chatType: 'dm' }).target).toBeUndefined();
    expect(item({}, { lensId: 'legacy' }).target).toBeUndefined();
    expect(
      item(
        {},
        { triggerDetails: { ...triggerDetails, conversationId: '~bud' } }
      ).target
    ).toBeUndefined();
    expect(item({}, { threadId: 'chat/~nec/other' }).target).toBeUndefined();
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
