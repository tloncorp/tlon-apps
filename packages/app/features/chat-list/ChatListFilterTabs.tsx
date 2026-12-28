import {
  CHAT_LIST_FILTER_LABELS,
  type ChatListFilter,
} from '../../hooks/chatListFilters';
import { Tabs } from '../../ui';

export function ChatListFilterTabs({
  activeFilter,
  onPressFilter,
  filters,
}: {
  activeFilter: ChatListFilter;
  onPressFilter: (filter: ChatListFilter) => void;
  /** The chips to offer, in order. */
  filters: ChatListFilter[];
}) {
  return (
    <Tabs aria-label="Chat filters">
      {filters.map((filter) => (
        <Tabs.Tab
          key={filter}
          name={filter}
          activeTab={activeFilter}
          onTabPress={onPressFilter}
        >
          <Tabs.Title cursor="pointer" active={activeFilter === filter}>
            {CHAT_LIST_FILTER_LABELS[filter]}
          </Tabs.Title>
        </Tabs.Tab>
      ))}
    </Tabs>
  );
}
