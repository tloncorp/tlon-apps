/-  h=harness, hh=harness-hand, ac=acp
/+  *test, hd=harness-hand, transport=harness-acp
|%
++  seed
  ^-  state:hh
  =/  cfg=binding:hh  ['chat' 'opaque/thread' 'session' ~['alice'] %.y]
  =/  res  (apply:hd *state:hh [%bind 'binding' cfg] ~2000.1.1)
  ?>  ?=(%& -.res)
  db.p.res
++  admitted
  ^-  state:hh
  =/  res  (apply:hd seed [%observe 'binding' 'message-1' 'alice' 'Hello'] ~2000.1.1)
  ?>  ?=(%& -.res)
  db.p.res
++  id  (input-id:hd 'binding' 'message-1')
++  completed
  ^-  state:hh
  (finish:hd (start:hd admitted 'session' id) 'session' %reply 'The answer')
++  claimed
  ^-  state:hh
  =/  res  (apply:hd completed [%claim 'chat' id 'worker-1'] ~2000.1.1)
  ?>  ?=(%& -.res)
  db.p.res
++  test-detach-cancels-queued-work-and-disables-admission
  =/  db  (detach-session:hd admitted 'session' ~2000.1.2)
  =/  res  (apply:hd db [%observe 'binding' 'new' 'alice' 'Hello'] ~2000.1.2)
  ;:  weld
      (expect-eq !>(~) !>(queue.db))
      (expect-eq !>(%cancelled) !>(phase:(~(got by observations.db) id)))
      (expect !>(!enabled:(~(got by bindings.db) 'binding')))
      (expect !>(?=(%| -.res)))
  ==
++  test-detach-abandons-only-undispatched-output
  =/  completed  completed
  =/  claimed  claimed
  =/  db  (detach-session:hd completed 'session' ~2000.1.2)
  =/  in-flight  (detach-session:hd claimed 'session' ~2000.1.2)
  ;:  weld
      (expect-eq !>(%abandoned) !>(status:(~(got by outbox.db) id)))
      (expect-eq !>(observations.completed) !>(observations.db))
      (expect-eq !>(outbox.claimed) !>(outbox.in-flight))
      (expect-eq !>(controls.claimed) !>(controls.in-flight))
      (expect-eq !>(db) !>((detach-session:hd db 'session' ~2000.1.3)))
      (expect-eq !>(completed) !>((detach-session:hd completed 'unrelated' ~2000.1.2)))
  ==
++  test-a-silent-finish-completes-with-no-outbox-record
  =/  db  (finish-silent:hd (start:hd admitted 'session' id) 'session' %completed)
  ;:  weld
      (expect-eq !>(%completed) !>(phase:(~(got by observations.db) id)))
      (expect-eq !>(~) !>(active.db))
      (expect-eq !>(~) !>(outbox.db))
      (expect !>(!(~(has in open:(reindex:hd db)) id)))
  ==
::  A failure with nothing to publish is finished, and did not end silent.
::
++  test-a-silent-failure-fails-with-no-outbox-record
  =/  db  (finish-silent:hd (start:hd admitted 'session' id) 'session' %failed)
  ;:  weld
      (expect-eq !>(%failed) !>(phase:(~(got by observations.db) id)))
      (expect-eq !>(~) !>(active.db))
      (expect-eq !>(~) !>(outbox.db))
      (expect !>(!(~(has in open:(reindex:hd db)) id)))
      (expect !>(!(ended-silent:hd db id)))
  ==
::  Only a silent finish ends silent: a running input has not ended, and a
::  reply has its outbox record.
::
++  test-only-a-silent-finish-ends-silent
  =/  running  (start:hd admitted 'session' id)
  ;:  weld
      (expect !>((ended-silent:hd (finish-silent:hd running 'session' %completed) id)))
      (expect !>(!(ended-silent:hd running id)))
      (expect !>(!(ended-silent:hd (finish:hd running 'session' %reply 'Hello') id)))
  ==
++  test-deduplicates-source-events
  =/  res  (apply:hd admitted [%observe 'binding' 'message-1' 'alice' 'Hello'] ~2000.1.2)
  ?>  ?=(%& -.res)
  (expect-eq !>(admitted) !>(db.p.res))
++  test-rejects-conflicting-replays
  =/  res  (apply:hd admitted [%observe 'binding' 'message-1' 'alice' 'Different'] ~2000.1.1)
  (expect !>(?=(%| -.res)))
++  test-rejects-ungranted-actors
  =/  res  (apply:hd seed [%observe 'binding' 'message-1' 'mallory' 'Hello'] ~2000.1.1)
  (expect !>(?=(%| -.res)))
::  An adapter's ~['*'] admits anyone; binding with no actors stays refused.
++  test-wildcard-binding-admits-any-actor-and-an-empty-list-is-still-refused
  =/  wild=binding:hh  ['chat' 'opaque/room' 'session' ~['*'] %.y]
  =/  bound  (apply:hd *state:hh [%bind 'wild' wild] ~2000.1.1)
  ?>  ?=(%& -.bound)
  =/  anyone  (apply:hd db.p.bound [%observe 'wild' 'message-1' 'mallory' 'Hello'] ~2000.1.1)
  =/  empty  (apply:hd *state:hh [%bind 'empty' wild(actors ~)] ~2000.1.1)
  ;:  weld
      (expect !>(?=(%& -.anyone)))
      (expect !>(?=(%| -.empty)))
      (expect !>((actor-allowed:hd ~['*'] 'anyone')))
      (expect !>(!(actor-allowed:hd ~ 'anyone')))
  ==
::  '*' beside a name is a literal actor, not a wildcard.
++  test-named-binding-still-refuses-an-unlisted-actor
  =/  named=binding:hh  ['chat' 'opaque/room' 'session' ~['alice' '*'] %.y]
  =/  bound  (apply:hd *state:hh [%bind 'named' named] ~2000.1.1)
  ?>  ?=(%& -.bound)
  =/  listed  (apply:hd db.p.bound [%observe 'named' 'message-1' 'alice' 'Hello'] ~2000.1.1)
  =/  unlisted  (apply:hd db.p.bound [%observe 'named' 'message-2' 'mallory' 'Hello'] ~2000.1.1)
  ;:  weld
      (expect !>(?=(%& -.listed)))
      (expect !>(?=(%| -.unlisted)))
      (expect !>(!(actor-allowed:hd ~['alice' '*'] 'mallory')))
  ==
++  test-one-active-input-per-session
  =/  running  (start:hd admitted 'session' id)
  %-  expect
  !>  ?&  =(`id (next:hd admitted 'session'))  =(~ (next:hd running 'session'))
          =(~ (next:hd admitted 'elsewhere'))
      ==
++  test-reply-is-separate-from-delivery
  =/  db  completed
  =/  pub  (need (~(get by outbox.db) id))
  =/  obs  (need (~(get by observations.db) id))
  %-  expect
  !>  ?&  =(%completed phase.obs)  =(%pending status.pub)  =('The answer' body.pub)
          =('opaque/thread' address.pub)  =(~ active.db)
      ==
++  test-claim-is-exclusive
  =/  other  (apply:hd claimed [%claim 'chat' id 'worker-2'] ~2000.1.1)
  =/  again  (apply:hd claimed [%claim 'chat' id 'worker-1'] ~2000.1.2)
  ?>  ?=(%& -.again)
  (expect !>(&(?=(%| -.other) =(claimed db.p.again))))
++  test-receipts-are-idempotent-and-terminal
  =/  done  (apply:hd claimed [%receipt 'chat' id 'worker-1' %delivered 'external-1'] ~2000.1.1)
  ?>  ?=(%& -.done)
  =/  again  (apply:hd db.p.done [%receipt 'chat' id 'worker-1' %delivered 'external-1'] ~2000.1.2)
  ?>  ?=(%& -.again)
  =/  conflict  (apply:hd db.p.done [%receipt 'chat' id 'worker-1' %failed ''] ~2000.1.2)
  (expect !>(&(=(db.p.done db.p.again) ?=(%| -.conflict))))
++  test-uncertain-delivery-cannot-be-retried
  =/  unknown  (apply:hd claimed [%receipt 'chat' id 'worker-1' %uncertain ''] ~2000.1.1)
  ?>  ?=(%& -.unknown)
  =/  again  (apply:hd db.p.unknown [%retry 'chat' id] ~2000.1.2)
  (expect !>(?=(%| -.again)))
++  test-delivery-retry-does-not-requeue-inference
  =/  baseline  completed
  =/  failed  (apply:hd claimed [%receipt 'chat' id 'worker-1' %failed ''] ~2000.1.1)
  ?>  ?=(%& -.failed)
  =/  again  (apply:hd db.p.failed [%retry 'chat' id] ~2000.1.2)
  ?>  ?=(%& -.again)
  %-  expect
  !>  ?&  =(~ queue.db.p.again)  =(~ active.db.p.again)
          =(observations.baseline observations.db.p.again)
      ==
++  test-disable-hides-undelivered-output
  =/  disabled  (apply:hd completed [%enable 'binding' %.n] ~2000.1.1)
  ?>  ?=(%& -.disabled)
  (expect-eq !>(`json`[%a ~]) !>((outbox-json:hd [db.p.disabled (reindex:hd db.p.disabled)] 'chat')))
++  test-cancel-removes-queued-work
  =/  cancelled  (cancel-queued:hd admitted 'session' ~)
  =/  obs  (need (~(get by observations.cancelled) id))
  (expect !>(&(=(~ queue.cancelled) =(%cancelled phase.obs))))
++  test-source-ids-are-namespaced
  (expect !>(!=((input-id:hd 'binding' 'message-1') (input-id:hd 'elsewhere' 'message-1'))))
++  test-disabled-binding-cannot-claim
  =/  disabled  (apply:hd completed [%enable 'binding' %.n] ~2000.1.1)
  ?>  ?=(%& -.disabled)
  =/  res  (apply:hd db.p.disabled [%claim 'chat' id 'worker-1'] ~2000.1.1)
  (expect !>(?=(%| -.res)))
++  test-unsettled-bindings-cannot-be-removed
  =/  queued  (apply:hd admitted [%remove 'binding'] ~2000.1.1)
  =/  pending  (apply:hd completed [%remove 'binding'] ~2000.1.1)
  (expect !>(&(?=(%| -.queued) ?=(%| -.pending))))
++  test-binding-destination-is-immutable
  =/  cfg=binding:hh  ['chat' 'different/thread' 'session' ~['alice'] %.y]
  =/  res  (apply:hd seed [%bind 'binding' cfg] ~2000.1.1)
  (expect !>(?=(%| -.res)))
++  test-failed-work-still-has-a-publication
  =/  db  (finish:hd (start:hd admitted 'session' id) 'session' %failure 'Work failed.')
  =/  pub  (need (~(get by outbox.db) id))
  =/  obs  (need (~(get by observations.db) id))
  (expect !>(&(=(%failed phase.obs) =(%failure kind.pub) =(%pending status.pub))))
++  fill
  |=  [db=state:hh binding=@t count=@ud]
  ^-  state:hh
  ?:  =(0 count)  db
  =/  res  (apply:hd db [%observe binding (scot %ud count) 'alice' 'queued'] ~2000.1.1)
  ?>  ?=(%& -.res)
  $(db db.p.res, count (dec count))
++  test-busy-binding-does-not-monopolize-admission
  =/  db  (fill seed 'binding' 8)
  =/  blocked  (apply:hd db [%observe 'binding' 'ninth' 'alice' 'No'] ~2000.1.1)
  =/  cfg=binding:hh  ['mail' 'mailbox' 'another-session' ~['alice'] %.y]
  =/  bound  (apply:hd db [%bind 'other' cfg] ~2000.1.1)
  ?>  ?=(%& -.bound)
  =/  accepted  (apply:hd db.p.bound [%observe 'other' 'first' 'alice' 'Yes'] ~2000.1.1)
  (expect !>(&(?=(%| -.blocked) ?=(%& -.accepted))))
++  test-session-quota-covers-multiple-bindings
  =/  db  (fill seed 'binding' 8)
  =/  cfg=binding:hh  ['chat' 'another-thread' 'session' ~['alice'] %.y]
  =/  bound  (apply:hd db [%bind 'two' cfg] ~2000.1.1)
  ?>  ?=(%& -.bound)
  =.  db  (fill db.p.bound 'two' 8)
  =/  third  (apply:hd db [%bind 'three' cfg] ~2000.1.1)
  ?>  ?=(%& -.third)
  =/  blocked  (apply:hd db.p.third [%observe 'three' 'first' 'alice' 'No'] ~2000.1.1)
  (expect !>(?=(%| -.blocked)))
++  test-recovery-fences-old-receipts
  =/  recovered
    %^  apply:hd
      claimed
      [%resolve 'chat' id 1 %failed '' 'Destination confirmed no message']
    ~2000.1.2
  ?>  ?=(%& -.recovered)
  =/  retried  (apply:hd db.p.recovered [%retry 'chat' id] ~2000.1.2)
  ?>  ?=(%& -.retried)
  =/  new-claim  (apply:hd db.p.retried [%claim 'chat' id 'worker-1'] ~2000.1.2)
  ?>  ?=(%& -.new-claim)
  =/  stale
    %^  apply:hd
      db.p.new-claim
      [%receipt-at 'chat' id 'worker-1' 1 %delivered 'late']
    ~2000.1.2
  =/  correct
    %^  apply:hd
      db.p.new-claim
      [%receipt-at 'chat' id 'worker-1' 3 %delivered 'new']
    ~2000.1.2
  (expect !>(&(?=(%| -.stale) ?=(%& -.correct))))
++  test-owner-can-abandon-without-pretending-delivery
  =/  baseline  completed
  =/  res
    %^  apply:hd
      claimed
      [%resolve 'chat' id 1 %abandoned '' 'Do not publish this answer']
    ~2000.1.2
  ?>  ?=(%& -.res)
  =/  db  db.p.res
  =/  pub  (need (~(get by outbox.db) id))
  =/  retried  (apply:hd db [%retry 'chat' id] ~2000.1.2)
  (expect !>(&(=(%abandoned status.pub) =(observations.db observations.baseline) ?=(%| -.retried))))
++  archivable
  ^-  state:hh
  =/  done  (apply:hd claimed [%receipt-at 'chat' id 'worker-1' 1 %delivered 'message'] ~2000.1.1)
  ?>  ?=(%& -.done)
  =/  disabled  (apply:hd db.p.done [%enable 'binding' %.n] ~2000.1.1)
  ?>  ?=(%& -.disabled)
  db.p.disabled
++  test-archive-requires-settled-disabled-binding
  =/  active  (apply:hd completed [%archive 'binding'] ~2000.1.1)
  =/  ready  (apply:hd archivable [%archive 'binding'] ~2000.1.1)
  (expect !>(&(?=(%| -.active) ?=(%& -.ready))))
++  test-retirement-preserves-replay-rejection
  =/  db  archivable
  =/  hash  (archive-digest:hd db 'binding')
  =/  stale  (apply:hd db [%retire 'binding' 0v0 'archive.jsonl'] ~2000.1.2)
  =/  done  (apply:hd db [%retire 'binding' hash 'archive.jsonl'] ~2000.1.2)
  ?>  ?=(%& -.done)
  =.  db  db.p.done
  =/  replay  (apply:hd db [%observe 'binding' 'message-1' 'alice' 'Hello'] ~2000.1.2)
  =/  cfg=binding:hh  ['chat' 'opaque/thread' 'session' ~['alice'] %.y]
  =/  reuse  (apply:hd db [%bind 'binding' cfg] ~2000.1.2)
  (expect !>(&(=(~ observations.db) =(~ outbox.db) ?=(%| -.stale) ?=(%| -.replay) ?=(%| -.reuse))))
++  test-generated-identities-do-not-require-tombstones
  =/  cfg=binding:hh  ['chat' 'opaque' 'session' ~['alice'] %.y]
  =/  first  (apply:hd *state:hh [%register cfg] ~2000.1.1)
  ?>  ?=(%& -.first)
  =/  removed  (apply:hd db.p.first [%remove 'hand--0'] ~2000.1.1)
  ?>  ?=(%& -.removed)
  =/  second  (apply:hd db.p.removed [%register cfg] ~2000.1.1)
  ?>  ?=(%& -.second)
  =/  db  db.p.second
  =/  reuse  (apply:hd db [%bind 'hand--0' cfg] ~2000.1.1)
  (expect !>(&(=(~ retired.db) (~(has by bindings.db) 'hand--1') ?=(%| -.reuse))))
++  test-retirement-preserves-other-bindings-and-allocator
  =/  cfg=binding:hh  ['mail' 'opaque' 'other-session' ~['alice'] %.y]
  =/  registered  (apply:hd archivable [%register cfg] ~2000.1.1)
  ?>  ?=(%& -.registered)
  =/  observed
    %^  apply:hd
      db.p.registered
      [%observe 'hand--0' 'mail-1' 'alice' 'Keep this']
    ~2000.1.1
  ?>  ?=(%& -.observed)
  =/  before  db.p.observed
  =/  done
    %^  apply:hd
      before
      [%retire 'binding' (archive-digest:hd before 'binding') 'archive.jsonl']
    ~2000.1.2
  ?>  ?=(%& -.done)
  =/  after  db.p.done
  =/  kept  (input-id:hd 'hand--0' 'mail-1')
  %-  expect
  !>  ?&  (~(has by bindings.after) 'hand--0')  (~(has by observations.after) kept)
          =(queue.before queue.after)  =(next-binding.before next-binding.after)
      ==
++  test-register-skips-detached-retained-identities
  =/  cfg=binding:hh  ['mail' 'opaque' 'session' ~['alice'] %.y]
  =/  obs=observation:hh  ['hand--1' 'event' 'alice' 'Kept' ~2000.1.1 %completed]
  =/  db  *state:hh
  =.  db
    db(observations (~(put by observations.db) (input-id:hd 'hand--1' 'event') obs), next-binding 1)
  =/  added  (apply:hd db [%register cfg] ~2000.1.2)
  ?>  ?=(%& -.added)
  (expect !>((~(has by bindings.db.p.added) 'hand--2')))
++  test-health-inspection-never-expires-a-claim
  =/  res  (apply:hd claimed [%health 'chat'] ~2030.1.1)
  ?>  ?=(%& -.res)
  (expect-eq !>(claimed) !>(db.p.res))
::  The status rows a result lists: input id and phase, in order.
++  status-rows
  |=  result=json
  ^-  [count=@ud rows=(list [id=@t phase=@t])]
  %.  result
  =,  dejs:format
  (ot ~[['observationCount' ni] observations+(ar (ot ~[['inputId' so] phase+so]))])
++  t1  ~2026.10.1
::  COUNT completed observations of BINDING, one second apart; event N says
::  what each event is.
++  history
  |=  [db=state:hh binding=@t count=@ud event=$-(@ud @t)]
  ^-  state:hh
  ?:  =(0 count)  db
  =/  =observation:hh  [binding (event count) 'alice' 'Hello' (add t1 (mul count ~s1)) %completed]
  %=  $
    count  (dec count)
    observations.db  (~(put by observations.db) (input-id:hd binding (event count)) observation)
  ==
++  test-status-lists-the-newest-256-observations-and-counts-all
  =/  db  seed
  =.  bindings.db  (~(put by bindings.db) 'other' ['chat' 'elsewhere' 'session' ~['alice'] %.y])
  =.  db  (history db 'binding' 257 |=(n=@ud (scot %ud n)))
  =.  db  (history db 'other' 3 |=(n=@ud (cat 3 'other-' (scot %ud n))))
  ::  The two oldest share a time, as do the two newest.
  =/  tie  |=(e=@t (input-id:hd 'binding' e))
  =.  observations.db
    =/  o  observations.db
    =.  o  (~(jab by o) (tie '1') |=(x=observation:hh x(at (add t1 ~s2))))
    (~(jab by o) (tie '257') |=(x=observation:hh x(at (add t1 (mul 256 ~s1)))))
  =/  res  (apply:hd db [%status 'binding'] ~2000.1.2)
  ?>  ?=(%& -.res)
  =/  status  (status-rows result.p.res)
  =/  ids  (turn rows.status |=([id=@t phase=@t] (slav %uv id)))
  =/  ats  (turn ids |=(id=input-id:h at:(~(got by observations.db) id)))
  =/  newest  (sort ~[(tie '256') (tie '257')] lth)
  =/  oldest  (sort ~[(tie '1') (tie '2')] lth)
  ;:  weld
      (expect-eq !>(db) !>(db.p.res))
      (expect-eq !>(257) !>(count.status))
      (expect-eq !>(256) !>((lent rows.status)))
      (expect-eq !>((sort ats gth)) !>(ats))
      (expect-eq !>(newest) !>((scag 2 ids)))
      (expect-eq !>(~[(head oldest)]) !>((slag 255 ids)))
      %-  expect
      !>((levy ids |=(id=input-id:h =('binding' binding:(~(got by observations.db) id)))))
  ==
::  Work still waiting or running is listed however many newer records follow.
++  test-status-lists-active-work-older-than-the-newest-256
  =/  started  (apply:hd seed [%observe 'binding' 'running' 'alice' 'Hello'] t1)
  ?>  ?=(%& -.started)
  =/  running  (input-id:hd 'binding' 'running')
  =/  db  (start:hd db.p.started 'session' running)
  =/  waiting  (apply:hd db [%observe 'binding' 'queued' 'alice' 'Hello'] t1)
  ?>  ?=(%& -.waiting)
  =.  db  db.p.waiting
  =/  n=@ud  0
  =.  db
    |-
    ?:  =(256 n)  db
    =/  res
      %^  apply:hd  db
        [%notify 'binding' (cat 3 'notice-' (scot %ud n)) 'alice' 'Notice']
      (add t1 (mul +(n) ~s1))
    ?>  ?=(%& -.res)
    $(n +(n), db db.p.res)
  =/  res  (apply:hd db [%status 'binding'] t1)
  ?>  ?=(%& -.res)
  =/  status  (status-rows result.p.res)
  =/  phase  |=(id=input-id:h (skim rows.status |=([i=@t p=@t] =(i (scot %uv id)))))
  ;:  weld
      (expect-eq !>(258) !>(count.status))
      (expect-eq !>(258) !>((lent rows.status)))
      (expect-eq !>(~[[(scot %uv running) 'running']]) !>((phase running)))
      %+  expect-eq
        !>(~[[(scot %uv (input-id:hd 'binding' 'queued')) 'queued']])
      !>((phase (input-id:hd 'binding' 'queued')))
  ==
::  An enable answers with the binding's fields, as a repeated bind does;
::  the rows and their count are read through %status.
++  test-enable-answers-with-the-binding-and-status-keeps-the-rows
  =/  enabled  (apply:hd admitted [%enable 'binding' %.n] ~2000.1.2)
  =/  status  (apply:hd admitted [%status 'binding'] ~2000.1.2)
  ?>  ?=(%& -.enabled)
  ?>  ?=(%& -.status)
  =/  config  (~(got by bindings.db.p.enabled) 'binding')
  ;:  weld
      %+  expect-eq
        !>((pairs:enjs:format (binding-fields:hd 'binding' config)))
      !>(result.p.enabled)
      (expect !>(!enabled.config))
      (expect-eq !>(1) !>(count:(status-rows result.p.status)))
  ==
::  The bytes of a result as the head sends it to %acp.
++  payload-bytes
  |=  result=json
  ^-  @ud
  =/  =card:agent:gall  (acp-result-card:~(. transport ~zod) 'fixture' [%n '1'] result)
  ?>  ?=([%pass * %agent * %poke %acp-action-1 *] card)
  =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
  =/  action  !<(action:v1:ac data)
  ?>  ?=(%send -.action)
  (met 3 payload.action)
::  Source events of 512 control characters, each escaped as \u00XX.
++  escaped
  |=  n=@ud
  ^-  @t
  (end [3 512] (cat 3 (scot %ud n) (fil 3 512 0x1)))
::  max-payload-bytes in %acp.
++  max-payload  1.048.576
++  test-status-and-archive-results-fit-an-acp-payload-at-any-history
  =/  db  seed
  =.  bindings.db  (~(jab by bindings.db) 'binding' |=(b=binding:hh b(enabled %.n)))
  =.  db  (history db 'binding' 352 escaped)
  =/  unbounded=json
    :-  %a
    %+  turn  ~(tap by observations.db)
    |=([id=input-id:h o=observation:hh] (admission-json:hd id o))
  =/  status  (apply:hd db [%status 'binding'] t1)
  =/  archive  (apply:hd db [%archive 'binding'] t1)
  ?>  ?=(%& -.status)
  ?>  ?=(%& -.archive)
  ;:  weld
      (expect !>((gth (met 3 (en:json:html unbounded)) max-payload)))
      (expect !>((lte (payload-bytes result.p.status) max-payload)))
      (expect !>((lte (payload-bytes result.p.archive) max-payload)))
  ==
::  COUNT more bindings seeded-1 to seeded-COUNT, each on its own session;
::  every third is disabled.
++  seeded
  |=  [db=state:hh count=@ud]
  ^-  state:hh
  %=  db  bindings
    %-  ~(gas by bindings.db)
    %+  turn  (gulf 1 count)
    |=  k=@ud
    ^-  [@t binding:hh]
    =/  n  (scot %ud k)
    :-  (cat 3 'seeded-' n)
    ['chat' (cat 3 'room/' n) (cat 3 'session-' n) ~['alice'] !=(0 (mod k 3))]
  ==
++  fresh  `binding:hh`['chat' 'room/new' 'session-new' ~['alice'] %.y]
::  How many bindings a bind left, or zero when it was refused.
++  bound-count
  |=  res=(each [db=state:hh result=json] @t)
  ^-  @ud
  ?:(?=(%| -.res) 0 ~(wyt by bindings.db.p.res))
++  refusal
  |=  res=(each [db=state:hh result=json] @t)
  ^-  (unit @t)
  ?:(?=(%| -.res) `p.res ~)
++  test-a-new-binding-is-not-refused-for-how-many-bindings-exist
  =/  db  (seeded *state:hh 256)
  =/  named  (apply:hd db [%bind 'named' fresh] ~2000.1.1)
  =/  generated  (apply:hd db [%register fresh] ~2000.1.1)
  =/  kept
    ?:  ?=(%| -.named)  |
    =(bindings.db (~(del by bindings.db.p.named) 'named'))
  ;:  weld
      (expect-eq !>(257) !>((bound-count named)))
      (expect-eq !>(257) !>((bound-count generated)))
      (expect !>(kept))
  ==
::  Retiring a named binding keeps its id, so named ids only accumulate.
++  test-a-named-binding-is-not-refused-for-how-many-ids-were-ever-named
  =/  db  (seeded *state:hh 96)
  =.  retired.db
    (silt (turn (gulf 1 4.000) |=(k=@ud (cat 3 'retired-' (scot %ud k)))))
  =/  named  (apply:hd db [%bind 'named' fresh] ~2000.1.1)
  ;:  weld
      (expect-eq !>(4.096) !>((add ~(wyt in retired.db) ~(wyt by bindings.db))))
      (expect-eq !>(97) !>((bound-count named)))
  ==
++  test-every-other-bind-refusal-holds-past-256-bindings
  =/  db  (seeded *state:hh 256)
  =.  retired.db  (silt ~['gone'])
  =/  kept=observation:hh  ['kept' 'event' 'alice' 'Kept' ~2000.1.1 %completed]
  =.  observations.db  (my ~[[(input-id:hd 'kept' 'event') kept]])
  =/  bind  |=([id=@t cfg=binding:hh] (refusal (apply:hd db [%bind id cfg] ~2000.1.1)))
  =/  reused  `(unit @t)``'Retired binding ids cannot be reused'
  ;:  weld
      (expect-eq !>(reused) !>((bind 'gone' fresh)))
      (expect-eq !>(reused) !>((bind 'kept' fresh)))
      %+  expect-eq
        !>(`(unit @t)``'Binding identities are immutable; use a new id')
      !>((bind 'seeded-1' fresh))
      %+  expect-eq
        !>(`(unit @t)``'The hand-- namespace is allocated by register')
      !>((bind 'hand--9' fresh))
      %+  expect-eq
        !>(`(unit @t)``'Binding metadata exceeds its limits')
      !>((bind (fil 3 129 'x') fresh))
  ==
++  test-virtual-reaction-limit-is-per-conversation
  =/  row=observation:hh  ['a' 'unaddressed/reaction/0v1' '~zod' 'feedback' ~2026.12.7 %completed]
  =/  db  *state:hh
  =.  observations.db
    %-  my
    :~  [`@uv`1 row]
        [`@uv`2 row(event 'unaddressed/reaction/0v2')]
        [`@uv`3 row(event 'unaddressed/reaction/0v3')]
        [`@uv`4 row(binding 'b', event '~zod/other', at ~2026.12.8)]
    ==
  =/  again  (~(put by observations.db) 0v5 row(event '~zod/here', at ~2026.12.9))
  %-  expect
  !>  ?&  !(admit-reaction:hd db 'a')
          (admit-reaction:hd db 'b')
          (admit-reaction:hd db(observations again) 'a')
          %+  admit-reaction:hd  db(observations (~(put by again) 0v5 row(event 'unaddressed/owner/channel-0v6', at ~2026.12.10)))
          'a'
      ==
--
