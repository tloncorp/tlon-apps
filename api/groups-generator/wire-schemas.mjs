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
  return { schemas, payloads: pokes.properties };
}
