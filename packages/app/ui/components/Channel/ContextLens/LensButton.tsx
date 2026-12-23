import { Pressable } from '@tloncorp/ui';
import type { ComponentProps } from 'react';
import { type KeyDownEvent, Platform } from 'react-native';

type Props = Omit<ComponentProps<typeof Pressable>, 'onPress'> & {
  onPress?: () => void;
  selected?: boolean;
};

// Tamagui's web stack passes RN accessibility props through as unrecognized
// HTML attributes. Use the DOM equivalents and make every Lens action
// keyboard reachable, including the button nested in a message.
export function LensButton({
  onPress,
  selected,
  disabled,
  accessibilityLabel,
  ...rest
}: Props) {
  const inactive = disabled || !onPress;
  return (
    <Pressable
      {...rest}
      disabled={inactive}
      {...(Platform.OS === 'web'
        ? {
            role: 'button' as const,
            'aria-label': accessibilityLabel,
            'aria-pressed': selected,
            'aria-disabled': inactive,
            tabIndex: inactive ? (-1 as const) : (0 as const),
            onKeyDown: (
              event: KeyDownEvent & { key?: string; repeat?: boolean }
            ) => {
              if (inactive || (event.key !== 'Enter' && event.key !== ' '))
                return;
              event.preventDefault();
              event.stopPropagation();
              if (!event.repeat) onPress?.();
            },
          }
        : {
            accessibilityRole: 'button' as const,
            accessibilityLabel,
            accessibilityState: { selected, disabled: inactive },
          })}
      onPress={(event) => {
        event.stopPropagation();
        if (!inactive) onPress?.();
      }}
    />
  );
}
