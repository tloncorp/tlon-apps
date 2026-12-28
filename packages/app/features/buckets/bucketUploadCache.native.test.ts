import { getInfoAsync, deleteAsync } from 'expo-file-system/legacy';
import { expect, test, vi } from 'vitest';

import {
  pickerCachePath,
  restorePickerFile,
  removePickerFile,
} from './bucketUploadCache.native';

vi.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///app/cache/',
  getInfoAsync: vi.fn(),
  deleteAsync: vi.fn(),
}));

test('only restores a picker copy of the expected size', async () => {
  const uri = 'file:///app/cache/DocumentPicker/abc-123.txt';
  const path = pickerCachePath(uri);
  expect(path).toBe('DocumentPicker/abc-123.txt');
  vi.mocked(getInfoAsync)
    .mockResolvedValueOnce({ exists: false, uri, isDirectory: false })
    .mockResolvedValue({
      exists: true,
      size: 5,
      isDirectory: false,
      uri,
      modificationTime: 1,
    });
  expect(await restorePickerFile(path, 5)).toBeUndefined();
  expect(await restorePickerFile(path, 6)).toBeUndefined();
  expect(await restorePickerFile(path, 5)).toBe(uri);
});

test('deletion stays within the two picker cache directories', async () => {
  for (const uri of [
    'file:///photos/a.jpg',
    'content://photos/a',
    'file:///app/cache/private.txt',
    'file:///app/cache/ImagePicker/../private.txt',
  ]) {
    expect(pickerCachePath(uri)).toBeUndefined();
    await removePickerFile(uri);
  }
  await removePickerFile('DocumentPicker/../private.txt');
  expect(deleteAsync).not.toHaveBeenCalled();
  await removePickerFile('ImagePicker/abc-123.jpg');
  expect(deleteAsync).toHaveBeenCalledWith(
    'file:///app/cache/ImagePicker/abc-123.jpg',
    { idempotent: true }
  );
});
