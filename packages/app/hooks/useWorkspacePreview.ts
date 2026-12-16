import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useMemo } from 'react';

import { useWorkspaceLineClock } from './useWorkspaceLineClock';

export interface WorkspacePreview {
  mainChat: db.Channel;
  /** The activity line at the end of the main chat, when it is the latest. */
  line: string | null;
  post: db.Post | null;
}

/**
 * What a workspace's row in the chat list previews: the latest thing in its
 * main chat, a message or an activity line, or neither while the main chat is
 * empty. Null only where there is no main chat.
 */
export function useWorkspacePreview(group: db.Group): WorkspacePreview | null {
  // The same channels `getGroup` reads, so this picks the main chat that
  // opening the workspace does.
  const channels = useMemo(
    () =>
      (group.channels ?? []).filter(
        (channel) => channel.currentUserIsMember === true
      ),
    [group.channels]
  );
  const mainChat = useMemo(() => {
    const id = logic.getProjectMainChat({ ...group, channels })?.id;
    return channels.find((channel) => channel.id === id);
  }, [channels, group]);
  const post = mainChat?.lastPost ?? null;
  const lastPostSentAt = post?.sentAt ?? null;

  // Reading a workspace's activity is work for every row in the list, so only
  // rows where another channel may have had the last word do it.
  const mayEndInLine =
    !!mainChat &&
    channels.some(
      (channel) =>
        channel.id !== mainChat.id &&
        Math.max(channel.lastPostAt ?? 0, channel.unread?.updatedAt ?? 0) +
          logic.WORKSPACE_ACTIVITY_QUIET_MS >
          (lastPostSentAt ?? 0)
    );
  const rows = store.useWorkspaceActivity(mayEndInLine ? group.id : null);
  const now = useWorkspaceLineClock(rows, mainChat?.id);

  return useMemo(() => {
    if (!mainChat) {
      return null;
    }
    const latest = logic.getLatestWorkspaceActivityLine(rows, {
      now,
      mainChatId: mainChat.id,
      lastPostSentAt,
    });
    if (!latest) {
      return { mainChat, line: null, post };
    }
    const title =
      channels.find((channel) => channel.id === latest.channelId)?.title ||
      'a channel';
    return {
      mainChat,
      line: `${logic.describeWorkspaceActivityLine(latest)} in ${title}`,
      post: null,
    };
  }, [channels, lastPostSentAt, mainChat, now, post, rows]);
}
