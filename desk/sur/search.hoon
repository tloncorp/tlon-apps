::  search: shared types for the global full-text index
::
::    %search keeps one inverted index over content owned by other agents
::    in this desk. producing agents (%channels, %chat, %notes) never hand
::    over their own data structures — they submit flat $entry records and
::    identify content with a $target built only from stable identity
::    fields. that keeps the index decoupled from the heavily-versioned
::    content types those agents pass over the network.
::
|%
::  $source: the agent that owns a document
::
+$  source  ?(%channels %chat %notes)
::  identity fields, structurally identical to their owners' types
::
::    they are restated here rather than imported so a kelvin bump in
::    $nest:channels or $whom:chat can't force an index migration. the
::    owners' types nest under these, so producers pass theirs directly.
::
+$  nest  [kind=@tas host=ship name=@tas]
+$  whom  $%([%ship p=ship] [%club p=@uvH])
+$  book  [=ship name=@tas]
+$  mid   [=ship =time]
::  $target: a pointer to one indexed document
::
::    .reply is the reply's own id when the document is a reply; the
::    post/message id stays in the parent field so a client can route to
::    the thread either way.
::
+$  target
  $%  [%channel =nest post=@da reply=(unit @da)]
      [%chat =whom id=mid reply=(unit mid)]
      [%note =book id=@ud]
  ==
::  $tid: target digest, the index's stable target key
::
+$  tid  @uvH
::  $did: monotonic integer document id used in postings and docs
::
+$  did  @ud
::  $key: a normalized search term
::
+$  key  @t
::  $gram: a three-character slice of a $key
::
+$  gram  @t
::  $rank: a term's weight within one document
::
+$  rank  @ud
::  $meta: minimal document metadata retained by the index
::
::    title, context and excerpt are resolved live from the owning agent
::    on query, so the index only keeps fields needed for pre-filtering
::    and ranking.
::
+$  meta
  $:  =target
      author=(unit ship)
      time=@da
      group=(unit [p=ship q=term])
  ==
::  $doc: a resolved document returned in search results
::
+$  doc
  $:  =target
      title=@t
      context=@t
      snippet=@t
      author=(unit ship)
      time=@da
      group=(unit [p=ship q=term])
  ==
::  $entry: an indexing submission from a producing agent
::
::    .title is the document's own headline — a note's or diary post's
::    title, empty for a chat message — and is indexed at high weight.
::    .context is the container it lives in (channel, notebook, dm) and is
::    kept for display only: indexing it would make every message in a
::    channel called "design" a strong match for "design".
::
::    .text is the flattened body. producers flatten their own content so
::    %search never learns their content formats.
::
+$  entry
  $:  =target
      title=@t
      context=@t
      text=@t
      author=(unit ship)
      time=@da
      group=(unit [p=ship q=term])
  ==
::  $postings: documents containing a term, and that term's weight in each
::
+$  postings  (map did rank)
::  $index: the inverted index
::
::    .next    next integer document id to allocate
::    .dead    tombstones accumulated since the last compaction sweep
::    .terms   term -> documents containing it
::    .grams   trigram -> terms containing it, for fuzzy and prefix matching
::    .docs    live document id -> minimal metadata for filtering/ranking
::    .by-tid  target digest -> live document id
::    .kids    post/message -> its replies, which are documents in their own
::             right; deleting the parent has to take them with it, or a
::             delete leaves results pointing at nothing
::
+$  index
  $:  next=did
      live=@ud
      dead=@ud
      terms=(map key postings)
      grams=(jug gram key)
      docs=(map did meta)
      by-tid=(map tid did)
      kids=(jug tid tid)
  ==
::  $job: one queued unit of deferred index work
::
+$  job
  $%  [%touch =entry]
      [%erase =target]
  ==
::  $action: inbound poke protocol
::
::    %touch and %erase are the hot path and do no work beyond queueing.
::    %rebuild asks producers to resubmit everything they own; %wipe drops
::    one source's documents; %reset empties the index.
::
+$  action
  $%  [%touch entries=(list entry)]
      [%erase targets=(list target)]
      [%rebuild sources=(set source)]
      [%wipe =source]
      [%reset ~]
  ==
::  $match: an unresolved hit returned by +seek before live resolution
::
+$  match  [=meta score=@ud]
::  $sweep-cursor: resumable position for incremental tombstone compaction
::
+$  sweep-cursor
  $:  term=(unit key)
      post=(unit did)
  ==
::  $hit: a scored result
::
+$  hit  [=doc score=@ud]
::  $result: a page of results
::
+$  result
  $:  query=@t
      hits=(list hit)
      total=@ud
      skip=@ud
  ==
::  $scope: parsed query scope for pre-filtering hits in %search
::
+$  scope
  $%  [%all ~]
      [%group group=[p=ship q=term]]
      [%channel =nest]
      [%note =book]
      [%bad ~]
  ==
::  $perm: group read check delegated to %search so it can be cached across hits
::
+$  perm
  $%  [%can-read group=[ship term] nest=[term ship term]]
      [%synced group=[ship term]]
  ==
::  $resolved: a visible candidate from a producer's search-entry gate.
::  .load is a lazy trap so skipped hits do not flatten their body.
::
+$  resolved
  $:  perm=(unit perm)
      load=(trap entry)
  ==
::  $resolver: curried on parsed scope so producers check it directly
::
+$  resolver  $-(scope $-(target (unit resolved)))
::  $cursor: producer-specific position within one container during backfill
::
+$  cursor
  $%  [%channel =nest before=(unit @da) reply=(unit @da)]
      [%chat =whom before=(unit @da) reply=(unit @da)]
      [%note =book before=(unit [at=@da id=@ud])]
  ==
::  $frontier: one container's next backfill step, prioritized by .recent
::
+$  frontier
  $:  recent=@da
      =cursor
  ==
::  $batch: one bounded backfill slice from a producer
::
+$  batch
  $:  entries=(list entry)
      next=(unit frontier)
  ==
::  $backfill: producer backfill scry interface
::
::    .seeds is lazy so only %rebuild scans containers for newest timestamps.
::    .step returns up to .limit entries (including replies) older than
::    .cursor plus the next frontier if older items remain.
::
+$  backfill
  $:  seeds=(trap (list frontier))
      step=$-([=cursor limit=@ud] batch)
  ==
::  $status: index health, for clients and debugging
::
+$  status
  $:  docs=@ud
      keys=@ud
      pending=@ud
      last-indexed=@da
  ==
::
++  v1  .
--
