# Owner proactivity preview

The preview is a silent review of the owner's DM with the bot. Once an hour
the head builds one packet of evidence, makes one model call with no tools,
and records the decision: at most one message the bot would have sent, and
the items it wants to look at again later. The owner reads the decisions with
`/proactive`. Nothing is ever sent: no path of the preview creates a
publication, and a selected message is never treated as delivered.

## Commands

All three are accepted only from the owner, in their private conversation:
their Tlon DM with the bot or one of its threads (see
[who sees a fact](context-and-memory.md#who-sees-a-fact)). Anyone else, and
the owner in a channel, gets a refusal and nothing changes.

| Command | Effect |
| --- | --- |
| `/proactive` | Shows whether preview is on, the time zone, whether reviewer wording is installed (with its hash), the counts, the number of holds and the five newest decisions with their proposed text, timing and reason. It also says that the review sees channel posts only in channels and group DMs the bot has joined. |
| `/proactive on` | Turns preview on. The first check is an hour later. It needs the owner's time zone; without one the reply asks the owner to say where they are in the DM, which the bot saves with its `set_timezone` tool, and preview stays off. |
| `/proactive off` | Turns preview off and clears the stored decisions, the holds, the last reviewed hash, a request in flight and the waiting list. |

Preview is off by default. Its time zone is the owner timezone the head
keeps for `current_time` and schedules (see [capabilities](capabilities.md)):
set from the zone Messenger reports at setup, the owner's `set_timezone` tool,
ACP or hosting, with its daylight-saving rules.

`/forget` of any fact clears the decisions, the holds and the last reviewed
hash, so no decision built on the forgotten fact stays readable. A change of
owner clears the old owner's preview: its decisions, holds, waiting list and
request in flight. The new owner starts with preview off. The reviewer
wording, the counts and the task origins stay, since they belong to the ship
and its tasks.

## Reviewer wording

The reviewer's wording is everything the model sees besides the packet,
including the reply format below. It is ship configuration, stored beside the
default-instructions layers but never composed into a conversation, and
readers of `%harness-prompts-1` do not see it. A same-ship agent sets it with
the `%harness-action` poke `[%proactive-wording body]`; empty text removes it.
A text over 65,536 bytes is refused with a nack. With no wording installed no
review runs, and `/proactive` says so. Each decision records the hash of the
wording it was made with, so changed wording needs no desk release and shows
in later decisions.

## Task origin

When a task is created for an owner message in their private conversation,
through the chat's workspace tool or `/work task-new`, the head records that
message's input ID, time and its first 300 bytes with the task, whether or not
preview is on. Any creation or deletion under a task ID first removes the
record kept for that ID, so a task created again under a reused ID has no
origin unless its own creating message gives it one. Tasks created before
this record existed, or from anywhere else, have no origin and stay out of
the packet.

## Waiting list

Harness cannot read the owner's own notifications, so the Tlon hand notes, as
Activity brings them, posts that may be waiting on the owner. Activity carries
every post and reply in the channels and group DMs the bot's ship has joined.
While preview is on, a post from another ship is noted when it names the
owner's ship or replies to a post the owner wrote, in a channel the owner can
read now or a group DM the owner is in. The note is only where the post is:
its place, its thread, its ID, when it was noted and whether it is a mention
or a reply. It holds no text. Role and everyone mentions, the bot's own
mentions and places the bot has not joined are not noted.

The hand sends each note to the head with the `%harness-action` poke
`[%proactive-note note]`, and asks the head whether preview is on with the
scry `/x/proactive-owner`. The head keeps a note only while preview is on for
that owner, at most 50, newest first, for seven days. A note comes off when
the owner next posts in the same thread, or in the same place for a
top-level post, and `/proactive off` or a change of owner empties the list.

When a packet is built, the head reads each noted post's current text through
the hand's scry `/x/proactive-post/<jammed note>`. The hand answers only while
the owner can still read that channel, or is still in that group DM, and the
post is not deleted; the head then leaves the post out of the packet and drops
its note.

## Source

`lib/harness-proactivity.hoon` holds the commands, the packet, the skip rule
and the decision checks; `sur/harness-proactivity.hoon` the state and the
shapes the Tlon hand sends. The head keeps the state in `proactivity` and
answers `/proactive` in `+admit`.
