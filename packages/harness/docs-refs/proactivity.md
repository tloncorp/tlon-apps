# Owner proactivity

Owner proactivity is an hourly review of the owner's DM with the bot. Once an
hour the head builds one packet of evidence, runs one turn on it with
read-only tools, and records the decision: at most one message, which it sends
to the owner's DM, and the items it wants to look at again later. The owner
reads the decisions with `/proactive`.

## Commands

All three are accepted only from the owner, in their private conversation:
their Tlon DM with the bot or one of its threads (see
[who sees a fact](context-and-memory.md#who-sees-a-fact)). Anyone else, and
the owner in a channel, gets a refusal and nothing changes.

| Command | Effect |
| --- | --- |
| `/proactive` | Shows whether proactive messages are on, the time zone, the owner's preferences, whether reviewer wording is installed (with its hash), the counts, each hold with what it is, its reason and check time, and the five newest decisions with their message, timing and reason. It also says that the review sees channel posts only in channels and group DMs the bot has joined. |
| `/proactive on` | Turns proactive messages back on. The first check is an hour later. |
| `/proactive off` | Turns them off and clears the stored decisions, the holds, the last reviewed hash, a review in flight and the waiting list. The preferences stay. |

Proactivity is on by default. The desk includes the reviewer and checks
hourly. No review runs without the owner's time zone. `/proactive` then
asks the owner to say where they are in the DM, which the bot saves with its
`set_timezone` tool. That time zone is the owner timezone the head
keeps for `current_time` and schedules (see [capabilities](capabilities.md)):
set from the zone Messenger reports at setup, the owner's `set_timezone` tool,
ACP or hosting, with its daylight-saving rules.

`/forget` of any fact clears the decisions, the holds and the last reviewed
hash, so no decision built on the forgotten fact stays readable. A change of
owner clears the old owner's preferences, decisions, holds, waiting list and
review in flight. The new owner starts with proactivity on, as it is by default. The
reviewer wording, the counts and the task origins stay, since they belong to
the ship and its tasks.

## Owner preferences

The owner's preferences are one text of at most 8,192 bytes, in their words:
what to bring them, what never to raise and when. Only the review reads it.
It is the `preferences` field of every packet, so a change to it is new
evidence and the next check reviews again; no conversation loads it.

The owner tells the bot in their DM, and the bot writes the text with its
administration tool, which among Tlon conversations only the owner's turn in
that DM holds. The tool's
help names the two methods and says to write only when the owner asks. They are
ACP methods, so an authenticated client of the ship can call them too:

- `harness/proactive` returns `{enabled, preferences}`.
- `harness/proactive/configure {preferences}` replaces the text and returns
  the same object; empty text clears it. A value that is not a text, or one
  over the limit, answers error `-32602` and changes nothing. A write made
  while the Tlon hand is unavailable returns `-32603` and preserves the saved
  preferences.

`/proactive` shows the text. What it means is for the reviewer's wording; the
desk enforces none of it, and `/proactive off` is the way to stop every
message.

## Reviewer wording

The desk ships the [reviewer's instructions](../desk/prompts/proactivity.txt)
and reply format as the review's system prompt. The prompt stays out of
ordinary conversations and the `%harness-prompts-1` map. Each decision
records the hash of the text used for that review.

A same-ship agent can override the text with the `%harness-action` poke
`[%proactive-wording body]`. A body over 65,536 bytes gets a nack. Sending
the current desk text restores the default and follows future desk updates.
Sending empty text disables checks, the hourly wake and waiting-post
collection across reloads. If checks have only skipped during setup,
reinstalling the wording after a clear makes the first check due immediately.
After the first review, reinstalling keeps the hourly cadence. The owner's
`/proactive off` choice is separate.

Upgrading from state 11 preserves the owner's setting and any nonempty
custom text. That version stored the same empty value for an untouched
reviewer and one cleared by an operator. Both adopt the desk default.
Operators who need to keep reviews disabled can clear the text again.

## Task origin

When a task is created for an owner message in their private conversation,
through the chat's workspace tool or `/work task-new`, the head records that
message's input ID, time and its first 300 bytes with the task, whether or not
proactivity is on. Any creation or deletion under a task ID first removes the
record kept for that ID, so a task created again under a reused ID has no
origin unless its own creating message gives it one. Tasks created before
this record existed, or from anywhere else, have no origin and stay out of
the packet.

## Waiting list

Harness cannot read the owner's own notifications, so the Tlon hand notes, as
Activity brings them, posts that may be waiting on the owner. Activity carries
every post and reply in the channels and group DMs the bot's ship has joined.
While proactivity is on and the wording is installed, a post from another
ship is noted when it names the
owner's ship or replies to a post the owner wrote, in a channel the owner can
read now or a group DM the owner is in. The note is only where the post is:
its place, its thread, its ID, when it was noted and whether it is a mention
or a reply. It holds no text. Role and everyone mentions, the bot's own
mentions and places the bot has not joined are not noted.

The hand sends each note to the head with the `%harness-action-1` poke
`[%proactive-note note]`, and asks the head whether proactivity is on and has
its wording with the scry `/x/proactive-owner`. The head keeps a note only
while it is on for that owner, at most 50, newest first, for seven days. A note comes off when
the owner next posts in the same thread, or in the same place for a
top-level post, and `/proactive off` or a change of owner empties the list.

When a packet is built, the head reads each noted post's current text through
the hand's scry `/x/proactive-post/<jammed note>`. The hand answers only while
the owner can still read that channel, or is still in that group DM, and the
post is not deleted; the head then leaves the post out of the packet and drops
its note.

## Schedule and skip

While proactivity is on and the wording is installed, the head checks once
an hour on its schedule wake, the
one scheduled work uses, so missed hours collapse into one check. A check
that is due when the desk reloads waits for the wake a reload arms one tick
later, when the Tlon hand has reloaded too. A check
builds the packet in one event and asks for a review unless one of these
holds, each counted as a skip by name:

| Skip | Reason |
| --- | --- |
| `busy` | A review is still running. One still running ten minutes after it began is recorded as a failed decision and cancelled, and no longer holds the next review. |
| `session-in-use` | A conversation from before the upgrade already uses the reserved name `~proactive`. The owner can keep using it, or rename it to let reviews start. |
| `no-timezone` | The owner has no time zone saved. |
| `quiet-hours` | It is before 09:00 or from 21:00 on in the owner's time, the hours OpenClaw's heartbeat keeps. The hours are fixed. |
| `owner-unavailable` | The Tlon hand could not confirm ownership. The check preserves the owner’s preferences and review history and retries on the next hourly wake. |
| `no-dm` | The Tlon hand has no DM with the owner to read, or that DM has no enabled binding to send through. |
| `memory-off` | Memory is off for the owner's DM (`/memory off`). |
| `unchanged` | The packet's hash equals the last accepted review's, no hold is due and that review was under six hours ago. |
| `runner`, `no-provider`, `too-large` | The DM's model is a local runner, has no credential, or the packet does not fit its input budget. |
| `zdr` | The review requires zero data retention, because the defaults, a conversation's own setting or its source do, and the DM's model is not on OpenRouter. While proactivity is on with reviewer wording installed, the review requires zero data retention and the DM's model is not on OpenRouter, `/proactive` adds a line naming what requires it: the default setting, the peer defaults when a peer conversation exists, and up to five conversations whose own setting does, with how to clear each. |

## Review

The review is one turn on the DM's own model and credentials, with the
reviewer wording as its only instruction and the packet as its one user
message. While the model or a tool is working, Harness keeps the temporary
`~proactive` session out of conversation lists and the searchable history. When
the turn ends, Harness records the decision and removes the temporary session.

If the ship defaults require zero data retention, the review inherits that
requirement even when the DM previously saved it as off. The review searches
every conversation, so it also requires zero data retention when any
conversation requires it, by its own setting or its source, read from that
conversation's newest saved settings when the check runs. A conversation that
requires it only through its source is not named by `/proactive`; its source,
or the peer defaults, is. To clear a named conversation, send `/zdr off` there,
or call `harness/session/configure` with only `zdr` for one that cannot be
messaged; the peer defaults are changed in the peer settings. A conversation
that had zero data retention on in a model it chose before the setting moved
apart from the model keeps it on after the upgrade when that model is on
OpenRouter or is Tlon's default. Where the model is on another provider, a
later upgrade turned the setting off once, except in a forked conversation,
which keeps it until it is turned off there. While any conversation requires
it, a ship whose DM model is not on OpenRouter skips its reviews. Harness sends
`provider.zdr: true` and `provider.data_collection: "deny"` on OpenRouter
requests, including the request after a tool returns.

The turn may call tools before it answers, and the model's requests and tool
results go back and forth as in any conversation. Its tools only read, and
they are fixed, whatever the DM or the defaults grant:

| Tool | Use |
| --- | --- |
| `lcm_search`, `lcm_read`, `lcm_expand` | Search and read ordinary retained conversations across the ship, using the scope and event IDs returned by recall. |
| `tlon` | Its reading actions, on the ship's own copy of every DM, group DM and channel it has: `history`, `search_history`, `history_around`, `get_message`, `resolve_citation`, `activity_inbox`, `list_dms`, `list_groups`, `get_group`, `list_channels`, `list_members`, `get_channel_permissions`, `list_contacts`, `get_profile` and `help`. |
| `workspace` | Its reading actions (`tasks`, `task`, `projects`, `project`, `artifacts`, `artifact`, `revisions`, `revision`, `proposals`, `proposal`, `preview`, `audit`, `sessions`, `help`), with the owner's view. |
| `memory` | `search` and `read`, with the reach of the owner's private conversations. |
| `current_time`, `calculate` | As in any conversation. |

`+review-call` in `lib/harness-tools.hoon` is the whole list. Every call is
checked against it when it is dispatched and again when a hand asks whether
the call is still authorized, so a writing action of `tlon`, `workspace` or
`memory`, and every other tool, is answered as refused and nothing runs. The
tools that post workspace cards are not in the request's tool list. The review
has no MCP tool, because an MCP call does not say whether it writes, and no
Clay, skill, code, subagent, peer, schedule or administration tool. Memory
capture excludes the review, including when its context is compacted.

The packet includes both other ships' posts and private owner messages. The
reviewer's research tools only read local sources. Web search and HTTP fetch
are unavailable, including for links supplied by the owner.

An answer is accepted only while proactivity is still on, the wording is the
one the review ran on, the Tlon hand's owner is the one it ran for, and a
packet built again then has the hash the review was built from; otherwise it
is dropped (`dropped` or `changed`) and the next check reviews. After an
accepted answer the head stores the hash of the packet as the next check
would build it. If the owner turns proactivity off, the wording is removed or
replaced, or the owner changes, while a review runs, its answer decides
nothing; a turn still running at the next check is cancelled.

## Packet

The packet is a JSON object. Item IDs are what a decision may cite.

| Field | Contents |
| --- | --- |
| `preferences` | The owner's preferences text, empty when they have set none. |
| `clock` | `utc`, and the owner's `zone`, `local` date and time and `weekday`, with daylight saving; UTC when no owner timezone is set. |
| `dm` | The owner's DM from the ship's own copy, both sides, newest first: its newest 50 top-level messages and the newest five replies in each of their threads. Each has `id` (`dm:<author>/<sent>` for a message, `dm:<parent author>/<parent sent>/<author>/<sent>` for a thread reply), `from` (`owner` or `bot`), `sent` and `text`. Whatever sent a message, an ordinary reply or the `send_dm` tool, it is here. The section's byte cap trims the oldest. |
| `outstanding` | Replies to the DM the head has not yet seen delivered: `id` (`send:<input>`), `text`. |
| `facts` | The facts the owner's DM sees, newest first: `id` (`fact:<name>`), `saved`, `text`. |
| `tasks` | Tasks with an origin that are open, changed since the last accepted review, or cited by a hold, held ones first: `id` (`task:<id>/<origin input>`), `title`, `status`, `outcome`, `updated`, and the `origin` message's `sent` and `text`. No artifact bodies. |
| `waiting` | The waiting list's posts the owner may still read, newest first: `id` (`post:<place>/<thread>/<post>`), `kind` (`mention` or `reply`), `author`, `sent`, `text` (300 bytes). |
| `gone` | Held item IDs this packet no longer has: deleted, answered, older than the DM window, or a task whose ID now has another origin. |
| `review` | The current holds, each with `item`, `what`, `reason` and `check`, and the five newest decisions. Not part of the hash. |

`dm`, `outstanding`, `facts`, `tasks` and `waiting` each have `items` and
`dropped`: each keeps its newest items within a fixed byte cap (24,000, 4,000,
8,000, 12,000 and 12,000 encoded bytes) and counts the rest. No text from
another ship's DM with the bot is included, and channel text only in
`waiting`. The hash covers every field but `clock` and `review`.

## Decision

The turn's final answer must be exactly this JSON object:

```json
{
  "select": { "text": "…", "cites": ["task:…"], "timing": "…" },
  "holds": [
    { "item": "post:…", "what": "…", "reason": "…", "check": "2026-03-12T15:00:00Z" }
  ],
  "reason": "…"
}
```

`select` is `null` or one message to send: `text` (1 to 4,096 bytes), the
packet item IDs it relies on (at least one) and why now (`timing`). `holds`
lists every item to look at again, each with `what` it is in the reviewer's
words (1 to 1,000 bytes), a reason and an RFC 3339 check time; they replace
the stored holds, so the reviewer keeps one by returning it and drops one by
leaving it out. A hold stands on its own: an ID is citable when it is in the
packet sent or on a hold that packet's `review` shows, so a hold whose item
has left the packet, such as an old DM message, can be kept and a selection
may cite it. `reason` explains the review. Any other shape, an ID that is not
citable, a hold without `what`, or a check time in the past or
more than 14 days ahead makes the decision `invalid`, with the reason
`/proactive` shows, and keeps the stored holds. An `invalid` reply is not an
accepted review, so the next check reviews again. The 10 holds with the soonest
check times are kept and the decision says how many were dropped. A turn that
ends without an answer, by a provider failure, a halt or a cancellation, is
recorded as `failed` with its reason. Each decision records the wording's hash; the
head keeps the newest 20.

## Sending

A selected message is posted to the owner's DM as a literal notification, the
path a [literal reminder](scheduling.md#tasks-and-literal-reminders) takes.
The head admits it to the DM's binding in the hand ledger, and the Tlon hand
delivers it once, with the ledger's receipts and retries. No model turn runs,
and its text is never read as a command. It is not journaled in the DM's
conversation: a later turn there sees it only by reading the DM's history.

If the ledger refuses the message, because the binding was disabled or its
queue is full, the decision is recorded as `failed` with the refusal, the
stored holds stay and the next check that has a binding to send through
reviews again.

A review sends at most one message, so the owner gets at most one an hour,
and a review starts only between 09:00 and 21:00 in the owner's time. When
else to stay quiet is for the reviewer's wording, which sees the owner's
preferences and their local time in `clock`. The message is in the next packet's
`outstanding` until it is delivered and in `dm` after that, so the check after
a delivery reviews once more with it in view.

`tests-js/proactivity-conformance.mjs` checks a review that searches before
it decides, and the delivery through native Tlon on two ships.

`tests/fixtures/proactivity/packet.json` and `decision.json` are one sample
packet and one sample decision; `tests/harness-proactivity.hoon` checks that
the desk builds and accepts exactly these.

## Counts and events

The head counts, and `/proactive` shows: owner messages in their private
conversation, how many of them created a task (one message counts once,
however many tasks it created), checks, skips by reason and decisions by
outcome (`selected`, `quiet`, `invalid`, `failed`, `discarded`). A discarded
review counts as work and leaves the owner’s decision history and holds
untouched. `selected` means the message was handed to the DM's binding.
A replayed message is one admission and counts once.

On a ship exporting info-level logs through OTLP, Loki stores the reviewer’s
events under `service_name="/gall/harness"`. A check that exits before
starting a review emits `harness.proactive.skipped` with a bounded `reason`.
A review that runs inference emits `harness.proactive.reviewed`. Its
`trace_id` joins the decision to `harness.run.settled` with
`trigger="proactive"` and to the model and tool spans in Tempo.

The review event carries the `outcome`, `duration_ms`, the `wording` hash, reported
`prompt_tokens` and `completion_tokens` across the review’s model requests,
`tool_calls`, and `cited` evidence kinds (`dm`, `send`, `fact`, `task`,
`post`). Discarded reviews and timeouts report the usage known at settlement.
An outstanding request can consume tokens the provider never reports.
In Loki, `cited` is structured metadata containing a JSON array such as
`["dm"]`. The events omit message text, evidence IDs and session names.

A `selected` review also carries `delivery_trace_id`. Look up that value
as the `trace_id` on `harness.delivery` to see the requested send and its
receipt. The [run health dashboard](development.md#turn-tracing-and-run-health)
shows review outcomes and deliveries of selected messages. Choose a time
range that covers both the selection and its receipt.

## Source

`lib/harness-proactivity.hoon` holds the commands, the packet, the skip rule
and the decision checks; `sur/harness-proactivity.hoon` the state and the
shapes the Tlon hand sends. The head keeps the state in `proactivity` and
answers `/proactive` in `+admit`.
