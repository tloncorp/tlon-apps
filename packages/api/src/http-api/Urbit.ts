import { parse } from '@urbit/aura';
import { Atom, Cell, Noun, dejs } from '@urbit/nockjs';

import { EventEmitter } from '../lib/EventEmitter';
import { createDevLogger } from '../lib/logger';
import { createTimeoutSignal } from '../lib/timeoutSignal';
import { desig, preSig } from '../lib/urbit';
import { UrbitHttpApiEventMap, UrbitHttpApiEventType } from './events';
import { EventSourceMessage, fetchEventSource } from './fetch-event-source';
import { jamToUw } from './nounEncoding';
import {
  Ack,
  AuthError,
  ChannelPutError,
  AuthenticationInterface,
  ChannelUrlTransformer,
  FatalError,
  Message,
  NounPokeInterface,
  PokeAckTimeoutError,
  PokeHandlers,
  PokeInterface,
  ReapError,
  SSEBadResponseError,
  SSEOptions,
  Scry,
  SubscriptionRequestInterface,
  Thread,
  headers,
} from './types';
import { hexString, unpackJamBytes } from './utils';

const logger = createDevLogger('UrbitHttpApi', false);
const DEFAULT_POKE_ACK_TIMEOUT = 30000;
const SPIN_RESPONSE_TIMEOUT_MS = 25000;
const isBrowser =
  typeof window !== 'undefined' && typeof window.document !== 'undefined';

function isPokeBodyTooLarge(body: string) {
  return body.length > 512 * 1024;
}

/**
 * A thread response began, but its successful response body could not be read.
 * Consumers may safely treat this as a lost response only because the server
 * has already sent the response headers.
 */
export class ThreadResponseBodyError extends Error {
  readonly responseHeadersReceived = true;

  constructor(cause: unknown) {
    super('Thread response body could not be read', { cause });
    this.name = 'ThreadResponseBodyError';
  }
}

/**
 * Settles once the subscription that replaces an ended one has been accepted,
 * with what closes it, or rejects when its request fails. Handed to the ended
 * one's `quit`, which runs before the replacement is sent; it never rejects
 * unhandled.
 */
function replacementLanding() {
  let resolve!: (close: () => Promise<void>) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<() => Promise<void>>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  promise.catch(() => {});
  return { promise, resolve, reject };
}

type PendingReplay = {
  landing: ReturnType<typeof replacementLanding>;
  resolve: (id: number) => void;
  reject: (error: unknown) => void;
  promise: Promise<number>;
};

function createPendingReplay(
  landing: ReturnType<typeof replacementLanding>
): PendingReplay {
  let resolve!: (id: number) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<number>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  promise.catch(() => {});
  return { landing, resolve, reject, promise };
}

export class SpinAbortedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpinAbortedError';
  }
}

export class SpinClosedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpinClosedError';
  }
}

//TODO  move into nockjs utils
function isNoun(a: any): a is Noun {
  return a instanceof Atom || a instanceof Cell;
}

/**
 * A class for interacting with an urbit ship, given its URL and code
 */
export class Urbit {
  /**
   * Event emitter for debugging, see events.ts for full list of events
   */
  private emitter = new EventEmitter<UrbitHttpApiEventMap>();

  /**
   * UID will be used for the channel: The current unix time plus a random hex string
   */
  private uid: string = `${Math.floor(Date.now() / 1000)}-${hexString(6)}`;

  /**
   * lastEventId is an auto-updated index of which events have been *sent* over this channel.
   * lastHeardEventId is the latest event we have heard back about.
   * lastAcknowledgedEventId is the latest event we have sent an ack for.
   */
  private lastEventId: number = 0;
  private lastHeardEventId: number = -1;
  private lastAcknowledgedEventId: number = -1;

  /**
   * SSE Client is null for now; we don't want to start polling until it the channel exists
   */
  private sseClientInitialized: boolean = false;
  private openingPut?: Promise<void>;

  /**
   * Cookie gets set when we log in.
   */
  cookie?: string;

  /**
   * A registry of requestId to successFunc/failureFunc
   *
   * These functions are registered during a +poke and are executed
   * in the onServerEvent()/onServerError() callbacks. Only one of
   * the functions will be called, and the outstanding poke will be
   * removed after calling the success or failure function.
   */

  private outstandingPokes: Map<number, PokeHandlers> = new Map();

  /**
   * A registry of requestId to subscription functions.
   *
   * These functions are registered during a +subscribe and are
   * executed in the onServerEvent()/onServerError() callbacks. The
   * event function will be called whenever a new piece of data on this
   * subscription is available, which may be 0, 1, or many times. The
   * disconnect function may be called exactly once.
   */
  private outstandingSubscriptions: Map<number, SubscriptionRequestInterface> =
    new Map();

  /**
   * Our abort controller, used to close the connection
   */
  private channelAbort = new AbortController();

  /**
   * Abort controller for the event source alone, so a channel rotation can
   * drop the old stream's reconnect loop without cancelling PUTs in flight
   */
  private sseAbort = new AbortController();

  /**
   * Subscriptions replayed onto a new channel by +seamlessReset, keyed by the
   * entry they replaced. A subscribe whose PUT was still in flight during the
   * rotation resolves to its replacement instead of failing.
   */
  private replayedSubscriptions = new WeakMap<
    SubscriptionRequestInterface,
    Promise<number>
  >();

  /**
   * Subscriptions from a +seamlessReset whose replay PUT failed and is waiting
   * on a backoff timer. Tracked here (only while not in outstandingSubscriptions)
   * so a later +seamlessReset carries them onto the new channel instead of
   * dropping them, and +reset/+delete cancels them cleanly.
   */
  private pendingReplays: Map<SubscriptionRequestInterface, PendingReplay> =
    new Map();

  /**
   * Identity of the ship we're connected to
   */
  nodeId?: string | null;

  /**
   * Our identity, with which we are authenticated into the ship
   */
  our?: string | null;

  /**
   * If verbose, logs output eagerly.
   */
  verbose?: boolean;

  /**
   * number of consecutive errors in connecting to the eventsource
   */
  private errorCount = 0;

  /**
   * Custom fetch implementation to use.
   */
  // A bare call signature, so the class also checks under runtimes whose
  // global fetch carries extra properties (bun's adds `preconnect`).
  fetchFn: (...args: Parameters<typeof fetch>) => Promise<Response> = (
    ...args
  ) => fetch(...args);

  /**
   * Whether anything has been sent over the current channel id yet. Once true,
   * the ship has a channel bound to whatever identity we had at the time.
   */
  get channelOpened(): boolean {
    return this.lastEventId > 0;
  }

  /**
   * The current channel id. Changes on every reset, so a caller can tell
   * whether the channel it sent on is still the live one.
   */
  get channelId(): string {
    return this.uid;
  }

  /** This is basic interpolation to get the channel URL of an instantiated Urbit connection. */
  private get channelUrl(): string {
    return `${this.url}/~/channel/${this.uid}`;
  }

  /**
   * The url to PUT this batch of messages to. Every channel PUT goes through
   * here so a caller-supplied transformer sees all of them.
   */
  private channelPutUrl(messages: readonly (Message | Ack)[]): string {
    return this.channelUrlTransformer(this.channelUrl, messages);
  }

  private get fetchOptions(): any {
    const headers: headers = {
      'Content-Type': 'application/json',
    };

    if (!isBrowser && this.cookie) {
      headers['Cookie'] = this.cookie;
    }

    return {
      credentials: isBrowser ? 'include' : undefined,
      accept: '*',
      headers,
    };
  }

  private fetchOptionsNoun(
    method: 'PUT' | 'GET' = 'PUT',
    mode: 'noun' | 'json' = 'noun'
  ): any {
    let type;
    switch (mode) {
      case 'noun':
        type = 'application/x-urb-jam';
        break;
      case 'json':
        type = 'application/json';
        break;
    }
    const headers: Record<string, string | undefined> = {};
    switch (method) {
      case 'PUT':
        headers['Content-Type'] = type;
        headers['Accept'] = type;
        break;
      case 'GET':
        headers['X-Channel-Format'] = type;
        break;
    }
    if (!isBrowser) {
      headers.Cookie = this.cookie;
    }
    return {
      credentials: 'include',
      accept: '*',
      headers,
    };
  }

  /**
   * Constructs a new Urbit connection.
   *
   * @param url  The URL (with protocol and port) of the ship to be accessed. If
   * the airlock is running in a webpage served by the ship, this should just
   * be the empty string.
   * @param code The access code for the ship at that address
   * @param channelUrlTransformer Rewrites the url of each channel PUT
   */
  constructor(
    public url: string,
    public code?: string,
    public desk?: string,
    fetchFn?: typeof fetch,
    private channelUrlTransformer: ChannelUrlTransformer = (channelUrl) =>
      channelUrl
  ) {
    // There is deliberately no unload teardown here. A
    // `beforeunload` -> `this.delete` listener used to be registered, but
    // `delete` is a prototype method, so it ran with `this` bound to `window`,
    // threw on `this.channelAbort`, and — being async — surfaced that as an
    // unhandled rejection on every page close. It never deleted a channel, so
    // dropping it changes no behavior; it only stops the rejection.
    //
    // Restoring the teardown takes more than fixing the binding: the listener
    // must be stored and detached when a client is discarded, or every retired
    // client stays rooted and each unload beacons all of them; and it must run
    // on `pagehide` rather than `beforeunload`, since another handler can
    // cancel the navigation after we have aborted the SSE and deleted the
    // channel, and `delete()` leaves `sseClientInitialized` true so the stream
    // never reopens. Tracked separately.
    if (fetchFn) {
      this.fetchFn = fetchFn;
    }
    return this;
  }

  /**
   * All-in-one hook-me-up.
   *
   * Given a ship, url, and code, this returns an airlock connection
   * that is ready to go. It `|hi`s itself to create the channel,
   * then opens the channel via EventSource.
   *
   */
  //TODO  rename this to connect() and only do constructor & event source setup.
  //      that way it can be used with the assumption that you're already
  //      authenticated.
  static async authenticate({
    ship,
    url,
    code,
    verbose = false,
  }: AuthenticationInterface) {
    const airlock = new Urbit(
      url.startsWith('http') ? url : `http://${url}`,
      code
    );
    airlock.verbose = verbose;
    // callers pass a bare name (see onArvoNetwork), but the first channel PUT
    // compares nodeId against the sigiled name from /~/name.
    airlock.nodeId = preSig(ship);
    await airlock.connect();
    await airlock.poke({
      app: 'hood',
      mark: 'helm-hi',
      json: 'opening airlock',
    });
    await airlock.eventSource();
    return airlock;
  }

  private emit<T extends UrbitHttpApiEventType>(
    event: T,
    ...data: Parameters<UrbitHttpApiEventMap[T]>
  ) {
    this.emitter.emit(event, ...data);
  }

  on<T extends keyof UrbitHttpApiEventMap>(
    event: T,
    callback: UrbitHttpApiEventMap[T]
  ): void {
    this.emitter.on(event, callback);

    this.verbose && console.log(event, 'listening active');
    if (event === 'init') {
      this.emitter.emit('init', {
        uid: this.uid,
        subscriptions: [...this.outstandingSubscriptions.entries()].map(
          ([k, v]) => ({ id: k, app: v.app, path: v.path })
        ),
      });
    }
  }

  /**
   * Gets the name of the ship accessible at this.url and stores it to this.ship
   *
   */
  async getShipName(): Promise<void> {
    if (this.nodeId) {
      return Promise.resolve();
    }

    const nameResp = await this.fetchFn(`${this.url}/~/host`, {
      method: 'get',
      credentials: 'include',
    });
    const name = await nameResp.text();
    this.nodeId = name;
  }

  /**
   * Gets the name of the ship accessible at this.url and stores it to this.ship
   *
   */
  async getOurName(): Promise<void> {
    const headers: Record<string, string> = {};
    if (!isBrowser && this.cookie) {
      headers['Cookie'] = this.cookie;
    }
    const nameResp = await this.fetchFn(`${this.url}/~/name`, {
      method: 'get',
      credentials: 'include',
      headers,
    });
    const name = await nameResp.text();
    this.our = name;
  }

  /**
   * Connects to the Urbit ship. Nothing can be done until this is called.
   * That's why we roll it into this.authenticate
   * TODO  as of urbit/urbit#6561, this is no longer true, and we are able
   *       to interact with the ship using a guest identity.
   */
  //TODO  rename to authenticate() and call connect() at the end
  async connect(): Promise<void> {
    if (this.verbose) {
      console.log(
        `password=${this.code} `,
        isBrowser
          ? 'Connecting in browser context at ' + `${this.url}/~/login`
          : 'Connecting from node context'
      );
    }
    return this.fetchFn(`${this.url}/~/login`, {
      method: 'post',
      body: `password=${this.code}`,
      credentials: 'include',
    }).then(async (response: Response) => {
      if (this.verbose) {
        console.log('Received authentication response', response);
      }
      if (response.status < 200 || response.status >= 300) {
        throw new Error('Login failed with status ' + response.status);
      }
      const cookie = response.headers.get('set-cookie');
      if (!this.nodeId && cookie) {
        this.nodeId = new RegExp(/urbauth-(~[\w-]+)/).exec(cookie)?.[1];
      }
      if (!isBrowser) {
        // In the Node request path we reuse this value as a `Cookie` header.
        // `set-cookie` includes attributes like `Path` and `Max-Age`, but
        // subsequent `Cookie` headers should only send the `key=value` pair.
        this.cookie = cookie?.split(';')[0].trim() || undefined;
      }
      await this.getShipName();
      await this.getOurName();
    });
  }

  /**
   * Initializes the SSE pipe for the appropriate channel.
   */
  async eventSource(): Promise<void> {
    if (this.sseClientInitialized) {
      return Promise.resolve();
    }
    if (this.lastEventId === 0) {
      this.emit('status-update', { status: 'opening' });
      // Can't receive events until the channel is open,
      // so poke and open then
      await this.poke({
        app: 'hood',
        mark: 'helm-hi',
        json: 'Opening API channel',
      });
      return;
    }
    this.sseClientInitialized = true;
    const signal = this.sseAbort.signal;
    return new Promise((resolve, reject) => {
      const sseOptions: SSEOptions = {
        headers: {},
      };
      if (isBrowser) {
        sseOptions.withCredentials = true;
      }
      // a rotation that aborts this stream before it opens would otherwise
      // leave anyone awaiting the channel setup hanging; fetchEventSource
      // resolves on abort without calling any of the handlers below
      signal.addEventListener(
        'abort',
        () =>
          reject(new ReapError('Channel rotated before event source opened')),
        { once: true }
      );
      fetchEventSource(this.channelUrl, {
        ...this.fetchOptions,
        signal,
        reactNative: { textStreaming: true },
        openWhenHidden: true,
        responseTimeout: 25000,
        fetch: this.fetchFn,
        onopen: async (response, isReconnect) => {
          if (this.verbose) {
            console.log('Opened eventsource', response);
          }
          if (response.ok) {
            this.errorCount = 0;
            this.emit('status-update', {
              status: isReconnect ? 'reconnected' : 'active',
            });
            resolve();
            return; // everything's good
          } else {
            const err = new Error('failed to open eventsource');
            reject(err);
          }
        },
        onmessage: (event: EventSourceMessage) => {
          if (this.verbose) {
            console.log('Received SSE: ', event);
          }
          if (!event.id) return;
          const eventId = parseInt(event.id, 10);
          this.emit('fact', {
            id: eventId,
            data: event.data,
            time: Date.now(),
          });
          if (eventId <= this.lastHeardEventId) {
            if (this.verbose) {
              console.log('dropping old or out-of-order event', {
                eventId,
                lastHeard: this.lastHeardEventId,
              });
            }
            return;
          }
          this.lastHeardEventId = eventId;
          this.emit('id-update', { lastHeard: this.lastHeardEventId });
          if (eventId - this.lastAcknowledgedEventId > 20) {
            // Fire-and-forget: the next batch of events re-triggers the ack.
            // Catch so a failed channel PUT doesn't escape this void callback
            // as an unhandled rejection.
            this.ack(eventId).catch(() => {});
          }

          if (event.data && JSON.parse(event.data)) {
            const data: any = JSON.parse(event.data);

            if (this.verbose) {
              console.log(`received data`, data);
            }

            if (
              data.response === 'poke' &&
              this.outstandingPokes.has(data.id)
            ) {
              const funcs = this.outstandingPokes.get(data.id);
              if ('ok' in data && funcs) {
                funcs.onSuccess?.();
              } else if ('err' in data && funcs) {
                console.error(data.err);
                funcs.onError?.(data.err);
              } else {
                console.error('Invalid poke response', data);
              }
              this.outstandingPokes.delete(data.id);
            } else if (
              data.response === 'subscribe' &&
              this.outstandingSubscriptions.has(data.id)
            ) {
              const funcs = this.outstandingSubscriptions.get(data.id);
              if ('err' in data && funcs) {
                console.error(data.err);
                funcs.err?.(data.err, data.id);
                this.outstandingSubscriptions.delete(data.id);
              }
            } else if (
              data.response === 'diff' &&
              this.outstandingSubscriptions.has(data.id)
            ) {
              const funcs = this.outstandingSubscriptions.get(data.id);
              try {
                funcs?.event?.(data.json, data.mark ?? 'json', data.id);
              } catch (e) {
                console.error('Failed to call subscription event callback', e);
              }
            } else if (
              data.response === 'quit' &&
              this.outstandingSubscriptions.has(data.id)
            ) {
              const sub = this.outstandingSubscriptions.get(data.id);
              const landing = sub?.resubOnQuit ? replacementLanding() : null;
              sub?.quit?.(data, ...(landing ? [landing.promise] : []));
              this.outstandingSubscriptions.delete(data.id);
              this.emit('subscription', {
                id: data.id,
                status: 'close',
              });
              if (sub && landing) {
                // `subscribe` re-throws a failed PUT, and this callback
                // returns void — same hazard the replay path in
                // seamlessReset() already guards against.
                const replay = this.subscribe(sub);
                replay.then(
                  (id) => landing.resolve(this.closer(id, sub.event)),
                  landing.reject
                );
                replay.catch(() => {});
              }
            } else if (this.verbose) {
              console.log([...this.outstandingSubscriptions.keys()]);
              console.log('Unrecognized response', data);
            }
          }
        },
        onerror: (error) => {
          this.errorCount++;
          this.emit('error', {
            time: Date.now(),
            msg: JSON.stringify(error),
            error,
          });
          if (error instanceof ReapError) {
            this.emit('channel-reaped', { time: Date.now() });
            this.seamlessReset();
            return;
          }
          if (!(error instanceof FatalError)) {
            const context: any = {};
            const status =
              error instanceof SSEBadResponseError ? error.status : undefined;
            if (status === 500) {
              this.seamlessReset();
              return;
            }
            if (status !== undefined) context.requestStatus = status;
            context.message = error.message;
            this.emit('status-update', { status: 'reconnecting', context });
            const retryDelay = Math.min(
              5000,
              Math.pow(2, this.errorCount - 1) * 750
            );
            if (status !== 406) return retryDelay;

            // Eyre fixed this channel to another format. Replace it once
            // immediately, then back off if fresh channels also fail.
            if (signal.aborted) return;
            if (this.errorCount === 1) {
              this.seamlessReset();
              return;
            }
            const timer = setTimeout(() => this.seamlessReset(), retryDelay);
            signal.addEventListener('abort', () => clearTimeout(timer), {
              once: true,
            });
            return;
          }
          this.emit('status-update', { status: 'errored' });
          throw error;
        },
        onclose: () => {
          console.log('e');
          throw new Error('Ship unexpectedly closed the connection');
        },
      });
    });
  }

  private clearPendingReplays(error: unknown) {
    const pending = [...this.pendingReplays.values()];
    this.pendingReplays = new Map();
    pending.forEach((entry) => {
      entry.landing.reject(error);
      entry.reject(error);
    });
  }

  private replayBatchWithRetry(
    initialBatch: [SubscriptionRequestInterface, PendingReplay][],
    channelSignal: AbortSignal
  ) {
    let batch = initialBatch;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancelTimer = () => clearTimeout(timer);
    channelSignal.addEventListener('abort', cancelTimer, { once: true });

    const chainToReplay = (
      pending: PendingReplay,
      entry: SubscriptionRequestInterface,
      replay: Promise<number>
    ) => {
      replay.then(
        (id) => {
          pending.landing.resolve(this.closer(id, entry.event));
          pending.resolve(id);
        },
        (error) => {
          pending.landing.reject(error);
          pending.reject(error);
        }
      );
    };

    const run = () => {
      if (channelSignal.aborted || batch.length === 0) return;
      batch.forEach(([sub]) => this.pendingReplays.delete(sub));

      if (this.lastEventId === 0) {
        this.emit('status-update', { status: 'opening' });
      }

      const entries = batch.map(([sub, pending]) => {
        const { app, path, ship, resubOnQuit, err, event, quit } = {
          err: () => {},
          event: () => {},
          quit: () => {},
          resubOnQuit: true,
          ...sub,
          ship: desig(sub.ship ?? this.nodeId ?? ''),
        };
        const message: Message = {
          id: this.getEventId(),
          action: 'subscribe',
          ship,
          app,
          path,
        };
        const entry: SubscriptionRequestInterface = {
          app,
          path,
          resubOnQuit,
          err,
          event,
          quit,
        };
        this.outstandingSubscriptions.set(message.id, entry);
        this.emit('subscription', {
          id: message.id,
          app,
          path,
          status: 'open',
        });
        return { sub, pending, message, entry };
      });

      this.sendJSONtoChannel(...entries.map((e) => e.message)).then(
        () => {
          channelSignal.removeEventListener('abort', cancelTimer);
          entries.forEach(({ pending, message, entry }) => {
            const replay = this.replayedSubscriptions.get(entry);
            if (replay) {
              this.replayedSubscriptions.delete(entry);
              chainToReplay(pending, entry, replay);
              return;
            }
            pending.landing.resolve(this.closer(message.id, entry.event));
            pending.resolve(message.id);
          });
        },
        (error) => {
          const toRetry: [SubscriptionRequestInterface, PendingReplay][] = [];
          entries.forEach(({ sub, pending, message, entry }) => {
            const replay = this.replayedSubscriptions.get(entry);
            if (replay) {
              this.replayedSubscriptions.delete(entry);
              chainToReplay(pending, entry, replay);
              return;
            }
            const stillActive =
              this.outstandingSubscriptions.get(message.id) === entry;
            if (stillActive) {
              this.outstandingSubscriptions.delete(message.id);
              this.emit('subscription', { id: message.id, status: 'close' });
            }
            if (channelSignal.aborted || !stillActive) {
              pending.landing.reject(error);
              pending.reject(error);
              return;
            }
            toRetry.push([sub, pending]);
          });

          if (toRetry.length === 0) {
            channelSignal.removeEventListener('abort', cancelTimer);
            return;
          }

          batch = toRetry;
          attempt += 1;
          batch.forEach(([sub, pending]) =>
            this.pendingReplays.set(sub, pending)
          );

          const context: Record<string, unknown> = {
            message: error instanceof Error ? error.message : String(error),
          };
          if (error instanceof ChannelPutError) {
            context.requestStatus = error.status;
          }
          this.emit('error', {
            time: Date.now(),
            msg: JSON.stringify(error),
            error,
          });
          // Once the event stream is initialized (e.g. opened by a concurrent
          // request), it owns status-update transitions; a replay PUT retrying
          // must not downgrade a live stream to `reconnecting`.
          if (!this.sseClientInitialized) {
            this.emit('status-update', { status: 'reconnecting', context });
          }

          const retryDelay = Math.min(5000, Math.pow(2, attempt - 1) * 750);
          timer = setTimeout(run, retryDelay);
        }
      );
    };

    run();
  }

  /**
   * Reset airlock, abandoning current subscriptions and wiping state
   *
   */
  reset() {
    if (this.verbose) {
      console.log('resetting');
    }
    this.delete();
    this.uid = `${Math.floor(Date.now() / 1000)}-${hexString(6)}`;
    this.emit('reset', { uid: this.uid });
    this.lastEventId = 0;
    this.lastHeardEventId = -1;
    this.lastAcknowledgedEventId = -1;
    this.outstandingSubscriptions = new Map();
    this.outstandingPokes = new Map();
    this.sseClientInitialized = false;
  }

  seamlessReset() {
    // called if a channel was reaped by %eyre before we reconnected, or if
    // our session can no longer use it, so we have to make a new channel.
    // drop the old channel's event source first: its reconnect loop keeps
    // the old channel url and would otherwise retry it forever. PUTs still in
    // flight are left alone; they fail or succeed on their own and their
    // callers handle the rotation
    const carriedReplays = [...this.pendingReplays.entries()];
    this.pendingReplays = new Map();
    this.sseAbort.abort();
    this.sseAbort = new AbortController();
    const channelSignal = this.sseAbort.signal;
    this.openingPut = undefined;
    this.uid = `${Math.floor(Date.now() / 1000)}-${hexString(6)}`;
    this.emit('seamless-reset', { uid: this.uid });
    this.emit('status-update', { status: 'initial' });
    this.sseClientInitialized = false;
    this.lastEventId = 0;
    this.lastHeardEventId = -1;
    this.lastAcknowledgedEventId = -1;
    const oldSubs = [...this.outstandingSubscriptions.entries()];
    this.outstandingSubscriptions = new Map();

    const batch: [SubscriptionRequestInterface, PendingReplay][] = [
      ...carriedReplays,
    ];

    oldSubs.forEach(([id, sub]) => {
      const landing = sub.resubOnQuit ? replacementLanding() : null;
      sub.quit?.(
        {
          id,
          response: 'quit',
        },
        ...(landing ? [landing.promise] : [])
      );
      this.emit('subscription', {
        id,
        status: 'close',
      });

      if (landing) {
        const pending = createPendingReplay(landing);
        this.replayedSubscriptions.set(sub, pending.promise);
        batch.push([sub, pending]);
      }
    });

    if (batch.length > 0) {
      this.replayBatchWithRetry(batch, channelSignal);
    }

    this.outstandingPokes.forEach((poke) => {
      poke.onError?.(new ReapError('Channel was reaped'));
    });
    this.outstandingPokes = new Map();
  }

  /**
   * Autoincrements the next event ID for the appropriate channel.
   */
  private getEventId(): number {
    this.lastEventId += 1;
    this.emit('id-update', { current: this.lastEventId });
    return this.lastEventId;
  }

  /**
   * Acknowledges an event.
   *
   * @param eventId The event to acknowledge.
   */
  private async ack(eventId: number): Promise<number | void> {
    this.lastAcknowledgedEventId = eventId;
    this.emit('id-update', { lastAcknowledged: eventId });
    const message: Ack = {
      action: 'ack',
      'event-id': eventId,
    };
    await this.sendJSONtoChannel(message);
    return eventId;
  }

  //NOTE  the command is interpreted (through nockjs.dwim) as a noun, which
  //      should result in a noun nesting inside of the xx $eyre-command type
  //      `message` describes the same command in json shape, purely so the
  //      channel url transformer sees noun PUTs on the same terms as json ones
  private async sendNounsToChannel(
    message: Message,
    noun: unknown,
    signal?: AbortSignal
  ): Promise<void> {
    const options = this.fetchOptionsNoun('PUT', 'noun');
    const body = jamToUw(dejs.list([noun]));
    this.validatePokeBodySize(body);

    // Eyre fixes the stream format on the first PUT. Let the JSON watch
    // land before its JAM query, or open with an empty JSON batch if the
    // noun is the first operation on this channel.
    if (!this.sseClientInitialized) {
      const channel = this.sseAbort.signal;
      await (this.openingPut ?? this.sendJSONtoChannel());
      if (channel.aborted)
        throw new ReapError('Channel rotated before noun PUT');
      if (signal?.aborted) throw signal.reason ?? new Error('Request aborted');
    }

    const channelSignal = this.channelAbort.signal;
    const requestAbort = signal ? new AbortController() : undefined;
    const abort = () => requestAbort?.abort();
    if (signal) {
      signal.addEventListener('abort', abort, { once: true });
      channelSignal.addEventListener('abort', abort, { once: true });
      if (signal.aborted || channelSignal.aborted) abort();
    }
    try {
      const response = await this.fetchFn(this.channelPutUrl([message]), {
        ...options,
        signal: requestAbort?.signal ?? channelSignal,
        method: 'PUT',
        body,
      });
      if (!response.ok) {
        console.log(
          response.status,
          response.statusText,
          await response.text()
        );
        throw new ChannelPutError(response.status, response.statusText);
      }
    } finally {
      signal?.removeEventListener('abort', abort);
      channelSignal.removeEventListener('abort', abort);
    }
  }

  private async putJSON(json: (Message | Ack)[]): Promise<void> {
    const body = JSON.stringify(json);
    this.validatePokeBodySize(body);

    const response = await this.fetchFn(this.channelPutUrl(json), {
      ...this.fetchOptions,
      signal: this.channelAbort.signal,
      method: 'PUT',
      body,
    });

    if (!response.ok) {
      throw new ChannelPutError(response.status, response.statusText);
    }
  }

  private async sendJSONtoChannel(...json: (Message | Ack)[]): Promise<void> {
    const channel = this.sseAbort.signal;
    const put = this.putJSON(json);
    if (this.sseClientInitialized) return put;

    this.openingPut = put;
    try {
      await put;
      if (channel.aborted || this.sseClientInitialized) return;
      if (this.verbose) {
        console.log('initializing event source');
      }
      await Promise.all([this.getOurName(), this.getShipName()]);
      if (channel.aborted) return;

      if (this.our !== this.nodeId) {
        console.log('our name does not match ship name');
        console.log('our:', this.our);
        console.log('ship:', this.nodeId);
        console.log('messages:', json);
        throw new AuthError('invalid session');
      }

      await this.eventSource();
    } finally {
      if (this.openingPut === put) this.openingPut = undefined;
    }
  }

  /**
   * Validates the size of the poke body.
   * This prevents us from accidentally sending large payloads (eg base64 images)
   * @param body The body to validate.
   */
  validatePokeBodySize(body: string) {
    if (isPokeBodyTooLarge(body)) {
      logger.trackError('Body too large to send to channel');
      throw new Error('Body too large to send to channel');
    }
  }

  /**
   * Creates a subscription, waits for a fact and then unsubscribes
   *
   * @param app Name of gall agent to subscribe to
   * @param path Path to subscribe to
   * @param timeout Optional timeout before ending subscription
   *
   * @returns The first fact on the subcription
   */
  async subscribeOnce<T = any>(
    app: string,
    path: string,
    ship?: string,
    timeout?: number,
    signal?: AbortSignal
  ) {
    if (signal?.aborted) {
      throw signal.reason ?? new Error('Request aborted');
    }
    return new Promise<T>((resolve, reject) => {
      let done = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (sendUnsubscribe = false) => {
        if (done) return false;
        done = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        if (sendUnsubscribe) {
          // Only unsubscribe once the watch PUT has landed, or Eyre can see the
          // unsubscribe first and keep the watch. A reset since then may have
          // reused the id, so check the slot still holds this one-shot.
          subscribed.then((id) => this.closer(id, event)()).catch(() => {});
        }
        return true;
      };
      const fail = (error: unknown) => {
        if (finish()) reject(error);
      };
      const abort = () => {
        if (finish(true))
          reject(signal?.reason ?? new Error('Request aborted'));
      };
      const event = (e: T) => {
        if (finish(true)) resolve(e);
      };
      const subscribed = this.subscribe({
        app,
        path,
        ship,
        resubOnQuit: false,
        event,
        err: fail,
        quit: () => fail('quit'),
      });
      subscribed.catch(fail);
      signal?.addEventListener('abort', abort, { once: true });
      if (timeout) {
        timer = setTimeout(() => {
          if (finish(true)) reject('timeout');
        }, timeout);
      }
    });
  }

  async pokeNoun(params: NounPokeInterface): Promise<number> {
    const { app, mark, noun, ship, signal } = {
      ship: this.nodeId?.replace('~', '') || '',
      ...params,
    };
    if (!isNoun(noun)) throw new Error('pokeNoun requires a noun');
    if (signal?.aborted) throw signal.reason ?? new Error('Request aborted');

    if (this.lastEventId === 0) {
      this.emit('status-update', { status: 'opening' });
    }

    const shipAtom = new Atom(parse('p', `~${ship}`));
    const eventId = this.getEventId();
    const non = ['poke', eventId, shipAtom, app, mark, noun];
    return new Promise((resolve, reject) => {
      let sent = false;
      let acknowledged = false;
      const forget = () => {
        if (this.outstandingPokes.get(eventId) === entry) {
          this.outstandingPokes.delete(eventId);
        }
      };
      const cleanup = () => {
        signal?.removeEventListener('abort', abort);
        forget();
      };
      const acknowledge = () => {
        acknowledged = true;
        forget();
        if (sent) cleanup();
      };
      const abort = () => {
        cleanup();
        reject(signal?.reason ?? new Error('Request aborted'));
      };
      const entry: PokeHandlers = {
        onSuccess: () => {
          acknowledge();
          params.onSuccess?.();
        },
        onError: (error) => {
          acknowledge();
          params.onError?.(error);
        },
      };
      this.outstandingPokes.set(eventId, entry);
      signal?.addEventListener('abort', abort, { once: true });

      this.sendNounsToChannel(
        { id: eventId, action: 'poke', ship, app, mark },
        non,
        signal
      ).then(
        () => {
          sent = true;
          if (acknowledged) cleanup();
          resolve(eventId);
        },
        (error) => {
          cleanup();
          reject(error);
        }
      );
    });
  }

  private pokeMessage(params: PokeInterface<unknown>, id: number): Message {
    const { app, mark, json, ship } = {
      ship: desig(this.nodeId ?? ''),
      ...params,
    };
    return { id, action: 'poke', ship, app, mark, json };
  }

  // A composer can check the next request without consuming its event ID.
  isPokeTooLarge(params: PokeInterface<unknown>) {
    const message = this.pokeMessage(params, this.lastEventId + 1);
    return isPokeBodyTooLarge(JSON.stringify([message]));
  }

  /**
   * Pokes a ship with data.
   *
   * @param app The app to poke
   * @param mark The mark of the data being sent
   * @param json The data to send
   */
  async poke<T>(params: PokeInterface<T>): Promise<number> {
    const { signal, onSuccess, onError } = {
      onSuccess: () => {},
      onError: () => {},
      ...params,
    };
    if (signal?.aborted) throw signal.reason ?? new Error('Request aborted');

    if (this.lastEventId === 0) {
      this.emit('status-update', { status: 'opening' });
    }

    const message = this.pokeMessage(params, this.getEventId());

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(ackTimer);
        signal?.removeEventListener('abort', abort);
        // A reset reuses numeric ids while old PUTs can still finish. Only
        // remove this poke, not a replacement that now occupies its slot.
        if (this.outstandingPokes.get(message.id) === entry) {
          this.outstandingPokes.delete(message.id);
        }
      };
      const abort = () => {
        cleanup();
        reject(signal?.reason ?? new Error('Request aborted'));
      };
      const entry: PokeHandlers = {
        onSuccess: () => {
          cleanup();
          onSuccess();
          resolve(message.id);
        },
        onError: (err) => {
          cleanup();
          onError(err);
          reject(err);
        },
      };
      this.outstandingPokes.set(message.id, entry);

      const ackTimer = setTimeout(() => {
        cleanup();
        const err = new PokeAckTimeoutError(DEFAULT_POKE_ACK_TIMEOUT);
        onError(err);
        reject(err);
      }, DEFAULT_POKE_ACK_TIMEOUT);
      signal?.addEventListener('abort', abort, { once: true });

      this.sendJSONtoChannel(message).catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }

  /**
   * Subscribes to a path on an app on a ship.
   *
   *
   * @param app The app to subsribe to
   * @param path The path to which to subscribe
   * @param handlers Handlers to deal with various events of the subscription
   */
  async subscribe(params: SubscriptionRequestInterface): Promise<number> {
    const { app, path, ship, resubOnQuit, err, event, quit } = {
      err: () => {},
      event: () => {},
      quit: () => {},
      resubOnQuit: true,
      ...params,
      ship: desig(params.ship ?? this.nodeId ?? ''),
    };

    if (this.lastEventId === 0) {
      this.emit('status-update', { status: 'opening' });
    }

    const message: Message = {
      id: this.getEventId(),
      action: 'subscribe',
      ship,
      app,
      path,
    };

    const entry: SubscriptionRequestInterface = {
      app,
      path,
      resubOnQuit,
      err,
      event,
      quit,
    };
    this.outstandingSubscriptions.set(message.id, entry);

    this.emit('subscription', {
      id: message.id,
      app,
      path,
      status: 'open',
    });

    let putError: unknown = null;
    try {
      await this.sendJSONtoChannel(message);
    } catch (err) {
      putError = err;
    }

    // a reset while this PUT was pending has already replayed us onto the new
    // channel with a new id. whether the stale PUT then failed or landed on
    // the abandoned channel, the replay is the subscription the caller owns
    const replay = this.replayedSubscriptions.get(entry);
    if (replay) {
      this.replayedSubscriptions.delete(entry);
      return replay;
    }

    if (putError !== null) {
      // the ship never saw this subscription, so don't let a later channel
      // reset resubscribe it on the caller's behalf; the caller retries. a
      // reset restarts the id sequence, so the slot may already belong to a
      // live subscription on the new channel
      if (this.outstandingSubscriptions.get(message.id) === entry) {
        this.outstandingSubscriptions.delete(message.id);
        this.emit('subscription', { id: message.id, status: 'close' });
      }
      throw putError;
    }

    return message.id;
  }

  /**
   * Closes subscription `id` while it is still the one `event` handles. A
   * reset restarts the id sequence, so by the time this runs `id` may name
   * another subscription, which is left alone.
   */
  private closer(id: number, event: SubscriptionRequestInterface['event']) {
    return async () => {
      if (this.outstandingSubscriptions.get(id)?.event === event) {
        await this.unsubscribe(id);
      }
    };
  }

  /**
   * Unsubscribes to a given subscription.
   *
   * @param subscription
   */
  async unsubscribe(subscription: number) {
    // Drop the handlers before the PUT: a reset while it is pending must not
    // replay this subscription, and afterwards the id may belong to another.
    if (this.outstandingSubscriptions.delete(subscription)) {
      this.emit('subscription', { id: subscription, status: 'close' });
    }
    await this.sendJSONtoChannel({
      id: this.getEventId(),
      action: 'unsubscribe',
      subscription,
    });
  }

  /**
   * Deletes the connection to a channel.
   */
  async delete() {
    this.clearPendingReplays(new ReapError('Channel closed'));
    this.channelAbort.abort();
    this.channelAbort = new AbortController();
    this.sseAbort.abort();
    this.sseAbort = new AbortController();
    this.openingPut = undefined;
    const body = JSON.stringify([
      {
        id: this.getEventId(),
        action: 'delete',
      },
    ]);
    if (isBrowser) {
      navigator.sendBeacon(this.channelUrl, body);
    } else {
      const response = await this.fetchFn(this.channelUrl, {
        ...this.fetchOptions,
        signal: this.channelAbort.signal,
        method: 'POST',
        body: body,
      });
      if (!response.ok) {
        throw new Error('Failed to DELETE channel in node context');
      }
    }
  }

  /**
   * Scry into an gall agent at a path
   *
   * @typeParam T - Type of the scry result
   *
   * @remarks
   *
   * Equivalent to
   * ```hoon
   * .^(T %gx /(scot %p our)/[app]/(scot %da now)/[path]/json)
   * ```
   * The returned cage must have a conversion to JSON for the scry to succeed
   *
   * @param params The scry request
   * @returns The scry result
   */
  async scry<T = any>(params: Scry): Promise<T> {
    const { result } = await this.scryWithInfo(params);
    return result;
  }

  async scryWithInfo<T = any>(
    params: Scry
  ): Promise<{
    responseStatus: number;
    responseSizeInBytes: number;
    result: T;
  }> {
    const { app, path, timeout } = params;
    const signal = timeout ? createTimeoutSignal(timeout) : undefined;
    try {
      const options = this.fetchOptions;
      // Browsers negotiate content encoding themselves.
      if (params.uncompressed && !isBrowser) {
        options.headers['Accept-Encoding'] = 'identity';
      }
      const response = await this.fetchFn(
        `${this.url}/~/scry/${app}${path}.json`,
        {
          ...options,
          signal,
        }
      );

      if (!response.ok) {
        return Promise.reject(response);
      }

      // read the body while the timeout is still armed; see thread()
      const result = await response.json();
      const responseSize = response.headers.get('content-length');
      return {
        responseStatus: response.status,
        responseSizeInBytes: Number(responseSize),
        result,
      };
    } finally {
      signal?.cleanup();
    }
  }

  async scryNoun(params: Scry): Promise<Noun> {
    const { result } = await this.scryNounWithInfo(params);
    return result;
  }

  /**
   * Authenticated request to an arbitrary path on this ship, returning parsed
   * JSON. Used for first-class HTTP APIs served directly by agents (e.g. the
   * %notes /notes/~/v1 REST surface), where the response carries data the
   * channel/poke surface doesn't (such as a server-assigned notebook flag).
   */
  async requestJson<T = any>(
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'POST',
    body?: unknown,
    options?: { signal?: AbortSignal }
  ): Promise<T> {
    const response = await this.fetchFn(`${this.url}${path}`, {
      ...this.fetchOptions,
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: options?.signal,
    });
    if (!response.ok) {
      return Promise.reject(response);
    }
    const text = await response.text();
    if (text.length === 0) {
      return undefined as T;
    }
    return JSON.parse(text) as T;
  }

  async scryNounWithInfo(params: Scry): Promise<{
    responseStatus: number;
    responseSizeInBytes: number;
    result: Noun;
  }> {
    const { app, path } = params;

    try {
      const response = await this.fetchFn(
        `${this.url}/~/scry/${app}${path}.noun`,
        {
          ...this.fetchOptionsNoun('GET', 'noun'),
        }
      );

      if (!response.ok) {
        return Promise.reject(response);
      }

      const buffer = await response.arrayBuffer();

      try {
        const unpacked = await unpackJamBytes(buffer);
        const responseSize = response.headers.get('content-length');
        return {
          responseStatus: response.status,
          responseSizeInBytes: Number(responseSize),
          result: unpacked,
        };
      } catch (e) {
        console.error('Unpack failed', e);
        throw e;
      }
    } catch (e) {
      console.error(e);
      throw e;
    }
  }

  /**
   * Run a thread
   *
   *
   * @param inputMark   The mark of the data being sent
   * @param outputMark  The mark of the data being returned
   * @param threadName  The thread to run
   * @param body        The data to send to the thread
   * @returns  The return value of the thread
   */
  async thread<T = any>(params: Thread<T>): Promise<Response> {
    const {
      inputMark,
      outputMark,
      threadName,
      body,
      timeout,
      desk = this.desk,
    } = params;
    if (!desk) {
      throw new Error('Must supply desk to run thread from');
    }

    const signal = timeout ? createTimeoutSignal(timeout) : undefined;

    try {
      const result = await this.fetchFn(
        `${this.url}/spider/${desk}/${inputMark}/${threadName}/${outputMark}`,
        {
          ...this.fetchOptions,
          signal,
          method: 'POST',
          body: JSON.stringify(body),
        }
      );
      // Buffer the body while the timeout is still armed. fetch resolves when
      // response headers arrive, so an un-timed body read afterwards can hang
      // indefinitely if the browser stalls the stream (seen on Brave). Buffer
      // as bytes so non-text output marks pass through unchanged.
      let responseBody: ArrayBuffer | null = null;
      try {
        const buffer = await result.arrayBuffer();
        responseBody = buffer.byteLength > 0 ? buffer : null;
      } catch (e) {
        // The error status arrived with the headers; a stalled or aborted
        // body read shouldn't mask it, since callers dispatch on status to
        // distinguish backend failures from transport failures.
        if (result.ok) {
          throw new ThreadResponseBodyError(e);
        }
      }
      return new Response(responseBody, {
        status: result.status,
        statusText: result.statusText,
        headers: result.headers,
      });
    } finally {
      signal?.cleanup();
    }
  }

  async getSpinHints(opts: { signal?: AbortSignal } = {}): Promise<string> {
    if (opts.signal?.aborted) {
      throw new SpinAbortedError('spin cancelled before start');
    }

    const controller = new AbortController();
    const onCallerAbort = () => controller.abort();
    opts.signal?.addEventListener('abort', onCallerAbort, { once: true });

    try {
      return await new Promise<string>((resolve, reject) => {
        let settled = false;
        const settle = (fn: () => void) => {
          if (!settled) {
            settled = true;
            fn();
          }
        };

        fetchEventSource(`${this.url}/~_~/spin`, {
          signal: controller.signal,
          // @ts-expect-error reactNative not in types but is essential
          reactNative: { textStreaming: true },
          openWhenHidden: true,
          responseTimeout: SPIN_RESPONSE_TIMEOUT_MS,
          fetch: this.fetchFn,
          onmessage: (event) => {
            settle(() => resolve(event.data));
            controller.abort();
          },
          onerror: (error) => {
            settle(() => reject(error));
            controller.abort();
          },
          onclose: () => {
            settle(() =>
              reject(
                new SpinClosedError('spin stream closed before first event')
              )
            );
          },
        }).then(
          () => settle(() => reject(new SpinAbortedError('spin cancelled'))),
          (error) => settle(() => reject(error))
        );
      });
    } finally {
      opts.signal?.removeEventListener('abort', onCallerAbort);
    }
  }

  /**
   * Perform a standard HTTP request using the channel's authentication
   *
   * @param path The path to request (relative to the ship's URL)
   * @param options Request options (method, headers, body, etc.)
   * @returns The response from the request
   */
  async request<T>(
    path: string,
    options: RequestInit = {},
    timeout?: number
  ): Promise<T> {
    // Ensure path starts with a slash if not provided
    if (!path.startsWith('/')) {
      path = '/' + path;
    }

    const signal = timeout ? createTimeoutSignal(timeout) : undefined;
    // Prepare request options with authentication
    const requestOptions: RequestInit = {
      ...this.fetchOptions,
      ...options,
      // Merge headers properly
      headers: {
        ...this.fetchOptions.headers,
        ...(options.headers || {}),
      },
      signal,
    };

    // If we're in a Node.js environment, add the cookie for authentication
    if (!isBrowser && this.cookie) {
      requestOptions.headers = {
        ...requestOptions.headers,
        Cookie: this.cookie,
      };
    }

    try {
      // Make the request
      const response = await this.fetchFn(`${this.url}${path}`, requestOptions);

      // Handle response
      if (!response.ok) {
        return Promise.reject(response);
      }

      // Determine response type and parse accordingly, reading the body while
      // the timeout is still armed; see thread()
      const contentType = response.headers.get('content-type');
      if (contentType?.includes('application/json')) {
        return await response.json();
      } else if (contentType?.includes('text/')) {
        return (await response.text()) as unknown as T;
      } else {
        return (await response.blob()) as unknown as T;
      }
    } finally {
      signal?.cleanup();
    }
  }

  /**
   * Utility function to connect to a ship that has its *.arvo.network domain configured.
   *
   * @param name Name of the ship e.g. zod
   * @param code Code to log in
   */
  static async onArvoNetwork(ship: string, code: string): Promise<Urbit> {
    const url = `https://${ship}.arvo.network`;
    return await Urbit.authenticate({ ship, url, code });
  }
}

export default Urbit;
