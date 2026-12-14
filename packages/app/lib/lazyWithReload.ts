import { type ComponentType, lazy } from 'react';

export class DeferredImportError extends Error {}

// A rejected lazy component stays rejected across React remounts. The root
// boundary can fetch the current bundle on the user's next retry.
export function lazyWithReload<T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await load();
    } catch (cause) {
      throw new DeferredImportError('Could not load a deferred component', {
        cause,
      });
    }
  });
}
