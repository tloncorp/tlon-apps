import { getBotUserIdForUser } from '@tloncorp/api/client/apiUtils';
import { STEWARD_BOTS_MIN_GROUPS_VERSION } from '@tloncorp/api/lib/deskVersion';
import { preSig } from '@tloncorp/api/lib/urbit';

import { isVersionBelow, parseVersion } from './semver';

export { STEWARD_BOTS_MIN_GROUPS_VERSION };

// Whether a backend at the given groups version serves %steward's trusted
// bots. Conservative, like deskVersionSupportsBuckets: a version that isn't
// fully valid semver reads as unsupported.
export function deskVersionSupportsStewardBots(
  groupsVersion?: string | null
): boolean {
  if (!groupsVersion || parseVersion(groupsVersion) === null) {
    return false;
  }
  return !isVersionBelow(groupsVersion, STEWARD_BOTS_MIN_GROUPS_VERSION);
}

// The user's own bot among the ships their %steward trusts, or null. Trust is
// how an owner claims a bot, whoever runs it, so any trusted ship but the
// user's own counts. Hosting trusts the moon it names after the owner; when
// several are trusted that one wins, and otherwise the scry's stable order
// decides.
export function ownBotFromTrusted(
  trustedBots: string[],
  currentUserId: string
): string | null {
  const self = preSig(currentUserId);
  const bots = trustedBots.map(preSig).filter((bot) => bot !== self);
  const hostedBot = getBotUserIdForUser(currentUserId);
  return bots.find((bot) => bot === hostedBot) ?? bots[0] ?? null;
}
