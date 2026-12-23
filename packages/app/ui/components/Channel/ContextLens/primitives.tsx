import { LensButton } from './LensButton';
import { Icon } from '@tloncorp/ui';
import { type ReactNode, useState } from 'react';
import { SizableText, View, XStack, YStack } from 'tamagui';

import { type LensTone, TONE_COLORS } from './format';

/**
 * A titled group of run facts. `summary` sits beside the title so a section
 * with nothing to list reads as one line instead of an empty box.
 */
export function InspectorSection({
  title,
  summary,
  children,
}: {
  title: string;
  summary?: string;
  children?: ReactNode;
}) {
  return (
    <YStack
      gap="$s"
      paddingTop="$m"
      borderTopWidth={1}
      borderColor="$border"
      minWidth={0}
    >
      <XStack
        alignItems="baseline"
        justifyContent="space-between"
        gap="$m"
        minWidth={0}
      >
        <SizableText size="$s" color="$primaryText" fontWeight="500">
          {title}
        </SizableText>
        {summary ? (
          <SizableText
            size="$s"
            color="$tertiaryText"
            textAlign="right"
            flexShrink={1}
            numberOfLines={1}
          >
            {summary}
          </SizableText>
        ) : null}
      </XStack>
      {children}
    </YStack>
  );
}

export function Metric({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress?: () => void;
}) {
  const row = (
    <XStack
      alignItems="flex-start"
      justifyContent="space-between"
      gap="$m"
      minWidth={0}
    >
      <SizableText size="$s" color="$tertiaryText" flexShrink={0}>
        {label}
      </SizableText>
      <SizableText
        size="$s"
        color={onPress ? '$positiveActionText' : '$primaryText'}
        textAlign="right"
        flex={1}
        minWidth={0}
        numberOfLines={1}
        ellipsizeMode="middle"
      >
        {value}
      </SizableText>
    </XStack>
  );

  if (!onPress) {
    return row;
  }

  return (
    <LensButton onPress={onPress} pressStyle={{ opacity: 0.6 }}>
      {row}
    </LensButton>
  );
}

export function DetailRow({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress?: () => void;
}) {
  return <Metric label={label} value={value || 'unknown'} onPress={onPress} />;
}

export function PreviewText({ value }: { value: string }) {
  return (
    <SizableText
      fontFamily="$mono"
      fontSize={12}
      lineHeight={17}
      color="$secondaryText"
      backgroundColor="$background"
      borderRadius="$s"
      padding="$s"
    >
      {value}
    </SizableText>
  );
}

export function MutedLine({ value }: { value: string }) {
  return (
    <SizableText size="$s" color="$tertiaryText">
      {value}
    </SizableText>
  );
}

export function ToneDot({ tone, size = 7 }: { tone: LensTone; size?: number }) {
  return (
    <View
      width={size}
      height={size}
      borderRadius={999}
      flexShrink={0}
      backgroundColor={TONE_COLORS[tone]}
    />
  );
}

// Long details (a system prompt, a tool result) start clamped so one source
// can't push the rest of the run off screen.
const COLLAPSED_DETAIL_LINES = 2;

export function LensListItem({
  title,
  meta,
  detail,
  tone,
}: {
  title: string;
  meta: string;
  detail: string;
  tone: LensTone;
}) {
  const [expanded, setExpanded] = useState(false);
  const expandable = detail.length > 80 || detail.includes('\n');
  const content = (
    <XStack gap="$s" minWidth={0} paddingVertical="$2xs">
      <View paddingTop={6}>
        <ToneDot tone={tone} size={6} />
      </View>
      <YStack flex={1} gap="$2xs" minWidth={0}>
        <XStack
          alignItems="center"
          justifyContent="space-between"
          gap="$s"
          minWidth={0}
        >
          <SizableText
            size="$s"
            color="$primaryText"
            flex={1}
            minWidth={0}
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {title}
          </SizableText>
          <XStack alignItems="center" gap="$2xs" flexShrink={0}>
            <SizableText size="$s" color="$tertiaryText">
              {meta}
            </SizableText>
            {expandable ? (
              <Icon
                type={expanded ? 'ChevronDown' : 'ChevronRight'}
                color="$tertiaryText"
                customSize={[14, 14]}
              />
            ) : null}
          </XStack>
        </XStack>
        <SizableText
          size="$s"
          color="$secondaryText"
          numberOfLines={expanded ? undefined : COLLAPSED_DETAIL_LINES}
        >
          {detail}
        </SizableText>
      </YStack>
    </XStack>
  );

  if (!expandable) {
    return content;
  }

  return (
    <LensButton
      aria-expanded={expanded}
      onPress={() => setExpanded((value) => !value)}
      cursor="pointer"
      pressStyle={{ opacity: 0.6 }}
    >
      {content}
    </LensButton>
  );
}
