import { AppDataContextProvider } from '../ui';
import { ProjectPinsBar } from '../ui/components/Channel/ProjectPinsBar';
import { ProjectPanel } from '../ui/components/ProjectPanel';
import { FixtureWrapper } from './FixtureWrapper';
import { group as fakeGroup, tlonLocalIntros } from './fakeData';

const unread = (count: number, notify: boolean) => ({
  channelId: '',
  type: 'channel' as const,
  count,
  notify,
  countWithoutThreads: count,
  updatedAt: 0,
});

const channel = (
  id: string,
  title: string,
  type: typeof tlonLocalIntros.type = 'chat',
  overrides: Partial<typeof tlonLocalIntros> = {}
) => ({ ...tlonLocalIntros, id, title, type, unread: null, ...overrides });

const main = channel('chat/~zod/main', 'General');
const talk = channel('chat/~zod/talk', 'Chapter talk', 'chat', {
  unread: unread(5, false),
});
const organizers = channel('chat/~zod/organizers', 'Organizers', 'chat', {
  unread: unread(1, true),
  readerRoles: [{ channelId: 'chat/~zod/organizers', roleId: 'organizer' }],
});
const reading = channel('notes/~zod/reading', 'Now reading', 'notes');
const photos = channel('heap/~zod/photos', 'Photos', 'gallery');
const noop = () => {};

function PanelFixture({ isAdmin }: { isAdmin: boolean }) {
  return (
    <AppDataContextProvider currentUserId="~nibset-napwyn">
      <FixtureWrapper fillWidth fillHeight backgroundColor="$background">
        <ProjectPanel
          group={fakeGroup}
          mainChat={main}
          sections={[
            {
              id: 'recent',
              title: 'Recent',
              channels: isAdmin
                ? [talk, organizers, reading, photos]
                : [talk, reading, photos],
            },
          ]}
          available={
            isAdmin ? [] : [channel('chat/~zod/offtopic', 'Off topic')]
          }
          currentChannelId={main.id}
          pinnedChannelIds={new Set([talk.id, reading.id])}
          canEditChannels={isAdmin}
          canEditInstructions={isAdmin}
          showContextLens={false}
          onPressClose={noop}
          onPressInfo={noop}
          onPressChannel={noop}
          onPressJoin={noop}
          onPressAdd={noop}
          onPressEditChannels={noop}
          onPressJoinRequests={noop}
          onPressInstructions={noop}
          onPressContextLens={noop}
        />
      </FixtureWrapper>
    </AppDataContextProvider>
  );
}

function PinsFixture({ count }: { count: number }) {
  return (
    <AppDataContextProvider currentUserId="~nibset-napwyn">
      <FixtureWrapper fillWidth backgroundColor="$background">
        <ProjectPinsBar
          floating={false}
          floatingHeaderHeight={0}
          project={{
            group: fakeGroup,
            isMainChat: true,
            pinnedChannels: [talk, reading, organizers, photos].slice(0, count),
            panel: { onPress: noop, hasUnreads: false },
            onPressPin: noop,
          }}
        />
      </FixtureWrapper>
    </AppDataContextProvider>
  );
}

export default {
  'Panel (admin)': <PanelFixture isAdmin />,
  'Panel (member)': <PanelFixture isAdmin={false} />,
  'Pins (one)': <PinsFixture count={1} />,
  'Pins (three)': <PinsFixture count={3} />,
  'Pins (more than fit)': <PinsFixture count={4} />,
};
