import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  AnalyticsEvent,
  configurationFromChannel,
  trackEvent,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useCallback, useEffect } from 'react';
import { isWeb } from 'tamagui';

import { useChannelNavigation } from '../../hooks/useChannelNavigation';
import { useChatSettingsNavigation } from '../../hooks/useChatSettingsNavigation';
import { useGroupActions } from '../../hooks/useGroupActions';
import type { RootStackParamList } from '../../navigation/types';
import { useNavigation, useRootNavigation } from '../../navigation/utils';
import {
  AttachmentProvider,
  ChatOptionsProvider,
  PostScreenView,
  ScreenHeader,
  hasGroupChannelAccess,
  useCurrentUserId,
} from '../../ui';
import { ReadOnlyNotice } from '../../ui/components/Channel/ReadOnlyNotice';

type Props = NativeStackScreenProps<RootStackParamList, 'Post'>;

export default function PostScreen(props: Props) {
  const { postId, channelId, authorId, selectedPostId } = props.route.params;
  const chatOptionsNavProps = useChatSettingsNavigation();
  const canUpload = store.useCanUpload();
  const { data: cachedPost, isLoading } = store.usePostWithThreadUnreads({
    id: postId,
  });
  // Search links can omit the channel. A channel-specific link must never
  // open a different conversation that happens to have the same post ID.
  const post =
    !channelId || cachedPost?.channelId === channelId ? cachedPost : null;

  useEffect(() => {
    // if we don't already have the post in the DB, make sure we sync it
    if (!post && !isLoading) {
      store
        .syncThreadPosts({
          postId,
          authorId,
          channelId,
          trigger: 'missing_parent',
        })
        .catch(() => {
          // The fetch records its outcome even when the parent never reaches the DB.
        });
    }
  }, [post, isLoading, postId, authorId, channelId]);

  return (
    <ChatOptionsProvider
      initialChat={{ type: 'channel', id: post?.channelId ?? channelId }}
      {...chatOptionsNavProps}
    >
      <AttachmentProvider
        key={postId}
        canUpload={canUpload}
        uploadAsset={store.uploadAsset}
      >
        {post && (
          <PostScreenContent
            post={post}
            channelId={post.channelId}
            authorId={authorId}
            selectedPostId={selectedPostId}
          />
        )}
      </AttachmentProvider>
    </ChatOptionsProvider>
  );
}

function PostScreenContent({
  post,
  channelId,
  selectedPostId,
}: {
  post: db.Post;
  authorId: string;
  channelId: string;
  selectedPostId?: string | null;
}) {
  const postId = post.id;
  const navigation = useNavigation();
  const {
    group,
    groupIsLoading,
    channel,
    negotiationStatus,
    editingPost,
    setEditingPost,
  } = store.useChannelContext({
    channelId: channelId,
    draftKey: store.draftKeyFor.thread({
      parentPostId: postId,
    }),
  });

  const {
    navigateToImage,
    navigateToContextLensRuns,
    navigateToContextLensRun,
  } = useChannelNavigation({
    channelId: channelId,
  });

  const currentUserId = useCurrentUserId();
  const channelType = channel?.type;
  const { data: showDeleteMarkers = false } = store.useShowDeleteMarkers();
  const shouldHideDeletedPost = Boolean(
    post.isDeleted &&
    channel &&
    configurationFromChannel(channel).includeDeletedPosts &&
    !showDeleteMarkers
  );

  useEffect(() => {
    if (!channelType) return;
    trackEvent(AnalyticsEvent.PostOpened, { type: channelType });
  }, [channelType, postId]);

  useEffect(() => {
    if (shouldHideDeletedPost) {
      navigation.goBack();
    }
  }, [navigation, shouldHideDeletedPost]);

  const handleDeletePost = useCallback(
    async (post: db.Post) => {
      if (!channel) {
        throw new Error('Tried to delete message before channel loaded');
      }
      await store.deleteFailedPost({
        post,
      });
    },
    [channel]
  );

  const handleRetrySend = useCallback(
    async (post: db.Post) => {
      if (!channel) {
        throw new Error('Tried to retry send before channel loaded');
      }
      await store.retrySendPost({
        isWeb,
        channel,
        post,
      });
    },
    [channel]
  );

  const handleGoToUserProfile = useCallback(
    (userId: string) => {
      navigation.navigate('UserProfile', { userId });
    },
    [navigation]
  );

  const { performGroupAction } = useGroupActions();

  const handleGoToDm = useCallback(
    async (participants: string[]) => {
      const dmChannel = await store.upsertDmChannel({
        participants,
      });
      navigation.navigate('DM', { channelId: dmChannel.id });
    },
    [navigation]
  );

  const { navigateBackFromPost } = useRootNavigation();
  const handleGoBack = useCallback(() => {
    if (!channel) {
      navigation.goBack();
      return;
    }
    // This allows us to navigate to the channel and highlight the message in the scroller
    // OR navigate back to Activity if we came from there
    navigateBackFromPost(channel!, postId);
  }, [channel, postId, navigation, navigateBackFromPost]);

  if (channel?.groupId && !hasGroupChannelAccess(group, channel)) {
    return (
      <>
        <ScreenHeader
          title="Thread"
          backAction={navigation.goBack}
          borderBottom
        />
        {!groupIsLoading && (
          <ReadOnlyNotice type={group ? 'no-longer-read' : 'group-deleted'} />
        )}
      </>
    );
  }

  return currentUserId && channel && post && !shouldHideDeletedPost ? (
    <PostScreenView
      handleGoToUserProfile={handleGoToUserProfile}
      parentPost={post}
      channel={channel}
      goBack={handleGoBack}
      group={group}
      handleGoToImage={navigateToImage}
      onPressDelete={handleDeletePost}
      onPressRetry={handleRetrySend}
      onGroupAction={performGroupAction}
      goToDm={handleGoToDm}
      goToContextLensRuns={navigateToContextLensRuns}
      goToContextLensRun={navigateToContextLensRun}
      negotiationMatch={negotiationStatus.matchedOrPending}
      selectedPostId={selectedPostId}
      // NB: If we're showing posts in a carousel, all carousel items share the
      // same editingPost.
      editingPost={editingPost}
      setEditingPost={setEditingPost}
    />
  ) : null;
}
