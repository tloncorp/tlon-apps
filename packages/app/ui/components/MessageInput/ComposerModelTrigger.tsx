import { Icon, Pressable, Text } from '@tloncorp/ui';
import type { LayoutChangeEvent } from 'react-native';
import { XStack } from 'tamagui';

import { ComposerAction } from './ComposerAction';
import { COMPOSER_MODEL_TRIGGER_TEST_ID } from './composerModelTriggerTestId';

// The caption tucks into the bottom of the input's own padding.
const INPUT_OVERLAP = 4;

// About as much room under the caption as above the text. A number, not a
// space token: the tokens differ between phone and desktop sizes, and this
// should not.
const BOTTOM_SPACE = 11;

// An explicit cap: on web the action's <button> sizes to its content, so
// shrinking alone would not cut the label short.
const MAX_LABEL_WIDTH = 240;

export interface ComposerModelTriggerConfig {
  label: string;
  onPress: () => void;
}

/**
 * A bot chat's model, as a quiet caption inside the input under its text.
 * Pressing it opens the model sheet. `onHeightChange` hears the height it
 * adds to the composer.
 */
export function ComposerModelTrigger({
  label,
  onPress,
  onHeightChange,
}: ComposerModelTriggerConfig & {
  onHeightChange?: (height: number) => void;
}) {
  return (
    <XStack
      paddingHorizontal="$l"
      paddingBottom={BOTTOM_SPACE}
      marginTop={-INPUT_OVERLAP}
      onLayout={
        onHeightChange
          ? (event: LayoutChangeEvent) =>
              onHeightChange(event.nativeEvent.layout.height - INPUT_OVERLAP)
          : undefined
      }
    >
      <ComposerAction
        label={`Model: ${label}`}
        onPress={onPress}
        testID={COMPOSER_MODEL_TRIGGER_TEST_ID}
      >
        <Pressable pressStyle={{ opacity: 0.6 }}>
          <XStack alignItems="center" gap="$xs" maxWidth={MAX_LABEL_WIDTH}>
            <Text
              size="$label/s"
              color="$tertiaryText"
              numberOfLines={1}
              ellipsizeMode="tail"
              flexShrink={1}
            >
              {label}
            </Text>
            <Icon
              type="ChevronDown"
              customSize={[12, 12]}
              color="$tertiaryText"
            />
          </XStack>
        </Pressable>
      </ComposerAction>
    </XStack>
  );
}
