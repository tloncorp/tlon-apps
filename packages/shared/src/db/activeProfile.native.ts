import { Platform, type TurboModule, TurboModuleRegistry } from 'react-native';

import { createProfileScope } from './profileScope';

interface ProfileModule extends TurboModule {
  getProfileId(): string;
}

// Evaluated exactly once per React runtime, including headless background work.
// A late write cannot follow a mutable pointer into the next ship's store.
const profiles =
  Platform.OS === 'android'
    ? TurboModuleRegistry.get<ProfileModule>('ShipProfiles')
    : null;

export const activeProfile = createProfileScope(profiles?.getProfileId());
