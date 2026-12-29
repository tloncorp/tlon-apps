import * as db from '@tloncorp/shared/db';

import { WorkspaceRail } from '../features/chat-list/WorkspaceRail';
import { DESKTOP_WORKSPACE_RAIL_WIDTH, NavigationProvider, View } from '../ui';
import { FixtureWrapper } from './FixtureWrapper';
import {
  groupWithColorAndNoImage,
  groupWithImage,
  groupWithLongTitle,
  groupWithNoColorOrImage,
  groupWithSvgImage,
} from './fakeData';

const workspaceChat = (
  group: db.Group,
  {
    count = 0,
    notify = false,
    muted = false,
  }: { count?: number; notify?: boolean; muted?: boolean } = {}
): db.Chat => ({
  type: 'group',
  id: group.id,
  group: {
    ...group,
    // With no channels there is no main chat, so the workspace's own unread
    // is what the badge shows.
    channels: [],
    unread: { groupId: group.id, updatedAt: 0, count, notify },
    volumeSettings: muted
      ? { itemId: group.id, itemType: 'group', level: 'soft' }
      : null,
  },
  pin: null,
  isPending: false,
  volumeSettings: null,
  timestamp: 0,
  unreadCount: count,
});

const sections = [
  {
    title: 'Pinned',
    data: [
      workspaceChat(groupWithImage, { count: 3, notify: true }),
      workspaceChat(groupWithSvgImage, { count: 120, notify: true }),
    ],
  },
  {
    title: 'All',
    data: [
      workspaceChat(groupWithColorAndNoImage, { count: 12 }),
      workspaceChat(groupWithLongTitle, { count: 5, muted: true }),
      workspaceChat(groupWithNoColorOrImage, { muted: true }),
    ],
  },
];

export default (
  <FixtureWrapper fillWidth fillHeight innerBackgroundColor="$background">
    <NavigationProvider focusedGroupId={groupWithColorAndNoImage.id}>
      <View flex={1} width={DESKTOP_WORKSPACE_RAIL_WIDTH}>
        <WorkspaceRail sections={sections} onPressItem={() => {}} />
      </View>
    </NavigationProvider>
  </FixtureWrapper>
);
