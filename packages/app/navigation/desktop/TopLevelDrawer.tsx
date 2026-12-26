import {
  DrawerContentComponentProps,
  createDrawerNavigator,
} from '@react-navigation/drawer';
import { DrawerNavigationState } from '@react-navigation/native';
import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getVariableValue, useTheme } from 'tamagui';

import { GlobalSearch } from '../../features/chat-list/GlobalSearch';
import { ensureBotDmChannel, useBotDmTab } from '../../hooks/useBotDmTab';
import useBrowserNotifications from '../../hooks/useBrowserNotifications';
import { useCurrentUserId } from '../../hooks/useCurrentUser';
import {
  AvatarNavIcon,
  DESKTOP_TOPLEVEL_SIDEBAR_WIDTH,
  GlobalSearchProvider,
  NavIcon,
  YStack,
  useGlobalSearch,
  useWebAppUpdate,
} from '../../ui';
import { PersonalInviteSheet } from '../../ui/components/PersonalInviteSheet';
import { useContact } from '../../ui/contexts/appDataContext';
import {
  ReopenedChatListProvider,
  useReopenedChatList,
} from '../../ui/contexts/desktopSidebars';
import { useAllowInitialBotClaim } from '../initialBotClaim';
import { getDesktopChannelRoute, getHomeRouteFocus } from '../routeHelpers';
import {
  isAtDesktopColdStartPosition,
  trackTopLevelTabSelection,
} from '../topLevelTabs';
import { RootDrawerParamList } from '../types';
import { useRootNavigation } from '../utils';
import { ActivityNavigator } from './ActivityNavigator';
import { BotNavigator } from './BotNavigator';
import { HomeNavigator } from './HomeNavigator';
import { MessagesNavigator } from './MessagesNavigator';
import { ProfileNavigator } from './ProfileNavigator';
import { SettingsNavigator } from './SettingsNavigator';

const Drawer = createDrawerNavigator<RootDrawerParamList>();

const DrawerContent = (props: DrawerContentComponentProps) => {
  const userId = useCurrentUserId();
  const botDm = useBotDmTab();
  const botDmChannelId = botDm.enabled ? botDm.channelId : undefined;
  const botDmHasUnread = store.useChannelHasUnread(botDmChannelId);
  // A DM's channel id is the other party's id, so this is the bot's contact.
  const botContact = useContact(botDmChannelId ?? '');
  const allowInitialBotClaim = useAllowInitialBotClaim();
  const claimedBotChatRef = useRef(false);
  // `initialRouteName` is read once, and on a cold start `botDm.enabled` loads
  // asynchronously from storage/sync — so `Home` wins first. Claim `BotChat`
  // once it becomes available, only while still at the untouched cold-start
  // position (no resize restore, deep link, modal, or user navigation yet).
  useEffect(() => {
    if (!botDmChannelId || claimedBotChatRef.current) {
      return;
    }
    claimedBotChatRef.current = true;
    if (!allowInitialBotClaim) {
      return;
    }
    const isAtColdStart = () => {
      const parentState = props.navigation.getParent()?.getState();
      const parentFocused = parentState?.routes[parentState.index];
      if (parentFocused && parentFocused.name !== 'Root') {
        return false;
      }
      return isAtDesktopColdStartPosition(props.navigation.getState());
    };
    if (!isAtColdStart()) {
      return;
    }
    void ensureBotDmChannel(botDmChannelId).then(() => {
      if (isAtColdStart()) {
        props.navigation.reset({
          index: 0,
          routes: [{ name: 'BotChat' }],
        });
      }
    });
  }, [allowInitialBotClaim, botDmChannelId, props.navigation]);
  // const { data: baseUnread } = store.useBaseUnread();
  const haveUnreadUnseenActivity = store.useHaveUnreadUnseenActivity();
  const { webAppNeedsUpdate, triggerWebAppUpdate } = useWebAppUpdate();
  const lastHomeStateRef =
    useRef<DrawerNavigationState<RootDrawerParamList> | null>(null);
  const { isOpen, setIsOpen } = useGlobalSearch();
  const [personalInviteOpen, setPersonalInviteOpen] = useState(false);

  const isRouteActive = useCallback(
    (routeName: keyof RootDrawerParamList) => {
      return (
        props.state.index ===
        props.state.routes.findIndex((r) => r.name === routeName)
      );
    },
    [props.state]
  );

  const saveHomeState = useCallback(() => {
    if (isRouteActive('Home')) {
      lastHomeStateRef.current =
        props.state as DrawerNavigationState<RootDrawerParamList>;
    }
  }, [props.state, isRouteActive]);

  const trackTabSelection = (tab: keyof RootDrawerParamList) => {
    if (!isRouteActive(tab)) {
      trackEvent(AnalyticsEvent.NavigationTabSelected, { tab });
    }
  };

  const restoreHomeState = useCallback(() => {
    try {
      const currentScreenIsHome = isRouteActive('Home');
      if (currentScreenIsHome) {
        // Already on Home, just reset navigation state. Its key keeps it mounted,
        // so the chat list widens rather than reappears.
        const { key } = props.state.routes[props.state.index];
        props.navigation.reset({
          index: 0,
          routes: [
            { name: 'Home', key, state: { routes: [{ name: 'ChatList' }] } },
          ],
        });
        return;
      }

      if (lastHomeStateRef.current) {
        props.navigation.reset(lastHomeStateRef.current);
      } else {
        // Default state if no saved state exists
        props.navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
      }
    } catch (error) {
      console.error('Error restoring Home navigation state:', error);
      // Fallback to default state if restoration fails
      props.navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
    }
  }, [props.navigation, props.state, isRouteActive]);

  const { reopenedFor, setReopenedFor } = useReopenedChatList();
  const homeState = isRouteActive('Home')
    ? props.state.routes[props.state.index].state
    : undefined;
  const homeRoute = homeState?.routes[homeState.index ?? 0];
  const openGroupId = homeRoute
    ? getHomeRouteFocus(homeRoute).groupId
    : undefined;
  const isChatListReopened = !!openGroupId && reopenedFor === openGroupId;

  const handlePersonalInvitePress = useCallback(() => {
    db.hasViewedPersonalInvite.setValue(true);
    setPersonalInviteOpen(true);
  }, []);

  return (
    <YStack flex={1} paddingVertical="$l">
      <YStack gap="$xl" alignItems="center">
        <NavIcon
          type="Home"
          activeType="HomeFilled"
          isActive={isRouteActive('Home')}
          // hasUnreads={(unreadCount?.channels ?? 0) > 0}
          // intentionally leave undotted for now
          shouldShowUnreads={false}
          onPress={() => {
            trackTabSelection('Home');
            restoreHomeState();
          }}
          testID="HomeNavIcon"
        />
        <NavIcon
          type="Messages"
          activeType="MessagesFilled"
          isActive={isRouteActive('Messages')}
          shouldShowUnreads={false}
          onPress={() => {
            trackTabSelection('Messages');
            saveHomeState();
            props.navigation.reset({
              index: 0,
              routes: [{ name: 'Messages' }],
            });
          }}
          testID="MessagesNavIcon"
        />
        <NavIcon
          type="Notifications"
          activeType="NotificationsFilled"
          hasUnreads={haveUnreadUnseenActivity}
          isActive={isRouteActive('Activity')}
          testID="ActivityNavIcon"
          onPress={() => {
            trackTabSelection('Activity');
            saveHomeState();
            props.navigation.reset({
              index: 0,
              routes: [{ name: 'Activity' }],
            });
          }}
        />
        {botDm.enabled && (
          <NavIcon
            type="SmushStar"
            imageUrl={botContact?.avatarImage ?? undefined}
            sigilContactId={botContact?.id}
            isActive={isRouteActive('BotChat')}
            hasUnreads={botDmHasUnread}
            onPress={async () => {
              const alreadyOnBot = isRouteActive('BotChat');
              if (!alreadyOnBot) {
                trackTopLevelTabSelection('BotChat');
              }
              saveHomeState();
              await ensureBotDmChannel(botDm.channelId);
              if (alreadyOnBot) {
                const botRoute = props.state.routes[props.state.index];
                if ((botRoute?.state?.index ?? 0) === 0) {
                  return;
                }
              }
              props.navigation.reset({
                index: 0,
                routes: [{ name: 'BotChat' }],
              });
            }}
            testID="BotNavIcon"
          />
        )}
        {openGroupId ? (
          <NavIcon
            type="LeftSidebar"
            label={isChatListReopened ? 'Hide workspaces' : 'Show workspaces'}
            isActive={isChatListReopened}
            shouldShowUnreads={false}
            onPress={() =>
              setReopenedFor(isChatListReopened ? null : openGroupId)
            }
            testID="WorkspaceListToggle"
          />
        ) : null}
        {webAppNeedsUpdate && (
          <NavIcon
            backgroundColor="$yellow"
            type="Bang"
            isActive={true}
            onPress={triggerWebAppUpdate}
            shouldShowUnreads={false}
          />
        )}
      </YStack>
      <YStack gap="$xl" marginTop="auto" alignItems="center">
        <AvatarNavIcon
          id={userId}
          focused={isRouteActive('Contacts')}
          onPress={() => {
            trackTabSelection('Contacts');
            saveHomeState();
            props.navigation.reset({
              index: 0,
              routes: [{ name: 'Contacts' }],
            });
          }}
        />
        <NavIcon
          type="AddPerson"
          isActive={false}
          shouldShowUnreads={false}
          onPress={handlePersonalInvitePress}
          testID="PersonalInviteNavIcon"
        />
        <NavIcon
          type="Settings"
          testID="SettingsNavIcon"
          isActive={isRouteActive('Settings')}
          shouldShowUnreads={false}
          onPress={() => {
            trackTabSelection('Settings');
            saveHomeState();
            props.navigation.reset({
              index: 0,
              routes: [{ name: 'Settings' }],
            });
          }}
        />
        <NavIcon
          type="Command"
          isActive={isOpen}
          shouldShowUnreads={false}
          onPress={() => setIsOpen(!isOpen)}
        />
      </YStack>
      <PersonalInviteSheet
        open={personalInviteOpen}
        onOpenChange={() => setPersonalInviteOpen(false)}
        onPressInviteFriends={handlePersonalInvitePress}
      />
    </YStack>
  );
};

const TopLevelDrawerInner = () => {
  // This must stay below GlobalSearchProvider so notification navigation uses
  // the user's actual last-open desktop tab instead of the context default.
  useBrowserNotifications();
  const botDm = useBotDmTab();
  const allowInitialBotClaim = useAllowInitialBotClaim();
  const { navigation, navigateToGroup, navigateToChannel } =
    useRootNavigation();

  // The palette sits above the drawer, so navigateToChannel can't see the
  // focused tab and falls back to the last one opened. A workspace channel
  // belongs in Home, where the sidebar lists the workspace's channels.
  const navigateToSearchChannel = useCallback(
    (channel: db.Channel) => {
      if (channel.groupId) {
        navigation.navigate(
          getDesktopChannelRoute('Home', channel.id, channel.groupId)
        );
      } else {
        navigateToChannel(channel);
      }
    },
    [navigation, navigateToChannel]
  );

  return (
    <>
      <GlobalSearch
        navigateToGroup={navigateToGroup}
        navigateToChannel={navigateToSearchChannel}
      />
      <Drawer.Navigator
        drawerContent={(props: DrawerContentComponentProps) => {
          return <DrawerContent {...props} />;
        }}
        initialRouteName={
          botDm.enabled && allowInitialBotClaim ? 'BotChat' : 'Home'
        }
        screenOptions={{
          drawerType: 'permanent',
          headerShown: false,
          drawerStyle: {
            width: DESKTOP_TOPLEVEL_SIDEBAR_WIDTH,
            backgroundColor: getVariableValue(useTheme().background),
            borderRightColor: getVariableValue(useTheme().border),
          },
        }}
      >
        <Drawer.Screen name="BotChat" component={BotNavigator} />
        <Drawer.Screen name="Home" component={HomeNavigator} />
        <Drawer.Screen name="Messages" component={MessagesNavigator} />
        <Drawer.Screen name="Activity" component={ActivityNavigator} />
        <Drawer.Screen name="Contacts" component={ProfileNavigator} />
        <Drawer.Screen name="Settings" component={SettingsNavigator} />
      </Drawer.Navigator>
    </>
  );
};

export const TopLevelDrawer = () => {
  const [reopenedFor, setReopenedFor] = useState<string | null>(null);
  const reopenedChatList = useMemo(
    () => ({ reopenedFor, setReopenedFor }),
    [reopenedFor]
  );
  return (
    <GlobalSearchProvider>
      <ReopenedChatListProvider value={reopenedChatList}>
        <TopLevelDrawerInner />
      </ReopenedChatListProvider>
    </GlobalSearchProvider>
  );
};
