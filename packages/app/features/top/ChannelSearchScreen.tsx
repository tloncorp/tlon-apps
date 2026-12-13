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
import { useRootNavigation } from '../../navigation/utils';
import {
  ChannelProvider,
  ScreenHeader,
  SearchBar,
  SearchResults,
  View,
  XStack,
  YStack,
  useChannelTitle,
  useGroupTitle,
  useIsWindowNarrow,
} from '../../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'ChannelSearch'>;

export default function ChannelSearchScreen(props: Props) {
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

  const [query, setQuery] = useState('');
  const {
    posts,
    loading,
    errored,
    hasMore,
    loadMore,
    searchedThroughDate,
    parentAuthorIds,
  } = useChannelSearch(channelId, query);

  useEffect(() => {
    trackEvent(AnalyticsEvent.ChannelSearchOpened);
  }, [channelId]);

  const { resetToChannel } = useRootNavigation();
  const navigateToPost = useCallback(
    (post: db.Post) => {
      trackEvent(AnalyticsEvent.ChannelSearchResultSelected, {
        type: post.parentId ? 'reply' : 'post',
      });
      if (post.parentId) {
        props.navigation.replace('Post', {
          postId: post.parentId,
          channelId: post.channelId,
          authorId: parentAuthorIds[post.parentId] ?? post.authorId,
          selectedPostId: post.id,
        });
      } else {
        resetToChannel(post.channelId, {
          selectedPostId: post.id,
          groupId,
        });
      }
    },
    [props.navigation, resetToChannel, groupId, parentAuthorIds]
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
            onChangeQuery={setQuery}
            placeholder={`Search ${title ?? ''}`}
            inputProps={{ autoFocus: true }}
            onPressCancel={() => props.navigation.pop()}
          />
        </XStack>

        {channelQuery.data != null && (
          <ChannelProvider value={{ channel: channelQuery.data }}>
            <SearchResults
              posts={posts ?? []}
              navigateToPost={navigateToPost}
              search={{
                query,
                loading,
                errored,
                hasMore,
                loadMore,
                searchComplete: !loading && !hasMore && !errored,
                numResults: posts?.length ?? 0,
                searchedThroughDate,
              }}
            />
          </ChannelProvider>
        )}
      </View>
    </YStack>
  );
}
