import * as api from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { Icon, Pressable, useToast } from '@tloncorp/ui';
import { useRef, useState } from 'react';
import { Platform } from 'react-native';
import { XStack } from 'tamagui';

import { useTelemetry } from '../../../hooks/useTelemetry';
import { ContextLensButton } from '../Channel/ContextLens/ContextLensButton';
import { triggerHaptic } from '../../utils';
import { BotFeedbackSheet } from './BotFeedbackSheet';

/**
 * A rating of the user's own bot's reply: the saved vote, changing it, and
 * the sheet that asks for details after a vote.
 */
export function useBotFeedback(post: db.Post, currentUserId: string) {
  const canRate = api.isBotUserIdForUser(post.authorId, currentUserId);
  const telemetry = useTelemetry();
  const messageId = store.getBotReplyMessageId(post);
  const { data: feedback } = store.useBotReplyFeedback(messageId);
  const [sheetRating, setSheetRating] =
    useState<api.BotReplyFeedbackRating>('up');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [ratingFailed, setRatingFailed] = useState(false);
  const changingRef = useRef(false);
  const showToast = useToast();

  const saveRating = async (rating: api.BotReplyFeedbackRating | null) => {
    if (changingRef.current) return;
    changingRef.current = true;
    setChanging(true);
    setRatingFailed(false);
    if (rating) {
      setSheetRating(rating);
      setSheetOpen(true);
    }
    try {
      await store.changeBotReplyFeedback({
        post,
        action: rating ? 'set' : 'clear',
        rating: rating ?? undefined,
        captureMandatoryEvent: telemetry.captureMandatoryEvent,
      });
    } catch (error) {
      if (rating) {
        // Keep the attempted choice and comment together for an explicit retry.
        setRatingFailed(true);
      } else {
        showToast({
          message: 'Could not remove your rating. Please try again.',
        });
      }
      console.error('Failed to save bot reply feedback', error);
    } finally {
      changingRef.current = false;
      setChanging(false);
    }
  };

  const handleRating = async (rating: api.BotReplyFeedbackRating) => {
    triggerHaptic('baseButtonClick');
    await saveRating(feedback?.rating === rating ? null : rating);
  };

  const handleDetails = async (categories: string[], details: string) => {
    await store.submitBotReplyFeedbackDetails({
      post,
      rating: sheetRating,
      categories,
      details,
      currentUserId,
      captureMandatoryEvent: telemetry.captureMandatoryEvent,
    });
  };

  return {
    // Rating feedback only applies to the user's Tlon-hosted bot; other owned
    // bots mount this row solely for the Context Lens action.
    canRate,
    rating: feedback?.rating ?? null,
    changing,
    handleRating,
    sheet: {
      open: sheetOpen,
      rating: sheetRating,
      onOpenChange: setSheetOpen,
      changingRating: changing,
      ratingFailed,
      onRatingChange: saveRating,
      onSubmit: handleDetails,
    },
  };
}

export function BotFeedbackRow({
  post,
  currentUserId,
  onPressBotRun,
  visible = true,
}: {
  post: db.Post;
  currentUserId: string;
  onPressBotRun?: (post: db.Post) => void;
  visible?: boolean;
}) {
  const isWeb = Platform.OS === 'web';
  const {
    canRate,
    rating: savedRating,
    changing,
    handleRating,
    sheet,
  } = useBotFeedback(post, currentUserId);
  return (
    <>
      <XStack
        gap={isWeb ? '$2xs' : '$s'}
        alignItems="center"
        height={isWeb ? 20 : undefined}
        paddingBottom={isWeb ? undefined : '$m'}
      >
        {visible && <ContextLensButton post={post} onPress={onPressBotRun} />}
        {visible &&
          canRate &&
          (['up', 'down'] as const).map((rating) => {
            const selected = savedRating === rating;
            return (
              <Pressable
                key={rating}
                onPress={(event) => {
                  event.stopPropagation();
                  void handleRating(rating);
                }}
                disabled={changing}
                cursor="pointer"
                accessibilityLabel={
                  rating === 'up'
                    ? 'Rate bot reply positively'
                    : 'Rate bot reply negatively'
                }
                accessibilityRole="button"
                width={isWeb ? 20 : 24}
                height={isWeb ? 20 : 24}
                hitSlop={6}
                alignItems="center"
                justifyContent="center"
                borderRadius="$xs"
                backgroundColor={selected ? '$positiveBackground' : 'unset'}
                pressStyle={{
                  backgroundColor: selected
                    ? '$positiveBorder'
                    : '$activeBorder',
                }}
                hoverStyle={{
                  backgroundColor: selected
                    ? '$positiveBorder'
                    : '$activeBorder',
                }}
                testID={rating === 'up' ? 'BotFeedbackUp' : 'BotFeedbackDown'}
              >
                <Icon
                  type={rating === 'up' ? 'ThumbsUp' : 'ThumbsDown'}
                  customSize={isWeb ? [14, 14] : [18, 18]}
                  color={selected ? '$positiveActionText' : '$tertiaryText'}
                />
              </Pressable>
            );
          })}
      </XStack>
      <BotFeedbackSheet {...sheet} />
    </>
  );
}
