import {
  NavigationState,
  PartialState,
  findFocusedRoute,
} from '@react-navigation/core';

import {
  BASE_PATH,
  getDesktopLinkingConfig,
  getMobileLinkingConfig,
} from './linking';
import { CombinedParamList, RootStackParamList } from './types';

type BuildNavigationIntent<
  Feature extends string,
  Params extends Record<string, unknown> | undefined = undefined,
> = Params extends undefined
  ? { feature: Feature }
  : { feature: Feature; params: Params };

export type NavigationIntent =
  | BuildNavigationIntent<'unknown'>
  | BuildNavigationIntent<'bot-chat'>
  | BuildNavigationIntent<'channel-list'>
  | BuildNavigationIntent<'settings'>
  | BuildNavigationIntent<
      'group-dm',
      { channelId: string; selectedPostId?: string }
    >
  | BuildNavigationIntent<'dm', { channelId: string; selectedPostId?: string }>
  | BuildNavigationIntent<
      'post',
      {
        groupId: string;
        channelId: string;
        rootPostId: string;
        selectedPostId?: string;
        authorId: string;
      }
    >
  | BuildNavigationIntent<
      'channel',
      { groupId: string; channelId: string; selectedPostId?: string }
    >;

export function getNavigationIntentFromState(
  state:
    | NavigationState<CombinedParamList>
    | PartialState<NavigationState<CombinedParamList>>,
  _navigatorType: 'mobile' | 'desktop'
): NavigationIntent {
  // Desktop links put the selected message on the focused screen and
  // the channel ID on the parent drawer route.
  const selectedPostId = getParamValue<string>(
    findFocusedRoute(state),
    'selectedPostId'
  );

  function getNavigationIntentFromRoute(
    // would be nice to make these types simpler!
    // it's not even giving us that much safety (since I had to drop the
    // ParamList param on NavigationState)
    route: Exclude<
      (NavigationState | PartialState<NavigationState>)['routes'][number],
      undefined
    >
  ): NavigationIntent | null {
    switch (route.name) {
      case 'BotChat':
        return { feature: 'bot-chat' };
      case 'Home':
        return { feature: 'channel-list' };
      case 'ChatList':
        return { feature: 'channel-list' };

      case 'DM': {
        return {
          feature: 'dm',
          params: {
            channelId: getChannelId(route),
            selectedPostId,
          },
        };
      }

      case 'GroupDM': {
        return {
          feature: 'group-dm',
          params: {
            channelId: getChannelId(route),
            selectedPostId,
          },
        };
      }

      case 'Channel':
        return {
          feature: 'channel',
          params: {
            channelId: getChannelId(route),
            groupId: getGroupId(route),
            selectedPostId,
          },
        };

      case 'Post':
        return {
          feature: 'post',
          params: {
            authorId: getAuthorId(route),
            channelId: getChannelId(route),
            groupId: getGroupId(route),
            rootPostId: getPostId(route),
            selectedPostId,
          },
        };

      case 'Settings': {
        return { feature: 'settings' };
      }

      default:
        return null;
    }
  }

  function findMatchDepthfirst(
    node: NavigationState | PartialState<NavigationState>
  ): NavigationIntent | null {
    const route =
      node.index == null
        ? // When using a stale state, `index` is undefined.
          // In this case, the last route in the list is assumed to be the focused route.
          node.routes.at(-1)
        : node.routes[node.index];
    if (route == null) {
      return null;
    }
    if (route.state == null) {
      return getNavigationIntentFromRoute(route);
    }
    return (
      findMatchDepthfirst(route.state) ?? getNavigationIntentFromRoute(route)
    );
  }

  return findMatchDepthfirst(state) ?? { feature: 'unknown' };
}

// React Navigation caches the compiled path matchers by config identity.
const mobile = getMobileLinkingConfig();
const desktop = getDesktopLinkingConfig();

// Narrow web has one route per conversation. Both layouts read these URLs.
function conversationPath<T extends 'DM' | 'GroupDM' | 'Channel' | 'Post'>(
  name: T,
  params: RootStackParamList[T]
) {
  const state = {
    routes: [{ name: 'Root', state: { routes: [{ name, params }] } }],
  };
  return mobile.getPathFromState(state, mobile.config);
}

function pathFromNavigationIntent(
  intent: NavigationIntent,
  navigatorType: 'mobile' | 'desktop'
): string | null {
  switch (intent.feature) {
    case 'dm':
      return conversationPath('DM', intent.params);
    case 'group-dm':
      return conversationPath('GroupDM', intent.params);
    case 'channel':
      return conversationPath('Channel', intent.params);
    case 'post': {
      const { groupId, channelId, authorId, rootPostId } = intent.params;
      return conversationPath('Post', {
        groupId: groupId || undefined,
        channelId,
        authorId,
        postId: rootPostId,
        selectedPostId: intent.params.selectedPostId,
      });
    }
    case 'bot-chat':
      return `${BASE_PATH}bot`;
    case 'channel-list':
      return navigatorType === 'mobile' ? `${BASE_PATH}ChatList` : BASE_PATH;
    case 'settings':
      return `${BASE_PATH}settings`;
    case 'unknown':
      return null;
  }
}

export function getStateFromNavigationIntent(
  intent: NavigationIntent,
  navigatorType: 'mobile' | 'desktop'
): PartialState<NavigationState<CombinedParamList>> | null {
  const url = pathFromNavigationIntent(intent, navigatorType);
  if (url == null) {
    return null;
  }

  return (
    navigatorType === 'mobile'
      ? (mobile.getStateFromPath(url, mobile.config) ?? null)
      : (desktop.getStateFromPath(url, desktop.config) ?? null)
  ) as PartialState<NavigationState<CombinedParamList>> | null;
}

// stubs to be replaced by https://github.com/tloncorp/tlon-apps/pull/4803
function getAuthorId(route: any): string {
  return getParamValue<string>(route, 'authorId') ?? '';
}
function getChannelId(route: any): string {
  return getParamValue<string>(route, 'channelId') ?? '';
}
function getPostId(route: any): string {
  return getParamValue<string>(route, 'postId') ?? '';
}
function getGroupId(route: any): string {
  return getParamValue<string>(route, 'groupId') ?? '';
}
function getParamValue<T>(
  route: any,
  paramName: string,
  defaultValue?: T
): T | undefined {
  // Handle null or undefined route
  if (!route) return defaultValue;

  // Direct access - route.params[paramName]
  if (route.params && typeof route.params[paramName] !== 'undefined') {
    return route.params[paramName] as T;
  }

  // Nested params - route.params.params[paramName]
  if (
    route.params?.params &&
    typeof route.params.params[paramName] !== 'undefined'
  ) {
    return route.params.params[paramName] as T;
  }

  // Screen → params pattern often used in nested navigators
  if (
    route.params?.screen &&
    route.params.params &&
    typeof route.params.params[paramName] !== 'undefined'
  ) {
    return route.params.params[paramName] as T;
  }

  // Deep nesting common in desktop navigators
  if (
    route.params?.params?.screen &&
    route.params.params.params &&
    typeof route.params.params.params[paramName] !== 'undefined'
  ) {
    return route.params.params.params[paramName] as T;
  }

  return defaultValue;
}
