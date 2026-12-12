import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';

import { warmLoginConnection } from '../lib/warmLoginConnection';

jest.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ crumb: jest.fn() }),
}));
jest.mock('@tloncorp/shared/domain', () => ({
  getConstants: () => ({ API_URL: 'https://hosting.test' }),
}));
jest.mock('@tloncorp/shared/logic', () => ({
  getShipUrl: (id: string) => `https://${id}.test`,
}));

const originalOS = Platform.OS;
beforeEach(() => {
  jest.useFakeTimers();
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: 'android',
  });
});
afterEach(() => {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: originalOS,
  });
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('only warms the public endpoints without credentials or redirects', () => {
  const send = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() => new Promise<Response>(() => {}));
  const leave = warmLoginConnection();
  warmLoginConnection('zod');
  expect(send.mock.calls.map(([url]) => url)).toEqual([
    'https://hosting.test/health',
    'https://zod.test/~/name',
  ]);
  for (const [, init] of send.mock.calls) {
    expect(init).toEqual({
      credentials: 'omit',
      redirect: 'manual',
      signal: expect.anything(),
    });
  }
  leave?.();
  expect(send.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(send.mock.calls[1][1]?.signal?.aborted).toBe(false);
  jest.advanceTimersByTime(3000);
  expect(send.mock.calls[1][1]?.signal?.aborted).toBe(true);
});

it('keeps the existing iOS login path', () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
  const send = jest.spyOn(globalThis, 'fetch');
  warmLoginConnection();
  warmLoginConnection('zod');
  expect(send).not.toHaveBeenCalled();
});
