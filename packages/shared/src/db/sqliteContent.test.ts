import { beforeEach, expect, test, vi } from 'vitest';

import type { BinaryStorageValue } from './getStorageMethods/types';

const values = vi.hoisted(() => new Map<string, BinaryStorageValue>());
const save = vi.hoisted(() =>
  vi.fn(async (key: string, value: BinaryStorageValue) => {
    values.set(key, value);
  })
);
vi.mock('./getStorageMethods', () => ({
  getStorageMethods: () => ({
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  }),
  largeBinaryStorage: {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: save,
    removeItem: async (key: string) => {
      values.delete(key);
    },
  },
}));

import { sqliteContent } from './keyValue';
import { clearSessionStorageItems } from './storageItem';

const bytes = [0x53, 0x51, 0x4c, 0x00, 0x80, 0xff];

beforeEach(async () => {
  await sqliteContent.resetValue();
  save.mockClear();
});

test('loads a snapshot saved in the legacy string format', async () => {
  values.set('sqliteContent', String.fromCharCode(...bytes));
  expect(await sqliteContent.getValue()).toEqual(new Uint8Array(bytes).buffer);
});

test('treats the legacy reset value as no snapshot', async () => {
  values.set('sqliteContent', '');
  expect(await sqliteContent.getValue()).toBeNull();
});

test('round-trips a Blob snapshot and clears it on logout', async () => {
  const snapshot = new Blob([new Uint8Array(bytes)]);
  await sqliteContent.setValue(snapshot);
  expect(values.get('sqliteContent')).toBe(snapshot);
  expect(await sqliteContent.getValue()).toEqual(new Uint8Array(bytes).buffer);

  await clearSessionStorageItems();
  expect(await sqliteContent.getValue()).toBeNull();
});

test('a store rejecting files uses bytes for this and subsequent saves', async () => {
  const snapshot = new Blob([new Uint8Array(bytes)]);
  save.mockRejectedValueOnce(
    new DOMException('Blob/File data', 'UnknownError')
  );
  await sqliteContent.setValue(snapshot);
  expect(await sqliteContent.getValue()).toEqual(new Uint8Array(bytes).buffer);
  await sqliteContent.setValue(snapshot);
  expect(save).toHaveBeenCalledTimes(3);
  expect(values.get('sqliteContent')).toBeInstanceOf(ArrayBuffer);
});

test('logout during a file conversion cannot restore the old snapshot', async () => {
  const snapshot = new Blob(['cache']);
  save.mockRejectedValueOnce(
    new DOMException('Blob/File data', 'UnknownError')
  );
  vi.spyOn(snapshot, 'arrayBuffer').mockImplementation(async () => {
    await clearSessionStorageItems();
    return new ArrayBuffer(5);
  });
  await sqliteContent.setValue(snapshot);
  expect(await sqliteContent.getValue()).toBeNull();
});

test('a quota error reaches the caller without retrying the same bytes', async () => {
  const error = new DOMException('Full', 'QuotaExceededError');
  save.mockRejectedValueOnce(error);
  await expect(sqliteContent.setValue(new Blob(['cache']))).rejects.toBe(error);
  expect(save).toHaveBeenCalledOnce();
});
