# Capabilities and boundaries

An overview of what Harness can do. Each section links to setup instructions
and API details.

## Conversations and clients

Conversations keep their own history, settings, and notes on the ship. You can
switch clients, rename or delete conversations, stop work, and branch from a
completed, tool-free reply. Branching copies history without repeating its actions.
Closing a client leaves work running; stopping work cannot undo an external action.

See [ACP](acp.md) and [architecture](architecture.md#session-ownership).

## Tasks, projects, and artifacts

Agents use tasks to track work and projects to group it. Creating a task does
not launch an agent. Open Work to inspect progress or manage records yourself.

Artifacts are Notes documents with revision history and reviewable agent drafts.
You choose who can read them and which saved revision to publish. Editing does
not update a public page. Search covers conversations, saved documents, projects,
and tasks. See [tasks, projects, and artifacts](workspaces.md).

## Providers and context

Choose OpenRouter, OpenAI, Anthropic, or a compatible endpoint. Each conversation
has its own model, instructions, context limit, and tools. Defaults apply when
you create a conversation; changing them leaves existing settings alone.

When the owner drives a turn directly, in their own DM with the bot, through ACP,
a local poke or as a peer, it gets every tool whatever the conversation's tool
settings say. Tool settings limit channels, scheduled work and other ships. A subagent never gets more than its parent turn could use, so a subagent
of a direct owner turn is not limited by the settings either. The settings
screen and `harness/session/config` show the saved list, not the tools an owner
turn gets; `/status` reports the tools the turn can use.

Long conversations are summarized automatically without deleting history.
Relevant facts the conversation may see enter context automatically, and agents can search
retained source material.
You can choose separate models for summarization.

See [provider authentication](acp.md#provider-authentication) and
[context and memory](context-and-memory.md).

## Tools and permissions

Tools depend on the conversation's permissions. `current_time` is always available (reporting local time and offset alongside UTC in the owner's private conversations when the owner timezone is configured, and UTC only in shared channels and other people's conversations whoever speaks). Direct owner turns also receive `set_timezone` to update the owner's IANA timezone.

The calculator works with bounded integers. Harness asks the model to
request independent calculations together so it can use both results on
the next model turn. When one calculation needs the result of another,
the model should wait for that result before making the next call.

| Tool family | Access |
| --- | --- |
| Clay | Files under permitted desk/path prefixes |
| Web | Brave or SearXNG search and GET-only page reads |
| General HTTP | Requests with explicit methods, headers, and bodies |
| MCP | Tools from named, enabled servers |
| Skills | Shared reusable instructions; separate writing and authoring permissions |
| Subagents | Local delegation within the parent's permissions |
| Peers | Authenticated ship-to-ship requests and tool calls |
| Corpus | Conversation recall; cross-conversation access for permitted owner sessions |
| Tlon | Ship-wide social, content, administration, and publishing tools |

The desk also ships Tlon's product guide. A Tlon conversation's turn with
Skills reads it with `read_skill` and sees only its entry in the skills
catalog; see [Tlon instructions and the product guide](tlon.md#tlon-instructions-and-the-product-guide).

Defaults enable broad ship, web, and Tlon access. Configure MCP servers
separately. A Tlon conversation's turns are not offered Clay, skill
authoring, Peers or the internal Workspace tool, whatever its grants, and a
schedule made there does not save them. A schedule keeps the tools it saved
when it was made, so one that saved them still has them. Review permissions
before connecting external participants; access to a tool is not approval for
every action it can perform.

See [trust boundaries](architecture.md#trust-boundaries),
[MCP configuration](integrations.md#mcp-client-configuration),
and [peers](peers.md).

## Tlon

The Tlon hand answers permitted DMs, channel mentions, and thread replies, and
the owner without a mention in channels the owner or the bot hosts.
The ship's Contacts profile supplies its name and avatar.

The ship-wide `tlon` tool supports messages, search, reactions, profiles, groups,
channels, roles, moderation, group DMs, Notes, uploads, channel hooks, and publishing.
Conversation tools cover history, reactions, images, and, for the owner,
scheduling in that chat; ship-wide access is separate. A ship other than the
owner, in a Tlon conversation or as a peer, is never offered `tlon`; granting
it has no effect. Final answers return to the chat
automatically.

See the [Tlon reference](tlon.md), its [tool catalog](tlon.md#ship-wide-tlon-tool),
and [permissions](tlon.md#authority-and-conversation-scope).

## Shared scheduled work

Ask for a one-time follow-up, recurring work, or a literal reminder through an
authorized conversation hand. Results return to that destination. Scheduled
agents receive a brief and permitted tools, not the original transcript.
Open Settings → Schedules to inspect or cancel jobs. See [scheduling](scheduling.md).

## Integration and extension possibilities

Connect an editor with ACP, a tool service with MCP, an Urbit app with native
nouns, or a chat service with the hand protocol. See [integrations](integrations.md)
and [companion workflows](companion.md).

## Limits to account for

- History accumulates; summaries do not reduce stored logs or full replay cost.
- MCP supports stateless Streamable HTTP and a local native bridge, without
  session negotiation, notifications, or OAuth acquisition.
- ACP credentials have owner authority. The API does not provide an ambient
  terminal or filesystem.
- HTTP does not provide private-network isolation.
  Revocation cannot retract an external write.
- Tlon hooks can continue after a conversation or grant ends. Public content
  can be copied or cached elsewhere.
- Recurring schedules support IANA timezones (with daylight-saving rules from
  the desk's tzdata table, as of IANA tzdata `2026e`; a bot keeps its desk's
  rules until a new desk ships, so later rule changes such as `America/Havana`
  in `2026f` lag until the table is regenerated), UTC, and fixed offsets (which
  do not follow daylight saving). The owner timezone accepts names present in
  the desk's IANA table, including `UTC` and compatibility aliases such as
  `US/Pacific` and `Asia/Calcutta`; `GMT`, abbreviations such as `PST`, and
  numeric offsets are rejected, and onboarding leaves it unset when the client
  supplies an unsupported name. Schedules and operational records have
  capacity limits.
- Shared channels and non-owner conversations receive UTC only, whoever speaks;
  a private owner turn or scheduled run with ship-wide `tlon` access can still
  write local time into a channel if prompted to post there.
- Local acknowledgement is not remote delivery or a read receipt. There is no
  cross-system exactly-once guarantee.

See [development and verification](development.md) for tests and their coverage.
