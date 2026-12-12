import { createDevLogger } from '@tloncorp/shared';
import { getConstants } from '@tloncorp/shared/domain';
import { getShipUrl } from '@tloncorp/shared/logic';
import { Platform } from 'react-native';

const logger = createDevLogger('loginConnection', false);

// Open the HTTPS connection while the password form or node check is active.
// These public reads never authenticate, and login never waits for them.
export function warmLoginConnection(nodeId?: string) {
  if (Platform.OS !== 'android') return;
  const url = nodeId
    ? `${getShipUrl(nodeId)}/~/name`
    : `${getConstants().API_URL}/health`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  void fetch(url, {
    credentials: 'omit',
    redirect: 'manual',
    signal: controller.signal,
  })
    .then((response) => response.text())
    .catch(() => {
      if (!controller.signal.aborted) logger.crumb('Login preconnect failed');
    })
    .finally(() => clearTimeout(timeout));

  return () => controller.abort();
}
