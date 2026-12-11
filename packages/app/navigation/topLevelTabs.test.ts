import { getStateFromPath } from '@react-navigation/core';
import { describe, expect, test, vi } from 'vitest';

import { getMobileLinkingConfig } from './linking';
import {
  getTopLevelTabRoute,
  isAtColdStartPosition,
  isAtDesktopColdStartPosition,
  isAwaitingRestoredBotTab,
} from './topLevelTabs';

vi.mock('@tloncorp/shared', () => ({
  AnalyticsEvent: { NavigationTabSelected: 'Navigation Tab Selected' },
  trackEvent: vi.fn(),
}));

describe('getTopLevelTabRoute', () => {
  test('targets a tab through the shared MainTabs route', () => {
    expect(getTopLevelTabRoute('Settings')).toEqual({
      name: 'MainTabs',
      params: { screen: 'Settings' },
    });
  });

  test('preserves tab params', () => {
    expect(
      getTopLevelTabRoute('ChatList', {
        previewGroupId: '~sample-group',
        previewGroupFromInviteNotification: true,
      })
    ).toEqual({
      name: 'MainTabs',
      params: {
        screen: 'ChatList',
        params: {
          previewGroupId: '~sample-group',
          previewGroupFromInviteNotification: true,
        },
      },
    });
  });
});

describe('mobile top-level tab links', () => {
  test.each([
    ['/apps/groups/bot', 'BotChat'],
    ['/apps/groups/ChatList', 'ChatList'],
    ['/apps/groups/activity', 'Activity'],
    ['/apps/groups/settings', 'Settings'],
  ])('nests %s under MainTabs', (path, screen) => {
    const state = getStateFromPath(path, getMobileLinkingConfig('').config!);

    expect(state?.routes[0]).toMatchObject({
      name: 'Root',
      state: {
        routes: [
          {
            name: 'MainTabs',
            state: {
              routes: [{ name: screen }],
            },
          },
        ],
      },
    });
  });

  // Contacts left the tab bar; it is a root stack screen. A cold link seats
  // MainTabs beneath it so back and the tab bar work.
  test('routes /apps/groups/contacts to the root stack over MainTabs', () => {
    const state = getStateFromPath(
      '/apps/groups/contacts',
      getMobileLinkingConfig('').config!
    );

    expect(state?.routes[0]).toMatchObject({
      name: 'Root',
      state: {
        index: 1,
        routes: [{ name: 'MainTabs' }, { name: 'Contacts' }],
      },
    });
  });
});

describe('isAtColdStartPosition', () => {
  const tabs = (name: string, params?: object) => ({
    index: 0,
    routes: [{ name, params }],
  });

  test('holds on MainTabs before the tabs render, and on a bare Workspaces tab', () => {
    expect(
      isAtColdStartPosition({ index: 0, routes: [{ name: 'MainTabs' }] })
    ).toBe(true);
    expect(
      isAtColdStartPosition({
        index: 0,
        routes: [{ name: 'MainTabs', state: tabs('ChatList') }],
      })
    ).toBe(true);
  });

  test('is over once another root screen or tab is showing', () => {
    expect(
      isAtColdStartPosition({
        index: 1,
        routes: [{ name: 'MainTabs' }, { name: 'Contacts' }],
      })
    ).toBe(false);
    expect(
      isAtColdStartPosition({
        index: 0,
        routes: [{ name: 'MainTabs', state: tabs('Activity') }],
      })
    ).toBe(false);
    expect(
      isAtColdStartPosition({
        index: 0,
        routes: [{ name: 'MainTabs', state: tabs('Settings') }],
      })
    ).toBe(false);
    expect(isAtColdStartPosition(undefined)).toBe(false);
  });

  test('yields to a destination Workspaces was sent to', () => {
    expect(
      isAtColdStartPosition({
        index: 0,
        routes: [
          {
            name: 'MainTabs',
            state: tabs('ChatList', { previewGroupId: '~zod/garden' }),
          },
        ],
      })
    ).toBe(false);
    expect(
      isAtColdStartPosition({
        index: 0,
        routes: [
          {
            name: 'MainTabs',
            params: {
              screen: 'ChatList',
              params: { previewGroupId: '~zod/garden' },
            },
          },
        ],
      })
    ).toBe(false);
    expect(
      isAtColdStartPosition({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'ChatList' } }],
      })
    ).toBe(false);
  });
});

describe('isAwaitingRestoredBotTab', () => {
  const tabs = (name: string) => ({ index: 0, routes: [{ name }] });

  test('holds when the restore landed on Workspaces instead of the bot tab', () => {
    expect(
      isAwaitingRestoredBotTab({
        index: 0,
        routes: [{ name: 'MainTabs', state: tabs('ChatList') }],
      })
    ).toBe(true);
  });

  test('holds before the tabs render', () => {
    expect(
      isAwaitingRestoredBotTab({ index: 0, routes: [{ name: 'MainTabs' }] })
    ).toBe(true);
  });

  test('releases once the bot tab is the focused one', () => {
    expect(
      isAwaitingRestoredBotTab({
        index: 0,
        routes: [{ name: 'MainTabs', state: tabs('BotChat') }],
      })
    ).toBe(false);
  });

  test('releases when the user has moved above MainTabs', () => {
    expect(
      isAwaitingRestoredBotTab({
        index: 1,
        routes: [
          { name: 'MainTabs', state: tabs('ChatList') },
          { name: 'ChannelRoot' },
        ],
      })
    ).toBe(false);
  });

  test('holds when the position itself named the bot tab', () => {
    expect(
      isAwaitingRestoredBotTab({
        index: 0,
        routes: [
          {
            name: 'MainTabs',
            params: { screen: 'BotChat' },
            state: tabs('ChatList'),
          },
        ],
      })
    ).toBe(true);
  });

  test('releases to a deep link that landed after the restore', () => {
    expect(
      isAwaitingRestoredBotTab({
        index: 0,
        routes: [
          {
            name: 'MainTabs',
            state: {
              index: 0,
              routes: [
                { name: 'ChatList', params: { previewGroupId: '~zod/garden' } },
              ],
            },
          },
        ],
      })
    ).toBe(false);
    expect(
      isAwaitingRestoredBotTab({
        index: 0,
        routes: [
          {
            name: 'MainTabs',
            params: { screen: 'ChatList' },
            state: tabs('ChatList'),
          },
        ],
      })
    ).toBe(false);
  });

  test('releases on a tab that is neither the bot tab nor the fallback', () => {
    expect(
      isAwaitingRestoredBotTab({
        index: 0,
        routes: [{ name: 'MainTabs', state: tabs('Settings') }],
      })
    ).toBe(false);
  });
});

describe('isAtDesktopColdStartPosition', () => {
  test('matches Home before or on the untouched ChatList route', () => {
    expect(
      isAtDesktopColdStartPosition({
        index: 1,
        routes: [{ name: 'BotChat' }, { name: 'Home' }],
      })
    ).toBe(true);
    expect(
      isAtDesktopColdStartPosition({
        index: 1,
        routes: [
          { name: 'BotChat' },
          {
            name: 'Home',
            state: { index: 0, routes: [{ name: 'ChatList' }] },
          },
        ],
      })
    ).toBe(true);
  });

  test('is false once a channel, invite preview, or other top-level tab is open', () => {
    expect(
      isAtDesktopColdStartPosition({
        index: 0,
        routes: [{ name: 'BotChat' }, { name: 'Home' }],
      })
    ).toBe(false);
    expect(
      isAtDesktopColdStartPosition({
        index: 1,
        routes: [
          { name: 'BotChat' },
          {
            name: 'Home',
            state: {
              index: 0,
              routes: [{ name: 'DM', params: { channelId: '~zod' } }],
            },
          },
        ],
      })
    ).toBe(false);
    expect(
      isAtDesktopColdStartPosition({
        index: 1,
        routes: [
          { name: 'BotChat' },
          {
            name: 'Home',
            state: {
              index: 0,
              routes: [
                {
                  name: 'ChatList',
                  params: { previewGroupId: '~zod/garden' },
                },
              ],
            },
          },
        ],
      })
    ).toBe(false);
    expect(
      isAtDesktopColdStartPosition({
        index: 1,
        routes: [
          { name: 'BotChat' },
          { name: 'Home', params: { screen: 'GroupChannels' } },
        ],
      })
    ).toBe(false);
  });
});
