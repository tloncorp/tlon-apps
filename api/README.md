# TM API

All TM components offer an API accessible over HTTP.
The API specification follows the OpenAPI standard.

# Directory

/openapi.yaml: root spec file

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
same file locally, run these commands from the repository root with Node 22.22.3:

```sh
npm --prefix api/groups-generator ci --ignore-scripts
npm --prefix api/groups-generator run generate
less api/groups.openapi.json
```

Routes and marks come from the Groups client request registry. The generator
derives payload schemas from TypeScript and identifies callers in `groupsApi.ts`.
`api/groups-generator` also describes the Eyre channel protocol, desk-only scries,
and wire formats where the Hoon JSON marks differ from client types. Update
these definitions when the corresponding desk contract changes.
