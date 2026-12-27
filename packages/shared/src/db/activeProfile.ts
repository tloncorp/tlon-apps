import { createProfileScope } from './profileScope';
import type { NativeProfileStore } from './profileSession';

export const profiles: NativeProfileStore | null = null;
export const activeProfile = createProfileScope();
