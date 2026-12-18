import { createWriteConfirmationEval } from '@tloncorp/api/dev/writeConfirmationEval';
import { Urbit } from '@tloncorp/api/http-api/Urbit';

export async function startWriteEval(
  transport: 'sse' | 'websocket' | 'http',
  channelId: string
) {
  return createWriteConfirmationEval(new Urbit(''), transport, channelId);
}
