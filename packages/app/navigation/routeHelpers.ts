import { isDmChannelId, isGroupDmChannelId } from '@tloncorp/api/client';

// Pure, side-effect-light navigation route helpers.
//
// These live apart from `utils.ts` so they can be unit-tested under Vitest:
// `utils.ts` pulls in `@tloncorp/ui` and store hooks at module load, which the
// test transform can't process, but these helpers only depend on the api client
// and plain navigation-state shapes.

export function screenNameFromChannelId(channelId: string) {
  return isDmChannelId(channelId)
    ? 'DM'
    : isGroupDmChannelId(channelId)
      ? 'GroupDM'
      : 'Channel';
}

export function getDesktopBotChannelRoute(
  channelId: string,
  selectedPostId?: string
) {
  return {
    name: 'BotChat',
    params: {
      screen: 'ChannelRoot',
      pop: true,
      params: {
        channelId,
        selectedPostId,
      },
    },
  } as const;
}

export function getDesktopChannelRoute(
  tab: 'Home' | 'Messages',
  channelId: string,
  groupId?: string,
  selectedPostId?: string
) {
  const screenName = screenNameFromChannelId(channelId);
  return {
    name: tab,
    params: {
      screen: screenName,
      pop: true,
      params: {
        channelId,
        selectedPostId,
        ...(groupId ? { groupId } : {}),
        screen: 'ChannelRoot',
        pop: true,
        params: {
          channelId,
          selectedPostId,
          ...(groupId ? { groupId } : {}),
        },
      },
    },
  } as const;
}

/**
 * Build the desktop route to a workspace's Activity screen. It opens over the
 * workspace's main chat, which back returns to.
 */
export function getDesktopWorkspaceActivityRoute(
  groupId: string,
  mainChatId: string
) {
  return {
    name: 'Home',
    params: {
      screen: 'Channel',
      pop: true,
      params: {
        channelId: mainChatId,
        groupId,
        screen: 'WorkspaceActivity',
        initial: false,
        params: { groupId },
      },
    },
  } as const;
}

export function getDesktopGroupRoute(groupId: string) {
  return {
    name: 'Home',
    params: {
      screen: 'GroupChannels',
      pop: true,
      params: { groupId },
    },
  } as const;
}

/**
 * Build the desktop route used when entering a group from a group row.
 *
 * A remembered channel is only useful while it still belongs to the group.
 * With no valid memory, multi-channel groups open their channel list instead
 * of whichever channel happens to be first in the backend map's hash order.
 */
export function getDesktopGroupEntryRoute(
  groupId: string,
  channelIds: string[],
  lastVisitedChannelId: string | null
) {
  const validLastVisitedChannelId = lastVisitedChannelId
    ? channelIds.find((channelId) => channelId === lastVisitedChannelId)
    : undefined;
  const channelId =
    validLastVisitedChannelId ??
    (channelIds.length === 1 ? channelIds[0] : undefined);

  return channelId
    ? getDesktopChannelRoute('Home', channelId, groupId)
    : getDesktopGroupRoute(groupId);
}

// The real desktop top-level drawer route names (see
// `navigation/desktop/TopLevelDrawer.tsx`). Shared with `getTab` in `utils.ts`
// so the two top-level-drawer detectors can't drift. Note the correct name is
// `Contacts`, not `Profile` (which `getTab` previously hard-coded by mistake).
export const TOP_LEVEL_DRAWER_ROUTES = [
  'BotChat',
  'Home',
  'Messages',
  'Activity',
  'Contacts',
  'Settings',
] as const;

// Minimal navigation surface this helper relies on, so tests can feed plain
// state objects and a `getParent()` chain instead of a live navigation object.
type NavigationStateLike = {
  type?: string;
  index?: number;
  routes: { name: string }[];
};

export type NavigationChainNode = {
  getState: () => NavigationStateLike | undefined;
  getParent: () => NavigationChainNode | undefined;
};

/**
 * Walk the parent navigator chain and return the name of the active route in
 * the OUTERMOST top-level drawer (one of `TOP_LEVEL_DRAWER_ROUTES`).
 *
 * Returning the outermost (rather than the first drawer encountered) matters:
 * from inside the desktop Activity drawer the inner drawer's active route is one
 * of `ActivityEmpty`/`GroupSettings`/`UserProfile`/`EditProfile`, not
 * `Activity`. Stopping at the first drawer would miss the top-level `Activity`
 * route. Likewise an in-channel caller sits under a `Channel`/`DM` inner drawer
 * whose top-level parent is `Home`/`Messages`; we must report the top-level
 * name so Activity detection stays false for those callers.
 */
export function getActiveTopLevelDrawerRouteName(
  navigation: NavigationChainNode
): string | undefined {
  let outermostTopLevel: string | undefined;
  let current: NavigationChainNode | undefined = navigation;

  while (current) {
    const state = current.getState();
    if (state?.type === 'drawer' && state.index != null) {
      const activeRouteName = state.routes[state.index]?.name;
      if (
        activeRouteName &&
        (TOP_LEVEL_DRAWER_ROUTES as readonly string[]).includes(activeRouteName)
      ) {
        // Keep walking; a higher (outer) drawer overrides, so we finish with
        // the outermost top-level drawer route.
        outermostTopLevel = activeRouteName;
      }
    }
    current = current.getParent();
  }

  return outermostTopLevel;
}

type NestedRouteLike = {
  name?: unknown;
  params?: unknown;
  state?: {
    index?: number;
    routes?: NestedRouteLike[];
  };
};

/**
 * Return whether a Post's preceding root route is a workspace's Activity
 * screen, which back returns to by popping the Post.
 */
export function isWorkspaceActivityBackTarget(route: unknown): boolean {
  return (
    typeof route === 'object' &&
    route !== null &&
    (route as NestedRouteLike).name === 'WorkspaceActivity'
  );
}

/**
 * Return whether a Post's preceding root route represents Activity.
 *
 * Narrow layouts keep Activity inside the `MainTabs` route, while desktop
 * exposes Activity directly. Prefer live nested tab state when available;
 * route params are only an initialization fallback.
 */
export function isActivityBackTarget(route: unknown): boolean {
  if (typeof route !== 'object' || route === null) {
    return false;
  }

  const candidate = route as NestedRouteLike;
  if (candidate.name === 'Activity') {
    return true;
  }
  if (candidate.name !== 'MainTabs') {
    return false;
  }

  const nestedState = candidate.state;
  if (nestedState?.routes?.length) {
    const activeIndex = nestedState.index ?? 0;
    return nestedState.routes[activeIndex]?.name === 'Activity';
  }

  return (
    typeof candidate.params === 'object' &&
    candidate.params !== null &&
    'screen' in candidate.params &&
    candidate.params.screen === 'Activity'
  );
}

/**
 * The route a back press returning to Activity should target.
 *
 * Mobile and narrow web keep Activity as a tab, so the target is `MainTabs`
 * itself: the tab navigator still has Activity focused, and naming the tab
 * would write `screen: 'Activity'` onto the `MainTabs` route, where it
 * outlives the trip — it is persisted with the position and, on the next
 * launch, takes precedence over the tab the position actually saved. Desktop
 * exposes Activity as a top-level route, so it is its own target.
 */
export function getActivityBackTargetName(
  route: unknown
): 'MainTabs' | 'Activity' {
  const name =
    typeof route === 'object' && route !== null
      ? (route as NestedRouteLike).name
      : undefined;
  return name === 'MainTabs' ? 'MainTabs' : 'Activity';
}

/**
 * Build a desktop nested route that opens a post's parent thread under the
 * Home/Messages channel stack. Mirrors `getDesktopChannelRoute`: the wrapper
 * route carries `channelId`/`groupId`/`selectedPostId` (read by
 * `HomeNavigator`/`ChannelStack` for sidebar focus and stack remount keys) in
 * addition to the nested `Post` params. The wrapper screen is derived from the
 * channel id so DM/group-DM threads route to `DM`/`GroupDM`, not `Channel`.
 */
export function getDesktopPostRoute(
  tab: 'Home' | 'Messages',
  postParams: {
    postId: string;
    authorId: string;
    channelId: string;
    groupId?: string;
    selectedPostId?: string | null;
  }
) {
  const screen = screenNameFromChannelId(postParams.channelId);
  return {
    name: tab,
    params: {
      screen,
      pop: true,
      params: {
        channelId: postParams.channelId,
        ...(postParams.groupId ? { groupId: postParams.groupId } : {}),
        // Preserve null/undefined rather than coercing; mirrors
        // getDesktopChannelRoute so ChannelStack.navKey() reads the same value
        // from the wrapper params as the nested Post params.
        selectedPostId: postParams.selectedPostId,
        screen: 'Post',
        pop: true,
        params: postParams,
      },
    },
  } as const;
}

/**
 * Build the nested desktop route used when a group-invite notification is
 * opened. The ChatList params identify the invite that was clicked and keep
 * the invite preview open while its group data is loading.
 */
export function getDesktopGroupInviteRoute(groupId: string) {
  return {
    name: 'Home',
    params: {
      screen: 'ChatList',
      params: {
        previewGroupId: groupId,
        previewGroupFromInviteNotification: true,
      },
    },
  } as const;
}

/**
 * What a Home drawer route has open, for the sidebars beside it: the workspace
 * whose channels to list, the channel to mark, and the screen within them. A
 * chat outside any workspace has only a channel.
 *
 * Channel routes carry their params directly, in a nested navigator payload,
 * or both; ChatDetails and ChatVolume name their chat instead.
 */
export function getHomeRouteFocus(route: NestedRouteLike): {
  groupId?: string;
  channelId?: string;
  screen?: string;
} {
  const params = toRecord(route.params);

  if (route.name === 'ChatDetails' || route.name === 'ChatVolume') {
    const chatId = stringParam(params, 'chatId');
    return params.chatType === 'group'
      ? { groupId: chatId }
      : { groupId: stringParam(params, 'groupId'), channelId: chatId };
  }

  const nested = toRecord(params.params);
  const source = stringParam(params, 'groupId') ? params : nested;
  // The params name the screen the route was opened on; once its stack has
  // mounted, only the stack's state knows which one is showing.
  const { routes, index = 0 } = route.state ?? {};
  const screen = routes ? routes[index]?.name : params.screen;
  return {
    groupId: stringParam(source, 'groupId'),
    channelId:
      stringParam(source, 'channelId') ?? stringParam(params, 'channelId'),
    screen: typeof screen === 'string' ? screen : undefined,
  };
}

function toRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function stringParam(params: Record<string, unknown>, key: string) {
  const value = params[key];
  return typeof value === 'string' && value ? value : undefined;
}

/**
 * Extract the group-invite preview state that the desktop drawer content must
 * pass to HomeSidebar. Keeping this as a pure helper makes it harder for the
 * notification marker to drift out of sync with the nested route shape.
 */
export function getDesktopGroupInvitePreviewProps(routeParams: unknown) {
  if (
    typeof routeParams !== 'object' ||
    routeParams === null ||
    !('previewGroupId' in routeParams) ||
    typeof routeParams.previewGroupId !== 'string'
  ) {
    return null;
  }

  return {
    previewGroupId: routeParams.previewGroupId,
    previewGroupFromInviteNotification:
      'previewGroupFromInviteNotification' in routeParams &&
      routeParams.previewGroupFromInviteNotification === true,
  };
}

type StackRouteLike = { key?: string; name: string; params?: object };

/**
 * The stack after picking a channel in a workspace's side panel: the panel is
 * gone, the main chat is underneath, and the channel is on top of it. Routes
 * that stay keep their keys, so their screens aren't remounted. A workspace
 * without a chat has nothing underneath, and one pinned to a tab has the tab.
 */
export function getProjectChannelStack<R extends StackRouteLike>(
  routes: readonly R[],
  {
    groupId,
    mainChatId,
    channelId,
    mainChatInTab = false,
  }: {
    groupId: string;
    mainChatId: string | undefined;
    channelId: string;
    /** A pinned tab shows the main chat, under everything opened from it. */
    mainChatInTab?: boolean;
  }
) {
  const channelRoute = (id: string) => ({
    name: 'Channel' as const,
    params: { channelId: id, groupId },
  });
  const tabs = routes.filter((route) => route.name === 'MainTabs');
  if (mainChatInTab) {
    return channelId === mainChatId ? tabs : [...tabs, channelRoute(channelId)];
  }
  if (!mainChatId) {
    return [...tabs, channelRoute(channelId)];
  }
  const mainChatIndex = routes.findLastIndex(
    (route) =>
      route.name === 'Channel' &&
      (route.params as { channelId?: string } | undefined)?.channelId ===
        mainChatId
  );
  const base =
    mainChatIndex >= 0
      ? routes.slice(0, mainChatIndex + 1)
      : [...tabs, channelRoute(mainChatId)];
  return channelId === mainChatId ? base : [...base, channelRoute(channelId)];
}

/**
 * Has a channel picked in the panel fade in over the one it replaces, rather
 * than slide in as though it were deeper. Only a channel the stack adds: one
 * already open beneath, revealed by the reset, keeps its own transitions.
 */
export function withFadeInTop<R extends StackRouteLike>(
  stack: readonly R[],
  before: readonly StackRouteLike[]
): R[] {
  const top = stack.at(-1);
  if (!top || top.name !== 'Channel' || before.includes(top)) {
    return [...stack];
  }
  return [
    ...stack.slice(0, -1),
    { ...top, params: { ...top.params, fadeIn: true } },
  ];
}

/** The tab bar's pinned tabs, in order. */
export const PINNED_TABS = ['PinnedTab1', 'PinnedTab2', 'PinnedTab3'] as const;

type TabRouteLike = {
  name: string;
  state?: {
    index?: number;
    routes?: ReadonlyArray<{ name: string; params?: object }>;
  };
};

/**
 * .tabs with .params merged into its focused tab's route. A pinned tab that
 * already shows a channel takes a selected post or draft this way, since
 * nothing is pushed over it.
 */
export function withFocusedTabParams<T extends TabRouteLike>(
  tabs: T,
  params: object
): T {
  const state = tabs.state;
  if (!state?.routes) {
    return tabs;
  }
  const index = state.index ?? 0;
  return {
    ...tabs,
    state: {
      ...state,
      routes: state.routes.map((route, i) =>
        i === index
          ? { ...route, params: { ...route.params, ...params } }
          : route
      ),
    },
  };
}

/**
 * Whether .route is the tab bar with a pinned tab focused: a screen opened
 * from that tab, such as a thread, returns to it by going back.
 */
export function isPinnedTabHost(route: TabRouteLike | undefined): boolean {
  if (route?.name !== 'MainTabs') {
    return false;
  }
  const focused = route.state?.routes?.[route.state.index ?? 0]?.name;
  return (PINNED_TABS as readonly string[]).includes(focused ?? '');
}

/** The pin the focused tab under the stack shows, if a pinned tab is focused. */
export function focusedTabPin(
  routes: ReadonlyArray<TabRouteLike>,
  pins: readonly string[]
): string | undefined {
  const tabs = routes.find((route) => route.name === 'MainTabs')?.state;
  const focused = tabs?.routes?.[tabs.index ?? 0]?.name;
  const slot = (PINNED_TABS as readonly string[]).indexOf(focused ?? '');
  return slot >= 0 ? pins[slot] : undefined;
}

/** Whether a tab's pin shows this workspace's main chat. */
export function tabShowsWorkspace(
  pin: string | undefined,
  groupId: string,
  mainChatId: string | undefined
) {
  return !!pin && (pin === groupId || pin === mainChatId);
}
