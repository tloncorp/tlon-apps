import type { StorageMethods } from './getStorageMethods/types';

export interface NativeProfileStore {
  getProfileId(): string;
  getSession(): string;
  setSession(value: string): boolean;
}

// Native keeps the ship credential in the same encrypted transaction as the
// account directory. Migrate the old AsyncStorage record only after it has
// been accepted. An interrupted migration can safely run again.
export function profileSessionStorage(
  profiles: NativeProfileStore,
  storage: StorageMethods
): StorageMethods {
  const original = profiles.getProfileId() === 'legacy';
  const save = (value: string) => {
    // Removing a profile already deleted its native session atomically.
    // Clearing the outgoing JS storage must not write to a retired host.
    if (value === 'null' && !profiles.getSession()) return;
    if (!profiles.setSession(value)) {
      throw new Error('This login does not match the selected ship.');
    }
  };
  return {
    async getItem(key) {
      const current = profiles.getSession();
      if (!original) return current || null;
      const legacy = await storage.getItem(key);
      if (!legacy) return profiles.getSession() || null;
      if (!profiles.getSession()) {
        const parsed = JSON.parse(legacy);
        save(JSON.stringify(parsed?.rawData ?? parsed));
      }
      await storage.removeItem(key);
      return profiles.getSession() || null;
    },
    async setItem(key, value) {
      save(value);
      if (original) await storage.removeItem(key);
    },
    async removeItem(key) {
      save('null');
      if (original) await storage.removeItem(key);
    },
  };
}
