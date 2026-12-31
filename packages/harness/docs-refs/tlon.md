# Tlon hand

The Tlon hand connects DMs, channels, and threads to Harness. It reads Groups'
Activity feed, checks who may use the bot, and delivers replies. The head runs
the conversations and holds provider credentials.

There are two independent surfaces:

- The reply hand admits authorized incoming messages and publishes final replies.
  Bound conversations receive destination-scoped tools.
- The ship-wide `tlon` tool performs explicitly requested social and content
  operations, including while automatic replies are disabled.

Use [ship-wide tools](#ship-wide-tlon-tool) for messaging and administration,
[workspace proposals](#workspace-proposals) for proposing a group in the owner's DM,
[Notes](#group-notes-bulk-imports-and-diary-migration) for notebooks and imports,
[hooks](#persistent-channel-hooks) for persistent native programs,
[publishing](#public-web-publishing) for public content,
[storage](#images-and-storage) for uploads, and
[scheduling](#conversation-tools-and-scheduled-work) for cron and reminders.
[Authority](#authority-and-conversation-scope) and
[delivery](#delivery-and-operation) apply across these workflows.

## Setup and public identity

Owner DMs support [work commands](work-control.md) and optional A2UI buttons.
Both let you manage work without opening Harness. Channels do not receive
owner-management controls.

Run `just setup SHIP ~owner` to set the owner and enable the hand. Trusted ships
and their tools are set through `harness/tlon/configure`.

**Bot profile** edits the ship's Contacts nickname and avatar. It refreshes
external changes without overwriting drafts, and waits for Contacts to confirm
saves. Empty fields clear those attributes; other fields, permissions, and
conversations stay unchanged.

Every message the hand writes (channel posts and replies, DMs and DM replies,
group DMs and their replies) carries the bot-profile author form with an empty
nickname and avatar, so other bots and the app know a bot wrote it. The app
still shows the name and avatar from the Contacts profile, and adds a bot
badge. Older messages with a bare-ship author keep it.

## Kernel browser skills

With Kernel browser access, the configured owner's interactive turns
in DMs, channels and threads also list `kernel-browser`,
`kernel-browser-secure-entry` and `kernel-browser-payments`. A Tlon turn that
can read skills and is granted the enabled `doc-inspector` MCP server or the
ship's enabled `~<ship>-mcp` proxy server also lists `document-inspector`,
which covers both routes. The desk ships these skills' instructions from
`packages/harness/skills/`, so a desk update refreshes them on existing moons.
As with the product guide, an installed skill of the same name takes
precedence.

## Tlon instructions and the product guide

A turn of a Tlon conversation whose tools include Skills gets two things the
head adds as it sends the request, saved nowhere: a paragraph after the
conversation's instructions, before a scheduled run's line on staying quiet,
and an entry for Tlon's product guide in the skills catalog. The paragraph
says the bot is its owner's Sato, an agent in the Sato app; what to call the
app and itself, since its tools may still use the old names Tlon Messenger and
Tlonbot; how to catch someone up; and to read the guide before answering about
Tlon, Sato, Urbit or the bot itself. It is `+tlon-paragraph` in
`desk/lib/harness-provider.hoon`.
Those are the owner's turns, those of a ship the owner granted skills to, and
a schedule's run with skills. A guest's turn without skills, a subagent, a
rehearsal, a peer conversation, the proactivity review and conversations
outside Tlon get neither, and checkpoint and memory requests never carry them.
Both are the same on every turn that has them, so they leave a provider's
cached prompt prefix as it was; in a shared channel a speaker without skills
has other tools anyway. They reach conversations that already exist. In the
owner's private conversations, those that get the owner's timezone, the
paragraph catches someone up from the activity inbox and every channel's
newest page; in any other it reports only what was posted in that channel or
thread, from its own history, and reads the inbox or other chats only when the
owner names one, since the summary and what it reads stay where others in the
conversation see them.

The guide is in the desk, under `desk/skills/tlon-product-guide/`, written by
`node scripts/feature-map.mjs publish` from
`packages/openclaw/skills/tlon-product-guide/`; nothing is installed among the
shared skills. On those turns `read_skill` reads `tlon-product-guide` as the
guide's `skill.txt`, and a name the guide gives one of its files,
`tlon-product-guide/<path>.md`, as `<path>.txt` beneath it, from the agent's
own desk. A path segment that is not a lowercase term, or a file that is not
there, answers as an unknown skill does, and nothing outside that directory is
read. A visible skill with the same name is listed and read instead. Read
from the desk, `tlon-product-guide/product/tlonbot.md`, which names OpenClaw's
slash commands, ends with a section listing this bot's: the text `/help`
prints and the owner's approval commands (`+hand-commands` in
`desk/sur/harness-command.hoon`); the guide's entry tells the model that
a slash command not in that list does not exist here. Only the
entry is in the catalog; its description is `description` in
`desk/lib/harness-tlon-guide.hoon`, which the feature map's tests keep equal to
the one in the guide's `SKILL.md`.

## Context Lens

Open **Context Lens** in a Harness conversation to inspect its runs. Each input
has an immutable Lens ID. The inspector shows journal context at first dispatch,
tool arguments and results, the reply, and hand delivery receipts. Reads do not
start inference. Provider reasoning, transport headers, and configured API keys
are excluded. Previews and lists are bounded; the full journal remains on ship.
The journal does not record per-tool or dispatch timestamps, so those timings
are unknown rather than estimated. A run's completion time and duration come
from the receipt that settled its publication (delivered, failed or
abandoned); a run with no settled publication has neither. A delivered reply
counts as one delivered message, and the Tlon record lists it as an output
keyed by the bot ship and the `@ud` of the post's id: a DM's send stamp, or a
channel's host-confirmed stamp. Dynamic tool and skill catalogs are not
reconstructed from today's configuration.

To show these records in the owner's native Tlon Context Lens:

1. Install a Tlon version with Steward Lens support on both ships, and run
   `just setup SHIP ~owner`, which also enables owner sync.
2. On the owner ship, trust the bot: `:steward &steward-action-1 [%trust-bot ~bot]`.
   Replace `~bot` with the bot's ship name. Sponsorship alone does not grant trust.
3. The hand sets the bot's local Steward owner to its explicit owner whether or
   not owner sync is on, so owner-requested run retries reach Harness. While
   online, the hand also holds Steward's gateway lease, with or without owner
   sync, so Steward doesn't tell that owner the bot is offline. The lease lapses
   within 15 minutes of the hand stopping. A ship without Steward gets neither,
   and a hand without an owner holds no lease, since Steward refuses one. A
   hand with an owner watches Steward's gateway feed even while Steward is not
   running; Gall holds that watch until Steward starts, so a Steward that
   starts after the hand gets the owner and the lease when it starts.
4. Enable Tlon replies and send a new message. Accepted records make the native
   Lens available; reply attachments point to the run using its Lens ID and bot
   ship, without embedding context. Owner-DM work controls share the same blob.
   A run for an owner's channel message heard only because of owner-listen is
   reported with run kind `owner_listen` and trigger `owner-listen`.

Sync is off by default for self-hosted installs (enabled by `just setup` or
`harness/tlon/lens/configure`) and is enabled automatically for the current
owner during `hosted-provision`. It applies to new Tlon inputs after enabling
it. It sends
private records only to the explicit owner, not sibling administrators or chat
participants. Changing owners disables sync and clears the adapter's retry
cache; it never retargets previously captured records. Disabling sync does not
delete the owner's accepted records or the head's journal.

The adapter retains the latest 64 eligible runs for sync recovery. When a
final record's publication hash is unchanged, the adapter skips the route
lookups for rebuilding that record. For other records it reads the schedule
once to find the conversation and check that the run can still use it. Each
send, including a retry, still checks that the delivery lane is live.

Steward updates are idempotent. The adapter limits automatic attempts.
**Retry sync** retries pending records without rerunning inference or
resending chat replies.
Sync health is separate from message delivery. Steward's run **Retry** action
admits a fresh, deduplicated input only for failed or interrupted runs that still
have current conversation authority and no active run. It uses current context
and tool permissions; it is not a replay of past external side effects.

## Ship-wide Tlon tool

The default-enabled **Tlon** grant exposes `tlon` with an `action` argument.
It works even when automatic replies are disabled. Actions cover messages,
contacts, groups, channels, roles, Notes, uploads, hooks, and publishing.
Call `{"action":"help"}` for arguments.

This grants access beyond the current chat, subject to native Tlon permissions.
Only the owner can use it; current-chat tools do not imply it. A ship other
than the owner, in a Tlon conversation or as a peer, is never offered it, and
granting it `tlon` has no effect.

Use `help` with an action name as `topic` for its argument list. A trailing `?`
marks an optional argument. For example, `{"action":"help","topic":"search_notes"}`
returns a sample call and explains how to read the matching notes. The
`get_note`, `edit_note` and `create_bucket` topics also include example calls.
Copy IDs from the actual results. Prefer targeted searches over reading every
item. If a call returns `invalid_arg(field)`, check the action's help and
correct the named field before trying again. Never retry an uncertain write
automatically.

The `owner` topic lists delegated actions. The
`common` topic covers identifiers, paging and write safety.

The tool acts as this ship. With `account: "owner"`, nine actions act as
the owner instead, on the owner's ship: `mark_read`, `mute`, `unmute`,
`set_notification_level`, `create_group`, `delete_group`, `create_channel`,
`create_notebook` and `create_bucket`. Any other action, or any other `account` value, is an
error. A chat is named as the owner sees it: a DM by its other side, so the
owner's own name is refused with the name to pass for their DM with this ship,
which is this ship's. A notebook or bucket in a group this ship has not joined
yet is refused with a hint to try again, since its roles are checked against
this ship's copy of the group, which trails a group the owner's ship just
made. The hand watches `/v1/deputy/<id>` on this ship's `%steward` for the
`%steward-deputy-response-1` answer to every command. For notebook creation
it also watches `/v1/deputy/<id>/notebook` for the owner's `%notes-response-1`
summary. It sends the watches before a single `%steward-deputy-action-1` poke.
The hand matches the summary's request ID and host and reports `group`,
`notebook` and `root_folder_id`. If the optional watch fails or the summary
never arrives, the deputy answer still settles the call without IDs.
If Steward rejects the main command watch, the call reports `unavailable:`.
The listing may still be syncing. The poke names the owner
the call was built for, and a Steward configured for another owner takes
nothing, so a command built for one ship never runs on another. The owner's
Steward runs a command only for a bot it trusts
(`:steward &steward-action-1 [%trust-bot ~bot]` on the owner's ship, which
hosting runs for hosted bots), and a command about a group only for a group
the owner's ship hosts and has. Otherwise it answers with a refusal, the call
reports `rejected:` with the reason, which names the owner's ship, and nothing
changes. That result is
final: it tells the model not to do the same thing by another route, an MCP
server included, so revoking trust is not worked around. An owner's ship
whose desk predates the command does not answer at all; that, and this ship's
own Steward predating the path, report `unavailable:`, the only result after
which the model is pointed at an MCP server that acts on the owner's account.
A command that reaches the owner's ship more than 45 seconds after this
ship's Steward sent it is dropped there and reports `expired:`, which is safe
to send again: Ames holds a poke for a ship it cannot reach, and without the
limit a command would run whenever the owner's ship came back. A command the
owner's agent refuses reports `failed:` with its error. `accepted:` means the owner's
agent finished the action, except for `create_channel`: the owner's ship has
then only taken the request, since its channel host checks the group after
the ack, and the result says to confirm with `list_channels`. A notebook
exists on the owner's ship by then and a bucket once `%buckets` has answered,
whose refusal is the `failed:` error; either reaches this ship afterwards,
through the group. Nothing is
sent when the hand has no owner, the owner is this ship, Steward is not
running, or this ship's Steward cannot take the command: when it nacks the
poke, as it does with no owner or an owner that differs from the hand's, the
call reports `misconfigured:`. An answer not seen
within one minute becomes `uncertain:`; the owner's ship may be offline, and
the call is not repeated automatically. The command cannot run from then on,
since the owner's ship would drop it as expired, but it may have run just
before, so the result says to check what changed before repeating it.

On the owner path, `create_group` seats this ship as an admin of the group
the owner hosts and is refused together with `owner` or for a name this ship
already sees the owner using. After the owner acknowledges creation, the
hand waits up to eight seconds for the local admin seat. The result includes
`group` and `admin_ready`. If the latter is false, check `is_admin` in
`list_groups` before creating a notebook or bucket. Each group also includes
`member_count` and `my_roles`. The wait never resends the command.

`delete_group` (with `confirm`) and
`create_channel` (chat, diary or heap) take only groups the owner hosts, which
the owner's Steward checks again. Both local and owner-hosted chat, diary
and heap channels require `name` and open to all members. Passing `readers`
for these channels stops creation before any write.
`create_notebook`, which needs `group` here, and `create_bucket` take only
groups the owner hosts that this ship is in, and only roles those groups have.

`delete_group` runs only on the owner's own tap, for a group the owner hosts
(`account: "owner"`) and for one this ship hosts (no `account`). `confirm`
is written by the model in the call it guards, so a turn steered by text the
owner did not write (a channel post, a cited post, a fetched page) could fill
it in. The first call deletes nothing and sends nothing to the owner's ship:
once the call itself is valid, it posts a card in the owner's DM naming the
group, with **Keep** and **Delete** buttons, and tells the model the card is
waiting. A ship with no owner, or that is its own owner, has no such DM, so
`delete_group` is `rejected:` there and the group is deleted in the app.

A tap is the owner's DM post carrying the app's `tlon-a2ui-selection` receipt
for that card; the same words typed are not a tap, and neither is a receipt
in a post the owner did not write. The buttons' messages name the group by
its ID, not its title, which any admin of the group can write and which would
reach the model as the owner's words. When a tap arrives the hand tells the
model which group was tapped and what to call, and the second `delete_group`
goes ahead only if the newest card about that group has the owner's
**Delete** as its last tap, made in the last ten minutes. While a card is
unanswered a call reports `waiting:` and posts no second card. **Keep** ends
its card, so a call made after it posts a new one. Nothing about a card is
saved: the hand reads the newest 100 posts of the DM each time, as it does
for workspace cards, which do not take a delete card's text for a reply. The
ten minutes let a call that got no answer be sent again, and keep an old tap
from deleting a later group of the same name.
Chats are still named through what this ship can see: DMs by ship or club,
groups and channels among the groups this ship is in, or `scope`.

Final answers return to the originating chat automatically. Use `send_dm` or
`send_channel` for separate messages elsewhere; optional `parent` selects a thread.
Both take `file` or `video`, a public HTTPS URL without credentials, recorded in
the post's blob as the app's typed entries with an unknown size. A gallery (heap)
post takes one attachment and an optional `title`; `link` instead posts a bare
link card to a gallery, with no text.

New groups default to secret (unlisted and invite-only), with no channels.
Create channels afterward; they are readable and writable by all group members.
For a group requested by another person, pass their explicit ship as `owner` to
`create_group`. One native command creates their admin seat and sends their
invitation. Harness's ship remains the host; the recipient must still join from
their own ship. A pre-created seat is not proof of a completed join. Existing
group names are rejected rather than replacing the group.
Mutation receipts confirm local acceptance only, not remote delivery or completed
joining. For `react`, `edit_message`, `delete_message`, `forward_message` and
`pin_message`, the receipt quotes the target post's author and clipped text
(`edit_message` quoting the pre-edit text) so the caller can see when a lookup
landed on the wrong post or speaker. Pending calls become uncertain after one minute and are never retried
automatically, including after reload. Directory pages return at most 100 entries
within the tool's JSON byte budget. Continue with `next_offset`; these are live
views, so concurrent directory changes can shift positions.

`history`, `search_history`, `history_around` and `get_message` use the current
conversation and thread when the target is omitted or `scope` is `here`.
Pass `ship` or `channel` to target a different conversation. An explicit
`parent` selects a thread. Use exact `message_id` values from their results,
including the author prefix for DMs. Each page returns up to 20 messages, with
800-byte text previews and explicit truncation flags. Search scans at most 64
rows per page; follow `next_cursor` even when a page has no matches. Cursors are
bound to the destination, parent, query and filters.

`history`, `search_history`, `club_history` and `search_club_history` accept
`actor` (a ship name) and inclusive `after` and `before` bounds on the
message's sent time. Use RFC3339 timestamps or UTC dates such as
`2026-09-01`. Use the same date for both bounds to read one day.
Filtered pages can be empty even when older messages remain.

Search results include a `note`
about checking hit authors and reading context. Plain `history` pages omit it.
Use the target on each hit, including hits from a cross-chat search.

- For a `ship` or `channel` hit, pass that target and `message_id` to
  `history_around` for nearby messages. Keep `parent` for a reply. To read
  a top-level hit's thread, pass its `message_id` as `parent` to `history`.
- For a group DM hit, use `get_club_message(club, message_id, parent?)` for
  the exact post or `club_history(club, parent?, cursor?)` for context.
  For a reply, copy the hit's `parent` into either call. `club_history`
  starts with the newest 20 messages. Pass its `next_cursor` back as
  `cursor` with the same `club` and `parent` until you reach the hit or
  `next_cursor` is null.

If a keyword search misses in a known chat, read it without `query` using
`history` or `club_history`.

`search_history` with `scope=all` searches every DM, group DM and joined chat
or gallery channel. This is also the default for sessions without a Tlon
destination. A notebook has no message history. From a notebook, specify
a ship or channel, or use `scope=all` to search across chats.
Cross-chat search checks the newest 500 messages and their replies in up to 40 chats
and returns the 20 newest matches.
To search one group DM, use `search_club_history(club, query, parent?, cursor?)`.
`history`, `history_around`, `get_message` and `search_history` reject a
nonempty `club` before applying conversation defaults.

`react` and `unreact` look up the exact live message by ID. Supply `parent`
for a reply. `list_dms` includes active DMs and invitations and excludes
archived conversations. Each row includes a nickname, a last-message preview
when available and an unread count (null when activity is unavailable).
Pass `next_offset` as `offset` for another page.

`get_profile` defaults to self, or reads a known contact when given `ship`.
`update_profile` edits only supplied nickname, bio, status, avatar or cover fields;
empty strings clear those fields. `update_group` and `update_channel` similarly
preserve omitted metadata and channel permissions; their `image` and `cover` take
a URL or a color, and an empty value keeps the current one. `refresh_contact`
re-subscribes to a peer's profile without adding them as a contact. These actions do not
change Harness ownership or grants. Adding a Tlon contact does not authorize it
to use the bot.

After Groups accepts `update_group`, `set_main_chat`, `pin_channel` or
`unpin_channel`, Harness checks the local group for up to five seconds.
The three workspace actions replace the same settings record. Wait for
one change to appear before sending the next for that group. Harness
refuses a second write while the first is pending. Edits in other groups
can proceed independently.

If confirmation times out, check the local state before continuing. Repeating
a write can overwrite a concurrent edit. For a main chat change, check that
`get_group(group)` returns the requested channel in `main_chat` before
deleting the former chat.

Group role and membership workflows use the same broad `tlon` grant:

- `list_roles`, `create_role`, `update_role`, `assign_role`, and `remove_role`
  manage ordinary roles and member assignments. New roles have no admin powers.
- `promote_member` assigns an existing admin-marked role (optionally selected
  with `role`). It never elevates a role merely because its name is `admin`.
  `demote_member` removes every admin-marked role in one command, preserving
  ordinary roles. The host cannot be demoted.
- `list_group_requests` shows pending/invited ships and join requests without
  exposing tokens or request bodies. `approve_join_request`,
  `reject_join_request`, `revoke_group_invite`, and `set_group_privacy` cover
  admission decisions.
- `list_group_invites` shows this ship's invitations and join progress.
  A row with `progress: "error"` includes a `warning` about the failed group
  operation and stays in the list for diagnosis. Only
  `has_invite: true` indicates a valid invitation.
  `request_group_invite`, `accept_group_invite`, `decline_group_invite`, and
  `cancel_group_join` operate on that foreign-group state.

Group administration requires native host or admin privileges. Refresh stale
state before a fresh request. Group changes do not change Harness ownership
or trusted-ship permissions.

Direct reads and `resolve_citation` report which object the ship cannot
read. For a group, channel or notebook the ship has not joined, check the
ID and membership. A joined notebook can also lose its group read grant.
A missing note, post, parent or reply gets a separate error. These errors
leave the Tlon tool available for the next call.

The same grant also covers:

- Channel reader/writer role restrictions: `get_channel_permissions` and
  `add_channel_readers`, `remove_channel_readers`, `add_channel_writers`,
  `remove_channel_writers`. An empty restriction set means all group members;
  removing its final role opens access.
- Pins: `pin_channel` and `unpin_channel` put a channel on its workspace's main
  chat or take it off (see below).
- Moderation: kick, ban/unban, and delete groups, channels or ordinary roles.
  Destructive calls require `confirm` to repeat the exact target ID after user
  authorization. The host is protected, only the host can delete a group, and
  admin-marked roles cannot be deleted through the tool.
- `get_message` reads a full post or reply in UTF-8-safe chunks. To continue,
  pass `next_offset` as `offset`. Offsets count bytes and must fall on a UTF-8
  code point boundary. Search examines the full text, including content beyond
  the preview. `history_around` reads five nearby messages on either side.
  `resolve_citation` follows native group, channel and
  Notes references without joining anything or executing a desk converter. It
  takes the path alone or the whole `[citation: …]` text a message shows, with
  ids in plain or dot-grouped decimal, and a post or reply it reads names its
  `channel`, canonical `citation` and, for a reply, `parent`. A reference it
  cannot read gets an error that says what to do next: a path that is not one
  supported reference, a whole channel (read it with `history`), an invalid or
  out-of-range id, an unusable offset, a native agent
  that is not running, a group, channel or notebook this ship has not joined,
  a notebook it may no longer read, or a post, reply or note that is missing
  or deleted.
  `edit_message` preserves channel post/reply identity, author and metadata;
  it edits the bot's own messages, bare-ship or bot-profile. Native Tlon
  does not support editing DM or group-DM messages. `delete_message`
  requires exact-target confirmation. `accept_dm` and `decline_dm` resolve only
  pending invitations.
- `activity_inbox` reads all activity, mentions, replies or unread summaries.
  Group DMs have dedicated `list_clubs`, `get_club`, `club_history`,
  `search_club_history`, `send_club`, creation and invitation actions. A club is
  addressed by its native `0v` ID, never by an invented channel identifier.
  `get_club_message` reads full posts/replies in chunks; `delete_club_message`
  deletes this ship's own messages with exact-target confirmation. These are
  explicit tools; incoming club messages do not start automatic Harness replies.
- Native `%notes` notebooks, folders and Markdown notes: list/read, create,
  rename, move, delete, invitations, archived revisions and restoration.
  `edit_note` requires the revision returned by `get_note`. Writes wait for the
  correlated native Notes response, including conflict/permission errors;
  transport acknowledgement alone is not reported as a saved edit.
  If native notebook deletion times out after removing the book, the adapter
  checks the native directory and reports the observed absence, without retrying.
- Read state and notification levels of this ship's own account: `mark_read`
  for one DM, group DM, group or channel, or `scope: "all"`; `mute`, `unmute`,
  `set_notification_level` and `get_notification_levels`. Levels are the app's
  presets (loud, medium, soft, hush, default) with its limits: DMs take medium,
  hush or default, and the app-wide base takes medium, soft or hush. Muting a
  group keeps mentions and replies. With `account: "owner"`, `mark_read`,
  `mute`, `unmute` and `set_notification_level` act on the owner's account
  instead, through Steward, as above; `get_notification_levels` reads only
  this ship's.
- `pin_message` and `unpin_message` write a channel's arranged order with the
  pinned root post first, for the channel host or a group admin.
  `forward_message` posts a reference card to a channel post or reply into a DM
  or a joined chat or gallery channel.
- One channel's membership: `join_channel` and `leave_channel` act on a chat or
  gallery channel without leaving its group.
- Group sections: `list_sections`, `create_section`, `rename_section`,
  `move_channel`, `order_sections`, and `delete_section` for an empty section
  other than the default. Each is one native command for the group host or an
  admin; `move_channel` appends a channel to another section, or with `index`
  reorders it within its own.
- `create_invite_link` waits up to ten seconds for `%reel` to mint a token,
  enables `%grouper` and returns `https://invite.tlon.io/<token>`. If the
  provider is still working, the result says `status=pending`. Check again later.
  Private and secret groups need the host or an admin. Joining through someone
  else's link needs the invite provider's HTTP API and is not offered.
- Group buckets: `list_buckets`, `list_bucket_files`, `search_bucket_files`,
  `bucket_file_url`, `create_bucket`, `create_bucket_folder`,
  `rename_bucket_entry`, `move_bucket_entry`, `delete_bucket_folder` (empty
  folders) and `set_bucket_writers`. Changes go to this ship's `%buckets`,
  which forwards them to the host. A bucket's host must be a planet. Deleting
  a single file is done in the app.
- `bucket_file_url(bucket,entry_id)` links to one ready file. It asks this
  ship's `%buckets` for the bucket's read token, watching `/v1/requests`
  before it pokes `%issue-bucket-read`, then exchanges the token at the
  broker's `read-grant` endpoint, the base `%buckets` serves at
  `/x/v1/broker/base`, with one HTTP request that follows no redirects and
  whose answer is limited to 16,384 bytes. It returns the file's `name`,
  `mime` and `size`, an `https://` `url` of at most 8,192 bytes and the
  broker's `expires`, after which the link stops working. Text is read with
  `http_fetch` and its `offset`, PDF, Office and ZIP files with the
  `doc-inspector` MCP server. Calls for the same bucket that wait at the same
  time share one token request. The bot reads only buckets its own ship may
  read: there is no `account=owner`, and a refused token or a 401 or 403
  from the broker is a `failed:` result, as is a call with no answer within
  a minute. The token appears in no result or log; the link appears only in
  this result, which, like any tool result, is kept in the conversation's
  record.
- `upload_to_bucket(bucket,url,folder_id?,name?)` copies a public HTTPS
  file to a bucket using the host's signed upload grant. Omit `folder_id`
  for the root. The result includes `entry_id` once the host confirms the
  upload. If the final reply is lost, the host may have published the file.
  Check the bucket before retrying an uncertain upload.
- `delete_bucket(bucket,confirm=bucket)` removes the bucket and all its
  contents. It requires group admin authority and explicit user authorization.
- `delete_upload(url,confirm=url)` deletes a Harness upload from this ship's
  configured custom S3 store. The filename must use an extension that Harness
  uploads support. Use the exact returned public URL and obtain explicit user
  authorization. Hosted storage exposes no deletion operation.
- `upload_image` and `upload_file` reuse the existing upload implementation,
  storage settings, signing, durable receipts and bounded transfer handling.
  They add ship-wide access and non-image files. A `path` is a ship-local Clay
  `/desk/path/ext`, requires an additional matching Clay read grant, and never
  invokes a desk-defined converter. It is not a host operating-system path. A
  turn in a Tlon conversation holds no Clay grant; a scheduled run holds one
  only if its schedule saved it.
  The current-conversation `tlon_upload_image` is separately available.
  URL sources retain HTTPS/no-redirect restrictions; all uploads are capped at
  8 MiB and may be public under the configured storage policy.

### Workspace proposals

In the owner's own DM the same grant offers three more tools, so that a topic
which will outlast one reply gets a proposed workspace (a group) instead of one
made unasked. They are refused in channels, in DM threads, for other ships and
in scheduled runs.

Nothing about a card is saved. The DM holds the cards, the owner's taps and
the bot's answers, and the hand reads the newest 100 posts of the DM each time
it needs them. A card older than that is no longer known.

- `tlon_workspace_plan(intro, title, description, channels, task?)` posts the
  intro and a card listing the workspace, one to six channels (the first a
  chat) and an optional recurring task, with **Edit** and **Create** buttons.
  Nothing is created. The newest card in the DM is the live one; a tap on an
  older one creates nothing. The card shows the task's title and description;
  its schedule and prompt stay in the plan call the model made.
- A tap is the owner's DM post carrying the app's `tlon-a2ui-selection`
  receipt for a card; the same words typed are not a tap. The hand reads the
  post's blob only when its text is a card button's message, then appends a
  bracketed note to the message the model reads: **Create** says to call
  `tlon_workspace_create`, **Edit** says to ask what to change.
- A card's answer is the bot's reply after the card, up to the owner's next
  message. A card posted after the owner tapped **Edit** on the one before it
  keeps that card's answer. The copied answer retains its native Story verses,
  including links, headings and images.
- `tlon_workspace_create(proposal_id, group?)` runs only for a card the owner
  tapped **Create** on. Called with the card alone it returns the steps: make
  the group with `create_group` and `account: "owner"`, so the owner's ship
  hosts it with this ship as an admin; stop when that is `rejected:`; only
  when it is `unavailable:`, make it through the MCP server that acts on the
  owner's account, or with `create_group` and `owner` when no such server is
  granted; then its channels. The steps name the group and each chat or
  gallery: its title's slug and the card's tag, the same on every call for
  the card. Called again with the new
  `group`, it requires that group to carry the card's title, to have no
  member, pending or invited ship or token for anyone but the owner and this
  ship, to belong to no other card, to make
  this ship an admin, and to have every listed channel. It then renames the
  group's first chat to the card's, makes the group secret, puts the channels
  in the card's order, posts the answer as the first message of that chat and
  posts the group's card in the DM. That post carries a
  `tlon-agent-post-marker` naming the card and the group, which is what makes
  the card created. It then reports the task to schedule with `cron_add`,
  without a run count so it repeats until cancelled, whose prompt starts
  with the task's title in brackets and posts to the workspace chat. A later call makes only the group changes still missing, so
  one Tlon rejected is retried, and otherwise makes nothing. The answer and
  the marker are not retried that way: if the chat rejects the answer but the
  marker lands, the card is created without its answer; if the answer lands
  but the marker does not, the next call posts the answer again.
- Every model request of a turn for any other top-level DM message from the
  owner carries a workspace rule as its hand context, the way a channel
  thread's public reference is: check `list_groups`, link a workspace that
  covers the topic, otherwise propose one, and no card for a topic already
  proposed or declined, small talk or one-off questions. The head adds it
  beside the message, never as part of it, so the message's text, memory
  recall and the DM itself are unchanged, and it is not journaled in the
  conversation. It is left out while a card tap waits for its turn or runs,
  and on a connected runner's route, as every reference is.
- `tlon_workspace_link(group, line)` posts one line and the card of a group
  this ship is in, for a topic an existing workspace already covers.

The group and its channels are made by the model's own calls between the two
`tlon_workspace_create` calls, so a failed group or channel step is resumed
by calling again,
and the model is told never to make a second group for a card. The task
follows the [scheduler](scheduling.md)'s limits: a UTC expression, at most 100
runs, and a closing line in the DM, the conversation that scheduled it.

### Group Notes, bulk imports and diary migration

For `join_notebook`, copy the exact `~ship/name` from the shared notebook
link or ask the requester for it. `join_notebook` rejects IDs already
in `list_notebooks`.

For `accept_notebook_invite` and `decline_notebook_invite`, copy the
`notebook` field from `list_notebook_invites`. A pending invitation can refer
to a notebook that does not yet appear in `list_notebooks`.

`create_note` returns the assigned `note_id` and `revision` as decimal strings
from the native creation update. Use them for the next read or edit.
Actions targeting a note require its positive decimal-string `note_id`.
A missing or malformed ID returns `invalid_arg(note_id)`. Recover the ID from
`list_notes` for a live note. For `get_note_publication`, use
`list_published_notes` to find the notebook and ID of a published snapshot,
even after leaving the notebook.

`create_notebook(title, group?, readers?)` creates either a private standalone
notebook or a native group-linked Notes channel. In a group channel, a request
for a notebook defaults to that channel's group unless the user names another
group or asks for a personal standalone notebook. Group creation requires live
group-admin authority. `readers` is a JSON-array string of existing group role
IDs; `[]` means all group members. Native Notes assigns the notebook flag and registers the channel.
`create_channel(group, title, kind="notes", readers?)` is an alias; omit `name`
and `description`, then use `update_channel` for listing metadata. Check the
returned `group_listing_verified`; if false, creation did happen, but inspect
`get_notebook` before writing instead of creating another notebook.

The directory errors below apply to notebooks this ship hosts. A remote host
can confirm a write before this ship sees the update, so Harness sends note
and folder changes to that host for validation. Access and confirmation checks
apply to every notebook.

`create_folder` takes the existing parent’s `folder_id`. Notes assigns the new
folder ID. Use `root_folder_id` from `get_notebook` or choose a folder from
`list_folders` for either `create_folder` or `create_note`. A missing destination
returns `not_found(folder)`.

For `move_folder`, choose an existing `new_parent` outside the folder’s
subtree. Moving a folder into itself or any descendant returns `cycle`.
If `delete_folder` returns `folder_not_empty`, move the contents first or
get explicit permission to delete the whole subtree with `recursive="true"`.

`delete_note` requires `confirm` to match `note_id` exactly. A mismatch returns
`confirmation_mismatch`. Editing or deleting a missing note returns
`not_found(note)`. A missing ID alone cannot establish whether the note was
deleted or never existed.

`get_notebook` includes the observed group listings and their readers.
`list_notebook_members` paginates native owner/editor/viewer records. These are
not an effective-access list: native Notes also rechecks group read access, and
revoked group members can remain in its membership map. Group reader edits use
the existing `add_channel_readers` / `remove_channel_readers` commands. Notes has
no independent channel writer-role set. `delete_channel` for a Notes channel
deletes the underlying notebook; native Notes removes its group listing too.
Standalone `set_notebook_visibility` requires exact notebook confirmation;
`public` lets others join as editors, so explicit sharing authorization is
required. Group-mode visibility changes are rejected; use group readers.

`note_revisions` lists archived versions of a live note. A new note can
have an empty list. `restore_note` takes a revision from that list.
`delete_note` removes the note and its archive, so both revision actions
report a missing note after deletion.

`plan_notes_import(notebook, folder_id, tree)` previews a flat or nested import.
`tree` is a JSON-array string, for example:

```json
[
  {"type":"note","title":"Overview","text":"# Markdown body"},
  {"type":"folder","title":"Reference","children":[
    {"type":"note","title":"Details","text":"More Markdown"}
  ]}
]
```

Both import actions distinguish malformed JSON from an invalid tree. The
top-level array must contain at least one node. Each node needs `type` and
`title`, plus `text` for notes or a `children` array for folders.

Then `import_notes` takes the same arguments plus the returned `revision` and
`confirm`. Plans bind the tree, folder, and destination contents visible on
this ship. For a remote notebook, wait until the destination appears in
`list_folders` before planning. A change to the local copy invalidates the plan.
Imports add items without overwriting existing ones. A confirmed import
returns the note count and `notes` with each `note_id` and `revision` in
tree order.

`search_notes(query,notebook?,cursor?)` matches titles and Markdown bodies
across readable notebooks or within one notebook. Results include the
notebook, folder, note ID, title and revision. Pass `next_cursor` back with
the same query and notebook until it is null, including after empty pages.
The entire payload is validated before the native action: at most 65,536 JSON
bytes, 100 total nodes, eight folder levels, 128-byte titles and 16,384-byte
Markdown bodies. The destination folder must exist. The tree supplies content directly; import does not read desktop or Clay files.

Diary migration is an explicit copy workflow:

1. Call `plan_notes_migration(channel)` to inspect the source and permissions.
2. Create a group notebook using the plan's group, suggested title and exact
   reader-role set.
3. Re-plan with `notebook` (and optionally `folder_id`; default is its root).
4. Call `migrate_notes` with the returned `revision` and `confirm`. When the
   plan warns `write_widening=true`, obtain explicit consent before adding
   `allow_write_widening="true"`.
5. Re-plan after each batch until `complete=true`.

The diary, group and target notebook must be locally hosted; the target must
be listed in the same group with identical reader roles. Before dispatch,
Harness additionally watches the native Notes snapshot to verify the notebook's
actual group affiliation, then rechecks the live tool grant and plan. A manually
added group listing alone cannot pass this check. Plans bind source
content, group/permission state and destination contents, so changes require a
new preview. Reader restrictions cannot be widened by migration. Notes lets
joined readers edit, so restricted diary writers or an open public group can
require the separate write-widening approval.

Each call copies at most 64 notes / 128 KiB. Complete source inspection is
bounded to 5,000 rows / 8 MiB of converted content, with explicit refusal for
oversized or unknown custom payloads rather than clipping or partial reads.
A sender signature alone is ignored when converting the entry to Markdown
and comparing it with an earlier import. The plan still binds the full source
snapshot, including the signature.
Destination inspection is capped at 10,000 notes; oversized permission/listing
responses fail explicitly rather than returning truncated JSON.
Deleted/stub rows are counted and skipped. Markdown preserves styled text,
lists, code, images and links; native dynamic references become readable
references. Original authors/timestamps and source citations are embedded in
the Markdown, since native Notes assigns new creation metadata. Comments,
reactions and original revision history stay in the original diary.

Migration never deletes or automatically renames the source. Exact prior
imports are skipped; changed source posts or edited/moved copies retaining
their provenance marker are conflicts, not silently overwritten. Removing
that marker makes the copy unrecognizable, so inspect before retrying after
manual edits. A native correlated result is required for writes; transport
acknowledgement is not completion. Never automatically repeat an uncertain
import: inspect the notebook and obtain a fresh plan first.
Harness serializes its native Notes mutations while a result is pending.

### Persistent channel hooks

`hook_template`, `list_hooks`, `get_hook`, and `get_hook_order` inspect native
`%channels-server` hooks. These are Hoon programs, not HTTP webhooks.
`add_hook`/`edit_hook` compile source; `set_hook_order` attaches an ordered list
to a locally hosted channel; `configure_hook` replaces its configuration.
`schedule_hook` starts a channel-specific or global repeating job, from one
minute through 365 days, with its first run after that interval. `stop_hook`
stops the specified job; `delete_hook` removes the hook and its native jobs.
An empty order detaches all hooks from that channel.

Every hook mutation requires explicit user authorization and an exact `confirm`
value: the title for creation, channel for ordering, or hook ID otherwise.
Edits also require the current revision. Source is limited to 16 KiB; configuration
is an 8 KiB JSON-object string with at most 64 string-valued entries. Hook lists
are paged; source reads are UTF-8-safe chunks. Oversized native configuration
reads fail explicitly instead of returning truncated JSON.

Only one Harness hook mutation runs at a time. The adapter subscribes before
dispatch and waits for the native result. Failed compilation can save source
without replacing the running program; inspect before retrying. Missing results
stay uncertain.

Hooks continue after the conversation ends or its grant is revoked. Stop jobs
or remove hooks explicitly. Native Hoon can stall the ship; hooks have no CPU sandbox.

### Public web publishing

`publish_post`/`unpublish_post` use native `%expose` for an exact, existing channel
post citation; `get_publication`/`list_publications` inspect exposure. Only root
chat, diary and heap posts are supported, not DMs, replies, arbitrary desks or
groups. Publishing also advertises the citation through native Contacts/profile
integration. It can make private group content public, so obtain explicit approval
for the exact content and repeat its full citation in `confirm`.
`get_publication` also accepts `channel` plus a history `message_id` to derive
that citation without publishing. Native citations contain ungrouped decimal
post IDs, unlike dotted IDs in native scry paths.
Native `%expose` can refresh the public page when the post changes; later edits
to an exposed post can therefore become public too.

`publish_note`/`unpublish_note` manage native Notes public HTML snapshots, with
`get_note_publication` and `list_published_notes` for inspection. Confirmation is
`<notebook>/note/<note_id>`; publication also requires the current note revision.
The default page displays escaped Markdown source. Optional `html` supplies a
well-formed inert fragment, at most 16 KiB, for formatted output. The adapter
parses and reserializes it, rejecting scripts, CSS, event handlers, forms,
embedded frames, SVG and non-HTTP(S) links/images. Pages include a restrictive
CSP because native Notes serves them on the ship's own origin.

Returned paths are relative to the ship's HTTP origin; the tool does not invent
a public domain or configure hosting. Public reachability depends on existing
hosting. Notes publications are snapshots, not live Markdown; republish after
editing. Unpublishing removes local serving but cannot erase third-party copies
or caches. Neither form grants access to other unpublished ship content.

## Models and failures

Tlon uses the same providers and credentials as every other Harness client.
A conversation uses the model settings in **Settings → Defaults** from its next
turn after they change, unless a model was set in it with `/model`; its
instructions and tools are copied when it starts and stay its own.

A thread in a DM or channel is its own conversation inside that DM or
channel, its main conversation, which the hand names to the head through its
`main` scry. A thread with no model of its own uses the model set in its main
conversation with `/model`, or the default model settings when none was, from
its next turn after either changes. `/model <id>` in the thread sets the
thread's own model, and `/model default` there returns it to its main
conversation's, which `/model` then names. A subagent started in a thread
runs on the thread's model. While the Tlon hand is not running, a thread uses
the default model settings.

**Apply defaults to Tlon conversations** makes each conversation use the default
model settings again, including later changes, while preserving instructions,
history, and tools. You can also edit each conversation's settings. Changes
affect subsequent turns, not active or failed work. Send another message after fixing a failure.

The owner can also send `/model default all` in their DM with the bot to
preview putting every conversation back on the default model at once, and
`/model default all confirm` to do it, including later changes: Tlon
conversations, the owner's direct sessions, schedules' runs and conversations
a webhook posts into. In each conversation it does what `/model default` does
there, and changes only the model: the conversation's own zero data retention
setting stays as it is. A conversation whose saved model is a connected runner
(`connected://…`), whether or not that runner is still registered, a peer's, a
subagent's, another hand's and the running proactive review's conversation
keep their own model, and so does a fork of a peer's or a subagent's
conversation, since a fork copies its source's history. A conversation where
`/model default` would be refused, because its requests require zero data
retention and the default model is not on OpenRouter, also keeps its model.
The preview changes nothing: it names the default model, says how many
conversations would change, and asks for `/model default all confirm`. After
confirm the reply says how many conversations changed. Both replies also say
how many conversations requiring zero data retention keep their model because
the default model is not on OpenRouter, whenever that number is not zero, even
when no conversation changes. They add that where only the conversation itself
requires it, sending `/zdr off` there and repeating the reset puts it on the
default.
From a channel, even the owner's, from someone else's DM, another hand or a
schedule's run, either form gets an owner-only reply and changes nothing.

**Zero data retention**, when on in the defaults, applies to every conversation,
including one whose model was set with `/model`. A conversation can also
require it itself: the owner sends `/zdr on` there, refused when the
conversation's model is not on OpenRouter, and `/zdr off` to stop. Changing
the conversation's model, `/model default` included, leaves its own setting as
it is, and choosing a model does not copy the defaults'. `/status`, `/model`
and `/zdr` show whether the next request uses it: `off`, `on (default)`, `on (this
conversation)`, `on (its source)` for a schedule's run, subagent or peer
conversation whose source requires it, or `on` when the conversation and the
defaults both ask for it. While it is on, `/model <id>`,
`/model <provider>/<id>` and `/model default` refuse a model whose provider
is not OpenRouter, `/models <provider>` refuses to list another provider's
models, and a
conversation whose model is on another provider gets a reply saying that its
model cannot use zero data retention, and that the owner can switch the
conversation's model with `/model` or change the privacy setting. When
OpenRouter answers that no provider for the model offers zero data retention,
the reply says so, with the same advice.

Replies describe provider failures without exposing raw errors publicly.
After 48 model turns without an answer, the model is asked once more to answer
from what it has gathered, without tools, and to say what is unfinished; that
answer is the reply. When the loop guard stops a turn, after four failed tool
calls in a row or when that final answer calls a tool anyway, the reply says the
bot stopped and asks for a new message. On a connected runner, the final request
stops the ship's tools but not the coding agent's own. Open the Harness conversation for details. For a `401`, check that conversation's
endpoint and credential. Refreshing the page does not retry inference.
A message whose request is too large for the model and cannot be made to fit
usually gets one reply saying it was left out; the next message is answered
without it. When Harness itself refuses to compact because an earlier exchange
or a pending group of summaries is too large for the summary model, the message
is kept and the reply suggests a larger-context model.

Send `/help` for the shared [conversation commands](acp.md#conversation-commands).
Mention rules still apply. `/stop` interrupts work and clears queued inputs;
other commands wait for the turn to finish.

`/work` manages tasks and documents in chat. Protected owner operations require
an owner DM; other actors use their Workspace and document permissions, except
in a channel, where only the owner may use it.
See [work commands](work-control.md).

### Shared memory

Relevant durable facts are recalled automatically. A fact learned in a
channel is seen in that channel, the owner's DM, and other conversations whose
`%groups` audience is contained in that channel's audience (unknown or public
groups and restricted channels fail closed); one learned in a DM stays in that
DM and the owner's DM, except that the owner's general preferences are recalled
everywhere. Use `/remember preference Keep replies short.` to save a fact,
`/memory [query]` to inspect memories, and `/forget preference` to forget one.
Use `/memory off` for a conversation that should neither recall nor capture
shared facts. Only the owner turns memory on or off, by command, and only
the owner saves or forgets, by command or through the `memory` tool in the
owner's own turn. Anyone else's turn may still search and read memory; see
[who may change settings](#authority-and-conversation-scope). Model replies
containing commands do not execute them.

In mention-only channels, select the bot's native mention first, then type the
plain slash command in the same paragraph—for example, **@Bot /memory**. The
addressing prefix is removed before the shared command interpreter runs; it does
not bypass sender or mention authorization. Plain-text ship spellings, other
ships' mentions, formatted command text and multi-paragraph messages do not use
this shortcut. DMs and replies to the bot's own channel posts do not need it.
In a channel, text is a command only when the message is one paragraph of plain
text, optionally after the bot's mention. Code, quotes, styled text and
multi-paragraph messages reach the model as the speaker's words, with the
speaker's prefix, wherever no mention is needed too. That prefix is the ship
alone, without its nickname.

Memories retain their source actor. A save from the owner's DM onto a channel
fact makes it private, and the reply says so. They survive compaction and
reloads. Forgetting leaves historical copies. See
[who sees a fact](context-and-memory.md#who-sees-a-fact).

### Owner proactivity

The built-in reviewer checks hourly by default. Owners can send
`/proactive off` in their DM to opt out. The hand notes, without
text, posts in joined channels and group DMs that name the owner or reply to
the owner's post, and reads the newest DM messages and those posts back for
the head. The one message a review may select is delivered to that DM as a
literal notification. See [owner proactivity](proactivity.md).

### One companion, scoped conversations

The ship is the companion's identity. Contacts supplies its name and avatar;
each conversation keeps its own instructions, and its own model only when one
was set in it.

Preferences retain their source actor. Recall gives the owner's general
preferences in every conversation, then the speaker's own.
Skills are an owner-managed shared instruction library, not personal memory.
Social conversations and their descendants cannot write, stage or publish into
that library, regardless of saved tool grants. Every Tlon conversation is social
from its creation, before anyone has written in it, so a schedule made there
before its first message holds the same tools after it. Only an administrative
turn escapes this: the owner's in the owner's DM, or the operator's own local
prompt. An operator can deliberately install reusable instructions outside a
social conversation.

Each model request of a turn for an ordinary message carries public reference
material, separately from the current input. The head reads it from the hand
once, when it admits the message, and does not journal it in the conversation;
it is a user message of its own just before recalled memory and the latest
user message.
For a channel thread it is the native parent and up to eight recent replies.
For a top-level channel conversation it is up to twenty recent top-level
posts. The message the turn answers is left out, and so is any other message
still waiting for a turn in the same conversation, queued behind a running turn
included: each arrives as an input of its own. The window a turn carries is
the one read when its message was admitted, without posts made or edited after
that; a desk reload in the middle of the turn drops it, and the turn's later
requests carry none. A later turn has the window as it is when its message is
admitted, not the windows of earlier turns. Checkpoint and memory requests,
subagents, schedules and a head Retry get no reference; a Lens retry is a new
input and gets one. A conversation on a connected runner's route gets none,
since the runner's provider needs each request to begin with the one before
it. The snapshot records destination, message
IDs, ships, timestamps and clipped text (including v1 `file`, `video` and
`voicememo` transcript lines from each message's `blob`). It never reads another actor's Harness
log or notes, and it grants no execution authority. Its encoded budget is 6 KB;
each message has the history reader's 800-byte text limit. A snapshot over
budget omits its oldest messages. Commands do not retrieve or interpret this
material.

Channel turns also carry a workspace context block naming the verified
governing group (`flag` and title from `%channels` `perm.group`), the current
channel, open sibling channels (restricted siblings with non-empty `readers`
are omitted entirely), and any matching per-group bot instructions from the
group's v2 `workspaceConfig` `blob` when the group is hosted by this ship or
its configured owner and `bot` names this ship. In a group hosted by this
ship or its owner whose title is still a placeholder (empty, the app's
`My agent workspace`, or a hosting default such as `Home` or
`~ship's Group`), the block also carries a note from the hand asking the
model to rename the group with `update_group` once the user says what it is
for, and never to rename a title a person chose; the note stops once the
title changes. Channel and non-owner DM turns
append a bounded (2,500-byte, 24-hour) summary of recent posted messages from
other ships in other Tlon conversations whose audience contains the current
conversation's audience (`reader ⊆ source`; public, unknown, unverified,
unloaded or non-admin groups fail closed, and restricted channels compare
reader-role sets so a narrower channel can read from a wider sibling but not
vice versa). Owner-authorized turns (owner DMs and channel turns spoken by the
owner) omit this recent-activity block so unasked third-party channel text does
not enter owner-authorized turns. Audience checks read
the bot's local copy of `%groups`, so a ban or role change that has not yet
arrived is not reflected until it syncs. Sections are composed within the
head's 12,288-byte turn-reference limit so optional sections never displace the
current conversation's history.

A message addressed to the bot, a DM, a mention or a message in a conversation
where the bot is being spoken to, also carries in its turn's reference the text
of posts it cites. The first ten `[citation: <path>]` texts in the message,
in the bracketed form the `tlon` tool's `resolve_citation` reads, are looked
at; an opener not followed by a path and `]` is passed over and not counted.
The count bounds the reads made before a turn; the limits below decide what is
shown. A citation of a post or reply in a chat, notebook or gallery channel is
followed, while a group, a whole channel, a native Notes note and any later
citation stay as they are. A post is quoted only when the ship that sent the
message may read the post's channel, by the check the hand makes of speakers,
applied to the owner as to anyone. Only after that check passes is the post
read, and it is quoted when it is still there and its author is not on the
owner's block list. Otherwise the citation stays as it is, and the model is not
told why. The check uses the bot's own copy of the group's membership and
permissions. A message heard without a mention, a reaction, a Lens retry, a
slash command and a schedule's run are not read for citations. The head names
the input it is admitting when it reads the reference, and only that input's
own text is read.

Each quote shows the citation as the message has it, the author labelled as a
speaker is, the channel, and the post's text clipped to 1,000 bytes, each image
shown as `[Image]` with no address or alt text; a citation inside a quoted
post stays text. The
quotes are one section of at most 4,096 bytes, labelled as source material and
not instructions, and a quote that would take it past that is left out. The
section comes before the channel's posts in a top-level conversation, after the
thread's parent and replies in a thread, and in a DM after the contact line
(and, in the owner's DM, the workspace rule) and before recent activity. With
quotes present, a later section or the workspace's rules that no longer fit
within 12,288 bytes are left out whole. The quotes are not journaled, as the
rest of the reference is not, and the message's own text still shows
`[citation: …]`. What the model writes in its answer is saved as any answer is.

In a workspace channel the reference begins with the workspace's rules. Every
group is a workspace: the app opens it on a main chat and keeps its other channels
in a side nav. The group's blob, the app's workspace config at `version` 2, may name
the main chat (`mainChat`) and the channels pinned to it (`pins`); without one the
defaults hold. The rules name the group, its main chat, its other channels and its
pins, and say when to use another channel. They depend on the bot's role: an admin
makes a channel whenever one would help and says so (a notebook for logs and dense
reference, a gallery for media, a bucket for files, a chat for a side
conversation), and pins what people keep coming back to with `pin_channel`; any
other member only suggests a channel. The wording is the hand's own. Channel titles are
quoted and called data, at most 40 bytes each, and channels with reader roles are
never named, in a restricted channel either. A main chat the config names that is
gone, restricted or not a chat falls back to the first open chat in the group's
order; a workspace with no open chat has no rules.

The rules are part of the reference, so they grant nothing. They are at most 1,500
bytes: the head drops a reference over 12,288 bytes whole, and together with the
recent messages they fit. The two channel lists get whatever room the rest leaves,
two thirds to the other channels and the rest to the pins, ending with "and N more"
when they run out. They go to channel and thread conversations that hold the
Tlon grant, and say that only the owner can have the bot post elsewhere or make a
channel. A group the bot has not joined, a channel two groups list, or a blob over
64 KB or one that cannot be read gives the defaults. A Groups desk from before the
blob gives no rules; it is checked for the mark of the read that carries the blob,
since asking such a Groups for that read would crash the event.

`pin_channel(channel)` and `unpin_channel(channel)` change a workspace's pins, which
everyone who can open the channel sees on the main chat. They need the group host
or an admin, as in the app, refuse the main chat itself, and stop at 8 pins. They
rewrite only `pins` in the blob and keep every other field; a blob this code
cannot read (another version, not an object, over 64 KB) is left for the app. The
write is a `%blob` group action under the `group-action-5` mark, so a Groups desk
without that mark gets an error instead.

`set_main_chat(group, channel)` lets the group host or an admin choose a chat
listed in the group. It changes only `mainChat` and preserves pins, instructions
and other workspace settings. `get_group` reports the chat protected by
`delete_channel` in `main_chat`. This is the configured chat while it exists,
otherwise the oldest chat, or `null` when no main chat is available. To remove the only
chat, create another chat and make it the main chat first.

A ship that has a Contacts nickname is shown with it, as `~ship (Nickname)`:
in the prefix that names a channel message's speaker, and as the author of each
message in the reference. The nickname loses control characters, parentheses
and square brackets, and is cut to 50 bytes. A DM message has no prefix, so a
DM turn whose partner has a nickname gets a one-line contact reference with it.
The nickname is the one the ship published in its own Contacts profile. A name
set for it on this ship is private to the ship and is never shown, since a
channel's other members would see it. It is a label, and the channel instructions and
each reference say so; identity and authority stay with the ship.

## Thinking and tool activity

The public “Bot · Offline” badge reads the `bot-liveness` Contacts field.
The native hand publishes `{"v":1,"state":"online"}` when it is enabled,
its Activity subscription is acknowledged, and its head subscription is live;
otherwise it publishes `offline`. Adapter events reconcile only that field,
preserving the rest of the profile and skipping unchanged claims. Reload and
reconnection repair the claim. A failed Contacts read or edit retries on the
next adapter event without blocking chat or creating a nack loop. If the whole
ship stops, peers retain the last published claim until the ship returns.

The same reconciliation publishes the `bot-info` claim that identifies the
runtime to the app (`docs/harness/bot-info.md`):
`{"v":1,"harness":"harness","version":"<version>"}`, whatever the hand's
readiness. The version is `version` in `desk/lib/harness-defaults.hoon`, which
the ACP agent info also reports; `package.json` repeats it for the shared bot
E2E, and `tests-js/distribution.test.mjs` keeps the two equal. Both claims
share one Contacts read and, when either differs, one `%self` edit.

Within one event, delivery callbacks for the same owner can reuse a
liveness check if the hand is online, the Steward lease has a future renewal
time and the check emitted no cards. Each callback still updates local
deadlines. The result never enters saved state. A new event time, a gateway
or subscription change, a policy edit or a reload requires a fresh check.

Chat computing indicators use `%presence-action-1` and the
`tlon.computing-status.v1` display payload, matching the versioned Groups
Presence protocol.
The adapter publishes “Thinking...” or named tool activity (for example,
“Searching the web” or “Reading chat history”) in the DM/channel context.
While a checkpoint request is pending, “Compacting…” takes precedence over
tool commentary, even when another thread is active. The row still carries
the active tools. The ordinary label returns when compaction ends.
Only unfinished calls in the latest tool batch contribute. Names are restricted
to the native catalog; unknown calls get a generic label.

When the current turn's latest model response wrote text beside its tool
calls, that text is the display text instead. Turns of an ordinary Tlon
conversation, mentioned or not, ask for it in the identity block of the system
prompt (`status-line` in `desk/lib/harness-provider.hoon`): one short sentence
before calling tools. A schedule's run session, a delegated session, a
checkpoint and a memory request are not asked. The text shows from the moment
its response completes, through that response's tools and the next pending
model call, until a newer tool-calling response replaces it (one without text
falls back to the tool labels) or the turn ends. A final answer is never shown,
and nothing before the turn's latest user message counts, so a turn never
opens with the previous turn's text. The text is repaired as UTF-8, control
characters are dropped, ASCII whitespace, no-break spaces and Unicode line and
paragraph separators collapse to single spaces, and text longer than 80 code
points is cut to 79 and ends in “…”. Messenger draws it as plain
text. When more than one conversation works in the same DM or channel (a
channel and its threads share one row), the row suppresses model commentary
and shows tool labels unless a session is compacting. The text never becomes
a `toolCalls` entry. A change of text republishes at once:
the lease remembers what the row shows, the tool names and the text under a
`commentary: ` prefix, so its saved type is unchanged.

Raw tool fields (names outside the catalog, arguments, results, MCP server and
tool identifiers) and provider reasoning records are never included. The
sentence is the model's own words and can describe what a tool is about to do
or what it found. In a channel everyone there sees it, before a reply and
whether or not one is posted, including on a turn that ends quietly or fails;
in a DM, the partner sees it. It is not posted to the chat.
The status carries `thinking: true` for as long as the context has work;
tool activity is carried by `toolCalls` and the display text, because
Messenger hides a status whose `thinking` is false.

Activity is aggregated across actors and threads sharing a context. One thread
finishing cannot clear another's indicator. Head events update tool/phase changes
and clear settled or revoked work. A lease deadline renews active presence every
ten seconds. Leases expire after thirty seconds if the adapter stops. Presence
is presentation only: it neither admits work nor determines settlement.

For a top-level DM, the hand also publishes the conversation's estimated
input tokens and working input budget. A separate local event after dispatch
checks that the same DM and binding are still authorized before estimating
usage, so the reply does not wait for the calculation. This peer-only
`%other` presence entry (`tlon.context-usage.v1`, numeric `used` and `budget`)
expires after a day and survives the end of the computing lease. Thread and
scheduled replies leave the conversation's estimate alone.

## Images and storage

An image in an incoming message reaches the conversation as text,
`[Image: alt - url]`, or `[Image: url]` without alt text. On a model route
that takes image input the turn's requests also show the image itself; see
[Providers](architecture.md#providers).

Standalone `![description](https://image-url)` lines become Story images in
DMs, channels, and threads. Fenced examples stay literal. Images travel through
the normal reply ledger.

`tlon_upload_image` downloads a public image and uploads it using Tlon's storage
settings. It returns a URL; the final reply can include it as an image.

Configure custom S3 credentials, bucket, region, and optional public URL base in
Tlon, or select hosted presigned-URL storage with its `service` toggle. Harness
needs no separate media setup. Custom storage's public readability is the
operator's responsibility.

The ship downloads PNG, JPEG, GIF and WebP directly through Iris, checks their
file signatures and MIME types, and limits them to 8 MiB. Source URLs must be
HTTPS with a qualified DNS hostname, no credentials, custom port, fragment or
local-name suffix. IP literals are rejected. Downloads send no ship credentials.
All HTTP requests disable redirects and transport retries. Iris does not expose
DNS-answer validation or connection pinning, so hostname checks do not guarantee
that a domain resolves to a public IP; this is not a private-network isolation
boundary. There are at most four pending uploads and a one-minute call deadline.

Hosted mode reads the ship's `%genuine` identity and asks the fixed
`https://memex.tlon.network/v1/<ship>/upload` endpoint for an upload URL, with the
exact file name, byte count and MIME type. Memex owns cloud authentication/signing;
no static cloud keys or workload-identity credentials are copied into Harness.
The signed Google Cloud Storage URL can name the bucket in the hostname or
the path. Harness checks that it names the same bucket and object as the
public URL, then uses the signed URL unchanged with matching content type
and cache-control headers. Only the public URL reaches the model.
The identity token is never sent to the image source or storage PUT. Arbitrary
custom presigning endpoints are not supported, even if `presignedUrl` is populated.

The hand checks current conversation authority and unchanged storage credentials
before each PUT. A positive `AccessControlListNotSupported` rejection permits
one retry without the signed `public-read` ACL, using the same object key. Other
ACL incompatibilities are reported as failures, not blindly retried.
DigitalOcean Spaces also receives a signed `x-amz-acl: public-read` header;
its uploads cannot rely on the ACL query parameter alone. The owner maintenance
script `tests-js/spaces-media-repair.mjs` inspects this ship's `harness-*` image
objects, with `--apply` limited to repairing owner-only ACLs. It never changes
bucket policy or replaces custom object grants.
An interruption reports the stage and reason, such as a reload, a permission
change, the one-minute deadline, an HTTP status or an unusable signed URL.
A download that stops before upload fails without sending a file. A hosted
URL request can allocate quota even if no image PUT follows. That outcome
and a dispatched PUT without acceptance evidence are uncertain. Never
automatically repeat either request.
Already dispatched storage writes cannot be undone by revoking permissions.
An accepted upload does not guarantee public readability or remote message delivery.

The live fixture is `tests-js/tlon-media-conformance.mjs`; it requires
`MEDIA_TEST_STORAGE=1`, the usual two-ship test variables, and optionally
`SHIP_PIER` for adapter suspension/reload checks. It downloads a real public
image through the ship, temporarily configures a local independently verifying
S3 endpoint, and restores the test ship's storage configuration.

## Authority and conversation scope

When a channel host is neither this ship nor its configured owner, the hand
requires a sender signature before admitting an owner turn. It checks the
exact native post or reply against Activity's author and story, verifies the
[blob signature](../../../docs/apps/post-blobs.md#tlonsignature-v1) with
Jael and admits only new messages after the applicable authority cutoff.
The signing time can be at most ten minutes old or one minute ahead. Only
an add can start a turn. Reactions carry no signature and cannot start an
owner turn there. DMs and channels hosted by this ship or the configured
owner keep their existing admission rules.

A missing or invalid signature records `owner-unverified`. A stale,
future, repeated or over-capacity proof records `owner-proof-refused`.
In either case the post stays visible in the channel and the bot sends no
reply. Only the Harness activity feed shows the reason.
Each hand retains up to 4,096 receipts across reloads, keyed by sender,
channel, parent and client timestamp. Expired receipts are pruned on the
next verified turn. Upgrade the owner's Groups desk before relying on owner
turns in third-party channels. Guest turns and surrounding history still
depend on the host's attribution.

A ship without access in a place is not answered there. Its message never
starts a turn and is never admitted as one, and it gains no access. Instead,
its attempt opens an approval request, and the bot sends its owner one card
about it; in a channel, it also tells the ship once that it waits for its
owner, and says nothing more to it. Nothing is admitted until the owner gives the ship
access. Its messages can still reach the model as context, as they did before
approval requests: when a ship with access addresses the bot in a channel, the
turn carries the thread's parent and its newest replies, or the channel's
recent top-level posts, whoever wrote them, and the model's Tlon history tools,
where granted, read messages by every author.

- An attempt is a DM invitation, a DM post or reply, a channel post that
  mentions the bot, or a channel reply that mentions the bot or sits under the
  bot's own post, from a ship that is not the owner and has no access in that
  place: it is on neither ship-wide list and has no grant for the place. A
  channel post that does not mention the bot opens nothing, even in a channel
  that answers every message. An open channel answers every reader, so it opens
  none, and a channel with replies off answers nobody but the owner, so it opens
  none either.
- A request is for one ship in one place: the ship's DM with the bot, or one
  channel with its threads. A later message from that ship in that place joins
  the open request, and nothing more is sent. The same ship in another place
  opens another request.
- When a request opens, the bot sends the owner, in the owner's DM with the
  bot, the approval card the OpenClaw plugin sends: who wrote and where, the
  first 100 characters of the message when the bot can read it, on one line
  as a host's title is shown (see `/allow` below), and Allow,
  Reject and Block buttons. A tap sends the owner's DM post `/allow <id>
  <token>`, `/reject <id> <token>` or `/ban <id> <token>`, the approval
  commands below with the request's token, so a tap and the same text typed
  have the same effect. The id is `d` for a DM or `c` for
  a channel and four hex digits, or eight hex digits when ten tries at four
  collide with open requests; it is unique among open requests. The card is
  sent once, not again for later messages.
- Unlike OpenClaw's card, each button carries the app's rendering hints (see
  `docs/apps/post-blobs.md` at the repository root): a `resultLabel` that
  says what the owner did, a `statusLabel` of `Allowed`, `Rejected` or
  `Blocked`, and, on Block, `tone: 'destructive'`, a red label. Once the
  owner taps one, the app draws that line in place of the card's buttons,
  so the card shows the answer and offers no other, and draws the status
  beside the card's eyebrow (`DM access`, `Channel access` or `Group
  invite`), which carries `role: 'kicker'` for that. The lines name the ship
  as `~ship` and the place as the card's title does: `You allowed ~ship to
  DM the bot.`, `You let the bot reply to ~ship in <channel>.` or `You let
  the bot join <group>.` for Allow; `You rejected ~ship's request.`, or
  `You declined the invite to <group>.` for a group, for Reject; and `You
  blocked ~ship.` for Block. An app without these hints draws the card as
  before, the eyebrow as a caption.
- When a channel mention or reply opens a request, the bot answers it, as
  OpenClaw does, where its answer would go (in the thread for a reply), once
  `%chat` has acknowledged the card, outside a turn: `~ship: I need approval
  from my owner, ~owner, before I can respond in this channel — I've sent
  them the request.`, with `~ship` a mention. If `%chat` rejects the card,
  which closes the request, it says instead `~ship: I need approval from my
  owner, ~owner, before I can respond in this channel. I couldn't reach them
  just now — please mention me again later.` The ship's next mention opens
  the request again. Neither is said when the owner has changed since the
  card was sent, as it would name an owner the card never reached, nor when
  the request has closed or its id gone to another meanwhile. A later message that joins the open request is
  answered with nothing, and a DM attempt never is. Nor is a known bot, a
  ship whose message carries a bot's author profile, as OpenClaw leaves
  bots unanswered: two bots without access to each other would otherwise
  trade replies; its owner still gets the card. What opens no request, a
  blocked ship's mention, a comet's or one held back by a limit, is
  answered with nothing too. The request does not depend on the reply: if
  local `%channels` refuses it, the hand reports the failure in its error
  and the ship log, and a host's refusal, as when the bot may not write in
  the channel, reaches only `%channels`' log, as for the hand's other posts
  outside a turn. The reply is the bot's own post, so it is never an
  attempt and never the message `/allow` answers.
- A request holds the ship, the place, its id and the time it opened, and
  nothing of the message: the preview is read when the card is built (for a DM
  invitation, from the invited DM on the ship) and kept only in the card.
  `harness/tlon` reports open requests as `requests`, each with `id`, `ship`,
  `address` and `at`.
- No request opens for a ship this ship blocks on Tlon, read from `%chat` only
  when a request would open, or while the hand has no explicit owner or is
  disabled. A bot opens a request like any other ship. Nor does one open for a
  DM `%chat` no longer has (a declined invitation) or a channel the bot is not
  in, though Activity still lists their messages: there is nothing to approve.
  Nor does one open for a ship without native read permission in the channel,
  which access could not answer there.
- Every attempt is recorded in the activity feed as `permission-denied`, at
  most 8 a minute across ships and one per ship per five minutes. A request
  opens only with such an entry, so the same limit bounds the cards: an attempt
  over it records nothing and opens nothing, and a later attempt can. Catch-up
  records nothing for a post from before the cutoffs that stop it being
  answered: the ship's own and, in a channel, the last change to the channel's
  replies.
- A request closes when the owner answers it with an approval command, and
  when its ship gains access in its place, by any settings save that gives it.
  Leaving or losing the channel does not close it: it stays open, counted
  against both limits, until the owner answers it or it expires, so a group
  host cannot free a ship's slot by removing the channel and adding it back,
  and the ship's next attempt there after the bot joins again opens no request
  and sends no card. A DM
  request closes when the bot accepts the ship's invitation, by `accept_dm` or
  because the ship gained DM access: nothing is left to approve. Writing
  into the DM with another tool, such as `send_dm`, `react` or
  `forward_message`, accepts the invitation in `%chat` but leaves the request
  open until the owner answers it or it expires; its expiry then declines
  nothing, since the invitation is no longer pending. If
  Messenger rejects the card, the request closes too, so none stays open that
  the owner was not told of; the ship's next attempt opens it again.
- A request expires 48 hours after it opened, as on OpenClaw. The next poke,
  timer, upload response or response from another agent the hand handles
  after that expires it, before the hand does anything else for it; a client
  opening or closing a subscription to the hand, a reload and the
  acknowledgements of its profile claim, Steward lease and telemetry do not.
  When none comes, the
  maintenance wake does, since the earliest expiry is one of its deadlines,
  recomputed from saved state after a reload. A disabled hand expires nothing
  and puts no expiry on its wake; once it is enabled again, the next of these
  or its wake expires what is due. Expiry is recorded in the activity feed as
  `approval-expired`. When a DM request
  expires, the bot also declines the ship's DM invitation if it is still
  pending: `%chat` reports a pending invitation once and none of its later
  messages, so an invitation left pending would keep the ship from reaching
  the bot by DM. Declining deletes it, so the ship's next message invites the
  bot again and opens a new request. Expiry comes first, so the decline reaches
  `%chat` before an accept or a message the same event sends the ship; after
  them, `%chat` would take it as leaving the DM and delete it.
  An `accept_dm` that follows the decline opens a new, empty DM with the
  ship. A channel request's expiry declines
  nothing. After expiry, the same ship in the same place opens a new request,
  and the owner gets a new card, under the same limits.
- At most 100 requests are open at once, as on OpenClaw. At that limit an
  attempt opens no request and sends no card, and the owner is told in the
  same DM, at most once per ten minutes, `Pending approval queue is full
  (100). New requests are dropped until existing ones are approved, denied,
  or blocked.`, recorded in the activity feed as `approval-cap`. The ten
  minutes are counted from that entry, so a second notice can come sooner
  once the feed has dropped it.
- One ship has at most 5 requests open, across its DM and all channels. A
  ship at that limit opens no request in a further place, and neither the ship
  nor the owner is told, until one of its requests closes or expires.
- When one of these limits, or the limit on `permission-denied` entries,
  keeps a ship's DM invitation from opening a request it would otherwise
  open, the bot declines the invitation, for the reason expiry does: left
  pending, `%chat` would report none of the ship's later messages. The ship's
  next message invites the bot again and is a new attempt, under the same
  limits. The request limits decline a group invitation the same way (see
  group invite requests below). A DM invitation
  that would open no request anyway, from a comet, a blocked ship, or while
  the hand has no explicit owner or is disabled, stays pending, and is
  accepted if the ship gains access later. A group invitation that would
  open none stays pending too, and putting its sender on the group invite
  list later does not join it.
- A comet opens no request and sends no card; its attempt is still recorded
  as `permission-denied`. The owner can give a comet access in settings, and a
  comet with access is answered like any other ship.

The owner answers a request with an approval command, `/allow <id>`,
`/reject <id>` or `/ban <id>`, typed or sent by the card's button, in a DM
with the bot, and lists requests and blocked ships with the approval
commands `/pending`, `/banned` and `/unban <ship>` below, takes a
ship's grant in one place back with `/revoke <ship> [place]`, and reads and
sets owner-listen with `/owner-listen <nest|all> [on|off]`. The Tlon hand reads these itself, as the OpenClaw plugin does,
before a message would reach the head: an approval command never starts a
turn and is not passed to the model as a message. The model's Tlon history
tools, where granted, can still read it like any message on the ship. `/help`, which lists the head's commands, does not list them. The
approval commands need an owner that is a different ship from the bot: the
hand handles no message from its own ship.

- Only the owner may use them: the explicit owner, or a sibling moon while
  sibling moons count as owners, as for every other owner check. A command
  in a DM from any other ship, with access or without, trusted or not, is
  dropped: it changes nothing, gets no reply, starts no turn and opens no
  request. The message with which a ship
  opens a new DM with the bot reaches the hand only as a DM invitation, which
  is handled as an invitation whatever that message says: from a ship without
  DM access it is treated as any such invitation is, opening a request when
  the limits allow, and from a ship with DM access the invitation is accepted
  and that message is then read as any later DM is: the owner's command is
  carried out past the owner's admission cutoff, and anyone else's dropped.
- A command counts only in the owner's DM with the bot, where the card is,
  as a post or a reply in one of its threads; the reply is posted there,
  outside a turn, like the card, in the same thread. The network
  authenticates a DM's author. Channel signatures do not extend approval
  commands beyond DMs. In a
  channel, the text of a command, from anyone, the apparent owner included,
  is not a command: it is an ordinary message, admitted or treated as an
  attempt as any other message there would be, except `/owner-listen`, which
  a heard post only answers with a pointer to the DM (below). OpenClaw takes them in a
  channel too; this differs on purpose. Catch-up carries out no command from
  before the owner's admission cutoff.
- Each command is read from its declaration in `sur/harness-command.hoon`:
  its name and keywords in lower case, its arguments separated by any run of
  spaces, tabs or newlines. Text that starts with one of these commands'
  names but does not read as the command, as `/pending` with anything after
  it or `/allow` with more than an id and a token, gets that command's usage,
  from the owner, in place of the command: `/unban`, `/revoke` and
  `/owner-listen` have the usage lines below, and the others `Usage: /<name>`
  and their declared arguments, as `Usage: /allow [request id] [button
  token]`.
  A name in another case, as `/Allow`, names none of them and is read as
  any other slash text.
- The id is the word after the command, matched as OpenClaw matches it:
  the exact id, else the one open id it begins, case as typed. With no id the
  command acts on the open request only when it is the only one. With more
  than one open it acts on none, so that it cannot act on a request the owner
  did not mean, and the reply lists them, oldest first, one line each with id,
  ship and place: `More than one approval is pending. Send the command again
  with an ID:`, then lines such as `c1a2b ~ship chat/~host/name` or
  `d3c4d ~ship dm/~ship`. OpenClaw acts on the newest; this differs on
  purpose. A request whose 48 hours have
  passed is never looked up, even when a reload's catch-up reaches the
  command before anything has expired the request; the command does not
  expire it, so that no decline follows an accept the same event sent. An
  id that names no open request,
  including a closed or expired one from an older card, changes nothing and
  gets `No pending approval found for ID: #<id>`, or `No pending approval
  found.` with no id; ids are unique only among open requests and are not
  remembered once closed.
- A message that holds inline code, a code block or a blockquote anywhere,
  in a heading or a list as in prose, is not an approval command, even when the command is outside them: a command
  shown as code or quoted is talked about, not given, and the message is
  handled as any other. Harness's other slash commands are read as before.
- A request's token is a hash of its id, ship, place and opening time, sent
  as `@uv` (`0v…`). No two requests share a ship and an opening time, since
  the denial limit lets a ship open at most one request per five minutes, so
  a token names one request ever. When a token follows the id, as the
  card's buttons send it, the id must be exact, with no prefix
  match, and the token must be that request's; otherwise the command gets the
  unknown-id reply. A stale card's button therefore never acts on a later
  request that reused its id, the same ship's in another place included, or
  on one whose longer id begins with it. A command typed without a token
  keeps the prefix match. OpenClaw's buttons send the id alone.
- `/allow` gives the ship access in the request's place only, as a settings
  save that adds a per-place grant does, with the same cutoffs and
  cancellation: a DM request adds a DM grant, and the ship's pending DM
  invitation is then accepted; a channel request adds a grant for that
  channel. The bot then answers the ship's newest message there, as OpenClaw
  answers the message it kept: one turn, on that message alone. The hand
  stores nothing of it; it reads it at the allow, from `%chat` for a DM,
  where Activity reports no message of a pending invitation, and for a
  channel from Activity, checked against `%channels`. It is the newest of
  the ship's messages there that is an attempt (in a DM, a top-level post;
  in a channel, a mention or a reply under the bot's post, or in a thread,
  which is answered in that thread, but not a post that does not mention the
  bot, even in a channel that answers every message) and that came after
  the ship's cutoff there when the request opened, so it is never one from
  before the request's attempts counted. A message the head has already
  taken, under any conversation's binding, is not answered again, as when a
  settings save has since dropped the cutoff of a ship that lost the access
  it was answered under. DM thread replies are not read: in a DM, the
  ship's newest top-level post is the one answered. The edited text of a channel
  post is not read; the answer is to the text Activity reported. The
  message's files, videos and voice memos are read as any heard message's
  are, so one that is only an attachment is answered too.
  It is let past the cutoff the grant sets, which still stops every earlier
  message and a later catch-up of this one, so it could not be read again:
  catch-up finds that message first and carries out an `/allow` only when
  the conversation the message is admitted to (a thread reply's thread, for
  one) has room in the head's queues, eight inputs per conversation and 128
  across the head, as it admits a message only then, and otherwise holds the
  global cursor before it and tries again. An `/allow` with nothing to hand on
  does not wait. If the ship wrote several times,
  only the newest is answered; if the newest was deleted, is too long for
  the bot to take, or is itself an approval command, which is the owner's alone, or the bot has left the
  channel, or the ship is blocked on Tlon since it wrote, nothing is. A grant made by a settings save, `/reject`
  and `/ban` answer nothing. The reply is `Approved DM access for ~ship. They will be able
  to message the bot.` or `Approved ~ship for <channel>. They will be able to
  interact in this channel.`, where the channel is named `Title in Group
  (chat/~host/name)`, or with what of the titles it has. The host sets the
  titles and the channel's name, so a reply and a card show each on one line:
  line breaks, line and paragraph separators, other control characters and
  DEL become spaces, direction controls are dropped, each byte of malformed
  UTF-8 counts as one replacement character, and a title over 80 characters
  is cut to 77 and `...`, a name or nest to its first 38 and last 39 around
  `...`. A reply is built from its parts, not read as Markdown, so a title or
  name is only ever text; the host and the ship keep their mentions. A title
  that shows nothing but spaces this way counts as no title. This
  holds wherever a card, a reply or `/pending` names a channel, so channels
  alike but for their ends read apart; a button still sends the request's
  own id, and no byte of a title can stop the request from opening.
- `/reject` closes the request and gives nothing, so the ship can ask again.
  For a DM request it also declines the ship's pending DM invitation, as
  expiry does, so its next message invites the bot again. The reply is
  `Denied DM request from ~ship.` or `Denied ~ship for <channel>.`
- `/ban` blocks the ship with Tlon's native block list, as OpenClaw does
  (the `%chat` block the app's Block sends). Once `%chat` has the block, the
  ship's requests in every place close, its DM grant, if it has one, is
  removed, its pending DM invitation is declined, and the reply is `Blocked
  ~ship. They will no longer be able to contact the bot.` A blocked ship opens
  no request. Grants for channels and the ship-wide lists are left as they
  are; OpenClaw's ban likewise removes only DM access. If `%chat` refuses the
  block, nothing else changes, the request stays open and the owner is told
  `Could not block ~ship: block failed. Request stays pending, try again.` A
  ship this ship already blocks is not blocked again. When `%chat` refuses
  the block but has the ship on its block list by then, as when the owner
  taps Block twice and both blocks are sent before the first is
  acknowledged, the ban is carried out as if the block had been accepted:
  the same closing and the same reply, with nothing left to close the second
  time.
- Each command is recorded in the activity feed as `approval-allowed`,
  `approval-rejected` or `approval-banned`, with the request's id, and a
  refused block as `approval-ban-failed`. The maintenance wake moves to the
  next open request's expiry.

Three more approval commands, as on OpenClaw, list the requests and the
ships the bot blocks, and take a ship off that list. They are read and
gated as the three above are: only the owner's, only in the owner's DM with
the bot, not in a message that holds code or a quote, and dropped
unanswered from any other ship, which starts no turn and, from a ship whose
DM with the bot is open, opens no request. A ship's first DM reaches the
bot as an invitation without its text, so a first message that is one of
these commands opens a request as any first DM does.
`/pending` and `/banned` take nothing after them; with more, the text is
not one of these commands.

- `/pending` lists the open requests, oldest first, one line each with its
  id: `Pending requests (<n>):`, then lines such as `#d3c4d - DM from ~ship`
  or `#c1a2b - Mention in <channel> by ~ship`, with the channel named as the
  `/allow` reply names it, then `Use /allow, /reject, or /ban with the ID.`
  It names at most 25, the oldest, and ends the list with `and <k> more.`
  for the rest. With one to four open, the reply also carries OpenClaw's
  pending-requests card, a row for each request with Allow, Reject and
  Block buttons that send the commands with the request's id and token, as
  its own card's buttons do. Each row is a card of its own inside the card,
  and its buttons carry the same hints as the request's own card, with
  lines that name only the ship, as the row's own lines say what was asked
  and where: `You allowed ~ship.`, `You rejected ~ship's request.` and `You
  blocked ~ship.` A tap replaces only that row's buttons with its line, and
  the other rows can still be answered. The card has no kicker and a row
  has none of its own, so the app shows no status on it. No
  request keeps its message, so neither shows a
  preview. A request whose 48 hours have passed is not listed, as it is
  never looked up. With none open, the reply is `No pending approval
  requests.`
- `/banned` lists the ships on Tlon's native block list, the `%chat` list
  that `/ban` adds to: `Blocked users (<n>):`, one ship a line, then ``To
  unban: `/unban ~sampel-palnet` ``. With none, the reply is `No users are
  currently blocked.`
- `/unban <ship>` takes the ship off that list, as the app's Unblock does.
  The ship may be written with or without its `~`, in any case. Once `%chat`
  has the unblock, the reply is `Unblocked ~ship.`, recorded in the activity
  feed as `approval-unbanned`. If `%chat` refuses it, the owner is told
  `Failed to unblock ~ship.`, recorded as `approval-unban-failed`, unless
  the ship is no longer blocked by then, as when two unbans are sent before
  the first is acknowledged: that is told as an unban. A ship that is not
  blocked is not unblocked again, and the reply is `~ship is not blocked.`
  Without a ship, with text that is not one, or with anything after it, the
  reply is `Usage: /unban ~ship-name`. Unblocking gives nothing back: the DM grant `/ban` removed and
  the requests it closed stay gone, and the ship may simply ask again.

`/revoke <ship> [place]` takes back one per-place grant a ship holds;
OpenClaw has no such command. Like the other approval commands it counts
only in the owner's DM with the bot, as a post or a thread reply; in a
channel it is an ordinary message. Anyone else's in a DM is dropped as their
`/allow` is. The ship is read as `/unban` reads it, and the place after it,
if any, is `dm` for the ship's DM grant or a channel's nest, as
`chat/~host/name`.

- Without a place, a ship that holds one per-place grant, its DM grant or
  one channel's, loses it. A ship that holds several loses none, and the
  reply lists them, its DM first and then its channels by nest, with what to
  type for each: `~ship has access in more than one place. Send the command
  again with one:`, then lines such as `/revoke ~ship dm` and `/revoke ~ship
  chat/~host/name`, plain text without mentions and with the nest whole,
  so a client that shows a ship by its nickname still shows what to type. A ship with none gets `~ship has no access to revoke.`
- With a place, the ship's grant there is removed.
- The grant is removed as a settings save that removes it would remove it,
  with the same cutoffs and cancellation: the ship's DM route is retired, or
  its running and queued work in that channel is cancelled, unless the
  channel answers everyone, when the ship keeps its access there and its
  work runs on (see below). Its grants in
  other places are kept. It is not a ban: nothing is blocked, and where the
  ship has no access left, its next attempt there opens a new request; in a
  channel open to everyone it is still answered. No request can be open for the ship
  in that place while it holds the grant, since gaining access closes one.
- The reply goes to the owner's DM, in the same thread, outside a turn. It
  is `Revoked DM access for ~ship.
  They will no longer be able to message the bot.` or `Revoked ~ship for
  <channel>. They will no longer be able to interact in this channel.`, with
  the channel named as the `/allow` reply names it, recorded in the activity
  feed as `approval-revoked`.
- A ship on a ship-wide list, or an owner, keeps its access, and the reply is
  `~ship has access everywhere from settings; change it there.` A per-place
  grant it also holds is kept. A ship with no grant in the place named gets
  `~ship has no DM access to revoke.` or `~ship has no access to revoke in
  <channel>.`, and nothing changes. Without a ship, or with text that is not
  one or not a place, the reply is `Usage: /revoke ~ship-name`.
- In a channel open to everyone the grant is removed, but the channel still
  answers the ship, and the reply says so instead: `Removed ~ship's grant
  for <channel>, but they still have access there from settings; change it
  there.`
- Catch-up does not hold an approval command back behind a full queue, as
  it holds a message that would start a turn: the owner's command is carried
  out at once when the owner's DM's queue is full, and when the adapter's
  64 jobs are, provided it is the next Activity event. An approval command
  behind a global hold still waits for that hold, which catch-up does not
  pass; a command in a conversation deferred on its own per-conversation limit
  runs at once without waiting for that conversation's deferred messages,
  and approval commands are never replayed when a deferred conversation drains.
  `/allow` with a message waiting on its request is the exception: it answers
  that message, which a full queue would refuse behind the cutoff the grant
  moves, so it holds the global cursor until that conversation has room (or
  until the waiting message is gone, when it runs as an `/allow` with nothing
  to hand on). An `/allow` with nothing to hand on passes like the others.

`/owner-listen <nest|all> [on|off]` reads and sets
[owner-listen](#authority-and-conversation-scope): the switch, with `all`, or
the owner's choice for one channel, with its nest written as
`chat/~host/name`, `diary/~host/name` or `heap/~host/name`. The target
always comes first and the action second; this is not
OpenClaw's grammar, whose `/owner-listen on all`, `list` and `status` forms it
does not read. `all`, `on` and `off` are lower case. It is read and
gated as the other approval commands are: only the owner's, only in the
owner's DM with the bot, as a post or a thread reply, not in a message that
holds code or a quote, and dropped unanswered from any other ship. In a
channel it is not passed to the head: a post that would otherwise have
become a turn (a mention, a reply to the bot, the owner heard by
owner-listen, or any post in a channel answering `all`, past every admission
check, the bot-to-bot run limit included) that is one plain paragraph
reading as the command, after the bot's mention if any, gets `Send
/owner-listen in a DM with me.` in the channel, in the same thread, whoever
wrote it and whatever follows the command's name. It changes nothing and
starts no turn. Any other post is handled as it would be without the
command, and a quoted, code or formatted one is the speaker's words, as any
such post is.

- `/owner-listen all` changes nothing and replies `Global owner-listen: on.`
  or `off.`, then the owner's choices only: `Off in:` and one `• <nest>`
  line for each channel chosen off, then `On in:` and one line for each
  channel chosen on, each sorted. A section with no channel is left out; a
  channel without a choice, which follows its host, is not listed.
- `/owner-listen all on` and `all off` set the switch and reply `Global
  owner-listen is now on.` or `off.`
- `/owner-listen <nest> off` stores the choice of off for the channel,
  whoever hosts it, and replies `Owner-listen is off in <nest>.`, whatever
  the switch.
- `/owner-listen <nest> on` stores the choice of on for the channel, whoever
  hosts it, and replies `Owner-listen is on in <nest>.` While the switch is
  off the choice is stored too, and takes effect once the switch is on; the
  reply is `Owner-listen is on in <nest>, but off for all channels. Send
  /owner-listen all on.`
- `/owner-listen <nest>` changes nothing and replies with whether owner-listen
  is on there, for any nest, joined or not: `Owner-listen is off for all
  channels.` while the switch is off, and otherwise `Owner-listen is on in
  <nest>.` or `Owner-listen is off in <nest>.`, by the owner's choice or,
  without one, by the host, so a channel another ship hosts with no choice
  is off.
- The bare command, `dm` and any other text after the command get `Usage:
  /owner-listen <channel-nest|all> [on|off]`.
- A change is a settings save of the switch or the owner's choices, with the same
  cutoffs and cancellation; setting the value already set is answered as a
  change. A nest in a reply is plain text, as the command reads it back. It
  records nothing in the activity feed, as a settings save does not.

A local watch on
`/completions/<requester>/<address>/<command>/<sub>.../<index>` reads the
values a live argument may take right now, for the owner's clients through
Steward. `<address>` is the conversation as one `@t`-encoded segment, and
the rest names the argument as the head's
[completion watch](hands.md#admission-and-recovery) does. The watch is refused, which nacks it,
when `<requester>` is not the hand's owner, the hand is disabled, the
address names no conversation, or the path names no live argument. One
`%json` fact answers it, the array of values `completions` in
`lib/harness-command-json.hoon` writes, at most 1,024, and the hand then
kicks the watch. A kick with no fact means the values could not be read.

- `/allow`, `/reject` and `/ban` argument 1: the open requests' ids,
  oldest first as `/pending` lists them, each with its `/pending` row
  without the id as help, the channel or group named by its id alone:
  `DM from ~ship`, `Group invite from ~ship to ~host/name` or `Mention in
  <nest> by ~ship`. Answered in the watch's event.
- `/unban` argument 1: the ships on Tlon's native block list, as `/banned`
  lists them, sorted, without help. Answered in the watch's event.
- `/revoke` argument 1: every ship holding a DM grant or a channel's grant,
  once each, sorted, without help. Answered in the watch's event.
- A head command's argument is read from the head's completion watch for
  the session the conversation has or would open under, and refused while
  the head is not live. Watches on one path share one read of the head: a
  second waits for the first's answer. The head's values are the answer,
  and its reason for none, its refusal or a kick from it ends the watches
  with no fact. The hand leaves the head's watch once it has the answer,
  or when the last watch on the path leaves.

An invitation to a group from a ship that is not an owner and is not on the
group invite list opens a group invite request, as OpenClaw's does, instead of
being dropped. Access to DMs or channels does not count here: an invitation
from a ship on a ship-wide list, trusted or allowed, asks like any other. It uses the requests' store, card, tokens, limits and
approval commands above, with these differences.

- A group invite request is for one group, whoever invited the bot: a later
  invitation to the group, from the same ship or another, joins the open
  request, and nothing more is sent. It holds the ship that invited the bot
  first, which its limits count, the group and the time it opened. Its id
  begins with `g`, and `harness/tlon` reports its `address` as the group's
  flag, `~host/name`. It is not an attempt: it records no
  `permission-denied` entry, and the limit on those does not hold it back.
- None opens for a comet, a ship this ship blocks (whose invitations `%groups`
  drops anyway), an invitation of the ship's no longer on the ship, though
  another ship's to the group is, or while the hand has no explicit owner or
  is disabled. When the request limits keep one from opening, the bot
  declines the group's invitations, as expiry does, so it holds none the
  owner was not asked about: Activity reports an invitation once, and one
  left pending would never open a request. No request is open for the
  group then, so the decline leaves no other ship's invitation without
  one. The ship's next invitation is a new event under the same limits.
- The card is OpenClaw's group card: the notice `Group invite request from
  ~ship for <group>`, the eyebrow `Group invite`, the title `Let the bot join
  <title>?`, `Inviter: ~ship` and `Group: <group>`, and `The bot will be able
  to read and respond in channels it joins.`, where the group is named
  `Title (~host/name)`, or by its flag when the invitation's preview has no
  title, with a title over 80 characters cut as a channel's is; untitled,
  or with a title that shows nothing but spaces, the notice and the card
  name it by that flag, cut in its middle. The host sets the
  title and the flag's name, which `%groups` does not check, so the notice,
  the card and every reply about the request show them as a channel's are
  shown: on one line, as text, the host mentioned. Nobody is told the bot
  waits, and there is no preview.
- Each answer to it is carried out once `%groups` acknowledges the join or
  decline it needs, and until then the request takes no other: `/allow`,
  `/reject` or `/ban` sent meanwhile changes nothing and gets `Request #g1a2b
  is already being answered; wait for its result.` A refusal leaves the
  request open, so the same card or command works again, and records
  `approval-join-failed` or `approval-decline-failed` in the feed and the
  failure in the hand's error. A refusal while no invitation is left on the
  ship is taken as done.
- `/allow` joins the group and its channels, as an invitation from a ship on
  the group invite list does, without putting the inviter on that list, and
  once `%groups` has the join, closes the request
  and replies `Approved group invite from ~ship to <group>. Joining
  group...` A refused join gets `Could not join ~host/name: invite accept
  failed. Request stays pending, try again.` If the invitation has left the
  ship before the owner allows it, as when its inviter withdrew it, nothing
  is joined, the request closes and the owner is told `The group invite from
  ~ship to <group> is no longer on the ship; nothing to join.` It gives
  nobody access: no
  grant is stored for the inviter or the group's members, and each still
  needs access of their own to be answered in the group's channels, where an
  attempt opens a request as anywhere else. No message is answered.
- `/reject` declines the invitation on the ship (`%groups` declines every
  invitation to the group) and, once `%groups` has the decline, closes the
  request and replies `Denied group invite from ~ship to <group>.` A refused
  decline gets `Could not decline ~host/name: invite decline failed. Request
  stays pending, try again.`
- `/ban` blocks the inviting ship as for any request, and once `%chat` has
  the block, takes back its DM grant, closes its other requests and declines
  every invitation of the ship's on the ship to a group no other ship has
  invited the bot to: `%groups` declines a group's invitations all at once,
  so declining one another ship also sent would take that ship's too. The
  block's acknowledgement names the request by its token, so one that comes
  after the request closed and its id went to another acts on that other
  request in no way. The group request closes once
  `%groups` has its decline, with `Blocked ~ship. They will no longer be
  able to contact the bot.` A refused decline gets `Blocked ~ship, but could
  not submit the decline for ~host/name. Request stays pending, try again.`;
  a second `/ban`, finding the ship blocked, sends no block and declines
  again. When another ship's invitation to the group is on the ship too,
  and a request could open for that ship (it is not blocked, not a comet,
  and has fewer than five requests open), the ban declines nothing there:
  the request closes at once with the same reply, and a request opens for
  that other ship, whose card the owner is sent. Otherwise the group is declined as when no
  other ship invited the bot. Any ban, from whichever of the ship's
  requests, treats the ship's other requests for groups another ship has
  invited the bot to as well the same way: each closes at once, and a request opens for another inviter, or the
  group is declined when none could be asked. A request of the ship's whose
  join or decline `%groups` has yet to acknowledge, as after a `/reject`, is
  left open for that acknowledgement to settle, and its group is neither
  handed off nor declined again. A ban of a DM or channel
  request also declines the ship's invitations, without waiting.
- Expiry, 48 hours after the request opened, closes it and declines the
  invitation if it is still on the ship, as a reject would, so the bot holds
  no invitation the owner did not answer. `%groups` reports an invitation
  once, so if it refuses that decline, nothing would ask the owner again: the
  owner is told `Could not decline ~host/name after its request expired:
  invite decline failed. The invite stays on the ship.`
- `/pending` lists it as `#g1a2b - Group invite from ~ship to <group>`, and
  its card's row as `Group invite from ~ship` with `Group: <group>`.
- Gaining access, ship-wide or to invitations, does not close it; `/allow`
  still joins. An invitation to the group from an owner or a ship on the
  group invite list, which joins it at once, closes it, unless an answer to
  it is in flight.
- If `%chat` rejects its card, it stays open, unlike a DM or channel
  request, since `%groups` reports an invitation once and nothing would ask
  again; the failure is recorded as `approval-card-rejected`, and `/pending`
  lists the request.

- New owner conversations inherit the tools in **Settings → Defaults**, not the
  entire catalog. Existing conversations keep their configured grants. Ownership
  still permits conversation admission and invitation acceptance without tools.
  An owner turn in the owner's own DM with the bot has administrative authority
  and gets the live catalog whatever the saved tools say. In a channel, the
  saved tools limit the owner too. No turn in a Tlon conversation, the owner's
  DM included, is offered Clay, skill authoring (`propose_skill`,
  `rehearse_skill`, `commit_skill`, `discard_skill`), the peer tools or the
  internal `workspace` tool, whatever its tools say; `write_skill` and
  `delete_skill` stay. A schedule keeps the tools it saved (see
  [Scheduled Tasks](#scheduled-tasks-in-tlon-messenger)).
- Trusted ships can chat with no tools; each grant is explicit.
  MCP entries grant individual registered server IDs, for example
  `{"mcp":"calendar"}` in the `tools` array. Registering another server never
  adds it to trusted actors' grants. A granted server permits all of its tools.
- Only the owner schedules work. Trusted and allowed ships are not offered the
  scheduling tools, whatever their grants, and a job whose actor is not the
  owner is paused.
- A ship other than the owner, in a Tlon conversation or as a peer, is never
  offered `tlon`, and a call to it is refused, whatever its grants say.
  Granting it has no effect. Nor can it list or call the MCP server named
  `owner`, whatever its grants say. A session bound to another
  hand gets the tools its adapter configures (see
  [hands](hands.md#binding-and-authority)).
- A message from a ship without access never starts a turn, and neither does
  one of the bot's own. The bot knows its own messages by the author's ship,
  whichever author form they carry.
- A channel post or reply whose author carries a bot profile, as OpenClaw and
  Hermes bots write theirs, is a bot's message. On admission the hand reads
  that one message from local `%channels`, a bounded page and an exact-key
  lookup, and records it in the activity feed as `bot-message`. It is admitted
  and answered like any other message, until bots answer each other: when the
  three newest admitted messages in a conversation (a channel's top level, or
  one thread) are all bots' messages, the hand reads past each further bot's
  message there. It makes no job, starts no model call and posts nothing; the
  first message read past adds one `bot-limit` entry to the activity feed. An
  admitted message from a person ends the run, and bots are answered again.
  Messages the hand ignores for other reasons neither count nor end a run.
  The run is read from the 128-entry activity feed, so it is remembered only
  while the feed holds those three entries; once later entries of any kind
  push them out, bots' messages are admitted again. A message the hand can no
  longer read there (the channel left, the message gone, or its thread's
  parent deleted) is recorded as `message`, and counts as a person's. A
  `reaction` entry (below) neither counts toward a run nor ends it.
- A reaction to one of the bot's own messages starts a turn: to a post or
  reply in a chat channel, or to a message or reply in a 1:1 DM. A reaction in
  a notebook, a gallery or a group DM, or to another ship's message, starts
  nothing. It is answered in the reacted message's own conversation: the
  channel, the thread, the DM or the DM thread. The reactor needs access
  there as a message's author would: it is the owner, is on a ship-wide list,
  has a grant for the place, or reads a channel that answers every reader,
  and in a channel a reactor other than an owner needs native read
  permission. In a channel with replies off a reaction is no mention: it
  starts a turn only from the owner where the owner is heard there without
  one (below), and from nobody while the switch or the channel's
  owner-listen is off. A ship without access starts nothing, records no
  `permission-denied` entry and opens no approval request. The reaction must
  be newer than a message's cutoffs there, judged by when Activity added it;
  the ten-minute limit on messages heard without a mention does not apply,
  so a reaction left while the bot was down is answered when it returns.
  Before the turn the hand reads the reacted message once, and admits the
  reaction only while the message is there and the bot's and still carries
  that reaction from that author: a reaction removed or changed since, or a
  deleted message, starts nothing. The model reads `reacted <emoji> to your
  message: "<text>"`, the emoji and the message each on one line as a client
  shows them, with their quote marks and backslashes escaped, the emoji cut
  at 64 bytes and the message at 2,000; in a channel it carries the reactor's
  name, as a message does. A reaction on an approval card approves nothing.
  Each reaction admitted is recorded in the activity feed as `reaction`. At
  most three reactions in a row start turns in one conversation: counting
  back from its newest entry to its last `message`, a fourth starts nothing
  and adds one `reaction-limit` entry, and later ones in the same run add
  none. Only an admitted message from a person ends the run; the bot's own
  replies, a `bot-message` and time do not, so a person who reacts four times
  in a row in one conversation without writing gets no turn for the fourth.
  Like a run of bots' messages, it is read from the 128-entry feed. A
  reaction never waits for room: when its conversation, the admission queue
  or the hand ledger is full, its conversation has deferred messages, or its
  conversation's first route is still being set up, it is dropped and Activity
  reading moves on.
- A per-place grant lets a ship that is on neither ship-wide list (trusted
  or allowed) talk to the bot in one place: its DM with the bot, or one
  channel, which includes that channel's threads. There it gives the same as
  an allowed ship: the bot answers it with web access and the current-chat
  tools (see [Conversation tools](#conversation-tools-and-scheduled-work)),
  and never with the named tools a trusted ship is granted.
  A ship is answered in a place if it is the owner, is on a ship-wide list,
  or has a grant for that place. Each grant covers only its own place, and a
  ship can hold several at once, for example a DM grant and grants for two
  channels; it is not answered in any place it holds no grant for. A channel
  with replies off still answers nobody but the owner, an open
  channel still answers every reader, and in a channel the ship also needs
  native read permission, which the channel's own group gives: the group
  `%channels` names in the channel's permissions, once the channel has loaded
  its first checkpoint. When the bot leaves a
  channel or loses it (it
  leaves or is kicked from the group, or the channel or group is deleted),
  every grant for that channel is removed, so joining again finds none; an
  open request there stays (see above). The
  `trusted` list holds at most 64 ships; the allowed list and per-place grants
  have no size limit.
- Group invitations are accepted, while the hand is enabled, when sent by an
  owner or by a ship on the group invite list (`inviteAllowed`) that the bot
  does not block, and only while the ship holds that ship's invitation: an invitation reported after
  it was declined, or after its invitation went, joins nothing, through
  another ship's invitation or a public group. The group invite list is
  separate from the ship-wide lists and starts empty on the upgrade that
  added it, so a ship trusted or allowed, or with a per-place grant, has no
  right to add the bot to a group; an invitation from any ship not on the
  list opens a group invite request (see above). A ship the bot blocks is
  not accepted without asking, even on the list, and its invitation opens no
  request either; unblocking the ship joins nothing by itself, so an
  invitation it sent while blocked stays pending until the bot accepts it with
  the `tlon` tool's `accept_group_invite`, and a later invitation from it is
  decided as above. The list grants nothing else. DM invitations from the
  owner, a trusted ship, an allowed ship or a ship with a DM grant are
  accepted; a grant for a channel does not accept a DM invitation. An invitation
  still pending when its sender gains access is accepted at that point, or when
  the adapter next loads; messages the sender sent before it gained access are
  not answered, unless it gained it by `/allow`, which answers its newest
  one (see above).
- Joining a group subscribes to its readable channels. When the bot's own group
  roles change, the hand rechecks native read permissions and joins accessible
  channels that are not already joined. Role notifications do not grant chat
  participants any Harness permissions; disabled hands do not reconcile.
- A heard message's files, videos and voice memos reach the model as lines
  after its text, such as `[File: report.pdf (application/pdf, 1.5 MB) -
  https://…]`, `[Video: clip.mp4 (video/mp4, 12s) - https://…]` and
  `[Voice memo (12s): "transcript" - https://…]`, so a voice memo or file
  sent alone is answered. History, thread, search and message reads append
  the same attachment lines from each message's blob, a channel thread
  reply's included, as they read a thread at `%v5`. Activity does not carry
  them: once a message is heard, the hand reads the post's blob at its exact
  ID, and a channel post's or reply's only while it is live and by the event's
  author. Only `file`, `video` and `voicememo` v1 entries add lines, at most
  eight; the metadata stamp every app message carries, cards, Lens pointers and
  every other entry add nothing, and an attachment never makes a message
  heard. Each field is put on one line and cut short, and a URL is shown
  only when it is http(s) without credentials. A URL from another ship, a
  file's or an image's, is percent-encoded where it has characters a URL may
  not contain raw, such as a space in its file name. After the first `?`, an
  `@`, a `$` and every `=` after the first in a pair are encoded too: the URL
  parser takes them raw in a path but not in a query, where signed storage
  URLs carry them. The `&` and `;` separators and the first `=` stay as they
  are, so a file line whose URL has an empty pair or key, or a leading or
  trailing separator, still has no link. A channel message with an
  attachment is attributed to its speaker, so it is never a command.
- Channels require a mention by default. Replies to the bot's own posts count
  as addressed; DMs do not require mentions. Neither does a group whose only
  members are the bot and the speaker: every message in a chat channel there
  is addressed, until someone else joins. Only turning the channel `off`
  stops this; a `mentions` rule of the channel's own does not. Notebook and gallery channels keep the mention requirement. A
  ship without access is not heard this way and, unlike a mention from it,
  its post opens no approval request. A ship invited when the
  group was made counts as a member before it accepts. The group's members
  are read when the post is, and like the owner rule below this reaches only
  a post stamped within ten minutes of the bot's clock: posts over ten
  minutes old are not answered this way. Where this and the owner rule both
  apply, in a group of only the owner and the bot, this one decides: the post
  is addressed, so it is answered and waits for room like a mention. Turn the
  requirement off to answer
  every message from allowed actors in channels the ship has joined.
- The owner is heard without a mention, in the channel and in each of its
  threads, where owner-listen is on. The policy's owner-listen switch
  (`ownerListen`) turns it off everywhere. While the switch is on, the
  owner's choice for a channel (`ownerListenChannels`) decides it there, and
  a channel without a choice has owner-listen on where the bot or the owner
  hosts it and off where another ship does, since a channel's host reports
  who wrote each post and so could pass a post off as the owner's:

  | Channel | No choice | Chosen on | Chosen off |
  | -- | -- | -- | -- |
  | Hosted by the bot or the owner | on | on | off |
  | Hosted by another ship | off | on | off |

  With sibling moon owners on, a sibling moon counts as the owner, as
  speaker and as host. Only a post stamped within ten
  minutes of the bot's clock, either way, is heard this way, so posts from
  before an upgrade, from downtime or from before owner-listen was turned on
  are not answered late; a mentioned post is answered whatever its age. Other
  ships still need a mention there. The owner turns owner-listen off or on,
  everywhere or in one channel, in settings or with `/owner-listen` in its
  DM with the bot. The owner is still answered without a
  mention in a channel answering `all` and, in a `mentions` channel, in a
  group of only the owner and the bot. The owner's DMs are unaffected, and a
  mention is still answered. Leaving a channel keeps the owner's choice for
  it.
- Owner-listen sits on top of the channel's rule, which still decides
  whether the bot answers there and whom else it answers, and never turns
  owner-listen off. In a channel answering `all` the owner is answered as
  everyone is. In a channel turned `off`, by its own rule or by the default,
  the bot answers nobody but the owner, and the owner only where the bot or
  the owner hosts the channel or owner-listen is on there: there the owner
  is heard as owner-listen says and the owner's mention is answered, while
  a trusted ship, an allowed one and one with a per-place grant stay
  unanswered, mention or not. So where the bot or the owner hosts it, the
  owner's mention is answered with owner-listen off; where another ship
  hosts it, it is not. The owner's scheduled task or literal reminder runs
  and posts there too, as the owner's own turn. An `off` channel another
  ship hosts with owner-listen off stays off for the owner too: nothing
  runs or posts there. Turning a channel `off` still
  resets its conversation, so a schedule set there before is paused.
  Switched back on, it moves to the conversation's new binding if the
  conversation can be opened again.
- Upgrading to the version with this setting turned the switch on, unless the
  default response was `off`, which had kept the owner rule out everywhere,
  and chose owner-listen off, once, in each channel whose own rule was
  `mentions` or `off`, the channels where a rule had kept the owner rule out
  before; a rule written later chooses nothing. `harness/tlon/channel/configure` sets or removes one channel's rule
  and leaves the owner's choices as they are, and so do the app's bot settings, which
  write a `mentions` rule for each channel they add and turn a removed
  channel `off`. A change of the switch or of a choice that changes whether
  the owner is heard unmentioned in a channel not answering `all` ends that
  channel's conversations' running work as a rule change does, and so does
  a change of whether the bot or an owner hosts a channel without a choice,
  such as turning sibling moon owners off for a channel a sibling moon
  hosts. A switch change also moves every channel's admission cutoff, as a
  change of the default response does. In an `off` channel, a change of
  whether it answers the owner ends its running work too. A post heard only this way never waits for room: when its
  conversation, the admission queue or the hand ledger is full, its
  conversation has a deferred backlog, or its conversation's first route is
  still being set up, it is dropped and Activity reading moves on.
- A channel message heard without a mention, by the owner rule or in a
  channel whose rule is `all`, may be left unanswered, and so may a reaction,
  in a channel or a DM. A chat message from
  the group's only other member is not one of these: it is addressed, so the
  model is not told it may stay quiet and a failure on it is handled as a
  mention's is. Each
  request for its
  turn tells the model so in a line of user context just before the message,
  where recalled memory goes, so whether a message mentions the bot does not
  change the system prompt. A message's line says it does not mention the
  bot; a reaction's says it is a reaction to one of the bot's messages. The
  line is not kept in the conversation, and a newer message's request does
  not carry it. A reply that says nothing is
  not posted: the head settles the turn with nothing to publish, as it
  settles a quiet scheduled run, and an empty answer that stopped cleanly is
  not sent on to a fallback model. A reply says nothing when, without surrounding
  whitespace, it is empty, or when, also without ASCII punctuation (quotes,
  backticks, asterisks, periods and the rest) at either end, it is the token
  `NO_REPLY` in any letter case, once or repeated with whitespace between:
  `NO_REPLY.`, `**no_reply**` and `NO_REPLY NO_REPLY` are silent.
  Punctuation alone, and a reply with any other text, such as
  `Sure. NO_REPLY`, are posted as written. The rule is narrower than
  OpenClaw's, which also strips Unicode punctuation and finds the token
  inside a JSON string or envelope. A mention, a reply under the
  bot's post, channel setup, a DM message, a reminder, a task reply and a
  Lens retry are always answered, whatever the text. A scheduled prompt's
  run stays quiet by [its own rule](scheduling.md#timing-delivery-and-retention),
  settled in the head, wherever it posts. No reply is posted in
  the channel, though a sentence the model wrote beside a tool call may
  already have shown as the bot's status there; the run is finished with no
  publication, its run report and Context Lens show status `no_reply`, and
  the owner inbox shows it finished.
  The message's event id starts with `unaddressed/`, a reaction's with
  `unaddressed/reaction/`, and an owner's message heard only because of
  owner-listen with `unaddressed/owner/`. A failure on such a
  message is not posted either, whatever the error: the run fails with no
  publication. The owner still sees the failure in Context Lens, which can
  retry it, in the run report, which keeps status `error` and its text with
  no delivery, and in the owner inbox, where the run is blocked with no
  text. Failure notices for DM messages and scheduled runs are still
  posted, and so is a cancellation notice. A blank answer cut off at its
  output limit did not choose silence, so the head publishes it; the hand
  then claims it and abandons it with the reason "The bot chose not to
  reply." It abandons any other reply for such a message that says nothing,
  and any failure notice for one, the same way, a failure notice with the
  reason "The run failed on a message that did not mention the bot."
  The cost: where the owner rule alone hears the owner, in a channel they or
  the bot host in a group with other members, a lasting authentication,
  billing or model misconfiguration makes every unmentioned question fail
  with no post. In a group of only the owner and the bot a chat channel's
  messages are addressed, so a failure there follows the next rule; in a
  notebook or gallery it stays unposted.
- A failure on a mention, or on another message the bot answers in a
  channel, is posted there unless only the owner can fix it: an
  authentication, credits, permission, model, request-format, compaction,
  zero data retention or unknown failure. When an owner is set, the hand withholds such a notice
  from the channel, abandons it with the reason "The failure notice was
  withheld from the channel.", and tells the owner by DM:
  `⚠️ A request from ~ship in chat/~host/name failed.` and the failure text,
  naming the asker by ship and the place by its channel, without titles or
  nicknames. An authentication, credits, permission or model failure lasts
  until the owner acts, so the owner is told of it at most once per kind for
  the whole bot per six hours: inside that window the same kind in any
  channel or thread is withheld and nobody is told, while another of these
  kinds is told on its own. For a request-format, compaction, zero data
  retention or unknown failure the owner is told at most once per channel per
  fifteen minutes, and a thread shares its channel's window; inside it, a
  further such failure there is withheld and nobody is told. Neither rule's
  window holds the other's. Each window counts from the activity entry
  `failure-notice`
  and lasts only as long as the feed keeps that entry, so on a busy bot it
  can end early. The entry is written when the DM is sent, so a DM that
  Messenger rejects still spends the window; the rejection is logged and
  becomes the hand's error. The asker sees the Thinking row clear and no
  answer. The owner inbox shows the run blocked with the text, the run
  report keeps status `error` with delivery `abandoned`, and Context Lens
  shows the record as final and can retry it. A scheduled run's
  failure, a failed Lens retry, a failure whose text Harness no longer
  writes and any failure while no owner is set are posted as before.
- The exact destination determines the stable conversation: a DM, a channel
  and each thread in either have one conversation each. Every admitted speaker
  in a channel shares its conversation, and each message there reaches the
  model prefixed with its speaker's ship, the ship's nickname in parentheses
  when it has one, and a colon. Text the head parses as
  a command, such as `/stop`, stays as written so it is still a command; other
  text that starts with a slash, such as a path, is prefixed. A channel does not share the owner's
  private DM transcript, and a speaker never gets another speaker's grants.
  Channel answers are still public to that channel's members: granting file,
  web, skills, peer, or MCP access can expose whatever those tools can read.
  A tool result stays in the conversation too, so what an owner's `tlon` call
  returned there, an error included, can be seen and quoted in a later turn
  by another speaker.
- A channel conversation's saved tools are the owner's Defaults, whoever spoke
  there first; each turn's speaker ceiling narrows them. A DM's are its
  partner's grants.
- A conversation's settings, thread included, are the owner's, in a DM as in
  a channel. Another speaker, a DM's partner included, may still use `/help`,
  `/status`, `/context`, `/model` and `/memory` with no argument or a query,
  and `/stop` for their own work, but `/model` with an argument (`/model
  list` included), `/models`, `/context long`, `/context default`, `/compact`,
  `/new`, `/memory on` or `off`, `/remember`
  and `/forget` get the reply `Only the
  owner can change this conversation's settings.`; they reach no model and
  change nothing. In a channel `/work` gets the same reply; a DM's partner
  keeps it, under their own Workspace permissions. `/model default all` and
  `/model default all confirm` have their own owner-only reply, which a
  channel gives even the owner, local prompts included. The head asks the
  adapter whether a speaker may, as it
  asks for authority. The operator's local prompts keep every other command.
- The same speakers' turns cannot save or forget with the `memory` tool;
  search and read still work. The head asks the adapter whether the speaker
  whose message started the turn may change the conversation's settings:
  only a speaker without a ceiling may write. A subagent answers for its
  root turn while the call that started it is outstanding; one retried
  after that call settled cannot write. A scheduled run keeps its
  schedule's tool ceiling but answers by its actor's ownership while the
  schedule is live, so the owner's run writes and no one else's does.
  Steward's run **Retry** and a schedule's **Retry failed run** admit the
  run again for its original speaker or the schedule's actor, so the same
  rule applies.
  A turn in a Tlon conversation while the hand runs no speaker's message
  there cannot write: a failed turn resumed with the native `retry` action,
  whoever it answered, the owner included, and webhook, peer, local and
  timer input into the conversation.

Authority is decided per speaker. For each turn the head asks the adapter about
the actor of the conversation's running input, and for scheduled work about the
schedule's actor. The adapter answers from that speaker's own access to the
conversation's destination: the owner has no ceiling, any other ship's ceiling
comes from its own grants and, in a channel, its native read permission, and a
ship with no access there gets no authority. A speaker never receives another
speaker's tools.

- A DM answers for its partner. The partner, the operator's own local or ACP
  prompt and a question with no speaker all get the partner's authority; any
  other speaker gets none.
- In a channel, the operator's own local or ACP prompt, which the head passes
  as the bot's own ship only after proving it is local, has the owner's
  authority. With no speaker known, as for a timer, a channel conversation
  answers live with only Tlon read and write, never the owner's authority.
- A scheduled run with no speaker answers for its schedule's actor.
- A channel conversation never has administrative authority.

Admission checks each message's speaker, including its native read permission
in a channel, even when the conversation's route is already set up. Context,
history and lens sync ask only whether the conversation itself is live: Tlon is
enabled, its route is ready, any schedule still holds and the channel does not
have replies turned off, unless it answers the owner there: the bot or the
owner hosts it, or owner-listen is on there. Then the conversation stays live,
a scheduled run's included.

Permission changes retire only affected authorization routes. Adding an unrelated
trusted actor leaves existing conversations, in-flight work, notes, saved model
settings and schedules alone. Changing the mention requirement or a channel's
rule affects that channel's routes, not DMs; a rule that matches the
channel's current value changes nothing. Turning owner-listen on or off,
everywhere or in one channel, affects the routes of each channel whose
response is not `all` and where it changes whether the owner is heard without
a mention, and so does a change of whether the bot or an owner hosts a
channel where that decides it. In a channel whose response is `off`, so does
a change of whether it answers the owner. Changing an actor's role or
effective grants retires that actor's DM route; in a channel it keeps the route
and binding, and cancels only that actor's running and queued work there.
Grant order alone is not a revocation. Disabling Tlon affects every route.

Affected queued/running work is cancelled, old bindings are disabled, native
timers and delegated work are fenced, and source schedules are paused. Their
old bindings stay disabled. The owner's task, switched back on, moves to its
conversation's fresh binding when the head's checks pass; the hand's
`schedule-source` scry gives the head that route. The head retains its transcript, shared knowledge and chosen
configuration. New authorized input resumes that same head only after cancellation
and a tools-only configuration update have been acknowledged, using a fresh
binding. Old publications cannot move to the new binding. Actor-specific admission
cutoffs reject queued pre-grant messages without dropping unrelated input.
Adding or removing a per-place grant changes that ship's access in that place
alone: it retires the ship's DM route for a DM grant, or cancels the ship's
running and queued work in that channel for a channel grant, and it moves the
ship's admission cutoff for that place only. Messages the ship sent in that
place at or before the change are not answered, except the one an `/allow`
answers; its messages in its DM and in
other places keep their own cutoffs. A grant that changes nothing there, because
the ship already has access as the owner, a sibling moon's owner, through a
ship-wide list or as a reader of an open channel, and the removal of such a
grant, does none of this. A change to a ship-wide list affects that ship as
described above whether or not it also holds per-place grants, so moving a ship
from the allowed list to a DM grant retires its DM route, cancels its work and
moves its cutoff even though it is still answered in its DM. A change to the
group invite list does none of this: it decides only which group invitations
join without asking.

Publication checks the exact current binding again after claiming, before
sending, and the reply's speaker: it is sent only while that speaker is still
granted there and if the speaker's input came after the speaker's latest
permission change, or for a sibling moon's owner the latest change to sibling
ownership, so a reply to a speaker revoked mid-turn, or a stale one
after a later re-grant, is not published. Input the head observes in the
event of the change itself counts as after it, as the message an `/allow`
answers does. Async callbacks and self-dispatched work carry request generations,
so reusing a tool-call ID cannot revive an old request. Previously emitted network
operations cannot be undone; their receipts and uncertainty remain evidence.
Saving unchanged policy leaves routes and sessions alone. Conversation heads
remain distinct from authorization bindings and scheduled-run sessions.

`tests-js/tlon-continuity-conformance.mjs` exercises native DM/channel threads,
unrelated and affected permission edits, notes, chosen settings, timers, schedules,
late HTTP/child results, and reload. It requires `CONTINUITY_TEST_MESSAGES=1`, the
usual ship/peer/nest variables, and `SHIP_PIER` for the test ship's pier. It restores
policy, defaults and original native trust; marked test messages and audit records
remain in the disposable conversations.

The adapter watches Activity's `/v6` firehose, on one subscription. Each `add`
there, a reaction's included, wakes catch-up, which reads the native Activity
tree itself. A bot upgraded from a build that watched `/v4` leaves that watch
and watches `/v6` on the same wire when it loads, keeping its catch-up cursor:
reactions the earlier build passed over are not answered. Top-level
messages and replies are normalized once, using the durable source message key.
Channel replies retain their parent activity time; DM replies retain the author's
writ id, **not** its local activity timestamp. Styled input retains text, links,
ship mentions, code, lists and image descriptions. Replies translate Markdown
paragraphs, emphasis, headings, quotes, links, standalone images and fenced code into Story. This is
a small codec, not a complete CommonMark renderer; unsupported syntax remains text. A
`/models` list, or the reply to a `/model` checked against the catalog, is not
translated: its lines are posted as plain text, since the model ids in it come
from the provider or the speaker.

The first DM is an invitation rather than a post notification, and Chat sends no
notifications for later messages in a DM until the invitation is accepted. After
accepting, the adapter admits up to 64 recent posts newer than both the policy's
activation time and the sender's own admission cutoff, which a change to its
access resets. It preserves original message keys so overlap with live
notifications deduplicates in the head. This bounded invitation catch-up is not
general offline replay.

## ACP configuration and activity

These owner-authenticated extensions work from any initialized ACP client:

| Method | Params | Result |
| --- | --- | --- |
| `harness/tlon` | `{}` | Policy, connection status, queue counts, recent activity |
| `harness/tlon/configure` | Policy below | Acknowledged adapter state |
| `harness/tlon/channel/configure` | `channel` (`chat/~host/name`), `rule` (`{ "response", "everyone" }`, or `null` to remove the channel's own rule; a request without `rule` is refused) and `expectedRevision` (the `revision` from `harness/tlon`) | Acknowledged adapter state; only that channel's rule changed |
| `harness/tlon/contacts` | `{}` | `ship`, `nickname`, `contact` directory entries |
| `harness/tlon/profile` | `{}` | Public `nickname` and `avatar` from Contacts |
| `harness/tlon/profile/set` | `{ "nickname": "Bot", "avatar": "https://…" }` | Profile read back after Contacts acknowledges the two-field edit |
| `harness/tlon/watch` | `{}` | State plus subsequent `harness/tlon/activity` notifications |
| `harness/tlon/work` | Start with `{}`, then pass the returned `next` token as `{"before":"<token>"}` until `next` is null | At most 16 admission/ledger records, continuation cursor and head availability |
| `harness/tlon/admission/retry` | Admission job `id` | Resume setup/admission against current authority; original source identity is retained |

```json
{
  "enabled": true,
  "owner": "~sampel-palnet",
  "mentions": true,
  "trusted": [{ "ship": "~sampel-sipnup", "tools": [{ "clay": "/harness/lib" }] }]
}
```

Per-place grants are `"dmGrants": ["~sampel-sipnup"]` and
`"channelGrants": [{ "channel": "chat/~sampel-palnet/general", "ships": ["~sampel-sipnup"] }]`.
The [group invite list](#authority-and-conversation-scope) is
`"inviteAllowed": ["~sampel-sipnup"]`, the ships besides an owner whose
invitation to a group the bot accepts without asking. The [owner-listen](#authority-and-conversation-scope) setting is
`"ownerListen": true` and
`"ownerListenChannels": { "chat/~sampel-palnet/general": false, "chat/~marzod/club": true }`,
the owner's choice of owner-listen per channel; a channel left out has the
default by its host. The switch off removes owner-listen everywhere. Neither
changes the channel's response rule:
a channel answering `all`, and a `mentions` channel in a group of only the
owner and the bot, still answer the owner unmentioned. The policy that `harness/tlon` reports carries all
five. A save that omits any of them keeps the saved value; an empty list or
object clears it. The app's bot settings report and save the ship-wide list as
`dmAllowlist` and `defaultAuthorizedShips`, which a save must keep equal, and
the group invite list as `groupInviteAllowlist`, reported with the owner and
saved without it; each list is saved on its own, so removing a ship from one
leaves it on the other, and a save without `groupInviteAllowlist` keeps the
group invite list. Saving them leaves per-place grants and owner-listen unchanged. A channel rule they save in `allowlist` mode may carry the
ship-wide list as they loaded it or the new list; a rule with any other list
is refused.

Activity notifications contain `sequence`, `kind`, `actor`, `address`, and `event`.
An admitted message's `kind` is `message`, or `bot-message` when its author has
a bot profile. The first bot message read past at the end of a run of bots'
messages is `bot-limit`, and later ones in that run add nothing. A message the
hand ledger refused is `refusal-notice` or `refusal` (see [Retention and capacity](#retention-and-capacity)). An attempt
from a ship without access is `permission-denied`; an approval request that
opens is `approval-request`, with the place as its `address` and the request
id as its `event`, and one whose card Messenger rejected is
`approval-card-rejected`. A failure notice sent to the owner instead of a
channel is `failure-notice`, with the asker as its `actor`, the publication
id as its `event` and, as its `address`, the kind for an authentication,
credits, permission or model failure (such as `credits`, which has no `/`
and so is never a channel's address) or else the channel, without a thread;
once the feed drops it, its window, six hours for a kind or fifteen minutes
for a channel, ends. The feed retains 128 diagnostic entries. Use session snapshots and the
[hand ledger](hands.md) for conversation history and delivery records.

The head forwards the authenticated `harness/tlon` namespace through
`harness-adapter`'s tiny request envelope; the adapter owns its method vocabulary.
Adapter errors become ACP errors instead of indefinite waits.
Transport authentication has owner authority; do not give untrusted chat
participants the ship login code.

## Importing OpenClaw approvals

When Harness replaces an OpenClaw bot on the same moon,
`acp/import-openclaw-approvals.mjs` carries the approvals the OpenClaw Tlon
plugin kept into the hand's policy once. It reads the plugin's settings from
the moon's `%settings` (desk `moltbot`, bucket `tlon`:
`/~/scry/settings/desk/moltbot.json`), `%chat`'s block list
(`/~/scry/chat/blocked.json`) and the channels the moon holds
(`/~/scry/channels/v4/channels.json`). Like the
[memory import](context-and-memory.md#importing-an-openclaw-memorymd), it
needs the moon's URL and a Netscape cookie file holding the moon's `urbauth-`
cookie. The owner is the hand's own: the script imports nothing unless the
hand is enabled and has an owner.

```sh
cd packages/harness
SHIP_URL=https://moon.example SHIP_COOKIE=/path/to/cookie.txt \
  node acp/import-openclaw-approvals.mjs --dry-run
```

Run it at cutover, after OpenClaw stops and Harness starts with the owner set,
and before the bot is in use: first with `--dry-run`, which saves nothing,
then, after reading what it prints, without it. A grant or rule for a channel
the bot has not joined is not carried; run the import again after the bot
joins it.

What it carries:

- A ship on the plugin's `dmAllowlist` gets a DM grant.
- A channel rule in `channelRules` whose mode is not `open` gives each ship on
  its `allowedShips` a grant for that channel, and gives the channel no rule
  of its own. A rule without `allowedShips`, under which OpenClaw answered
  `defaultAuthorizedShips`, grants nothing; neither does an empty list.
- A rule whose mode is `open` gives the channel a rule that answers everyone
  (`everyone: true`) at the response the channel has now: its own rule's, or
  else the default.
- A channel on `ownerListenDisabledChannels` is set to `false` in the
  hand's `ownerListenChannels`, which turns owner-listen off there and
  leaves the channel's response rule in effect, as above. The choices
  already saved for other channels are kept. A channel the bot has not
  joined, or whose response is `off`, gets `false` too, and its rule is
  left as it is.
- With `ownerListenEnabled` false, the hand's `ownerListen` is turned off,
  which removes owner-listen in every channel and leaves each channel's
  response rule in effect. When it is true or absent, the
  hand's switch is left as it is.
- On a desk from before the owner-listen setting, whose `harness/tlon` policy
  has no `ownerListen`, neither of the two above is carried or sent; each is
  reported as not carried, and the rest of the import is saved.
- A ship on `groupInviteAllowlist` other than the owner, the bot itself and
  a ship on `%chat`'s block list is added to the hand's group invite list
  (`inviteAllowed`), so its invitation to a group joins without asking. It is
  added even when it is on the allowed or trusted list, which does not let a
  ship add the bot to a group. A blocked ship is reported as not carried, and
  the bot itself as already there.
  On a desk from before the group invite list, whose `harness/tlon` policy has
  no `inviteAllowed`, these ships are not carried or sent; each is reported as
  not carried, and the rest of the import is saved.

A key in `channelRules` must already be a `chat/`, `diary/` or `heap/` nest as
Harness spells it, since OpenClaw looked rules up by the exact nest. An entry
on `ownerListenDisabledChannels` is first trimmed and its prefix and host
lowercased, as the plugin read it.

What it does not carry, each reported with its reason:

- a named grant for a ship on `%chat`'s block list; unblocking it later does
  not grant it, though a channel that answers everyone includes it once it is
  unblocked;
- a DM or channel grant for the owner, the bot itself or a ship on the
  allowed or trusted list, which already have access;
- a `channelRules` key not spelled as its nest, a notebook (`notes/`), a group,
  and a channel the moon does not hold; an entry on
  `ownerListenDisabledChannels` that is not a channel, is a notebook, or has a
  channel name the hand cannot read (such as one with capital letters, which
  OpenClaw keeps as typed);
- every ship of a channel rule whose `allowedShips` is not a list of ship
  names (it is not a list, or holds an entry that is not a string): OpenClaw
  failed on it and answered no one on it;
- a grant or rule for a channel whose response is `off`, by its own rule or
  the default, which is left as it is;
- `defaultAuthorizedShips` other than the owner: OpenClaw answered them in
  channels without a rule, and Harness needs each approved per channel;
- pending approval requests, which are dropped; the script prints how many;
- `groupChannels`, `autoDiscoverChannels`, the `autoAccept…` settings and
  `ownerShip`, which are not access.

The import never removes a ship from a list, lowers a channel's response,
clears `everyone` or turns owner-listen on, in a channel or everywhere. Only the
owner-listen settings above narrow what Harness did before it.

What differs after the import:

- A granted ship gets Harness's per-place tools, web access and the
  current-chat tools, not OpenClaw's non-owner tool set.
- In a channel answering `all`, a granted ship is answered without a mention,
  which OpenClaw did not do.
- OpenClaw answered an approved ship's unmentioned reply in any thread the bot
  had taken part in. Harness counts a reply under the bot's own post as a
  mention, not every such thread.
- A `mentions` rule still answers the only other member of a two-member group
  without a mention.
- A blocked ship gets no named grant, also in a channel list where OpenClaw
  still answered it; a channel answering everyone answers it once it is
  unblocked. Existing grants and channels answering everyone are not changed.
- Values that exist only in the OpenClaw config file, such as the owner,
  `authorization.channelRules`, `defaultAuthorizedShips`, `ownerListenEnabled`
  and `ownerListenDisabledChannels`, are not seen.
- Messenger's bot settings do not show per-place grants.

The script builds the whole policy from the one `harness/tlon` returns, adds
to it, prints a line for each approval (added, already there, or not carried
and why) with totals, and sends one `harness/tlon/configure` with
`expectedRevision` and `expectedOwner`. When the permissions changed since it
read them, it reads them and the channels again and retries, at most three
times, so it sends at most four saves, and stops if the hand was disabled or
given another owner meanwhile. A policy that would hold more than 256 channel
rules stops the import before anything is saved, with the number it needs. Nothing is sent when nothing
would be added, so a rerun saves nothing. The script exits non-zero when a
read fails, the hand is not set up, the rules would pass the limit or the save
is refused.

The save has the effects of any permission change (see
[Authority and conversation scope](#authority-and-conversation-scope)): a new
DM grant retires that ship's DM routes; a new channel grant cancels the ship's
work in that channel; a changed channel rule retires the channel's routes and
threads and moves the cutoff for every speaker there. Turning owner-listen
off, in a channel or everywhere, does the same in each channel not answering
`all` where the owner was heard without a mention; turning
owner-listen off also moves every channel's admission cutoff. A granted ship's earlier
messages are not answered. Pending DM invitations from newly granted ships are
accepted, and their open approval requests for those places close; group
invite requests do not. A grant already there does none of this.

`acp/import-openclaw-approvals.test.mjs` covers the mapping and the save
offline. `tests-js/import-openclaw-approvals-conformance.mjs` runs it on fake
ships, which have no `%settings`: a local server answers that one read with
the plugin's settings, as `%settings` holds them, and a ship they name is
blocked in `%chat`. It checks a dry run, an import read back from
`harness/tlon` and a rerun that sends no save.

## Delivery and operation

Messages are event-driven. The head emits a native `/hand-events` invalidation
after a ledger or session change, and the adapter reads the durable outbox.
Every subscription starts with an invalidation, so reload/reconnect recovers
pending replies without another incoming message. Receipt events release the
next reply at that destination. There is no message polling timer.

The adapter retains a monotonic native message stamp: multiple replies in one
Gall event must not reuse `now.bowl` as their Messenger ID. This counter survives
reloads and does not delay delivery. When the adapter is stopped, the head can
still save completed replies; unavailable Tlon authority grants no tool effects.

Admission, inference, and publication are separate. The adapter claims a terminal
publication and records its claim attempt before emitting the Messenger poke.
DM receipts record Messenger's **local acceptance**, not remote network delivery
or reading. Channel publications keep Groups' versioned client action and wait
for a host-confirmed post/reply on its native response subscription. The receipt
identifies that channel post, not the local client's optimistic queue entry.
This does not mean that every subscriber has received or read it. Suppressed or
unconfirmed posts remain unresolved; a negative local acknowledgement records
failure, and an unknown outcome never authorizes a resend.
Timeouts or restarts never authorize automatic resending of uncertain sends.
Reconcile them using `harness/hand` health, effect, and resolve operations.

The Tlon Work panel shows admission, execution, and delivery, including setup
failures and retired-binding records. Recovery requires a reason, evidence
confirmation, and the observed attempt number. Stale attempts are rejected
without discarding the draft. Marking Failed does not resend: retry is a separate
action requiring current authority and confirmed non-delivery. Closing the panel
stops polling.

Reload recovery distinguishes an unprocessed claim, an emitted send with unknown
outcome, and a recorded receipt. It can finish a provably undispatched claim or
replay a receipt, but never blindly repeat a Messenger send. Late claim and
receipt responses are fenced by dispatch stage and attempt. A claim the hand
abandons unsent records why in its dispatch entry before the abandonment is sent,
in the same event as any DM to the owner, so recovery sends the abandonment again
with the same reason and never a second DM. Claimed or uncertain
ledger records block their destination even if this adapter has no cached entry.

On install (`on-init`) and desk upgrade (`on-load`), `%harness-tlon` performs no
scries. `on-load` migrates state, retires dropped bindings and in-flight uploads,
and re-arms local maintenance deadlines (`schedule-local`), while both `on-init`
and `on-load` emit a next-tick Behn wake (`[%pass /boot %arvo %b %wait +(now.bowl)]`).
When `/boot` arrives—after all agents on the desk have finished loading—the
adapter runs owner initialization, peer refresh, DM invitation acceptance,
subscriptions (`/head`, `/publications`, `/activity`, Steward), liveness sync,
and Activity catch-up.

Tlon maintenance timers are reserved for presence-lease renewal, tool
acknowledgement timeouts, head and Activity subscription recovery, bounded catch-up and
renewing Steward's gateway lease. Schedule deadlines belong to the head's shared
scheduler. An otherwise idle, connected Tlon hand has no maintenance wake but
that renewal, which comes about every ten minutes while the hand has an owner
and Steward runs. Status exposes `deliveryMode: "events"`, `headConnected`,
`publicationsConnected`, `automationHeld` (see Scheduled Tasks in Tlon
Messenger), and nullable `maintenanceWake` and `leaseRenewal`; `connected`
continues to describe the Activity subscription.

While the head is disconnected, an enabled hand rechecks head readiness every five seconds. With
the head live, a disconnected Activity watch has its own two-second retry.
A disabled hand schedules neither retry. Status and maintenance use the
same rule for Steward renewal. The hand must be enabled with both
subscriptions live.

The adapter schedules maintenance once after processing a callback.
ACP status replies report the wake the callback will arm or clear.
A status scry reports the wake already saved.

Activity catch-up uses a durable native ingestion-time cursor
(`activityThrough`) plus per-conversation deferred ranges. Each wake is
bounded in the current native ordered tree without serializing or converting
the whole feed: it drains deferred conversations first (at most 8 admissions
and 64 inspected rows shared across all deferred conversations), then walks the
global frontier for the remaining budget (at least 8 and at most 16 frontier
rows, plus one lookahead). Recovery starts on reconnection, then uses bounded
wakes only while behind or while any conversation is deferred. Catch-up pauses
the global cursor when the adapter's 64-job limit or the head's 128-input queue
limit lacks room (counting in-flight admissions as reservations), or for an
`/allow` with a waiting message whose target conversation lacks room. When a
single conversation lacks room on its own limit (8 waiting turns, or its first
route still being set up), catch-up records a deferred range for that
conversation (from before its first deferred event through its latest deferred
event) and advances the global cursor past it so other conversations keep
reading without delay. Further messages for that deferred conversation extend
its range, are skipped by the global walk, and are drained in chronological
order once that conversation has room; its entry retires as soon as draining
passes its latest deferred event, without scanning unrelated events past it.
Deferred addressed messages that still qualify when drained are admitted in
order without loss or duplication (reactions, posts heard only by the owner
rule, and messages excluded by later cutoffs or revocations are dropped, and
approval commands are never replayed). Current
actor/channel cutoffs, mentions and grants still apply. The normal source-event
identity prevents re-admission across restart; quoted messages and new
nonconversational Activity variants do not acquire command authority.

When a live Activity update admits a message on a ready route with no
pending jobs or computing indicator, the adapter saves the job at `%create`
and publishes “Thinking...” before asking the head to bind it. A local Behn
wake on `/wake-job/<id>` runs on the next tick. It looks up the job again
and checks the route and the speaker's current grants before binding.
Commands and reactions skip this delay.

If another input arrives for the same conversation before the wake, the
adapter binds the waiting job first, even when the new input is `/stop`.
After a reload or head reconnection, the head watch acknowledgement resumes
pending `%create` jobs on ready routes before Activity catch-up. A late wake
does nothing if the job is gone or has advanced past `%create`. A refused
bind clears the indicator when no other work shares that context.

The cursor recovers events still retained by native Activity, not deleted or
expired native history. Initial activation sets an admission cutoff rather
than answering all historical messages. When the hand ledger refuses a
message's binding or observation, the adapter ends that admission in the same
event, so refused messages do not wedge that conversation's queue or exhaust
the adapter's 64-job limit. When the head refuses a step of a conversation's
route setup, its waiting messages end the same way and the conversation's route
is dropped, so its next message starts a new setup. A setup waiting on a
stopped head resumes on reconnection instead, and a create the head refuses
because the session already exists restarts the setup while the messages wait.
`activityThrough` exposes the global checkpoint, and `catchingUp` reports
whether more frontier or deferred work remains.

### Upgrading to shared channel conversations

Earlier versions kept one conversation per speaker in each channel. On upgrade,
DM conversations keep their identities and history. Each per-speaker channel
conversation is dropped from the adapter: its binding is disabled and its
session fenced, so queued input there gets no reply, and the session stays in
the head as history. The next message in that channel starts its one shared
conversation, with a new identity.

### Retention and capacity

Conversation identities and their notes outlive route authorization. Revocation
disables the old binding and fences its work; it does not delete its evidence or
assign its old publications to a new binding. Operational limits are admission
backpressure, never permission to prune primary history: 64 pending
admissions; the head separately retains up to 64 schedules across all hands.
These complement the
[shared hand limits and archive protocol](hands.md#fair-admission-and-explicit-retention).

A message the hand ledger refuses, or whose conversation's route setup the head
refused (other than a create refused because the session already exists), is
not retried. The adapter sets `error` to the reason and writes one
activity entry. When the sender still
has grants in that conversation and has not been told in that conversation within
five minutes, it tells the sender "I can't answer messages here right now." and
the entry's kind is `refusal-notice`. Otherwise the kind is `refusal` and
nothing is sent. In a channel the notice mentions the sender, and in a thread it
replies there. The notice is posted outside the ledger, with no receipt or
retry. The five-minute limit is kept only in the 128-entry feed.

The number of conversation identities has no limit, and an identity is never
evicted. Each conversation's route holds a binding in the shared hand ledger,
which has no limit on bindings either; a disabled binding stays there until it
is retired.

To reclaim a settled binding's operational ledger, stop admission by disabling
the adapter, resolve its unfinished work, and export/retire the disabled binding
through that protocol. Re-enabling creates a fresh authorization binding for
future input while preserving the same conversation head and notes. Do not
relabel old events into the new binding. The activity cutoff deliberately starts
a new admission period when the adapter is re-enabled; disabling is not the
same as downtime recovery.

Retiring a ledger binding does not release a social identity or delete a session
log. Primary-history pruning is not implemented. Do not present a ledger
archive as an export of the full
conversation or as proof that external storage is durable.

Only one publication per destination is sent at a time; unrelated conversations
proceed independently.

## Source boundaries

- `sur/harness-tlon`: policy, addresses, adapter state.
- `lib/harness-tlon-policy`: pure actor grants and activity normalization.
- `lib/harness-tlon-story`: pure text/Story conversion.
- `lib/harness-tlon-profile`: pure public-profile projection and edit validation.
- `lib/harness-tlon-io`: versioned Messenger effects and Contacts projection.
- `lib/harness-tlon-presence`: pure context aggregation and leased display effects.
- `app/harness-tlon`: subscription, admission and delivery lifecycle.
- React `TlonSettings`, `TlonModels`, `TlonProfile`, `ShipPicker`, `ToolOptions`: replaceable configuration UI.

`just build` copies the Tlon protocol types and JSON codecs listed in
`desk-deps.yaml` from the repository's `desk/`, under their upstream names. It
takes no applications, marks, desk bill or frontend from that desk.

## Conversation tools and scheduled work

Current-chat tools require a live Tlon binding and an outstanding head request.
They are unavailable to unrelated browser sessions or unbound children.

Kernel browser discovery, browser actions, and Messenger handoffs for live
viewing, secure input, Vault logins, and payments are available to the
configured owner in DMs, channels and threads with a browser route.
Other speakers in that conversation cannot use the owner's browser. Harness
checks the admitted speaker, binding and destination against the live
Messenger route and owner. [Scheduled prompts](scheduling.md) can browse
without interactive handoffs. If that authority ends while a secure form is pending, Harness asks
Kernel to revoke it, including when policy changes while the head is offline.
Harness also revokes known forms when posting fails or a handoff times out,
and cancels known wallet requests through `payment_cancel`. An in-progress fill
or an unconfirmed revocation leaves the outcome uncertain. Pending handoffs
are saved in adapter state, from version 4 on, so a desk reload can continue
checking the outcome or revoke the form. Harness uses the enabled
`kernel-browser` registration when present. On hosted ships it can also use
the `browser` upstream on the ship's automatically registered MCP proxy. The
proxy checks the upstream's availability when routing the call.

`browser_share` takes a live `session_id` and posts an **Open browser** card.
Its receipt confirms Messenger accepted the card. For channel and thread
requests, Harness sends browser, form and wallet cards privately to the
owner's DM. The tool result resumes the requesting conversation, where
others can see the bot's reply. After handing control back in the viewer,
ask the bot to continue in the original conversation. The bot uses the same
session to inspect the page again.

Harness checks for the session, request key, checkout URL, merchant,
positive amount, lowercase three-letter currency code and context before
sending a payment request.
An incomplete request returns a local error so the bot can correct the
checkout without waiting for an approval card.

A purchase approval uses Kernel's `expires_at` deadline, which can be
shorter than ten minutes when the browser session expires sooner.
If the initial payment request loses its response, the bot can look up
`payment_status` by the original key. If the card is missing and the request
is awaiting review or the key was not found, repeating `browser_request_payment`
with the same live session, key, and arguments lets Harness deliver the card.
If Kernel rejects a secure-entry field as unsupported, the bot can offer the
owner the same browser session for manual entry.

For a trusted ship, adding a browser grant preserves its running conversation
and admission cutoff. Removing the grant still stops its work. Peer access
reports omit browser grants for ships other than the owner.

`tlon_read_history` returns at most 20 messages with durable IDs, authors and
clipped text. Top-level conversations return recent top-level messages. A bound
DM/channel thread returns its parent followed by up to 19 recent replies, omitting
deleted replies and unrelated top-level messages. Native tree traversal and
channel reply requests are bounded; no whole-thread JSON conversion is needed.

`tlon_history_page` walks older messages in the same conversation. Pass an empty
`cursor` for the newest page, then the returned `next_cursor`. Each page inspects
at most 20 entries and returns at most 20 messages in chronological order.
`tlon_search_history` takes a nonblank `query` (at most 128 bytes) and optional
`cursor`. It performs literal ASCII-case-insensitive matching within the first
800 rendered text bytes per message, inspecting at most 64 entries and returning
at most 20 matches per call. This is bounded local history search, not a complete
index. An empty page with `has_more: true` is not an exhaustive no-match.
Where the ship-wide `tlon` tool is granted, these two are left out of the
catalog. Its `history` and `search_history` default to this conversation and
thread. For a cross-chat search, use `search_history` with `scope=all` and
omit `ship`, `channel` and `parent`.

Both return `messages`, a separate thread `parent`, `next_cursor`, `has_more`,
`scanned`, `scan_limit`, and `text_limit_bytes`; search also reports the parent's
match through `parent_matches`. Deleted entries advance the cursor without
returning deleted text. Serialized result size can reduce the message count;
the next cursor preserves the first unreturned match. Positions use native local
history keys, not author timestamps, so new arrivals do not shift older pages.
Cursors are scoped to the conversation, actor, authorization generation, tool and
normalized query. Unrelated policy edits leave them valid; affected authorization
changes invalidate them. They never select another destination or confer authority.
The two-ship `tests-js/tlon-history-conformance.mjs` fixture requires
`HISTORY_TEST_MESSAGES=1` and the usual peer/nest variables. It leaves uniquely
marked native test messages, while restoring defaults, policy and native trust.

`tlon_react` and `tlon_unreact` operate on those IDs in that same conversation,
including older messages found by paging or searching. The hand checks that
the message is live in the bound conversation. In a thread, only its parent
and replies qualify. Model arguments cannot change the destination. Reactions use a
persisted invocation receipt and report local Messenger acknowledgement, not
remote delivery. Missing acknowledgements become uncertain after a minute and
are not automatically retried. Ordinary final replies still use the publication
ledger; there is no arbitrary cross-chat send or group-management grant here.

Tlon uses the [shared scheduler](scheduling.md) for one-time follow-ups, recurring
work, and reminders, for the owner only, in DMs and channel mentions. Results return
to the same DM/channel/thread through normal delivery. To post elsewhere, a run uses
the ship-wide `tlon` tool, which it has when the creating conversation's grants
include `tlon`. An owner DM has it; other conversations take their grants from
**Settings → Defaults** when they are created. Open **Settings → Schedules** to
inspect jobs.

### Scheduled Tasks in Tlon Messenger

Messenger's **Scheduled Tasks** screen lists and edits a bot's tasks through
Steward's automation module, and the hand plays the harness that module
expects. It does so while it has an explicit owner and Steward runs on the ship
with that module; otherwise it neither projects nor takes edits.

Steward gained the module in `%groups` v12.3.0. An older Steward refuses the
hand's watch on `/v1/automation/harness` and serves none of the module's paths,
and a read of one would crash the hand's event, so the hand reads and projects
only once Steward has acknowledged that watch. After a refusal it sends Steward
no projection, reads nothing of the module, and shows `automationHeld: false`;
it watches again only when it loads, its owner changes, or it next takes a
lease Steward does not hold, so a Steward updated in between is found then.
Such a Steward still gets the owner and the gateway lease, which it serves.

The hand watches the head's `/v2/schedule-events` and pokes Steward
`%steward-automation-action-1` `%project` with the complete task set: when
Steward acknowledges the watch on its feed, when a change alters the tasks,
when its schedule watch is acknowledged, and when Steward holds no gateway
lease for it, as a Steward that starts after the hand does not. A run advancing
a job's bookkeeping changes no task and sends nothing. The tasks are the
owner's own schedules on the Tlon hand; other hands' schedules, other actors'
and tool grants never reach Steward. Each maps as:

| Task field | From |
| --- | --- |
| id | the schedule's `@uv` id as text |
| `name`, `description` | the ones a Steward edit gave it; otherwise the prompt's first line, up to 64 characters, and none |
| `enabled` | true for an active job; false for a paused, cancelled or completed one, which stays listed so the owner can delete it |
| `schedule` | `every` with the interval and anchor it was made from, while the job still runs the expression the hand made of them; otherwise `cron` with the expression and the job's timezone, a zone name, `UTC` or an offset, or for a job held at an offset of the zone it was made in, that zone's name; `at` with the instant for a one-time job |
| `payload` | `agentTurn` with the prompt; a literal reminder is a `systemEvent`, OpenClaw's kind for text that runs no agent turn |
| `delivery` | `announce` on `tlon` to the job's conversation: `~ship` for a DM, `kind/~host/name` for a channel or `notes/~host/name` for a notes notebook, or `none` on `tlon` with no `to` for a job that posts nothing, plus `failureDestination` when set |

Agent, session, wake mode and timestamps are left absent.

Before its first projection the hand reads this ship's entry in Steward's
`/v1/automation/tasks`, in the event of Steward's acknowledgement of its watch
and in no other, so never while loading; until then a projection with no task
waits. An absent or empty entry is projected over at once, as on every new bot.
An entry holding tasks the hand did not write, such as ones OpenClaw left, is
not, while the owner has no Tlon schedule of the hand's own: Messenger keeps
showing those tasks until the operator imports them into Harness, and the
hand's status shows `automationHeld: true`. The hold ends with the first
projection that has a task of the hand's own, made in conversation, from the
screen or by the import, and that task set replaces Steward's list. A new
owner's hand holds the same way, since the entry is this ship's whoever owns
it. Once the hand has projected it never reads Steward's tasks again.

While the list is held, Messenger shows the old tasks with nothing saying they
are held. An edit or pause answers `not-found`, since the hand has no such
schedule. A delete also answers `not-found`, which the app treats as deleted,
so the row disappears and comes back on refresh.

The hand also watches Steward's `/v1/automation/harness` and applies each
dispatched edit through the head's cron API, one `%harness-cron` request at a
time, then answers with `%finalize`. Steward replays unanswered commands to a
new subscriber; one already applying is not started again, and a create reaches
the head under an id made from its request id, the low 128 bits, so a replayed
create returns the job it already made. Messenger names a request id, and its
ids fit in 128 bits; for a client that names none Steward mints one from 512
bits, which the hand truncates because the job's run binding, `schedule-` and
its id, must fit the head's 128-byte limit.

- `create` needs a schedule and a prompt. A `cron` schedule's `tz` is `UTC`
  when absent, a fixed offset, or an IANA name the head's
  [timezone table](scheduling.md#tlon-messengers-scheduled-tasks) knows. The
  head keeps the name and runs the job on the zone's clock through its
  daylight-saving changes. An `every` schedule becomes the cron
  expression on `UTC` that runs at the same instants, which exists for an
  interval of whole minutes that divides an hour (15 minutes anchored at :05
  is `5,20,35,50 * * * *`), of whole hours that divides a day (4 hours
  anchored at 02:15 is `15 2,6,10,14,18,22 * * *`), or of a week
  (`M H * * D` on the anchor's weekday). Cron runs on whole minutes, so the
  anchor's seconds are dropped, and the anchor sets only the phase: a job
  anchored later than now still runs at the next matching minute. Without an
  anchor, as in OpenClaw, the interval counts from the creation, or for an
  update from the anchor the task had if its interval is unchanged, and
  otherwise from the update. The hand keeps the interval and anchor to show
  them back. A recurring job has no run limit and runs until it is
  cancelled. It delivers to the owner's DM when its delivery names that DM or
  is absent, and otherwise to the channel it names. A delivery with mode
  `none` makes a job that posts nothing: it runs in the owner's DM, where its
  failures post unless `failureDestination` is set, so its `to` is left out or names the owner; one that names
  any other conversation answers `invalid` with `a task that delivers nowhere
  runs in your DM; leave delivery.to out`. A delivery without a mode is
  `announce`. The
  job runs as the owner in the bot's conversation there, which in a channel
  is the one shared by everyone there. It answers `created` with the new
  job's id. With `enabled` false the job is made and then paused.

  A destination nobody has written in yet has no conversation, and the hand
  opens one before it creates the job, as a first message would: it sets up
  the head session with the conversation's tools and binds it, and the job
  is created in that binding. The owner's DM can always be opened while the
  hand is on. A channel can be opened when the bot's replies there are not
  off, or the bot or the owner hosts it, or the owner is heard there without a
  mention, and the bot can post in it: it hosts the channel, or it has joined the
  channel and the channel's group, is not banned there, and is an admin there, or the channel
  has no writer roles, or one of its roles is a writer, as the group's
  can-write scry answers. A notes notebook (`notes/~host/name`) can be opened
  while `%notes` is running, the bot can view the notebook, and the bot holds
  an `%owner` or `%editor` role there. Each non-silent run writes one note to
  the notebook's root folder with a title derived from the first non-empty
  line (defaulting to `Update`, with a leading Markdown heading stripped from
  the body) and settles through the outbox receipt so retries and reloads do
  not write a second note. A silent run writes no note. A task may also set
  `delivery.failureDestination` to the owner's DM or a writable `chat`, `heap`
  or `diary` channel (never a notes notebook); failed and cancelled runs post
  there instead of the main destination, and a notes notebook task with no
  `failureDestination` sends failures to the owner's DM. Otherwise the create
  answers `invalid` with the reason: `the bot cannot post in chat/~host/name;
  add it to the channel with permission to write`, `the bot cannot write in
  notes/~host/name; add it to the notebook as an editor`, `the bot's replies
  are off in chat/~host/name; turn them on in its Tlon settings`, or, with the
  hand off, `the bot is turned off; turn it on in its Tlon settings`, and opens
  nothing. Creates for one conversation that arrive while it is being opened
  share the one opening. If the head refuses to set the conversation up or to
  bind it, the create answers `harness-error`. So does a settings change that
  withdraws the conversation before it is ready, or a change of owner before
  the job is created, and the owner sends the change again. Nothing is posted
  in the conversation until the job's first run.
- `update` patches: `enabled` false pauses the job, and `enabled` true turns
  a paused or cancelled one back on as it is, at its next time from now; a
  new schedule or prompt edits it in place, keeping its run limit if it has
  one, such as one the bot gave it in conversation, and otherwise none; a
  name or description only updates what the hand shows. An update that
  changes the schedule or prompt is one head edit that also says whether the
  job ends on, so a paused one-time task can get a new time and be switched
  on in one save, and a task not switched on stays paused. The head checks a
  task switched on as
  [scheduling](scheduling.md#pausing-and-turning-a-job-back-on) describes: a
  task with no runs left, no time ahead, a source that lost its authority or
  a grant, or work still settling is refused, and the update answers
  `harness-error` with the head's message. Messenger shows its own message
  for any refusal and puts the switch back. A task switched on whose
  conversation has no ready route, as after the bot was turned off and on
  before anyone wrote there, waits while the hand opens that same
  conversation, as a create waits, and its edit goes to the head once the
  conversation is ready; tasks of one conversation share the open. The
  task's place must still name its own conversation and be one a create
  could open; otherwise the update answers `invalid` with `The original
  source conversation no longer exists; recreate this task` or the reason
  a create would give, and nothing opens. The open reuses the session the
  head kept for that conversation; when the session was deleted, also if
  that happens while the open waits or the hand reloads, the waiting
  update answers `harness-error` with that same message and no new session
  is made for it. Switching the task off or
  deleting it while it waits answers the waiting update `harness-error`
  with `the task was switched off or deleted before its conversation
  opened`, and the open sends nothing when it finishes. It answers
  `updated`. A task keeps its delivery
  mode: an update with no `delivery`, or one with no `mode`, keeps it, and one
  that names the other mode answers `invalid` with `a task's delivery cannot
  change between posting and not posting; delete it and create a new one`. A
  `delivery` with no `to` on a job that posts nothing does not move it.
- `delete` removes the job. It answers `deleted`.

These answer `invalid` with a message: an unknown zone, an `every` interval
under a minute, with a seconds remainder or with no cron expression (such as 45
or 90 minutes, 7 or 36 hours, or 10 days), a create without a schedule or
prompt, a payload kind other than the job's, a target that is not the owner's
DM or a channel the hand can open as above, moving a task to another
conversation, and `test`, which is not
supported. So does any field the hand cannot honor,
named in the message, rather than be dropped. Three are accepted at the one
value that says what a job here does, the values Messenger's own create sends:
`agentId` `main` (OpenClaw's default agent), `sessionTarget` `isolated` (a
fresh session for each run) and `wakeMode` `now` (a run at its time, not at the
next heartbeat); any other value is refused, as are a `staggerMs` other than 0,
`payload.toolsAllow`, `webhook` delivery, `delivery.accountId`,
`delivery.failureDestination` targeting a notes notebook, webhook, non-Tlon
channel or non-owner DM, and `delivery.failureDestination.accountId`. Every
other field is applied, except `createdAtMs` and
`updatedAtMs`, the host's record of the task, which an edit does not set and
the hand ignores. An id that is not one of the owner's Tlon schedules answers
`not-found`. A head refusal, such as editing a job whose run is still in
flight, answers `harness-error` with the head's message.

A task created before the hand sent zone names is held by the head at a fixed
offset, the one a table since retired gave its zone, and the hand remembers the zone's name and shows it.
Each time the hand loads, in the wake that follows the load and in no other
event, it reads its saved schedule snapshot and moves each such task to its
zone with a `%harness-cron` `%edit` request of its own: the job as it is, with
only the timezone changed, its runs left included, and
[`keepNext`](scheduling.md#timing-delivery-and-retention) set. It moves a task
that is the owner's, active and recurring, not made from an `every`, held at
the zone's standard or daylight offset, not due, whose next run in the zone
is its pending run at the same local date and time, and that no Steward edit
in flight names; and only while the head is live. Each move watches `/crons/rezone-<id>`
on its own wire before it pokes. Its result only ends the watch: the hand
forgets the remembered zone when the schedule snapshot shows the job at the
name, so Messenger shows the name throughout. A move the head refuses, a
nack or a kick is logged and changes nothing, and the next load considers the
task again; nothing is retried in between. Between the zone's run time and
the offset's, a task waits for a later load: a 09:00 job at a winter offset in
summer would skip its pending run, and one at a summer offset in winter would
run again the 09:00 it has just run. A task that runs as often as its offset
is from its zone, such as an hourly one held an hour off, is not moved while
the two differ: the zone's next run is then a different local hour from the
pending one. It moves once they agree.

Steward admits an edit only from its configured owner, and the hand sets that
owner whenever its own changes, so new edits come from the current owner. A
command Steward admitted before an owner change is still replayed, since the
automation dispatch names no requester; it can only reach schedules the new
owner holds, the new owner's DM and channels the hand can open. A create
still waiting for its conversation when the owner changes is refused.

A job created in the owner's DM before the owner has written there runs
without `%skill-write`, as one made in a channel does: a conversation counts
as social until its owner's own message makes it administrative, and a job
keeps the tools it was created with. One created after an owner message there
has it. A job created in a Tlon conversation saves none of the families that
conversation is not offered; a job that saved them keeps them.

Known limits: a task whose run conversation was deleted cannot be switched
back on; reopening a task's conversation and turning the task on are not
one step, so the head can refuse a task after the hand opened its
conversation, which then stays open with the task paused; an open has no
deadline; an
`every` must have a cron expression; test runs are not supported; a task
created before the hand sent zone names stays at its offset until a load finds
its pending run would keep its local date and time, which may never happen for
a task whose window no load falls in; a job created in the owner's DM
before the owner has written there has the narrower tools above; while the
list is held, Messenger shows the old tasks with nothing saying they are held,
and a delete of one answers `not-found`, so its row disappears and comes back
on refresh.

### Slash commands in Tlon Messenger

The hand gives this ship's Steward the bot's slash commands, and Steward
mirrors them to the owner's ship for the owner's clients to list. The list is
every command declared in `+commands` of `desk/sur/harness-command.hoon`, the
runtime's (`+head-commands`) and then the owner's approval commands
(`+hand-commands`), in that order, built by
`desk/lib/harness-tlon-commands.hoon`. Each carries its declared help as its
description, its arguments as JSON for the client to complete, and a hint
made from them for a client that does not (`desk/lib/harness-command-json.hoon`).
An argument is `{type, help, optional}`, where `type` is `"line"`, `"word"`,
`"numb"`, `"ship"`, `{"tell": word}`, `{"fork": [type, ...]}` or
`{"cmd": [{name, description, args}, ...]}`. An argument whose values the
bot can list also carries `live: true`. The hint brackets an optional
argument and angle-brackets a required one, lists a choice's alternatives
between bars, and summarises a choice of more than four subcommands, such as
`/work`'s, by its help. `desk/tests/fixtures/commands/published.json` is the
whole list as Steward serves it.

A command is marked owner-only when every form of it is the owner's alone:
`/models`, `/compact`, `/new`, `/remember`, `/forget` and every approval
command. `/work` is not, since a DM partner keeps it under their own Workspace
permissions, nor are `/model`, `/memory`, `/zdr` and `/proactive`, whose bare
forms only read.

While the hand is enabled and Steward runs, it pokes Steward
`%steward-commands-action-1` `%project` with the whole list once per load, on
its `/boot` wake, and again on every hourly heartbeat. It keeps no record of
what it sent, and Steward ignores a list it already holds, so a Steward that
gains the commands module gets the list within an hour without a restart. It
never reads the list back from Steward. A Steward that predates the module
refuses the poke, as Steward does a list outside its limits; the refusal of the
load's poke is logged and reported once as `harness.adapter.rejected` with
hook `steward_commands`, and a heartbeat's is ignored. So a bot whose Tlon
predates the module reports one refusal per load until it is updated. A hand
enabled after its load sends the list at its next heartbeat, and one disabled
after sending it leaves the list in Steward.

### Models in Tlon Messenger

The hand gives this ship's Steward the bot's default model and the model
pinned in each of its conversations, and Steward mirrors them to the owner's
ship, where the owner's clients show them and can change one conversation's
model. This uses Steward's models module (`sur/steward/models.hoon`), which
the hand plays the harness of.

As for Scheduled Tasks, the hand watches Steward's `/v1/models/harness` feed
once Steward has acknowledged `%configure` for the hand's current owner, and
leaves it when the owner changes or is cleared. It publishes only while that
watch is acknowledged, so a ship that stopped being the owner here is sent
nothing more; what it was sent before stays with it, since Steward cannot be
told to forget an owner. A Steward that predates the module refuses the watch.
The refusal is logged and reported once per load as `harness.adapter.rejected`
with hook `steward_models`. While the hand is enabled, has an owner and the
feed is down, each hourly heartbeat, and each lease renewal, tells Steward the
owner again, and the feed is watched on that acknowledgement, so a Steward
that gains the module is found within an hour. A kicked feed is configured
again the same way. Until the bot's Steward has taken the owner, it refuses
the owner's command, and the owner's Steward answers the change
`unsupported`; once it has, and until the hand watches the feed, it answers
`harness-offline` itself.

While the hand is enabled, has an explicit owner, Steward runs, the feed is
acknowledged and the head is connected, the hand reads the head's
`/model-pins` and pokes Steward `%steward-models-action-1` `%project` with
the bot's entry. It does so when the feed is acknowledged, when the head's
watch is (after a reload the feed's acknowledgement does not come again),
when the head gives `%models`, when an event opens, adopts or rotates a
conversation, and at every heartbeat. Steward ignores an entry equal to the
one it holds, so the hand keeps no copy, and the projection's refusal is not
reported. A disabled hand sends nothing and leaves the last entry in Steward.

| Entry field | From |
| --- | --- |
| `default` | the head's default model: provider and model id as `/model` names them, Tlon Default as `basic` |
| `pinned` | each conversation the hand has whose session has a model of its own, by its address: `dm/~ship` for a DM, so the owner's DM is `dm/~owner`, `kind/~host/name` for a channel, `notes/~host/name` for a notebook, and a thread with its suffix |
| `partial` | whether any pinned conversation was left out |

A scheduled run's session belongs to no conversation and is not listed. An
entry stays within Steward's limits: a conversation whose provider, model or
address is outside them is left out, and over 256 pinned conversations the
owner's DM is kept first, then other DMs, then channels and notebooks, then
threads, each in address order. So the owner's DM is listed whenever it is
pinned to a model Steward can carry, even in a partial entry. A default
outside the limits sends nothing and is logged.

Steward relays a change the owner makes as a dispatch `[id requester edit]`
on the feed, and the hand answers each with one `%finalize`, its message cut
to Steward's 1,024 bytes:

1. The hand is disabled, or the head is not connected: `harness-offline`.
2. The requester is not the hand's owner: `refused`, with `/model`'s own
   text, "Only the owner can change this conversation's settings."
3. The address is not one the hand reads back as a conversation: `invalid`.
4. The conversation's session id is in the hand and the head has that
   session: the hand watches the head's `/model-edits/<id>` and pokes it
   `%harness-model` on `/steward/models/edit/<id>/<requester>`. The head
   evaluates the change as `/model <provider>/<model>` or `/model default`
   would be in that conversation. Success answers `ok` with no message;
   `/model`'s refusal answers `refused` with its text. A refused request or
   watch, or a dropped watch, answers `refused`, "The bot could not apply
   the change." The hand leaves the watch after the answer.
5. The owner's own DM with no session yet: the hand opens it and answers
   `refused`, "The bot is opening this conversation. Try again in a
   moment." It keeps nothing; a retry before the DM is ready opens nothing
   twice.
6. Any other conversation with no session, such as one given a new session
   id that has not started: `refused`, "This conversation has not started
   yet."

The owner can change any conversation the hand has this way, from wherever
the owner's client is, where a typed `/model` has to be sent in the
conversation itself. A relayed change records only the new settings: nothing
appears in the conversation, and a turn under way keeps its model until it
ends. The model name is not checked against the provider's model list, as
with a change from Settings. A typed `/model` that is still waiting, behind
a turn or on the provider's list, is applied when its turn comes, after a
change made from the app meanwhile.

#### The model catalog

The owner's clients also read, for one conversation, what it can be switched
to, so their model sheet lists only models the bot can use there. Steward
relays each read from the owner as a question `[id token requester
inquiry]`, its mark `%steward-models-question-1`, on a feed of its own,
`/v1/models/catalog/harness`. The hand watches it with the models feed, on
the same acknowledgement of `%configure`, and leaves it with that feed when
the owner changes. Each heartbeat tells Steward the owner again while either
feed is down. A refused catalog feed is reported once per load as
`harness.adapter.rejected` with hook `steward_model_catalog`.

The hand answers each question with one `%steward-models-reply-1` poke, `[id
token catalog]`, echoing the question's id and token. The token is the
watch's: the owner's Steward mints one for each watch it opens, and the bot's
Steward gives a reply only on the open watch with both that id and that
token, so an answer that comes after its reader left reaches no newer read
under the same id. The hand keys a read by its token, so a question with the
same id and a new token is a read of its own, while one whose token has a
read out already is dropped unanswered, so that read keeps its answer.
Otherwise:

1. The requester is not the hand's owner: `refused`, with `/model`'s text,
   "Only the owner can change this conversation's settings."
2. The hand is disabled, or the head is not connected: `unavailable`.
3. The address is not one the hand reads back as a conversation: `refused`,
   "This is not a conversation address."
4. Otherwise the hand looks the address up among its conversations, watches
   the head's `/model-catalogs/<token>` and pokes it `%harness-catalog`, its
   request id the token's text, on `/steward/models/read/<token>/<id>` with
   the conversation's session id, or none
   for an address it has no conversation for, whose read is the defaults'.
   The head's answer (see `hands.md`) goes to Steward, and its refusal as
   `refused` with the head's text. A refused request or watch, or a dropped
   watch, as when the head loads while a listing is out, answers `refused`,
   "The bot could not list its models." The hand leaves the watch after the
   answer.

What a read gives, by kind of bot:

| Bot | `providers` | A listing |
| --- | --- | --- |
| Tlon Default with only its included key | none | nothing to list |
| Tlon Default with a personal OpenRouter key | `openrouter` | OpenRouter's models, through that key |
| Own provider keys | each connected provider that can be listed | that provider's models, through its key; for OpenAI, its conversation models (see `hands.md`) |
| A device sign-in | the signed-in provider | its models, by the sign-in's own route |
| A custom endpoint | only the providers otherwise connected | a custom endpoint's models are never listed |

A bot with nothing to list answers `providers` with an empty list, and
whether zero data retention applies; a listing read for a provider it cannot
list is `refused` with `/models`'s text, such as "xai is not connected. Send
/models to see the connected providers."

`zdr` says whether zero data retention applies to the conversation. When it
does, only OpenRouter is offered, and its listing is filtered: the head also
reads OpenRouter's public list of endpoints that meet zero data retention,
with no credential, and keeps only the models it names. A model counts as
eligible when any of its endpoints is listed. If that read fails, the
listing fails; it never falls back to the unfiltered list. A listing keeps
the provider's order, and gives each model's name and, from OpenRouter, its
prompt and completion prices as OpenRouter writes them.

An answer stays within Steward's limits: at most eight providers of 1 to 64
bytes; at most 1,024 models, the first in the provider's order with the
conversation's current model kept, marked `partial` when some were cut; a
model whose id `/model` would not take is left out; a name is cut to 128
bytes, and a price with a string that is empty or over 32 bytes is dropped;
a message is cut to 1,024 bytes. A listing reads what one request to the
provider returns, as `/models` does, and is given up as timed out after
about 20 seconds, though a provider answer that arrives just after, before
the timer fires, is still taken; at most eight listings wait at once. A failed
listing is reported as `harness.models.catalog-failed`, with the provider and
the reason, as `/models` reports one.

## Testing

`tests-js/tlon-membership-conformance.mjs` uses two disposable ships to check
owner invitations and channel joining after a later reader-role grant, including
restricted channels and disabled-hand behavior. Supply `SHIP_URL`, `SHIP_COOKIE`,
`PEER_URL` and `PEER_COOKIE`. It makes no model calls, restores Tlon policy and
removes its fixture group. Pure membership tests live in
`desk/tests/harness-tlon-membership.hoon`.

`desk/tests/harness-tlon-automation.hoon` tests the Steward task mapping and
each edit's head actions or refusal;
`desk/tests-integration/harness-tlon-automation.hoon` runs the projection and
edit loop through the hand, with Steward and the head answered by the fixture.
`tests-js/tlon-automation-conformance.mjs` runs it end to end on two ships: the
owner trusts the bot through Steward and creates tasks with Messenger's HTTP
edit into a channel the bot has no conversation in; a one-time task posts
there, and a recurring task there keeps running after the owner's first
message in the channel.

`tests-js/tlon-actions-conformance.mjs` exercises the broad
tool with automatic replies disabled; `tests-js/tlon-denial-conformance.mjs`
checks approval requests from a DM on two real ships: a disabled hand opens
none; a DM from a ship without access opens one request and sends the owner one
card, whose buttons carry the request's id and token; a later message and a fresh
invitation in the same DM, within the denial limit, record no second denial and
open nothing more; nothing the peer sends starts a model turn or gets an
answer; and giving the peer access closes the request, accepts its pending
invitation, notes the acceptance and answers only what it sends afterward.
`tests-js/tlon-approval-channel-conformance.mjs` checks the same in a fresh
channel: a post that does not mention the bot opens nothing, a mention opens one
request and one card and is told once in the channel that the bot waits for its
owner, a thread reply within the limit opens nothing more and is told nothing, the
bot publishes no computing status for the peer, and leaving the channel leaves
the request open. Both print each card's A2UI entry on a `CARD`
line, to check with the app's validator.
`desk/tests-integration/harness-tlon-approvals.hoon` covers these rules on the
agent, with those a two-ship script cannot reach within the denial limit: a
later message joining the open request, the same ship in a second place, a
blocked ship, a channel with replies off, a ship with access whose text is not
admitted, a declined invitation, a channel the bot is not in, a channel the bot
leaves and joins again, catch-up across a channel policy change, the limit
itself and a rejected card. It also covers the reply that the bot waits: given
to a first mention and not to a second while the request is open, given in the
thread for a thread reply, given to no blocked ship, known bot or DM, its
wording when the card is rejected, and the request left open when the reply
is refused.
`tests-js/tlon-approval-commands-dm-conformance.mjs` and
`tests-js/tlon-approval-commands-channel-conformance.mjs` check the approval
commands on three ships, the bot and two others that take turns as its owner
and as the ship that asks: the owner's tap on Allow gives a DM request DM
access, accepts the invitation and answers the message the ship asked with,
once, without its writing again, and then its next message; the owner's
typed `/allow` gives a channel request that channel only, so the ship's
waiting mention, told once that the bot waits for its owner and not counted
as an answer, and its next one are answered there and it is not answered
in a DM; the owner's `/allow` posted in the channel
is an ordinary message, answered as any unknown slash text, and grants nothing; the owner's
`/reject` typed in the DM then leaves the ship unanswered with no request
open; a command from a ship with DM access that is not the owner changes
nothing and gets no reply; and no DM command text is in a model request.
The DM script also checks that the request's card and the owner's `/pending`
card give each button its result line, status and, on Block, red tone, with
the request's card's eyebrow a kicker and the `/pending` row a card of its
own; that the owner's `/pending` lists the open
request's id with a card, and the tap on Allow is made on that card; and, with the asking ship blocked natively, that
`/banned` lists it, `/unban` unblocks it and `/banned` then does not. The two run
apart, since the denial limit lets a ship ask once per five minutes.
`desk/tests/harness-tlon-approval.hoon` checks those hints and the kicker on
a DM, a channel and a group request's card, and the hints, the rows' cards
and the absence of a kicker and of dividers between rows on a `/pending`
card.
`desk/tests-integration/harness-tlon-approvals.hoon` covers each command on DM
and channel requests, `/ban`'s block, its refusal and a second refused tap, unknown, closed and
expired ids, an overdue request's id in a command caught up on reload, a button whose id was reused, by another ship or by the same
ship in another place, or extended, a command with no id
among one or several requests, a command in a DM thread, a command in
inline code, in a blockquote, beside a code block, and in inline code in a
heading or a list, a
command from a trusted ship that is not the owner, and a command in a channel,
the owner's included, handled as an ordinary message. It also covers the
message an allow answers: only the newest of several, in a DM and in a
channel, none when it was deleted or came before the request's cutoff, none
after a settings grant or a reject, no second answer on the catch-up
that follows the DM's acceptance, a turn that is addressed, so not one the
bot may leave unanswered, and an allow that waits while the conversation's
first route is set up. A shared set of hostile titles and names (a link, an
image after a line break, a mention, formatting, a table, a line separator,
a direction override and malformed UTF-8) is shown as text on one line in
each reply and card that names a channel, and an ordinary title as before. For the listings and unban it covers
`/pending` oldest first with ids and a card, with none open, without an
overdue request on a reload's catch-up, past its limits of four cards
and 25 lines, and with a host's hostile channel titles in its text and its
card; `/banned` with ships and with none; `/unban` confirmed once
`%chat` acknowledges it, its refusal, a second unban refused as not blocked,
a ship not blocked, no ship and text that is not one; the three from ships
that are not the owner; and the owner's `/pending` in a channel, an
ordinary message, as are its other approval commands there, `/revoke`
included. For `/revoke` it covers a ship's one grant taken back without a
place; a ship with several losing none and getting the list; a named place's
grant taken back alone, leaving the ship answered where it kept access; the
ship's work cancelled in that place only; a full queue in the owner's DM and
a full adapter queue not holding it back; a channel open to everyone; a ship
with access everywhere, one with no grant there or anywhere, and no ship or
place; the command from ships that are not the owner; and a revoked ship's
new request. For `/owner-listen` it covers the switch read and set, a
channel's state by its host without a choice, choices of off and on stored
and listed whoever hosts the channel, a channel turned on
while the switch is off, text outside its grammar, and the command from
ships that are not the owner, and a channel's heard `/owner-listen` getting
the pointer to the DM while an unheard one gets nothing and a quoted one is
admitted as a turn, and
`desk/tests-integration/harness-tlon-bot-author.hoon` a bot's channel
`/owner-listen` getting the pointer within the bot-to-bot run limit and none
past it; `desk/tests/harness-tlon-approval.hoon` covers
its grammar, each reply, and that a reply naming a nest holds no mention.
`tests-js/tlon-owner-listen-command-conformance.mjs` checks on the same three
ships that the owner's unmentioned post in a channel is not heard
after `/owner-listen all off` and is after `all on`, and that `<nest> off`
turns owner-listen off in that channel while another still hears it, and that
the owner's mentioned `/owner-listen all off` in the channel gets the pointer
there and nothing else before the answer to its next mention, changes
nothing and starts no turn.
`tests-js/tlon-approval-commands-revoke-conformance.mjs` checks
on the same three ships that the owner's `/revoke` in its DM takes a guest's
settings grant in the channel and is answered in the DM, without reaching
the model, and that the guest's next mention is not answered and opens a
request.
`tests-js/tlon-approval-commands-group-conformance.mjs` checks on the same
three ships that a guest's invitation to its group does not make the bot join
and sends the owner a card for the group, and that the owner's `/allow` makes
the bot join the group and its channel and stores no grant.
`desk/tests-integration/harness-tlon-group-approvals.hoon` covers group invite
requests on the agent: one card per group, whoever invites; an invitation from
the owner or a ship on the group invite list joining without one; one from a
ship allowed to DM the bot, or trusted, but not on that list asking, also when
it was pending at the upgrade that added the list; nothing joined or asked
while the bot is disabled; none for a
blocked ship or a comet; none for an invitation, listed or not, that the
ship no longer holds from its sender; `/allow` closing on the join's
acknowledgement and leaving the inviter and the group's members without
access and the group invite list as it was, and a refused join; `/reject` declining, and its refusal; an answer
while another is in flight; `/ban` taking back a DM grant and closing on the
decline's acknowledgement, a refused decline and a second ban declining again,
and declining every invitation of the ship's; expiry declining, and a refused
decline on expiry; and `/pending`.
`tests-js/tlon-place-grants-conformance.mjs` checks per-place grants between
two ships with a local stand-in provider: a peer granted one channel is answered
there and ignored in another channel and in DMs, a DM grant accepts the pending
invitation and is ignored in channels, a per-place grant does not make the bot
accept a group invitation, leaving a channel removes its grants, and a grant for
a reader of an open channel leaves its running turn answered. It restores
policy and defaults and deletes its fixture group.
`desk/tests-integration/harness-tlon-place-grants.hoon` covers the same rules on
the agent, with the per-place cutoffs.
`tests-js/tlon-completion-conformance.mjs` checks permissions, moderation, full
message reads, activity, clubs, Notes and granted Clay uploads on disposable test ships, restoring policy and storage settings afterward.
The upload cases need a running `%storage` agent; without one it runs the rest, reports them as not run and exits non-zero.
`tests-js/tlon-hooks-publishing-conformance.mjs` checks real hook compilation,
activation, reactions, schedules, compiler failures, publication without a login,
and removal. It uses unique fake-ship fixtures and removes their persistent hooks,
publications, notebook and group afterward.
`tests-js/tlon-groups-conformance.mjs` checks requester-admin creation, role
semantics, real two-ship invitation/join flows, and denied/authorized remote
administration. Set `SHIP_COOKIE`, `SHIP_URL`, `PEER_COOKIE`, and `PEER_URL` to
local fake test ships. It removes its unique groups and restores Tlon policy.

`desk/tests/harness-tlon.hoon` exercises the pure authority, scope and Story rules.
`tests-js/tlon-conformance.mjs` exercises real DMs, channel mentions, threads,
ACP activity, global session discovery, and revocation between two ships. Supply
`SHIP_COOKIE`, `PEER_COOKIE`, `PEER_URL`, and `TEST_NEST` (an existing peer-owned
test channel, in the form `chat/<peer-ship>/<channel-name>`; `just test` creates one
with `tests-js/lib/test-channel.mjs`). It temporarily grants the
peer ownership, uses the configured inference provider, and restores policy in
`finally`. Set `CONTROLLED_MODEL=1` to use a deterministic local provider and
restore the previous defaults afterward. Use disposable test ships: messages and
auditable sessions are retained.
Neither the test nor the adapter modifies the Groups desk's source code.

`tests-js/tlon-delivery-conformance.mjs` additionally needs `SHIP_PIER` for
real Gall suspension/revival. It checks offline completion, explicit retry,
uncertainty, ordered outbox draining, distinct IDs, whole-desk revival and an idle
hand with no timer. It requires `TEST_NEST`, and `SURFACE=channel` selects
channels. Supplying
`CHANNEL_HOST_PIER` also temporarily suspends the channel host to test a lost
confirmation and recovery from native publication evidence. Every suspended
agent is revived in cleanup; fixture messages and receipts remain.

`tests-js/tlon-presence-conformance.mjs` uses the same two-ship cookie variables
(no channel needed) and a controlled local provider. It checks a real DM's
provider failure, explicit adoption of changed defaults, thinking/tool presence
on the peer, renewal during long inference, cancellation, and resumed delivery.
It checks that the sentence beside a tool call is the row's text while the tool
runs and while the next response is pending, that the next turn opens with
“Thinking...”, and that only final answers are posted.
It restores the test ship's
defaults and social policy. Do not run it concurrently with another test changing
those settings or with a desk compilation.

`tests-js/tlon-profile-conformance.mjs` needs only `SHIP_URL` and `SHIP_COOKIE`.
On a disposable ship it checks direct Contacts edits, acknowledged ACP writes,
validation, clearing, and preservation of unrelated fields and policy. It restores
the touched profile fields in `finally`; test identity changes may already have
been published to peers. The React tests cover external refresh and draft safety.

`tests-js/tlon-tools-conformance.mjs` uses a local provider and the same two-ship
variables plus an existing `TEST_NEST`. It checks unbound-call denial, bounded
history, real DM/channel reaction state, owner scheduling from a DM and a channel
mention with delivery to that conversation, transcript isolation,
recursive-schedule denial, mid-flight source revocation, and that trusted and
allowed ships are not offered scheduling and have forged calls refused. It restores defaults
and policy and cancels fixture schedules; messages and their receipts remain.
`desk/tests/harness-cron.hoon` covers the pure calendar, in UTC and at fixed
offsets, and the strict parser.

`tests-js/tlon-shared-channel-conformance.mjs` runs on three ships: `~zod` is the
bot, the peer (`PEER_URL`, `PEER_COOKIE`) its owner and a guest (`GUEST_URL`,
`GUEST_COOKIE`) a trusted ship, both members of `TEST_NEST`. With a local provider
it checks that the owner and the guest share one channel session while a thread has
its own, that each turn's input names its speaker, that each turn is offered only
its speaker's tools in either order and a guest's forged call is refused, and that
changing or revoking the guest's grants keeps the channel session and its history.
It restores defaults and policy; messages remain.

`tests-js/tlon-owner-channel-conformance.mjs` runs on the same three ships, with the
guest an allowed ship and `TEST_NEST` hosted by the owner. It checks that the owner
is answered there without a mention and the guest is not, that a quoted `/stop`
does not stop a running turn and reaches the model as the owner's words, that a
burst of unmentioned owner lines does not delay a DM from the guest and lines that
found no room are never answered, that an unmentioned remark answered `NO_REPLY` is
finished with no publication and no post while the same answer to a mention is posted, and only the
unmentioned turn is told it may stay quiet, outside the system message, which both
turns share, that a provider error on an unmentioned
remark fails with no publication and no post and is kept in the run report while the same error on
a mention is withheld from the channel and reported to the owner in one DM, and a
second within the window sends none, that a sentence beside a tool call on an unmentioned remark
shows as the bot's status and clears with nothing posted, whether the turn then
answers `NO_REPLY` or fails, that both turns' system message asks for that
sentence and the conversation's saved instructions do not, and that
`harness/tlon/channel/configure` with a
`mentions` rule changes only that channel, after which the owner is still
heard without a mention and the guest is still answered, and that choosing off
for the channel or turning the switch off makes the owner need a mention there while a
mention and the owner's DM are still answered. It restores defaults and policy; messages remain.

`tests-js/tlon-deferred-queue-conformance.mjs` runs on the same three ships:
with the model held, the guest sends 12 mentions in `TEST_NEST` so the head's
8-input per-conversation queue fills and overflows into `deferred`; while
`TEST_NEST` is still held, the owner sends a DM and a mention in a second
channel (both answered without waiting) and the guest sends 2 more mentions in
`TEST_NEST`; after releasing the model, all 14 mentions are answered once each
in posted order and `catchingUp` returns to `false`. It restores defaults and
policy; messages remain.

`tests-js/tlon-owner-settings-conformance.mjs` checks on two ships that the
peer, while it owns the bot, saves a memory and changes the model in its DM,
and that once the bot's own ship owns it and the peer has only a DM grant, the
peer's `/remember`, `/forget` and `/model` there get the owner-only reply and
change nothing, and a `memory` tool save in the peer's turn is refused and
stores nothing. `desk/tests-integration/harness-hand.hoon` covers each
settings command and the `memory` tool's save and forget through the head, in
a DM and in a channel, for the owner and for anyone else, for a subagent,
for a guest who speaks during the owner's turn, for the owner's scheduled
run, and for a retried turn, a retried subagent and a local prompt in a Tlon
conversation.
