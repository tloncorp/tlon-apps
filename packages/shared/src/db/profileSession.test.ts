import { describe, expect, it, vi } from 'vitest';

import { profileSessionStorage } from './profileSession';

function fixture(id: string, accept = true) {
  let current = '';
  const original = JSON.stringify({ ship: 'zod' });
  const storage = {
    getItem: vi.fn(async () => original),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  };
  const session = profileSessionStorage(
    {
      getProfileId: () => id,
      getSession: () => current,
      setSession: (value) => {
        if (accept) current = value;
        return accept;
      },
    },
    storage
  );
  return { session, storage, original, current: () => current };
}

describe('native session migration', () => {
  it('adopts the legacy session, preferring an already migrated record on retry', async () => {
    const { session, storage, original, current } = fixture('legacy');
    expect(await session.getItem('store')).toBe(original);
    expect(current()).toBe(original);
    expect(storage.removeItem).toHaveBeenCalledWith('store');
    const fresh = JSON.stringify({ ship: 'zod', authCookie: 'fresh' });
    await session.setItem('store', fresh);
    expect(await session.getItem('store')).toBe(fresh);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('does not delete the only copy when migration fails', async () => {
    const { session, storage } = fixture('legacy', false);
    await expect(session.getItem('store')).rejects.toThrow();
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it('can reset an already removed session without writing to a retired host', async () => {
    const { session } = fixture('retired', false);
    await session.setItem('store', 'null');
    await expect(session.setItem('store', '{"ship":"nec"}')).rejects.toThrow();
  });

  it('never imports original credentials into a pending login', async () => {
    const { session, storage } = fixture('other');
    expect(await session.getItem('store')).toBeNull();
    expect(storage.getItem).not.toHaveBeenCalled();
  });
});
