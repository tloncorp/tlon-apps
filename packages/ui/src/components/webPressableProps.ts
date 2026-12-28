import type { KeyboardEvent } from 'react';
import type { KeyDownEvent } from 'react-native';
import type { ViewProps } from 'tamagui';

function activate(event: KeyboardEvent<HTMLElement> | KeyDownEvent) {
  if (
    !('key' in event) ||
    event.defaultPrevented ||
    event.target !== event.currentTarget ||
    event.nativeEvent.isComposing ||
    event.currentTarget.matches('button, a[href], input, select, textarea') ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    (event.key !== 'Enter' && event.key !== ' ')
  ) {
    return;
  }
  // Use the same press path as a pointer, including event propagation and
  // the caller's disabled check. Space mustn't scroll the page as well.
  event.preventDefault();
  if (!event.repeat) {
    event.currentTarget.click();
  }
}

const roles: Partial<
  Record<NonNullable<ViewProps['accessibilityRole']>, ViewProps['role']>
> = {
  button: 'button',
  checkbox: 'checkbox',
  image: 'img',
  imagebutton: 'button',
  link: 'link',
  menuitem: 'menuitem',
  radio: 'radio',
  radiogroup: 'radiogroup',
  switch: 'switch',
  tab: 'tab',
  tablist: 'tablist',
  none: 'none',
};

// Tamagui View renders a div on web and passes React Native's accessibility
// props through as literal attributes. Keep layout-only wrappers out of Tab.
type WebViewProps = ViewProps & {
  tag?: string;
  'aria-pressed'?: boolean;
  'aria-description'?: string;
};
export function webPressableProps(
  props: WebViewProps,
  hasPress: boolean
): WebViewProps {
  const {
    accessible,
    accessibilityRole,
    accessibilityLabel,
    accessibilityState: state,
    accessibilityHint,
    ...rest
  } = props;
  // Native custom actions and values are represented by the web controls
  // themselves. Avoid forwarding the native objects as DOM attributes.
  delete rest.accessibilityActions;
  delete rest.onAccessibilityAction;
  delete rest.accessibilityValue;
  const role =
    props.role ??
    (accessibilityRole ? roles[accessibilityRole] : undefined) ??
    (hasPress && accessible !== false ? 'button' : undefined);
  const disabled =
    props.disabled || state?.disabled || props['aria-disabled'] === true;
  const interactive =
    hasPress &&
    accessible !== false &&
    role !== 'none' &&
    !props['aria-hidden'];
  const checked = role === 'radio' || role === 'checkbox' || role === 'switch';
  const nativeControl = props.tag === 'button' || props.tag === 'a';
  return {
    ...rest,
    disabled,
    role,
    'aria-label': props['aria-label'] ?? accessibilityLabel,
    'aria-description': props['aria-description'] ?? accessibilityHint,
    'aria-disabled': props['aria-disabled'] ?? (disabled || undefined),
    'aria-expanded': props['aria-expanded'] ?? state?.expanded,
    'aria-busy': props['aria-busy'] ?? state?.busy,
    'aria-checked':
      props['aria-checked'] ??
      state?.checked ??
      (checked ? state?.selected : undefined),
    'aria-pressed':
      props['aria-pressed'] ??
      (role === 'button' ? state?.selected : undefined),
    'aria-selected':
      props['aria-selected'] ??
      (role === 'tab' || role === 'option' ? state?.selected : undefined),
    tabIndex: disabled
      ? -1
      : (props.tabIndex ?? (interactive && !nativeControl ? 0 : undefined)),
    onKeyDown:
      props.onKeyDown ??
      (interactive && !disabled && !nativeControl ? activate : undefined),
  };
}
