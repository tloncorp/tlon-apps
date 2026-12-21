import { createTimeoutSignal } from '../lib/timeoutSignal';
import { requestJson, type RequestJsonOptions, TimeoutError } from './urbit';

/**
 * Default client-side HTTP deadline for venter writes (matches the 30s
 * acknowledgment deadline on legacy channel pokes and sits safely above the
 * 15s desk soft timeout).
 */
export const DEFAULT_VENTER_TIMEOUT_MS = 30_000;

/**
 * HTTP venter endpoints return 401 on an unauthenticated request, while
 * requestJson only reauths on 403 by default. Passing both ensures an expired
 * Eyre cookie triggers one reauth instead of failing outright.
 */
export const VENTER_AUTH_FAILURE_STATUSES: readonly number[] = [401, 403];

export type VenterActionError =
  | 'not-authorized'
  | 'not-found'
  | 'invalid-input'
  | 'conflict'
  | 'request-too-large'
  | 'timeout'
  | 'unknown';

export type VenterPokeStatus = 'sending' | 'acked' | 'nacked';

export type VenterResponseBody<TOk = null> =
  | { ok: TOk }
  | { pending: VenterPokeStatus }
  | { error: { type: VenterActionError; message: string } };

export interface VenterResponse<TOk = null> {
  id: string;
  body: VenterResponseBody<TOk>;
}

/**
 * A typed refusal returned by a lib/venter-backed agent.
 */
export class VenterActionFailed extends Error {
  constructor(
    public readonly type: VenterActionError,
    message: string,
    public readonly requestId?: string
  ) {
    super(message);
    this.name = 'VenterActionFailed';
  }
}

const UV_DIGITS = '0123456789abcdefghijklmnopqrstuv';

/**
 * Mint a canonical Urbit @uv request id (0v + five 5-digit base-32 groups,
 * never starting with a leading zero so +slav %uv always accepts it).
 */
export function mintRequestId(): string {
  const bytes = new Uint8Array(25);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const digits = Array.from(bytes, (byte) => UV_DIGITS[byte & 31]);
  if (digits[0] === '0') digits[0] = '1';
  const groups: string[] = [];
  for (let i = 0; i < digits.length; i += 5) {
    groups.push(digits.slice(i, i + 5).join(''));
  }
  return `0v${groups.join('.')}`;
}

export interface SendVenterOptions {
  requestId?: string;
  /** Client-side HTTP deadline in ms; defaults to DEFAULT_VENTER_TIMEOUT_MS (30s). */
  timeoutMs?: number;
  requestOptions?: RequestJsonOptions;
}

export interface PollVenterOptions {
  throwOnError?: boolean;
  requestOptions?: RequestJsonOptions;
}

interface VenterHttpTarget {
  readonly agent: string;
  readonly path: string;
}

/**
 * Submit a venter action over HTTP POST and wait for its terminal answer.
 *
 * Passing a stable `requestId` makes retries idempotent: the agent rebinds an
 * in-flight request or answers from its settled cache without re-executing.
 */
export async function sendVenterAction<TAction, TOk = null>(
  entry: VenterHttpTarget,
  action: TAction,
  options: SendVenterOptions = {}
): Promise<{ requestId: string; body: VenterResponseBody<TOk> }> {
  const requestId = options.requestId ?? mintRequestId();
  const timeoutMs = options.timeoutMs ?? DEFAULT_VENTER_TIMEOUT_MS;
  const callerSignal = options.requestOptions?.signal;

  const controller = new AbortController();
  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason);
  };
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  let timedOut = false;
  const deadline = createTimeoutSignal(timeoutMs);
  let onDeadline!: () => void;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    onDeadline = () => {
      timedOut = true;
      const err = new TimeoutError({ timeoutDuration: timeoutMs });
      controller.abort(err);
      reject(err);
    };
  });
  deadline.addEventListener('abort', onDeadline, { once: true });

  const requestPromise = requestJson<VenterResponse<TOk>>(
    entry.path,
    'POST',
    { action, requestId },
    {
      reauthStatuses: VENTER_AUTH_FAILURE_STATUSES,
      ...options.requestOptions,
      signal: controller.signal,
    }
  );
  // Prevent unhandled rejection if the underlying request rejects after timeoutPromise wins.
  requestPromise.catch(() => {});

  let res: VenterResponse<TOk>;
  try {
    res = await Promise.race([requestPromise, timeoutPromise]);
  } catch (err) {
    if (timedOut && !(err instanceof TimeoutError)) {
      throw new TimeoutError({ timeoutDuration: timeoutMs });
    }
    throw err;
  } finally {
    deadline.removeEventListener('abort', onDeadline);
    deadline.cleanup();
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }

  const body = res?.body;
  if (!body) {
    throw new Error(`%${entry.agent} venter response missing body`);
  }
  if ('error' in body) {
    throw new VenterActionFailed(
      body.error.type,
      body.error.message,
      requestId
    );
  }
  return { requestId, body };
}

/**
 * Poll GET /<mount>/request/<requestId> to recover the state of an earlier
 * venter action (e.g. after a dropped HTTP POST or timeout).
 */
export async function pollVenterRequest<TOk = null>(
  entry: VenterHttpTarget,
  requestId: string,
  options: PollVenterOptions = {}
): Promise<VenterResponseBody<TOk>> {
  const path = entry.path.replace('{requestId}', encodeURIComponent(requestId));
  const res = await requestJson<VenterResponse<TOk>>(path, 'GET', undefined, {
    reauthStatuses: VENTER_AUTH_FAILURE_STATUSES,
    ...options.requestOptions,
  });
  const body = res?.body;
  if (!body) {
    throw new Error(`%${entry.agent} venter status response missing body`);
  }
  if (options.throwOnError && 'error' in body) {
    throw new VenterActionFailed(
      body.error.type,
      body.error.message,
      requestId
    );
  }
  return body;
}
