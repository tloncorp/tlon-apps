import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { ReactElement, useMemo, useState } from 'react';

import { useWorkspaceLineClock } from '../../../hooks/useWorkspaceLineClock';
import { useCurrentUserId } from '../../contexts/appDataContext';
import { useProjectMainChat } from '../../../hooks/useProjectWorkspace';
import { WorkspaceActivityRowGroup } from './WorkspaceActivityRows';
import { isVisibleChannelPost } from './postVisibility';

type Row = logic.WorkspaceActivityRow;

export interface ActivityLinesBeforePost {
  /** Changes only when the lines shown before the post change. */
  key: string;
  element: ReactElement;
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
    const beforePost = new Map<string, ActivityLinesBeforePost>();
    placed.beforePost.forEach((group, postId) => {
      beforePost.set(postId, {
        // The scroller redraws a line only when this changes, so it carries
        // what can change about a line: how many posts, the channel's title.
        key: group
          .map(
            (row) =>
              `${row.key}+${row.posts.length}@${channelsById.get(row.channelId)?.title ?? ''}`
          )
          .join('|'),
        element: (
          <WorkspaceActivityRowGroup rows={group} channelsById={channelsById} />
        ),
      });
    });
    return {
      beforePost,
      trailing: placed.trailing.length ? (
        <WorkspaceActivityRowGroup
          rows={placed.trailing}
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
        row.posts.length,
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
