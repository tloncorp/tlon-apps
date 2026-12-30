import type { Noun } from '@urbit/nockjs';

import {
  DeskUnsupportedError,
  getDeskServesRosterPagesState,
  getDeskSupportsAutomationsState,
  getDeskSupportsBucketsState,
  getDeskSupportsStewardPromptsState,
  getDeskSupportsTaskRunsState,
  getDeskSupportsStewardBotsState,
  getDeskSupportsSearchState,
  getDeskKeepsDiscoveryCursorState,
  getDeskSupportsBotCommandsState,
  getDeskSupportsBotModelsState,
  getDeskSupportsVenter,
  getDeskSupportsVenterState,
  poke,
  pokeNoun,
  request,
  requestJson,
  type RequestJsonOptions,
  scry,
  scryNoun,
  subscribe,
  subscribeOnce,
  type SubscribeOptions,
  thread,
  trackedPoke,
  trackedPokeNoun,
} from '../urbit';
import { activity } from './activity';
import { base } from './base';
import { buckets } from './buckets';
import { channels } from './channels';
import { chat } from './chat';
import { contacts } from './contacts';
import { groups } from './groups';
import { groupsUi } from './groups-ui';
import { lanyard } from './lanyard';
import { notes } from './notes';
import { presence } from './presence';
import { reel } from './reel';
import type { PayloadOf } from './payloads';
import { search } from './search';
import { steward } from './steward';
import {
  executeVenterAction,
  executeVenterPoll,
  type PollVenterOptions,
  type SendVenterOptions,
  type VenterResponse,
  type VenterResponseBody,
} from '../venter';
import {
  GUARDS,
  type GuardName,
  type HttpEntry,
  type HttpInitArgs,
  type One,
  type Params,
  type RawEntry,
} from './types';

export type * from './payloads';
export type * from './types';
export {
  activity,
  base,
  buckets,
  channels,
  chat,
  contacts,
  groups,
  groupsUi,
  lanyard,
  notes,
  presence,
  reel,
  search,
  steward,
};

// Every request the client makes of a desk. The registry check enumerates
// this object; the helpers below accept only its members.
export const REGISTRY = {
  search,
  groups,
  groupsUi,
  channels,
  chat,
  activity,
  contacts,
  lanyard,
  notes,
  presence,
  steward,
  reel,
  base,
  buckets,
} as const;

type Values<T> = T[keyof T];
export type RegistryEntry = Values<{
  [A in keyof typeof REGISTRY]: Values<(typeof REGISTRY)[A]>;
}>;
type ScryReg = Extract<RegistryEntry, { kind: 'scry' }>;
type SubscribeReg = Extract<RegistryEntry, { kind: 'subscribe' }>;
type PokeReg = Extract<RegistryEntry, { kind: 'poke' }>;
type ThreadReg = Extract<RegistryEntry, { kind: 'thread' }>;
type HttpReg = Extract<RegistryEntry, { kind: 'http' }>;
type RawReg = Extract<RegistryEntry, { kind: 'raw' }>;

const HOLE = /\{([^}]+)\}/g;

let entryNames: Map<unknown, string> | undefined;
function nameOf(entry: { agent: string; path?: string }) {
  entryNames ??= new Map(
    Object.entries(REGISTRY).flatMap(([group, entries]) =>
      Object.entries(entries).map(([key, e]) => [e, `${group}.${key}`])
    )
  );
  return entryNames.get(entry) ?? `${entry.agent} ${entry.path ?? ''}`;
}

// Read at call time, not when this module loads: a helper can be bound
// before the capability is known, and tests mock '../urbit' partially.
const GUARD_FNS: Record<GuardName, () => boolean | null> = {
  deskSupportsBuckets: () => getDeskSupportsBucketsState(),
  deskServesRosterPages: () => getDeskServesRosterPagesState(),
  deskSupportsAutomations: () => getDeskSupportsAutomationsState(),
  deskSupportsStewardPrompts: () => getDeskSupportsStewardPromptsState(),
  deskSupportsTaskRuns: () => getDeskSupportsTaskRunsState(),
  deskSupportsStewardBots: () => getDeskSupportsStewardBotsState(),
  deskSupportsSearch: () => getDeskSupportsSearchState(),
  deskKeepsDiscoveryCursor: () => getDeskKeepsDiscoveryCursorState(),
  deskSupportsBotCommands: () => getDeskSupportsBotCommandsState(),
  deskSupportsBotModels: () => getDeskSupportsBotModelsState(),
  deskSupportsVenter: () => getDeskSupportsVenterState(),
};

// Refuses a guarded request before anything is sent once its capability is
// known to be off. Throws synchronously, as fillPath does. An unknown (null)
// capability lets the request through as an unguarded one: the flag hydrates
// only when the sync-start probe returns, and a view can mount from
// persisted app info before that.
export function assertGuard(entry: {
  agent: string;
  path?: string;
  guardedBy?: GuardName;
}) {
  const guard = entry.guardedBy;
  if (guard && GUARD_FNS[guard]() === false) {
    throw new DeskUnsupportedError(nameOf(entry), GUARDS[guard].since, guard);
  }
}

const DOT_SEGMENT = /^(?:\.|%2e){1,2}$/i;

// A value that adds delimiters or dot segments would route the request
// somewhere other than the declared path once the URL is parsed.
function holeProblem(value: string, composite: boolean) {
  if (/[?#\\]/.test(value)) {
    return 'contains ?, # or \\';
  }
  // The URL parser drops tab, CR and LF before it resolves dot segments.
  // oxlint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) {
    return 'contains a control character';
  }
  if (!composite && value.includes('/')) {
    return 'contains / but is not a composite hole';
  }
  if (value.split('/').some((segment) => DOT_SEGMENT.test(segment))) {
    return 'contains a . or .. segment';
  }
  return undefined;
}

function fillPath(
  entry: { agent: string; path: string },
  params: Record<string, string | number>
) {
  return entry.path.replace(HOLE, (_, hole: string) => {
    const composite = hole.endsWith('*');
    const name = composite ? hole.slice(0, -1) : hole;
    const value = params[name];
    if (value === undefined) {
      throw new Error(`${nameOf(entry)}: missing path parameter ${name}`);
    }
    const text = String(value);
    const problem = holeProblem(text, composite);
    if (problem) {
      throw new Error(`${nameOf(entry)}: path parameter ${name} ${problem}`);
    }
    return text;
  });
}

function withQuery(
  path: string,
  keys: readonly string[] | undefined,
  query: Record<string, QueryValue | undefined> | undefined
) {
  if (!keys || !query) {
    return path;
  }
  const parts = keys.flatMap((key) => {
    const name = key.replace(/\?$/, '');
    const value = query[name];
    return value === undefined
      ? []
      : [`${name}=${encodeURIComponent(String(value))}`];
  });
  return parts.length ? `${path}?${parts.join('&')}` : path;
}

type QueryValue = string | number | boolean;

// Caller options never reach the request identity: only these fields are
// forwarded, and only when the caller set them, so the wrapper sees the
// same object a direct call would.
function timeoutOf(opts: { timeout?: number } | undefined) {
  return opts && 'timeout' in opts ? { timeout: opts.timeout } : {};
}

// The filled path of a scry or subscribe entry, for a client that sends the
// request through its own transport (the web app's api instance).
export function entryPath<E extends ScryReg | SubscribeReg>(
  entry: One<E>,
  params: Params<E['path']>
) {
  return fillPath(entry, params);
}

// Each helper is curried: the entry is inferred from the registry member in
// the outer call, the response type is given explicitly to the inner call
// (TypeScript cannot infer one type argument while taking another).

export function scryRequest<E extends ScryReg>(entry: One<E>) {
  return <T = unknown>(
    params: Params<E['path']>,
    opts?: { timeout?: number; uncompressed?: boolean }
  ): Promise<T> => {
    assertGuard(entry);
    return scry<T>({
      app: entry.agent,
      path: fillPath(entry, params),
      ...timeoutOf(opts),
      ...(opts?.uncompressed ? { uncompressed: true } : {}),
    });
  };
}

export function scryNounRequest<E extends ScryReg>(entry: One<E>) {
  return (
    params: Params<E['path']>,
    opts?: { timeout?: number }
  ): Promise<Noun> => {
    assertGuard(entry);
    return scryNoun({
      app: entry.agent,
      path: fillPath(entry, params),
      ...timeoutOf(opts),
    });
  };
}

type SubscribeRest = [
  onRejected?: (error: unknown) => void,
  options?: SubscribeOptions,
];

export function subscribeRequest<E extends SubscribeReg>(entry: One<E>) {
  return <T = unknown>(
    params: Params<E['path']>,
    handler: (update: T, id?: number) => void,
    ...rest: SubscribeRest
  ) => {
    assertGuard(entry);
    return subscribe<T>(
      { app: entry.agent, path: fillPath(entry, params) },
      handler,
      ...rest
    );
  };
}

type SubscribeOnceRest = [
  timeout?: number,
  ship?: string,
  requestConfig?: { tag?: string; signal?: AbortSignal },
];

export function subscribeOnceRequest<E extends SubscribeReg>(entry: One<E>) {
  return <T = unknown>(
    params: Params<E['path']>,
    ...rest: SubscribeOnceRest
  ): Promise<T> => {
    assertGuard(entry);
    return subscribeOnce<T>(
      { app: entry.agent, path: fillPath(entry, params) },
      ...rest
    );
  };
}

export type VenterActionEntry =
  | typeof groups.venterAction
  | typeof channels.venterAction
  | typeof chat.venterAction;

export type VenterPollEntry =
  | typeof groups.venterRequest
  | typeof channels.venterRequest
  | typeof chat.venterRequest;

const VENTER_UPGRADE: Partial<Record<string, VenterActionEntry>> = {
  'groups:group-action-5': groups.venterAction,
  'channels:channel-action-2': channels.venterAction,
  'chat:chat-dm-action-2': chat.venterAction,
};

function venterUpgradeFor(entry: PokeReg): VenterActionEntry | undefined {
  const upgraded = VENTER_UPGRADE[`${entry.agent}:${entry.mark}`];
  if (!upgraded || !getDeskSupportsVenter()) return undefined;
  return upgraded;
}

// Registry-backed JSON transport for venter POST and poll GET entries so
// every call enforces assertGuard and fillPath.
function venterJsonRequest<T = any>(
  entry: VenterActionEntry | VenterPollEntry,
  params: Record<string, string | number>,
  body: unknown,
  options?: RequestJsonOptions
): Promise<T> {
  assertGuard(entry);
  const path = fillPath(entry, params);
  if (options) {
    return requestJson<T>(path, entry.method, body, options);
  }
  if (body !== undefined) {
    return requestJson<T>(path, entry.method, body);
  }
  return requestJson<T>(path, entry.method);
}

/**
 * Submit a venter action over HTTP POST through the request registry and wait
 * for its terminal answer.
 */
export function sendVenterAction<TAction, TOk = null>(
  entry: VenterActionEntry,
  action: TAction,
  options: SendVenterOptions = {}
): Promise<{ requestId: string; body: VenterResponseBody<TOk> }> {
  return executeVenterAction<TAction, TOk>(
    entry.agent,
    action,
    (body, requestOptions) =>
      venterJsonRequest<VenterResponse<TOk>>(entry, {}, body, requestOptions),
    options
  );
}

/**
 * Poll GET /<mount>/request/<requestId> through the request registry to
 * recover the state of an earlier venter action.
 */
export function pollVenterRequest<TOk = null>(
  entry: VenterPollEntry,
  requestId: string,
  options: PollVenterOptions = {}
): Promise<VenterResponseBody<TOk>> {
  return executeVenterPoll<TOk>(
    entry.agent,
    (requestOptions) =>
      venterJsonRequest<VenterResponse<TOk>>(
        entry,
        { requestId },
        undefined,
        requestOptions
      ),
    requestId,
    options
  );
}

export function pokeRequest<E extends PokeReg>(entry: One<E>) {
  return (
    json: PayloadOf<E>,
    options?: { signal?: AbortSignal; sendOnce?: boolean }
  ) => {
    assertGuard(entry);
    const { signal, sendOnce } = options ?? {};
    const upgraded = venterUpgradeFor(entry);
    if (upgraded) {
      assertGuard(upgraded);
      return sendVenterAction(
        upgraded,
        json,
        signal ? { requestOptions: { signal } } : undefined
      ).then(() => undefined);
    }
    // Only the options given, so a plain poke sees the same object it did.
    return poke({
      app: entry.agent,
      mark: entry.mark,
      json,
      ...(signal ? { signal } : {}),
      ...(sendOnce ? { sendOnce } : {}),
    });
  };
}

export function pokeNounRequest<E extends PokeReg>(entry: One<E>) {
  return (noun: Noun, options?: { signal?: AbortSignal }) => {
    assertGuard(entry);
    return pokeNoun({ app: entry.agent, mark: entry.mark, noun, ...options });
  };
}

// T mirrors trackedPoke's own first type argument, which only defaults R.
export function trackedPokeRequest<E extends PokeReg, S extends SubscribeReg>(
  entry: One<E>,
  watch: One<S>
) {
  return <T = unknown, R = T>(
    json: PayloadOf<E>,
    watchParams: Params<S['path']>,
    predicate: (event: R) => boolean,
    ...config: [
      requestConfig?: {
        tag?: string;
        timeout?: number;
        redactPayload?: boolean;
      },
    ]
  ) => {
    assertGuard(entry);
    assertGuard(watch);
    const upgraded = venterUpgradeFor(entry);
    if (upgraded) assertGuard(upgraded);
    // The host's answer says the action was accepted. Callers go on to read
    // what it changed, so they still wait for the event that carries it.
    return trackedPoke<T, R>(
      {
        app: entry.agent,
        mark: entry.mark,
        json,
        ...(config[0]?.redactPayload ? { redactPayload: true } : {}),
      },
      { app: watch.agent, path: fillPath(watch, watchParams) },
      predicate,
      config[0],
      upgraded ? () => sendVenterAction(upgraded, json) : undefined
    );
  };
}

export function trackedPokeNounRequest<
  E extends PokeReg,
  S extends SubscribeReg,
>(entry: One<E>, watch: One<S>) {
  return <T = unknown, R = T>(
    noun: Noun,
    watchParams: Params<S['path']>,
    predicate: (event: R) => boolean,
    ...config: [requestConfig?: { tag: string; timeout?: number }]
  ) => {
    assertGuard(entry);
    assertGuard(watch);
    return trackedPokeNoun<T, R>(
      { app: entry.agent, mark: entry.mark, noun },
      { app: watch.agent, path: fillPath(watch, watchParams) },
      predicate,
      ...config
    );
  };
}

export function threadRequest<E extends ThreadReg>(entry: One<E>) {
  return <T, R = any>(body: T, opts?: { timeout?: number }): Promise<R> => {
    assertGuard(entry);
    return thread<T, R>({
      desk: entry.agent,
      inputMark: entry.inputMark,
      threadName: entry.name,
      outputMark: entry.outputMark,
      body,
      ...timeoutOf(opts),
    });
  };
}

// Forwards only the arguments given, so requestJson sees the same arity a
// direct call would.
export function httpRequest<E extends HttpReg>(entry: One<E>) {
  return <T = any>(
    params: Params<E['path']>,
    ...[init = {}]: HttpInitArgs<E>
  ): Promise<T> => {
    assertGuard(entry);
    const { method, query: keys } = entry as HttpEntry;
    const { body, options } = init;
    const query = 'query' in init ? init.query : undefined;
    const path = withQuery(fillPath(entry, params), keys, query);
    if (options) {
      return requestJson<T>(path, method, body, options);
    }
    if ('body' in init) {
      return requestJson<T>(path, method, body);
    }
    return requestJson<T>(path, method);
  };
}

// The plain `request` transport, for routes declared `kind: 'raw'`. The
// method is the entry's; the caller supplies the rest of the fetch init.
export function rawRequest<E extends RawReg>(entry: One<E>) {
  return <T = unknown>(
    params: Params<E['path']>,
    init: Omit<RequestInit, 'method'> = {},
    ...timeout: [timeout?: number]
  ): Promise<T> => {
    assertGuard(entry);
    const { method } = entry as RawEntry;
    return request<T>(
      fillPath(entry, params),
      { ...init, method },
      ...timeout
    ) as Promise<T>;
  };
}
