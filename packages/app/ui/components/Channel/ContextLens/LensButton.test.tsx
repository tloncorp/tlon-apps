import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, it, expect, vi } from 'vitest';

import { LensButton } from './LensButton';

const platform = vi.hoisted(() => ({ OS: 'web' }));
vi.mock('react-native', () => ({ Platform: platform }));
vi.mock('@tloncorp/ui', () => ({ Pressable: 'Pressable' }));

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});
afterAll(() => {
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT;
});
const render = (os: string, disabled = false) => {
  platform.OS = os;
  const press = vi.fn();
  let renderer: ReactTestRenderer;
  act(() => {
    renderer = create(
      <LensButton
        selected
        disabled={disabled}
        accessibilityLabel="View bot run for Jim"
        onPress={press}
      >
        Jim
      </LensButton>
    );
  });
  const button = renderer!.root.find(
    (n) => (n.type as unknown) === 'Pressable'
  );
  return {
    props: button.props,
    press,
    close: () => act(() => renderer.unmount()),
  };
};
it('names a keyboard-accessible run and activates it once per key press', () => {
  const { props, press, close } = render('web');
  expect(props).toMatchObject({
    role: 'button',
    'aria-label': 'View bot run for Jim',
    'aria-pressed': true,
    tabIndex: 0,
  });
  const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
  for (const key of ['Tab', 'Enter', ' ']) {
    props.onKeyDown({ ...event, key });
    props.onKeyDown({ ...event, key, repeat: true });
  }
  expect(press).toHaveBeenCalledTimes(2);
  expect(event.stopPropagation).toHaveBeenCalledTimes(4);
  expect(event.preventDefault).toHaveBeenCalledTimes(4);
  close();
});
it('disables activation while an action is unavailable', () => {
  const { props, press, close } = render('web', true);
  expect(props.tabIndex).toBe(-1);
  props.onKeyDown({ key: 'Enter' });
  props.onPress({ stopPropagation: vi.fn() });
  expect(press).not.toHaveBeenCalled();
  close();
});
it('labels native buttons with the attributed bot and stops propagation to the message', () => {
  const { props, press, close } = render('ios');
  expect(props).toMatchObject({
    accessibilityLabel: 'View bot run for Jim',
    accessibilityRole: 'button',
    accessibilityState: { selected: true },
  });
  const event = { stopPropagation: vi.fn() };
  props.onPress(event);
  expect(press).toHaveBeenCalledOnce();
  expect(event.stopPropagation).toHaveBeenCalledOnce();
  close();
});
