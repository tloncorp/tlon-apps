import { VENTER_MIN_GROUPS_VERSION } from '@tloncorp/api/lib/deskVersion';

import { isVersionBelow, parseVersion } from './semver';

export { VENTER_MIN_GROUPS_VERSION };

// Whether a backend at the given groups version serves lib/venter HTTP
// endpoints on %groups, %channels, and %chat. A version that isn't fully valid
// semver reads as unsupported, keeping the legacy poke/trackedPoke fallback.
export function deskVersionSupportsVenter(
  groupsVersion?: string | null
): boolean {
  if (!groupsVersion || parseVersion(groupsVersion) === null) {
    return false;
  }
  return !isVersionBelow(groupsVersion, VENTER_MIN_GROUPS_VERSION);
}
