# `%search`

This ship-local agent indexes posts, replies, direct messages, group DMs and Notes from the installed producers. The app searches synchronized Bucket manifests separately for file and folder names. File bytes never enter this index.

## Interface

- Local pokes use `%search-action-1`. Producers send `%touch` with flattened entries and `%erase` with stable targets. An edit immediately invalidates the old document when its queued job runs. Erasing a parent removes its replies.
- `%rebuild` takes a set of sources. It removes their documents from search, seeds per-container backfill cursors from each running owner's `/v1/search-backfill` noun scry and drains them in newest-first batches. `%wipe` drops one source and invalidates its queued and backfill work. `%reset` clears all content, queued work and backfill cursors.
- There are no search watches. The app reads `/v1/status` for document count, term count, pending work (including queued jobs, active or paused backfill cursors and producers awaiting their first cursor) and last indexing time.
- The main scry is `/v1/matches/{source}/{scope}/{who}/{since}/{skip}/{count}/{query}`. Pass `all` for each unset filter. Source is `channels`, `chat` or `notes`. Scope is a knot-encoded group flag or channel nest. DMs are excluded from scoped queries. Author and inclusive lower time bound are `@p` and `@da`. Query text is knot-encoded. The short forms are `/v1/hits/{skip}/{count}/{query}` and `/v1/hits/source/{source}/{skip}/{count}/{query}`.
- A page contains at most 100 hits. The agent stops counting after one additional visible result. Compare `skip + hits.length` to `total` to decide whether to request another page. The count is a lower bound.

## Matching

The index scores each distinct query term once per document. For one term, an exact token outranks a substring, which outranks a fuzzy match. Title and repetition weights apply within each range. When scores and timestamps tie, the index preserves the original target digest order across upgrades and edits. The client also ranks merged hits by title, phrase and token coverage.

The normal fuzzy cutoff is 60% of the query's three-byte slices. For alphabetic ASCII queries of 5–11 letters, a candidate sharing at least one slice can also qualify by a single insertion, deletion, substitution or adjacent swap. For five or six letters, the index looks up adjacent swaps directly because a central swap can destroy every shared slice. Other edits without a shared slice can still miss. The expansion stays capped at 32 terms per token. Existing postings work without a rebuild.

## Lifecycle and visibility

On first install or unreadable state, a timer requests a rebuild. The agent saves the derived index, queued jobs, generation counters, backfill cursors and timer flags.

- New posts, edits and removals request an immediate `/drain` wake. Each wake applies up to 64 queued jobs and skips work that predates a source purge.
- History has a separate `/backfill` timer. It waits one second between batches and yields to queued changes. A batch reads up to eight entries including replies, choosing the newest remaining cursor across channels, chats and notebooks. When several containers remain and the newest one hasn't been visited yet, it reads four entries and compares the cursors again before spending the other four. This prioritizes recent conversations without scanning all of a busy channel first.
- If a producer is temporarily unavailable, a single `/resume` timer checks again after 30 seconds. This also covers a producer that was offline when the agent first asked for its cursors. Paused work alone leaves the history timer idle.

### Storage and upgrades

State 2 gives each new document a small integer ID. A word's posting records that ID and its existing ranking weight. The target digest still identifies the message for edits and reply deletion. The document record holds just the target, author, time and group. Display text comes from the owner.

- On upgrade from state 0, the agent reuses the word and trigram maps, reply links, document records and reverse word sets in place. Loading preserves queued jobs, epochs and unfinished history cursors. It neither enumerates documents nor requests content from producers.
- Each background wake starts at most 32 old rows and processes at most 256 word references. The agent moves each stored weight to the new ID. It saves the remaining keys of one partial row across wakes and restarts. Both IDs contribute to one result, with at most one score per distinct query word. Deleted rows lose visibility immediately, even midway through conversion.
- Two experimental state 1 layouts used different saved types. The packed variant unpacks one document's reverse key list at a time. The integer variant keeps its existing IDs, next ID, deletion count and producer state. An interrupted cleanup restarts with a bounded cursor. An earlier rebuild that already discarded documents still needs to finish its missing history.
- Edits and deletes retire IDs. Search skips retired IDs and excludes dead words before applying the fuzzy limit. After conversion, cleanup starts at 256 retired IDs if they exceed one fifth of the live count. It spends at most 256 steps per background wake, counting both word changes and posting checks. Its two saved keys let it stop inside a common word without collecting the whole vocabulary. Edits during cleanup count toward the next pass.

`/v1/status` counts both converted and legacy documents. Its term count includes words awaiting cleanup. Conversion and cleanup leave the pending content count and last indexing time unchanged.

### Visibility and diagnostics

Search reports crashes, unreadable saved state and failed timer wakes to `%logs`. A failed timer retries on the same wire after 5 seconds. Each producer also reports rejected search submissions to `%logs`.

Each result is resolved against the owning agent's `/v1/search-entry` noun gate with the target and requested scope. A page request obtains the gate once per source and discards it when the request ends. The owner checks current visibility and returns the live entry or nothing. The index never authorizes access. Relevance can lag during indexing. The app also checks its local membership directory before displaying any result. The local cache can lag a remote permission change until sync.

The client checks the groups desk version before querying the agent. Older or unknown versions search only synchronized device content.
