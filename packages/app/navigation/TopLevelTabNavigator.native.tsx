import { createNativeBottomTabNavigator } from '@react-navigation/bottom-tabs/unstable';
import { useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useRef } from 'react';
import { ImageSourcePropType, Platform } from 'react-native';
import { AppLoadingScreen } from '../ui/components/AppLoadingScreen';
import { getTokenValue, useTheme, useThemeName } from 'tamagui';

import SettingsScreen from '../features/settings/SettingsScreen';
import { ActivityScreen } from '../features/top/ActivityScreen';
import ChannelScreen from '../features/top/ChannelScreen';
import { PinnedTabScreen } from '../features/top/PinnedTabScreen';
import ChatListScreen from '../features/top/ChatListScreen';
import * as store from '@tloncorp/shared/store';

import { useWarmBotSettingsCard } from '../features/settings/bot/useWarmBotSettingsCard';
import { useAgentOnboardingLandingConsumer } from '../features/top/useAgentOnboardingLandingConsumer';
import { useAgentOnboardingInviteConsumer } from '../features/top/useAgentOnboardingInviteConsumer';
import { useBotDmTab } from '../hooks/useBotDmTab';
import {
  type TabBarPinTarget,
  useShownTabBarPins,
  useTabBarPinTarget,
  useUnseenActivityCount,
} from '../hooks/useTabBarPins';
import { useCalm, useContact } from '../ui/contexts/appDataContext';
import { useGroupTitle } from '../ui/utils/channelUtils';
import {
  adjustColorContrastForTheme,
  getContrastingColor,
  useSigilColors,
} from '../ui/utils/colorUtils';
import {
  didRestoreNavigation,
  getRestoredTopLevelTab,
} from './navigationRestore';
import {
  PINNED_TABS,
  TOP_LEVEL_TABS,
  getTopLevelTabRoute,
  isAtColdStartPosition,
  isAwaitingRestoredBotTab,
  trackTopLevelTabSelection,
} from './topLevelTabs';
import type { TopLevelTabParamList } from './types';
import { BotTabIconSpec, TabIconFace, useBotTabIcon } from './useBotTabIcon';

const Tabs = createNativeBottomTabNavigator<TopLevelTabParamList>();

type TabIconName = 'bot' | 'workspaces' | 'activity' | 'settings';

const tabIcons = {
  bot: {
    regular: require('./assets/tab-bot.png'),
    selected: require('./assets/tab-bot.png'),
  },
  workspaces: {
    regular: require('./assets/tab-home.png'),
    selected: require('./assets/tab-home-filled.png'),
  },
  activity: {
    regular: require('./assets/tab-activity.png'),
    selected: require('./assets/tab-activity.png'),
  },
  settings: {
    regular: require('./assets/tab-settings.png'),
    selected: require('./assets/tab-settings.png'),
  },
} as const;

function tabIcon(name: TabIconName, focused: boolean) {
  return {
    type: 'image' as const,
    source: focused ? tabIcons[name].selected : tabIcons[name].regular,
  };
}

const channelTabIcons: Record<string, ImageSourcePropType> = {
  chat: require('./assets/tab-channel-chat.png'),
  notes: require('./assets/tab-channel-notes.png'),
  notebook: require('./assets/tab-channel-notebook.png'),
  gallery: require('./assets/tab-channel-gallery.png'),
  buckets: require('./assets/tab-channel-buckets.png'),
};

/**
 * A pinned tab's icon, title and dot. A group shows its avatar as the
 * workspace list does: its picture, its members' faces, or its initial on its
 * color. A channel shows its kind, tinted like the other tabs.
 */
function usePinnedTab(id: string | undefined) {
  const target = useTabBarPinTarget(id);
  const group = target?.group ?? null;
  const groupTitle = useGroupTitle(group);
  const colors = useSigilColors(group?.iconImageColor ?? null);
  const calm = useCalm();
  const theme = useTheme();
  const themeName = useThemeName();
  const imageUrl = group?.iconImage?.endsWith('.svg') ? null : group?.iconImage;
  // As ContactAvatar draws each face: an SVG avatar, or any avatar in calm
  // mode, falls back to the sigil.
  const faces = useMemo<TabIconFace[]>(
    () =>
      (group?.members ?? []).slice(0, 4).map(({ contactId, contact }) => {
        const backgroundColor = adjustColorContrastForTheme(
          contact?.color || '#000000',
          themeName
        );
        const avatar = contact?.customAvatarImage ?? contact?.peerAvatarImage;
        const url =
          calm.disableAvatars || avatar?.endsWith('.svg')
            ? undefined
            : (avatar ?? undefined);
        return {
          id: contactId,
          url,
          backgroundColor,
          foregroundColor: getContrastingColor(backgroundColor),
        };
      }),
    [calm.disableAvatars, group?.members, themeName]
  );
  const facesBackground = theme.secondaryBackground?.val as string | undefined;
  const spec = useMemo<BotTabIconSpec | null>(
    () =>
      !target?.isGroup
        ? null
        : imageUrl
          ? { kind: 'image', url: imageUrl }
          : faces.length > 0 && facesBackground
            ? { kind: 'faces', faces, backgroundColor: facesBackground }
            : {
                kind: 'initial',
                text: groupTitle ?? '',
                backgroundColor: colors.backgroundColor,
                foregroundColor: colors.foregroundColor,
              },
    [
      colors.backgroundColor,
      colors.foregroundColor,
      faces,
      facesBackground,
      groupTitle,
      imageUrl,
      target?.isGroup,
    ]
  );
  const groupIcon = useBotTabIcon(spec);
  const channelHasUnread = store.useChannelHasUnread(
    target && !target.isGroup ? target.channel?.id : undefined
  );
  const { data: groupUnread } = store.useGroupUnread({
    groupId: target?.isGroup ? (group?.id ?? '') : '',
  });
  const hasUnread = target?.isGroup
    ? (groupUnread?.count ?? 0) > 0 || !!groupUnread?.notify
    : channelHasUnread;
  // Blue only when something notifies, as a channel's own dot is.
  const notifies = target?.isGroup
    ? !!groupUnread?.notify
    : !!target?.channel?.unread?.notify;
  return { target, groupIcon, hasUnread, notifies, groupTitle };
}

function pinnedTabIcon(
  { target, groupIcon }: ReturnType<typeof usePinnedTab>,
  focused: boolean
) {
  if (target?.isGroup) {
    return groupIcon
      ? {
          type: 'image' as const,
          source: focused ? groupIcon.selected : groupIcon.regular,
          tinted: false,
        }
      : tabIcon('workspaces', focused);
  }
  return {
    type: 'image' as const,
    source:
      channelTabIcons[target?.channel?.type ?? 'chat'] ?? channelTabIcons.chat,
  };
}

function pinnedTabTitle(
  target: TabBarPinTarget | null,
  groupTitle: string | null | undefined
) {
  return (
    (target?.isGroup ? groupTitle : target?.channel?.title) ||
    TOP_LEVEL_TABS.PinnedTab1.title
  );
}

export function TopLevelTabNavigator() {
  const theme = useTheme();
  const botDm = useBotDmTab();
  // Tab screens mount lazily and BotChat is the initial tab, so a consumer
  // living in the Workspaces screen would never run on a fresh account; it
  // sits here, above every tab, and can reset the root stack from here.
  useAgentOnboardingLandingConsumer();
  useAgentOnboardingInviteConsumer();
  useWarmBotSettingsCard();
  // A DM's channel id is the other party's id, so this is the bot's contact.
  const botContact = useContact(botDm.enabled ? botDm.channelId : '');
  const calm = useCalm();
  const botSigilColors = useSigilColors(botContact?.color);
  // The bot's avatar; its sigil when it has none, or when calm mode hides
  // avatars; the glyph until its contact has synced.
  // Skia can't decode SVG, and ImageAvatar skips it too, so an SVG avatar
  // falls back to the sigil here as it does in Settings and on web.
  const botAvatarUrl =
    calm.disableAvatars || botContact?.avatarImage?.endsWith('.svg')
      ? null
      : botContact?.avatarImage;
  const botTabIconSpec = useMemo<BotTabIconSpec | null>(
    () =>
      !botContact
        ? null
        : botAvatarUrl
          ? { kind: 'image', url: botAvatarUrl }
          : {
              kind: 'sigil',
              id: botContact.id,
              backgroundColor: botSigilColors.backgroundColor,
              foregroundColor: botSigilColors.foregroundColor,
            },
    [
      botContact,
      botAvatarUrl,
      botSigilColors.backgroundColor,
      botSigilColors.foregroundColor,
    ]
  );
  const botAvatarIcon = useBotTabIcon(botTabIconSpec);
  const botDmHasUnread = store.useChannelHasUnread(
    botDm.enabled ? botDm.channelId : undefined
  );
  const pins = useShownTabBarPins();
  const { isFetched: pinsLoaded } = store.useTabBarPins();
  const pinnedTabs = [
    usePinnedTab(pins[0]),
    usePinnedTab(pins[1]),
    usePinnedTab(pins[2]),
  ];
  // What the Activity tab badges: the bot's DM and pinned tabs badge their own.
  const unseenActivityCount = useUnseenActivityCount();
  // A blank native badge draws as a small dot beneath the tab's icon — our
  // react-native-screens patch; iOS before 26 keeps UIKit's corner pill.
  // Undefined removes it.
  const dot = (lit: boolean) => (lit ? ' ' : undefined);
  // `blue` is a colour token, not a theme key: `useTheme().blue` is undefined
  // and the badge would fall back to the navigator's red. Read the token.
  const tabBarBadgeStyle = { backgroundColor: getTokenValue('$blue', 'color') };
  const quietBadgeStyle = {
    backgroundColor: theme.tertiaryText?.val as string | undefined,
  };
  const navigation = useNavigation();
  const changedTabs = useRef(false);
  const focusedBotTab = useRef(false);

  // `initialRouteName` is read once, and on a cold start the bot DM has not
  // synced yet — so the tab is absent, ChatList wins, and focus stays there
  // once the tab appears. Claim it the first time it becomes available, unless
  // the user has already chosen a tab themselves.
  useEffect(() => {
    if (!botDm.enabled || focusedBotTab.current || changedTabs.current) {
      return;
    }
    // A restored position is a choice the user already made, but a restored
    // ChatList looks exactly like a default one to `isAtColdStartPosition`, so
    // the shape cannot tell them apart and the claim would override it. The
    // bot tab is the exception: it is not registered while the hosted-bot flag
    // loads, so a position that named it is dropped and lands on ChatList —
    // there the claim completes the restore rather than overriding it.
    const completingRestore =
      getRestoredTopLevelTab() === 'BotChat' &&
      isAwaitingRestoredBotTab(navigation.getState());
    if (didRestoreNavigation() && !completingRestore) {
      return;
    }
    // A tab press is not the only way to leave the cold-start position. If the
    // DM syncs after the user has opened Activity, Contacts, a workspace or
    // any other screen, claiming the tab now would yank them back to it — and
    // a deep link or notification that reset to Workspaces with a destination
    // (an invite preview) sent them somewhere, which is not where the cold
    // start left them. Only claim while MainTabs is still the focused root
    // route with the initial ChatList tab showing and nothing asked of it;
    // otherwise the moment has passed for good.
    if (!completingRestore && !isAtColdStartPosition(navigation.getState())) {
      focusedBotTab.current = true;
      return;
    }
    focusedBotTab.current = true;
    const route = getTopLevelTabRoute('BotChat');
    (navigation.navigate as (...args: unknown[]) => void)(
      route.name,
      route.params
    );
  }, [botDm.enabled, navigation]);

  // Rehydration drops a saved route whose screen is not registered, so a
  // restored position that named the bot tab loses it while the hosted-bot
  // flag is still loading — wherever in the stack that position sits, since a
  // screen pushed from the bot tab lives on the root stack above these tabs.
  // Holding the tabs unmounted until the flag resolves costs the restore
  // nothing: `MainTabs`' saved child state stays untouched on the parent route
  // until this navigator mounts to claim it. Only on a restore, so an ordinary
  // launch still mounts straight away and the claim above stays its correction.
  // The same holds for a pinned tab, whose screen exists only once the pins
  // have loaded from the local database.
  if (didRestoreNavigation() && (botDm.isLoading || !pinsLoaded)) {
    return <AppLoadingScreen />;
  }

  return (
    <Tabs.Navigator
      initialRouteName={botDm.enabled ? 'BotChat' : 'ChatList'}
      backBehavior="history"
      screenListeners={({ navigation, route }) => ({
        tabPress: () => {
          // A deliberate tab choice outranks the bot-tab claim above.
          changedTabs.current = true;
          // Match the web nav bar: track selections, not re-presses of the
          // active tab.
          if (!navigation.isFocused()) {
            trackTopLevelTabSelection(route.name);
          }
        },
      })}
      screenOptions={{
        headerShown: false,
        // Native tabs mount every tab by default; hidden ones then re-render
        // on each db invalidation during the first sync and hold up the
        // visible tab for seconds after login.
        lazy: true,
        tabBarActiveTintColor: theme.primaryText?.val,
        tabBarInactiveTintColor: theme.secondaryText?.val,
        tabBarActiveIndicatorColor: theme.secondaryBackground?.val,
        tabBarLabelVisibilityMode: 'unlabeled',
        tabBarLabel: Platform.OS === 'ios' ? '' : undefined,
        tabBarControllerMode: Platform.OS === 'ios' ? 'tabBar' : undefined,
        tabBarMinimizeBehavior:
          Platform.OS === 'ios' ? 'onScrollDown' : undefined,
      }}
    >
      {botDm.enabled ? (
        <Tabs.Screen
          name="BotChat"
          component={ChannelScreen}
          // initialParams reach only a new route; the key resets the tab when
          // steward names a different bot after it mounted.
          navigationKey={botDm.channelId}
          initialParams={{ channelId: botDm.channelId }}
          options={{
            title: TOP_LEVEL_TABS.BotChat.title,
            tabBarIcon: ({ focused }) =>
              botAvatarIcon
                ? {
                    type: 'image',
                    source: focused
                      ? botAvatarIcon.selected
                      : botAvatarIcon.regular,
                    tinted: false,
                  }
                : tabIcon('bot', focused),
            tabBarBadge: dot(botDmHasUnread),
            tabBarBadgeStyle,
          }}
        />
      ) : null}
      <Tabs.Screen
        name="ChatList"
        component={ChatListScreen}
        options={{
          title: TOP_LEVEL_TABS.ChatList.title,
          tabBarIcon: ({ focused }) => tabIcon('workspaces', focused),
        }}
      />
      {PINNED_TABS.slice(0, pins.length).map((name, index) => {
        const pinned = pinnedTabs[index];
        return (
          <Tabs.Screen
            key={name}
            name={name}
            component={PinnedTabScreen}
            options={{
              title: pinnedTabTitle(pinned.target, pinned.groupTitle),
              tabBarIcon: ({ focused }) => pinnedTabIcon(pinned, focused),
              tabBarBadge: dot(pinned.hasUnread),
              tabBarBadgeStyle: pinned.notifies
                ? tabBarBadgeStyle
                : quietBadgeStyle,
            }}
          />
        );
      })}
      <Tabs.Screen
        name="Activity"
        component={ActivityScreen}
        options={{
          title: TOP_LEVEL_TABS.Activity.title,
          tabBarIcon: ({ focused }) => tabIcon('activity', focused),
          tabBarBadge: dot(unseenActivityCount > 0),
          tabBarBadgeStyle,
        }}
      />
      <Tabs.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: TOP_LEVEL_TABS.Settings.title,
          tabBarIcon: ({ focused }) => tabIcon('settings', focused),
        }}
      />
    </Tabs.Navigator>
  );
}
