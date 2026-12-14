import type { GroupedChats } from '@tloncorp/shared/db';

const emptyChats: GroupedChats = { pinned: [], unpinned: [], pending: [] };

// React Query preserves unchanged data by reference. Forward changes in the
// same render, including row changes that leave order and unread totals intact.
export function useResolvedChats(
  chats: GroupedChats | null | undefined
): GroupedChats {
  return chats ?? emptyChats;
}
