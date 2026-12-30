import { type Mock, beforeEach, expect, test, vi } from 'vitest';

import { enableGroup } from './inviteApi';
import { poke, setDeskServesLureOnReel } from './urbit';

vi.mock('./urbit', async () => {
  const actual = await vi.importActual<typeof import('./urbit')>('./urbit');
  return { ...actual, poke: vi.fn() };
});

const pokedApps = () =>
  (poke as Mock).mock.calls.map(([params]) => (params as { app: string }).app);

beforeEach(() => {
  vi.clearAllMocks();
  setDeskServesLureOnReel(null);
});

test('a desk that serves lure on %reel pokes only %reel', async () => {
  setDeskServesLureOnReel(true);
  const refused = new Error('reel refused');
  (poke as Mock).mockRejectedValueOnce(refused);
  await expect(enableGroup('sunrise')).rejects.toBe(refused);
  expect(pokedApps()).toEqual(['reel']);
});

test('an older desk pokes only %grouper', async () => {
  setDeskServesLureOnReel(false);
  (poke as Mock).mockResolvedValueOnce(1);
  await enableGroup('sunrise');
  expect(pokedApps()).toEqual(['grouper']);
});

test('an unresolved desk tries %reel, then %grouper', async () => {
  (poke as Mock).mockRejectedValueOnce(new Error('timeout'));
  (poke as Mock).mockResolvedValueOnce(1);
  await enableGroup('sunrise');
  expect(pokedApps()).toEqual(['reel', 'grouper']);
});

test('when both fail, the %reel error is kept as the cause', async () => {
  const reelError = new Error('timeout');
  const grouperError = new Error('grouper refused');
  (poke as Mock).mockRejectedValueOnce(reelError);
  (poke as Mock).mockRejectedValueOnce(grouperError);
  const thrown = await enableGroup('sunrise').catch((e: unknown) => e);
  expect(thrown).toBe(grouperError);
  expect((thrown as Error).cause).toBe(reelError);
});
