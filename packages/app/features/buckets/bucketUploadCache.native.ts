import * as FileSystem from 'expo-file-system/legacy';

// Both Expo pickers generate unique paths under their own cache directory.
// Never persist or delete a provider URI, the user's original, or another
// cache file. The app container itself can move between launches.
const pickerCopy = /^(DocumentPicker|ImagePicker)\/[\w-]+(?:\.[\w-]*)?$/;

export function pickerCachePath(uri?: string) {
  const root = FileSystem.cacheDirectory;
  if (!root || !uri?.startsWith(root)) return;
  const path = uri.slice(root.length);
  return pickerCopy.test(path) ? path : undefined;
}

function cacheFile(path?: string) {
  if (path && FileSystem.cacheDirectory && pickerCopy.test(path)) {
    return FileSystem.cacheDirectory + path;
  }
}

export async function restorePickerFile(
  path: string | undefined,
  size: number
) {
  const uri = cacheFile(path);
  if (!uri) return;
  const info = await FileSystem.getInfoAsync(uri);
  if (info.exists && !info.isDirectory && info.size === size) return uri;
}

export async function removePickerFile(path?: string) {
  const uri = cacheFile(path);
  if (uri) await FileSystem.deleteAsync(uri, { idempotent: true });
}
