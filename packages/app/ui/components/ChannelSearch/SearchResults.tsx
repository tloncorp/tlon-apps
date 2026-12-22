import * as db from '@tloncorp/shared/db';
import { useCallback, useMemo } from 'react';
import React from 'react';
import { FlatList, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SizableText, View, XStack, YStack } from 'tamagui';

import { ChatMessage } from '../ChatMessage';
import { SearchStatus } from './SearchStatus';
import { SearchState } from './types';

function SearchResultComponent({
  onPress,
  post,
  searchQuery,
}: {
  onPress: () => void;
  post: db.Post;
  searchQuery: string;
}) {
  return (
    <View marginBottom="$m">
      <ChatMessage
        post={post}
        showAuthor
        hideProfilePreview
        onPress={onPress}
        searchQuery={searchQuery}
      />
    </View>
  );
}
const SearchResult = React.memo(SearchResultComponent);

export function SearchResults({
  posts,
  navigateToPost,
  search,
}: {
  posts: db.Post[];
  navigateToPost: (post: db.Post) => void;
  search: SearchState;
}) {
  const insets = useSafeAreaInsets();

  const onEndReached = useCallback(() => {
    if (!search.loading && search.hasMore) {
      search.loadMore();
    }
  }, [search]);

  const isInitial = search.query === '';

  const renderItem = useCallback(
    ({ item: post }: { item: db.Post }) => (
      <SearchResult
        onPress={() => {
          Keyboard.dismiss();
          navigateToPost(post);
        }}
        post={post}
        searchQuery={search.query}
      />
    ),
    [navigateToPost, search.query]
  );

  const ListFooterComponent = useMemo(() => {
    return (
      <View marginBottom={insets.bottom}>
        <SearchStatus search={search} />
      </View>
    );
  }, [search, insets.bottom]);

  return (
    <YStack
      marginHorizontal="$m"
      marginTop="$true"
      flex={1}
      onTouchStart={posts.length ? undefined : Keyboard.dismiss}
    >
      {isInitial && (
        <View flex={1} justifyContent="center" alignItems="center">
          <SizableText color="$secondaryText">
            Enter a search term to get started
          </SizableText>
        </View>
      )}

      {!isInitial && (
        <>
          {posts.length === 0 && (
            <YStack alignItems="center" marginTop="$3xl">
              {search.searchComplete && (
                <SizableText color="$secondaryText">
                  No results found
                </SizableText>
              )}
              <SearchStatus search={search} color="$tertiaryText" />
            </YStack>
          )}

          {posts.length > 0 && (
            <>
              <XStack
                onTouchStart={Keyboard.dismiss}
                justifyContent="space-between"
                marginBottom="$xl"
              >
                <SizableText
                  flexShrink={1}
                  numberOfLines={1}
                  size="$s"
                  color="$secondaryText"
                >
                  Results for &quot;
                  <SizableText size="$s" fontWeight="$xl" color="$primaryText">
                    {search.query}
                  </SizableText>
                  &quot;
                </SizableText>
                <SizableText size="$s" color="$secondaryText">
                  Sorted by:{' '}
                  <SizableText size="$s" fontWeight="$xl" color="$primaryText">
                    most recent
                  </SizableText>
                </SizableText>
              </XStack>

              <FlatList
                automaticallyAdjustKeyboardInsets
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                data={posts}
                onEndReached={onEndReached}
                onEndReachedThreshold={0.3}
                initialNumToRender={15}
                windowSize={20}
                maxToRenderPerBatch={20}
                renderItem={renderItem}
                ListFooterComponent={ListFooterComponent}
              />
            </>
          )}
        </>
      )}
    </YStack>
  );
}
