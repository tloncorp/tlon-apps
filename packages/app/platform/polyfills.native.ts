import { Blob } from 'expo-blob';
import { Platform } from 'react-native';

import { createShipFetch } from '../lib/shipFetch';
import { shipProfiles } from '../lib/shipProfiles';

let installed = false;

// Kept as a function for parity with the web polyfills entrypoint (a no-op
// there) so the shared client setup can call it on both platforms. On native it
// installs expo-blob's spec-compliant Blob as the global: expo/fetch (the global
// fetch since SDK 56's winter runtime) and our upload paths construct blobs
// from binary data, which React Native's built-in Blob rejects.
export const initializePolyfills = () => {
  globalThis.Blob = Blob as unknown as typeof globalThis.Blob;
  if (!installed && Platform.OS === 'ios' && shipProfiles?.cookieForURL) {
    globalThis.fetch = createShipFetch(
      globalThis.fetch,
      (url) => shipProfiles?.cookieForURL?.(url) ?? ''
    );
    installed = true;
  }
};
