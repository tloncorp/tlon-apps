# %stretches

`%stretches` keeps a group's activity as **stretches**: a burst of talk in one
channel, or one thread, that closes once fifteen minutes pass without a post.
It runs on the user's own ship, so stretches close on time whether or not an
app is open, and are kept for good, the same for every device.

The app shows every stretch on a group's Activity screen and the busy ones as
lines in the group's main chat. Thresholds for "busy" live in the app, so they
can change without a desk release.

## Where the data comes from

`%stretches` watches `%activity` on `/v6` (same ship only) and reads every
`%add` update. Of those, it uses `%post` and `%reply` events: each carries the
message key, channel, group, content and a `mention` flag. `%channels` sets the
flag with `was-mentioned` (`lib/channel-utils.hoon`), which covers `@you`,
`@all` and roles we hold. `%channels` never adds an event for our own posts
(it marks the channel read instead) or for blocked ships, so stretches count
other people only.

`%stretches` never writes to `%activity`. Unread counts, badges,
notifications and the global Activity feed are untouched.

## Grouping

- A **stream** is a channel, or a thread in one (`[channel parent]`).
- A post joins its stream's open stretch if it is within fifteen minutes of
  it; otherwise the open stretch is closed first and a new one starts.
- A post with `mention=&` becomes a `%mention` item of its own and leaves the
  open stretch alone.
- A stretch records its first and last message keys, the count, its authors
  (distinct, most recent first), its first and last times, and the last
  post's content as a preview.

## State

```
open=(map stream stretch)        ::  stretches still inside fifteen minutes
feeds=(map flag items)           ::  per group, ((mop @da item) lte)
seen=@da                         ::  newest %activity event handled
next=(unit @da)                  ::  when the close timer is set for
filling=?                        ::  backfill still running
before=@da                       ::  the backfill reads events before this
reverse=(map stream stretch)     ::  backfill: each stream's oldest edge
heads=(map stream stretch)       ::  backfill: each stream's newest stretch
```

A closed stretch is filed under the time it closed, `end + 15m`; a mention
under the time it was sent. Two items with the same time are filed a
nanosecond apart.

## Lifecycle

**Closing.** One behn timer on `/close`, set for the soonest close among
open stretches. When it fires, every stretch due is filed and the timer is set
for the next. A late wake (the ship was off) files a stretch under when it
closed, not when we woke.

**Install.** `on-init` watches `%activity` and sets `/backfill` for now. Each
backfill step reads 500 events older than `before` from `%activity`'s
`/v6/all/<count>/<start>` scry, newest first, and groups them backwards: each
stream's stretch grows at its oldest edge. A stream's newest stretch waits in
`heads`; older ones are filed as soon as they close. When a step reads fewer
than 500 events the backfill ends: each head joins the live stretch in its
stream if it ended within fifteen minutes of it, stays open if fifteen minutes
have not passed, and is filed otherwise. Then `%ready` goes out.

**Kicks.** A `%kick` or a nacked watch sets `/resubscribe` thirty seconds
out. On that wake we watch again, then read the events `%activity` added since
`seen` and handle them in order. `seen` makes sure no event is counted twice.

## Surface

All local: the watch asserts `src.bowl` is us.

| | Path | Mark | Gives |
|---|---|---|---|
| Watch | `/v1` | `stretches-update-1` | `[%open at stretch]` when a stretch grows, `[%close at item]` when one is filed, `[%ready ~]` when the backfill ends |
| Scry | `/x/v1/feed/<host>/<name>/<count>/<before>` | `stretches-items-1` | The newest `count` items filed before `before`, newest first |
| Scry | `/x/v1/range/<host>/<name>/<from>/<to>` | `stretches-items-1` | Items filed from `from` to `to`, oldest first |
| Scry | `/x/v1/open/<host>/<name>` | `stretches-items-1` | The group's open stretches, each at when it will close |

`stretches-items-1` is a list of `[@da item]`. In JSON, times are `scot %da`
strings; message keys use `%activity`'s shape (`{id: "~ship/170...", time}`).

Types are in `sur/stretches.hoon` under `v1`.

## Choices

- **Others only.** Our own posts never reach `%activity`, so they are not
  counted. A conversation we take part in splits where the others pause.
- **Deletions.** `%activity`'s delete update does not say which post went, so a
  stretch keeps counting a deleted post. A stretch is a record of what happened.
- **Edits.** `%activity` is not told about post edits; `preview` keeps the text
  as first posted.
- **Retention.** Items are kept for good. One item per stretch is small next to
  the posts themselves.

## Tests

`desk/tests/app/stretches.hoon`: posts a minute apart join; a quiet gap files
the stretch; a thread is its own stream; a mention is its own item; the timer
closes what is due and re-arms; a late wake keeps the close time; the backfill
groups history and joins the live stretch; after a kick we catch up once.
