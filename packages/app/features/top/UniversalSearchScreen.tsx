import {
  StackActions,
  useIsFocused,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import {
  AnalyticsEvent,
  trackEvent,
  useMutableCallback,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import {
  type Directory,
  type SearchFilters,
  type SearchKind,
  type SearchResult,
  searchTerms,
  useCurrentChats,
  useNotesNotebookStream,
  useUniversalSearch,
} from '@tloncorp/shared/store';
import { Text } from '@tloncorp/ui';
import { isEqual } from 'lodash';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  type FlatListProps,
  type GestureResponderEvent,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useTheme, XStack, YStack } from 'tamagui';

import { canOpenHomeMatch } from '../../hooks/chatListFilters';
import { useChatSearch } from '../../hooks/useChatSearch';
import type { RootStackParamList } from '../../navigation/types';
import {
  screenNameFromChannelId,
  useOpenUniversalSearch,
  useRootNavigation,
  useUsesRootStack,
} from '../../navigation/utils';
import {
  ListItem,
  Pressable,
  ScreenHeader,
  TextInput,
  useCurrentUserId,
} from '../../ui';
import { HighlightedText } from '../../ui/components/PostContent/InlineRenderer';
import { useCalm } from '../../ui/contexts/appDataContext';
import { getGroupTitle, useChatTitle } from '../../ui/utils/channelUtils';

const categories: Record<SearchKind, string> = {
  all: 'All',
  messages: 'Messages',
  files: 'Files',
  notes: 'Notes',
  dms: 'DMs',
};
const periods = [
  ['Any time', 0],
  ['24 hours', 1],
  ['7 days', 7],
  ['30 days', 30],
  ['1 year', 365],
] as const;

function Chip({
  label,
  selected = false,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} role="button" aria-pressed={selected}>
      <XStack
        paddingVertical="$m"
        paddingHorizontal="$l"
        borderRadius="$xl"
        borderWidth={1}
        borderColor={selected ? '$primaryText' : '$border'}
        backgroundColor={selected ? '$primaryText' : '$background'}
      >
        <Text
          size="$label/m"
          color={selected ? '$background' : '$secondaryText'}
          numberOfLines={1}
        >
          {label}
        </Text>
      </XStack>
    </Pressable>
  );
}

export function UniversalSearchTabs({
  groupId,
  kind,
  onSelect,
  onWiden,
}: {
  groupId?: string;
  kind: SearchKind;
  onSelect: (kind: SearchKind) => void;
  onWiden?: (groupId?: string) => void;
}) {
  const tabs = onWiden
    ? [
        {
          label: groupId ? 'This channel' : 'This chat',
          selected: true,
          onPress: () => onSelect(kind),
        },
        ...(groupId
          ? [
              {
                label: 'This workspace',
                selected: false,
                onPress: () => onWiden(groupId),
              },
            ]
          : []),
        {
          label: 'Search everywhere',
          selected: false,
          onPress: () => onWiden(),
        },
      ]
    : (Object.keys(categories) as SearchKind[])
        .filter((k) => !groupId || k !== 'dms')
        .map((k) => ({
          label: categories[k],
          selected: kind === k,
          onPress: () => onSelect(k),
        }));
  return (
    <XStack>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
      >
        <XStack
          gap="$xl"
          role="tablist"
          aria-label={onWiden ? 'Search scope' : 'Search filters'}
        >
          {tabs.map(({ label, selected, onPress }) => (
            <Pressable
              key={label}
              role="tab"
              aria-selected={selected}
              onPress={onPress}
            >
              <YStack
                paddingVertical="$m"
                borderBottomWidth={2}
                borderColor={selected ? '$primaryText' : '$background'}
              >
                <Text
                  size="$label/l"
                  color={selected ? '$primaryText' : '$secondaryText'}
                >
                  {label}
                </Text>
              </YStack>
            </Pressable>
          ))}
        </XStack>
      </ScrollView>
    </XStack>
  );
}

function Match({ text, input }: { text: string; input: string }) {
  const { query, words } = searchTerms(input);
  // Keep a complete phrase or display name together when it occurs verbatim.
  const terms = words.length > 1 ? [query, ...words] : words;
  const lower = text.toLowerCase();
  const spans = [];
  let start = 0;
  while (start < text.length) {
    const matches = terms
      .map((word) => ({ index: lower.indexOf(word, start), word }))
      .filter((m) => m.index >= 0)
      .sort((a, b) => a.index - b.index || b.word.length - a.word.length);
    if (!matches.length) break;
    const { index, word } = matches[0];
    spans.push(
      text.slice(start, index),
      <HighlightedText key={index} color="$primaryText" fontWeight="600">
        {text.slice(index, index + word.length)}
      </HighlightedText>
    );
    start = index + word.length;
  }
  return (
    <>
      {spans}
      {text.slice(start)}
    </>
  );
}

// iOS can draw an incoming row at the list origin for a frame. Keep
// existing results above it. Extend only the backdrop by one point to
// cover fractional seams without changing the list's measured row height.
const SearchCell: NonNullable<
  FlatListProps<SearchResult>['CellRendererComponent']
> = ({ index, style, children, onLayout, onFocusCapture }) => {
  const theme = useTheme();
  return (
    <View
      onLayout={onLayout}
      onFocusCapture={onFocusCapture}
      style={[style, { zIndex: -index }]}
    >
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { bottom: -1, backgroundColor: theme.background.val },
        ]}
      />
      {children}
    </View>
  );
};

// Native builds can flatten the trimmed prop into a style and still apply
// Text's negative margins. Keep every line box clear of the next highlight.
const resultTextStyle = { marginTop: 0, marginBottom: 0 };

export const UniversalSearchRow = memo(function UniversalSearchRow({
  hit,
  location = hit.location,
  input,
  onOpen,
}: {
  hit: SearchResult;
  location?: string;
  input: string;
  onOpen: (hit: SearchResult) => void;
}) {
  const label =
    hit.kind === 'message'
      ? hit.parentId
        ? 'Reply'
        : 'Message'
      : hit.kind === 'note'
        ? 'Note'
        : hit.kind === 'folder'
          ? 'Folder'
          : 'File';
  return (
    <Pressable
      testID="universalSearchResult"
      onPress={() => onOpen(hit)}
      role="button"
    >
      <YStack
        borderBottomWidth={1}
        borderColor="$border"
        paddingVertical="$l"
        gap="$xs"
      >
        <XStack gap="$m" alignItems="center">
          <Text
            flex={1}
            minWidth={0}
            numberOfLines={1}
            size="$label/m"
            style={resultTextStyle}
            color="$secondaryText"
          >
            {[location, label].join(' · ')}
          </Text>
          <Text
            size="$label/m"
            style={resultTextStyle}
            flexShrink={0}
            numberOfLines={1}
            color="$secondaryText"
          >
            {hit.time ? new Date(hit.time).toLocaleDateString() : ''}
          </Text>
        </XStack>
        {hit.title || (hit.author && hit.author !== location) ? (
          <Text
            size="$label/l"
            style={resultTextStyle}
            fontWeight="600"
            numberOfLines={2}
          >
            <Match text={hit.title || hit.author} input={input} />
          </Text>
        ) : null}
        {hit.snippet ? (
          <Text size="$body" style={resultTextStyle} numberOfLines={3}>
            <Match text={hit.snippet} input={input} />
          </Text>
        ) : undefined}
        {hit.title && hit.author ? (
          <Text
            size="$label/m"
            style={resultTextStyle}
            color="$secondaryText"
            numberOfLines={1}
          >
            {hit.author}
          </Text>
        ) : null}
      </YStack>
    </Pressable>
  );
}, isEqual);

function SearchNotebook({ flag }: { flag: string }) {
  useNotesNotebookStream(flag, true);
  return null;
}

// Only watch notebooks with a result on screen. Track visible positions,
// since changing the query can replace a row without moving the viewport.
function useVisibleNotebooks(results: SearchResult[], focused: boolean) {
  const [indices, setIndices] = useState<number[]>([]);
  const onViewableItemsChanged = useCallback<
    NonNullable<FlatListProps<SearchResult>['onViewableItemsChanged']>
  >(({ viewableItems }) => {
    const next = viewableItems.flatMap(({ index, item }) =>
      item.kind === 'note' && index != null ? [index] : []
    );
    setIndices((old) => (isEqual(old, next) ? old : next));
  }, []);
  const flags = new Set<string>();
  if (focused) {
    for (const index of indices) {
      const hit = results[index];
      if (hit?.kind === 'note') flags.add(hit.channelId.slice('notes/'.length));
    }
  }
  return { flags, onViewableItemsChanged };
}

function useSearchDestinations(
  input: string,
  filters: SearchFilters,
  rooms: Directory['rooms'],
  directoryReady: boolean,
  pickingScope: boolean
) {
  // Keep Home's quick navigation in unfiltered Everywhere results. Use
  // current readable rooms and names only, never a last-message preview.
  const quickQuery =
    !filters.groupId &&
    !filters.channelId &&
    filters.kind === 'all' &&
    !filters.from.trim() &&
    !filters.since &&
    !input.trim().startsWith('"')
      ? input.trim()
      : '';
  const { data: chats } = useCurrentChats({
    enabled:
      !!quickQuery || (!!filters.groupId && !filters.channelId) || pickingScope,
  });
  const { disableNicknames } = useCalm();
  const allChats = useMemo(
    () => (chats ? [...chats.pinned, ...chats.unpinned] : []),
    [chats]
  );
  // An unnamed workspace uses its members' names, just as it does on Home.
  // The search directory decides which workspaces may appear in the picker.
  const groups = useMemo(() => {
    const titles = new Map<string, string>();
    for (const room of rooms) {
      if (room.groupId)
        titles.set(room.groupId, room.groupTitle || 'Workspace');
    }
    for (const chat of allChats) {
      if (chat.type === 'group' && !chat.isPending && titles.has(chat.id)) {
        titles.set(chat.id, getGroupTitle(chat.group, disableNicknames));
      }
    }
    return titles;
  }, [allChats, disableNicknames, rooms]);
  const destinations = useMemo(() => {
    if (!directoryReady) return [];
    const readable = new Set(rooms.map((room) => room.id));
    return allChats.filter((chat) => canOpenHomeMatch(chat, groups, readable));
  }, [allChats, directoryReady, groups, rooms]);
  const { results: quickMatches } = useChatSearch({
    chats: destinations,
    searchQuery: quickQuery,
    disableNicknames,
    debounceMs: 0,
  });
  return { groups, quickMatches };
}

export function UniversalSearchQuickMatches({
  chats,
  onOpen,
}: {
  chats: db.Chat[];
  onOpen: (chat: db.Chat) => void;
}) {
  const [limit, setLimit] = useState(2);
  const more = limit < chats.length;
  return (
    <YStack borderBottomWidth={1} borderColor="$border" paddingBottom="$s">
      {chats.slice(0, limit).map((chat) => (
        <QuickMatch key={chat.type + chat.id} chat={chat} onOpen={onOpen} />
      ))}
      {chats.length > 2 && (
        <Pressable role="button" onPress={() => setLimit(more ? limit + 8 : 2)}>
          <Text
            paddingVertical="$m"
            size="$label/m"
            color="$positiveActionText"
          >
            {more ? 'Show more matches' : 'Show fewer'}
          </Text>
        </Pressable>
      )}
    </YStack>
  );
}

function QuickMatch({
  chat,
  onOpen,
}: {
  chat: db.Chat;
  onOpen: (chat: db.Chat) => void;
}) {
  const group = chat.type === 'group' ? chat.group : undefined;
  const channel = chat.type === 'channel' ? chat.channel : undefined;
  const title = useChatTitle(channel, group);
  return (
    <Pressable
      role="button"
      testID="universalSearchQuickMatch"
      onPress={() => onOpen(chat)}
    >
      <XStack gap="$m" alignItems="center" minHeight={44} paddingVertical="$s">
        {group && <ListItem.GroupIcon model={group} size="$2xl" />}
        {channel && <ListItem.ChannelIcon model={channel} size="$2xl" />}
        <Text size="$label/l" flex={1} minWidth={0} numberOfLines={1}>
          {title}
        </Text>
        <Text size="$label/s" color="$secondaryText">
          {group ? 'Workspace' : channel?.type === 'chat' ? 'Channel' : 'DM'}
        </Text>
      </XStack>
    </Pressable>
  );
}

export function UniversalSearchScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'UniversalSearch'>>();
  return (
    <UniversalSearchView
      key={JSON.stringify(route.params)}
      params={route.params}
    />
  );
}

export function UniversalSearchView({
  params,
  conversation,
}: {
  params: RootStackParamList['UniversalSearch'];
  conversation?: { title: string; kind: 'messages' | 'dms' };
}) {
  const { navigation, navigateToGroup, navigateToChannel } =
    useRootNavigation();
  const openSearch = useOpenUniversalSearch();
  const { disableNicknames } = useCalm();
  const focused = useIsFocused();
  const mobile = useUsesRootStack();
  const user = useCurrentUserId();
  const [input, setInput] = useState(params?.initialQuery ?? '');
  const [filters, setFilters] = useState<SearchFilters>({
    kind: conversation?.kind ?? 'all',
    from: params?.continuation?.from ?? '',
    since: params?.continuation?.since ?? 0,
    groupId: params?.groupId,
    channelId: params?.channelId,
  });
  const [panel, setPanel] = useState<'scope' | 'from' | 'date' | null>(null);
  const [days, setDays] = useState(params?.continuation?.days ?? 0);
  const {
    results,
    rooms,
    directoryReady,
    more,
    loadMore,
    fillFirstPage,
    loading,
    partial,
    limited,
    error,
    retry,
  } = useUniversalSearch(user, input, filters, {
    // Widening the search leaves this screen mounted behind the next one.
    enabled: focused,
    prefetchChannel: Platform.OS === 'android',
    disableNicknames,
  });
  // Android won't start a native scroll when the first page fits. Take
  // the responder from the pressed row on a vertical drag, so releasing
  // the finger can't open a message while we're filling the page.
  const touchY = useRef(0);
  const isDrag = (event: GestureResponderEvent) =>
    Math.abs(event.nativeEvent.pageY - touchY.current) > 10;
  const dragHandlers =
    Platform.OS === 'android'
      ? {
          onTouchStart: (event: GestureResponderEvent) => {
            touchY.current = event.nativeEvent.pageY;
          },
          onMoveShouldSetResponderCapture: isDrag,
          onResponderGrant: (event: GestureResponderEvent) => {
            if (isDrag(event)) {
              Keyboard.dismiss();
              fillFirstPage();
            }
          },
        }
      : undefined;
  const {
    value: history,
    setValue: saveHistory,
    resetValue: clearHistory,
  } = db.recentSearches.useStorageItem();
  const recent = !conversation && history.user === user ? history.queries : [];
  const { flags, onViewableItemsChanged } = useVisibleNotebooks(
    results,
    focused
  );
  const selected = rooms.find((room) => room.id === filters.channelId);
  const { groups, quickMatches } = useSearchDestinations(
    input,
    filters,
    rooms,
    directoryReady,
    panel === 'scope'
  );
  // Only a picker selection can fall back to its workspace. A search
  // opened from a conversation must never widen when access changes.
  if (!conversation && filters.channelId && directoryReady && !selected) {
    setFilters({ ...filters, channelId: undefined });
  }
  const scope =
    selected?.title ||
    selected?.id ||
    (filters.groupId
      ? groups.get(filters.groupId) || 'Workspace'
      : 'Everywhere');
  const opened = conversation
    ? AnalyticsEvent.ChannelSearchOpened
    : AnalyticsEvent.GlobalSearchOpened;
  useEffect(() => {
    trackEvent(opened);
  }, [opened]);
  const changeScope = (groupId?: string, channelId?: string) => {
    setFilters({ ...filters, groupId, channelId, kind: 'all' });
    setPanel(null);
  };
  const widen = (groupId?: string) =>
    openSearch({
      groupId,
      initialQuery: input.trim(),
      // The desktop drawer keeps Find mounted. Repeating the same search
      // must replace any edits made since the last handoff.
      continuation: {
        from: filters.from,
        since: filters.since,
        days,
        openedAt: Date.now(),
      },
    });
  const remember = () => {
    const query = input.trim();
    if (!conversation && query)
      void saveHistory({
        user,
        queries: [query, ...recent.filter((q) => q !== query)].slice(0, 8),
      });
  };
  const openQuickMatch = useMutableCallback((chat: db.Chat) => {
    Keyboard.dismiss();
    remember();
    trackEvent(AnalyticsEvent.GlobalSearchResultSelected, {
      type: chat.type === 'group' ? 'group' : chat.channel.type,
    });
    if (chat.type === 'group') navigateToGroup(chat.id);
    else navigateToChannel(chat.channel);
  });
  const open = useMutableCallback((hit: SearchResult) => {
    Keyboard.dismiss();
    remember();
    if (conversation && hit.kind === 'message') {
      trackEvent(AnalyticsEvent.ChannelSearchResultSelected, {
        type: hit.parentId ? 'reply' : 'post',
      });
    } else {
      trackEvent(AnalyticsEvent.GlobalSearchResultSelected, { type: hit.kind });
    }
    const base = { channelId: hit.channelId, groupId: hit.groupId };
    if (hit.kind === 'file')
      navigation.dispatch(
        StackActions.push('BucketFile', { ...base, entryId: hit.id })
      );
    else if (hit.kind === 'folder')
      navigation.dispatch(
        StackActions.push('BucketFolder', { ...base, folderId: hit.id })
      );
    else if (hit.kind === 'note')
      navigation.dispatch(
        StackActions.push('NotesDetail', { ...base, noteId: hit.id })
      );
    else if (hit.kind === 'message') {
      if (hit.parentId)
        navigation.dispatch(
          StackActions.push('Post', {
            ...base,
            postId: hit.parentId,
            authorId: hit.parentAuthor || hit.authorId || '',
            selectedPostId: hit.id,
          })
        );
      else
        navigation.dispatch(
          StackActions.push(
            mobile ? screenNameFromChannelId(hit.channelId) : 'ChannelRoot',
            { ...base, selectedPostId: hit.id }
          )
        );
    }
  });
  const back = () =>
    navigation.canGoBack()
      ? navigation.goBack()
      : navigation.navigate('Home', { screen: 'ChatList' });
  const conversationTitle = conversation && `Search ${conversation.title}`;
  return (
    <YStack flex={1} backgroundColor="$background">
      {[...flags].map((flag) => (
        <SearchNotebook key={flag} flag={flag} />
      ))}
      <ScreenHeader
        title={conversationTitle ?? 'Search'}
        backAction={back}
        borderBottom
        useHorizontalTitleLayout={!mobile}
      />
      <YStack
        width="100%"
        flex={1}
        maxWidth={800}
        alignSelf="center"
        paddingHorizontal="$l"
        paddingTop="$l"
        gap="$m"
      >
        <TextInput
          testID="universalSearchInput"
          icon="Search"
          maxLength={200}
          placeholder={
            conversationTitle ??
            (filters.groupId || filters.channelId || filters.kind !== 'all'
              ? 'Messages, files and notes'
              : 'Search everywhere')
          }
          value={input}
          onChangeText={setInput}
          autoFocus
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          returnKeyType="search"
          onSubmitEditing={remember}
          rightControls={
            input ? (
              <TextInput.InnerButton
                label="Clear"
                onPress={() => setInput('')}
              />
            ) : undefined
          }
        />
        <XStack>
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
          >
            <XStack gap="$s">
              {!conversation && (
                <Chip
                  label={scope + ' ▾'}
                  selected={!!filters.groupId || !!filters.channelId}
                  onPress={() => setPanel(panel === 'scope' ? null : 'scope')}
                />
              )}
              <Chip
                label={(filters.from || 'From') + ' ▾'}
                selected={!!filters.from}
                onPress={() => setPanel(panel === 'from' ? null : 'from')}
              />
              <Chip
                label={
                  (days ? periods.find((p) => p[1] === days)?.[0] : 'Date') +
                  ' ▾'
                }
                selected={!!days}
                onPress={() => setPanel(panel === 'date' ? null : 'date')}
              />
            </XStack>
          </ScrollView>
        </XStack>
        {panel === 'from' ? (
          <TextInput
            autoFocus
            placeholder="Name or ship"
            value={filters.from}
            autoCapitalize="none"
            onChangeText={(from) => setFilters({ ...filters, from })}
            onSubmitEditing={() => setPanel(null)}
            rightControls={
              <TextInput.InnerButton
                label="Clear"
                onPress={() => setFilters({ ...filters, from: '' })}
              />
            }
          />
        ) : null}
        {panel === 'date' ? (
          <XStack flexWrap="wrap" gap="$s">
            {periods.map(([label, n]) => (
              <Chip
                key={label}
                label={label}
                selected={n === days}
                onPress={() => {
                  setDays(n);
                  setFilters({
                    ...filters,
                    since: n ? Date.now() - n * 86400000 : 0,
                  });
                  setPanel(null);
                }}
              />
            ))}
          </XStack>
        ) : null}
        {panel === 'scope' ? (
          <ScrollView
            accessibilityLabel="Search locations"
            style={{ maxHeight: 215 }}
            keyboardShouldPersistTaps="handled"
          >
            <YStack gap="$s">
              <Chip label="Everywhere" onPress={() => changeScope()} />
              {[...groups].map(([id, title]) => (
                <YStack key={id} gap="$s">
                  <Chip
                    label={title}
                    selected={filters.groupId === id && !filters.channelId}
                    onPress={() => changeScope(id)}
                  />
                  {filters.groupId === id ? (
                    <XStack gap="$s" paddingLeft="$l" flexWrap="wrap">
                      {rooms
                        .filter((room) => room.groupId === id)
                        .map((room) => (
                          <Chip
                            key={room.id}
                            label={room.title || room.id}
                            selected={room.id === filters.channelId}
                            onPress={() => changeScope(id, room.id)}
                          />
                        ))}
                    </XStack>
                  ) : null}
                </YStack>
              ))}
            </YStack>
          </ScrollView>
        ) : null}
        <UniversalSearchTabs
          groupId={filters.groupId}
          kind={filters.kind}
          onSelect={(kind) => {
            setFilters({ ...filters, kind });
            setPanel(null);
          }}
          onWiden={conversation ? widen : undefined}
        />
        {!input.trim() ? (
          <YStack gap="$l">
            <Text color="$secondaryText" size="$label/m">
              Use quotes to find an exact phrase.
            </Text>
            {recent.length ? (
              <XStack justifyContent="space-between">
                <Text size="$label/m">Recent searches</Text>
                <Pressable onPress={() => void clearHistory()}>
                  <Text size="$label/m" color="$positiveActionText">
                    Clear
                  </Text>
                </Pressable>
              </XStack>
            ) : null}
            {recent.map((q) => (
              <Pressable key={q} onPress={() => setInput(q)}>
                <Text numberOfLines={1}>{q}</Text>
              </Pressable>
            ))}
          </YStack>
        ) : (
          <>
            {error ? (
              <Pressable onPress={retry}>
                <Text size="$label/m" color="$positiveActionText">
                  Some results are unavailable. Retry
                </Text>
              </Pressable>
            ) : partial || limited ? (
              <Text size="$label/s" color="$secondaryText">
                {partial
                  ? 'Indexing older messages…'
                  : 'Searching content saved on this device.'}
              </Text>
            ) : undefined}
            <FlatList
              data={results}
              onViewableItemsChanged={onViewableItemsChanged}
              initialNumToRender={5}
              maxToRenderPerBatch={5}
              {...dragHandlers}
              onScrollBeginDrag={fillFirstPage}
              CellRendererComponent={
                Platform.OS === 'ios' ? SearchCell : undefined
              }
              ListFooterComponentStyle={
                Platform.OS === 'ios' ? { zIndex: -results.length } : undefined
              }
              keyExtractor={(hit) => hit.key}
              ListHeaderComponent={
                quickMatches.length ? (
                  <UniversalSearchQuickMatches
                    key={input}
                    chats={quickMatches}
                    onOpen={openQuickMatch}
                  />
                ) : undefined
              }
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              renderItem={({ item }) => (
                <UniversalSearchRow
                  hit={item}
                  location={
                    conversation?.kind === 'dms'
                      ? conversation.title
                      : undefined
                  }
                  input={input}
                  onOpen={open}
                />
              )}
              ListEmptyComponent={
                !quickMatches.length && !loading && !error && !partial ? (
                  // FlatList injects a style array. View flattens it on web
                  // before it reaches the DOM.
                  <View>
                    <Text
                      paddingVertical="$l"
                      color="$secondaryText"
                      size="$label/m"
                    >
                      {more
                        ? 'No matches on this page.'
                        : limited
                          ? 'No saved matches.'
                          : 'No matches. Try another search or change the filters.'}
                    </Text>
                  </View>
                ) : undefined
              }
              ListFooterComponent={
                <YStack
                  paddingVertical="$l"
                  alignItems="center"
                  overflow="hidden"
                >
                  {loading || more ? (
                    <Pressable disabled={loading} onPress={loadMore}>
                      <Text
                        color={
                          loading ? '$secondaryText' : '$positiveActionText'
                        }
                      >
                        {loading ? 'Searching…' : 'Load more'}
                      </Text>
                    </Pressable>
                  ) : null}
                </YStack>
              }
            />
          </>
        )}
      </YStack>
    </YStack>
  );
}
