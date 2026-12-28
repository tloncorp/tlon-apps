import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  SettingsRowModel,
  SettingsSectionModel,
} from '../../ui/components/SettingsList';
import {
  Passthrough,
  setupReactTestEnvironment,
} from '../../test/sheetTestUtils';

import { BotModelSheet } from './BotModelSheet';

const mocks = vi.hoisted(() => ({
  platform: 'ios',
  ownBot: { botId: '~bus', hasBot: true, hasHostedBot: true },
  sections: [] as SettingsSectionModel[],
  offer: null as unknown,
  listings: {} as Record<string, unknown>,
  hostingFetches: [] as string[],
  navigateToBotSettings: vi.fn(),
  openExternalBotSettings: vi.fn(),
  names: [] as [string, string][],
  writeNames: vi.fn(),
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mocks.platform;
    },
  },
  useWindowDimensions: () => ({ height: 800 }),
}));
vi.mock('tamagui', () => ({ XStack: Passthrough }));
vi.mock('@tloncorp/api', () => ({
  preSig: (ship: string) => (ship.startsWith('~') ? ship : `~${ship}`),
  getBotModelProviders: async () => mocks.offer,
  getBotModelListing: async ({ provider }: { provider: string }) =>
    mocks.listings[provider],
  BotModelReadError: class extends Error {},
}));
vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackError: vi.fn() }),
}));
vi.mock('@tloncorp/shared/db', () => ({
  botModelNames: {
    config: { key: 'botModelNames' },
    getValue: async () => mocks.names,
    setValue: mocks.writeNames,
  },
}));
vi.mock('@tloncorp/shared/store', () => ({
  useOwnBot: () => mocks.ownBot,
  useDeskSupportsBotModels: () => true,
}));
vi.mock('../../hooks/useCurrentUser', () => ({
  useCurrentUserId: () => '~zod',
}));
vi.mock('../../navigation/utils', () => ({
  useRootNavigation: () => ({
    navigateToBotSettings: mocks.navigateToBotSettings,
  }),
}));
vi.mock('../../utils/botSettings', () => ({
  openExternalBotSettings: mocks.openExternalBotSettings,
}));
vi.mock('../../ui/components/ActionSheet', () => ({
  ActionSheet: Object.assign(Passthrough, { SimpleHeader: () => null }),
}));
vi.mock('../../ui/components/ForwardChannelSelector', () => ({
  SEARCH_INPUT_PROPS: {},
}));
vi.mock('../../ui/components/SearchBar', () => ({ SearchBar: () => null }));
vi.mock('../../ui/components/SettingsList', () => ({
  SETTINGS_LIST_COLUMN_WIDTH: 600,
  SettingsList: ({ sections }: { sections: SettingsSectionModel[] }) => {
    mocks.sections = sections;
    return null;
  },
}));
// Hosting's query definitions, as Bot settings reads them. Any read the
// sheet starts is a request to Hosting.
vi.mock('../settings/bot/useBotSettingsData', () => {
  const hosting = (name: string) => () => {
    mocks.hostingFetches.push(name);
    throw new Error(`the chat sheet asked Hosting for ${name}`);
  };
  return {
    useBotSettingsIds: () => ({ hostingUserId: 'user-1', ship: 'zod' }),
    openRouterRecommendedModelsQuery: (id: string) => ({
      queryKey: ['tlonbot', 'openrouter-recommended-models', id],
      queryFn: hosting('recommended models'),
    }),
    openRouterZdrEndpointsQuery: (id: string) => ({
      queryKey: ['tlonbot', 'openrouter-zdr-endpoints', id],
      queryFn: hosting('zdr endpoints'),
    }),
  };
});

setupReactTestEnvironment();

const D = { provider: 'anthropic', model: 'prime-default' };
const model = {
  bot: '~bus',
  address: 'dm/~zod',
  pinned: null,
  current: D,
  default: D,
  change: vi.fn(),
};
const change = {
  changing: null,
  status: null,
  onSelect: vi.fn(),
  clearStatus: vi.fn(),
};

let queryClient: QueryClient;
let renderer: ReactTestRenderer | null = null;

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
}

async function open(onClose = vi.fn()) {
  act(() => {
    renderer = create(
      <QueryClientProvider client={queryClient}>
        <BotModelSheet model={model} change={change} onClose={onClose} />
      </QueryClientProvider>
    );
  });
  await settle();
}

const rows = () => mocks.sections.flatMap((section) => section.rows);
const row = (key: string) =>
  rows().find((candidate) => candidate.key === key) as SettingsRowModel;
const titles = () => rows().map((candidate) => candidate.title);
// A press as the list draws it: a disabled row has none.
const press = (candidate: SettingsRowModel) => {
  if (!candidate.disabled) candidate.onPress?.();
};

async function openWith(
  sheetModel: Parameters<typeof BotModelSheet>[0]['model'],
  onSelect = vi.fn()
) {
  act(() => {
    renderer = create(
      <QueryClientProvider client={queryClient}>
        <BotModelSheet
          model={sheetModel}
          change={{ ...change, onSelect }}
          onClose={vi.fn()}
        />
      </QueryClientProvider>
    );
  });
  await settle();
  return onSelect;
}

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  mocks.platform = 'ios';
  mocks.ownBot = { botId: '~bus', hasBot: true, hasHostedBot: true };
  mocks.sections = [];
  mocks.hostingFetches = [];
  mocks.offer = { type: 'providers', providers: ['openrouter'], zdr: false };
  mocks.listings = {
    openrouter: {
      type: 'models',
      provider: 'openrouter',
      models: [
        { id: 'vendor/model-a', name: 'Model A', price: null },
        { id: 'vendor/model-b', name: 'Model B', price: null },
      ],
      partial: false,
      zdr: false,
    },
  };
  mocks.navigateToBotSettings.mockReset();
  mocks.openExternalBotSettings.mockReset();
  mocks.names = [];
  mocks.writeNames.mockReset();
  mocks.writeNames.mockImplementation(
    async (
      next:
        | [string, string][]
        | ((current: [string, string][]) => [string, string][])
    ) => {
      mocks.names = typeof next === 'function' ? next(mocks.names) : next;
    }
  );
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
  queryClient.clear();
});

describe('BotModelSheet', () => {
  it('lists the bot’s models and asks Hosting for nothing', async () => {
    await open();
    expect(titles()).toEqual(['Use bot default', 'Model A', 'Model B']);
    expect(mocks.hostingFetches).toEqual([]);
  });

  it('uses Hosting’s ranking and prices only when Bot settings has cached them', async () => {
    queryClient.setQueryData(
      ['tlonbot', 'openrouter-recommended-models', 'user-1'],
      ['vendor/model-b']
    );
    queryClient.setQueryData(
      ['tlonbot', 'openrouter-zdr-endpoints', 'user-1'],
      [{ modelId: 'vendor/model-a', promptPrice: '0', completionPrice: '0' }]
    );
    mocks.offer = { type: 'providers', providers: ['openrouter'], zdr: true };
    mocks.listings.openrouter = {
      ...(mocks.listings.openrouter as object),
      zdr: true,
    };
    await open();
    expect(titles()).toEqual([
      'Use bot default',
      'Zero data retention is on, so only models that support it are listed. Send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that in bot settings affects other chats too.',
      'Model B',
      'Model A',
    ]);
    expect(row('openrouter:vendor/model-b').value).toBe('Recommended · ZDR');
    expect(row('openrouter:vendor/model-a').subtitle).toBe(
      'vendor/model-a · free'
    );
    expect(mocks.hostingFetches).toEqual([]);
  });

  it.each([
    ['ios', 'navigateToBotSettings'],
    ['web', 'openExternalBotSettings'],
  ] as const)(
    'on %s, links a hosted bot with nothing to list to bot settings',
    async (platform, opener) => {
      mocks.platform = platform;
      mocks.offer = { type: 'providers', providers: [], zdr: false };
      const onClose = vi.fn();
      await open(onClose);
      const link = row('none');
      expect(link.title).toBe(
        'Add a provider key in bot settings to use other models.'
      );
      expect(link.accessory).toBe(platform === 'web' ? 'external' : undefined);
      act(() => link.onPress!());
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mocks[opener]).toHaveBeenCalledTimes(1);
    }
  );

  it('remembers the names it lists for the conversation’s model and the default, and no others', async () => {
    const pinned = { provider: 'openrouter', model: 'vendor/model-a' };
    mocks.offer = {
      type: 'providers',
      providers: ['openrouter', 'anthropic'],
      zdr: false,
    };
    mocks.listings.anthropic = {
      type: 'models',
      provider: 'anthropic',
      models: [
        { id: D.model, name: 'Anthropic: Prime Default', price: null },
        { id: 'prime-other', name: 'Prime Other', price: null },
      ],
      partial: false,
      zdr: false,
    };
    const pinnedModel = { ...model, pinned, current: pinned };
    const render = () => (
      <QueryClientProvider client={queryClient}>
        <BotModelSheet model={pinnedModel} change={change} onClose={vi.fn()} />
      </QueryClientProvider>
    );
    act(() => {
      renderer = create(render());
    });
    await settle();
    expect(mocks.names).toEqual([
      ['openrouter:vendor/model-a', 'Model A'],
      ['anthropic:prime-default', 'Anthropic: Prime Default'],
    ]);
    expect(mocks.writeNames).toHaveBeenCalledTimes(1);

    // Opened again with the same names: nothing is written.
    act(() => renderer?.unmount());
    act(() => {
      renderer = create(render());
    });
    await settle();
    expect(mocks.writeNames).toHaveBeenCalledTimes(1);
  });

  it('hands a pick the name its row shows when it is pressed', async () => {
    const onSelect = vi.fn();
    act(() => {
      renderer = create(
        <QueryClientProvider client={queryClient}>
          <BotModelSheet
            model={model}
            change={{ ...change, onSelect }}
            onClose={vi.fn()}
          />
        </QueryClientProvider>
      );
    });
    await settle();
    act(() => row('openrouter:vendor/model-b').onPress!());
    act(() => row('default').onPress!());
    expect(onSelect.mock.calls).toEqual([
      [
        { provider: 'openrouter', model: 'vendor/model-b' },
        'openrouter:vendor/model-b',
        ['openrouter:vendor/model-b', 'Model B'],
      ],
      [null, 'default', undefined],
    ]);
  });

  describe('an inherited default', () => {
    it('is shown only under “Use bot default” when its provider’s listing leaves it out, and no press picks it', async () => {
      const embedding = { provider: 'openai', model: 'text-embedding-3-small' };
      mocks.offer = { type: 'providers', providers: ['openai'], zdr: false };
      mocks.listings = {
        openai: {
          type: 'models',
          provider: 'openai',
          models: [{ id: 'gpt-4.1', name: 'GPT-4.1', price: null }],
          partial: false,
          zdr: false,
        },
      };
      const onSelect = await openWith({
        ...model,
        current: embedding,
        default: embedding,
      });
      expect(titles()).toEqual(['Use bot default', 'GPT-4.1']);
      expect(row('default')).toMatchObject({
        subtitle: 'text-embedding-3-small',
        selected: true,
      });
      expect(
        rows().filter((candidate) =>
          [candidate.key, candidate.title].some((text) =>
            text.includes('text-embedding-3-small')
          )
        )
      ).toEqual([]);
      act(() => rows().forEach(press));
      expect(onSelect.mock.calls).toEqual([
        [
          { provider: 'openai', model: 'gpt-4.1' },
          'openai:gpt-4.1',
          ['openai:gpt-4.1', 'GPT-4.1'],
        ],
      ]);
    });

    it('stays an ordinary row in its provider’s list when listed, so the conversation can be pinned to it', async () => {
      const listed = { provider: 'openrouter', model: 'vendor/model-a' };
      const onSelect = await openWith({
        ...model,
        current: listed,
        default: listed,
      });
      expect(row('default')).toMatchObject({
        subtitle: 'Model A',
        selected: true,
      });
      const own = row('openrouter:vendor/model-a');
      expect(own.selected).toBeFalsy();
      expect(own.disabled).toBeFalsy();
      act(() => press(own));
      expect(onSelect.mock.calls).toEqual([
        [
          listed,
          'openrouter:vendor/model-a',
          ['openrouter:vendor/model-a', 'Model A'],
        ],
      ]);
    });
  });

  it('disables “Use bot default” under zero data retention when the bot’s default is not on OpenRouter', async () => {
    const pinned = { provider: 'openrouter', model: 'vendor/model-a' };
    mocks.offer = { type: 'providers', providers: ['openrouter'], zdr: true };
    mocks.listings.openrouter = {
      ...(mocks.listings.openrouter as object),
      zdr: true,
    };
    const onSelect = await openWith({ ...model, pinned, current: pinned });
    expect(row('default')).toMatchObject({
      subtitle: 'Not available with zero data retention.',
      disabled: true,
    });
    act(() => press(row('default')));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('decides hosted or self-run by whether this is the user’s hosted bot', async () => {
    mocks.ownBot = { botId: '~bus', hasBot: true, hasHostedBot: false };
    mocks.offer = { type: 'providers', providers: [], zdr: false };
    await open();
    expect(titles()).toEqual([
      'Use bot default',
      'Connect a provider on your bot to use other models.',
    ]);
  });
});
