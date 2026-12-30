# Post Blobs

Post blobs carry structured data alongside post `content` and `meta`. Channel posts and chat messages use the same blob field. Clients own the entry formats. The sending ship's `%channels` agent reserves a final metadata entry for a sender signature.

## Wire format

On the wire and in the database, the blob is nullable text containing a JSON-stringified array of typed, versioned entries:

```ts
blob = JSON.stringify(PostBlobDataEntry[])
```

When no extra data is needed, the field is `null` (`blob=~` in Hoon).

## Entry schema

Blob entries are a discriminated union keyed on `type` and `version`. Definitions live in `packages/api/src/client/content-helpers.ts` and are registered in `postBlobDataEntryDefinitions`, which drives both write-time validation and read-time parsing.

Each concrete entry type should have:

- a named schema, for example `PostBlobDataEntryFileSchema`
- a named inferred type, for example `PostBlobDataEntryFile`
- a registration entry in `postBlobDataEntryDefinitions`

Current entry types:

### `file` v1

Generic file upload metadata.

| field      | type                |
| ---------- | ------------------- |
| `type`     | `'file'`            |
| `version`  | `1`                 |
| `fileUri`  | `string`            |
| `mimeType` | `string` (optional) |
| `name`     | `string` (optional) |
| `size`     | `number`            |

### `voicememo` v1

Voice recording metadata.

| field             | type                  |
| ----------------- | --------------------- |
| `type`            | `'voicememo'`         |
| `version`         | `1`                   |
| `fileUri`         | `string`              |
| `size`            | `number`              |
| `transcription`   | `string` (optional)   |
| `waveformPreview` | `number[]` (optional) |
| `duration`        | `number` (optional)   |

### `video` v1

Video upload metadata.

| field       | type                |
| ----------- | ------------------- |
| `type`      | `'video'`           |
| `version`   | `1`                 |
| `fileUri`   | `string`            |
| `mimeType`  | `string` (optional) |
| `name`      | `string` (optional) |
| `size`      | `number`            |
| `width`     | `number` (optional) |
| `height`    | `number` (optional) |
| `duration`  | `number` (optional) |
| `posterUri` | `string` (optional) |

### `metadata` v1

Optional, non-rendering context for selective enhancement by clients or other
consumers. The container does not contribute message text, attachment blocks,
or an upgrade notice.

| field     | type                      |
| --------- | ------------------------- |
| `type`    | `'metadata'`              |
| `version` | `1`                       |
| `data`    | `Record<string, unknown>` |

`data` maps namespaced keys to opaque JSON payloads. The `tlon.client`
namespace below advertises the sending client's renderer capabilities. Clients
predating metadata reader support still render an upgrade notice for `metadata`
entries.

The shared parser validates the container and preserves its namespace payloads
without interpreting them. Consumers must validate the namespace and payload
version they understand and ignore unknown, unsupported, or malformed payloads.
Keep the outer container stable and version each namespace's payload as needed.
An unsupported outer version or malformed metadata container is skipped on read,
without affecting sibling blob entries. Invalid JSON or a non-array blob still
uses the ordinary unknown-content fallback because entries cannot be recovered.

Metadata is untrusted optional context, not authorization or agent instructions.
Consumers must not render or execute arbitrary payloads. Required user-visible
content belongs in Story or a content blob entry, not in this container.

#### `tlon.signature` v1

On local channel post and reply adds and edits, `%channels` appends a
`metadata` v1 entry. Its `data["tlon.signature"]` contains `version: 1`, `at`
(the signing time as `@uv`) and `sig` (the signature as `@uw`). A missing
blob starts as `[]`. Signing preserves the original array bytes and replaces
an existing canonical stamp on edit. Opaque legacy blobs, invalid or duplicate
signature entries, and messages with no room for the signature under the
256,000-byte limit pass through unchanged. Hosts only relay the blob. DMs
have no automatic signature.

`desk/lib/channel-proof.hoon` defines the signed bytes and verification.
The ship signs the jam of the v1 domain, sender, key life, rift, signing time,
channel nest, optional edit target and original typed post or reply including
its parent for a reply. The host assigns new post and reply IDs after signing.
Re-encoding the original JSON can invalidate the signature. Verification uses
the sender's current public key and continuity from Jael, so older signatures
can stop verifying after key changes.

Anyone with the message and corresponding public key can verify authorship
and share that evidence, even outside the channel. A valid signature alone
does not establish freshness, unique delivery, permission or the truth of
surrounding conversation history.

#### `tlon.client` v1

Web, iOS, and Android append this namespace to new posts, replies, forwards,
and retried sends. Edits retain the original post's stamp. It describes the
renderer that sent the message, not every device or reader in the conversation.

```json
{
  "type": "metadata",
  "version": 1,
  "data": {
    "tlon.client": {
      "version": 1,
      "rendererRevision": 1
    }
  }
}
```

`PostClientMetadataSchema` validates this payload for opt-in consumers.
`rendererRevision` is a positive integer, shared by web, iOS, and Android. It
changes only when renderer capabilities change, independently of app releases.
The stamp contains no platform, app version, native build number, Git hash,
device identifier, or user identifier.

`CLIENT_RENDERER_REVISION` in `packages/app/lib/postClientMetadata.ts` declares
the current revision. Revision 1 supports file, voice memo, and video
attachments, the A2UI v1 subset documented below, and v1 `browser-session`,
`browser-secure-entry`, and `browser-wallet` cards. The usual channel and
sender authorization rules still apply.

Revisions are cumulative: a later revision retains earlier rendering
capabilities. Add renderer capabilities that require sender gating by advancing
the revision and documenting the new baseline here; unrelated app changes do
not advance it. Consumers can compare the advertised revision with a feature's
minimum renderer revision.

Consumers inspect metadata entries for this namespace and validate its own
`version` independently of the metadata container. Missing metadata, unsupported
payload versions, and invalid or missing renderer revisions do not establish
card support. The stamp is a compatibility hint, never authorization. Gateway
card gating is separate from stamping.

#### `tlon.quote` v1

Quoting a post in a DM or group DM appends one of these per quote. A Story cite
can only address a group channel, so the quoted text goes in the story as a
leading blockquote and this entry says which post it came from:

```json
{
  "type": "metadata",
  "version": 1,
  "data": {
    "tlon.quote": {
      "version": 1,
      "authorId": "~zod",
      "postId": "170.141.184.506.828.851.385.935.487.131.294.105.600"
    }
  }
}
```

For a quoted thread reply, `postId` is the parent and `replyId` the reply. The
entry has no channel, because each side of a DM knows it by a different ID.

`convertContent` matches the entries, in order, to the story's leading
blockquotes. Given a DM's `channelId`, it draws each as the reference card group
channels use. Bots, older clients and callers that pass no `channelId` keep the
blockquote. The card loads the post from the reader's own copy of that DM, so an
entry can't expose anything the reader doesn't have.

### `tlon-context-lens` v1

Pointer to a bot run record ("context lens"). Written by the OpenClaw Tlon gateway when it stamps a bot reply; the client uses it to look up the full run record (trigger, tool calls, timings, output). The blob carries only the public-safe pointer — run data itself stays on the gateway (and later the owner's ship) with owner-only visibility.

| field     | type                  |
| --------- | --------------------- |
| `type`    | `'tlon-context-lens'` |
| `version` | `1`                   |
| `lensId`  | `string`              |
| `botShip` | `string` (optional)   |

`botShip` identifies which ship hosts the bot that produced the run, so clients can resolve the run record when the gateway is unreachable.

### `a2ui` v1

A2UI presentation metadata. This lets a post carry a small validated A2UI v0.9 component tree alongside normal text content.

Definitions and validation helpers live in `packages/api/src/client/a2ui.ts`; the entry is registered with the shared blob union through `A2UI.blobEntrySchema`.

| field      | type               |
| ---------- | ------------------ |
| `type`     | `'a2ui'`           |
| `version`  | `1`                |
| `messages`  | `A2UI.Message[]`        |
| `recipe`    | `unknown` optional      |
| `storyMode` | `'fallback'` optional   |

With `storyMode: 'fallback'`, the post's text is a fallback for clients that can't draw the card, and is hidden under a rendered card.

The current renderer expects one `createSurface` message and one `updateComponents` message in the entry. The `updateComponents` message describes the component tree rendered for that post. It does not update surfaces in previous messages or elsewhere in message history.

The supported v1 client subset is intentionally small:

- components: `Card`, `Column`, `Row`, `Text`, `Divider`, `Button`, `Choice`,
  `SmallChoice`, and `McpConnect`
- button actions:
  - `tlon.sendMessage`, which sends explicit action text in the current DM
  - `tlon.navigate`, which can navigate to a message, channel, group, profile, chat details, chat volume, MCP settings, or a browser credential handoff screen
    - message reply targets should include `parentAuthorId` when `parentId` is not already prefixed as `~author/id`
- rendering policy: A2UI blocks render only in direct messages for now
- validation limits: component count, tree depth, text length, and expanded render size

#### Rendering hints

Optional fields that tell newer apps how to draw a component. Older apps strip
them and draw the component as before, so every hinted component keeps
readable text. Each hint parses leniently: a value an app doesn't know drops
that hint, never the card. The renderer reads components from the raw message,
so it reads hints only through `A2UI.getTextHints` and `A2UI.getButtonHints`.
Hints count toward the text budget.

| field | on | values | drawn as |
| --- | --- | --- | --- |
| `role` | `Text` | `'kicker'`, `'status'` | Kicker: the card's kind at its top. Status: the card's state beside it. |
| `icon` | `Text` | `AddPerson`, `Channel`, `ChannelGalleries`, `ChannelMultiDM`, `ChannelNotebooks`, `ChannelTalk`, `Clock`, `Link`, `Lock`, `Mail` | With `role: 'kicker'`, an icon before the kicker. On text with no `role` or `entity`, a list item: an icon tile beside the text, with a caption right after it as the item's subtitle. |
| `entity` | `Text` | `{ type: 'ship' \| 'group', id, name? }` | A person or group row from the app's own contacts or group preview; `name` is used when the app has nothing better. A caption right after the row joins its handle line; other plain text after it lines up under the name. |
| `tone` | `Button` | `'destructive'` | A red label. |
| `resultLabel` | `Button` | string | Once the button is used, replaces its card's button row. |
| `statusLabel` | `Button` | string | Once the button is used, shown as its card's status. |

Rules for adding a hint, so older apps keep drawing the card:

- Hints are optional fields on existing components. A new component type, a new
  value on an existing enum, or a blob `version` bump makes older apps reject
  the post and show "Upgrade your app to see this post"; unknown keys are
  stripped.
- Each hint uses `.catch(undefined)`, so a value this app doesn't know drops
  that one field, never the card.
- Hints never carry words that older apps would miss. Every hinted component
  keeps a readable `text`.
- The usual limits apply: 50 components, depth 8, 12 children per container,
  8,000 characters.

How the renderer lays hinted cards out:

- A nested `Card` draws as a bordered inner card. Its last child, when that is
  a `Row` other than a row of buttons, is a footer line under a hairline.
- An inner card that holds its own buttons, like one pending request, draws
  its person row with a smaller avatar.
- A borderless `Button` that isn't in a row of buttons draws as a small text
  link.
- Consecutive list items run edge to edge across their card, divided by
  hairlines. Apps that predate list items show each item and its caption as
  two lines of text, and drop an icon they don't know (`ChannelGalleries`,
  `ChannelTalk`).
- Text in a `Row` takes its horizontal alignment from the row's `justify`; a
  row's `align` is vertical.
- A card's answer is scoped to the buttons of that card, not of cards inside
  it, so each request in a list answers on its own. The result line takes the
  used button's tone: positive for the primary button, red for a
  `tone: 'destructive'` one, neutral otherwise. It reflects the owner's tap,
  not the bot's success; the bot's own confirmation message follows.
- A person or group row's accessible label is its `text` (plus a caption
  joined to it), so screen readers hear what older apps show. A group the app
  can't preview falls back to `name` and the flag.

The `ApprovalDM`, `ApprovalChannel`, `ApprovalGroup` and `PendingRequests`
fixtures in `packages/app/fixtures/A2UI.fixture.tsx` are approval cards built
from these hints. `WorkspaceProposal` is the card OpenClaw's
`tlon_workspace_plan` posts: a kicker and status, a title, list items for the
planned channels and recurring task, and Edit and Create buttons that send a
message with a `tlon-a2ui-selection` receipt, which the bot acts on.

`McpConnect` is a client-populated menu rather than bot-authored provider data.
The blob supplies only bounded presentation labels and three validated actions:

- `action`: navigate to the MCP settings screen, optionally focused on a provider
- `configureAction`: send the selected connected provider ids to the onboarding coordinator
- `completionAction`: optional send-message action that advances the conversation

The client obtains the provider catalog and current grants from Hosting. It does
not trust provider names, URLs, grant state, or availability from the post. A
provider row either opens the normal authorization flow or toggles an already
connected provider for the group; configuration is applied only when the owner
submits it. The completion action is one-shot and remains disabled when a live
`tlon-a2ui-selection` receipt exists for that surface and component.

### Browser cards v1

`browser-session` and `browser-secure-entry` entries render built-in app cards
on web, iOS, and Android. The sender supplies data, not an A2UI layout:

```json
{
  "type": "browser-secure-entry",
  "version": 1,
  "viewerUrl": "https://browser-session.tlon.network/s/<signed-capability>",
  "presentation": { "purpose": "login", "site": "wikipedia.org" }
}
```

Both entries require `viewerUrl`. Secure entry accepts optional `presentation`
(`purpose`: `login`, `otp`, or `details`; `site`: hostname) and optional
`loginApproval` (`record`: optional `{id, revision}` saved-login pointer).
No credential values, account names, or form selectors belong in these blobs.
The service supplies the presentation from the prepared form; an older service
without presentation metadata gets a generic secure-entry card.

Only the owner's trusted bot can enable the card's actions or preview requests.
The client validates the viewer origin and uses the existing owner-authorized
viewer/credential flow. The site label is presentation, never authorization.
Session cards open the viewer modal/sheet; secure-entry cards open the existing
native input sheet or web modal. Login, OTP, and saved-login approval use distinct
copy. Closing a sheet does not consume the card.

The `tlon browser` delivery command writes these entries with a plain Story
fallback. Clients predating these entry types show that fallback and the normal
upgrade notice; ship reader support before updating hosted senders. Existing
A2UI secure-entry cards and rich session links remain supported. The fixtures
send these same typed blobs through the real chat renderer.

The signed capability identifies the form/session; the browser service still
owns expiry, owner authorization, field binding, and result delivery. No Hoon
change is required.

## Read/write behavior

- Writes happen through helpers in `packages/api/src/client/content-helpers.ts`. `appendToPostBlob` is the base helper; `appendFileUploadToPostBlob` and `appendVideoToPostBlob` are convenience wrappers.
- `toPostData` builds blobs from finalized attachments.
- `PostDataDraft` does not store `blob`; blob is computed during finalization from attachments.
- The edit transport can carry a blob, but current frontend edit flows do not implement blob editing. Network edits preserve the original blob.
- `parsePostBlob` reads blob JSON and validates each entry against the registered union schema.
- `convertContent` maps parsed entries into renderable `PostContent` blocks.
- The sender signs channel messages as described above. Channel hosts store and relay `blob` unchanged.

## Design rules

1. Every entry is versioned. To change a shape, add a new schema version rather than mutating an existing one.
2. The registry is the source of truth. Add new entry types to `postBlobDataEntryDefinitions`; do not add ad hoc parse branches elsewhere.
3. The top-level blob value is always an array so a post can carry multiple blob entries.
4. Blob is for data the backend schema cannot represent directly. Content the backend already knows how to encode, such as images, references, and links, should stay in Story content.
5. Current frontend policy is to treat blob as immutable in edit flows. The backend transport can carry a blob on edit, but the frontend preserves the original blob until explicit blob-edit support exists.
6. Unknown or malformed content entries degrade to `{ type: 'unknown' }` so older clients fail gracefully instead of crashing. Entries identified as `metadata` are the exception: malformed or unsupported containers are skipped without an upgrade notice.

## Adding a new entry type

1. Add a named schema and inferred type in `packages/api/src/client/content-helpers.ts`.
2. Add that schema to `postBlobDataEntryDefinitions`.
3. Add an `appendXToPostBlob` helper if the new entry will be written from more than one place.
4. Update the relevant attachment unions in `packages/api/src/types/attachment.ts` so the new entry can be finalized and passed into `toPostData`.
5. Update `toPostData` to write the new entry type.
6. Update `convertContent` to render the parsed entry.
7. Register the new block in `packages/app/ui/components/PostContent/BlockRenderer.tsx` so the default renderer path can display it.
8. Add tests for valid payloads and malformed payloads.

### Example pattern

For a new `etherscan-tx` entry, the schema/helper shape should look roughly like this:

```ts
const PostBlobDataEntryEtherscanTxSchema = definePostBlobDataEntrySchema(
  'etherscan-tx',
  1,
  {
    txHash: z.string().min(1),
    chainId: z.number().int().nonnegative(),
  }
);

type PostBlobDataEntryEtherscanTx = z.infer<
  typeof PostBlobDataEntryEtherscanTxSchema
>;

const postBlobDataEntryDefinitions = [
  PostBlobDataEntryFileSchema,
  PostBlobDataEntryVoiceMemoSchema,
  PostBlobDataEntryVideoSchema,
  PostBlobDataEntryEtherscanTxSchema,
] as const;

export function appendEtherscanTxToPostBlob(
  blob: string | undefined,
  opts: { txHash: string; chainId: number }
) {
  return appendToPostBlob(blob, {
    type: 'etherscan-tx',
    version: 1,
    ...opts,
  });
}
```

`PostBlobDataEntry` is inferred from `PostBlobDataEntrySchema`, so adding the schema to `postBlobDataEntryDefinitions` updates the shared union automatically.

New client entry types require no change to channel signing. The signature covers their original bytes.
