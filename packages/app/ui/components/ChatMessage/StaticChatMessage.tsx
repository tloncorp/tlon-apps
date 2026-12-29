import { createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { convertContent } from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { Text } from '@tloncorp/ui';
import {
  ComponentProps,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
} from 'react';
import { Platform } from 'react-native';
import { View, XStack, YStack, isWeb } from 'tamagui';

import {
  CHAT_IMAGE_MAX_WINDOW_HEIGHT_FRACTION,
  CHAT_REF_LIKE_MAX_WIDTH,
} from '../../../constants';
import { getPostImageViewerId } from '../../../utils/mediaViewer';
import type { A2UIActionCompletion } from '../../contexts/componentsKits';
import AuthorRow from '../AuthorRow';
import { A2UIBlock } from '../PostContent/A2UIBlock';
import { DefaultRendererProps } from '../PostContent/BlockRenderer';
import { createContentRenderer } from '../PostContent/ContentRenderer';
import { hasRenderableA2UIStoryFallback } from '../PostContent/a2uiRenderability';
import {
  usePostContent,
  usePostLastEditContent,
} from '../PostContent/contentUtils';
import { SentTimeText } from '../SentTimeText';
import { ChatMessageDeliveryStatus } from './ChatMessageDeliveryStatus';
import { ChatMessageHighlight } from './ChatMessageHighlight';
import { ChatMessageReplySummary } from './ChatMessageReplySummary';
import { LongChatMessage, shouldPreviewMessage } from './LongChatMessage';
import { ReactionsDisplay } from './ReactionsDisplay';
import {
  selectA2UIPostContent,
  useA2UIPostContext,
  useMessageAgent,
} from './useA2UIPostContext';

const logger = createDevLogger('chatMessage', false);

type StaticChatMessageProps = {
  authorRowProps?: Partial<ComponentProps<typeof AuthorRow>>;
  a2uiActionCompletion?: A2UIActionCompletion;
  displayDebugMode?: boolean;
  hideProfilePreview?: boolean;
  hideSentAtTimestamp?: boolean;
  isHighlighted?: boolean;
  onLongPress?: (post: db.Post) => void;
  onPressDelete?: (post: db.Post) => void;
  onPressImage?: (post: db.Post, imageUri?: string) => void;
  onPressReplies?: (post: db.Post) => void;
  onPressRetry?: (post: db.Post) => Promise<void>;
  post: db.Post;
  searchQuery?: string;
  setViewReactionsPost?: (post: db.Post) => void;
  showAuthor?: boolean;
  showReplies?: boolean;
  feedbackRow?: (opts: { inline: boolean }) => ReactNode;
};

/**
 * Renders a chat message with minimal interactivity (no pressable, no overflow
 * menu). For a fully interactive chat message view, see
 * [`ChatMessage`](packages/app/ui/components/ChatMessage/ChatMessage.tsx).
 */
export function StaticChatMessage(props: StaticChatMessageProps) {
  const { post } = props;
  const postContent = usePostContent(post);
  // Even a plain message carries client metadata in its blob. Only mount
  // action observers for interactive blocks, including browser session links.
  if (
    post.editStatus === 'failed' ||
    postContent.some(
      (block) =>
        block.type === 'a2ui' ||
        block.type === 'browser-card' ||
        block.type === 'link'
    )
  ) {
    return <InteractiveChatMessage message={props} postContent={postContent} />;
  }
  return (
    <ChatMessageLayout {...props} contentProps={{ content: postContent }} />
  );
}

// A hosted workspace can reveal its bot from the roster even when the
// conversation only contains plain text. Persist it once for the list.
export function RememberGroupAgent({ channel }: { channel: db.Channel }) {
  const {
    resolvedPostGroupId,
    currentUserHostsPostGroup,
    structuralAgent,
    groupAgents,
  } = useMessageAgent({ channelId: channel.id, groupId: channel.groupId });
  useEffect(() => {
    if (
      !resolvedPostGroupId ||
      !currentUserHostsPostGroup ||
      !structuralAgent ||
      groupAgents[resolvedPostGroupId] === structuralAgent
    ) {
      return;
    }
    void store
      .rememberGroupAgent(resolvedPostGroupId, structuralAgent)
      .catch((error) => {
        logger.trackError('Failed to remember workspace agent', { error });
      });
  }, [
    currentUserHostsPostGroup,
    groupAgents,
    resolvedPostGroupId,
    structuralAgent,
  ]);
  return null;
}

function InteractiveChatMessage({
  message,
  postContent,
}: {
  message: StaticChatMessageProps;
  postContent: ReturnType<typeof usePostContent>;
}) {
  const { post, a2uiActionCompletion } = message;
  const {
    allowBrowserHandoff,
    canUseHostedBotControls,
    canRenderA2UI,
    hasRenderableA2UIContent,
    contentContext: a2uiContentContext,
  } = useA2UIPostContext({ post, postContent, a2uiActionCompletion });
  const lastEditPostContent = usePostLastEditContent(post);
  const blobContent = useMemo(
    () => convertContent(undefined, post.blob ?? undefined),
    [post.blob]
  );
  const hasBrowserCard = postContent.some(
    (block) => block.type === 'browser-card'
  );
  const hasRenderableStoryFallback = useMemo(
    () => hasRenderableA2UIStoryFallback(postContent, canUseHostedBotControls),
    [canUseHostedBotControls, postContent]
  );
  const content = useMemo(
    () =>
      selectA2UIPostContent(postContent, {
        blobContent,
        hasBrowserCard,
        canRenderA2UI,
        hasRenderableA2UIContent,
        hasRenderableStoryFallback,
      }),
    [
      blobContent,
      canRenderA2UI,
      hasRenderableStoryFallback,
      hasRenderableA2UIContent,
      hasBrowserCard,
      postContent,
    ]
  );
  const lastEditContent = useMemo(
    () =>
      selectA2UIPostContent(lastEditPostContent, {
        blobContent,
        hasBrowserCard,
        canRenderA2UI,
        hasRenderableA2UIContent,
        hasRenderableStoryFallback,
      }),
    [
      blobContent,
      canRenderA2UI,
      hasRenderableStoryFallback,
      hasRenderableA2UIContent,
      hasBrowserCard,
      lastEditPostContent,
    ]
  );
  const contentIsOnlyA2UI =
    content.length > 0 && content.every((block) => block.type === 'a2ui');

  return (
    <ChatMessageLayout
      {...message}
      contentProps={{
        content: post.editStatus === 'failed' ? lastEditContent : content,
        paddingBottom: contentIsOnlyA2UI ? '$l' : undefined,
        canUseBrowserCards: allowBrowserHandoff,
        browserCardBot: allowBrowserHandoff ? post.authorId : undefined,
        ...a2uiContentContext,
      }}
    />
  );
}

function ChatMessageLayout({
  displayDebugMode = false,
  hideProfilePreview,
  hideSentAtTimestamp,
  isHighlighted,
  onLongPress,
  onPressImage,
  onPressReplies,
  onPressRetry,
  post,
  searchQuery,
  setViewReactionsPost,
  showAuthor,
  showReplies,
  feedbackRow,
  contentProps,
}: StaticChatMessageProps & {
  contentProps: ComponentProps<typeof ChatContentRenderer>;
}) {
  const isNotice = post.type === 'notice';
  const Body =
    Platform.OS === 'android' &&
    !isNotice &&
    shouldPreviewMessage(
      contentProps.content,
      post.editStatus === 'failed' ? post.lastEditContent : post.content
    )
      ? PreviewChatContent
      : ChatContentRenderer;
  if (isNotice) {
    showAuthor = false;
  }

  const deliveryFailed =
    post.deliveryStatus === 'failed' ||
    post.editStatus === 'failed' ||
    post.deleteStatus === 'failed';

  const handleRepliesPressed = useCallback(() => {
    onPressReplies?.(post);
  }, [onPressReplies, post]);

  const handleLongPress = useCallback(() => {
    onLongPress?.(post);
  }, [post, onLongPress]);

  const handleImagePressed = useCallback(
    (uri: string) => {
      onPressImage?.(post, uri);
    },
    [onPressImage, post]
  );

  const handleRetryPressed = useCallback(async () => {
    try {
      await onPressRetry?.(post);
    } catch (e) {
      console.error('Failed to retry post', e);
    }
  }, [onPressRetry, post]);

  const shouldRenderReplies =
    showReplies && post.replyCount && post.replyTime && post.replyContactIds;

  const shouldRenderReplySummary =
    shouldRenderReplies || (!showAuthor && post.isEdited);
  const hasReactions = Boolean(post.reactions && post.reactions.length > 0);
  const hasLowerAuxiliaryRow = Boolean(
    shouldRenderReplySummary || deliveryFailed
  );

  // On web the feedback controls share a row with reactions or the reply
  // summary when one exists, right-aligned in the remaining space.
  const inlineFeedbackRow = feedbackRow ? (
    <XStack flex={1} justifyContent="flex-end" paddingRight="$l">
      {feedbackRow({ inline: true })}
    </XStack>
  ) : null;

  return (
    <YStack key={post.id}>
      {isHighlighted && <ChatMessageHighlight active={isHighlighted} />}
      {showAuthor ? (
        <AuthorRow
          padding="$l"
          paddingBottom="$2xs"
          author={post.author}
          authorId={post.authorId}
          sent={post.sentAt ?? 0}
          type={post.type}
          isBot={post.isBot ?? undefined}
          disabled={hideProfilePreview}
          editStatus={post.editStatus}
          deleteStatus={post.deleteStatus}
          showEditedIndicator={!!post.isEdited}
        />
      ) : null}

      {!hideSentAtTimestamp && !showAuthor && (
        <SentTimeText
          sentAt={post.sentAt}
          color="$tertiaryText"
          position="absolute"
          top={12}
          left={5}
        />
      )}

      {post.deliveryStatus ? (
        <View
          pointerEvents="none"
          position="absolute"
          right={12}
          top={8}
          zIndex={199}
        >
          <ChatMessageDeliveryStatus status={post.deliveryStatus} />
        </View>
      ) : null}

      <View paddingLeft={!isNotice ? '$4xl' : undefined}>
        {displayDebugMode ? (
          <Text color="$green" size="$body" padding="$xl">
            {JSON.stringify(
              {
                seq: post.sequenceNum,
                id: post.id,
                sentAt: post.sentAt,
                channelId: post.channelId,
                authorId: post.authorId,
                deliveryStatus: post.deliveryStatus,
                blob: post.blob,
              },
              null,
              2
            )}
          </Text>
        ) : (
          <Body
            {...contentProps}
            isNotice={isNotice}
            onPressImage={handleImagePressed}
            getImageViewerId={(src) => getPostImageViewerId(post.id, src)}
            onLongPress={handleLongPress}
            searchQuery={searchQuery}
          />
        )}
        {isWeb && !hasReactions && !hasLowerAuxiliaryRow && feedbackRow && (
          <View marginBottom="$xs">{feedbackRow({ inline: false })}</View>
        )}
      </View>

      {hasReactions && (
        <XStack alignItems="center" paddingBottom="$l" paddingLeft="$4xl">
          <ReactionsDisplay
            post={post}
            onViewPostReactions={setViewReactionsPost}
          />
          {isWeb && !hasLowerAuxiliaryRow && inlineFeedbackRow}
        </XStack>
      )}

      {hasLowerAuxiliaryRow ? (
        <XStack alignItems="center" paddingLeft="$4xl" paddingBottom="$l">
          <ChatMessageReplySummary
            post={post}
            onPress={shouldRenderReplies ? handleRepliesPressed : undefined}
            showEditedIndicator={!showAuthor && !!post.isEdited}
            deliveryFailed={deliveryFailed}
            onPressRetry={handleRetryPressed}
          />
          {isWeb && inlineFeedbackRow}
        </XStack>
      ) : null}

      {!isWeb && feedbackRow && (
        <View paddingLeft={!isNotice ? '$4xl' : undefined}>
          {feedbackRow({ inline: false })}
        </View>
      )}
    </YStack>
  );
}

const WebChatImageRenderer: DefaultRendererProps['image'] = {
  alignItems: 'flex-start',
  imageProps: {
    maxWidth: 600,
    maxHeight: 400,
  },
};

// Native cannot reuse the fixed pixel caps above, which assume a column narrower
// than the ones it renders at. Bound the height against the window instead and
// let the image fit itself to whatever column it lands in.
const NativeChatImageRenderer: DefaultRendererProps['image'] = {
  maxWindowHeightFraction: CHAT_IMAGE_MAX_WINDOW_HEIGHT_FRACTION,
};

const WebChatVideoRenderer: DefaultRendererProps['video'] = {
  alignItems: 'flex-start',
  maxWidth: 600,
  maxHeight: 400,
};

const chatRendererOptions = {
  renderBrowserSessionCards: true,
  blockRenderers: {
    a2ui: A2UIBlock,
  },
  blockSettings: {
    blockWrapper: {
      paddingLeft: 0,
    },
    a2ui: {
      wrapperProps: {
        paddingBottom: 0,
      },
    },
    reference: {
      contentSize: '$l',
      maxWidth: CHAT_REF_LIKE_MAX_WIDTH,
    },
    image: isWeb ? WebChatImageRenderer : NativeChatImageRenderer,
    video: isWeb ? WebChatVideoRenderer : undefined,
    link: {
      renderDescription: true,
      maxWidth: CHAT_REF_LIKE_MAX_WIDTH,
      imageProps: {
        aspectRatio: 2,
      },
    },
    code: {
      maxWidth: CHAT_REF_LIKE_MAX_WIDTH,
    },
    file: {
      maxWidth: CHAT_REF_LIKE_MAX_WIDTH,
    },
    voicememo: {
      maxWidth: CHAT_REF_LIKE_MAX_WIDTH,
    },
  },
} satisfies Parameters<typeof createContentRenderer>[0];

const ChatContentRenderer = createContentRenderer(chatRendererOptions);

// Expanding a code-heavy message should not create a Text node per token.
const ExpandedChatContentRenderer = createContentRenderer({
  ...chatRendererOptions,
  blockSettings: {
    ...chatRendererOptions.blockSettings,
    code: { ...chatRendererOptions.blockSettings.code, highlight: false },
  },
});

function PreviewChatContent(props: ComponentProps<typeof ChatContentRenderer>) {
  return (
    <LongChatMessage content={props.content}>
      <ExpandedChatContentRenderer {...props} />
    </LongChatMessage>
  );
}
