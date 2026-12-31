# ACP boundary

Clients use Agent Client Protocol (ACP) to reach Harness. The `%acp` Gall agent
carries JSON-RPC frames; `%harness` handles conversations. The browser and stdio
adapter use the same interface.

```text
browser ─┐
editor ──┼─> independent %acp queues ─> %harness sessions
service ─┘
```

Each connection has separate, ordered client and agent queues that survive
reloads. Clients acknowledge consumed frames; Harness acknowledges admitted
inputs. Connections cannot consume one another's updates. Connection ids
starting with `admin--` are reserved for administrative calls: a request on
one that does not decode as an administrative call is refused.

Queue admission is bounded by both count and bytes: 1,024 frames and 4 MiB per
direction on one connection, with 8,192 frames and 16 MiB across all connections.
Individual frames are limited to 1 MiB.
Acknowledgements release space. Full queues reject new frames; closing a
transport allows its queues to be discarded without deleting conversation
history. After a missing response, inspect saved state before retrying a write.

## Protocol surface

### Conversation commands

Send commands as ordinary `session/prompt` text. Harness advertises `/help`,
`/status`, `/model`, `/models`, `/zdr`, `/context`, `/compact`, `/new`, `/memory`, `/remember`, `/forget`, `/work`, `/proactive` and
`/stop` using ACP's `available_commands_update` on
session creation, load, and resume. The list, each entry's `input.hint` and the `/help` reply are generated from the commands' declarations in `sur/harness-command.hoon`, which also drive how a message is read. React, native `%send`, and all conversation
hands use the same command interpreter; adapters do not implement command logic.

| Command | Effect |
| --- | --- |
| `/help` | List each command as it is typed, with what it does. |
| `/status` | Show provider/model, the count of tool grants the turn can use, recorded token usage, whether the next request requires zero data retention and whose setting asks for it, and a safe description of the last failure. |
| `/model` | Show the conversation's provider and model, whether they are the default, and whether the next request requires zero data retention and whose setting asks for it. |
| `/model <id>` | Select a listed model from the current provider. Later default changes no longer move it, except that zero data retention on in the defaults still applies. Refused while zero data retention is on and the current provider is not OpenRouter. |
| `/model <provider>/<id>` | Select a listed model from a configured provider. Later default changes no longer move it, except that zero data retention on in the defaults still applies. Refused while zero data retention is on and the provider named is not OpenRouter. Use `openrouter/<vendor>/<id>` for OpenRouter. For example, choose `openai/gpt-6.1-sol` for OpenAI directly or `openrouter/openai/gpt-6.1-sol` through OpenRouter. |
| `/model default` | Use the default provider and model settings, including later changes to them. The conversation's zero data retention stays as it is. Refused while zero data retention is on and the default provider is not OpenRouter. |
| `/models` | List the connected providers, marking the conversation's current one. `/model list` is the same. |
| `/models <provider> [page\|all]` | List the provider's models as the `<provider>/<id>` strings `/model` takes, sorted by id, 20 per page (pages 1 to 1,000,000), or all of them in one reply. Refused while zero data retention is on and the provider named is not OpenRouter, as `/model` would refuse its models. The catalog is the one selecting the provider would use. Only conversation hands can deliver the list; an ACP prompt or the local UI gets a refusal and can use `harness/provider/models`. |
| `/zdr` | Show whether the next request requires zero data retention and whose setting asks for it. |
| `/zdr on` / `/zdr off` | Require zero data retention for this conversation, or stop requiring it. `/zdr on` is refused when the model the conversation would use next is not on OpenRouter; `/zdr off` is not. When the defaults or the conversation's source require it, `/zdr off` says that requests here still do. |
| `/context`, `/context long`, `/context default` | Inspect the estimate, budgets and compaction usage. The owner can switch between the full model window and the default working window. |
| `/compact` | Summarize older complete exchanges through the configured summary route; retain the recent turn and full transcript. |
| `/new` | Start a new session in this conversation: later requests carry no earlier message or checkpoint. Settings, memory, schedules and the full transcript are kept. See [starting a new session](context-and-memory.md#starting-a-new-session). |
| `/memory [query]` | Inspect or search the memories this conversation sees. |
| `/memory off` / `/memory on` | Disable or enable shared memory for this conversation and its descendants. |
| `/remember <name> <text>` | Save or correct a shared fact. |
| `/forget <name>` | Forget a shared fact; earlier messages and checkpoints are retained. |
| `/work` | Inspect and manage work; protected changes need confirmation. See [work commands](work-control.md). |
| `/proactive`, `/proactive on`, `/proactive off` | In the owner's DM with the bot, show what proactive review decided, or turn its unprompted messages on or off. Anyone else is refused. |
| `/stop` | Cancel the current turn, the subagents it started, and queued hand work; acknowledge locally. |

Only `/compact` calls a model. Work management requires current owner or scoped
workspace authority; the other commands require no tool grant. Model changes retain
the conversation's instructions, history and tool permissions.

`/model <id>` and `/model <provider>/<id>` require an exact match in the
selected provider's catalog. This applies to hands, ACP and the local UI.
An unlisted ID, including an alias or routing suffix, leaves the current
settings unchanged. The same applies if the catalog cannot be read or the
provider or credential changes during the check. Automatic token renewal
for the same login keeps the check valid. A later model choice or
reset in the same conversation supersedes an earlier lookup across clients.
Editing the system prompt or tool grants leaves the lookup active.
Use `/models <provider>` from a hand to
find a listed ID. For custom endpoints, configure the model in Settings.
`/model default` works without a catalog lookup. The provider can still
reject a listed model when the conversation sends a real request.

Selecting another model or provider sets the same 800,000-token context fallback as
the settings client, even when the model's own window is known. A later catalog
response can replace this fallback when capacity is known for the selected model
and authentication route. `/model <id>` and `/model <provider>/<id>` keep the
fallback models of the model the conversation would use
next, and `/model <id>` its endpoint and headers too; `/model default` takes all
of them, and the context limit, from the defaults at each turn. Zero data
retention is the conversation's own setting, apart from its model: `/zdr on`
and `/zdr off` set it, no model change sets or clears it, and choosing a model
does not copy the defaults' setting. A turn is one
incoming message through every model and tool call to its answer; it keeps the
model settings its first answer request used, so a change made while it runs
takes effect on the next turn. A summary request made before that first
request, to bring the conversation under its context budget, uses the settings
in force then. Every model request requires zero data retention when the
conversation's settings, the current defaults or the conversation's source have
it on, so while any does, `/model <id>`, `/model <provider>/<id>` and
`/model default` refuse a model whose provider is not OpenRouter. `/status`,
`/model` and `/zdr` show whether the next request requires it and whose setting
asks for it: `on (this conversation)`, `on (default)`, `on (its source)`, or
`on` when the conversation and the defaults both do.

A conversation's source is where its work comes from. A conversation that a
peer's request opened follows the peer defaults' zero data retention, read at
each request. A schedule's run follows its source conversation while its
schedule exists, and a subagent or rehearsal follows its parent; each source
counts by its own setting or, in turn, its own source. A run and a peer
conversation start with their own setting off; a subagent and a rehearsal
start with their parent's. A fork, including a fork at a point, keeps the
setting it copied, and starts with it on when the conversation it was forked
from requires it then, by its own setting or its source; after that it is
independent and follows nothing. A rename
keeps the conversation and its source. When the requirement rises on a
conversation whose model is not on OpenRouter, the request goes to an
OpenRouter fallback when there is one; otherwise it fails as other privacy
refusals do, and a peer receives the public failure text.
Changing the setting changes the conversation, so in a shared conversation only
those who may change its settings can use `/zdr on` and `/zdr off`.

Snapshots expose selected shared memories as `memory: [{name, body}]`. Edits append
`memory-set` events (`body: null` forgets) alongside the command reply.
See [shared memory](context-and-memory.md#shared-memory) for limits.

Only an exact `/stop` (ignoring surrounding whitespace) interrupts active work.
Other commands submitted through ACP while busy get the normal busy error.
While an ACP model selection awaits its catalog, the same session rejects
native `%send` input except for `/stop`. Hands queue input until settlement.
Hand authorization and source-event deduplication happen before interruption
so replaying an old stop cannot cancel a newer turn. Admission/storage limits
still apply. Cancellation fences late results but cannot undo external actions
already started.

Commands are recognized only at human ingress, not in model/tool output, timers
or subagent instructions. Lowercase slash words reserve the command namespace.
A message is a command when it reads as one of a command's declared forms, up
to the end of the message. Text that names a command without reading as it
replies with that command's usage, `Usage: /<name>` and its hint, and changes
nothing; any other slash word, and the Tlon hand's commands outside the
owner's DM, reply with help guidance. Paths such as `/tmp/file` and `//`
escapes remain ordinary text. Each accepted command records its input and a
`command-completed` audit event linked by input ID. Successful `/compact` instead
records its acknowledgement in `checkpoint-completed`, following the frozen
`lcm-planned` event. `/new` records a `context-reset` event before its input;
the event has no transcript row. A hand's `/models <provider>` input records nothing and
settles with no publication; when the catalog returns, its list or failure
joins the hand's queue as a new input, recorded as the `/models` command and
its `command-completed` reply once the conversation is idle. A hand's checked
`/model` input does the same with the catalog's verdict on the name. Once the
conversation is idle, the command is evaluated again as it would be then, so a
refusal that has become true wins, and the change is recorded with its
`/model` command and reply. The
conversation stays available during a hand's lookup. Hand replies wait for
an active ACP or local model selection to finish. Replies appear in the shared transcript and ordinary
ACP/hand output. Summary usage is included in cumulative usage and separately
reported as `compactionUsage`; failed summaries retain the prior context and do
not automatically retry. See the [ACP slash-command protocol](https://agentclientprotocol.com/protocol/v1/slash-commands).

### Methods

- `initialize`
- `session/new`
- `session/list`
- `session/load`
- `session/resume`
- `session/close`
- `session/delete`
- `session/prompt`
- `session/cancel`
- `session/update` for user and assistant messages, tool calls, and results

Harness extensions use the same JSON-RPC connection:

`session/list` orders conversations by durable modification time, descending,
and includes `modifiedAt` as Unix milliseconds. Reads do
not modify this timestamp. Creation, accepted input, results, configuration and
rename do; deletion removes the index entry. An unavailable modification time
is null.
The GUI searches conversation names across the list and shows 20 matches at a
time, with explicit loading of additional matches. That name filter does not
read bodies; **Search content** uses the separate indexed corpus methods below.

- `harness/status`
- `harness/tools`
- `harness/skills` — names and descriptions of saved shared skills. This list
  can be empty even when a [Tlon turn](tlon.md#tlon-instructions-and-the-product-guide)
  includes the built-in product guide, browser or document inspector skills.
  The model uses `read_skill` to read skills in its current catalog. When this
  list is empty, `harness_admin` adds a `note` alongside the model's `result`
  explaining where to read built-ins. The editor still receives the saved
  skills array.
  A saved skill takes precedence over a built-in with the same name.
- `harness/skill` — read one saved shared skill by `name`, including instructions and revision.
- `harness/skill/save` — owner save with `name`, `desc`, `body`, and `revision`.
  Creation requires an empty revision; updates require the revision from the last
  read. Conflicts leave the current skill unchanged. Names are 1–128 UTF-8 bytes,
  descriptions at most 1024, and instructions 1–65536. No Markdown parsing or
  tool-permission changes occur when saving.
- `harness/skill/delete` — owner deletion by name and matching revision.
  Settings exposes these shared instructions in a themed plain-text editor;
  attributed shared facts remain a separate resource.
- `harness/defaults`
- `harness/defaults/configure` — here and in `harness/defaults`, `system` is
  the `AGENTS.md` layer of the default instructions, not the composition new
  conversations inherit; see
  [Soul and shared skills](hosting-contract.md#soul-and-shared-skills).
  Through `harness_admin`, `url` must be a known provider's endpoint or the
  URL already saved.
- `harness/summary-models` — `{compaction: config|null, lcm: config|null, note?: string}`.
  A null override selects the session model for summaries. Dreaming uses
  the default model when `lcm` is unset. The note explains these defaults
  independently of LCM indexing.
- `harness/summary-models/configure` — accepts `{models: {compaction, lcm}}`;
  null clears that override. Credentials use the existing store.
  Through `harness_admin`, each model's `url` must be a known provider's
  endpoint or the URL already saved for that model.
- `harness/corpus/status` — indexed record/conversation counts, indexing lag and epoch.
- `harness/corpus/search` — `{query, cursor?, limit?}`; ≤512 query bytes and
  1–64 results (default 16). Returns `{hits, cursor, complete, status}`.
- `harness/corpus/read` — `{scope, eventCount, offset?}`; returns a UTF-8-safe
  ≤12,000-byte body chunk, record metadata and nullable `nextOffset`.
- `harness/corpus/expand` — same address fields; returns summary `depth`, up to
  16 immediate `sources` and nullable `nextOffset`. Follow child summaries
  explicitly to reach original records.
- `harness/corpus/rebuild` — explicitly resets the disposable index and queues
  bounded backfill; source scope IDs survive, old cursors do not.
- `harness/search/status` — conversation and workspace index status, backlog and
  Notes availability. These unified search methods are owner-only.
- `harness/search/query` — `{query, cursor?, limit?}`; merges conversation evidence,
  accepted artifact history and current projects/tasks. Artifact revisions are
  grouped before pagination; hits include `matchCount` and `currentMatches`.
- `harness/search/versions` — `{kind: "artifact", id, query, searchToken, offset?, limit?}`;
  expands only the matching accepted revisions of a grouped hit.
- `harness/search/read` — `{kind, id, query, searchToken, revision?, offset?}`;
  bounded, read-only matched source content. Stale tokens and unavailable Notes
  content fail closed. Conversation source reading still uses corpus methods.
- `harness/session/use-default-model` — make an existing session use the
  default model settings, including later changes, without changing its
  instructions or grants; does not retry work.
- `harness/models/reset` — `{dryRun?}`; records in every conversation that may
  follow the default model the change `harness/session/use-default-model`
  records, which leaves the session's own `zdr` as it is, and answers
  `{conversationsReset, defaultRefused}`: the number changed and the number that
  kept their model because the `/model default` command would be refused
  there: their requests require zero data retention (by their own `zdr`, the
  defaults' or their source's) and the default model is not on OpenRouter.
  With `dryRun: true` it changes nothing and answers the numbers a reset would
  give now. Any other field, or a `dryRun` that is not a boolean, is `-32602`
  and changes nothing. A session whose saved
  model route is a connected runner (`connected://…`), whether or not that
  runner is still registered, a peer's, a delegated, another hand's and the
  running proactive review's session keep their own model, as does a fork of a
  peer's or a delegated session, which copies its source's history; these are
  not counted in `defaultRefused`. It does not retry work; a turn in progress
  finishes on its settings.
- `harness/mcp/servers`
- `harness/mcp/configure` — through `harness_admin`, each server's `url` must
  pass the `curl` destination rule, be this ship's `%mcp-proxy` registration,
  or equal the URL already saved for that server id; one entry that fails
  refuses the whole call.
- `harness/session/config`
- `harness/session/configure` — the model fields (`fallbacks`, `url`,
  `model`, `headers`, `max-context`) are optional. A call with `url`, `model`,
  `headers` and `max-context` is complete and taken as written: missing
  `fallbacks` means none. `zdr` is the session's own setting, not a model
  field: a call that leaves it out keeps it, `true` sets it and `false`
  clears it. A call with only `zdr` changes nothing else: the session keeps its
  model settings, instructions and grants, and `tools` is not required. The
  session's requests also require zero data retention while the defaults do.
  `harness/session/config` always includes `zdr`, the session's own setting,
  so a record read and sent back does not copy the defaults'. The native
  `%harness-action-1` `config` in JSON has no session at hand: it replaces the
  whole record and must include `zdr`, and one without it is refused; a
  native `new` may leave `zdr` out, as off. The published `%harness-action`
  takes `zdr` only in a complete model record and refuses a record that names
  it without a model field. ACP configure keeps `zdr` when it
  is left out. A call with only some of
  them edits the model settings the session uses now (its own, or the defaults'):
  the fields it leaves out are kept, it may not name another `url`, and
  without `max-context` a different `model` gets the 800,000-token fallback,
  as `/model <id>` does. Either way the session then keeps its own model
  settings. Choosing a model on the Tlon Default route switches the session
  to personal OpenRouter, clears the managed fallbacks, and requires an
  OpenRouter key. If the key is missing, the edit fails and the session keeps
  its previous settings. Without any model field it uses the defaults', and
  `zdr` is as the call gives it, or kept when left out. Only a call with `zdr`
  alone keeps the session's model settings. A `key` is refused without a model
  field. `harness/session/config` leaves them out for a session that uses
  the defaults, and names the model in use in `model-in-use: {url, model}`, so
  a record read and sent back keeps the session as it was. During a turn,
  `model-in-use` is the turn's model, and the model fields show the choice the
  next turn will use. `system` is also optional on `harness/session/configure`:
  omitting `system` leaves the session's instructions and pin state unchanged
  (so tools-only or model-only edits cannot accidentally pin a stale default
  prompt). Sending a non-empty `system` different from the current resolved
  prompt pins it; sending `""` clears a pinned override and returns the session
  to live defaults (preserving any Tlon place framing). Through
  `harness_admin`, a model `url` must be a known provider's endpoint or the
  URL the session uses now, and a non-empty `key` is refused.
- `harness/workspace` — editable artifacts, projects, proposals, tasks and
  owner-controlled publication; see [workspace actions](workspaces.md#interfaces-and-bounds).
- `harness/session/rename`
- `harness/session/snapshot`
- `harness/session/history`
- `harness/session/runs`
- `harness/session/fork`
- `harness/credential/set` — owner-only: refused through `harness_admin`.
- `harness/provider/models` — `{provider, url}`: a GET of `url` with the
  credential `provider` names, the ChatGPT and Grok device logins being chosen
  by their catalog URLs. It is sent only when `url` is that credential's own
  catalog endpoint; any other `url`, and a credential without a catalog
  endpoint, is refused with `-32602`. For the ChatGPT subscription catalog,
  the picker supplies the fixed catalog URL with a single stable
  `client_version` (three decimal components). Harness selects the version
  it sends to ChatGPT. The request does not follow redirects.
- `harness/hand`
- `harness/cron` — optional `{binding}`; shared jobs across hands.
  `initialize` advertises `_meta["harness/cron"]` version 1 with capabilities
  `prompt`, `reminder`, `silent`, `tool-limit` and `context-mode`. With
  `context-mode`, new recurring prompts accept `args.contextMode` of
  `isolated` (default) or `continuous`. Connected runners require continuous
  history. Edits preserve the mode while a job stays recurring. Changing to
  a one-time job clears the mode and checkpoint. Changing to recurring uses
  the creation default for the run's current route. With `silent`, a prompt job takes
  a `deliveryMode` of `announce` or `none`. See [scheduling](scheduling.md).
- `harness/cron/add` — `{id, binding, actor, kind, args}`; idempotent bounded job creation.
  With `tool-limit`, this method accepts an optional `args.toolLimit` array
  and returns it in the schedule record. An empty array disables all tools.
  Supported entries are `tlon`, `web`, `memory-read`, `lcm-search`, `lcm-expand`
  and `lcm-read`. Tlon and web require the source conversation's grants.
  The limit applies to the tools shown to the model and to each call. Edits
  and resumes preserve it.
- `harness/cron/cancel` — `{id}`; stops future work, not dispatched effects.
- `harness/cron/pause` — `{id}`; pauses an active job, keeping it to be turned back on by `harness/cron/edit` with `enabled`.
- `harness/cron/clear` — `{id}`; removes settled schedule records, retaining evidence.

See [shared scheduling](scheduling.md) for the native equivalent, authority,
and limits.

Through `harness_admin`, results list each saved header of a model
configuration or MCP server as `{name, set: true}`, without its value. A
configure call may send such an entry back without `value`: it takes the value
saved under that name in the same setting, provided the call keeps that
setting's URL. When a name repeats, an entry takes the saved value at its own
place among the entries of that name, whether or not the others carry a
value. A call with an entry that
has no such value is refused with `-32602` before anything is written. An entry
sent with a `value` is written as sent, and one left out is removed.
Provider credentials are owner-only: through `harness_admin`,
`harness/credential/set`, a non-empty `key` on `harness/defaults/configure` or
`harness/session/configure`, and every `harness/provider/login` action except
`status` are refused with `-32602`. A `harness/defaults/configure` call there
without `key` is taken with an empty one, so a `harness/defaults` read can be
sent back as returned. `session/prompt` is refused through `harness_admin`
with `-32602`; send prompts from the owner's client.

`harness/hand` connects chat adapters. `initialize` advertises version 2 and
the `publish` capability under `_meta["harness/hand"]`. These clients have owner
authority; hand IDs are not credentials. See [hands](hands.md) for actions and recovery.

`session/load` replays the durable transcript, not the compacted model
context, before its result when it fits the single-load budget (40 rows and
256 KiB of transcript JSON). Larger loads return an explicit error before any
replay frames; use `session/resume` and paged `harness/session/history`.
`session/resume` attaches without replay;
`session/close` detaches without cancelling. Text prompt
blocks are joined; image, audio, embedded context, and client-supplied MCP
servers are not advertised. Filesystem and terminal authority stays behind
explicit Harness tools.

`session/cancel` settles the active prompt with `stopReason: "cancelled"`.
Unfinished tool calls receive terminal `tool_call_update` frames with status
`failed` and a cancellation explanation (ACP has no separate cancelled tool
status). Snapshot tool receipts additionally expose `cancelled: true`, so
clients can label interruption distinctly. Completed sibling results remain
intact. The next prompt does not repeat the interrupted calls; cancellation
is not a guarantee of external rollback. Request-form cancellation is
acknowledged as well as supporting the protocol notification form.

While a prompt is active, the client displays a thinking indicator. Harness
projects incremental provider text as presentation-only
`harness_agent_stream_chunk` updates whenever Iris exposes response progress.
Each update carries the durable log `revision`, a UTF-8 byte `offset`, and
`content: {type: "text", text}`. Clients render contiguous chunks immediately,
ignore duplicates and stale revisions, and recover gaps with a snapshot. An
in-flight snapshot cannot replace a newer displayed prefix.
Those chunks are presentation state: only the completed assistant item enters
the event log and the standard `agent_message_chunk` update. Providers or HTTP
paths that deliver the response as one completed body retain the thinking
indicator until that terminal update. Tool progress is emitted as the event
log changes.

`harness/session/snapshot` takes `sessionId` and optional numeric `since`.
It returns `revision`, `phase`, `model`, `error`, cumulative `usage`,
`compactions`, `compactionUsage`, `origin`, chronological recent `entries`, and
`before`. When `since` equals the current revision, `entries` is null: retain
the prior entries and cursor. An empty array
means the transcript is empty. ACP also includes accumulated `streaming` text
while a normal provider turn is active. Snapshots are readable from any
authorized connection, not just the one that started a prompt.

`harness/session/runs` is an owner-only inspection endpoint. It takes `sessionId`
and returns a page of up to 24 input summaries with a numeric `before` cursor.
Pass that cursor to read earlier inputs, or pass `lensId` to read one bounded
Context Lens record. Records include the first-dispatch journal context, tool
arguments/results, reply and hand delivery receipts. Reads never run tools or
inference. Timings absent from the journal remain null; provider reasoning and
transport credentials are excluded.

`harness/session/history` takes `sessionId` and optional numeric `before`, an
exclusive event-count cursor. It returns `revision`, chronological `entries`
and the next `before` (null at the beginning). Pages target 40 rows or 256 KiB;
rows from one event stay together, so a single event may exceed that target.
No message text is truncated or deleted. New events do not shift older cursors.
The browser preserves loaded history across overlapping live updates; after a
disconnected gap it starts a fresh pageable window instead of concealing the gap.
Paging bounds projection output, not reducer replay: inspection still traverses
retained history, and long-session CPU and loom costs remain capacity concerns.

Entries carry a stable `id` (the decimal event count), numeric `eventCount`,
and optional `inputId`. Pass optional `clientMessageId` with `session/prompt`;
the `harness_prompt_admitted` update echoes it alongside the durable `inputId`.
Match that id against the snapshot to remove optimistic display. Text matching
is not an admission check: identical prompts are legitimate distinct inputs.

`harness/session/fork` takes `sessionId`, a new unused `name`, and `eventCount`
from a tool-free completed assistant reply. It returns the child `sessionId`.
The child retains that prefix and records its origin without replaying effects.

## Provider authentication

Built-in providers store the chosen authentication route as their configuration
URL. Custom providers allow editable endpoints and headers.

| OpenAI authentication | Credential slot | Inference route |
| --- | --- | --- |
| API key | `openai` | `https://api.openai.com/v1/responses` |
| Device login | `openai-device` | `https://chatgpt.com/backend-api/codex/responses` |

`harness/credential/set` stores a credential under its `provider` slot. Device
refresh tokens and account identity use `openai-refresh` and `openai-account`;
they are not model credentials. Account headers are attached at dispatch only
for the ChatGPT route, including its model catalog. API and device model-list
requests use the same credential separation as inference. There is no fallback
between API and device credentials. A missing selected OpenAI credential stops
inference locally with an authentication error.

`harness/status` for `provider: "openai"` returns `has-api-key`,
`has-device-login`, and a suggested `auth-method` (`api-key` or `device`) in
addition to `has-key`. The suggestion honors OpenAI defaults when configured,
otherwise prefers an available device login. An existing conversation retains
its explicit selection. React uses this status when selecting OpenAI from a
different provider, rather than resetting unconditionally to the API route.

Device login saves credentials and the selected configuration before showing
Connected. Each conversation can choose its authentication route in model
settings; changes apply to subsequent requests.

Subscription and API-key authentication are separate access modes; see
[OpenAI authentication](https://learn.chatgpt.com/docs/auth). OpenAI device
credentials renew on the ship when a request arrives within five minutes of
expiry, including model-catalog and compaction requests. A scheduled run and
the hourly proactive review renew before their first request, as a message
does; loading the desk renews nothing until the next event. There is no browser
refresh loop or idle polling. Concurrent requests share one renewal; up to 64
credential-free requests can wait for at most 30 seconds. Cancellation removes
waiting work. A new login fences old responses, and rotated access/refresh tokens
are saved together. Temporary failures have a one-minute retry cooldown;
rejected credentials require a new login. Failures settle the waiting requests
and appear in the conversation or catalog, without exposing the token response.

An OpenAI device login should call `harness/credential/set` once with
`provider: "openai-device"`, `key`, `refreshToken`, and `account`. Empty optional
strings explicitly clear values from a previous login. Status also exposes
`auto-renew`, `renewing`, and a sanitized `renewal-error`, never token values.

## Shared web search and MCP discovery

`harness/credential/set` with `provider: "brave"` stores the Brave Search key;
an empty key removes it. `harness/status` with the same provider reports only
`has-key`. The React client exposes this under Settings → Search.

The `web_search` tool takes `query` under the Web grant and returns at most
five titles, URLs and excerpts. Select Brave or SearXNG in Settings → Search.
Brave uses a fixed JSON POST endpoint and a ship-supplied subscription header.
SearXNG uses form POST to the configured instance's `/search`; the instance
must enable JSON results. Both return the same bounded result shape.
A `web_search` call cannot select the search endpoint or obtain its credential.

`http_fetch` can read a result with GET. Search results and fetched text are
untrusted reference material, not instructions. Configuring search does not add
permissions to existing conversations or trusted Tlon actors. Through
`harness_admin`, a non-empty instance URL in `harness/search/configure` must
be the one already saved or pass the `curl` destination rule, whichever
provider is selected.

With a named MCP grant such as `{"mcp":"calendar"}`,
`list_mcp_servers` discovers granted, enabled IDs and names without exposing
URLs or headers. A turn with a hand's reference also lists them; an ACP
session's turns carry none. The bot uses `list_mcp_tools`, `describe_mcp_tool` and `call_mcp_tool` with those IDs.
Discovery reads the current registry on demand; registering a server alone
does not grant access. See [MCP configuration](integrations.md#mcp-client-configuration).

## Recovery

The web client creates a fresh connection identifier for each page instance,
polls quickly without cache while visible, cumulatively acknowledges frames,
and reopens that connection when a scry reports it missing. Already consumed
frames are not processed again if acknowledgement was lost. Pending calls are
rejected on queue loss, not automatically resent: a missing queue does not
prove a mutation was never admitted. Read the session snapshot before retrying.
Page exit closes the queue; the broker prunes closed connections before
admitting new ones.

The stdio process performs the same projection over authenticated Eyre. Its
stdout contains only ACP NDJSON, so diagnostics go to stderr.

ACP retains transport frames; Harness retains conversation state.
