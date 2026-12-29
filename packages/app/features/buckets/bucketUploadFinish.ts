import {
  BadResponseError,
  BucketsActionFailed,
  type BucketsFlag,
  sendBucketsAction,
} from '@tloncorp/api';

/**
 * The error a row carries when its bytes are up but the answer to
 * finish-upload never arrived. The host may have published the file, so the
 * row says so rather than claiming the upload failed.
 */
export const FINISH_UNCONFIRMED =
  'Uploaded, but the host has not confirmed it yet';

/**
 * A classified refusal ends this request. It does not prove that a
 * previous finish failed: a completed session is no longer pending.
 */
export function isFinishRefusal(cause: unknown) {
  return cause instanceof BucketsActionFailed && cause.type !== 'unknown';
}

// Both begin and finish can re-ask once after losing a response. Typed
// answers would just replay. Leave auth failures and host delays alone.
export function canRepeatUploadRequest(cause: unknown) {
  if (cause instanceof BucketsActionFailed) return false;
  if (cause instanceof BadResponseError && cause.retryAfterMs) return false;
  if (cause instanceof BadResponseError || cause instanceof Response) {
    return cause.status === 0 || cause.status === 408 || cause.status >= 500;
  }
  return true;
}

/**
 * Send finish-upload, and re-ask once under the same request id if the
 * answer is lost -- as begin-upload does.
 *
 * The host replays a settled id and holds a repeat of an in-flight one open
 * for the same answer, so the re-ask cannot publish twice. A typed answer is
 * not re-asked: under the same id the host would only replay it. Anything
 * still unresolved after that is left to the row, and to Retry.
 */
export async function finishUpload(
  flag: BucketsFlag,
  sessionId: string,
  requestId: string,
  send: typeof sendBucketsAction = sendBucketsAction
): Promise<void> {
  const finish = () =>
    send({ type: 'finish-upload', flag, sessionId }, requestId);
  await finish().catch((cause) => {
    if (!canRepeatUploadRequest(cause)) throw cause;
    return finish();
  });
}
