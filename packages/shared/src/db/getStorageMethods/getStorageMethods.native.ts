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
        // iOS migration for keychainAccessible (expo/expo#23924). A runtime
        // switch must not interrupt an Android write between delete and set.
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
