import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as api from '@tloncorp/api';
import { AnalyticsEvent, createDevLogger, trackEvent } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, isWeb, useTheme } from 'tamagui';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { useGroupActions } from '../../hooks/useGroupActions';
import { RootStackParamList } from '../../navigation/types';
import { useRootNavigation } from '../../navigation/utils';
import {
  AppDataContextProvider,
  AttachmentProvider,
  GroupPreviewAction,
  GroupPreviewSheet,
  NavigationProvider,
  ScreenHeader,
  UserProfileScreenView,
  useIsWindowNarrow,
} from '../../ui';
import ProfileStatusSheet from '../../ui/components/ProfileStatusSheet';
import type { ScreenHeaderMenuActionItem } from '../../ui/components/ScreenHeader/actions';
import { useIsOwnedBot } from '../../ui/components/BotSystemPrompts';
import { openExternalBotSettings } from '../../utils/botSettings';
import { useProfileActions } from './useProfileActions';
import { useShipConnectionStatus } from './useShipConnectionStatus';
import {
  useOpenScheduledTasks,
  useScheduledTasksEntry,
} from '../automations/useScheduledTasksEntry';
import { useOpenBotPromptFiles } from '../settings/useOpenBotPromptFiles';

type Props = NativeStackScreenProps<RootStackParamList, 'UserProfile'>;

const logger = createDevLogger('UserProfileScreen', false);

export function UserProfileScreen({ route, navigation }: Props) {
  const theme = useTheme();
  const { params } = route;
  const isWindowNarrow = useIsWindowNarrow();
  const { performGroupAction } = useGroupActions();
  const currentUserId = useCurrentUserId();
  const userId = params?.userId || currentUserId;
  const isOwnProfile = currentUserId === userId;
  const { data: contacts } = store.useContacts();
  const focused = useIsFocused();
  const virtualBotIds = store.useVirtualBotIds(
    currentUserId,
    true,
    isOwnProfile ? focused : undefined
  );
  const isVirtualBot = !isOwnProfile && !!virtualBotIds?.includes(userId);
  const connectionStatus = useShipConnectionStatus(userId, {
    enabled: !isVirtualBot,
  });
  const { data: calmSettings } = store.useCalmSettings();
  const [selectedGroup, setSelectedGroup] = useState<db.Group | null>(null);
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const { navigateToBotSettings, navigateToBotIdentitySettings, resetToDm } =
    useRootNavigation();

  useEffect(() => {
    trackEvent(AnalyticsEvent.ProfileOpened);
  }, [userId]);

  useEffect(() => {
    // A bot's profile links to its owner, whom we may never have met.
    const profileIds = [userId, api.getBotOwnerId(userId)].filter(
      (id): id is string => !!id && id !== currentUserId
    );
    if (profileIds.length) {
      api.syncUserProfiles(profileIds);
    }
  }, [userId, currentUserId]);

  const handleGoToDm = useCallback(
    async (participants: string[]) => {
      resetToDm(participants[0]);
    },
    [resetToDm]
  );

  const handleGroupPreviewSheetOpenChange = useCallback(
    (open: boolean) => {
      setSelectedGroup(open ? selectedGroup : null);
    },
    [selectedGroup]
  );

  const handlePressEdit = useCallback(() => {
    if (isWindowNarrow) {
      navigation.push('EditProfile', { userId });
      return;
    }

    navigation.navigate('EditProfile', { userId });
  }, [isWindowNarrow, navigation, userId]);

  const handlePressUserProfile = useCallback(
    (profileUserId: string) => {
      // By navigator, not window: a wide tablet still has the phone's stack,
      // and only the desktop drawers show one profile at a time.
      if (navigation.getState().type === 'stack') {
        navigation.push('UserProfile', { userId: profileUserId });
        return;
      }

      navigation.navigate('UserProfile', { userId: profileUserId });
    },
    [navigation]
  );

  const canUpload = store.useCanUpload();

  const handleGroupAction = useCallback(
    (action: GroupPreviewAction, group: db.Group) => {
      setSelectedGroup(null);
      performGroupAction(action, group);
    },
    [performGroupAction]
  );

  const handlePressGroup = useCallback((group: db.Group) => {
    logger.trackEvent(
      AnalyticsEvent.ActionViewProfileGroup,
      logic.getModelAnalytics({ group })
    );
    setSelectedGroup(group);
  }, []);

  const { botId: ownBotId, hasHostedBot } = store.useOwnBot(currentUserId);
  const openVirtualBotSettings = useCallback(() => {
    navigateToBotSettings(userId);
  }, [navigateToBotSettings, userId]);
  const isOwnBotProfile = isVirtualBot || userId === ownBotId;
  const scheduledTasks = useScheduledTasksEntry({ forShip: userId });
  const { visible: canOpenScheduledTasks } = scheduledTasks;
  const openScheduledTasks = useOpenScheduledTasks();
  const handlePressScheduledTasks = useCallback(
    () => openScheduledTasks({ botShip: scheduledTasks.botShip }),
    [openScheduledTasks, scheduledTasks.botShip]
  );
  const openBotPromptFiles = useOpenBotPromptFiles();
  const handlePressPromptFiles = useCallback(
    () => openBotPromptFiles(userId),
    [openBotPromptFiles, userId]
  );

  // The bot's settings are Hosting's, so only the bot Hosting runs has them.
  const shouldShowBotSettingsProfileAction =
    !isVirtualBot && hasHostedBot && isOwnBotProfile;

  const handlePressBotSettings = useCallback(() => {
    if (isWeb) {
      openExternalBotSettings();
      return;
    }
    navigateToBotSettings();
  }, [navigateToBotSettings]);

  const actions = useProfileActions({
    userId,
    isOwnProfile,
    onMessage: resetToDm,
  });
  // Blocking your own bot makes no sense. Unblock stays reachable so an
  // already-blocked bot can't get stranded.
  const { isOwnedBot, isPending: isOwnedBotPending } = useIsOwnedBot(userId);
  const canBlock =
    actions.isBlocked ||
    (!isOwnBotProfile && !isOwnedBot && !isOwnedBotPending);

  // The Edit pill is for what you can change: your profile and your bot.
  // Someone else's nickname, which only you see, is edited from the ⋯ menu.
  const handlePressEditBot = useCallback(() => {
    if (isWeb) {
      openExternalBotSettings();
      return;
    }
    navigateToBotIdentitySettings();
  }, [navigateToBotIdentitySettings]);
  const editAction = isOwnProfile
    ? handlePressEdit
    : isVirtualBot
      ? openVirtualBotSettings
      : isOwnBotProfile && shouldShowBotSettingsProfileAction
        ? handlePressEditBot
        : undefined;

  const menuItems = useMemo(() => {
    const items: (ScreenHeaderMenuActionItem | false)[] = isOwnProfile
      ? [
          // Shown once your invite link has been made, so the tap does
          // something.
          actions.canShare && {
            id: 'share',
            label: 'Share',
            onPress: actions.onShare,
          },
          { id: 'copy-id', label: 'Copy ID', onPress: actions.onCopyId },
        ]
      : isOwnBotProfile
        ? [
            actions.canMute && {
              id: 'mute',
              label: actions.isMuted ? 'Unmute' : 'Mute',
              onPress: actions.onToggleMute,
            },
            { id: 'copy-id', label: 'Copy ID', onPress: actions.onCopyId },
            actions.isContact && {
              id: 'remove-contact',
              label: 'Remove contact',
              destructive: true,
              onPress: actions.onToggleContact,
            },
          ]
        : [
            actions.isContact && {
              id: 'edit-profile',
              label: 'Edit profile',
              onPress: handlePressEdit,
            },
            { id: 'copy-id', label: 'Copy ID', onPress: actions.onCopyId },
            actions.isContactSuggestion && {
              id: 'clear-suggestion',
              label: 'Clear suggestion',
              onPress: actions.onClearSuggestion,
            },
            actions.isContact && {
              id: 'remove-contact',
              label: 'Remove contact',
              destructive: true,
              onPress: actions.onToggleContact,
            },
            canBlock && {
              id: 'block',
              label: actions.isBlocked ? 'Unblock' : 'Block',
              destructive: !actions.isBlocked,
              onPress: actions.onToggleBlock,
            },
          ];
    return items.filter((item): item is ScreenHeaderMenuActionItem => !!item);
  }, [actions, canBlock, handlePressEdit, isOwnBotProfile, isOwnProfile]);

  const handleUpdateStatus = useCallback((status: string) => {
    store.updateCurrentUserProfile({ status });
    setStatusSheetOpen(false);
  }, []);
  const handleOpenStatusSheet = useCallback(() => setStatusSheetOpen(true), []);

  const shouldShowBackButton = useMemo(() => {
    const isWebDesktop = isWeb && !isWindowNarrow;
    const navHistory = navigation.getState().history;
    const isContactsTabRoot = navHistory?.length === 1;
    // @ts-expect-error - key is a valid property
    const isActivityTab = navHistory?.[0]?.key.includes('ActivityEmpty');
    return !(isWebDesktop && (isContactsTabRoot || isActivityTab));
  }, [isWindowNarrow, navigation]);

  return (
    <AppDataContextProvider
      currentUserId={currentUserId}
      contacts={contacts ?? []}
      calmSettings={calmSettings}
    >
      <NavigationProvider onPressGoToDm={handleGoToDm}>
        <AttachmentProvider
          canUpload={canUpload}
          uploadAsset={store.uploadAsset}
        >
          <View flex={1} backgroundColor={theme.secondaryBackground.val}>
            <ScreenHeader
              backgroundColor={theme.secondaryBackground.val}
              useHorizontalTitleLayout={!isWindowNarrow && shouldShowBackButton}
              backAction={
                shouldShowBackButton ? () => navigation.goBack() : undefined
              }
              rightActions={[
                {
                  id: 'edit-profile',
                  text: 'Edit',
                  testID: 'ContactEditButton',
                  onPress: editAction,
                  visible: !!editAction,
                },
                {
                  id: 'profile-more',
                  icon: 'Overflow',
                  label: 'More',
                  testID: 'ProfileMoreButton',
                  items: menuItems,
                  visible: menuItems.length > 0,
                },
              ]}
              placement="navigation"
            />
            <UserProfileScreenView
              userId={userId}
              virtualBotIds={isOwnProfile ? virtualBotIds : undefined}
              connectionStatus={connectionStatus}
              actions={isOwnProfile ? undefined : actions}
              onPressStatus={isOwnProfile ? handleOpenStatusSheet : undefined}
              onPressBio={isOwnProfile ? handlePressEdit : undefined}
              onPressVirtualBotSettings={
                isVirtualBot ? openVirtualBotSettings : undefined
              }
              onPressBotSettings={
                shouldShowBotSettingsProfileAction
                  ? handlePressBotSettings
                  : undefined
              }
              onPressScheduledTasks={
                !isVirtualBot && canOpenScheduledTasks
                  ? handlePressScheduledTasks
                  : undefined
              }
              scheduledTaskCount={scheduledTasks.count}
              onPressPromptFiles={
                isVirtualBot ? undefined : handlePressPromptFiles
              }
              onPressGroup={handlePressGroup}
              onPressUserProfile={handlePressUserProfile}
            />
          </View>
          <GroupPreviewSheet
            open={selectedGroup !== null}
            onOpenChange={handleGroupPreviewSheetOpenChange}
            group={selectedGroup ?? undefined}
            onActionComplete={handleGroupAction}
          />
          {statusSheetOpen ? (
            <ProfileStatusSheet
              open={statusSheetOpen}
              onOpenChange={setStatusSheetOpen}
              onUpdateStatus={handleUpdateStatus}
            />
          ) : null}
        </AttachmentProvider>
      </NavigationProvider>
    </AppDataContextProvider>
  );
}
