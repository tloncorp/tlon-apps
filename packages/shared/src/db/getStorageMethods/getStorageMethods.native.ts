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
        // This deletion should be temporary -- we just want to be sure that all
        // keys are initially set with the correct `keychainAccessible` option.
        // see issue here: https://github.com/expo/expo/issues/23924
        try {
          await SecureStore.deleteItemAsync(key);
        } catch (e) {
          // ignore error -- we don't care if it can't be deleted because it doesn't exist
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
