import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { nameToRemember, rememberModelNames } from './rememberedModelNames';

const mocks = vi.hoisted(() => ({
  names: [] as [string, string][],
  readNames: vi.fn(),
  writeNames: vi.fn(),
}));

vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackError: vi.fn() }),
}));
// The rest of the bot model's module, which names nothing.
vi.mock('@tloncorp/shared/store', () => ({}));
vi.mock('../../hooks/useCurrentUser', () => ({}));
vi.mock('../automations/stewardMirror', () => ({
  createStewardMirror: () => ({}),
}));
vi.mock('@tloncorp/shared/db', () => ({
  botModelNames: {
    config: { key: 'botModelNames' },
    getValue: mocks.readNames,
    setValue: mocks.writeNames,
  },
}));

let queryClient: QueryClient;
const cached = () =>
  queryClient.getQueryData<[string, string][]>(['botModelNames']);

beforeEach(() => {
  queryClient = new QueryClient();
  mocks.names = [];
  mocks.readNames.mockReset();
  mocks.readNames.mockImplementation(async () => mocks.names);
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

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('nameToRemember', () => {
  const models = {
    openrouter: [{ id: 'vendor/a', name: 'Vendor: A' }, { id: 'vendor/b' }],
    basic: [{ id: 'vendor/basic', name: 'Listed Basic' }],
  };

  it('takes the title the sheet’s row shows, capped at 128 characters', () => {
    expect(
      nameToRemember({ provider: 'openrouter', model: 'vendor/a' }, models)
    ).toEqual(['openrouter:vendor/a', 'Vendor: A']);
    expect(
      nameToRemember({ provider: 'openrouter', model: 'vendor/b' }, models)
    ).toEqual(['openrouter:vendor/b', 'vendor/b']);
    const long = 'x'.repeat(200);
    expect(
      nameToRemember(
        { provider: 'openrouter', model: 'vendor/a' },
        { openrouter: [{ id: 'vendor/a', name: long }] }
      )?.[1]
    ).toHaveLength(128);
  });

  it('has none for an unlisted model or for Basic', () => {
    expect(
      nameToRemember({ provider: 'openrouter', model: 'vendor/c' }, models)
    ).toBeUndefined();
    expect(
      nameToRemember({ provider: 'basic', model: 'vendor/basic' }, models)
    ).toBeUndefined();
  });
});

describe('rememberModelNames', () => {
  it('keeps the 50 most recently written names, oldest dropped first', async () => {
    mocks.names = Array.from({ length: 50 }, (_, index): [string, string] => [
      `p:m${index}`,
      `M${index}`,
    ]);
    rememberModelNames(queryClient, [
      ['p:m0', 'M0 renamed'],
      ['p:new', 'New'],
    ]);
    await settle();
    expect(mocks.names).toHaveLength(50);
    expect(mocks.names[0]).toEqual(['p:m2', 'M2']);
    expect(mocks.names.slice(-2)).toEqual([
      ['p:m0', 'M0 renamed'],
      ['p:new', 'New'],
    ]);
  });

  it('writes nothing when every name is already stored', async () => {
    mocks.names = [['p:a', 'A']];
    rememberModelNames(queryClient, [['p:a', 'A'], undefined]);
    await settle();
    expect(mocks.writeNames).not.toHaveBeenCalled();
    rememberModelNames(queryClient, [undefined]);
    await settle();
    expect(mocks.readNames).toHaveBeenCalledTimes(1);
  });

  it('updates a read query at once, under the same bound, before storage is written', async () => {
    const stored = Array.from({ length: 50 }, (_, index): [string, string] => [
      `p:m${index}`,
      `M${index}`,
    ]);
    mocks.names = stored;
    queryClient.setQueryData(['botModelNames'], stored);
    rememberModelNames(queryClient, [['p:new', 'New']]);
    expect(cached()).toHaveLength(50);
    expect(cached()![0]).toEqual(['p:m1', 'M1']);
    expect(cached()!.at(-1)).toEqual(['p:new', 'New']);
    await settle();
    expect(mocks.names).toEqual(cached());
  });

  it('skips storage when the query already holds every name', async () => {
    queryClient.setQueryData(['botModelNames'], [['p:a', 'A']]);
    rememberModelNames(queryClient, [['p:a', 'A']]);
    await settle();
    expect(mocks.readNames).not.toHaveBeenCalled();
    expect(mocks.writeNames).not.toHaveBeenCalled();
  });

  it('leaves an unread query to the storage write', async () => {
    rememberModelNames(queryClient, [['p:a', 'A']]);
    expect(cached()).toBeUndefined();
    await settle();
    expect(mocks.names).toEqual([['p:a', 'A']]);
  });
});
