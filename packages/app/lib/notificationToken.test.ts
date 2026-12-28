import { createDeferred } from '@tloncorp/shared/utils/deferred';
import { expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getDevicePushTokenAsync: vi.fn(),
  unregisterForNotificationsAsync: vi.fn(),
  trackError: vi.fn(),
}));

vi.mock('@tloncorp/shared', () => ({
  AnalyticsEvent: { ErrorNotificationService: 'Notification service error' },
  createDevLogger: () => ({
    debug: vi.fn(),
    trackEvent: vi.fn(),
    trackError: mocks.trackError,
  }),
}));
vi.mock('@tloncorp/shared/db', () => ({}));
vi.mock('@tloncorp/shared/store', () => ({}));
vi.mock('@tloncorp/shared/domain', () => ({ getConstants: () => ({}) }));
vi.mock('expo-device', () => ({}));
vi.mock('expo-notifications', () => ({
  ...mocks,
  getPermissionsAsync: async () => ({ status: 'granted' }),
}));
vi.mock('../hooks/useAppStatusChange', () => ({ AppStatus: {} }));
vi.mock('./notificationsApi', () => ({}));

import {
  requestNotificationToken,
  unregisterNotificationToken,
} from './notifications';

test('drops a late token and waits for this device to unregister before the next login', async () => {
  const oldToken = createDeferred<{ data: string }>();
  const reset = createDeferred<void>();
  mocks.getDevicePushTokenAsync
    .mockReturnValueOnce(oldToken.promise)
    .mockResolvedValueOnce({ data: 'new' });
  mocks.unregisterForNotificationsAsync.mockReturnValueOnce(reset.promise);

  const first = requestNotificationToken();
  await vi.waitFor(() =>
    expect(mocks.getDevicePushTokenAsync).toHaveBeenCalledOnce()
  );
  unregisterNotificationToken();
  const next = requestNotificationToken();
  // Expo shares pending token requests. Deletion must follow the old request.
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(mocks.unregisterForNotificationsAsync).not.toHaveBeenCalled();
  oldToken.resolve({ data: 'old' });
  expect(await first).toBeUndefined();
  await vi.waitFor(() =>
    expect(mocks.unregisterForNotificationsAsync).toHaveBeenCalledOnce()
  );
  expect(mocks.getDevicePushTokenAsync).toHaveBeenCalledOnce();
  reset.resolve();
  expect(await next).toBe('new');
});

test('reports a failed unregister and lets the next login register', async () => {
  const error = new Error('offline');
  mocks.unregisterForNotificationsAsync.mockRejectedValueOnce(error);
  mocks.getDevicePushTokenAsync.mockResolvedValueOnce({ data: 'next' });
  unregisterNotificationToken();
  expect(await requestNotificationToken()).toBe('next');
  expect(mocks.trackError).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ error })
  );
});
