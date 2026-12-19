import { getCurrentUserIsHosted, supportsVirtualBots } from '@tloncorp/api';
import {
  AnalyticsEvent,
  createDevLogger,
  useMutableRef,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { triggerHaptic } from '@tloncorp/ui';
import { ComponentProps, useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { useHandleLogout } from '../../hooks/useHandleLogout';
import { useResetDb } from '../../hooks/useResetDb';
import { useNavigation } from '../../navigation/utils';
import { useScheduledTasksEntry } from '../automations/useScheduledTasksEntry';
import { SettingsScreenView, View, openTlonWebApp } from '../../ui';
import { PersonalInviteSheet } from '../../ui/components/PersonalInviteSheet';
import ProfileStatusSheet from '../../ui/components/ProfileStatusSheet';
import { useSettingsListSurfaces } from '../../ui/components/SettingsList';
import { openExternalBotSettings } from '../../utils/botSettings';
import {
  BotSettingsApplyBar,
  BotSettingsNavigate,
  useBotSettingsHub,
  useBotSettingsSectionModels,
} from './bot/BotSettingsSections';
import { useHostingSession } from './bot/useHostingSession';
import { useSettingsRowLabels } from './useSettingsRowLabels';
import { useSettingsUsageLabels } from './useSettingsUsageLabels';

const logger = createDevLogger('SettingsScreen', false);

export default function SettingsScreen() {
  const resetDb = useResetDb();
  const handleLogout = useHandleLogout({ resetDb });
  const currentUserId = useCurrentUserId();
  const hasHostedAuth = useHasHostedAuth();
  const hostingSession = useHostingSession();
  const isHostedUser = getCurrentUserIsHosted();
  const { hasBot: botEnabled, hasHostedBot } = store.useOwnBot(currentUserId);
  // Web has no inline bot settings — its row opens the hosted page instead. And
  // the bot queries retry on an interval until they succeed, so mounting them
  // without a usable hosting session would poll forever rather than surface
  // anything; the standalone screen can prompt for re-auth, a tab root cannot.
  // The card mounts while the session is still being read, so it is there on
  // the first frame instead of pushing the list down a moment later; a session
  // that turns out missing or expired takes it away again.
  const showsInlineBotSettings =
    hasHostedBot &&
    Platform.OS !== 'web' &&
    (hostingSession === 'valid' || hostingSession === 'checking');

  // The bot's card carries its own Scheduled tasks row. Where the card is
  // not shown, the tasks still are: they come from the ship, not hosting.
  const scheduledTasks = useScheduledTasksEntry({
    enabled: botEnabled && !showsInlineBotSettings,
    whileLoading: true,
  });

  const { page: settingsPage } = useSettingsListSurfaces();
  const navigationRef = useMutableRef(useNavigation());
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const personalInvite = db.personalInviteLink.useValue();
  const [inviteSheetOpen, setInviteSheetOpen] = useState(false);
  const { themeLabel, notificationsLabel } = useSettingsRowLabels();
  const { storageLabel, storageProgress, tokenUsageLabel } =
    useSettingsUsageLabels();

  const onAppInfoPressed = useCallback(() => {
    navigationRef.current.navigate('AppInfo');
  }, [navigationRef]);

  const onPushNotifPressed = useCallback(() => {
    navigationRef.current.navigate('PushNotificationSettings');
  }, [navigationRef]);

  const onBlockedUsersPressed = useCallback(() => {
    navigationRef.current.navigate('BlockedUsers');
  }, [navigationRef]);

  const onManageAccountPressed = useCallback(() => {
    navigationRef.current.navigate('ManageAccount');
  }, [navigationRef]);

  const onBotSettingsPressed = useCallback(() => {
    if (Platform.OS === 'web') {
      openExternalBotSettings();
      return;
    }
    navigationRef.current.navigate('BotSettings');
  }, [navigationRef]);

  const onScheduledTasksPressed = useCallback(() => {
    navigationRef.current.navigate('ScheduledTasks', {
      botShip: scheduledTasks.botShip,
    });
  }, [navigationRef, scheduledTasks.botShip]);

  const onPlanetBotsPressed = useCallback(() => {
    navigationRef.current.navigate('PlanetBots');
  }, [navigationRef]);

  const onPromptFilesPressed = useCallback(() => {
    navigationRef.current.navigate('BotPromptFiles');
  }, [navigationRef]);

  const onExperimentalFeaturesPressed = useCallback(() => {
    navigationRef.current.navigate('FeatureFlags');
  }, [navigationRef]);

  const onSendBugReportPressed = useCallback(() => {
    navigationRef.current.navigate('WompWomp');
  }, [navigationRef]);

  const onThemePressed = useCallback(() => {
    navigationRef.current.navigate('Theme');
  }, [navigationRef]);

  const onPrivacyPressed = useCallback(() => {
    navigationRef.current.navigate('PrivacySettings');
  }, [navigationRef]);

  const onProfilePressed = useCallback(() => {
    navigationRef.current.navigate('UserProfile', { userId: currentUserId });
  }, [currentUserId, navigationRef]);

  const onProfileLongPressed = useCallback(() => {
    triggerHaptic('sheetOpen');
    setStatusSheetOpen(true);
  }, []);

  const onInvitePressed = useCallback(() => {
    logger.trackEvent(AnalyticsEvent.PersonalInvitePressed);
    db.hasViewedPersonalInvite.setValue(true);
    setInviteSheetOpen(true);
  }, []);

  const onInviteFriends = useCallback(() => {
    setInviteSheetOpen(false);
    triggerHaptic('baseButtonClick');
    setTimeout(() => {
      navigationRef.current.navigate('InviteSystemContacts');
    }, 200);
  }, [navigationRef]);

  const onContactsPressed = useCallback(() => {
    navigationRef.current.navigate('Contacts', undefined, { pop: true });
  }, [navigationRef]);

  const onUpdateStatus = useCallback((status: string) => {
    store.updateCurrentUserProfile({ status });
    setStatusSheetOpen(false);
  }, []);

  const viewProps: ComponentProps<typeof SettingsScreenView> = {
    hasHostedAuth,
    currentUserId,
    onLogoutPressed: handleLogout,
    onSendBugReportPressed,
    onAppInfoPressed,
    onNotificationSettingsPressed: onPushNotifPressed,
    onBlockedUsersPressed,
    onManageAccountPressed,
    onPlanetBotsPressed: supportsVirtualBots()
      ? onPlanetBotsPressed
      : undefined,
    onBotSettingsPressed: hasHostedBot ? onBotSettingsPressed : undefined,
    onScheduledTasksPressed: scheduledTasks.visible
      ? onScheduledTasksPressed
      : undefined,
    scheduledTaskCount: scheduledTasks.count,
    onPromptFilesPressed,
    onExperimentalFeaturesPressed,
    onThemePressed,
    onPrivacyPressed,
    onProfilePressed,
    onProfileLongPressed,
    onInvitePressed: personalInvite ? onInvitePressed : undefined,
    onContactsPressed,
    onWebAppPressed: isHostedUser ? openTlonWebApp : undefined,
    botEnabled,
    themeLabel,
    notificationsLabel,
    storageLabel,
    storageProgress,
    tokenUsageLabel,
  };

  return (
    <View backgroundColor={settingsPage} flex={1}>
      {showsInlineBotSettings ? (
        <SettingsViewWithBot viewProps={viewProps} />
      ) : (
        <SettingsScreenView {...viewProps} />
      )}
      <PersonalInviteSheet
        open={inviteSheetOpen}
        onOpenChange={() => setInviteSheetOpen(false)}
        onPressInviteFriends={onInviteFriends}
      />
      {statusSheetOpen && (
        <ProfileStatusSheet
          open
          onOpenChange={() => setStatusSheetOpen(false)}
          onUpdateStatus={onUpdateStatus}
        />
      )}
    </View>
  );
}

/**
 * Mounts the bot queries and draft once, and hands the view its sections plus
 * the apply bar that commits them. Separate from the screen above so that the
 * bot flag resolving swaps only the view, not the screen's own state.
 */
function SettingsViewWithBot({
  viewProps,
}: {
  viewProps: ComponentProps<typeof SettingsScreenView>;
}) {
  const hub = useBotSettingsHub();
  const navigationRef = useMutableRef(useNavigation());
  const navigate = useCallback(
    (screen: Parameters<BotSettingsNavigate>[0], params?: object) => {
      (
        navigationRef.current.navigate as unknown as (
          name: string,
          params?: object
        ) => void
      )(screen, params);
    },
    [navigationRef]
  );
  const botSections = useBotSettingsSectionModels(hub, navigate).overview;

  return (
    <SettingsScreenView
      {...viewProps}
      botSections={botSections}
      bottomBar={<BotSettingsApplyBar hub={hub} />}
    />
  );
}

function useHasHostedAuth() {
  const [hasHostedAuth, setHasHostedAuth] = useState(false);

  useEffect(() => {
    async function getHostingInfo() {
      const [cookie, userId] = await Promise.all([
        db.hostingAuthToken.getValue(),
        db.hostingUserId.getValue(),
      ]);
      if (cookie && userId) {
        setHasHostedAuth(true);
      }
    }
    if (Platform.OS !== 'web') {
      getHostingInfo();
    }
  }, []);

  return hasHostedAuth;
}
