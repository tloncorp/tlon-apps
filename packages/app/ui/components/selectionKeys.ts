import type { KeyboardEvent } from 'react';
import type { KeyDownEvent } from 'react-native';

// Radio groups and tab lists have one Tab stop. Arrow keys move and select
// within that group, skipping disabled options and wrapping at either end.
export function handleSelectionKey(
  event: KeyboardEvent<HTMLElement> | KeyDownEvent
) {
  if (
    !('key' in event) ||
    event.defaultPrevented ||
    event.metaKey ||
    event.altKey ||
    event.ctrlKey
  )
    return;
  const { currentTarget, target, key } = event;
  if (!(target instanceof HTMLElement)) return;
  const radio = currentTarget.getAttribute('role') === 'radiogroup';
  const forward = key === 'ArrowRight' || (radio && key === 'ArrowDown');
  const back = key === 'ArrowLeft' || (radio && key === 'ArrowUp');
  if (!forward && !back && key !== 'Home' && key !== 'End') return;

  const role = radio ? 'radio' : 'tab';
  const items = Array.from(
    currentTarget.querySelectorAll<HTMLElement>(
      `[role="${role}"]:not([aria-disabled="true"])`
    )
  );
  const index = items.indexOf(target);
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  const next =
    key === 'Home'
      ? 0
      : key === 'End'
        ? items.length - 1
        : (index + (forward ? 1 : -1) + items.length) % items.length;
  if (next !== index) {
    items[next].focus();
    items[next].click();
  }
}
