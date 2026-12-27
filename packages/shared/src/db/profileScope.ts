import type { StorageMethods } from './getStorageMethods/types';

// Keys consumed once per *installation*. Cursors, migrations, onboarding,
// navigation state, drafts and credentials must all follow the database.
const installationKeys = new Set([
  'deferredInviteChecked',
  'didClearPreviousInstall',
  'lastAppVersion',
]);

export function createProfileScope(id?: string) {
  // The original login keeps its existing SQLite file and key names, including
  // dynamic keys we can't enumerate at upgrade time. Never reuse a removed ID.
  const original = !id || id === 'legacy';
  if (!original && !/^[a-z0-9-]+$/.test(id)) {
    throw new Error('Invalid local ship identifier');
  }
  const prefix = original ? '' : `ship.${id}.`;
  function keyFor(key: string) {
    return installationKeys.has(key) ? key : prefix + key;
  }

  return {
    id,
    databaseName: original ? 'tlon.sqlite' : `tlon-${id}.sqlite`,
    ownsKey: (key: string) =>
      !installationKeys.has(key) &&
      (original ? !key.startsWith('ship.') : key.startsWith(prefix)),
    scope(storage: StorageMethods): StorageMethods {
      return {
        getItem: (key) => storage.getItem(keyFor(key)),
        setItem: (key, value) => storage.setItem(keyFor(key), value),
        removeItem: (key) => storage.removeItem(keyFor(key)),
      };
    },
  };
}
