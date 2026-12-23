import { FETCH_IMAGE_MIN_GROUPS_VERSION } from '@tloncorp/api/lib/deskVersion';

import { isVersionBelow, parseVersion } from './semver';

export { FETCH_IMAGE_MIN_GROUPS_VERSION };

// Whether a backend at the given groups version serves %fetch's image mode.
// Conservative: a version that isn't fully valid semver reads as unsupported.
export function deskVersionServesFetchImage(
  groupsVersion?: string | null
): boolean {
  if (!groupsVersion || parseVersion(groupsVersion) === null) {
    return false;
  }
  return !isVersionBelow(groupsVersion, FETCH_IMAGE_MIN_GROUPS_VERSION);
}
