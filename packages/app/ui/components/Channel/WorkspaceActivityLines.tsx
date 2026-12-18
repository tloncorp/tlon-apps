import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useMemo, useState } from 'react';

import { useWorkspaceLineClock } from '../../../hooks/useWorkspaceLineClock';
import { useCurrentUserId } from '../../contexts/appDataContext';
import { useProjectMainChat } from '../../../hooks/useProjectWorkspace';
import type { PlacedActivity } from './conversationRows';
import { isVisibleChannelPost } from './postVisibility';

type Row = logic.WorkspaceActivityRow;

/**
 * The activity rows a workspace's main chat shows for what happened in its
 * other channels, its Buckets and Notes channels included, placed among the
 * `posts` the chat shows: before a post, or after the newest. Other chats get
 * none.
 */
export function useWorkspaceActivityLines(
  channel: db.Channel,
  posts: db.Post[] | null | undefined,
  { hasOlderPosts }: { hasOlderPosts?: boolean } = {}
): PlacedActivity | undefined {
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
      return undefined;
    }
    // Placed against the posts the scroller renders, so no line is attached
    // to a hidden post.
    const visiblePosts = posts.filter((post) =>
      isVisibleChannelPost(post, currentUserId, channel.id, group?.hostUserId)
    );
    const placed = logic.placeWorkspaceActivityLines(lines, visiblePosts, {
      hasOlderPosts: hasOlderPosts ?? true,
    });
    const toEntries = (rows: Row[]) =>
      rows.flatMap((row) => {
        const rowChannel = channelsById.get(row.channelId);
        return rowChannel
          ? [
              {
                kind: 'activity' as const,
                row,
                channel: rowChannel,
                // The list redraws a row only when this changes, so it holds
                // what can change about it: its posts and their text, and the
                // channel's title.
                signature: JSON.stringify([
                  rowSignature(row),
                  rowChannel.title ?? '',
                ]),
              },
            ]
          : [];
      });
    const beforePost: PlacedActivity['beforePost'] = new Map();
    placed.beforePost.forEach((rows, postId) => {
      beforePost.set(postId, toEntries(rows));
    });
    return { beforePost, trailing: toEntries(placed.trailing) };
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
