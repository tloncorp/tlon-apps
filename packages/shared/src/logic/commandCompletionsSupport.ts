import { COMMAND_COMPLETIONS_MIN_GROUPS_VERSION } from '@tloncorp/api/lib/deskVersion';

import { isVersionBelow, parseVersion } from './semver';

export { COMMAND_COMPLETIONS_MIN_GROUPS_VERSION };

// Whether a backend at the given groups version reads the values of a
// trusted bot's live command argument from the bot. Conservative, like
// deskVersionSupportsBuckets: a version that isn't fully valid semver reads
// as unsupported.
export function deskVersionSupportsCommandCompletions(
  groupsVersion?: string | null
): boolean {
  if (!groupsVersion || parseVersion(groupsVersion) === null) {
    return false;
  }
  return !isVersionBelow(groupsVersion, COMMAND_COMPLETIONS_MIN_GROUPS_VERSION);
}
