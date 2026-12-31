# %steward

Ship-native umbrella agent: the durable, always-on ship-side half of an ephemeral bot harness. A harness (openclaw, hermes, or any future harness) talks to one agent regardless of which features it uses.

## concept: modules

`%steward` is built around **modules**, each a cohesive feature area. Each module is independently versioned and owns its own protocol types and mark family, so modules can evolve without dragging each other along:

| Module       | sur file                         | marks                                                                    |
|--------------|----------------------------------|--------------------------------------------------------------------------|
| (core)       | `sur/steward.hoon`               | `%steward-action-1`                                                      |
| `lens`       | `sur/steward/lens.hoon`          | `%steward-lens-action-1`, `%steward-lens-update-1`                       |
| `gateway`    | `sur/steward/gateway.hoon`       | `%steward-gateway-action-1`, `%steward-gateway-update-1`                 |
| `automation` | `sur/steward/automation.hoon`    | `%steward-automation-action-1`, `-command-1`, `-dispatch-1`, `-response-1`, `-update-1`, `-tasks-1` |
| `prompts`    | `sur/steward/prompts.hoon`       | `%steward-prompts-action-1`, `-command-1`, `-dispatch-1`, `-response-1`, `-update-1`, `-files-1`, `-names-1` |
| `deputy`     | `sur/steward/deputy.hoon`        | `%steward-deputy-action-1`, `-command-1`, `-response-1`                  |
| `commands`   | `sur/steward/commands.hoon`      | `%steward-commands-action-1`, `-update-1`, `-answer-1`, `%steward-commands-1` |
| `models`     | `sur/steward/models.hoon`        | `%steward-models-action-1`, `-command-1`, `-dispatch-1`, `-response-1`, `-update-1`, `-catalog-1`, `-question-1`, `-reply-1`, `%steward-models-1` |
| `journey`    | —                                | —                                                                        |

Each sur file is versioned on its own (`++v1`), referenced by callers as `action:v1:lens`, `update:v1:gateway`, etc. The core `sur/steward.hoon` carries only cross-cutting config (currently just `%configure`); each module's protocol lives in its own file.

Modules:

| Module       | Purpose                                                                |
|--------------|------------------------------------------------------------------------|
| `lens`       | Per-run bot introspection (folded in from the former `%context-lens`). |
| `gateway`    | Harness liveness tracking + offline DM auto-replies.                   |
| `automation` | Durable best-effort mirror of OpenClaw cron task definitions, propagated bot → owner → client. |
| `prompts`    | Projection of the OpenClaw workspace prompt files, with edits relayed back to the harness. |
| `deputy`     | A trusted bot's commands, relayed to its owner's ship and run there as the owner. |
| `commands`   | A bot's slash command list, mirrored bot → owner for the owner's clients, and a read of the values the bot offers for one argument. |
| `models`     | A bot's default and pinned models, mirrored bot → owner, with a change to one conversation's model relayed owner → bot, and a read of the models one conversation can be switched to. |
| `journey`    | Content-free OpenClaw DM and channel delivery telemetry.                |

The app helper core keeps each module's logic in its own sub-core: `le-core` for lens, `ga-core` for gateway, `au-core` for automation, `po-core` for prompts, `co-core` for commands, `mo-core` for models, and the stateless `de-core` for deputy and `jo-core` for journey telemetry. Adding a stateful or protocol-bearing module means a new `sur/steward/<module>.hoon`, its own mark family, and a dispatch arm in the app — existing modules and marks are untouched.

## state model

State is versioned (`state-9` today), defined in the app file; `on-load` migrates older shapes forward one version per step. Cross-cutting config is top level; each module owns its own slice, typed from its own sur file:

```
state-9 (%9, current)
  owner       (unit ship)        shared owner config; ~ = inert
  bots        (set ship)         owner-side trusted lens bots
  lens        state:v1:lens      stored lens run records
  gateway     state:v1:gateway   liveness + auto-reply bookkeeping
  automation  state:v1:automation
    tasks     (map ship tasks)   per-ship ID-keyed task maps (+$ tasks is (map @t task))
    requests  (map request-id incoming-request)   owner-side in-flight edits (see edit loop)
    pending   (map request-id pending-command)    bot-side commands awaiting the harness
    sweep     @da                when the armed cleanup timer wakes
  prompts     state:v1:prompts
    files     (map ship prompts) per-ship file maps: the local projection and mirrored bots
    requests  (map request-id incoming-request)   owner-side in-flight edits
    pending   (map request-id pending-command)    bot-side commands awaiting the harness
    rewatch   (map ship [attempt=@ud wake=@da])   owner-side retries of nacked mirror watches
    sweep     @da                when the armed cleanup timer wakes
  commands    state:v1:commands
    lists     (map ship commands) per-ship command lists: the local projection and mirrored bots
    rewatch   (map ship [attempt=@ud wake=@da])   owner-side retries of nacked mirror watches
  models      state:v1:models
    entries   (map ship models)   per-ship models: the local projection and mirrored bots
    rewatch   (map ship [attempt=@ud wake=@da])   owner-side retries of nacked mirror watches
    unacked   (map ship (qeu request-id))         owner-side commands per bot whose poke is not yet acked
```

Migrations so far:

- `%0 → %1`: the gateway slice gained two leading fields — `notify-on-start=?` (an owner-initiated stop is pending) and `last-interaction=@da` (when anyone last engaged the bot). They lead so the migration is a one-line cons, `[| *@da gateway.old]`. A migrated bot whose gateway is already `%up` or `%down` also seeds its `bot-liveness` claim (see the gateway module).
- `%1 → %2`: the automation module arrives with an empty slice. The app keeps the pre-%2 shapes (`state-1`, `state-0`, `gateway-0`) only for `on-load`.
- `%2 → %3`: the gateway slice gained the status-message toggle.
- `%3 → %4`: every stored task gains `delivery`, and every `agentTurn` payload gains `tools-allow`. Both migrate as `~` and the harness's next projection supplies them, since the mirror is derived. A bot-side `pending-command` carries a task inside its `edit`, so pending commands are widened too rather than dropped. The pre-%4 shapes live in the sur under `+v0`, alongside the current ones, with `+widen-task` and `+widen-edit` beside them; `on-load` is their only caller.
- `%4 → %5`: the prompts module arrives with an empty slice, and the automation slice gains `sweep`, the wake time of its armed cleanup timer. Both sweep times start in the past, so the load's reconcile step arms both sweeps and subscribes the trusted set to the new prompts feed. `state-4` (with its `automation-4` slice) and earlier remain only for `on-load`.
- `%5 → %6`: the prompts allowlist gains `MEMORY.md`. The shape is unchanged; the tag marks the ships the load refreshes: it kicks the local harness feed, so a harness that stayed connected projects again under the wider allowlist, and re-watches every live mirror, since a `%5` owner dropped every snapshot that carried the file (see [owner-side mirroring](#owner-side-mirroring-1)). `state-5` remains only for `on-load`.
- `%6 → %7`: the commands module arrives with an empty slice. The load's reconcile step watches every trusted bot's commands feed. `state-6` remains only for `on-load`.
- `%7 → %8`: the models module arrives with an empty slice. The load's reconcile step watches every trusted bot's models feed. `state-7` remains only for `on-load`.
- `%8 → %9`: every stored command gains `args`, set to an empty JSON array, and `weight`, set to 0; lists and retries are kept. A bot's next projection, or a mirrored bot's next fact, supplies the real value. `state-8` and `state-7`, with their `commands-8` slice, remain only for `on-load`.

The automation `tasks` map holds one entry per ship: the **local projection** lives under `our`, written only by accepted `%project` actions, and each **mirrored remote bot** lives under its own ship, written only by facts from the subscription to that bot. The writers are disjoint by key, so the two never collide. Every entry follows the same presence rule: absent until its first projection or snapshot arrives, present (possibly empty) afterward — an empty entry means "synced, zero tasks", an absent one means "never synced". `state-1` is unreleased, so this shape replaced the earlier flat task map in place with no extra state version; `state-0-to-1` is unchanged (it initializes automation from the bunt, which yields an empty map).

`owner` is shared: the lens module sends runs to it, and the gateway module treats its DMs as owner activity worth auto-replying to. `bots` is the owner-side allowlist of ships permitted to fan lens runs in (see the `%entry` gate below); managed via the core `%trust-bot`/`%untrust-bot` pokes. Clients read the set from `/x/v1/bots` and treat a trusted ship as the user's bot throughout the app: its DM is the bot screen, new workspaces invite it, and its DM posts drive onboarding. With several trusted ships the client prefers the user's Hosting bot, then takes the first in the scry's order (lowest `@p`), so trusting another ship can change which one is shown.

`on-load` delegates to `load`, which decodes the persisted vase as `versioned-state` and migrates one version per step (`state-0-to-1` through `state-8-to-9`). Automation's migration never auto-subscribes an already-trusted bot set — its mirroring starts only from an explicit `%trust-bot` poke; the `%4 → %5` prompts step, the `%6 → %7` commands step and the `%7 → %8` models step do subscribe them, and the `%5 → %6` step kicks the harness feed and re-watches the mirrors already live (see the prompts module). `on-save` always writes the current `state-9` shape. A malformed or unrecognized persisted state fails visibly during decode; it is not replaced with bunt state.

`run` (in `sur/steward/lens.hoon`):

```
complete  ?       whether a finalized (final=&) record has been received for this id
received  @da     when the latest poke for this id arrived
payload   json    the run record, stored as typed JSON
```

The lens payload is stored as a typed `$json` value (`enjs:format`/`dejs:format` on the wire). The gateway enforces size caps and truncation before poking; the ship relays and stores the parsed JSON without interpreting its contents, and re-serializes it on read. (Storing typed `$json` is fine — an earlier worry that embedding `$json` in a mark sample made ford's tube checks diverge turned out to be a mark-arm/type **shadowing** bug, not a property of `$json`. The mark captures the real type in an outer core, `=> |% +$ jsn json --`, and uses `same` as the json fist so the `++json` grow/grab arms don't shadow the `$json` type.)

## module: lens

Makes a bot's run records — trigger, tool calls, timings, output — durable on the owner's ship and reachable from any client (including mobile), without the client ever talking to the gateway.

One agent, two roles; the same code runs on every ship, and the role is determined by **who poked it** (the `%steward-lens-action-1` ownership gate has already vetted the source — see below):

- **bot ship role** (`src == our`): the local gateway pokes `%steward-lens-action-1` with a run record. `le-poke-action` sends it to the configured `owner` as a `%steward-lens-action-1` poke. Ames retries until ack, so owner-ship downtime or gateway restarts don't drop finalized runs once poked.
- **owner ship role** (`src` is a trusted bot — in our `bots` set): a bot sent us its run. `le-poke-action` stores it keyed `[bot=src id]`, gives a fact on `/v1/lens`, and answers scries for clients.

A self-owned bot (`owner` equal to `our`) is stored directly during send with no network hop.

The lens action is a tagged union of three shapes:

- **`%entry`** `[%entry id=@t payload=json final=?]` — a run record from the gateway. `final=&` marks the run complete; `final=|` is an in-progress milestone that upserts a partial record. A finalized run is never demoted back to partial by a late `final=|` (the late partial is dropped). Oversized payloads (jammed size over 512KB) are dropped to bound loom usage.
- **`%retry`** `[%retry bot=ship id=@t]` — an owner-initiated request to re-dispatch a failed/aborted run. The symmetric case to `%entry` (bot → owner): retry flows owner → bot. If `bot == our`, the agent emits a `%retry-requested` fact on `/v1/lens` for the local gateway to act on; if `bot != our`, the owner's steward relays a cross-ship `%retry` poke to that bot's steward, which then emits the fact for its own gateway. Retry never mutates stored state — the gateway creates a fresh run and pokes it back via `%entry`.
- **`%configure`** `[%configure max-runs-per-bot=@ud]` — set the per-ship retention cap (local only); applied to every bot immediately.

### cron runs

A scheduled task's runs are lens runs. The gateway stamps each cron run's payload with `lens.cron`: the job's `jobId`, `test: true` for a [test run](#edit-loop), the reply a test run produced as `output` (it is posted nowhere else), and the host's verdict on a scheduled run as `outcome` (`status` `ok`/`error`/`skipped`, `error`, `summary`, `delivered`, `deliveryStatus`, `deliveryError`). Runs recorded before the stamp carry the job only in their trigger preview, `"cron job <id>"` with `runKind` `"cron"`. The `/x/v1/lens/cron` scries page one job's runs by either mark (see the [scry surface](#scry-surface)); steward reads the payload only for that match and still stores and relays it opaquely.

### retention

Count-bounded only — lens runs are durable memory, not transient logs, so there is **no time-based expiry**. Each bot keeps at most `max-runs-per-bot` records (default 3,000, seeded at install; changed via `%configure`). When a bot exceeds the cap, the oldest by `received` are dropped. Enforced on every insert (bounds that bot's tail) and on `%configure` (re-applies a new cap to every bot). No prune timer.

## module: gateway

Tracks the liveness of an external harness process and sends offline DM auto-replies on the bot's behalf while it's down — the part the harness can't do for itself, since no harness code runs during downtime. Ported from the former standalone `%gateway-status` agent, which has since been removed — harnesses poke this module directly.

The harness reports its lifecycle via the gateway action: `%gateway-start` (with a `boot-id` and a lease expiry), periodic `%gateway-heartbeat`s that extend the lease, and a graceful `%gateway-stop`. A behn timer on `/gateway/lease-check` fires at the lease expiry; if no heartbeat renewed it, the gateway is marked `%down`. `boot-id` matching distinguishes graceful-stop recovery from crash recovery exactly as in the original agent (stop clears `boot-id` so late heartbeats can't revive it; crash/expiry retains it so a delayed heartbeat can).

While the gateway is not live, a DM from the configured `owner` triggers a canned offline auto-reply to that ship (subject to a dedupe on the triggering message key and a `reply-cooldown`). Around stop/start transitions, a "restarting" 🔧 / "back online" ✅ notice is sent to the owner if the bot was **recently active** — within `active-window`, either the owner DM'd it (`last-owner-msg`) or anyone engaged it (`last-interaction`: a group @-mention of the bot, a reply in one of its threads, or a DM from any ship but itself). Plain traffic in channels the bot merely observes does not count. Both signals come from the subscription to `%activity /v5`; the auto-reply stays owner-DM-only.

### owner-initiated restarts

The `reason` on `%gateway-stop` is free text; most stops carry the harness's generic reason (OpenClaw core sends `"gateway stopping"`). A stop whose reason names something the owner did themselves is **owner-initiated** and skips the activity gate — the owner just asked for the restart in the app and would otherwise hear nothing:

| reason         | 🔧 text                                                             |
| -------------- | ------------------------------------------------------------------- |
| `model-change` | "Sato is restarting to switch models. I should be back shortly. 🔧" |

An owner-initiated stop also latches `notify-on-start`, so the next `%gateway-start` sends ✅ regardless of activity. The latch is honoured only while the stop is recent (`now - last-stop < ~m15`, evaluated at start — no timer); a restart that takes longer falls back to the activity gate. Start clears the latch either way. There is no dedupe: rapid model cycling sends one 🔧/✅ pair per restart.

### stop-reason marker (hosted)

Hosted bots are restarted by their supervisor (`tlawn.py`), not by anything the ship can see, so the truthful reason has to be handed to the plugin out of band:

- `tlawn.py` sets `TLON_GATEWAY_STOP_REASON_FILE` in the gateway's environment (hosted path `/tmp/tlon-gateway-stop-reason`). Unset ⇒ the plugin never looks for a marker (self-hosted, dev, integration harnesses).
- When a reload is a primary-model change, `tlawn.py` writes the token `model-change` to that file immediately before terminating the gateway; it clears the file at boot, before every write, and after the reload cycle consumes it. The file is created root-owned with `O_CREAT|O_EXCL|O_NOFOLLOW` after an `unlink`, so a path planted by the gateway's uid is never followed.
- The plugin's `gateway_stop` handler reads the marker (regular file, owned by uid 0, mtime under 5 minutes, one token matching `^[a-z][a-z0-9-]{0,63}$`) and passes it as the poke `reason`; otherwise it forwards core's reason unchanged. The plugin never deletes the marker.
- Version skew is safe in both directions: an old plugin sends the generic reason (today's behaviour); an old desk ignores an unknown reason (`reason+so` accepts any cord).

### liveness publication

On every liveness transition the module publishes a `bot-liveness` claim into the bot's own `%contacts` profile (`%contact-action-1` `%self`, wire `/gateway/liveness`): `offline` on `%gateway-stop` and on lease expiry, `online` on `%gateway-start` and on a heartbeat that revives an expired lease. Peers who have met the bot see it as a dimmed avatar / "Bot · Offline" badge. Format, semantics and audience are in [bot-liveness.md](../../../harness/bot-liveness.md).

`owner` is the shared top-level `(unit ship)`, set via the core `%configure`, so a harness sends two pokes at startup: the core `%configure` for the owner, then the gateway `%configure` for timings. The gateway action's own `%configure` carries only timing (`active-window`, `reply-cooldown`); the owner is set once at the core level.

## module: deputy

A bot's own pokes arrive at its owner's ship signed as the bot, and `%activity`, `%groups`, `%channels`, `%notes` and `%buckets` take the pokes below only from their own ship. So a bot on a moon that is asked to "mute general for me" can mute it only for itself. The deputy module lets a bot the owner trusts have a fixed set of commands run on the owner's ship, as the owner. Both ships run it: the bot's `%steward` relays, the owner's `%steward` runs. It keeps no state.

### commands

`command:v1:deputy` is the whole of what a bot can ask for. The owner's `%steward` turns each case into one poke at a local agent (and, for a bucket, a watch for its answer) and relays nothing else, so adding a capability means adding a case in a new mark version.

| command | local poke | effect |
| --- | --- | --- |
| `[%read source]` | `%activity`, `%activity-action-2`, `[%read source %all ~ &]` | everything under the source is marked read; the base source is every chat. `%activity` acks a source it has nothing for and changes nothing, so `[%done ~]` then means only that nothing is unread there |
| `[%adjust source volume=(unit volume-map)]` | `%activity`, `%activity-action-2`, `[%adjust source volume]` | sets the source's notification levels, or with `~` clears them |
| `[%create-group create-group]` | `%groups`, `%group-command`, `[%create create-group]` | a group the owner hosts |
| `[%delete-group flag]` | `%groups`, `%group-command`, `[%group flag %delete ~]` | deletes a group the owner hosts |
| `[%create-channel create-channel]` | `%channels`, `%channel-action-2`, `[%create create-channel]` | a channel the owner hosts |
| `[%create-notebook title group readers]` | `%notes`, `%notes-action-1`, `[id %create-group-notebook title group readers]` | a notebook the owner hosts, listed in the group as a notes channel |
| `[%create-bucket name title group readers writers]` | `%buckets`, `%buckets-action-1`, `[id %create name title group readers writers]` | a bucket the owner hosts |

The types are pinned to version arms (`source:v10` and `volume-map:v10` of `sur/activity-ver`, `create-group:v8` of `sur/groups-ver`, `create-channel:v10` of `sur/channels-ver`). A notebook and a bucket are named by plain fields, and their requests to `%notes` and `%buckets` carry the command's id as the request id.

Every command that names a group (all but `%read`, `%adjust` and `%create-group`) is run only for a group this ship hosts and has. A group hosted elsewhere is not the owner's to change through a bot, whatever seat the owner holds there: `%channels-server` would let an admin make a channel in it. And `%channels` would keep a channel whose group is missing.

### command loop

1. The harness on the bot watches `/v1/deputy/<uv>` on its own `%steward` for every command. For notebook creation it also watches `/v1/deputy/<uv>/notebook` for the assigned IDs. It then pokes Steward `%steward-deputy-action-1` `[%run id owner command]`. The id is the harness's, and `owner` is the ship the harness built the command for.
2. The bot's `%steward` pokes the configured owner's `%steward` with `%steward-deputy-command-1` `[id sent command]` on wire `/deputy/command/<uv>`, where `sent` is its own `now`. The action crashes with no owner configured, or when `owner` is not the configured owner: the harness keeps its own owner setting, and a command built for one ship must not run on another.
3. The owner's `%steward` runs the command only for a ship in `bots`, or for itself when it is its own bot (its configured owner is itself), and a command that names a group only for a group it hosts and has. A channel must have a name the ship does not already use for one of that kind, in `%channels` or `%channels-server`: names are unique on a host across its groups, and `%channels` crashes on one it has. A command from a trusted bot that arrives more than 45 seconds after `sent` is acked and answered `[%expired ~]`. Otherwise it acks the command and answers `[%refused tang]` with the reason, poking no agent: to a trusted bot on `/deputy/response`, and to any other ship on `/deputy/denial`, whose nack is not followed since any ship can earn that answer. Else it pokes the local agent on wire `/deputy/run/<bot-p>/<uv>`. A bucket instead uses wire `/deputy/bucket/<bot-p>/<uv>` for two cards in one event: a watch of `%buckets`' `/v1/requests`, then the poke. Both are local, so the watch is in place before the poke runs.
4. That agent's ack is the command's answer. `%activity` and the group server finish the work before they ack, so `[%done ~]` means it is done. `%channels` does not: it acks a `%create-channel` and then asks `%channels-server`, which still refuses a channel in a group the owner cannot administer, so `[%done ~]` there means only that the request was taken. `%notes` makes a notebook as it takes the poke, so its ack means the notebook exists; it lists the notebook in the group afterwards, with a poke of its own. On the notebook wire `/deputy/notebook/<bot-p>/<uv>`, Steward watches the local `/v1/request/<uv>` after the ack and forwards the cached `%notes-response-1` notebook summary before `%done`. If the watch fails or no receipt arrives within five seconds, Steward closes the request with `%done` because Notes has confirmed creation. The bot accepts only a notebook hosted by its configured owner from that owner and emits the summary only on `/v1/deputy/<uv>/notebook`. This gives the harness the assigned flag and root folder even while the group listing is in flight. `%buckets` is the exception to the rule: it acks a create it goes on to refuse and reports either outcome as a `%buckets-req-response-1` fact on `/v1/requests`, the path every local request shares. So for a bucket the answer is the fact carrying the command's id: `%error` is `[%failed ~[message]]`, anything else but `%pending` is `[%done ~]`, and the watch is left once it arrives. A nacked bucket poke is `[%failed tang]` as for any agent; a positive ack answers nothing. The owner's `%steward` pokes the bot's `%steward` with `%steward-deputy-response-1` `[id result]` on wire `/deputy/response`: `[%done ~]` for a positive ack, `[%failed tang]` for a nack.
5. The bot's `%steward` accepts a response only from its configured owner, gives the deputy result on `/v1/deputy/<uv>`, and kicks both paths. A bot without the optional receipt still gets the command result.

The owner's ack of step 2 is not an answer: a refusal or the local agent's ack follows as a poke. Its nack is: the bot's `%steward` answers `[%unsupported tang]` on the path itself. An owner that knows the command acks it even to refuse it, so a nack means its desk predates the module or the command. The harness treats the two differently: `%refused` is the owner's ship turning the bot down and is final, while `%unsupported` leaves other routes to the owner's account open.

Ames holds a poke for a ship it cannot reach and delivers it when the ship is back, so without the limit a `%read` sent before an outage would also mark read whatever arrived during it. The 45 seconds are shorter than the minute the harness waits, so a command it has reported as unanswered is not run afterwards. The two ships' clocks are compared, and a difference between them moves the limit by that much.

Nothing is stored on either ship, so nothing is retried or replayed. A harness that is not watching when the answer arrives has given the command up, and the answer is dropped. An owner that is offline answers when it returns; the harness decides how long to wait.

Being in `bots` is the whole authorization: `%trust-bot` now grants a bot these commands as well as lens fan-in and the automation, prompts, commands and models mirrors, and `%untrust-bot` withdraws them. A ship that is its own bot relays to itself through the same pokes, and needs no entry in `bots`.

## module: journey

Emits content-free delivery telemetry for OpenClaw bot DMs and new chat/gallery posts and replies. The module watches `%chat /v4` on `/journey/chat` and `%channels /v4` on `/journey/channels`. It checks the relevant `%contacts` profile for a valid `bot-info` claim identifying `"harness":"openclaw"`. Missing contacts, unavailable `%contacts`, and missing or malformed claims emit nothing. The observer stores no state and adds no poke, watch, or scry surface.

DM stages are `owner_message_sent`, `bot_message_received`, `bot_message_sent`, and `owner_message_received`. Bot-side stages use the configured owner; owner-side stages apply only to structurally sponsored moons. Channel stages are `group_host_message_received` and `owner_group_message_received`; the latter requires the bot's moon sponsor to have the channel locally. Edits, reactions, legacy diary channels, and Notes notebooks emit no channel stages.

DM and channel observations share the same best-effort contact check: profiles already delivered by ordinary peering qualify later messages, with no profile fetch or backfill. Events use the canonical DM ID or the channel message's sender `author/sent` correlation key and emit through `%logs` with source `steward/journey`. Channel host IDs differ from the sender key. See [Bot message journey observability](../../../../packages/openclaw/docs/message-journey-observability.md) for the cross-system event contract and correlation details.

## module: automation

Stores the latest complete OpenClaw cron definition set successfully submitted by the local harness, and propagates it bot → owner → client. OpenClaw remains authoritative for scheduling and execution; this module is a durable, locally readable, best-effort mirror and must not be treated as continuously fresh while the harness is offline or reconciliation is failing.

Like lens, one agent serves two roles, and one feed serves both. On the **bot ship**, an accepted `%project` writes the local projection (the `our` entry) and announces the change on `/v1/automation/tasks`, which admits the configured owner cross-ship. On the **owner ship**, `%trust-bot`/`%untrust-bot` drive a subscription per trusted bot, whose facts maintain that bot's entry; every applied change re-emits on the owner's own `/v1/automation/tasks` for its clients, and the whole map is scriable at `/x/v1/automation/tasks`. A self-owned bot (`owner` equal to `our`) serves both roles with no self-subscription: `%project` writes the `our` entry directly and the feed serves it like any other entry.

The v1 state is `tasks=(map ship tasks)` with `+$  tasks  (map @t task)` (see the [state model](#state-model) for the per-entry writer and presence rules). The OpenClaw job ID is used only as the inner map key. A stored `task` value has no ID field, so the ID is neither duplicated in state nor inside the JSON value returned by the scry. Every supported definition field is optional and retains its presence or absence:

| Task field | Hoon value | JSON field |
|------------|------------|------------|
| agent assignment | `(unit @t)` | `agentId` |
| display metadata | `(unit @t)` for name and description | `name`, `description` |
| enabled state | `(unit ?)` | `enabled` |
| schedule | `(unit cron-schedule)` | `schedule` |
| execution target | `(unit @t)` for each value | `sessionTarget`, `wakeMode` |
| payload definition | optional `kind`, `message`, and `tools-allow` | `payload` |
| delivery | `(unit delivery)` | `delivery` |
| definition timestamps | `(unit @da)` for each value | `createdAtMs`, `updatedAtMs` |

`delivery` is where a run's output goes: `mode` (`%none`, `%announce`, `%webhook`), `channel` naming the transport (`'tlon'`), `to` giving the address within it — a channel nest, or a ship for a DM — and an optional `failure-destination` for failure notices. The host's cron store carries it and routes on it, but `openclaw/plugin-sdk/types` does not declare it, so both the projection and the edit mapping read and write it off the host's own shape rather than the plugin declaration. The host requires `mode` when a create sets a delivery and allows a patch to omit it, so the create mapping requires it and the update mapping does not. The host's `thread-id`, `best-effort` and `completion-destination` are not mirrored; a patch that omits a field leaves the host's value alone, so they survive an edit from here. The same holds for the agentTurn payload fields this does not model (`model`, `fallbacks`, `thinking`, `timeoutSeconds`, `lightContext`).

`tools-allow` is the host's tool allow-list: when set, only those tools are offered to the model. The host's own `tools-allow-is-default` marker is server-managed and not mirrored. The bot's own onboarding sets it so publishing stays out of the model's reach, so a create that means to match an onboarding job must set it too.

These shapes were checked against the cron store types of openclaw 2026.5.28, 2026.7.1, 2026.9.4, and 2026.9.33: `delivery` is unchanged across all four apart from a `completion-destination` added in 7.1, and `tools-allow` stays `payload.toolsAllow` on the wire (9.4 moves it from the agentTurn fields into a mixin shared by every payload kind, unchanged in 9.33). The plugin-facing `PluginHookGatewayCronCreateInput` declares neither field in any of the four.

Supported schedules are `cron` (`expr`, `tz`, and `staggerMs`), `at` (`at`), and `every` (`everyMs` and `anchorMs`). Millisecond duration and timestamp fields cross the JSON boundary as non-negative integer milliseconds. Pinned OpenClaw returns an `at` timestamp as ISO text; the TypeScript normalizer validates and converts it to Unix milliseconds before `%steward` receives it.

### projection behavior

The inbound action and the feed/scry update use separate, independently versioned marks so their JSON shapes can evolve separately. `%steward-automation-action-1` accepts one action, `%project`, from the local Gall source only (`src.bowl == our.bowl`). Its JSON shape is:

```json
{
  "project": {
    "tasks": [
      {
        "id": "job-id",
        "agentId": "main",
        "name": "Daily status",
        "enabled": false,
        "schedule": {
          "kind": "cron",
          "expr": "0 9 * * *",
          "tz": "UTC"
        },
        "payload": {
          "kind": "agentTurn",
          "message": "Send the daily status."
        }
      }
    ]
  }
}
```

`%project` carries the complete task set, never a delta. Accepting one replaces the `our` entry in a single state transition: an ID missing from the list is removed, an empty list clears the entry, and resubmitting the same snapshot leaves state unchanged. Validation happens before anything is written — the mark parses the JSON, and `au-build-task-map` builds the whole replacement map, crashing on a duplicate ID — so a rejected projection (bad field, unsupported schedule, duplicate ID, foreign source) leaves the previous map untouched and emits nothing. Each inbound `id` lives only as its map key.

An equal projection against an existing entry is a complete no-op: no state write, no facts — the harness reconciler re-reads on every `cron_changed` (including execution-only events), and those re-submissions must be silent. Equal-but-absent is the exception: the very first projection creates the `our` entry even when its task list is empty. Entry creation is inexpressible as task-level deltas, so the first accepted projection announces itself on the feed as one fresh full `%tasks` snapshot (even when empty); once the entry exists, a changed projection emits per-task `%set`/`%del` deltas naming the local ship, described below.

The task map has exactly one writer per entry: the harness's `%project` for `our`, a bot's subscription for that bot. The [edit loop](#edit-loop) never writes it — an edit is relayed to the harness and becomes visible only through the harness's next `%project`. Automation excludes cron execution *state*: execution events, run history (which lives in the [lens module](#cron-runs)), delivery outcome and status, session keys, `deleteAfterRun`, and other runtime-only OpenClaw fields. Those values do not enter the Hoon task type, the automation facts, or the JSON scries. The delivery *definition* — where a run's output is addressed — is part of the task and is mirrored; see [`delivery`](#module-automation) above.

### feed: `/v1/automation/tasks`

The single automation feed, on every ship — the one watch path in the agent that admits a cross-ship source: the configured `owner` (plus the local ship). On subscribe, the new subscriber alone receives one initial `%steward-automation-update-1` `%tasks` fact carrying the complete ship-keyed map, including when it is empty (the fact is given on the empty path list, targeting only the new subscriber). Thereafter every applied change re-emits on the path, each fact naming the ship whose entry it touches:

- a changed entry, as per-task `%set`/`%del` deltas — `au-core` diffs old vs new and gives a `%set` fact per added or changed ID and a `%del` fact per removed ID, whether the change came from an accepted `%project` (attributed to `our`) or from a trusted bot's subscription (attributed to that bot);
- an entry appearing — inexpressible as task deltas — as one fresh full `%tasks` snapshot to every subscriber; snapshots are always full replacements;
- an entry deletion — an untrust, a received snapshot lacking the bot's entry, or an applied `%gone` — as `%gone`, distinct on the wire from an empty `%tasks` snapshot, because presence semantics distinguish "synced, zero tasks" from "entry removed".

An equal `%project`, or a received snapshot that leaves the stored entry unchanged, gives total silence. A subscribed client applying facts in order reproduces the stored map. When core `%configure` replaces the owner, the previous owner is kicked off this path (the local ship is always permitted and never kicked; kicking a ship with no subscription is harmless).

### owner-side mirroring

The owner's subscriptions are driven by the core `%trust-bot`/`%untrust-bot` pokes:

- **`%trust-bot`** watches the bot's `/v1/automation/tasks` on wire `/automation/tasks/(scot %p bot)`. The watch is guarded on subscription liveness in `wex.bowl` — not trust-set membership — so re-poking `%trust-bot` is an idempotent "ensure subscribed": a no-op while a subscription is live, a repair after a nacked watch. Subscribing does not create an entry; a bot becomes mirrored only when its first snapshot fact arrives.
- **`%untrust-bot`** leaves the subscription unconditionally (a `%leave` with no live subscription is harmless), deletes the bot's entry, and emits `%gone` on the feed — but only if the entry existed, so untrusting a bot before its first snapshot leaves nothing behind and emits nothing. The mirror is current state, not history: a stale entry for an untrusted bot would misrepresent "bots we manage" (contrast lens, which keeps runs on untrust because runs are history).
- Trusting or untrusting the **local ship** is an automation no-op: there is never a self-subscription, and the `our` entry is `%project`-owned, untouched by trust changes.

Application is **wire-ship-scoped**: every received fact arrives on a wire naming its bot, and only content attributed to that ship is applied — the receiver-side transitive-relay guard. On a `%tasks` snapshot the owner replaces (and creates) that bot's entry with **the bot's own entry in the received map**, deleting the local entry when the snapshot lacks it (the wiped-bot repair) — entries in the map naming other ships are ignored. Any missed-delta window — kick, revive, upgrade — therefore self-heals on the next snapshot, and a snapshot equal to the stored entry changes nothing and emits nothing. `%set` upserts and `%del` removes within the entry; `%del` of an unknown ID is a no-op, a delta for a ship with no entry is ignored rather than creating one, and a delta or `%gone` naming any ship other than the wire's bot is ignored. On `%kick`, the owner resubscribes iff the bot is still trusted. A watch-nack is slogged and otherwise ignored — mirrored state is preserved, and the manual recovery is re-poking `%trust-bot`.

### edit loop

The owner creates, updates, and deletes a bot's tasks through a request/response loop laid out on the ACUR pattern (see channels, groups, notes, and tloncorp/hoon-reference): `a-automation` local-only actions, a `c-automation` owner-gated command, the existing `update` as `u-automation`, and a notes-style per-request `response`. Every edit carries a `request-id` (`@uv`, minted from entropy when the client supplies none) and terminates in exactly one typed `response-body`: `%created id`, `%updated id`, `%deleted id`, `%started id run`, `%error type message`, or `%pending status`. `action-error` is `%not-authorized`, `%not-found`, `%invalid`, `%harness-offline`, `%harness-error`, `%unknown`. Errors are returned as data, never as a crash, so the client can tell them apart.

The verb is flat and reuses `task`, whose all-optional fields make `%update` a natural patch:

```
[%create =task]
[%update id=@t =task]
[%delete id=@t]
[%test id=@t]
```

`%test` asks the harness to run task `id` once, now, outside its schedule and delivering nowhere. The harness answers `%started id run` once the run is under way, `run` naming the lens run that records it; the run's progress and reply then arrive like any lens run. Nothing about the task changes, so no mirror delta follows. A bot whose desk predates `%test` nacks the command poke (`%unknown`), and a plugin that predates it answers `%invalid`.

**Steward is a pure relay.** No hop writes the task map. OpenClaw applies the edit, fires `cron_changed`, the plugin re-projects, and the mirror emits `%set`/`%del`; the response tells the client "accepted or rejected", the mirror delta confirms.

The hops, and the response walking back the same way:

1. **client → owner** (`a-automation` `%edit rid bot edit`, or `POST /steward/~/v1/automation`). The owner records an `incoming-request` (bot, held HTTP id, poke status, result, `final-at`, `fetched`).
2. **owner → bot.** Watch the bot's `/v1/automation/request/<owner>/<uv>` first so the response cannot be missed, then poke `c-automation` `%edit rid edit` under `%steward-automation-command-1`, then arm a 20-second behn wake. The owner always pokes the bot; gall loops the poke back when the bot is this ship, so a self-owned bot takes the same path. Wires are `/automation/req/<bot>/<uv>/{watch,poke,wake}`.
3. **bot → harness.** The bot admits the command only from its configured owner. If nothing local is subscribed to `/v1/automation/harness` (checked in `sup.bowl`), it answers `%error %harness-offline` at once. Otherwise it records a `pending-command` and gives a `dispatch` (`[rid edit]`) fact on the harness feed under `%steward-automation-dispatch-1`. On subscription, Steward replays the current owner's pending commands oldest first and closes commands from other requesters with `%not-authorized`.
4. **harness → bot** (`POST /steward/~/v1/automation/finalize` on the bot, or `a-automation` `%finalize rid body`; both local only). The plugin uses the HTTP route because its synchronous reply confirms the arm ran, where a channel poke's acknowledgement is only logged. The bot gives the `response` on the requester's per-request path under `%steward-automation-response-1` and drops the pending record. A finalize for an unknown id is ignored. There is no bot-side deadline: a late answer still completes the request.
5. **bot → owner → client.** On the response fact the owner finalizes: stores the body, gives the `response` on the local `/v1/automation/request/<uv>` path, completes a held HTTP request exactly once, and leaves the bot watch. A watch nack finalizes `%not-authorized`; a poke nack finalizes `%unknown`; a poke ack records `%acked`.

**Pending.** When the 20-second wake fires before a terminal response, the owner completes the held HTTP request with `%pending status`, gives the same on the local path, and keeps the record. A late response overwrites it and is served by GET and on the per-request path, which replays a stored result at subscribe time.

**Sweep.** `/automation/cleanup` fires every five minutes on both sides. Terminal records go once fetched or after a day; a `%pending` result and a bot-side `pending-command` each live an hour; a record with no result yet is left for its wake.

#### HTTP surface

`%steward` binds `/steward` in Eyre on init and on every load. Every route requires Eyre's authenticated session; a request id is not a capability, so GET is gated like POST. Every `POST` must send `content-type: application/json` (a `charset` parameter is fine) or it gets 415 `content-type must be application/json` before anything else: a cross-site form can only send text, urlencoded or multipart bodies, so this forces a CORS preflight and blocks a forged edit or finalize riding the owner's session cookie. The prompts routes apply the same check.

- `POST /steward/~/v1/automation` — body `{ "requestId"?: "0v…", "bot": "~ship", "action": { "create": { …task } } | { "update": { "id": "…", …task } } | { "delete": { "id": "…" } } }`. Held open until the terminal response or the pending wake; the body is the `response` JSON. Malformed input is a 400.
- `GET /steward/~/v1/automation/request/<uv>` — the current record as `response` JSON (`%pending` with the poke status while in flight); marks it fetched. Unknown is 404.
- `GET /steward/~/v1/automation/tasks` — the mirror, as the tasks scry's JSON.
- `POST /steward/~/v1/automation/finalize` — bot side, for the harness. Body is the `response` JSON `{ "requestId": "0v…", "body": { … } }`; answers `{ "requestId", "finalized" }`, with `finalized` false when the id is no longer pending, so a retry after a lost reply is harmless. Malformed input is a 400.

The `response` JSON is type-discriminated like the notes v1 envelope, with the message as an array of strings:

```json
{ "requestId": "0v4.jd3o0", "body": { "type": "created", "id": "job-id" } }
{ "requestId": "0v4.jd3o0", "body": { "type": "error", "errorType": "harness-offline", "message": [] } }
{ "requestId": "0v4.jd3o0", "body": { "type": "pending", "status": "acked" } }
```

### OpenClaw reconciliation

The implementation targets OpenClaw `2026.9.33` (hosted bots stay on `2026.7.1` until the bundle flips; the plugin's SDK devDependency matches, the repo pins Node 24.22.1, and the dev container also runs `2026.9.33`), which provides `gateway_start`, `cron_changed`, `gateway_stop`, and `getCron()`, but not `cron_reconciled`. A job the plugin cannot represent (an unsupported schedule kind such as `on-exit`, a malformed field, a duplicate ID) is dropped from the snapshot and reported to telemetry rather than failing it, so one odd job cannot leave the mirror permanently stale. OpenClaw's own monitor jobs (declaration keys `heartbeat:` and `skill-collection-review:`) are left out without a report: core refuses every client edit and delete of them. On `gateway_start` and on every `cron_changed` action—including execution-related `started` and `finished` actions—the Tlon plugin calls `getCron().list({ includeDisabled: true })`, normalizes the complete result, and submits one `%project` poke. A genuinely successful empty list therefore clears the projection; unavailable cron access or a failed read does not masquerade as an empty list.

Two descriptions are refused at the plugin, as typed `invalid` answers rather than silent corrections. Agent onboarding keeps its primary job's slot key in `description` (`tlon-agent-primary:<groupId>`) and finds that job by matching the string exactly, so an edit may neither rename a slot description — which orphans the slot and makes onboarding create a duplicate job — nor mint one on an ordinary job. Resending a slot description unchanged is allowed, so a client that round-trips a whole task is unaffected, and an edit that leaves `description` alone never reads the job list.

The v1 adapter uses one process-global monitor connection slot, so projection is enabled only when exactly one Tlon account is runnable (enabled with ship, URL, and code configured). Additional disabled or incomplete entries do not disable projection. With zero or multiple runnable accounts, gateway-start and cron-change hooks start no projection work; a one-to-many transition stops the active reconciliation epoch on the next trigger and preserves the last stored snapshots instead of targeting whichever monitor most recently published its connection.

Reconciliation work is serialized so the worker does not deliberately start overlapping snapshots. Triggers that arrive while listing or waiting for poke acknowledgement are coalesced into one follow-up read using the latest cron accessor. Cron access, normalization, connection, read, and poke-acknowledgement failures retry the complete operation after a delay while the gateway epoch remains active. Each read-and-submit attempt has a 30-second local deadline so a promise that never settles cannot permanently own the process-lifetime worker. A timed-out list is fenced before submission, and late promise rejection remains observed. Until a later operation succeeds, the ship retains its last successful projection.

`gateway_stop` cancels retry delays, abandons the current operation wait, rejects queued work, and prevents new cron-change work without clearing Steward state. An epoch check immediately before invoking the poke adapter prevents a list from an ended gateway epoch from starting a stale submission. A later `gateway_start` begins a fresh epoch and complete read without waiting for an abandoned old-epoch promise to settle. The local deadline cannot revoke a remote side effect after a poke has already been issued; acknowledgement routing and transport behavior must account for that uncertain-outcome boundary. The reconciler itself lives in process-shared state and is reused across OpenClaw discovery, full activation, and prewarm registration passes; each pass binds its own hooks to that one process-lifetime worker. Projection errors and cron telemetry errors are observed independently, so neither path suppresses the other.

These triggers repair missed changes when a later complete operation succeeds, but they do not provide exact continuous freshness. A process crash, missed event, offline OpenClaw instance, or repeated failure can leave the mirror stale.

## module: prompts

`%steward` keeps a projection of the workspace prompt files OpenClaw owns: the six whose contents are Tlon's, `AGENTS.md`, `SOUL.md`, `TOOLS.md`, `IDENTITY.md`, `USER.md` and `BOOTSTRAP.md`, and `MEMORY.md`, which Tlon seeds and the bot grows. The OpenClaw workspace is authoritative. Steward keeps the last accepted projection and never changes its file map itself for an edit: an edit goes to the harness, the harness writes the file, and the change becomes visible when the harness projects again.

### pokes are canonical, HTTP wraps them

Every operation is a poke first. Each HTTP route is there to give a client what a poke cannot: a synchronous reply, and a 4xx it can act on. `/project` and `/finalize` are thin wrappers over the same arm as their poke (`po-project`, `po-handle-finalize`). The edit route keeps its own record so it can hold the request: it shares only the relay with the `%edit` poke, answers a repeated request id from the record, and answers a conflicting one 409 where the poke ignores the first and crashes on the second. The harness uses HTTP for `/project` and `/finalize` because a rejected channel poke surfaces only as a log line, while the HTTP reply confirms the ship stored the projection or settled the request. The pokes stay, and a client that has no HTTP channel can use them.

### projection

The local harness projects its complete allowlisted file map with `%project`, by poke or by `POST /steward/~/v1/prompts/project`. A projection is all-or-nothing: every name must be on the allowlist and every file at most 64 KiB, or none of it is stored (the poke crashes, the route answers 400). An identical re-projection is silent. The first projection creates the `our` entry and goes out as a full `%files` snapshot, since entry creation cannot be said as file deltas; later ones go out as `%set`/`%del` deltas. An empty projection is present: it means "synced, no files", where an absent entry means "never synced".

The allowlist is served at `/x/v1/prompts/names`, so a harness asks before it projects: a desk whose list lacks a name would refuse a projection carrying it, every file included. A desk predating the scry answers 404, which the harness reads as the six names before `MEMORY.md`. `MEMORY.md` shares the 64 KiB cap. Tlon seeds it but the bot grows it as it learns, so the harness leaves an oversized one out of its projection, with a log line, rather than lose the other six to it; OpenClaw itself reads no more than its `bootstrapMaxChars` of the file.

### owner-side mirroring

Trust changes drive the mirror the way they drive automation's. `%trust-bot` subscribes to the bot's `/v1/prompts/files` (idempotent, guarded on `wex.bowl`); `%untrust-bot` leaves, deletes that bot's entry, and gives `%gone`; `%configure` with a new owner kicks the replaced owner off the feed. Every load also re-subscribes any trusted bot whose watch is missing (see [lifecycle and invariants](#lifecycle-and-invariants)), which is how a ship upgrading into `%5` subscribes the bots it already trusts. The upgrade into `%6` goes further for a mirror that is live. A `%5` owner validated snapshots against an allowlist without `MEMORY.md`, so a bot that projected it was dropped whole: a bot mirrored before that recovers on its own once a later delta lands, but a bot trusted after it started projecting never got an entry, and no delta creates one. The `%5 → %6` load therefore leaves and re-watches every trusted bot's files feed whose wire is live, and the fresh snapshot lands under the widened allowlist; a mirror with no wire is left to the reconcile step. The same load kicks the local `/v1/prompts/harness` feed: a harness reads the names scry only when it projects, and its watch survives the load, so without the kick a bot whose gateway stayed up would keep projecting the six until its workspace changed or its stream reconnected. The harness re-watches on the kick and projects the workspace again, which is where `MEMORY.md` first enters its projection.

Facts on `/prompts/files/<bot>` apply only to the bot in the wire. A snapshot replaces that bot's entry with the bot's own entry in the snapshot and ignores every other ship in it, since a bot that is itself an owner includes its mirrors; a snapshot without the bot deletes the entry. Deltas naming another ship are ignored, and a delta never creates an entry. Mirrored content is validated again on arrival, against the same allowlist and per-file cap as `%project`. An invalid snapshot or `%set` is dropped with a `Mirror Fact Rejected` log line and the mirror kept as it was; crashing instead would kick the watch into an immediate re-watch that replays the same fact, a loop on every owner older than its bot the first time a release widens either limit. The owner republishes what it mirrors on its own feed: a first snapshot as a `%files` snapshot, later ones as deltas, and deltas and `%gone` as they come.

A `%kick` re-subscribes while the bot is still trusted; the fresh snapshot repairs anything missed. A nacked watch keeps the last good projection rather than wiping it, and is retried while the bot stays trusted, on a `/prompts/rewatch/<bot>/<wake>` timer: 1, 2, 4 … minutes, capped at an hour. The usual cause is an upgrade race, where this ship reached the prompts module before the bot did and the bot has no files path yet. `rewatch` holds the wake time of the retry armed last, and a wake for any other time is ignored, so a `%trust-bot` re-poked during the backoff, or an untrust and re-trust, cannot start a second chain. A positive ack or an untrust clears the backoff. Each nack reports `Mirror Watch Nacked` as a `%fail` at `%info`: it carries the nack's trace, at a volume that says it is expected during a rollout, where it repeats on every retry.

### edit loop

An edit goes client → owner → bot → harness, and the result walks back the same way.

1. A local client sends `%edit` to the owner, by `%steward-prompts-action-1` poke or `POST /steward/~/v1/prompts`. Only a bot this ship manages may be sent an edit: this ship itself, or a bot in its trusted set. A self-edit completes only on a ship that is its own owner (it runs its own harness and is both owner and bot); on any other bot the bot side refuses a command not sent by its owner, so the edit ends `%not-authorized` or `%unknown`. The route answers 403 for anything else, and the poke crashes, exactly as automation does. The name must be allowlisted and the text at most 64 KiB.
2. The owner watches the bot's `/v1/prompts/request/<owner>/<uv>`, then pokes it `%steward-prompts-command-1` `%edit`. The two go out on different wires, and Ames orders messages only within one flow, so the command can reach the bot first. The bot therefore keeps its answer as the command's result and replays it to a requester watch that arrives later; the one exception is `%invalid`, which is answered but not stored, so a healthy owner can resend the command.
3. The bot records the command and gives a `dispatch` on its local `/v1/prompts/harness` feed. With no harness subscribed it answers `%harness-offline` at once, as a final result.
4. The harness writes the file atomically, projects the whole workspace again, then finalizes with `POST /steward/~/v1/prompts/finalize` (or the `%finalize` poke).
5. The bot gives the result to the requester, and the owner settles its record, answers any held HTTP request, and gives the result on the local `/v1/prompts/request/<uv>`.

The `dispatch` carries the `requester` that authorized it. The harness compares it with its own configured owner and refuses the edit when they differ: the harness watch goes live before the harness's `%configure` lands, so a replay after an owner change would otherwise write the previous owner's text into the workspace. A reconnecting harness is replayed only the unanswered commands whose requester is the current owner, in sent order. A finalize settles the requester captured on the command, whoever the owner is by then, so the harness's `%not-authorized` verdict on a stale command closes it.

`%pending` only closes a held HTTP request; it is not a terminal harness result, and a later finalize still completes the record. A `%kick` on the owner's per-request watch re-subscribes rather than giving up, and the bot hands a re-subscribing requester any result the harness already reported, so a dropped subscription cannot lose it. A duplicate command with the same id and edit gets the stored result again once one exists, and is otherwise ignored; the same id with a different edit crashes on the bot and answers 409 on the owner's route.

An untrust leaves an edit already sent to that bot alone: its open request watch still settles it with the bot's answer. A kicked request watch is re-opened only while the bot is still one this ship manages, so an untrusted bot is never watched again.

### sweep

A `/prompts/cleanup` timer runs every five minutes. On the owner, a terminal record goes once a client has fetched it (a GET that returned it) or after a day, a `%pending` record after two hours, and a record with no result yet is left for its wake. Every eviction kicks local watchers of the request, and evicting a `%pending` record also leaves the bot's request watch. On the bot, a command lives an hour from sending. One the harness never answered is closed out to its requester when it is dropped, so the owner's record finalizes instead of ageing out as pending: `%harness-offline`, or `%not-authorized` when the requester is no longer the owner (a reconnecting harness is never handed a previous owner's command). The two hours on the owner side leave time for that answer to land. A finalize after the hour finds nothing to settle.

That only works while the bot is reachable. With the bot down, the owner's record goes `%pending` after 20 seconds and is evicted two hours later with a `Request Expired` log line. The command itself has no deadline, as in automation: Ames still delivers it when the bot returns, and the harness may apply it then.

The timer's wire carries its wake time (`/prompts/cleanup/<wake>`), and the slice records it in `sweep`, so a stale wake is ignored and a load re-arms a sweep whose wake has passed (see [lifecycle and invariants](#lifecycle-and-invariants)).

### HTTP routes

All routes sit under the shared `/steward` binding and need a session logged in as this ship. Eyre answers an expired session 401 itself. A request with no session, or a guest one, reaches the agent under the guest's own identity, and the `%handle-http-request` source check refuses it, so Eyre answers 500. The dispatcher answers 404 for a path outside `/steward/~/v1/automation` and `/steward/~/v1/prompts`. Every `POST` must send `content-type: application/json` or it gets 415: a cross-site form can only send text, urlencoded or multipart bodies, so this forces a CORS preflight and blocks a forged edit. Errors are `text/plain` bodies.

| route | side | body | reply |
| --- | --- | --- | --- |
| `POST /steward/~/v1/prompts` | owner | `{ requestId?, bot, action: { set: { name, text } } }`, at most 512 KiB | the `response` once the bot answers, or a pending `response` (`{ requestId, body: { type: "pending", status } }`) after 20 seconds. A repeated `requestId` with the same edit is answered at once from the record. 400 for a missing body, invalid JSON, a missing or malformed `bot`, `action` or `requestId`, or an unsupported file or oversized text; 403 when `bot` is not managed; 409 when `requestId` names another edit; 413 when too large |
| `GET /steward/~/v1/prompts/request/<uv>` | owner | — | the current `response` for that request, pending or terminal; a terminal one marks the record fetched. 400 for a malformed id, 404 for an unknown one |
| `GET /steward/~/v1/prompts/files` | any | — | the ship-keyed file map |
| `POST /steward/~/v1/prompts/project` | bot | `{ project: { <name>: <text> } }`, at most 4 MiB, sized so any projection the per-file caps allow fits even at JSON's worst-case escaping | `{ projected: true }`. 400 for a missing body, invalid JSON, a malformed projection, or an unsupported file or oversized text; 413 only for a body over 4 MiB |
| `POST /steward/~/v1/prompts/finalize` | bot | `{ requestId, body }`, at most 64 KiB | `{ requestId, finalized }`. `finalized` is false when the id is unknown or already settled, so retrying a lost reply is harmless. 400 for a missing body, invalid JSON or a malformed or `%pending` body; 413 when too large |

A `POST` without a JSON content type gets 415 before anything else. Any other method on these paths is 405, and any other path under `/steward/~/v1/prompts` is 404. Every prompts 4xx reports to `%logs` as `HTTP Error`, on the owner and on the bot (for `/project` and `/finalize`); the dispatcher's own 404 reports at `%dbug`.

## module: commands

A bot's slash commands reach its owner's clients without a client change per command. The bot's harness gives `%steward` its whole list; the owner's `%steward` watches each trusted bot's list and keeps it; a client reads every list from its own ship at `/x/v1/commands` and follows changes on `/v1/commands/lists`. Beside the list, a client can read the values the bot offers right now for one argument of a command, through the [completion relay](#completion-relay). Otherwise it is the projection half of the prompts module: no edits, no sweep, no HTTP routes.

A command is `[name description hint owner-only args weight]`, a list is `(list command)` in the bot's order, and `lists` keeps one per ship: the local projection under `our`, each mirrored bot under its own ship. An absent entry means never synced; a present empty one means the bot has no commands.

`args` is JSON: the bot runtime's description of the command's arguments, which a client uses to complete them. `%steward` does not read it. It stores it, bounds its size and serves it as given, so its shape is a contract between the bot runtime and the client alone. Harness sends an array of `{ type, help, optional }`, one per argument in order, with `"live": true` added to an argument whose values the bot can list, encoded by `packages/harness/desk/lib/harness-command-json.hoon`. `hint` stays, as text the runtime writes for a client that shows no completion.

`weight` is the command's priority in a client's list: a client lists a heavier command earlier and orders equal weights by name.

The v1 limits, checked on `%project` and again on every mirrored list:

- `name`: no leading slash, 1 to 32 bytes, first `a-z`, the rest `a-z`, `0-9` or `-`.
- `description`: 1 to 256 bytes. `hint`: 0 to 256 bytes, `''` for none.
- `args`: at most 8,192 bytes jammed. Its structure is not checked.
- `weight`: at most 1,000.
- A list: at most 64 commands, names unique.

An owner older than its bot drops a whole list that breaks its limits, so widening any of them later means refreshing every mirror after the upgrade, as the `%5 → %6` prompts step does.

### projection

The local harness pokes `%steward-commands-action-1` `[%project commands]`, local only. An invalid list crashes the poke and stores nothing. A list different from the stored one, including the first, even when empty, replaces the `our` entry and goes out as `[%set our commands]` on `/v1/commands` and `/v1/commands/lists`; the same list again is silent.

### feed: `/v1/commands`

Admits the local ship and the configured owner, as `/v1/automation/tasks` does. A subscriber first gets `[%set our commands]`, or `[%gone our]` when this ship has no list, so an owner drops what it kept for a bot that has since been wiped. The feed carries only this ship's own list: an owner does not republish what it mirrors. When core `%configure` replaces the owner, the previous owner is kicked off this path.

### local feed: `/v1/commands/lists`

Local only. A client subscribes to this path first, then reads every list at `/x/v1/commands` and applies any update that arrived during the read on top of it, so a subscriber gets nothing on subscribe. It gets a `%steward-commands-update-1` fact whenever an entry of `lists` changes: `[%set our commands]` from a projection that changes the local list, `[%set bot commands]` and `[%gone bot]` when a mirrored fact changes or removes a bot's entry, and `[%gone bot]` when `%untrust-bot` deletes an entry. A mirrored list equal to the stored one, which every re-watch replays, and a `%gone` or untrust for a bot with no entry give nothing.

### owner-side mirroring

`%trust-bot` watches the bot's `/v1/commands` on wire `/commands/list/<bot>`, guarded on `wex.bowl` and skipping the local ship, as prompts does. `%untrust-bot` leaves the watch, clears the retry and deletes the bot's entry, giving `[%gone bot]` on `/v1/commands/lists` when there was one. Every load also watches any trusted bot whose watch is missing and has no retry still ahead, which is how a ship upgrading into `%7` subscribes the bots it already trusts.

A fact applies only to the wire's bot: `[%set bot commands]` replaces its entry and `[%gone bot]` deletes it. An untrusted bot's facts never arrive, since `%untrust-bot` leaves the watch. An update naming another ship, or a list the limits refuse, is dropped with a `Mirror Fact Rejected` log line rather than a crash, which would replay the same fact on the re-watch. A `%kick` or a nacked watch (usually a bot whose desk predates the module) keeps the stored list and, while the bot is trusted, is retried after the prompts backoff (1, 2, 4 … minutes, capped at an hour) on `/commands/rewatch/<bot>/<wake>`, with one retry chain per bot; a positive ack or an untrust clears it. Each nack reports `Mirror Watch Nacked` as a `%fail` at `%info`.

### completion relay

A client reads the values a bot offers for one argument of one of its commands: its open request ids, its blocked ships, its models. A read is a subscription answered once with one `%steward-commands-answer-1` fact, then closed. It crosses three hops, each a watch by the side that asks: the client watches its own `%steward`, the owner's `%steward` watches the bot's, and the bot's `%steward` watches its `%harness-tlon`. Nothing is stored on any ship: Gall holds the subscriptions.

A read is addressed by its argument alone, with no id: its tail, the same on every hop, is `<address>/<command>/<sub>…/<index>`. `<address>` is the conversation as the bot's harness writes it (`dm/~nec`), as one `(scot %t address)` segment; then come the command's name and any subcommands' names down to the argument list, and last the argument's 1-based index in that list. Both ends crash on a tail outside these bounds:

- An address of 1 to 512 bytes, as the catalog relay's.
- 1 to 8 names, each a `@tas` of 1 to 64 bytes. A name cannot start with a digit, so the index is unambiguous.
- An index from 1 to 32.

An `answer` is `[%values values=json]` or `[%error reason]`, `reason` being `%unavailable` (the bot, or its runtime, did not answer: a refused watch, or a kick before any answer) or `%invalid` (the values jam to more than 524,288 bytes). `values` is the runtime's JSON array of values, which `%steward` carries unread, bounding only its size, as it carries a command's `args`.

Every hop keeps the same rules. It watches the hop below only when it has no watch out on that wire, so a second reader of a path joins the read already out and gets the same answer. On the answer from below it gives the fact to every reader of the path, kicks them and leaves the watch below, all in one event; a reader that arrives later starts a new read. When the last reader of a path leaves, it leaves the watch below.

1. A local client watches `/v1/commands/completions/<bot>/<tail>` on its own ship. The watch is local only, for this ship or a bot in `bots`, and crashes on a tail outside the bounds. The owner watches the bot's `/v1/commands/inquiry/<tail>` on wire `/commands/read/<bot>/<tail>`.
2. The bot first checks that the watcher is its configured owner and crashes otherwise, before it parses the tail. It also crashes on a tail outside the bounds and when more than 16 inquiry watches would be open. A `%gu` scry checks that `%harness-tlon` runs, since Gall queues a watch on an agent that has not started; when it does not, the bot answers `[%error %unavailable]` at once and closes the path. Otherwise it watches `%harness-tlon`'s `/completions/<requester>/<tail>`, `<requester>` being the owner, on wire `/commands/hand/<tail>`.
3. `%harness-tlon` refuses a read by nacking the watch and gives up by kicking it, both `[%error %unavailable]` at the bot. Its answer is one `%json` fact, the array of values, which the bot gives as `[%values json]`, or as `[%error %invalid]` and logged when it is over the bound.
4. The owner gives the bot's answer on the local path, checking the bound again. A refused watch (a bot whose desk predates the relay, or one with another owner) or a kick before any answer is `[%error %unavailable]` at once, so the client does not wait for its own deadline.
5. When core `%configure` changes the bot's owner, the bot closes every open inquiry path and leaves their watches on `%harness-tlon`. When the owner's `%untrust-bot` removes a bot, the owner answers that bot's open reads `[%error %unavailable]` and leaves their watches.

A ship that is its own bot and owner reads through both hops on itself: its `%steward` watches its own `/v1/commands/inquiry/<tail>`.

## module: models

A bot's models reach its owner's clients, and a client can set or clear the model pinned to one of the bot's conversations from its own ship, and read which models that conversation can be switched to. The module has three parts: a mirror, shaped like the commands module, an edit relay, shaped like the deputy module, and a catalog relay, a subscription the bot answers once. `%steward` treats every provider, model and address as opaque text.

`models` is `[default=choice pinned=(map @t choice) partial=?]`, and a `choice` is `[provider=@t model=@t]`: the harness's provider name and the model id within it. A `pinned` key is the conversation's address as the bot's harness writes it: `dm/~ship` for a DM, the channel nest for a channel, with a thread's suffix after it. With `partial` false, `pinned` lists every pinned conversation, and one missing from it has no model of its own. With `partial` true, the bot left some out to stay under the cap, and one missing from it is unknown. `entries` keeps one `models` per ship: the local projection under `our`, each mirrored bot under its own ship. An absent entry means never synced.

The v1 limits, checked on `%project`, on every mirrored entry, and on an edit at both ends:

- `provider`: 1 to 64 bytes. `model`: 1 to 256 bytes.
- An address: 1 to 512 bytes.
- At most 256 pinned conversations.
- A response's message: at most 1,024 bytes.

An owner older than its bot drops a whole entry that breaks its limits, so widening any of them later means refreshing every mirror after the upgrade, as for the commands module.

### projection

The local harness pokes `%steward-models-action-1` `[%project models]`, local only. An entry over the limits crashes the poke and stores nothing. An entry different from the stored one, including the first, replaces the `our` entry and goes out as `[%set our models]` on `/v1/models` and `/v1/models/entries`; the same entry again is silent.

### feed: `/v1/models`

Admits the local ship and the configured owner. A subscriber first gets `[%set our models]`, or `[%gone our]` when this ship has no entry, then `[%set our models]` on every change. The feed carries only this ship's own entry: an owner does not republish what it mirrors. When core `%configure` replaces the owner, the previous owner is kicked off this path.

### local feed: `/v1/models/entries`

Local only, and nothing on subscribe: a client subscribes here, then reads every entry at `/x/v1/models` and applies what arrived meanwhile on top. It gets a `%steward-models-update-1` fact whenever an entry changes: `[%set our models]` from a projection, `[%set bot models]` and `[%gone bot]` when a mirrored fact changes or removes a bot's entry, and `[%gone bot]` when `%untrust-bot` deletes one.

### owner-side mirroring

As for commands, on wire `/models/entry/<bot>` with its retries on `/models/rewatch/<bot>/<wake>`. `%trust-bot` watches the bot's `/v1/models`, guarded on `wex.bowl` and skipping the local ship. `%untrust-bot` leaves the watch, clears the retry and deletes the bot's entry, giving `[%gone bot]` when there was one. Every load watches any trusted bot whose watch is missing and has no retry still ahead, which is how a ship upgrading into `%8` subscribes the bots it already trusts. A fact applies only to the wire's bot; an update naming another ship, or an entry over the limits, is dropped with a `Mirror Fact Rejected` log line. A `%kick` or a nacked watch keeps the stored entry and, while the bot is trusted, is retried on the backoff (1, 2, 4 … minutes, capped at an hour), one retry chain per bot.

### edit relay

The answer travels back as a poke, as deputy's does, so there is no request watch across ships and no answer to store, replay or sweep. The only state is `unacked`: per bot, the ids of commands whose poke has not been acknowledged yet.

1. A local client watches `/v1/models/request/<bot>/<uv>` on its own ship, then pokes `%steward-models-action-1` `[%edit id bot edit]`, where `edit` is `[%set address choice]` or `[%clear address]`. The poke crashes for a bot this ship does not manage (itself, or one in `bots`), for an edit over the limits, and while 64 commands to that bot wait for their ack.
2. The owner pokes the bot's `%steward` with `%steward-models-command-1` `[id sent edit]`, where `sent` is its own `now`, on `/models/command/<bot>`, one wire per bot, and adds the id to that bot's `unacked` queue. One wire is one flow, so the bot takes the commands in the order they were made and acks them in that order: each ack settles the oldest id. A nack settles that id alone: the owner gives `[%error %unsupported '']` on its request path and kicks it. The usual cause is a bot whose desk predates the module, or a bot whose owner is another ship. An id stays queued until its ack arrives, across an untrust and re-trust.
3. The bot takes a command only from its configured owner; anything else crashes, which nacks it. It answers on its own with a `%steward-models-response-1` poke to the owner on `/models/response`: `%expired` for a command that arrived more than 45 seconds after it was sent (the deputy module's bound), `%invalid` for an edit over the limits, and `%harness-offline` when nothing local watches `/v1/models/harness`. Otherwise it gives `[id requester edit]` on `/v1/models/harness` under `%steward-models-dispatch-1`, in arrival order. Nothing is kept, so a harness that subscribes later is handed nothing.
4. The harness answers with the local `%steward-models-action-1` `[%finalize id requester body]`, which crashes for a message over the limit. The bot pokes `requester` with `[id body]`, whoever its owner is by then: the harness refuses an edit from a requester that is no longer its owner, and that refusal still reaches the requester.
5. The owner takes a response only from itself or a ship in `bots`, gives it on `/v1/models/request/<src>/<uv>` and kicks the path. The path names the sender, so a bot can settle only a request sent to it. A body over the message limit is given as `[%error %invalid '']` and logged. With no watcher the answer is dropped.
6. `%untrust-bot` kicks every open request path under that bot, since its answer would now be refused.

`body` is `[%ok message]` or `[%error type message]`, `type` being `%invalid`, `%refused` (the harness turned the edit down, `message` says why), `%harness-offline`, `%unsupported` or `%expired`. An `%ok` message is a warning, `''` for none. Steward never writes a mirror entry for an edit: the harness applies it and projects again, so the response says accepted or refused and the mirror confirms. An answer is not kept: a client that stops watching before it arrives sees the result only in the mirror. The 45 seconds compare the owner's clock with the bot's, as deputy's do. A ship that is its own bot relays to itself through the same pokes.

### catalog relay

A client reads, for one conversation of a bot, the providers it can be switched to or one provider's models. A read is a subscription the bot answers once with one `%steward-models-catalog-1` fact, then closes. Nothing is stored on either ship: Gall holds the subscriptions, and there is no queue, ordering or expiry. The client mints the read's id and ends a read that takes too long itself.

An `inquiry` is `[%providers address]` or `[%models provider address]`. The answer, a `catalog`, is `[%providers offer]`, `[%models provider listing]` or `[%error type message]`:

- `offer` is `[providers=(list @t) zdr=?]`: the providers whose models can be listed for the conversation, and whether zero data retention applies to it.
- `listing` is `[models=(list entry) partial=? zdr=?]`, the models in the provider's order. `partial` says the bot left some out to stay under the cap, `zdr` that only models meeting zero data retention are listed.
- `entry` is `[id name price]`: the model id as an edit names it, the provider's name for it (`''` for none), and `price`, `[prompt completion]` per token as the provider writes the numbers, or `~`.
- `type` is `%refused` (the harness turned the read down, `message` says why), `%unavailable` (no answer could be had: no harness took the read, or the bot did not take the watch) or `%invalid` (the answer was over the limits). An error `%steward` gives itself has the message `''`: `%unavailable` for no harness, a refused watch or a kick before any answer, and `%invalid` for an answer over the limits. An error from the harness passes through with its own message.

A text segment in these paths (an address, a provider) is `(scot %t text)`; the bot is `(scot %p ship)`, the id `(scot %uv id)` and a watch's token `(scot %uv token)`.

1. A local client watches `/v1/models/catalog/<bot>/<uv>/providers/<address>` or `/v1/models/catalog/<bot>/<uv>/models/<provider>/<address>` on its own ship. The watch is local only, for a bot this ship manages (itself, or one in `bots`), and crashes on an inquiry over the limits.
2. The owner mints a fresh token for the watch from its entropy and watches the bot's `/v1/models/inquiry/<uv>/<token>/…`, with the same tail, on wire `/models/inquiry/<bot>/<uv>/<token>/…`. The local path does not carry the token. The client's id can be reused once its reader leaves, while the harness may still be answering the first read; the token tells the two watches apart. One local reader is one watch: a second reader on a local path that already has one is refused.
3. The bot first checks that the watcher is its configured owner and crashes otherwise, before it parses the path or looks at anything else, so another ship learns nothing and the harness is asked nothing. It also crashes on a malformed id, token or inquiry, an inquiry over the limits, when another open inquiry watch has the same id or the same token, and when more than 16 inquiry watches would be open. With nothing local watching `/v1/models/catalog/harness` it answers `[%error %unavailable '']` at once and closes the path. Otherwise it gives `%steward-models-question-1` `[id token requester inquiry]` on `/v1/models/catalog/harness`.
4. The harness answers with the local poke `%steward-models-reply-1` `[id token catalog]`, echoing the question's token. The bot gives the answer only on the open inquiry path with both that id and that token, and closes it. A reply over the limits is given as `[%error %invalid '']` and logged. A reply that matches no open watch (the owner gave the read up, the owner changed, or a newer read opened under the same id) is dropped and emits nothing.
5. The owner gives the bot's answer on the local path, closes it, and leaves the watch on the bot, in the same event. An answer over the limits is given as `[%error %invalid '']` and logged. A refused watch (a bot whose desk predates the catalog, or one with another owner), or a kick before any answer, is given as `[%error %unavailable '']` at once, so the client does not wait for its own deadline. When the reader leaves first, the owner leaves the watch on the bot.
6. When core `%configure` changes the bot's owner, the bot closes every open inquiry path, as it kicks the previous owner off its other feeds, so no answer reaches an owner that has been replaced. When the owner's `%untrust-bot` removes a bot, the owner answers that bot's open reads `[%error %unavailable '']` and leaves their watches.

The catalog's limits, checked on the harness's reply at the bot and again on the answer at the owner, and on an inquiry at both ends:

- At most 8 providers, each 1 to 64 bytes; a listing's provider 1 to 64 bytes.
- An address: 1 to 512 bytes.
- At most 1,024 models in a listing. A model id: 1 to 256 bytes with no space, tab, line feed or carriage return, the rule Harness applies to an id in an edit. A name: at most 128 bytes. Each price string: 1 to 32 bytes.
- An error message: at most 1,024 bytes.

## poke surface

Seventeen inbound marks, each ownership-gated to admit exactly the right source: the core, lens and gateway actions, an action and a command for each of automation and prompts, the deputy action, command and response, the notebook receipt, the commands action, the models action, command, response and reply, and Eyre's `%handle-http-request`.

### `%steward-action-1` (core config) — `src == our`

```json
{ "configure": { "owner": "~sampel-palnet" } }
```

```
[%configure owner=ship]               top-level: set the shared owner
[%trust-bot ship=ship]                add a ship to the trusted-bots set
[%untrust-bot ship=ship]              remove a ship from the trusted-bots set
```

`%trust-bot`/`%untrust-bot` manage the owner-side `bots` allowlist that gates lens `%entry` fan-in and [deputy commands](#module-deputy). Trust is explicit and ship-class-agnostic — a bot may be a planet, moon, comet, star, or galaxy, and moon sponsorship is **not** an auto-trust.

The same pokes also drive the [owner-side automation mirror](#owner-side-mirroring): `%trust-bot` ensures a subscription to the bot's `/v1/automation/tasks` (idempotent, guarded on `wex.bowl`), and `%untrust-bot` leaves it and deletes that bot's entry. Both are automation no-ops for the local ship. `%configure` with a new owner additionally kicks the replaced owner off `/v1/automation/tasks`. Trust changes drive the [prompts](#owner-side-mirroring-1), [commands](#owner-side-mirroring-2) and [models](#owner-side-mirroring-3) mirrors the same way, and a replaced owner is kicked off their feeds too. `%untrust-bot` also kicks the [models](#edit-relay) request paths still open for that bot, and answers its open [catalog reads](#catalog-relay) `%unavailable`. A `%configure` that changes the owner closes every open catalog inquiry path.

### `%steward-lens-action-1` (lens)

Auth is **per-variant**, since each shape expects a different `src`:

- `%entry` — accepted iff `src` is `our`, or `src` is in the owner-side trusted-bots set (`bots`, granted via the core `%trust-bot` poke). Ship-class-agnostic: a trusted bot may be a planet, moon, comet, etc. Moon sponsorship is **not** an auto-trust — even a moon the owner sponsors must be explicitly `%trust-bot`'d. This is the one shape a trusted remote ship may submit (its own runs, stored keyed by `src`).
- `%retry` — accepted iff `src` is `our` (a local client, or an owner-side relay forwarding to its own bot when `bot == our`) or the configured `owner` (relaying a retry to its bot moon).
- `%configure` — `src == our` only.

```json
{ "entry": { "id": "<lensId>", "payload": { ... run record ... }, "final": true } }
{ "retry": { "bot": "~sampel-palnet", "id": "<lensId>" } }
{ "configure": { "max-runs-per-bot": 10000 } }
```

```
[%entry id=@t payload=json final=?]   a lens run milestone (final=& finalizes)
[%retry bot=ship id=@t]               owner-initiated re-dispatch request
[%configure max-runs-per-bot=@ud]     set the per-bot retention cap
```

### `%steward-gateway-action-1` (gateway) — `src == our`

Only the local gateway drives liveness, so this requires `src == our`.

```
[%configure active-window=@dr reply-cooldown=@dr]   set notice/cooldown timing (owner set separately)
[%gateway-start boot-id=@t lease-until=@da]          a gateway instance started
[%gateway-heartbeat boot-id=@t lease-until=@da]      extend the lease (boot-id must match)
[%gateway-stop boot-id=@t reason=@t]                 graceful stop (boot-id must match)
```

### `%steward-automation-action-1` (automation, `a-automation`) — `src == our`

Every variant is local-only: the harness and the local client.

```
[%project tasks=(list identified-task:v1:automation)]   harness: replace the projection
[%edit =request-id bot=ship =edit]                      client: edit one of .bot's tasks
[%finalize =request-id body=response-body]              harness: report a dispatched command's outcome
```

Each `identified-task` is `[id=@t task]` on the noun side. The mark's JSON form and complete-replacement behavior for `%project` are described under [projection behavior](#projection-behavior). A `%project` that changes the `our` entry also emits facts on `/v1/automation/tasks`. `%edit` and `%finalize` are the [edit loop](#edit-loop); their JSON forms are `{ "edit": { "requestId", "bot", "action" } }` and `{ "finalize": { "requestId", "body" } }`.

### `%steward-automation-command-1` (automation, `c-automation`) — `src == owner`

The owner → bot leg of the edit loop. Noun only; it never crosses a JSON boundary.

```
[%edit =request-id =edit]
```

### `%steward-prompts-action-1` (prompts, `a-prompts`) — `src == our`

Every variant is local-only: the harness and the local client. Each one also has an HTTP route (see [HTTP routes](#http-routes)); the poke is the canonical form.

```
[%project =prompts]                                     harness: replace the projection, all-or-nothing
[%edit =request-id bot=ship =edit]                      client: edit one of .bot's files
[%finalize =request-id body=outcome]                    harness: report a dispatched command's outcome
```

`%project` crashes on a name off the allowlist or a file or map over the limits; `%edit` crashes for a bot this ship does not manage, or an unsupported file or oversized text. `%finalize` takes an `outcome`, a terminal response body, so `%pending` cannot be sent. JSON forms: `{ "project": { "<name>": "<text>" } }`, `{ "edit": { "requestId", "bot", "action": { "set": { "name", "text" } } } }`, `{ "finalize": { "requestId", "body" } }`.

### `%steward-prompts-command-1` (prompts, `c-prompts`) — `src == owner`

The owner → bot leg of the edit loop. Noun only.

```
[%edit =request-id =edit]
```

A repeat with the same id and edit is answered with the stored result; the same id with another edit crashes.

### `%steward-deputy-action-1` (deputy, `action`) — `src == our`

The local harness's request on the bot. Noun only.

```
[%run =id owner=ship =command]
```

Crashes when no owner is configured, or when `owner` is not it.

### `%steward-deputy-command-1` (deputy, `request`) — run for `src` in `bots`, or `our` when `owner` is `our`

The bot → owner leg. Noun only. Any ship's command is acked; one from a ship outside `bots` is answered `[%refused tang]` and runs nothing.

```
[=id sent=@da =command]
```

### `%steward-deputy-response-1` (deputy, `response`) — `src == owner`

The owner → bot leg, and the fact the harness receives. Noun only.

```
[=id =result]        result is [%done ~], [%failed =tang], [%refused =tang], [%unsupported =tang] or [%expired ~]
```

### `%notes-response-1` (deputy, notebook receipt) — `src == owner`

The owner forwards a notebook creation receipt. The bot checks that the result is a notebook hosted by the sender and publishes it only to local subscribers on `/v1/deputy/<uv>/notebook` for that request ID.

### `%steward-commands-action-1` (commands, `action`) — `src == our`

The local harness's command list. Noun only.

```
[%project =commands]
```

Crashes on a list the [v1 limits](#module-commands) refuse.

### `%steward-models-action-1` (models, `action`) — `src == our`

Every variant is local only: the harness's `%project` and `%finalize`, and a client's `%edit`. Only `%edit` has a JSON form.

```
[%project =models]                            harness: replace this ship's entry
[%edit id=request-id bot=ship =edit]          client: relay .edit to .bot
[%finalize id=request-id requester=ship =body]  harness: answer command .id for .requester
```

`%project` crashes on an entry over the [v1 limits](#module-models); `%edit` crashes for a bot this ship does not manage, an edit over the limits, or a full `unacked` queue; `%finalize` crashes on a message over 1,024 bytes.

```json
{ "edit": { "requestId": "0v1", "bot": "~sampel-palnet", "action": { "set": { "address": "dm/~zod", "choice": { "provider": "openai", "model": "gpt-5" } } } } }
{ "edit": { "requestId": "0v2", "bot": "~sampel-palnet", "action": { "clear": { "address": "chat/~zod/general" } } } }
```

### `%steward-models-command-1` (models, `command`) — `src == owner`

The owner → bot leg of the [edit relay](#edit-relay). Noun only. Anything from another ship crashes.

```
[id=request-id sent=@da =edit]
```

### `%steward-models-response-1` (models, `response`) — `src` is `our` or in `bots`

The bot → owner leg, and the fact a client receives. Noun on the poke.

```
[id=request-id =body]        body is [%ok message=@t] or [%error type message=@t]
```

### `%steward-models-reply-1` (models, `reply`) — `src == our`

The harness's answer to one [catalog read](#catalog-relay), on the bot. Noun only.

```
[id=request-id token=@uv =catalog]        token is the one in the question it answers
```

A reply over the limits is answered `[%error %invalid '']`; a reply that matches no open watch by both id and token is dropped.

### `%handle-http-request` — Eyre

The HTTP surface for both modules' edit loops, described under automation's [HTTP surface](#http-surface) and prompts' [HTTP routes](#http-routes).

## subscription surface

- `/v1/lens` (local only, `?> =(src our)`): `%steward-lens-update-1` facts (`update:v1:lens`, a tagged union) — `%entry` (a stored run, one per insert; the owner-side client reads these) and `%retry-requested` (emitted on the bot ship for its local gateway to re-dispatch). No initial backfill fact — clients scry `/x/v1/lens/recent` for backfill.
- `/v1/gateway` (local only): `%steward-gateway-update-1` facts (`update:v1:gateway`) — `%status` (on lifecycle transitions, plus an initial fact on subscribe), `%owner-activity`, and `%auto-reply`.
- `/v1/automation/tasks` (local **or** configured owner): `%steward-automation-update-1` facts (`update:v1:automation`) — one initial `%tasks` snapshot of the complete ship-keyed map on subscribe (including when empty), then ship-attributed `%set`/`%del` deltas, fresh full `%tasks` snapshots when an entry appears, and `%gone` entry removals. See [feed](#feed-v1automationtasks).

- `/v1/automation/harness` (local only): `%steward-automation-dispatch-1` facts (`dispatch`, `[rid edit]`) — the bot's pending edit commands for its harness; on subscribe, only the current owner's outstanding commands replay, oldest first.
- `/v1/automation/request/<owner>/<uv>` (the requester named in the path, and only when it is the configured owner): one `%steward-automation-response-1` fact (`response`) when the bot finalizes that request.
- `/v1/automation/request/<uv>` (local only): one `%steward-automation-response-1` fact when the owner finalizes that request; a stored result is replayed at subscribe time.

The prompts module has the same four paths:

- `/v1/prompts/files` (local **or** configured owner): `%steward-prompts-update-1` facts (`update:v1:prompts`) — one initial `%files` snapshot of the ship-keyed map on subscribe, then ship-attributed `%set`/`%del` deltas, fresh full `%files` snapshots when an entry appears, and `%gone` entry removals.
- `/v1/prompts/harness` (local only): `%steward-prompts-dispatch-1` facts (`dispatch`, `[rid requester edit]`) — the bot's pending edit commands for its harness. On subscribe it replays only the unanswered commands whose requester is the current owner, oldest first, where automation replays every outstanding one. `requester` is the owner that authorized the command, so a harness can also refuse a replay itself.
- `/v1/prompts/request/<owner>/<uv>` (the requester named in the path, and only when it is the configured owner): a `%steward-prompts-response-1` fact whenever the bot answers that request — the harness's finalize, an immediate `%harness-offline` or `%invalid` refusal, a duplicate command, or the sweep's `%harness-offline` — and the stored result again on a re-subscribe.
- `/v1/prompts/request/<uv>` (local only): one `%steward-prompts-response-1` fact when the owner finalizes that request; a stored result is replayed at subscribe time.

The deputy module has two local subscription paths.

- `/v1/deputy/<uv>` (local only): one `%steward-deputy-response-1` fact (`response`) when the command with that id is answered, then a kick. Nothing is replayed to a later subscriber.
- `/v1/deputy/<uv>/notebook` (local only) carries the optional `%notes-response-1` notebook summary before the deputy result. The path closes when the command ends.

The commands module has four paths:

- `/v1/commands` (local **or** configured owner): `%steward-commands-update-1` facts (`update:v1:commands`) — `[%set our commands]` or `[%gone our]` on subscribe, then `[%set our commands]` whenever the local list changes. Only this ship's own list. See [feed](#feed-v1commands).
- `/v1/commands/lists` (local only): the same mark, nothing on subscribe, then `[%set ship commands]` or `[%gone ship]` whenever any list this ship holds changes, its own or a trusted bot's. See [local feed](#local-feed-v1commandslists).
- `/v1/commands/completions/<bot>/<tail>` (local only, for this ship or a managed bot): one `%steward-commands-answer-1` fact (`answer`), then a kick. See [completion relay](#completion-relay).
- `/v1/commands/inquiry/<tail>` (only the configured owner, at most 16 open): one `%steward-commands-answer-1` fact, then a kick.

The commands update grows to JSON as a single-key object per variant, each command encoded as in the [commands scry](#scry-surface):

```json
{ "set": { "ship": "~zod", "commands": [ { "name": "help", "description": "Show the commands", "ownerOnly": false, "args": [], "weight": 0 } ] } }
{ "gone": { "ship": "~zod" } }
```

An answer grows to a single-key object, its values as the runtime gave them:

```json
{ "values": [ { "type": "ship", "value": "~sampel" } ] }
{ "error": "unavailable" }
{ "error": "invalid" }
```

The models module has seven paths:

- `/v1/models` (local **or** configured owner): `%steward-models-update-1` facts (`update:v1:models`) — `[%set our models]` or `[%gone our]` on subscribe, then `[%set our models]` whenever the local entry changes. Only this ship's own entry. See [feed](#feed-v1models).
- `/v1/models/entries` (local only): the same mark, nothing on subscribe, then `[%set ship models]` or `[%gone ship]` whenever any entry this ship holds changes. See [local feed](#local-feed-v1modelsentries).
- `/v1/models/harness` (local only): `%steward-models-dispatch-1` facts (`dispatch`, `[id requester edit]`), one per command the bot hands its harness. Nothing on subscribe.
- `/v1/models/request/<bot>/<uv>` (local only): one `%steward-models-response-1` fact when `bot` answers that request, or the owner answers `%unsupported` for it, then a kick. Nothing on subscribe.
- `/v1/models/catalog/<bot>/<uv>/providers/<address>` and `/v1/models/catalog/<bot>/<uv>/models/<provider>/<address>` (local only, for a managed bot): one `%steward-models-catalog-1` fact (`catalog`), then a kick. See [catalog relay](#catalog-relay).
- `/v1/models/inquiry/<uv>/<token>/providers/<address>` and `/v1/models/inquiry/<uv>/<token>/models/<provider>/<address>` (only the configured owner, at most 16 open): one `%steward-models-catalog-1` fact, then a kick.
- `/v1/models/catalog/harness` (local only): `%steward-models-question-1` facts (`question`, `[id token requester inquiry]`), one per read the bot hands its harness. Nothing on subscribe.

The models update grows to JSON as the commands update does, and a response as an object naming its request:

```json
{ "set": { "ship": "~zod", "models": { "default": { "provider": "openai", "model": "gpt-5" }, "pinned": { "dm/~bus": { "provider": "anthropic", "model": "claude-sonnet" } }, "partial": false } } }
{ "gone": { "ship": "~zod" } }
{ "requestId": "0v1", "body": { "type": "ok", "message": "" } }
{ "requestId": "0v1", "body": { "type": "error", "errorType": "harness-offline", "message": "" } }
```

A catalog grows to a single-key object per variant, with `"price": null` for a model without one:

```json
{ "providers": { "providers": ["openrouter"], "zdr": true } }
{ "models": { "provider": "openrouter", "models": [ { "id": "anthropic/claude-sonnet-4", "name": "Claude Sonnet 4", "price": { "prompt": "0.000003", "completion": "0.000015" } } ], "partial": false, "zdr": false } }
{ "error": { "type": "refused", "message": "OpenRouter is not connected." } }
```

Bare `/v1/automation` binds nothing — the feed is `tasks`, not the namespace root.

The automation update grows to JSON with one shape per variant. `%tasks` carries the ship-keyed object under `tasks` (each property a `scot %p` ship name, each value that ship's bare ID-keyed task object); the delta variants carry an explicit `ship` field (`scot %p` / `se %p` on the wire), and `%gone` carries only the ship:

```json
{ "tasks": { "~zod": { "job-id": { "agentId": "main", "enabled": false } } } }
{ "set": { "ship": "~zod", "id": "job-id", "task": { "agentId": "main", "enabled": false } } }
{ "del": { "ship": "~zod", "id": "job-id" } }
{ "gone": { "ship": "~zod" } }
```

With no entries at all the snapshot's exact JSON shape is `{ "tasks": {} }`. The field is `ship`, not `bot` — entries belong to ships (the local one included); "bot" is a role.

## scry surface

- `/x/v1/bots` → `%steward-bots-1` `(set ship)` — the owner-side trusted bots. Grows to a JSON array of `@p` strings in numeric order, as the groups roster sorts them. Workspace config reads it to name the bot a workspace is for. Served from %groups 12.5.0.
- `/x/v1/lens/recent` → `[%recent entries]` — newest 50 runs across all bots, for backfill. Grows to `{ "recent": [ entry, … ] }` (a JSON array of entry objects).
- `/x/v1/lens/recent/[count]` → `[%recent entries]` — newest `count` runs.
- `/x/v1/lens/since/[da]` → `[%recent entries]` — every run with `received >= da`, newest first; paginate history by passing the oldest `received` from the last page.
- `/x/v1/lens/run/[ship]/[id]` → `[%entry entry]`, or empty (`[~ ~]`) when absent.
- `/x/v1/lens/cron/[ship]/[job]/[count]` → `[%page total entries]` — the newest `count` of `ship`'s runs of cron job `job` (see [cron runs](#cron-runs)), newest first, and `total`, how many it holds. Grows to `{ "page": { "total": 24, "entries": [ entry, … ] } }`.
- `/x/v1/lens/cron/[ship]/[job]/[count]/[da]` → `[%page total entries]` — the same, for the runs received strictly before `da`; a client pages back by passing the oldest `received` it holds.
- `/x/v1/gateway/status` → `%noun` `[status:v1:gateway (unit @da)]` — current liveness and lease expiry.
- `/x/v1/gateway/owner-activity` → `%noun` `@da` — timestamp of the most recent owner DM.
- `/x/v1/prompts/files` → `%steward-prompts-files-1` `(map ship prompts:v1:prompts)` — the complete ship-keyed file map, the same value as `GET /steward/~/v1/prompts/files`.
- `/x/v1/prompts/names` → `%steward-prompts-names-1` `(set @t)` — the file names a projection may carry. Grows to a JSON array of strings in text order. The harness reads it before every projection (see [projection](#projection)). Served from %groups 12.5.0.
- `/x/v1/commands` → `%steward-commands-1` `(map ship commands:v1:commands)` — every list this ship holds: its own under `our` and each trusted bot's. Grows to an object keyed by `@p`, each value that ship's list in order; `hint` is left out when empty, and `args` is the stored JSON as given:

```json
{
  "~sampel-palnet": [
    {
      "name": "model",
      "description": "Show or change model and provider",
      "hint": "[model or provider/model]",
      "ownerOnly": false,
      "args": [ { "type": "word", "help": "model or provider/model", "optional": true } ],
      "weight": 5
    },
    { "name": "help", "description": "Show the commands", "ownerOnly": false, "args": [], "weight": 0 }
  ]
}
```

- `/x/v1/models` → `%steward-models-1` `(map ship models:v1:models)` — every entry this ship holds: its own under `our` and each trusted bot's. Grows to an object keyed by `@p`, each value `{ "default": { "provider", "model" }, "pinned": { "<address>": { "provider", "model" } }, "partial": false }`.
- `/x/v1/automation/tasks` → `%steward-automation-tasks-1` `(map ship (map @t task:v1:automation))` — the complete per-ship task state, for client backfill. The scry has its own mark — marks are never shared between facts and scries — carrying the raw ship-keyed map.

The automation scry grows to the bare ship-keyed object, each value that ship's ID-keyed task map:

```json
{
  "~zod": {
    "job-id": {
      "agentId": "main",
      "enabled": false,
      "schedule": { "kind": "every", "everyMs": 60000 }
    }
  }
}
```

With no entries at all the exact JSON shape is `{}`. Task values use the supported OpenClaw field names listed above, omit absent optional fields, and never contain `id` or runtime cron state.

`entry` is `[bot=ship id=@t run]`. The `%entry` update grows to JSON for Eyre, embedding the stored payload directly:

```json
{ "entry": { "bot": "~zod", "id": "...", "complete": true, "received": "~2026.6.10..12.00.00..0000", "payload": { ... run record ... } } }
```

## lifecycle and invariants

- `on-init` creates `state-9`, subscribes to `%activity /v5`, `%chat /v4`, and `%channels /v4`, seeds the default lens retention cap, and leaves automation, prompts, commands and models empty. There is no lens prune timer (retention is count-only, enforced on insert/configure).
- `on-load` delegates to `load`, which migrates one version per step (`state-0-to-1` through `state-8-to-9`) in the same shape as `%activity`'s `load`. A migration step emits cards in two cases: the `bot-liveness` seed for a `%0` bot whose gateway is already `%up` or `%down` (owner configured), since heartbeats advertise only on an up transition and an already-up gateway would otherwise stay unknown until its next restart; and the `%5 → %6` kick of the harness feed and re-watch of every live prompts mirror (see the prompts module). Decode or migration failure is visible and never resets to bunt. `on-save` writes `state-9`.
- `on-init` and every load end in `reconcile`, which restores what state cannot carry. A suspended agent's due Behn wakes are dropped, a crashed sweep discards its own re-arm, and a mirror watch can be lost to a nack or a kick that never arrived. So `reconcile` re-emits the Eyre binding for `/steward`; re-watches any missing `%activity`, `%chat` or `%channels` subscription; re-arms each module's sweep whose recorded wake has passed; and re-watches every trusted bot's automation, prompts, commands and models feed whose wire is missing, except a prompts, commands or models bot whose retry is still ahead. Each step acts only on what is missing, so a load with everything live emits just the Eyre binding. This is also how the upgrade into `%5` arms both sweeps and subscribes the trusted set to the prompts feed, the upgrade into `%7` subscribes it to the commands feed, and the upgrade into `%8` to the models feed.
- Wires: lens send on `/lens/send/[owner-p]/[id-t]`, lens retry relay on `/lens/retry/[bot-p]/[id-t]`, the gateway lease timer on `/gateway/lease-check`, gateway auto-reply/notice DM sends on `/gateway/dm/send`, liveness publication to `%contacts` on `/gateway/liveness`, journey observations on `/journey/chat` and `/journey/channels`, journey log pokes on `/journey/logs`, the owner-side automation watches on `/automation/tasks/[bot-p]`, the automation sweep on `/automation/cleanup/[wake-da]`, and for prompts the owner-side mirror watches on `/prompts/files/[bot-p]`, their retry timers on `/prompts/rewatch/[bot-p]/[wake-da]`, the per-request owner → bot legs on `/prompts/req/[bot-p]/[uv]/{watch,poke,wake}`, and the sweep on `/prompts/cleanup/[wake-da]`, and for commands the owner-side mirror watches on `/commands/list/[bot-p]`, their retry timers on `/commands/rewatch/[bot-p]/[wake-da]`, each completion read the owner relays to a bot on `/commands/read/[bot-p]/…` and each one the bot hands `%harness-tlon` on `/commands/hand/…`, both followed by the read's tail. Models uses `/models/entry/[bot-p]` for the owner-side mirror watches, `/models/rewatch/[bot-p]/[wake-da]` for their retry timers, `/models/command/[bot-p]` for every edit the owner sends that bot, `/models/response` for every answer a bot sends its owner, and `/models/inquiry/[bot-p]/[uv]/[token-uv]/…` for each catalog read the owner relays to a bot. Deputy uses `/deputy/command/[uv]` for a bot's relay to its owner, `/deputy/run/[bot-p]/[uv]` for the owner's poke at a local agent, `/deputy/notebook/[bot-p]/[uv]` for the Notes poke and receipt watch, `/deputy/bucket/[bot-p]/[uv]` for its watch and poke at `%buckets`, `/deputy/denial` for the refusal sent to a ship that is not a trusted bot, and `/deputy/response` for every answer sent back to a bot. A sweep or retry wake whose time does not match the one recorded in state is stale and ignored. Everything arriving on an automation, prompts, commands or models mirror wire is applied only for the ship in the wire (facts naming other ships are ignored). The activity and journey subscriptions are re-watched on `%kick`; an automation watch is re-watched on `%kick` iff its bot is still trusted. Poke/DM nacks are logged and ignored (Ames retries); a nacked automation watch is logged and re-sent on the next load or `%trust-bot` re-poke, while a nacked prompts, commands or models mirror watch, and a kicked commands or models mirror watch, is retried on a backoff (see owner-side mirroring for [prompts](#owner-side-mirroring-1), [commands](#owner-side-mirroring-2) and [models](#owner-side-mirroring-3)). A kicked prompts request watch re-subscribes while its bot is still managed. A kicked deputy bucket watch is dropped: the command gets no answer, and the bot's harness reports that.
- `on-watch` auth is per-path: lens and gateway paths require `=(src our)`; `/v1/automation/tasks`, `/v1/prompts/files`, `/v1/commands` and `/v1/models` also admit the configured owner, the two `/v1/*/request/<owner>/<uv>` paths, `/v1/models/inquiry/…` and `/v1/commands/inquiry/…` admit only that owner, and the harness, local request, local catalog read, local completion read, deputy, `/v1/commands/lists` and `/v1/models/entries` paths are local only. `on-leave` acts only for a local catalog read, whose reader leaving leaves the watch on the bot, and for a completion read on either side, whose last reader leaving leaves the watch below. Rejection is a crash (watch nack). Dotket `on-peek` calls execute locally against current state without caller-source authorization. Core, gateway, automation, commands and models actions are local only; lens applies its per-action source rules to admit trusted bot runs and owner relays, deputy runs a trusted bot's command, answers any other ship's with a refusal, and admits the configured owner's response, and models admits a command only from the configured owner, a response only from this ship or a trusted bot, and a catalog reply only from this ship.

## reporting

`%steward` reports through `/lib/logs`, like `%activity` and `%groups`: `on-fail` sends the crash, and the arms below send named events. `%logs` forwards everything at or above its volume threshold (`%info` after `on-init`) to PostHog as `Backend Log`, and to OTLP when an endpoint is set, so a fleet-wide question does not depend on reading one ship's terminal. `%fail` and `%tell` differ in what they carry, not in how serious they are. A `%fail` carries a trace, and `%logs` gives every `%fail` a stable fingerprint, so anything whose trace says why (a nack, a crash) is reported as a `%fail`. A `%tell` is an event with no trace. Severity is the volume, for both: `%error` for a fault, and a lower volume for an expected failure we still want to see, such as a watch nacked during an upgrade rollout, which is a `%fail` at `%info`.

Every automation event carries `flow: steward-automation`, and each one names the request it belongs to, so one query follows an edit across both ships.

| event | volume | where | property |
| --- | --- | --- | --- |
| `Edit Relayed` | `%dbug` | owner | `requestId`, `bot` |
| `Edit Pending` | `%dbug` | owner | `requestId`, `bot` |
| `Edit Settled` | `%dbug` | owner | `requestId`, `bot` |
| `Edit Failed` | `%error` fail, or `%info`/`%warn` | owner | `requestId`, `bot`, `errorType` |
| `Request Expired` | `%warn` | owner | `requestId`, `bot` |
| `Command Refused` | `%info` | bot | `requestId`, `requester` |
| `Command Dispatched` | `%dbug` | bot | `requestId`, `requester` |
| `Command Expired` | `%warn` | bot | `requestId`, `requester` |
| `Finalize Unknown` | `%dbug` | bot | `requestId` |
| `HTTP Error` | `%info` | owner | `status`, `detail` |
| `Mirror Watch Nacked` | `%error` fail | owner | `bot` |
| `Lens Fan-out Nacked`, `Lens Retry Nacked` | `%error` fail | bot, owner | — |
| `Lens Payload Oversized` | `%warn` | owner | `ship` |
| `Activity Watch Nacked`, `Gateway DM Send Failed`, `Gateway Liveness Nacked` | `%error` fail | any | — |
| `Gateway Lease Expired` | `%warn` | bot | — |

`Edit Failed` is the one event whose volume depends on its cause: `not-authorized`, `unknown` and `harness-error` carry a stack trace and report as faults, `harness-offline` is the bot saying its plugin is down and reports at `%info`, and a client-shaped `invalid` or `not-found` reports at `%warn`.

The two expiries are the ones worth alerting on. `Request Expired` means a client asked for an edit and nothing ever came back; `Command Expired` means the bot accepted a command its harness never answered.

Prompts sends these events with `flow: steward-prompts`: `Mirror Watch Nacked` (owner, a `%fail` at `%info`, with `bot` and the nack's trace), `Mirror Fact Rejected` (owner, `%warn`, with `bot` and `update`), `Request Expired` (owner, `%warn`, with `requestId` and `bot`), `Command Expired` (bot, `%warn`, with `requestId` and `requester`), and `HTTP Error` (`%info`, with `status` and `detail`, on owner and bot). Its two expiries mean the same as automation's. `Request Expired` fires only when the bot was unreachable for two hours, since a reachable bot closes an unanswered request itself. Unknown-route requests are answered by the shared dispatcher and log `HTTP Error` at `%dbug`, under no flow.

Models sends these events with `flow: steward-models`, each relay event with `requestId`: `Mirror Watch Nacked` (owner, a `%fail` at `%info`, with `bot` and the nack's trace), `Mirror Fact Rejected` (owner, `%warn`, with `bot` and `update`), `Edit Relayed` (owner, `%dbug`, with `bot`), `Edit Unsupported` (owner, a `%fail` at `%warn`, with `bot` and the bot's nack of the command), `Response Rejected` (owner, `%warn`, with `bot`, for an answer over the message limit), `Command Dispatched` (bot, `%dbug`, with `requester`), `Command Refused` (bot, `%info`, with `requester` and `reason`: `expired`, `harness-offline` or `invalid`) and `Response Nacked` (bot, a `%fail` at `%warn`, with the owner's nack of an answer). The catalog relay adds `Catalog Read Relayed` (owner, `%dbug`, with `bot`), `Catalog Watch Nacked` (owner, a `%fail` at `%info`, with `bot` and the bot's nack), `Catalog Read Kicked` (owner, `%info`, with `bot`, for a kick before any answer), `Catalog Rejected` (owner, `%warn`, with `bot`, for an answer over the limits), `Catalog Dispatched` (bot, `%dbug`, with `requester`), `Catalog Unavailable` (bot, `%info`, with `requester`, when no harness watches the feed) and `Catalog Reply Rejected` (bot, `%warn`, for a reply over the limits). Each carries `requestId`.

Commands sends these events with `flow: steward-commands`: `Mirror Watch Nacked` (owner, a `%fail` at `%info`, with `bot` and the nack's trace) and `Mirror Fact Rejected` (owner, `%warn`, with `bot` and `update`, for an update naming another ship or a list the limits refuse). The completion relay adds `Completion Read Relayed` (owner, `%dbug`, with `bot`), `Completion Watch Nacked` (owner, a `%fail` at `%info`, with `bot` and the bot's nack), `Completion Read Kicked` (owner, `%info`, with `bot`, for a kick before any answer), `Completion Rejected` (owner, `%warn`, with `bot`, for values over the bound), `Completion Dispatched` (bot, `%dbug`, with `requester`), `Completions Unavailable` (bot, `%info`, with `requester`, when `%harness-tlon` is not running), `Completion Hand Nacked` (bot, a `%fail` at `%info`, with `%harness-tlon`'s nack), `Completion Hand Kicked` (bot, `%info`, for a kick before any answer) and `Completion Reply Rejected` (bot, `%warn`, for values over the bound).

Deputy sends these events with `flow: steward-deputy`, each with `commandId`: `Command Relayed` (bot, `%dbug`, with `owner`), `Command Nacked` (bot, a `%fail` at `%warn`, with the owner's nack), `Command Run` (owner, `%info`, with `bot` and `command`, the command's tag), `Command Denied` (owner, `%info`, with `bot` and `command`, for a ship that is not a trusted bot), `Command Barred` (owner, `%info`, with `bot`, for a group this ship does not host or have, or a channel name it already uses), `Command Expired` (owner, `%info`, with `bot`, for a command that arrived too late), `Command Failed` (owner, a `%fail` at `%warn`, with `bot` and the local agent's nack or `%buckets`' error), `Bucket Watch Nacked` (owner, a `%fail` at `%warn`, with `bot`) and `Response Nacked` (owner, a `%fail` at `%error`). `Command Run` is the record of what a bot did as the owner.

The plugin reports its own side to PostHog through `reportTelemetryError`: `steward_automation_edit` with `finalize_abandoned` (the answer never reached the bot, so the request is stranded), `apply_failed` (the cron service could not apply the edit) and `cron_unavailable`; `steward_automation_projection` with `projection_failed` / `projection_exhausted` (the mirror is going stale) and one event per cron job dropped from a snapshot.

## integration notes

- The gateway (openclaw-tlon / hermes) pokes core `%configure` on monitor activation and `%steward-lens-action-1` run milestones from its run event stream. Lens recording is config-gated on the gateway side (`channels.tlon.contextLens`).
- Clients store runs locally, subscribe to `/v1/lens` for live updates, and scry on cache miss. The channel post pointer blob carries `botShip` so the client knows which `[bot id]` key to look up.
- The gateway's HTTP/SSE routes remain an optional desktop enhancement for fine-grained live streaming; `%steward`'s lens module is the durable source of truth.
- The `%steward-lens-*` marks replace the former `%context-lens-*` marks. There is no separate cross-ship `signal` mark — sending reuses `%steward-lens-action-1`, gated by ownership.
