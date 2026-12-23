# Virtual Tlonbots on one planet

A sponsored, unbooted moon supplies a Tlon identity. Its planet keeps the
provider connections, the owner’s knowledge, and the running Harness engines. A new
bot gets an empty engine and a live view of owner defaults on its first turn.
Switching contacts selects an identity. Nobody needs to switch accounts.

Open **Your profile → Bots** to see the hosted contact, trusted bots and
active virtual bots together. Each moon appears once. Select its row to
open its profile, then **Message** or **Bot settings**. The local roster
comes from the owner-only `/v1/bots/ids` read. Viewing someone else's
profile does not expose that roster. A retired moon can remain in your DM
history without appearing as an active virtual bot.

## What changed in Harness

The original head already had a persistent `current-state`, a layered prompt
store, hand bindings with a durable outbox, session event logs, a memory
database, corpus search, LCM, approvals, child jobs, and a scheduler. A session
name alone does not isolate the state these features share. The extra unit of
state is an entire existing head per moon. There is still one Gall agent for
each of `%harness`, `%harness-tlon`, and `%acp`.

| Layer | Existing implementation | Addition |
| --- | --- | --- |
| Identity | Steward, Vouch, Contacts, Chat | `lib/harness-tlon-virtual.hoon` follows the roster and verifies both ends of a DM. |
| Execution | `app/harness.hoon`, `sur/harness-store.hoon` | `+as-moon` selects one live state at the Gall event boundary. Each tagged continuation returns to the same identity. |
| Prompt | `harness-defaults` and `harness-memory` | `lib/harness-fleet.hoon` composes the selected bot’s layers and resolves private and inherited facts on each turn. |
| Search | Native event log, corpus, LCM and memory tools | The selected engine owns the indexes and summary roots. `harness-virtual-sources` reads permitted Tlon material separately. |
| Work | Existing hand, scheduler, subagent and tool dispatch | Recheck the live bot grants, room, approval and any narrower job grants before acting. |
| Shared chats | Groups, Channels, the existing publications watch and hand outbox | `lib/harness-tlon-rooms.hoon` checks access and delivery. `lib/harness-rooms.hoon` identifies the intended recipient and limits handoffs. |
| Files | `harness-workspace` artifacts | `harness-fleet-files` records revisions by moon and file name with an expected head for editor writes. |

### Ingress and delivery

Messenger can confirm a saved message before the bots prepare their turns.
For a new workspace post or an owner’s vouched DM, the hand asks Behn
to wake it on the next event. The timer holds a message reference and a
digest. Chat and Channels keep the text. The hand checks the live message
and current access again on wake. A missing message or mismatched author
or body cannot start a turn.

Bots responding to the same post share one read of its governing group.
Harness checks each bot’s own membership, reader access, and writer roles.
It refreshes that information on later callbacks and before publishing a reply.

When several bots finish together, the planet can handle other messages
between a model result, publishing the reply, and processing its receipt.
The outgoing timer holds only a seat token and timestamp. Harness rebuilds
the reply from its claimed outbox entry and checks it against the original
digest. A removed seat, changed reply, or settled claim cannot publish.

1. `%harness-tlon` watches Steward’s `/v1/roster`. A local `harness` entry must
   be an actual moon of this planet that `%vouch` classifies as a bot.
2. The hand follows `/v4/vouched/<moon>` on Chat. It checks the peer, writ ID
   and plain human author before routing a new message or thread reply. It
   excludes echoes and edits. Only direct owner text can issue directives.
3. A durable set of event identities suppresses duplicates. Restoring a watch
   replays a bounded recent page. This is a short outage recovery mechanism.
   It cannot guarantee recovery after an arbitrarily long disconnection.
4. The hand publishes from the moon through the vouched Chat path. It checks
   the resulting owner-side DM or the exact parent reply before acknowledging
   delivery. Retiring the bot releases the watch and removes its engine.
   The owner’s regular Chat messages remain. A customized contact can remain.

### Working in a channel

An owner can invite a bot through Groups, enable it in a single chat, or
choose it for a bot-created workspace. These choices are independent of
shared project read grants. An invitation to a group hosted on the owner’s
planet creates a joined seat for the sponsored moon. A group hosted elsewhere
does not gain a virtual member automatically. Neither path boots a moon.

Harness watches local `/v3/groups` changes and rereads live membership on
startup and after roster changes. A newly joined member answers **Mentions
and replies** in local chats it can read and write. Like a regular moon it
also hears recent messages from the owner in chats hosted by the owner.
The model can stay silent by returning `NO_REPLY`. No error notice appears
when inference fails on an unaddressed message. Addressing a different bot
or replying on that bot’s thread takes priority. Only the owner and
authorized bot handoffs may trigger a reply by default. Existing choices win,
including an explicit **Off**. Kicking a member invalidates its linked chat
sessions. A different join timestamp starts a fresh enrollment. A manual
chat grant or a bot-created workspace can precede a Groups invitation.

Use `/owner-listen all off` or `/owner-listen all on` in the bot’s DM.
`/owner-listen all` shows that switch and the individual channel settings.
`/owner-listen chat/~host/name off` opts out in one enrolled chat.
Messenger exposes both choices under **Workspaces**. The switch applies
to the owner exception only. **All messages** still follows the configured
audience and **Off** still withdraws participation. A remote host cannot
activate the owner exception.

1. `%harness-tlon` reuses the `%channels` publications stream. Only original
   chat posts and thread replies in an enrolled chat reach the head. The
   live channel record must agree with the author and body. The head checks
   active group, channel, read/write access and sponsorship again.
2. A ship mention, unique `@Name`, or reply to a bot’s root post addresses it.
   Selecting **All** in the composer sends a top-level `{sect: null}` mention.
   Each eligible bot gets one turn, even when the message repeats the mention,
   also names a bot, or appears in a thread. A bare All mention also works.
   Literal text, quoted examples, inline code, and named roles do not broadcast.
   Bot messages follow the bounded handoff path, so they cannot broadcast.
   An explicit mention wins over the thread default. **All messages** also
   listens to unaddressed messages. Other members require a separate opt-in.
   In a two-member chat the other member can address the bot without
   a mention. Group membership and the audience policy still apply.
   A remote owner message needs a valid signature covering the original
   statement, channel and parent. A seat records admission time and
   deduplicates the signed statement independently of host timestamps.
   A signature never enables remote ambient listening. Anyone who can
   read the channel can read the published reply.
3. For each enrollment, `+as-bot` selects a separate Harness state. It sets
   the public role, visible names and selected model. The clock, calculator
   and bounded conversation tools require their own grants. Reactions need
   explicit standing permission. Chat and thread logs, summaries, tool calls, output
   queues and provider continuations have their own scope. There is no private
   prompt, owner memory, private timezone, project search, file store, schedule
   or child task in this request. A thread can include its visible root. A
   handoff can quote part of the preceding public exchange. An owner turn
   in a local secret group containing only the owner and their vouched bots,
   with no pending invitations, can use up to four recent teammate answers
   of 600 bytes each. Read the last eight
   posts or the last eight replies to this parent, after enrollment. Exclude
   hidden, edited, self-authored and non-bot rows. This window is attached
   at inference. It is never copied into a private session or a task.

   Context Lens credits the teammate whose message was included. This also
   covers a handoff and the original post at the top of a thread. Harness
   records the post ID, author, label and content digest when it issues the
   request. Lens rechecks the channel, parent, current access, author and
   original content before offering a preview and **View message**. A hidden,
   edited, missing or inaccessible post has no preview or link. A turn
   stopped before inference cannot claim it used these messages.
4. Only an outbox-confirmed bot post can trigger a teammate. The head matches
   the enrollment, moon, channel, parent, time and text with the pending effect.
   A leading teammate handle can transfer the turn to one bot. Outside-member
   restrictions travel with the request. A chain ends after at most three
   transfers, even if both models keep naming each other. An edit, incidental
   mention or duplicate delivery cannot extend it.
5. Changing participation replaces the grant and discards that bot’s old
   channel state. A late reply cannot use the new enrollment. Already posted
   messages stay in Messenger. Retiring the bot drops all its enrollments.

Changing **Current workspace chat history** leaves the bot enrolled and keeps its scheduled
tasks and their next wake. History starts at the later of enrollment and
the most recent grant. Revocation discards interactive room context and
stops in-flight interactive requests. Scheduled workspace runs cannot read
history, so they keep their own sessions. Both history and reactions skip
hidden posts, hidden replies and replies whose parent is hidden.

### Following work in Messenger

Use the vouched moon as the actor from admission through publication.
`%harness` computes the active DM and room turns for that moon. `%presence`
receives an expiring status for the moon and conversation, including the
parent identifiers and display-safe tool labels. The status excludes
prompts, results and private activity links. The planet renews an active
lease. On cancellation, completion or loss of membership it retracts
the corresponding work. A lost connection eventually expires.

Messenger merges those updates by actor. The main row counts a bot once
even if it is working on two threads. A thread shows only its own work.
The DM shows only the contact in that DM. During a delegated task it
shows **Working with a subagent** under the parent bot until that tool
finishes. It never publishes the child’s prompt or result. Selecting the
**Thinking** row opens
live activity for the owner, including the period before any reply.

Context Lens uses the moon ID and run ID together. Names and avatars
are display information. The owner can select a run while others finish,
follow the exact triggering message and jump to the delivered reply.
Settings → My bots → Recent runs uses the same view. A scheduled run has
a clock trigger and a job ID. A retry keeps its own record. A historical
inspection does not repeat the model call. The runtime checks the live
enrollment and rejects mismatched actors and expired access.
Audience-visible status never confers access to these owner controls.

For virtual runs the owner list and detail share `botRoute`. It contains
the provider type and model from the last recorded dispatch in this
attempt. A queued request with no recorded route shows only the bot. The
lookup stops at the attempt boundary, including on a scheduled retry.
A later model or provider change cannot relabel an earlier run. A route
describes the recorded dispatch, even when it failed. Presence and public
reply pointers carry no provider, model, endpoint, headers or credentials.

Some older local workspace runs keep only a fingerprint of the originating
channel, parent and post ID. When the owner opens one such run, Harness checks
at most 16 visible candidates at admission time for that same channel and
thread. A link needs a single exact match with the right author, current
access and an unedited post. No guessing from similar text or timestamps.
This lookup never changes the journal, the replay key or the model input.

### Failed requests in a room

When the owner needs to correct a provider, billing, model or permission
issue, an addressed request produces a private notice from that moon. The
normal Harness failure vocabulary is the only permitted explanation.
A room sees neither the error nor a quoted provider response. The hand
settles the room claim as withheld. It sends no error to another bot.
A second failure of the same lasting kind has a six-hour cooldown across
the bot’s rooms. A short-lived configuration problem has a fifteen-minute
cooldown per channel. The other bots have independent ledgers. Transient
failures on addressed requests can still produce a neutral retry message.

### Starting a workspace

The owner can choose two bots and enter a workspace name and shared task.
For unattended work, set a public role, enable creation for a lead and
authorize an exact public assignment. Enable **Accept tasks from other bots**
on eligible peers. A private turn or an authorized scheduled job may choose
one eligible peer and request `create_workspace`. The request supplies only a
peer. The title comes from the two profiles and the opening text comes from
the owner. A private model cannot write a new public brief. The assignment is
single use per lead and exact text, even if the toggle is turned off and on.
Use different text to issue a new assignment. A setup failure may leave an
empty group. Inspect the group and change the brief before trying again.

The bot policy still applies. **Ask first** binds approval to the actual
assignment, teammate choices and original calls. **Deny** blocks automatic
creation. Existing jobs cannot gain new tools above their original limit.
Public chats and child tasks cannot create workspaces.

Groups creates a secret, owner-hosted group. Harness checks the title, sole
owner seat and absence of invitations before enrolling the two bots in its
**Coordination** chat. The lead answers unaddressed messages. The other bot
answers mentions and replies. The lead posts the assignment, the peer drafts
and the lead reviews. No human is invited. Additional bots can be enrolled by
the owner. This is a normal channel and remains visible to the owner throughout.

### Standing permission for a project

An owner may replace the fixed assignment with `project`, the canonical ID
of a local chat. This opt-in is independent of participation. Both the lead
and the accepting peer must have the project tool and an explicit whole-chat
read grant. A running bot can decide to involve a peer during an owner DM
or an eligible schedule. Posting to the source does not trigger a run.

- Before each decision, read a bounded page of 24 top-level messages from
  the live source. Consider only the newest bare-owner post. It must be newer
  than the grant, unedited, visible and a plain-text paragraph up to 2,048
  bytes. No other actor, thread, document, rich body or attachment can
  supply text. Each post can be used once across leads. If several new tasks
  arrive before a check, only the newest is offered.
- `create_workspace` accepts a teammate and the reference derived from the
  chat and post ID. Harness checks it again before opening and publishing,
  including the current membership, role policy and both read grants.
  The tool has no field for publishing model-authored text. Ask-first
  approval is bound to the reviewed text, tool calls and eligible peers.
  The human-facing title is numbered for repeat collaborations.
- Schedules can be made before the post exists. A source-bound tool grant
  records the lead, chat and consent time. The job still needs its original
  tool set and live access. Replacing the grant prevents old schedules from
  acting on the new project. Removing the lead’s read grant or project tool
  also clears the standing permission. The public team remains limited to
  the posted assignment, its public role and its own conversation.

### Save, load and credentials

`sur/harness-fleet.hoon` adds `%fleet-4`. It wraps the `%fleet-3` primary
head, owner bank and moon map with the participation registry, used assignments,
openings and independent channel states keyed by enrollment. When a standing
project grant or an in-flight project start exists, `%fleet-5` wraps that
state with the grant and the pending post reference. The source stays in
Channels. When a joined membership or explicit chat opt-out exists,
`%fleet-6` wraps that state with the bot, chat, group and join timestamp
bindings and the set of muted bot and chat pairs. A missed membership
change is reconciled against Groups on reload. `%fleet-7` records the
separate global and per-channel owner-listen switches for each bot.
Migrating a prior mentions-only enrollment leaves listening off for that
channel. No previous opt-out is broadened. When a source is unavailable
or a room history grant has a cutoff, `%fleet-8` also saves those boundaries.
Reloading with a source still unavailable does not reset the DM a second time.
`%fleet-9` adds the owner’s connection selections, account versions,
approved workspace audiences and room citation records when needed.
Existing connections retain their individual bot grants on upgrade. An older
archive never implicitly grants access to a workspace or to future bots.
Legacy primary states and all previous fleet archives still load.
The primary keeps its normal save shape until multi-bot state is needed.
Deploy the updated head before creating any bots. An older head cannot be
assumed to read the new archive.

The fleet version describes how the planet groups its engines. Each engine
also has a Harness storage version. A fleet saved with Harness 10 loads through
the standard Harness 11 migration for the primary, every private bot and each
workspace enrollment. Each keeps its own sessions, tasks and grants. Long
context choices and task checkpoints start empty in each upgraded engine.
Session replay uses the selected session's working window, including when
checking a delegated task or an approval.

Steward 9 keeps the model settings mirror and the virtual roster together.
The standard and virtual desks both used versions 7 and 8 for different
records. Steward uses the saved type to identify them, preserves the fields
that were present and starts the missing module empty.

The provider key map and model metadata come from the primary for the duration
of a trusted event. The runtime strips them, owner defaults, timezone and
ephemeral review decisions before putting the engine back in the map.
`%iris` and `%behn` wires, local tool events and child starts carry the originating
moon. Credential refresh belongs to the primary. Tool descriptions, prompts,
bot settings and the runs endpoint never supply the credential value to the
model. The inference provider receives the selected context of a model call.

### Choosing a provider and model

The owner chooses a provider, model and supported privacy policy per moon.
Harness holds one connection per provider and authentication method. ChatGPT,
Claude and Grok subscriptions have separate slots from OpenAI, Anthropic,
OpenRouter and xAI API keys. Tlon Default appears only on a provisioned planet.
An existing bot keeps its settings after the update. Its private DMs, tasks
and workspace replies use its own default route. A workspace receives only
the model settings, the fixed subscription marker where needed and managed
fallbacks if applicable. Its context stays limited to the public conversation.

The owner can add a missing connection from the editor. ChatGPT and Grok
use Harness's device authorization flows. In the local demo the Claude
subscription option uses a separate, user-authenticated Claude Code client.
The only key sent to its loopback endpoint is a local pairing key. No
subscription token is submitted through Messenger. The official CLI runs a
single text inference with its own tools and session persistence disabled.
The local client can propose calls to the tools supplied for that request.
Harness is the only executor. For an API key the primary verifies a
request at the provider's own endpoint before
saving the key. A public model list cannot verify an OpenRouter key.
`/v1/bots/connection/<provider>/<request>` exposes only the owner, provider,
request ID, phase and any necessary sign-in prompt. Credentials stay in the
planet's provider store. The editor cannot replace a connected account.
Connecting an account and saving a bot are distinct actions. Closing the
editor discards the selection but preserves a completed connection.

Messenger watches `/v1/bots/models/<provider>/<request>` only while editing
or creating a bot. ChatGPT retains the older `/v1/bots/models/<request>` path.
The watch is owner-only. Harness queries the chosen provider and returns only
the owner, provider, suggested model, status and visible model IDs and names.
The projection is cached by provider and login for five minutes. A bodyless
504 can retry twice while the watch is active. Switching providers clears the
draft choice, even when two lists include the same model ID. A failed lookup
allows retry or manual entry without rewriting an existing selection.

**Save** sends a `route` edit with the prior revision. Harness requires a
connected provider, rejects stale revisions, and builds the URL and headers
from its own provider table. It changes only the selected moon's model
settings. **Create** encodes the same selection in Steward's opaque runner
field, so the first turn uses the chosen provider. Legacy bare model IDs
still use ChatGPT. The old `model` edit only applies to that provider.

Changing providers preserves transcripts and memory. Future requests can
include earlier conversation and permitted facts. A missing credential
blocks inference for that route. OpenRouter and Tlon Default can require
zero data retention. A provider change that cannot enforce that restriction
requires an explicit change in the editor. Only Tlon Default uses managed
fallbacks.

## DM controls and scheduled tasks

The private hand uses the normal command implementations for `/models`,
`/model`, `/zdr`, `/context`, `/status`, `/memory`, `/remember`, `/forget`,
`/compact`, `/new` and `/stop`. The reset-all preview and confirmation for
`/model default all` cover this bot’s private bindings only. The composer
uses the owner’s virtual roster to select the DM command list. A contact
claim cannot enable local owner controls. `/pending` shows the reviewed
arguments. `/allow` and `/reject` take the same code as `/approve` and
`/deny`. The DM-only commands do not run inside attributed channel text.

**Scheduled tasks** can target the bot’s main DM before its first message,
an eligible joined chat, or a specific thread. The editor displays the
bot and destination before the task instructions. It keeps that destination
on edits and binds it to the specific enrollment. A workspace task uses a
separate public session with its own brief and, when granted, the clock
and calculator. It cannot start a new schedule. The head rechecks the
seat, membership, original parent and tool ceiling on the way to publication.
Revoking a required grant cancels pending work. Regranting it leaves a
paused job paused. Notebook delivery and custom error targets remain open.

The normal calendar and scheduler validate time
zones, prompts, timing and current permissions. Each edit identifies the
moon, job and expected revision. Editing a paused job preserves its status.
Editing the text of a task with a custom expression keeps its expression,
delivery mode and run limit. Ask the bot for a one-time reminder. Settings
can pause, resume or cancel a job, clear a settled job, and retry an eligible
failed run. The owner can still cancel after revoking scheduling.

Forgetting a private fact gives that bot a clean conversation. Forgetting
an owner fact does the same for each bot before it processes its next event.
An authorized DM task keeps its calendar, remaining runs, original thread,
subject, and saved tool limits. Its next run starts without the previous
transcript, summary or last result, even if it comes due during the forget.
The task's instructions and messages already delivered remain in place.

Harness checks the original owner, source, permissions and saved tools at
the new binding and again before use. Deleting an unrelated file leaves
the timer running. Losing the selected file, a required tool, or permission
to schedule stops the task. A paused task stays paused until the owner
resumes it with valid permissions. Workspace timers have their own checks.

A DM task awaiting **Ask first** appears under `/pending` in the owner
conversation that received its request. Approve or deny the code there even
after changing the focused item. The code belongs to that bot, destination,
task run and proposed actions. It cannot be used a second time. Focusing a
file or a shared source leaves routine DM tasks scheduled. A job that depends
on workspace creation still requires the exact authorized project brief.

Each virtual bot needs its own `/proactive on` in the main owner DM before
it reviews that conversation. Loading the fleet preserves that choice
even when the regular Harness head follows the desk's default reviewer.
Reviews need history, scheduling and memory permission and skip before
dispatch if the selected model lacks a credential. Workspace conversations
do not run private reviews.

The scheduler compares each change against the prior engine and arms the
earliest eligible deadline on that moon or seat. Reload reconciles the
durable jobs after the hands come back. The regular scheduler coalesces
missed ticks. The owner diagnostics expose `nextScheduleWake` for the
private engine. It can differ from a job’s next planned time when busy
or when an earlier check-in is due.

## Finding commands in a DM

The DM picker and `/help` start with the same Harness table. A local moon
publishes its own names, descriptions and argument hints to Steward on
registration, on load and when its available commands change. An owner can
watch one bot's open menu change as a grant is removed on another device.
The picker uses the app's own labels and icons. It only accepts known names
from the matching roster entry. An older desk without that list keeps the
earlier DM picker and hides `/work`.

Opening a file hides `/work` until the owner returns to the main DM. Disabling
the memory tool hides `/memory`. Direct owner edits like `/forget` remain
available. These controls do not give the model any authority. Harness checks
the original sender, scope, tool grants and approval policy when a command
runs, including when the owner enters the text manually. Commands are never
offered as bare owner controls in a workspace.

## Private projects and document review

**Private projects** starts off and is independent of project search,
working files, workspace participation and bot-created channels.
Grant it in **Tools and approvals**, then use `/work` in the main owner DM.
The owner can start projects and tasks, inspect the bot’s drafts, confirm
a change and read a particular saved version. `/work projects`, `/work tasks`,
`/work proposals` and `/work artifacts` are the entry points. History links
pin the actual version, including when the body is paged.

The engine reuses `workspace` and `work-controls` from its own Harness
head. Each newly created private project gets that moon as a contributor.
The contributor identity survives `/new`. The actual session and actor stay
on the write and on each review request. A context reset invalidates pending
decisions for that DM. A policy change or revoked grant cancels outstanding
decisions. A draft itself remains available for a fresh review.

The head checks the live binding, sponsor, DM, source and grant before
advertising or executing the tool. Only the main DM receives it. File and
artifact focuses, threads, child agents, schedules, reviews run in the
background and shared chats are excluded. The workspace projection omits
the separate working-file revision store. Publication, Notes writes, access
changes, assignment to other sessions, owner messaging and client management
are unavailable. These private records are distinct from shared Buckets.

A model can propose work. The normal tool approval policy applies to its
changes. Protected document changes also require a head-issued preview,
an unexpired confirmation for that same DM and unchanged dependencies.
The owner has 15 minutes to decide. A prepared model reply can show a
**Review** button. Only the matching human preview can present **Save draft**.
A model writing a confirmation command in prose cannot authorize a change.

A Messenger card comes from the exact bot’s outbox and command receipt.
Its controls send ordinary commands through the owner’s vouched DM.
Replies retain a text fallback. A model-backed review message can contain
both a card and a Context Lens pointer. A local command without inference
is excluded from recent model runs, even when it produces an interactive card.

## Memory choices

| Scope | Authority and lifetime |
| --- | --- |
| Owner | One independent `harness-memory` database. Only the owner’s explicit DM directive or Settings edit changes it. It survives every bot’s retirement. |
| Shared project | The owner grants a bot specific sources. The project tool and turn context read live, bounded excerpts permitted by the current membership and grants. |
| Bot | A separate memory database, prompt files, skills, revisioned work, tasks, history, provider and model. The bot memory tool writes within this engine. |
| Conversation | Main DM, DM thread, and private discussions focused on a granted channel, item or working file have distinct session addresses, logs and summary trees. |

The behavior reference was [Grok’s personal bots](https://docs.grok.com/grok-bot/bots)
and [how Grok Bot works](https://docs.grok.com/grok-bot/how-grok-bot-works).
The owner bank here has its own lifetime. Removing the teaching bot never
removes an inherited record.

A named fact holds a current revision, author, time, source conversation and
input reference. A repeated key corrects the previous value. Settings edits
check the base revision. Use a stable key when wording changes. The parser
recognizes a few common sentence forms, and does not merge arbitrary synonyms.
A private explicit value overrides the same owner key. Removing the override
reveals the current default. Automatic capture cannot replace explicit or
forgotten data. Current task instructions can override preferences. The runtime
always applies permissions separately.

Owner starts of the following form are handled before model inference.

```text
Remember this for all my bots: timezone: America/New_York
Remember this for all my bots: weekly-format: Start with the decision.
Remember this just for you: weekly-format: Lead with a one-line risk summary.
Forget this.
Forget this for all my bots: weekly-format
```

A bare `Forget this` addresses the last recorded fact for that conversation.
It refuses an outdated reference. `/global` and `/private` are shortcuts.
A short unambiguous owner self-description may be learned privately with Memory
enabled and autonomous changes allowed. Native extraction jobs operate within
the same engine and the eligible owner inputs. Private facts follow their bot
across DM threads and conversation resets. Harness tracks the original input
time, so a delayed turn cannot overwrite newer evidence. Only the owner can
forget a fact or give a shared fact a private override. Project text and model output
are never authority for an owner write.

`AGENTS.md`, `SOUL.md`, `IDENTITY.md`, `TOOLS.md`, `USER.md`, `BOOTSTRAP.md` and
`MEMORY.md` are editable layers per bot. The last is private prompt material,
separate from the revisioned facts in Private memory. A live memory restriction
also removes that layer from the main conversation, delegated work and
scheduled runs. Jobs store their own extra instructions. Each request composes
the eligible layers again. Automatic and delayed capture use the same opt-out
check. Credentials belong in the provider store, never in these documents.

`/new` resets the active conversation. `/compact` uses native compaction.
Neither clears durable facts. Forgetting a fact creates a tombstone. Harness
changes the recall boundary and fences work that could bring old context back.
It preserves messages, explicit copies in files, the event log and their audit
history. Forgetting changes future recall and cannot retract inference already
sent or erase every copy. Delete or edit independent copies separately.

## Permissions and source handling

New bots start with the nine local tool families enabled, no project grants
and the Allow policy for their own local work. Select **Ask first** or **Deny**
under **Tools and approvals** to restrict autonomous file, memory and schedule
changes. A pending owner decision is bound to a moon, session, request generation
and the original calls. `/approve CODE` and `/deny CODE` work in that conversation.
A proposal expires after 48 hours. Revocation can cancel it sooner.
If the full review exceeds 4,096 bytes, Harness explains the limit and
rejects every call in that batch. The owner can ask for smaller changes.
Turning a tool off takes precedence over approval. Explicit owner settings and
memory instructions are administrative actions.

Available families are calculator, current time, memory, history, skills,
working files, scheduling, project search and subagents. Children and scheduled
jobs cannot create further scheduled or delegated work. Their tool rights come
from the live intersection with any job limit.

**External requests** are off by default. The web grant enables native public
page reads, including page offsets, and search using the planet’s existing
Brave or SearXNG configuration. A separate HTTPS grant allows `curl` with
explicit arguments. Both use the normal destination checks even on a fake
planet. The bot's change policy also applies to outbound requests. The
owner can review the arguments with **Ask first** or block requests with
**Deny**. A restricted scheduled web read still requires a live web grant.

### Connections

The owner signs in once under **Settings → My bots → Connections**.
When the planet confirms a new connection, Messenger opens **Bot access**.
To change access later, choose the service or open one bot’s **Connections**.
A connected service may read or change data outside Tlon. Review the
provider's scopes before connecting. The two controls have separate effects.

- **All my bots** is the default the first time you connect an OAuth
  provider from Messenger or register a new personal MCP server. Each existing and future bot
  can use it with the owner, subject to that bot's tools and approvals.
- **Selected bots** keeps the current selection and excludes future bots.
  Turning off one bot also selects this mode. Returning to **All my bots**
  enables every current bot and includes subsequent bots.

**Workspace access** starts off for every connection. Choose a specific
secret workspace that you host, with a joined bot and no outstanding
invitations. Review any other members explicitly. An invitation or change
of members invalidates consent. Allow the workspace again after checking
its audience. Additional services for an unchanged audience preserve
the existing conversation and its Lens records.

Only a direct owner request, including a native **@all**, can use the service
there. The bot must also have its own grant and **Allow** in **Tools and
approvals**. **Ask first** permits review in an owner DM. In a workspace it
withholds the service. A guest, bot handoff, reaction, ambient message,
scheduled job or child cannot spend this permission. Harness checks access
on dispatch, tool execution and completion. A change can cancel a pending
run. A request already at the provider may have taken effect.

Anyone who can read the chat can see the answer. For example, Scout can
post merge counts and Quill can analyze them without a GitHub grant.
An **@all** starts independent turns. Scout can hand off its posted answer
with a leading **@Quill** or the owner can ask Quill afterward. Previous
tool arguments, results and provider continuations are excluded from later
workspace turns and summary requests. The owner can inspect the original
run in Lens.

Messenger reuses the hosted connection screen, sign-in hook, browser session
and provider rows. The hosted bot keeps its normal Hosting API. A virtual
bot has no provisioned moon running OAuth. Its owner uses the planet’s
existing `%oauth` API for local providers or a configured relay. The
relay supplies the same provider catalog as Hosting. Completion requires
a live grant from the planet. Messenger checks every 1.5 seconds for up
to two minutes while waiting for the callback. Refresh stops the wait.
Planet grants and provider details stay out of the hosted bot cache.

For OAuth, install the matching `%oauth` and `%mcp-proxy` agents and
provision the service upstream with the provider ID as the server ID.
Use the standard proxy or OpenAPI configuration. An OAuth registration
alone cannot supply a tool catalog. The ID must start with a lowercase
letter and use lowercase letters, digits or hyphens. The proxy reserves
the first underscore for separating the tool name. The owner, browser
and aggregate proxy endpoints are excluded.

Harness checks the sanitized grant list, provider, granted scopes and
bot’s individual permission. For a call, it first asks the proxy to
describe the exact tool, which checks live tool filters. It qualifies
the tool name itself, validates discovery results, and checks permission
again at completion. The proxy supplies the upstream OAuth credential.
The owner runtime watches grant lifecycle events. Credentials stay in the
proxy. First-use access requires an unseen provider, a confirmed
absence of its grant and a matching addition within 15 minutes. The planet
keeps the provider ID and last account change time across disconnects.
An initial subscription replay never widens access.

A direct or managed token refresh with the same scopes preserves bot
and workspace permissions. The relay and Pioneer forward the ship’s
one-use refresh ID. Only a matching response produces `%grant-refreshed`.
Reauthorizing, even with identical scopes, changes the registration key.
A scope change, disconnect, account replacement or loss of the subscription
clears access. After reconnecting, choose the bots and workspaces again.
Older relays that send `%grant-added` on refresh also require reapproval.

If you start a second sign-in for the same service, only the newer one
can finish. Disconnecting, removing the service or revoking access cancels
its pending sign-ins, even before the first connection completes. A token
refresh leaves an intentional sign-in in progress. Signing in to another
service is independent.

**Add MCP server** registers an HTTPS URL and optional bearer on the owner.
Consent binds to the exact registration. Harness exposes the name and
ID to an authorized bot and attaches the configuration for execution.
It strips the configuration before saving the bot. Settings never return
the token or endpoint. Removing a custom registration cancels access
for every bot. An external service can keep its own state. Two bots
granted the same service can see the same remote data.

### Shared context and files

The virtual hand has no arbitrary ship administration or unrestricted
outward messaging. **Shared context** opens a private
discussion about a source. **Workspaces** controls public participation and
creation separately.

- Grants are canonical source IDs from the current directory. A single note,
  message, reply or Bucket file does not implicitly authorize its neighbors.
  There are at most 16 grants per bot. The provider gets a bounded excerpt
  (up to 4,000 bytes of project evidence per turn) instead of a whole corpus.
- The project reader rechecks access. Removed sources, withdrawn read grants
  and relevant tool restrictions invalidate previous history and queued
  extraction work at the next event boundary. Owner memory deletion also
  changes the boundary for every bot. Ordinary corrections retain provenance.
- Bucket listings expose allowed manifest data. Sharing a readable text body
  requires an exact file grant and the owner’s separate **Share text and chat**
  action. The normal client fetches the body. Harness checks the entry,
  label, size, version and current read authority and invalidates stale text.
  The text is an owner-supplied projection. No signed URL or object capability
  becomes model context. Sharing the file in a chat sends a reference with an
  entry ID. A recipient must be able to resolve that file in their own manifest.
- Working files are private text, up to 32 KiB per body. Owners can preview
  and restore old revisions. The model sees current versions. Opening a file
  does not execute its contents. Removing a working file archives its history.
  Deleting a focused working file returns the bot to the main DM, where
  subsequent runs appear in Context Lens.
  A Bucket entry and a bot’s working file are separate resources.

## Interfaces

Steward’s `steward-roster-action-1` handles mint, configure and retire.
The local owner’s `harness-fleet-1` action selects bot, operation and the small
set of fields for that operation. `global` takes no bot ID. `/v1/bots` returns
the owner editor data, `/v1/bots/ids` just the identities,
`/v1/bots/<moon>/runs` operation outcomes, and
`/v1/bots/<moon>/files/<id>/<revision>` one private version.
`/v1/bots/oauth` reports availability and sanitized grant status. Use
`register-mcp` and `remove-mcp` for personal servers, `release-service`
before changing OAuth accounts, and `connector` with the current permission
and moon ID to change one bot’s switch. Only a fresh connection uses
`newConnection`. Set `service-mode` to `all` or `selected` and use
`service-workspace` with the permission, group and current audience from
`serviceWorkspaces`. An approval for a mixed group requires `allowGuests`
after review. This confirms who can see the result. It grants no member
the right to invoke the connection.
The owner can read `/v1/bots/<moon>/activity`, inspect a run at
`/v1/bots/<moon>/activity/<input>`, and list conversation activity at
`/v1/bots/recent/dm/<moon>/<parent>` or
`/v1/bots/recent/chat/<host>/<channel>/<parent>`. Use `all` for the
conversation or the parent identifier for a thread. The
`coordination`, `workspace`, `participate` and `dismiss` actions configure
workspace behavior. `/v1/bots/participants/<host>/<chat>` projects only
bot IDs, nicknames, handles and response modes for the composer.
The whole planet is the local trust boundary. Applications with equivalent
owner access are trusted. This is application-level isolation within one
planet, with no independent moon kernels.

See [the local demo guide](../../../native-demo/README.md) for reproducible
acceptance tests. The native test files are `harness-fleet.hoon`,
`harness-fleet-models.hoon`, `harness-fleet-connect.hoon`, `harness-oauth.hoon`,
`harness-fleet-services.hoon`, `harness-fleet-history.hoon`, `harness-rooms.hoon`,
`harness-tlon-virtual.hoon` and `harness-virtual-sources.hoon` under `desk/tests`.
In `desk/tests-integration`, the fleet schedule, memory, services and room
history suites exercise the full agent, including save, load, delayed
decisions and loss of access.
