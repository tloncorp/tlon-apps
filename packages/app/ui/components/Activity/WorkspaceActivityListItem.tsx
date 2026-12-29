import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { Pressable } from '@tloncorp/ui';
import React, { useCallback, useMemo } from 'react';
import { View, YStack } from 'tamagui';

import { ChannelProvider } from '../../contexts/channel';
import { useChannelTitle } from '../../utils';
import { ChannelTypeAvatar, ContactAvatar } from '../Avatar';
import { ContactName } from '../ContactNameV2';
import {
  ActivitySummaryContent,
  ActivitySummaryFrame,
  ActivitySummaryHeader,
} from './ActivityListItem';
import { ActivityPostStrip } from './ActivitySourceContent';
import {
  ActivitySummaryAuthorList,
  SummaryText,
} from './ActivitySummaryMessage';

// A busy gallery can add far more in one row than anyone scrolls through.
const STRIP_POSTS = 10;

/**
 * A row of a workspace's Activity screen, drawn like a block of the main
 * Activity feed: who was last to post, where, who else did, and what they
 * posted.
 */
export const WorkspaceActivityListItem = React.memo(
  function WorkspaceActivityListItem({
    row,
    channel,
    isUnread,
    onPress,
  }: {
    row: logic.WorkspaceActivityRow;
    channel: db.Channel | undefined;
    isUnread: boolean;
    onPress: (row: logic.WorkspaceActivityRow, channel: db.Channel) => void;
  }) {
    const newest = row.posts[row.posts.length - 1];
    const channelTitle = useChannelTitle(channel ?? null) ?? '';
    const handlePress = useCallback(() => {
      if (channel) {
        onPress(row, channel);
      }
    }, [channel, onPress, row]);

    return (
      <Pressable
        borderRadius="$xl"
        onPress={handlePress}
        pressStyle={{ backgroundColor: '$secondaryBackground' }}
        hoverStyle={{ backgroundColor: '$secondaryBackground' }}
        testID="WorkspaceActivityRow"
      >
        <ActivitySummaryFrame>
          <ContactAvatar
            size="$3.5xl"
            innerSigilSize={16}
            contactId={newest.authorId}
          />
          <ActivitySummaryContent>
            <ActivitySummaryHeader
              title={row.parentId ? `${channelTitle} › Thread` : channelTitle}
              unreadCount={isUnread ? 1 : 0}
              time={logic.makePrettyTime(new Date(row.lastAt))}
            >
              {channel ? (
                <ChannelTypeAvatar channel={channel} size="$xl" />
              ) : null}
            </ActivitySummaryHeader>
            <YStack>
              <RowSummary row={row} />
              {channel && (row.kind === 'posts' || row.kind === 'notes') ? (
                <RowPosts row={row} channel={channel} onPress={handlePress} />
              ) : (
                <SummaryText numberOfLines={2}>
                  <ContactName contactId={newest.authorId} />
                  {`: ${newest.textContent || newest.title || ''}`}
                </SummaryText>
              )}
            </YStack>
          </ActivitySummaryContent>
        </ActivitySummaryFrame>
      </Pressable>
    );
  }
);

/** Who posted and how much, when the content below doesn't say. */
function RowSummary({ row }: { row: logic.WorkspaceActivityRow }) {
  const count = row.posts.length;
  const showsAuthor = row.kind !== 'posts' && row.kind !== 'notes';
  if (count === 1 && showsAuthor && !row.isMention) {
    return null;
  }
  return (
    <SummaryText>
      <ActivitySummaryAuthorList contactIds={row.authorIds} />
      {row.isMention
        ? ' mentioned you:'
        : ` ${describePosts(row.kind, count)}:`}
    </SummaryText>
  );
}

function describePosts(kind: logic.WorkspaceActivityKind, count: number) {
  switch (kind) {
    case 'messages':
      return count === 1 ? 'sent a message' : `sent ${count} messages`;
    case 'replies':
      return count === 1 ? 'sent a reply' : `sent ${count} replies`;
    default:
      return count === 1 ? 'added a post' : `added ${count} posts`;
  }
}

/** A gallery or notebook row's posts, the newest first. */
function RowPosts({
  row,
  channel,
  onPress,
}: {
  row: logic.WorkspaceActivityRow;
  channel: db.Channel;
  onPress: () => void;
}) {
  const ids = useMemo(
    () =>
      row.posts
        .slice(-STRIP_POSTS)
        .reverse()
        .map((post) => post.id),
    [row.posts]
  );
  const { data: posts } = store.usePostsByIds(ids);
  const channelContext = useMemo(() => ({ channel }), [channel]);
  if (!posts) {
    // Holds the strip's place, so the list doesn't shift as its posts load.
    return <View height={128} marginVertical="$m" />;
  }
  return (
    <ChannelProvider value={channelContext}>
      <ActivityPostStrip
        posts={posts}
        isNote={row.kind === 'notes'}
        onPress={onPress}
      />
    </ChannelProvider>
  );
}
