import { beforeEach, expect, it, vi } from 'vitest';

import { Urbit } from '../http-api';
import { poke, scry, subscribe, subscribeOnce } from './urbit';
import {
  editBotRoster,
  startBotConnection,
  getBotConnection,
  editVirtualBot,
  getBotFileRevision,
  getPlanetRun,
  getPlanetActivity,
  getConversationBotRuns,
  retryPlanetRun,
  getVirtualBotIds,
  getVirtualBotCommands,
  subscribeToVirtualBotCommands,
  getVirtualBotModels,
  getVirtualBotProfile,
  getVirtualBots,
} from './virtualBotsApi';

const config = vi.hoisted(() => ({ NATIVE_BOTS: false }));
vi.mock('../types/constants', () => ({ getConstants: () => config }));
vi.mock('./urbit', () => ({
  poke: vi.fn(),
  scry: vi.fn(),
  subscribeOnce: vi.fn(),
  subscribe: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  config.NATIVE_BOTS = true;
});

it('does not contact a planet when native bot support is off', async () => {
  config.NATIVE_BOTS = false;
  await expect(getVirtualBotIds()).rejects.toThrow('disabled');
  await expect(getVirtualBotCommands('~a')).rejects.toThrow('disabled');
  await expect(subscribeToVirtualBotCommands('~a', vi.fn())).rejects.toThrow(
    'disabled'
  );
  expect(subscribe).not.toHaveBeenCalled();
  await expect(getVirtualBotProfile('~a')).rejects.toThrow('disabled');
  await expect(getVirtualBots('~owner')).rejects.toThrow('disabled');
  await expect(editBotRoster({ retire: { ship: '~a' } })).rejects.toThrow(
    'disabled'
  );
  await expect(editVirtualBot({ op: 'reset', bot: '~a' })).rejects.toThrow(
    'disabled'
  );
  await expect(getVirtualBotModels('~owner', 'id')).rejects.toThrow('disabled');
  expect(subscribeOnce).not.toHaveBeenCalled();
  expect(scry).not.toHaveBeenCalled();
  expect(poke).not.toHaveBeenCalled();
});

it('keeps owner service policy and workspace approval separate from individual bot grants', async () => {
  const target = { name: 'oauth-github', permission: 'oauth/github/read' };
  const workspace = {
    op: 'service-workspace',
    group: '~zod/project',
    audience: 'revision-one',
    enabled: true,
    allowGuests: false,
    ...target,
  } as const;
  const mode = { op: 'service-mode', mode: 'all', ...target } as const;
  for (const edit of [mode, workspace]) {
    await editVirtualBot(edit);
    expect(poke).toHaveBeenLastCalledWith({
      app: 'harness',
      mark: 'harness-fleet-1',
      json: edit,
    });
  }
});

it('watches only the requested model list and rejects late replies from a different owner or provider', async () => {
  const catalog = {
    owner: '~owner',
    provider: 'openai-device',
    defaultModel: 'nova',
    status: 'ready',
    models: [{ id: 'nova', name: 'Nova' }],
  };
  const signal = new AbortController().signal;
  vi.mocked(subscribeOnce)
    .mockResolvedValueOnce(catalog)
    .mockResolvedValueOnce({ ...catalog, owner: '~old' })
    .mockResolvedValueOnce({ ...catalog, provider: 'openai' });
  await expect(
    getVirtualBotModels('~owner', 'lookup-one', signal)
  ).resolves.toEqual(catalog);
  expect(subscribeOnce).toHaveBeenCalledWith(
    { app: 'harness', path: '/v1/bots/models/lookup-one' },
    20_000,
    undefined,
    { tag: 'getVirtualBotModels', signal }
  );
  await expect(getVirtualBotModels('~owner', 'lookup-two')).rejects.toThrow(
    'account'
  );
  await expect(getVirtualBotModels('~owner', 'lookup-three')).rejects.toThrow(
    'provider'
  );
  expect(poke).not.toHaveBeenCalled();
});

it('separates an API source from a subscription with the same model id', async () => {
  const catalog = {
    owner: '~owner',
    provider: 'openai',
    models: [{ id: 'same' }],
  };
  vi.mocked(subscribeOnce)
    .mockResolvedValueOnce(catalog)
    .mockResolvedValueOnce({ ...catalog, provider: 'openai-device' });
  await expect(
    getVirtualBotModels('~owner', 'choice', undefined, 'openai')
  ).resolves.toEqual(catalog);
  expect(subscribeOnce).toHaveBeenCalledWith(
    { app: 'harness', path: '/v1/bots/models/openai/choice' },
    20_000,
    undefined,
    { tag: 'getVirtualBotModels', signal: undefined }
  );
  await expect(
    getVirtualBotModels('~owner', 'next', undefined, 'openai')
  ).rejects.toThrow('provider');
});

it('mints a provider and model together without forwarding extra fields', async () => {
  const mint = {
    nickname: 'Test',
    avatar: null,
    model: 'org/model:free',
    persona: '',
    harness: 'harness' as const,
  };
  const route = {
    provider: 'openrouter' as const,
    zdr: true,
    secret: 'discard',
  };
  await editBotRoster({ mint }, route);
  expect(poke).toHaveBeenCalledOnce();
  expect(vi.mocked(poke).mock.calls[0][0].json).toEqual({
    mint: {
      ...mint,
      model:
        'harness-1:{"provider":"openrouter","model":"org/model:free","zdr":true}',
    },
  });
});

it('keeps connection setup on the private mark and checks every poll identity', async () => {
  const input = {
    provider: 'anthropic' as const,
    id: 'request',
    secret: 'private',
    url: 'ignore',
  };
  await startBotConnection(input);
  expect(poke).toHaveBeenCalledWith({
    app: 'harness',
    mark: 'harness-fleet-1',
    json: {
      op: 'connect',
      provider: 'anthropic',
      id: 'request',
      secret: 'private',
    },
  });
  const status = {
    owner: '~me',
    id: 'request',
    provider: 'anthropic',
    status: 'authenticating',
  };
  vi.mocked(scry).mockResolvedValueOnce(status);
  await expect(
    getBotConnection('~me', 'anthropic', 'request')
  ).resolves.toEqual(status);
  expect(scry).toHaveBeenCalledWith({
    app: 'harness',
    path: '/v1/bots/connection/anthropic/request',
  });
  for (const change of [
    { provider: 'openai' },
    { owner: '~other' },
    { id: 'different' },
  ]) {
    vi.mocked(scry).mockResolvedValueOnce({ ...status, ...change });
    await expect(
      getBotConnection('~me', 'anthropic', 'request')
    ).rejects.toThrow('connection');
  }
});

it('checks one bot profile without applying private address book overrides', async () => {
  const base = { nickname: { type: 'text', value: 'Scout' } };
  const override = { nickname: { type: 'text', value: 'My alias' } };
  vi.mocked(scry).mockResolvedValueOnce([base, override]);
  await expect(getVirtualBotProfile('~a')).resolves.toEqual(base);
  expect(scry).toHaveBeenCalledOnce();
  expect(scry).toHaveBeenCalledWith({ app: 'contacts', path: '/v1/book/~a' });
});

it('can confirm a bot profile removed from the address book', async () => {
  const base = { nickname: { type: 'text', value: 'Scout' } };
  vi.mocked(scry).mockResolvedValueOnce([{}, {}]).mockResolvedValueOnce(base);
  await expect(getVirtualBotProfile('~a')).resolves.toEqual(base);
  expect(scry).toHaveBeenLastCalledWith({
    app: 'contacts',
    path: '/v1/contact/~a',
  });
});

it('requests only IDs to decide whether a DM is owned', async () => {
  vi.mocked(scry).mockResolvedValueOnce(['~scout']);
  await expect(getVirtualBotIds()).resolves.toEqual(['~scout']);
  expect(scry).toHaveBeenCalledOnce();
  expect(scry).toHaveBeenCalledWith({ app: 'harness', path: '/v1/bots/ids' });
});

it('rejects settings read under a different active identity', async () => {
  vi.mocked(scry).mockResolvedValueOnce({ owner: '~someone' });
  await expect(getVirtualBots('~owner')).rejects.toThrow('another account');
  expect(scry).toHaveBeenCalledWith({ app: 'harness', path: '/v1/bots' });
});

it('fetches one opaque file revision and verifies the bot, owner and revision', async () => {
  const entry = {
    owner: '~zod',
    bot: '~scout',
    id: 'file-123',
    revision: '4',
    body: 'First draft',
  };
  vi.mocked(scry).mockResolvedValue(entry);
  await expect(
    getBotFileRevision('~zod', '~scout', 'file-123', '4')
  ).resolves.toEqual(entry);
  expect(scry).toHaveBeenCalledWith({
    app: 'harness',
    path: '/v1/bots/~scout/files/file-123/4',
  });
  for (const edit of [
    { owner: '~nec' },
    { bot: '~quill' },
    { id: 'file-234' },
    { revision: '2' },
  ]) {
    vi.mocked(scry).mockResolvedValueOnce({ ...entry, ...edit });
    await expect(
      getBotFileRevision('~zod', '~scout', 'file-123', '4')
    ).rejects.toThrow('does not match');
  }
});

it('keeps roster and knowledge actions on their respective native agents', async () => {
  const profile = { profile: { ship: '~scout', edits: { nickname: 'Scout' } } };
  const fact = {
    op: 'global' as const,
    name: 'timezone',
    body: 'UTC',
    revision: '23',
  };
  await editBotRoster(profile);
  await editVirtualBot(fact);
  expect(poke).toHaveBeenNthCalledWith(1, {
    app: 'steward',
    mark: 'steward-roster-action-1',
    json: profile,
  });
  expect(poke).toHaveBeenNthCalledWith(2, {
    app: 'harness',
    mark: 'harness-fleet-1',
    json: fact,
  });
});

it.each(['notes/~zod/work/42', 'file/Research/Brief #1.md', ''])(
  'sends the selected conversation verbatim (%s)',
  async (name) => {
    const edit = { op: 'focus' as const, bot: '~a', name };
    await editVirtualBot(edit);
    expect(poke).toHaveBeenCalledWith({
      app: 'harness',
      mark: 'harness-fleet-1',
      json: edit,
    });
  }
);

it('does not log the memory body if the startup channel identity changes', async () => {
  const client = new Urbit(
    '',
    undefined,
    'groups',
    async (input) =>
      new Response(String(input).endsWith('/~/name') ? '~another' : '')
  );
  client.nodeId = '~owner';
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await expect(
      client.poke({
        app: 'harness',
        mark: 'harness-fleet-1',
        json: {
          op: 'global',
          name: 'setting',
          body: 'owner-only-content',
          revision: '0',
        },
      })
    ).rejects.toThrow('invalid session');
    expect(JSON.stringify(log.mock.calls)).not.toContain('owner-only-content');
  } finally {
    log.mockRestore();
  }
});

it('sends only explicitly approved text and the exact Bucket entry identity', async () => {
  const edit = {
    op: 'preview' as const,
    bot: '~a',
    name: 'buckets/~zod/work/4',
    label: 'brief.md',
    updated: '1712345678',
    body: 'A project brief',
  };
  const viewer = {
    ...edit,
    previewUri: 'never-wire',
    objectKey: 'private',
    token: 'secret',
  };
  await editVirtualBot(viewer);
  expect(poke).toHaveBeenCalledWith({
    app: 'harness',
    mark: 'harness-fleet-1',
    json: edit,
  });
});

it('routes a local run only to this planet and validates its receipt', async () => {
  const lensId = 'virtual-0v3.abcde';
  const row = {
    lensId,
    createdAt: 40,
    conversation: '~nec',
    status: 'failed',
    preview: 'DM',
    ownerListen: false,
  };
  vi.mocked(scry)
    .mockResolvedValueOnce([row])
    .mockResolvedValueOnce({
      schemaVersion: 1,
      lens: { ...row, visibility: 'owner' },
    });
  await expect(getPlanetActivity('~nec')).resolves.toEqual([row]);
  await expect(getPlanetRun('~nec', lensId)).resolves.toMatchObject({
    botShip: '~nec',
    lensId,
    receivedAt: 40,
  });
  expect(scry).toHaveBeenLastCalledWith(
    expect.objectContaining({
      app: 'harness',
      path: '/v1/bots/~nec/activity/0v3.abcde',
    })
  );
  await retryPlanetRun('~nec', lensId);
  expect(vi.mocked(poke).mock.calls[0][0].json).toEqual({
    op: 'retry-run',
    bot: '~nec',
    name: '0v3.abcde',
  });
  vi.mocked(scry).mockResolvedValueOnce({
    schemaVersion: 1,
    lens: { ...row, lensId: 'virtual-0v2', visibility: 'owner' },
  });
  await expect(getPlanetRun('~nec', lensId)).rejects.toThrow('Unexpected');
});
it('does not turn a forged message pointer into a path or a retry', async () => {
  await expect(getPlanetRun('~nec/../../', 'virtual-0v3')).rejects.toThrow(
    'Invalid bot'
  );
  await expect(getPlanetRun('~nec', 'virtual-0v3/..')).rejects.toThrow(
    'Invalid run'
  );
  await expect(retryPlanetRun('~nec', 'virtual-0v/..')).rejects.toThrow(
    'Invalid run'
  );
  config.NATIVE_BOTS = false;
  await expect(getPlanetActivity('~nec')).rejects.toThrow('disabled');
  expect(scry).not.toHaveBeenCalled();
  expect(poke).not.toHaveBeenCalled();
});

it('limits live Lens summaries to the requested audience and bot', async () => {
  const row = {
    botShip: '~nec',
    threadId: '1.234',
    lensId: 'virtual-0v1',
    status: 'running',
    createdAt: 12,
    conversation: 'chat/~zod/test',
    ownerListen: false,
    preview: 'Hello',
  };
  vi.mocked(scry).mockResolvedValueOnce([row]);
  await expect(
    getConversationBotRuns(row.conversation, '1.234')
  ).resolves.toEqual([row]);
  expect(scry).toHaveBeenLastCalledWith({
    app: 'harness',
    path: '/v1/bots/recent/chat/~zod/test/1.234',
  });
  vi.mocked(scry).mockResolvedValueOnce([row]);
  await expect(
    getConversationBotRuns(row.conversation, '1.235')
  ).rejects.toThrow('conversation');
  vi.mocked(scry).mockResolvedValueOnce([{ ...row, conversation: '~wes' }]);
  await expect(getConversationBotRuns('~wes')).rejects.toThrow('conversation');
  expect(scry).toHaveBeenLastCalledWith({
    app: 'harness',
    path: '/v1/bots/recent/dm/~wes/all',
  });
  vi.mocked(scry).mockResolvedValueOnce({
    schemaVersion: 1,
    lens: { ...row, visibility: 'owner' },
  });
  await expect(getPlanetRun('~wet', row.lensId)).rejects.toThrow('Unexpected');
  await expect(getConversationBotRuns('chat/~nec/../name')).rejects.toThrow(
    'chat'
  );
  await expect(getConversationBotRuns('~nec', '../1')).rejects.toThrow(
    'thread'
  );
  expect(scry).toHaveBeenCalledTimes(4);
});

it.each([
  ['queued', false],
  ['assembling', false],
  ['dispatching', false],
  ['tool_running', false],
  ['delivering', false],
  ['completed', true],
  ['no_reply', true],
  ['timed_out', true],
  ['aborted', true],
  ['error', true],
] as const)(
  'keeps the inspector current while %s',
  async (status, complete) => {
    const lensId = 'virtual-0v1';
    vi.mocked(scry).mockResolvedValueOnce({
      schemaVersion: 1,
      lens: {
        botShip: '~nec',
        lensId,
        status,
        visibility: 'owner',
        createdAt: 1,
      },
    });
    await expect(getPlanetRun('~nec', lensId)).resolves.toMatchObject({
      complete,
    });
  }
);

it('isolates a local command list and never returns help text, hints or peer commands', async () => {
  const lists = {
    '~a': [
      {
        name: 'stop',
        ownerOnly: true,
        description: 'private',
        hint: 'ignore me',
      },
    ],
    '~b': [{ name: 'work', ownerOnly: true }],
    '~c': [],
  };
  vi.mocked(scry).mockResolvedValue(lists);
  await expect(getVirtualBotCommands('~a')).resolves.toEqual(['stop']);
  expect(scry).toHaveBeenCalledWith({ app: 'steward', path: '/v1/commands' });
  await expect(getVirtualBotCommands('~c')).resolves.toEqual([]);
  await expect(getVirtualBotCommands('~d')).resolves.toBeNull();
});

it('does not offer commands from malformed or non-owner projections', async () => {
  const one = { name: 'help', ownerOnly: true };
  for (const invalid of [
    [one, one],
    [{ ...one, name: 'help\n/send' }],
    [{ name: 'help' }],
    [null],
    Array(65).fill(one),
    { name: 'help' },
  ]) {
    vi.mocked(scry).mockResolvedValueOnce({ '~a': invalid });
    await expect(getVirtualBotCommands('~a')).resolves.toEqual([]);
  }
});

it('uses local facts only to invalidate the correct moon and refresh after reconnect', async () => {
  const refresh = vi.fn();
  vi.mocked(subscribe).mockResolvedValue(7);
  await expect(subscribeToVirtualBotCommands('~a', refresh)).resolves.toBe(7);
  const [route, fire, , options] = vi.mocked(subscribe).mock.calls[0];
  expect(route).toEqual({ app: 'steward', path: '/v1/commands/lists' });
  fire({ set: { ship: '~b' } });
  fire({ gone: { ship: '~b' } });
  expect(refresh).not.toHaveBeenCalled();
  fire({ set: { ship: '~a' } });
  fire({ gone: { ship: '~a' } });
  options?.onQuit?.();
  expect(refresh).toHaveBeenCalledTimes(3);
});
