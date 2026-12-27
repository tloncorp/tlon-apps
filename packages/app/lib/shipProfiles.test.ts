import { describe, expect, it, vi } from 'vitest';

import {
  canRegisterPush,
  checkShipLogin,
  type ShipDirectory,
} from './shipProfiles';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));

const directory: ShipDirectory = {
  active: 'pending',
  profiles: [
    { id: '1', ship: 'zod', authType: 'hosted' },
    { id: '2', ship: 'nec', authType: 'self' },
  ],
};

describe('ship login rules', () => {
  it('keeps push registration with its owner through a switch and an add', () => {
    expect(canRegisterPush()).toBe(true);
    expect(canRegisterPush({ ...directory, owner: '1', active: '1' })).toBe(
      true
    );
    expect(canRegisterPush({ ...directory, owner: '1', active: '2' })).toBe(
      false
    );
    expect(canRegisterPush({ ...directory, adding: 'hosted' })).toBe(false);
  });

  it('permits additional independent self-hosted ships', () => {
    expect(() =>
      checkShipLogin('~bud', 'self', { ...directory, adding: 'self' })
    ).not.toThrow();
  });

  it('allows one hosted login in either order', () => {
    expect(() => checkShipLogin('bud', 'hosted', directory)).toThrow(
      'Only one'
    );
    expect(() =>
      checkShipLogin('bud', 'hosted', {
        ...directory,
        profiles: directory.profiles.slice(1),
      })
    ).not.toThrow();
    expect(() =>
      checkShipLogin('~zod', 'hosted', { ...directory, active: '1' })
    ).not.toThrow();
  });

  it('rejects duplicate identities even when entered with another URL or method', () => {
    expect(() => checkShipLogin('~nec', 'self', directory)).toThrow('already');
    expect(() => checkShipLogin('zod', 'self', directory)).toThrow('already');
    expect(() =>
      checkShipLogin('bud', 'self', { ...directory, active: '2' })
    ).toThrow('replacing');
  });

  it('does not change the kind of a pending login', () => {
    expect(() =>
      checkShipLogin('bud', 'hosted', { ...directory, adding: 'self' })
    ).toThrow('another sign-in method');
  });

  it('checks the returned cookie before publishing the login', () => {
    const selected = { ...directory, active: '1' };
    expect(() =>
      checkShipLogin('zod', 'hosted', selected, 'urbauth-~nec=other')
    ).toThrow('another identity');
    expect(() =>
      checkShipLogin('~zod', 'hosted', selected, 'urbauth-~zod=match')
    ).not.toThrow();
  });
});
