import type * as db from '@tloncorp/shared/db';

import {
  AppDataContextProvider,
  GroupChannelsScreenView,
  NavigationProvider,
  View,
} from '../ui';
import { FixtureWrapper } from './FixtureWrapper';
import { group as fakeGroup, tlonLocalIntros } from './fakeData';

const channel = (
  id: string,
  title: string,
  type: db.Channel['type'],
  overrides: Partial<db.Channel> = {}
): db.Channel => ({
  ...tlonLocalIntros,
  id,
  title,
  type,
  unread: null,
  ...overrides,
});

const unread = (count: number, notify: boolean) => ({
  channelId: '',
  type: 'channel' as const,
  count,
  notify,
  countWithoutThreads: count,
  updatedAt: 0,
});

const main = channel('chat/~zod/main', 'General', 'chat');
const channels = [
  main,
  channel('chat/~zod/talk', 'Chapter talk', 'chat', {
    unread: unread(5, false),
  }),
  channel('chat/~zod/organizers', 'Organizers', 'chat', {
    unread: unread(1, true),
    readerRoles: [{ channelId: 'chat/~zod/organizers', roleId: 'organizer' }],
  }),
  channel('notes/~zod/reading', 'Now reading', 'notes'),
  channel(
    'heap/~zod/photos',
    'Photos from the last several chapter meetups',
    'gallery'
  ),
  channel('buckets/~zod/files', 'Shared files', 'buckets'),
  channel('chat/~zod/random', 'Random', 'chat', {
    unread: unread(12, false),
    volumeSettings: {
      itemId: 'chat/~zod/random',
      itemType: 'channel',
      level: 'hush',
    },
  }),
];
const joinRequest = {
  groupId: fakeGroup.id,
  contactId: '~solfer-magfed',
};
const noop = () => {};

function WorkspacePanelFixture({
  focusedScreen,
  joinRequests,
  onBackPressed,
}: {
  focusedScreen?: string;
  joinRequests?: db.Group['joinRequests'];
  onBackPressed?: () => void;
}) {
  return (
    <AppDataContextProvider currentUserId="~nibset-napwyn">
      <FixtureWrapper fillWidth fillHeight backgroundColor="$background">
        <View width={260} flex={1}>
          <NavigationProvider
            focusedChannelId={focusedScreen ? undefined : main.id}
          >
            <GroupChannelsScreenView
              group={{
                ...fakeGroup,
                channels,
                navSections: [],
                joinRequests,
              }}
              unjoinedChannels={[
                channel('chat/~zod/offtopic', 'Off topic', 'chat'),
              ]}
              focusedScreen={focusedScreen}
              onChannelPressed={noop}
              onJoinChannel={noop}
              onBackPressed={onBackPressed}
              onGoToGroupMembers={noop}
              onPressManageChannels={noop}
              onPressCreateChannel={noop}
              onPressActivity={noop}
              onPressSearch={noop}
            />
          </NavigationProvider>
        </View>
      </FixtureWrapper>
    </AppDataContextProvider>
  );
}

export default {
  Desktop: <WorkspacePanelFixture />,
  'Activity open': <WorkspacePanelFixture focusedScreen="WorkspaceActivity" />,
  'Join requests': <WorkspacePanelFixture joinRequests={[joinRequest]} />,
  'With a way back': <WorkspacePanelFixture onBackPressed={noop} />,
};
