import { configureUrbitClient } from '@tloncorp/app/hooks/useConfigureUrbitClient';
import {
  abandonDbInit,
  ensureDbReadyForBackgroundSync,
} from '@tloncorp/app/lib/nativeDb';
import { discoverContactsAndNotify } from '@tloncorp/app/lib/notifications';
import { getShipDirectory } from '@tloncorp/app/lib/shipProfiles';
import {
  SyncPriority,
  createDevLogger,
  flushErrorLogger,
  syncSince,
} from '@tloncorp/shared';
import { storage } from '@tloncorp/shared/db';
import * as BackgroundFetch from 'expo-background-fetch';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { v4 as uuidv4 } from 'uuid';

import { refreshHostingAuth } from './hostingAuth';
import { checkOtherShips } from './shipAlerts';

const logger = createDevLogger('backgroundSync', true);

// Wall-clock. A hung wait would strand the task, and Android schedules the
// next run only once this one returns. iOS runs it as an app-refresh task with
// about 30 s in total, so the bound leaves headroom for abandonDbInit, the
// capped telemetry flush and the return before iOS expires the task. Android's
// WorkManager budget is far larger and is not the constraint.
export const DB_READY_TIMEOUT_MS = 20_000;

async function waitForDbReady(): Promise<boolean | 'timeout'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      ensureDbReadyForBackgroundSync(),
      new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), DB_READY_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// Flush telemetry so events are sent now, not deferred until next foreground:
// the OS may suspend the process as soon as the task returns.
async function flushTelemetry() {
  await Promise.race([
    flushErrorLogger(),
    new Promise<void>((resolve) => setTimeout(resolve, 500)),
  ]).catch(() => {});
}

async function performSync(): Promise<BackgroundTask.BackgroundTaskResult> {
  const dbReady = await waitForDbReady();
  if (dbReady === 'timeout') {
    // Detach the pending init so the next task or foreground start begins
    // fresh instead of rejoining it for another full wait.
    const abandonOutcome = abandonDbInit();
    logger.trackError('Background sync failed', {
      context: 'db readiness timed out',
      timeoutMs: DB_READY_TIMEOUT_MS,
      abandonOutcome,
    });
    await flushTelemetry();
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
  if (!dbReady) {
    logger.trackEvent('Skipping background sync', {
      context: 'cache recovery requires foreground',
    });
    return BackgroundTask.BackgroundTaskResult.Success;
  }
  const taskExecutionId = uuidv4();
  logger.trackEvent('Initiating background sync', { taskExecutionId });
  const timings: Record<string, number> = {
    start: Date.now(),
  };
  const [shipInfo, hostingAuthToken] = await Promise.all([
    storage.shipInfo.getValue(true),
    storage.hostingAuthToken.getValue(true),
  ]);
  if (shipInfo == null) {
    logger.trackEvent('Skipping background sync', {
      context: 'no ship info',
      taskExecutionId,
    });
    return BackgroundTask.BackgroundTaskResult.Success;
  }

  if (
    shipInfo.ship == null ||
    shipInfo.shipUrl == null ||
    shipInfo.authType == null
  ) {
    logger.trackEvent('Skipping background sync', {
      context: 'incomplete auth',
      taskExecutionId,
    });
    return BackgroundTask.BackgroundTaskResult.Success;
  }

  let result: 'success' | 'error' | 'skipped' = 'error';

  try {
    const authStart = Date.now();
    const hostingAuth = await refreshHostingAuth({
      authType: shipInfo.authType,
    });
    timings.authDuration = Date.now() - authStart;

    if (hostingAuth === 'expired') {
      logger.trackEvent('Skipping background sync', {
        context: 'hosting auth expired',
        taskExecutionId,
      });
      result = 'skipped';
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    // The heartbeat can outlive logout or an account switch. Wait for pending
    // storage writes before deciding whether this task still owns the session.
    const [currentShipInfo, currentHostingAuthToken] = await Promise.all([
      storage.shipInfo.getValue(true),
      storage.hostingAuthToken.getValue(true),
    ]);
    if (
      currentShipInfo?.ship !== shipInfo.ship ||
      currentShipInfo?.shipUrl !== shipInfo.shipUrl ||
      currentShipInfo?.authType !== shipInfo.authType ||
      currentShipInfo?.authCookie !== shipInfo.authCookie ||
      currentHostingAuthToken !== hostingAuthToken
    ) {
      logger.trackEvent('Skipping background sync', {
        context: 'session changed during hosting auth check',
        taskExecutionId,
      });
      result = 'skipped';
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    logger.trackEvent('Configuring urbit client...');
    configureUrbitClient({
      ship: shipInfo.ship,
      shipUrl: shipInfo.shipUrl,
      authType: shipInfo.authType,
    });

    const changesStart = Date.now();
    const syncResult = await syncSince({
      callCtx: { cause: 'background-sync', taskExecutionId },
      syncCtx: {
        priority: SyncPriority.High,
      },
    });
    timings.changesDuration = Date.now() - changesStart;

    // Run lanyard contact discovery as part of the bg cycle so new
    // matches surface even if the user hasn't opened the app recently.
    const discoveryStart = Date.now();
    const { newMatchCount, didSucceed: discoverySucceeded } =
      await discoverContactsAndNotify({
        context: { taskExecutionId },
      });
    timings.discoveryDuration = Date.now() - discoveryStart;
    if (newMatchCount > 0 && discoverySucceeded) {
      logger.trackEvent('New matches notification', {
        count: newMatchCount,
        taskExecutionId,
      });
    }

    const didSucceed = syncResult === 'success' && discoverySucceeded;
    result = didSucceed ? 'success' : 'error';
    logger.trackEvent(
      didSucceed ? 'Background sync complete' : 'Background sync failed',
      { taskExecutionId, syncResult, discoverySucceeded }
    );
    return didSucceed
      ? BackgroundTask.BackgroundTaskResult.Success
      : BackgroundTask.BackgroundTaskResult.Failed;
  } catch (err) {
    logger.trackError('Background sync failed', {
      error: err instanceof Error ? err : undefined,
      taskExecutionId,
    });
    return BackgroundTask.BackgroundTaskResult.Failed;
  } finally {
    logger.trackEvent('Background sync timing', {
      duration: Date.now() - timings.start,
      authDuration: timings.authDuration,
      changesDuration: timings.changesDuration,
      discoveryDuration: timings.discoveryDuration,
      taskExecutionId,
      didSucceed: result === 'success',
      result,
    });
    await flushTelemetry();
  }
}

const TASK_ID = 'tlon:backgroundSync:v2';

export async function removeLegacyTasks() {
  try {
    const registered = await TaskManager.getRegisteredTasksAsync();
    const toRemove = registered.filter((task) => task.taskName !== TASK_ID);
    await Promise.all(
      toRemove.map(async (task) => {
        logger.trackEvent('Removing legacy background task', {
          taskId: task.taskName,
        });
        await TaskManager.unregisterTaskAsync(task.taskName);
        await BackgroundFetch.unregisterTaskAsync(task.taskName);
        await BackgroundTask.unregisterTaskAsync(task.taskName);
      })
    );
  } catch (e) {
    logger.trackEvent('Failed to remove legacy background tasks', {
      errorMessage: e instanceof Error ? e.message : e,
    });
  }
}

export function initializeBackgroundSync() {
  TaskManager.defineTask<Record<string, unknown>>(
    TASK_ID,
    async ({ error }): Promise<BackgroundTask.BackgroundTaskResult> => {
      logger.trackEvent('Running background task');
      if (error) {
        logger.trackError(`Failed background task`, {
          error,
          context: 'called with error',
        });
        return BackgroundTask.BackgroundTaskResult.Failed;
      }

      try {
        // A background launch before first unlock has no selected database.
        if (getShipDirectory()?.active === 'locked') {
          return BackgroundTask.BackgroundTaskResult.Success;
        }
        const [result] = await Promise.all([performSync(), checkOtherShips()]);
        return result;
      } catch (err) {
        logger.trackError('Failed background task', {
          error: err instanceof Error ? err : undefined,
          context: 'catch',
        });
        return BackgroundTask.BackgroundTaskResult.Failed;
      }
    }
  );
}

export async function registerBackgroundSyncTask() {
  await removeLegacyTasks();

  try {
    if (await TaskManager.isTaskRegisteredAsync(TASK_ID)) {
      logger.trackEvent('Background sync task is registered');
    } else {
      logger.trackEvent(
        'Background sync task is not registered, registering now'
      );
      await BackgroundTask.registerTaskAsync(TASK_ID, {
        // Uses expo-notification default - at time of writing, 10 minutes on
        // Android, system minimum on iOS (10-15 minutes)
        // minimumInterval: 15 * 60,
      });
      logger.trackEvent('Background sync task is registered');
    }
    const status = await TaskManager.getRegisteredTasksAsync();
    logger.trackEvent('Current registered tasks:', {
      tasks: status,
    });
  } catch (err) {
    logger.trackError(
      'Failed to register background task',
      err instanceof Error ? err : undefined
    );
  }
}
