import type * as db from '@tloncorp/shared/db';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';
import { GroupChannelsScreenView } from './GroupChannelsScreenView';

const mocks = vi.hoisted(() => ({
  sortBy: 'arranged' as 'recency' | 'arranged',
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
  Pressable: ({
    children,
    testID,
  }: {
    children?: React.ReactNode;
    testID?: string;
  }) => React.createElement('Pressable', { testID }, children),
  SectionListHeader: Object.assign(() => null, { Text: () => null }),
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
  getTokenValue: () => 0,
  getVariableValue: () => '#000',
  useTheme: () => ({ secondaryText: '#666' }),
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
  useIsAdmin: () => true,
}));

vi.mock('../utils/groupUtils', () => ({
  getGroupMemberCount: () => 2,
}));

vi.mock('./Badge', () => ({ Badge: () => null }));
vi.mock('./GroupAvatar', () => ({ GroupAvatar: () => null }));
vi.mock('./ListItem', () => ({
  ListItem: Object.assign(
    ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    {
      SystemIcon: () => null,
      MainContent: ({ children }: { children?: React.ReactNode }) => (
        <>{children}</>
      ),
      Title: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    }
  ),
}));
vi.mock('./ManageChannels/CreateChannelSheet', () => ({
  CreateChannelSheet: () => null,
}));
vi.mock('./ScreenHeader', () => ({ ScreenHeader: () => null }));
vi.mock('./SystemNotices', () => ({
  default: { ConnectedJoinRequestNotice: () => null },
}));
vi.mock('./Wayfinding/Notices', () => ({
  default: { GroupChannels: () => null },
}));
vi.mock('./listItems/ChannelListItem', () => ({
  ChannelListItem: () => null,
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

function renderSidebar(group: db.Group) {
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
      />
    );
  });
  const hasActivity =
    renderer.root.findAllByProps({ testID: 'GroupChannelsActivity' }).length >
    0;
  const items = mocks.flashListData;
  act(() => renderer.unmount());
  return { hasActivity, items };
}

describe('GroupChannelsScreenView main chat placement', () => {
  beforeEach(() => {
    mocks.sortBy = 'arranged';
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
