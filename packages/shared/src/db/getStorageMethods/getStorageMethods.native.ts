import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { profileSessionStorage } from '../profileSession';
import { activeProfile, profiles } from '../activeProfile';
import { BinaryStorageValue, GetStorageMethods, StorageMethods } from './types';

export const getStorageMethods: GetStorageMethods = ({ isSecure, key }) => {
  if (profiles && key === 'store') {
    return profileSessionStorage(profiles, AsyncStorage);
  }
  if (isSecure) {
    return activeProfile.scope({
      getItem: SecureStore.getItemAsync,
      setItem: async (key: string, value: string) => {
        // Legacy clients used delete/set for the iOS accessibility migration.
        // The bundled SecureStore updates accessibility in place. Never leave
        // a window where a runtime switch can interrupt a credential write.
        if (!profiles) {
          try {
            await SecureStore.deleteItemAsync(key);
          } catch {
            // Ignore a missing key.
          }
        }
        return SecureStore.setItemAsync(key, value, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
        });
      },
      removeItem: SecureStore.deleteItemAsync,
    });
  }

  return activeProfile.scope(AsyncStorage);
};

// Only the web database snapshot uses binary storage.
export const largeBinaryStorage: StorageMethods<BinaryStorageValue> | null =
  null;
