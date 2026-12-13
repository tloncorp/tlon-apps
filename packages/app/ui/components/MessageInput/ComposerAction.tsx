import { cloneElement, type ReactElement } from 'react';
import { Platform } from 'react-native';

type ActionProps = {
  onPress?: () => void;
  accessibilityRole?: 'button';
  accessibilityLabel?: string;
  testID?: string;
};

/** Retain the design-system visuals and give the browser native button behavior. */
export function ComposerAction({
  label,
  onPress,
  disabled,
  testID,
  children,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
  children: ReactElement<ActionProps>;
}) {
  if (Platform.OS !== 'web') {
    return cloneElement(children, {
      onPress,
      accessibilityRole: 'button',
      accessibilityLabel: label,
      testID,
    });
  }

  return (
    <button
      type="button"
      aria-label={label}
      data-testid={testID}
      disabled={disabled}
      onClick={onPress}
      style={{
        display: 'inline-flex',
        padding: 0,
        margin: 0,
        border: 0,
        borderRadius: 'inherit',
        background: 'transparent',
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      <span inert style={{ display: 'flex', pointerEvents: 'none' }}>
        {children}
      </span>
    </button>
  );
}
