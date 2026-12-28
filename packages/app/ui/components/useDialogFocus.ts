import { useCallback, useRef } from 'react';
import type { TamaguiElement } from 'tamagui';

// Popover puts role="dialog" on its floating wrapper. Props passed to
// Popover.Content land one level inside that wrapper.
export function labelPopover(label: string) {
  return (element: TamaguiElement | null) => {
    if (typeof HTMLElement !== 'undefined' && element instanceof HTMLElement) {
      element.closest('[role="dialog"]')?.setAttribute('aria-label', label);
    }
  };
}

// These dialogs open from external buttons and shortcuts, so Dialog.Trigger
// has no ref to give focus back to when the focus scope unmounts.
export function useDialogFocus() {
  const trigger = useRef<HTMLElement | null>(null);
  const onMountAutoFocus = useCallback(() => {
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  }, []);
  const onUnmountAutoFocus = useCallback((event: Event) => {
    const element = trigger.current;
    trigger.current = null;
    if (element?.isConnected && element !== document.body) {
      event.preventDefault();
      element.focus({ preventScroll: true });
    }
  }, []);
  // A delayed initial focus can steal the next keystroke after the user
  // has already selected an action or started typing in a search field.
  return { focusOnIdle: false, onMountAutoFocus, onUnmountAutoFocus };
}
