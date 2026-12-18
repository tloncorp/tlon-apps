# Architecture

Harness keeps conversations on the ship. The **head**, `%harness`, records
inputs and results, replays history, and decides what runs next. Clients display
and control that work. Model providers generate responses.

**Hands** connect chat surfaces to the head's input queue and delivery ledger.
Providers and tools have separate execution paths.

## Mental model

| Concept | Meaning |
| --- | --- |
| Session | Durable event log plus request identity; independent conversation state |
| View | State derived by replaying that log |
| Model context | Selected instructions, notes, summaries, recent exchanges and tool schemas |
| Client connection | Transport queue and subscriptions, not the session itself |
| Binding | Authorized route from a surface and actors to a session |
| Publication | A terminal answer awaiting external delivery, tracked independently of inference |
| Grant | Permission to use a tool family or named resource |
| Receipt | Evidence of a particular result or delivery attempt, not universal proof of remote completion |

The same history supplies the human transcript, model context and search index.

## Desk shape

One `%harness` desk declares three Gall agents:

| Agent | Responsibility |
|---|---|
| `%harness` | Session logs, replay, decisions, provider requests, tools, policy |
| `%acp` | Durable, ordered, per-client duplex JSON-RPC queues |
| `%harness-tlon` | Optional Groups/DM hand: actor grants, routing, Story delivery |

## Code boundaries

The **semantic core** is `sur/harness.hoon` plus `lib/harness.hoon`: vocabulary,
replay, transcript, cancellation, continuation and loop guards. The reducer
has no JSON, provider, credential or Gall dependency. Its budget argument is a
pure gate returning an estimate, evaluated only when inference could run.
Idle sessions and in-flight tools therefore do not pay for request encoding.

`outcome` classifies a settled turn as a reply, failure or cancellation, and
`outcome-for` adds silence for a turn that may stay quiet: one whose answer
ended on its own and says nothing is `silent`, and nothing is published for
it. The view does not keep an answer's stop reason, so `outcome-for` takes the
log. The head passes that for a scheduled prompt's turn
([scheduling.md](scheduling.md#timing-delivery-and-retention) gives the rule)
and for a turn on a Tlon channel message heard without a mention
([tlon.md](tlon.md)); a failure on such a message also gets no publication.
Either gate returns no outcome while effects are outstanding. ACP, conversation hands,
subagents and peer asks all use this gate; they choose delivery format and
diagnostic visibility, not completion semantics. A config edit does not clear
cancellation. Both completion and cancellation run the same settlement path,
so cancelling a child answers its parent's waiting tool instead of stranding it.
An empty assistant reply is valid; absence of a final reply is not success.

`harness-session` combines the core with request-size estimates and snapshots.

The arrows below mean **code dependencies**, not message delivery:

```mermaid
flowchart TD
  Gall["Gall lifecycle / admission"] --> Session["Pure session services"]
  Session --> Core["Semantic core / nouns"]
  Session --> Provider["Provider codecs + budget estimate"]
  Session --> JSON["Client JSON projection"]
  JSON --> Core
  Gall --> Effects["Concrete effect bindings"]
  Gall --> ACP["ACP frames and cards"]
  Gall --> Store["Persistence loader"]
  Provider --> Tools["Tool catalog"]
  Effects --> Tools
```

| Module | Responsibility |
| --- | --- |
| `harness-provider` | Provider formats, streaming, model metadata |
| `harness-json` | Client views and command decoding |
| `harness-tools` | Tool schemas, grant mapping, executor safeguards |
| `harness-effects` | Ship reads and HTTP/MCP/timer/peer dispatch |
| `harness-curl` | HTTP validation, requests, and response formatting |
| `harness-acp` | ACP frames, terminal updates, transport |
| `harness-defaults` | Initial instructions and policy |
| `harness-lcm` / `harness-lcm-context` | Summary hierarchy, planning, validation |
| `harness-corpus` / `harness-corpus-index` | Incremental source projection and search index |
| `harness-corpus-json` | Search, source reads, summary expansion |
| `sur/harness-store` / `lib/harness-store` | Saved-state types and loading |

Gall commits state changes and emitted cards in one event, keeping authorization,
recording, dispatch, and settlement atomic. The effect door receives the bowl
and MCP registry; the ACP door receives the ship identity. Neither receives
session storage.

To extend Harness, choose the boundary before adding a special case:

- **A provider/protocol:** change codecs and execution-time credential routing;
  return the same Harness result nouns, without changing replay.
- **A tool:** add its catalog/grant mapping and concrete binding; retain the
  head's execution-time authorization and intent-before-dispatch ordering.
- **A client or chat surface:** use ACP or native nouns; do not add a scheduler.
- **A policy:** change defaults or session configuration, not saved history.
- **A new lifecycle meaning:** change the noun vocabulary, reducer and tests
  together; that is a core change, not an adapter convenience.

In React, `acp.js` owns transport, `api.js` maps resource queries/commands,
`useSession` owns the replaceable live view, and `useResource` polls settings.
Resource keys are ACP lookup keys, not storage locations. A resource generation
fences responses from a closed view or reads begun before an acknowledged
save. UI bootstrap defaults live separately from the transport facade and
never overwrite ship-owned policy merely because a component mounts.

## Session ownership

A session is `[log next-req]`. Its closed event vocabulary includes sourced
input, configuration, provider requests and results, tool requests and results,
compaction, cancellation, fork ancestry, retry, and halt. `play` folds the log
into a derived view; `decide` selects the next step; Gall emits effects and
records their results. Earlier session events are never removed to manufacture
a new state: cancellation appends what it abandoned, and a fork appends its
parent and divergence count. A turn whose failure is marked as too large for
the model is left out of later requests by a replay rule: at the next
admission the view holds a note in its place, while the log keeps the original
input.

```mermaid
flowchart LR
  Client["ACP client"] --> Queue["%acp queue"]
  Queue --> Head["%harness event log"]
  Head --> Decide["replay + decide"]
  Decide --> Iris["provider via Iris"]
  Decide --> Tool["tool / timer / peer"]
  Iris --> Head
  Tool --> Head
  Head --> Queue
```

Every new input has a durable identifier, source, actor when known, admission
time, and reply target. ACP, direct pokes, timers, webhooks, peers, subagents,
and rehearsals enter through this envelope. Admission is fast because a prompt
becomes an event before inference begins.
Each session advances independently, so one slow provider call does not block
another conversation. A cancellation records a terminal event and stale
responses are ignored by request identity.

Cancellation also closes every unfinished tool exchange with a derived
cancellation receipt, retaining any results already accepted. Replay, ACP,
and snapshots project these receipts from the cancellation event; the log is
not rewritten. New input therefore reaches the provider after a complete tool
exchange and does not redispatch interrupted calls. A stopped session stays
stopped through configuration changes until new input or an explicit retry.
Outstanding HTTP waits are withdrawn locally; cancellation cannot promise
that an external action was rolled back or never happened.

Native consumers can scry either a derived session view or its chronological
event projection. Subscriptions deliver typed `%harness-update` facts; clients
that understand Harness nouns do not have to pass through ACP or React.

The semantic transcript remains on ship; model requests use a selected context
view. Budget checks and compaction reduce request size without deleting source
events. Estimates are not exact tokenization, and an indivisible oversized
exchange can fail locally; when that exchange belongs to the unanswered turn,
the turn is then left out of the view, never out of the log. See
[context and memory](context-and-memory.md).

`lib/harness-session.hoon` exposes pure `next`, `inspect`, `snapshot`, and `branch`
gates. `inspect` returns the revision, replayed view, and next decision; it
does not execute the decision. `snapshot` derives the complete transcript
directly from events, independent of compaction. Entries carry their one-based
event count and, for sourced input, its durable input identity. Replay collects
items by prepending and reverses once, avoiding repeated prefix copying.

History pages count events for their immutable addresses, seek the requested
cursor, and project only the selected rows. A cancellation examines the preceding
tool exchange so its synthetic receipts remain complete and share one address.
The full transcript and page reader use the same event projection.

Within the synchronous drive loop, `advance` folds each recorded tool batch into
the current view using the same reducer as `play`. This view lasts only for the
current Gall event. Every pass derives execution grants from live state; the
projection carries recorded semantics, not cached authorization.

`branch` accepts an event count ending at a completed, tool-free assistant
reply. The child shares the immutable log tail and appends provenance; it does
not rerun inherited effects. Unfinished tool exchanges and invalid boundaries
are rejected. Gall's `%fork-at` action and ACP's `harness/session/fork` call use
this same gate.

## Providers

Agent defaults and session configuration are data:

```text
endpoint, model, headers, system instructions,
context budget, enabled tool families
```

Known endpoints select a provider credential held outside the session log;
arbitrary headers support compatible gateways. OpenRouter, OpenAI API keys,
Anthropic and custom endpoints use the OpenAI Chat Completions shape.
OpenAI device login uses the ChatGPT Codex Responses shape and its streamed
event envelope behind the same session boundary. API and device credentials
are separate; device tokens renew on use on the ship. See
[authentication](acp.md#provider-authentication).

A hand names an image in a user message as text, `[Image: alt - url]` or
`[Image: url]`, and a PDF file as `[File: name (application/pdf, ...) - url]`
or `[File: name.pdf - url]`. On a route that takes them, each request of a turn
also shows the model up to four images and up to four PDFs named in the message
the turn answers, by their public URLs, after that message's text: Anthropic
(`image` and `document` URL blocks), the OpenAI Responses API and ChatGPT Codex
Responses (`input_image` and `input_file`), every model on OpenRouter
(`image_url` and `file`), and DeepSeek Flash 1017 on any other Chat Completions
route (images only). A connected runner's route and the Grok Responses route
get none. An attachment qualifies when its URL is HTTPS, holds no whitespace or
credentials, has a path and is at most 2,048 bytes; a file qualifies as a PDF
when its MIME type is `application/pdf` or, with no other explicit MIME type,
its name or URL path ends in `.pdf`. Earlier messages' media, checkpoints and
memory requests are not shown, and the conversation keeps only the text, so the
provider fetches the media from its URL. An OpenRouter request that shows a PDF
sets the file parser's PDF engine to `native`, so the model reads the file
itself; for a model that takes no file input OpenRouter leaves the file out and
the model answers from the message text. A provider that cannot fetch or read
an attachment refuses the whole request, with HTTP 400, 403, 413 or 415 or the
same code in an error inside a 200 response, and OpenRouter answers HTTP 404
for an image sent to a model that takes no image input; when a request that
showed images or PDFs fails in one of those ways before any text streamed,
Harness asks once more on the same model without them, before any failover, and
the rest of that turn's requests go without them too. The message text still
names each image and file.

New conversations snapshot the durable agent defaults and may then diverge.
Their system instructions are the default instructions' named layers,
composed in a fixed order; see
[Soul and shared skills](hosting-contract.md#soul-and-shared-skills).
Each turn's system instructions begin with the operating ship's full @p (and
parent planet, for a moon), read from the bowl at dispatch rather than stored in
session configuration. Editing instructions or conversation content cannot
replace it. After it come the turn's model, its route (the provider, such as
OpenRouter) and its zero data retention status. When the model is known and
the route is a named provider (OpenRouter, OpenAI, Anthropic or xAI, not a
connected runner or a custom endpoint), an instruction follows: answer from
them when asked what model or company the agent runs on, whether it is
connected to an AI company, or whether that company keeps or trains on what
people say, and otherwise leave them out of the reply. Summary requests keep
their fixed instruction.
Model catalogs are fetched by Iris and returned through the requesting ACP
connection. When a provider publishes context-window metadata, selecting that
model updates the session budget automatically. Catalog failure or absent
metadata never prevents a manually entered model name.

See [context and memory](context-and-memory.md) for compaction, summary models,
source-linked recall, and request budgets.

## Tools and authority

Tool grants belong to each conversation. Defaults include broad Clay, HTTP,
skills, subagents, peers, corpus, and ship-wide Tlon access; MCP needs named
server grants. Destination-scoped Tlon tools come from live hands. New owner
conversations inherit defaults; saved conversations keep their settings.

A turn the owner drives directly (their own DM with the bot, ACP, a local poke,
or as a peer) gets the live tool catalog whatever its saved grants say; the
owner's peer conversations hold the owner catalog, rewritten on every request.
Saved grants limit
channels, scheduled work and other ships. A subagent is capped by what its
parent turn could use, so saved grants limit it only when they limit the parent.

A turn in a conversation bound to the Tlon hand, the owner's DM included, is
not offered `%clay`, `%author`, `%peers` or `%workspace`, whatever its grants
and whoever speaks, and a call to one of their tools there is refused. A
schedule made there saves the narrower list. Schedule liveness and `/work` read
the conversation's grants before that trim, so a schedule keeps the tools it
saved, these families included, and `/work` keeps the conversation's Workspace
grant.

Remote, scheduled, delegated, and rehearsal sessions have additional restrictions.
Dispatch rechecks each function's grant, and internal self-pokes must match a
recorded outstanding call. A visible schema alone does not authorize execution.

MCP is granted per server, not per tool: JSON grants use `{"mcp":"server-id"}`
alongside ordinary family strings. Discovery filters the enabled registry by
those exact IDs; both dispatch and delayed HTTP receipt admission check the
current grant. Disabled or removed servers cannot return tool bodies. Revocation
cannot undo requests already accepted by an external server. IDs are authority
identities: replacing an endpoint under the same ID retains its grants, so do not
reuse an ID for an unrelated server.

Clay grants name component-wise prefixes, such as `{"clay":"/harness/lib"}`.
They permit reads and listings at that path and below, not sibling paths or
ancestor listings. Discovery exposes only granted roots. Reads fetch raw stored
nouns and render known formats locally; desk-defined converters never execute.
The `{"clay":"/"}` grant permits reads across all desks. The UI labels it as
broad and supports replacing it with paths. JSON policy requires an explicit
path object; a bare `clay` string does not grant access.

Search-provider configuration belongs to the effect owner, not model arguments.
Brave and SearXNG both use `web_search` and the Web grant. Pending searches
retain their dispatch provider across configuration changes and reloads.
SearXNG uses form POST to `<instance-base>/search`, with JSON results normalized
to the same bounded title/link/excerpt contract; Brave credentials are never
sent there.

The Tlon tool bridge illustrates the same boundary for native hands: the head
records a tool request, the hand validates its exact call and provider generation,
and a persisted hand receipt settles that outstanding exchange. Local Messenger
acknowledgement is distinct from remote delivery. Old invocation IDs cannot settle
new calls with a reused provider call ID. Optional hand authority is rechecked at
dispatch and receipt admission, including scheduled sessions' source grants.

`harness-cron` and `harness-timezone` supply calendar logic in UTC, IANA
timezones (with daylight-saving rules), and fixed offsets; `harness-schedule`
validates jobs.
The head stores schedules, owns the Behn wake, and admits due runs as idempotent
hand observations. Scheduled agents receive no parent transcript and cannot
create schedules or local subagents. Executors retain tool receipts; hands
deliver results. See [scheduling](scheduling.md).

Experimental skill authoring can stage, rehearse, publish or discard instructions.
It is enabled by bootstrap defaults, except on a Tlon conversation's turns.
Rehearsals only retain inherited Clay and skill reads; dispatch enforces that
ceiling independently of saved config.
They consume inference and create session evidence, but cannot use web, MCP,
code execution, peers, child agents or skill mutations. Publication is a separate
shared-library mutation: the current tool has no owner-approval or successful-test
gate. A rehearsal answer is not a safety certificate. Direct skill writing is
also explicit, shared-library authority rather than conversation memory.
Peer work uses Urbit identity and explicit grants for model, budget, visible
skills, and tools. Social desks are optional channels, not runtime dependencies.

## ACP

`%acp` transports opaque JSON-RPC frames. Every connection has independently
sequenced client and agent queues with cumulative acknowledgement. `%harness`
watches the agent side once and routes responses back to the connection that
made the request. Disconnecting a browser cannot consume another client's
reply.

The React inspector uses this boundary for conversations, replay, prompts,
cancellation, configuration, credentials, and model discovery. The stdio
adapter projects the same queues to NDJSON. Neither client owns a transcript.

`session/close` detaches a client without stopping the session. Cancellation is
explicit, works from a different authorized client, and settles the outstanding
prompt. Any client can read `harness/session/snapshot`, including during work
started elsewhere. The browser reconciles snapshots rather than treating its
private notification queue as the authoritative transcript. Admission receipts
connect a local message id to the ship's durable input id.

Presentation chunks are not semantic session events. They still travel through
Arvo and durable ACP queues; there is no direct executor-to-client stream.

## Trust boundaries

- `%harness` owns the authoritative event logs.
- `%acp` owns delivery, not session meaning.
- Provider credentials remain separate agent state, are blanked before config
  admission, and are never returned by status.
- ACP does not advertise ambient filesystem or terminal access.
- Tool families are explicit session grants.
- `http_fetch` only emits GET, without a request body, injected credentials,
  redirects or transport retries. It takes an `https://` URL on any port, or
  `http://` with no port or port 80, whose host is a DNS name: at least two
  labels of `a-z`, `0-9` and `-`, the last of letters only or an `xn--` label,
  and not `local`, `localhost`, `internal`, `lan`, `home`, `arpa` or `svc`. IP
  addresses and credentials in the URL are refused. Arbitrary POST requests are
  not part of the web grant. A result is the status and the body text: the
  first 8,000 bytes, or with `offset` up to 24,000 bytes from that byte, cut
  where a UTF-8 character starts. A body that does not fit ends with a line
  giving the bytes shown, the total, the content type and the offset to pass
  next. Each call reads the URL again, so pages of a body that changes between
  calls need not join.
- `curl` has its own explicit `%curl` grant, included in bootstrap defaults.
  It uses native Iris, not a shell or external worker, and supports the runtime's
  nine HTTP methods, explicit string-valued headers and an optional UTF-8 body.
  It takes only `https://` URLs, on any port, whose host is a DNS name by
  the same rule as `http_fetch`, and does not send a `Metadata-Flavor` or
  `X-Google-Metadata-Request` header. Request
  syntax/resource bounds are 8 KiB URL, 128 headers (256-byte names and 16 KiB
  values), and 4 MiB body. Credentials are never injected. Supplied headers and
  bodies are ordinary durable tool-call arguments, not a secret vault.
  Redirects are not followed: a `redirects` budget above 0 is refused, and a 3xx
  answer is returned as it is. There are no automatic retries. Results include status, up to
  8,000 bytes each of response headers and body text; this is an output bound,
  not an Iris download-size cap. Cancellation withdraws the local wait and
  fences late receipts, but cannot undo a remote write. Destination-specific
  writes may instead use separately authorized hands or configured MCP servers.
- Both tools refuse a URL whose decoded path or query holds a control
  character. Both check the host by its name, not by the address the name
  resolves to, so neither is a private-network isolation boundary: Iris does
  not expose DNS-answer validation with pinned connections. Address-level
  isolation belongs to the host, as [hosting-contract.md](hosting-contract.md)
  says: hosts that require egress restrictions must supply them. A fake ship
  does not apply the host, scheme and port checks: there both tools take any
  `http://` or `https://` host and port.
- URLs set through the administrative tool, `harness_admin`, are checked when
  they are set. A model endpoint (`harness/session/configure`,
  `harness/defaults/configure`, `harness/summary-models/configure`,
  `harness/peers/configure`) must be a known provider's endpoint or the URL
  already saved in that place. An MCP server URL (`harness/mcp/configure`)
  must pass the `curl` rule above, be this ship's `%mcp-proxy` registration,
  or equal the URL saved for that server id. A search instance URL
  (`harness/search/configure`) must be empty, equal the saved one, or pass the
  `curl` rule. Here the `curl` rule applies on fake ships too. As for the
  tools, the check is by the host's name, not the address it resolves to;
  address-level isolation belongs to the host. MCP and model catalog requests
  do not follow redirects.
- Results of the administrative tool list each saved header of a model
  configuration or MCP server by name with `set: true`, without its value; a
  configure call may send such an entry back without a value, which keeps the
  saved one only for the same setting, name and URL. Provider credentials are
  owner-only there: `harness/credential/set`, a non-empty `key` on a configure
  call and every `harness/provider/login` action except `status` are refused
  (see [methods](acp.md#methods)).
- External channels and remote peers require narrow typed adapters.

## Durable workspace records

The head persists workspace metadata, native Notes links, project client
credentials and a disposable search index alongside conversations.
`harness-workspace` supplies pure metadata/proposal/task transitions;
`harness-notes` maps native Notes into bounded read projections. Notes owns body
history, titles and published HTML; Harness owns projects, grants, proposals,
source references and task claims. `harness-workspace-json` supplies bounded
projections and decoding, while `harness-document` renders inert public Markdown.

The head derives live access from immutable corpus scope IDs and active
delegations, never model-supplied identity. Agents with Workspace access share
task tracking and project metadata; document access uses project roles.
Task records describe work without dispatching execution or granting authority.
Models can propose document revisions; owner-only approval, membership and
publication remain separate.
Read execution and receipt settlement occur in one Gall event. Native writes
persist their intent, watch the request result before sending, and settle only
on the typed Notes result, never merely on poke acknowledgement. Uncertain writes
are not automatically repeated. Public reads use Notes' stored HTML snapshot,
not the owner projection. Native notebook permissions remain independent of
Harness project access.

`harness-workspace-search` incrementally indexes accepted Notes revisions and
current project/task metadata using inverted term postings and per-revision
match masks. Background work is bounded; query terms must match the same revision.
`harness-unified-search` merges conversation hits and grouped workspace hits before
pagination. Cursor/source tokens fence query, index and live workspace changes;
unavailable Notes content fails closed. This owner search API does not widen
model tool grants or change conversation-only corpus recall.
See [workspace interfaces and limits](workspaces.md).

## Build and verification

`just build` assembles this desk together with the standard libraries and marks it
imports. Tlon remains an optional integration with a separately installed
Groups desk.

See [development](development.md) for build safety, native tests, artifact checks
and live lifecycle fixtures. Verification distinguishes actual effect results
from external delivery evidence.
