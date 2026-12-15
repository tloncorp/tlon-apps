import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  AnalyticsEvent,
  trackEvent,
  useChannel,
  useChannelSearch,
  useGroup,
} from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import { useCallback, useEffect, useState } from 'react';

import { useProjectMainChat } from '../../hooks/useProjectWorkspace';
import type { RootStackParamList } from '../../navigation/types';
import {
  screenNameFromChannelId,
  useOpenUniversalSearch,
  useRootNavigation,
  useUsesRootStack,
} from '../../navigation/utils';
import {
  Pressable,
  TlonText,
  ChannelProvider,
  ScreenHeader,
  SearchBar,
  SearchResults,
  View,
  XStack,
  YStack,
  useChannelTitle,
  useContacts,
  useGroupTitle,
  useIsWindowNarrow,
} from '../../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'ChannelSearch'>;

export default function ChannelSearchScreen(props: Props) {
  const contacts = useContacts();
  const channelId = props.route.params.channelId;
  const groupId = props.route.params.groupId;
  const channelQuery = useChannel({
    id: channelId,
  });
  const groupQuery = useGroup({
    id: groupId,
  });
  const isSingleChannelGroup = groupQuery.data?.channels.length === 1;
  // A workspace's main chat goes by the workspace's name, as in its header.
  const isProjectMainChat =
    useProjectMainChat(groupQuery.data)?.id === channelId;
  const groupTitle = useGroupTitle(groupQuery.data);
  const channelTitle = useChannelTitle(channelQuery.data ?? null);
  const title =
    isSingleChannelGroup || isProjectMainChat ? groupTitle : channelTitle;

  const openSearch = useOpenUniversalSearch();
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState(false);
  const commitQuery = useCallback((text: string) => {
    setQuery(text);
    setPending(false);
  }, []);
  const handleTyping = useCallback(
    (text: string) => {
      // Hide stale rows immediately, without rendering the full screen for
      // every character of a fresh search.
      setPending(query !== '' && text.trim() !== query);
    },
    [query]
  );
  const {
    posts,
    loading,
    errored,
    hasMore,
    loadMore,
    searchedThroughDate,
    parentAuthorIds,
  } = useChannelSearch(channelId, query, contacts);

  useEffect(() => {
    trackEvent(AnalyticsEvent.ChannelSearchOpened);
  }, [channelId]);

  const usesRootStack = useUsesRootStack();
  const { resetToChannel } = useRootNavigation();
  const navigateToPost = useCallback(
    (post: db.Post) => {
      trackEvent(AnalyticsEvent.ChannelSearchResultSelected, {
        type: post.parentId ? 'reply' : 'post',
      });
      if (post.parentId) {
        props.navigation.push('Post', {
          postId: post.parentId,
          channelId: post.channelId,
          authorId: parentAuthorIds[post.parentId] ?? post.authorId,
          selectedPostId: post.id,
        });
      } else if (!usesRootStack) {
        // On wide web the channel is a drawer route, outside this stack.
        resetToChannel(post.channelId, { selectedPostId: post.id, groupId });
      } else {
        const screen = screenNameFromChannelId(post.channelId);
        const params = { channelId: post.channelId, selectedPostId: post.id };
        if (screen === 'Channel') {
          props.navigation.push(screen, { ...params, groupId });
        } else if (screen === 'DM') {
          props.navigation.push('DM', params);
        } else {
          props.navigation.push('GroupDM', params);
        }
      }
    },
    [props.navigation, groupId, parentAuthorIds, usesRootStack, resetToChannel]
  );

  const isWindowNarrow = useIsWindowNarrow();

  return (
    <YStack flex={1} backgroundColor="$background">
      <ScreenHeader
        title={`Search ${title ?? ''}`}
        useHorizontalTitleLayout={!isWindowNarrow}
        backAction={props.navigation.goBack}
        borderBottom
      />
      <View paddingTop="$2xl" flex={1}>
        <XStack marginHorizontal="$m">
          <SearchBar
            onChangeQuery={commitQuery}
            onChangeValue={handleTyping}
            placeholder={`Search ${title ?? ''}`}
            inputProps={{
              autoFocus: true,
              autoCapitalize: 'none',
              spellCheck: false,
              autoComplete: 'off',
            }}
            onPressCancel={() => props.navigation.pop()}
          />
        </XStack>

        <XStack gap="$l" padding="$m">
          {groupId ? (
            <Pressable
              onPress={() => openSearch({ initialQuery: query, groupId })}
            >
              <TlonText.Text size="$label/m" color="$positiveActionText">
                This workspace
              </TlonText.Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => openSearch({ initialQuery: query })}>
            <TlonText.Text size="$label/m" color="$positiveActionText">
              Search everywhere
            </TlonText.Text>
          </Pressable>
        </XStack>
        {channelQuery.data != null && (
          <ChannelProvider value={{ channel: channelQuery.data }}>
            <SearchResults
              posts={pending ? [] : posts}
              navigateToPost={navigateToPost}
              search={{
                query,
                loading: pending || loading,
                errored: !pending && errored,
                hasMore,
                loadMore,
                searchComplete: !pending && !loading && !hasMore && !errored,
                numResults: pending ? 0 : posts.length,
                searchedThroughDate: pending ? null : searchedThroughDate,
              }}
            />
          </ChannelProvider>
        )}
      </View>
    </YStack>
  );
}
