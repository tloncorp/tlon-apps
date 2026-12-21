::  Exercise the actual %egg-any entry points without delivering their effects.
/-  *harness-store, t=harness-tlon, hh=harness-hand, cr=harness-cron, n=notes
/-  r=harness-runner, h=harness, adapter=harness-adapter, wc=harness-work-control
/-  sa=steward-automation
/+  runner=harness-runner, native=harness-notes, corpus-lib=harness-corpus
/+  automation=harness-tlon-automation, scheduler=harness-schedule
/+  *test-agent, restore=harness-restore, hd=harness-hand, local=harness-local-mcp
/=  cron  /tests-integration/harness-schedule
/=  observed  /tests/harness-observe
/=  tasks  /tests/harness-tlon-automation
/=  transport  /tests-integration/harness-runner
/=  ledger  /tests/harness-hand
/=  notes  /tests-integration/harness-notes
/=  commands  /tests-integration/harness-work-control
/=  head  /app/harness
/=  hand  /app/harness-tlon
|%
++  today  ~2026.12.16
++  egg
  |=  old=vase
  ^-  vase
  =/  live  *$>(%live egg:gall)
  !>(`egg-any:gall`[%20 live(+.old-state old)])
::
++  backup
  ^-  current-state
  =/  bak  *current-state
  =.  sessions.bak  (my ~[['dm' [~[[%llm-requested 1 %turn]] 2]]])
  =.  timers.bak  (my ~[[['dm' %wake] [(add today ~h1) ~ 'hello']]])
  =.  acp-through.bak  (my ~[['harness' 500]])
  =.  book.workspace-notes.bak  `[~zod %notes]
  =.  connected.workspace-notes.bak  &
  =.  skills.bak  (my ~[['test' ['description' 'body']]])
  =.  api-key.bak  'old'
  bak
::
++  start
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init %harness head)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now today)))
  (set-scry-gate (restore-reads ~))
::
++  restore-reads
  |=  owner=(unit @p)
  |=  p=path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness-tlon @ %restore %noun ~] p)  `!>(`(unit @uv)``0v42)
  ?:  ?=([%gx @ %harness-tlon @ %restore %plan %noun ~] p)
    =/  saved  *state-14:t
    =/  edit  *task-edit:t
    =.  owner.policy.saved  `~nec
    =.  edits.automation.saved  (my ~[[0v2 edit(owner ~nec, steps ~[[%pause 0v9]])]])
    `!>(`plan:restore`[(holds:restore saved) ~])
  ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] p)
    `!>(%*(. *peer-trust:t owner.policy owner))
  ?:  ?=([%gu @ %harness-tlon *] p)  `!>(&)
  ?:  ?=([%gx @ %harness-tlon @ %authority *] p)
    `!>(`hand-authority:adapter`[| ~])
  `!>(|)
::
++  test-a-future-tlon-job-stays-active-until-the-restored-hand-can-authorize-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  bak  fixture:cron
  =/  job  (tlon-job:cron ~nec owner-dm:cron)
  =.  next.job  (add today ~h1)
  =.  schedules.bak  (my ~[[0v1 job]])
  =.  bindings.hands.bak
    %-  my
    :~  ['source-binding' ['tlon' owner-dm:cron 'source' ~['~nec'] &]]
        ['schedule-0v1' ['tlon' owner-dm:cron 'schedule-0v1' ~['~nec'] &]]
    ==
  ;<  ~  bind:m  start
  ;<  *  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  ;<  saved=vase  bind:m  get-save
  =/  db  !<(current-state saved)
  ;<  ~  bind:m  (ex-equal !>((~(got by schedules.db) 0v1)) !>(job))
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.db) !>(`+(today)))
  =/  lanes  (my ~[['source' (tlon-lane:cron ~nec owner-dm:cron ~)]])
  ;<  ~  bind:m  (set-scry-gate (tlon-scry:cron lanes))
  ;<  ~  bind:m  (wait ~s1)
  ;<  *  bind:m  (do-arvo /schedules/(scot %da +(today)) [%behn %wake ~])
  ;<  awake=vase  bind:m  get-save
  =/  after  !<(current-state awake)
  (ex-equal !>((~(got by schedules.after) 0v1)) !>(job))
::
++  test-replaying-an-applied-interval-edit-keeps-its-anchor
  %-  eval-mare
  =/  bak  *state-14:t
  =.  owner.policy.bak  `~nec
  =/  job  (~(got by schedules:tasks) 0v1)
  =/  prior  *task-names:t
  =.  every.prior  `[~h1 now:tasks '0 * * * *']
  =.  names.automation.bak  (my ~[[0v1 prior]])
  =/  task  *task:v1:sa
  =.  schedule.task  `[%every `~m15 ~]
  =/  =edit:v1:sa  [%update '0v1' task]
  =/  planned  (plan:tasks edit names.automation.bak)
  ?>  ?=(%& -.planned)
  =/  pending  p.planned
  ?>  ?=([[%edit *] ~] steps.pending)
  =/  applied  (editable:scheduler 0v1 job args.i.steps.pending now:tasks)
  =.  edits.automation.bak  (my ~[[0v9 pending(steps ~)]])
  =/  saved  (my ~[[0v1 applied]])
  =/  later  (add now:tasks ~m7)
  =/  db  (hand:restore bak saved later)
  =/  retry
    %:  plan:automation  edit  0v9  later  ~nec  saved  names.automation.db
      binding:tasks  can-fail:tasks
    ==
  ?>  ?=(%& -.retry)
  =/  unapplied  (hand:restore bak schedules:tasks later)
  %+  ex-equal
    !>([names.p.retry names.automation.unapplied])
  !>([names.pending names.automation.bak])
::
++  test-an-unconfirmed-stop-pauses-the-job-and-fences-its-run-binding
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  bak  backup
  =/  job  *schedule:cr
  =.  job
    %=  job
      hand  'tlon'
      actor  '~nec'
      run-sid  'schedule-0v9'
      state  %active
      next  (add today ~h1)
    ==
  =.  schedules.bak  (my ~[[0v9 job]])
  =.  bindings.hands.bak
    (my ~[['schedule-0v9' ['tlon' 'dm/~nec' 'schedule-0v9' ~['~nec'] &]]])
  ;<  ~  bind:m  start
  ;<  sent=(list card)  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  ~  bind:m  (ex-cards sent ~[(ex-poke-wire /restore/0v42)])
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  ;<  saved=vase  bind:m  get-save
  =/  db  !<(current-state saved)
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.db) 0v9)) !>(%paused))
  (ex-equal !>(enabled:(~(got by bindings.hands.db) 'schedule-0v9')) !>(|))
::
++  test-no-head-effects-until-the-hand-commits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  before=vase  bind:m  get-save
  ;<  sent=(list card)  bind:m  (do-poke %egg-any (egg !>(backup)))
  ;<  ~  bind:m  (ex-cards sent ~[(ex-poke-wire /restore/0v42)])
  ;<  staged=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal staged before)
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  ;<  cards=(list card)  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  =/  notices
    %+  murn  (told:observed cards)
    |=  [name=@t fields=(map @t json)]
    ?.  =('harness.scheduler.loaded' name)  ~
    (~(get by fields) 'source')
  ;<  ~  bind:m  (ex-equal !>(notices) !>(~[[%s 'restore']]))
  ;<  saved=vase  bind:m  get-save
  ;<  receipt=cage  bind:m  (got-peek /x/restore)
  ;<  ~  bind:m  (ex-equal q.receipt !>(`(unit @uv)``0v42))
  =/  db  !<(current-state saved)
  =/  ses  (~(got by sessions.db) 'dm')
  ;<  ~  bind:m
    %+  ex-equal
      !>  ?&  =(skills.db skills:backup)
              ?=([[%cancelled *] *] log.ses)
              =(~ acp-through.db)
              =('old' api-key.db)
              !connected.workspace-notes.db
              (lien cards |=(c=card ?=([%pass [%timer %dm %wake ~] %arvo %b %wait *] c)))
              (lien cards |=(c=card ?=([%pass [%artifact-notes %book ~] %agent * %watch *] c)))
              (lien cards |=(c=card ?=([%pass [%acp %watch ~] %agent * %watch *] c)))
          ==
    !>(&)
  (ex-fail (do-poke %egg-any (egg !>(backup))))
::
++  test-only-the-restored-owner-learns-the-imported-skill-names
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sponsor=@p  ~sampel-palnet
  =/  moon=@p  (add sponsor (bex 32))
  ;<  ~  bind:m  start
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our moon, src moon)))
  ;<  ~  bind:m  (set-scry-gate (restore-reads `sponsor))
  =/  data  *$>(%live egg:gall)
  =.  data  data(p.beak moon, +.old-state !>(backup))
  ;<  *  bind:m  (do-poke %egg-any !>(`egg-any:gall`[%20 data]))
  ;<  ~  bind:m  (set-scry-gate (restore-reads `~nec))
  ;<  cards=(list card)  bind:m  (do-agent /restore/0v42 [moon %harness-tlon] [%poke-ack ~])
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (lien cards |=(c=card ?=([%pass [%peer-access %refresh ~] *] c)))
              (lien cards |=(c=card ?=([%pass * %agent * %poke %harness-access-0 *] c)))
          ==
    !>([& |])
  ;<  sent=(list card)  bind:m  (do-poke %harness-action-1 !>(`action:h`[%peer-refresh ~]))
  ;<  db=current-state  bind:m  get-state:notes
  =/  grant  (~(got by announced-access.db) ~nec)
  %+  ex-equal
    !>  :*  (lien sent |=(c=card ?=([%pass * %agent [%~nec *] %poke %harness-access-0 *] c)))
            (~(has in inflows.grant) 'test')
            (~(has by announced-access.db) sponsor)
        ==
  !>([& & |])
::
++  test-refusal-keeps-the-live-head
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  before=vase  bind:m  get-save
  ;<  *  bind:m  (do-poke %egg-any (egg !>(backup)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack `~[leaf+"refused"]])
  ;<  saved=vase  bind:m  get-save
  (ex-equal saved before)
::
++  test-remote-wrong-agent-and-unpaired-eggs-are-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  =/  dead  !>(`egg-any:gall`[%20 %nuke ~ ~])
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any dead))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~nec, src ~nec)))
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any (egg !>(backup))))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod)))
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any (egg !>(backup))))
  ;<  ~  bind:m  (set-src ~zod)
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any (egg !>(*state-14:t))))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(`(unit @uv)`~)))
  (ex-fail (do-poke %egg-any (egg !>(backup))))
::
++  test-a-fresh-moon-can-restore-its-configured-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  parent=@p  ~sampel-palnet
  =/  moon=@p  (add parent (bex 32))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our moon, src moon, now today)))
  ;<  ~  bind:m  (set-scry-gate |=(p=path ?:(?=([%j *] p) `!>(parent) `!>(|))))
  ;<  *  bind:m  (do-load hand `!>(*state-14:t))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  saved=vase  bind:m  get-save
  =/  live  !<(state-14:t saved)
  ;<  ~  bind:m  (ex-equal !>(owner.policy.live) !>(`parent))
  =/  bak  live(owner.policy `~nec)
  =/  data  *$>(%live egg:gall)
  =.  data  data(p.beak moon, +.old-state !>(bak))
  =/  payload  !>(`egg-any:gall`[%20 data])
  ;<  *  bind:m  (do-poke %egg-any payload)
  ;<  cg=cage  bind:m  (got-peek /x/restore)
  =/  ticket  (need !<((unit @uv) q.cg))
  ;<  ~  bind:m  (set-scry-gate |=(p=path ?:(?=([%j *] p) `!>(parent) `!>(&))))
  ;<  *  bind:m  (do-poke %harness-restore !>([ticket *schedules:cr]))
  ;<  saved=vase  bind:m  get-save
  =/  restored  !<(state-14:t saved)
  (ex-equal !>(owner.policy.restored) !>(`~nec))
::
++  test-an-enabled-backup-cannot-override-a-local-lens-opt-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  live  *state-14:t
  =.  owner.policy.live  `~nec
  ;<  ~  bind:m  (ex-equal !>((fresh-hand:restore live)) !>(&))
  =.  lens.live  [| `~nec today ~ '']
  =/  bak  live(enabled.lens &)
  ;<  *  bind:m  (do-load hand `!>(live))
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any (egg !>(bak))))
  ;<  saved=vase  bind:m  get-save
  =/  db  !<(state-14:t saved)
  (ex-equal !>(lens.db) !>(lens.live))
::
++  test-tlon-reboots-from-the-restore-boundary
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init %harness-tlon hand)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now today)))
  ;<  before=vase  bind:m  get-save
  =/  bak  *state-14:t
  =/  used  bak(post-proofs (malt ~[[0v1 today]]))
  ;<  ~  bind:m  (ex-equal !>((fresh-hand:restore used)) !>(|))
  =.  invite-allowed.policy.bak  (silt ~[~bus])
  ;<  ~  bind:m  (ex-equal !>((fresh-hand:restore bak)) !>(|))
  =.  enabled.policy.bak  &
  =.  watching.bak  &
  =.  listeners.bak  (silt ~['old'])
  =.  projected.automation.bak  &
  =.  owner.policy.bak  `~nec
  ;<  staged=(list card)  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  ~  bind:m  (ex-cards staged ~)
  ;<  saved=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal saved before)
  ;<  cg=cage  bind:m  (got-peek /x/restore)
  =/  ticket  (need !<((unit @uv) q.cg))
  =/  commit  !>([ticket *schedules:cr])
  ;<  ~  bind:m  (ex-fail (do-poke %harness-restore !>([+(ticket) *schedules:cr])))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  ~  bind:m  (ex-fail (do-poke %harness-restore commit))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(&)))
  ;<  cards=(list card)  bind:m  (do-poke %harness-restore commit)
  ;<  saved=vase  bind:m  get-save
  =/  db  !<(state-14:t saved)
  ;<  ~  bind:m
    %+  ex-equal
      !>  ?&  =(policy.db policy.bak)
              =(activity-through.db today)
              !watching.db
              projected.automation.db
              =(~ listeners.db)
              (lien cards |=(c=card ?=([%pass [%boot ~] %arvo %b %wait *] c)))
          ==
    !>(&)
  (ex-fail (do-poke %harness-restore commit))
::
++  test-no-automatic-retry-of-outstanding-publications
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  id  id:ledger
  =/  pending  (fence:restore completed:ledger today ~)
  =/  claimed  (fence:restore claimed:ledger today ~)
  =/  queued  (fence:restore admitted:ledger today ~)
  =/  late  (apply:hd claimed [%receipt-at 'chat' id 'worker-1' 1 %delivered 'post'] today)
  %+  ex-equal
    !>  ?&  =(%uncertain status:(~(got by outbox.pending) id))
            =(%uncertain status:(~(got by outbox.claimed) id))
            ?=(%| -.late)
            =(~ queue.queued)
            =(%cancelled phase:(~(got by observations.queued) id))
            =(claimed (fence:restore claimed today ~))
        ==
  !>(&)
::
++  test-only-the-matching-send-supplies-restore-evidence
  %-  eval-mare
  =/  db  claimed:ledger
  =/  id  id:ledger
  =/  pub  (~(got by outbox.db) id)
  =.  outbox.db  (~(put by outbox.db) id pub(hand 'tlon', worker 'harness-tlon'))
  =/  sent=delivery:t  [1 %send %uncertain 'message-id' `[%dm ~nec ~]]
  =/  saved  (fence:restore db today (my ~[[id sent]]))
  =/  stale  (fence:restore db today (my ~[[id sent(attempt 2)]]))
  =/  row  (~(got by outbox.saved) id)
  ?>  ?=(^ receipts.row)
  %+  ex-equal
    !>  ?&  =(%uncertain status.row)
            =('' worker.row)
            =('message-id' external.row)
            =('dm/~nec message-id' external.i.receipts.row)
            =('' external:(~(got by outbox.stale) id))
        ==
  !>(&)
::
++  test-restore-refuses-to-replace-local-reviewer-wording
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  *  bind:m
    (do-poke %harness-action !>(`action:h`[%proactive-wording 'Review carefully.']))
  ;<  before=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any (egg !>(backup))))
  ;<  saved=vase  bind:m  get-save
  (ex-equal saved before)
::
++  test-restore-does-not-spend-a-manual-resolution
  %-  eval-mare
  =/  id  id:ledger
  =/  db  completed:ledger
  =/  full=control:hh  [32 (reap 32 [today 32 %failed 'failed'])]
  =.  controls.db  (~(put by controls.db) id full)
  =/  restored  (fence:restore db today ~)
  =/  after  (get-control:hd restored id)
  %+  ex-equal
    !>  ?&  =(%uncertain status:(~(got by outbox.restored) id))
            =(33 attempt.after)
            =(resolutions.full resolutions.after)
        ==
  !>(&)
::
++  test-restore-drops-rehearsals-and-keeps-ordinary-subagent-transcripts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  live=current-state  bind:m  get-state:notes
  =/  bak  backup
  =/  child  (~(got by sessions.bak) 'dm')
  =.  sessions.bak  (~(gas by sessions.bak) ~[['trial' child] ['sub' child]])
  =.  subs.bak  (my ~[['trial' 'dm' 'call-1'] ['sub' 'dm' 'call-2']])
  =.  rehearsals.bak  (my ~[['trial' 'test']])
  =.  modified.bak  (my ~[['trial' today] ['sub' today]])
  =.  corpus.bak  (sync:corpus-lib corpus.bak sessions.bak)
  =/  db  (head:restore live bak ~zod today ~)
  =/  kept  (~(got by sessions.db) 'sub')
  %+  ex-equal
    !>  ?&  =(~ subs.db)
            =(~ rehearsals.db)
            !(~(has by sessions.db) 'trial')
            !(~(has by modified.db) 'trial')
            !(~(has by names.corpus.db) 'trial')
            (~(has by names.corpus.db) 'sub')
            ?=([[%cancelled *] *] log.kept)
            =(log.child t.log.kept)
        ==
  !>(&)
::
++  test-only-a-running-review-loses-its-temporary-session
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  live=current-state  bind:m  get-state:notes
  =/  bak  backup
  =.  sessions.bak  (~(put by sessions.bak) '~proactive' [~ 12])
  =/  user  (head:restore live bak ~zod today ~)
  =/  review  (head:restore live bak(running.proactivity &) ~zod today ~)
  %+  ex-equal
    !>  ?&  (~(has by sessions.user) '~proactive')
            !(~(has by sessions.review) '~proactive')
            (~(has by sessions.review) 'dm')
            !running.proactivity.review
            =(12 next.proactivity.review)
        ==
  !>(&)
::
++  test-an-acknowledged-runner-job-gets-a-new-cancellation
  %-  eval-mare
  =/  db  runners:saved:transport
  =/  row  (~(got by registry.db) 'laptop')
  =/  job=request:r  ['laptop' 'dm' 1 %turn 'turn-1' 0v0 [%o ~]]
  =.  jobs.db  (my ~[['turn-1' [job today & |]]])
  =.  registry.db  (my ~[['laptop' row(next 3, acknowledged 2, events ~)]])
  =/  restored  (cancel-runners:restore db)
  =/  after  (~(got by registry.restored) 'laptop')
  %+  ex-equal
    !>([jobs.restored acknowledged.after next.after (~(got by events.after) 3)])
  !>([~ 2 4 (envelope:runner job(body ~) 'cancel')])
::
++  test-a-runner-reconnects-before-a-discarded-prompt
  (reconnect |)
::
++  test-a-claimed-prompt-gets-a-cancellation-beyond-the-runners-cursor
  (reconnect &)
::
++  reconnect
  |=  claimed=?
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  =/  bak  saved:transport
  =/  row  (~(got by registry.runners.bak) 'laptop')
  =/  job=request:r  ['laptop' 'dm' 1 %turn 'turn-1' 0v0 [%o ~]]
  =/  prompt  (envelope:runner job 'prompt')
  =.  row  row(next 3, acknowledged 1, events (my ~[[2 prompt]]))
  =.  registry.runners.bak  (~(put by registry.runners.bak) 'laptop' row)
  =.  jobs.runners.bak  (my ~[['turn-1' [job today claimed |]]])
  ;<  *  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  =/  req  (request:transport '')
  =.  req
    %=  req  method.request  %'GET'  body.request  ~  header-list.request
        [['last-event-id' ?:(claimed '2' '1')] header-list.request.req]
    ==
  ;<  cards=(list card)  bind:m  (do-http:transport %resume req)
  ;<  ~  bind:m  (ex-equal !>((code:transport cards)) !>(200))
  =/  cancel  (frame:runner ?:(claimed 3 2) (envelope:runner job(body ~) 'cancel'))
  =/  data  (as-octs:mimes:html (cat 3 ': connected\0a\0a' cancel))
  =/  expected=card
    [%give %fact ~[/http-response/resume] %http-response-data !>(`(unit octs)`(some data))]
  (ex-equal !>((lien cards |=(c=card =(c expected)))) !>(&))
::
++  test-local-mcp-discovery-and-credentials-survive-the-import
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  saved=vase  bind:m  get-save
  =/  live  !<(current-state saved)
  =.  api-key.live  'local'
  =.  acp-through.live  (my ~[['client' 7]])
  ;<  ~  bind:m  (ex-equal !>((fresh:restore live ~zod)) !>(&))
  ;<  ~  bind:m
    (ex-equal !>((fresh:restore live(enabled.dreaming.maintenance.knowledge &) ~zod)) !>(|))
  =.  local-mcp-seen.live  1
  ;<  ~  bind:m  (ex-equal !>((fresh:restore live ~zod)) !>(|))
  =.  mcp-servers.live  registry:(ensure:local ~ 0 ~zod &)
  =/  db  (head:restore live backup ~zod today ~)
  =/  pending  (head:restore live fixture:notes ~zod today ~)
  =/  write  (need pending.workspace-notes.pending)
  %+  ex-equal
    !>  ?&  =('local' api-key.db)
            =(acp-through.live acp-through.db)
            !(fresh:restore db ~zod)
            sent.write
            uncertain.write
        ==
  !>(&)
::
++  test-a-watch-open-at-export-cannot-dispatch-on-restore
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  =/  bak  fixture:notes
  =/  prior  (need pending.workspace-notes.bak)
  =.  pending.workspace-notes.bak  `prior(sent |)
  ;<  *  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  =/  wire  /artifact-notes/request/(scot %uv request-id:notes)
  ;<  cards=(list card)  bind:m  (do-agent wire notes-gill:notes [%watch-ack ~])
  ;<  db=current-state  bind:m  get-state:notes
  =/  pending  (need pending.workspace-notes.db)
  %+  ex-equal
    !>  ?&  =(id.prior id.pending)
            sent.pending
            uncertain.pending
            =(~ cards)
        ==
  !>(&)
::
++  test-work-result-explains-how-to-recover-a-lost-notes-watch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture:notes
  ;<  ~  bind:m  (setup:commands saved(pending.workspace-notes ~))
  ;<  *  bind:m  (do-new:commands 'docs' saved)
  ;<  *  bind:m  (do-send:commands 'docs' '/work help')
  ;<  db=current-state  bind:m  get-state:notes
  =/  scope  (~(got by names.corpus.db) 'docs')
  =/  pending  (need pending.workspace-notes.saved)
  =.  pending.workspace-notes.db  `pending(reply [%work 0v3])
  =/  work=request:wc
    ['docs' scope [%poke ~zod] `~zod action.pending args.pending 0v0 today %running ~]
  =.  requests.work-controls.db  (my ~[[0v3 work]])
  ;<  ~  bind:m  (setup:commands db)
  =/  wire  /artifact-notes/request/(scot %uv request-id:notes)
  ;<  *  bind:m  (do-agent wire notes-gill:notes [%kick ~])
  ;<  *  bind:m  (do-send:commands 'docs' '/work result 0v3')
  ;<  after=current-state  bind:m  get-state:notes
  =/  rows
    %+  murn  log:(~(got by sessions.after) 'docs')
    |=  e=event:h
    ?:(?=(%command-completed -.e) `body.e ~)
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by requests.work-controls.after) 0v3)) !>(%running))
  %+  ex-equal
    !>  %+  lien  rows
        |=  text=@t
        &(?=(^ (find "notes-resume" (trip text))) ?=(^ (find "notes-release" (trip text))))
  !>(&)
::
++  test-a-lost-notebook-watch-still-allows-the-first-work-write
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  =/  saved  fixture:notes
  =/  prior  (need pending.workspace-notes.saved)
  =.  pending.workspace-notes.saved  `prior(reply [%work 0v3])
  =/  work  *request:wc
  =.  requests.work-controls.saved  (my ~[[0v3 work(status %running)]])
  ;<  *  bind:m  (do-load head `!>(saved))
  =/  wire  /artifact-notes/request/(scot %uv request-id:notes)
  ;<  *  bind:m  (do-agent wire notes-gill:notes [%kick ~])
  =/  args=json  (pairs:enjs:format ~[['id' %s '0v1']])
  ;<  *  bind:m  (do-notes:notes ['resume' 'notes-resume' args])
  =/  book  *notebook-summary:n
  =/  reply=response:v1:n  [request-id:notes %notebook book(flag [~zod %docs])]
  ;<  *  bind:m  (do-agent wire notes-gill:notes [%fact %notes-response-1 !>(reply)])
  ;<  db=current-state  bind:m  get-state:notes
  =/  pending  (need pending.workspace-notes.db)
  =/  next  /artifact-notes/request/(scot %uv (request-id:native pending))
  ;<  cards=(list card)  bind:m  (do-agent next notes-gill:notes [%watch-ack ~])
  %+  ex-equal
    !>([stage.pending uncertain.pending sent.pending (lent (sends:notes cards))])
  !>([%write & | 1])
::
++  test-restored-notebook-and-note-receipts-link-the-artifact-without-a-write
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  =/  bak  fixture:notes
  =/  prior  (need pending.workspace-notes.bak)
  =.  pending.workspace-notes.bak  `prior(reply [%work 0v3])
  =/  work  *request:wc
  =.  requests.work-controls.bak  (my ~[[0v3 work(status %running)]])
  ;<  *  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  =/  book  *notebook-summary:n
  =/  reply=response:v1:n  [request-id:notes %notebook book(flag [~zod %docs])]
  =/  wire  /artifact-notes/request/(scot %uv request-id:notes)
  ;<  cards=(list card)  bind:m
    (do-agent wire notes-gill:notes [%fact %notes-response-1 !>(reply)])
  ;<  db=current-state  bind:m  get-state:notes
  =/  pending  (need pending.workspace-notes.db)
  ;<  ~  bind:m  (ex-equal !>(stage.pending) !>(%write))
  =/  next  (request-id:native pending)
  =/  observed  /artifact-notes/request/(scot %uv next)
  ;<  acknowledged=(list card)  bind:m  (do-agent observed notes-gill:notes [%watch-ack ~])
  =/  created=note:n  [77 41 42 'Draft' ~ 'Body' ~zod today ~zod today 0]
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  p=path
    ?:  ?=([%gx @ %notes @ %v0 %note @ %docs %'77' %noun ~] p)  `!>(created)
    ?:  ?=([%gx @ %notes @ %v0 %note-history @ %docs %'77' %noun ~] p)
      `!>(`(list note-revision:n)`~)
    `!>(|)
  =/  receipt=response:v1:n
    [next %ok %update [~zod %docs] today [%note 77 %created created]]
  ;<  done=(list card)  bind:m
    (do-agent observed notes-gill:notes [%fact %notes-response-1 !>(receipt)])
  =/  bridge
    %+  skim  done
    |=(c=card ?=([%pass * %agent * %poke %harness-work-result *] c))
  ?>  ?=([[%pass * %agent * %poke %harness-work-result *] ~] bridge)
  ;<  *  bind:m  (do-poke %harness-work-result q.cage.task.q.i.bridge)
  ;<  after=current-state  bind:m  get-state:notes
  =/  link  (~(got by links.workspace-notes.after) 'doc')
  %+  ex-equal
    !>  ?&  =(book.workspace-notes.after `[~zod %docs])
            sent.pending
            uncertain.pending
            =(~ (sends:notes :(weld cards acknowledged done)))
            =(~ pending.workspace-notes.after)
            =(77 note.link)
            =(%done status:(~(got by requests.work-controls.after) 0v3))
            (~(has by artifacts.workspace.after) 'doc')
        ==
  !>(&)
::
++  test-overdue-reminders-reject-run-inputs-and-future-runs-keep-their-deadline
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  bak  fixture:cron
  =/  job  job:cron
  =.  job  job(kind %reminder, next today, remaining `1)
  =/  future  job(next (add today ~s1), run-sid 'schedule-0v2')
  =.  schedules.bak  (my ~[[0v1 job] [0v2 future]])
  ;<  ~  bind:m  start
  ;<  *  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  ;<  saved=vase  bind:m  get-save
  =/  db  !<(current-state saved)
  =/  observed  (apply:hd hands.db [%observe run-sid.job 'late' 'alice' 'run'] today)
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.db) 0v1)) !>(%paused))
  ;<  ~  bind:m  (ex-equal !>(observed) !>([%| 'Binding is disabled']))
  (ex-equal !>((~(got by schedules.db) 0v2)) !>(future))
--
