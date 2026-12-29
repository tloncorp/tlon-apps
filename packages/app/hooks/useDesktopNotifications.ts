import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import * as api from '@tloncorp/api';
import {
  AnalyticsEvent,
  createDevLogger,
  notesNotebookFlagFromChannelId,
  trackEvent,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { getTextContent } from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

import { reactDisplayValue } from '../ui/components/Activity/ActivitySummaryMessage';
import { getNotificationCopy, isReactActivityType } from './notificationCopy';

const logger = createDevLogger('useDesktopNotifications', false);

interface NotificationData {
  ship: string;
  notificationType: string;
  channelId: string;
  postId?: string;
}

export default function useDesktopNotifications(isClientReady: boolean) {
  const processedNotifications = useRef<Set<string>>(new Set());

  const processActivityEvent = useCallback(
    async (activityEvent: db.ActivityEvent) => {
      const notificationKey = `${activityEvent.channelId}-${activityEvent.timestamp}`;

      if (processedNotifications.current.has(notificationKey)) {
        return;
      }

      processedNotifications.current.add(notificationKey);

      // Limit the size of the set to avoid memory leaks
      if (processedNotifications.current.size > 100) {
        // Keep only the most recent 50 notification keys
        processedNotifications.current = new Set(
          Array.from(processedNotifications.current).slice(-50)
        );
      }

      if (!activityEvent.channelId) {
        logger.error('No channel ID in activity event:', activityEvent);
        return;
      }

      try {
        const channel = await db.getChannelWithRelations({
          id: activityEvent.channelId,
        });

        const contactId = activityEvent.authorId;
        const contact = contactId
          ? await db.getContact({ id: contactId })
          : null;

        if (!channel) return;

        // Use nickname if available, otherwise use contactId
        // This matches the logic in ContactNameV2
        const contactName = contact?.nickname ?? contactId ?? 'Unknown';

        const group = activityEvent.groupId
          ? await db.getGroup({ id: activityEvent.groupId })
          : null;

        // Reactions carry their emoji in `content` instead of post content, so
        // running it through getTextContent would yield a bare emoji body.
        const isReact = isReactActivityType(activityEvent.type);
        const { title, body } = getNotificationCopy({
          activityType: activityEvent.type,
          channelTitle: channel.title,
          contactName,
          contentText:
            !isReact && activityEvent.content
              ? (getTextContent(activityEvent.content as api.PostContent) ?? '')
              : '',
          groupTitle: group?.title,
          reactValue: isReact ? reactDisplayValue(activityEvent.content) : '',
        });

        logger.log('Showing desktop notification:', title);

        await invoke('show_notification', {
          title,
          body,
          data: {
            ship: window.our,
            notificationType: activityEvent.type,
            channelId: activityEvent.channelId,
            postId: activityEvent.postId ?? undefined,
          } satisfies NotificationData,
        });
      } catch (error) {
        logger.trackError('Failed to show desktop notification', { error });
      }
    },
    []
  );

  const handleNotificationClick = useCallback(
    async (data: NotificationData) => {
      // A notification can outlive the signed-in session that posted it.
      if (data.ship !== window.our) return;

      try {
        logger.log('Notification clicked:', data);
        trackEvent(AnalyticsEvent.ActionTappedPushNotif, {
          surface: 'desktop',
          notificationType: data.notificationType,
        });
        // notes channels track reads per note on the %notebook source; a
        // %chat read poke wouldn't parse there, let alone clear anything
        const notebookFlag = notesNotebookFlagFromChannelId(data.channelId);
        if (notebookFlag) {
          const noteId = Number(data.postId);
          if (Number.isFinite(noteId)) {
            await store.markNoteRead({ notebookFlag, noteId });
          }
        } else {
          await api.markChatRead(data.channelId);
        }
      } catch (error) {
        logger.trackError('Error handling notification click', { error });
      }
    },
    []
  );

  // subscribeToActivity bakes the backend capabilities (resolved during
  // app-info sync, after this hook first subscribes) into its stream
  // version — resubscribe when they change so we don't get stuck on an
  // older stream that drops newer event kinds
  const activityCapabilitiesEpoch = useSyncExternalStore(
    api.onActivityCapabilitiesChange,
    api.getActivityCapabilitiesEpoch
  );

  useEffect(() => {
    if (!isTauri() || !isClientReady) return;

    let cancelled = false;
    let subscriptionId: number | null = null;

    api
      .subscribeToActivity((event: api.ActivityEvent) => {
        logger.log('Activity event:', event);
        if (
          !cancelled &&
          event.type === 'addActivityEvent' &&
          event.events[0]?.shouldNotify
        ) {
          processActivityEvent(event.events[0]);
        }
      })
      .then((id) => {
        if (cancelled) {
          // effect already cleaned up before the subscription landed
          api.unsubscribe(id);
        } else {
          subscriptionId = id;
        }
      })
      .catch((e) => {
        logger.error(
          'Failed to subscribe to activity for desktop notifications',
          e
        );
        // the next effect run (e.g. isClientReady cycling) will retry
      });

    const unsubscribeNotificationClick = listen<NotificationData>(
      'notification-clicked',
      ({ payload }) => {
        if (!cancelled) {
          void handleNotificationClick(payload);
        }
      }
    ).catch((error) => {
      logger.trackError('Failed to listen for desktop notification clicks', {
        error,
      });
    });

    return () => {
      cancelled = true;
      if (subscriptionId != null) {
        api.unsubscribe(subscriptionId);
      }
      unsubscribeNotificationClick
        .then((unlisten) => unlisten?.())
        .catch((error) => {
          logger.trackError('Failed to remove desktop notification listener', {
            error,
          });
        });
    };
  }, [
    processActivityEvent,
    handleNotificationClick,
    isClientReady,
    activityCapabilitiesEpoch,
  ]);
}
