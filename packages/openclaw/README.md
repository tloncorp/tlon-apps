# OpenClaw Tlon Plugin

Tlon/Urbit channel plugin for [OpenClaw](https://github.com/openclaw/openclaw). Enables your AI agent to communicate via Tlon DMs and group channels.

## Features

-   **DMs**: Receive and respond to direct messages
-   **Group Channels**: Participate in group chats (mention-triggered or open mode)
-   **Thread Replies**: Support for threaded conversations
-   **Rich Content**: Images, links, and formatted text
-   **Ship Authorization**: Allowlist ships for DM access
-   **Channel Authorization**: Per-channel ship allowlists with open/restricted modes
-   **Approval System**: Approve/deny new DMs, channel mentions, and group invites via DM
-   **Settings Store**: Hot-reload config via Urbit settings-store (no restart needed)
-   **Auto-Discovery**: Automatically monitors all channels in joined groups
-   **Cite Resolution**: Parse and fetch quoted message content
-   **Optional Telemetry**: Explicit PostHog opt-in for hosted analytics

## Installation

This plugin is included with OpenClaw. Enable it in your config:

```yaml
channels:
    tlon:
        enabled: true
        ship: '~your-ship'
        url: 'https://your-ship.tlon.network'
        code: 'your-access-code'
```

### Hosted restart catch-up

`channels.tlon.restartCatchup.enabled: true` opts into running the owner agent's
workspace `BOOT.md` after gateway startup and authenticated Tlon connection
readiness. Disable `hooks.internal.entries.boot-md.enabled` at the same time to
avoid the generic startup hook racing or duplicating the checklist. tlonbot
configures both settings together; self-hosted installs default to disabled.

The plugin checks `bootstrapComplete` in a fresh settings read before starting an
agent. Missing/false skips catch-up; failed reads retry in code within a
three-minute readiness deadline. The checklist runs once per gateway startup,
including in-process restarts, with cancellation on shutdown and no replay on
reconnect, monitor reload, or plugin prewarming. It uses the public embedded agent
runner with an in-memory transcript rather than a resumable subagent task. The
initial implementation requires one configured Tlon account with an owner.

### Hosted cron budget holds

The hosted wrapper supplies `TLON_CRON_BUDGET_FILE`, an atomic JSON file with
`{"version":1,"state":"limited"}` (or `available` / `unknown`). This is the
confirmed hosting budget signal, not an inference from the selected model.
Self-hosted installs without this environment variable are unaffected.

While limited, enabled `cron` and `every` tasks are disabled with a visible
`[Paused: credit budget]` description prefix. One-shot (`at`) and event-driven
schedules are excluded. OpenClaw's system-owned monitor jobs (heartbeat, skill
collection review) are left alone because core rejects client edits to them.
memory-core's dreaming job stays enabled, since memory-core re-enables it every
minute; its runs end without dreaming until the budget recovers.
New or re-enabled recurring tasks are held as well. Already-running work is not
cancelled; live reconciliation runs on job changes and every five seconds.

The signal's optional `credit` field (`keyOwner`, `remainingUsd`, `limitUsd`)
describes the bot's OpenRouter key. The owner is told once when it falls below
20% of its limit, and once when hosting limits the bot: “You've used almost all
of this month's included credits, so I've switched to a free model and paused
your 3 scheduled tasks until they reset.” Notices about Tlon's included key
carry an A2UI **Request credit increase** button. Failed delivery is retried.

When a chat turn or scheduled run fails because an API key is out of credits,
core's billing reply is held back from the chat and the owner is told whose key
it was, at most once per six hours per key owner. A provider other than
OpenRouter is always the owner's own key, and the notice names it.

On confirmed recovery, only unchanged budget-held tasks are re-enabled using
the live cron API, which computes the next scheduled occurrence without replaying
missed runs. Tasks already disabled before the hold remain disabled. Editing or
explicitly disabling a held task preserves that user/SRE decision on recovery.
Missing or unreadable budget signals retain the last hold state.

Ownership and notification state persist in
`$OPENCLAW_STATE_DIR/tlon-cron-budget-holds.json`. Operators can inspect held
tasks through the normal cron list including disabled jobs; the description
explains the pause. The `cron run` model tool cannot force a budget-held task.

Deploy the matching tlonbot wrapper and plugin together. Before launching a
gateway, the wrapper runs `dist/src/cron-budget-bootstrap.js` as the gateway
user, after ensuring no old gateway is running. This applies holds through the
public SDK's cron store API before the scheduler can catch up overdue tasks.
It also removes a stale budget label from OpenClaw's system-owned monitor jobs,
which the live API cannot edit. The bootstrap must never run alongside a live gateway. Recovery is left to the
plugin's live API. A failed bootstrap prevents gateway launch rather than
silently starting unprotected scheduled work.

Verify locally with `pnpm exec tsc` followed by
`node scripts/test-cron-budget-bootstrap.mjs`. Set `OPENCLAW_TEST_PACKAGE` to a
built OpenClaw package directory to repeat the same startup checks against the
hosting version. The test uses an isolated temporary state directory.

The request button uses the native `tlon.requestCreditIncrease` A2UI action.
In the owner's bot DM, the app submits a `TlonBot Credit Increase Requested`
event through its existing first-party PostHog ingestion proxy. The event includes
`ownerShip`, `botShip`, `sourcePostId`, `requestId`, `source: budget_hold`, and
`requestedFrom: tlon_app`. This is a manual-review signal; it does not change the
credit limit or release any holds. An alert can filter on the event and
deduplicate by `requestId`. No external alert rule is installed here.

After successful ingestion, the app saves a completion marker in local KV and
disables the original button with the label **Credit Increase Requested**. It
creates no chat message or bot acknowledgment and does not edit the original
post remotely. Local completion survives app restarts; it is not synchronized
across devices. Concurrent taps are deduplicated, and a stable event UUID covers
retries or requests from another device. A failed submission leaves the button
available to retry and shows an error toast. App ingestion must be configured.

Ship the app/API support before enabling these plugin cards. Older clients
cannot perform the native action and display the notice's fallback story.

### Full Configuration Example

```yaml
# OpenClaw 2026.9.x only treats a channel sender as the owner when they are
# listed here. Without this entry the owner ship still gets approvals and
# `ownerShip`-gated plugin behavior, but OpenClaw hides its owner-only core
# tools (`automations`, `sessions`, `gateway`, ...) from the owner's turns.
commands:
    ownerAllowFrom:
        - 'tlon:~your-main-ship'

# OpenClaw 2026.9.x skips a non-bundled plugin's conversation hooks
# (agent_turn_prepare, before_prompt_build, agent_end) without this grant,
# logging a registration warning instead of failing. The plugin uses them for
# cron attribution, workspace instructions and the model privacy note, and
# end-of-turn cleanup. It is plugin-wide: it lets the plugin's hooks see
# conversation content on every turn it handles.
plugins:
    entries:
        tlon:
            enabled: true
            hooks:
                allowConversationAccess: true

# OpenClaw 2026.9.6+ defaults group silent replies to disallow. The plugin
# deliberately dispatches unmentioned participated-thread and owner-listen
# turns so the agent can decide not to answer; without this, a `NO_REPLY` on
# those turns is replaced by a visible fallback message. Hosted bots get this
# from tlawn.
agents:
    defaults:
        silentReply:
            group: 'allow'

channels:
    tlon:
        enabled: true
        ship: '~your-ship'
        url: 'https://your-ship.tlon.network'
        code: 'your-access-code'

        # Owner receives approval requests and can manage the bot
        ownerShip: '~your-main-ship'

        # tlon tool commands act as the owner (via $TLON_SKILL_DIR/ships/<owner>.json)
        # unless the model adds --self. Defaults to false for staged rollout:
        # commands then act as the bot, as before. Set it per bot in this
        # channel config, at the root (not under accounts); component-version
        # bundles do not carry it. Runs answering a message on another
        # account act as the bot. It and ownerShip are read from the live
        # config on every tool call, so a channels.tlon reload (a rollback to
        # false, or a new owner) applies to the next call with no gateway
        # restart; a run the previous owner directed loses owner identity.
        # A heartbeat run may read the owner's activity, messages and
        # conversation lists as the owner; after that read it keeps only
        # reads, workspace files, memory, web, browser, MCP, Tool Search and
        # heartbeat_respond without scratch, reason or nextCheck (see
        # SECURITY.md).
        ownerDefault: false

        # Ships allowed to DM the bot directly
        dmAllowlist:
            - '~trusted-friend'
            - '~another-ship'

        # Auto-accept settings
        autoAcceptDmInvites: true # Accepted for compatibility but has no effect: DMs are accepted when the bot first replies.
        autoAcceptGroupInvites: false # Legacy: no longer governs group-invite authorization or channel persistence; it has no remaining runtime effect and is only parsed, migrated, and logged. Retained for config back-compat pending retirement.

        # Ships allowed to invite the bot to groups (auto-accepted unless blocked)
        groupInviteAllowlist:
            - '~trusted-friend'

        # Channel discovery
        autoDiscoverChannels: true # Monitor all channels in joined groups
        # Additional channels to monitor explicitly; also the journal of
        # channels from joined groups, written best-effort from %groups facts.
        # A `groupChannels` settings edit adds or removes settings-managed
        # channels; file-configured channels, and discovered channels while
        # `autoDiscoverChannels` is on, stay watched; traffic or discovery may
        # re-add a removed channel.
        groupChannels:
            - 'chat/~host-ship/channel-name'

        # Per-channel authorization
        authorization:
            channelRules:
                'chat/~host/public-channel':
                    mode: 'open' # Anyone can interact
                'chat/~host/private-channel':
                    mode: 'restricted'
                    allowedShips:
                        - '~specific-ship'

        # Ships authorized by default for restricted channels
        defaultAuthorizedShips:
            - '~always-allowed'

        # Show model info in responses
        showModelSignature: false

        # Show the agent's short pre-tool commentary in the Thinking row for the
        # rest of the turn; tool labels appear only when the model has not
        # written any commentary in that turn. Default: true.
        # `false` restores the previous behaviour: no commentary, and tool
        # labels appear only while `/verbose on` is set.
        # Background subagent work shows its commentary as "In the background: …";
        # `false` shows only "Working in the background…".
        showCommentary: true

        # Optional PostHog telemetry. Disabled unless explicitly enabled.
        telemetry:
            enabled: true
            apiKey: 'phc_your_project_api_key'
            host: 'https://us.i.posthog.com'
```

## Telemetry

Telemetry is disabled by default. The plugin only sends telemetry events when `channels.tlon.telemetry.enabled` is set to `true` and an API key is configured.

Every event carries content-free version identity: `harness: "openclaw"`, `pluginVersion`, `pluginCommit`, `pluginFingerprint`, plus Hermes-compatible `adapterVersion` and `adapterFingerprint` fields for shared PostHog charts.

When enabled, the plugin captures `TlonBot Gateway Connected` after subscriptions are active, `TlonBot Reply Handled` after each OpenClaw reply flow, `TlonBot Outbound Routed` for route-dependent sends, and heartbeat nudge events. Expected authentication failures during the first three minutes of a moon outage are captured as `TlonBot Auth Attempt Failed`; continued failures become `TlonBot Plugin Error` events with cumulative `downMs`, `attempt`, and `authPhase` properties. `TlonBot Gateway Connected` also includes the resolved `tlon` CLI version as `tlonSkillVersion`. These summarize counts, routing, model/tool usage, and delivery status, but do not log message content.

Cron observability rides the gateway's `cron_changed` hook: `TlonBot Cron Job Changed` when a job is added/updated/removed (schedule metadata plus job counts), `TlonBot Cron Run` when a run finishes (`cronStatus` of `ok`/`error`/`skipped`, truncated error text, duration, delivery outcome, model/provider), and `TlonBot Cron Snapshot` once per boot with job counts by schedule kind, including event-driven `on-exit` jobs on newer OpenClaw hosts. Job-count events also update `tlonCronActiveJobCount`/`tlonCronTotalJobCount` person properties so the current count per owner is queryable directly. `TlonBot Cron Run` also includes `intentionalSilence`, which identifies successful runs explicitly choosing not to reply. Job prompts (`payload.text`), on-exit watched commands/directories, and run output (`summary`) are never sent.

Ordinary Tlon turns also recognize successful final `NO_REPLY` output as `intentional_silence`, even when OpenClaw strips the token before the reply dispatcher can report a skip. The recorder retains only a boolean matched to the active run and session, resets it before each model attempt, and discards it at finalization. Counted replies, tool actions, delivery failures, and failed execution retain their existing classifications; output without explicit silence remains `empty`.

Hosted credit holds also emit `TlonBot Cron Budget Snapshot` on gateway startup and when the budget signal, hold episode, or paused count changes. Its `budgetPausedCronCount` counts confirmed budget-owned holds (not manual pauses or unconfirmed disable attempts); it includes zero after recovery. `budgetState` is `limited`, `available`, or `unknown`. `TlonBot Cron Budget Changed` records successful `paused` / `resumed` transitions with `jobId`, `reason`, `episodeId`, `source` (`startup` / `runtime`), and `occurredAtMs`. Both events include `accountId`, `botShip`, and `ownerShip`; task names and prompts are omitted. Startup transitions are saved in the hold ledger and emitted when the gateway is ready, with stable event UUIDs for replay deduplication.

Owner notice delivery runs independently of hold reconciliation, so a pending DM does not delay newly added/re-enabled tasks or credit recovery. Delivery receipts are merged into the current episode's ledger; a late receipt cannot overwrite task ownership or acknowledge a later episode.

The hosting wrapper tags each published budget signal with a unique `revision`. If publication fails during gateway startup, `TLON_CRON_BUDGET_STARTUP` carries the fresh limited/unknown observation and the stale file revision to both preflight and the live gateway. The plugin ignores that stale signal until a new revision is published, then resumes normal polling. This handoff does not require stopping the gateway merely because the signal file could not be updated.

Budget events are informational structured pod logs (queryable through Grafana/Loki) and, when configured, PostHog events. Analytics delivery is best effort and cannot block pausing or recovery. For current held-task counts, use the latest snapshot per bot/account, rather than summing snapshots across restarts; unchanged polling emits no events. `eventId` identifies a transition when deduplicating replayed log entries.

Hosted bot DMs also emit content-free journey events that correlate the owner,
moon, OpenClaw turn, reply dispatch, and owner receipt. Chat and gallery replies
have additional host and owner-replica events. See the
[message journey event contract and Loki correlation example](docs/message-journey-observability.md).

Diary migration (`/migrate`) emits `TlonBot Diary Migration` per accepted CLI run: `started`, then `completed`, `failed` (with error text truncated to 500 chars), or `consent_required` (the CLI's write-widening refusal — the owner is expected to accept and re-run, so it is not counted as a failure). Events share a `migrationId` and carry `action` (apply/cleanup), `durationMs` on terminals, and `deadlineExceeded` when the run outlived its advisory reporting deadline. A gateway death mid-run leaves a `started` with no terminal — count those as unresolved, not failed. Error text is CLI output, so like the package's other error-carrying events it can name channel nests; message and post content are never sent.

The plugin does not enable telemetry automatically just because an API key is present. `enabled: true` is required so open-source installs do not phone home by default.

## Steward automation mirror

Targeting OpenClaw `2026.9.33` (hosted bots stay on `2026.7.1` until the bundle flips; the SDK devDependency matches, and the plugin pins Node 24.22.1 in `packages/openclaw/.nvmrc`), the plugin keeps a best-effort ship-side mirror of cron definitions in the bot's local `%steward`. `gateway_start` and every `cron_changed` action trigger a complete `getCron().list({ includeDisabled: true })` read. The plugin normalizes supported `cron`, `at`, and `every` schedules (including ISO `at` text to Unix milliseconds) and submits the complete list through `%steward-automation-action-1` as one `%project` poke.

Reconciliation is serialized and busy-period triggers are coalesced. Unavailable cron access, read failures, missing ship connections, and poke acknowledgement failures retry while the gateway is active. `gateway_stop` cancels retries and guards against a stale post-stop submission, but deliberately leaves the last successful Steward snapshot intact. The same process-lifetime worker is reused across OpenClaw plugin-registration passes. These behaviors repair the mirror after a later successful read; they do not guarantee continuous freshness.

OpenClaw remains authoritative. The mirror includes disabled task definitions, including each job's `delivery` destination and `payload.toolsAllow`, but excludes execution state and events, run history, delivery outcome and status, session keys, and runtime-only fields. Local clients can read the latest accepted map from `/x/v1/automation/tasks`; an empty projection is `{}`. See the repository's [Steward backend documentation](../../docs/backend/desk/app/steward.md#module-automation) for the stored type, versioned migration, `%project` JSON shape, atomic replacement behavior, exclusions, and scry mark.

### Owner edits

The owner can create, update, and delete the bot's cron jobs from a Tlon client. The edit travels client → owner ship → bot ship → this plugin, and the plugin is the only party that touches OpenClaw: the bot's `%steward` gives each pending command as a `dispatch` fact on `/v1/automation/harness`, the monitor subscribes to that feed alongside the lens feed, and `src/steward-automation-edit.ts` maps the command onto the gateway `CronService` (`add`, `update`, `remove`, reached through the same `getCron()` accessor the telemetry observer stashes) and answers with a `%finalize` poke under `%steward-automation-action-1`. Commands are applied one at a time in arrival order.

A create requests a job id derived from its request id (`steward-<requestId>`) and reports back whatever id OpenClaw actually assigned. Hosts from 2026.7.1 honor the requested id, so a command replayed after the plugin applied it and died before answering is rejected as a duplicate and answered as the create that already landed; 2026.5.28 and earlier ignore the requested id and assign a UUID, so replay is not idempotent there. Every outstanding command is replayed when the plugin (re)subscribes. Outcomes are typed: `created`/`updated`/`deleted` with the job id, or `error` with `invalid` (the dispatch failed validation before reaching the service), `not-found` (no such job), or `harness-error` (the service threw; the message rides along). The subscription is gated like the projection: exactly one runnable Tlon account. A ship whose `%steward` predates the edit loop nacks the subscribe, and owner edits then fail fast on the bot as `harness-offline` while everything else keeps working. Steward never mutates its task map on an edit; the change becomes visible through the next `%project` reconciliation.

### Run history and test runs

Every cron run's Context Lens record carries the job it ran (`lens.cron.jobId`), and when the host reports the run `finished` the plugin records its verdict there and finishes the lens, so the owner's ship can page one task's runs (`/x/v1/lens/cron`). A run that never reaches the agent has no record yet, as when it fails in setup or is a system event the host queues for the main session and calls done; its verdict creates one, already finished, so the run still shows in the task's history. A skipped run records nothing. Test runs need Context Lens to reach the owner, and are refused as `invalid` without it.

A `test` command runs a job once without touching it: `src/cron-test-run.ts` reads the job, frames its prompt the way the host frames a cron turn, and runs it through `runtime.agent.runEmbeddedAgent` (with the job's model and fallbacks, failing over the way a scheduled run does, and its `lightContext` and `thinking` settings; a job without its own thinking level runs with the runner's default, which can differ from the default a scheduled run resolves) in a scratch session with the message tool off, so the job's last-run state, next run and delivery are unchanged. The command is answered `started` with the lens id as soon as the run begins; the run's reply is kept on its lens (`lens.cron.output`) rather than posted. For the length of the run the tool hook fails closed: only tools known to just read run (the host's read-only set, `tlon` reads, and an MCP server's catalog), and anything else is refused with a reason that asks the model to say what it would have done. A run that answers with nothing but an error payload is recorded as failed. The run stops as aborted if its monitor is torn down, and as timed out when it reaches its time limit, and its transcript is kept in memory only; any MCP runtime it started is removed afterwards. Asking again while a test of the same job is running answers with that run, unless the job has changed since that run started, which gets a run of its own. A job the credit budget has paused is refused as `invalid`, since a test would spend the same credits. Only agent-turn jobs that run in their own session can be tested: a main-session job or a system event runs inside the bot's ongoing conversation, which a scratch session cannot stand in for, so those are refused as `invalid`.

## Approval System

The approval system lets you control who can interact with your bot. When `ownerShip` is configured, you'll receive DM notifications for:

-   **DM requests** from ships not on your `dmAllowlist`
-   **Channel mentions** from ships not authorized for that channel
-   **Group invites** from ships not on your `groupInviteAllowlist` (owner invites and allowlisted, non-blocked ships are auto-accepted). Pending invites are reconciled at connect and on a 2-minute poll, failed owner notifications are retried, delivered ones are never re-sent, and rejecting or blocking declines the invite on the ship — see SECURITY.md for the invariants.

### Usage

When someone not on the allowlist tries to interact, you'll receive a DM like:

```
New DM request from ~sampel-palnet:
"Hello, I'd like to chat with your bot..."

Reply "approve", "deny", or "block" (ID: dm-1234567890-abc)
```

-   **approve**: Allow the interaction and add to allowlist. Original message is processed.
-   **deny**: Reject silently. Ship can try again later. For a group invite this also declines the invite on the ship.
-   **block**: Permanently block using Tlon's native blocking, and remove the ship from `dmAllowlist`. For a group invite this also declines the invite on the ship; a block, `dmAllowlist` write, or decline the client could not submit keeps the request pending so you can retry.

### Admin Commands

The owner can send these commands via DM:

| Command        | Description                                |
| -------------- | ------------------------------------------ |
| `tlon version` | Show OpenClaw Tlon plugin version identity |
| `tlon-version` | Legacy alias for `tlon version`            |
| `banned`       | List all blocked ships                     |
| `pending`      | List pending approval requests             |
| `unban ~ship`  | Unblock a ship                             |

`/tlon version` and the legacy `/tlon-version` alias report the same field-per-line summary as Hermes:

```
Harness: OpenClaw
Harness Version: 2026.9.33
Adapter Version: 0.4.3
Tlon Skill: 0.3.2
Fingerprint: fp1:8aa23ca2bc8d
Source: no git checkout
```

### Bot info

At monitor boot (and on reconnect catch-up) the plugin publishes the bot's identity — harness, plugin version, host version — in the bot's own contact profile under `bot-info`, compare-then-poke. Tlon clients use the claimed harness to pick which of _their_ static slash-command lists to suggest; this plugin publishes no command list of its own. Wire contract and clear-to-null rollback procedure: [docs/harness/bot-info.md](../../docs/harness/bot-info.md).

The registry in `src/commands-registry.ts` is the single source of truth for registration, and `fixtures/commands.json` is its committed token list. That fixture is a CI artifact, not a wire payload: the client's drift contract (`packages/shared/src/domain/runtimeCommandContract.test.ts`, run by the `bot-checks` job) asserts it names exactly the runtime-owned portion of the client's OpenClaw list, so adding or removing a command here fails until the client list changes too. The host-core entries the list also suggests (`/status`, `/help`, `/new`, `/model`) are audit-pinned constants outside that relation — OpenClaw owns them, not this plugin. **Removals are two-phase**: hosted bots redeploy on restart while the app releases slowly, so keep a removed command's handler alive until an app release stops suggesting it.

## Bundled Skills

The plugin ships three skills, declared in `skills` in `openclaw.plugin.json` (paths relative to the plugin root).

### `tlon` — the CLI skill

This plugin bundles [@tloncorp/tlon-skill](https://www.npmjs.com/package/@tloncorp/tlon-skill) which provides CLI commands for:

-   Contacts and profile management
-   Channel listing and history
-   Shared `%buckets` file channels using the bot ship's group permissions
-   Group administration
-   Message posting and reactions
-   Notes channel management, note CRUD, and diary-to-notes migration
-   Settings management

The skill is automatically available to your agent. For standalone usage, see the [tlon-skill repo](https://github.com/tloncorp/tlon-skill).

`%diary` channels are deprecated, but OpenClaw can still read and send to their `diary/~host/name` nests directly. The model tool does not manage diary notebooks. The configured owner can type `/migrate <diary-nest> [--allow-write-widening]` to migrate directly to a fresh `%notes` notebook. Migration renames the source with `-ARCHIVE`; it does not make that source read-only.

### `tlon-product-guide` — the product knowledge skill

`skills/tlon-product-guide/SKILL.md` lives in this repo and is the bot's answer sheet for product questions: what Tlon, Urbit, Tlon Messenger, and Tlonbot are, how features work, and how to walk someone through a task. It carries no tools — OpenClaw loads the body when the model decides a question is in scope, and the model narrates the answer.

Keep it a product reference, not an operating manual: anything that reads or mutates a node belongs in the `tlon` CLI skill. Edit `SKILL.md` directly to update the guide; the `description` frontmatter is what OpenClaw puts in the system prompt, so trigger coverage lives there.

The step-by-step half of the guide is not edited here. `skills/tlon-product-guide/references/`, including the `index.md` that "Step-by-step answers" in `SKILL.md` points to, is written from the feature map in `docs/feature-map/`, one file per area of the app. The map describes the app at one store build and is brought up to date once per build, so it does not follow `develop`. To change a step, edit the map and run `node scripts/feature-map.mjs publish`. See `docs/feature-map/README.md`.

The rest of the guide makes claims about product behavior, so it goes stale the way code comments do — a renamed screen or a changed command turns it into confidently wrong support copy. When you change a slash command, a channel type, or a permissions rule, grep this file. When the guide changes, CI checks that every label it quotes still appears somewhere in the app's source, which catches a removed label but not a moved one. It does not run on app changes, so a label renamed in the app goes unnoticed here until the guide is next touched. Changes to hosted plugin inputs on `develop` trigger [Deploy Internal Ring](https://github.com/tloncorp/tlonbot/actions/workflows/deploy-internal.yml) in tlonbot. That workflow publishes the new archive before restarting bots on the internal bundle. The same changes on `master` trigger [Publish hosted plugin archive](https://github.com/tloncorp/tlonbot/actions/workflows/publish-hosted-plugin.yml) for production, where fleet restarts are a separate operation. Both dispatches use the `TLONBOT_DEPLOY_TOKEN` repository secret, which needs Actions write access to tlonbot. Users who install the plugin from npm get the update in the next package release.

### `tlon-agent-onboarding` — the first-task conversation skill

`skills/tlon-agent-onboarding/SKILL.md` guides the first recurring-task
conversation in the owner's bot DM. It keeps question semantics and fuzzy-time
interpretation model-driven while the plugin retains consent, ownership,
provisioning, scheduling, retry, and delivery checks.

## Documentation

Full documentation: https://docs.openclaw.ai/channels/tlon

## Development

### Prerequisites

-   Docker
-   [GitHub CLI](https://cli.github.com/) (`gh`) authenticated with tloncorp access
-   A local Urbit ship (e.g., on `http://localhost:8080`)
-   Anthropic API key (or OpenRouter for alternative models)

### Quick Start

```bash
# 1. Clone the tlon-apps monorepo (this package lives at packages/openclaw)
gh repo clone tloncorp/tlon-apps
cd tlon-apps/packages/openclaw

# 2. Run setup (clones tlonbot next to the monorepo, creates .env)
./dev/setup.sh

# 3. Edit .env with your credentials
#    - ANTHROPIC_API_KEY or OPENROUTER_API_KEY
#    - TLON_URL: http://host.docker.internal:<port> (not localhost!)
#    - TLON_SHIP, TLON_CODE
#    - TLON_DM_ALLOWLIST, TLON_OWNER_SHIP

# 4. Start dev environment (loads OPENCLAW_GATEWAY_PORT from root .env)
docker compose --env-file .env -f dev/docker-compose.yml up --build

# 5. Access OpenClaw at http://localhost:${OPENCLAW_GATEWAY_PORT:-18789}
```

### Directory Structure

```
parent/
├── tlonbot/            # Bot prompts + image-search extension (optional)
└── tlon-apps/          # This monorepo
    └── packages/
        ├── api/        # @tloncorp/api (workspace dependency)
        ├── tlon-skill/ # @tloncorp/tlon-skill (workspace dependency)
        └── openclaw/   # This package
```

`@tloncorp/api` and `@tloncorp/tlon-skill` are `workspace:^` dependencies, so on the host your editor and TypeScript resolve them straight from the sibling packages — no linking needed. After changing the API surface, rebuild it so `dist/` stays current:

```bash
pnpm --filter @tloncorp/api build
```

Inside the Docker dev container, the package is copied out of the workspace and its workspace deps are resolved to published npm versions; the entrypoint then links local overrides for `@tloncorp/api` (from the mounted monorepo's `packages/api`, when built) and `@tloncorp/tlon-skill` (built from source) on top.

### Making Changes

1. Edit code in this package or `packages/api`
2. If you changed the API package, rebuild it first: `pnpm --filter @tloncorp/api build`
3. Restart container: `docker compose --env-file .env -f dev/docker-compose.yml up --build`

## Testing

### Unit Tests

```bash
pnpm test              # Run unit tests
pnpm test:watch        # Watch mode
pnpm test:security     # Security tests only
pnpm test:tool-files   # Workspace file -> notebook regression (Bun; local API fixture)
```

### Integration Tests

Integration tests spin up ephemeral fakezod ships (~zod, ~ten, ~mug) in Docker, boot an OpenClaw gateway with the plugin, and run end-to-end scenarios.

#### Minimal Setup (`test:integration`)

Runs everything in Docker — ships + gateway + tests. Only needs an LLM API key.

**1. Create `.env`** with at minimum:

```bash
# Required: at least one LLM provider key
OPENROUTER_API_KEY=sk-or-...

# Optional: override the default model (default: openrouter/minimax/minimax-m2.5)
# MODEL=anthropic/claude-sonnet-4-5
```

That's it. The test harness handles ship credentials, config, and cleanup automatically.

**2. Run:**

```bash
pnpm test:integration
```

This will:

-   Start 3 fakezod ships (~zod as bot, ~ten as test user, ~mug as third party)
-   Build and start an OpenClaw container with the plugin
-   Wait for ships, gateway, and SSE subscriptions
-   Run all test cases in `test/cases/`
-   Tear everything down on exit

**Run a specific test:**

```bash
pnpm test:integration -- test/cases/dm.test.ts
```

#### Extended Setup (`test:integration:dev`)

For iterative development — you manage the ships and gateway yourself, tests run directly against them.

**1. Run setup** (clones sibling repos, creates `.env` from template):

```bash
./dev/setup.sh
```

This clones `tlonbot` next to the tlon-apps monorepo and creates `.env` from `.env.example` if it doesn't exist. Inside the dev container, the entrypoint links a local `@tloncorp/api` override from the monorepo's `packages/api` (when built) so you can test API changes without publishing first.

**2. Edit `.env`:**

```bash
# Required: LLM provider key
OPENROUTER_API_KEY=sk-or-...

# Bot ship (the ship running the plugin)
TLON_URL=http://host.docker.internal:8080
TLON_SHIP=~zod
TLON_CODE=lidlut-tabwed-pillex-ridrup

# Test user ship (sends DMs to the bot)
TEST_USER_URL=http://host.docker.internal:8081
TEST_USER_SHIP=~ten
TEST_USER_CODE=lapseg-nolmel-riswen-hopryc

# DM allowlist and owner
TLON_DM_ALLOWLIST=~ten
TLON_OWNER_SHIP=~ten

# Gateway port (match your running gateway)
OPENCLAW_GATEWAY_PORT=18789

# Optional: Brave Search API key (enables web_search + image_search tools)
# BRAVE_API_KEY=BSA...

# Optional: telemetry (explicit opt-in only)
# TLON_TELEMETRY_ENABLED=true
# TLON_TELEMETRY_API_KEY=phc_...
# TLON_TELEMETRY_HOST=https://us.i.posthog.com

# Optional: tlonbot GitHub token (if not using local clone)
# TLONBOT_TOKEN=ghp_...
```

**3. Start your dev environment:**

```bash
pnpm dev   # or docker compose --env-file .env -f dev/docker-compose.yml up --build
```

**4. Run tests against it:**

```bash
pnpm test:integration:dev                          # All tests
pnpm test:integration:dev test/cases/dm.test.ts    # Specific test
pnpm test:integration:dev --watch                  # Watch mode
```

#### Manual Testing (`test:manual`)

Starts the full Docker environment (ships + gateway) without running vitest, so you can interact with the bot manually — send DMs from ~ten's Landscape, poke around, etc.

```bash
pnpm test:manual
```

This will:

-   Start 3 fakezod ships and the OpenClaw gateway in Docker
-   Wait for everything to be ready
-   Print ship URLs, access codes, and gateway address
-   Tail gateway logs (Ctrl+C to stop and tear down)

Ships are accessible via browser:

-   **~zod** (bot): http://localhost:8080 — code: `lidlut-tabwed-pillex-ridrup`
-   **~ten** (user): http://localhost:8081 — code: `lapseg-nolmel-riswen-hopryc`
-   **~mug** (3rd party): http://localhost:8082 — code: `ravsut-bolryd-hapsum-pastul`

To tear down without attaching to logs:

```bash
pnpm test:manual -- --stop
```

**Verbose mode:** To see full debug output from the OpenClaw entrypoint (config dumps, prompt files, env vars):

```bash
VERBOSE=1 pnpm test:manual
```

#### Optional: Image Search & Brave API

To test the `image_search` tool and Brave-powered `web_search`:

1. Get a [Brave Search API key](https://brave.com/search/api/)
2. Add to `.env`: `BRAVE_API_KEY=BSA...`
3. Clone [tlonbot](https://github.com/tloncorp/tlonbot) next to the tlon-apps monorepo root:
    ```bash
    gh repo clone tloncorp/tlonbot ../../../tlonbot
    ```

When that checkout exists (override the location with `TLONBOT_DIR`), `docker-compose.local.yml` mounts it automatically, making the `image-search` plugin available. The entrypoint patches the config to load it if present.

Without these, `web_search` falls back to whatever provider is available, and `image_search` returns a "no API key" error — tests that don't depend on image search still pass.

## License

MIT

### Skill discovery evaluation

The shared Docker harness installs the workspace CLI package (skill entrypoint,
references, and command catalog) alongside its workspace binary. It must not
mix branch code with registry skill documentation.

For an opt-in model check against a running fake-ship stack, run
`python3 test/eval/skill-discovery.py --container <openclaw-container> --variant candidate --output /tmp/skill-candidate.json`
with `OPENROUTER_API_KEY` supplied through the environment. The script refuses
non-fake-ship endpoints, creates isolated fixtures and fresh sessions, and
removes its isolated runtime state on exit. Run the same script/model
against the baseline installation for comparison. Keep reports outside Git;
they include tool outputs and visible responses, but omit model reasoning.

The cases cover help discovery, notebook identity and updates, channel creation,
history, media guidance, and Bucket discovery. Notes/channel/history cases check
ship state or a seeded marker. Media is a documentation-only task; Bucket
listing does not prove uploads against real object storage. Review visible
responses for unsupported success claims and compare errors, call counts, and
instruction characters loaded; a small local evaluation is not a fleet failure-rate estimate.
