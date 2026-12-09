import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { Icon, Pressable, Text } from '@tloncorp/ui';
import React, {
  ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { XStack, YStack } from 'tamagui';

import { useOpenWorkspaceActivityRow } from '../../../hooks/useOpenWorkspaceActivityRow';
import { useCurrentUserId } from '../../contexts/appDataContext';
import { useProjectMainChat } from '../../../hooks/useProjectWorkspace';
import { getChannelTypeIcon } from '../../utils/channelUtils';
import { ContactAvatar } from '../Avatar';
import { ContactName } from '../ContactNameV2';
import { isVisibleChannelPost } from './postVisibility';

type Row = logic.WorkspaceActivityRow;

export interface ActivityLinesBeforePost {
  /** Changes only when the lines shown before the post change. */
  key: string;
  element: ReactElement;
}

/**
 * The system lines a workspace's main chat shows for busy stretches in its
 * other channels, placed among the `posts` the chat shows. Other chats get
 * nothing.
 */
export function useWorkspaceActivityLines(
  channel: db.Channel,
  posts: db.Post[] | null | undefined,
  { hasOlderPosts }: { hasOlderPosts?: boolean } = {}
): {
  beforePost: Map<string, ActivityLinesBeforePost> | undefined;
  trailing: ReactElement | null;
} {
  const { data: group } = store.useGroup({ id: channel.groupId ?? '' });
  const currentUserId = useCurrentUserId();
  const mainChat = useProjectMainChat(group);
  const isMainChat = !!mainChat && mainChat.id === channel.id;
  const rows = store.useWorkspaceActivity(isMainChat ? channel.groupId : null);
  const now = useLineClock(rows, channel.id);
  useStretchesForHistory(isMainChat ? channel.groupId : null, posts);

  const lines = useUnchangedLines(
    useMemo(
      () =>
        isMainChat
          ? logic.getWorkspaceActivityLines(rows, {
              now,
              mainChatId: channel.id,
            })
          : [],
      [channel.id, isMainChat, now, rows]
    )
  );

  const channelsById = useMemo(
    () => new Map((group?.channels ?? []).map((c) => [c.id, c])),
    [group?.channels]
  );

  return useMemo(() => {
    if (!lines.length || !posts) {
      return { beforePost: undefined, trailing: null };
    }
    // Placed against the posts the scroller renders, so no line is attached
    // to a hidden post.
    const visiblePosts = posts.filter((post) =>
      isVisibleChannelPost(post, currentUserId, channel.id, group?.hostUserId)
    );
    const placed = logic.placeWorkspaceActivityLines(lines, visiblePosts, {
      hasOlderPosts: hasOlderPosts ?? true,
    });
    const beforePost = new Map<string, ActivityLinesBeforePost>();
    placed.beforePost.forEach((group, postId) => {
      beforePost.set(postId, {
        key: group.map((row) => row.key).join('|'),
        element: (
          <WorkspaceActivityLineGroup
            lines={group}
            channelsById={channelsById}
          />
        ),
      });
    });
    return {
      beforePost,
      trailing: placed.trailing.length ? (
        <WorkspaceActivityLineGroup
          lines={placed.trailing}
          channelsById={channelsById}
        />
      ) : null,
    };
  }, [
    channel.id,
    channelsById,
    currentUserId,
    group?.hostUserId,
    hasOlderPosts,
    lines,
    posts,
  ]);
}

/**
 * On a desk that runs %stretches, fetches the stretches filed while the
 * loaded history was written, so lines appear however far back it goes. It
 * fetches again only when older posts load.
 */
function useStretchesForHistory(
  groupId: string | null | undefined,
  posts: db.Post[] | null | undefined
) {
  const fromShip = store.useDeskSupportsStretches();
  const oldest = useMemo(
    () =>
      posts?.length
        ? posts.reduce((min, post) => Math.min(min, post.sentAt), Infinity)
        : null,
    [posts]
  );
  useEffect(() => {
    if (!fromShip || !groupId || oldest === null) {
      return;
    }
    store.syncWorkspaceActivityRange(groupId, oldest, Date.now()).catch(() => {
      // The lines fall back to what is already stored.
    });
  }, [fromShip, groupId, oldest]);
}

/**
 * The lines from the last render when they would show the same thing. The
 * rows are rebuilt after every post in the workspace, but a new message
 * elsewhere rarely changes a line, and new line objects would make the chat
 * redraw every message on screen.
 */
function useUnchangedLines(lines: Row[]) {
  const signature = lines
    .map((row) =>
      [
        row.key,
        row.count,
        row.firstAt,
        row.lastAt,
        row.authorIds.join(','),
      ].join(':')
    )
    .join('|');
  const [kept, setKept] = useState({ signature, lines });
  if (kept.signature !== signature) {
    setKept({ signature, lines });
    return lines;
  }
  return kept.lines;
}

/**
 * The time lines are judged at. It moves each time a busy row is due to close,
 * so every line appears without waiting for the next post.
 */
function useLineClock(rows: Row[], mainChatId: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const current = Date.now();
    const pending = rows.filter(
      (row) => row.channelId !== mainChatId && logic.isLineWorthy(row)
    );
    if (pending.some((row) => row.closesAt > now && row.closesAt <= current)) {
      setNow(current);
      return;
    }
    const nextClose = pending.reduce(
      (soonest, row) =>
        row.closesAt > current ? Math.min(soonest, row.closesAt) : soonest,
      Infinity
    );
    if (nextClose === Infinity) {
      return;
    }
    const timer = setTimeout(
      () => setNow(Date.now()),
      nextClose - current + 1000
    );
    return () => clearTimeout(timer);
  }, [mainChatId, now, rows]);
  return now;
}

function WorkspaceActivityLineGroup({
  lines,
  channelsById,
}: {
  lines: Row[];
  channelsById: Map<string, db.Channel>;
}) {
  const since = Math.min(...lines.map((row) => row.firstAt));
  return (
    <YStack paddingVertical="$l" gap="$l" alignItems="center">
      {lines.length > 1 && (
        <Text size="$label/s" color="$tertiaryText">
          {`Since ${formatClock(since)}`}
        </Text>
      )}
      {lines.map((row) => (
        <WorkspaceActivityLine
          key={row.key}
          row={row}
          channel={channelsById.get(row.channelId)}
        />
      ))}
    </YStack>
  );
}

const WorkspaceActivityLine = React.memo(function WorkspaceActivityLine({
  row,
  channel,
}: {
  row: Row;
  channel: db.Channel | undefined;
}) {
  const openRow = useOpenWorkspaceActivityRow();
  const handlePress = useCallback(() => {
    if (channel) {
      openRow(row, channel);
    }
  }, [channel, openRow, row]);

  const title = channel?.title || 'a channel';
  const others = row.authorIds.length - 2;

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      testID="WorkspaceActivityLine"
      alignItems="center"
      paddingHorizontal="$xl"
      gap="$xs"
    >
      <XStack alignItems="center" gap="$xs" maxWidth="100%">
        {channel && (
          <Icon
            type={getChannelTypeIcon(channel.type)}
            customSize={[16, 14]}
            color="$secondaryText"
          />
        )}
        <Text
          size="$label/s"
          fontSize={13}
          lineHeight={18}
          color="$secondaryText"
          numberOfLines={1}
          flexShrink={1}
        >
          {describeRow(row)} in {title}
        </Text>
        <Icon type="ChevronRight" customSize={[12, 12]} color="$tertiaryText" />
      </XStack>
      <XStack alignItems="center" gap="$s" maxWidth="100%">
        <XStack>
          {row.authorIds.slice(0, 3).map((authorId, index) => (
            <XStack
              key={authorId}
              marginLeft={index === 0 ? 0 : -4}
              borderRadius={5}
              borderWidth={1}
              borderColor="$background"
            >
              <ContactAvatar
                contactId={authorId}
                size="custom"
                width={14}
                height={14}
                borderRadius={4}
              />
            </XStack>
          ))}
        </XStack>
        <Text
          size="$label/s"
          color="$tertiaryText"
          numberOfLines={1}
          flexShrink={1}
        >
          <ContactName contactId={row.authorIds[0]} />
          {row.authorIds[1] ? (
            <>
              {others > 0 ? ', ' : ' and '}
              <ContactName contactId={row.authorIds[1]} />
            </>
          ) : null}
          {others > 0 ? ` and ${others} other${others === 1 ? '' : 's'}` : null}
          {' · '}
          {formatRange(row.firstAt, row.lastAt)}
        </Text>
      </XStack>
    </Pressable>
  );
});

function describeRow(row: Row) {
  const count = row.count;
  switch (row.kind) {
    case 'messages':
      return `${count} new messages`;
    case 'replies':
      return `${count} new replies in a thread`;
    case 'posts':
    case 'notes':
      return count === 1 ? 'New post' : `${count} new posts`;
  }
}

function formatClock(timestamp: number) {
  return logic.makePrettyTime(new Date(timestamp));
}

function formatRange(start: number, end: number) {
  const from = formatClock(start);
  const to = formatClock(end);
  return from === to ? from : `${from}–${to}`;
}
