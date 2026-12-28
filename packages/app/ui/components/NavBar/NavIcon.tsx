// tamagui-ignore
import { Icon, IconType } from '@tloncorp/ui';
import { Pressable } from '@tloncorp/ui';
import { View } from '@tloncorp/ui';
import { ComponentProps } from 'react';
import { Platform } from 'react-native';
import { Circle, ColorTokens, isWeb } from 'tamagui';

import { getAndroidRoundedBackgroundKey } from '../../utils';
import { ContactAvatar, ImageAvatar, SigilAvatar } from '../Avatar';

// Match platform touch-target guidelines (iOS HIG 44pt, Android Material
// 48dp); the tab's tappable area spans its full flex share of the bar.
const NAV_TARGET_MIN_HEIGHT = Platform.OS === 'android' ? 48 : 44;

export function AvatarNavIcon({
  id,
  focused,
  onPress,
  onLongPress,
}: {
  id: string;
  focused: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const props: Omit<ComponentProps<typeof Pressable>, 'children'> = isWeb
    ? {
        width: '$3xl',
        height: '$3xl',
        justifyContent: 'center',
        pressStyle: { backgroundColor: '$activeBorder' },
        hoverStyle: { backgroundColor: '$secondaryBackground' },
      }
    : {
        pressStyle: { backgroundColor: 'unset' },
        flex: 1,
        minHeight: NAV_TARGET_MIN_HEIGHT,
        justifyContent: 'center',
      };

  return (
    <Pressable
      testID="AvatarNavIcon"
      accessibilityRole="button"
      accessibilityLabel="Contacts"
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      alignItems="center"
      borderRadius="$s"
      {...props}
    >
      <ContactAvatar
        {...(isWeb
          ? { size: '$2xl' }
          : { size: 'custom', width: 20, height: 20 })}
        contactId={id}
        opacity={focused ? 1 : 0.6}
      />
    </Pressable>
  );
}

export default function NavIcon({
  testID,
  label,
  type,
  activeType,
  imageUrl,
  sigilContactId,
  isActive,
  hasUnreads = false,
  onPress,
  backgroundColor,
  shouldShowUnreads = true,
}: {
  testID?: string;
  label: string;
  type: IconType;
  activeType?: IconType;
  /** Shown in place of the glyph, which remains the fallback. */
  imageUrl?: string;
  /** Shown in place of a missing `imageUrl`, before the glyph. */
  sigilContactId?: string;
  isActive: boolean;
  hasUnreads?: boolean;
  onPress?: () => void;
  backgroundColor?: ColorTokens;
  shouldShowUnreads?: boolean;
}) {
  const resolvedType = isActive && activeType ? activeType : type;
  const unreadDotBackgroundColor = hasUnreads ? '$blue' : 'transparent';
  const props: Omit<ComponentProps<typeof Pressable>, 'children'> = isWeb
    ? {
        pressStyle: { backgroundColor: '$activeBorder' },
        hoverStyle: { backgroundColor: '$secondaryBackground' },
      }
    : {
        pressStyle: { backgroundColor: 'unset' },
        flex: 1,
        minHeight: NAV_TARGET_MIN_HEIGHT,
        justifyContent: 'center',
      };
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive }}
      alignItems="center"
      onPress={onPress}
      borderRadius="$s"
      backgroundColor={backgroundColor}
      {...props}
    >
      {/* The glyph's frame (Icon at $l), with an avatar centred in it at the
          glyph's own size, so the bar and the unread dot stay put. */}
      <View
        width="$3xl"
        height="$3xl"
        alignItems="center"
        justifyContent="center"
      >
        <ImageAvatar
          imageUrl={imageUrl}
          size="$2xl"
          borderRadius="$xs"
          opacity={isActive ? 1 : 0.6}
          fallback={
            sigilContactId ? (
              <SigilAvatar
                contactId={sigilContactId}
                size="$2xl"
                borderRadius="$xs"
                opacity={isActive ? 1 : 0.6}
              />
            ) : (
              <Icon
                size="$l"
                type={resolvedType}
                color={isActive ? '$primaryText' : '$tertiaryText'}
              />
            )
          }
        />
        {shouldShowUnreads ? (
          <View
            position="absolute"
            top="100%"
            left={0}
            right={0}
            justifyContent="center"
            alignItems="center"
          >
            <Circle
              key={getAndroidRoundedBackgroundKey(unreadDotBackgroundColor)}
              size="$s"
              backgroundColor={unreadDotBackgroundColor}
            />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
