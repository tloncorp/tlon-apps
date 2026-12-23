import { LensButton } from './LensButton';
import { Icon } from '@tloncorp/ui';
import { SizableText, View, XStack, YStack } from 'tamagui';

import {
  TONE_COLORS,
  formatWallDateTime,
  runMeta,
  runPreview,
  statusLabel,
  statusTone,
} from './format';
import { RunAttribution } from './RunAttribution';
import { type ContextLensEvent, runIdentity } from './types';

export function RecentRunList({
  runs,
  activeLensId,
  followLatest,
  expanded,
  visibleCount,
  onSelectRun,
  onFollowLatest,
  onToggleExpanded,
  onShowMore,
}: {
  runs: ContextLensEvent[];
  activeLensId?: string | null;
  followLatest: boolean;
  expanded: boolean;
  visibleCount: number;
  onSelectRun: (event: ContextLensEvent) => void;
  onFollowLatest: () => void;
  onToggleExpanded: () => void;
  onShowMore: () => void;
}) {
  if (!runs.length) {
    return null;
  }

  const visibleRuns = expanded ? runs.slice(0, visibleCount) : [];
  const hasMore = visibleCount < runs.length;

  return (
    <YStack
      gap="$s"
      borderWidth={1}
      borderColor="$border"
      borderRadius="$m"
      paddingHorizontal="$m"
      paddingVertical="$s"
      backgroundColor="$secondaryBackground"
    >
      <XStack alignItems="center" justifyContent="space-between" gap="$s">
        <LensButton
          onPress={onToggleExpanded}
          cursor="pointer"
          flex={1}
          minWidth={0}
          flexDirection="row"
          alignItems="center"
          gap="$xs"
          paddingVertical="$2xs"
          pressStyle={{ opacity: 0.6 }}
        >
          <Icon
            type={expanded ? 'ChevronDown' : 'ChevronRight'}
            color="$tertiaryText"
            customSize={[16, 16]}
          />
          <SizableText size="$s" color="$primaryText">
            Recent runs
          </SizableText>
          <SizableText size="$s" color="$tertiaryText">
            {runs.length}
          </SizableText>
        </LensButton>
        <LensButton
          onPress={onFollowLatest}
          cursor="pointer"
          flexShrink={0}
          borderWidth={1}
          borderColor={followLatest ? '$positiveBorder' : '$border'}
          borderRadius="$s"
          paddingHorizontal="$s"
          paddingVertical="$2xs"
          backgroundColor={followLatest ? '$positiveBackground' : '$background'}
        >
          <SizableText
            size="$s"
            color={followLatest ? '$positiveActionText' : '$secondaryText'}
          >
            {followLatest ? 'Following latest' : 'Follow latest'}
          </SizableText>
        </LensButton>
      </XStack>

      {expanded ? (
        <YStack gap="$xs">
          {visibleRuns.map((event) => {
            const selected =
              !followLatest && activeLensId === runIdentity(event);
            const tone = TONE_COLORS[statusTone(event.lens.status)];
            return (
              <LensButton
                key={runIdentity(event)}
                onPress={() => onSelectRun(event)}
                cursor="pointer"
                gap="$2xs"
                minWidth={0}
                borderWidth={1}
                borderColor={selected ? '$activeBorder' : '$border'}
                borderRadius="$s"
                paddingHorizontal="$s"
                paddingVertical="$xs"
                backgroundColor={
                  selected ? '$secondaryBackground' : '$background'
                }
              >
                {event.botShip ? (
                  <RunAttribution botShip={event.botShip} compact />
                ) : null}
                <XStack
                  alignItems="center"
                  justifyContent="space-between"
                  gap="$s"
                >
                  <XStack alignItems="center" gap="$xs" flex={1} minWidth={0}>
                    <View
                      width={7}
                      height={7}
                      borderRadius={999}
                      backgroundColor={tone}
                    />
                    <SizableText
                      size="$s"
                      color="$primaryText"
                      flex={1}
                      minWidth={0}
                      numberOfLines={1}
                    >
                      {statusLabel(event.lens.status)}
                    </SizableText>
                  </XStack>
                  <SizableText size="$s" color="$tertiaryText" flexShrink={0}>
                    {formatWallDateTime(event.lens.updatedAt)}
                  </SizableText>
                </XStack>
                <SizableText size="$s" color="$secondaryText" numberOfLines={2}>
                  {runPreview(event.lens)}
                </SizableText>
                <SizableText size="$s" color="$tertiaryText">
                  {runMeta(event.lens)}
                </SizableText>
              </LensButton>
            );
          })}
          {hasMore ? (
            <LensButton
              onPress={onShowMore}
              cursor="pointer"
              justifyContent="center"
              borderWidth={1}
              borderColor="$border"
              borderRadius="$s"
              paddingHorizontal="$s"
              paddingVertical="$xs"
              backgroundColor="$background"
            >
              <SizableText size="$s" color="$positiveActionText">
                Show {Math.min(8, runs.length - visibleCount)} more
              </SizableText>
            </LensButton>
          ) : null}
        </YStack>
      ) : null}
    </YStack>
  );
}
