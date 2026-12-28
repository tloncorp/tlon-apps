import { LogicalPosition } from '@tauri-apps/api/dpi';
import React from 'react';
import type * as db from '@tloncorp/shared/db';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';
import type { ActionGroup } from './ActionSheet';
import {
  ChatOptionsSheet,
  ChannelOptionsSheetContent,
} from './ChatOptionsSheet';

const mocks = vi.hoisted(() => ({
  isWeb: true,
  newMenu: vi.fn(),
  updateVolume: vi.fn(),
  setChannelSortPreference: vi.fn(),
  loadingVolume: false,
  isWindowNarrow: false,
  projectPinActions: [] as Array<{
    id: 'pin' | 'unpin' | 'moveToFront' | 'setMainChat';
    title: string;
    icon: string;
    action: () => void;
  }>,
  tabBarToggle: null as { title: string; action: () => void } | null,
  tabBarToggleId: undefined as string | undefined,
  group: {
    id: '~zod/workspace',
    title: 'Workspace',
    channels: [{ id: 'chat/~zod/general' }, { id: 'chat/~zod/flooring' }],
  } as unknown as db.Group,
}));

vi.mock('tamagui', () => ({
  Popover: { Trigger: () => null, Content: () => null },
  get isWeb() {
    return mocks.isWeb;
  },
}));

vi.mock('@tloncorp/api/urbit', () => ({
  NotificationNamesShort: { default: 'All activity' },
}));

vi.mock('@tauri-apps/api/menu', () => ({ Menu: { new: mocks.newMenu } }));

vi.mock('@tloncorp/shared/db', () => ({
  channelSortPreference: { useValue: () => 'recency' },
}));

vi.mock('@tloncorp/shared/store', () => ({
  useChannelHooksPreview: () => ({ data: null }),
  useBaseVolumeLevel: () => 'default',
}));

vi.mock('@tloncorp/ui', () => ({
  ActionSheetContext: React.createContext({ nativePresentation: false }),
  Icon: () => null,
  IconButton: () => null,
  useIsWindowNarrow: () => mocks.isWindowNarrow,
}));

vi.mock('../contexts/appDataContext', () => ({
  useCurrentUserId: () => '~zod',
}));

vi.mock('../contexts/chatOptions/context', () => ({
  ChatOptionsContext: React.createContext(null),
}));

vi.mock('../contexts/chatOptions/useChatOptions', () => ({
  useChatOptions: () => ({
    group: mocks.group,
    setChannelSortPreference: mocks.setChannelSortPreference,
    onPressChatDetails: vi.fn(),
    onPressChannelMembers: vi.fn(),
    onPressChannelMeta: vi.fn(),
    onPressChannelTemplate: vi.fn(),
    togglePinned: vi.fn(),
    leaveChannel: vi.fn(),
    markChannelRead: vi.fn(),
  }),
}));

vi.mock('../contexts/chatOptions/useChatVolumeOptions', () => ({
  useChatVolumeOptions: () => ({
    isLoading: mocks.loadingVolume,
    currentLevel: 'loud',
    options: [
      { title: 'All activity', value: 'loud' },
      { title: 'Mute', value: 'hush' },
    ],
    updateVolume: mocks.updateVolume,
  }),
}));

vi.mock('../../hooks/useProjectPinActions', () => ({
  useProjectPinActions: () => mocks.projectPinActions,
}));

vi.mock('../../hooks/useTabBarPins', () => ({
  useTabBarPinToggle: (id: string | undefined) => {
    mocks.tabBarToggleId = id;
    return id ? mocks.tabBarToggle : null;
  },
}));

vi.mock('../hooks/useCopyChannelLink', () => ({
  useCopyChannelLink: () => vi.fn(),
}));

vi.mock('../hooks/useIsNativeSheet', () => ({
  useIsNativeSheet: () => false,
}));

vi.mock('../utils', () => ({
  useIsAdmin: () => false,
  useChannelTitle: (channel: db.Channel) => channel.title,
  useGroupTitle: (group: db.Group | null | undefined) => group?.title,
  getGroupMemberCount: () => 2,
  channelSupportsNotifications: () => true,
  getChannelActionCapabilities: () => ({
    canDelete: false,
    canLeave: true,
  }),
}));

const capturedActionGroups = vi.hoisted(() => ({
  current: [] as ActionGroup[],
}));

vi.mock('./ActionSheet', () => ({
  ActionSheet: {
    Header: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    ActionContent: ({ children }: { children?: React.ReactNode }) => (
      <>{children}</>
    ),
    Content: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    SimpleActionGroupList: ({
      actionGroups,
    }: {
      actionGroups: ActionGroup[];
    }) => {
      capturedActionGroups.current = actionGroups;
      return null;
    },
  },
  DESKTOP_FLYOUT_MIN_WIDTH: 240,
  desktopFlyoutContentProps: {},
  desktopFlyoutPopoverProps: {},
  createActionGroups: (...inputs: Array<[string, ...unknown[]] | undefined>) =>
    inputs.filter(Boolean).map((input) => {
      const [accent, ...actions] = input!;
      return { accent, actions: actions.filter(Boolean) };
    }),
}));

vi.mock('./ListItem', () => ({
  ListItem: {
    ChannelIcon: () => null,
    GroupIcon: () => null,
    Title: () => null,
    Subtitle: () => null,
  },
}));

vi.mock('./ExpoUISheet', () => ({
  ExpoUIActionContent: () => null,
  ExpoUIPaneStack: () => null,
}));

setupReactTestEnvironment();

const channel = {
  id: 'chat/~zod/flooring',
  type: 'chat',
  title: 'Flooring',
  groupId: '~zod/workspace',
  unread: { count: 0 },
} as unknown as db.Channel;

function renderChannelOptions() {
  capturedActionGroups.current = [];
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      <ChannelOptionsSheetContent
        chatTitle="Flooring"
        channel={channel}
        onPressNotifications={vi.fn()}
        onOpenChange={vi.fn()}
      />
    );
  });
  const titles = capturedActionGroups.current.flatMap((group) =>
    group.actions.map((action) => action.title)
  );
  act(() => renderer.unmount());
  return titles;
}

describe('ChannelOptionsSheetContent project pin options', () => {
  beforeEach(() => {
    mocks.isWeb = true;
    mocks.isWindowNarrow = false;
    mocks.tabBarToggleId = undefined;
    mocks.tabBarToggle = { title: 'Add to tab bar', action: vi.fn() };
    mocks.projectPinActions = [
      {
        id: 'moveToFront',
        title: 'Move to front',
        icon: 'ChevronLeft',
        action: vi.fn(),
      },
      {
        id: 'unpin',
        title: 'Unpin from home',
        icon: 'Pin',
        action: vi.fn(),
      },
      {
        id: 'setMainChat',
        title: 'Set as home',
        icon: 'Home',
        action: vi.fn(),
      },
    ];
  });

  it('hides move-to-front, project pin/unpin, and tab bar options on wide web while keeping Set as main chat', () => {
    const titles = renderChannelOptions();

    expect(titles).toContain('Set as home');
    expect(titles).not.toContain('Move to front of home pins');
    expect(titles).not.toContain('Unpin from home');
    expect(titles).not.toContain('Pin to home');
    expect(titles).not.toContain('Add to tab bar');
    expect(mocks.tabBarToggleId).toBeUndefined();
  });

  it('keeps Pin to main chat hidden on wide web when unpinned', () => {
    mocks.projectPinActions = [
      {
        id: 'pin',
        title: 'Pin to home',
        icon: 'Pin',
        action: vi.fn(),
      },
      {
        id: 'setMainChat',
        title: 'Set as home',
        icon: 'Home',
        action: vi.fn(),
      },
    ];

    const titles = renderChannelOptions();

    expect(titles).toContain('Set as home');
    expect(titles).not.toContain('Pin to home');
  });

  it('keeps project pin options on narrow web', () => {
    mocks.isWindowNarrow = true;

    const titles = renderChannelOptions();

    expect(titles).toContain('Move to front of home pins');
    expect(titles).toContain('Unpin from home');
    expect(titles).toContain('Set as home');
  });

  it('keeps project pin and tab bar options on native', () => {
    mocks.isWeb = false;
    mocks.isWindowNarrow = false;

    const titles = renderChannelOptions();

    expect(titles).toContain('Move to front of home pins');
    expect(titles).toContain('Unpin from home');
    expect(titles).toContain('Set as home');
    expect(titles).toContain('Add to tab bar');
    expect(mocks.tabBarToggleId).toBe(channel.id);
  });
});

it('opens one native workspace menu after the settings load and releases it on dismissal', async () => {
  const position = new LogicalPosition(40, 80);
  let dismiss!: () => void;
  const popup = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        dismiss = resolve;
      })
  );
  const close = vi.fn().mockResolvedValue(undefined);
  const onOpenChange = vi.fn();
  mocks.newMenu.mockResolvedValue({ popup, close });
  mocks.isWeb = true;
  mocks.isWindowNarrow = true;
  mocks.loadingVolume = true;
  const render = () => (
    <ChatOptionsSheet
      open
      contextMenu={position}
      chat={{ type: 'group', id: mocks.group.id }}
      onOpenChange={(open) => onOpenChange(open)}
    />
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(render());
  });
  expect(mocks.newMenu).not.toHaveBeenCalled();
  mocks.loadingVolume = false;
  await act(async () => {
    tree.update(render());
  });
  await act(async () => {
    tree.update(render());
  });
  expect(mocks.newMenu).toHaveBeenCalledTimes(1);
  expect(popup).toHaveBeenCalledWith(position);
  expect(close).not.toHaveBeenCalled();
  const { items } = mocks.newMenu.mock.calls[0][0];
  expect(items).toContainEqual(
    expect.objectContaining({ text: 'Invites disabled', enabled: false })
  );
  expect(items).toContainEqual({ item: 'Separator' });
  const submenu = (title: string) =>
    items.find((item: { text: string }) => item.text === title).items;
  const levels = submenu('Workspace notifications');
  expect(levels.map((level: { checked: boolean }) => level.checked)).toEqual([
    true,
    false,
  ]);
  levels[1].action('menu-id');
  expect(mocks.updateVolume).toHaveBeenCalledWith('hush');
  const sort = submenu('Sort channels');
  expect(sort[0].checked).toBe(true);
  sort[1].action('menu-id');
  expect(mocks.setChannelSortPreference).toHaveBeenCalledWith('arranged');
  await act(async () => dismiss());
  expect(close).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenCalledWith(false);
  act(() => tree.unmount());
});
