/-  c=harness-cron, hh=harness-hand, h=harness, *harness-store
/+  *test, schedule=harness-schedule, hd=harness-hand, ht=harness-tools, storage=harness-store,
    acp=harness-acp
|%
++  ix
  |=  db=state:hh
  ^-  indexed:hh
  [db (reindex:hd db)]
++  source
  ^-  binding:hh
  ['fixture-chat' 'room/launch' 'source' ~['alice'] &]
++  action
  ^-  $>(%add action:c)
  :*  %add  0v1  'source-binding'  'alice'  %prompt
      %-  pairs:enjs:format
      :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check launch status']
          ['runs' %s '2']
      ==
  ==
++  job
  ^-  schedule:c
  (create:schedule action source ~[%web] ~2026.9.9)
++  test-only-success-advances-the-checkpoint-and-quiet-checks-keep-the-last-report
  =/  first  (settled:schedule ~ [%reply (fil 3 8.192 'x')] ~2026.9.9 &)
  =/  quiet  (settled:schedule first [%silent 'NO_REPLY'] ~2026.9.10 |)
  ?>  ?&  ?=(^ first)  ?=(^ quiet)  ==
  ;:  weld
      (expect !>((lth (met 3 report.u.first) 4.128)))
      (expect-eq !>(report.u.first) !>(report.u.quiet))
      (expect-eq !>(~2026.9.10) !>(checked.u.quiet))
      (expect-eq !>(quiet) !>((settled:schedule quiet [%reply 'partial'] ~2026.9.11 |)))
      (expect-eq !>(quiet) !>((settled:schedule quiet [%failure 'error'] ~2026.9.11 |)))
      (expect-eq !>(quiet) !>((settled:schedule quiet [%cancelled 'stop'] ~2026.9.11 |)))
  ==
++  test-maintenance-follows-invalidation-and-the-armed-deadline
  =/  job  job
  =/  jobs  (my ~[[0v1 job]])
  ;:  weld
      (expect !>(!(maintenance-needed:schedule jobs `next.job ~2026.9.9 |)))
      (expect !>((maintenance-needed:schedule jobs `next.job ~2026.9.9 &)))
      (expect !>((maintenance-needed:schedule jobs `next.job next.job |)))
      (expect !>((maintenance-needed:schedule jobs `next.job (add next.job ~s1) |)))
      (expect !>((maintenance-needed:schedule jobs ~ ~2026.9.9 |)))
  ==
++  test-only-source-sessions-invalidate-a-job
  =/  j  job
  =/  ledger  (ix *state:hh)
  =/  changed
    |=  [job=schedule:c sid=session-id:h]
    =/  old  (my ~[[sid `session:h`[~ 1]]])
    =/  new  (my ~[[sid `session:h`[~ 2]]])
    (work-changed:schedule (my ~[[0v1 job]]) ~2026.9.9 old new ledger ledger)
  ;:  weld
      (expect !>(!(changed j 'unrelated')))
      (expect !>((changed j sid.j)))
      (expect !>(!(changed j run-sid.j)))
      (expect !>((changed j(state %complete) sid.j)))
      (expect !>(!(changed j(state %paused) sid.j)))
      (expect !>(!(changed j(state %cancelled) sid.j)))
  ==
++  test-source-removal-and-binding-revocation-invalidate-before-the-deadline
  =/  j  job
  =/  source  source
  =/  jobs  (my ~[[0v1 j]])
  =/  old  (my ~[[sid.j `session:h`[~ 1]]])
  =/  db=state:hh  *state:hh
  =.  bindings.db  (my ~[[binding.j source]])
  =/  disabled  db(bindings (my ~[[binding.j source(enabled |)]]))
  ;:  weld
      (expect !>((work-changed:schedule jobs ~2026.9.9 old ~ (ix db) (ix db))))
      (expect !>((work-changed:schedule jobs ~2026.9.9 old old (ix db) (ix disabled))))
  ==
++  test-only-a-change-in-readiness-can-break-busy-backoff
  =/  j  job
  =/  jobs  (my ~[[0v1 j]])
  =/  published
    |=  [sid=session-id:h status=delivery-state:hh]
    =/  pub=publication:hh
      :*  0v9  sid  hand.j  destination.j  sid  %reply  'ok'  status  'worker'  ''  ~
      ==
    =/  db=state:hh  *state:hh
    (ix db(outbox (my ~[[0v9 pub]])))
  =/  claimed  (published run-sid.j %claimed)
  =/  sent  (published run-sid.j %delivered)
  =/  changed
    |=  [now=@da a=indexed:hh b=indexed:hh]
    (work-changed:schedule jobs now ~ ~ a b)
  ;:  weld
      (expect !>(!(changed next.j (published 'guest' %claimed) (published 'guest' %delivered))))
      (expect !>(!(changed next.j claimed (published run-sid.j %uncertain))))
      (expect !>(!(changed (sub next.j ~s31) claimed sent)))
      (expect !>((changed (sub next.j ~s29) claimed sent)))
      (expect !>((changed next.j sent claimed)))
      (expect !>((changed (add next.j ~s1) claimed sent)))
  ==
++  test-overdue-busy-job-respects-backoff-until-receipt-or-wake
  =/  job  job
  =/  jobs  (my ~[[0v1 job]])
  =/  now  (add next.job ~s1)
  =/  retry  (add now ~s30)
  ;:  weld
      (expect !>(!(maintenance-needed:schedule jobs `retry now |)))
      (expect !>((maintenance-needed:schedule jobs `retry now &)))
      (expect !>((maintenance-needed:schedule jobs `retry retry |)))
  ==
++  test-settled-jobs-do-not-sweep-on-reads-but-still-invalidate
  =/  job  job
  =/  jobs  (my ~[[0v1 job(state %complete)] [0v2 job(state %cancelled)] [0v3 job(state %paused)]])
  ;:  weld
      (expect !>(!(maintenance-needed:schedule jobs ~ ~2026.9.10 |)))
      (expect !>((maintenance-needed:schedule jobs ~ ~2026.9.10 &)))
      (expect !>(!(maintenance-needed:schedule ~ ~ ~2026.9.10 |)))
      (expect !>((maintenance-needed:schedule ~ `~2026.9.11 ~2026.9.10 &)))
  ==
++  test-scheduler-has-no-tlon-dependency
  =/  job  job
  ;:  weld
      (expect-eq !>('fixture-chat') !>(hand.job))
      (expect-eq !>('room/launch') !>(destination.job))
      (expect-eq !>('source-binding') !>(binding.job))
      (expect-eq !>('alice') !>(actor.job))
      (expect-eq !>(`%harness) !>((tool-hand:ht 'cron_add')))
  ==
++  test-unknown-actor-and-disabled-binding-rejected
  =/  action  action
  =/  source  source
  =/  wrong  (mule |.((create:schedule action(actor 'mallory') source ~ ~2026.9.9)))
  =/  disabled  (mule |.((create:schedule action source(enabled |) ~ ~2026.9.9)))
  (expect !>(&(?=(%| -.wrong) ?=(%| -.disabled))))
++  test-reminder-cannot-change-hand-destination
  =/  action  action
  =/  args
    %-  pairs:enjs:format
    :~  ['at' %s '2026-09-10T10:00:00-05:00']  ['destination' %s 'another-room']
        ['text' %s 'literal text']
    ==
  =/  wrong  (mule |.((create:schedule action(kind %reminder, args args) source ~ ~2026.9.9)))
  (expect !>(?=(%| -.wrong)))
++  test-valid-reminder-keeps-timezone-and-literal-body
  =/  action  action
  =/  args
    %-  pairs:enjs:format
    :~  ['at' %s '2026-09-10T10:00:00-05:00']  ['destination' %s 'room/launch']
        ['text' %s '/cancel is literal reminder text']
    ==
  =/  out  (create:schedule action(kind %reminder, args args) source ~ ~2026.9.9)
  ;:  weld
      (expect-eq !>(%reminder) !>(kind.out))
      (expect-eq !>('UTC-05:00') !>(timezone.out))
      (expect-eq !>('/cancel is literal reminder text') !>(prompt.out))
      (expect-eq !>(`1) !>(remaining.out))
  ==
++  test-reminder-destination-defaults-to-source
  =/  action  action
  =/  args
    %-  pairs:enjs:format
    :~  ['at' %s '2035-03-13T09:00:00+09:00']  ['text' %s 'Visa renewal is due tomorrow']
    ==
  =/  out  (create:schedule action(kind %reminder, args args) source ~ ~2026.9.9)
  ;:  weld
      (expect-eq !>('room/launch') !>(destination.out))
      (expect-eq !>(~2035.3.13) !>(next.out))
      (expect-eq !>('UTC+09:00') !>(timezone.out))
  ==
++  test-schedule-kinds-share-the-authorized-source-and-run-identity
  =/  action  action
  =/  once
    (pairs:enjs:format ~[['at' %s '2026-09-10T10:00:00Z'] ['prompt' %s 'One-time work']])
  =/  reminder
    %-  pairs:enjs:format
    :~  ['at' %s '2026-09-10T10:00:00Z']  ['destination' %s 'room/launch']
        ['text' %s 'Literal reminder']
    ==
  =/  variants=(list action:c)
    ~[action action(args once) action(kind %reminder, args reminder)]
  %+  roll  variants
  |=  [variant=action:c checks=tang]
  =/  out  (create:schedule variant source ~[%web %workspace] ~2026.9.9)
  ;:  weld
      checks
      (expect-eq !>('room/launch') !>(destination.out))
      (expect-eq !>('source') !>(sid.out))
      (expect-eq !>('schedule-0v1') !>(run-sid.out))
      (expect-eq !>(`(list tool-grant:h)`~[%web %workspace]) !>(tools.out))
      (expect-eq !>(%active) !>(state.out))
      (expect-eq !>('') !>(reason.out))
      (expect-eq !>(`(unit @uv)`~) !>(last.out))
      (expect-eq !>((fingerprint:schedule variant)) !>(fingerprint.out))
  ==
++  test-downtime-coalesces-and-run-budget-terminates
  =/  once  (advance:schedule job 0v1 ~2026.9.10..12.00.30)
  =/  done  (advance:schedule once 0v2 ~2026.9.10..12.02.00)
  ;:  weld
      (expect-eq !>(`1) !>(remaining.once))
      (expect-eq !>(~2026.9.10..12.01.00) !>(next.once))
      (expect-eq !>(%complete) !>(state.done))
      (expect-eq !>(`0) !>(remaining.done))
  ==
++  test-one-time-work-uses-exact-time-and-completes-once
  =/  action  action
  =/  args
    %-  pairs:enjs:format
    :~  ['at' %s '2026-09-10T10:02:17-05:00']
        ['prompt' %s 'Fetch the confirmed quote and finish the home task.']
    ==
  =/  once  (create:schedule action(args args) source ~[%workspace %curl] ~2026.9.9)
  =/  done  (advance:schedule once 0v3 ~2026.9.10..15.02.18)
  =/  repeat  (mule |.((advance:schedule done 0v4 ~2026.9.11)))
  ;:  weld
      (expect-eq !>(%prompt) !>(kind.once))
      (expect-eq !>(~2026.9.10..15.02.17) !>(next.once))
      (expect-eq !>('UTC-05:00') !>(timezone.once))
      (expect-eq !>(`1) !>(remaining.once))
      (expect-eq !>(%complete) !>(state.done))
      (expect-eq !>(`0) !>(remaining.done))
      (expect !>(?=(%| -.repeat)))
      (expect-eq !>(`%harness) !>((tool-hand:ht 'schedule_once')))
  ==
++  test-one-time-work-rejects-invalid-or-past-time
  =/  action  action
  %-  zing
  %+  turn
    ~['2026-09-08T10:00:00Z' '2026-09-10T10:00:00' '2026-09-31T10:00:00Z' '2037-09-10T10:00:00Z']
  |=  at=@t
  =/  args  (pairs:enjs:format ~[['at' %s at] ['prompt' %s 'Work']])
  =/  invalid  (mule |.((create:schedule action(args args) source ~ ~2026.9.9)))
  (expect !>(?=(%| -.invalid)))
++  recurring
  |=  [schedule=@t timezone=@t]
  ^-  json
  %-  pairs:enjs:format
  :~  ['schedule' %s schedule]  ['timezone' %s timezone]  ['prompt' %s 'Morning brief']
      ['runs' %s '3']
  ==
++  test-offset-job-keeps-its-offset-on-every-occurrence
  =/  action  action
  =/  out  (create:schedule action(args (recurring '0 9 * * *' '-06:00')) source ~ ~2026.9.9)
  =/  second  (advance:schedule out 0v1 next.out)
  ::  Downtime past the second occurrence coalesces to the next local 09:00.
  =/  late  (advance:schedule second 0v2 ~2026.9.12)
  ;:  weld
      (expect-eq !>('-06:00') !>(timezone.out))
      (expect-eq !>(~2026.9.9..15.00.00) !>(next.out))
      (expect-eq !>(~2026.9.10..15.00.00) !>(next.second))
      (expect-eq !>(~2026.9.12..15.00.00) !>(next.late))
      %+  expect-eq  !>([%s '-06:00'])
      !>((~(got by (pairs-of (one-json:schedule 0v1 out *indexed:hh ~))) 'timezone'))
  ==
++  test-offset-job-matches-local-calendar-across-the-date-line
  =/  action  action
  =/  west  (create:schedule action(args (recurring '0 23 * * 5' '-06:00')) source ~ ~2026.9.9)
  =/  east  (create:schedule action(args (recurring '30 0 1 * *' '+05:30')) source ~ ~2026.9.9)
  =/  east-again  (advance:schedule east 0v1 next.east)
  ;:  weld
      (expect-eq !>('-06:00') !>(timezone.west))
      (expect-eq !>(~2026.9.12..05.00.00) !>(next.west))
      (expect-eq !>(~2026.9.30..19.00.00) !>(next.east))
      (expect-eq !>(~2026.10.31..19.00.00) !>(next.east-again))
  ==
++  test-edit-to-an-offset-moves-the-next-run
  =/  j  job
  =/  edited  (editable:schedule 0v1 j (recurring '0 9 * * *' '+05:30') ~2026.9.9)
  ;:  weld
      (expect-eq !>('+05:30') !>(timezone.edited))
      (expect-eq !>(~2026.9.9..03.30.00) !>(next.edited))
  ==
++  test-utc-and-zero-offset-jobs-run-as-before
  =/  action  action
  =/  utc  (create:schedule action(args (recurring '0 9 * * *' 'UTC')) source ~ ~2026.9.9)
  =/  zero  (create:schedule action(args (recurring '0 9 * * *' '+00:00')) source ~ ~2026.9.9)
  ;:  weld
      (expect-eq !>('UTC') !>(timezone.utc))
      (expect-eq !>(~2026.9.9..09.00.00) !>(next.utc))
      (expect-eq !>(~2026.9.10..09.00.00) !>(next:(advance:schedule utc 0v1 next.utc)))
      (expect-eq !>('+00:00') !>(timezone.zero))
      (expect-eq !>(next.utc) !>(next.zero))
  ==
++  test-recurring-timezone-accepts-utc-fixed-offset-or-iana-zone
  =/  action  action
  =/  invalid=(list @t)
    :~  'America/Not_A_City'  'PST'  'Z'  'utc'  '+5'  '+05'  '+0500'  'UTC+5'  'UTC+05:00'
        '-00:00'  '+15:00'  '-14:30'  '+05:60'  '05:00'  '+5:00'  ' +05:00'  ''
    ==
  =/  accepted=(list @t)
    ~['+14:00' '-12:00' '+05:45' '+00:00' 'America/Chicago' 'America/Los_Angeles']
  ;:  weld
      %-  expect
      !>  %+  levy  invalid
          |=  timezone=@t
          =/  args  (recurring '0 9 * * *' timezone)
          =/  result  (mule |.((create:schedule action(args args) source ~ ~2026.9.9)))
          ?=(%| -.result)
      %-  expect
      !>  %+  levy  accepted
          |=  timezone=@t
          =/  args  (recurring '0 9 * * *' timezone)
          =/  result  (mule |.((create:schedule action(args args) source ~ ~2026.9.9)))
          ?=(%& -.result)
  ==
++  pairs-of
  |=  value=json
  ^-  (map @t json)
  ?>  ?=(%o -.value)
  p.value
++  test-pending-and-uncertain-work-prevent-overlap-and-clear
  =/  job  job
  =/  db=state:hh  *state:hh
  =.  observations.db  (my ~[[0v1 [run-sid.job 'event' 'alice' 'test' ~2026.9.9 %completed]]])
  =.  outbox.db
    %-  my
    :~  :*  0v1
            :*  0v1  run-sid.job  hand.job  destination.job  run-sid.job  %reply  'answer'
                %uncertain  'worker'  ''  ~
            ==
        ==
    ==
  =/  done  (job-value:schedule job(state %complete, remaining `0, last `0v1))
  ;:  weld
      (expect !>((busy:schedule done (ix db))))
      (expect !>(!(clearable:schedule done (ix db))))
      (expect !>((clearable:schedule done (ix db(outbox ~)))))
  ==
++  test-clearing-unfired-cancelled-job-keeps-budget-unused
  =/  job  job
  (expect !>((clearable:schedule (job-value:schedule job(state %cancelled)) (ix *state:hh))))
++  test-source-binding-scopes-list-results
  =/  job  job
  =/  jobs  (my ~[[0v1 job] [0v2 job(binding 'another-binding')]])
  =/  result  (list-json:schedule jobs (ix *state:hh) `'source-binding' ~)
  ?>  ?=(%a -.result)
  (expect-eq !>(1) !>((lent p.result)))
++  test-schedules-strip-recursion-delegation-and-administration
  %+  expect-eq
    !>(`(list tool-grant:h)`~[%web %workspace])
  !>((scheduled-tools:ht ~[%cron %subagents %admin %web %workspace]))
++  test-management-is-owner-or-same-binding-and-actor
  ;:  weld
      (expect !>((accessible:schedule job & 'owner-dm' '~zod')))
      (expect !>((accessible:schedule job | 'source-binding' 'alice')))
      (expect !>(!(accessible:schedule job | 'source-binding' 'bob')))
      (expect !>(!(accessible:schedule job | 'other-room' 'alice')))
      (expect !>((tool-granted:ht 'cron_update' ~[%cron])))
      (expect !>(!(tool-granted:ht 'cron_retry' (scheduled-tools:ht ~[%cron %web]))))
  ==
++  test-edit-keeps-identity-history-and-grants
  =/  j  job
  =.  last.j  `0v9
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Check the deployment status']  ['runs' %s '5']
    ==
  =/  edited  (editable:schedule 0v1 j args ~2026.9.9)
  =/  invalid
    %-  mule
    |.  %:  editable:schedule
          0v1
          j
          (pairs:enjs:format ~[['at' %s '2026-09-08T00:00:00Z'] ['prompt' %s 'Past']])
          ~2026.9.9
        ==
  ;:  weld
      (expect-eq !>(binding.j) !>(binding.edited))
      (expect-eq !>(run-sid.j) !>(run-sid.edited))
      (expect-eq !>(last.j) !>(last.edited))
      (expect-eq !>(tools.j) !>(tools.edited))
      (expect-eq !>(fingerprint.j) !>(fingerprint.edited))
      (expect-eq !>(`5) !>(remaining.edited))
      (expect-eq !>(~2026.9.9..09.00.00) !>(next.edited))
      (expect !>(?=(%| -.invalid)))
  ==
++  test-retry-requires-failed-execution-and-settled-delivery
  =/  j  job
  =.  last.j  `0v9
  =/  db=state:hh  *state:hh
  =/  obs=observation:hh  [run-sid.j 'event' actor.j prompt.j ~2026.9.9 %failed]
  =/  pub=publication:hh
    :*  0v9  run-sid.j  hand.j  destination.j  run-sid.j  %failure  'Authentication failed'
        %delivered  'worker'  'post'  ~
    ==
  =.  observations.db  (my ~[[0v9 obs]])
  =.  outbox.db  (my ~[[0v9 pub]])
  =/  value  (job-value:schedule j)
  ;:  weld
      (expect !>((retryable:schedule value (ix db))))
      (expect !>((retryable:schedule value(state %complete, remaining `0) (ix db))))
      (expect !>(!(retryable:schedule value(state %cancelled) (ix db))))
      (expect !>(!(retryable:schedule value(kind %reminder) (ix db))))
      (expect !>(!(retryable:schedule value (ix db(outbox ~)))))
      %-  expect
      !>(!(retryable:schedule value (ix db(observations (my ~[[0v9 obs(phase %completed)]])))))
      (expect !>(!(retryable:schedule value (ix db(outbox (my ~[[0v9 pub(kind %reply)]]))))))
      (expect !>(!(retryable:schedule value (ix db(outbox (my ~[[0v9 pub(status %pending)]]))))))
      (expect !>(!(retryable:schedule value (ix db(outbox (my ~[[0v9 pub(status %claimed)]]))))))
      (expect !>(!(retryable:schedule value (ix db(outbox (my ~[[0v9 pub(status %uncertain)]]))))))
  ==
++  test-a-silent-run-frees-its-schedule-and-is-not-a-failed-run
  =/  j  job
  =/  bound
    %:  apply:hd
      *state:hh
      [%bind run-sid.j [hand.j destination.j run-sid.j ~[actor.j] &]]
      ~2026.9.9
    ==
  ?>  ?=(%& -.bound)
  =/  seen
    (apply:hd db.p.bound [%observe run-sid.j 'event' actor.j prompt.j] ~2026.9.9)
  ?>  ?=(%& -.seen)
  =/  input  (input-id:hd run-sid.j 'event')
  =/  running  (start:hd db.p.seen run-sid.j input)
  =/  silent  (finish-silent:hd running run-sid.j %completed)
  =/  value  (job-value:schedule j(last `input))
  ;:  weld
      (expect !>((busy:schedule value (ix running))))
      (expect !>(!(busy:schedule value (ix silent))))
      (expect !>(!(retryable:schedule value (ix silent))))
      (expect !>((clearable:schedule value(state %cancelled) (ix silent))))
  ==
::  A recurring job's runs are optional. Without them it repeats until it
::  is cancelled; with them they limit it as before, with no upper bound.
::
++  without-runs
  ^-  json
  %-  pairs:enjs:format
  :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check launch status']
  ==
++  with-runs
  |=  runs=json
  ^-  json
  %-  pairs:enjs:format
  :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check launch status']
      ['runs' runs]
  ==
++  unlimited-job
  ^-  schedule:c
  =/  action  action
  (create:schedule action(args without-runs) source ~[%web] ~2026.9.9)
::  Advance a job once a minute, n times, from its first run.
++  run-times
  |=  [job=schedule:c n=@ud]
  ^-  schedule:c
  =/  at  next.job
  =/  i  0
  |-
  ?:  =(i n)  job
  $(job (advance:schedule job (add 0v100 i) at), at (add at ~m1), i +(i))
++  test-a-schedule-without-runs-repeats-past-100-runs-and-never-completes
  =/  job  unlimited-job
  =/  later  (run-times job 150)
  ;:  weld
      (expect-eq !>(%active) !>(state.job))
      (expect-eq !>(`(unit @ud)`~) !>(remaining.job))
      (expect-eq !>(%active) !>(state.later))
      (expect-eq !>(`(unit @ud)`~) !>(remaining.later))
      (expect !>((gth next.later next.job)))
  ==
++  test-a-count-above-100-is-accepted-and-honored
  =/  action  action
  =/  job  (create:schedule action(args (with-runs [%s '250'])) source ~ ~2026.9.9)
  =/  almost  (run-times job 249)
  =/  done  (run-times almost 1)
  =/  again  (mule |.((advance:schedule done 0v9 ~2027.1.1)))
  ;:  weld
      (expect-eq !>(`250) !>(remaining.job))
      (expect-eq !>(%active) !>(state.almost))
      (expect-eq !>(`1) !>(remaining.almost))
      (expect-eq !>(%complete) !>(state.done))
      (expect-eq !>(`0) !>(remaining.done))
      (expect !>(?=(%| -.again)))
  ==
::  The ceiling keeps a listed count an exact JSON number.
++  test-the-count-ceiling-is-accepted-and-one-above-it-is-refused
  =/  action  action
  =/  ceiling  [%s (crip (a-co:co max-runs:schedule))]
  =/  above  [%s (crip (a-co:co +(max-runs:schedule)))]
  =/  created  (create:schedule action(args (with-runs ceiling)) source ~ ~2026.9.9)
  =/  edited  (editable:schedule 0v1 job (with-runs ceiling) ~2026.9.9)
  =/  too-many  (mule |.((create:schedule action(args (with-runs above)) source ~ ~2026.9.9)))
  =/  edit-too-many  (mule |.((editable:schedule 0v1 job (with-runs above) ~2026.9.9)))
  ;:  weld
      (expect-eq !>(1.000.000) !>(max-runs:schedule))
      (expect-eq !>(`1.000.000) !>(remaining.created))
      (expect-eq !>(`1.000.000) !>(remaining.edited))
      (expect !>(?=(%| -.too-many)))
      (expect !>(?=(%| -.edit-too-many)))
  ==
++  test-a-zero-or-non-number-count-is-refused
  =/  action  action
  =/  refused=(list json)
    :~  [%s '0']  [%s '00']  [%s '']  [%s 'three']  [%s '-1']  [%s '1.5']  [%s '1,000']
        [%s ' 3']  [%s '3 ']  [%n '3']  ~  [%b &]
    ==
  ;:  weld
      %-  expect
      !>  %+  levy  refused
          |=  runs=json
          =/  result  (mule |.((create:schedule action(args (with-runs runs)) source ~ ~2026.9.9)))
          ?=(%| -.result)
      %-  expect
      !>  %+  levy  refused
          |=  runs=json
          =/  result  (mule |.((editable:schedule 0v1 job (with-runs runs) ~2026.9.9)))
          ?=(%| -.result)
  ==
++  test-cancelling-and-clearing-a-job-without-a-limit
  =/  job  unlimited-job
  =/  ran  (run-times job 3)
  =/  db=state:hh  *state:hh
  =.  observations.db
    (my ~[[(need last.ran) [run-sid.ran 'event' 'alice' 'test' ~2026.9.9 %completed]]])
  =/  unfired  (job-value:schedule job(state %cancelled))
  =/  cancelled  (job-value:schedule ran(state %cancelled))
  =/  paused  (job-value:schedule ran(state %paused))
  ;:  weld
      (expect !>((clearable:schedule unfired (ix *state:hh))))
      (expect !>((clearable:schedule cancelled (ix db))))
      (expect !>(!(clearable:schedule paused (ix db))))
      (expect !>(!(clearable:schedule (job-value:schedule ran) (ix db))))
      ::  Stopping keeps no limit; it is not a used-up count.
      (expect-eq !>(`(unit @ud)`~) !>(remaining.cancelled))
      (expect-eq !>(`(unit @ud)`~) !>(remaining.paused))
  ==
++  test-editing-adds-and-removes-a-count
  =/  job  unlimited-job
  =/  limited  (editable:schedule 0v1 job (with-runs [%s '5']) ~2026.9.9)
  =/  unlimited  (editable:schedule 0v1 limited without-runs ~2026.9.9)
  =/  ended  (editable:schedule 0v1 (run-times limited 5) without-runs ~2026.9.9)
  ;:  weld
      (expect-eq !>(`5) !>(remaining.limited))
      (expect-eq !>(%active) !>(state.limited))
      (expect-eq !>(`(unit @ud)`~) !>(remaining.unlimited))
      (expect-eq !>(%active) !>(state.unlimited))
      (expect-eq !>(`(unit @ud)`~) !>(remaining.ended))
      (expect-eq !>(%active) !>(state.ended))
  ==
++  test-a-saved-limited-job-advances-exactly-as-before
  ::  Jobs saved before runs became optional hold a count from 1 to 100.
  =/  saved=(list @ud)  ~[1 2 3 99 100]
  %-  zing
  %+  turn  saved
  |=  count=@ud
  =/  saved  `schedule:c`job
  =.  remaining.saved  `count
  =/  last  (run-times saved (dec count))
  =/  done  (run-times last 1)
  ;:  weld
      (expect-eq !>(`count) !>(remaining.saved))
      (expect-eq !>(%active) !>(state.last))
      (expect-eq !>(`1) !>(remaining.last))
      (expect-eq !>(%complete) !>(state.done))
      (expect-eq !>(`0) !>(remaining.done))
      %+  expect-eq  !>((numb:enjs:format count))
      !>((~(got by (pairs-of (one-json:schedule 0v1 saved *indexed:hh ~))) 'remaining'))
  ==
++  test-json-shows-null-for-a-job-without-a-limit
  =/  job  unlimited-job
  =/  remaining
    |=  job=schedule:c
    (~(got by (pairs-of (one-json:schedule 0v1 job *indexed:hh ~))) 'remaining')
  ;:  weld
      (expect-eq !>(`json`~) !>((remaining job)))
      (expect-eq !>(`json`~) !>((remaining (run-times job 120))))
      (expect-eq !>(`json`~) !>((remaining job(state %cancelled))))
      (expect-eq !>((numb:enjs:format 2)) !>((remaining ^job)))
      (expect-eq !>((numb:enjs:format 0)) !>((remaining (run-times ^job 2))))
  ==
::  A job that used its last run keeps 0 when it is then stopped, as an
::  authority change or a cancel does to a completed job.
++  test-a-used-up-job-later-paused-or-cancelled-still-lists-zero
  =/  done  (run-times job 2)
  =/  remaining
    |=  job=schedule:c
    (~(got by (pairs-of (one-json:schedule 0v1 job *indexed:hh ~))) 'remaining')
  ;:  weld
      (expect-eq !>(%complete) !>(state.done))
      (expect-eq !>((numb:enjs:format 0)) !>((remaining done(state %paused))))
      (expect-eq !>((numb:enjs:format 0)) !>((remaining done(state %cancelled))))
  ==
++  test-a-job-without-a-limit-can-retry-a-failed-run
  =/  j  (run-times unlimited-job 1)
  =/  db=state:hh  *state:hh
  =/  obs=observation:hh  [run-sid.j 'event' actor.j prompt.j ~2026.9.9 %failed]
  =/  pub=publication:hh
    :*  (need last.j)  run-sid.j  hand.j  destination.j  run-sid.j  %failure  'Failed'
        %delivered  'worker'  'post'  ~
    ==
  =.  observations.db  (my ~[[(need last.j) obs]])
  =.  outbox.db  (my ~[[(need last.j) pub]])
  (expect !>((retryable:schedule (job-value:schedule j) (ix db))))
++  test-iana-schedule-keeps-local-time-across-dst
  =/  act  action
  =/  out
    %:  create:schedule
      act(args (recurring '0 9 * * 1' 'America/Los_Angeles'))
      source
      ~
      ~2026.3.1
    ==
  =/  second  (advance:schedule out 0v1 next.out)
  ;:  weld
      (expect-eq !>('America/Los_Angeles') !>(timezone.out))
      ::  Monday 2026-03-02 09:00 PST = 17:00Z
      (expect-eq !>(~2026.3.2..17.00.00) !>(next.out))
      ::  Monday 2026-03-09 09:00 PDT = 16:00Z
      (expect-eq !>(~2026.3.9..16.00.00) !>(next.second))
  ==
::  .args with a deliveryMode of .mode.
++  with-mode
  |=  [args=json mode=@t]
  ^-  json
  ?>  ?=(%o -.args)
  [%o (~(put by p.args) 'deliveryMode' [%s mode])]
++  once-args
  (pairs:enjs:format ~[['at' %s '2026-09-10T10:00:00Z'] ['prompt' %s 'Tidy the notes']])
++  reminder-args
  (pairs:enjs:format ~[['at' %s '2026-09-10T10:00:00Z'] ['text' %s 'Stand up']])
++  test-context-mode-is-only-for-recurring-prompts
  =/  parse
    |=  [args=json mode=@t]
    ?>  ?=(%o -.args)
    =.  p.args  (~(put by p.args) 'contextMode' [%s mode])
    (mole |.((isolated:schedule %prompt args |)))
  ;:  weld
      (expect !>(!(isolated:schedule %prompt args:action &)))
      (expect-eq !>(`&) !>((parse args:action 'isolated')))
      (expect-eq !>(`|) !>((parse args:action 'continuous')))
      (expect-eq !>(~) !>((parse args:action 'other')))
      (expect-eq !>(~) !>((parse once-args 'isolated')))
      (expect !>(!(isolated:schedule %reminder reminder-args |)))
  ==
::  A recurring or one-time prompt takes deliveryMode none, announce or
::  nothing, which posts; any other value is refused.
++  test-a-prompt-job-takes-a-delivery-mode
  =/  act  action
  =/  made
    |=  [kind=?(%prompt %reminder) args=json]
    (mule |.(delivery:(create:schedule act(kind kind, args args) source ~ ~2026.9.9)))
  =/  recurring  args.act
  ;:  weld
      (expect-eq !>([%& %announce]) !>((made %prompt recurring)))
      (expect-eq !>([%& %announce]) !>((made %prompt (with-mode recurring 'announce'))))
      (expect-eq !>([%& %none]) !>((made %prompt (with-mode recurring 'none'))))
      (expect-eq !>(|) !>(-:(made %prompt (with-mode recurring 'silent'))))
      (expect-eq !>([%& %announce]) !>((made %prompt once-args)))
      (expect-eq !>([%& %none]) !>((made %prompt (with-mode once-args 'none'))))
      (expect-eq !>(|) !>(-:(made %prompt (with-mode once-args 'quiet'))))
      (expect-eq !>([%& %announce]) !>((made %reminder reminder-args)))
      (expect-eq !>([%& %announce]) !>((made %reminder (with-mode reminder-args 'announce'))))
  ==
::  A literal reminder's text is its only output, so it cannot be silent.
++  test-a-reminder-refuses-delivery-mode-none
  =/  act  action
  =/  args  (with-mode reminder-args 'none')
  =/  made  (mule |.((create:schedule act(kind %reminder, args args) source ~ ~2026.9.9)))
  (expect !>(?=(%| -.made)))
::  An edit and the job record keep a silent job silent, and its listing
::  says so beside the last publication's status.
++  test-a-silent-job-keeps-its-mode-through-an-edit-the-job-record-and-its-listing
  =/  act  action
  =/  silent  (create:schedule act(args (with-mode args.act 'none')) source ~ ~2026.9.9)
  =/  edited  (editable:schedule 0v1 silent (recurring '0 9 * * *' 'UTC') ~2026.9.9)
  =/  row  (pairs-of (one-json:schedule 0v1 silent *indexed:hh ~))
  ;:  weld
      (expect-eq !>(%none) !>(delivery.edited))
      (expect-eq !>('0 9 * * *') !>(expression.edited))
      (expect-eq !>(%none) !>(delivery:(job-value:schedule silent)))
      (expect-eq !>(`[%s 'none']) !>((~(get by row) 'deliveryMode')))
      (expect-eq !>(`~) !>((~(get by row) 'delivery')))
      %+  expect-eq  !>(`[%s 'announce'])
      !>((~(get by (pairs-of (one-json:schedule 0v1 job *indexed:hh ~))) 'deliveryMode'))
  ==
::  An ACP client learns from initialize that the scheduler takes a
::  delivery mode, before it creates a task that posts nothing.
++  test-tool-limits-apply-to-both-discovery-and-dispatch
  =/  grants=(list tool-grant:h)  ~[%limited %web %memory-read %lcm-read]
  =/  defs  (tool-defs:ht grants)
  ?>  ?=(%a -.defs)
  =/  names  (silt (turn p.defs def-name:ht))
  =/  read=tool-call:h  ['id' 'memory' '{"operation":"read"}']
  =/  save=tool-call:h  ['id' 'memory' '{"operation":"save"}']
  ;:  weld
      (expect-eq !>((silt ~['memory' 'web_search' 'http_fetch' 'lcm_read'])) !>(names))
      (expect !>((call-granted:ht read grants ~)))
      (expect !>(!(call-granted:ht save grants ~)))
      (expect !>(!(tool-granted:ht 'lcm_search' grants)))
      (expect !>(!(tool-granted:ht 'tlon_workspace_list' ~[%limited %tlon])))
      (expect !>(!(tool-granted:ht 'call_mcp_tool' grants)))
      (expect !>(!(tool-granted:ht 'calculate' ~[%limited])))
      (expect-eq !>(`json`[%a ~]) !>((tool-defs:ht ~[%limited])))
  ==
++  test-tool-limits-cannot-grant-a-missing-family
  =/  args  (pairs:enjs:format ~[['toolLimit' %a ~[[%s 'web']]]])
  =/  denied  (mule |.((limit-tools:schedule args ~[%tlon])))
  ;:  weld
      (expect !>(?=(%| -.denied)))
      %+  expect-eq
        !>(`(list tool-grant:h)`~[%limited %web])
      !>((limit-tools:schedule args ~[%web %tlon]))
  ==
++  test-initialize-advertises-schedule-capabilities
  =/  result  ~(acp-initialize-result acp ~zod)
  ?>  ?=(%o -.result)
  =/  meta  (~(got by p.result) '_meta')
  ?>  ?=(%o -.meta)
  =/  cron  (~(got by p.meta) 'harness/cron')
  ?>  ?=(%o -.cron)
  =/  caps=(list @t)  ~['prompt' 'reminder' 'silent' 'tool-limit' 'context-mode']
  %+  expect-eq
    !>(`json`[%a (turn caps |=(cap=@t `json`[%s cap]))])
  !>((~(got by p.cron) 'capabilities'))
--
