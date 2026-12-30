import { Pressable, Text } from '@tloncorp/ui';
import { transparentize } from 'color2k';
import {
  type Dispatch,
  type SetStateAction,
  PropsWithChildren,
  useCallback,
  useState,
} from 'react';
import {
  AccessibilityActionEvent,
  KeyDownEvent,
  LayoutChangeEvent,
  Platform,
  View,
} from 'react-native';
import { YStack } from 'tamagui';
import { LinearGradient } from 'tamagui/linear-gradient';

const FADE_HEIGHT = 72;
// Android offers these to TalkBack for anything with an expanded state, and
// they do nothing unless they are answered here.
const EXPAND_ACTIONS = [{ name: 'expand' }, { name: 'collapse' }];

/**
 * Over the bottom of clipped content, fading it into `color`: the surface it
 * sits on, as a resolved color rather than a theme token.
 */
export function BottomFade({
  color,
  height,
}: {
  color: string;
  height: number;
}) {
  return (
    <LinearGradient
      pointerEvents="none"
      position="absolute"
      left={0}
      right={0}
      bottom={0}
      height={height}
      colors={[transparentize(color, 1), color]}
    />
  );
}

/**
 * Content cut to `collapsedHeight` under a fade, with a toggle to show the
 * rest. `fadeColor` is the surface it sits on, as a resolved color rather
 * than a theme token. Content that would lose less than the fade's own height
 * is shown whole, with no toggle.
 */
export function ExpandableContent({
  collapsedHeight,
  fadeColor,
  testID,
  children,
}: PropsWithChildren<{
  collapsedHeight: number;
  fadeColor: string;
  testID?: string;
}>) {
  const [expanded, setExpanded] = useState(false);
  // Measured on the unclipped content, so it holds while collapsed. Until it
  // is measured the content is clipped, which keeps long content from
  // flashing at full height.
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  const overflows =
    contentHeight !== null && contentHeight > collapsedHeight + FADE_HEIGHT;
  const clipped = !expanded && (contentHeight === null || overflows);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    setContentHeight(event.nativeEvent.layout.height);
  }, []);
  return (
    <YStack>
      <YStack
        maxHeight={clipped ? collapsedHeight : undefined}
        // Yoga lays children out within the height of a box that hides its
        // overflow, which collapses `flex: 1` content such as rendered lists
        // to nothing and spoils the measurement. A box set to scroll clips the
        // same way without bounding its children. Web layout is unaffected.
        overflow={Platform.OS === 'web' ? 'hidden' : 'scroll'}
      >
        {/* A plain view: on web, a Tamagui stack in this spot never reports
            its layout. */}
        <View onLayout={handleLayout}>{children}</View>
        {overflows && !expanded ? (
          <BottomFade color={fadeColor} height={FADE_HEIGHT} />
        ) : null}
      </YStack>
      {overflows ? (
        <ExpandToggle
          expanded={expanded}
          setExpanded={setExpanded}
          testID={testID ? `${testID}Toggle` : undefined}
        />
      ) : null}
    </YStack>
  );
}

export function ExpandToggle({
  expanded,
  setExpanded,
  testID,
}: {
  expanded: boolean;
  setExpanded: Dispatch<SetStateAction<boolean>>;
  testID?: string;
}) {
  const toggle = useCallback(
    () => setExpanded((value) => !value),
    [setExpanded]
  );
  const handleKeyDown = useCallback(
    // On web this is React DOM's keyboard event, which carries `key` and
    // `repeat` itself; React Native's own key event does not.
    (event: KeyDownEvent & { key?: string; repeat?: boolean }) => {
      if (event.key !== 'Enter' && event.key !== ' ') {
        return;
      }
      event.preventDefault();
      if (!event.repeat) {
        toggle();
      }
    },
    [toggle]
  );
  const handleAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      setExpanded(event.nativeEvent.actionName === 'expand');
    },
    [setExpanded]
  );

  return (
    <Pressable
      onPress={toggle}
      role="button"
      aria-expanded={expanded}
      // Focusable on web; on native it makes the toggle one accessibility
      // element, so screen readers announce a button and its state.
      tabIndex={0}
      onKeyDown={handleKeyDown}
      {...(Platform.OS === 'web'
        ? null
        : {
            accessibilityActions: EXPAND_ACTIONS,
            onAccessibilityAction: handleAccessibilityAction,
          })}
      minHeight={44}
      justifyContent="center"
      paddingHorizontal="$l"
      testID={testID}
    >
      <Text size="$label/m" color="$positiveActionText">
        {expanded ? 'Show less' : 'Show more'}
      </Text>
    </Pressable>
  );
}
