import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import * as store from '@tloncorp/shared/store';
import { useIsWindowNarrow } from '@tloncorp/ui';
import { useEffect, useRef } from 'react';

import SettingsScreen from '../features/settings/SettingsScreen';
import { ActivityScreen } from '../features/top/ActivityScreen';
import ChannelScreen from '../features/top/ChannelScreen';
import ChatListScreen from '../features/top/ChatListScreen';
import { useAgentOnboardingLandingConsumer } from '../features/top/useAgentOnboardingLandingConsumer';
import { useAgentOnboardingInviteConsumer } from '../features/top/useAgentOnboardingInviteConsumer';
import { ensureBotDmChannel, useBotDmTab } from '../hooks/useBotDmTab';
import { useUnseenActivityCount } from '../hooks/useTabBarPins';
import { NavBar, NavIcon } from '../ui/components/NavBar';
import { useContact } from '../ui/contexts/appDataContext';
import { useAllowInitialBotClaim } from './initialBotClaim';
import {
  TopLevelTabName,
  getTopLevelTabRoute,
  isAtColdStartPosition,
  trackTopLevelTabSelection,
} from './topLevelTabs';
import type { TopLevelTabParamList } from './types';

const Tabs = createBottomTabNavigator<TopLevelTabParamList>();

function ReactTopLevelTabBar({ state, navigation }: BottomTabBarProps) {
  const isWindowNarrow = useIsWindowNarrow();
  // Hooks stay above the early return below. The bot DM badges its own tab;
  // Activity badges what happens everywhere else.
  const botDm = useBotDmTab();
  const botDmHasUnread = store.useChannelHasUnread(
    botDm.enabled ? botDm.channelId : undefined
  );
  const unseenActivityCount = useUnseenActivityCount();
  // A DM's channel id is the other party's id, so this is the bot's contact.
  const botContact = useContact(botDm.enabled ? botDm.channelId : '');

  if (!isWindowNarrow) {
    return null;
  }

  const activeRouteName = state.routes[state.index]?.name;

  const pressTab = (name: TopLevelTabName) => {
    const index = state.routes.findIndex((route) => route.name === name);
    const route = state.routes[index];
    if (!route) {
      return;
    }

    const isFocused = state.index === index;
    const event = navigation.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    });

    if (!isFocused) {
      trackTopLevelTabSelection(name);
      if (!event.defaultPrevented) {
        navigation.navigate(name);
      }
    }
  };

  const hasBotDmTab = state.routes.some((route) => route.name === 'BotChat');

  return (
    <NavBar>
      {hasBotDmTab && (
        <NavIcon
          type="SmushStar"
          label="Sato"
          imageUrl={botContact?.avatarImage ?? undefined}
          sigilContactId={botContact?.id}
          isActive={activeRouteName === 'BotChat'}
          hasUnreads={botDmHasUnread}
          onPress={async () => {
            if (botDm.enabled) {
              await ensureBotDmChannel(botDm.channelId);
            }
            pressTab('BotChat');
          }}
        />
      )}
      <NavIcon
        type="Home"
        label="Home"
        activeType="HomeFilled"
        isActive={activeRouteName === 'ChatList'}
        onPress={() => pressTab('ChatList')}
      />
      <NavIcon
        type="Notifications"
        label="Activity"
        isActive={activeRouteName === 'Activity'}
        hasUnreads={unseenActivityCount > 0}
        onPress={() => pressTab('Activity')}
        testID="ActivityNavIcon"
      />
      <NavIcon
        type="Settings"
        label="Settings"
        isActive={activeRouteName === 'Settings'}
        hasUnreads={false}
        onPress={() => pressTab('Settings')}
      />
    </NavBar>
  );
}

export function TopLevelTabNavigator() {
  const botDm = useBotDmTab();
  const botDmChannelId = botDm.enabled ? botDm.channelId : undefined;
  const allowInitialBotClaim = useAllowInitialBotClaim();
  // Above the lazy tabs, as on native: BotChat is the initial tab, so the
  // Workspaces screen — the consumer's old home — never mounts on a fresh account.
  useAgentOnboardingLandingConsumer();
  useAgentOnboardingInviteConsumer();
  const navigation = useNavigation();
  const focusedBotTab = useRef(false);

  // `initialRouteName` is read once, and on a cold start the bot DM has not
  // synced yet — so the tab is absent, ChatList wins, and focus stays there
  // once the tab appears. Claim it the first time it becomes available.
  useEffect(() => {
    if (!botDmChannelId || focusedBotTab.current) {
      return;
    }
    // The tab can open without a press: as the initial route, or claimed here.
    void ensureBotDmChannel(botDmChannelId);
    // Claim only while the user is still where the cold start left them —
    // MainTabs with the initial ChatList tab showing and nothing asked of it.
    // If the DM syncs after they have opened Settings or another root screen,
    // a layout resize restored ChatList, or a deep link sent them to Workspaces
    // with an invite to preview, leave them there.
    if (
      !allowInitialBotClaim ||
      !isAtColdStartPosition(navigation.getState())
    ) {
      focusedBotTab.current = true;
      return;
    }
    focusedBotTab.current = true;
    const route = getTopLevelTabRoute('BotChat');
    (navigation.navigate as (...args: unknown[]) => void)(
      route.name,
      route.params
    );
  }, [allowInitialBotClaim, botDmChannelId, navigation]);

  return (
    <Tabs.Navigator
      initialRouteName={
        botDm.enabled && allowInitialBotClaim ? 'BotChat' : 'ChatList'
      }
      backBehavior="history"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <ReactTopLevelTabBar {...props} />}
    >
      {botDm.enabled ? (
        <Tabs.Screen
          name="BotChat"
          component={ChannelScreen}
          // initialParams reach only a new route; the key resets the tab when
          // steward names a different bot after it mounted.
          navigationKey={botDm.channelId}
          initialParams={{ channelId: botDm.channelId }}
        />
      ) : null}
      <Tabs.Screen name="ChatList" component={ChatListScreen} />
      <Tabs.Screen name="Activity" component={ActivityScreen} />
      <Tabs.Screen name="Settings" component={SettingsScreen} />
    </Tabs.Navigator>
  );
}
