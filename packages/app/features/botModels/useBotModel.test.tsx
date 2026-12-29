import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useLayoutEffect } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';

import { type BotModel, modelLabel, useBotModel } from './useBotModel';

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
      onQuit?: (landed?: Promise<void>) => void;
      resolve: (id: number) => void;
    }[],
    reads: [] as {
      resolve: (entries: unknown) => void;
      reject: (error: unknown) => void;
    }[],
    setBotConversationModel: vi.fn(),
    trackError: vi.fn(),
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
    onQuit?: (landed?: Promise<void>) => void
  ) =>
    new Promise<number>((resolve) =>
      mocks.subscriptions.push({ onUpdate, onRejected, onQuit, resolve })
    ),
  unsubscribe: mocks.unsubscribe,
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

setupReactTestEnvironment();

const D = { provider: 'anthropic', model: 'prime-default' };
const A = { provider: 'openrouter', model: 'vendor/model-a' };
const B = { provider: 'openrouter', model: 'vendor/model-b' };
const C = { provider: 'openai', model: 'gpt-5.1' };
const OWN_DM = 'dm/~zod';

const entry = (pinned: Record<string, Choice> = {}, partial = false) => ({
  default: D,
  pinned,
  partial,
});

const channel = { type: 'dm', id: '~bus', contactId: '~bus' } as never;

let latest: BotModel | null = null;
let renderer: ReactTestRenderer | null = null;

function Probe() {
  const model = useBotModel(channel);
  useLayoutEffect(() => {
    latest = model;
  });
  return null;
}

function mount(element: React.ReactElement = <Probe />) {
  act(() => {
    renderer = create(
      <QueryClientProvider client={mocks.queryClient}>
        {element}
      </QueryClientProvider>
    );
  });
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
}

/** Mounts, takes the watch and answers the first read. */
async function loaded(entries: Record<string, Models>) {
  mount();
  await settle();
  mocks.subscriptions[0].resolve(4);
  await settle();
  mocks.reads[0].resolve(entries);
  await settle();
}

function feed(update: Update) {
  act(() => mocks.subscriptions[0].onUpdate(update, 4));
}

async function change(choice: Choice | null) {
  await act(async () => {
    await latest!.change(choice);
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
  mocks.setBotConversationModel.mockResolvedValue({ type: 'ok', message: '' });
  mocks.trackError.mockReset();
  mocks.unsubscribe.mockReset();
  latest = null;
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
  mocks.queryClient.clear();
  vi.useRealTimers();
});

describe('the models mirror', () => {
  it('reads only once the watch is taken, then follows the feed', async () => {
    mount();
    await settle();
    expect(mocks.subscriptions).toHaveLength(1);
    expect(mocks.reads).toHaveLength(0);

    mocks.subscriptions[0].resolve(4);
    await settle();
    mocks.reads[0].resolve({ '~bus': entry() });
    await settle();
    expect(latest?.current).toEqual(D);

    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: A }) });
    await settle();
    expect(latest?.current).toEqual(A);
  });

  it('a change during the read is not undone by it', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: A }) });
    mocks.reads[0].resolve({ '~bus': entry() });
    await settle();
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': entry({ [OWN_DM]: A }) });
    await settle();
    expect(latest?.pinned).toEqual(A);
  });

  it('reads again after a channel reset', async () => {
    await loaded({ '~bus': entry() });
    act(() => mocks.subscriptions[0].onQuit?.());
    await settle();
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': entry({ [OWN_DM]: A }) });
    await settle();
    expect(latest?.pinned).toEqual(A);
  });

  it('reads again only once the replayed watch has landed', async () => {
    await loaded({ '~bus': entry() });
    let land!: () => void;
    act(() =>
      mocks.subscriptions[0].onQuit?.(
        new Promise<void>((resolve) => (land = resolve))
      )
    );
    await settle();
    expect(mocks.reads).toHaveLength(1);

    land();
    await settle();
    expect(mocks.reads).toHaveLength(2);
    mocks.reads[1].resolve({ '~bus': entry({ [OWN_DM]: A }) });
    await settle();
    expect(latest?.pinned).toEqual(A);
  });

  it('a read retried after a failure also waits for a replayed watch', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    mocks.reads[0].reject(new mocks.BadResponseError(500));
    await settle();
    let land!: () => void;
    act(() =>
      mocks.subscriptions[0].onQuit?.(
        new Promise<void>((resolve) => (land = resolve))
      )
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(mocks.reads).toHaveLength(1);

    land();
    await settle();
    expect(mocks.reads.length).toBeGreaterThan(1);
  });

  it('sends nothing outside a DM with a Harness bot the user owns', async () => {
    mocks.ownedBot = null;
    mount();
    await settle();
    expect(mocks.subscriptions).toHaveLength(0);
    expect(latest).toBeNull();
  });

  it('sends nothing until sync start has set the flag', async () => {
    mocks.deskSupports = null;
    mount();
    await settle();
    expect(mocks.subscriptions).toHaveLength(0);
  });

  it('a desk that does not serve the models is quiet', async () => {
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    mocks.reads[0].reject(new mocks.BadResponseError(404));
    await settle();
    expect(latest).toBeNull();
    expect(mocks.trackError).not.toHaveBeenCalled();
  });

  it('reports a read that keeps failing once', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mount();
    await settle();
    mocks.subscriptions[0].resolve(4);
    await settle();
    for (let read = 0; read < 3; read += 1) {
      mocks.reads[read].reject(new mocks.BadResponseError(500));
      await settle();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3_000);
      });
    }
    expect(latest).toBeNull();
    expect(mocks.trackError).toHaveBeenCalledTimes(1);
  });
});

describe('useBotModel', () => {
  it('is null when the bot has published no entry', async () => {
    await loaded({ '~nec': entry() });
    expect(latest).toBeNull();
  });

  it('shows the conversation’s own model when it is pinned', async () => {
    await loaded({ '~bus': entry({ [OWN_DM]: A }) });
    expect(latest).toMatchObject({
      bot: '~bus',
      address: OWN_DM,
      pinned: A,
      current: A,
      default: D,
    });
  });

  it('follows the default when the owner’s DM is not pinned', async () => {
    await loaded({ '~bus': entry({ 'chat/~nec/general': A }) });
    expect(latest).toMatchObject({ pinned: null, current: D });
  });

  it('reads a partial entry without the owner’s DM as following the default', async () => {
    await loaded({ '~bus': entry({ 'chat/~nec/general': A }, true) });
    expect(latest).toMatchObject({ pinned: null, current: D });
  });
});

describe('the pending pin', () => {
  it('shows an accepted pin until the mirror shows it, then follows the mirror', async () => {
    await loaded({ '~bus': entry() });
    await change(B);
    expect(mocks.setBotConversationModel).toHaveBeenCalledWith({
      bot: '~bus',
      address: OWN_DM,
      choice: B,
      previousPin: null,
    });
    expect(latest?.current).toEqual(B);

    // Another pin arriving, such as an earlier change's, does not end it.
    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: C }) });
    await settle();
    expect(latest?.current).toEqual(B);

    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: B }) });
    await settle();
    expect(latest?.current).toEqual(B);
    // Ended: from here only the mirror counts.
    feed({ type: 'set', ship: '~bus', models: entry() });
    await settle();
    expect(latest?.pinned).toBeNull();
  });

  it('a second accepted change replaces the first', async () => {
    await loaded({ '~bus': entry() });
    await change(B);
    await change(C);
    expect(mocks.setBotConversationModel).toHaveBeenLastCalledWith(
      expect.objectContaining({ choice: C, previousPin: B })
    );
    expect(latest?.current).toEqual(C);

    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: B }) });
    await settle();
    expect(latest?.current).toEqual(C);
    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: C }) });
    await settle();
    feed({ type: 'set', ship: '~bus', models: entry() });
    await settle();
    expect(latest?.pinned).toBeNull();
  });

  it('ends at once when the mirror showed the pin before the answer', async () => {
    await loaded({ '~bus': entry() });
    let answer!: (result: unknown) => void;
    mocks.setBotConversationModel.mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve))
    );
    let pending!: Promise<unknown>;
    act(() => {
      pending = latest!.change(B);
    });
    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: B }) });
    await settle();
    await act(async () => {
      answer({ type: 'ok', message: '' });
      await pending;
    });
    await settle();
    feed({ type: 'set', ship: '~bus', models: entry() });
    await settle();
    expect(latest?.pinned).toBeNull();
  });

  it('keeps nothing when the bot refuses', async () => {
    await loaded({ '~bus': entry() });
    mocks.setBotConversationModel.mockResolvedValueOnce({
      type: 'error',
      errorType: 'refused',
      message: '',
    });
    await change(B);
    expect(latest?.pinned).toBeNull();
  });

  it('shows a cleared pin as the default until the mirror catches up', async () => {
    await loaded({ '~bus': entry({ [OWN_DM]: A }) });
    await change(null);
    expect(mocks.setBotConversationModel).toHaveBeenCalledWith(
      expect.objectContaining({ choice: null, previousPin: A })
    );
    expect(latest).toMatchObject({ pinned: null, current: D });

    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: A }) });
    await settle();
    expect(latest?.pinned).toBeNull();
    feed({ type: 'set', ship: '~bus', models: entry() });
    await settle();
    feed({ type: 'set', ship: '~bus', models: entry({ [OWN_DM]: A }) });
    await settle();
    expect(latest?.pinned).toEqual(A);
  });

  it('ends when the bot’s entry is gone', async () => {
    await loaded({ '~bus': entry() });
    await change(B);
    feed({ type: 'gone', ship: '~bus' });
    await settle();
    expect(latest).toBeNull();
    feed({ type: 'set', ship: '~bus', models: entry() });
    await settle();
    expect(latest?.pinned).toBeNull();
  });

  it('ends after ten seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await loaded({ '~bus': entry() });
    await change(B);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9_000);
    });
    expect(latest?.current).toEqual(B);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(latest?.pinned).toBeNull();
  });
});

describe('modelLabel', () => {
  const config = {
    keys: {},
    models: [],
    defaultKeys: {},
    browserService: 'steel',
    defaultModels: { primaryModel: 'vendor/hosted-model' },
  } as never;

  it('names Basic’s model from Hosting’s config when there is one', () => {
    expect(
      modelLabel(
        { provider: 'basic', model: 'default' },
        { providerConfig: config }
      )
    ).toBe('Basic (hosted-model)');
  });

  it('names the model the bot published when Hosting’s config names none', () => {
    const silent = { keys: {}, models: [], defaultKeys: {} } as never;
    expect(
      modelLabel(
        { provider: 'basic', model: 'vendor/gpt-5.1-mini' },
        { providerConfig: silent }
      )
    ).toBe('Basic (GPT-5.1 Mini)');
    expect(
      modelLabel(
        { provider: 'basic', model: 'default' },
        { providerConfig: silent }
      )
    ).toBe('Basic');
  });

  it('otherwise names the model the bot published', () => {
    expect(
      modelLabel({ provider: 'basic', model: 'vendor/gpt-5.1-mini' })
    ).toBe('Basic (GPT-5.1 Mini)');
  });

  it.each(['default', ''])(
    'never assumes a model for Basic when the bot names %j',
    (model) => {
      expect(modelLabel({ provider: 'basic', model })).toBe('Basic');
    }
  );

  it('names another provider’s model from the catalog, or from its id', () => {
    expect(
      modelLabel(A, {
        models: { openrouter: [{ id: A.model, name: 'Model A' }] },
      })
    ).toBe('Model A');
    expect(modelLabel(A)).toBe('model-a');
  });

  it('names a model by its remembered name after the catalog and before its id, and never Basic', () => {
    expect(modelLabel(A, { rememberedName: 'Remembered A' })).toBe(
      'Remembered A'
    );
    expect(
      modelLabel(A, {
        models: { openrouter: [{ id: A.model, name: 'Model A' }] },
        rememberedName: 'Remembered A',
      })
    ).toBe('Model A');
    expect(
      modelLabel(
        { provider: 'basic', model: 'vendor/gpt-5.1-mini' },
        { rememberedName: 'Remembered Basic' }
      )
    ).toBe('Basic (GPT-5.1 Mini)');
  });
});
