import type { BotReplyFeedbackRating } from '@tloncorp/api';
import { Button, Icon, Pressable, Text, useIsWindowNarrow } from '@tloncorp/ui';
import { useEffect, useState } from 'react';
import { XStack, YStack } from 'tamagui';

import { ActionSheet } from '../ActionSheet';
import { TextInput, ToggleGroupInput } from '../Form';
import type { ToggleGroupInputOption } from '../Form';

const CATEGORIES: Record<BotReplyFeedbackRating, string[]> = {
  down: [
    'Incorrect',
    "Didn't follow instructions",
    'Missed the context',
    'Too long',
    'Too slow to answer',
    'Unsafe or inappropriate',
    'Other',
  ],
  up: [
    'Accurate',
    'Followed instructions',
    'Used the right context',
    'Clear and concise',
    'Fast',
    'Other',
  ],
};

const RATING_OPTIONS: ToggleGroupInputOption<BotReplyFeedbackRating>[] = [
  {
    value: 'up',
    accessibilityLabel: 'Helpful',
    label: (selected) => (
      <XStack alignItems="center" gap="$s">
        <Icon
          type="ThumbsUp"
          customSize={[16, 16]}
          color={selected ? '$positiveActionText' : '$secondaryText'}
        />
        <Text
          size="$label/m"
          color={selected ? '$positiveActionText' : '$secondaryText'}
        >
          Helpful
        </Text>
      </XStack>
    ),
  },
  {
    value: 'down',
    accessibilityLabel: 'Not helpful',
    label: (selected) => (
      <XStack alignItems="center" gap="$s">
        <Icon
          type="ThumbsDown"
          customSize={[16, 16]}
          color={selected ? '$negativeActionText' : '$secondaryText'}
        />
        <Text
          size="$label/m"
          color={selected ? '$negativeActionText' : '$secondaryText'}
        >
          Not helpful
        </Text>
      </XStack>
    ),
  },
];

export function BotFeedbackSheet({
  open,
  rating,
  changingRating,
  ratingFailed,
  onOpenChange,
  onRatingChange,
  onSubmit,
}: {
  open: boolean;
  rating: BotReplyFeedbackRating;
  changingRating: boolean;
  ratingFailed: boolean;
  onOpenChange: (open: boolean) => void;
  onRatingChange: (rating: BotReplyFeedbackRating) => Promise<void>;
  onSubmit: (categories: string[], details: string) => Promise<void>;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const [categories, setCategories] = useState<string[]>([]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCategories([]);
      setDetails('');
      setError(null);
    }
  }, [open]);

  const toggleCategory = (category: string) => {
    setCategories((current) =>
      current.includes(category)
        ? current.filter((value) => value !== category)
        : [...current, category]
    );
  };

  const handleRatingChange = (next: BotReplyFeedbackRating) => {
    if (next === rating || changingRating || submitting) return;
    setCategories([]);
    setError(null);
    void onRatingChange(next);
  };

  const handleSubmit = async () => {
    if (changingRating || submitting) return;
    if (ratingFailed) {
      await onRatingChange(rating);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(categories, details);
      onOpenChange(false);
    } catch {
      setError('Feedback could not be sent. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const disclosure = (
    <Text
      size="$label/s"
      color="$tertiaryText"
      textAlign={isWindowNarrow ? 'center' : 'left'}
      flex={isWindowNarrow ? undefined : 1}
    >
      Your feedback and this thread are shared with Tlon.
    </Text>
  );

  const submitButton = (
    <Button
      preset="primary"
      size={isWindowNarrow ? 'medium' : 'small'}
      label={ratingFailed ? 'Retry rating' : 'Send feedback'}
      centered
      width={isWindowNarrow ? '100%' : 'auto'}
      minWidth={isWindowNarrow ? undefined : 128}
      disabled={changingRating || submitting}
      onPress={handleSubmit}
      testID="BotFeedbackDone"
    />
  );

  const subtitle = rating === 'up' ? 'What went well?' : 'What went wrong?';

  return (
    <ActionSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Share feedback"
      modal
      closeButton
      dialogContentProps={{ width: 576, minWidth: 520, maxWidth: 576 }}
    >
      {isWindowNarrow ? (
        <ActionSheet.SimpleHeader title="Share feedback" subtitle={subtitle} />
      ) : null}
      <ActionSheet.ScrollableContent
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        // Native BottomSheetScrollView does not apply this prop to its content
        // container, so narrow-layout gutters come from the form block below.
        paddingHorizontal={isWindowNarrow ? 0 : '$3xl'}
      >
        <ActionSheet.FormBlock
          gap={isWindowNarrow ? '$xl' : '$2xl'}
          {...(isWindowNarrow
            ? { paddingVertical: 0 }
            : {
                paddingTop: '$3xl',
                paddingHorizontal: 0,
                paddingBottom: '$m',
              })}
        >
          {isWindowNarrow ? null : (
            <YStack gap="$s" paddingRight="$4xl">
              <Text size="$label/xl" fontWeight="600" color="$primaryText">
                Share feedback
              </Text>
              <Text size="$label/m" color="$secondaryText">
                {subtitle}
              </Text>
            </YStack>
          )}

          <ToggleGroupInput
            variant="inset"
            options={RATING_OPTIONS}
            value={rating}
            disabled={changingRating || submitting}
            onChange={handleRatingChange}
          />

          <XStack
            flexWrap="wrap"
            gap="$s"
            alignContent="flex-start"
            minHeight={isWindowNarrow ? 152 : undefined}
          >
            {CATEGORIES[rating].map((category) => {
              const selected = categories.includes(category);
              return (
                <Pressable
                  key={category}
                  height={32}
                  paddingHorizontal="$m"
                  borderRadius="$xl"
                  borderWidth={1}
                  borderColor={selected ? '$positiveBorder' : '$border'}
                  backgroundColor={
                    selected ? '$positiveBackground' : '$background'
                  }
                  alignItems="center"
                  justifyContent="center"
                  onPress={() => toggleCategory(category)}
                  pressStyle={{ opacity: 0.7 }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={category}
                >
                  <XStack alignItems="center" gap="$xs">
                    <XStack
                      width={14}
                      height={14}
                      alignItems="center"
                      justifyContent="center"
                    >
                      {selected ? (
                        <Icon
                          type="Checkmark"
                          customSize={[14, 14]}
                          color="$positiveActionText"
                        />
                      ) : (
                        <Text size="$label/m" color="$secondaryText">
                          +
                        </Text>
                      )}
                    </XStack>
                    <Text
                      size="$label/m"
                      color={
                        selected ? '$positiveActionText' : '$secondaryText'
                      }
                    >
                      {category}
                    </Text>
                  </XStack>
                </Pressable>
              );
            })}
          </XStack>

          <TextInput
            multiline
            numberOfLines={4}
            value={details}
            onChangeText={setDetails}
            maxLength={4_000}
            accessibilityLabel="Share details (optional)"
            placeholder="Share details (optional)"
            frameStyle={{
              minHeight: isWindowNarrow ? 88 : 96,
              alignItems: 'flex-start',
            }}
            testID="BotFeedbackDetails"
          />

          {ratingFailed || error ? (
            <Text role="alert" size="$label/s" color="$negativeActionText">
              {ratingFailed
                ? 'Your rating couldn’t be saved. Please try again.'
                : error}
            </Text>
          ) : null}

          {isWindowNarrow ? (
            <YStack gap="$l">
              {submitButton}
              {disclosure}
            </YStack>
          ) : (
            <XStack
              alignItems="center"
              justifyContent="space-between"
              gap="$2xl"
            >
              {disclosure}
              {submitButton}
            </XStack>
          )}
        </ActionSheet.FormBlock>
      </ActionSheet.ScrollableContent>
    </ActionSheet>
  );
}
