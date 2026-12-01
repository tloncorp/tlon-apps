import { NodeBootPhase } from '@tloncorp/shared/domain';
import { Text } from '@tloncorp/ui';
import type { ReactNode } from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { View, XStack, YStack } from 'tamagui';

import { useOnboardingGlyph } from './line/AvatarGlyphPicker';
import { LineStepFrame } from './line/LineStepFrame';
import { LineOutline, useLineColors, useLoop } from './line/lineKit';
import { SetupArt } from './line/onboardingArt';

export type SetupStepKey = 'computer' | 'network' | 'bot';

// Each step is done once the boot sequence is past its last phase.
const SETUP_STEPS: {
  key: SetupStepKey;
  label: string;
  lastPhase: NodeBootPhase;
}[] = [
  {
    key: 'computer',
    label: 'Preparing your Sato’s computer',
    lastPhase: NodeBootPhase.BOOTING,
  },
  {
    key: 'network',
    label: 'Connecting to the network',
    lastPhase: NodeBootPhase.CONNECTING,
  },
  {
    key: 'bot',
    label: 'Setting up your Sato',
    lastPhase: NodeBootPhase.ACCEPTING_INVITES,
  },
];

/**
 * The step a boot phase is on. At IDLE nothing is in progress yet, so the
 * first step shows as current.
 */
export function setupStepForBootPhase(
  bootPhase: NodeBootPhase
): SetupStepKey | 'done' {
  return SETUP_STEPS.find((step) => bootPhase <= step.lastPhase)?.key ?? 'done';
}

type StepState = 'done' | 'current' | 'pending';

const SPOKEN_STATE: Record<StepState, string> = {
  done: 'done',
  current: 'in progress',
  pending: 'not started',
};

const STEP_ROW = 24;
const MARKER = 22;
/** The drawing starts this far under the one-line subtitle. */
const SETUP_ART_TOP_GAP = 53;
/** And the steps this far under the drawing. */
const ART_TO_STEPS_GAP = 50;
const RING = 16;
const RING_SPIN_MS = 900;

/**
 * The Setting up screen at the end of signup, step 3 of onboarding. The first
 * run shows it too, when someone finishes before their Tlonbot is ready.
 * Continue waits for setup; with no `onContinue`, the screen moves on by
 * itself once it's done.
 */
export function SettingUpScreen({
  body,
  current,
  onContinue,
  step = 3,
}: {
  body: ReactNode;
  current: SetupStepKey | 'done';
  onContinue?: () => void;
  /** Which onboarding step's dot is lit; the first run's wait is the last. */
  step?: number;
}) {
  const glyph = useOnboardingGlyph();
  const currentIndex =
    current === 'done'
      ? SETUP_STEPS.length
      : SETUP_STEPS.findIndex((step) => step.key === current);
  return (
    <LineStepFrame
      step={step}
      title="Setting up"
      subtitle={body}
      contentGap={SETUP_ART_TOP_GAP}
      primary={{
        label: 'Continue',
        onPress: () => onContinue?.(),
        disabled: !onContinue || current !== 'done',
        testID: 'setting-up-continue',
      }}
    >
      <SetupArt glyph={glyph} />
      <YStack
        marginTop={ART_TO_STEPS_GAP}
        marginLeft={56}
        marginRight="$2xl"
        gap={14}
        accessibilityLabel="Setup steps"
      >
        {SETUP_STEPS.map((step, index) => (
          <SetupStepRow
            key={step.key}
            label={step.label}
            state={
              index < currentIndex
                ? 'done'
                : index === currentIndex
                  ? 'current'
                  : 'pending'
            }
          />
        ))}
      </YStack>
    </LineStepFrame>
  );
}

function SetupStepRow({ label, state }: { label: string; state: StepState }) {
  const { ink } = useLineColors();
  return (
    <XStack
      // Grows with larger system text sizes.
      minHeight={STEP_ROW}
      alignItems="center"
      gap={12}
      accessible
      accessibilityLabel={`${label}, ${SPOKEN_STATE[state]}`}
    >
      <View
        width={MARKER}
        height={MARKER}
        alignItems="center"
        justifyContent="center"
      >
        {state === 'done' ? (
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke={ink}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        ) : state === 'current' ? (
          <StepRing />
        ) : (
          <View width={12} height={12}>
            <LineOutline radius={6} color="$tertiaryText" />
          </View>
        )}
      </View>
      <Text
        flex={1}
        fontSize={17}
        lineHeight={24}
        letterSpacing={-0.2}
        color={state === 'current' ? '$primaryText' : '$secondaryText'}
      >
        {label}
      </Text>
    </XStack>
  );
}

/** The current step's marker: a light ring with an ink arc going round. */
function StepRing() {
  const t = useLoop(RING_SPIN_MS);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${t.value * 360}deg` }],
  }));
  return (
    <Animated.View style={style}>
      <View
        width={RING}
        height={RING}
        borderRadius={RING / 2}
        borderWidth={1.5}
        borderColor="$border"
        borderTopColor="$primaryText"
      />
    </Animated.View>
  );
}
