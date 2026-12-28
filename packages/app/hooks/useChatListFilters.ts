import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import type { GroupedChats } from '@tloncorp/shared/db';
import { useCallback } from 'react';

import type { ChatListFilter } from './chatListFilters';
import { useChatListFilterSelection } from './useChatListFilterSelection';
import { useVisibleChatListFilters } from './useFilteredChats';

/** The filter tabs above the Workspaces list, as `ChatListFilterTabs` props. */
export function useChatListFilters({
  chats,
  loaded,
}: {
  chats: GroupedChats;
  loaded: boolean;
}) {
  const filters = useVisibleChatListFilters(chats);
  const { listFilter, selectFilter } = useChatListFilterSelection({
    visibleFilters: filters,
    loaded,
  });
  const onPressFilter = useCallback(
    (filter: ChatListFilter) => {
      if (filter === listFilter) return;
      trackEvent(AnalyticsEvent.HomeFilterSelected, { tab: filter });
      selectFilter(filter);
    },
    [listFilter, selectFilter]
  );
  return { filters, activeFilter: listFilter, onPressFilter };
}
