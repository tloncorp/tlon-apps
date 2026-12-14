import { afterEach, expect, test, vi } from 'vitest';

import { useShowWebSplashModal } from './useShowWebSplashModal';

const state = vi.hoisted(() => ({
  completed: false,
  personalGroup: vi.fn(() => ({ data: { id: '~zod/personal' } })),
}));

vi.mock('@tloncorp/api', () => ({ getCurrentUserIsHosted: () => true }));
vi.mock('@tloncorp/api/types/constants', () => ({ getConstants: () => ({}) }));
vi.mock('@tloncorp/shared/store', () => ({
  usePersonalGroup: state.personalGroup,
  useWayfindingCompletion: () => ({
    data: { completedSplash: state.completed },
    isLoading: false,
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  state.completed = false;
});

test('cached personal group data cannot open the splash after it becomes ineligible', () => {
  let matches = true;
  vi.stubGlobal('window', { matchMedia: () => ({ matches }) });
  expect(useShowWebSplashModal()).toBe(true);
  expect(state.personalGroup).toHaveBeenLastCalledWith({ enabled: true });

  matches = false;
  expect(useShowWebSplashModal()).toBe(false);
  expect(state.personalGroup).toHaveBeenLastCalledWith({ enabled: false });

  matches = true;
  state.completed = true;
  expect(useShowWebSplashModal()).toBe(false);
  expect(state.personalGroup).toHaveBeenLastCalledWith({ enabled: false });
});
