import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';

import { FadingTextCarousel } from './FadingTextCarousel';

const { timing } = vi.hoisted(() => ({ timing: vi.fn() }));
vi.mock('@tloncorp/ui', () => ({ TlonText: { Text: 'Text' } }));
vi.mock('react-native-reanimated', () => ({
  useReducedMotion: () => true,
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (style: () => unknown) => style(),
  withTiming: timing,
}));

test('reduced motion keeps setup instructions visible without scheduling the next message', () => {
  let view!: ReactTestRenderer;
  act(() => {
    view = create(<FadingTextCarousel messages={['First', 'Second']} />);
  });
  expect(view.toJSON()).toMatchObject({ type: 'Text', children: ['First'] });
  expect(timing).not.toHaveBeenCalled();
  act(() => view.unmount());
});
