import * as db from '@tloncorp/shared/db';
import { resolveThreadUnread } from '@tloncorp/shared/logic';
import { Icon, Pressable, Text } from '@tloncorp/ui';
import { formatDistanceToNow } from 'date-fns';
import React, { useMemo } from 'react';
import { ColorTokens, View, XStack, styled } from 'tamagui';

import { useThreadUnreads } from '../../contexts/threadUnreads';
import { ContactAvatar } from '../Avatar';
import { UnreadDot } from '../UnreadDot';

export const ChatMessageReplySummary = React.memo(
  function ChatMessageReplySummary({
    post,
    onPress,
    textColor,
    showTime = true,
    showEditedIndicator = false,
    deliveryFailed = false,
    onPressRetry,
  }: {
    post: db.Post;
    onPress?: () => void;
    textColor?: ColorTokens;
    showTime?: boolean;
    showEditedIndicator?: boolean;
    deliveryFailed?: boolean;
    onPressRetry?: () => void;
    // Since this component is used in places other than a chat log, we need to
    // be able to toggle the Chat message padding on and off
  }) {
    const { replyCount, replyTime, replyContactIds } = post;
    const threadUnreads = useThreadUnreads();
    const threadUnread = resolveThreadUnread(threadUnreads, post);
    const hasUnreads = !!threadUnread?.count;
    const isNotify = threadUnread?.notify ?? false;
    const time = useMemo(() => {
      return replyTime ? formatDistanceToNow(replyTime) : '';
    }, [replyTime]);

    const hasReplies = !!(replyCount && replyContactIds && replyTime);

    if (!hasReplies && !showEditedIndicator && !deliveryFailed) {
      return null;
    }

    const content = (
      <XStack gap="$m" alignItems="center">
        {hasReplies && <AvatarPreviewStack contactIds={replyContactIds} />}
        {hasReplies && (
          <Text
            size="$label/m"
            color={
              textColor ??
              (hasUnreads
                ? isNotify
                  ? '$positiveActionText'
                  : '$tertiaryText'
                : '$primaryText')
            }
          >
            {replyCount} {replyCount > 1 ? 'replies' : 'reply'}
          </Text>
        )}
        {hasReplies && (
          <ThreadUnreadDot
            unreadCount={threadUnread?.count ?? 0}
            isNotify={isNotify}
          />
        )}
        {hasReplies && showTime && <ReplyTimeText>{time} ago</ReplyTimeText>}
        {showEditedIndicator && (
          <Text size="$label/m" paddingTop={1} color="$tertiaryText">
            Edited
          </Text>
        )}
      </XStack>
    );

    const summary =
      onPress && hasReplies ? (
        <Pressable onPress={onPress}>{content}</Pressable>
      ) : (
        content
      );

    if (!deliveryFailed) return summary;

    // Keep retry independent of the button that opens the thread.
    return (
      <XStack gap="$m" alignItems="center" flexWrap="wrap">
        <Pressable
          accessibilityLabel="Retry sending message"
          onPress={(event) => {
            event.stopPropagation();
            onPressRetry?.();
          }}
        >
          <XStack gap="$xs" alignItems="center">
            <Icon type="Redo" size="$s" color="$negativeActionText" />
            <Text size="$label/m" color="$negativeActionText">
              Send failed. Retry
            </Text>
          </XStack>
        </Pressable>
        {(hasReplies || showEditedIndicator) && summary}
      </XStack>
    );
  }
);

const AvatarPreviewFrame = styled(View, {
  marginRight: '$-m',
  marginLeft: -2,
  marginTop: -2,
  marginBottom: -2,
  borderColor: '$background',
  borderWidth: 2,
  borderRadius: '$2xs',
  variants: {
    isLast: {
      true: {
        marginRight: 0,
      },
    },
  },
});

function AvatarPreviewStack({ contactIds }: { contactIds: string[] }) {
  return (
    <XStack alignItems="center">
      {contactIds?.map((c, i) => (
        <AvatarPreviewFrame key={c} isLast={i === contactIds.length - 1}>
          <ContactAvatar contactId={c} size="$xl" />
        </AvatarPreviewFrame>
      ))}
    </XStack>
  );
}

const ReplyTimeText = styled(Text, {
  size: '$label/m',
  color: '$tertiaryText',
  paddingTop: 1,
});

function ThreadUnreadDot({
  unreadCount,
  isNotify,
}: {
  unreadCount: number;
  isNotify: boolean;
}) {
  if (unreadCount) {
    return (
      <UnreadDot
        testID="ThreadUnreadDot"
        color={isNotify ? 'primary' : 'neutral'}
      />
    );
  }

  return null;
}
