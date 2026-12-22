import { createTimeoutSignal } from '../lib/timeoutSignal';
import { type RequestJsonOptions, TimeoutError } from './urbit';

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

function toAbortError(reason: unknown): unknown {
  if (reason !== undefined) {
    return reason;
  }
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

export interface VenterActionTransport<TOk = null> {
  (
    body: { action: unknown; requestId: string },
    options: RequestJsonOptions
  ): Promise<VenterResponse<TOk>>;
}

export interface VenterPollTransport<TOk = null> {
  (options: RequestJsonOptions): Promise<VenterResponse<TOk>>;
}

/**
 * Execute a venter action with a bounded client deadline and direct caller
 * AbortSignal racing, delegating the actual HTTP POST to a registry-backed
 * transport.
 */
export async function executeVenterAction<TAction, TOk = null>(
  agent: string,
  action: TAction,
  transport: VenterActionTransport<TOk>,
  options: SendVenterOptions = {}
): Promise<{ requestId: string; body: VenterResponseBody<TOk> }> {
  const requestId = options.requestId ?? mintRequestId();
  const timeoutMs = options.timeoutMs ?? DEFAULT_VENTER_TIMEOUT_MS;
  const callerSignal = options.requestOptions?.signal;

  if (callerSignal?.aborted) {
    throw toAbortError(callerSignal.reason);
  }

  const controller = new AbortController();
  let onCallerAbort: (() => void) | undefined;
  const callerAbortPromise = callerSignal
    ? new Promise<never>((_resolve, reject) => {
        onCallerAbort = () => {
          const reason = toAbortError(callerSignal.reason);
          controller.abort(reason);
          reject(reason);
        };
        callerSignal.addEventListener('abort', onCallerAbort, { once: true });
      })
    : undefined;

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

  let res: VenterResponse<TOk>;
  try {
    const requestPromise = transport(
      { action, requestId },
      {
        reauthStatuses: VENTER_AUTH_FAILURE_STATUSES,
        ...options.requestOptions,
        signal: controller.signal,
      }
    );
    // Prevent unhandled rejection if the underlying request rejects after a race winner settles.
    requestPromise.catch(() => {});

    const racers: Promise<VenterResponse<TOk>>[] = [
      requestPromise,
      timeoutPromise,
    ];
    if (callerAbortPromise) {
      racers.push(callerAbortPromise);
    }

    res = await Promise.race(racers);
  } catch (err) {
    if (timedOut && !(err instanceof TimeoutError)) {
      throw new TimeoutError({ timeoutDuration: timeoutMs });
    }
    throw err;
  } finally {
    deadline.removeEventListener('abort', onDeadline);
    deadline.cleanup();
    if (callerSignal && onCallerAbort) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }

  const body = res?.body;
  if (!body) {
    throw new Error(`%${agent} venter response missing body`);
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
 * Execute a venter status poll, delegating the HTTP GET to a registry-backed
 * transport.
 */
export async function executeVenterPoll<TOk = null>(
  agent: string,
  transport: VenterPollTransport<TOk>,
  requestId: string,
  options: PollVenterOptions = {}
): Promise<VenterResponseBody<TOk>> {
  const res = await transport({
    reauthStatuses: VENTER_AUTH_FAILURE_STATUSES,
    ...options.requestOptions,
  });
  const body = res?.body;
  if (!body) {
    throw new Error(`%${agent} venter status response missing body`);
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
