import { FlashList, FlashListRef, ListRenderItem } from '@shopify/flash-list';
import * as db from '@tloncorp/shared/db';
import { Pressable, Text } from '@tloncorp/ui';
import { isEqual } from 'lodash';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { View, getTokenValue } from 'tamagui';

import { SectionedChatData } from '../../hooks/useFilteredChats';
import { usePinnedChatOrdering } from '../../hooks/usePinnedChatOrdering';
import { useRenderCount } from '../../hooks/useRenderCount';
import { useTopLevelTabBarContentInset } from '../../navigation/useTopLevelTabBarContentInset';
import {
  ChatListItem,
  InteractableChatListItem,
  SectionListHeader,
  TextInput,
  useChatOptions,
} from '../../ui';
import {
  ChatListItemData,
  PINNED_SECTION_TITLE,
  buildChatListFlashListProps,
  getChatKey,
  getItemType,
  isSectionHeader,
  splitPinnedSection,
} from './ChatList.helpers';
import { SortablePinnedChats } from './SortablePinnedChats';

export type { ChatListItemData } from './ChatList.helpers';
export { getChatKey, getItemType, isSectionHeader } from './ChatList.helpers';

/** A search field above the list, scrolled out of sight until pulled down. */
export interface ChatListPullDownSearch {
  query: string;
  onQueryChange: (query: string) => void;
  onPressClear: () => void;
}

const SEARCH_ROW_HEIGHT = 52;

export const ChatList = React.memo(function ChatListComponent({
  data,
  allPinnedChats,
  onPressItem,
  onLoad,
  disableScrollAnchoring,
  scrollerTestID,
  scrollRef,
  search,
  emptyContent,
}: {
  data: SectionedChatData;
  // Full unfiltered pinned set (for filtered-tab full-order reconstruction). If
  // omitted, the visible pinned subset is used (correct for full-set views).
  allPinnedChats?: db.Chat[];
  onPressItem?: (chat: db.Chat) => void;
  onLoad?: () => void;
  disableScrollAnchoring?: boolean;
  scrollerTestID?: string;
  scrollRef?: React.RefObject<FlashListRef<ChatListItemData> | null>;
  search?: ChatListPullDownSearch;
  /** Shown in place of rows when there are none, as for a search that misses. */
  emptyContent?: React.ReactNode;
}) {
  const bottomContentInset = useTopLevelTabBarContentInset();
  // The pinned section renders as the FlashList ListHeaderComponent (sortable),
  // and only the non-pinned sections feed the virtualized list (TLON-5948 §5.5).
  const { pinned, rest } = useMemo(() => splitPinnedSection(data), [data]);

  // Sort mode is owned here so a single toggle in the pinned header serves every
  // surface (mobile, Home, Messages) with no per-call-site wiring.
  const [isSortMode, setIsSortMode] = useState(false);
  // Force-exit sort mode when the pinned section disappears (search, or the last
  // pin removed mid-sort).
  useEffect(() => {
    if (pinned.length === 0 && isSortMode) {
      setIsSortMode(false);
    }
  }, [pinned.length, isSortMode]);

  const { sortableItems, handleReorder } = usePinnedChatOrdering({
    allPinned: allPinnedChats ?? pinned,
    visiblePinned: pinned,
  });

  const flashListProps = useMemo(
    () => buildChatListFlashListProps({ data: rest, disableScrollAnchoring }),
    [rest, disableScrollAnchoring]
  );
  // A search that misses still has its section's header; count only chats,
  // so the empty content shows rather than a header over nothing.
  const showEmpty =
    !!emptyContent &&
    pinned.length === 0 &&
    !flashListProps.data.some((item) => !isSectionHeader(item));
  const listItems: ChatListItemData[] = showEmpty ? [] : flashListProps.data;

  const { open } = useChatOptions();
  const handleLongPress = useCallback(
    (item: db.Chat) => {
      if (!item.isPending) {
        open(item.id, item.type);
      }
    },
    [open]
  );

  // removed the use of useStyle here because it was causing FlashList to
  // peg the CPU and freeze the app on web
  // see: https://github.com/Shopify/flash-list/pull/852
  const contentPadding = getTokenValue('$l', 'size');
  const contentContainerStyle = {
    padding: contentPadding,
    paddingBottom: bottomContentInset,
  };
  // The list opens scrolled just past the search field, which a pull down
  // brings into view, as in the platform's own lists.
  const searchOffset = search ? contentPadding + SEARCH_ROW_HEIGHT : 0;
  const hasSearch = !!search;
  const handleLoad = useCallback(() => {
    // iOS starts there through `contentOffset`; Android ignores that prop.
    if (hasSearch && Platform.OS === 'android') {
      scrollRef?.current?.scrollToOffset({
        offset: searchOffset,
        animated: false,
      });
    }
    onLoad?.();
  }, [hasSearch, onLoad, scrollRef, searchOffset]);

  const listItemHoverStyle = useMemo(
    () => ({ backgroundColor: '$secondaryBackground' }),
    []
  );

  // A single interactive chat row, shared by the virtualized rest-list and the
  // non-sort-mode pinned block in the header.
  //
  // The testIDs below fall back with `||`, not `??`: a quick group is created
  // with an empty-string title (see `createDefaultGroup`), which `??` would
  // keep, collapsing the testID to `ChatListItem--unpinned` while the row still
  // renders as 'Untitled workspace'. Keep the group fallback in step with the
  // rendered title and with `GroupListItem`.
  const renderChat = useCallback(
    (item: db.Chat) => {
      if (item.type === 'channel' && !item.isPending) {
        return (
          <InteractableChatListItem
            model={item}
            onPress={onPressItem}
            onLongPress={handleLongPress}
            hoverStyle={listItemHoverStyle}
            testID={`ChatListItem-${item.channel.title || item.channel.id}-${item.pin ? 'pinned' : 'unpinned'}`}
          />
        );
      } else if (item.type === 'group' && !item.isPending) {
        return (
          <InteractableChatListItem
            model={item}
            onPress={onPressItem}
            onLongPress={handleLongPress}
            hoverStyle={listItemHoverStyle}
            testID={`ChatListItem-${item.group.title || 'Untitled workspace'}-${item.pin ? 'pinned' : 'unpinned'}`}
          />
        );
      } else {
        return (
          <ChatListItem
            model={item}
            onPress={onPressItem}
            onLongPress={handleLongPress}
            disableOptions={item.isPending}
            hoverStyle={listItemHoverStyle}
          />
        );
      }
    },
    [onPressItem, handleLongPress, listItemHoverStyle]
  );

  const renderItem: ListRenderItem<ChatListItemData> = useCallback(
    ({ item }) => {
      if (isSectionHeader(item)) {
        return (
          <SectionListHeader>
            <SectionListHeader.Text>{item.title}</SectionListHeader.Text>
          </SectionListHeader>
        );
      }
      return renderChat(item);
    },
    [renderChat]
  );

  // The pinned section header + rows, rendered above the virtualized list.
  const pinnedHeader = useMemo(() => {
    if (pinned.length === 0) {
      return null;
    }
    return (
      <>
        <SectionListHeader
          flexDirection="row"
          justifyContent="space-between"
          alignItems="center"
        >
          <SectionListHeader.Text>
            {PINNED_SECTION_TITLE}
          </SectionListHeader.Text>
          <Pressable
            onPress={() => setIsSortMode((v) => !v)}
            testID="PinnedSortToggle"
          >
            <Text size="$label/s" color="$positiveActionText">
              {isSortMode ? 'Done' : 'Sort'}
            </Text>
          </Pressable>
        </SectionListHeader>
        {isSortMode ? (
          <SortablePinnedChats
            items={sortableItems}
            onReorder={handleReorder}
          />
        ) : (
          pinned.map((chat) => (
            <React.Fragment key={getChatKey(chat)}>
              {renderChat(chat)}
            </React.Fragment>
          ))
        )}
      </>
    );
  }, [pinned, isSortMode, sortableItems, handleReorder, renderChat]);

  const query = search?.query;
  const onQueryChange = search?.onQueryChange;
  const onPressClear = search?.onPressClear;
  const listHeader = useMemo(() => {
    if (query === undefined || !onQueryChange || !onPressClear) {
      return pinnedHeader;
    }
    return (
      <>
        <View height={SEARCH_ROW_HEIGHT} justifyContent="flex-start">
          <TextInput
            icon="Search"
            placeholder="Search"
            value={query}
            onChangeText={onQueryChange}
            spellCheck={false}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            testID="ChatListSearchInput"
            rightControls={
              query !== '' ? (
                <TextInput.InnerButton label="Clear" onPress={onPressClear} />
              ) : undefined
            }
          />
        </View>
        {pinnedHeader}
      </>
    );
  }, [onPressClear, onQueryChange, pinnedHeader, query]);

  useRenderCount('ChatList');

  return (
    <FlashList
      ref={scrollRef}
      data={listItems}
      contentContainerStyle={contentContainerStyle}
      keyExtractor={getChatKey}
      renderItem={renderItem}
      getItemType={getItemType}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={emptyContent ? <>{emptyContent}</> : undefined}
      contentOffset={
        hasSearch && Platform.OS === 'ios'
          ? { x: 0, y: searchOffset }
          : undefined
      }
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={hasSearch ? 'on-drag' : undefined}
      onLoad={handleLoad}
      testID={scrollerTestID}
      maintainVisibleContentPosition={
        flashListProps.maintainVisibleContentPosition
      }
    />
  );
}, isEqual);
