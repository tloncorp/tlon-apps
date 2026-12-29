// Browser File handles and object URLs belong to the document that picked them.
export function pickerCachePath(_uri?: string): string | undefined {
  return undefined;
}

export async function restorePickerFile(
  _path: string | undefined,
  _size: number
): Promise<string | undefined> {
  return undefined;
}

export async function removePickerFile(_path?: string) {}
