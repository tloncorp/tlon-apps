import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
} from '@tanstack/react-query';
import React from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';

import type { BotModelCatalog } from './botModelSheetSections';
import { useBotModelCatalog } from './useBotModelCatalog';

type Read = {
  args: Record<string, unknown>;
  resolve: (answer: unknown) => void;
  reject: (error: unknown) => void;
  aborted: boolean;
};

const mocks = vi.hoisted(() => {
  class BotModelReadError extends Error {
    constructor(
      readonly reason: string,
      readonly reported: boolean
    ) {
      super(`read ${reason}`);
    }
  }
  // Each read stays out until the test answers it, or until its signal
  // aborts, as the real wrappers end on an abort.
  const pending =
    (reads: Read[]) =>
    ({ signal, ...args }: { signal?: AbortSignal } & Record<string, unknown>) =>
      new Promise((resolve, reject) => {
        const read: Read = { args, resolve, reject, aborted: false };
        reads.push(read);
        signal?.addEventListener('abort', () => {
          read.aborted = true;
          reject(new BotModelReadError('aborted', false));
        });
      });
  const offers: Read[] = [];
  const listings: Read[] = [];
  return {
    offers,
    listings,
    getBotModelProviders: vi.fn(pending(offers)),
    getBotModelListing: vi.fn(pending(listings)),
    trackError: vi.fn(),
    BotModelReadError,
  };
});

vi.mock('@tloncorp/api', () => ({
  getBotModelProviders: mocks.getBotModelProviders,
  getBotModelListing: mocks.getBotModelListing,
  BotModelReadError: mocks.BotModelReadError,
}));
vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackError: mocks.trackError }),
}));

setupReactTestEnvironment();

const BOT = '~bus';
const ADDRESS = 'dm/~zod';
const MODEL_A = { id: 'vendor/model-a', name: 'Model A', price: null };
const MODEL_B = { id: 'vendor/model-b', name: 'Model B', price: null };

const offer = (providers: string[], zdr = false) => ({
  type: 'providers',
  providers,
  zdr,
});
const listing = (provider: string, zdr = false, partial = false) => ({
  type: 'models',
  provider,
  models: [MODEL_A],
  partial,
  zdr,
});

let queryClient: QueryClient;
let renderer: ReactTestRenderer | null = null;
let current: BotModelCatalog;

function Probe({ enabled }: { enabled: boolean }) {
  current = useBotModelCatalog({ bot: BOT, address: ADDRESS, enabled }).catalog;
  return null;
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
}

async function open(enabled = true) {
  act(() => {
    renderer = create(
      <QueryClientProvider client={queryClient}>
        <Probe enabled={enabled} />
      </QueryClientProvider>
    );
  });
  await settle();
}

function close() {
  act(() => renderer?.unmount());
  renderer = null;
}

async function answer(read: Read | undefined, value: unknown) {
  read!.resolve(value);
  await settle();
}

function providers() {
  if (current.kind !== 'offer') throw new Error(`catalog is ${current.kind}`);
  return current.providers;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  queryClient = new QueryClient({
    // React Query keeps unused queries forever in Node; a browser or a phone
    // drops them after five minutes, which the reads must override. The
    // library's other defaults stand, so only the reads' own options hold.
    defaultOptions: { queries: { gcTime: 5 * 60_000 } },
  });
  mocks.offers.length = 0;
  mocks.listings.length = 0;
  mocks.getBotModelProviders.mockClear();
  mocks.getBotModelListing.mockClear();
  mocks.trackError.mockReset();
});

afterEach(() => {
  close();
  queryClient.clear();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

describe('useBotModelCatalog', () => {
  it('reads nothing while the guard is not true', async () => {
    await open(false);
    expect(mocks.getBotModelProviders).not.toHaveBeenCalled();
    expect(current).toEqual({ kind: 'loading' });
  });

  it('reads the offer, then each offered provider’s models, for this conversation', async () => {
    await open();
    expect(current).toEqual({ kind: 'loading' });
    expect(mocks.offers.map((read) => read.args)).toEqual([
      { bot: BOT, address: ADDRESS },
    ]);
    await answer(mocks.offers[0], offer(['openrouter', 'xai']));
    expect(mocks.listings.map((read) => read.args)).toEqual([
      { bot: BOT, provider: 'openrouter', address: ADDRESS },
      { bot: BOT, provider: 'xai', address: ADDRESS },
    ]);
    expect(providers().map((p) => [p.id, p.label, p.loading])).toEqual([
      ['openrouter', 'OpenRouter', true],
      ['xai', 'xAI (Grok)', true],
    ]);
    await answer(mocks.listings[0], listing('openrouter', false, true));
    expect(providers()[0]).toMatchObject({
      loading: false,
      failure: null,
      models: [{ id: MODEL_A.id, name: 'Model A' }],
      note: 'Showing the first 1,024. Send /models openrouter all in the chat for the rest.',
    });
    expect(providers()[1].loading).toBe(true);
  });

  it('reads the offer and each listing once on a first open', async () => {
    await open();
    await answer(mocks.offers[0], offer(['openrouter', 'xai']));
    await answer(mocks.listings[0], listing('openrouter'));
    await answer(mocks.listings[1], listing('xai'));
    expect(providers().map((p) => p.loading)).toEqual([false, false]);
    expect(mocks.offers).toHaveLength(1);
    expect(mocks.listings).toHaveLength(2);
  });

  async function readThenReopen() {
    await open();
    await answer(mocks.offers[0], offer(['openrouter']));
    await answer(mocks.listings[0], listing('openrouter'));
    close();
    await open();
  }

  it('shows what it read at once when the sheet opens again, and reads it all again behind it', async () => {
    await readThenReopen();
    expect(providers()[0]).toMatchObject({
      loading: false,
      failure: null,
      models: [{ id: MODEL_A.id }],
    });
    expect(mocks.offers).toHaveLength(2);
    expect(mocks.listings.map((read) => read.args.provider)).toEqual([
      'openrouter',
      'openrouter',
    ]);
    // Kept past React Query's default five minutes, for the session.
    queryClient
      .getQueryCache()
      .getAll()
      .forEach((query) => {
        expect(query.gcTime).toBe(Infinity);
      });

    await answer(mocks.offers[1], offer(['openrouter']));
    await answer(mocks.listings[1], {
      ...listing('openrouter'),
      models: [MODEL_B],
    });
    expect(providers()[0]).toMatchObject({
      loading: false,
      models: [{ id: MODEL_B.id }],
    });
    expect(mocks.offers).toHaveLength(2);
    expect(mocks.listings).toHaveLength(2);
  });

  it('reads a provider the re-read adds, and only that one again', async () => {
    await readThenReopen();
    await answer(mocks.offers[1], offer(['openrouter', 'xai']));
    expect(mocks.listings.map((read) => read.args.provider)).toEqual([
      'openrouter',
      'openrouter',
      'xai',
    ]);
    expect(providers().map((p) => [p.id, p.loading])).toEqual([
      ['openrouter', false],
      ['xai', true],
    ]);
  });

  it('drops a provider the re-read no longer offers', async () => {
    await open();
    await answer(mocks.offers[0], offer(['openrouter', 'xai']));
    await answer(mocks.listings[0], listing('openrouter'));
    await answer(mocks.listings[1], listing('xai'));
    close();
    await open();
    await answer(mocks.offers[1], offer(['xai']));
    expect(providers().map((p) => p.id)).toEqual(['xai']);
  });

  function refocusAndReconnect() {
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
  }

  it('reads nothing on focus or reconnect, open or closed', async () => {
    await open();
    await answer(mocks.offers[0], offer(['openrouter']));
    await answer(mocks.listings[0], listing('openrouter'));
    refocusAndReconnect();
    await settle();
    close();
    refocusAndReconnect();
    await settle();
    expect(mocks.offers).toHaveLength(1);
    expect(mocks.listings).toHaveLength(1);
  });

  it('retries a failed first read only on Retry, not on focus or reconnect', async () => {
    await open();
    mocks.offers[0].reject(new mocks.BotModelReadError('timeout', true));
    await settle();
    expect(current).toMatchObject({ kind: 'failed' });
    refocusAndReconnect();
    await settle();
    expect(mocks.offers).toHaveLength(1);
    expect(current).toMatchObject({ kind: 'failed' });
  });

  it('starts no read after a sheet opened offline is dismissed', async () => {
    act(() => onlineManager.setOnline(false));
    await open();
    // Not paused: the read goes out and fails or times out on its own.
    expect(mocks.offers).toHaveLength(1);
    close();
    act(() => onlineManager.setOnline(true));
    await settle();
    expect(mocks.offers).toHaveLength(1);
    expect(mocks.listings).toHaveLength(0);
  });

  it('shows no unfiltered list under zero data retention when the re-read applies it', async () => {
    await readThenReopen();
    await answer(mocks.listings[1], listing('openrouter'));
    await answer(mocks.offers[1], offer(['openrouter'], true));
    expect(current).toMatchObject({ kind: 'offer', zdr: true });
    // A new read is out under the new key; nothing is shown as eligible.
    expect(providers()[0]).toMatchObject({ loading: true, models: [] });
    expect(mocks.listings).toHaveLength(3);
    await answer(mocks.listings[2], listing('openrouter', true));
    expect(providers()[0]).toMatchObject({ loading: false, failure: null });
    expect(mocks.offers).toHaveLength(2);
  });

  it('cancels the old listing read when the re-read applies zero data retention first', async () => {
    await readThenReopen();
    await answer(mocks.offers[1], offer(['openrouter'], true));
    // Its key is off screen, so its answer can never be shown.
    expect(mocks.listings[1].aborted).toBe(true);
    expect(providers()[0]).toMatchObject({ loading: true, models: [] });
  });

  describe('a listing that disagrees with the offer on zero data retention', () => {
    async function disagree() {
      await open();
      await answer(mocks.offers[0], offer(['openrouter'], false));
      await answer(mocks.listings[0], listing('openrouter', true));
    }

    it('is not shown as eligible while the offer is read again', async () => {
      await disagree();
      expect(providers()[0]).toMatchObject({ loading: true, models: [] });
      expect(mocks.offers).toHaveLength(2);
    });

    it('is replaced by the listing a changed offer keys', async () => {
      await disagree();
      await answer(mocks.offers[1], offer(['openrouter'], true));
      expect(mocks.listings).toHaveLength(2);
      await answer(mocks.listings[1], listing('openrouter', true));
      expect(current).toMatchObject({ kind: 'offer', zdr: true });
      expect(providers()[0]).toMatchObject({ loading: false, failure: null });
    });

    it('is read once more under an unchanged offer, then shown as failed with Retry', async () => {
      await disagree();
      await answer(mocks.offers[1], offer(['openrouter'], false));
      expect(mocks.listings).toHaveLength(2);
      await answer(mocks.listings[1], listing('openrouter', true));
      expect(providers()[0]).toMatchObject({
        loading: false,
        models: [],
        failure: {
          message: "Couldn't load your models. Try again in a moment.",
        },
      });
      // Bounded: nothing more is read until Retry.
      expect(mocks.offers).toHaveLength(2);
      expect(mocks.listings).toHaveLength(2);

      act(() => providers()[0].failure!.onRetry());
      await settle();
      expect(mocks.offers).toHaveLength(3);
      expect(providers()[0].loading).toBe(true);
    });

    const latest = (reads: Read[]) => reads[reads.length - 1];

    async function reopenOnCachedDisagreement() {
      await disagree();
      await answer(mocks.offers[1], offer(['openrouter'], false));
      await answer(mocks.listings[1], listing('openrouter', true));
      close();
      await open();
      expect(providers()[0]).toMatchObject({ loading: true, models: [] });
    }

    it.each([
      ['the offer', true],
      ['the listing', false],
    ])(
      'settles consistently and boundedly when it is cached at reopen, with %s answering first',
      async (_, offerFirst) => {
        await reopenOnCachedDisagreement();
        // The ship agrees with itself now: no zero data retention.
        for (let round = 0; round < 3; round += 1) {
          if (offerFirst) {
            await answer(latest(mocks.offers), offer(['openrouter'], false));
            await answer(latest(mocks.listings), listing('openrouter', false));
          } else {
            await answer(latest(mocks.listings), listing('openrouter', false));
            await answer(latest(mocks.offers), offer(['openrouter'], false));
          }
        }
        expect(current).toMatchObject({ kind: 'offer', zdr: false });
        expect(providers()[0]).toMatchObject({
          loading: false,
          failure: null,
          models: [{ id: MODEL_A.id }],
        });
        // This open: at most its own read and the recheck's, of each.
        expect(mocks.offers.length).toBeLessThanOrEqual(2 + 2);
        expect(mocks.listings.length).toBeLessThanOrEqual(2 + 2);
      }
    );

    it('does not accept an offer read that predates the disagreement', async () => {
      // ZDR off, two providers, all cached.
      await open();
      await answer(mocks.offers[0], offer(['openrouter', 'xai']));
      await answer(mocks.listings[0], listing('openrouter'));
      await answer(mocks.listings[1], listing('xai'));
      close();
      await open();
      // The reopen's reads went out before ZDR was turned on; then it was,
      // and OpenRouter answers filtered before the offer answers.
      const [staleOffer] = mocks.offers.slice(1);
      await answer(mocks.listings[2], listing('openrouter', true));
      await answer(staleOffer, offer(['openrouter', 'xai'], false));
      await answer(mocks.listings[3], listing('xai', false));
      // Under ZDR the bot offers only OpenRouter.
      const fresh = latest(mocks.offers);
      expect(fresh).not.toBe(staleOffer);
      await answer(fresh, offer(['openrouter'], true));
      await answer(latest(mocks.listings), listing('openrouter', true));
      expect(current).toMatchObject({ kind: 'offer', zdr: true });
      expect(providers().map((p) => [p.id, p.loading, p.failure])).toEqual([
        ['openrouter', false, null],
      ]);
    });

    it('starts no listing read once the sheet has closed', async () => {
      await disagree();
      expect(mocks.offers).toHaveLength(2);
      close();
      await settle();
      // The offer's re-read was canceled; nothing more goes out.
      expect(mocks.listings).toHaveLength(1);
      expect(mocks.offers).toHaveLength(2);
    });
  });

  describe('a read that brings no list', () => {
    it('shows the bot’s refusal with Retry, and reads again on Retry', async () => {
      await open();
      await answer(mocks.offers[0], {
        type: 'error',
        problem: 'refused',
        message: 'Not now.',
      });
      expect(current).toMatchObject({ kind: 'failed', message: 'Not now.' });
      act(() => (current as { onRetry: () => void }).onRetry());
      await settle();
      expect(mocks.offers).toHaveLength(2);
    });

    it.each([
      ['an empty refusal', { problem: 'refused', message: '' }],
      ['an invalid answer', { problem: 'invalid', message: '' }],
    ])('gives %s the general line', async (_, failure) => {
      await open();
      await answer(mocks.offers[0], { type: 'error', ...failure });
      expect(current).toMatchObject({
        kind: 'failed',
        message: "Couldn't load your models. Try again in a moment.",
      });
    });

    it('says an unavailable bot may need an update, with Retry', async () => {
      await open();
      await answer(mocks.offers[0], offer(['openrouter']));
      await answer(mocks.listings[0], {
        type: 'error',
        problem: 'unavailable',
        message: '',
      });
      expect(providers()[0].failure!.message).toBe(
        "Couldn't list your bot's models. It may need an update."
      );
      act(() => providers()[0].failure!.onRetry());
      await settle();
      expect(mocks.listings).toHaveLength(2);
    });

    it.each([
      ['a timeout the client counted', 'timeout', true, 0],
      ['a refused watch the client reported', 'nack', true, 0],
      ['a lost watch, which it reports', 'lost', false, 1],
    ])(
      'shows %s as failed with Retry',
      async (_, reason, reported, reports) => {
        await open();
        mocks.offers[0].reject(
          new mocks.BotModelReadError(reason, reported as boolean)
        );
        await settle();
        expect(current).toMatchObject({
          kind: 'failed',
          message: "Couldn't load your models. Try again in a moment.",
        });
        expect(mocks.trackError).toHaveBeenCalledTimes(reports as number);
        // Retry is the only retry: a read already waited out its deadline.
        expect(mocks.offers).toHaveLength(1);
      }
    );
  });

  describe('a refresh behind a cached list that fails', () => {
    async function cachedThenReopened() {
      await open();
      await answer(mocks.offers[0], offer(['openrouter']));
      await answer(mocks.listings[0], listing('openrouter'));
      close();
      await open();
    }

    it('keeps the offer’s providers in view and says the refresh failed', async () => {
      await cachedThenReopened();
      mocks.offers[1].reject(new mocks.BotModelReadError('timeout', true));
      await settle();
      expect(current).toMatchObject({
        kind: 'offer',
        failure: {
          message: "Couldn't load your models. Try again in a moment.",
        },
      });
      expect(providers()[0].models).toHaveLength(1);
      act(() =>
        (current as { failure: { onRetry: () => void } }).failure.onRetry()
      );
      await settle();
      expect(mocks.offers).toHaveLength(3);
    });

    it('keeps a provider’s models in view and says its refresh failed', async () => {
      await cachedThenReopened();
      await answer(mocks.offers[1], offer(['openrouter']));
      mocks.listings[1].reject(new mocks.BotModelReadError('lost', false));
      await settle();
      expect(providers()[0]).toMatchObject({
        models: [{ id: MODEL_A.id }],
        failure: {
          message: "Couldn't load your models. Try again in a moment.",
        },
      });
    });

    it('shows a later timeout instead of an earlier answer’s advice', async () => {
      await open();
      await answer(mocks.offers[0], {
        type: 'error',
        problem: 'unavailable',
        message: '',
      });
      close();
      await open();
      mocks.offers[1].reject(new mocks.BotModelReadError('timeout', true));
      await settle();
      expect(current).toMatchObject({
        kind: 'failed',
        message: "Couldn't load your models. Try again in a moment.",
      });
    });
  });
});
