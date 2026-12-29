::  search: global full-text index over this ship's content
::
::    %search owns one inverted index covering %channels, %chat and %notes.
::    producing agents don't index anything themselves; when their content
::    changes they submit a flat $entry naming the change and %search does
::    the tokenizing and index work later, on its own timer.
::
::    that deferral is the point. indexing a message costs far more than
::    writing it, and a chat event should not pay for it. +poke therefore
::    does nothing but push onto .queue and arm a behn wake, so the work
::    lands in a separate arvo event and the producing agent's event stays
::    as cheap as it was before. +drain then handles a bounded batch per
::    wake, re-arming while the queue is non-empty, so a large backfill is
::    spread across many small events instead of one enormous one.
::
::    hits are resolved through the owning agent before returning any
::    text, so a leave, hide or deletion wins even during a rebuild.
::
/-  se=search
/+  sl=search, search-json
/+  default-agent, verb, dbug, logs
|%
+$  card  card:agent:gall
::
+$  state-1
  $:  %1
      =index:v1:se
      queue=(qeu [epoch=@ud =job:v1:se])
      epochs=(map source:v1:se @ud)
      frontiers=(list frontier:v1:se)
      paused=(list frontier:v1:se)
      unseeded=(set source:v1:se)
      sweep=(unit sweep-cursor:v1:se)
      ::  .pending tracks queue depth; $qeu has no size arm and counting
      ::  it per submission would be the one expensive thing on the hot path
      ::
      pending=@ud
      armed=_|
      resume-armed=_|
      last-indexed=@da
  ==
+$  versioned-state  $%(state-1)
--
=|  state-1
=*  state  -
%-  agent:dbug
%^  verb  |  %warn
^-  agent:gall
=<
  |_  =bowl:gall
  +*  this  .
      def   ~(. (default-agent this %.n) bowl)
      cor   ~(. +> [bowl ~])
  ++  on-init
    ^-  (quip card _this)
    =^  cards  state  abet:init:cor
    [cards this]
  ++  on-save  !>(state)
  ++  on-load
    |=  ole=vase
    ^-  (quip card _this)
    =/  attempt  (mule |.(!<(versioned-state ole)))
    ?:  ?=(%& -.attempt)
      [~ this(state p.attempt)]
    ::  an old index version is entirely derived data: drop it cleanly
    ::  and rebuild the slim index from producing agents
    ::
    ?:  &(?=(^ q.ole) =(%0 -.q.ole))
      =^  cards  state  abet:init:cor
      [cards this]
    ::  an unreadable index is not worth a migration: it is entirely
    ::  derived data, so drop it and rebuild from the producing agents
    ::
    =/  report
      (fail:log:cor %warn ~['unreadable search state, rebuilding index'] p.attempt ~)
    =^  cards  state  abet:init:cor
    [[report cards] this]
  ++  on-poke
    |=  [=mark =vase]
    ^-  (quip card _this)
    =^  cards  state  abet:(poke:cor mark vase)
    [cards this]
  ++  on-watch  |=(=path (on-watch:def path))
  ++  on-leave  |=(path `this)
  ++  on-peek   peek:cor
  ++  on-agent
    |=  [=wire =sign:agent:gall]
    ^-  (quip card _this)
    =^  cards  state  abet:(agent:cor wire sign)
    [cards this]
  ++  on-arvo
    |=  [=wire sign=sign-arvo]
    ^-  (quip card _this)
    ?.  ?=([%behn %wake *] sign)
      (on-arvo:def wire sign)
    =^  cards  state  abet:(wake:cor wire error.sign)
    [cards this]
  ++  on-fail
    |=  [=term =tang]
    ^-  (quip card _this)
    [[(~(on-fail logs bowl /logs) term tang)]~ this]
  --
|_  [=bowl:gall cards=(list card)]
++  cor   .
++  log   ~(. logs [bowl /logs])
++  abet  [(flop cards) state]
++  emit  |=(=card cor(cards [card cards]))
::  +batch-size: jobs indexed per wake
::
::    small enough that one event stays short, large enough that a
::    backfill of a busy ship doesn't take all day.
::
++  batch-size      64
++  sweep-budget    4.096
++  sweep-min-dead  256
++  sources
  ^-  (set source:v1:se)
  (silt `(list source:v1:se)`~[%channels %chat %notes])
::  +init: index what already exists
::
::    deferred to a timer rather than done inline: at install time the
::    producing agents may not have come up yet.
::
++  init
  ^+  cor
  (emit %pass /init %arvo %b %wait now.bowl)
::
++  poke
  |=  [=mark =vase]
  ^+  cor
  ?>  =(src our):bowl
  ?>  =(%search-action-1 mark)
  =+  !<(=action:v1:se vase)
  ?-  -.action
      %touch
    (enqueue (turn entries.action |=(e=entry:v1:se `job:v1:se`[%touch e])))
  ::
      %erase
    (enqueue (turn targets.action |=(t=target:v1:se `job:v1:se`[%erase t])))
  ::
      %rebuild
    (rebuild sources.action)
  ::
      %wipe
    arm:(forget source.action)
  ::
      %reset
    =.  index      *index:v1:se
    =.  queue      ~
    =.  frontiers  ~
    =.  paused     ~
    =.  unseeded   ~
    =.  sweep      ~
    =.  pending    0
    cor
  ==
::  +enqueue: accept work without doing any of it
::
++  job-source
  |=  =job:v1:se
  ^-  source:v1:se
  (owner:sl ?:(?=(%touch -.job) target.entry.job target.job))
::
++  cursor-source
  |=  c=cursor:v1:se
  ^-  source:v1:se
  ?-  -.c
    %channel  %channels
    %chat     %chat
    %note     %notes
  ==
::
++  insert-frontier
  |=  [f=frontier:v1:se fs=(list frontier:v1:se)]
  ^-  (list frontier:v1:se)
  ?~  fs  ~[f]
  ?:  (gte recent.f recent.i.fs)  [f fs]
  [i.fs $(fs t.fs)]
::
++  forget
  |=  s=source:v1:se
  ^+  cor
  =.  epochs     (~(put by epochs) s +((~(gut by epochs) s 0)))
  =.  frontiers  (skip frontiers |=(f=frontier:v1:se =(s (cursor-source cursor.f))))
  =.  paused     (skip paused |=(f=frontier:v1:se =(s (cursor-source cursor.f))))
  =.  unseeded   (~(del in unseeded) s)
  cor(index (~(purge dex:sl index) s))
::
++  enqueue
  |=  jobs=(list job:v1:se)
  ^+  cor
  =.  cor
    |-  ^+  cor
    ?~  jobs  cor
    =/  epoch  (~(gut by epochs) (job-source i.jobs) 0)
    =.  queue    (~(put to queue) [epoch i.jobs])
    =.  pending  +(pending)
    $(jobs t.jobs)
  arm
++  should-sweep
  ^-  ?
  ?&  ?=(~ sweep)
      (gte dead.index sweep-min-dead)
      (gth (mul 5 dead.index) live.index)
  ==
::  +arm: schedule a drain, unless one is already scheduled
::
++  arm
  ^+  cor
  ?:  armed  cor
  ?:  &(=(0 pending) ?=(~ frontiers) ?=(~ sweep) !should-sweep)  cor
  =.  armed  &
  (emit %pass /drain %arvo %b %wait now.bowl)
::
++  arm-resume
  ^+  cor
  ?:  resume-armed  cor
  ?:  &(?=(~ paused) ?=(~ unseeded))  cor
  =.  resume-armed  &
  (emit %pass /resume %arvo %b %wait (add now.bowl ~s30))
::
++  wake
  |=  [=wire error=(unit tang)]
  ^+  cor
  ?^  error
    =.  cor  (emit (on-fail:log %wake [>wire< u.error]))
    (emit %pass wire %arvo %b %wait (add now.bowl ~s5))
  ?+    wire  cor
      [%init ~]
    (rebuild sources)
  ::
      [%resume ~]
    =.  resume-armed  |
    =/  ps=(list frontier:v1:se)  paused
    =.  paused  ~
    =/  [ready=(list frontier:v1:se) still=(list frontier:v1:se)]
      =|  [r=(list frontier:v1:se) s=(list frontier:v1:se)]
      |-  ^+  [r s]
      ?~  ps  [r s]
      =/  src=source:v1:se  (cursor-source cursor.i.ps)
      ?:  .^(? %gu /(scot %p our.bowl)/[src]/(scot %da now.bowl)/$)
        $(ps t.ps, r [i.ps r])
      $(ps t.ps, s [i.ps s])
    =.  paused  (flop still)
    =/  us=(list source:v1:se)  ~(tap in unseeded)
    =.  unseeded  ~
    =^  seeded=(list frontier:v1:se)  unseeded
      =|  [acc=(list frontier:v1:se) left=(set source:v1:se)]
      |-  ^+  [acc left]
      ?~  us  [acc left]
      ?~  bf=(get-backfill i.us)
        $(us t.us, left (~(put in left) i.us))
      $(us t.us, acc (weld $:seeds.u.bf acc))
    =/  added=(list frontier:v1:se)  (weld seeded ready)
    =?  frontiers  ?=(^ added)
      %+  sort  (weld added frontiers)
      |=  [a=frontier:v1:se b=frontier:v1:se]
      (gth recent.a recent.b)
    =.  cor  arm
    arm-resume
  ::
      [%drain ~]
    =.  armed  |
    =.  cor
      ?:  (gth pending 0)
        (drain batch-size)
      ?:  ?=(^ frontiers)
        (step-backfill batch-size)
      (step-sweep sweep-budget)
    arm
  ==
::  +drain: index a bounded batch of queued jobs
::
++  drain
  |=  n=@ud
  ^+  cor
  ?:  =(0 n)  cor
  ::  guarded through a local: narrowing .queue in place would change the
  ::  core's type and fight the +cor cast below
  ::
  =/  q  queue
  ?~  q  cor
  =^  [epoch=@ud =job:v1:se]  queue  ~(get to q)
  =.  pending       (dec pending)
  ?.  =(epoch (~(gut by epochs) (job-source job) 0))
    $(n (dec n))
  =.  last-indexed  now.bowl
  =.  index
    ?-  -.job
      %touch  (~(catalog dex:sl index) entry.job)
      %erase  (~(erase dex:sl index) target.job)
    ==
  $(n (dec n))
::  +get-backfill: scry a producer's backfill interface if running
::
++  get-backfill
  |=  src=source:v1:se
  ^-  (unit backfill:v1:se)
  =/  base  /(scot %p our.bowl)/[src]/(scot %da now.bowl)
  ?.  .^(? %gu (weld base /$))  ~
  `.^(backfill:v1:se %gx (weld base /v1/search-backfill/noun))
::  +step-backfill: index one bounded batch from the newest frontier
::
++  step-backfill
  |=  n=@ud
  ^+  cor
  =/  fs  frontiers
  ?~  fs  cor
  =/  f=frontier:v1:se  i.fs
  =.  frontiers  t.fs
  =/  src=source:v1:se  (cursor-source cursor.f)
  ?~  bf=(get-backfill src)
    =.  paused  [f paused]
    arm-resume
  =/  res=batch:v1:se  (step.u.bf cursor.f n)
  =?  frontiers  ?=(^ next.res)
    (insert-frontier u.next.res frontiers)
  =/  es=(list entry:v1:se)  entries.res
  |-  ^+  cor
  ?~  es  cor
  =.  last-indexed  now.bowl
  =.  index  (~(catalog dex:sl index) i.es)
  $(es t.es)
::  +step-sweep: compact one bounded batch of terms to reclaim tombstones
::
++  step-sweep
  |=  budget=@ud
  ^+  cor
  =?  cor  should-sweep
    =.  sweep       `[~ ~]
    =.  dead.index  0
    cor
  =/  sw  sweep
  ?~  sw  cor
  =^  ix  sweep  (~(sweep dex:sl index) u.sw budget)
  cor(index ix)
::  +rebuild: seed newest-first backfill frontiers from running producers
::
::    each source is purged first so content deleted while %search was
::    down or absent doesn't survive as an orphaned result. actual history
::    traversal happens in bounded batches on /drain wakes.
::
++  rebuild
  |=  want=(set source:v1:se)
  ^+  cor
  =/  todo=(list source:v1:se)  ~(tap in (~(int in want) sources))
  =^  added=(list frontier:v1:se)  cor
    =|  acc=(list frontier:v1:se)
    |-  ^+  [acc cor]
    ?~  todo  [acc cor]
    =.  cor  (forget i.todo)
    ?~  bf=(get-backfill i.todo)
      $(todo t.todo, cor cor(unseeded (~(put in unseeded.cor) i.todo)))
    $(todo t.todo, acc (weld $:seeds.u.bf acc))
  =.  frontiers
    %+  sort  (weld added frontiers)
    |=  [a=frontier:v1:se b=frontier:v1:se]
    (gth recent.a recent.b)
  =.  cor  arm
  arm-resume
::
++  agent
  |=  [=wire =sign:agent:gall]
  ^+  cor
  cor
::
++  peek
  |=  =(pole knot)
  ^-  (unit (unit cage))
  ?+    pole  [~ ~]
      [%x %v1 %hits skip=@ count=@ nedl=@ ~]
    =/  =result:v1:se
      %^  page  (needle nedl.pole)  ~
      ['' ~ ~ (slav %ud skip.pole) (slav %ud count.pole)]
    ``search-result-1+!>(result)
  ::
      [%x %v1 %hits %source src=?(%channels %chat %notes) skip=@ count=@ nedl=@ ~]
    =/  =result:v1:se
      %^  page  (needle nedl.pole)  `src.pole
      ['' ~ ~ (slav %ud skip.pole) (slav %ud count.pole)]
    ``search-result-1+!>(result)
  ::
      [%x %v1 %matches src=?(%all %channels %chat %notes) scope=@ who=@ since=@ skip=@ count=@ nedl=@ ~]
    =/  src=(unit source:v1:se)  ?:(?=(%all src.pole) ~ `src.pole)
    =/  scope=@t  ?:(=(%all scope.pole) '' (needle scope.pole))
    =/  who=(unit ship)  ?:(=(%all who.pole) ~ `(slav %p who.pole))
    =/  since=(unit @da)  ?:(=(%all since.pole) ~ `(slav %da since.pole))
    =/  =result:v1:se
      %^  page  (needle nedl.pole)  src
      [scope who since (slav %ud skip.pole) (slav %ud count.pole)]
    ``search-result-1+!>(result)
  ::
      [%x %v1 %status ~]
    =/  =status:v1:se
      :*  live.index
          ~(wyt by terms.index)
          :(add pending (lent frontiers) (lent paused) ~(wyt in unseeded))
          last-indexed
      ==
    ``search-status-1+!>(status)
  ==
::  +needle: a query term arrives either knot-encoded or bare
::
++  needle
  |=  nedl=@t
  ^-  @t
  (fall (slaw %t nedl) nedl)
::
::  +get-resolver: obtain an owner gate once per source per page and bind
::  .sc up front. never persist it or reuse it across requests.
::
++  get-resolver
  |=  [src=source:v1:se sc=scope:v1:se]
  ^-  (unit $-(target:v1:se (unit resolved:v1:se)))
  =/  base  /(scot %p our.bowl)/[src]/(scot %da now.bowl)
  ?.  .^(? %gu (weld base /$))  ~
  `(.^(resolver:v1:se %gx (weld base /v1/search-entry/noun)) sc)
::  +group-synced: check whether a group exists in our local %groups replica
::
++  group-synced
  |=  grp=[p=ship q=term]
  ^-  ?
  =/  base  /(scot %p our.bowl)/groups/(scot %da now.bowl)
  ?.  .^(? %gu (weld base /$))  |
  .^(? %gu (weld base /groups/(scot %p p.grp)/[q.grp]))
::  +group-reader: scry %groups can-read gate once per synced group
::
++  group-reader
  |=  grp=[p=ship q=term]
  ^-  $-([ship [term ship term]] ?)
  =/  pax
    /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/(scot %p p.grp)/[q.grp]/channels/can-read/noun
  .^($-([ship [term ship term]] ?) %gx pax)
::
++  page
  |=  [query=@t src=(unit source:v1:se) scope=@t who=(unit ship) since=(unit @da) skip=@ud count=@ud]
  ^-  result:v1:se
  =/  sc  (parse-scope:sl scope)
  ?:  ?=(%bad -.sc)  [query ~ 0 skip]
  ::  +matches-scope checks the exact whom before resolution. the v1
  ::  %chat resolver takes %all and still checks live access to that target.
  ::
  =/  live-scope=scope:v1:se  ?:(?=(%chat -.sc) [%all ~] sc)
  =/  hits=(list match:v1:se)  (~(seek dex:sl index) query src)
  =/  out=(list hit:v1:se)  ~
  =/  seen=@ud  0
  =/  cap  (add skip (min count 100))
  =/  readers=(map source:v1:se (unit $-(target:v1:se (unit resolved:v1:se))))  ~
  =|  cache=[synced=(map [ship term] ?) groups=(map [ship term] $-([ship [term ship term]] ?)) perms=(map perm:v1:se ?)]
  |-  ^-  result:v1:se
  ?~  hits  [query (flop out) seen skip]
  ?.  (matches-scope:sl sc meta.i.hits)  $(hits t.hits)
  ?:  ?&(?=(^ who) !=(who author.meta.i.hits))  $(hits t.hits)
  ?:  ?&(?=(^ since) (lth time.meta.i.hits u.since))  $(hits t.hits)
  =*  t  target.meta.i.hits
  =/  owner  (owner:sl t)
  =?  readers  !(~(has by readers) owner)
    (~(put by readers) owner (get-resolver owner live-scope))
  ?~  resolve=(~(got by readers) owner)  $(hits t.hits)
  ?~  res=(u.resolve t)  $(hits t.hits)
  =^  ok=?  cache
    ?~  perm.u.res  [& cache]
    =*  p  u.perm.u.res
    ?:  (~(has by perms.cache) p)
      [(~(got by perms.cache) p) cache]
    =/  grp=[ship term]  ?-(-.p %synced group.p, %can-read group.p)
    =?  synced.cache  !(~(has by synced.cache) grp)
      (~(put by synced.cache) grp (group-synced grp))
    ?.  (~(got by synced.cache) grp)
      [| cache(perms (~(put by perms.cache) p |))]
    ?-    -.p
        %synced
      [& cache(perms (~(put by perms.cache) p &))]
    ::
        %can-read
      =?  groups.cache  !(~(has by groups.cache) grp)
        (~(put by groups.cache) grp (group-reader grp))
      =/  allow=?  ((~(got by groups.cache) grp) our.bowl nest.p)
      [allow cache(perms (~(put by perms.cache) p allow))]
    ==
  ?.  ok  $(hits t.hits)
  ?:  (gte seen cap)  [query (flop out) +(seen) skip]
  ?:  (lth seen skip)  $(hits t.hits, seen +(seen))
  =/  e=entry:v1:se  $:load.u.res
  =/  =doc:v1:se
    [t title.e context.e (excerpt:sl query text.e) author.e time.e group.e]
  $(hits t.hits, seen +(seen), out [[doc score.i.hits] out])
--
