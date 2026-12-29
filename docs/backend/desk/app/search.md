# `%search`

This ship-local agent indexes posts, replies, direct messages, group DMs and Notes from the installed producers. The app searches synchronized Bucket manifests separately for file and folder names. File bytes never enter this index.

## Interface

- Local pokes use `%search-action-1`. Producers send `%touch` with flattened entries and `%erase` with stable targets. An edit replaces the old postings. Erasing a parent removes its replies.
- `%rebuild` takes a set of sources. It purges their postings, seeds per-container backfill cursors from each running owner's `/v1/search-backfill` noun scry and drains them in newest-first batches. `%wipe` drops one source and invalidates its queued and backfill work. `%reset` clears all content, queued work and backfill cursors.
- There are no search watches. The app reads `/v1/status` for document count, term count, pending work (including queued jobs and active or paused backfill cursors) and last indexing time.
- The main scry is `/v1/matches/{source}/{scope}/{who}/{since}/{skip}/{count}/{query}`. Pass `all` for each unset filter. Source is `channels`, `chat` or `notes`. Scope is a knot-encoded group flag, channel nest, DM peer (`@p`) or group DM ID (`@uv`). A chat scope matches messages and replies in that conversation regardless of sender. Author and inclusive lower time bound are `@p` and `@da`. Query text is knot-encoded. The short forms are `/v1/hits/{skip}/{count}/{query}` and `/v1/hits/source/{source}/{skip}/{count}/{query}`.
- A page contains at most 100 hits. The agent stops counting after one additional visible result. Compare `skip + hits.length` to `total` to decide whether to request another page. The count is a lower bound.

## Matching

The index scores each distinct query term once per document. For one term, an exact token outranks a substring, which outranks a fuzzy match. Title and repetition weights apply within each range. The client also ranks merged hits by title, phrase and token coverage.

The normal fuzzy cutoff is 60% of the query's three-byte slices. For alphabetic ASCII queries of 5–11 letters, a candidate sharing at least one slice can also qualify by a single insertion, deletion, substitution or adjacent swap. For five or six letters, the index looks up adjacent swaps directly because a central swap can destroy every shared slice. Other edits without a shared slice can still miss. The expansion stays capped at 32 terms per token. Existing postings work without a rebuild.

## Lifecycle and visibility

On first install or unreadable state, a timer requests a rebuild. The agent saves the derived index, queued jobs, generation counters and backfill cursors. Each wake drains up to 64 queued live jobs first (skipping jobs that precede their source's latest purge), or otherwise indexes up to 64 entries (including replies) from the newest backfill cursor across `%channels`, `%chat` and `%notes`. If a producer is temporarily unavailable during backfill, its cursor is deferred and retried on `/resume` every 30 seconds until the producer is running again.

Search reports crashes, unreadable saved state and failed timer wakes to `%logs`. A failed timer retries on the same wire after 5 seconds. Each producer also reports rejected search submissions to `%logs`.

Each result is resolved against the owning agent's `/v1/search-entry` noun gate with the target and requested scope. For DMs and group DMs, `%search` checks the conversation ID on the target before calling the `%chat` gate with `%all`. A page request obtains the gate once per source and discards it when the request ends. The owner checks current visibility and returns the live entry or nothing. The index never authorizes access. Relevance can lag during indexing. The app also checks its local membership directory before displaying any result. The local cache can lag a remote permission change until sync.

The client checks the groups desk version before querying the agent. Older or unknown versions search only synchronized device content.
