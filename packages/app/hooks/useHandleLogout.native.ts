import { AnalyticsEvent, createDevLogger, trackEvent } from '@tloncorp/shared';
import { resetQueryCache } from '@tloncorp/shared';
import { clearSessionStorageItems } from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { clearLastNotificationResponseAsync } from 'expo-notifications';
import { useCallback } from 'react';

import { useBranch } from '../contexts/branch';
import { useShip } from '../contexts/ship';
import { resetUploadQueue } from '../features/buckets/bucketUploadQueue';
import { resetBotSettingsDraft } from '../features/settings/bot/useBotSettingsDraft';
import { changeShip } from '../lib/changeShip.native';
import { shipProfiles } from '../lib/shipProfiles';
import { cancelNodeResumeNudge } from '../lib/notifications';
import { resetNavigationRestored } from '../navigation/navigationRestore';
import { useClearTelemetryConfig } from './useTelemetry';

const logger = createDevLogger('logout', true);

export function useHandleLogout({ resetDb }: { resetDb: () => void }) {
  const { clearShip } = useShip();
  const { clearLure, clearDeepLink } = useBranch();
  const clearTelemetry = useClearTelemetryConfig();

  const handleLogout = useCallback(async () => {
    if (shipProfiles) {
      // Native retires this host after committing the selection. Its in-memory
      // state goes away with it. Only do the external cleanup after that commit.
      await changeShip({ remove: true }, (outgoing) => {
        trackEvent(AnalyticsEvent.LogoutCompleted);
        void clearTelemetry();
        void cancelNodeResumeNudge(outgoing);
        resetUploadQueue();
      });
      return;
    }
    // A target held while the desk notice was up must not be consumed by the
    // next login (TLON-6531).
    try {
      await clearLastNotificationResponseAsync();
    } catch (error) {
      logger.trackError(AnalyticsEvent.ErrorNotificationService, {
        context: 'Failed to clear last notification response on logout',
        error,
      });
    }
    resetQueryCache();
    store.removeClient();
    clearShip();
    clearLure();
    clearDeepLink();
    trackEvent(AnalyticsEvent.LogoutCompleted);
    clearTelemetry();
    clearSessionStorageItems();
    store.updateSession(null);
    store.clearSyncStartLock();
    cancelNodeResumeNudge();
    resetBotSettingsDraft();
    resetNavigationRestored();
    // Queued Bucket uploads belong to this account; the next must not run them.
    resetUploadQueue();
    if (!resetDb) {
      logger.trackError('could not reset db on logout');
      return;
    }
    // delay DB reset to next tick to avoid race conditions
    setTimeout(() => resetDb());
  }, [clearDeepLink, clearLure, clearShip, resetDb, clearTelemetry]);

  return handleLogout;
}
