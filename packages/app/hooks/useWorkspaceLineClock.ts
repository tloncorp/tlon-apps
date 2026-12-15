import type * as logic from '@tloncorp/shared/logic';
import { useEffect, useState } from 'react';

/**
 * The time a workspace's activity lines are judged at. It moves each time a
 * row is due to close, so every line appears without waiting for the next
 * post.
 */
export function useWorkspaceLineClock(
  rows: logic.WorkspaceActivityRow[],
  mainChatId: string | undefined
) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const current = Date.now();
    const pending = rows.filter((row) => row.channelId !== mainChatId);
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
