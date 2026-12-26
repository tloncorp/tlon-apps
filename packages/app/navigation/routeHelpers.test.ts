import { describe, expect, test } from 'vitest';

import {
  NavigationChainNode,
  getActiveTopLevelDrawerRouteName,
  getActivityBackTargetName,
  getDesktopBotChannelRoute,
  getDesktopChannelRoute,
  getDesktopGroupEntryRoute,
  getDesktopGroupInvitePreviewProps,
  getDesktopGroupInviteRoute,
  getDesktopGroupRoute,
  getDesktopPostRoute,
  getDesktopWorkspaceActivityRoute,
  getHomeRouteFocus,
  focusedTabPin,
  getProjectChannelStack,
  tabShowsWorkspace,
  withFadeInTop,
  isActivityBackTarget,
  isWorkspaceActivityBackTarget,
  isPinnedTabHost,
  withFocusedTabParams,
} from './routeHelpers';

describe('getDesktopGroupEntryRoute', () => {
  const groupId = '~zod/project';
  const notebookId = 'notes/~zod/project/notebook';
  const chatId = 'chat/~zod/project/general';

  test('returns to the most recently visited current channel', () => {
    expect(
      getDesktopGroupEntryRoute(groupId, [notebookId, chatId], chatId)
    ).toMatchObject({
      name: 'Home',
      params: {
        screen: 'Channel',
        params: { channelId: chatId, groupId },
      },
    });
  });

  test('opens the group channel list when no channel has been visited', () => {
    expect(
      getDesktopGroupEntryRoute(groupId, [notebookId, chatId], null)
    ).toEqual({
      name: 'Home',
      params: {
        screen: 'GroupChannels',
        pop: true,
        params: { groupId },
      },
    });
  });

  test('does not reopen a stale remembered channel', () => {
    expect(
      getDesktopGroupEntryRoute(groupId, [notebookId, chatId], 'notes/deleted')
    ).toMatchObject({
      name: 'Home',
      params: { screen: 'GroupChannels', params: { groupId } },
    });
  });

  test('keeps the single-channel desktop shortcut', () => {
    expect(getDesktopGroupEntryRoute(groupId, [chatId], null)).toMatchObject({
      name: 'Home',
      params: {
        screen: 'Channel',
        params: { channelId: chatId, groupId },
      },
    });
  });
});

// Build a `{ getState, getParent }` chain from innermost -> outermost so we can
// exercise the parent-walk without a live React Navigation object. The first
// state is the active (innermost) navigator; each subsequent one is its parent.
function makeChain(
  states: { type?: string; index: number; routes: { name: string }[] }[]
): NavigationChainNode {
  function nodeAt(i: number): NavigationChainNode | undefined {
    if (i >= states.length) {
      return undefined;
    }
    return {
      getState: () => states[i],
      getParent: () => nodeAt(i + 1),
    };
  }
  return nodeAt(0)!;
}

describe('getActiveTopLevelDrawerRouteName', () => {
  test('returns Activity from inside the nested Activity drawer (default inner route)', () => {
    const chain = makeChain([
      // inner desktop Activity drawer, default inner screen
      {
        type: 'drawer',
        index: 0,
        routes: [{ name: 'ActivityEmpty' }, { name: 'GroupSettings' }],
      },
      // top-level drawer, Activity active
      {
        type: 'drawer',
        index: 2,
        routes: [
          { name: 'Home' },
          { name: 'Messages' },
          { name: 'Activity' },
          { name: 'Contacts' },
          { name: 'Settings' },
        ],
      },
    ]);
    expect(getActiveTopLevelDrawerRouteName(chain)).toBe('Activity');
  });

  test('returns Activity even when inner Activity route is GroupSettings (not the default)', () => {
    const chain = makeChain([
      {
        type: 'drawer',
        index: 1,
        routes: [{ name: 'ActivityEmpty' }, { name: 'GroupSettings' }],
      },
      {
        type: 'drawer',
        index: 2,
        routes: [
          { name: 'Home' },
          { name: 'Messages' },
          { name: 'Activity' },
          { name: 'Contacts' },
          { name: 'Settings' },
        ],
      },
    ]);
    expect(getActiveTopLevelDrawerRouteName(chain)).toBe('Activity');
  });

  test('returns the OUTERMOST top-level name for an in-channel chain (not the inner Channel drawer)', () => {
    const chain = makeChain([
      // innermost channel stack on a Post screen
      {
        type: 'stack',
        index: 1,
        routes: [{ name: 'ChannelRoot' }, { name: 'Post' }],
      },
      // channel drawer (Channel active) — must NOT be treated as top-level
      {
        type: 'drawer',
        index: 0,
        routes: [{ name: 'Channel' }, { name: 'DM' }, { name: 'GroupDM' }],
      },
      // top-level drawer, Home active
      {
        type: 'drawer',
        index: 0,
        routes: [
          { name: 'Home' },
          { name: 'Messages' },
          { name: 'Activity' },
          { name: 'Contacts' },
          { name: 'Settings' },
        ],
      },
    ]);
    expect(getActiveTopLevelDrawerRouteName(chain)).toBe('Home');
  });

  test('recognizes the real Contacts top-level drawer route (not the stale Profile name)', () => {
    const chain = makeChain([
      {
        type: 'drawer',
        index: 3,
        routes: [
          { name: 'Home' },
          { name: 'Messages' },
          { name: 'Activity' },
          { name: 'Contacts' },
          { name: 'Settings' },
        ],
      },
    ]);
    expect(getActiveTopLevelDrawerRouteName(chain)).toBe('Contacts');
  });

  test('recognizes BotChat as a top-level drawer route', () => {
    const chain = makeChain([
      {
        type: 'stack',
        index: 0,
        routes: [{ name: 'ChannelRoot' }],
      },
      {
        type: 'drawer',
        index: 0,
        routes: [
          { name: 'BotChat' },
          { name: 'Home' },
          { name: 'Messages' },
          { name: 'Activity' },
          { name: 'Contacts' },
          { name: 'Settings' },
        ],
      },
    ]);
    expect(getActiveTopLevelDrawerRouteName(chain)).toBe('BotChat');
  });

  test('returns undefined when no top-level drawer route is active in the chain', () => {
    const chain = makeChain([
      {
        type: 'stack',
        index: 0,
        routes: [{ name: 'Post' }],
      },
    ]);
    expect(getActiveTopLevelDrawerRouteName(chain)).toBeUndefined();
  });
});

describe('getDesktopBotChannelRoute', () => {
  test('targets the top-level BotChat stack without a secondary drawer', () => {
    expect(getDesktopBotChannelRoute('~pinser-botter-zod', '~zod/1')).toEqual({
      name: 'BotChat',
      params: {
        screen: 'ChannelRoot',
        pop: true,
        params: {
          channelId: '~pinser-botter-zod',
          selectedPostId: '~zod/1',
        },
      },
    });
  });
});

describe('getDesktopWorkspaceActivityRoute', () => {
  test('opens Activity over the main chat in the Home channel stack', () => {
    const route = getDesktopWorkspaceActivityRoute(
      '~zod/kitchen',
      'chat/~zod/main'
    );
    expect(route.name).toBe('Home');
    expect(route.params.screen).toBe('Channel');
    expect(route.params.params).toMatchObject({
      channelId: 'chat/~zod/main',
      groupId: '~zod/kitchen',
      screen: 'WorkspaceActivity',
      initial: false,
      params: { groupId: '~zod/kitchen' },
    });
  });
});

describe('getDesktopPostRoute', () => {
  const base = {
    postId: '~author/123.456',
    authorId: '~author',
  };

  test('group channel -> wrapper screen Channel with channelId + groupId', () => {
    const route = getDesktopPostRoute('Home', {
      ...base,
      channelId: 'chat/~group/channel',
      groupId: '~group',
    });
    expect(route.name).toBe('Home');
    expect(route.params.screen).toBe('Channel');
    expect(route.params.params.channelId).toBe('chat/~group/channel');
    expect(route.params.params.groupId).toBe('~group');
    expect(route.params.params.screen).toBe('Post');
    expect(route.params.params.params).toMatchObject({
      ...base,
      channelId: 'chat/~group/channel',
      groupId: '~group',
    });
  });

  test('DM channel -> wrapper screen DM, no groupId key when absent', () => {
    const route = getDesktopPostRoute('Messages', {
      ...base,
      channelId: '~some-user',
    });
    expect(route.name).toBe('Messages');
    expect(route.params.screen).toBe('DM');
    expect('groupId' in route.params.params).toBe(false);
    expect(route.params.params.screen).toBe('Post');
  });

  test('group-DM channel -> wrapper screen GroupDM', () => {
    const route = getDesktopPostRoute('Home', {
      ...base,
      channelId: '0v4.aaaaa.bbbbb',
    });
    expect(route.params.screen).toBe('GroupDM');
  });

  test('selectedPostId is threaded onto both wrapper and nested Post params', () => {
    const route = getDesktopPostRoute('Home', {
      ...base,
      channelId: 'chat/~group/channel',
      groupId: '~group',
      selectedPostId: '~author/789.000',
    });
    expect(route.params.params.selectedPostId).toBe('~author/789.000');
    expect(route.params.params.params.selectedPostId).toBe('~author/789.000');
  });

  test('selectedPostId omitted is preserved as undefined (not coerced) in both places', () => {
    const route = getDesktopPostRoute('Home', {
      ...base,
      channelId: 'chat/~group/channel',
      groupId: '~group',
    });
    expect(route.params.params.selectedPostId).toBeUndefined();
    expect(route.params.params.params.selectedPostId).toBeUndefined();
  });
});

describe('isActivityBackTarget', () => {
  test('recognizes the legacy direct Activity route', () => {
    expect(isActivityBackTarget({ name: 'Activity' })).toBe(true);
  });

  test('recognizes Activity inside live native tab state', () => {
    expect(
      isActivityBackTarget({
        name: 'MainTabs',
        params: { screen: 'ChatList' },
        state: {
          index: 1,
          routes: [
            { name: 'ChatList' },
            { name: 'Activity' },
            { name: 'Contacts' },
          ],
        },
      })
    ).toBe(true);
  });

  test('prefers live tab state over stale initialization params', () => {
    expect(
      isActivityBackTarget({
        name: 'MainTabs',
        params: { screen: 'Activity' },
        state: {
          index: 0,
          routes: [{ name: 'ChatList' }, { name: 'Activity' }],
        },
      })
    ).toBe(false);
  });

  test('uses MainTabs initialization params before nested state exists', () => {
    expect(
      isActivityBackTarget({
        name: 'MainTabs',
        params: { screen: 'Activity' },
      })
    ).toBe(true);
  });

  test('rejects unrelated routes and malformed state', () => {
    expect(isActivityBackTarget({ name: 'Channel' })).toBe(false);
    expect(isActivityBackTarget(null)).toBe(false);
  });
});

describe('isWorkspaceActivityBackTarget', () => {
  test('recognizes a workspace Activity route', () => {
    expect(
      isWorkspaceActivityBackTarget({
        name: 'WorkspaceActivity',
        params: { groupId: '~zod/test' },
      })
    ).toBe(true);
  });

  test('rejects global Activity and other routes', () => {
    expect(isWorkspaceActivityBackTarget({ name: 'Activity' })).toBe(false);
    expect(isWorkspaceActivityBackTarget({ name: 'Channel' })).toBe(false);
    expect(isWorkspaceActivityBackTarget(null)).toBe(false);
  });
});

describe('getActivityBackTargetName', () => {
  test('targets MainTabs itself when Activity is the tab beneath', () => {
    // Not `{ screen: 'Activity' }`: that param would stay on the MainTabs
    // route after the trip, get persisted with the position, and outrank the
    // saved tab on the next launch.
    expect(
      getActivityBackTargetName({
        name: 'MainTabs',
        state: {
          index: 1,
          routes: [{ name: 'ChatList' }, { name: 'Activity' }],
        },
      })
    ).toBe('MainTabs');
  });

  test('targets the top-level Activity route the desktop drawer exposes', () => {
    expect(getActivityBackTargetName({ name: 'Activity' })).toBe('Activity');
  });

  test('falls back to the top-level route for a malformed previous route', () => {
    expect(getActivityBackTargetName(undefined)).toBe('Activity');
    expect(getActivityBackTargetName(null)).toBe('Activity');
  });
});

describe('getDesktopGroupInviteRoute', () => {
  test('opens the clicked invite in the nested desktop ChatList', () => {
    expect(getDesktopGroupInviteRoute('~zod/test-group')).toEqual({
      name: 'Home',
      params: {
        screen: 'ChatList',
        params: {
          previewGroupId: '~zod/test-group',
          previewGroupFromInviteNotification: true,
        },
      },
    });
  });
});

describe('getDesktopGroupInvitePreviewProps', () => {
  test('preserves the notification marker for the desktop Home sidebar', () => {
    expect(
      getDesktopGroupInvitePreviewProps({
        previewGroupId: '~zod/test-group',
        previewGroupFromInviteNotification: true,
      })
    ).toEqual({
      previewGroupId: '~zod/test-group',
      previewGroupFromInviteNotification: true,
    });
  });

  test('treats an ordinary group preview as a non-notification selection', () => {
    expect(
      getDesktopGroupInvitePreviewProps({
        previewGroupId: '~zod/test-group',
      })
    ).toEqual({
      previewGroupId: '~zod/test-group',
      previewGroupFromInviteNotification: false,
    });
    expect(getDesktopGroupInvitePreviewProps(undefined)).toBeNull();
  });
});

describe('getProjectChannelStack', () => {
  const groupId = '~zod/kitchen';
  const mainChatId = 'chat/~zod/main';
  const channel = (channelId: string, key?: string) => ({
    key,
    name: 'Channel',
    params: { channelId, groupId },
  });
  const tabs = { key: 'tabs', name: 'MainTabs' };
  const panel = { key: 'panel', name: 'ProjectPanel', params: { groupId } };
  const target = 'notes/~zod/quotes';

  test('opens over a pinned tab that shows the main chat', () => {
    const routes = [tabs, channel('heap/~zod/ideas', 'ideas'), panel];
    const inTab = { groupId, mainChatId, mainChatInTab: true };
    expect(
      getProjectChannelStack(routes, { ...inTab, channelId: target })
    ).toEqual([
      tabs,
      { name: 'Channel', params: { channelId: target, groupId } },
    ]);
    // Picking the main chat goes back to the tab rather than copying it.
    expect(
      getProjectChannelStack(routes, { ...inTab, channelId: mainChatId })
    ).toEqual([tabs]);
  });

  test('puts the channel over the main chat in place of the panel', () => {
    const routes = [tabs, channel(mainChatId, 'main'), panel];
    expect(
      getProjectChannelStack(routes, { groupId, mainChatId, channelId: target })
    ).toEqual([
      tabs,
      channel(mainChatId, 'main'),
      { name: 'Channel', params: { channelId: target, groupId } },
    ]);
  });

  test('replaces a channel that was already over the main chat', () => {
    const routes = [
      tabs,
      channel(mainChatId, 'main'),
      channel('heap/~zod/ideas', 'ideas'),
      panel,
    ];
    expect(
      getProjectChannelStack(routes, { groupId, mainChatId, channelId: target })
    ).toEqual([
      tabs,
      channel(mainChatId, 'main'),
      { name: 'Channel', params: { channelId: target, groupId } },
    ]);
  });

  test('returns to the main chat without another copy of it', () => {
    const routes = [tabs, channel(mainChatId, 'main'), channel(target), panel];
    expect(
      getProjectChannelStack(routes, {
        groupId,
        mainChatId,
        channelId: mainChatId,
      })
    ).toEqual([tabs, channel(mainChatId, 'main')]);
  });

  test('adds the main chat when the panel was opened without one', () => {
    const routes = [tabs, channel('heap/~zod/ideas', 'ideas'), panel];
    expect(
      getProjectChannelStack(routes, { groupId, mainChatId, channelId: target })
    ).toEqual([
      tabs,
      { name: 'Channel', params: { channelId: mainChatId, groupId } },
      { name: 'Channel', params: { channelId: target, groupId } },
    ]);
  });
});

describe('pinned tabs under the stack', () => {
  const pins = ['~zod/kitchen', 'notes/~zod/quotes'];
  const withTab = (name: string) => [
    {
      name: 'MainTabs',
      state: { index: 1, routes: [{ name: 'ChatList' }, { name }] },
    },
    { name: 'Channel' },
  ];

  test('reads the pin of the focused pinned tab', () => {
    expect(focusedTabPin(withTab('PinnedTab1'), pins)).toBe('~zod/kitchen');
    expect(focusedTabPin(withTab('PinnedTab2'), pins)).toBe(
      'notes/~zod/quotes'
    );
    expect(focusedTabPin(withTab('Settings'), pins)).toBeUndefined();
    expect(focusedTabPin([{ name: 'Channel' }], pins)).toBeUndefined();
  });

  test('a tab shows the workspace when it pins it or its main chat', () => {
    const main = 'chat/~zod/general';
    expect(tabShowsWorkspace('~zod/kitchen', '~zod/kitchen', main)).toBe(true);
    expect(tabShowsWorkspace(main, '~zod/kitchen', main)).toBe(true);
    expect(tabShowsWorkspace('notes/~zod/quotes', '~zod/kitchen', main)).toBe(
      false
    );
    expect(tabShowsWorkspace(undefined, '~zod/kitchen', main)).toBe(false);
  });

  test('knows a pinned tab underneath a thread', () => {
    expect(isPinnedTabHost(withTab('PinnedTab2')[0])).toBe(true);
    expect(isPinnedTabHost(withTab('Settings')[0])).toBe(false);
    expect(isPinnedTabHost({ name: 'Channel' })).toBe(false);
    expect(isPinnedTabHost(undefined)).toBe(false);
  });

  test('hands a selected post to the focused tab only', () => {
    const tabs = {
      name: 'MainTabs',
      state: {
        index: 1,
        routes: [
          { name: 'ChatList' },
          { name: 'PinnedTab1', params: { startDraft: false } },
        ],
      },
    };
    expect(withFocusedTabParams(tabs, { selectedPostId: '170' })).toEqual({
      name: 'MainTabs',
      state: {
        index: 1,
        routes: [
          { name: 'ChatList' },
          {
            name: 'PinnedTab1',
            params: { startDraft: false, selectedPostId: '170' },
          },
        ],
      },
    });
    expect(tabs.state.routes[1].params).toEqual({ startDraft: false });
    expect(withFocusedTabParams({ name: 'MainTabs' }, {})).toEqual({
      name: 'MainTabs',
    });
  });
});

describe('withFadeInTop', () => {
  const tabs = { key: 'tabs', name: 'MainTabs' };
  const main = {
    key: 'main',
    name: 'Channel',
    params: { channelId: 'chat/~zod/main' },
  };
  const panel = { key: 'panel', name: 'ProjectPanel' };

  test('fades in a channel the stack adds', () => {
    const added = { name: 'Channel', params: { channelId: 'chat/~zod/talk' } };
    expect(withFadeInTop([tabs, main, added], [tabs, main, panel])).toEqual([
      tabs,
      main,
      {
        name: 'Channel',
        params: { channelId: 'chat/~zod/talk', fadeIn: true },
      },
    ]);
  });

  test('leaves a channel that was already open beneath', () => {
    expect(withFadeInTop([tabs, main], [tabs, main, panel])).toEqual([
      tabs,
      main,
    ]);
    expect(withFadeInTop([tabs], [tabs, main, panel])).toEqual([tabs]);
  });
});

describe('getHomeRouteFocus', () => {
  const groupId = '~zod/project';
  const channelId = 'chat/~zod/project/general';
  // What the drawer hands its sidebars: the Home route's nested payload.
  const drawerRoute = (route: {
    params: { screen: string; params: object };
  }) => ({
    name: route.params.screen,
    params: route.params.params,
  });

  test('a workspace channel opens its workspace', () => {
    const route = drawerRoute(
      getDesktopChannelRoute('Home', channelId, groupId)
    );
    expect(getHomeRouteFocus(route)).toEqual({
      groupId,
      channelId,
      screen: 'ChannelRoot',
    });
  });

  test('a thread keeps its workspace and channel', () => {
    const route = drawerRoute(
      getDesktopPostRoute('Home', {
        postId: '1',
        authorId: '~zod',
        channelId,
        groupId,
      })
    );
    expect(getHomeRouteFocus(route)).toMatchObject({ groupId, channelId });
  });

  test('a workspace with no channel to open still shows its channels', () => {
    const route = drawerRoute(getDesktopGroupRoute(groupId));
    expect(getHomeRouteFocus(route).groupId).toBe(groupId);
  });

  test('a DM has no workspace', () => {
    const route = drawerRoute(getDesktopChannelRoute('Home', '~ten'));
    expect(getHomeRouteFocus(route)).toEqual({
      groupId: undefined,
      channelId: '~ten',
      screen: 'ChannelRoot',
    });
  });

  test('search stays in the workspace it searches', () => {
    expect(
      getHomeRouteFocus({
        name: 'Find',
        params: { screen: 'UniversalSearch', params: { groupId } },
      })
    ).toMatchObject({ groupId, screen: 'UniversalSearch' });
    expect(
      getHomeRouteFocus({
        name: 'Find',
        params: { screen: 'UniversalSearch', params: {} },
      }).groupId
    ).toBeUndefined();
  });

  test('the mounted stack says which screen is showing, not the params', () => {
    const route = drawerRoute(
      getDesktopWorkspaceActivityRoute(groupId, channelId)
    );
    expect(getHomeRouteFocus(route).screen).toBe('WorkspaceActivity');
    expect(
      getHomeRouteFocus({
        ...route,
        state: { index: 0, routes: [{ name: 'ChannelRoot' }] },
      }).screen
    ).toBe('ChannelRoot');
  });

  test.each(['ChatDetails', 'ChatVolume'])('%s names its chat', (name) => {
    expect(
      getHomeRouteFocus({
        name,
        params: { chatType: 'group', chatId: groupId },
      })
    ).toEqual({ groupId });
    expect(
      getHomeRouteFocus({
        name,
        params: { chatType: 'channel', chatId: channelId, groupId },
      })
    ).toEqual({ groupId, channelId });
    expect(
      getHomeRouteFocus({
        name,
        params: { chatType: 'channel', chatId: '~ten' },
      })
    ).toEqual({ groupId: undefined, channelId: '~ten' });
  });

  test('the chat list has nothing open', () => {
    expect(getHomeRouteFocus({ name: 'ChatList' })).toEqual({
      groupId: undefined,
      channelId: undefined,
      screen: undefined,
    });
  });
});
