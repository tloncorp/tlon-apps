import { Platform, type TurboModule, TurboModuleRegistry } from 'react-native';

import { createProfileScope } from './profileScope';
import type { NativeProfileStore } from './profileSession';

type ProfileModule = TurboModule & NativeProfileStore;

// Evaluated exactly once per React runtime, including headless background work.
// A late write cannot follow a mutable pointer into the next ship's store.
export const profiles =
  Platform.OS === 'android' || Platform.OS === 'ios'
    ? TurboModuleRegistry.get<ProfileModule>('ShipProfiles')
    : null;

export const activeProfile = createProfileScope(profiles?.getProfileId());
