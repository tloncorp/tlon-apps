import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { LEAVE_MS, createAppLoading } from './appLoading';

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

  expect(loading.getState()).toMatchObject({ phase: 'loading', wait: 1 });

  releaseSecond();
  vi.advanceTimersByTime(100);
  expect(loading.getState()).toMatchObject({ phase: 'leaving', wait: 1 });
  vi.advanceTimersByTime(LEAVE_MS);
  expect(loading.getState().phase).toBe('hidden');
});

test('waits for the last of two overlapping loading screens', () => {
  const loading = createAppLoading();
  const releaseOuter = loading.hold();
  const releaseInner = loading.hold();
  releaseOuter();
  vi.advanceTimersByTime(1000);
  expect(loading.getState().phase).toBe('loading');

  releaseInner();
  vi.advanceTimersByTime(100);
  expect(loading.getState().phase).toBe('leaving');
});

test('starts a new wait when loading resumes during the exit', () => {
  const loading = createAppLoading();
  loading.hold()();
  vi.advanceTimersByTime(100);
  expect(loading.getState().phase).toBe('leaving');

  loading.hold();
  expect(loading.getState()).toMatchObject({ phase: 'loading', wait: 2 });
  vi.advanceTimersByTime(LEAVE_MS * 2);
  expect(loading.getState().phase).toBe('loading');
});

test('keeps the flower only while a screen that has it is mounted', () => {
  const loading = createAppLoading();
  const release = loading.hold();
  const leaveWelcome = loading.keepFlower();
  release();
  vi.advanceTimersByTime(100);
  expect(loading.getState().keepsFlower).toBe(true);

  const releaseNext = loading.hold();
  leaveWelcome();
  releaseNext();
  vi.advanceTimersByTime(100);
  expect(loading.getState().keepsFlower).toBe(false);
});
