import { createGenerator } from 'ts-json-schema-generator';

export const ref = (name) => ({ $ref: '#/components/schemas/' + name });
export const string = { type: 'string' };
export const array = (items) => ({ type: 'array', items });
export const object = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });

export function wireSchemas() {
  const type = 'GroupsContract';
  const generated = createGenerator({
    path: 'wire.ts',
    tsconfig: 'tsconfig.json',
    type,
    skipTypeCheck: true,
  }).createSchema(type);
  const schemas = JSON.parse(
    JSON.stringify(generated.definitions).replaceAll(
      '#/definitions/',
      '#/components/schemas/'
    )
  );
  const { pokes } = schemas[type].properties;
  delete schemas[type];

  // The client shares models between raw responses and normalized data.
  // Match the encoders and decoders in desk/lib/groups-json.hoon at the HTTP boundary.
  function omit(schema, key) {
    delete schema.properties[key];
    schema.required = schema.required.filter((name) => name !== key);
  }
  function variant(type, field) {
    return schemas[type].anyOf.find((option) => field in option.properties)
      .properties;
  }
  const group = schemas.GroupV11;
  schemas.GroupUiV11 = structuredClone(group);
  schemas.GroupUiV11.required.push('member-count', 'blob');
  schemas.GroupUiV9 = structuredClone(schemas.GroupUiV11);
  omit(schemas.GroupUiV9, 'blob');
  omit(group, 'member-count');
  omit(group, 'init');
  group.required.push('blob');

  omit(schemas.Admissions, 'referrals');
  schemas.Admissions.properties.invited.additionalProperties.properties.at =
    string;
  schemas.AdmissionRequest.required = ['requestedAt', 'note'];
  schemas.Foreign.properties.invites = nullable(array(ref('ForeignInvite')));
  schemas.ForeignV10 = structuredClone(schemas.Foreign);
  schemas.ForeignV10.properties.progress = nullable({
    anyOf: [ref('Progress'), { const: 'leave' }],
  });
  omit(schemas.ForeignInvite, 'time');
  schemas.ForeignInvite.properties.note = nullable(ref('Story'));
  schemas.GroupPreview.required.push('time');

  const claimScheme = (limited) => ({
    oneOf: [
      object({ forever: { type: 'null' } }),
      object({ limited }),
      object({ personal: string }),
    ],
  });
  schemas.ClaimScheme = claimScheme({ type: 'integer', minimum: 0 });
  schemas.ClaimSchemeInput = claimScheme(string);
  schemas.TokenMeta.properties.expiry = string;
  schemas.GroupTokenAddAction.properties.expiry = nullable(string);
  schemas.GroupTokenAddAction.properties.scheme = ref('ClaimSchemeInput');
  for (const field of ['add', 'edit']) {
    variant('GroupPendingAction', field)[field] = object({
      roles: array(string),
    });
  }
  schemas.GroupSectionAction.anyOf = schemas.GroupSectionAction.anyOf.filter(
    (entry) => !('set' in entry.properties)
  );
  variant('GroupSectionAction', 'move').move = string;
  variant('GroupSectionAction', 'move-nest')['move-nest'].properties.idx =
    string;
  variant('GroupResponseSeat', 'add').add = object({ seat: ref('Seat') });
  for (const field of ['add-ships', 'del-ships', 'add-ranks', 'del-ranks']) {
    const ban = variant('GroupResponseBan', field);
    ban[field] = object({ [field]: ban[field] });
  }
  variant('GroupResponseToken', 'del').del = object({ token: string });
  variant('GroupResponseSection', 'set').set = object({ set: array(string) });
  // Before v2 the UI group carried negotiation state, then a roster count.
  schemas.GroupV2 = structuredClone(schemas.Group);
  omit(schemas.GroupV2, 'saga');
  schemas.GroupV5 = object({
    ...schemas.GroupV2.properties,
    'active-channels': array(string),
  });
  schemas.GroupUiV5 = object({
    ...schemas.GroupV5.properties,
    init: { type: 'boolean' },
    count: { type: 'integer' },
  });
  schemas.GroupV9 = structuredClone(group);
  omit(schemas.GroupV9, 'blob');

  // Legacy writes supply a diff. The desk assigns its timestamp and
  // additionally emits create and bloc changes on /groups/ui.
  const input = schemas.GroupDiff.anyOf.filter(
    (option) => option.$ref !== ref('GroupCreateDiff').$ref
  );
  const update = object({ diff: { anyOf: input }, time: string });
  update.required = ['diff'];
  schemas.GroupActionV3 = object({ flag: string, update });
  schemas.GroupCreateDiff = object({ create: ref('GroupV2') });
  schemas.GroupDiff.anyOf.push(
    object({
      bloc: {
        oneOf: [object({ add: array(string) }), object({ del: array(string) })],
      },
    })
  );
  schemas.LegacyUpdate = object({ flag: string, update: ref('GroupUpdate') });

  // group-action-4 predates blob. The first two response marks also
  // encode a v9 group on creation and only the second sends active-channel.
  function withoutVariants(name, ...fields) {
    return {
      anyOf: schemas[name].anyOf.filter(
        (option) => !fields.some((field) => field in (option.properties ?? {}))
      ),
    };
  }
  schemas.GroupActionV4 = structuredClone(schemas.GroupActionV5);
  variant('GroupActionV4', 'group').group.properties['a-group'] =
    withoutVariants('GroupAction', 'blob');
  for (const version of [1, 2]) {
    const data = 'GroupResponseDataV' + version;
    schemas[data] = structuredClone(
      withoutVariants(
        'GroupResponseData',
        'blob',
        ...(version === 1 ? ['active-channel'] : [])
      )
    );
    variant(data, 'create').create = ref('GroupV9');
    schemas['GroupResponseV' + version] = object({
      flag: string,
      'r-group': ref(data),
    });
  }

  // ++a-foreigns:v9 deliberately excludes the ship-to-ship invite.
  const token = nullable(string);
  schemas.ForeignAction = {
    oneOf: [
      object({
        foreign: object({
          flag: string,
          'a-foreign': {
            oneOf: [
              object({ join: token }),
              object({ ask: nullable(ref('Story')) }),
              object({ cancel: { type: 'null' } }),
              object({ decline: token }),
            ],
          },
        }),
      }),
      object({ revoke: object({ flag: string, token }) }),
      object({ reject: string }),
    ],
  };
  schemas.PreviewUpdate = object({ preview: nullable(ref('GroupPreviewV7')) });
  schemas.PreviewIndex = {
    type: 'object',
    additionalProperties: ref('GroupPreviewV7'),
  };
  schemas.GroupVenterError = object({
    type: {
      type: 'string',
      enum: [
        'not-authorized',
        'not-found',
        'invalid-input',
        'conflict',
        'request-too-large',
        'timeout',
        'unknown',
      ],
    },
    message: string,
  });
  schemas.GroupVenterBody = {
    oneOf: [
      object({ ok: { type: 'null' } }),
      object({
        pending: { type: 'string', enum: ['sending', 'acked', 'nacked'] },
      }),
      object({ error: ref('GroupVenterError') }),
    ],
  };
  schemas.GroupVenterActionRequest = {
    type: 'object',
    properties: {
      action: ref('GroupActionV5'),
      requestId: string,
    },
    required: ['action'],
    additionalProperties: false,
  };
  schemas.GroupVenterResponse = object({
    id: string,
    body: ref('GroupVenterBody'),
  });
  return {
    schemas,
    payloads: pokes.properties,
    deskPokes: {
      'reset-group-perms': string,
      'group-action-3': ref('GroupActionV3'),
      'group-action-4': ref('GroupActionV4'),
      'group-invite': ref('Invite'),
      'group-foreign-2': ref('ForeignAction'),
    },
  };
}
