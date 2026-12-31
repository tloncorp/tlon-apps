import { type Mock, beforeEach, expect, test, vi } from 'vitest';

import {
  DeskUnsupportedError,
  getDeskSupportsBuckets,
  internalConfigureClient,
  internalRemoveClient,
  poke,
  request,
  requestJson,
  scry,
  scryNoun,
  setDeskSupportsBotCommands,
  setDeskSupportsBotModels,
  setDeskSupportsBuckets,
  setDeskSupportsCommandCompletions,
  setDeskSupportsStewardBots,
  subscribe,
  thread,
} from '../urbit';
import {
  base,
  buckets,
  channels,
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

test('the command lists are refused unsent on a desk without them', async () => {
  setDeskSupportsBotCommands(false);
  expect(() => scryRequest(steward.commands)({})).toThrow(
    'steward.commands needs desk 12.7.0 (deskSupportsBotCommands is off)'
  );
  expect(() => subscribeRequest(steward.commandsFeed)({}, vi.fn())).toThrow(
    'steward.commandsFeed needs desk 12.7.0 (deskSupportsBotCommands is off)'
  );
  expect([calls(scry), calls(subscribe)]).toEqual([[], []]);

  setDeskSupportsBotCommands(true);
  await scryRequest(steward.commands)({});
  await subscribeRequest(steward.commandsFeed)({}, vi.fn());
  expect(calls(scry)).toEqual([[{ app: 'steward', path: '/v1/commands' }]]);
  expect(calls(subscribe)[0][0]).toEqual({
    app: 'steward',
    path: '/v1/commands/lists',
  });
});

test('a command values read is refused unsent on a desk without it', async () => {
  const params = {
    bot: '~bus',
    address: '~~dm~2f.~~zod',
    names: 'model/default',
    index: 1,
  };
  setDeskSupportsCommandCompletions(false);
  expect(() =>
    subscribeRequest(steward.commandsCompletions)(params, vi.fn())
  ).toThrow(
    'steward.commandsCompletions needs desk 12.7.0 (deskSupportsCommandCompletions is off)'
  );
  expect(calls(subscribe)).toEqual([]);

  setDeskSupportsCommandCompletions(true);
  await subscribeRequest(steward.commandsCompletions)(params, vi.fn());
  expect(calls(subscribe)[0][0]).toEqual({
    app: 'steward',
    path: '/v1/commands/completions/~bus/~~dm~2f.~~zod/model/default/1',
  });
  setDeskSupportsCommandCompletions(null);
});

test('the bot models requests are refused unsent on a desk without them', async () => {
  const edit = {
    edit: {
      requestId: '0v1',
      bot: '~bus',
      action: { clear: { address: 'dm/~zod' } },
    },
  };
  setDeskSupportsBotModels(false);
  expect(() => scryRequest(steward.models)({})).toThrow(
    'steward.models needs desk 12.7.0 (deskSupportsBotModels is off)'
  );
  expect(() => subscribeRequest(steward.modelsFeed)({}, vi.fn())).toThrow(
    'steward.modelsFeed needs desk 12.7.0 (deskSupportsBotModels is off)'
  );
  expect(() =>
    subscribeRequest(steward.modelsRequest)(
      { bot: '~bus', requestId: '0v1' },
      vi.fn()
    )
  ).toThrow(
    'steward.modelsRequest needs desk 12.7.0 (deskSupportsBotModels is off)'
  );
  expect(() => pokeRequest(steward.modelsAction)(edit)).toThrow(
    'steward.modelsAction needs desk 12.7.0 (deskSupportsBotModels is off)'
  );
  expect([calls(scry), calls(subscribe), calls(poke)]).toEqual([[], [], []]);

  setDeskSupportsBotModels(true);
  await scryRequest(steward.models)({});
  await subscribeRequest(steward.modelsFeed)({}, vi.fn());
  await subscribeRequest(steward.modelsRequest)(
    { bot: '~bus', requestId: '0v1' },
    vi.fn()
  );
  await pokeRequest(steward.modelsAction)(edit);
  expect(calls(scry)).toEqual([[{ app: 'steward', path: '/v1/models' }]]);
  expect(calls(subscribe).map((c) => c[0])).toEqual([
    { app: 'steward', path: '/v1/models/entries' },
    { app: 'steward', path: '/v1/models/request/~bus/0v1' },
  ]);
  expect(calls(poke)).toEqual([
    [{ app: 'steward', mark: 'steward-models-action-1', json: edit }],
  ]);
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
