import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { queryClient } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { WorkspaceActivityScreen } from '../features/top/WorkspaceActivityScreen';
import type { RootStackParamList } from '../navigation/types';
import {
  WorkspaceActivityListItem,
  WorkspaceActivityRowGroup,
} from '../ui/components/Channel/WorkspaceActivityRows';
import { buildConversationRows } from '../ui/components/Channel/conversationRows';
import { FixtureWrapper } from './FixtureWrapper';
import { createImageContent, createSimpleContent, group } from './fakeData';

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const now = Date.now();
const start = now - 90 * MIN;

function channel(id: string, type: db.ChannelType, title: string): db.Channel {
  return {
    id,
    type,
    title,
    groupId: group.id,
    currentUserIsMember: true,
  } as db.Channel;
}

const contractors = channel('chat/~zod/contractors', 'chat', 'Contractors');
const ideas = channel('heap/~zod/ideas', 'gallery', 'Ideas');
const plans = channel('diary/~zod/plans', 'notebook', 'Plans');
const specs = channel('notes/~zod/specs', 'notes', 'Specs');
const documents = channel('buckets/~zod/documents', 'buckets', 'Documents');
const channels = [contractors, ideas, plans, specs, documents];

function post(
  id: string,
  channelId: string,
  minutes: number,
  fields: Partial<db.Post>
): db.Post {
  const sentAt = start + minutes * MIN;
  return {
    id,
    channelId,
    groupId: group.id,
    authorId: '~ravmel-ropdyl',
    type: 'chat',
    sentAt,
    receivedAt: sentAt,
    syncedAt: 0,
    ...fields,
  } as db.Post;
}

const photo = (seed: string) => `https://picsum.photos/seed/${seed}/300/300`;

const posts: db.Post[] = [
  post('c1', contractors.id, 0, {
    authorId: '~solfer-magfed',
    textContent: 'Plumber can do Thursday at 8.',
    content: createSimpleContent('Plumber can do Thursday at 8.'),
  }),
  post('c2', contractors.id, 2, {
    textContent: 'Then cabinets Friday, if the plumbing is signed off.',
    content: createSimpleContent(
      'Then cabinets Friday, if the plumbing is signed off.'
    ),
  }),
  ...['tile', 'sink', 'oak', 'hex', 'marble', 'brass'].map((seed, index) =>
    post(`g${index}`, ideas.id, 20 + index, {
      type: 'block',
      authorId: '~ravmel-ropdyl',
      hasImage: true,
      content: createImageContent(photo(seed)),
    })
  ),
  post('n1', plans.id, 40, {
    type: 'note',
    authorId: '~solfer-magfed',
    title: 'Permit drawing checklist',
    image: photo('plans'),
    textContent:
      'Sink cutout at 33 inches, the vent run, and the outlet spacing the inspector flagged. Everything else from the first drawing stands.',
    content: createSimpleContent('Sink cutout at 33 inches.'),
  }),
];

function file(
  id: number,
  name: string,
  mime: string,
  size: number,
  parentId: number | null
) {
  return {
    id,
    parentId,
    name,
    kind: 'file' as const,
    createdBy: '~ravmel-ropdyl',
    createdAt: Math.floor((start + 60 * MIN) / 1000),
    updatedBy: '~ravmel-ropdyl',
    updatedAt: Math.floor((start + 60 * MIN) / 1000),
    file: {
      mime,
      size,
      checksum: null,
      objectKey: `objects/${id}`,
      status: 'ready' as const,
    },
  };
}

const bucketEntries = [
  {
    id: 1,
    parentId: null,
    name: 'Permits',
    kind: 'folder' as const,
    createdBy: '~ravmel-ropdyl',
    createdAt: 1,
    updatedBy: '~ravmel-ropdyl',
    updatedAt: 1,
  },
  file(2, 'Floor plan v3.pdf', 'application/pdf', 2_200_000, 1),
  file(3, 'Inspector notes.pdf', 'application/pdf', 340_000, 1),
  file(4, 'Vent run.jpg', 'image/jpeg', 1_800_000, 1),
  file(5, 'Tile spec.pdf', 'application/pdf', 120_000, 1),
];

const rows = logic
  .groupWorkspaceActivity([
    ...posts,
    logic.notesNoteActivityItem({
      channelId: specs.id,
      noteId: '42',
      authorId: '~solfer-magfed',
      at: start + 50 * MIN,
      title: 'Cabinet hardware',
      edited: false,
    }),
    ...bucketEntries.flatMap((entry) =>
      entry.kind === 'file'
        ? [
            logic.bucketFileActivityItem({
              channelId: documents.id,
              entryId: entry.id,
              parentId: entry.parentId,
              createdBy: entry.createdBy,
              createdAt: entry.createdAt,
            }),
          ]
        : []
    ),
  ])
  .reverse();

// The chat and gallery rows moved to yesterday, to show the rows dated by the
// chat's day dividers, as list rows of their own.
const rowsOverDays = rows
  .map((row) =>
    row.kind === 'messages' || row.kind === 'posts'
      ? {
          ...row,
          firstAt: row.firstAt - DAY,
          lastAt: row.lastAt - DAY,
          closesAt: row.closesAt - DAY,
        }
      : row
  )
  .sort((a, b) => a.lastAt - b.lastAt);

async function seed() {
  await db.insertChannels(channels);
  await db.insertChannelPosts({ posts });
  await db.replaceBucketEntries({
    channelId: documents.id,
    revision: 1,
    entries: bucketEntries,
  });
  queryClient.setQueryData(['noteReference', specs.id, '42'], {
    host: '~zod',
    flagName: 'specs',
    id: 42,
    title: 'Cabinet hardware',
    snippet:
      'Brass pulls on the lowers, knobs on the uppers. Ana is ordering samples this week.',
    author: '~solfer-magfed',
    updatedAt: start + 50 * MIN,
    notebookTitle: 'Specs',
  });
}

function Rows({ split, overDays }: { split: boolean; overDays?: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    seed().then(() => setReady(true));
  }, []);
  const channelsById = useMemo(
    () => new Map(channels.map((c) => [c.id, c])),
    []
  );
  if (!ready) {
    return null;
  }
  return (
    <FixtureWrapper fillWidth fillHeight safeArea backgroundColor="$background">
      <ScrollView>
        {overDays ? (
          buildConversationRows({
            posts: [],
            heldBack: null,
            activity: {
              beforePost: new Map(),
              trailing: rowsOverDays.flatMap((row) => {
                const rowChannel = channelsById.get(row.channelId);
                return rowChannel
                  ? [
                      {
                        kind: 'activity' as const,
                        row,
                        channel: rowChannel,
                        signature: row.key,
                      },
                    ]
                  : [];
              }),
            },
          }).map((item) =>
            item.kind === 'activity' ? (
              <WorkspaceActivityListItem
                key={item.row.key}
                row={item.row}
                channel={item.channel}
                signature={item.signature}
                divider={item.opensDay ? 'day' : null}
                opensDay={item.opensDay}
                unreadCount={0}
              />
            ) : null
          )
        ) : split ? (
          rows.map((row) => (
            <WorkspaceActivityRowGroup
              key={row.key}
              rows={[row]}
              channelsById={channelsById}
            />
          ))
        ) : (
          <WorkspaceActivityRowGroup rows={rows} channelsById={channelsById} />
        )}
      </ScrollView>
    </FixtureWrapper>
  );
}

const screenOnlyPosts: db.Post[] = [
  post('m1', contractors.id, 45, {
    authorId: '~solfer-magfed',
    textContent: 'Can you sign off on the plumbing today?',
    content: [{ inline: [{ ship: '~zod' }] }],
  }),
  post('r1', contractors.id, 55, {
    type: 'reply',
    parentId: 'c1',
    authorId: '~solfer-magfed',
    textContent:
      'He asked whether the shutoff under the sink stays where it is, because moving it means opening the wall again and that pushes the tile to the week after. I said to leave it unless you object.',
  }),
];

async function seedScreen() {
  await db.insertGroups({ groups: [group] });
  await seed();
  // The gallery's posts moved to yesterday, to show a second day.
  await db.insertChannelPosts({
    posts: [
      ...posts
        .filter((item) => item.channelId === ideas.id)
        .map((item) => ({ ...item, sentAt: item.sentAt - DAY })),
      ...screenOnlyPosts,
    ],
  });
}

const Stack =
  createNativeStackNavigator<Pick<RootStackParamList, 'WorkspaceActivity'>>();

/** The workspace's Activity screen, over the same posts. */
function ActivityScreen() {
  const { height } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    seedScreen().then(() => setReady(true));
  }, []);
  return ready ? (
    // On web the wrapper takes its height from its parent.
    <View style={{ height }}>
      <FixtureWrapper fillWidth fillHeight safeArea>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen
            name="WorkspaceActivity"
            component={WorkspaceActivityScreen}
            initialParams={{ groupId: group.id }}
          />
        </Stack.Navigator>
      </FixtureWrapper>
    </View>
  ) : null;
}

export default {
  'Activity screen': <ActivityScreen />,
  'Each kind': <Rows split />,
  'Several at once': <Rows split={false} />,
  'Over two days': <Rows split={false} overDays />,
};
