import AsyncStorage from '@react-native-async-storage/async-storage';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { clearLastNotificationResponseAsync } from 'expo-notifications';
import { Appearance } from 'react-native';

import {
  getShipDirectory,
  type ShipDirectory,
  type ShipLoginType,
  shipProfiles,
} from './shipProfiles';

type Selection =
  | { target: string }
  | { adding: ShipLoginType }
  | { remove: true; target?: string };

let switching = false;

// Each React runtime owns exactly one DB, client, set of subscriptions and
// query cache. Never repoint a running client or reuse its work queues.
export async function changeShip(
  selection: Selection,
  onRemoved?: (outgoing: ShipDirectory) => void
) {
  const directory = getShipDirectory();
  if (!shipProfiles || !directory || switching) return;
  if (directory.active !== db.activeProfile.id) return;
  switching = true;
  try {
    const remove = 'remove' in selection;
    const target =
      ('target' in selection && selection.target) ||
      (remove
        ? (directory.returnTo ??
          directory.profiles.find((item) => item.id !== directory.active)?.id)
        : undefined) ||
      '';
    if (
      (target && !directory.profiles.some((item) => item.id === target)) ||
      target === directory.active ||
      ('adding' in selection &&
        selection.adding === 'hosted' &&
        directory.profiles.some((item) => item.authType === 'hosted'))
    ) {
      throw new Error('Your ship list changed. Open the list and try again.');
    }
    // An unavailable foreground scene or a failed secure write can reject
    // selection. Keep the client and all of its credentials until it commits.
    await db.shipInfo.getValue(true);
    await shipProfiles.select(
      target,
      'adding' in selection ? selection.adding : null,
      remove,
      Appearance.getColorScheme() === 'dark'
    );
  } catch (error) {
    switching = false;
    throw error;
  }

  try {
    store.removeClient();
    await clearLastNotificationResponseAsync().catch(() => {});
    if ('remove' in selection) {
      onRemoved?.(directory);
      await db.clearSessionStorageItems();
      // Dynamic drafts may not have been instantiated in this runtime.
      const keys = await AsyncStorage.getAllKeys();
      const owned = keys.filter(
        (key) =>
          db.activeProfile.ownsKey(key) &&
          (directory.active !== 'legacy' || key.startsWith('draft-'))
      );
      if (owned.length) await AsyncStorage.multiRemove(owned);
    }
  } finally {
    // The old runtime is retired. Even if a draft can't be deleted, it must
    // never resume with a different native selection.
    shipProfiles.reloadAfterSelection();
  }
}
