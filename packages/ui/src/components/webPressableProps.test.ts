import type { KeyDownEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { webPressableProps } from './webPressableProps';

describe('web press targets', () => {
  it('only adds keyboard activation to enabled, interactive views', () => {
    expect(webPressableProps({}, false).tabIndex).toBeUndefined();
    expect(
      webPressableProps({ accessible: false }, true).tabIndex
    ).toBeUndefined();
    const disabled = webPressableProps(
      { accessibilityState: { disabled: true } },
      true
    );
    expect(disabled.tabIndex).toBe(-1);
    expect(disabled['aria-disabled']).toBe(true);
    expect(disabled.onKeyDown).toBeUndefined();
    const activate = vi.fn();
    expect(webPressableProps({ onKeyDown: activate }, true).onKeyDown).toBe(
      activate
    );
  });

  it('preserves the intended name, checked state, and roving tab stop', () => {
    expect(
      webPressableProps(
        {
          accessibilityRole: 'radio',
          accessibilityLabel: 'Light',
          accessibilityHint: 'Use light colors',
          accessibilityState: { checked: false },
          tabIndex: -1,
        },
        true
      )
    ).toMatchObject({
      role: 'radio',
      'aria-label': 'Light',
      'aria-description': 'Use light colors',
      'aria-checked': false,
      tabIndex: -1,
    });
    expect(
      webPressableProps(
        { accessibilityRole: 'tab', accessibilityState: { selected: true } },
        true
      )
    ).toMatchObject({ role: 'tab', 'aria-selected': true, tabIndex: 0 });
  });

  it.each(['Enter', ' '])(
    'activates once for %s and ignores repeats, native controls and descendants',
    (key) => {
      const element = { matches: vi.fn(() => false), click: vi.fn() };
      const preventDefault = vi.fn();
      const { onKeyDown } = webPressableProps({}, true);
      const press = (changes: object = {}) =>
        onKeyDown?.({
          key,
          currentTarget: element,
          target: element,
          nativeEvent: {},
          preventDefault,
          ...changes,
        } as unknown as KeyDownEvent);
      press();
      expect(preventDefault).toHaveBeenCalledOnce();
      press({ repeat: true });
      press({ target: {} });
      press({ nativeEvent: { isComposing: true } });
      press({ ctrlKey: true });
      element.matches.mockReturnValue(true);
      press();
      expect(element.click).toHaveBeenCalledOnce();
    }
  );
});
