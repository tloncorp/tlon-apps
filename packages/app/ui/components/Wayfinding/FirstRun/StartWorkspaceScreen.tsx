import { View } from 'tamagui';

import { useOnboardingGlyph } from '../../Onboarding/line/AvatarGlyphPicker';
import { LineStepFrame } from '../../Onboarding/line/LineStepFrame';
import { WorkspaceArt } from '../../Onboarding/line/onboardingArt';
import { FeaturePointList } from './FirstRunIntroScreen';
import { FIRST_RUN_STEPS, firstRunCopy } from './firstRunCopy';

const copy = firstRunCopy.workspace;
/** The drawing sits this close under the subtitle. */
const WORKSPACE_ART_TOP_GAP = 49;
/** And the bullets this far under the drawing. */
const WORKSPACE_ART_TO_BULLETS_GAP = 35;

/**
 * The first run's last screen: the workspace onboarding sets up. Both buttons
 * open the Tlonbot DM, or the wait if setup isn't done; Invite friends then
 * opens the workspace's invite screen.
 */
export function StartWorkspaceScreen({
  onInvite,
  onSkip,
  onBack,
}: {
  onInvite: () => void;
  onSkip: () => void;
  onBack: () => void;
}) {
  const glyph = useOnboardingGlyph();
  return (
    <LineStepFrame
      step={FIRST_RUN_STEPS.workspace}
      onBack={onBack}
      title={copy.title}
      subtitle={copy.subtitle}
      primary={{
        label: copy.primary,
        onPress: onInvite,
        testID: 'first-run-invite',
      }}
      secondary={{
        label: copy.secondary,
        onPress: onSkip,
        testID: 'first-run-skip',
      }}
      contentGap={WORKSPACE_ART_TOP_GAP}
      testID="first-run-workspace"
    >
      <WorkspaceArt glyph={glyph} />
      <View marginTop={WORKSPACE_ART_TO_BULLETS_GAP}>
        <FeaturePointList points={copy.points} />
      </View>
    </LineStepFrame>
  );
}
