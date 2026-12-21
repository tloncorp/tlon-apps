# Connecting systems to Harness

Clients connect to conversations on the ship. Choose an interface based on
whether you need a full client, a chat connector, a tool, or a single input.

## Choose a boundary

| Need | Boundary | What it provides |
|---|---|---|
| Interactive agent client, editor, or service | ACP | Sessions, replay, prompts, cancellation, configuration, and live updates |
| Bidirectional conversation surface | Hand protocol over ACP or native nouns | Bindings, source-event deduplication, queued turns, and publication receipts |
| Small HTTP producer | Webhook | Fast admission of a text prompt into a named session |
| Another app on the same ship | Gall poke, watch, and scry | Typed nouns with no JSON or HTTP dependency |
| Scheduled work | `%timer-set` action | A durable Behn wakeup that admits a prompt later |
| Another Urbit | `%harness-a2a-0` | Typed asks tied to ship identity and an explicit peer grant |
| Remote tool service | MCP | Global endpoint registry plus per-conversation capability grant |

Use ACP for a full client and [hands](hands.md) for chat connectors that need
source identity and delivery tracking. Other interfaces serve narrower needs.

## ACP over authenticated Eyre

HTTP clients connect directly to the ship's ACP API. `harness/hand` is a method
on that API. The local JavaScript bridges are optional.

Each client opens a unique connection in `%acp`, sends JSON-RPC frames to its
agent queue, and watches or polls its client queue. Frames have monotonically increasing
sequence numbers and are acknowledged cumulatively. A client reconnecting to
the same identifier resumes its unacknowledged queue; a new page should choose
a fresh identifier.

The browser uses these endpoints:

```text
PUT /~/channel/<channel>                         poke %acp with %acp-action-1
PUT /~/channel/<watch-channel>                   subscribe to /v1/<connection>/client
GET /~/channel/<watch-channel>                   receive Eyre server-sent events
GET /~/scry/acp/v1/<connection>/client.json     read outbound frames
```

Use `Cache-Control: no-cache` or a query nonce for polls. The poke actions are
`open`, `send`, `ack`, and `close`; see `desk/sur/acp.hoon` for their exact noun
shape. Initialize the JSON-RPC connection before invoking session methods.

The browser uses a separate disposable watch channel and retains polling as a
fallback. Eyre's `ack` action acknowledges event IDs (starting at zero); the ACP
`ack` poke acknowledges message sequences (starting at one). They are separate
cursors. A lost watch does not justify replaying a command. See
[browser delivery and regression checks](performance.md#browser-idle-work-and-subscriptions).

For clients that launch a local agent process and speak stdin/stdout, the
optional dependency-free bridge exposes the same connection as NDJSON:

```sh
SHIP_URL=http://localhost:8081 \
SHIP_CODE=your-ship-code \
ACP_CONNECTION=my-editor \
node acp/harness-acp.mjs
```

Its stdin and stdout carry only ACP frames. Use a distinct
`ACP_CONNECTION` for each simultaneously running client.

The [ACP reference](acp.md#methods) lists session, configuration, provider,
tool, and hand methods.

`session/prompt` returns after the admitted turn reaches a terminal state.
Observe `session/update` notifications for the admitted user item, tool
progress, and answer. Admission is durable before provider inference begins.

Clients need not own the prompt to inspect the run. For example:

```json
{"jsonrpc":"2.0","id":10,"method":"harness/session/snapshot","params":{"sessionId":"research"}}
{"jsonrpc":"2.0","id":11,"method":"harness/session/snapshot","params":{"sessionId":"research","since":42}}
{"jsonrpc":"2.0","id":12,"method":"harness/session/fork","params":{"sessionId":"research","name":"alternative","eventCount":39}}
```

Use an actual completed assistant entry's `eventCount` as the branch point.
Snapshots report phase, revision, recent transcript entries, model, usage,
origin and a history cursor. Use `harness/session/history` for older pages. `entries: null` means the supplied revision is unchanged, not an empty
transcript. Keep the prior entries. Event counts survive context compaction.

`session/close` does not cancel work. `session/cancel` explicitly stops the
addressed session even when another connection started it. If a connection's
queue disappears, inspect before repeating a mutation: transport uncertainty
is not proof the ship rejected the action. Optional `clientMessageId` on a
prompt is echoed in `harness_prompt_admitted` with the durable `inputId` for
optimistic-display reconciliation; it is not an idempotency key.

## Native Gall integration

Poke `%harness` with mark `%harness-action-1` and an `action` from
`desk/sur/harness.hoon`. In JSON, a `config` action replaces a conversation's
whole settings and must include `zdr`, its own zero data retention; one
without it is refused. A `new` action may leave `zdr` out, as off. ACP
`harness/session/configure` keeps `zdr` when it is left out.

The published mark `%harness-action` takes an `action-0`, and `%noun` accepts
the same noun for convenient Dojo and development use. Every action is the
same on both marks except `new`, `new-with-suffix` and `config`, whose settings
record holds `zdr` inside its model settings. A `config` with model settings
sets the conversation's zero data retention to theirs; one without keeps the
conversation's own setting. A `new` without model settings starts with it off.
In JSON on `%harness-action`, `zdr` belongs to a complete model record (`url`,
`model`, `headers` and `max-context`), and a record that names `zdr` without a
model field is refused. The head writes `zdr` in every settings record it
reports, so a record read back and edited is sent with `%harness-action-1`.
A conversation's own zero data retention is set with `%harness-action-1`, ACP
`harness/session/configure` or `/zdr`. Send a current-shape `new`,
`new-with-suffix` or `config` only with `%harness-action-1`: `%harness-action`
reads it in the published shape.

A native client can then:

- watch `/session/<session-id>` for `%harness-update` facts;
- scry `/x/sessions` for session ids;
- scry `/x/session/<session-id>` for a derived view;
- scry `/x/events/<session-id>` for chronological events;
- scry `/x/snapshot/<session-id>` for the recent transcript window and cursor;
- scry `/x/head/<session-id>` for a typed noun containing revision, derived
  view, and next decision. Reading this does not execute that decision.
- scry `/x/v1/prompts`, poke `[%prompt-set name body]` and watch
  `/v1/prompt-events` for the layers of the default instructions; the scry
  and the facts carry mark `%harness-prompts-1`. See
  [Soul and shared skills](hosting-contract.md#soul-and-shared-skills).

HTTP projections of those scries are available at:

```text
/~/scry/harness/sessions.json
/~/scry/harness/session/<session-id>.json
/~/scry/harness/events/<session-id>.json
/~/scry/harness/snapshot/<session-id>.json
/~/scry/harness/defaults.json
/~/scry/harness/mcp.json
```

Native actions cover conversations, execution, configuration, timers, skills,
peers, and MCP. Their types live in `desk/sur/harness.hoon`.

`[%fork-at from to at]` branches at a completed, tool-free assistant reply.
It uses the same pure gate as ACP, preserves the immutable history prefix,
and emits the new fork event to native watchers. A Hoon component can import
`/lib/harness-session` and call `inspect`, `snapshot`, or `branch` directly on
session nouns, without Gall, Eyre, a provider, or effect authority. Those gates
are useful for replay checks and rehearsals; they do not admit live work.

`next` in that same library combines the reducer with the request-budget
policy used by the ship. For a different policy, `decide` in `/lib/harness`
takes a view and a pure `~ -> @ud` budget gate; it evaluates the gate only when
inference could run. Provider codecs live in `/lib/harness-provider`, client
JSON in `/lib/harness-json`, and concrete execution bindings in
`/lib/harness-effects`. The head owns the session log.

## Webhooks

`POST /harness-api/webhook/<session-id>` with JSON `{"text":"..."}` admits a
prompt and returns `{"ok":true}`. It does not wait for or return the model
answer; consume the session through ACP, a watch, or a scry.

The webhook is an ingress primitive, not a public authentication scheme. Keep
it behind an authenticated reverse proxy, private network, or a purpose-built
channel adapter when exposing the ship beyond a trusted host.
Sessions with hand bindings reject webhook input; use authenticated hand
observations so an external producer cannot bypass the binding's actor checks.

## MCP client configuration

Settings → MCP stores a global registry of stateless Streamable HTTP servers.
Each entry has a stable id, display name, URL, enabled flag, and endpoint-bound
headers. Grant each server explicitly with `{"mcp":"server-id"}` in the
conversation's tools. A grant permits that server's tools; registration alone
grants nothing. The model uses:

- `list_mcp_servers()` to discover granted, enabled server IDs and names;
- `list_mcp_tools(server)` to request JSON-RPC `tools/list`;
- `describe_mcp_tool(server, name)` to retrieve a full definition from `tools/list`
- `call_mcp_tool(server, name, arguments)` to request JSON-RPC `tools/call`.
  Pass `arguments` as a JSON object string, including `"{}"` for no inputs.

A turn that carries a hand's reference (see
[context and memory](context-and-memory.md)) also lists, after it, the
servers `list_mcp_servers` would return for that turn's speaker, one JSON
object per line (`{"id":…,"name":…}`, so a name cannot add a line). The list
is computed per request from the speaker's current grants and is not saved.
A turn without a reference, a speaker with no granted, enabled server, and a
turn whose reference and list together would pass the reference's
12,288-byte limit get none.

The model discovers a server's current schema only when needed, keeping remote
tool catalogs out of every prompt. `list_mcp_tools` returns a
page of at most 50 tools and 12,000 bytes of summaries (name and a description
clipped to 160 bytes); when every tool on that page has an `inputSchema` object and
their full definitions (name, description and `inputSchema`) also fit 12,000
bytes, it returns those instead,
and its `hint` says which form it returned. `describe_mcp_tool` returns one
tool's full definition. Paging and the 256 KiB bound on a server's catalog are
the same either way. Peer tool discovery always returns summaries. Headers are
sent only to the configured URL.
Through `harness_admin`, a server URL must pass the `curl` destination rule,
be this ship's `%mcp-proxy` registration, or equal the URL already saved for
that server (see [trust boundaries](architecture.md#trust-boundaries)).
Through `harness_admin`, servers list each header by name with `set: true`,
without its value, and an entry sent back without `value` keeps the value saved
for that server under that name while its URL is unchanged (see
[methods](acp.md#methods)). An MCP
request does not follow redirects, so a server that moves its endpoint is
registered again at its new URL.
MCP results return through Iris and become ordinary tool-result events. The
client supports stateless endpoints, not session negotiation, server-sent
notifications or OAuth acquisition. A local `%mcp-proxy` also connects through
a native Gall bridge; see [local discovery](peers.md#local-mcp-discovery).

## Properties integrations can rely on

- Conversations survive client disconnects and agent reloads.
- Waiting on a provider or tool does not block other conversations.
- Inputs retain their source, timestamp, and reply route; branches retain their
  branch point.
- Execution checks current permissions, not just discovered schemas.
- A conversation uses the default model settings (endpoint, model, headers,
  fallback models and context size), including later
  changes to them from its next turn, unless model settings were set in it. A
  turn is one incoming message through every model and tool call to its
  answer, and keeps the model settings its first answer request used (a summary
  request made before it uses the settings in force then). Its instructions and
  tool permissions are its own, copied from the defaults when it starts.
- Zero data retention in the default model settings applies to every
  conversation's requests, including one with model settings of its own: a
  request requires it when the conversation's own setting, its source's (a
  peer conversation's peer defaults, a schedule run's source conversation, a
  subagent's or rehearsal's parent) or the current defaults have it on. The conversation's setting is apart from its model
  settings: changing or clearing its model leaves it as it is. A request already handed over when it changes is not recalled
  (one held for a credential renewal, or queued for or claimed by a connected
  runner). Turning it off does not turn it off for a conversation whose own
  settings have it on. While it is on, a conversation whose model is not on
  OpenRouter stops its turns unless an OpenRouter fallback can take them.
  Asking another ship's bot does not carry the requirement to that ship.

`harness/session/use-default-model` takes `{ "sessionId": "..." }` and removes
the session's own model settings, so it uses the defaults from then on, without
changing that session's instructions or tool permissions. It does not retry
failed work; submit new input or explicitly retry. React derives context
budgets from provider model metadata; the settings do not expose a manual budget
control. Endpoints without published limits use the 800,000-token fallback.

Keep conversation state in Harness; adapters handle their own transport.
