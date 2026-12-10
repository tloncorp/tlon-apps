import React from 'react';
import type * as db from '@tloncorp/shared/db';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';
import type { ActionGroup } from './ActionSheet';
import { ChannelOptionsSheetContent } from './ChatOptionsSheet';

const mocks = vi.hoisted(() => ({
  isWeb: true,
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

vi.mock('@tloncorp/shared/db', () => ({}));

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
    currentLevel: 'default',
    options: [],
    updateVolume: vi.fn(),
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
        title: 'Unpin from main chat',
        icon: 'Pin',
        action: vi.fn(),
      },
      {
        id: 'setMainChat',
        title: 'Set as main chat',
        icon: 'Home',
        action: vi.fn(),
      },
    ];
  });

  it('hides move-to-front, project pin/unpin, and tab bar options on wide web while keeping Set as main chat', () => {
    const titles = renderChannelOptions();

    expect(titles).toContain('Set as main chat');
    expect(titles).not.toContain('Move to front of main chat pins');
    expect(titles).not.toContain('Unpin from main chat');
    expect(titles).not.toContain('Pin to main chat');
    expect(titles).not.toContain('Add to tab bar');
    expect(mocks.tabBarToggleId).toBeUndefined();
  });

  it('keeps Pin to main chat hidden on wide web when unpinned', () => {
    mocks.projectPinActions = [
      {
        id: 'pin',
        title: 'Pin to main chat',
        icon: 'Pin',
        action: vi.fn(),
      },
      {
        id: 'setMainChat',
        title: 'Set as main chat',
        icon: 'Home',
        action: vi.fn(),
      },
    ];

    const titles = renderChannelOptions();

    expect(titles).toContain('Set as main chat');
    expect(titles).not.toContain('Pin to main chat');
  });

  it('keeps project pin options on narrow web', () => {
    mocks.isWindowNarrow = true;

    const titles = renderChannelOptions();

    expect(titles).toContain('Move to front of main chat pins');
    expect(titles).toContain('Unpin from main chat');
    expect(titles).toContain('Set as main chat');
  });

  it('keeps project pin and tab bar options on native', () => {
    mocks.isWeb = false;
    mocks.isWindowNarrow = false;

    const titles = renderChannelOptions();

    expect(titles).toContain('Move to front of main chat pins');
    expect(titles).toContain('Unpin from main chat');
    expect(titles).toContain('Set as main chat');
    expect(titles).toContain('Add to tab bar');
    expect(mocks.tabBarToggleId).toBe(channel.id);
  });
});
