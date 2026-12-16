import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { ReactElement, useMemo, useState } from 'react';

import { useWorkspaceLineClock } from '../../../hooks/useWorkspaceLineClock';
import { useCurrentUserId } from '../../contexts/appDataContext';
import { useProjectMainChat } from '../../../hooks/useProjectWorkspace';
import { WorkspaceActivityDays } from './WorkspaceActivityRows';
import { isVisibleChannelPost } from './postVisibility';

type Row = logic.WorkspaceActivityRow;

export interface ActivityLinesBeforePost {
  /** Changes only when the lines shown before the post change. */
  key: string;
  /** Rows on the post's day, under its day divider. */
  element: ReactElement | null;
  /** Rows from earlier days, over the post's divider. */
  aboveDivider: ReactElement | null;
}

/**
 * The activity rows a workspace's main chat shows for what happened in its
 * other channels, its Buckets and Notes channels included, placed among the
 * `posts` the chat shows. Other chats get nothing.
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
  const postRows = store.useWorkspaceActivity(
    isMainChat ? channel.groupId : null
  );
  const itemRows = store.useWorkspaceItemActivity(
    isMainChat ? channel.groupId : null
  );
  const rows = useMemo(
    () => (itemRows.length ? [...postRows, ...itemRows] : postRows),
    [itemRows, postRows]
  );
  const now = useWorkspaceLineClock(rows, channel.id);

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
    // Rows are dated by the same day dividers as the posts, so each group is
    // split against the posts above and below it, as the scroller counts days.
    const ascending = [...visiblePosts].sort((a, b) => a.sentAt - b.sentAt);
    const dayOf = (post: db.Post | undefined) =>
      post ? (post.receivedAt ?? post.sentAt) : null;
    const render = (days: logic.WorkspaceActivityDay[]) =>
      days.length ? (
        <WorkspaceActivityDays days={days} channelsById={channelsById} />
      ) : null;
    const beforePost = new Map<string, ActivityLinesBeforePost>();
    placed.beforePost.forEach((group, postId) => {
      const index = ascending.findIndex((post) => post.id === postId);
      const days = logic.splitWorkspaceActivityDays(group, {
        previousAt: dayOf(ascending[index - 1]),
        nextAt: dayOf(ascending[index]),
      });
      beforePost.set(postId, {
        // The scroller redraws a line only when this changes, so it carries
        // what can change about a line: its posts and their text, the
        // channel's title, and which day divider it sits by.
        key: JSON.stringify(
          days.map((day) => [
            day.withNextPost,
            day.opensDay,
            day.rows.map((row) => [
              rowSignature(row),
              channelsById.get(row.channelId)?.title ?? '',
            ]),
          ])
        ),
        element: render(days.filter((day) => day.withNextPost)),
        aboveDivider: render(days.filter((day) => !day.withNextPost)),
      });
    });
    return {
      beforePost,
      trailing: render(
        logic.splitWorkspaceActivityDays(placed.trailing, {
          previousAt: dayOf(ascending.at(-1)),
          nextAt: null,
        })
      ),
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
 * The lines from the last render when they would show the same thing. The
 * rows are rebuilt after every post in the workspace, but a new message
 * elsewhere rarely changes a line, and new line objects would make the chat
 * redraw every message on screen.
 */
function useUnchangedLines(lines: Row[]) {
  const signature = JSON.stringify(lines.map(rowSignature));
  const [kept, setKept] = useState({ signature, lines });
  if (kept.signature !== signature) {
    setKept({ signature, lines });
    return lines;
  }
  return kept.lines;
}

/** What a row shows, including its posts' text, so an edit redraws it. */
function rowSignature(row: Row) {
  return [
    row.key,
    row.firstAt,
    row.lastAt,
    row.authorIds,
    row.posts.map((post) => [post.id, post.title, post.textContent]),
  ];
}
