# TM API

All TM components offer an API accessible over HTTP.
The API specification follows the OpenAPI standard.

# Directory

/openapi.yaml: historical TM spec. For the current Groups API, use the
[generated OpenAPI document](#groups-openapi).

/components: contains specs grouped by TM component.
There is usually a file per agent, or per structure file.

/components/common.yaml: specs corresponding to general Hoon types

/paths: contains endpoint specs grouped by agent.

# Generating documentation

We use open-source edition of [Redocly](https://redocly.com).
To generate documentation, [install Redocly CLI](https://redocly.com/docs/cli/installation) and then run
```
> redocly preview-docs api/openapi.yaml
```

## Groups OpenAPI

The **Groups OpenAPI** Actions workflow generates and validates the ship-side
HTTP spec on relevant pull requests and pushes to `develop`. Download
`groups-openapi` from the workflow run summary. To generate and read the
same file locally, use the Node version in `.nvmrc` and run these commands
from the repository root.

```sh
npm --prefix api/groups-generator ci --ignore-scripts
npm --prefix api/groups-generator test
less api/groups.openapi.json
```

For a rendered reference, run `redocly build-docs api/groups.openapi.json`.

- Start with `GET /~/scry/groups/v3/groups.json` for joined groups and
  `GET /~/scry/groups/v2/foreigns.json` for foreign groups. A group flag
  such as `~zod/example` occupies two URL segments.
- Use the Spider POST for group creation. For asynchronous writes and watches,
  send an array of actions to `PUT /~/channel/{channelId}` and read the SSE
  stream with GET on the same path. Match the event ID in the JSON payload
  to the action ID. The SSE frame ID is used for acknowledgements.
- `x-event-data-schema` describes the decoded SSE data. On the channel GET,
  `x-subscription-facts` maps each watch path to its diff payload schema.
  The spec includes legacy JSON routes. Internal noun-only operations such
  as init and can-write have no JSON endpoint.

The generator reads the Groups client registry, derives payload schemas from
TypeScript and identifies callers in `groupsApi.ts`.
`api/groups-generator` also describes the Eyre channel protocol, desk-only scries,
and wire formats where the Hoon JSON marks differ from client types. Update
these definitions when the corresponding desk contract changes.
