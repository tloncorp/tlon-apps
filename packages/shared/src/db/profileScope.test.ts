import { describe, expect, it } from 'vitest';

import { createProfileScope } from './profileScope';

function fixture() {
  const values = new Map<string, string>();
  const storage = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: async (key: string) => {
      values.delete(key);
    },
  };
  return { values, storage };
}

describe('native ship storage', () => {
  it('adopts the original login and isolates delayed writes, drafts and secrets', async () => {
    const { values, storage } = fixture();
    const original = createProfileScope('legacy');
    const next = createProfileScope('abc-123');
    const a = original.scope(storage);
    const b = next.scope(storage);
    expect(original.databaseName).toBe('tlon.sqlite');
    expect(next.databaseName).toBe('tlon-abc-123.sqlite');
    for (const key of [
      'draft-~zod',
      'nativeLocalCacheGeneration',
      'hostingToken',
      'nodeAccessCode',
      'store',
      'lastNavigationState',
    ]) {
      values.set(key, 'original');
      expect(await a.getItem(key)).toBe('original');
      expect(await b.getItem(key)).toBeNull();
      await b.setItem(key, 'other');
      await a.setItem(key, 'late');
      expect(await b.getItem(key)).toBe('other');
      await b.removeItem(key);
      expect(await a.getItem(key)).toBe('late');
    }
  });

  it('keeps installation markers out of account cleanup', async () => {
    const { storage } = fixture();
    const a = createProfileScope('legacy');
    const b = createProfileScope('b');
    await a.scope(storage).setItem('deferredInviteChecked', 'true');
    expect(await b.scope(storage).getItem('deferredInviteChecked')).toBe(
      'true'
    );
    expect(a.ownsKey('deferredInviteChecked')).toBe(false);
    expect(a.ownsKey('ship.b.draft')).toBe(false);
    expect(b.ownsKey('ship.b.draft')).toBe(true);
    expect(b.ownsKey('ship.bb.draft')).toBe(false);
    expect(() => createProfileScope('../other')).toThrow();
  });
});
