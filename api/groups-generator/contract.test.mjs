import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const spec = JSON.parse(await readFile('../groups.openapi.json', 'utf8'));
const channel = spec.paths['/~/channel/{channelId}'];
const ajv = new Ajv({ strict: false });
ajv.addSchema(spec, 'groups');
const validate = (schema) => ajv.compile({ $ref: 'groups' + schema.$ref });
const action = validate(
  channel.put.requestBody.content['application/json'].schema.items
);
const flag = '~zod/example';

test('channel examples and versioned poke inputs', () => {
  for (const { value } of Object.values(
    channel.put.requestBody.content['application/json'].examples
  ))
    for (const example of value) assert.ok(action(example));
  const poke = (mark, json) =>
    action({ id: 1, ship: 'zod', app: 'groups', action: 'poke', mark, json });
  const blob = { group: { flag, 'a-group': { blob: null } } };
  assert.ok(poke('group-action-5', blob));
  assert.ok(!poke('group-action-4', blob));
  assert.ok(poke('group-action-3', { flag, update: { diff: { del: null } } }));
  const join = (token) =>
    poke('group-foreign-2', {
      foreign: { flag, 'a-foreign': { join: token } },
    });
  assert.ok(join(null));
  assert.ok(!join({ token: null }));
});

test('foreign previews wrap missing results, gang previews do not', () => {
  const facts = channel.get['x-subscription-facts'];
  const accepts = (path) => validate(facts.find((f) => f.path === path).schema);
  assert.ok(accepts('/v1/foreigns/{host}/{name}/preview')({ preview: null }));
  assert.ok(!accepts('/gangs/{host}/{name}/preview')({ preview: null }));
});

test('v3 UI aliases support seat cursors, older versions have no pagination', () => {
  const page = '/groups/{host}/{name}/seats/page/{limit}/{after}.json';
  const get = (prefix) => spec.paths['/~/scry/groups/' + prefix + page]?.get;
  assert.equal(get('v2'), undefined);
  assert.deepEqual(get('v3').responses, get('v3/ui').responses);
  const response = validate(
    get('v3').responses[200].content['application/json'].schema
  );
  assert.ok(response({ total: 0, seats: [], next: null }));
  assert.ok(!response({ total: 0, seats: [] }));
});

test('the SSE extension resolves to a decoded channel event', () => {
  const stream = channel.get.responses[200].content['text/event-stream'];
  const event = validate(stream['x-event-data-schema']);
  assert.ok(
    event({
      id: 1,
      response: 'diff',
      json: { flag, 'r-group': { blob: 'example' } },
    })
  );
  assert.ok(!event({ id: 1, response: 'diff' }));
});

test('every JSON watch declared by Groups discipline has a fact schema', async () => {
  const desk = await readFile('../../desk/app/groups.hoon', 'utf8');
  const watches = [
    ...desk.matchAll(/\[(\/[^\s]+) %([\w-]+)(?: %group-log)? ~\]/g),
  ];
  assert.ok(watches.some(([, path]) => path === '/v3/groups'));
  const facts = channel.get['x-subscription-facts'].map(({ path }) =>
    path.replace(/{\w+}/g, '$')
  );
  for (const [, path, mark] of watches) {
    if (mark === 'group-update' || mark === 'group-token') continue;
    assert.ok(facts.includes(path), path);
  }
});
