import { Image, Pressable, Text, View } from 'react-native';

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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      testID={testID}
      hitSlop={4}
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
  );
}
