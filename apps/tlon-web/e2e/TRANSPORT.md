# Eyre channel transport experiment

The default transport remains SSE. `Urbit` accepts a sixth constructor argument
`{ transport: 'auto' | 'websocket' | 'sse', webSocketFactory? }`; `configureClient`
accepts the same options. Auto attempts one WebSocket upgrade and falls back to
SSE if the first connection fails. A stalled initial upgrade adds up to ten
seconds. After a successful upgrade, disconnects reconnect through WebSockets.

The `channelWebSockets` feature flag selects auto for the app's configured client
and requires a restart. `VITE_USE_WEBSOCKETS=true` selects auto for the web login
client. Neither flag changes the benchmark's explicit transport selection.
Node callers must supply a cookie-aware WebSocket factory to opt in. Native
clients use the platform cookie jar; native background/foreground behavior has
not been validated by this browser experiment.

JSON channel commands use WebSocket frames. Noun pokes retain HTTP PUT and receive
acknowledgements over the same JSON WebSocket channel. Scries and threads stay
HTTP. A JSON heartbeat every 20 seconds keeps the browser's 35-second watchdog
alive. Reconnection supplies the last received event ID; reaped channels rotate
and replay subscriptions without retrying already-sent pokes.

## Browser comparison

Use a disposable ship running the channel-enabled Eyre and WebSocket-enabled
Vere. Start Vite with `SHIP_URL=http://127.0.0.1:18080` (reserve the port with Stim):

```sh
SHIP_URL=http://127.0.0.1:18080 pnpm --filter tlon-web exec vite --port 8903 --strictPort
```

Open `http://localhost:8903/apps/groups/transport-benchmark.html`, enter the
ship's access code, and select **Compare SSE and WebSocket**. The page sends
acknowledged `helm-hi` pokes, with three alternating rounds of 50 pokes for each
transport at concurrency one and ten. It records opening time, latency,
throughput, failures, and channel request counts. This measures transport plus
ship processing, not full Messenger startup or message rendering.

For repeatable Chromium runs, from the repository root:

```sh
TRANSPORT_BENCH_CODE=<fake-ship-code> node apps/tlon-web/e2e/run-transport-benchmark.mjs compare
```

`TRANSPORT_BENCH_URL` overrides the page URL and `TRANSPORT_BENCH_OUTPUT` overrides
the output directory (default `.evidence/transport`). The runner saves JSON
samples, WebSocket frames, and a screenshot. Use `auto` instead of `compare`
against a second Vite instance pointing at an unpatched Eyre ship to check
fallback. It must report `actual: "sse"` and zero failures.

## Real Messages posts

Select **Create test Messages channel**, then run the comparison. This creates a
private test group and a Messages channel on the disposable ship, using the
existing `group-create-1` thread. Posts use `toPostEssay` and `channelAction`, the
same payload builders used by `sendPost`, with `channel-action-2`. The browser
subscribes to the channels firehose and waits for each matching persisted post
fact. Ack timings and fact timings are reported separately; throughput includes
waiting for the delivered facts. The test messages remain in the disposable
channel for inspection.

```sh
TRANSPORT_BENCH_CODE=<fake-ship-code> node apps/tlon-web/e2e/run-transport-benchmark.mjs messages
```

`TRANSPORT_BENCH_COUNT` and `TRANSPORT_BENCH_ROUNDS` can shorten a smoke run.
Use separate `TRANSPORT_BENCH_OUTPUT` directories when comparing runtime builds.

## Reliability

Copy `fixtures/channel-bench.hoon` into the disposable ship's mounted
`base/app/channel-bench.hoon`, commit the mount with `|commit %base`, then start
it with `|rein %base [& %channel-bench]`. This agent echoes JSON pokes to its
`/events` subscribers and accepts only its own ship.

```sh
TRANSPORT_BENCH_CODE=<fake-ship-code> node apps/tlon-web/e2e/run-transport-benchmark.mjs reliability
TRANSPORT_SHIP_URL=http://127.0.0.1:18080 TRANSPORT_BENCH_CODE=<fake-ship-code> node apps/tlon-web/e2e/check-channel-websockets.mjs
```

The browser check covers subscription facts, subscribe-once/unsubscribe, noun
PUT acknowledgements, forced disconnect and replay, server-side channel deletion
and resubscription, and idle heartbeat survival. The direct handshake check
covers missing authentication, foreign Origin rejection, logout revocation, and 30 immediate
accept/reaped/close sequences. Those sequences also exercise Vere's asynchronous
upgrade and outbound drain before close.

The kernel implementation lives in the separate Arvo checkout's
`pkg/arvo/sys/vane/eyre.hoon`; the pending-upgrade/close fix lives in the separate
Vere checkout's `pkg/vere/io/http.c`. Vere also enables `TCP_NODELAY` on upgraded
connections: H2O's libuv adapter otherwise leaves Nagle enabled, delaying small
WebSocket writes. Closing drains queued application frames before sending the
close frame, with a 30-second deadline for draining and the close handshake.
Both checkouts are required for the native transport.
The unchanged SSE path remains usable against unpatched kernels.

## Write confirmation evals

The write eval separates a poke acknowledgement from a channels subscription
fact and from the post stored on the ship. It sends real Messages posts using
`toPostEssay` and `channelAction`. A missing subscription fact is not itself
proof that a write failed. `sendPost` currently uses `pokeRequest`, while
`trackedPoke` additionally waits for a predicate on a subscription feed.

The paired Chromium runner exercises three conditions for both explicit
transports:

- **Baseline:** three writes, each acknowledged and confirmed within 20 seconds.
- **Missing subscription:** unsubscribe before sending. All three writes must
  still be acknowledged and stored exactly once. Their missing fact
  confirmations expose the additional dependency that `trackedPoke` imposes.
- **Downlink stall:** a TCP proxy pauses server-to-client delivery for 40 seconds
  while client-to-server traffic continues. All three poke promises must time
  out, yet each post must appear exactly once in the subsequent ship scry. The
  evaluator never retries these ambiguous writes. This is a buffered network
  stall, not a packet-loss or cellular-radio simulation.

Use the same disposable ship and Vite server as the Messages benchmark:

```sh
TRANSPORT_EVAL_PROXY_PORT="$(stim ports get transport-reliability)" \
TRANSPORT_BENCH_CODE=<fake-ship-code> \
TRANSPORT_BENCH_URL=http://localhost:8905/apps/groups/transport-benchmark.html \
node apps/tlon-web/e2e/run-write-confirmation-evals.mjs
```

`TRANSPORT_BENCH_CHANNEL` reuses an existing `chat/<ship>/transport-benchmark`
channel. Otherwise the runner creates it with the benchmark page. Results go to
`.evidence/write-confirmation/write-confirmation.json`, or
`TRANSPORT_BENCH_OUTPUT`. Every case includes individual write identities,
ACK/fact timestamps, errors, channel status changes, and stored-copy counts.
The process exits nonzero if a case violates its expected outcome. A passing
stall case means the ambiguity reproduced, not that the transport was reliable.

### Native iOS and Android

Development builds expose **Write confirmation eval (sse)** and **Write
confirmation eval (websocket)** in the Expo developer menu. Sign in to a
**disposable** channel-enabled ship and create its `transport-benchmark`
Messages channel first. The confirmation dialog starts 20 real writes spaced
about two seconds apart and then waits 30 seconds for recovery. Do not run two
evaluators against the channel at once. The final scry inspects its newest 100
posts, so keep unrelated traffic out of this dedicated channel during a run.

Both modes reuse the signed-in client's native fetch implementation and cookie
jar, but create an independent Eyre channel. They do not change the app's
transport flag, subscriptions, optimistic writes, or retry policy. This tests
the native transport runtime, not SQLite ingestion or UI reconciliation.

Run each case on iOS and Android, alternating which transport goes first:

1. Keep the app foregrounded on a stable connection as a control.
2. After `WRITE_CONFIRMATION_EVAL_READY`, background for 10 seconds, then repeat
   with 60 seconds. Pending JS timers can extend the run until foregrounding.
3. On physical devices, switch Wi-Fi to cellular during the write burst, then
   test cellular to Wi-Fi. Simulator network toggles do not establish real
   radio-handoff behavior.
4. Enable airplane mode during the burst for 10 seconds, then repeat with 40
   seconds to exceed the 30-second poke ACK deadline. Restore connectivity
   before reconciliation.

The native adapter records `AppState` transitions and the OS version and offers
JSON through the native share sheet. Logs use `WRITE_CONFIRMATION_EVAL_READY`,
`WRITE_CONFIRMATION_EVAL_RESULT`, and `WRITE_CONFIRMATION_EVAL_FAILED`. Record
hardware model, OS/build, network conditions, transport order and at least ten
runs per condition alongside the JSON. A backgrounded app may suspend JS,
network I/O, or both, so report foreground-to-recovery separately from time
spent in the background.

Interpret `ackedWithoutTimelyFact` as the modeled extra fact-confirmation
failure, not a direct invocation of `trackedPoke`. Its actual missing-fact
behavior has a separate regression test in
`packages/api/src/__tests__/trackedPokeConfirmation.test.ts`.
`storedDespitePokeError` counts ambiguous writes that the ship retained despite
a client error. `duplicateFacts` measures feed replay, while
`duplicateStoredPosts` measures duplicate effects. `ackedButNotStored` is only
meaningful after reconciliation. The suite does not infer remote-host delivery
from a local Gall acknowledgement, nor establish an exactly-once write contract.

## Experimental HTTP request/result path

The browser runner accepts `TRANSPORT_EVAL_TRANSPORTS=http` and includes HTTP
alongside SSE and WebSocket by default. This requires the experimental Eyre/Gall
patch on the sending ship, and the `channel-request-1` mark and handlers on both
ships. It is not enabled for normal app writes or the native dev menu.

`POST /~/request/<app>/<mark>` keeps one authenticated HTTP request open until
an explicit JSON result arrives on that request's return path. Positive Gall
ACKs are ignored. Negative ACKs return 500, malformed results return 502, and
absence of a result returns 504 after 30 seconds. Disconnecting the HTTP client
removes the waiting request; late results are ignored. A timeout does not undo
an operation or cancel Ames delivery. There are no automatic retries.

Gall accepts `%slip %agent ... %poke` cards to forward a poke on its
original return path, suppressing the forwarding agent's automatic ACK. The
experimental `%channels` handler forwards post creation to `%channels-server`.
The host applies its usual permissions and post hooks, stores the post, and
returns the created-post JSON. The HTTP eval checks the returned channel, post timestamp, and equality with
the stored post, with zero Eyre channel requests or channel WebSockets. The
separate reconciliation scry is only an evaluation oracle.

The app prototype also supports channel mutations, DMs, and group DMs, as
described below. Existing marks and default write paths are unchanged. This is an explicitly installed experiment, not an N-1
compatible production rollout. Cross-ship validation is described below; native-device behavior remains unvalidated.

`node apps/tlon-web/e2e/check-http-requests.mjs` checks authentication, method
and JSON validation, operation rejection, and that an ordinary ACK-only poke
times out instead of reporting completion. Set `TRANSPORT_BENCH_CODE` and,
optionally, `TRANSPORT_SHIP_URL` (default `http://127.0.0.1:18082`). Results go
to `.evidence/http-request/contract.json` unless `TRANSPORT_BENCH_OUTPUT` is set.

### Observed HTTP prototype results (2026-11-24)

On the disposable ship with the channel hosted locally, all three browser
scenarios passed. Baseline and missing-subscription each returned three complete
post results matching the stored posts. With the downlink stalled for 40 seconds,
all three client calls timed out and all three posts were stored once. Each
scenario made three write POSTs, zero channel requests, and zero channel sockets.
No writes were retried. Reconciliation scries are outside the write protocol.

The endpoint contract checks passed: unauthenticated 403, wrong method 405,
invalid JSON 400, rejected operation 500, and ACK-only operation 504 at 30 seconds.
These runs do not establish cross-ship Ames behavior or native iOS/Android
reliability. The existing discipline wrapper logs an initial-fact warning for
the prototype's direct result on a poke duct; it still delivers the result.

Both changed agents built and their existing test suites passed (8 channels,
3 channels-server). API TypeScript and targeted lint checks also passed.

### Cross-ship request eval

`check-cross-ship-requests.mjs` exercises a caller and a separate group host.
Both must have the experimental desk handlers installed; the caller also needs
the Eyre/Gall patches. Use an existing disposable `transport-benchmark` channel
hosted on the second ship, with the caller joined and allowed to post.

```sh
export TRANSPORT_SHIP_URL=http://127.0.0.1:18082
export TRANSPORT_HOST_URL=http://127.0.0.1:18080
export TRANSPORT_CALLER_SHIP=~nec
export TRANSPORT_BENCH_CHANNEL=chat/~bus/transport-benchmark
export TRANSPORT_BENCH_CODE=<caller-code>
export TRANSPORT_HOST_CODE=<host-code>
node apps/tlon-web/e2e/check-cross-ship-requests.mjs online
# Stop only the disposable host, keeping the caller running.
node apps/tlon-web/e2e/check-cross-ship-requests.mjs offline
# Restart that same host with its existing pier and Ames address.
node apps/tlon-web/e2e/check-cross-ship-requests.mjs recovered
```

The online phase checks three sequential and three concurrent writes against
posts read from the host, including full result equality. It also checks host
rejection of a forged author and a nonexistent channel. The offline phase
expects HTTP 504 near 30 seconds. The recovered phase checks that Ames delivers
the original timed-out write without an HTTP retry, and that a subsequent
request returns its own result. These phases deliberately expose timeout
ambiguity; they do not provide cancellation or a safe-retry contract.

Results are written after each response to `.evidence/cross-ship/<phase>.json`
(or `TRANSPORT_BENCH_OUTPUT`). Writes use only POST request/result; host scries
are evaluation oracles. For fake galaxies, use the standard Ames discovery ports
inside an isolated network namespace when other tasks run the same identities.

### Observed cross-ship results (2026-11-24)

The eval passed with caller `~nec` and a separate `~bus` group host, using real
Ames UDP traffic in an isolated network namespace. The caller had the Eyre/Gall
patches; the host used the Groups pill's unpatched kernel and the experimental
desk handlers, installed with `just install-dev` and a desk commit. That commit
successfully rebuilt and reloaded the affected agents.

| Check | Observed result |
| --- | --- |
| Three sequential writes | HTTP 200 in 261–437 ms; full results matched host posts |
| Three concurrent writes | HTTP 200 in 668–779 ms; full results matched host posts |
| Forged author / nonexistent channel | HTTP 500 in 47 / 50 ms; forged post absent |
| Chromium, three concurrent writes | Complete matching results; three POSTs, zero Eyre channel requests or WebSockets |
| Host stopped | HTTP 504 after 30,012 ms |
| Same host restarted | Original timed-out write appeared once, without an HTTP retry |
| New write after late delivery | HTTP 200 in 600 ms, with its own matching result |

Every successful write was observed once in storage. Evidence is in
`.evidence/cross-ship/{online,browser,offline,recovered}.json`. An earlier failed
installation attempt is retained separately as `online-missing-mark.json`.
These are correctness smoke tests, not statistically meaningful performance or
mobile reliability measurements.

The recovery result demonstrates the remaining ambiguity: HTTP timeout ends the
wait, but does not cancel Ames delivery. The operation can finish afterward.
The prototype uses no application request registry or automatic write retries.

## Full browser app: WebSocket updates and HTTP post completion

The prototype app build tries WebSockets with initial SSE fallback and opts into HTTP writes with
`TLON_REQUEST_RESPONSE_PROTOTYPE=true`. This requires the patched caller kernel
and the `channel-request-1` desk on caller and host. It checks the local runtime and advertised peer support before selecting a write path. Channel posts, edits, reactions, replies, deletions, and channel
metadata/order/writer changes use one HTTP request and wait for the host's result.
One-to-one DMs use `/~/request/chat/chat-dm-request-1`; the recipient returns its
identity and applied result. Group-DM creation and actions use `/~/request-first/chat/`
with `chat-club-create-request-1` and `chat-club-request-1`. The first recipient's
applied result completes the HTTP request; other members may remain offline. Other
operation families retain their existing paths. There is no automatic
retry or channel fallback for an HTTP write timeout.
The existing UI sync and delivery reconciliation still consume ship state normally.

From `apps/tlon-web`, with the disposable cross-ship environment running:

```sh
SHIP_URL=http://127.0.0.1:18082 VITE_USE_WEBSOCKETS=true \
  TLON_REQUEST_RESPONSE_PROTOTYPE=true VITE_DISABLE_SPLASH_MODAL=true \
  pnpm exec vite --port "$(stim ports get request-response)" --strictPort
```

Open `/~/login?redirect=/apps/groups/` on that server and sign into the caller.
Open the **Transport benchmark** group's **Messages** channel, hosted by `~bus`.
The development server supplies the missing Landscape bootstrap scripts for these
minimal piers. It rejects Expo's unused Metro `/hot` and `/message` WebSocket
upgrades, which otherwise remain pending and block Chromium's ship handshake.
Vite's own hot reload remains active.

Run the real composer/network check from the worktree root:

```sh
TRANSPORT_APP_URL=http://localhost:8907 TRANSPORT_BENCH_CODE=<caller-code> \
  node apps/tlon-web/e2e/check-browser-request-response.mjs
```

It saves a screenshot and the HTTP result/network evidence under
`.evidence/browser-request-response-channel/`. The test writes a message into the disposable
benchmark channel, checks that the response contains that completed post, and checks
that the write was not sent through the live WebSocket channel. Developer hot reload
sockets are excluded from the ship socket count.

Observed on 2026-11-24 with caller `~nec` and host `~bus`: the full browser
composer sent one post with one HTTP POST, received HTTP 200 containing the
completed host post, and displayed the message. One ship WebSocket was open;
the send created zero channel HTTP requests and zero channels-agent poke frames.
The targeted API/transport suite passed 114 tests; API and web TypeScript checks
passed. Native app behavior has not been validated by this browser check.


### Completion during a live-update outage

Set `TRANSPORT_DISCONNECT_UPDATES=true` when running
`check-browser-request-response.mjs`. The test closes the ship WebSocket after
loading the channel, blocks reconnects, sends through the composer, and asserts
HTTP 200 with the host post and zero open ship WebSockets. Evidence is written to
`.evidence/browser-request-response-<kind>-offline-updates/`.

The prototype send queue does not gate operations on the live-update connection.
HTTP 504 or a lost HTTP response raises `WriteCompletionPendingError`. Post sends
remain `needs_verification`, retaining their draft; the client does not automatically
resend. Ames may still deliver the original operation after the HTTP timeout.

Run `check-cross-ship-requests.mjs operations` to exercise channel creation of a
post, edit, reaction add/remove, reply, reply deletion, and post deletion. This
compares returned content with the host ship's subscriber copy; it excludes
`mod-at` because the existing subscriber merge retains that timestamp.

Run `check-dm-requests.mjs` with `TRANSPORT_BENCH_CODE` and `TRANSPORT_HOST_CODE`
for a one-to-one DM between the disposable caller and recipient. It checks the
returned recipient identity and independently scries the recipient's stored message.


Run `check-group-dm-requests.mjs` with the same credentials for group-DM creation
and sending with `~bus` online and `~bud` offline. It verifies the responding
recipient and independently reads that recipient's stored message.

The generic Eyre `/~/request-first/<app>/<mark>` variant ignores individual Gall
nacks and waits for the first JSON result, or its ordinary 30-second timeout. Gall
permits multiple `%slip` forwards on a poke. There is no new application request
registry; later results are discarded after the HTTP connection is completed.
This remains an opt-in kernel prototype; negotiation is described below.

For browser DM coverage, set `TRANSPORT_BENCH_CHANNEL=~bus`; for group DMs,
set it to an existing club ID (for example `0v1k87.ohakk`). The output kind is
`channel`, `dm`, or `group-dm`. The chat composer uses the existing legacy version negotiation. For an opted-in group DM, confirmed HTTP completion support also enables the composer when another member is offline. Optional request/result support does not change whether legacy protocols match.

Both DM scripts accept `offline` to check a 30-second HTTP 504 with `~bud`
unavailable. The group case creates a club with only that offline recipient.
Neither evaluator retries the write.

### Structured request errors

The experimental `/~/request/` and `/~/request-first/` endpoints return failures
as `application/json`, with the same envelope at every handled error status:

```json
{
  "error": {
    "code": "operation_rejected",
    "reason": "operation rejected by Gall",
    "completion": "rejected",
    "diagnostics": ["remote Urbit error trace, rendered as text lines"]
  }
}
```

| HTTP | Code | Completion | Meaning |
| --- | --- | --- | --- |
| 400 | `invalid_request` | `not_started` | Invalid path, missing body, or invalid JSON |
| 403 | `authentication_required` | `not_started` | No authenticated session |
| 405 | `method_not_allowed` | `not_started` | Method must be POST |
| 500 | `operation_rejected` | `rejected` | Negative Gall ACK; diagnostics preserve the returned trace |
| 502 | `invalid_result` | `unknown` | The returned result was not valid JSON in the expected result signal |
| 504 | `completion_unknown` | `unknown` | No result before the deadline; Ames may still deliver the operation |

Diagnostics are an empty array when no trace is available. Successful result
bodies are unchanged. The API exposes structured failures as `WriteRequestError`
with HTTP `status`, the full `error` object, and a message containing the reason
and diagnostics. Unknown completion wraps that error as the cause of
`WriteCompletionPendingError`; it does not trigger a resend. Proxy-generated
non-JSON 502/504 responses also remain pending.

The first-recipient endpoint continues waiting after individual negative ACKs.
A group timeout does not claim that every recipient rejected the operation, and
it does not collect per-recipient failures. Existing non-request Eyre endpoints
retain their original response formats.

The contract eval checks JSON formatting and error codes, including an ACK-only
legacy channel post that times out. The cross-ship online eval checks that forged
author and missing-channel rejections preserve their remote diagnostics.

### Request/result version negotiation

Opted-in writes perform a read-only GET to
`/~/request-capabilities/<app>/<target>.json` before choosing a transport. Eyre verifies
that the local Gall advertises request-result version 1, then reads the local
agent's capability scry. Targets are `chat/ships/<ship>/...`, `chat/club/<id>`, or
`channels/host/<ship>`. The response is `{ "version": 1, "supported": true }`
only when that target can complete through the new protocol.

The desk advertises optional `request-result` version 1 through the existing
negotiate library. Its long-lived version watches carry capability changes, not
per-write confirmations. They do not participate in required legacy protocol
matching. Unsupported or unknown peers continue using the legacy protocol.
Optional watches retry rejected subscriptions on the existing 30-minute schedule;
a kick clears the capability while waiting for a fresh advertisement.

A missing local endpoint (404), unsupported version, or unsupported target selects
the legacy write path before sending. Other preflight failures abort without a
write. A session change during preflight also aborts. Capability reads are not
cached by the client: each opted-in write adds one HTTP preflight round trip.
After a write starts, its error or timeout never causes a protocol fallback.

A group DM can use HTTP completion if at least one remote member advertises the
capability. The sender forwards request/result marks only to compatible members;
other members receive the ordinary legacy mark. The first compatible member's
result completes HTTP. If all members are unknown or unsupported, the whole write
uses the legacy client path and has legacy acknowledgement semantics.

Set `TRANSPORT_EXPECT_LEGACY=true` for the browser composer eval to require a
preflight followed by one acknowledged legacy write and zero HTTP write attempts.
The ordinary mode requires a successful capability response followed by one HTTP
write. Do not combine legacy mode with the forced live-update outage: the legacy
path still depends on its confirmation connection.


The group-DM composer also reads capability support before relaxing its legacy
all-members gate. That UI read is separate from the mandatory preflight at send
time; a cached UI decision never selects the write transport.

### Observed negotiation checks (2026-11-25)

`check-write-negotiation.mjs` checks a compatible DM peer, unknown peer, compatible
channel host, mixed group DM, authentication, read-only access, and an unpatched
initiating runtime's missing endpoint. Set `TRANSPORT_BENCH_CODE`,
`TRANSPORT_HOST_CODE`, and optionally `TRANSPORT_CLUB_ID`. Both disposable desks
must be loaded and their ordinary peer negotiation established first. Results
are saved to `.evidence/write-negotiation/capabilities.json`.

All seven checks passed. The composer checks also passed for:

- A compatible DM: one capability GET and one completed HTTP write, with
  WebSocket live updates.
- An unknown peer: one capability GET and one acknowledged legacy write, with
  no HTTP write attempt.
- A mixed group DM: the online member returned its stored result while the other
  member was offline, with all browser ship WebSockets closed and reconnects
  blocked. A separate direct group-DM eval verified the returned content against
  the recipient's stored post.

The expanded API suite passed 155 tests; the shared write-action and negotiation
hook suites passed 63 tests. The chat and negotiation Hoon suites passed,
including mixed-recipient mark routing and optional-capability invalidation.
API, shared, and web type checks and the API build passed.

The November forced-WebSocket run on an unpatched runtime did not reach the composer: the old Eyre
failed the new Vere WebSocket handshake during startup. Only its missing
capability endpoint was validated live. This run therefore does not establish
full browser compatibility for that runtime combination. Native iOS and Android
remain unvalidated.
