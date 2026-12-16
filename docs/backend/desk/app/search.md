# `%search`

This ship-local agent indexes posts, replies, direct messages, group DMs and Notes from the installed producers. The app searches synchronized Bucket manifests separately for file and folder names. File bytes never enter this index.

## Interface

- Local pokes use `%search-action-1`. Producers send `%touch` with flattened entries and `%erase` with stable targets. An edit replaces the old postings. Erasing a parent removes its replies.
- `%rebuild` takes a set of sources. It purges their postings and asks each running owner to resubmit its current entries. `%wipe` drops one source and invalidates its queued work. `%reset` clears all content and queued work.
- There are no search watches. The app reads `/v1/status` for document count, term count, pending work (including outstanding rebuilds) and last indexing time.
- The main scry is `/v1/matches/{source}/{scope}/{who}/{since}/{skip}/{count}/{query}`. Pass `all` for each unset filter. Source is `channels`, `chat` or `notes`. Scope is a knot-encoded group flag or channel nest. DMs are excluded from scoped queries. Author and inclusive lower time bound are `@p` and `@da`. Query text is knot-encoded. The short forms are `/v1/hits/{skip}/{count}/{query}` and `/v1/hits/source/{source}/{skip}/{count}/{query}`.
- A page contains at most 100 hits. The agent stops counting after one additional visible result. Compare `skip + hits.length` to `total` to decide whether to request another page. The count is a lower bound.

## Matching

The index scores each distinct query term once per document. For one term, an exact token outranks a substring, which outranks a fuzzy match. Title and repetition weights apply within each range. The client also ranks merged hits by title, phrase and token coverage.

The normal fuzzy cutoff is 60% of the query's three-byte slices. For alphabetic ASCII queries of 5–11 letters, a candidate sharing at least one slice can also qualify by a single insertion, deletion, substitution or adjacent swap. For five or six letters, the index looks up adjacent swaps directly because a central swap can destroy every shared slice. Other edits without a shared slice can still miss. The expansion stays capped at 32 terms per token. Existing postings work without a rebuild.

## Lifecycle and visibility

On first install or unreadable state, a timer requests a rebuild. The agent saves the derived index, queued jobs and generation counters. It indexes up to 64 jobs per wake and skips jobs that precede their source's latest purge. A refused rebuild is retried after 30 seconds. Collecting each producer's snapshot and sorting candidates still scale with the size of the history and match set.

Search reports crashes, unreadable saved state, failed timer wakes and refused rebuilds to `%logs`. A failed timer retries on the same wire after 5 seconds. Each producer also reports rejected search submissions to `%logs`.

Each result is resolved against the owning agent's `/v1/search-entry` noun gate with the target and requested scope. A page request obtains the gate once per source and discards it when the request ends. The owner checks current visibility and returns the live entry or nothing. The index never authorizes access. Relevance can lag during indexing. The app also checks its local membership directory before displaying any result. The local cache can lag a remote permission change until sync.

The client checks the groups desk version before querying the agent. Older or unknown versions search only synchronized device content.
