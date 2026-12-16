# AGENTS.md — Harness

Harness runs AI agents on an Urbit ship: a Hoon desk (`desk/`, agents `%harness`,
`%harness-tlon` and `%acp`) plus an ACP stdio adapter (`acp/`) and JavaScript
tests (`tests-js/`). Its Tlon hand talks to the ship's Groups agents through
their versioned marks. Start with `README.md`; architecture, protocols and the
development guide live in `docs-refs/` (`docs-refs/development.md` for builds
and tests).

## Hoon

General Hoon and Gall rules live in [`desk/AGENTS.md`](../../desk/AGENTS.md)
and [tloncorp/hoon-reference](https://github.com/tloncorp/hoon-reference) (if
you have a local checkout). Check them before writing or modifying desk code
here. In particular:

- A `.^` scry crash (unrunning agent, missing path, or endpoint returning `~`)
  **cannot be caught in userspace** with `mole` or `mule`. Check that the
  target agent is running with `.^(? %gu /=agent=/$)` (answered by Gall
  itself, so it cannot crash), then guard per-item reads with a deeper `%u`
  or list/directory scry that the agent is known to serve.

## Build and test

Run these from `packages/harness`. They need `just`, `yq`, `git`,
`rsync`, `python3` and, for fake ships, `jq` and podman or docker (podman when
both are usable; `CONTAINER_RUNTIME` picks one). `just provider` also needs
`curl`. `just test-js` runs Node and its ships in a container, so it needs no
`node` on the host.

- `just fetch`: the repository justfile's `fetch` copies the files listed in
  `desk-deps.yaml` into `desk-deps/`, and git checks the %mcp repository out
  into `mcp/` at the commit the root `desk-deps.yaml` pins.
- `just build`: fetch, then the repository justfile's `assemble` lays
  `desk-deps/` and `desk/` into `desk-out/`. `just heavy=true build` keeps
  `tests-integration/`.
- `node --test tests-js/distribution.test.mjs`: artifact checks on `desk-out/`.
- `just test-hoon` and `just test-js`: the native and JavaScript suites on fake
  ships, as `.github/workflows/harness-ci.yml` runs them. CI runs `test-hoon`
  as three shards (`TEST_SHARD=I/3`) and `test-js` as four (`TEST_SHARD=I/4`);
  `just test-hoon --list` and `just test-js --list` print what a run or a shard
  would take.
- `pnpm --filter @tloncorp/tlon-bot-e2e test:e2e:harness`: the shared bot
  E2E scenarios against Harness on Docker fake ships, as
  `.github/workflows/harness-bot-e2e.yml` runs them.

## Development loops

Desk work runs on fake ships in containers, from the image that
`scripts/backend/container/` builds.

- `just fake-dev SHIP` boots SHIP, `~zod` by default, in container
  `fake-dev-<N>-zod`, where the number N stands for the checkout, with its pier
  in volume `fake-dev-<N>-piers`, installs `%mcp` and `%harness`, sets Harness up and prints
  the ship's URL, login code and commands. After an edit, `just push zod`
  rebuilds the desk and commits it to the running ship. `just fake-remove`
  removes the network's ships, its holder container and its volume.
- To see a `%harness` change as a user does, run a bot and its owner:
  `just fake-pair [BOT] [OWNER]`, with `OPENROUTER_API_KEY` set so the bot
  answers (`MODEL` picks the model, `anthropic/claude-haiku-5.5` by default).
  It boots BOT with Harness and OWNER without it, two random galaxies by
  default, pairs them in `%steward` as Hosting does, pushes this checkout's
  `%groups` to both and prints their URLs and login codes. The owner boots
  from urbit's own pill, which carries the `%docket` the web app needs. Then
  sign in as the owner from `apps/tlon-web`:

  ```bash
  SHIP_URL=http://127.0.0.1:<owner port> pnpm dev-no-ssl
  ```

  The app opens on the bot's DM. After each edit, `just push <bot>` commits
  the rebuilt `%harness` to the bot. A `%groups` change needs a new pair:
  `just fake-remove`, then `just fake-pair`.
- For a desk mounted in a pier on this machine, copy into the mount with
  `just install-dev DESK`, or `just commit DESK`, which runs it first; both
  keep the files already in the mount. `just install DESK` deletes them,
  replacing the mount with the assembled desk, so run that only when
  explicitly instructed.
- `just test-hoon PATTERN` and `just test-js PATTERN` run the matching tests on
  ships they keep running: `test-hoon` in container `fake-test-<N>-zod`, `test-js`
  in container `fake-test-js-<N>`, where the number N stands for the checkout.
  Neither shares its ships with the other, with the development ships or with
  another checkout, so worktrees can run their ships and tests at the same time.
  Locally, ships seed from a shared base-pier cache volume (booted from the
  pill with `%mcp` installed; set `HARNESS_PIER_CACHE=0` to bypass, or run
  `just clean-pier-cache` to remove cached volumes), and `deploy` skips
  committing any desk whose build output has not changed. A run without a
  PATTERN refuses to start while its containers run; `just test --stop` removes
  them.
- Work with a `PATTERN` locally. A run without one removes its ships when it
  ends, so the next run starts cold. To run every Harness Hoon test on the kept
  ship, use `just test-hoon '^(native-harness|native-integration)$'`. Run the
  suites and conformance scripts your change touches locally, and leave the
  full regression and CI shards to GitHub Actions.
- A mutation check on a Hoon file recompiles the desk twice. Prefer showing a
  new test failing before the fix, or keep to one or two checks on the
  highest-risk invariants.

[`docs-refs/development.md`](docs-refs/development.md) has the recipes'
arguments and how to reach, stop and remove a ship. Bot-level checks run in
Docker, as below.

## Test layers

- Hoon unit and agent tests (`desk/tests`, `desk/tests-integration`,
  `just test-hoon`): no model, one fake ship. They check the desk's own
  semantics.
- Harness conformance scripts (`tests-js/*-conformance.mjs`, `just test-js`):
  local stand-in model providers, fake `~zod`, `~lux` and `~nec`. They
  check Harness's protocols and hands end to end.
- Shared bot E2E (`packages/tlon-bot-e2e`, Harness driver): a scripted fake
  model and Docker fake ships. It runs the shared scenarios Harness supports,
  from the suite `openclaw-ci.yml` and `hermes-ci.yml` run against OpenClaw
  and Hermes. A scenario Harness cannot run is skipped, and the run prints its
  reason.
- tlonbot E2E (`tests/` in `tloncorp/tlonbot`): a real model and Docker fake
  ships. It checks acceptance: does the bot do the right thing. In a tlonbot
  checkout, `pnpm harness:up` builds the desk from this package, found through
  `TLON_APPS_DIR`, and installs it; `pnpm test:harness` then runs the smoke
  fixtures. `pnpm nightly:local --runtime=harness` builds, installs and runs
  the full set. `pnpm workbench:harness` (the prompt workbench) runs the same
  fixtures from a browser, on drafts of `harness-prompts/`. Its
  `tests/README.md` has the options.

The first three run on every PR that touches the paths their workflow lists:
`harness-ci.yml` for the first two, `harness-bot-e2e.yml` for the third. The
tlonbot E2E runs locally.

## How agents work here

- The architect, Claude Fable, plans, writes the briefs, coordinates the
  workers and verifies what they return.
- Workers, Claude Opus, implement from a written brief and commit locally.
  Workers do not push.
- Before a branch is pushed, gpt-6.1-sol reviews it through Codex against the
  root `AGENTS.md` "Code Review Rules".
- A PR that changes the desk's behavior also changes the `docs-refs/` page
  that describes it, and adds or updates tests named for the invariant they
  enforce, as the existing ones are (`test-two-agents-cannot-claim-one-task`).
- A person decides every push, PR and merge.

## Verified

Before a PR goes up:

- The checks ran on the final commit.
- Every claim in the description was reproduced, not inferred.
- The description says what was not run.

## Dependencies

The Tlon `sur/` and `lib/` files the desk compiles against are not pinned.
The `tlon` entry of `desk-deps.yaml` lists them, and `just fetch` copies them
from the root `desk/`, so a change to one of those files there changes what
Harness compiles against.
