import {
  AnalyticsEvent,
  AnalyticsSeverity,
  createDevLogger,
  isUnreadActivityCleared,
  syncContactDiscovery,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as domain from '@tloncorp/shared/domain';
import * as store from '@tloncorp/shared/store';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { compact } from 'lodash';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { AppStatus, useAppStatusChange } from '../hooks/useAppStatusChange';
import { connectNotifyProvider } from './notificationsApi';

const logger = createDevLogger('notifications', true);

export function initializeNotifications(
  shouldSuppressNotification?: (
    notification: Notifications.Notification
  ) => boolean
) {
  if (Platform.OS !== 'web') {
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        let shouldSuppress = false;
        try {
          shouldSuppress = shouldSuppressNotification?.(notification) ?? false;
        } catch (error) {
          // A malformed or future payload must fail open. Losing a notification
          // is worse than showing one while its channel cannot be identified.
          logger.trackError(
            'Failed to apply notification presentation policy',
            {
              error,
            }
          );
        }

        return {
          shouldShowBanner: !shouldSuppress,
          shouldShowList: !shouldSuppress,
          shouldPlaySound: false,
          shouldSetBadge: !shouldSuppress,
        };
      },
    });
  }
}

/** Returns true if notification permission is thought to be granted, false otherwise */
async function requestNotificationPermissionsIfNeeded(): Promise<boolean> {
  // Fetch current permissions
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  logger.debug('Current push notifications status:', status);
  logger.debug(
    'Can request push notifications again?',
    canAskAgain ? 'Yes' : 'No'
  );

  let isGranted = status === 'granted';
  if (isGranted) {
    logger.trackEvent(AnalyticsEvent.ActionsNotifPermsChecked, {
      isGranted: true,
      canAskAgain,
      $set: { pushNotifsGranted: true },
    });
    return true;
  }

  // Skip if permission not granted and we can't ask again
  if (!isGranted && !canAskAgain) {
    logger.trackEvent(AnalyticsEvent.ActionsNotifPermsChecked, {
      isGranted: false,
      canAskAgain: false,
      $set: { pushNotifsGranted: false },
    });
    return false;
  }

  // Request permission if not already granted
  if (!isGranted) {
    const { status: nextStatus } =
      await Notifications.requestPermissionsAsync();
    isGranted = nextStatus === 'granted';
    logger.debug('New push notifications setting:', nextStatus);
  }

  logger.trackEvent(AnalyticsEvent.ActionsNotifPermsChecked, {
    isGranted,
    canAskAgain,
    $set: { pushNotifsGranted: isGranted },
  });

  return isGranted;
}

export const useNotificationPermissions = (): domain.NotifPerms => {
  const [initialized, setInitialized] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [canAskPermission, setCanAskPermission] = useState(false);

  const checkPermissions = async () => {
    const permissionStatus = await Notifications.getPermissionsAsync();
    setHasPermission(permissionStatus.status === 'granted');
    setCanAskPermission(
      permissionStatus.status === 'undetermined' || permissionStatus.canAskAgain
    );
    if (!initialized) {
      setInitialized(true);
    }
  };

  useEffect(() => {
    checkPermissions();
    const subscription = Notifications.addNotificationResponseReceivedListener(
      () => {
        checkPermissions();
      }
    );

    return () => {
      subscription.remove();
    };
  }, []);

  const requestPermissions = async () => {
    await requestNotificationPermissionsIfNeeded();
    await checkPermissions();
  };

  const openSettings = () => {
    if (Platform.OS === 'ios') {
      Linking.openURL('app-settings:');
    } else {
      Linking.openSettings();
    }
  };

  const handleAppActive = useCallback((status: AppStatus) => {
    if (status === 'active') {
      // if we came back from background, recheck permissions
      checkPermissions();
    }
  }, []);
  useAppStatusChange(handleAppActive);

  return {
    initialized,
    hasPermission,
    canAskPermission,
    requestPermissions,
    openSettings,
  };
};

// Unregister this device only. Removing the ship's notify provider would
// turn pushes off on its other devices too. FCM deletion can need the
// network, so the next registration waits for it, never logout itself.
let tokenReset = Promise.resolve();
let pendingToken: Promise<Notifications.DevicePushToken> | undefined;

export function unregisterNotificationToken() {
  if (domain.getConstants().AUTOMATED_TEST) return;
  // Expo shares a pending device-token request with subsequent callers.
  // The caller reports any failure. Wait for settlement even on rejection.
  tokenReset = Promise.allSettled([tokenReset, pendingToken])
    .then(() => Notifications.unregisterForNotificationsAsync())
    .catch((error) => {
      logger.trackError(AnalyticsEvent.ErrorNotificationService, {
        context: 'Failed to unregister notifications on logout',
        error,
      });
    });
}

export const requestNotificationToken = async () => {
  const registration = tokenReset;
  const isGranted = await requestNotificationPermissionsIfNeeded();
  const env = domain.getConstants();

  // Skip if permission explicitly not granted
  if (!isGranted) {
    return undefined;
  }

  // Automated-test builds have no real APNs/FCM registration. Handing a
  // placeholder to the notify provider makes Twilio reject the binding (error
  // 82005: an apn address must be a nonempty, even-length hex string), once per
  // app launch across the whole nightly suite. Skip registration instead.
  if (env.AUTOMATED_TEST) {
    logger.trackEvent('Skipped notif token registration for automated test');
    return undefined;
  }

  await registration;
  if (registration !== tokenReset) return undefined;
  const request = Notifications.getDevicePushTokenAsync();
  pendingToken = request;
  try {
    const { data: token } = await request;
    // A logout may have happened while the OS was obtaining the token.
    return registration === tokenReset ? (token as string) : undefined;
  } finally {
    if (request === pendingToken) pendingToken = undefined;
  }
};

export const connectNotifications = async () => {
  let token: string | undefined;
  try {
    token = await requestNotificationToken();
  } catch (err) {
    console.error('Error requesting push notifications token:', err);
    if (err instanceof Error) {
      logger.trackError('Notifications Debug', {
        contxt: 'Error requesting push notifications token',
        error: err,
      });
    }
  }

  if (!token) {
    return false;
  }

  try {
    await connectNotifyProvider(token);
    return true;
  } catch (err) {
    console.error('Error connecting push notifications provider:', err);
    if (err instanceof Error) {
      logger.trackError('Notifications Debug', {
        contxt: 'Error connecting push notifications provider',
        error: err,
      });
    }
    return false;
  }
};

const channelIdFromNotification = (notif: Notifications.Notification) => {
  let out: string | null = null;
  if (
    notif.request.trigger &&
    'type' in notif.request.trigger &&
    notif.request.trigger.type === 'push' &&
    typeof notif.request.trigger.payload?.channelId === 'string'
  ) {
    out = notif.request.trigger.payload.channelId;
  }
  if (
    out == null &&
    typeof notif.request.content.data?.channelId === 'string'
  ) {
    out = notif.request.content.data.channelId;
  }
  return out;
};

/**
 * Imprecise method to sync internal unreads with presented notifications.
 * We should move to a serverside badge + dismiss notification system, and remove this.
 */
async function updatePresentedNotifications() {
  if (store.getSession()?.channelStatus !== 'active') {
    // If the session is not active, we can't be sure that our "fully-read"
    // status is up-to-date - e.g. we may have messages that we've received
    // over notifications, but which are not yet synced, in which case the DB
    // looks like we're fully-read, but we have message notifications that we
    // don't want to dismiss.
    return;
  }

  const presentedNotifs = await Notifications.getPresentedNotificationsAsync();
  const allChannelIds = new Set(
    compact(presentedNotifs.map(channelIdFromNotification))
  );

  const fullyReadChannels = new Set<string>();
  for await (const channelId of allChannelIds) {
    const channel = await db.getChannelWithRelations({ id: channelId });
    if (channel?.unread && isUnreadActivityCleared(channel.unread)) {
      fullyReadChannels.add(channelId);
    }
  }

  const notificationsToDelete = presentedNotifs.filter((notif) => {
    const cId = channelIdFromNotification(notif);
    // also delete notifications that have no channel id to avoid stuck notifs
    return cId == null || fullyReadChannels.has(cId);
  });

  await Promise.all(
    notificationsToDelete.map(async (notif) => {
      await Notifications.dismissNotificationAsync(notif.request.identifier);
    })
  );

  // NOTE: removing badging for now
  // const count =
  //   badgeCount ?? (await Notifications.getPresentedNotificationsAsync()).length;
  // await Notifications.setBadgeCountAsync(count);
}

export function useUpdatePresentedNotifications() {
  const { data: unreadCount } = store.useNotifyingUnreadSourceCount();
  useEffect(() => {
    updatePresentedNotifications().catch((err) => {
      console.error('Failed to update presented notifications:', err);
    });
  }, [unreadCount]);
}

// Internal ID for this notification. We use a static ID so we can (1) check
// for existing nudges, and (2) ensure we always overwrite an existing nudge if
// one was not canceled: we don't want two concurrent nudges scheduled.
const NODE_RESUME_NUDGE_ID = 'node-resume-nudge';

const NUDGE_DELAY_SECONDS = 10 * 60; // 10 minutes

export async function scheduleNodeResumeNudge(ship: string) {
  const hasPermission = await requestNotificationPermissionsIfNeeded();
  if (!hasPermission) {
    return;
  }

  // We don't want to reset the timer if it's already scheduled - check for
  // an existing nudge for this ship and bail if one exists.
  const scheduledNotifications =
    await Notifications.getAllScheduledNotificationsAsync();
  const isAlreadyScheduled = scheduledNotifications.some(
    (n) =>
      n.identifier === NODE_RESUME_NUDGE_ID && n.content.data?.ship === ship
  );
  if (isAlreadyScheduled) {
    return;
  }

  await Notifications.scheduleNotificationAsync({
    identifier: NODE_RESUME_NUDGE_ID,
    content: {
      title: 'Your node is now online',
      body: 'Tap here to jump back in',
      data: { ship },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: NUDGE_DELAY_SECONDS,
    },
  });
}
export async function cancelNodeResumeNudge() {
  await Notifications.cancelScheduledNotificationAsync(NODE_RESUME_NUDGE_ID);
}

export async function presentContactMatchNotification({
  contactId,
  name,
}: {
  contactId: string;
  name: string;
}) {
  const hasPermission = await requestNotificationPermissionsIfNeeded();
  if (!hasPermission) {
    return;
  }

  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: `${name} is on Sato`,
      body: 'Tap to say hi',
      data: { type: 'contactMatched', contactId },
    },
    trigger: null,
  });
  logger.log('scheduled contact match notification', {
    notificationId,
    contactId,
  });
}

export async function presentContactsMatchedNotification({
  count,
}: {
  count: number;
}) {
  const hasPermission = await requestNotificationPermissionsIfNeeded();
  if (!hasPermission) {
    return;
  }

  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: `${count} of your contacts are on Sato`,
      body: 'Tap to see who',
      data: { type: 'contactsMatched' },
    },
    trigger: null,
  });
  logger.log('scheduled contacts matched notification', {
    notificationId,
    count,
  });
}

// In foreground, useNotificationListener registers a handler that turns
// new-match events into local notifications. Background tasks have no
// React tree — and so no registered handler — so they fall through to
// this helper, which schedules the same notifications directly.
//
// Skips the very first sync-after-install: a brand-new user could have
// a phone book full of matches and we don't want to flood. The
// foreground sync sets userHasCompletedFirstSync to true once initial
// sync wraps; subsequent runs hit the normal notify path.
export async function notifyAboutMatchedContacts(contactIds: string[]) {
  if (contactIds.length === 0) return;
  const hasCompletedFirstSync = await db.userHasCompletedFirstSync.getValue();
  if (!hasCompletedFirstSync) {
    logger.log('Skipping match notification: first sync not complete');
    return;
  }

  if (contactIds.length === 1) {
    const [contactId] = contactIds;
    const systemContacts =
      await db.getSystemContactsBatchByContactId(contactIds);
    const sc = systemContacts.find((c) => c.contactId === contactId);
    const name =
      [sc?.firstName, sc?.lastName].filter(Boolean).join(' ').trim() ||
      contactId;
    await presentContactMatchNotification({ contactId, name });
  } else {
    await presentContactsMatchedNotification({ count: contactIds.length });
  }
}

// Bg-task entry point: run lanyard discovery with the registered-handler
// path disabled (there's no React tree in a bg task) and surface any new
// matches as local notifications directly. Returns the count of new
// matches and the outcome so the caller can record telemetry.
export async function discoverContactsAndNotify({
  context,
}: {
  context?: Record<string, unknown>;
} = {}): Promise<{ newMatchCount: number; didSucceed: boolean }> {
  const result = await syncContactDiscovery(undefined, {
    invokeHandler: false,
  }).catch((err) => {
    logger.trackEvent(AnalyticsEvent.ErrorContactMatching, {
      severity: AnalyticsSeverity.Critical,
      context: 'bg-task: discoverContactsAndNotify failed in discovery',
      error: err instanceof Error ? err : undefined,
      ...context,
    });
    return null;
  });
  if (!result || result.newMatches.length === 0) {
    return { newMatchCount: 0, didSucceed: result?.didSucceed ?? false };
  }
  const ids = result.newMatches.map(([, contactId]) => contactId);
  let didSucceed = result.didSucceed;
  await notifyAboutMatchedContacts(ids).catch((err) => {
    didSucceed = false;
    logger.trackEvent(AnalyticsEvent.ErrorContactMatching, {
      severity: AnalyticsSeverity.Critical,
      context: 'bg-task: discoverContactsAndNotify failed in notification',
      error: err instanceof Error ? err : undefined,
      ...context,
    });
  });
  return { newMatchCount: ids.length, didSucceed };
}
