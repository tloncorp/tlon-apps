import type * as db from '@tloncorp/shared/db';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';
import { GroupChannelsScreenView } from './GroupChannelsScreenView';

const mocks = vi.hoisted(() => ({
  sortBy: 'arranged' as 'recency' | 'arranged',
  isAdmin: true,
  flashListData: [] as Array<{
    id: string;
    type?: string;
    title?: string | null;
  }>,
}));

vi.mock('@shopify/flash-list', () => ({
  FlashList: (props: {
    data: Array<{ id: string; type?: string; title?: string | null }>;
    ListHeaderComponent?: React.ReactElement;
  }) => {
    mocks.flashListData = props.data;
    return props.ListHeaderComponent ?? null;
  },
}));

vi.mock('@tloncorp/shared/db', () => ({
  channelSortPreference: {
    useValue: () => mocks.sortBy,
  },
}));

vi.mock('@tloncorp/ui', () => ({
  LoadingSpinner: () => null,
  Text: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  pluralize: (_count: number, word: string) => word,
  useIsWindowNarrow: () => false,
}));

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

vi.mock('tamagui', () => ({
  View: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  YStack: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../../features/top/useShipConnectionStatus', () => ({
  useShipConnectionStatus: () => ({ complete: true, status: 'yes' }),
}));

vi.mock('../../hooks/useRenderCount', () => ({
  useRenderCount: () => {},
}));

vi.mock('../../navigation/utils', () => ({
  useRootNavigation: () => ({ navigateToChatDetails: vi.fn() }),
}));

vi.mock('../contexts/appDataContext', () => ({
  useCurrentUserId: () => '~zod',
}));

vi.mock('../contexts/chatOptions', () => ({
  useChatOptions: () => ({ open: vi.fn() }),
}));

vi.mock('../utils/channelUtils', () => ({
  useGroupTitle: (group: db.Group | null) => group?.title ?? '',
  useIsAdmin: () => mocks.isAdmin,
}));

vi.mock('../utils/groupUtils', () => ({
  getGroupMemberCount: () => 2,
}));

vi.mock('./GroupAvatar', () => ({ GroupAvatar: () => null }));
vi.mock('./PanelRow', () => ({
  PANEL_ROW_EDGE: 10,
  PanelRow: (props: object) => React.createElement('PanelRow', props),
  PanelSection: () => null,
}));
vi.mock('./ScreenHeader', () => ({
  ScreenHeader: (props: { backAction?: () => void }) =>
    React.createElement('ScreenHeader', props),
}));
vi.mock('./SystemNotices', () => ({
  default: { ConnectedJoinRequestNotice: () => null },
}));
vi.mock('./Wayfinding/Notices', () => ({
  default: { GroupChannels: () => null },
}));
vi.mock('./listItems/ChannelPanelRow', () => ({
  AvailableChannelRow: () => null,
  ChannelPanelRow: () => null,
}));
vi.mock('./useScreenScrollProps', () => ({
  useScreenScrollProps: () => ({}),
}));

setupReactTestEnvironment();

const general = {
  id: 'chat/~zod/general',
  type: 'chat',
  title: 'General',
  addedToGroupAt: 1000,
  lastPostAt: 100,
} as unknown as db.Channel;

const flooring = {
  id: 'chat/~zod/flooring',
  type: 'chat',
  title: 'Flooring',
  addedToGroupAt: 2000,
  lastPostAt: 200,
} as unknown as db.Channel;

const notes = {
  id: 'notes/~zod/specs',
  type: 'notes',
  title: 'Specs',
  addedToGroupAt: 3000,
  lastPostAt: 300,
} as unknown as db.Channel;

function makeGroup(channels: db.Channel[], mainChat?: string): db.Group {
  return {
    id: '~zod/workspace',
    title: 'Workspace',
    blob: mainChat ? JSON.stringify({ version: 2, mainChat }) : null,
    channels,
    navSections: [
      {
        id: 'work',
        title: 'Work',
        channels: channels.map((channel, channelIndex) => ({
          channelId: channel.id,
          channelIndex,
        })),
      },
    ],
  } as unknown as db.Group;
}

function renderSidebar(
  group: db.Group,
  props: Partial<React.ComponentProps<typeof GroupChannelsScreenView>> = {}
) {
  mocks.flashListData = [];
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      <GroupChannelsScreenView
        group={group}
        onChannelPressed={vi.fn()}
        onJoinChannel={vi.fn()}
        onBackPressed={vi.fn()}
        onGoToGroupMembers={vi.fn()}
        onPressManageChannels={vi.fn()}
        onPressActivity={vi.fn()}
        {...props}
      />
    );
  });
  const row = (testID: string) =>
    renderer.root.findAll(
      (node) =>
        (node.type as unknown) === 'PanelRow' && node.props.testID === testID
    )[0]?.props;
  const hasActivity = !!row('GroupChannelsActivity');
  const activitySelected = row('GroupChannelsActivity')?.selected;
  const newChannel = row('GroupChannelsNewChannel');
  const hasBack = !!renderer.root.find(
    (node) => (node.type as unknown) === 'ScreenHeader'
  ).props.backAction;
  const items = mocks.flashListData;
  act(() => renderer.unmount());
  return { hasActivity, activitySelected, newChannel, hasBack, items };
}

describe('GroupChannelsScreenView main chat placement', () => {
  beforeEach(() => {
    mocks.sortBy = 'arranged';
    mocks.isAdmin = true;
  });

  it('places the main chat directly below Activity, ahead of section headers', () => {
    const { hasActivity, items } = renderSidebar(
      makeGroup([general, flooring, notes])
    );

    expect(hasActivity).toBe(true);
    expect(items.map((item) => item.id)).toEqual([
      general.id,
      'section-work',
      flooring.id,
      notes.id,
    ]);
  });

  it('moves the newly chosen main chat directly below Activity', () => {
    const { items } = renderSidebar(
      makeGroup([general, flooring, notes], flooring.id)
    );

    expect(items.map((item) => item.id)).toEqual([
      flooring.id,
      'section-work',
      general.id,
      notes.id,
    ]);
  });

  it('keeps the main chat directly below Activity when sorted by recency', () => {
    mocks.sortBy = 'recency';
    const { items } = renderSidebar(
      makeGroup([general, flooring, notes], general.id)
    );

    expect(items.map((item) => item.id)).toEqual([
      general.id,
      // Untitled: the gap that sets the main chat apart, as on mobile.
      'section-recent',
      notes.id,
      flooring.id,
    ]);
  });

  it('omits empty section headers when the workspace only has its main chat', () => {
    const { items } = renderSidebar(makeGroup([general]));

    expect(items.map((item) => item.id)).toEqual([general.id]);
  });
});

describe('GroupChannelsScreenView controls', () => {
  beforeEach(() => {
    mocks.sortBy = 'arranged';
    mocks.isAdmin = true;
  });

  it('has a back button only when it has somewhere to go back to', () => {
    const group = makeGroup([general]);

    expect(renderSidebar(group).hasBack).toBe(true);
    expect(renderSidebar(group, { onBackPressed: undefined }).hasBack).toBe(
      false
    );
  });

  it('offers a new channel to admins only', () => {
    const onPressCreateChannel = vi.fn();
    const group = makeGroup([general]);

    const { newChannel } = renderSidebar(group, { onPressCreateChannel });
    newChannel?.onPress?.();
    expect(onPressCreateChannel).toHaveBeenCalledWith(group.id);

    mocks.isAdmin = false;
    expect(
      renderSidebar(group, { onPressCreateChannel }).newChannel
    ).toBeUndefined();
  });

  it('marks Activity while its screen is showing', () => {
    const group = makeGroup([general]);

    expect(renderSidebar(group).activitySelected).toBe(false);
    expect(
      renderSidebar(group, { focusedScreen: 'WorkspaceActivity' })
        .activitySelected
    ).toBe(true);
  });
});
