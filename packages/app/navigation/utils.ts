import {
  CommonActions,
  NavigationProp,
  type ParamListBase,
  StackActions,
  useNavigation as useReactNavigation,
} from '@react-navigation/native';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { getCurrentUserId } from '@tloncorp/api/client';
import { createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useGlobalSearch, useIsWindowNarrow } from '@tloncorp/ui';
import { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';

import { openExternalBotSettings } from '../utils/botSettings';

import {
  TOP_LEVEL_DRAWER_ROUTES,
  focusedTabPin,
  isPinnedTabHost,
  getActiveTopLevelDrawerRouteName,
  getActivityBackTargetName,
  getDesktopBotChannelRoute,
  getDesktopChannelRoute,
  getDesktopGroupEntryRoute,
  getDesktopGroupInviteRoute,
  getDesktopPostRoute,
  getDesktopWorkspaceActivityRoute,
  isActivityBackTarget,
  isWorkspaceActivityBackTarget,
  screenNameFromChannelId,
  tabShowsWorkspace,
  withFocusedTabParams,
} from './routeHelpers';
import { getTopLevelTabRoute } from './topLevelTabs';
import {
  CombinedParamList,
  DesktopBasePathStackParamList,
  MobileBasePathStackParamList,
  RootStackParamList,
} from './types';

/**
 * Whether navigation goes through the root stack: always on native, which
 * mounts only that stack at any width, and on narrow web. Wide web uses the
 * desktop drawers instead.
 */
export function useUsesRootStack() {
  const isWindowNarrow = useIsWindowNarrow();
  return Platform.OS !== 'web' || isWindowNarrow;
}

export { screenNameFromChannelId } from './routeHelpers';
export { getTopLevelTabRoute } from './topLevelTabs';

const logger = createDevLogger('nav-utils', false);

export const transparentOverlayScreenOptions: NativeStackNavigationOptions = {
  animation: 'none',
  presentation: 'transparentModal',
  contentStyle: { backgroundColor: 'transparent' },
};

export const mediaViewerScreenOptions = transparentOverlayScreenOptions;

export const useNavigation = () => {
  return useReactNavigation<NavigationProp<CombinedParamList>>();
};

type ResetRouteConfig<T extends Record<string, any>> = {
  name: Extract<keyof T, string>;
  params?: T[Extract<keyof T, string>];
};

export function createTypedReset<T extends Record<string, any>>(
  navigation: NavigationProp<T>
) {
  return function reset(
    routes: ResetRouteConfig<T>[],
    index = routes.length - 1
  ) {
    navigation.dispatch(
      // eslint-disable-next-line tlon/no-common-actions-reset
      CommonActions.reset({
        index,
        routes,
      })
    );
  };
}

// This is a custom hook that returns a function that resets the navigation stack
// to the provided routes. It's useful for resetting the navigation stack to a
// specific route or set of routes.
export function useTypedReset() {
  const navigation = useNavigation();
  return createTypedReset(navigation);
}

/** The routes of the outermost navigator above .navigation. */
function getRootRoutes(navigation: NavigationProp<ParamListBase> | undefined) {
  let current = navigation;
  while (current?.getParent()) {
    current = current.getParent();
  }
  return (current?.getState().routes ?? []) as ReadonlyArray<{
    name: string;
    key?: string;
    state?: { index?: number; routes?: ReadonlyArray<{ name: string }> };
  }>;
}

function useResetToChannel() {
  const navigation = useNavigation();
  const navigationRef = logic.useMutableRef(navigation);
  const reset = useTypedReset();
  const usesRootStack = useUsesRootStack();
  const { lastOpenTab } = useGlobalSearch();
  const resolveOwnBot = store.useOwnBotResolver();

  return useCallback(
    function resetToChannel(
      channelId: string,
      options?: {
        backToGroupIndex?: boolean;
        disableTransition?: boolean;
        groupId?: string;
        selectedPostId?: string | null;
        startDraft?: boolean;
      }
    ) {
      const screenName = screenNameFromChannelId(channelId);

      if (usesRootStack) {
        const { backToGroupIndex, ...channelOptions } = options ?? {};
        const { groupId } = channelOptions;
        const channelRoute = {
          name: screenName as typeof screenName,
          params: {
            channelId,
            ...channelOptions,
          },
        };
        if (!groupId) {
          reset([getTopLevelTabRoute('ChatList'), channelRoute]);
          return;
        }
        // With no main chat there is no index to come back to: the channel
        // list now sends a workspace with channels on to one of them, so it
        // can't sit underneath.
        const resetOverIndex = (mainChatId: string | undefined) =>
          reset([
            getTopLevelTabRoute('ChatList'),
            ...(mainChatId && mainChatId !== channelId
              ? [
                  {
                    name: 'Channel' as const,
                    params: { channelId: mainChatId, groupId },
                  },
                ]
              : []),
            channelRoute,
          ]);
        // A workspace's index is its main chat. When a pinned tab already
        // shows it, the channel goes over the tabs as they are, whether or
        // not the caller asked to come back to the index.
        void Promise.all([
          store.fetchGroup(groupId).catch(() => null),
          db.getSettings().catch(() => null),
        ]).then(([group, settings]) => {
          const mainChatId = logic.getProjectMainChat(group)?.id;
          const routes = getRootRoutes(navigationRef.current);
          const tabs = routes.find((route) => route.name === 'MainTabs');
          const pins = Array.isArray(settings?.tabBarPins)
            ? settings.tabBarPins
            : [];
          if (
            tabs &&
            tabShowsWorkspace(focusedTabPin(routes, pins), groupId, mainChatId)
          ) {
            reset(
              channelId === mainChatId
                ? [
                    withFocusedTabParams(tabs, {
                      selectedPostId: channelOptions.selectedPostId,
                      startDraft: channelOptions.startDraft,
                    }) as ResetRouteConfig<CombinedParamList>,
                  ]
                : [tabs as ResetRouteConfig<CombinedParamList>, channelRoute]
            );
            return;
          }
          if (backToGroupIndex) {
            resetOverIndex(mainChatId);
          } else {
            reset([getTopLevelTabRoute('ChatList'), channelRoute]);
          }
        });
      } else {
        if (
          getActiveTopLevelDrawerRouteName(navigationRef.current) ===
            'BotChat' &&
          channelId === resolveOwnBot(getCurrentUserId())
        ) {
          reset([
            getDesktopBotChannelRoute(
              channelId,
              options?.selectedPostId ?? undefined
            ),
          ]);
          return;
        }
        const tab = getTab(navigationRef.current, lastOpenTab);
        logger.log('resetToChannel', { tab, channelId, options });
        const channelRoute = getDesktopChannelRoute(
          tab,
          channelId,
          options?.groupId,
          options?.selectedPostId ?? undefined
        );
        reset([channelRoute]);
      }
    },
    [usesRootStack, lastOpenTab, resolveOwnBot, navigationRef, reset]
  );
}

function useResetToPost() {
  const navigation = useNavigation();
  const navigationRef = logic.useMutableRef(navigation);
  const reset = useTypedReset();
  const usesRootStack = useUsesRootStack();
  const { lastOpenTab } = useGlobalSearch();

  return useCallback(
    function resetToPost(postParams: RootStackParamList['Post']) {
      if (usesRootStack) {
        const screenName = screenNameFromChannelId(postParams.channelId);
        reset([
          getTopLevelTabRoute('ChatList'),
          {
            name: screenName,
            params: {
              channelId: postParams.channelId,
              groupId: postParams.groupId,
            },
          },
          { name: 'Post', params: postParams },
        ]);
      } else {
        const tab = getTab(navigationRef.current, lastOpenTab);
        reset([getDesktopPostRoute(tab, postParams)]);
      }
    },
    [usesRootStack, lastOpenTab, navigationRef, reset]
  );
}

function useResetToDm() {
  const resetToChannel = useResetToChannel();

  return async function resetToDm(contactId: string) {
    try {
      const dmChannel = await store.upsertDmChannel({
        participants: [contactId],
      });
      resetToChannel(dmChannel.id);
    } catch (error) {
      console.error('Error creating DM channel:', error);
    }
  };
}

function useResetToGroup() {
  const reset = useTypedReset();
  const usesRootStack = useUsesRootStack();

  return async function resetToGroup(groupId: string) {
    if (usesRootStack) {
      reset([
        getTopLevelTabRoute('ChatList'),
        await getMainGroupRoute(groupId, true),
      ]);
    } else {
      reset([
        {
          name: 'Home',
          params: {
            screen: 'GroupChannels',
            params: {
              groupId,
            },
          },
        },
      ]);
    }
  };
}

function useResetToGroupInvite() {
  const reset = useTypedReset();
  const usesRootStack = useUsesRootStack();

  return async function resetToGroupInvite(groupId: string) {
    if (usesRootStack) {
      // matches the mobile push-notification tap: chat list with the invited
      // group's preview sheet open (see groupInvitePreviewRouteStack)
      reset([
        getTopLevelTabRoute('ChatList', {
          previewGroupId: groupId,
          previewGroupFromInviteNotification: true,
        }),
      ]);
    } else {
      reset([getDesktopGroupInviteRoute(groupId)]);
    }
  };
}

/**
 * Opens a workspace's Activity screen: on the root stack directly, and on wide
 * web over the workspace's main chat.
 */
export function useNavigateToWorkspaceActivity() {
  const usesRootStack = useUsesRootStack();
  const navigation = useNavigation();

  return useCallback(
    (groupId: string, mainChatId: string) => {
      if (usesRootStack) {
        navigation.navigate('WorkspaceActivity', { groupId });
        return;
      }
      navigation.navigate(
        getDesktopWorkspaceActivityRoute(groupId, mainChatId)
      );
    },
    [navigation, usesRootStack]
  );
}

function useNavigateToChannel() {
  const usesRootStack = useUsesRootStack();
  const navigation = useNavigation();
  const { lastOpenTab } = useGlobalSearch();
  const resolveOwnBot = store.useOwnBotResolver();

  return useCallback(
    (channel: db.Channel, selectedPostId?: string) => {
      if (usesRootStack) {
        const screenName = screenNameFromChannelId(channel.id);
        navigation.navigate(
          screenName,
          {
            channelId: channel.id,
            selectedPostId,
            ...(channel.groupId ? { groupId: channel.groupId } : {}),
          },
          { pop: true }
        );
      } else {
        if (
          getActiveTopLevelDrawerRouteName(navigation) === 'BotChat' &&
          channel.id === resolveOwnBot(getCurrentUserId())
        ) {
          navigation.navigate(
            getDesktopBotChannelRoute(channel.id, selectedPostId)
          );
          return;
        }
        const tab = getTab(navigation, lastOpenTab);
        const channelRoute = getDesktopChannelRoute(
          tab,
          channel.id,
          channel.groupId ?? undefined,
          selectedPostId
        );
        logger.log('navigateToChannel', {
          channelRoute,
          tab,
          channelId: channel.id,
          groupId: channel.groupId,
          selectedPostId,
        });
        navigation.navigate(channelRoute);
      }
    },
    [usesRootStack, navigation, lastOpenTab, resolveOwnBot]
  );
}

export function useNavigateToPost() {
  const usesRootStack = useUsesRootStack();
  const navigation = useNavigation();
  const { lastOpenTab } = useGlobalSearch();
  const resolveOwnBot = store.useOwnBotResolver();

  return useCallback(
    (
      post: Pick<db.Post, 'id' | 'authorId' | 'channelId' | 'groupId'>,
      options?: { selectedPostId?: string | null }
    ) => {
      const postParams = {
        postId: post.id,
        authorId: post.authorId,
        channelId: post.channelId,
        groupId: post.groupId ?? undefined,
        selectedPostId: options?.selectedPostId,
      };

      // Evaluate at press time (not hook-render time) against the live parent
      // navigator chain. The desktop Activity drawer is nested, so inspecting
      // only the locally-scoped state misses the top-level `Activity` route.
      const activeTopLevel = getActiveTopLevelDrawerRouteName(navigation);
      const currentScreenIsActivity = activeTopLevel === 'Activity';
      const foreignPostFromBotChat =
        activeTopLevel === 'BotChat' &&
        post.channelId !== resolveOwnBot(getCurrentUserId());

      if (
        !usesRootStack &&
        (currentScreenIsActivity || foreignPostFromBotChat)
      ) {
        const tab = getTab(navigation, lastOpenTab);
        logger.log('navigateToPost', tab, postParams);

        navigation.navigate(getDesktopPostRoute(tab, postParams));
        return;
      }

      navigation.navigate('Post', postParams, { pop: true });
    },
    [usesRootStack, navigation, lastOpenTab, resolveOwnBot]
  );
}

export function useNavigateBackFromPost() {
  const usesRootStack = useUsesRootStack();
  const navigation = useNavigation();

  return useCallback(
    (channel: db.Channel, postId: string) => {
      // Read route state at action time (not at hook-render time) and identify
      // the previous route via state.index, so the decision doesn't depend on
      // stack shape or stale captured values.
      const state = navigation.getState();
      const previousRoute =
        state && state.index > 0 ? state.routes[state.index - 1] : undefined;

      const previousRouteParams = previousRoute?.params as
        | { channelId?: string; groupId?: string }
        | undefined;
      if (
        isWorkspaceActivityBackTarget(previousRoute) ||
        previousRoute?.name === 'ChannelSearch' ||
        previousRoute?.name === 'UniversalSearch'
      ) {
        // Keep the originating list, query and scroll position intact.
        navigation.goBack();
        return;
      }
      const lastScreenWasActivity = isActivityBackTarget(previousRoute);
      // @ts-expect-error - ChannelRoot is fine here.
      const lastScreenWasChannel = previousRoute?.name === 'ChannelRoot';
      const lastChannelWasChat =
        lastScreenWasChannel && previousRouteParams?.channelId
          ? previousRouteParams.channelId.startsWith('chat')
          : false;

      const isChatShaped = ['chat', 'dm', 'groupDm'].includes(channel.type);
      if (lastChannelWasChat && !isChatShaped) {
        // if we're returning from viewing a notebook/gallery post and the last
        // channel was a chat, we should navigate to the chat instead of the
        // notebook/gallery channel
        navigation.goBack();
        return;
      }
      if (lastScreenWasActivity) {
        navigation.navigate(
          getActivityBackTargetName(previousRoute),
          undefined,
          { pop: true }
        );
        return;
      }
      if (usesRootStack) {
        const screenName = screenNameFromChannelId(channel.id);
        if (
          (previousRoute?.name === screenName &&
            previousRouteParams?.channelId === channel.id) ||
          // A thread opened over another channel of its workspace, as from
          // the main chat's activity rows, returns to that channel.
          (previousRoute?.name === 'Channel' &&
            !!channel.groupId &&
            previousRouteParams?.groupId === channel.groupId) ||
          // A pinned tab hosts its channel inside the tab bar, not as a
          // Channel route, so popping to one would stack a copy over the tabs.
          isPinnedTabHost(previousRoute)
        ) {
          // The channel underneath still shows what the reader left.
          // Returning with the thread's post selected reopened it around that
          // post: a new read and a new list, blank for a second and a half
          // and then moving, to show a post already on screen.
          navigation.goBack();
          return;
        }
        const params = {
          channelId: channel.id,
          // we don't want to highlight the selected post we're returning from
          // if we aren't in a chat
          selectedPostId: isChatShaped ? postId : undefined,
          ...(channel.groupId ? { groupId: channel.groupId } : {}),
        };
        // popTo pops back to the target channel if it's already in the stack
        // (the normal in-channel thread case), or replaces the focused Post in
        // place if it isn't (e.g. a thread opened from a reference in a DM) —
        // never pushing a duplicate channel that would leave Post underneath
        // and create a back-stack loop. Note: with no getId on the stack
        // screens, popTo matches by name only, so it won't preserve a stacked
        // same-name route for a *different* channel; we accept that rather than
        // add getId (which would change pop/dedupe matching app-wide).
        navigation.dispatch(StackActions.popTo(screenName, params));
      } else {
        navigation.navigate(
          // @ts-expect-error - ChannelRoot is fine here.
          'ChannelRoot',
          {
            channelId: channel.id,
            selectedPostId: isChatShaped ? postId : undefined,
            groupId: channel.groupId ?? undefined,
          },
          { pop: true }
        );
      }
    },
    [navigation, usesRootStack]
  );
}

function getTab(
  navigation:
    | NavigationProp<
        MobileBasePathStackParamList & DesktopBasePathStackParamList
      >
    | NavigationProp<RootStackParamList>
    | NavigationProp<CombinedParamList>,
  lastOpenTab: 'Home' | 'Messages'
): 'Home' | 'Messages' {
  const parent = navigation.getParent()?.getState();
  const state =
    parent?.type.toLocaleLowerCase() === 'drawer'
      ? parent
      : navigation.getState();

  logger.log('looking for drawer', parent, navigation.getState());
  if (state.type !== 'drawer' || state.routes[state.index]?.name === 'Root') {
    console.warn(
      'Top-level navigator is not a drawer navigator, using lastOpenTab'
    );
    return lastOpenTab;
  }

  const last = state.routes[state.index];
  logger.log('last route name', last.name);
  if (!(TOP_LEVEL_DRAWER_ROUTES as readonly string[]).includes(last.name)) {
    logger.log('not top level drawer, getting tab from parent');
    return getTab(navigation.getParent(), lastOpenTab);
  }

  if (last.name === 'Home' || last.name === 'Messages') {
    return last.name;
  }

  return lastOpenTab;
}

export function useOpenUniversalSearch() {
  const navigation = useNavigation();
  const mobile = useUsesRootStack();
  return useCallback(
    (params: RootStackParamList['UniversalSearch']) => {
      if (mobile) {
        navigation.navigate('UniversalSearch', params);
      } else {
        navigation.navigate('Home', {
          screen: 'Find',
          params: { screen: 'UniversalSearch', params },
        });
      }
    },
    [mobile, navigation]
  );
}

export function useRootNavigation() {
  const usesRootStack = useUsesRootStack();
  const navigation = useNavigation();
  const navigationRef = logic.useMutableRef(navigation);
  const navigateToGroup = useCallback(
    async (groupId: string) => {
      navigationRef.current.navigate(
        await getMainGroupRoute(groupId, usesRootStack)
      );
    },
    [navigationRef, usesRootStack]
  );

  const useNavigateToChatDetails = () => {
    const usesRootStack = useUsesRootStack();
    const { lastOpenTab } = useGlobalSearch();

    return useCallback(
      (chat: { type: 'group' | 'channel'; id: string; groupId?: string }) => {
        // Native always mounts the root stack, whatever the width; only wide
        // web has the drawer's tabs. BotChat's stack hosts ChatDetails
        // directly so opening it from the bot DM keeps the sidebar shut.
        if (
          usesRootStack ||
          getActiveTopLevelDrawerRouteName(navigationRef.current) === 'BotChat'
        ) {
          navigationRef.current.navigate(
            'ChatDetails',
            {
              chatId: chat.id,
              chatType: chat.type,
              groupId: chat.groupId,
            },
            { pop: true }
          );
        } else {
          const tab = getTab(navigationRef.current, lastOpenTab);
          navigationRef.current.navigate(
            tab,
            {
              screen: 'ChatDetails',
              params: {
                chatId: chat.id,
                chatType: chat.type,
                groupId: chat.groupId,
              },
            },
            { pop: true }
          );
        }
      },
      [usesRootStack, lastOpenTab]
    );
  };

  const useNavigateToChatVolume = () => {
    const usesRootStack = useUsesRootStack();
    const { lastOpenTab } = useGlobalSearch();

    return useCallback(
      (chat: { type: 'group' | 'channel'; id: string; groupId?: string }) => {
        if (
          usesRootStack ||
          getActiveTopLevelDrawerRouteName(navigationRef.current) === 'BotChat'
        ) {
          navigationRef.current.navigate(
            'ChatVolume',
            {
              chatId: chat.id,
              chatType: chat.type,
              groupId: chat.groupId,
            },
            { pop: true }
          );
        } else {
          const tab = getTab(navigationRef.current, lastOpenTab);
          navigationRef.current.navigate(
            tab,
            {
              screen: 'ChatVolume',
              params: {
                chatId: chat.id,
                chatType: chat.type,
                groupId: chat.groupId,
              },
            },
            { pop: true }
          );
        }
      },
      [usesRootStack, lastOpenTab]
    );
  };

  const navigateBack = useCallback(() => {
    navigationRef.current.goBack();
  }, [navigationRef]);

  const navigateToBotSettings = useCallback(
    (botShip?: string) => {
      const params = botShip ? { botShip } : undefined;
      // Native always mounts the root stack, even on a wide tablet; only wide
      // web has the nested settings navigator.
      if (usesRootStack) {
        navigationRef.current.navigate('BotSettings', params);
        return;
      }

      const navigateToNestedSettings = navigationRef.current.navigate as (
        screen: 'Settings',
        params: { screen: 'BotSettings'; params?: { botShip: string } },
        options: { pop: true }
      ) => void;
      navigateToNestedSettings(
        'Settings',
        {
          screen: 'BotSettings',
          params,
        },
        { pop: true }
      );
    },
    [usesRootStack, navigationRef]
  );

  const navigateToBotIdentitySettings = useCallback(() => {
    // Native always mounts the root stack, even on a wide tablet; only wide
    // web has the nested settings navigator.
    if (usesRootStack) {
      navigationRef.current.navigate('BotIdentitySettings');
      return;
    }

    const navigateToNestedSettings = navigationRef.current.navigate as (
      screen: 'Settings',
      params: { screen: 'BotIdentitySettings' }
    ) => void;
    navigateToNestedSettings('Settings', {
      screen: 'BotIdentitySettings',
    });
  }, [usesRootStack, navigationRef]);

  const navigateToBotMcpSettings = useCallback(
    (providerId?: string) => {
      if (Platform.OS === 'web') {
        openExternalBotSettings();
        return;
      }
      const params = providerId ? { providerId } : undefined;
      navigationRef.current.navigate('BotMcpSettings', params);
    },
    [navigationRef]
  );

  const resetToChannel = useResetToChannel();
  const navigateToChannel = useNavigateToChannel();
  const navigateToChatDetails = useNavigateToChatDetails();
  const navigateToChatVolume = useNavigateToChatVolume();
  const navigateBackFromPost = useNavigateBackFromPost();
  const navigateToPost = useNavigateToPost();
  const resetToGroup = useResetToGroup();
  const resetToGroupInvite = useResetToGroupInvite();
  const resetToDm = useResetToDm();
  const resetToPost = useResetToPost();

  return useMemo(
    () => ({
      navigation,
      navigateToGroup,
      navigateToChannel,
      navigateBackFromPost,
      navigateToPost,
      navigateToChatDetails,
      navigateToChatVolume,
      resetToGroup,
      resetToGroupInvite,
      resetToChannel,
      resetToDm,
      resetToPost,
      navigateBack,
      navigateToBotSettings,
      navigateToBotIdentitySettings,
      navigateToBotMcpSettings,
    }),
    [
      navigation,
      navigateBack,
      navigateToChannel,
      navigateToChatDetails,
      navigateToChatVolume,
      navigateToBotSettings,
      navigateToBotIdentitySettings,
      navigateToBotMcpSettings,
      navigateBackFromPost,
      navigateToGroup,
      navigateToPost,
      resetToGroup,
      resetToGroupInvite,
      resetToChannel,
      resetToDm,
      resetToPost,
    ]
  );
}

export async function getMainGroupRoute(
  groupId: string,
  usesRootStack: boolean
) {
  // This route decision already needs the full group. Populate the same query
  // cache used by GroupChannels so its first render does not repeat the DB read
  // during the native push animation.
  const [group, lastVisitedChannelId] = await Promise.all([
    store.fetchGroup(groupId),
    usesRootStack ? null : db.lastVisitedChannelId(groupId).getValue(),
  ]);

  const entryChannel = logic.getGroupEntryChannel(group);

  if (!usesRootStack) {
    return getDesktopGroupEntryRoute(
      groupId,
      group?.channels?.map((channel) => channel.id) ?? [],
      lastVisitedChannelId ?? entryChannel?.id ?? null
    );
  }

  if (entryChannel) {
    // Likewise the channel: its header is drawn from it, and a header that
    // arrives after the push has started pops in partway across.
    await store.fetchChannel(entryChannel.id);
    return {
      name: 'Channel',
      params: { channelId: entryChannel.id, groupId },
      pop: true,
    } as const;
  }

  return {
    name: 'GroupChannels',
    params: { groupId },
    pop: true,
  } as const;
}
