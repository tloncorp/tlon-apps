import {
  StackActions,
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
  type SearchFilters,
  type SearchKind,
  type SearchResult,
  searchTerms,
  useUniversalSearch,
} from '@tloncorp/shared/store';
import { Text } from '@tloncorp/ui';
import { isEqual } from 'lodash';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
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

import type { RootStackParamList } from '../../navigation/types';
import {
  screenNameFromChannelId,
  useNavigation,
  useUsesRootStack,
} from '../../navigation/utils';
import { Pressable, ScreenHeader, TextInput, useCurrentUserId } from '../../ui';
import { HighlightedText } from '../../ui/components/PostContent/InlineRenderer';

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
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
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
  input,
  onOpen,
}: {
  hit: SearchResult;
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
      accessibilityRole="button"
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
            {[hit.location, label].join(' · ')}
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
        {hit.title || (hit.author && hit.author !== hit.location) ? (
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

export function UniversalSearchScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'UniversalSearch'>>();
  return (
    <UniversalSearchView
      key={JSON.stringify(route.params)}
      params={route.params}
    />
  );
}

function UniversalSearchView({
  params,
}: {
  params: RootStackParamList['UniversalSearch'];
}) {
  const navigation = useNavigation();
  const mobile = useUsesRootStack();
  const user = useCurrentUserId();
  const [input, setInput] = useState(params?.initialQuery ?? '');
  const [filters, setFilters] = useState<SearchFilters>({
    kind: 'all',
    from: '',
    since: 0,
    groupId: params?.groupId,
    channelId: params?.channelId,
  });
  const [panel, setPanel] = useState<'scope' | 'from' | 'date' | null>(null);
  const [days, setDays] = useState(0);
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
    prefetchChannel: Platform.OS === 'android',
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
  const recent = history.user === user ? history.queries : [];
  const groups = useMemo(
    () =>
      new Map(
        rooms.flatMap((room) =>
          room.groupId
            ? [[room.groupId, room.groupTitle || room.groupId] as const]
            : []
        )
      ),
    [rooms]
  );
  const selected = rooms.find((room) => room.id === filters.channelId);
  // A deleted or unreadable channel leaves the picker. Drop its filter
  // too, but never infer lost access from a pending or failed read.
  if (filters.channelId && directoryReady && !selected) {
    setFilters({ ...filters, channelId: undefined });
  }
  const scope =
    selected?.title ||
    selected?.id ||
    (filters.groupId
      ? groups.get(filters.groupId) || 'Workspace'
      : 'Everywhere');
  useEffect(() => {
    trackEvent(AnalyticsEvent.GlobalSearchOpened);
  }, []);
  const changeScope = (groupId?: string, channelId?: string) => {
    setFilters({ ...filters, groupId, channelId, kind: 'all' });
    setPanel(null);
  };
  const remember = () => {
    const query = input.trim();
    if (query)
      void saveHistory({
        user,
        queries: [query, ...recent.filter((q) => q !== query)].slice(0, 8),
      });
  };
  const open = useMutableCallback((hit: SearchResult) => {
    Keyboard.dismiss();
    remember();
    trackEvent(AnalyticsEvent.GlobalSearchResultSelected, { type: hit.kind });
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
  const showDm = !filters.groupId;
  return (
    <YStack flex={1} backgroundColor="$background">
      <ScreenHeader
        title="Search"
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
          placeholder="Messages, files and notes"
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
              <Chip
                label={scope + ' ▾'}
                selected={!!filters.groupId || !!filters.channelId}
                onPress={() => setPanel(panel === 'scope' ? null : 'scope')}
              />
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
        <XStack>
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
          >
            <XStack gap="$xl">
              {(Object.keys(categories) as SearchKind[])
                .filter((k) => showDm || k !== 'dms')
                .map((k) => (
                  <Pressable
                    key={k}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: filters.kind === k }}
                    onPress={() => {
                      setFilters({ ...filters, kind: k });
                      setPanel(null);
                    }}
                  >
                    <YStack
                      paddingVertical="$m"
                      borderBottomWidth={2}
                      borderColor={
                        filters.kind === k ? '$primaryText' : '$background'
                      }
                    >
                      <Text
                        size="$label/l"
                        color={
                          filters.kind === k ? '$primaryText' : '$secondaryText'
                        }
                      >
                        {categories[k]}
                      </Text>
                    </YStack>
                  </Pressable>
                ))}
            </XStack>
          </ScrollView>
        </XStack>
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
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              renderItem={({ item }) => (
                <UniversalSearchRow hit={item} input={input} onOpen={open} />
              )}
              ListEmptyComponent={
                !loading && !error && !partial ? (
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
