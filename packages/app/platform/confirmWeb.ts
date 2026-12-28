import { invoke, isTauri } from '@tauri-apps/api/core';
import { createDevLogger } from '@tloncorp/shared/debug';

const logger = createDevLogger('confirmWeb', false);

// WKWebView doesn't present window.confirm. Keep browser confirmation
// synchronous and wait for the native dialog before running a desktop action.
export function confirmWeb(
  message: string,
  action: () => void | Promise<void>
) {
  if (!isTauri()) {
    if (window.confirm(message)) return action();
    return;
  }

  return invoke<boolean>('confirm_dialog', { message }).then(
    (confirmed) => {
      if (confirmed) return action();
    },
    (error) =>
      logger.trackError('Failed to open confirmation dialog', { error })
  );
}
