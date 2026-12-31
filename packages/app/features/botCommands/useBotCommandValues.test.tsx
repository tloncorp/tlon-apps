import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type {
  SlashCommandLiveArgument,
  SlashCommandLiveValues,
} from '@tloncorp/shared/domain';
import React from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';

import { useBotCommandValues } from './useBotCommandValues';

type Read = {
  args: Record<string, unknown>;
  resolve: (answer: unknown) => void;
  reject: (error: unknown) => void;
};

const mocks = vi.hoisted(() => {
  class BotCommandValuesError extends Error {
    constructor(
      readonly reason: string,
      readonly reported: boolean
    ) {
      super(`read ${reason}`);
    }
  }
  const reads: Read[] = [];
  return {
    reads,
    getBotCommandValues: vi.fn(
      (args: Record<string, unknown>) =>
        new Promise((resolve, reject) => {
          reads.push({ args, resolve, reject });
        })
    ),
    trackError: vi.fn(),
    BotCommandValuesError,
  };
});

vi.mock('@tloncorp/api', () => ({
  getBotCommandValues: mocks.getBotCommandValues,
  BotCommandValuesError: mocks.BotCommandValuesError,
}));
vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackError: mocks.trackError }),
}));
vi.mock('@tloncorp/shared/store', () => ({}));
vi.mock('../botModels/useBotModelCatalog', async (importActual) => ({
  reportReadFailure: (
    await importActual<typeof import('../botModels/useBotModelCatalog')>()
  ).reportReadFailure,
  READ_OPTIONS: {
    staleTime: Infinity,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    networkMode: 'always',
    gcTime: Infinity,
    retry: false,
  },
}));

setupReactTestEnvironment();

const SOURCE = { bot: '~bus', address: 'dm/~zod' };
const FORGET: SlashCommandLiveArgument = { names: ['forget'], index: 1 };
const NAMES = [{ type: 'word', value: 'launch-day' }];

let queryClient: QueryClient;
let renderer: ReactTestRenderer | null = null;
let current: SlashCommandLiveValues | undefined;

function Probe({
  argument,
  enabled,
}: {
  argument: SlashCommandLiveArgument | null;
  enabled: boolean;
}) {
  current = useBotCommandValues({ source: SOURCE, argument, enabled });
  return null;
}

const tree = (argument: SlashCommandLiveArgument | null, enabled: boolean) => (
  <QueryClientProvider client={queryClient}>
    <Probe argument={argument} enabled={enabled} />
  </QueryClientProvider>
);

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
}

// The cursor in a live argument, or elsewhere with null.
async function at(argument: SlashCommandLiveArgument | null, enabled = true) {
  act(() => {
    if (renderer) renderer.update(tree(argument, enabled));
    else renderer = create(tree(argument, enabled));
  });
  await settle();
}

async function answer(read: Read | undefined, value: unknown) {
  read!.resolve(value);
  await settle();
}

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 5 * 60_000 } },
  });
  mocks.reads.length = 0;
  mocks.getBotCommandValues.mockClear();
  mocks.trackError.mockReset();
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
  queryClient.clear();
});

it('reads the argument on entry and shows loading until the answer', async () => {
  await at(FORGET);
  expect(current).toBe('loading');
  expect(mocks.reads.map((read) => read.args)).toEqual([
    { bot: '~bus', address: 'dm/~zod', names: ['forget'], index: 1 },
  ]);
  await answer(mocks.reads[0], NAMES);
  expect(current).toEqual(NAMES);
});

it('typing inside the argument starts no read', async () => {
  await at(FORGET);
  await at({ names: ['forget'], index: 1 });
  await at({ names: ['forget'], index: 1 });
  expect(mocks.reads).toHaveLength(1);
});

it('a second entry shows the last answer at once and reads again', async () => {
  await at(FORGET);
  await answer(mocks.reads[0], NAMES);
  await at(null);
  expect(current).toBeUndefined();
  await at(FORGET);
  expect(current).toEqual(NAMES);
  expect(mocks.reads).toHaveLength(2);
  const fresh = [{ type: 'word', value: 'lunch' }];
  await answer(mocks.reads[1], fresh);
  expect(current).toEqual(fresh);
});

it('a failed read shows nothing, is reported once and waits for the next entry', async () => {
  await at(FORGET);
  mocks.reads[0].reject(new mocks.BotCommandValuesError('lost', false));
  await settle();
  expect(current).toBeUndefined();
  expect(mocks.trackError).toHaveBeenCalledTimes(1);
  await at({ names: ['forget'], index: 1 });
  expect(mocks.reads).toHaveLength(1);

  await at(null);
  await at(FORGET);
  expect(current).toBe('loading');
  expect(mocks.reads).toHaveLength(2);
  mocks.reads[1].reject(new mocks.BotCommandValuesError('timeout', true));
  await settle();
  expect(current).toBeUndefined();
  // The client counted the timeout itself.
  expect(mocks.trackError).toHaveBeenCalledTimes(1);
});

it('a read finishes and fills the cache after the popup is gone', async () => {
  await at(FORGET);
  act(() => renderer?.unmount());
  renderer = null;
  await answer(mocks.reads[0], NAMES);
  await at(FORGET);
  expect(current).toEqual(NAMES);
});

it('each argument is read and kept apart', async () => {
  await at(FORGET);
  await answer(mocks.reads[0], NAMES);
  await at({ names: ['unban'], index: 1 });
  expect(current).toBe('loading');
  expect(mocks.reads[1].args).toMatchObject({ names: ['unban'], index: 1 });
});

it('sends nothing while argument completion is off', async () => {
  await at(FORGET, false);
  expect(current).toBeUndefined();
  expect(mocks.reads).toHaveLength(0);
});
