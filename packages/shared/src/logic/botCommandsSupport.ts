import { BOT_COMMANDS_MIN_GROUPS_VERSION } from '@tloncorp/api/lib/deskVersion';

import { isVersionBelow, parseVersion } from './semver';

export { BOT_COMMANDS_MIN_GROUPS_VERSION };

// Whether a backend at the given groups version serves the slash command
// lists %steward mirrors from its trusted bots. Conservative, like
// deskVersionSupportsBuckets: a version that isn't fully valid semver reads
// as unsupported.
export function deskVersionSupportsBotCommands(
  groupsVersion?: string | null
): boolean {
  if (!groupsVersion || parseVersion(groupsVersion) === null) {
    return false;
  }
  return !isVersionBelow(groupsVersion, BOT_COMMANDS_MIN_GROUPS_VERSION);
}
