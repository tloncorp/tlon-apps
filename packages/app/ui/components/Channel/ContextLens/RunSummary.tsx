import { LensButton } from './LensButton';
import { useState } from 'react';
import { SizableText, XStack, YStack } from 'tamagui';

import {
  canRetryLens,
  formatWallTime,
  runSummaryMetrics,
  statusLabel,
  statusTone,
} from './format';
import { Metric, ToneDot } from './primitives';
import { type ContextLens } from './types';

const RETRY_COOLDOWN_MS = 5000;

export function RunSummary({
  lens,
  onRetry,
}: {
  lens: ContextLens;
  onRetry?: () => Promise<void> | void;
}) {
  const [retrying, setRetrying] = useState(false);
  const showRetry = Boolean(onRetry) && canRetryLens(lens);
  const handleRetry = () => {
    if (retrying || !onRetry) {
      return;
    }
    setRetrying(true);
    Promise.resolve(onRetry()).catch(() => undefined);
    setTimeout(() => setRetrying(false), RETRY_COOLDOWN_MS);
  };
  return (
    <YStack
      gap="$m"
      borderWidth={1}
      borderColor="$border"
      borderRadius="$m"
      padding="$m"
      backgroundColor="$secondaryBackground"
    >
      <XStack alignItems="center" justifyContent="space-between">
        <XStack alignItems="center" gap="$s">
          <ToneDot tone={statusTone(lens.status)} size={9} />
          <SizableText size="$l" color="$primaryText" fontWeight="500">
            {statusLabel(lens.status)}
          </SizableText>
          {showRetry ? (
            <LensButton
              testID="LensRetryButton"
              onPress={handleRetry}
              disabled={retrying}
              cursor="pointer"
              borderWidth={1}
              borderColor="$border"
              borderRadius="$s"
              paddingHorizontal="$s"
              paddingVertical="$2xs"
              pressStyle={{ opacity: 0.6 }}
              opacity={retrying ? 0.5 : 1}
            >
              <SizableText size="$s" color="$positiveActionText">
                {retrying ? 'Retrying…' : 'Retry'}
              </SizableText>
            </LensButton>
          ) : null}
        </XStack>
        <SizableText size="$s" color="$tertiaryText">
          {formatWallTime(lens.updatedAt ?? lens.createdAt)}
        </SizableText>
      </XStack>

      {lens.triggerDetails?.preview ? (
        <YStack gap="$2xs">
          <SizableText size="$s" color="$tertiaryText">
            {lens.triggerDetails.authorShip
              ? `From ${lens.triggerDetails.authorShip}`
              : 'Trigger'}
          </SizableText>
          <SizableText size="$m" color="$primaryText" numberOfLines={3}>
            {lens.triggerDetails.preview}
          </SizableText>
        </YStack>
      ) : null}

      <RunMetrics lens={lens} />

      {lens.error ? (
        <SizableText size="$s" color="$negativeActionText">
          {lens.error}
        </SizableText>
      ) : null}
    </YStack>
  );
}

/** The facts that identify a run: model, duration, tools, context. */
export function RunMetrics({ lens }: { lens: ContextLens }) {
  return (
    <YStack gap="$xs">
      {runSummaryMetrics(lens).map((metric) => (
        <Metric key={metric.label} label={metric.label} value={metric.value} />
      ))}
    </YStack>
  );
}
