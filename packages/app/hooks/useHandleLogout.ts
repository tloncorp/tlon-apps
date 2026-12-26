// TODO: Seems like we need something totally different for web than this.
// Branch context and methods removed here because a) it's not used and
// b) it breaks the web build because it relies on react-native-branch,
// which isn't made for web.
import { invoke, isTauri } from '@tauri-apps/api/core';
import {
  AnalyticsEvent,
  createDevLogger,
  resetQueryCache,
  trackEvent,
} from '@tloncorp/shared';
import { clearSessionStorageItems } from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useToast } from '@tloncorp/ui';
import { useCallback } from 'react';

import { useShip } from '../contexts/ship';
import { resetUploadQueue } from '../features/buckets/bucketUploadQueue';
import { resetBotSettingsDraft } from '../features/settings/bot/useBotSettingsDraft';
import { cancelNodeResumeNudge } from '../lib/notifications';
import { resetNavigationRestored } from '../navigation/navigationRestore';

const logger = createDevLogger('logout', true);

export function useHandleLogout({ resetDb }: { resetDb?: () => void }) {
  const { clearShip } = useShip();
  const showToast = useToast();

  const handleLogout = useCallback(async () => {
    logger.info('Logging out');
    if (isTauri()) {
      try {
        await invoke('logout');
      } catch (error) {
        logger.trackError('Failed to clear desktop session', { error });
        showToast({
          message:
            'Could not log out. Unlock the system credential store and try again.',
        });
        return;
      }
    }
    resetQueryCache();
    store.removeClient();
    clearShip();
    const cleared = clearSessionStorageItems();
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
    trackEvent(AnalyticsEvent.LogoutCompleted);
    if (isTauri()) {
      try {
        await cleared;
        await resetDb();
      } catch (error) {
        logger.trackError('Failed to clear desktop cache', { error });
      }
      window.location.replace('/');
      return;
    }
    // delay DB reset to next tick to avoid race conditions
    setTimeout(() => resetDb());

    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, [clearShip, resetDb, showToast]);

  return handleLogout;
}
