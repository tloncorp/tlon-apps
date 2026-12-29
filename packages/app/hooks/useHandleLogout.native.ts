import { AnalyticsEvent, createDevLogger, trackEvent } from '@tloncorp/shared';
import { resetQueryCache } from '@tloncorp/shared';
import { clearSessionStorageItems } from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import {
  clearLastNotificationResponseAsync,
  dismissAllNotificationsAsync,
  setBadgeCountAsync,
} from 'expo-notifications';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { useBranch } from '../contexts/branch';
import { useShip } from '../contexts/ship';
import { logoutBucketUploads } from '../features/buckets/bucketUploadJobs';
import { resetBotSettingsDraft } from '../features/settings/bot/useBotSettingsDraft';
import {
  cancelNodeResumeNudge,
  unregisterNotificationToken,
} from '../lib/notifications';
import { resetNavigationRestored } from '../navigation/navigationRestore';
import { useClearTelemetryConfig } from './useTelemetry';

const logger = createDevLogger('logout', true);

export function useHandleLogout({ resetDb }: { resetDb: () => void }) {
  const { clearShip, contactId } = useShip();
  const { clearLure, clearDeepLink } = useBranch();
  const clearTelemetry = useClearTelemetryConfig();

  const handleLogout = useCallback(async () => {
    const stoppingUploads = logoutBucketUploads(contactId);
    resetQueryCache();
    store.removeClient();
    clearShip();
    unregisterNotificationToken();

    // A target held while the desk notice was up must not be consumed by the
    // next login (TLON-6531).
    try {
      await Promise.all([
        clearLastNotificationResponseAsync(),
        // Android dismisses in clearUrbit, serialized with native posting.
        Platform.OS === 'ios' && dismissAllNotificationsAsync(),
        Platform.OS === 'ios' && setBadgeCountAsync(0),
      ]);
    } catch (error) {
      logger.trackError(AnalyticsEvent.ErrorNotificationService, {
        context: 'Failed to clear notifications on logout',
        error,
      });
    }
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
    await stoppingUploads;
    if (!resetDb) {
      logger.trackError('could not reset db on logout');
      return;
    }
    // delay DB reset to next tick to avoid race conditions
    setTimeout(() => resetDb());
  }, [clearDeepLink, clearLure, clearShip, contactId, resetDb, clearTelemetry]);

  return handleLogout;
}
