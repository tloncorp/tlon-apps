# Shared scheduled work

Ask for a follow-up, recurring work, or a reminder through an authorized
[conversation hand](hands.md), such as Tlon. Results return to the same
destination. Open **Settings → Schedules** to inspect or cancel jobs.

`cron_list` shows active and paused schedules by default. The owner can
resume a paused task in Messenger. Use `include_inactive: true` to also
see cancelled and completed work. A one-shot or final run can fail after
the schedule completes. Include inactive schedules to find its `id` and
`lastInput` for `cron_retry`. `cron_remove` cancels a schedule.
`cron_delete` removes a settled schedule from the list.

Active bound conversations receive `schedule_once`, `cron_add`, `cron_list`,
`cron_remove`, and `reminder_add`. Unbound browser conversations, delegated
agents, and scheduled runs cannot enable these through a configuration flag.
On the Tlon hand only the bot's owner schedules: a turn answering anyone else,
trusted ships included, is not offered these tools, and a call from such a turn
is refused. This holds in DMs and channels, for creating, listing, changing and
cancelling. The hand decides: a conversation's hand tool ceiling also limits
scheduling, and the Tlon hand gives the owner no ceiling and keeps scheduling
out of everyone else's.

## Tasks and literal reminders

`schedule_once` takes a future RFC3339 `at` within 10 years, with `Z` or an
explicit UTC offset, and a self-contained `prompt` (1–8,192 UTF-8 bytes).
It runs inference once at that exact time. Include the necessary brief and
authorized sources: the isolated agent does not receive the source transcript.
Use this for one-time work and `cron_add` for recurring work.

Pass the replacement fields in `cron_update.args` as strings. For example,
`"runs": "1"` limits a recurring task to one run. A type error names the
field and leaves the schedule unchanged.

`cron_add` requires `schedule`, `timezone`, and `prompt` (1–8,192 UTF-8 bytes).
`runs` is optional: a decimal string for a count from 1 to 1,000,000, after
which the job completes. The ceiling only keeps the count exact in listings,
which give it as a JSON number; it does not limit recurring work. Without
`runs` the job repeats until it is cancelled. `timezone` accepts an IANA
timezone name (such as `America/Los_Angeles`, evaluated with daylight-saving
transitions), `UTC`, or a fixed offset `+HH:MM` / `-HH:MM` (which does not
follow daylight saving). When `timezone` is omitted in the owner's private
conversation (their DM, local ACP/poke, or a single-actor hand bound to the
owner's ship) and the owner timezone is configured, Harness defaults it to the
owner's IANA zone. Shared channels and other people's conversations never
inherit or echo the owner's timezone, whoever speaks: supply `timezone`
explicitly there (for example `UTC`). Five-field expressions support wildcards,
steps, ranges and lists. Weekdays are Sunday=0 through Saturday=6; restricted
day-of-month and weekday fields use OR semantics. The next occurrence must be
within the bounded four-year search horizon. On daylight-saving transitions, a
skipped spring-forward wall time runs at the transition instant and a repeated
fall-back wall time runs once on its first occurrence. Fixed offsets written
`+HH:MM` or `-HH:MM` support up to 14 hours; `+00:00` is accepted and runs as
`UTC`; `-00:00`, `Z`, `+5`, and `UTC+05:00` are rejected. Invalid or impossible
expressions and unknown timezones are rejected.

The desk's IANA timezone table (`desk/lib/harness-timezone.hoon`) is compiled
from IANA tzdata release `2026e`. A running bot keeps its desk's rules until a
new desk ships; maintainers refresh the table by running
`python3 packages/harness/scripts/gen-timezone-table.py` on a machine with
current `tzdata` and shipping the updated desk.

`reminder_add` takes literal `text` (1–4,096 UTF-8 bytes) and a future RFC3339
`at` within 10 years, and optionally the conversation's own `destination`; a
reminder is delivered only to the conversation that set it. An explicit
offset or `Z` is required; unknown `-00:00` is rejected. Ask for the intended
offset rather than guessing. When due, the head admits a literal notification
and publication without inference or command parsing. `/cancel` in its text
remains text. Provider availability and credits are not needed at delivery time.

`cron_add` and `schedule_once` take an optional `deliveryMode`. `announce`,
the default, posts each run's final message; `none` makes a task that runs
without posting it. Any other value is refused. A literal reminder's text is
its only output, so a reminder refuses `none`, whoever asks. Listings give each
row's `deliveryMode`; a row's `delivery` is still the status of its last run's
publication.

New recurring prompts default to `contextMode: "isolated"`. Each occurrence
starts a fresh model transcript in the same run session. A per-task checkpoint
supplies the start time of the last successful run and the first 4 KiB of the latest
non-silent result, marked as data. This records execution, so check the
delivery receipt before assuming a recipient saw the result. A quiet success
advances the time and keeps the result. Failures, truncated responses and cancellations leave
both untouched. A retry resumes the failed run with its tool results.
The journal and receipts remain available for inspection.

Set `contextMode: "continuous"` at creation for work that needs the previous
transcript. Connected runners require continuous context to verify their
saved history. They default to continuous and reject explicit isolation.
If an isolated job later switches to a connected runner, it pauses before
the next run without spending a run. Existing schedules stay continuous.
Schedule JSON lists the mode without exposing the checkpoint.

Edits that keep a prompt recurring preserve its mode and checkpoint.
Converting it to a one-time prompt drops the checkpoint and keeps the run
transcript. Converting a one-time prompt to recurring starts with the same
default as a new job, isolated unless its run uses a connected runner.
One-time prompts and literal reminders have a null `contextMode`.

Scheduled agents receive the source configuration and permitted tools, not its
transcript or document membership. A source conversation that uses the default
model gives its schedule the default in force when each run starts; one with a
model of its own gives the schedule that model. They can inherit Workspace to update tasks,
but cannot create schedules, run subagents, or administer
Harness. A schedule made in a Tlon conversation does not get Workspace, Clay,
skill authoring or Peers, which that conversation's turns are not offered; one
that saved them keeps them. Editing their configuration cannot expand these
permissions. The head
checks source permissions before admitting work and dispatching tools, including
Tlon's actor and conversation checks.

Disabling or replacing a source binding pauses affected jobs. So does removing
a tool that the source held when the job was created; giving the source more
tools does not. Leaving those four families out of a Tlon conversation's
turns does not count as removing them from a schedule that saved them. A Tlon
job whose actor is not the bot's owner is paused,
including after an ownership change. Re-enabling the source does not resume them;
the owner turns one back on with an edit that sets `enabled` (below), which
checks the source again. When the Tlon hand has retired the job's source
binding, as turning the bot off and on does, that edit moves the job to its
conversation's current binding; the old binding and its publications stay
retired. Stopping the Tlon adapter pauses nothing: its jobs wait,
and a job that came due meanwhile runs once when it's back. Hand workers
authenticate actors and deliver results.

## Timing, delivery and retention

One head-owned Behn wake follows the earliest outstanding schedule deadline.
A reload checks no schedule itself: with a schedule active, it sets that wake
a tick later, so the check runs after every agent on the desk has loaded and
no schedule asks a hand still on its previous code for authority. Downtime
coalesces to one run, never a missed-run backlog. A limited job's count advances
in the same Gall transaction as ledger admission. If the hand ledger refuses
admission at capacity, the run is not recorded and the schedule stays active
to retry on the next wake, leaving it editable, deletable, and clearable after
cancellation. Pending execution or pending,
claimed or uncertain publication blocks another run of that schedule.

The head rechecks schedules when a deadline arrives or a relevant input
changes. These inputs include source conversations, hand bindings,
tool settings and peer grants. Near a deadline, a receipt that clears a busy
run can release the next one immediately. Ordinary replies in other
conversations leave the timer alone. Scheduled work still checks current
authority before admission, tool use and delivery.

A run of a task that posts (`announce`) sends its final message to the
conversation that created the job. To post elsewhere, the run uses the ship-wide `tlon` tool, which it has when the creating
conversation's grants include `tlon`. An owner DM has it; other conversations take
their grants from Settings → Defaults when they are created.

A task whose `deliveryMode` is `none` posts no reply. Its run conversation is
told so when the task is created: its final message is posted nowhere, it does
the work with its tools, and what the brief says to post or send it posts with
a tool. A run of it that ends with a reply is settled as completed with no
outbox record, as a silent turn is, so the reply stays in the run's
conversation. A failed run still posts its failure notice to the task's
conversation and can be retried; a retry that succeeds posts nothing. A
cancelled run is posted as any other. The next run, the count and completion
advance when a run is admitted, whatever its outcome.

An edit cannot change a task's delivery mode. `deliveryMode` in an edit's
`args` is accepted when it is left out or equals the task's, so timing and
prompt edits work on a silent task; any other value is refused with `A
schedule's delivery mode cannot change; delete it and create a new one`.

A prompt the configured owner schedules in a DM, channel or thread can open
Kernel browser sessions and use an existing website sign-in through its
saved browser MCP route.
Existing jobs can use a saved ship proxy grant or a saved direct
`kernel-browser` grant. Retrying a failed run preserves its browser access
while the source conversation, owner and route remain authorized.
Secure entry, saved-login approval, payments and browser sharing require
an interactive owner turn. Cards always go to the owner privately.

A run with nothing to deliver stays quiet. A scheduled prompt's turn may end
`silent`: each request for it ends its instructions with a paragraph saying
that when the brief says to stay silent, or the condition it checks is not met,
the model answers exactly `NO_REPLY`. The head adds the paragraph at dispatch,
so a schedule made before it existed gets it on its next run, and it is not
kept in the run's configuration. A silent turn posts nothing: the head
settles the run as completed with no outbox record, so no worker has anything
to claim and the schedule is free for its next run. A listing gives that run
`execution` `completed` and `delivery` `null`; its run report has status
`no_reply` with no reply and no error, and the owner inbox shows it as
finished. That completed observation with no outbox record is what marks a
run silent, so its report reads the same after its schedule is cleared, and
the Tlon hand's Context Lens record for it is final.

A turn is silent when its reply says nothing, by the rule the Tlon hand uses
for a [channel message heard without a mention](tlon.md): empty or whitespace,
or only the token `NO_REPLY` in any letter case, with ASCII punctuation at
either end allowed. In a task that posts, a reply with any other text, such
as `Sure. NO_REPLY`, is posted as written. The answer must also have ended on
its own. An answer with no text that stopped cleanly counts on every provider route, including the two
that report it as a failed request: the Chat Completions streaming route, and
the Anthropic route for an `end_turn` with no text and no tool call. That
failed request settles the run silent at once; it does not move to a fallback
model. An answer
cut off at its output limit before any text is not silent, and neither is a
refusal, which is a failed request on every route. Those, every other failure,
a cancellation and a literal reminder are still posted. A turn on a channel message heard without a
mention settles silent the same way, and a failure on it is not posted
either ([tlon.md](tlon.md)). Everywhere else the same answer is handled as before.

Results enter the hand's outbox. Check delivery separately from execution;
uncertain sends are not retried automatically. See [hand receipts](hands.md#claims-and-receipts).

Listings give `remaining` as the runs a job has left, or `null` for a job with
no limit. An edit replaces the count: `args` without `runs` removes the limit,
except in an edit that sets `enabled`, which keeps a recurring job's count
unless it gives `runs`.

An edit (`harness/cron/edit`, or `%edit` on `%harness-cron`) may move a job's
next run anywhere, as an owner's retime may mean to. With `keepNext: true` in
its `args`, the edit must keep the job's pending run at its local date and
time: the head reads the job's current next run as a wall-clock date and time
on its current timezone, reads that wall time in the replacement's timezone (a
time a clock change skips is the change, one it repeats the first, as for any
run), and refuses the edit with `The next run would not keep its local date
and time; edit again later` unless the replacement's next run is that instant.
An earlier next run would run a slot the job already ran, a later one skip the
pending run. The check is made when the edit applies, where the next run is
computed. A `keepNext` that is not a boolean is refused with `keepNext must be
true or false`; the head does not store it.

### Pausing and turning a job back on

`harness/cron/pause` (`%pause` on `%harness-cron`) stops an active job as an
authority change does: the job becomes `paused`, its run binding is disabled,
a run in flight is cancelled and its run conversation loses its tools. It
keeps its schedule, prompt, destination, count, run conversation and history.
Pausing a job that is not active changes nothing and answers with its row as
it is. Without `enabled` in its `args`, an edit applies only to an active or
completed job and leaves it active, as above. With `enabled`, which must be
`true` or `false` (refused with `enabled must be true or false`):

- `{"enabled":true}` alone turns a paused or cancelled job back on as it is,
  at its next time from now. A recurring job does not run for the times it
  was off; a one-time job runs at its time if that is still ahead.
- `enabled: true` with timing and content replaces the job, as an edit does,
  and turns it on.
- `enabled: false` with timing and content replaces the job and leaves it
  paused, stopped as a pause stops it.

Such an edit keeps a recurring job's count unless it gives `runs`, a
one-time job made recurring has no limit unless it gives `runs`, and a new
time for a one-time job is its one run. The head checks it in this order and
changes nothing when a check fails:

1. The id is known and the revision is current. Otherwise:
   `Unknown schedule ID`, or
   `Schedule changed; list schedules again before editing`.
2. `enabled`, `deliveryMode`, `keepNext` and the replacement are valid, with
   the messages of an edit.
3. The adapter of a Tlon job is running. Otherwise:
   `The adapter is stopped; authority is unknown. Try again when it is running`.
4. The source may schedule. Otherwise:
   `This conversation is not permitted to schedule`.
5. The source is live and every grant the job saved is still available.
   Otherwise:
   `Source authority or a saved tool grant is no longer available`.
   For an activation of a Tlon job whose saved source binding is no longer
   live, the head first asks the Tlon hand for the current route of the
   job's source conversation and checks it without writing anything: the
   route's binding is enabled in the ledger, names the job's conversation,
   hand and address (a thread's included) and admits its actor, and the
   hand's actor is the job's and the bot's configured owner. Steps 4 and 5
   are then judged on that binding, and the refusals are:
   `This task's actor is no longer the bot's owner`;
   `The original source conversation no longer exists; recreate this task`
   when the conversation's identity or source session is gone or the route
   does not match;
   `The source conversation must be opened first; use harness/tlon/schedule-destination with its saved address and open:true, wait for ready:true, then retry`
   when it has no ready route, or the hand's own reason it cannot be
   opened; and
   `The source conversation no longer has every tool saved by this task`.
   Only the job's source binding moves, in the same commit as the
   activation: its creation fingerprint, so a replayed creation still
   answers the same job, its run conversation, tools, last run and count
   are kept, and its tools are not widened to what the source has now.
6. The run conversation and run binding still exist; deleting the run
   conversation cancels the job for good. Otherwise:
   `The run conversation or binding no longer exists; create the task again`.
7. No work or delivery is pending. Otherwise:
   `Work or delivery is still pending; resume after it settles`, or
   `edit after it settles` for `enabled: false`.

An activation also needs runs left
(`No future run: the run limit is exhausted`), a paused or cancelled job when
it changes nothing else
(`Only paused or cancelled schedules can be resumed`), and a next run
(`No future run exists; provide a new future time or schedule`). It enables
the run binding again and gives the run conversation the tools creation gave
it, from the grants the job saved. Timers, subagents and memory work the
pause ended stay ended.

The head retains up to 64 schedule records across all hands. Cancel stops future
work but cannot retract dispatched effects. Pause stops it the same way.
Either one abandons the run's output that no hand has claimed, a cancelled
run's notice included, since no hand can claim it from a disabled binding; a
claimed or uncertain send keeps its state and keeps the job from resuming
until it settles. Clear is allowed only for completed
or cancelled jobs whose work is settled. An unfired cancellation's unused run
budget does not prevent clearing. Run conversations, observations and delivery
receipts remain; clearing disables the run binding and strips its tool grants.

The head's one schedule wake also carries owner proactivity's hourly check
while it is on and has its wording; see [owner proactivity](proactivity.md).
A run or hourly check on a subscription login that is about to expire renews
the login before its first request; see
[provider authentication](acp.md#provider-authentication).

## Importing the OpenClaw owner timezone

If the moon has `tlon-owner-timezone.json` in its OpenClaw state directory,
copy that file before stopping OpenClaw. Skip this step if the file is absent.
The file records the owner's choice. A hosting default or a single task's
timezone can differ from it.

Run the import on the same moon during cutover, before importing schedules.
Use the moon's URL and its authenticated Netscape cookie file.

```sh
cd packages/harness
SHIP_URL=https://moon.example SHIP_COOKIE=/path/to/cookie.txt \
  node acp/import-openclaw-timezone.mjs --from tlon-owner-timezone.json --dry-run
```

Check the proposed zone and repeat without `--dry-run` to apply it.
The importer keeps any existing Harness zone and only writes an empty
setting at the revision it reads. A conflict or rejected zone exits nonzero.
Review the moon's setting before retrying. Run this once during cutover.
A later run can fill a setting the owner has since cleared. Each schedule
retains its own timezone.

## Importing OpenClaw scheduled tasks

When Harness replaces an OpenClaw bot on the same moon,
`acp/import-openclaw-schedules.mjs` makes Harness schedules of the bot's
OpenClaw scheduled tasks once. It reads the file that
`openclaw cron list --json --all` prints in the bot's container, and never
contacts OpenClaw. Like the
[memory import](context-and-memory.md#importing-an-openclaw-memorymd), it needs
the moon's URL and a Netscape cookie file holding the moon's `urbauth-` cookie.
`--owner` names the bot's owner: every schedule is made as the owner, and the
script imports nothing unless the Tlon hand is enabled with that owner.

```sh
cd packages/harness
SHIP_URL=https://moon.example SHIP_COOKIE=/path/to/cookie.txt \
  node acp/import-openclaw-schedules.mjs --from export.json --owner '~sampel-palnet' --dry-run
```

On a moon, in this order:

1. Save the export while OpenClaw still runs. If the bot has credit holds,
   copy `tlon-cron-budget-holds.json` from its state directory beside the export.
   Keep both files until every job is accounted for. Steward shows only the
   Harness schedules once the hand publishes them.
2. Stop OpenClaw, so that the two runtimes never both run a task.
3. Start Harness with the owner set. The importer can open the owner's DM
   and channels the bot may post in, even before the first message, and a
   thread in either while the thread's first message is on the bot's ship.
4. Run with `--dry-run`, which creates nothing, and read what it prints.
5. Run again without it.

The script sets each destination up through the Tlon hand's
`harness/tlon/schedule-destination`, given the owner, an address and `open`.
The address is a DM or channel as a binding names it (`dm/~owner`,
`chat/~host/name`, `heap/…`, `diary/…`) or a thread in one:
`dm/~owner/~author/~da`, where `~author` wrote the thread's first message and
`~da` is when it was sent, or `chat/~host/name/~da` for the post that starts
it. The hand answers with the binding a schedule there runs in and whether it
is ready, or with `refuse` and the reason, and opens the conversation only
when `open` is true. Before either, a thread's first message must be on the
bot's ship and not deleted: a channel post that %channels holds, or a DM
message %chat holds under the id in the address. Otherwise the answer is
`the first message of that thread is not in chat/~host/name; it may have been
deleted` (`in the DM with ~owner` for a DM) and nothing is opened.

When a task has a `delivery.failureDestination`, the script also uses
`harness/tlon/schedule-failure`. Called with `{owner}` alone it returns the map
of schedule ids to saved failure destinations; with `{owner, address, check:
true}` it validates the destination without writing; with `{owner, id,
address}` (or `address: null` to clear) it saves or removes the failure
destination on the Tlon hand. During import, the script sets it before
`harness/cron/add`, rolls it back if `harness/cron/add` fails, and re-applies
it once `harness/cron/add` succeeds so a concurrent schedule-events update
cannot prune it in the gap.

Each task is mapped this way:

- A cron task becomes a recurring prompt with no run count, so it runs until
  it is cancelled, as it did in OpenClaw. Its timezone is the zone's name,
  such as `America/New_York`, so it follows the zone's daylight-saving
  changes. A `tz` that is itself an offset is sent as that fixed offset, and
  a zero offset as `UTC`. A cron task with no `tz` is refused, because it ran
  in the OpenClaw host's zone, which the export does not record; so is a zone
  name the script's runtime does not know. The ship reads a name from its own
  zone table, which no read exposes, so a dry run cannot tell whether the
  ship knows the zone. When the ship refuses a create, the task's line keeps
  the ship's message and adds "(the ship may not know the zone <name>)".
- A one-time (`at`) task becomes a one-time prompt at the same instant, in UTC.
  One whose time has passed, or is more than ten years away, is refused.
- A delivery `to` naming the owner's ship (`~ship`, `dm/~ship`, `dm:~ship`,
  with or without `tlon:`) posts to the owner's DM; a nest such as
  `chat/~host/name`, `heap/…`, `diary/…` or `notes/…`, with or without `tlon:`,
  `group:` or `room:`, posts to that channel or creates a note in that notebook.
  Before opening a channel or notebook, the hand checks that it exists on the
  bot's ship and that the bot is allowed to write there.
- A `delivery.failureDestination` naming the owner's DM or a `chat`, `heap` or
  `diary` channel is carried and receives failed or cancelled run notices
  instead of the main destination. A failure destination cannot be a notes
  notebook, another ship's DM, a webhook or another transport.
- A task with a `threadId` posts into that thread (notebooks have no threads):
  to the bot's conversation there, or, where there is none yet, to one the
  script opens, as for a DM or channel. A channel thread's address names no
  author, so the one in the export's `threadId` is dropped. A DM `threadId`
  without an author is read as a message the DM's other ship wrote, which is
  how OpenClaw sends a reply to it. Every task for a thread, conversation or
  not, is checked as above before anything is created, in the preview, the
  dry run and the import. A thread whose first message is not on the bot's
  ship is refused with the hand's reason and
  `--threads-to-parent posts to its DM or channel instead`.
- To replace a missing thread, choose a post in the same conversation and
  pass `--thread-map threads.json` on every run. The file maps each affected
  job ID to its exact exported `threadId` and the new post ID, for example
  `{"job-id":{"from":"170141184507774836402186419052111462400","to":"170141184507774836420633163125821014016"}}`.
  Use `~author/id` to identify a DM post by its author. The importer checks
  the replacement on the ship and leaves other jobs alone. It never creates
  the post. Choose either a map or `--threads-to-parent`.
- `--threads-to-parent` posts a thread's task to its DM or channel instead,
  unless the bot already has a conversation in that thread whose first
  message is still there. A thread refused for another reason, such as
  replies being off, stays refused.
- A rerun compares the thread an existing schedule names by its parent's
  time, not as text, since kernels print a date differently
  (`~2026.1.5` or `~2026.01.05`).
- A task whose delivery is off (`mode: none`) becomes a schedule with
  `deliveryMode` `none`, which runs without posting, in the owner's DM, where
  its failures post unless `failureDestination` is set. Its `to` and `threadId` are not used. Its line shows
  `(delivery none)` after the destination and notes that it runs without
  posting. A desk from before delivery modes would ignore the mode and post
  every run, so the script checks the desk before it opens a conversation for
  or creates such a task: unless the desk's `initialize` lists `silent` among
  `_meta["harness/cron"]` capabilities, the task is refused with `this desk
  cannot run a task without posting; update Harness first`, and the rest are
  imported.

These are refused, with the reason:

- a task that is not an agent turn (a system event, command, script or
  heartbeat), one with a trigger script, which would run every time, and one
  on an interval (`every`) or another schedule kind. A system event with
  delivery off is refused as `a reminder that posts nowhere does nothing`;
- a task whose prompt OpenClaw treats as untrusted outside content: one in a
  hook session (`session:hook:…`), one whose payload has an
  `externalContentSource`, and one that sets `allowUnsafeExternalContent`.
  Harness would run that text as the owner's own instruction;
- an empty prompt or one over 8,192 bytes;
- a tool list that held the task to fewer tools than its conversation may
  give it, since a schedule runs with its conversation's tools. A task with
  no `toolsAllow`, or with `["*"]`, is imported; so is one with OpenClaw's
  default list (`toolsAllowIsDefault` and at least one tool), with a note
  giving the list's size. Any other list, an empty one included whatever its
  marker, requires either `--limit-tools` or `--widen-tools`. The latter
  grants the conversation's tools and emits a warning for each task;
- no destination in the export: no `delivery`, or an `announce` delivery
  with no `to`, for which OpenClaw chose its last conversation.
  `--none-to-owner-dm` posts these to the owner's DM;
- another ship's DM, a webhook or another transport (or a notes notebook as a
  `failureDestination`);
- a task past the head's 64 schedule records, counting those already held.

Pass `--limit-tools` to import tasks with explicit tool lists. Review
unmapped names in the dry run. These jobs start active. The importer
requires the `tool-limit` capability and verifies the saved limit. An empty
list permits no tool calls. If the source conversation loses authority or
the Tlon adapter stops mid-turn, a limited run offers and executes no
tools until its source is available and authorized again.
Omitting or changing the limit on a rerun reports a conflict and leaves
the job alone.

| OpenClaw tools required together | Harness tools |
| --- | --- |
| `tlon` | `tlon` |
| `web_search`, `web_fetch` | `web_search`, `http_fetch` |
| `memory_search`, `memory_get` | `memory` search and read |
| `lcm_grep` | `lcm_search` |
| `lcm_expand` | `lcm_expand` |
| `sessions_history` | `lcm_read` |

Review each prompt before importing. Harness recall covers accessible
Harness evidence. It does not import named sessions or OpenClaw files.
A missing Tlon or web grant in the source conversation prevents creation.
An imported task that keeps `tlon` can use `account=owner` for supported
Harness actions, even if OpenClaw ran that task's commands as the bot.

Harness starts enabled jobs and confirmed credit-held jobs at their next
scheduled occurrence. It ignores OpenClaw's credit limit. To distinguish a
credit hold from a manual pause, the importer looks for
`tlon-cron-budget-holds.json` beside the export. Use `--budget-holds PATH`
to supply a different location. If any hold ID is missing from the export,
both preview and import stop before creating schedules. Run
`openclaw cron list --json --all` again and check that the hold file and
export come from the same snapshot.

The job ID, marked description and recorded revision must match the
disabled cron job in the export. A missing or stale record leaves the
disabled job out of Harness. A label alone cannot confirm a hold because
an owner can disable a held job without changing the label.

Review the dry run before importing. A rerun respects jobs paused in Harness.
OpenClaw's heartbeat, memory-dreaming and skill-review jobs are excluded.

A model, stagger, pacing,
failure alert, a session other than `isolated`, a wake mode other than `now`,
`deleteAfterRun` and a sending account other than `default` are not carried;
the script names each on the task's line. The
model, fallback models, thinking level, timeout and light-context settings
are dropped too: the conversation's own settings run the schedule. Only the
model is named on the line. A scheduled run gets no transcript, whatever
session the task used.

`--runs N`, a whole number from 1 to 1,000,000, gives every recurring task a
count of N runs instead, after which it stops. A desk with optional run
counts accepts any N up to 1,000,000; a desk from before them accepts only 1
to 100, its own ceiling, and refuses a recurring schedule without one, with
its general validation message. It also takes only `UTC` or a fixed offset as
a timezone. For a task in `UTC` or at a fixed offset, the script then adds
"if this desk predates optional run counts, rerun with --runs 100" to the
task's line, and a rerun with `--runs 100` imports those tasks. A task in a
named zone needs a desk that knows named zones, so its line says "this desk
may predate named zones: update Harness before importing it" instead. Nothing
is retried on its own, and a named zone is never sent as an offset instead.

For each new cron task the script prints "runs until cancelled", or with
`--runs` the date of its last run, worked out from the expression and the
zone. For a named zone it follows the head's rule for daylight-saving
changes, but from the runtime's time zone data rather than the head's own
table, so it is the script's best account, not a guarantee. When the
four-year search runs out first, it prints the last run it
finds, and a date more than a hundred years away is not worked out: the line
says it runs for more than a hundred years. For an expression outside the
grammar above it says so; the head decides whether to accept it. For a
schedule Harness already holds, the line comes from the schedule's next run
and the runs it has left, or says it runs until cancelled when it has no
count; a stopped schedule with no count shows only its state. A schedule that
ends within 30 days is marked, so the operator can tell the owner.

The schedule id is derived from the OpenClaw task's id, so a rerun finds the
schedules an earlier run made in the ship's listing, and sends no create for
them: the head keeps a schedule's first create and refuses a different one
under the same id. The script compares the listed schedule's timing, prompt,
conversation, kind and delivery mode with the task, a row with no mode
counting as `announce`: the same is reported as already there, and a schedule
edited in Harness since the import as existing but different, left as it is.
A rerun without `--runs` over a task an earlier import made with a count,
unchanged since, reports it as existing with a run limit and leaves it as it
is; that is not a failure. With `--runs N`, a schedule that
has no count or more than N runs left differs from the task, since an edit
in Harness gave it that; fewer runs left are runs already used.

A cron task imported before the script sent zone names holds the offset its
zone had on the day of the import. A rerun reports such a schedule, one that
differs from its task only in holding one of the offsets its zone has during
the year, as "exists at the fixed offset -05:00; --rezone moves it to
America/New_York", changes nothing, and does not fail. The script cannot tell
it from a schedule the owner edited to that offset, so the move is asked for:
with `--rezone`, it edits each active one to the named zone, keeping its id,
run conversation, destination, grants and runs left, and prints "moved to
<zone>" with the next run. Only an active schedule is moved, since an edit
would make a completed one active again: without `--rezone`, the line of a
completed, cancelled or paused one says "it is <state>, so --rezone would not
move it", and with it, that it holds the offset and why it was not moved. A
dry run with `--rezone` prints "would move to <zone>" and changes nothing.

A move keeps the schedule's pending run at its local date and time: the
zone's next run must be that wall time read in the zone. Between the zone's
run time and the offset's it is not. For a 09:00 schedule at `-05:00` while
New York is at `-04:00`, between 13:00Z and 14:00Z the zone's next run is the
next day's, which would skip today's; for one at `+11:00` while Sydney is at
`+10:00`, between its 22:00Z run and 23:00Z Sydney's next 09:00 is the one it
has just run. Then the script sends no edit, in a dry run or a real one, and
prints "holds the fixed offset -05:00; not moved because its next run would
not keep its local date and time; run again after <time>", with the zone's
next run when that comes first and otherwise the schedule's; that is not a
failure. Its edit sends `keepNext: true`, so the head checks the same at the
moment it applies the edit. A head from before `keepNext` would ignore the
key, and there only the script's check applies. A move the head refuses,
because the schedule changed since it was listed, a run or delivery is
pending, its next run would not keep its local date and time, or its
authority is gone, is reported with the head's message.

The script prints one line per task, with its label, schedule, destination,
outcome and notes, then totals. It prints no prompt. It exits non-zero when a
create or a move fails, a schedule differs from its task, or the ship is not
set up for the owner, and zero otherwise, refusals and schedules left at a
fixed offset included. A malformed export is
reported by position only, without its text.

## Native and ACP API

Owner-authenticated ACP clients use:

| Method | Parameters | Result |
| --- | --- | --- |
| `harness/cron` | optional `binding` | Schedule rows, optionally scoped to a source binding |
| `harness/cron/add` | `id`, `binding`, `actor`, `kind`, `args` | Created schedule row |
| `harness/cron/cancel` | `id` | Updated schedule rows |
| `harness/cron/pause` | `id` | The schedule's row |
| `harness/cron/clear` | `id` | Remaining schedule rows |

`id` is a canonical native `@uv` string, such as `0v1`; use a fresh id for new
work. Repeating a create with the same id and payload returns the existing job;
a conflicting payload is rejected. `kind` is `prompt` or `reminder`, and `args`
contains that tool's fields, `deliveryMode` included. `initialize` advertises
`_meta["harness/cron"]` version 1 with capabilities `prompt`, `reminder`,
`silent`, `tool-limit` and `context-mode`. The `silent` capability enables
`deliveryMode`. The `context-mode` capability enables `args.contextMode`
for recurring prompts and indicates that they default to isolated runs.
With `tool-limit`, `args.toolLimit` restricts what the job can call when it runs.
On a Tlon binding, the `actor` must be the bot's owner. The source binding
supplies the hand, destination and source session. Callers cannot replace
these through the job arguments.

Native applications watch `/crons/[request-id]` on `%harness`, then poke mark
`%harness-cron` with `request:harness-cron`. A `%noun` fact returns
`(each json @t)`. The mark also accepts JSON `{id, action}`, with action keys
`add`, `list`, `cancel`, `pause`, or `clear`. The read-only `/cron/json` scry projects
the same rows. These are same-ship/owner APIs, like the existing hand boundary.
Model tools additionally require an exact outstanding request and source input;
listing and cancellation cannot expose another source binding's schedules.

To follow changes instead of polling, a same-ship agent watches
`/v2/schedule-events` on `%harness`. Each fact has mark `%harness-schedules-2`
(`mar/harness/schedules-2.hoon`) and holds the whole schedule set, typed
`schedules:harness-cron`, a `(map @uv schedule)`. A new subscriber first
receives one such fact, empty when there are none; that fact goes to it only.
After any event that changes a schedule (create, edit, cancel, pause,
activation, delete, clear, retry, a pause after an authority change, or a
run's admission advancing
`next`, `remaining` and `last`), every subscriber receives one fact with the
new full set. An event that leaves every schedule unchanged gives none. Each
fact is a complete snapshot rather than a delta, so a subscriber replaces its
copy with each one; the store holds at most 64 schedules, which bounds how
many rows a snapshot carries. When the subscription is kicked, the subscriber
watches the path again and replaces its copy from the fresh snapshot that
watch gives. The map holds stored schedule fields only; the row fields that
`/cron/json` derives from hand state, such as `execution` and `delivery`, are
not part of it. A change to the fact's shape comes as a new mark on a new
path version. The earlier `/v1/schedule-events`, whose schedules had no
delivery mode, is no longer served: a load of `%harness` kicks its
subscribers, and a watch on it is refused. Foreign ships cannot watch the
path.

The JavaScript `HandClient` wraps these as `schedule(binding, options)`,
`schedules(binding)`, `cancelSchedule(id)`, and `clearSchedule(id)`.

## Tlon Messenger's Scheduled Tasks

The Tlon hand mirrors the owner's Tlon schedules into Steward for Messenger's
Scheduled Tasks screen and applies the owner's edits there through the API
above; [the Tlon hand](tlon.md#scheduled-tasks-in-tlon-messenger) describes the
mapping and each refusal. An edit cannot do more than the API: switching a
task off pauses it and switching it on turns it back on only as the head's
checks allow (a task whose conversation the bot dropped, as turning it
off and on does, is reopened and moved to that conversation's new binding),
a job cannot move to another conversation,
an `every` schedule runs only as a cron expression, so its interval must divide
an hour or a day or be a week, and there are no test runs. A task can go to
the owner's DM, any chat, gallery or diary channel the bot can post in, or any
notes notebook the bot can write in; the hand opens the conversation if nobody
has written there yet. A task with `delivery.mode` `none` is a schedule that
posts nothing, run in the owner's DM, and an edit cannot change a task between
posting and not posting. Each non-silent run targeting a notes notebook writes
one note in the notebook's root folder (taking its title from the first
non-empty line, stripping a leading Markdown heading from the body, and
defaulting to `Update`), confirmed through the outbox receipt so a retry or
reload never writes a second note. A task can also name a separate
`failureDestination` (the owner's DM or a chat, gallery or diary channel);
failed and cancelled runs post there and write nothing in the notebook. A
notebook task with no `failureDestination` defaults its failure notices to the
owner's DM. A silent run writes no note. A recurring job
created there has no run limit and runs until it is cancelled; an edit there
keeps the limit a job already has. Tasks another runtime left in Steward stay
on the screen, not replaced, until the hand has a task of its own.

Messenger names the owner's timezone as an IANA zone, such as
`America/Chicago`. The hand sends the name, and the job keeps it and runs on
the zone's clock through its daylight-saving changes. The names known are
those of the head's timezone table, `desk/lib/harness-timezone.hoon`: the
current Region/City zones, `UTC`, and the older names its generator keeps
because browsers and phones send them. Any other name is refused as an unknown
timezone, including an old alias the table does not have, such as `Japan`,
`US/Michigan` or `EST5EDT`. A fixed offset such as `-05:00` is sent as it is.

A task made there before the hand sent zone names is held at a fixed offset,
the one a table since retired gave its zone. The hand considers such tasks again each time it loads, and
moves each to its zone, keeping its id, run conversation, runs left and
delivery mode, when its pending run keeps its local date and time: the task
is active and recurring, its offset is one its zone has, it is not due, and
its next run in the zone is its pending run's wall time read in the zone. A
task that fails any of these, or whose move the head refuses, is left as it is
until a later load. A task that runs as often as its offset is from its zone,
such as an hourly one held an hour off, is not moved while the two differ: the
zone's next run is then a different local hour from the pending one. It moves
once they agree.

## Verification

`desk/tests/harness-cron.hoon` tests strict calendar parsing;
`desk/tests/harness-schedule.hoon` tests shared validation, isolation, evidence
gates and advancement with and without a run count.
`desk/tests/harness.hoon` tests which turns are silent. The opt-in
`desk/tests-integration/harness-schedule.hoon` exercises full-agent reload,
single-timer replacement, durable schedule ownership, scheduling within a
hand's ceiling, silent runs on the Responses, Chat Completions and Anthropic
routes, the Tlon hand's move of a task to its zone under `keepNext`, and a
zone's local time across a clock change. Run
`tests-js/cron-conformance.mjs` with `SHIP_URL` and `SHIP_COOKIE` on a development
ship to exercise a non-Tlon hand, native/ACP parity, model-created schedules,
literal delivery, recursive-call denial and source revocation. It uses a local
deterministic model, leaves marked conversation/receipt evidence and cancels its
fixture schedules without changing global defaults or Tlon policy.
`acp/import-openclaw-schedules.test.mjs` covers the import's mapping,
refusals, ids, offsets, run counts and stop dates offline.
`tests-js/import-openclaw-schedules-conformance.mjs` opens a DM and a channel
conversation with the owner on fake ships, then checks a dry run, an import
read back from `harness/cron`, a task with delivery off imported silent, a
rerun that creates nothing, a task aimed at a missing conversation,
`--widen-tools` and `--none-to-owner-dm`, a rerun
after an imported schedule is edited, and an import with `--runs 100` followed
by a rerun without it.
