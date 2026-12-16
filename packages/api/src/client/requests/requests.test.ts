import { type Mock, beforeEach, expect, test, vi } from 'vitest';

import {
  DeskUnsupportedError,
  getExperimentalHttpPostRequests,
  supportsHttpWrite,
  getDeskSupportsBuckets,
  internalConfigureClient,
  internalRemoveClient,
  poke,
  request,
  requestJson,
  scry,
  scryNoun,
  setDeskSupportsBuckets,
  setDeskSupportsStewardBots,
  subscribe,
  thread,
} from '../urbit';
import {
  base,
  buckets,
  channels,
  chat,
  groups,
  httpRequest,
  lanyard,
  notes,
  pokeRequest,
  rawRequest,
  scryNounRequest,
  scryRequest,
  steward,
  subscribeOnceRequest,
  subscribeRequest,
  threadRequest,
  trackedPokeRequest,
} from './index';

vi.mock('../urbit', async () => {
  const actual = await vi.importActual<typeof import('../urbit')>('../urbit');
  return {
    ...actual,
    getExperimentalHttpPostRequests: vi.fn(() => false),
    supportsHttpWrite: vi.fn(async () => true),
    poke: vi.fn(),
    request: vi.fn(),
    requestJson: vi.fn(),
    scry: vi.fn(),
    scryNoun: vi.fn(),
    subscribe: vi.fn(),
    thread: vi.fn(),
  };
});

const calls = (fn: unknown) => (fn as Mock).mock.calls;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(supportsHttpWrite).mockResolvedValue(true);
  vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(false);
  setDeskSupportsBuckets(null);
});

test('caller options cannot change the declared request', async () => {
  const hostile = {
    timeout: 5,
    app: 'steward',
    path: '/v1/automation/tasks',
    desk: 'x',
    threadName: 'x',
    inputMark: 'x',
    outputMark: 'x',
    body: 'x',
  } as never;
  await scryRequest(groups.groups)({}, hostile);
  await scryNounRequest(lanyard.records)({}, hostile);
  await threadRequest(groups.create)({ b: 1 }, hostile);
  expect(calls(scry)).toEqual([
    [{ app: 'groups', path: '/v3/groups', timeout: 5 }],
  ]);
  expect(calls(scryNoun)).toEqual([
    [{ app: 'lanyard', path: '/v1/records', timeout: 5 }],
  ]);
  expect(calls(thread)).toEqual([
    [
      {
        desk: 'groups',
        inputMark: 'group-create-thread',
        threadName: 'group-create-1',
        outputMark: 'group-ui-2',
        body: { b: 1 },
        timeout: 5,
      },
    ],
  ]);
});

test('a typed poke sends its payload unchanged', async () => {
  await pokeRequest(groups.join)({ flag: '~zod/g', 'join-all': true });
  expect(calls(poke)).toEqual([
    [
      {
        app: 'groups',
        mark: 'group-join',
        json: { flag: '~zod/g', 'join-all': true },
      },
    ],
  ]);
});

test('rawRequest sends the entry method whatever the init says', async () => {
  await rawRequest(base.metagrab)({ url: 'u' }, {
    method: 'PUT',
    mode: 'cors',
  } as never);
  expect(calls(request)).toEqual([
    ['/apps/groups/~/metagrab/u', { mode: 'cors', method: 'GET' }],
  ]);
});

test('httpRequest encodes the query and forwards method, body and options', async () => {
  const options = { reauthStatuses: [401] };
  const flag = { host: '~zod', name: 'nb' };
  await httpRequest(notes.search)(flag, {
    query: { tries: 3, needle: 'a b&c' },
    body: { x: 1 },
    options,
  });
  expect(calls(requestJson)).toEqual([
    [
      '/notes/~/v1/notebooks/~zod/nb/search/bounded/text?needle=a%20b%26c&tries=3',
      'GET',
      { x: 1 },
      options,
    ],
  ]);
});

test('a guarded request is refused unsent while its guard is off', async () => {
  setDeskSupportsBuckets(false);
  expect(() => scryRequest(buckets.list)({})).toThrow(DeskUnsupportedError);
  expect(() => subscribeRequest(buckets.updates)({}, vi.fn())).toThrow(
    DeskUnsupportedError
  );
  expect(() => httpRequest(buckets.action)({})).toThrow(
    'buckets.action needs desk 12.3.0 (deskSupportsBuckets is off)'
  );
  expect([calls(scry), calls(subscribe), calls(requestJson)]).toEqual([
    [],
    [],
    [],
  ]);

  setDeskSupportsBuckets(true);
  await scryRequest(buckets.list)({});
  expect(calls(scry)).toEqual([[{ app: 'buckets', path: '/v1/buckets' }]]);
});

test('the steward bots read is refused unsent on a desk without it', async () => {
  setDeskSupportsStewardBots(false);
  expect(() => scryRequest(steward.bots)({})).toThrow(
    'steward.bots needs desk 12.5.0 (deskSupportsStewardBots is off)'
  );
  expect(calls(scry)).toEqual([]);

  setDeskSupportsStewardBots(true);
  await scryRequest(steward.bots)({});
  expect(calls(scry)).toEqual([[{ app: 'steward', path: '/v1/bots' }]]);
});

async function sendGuardedRequests() {
  await scryRequest(buckets.list)({});
  await subscribeRequest(buckets.updates)({}, vi.fn());
  await httpRequest(buckets.action)({});
  return [calls(scry), calls(subscribe), calls(requestJson)].map(
    (c) => c.length
  );
}

test('a guarded request goes out while its capability is unknown', async () => {
  expect(getDeskSupportsBuckets()).toBe(false);
  expect(await sendGuardedRequests()).toEqual([1, 1, 1]);
});

test('logout leaves the capability unknown, not unsupported', async () => {
  // the channel DELETE on logout goes to the setup file's client
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null))
  );
  setDeskSupportsBuckets(false);
  internalRemoveClient();
  vi.unstubAllGlobals();
  expect(getDeskSupportsBuckets()).toBe(false);
  internalConfigureClient({
    shipName: 'solfer-magfed',
    shipUrl: 'http://localhost:8080',
  });
  expect(await sendGuardedRequests()).toEqual([1, 1, 1]);
});

test.each(['x?y', 'x#y', 'x\\y', '%2e%2E'])('a hole rejects %j', (count) => {
  expect(() => scryRequest(steward.lensRecentN)({ count })).toThrow(
    /^steward\.lensRecentN: path parameter count /
  );
});

test('hole values cannot reroute the request', async () => {
  const count = (value: string) => () =>
    scryRequest(steward.lensRecentN)({ count: value });
  expect(count('../../automation/tasks')).toThrow(
    'steward.lensRecentN: path parameter count contains / but'
  );
  expect(count('..')).toThrow('contains a . or .. segment');
  expect(count('1\t')).toThrow('contains a control character');
  const nest = 'chat/~zod/c';
  const after = '~2026.9.24..16.26.49..370a.3d70.a3d7.0a3d';
  await scryRequest(channels.postsChanges)({ nest, start: 1, end: 2, after });
  expect(calls(scry)).toEqual([
    [{ app: 'channels', path: `/v4/${nest}/posts/changes/1/2/${after}` }],
  ]);
});

// Compile-time probes, checked by `tsc --noEmit` (CI: `pnpm -r tsc`). Each
// `@ts-expect-error` line is a one-fault variant of a line that compiles; an
// unused directive fails the build (TS2578). Never called.
export function typeProbes(flag: boolean) {
  type G = { title: string };
  type Either = typeof groups.uiGroup | typeof groups.groups;
  const ui = groups.uiGroup;
  const pred = (ev: { flag: string }) => ev.flag === 'x';

  // compiles
  scryRequest(ui)<G>({ groupId: '~zod/g' });
  scryRequest(ui)<G>({ groupId: 1 }, { timeout: 5 });
  scryRequest(groups.groups)<G>({});
  subscribeOnceRequest(groups.gangIndex)<G>({ ship: '~zod' });
  trackedPokeRequest(groups.action, groups.updates)<{ flag: string }>(
    { leave: '~zod/g' },
    {},
    pred,
    { tag: 't' }
  );
  threadRequest(groups.create)<{ a: 1 }, G>({ a: 1 });
  // a guarded choice is two separately bound calls
  void (flag
    ? scryRequest(ui)<G>({ groupId: 'x' })
    : scryRequest(groups.groups)<G>({}));

  // missing hole
  // @ts-expect-error
  scryRequest(ui)<G>({});
  // misnamed hole
  // @ts-expect-error
  scryRequest(ui)<G>({ flag: 'x' });
  // extra key on a path without holes
  // @ts-expect-error
  scryRequest(groups.groups)<G>({ extra: 1 });
  // missing hole on a subscription
  // @ts-expect-error
  subscribeOnceRequest(groups.gangPreview)({});
  // ad-hoc entry literal
  // @ts-expect-error
  scryRequest({ kind: 'scry', agent: 'x', path: '/n', since: '12.2.0' });
  const adHoc = {
    kind: 'scry',
    agent: 'groups',
    path: '/v99/new',
    since: '99.0.0',
  } as const;
  // ad-hoc entry through a variable
  // @ts-expect-error
  scryRequest(adHoc);
  // wrong kind
  // @ts-expect-error
  scryRequest(groups.action);
  // @ts-expect-error
  pokeRequest(groups.updates);
  // @ts-expect-error
  threadRequest(groups.action);
  // a payload of the wrong shape for its mark
  // @ts-expect-error
  pokeRequest(groups.join)({ flag: '~zod/g' });
  // @ts-expect-error
  trackedPokeRequest(groups.action, groups.updates)({}, {}, pred);
  // a scry is not a watch lane
  // @ts-expect-error
  trackedPokeRequest(groups.action, groups.groups);
  // widened entry type, explicit
  // @ts-expect-error
  scryRequest<Either>(ui);
  // widened entry type, by cast
  // @ts-expect-error
  scryRequest(ui as Either);
  // union-typed entry expression
  // @ts-expect-error
  scryRequest(flag ? ui : groups.groups);
  // a widened E cannot admit a missing hole
  // @ts-expect-error
  scryRequest<Either>(groups.groups)<G>({});

  const nb = { host: '~zod', name: 'nb' };
  // compiles
  httpRequest(notes.search)(nb, { query: { needle: 'x', tries: 1 } });
  httpRequest(notes.folderDelete)(
    { ...nb, folderId: 1 },
    { query: { recursive: true } }
  );
  httpRequest(notes.notesGet)(nb);
  rawRequest(base.metagrab)({ url: 'u' }, { mode: 'cors' }, 10_000);
  // a required query key is missing, or the whole init is
  // @ts-expect-error
  httpRequest(notes.search)(nb);
  // @ts-expect-error
  httpRequest(notes.search)(nb, { query: { from: 1 } });
  // @ts-expect-error
  httpRequest(notes.folderDelete)({ ...nb, folderId: 1 });
  // rawRequest takes raw routes only, and never a method
  // @ts-expect-error
  rawRequest(notes.noteDelete);
  // @ts-expect-error
  rawRequest(base.metagrab)({ url: 'u' }, { method: 'PUT' });
  // httpRequest takes no raw route
  // @ts-expect-error
  httpRequest(base.metagrab);
  // misnamed query key
  // @ts-expect-error
  httpRequest(notes.search)(nb, { query: { text: 'x' } });
  // query on a route that declares none
  // @ts-expect-error
  httpRequest(notes.notesGet)(nb, { query: { needle: 'x' } });
  // an http route is not a scry
  // @ts-expect-error
  scryRequest(notes.notesGet);
  // missing hole on an http route
  // @ts-expect-error
  httpRequest(notes.noteGet)(nb);
}

test.each([
  { post: { del: '123' } },
  { post: { 'add-react': { id: '123', ship: '~nec', react: '👍' } } },
  { post: { reply: { id: '123', action: { del: '456' } } } },
  { meta: null },
  { order: ['123'] },
  { 'add-writers': ['admin'] },
] as const)(
  'routes supported channel writes over HTTP in the prototype: %j',
  async (action) => {
    vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
    const payload = {
      channel: { nest: 'chat/~bus/transport-benchmark', action },
    };
    await pokeRequest(channels.action)(
      payload as Parameters<
        ReturnType<typeof pokeRequest<typeof channels.action>>
      >[0]
    );
    expect(request).toHaveBeenCalledWith(
      '/~/request/channels/channel-request-1',
      { method: 'POST', body: JSON.stringify(payload) },
      35000
    );
    expect(poke).not.toHaveBeenCalled();
  }
);

test('tracked channel metadata gets its result from HTTP without subscribing or matching facts', async () => {
  vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
  const result = {
    nest: 'chat/~bus/transport-benchmark',
    response: { meta: null },
  };
  vi.mocked(request).mockResolvedValueOnce(result);
  const predicate = vi.fn();
  expect(
    await trackedPokeRequest(channels.action, channels.updates)(
      { channel: { nest: result.nest, action: { meta: null } } },
      {},
      predicate
    )
  ).toBe(result);
  expect(subscribe).not.toHaveBeenCalled();
  expect(predicate).not.toHaveBeenCalled();
  expect(poke).not.toHaveBeenCalled();
});

test('DM completion uses one HTTP request and leaves timeout pending without a fallback', async () => {
  vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
  vi.mocked(request).mockRejectedValueOnce(new Response(null, { status: 504 }));
  const payload = {
    ship: '~bus',
    diff: { id: '~nec/123', delta: { del: null } },
  } as const;
  await expect(pokeRequest(chat.dmAction)(payload)).rejects.toMatchObject({
    name: 'WriteCompletionPendingError',
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(
    '/~/request/chat/chat-dm-request-1',
    { method: 'POST', body: JSON.stringify(payload) },
    35000
  );
  expect(poke).not.toHaveBeenCalled();
  expect(subscribe).not.toHaveBeenCalled();
});

test('group DM creation waits for the first recipient result over HTTP', async () => {
  vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
  const payload = { id: '0v1', hive: ['~bus', '~bud'] };
  await pokeRequest(chat.clubCreate)(payload);
  expect(request).toHaveBeenCalledWith(
    '/~/request-first/chat/chat-club-create-request-1',
    { method: 'POST', body: JSON.stringify(payload) },
    35000
  );
  expect(poke).not.toHaveBeenCalled();
});

test('tracked group DM metadata uses the first HTTP result without a subscription', async () => {
  vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
  const payload = {
    id: '0v1',
    diff: {
      uid: '0v0',
      delta: {
        meta: { title: 'HTTP group', description: '', image: '', cover: '' },
      },
    },
  };
  const result = { recipient: '~bus', result: payload };
  vi.mocked(request).mockResolvedValueOnce(result);
  const predicate = vi.fn();
  expect(
    await trackedPokeRequest(chat.clubAction, chat.updates)(
      payload,
      {},
      predicate
    )
  ).toBe(result);
  expect(request).toHaveBeenCalledWith(
    '/~/request-first/chat/chat-club-request-1',
    { method: 'POST', body: JSON.stringify(payload) },
    35000
  );
  expect(subscribe).not.toHaveBeenCalled();
  expect(predicate).not.toHaveBeenCalled();
});

test.each([
  [500, 'operation_rejected', 'rejected', 'WriteRequestError'],
  [504, 'completion_unknown', 'unknown', 'WriteCompletionPendingError'],
  [502, 'invalid_result', 'unknown', 'WriteCompletionPendingError'],
] as const)(
  'preserves structured HTTP %i failures without retrying',
  async (status, code, completion, name) => {
    vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
    const error = {
      code,
      reason: 'Remote operation could not complete',
      completion,
      diagnostics: ['~bus: permission denied', '<trace & details>'],
    };
    vi.mocked(request).mockRejectedValueOnce(
      new Response(JSON.stringify({ error }), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const failure = await pokeRequest(chat.dmAction)({
      ship: '~bus',
      diff: { id: '~nec/123', delta: { del: null } },
    }).catch((failure: Error) => failure);
    expect(failure).toMatchObject({ name });
    const diagnostic =
      completion === 'unknown' ? (failure as Error).cause : failure;
    expect(diagnostic).toMatchObject({
      name: 'WriteRequestError',
      status,
      error,
      message:
        'Remote operation could not complete\n~bus: permission denied\n<trace & details>',
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(poke).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  }
);

test('an unsupported peer selects the legacy path before sending once', async () => {
  vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
  vi.mocked(supportsHttpWrite).mockResolvedValue(false);
  const payload = {
    ship: '~bus',
    diff: { id: '~nec/123', delta: { del: null } },
  } as const;
  await pokeRequest(chat.dmAction)(payload);
  expect(supportsHttpWrite).toHaveBeenCalledWith('chat/ships/~bus');
  expect(poke).toHaveBeenCalledTimes(1);
  expect(poke).toHaveBeenCalledWith({
    app: 'chat',
    mark: 'chat-dm-action-2',
    json: payload,
  });
  expect(request).not.toHaveBeenCalled();
});

test('a failed preflight sends neither write protocol', async () => {
  vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
  vi.mocked(supportsHttpWrite).mockRejectedValueOnce(
    new Error('network unavailable')
  );
  await expect(
    pokeRequest(chat.clubCreate)({ id: '0v1', hive: ['~bus', '~bud'] })
  ).rejects.toThrow('network unavailable');
  expect(poke).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

test.each([
  [502, '{"message":"Bad Gateway"}'],
  [504, '{"error":'],
  [503, 'Service unavailable'],
] as const)(
  'keeps an ambiguous gateway %i pending without retry',
  async (status, body) => {
    vi.mocked(getExperimentalHttpPostRequests).mockReturnValue(true);
    vi.mocked(request).mockRejectedValueOnce(
      new Response(body, {
        status,
        headers: {
          'content-type': status === 503 ? 'text/plain' : 'application/json',
        },
      })
    );
    await expect(
      pokeRequest(chat.clubCreate)({ id: '0v1', hive: ['~bus'] })
    ).rejects.toMatchObject({ name: 'WriteCompletionPendingError' });
    expect(request).toHaveBeenCalledTimes(1);
    expect(poke).not.toHaveBeenCalled();
  }
);

test('dispatches legacy writes in the calling session without yielding', async () => {
  const sent = pokeRequest(groups.join)({ flag: '~zod/g', 'join-all': true });
  expect(poke).toHaveBeenCalledTimes(1);
  await sent;
});
