import { BOT_MODELS_MIN_GROUPS_VERSION } from '@tloncorp/api/lib/deskVersion';

import { isVersionBelow, parseVersion } from './semver';

export { BOT_MODELS_MIN_GROUPS_VERSION };

// Whether a backend at the given groups version serves the models %steward
// mirrors from its trusted bots and relays a change to one. Conservative,
// like deskVersionSupportsBuckets: a version that isn't fully valid semver
// reads as unsupported.
export function deskVersionSupportsBotModels(
  groupsVersion?: string | null
): boolean {
  if (!groupsVersion || parseVersion(groupsVersion) === null) {
    return false;
  }
  return !isVersionBelow(groupsVersion, BOT_MODELS_MIN_GROUPS_VERSION);
}
