# Desk compatibility: the N-1 policy

Every app release N must **start, sync, receive updates, and post** against the
previous %groups desk release, N-1. Feature parity is not required.

We satisfy that by **release ordering**, not runtime fallbacks: a desk change
the client will depend on ships one desk release *before* any client release
depends on it. A fallback is the exception, and an untested fallback is worse
than none.

## Rules

**(a) `MIN_GROUPS_VERSION` records the floor; it does not set it.**
`packages/api/src/lib/deskVersion.ts` holds the oldest %groups desk
this client supports; by policy it equals the previous desk release. Raising it
is a *release* action taken once that desk has shipped.

**(b) A client PR that adds a dependency N-1 lacks is blocked** until the desk
change has shipped and become N-1, or the PR carries a fallback tested against
N-1. "Dependency" means a scry path, a subscription path, a poke mark, a
thread, or a response shape. The judgment is recorded as the registry entry's
`since` (`packages/api/src/client/requests`), which the floor check holds to
`MIN_GROUPS_VERSION`. A current-desk request carries `guardedBy` in addition.
The E2E job that runs the candidate client against a pinned N-1 pier proves the
result.

**Guarded requests.** `guardedBy` names a capability (today
`deskSupportsBuckets`, read by `getDeskSupportsBuckets`,
`deskSupportsAutomations`, read by `getDeskSupportsAutomationsState`,
`deskSupportsStewardPrompts`, read by `getDeskSupportsStewardPromptsState`,
`deskSupportsBotCommands`, read by `getDeskSupportsBotCommandsState`, and
`deskSupportsBotModels`, read by `getDeskSupportsBotModelsState`).
Each is set from the desk version at sync start. The one caller of
`deskSupportsBotCommands` sends nothing until it is `true`, and neither do the
bot chat's model trigger and sheet, the callers of `deskSupportsBotModels`. The request helpers
assert it at call time and throw `DeskUnsupportedError` before any network
call once the desk is known not to serve it; until the sync-start probe (or
persisted app info) has resolved the capability, the request goes out as an
unguarded one would. A guarded entry's `since` must equal its guard's version
(floor check). Once the floor reaches that version, the check fails until the
guard is removed.

**(c) Desk removal is bounded by the support window** — the currently released
client plus the candidate client. The released desk and web client are the
latest `vX.Y.Z` tag *whose livenet deploy succeeded*: the tag is cut by hand on
the release commit and dispatched to livenet afterwards, so a tag that has been
cut but not deployed, or whose deploy failed, is not what users run.
`origin/master`'s tip is not it either — the same branch also carries the
plugin release, which sometimes leapfrogs the desk and leaves master ahead of
the last deployed desk.

Mobile widens that window. Builds are cut separately (`mobile-build.yml`), and
older binaries stay supported down to each platform's minimum version, which
lives in the invite service — `useRequiredUpdate` forces an update only below
that `minVersion`. So removal is bounded by the released web client, the
candidate, and each mobile platform's builds down to its configured minimum.
Before removing a desk endpoint that older mobile builds still call, raise
those minimums past the last build that made the request — and ship that
release under a new application version, since the check reads the marketing
version, not the build number.

**(d) Negotiation protocols are a hard floor beneath `MIN_GROUPS_VERSION`.**
Each agent declares a protocol version through `agent:neg`; %groups went
`~.groups^%2` at v12.1.0 to `~.groups^%3` at v12.2.0. When N and N-1 disagree,
`negotiate` blocks the pair outright — the invite picker greys the peer out and
channels render the mismatch notice — so no amount of path-and-mark
compatibility rescues it. A protocol bump must ship one release ahead of the
client that needs it, exactly like a new path. This is also why v12.1.0 is
unusable as a pinned N-1 pier and v12.2.0 is.

A bump is a ship-to-ship break for that whole release regardless of what the
client does: a ship on the old protocol and a ship on the new one will not talk
until both have updated. That is by design, and the fleet upgrade resolves it.
It does strand the pinned N-1 pier for that release, which the N-1 E2E job
reports rather than predicts.

## The pinned N-1 pier

The pier is the only part of this policy that runs real code against a real N-1
desk. `~bud` is a fifth E2E ship carrying the **N-1 desk**: a hand-built
fakeship pinned to `MIN_GROUPS_VERSION`, recorded as `deskVersion` in
`apps/tlon-web/e2e/shipManifest.json`. `.github/workflows/n1-e2e.yml` boots it
next to `~zod` and `~ten` on the candidate desk and runs
`apps/tlon-web/e2e/n1-desk.spec.ts`: group create, invite and join across the
version boundary, then chat posts, threads, reactions, edits, deletes, mentions
and quote replies each way; notebook and gallery channels with a post and a
comment each way; group administration by the host and by the N-1 member; DMs
each way; and the N-1 ship's activity feed. The spec's own header maps every
step to the agents and request families it exercises.

`~bud` is not `~bus`. `~bus` is deliberately far out of date, for
protocol-mismatch rendering, and is never re-pinned.

Three things keep the pier honest:

- It is `skipCommit: true`, so rube never builds a desk on it. Everything on it
  came from `rube/build-n1-pier.sh`.
- The job refuses to run when `deskVersion` and `MIN_GROUPS_VERSION` disagree,
  because every scenario would then be measuring the wrong boundary.
- The spec reads each ship's reported `%groups` version at runtime and asserts
  they differ. The manifest's label cannot prove the job crossed a boundary;
  the ships can.

A negotiation protocol bump strands the pier (rule (d)), and nothing predicts
that ahead of the run: the pair cannot negotiate, the scenarios fail where they
try, and the job reports it like any other failure.

It runs as the first stage of the `Staging` pipeline
(`.github/workflows/staging.yml`) on every push to `staging`, and on
`workflow_dispatch`, never on a PR: it needs a pier that only exists once a
release has shipped, and the four-shard PR suite keeps its runtime. On a
`staging` push it is a gate: if it fails, the canary deploy
(`deploy-canary.yml`) and the `develop` sync (`sync-dev.yml`) do not run for
that push. A newer `staging` push cancels a superseded run's N-1 stage while
it's still running; deploys and syncs queue instead and are never cancelled
part-way. A `tested-commit` guard job runs right before deploy and stops the
run when a newer push has landed on `staging` since N-1 tested this run's
commit, so only the commit the N-1 stage tested is ever deployed and synced —
a superseded run ends red at the guard, and the newer push's own pipeline
carries the deploy and sync through. Dispatching `deploy-canary.yml` directly
remains the manual override.

Accepted limit: the guard and the per-stage concurrency protect the normal
case, not every case. A `staging` push that lands inside a running pipeline's
deploy window — after the guard passes, before deploy's own checkout, or
while a deploy or sync is already running or queued behind one — is deployed
to the canary untested, and that run's sync merges it into `develop`; the new
push's own pipeline still runs and reports the N-1 result red, just after the
fact. Making this airtight would need the tested SHA pinned all the way
through deploy's checkout and sync, or a single fused deploy-and-sync unit —
both rejected as not worth it for the canary.

`~bud` is marked `n1` in the manifest, which means `N1_SHIP=bud` is the *only*
thing that selects it —
`INCLUDE_OPTIONAL_SHIPS=true` deliberately does not, because the archive
preparation run and the parallel Docker image both set that flag and neither
carries the N-1 pier.

**Rebuilding it** is part of raising `MIN_GROUPS_VERSION`
(`docs/release-checklist.md`): set the new `deskVersion` and the next
`rube-bud<n>.tgz` in the manifest, run `apps/tlon-web/rube/build-n1-pier.sh`,
upload the archive it leaves in `rube/dist/`, then dispatch `n1-e2e.yml`.
