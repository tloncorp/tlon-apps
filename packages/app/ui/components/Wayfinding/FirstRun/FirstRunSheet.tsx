import { Text } from '@tloncorp/ui';
import type { ReactElement, ReactNode } from 'react';
import { View, XStack, YStack } from 'tamagui';

import { LineSheet } from '../../Onboarding/line/LineSheet';
import { LineButton } from '../../Onboarding/line/LineStepFrame';
import { TEXT_ROUNDING } from '../../Onboarding/line/lineKit';

export type FirstRunSheetRow = {
  key: string;
  icon?: ReactNode;
  /** A small grey label above the title, as in the access sheet. */
  label?: string;
  title: string;
  detail?: string;
};

/**
 * The short sheets the first run asks before handing off to someone else's
 * sign-in: a header, a line of context, a list of facts, then go on or stay.
 */
export function FirstRunSheet({
  open,
  onOpenChange,
  title,
  icon,
  intro,
  choices,
  rows,
  footnote,
  primaryLabel,
  onPrimary,
  primaryLoading,
  primaryDisabled,
  secondaryLabel,
  onSecondary,
  testID,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Shown above the title. */
  icon?: ReactElement;
  intro?: string;
  /** Options picked inside the sheet, above its facts. */
  choices?: ReactNode;
  rows: FirstRunSheetRow[];
  footnote?: string;
  primaryLabel: string;
  onPrimary: () => void;
  primaryLoading?: boolean;
  primaryDisabled?: boolean;
  secondaryLabel: string;
  onSecondary: () => void;
  testID?: string;
}) {
  return (
    <LineSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      testID={testID}
    >
      <YStack paddingHorizontal={24} paddingTop={22} marginBottom={-4}>
        {icon ?? null}
        <Text
          marginTop={icon ? 16 : 0}
          fontSize={22}
          lineHeight={28}
          letterSpacing={-0.4}
          color="$primaryText"
          accessibilityRole="header"
        >
          {title}
        </Text>
        {intro ? (
          <Text
            marginTop={6}
            fontSize={17}
            lineHeight={24}
            letterSpacing={-0.2}
            color="$secondaryText"
          >
            {intro}
          </Text>
        ) : null}
        {choices ? <View marginTop={14}>{choices}</View> : null}
        <YStack marginTop={14 - TEXT_ROUNDING}>
          {rows.map((row, index) => (
            <XStack
              key={row.key}
              paddingTop={12}
              paddingBottom={12 - TEXT_ROUNDING}
              gap={12}
              alignItems="flex-start"
              borderBottomWidth={index < rows.length - 1 ? 1 : 0}
              borderColor="$border"
            >
              {row.icon ? (
                <View marginTop={1} flexShrink={0}>
                  {row.icon}
                </View>
              ) : null}
              <YStack flex={1} gap={2 - TEXT_ROUNDING}>
                {row.label ? (
                  <Text fontSize={15} lineHeight={20} color="$secondaryText">
                    {row.label}
                  </Text>
                ) : null}
                <Text
                  fontSize={17}
                  lineHeight={23}
                  letterSpacing={-0.2}
                  color="$primaryText"
                >
                  {row.title}
                </Text>
                {row.detail ? (
                  <Text fontSize={15} lineHeight={20} color="$secondaryText">
                    {row.detail}
                  </Text>
                ) : null}
              </YStack>
            </XStack>
          ))}
        </YStack>
        {footnote ? (
          <Text
            marginTop={10}
            fontSize={13}
            lineHeight={18}
            color="$secondaryText"
          >
            {footnote}
          </Text>
        ) : null}
        <YStack marginTop={18 - 2 * TEXT_ROUNDING} gap={4}>
          <LineButton
            label={primaryLabel}
            onPress={onPrimary}
            loading={primaryLoading}
            disabled={primaryDisabled || primaryLoading}
            testID="first-run-sheet-primary"
          />
          <LineButton
            tone="quiet"
            label={secondaryLabel}
            onPress={onSecondary}
            testID="first-run-sheet-secondary"
          />
        </YStack>
      </YStack>
    </LineSheet>
  );
}
