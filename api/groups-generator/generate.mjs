import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import ts from 'typescript';
import { groups } from '../../packages/api/src/client/requests/groups.ts';
import { groupsUi } from '../../packages/api/src/client/requests/groups-ui.ts';
import { wireSchemas, array, object, ref, string } from './wire-schemas.mjs';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const spec = JSON.parse(await readFile('eyre.json', 'utf8'));
const docket = await readFile('../../desk/desk.docket-0', 'utf8');
const version = docket.match(/\bversion\+\[(\d+) (\d+) (\d+)\]/);
if (!version) throw new Error('Missing Groups desk version');
spec.info.version = version.slice(1).join('.');
const { schemas, payloads } = wireSchemas();
Object.assign(spec.components.schemas, schemas);

const reads = {
  groups: ['listGroups', 'List joined groups', ref('GroupsV11')],
  uiGroup: ['getGroup', 'Read a group including UI state', ref('GroupUiV11')],
  uiGroupLight: [
    'getGroupLight',
    'Read a group with a partial roster and full member count',
    ref('GroupUiV11'),
  ],
  seatsPage: ['seatsPage', 'Page through group members', ref('GroupSeatsPage')],
  seatsPageAfter: [
    'seatsPageAfter',
    'Continue a group member page',
    ref('GroupSeatsPage'),
  ],
  roleSeatsPage: [
    'roleSeatsPage',
    'Page through role members',
    ref('GroupSeatsPage'),
  ],
  roleSeatsPageAfter: [
    'roleSeatsPageAfter',
    'Continue a role member page',
    ref('GroupSeatsPage'),
  ],
  negotiateStatus: [
    'getGroupsNegotiationStatus',
    'Read agent version negotiation status',
    ref('MatchingResponse'),
  ],
  pins: ['getPinnedItems', 'Read pinned items in desk order', array(string)],
};
const facts = {
  updates: 'GroupResponse',
  foreigns: 'Foreigns',
  gangPreview: 'GroupPreview',
  channelPreview: 'ChannelPreview',
  gangIndex: 'GroupIndex',
  negotiateNotify: 'MatchingEvent',
};

const source = ts.createSourceFile(
  'groupsApi.ts',
  await readFile('../../packages/api/src/client/groupsApi.ts', 'utf8'),
  ts.ScriptTarget.Latest,
  true
);
const callers = new Map();
for (const statement of source.statements) {
  if (!statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
    continue;
  for (const declaration of statement.declarationList?.declarations ?? [
    statement,
  ]) {
    function visit(node) {
      if (
        ts.isPropertyAccessExpression(node) &&
        ts.isIdentifier(node.expression) &&
        ['groups', 'groupsUi'].includes(node.expression.text)
      ) {
        const key = node.expression.text + '.' + node.name.text;
        if (!callers.has(key)) callers.set(key, new Set());
        callers.get(key).add(declaration.name.getText(source));
      }
      ts.forEachChild(node, visit);
    }
    visit(declaration);
  }
}

const content = (schema) => ({ 'application/json': { schema } });
const success = (schema) => ({
  200: { description: 'JSON result', content: content(schema) },
  default: { description: 'Eyre or desk request failed.' },
});
function addRead(path, id, summary, schema) {
  const parameters = [...path.matchAll(/{(\w+)}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: name === 'limit' ? { type: 'integer', minimum: 1 } : string,
  }));
  const get = {
    operationId: id,
    summary,
    parameters,
    responses: success(schema),
  };
  spec.paths[path] = { get };
  return get;
}
const channel = spec.paths['/~/channel/{channelId}'];
const actions = [];
const subscriptions = [];
const integer = { type: 'integer', minimum: 0 };
function actionSchema(name, properties) {
  const schema = object({ id: integer, ...properties });
  spec.components.schemas[name] = schema;
  actions.push(ref(name));
  return schema;
}
for (const [registry, entries] of Object.entries({ groups, groupsUi })) {
  for (const [key, entry] of Object.entries(entries)) {
    const methods = callers.get(registry + '.' + key);
    if (registry === 'groupsUi' && !methods) continue;
    const path = entry.path?.replaceAll('{groupId*}', '{host}/{name}');
    let operation;
    switch (entry.kind) {
      case 'scry':
        if (!reads[key])
          throw new Error('Missing scry response schema for ' + key);
        operation = addRead(
          '/~/scry/' + entry.agent + path + '.json',
          ...reads[key]
        );
        break;
      case 'poke': {
        const payload = payloads[entry.mark];
        if (!payload) throw new Error('Missing poke payload for ' + entry.mark);
        const name = entry.mark.split('-').map(capitalize).join('');
        operation = actionSchema('Poke' + name, {
          action: { const: 'poke' },
          ship: string,
          app: { const: entry.agent },
          mark: { const: entry.mark },
          json: payload,
        });
        break;
      }
      case 'subscribe':
        if (!facts[key])
          throw new Error('Missing subscription fact schema for ' + key);
        operation = actionSchema('Subscribe' + capitalize(key), {
          action: { const: 'subscribe' },
          ship: string,
          app: { const: entry.agent },
          path: {
            type: 'string',
            pattern: '^' + path.replace(/{\w+}/g, '[^/]+') + '$',
            description: path,
          },
        });
        subscriptions.push({ path, schema: ref(facts[key]) });
        break;
      case 'thread': {
        if (
          entry.inputMark !== 'group-create-thread' ||
          entry.outputMark !== 'group-ui-2'
        )
          throw new Error('Missing thread schema for ' + entry.name);
        operation = {
          operationId: 'createGroup',
          summary: 'Create a group and its initial channels',
          requestBody: {
            required: true,
            content: content(ref('GroupCreateThreadInput')),
          },
          responses: success(ref('GroupUiV9')),
        };
        spec.paths[
          [
            '/spider',
            entry.agent,
            entry.inputMark,
            entry.name,
            entry.outputMark,
          ].join('/')
        ] = { post: operation };
        break;
      }
      default:
        throw new Error('Unsupported Groups registry entry ' + key);
    }
    operation['x-desk-since'] = entry.since;
    if (methods) operation['x-client-functions'] = [...methods];
  }
}
function capitalize(value) {
  return value[0].toUpperCase() + value.slice(1);
}

// JSON scries exposed by ++peek and ++go-peek outside the client registry.
const group = '/v3/groups/{host}/{name}';
const member = group + '/seats/{ship}';
const groupChannel = group + '/channels/{app}/{channelHost}/{channelName}';
const bool = { type: 'boolean' };
for (const [path, ...details] of [
  [group, 'getBareGroup', 'Read persisted group data', ref('GroupV11')],
  [
    '/v3/changes/{since}',
    'getChangedGroups',
    'Read group changes since an Urbit date',
    { type: 'object', additionalProperties: ref('GroupUiV11') },
  ],
  [
    '/v2/foreigns',
    'listForeignGroups',
    'Read foreign group records',
    { type: 'object', additionalProperties: ref('ForeignV10') },
  ],
  [
    '/v2/foreigns/{host}/{name}',
    'getForeignGroup',
    'Read a foreign group record',
    ref('ForeignV10'),
  ],
  [
    group + '/seats/ships',
    'listGroupShips',
    'List member ship names',
    array(string),
  ],
  [member + '/is-admin', 'isGroupAdmin', 'Check group admin rights', bool],
  [member + '/is-banned', 'isGroupBanned', 'Check the group ban list', bool],
  [
    groupChannel + '/can-read/{ship}',
    'canReadGroupChannel',
    'Check channel read access',
    bool,
  ],
  [
    groupChannel + '/readers',
    'getGroupChannelReaders',
    'List channel readers',
    array(string),
  ],
  [
    groupChannel + '/writers',
    'getGroupChannelWriters',
    'List channel writers',
    array(string),
  ],
])
  addRead('/~/scry/groups' + path + '.json', ...details);

const close = object({ id: integer, action: { const: 'delete' } });
spec.components.schemas.GroupsChannelAction = {
  oneOf: [
    ...actions,
    object({ action: { const: 'ack' }, 'event-id': integer }),
    object({
      id: integer,
      action: { const: 'unsubscribe' },
      subscription: integer,
    }),
    close,
  ],
};
channel.get['x-subscription-facts'] = subscriptions;
const diff = spec.components.schemas.GroupsChannelEvent.oneOf.find(
  (schema) => schema.properties.response.const === 'diff'
);
diff.properties.json = { anyOf: subscriptions.map((event) => event.schema) };

await SwaggerParser.validate(structuredClone(spec));
await writeFile('../groups.openapi.json', JSON.stringify(spec, null, 2) + '\n');
console.log(
  'Generated api/groups.openapi.json (' +
    Object.keys(spec.paths).length +
    ' paths)'
);
