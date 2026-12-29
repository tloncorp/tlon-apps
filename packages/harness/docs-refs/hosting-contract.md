# Hosting boundary, version 1

This contract describes how a hosting service connects to Harness; the hosting
control plane is not included. The host operates the ship. Harness keeps
conversations and owner settings.

## One authority per field

| Field | Authority | Acknowledgement and observation |
| --- | --- | --- |
| Ship identity | Ship identity system | Read the actual ship, never a display name |
| Installed release | Clay plus the assembled release artifact | Host records artifact digest, dependency pins and state versions; installation is acknowledged only after agents load |
| Desired release and rollout phase | Hosting control plane | Separate requested, installed, healthy and rolled-back states |
| Provider/default configuration | Harness durable state | Use the authenticated configure/read APIs; a submitted request is not acknowledgement |
| Conversation overrides, grants and scoped notes | Harness and its Tlon policy adapter | Preserve across upgrades; changing hosting defaults does not rewrite them, but a conversation without a model of its own uses the default model from its next turn |
| Provider credentials | Harness credential state | Provision through explicit credential operations; status exposes presence/validity, never secret values |
| Tlon storage credentials and selection | Native Tlon storage | Harness consumes that selection; no duplicate host or Harness storage form |
| Subscription, invoices and spending entitlement | Billing service | Keep billing facts out of conversation memory; supply an explicit service policy, not forged tool receipts |
| Conversations, accepted work and publication evidence | Harness head and hand ledger | Read durable identities and receipts; never infer completion from HTTP success |
| Infrastructure health and resource limits | Host | Report observations with timestamps and release identity |

A version-1 host record identifies `contractVersion`, `ship`, `desiredRelease`,
`installedRelease`, `rolloutPhase`, and timestamped health observations. Release
identity includes the complete artifact digest, not only a Git revision: the
assembly includes pinned dependencies and generated assets. Credentials are
references/presence flags in that record, not plaintext. Unknown contract
versions require explicit negotiation; they must not be silently normalized.

Write configuration through its owning service and read back the result.
After a timeout, inspect state before retrying. Solaris selects the model
preset for requests that use the included credential.

`hosted-provision` accepts a complete `providerKeys` snapshot, optional
`primary` and `fallbacks` model defaults, and an optional IANA `timezone`
default (for example `America/Los_Angeles` or `UTC`). `primary` is a
`{provider, model}` object; `fallbacks` is an ordered list of those objects.
Read `hosted-capabilities` and `hosted-settings` before choosing the key slots.
If the resulting default is Tlon Default, the snapshot must include a nonempty
`providerKeys.basic`. A missing or empty key in that case returns 400 and preserves the
existing credentials, model selection, and preset.
Each accepted snapshot removes omitted platform keys. An OpenRouter route uses the
OpenRouter slot even when the global selection is Tlon Default.

On desks without `tlonDefaultByCredential`, if the host has only the included
OpenRouter credential and settings report
`apiKeys.openrouter: true` with `basicAvailable` false or absent, keep sending
the included credential as `providerKeys.openrouter` and the preset models
with provider `openrouter`. Keep that slot provisioned until the routes that
depend on it, including pinned conversations and fallbacks, are migrated.
The global selection alone cannot establish that the slot is unused.

Otherwise, on a desk advertising `tlonDefault: true`, send the included
credential as `providerKeys.basic` and any personal OpenRouter credential as
`providerKeys.openrouter`. Publish the managed primary and each fallback
with provider `basic` and their actual OpenRouter model IDs. Both routes
support zero data retention.

On desks advertising `tlonDefaultByCredential`, always send the separate keys.
Harness compares the effective OpenRouter credential with the included key on
the moon. A matching default or pinned conversation follows the provisioned
primary and fallbacks, including subsequent rotations. A personal OpenRouter
key takes precedence over its hosted slot.

A personal primary can include `{"provider":"basic","model":"default"}` in its
ordered fallbacks. This counts as one choice in settings. At dispatch Harness
expands it in place to the current Solaris primary and its backups. Retries use
the ordered routes recorded for that request.

A new ship uses the provisioned primary. A ship following Tlon Default takes
the current preset on provisioning. A ship using its own credential keeps
its selection. An owner can switch
back by writing `provider: "basic"`, `model: "default"`, and `auth: "basic"`
to `hosted-settings` with the current revision. The settings response reports
`basicAvailable` and the resolved `defaultModels`. The host manages the
included key separately from the owner’s editable API keys.

`timezone` initializes the owner timezone only
while it is unset, so re-provisioning never overwrites an owner choice; invalid
timezone names fail provisioning with status 400. Credential snapshots continue
to update platform-owned slots independently. After `%harness` accepts the
provisioning snapshot, `hosted-provision` also enables Context Lens sync on
`%harness-tlon` for the current owner (idempotently, preserving existing Lens
state on re-provision, and leaving Lens off if no owner is set), returning the
adapter's envelope if that step fails.

## Home workspace greeting

`hosted-capabilities` returns `homeWorkspaceWelcome`, the default text for
the bot's first post in the owner's `home-group-chat`. Hosting handles delivery
after the moon joins and checks for the first 30 characters before posting.
Keep the prefix `Welcome! This is your private ` stable across upgrades.
The greeting is separate from the owner DM and the bot's ordinary join message.

## Soul, shared skills and owner timezone

Authenticated Spider requests use `POST /spider/harness/json/hosted-soul/json.json`,
`POST /spider/harness/json/hosted-skills/json.json`, and
`POST /spider/harness/json/hosted-timezone/json.json` with the ship's existing
Eyre session cookie and a JSON object body. All return the hosted envelope
`{"status":200,"body":...}`; inspect its status as well as the HTTP status.
The hosted capabilities response advertises `soul: true`, `skills: true`, and
`timezone: true`. These are owner-authorized configuration operations, not
public content APIs.

`hosted-timezone` reads and updates the owner's IANA timezone. Send `{}` to
read `{timezone, utcOffset, revision}` (`timezone` and `utcOffset` are `null`
when unset); send `{timezone, revision}` with an IANA timezone name or `null`
to set or clear it using the revision just read. Stale revisions return status
409 and invalid timezone names or unknown fields return status 400. The owner
timezone can also be read and set over ACP (`harness/timezone`,
`harness/timezone/set`), through the owner-only `set_timezone` model tool, and
is initialized automatically from the owner's `clientTimezone` in Messenger's
onboarding request when unset.

The default system instructions are seven named layers, the files Tlon's System
Prompts screen edits: `AGENTS.md`, `SOUL.md`, `TOOLS.md`, `IDENTITY.md`,
`USER.md`, `BOOTSTRAP.md` and `MEMORY.md`. Each is a text; an empty layer is
not stored. Unpinned conversations — including new and existing Tlon
conversations — resolve the non-empty layers dynamically at turn time in the
order `AGENTS.md`, `SOUL.md`, `IDENTITY.md`, `USER.md`, `TOOLS.md`,
`BOOTSTRAP.md`, with one blank line between layers and nothing else added (so
a lone layer composes byte for byte), followed by any session-local prompt
suffix (such as Tlon place framing). Conversations with pinned custom
instructions (subagents, peers with `peer-base`, or explicit ACP
`harness/session/configure` prompt edits), as well as legacy non-Tlon ACP
conversations created before live prompt resolution, keep their own
instructions across default edits. (Note: connected runner sessions via
`acp/local-agent-provider.mjs` reject system-message changes with 409 until
their bridge state is reset.) `MEMORY.md` is never part of that
text: every conversation inherits it, shared channels and other ships' DMs
included, and `MEMORY.md` is the owner's private memory. It is stored, read and
set like the other layers and appears on their scry and feed. `USER.md` is
inherited, as OpenClaw gives it to group sessions too.

A turn's request carries more than that text, added by the head as it sends
the request and saved nowhere: the ship's identity and the line naming the
model and its retention routing before it, the owner's timezone in the owner's
private conversations, and, on a turn of a Tlon conversation whose tools
include Skills, a paragraph on working as the owner's agent in Tlon Messenger
after it, with Tlon's product guide in the skills catalog (see
[Tlon instructions and the product guide](tlon.md#tlon-instructions-and-the-product-guide)).
The layers stay as they are, so a stock `AGENTS.md` keeps taking default
updates. Because the paragraph is added as the request is sent, a desk update
that adds or changes it changes the system message of an existing Tlon
conversation's next request, which a connected runner refuses as it does any
instruction change (see the note above).

The inherited text is at most 131,072 bytes, the composed layers together.
A write of a layer, through any surface below, that would make it longer than
that and longer than it was is refused and changes nothing. `MEMORY.md` does
not count toward it. Upgrading a ship moves its earlier single text into
`AGENTS.md`, leaving the other layers empty, so its new conversations inherit
the same text as before; an earlier text over the limit loads as it was, and
may then shrink. Each load derives the inherited text from the layers.

A ship whose `AGENTS.md` layer is still an earlier stock default, byte for
byte, gets the current default on load; a layer that was edited is left alone.
A conversation or saved configuration that holds its own copy of an earlier
stock default is a snapshot, not a follower: the load replaces that exact copy
with the current default once, and later default edits do not reach it.

A layer change, like any change to the defaults, does not rewrite an existing
conversation, with one exception: a conversation serving a peer ship takes the
peer base configuration on each ask it accepts, and with no peer base set that
is the defaults, so it takes the new text on its next ask. A change to the
default model settings reaches every conversation that has no model settings of
its own on its next turn, without rewriting it. A turn is one incoming message
through every model and tool call to its answer; one in progress finishes on the
settings it started with.

Zero data retention (`zdr`) in the default model settings is the exception: it
applies to every conversation's requests, including a conversation with model
settings of its own. A request requires it when the conversation's own setting
(apart from its model settings; see `/zdr`), its source's (see
[ACP commands](acp.md)) or the current defaults have it on, so turning it on reaches the next request,
within a turn too. A request already handed over is not recalled: one held for
a credential renewal, or queued for or claimed by a connected runner. Turning
it off does not turn it off for a conversation whose own settings have it on,
or for the rest of a turn that started with it on. While it is on, a
conversation whose model is not on OpenRouter stops its turns, after trying its
OpenRouter fallbacks, and the reply says why. Asking another ship's bot does
not carry the requirement to that ship.

`hosted-soul`, ACP `harness/defaults` and `harness/defaults/configure`
(`system`) and the Settings editor all read and write the `AGENTS.md` layer.
`harness/defaults/configure` sets no limit on the layer itself, but answers
error `-32602` when the inherited text would pass its limit. The scry
`/defaults.json`, which the Tlon hand creates its conversations from, returns
the composed text in `system` instead.

A same-ship agent reads all seven with the scry `/x/v1/prompts`, which
returns mark `%harness-prompts-1` (`mar/harness/prompts-1.hoon`): a
`prompts:harness`, the `(map prompt-name @t)` holding the non-empty layers.
Scry it as `/v1/prompts/harness-prompts-1`, or `/v1/prompts/noun` for the same
noun. It sets one with the `%harness-action` poke `[%prompt-set name body]`;
empty text clears the layer. A name outside the seven, a text over 65,536
bytes or a set that would pass the limit on the inherited text is refused
with a nack, as is a `[%defaults config]` poke that would; a set that leaves
the layer as it was
changes nothing. To follow changes, it watches `/v1/prompt-events` on
`%harness`: the new subscriber alone first receives one `%harness-prompts-1`
fact holding the whole layer map, and after any event that changes a layer,
whichever surface wrote it, every subscriber receives one fact with the new
map. Each fact replaces the subscriber's copy; after a kick it watches again
and replaces its copy from the fresh map that watch gives. A change to the
map's shape would come as a new mark on a new path version, leaving these as
they are. Foreign ships cannot read, set or watch the layers. The owner
proactivity reviewer ships with the desk outside this map. A same-ship agent
can override it with `[%proactive-wording body]` as described in
[owner proactivity](proactivity.md).

`hosted-soul` exposes the `AGENTS.md` layer as a text body, not a
separate filesystem copy. Send `{}` to read `{body, revision}`; send
`{body, revision}` to replace it using the revision just read. Empty text is
allowed. The result includes the saved text and revision. A text over 65,536
bytes, or one that would pass the limit on the inherited text, returns status
400 and changes nothing. A write changes the instructions conversations
inherit, as above, not provider settings or tool grants.

`hosted-skills` operates on the same shared skills as the Harness skill editor:

| Request body | Result body |
| --- | --- |
| `{}` | Catalog of `{name, desc}` entries, without instruction bodies |
| `{"name":"example"}` | `{name, desc, body, revision}`, or status 404 |
| `{"name":"example","desc":"Purpose","body":"Instructions","revision":""}` | Creates an absent skill and returns its full saved record |
| `{name, desc, body, revision}` | Replaces that skill using its current revision and returns its full saved record |

Tlon's product guide, which the desk ships, is not one of these skills: `{}`
does not list it, and a saved skill named `tlon-product-guide` is read in its
place.

Writes require a revision. A stale revision returns status 409 without changing
content; read again before retrying. An empty revision creates a skill only if
that name is absent. Updates replace one shared skill, never the catalog or
conversation-local skill experiments. Shared changes are available to later
skill reads; existing tool grants remain unchanged. These endpoints do not
delete skills.

Soul text is limited to 65,536 UTF-8 bytes. Skill names are 1–128 bytes,
descriptions up to 1,024 bytes, and instruction bodies 1–65,536 bytes. Requests
allow up to 409,600 encoded JSON bytes to accommodate escaping. Unknown fields
and invalid content fields return status 400; non-object or oversized transport
requests fail before dispatch.

The focused live check uses `tests-js/hosted-content-conformance.mjs` with
`SHIP_URL=http://127.0.0.1:<port>`, `SHIP_COOKIE=/path/to/private-cookie`, and
`HOSTED_CONTENT_TEST_SHIP=<ship-name-without-tilde>`. Run it on a local test ship:
it temporarily edits the soul and creates a uniquely named skill, verifies
read-back and revision conflicts through both HTTP and native ACP, then restores
the soul and deletes only its test skill. It makes no provider calls.

## Conversation models

`POST /spider/harness/json/hosted-reset-models/json.json` with `{}` puts every
conversation that may follow the default model back on it, as `/model default`
in each would: Tlon conversations, the owner's direct sessions, schedules' runs
and conversations a webhook posts into. A session whose saved model route is a
connected runner (`connected://…`), whether or not that runner is still
registered, a peer's, a delegated, another hand's and the running proactive
review's session keep their own model, as does a fork of a peer's or a
delegated session, which copies its source's history. A conversation where
`/model default` would be refused, because its requests require zero data
retention (by its own setting, the defaults' or its source's) and the default
model is not on OpenRouter, keeps its model too. Each keeps its instructions,
history, tool permissions and its own zero data retention setting; a turn in
progress finishes on the settings it started with, and nothing is retried. The
answer, in the hosted envelope, is `{conversationsReset, defaultRefused}`: the
number of conversations changed and the number kept because `/model default`
would be refused there; a second reset changes none. `{"dryRun": true}`
changes nothing and answers the numbers a reset would give now. Any other field, or a `dryRun` that is not a boolean, is refused with
status 400 and changes nothing. The hosting side must allow the
`hosted-reset-models` thread name. The hosted capabilities response advertises
`modelReset: true`.

## Token usage

`POST /spider/harness/json/hosted-token-usage/json.json` with `{}` returns the
tokens every model request on the ship used in the current UTC month, in the
hosted envelope. The body has the shape of OpenClaw's gateway report
(`GET /tlon/token-usage`), so hosting can relay either runtime's to the same
reader:

```json
{
  "updatedAt": 1795996800000,
  "startDate": "2026-11-01",
  "endDate": "2026-11-30",
  "keyAttribution": "unavailable",
  "totals": { "input": 30, "output": 12, "cacheRead": 0, "cacheWrite": 0, "totalTokens": 42 },
  "byProvider": []
}
```

The month is fixed; the request takes no date range. `startDate` is the first
day of the month and `endDate` today, both inclusive UTC dates, and `updatedAt`
is the read's time in Unix milliseconds. The count covers every conversation,
peer and scheduled ones included, compaction summaries and memory capture,
whichever credential served them, so it is not usage against an allowance.
`input` and `output` are the prompt and completion tokens providers reported;
providers count cached input within the prompt, so the cache fields are zero.
The count is kept as requests finish, never partial, so there is no
`cacheStatus`. It starts at zero with each month, and on a ship upgraded
during a month it counts from the upgrade. The hosted capabilities response
advertises `tokenUsage: true`.

## Health and failure

Report head availability, Tlon Activity/head/publication subscriptions,
admission backlog, uncertain publications, resource pressure and optional
executor availability separately. A single green HTTP check is insufficient.
`delivered` means the concrete adapter's documented receipt, not that a human
read a message. A provider or executor outage must not erase accepted work or
make unrelated native commands unavailable. Billing suspension must have an
explicit admission policy; it must not invent successful or failed external
delivery evidence.

Harness does not enforce private-network isolation. Iris does not validate DNS
answers against pinned public-IP connections; hostname checks are insufficient.
Hosts that require egress restrictions must supply them.

## Release acceptance

A pilot must cover fresh installation, migration of saved defaults and scoped
grants, accepted work across restart, missing optional executors, provider
outage, using disposable fake ships or newly provisioned moons. Do not copy or
restore piers. Code rollback is not state rollback: once a migration changes
persisted nouns, only a compatible release may load them. Harness deployment
changes only the Harness desk; native integrations use existing interfaces.

## Operational measurements

Measure admission acknowledgement and stop acknowledgement separately from
provider latency and destination delivery. For empty, active and long-lived
conversations, collect replay time, idle events,
allocated/live loom, durable state growth and incremental per-conversation
cost. Record release identity, workload size and host resource allocation with
the measurements. Medians alone hide interruption and long-history tails;
include distributions and failure cases.
