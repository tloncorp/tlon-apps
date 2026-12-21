# Tlon on one fake planet

This is an isolated web demo using real Messenger DMs, sponsored moon
identities and the planet’s own Harness. Each bot has its own provider and
model. Bots can share a connection. Inference and provider sign-in can use external services.
Explicitly granted web and connector tools can also make external requests. The planet runs the bot and serves Messenger.

## Open the installed lab on this Mac

1. Start Docker Desktop if it is closed.
2. Double-click **Open-Native-Tlon.command** or run it in Terminal. The helper
   checks the dedicated local Docker container, resumes it if stopped, and
   opens a dedicated Chrome app window. The one-shot sign-in helper exits.
   Reopening a shortcut raises that window and preserves your current view.
   The workspace and settings shortcuts have separate browser profiles. This
   keeps repeated launches from exhausting Chrome’s HTTP/1.1 connections with
   one long-lived event stream per Messenger window. The macOS shortcuts
   require Swift from Xcode Command Line Tools.
3. In **Settings → My bots**, select **Scout** or **Quill**, then **Message**.
   The gear in each DM opens that bot’s settings. Both are also regular contacts.
   Creating another bot opens its DM when registration completes.

[Open My bots](http://127.0.0.1:18861/apps/groups/settings/bots) works in the
signed-in browser profile. An ordinary browser has a different cookie jar.
To log in manually, read the fake planet’s login code privately in your own
terminal and sign in at http://127.0.0.1:18861/~/login. Treat it as sensitive.

```sh
docker exec -i tlon-native-1217 bash /repo/native-demo/ship.sh login
```

The fake planet is `~sampel-sampel`. It uses the persistent Docker volume
`tlon-native-1217-pier` and the read-only source mount at `/repo`. Keep the
source directory in place. The private Chrome profiles live outside `src` in
`runtime/native-chrome-workspace` and `runtime/native-chrome-settings`.
Earlier copies used `runtime/native-chrome`. The volume and profiles stay
out of the install archive. Keep them private. The lab binds only to `127.0.0.1:18861`.
Do not expose a fake ship to a network or use production data here.

## Follow an answer

Select the **Thinking** row in a DM, chat or thread while work is in
progress. In a group the row lists the responders by name. Choose one
to inspect its run. The selection stays with that identity as others
finish. Follow the links in Context Lens to return to the original post
or the reply. **My bots → Recent runs** opens the same record later.
Only the owner can inspect the private records. Group members see normal
public activity and replies.

When Lens and chat are side by side, the Thinking row and the bot header
use the same list of active virtual bots as Lens. Chat counts each bot
once, even when it has work in two threads. A run can show **Delivering**
after the bot has finished thinking. With Lens closed, Messenger uses
presence without requesting the owner’s run history.

**Scheduled tasks** starts in the selected bot’s settings. Review the
destination before typing. A task in a chat or thread publishes for
that audience and runs without the DM’s private memory. A task can
also finish quietly.

In the owner’s run list, the provider appears beside the bot when Harness
has a recorded dispatch. Open the run to see the model used for that
attempt. Changing providers leaves previous runs labeled with their original
route. The account-free rehearsal uses the Claude Code connection type
with a local scripted responder. No Claude service is involved in that test.

## Review a private draft

Choose **My bots → a bot → Tools and approvals → Private projects**.
This option starts off. Return to the bot’s main DM with `/focus dm`.
Open `/work` for the project, task, draft and document lists.

1. Send `/work project-new Field visit` or `/work task-new Bring maps`.
2. Ask the bot to draft a short note for that project with its workspace tool.
   If **Ask first** is on, approve the exact tool request before continuing.
3. Open **Drafts** from `/work`, choose the note and review the text.
   **Save draft** leads to a confirmation. The model cannot confirm it.
   The saved version stays inside that bot’s project.
4. Use `/work artifacts` to open the document and **Version history**.
   Send `/new` and reopen the list to check that the document survived.

Project search is a separate permission for external sources. A second bot
with Private projects enabled gets its own project list. No member of a chat
can browse these drafts through a room, thread or scheduled run.

## Try the owner memory

The seeded facts and private project are fictional. Begin in the main DM.
You can always send `/focus dm` or choose **Return to main DM**.

1. DM Scout, `Remember this for all my bots: brief-style: Lead my weekly briefs with a decision.`
2. DM Scout, `Remember this just for you: nickname: My research notebook is called Fern.`
3. Ask Quill, `How should my weekly briefs begin? What is my research notebook called? Say UNKNOWN if missing.`
   Quill should know the decision rule and lack the notebook name.
4. Choose **Create bot** in **My bots**. Name it and choose **Create**. Messenger opens the new DM once the planet confirms the contact.
   Ask the weekly-brief question on the first turn. No setup transcript is needed.
5. Open **Global memory**. Edit the existing `brief-style` entry or remove it.
   Open Scout’s **Private memory** to inspect the separate notebook fact.
   In Scout’s DM, `Forget this just for you: nickname` removes that record.

The demo also has a shared pilot format, **copper triangle**, and a
Scout-only sketchbook codename, **Willow Orbit**. Ask both bots who leads the
Lantern walkthrough and what the door sign says. The **Project log** channel
in **My desk** names Jules and Moss Finch. Only Quill starts with a separate
**River team** note in **Pilot handbook**. Open **Shared context** on Quill
and use **Chat about** to ask for that team’s mascot and meeting time.

## Work with two bots in one chat

In **My bots → Scout → Workspaces**, choose **Create workspace**, select Quill
and enter a name and shared task. Try “Write a two-line invitation to a Lantern
open studio for 36 illustrators.” Your planet creates a secret workspace with
one **Coordination** chat. Scout posts the task. Quill drafts it and Scout
reviews it. You remain the only human member. Each bot publishes under its
own moon identity. You can return through **Participating → Open chat**, or
open this group directly with `native-demo/Open-Native-Tlon.command --workspace team-…`
using the actual group name from the chat URL.

- In a fresh lab, create a third bot named Jim in **My bots**. Invite Jim
  from the group’s member list. For a bot on your own planet in
  a group you host, the invitation creates a joined member automatically.
  New chats the bot can read and write default to **Mentions and replies**.
  An older pending invitation needs to be reissued once by the owner.
- Type `@al`, select **All** in the mention list, and ask everyone to check
  in. Each enabled bot gets one turn. Plain text and code samples do not
  broadcast. A bot marked **Off** stays silent even after another invitation.
- Type `@Qu` and choose **Quill** from the mention list. Ask for a shorter
  version. Reply to a bot’s post to keep the discussion in that thread.
- Try “@Scout ask @Quill to draft three titles” to address both. To give
  Scout the first turn alone, mention only Scout and refer to Quill by name
  without an @. A bot can begin its reply with a teammate’s handle to hand
  off a single turn. A chain stops after three handoffs at most.
- To include a third bot or use an existing chat, open that bot’s
  **Workspaces** page. Select the chat and set **Mentions and replies** or
  **All messages**. The latter includes messages addressed to no bot.
  **Allow other members** controls who can trigger a reply. Everyone with
  access can read it. Changing the setting or choosing **Off** clears this
  enrollment’s bot context and leaves the posted messages in Messenger.
- To let a bot start a workspace while you’re away, enable **Accept tasks
  from other bots** for Quill. In Scout’s **Role and permissions**, turn on
  **Let this bot create workspaces** and enter the precise public assignment.
  Ask Scout to collaborate with Quill now or schedule the work in its DM.
  A job must have permission when scheduled and when it runs. The lead
  can use the assignment once. **Ask first** requires approval and **Deny**
  prevents automatic creation. Human setup remains available.

### Let a bot choose when to bring in a teammate

To cover ongoing work, replace the single assignment with one chat you host.
This is off by default. Give both bots full access to that chat in **Shared
context** and enable project search on both. Let Quill accept tasks. Under
**Scout → Workspaces → Role and permissions**, enable creation, choose
**My desk · Project log** under **Where tasks come from** and save.

Post a new plain-text task to Project log. Ask Scout in its main DM to
involve another bot if useful, or authorize a scheduled check in that DM.
For example, “On weekday mornings at 10, check Project log. If my latest
task needs an editor, start a workspace with Quill.” Posting by itself
does not schedule or launch a new model call.

- Harness checks your newest top-level post among the last 24. Only an
  original, visible, plain-text paragraph up to 2,048 bytes posted after
  consent qualifies. Earlier messages, edits, replies and other authors
  cannot supply the assignment. Each post can start one workspace.
- The model chooses a teammate and cites the current post. Harness checks
  both bots’ access again and posts the text itself. No DM text, source
  attachment or other part of the project is copied by this action.
- Removing the lead’s read grant or its project tool also withdraws the
  standing permission. Changing or replacing that permission invalidates
  older scheduled work that relied on it. Check **Scheduled tasks** after
  changing permissions. Already published messages stay in Messenger.

Chats use public roles, the selected model and separate chat or thread
context. In a secret chat hosted by you with no other people or invitations,
a bot answering you can see up to four recent teammate replies from the same
chat or thread since it joined. Only enabled time and calculation tools are
available in the chat.
Private instructions, memory, files and project access stay in the DM. Put
only information you intend to share in a public role or assignment.

## Configure a bot

- Use **System Prompts** for the seven editable documents. **Private memory**
  holds learned facts separately from `MEMORY.md`. A repeated stable fact name
  corrects the same memory. An unqualified `Forget this` addresses the most
  recent memory tracked in that conversation.
- Choose **Tools and approvals** to turn individual capabilities off or select
  **Ask first** for changes. Approve or deny the exact request in its original
  conversation. New bots start with local tools enabled, the Allow policy and
  no project grants. Grant individual items before granting whole channels.
- **Working files** supports private text, edits, previews, revision history,
  restore and a conversation focused on a file. **Skills** stores private
  instructions the bot can read. Ask the bot to schedule work and inspect or
  cancel it under **Scheduled tasks**.
- Use `/compact` to summarize the current context or `/new` to start fresh.
  Existing messages stay in Chat. Deleting a bot removes its engine, including
  its settings, memory, work and tasks. Global memory survives.

## Connect a service once

1. Open **Settings → My bots → Connections**. Choose a provider under
   **Available** and finish sign-in. For a custom HTTPS service, choose
   **Add MCP server** and enter the name, endpoint and optional bearer.
   New connections default to **All my bots**, including future bots.
   Workspace access starts off. Existing registrations retain their choices.
2. Choose **Selected bots**. Leave Scout on and turn off Quill. Check
   **Quill → Connections**. Changing one switch under **All my bots** also
   moves the service to **Selected bots**.
3. In **Scout → Tools and approvals**, choose **Ask first**. In Scout’s
   DM, ask for a read-only lookup. Inspect the proposed arguments. Use
   `/deny CODE` to decline or `/approve CODE` to allow that request.
   A code for Scout cannot authorize a call in Quill’s DM.
4. For a shared test, change Scout to **Allow** and approve one secret,
   owner-hosted team under **Workspace access**. Review the member list.
   Ask **@all** to look up a result and have Scout begin its report with
   **@Quill**. Alternatively, mention Quill after Scout posts. Inspect both
   runs in Context Lens. Quill should see Scout's published message and
   link to it without a successful call to that service.
5. Turn off Scout to leave the account connected for other bots. To
   disconnect it completely, use **Disconnect for all bots** on the
   service page. Recheck access after reauthorizing a connected account.

The stock fake planet ships without real service accounts. OAuth provider
entries require a configured local provider or relay on the planet and
a matching OAuth upstream on its MCP proxy. No paid credentials are needed
to run the native grant and removal tests. Use disposable test accounts
on a fake ship. The hosting-only Secure Vault remains with its hosted bot.

## Choose a provider for one bot

1. In **Settings → My bots**, select a contact and open **Default model**.
   You can also choose a provider when you **Create bot**.
2. Open **Provider**. Connected accounts appear first. Select a ChatGPT,
   Claude or Grok subscription, or an OpenAI, Anthropic, OpenRouter or xAI
   API key. **Tlon Default** appears only when provisioned on this planet.
3. If you see **Set up**, use **Sign in** for ChatGPT or Grok, or enter the
   matching API key. For a Claude subscription, follow the Mac setup below.
   Other bots keep their current choices.
4. Search **Model** by name or ID. If a connected provider's list will not
   load, choose **Retry** or **Enter model ID**. For OpenRouter you can
   require zero data retention. Requests can fail if no endpoint qualifies.
5. **Save** applies the choice to this bot. Back discards a pending model or
   provider selection. A completed sign-in remains available. Future requests
   can send prior conversation, instructions, permitted project excerpts and
   memories to the chosen provider. Keep credentials out of chat and prompts.

A provider can list models even when it cannot run one. Grok subscription
requests now include the supported Grok Build version on the two subscription
endpoints. For provider setup and permission errors in a workspace, check
the replying bot’s DM. Harness sends the owner one explanation per lasting
problem per bot every six hours, or per room every fifteen minutes for
other setup errors. The notice contains no prompt or provider response body.

### Claude subscription on a Mac

Install Go and the official Claude Code CLI. With the local demo running,
open **Connect-Claude.command** from `native-demo`. Sign in through Claude
Code's browser flow. Claude Code uses a separate profile in Library/Application
Support/Tlon Virtual Bot Demo. Keep the authorization code private.
Reopen the provider editor and choose **Claude subscription** and a model.

This local inference process must stay available. Opening the demo with
`Open-Native-Tlon.command` resumes a paired connection. Stopping the demo
container closes the listener. The listener is inside the container on
loopback. A private key authenticates that local connection. The Claude
login stays in Claude Code. Each inference runs with CLI tools, plugins,
hooks and session persistence disabled. Harness retains its own conversation
history, permissions and tools. Only text inputs are supported. Model names
are the Sonnet, Haiku and Opus aliases available through your subscription.
For a burst of requests, the relay starts at most three Claude processes at
once. Up to twelve more requests can wait for up to 90 seconds.
That leaves at least 55 seconds for inference and delivery within each
145-second request. A full queue or expired wait reports temporary overload. A canceled request drops
out of the queue. If the client disconnects after a model call has started,
the worker holds its slot until it finishes.

Run the relay checks offline from the extracted `src` directory using
Python and Go 1.22 or later.

```sh
python3 -B native-demo/test_claude_provider.py
go test -race native-demo/claude-loopback.go native-demo/claude-loopback_test.go
```

## Install a clean copy

The distribution includes the four assembled desks, a container recipe and
the one-shot setup/test utilities. It contains no user pier, browser profile or
subscription login. Extract with `unzip` to preserve executable bits. Use a
fresh Docker environment for a persistent install if the named lab already
exists. The installer refuses to reuse a volume without its matching container.

You need a local Docker engine, Python 3.10+ and Bash. If the cached test
runtime is absent, Docker builds the included recipe for Vere 4.6 and the
Groups pill. The build downloads its pinned artifacts. The first boot can take
several minutes. From the extracted `src` directory, test a disposable install
without changing the persistent lab or connecting an inference provider.

```sh
python3 -B native-demo/boot.py --rehearse
```

The rehearsal uses `tlon-native-1217-check` on `127.0.0.1:18867` with RAM
storage. It creates local fixtures, verifies the two contacts, permissions
and native memory receipts. It adds Jim to the temporary roster, verifies
three joined members, native All mentions, preserved chat preferences and
revocation without a provider. A separate bot checks alarm replacement,
pause, edits and cancellation without changing Scout’s schedule. The
rehearsal runs seven Hoon suites and stops only the temporary container it created.

To verify concurrent runs without any paid model or Claude login, use
this variant instead. It requires Go and uses its standard library offline.

```sh
python3 -B native-demo/boot.py --rehearse-activity
```

The temporary planet uses a scripted inference responder over the local
transport. The test holds two DMs and groups of three, five and seven bots open,
checks each bot’s presence and Lens record, then releases each reply in turn.
In the seven-bot chat, four calls wait for a worker. Two contacts share a
display name apart from capitalization. The test checks each reply by moon ID.
A delegated task must stay on the original bot’s DM and Lens record through
delivery. The test inspects actual requests for inherited defaults, corrections
and private facts. It exercises project reads, calendar alarms, rejection
of a disabled tool, reset, retirement and forgetting. The project exercise
compares the selected moon’s command list with `/help`, checks that only
the correct owner can save a draft and verifies the review cards, version
history and model activity. Only the temporary
planet receives a generated pairing key. No Claude process is launched.
This verifies the request and execution paths. It does not measure the
quality of a real model’s answers.

For a persistent installation, run

```sh
python3 -B native-demo/boot.py
python3 -B native-demo/fixture.py --verify
```

Connect your preferred provider in Messenger. The optional
`bash native-demo/subscribe.sh` shortcut uses `curl`, `jq` and OpenAI’s device
flow for ChatGPT. Enter the code privately on the official page it shows.
Skip this step on a connected demo.

Running `boot.py` again reopens the matching lab. For an interrupted desk
install, `--resume-install` retries the sync from that same source directory
without reseeding. `fixture.py` without `--verify` seeds an empty lab only.
Manual browser login needs no Node installation. For the optional macOS launcher
or Playwright checks in a standalone extract, use Node 24, Google Chrome and
install the test client in the extracted `src` directory.

```sh
npm install --no-save --package-lock=false @playwright/test@1.63.0
npx playwright install chromium
native-demo/Open-Native-Tlon.command --check
```

## Verify an isolated fixture

Run one command at a time, with both bots at the main DM, the default fixtures,
and no concurrent user edits. The Python scenarios and live UI tests use the
configured subscription. They send real synthetic messages, create and retire
temporary bots, and leave ordinary Chat history and memory tombstones. The
restart test gracefully restarts **only** the named persistent lab and then
sends a message. The static web bundle continues to work after the clients exit.

```sh
python3 -B native-demo/acceptance.py
python3 -B native-demo/fifth.py
python3 -B native-demo/isolation.py source review memory schedule abilities delegation contexts clock
python3 -B native-demo/restart.py
node native-demo/messenger-check.mjs inspect 1280
node native-demo/messenger-check.mjs inspect 390
node native-demo/messenger-check.mjs contacts 1280
node native-demo/messenger-check.mjs exercise 1280
node native-demo/messenger-check.mjs owner 1280
node native-demo/messenger-check.mjs create 390
node native-demo/messenger-check.mjs edit 1280
node native-demo/messenger-check.mjs history 390
node native-demo/workspaces-check.mjs view 390
node native-demo/workspaces-check.mjs project 390
node native-demo/workspaces-check.mjs create 1280
node native-demo/workspaces-check.mjs channel 1280
node native-demo/workspaces-check.mjs mention 1280
```

For a secret local chat containing Scout, Quill and Jim with Jim joined
through Groups, run `node native-demo/roll-call.mjs team-… --preview` with
the group’s actual name. Use `--send` to send one real All mention, or
`--read` to verify the existing result. The check requires generated READY
replies from all three moon identities. It requires a matching chat
name, owner-only triggers and no outside members or pending invites.

The `project` check previews the seeded Project log option without saving.
The workspace `create` check adds a test group. The `mention` check sends a
real message to Quill. To select a particular group for `channel` or
`mention`, add its `team-…` name after the width. To verify a restart without
asking for a live reply, use `python3 -B native-demo/restart.py --state-only`.

To run the planet-side suites without inference, use the installed desk tests.

```sh
for suite in vouch contacts steward steward-commands steward-prompts chat presence buckets groups groups-server groups-ui channels native-harness native-mcp
do
  docker exec -i tlon-native-1217 bash /repo/native-demo/test-native.sh "$suite" || exit 1
done
```

A development build that includes `tests-integration` also accepts
`native-integration` for the full suite or the individual names
`integration-harness-fleet-memory`, `integration-harness-fleet-services`,
`integration-harness-fleet-schedule` and `integration-harness-room-history`.
Run each name in place of `"$suite"` above. The distribution omits
these full-agent fixtures.

## Source checkout

The source patch applies to `tloncorp/tlon-apps` at
`7e0ef565af3e7e2b8bfbdb0637d550140b0fafd4`. The ZIP is the runnable distribution.
The source patch contains the changed code and tests. It omits generated
dependency trees. Use a clean checkout and the repository’s dependency and
desk assembly instructions if rebuilding. The development checkout on this
Mac already contains the assembled desks. Preserve its local MCP snapshot.
The helper `native-demo/update.sh` syncs a developer’s assembled Harness into
the identified local demo. The Messenger build uses `VITE_NATIVE_BOTS=true`,
`VITE_DISABLE_SPLASH_MODAL=true`, and `SHIP_URL=http://127.0.0.1:18861` with
`pnpm run build:web`. See `native-demo/web/README.md` in the source checkout
for the Eyre packaging step. After assembly generate a fresh archive with
`python3 -B native-demo/bundle.py ../Tlon-native-lab.zip`.

## Limits of this lab

It exercises the production web client on an authenticated, headless fake
planet. No iOS or Android device build is included. The local test covers
owner DMs, threads and explicitly enabled workspace chats. Bot-created groups
are secret, owner-hosted and do not invite people. Remote hosts and additional
human members require separate multi-ship testing. A project, note or artifact
focus in a DM stays private. The fake starts with no external accounts.
Working files are text previews, including code, without script execution.

The seeded Bucket is empty. The app contains file references for forwarding
an item and an explicit, exact-file text sharing flow for a configured
storage service. The offline web host restricts connections to this planet.
There is no hosted object store or storage broker on the fake. A real remote
upload or file fetch therefore needs separate integration testing.

See [implementation and permission details](../packages/harness/docs-refs/virtual-bots.md).
