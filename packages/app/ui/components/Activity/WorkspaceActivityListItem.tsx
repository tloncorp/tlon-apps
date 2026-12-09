import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { Text } from '@tloncorp/ui';
import React, { useCallback } from 'react';
import { XStack, YStack } from 'tamagui';

import { useChannelTitle } from '../../utils';
import { ChannelAvatar, ContactAvatar } from '../Avatar';
import { UnreadDot } from '../UnreadDot';
import {
  ActivitySummaryContent,
  ActivitySummaryFrame,
} from './ActivityListItem';
import {
  ActivitySummaryAuthorList,
  SummaryText,
} from './ActivitySummaryMessage';

/** A row of a workspace's Activity screen, in the style of the Activity tab. */
export const WorkspaceActivityListItem = React.memo(
  function WorkspaceActivityListItem({
    row,
    channel,
    group,
    isUnread,
    onPress,
  }: {
    row: logic.WorkspaceActivityRow;
    channel: db.Channel | undefined;
    group: db.Group | undefined;
    isUnread: boolean;
    onPress: (row: logic.WorkspaceActivityRow, channel: db.Channel) => void;
  }) {
    const newest = row.posts[row.posts.length - 1];
    const channelTitle = useChannelTitle(channel ?? null) ?? '';
    const title = row.parentId ? `${channelTitle} · Thread` : channelTitle;
    const handlePress = useCallback(() => {
      if (channel) {
        onPress(row, channel);
      }
    }, [channel, onPress, row]);
    const preview = newest.textContent || newest.title || '';

    return (
      // The frame takes the press itself: its pressStyle makes it the touch
      // responder on native, so a wrapping Pressable would never see the tap.
      <ActivitySummaryFrame
        backgroundColor={isUnread ? '$positiveBackground' : 'unset'}
        pressStyle={{ backgroundColor: '$secondaryBackground' }}
        cursor="pointer"
        onPress={handlePress}
        testID="WorkspaceActivityRow"
      >
        <ContactAvatar
          size="$3.5xl"
          innerSigilSize={16}
          contactId={newest.authorId}
        />
        <ActivitySummaryContent>
          <XStack alignItems="center" gap="$s">
            {isUnread ? <UnreadDot /> : null}
            {channel && group ? (
              <ChannelAvatar size="$xl" model={{ ...channel, group }} />
            ) : null}
            <Text
              size="$label/m"
              color="$tertiaryText"
              numberOfLines={1}
              flexShrink={1}
            >
              {title}
            </Text>
            <Text size="$label/m" color="$tertiaryText" flexShrink={0}>
              {logic.makePrettyRelativeDate(new Date(row.lastAt))} ·{' '}
              {logic.makePrettyTime(new Date(row.lastAt))}
            </Text>
          </XStack>
          <YStack>
            <RowSummary row={row} />
            {preview ? (
              <Text
                size="$label/m"
                color="$secondaryText"
                numberOfLines={2}
                trimmed={false}
              >
                {preview}
              </Text>
            ) : null}
          </YStack>
        </ActivitySummaryContent>
      </ActivitySummaryFrame>
    );
  }
);

function RowSummary({ row }: { row: logic.WorkspaceActivityRow }) {
  const count = row.posts.length;
  if (row.isMention) {
    return (
      <SummaryText>
        <ActivitySummaryAuthorList contactIds={row.authorIds} />
        {' mentioned you:'}
      </SummaryText>
    );
  }
  if (count === 1) {
    return (
      <SummaryText>
        <ActivitySummaryAuthorList contactIds={row.authorIds} />:
      </SummaryText>
    );
  }
  const verb =
    row.kind === 'replies'
      ? ` replied ${count} times`
      : row.kind === 'messages'
        ? ` sent ${count} messages`
        : ` added ${count} posts`;
  return (
    <SummaryText>
      <ActivitySummaryAuthorList contactIds={row.authorIds} />
      {verb}:
    </SummaryText>
  );
}
