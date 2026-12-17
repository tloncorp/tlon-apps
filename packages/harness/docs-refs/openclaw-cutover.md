# Moving a hosted OpenClaw bot to Harness

`acp/openclaw-cutover.mjs` moves memory facts, approvals and scheduled tasks
on the **same moon**. Hosting controls the runtime switch, provider settings
and credits. Keep the original OpenClaw state volume, workspace, credentials
and export together until rollback is no longer needed. The cutover snapshot
contains private text and access rules. It cannot restore the runtime, LCM
database, dated notes, files or credentials.

## Capture before starting Harness

Run from `packages/harness` with `SHIP_URL` set to the bot moon and
`SHIP_COOKIE` pointing to its authenticated Netscape cookie file. Use a
private directory outside the checkout. Keep the moon idle during cutover.

1. In the correct OpenClaw container save `openclaw cron list --json --all`
   as `export.json`. Copy `tlon-cron-budget-holds.json` from the same state
   directory beside it if present. The export has no authenticated ship
   identity. Check the container against the moon before capture.
2. Run capture before Harness can replace Steward's prompt and task lists.
   It uses ship reads only and creates a new local file with mode 0600.
   It preserves the moon's Steward prompt files, the Tlon settings bucket,
   blocked ships, joined channel names, cron export and hold records.
   The optional `--budget-holds FILE` and `--thread-map FILE` are capture
   arguments. Use a fresh snapshot name if the source changes.

```sh
owner='~sampel-palnet'
snapshot="$private_dir/source.json"
node acp/openclaw-cutover.mjs capture --owner "$owner" --snapshot "$snapshot" --from "$private_dir/export.json"
```

The capture report uses zero-based indices into the export's jobs array.
A missing memory file, unsupported schedule or unresolved credit hold
leaves the snapshot on disk and exits nonzero. Resolve these before stopping
OpenClaw. Even a clean capture needs a preflight against Harness.

## First install with work held

Build a separate installation artifact with `just build-cutover` in
`packages/harness`. This assembles `desk-out-cutover/`. The standard
`just build` output still starts work immediately. Use a separate source
for the cutover build and record the release and dependency pins. The
normal hosted install tracks an updating desk. Publishing a cutover build
there would also change other new installations.

1. Stop OpenClaw and prevent automatic restarts. Confirm the gateway has
   stopped and the same moon remains. Reconcile work that ran during capture.
   Keep the hosted account, runtime selection and pool assignment consistent
   across restarts. A provisioning job can send onboarding messages outside
   Harness even while the hand is held.
2. Give the account fresh credits once through hosting. Verify the actual
   provider, model selection and available balance before release.
3. Install the cutover build on the original moon with the same owner.
   A new hand starts held. Installing over an initialized hand preserves
   its current state. Confirm `cutoverHeld: true` in `harness/tlon`.
   The held hand is connected to the head for configuring grants and opening
   schedule destinations. It does not subscribe to Activity or take Steward's
   lease. The head holds scheduled work and proactive checks. Local operator
   requests still work. Keep other writers off during import.

A restart or an upgrade to the matching standard build preserves the hold.
Do not downgrade to a desk that cannot read the held save. There is no
operation to put a live bot back into this first-install state.

## Preflight, apply and verify

```sh
node acp/openclaw-cutover.mjs preflight --owner "$owner" --snapshot "$snapshot"
```

Review the JSON report before running `apply`. A blocked check exits nonzero.
The report uses deterministic Harness IDs and omits task titles, prompts and
memory text. For task details run the [schedule importer's dry run](scheduling.md#importing-openclaw-scheduled-tasks)
with the original files, `--limit-tools` and any thread map used at capture.
Keep that output private. Review model overrides and tasks that can act as
the owner through `tlon`. Check custom instructions, skills, provider
selection, workspace files and integrations separately.

- [Memory](context-and-memory.md#importing-an-openclaw-memorymd) comes from
  the captured `MEMORY.md`. A missing file blocks import. Only memory facts
  are written. Review and transfer other customized prompt layers separately.
- [Approvals](tlon.md#importing-openclaw-approvals) use the captured settings
  and current permissions. Pending or unrepresentable approvals, changed
  settings or blocks, and missing channels require review.
- Supported **credit-held** jobs start enabled at their next occurrence.
  The job ID, description and revision must confirm the hold. A label alone
  cannot authorize a restart. Manual pauses stay disabled in the snapshot
  and are omitted from Harness. Built-in maintenance jobs are excluded.
  Refused jobs, unmapped tool limits and conflicting or paused Harness
  schedules block the batch. Resolve them before switching.
  The tool neither grants credits nor enforces future budget holds.

```sh
node acp/openclaw-cutover.mjs apply --owner "$owner" --snapshot "$snapshot"
node acp/openclaw-cutover.mjs verify --owner "$owner" --snapshot "$snapshot"
```

`apply` repeats preflight before writing permissions, memory and finally
schedules. Held schedules appear active, but cannot run until release.
On a moon, preflight and apply require a held hand. The command then runs
the same readback as `verify`. A failure can leave partial state. Keep OpenClaw stopped,
run `verify` and inspect differences before retrying with the same snapshot.
Only retry during the idle cutover window. Applying an old snapshot after
the owner resumes work can regrant revoked access or recreate deleted tasks.

## Release

Keep OpenClaw stopped. Check the source and destination for work during
the gap between stopping the old gateway and installing the new hand.
Review time-sensitive deliveries and due tasks before releasing.

```sh
node acp/openclaw-cutover.mjs release --owner "$owner" --snapshot "$snapshot"
```

This repeats verification and sends the expected owner to the authenticated
`hosted-cutover` thread. The hand starts listening and catches up on
eligible Activity since installation, subject to policy and conversation
cutoffs. Ordinary downtime rules coalesce missed occurrences to one run per
overdue job. The CLI checks the hand again after release. If the response
is lost, read `harness/tlon` before retrying. Once released, do not replay
the import. The authenticated thread accepts an empty object to read
`body.held` without releasing.

Check task counts, destinations and next-run times in Steward, confirm an
owner DM and a representative delivery, and check the first real runs.
Readback alone cannot establish delivery, billing or model behavior.

## Rolling back

Keep OpenClaw stopped. Stop new input and preserve changes made in Harness.
Inspect outstanding work and deliveries before pausing, since pausing cancels
in-flight runs and cannot undo external effects.

```sh
node acp/openclaw-cutover.mjs rollback-pause --owner "$owner" --snapshot "$snapshot"
node acp/openclaw-cutover.mjs rollback-check --owner "$owner" --snapshot "$snapshot"
```

`rollback-pause` pauses active schedules belonging to this owner with IDs
derived from the captured tasks. It leaves other schedules alone. Both
commands check **all** listed schedules and their run bindings. An active
schedule or a binding that cannot be confirmed disabled blocks the check.
Explicitly pause any remaining active or credit-held tasks and rerun the
check. Use `rollback-check` alone for a read-only inspection.

Before restarting OpenClaw, record each schedule's last confirmed delivery
and next due time alongside the original cron export. Resolve any uncertain
delivery before retrying the same occurrence. Save changes to memory, grants
and schedules made in Harness after cutover. The original OpenClaw files
contain the state from before those changes.

1. Stop Harness processing using the hosting procedure. Confirm that the
   scheduler and message handling stay stopped across a restart. A passing
   `rollback-check` covers schedule records and bindings.
2. Restart OpenClaw on the original moon with its retained workspace and cron
   state. Check the gateway's credit state against the fresh balance.
3. Export the live OpenClaw jobs again. Check job IDs, manual pauses and next
   run times against the original export and reconciled deliveries. A credit
   hold can clear when OpenClaw sees the new balance. Confirm one response to
   an owner DM, verify access and watch the first scheduled deliveries.

The cutover commands operate on Harness state. Stopping or starting a runtime
and reconciling external deliveries are separate steps.

### Local rollback rehearsal

Run `just test-js '^openclaw-cutover-conformance$'` from `packages/harness`.
On a disposable fake ship, the test captures a sanitized export from a local
OpenClaw gateway, loses the acknowledgement after a committed schedule, then
resumes with the same snapshot. It verifies that an intentional manual pause
stays paused, a repeat import creates no duplicates, and rollback remains
blocked by schedules added in Harness until they are paused. A final check compares both schedulers
against the unchanged fixture. The test simulates the OpenClaw projections
and controls no hosting infrastructure.
