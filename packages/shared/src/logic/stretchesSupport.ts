import { STRETCHES_MIN_GROUPS_VERSION } from '@tloncorp/api/lib/deskVersion';

import { isVersionBelow, parseVersion } from './semver';

export { STRETCHES_MIN_GROUPS_VERSION };

// Whether a backend at the given groups version runs %stretches. A version
// that isn't fully valid semver reads as unsupported, which keeps the
// client's own grouping that every desk allows.
export function deskVersionSupportsStretches(
  groupsVersion?: string | null
): boolean {
  if (!groupsVersion || parseVersion(groupsVersion) === null) {
    return false;
  }
  return !isVersionBelow(groupsVersion, STRETCHES_MIN_GROUPS_VERSION);
}
