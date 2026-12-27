import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ShipDirectory } from './shipProfiles';

const state = vi.hoisted(() => ({
  directory: {} as ShipDirectory,
  profile: 'first',
  waitForWrites: vi.fn(),
  clear: vi.fn(),
  remove: vi.fn(),
  stop: vi.fn(),
  select: vi.fn(),
}));

vi.mock('./shipProfiles', () => ({
  getShipDirectory: () => state.directory,
  shipProfiles: { select: state.select },
}));
vi.mock('@tloncorp/shared/db', () => ({
  activeProfile: {
    get id() {
      return state.profile;
    },
    ownsKey: (key: string) => key.startsWith('ship.' + state.profile + '.'),
  },
  shipInfo: { getValue: state.waitForWrites },
  clearSessionStorageItems: state.clear,
}));
vi.mock('@tloncorp/shared/store', () => ({ removeClient: state.stop }));
vi.mock('expo-notifications', () => ({
  clearLastNotificationResponseAsync: async () => {},
}));
vi.mock('react-native', () => ({
  Appearance: { getColorScheme: () => 'dark' },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getAllKeys: async () => [
      'ship.second.draft',
      'ship.first.draft',
      'ship.new.store',
      'lastAppVersion',
    ],
    multiRemove: state.remove,
  },
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  state.profile = 'first';
  state.directory = {
    active: 'first',
    profiles: [
      { id: 'first', ship: 'zod', authType: 'self' },
      { id: 'second', ship: 'nec', authType: 'hosted' },
    ],
  };
});

describe('switching Android runtimes', () => {
  it('allows a single handoff and never runs sign-out cleanup on a switch', async () => {
    const { changeShip } = await import('./changeShip.native');
    await Promise.all([
      changeShip({ target: 'second' }),
      changeShip({ adding: 'self' }),
    ]);
    expect(state.waitForWrites).toHaveBeenCalledWith(true);
    expect(state.clear).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
    expect(state.stop).toHaveBeenCalledTimes(1);
    expect(state.select).toHaveBeenCalledTimes(1);
    expect(state.select).toHaveBeenCalledWith('second', null, false, true);
  });

  it('preserves the source session while entering a new self-hosted login', async () => {
    const { changeShip } = await import('./changeShip.native');
    await changeShip({ adding: 'self' });
    expect(state.clear).not.toHaveBeenCalled();
    expect(state.select).toHaveBeenCalledWith('', 'self', false, true);
  });

  it('cancels an unfinished sign-in back to its origin', async () => {
    const { changeShip } = await import('./changeShip.native');
    state.directory.adding = 'self';
    state.directory.returnTo = 'second';
    state.directory.active = state.profile = 'new';
    await changeShip({ remove: true });
    expect(state.remove).toHaveBeenCalledWith(['ship.new.store']);
    expect(state.select).toHaveBeenCalledWith('second', null, true, true);
  });

  it('removes only the active profile and its unmounted drafts', async () => {
    const { changeShip } = await import('./changeShip.native');
    await changeShip({ remove: true });
    expect(state.clear).toHaveBeenCalledOnce();
    expect(state.remove).toHaveBeenCalledWith(['ship.first.draft']);
    expect(state.select).toHaveBeenCalledWith('second', null, true, true);
  });

  it('ignores a callback from a retired activation', async () => {
    const { changeShip } = await import('./changeShip.native');
    state.directory.active = 'second';
    await changeShip({ remove: true });
    expect(state.clear).not.toHaveBeenCalled();
    expect(state.stop).not.toHaveBeenCalled();
    expect(state.select).not.toHaveBeenCalled();
  });

  it('rejects stale choices before cleanup and lets a valid choice retry', async () => {
    const { changeShip } = await import('./changeShip.native');
    await expect(
      changeShip({ remove: true, target: 'unknown' })
    ).rejects.toThrow();
    await expect(changeShip({ adding: 'hosted' })).rejects.toThrow();
    expect(state.stop).not.toHaveBeenCalled();
    expect(state.clear).not.toHaveBeenCalled();
    await changeShip({ target: 'second' });
    expect(state.select).toHaveBeenCalledOnce();
  });
});
