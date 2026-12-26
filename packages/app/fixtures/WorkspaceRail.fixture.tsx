import * as db from '@tloncorp/shared/db';

import { WorkspaceRail } from '../features/chat-list/WorkspaceRail';
import { DESKTOP_WORKSPACE_RAIL_WIDTH, NavigationProvider, View } from '../ui';
import { FixtureWrapper } from './FixtureWrapper';
import {
  groupWithColorAndNoImage,
  groupWithImage,
  groupWithLongTitle,
  groupWithNoColorOrImage,
} from './fakeData';

const workspaceChat = (group: db.Group): db.Chat => ({
  type: 'group',
  id: group.id,
  group,
  pin: null,
  isPending: false,
  volumeSettings: null,
  timestamp: 0,
  unreadCount: 0,
});

const sections = [
  { title: 'Pinned', data: [workspaceChat(groupWithImage)] },
  {
    title: 'All',
    data: [
      groupWithColorAndNoImage,
      groupWithLongTitle,
      groupWithNoColorOrImage,
    ].map(workspaceChat),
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
