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
const { schemas, payloads, deskPokes } = wireSchemas();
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
// Watches and pokes available through Eyre outside the TS registry.
const watches = {
  foreignPreview: ['/v1/foreigns/{host}/{name}/preview', 'PreviewUpdate'],
  foreignIndex: ['/v1/foreigns/index/{ship}', 'PreviewIndex'],
  hostedPreview: ['/server/groups/{host}/{name}/preview', 'PreviewUpdate'],
  hostedIndex: ['/server/groups/index', 'PreviewIndex'],
  updatesV1: ['/v1/groups', 'GroupResponseV1'],
  updatesV2: ['/v2/groups', 'GroupResponseV2'],
  legacyUpdates: ['/groups/ui', 'LegacyUpdate'],
  gangUpdates: ['/gangs/updates', 'Gangs'],
  venterRequest: ['/v1/request/{requestId}', 'GroupVenterResponse'],
  venterResponses: ['/v1/responses/{ship}', 'GroupVenterResponse'],
};
const desk = {};
for (const [key, [path]] of Object.entries(watches))
  desk[key] = { kind: 'subscribe', agent: 'groups', path };
for (const [mark, payload] of Object.entries(deskPokes))
  desk[mark] = { kind: 'poke', agent: 'groups', mark, payload };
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
const group = '/v3/groups/{host}/{name}';
const suffixes = new Map();
const descriptions = {
  host: 'Group host with leading ~, e.g. ~zod.',
  name: 'Group name, the second part of the flag.',
  ship: 'Ship name including the leading ~.',
  after: 'Exclusive ship cursor from the previous page’s next field.',
  limit: 'Positive page size in Urbit @ud notation.',
  roleId: 'Role identifier (@tas).',
  since: 'Exclusive Urbit date (@da).',
  app: 'Agent name.',
  channelHost: 'Channel host including the leading ~.',
  channelName: 'Channel name.',
  requestId: 'Client- or server-minted Urbit @uv request identifier.',
};
function addRead(path, id, summary, schema) {
  const prefix = '/~/scry/groups' + group + '/';
  if (path.startsWith(prefix)) {
    suffixes.set(path.slice(prefix.length, -'.json'.length), {
      id,
      summary,
      schema,
    });
  }
  const parameters = [...path.matchAll(/{(\w+)}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    description: descriptions[name],
    schema:
      name === 'limit'
        ? { type: 'string', pattern: '^[1-9][0-9]{0,2}(\\.[0-9]{3})*$' }
        : string,
  }));
  const get = {
    operationId: id,
    summary,
    parameters,
    responses: success(schema),
  };
  if (spec.paths[path]) throw new Error('Duplicate read ' + path);
  spec.paths[path] = { get };
  return get;
}
const channel = spec.paths['/~/channel/{channelId}'];
const pokeDescriptions = {
  'group-action-5':
    'Edit a group, invite ships or leave. Supports custom blob data.',
  'group-action-4':
    'Edit a group, invite ships or leave without custom blob data.',
  'group-action-3':
    'Apply a legacy group diff. The desk assigns the update time.',
  'group-foreign-2':
    'Join, request admission, cancel or decline. Revoke and reject are host notifications.',
  'group-invite': 'Invite one ship to a joined group.',
  'group-join': 'Join using the token on a valid invitation if available.',
  'group-knock': 'Request admission to a group.',
  'group-rescind': 'Cancel an admission request.',
  'group-cancel': 'Cancel a pending foreign group operation.',
  'group-leave': 'Leave a joined group.',
  'invite-decline': 'Decline all invitations for a group.',
  'reset-group-perms': 'Reapply channel permissions for a group.',
  'ui-action': 'Update the Groups UI pin list.',
};
const actions = [];
const subscriptions = [];
const integer = { type: 'integer', minimum: 0 };
function actionSchema(name, properties) {
  const schema = object({ id: integer, ...properties });
  spec.components.schemas[name] = schema;
  actions.push(ref(name));
  return schema;
}
for (const [registry, entries] of Object.entries({ groups, groupsUi, desk })) {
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
        const payload = entry.payload ?? payloads[entry.mark];
        if (!payload) throw new Error('Missing poke payload for ' + entry.mark);
        const name = entry.mark.split('-').map(capitalize).join('');
        operation = actionSchema('Poke' + name, {
          action: { const: 'poke' },
          ship: string,
          app: { const: entry.agent },
          mark: { const: entry.mark },
          json: payload,
        });
        operation.description = pokeDescriptions[entry.mark];
        break;
      }
      case 'subscribe': {
        const fact = facts[key] ?? watches[key]?.[1];
        if (!fact)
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
        subscriptions.push({ path, schema: ref(fact) });
        break;
      }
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
      case 'http': {
        if (key === 'venterAction') {
          operation = {
            operationId: 'sendGroupVenterAction',
            summary:
              'Submit a group action over HTTP and wait for its typed answer',
            requestBody: {
              required: true,
              content: content(ref('GroupVenterActionRequest')),
            },
            responses: success(ref('GroupVenterResponse')),
          };
          spec.paths[path] = { post: operation };
          break;
        }
        if (key === 'venterRequest') {
          const parameters = [...path.matchAll(/{(\w+)}/g)].map(([, name]) => ({
            name,
            in: 'path',
            required: true,
            description: descriptions[name],
            schema: string,
          }));
          operation = {
            operationId: 'getGroupVenterRequest',
            summary: 'Poll the status or settled answer of a group action',
            parameters,
            responses: success(ref('GroupVenterResponse')),
          };
          spec.paths[path] = { get: operation };
          break;
        }
        throw new Error('Unsupported Groups HTTP entry ' + key);
      }
      default:
        throw new Error('Unsupported Groups registry entry ' + key);
    }
    if (entry.since) operation['x-desk-since'] = entry.since;
    if (methods) operation['x-client-functions'] = [...methods];
  }
}
function capitalize(value) {
  return value[0].toUpperCase() + value.slice(1);
}

// JSON scries exposed by ++peek and ++go-peek outside the client registry.
const member = group + '/seats/{ship}';
const groupChannel = group + '/channels/{app}/{channelHost}/{channelName}';
const bool = { type: 'boolean' };
for (const [path, ...details] of [
  [group, 'getBareGroup', 'Read persisted group data', ref('GroupV11')],
  [
    '/v3/changes/{since}',
    'getChangedGroups',
    'Read group changes since an Urbit date',
    mapOf(ref('GroupUiV11')),
  ],
  [
    '/v2/foreigns',
    'listForeignGroups',
    'Read foreign group records',
    mapOf(ref('ForeignV10')),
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
  read(path, ...details);

function mapOf(additionalProperties) {
  return { type: 'object', additionalProperties };
}
function read(path, ...details) {
  return addRead('/~/scry/groups' + path + '.json', ...details);
}
read(
  '/~/negotiate/status/{ship}/{app}/json',
  'getPeerStatus',
  'Read negotiation status for one peer agent',
  ref('NegotiationStatus')
);
read(
  '/~/negotiate/matching/json',
  'listMatchingPeers',
  'Check protocol matches by ship and agent',
  mapOf(bool)
);
read(
  '/v1/foreigns',
  'listForeignGroupsV1',
  'Read foreign groups (v1)',
  ref('Foreigns')
);
read(
  '/v1/foreigns/{host}/{name}',
  'getForeignGroupV1',
  'Read a foreign group (v1)',
  ref('Foreign')
);

// ++peek forwards UI suffixes to ++go-peek, including pagination in v3.
function aliases(prefix, tag, pages = false) {
  for (const [suffix, { id, summary, schema }] of suffixes) {
    if (!pages && suffix.includes('/page/')) continue;
    read(prefix + '/' + suffix, id + tag, summary, schema);
  }
}
const flag = '/{host}/{name}';
for (const [version, bare, ui] of [
  [0, 'GroupV2', 'Group'],
  [1, 'GroupV5', 'GroupUiV5'],
  [2, 'GroupV9', 'GroupUiV9'],
  [3, 'GroupV11', 'GroupUiV11'],
]) {
  const base = '/v' + version;
  const tag = 'V' + version;
  const uiPath = base + '/ui/groups' + flag;
  if (version < 3) {
    read(
      base + '/groups',
      'listGroups' + tag,
      'List joined groups',
      mapOf(ref(bare))
    );
    read(
      base + '/light/groups',
      'listLightGroups' + tag,
      'List groups with partial rosters',
      mapOf(ref(bare))
    );
    read(
      base + '/groups' + flag,
      'getBareGroup' + tag,
      'Read persisted group data',
      ref(bare)
    );
    read(uiPath, 'getGroup' + tag, 'Read a group including UI state', ref(ui));
    if (version > 0)
      read(
        base + '/changes/{since}',
        'getChangedGroups' + tag,
        'Read group changes since an Urbit date',
        mapOf(ref(ui))
      );
    aliases(base + '/groups' + flag, tag);
  }
  read(
    uiPath + '/v1',
    'getGroup' + tag + 'Alias',
    'Read a group including UI state',
    ref(ui)
  ).deprecated = true;
  aliases(uiPath, 'Ui' + tag, version === 3);
}
read(
  '/groups',
  'listLegacyGroups',
  'List joined groups',
  mapOf(ref('GroupV2'))
);
read(
  '/groups/light',
  'listLegacyLightGroups',
  'List groups with partial rosters',
  mapOf(ref('GroupV2'))
);
read(
  '/groups' + flag,
  'getLegacyGroup',
  'Read a group including UI state',
  ref('Group')
).deprecated = true;
read(
  '/groups' + flag + '/v1',
  'getLegacyGroupAlias',
  'Read a group including UI state',
  ref('Group')
).deprecated = true;
aliases('/groups' + flag, 'Legacy');
spec.paths['/spider/groups/group-create-thread/group-create/group-ui-1'] = {
  post: {
    operationId: 'createGroupLegacy',
    summary: 'Create a group with the original creation thread',
    requestBody: {
      required: true,
      content: content(ref('GroupCreateThreadInput')),
    },
    responses: success(ref('GroupUiV5')),
  },
};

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
