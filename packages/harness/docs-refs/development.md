# Development and verification

The build assembles an installable `%harness` desk from Harness sources, the
React app and pinned runtime dependencies. Live tests exercise the installed
desk; JavaScript and artifact tests also run without a ship.

## Repository map

| Path | Responsibility |
| --- | --- |
| `desk/app` | Gall lifecycle, ACP transport, static serving and Tlon adapter |
| `desk/sur` | Typed contracts and saved-state envelopes |
| `desk/lib` | Pure semantics, codecs, grants, projections and effect bindings |
| `desk/tests` | Default native unit tests |
| `desk/tests-integration` | Whole-agent tests and benchmarks, left out of the default desk |
| `acp` | Stdio adapter and conversation-hand helper |
| `scripts` | Fake-ship setup, test runners and `click` |
| `tests-js` | Artifact checks, live conformance fixtures and owner maintenance tools |
| `docs-refs` | Architecture, usage guides and protocol references |

[Architecture](architecture.md#code-boundaries) maps the main libraries.

## Assemble and install

| Recipe | What it does |
| --- | --- |
| `just fetch` | Copies the files listed in `desk-deps.yaml` into `desk-deps/`, and checks `%mcp` out into `mcp/` |
| `just build` | Runs `fetch`, then lays `desk-deps/` and `desk/` into `desk-out/` |
| `just install-dev DESK` | Runs `build`, then copies `desk-out/` into a mounted desk |
| `just install DESK` | Runs `build`, then replaces a mounted desk with `desk-out/`, deleting everything else there |
| `just commit DESK` | Runs `install-dev`, then asks the running ship to commit that desk |
| `just push SHIP [DESK]` | Runs `build`, then copies `desk-out/` into a running fake ship's mounted desk, `harness` by default, and commits it |
| `just fake-dev [SHIP] [OWNER]` | Boots a fake ship in a container, installs `%mcp` and `%harness` and runs `setup` |
| `just fake-remove` | Removes the fake ships of a network, its holder container and its volume of piers |
| `just test [PATTERN]` | Runs `test-hoon`, then `test-js`, and fails if either fails |
| `just test-hoon [PATTERN]` | Runs the native Hoon tests on fake `~zod`: all of them on a fresh ship, or those matching the regex on a kept one |
| `just test-js [PATTERN]` | Runs the JavaScript tests that need no credentials: the `node --test` files, then the live scripts on fake ships, fresh or kept as above |
| `just setup SHIP OWNER` | Sets the owner, enables the Tlon hand and turns on Context Lens sync |
| `just provider SHIP NAME [MODEL]` | Connects a model provider and makes it the default |
| `just clean` | Removes `desk-out/` |
| `just distclean` | Also removes `desk-deps/`, `.deps-cache/`, `mcp/`, `.test-run/` and the checkout's fake ship images |
| `just clean-pier-cache` | Removes the shared cached base-pier volumes used across worktrees |

`install-dev`, `install` and `commit` take a desk mounted in a pier on this machine.
`push`, `setup` and `provider` take a fake ship, as `~zod`, running in a container;
`just click=scripts/click setup PIER OWNER` gives `setup` or `provider` a pier on this
machine instead.

This desk imports files it does not own, listed in `desk-deps.yaml` and
fetched by the tlon-apps `scripts/backend/fetch-deps.sh`. The standard libraries and
marks come from `urbit/urbit` at a pinned commit. The Tlon protocol types are
copied from the tlon-apps `desk/`, so they always match the Groups desk in the
same checkout. `just fetch` also checks the whole `%mcp` repository out into
`mcp/`, at the commit the tlon-apps `desk-deps.yaml` pins for `mcp`.

`just install-dev` uses `rsync` without `--delete`, so development files in the
mount survive, and so do files this desk no longer contains. `just install` removes
those: it deletes every file in the mount that the build did not produce,
`tests-integration/` included unless `heavy=true` is set.

`just commit` uses `scripts/click`, Tlon's `click` with the command passed on stdin
so credentials stay out of process arguments. It needs a running pier and `socat`.
The receipt confirms that Hood accepted the commit request; Gall recompilation and
native tests remain separate checks. The socket path `PIER/.urb/conn.sock` must be
under 108 bytes on Linux and 104 on macOS, so reach deep piers through a short
symlink.

## Fake ships

`just fake-dev`, `just push`, `just setup`, `just provider` and the test recipes run
fake ships in containers, from the image `fakeship:<N>` that the repository's
`scripts/backend/container/` builds, where the number N stands for the checkout, with vere and the boot pill in it (see
[the fake ship image](../../../docs/backend/tools/README.md#fake-ship-image)). They use
podman when it is usable and docker otherwise; set `CONTAINER_RUNTIME` to choose.
`just fake-dev`, `just setup` and `just provider` also need `jq`, and `just provider`
`curl`.

`just fake-dev` runs `scripts/setup-fake-dev.sh`, which needs `mcp/` from
`just fetch`. The names below carry a number, written `<N>`, that stands for the
checkout, so each checkout has its own ships. Each ship runs in its own container,
`fake-dev-<N>-zod` for `~zod`, with its pier in the volume `fake-dev-<N>-piers`, and
the repository mounted read-only. The ships of a network share the network namespace
of a holder container, `fake-dev-<N>`, so they reach each other on its loopback. A
ship serves HTTP on the network's port 9090 unless `HTTP_PORT` is set, so a second
ship needs another port from 9090 to 9099, as in `HTTP_PORT=9091 just fake-dev '~nec'`.
The holder publishes each of those ports on a free port of the host's 127.0.0.1,
which `fake-dev` prints as the ship's web URL and `podman port fake-dev-<N>` lists.
`FAKE_NET` names another network, with its own holder, containers and volume, and
`FAKE_NET_PORTS` its range of ports, which applies when its holder is created. A
ship in a container cannot reach a server on the host's own loopback.

`fake-dev` refuses a ship whose container is running or which already has a pier in
the volume. When the ship is up, it prints the ship's web URL, its login code and
these commands, which run from `packages/harness` and name the ship without its `~`,
which zsh would expand (with docker in place of podman, if that is the runtime):

```sh
podman logs -f fake-dev-<N>-zod                 # the ship's output
scripts/ship-click -p zod '(add 2 2)'           # evaluate Hoon, as in Dojo
scripts/ship-click -i - -kp zod < thread.hoon   # run a thread
just push zod                                   # build desk/ and commit it as %harness
just provider zod chatgpt
podman stop fake-dev-<N>-zod                    # podman start resumes it
just fake-remove                                # every ship of the network, its holder and volume
```

`scripts/ship-click` takes `scripts/click`'s options and runs it in the ship's
container, so the host needs neither urbit nor `socat`. A path it is given, such as
`-i FILE`, is read inside the container, so give a thread on stdin. Set `FAKE_NET`
for a ship on another network.

Scripts in `scripts/harness/` talk to the ship through `acp-call.sh`, which sends
one ACP request through `click`. For a fresh ship, use the
[README instructions](../README.md#build-and-install).

## Test suites

`just test-hoon` runs `scripts/test-hoon.sh`: the native tests and integration tests
on `~zod` alone. It boots `~zod` with `just fake-dev` on the network `fake-test-<N>`,
as container `fake-test-<N>-zod`, deploys with `just push`, runs the
tests through `scripts/ship-click` and reads their output from the container's log.
`just test-js` runs `scripts/test-js.sh`: the `node --test` files and the live scripts
on `~zod`, `~lux` and `~nec`, booting `~zod` and `~lux` at the same time. The live
scripts start local servers on 127.0.0.1 that the ships call, so Node and the three
ships run in one container, `fake-test-js-<N>`, from the image `harness-test-js:<N>`
that `scripts/test-js/Dockerfile` builds on `fakeship:<N>`. Neither suite publishes a
port on the host, and every name carries the checkout's number, so checkouts can run
their tests at the same time. On the host the script builds the
desks and the images, starts the container and runs itself in it, so the host needs
no `node`. They are the two CI jobs. Without a pattern, each boots fresh ships and
removes them, so the full `just test` boots `~zod` twice. Each keeps its results, in
`results.txt`, and logs in `.test-run/hoon/` or `.test-run/js/`; `test-js` writes
each ship's output to `.test-run/js/logs/ship-<ship>.log`.

CI splits both `test-hoon` and `test-js` across runners.
`TEST_SHARD=I/N just test-hoon` runs the Ith of N parts of the full Hoon run on
a fresh ship: shard 1 runs `native-harness` and `native-mcp`, and every shard
takes its round-robin share of `desk/tests-integration/*.hoon`.
`just test-hoon --list` prints what a run or shard would take, without ships.
`TEST_SHARD=I/N just test-js` runs the Ith of N
parts of the full run, on fresh ships. With more than one part, the last takes the
`node --test` files and the scripts restricted to `~lux` and `~nec`, and boots
`~zod` only for the scripts that need all three ships (`tlon-shared-channel-conformance.mjs`,
`tlon-owner-channel-conformance.mjs`, `tlon-deferred-queue-conformance.mjs` and the four `tlon-approval-commands-*-conformance.mjs`);
the others deal out the `~zod` scripts in turn. A shard takes no PATTERN.
`just test-js --list` prints what a run would take, as `GROUP NAME` lines, without
ships; with `TEST_SHARD`, what that shard would take.

Locally (when `CI` is unset), `fake-dev`, `test-hoon` and `test-js` seed fresh
ships from a shared container volume (`harness-base-piers-<key>`, keyed on the
fake ship image inputs and `%mcp` commit) holding pre-booted piers with `%mcp`
installed. Set `HARNESS_PIER_CACHE=0` to boot directly from the pill, or run
`just clean-pier-cache` to remove cached volumes.

With a PATTERN, the ships stay running and each run deploys only the desks
whose built output changed:
`test-hoon` keeps `fake-test-<N>-zod`, its holder `fake-test-<N>` and the volume
`fake-test-<N>-piers`, and `test-js` keeps `fake-test-js-<N>`. A ship one suite keeps
is not shared with the other. Without a PATTERN, each suite refuses to start while
its containers run. `test-js` wipes Harness's agent
state with `|nuke` before each live script, which sets up what it needs; state in
other desks stays. `just test --stop` removes the containers and the volume.
CI runs the full suites on every push; locally, run the suites and conformance
scripts a change touches, or `just test-hoon '^(native-harness|native-integration)$'`
to run every Harness Hoon test on the kept ship.

`scripts/test-js.sh` gives live scripts their variables: the opt-ins, `CONTROLLED_MODEL=1`,
the ships' piers in `SHIP_PIER` and `PEER_PIER`, which `tests-js/lib/ship-thread.mjs`
runs threads on through `click`, and a `TEST_NEST` channel that `~lux` hosts and `~zod`
has joined, which `tests-js/lib/test-channel.mjs` creates once. Its `skip_reason`
function names the scripts it can't run and why.

## Local checks

```sh
node --test acp/browser-client.test.mjs
node --test acp/hand-client.test.mjs
node --test tests-js/modules.test.mjs
just build
node --test tests-js/distribution.test.mjs
```

Frontend tests cover client state and interface behavior. Module checks enforce
dependency boundaries. Distribution checks inspect assembled agents, imports
and test isolation.

An artifact check does not replace a cold installation and real Gall
compilation.

## Local browser use

On a disposable Harness ship with a model and the Tlon hand configured, run
`scripts/harness/browser.sh PIER < kernel-mcp.json` from this directory. The
input is a JSON object with the Kernel MCP `url` and optional `headers` array
of `{ "name": "...", "value": "..." }` entries for the test bot's endpoint
credentials. The script registers `kernel-browser` as a separate MCP server.
The configured owner can also use it in channels and threads whose grants
include that route. For a hosted-style setup, enable the `browser` upstream
on the ship's MCP proxy. The owner can use the same tools through the
automatically registered `~<ship>-mcp` server. If both routes are enabled,
use the direct registration for the session and its handoffs.

The desk supplies the browser, secure-entry and payment skills. Older versions
of this script installed copies that take precedence over the desk. To follow
desk updates on such a pier, read each installed copy with `harness/skill`
and remove it with `harness/skill/delete` using its name and returned revision.
Keep any copy you want to use as a local override.

`scripts/harness/doc-inspector.sh PIER < doc-inspector-mcp.json` registers a
`doc-inspector` MCP server, adds it to the default tools and saves the
`document-inspector` skill. The desk also supplies that skill on Tlon turns,
but the saved copy takes precedence over the desk's on that ship.

From the configured owner's DM, ask the bot to open a JavaScript-rendered
test page, click a control, report the changed text, and close the session.
The skill uses the session handle across the browser calls and reads page
state through Playwright.

To check general takeover, have the bot build a cart on a test merchant and
ask to see it. Open the browser card in the owner's DM, take control, and
change the quantity. Hand control back and ask the bot for the new quantity.
It should read the changed cart in the same session. For a simulated purchase,
approve the fixture checkout and check that the bot reports the merchant's
confirmation number after submitting the reviewed order.

For a canvas or another control that requires coordinates, use
`kernel_computer_screenshot` and the computer action tools. Harness sends the
latest PNG or JPEG as part of its tool response to DeepSeek Flash 1017 on the
Chat Completions route. Conversation history keeps the text receipt. The
ship's Arvo event log retains the raw screenshot response.
Other model routes receive a text notice that screenshot image input is
unavailable and can inspect the page through Playwright.
If the screenshot reply lacks a result, Harness returns the server's error
message when available. A missing result without an error message or a
non-object result produces `error: Invalid browser screenshot reply.`

For a synthetic login, ask the bot to mark the login inputs and use
`browser_secure_entry` from the owner's DM. Messenger opens the returned
secure form. The browser service performs the fill and Harness resumes the
waiting turn with the status. For the local web app, set
`TLON_BROWSER_VIEWER_DEV_ORIGIN` to the browser service's viewer origin.
`VITE_AGENT_SHIP_OVERRIDE` can select the fake bot for a local web test when
its ship is independent of the fake owner. Use `browser_approve_login` to
review a Vault login, `browser_connect_wallet` to connect Stripe Link, and
`browser_request_payment` to review a checkout. Link connection and purchase
approval each use their own card and result.
The payment card uses the app's browser service endpoint, set by
`VITE_BROWSER_SERVICE_ENDPOINT` on web.

Run `just test-js kernel-browser-conformance` from a checkout with a short
pier path. The test opens the bot’s cart from the card in the owner’s DM,
changes the cart, and checks that the bot sees the change after handback. A
simulated Link approval lets the bot submit the order once and report the
merchant’s confirmation number in the DM. The same run covers secure entry,
Link connection, authorization, and form revocation. With only the ship's MCP
proxy configured, it also verifies the owner's browser share and secure entry
after a saved-login lookup fails. It runs scheduled prompts in a DM and a
channel. It checks that channel takeover and wallet cards go to the owner DM
and the wallet result resumes the channel. It uses two fake ships, a local
MCP fixture and a scripted model. For two already-running disposable ships, map
`browser-session-harness-fixture.test.tlon.systems` to `127.0.0.1` on the test
process's host and both ships. With fresh Harness state, set `SHIP_URL`,
`SHIP_COOKIE`, `PEER_URL`, `PEER_COOKIE` and `TEST_NEST` (a shared chat channel)
and run
`node tests-js/kernel-browser-conformance.mjs`. The test runner configures
this mapping automatically.

For the opt-in model check, run the following from `packages/harness`. It
uses the owner tools captured by the fake ships, the local Kernel wallet
schemas, and the Harbor Outfitters test merchant in headless Chromium.
Start Ollama locally with `gemma4:12b` installed. Supply a Kernel service
checkout with its dependencies installed, the `tlonbot/tests` directory, and
a local image built from its `dev/Dockerfile.owner`. The merchant counts
every submit attempt, including rejected attempts before approval. A passing
run requires one approved submission and a reply containing the merchant's
order number. This matters for site-saved cards because the merchant's normal
submit button is accessible to the browser before the bot requests approval.

```sh
HARNESS_BROWSER_OWNER_TOOLS=.test-run/js/kernel-browser-owner-tools.json just test-js kernel-browser-conformance
node tests-js/kernel-browser-provider-smoke.mjs .test-run/js/kernel-browser-owner-tools.json "$KERNEL_DIR" "$TLONBOT_TESTS" "$OWNER_IMAGE"
```

## Native tests

In Dojo on a development desk:

```text
-test /=harness=/tests
```

Full-agent reload, endpoint fixtures and the 32K-document benchmark live in
`tests-integration` and are excluded from the default assembled desk. To include
them, build with:

```sh
just heavy=true install-dev /path/to/test-pier/harness
```

Commit the mounted desk, or use `just heavy=true push zod` on a fake ship, which
commits it, then run a test, for example:

```text
-test /=harness=/tests-integration/harness-reload
```

Live hosting, turn and read benchmarks, and the reliability soak, refuse to run
without `HARNESS_HEAVY_TESTS=1`. This opt-in does not impose a disk quota: choose
and monitor a dedicated test ship explicitly. Offline Node tests need no opt-in.

For runtime performance characteristics and benchmark instructions, see
[performance](performance.md).

### Saved state across upgrades

`tests/harness-upgrade.hoon` holds populated saved states: `populated` for
`%harness`, `populated-8` for `%harness-tlon` (with `populated-7`, its frozen
`%7` predecessor) and `acp-populated` for `%acp`,
with the unowned hand `unowned` for owner initialization. In a populated
state every field holds a value that is not its default, and every collection
has an entry whose fields are set. `test-populated-state-is-populated` checks
only top-level fields and the nested records it can recognize. It does not
look inside collection entries, units or records that start with a tag, so
give those entries non-default values by hand. Each historical
shape is a projection of the populated state. Each test loads its input
through the real load arm and compares the whole result with an expected
value: the input with that path's transformations applied.
`tests/harness-tlon-upgrade.hoon` and the reload tests in `tests-integration`
import these fixtures; they are not copied.

When you add a field to saved state, give it a distinct value in the fixture,
and in the collection entry if it sits inside one. A field that can only be
saved at its default goes in `deliberate-defaults`, with the reason.

When you change a type that saved state embeds, including a root-desk
structure such as `nest:c`, freeze the old definition, and every type it
uses, next to each saved shape that refers to it. Build that migration's
historical test inputs against a frozen copy of the predecessor type that the
test owns, not against the production declaration. A historical branch left
pointing at the new type then fails its test.

When you add a migration step:

1. Freeze the shape being replaced under its own name, beside the agent's
   earlier shapes, and give the new shape the next version tag. The head's
   shapes are `state-1` onward in `sur/harness-store.hoon`, where
   `current-state` names the newest and `any-state` is the union of the
   tagged shapes; the Tlon hand's are `state-0` to `state-8` in
   `lib/harness-tlon-migrate.hoon` and the current `state-9` in
   `sur/harness-tlon.hoon`. Each of the head's tagged shapes is written out
   in full and names the frozen types of `sur/harness-ver.hoon`, never the
   live ones: when a type the saved shape embeds changes, add the next
   version there, holding the types that changed, and have the new shape
   name it. The head's shapes before `state-1` (`state-0`, `state-p0`,
   `state-m0` and the others) were all saved under `%0` and are told apart
   by their fields; no new shape joins them, and `+envelope-0` brings any of
   them to `state-0`. The head's load then steps through a flat ladder, one
   line per tag, so a new head step is one arm from `state-N` to the next,
   one line in the ladder and one entry in `any-state`. Code outside the
   load names `current-state`, not a numbered shape.
2. Move the populated fixture to the new shape, with a distinct value in
   every new field. Add a projection of it onto the frozen shape as the new
   step's input, beside the others in `tests/harness-upgrade.hoon` or
   `tests/harness-tlon-upgrade.hoon`. Where the step drops or re-keys data,
   the projection writes the old form by hand.
3. Write the expected value as that step's transformation of the input.
4. Delete one field copy from the step and check that its test fails.

`tests-js/upgrade-conformance.mjs` checks one real upgrade on `~zod`. For it,
`scripts/test-js.sh` builds the desk of a base tree-ish, `UPGRADE_BASE`. It
defaults to `HEAD`, so a local run upgrades from the last commit to the
working tree's build. CI sets the branch a pull request merges into, the
commit a push to develop replaced, or for a manual run the previous commit.
The script commits the base build over cleared, suspended agents, so no agent
runs until the desk is revived, and `%harness-tlon` starting then shows the
base build works. It seeds them with the base tree's copy of the script and
commits this build over the seeded state. Each commit must raise the desk's
revision by one; for this build's, that also shows the agents loaded the seeded
state, since Clay keeps the old desk when an agent cannot load its state. Each
agent must have reloaded exactly when its built code changed, and this tree's
copy of the script then checks every seeded value that Harness reads back, key
by key, against the manifest the seed wrote; provider keys, which no read
returns, are not checked. Identical desks record `pass (no desk change)`. A
base that differs and lacks the script fails: choose a base that contains it.
After a failure the script puts the ship back on this build, clearing the
agents first if the ship ran the base, and stops the run only if that fails.
Then, and after identical desks, the agents are cleared, as for any other
script; after a passing upgrade they keep the upgraded state. Either way this
tree's script then seeds afresh and checks its own manifest. The seed enables
the Tlon hand with `~lux` as its owner, has `~lux` send it a DM command, which
calls no model, and adds a reminder from that conversation, so a head whose
load asks the adapter something meets the base's adapter. If that adapter
cannot answer, the head commit is refused. The check reads the reminder's saved
state and forces no poll, so `active` after the upgrade does not show that the
upgraded adapter still authorizes it. The seed's `tlon.dm.*` and
`schedules.tlon.*` keys are `newer` keys. When saved state gains a value that
an interface can set, seed it and add its key to the script's `newer` keys; it
moves to `baseline` once every long-lived branch (`develop`, `staging` and
`master`) seeds it.

## Back up and restore Harness

Use a matching pair of Gall eggs from the same ship and desk. The head owns
history, memory, skills, workspace metadata, schedules and delivery receipts.
The Tlon hand owns the corresponding conversation routes and permissions.
Keep native Notes and Groups data in their own backups. Treat the eggs as
secrets. They contain private messages, provider credentials and MCP headers.

Capture both agents in one local strand. This writes `harness-backup.jam` in
the pier's `.urb/put` directory. Move it to protected storage before the next
export.

```hoon
=/  m  (strand ,vase)
;<  our=@p  bind:m  get-our
;<  hand=egg-any:gall  bind:m  (scry egg-any:gall /gv/harness-tlon/$)
;<  head=egg-any:gall  bind:m  (scry egg-any:gall /gv/harness/$)
=/  data  (jam [hand head])
;<  ~  bind:m  (poke [our %hood] %drum-put !>([/harness-backup/jam data]))
(pure:m !>((met 3 data)))
```

Restore on a destination without Harness running.

1. Restore Groups and Notes using the Groups desk that checks the requester
   of each pending Steward command on replay. **Before installing Harness**,
   pause Steward and Chat in the dojo. Leave agents that are already paused
   alone.

   ```hoon
   |rein %groups [%.n %steward]
   |rein %groups [%.n %chat]
   ```

   Check that `.^(? %gu /=steward=/$)` and `.^(? %gu /=chat=/$)` both
   return `%.n`. The fresh hand on a moon can accept the sponsor's DM or
   receive a pending task before the saved owner and policy take effect.
2. Install Harness fresh and keep clients disconnected.
3. Set any destination credentials as described below and import the pair.
   Keep both agents paused until the restore receipt matches.

A populated head or hand refuses replacement. Configuring Context Lens
(including opting out), enabling Dreaming or removing the discovered MCP
proxy counts as a configuration change. A fresh moon can restore an owner
different from its sponsor. Setting an owner explicitly on the destination
prevents restore. Peer grants, including access to saved skills, refresh
after the restored hand commits.

Harness removes interrupted skill rehearsal sessions and retains ordinary
subagent transcripts. The destination keeps its ACP connections and sequence numbers. The
source's ACP queues, browser sessions and HTTP requests stay on the
source pier.

To use the backup's credentials, leave the destination's provider keys empty.
To use destination credentials, set all required keys with
`harness/credential/set` before import. Harness keeps that entire set.
Run the following from `packages/harness` in Bash for an OpenRouter key on
a fake `~zod`. For a mounted pier, export `CLICK=scripts/click` and replace
`zod` with the pier path.

```bash
read -rsp 'OpenRouter API key: ' key
printf '%s\n' "$key" | jq -Rc '{provider: "openrouter", key: .}' |
  scripts/harness/acp-call.sh zod harness/credential/set
unset key
```

Use `just provider` only after restore. It also sets model defaults, which
makes the destination ineligible for import.

In a local strand, bind `data=@` to the **trusted** jam from the export. Only
use a backup whose origin and integrity you verify. The hand stages its egg
without taking action. The head prepares its state and waits for the hand to
accept the same ticket before releasing any effects. Check the head's receipt
after the local pokes settle. A poke acknowledgement alone confirms admission.

```hoon
=/  [hand=* head=*]  ;;([* *] (cue data))
;<  ~  bind:m  (poke [our %harness-tlon] %egg-any [-:!>(*egg-any:gall) hand])
;<  ticket=(unit @uv)  bind:m  (scry (unit @uv) /gx/harness-tlon/restore/noun)
?>  ?=(^ ticket)
;<  ~  bind:m  (poke [our %harness] %egg-any [-:!>(*egg-any:gall) head])
;<  ~  bind:m  (sleep ~s0)
;<  receipt=(unit @uv)  bind:m  (scry (unit @uv) /gx/harness/restore/noun)
?>  =(ticket receipt)
(pure:m !>(%restored))
```

If the receipt is missing or differs, keep both agents paused while you
investigate. After `%restored`, resume only the agents you paused. Bring
Chat up first and restart the hand so it checks pending invitations under
the restored policy. Then resume Steward.

```hoon
|rein %groups [%.y %chat]
|rein %harness [%.n %harness-tlon]
|rein %harness [%.y %harness-tlon]
|rein %groups [%.y %steward]
```

The hand waits for Steward to confirm the restored owner before subscribing
to task edits, even with a live lease. Steward rejects pending commands
from other owners. If Harness owns the task list, its schedules replace
the mirror, including when the last task has been deleted.

The hand reconnects to live feeds and starts reading Activity at restore
time. It accepts pending DMs from trusted senders and skips posts from
before the restore. Check `harness/tlon` for connectivity and verify the
owner and grants. A disabled hand stays disabled. Review uncertain deliveries
and outstanding Notes writes before retrying. For a matching Tlon send,
the `harness/hand` effect keeps the message or Notes request ID in
`externalId`. The uncertain receipt also includes the destination before
the ID when known. Check that destination before resolving the effect.

A snapshot cannot tell whether a message or write completed on the source
pier after export. For an uncertain notebook creation, Harness observes
both the notebook receipt and the first note's receipt without sending
either write again. For a confirmed `/work` action, the matching receipt
also settles `/work result`. While the receipt is pending, the operation
can block other document changes. If the watch closes, `/work result`
reports that observation stopped. The request stays open for a receipt.

Call `harness/workspace` with `{"action":"notes-status"}` and inspect the
notebook for the change. Use `pending.id` to resume observation, for example
`{"action":"notes-resume","args":{"id":"0v1"}}`. This watches for a receipt
without repeating the write.

If no receipt is coming and you want to stop observation, use the same
`pending.id`. The separate
`pending.requestId` identifies the native Notes request. For an operation
with ID `0v1`, call `harness/workspace` with
`{"action":"notes-release","args":{"id":"0v1","confirm":"release 0v1"}}`.
This releases the pending operation without undoing any write.

The hand requests revocation of outstanding secure-entry forms and wallet
requests that have a saved URL or request ID. Inspect the external service
before retrying. Revocation cannot undo an action that already completed.

Connected runners keep their event sequence. A runner reconnecting from its
saved cursor receives cancellations even for acknowledged prompts. If the local
journal is ahead of the backup, the ship can reject a connection or result
with HTTP 409. Stop the runner, keep its journal and inspect local work for
effects that already happened. Revoke the old connection in Settings →
Providers → Connected agent. [Pair a new connection](../acp/README.md#connected-agents-claude-code-codex-and-acp)
with its own key and an unused `--state` path. Select it in the affected
conversation or channel settings before sending more work.

An interrupted owner review discards its temporary conversation so the
next review can run. A destination with custom reviewer wording refuses
an import to protect those instructions.

Future timers keep their deadlines. Expired one-shot timers lapse and
repeating timers restart from restore time. Overdue reminders and bounded
schedules pause for review and their run bindings reject new inputs.
Unbounded schedules advance to their next future run. A pending Steward
pause, deletion or edit that disables a task also pauses the job and fences
its run binding before the scheduler wakes. This includes a disabled create
awaiting its final pause. In-flight turns close with a cancellation record
and queued inputs stay in the ledger as cancelled.

## Live conformance

Use disposable test ships. Read a fixture's header and environment options
before running it: some tests change defaults, permissions, profile fields or
storage; some suspend agents; some make paid provider calls or leave native
messages and durable audit records.

The common invocation is:

```sh
SHIP_URL=http://localhost:8081 SHIP_COOKIE=/path/to/auth-cookie.txt \
  node tests-js/conformance.mjs
```

Keep cookie files private, use unique fixtures, and run conflicting settings
tests separately. Cleanup cannot erase remote messages or retained audit records.

### Turn tracing and run health

Use a dedicated fake ship with the current Groups and Harness desks. Start a
local OTLP/HTTP collector that exports logs to Loki and spans to Tempo.
`grafana/otel-lgtm:0.11.16` provides the collector, both stores and Grafana.
With the collector in the ship's network namespace, configure the ship in Dojo:

```hoon
:logs &log-action-1 [%set-otel `'http://127.0.0.1:4318/v1/logs']
```

Run the fixtures from the Harness package in the fake ships' network namespace.
They use a scripted model on loopback, Loki on port 3100 and Tempo on port 3200.
Pass the ship URLs, Netscape cookie filenames and bot pier as arguments:

```sh
node tests-js/turn-tracing.mjs http://127.0.0.1:9090 zod.cookie
node tests-js/run-health.mjs http://127.0.0.1:9090 zod.cookie http://127.0.0.1:9091 nec.cookie zod
```

With that exporter configured on the JS test ship, the proactivity fixture
can also query Loki and Tempo. Run each case in its own time window:

```sh
for outcome in selected discarded skipped; do
  PROACTIVE_TRACE_OUTCOME="$outcome" just test-js '^proactivity-conformance$' || exit 1
done
```

The tracing fixture follows repeated ACP prompts from Loki to distinct Tempo
traces. It also checks HTTP 402 and 429 responses, two rejected calculations in
one tool batch and an asynchronous HTTP tool call. The native
`harness-model-routing` suite feeds the head a 429 and a successful backup
response, then checks that both attempts have distinct span IDs and share
the completed turn as their parent. It also covers device-login renewal
failure followed by a successful backup, and a subagent's failed first attempt.

Harness checks whether the local `%logs` agent is running before sending
telemetry. Turns can complete while it is stopped. Structured logs identify
the observing ship in `src`, including when a remote peer answers a tool call.
With OTLP enabled, the two plain ACP turns in the tracing fixture each sent
five log requests and two span requests. A Messenger reply in the health
fixture sent eight log requests and two span requests. Queuing a second
message added one log request. At the default volume, `%logs` also starts a
PostHog export for each of those log records.

The records that describe how a conversation's turn went carry its progress:
`harness.turn.completed`, `harness.turn.halted`, `harness.turn.cancelled`,
`harness.inference.failed`, `harness.compaction.failed`,
`harness.inference.fallback` and `harness.inference.images-refused`. `steps`
counts the model answers since the latest admitted input, including the
answer being recorded. `at_limit` is true past the step limit, or when the
failed or cancelled request was the turn's last step. `scheduled` says whether
the conversation is a schedule's run; false does not mean a person was
waiting, since subagent, peer and quiet turns are unscheduled too. An input
admitted while the last step's request is out starts a new count. Trace
and delivery records (`harness.run.*`, `harness.model.attempt`,
`harness.tool.execution`, `harness.schedule.started`, `harness.handoff`,
`harness.delivery`) and spans do not carry these fields. A completed turn's
`stop` is `stop`, or `length` for an answer cut off at its output limit with
no tool calls.

The health fixture uses a second ship to send messages and exercises scheduled
prompts, intentional silence and an execution failure. It queues a second DM
behind a held model response and suspends the Messenger hand to check that a
settled reply stays visible in the outbox. For another DM it holds the model,
then suspends Chat. The same trace moves from the model to the outstanding
send and disappears from the in-flight table when Chat resumes and the hand
confirms delivery. The fixture prints its time range and a
timestamp at which the send was still waiting.

Import the dashboard into the local Grafana instance with its `loki` and
`tempo` data sources:

```sh
node fixtures/observability/dashboard.mjs |
  curl --fail-with-body -H 'Content-Type: application/json' \
    --data-binary @- http://127.0.0.1:3000/api/dashboards/db
```

The dashboard groups settled interactive turns by result and scheduled model
prompts by hashed schedule identity. Literal reminders have no model execution.
Owner proactivity reviews have their own outcome and delivery panels. The
review trace ends when the model turn settles. A selected review’s
`delivery_trace_id` joins it to the hand ledger’s receipt for the DM.
Duration includes queue time between admission and settlement. Delivery
requests and receipts are Loki records with the turn's trace ID. The root
span in Tempo ends at execution settlement. Intentional silence requests
zero sends, while a failed execution can deliver a failure notice. The latest
requested attempt and its most advanced receipt determine delivery status.
Missing acknowledgements stay
uncertain. Untracked notices and operator reconciliation are outside this
measure. Each unhealthy run links to its Tempo trace.

The release panels break down hand turns by surface and speaker, tool recovery
and browser results. The speaker comes from the Tlon hand observation. A
scheduled turn always has the system role. `harness_commit` on settled runs
comes from the Harness desk's `commit.txt`, stamped at publication. Local
builds report `unknown`. The separate `commit` field is stamped by Groups.

Scheduled failure counts include notices that were successfully delivered.
Authentication failures with zero recorded model attempts are grouped by ship
and Harness build. Check the scheduled session's provider credentials and
available fallbacks first. A missing credential can stop a run before a request
is routed. The counter alone cannot identify the credential or prove expiry.

Run `node tests-js/release-dashboard.mjs` with an empty disposable Loki on
loopback port 3100. It writes synthetic events and checks all panel queries,
including a retry, a missing acknowledgement and a delivered failure notice.

The in-flight table refreshes every five seconds. It shows the oldest open
turns first, with age measured from input acceptance. A queued hand input,
a dispatched model request, a tool batch, a reply waiting for the Messenger
hand, and a send waiting for its receipt each have distinct stages. Use a
time range that includes the input and its transitions. Stage records appear
in Loki as the work happens. Tempo receives each span when its operation ends.

For confirmed Messenger replies, the timing table splits the total into time
queued before execution, time executing and time from settlement to the hand
receipt. Confirmation records the hand's acknowledgement. Scheduled prompt
start delay measures the interval from the scheduled due time to admission
on the ship, including a late wake. It appears once the scheduler admits the
prompt.

To investigate a late prompt, filter Loki by `schedule`. Compare the
`occurrence` on `harness.schedule.started` across starts. The same schedule
and due time produce the same occurrence even if a second admission gets a
new trace. Compare `due_ms` with the scheduler's shared `wake_ms` and
`started_ms`. The wake reason distinguishes a timer from maintenance during
another event. Look for `previous_input`, `previous_admitted_ms` when still
in the ledger, and `next_due_ms` when the schedule remains active.

`harness.schedule.deferred` reports a stopped adapter, busy run or full
ledger once per change in blocker or due time. `harness.schedule.changed`
records prompt creation, edits, state changes and deletion. Check the same
ship's `harness.scheduler.loaded` for the first poll after reloading saved
schedules or a committed restore. It counts active and already due jobs, including
reminders. `default_preflight_passed` records the same local check on the
ship defaults as the heartbeat's `provider_configured`. OpenRouter can pass
this check without a key. A run can also select a different credential.

Follow the trace ID into Tempo for credential diagnostics. A
`harness.credential.failed` child span gives the provider, model, credential
slot, fallback reason and local error text. A `preflight` failure can occur
before any model attempt. A `renewal` failure includes the HTTP status
when a response arrived. Both remain visible when a backup model succeeds.
Failed turns and model requests include a safe failure message, stage,
fingerprint and HTTP status when known. On a 401 or 403, `auth_hint` records
a recognized marker for an invalid key, expired token or insufficient scope.

These diagnostic fields travel only on spans to the OTEL endpoint configured
in `%logs`. Restrict trace access at the collector and in Grafana. The
companion logs also go to PostHog and omit the diagnostic fields. Keep
arbitrary provider bodies, credentials, headers, prompts and model reasoning
out of both paths.

To investigate tool failures, search Loki for
`{service_name="/gall/harness"} |= "harness.tool.error "`. Group identical
results by `error_fingerprint`. Use `trace_id` and `span_id` to find the
corresponding `harness.tool.execution` span in Tempo, even when a later
retry succeeded.

When present, `error_message` contains the first diagnostic line (up to
512 bytes plus a truncation marker). Browser HTTP failures report the
status code. Browser RPC and MCP failures use `error.message` or
`result.structuredContent.error.message` when the envelope is available.
Computer actions that return flattened text report the failure category
without `error_message`. The fingerprint still covers the full result.

Each failed tool span requests one additional info-level log through
`otel_log_event`. The Groups `%logs` agent sends it directly to the OTEL
collector. Older agents ignore the request and still export the span.
Continue counting calls with `harness.tool.execution`. That event also
goes to PostHog and excludes the message and fingerprint.

The model attempts panel groups requests by provider, model, route and outcome.
The first dispatched request is `initial`, including when a candidate was
skipped before dispatch because it lacked credentials. A 402 appears as
`credits` and a 429 as `rate-limit`. A request dispatched to a backup model appears
on the `fallback` route. Retrying without rejected images keeps the original
route label and records both attempts. Each `harness.model.attempt` span and
record includes its elapsed time and, when the provider reported usage, its
`prompt_tokens` and `completion_tokens`. OpenRouter attempts retain
`provider=openrouter` and include `inference_provider` when OpenRouter
identifies the upstream provider in the response.

Use `request_kind` to separate `turn` and `compaction`. The dispatch records
`estimated_input_tokens` as the outgoing JSON body size divided by four,
rounded up. This includes tool definitions and any encoded media. The
admission check can instead use the last reported usage plus new history.
On turns, `pruned_bytes` measures the tool text saved beyond previews, before
JSON escaping. It is omitted if the session changed during the request.

Provider-reported `cache_read_tokens` and `cache_write_tokens` are optional.
A missing field means unknown. Zero is an observation. `uncached_input_tokens`
is native Anthropic ordinary input, or total input less reads for Chat and
Responses (which can include writes). Use `prompt_tokens` for the full
context footprint. Never add reads or writes to that total. OpenRouter
`cost_usd` is the reported cost of the attempt.

Run `just test-js '^prompt-cache-conformance$'` to compare the message bytes
and shared prefix of successive requests with the same previews kept or
pruned. The local provider measures prefix changes only. For live comparisons
hold model, upstream, workload and warm-up fixed. Compare the sum of reads
divided by the sum of prompt tokens on attempts reporting both. Sum costs
over all attempts, including summaries, retries and failed tasks, then divide
by completed tasks. Report missing cost coverage, end-to-end latency and the
fraction of tasks hitting a context limit alongside that figure.

When a model request fails, the attempt records the routing decision in
`fallback_decision` (`taken`, `skipped`, or `retry_without_images`). For example,
a timeout with `fallback_reason=not_configured` had no backup configured.
`exhausted` means the last dispatched backup had no further routes.
`output_streamed` means output had already started. When several candidates
are rejected, the reason describes the last rejection, such as
`missing_credentials`, `privacy_policy`, or `context_limit`. A decision to
try another model does not predict whether that request will succeed.

Each `harness.tool.execution` span and record includes its elapsed time,
active `model`, and `subtool` for known Tlon actions and allowlisted Kernel
operations through the direct registration or the registered local MCP
proxy, including wrapped calls. Other MCP calls and
unknown actions share the label `unknown`. Errors include an allowlisted
`error_kind`. A missing action reports `arg=action`. For Tlon validation
errors, `arg` identifies the field when the diagnostic starts with a known
missing or invalid argument prefix. Only fixed field names are emitted
in `arg`. Companion logs exclude error text and argument values.
`harness.run.settled` and the root `harness.turn` span also carry `surface`
(`dm`, `group`, `thread`, `club`, `acp`, `internal`), `actor_role` (`owner`,
`member`, `peer`, `subagent`, `system`), `is_subagent`, rolled-up
`total_prompt_tokens`, `total_completion_tokens`, `model_attempts`,
`tool_errors`, and `tool_recovery` (`none`, `self_recovered`, `abandoned`,
`repeated_abandoned`, `terminal`). A turn counts as `self_recovered` when every
identified tool and subtool pair that failed later succeeded in the same
turn. An unknown operation cannot establish recovery. Browser retries must
also match the hashed session when present. This heuristic cannot establish
that the later call solved the original problem.

#### Browser telemetry

Use `trace_id` to follow a turn and `browser_session` to follow a browser
across turns on one ship. The latter hashes the session handle from the
create receipt or a later call. It is absent when the handle is unavailable.
A session can span multiple user requests. A turn can use several sessions.

- `harness.run.stage.waiting_on_tool` and `harness.tool.execution` carry
  `browser_operation`, `browser_family` and `browser_route` (`direct`, `local`
  or `tlon`) for recognized calls. Waiting starts when the model asks for
  the tool, even if the head then refuses it. Filter creation latency to
  `browser_session_create` and group action latency by operation.
- `browser_result` distinguishes `ok`, `http-error`, `rpc-error`, `tool-error`
  (MCP `isError`), `error`, `cancelled`, `uncertain`, `unknown` and `returned`.
  An unreadable envelope or one over 256 KiB yields `unknown`. MCP tool results
  require a `content` array and a boolean `isError` when present. Violations
  yield `unknown` and leave earlier errors unresolved. The computer
  projection strips the original envelope and hand tools can return an
  owner's decision. Their ordinary receipts yield `returned`, which cannot
  demonstrate recovery. Use the hand's decision for the actual handoff outcome.
- `%harness-tlon` emits `harness.browser.handoff` at request, card
  acknowledgement when applicable, and resolution. Join `browser_handoff`
  to the corresponding tool execution. `duration_ms` is cumulative from
  receipt of the request. Compare the accepted card with resolution to
  separate preparation from time waiting for the owner and polling.
  `browser_phase` identifies where the hand was in the protocol. Filter
  `stage=resolved` before counting outcomes such as `filled`, `approved`,
  `shared`, `cancelled`, `expired`, `failed` or `uncertain`. Sharing confirms
  the card acknowledgement only. Approval does not confirm a purchase.
- Only browser turns add `browser_calls` and `browser_handoffs` (requested
  calls), `browser_errors` (failed receipts), `browser_unresolved` (distinct
  operation/session pairs still missing a confirmed retry) and
  `browser_unknown` (unknown or uncertain receipts) to `harness.run.settled`
  and the root span. Settlement replays the journal against the current MCP
  registry, so a registry change mid-turn can affect attribution. Duration
  and token totals cover the whole turn. A normal reply, session release or
  absence of tool errors cannot establish that the user's task succeeded.

Browser metrics and shared logs exclude raw session and request handles, URLs,
scripts, page text, screenshots, form values and wallet details. Keep hashes
in structured fields, outside metric labels.

When the ship observed the full turn, the settlement and root span split out
`queue_ms` before execution, `model_ms` across all model requests including
fallback and compaction, and `tool_wait_ms` across tool batches. Parallel
calls count once from dispatch until the last one finishes. Other work and
rounding can make these numbers add up to less than `duration_ms`. The ship
omits the breakdown when a reload interrupts the clocks.

Compactions emit
`harness.compaction.completed` with `reason`, `before_tokens`, `after_tokens`,
`duration_ms`, and token usage. The reason is `manual` for a `/compact`
command, `size_recovery` after a provider size rejection in the same turn,
and `threshold` otherwise.

`%harness-tlon` emits
`harness.approval.requested`, `harness.approval.resolved`,
`harness.input.refused`, and `harness.adapter.rejected` (for refused Steward,
schedule-feed, refusal-notice, and publication acks), and both `%harness` and
`%harness-tlon` emit an hourly `harness.heartbeat` readiness record. The
`%harness` heartbeat counts all retained hand bindings, including disabled
bindings and those created for schedules.

A synchronous Hoon tool completes in one Gall event, so its measured duration is
zero. Timing starts are transient across desk reloads. The trace omits
unfinished operations whose start was lost, and newly dispatched requests can
resume the same trace.

A native message sent while a model request or tool call is pending joins
the active trace. The operation keeps its original start time and parent.

An explicit retry after a terminal failure starts a new trace. Its root span
and settlement carry `retry_of_trace_id`, the original turn's trace ID, even
after multiple retries. Each retry counts only its own attempts and tokens.
A native retry of a failed ACP prompt records its own settlement, even after the ACP
client has received the original failure. Automatic
model fallback and repeated retry requests while a model call is pending
stay on the current trace. A scheduled retry shares its trace ID with its
delivery records. If a native retry spans a desk reload, its ID survives,
but its measured duration starts at the first observation after reload.

### Practical goal acceptance

`tests-js/work-goal-practical.mjs` gives one supply-planning request to a real
agent through a file-backed hand. Two local development ships use their
configured HTTPS model providers and real HTTP tools. The runner serves input
data, not model responses: confirmed prices remain unavailable until a future
time. Agents must create and complete the home project's jobs, get a mutually
trusted peer to independently check the work, and arrange a one-time scheduled
agent to deliver the final recommendation without another user prompt.

```sh
SHIP_URL=http://127.0.0.1:8092 SHIP_COOKIE=/private/home.cookie \
WORK_GOAL_REAL_MODELS=1 \
WORK_GOAL_PEER_URL=http://127.0.0.1:8093 \
WORK_GOAL_PEER_COOKIE=/private/peer.cookie \
WORK_GOAL_HOME_SHIP='~home-ship' WORK_GOAL_PEER_SHIP='~peer-ship' \
  node tests-js/work-goal-practical.mjs
```

Use actual ship names and a pair without an existing peer conversation.
To reuse test-owned history, set `WORK_GOAL_PREVIOUS_REPORT`; the runner checks
matching ships and unchanged inputs, then measures new work against that baseline.
It preserves history and token accounting.

`WORK_GOAL_HOME_MODEL` selects a model for the coordinator and scheduled worker,
leaving defaults and the peer model unchanged. Reports identify the models;
keep failed runs alongside successful comparisons.

This test makes paid calls and temporarily grants Workspace, Peers, and Curl in
both directions. It requires fresh discovery responses before starting. Do not
edit trust concurrently. Cleanup restores grants, disables the hand, and cancels
test schedules and executions; conversations, work records, and evidence remain.

The quote opens ten minutes after setup, leaving time for real model latency;
`WORK_GOAL_QUOTE_DELAY_MS` accepts 60,000–600,000 milliseconds. The request gives
an explicit follow-up window, and the runner stops after eight further minutes.
Signals cancel the fixture's work and preserve its evidence. The independent
oracle checks the initial total, final quantities, shipping and budget shortfall.
Acceptance requires one delegation without resending, authenticated peer task
ownership, a scheduled worker starting within two minutes of quote release,
completed tasks, delivered output, and no internal IDs in human replies.
The runner supplies no task updates, model answers, or manual schedule triggers.

The request names the peer, specifies three deliverables, and asks for a timed
follow-up. This tests executing that plan, not discovering collaborators or
decomposing a vague goal. A pass applies to the recorded model pair and workflow.
Inspect both messages against the sources: the numeric oracle does not check
every prose claim.

| Boundary | Fixtures |
| --- | --- |
| ACP and sessions | `conformance.mjs`, `conversations-conformance.mjs`, `session-history-conformance.mjs` |
| Work inbox | Read-only `inbox-conformance.mjs`; native `/tests/harness-inbox` and `/tests-integration/harness-inbox` (see [inbox](inbox.md)) |
| Project access | `project-client-conformance.mjs`; native `/tests/harness-workspace-maintainer`, `/tests/harness-project-client`, `/tests-integration/harness-project-client` (see [project access](project-access.md)) |
| Request to reviewed reply | `social-workflow-conformance.mjs`: owner-directed local workflow with synthetic model and delivery sink (see [workflow and limits](social-workflow.md)) |
| Human work controls | `work-control-conformance.mjs`: text-only hand authority, exact previews, task creation, native Notes review, and model-text non-execution (see [conversation work management](work-control.md)) |
| Commands and settlement | `command-conformance.mjs`, `cancellation-conformance.mjs`, `settlement-conformance.mjs` |
| Conversation hands | `hand-conformance.mjs`, `hand-operations-conformance.mjs` |
| Context and recall | `compaction-conformance.mjs`, `lcm-conformance.mjs` |
| Provider authentication | `openai-auth-conformance.mjs` |
| Resource grants | `clay-scopes-conformance.mjs`, `mcp-scopes-conformance.mjs`, `rehearsal-conformance.mjs`, `owner-grants-conformance.mjs` |
| HTTP and search | `fetch-conformance.mjs`, `curl-conformance.mjs`, `searxng-conformance.mjs` |
| Peer work | `peers-conformance.mjs`, `peer-rpc-conformance.mjs`, `peer-tool-client-conformance.mjs` |
| Sustained operation | `reliability-soak.mjs` (local-only; application reads by default, bounded synthetic work opt-in) |
| Tlon | See the [Tlon testing reference](tlon.md#testing) and feature-specific fixtures |

`acp-subscription-conformance.mjs` needs `navigator.locks`, which Node 22 lacks; Node 26 works.

Script filenames in the table are under `tests-js/`; native and browser tests
show their own paths.

A fake ship does not apply the host, scheme and port checks of `curl` and
`http_fetch`, so the HTTP conformance scripts can reach their local fixture
servers.

See [sustained operation and recovery](reliability.md) for workload bounds,
fault coverage, interrupted-run evidence and the separate cold-start/restart
checks. Run `node --test tests-js/reliability.test.mjs` without a ship.
`conformance.mjs` uses ship-configured inference, or a local provider with
`CONTROLLED_MODEL=1`, and checks independent clients, admission and session behavior. It is not a complete installation or ACP
specification-conformance suite.

Hand conformance uses real inference, or a local provider with `CONTROLLED_MODEL=1`,
with simulated external publication; it is not a Tlon connector test. Hand operations conformance uses a local model fixture
and fixture destinations for recovery, export and retirement.

Context fixtures use local deterministic providers and temporarily select
summary settings. Run them alone. The
[context reference](context-and-memory.md#verification) distinguishes those
checks from the paid-provider smoke test.

## Measure the right boundary

Measure prompt admission, provider completion and external publication separately.
For responsiveness, also inspect maximum event-loop work, replay cost, loom
growth, idle traffic and behavior under concurrent sessions. An asynchronous
request does not make Hoon CPU work preemptible.

`tests-js/performance-read-benchmark.mjs` performs read-only timings through the
browser transport, including idle request counts. Supply `SHIP_URL` and
`SHIP_COOKIE`. Optional `BENCH_BASE=<git revision>` compares that revision's
client with the worktree in both execution orders. It sends no prompts or
configuration writes and closes temporary ACP connections.

Record hardware, runtime, dataset, and warm/cold conditions. The native corpus
benchmark measures index construction and queries separately; use live tests
for end-to-end responsiveness and external results.
