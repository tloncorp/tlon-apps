import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  applyBotSettingsChange,
  BotMemoryConflict,
  BotUpdatePending,
  mintedBot,
  loadPlanetRun,
  loadBotFileRevision,
  loadVirtualBotModels,
  startVirtualBotConnection,
  checkVirtualBotConnection,
  useVirtualBotIds,
} from './virtualBots';

vi.mock('@tloncorp/api', () => ({
  getCurrentUserId: vi.fn(),
  getClientGeneration: vi.fn(),
  supportsVirtualBots: vi.fn(),
  getVirtualBotIds: vi.fn(),
  getVirtualBots: vi.fn(),
  getPlanetRun: vi.fn(),
  getVirtualBotModels: vi.fn(),
  startBotConnection: vi.fn(),
  getBotConnection: vi.fn(),
  getVirtualBotProfile: vi.fn(),
  getBotFileRevision: vi.fn(),
  editVirtualBot: vi.fn(),
  editBotRoster: vi.fn(),
}));

it('discards a model catalog after logout and uses separate watch IDs for new requests', async () => {
  vi.mocked(api.getCurrentUserId).mockReturnValue('~owner');
  vi.mocked(api.getClientGeneration).mockReturnValue(1);
  const catalog: api.VirtualBotCatalog = {
    owner: '~owner',
    provider: 'openai-device',
    defaultModel: 'nova',
    status: 'ready',
    models: [{ id: 'nova' }],
  };
  const lookup = vi.mocked(api.getVirtualBotModels);
  lookup.mockResolvedValueOnce(catalog).mockImplementationOnce(async () => {
    vi.mocked(api.getClientGeneration).mockReturnValue(2);
    return catalog;
  });
  const signal = new AbortController().signal;
  await expect(loadVirtualBotModels('~owner', 1, signal)).resolves.toEqual(
    catalog
  );
  await expect(loadVirtualBotModels('~owner', 1)).rejects.toThrow(
    'Account changed'
  );
  await expect(loadVirtualBotModels('~owner', 1)).rejects.toThrow(
    'Account changed'
  );
  expect(lookup).toHaveBeenCalledTimes(2);
  expect(lookup.mock.calls[0][2]).toBe(signal);
  expect(lookup.mock.calls[0][1]).not.toBe(lookup.mock.calls[1][1]);
});

it('drops file history if the selected account changes while the request is in flight', async () => {
  vi.mocked(api.getCurrentUserId).mockReturnValue('~owner');
  vi.mocked(api.getClientGeneration).mockReturnValue(1);
  vi.mocked(api.getBotFileRevision).mockImplementationOnce(async () => {
    vi.mocked(api.getClientGeneration).mockReturnValue(2);
    return {
      owner: '~owner',
      bot: '~scout',
      id: 'file-1',
      revision: '2',
      body: 'text',
      at: '~2026.12.1',
      author: '~owner',
    };
  });
  await expect(
    loadBotFileRevision('~owner', '~scout', 'file-1', '2')
  ).rejects.toThrow('Account changed');
});

const bot = (id: string, nickname: string): api.VirtualBot => ({
  id,
  nickname,
  model: 'test',
  prompts: {},
  memory: [],
  tools: ['calculate'],
  grants: [],
  files: {},
  skills: {},
  tasks: [],
  sessions: [],
  policy: 'ask',
});
const before: api.VirtualBots = {
  owner: '~owner',
  global: [],
  bots: [bot('~a', 'Scout'), bot('~b', 'Quill')],
  sources: [],
};
const generation = 3;
const globalEdit = {
  op: 'global' as const,
  name: 'timezone',
  body: 'America/New_York',
  revision: '0',
};
const mint = {
  mint: {
    nickname: 'Scout',
    harness: 'harness' as const,
    model: 'test',
    avatar: null,
    persona: '',
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.getCurrentUserId).mockReturnValue(before.owner);
  vi.mocked(api.getClientGeneration).mockReturnValue(generation);
  vi.mocked(api.getVirtualBots).mockResolvedValue(before);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('native bot owner controls', () => {
  it('rechecks only the active IDs when returning to a mounted profile', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.useFakeTimers();
    vi.mocked(api.supportsVirtualBots).mockReturnValue(true);
    vi.mocked(api.getVirtualBotIds)
      .mockResolvedValueOnce(['~scout', '~jim'])
      .mockResolvedValueOnce(['~scout', '~quill']);
    const client = new QueryClient();
    let current: string[] | undefined;
    function Profile({ focused }: { focused: boolean }) {
      const ids = useVirtualBotIds(before.owner, true, focused);
      React.useEffect(() => {
        current = ids;
      }, [ids]);
      return null;
    }
    const view = (focused: boolean) =>
      React.createElement(
        QueryClientProvider,
        { client },
        React.createElement(Profile, { focused })
      );
    const flushQueryUpdates = () =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
    let screen!: ReactTestRenderer;
    try {
      await act(async () => {
        screen = create(view(true));
      });
      await flushQueryUpdates();
      expect(current).toEqual(['~scout', '~jim']);
      await act(async () => screen.update(view(false)));
      expect(current).toEqual(['~scout', '~jim']);
      expect(api.getVirtualBotIds).toHaveBeenCalledTimes(1);
      await act(async () => screen.update(view(true)));
      await flushQueryUpdates();
      expect(current).toEqual(['~scout', '~quill']);
      expect(api.getVirtualBotIds).toHaveBeenCalledTimes(2);
      expect(api.getVirtualBots).not.toHaveBeenCalled();
    } finally {
      act(() => screen?.unmount());
      client.clear();
      vi.unstubAllGlobals();
    }
  });

  it('sends only the login reference back to the UI and stops polling on logout', async () => {
    const flow = await startVirtualBotConnection(
      before.owner,
      generation,
      'openrouter',
      'private'
    );
    expect(Object.keys(flow).sort()).toEqual([
      'generation',
      'id',
      'owner',
      'provider',
    ]);
    expect(api.startBotConnection).toHaveBeenCalledWith({
      id: flow.id,
      provider: 'openrouter',
      secret: 'private',
    });
    vi.mocked(api.getClientGeneration).mockReturnValue(generation + 1);
    await expect(checkVirtualBotConnection(flow)).rejects.toThrow(
      'Account changed'
    );
    expect(api.getBotConnection).not.toHaveBeenCalled();
  });

  it('does not confirm a model saved on the wrong provider or with changed privacy', async () => {
    const edit = {
      op: 'route' as const,
      bot: '~a',
      provider: 'openrouter' as const,
      body: 'test',
      zdr: true,
      revision: 'v1',
    };
    await expect(
      applyBotSettingsChange(before, generation, edit)
    ).rejects.toThrow('Unconfirmed');
    const wrong = { ...before.bots[0], provider: edit.provider, zdr: false };
    vi.mocked(api.getVirtualBots).mockResolvedValueOnce({
      ...before,
      bots: [wrong],
    });
    await expect(
      applyBotSettingsChange(before, generation, edit)
    ).rejects.toThrow('Unconfirmed');
    const saved = {
      ...before,
      bots: [{ ...wrong, zdr: true }, before.bots[1]],
    };
    vi.mocked(api.getVirtualBots).mockResolvedValueOnce(saved);
    await expect(
      applyBotSettingsChange(before, generation, edit)
    ).resolves.toEqual(saved);
  });

  it('requires the current connection and confirms access for the selected moon only', async () => {
    const service = {
      id: 'oauth-calendar',
      name: 'Calendar',
      permission: 'oauth/calendar/read',
      enabled: false,
    };
    const edit = {
      op: 'connector' as const,
      bot: '~a',
      name: service.id,
      permission: service.permission,
      enabled: true,
    };
    const state = (selected: boolean, other: boolean) => ({
      ...before,
      services: [service],
      bots: before.bots.map((bot, i) => ({
        ...bot,
        connectors: [{ ...service, enabled: i === 0 ? selected : other }],
      })),
    });
    const initial = state(false, false);
    await expect(
      applyBotSettingsChange(initial, generation, {
        ...edit,
        permission: 'stale',
      })
    ).rejects.toThrow('Connection changed');
    expect(api.editVirtualBot).not.toHaveBeenCalled();
    vi.mocked(api.getVirtualBots).mockResolvedValueOnce(state(false, true));
    await expect(
      applyBotSettingsChange(initial, generation, edit)
    ).rejects.toThrow('Unconfirmed');
    vi.mocked(api.getVirtualBots).mockResolvedValueOnce(state(true, false));
    await expect(
      applyBotSettingsChange(initial, generation, edit)
    ).resolves.toEqual(state(true, false));
    expect(api.editVirtualBot).toHaveBeenLastCalledWith(edit);
  });

  const github = {
    id: 'oauth-github',
    name: 'GitHub',
    permission: 'oauth/github/current',
    enabled: false,
  };
  const project = {
    id: '~owner/project',
    title: 'Project',
    audience: 'members-1',
    others: ['~guest'],
  };
  const current: api.VirtualBots = {
    ...before,
    serviceWorkspaces: [project],
    services: [{ ...github, mode: 'selected', workspaces: [] }],
    bots: before.bots.map((row) => ({ ...row, connectors: [github] })),
  };
  const connection = { name: github.id, permission: github.permission };
  it('checks the saved mode and each effective grant when switching to all bots', async () => {
    const edit = { op: 'service-mode', ...connection, mode: 'all' } as const;
    const partial: api.VirtualBots = {
      ...current,
      services: [{ ...github, mode: 'all', workspaces: [] }],
    };
    const all = {
      ...partial,
      bots: current.bots.map((row) => ({
        ...row,
        connectors: [{ ...github, enabled: true }],
      })),
    };
    await expect(
      applyBotSettingsChange(before, generation, edit)
    ).rejects.toThrow('Connection');
    expect(api.editVirtualBot).not.toHaveBeenCalled();
    vi.mocked(api.getVirtualBots)
      .mockResolvedValueOnce(partial)
      .mockResolvedValueOnce(all);
    await expect(
      applyBotSettingsChange(current, generation, edit)
    ).rejects.toThrow('Unconfirmed');
    await expect(
      applyBotSettingsChange(current, generation, edit)
    ).resolves.toEqual(all);
    await applyBotSettingsChange(all, generation, edit);
    expect(api.editVirtualBot).toHaveBeenCalledTimes(2);
  });

  it('binds workspace access to the exact account and audience confirmed by the owner', async () => {
    const edit = {
      op: 'service-workspace',
      ...connection,
      group: project.id,
      audience: project.audience,
      enabled: true,
      allowGuests: true,
    } as const;
    for (const stale of [
      { ...edit, permission: 'old-account' },
      { ...edit, audience: 'old-audience' },
      { ...edit, allowGuests: false },
      { ...edit, group: '~guest/elsewhere' },
    ]) {
      await expect(
        applyBotSettingsChange(current, generation, stale)
      ).rejects.toThrow('Connection');
    }
    expect(api.editVirtualBot).not.toHaveBeenCalled();
    const enabled: api.VirtualBots = {
      ...current,
      services: [{ ...github, mode: 'selected', workspaces: [project.id] }],
    };
    vi.mocked(api.getVirtualBots)
      .mockResolvedValueOnce({
        ...enabled,
        serviceWorkspaces: [{ ...project, audience: 'members-2' }],
      })
      .mockResolvedValueOnce(enabled)
      .mockResolvedValueOnce(current);
    await expect(
      applyBotSettingsChange(current, generation, edit)
    ).rejects.toThrow('Unconfirmed');
    await expect(
      applyBotSettingsChange(current, generation, edit)
    ).resolves.toEqual(enabled);
    await expect(
      applyBotSettingsChange(enabled, generation, {
        ...edit,
        enabled: false,
        allowGuests: false,
      })
    ).resolves.toEqual(current);
  });

  it('only mints on a connected provider and verifies the saved route', async () => {
    const route = { provider: 'xai-device' as const, zdr: false };
    await expect(
      applyBotSettingsChange(before, generation, { ...mint, route })
    ).rejects.toThrow('Connect');
    expect(api.editBotRoster).not.toHaveBeenCalled();
    const initial = {
      ...before,
      providers: [{ id: route.provider, connected: true }],
    };
    const result = {
      ...initial,
      bots: [...initial.bots, { ...bot('~c', 'Scout'), ...route }],
    };
    vi.mocked(api.getVirtualBots).mockResolvedValueOnce(result);
    await expect(
      applyBotSettingsChange(initial, generation, { ...mint, route })
    ).resolves.toEqual(result);
    expect(api.editBotRoster).toHaveBeenCalledWith(mint, route);
  });
  it('sends an owner write with no bot id and only accepts a matching fact', async () => {
    const updated = {
      ...before,
      global: [
        { ...globalEdit, revision: '1', source: 'settings', at: '~2026.1.1' },
      ],
    };
    vi.mocked(api.getVirtualBots).mockResolvedValue(updated);
    await expect(
      applyBotSettingsChange(before, generation, globalEdit)
    ).resolves.toBe(updated);
    expect(api.editVirtualBot).toHaveBeenCalledWith(globalEdit);
    expect(api.editVirtualBot).toHaveBeenCalledTimes(1);
    expect(api.editBotRoster).not.toHaveBeenCalled();
  });

  it('does not mistake a fact on another bot for a successful save', async () => {
    const quill = {
      ...before.bots[1],
      memory: [
        { ...globalEdit, revision: '2', source: 'self', at: '~2026.1.1' },
      ],
    };
    vi.mocked(api.getVirtualBots).mockResolvedValue({
      ...before,
      bots: [before.bots[0], quill],
    });
    await expect(
      applyBotSettingsChange(before, generation, {
        ...globalEdit,
        op: 'memory',
        bot: '~a',
      })
    ).rejects.toBeInstanceOf(BotMemoryConflict);
  });

  it('never reports a tool edit if the target still has access', async () => {
    await expect(
      applyBotSettingsChange(before, generation, {
        op: 'tool',
        bot: '~a',
        name: 'calculate',
        enabled: false,
      })
    ).rejects.toThrow('Unconfirmed');
  });

  it('does not guess an identity across accounts or simultaneous same-name mints', () => {
    const created = bot('~c', 'Scout');
    const after = { ...before, bots: [...before.bots, created] };
    expect(
      mintedBot(before, { ...after, owner: '~other' }, 'Scout')
    ).toBeUndefined();
    expect(
      mintedBot(
        before,
        { ...after, bots: [...after.bots, bot('~d', 'Scout')] },
        'Scout'
      )
    ).toBeUndefined();
  });

  it('sends a mint once and identifies a new moon even if the nickname is reused', async () => {
    vi.useFakeTimers();
    const created = bot('~c', 'Scout');
    const after = { ...before, bots: [...before.bots, created] };
    vi.mocked(api.getVirtualBots)
      .mockResolvedValueOnce(before)
      .mockResolvedValueOnce(after);
    const result = applyBotSettingsChange(before, generation, mint);
    await vi.runAllTimersAsync();
    expect(mintedBot(before, await result, 'Scout')).toBe(created);
    expect(api.editBotRoster).toHaveBeenCalledOnce();
    expect(api.editBotRoster).toHaveBeenCalledWith(mint);
    expect(api.getVirtualBots).toHaveBeenCalledTimes(2);
  });

  it('waits for both the edited bio and a cleared avatar without repeating the profile change', async () => {
    vi.useFakeTimers();
    const edit = {
      profile: { ship: '~a', edits: { bio: 'Research', avatar: null } },
    };
    const bio = { type: 'text' as const, value: 'Research' };
    vi.mocked(api.getVirtualBotProfile)
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        bio,
        avatar: { type: 'look', value: 'old.png' },
      })
      .mockResolvedValueOnce({ bio });
    const result = applyBotSettingsChange(before, generation, edit);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toBe(before);
    expect(api.editBotRoster).toHaveBeenCalledOnce();
    expect(api.editBotRoster).toHaveBeenCalledWith(edit);
    expect(api.getVirtualBotProfile).toHaveBeenCalledTimes(3);
    expect(api.getVirtualBotProfile).toHaveBeenCalledWith('~a');
  });

  it('does not mistake a current roster for a confirmed profile change', async () => {
    vi.useFakeTimers();
    vi.mocked(api.getVirtualBotProfile).mockResolvedValue({
      nickname: { type: 'text', value: 'Old' },
    });
    const result = expect(
      applyBotSettingsChange(before, generation, {
        profile: { ship: '~a', edits: { nickname: 'Scout' } },
      })
    ).rejects.toBeInstanceOf(BotUpdatePending);
    await vi.runAllTimersAsync();
    await result;
    expect(api.editBotRoster).toHaveBeenCalledOnce();
  });

  it('drops a profile read completed after switching accounts', async () => {
    vi.mocked(api.getVirtualBotProfile).mockImplementationOnce(async () => {
      vi.mocked(api.getClientGeneration).mockReturnValue(generation + 1);
      return {};
    });
    await expect(
      applyBotSettingsChange(before, generation, {
        profile: { ship: '~a', edits: { bio: null } },
      })
    ).rejects.toThrow('Account changed');
    expect(api.editBotRoster).toHaveBeenCalledOnce();
  });

  it('times out an unconfirmed retirement without replaying it', async () => {
    vi.useFakeTimers();
    const result = expect(
      applyBotSettingsChange(before, generation, {
        retire: { ship: '~a' },
      })
    ).rejects.toBeInstanceOf(BotUpdatePending);
    await vi.runAllTimersAsync();
    await result;
    expect(api.editBotRoster).toHaveBeenCalledOnce();
  });

  it('refuses a stale account before touching the planet', async () => {
    vi.mocked(api.getCurrentUserId).mockReturnValue('~someone');
    await expect(
      applyBotSettingsChange(before, generation, globalEdit)
    ).rejects.toThrow('Account changed');
    expect(api.editVirtualBot).not.toHaveBeenCalled();
    expect(api.getVirtualBots).not.toHaveBeenCalled();
  });

  it('discards a read completed after account change', async () => {
    vi.mocked(api.getVirtualBots).mockImplementation(async () => {
      vi.mocked(api.getClientGeneration).mockReturnValue(generation + 1);
      return before;
    });
    await expect(
      applyBotSettingsChange(before, generation, mint)
    ).rejects.toThrow('Account changed');
    expect(api.getVirtualBots).toHaveBeenCalledOnce();
  });
});

describe('bot conversation selection', () => {
  const scout: api.VirtualBot = {
    ...before.bots[0],
    tools: ['files', 'projects'],
    grants: ['notes/~zod/work/42'],
    files: { 'Research/Brief #1.md': 'text' },
  };
  const snapshot = { ...before, bots: [scout, before.bots[1]] };

  it.each(['notes/~zod/work/42', 'file/Research/Brief #1.md'])(
    'confirms an exact target on the selected bot only (%s)',
    async (name) => {
      const edit = { op: 'focus' as const, bot: scout.id, name };
      const after = {
        ...snapshot,
        bots: [{ ...scout, focus: name }, before.bots[1]],
      };
      vi.mocked(api.getVirtualBots)
        .mockResolvedValueOnce({
          ...snapshot,
          bots: [scout, { ...before.bots[1], focus: name }],
        })
        .mockResolvedValueOnce(after);
      await expect(
        applyBotSettingsChange(snapshot, generation, edit)
      ).rejects.toThrow('Unconfirmed');
      await expect(
        applyBotSettingsChange(snapshot, generation, edit)
      ).resolves.toBe(after);
      expect(api.editVirtualBot).toHaveBeenCalledWith(edit);
    }
  );

  it.each([
    'notes/~zod/work',
    'notes/~zod/work/43',
    'file/constructor',
    'file/research/Brief #1.md',
  ])('never sends an unavailable or broader target (%s)', async (name) => {
    await expect(
      applyBotSettingsChange(snapshot, generation, {
        op: 'focus',
        bot: scout.id,
        name,
      })
    ).rejects.toThrow('unavailable');
    expect(api.editVirtualBot).not.toHaveBeenCalled();
  });

  it('blocks disabled tools but still allows returning to the main DM', async () => {
    const focus = scout.grants[0];
    const restricted = { ...snapshot, bots: [{ ...scout, tools: [], focus }] };
    const edit = { op: 'focus' as const, bot: scout.id, name: focus };
    await expect(
      applyBotSettingsChange(restricted, generation, edit)
    ).rejects.toThrow('unavailable');
    expect(api.editVirtualBot).not.toHaveBeenCalled();
    await expect(
      applyBotSettingsChange(restricted, generation, { ...edit, name: '' })
    ).resolves.toBe(before);
    expect(api.editVirtualBot).toHaveBeenCalledWith({ ...edit, name: '' });
  });

  it('rejects a switch if the target becomes inaccessible while saving', async () => {
    const name = scout.grants[0];
    vi.mocked(api.getVirtualBots).mockResolvedValueOnce({
      ...snapshot,
      bots: [{ ...scout, focus: name, grants: [] }],
    });
    await expect(
      applyBotSettingsChange(snapshot, generation, {
        op: 'focus',
        bot: scout.id,
        name,
      })
    ).rejects.toThrow('Unconfirmed');
  });
});

describe('approved Bucket previews', () => {
  const name = 'buckets/~zod/work/4';
  const edit = {
    op: 'preview' as const,
    bot: '~a',
    name,
    label: 'brief.md',
    updated: '1712345678',
    body: 'A project brief',
  };
  const scout: api.VirtualBot = {
    ...before.bots[0],
    tools: ['projects'],
    grants: [name],
  };
  const context = { ...before, bots: [scout] };

  it('requires an explicit item grant, even if the whole Bucket is authorized', async () => {
    for (const grants of [[], ['buckets/~zod/work'], ['buckets/~zod/work/5']]) {
      await expect(
        applyBotSettingsChange(
          { ...before, bots: [{ ...scout, grants }] },
          generation,
          edit
        )
      ).rejects.toThrow('unavailable');
    }
    expect(api.editVirtualBot).not.toHaveBeenCalled();
  });

  it('checks that both preview and conversation were accepted', async () => {
    const switched = { ...scout, focus: name };
    vi.mocked(api.getVirtualBots).mockResolvedValueOnce({
      ...context,
      bots: [switched],
    });
    await expect(
      applyBotSettingsChange(context, generation, edit)
    ).rejects.toThrow();
    const after = {
      ...context,
      bots: [{ ...switched, previewGrants: [name] }],
    };
    vi.mocked(api.getVirtualBots).mockResolvedValueOnce(after);
    await expect(
      applyBotSettingsChange(context, generation, edit)
    ).resolves.toEqual(after);
  });
});

describe('workspace changes', () => {
  const rules = { create: true, accept: false, role: 'Review', brief: 'Draft' };
  const coordination: api.BotCoordination = {
    ...rules,
    used: false,
    channels: [],
    pending: [],
  };
  const group = '~owner/team-one';
  const id = 'chat/' + group;
  const seat: api.BotParticipation = {
    id,
    group,
    mode: 'mentions',
    guests: false,
    since: '~2026.12.18',
  };
  const paired = {
    ...before,
    bots: before.bots.map((bot) => ({
      ...bot,
      coordination: { ...coordination, channels: [seat] },
    })),
  };
  const create = {
    op: 'workspace',
    bot: '~a',
    name: '~b',
    key: 'team-one',
    title: 'My project',
    body: 'Help with this.',
  } as const;

  it('waits for both live seats, re-reading without sending a second create', async () => {
    vi.useFakeTimers();
    vi.mocked(api.getVirtualBots)
      .mockResolvedValueOnce({
        ...paired,
        bots: [paired.bots[0], before.bots[1]],
      })
      .mockResolvedValueOnce(paired);
    const result = applyBotSettingsChange(before, generation, create);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toBe(paired);
    expect(api.editVirtualBot).toHaveBeenCalledTimes(1);
    expect(api.getVirtualBots).toHaveBeenCalledTimes(2);
  });
  it('rejects a guest toggle if only the other bot changed', async () => {
    vi.mocked(api.getVirtualBots).mockResolvedValue({
      ...paired,
      bots: [
        paired.bots[0],
        {
          ...paired.bots[1],
          coordination: {
            ...coordination,
            channels: [{ ...seat, guests: true }],
          },
        },
      ],
    });
    await expect(
      applyBotSettingsChange(before, generation, {
        op: 'participate',
        bot: '~a',
        name: id,
        mode: 'mentions',
        guests: true,
      })
    ).rejects.toThrow('Unconfirmed');
  });
  it('confirms a grant only when all public fields match', async () => {
    vi.mocked(api.getVirtualBots).mockResolvedValue(paired);
    await expect(
      applyBotSettingsChange(before, generation, {
        op: 'coordination',
        bot: '~a',
        ...rules,
      })
    ).resolves.toBe(paired);
    await expect(
      applyBotSettingsChange(before, generation, {
        op: 'coordination',
        bot: '~a',
        ...rules,
        brief: 'Different',
      })
    ).rejects.toThrow('Unconfirmed');
  });
  it('does not confirm a standing grant against another chat', async () => {
    const changed = { ...coordination, brief: '', project: id };
    const target = {
      ...before,
      bots: [{ ...before.bots[0], coordination: changed }],
    };
    vi.mocked(api.getVirtualBots).mockResolvedValue(target);
    const edit = {
      op: 'coordination' as const,
      bot: before.bots[0].id,
      ...rules,
      brief: '',
      project: id,
    };
    await expect(
      applyBotSettingsChange(before, generation, {
        ...edit,
        project: 'chat/~owner/other',
      })
    ).rejects.toThrow('Unconfirmed');
    await expect(
      applyBotSettingsChange(before, generation, edit)
    ).resolves.toBe(target);
  });
  it('never accepts a stale chat as a grant to a different workspace', async () => {
    vi.mocked(api.getVirtualBots).mockResolvedValue(paired);
    await expect(
      applyBotSettingsChange(before, generation, {
        op: 'participate',
        bot: '~a',
        name: id + '2',
        mode: 'mentions',
        guests: false,
      })
    ).rejects.toThrow('Unconfirmed');
  });
});

it('rejects stale task changes before poking and checks results on the chosen moon', async () => {
  const task = { id: '0v1', label: 'Watch', state: 'active', revision: 'r' };
  const snapshot = {
    ...before,
    bots: before.bots.map((b) => ({ ...b, tasks: [task] })),
  };
  const edit = { op: 'pause' as const, bot: '~a', name: '0v1', revision: 'r' };
  await expect(
    applyBotSettingsChange(snapshot, generation, { ...edit, revision: 'older' })
  ).rejects.toThrow('Task changed');
  expect(api.editVirtualBot).not.toHaveBeenCalled();
  const paused = { ...task, state: 'paused', revision: 'next' };
  vi.mocked(api.getVirtualBots).mockResolvedValueOnce({
    ...snapshot,
    bots: [snapshot.bots[0], { ...snapshot.bots[1], tasks: [paused] }],
  });
  await expect(
    applyBotSettingsChange(snapshot, generation, edit)
  ).rejects.toThrow('Unconfirmed');
  const right = {
    ...snapshot,
    bots: [{ ...snapshot.bots[0], tasks: [paused] }, snapshot.bots[1]],
  };
  vi.mocked(api.getVirtualBots).mockResolvedValueOnce(right);
  await expect(
    applyBotSettingsChange(snapshot, generation, edit)
  ).resolves.toEqual(right);
});

it('requires an exact schedule destination before writing or confirming a room task', async () => {
  const workspace = {
    id: 'chat/~owner/weekly',
    since: '~2026.12.17',
    threadId: '123',
  };
  const task = {
    id: '0v1',
    label: 'For this thread',
    state: 'active',
    revision: 'r',
    workspace,
  };
  const snapshot = { ...before, bots: [{ ...before.bots[0], tasks: [task] }] };
  const pause = {
    op: 'pause' as const,
    bot: '~a',
    name: task.id,
    revision: 'r',
  };
  await expect(
    applyBotSettingsChange(snapshot, generation, pause)
  ).rejects.toThrow('Task changed');
  await expect(
    applyBotSettingsChange(snapshot, generation, {
      ...pause,
      workspace: { ...workspace, threadId: '124' },
    })
  ).rejects.toThrow('Task changed');
  await expect(
    applyBotSettingsChange(snapshot, generation, {
      ...pause,
      workspace,
      op: 'resume',
    })
  ).rejects.toThrow('Workspace access changed');
  expect(api.editVirtualBot).not.toHaveBeenCalled();
  const paused = {
    ...task,
    state: 'paused',
    revision: 'next',
    workspace: undefined,
  };
  vi.mocked(api.getVirtualBots).mockResolvedValueOnce({
    ...before,
    bots: [{ ...before.bots[0], tasks: [paused] }],
  });
  await expect(
    applyBotSettingsChange(snapshot, generation, { ...pause, workspace })
  ).rejects.toThrow('Unconfirmed');
  expect(api.editVirtualBot).toHaveBeenCalledTimes(1);
});
it('drops an outstanding private run when the owner context changes', async () => {
  vi.mocked(api.getPlanetRun).mockImplementationOnce(async () => {
    vi.mocked(api.getClientGeneration).mockReturnValue(generation + 1);
    return {
      botShip: '~nec',
      lensId: 'virtual-0v1',
      receivedAt: 1,
      complete: true,
      payload: {
        schemaVersion: 1,
        lens: {
          lensId: 'virtual-0v1',
          visibility: 'owner',
          status: 'completed',
          createdAt: 1,
        },
      },
    };
  });
  await expect(loadPlanetRun('~nec', 'virtual-0v1')).rejects.toThrow(
    'Account changed'
  );
});
