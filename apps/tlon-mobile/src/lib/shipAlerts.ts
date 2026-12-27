import { activity, entryPath } from '@tloncorp/api/client/requests';
import { getShipDirectory, shipProfiles } from '@tloncorp/app/lib/shipProfiles';

// The native transport reads only notification summaries using each ship's
// own origin and credential. Never configure the active API client for this.
export async function checkOtherShips() {
  if (!shipProfiles || (getShipDirectory()?.profiles.length ?? 0) < 2) return;
  try {
    await shipProfiles.checkActivity(
      entryPath(activity.notifiedV4, {}),
      entryPath(activity.notificationsAllowed, {})
    );
  } catch {
    // Best effort. A failed check must not fail the active ship's sync.
  }
}
