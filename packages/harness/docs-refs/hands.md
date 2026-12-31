# Conversation hands

A hand connects a chat or service to a Harness conversation. It submits inputs
and delivers answers through native Gall nouns or the `harness/hand` ACP method.
The head runs the conversation; the hand authenticates external actors and
handles delivery.

The `publish` capability covers text input and terminal replies. Provider and
tool execution use separate protocols.

```text
surface event → binding → durable observation queue → session head
                                                        ↓
surface message ← hand ← claim + receipt ← publication outbox
```

Acceptance, inference, and publication are separate facts. Losing a connection
does not cancel the work; failing to publish does not run the model again.

Hands also support [scheduled work](scheduling.md), managed in Settings → Schedules.

## Binding and authority

A binding has an immutable id, hand id, opaque destination address, session id,
an explicit actor allowlist, and an enabled flag. The allowlist `["*"]` admits
any actor; an empty allowlist is refused. Outside that exact list `*` is an
ordinary actor name. Create and configure the
session first. Its model, instructions, and execution-time tool grants govern
the work. New sessions inherit global defaults, **including enabled tools**:
narrow these before accepting input from an external channel.

Use one session per conversation. Binding two surfaces to one session shares
their model context: an answer on either can draw on the other's history.

Adapters have owner authority through same-ship native calls or authenticated ACP.
Hand and worker IDs are labels, not credentials. The adapter must authenticate
actors, exclude its own messages, and enforce membership and mention rules.
An adapter that binds `["*"]` lets several speakers share one session, so it
must decide itself which speakers to observe: Harness checks nothing about
them. A wildcard binding cannot name a work owner; `hand-access` requires a
binding that lists the actor.
Keep ship login codes private; remote ships use the [peer interface](peers.md).

Binding identity and actor grants are immutable; use a new binding id to change
them. Enable/disable is separate. Disabling stops new observations, queued
admissions, and new delivery claims. It does not cancel an active turn or undo
a publication already claimed. Receipts can still reconcile it.

## ACP

Call `harness/hand` over ACP directly or use the JavaScript helper below.

Initialize an ordinary ACP connection. The response advertises
`_meta["harness/hand"] = {version: 2, capabilities: ["publish"]}`.
Send actions as the params of `harness/hand`:

```json
{"jsonrpc":"2.0","id":1,"method":"harness/hand","params":{"bind":{"id":"support-chat","config":{"hand":"chat-adapter","address":"opaque-channel-and-thread","sessionId":"support","actors":["alice"],"enabled":true}}}}
{"jsonrpc":"2.0","id":2,"method":"harness/hand","params":{"observe":{"binding":"support-chat","event":"source-message-17","actor":"alice","text":"What can you help me with?"}}}}
{"jsonrpc":"2.0","id":3,"method":"harness/hand","params":{"outbox":{"hand":"chat-adapter"}}}
```

The dependency-free helper accepts any initialized client implementing
`call(method, params)`, including a browser client or a JSON-RPC client over
the stdio bridge:

```js
import { HandClient } from './acp/hand-client.mjs'

const hand = new HandClient(acp, {
  hand: 'chat-adapter', worker: 'chat-worker-1',
})
const { sessionId } = await acp.call('session/new', { name: 'support' })
const config = await acp.call('harness/session/config', { sessionId })
await acp.call('harness/session/configure', {
  sessionId, config: { ...config, key: '', tools: [{ clay: '/harness/lib' }] },
})
const { binding } = await hand.register({
  address: 'opaque-channel-and-thread', sessionId, actors: ['alice'],
})
await hand.observe(binding, {
  event: authenticatedMessage.id,
  actor: authenticatedMessage.author,
  text: authenticatedMessage.text,
})

// Separately, in a delivery worker:
for (const intent of await hand.outbox()) {
  if (intent.status !== 'pending') continue // reconcile existing claims
  await hand.deliver(intent.effectId, async (claimed) => {
    const sent = await publish(claimed.address, claimed.text, claimed.effectId)
    return sent.id
  })
}
```

`publish` and `authenticatedMessage` belong to the adapter. Use `effectId` as
the destination's idempotency key when supported. Throw the helper's exported
`DeliveryNotSent` only when certain no external message was created. A timeout
is not that evidence.

| Action | Parameters | Result |
|---|---|---|
| `bind` | `id`, `config` as above | Binding fields; a new binding's result also has an empty `observations` array |
| `register` | `config` | Binding status with a ship-allocated, never-reused id |
| `enable` | `id`, `enabled` | Binding fields; its observations are read through `status` |
| `remove` | `id` | Empty object; only for bindings with no observations |
| `observe` | `binding`, `event`, `actor`, `text` | `inputId`, `phase`, `sourceEvent` |
| `status` | `binding` | Binding, `observationCount`, and the statuses of its newest 256 observations plus any queued or running ones |
| `outbox` | `hand` | Undelivered publications for enabled bindings |
| `publications` | `hand`, `after` (id or null), `limit` | Bounded `records` and `next` cursor |
| `effect` | `hand`, `effect` | Publication, including terminal receipts |
| `claim` | `hand`, `effect`, `worker` | Publication plus `acquired` and `attempt` |
| `receipt-at` | `hand`, `effect`, `worker`, `attempt`, `status`, `external` | Updated publication; rejects stale attempts |
| `retry` | `hand`, `effect` | Confirmed failed publication reset to pending |
| `resolve` | `hand`, `effect`, `attempt`, `status`, `external`, `reason` | Owner disposition, fenced attempt, audit entry |
| `health` | `hand` | Claimed/uncertain work with ages, queue usage and limits |
| `archive` | `binding` | Disabled, settled binding's snapshot digest and record count |
| `records` | `binding`, `after` (id or null), `limit` | Export page, snapshot digest and `next` cursor |
| `retire` | `binding`, `digest`, `location` | Release exported operational records; retain session |

`effect` is the returned `effectId` string in Urbit `0v…` notation. The helper
supplies its hand/worker ids and defaults `external` to the empty string.
Pages clamp `limit` to 1–4; the helper defaults to one and `outbox()` follows
pages. Numeric id ordering is for traversal, not chronological delivery. A
changing outbox is not a frozen snapshot: start another pass to discover new
effects whose ids sort before a cursor. Use `receipt-at` with the
attempt returned by the claim. The attempt-free `receipt` action is restricted
to the first claim generation.

## Admission and recovery

The pair `(binding, source event id)` determines `inputId`. Event ids that
start with `models/` are reserved: Harness queues a `/models <provider>`
list, or the catalog's verdict on a `/model <id>` name, under one, and `observe` or `notify` with such an id is refused, through
the RPC and the `%harness-hand` poke alike. Repeating an
identical observation returns its status; changing its actor or text is an
error. Use the source's durable message id, not a fresh UUID on each retry.
Message edits require a new event id. This idempotency is independent of ACP
transport sequence numbers and ordinary prompt `clientMessageId`.

Observations queue durably before inference. Admission returns promptly;
status progresses through `queued`, `running`, and `completed`, `failed`, or
`cancelled`. Turns serialize within a session and proceed independently across
sessions. A queued turn sees preceding completed context. Native sends cannot
splice input into an active hand turn; timer wakes wait for it. Webhooks cannot
write bound sessions: use the authenticated hand protocol and its actor checks.

Use `status` for admission recovery and `outbox` for delivery work. Inspect
native snapshots or `harness/session/snapshot` for progress and diagnostics.
No client connection owns the run. `session/cancel` cancels both the active turn
and queued observations for that session. Recent queued cancellations appear in
status without creating a reply; active cancellations produce a cancellation publication.

An observed `/stop` is one speaker's. It cancels the running turn, and the
subagents it started, only when that turn is the speaker's own, and only the
speaker's queued observations; other
speakers' work continues. The bot's owner, on the Tlon hand, stops the whole
session as `session/cancel` does. The local action `[%fence-actor sid actor]`
revokes one speaker the same way: their running turn, the subagent sessions it
delegated to, and their queued observations, leaving timers, configuration and other speakers' work alone. `%fence`
still fences the whole session and its descendants.

A `/models <provider>` list, and the catalog that checks a `/model <id>`
name, are fetched outside the queue. A `/stop` that comes after the command
drops the list or the model change when the catalog returns, if it is the
owner's on the Tlon hand, an ACP client's or the local UI's, or on another
hand the same speaker's. A later `/model <id>` or `/model default` heard in
the same conversation drops the earlier model change, with no reply, when
that change comes up in the queue, if the later command was not cancelled,
its speaker may change the conversation and it would not be refused. Once queued, either is cancelled with the other
queued inputs; once recorded, it is published as any command reply.

Native hands watch `%harness` at `/hand-events` for `%noun` `%changed` facts.
Read the ledger on each notification; facts contain no transcript or provider
data. Subscription sends an initial fact, allowing recovery after disconnection.
Re-subscribe after a kick. Status reads emit no notification. Tlon uses this
watch rather than polling publications.

The same watch gives `%noun` `%models` when an event changes the default model
or a session's own model, as `/model` names them: provider and model id, with
Tlon Default as `basic`. The head compares the state before and after each
event, so every path that changes a model gives it: `/model` and its catalog
verdict, the resets, hosted settings and provisioning, ACP configuration, and
creating or deleting a pinned session. A turn gives none, nor does a change
that leaves every name as it was, such as one to fallbacks alone, nor an
install or load; a hand reads the pins again when its watch is acknowledged,
as after a restore. Read
`/x/model-pins` (`noun`, `model-pins` in `sur/harness.hoon`) on each: the
named default and each pinned session's own model, by session id. A session
with no model of its own is not listed.

A local `%harness-model` poke, `[id sid edit]` with `edit` `[%set
model-choice]` or `[%clear ~]`, sets or clears one session's own model. Watch
`/model-edits/<id>` first: the head answers in the poke's event with one
`(each @t @t)`, `/model`'s reply or its refusal. It is evaluated as a `/model
<provider>/<model>` or `/model default` in that session would be, and a
provider `/model` would read as part of the model's name is refused. The model
name is not checked against the provider's model list. The request is local
only, like `%harness-cron`, and the hand that sends it decides who may ask.
Only the new settings are recorded: no input, reply or reset, and a turn under
way keeps the model it started with.

A local `%harness-catalog` poke, `[id sid inquiry]` (`catalog-request` in
`sur/harness.hoon`), reads what one session can be switched to. `sid` is a
`(unit session-id)`: with none, or a session the head does not have, the
defaults apply. Watch `/model-catalogs/<id>` first: the head answers with one
`(each model-catalog @t)`, the answer or why there is none. Nothing is
recorded in a conversation, and the request is local only. The session is
read with the settings its next turn would use, as `/models` reads them when
no turn is under way.

- `[%providers ~]` is answered in the poke's event: the providers whose
  models `/models <provider>` would list in the session, in `/models`'s
  order, and whether zero data retention applies to it, by its own setting,
  the defaults' or its source's. Under zero data retention only OpenRouter
  can be listed.
- `[%models provider]` is checked as `/models <provider> all` would be there,
  and refused at once with that command's text. Otherwise the head fetches
  the provider's model list through the credential `/models` would use, a
  device sign-in by its own route, and answers in a later event: the
  language models `/model` would take, in the provider's order, each with its
  name and, where OpenRouter gives them, its prompt and completion prices
  as OpenRouter writes them. OpenAI's list by API key says nothing of what a
  model does, so through that key only conversation models are listed: ids
  that begin `gpt-` and have no hyphen-separated part `image`, `audio`,
  `live`, `realtime`, `transcribe`, `tts`, `search` or `instruct`. Under zero
  data retention the head also reads OpenRouter's public list of endpoints that
  meet it, `https://openrouter.ai/api/v1/endpoints/zdr`, with no credential, and
  keeps only the models that list names; if that read fails, the listing fails.
  Over 1,024 models the listing keeps the first, with the session's current
  model in place of the last when it would be cut, and says it is partial. A
  failure is `/models`'s text for it, such as "Could not load models from
  openrouter: HTTP 503".

At most eight listings wait at once; another is refused. A listing is
given up as timed out after about 20 seconds, though a provider answer that
arrives just after, before the timer fires, is still taken; what it still has
out is cancelled, and a response that comes after is ignored. A second
request under an id still waiting crashes the poke, and nothing is given on
the id's path, so the first request keeps its answer. Waiting listings do
not survive a load: the head kicks each `/model-catalogs/<id>` watcher as it
loads.

A local watch on `/completions/<sid>/<command>/<sub>.../<index>` reads the
values a live argument of one of the head's commands may take right now
(`completions` in `sur/harness-command.hoon`). `<sid>` is the session the
conversation has or would open under, which need not exist yet; the names
are the command and any subcommands down to the argument list, and
`<index>` is the argument's 1-based position in it. A path that names no
live argument of a head command is refused, which nacks the watch.
Otherwise the head gives one `%noun` fact, `(each completions @t)`, the
values or why there are none, and kicks the watch in the same event:

- `/models` argument 1: the providers a `[%providers ~]` read lists for the
  session, as words with no help, in the watch's event.
- `/forget` argument 1: the names of the memories the conversation sees,
  forgotten ones left out, newest first, at most 1,024, each a word whose
  help is the start of its text on one line, at most 128 bytes. A session
  the head does not have sees only what was learned under its own id.
- `/model` argument 1: the models of the provider the session's next turn
  would use, each a word `<provider>/<id>`, as `/models <provider>` prints
  it and `/model` reads it back, with the model's name as help, from a
  `[%models provider]` listing that answers on the completion path instead
  of `/model-catalogs/<id>`. Whatever that listing would refuse, or a
  failure, is the reason. A second watch on a path whose listing is out
  joins it, starts nothing, and is answered with the first; a load kicks
  every completion watcher whose listing it dropped.

Publications carry `version`, `effectId`, `inputId`, `binding`, `hand`, `address`,
`sessionId`, `capability`, `kind`, `text`, `status`, `worker`, `externalId`, and
`attempt`, chronological `receipts`, and owner `resolutions`. One terminal publication is created per executed
observation, with `effectId = inputId`, except that nothing is published when a
scheduled prompt's turn settles silent, or when a Tlon turn on a channel message
heard without a mention settles silent or fails, or for a `/models <provider>`
command or a checked `/model <id>`, whose reply is published for its own later `models/` input. That observation still reaches a
terminal phase; do not wait for its publication. Kinds are `reply`, `failure`, or
`cancelled`. Failures expose a generic message, not internal diagnostics. After
48 assistant turns since its input, a turn is asked once more for a final answer
without tools, and that answer is its `reply`. A turn the loop guard halts, after
four failing tool results in a row or when that final answer calls a tool anyway,
is a `failure` whose message asks for a new message. On a connected runner the
final request stops Harness's tools, not the coding agent's own.

The outbox is unordered. For chat delivery, match `inputId` to chronological
session entries and send one publication at a time per destination. Adapters
handle cross-surface ordering, edits, and reactions.

## Claims and receipts

```text
pending → claimed → delivered
                  → failed → explicit retry → pending
                  → uncertain → reconcile → delivered or failed
```

Only the first claim returns `acquired: true`; the same worker's repeat returns
false, and another worker is rejected. Send only after acquiring a claim.
Use stable worker IDs and reconcile abandoned claims after restart.
Keep the attempt returned by that particular claim through its entire external
operation. The helper does this even if another operation updates its cache.
After reconnecting, inspect `effect` and pass its attempt explicitly to
`receipt(effectId, status, externalId, attempt)`.

Successful publication records an external message id. Repeating an identical
receipt is safe; conflicting terminal receipts are rejected. Delivery failure
and retry append receipt history without modifying the transcript or rerunning
inference. `uncertain` blocks retry until the claiming worker establishes
whether the destination accepted the message. There is no automatic claim
expiry: elapsed time alone cannot establish non-delivery.

If the worker cannot return, the owner can `resolve` the current attempt to
`uncertain`, `failed`, `delivered`, or `abandoned`, with an explicit reason.
Resolution advances the attempt and clears the worker; receipts from the old
attempt are rejected, even if the replacement uses the same worker name.
Use `failed` only after confirming non-delivery. `abandoned` means intentionally
not pursuing delivery, not proof that an external message never appeared. It
is terminal, disappears from the work outbox, and remains in the export audit.
The Tlon hand also resolves its own claim to `abandoned`, at the claimed
attempt and before sending anything, for a channel reply the bot chose not
to give, a failure notice it need not post, or a failure notice withheld from
a channel for the owner's DM, each with its own reason; [tlon.md](tlon.md) says
when.

`health` flags claims or uncertain outcomes older than five minutes for
inspection. It never expires or resends them. A generation fence protects
ship-side receipts, **not an already running external send**. Stop or reconcile
that worker before authorizing a replacement. Owner credentials still grant
all these administrative actions; worker strings do not authenticate them.

This is not a cross-system exactly-once guarantee. Use destination idempotency
keys or lookups to close the external-send/receipt gap. If a delivered receipt
is lost in transit, repeat that receipt or inspect `effect`; do not republish.

## Fair admission and explicit retention

Waiting work is limited to 8 observations per binding, 16 per session across
its bindings, and 128 globally. One stalled conversation cannot consume the
whole waiting queue. Duplicate admissions are checked before capacity limits,
so retrying an already admitted event still recovers its identity.

The ledger has no limit on finished records or on bindings. A hand adds a
binding for each conversation it serves, and the binding stays, enabled or not,
until it is retired or, if it never had observations, removed, so saved state
grows with every conversation. Two costs that grow with the number of
conversations are accepted. Resetting every conversation at once, as turning the
Tlon hand off does, sends one fence per conversation, and each fence goes
through every session, so the reset takes time that grows with the square of the
number of conversations. Each message still goes through every session to update
the session index and to synchronize the corpus.
Text is limited to 65,536 bytes and source IDs to 512 bytes; metadata and
recovery histories also have admission limits. A full waiting queue rejects
work without deleting records or pruning session history. Records are kept
until their binding is retired, about 2 KB for each answered message.

Paths that run on every message, head event, timer or delivery poll read three
indexes of the ledger instead of walking it: the records not finished (a queued
or running observation, or a publication that is not `delivered` or
`abandoned`), each hand's newest 64 observations, and the bindings that name
each session, enabled or not. The indexes are not saved; every load of
`%harness` rebuilds them in time linear in the ledger's size. Owner reads that
list history (`status`, `records`, the inbox and work pages) still read every
record, so they slow down as history grows, and so does binding a new id, which
checks every observation for its reuse and answers with its status. `status`
lists the newest 256 observations, any queued or running work and the total
count; older finished observations are in `records`. The `outbox` and `health`
replies and the index of unfinished records grow with unresolved publications.

Rotate a binding epoch to release its records:

1. Stop consuming new source events and disable that binding.
2. Settle or cancel its queued/running work. Reconcile every publication to
   `delivered` or explicitly `abandoned`.
3. Export its descriptor and all `records` pages, checking the digest and
   count. Persist that archive, then `retire` with its digest and location.
4. `register` another binding to the **same session** and resume at the
   adapter's saved source cursor. Its conversation memory is unchanged.

Never relabel old source events with the new binding: deduplication is scoped
to the binding epoch. Retired binding ids reject all further observations.
Ship-allocated `hand--…` ids use a monotonic counter instead of an ever-growing
tombstone set. Manually named ids remain available, and each one retired stays
in that set.

The owner-side command performs the export-before-release sequence:

```sh
SHIP_COOKIE=/path/to/auth-cookie.txt \
  node tests-js/archive-hand.mjs BINDING /safe/archive/binding.jsonl
```

It requires a disabled, settled binding, creates a private file without
overwriting anything, writes a completion footer, and fsyncs both file and
directory before retirement. Partial exports remain on disk for inspection;
they do not authorize retirement. A completed archive is sensitive: it contains
source text and publication/receipt history. Choose durable storage and backups;
`/tmp` is appropriate only for test fixtures.

The digest is a ship-side snapshot compare-and-set token, not a checksum of
the JSONL encoding. The ship cannot prove a remote archive was persisted: the
trusted owner attests that through `location`. Retirement removes only this
binding's duplicated admission/delivery records and binding config; it neither
deletes nor reruns the session. The latest 128 retirement receipts remain on
ship; identical retries within that window are idempotent. Remove unused
bindings or export/retire used bindings before renaming/deleting their session.

## Native nouns

Import `hh=harness-hand` from `/sur`, then poke `%harness` with mark
`%harness-hand` and a `request:hh`:

```hoon
['request-17' %observe 'support-chat' 'source-message-17' 'alice' 'Hello']
```

Watch `/hands/request-17` before the poke. Its `%noun` fact is
`(each json @t)`, sharing ACP's result/error semantics. Use distinct request ids
for concurrent requests, unwatch after the result, and recover through scries
when a response is lost. A successful poke ack alone is not admission success.

- `/x/hands/<binding>`: binding/observation JSON status.
- `/x/hand-outbox/<hand>`: publication JSON outbox.
- `/x/hand-state`: owner-only typed bookkeeping state.
- `/x/hand-index`: owner-only typed `index:hh`, the open records, each
  hand's newest observations and each session's bindings.

Eyre projects the JSON scries at `/~/scry/harness/hands/<binding>.json` and
`/~/scry/harness/hand-outbox/<hand>.json`. Both transports call the same pure
gates in `desk/lib/harness-hand.hoon`.

## Adapter scope

The [Tlon hand](tlon.md) maps authenticated activity to `observe`, encodes the
channel/thread as an opaque address, and implements `publish`. Its DM/channel
protocols and social permissions stay in `%harness-tlon`, outside the head.

The head retains bindings, queues, and outboxes across reloads. The hand
protocol supplies neither supervision, per-worker credentials, nor per-binding
model budgets.
