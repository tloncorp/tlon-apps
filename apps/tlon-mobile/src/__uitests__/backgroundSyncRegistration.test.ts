import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import * as BackgroundTask from 'expo-background-task';
import { Platform } from 'react-native';

import { registerBackgroundSyncTask } from '../lib/backgroundSync';

jest.mock('@tloncorp/app/hooks/useConfigureUrbitClient', () => ({}));
jest.mock('@tloncorp/app/lib/nativeDb', () => ({}));
jest.mock('@tloncorp/app/lib/notifications', () => ({}));
jest.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackEvent: jest.fn(), trackError: jest.fn() }),
}));
jest.mock('@tloncorp/shared/db', () => ({}));
jest.mock('expo-background-fetch', () => ({}));
jest.mock('expo-background-task', () => ({
  registerTaskAsync: jest.fn(async () => {}),
  unregisterTaskAsync: jest.fn(async () => {}),
}));
jest.mock('expo-task-manager', () => ({
  getRegisteredTasksAsync: jest.fn(async () => []),
  isTaskRegisteredAsync: jest.fn(async () => false),
}));
jest.mock('../lib/hostingAuth', () => ({}));

const globals = globalThis as unknown as { __DEV__: boolean };
const originalOS = Platform.OS;
const originalDev = globals.__DEV__;

beforeEach(() => {
  jest.clearAllMocks();
});
afterEach(() => {
  Platform.OS = originalOS;
  globals.__DEV__ = originalDev;
});

it.each([
  { os: 'android', dev: true, registers: false },
  { os: 'android', dev: false, registers: true },
  { os: 'ios', dev: true, registers: true },
] as const)('os $os, dev $dev: registers $registers', async (c) => {
  Platform.OS = c.os;
  globals.__DEV__ = c.dev;
  await registerBackgroundSyncTask();
  expect(BackgroundTask.registerTaskAsync).toHaveBeenCalledTimes(
    c.registers ? 1 : 0
  );
  // An earlier development build may have registered it.
  expect(BackgroundTask.unregisterTaskAsync).toHaveBeenCalledTimes(
    c.registers ? 0 : 1
  );
});
