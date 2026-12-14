::  The adapter's Lens window, through the real agent: which observations it
::  keeps Lens records for after a head invalidation.
::  -test /=harness=/tests-integration/harness-tlon-lens-selection
/-  h=harness, hh=harness-hand, t=harness-tlon, cr=harness-cron, steward-lens
/+  *test-agent, hd=harness-hand
/=  adapter  /app/harness-tlon
|%
++  t0  ~2026.10.1
++  now  (add t0 ~d1)
++  speaker  (scot %p ~nec)
++  sid  |=(binding=@t (cat 3 'sid-' binding))
++  chan  |=(binding=@t `@tas`(cat 3 'c-' binding))
++  config
  |=  binding=@t
  ^-  binding:hh
  ['tlon' (cat 3 'chat/~zod/' (chan binding)) (sid binding) ~[speaker] &]
::  Completed observations in BINDING, one per time in ATS.
::
++  observe
  |=  [db=state:hh binding=@t ats=(list @da)]
  ^-  state:hh
  =.  bindings.db  (~(put by bindings.db) binding (config binding))
  %+  roll  ats
  |=  [at=@da db=_db]
  =/  event  (scot %da at)
  %=  db
    observations
      %+  ~(put by observations.db)  (input-id:hd binding event)
      [binding event speaker 'text' at %completed]
  ==
++  id  |=([binding=@t at=@da] (input-id:hd binding (scot %da at)))
++  seconds  |=([from=@ud to=@ud] (turn (gulf from to) |=(n=@ud (add t0 (mul n ~s1)))))
++  adapter-state
  |=  bindings=(list @t)
  ^-  state-10:t
  =/  s=state-10:t  *state-10:t
  %=  s
    owner-initialized  1
    policy  [& `~nec ~ %mentions ~ ~ ~ ~ & ~]
    lens  [& `~nec `@da`0 ~ '']
    routes  (malt (turn bindings |=(b=@t [(sid b) [b %ready]])))
    lanes  (malt (turn bindings |=(b=@t [(sid b) [[%channel [%chat ~zod (chan b)] ~] 0 ~]])))
  ==
::  The head's answers for LEDGER, including a run payload for every record.
::
++  scry
  |=  db=state:hh
  |=  =path
  ^-  (unit vase)
  ?:  (lien path |=(a=@ta =(%hand-state a)))  `!>(db)
  ?:  (lien path |=(a=@ta =(%hand-index a)))  `!>((reindex:hd db))
  ?:  (lien path |=(a=@ta =(%cron-session a)))  `!>(`(unit schedule:cr)`~)
  ?:  (lien path |=(a=@ta =(%run a)))  `!>(`(unit json)`[~ [%o ~]])
  ?:  (lien path |=(a=@ta =(%head a)))
    `!>(`[revision=@ud view=view:h next=(unit step:h)]`[0 *view:h ~])
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu *] path)  `!>(&)
  `!>(|)
++  start
  |=  [db=state:hh bindings=(list @t)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now now)))
  ;<  ~  bind:m  (set-scry-gate (scry db))
  ;<  *  bind:m  (do-load adapter `!>((adapter-state bindings)))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    =.  wex.b  (~(put by wex.b) [/head ~zod %harness] [& /hand-events])
    b(wex (~(put by wex.b) [/publications ~zod %channels] [& /v3]))
  (pure:m ~)
::  Invalidate as the head does and read back the retained Lens records.
::
++  invalidate
  =/  m  (mare ,(set input-id:h))
  ^-  form:m
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  ;<  =vase  bind:m  get-save
  (pure:m ~(key by records.lens:!<(state-10:t vase)))
::  64 in 'old', one second apart, and the newest in 'new'.
::
++  two-bindings
  ^-  state:hh
  (observe (observe *state:hh 'old' (seconds 1 64)) 'new' ~[(add t0 ~m5)])
::
++  test-lens-keeps-the-newest-64-across-bindings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start two-bindings ~['old' 'new'])
  ;<  kept=(set input-id:h)  bind:m  invalidate
  %+  ex-equal  !>(kept)
  !>((silt [(id 'new' (add t0 ~m5)) (turn (seconds 2 64) |=(at=@da (id 'old' at)))]))
::
++  test-lens-refills-from-the-other-binding-after-retirement
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start two-bindings ~['old' 'new'])
  ;<  before=(set input-id:h)  bind:m  invalidate
  ;<  ~  bind:m  (ex-equal !>(~(wyt in before)) !>(64))
  ::  Retiring 'new' removes its binding and records from the ledger.
  =/  retired  two-bindings
  =.  bindings.retired  (~(del by bindings.retired) 'new')
  =.  observations.retired  (~(del by observations.retired) (id 'new' (add t0 ~m5)))
  ;<  ~  bind:m  (set-scry-gate (scry retired))
  ;<  after=(set input-id:h)  bind:m  invalidate
  (ex-equal !>(after) !>((silt (turn (seconds 1 64) |=(at=@da (id 'old' at))))))
::
++  test-lens-breaks-a-boundary-tie-by-input-id
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  63 newer observations, then two sharing the time at position 64.
  =/  db  (observe *state:hh 'old' (seconds 2 64))
  =.  bindings.db  (~(put by bindings.db) 'tie' (config 'tie'))
  =/  a  (input-id:hd 'tie' 'tie-a')
  =/  b  (input-id:hd 'tie' 'tie-b')
  =.  observations.db
    %-  ~(gas by observations.db)
    :~  [a ['tie' 'tie-a' speaker 'text' (add t0 ~s1) %completed]]
        [b ['tie' 'tie-b' speaker 'text' (add t0 ~s1) %completed]]
    ==
  ;<  ~  bind:m  (start db ~['old' 'tie'])
  ;<  kept=(set input-id:h)  bind:m  invalidate
  %+  ex-equal  !>(kept)
  !>((silt [(min a b) (turn (seconds 2 64) |=(at=@da (id 'old' at)))]))
::  A failure notice the hand abandoned unsent is settled, so its record is
::  final.
::
++  test-an-abandoned-failure-makes-its-lens-record-final
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  (observe *state:hh 'room' ~[t0])
  =/  failed  (id 'room' t0)
  =.  observations.db
    (~(jab by observations.db) failed |=(o=observation:hh o(phase %failed)))
  =.  outbox.db
    %+  ~(put by outbox.db)  failed
    :*  failed  'room'  'tlon'  address:(config 'room')  (sid 'room')  %failure
        'The model provider rejected the request format or options.'  %abandoned
        'harness-tlon'  ''  ~
    ==
  ;<  ~  bind:m  (start db ~['room'])
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  ;<  =vase  bind:m  get-save
  =/  record  (~(got by records.lens:!<(state-10:t vase)) failed)
  (ex-equal !>(final.record) !>(&))
::  A silent run has no publication to settle, so its record is final once
::  the run completed; a running one is not.
::
++  test-a-silent-run-makes-its-lens-record-final
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  (observe *state:hh 'room' ~[t0 (add t0 ~s1)])
  =/  silent  (id 'room' t0)
  =/  running  (id 'room' (add t0 ~s1))
  =.  observations.db
    (~(jab by observations.db) running |=(o=observation:hh o(phase %running)))
  ;<  ~  bind:m  (start db ~['room'])
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  ;<  =vase  bind:m  get-save
  =/  records  records.lens:!<(state-10:t vase)
  ;<  ~  bind:m  (ex-equal !>(final:(~(got by records) silent)) !>(&))
  (ex-equal !>(final:(~(got by records) running)) !>(|))
::  A failure with no publication, on a message the bot may leave
::  unanswered, has nothing to settle either: its record is final, and a
::  later change to its conversation makes no new version of it.
::
++  test-a-failure-with-no-publication-makes-its-lens-record-final
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  (observe *state:hh 'room' ~[t0])
  =/  failed  (id 'room' t0)
  =.  observations.db
    (~(jab by observations.db) failed |=(o=observation:hh o(phase %failed)))
  ;<  ~  bind:m  (start db ~['room'])
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  ;<  first=vase  bind:m  get-save
  =/  record  (~(got by records.lens:!<(state-10:t first)) failed)
  ;<  ~  bind:m  (ex-equal !>(final.record) !>(&))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ::  An unchanged final record must return before looking up its lane.
    ?:  ?=([%gx @ %harness @ %cron-session @ %noun ~] path)  ~
    ?:  (lien path |=(a=@ta =(%head a)))
      `!>(`[revision=@ud view=view:h next=(unit step:h)]`[1 *view:h ~])
    ((scry db) path)
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  ;<  again=vase  bind:m  get-save
  (ex-equal !>((~(got by records.lens:!<(state-10:t again)) failed)) !>(record))
::  Only the original conversation has a lane. A retry of a final record
::  still checks whether the scheduled run may use it.
::
++  test-a-scheduled-lens-record-rechecks-its-source-lane-on-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  (observe (observe *state:hh 'room' ~) 'run' ~[t0])
  =/  job  *schedule:cr
  =.  job  job(binding 'room', actor '~nec', hand 'tlon', sid (sid 'room'), run-sid (sid 'run'))
  =/  gate
    |=  allowed=?
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness @ %cron-session %sid-run %noun ~] path)
      `!>(`(unit schedule:cr)``job)
    ?:  ?=([%gx @ %harness @ %cron-authority %sid-run %noun ~] path)
      `!>(allowed)
    ((scry db) path)
  =/  changed  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  =/  sends
    |=  cards=(list card)
    %-  lent
    %+  skim  cards
    |=(c=card ?=([%pass * %agent [%~nec %steward] %poke %steward-lens-action-1 *] c))
  ;<  ~  bind:m  (start db ~['room'])
  ;<  ~  bind:m  (set-scry-gate (gate |))
  ;<  denied=(list card)  bind:m  changed
  ;<  ~  bind:m  (ex-equal !>((sends denied)) !>(0))
  ;<  ~  bind:m  (set-scry-gate (gate &))
  ;<  sent=(list card)  bind:m  changed
  ;<  ~  bind:m  (ex-equal !>((sends sent)) !>(1))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now ~s31))))
  ;<  ~  bind:m  (set-scry-gate (gate |))
  ;<  retried=(list card)  bind:m  changed
  ;<  ~  bind:m  (ex-equal !>((sends retried)) !>(0))
  ;<  =vase  bind:m  get-save
  (ex-equal !>(~(wyt by records.lens:!<(state-10:t vase))) !>(0))
::  An input cancelled while it waited never ran, so the head has no run for
::  it and the adapter keeps no record of it.
::
++  test-a-cancelled-input-with-no-run-has-no-lens-record
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  (observe *state:hh 'room' ~[t0])
  =/  cancelled  (id 'room' t0)
  =.  observations.db
    (~(jab by observations.db) cancelled |=(o=observation:hh o(phase %cancelled)))
  ;<  ~  bind:m  (start db ~['room'])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  (lien path |=(a=@ta =(%run a)))  `!>(`(unit json)`~)
    ((scry db) path)
  ;<  kept=(set input-id:h)  bind:m  invalidate
  (ex-equal !>((~(has in kept) cancelled)) !>(|))
::  A run for an owner's post the owner rule alone let in reaches Steward
::  as owner-listen; one for any other unmentioned post stays a conversation.
::
++  test-an-owner-listen-run-reaches-steward-as-owner-listen
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  listened  (cat 3 owner-prefix:hd (scot %da t0))
  =/  heard  (cat 3 unaddressed-prefix:hd (scot %da (add t0 ~s1)))
  =/  db  (observe *state:hh 'room' ~)
  =.  observations.db
    %-  my
    :~  [(input-id:hd 'room' listened) ['room' listened speaker 'text' t0 %completed]]
        :-  (input-id:hd 'room' heard)
        ['room' heard speaker 'text' (add t0 ~s1) %completed]
    ==
  ;<  ~  bind:m  (start db ~['room'])
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  =/  kinds=(map @t @t)
    %-  ~(gas by *(map @t @t))
    %+  murn  caz
    |=  =card
    ^-  (unit [@t @t])
    ?.  ?=([%pass * %agent [%~nec %steward] %poke %steward-lens-action-1 *] card)  ~
    =/  =action:v1:steward-lens  !<(action:v1:steward-lens q.cage.task.q.card)
    ?.  ?=(%entry -.action)  ~
    ?.  ?=([%o *] payload.action)  ~
    =/  lens  (~(got by p.payload.action) 'lens')
    ?.  ?=([%o *] lens)  ~
    =/  kind  (~(got by p.lens) 'runKind')
    ?.  ?=([%s *] kind)  ~
    `[id.action p.kind]
  %+  ex-equal  !>(kinds)
  !>  %-  my
      :~  [(scot %uv (input-id:hd 'room' listened)) 'owner_listen']
          [(scot %uv (input-id:hd 'room' heard)) 'conversation']
      ==
--
