// TODO: Seems like we need something totally different for web than this.
// Branch context and methods removed here because a) it's not used and
// b) it breaks the web build because it relies on react-native-branch,
// which isn't made for web.
import { AnalyticsEvent, createDevLogger, trackEvent } from '@tloncorp/shared';
import { clearAuthInfo, isElectronEnv } from '@tloncorp/shared';
import { resetQueryCache } from '@tloncorp/shared';
import { clearSessionStorageItems } from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useCallback } from 'react';

import { useShip } from '../contexts/ship';
import { logoutBucketUploads } from '../features/buckets/bucketUploadJobs';
import { resetBotSettingsDraft } from '../features/settings/bot/useBotSettingsDraft';
import { cancelNodeResumeNudge } from '../lib/notifications';
import { resetNavigationRestored } from '../navigation/navigationRestore';

const logger = createDevLogger('logout', true);

export function useHandleLogout({ resetDb }: { resetDb?: () => void }) {
  const { clearShip, contactId } = useShip();

  const handleLogout = useCallback(async () => {
    logger.info('Logging out');
    const stoppingUploads = logoutBucketUploads(contactId);
    resetQueryCache();
    store.removeClient();
    clearShip();
    clearSessionStorageItems();
    store.updateSession(null);
    store.clearSyncStartLock();
    cancelNodeResumeNudge();
    resetBotSettingsDraft();
    resetNavigationRestored();
    await stoppingUploads;

    // Clear Electron stored credentials if in Electron environment
    if (isElectronEnv()) {
      logger.log('Clearing stored auth credentials');
      try {
        await clearAuthInfo();
        logger.log('Cleared stored auth credentials');
      } catch (error) {
        logger.trackError('Failed to clear stored auth info', error);
      }
    }

    if (!resetDb) {
      logger.trackError('could not reset db on logout');
      return;
    }
    trackEvent(AnalyticsEvent.LogoutCompleted);
    // delay DB reset to next tick to avoid race conditions
    setTimeout(() => resetDb());

    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, [clearShip, contactId, resetDb]);

  return handleLogout;
}
