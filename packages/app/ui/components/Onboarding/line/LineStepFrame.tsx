import { LoadingSpinner, Pressable, Text, triggerHaptic } from '@tloncorp/ui';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, XStack, YStack } from 'tamagui';

import { ScreenHeader } from '../../ScreenHeader';
import { OnboardingButton } from '../OnboardingButton';

/** Profile, Notifications, Setting up, then the five first-run screens. */
export const ONBOARDING_STEP_COUNT = 8;

const HEADER_HEIGHT = 44;
const DASH_WIDTH = 16;
const DASH_HEIGHT = 2;
/** The title starts this far under the progress dashes. */
const TITLE_GAP = 28;
/** The content starts this far under the subtitle. */
const SUBTITLE_TO_CONTENT_GAP = 32;
/** A drawing and the list under it sit this far apart. */
export const ART_TO_CONTENT_GAP = 32;
/** On the first-run screens, the drawing starts this far under the subtitle. */
export const ART_TOP_GAP = 51;
/** The main button at the foot of each screen, the welcome screen's. */
export const LINE_BUTTON_HEIGHT = 56;
/** A quiet button, its label alone, under the main one. */
const QUIET_BUTTON_HEIGHT = 44;
const QUIET_BUTTON_GAP = 4;
/**
 * Space between the home indicator's inset and the last button: a main
 * button sits 12 pt above it, a quiet one reaches 4 pt into it.
 */
const FOOT_GAP = 12;
const FOOT_GAP_UNDER_QUIET = -4;
/** Where the back arrow's 44 pt button starts. */
const BACK_BUTTON_LEFT = 16;

/** The progress along the top: one short dash per step, ink up to this one. */
export function OnboardingStepDots({ step }: { step: number }) {
  return (
    <XStack
      justifyContent="center"
      gap={5}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Step ${step} of ${ONBOARDING_STEP_COUNT}`}
    >
      {Array.from({ length: ONBOARDING_STEP_COUNT }, (_, index) => (
        <View
          key={index}
          width={DASH_WIDTH}
          height={DASH_HEIGHT}
          borderRadius={DASH_HEIGHT / 2}
          backgroundColor={index < step ? '$primaryText' : '$border'}
        />
      ))}
    </XStack>
  );
}

export type LineButtonProps = {
  label: string;
  onPress: () => void;
  /** Quiet is a text button: a way past the screen, not its main action. */
  tone?: 'primary' | 'quiet';
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
};

/**
 * The big button at the foot of each screen: the welcome screen's solid,
 * rounded button, without its shadow. A quiet one is its label alone.
 */
export function LineButton({
  label,
  onPress,
  tone = 'primary',
  disabled,
  loading,
  testID,
}: LineButtonProps) {
  if (tone === 'primary') {
    return (
      <OnboardingButton
        shadow={false}
        label={label}
        onPress={onPress}
        disabled={disabled}
        loading={loading}
        testID={testID}
      />
    );
  }
  const inactive = disabled || loading;
  const foreground = disabled ? '$tertiaryText' : '$secondaryText';
  return (
    <Pressable
      onPress={() => {
        if (inactive) return;
        triggerHaptic('baseButtonClick');
        onPress();
      }}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      testID={testID}
    >
      <XStack
        height={QUIET_BUTTON_HEIGHT}
        alignItems="center"
        justifyContent="center"
        gap="$m"
      >
        <Text
          fontSize={17}
          lineHeight={24}
          letterSpacing={-0.2}
          color={foreground}
          numberOfLines={1}
        >
          {label}
        </Text>
        {loading ? <LoadingSpinner size="small" color={foreground} /> : null}
      </XStack>
    </Pressable>
  );
}

/**
 * The frame every onboarding screen shares: a back arrow and the progress
 * dashes, a centered title and subtitle, the content, and one or two
 * buttons. The content starts a fixed gap under the subtitle, and it scrolls
 * on short phones.
 */
export function LineStepFrame({
  step,
  onBack,
  title,
  subtitle,
  children,
  titleGap = TITLE_GAP,
  contentGap = SUBTITLE_TO_CONTENT_GAP,
  primary,
  secondary,
  footer,
  overlay,
  keyboardBottomOffset,
  testID,
}: {
  /** The step in onboarding's progress; a side screen has none. */
  step?: number;
  onBack?: () => void;
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
  /** How far under the header the title starts. */
  titleGap?: number;
  /**
   * How far under the subtitle the content starts; less than zero reaches up
   * into the subtitle's last line.
   */
  contentGap?: number;
  primary?: LineButtonProps;
  /** A second button, under the first. */
  secondary?: LineButtonProps;
  /** Replaces the buttons, for a screen that places its own. */
  footer?: ReactNode;
  /** Sheets the screen presents, kept outside its scrolling content. */
  overlay?: ReactNode;
  /**
   * For a screen with a text field: how much room to keep between the focused
   * field and the keyboard, for a button riding on top of it. Short phones
   * then scroll the field into view.
   */
  keyboardBottomOffset?: number;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const Scroll =
    keyboardBottomOffset === undefined ? ScrollView : KeyboardAwareScrollView;
  return (
    <View
      flex={1}
      backgroundColor="$background"
      paddingTop={insets.top}
      paddingBottom={
        Math.max(insets.bottom, 14) +
        (secondary && !footer ? FOOT_GAP_UNDER_QUIET : FOOT_GAP)
      }
      testID={testID}
    >
      <XStack
        height={HEADER_HEIGHT}
        alignItems="center"
        justifyContent="center"
      >
        {onBack ? (
          <View
            position="absolute"
            left={BACK_BUTTON_LEFT}
            top={0}
            bottom={0}
            justifyContent="center"
          >
            <ScreenHeader.BackButton onPress={onBack} />
          </View>
        ) : null}
        {step === undefined ? null : <OnboardingStepDots step={step} />}
      </XStack>

      <Scroll
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
        bounces={false}
        keyboardShouldPersistTaps="handled"
        {...(keyboardBottomOffset === undefined
          ? {}
          : { bottomOffset: keyboardBottomOffset })}
      >
        <Text
          marginTop={titleGap}
          marginHorizontal={32}
          textAlign="center"
          fontSize={26}
          lineHeight={32}
          letterSpacing={-0.5}
          color="$primaryText"
          accessibilityRole="header"
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            marginTop={10}
            marginHorizontal={32}
            textAlign="center"
            fontSize={17}
            lineHeight={24}
            letterSpacing={-0.2}
            color="$secondaryText"
          >
            {subtitle}
          </Text>
        ) : null}
        <YStack marginTop={contentGap}>{children}</YStack>
      </Scroll>

      {footer ??
        (primary ? (
          <YStack paddingHorizontal="$2xl" gap={QUIET_BUTTON_GAP}>
            <LineButton {...primary} />
            {secondary ? <LineButton tone="quiet" {...secondary} /> : null}
          </YStack>
        ) : null)}
      {overlay}
    </View>
  );
}

/** A quiet underlined text link, with its tap area grown to 44 pt. */
export function LineTextLink({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      hitSlop={12}
      alignSelf="flex-start"
      testID={testID}
    >
      <Text
        fontSize={15}
        lineHeight={20}
        color="$secondaryText"
        textDecorationLine="underline"
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** An icon in a small tile with a light border, as in the lists. */
export const LINE_ICON_TILE = 42;

export function LineIconTile({
  children,
  size = LINE_ICON_TILE,
  radius = 10,
}: {
  children: ReactNode;
  size?: number;
  radius?: number;
}) {
  return (
    <View
      width={size}
      height={size}
      flexShrink={0}
      alignItems="center"
      justifyContent="center"
      borderWidth={1}
      borderColor="$border"
      borderRadius={radius}
    >
      {children}
    </View>
  );
}

/** The bullet list under a drawing: per row, an icon in a tile, then text. */
export function LineBulletList({
  items,
}: {
  items: { icon: ReactNode; label: string }[];
}) {
  return (
    <YStack marginHorizontal={32} gap={22}>
      {items.map((item) => (
        <XStack key={item.label} alignItems="center" gap={16}>
          <LineIconTile>{item.icon}</LineIconTile>
          <Text
            flex={1}
            fontSize={17}
            lineHeight={23}
            letterSpacing={-0.2}
            color="$primaryText"
          >
            {item.label}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}
