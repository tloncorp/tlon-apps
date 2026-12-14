import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { LEAVE_MS, SHOW_DELAY_MS, createAppLoading } from './appLoading';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test('carries one wait across back-to-back loading screens', () => {
  const loading = createAppLoading();
  const releaseFirst = loading.hold();
  vi.advanceTimersByTime(400);
  releaseFirst();
  vi.advanceTimersByTime(20);
  const releaseSecond = loading.hold();
  vi.advanceTimersByTime(400);

  expect(loading.getState()).toEqual({ phase: 'loading', wait: 1 });

  releaseSecond();
  vi.advanceTimersByTime(100);
  expect(loading.getState()).toEqual({ phase: 'leaving', wait: 1 });
  vi.advanceTimersByTime(LEAVE_MS);
  expect(loading.getState().phase).toBe('hidden');
});

test('waits for the last of two overlapping loading screens', () => {
  const loading = createAppLoading();
  const releaseOuter = loading.hold();
  const releaseInner = loading.hold();
  vi.advanceTimersByTime(SHOW_DELAY_MS * 2);
  releaseOuter();
  vi.advanceTimersByTime(1000);
  expect(loading.getState().phase).toBe('loading');

  releaseInner();
  vi.advanceTimersByTime(100);
  expect(loading.getState().phase).toBe('leaving');
});

test('skips the exit when the wait was too short to show anything', () => {
  const loading = createAppLoading();
  loading.hold()();
  vi.advanceTimersByTime(60);
  expect(loading.getState().phase).toBe('hidden');
});

test('starts a new drawing when loading resumes during the exit', () => {
  const loading = createAppLoading();
  loading.hold()();
  vi.advanceTimersByTime(1000);
  const release = loading.hold();
  vi.advanceTimersByTime(1000);
  release();
  vi.advanceTimersByTime(100);
  expect(loading.getState().phase).toBe('leaving');

  loading.hold();
  expect(loading.getState()).toEqual({ phase: 'loading', wait: 3 });
  vi.advanceTimersByTime(LEAVE_MS * 2);
  expect(loading.getState().phase).toBe('loading');
});
