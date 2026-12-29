import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { BlockData, InlineData, prependInline } from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { Icon } from '@tloncorp/ui';
import { Text } from '@tloncorp/ui';
import { useMemo } from 'react';
import { ScrollView, YStack, styled } from 'tamagui';

import { ChannelProvider } from '../../contexts/channel';
import { useContactName } from '../ContactNameV2';
import { ContentReferenceLoader, PostReference } from '../ContentReference';
import { GalleryPost } from '../GalleryPost';
import { createContentRenderer } from '../PostContent';
import { usePostContent } from '../PostContent/contentUtils';

type ActivitySourceContentProps = {
  summary: logic.SourceActivityEvents;
  unreadCount?: number;
  pressHandler?: () => void;
};

export function ActivitySourceContent({
  summary,
  unreadCount,
  pressHandler,
}: ActivitySourceContentProps) {
  const { data: liveChannel } = store.useChannel({
    id: summary.newest.channel
      ? undefined
      : (summary.newest.channelId ?? undefined),
  });

  if (summary.newest.type === 'contact') {
    return (
      <ContactUpdateContentRenderer
        summary={summary}
        pressHandler={pressHandler}
      />
    );
  }

  const channel = summary.newest.channel ?? liveChannel;
  // Activity can hydrate before its channel relations immediately after a
  // logout/login database reset. Channel-aware content (notably group
  // mentions) must wait rather than rendering beneath a null provider.
  if (!channel) {
    return null;
  }

  const isReply = !!summary.newest.parentId;
  const isChatPost = channel.type !== 'gallery' && channel.type !== 'notebook';
  const hydratedSummary = summary.newest.channel
    ? summary
    : {
        ...summary,
        newest: {
          ...summary.newest,
          channel,
        },
      };

  return (
    <ChannelProvider value={{ channel }}>
      {isReply || isChatPost ? (
        <ChatContentRenderer
          summary={hydratedSummary}
          pressHandler={pressHandler}
          unreadCount={unreadCount}
        />
      ) : (
        <NotebookOrGalleryContentRenderer
          summary={hydratedSummary}
          pressHandler={pressHandler}
        />
      )}
    </ChannelProvider>
  );
}

function ContactUpdateContentRenderer({ summary }: ActivitySourceContentProps) {
  const newest = summary.newest;
  if (newest.contactUpdateType === 'status') {
    return (
      <Text size="$label/m" color="$primaryText" marginVertical="$m">
        {newest.contactUpdateValue}
      </Text>
    );
  }

  if (newest.contactUpdateType === 'pinnedGroups') {
    const groups =
      (newest.contactUpdateGroups
        ?.map((ug) => ug.group)
        .filter((g) => g) as db.Group[]) ?? [];

    if (!groups.length) {
      return null;
    }

    return (
      <YStack marginVertical="$m" gap="$m">
        {groups.map((group) => (
          <ContentReferenceLoader
            key={group.id}
            reference={{
              type: 'reference',
              referenceType: 'group',
              groupId: group.id,
            }}
          />
        ))}
      </YStack>
    );
  }

  return null;
}

function ChatContentRenderer({
  summary,
  unreadCount,
}: ActivitySourceContentProps) {
  const post = useMemo(() => getPost(summary.newest), [summary.newest]);
  const postAuthorName = useContactName(post.authorId);
  const content = usePostContent(post);
  // We want to display the author name inline if possible, so we inject it into
  // the content.
  const enrichedContent: BlockData[] = useMemo(() => {
    const authorNameInline: InlineData = {
      type: 'text',
      text: postAuthorName + ': ',
    };
    return prependInline(content, authorNameInline);
  }, [content, postAuthorName]);
  return (
    <>
      <ActivityContentRenderer
        content={enrichedContent}
        groupId={summary.newest.groupId}
        gap="$l"
      />
      {(unreadCount ?? 0) > 1 ? (
        <Text size="$label/m" color="$tertiaryText" trimmed={false}>
          +{(unreadCount ?? 0) - 1} more
        </Text>
      ) : null}
    </>
  );
}

function NotebookOrGalleryContentRenderer({
  summary,
  pressHandler,
}: ActivitySourceContentProps) {
  const posts = useUniqueSummaryPosts(summary);
  return (
    <ActivityPostStrip
      posts={posts}
      isNote={summary.newest.channel?.type === 'notebook'}
      onPress={pressHandler}
    />
  );
}

/** Gallery or notebook posts side by side, scrolling when they don't fit. */
export function ActivityPostStrip({
  posts,
  isNote,
  onPress,
}: {
  posts: db.Post[];
  isNote: boolean;
  onPress?: () => void;
}) {
  return (
    <ScrollView
      marginVertical="$m"
      horizontal
      contentContainerStyle={{ gap: '$m', height: 128 }}
      alwaysBounceHorizontal={false}
      showsHorizontalScrollIndicator={false}
    >
      {posts.map((post) =>
        isNote ? (
          <PostReference
            key={post.id}
            channelId={post.channelId}
            post={post}
            contentSize="$s"
            aspectRatio={1.5}
            onPress={onPress}
          />
        ) : (
          <GalleryPost
            key={post.id}
            post={post}
            onPress={onPress}
            width={128}
            showAuthor={false}
          />
        )
      )}
    </ScrollView>
  );
}

function useUniqueSummaryPosts(summary: logic.SourceActivityEvents) {
  return useMemo(() => {
    const seen = new Set();
    return summary.all?.flatMap((event) => {
      // reacts carry an emoji/custom-react value in `content`, not a story, so
      // assemblePostFromActivityEvent would choke; they're not source posts.
      if (event.type === 'react') {
        return [];
      }
      if (event.postId && !seen.has(event.postId)) {
        seen.add(event.postId);
        return [getPost(event)];
      }
      return [];
    });
  }, [summary.all]);
}

const ActivityContentRenderer = createContentRenderer({
  blockSettings: {
    blockWrapper: {
      padding: 0,
    },
    lineText: {
      size: '$label/m',
      trimmed: false,
    },
    image: {
      flex: 1,
      alignSelf: 'flex-start',
      marginVertical: '$xs',
      borderRadius: '$xs',
      imageProps: {
        width: '$4xl',
        height: '$4xl',
        aspectRatio: 'unset',
      },
    },
    bigEmoji: {
      marginVertical: '$s',
    },
  },
  blockRenderers: {
    reference: () => {
      return <PlaceholderIcon type="ArrowRef" />;
    },
    code: () => {
      return <PlaceholderIcon type="CodeBlock" />;
    },
    video: () => {
      return <PlaceholderIcon type="Play" />;
    },
  },
});

const PlaceholderIcon = styled(Icon, {
  backgroundColor: '$secondaryBackground',
  borderRadius: '$xs',
  customSize: [24, 12],
  marginVertical: '$xs',
});

function getPost(event: db.ActivityEvent): db.Post {
  let post: db.Post;
  if (event.post) {
    post = event.post;
  } else {
    // %activity gives us partials so...square peg, round hole
    post = db.assemblePostFromActivityEvent(event);
  }

  return post;
}
