# Workspace Config

A group's workspace config is the configuration for that group that its members share: which bot it is for, the instructions that bot loads on every turn there, which kits built it, and how the app lays it out. It lives in the group's `blob`, a nullable text field that %groups stores and relays as opaque text. All semantics live in the client and the bot.

Definitions live in `packages/api/src/client/workspaceConfig.ts`. Writes go through `updateWorkspaceConfig` in `packages/shared/src/store/groupActions.ts`.

## Wire format

The blob is JSON text, or null when the workspace is unconfigured.

```json
{
  "version": 2,
  "bot": "~bot-ship",
  "instructions": "…",
  "defaults": {},
  "kits": [
    {
      "ref": "~publisher/book-club@0.1.0",
      "places": {
        "discussion": "chat/~host/discussion",
        "log": "notes/~host/reading-log"
      }
    }
  ]
}
```

| field | type | meaning |
| --- | --- | --- |
| `version` | `2` | format version; bumped only for a breaking change |
| `bot` | ship (optional) | the one bot this workspace's config is for; other members' bots in the group ignore the document |
| `instructions` | string (optional) | free text the bot loads on every turn in the workspace's channels; user-editable |
| `defaults` | object (optional) | workspace defaults; contents not yet defined |
| `kits` | array (optional) | provenance: the kits that built this workspace |
| `kits[].ref` | string | `~publisher/kit-id@version` |
| `kits[].places` | object | the kit's place names mapped to channel nests |
| `layout` | string (optional) | how the app lays the workspace out; `project` is the only one defined, and anything else reads as the default |
| `mainChat` | nest (optional) | a project's main chat |
| `pins` | array of nests (optional) | channels pinned to a project's main chat, in order |

Version 1 was the unreleased kits install config. It reads as a foreign payload.

## Invariants

- **Nothing secret.** Every member can read the blob. Credentials and anything that grants access to the bot stay bot-side, under the owner's authority.
- **Definitions only.** No run state, no history, no setup status. Routines live in steward, not here. A routine belongs to the workspace whose group owns its delivery channel.
- **Absent means inherit.** A null blob, or a missing field, means unconfigured. Writers drop empty known fields, and write null rather than a document holding only `version`.
- **Unknown keys survive.** Readers ignore keys they don't know. Writers carry them through unchanged, at the top level and in `kits[]` entries, so an older client never drops a field a newer one wrote.
- **`places` is authoritative.** Readers never infer a place from the group's channel list. A place that isn't in the map yet is pending.

## Projects

A group whose `layout` is `project` opens on its main chat instead of a channel list. Its other channels are in a side panel, and the ones in `pins` are in a bar under the main chat's header. The app does this only with the `projectWorkspaces` feature flag on; without it, and in an app that predates it, the group is an ordinary workspace.

`readProjectLayout(blob)` reads these fields, and `packages/shared/src/logic/projectWorkspace.ts` resolves them against the group's channels:

- A `mainChat` that is gone, isn't a chat, or the reader can't open falls back to the first chat in the group's order. A project with no chat to open is shown as an ordinary workspace.
- Pins are shared. Admins set them; each reader sees the ones they can open, at most eight. A pin for a deleted channel is skipped, and dropped only to make room once the list is full, since a client's channel list can lag the ship.
- A bad value in one of these fields is ignored. It does not make the document `foreign`, since that would lock the instructions too.

The group-create thread takes no blob, so `startProjectWorkspace` writes the layout right after the group exists, retrying a failed write. If it still fails, the workspace is an ordinary one until it is next opened on that device, which tries again.

## Reading

`readWorkspaceConfig(blob)` returns the config, or null when the workspace is unconfigured. Null also covers any blob this client can't interpret, so readers fall back to defaults. Malformed `kits[]` entries are skipped, and dropped on the next write.

`parseWorkspaceConfigBlob(blob)` returns the reason when a reader needs it:

| kind | blob | read as | writable |
| --- | --- | --- | --- |
| `empty` | null or empty | unconfigured | yes, starts a new document |
| `config` | a version-2 document | the config | yes |
| `newer` | a document with a higher `version` | unconfigured | no |
| `foreign` | anything else | unconfigured | no |

## Writing

Edits merge on the client. There is no compare-and-swap in %groups:

1. Read the blob from the client's ship. The local group row can briefly hold an older blob than the one last written, since a group fetched before the write can land after it.
2. Change only the fields the caller owns.
3. Write the whole blob back.

```ts
await store.updateWorkspaceConfig(groupId, (config) => ({
  ...config,
  instructions: 'Keep replies short.',
}));
```

The updater cannot change `version`. `updateWorkspaceConfig` throws `WorkspaceConfigWriteError` rather than overwrite a `newer` or `foreign` blob. Two admins writing at the same moment is last-writer-wins.

Saving instructions also names the bot when the document has none: the admin's first trusted bot from %steward's `/v1/bots` scry (`getStewardBots`, guarded by `deskSupportsStewardBots`). An existing `bot` is kept.

The bot honors the document only in a group hosted by itself or its owner. Any admin can write the blob and the instructions land in the bot's system context, so the bot trusts only admins its owner appointed. A config naming a bot in someone else's group is ignored. Group settings and a project's side panel show the editor only to the group's host, and only once the host's desk is known to serve that scry (12.5.0 and later, `useDeskSupportsStewardBots`).

Only group admins can set the blob, and the host rejects a blob over 256 KB (measured as the jammed noun, `size-limit` in `desk/app/groups.hoon`). The write is an ordinary `%blob` group action. The host emits no update when the value is unchanged, so `updateGroupBlob` skips a no-op write rather than wait out its timeout.
