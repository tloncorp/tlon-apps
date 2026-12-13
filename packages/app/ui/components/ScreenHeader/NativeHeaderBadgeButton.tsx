import { useMemo } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

const HIT_SLOP = 4;
// A press can be held for any time; a tap gives up after half a second.
const UNLIMITED_PRESS_MS = 24 * 60 * 60 * 1000;

/**
 * A badged header button for what UIBarButtonItem can't draw: any badge before
 * iOS 26, and a dot on every version. Hosted as a custom native
 * header item, so it renders outside the app's providers: plain React Native,
 * with colours already resolved by the caller, and no module-level styling.
 */
export function NativeHeaderBadgeButton({
  iconUri,
  label,
  badge,
  tint,
  badgeTint,
  badgeRing,
  width = 44,
  onPress,
  disabled,
  testID,
}: {
  iconUri: string;
  label: string;
  badge: number | string;
  tint?: string;
  badgeTint?: string;
  /** Drawn around a dot, to part it from the icon. */
  badgeRing?: string;
  width?: number;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  const color = tint ?? '#8E8E93';
  const badgeText = String(badge).trim();
  // On iOS 27 a tap on a navigation bar item scrolls the screen's list to its
  // top unless the item is a native bar button, which the React view of a
  // custom item is not. A native tap recognizer on the button takes the press
  // ahead of the bar's, so opening what the button opens doesn't scroll too.
  const takesPress = useMemo(
    () => Gesture.Tap().maxDuration(UNLIMITED_PRESS_MS).hitSlop(HIT_SLOP),
    []
  );
  return (
    <GestureDetector gesture={takesPress}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={disabled ? undefined : onPress}
        disabled={disabled}
        testID={testID}
        hitSlop={HIT_SLOP}
        style={{
          width,
          height: 44,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Image
          source={{ uri: iconUri }}
          resizeMode="contain"
          style={{ width: 24, height: 24, tintColor: color }}
        />
        <View
          pointerEvents="none"
          style={
            badgeText
              ? {
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  minWidth: 16,
                  height: 16,
                  paddingHorizontal: 4,
                  borderRadius: 8,
                  backgroundColor: badgeTint ?? color,
                  alignItems: 'center',
                  justifyContent: 'center',
                }
              : {
                  position: 'absolute',
                  // Centered 11 right of the icon and 10 above it.
                  left: width / 2 + 5,
                  top: 6,
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  borderWidth: 2,
                  borderColor: badgeRing ?? 'transparent',
                  backgroundColor: badgeTint ?? color,
                }
          }
        >
          {badgeText ? (
            <Text
              numberOfLines={1}
              style={{
                color: '#FFFFFF',
                fontSize: 11,
                lineHeight: 13,
                fontWeight: '600',
              }}
            >
              {badgeText}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </GestureDetector>
  );
}
