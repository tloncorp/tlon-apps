import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { Pressable, Text } from '@tloncorp/ui';
import React, { useCallback } from 'react';

import { useChannelTitle } from '../../utils';
import { ContactName } from '../ContactNameV2';
import { ListItem, ListItemTimeText } from '../ListItem';
import { UnreadDot } from '../UnreadDot';

/**
 * A row of a workspace's Activity screen, shaped like the channel list row it
 * leads to: where it happened, the newest message, and how much there is.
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
        <ListItem alignItems="flex-start">
          {row.parentId ? (
            <ListItem.SystemIcon icon="Reply" />
          ) : channel ? (
            <ListItem.ChannelIcon model={channel} useTypeIcon />
          ) : (
            <ListItem.SystemIcon icon="ChannelTalk" />
          )}
          <ListItem.MainContent height="auto" gap="$xs">
            <ListItem.Title>
              {channelTitle}
              {row.parentId ? (
                <Text color="$tertiaryText" size="$label/l">
                  {' › Thread'}
                </Text>
              ) : null}
            </ListItem.Title>
            <ListItem.PostPreview
              post={{
                authorId: newest.authorId,
                textContent: newest.textContent || newest.title,
                hidden: newest.hidden ?? false,
              }}
            />
            <RowSummary row={row} />
          </ListItem.MainContent>
          <ListItem.EndContent justifyContent="flex-start" gap="$s">
            <ListItemTimeText>
              {logic.makePrettyTime(new Date(row.lastAt))}
            </ListItemTimeText>
            {isUnread ? <UnreadDot testID="WorkspaceActivityUnread" /> : null}
          </ListItem.EndContent>
        </ListItem>
      </Pressable>
    );
  }
);

/** How much the row holds, when the preview alone doesn't say. */
function RowSummary({ row }: { row: logic.WorkspaceActivityRow }) {
  if (row.isMention) {
    return <ListItem.Subtitle>Mentioned you</ListItem.Subtitle>;
  }
  const count = row.posts.length;
  if (count === 1) {
    return null;
  }
  const noun =
    row.kind === 'replies'
      ? 'replies'
      : row.kind === 'messages'
        ? 'messages'
        : 'posts';
  return (
    <ListItem.Subtitle>
      {`${count} ${noun}`}
      {row.authorIds.length > 1 ? (
        <>
          {' from '}
          <AuthorNames contactIds={row.authorIds} />
        </>
      ) : null}
    </ListItem.Subtitle>
  );
}

function AuthorNames({ contactIds }: { contactIds: string[] }) {
  const shown = contactIds.slice(0, 2);
  const others = contactIds.length - shown.length;
  return (
    <>
      {shown.map((id, i) => (
        <React.Fragment key={id}>
          {i > 0 ? (others > 0 ? ', ' : ' and ') : null}
          <ContactName contactId={id} color="$tertiaryText" />
        </React.Fragment>
      ))}
      {others > 0
        ? ` and ${others} ${others === 1 ? 'other' : 'others'}`
        : null}
    </>
  );
}
