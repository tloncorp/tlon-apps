import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useMemo } from 'react';

import { useWorkspaceLineClock } from './useWorkspaceLineClock';

/**
 * Names the unread activity lines a workspace's main chat shows, or null when
 * it shows none: reading the main chat reads what they cover, so the chat
 * marks itself read while this changes even when its own posts are all read.
 */
export function useUnreadWorkspaceLinesStamp(
  groupId: string | null | undefined,
  mainChatId: string | null | undefined
): string | null {
  const unreads = store.useWorkspaceUnreads(mainChatId ? groupId : null);
  const hasUnreadElsewhere = !!unreads?.channels.some(
    (channel) => channel.channelId !== mainChatId && channel.count > 0
  );
  const rows = store.useWorkspaceActivity(hasUnreadElsewhere ? groupId : null);
  const now = useWorkspaceLineClock(rows, mainChatId ?? undefined);
  return useMemo(() => {
    if (!mainChatId || !unreads || !hasUnreadElsewhere) {
      return null;
    }
    const lines = logic.getUnreadWorkspaceActivityLines(rows, {
      now,
      mainChatId,
      unreads,
    });
    return lines.length
      ? lines.map((line) => `${line.key}@${line.lastAt}`).join(',')
      : null;
  }, [hasUnreadElsewhere, mainChatId, now, rows, unreads]);
}
