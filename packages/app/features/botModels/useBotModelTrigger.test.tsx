import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';

import { useBotModelCatalog } from './useBotModelCatalog';
import { useBotModelTrigger } from './useBotModelTrigger';

type Choice = { provider: string; model: string };
type Models = {
  default: Choice;
  pinned: Record<string, Choice>;
  partial: boolean;
};
type Update =
  | { type: 'set'; ship: string; models: Models }
  | { type: 'gone'; ship: string }
  | { type: 'unknown' };

const mocks = vi.hoisted(() => {
  class BadResponseError extends Error {
    constructor(readonly status: number) {
      super(`HTTP ${status}`);
    }
  }
  return {
    queryClient: null as unknown as import('@tanstack/react-query').QueryClient,
    deskSupports: true as boolean | null,
    ownedBot: '~bus' as string | null,
    subscriptions: [] as {
      onUpdate: (update: Update, id?: number) => void;
      onRejected?: (error: unknown) => void;
      onQuit?: () => void;
      resolve: (id: number) => void;
    }[],
    reads: [] as {
      resolve: (entries: unknown) => void;
      reject: (error: unknown) => void;
    }[],
    setBotConversationModel: vi.fn(),
    showToast: vi.fn(),
    hostingUserId: '',
    // The trigger the hook last gave the composer.
    trigger: undefined as undefined | { label: string; onPress: () => void },
    // The props the hook last gave its sheet, while it is open.
    sheet: null as null | {
      change: {
        changing: string | null;
        status: string | null;
        onSelect: (choice: unknown, rowKey: string) => Promise<void>;
      };
      onClose: () => void;
    },
    // What the bot answers the sheet's reads with.
    offer: null as unknown,
    listings: {} as Record<string, unknown>,
    getBotModelProviders: vi.fn(),
    getBotModelListing: vi.fn(),
    trackError: vi.fn(),
    fetchProviderConfig: vi.fn(),
    unsubscribe: vi.fn(),
    BadResponseError,
    DeskUnsupportedError: class DeskUnsupportedError extends Error {},
  };
});

vi.mock('@tloncorp/api', () => ({
  getDeskSupportsBotModelsState: () => mocks.deskSupports,
  getStewardModels: () =>
    new Promise((resolve, reject) => mocks.reads.push({ resolve, reject })),
  subscribeToStewardModels: (
    onUpdate: (update: Update, id?: number) => void,
    onRejected?: (error: unknown) => void,
    onQuit?: () => void
  ) =>
    new Promise<number>((resolve) =>
      mocks.subscriptions.push({ onUpdate, onRejected, onQuit, resolve })
    ),
  unsubscribe: mocks.unsubscribe,
  getBotModelProviders: mocks.getBotModelProviders,
  getBotModelListing: mocks.getBotModelListing,
  BotModelReadError: class extends Error {},
  preSig: (ship: string) => (ship.startsWith('~') ? ship : `~${ship}`),
  BadResponseError: mocks.BadResponseError,
  DeskUnsupportedError: mocks.DeskUnsupportedError,
}));
vi.mock('@tloncorp/shared', () => ({
  get queryClient() {
    return mocks.queryClient;
  },
  createDevLogger: () => ({ trackError: mocks.trackError }),
}));
vi.mock('@tloncorp/shared/store', () => ({
  useDeskSupportsBotModels: () => mocks.deskSupports,
  useOwnedHarnessBotDm: () => mocks.ownedBot,
  setBotConversationModel: mocks.setBotConversationModel,
  sameModelChoice: (a: Choice | null, b: Choice | null) =>
    a?.provider === b?.provider && a?.model === b?.model,
}));
vi.mock('../../hooks/useCurrentUser', () => ({
  useCurrentUserId: () => '~zod',
}));
vi.mock('../settings/bot/helpers', () => ({
  getModelDisplayName: (model: { id: string; name?: string }) =>
    model.name || model.id,
}));
vi.mock('@tloncorp/ui', () => ({
  useToast: () => mocks.showToast,
}));
vi.mock('../settings/bot/useBotSettingsData', () => ({
  useBotSettingsIds: () => ({
    hostingUserId: mocks.hostingUserId,
    ship: 'zod',
  }),
  providerConfigQuery: (hostingUserId: string, ship: string) => ({
    queryKey: ['tlonbot', 'provider-config', hostingUserId, ship],
    queryFn: mocks.fetchProviderConfig,
  }),
}));
// The sheet reads the bot's list as the real one does, and draws nothing.
vi.mock('./BotModelSheet', () => ({
  BotModelSheet: (
    props: NonNullable<typeof mocks.sheet> & {
      model: { bot: string; address: string };
    }
  ) => {
    mocks.sheet = props;
    useBotModelCatalog({
      bot: props.model.bot,
      address: props.model.address,
      enabled: true,
    });
    return null;
  },
}));

setupReactTestEnvironment();

const D = { provider: 'anthropic', model: 'prime-default' };
const A = { provider: 'openrouter', model: 'vendor/model-a' };
const OWN_DM = 'dm/~zod';

const entry = (pinned: Record<string, Choice> = {}) => ({
  default: D,
  pinned,
  partial: false,
});

const channel = { type: 'dm', id: '~bus', contactId: '~bus' };

let renderer: ReactTestRenderer | null = null;

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
}

beforeEach(() => {
  mocks.queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  mocks.deskSupports = true;
  mocks.ownedBot = '~bus';
  mocks.subscriptions.length = 0;
  mocks.reads.length = 0;
  mocks.setBotConversationModel.mockReset();
  mocks.showToast.mockReset();
  mocks.hostingUserId = '';
  mocks.fetchProviderConfig.mockReset();
  mocks.offer = { type: 'providers', providers: [], zdr: false };
  mocks.listings = {};
  mocks.getBotModelProviders.mockReset();
  mocks.getBotModelProviders.mockImplementation(async () => mocks.offer);
  mocks.getBotModelListing.mockReset();
  mocks.getBotModelListing.mockImplementation(
    async ({ provider }: { provider: string }) => mocks.listings[provider]
  );
  mocks.trigger = undefined;
  mocks.sheet = null;
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
  mocks.queryClient.clear();
});

// Observers keep a query from being collected, so a chat must hold none.
const providerConfigObservers = () =>
  mocks.queryClient
    .getQueryCache()
    .findAll({ queryKey: ['tlonbot', 'provider-config'] })
    .reduce((count, query) => count + query.getObserversCount(), 0);

const catalogObservers = () =>
  mocks.queryClient
    .getQueryCache()
    .findAll({ queryKey: ['botModelCatalog'] })
    .reduce((count, query) => count + query.getObserversCount(), 0);

function Host({ channel: hosted }: { channel: unknown }) {
  const { trigger, sheet } = useBotModelTrigger(hosted as never);
  mocks.trigger = trigger;
  return <>{sheet}</>;
}

describe('useBotModelTrigger', () => {
  function render(target: unknown = channel) {
    return (
      <QueryClientProvider client={mocks.queryClient}>
        <Host channel={target} />
      </QueryClientProvider>
    );
  }

  async function mountHost() {
    act(() => {
      renderer = create(render());
    });
    await settle();
    mocks.subscriptions[0]?.resolve(4);
    await settle();
  }

  function label() {
    return mocks.trigger?.label;
  }

  function press() {
    act(() => mocks.trigger!.onPress());
  }

  it('gives a trigger in the owner’s DM with a Harness bot that published its models', async () => {
    await mountHost();
    mocks.reads[0].resolve({ '~bus': entry({ [OWN_DM]: A }) });
    await settle();
    expect(label()).toBe('model-a');
  });

  it('gives none before the bot has published its models', async () => {
    await mountHost();
    mocks.reads[0].resolve({});
    await settle();
    expect(mocks.trigger).toBeUndefined();
  });

  it('names Basic’s model from Hosting’s config for this ship once a screen has read it', async () => {
    mocks.hostingUserId = 'user-1';
    mocks.queryClient.setQueryData(
      ['tlonbot', 'provider-config', 'user-1', 'zod'],
      {
        keys: {},
        models: [],
        defaultKeys: {},
        browserService: 'steel',
        defaultModels: { primaryModel: 'vendor/hosted-model' },
      }
    );
    await mountHost();
    mocks.reads[0].resolve({
      '~bus': {
        default: { provider: 'basic', model: 'default' },
        pinned: {},
        partial: false,
      },
    });
    await settle();
    expect(label()).toBe('Basic (hosted-model)');
    expect(mocks.fetchProviderConfig).not.toHaveBeenCalled();
    expect(providerConfigObservers()).toBe(0);
  });

  it('closes its sheet when the composer moves to another conversation', async () => {
    await mountHost();
    mocks.reads[0].resolve({ '~bus': entry() });
    await settle();
    press();
    expect(mocks.sheet).not.toBeNull();
    mocks.sheet = null;
    act(() => {
      renderer!.update(render({ ...channel, id: '~nec', contactId: '~nec' }));
    });
    await settle();
    expect(mocks.sheet).toBeNull();
  });

  describe('a change', () => {
    async function openWithChange() {
      await mountHost();
      mocks.reads[0].resolve({ '~bus': entry() });
      await settle();
      press();
      let answer!: (result: unknown) => void;
      let fail!: (error: unknown) => void;
      mocks.setBotConversationModel.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          answer = resolve;
          fail = reject;
        })
      );
      let pending!: Promise<void>;
      act(() => {
        pending = mocks.sheet!.change.onSelect(A, 'openrouter:vendor/model-a');
      });
      await settle();
      return { answer, fail, pending };
    }

    function dismiss() {
      const { onClose } = mocks.sheet!;
      mocks.sheet = null;
      act(() => onClose());
    }

    it('carries on after the sheet is dismissed, and its pin shows', async () => {
      const { answer, pending } = await openWithChange();
      dismiss();
      await act(async () => {
        answer({ type: 'ok', message: '' });
        await pending;
      });
      await settle();
      expect(mocks.sheet).toBeNull();
      expect(mocks.showToast).not.toHaveBeenCalled();
      expect(label()).toBe('model-a');
    });

    it('tells a failure once, as a toast, after the sheet is dismissed', async () => {
      const { answer, pending } = await openWithChange();
      dismiss();
      await act(async () => {
        answer({ type: 'error', errorType: 'harness-offline', message: '' });
        await pending;
      });
      await settle();
      expect(mocks.showToast.mock.calls).toEqual([
        [{ message: "Your bot isn't running right now." }],
      ]);
      expect(mocks.sheet).toBeNull();
    });

    it('tells a failure as a toast when it lands with the dismissal', async () => {
      const { answer, pending } = await openWithChange();
      const { onClose } = mocks.sheet!;
      mocks.sheet = null;
      await act(async () => {
        onClose();
        answer({ type: 'error', errorType: 'harness-offline', message: '' });
        await pending;
      });
      await settle();
      expect(mocks.showToast.mock.calls).toEqual([
        [{ message: "Your bot isn't running right now." }],
      ]);
      press();
      expect(mocks.sheet!.change.status).toBeNull();
    });

    it('is still out, and the only one, when the sheet is reopened', async () => {
      const { answer, pending } = await openWithChange();
      dismiss();
      press();
      expect(mocks.sheet!.change.changing).toBe('openrouter:vendor/model-a');
      await act(async () => {
        await mocks.sheet!.change.onSelect(null, 'default');
      });
      expect(mocks.setBotConversationModel).toHaveBeenCalledTimes(1);

      mocks.sheet = null;
      await act(async () => {
        answer({ type: 'ok', message: '' });
        await pending;
      });
      await settle();
      // Accepted with the sheet open: it closes, so it is drawn no more.
      expect(mocks.sheet).toBeNull();
      expect(mocks.showToast).not.toHaveBeenCalled();
    });

    it('tells a failure as a toast once the composer has moved on', async () => {
      const { answer, pending } = await openWithChange();
      mocks.sheet = null;
      act(() => {
        renderer!.update(render({ ...channel, id: '~nec', contactId: '~nec' }));
      });
      await act(async () => {
        answer({ type: 'error', errorType: 'harness-offline', message: '' });
        await pending;
      });
      await settle();
      expect(mocks.showToast.mock.calls).toEqual([
        [{ message: "Your bot isn't running right now." }],
      ]);
    });
  });

  it('gives none in another DM, and holds nothing of Hosting’s there', async () => {
    mocks.hostingUserId = 'user-1';
    mocks.queryClient.setQueryData(
      ['tlonbot', 'provider-config', 'user-1', 'zod'],
      { keys: {}, models: [], defaultKeys: {}, browserService: 'steel' }
    );
    mocks.ownedBot = null;
    await mountHost();
    expect(mocks.trigger).toBeUndefined();
    expect(mocks.fetchProviderConfig).not.toHaveBeenCalled();
    expect(providerConfigObservers()).toBe(0);
    expect(catalogObservers()).toBe(0);
    expect(mocks.getBotModelProviders).not.toHaveBeenCalled();
  });
});
