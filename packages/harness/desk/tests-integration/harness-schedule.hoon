::  Full-agent persistence and timer checks; emitted cards are never executed.
::  -test /=harness=/tests-integration/harness-schedule
/-  c=harness-cron, hh=harness-hand, h=harness, ac=acp, renew=harness-oauth,
    adapter=harness-adapter, t=harness-tlon, l=logs, *harness-store, hv=harness-ver,
    sa=steward-automation
/+  *test-agent, schedule=harness-schedule, defaults=harness-defaults, hl=harness,
    tools=harness-tools, auth=harness-auth, hd=harness-hand, observe=harness-observe,
    automation=harness-tlon-automation, admin=harness-admin
/+  j=harness-workspace-json
/=  head  /app/harness
/=  hand  /tests-integration/harness-hand
/=  observed  /tests/harness-observe
|%
++  t0  ~2026.9.9
++  job
  ^-  schedule:c
  =/  act=action:c
    :*  %add  0v1  'source-binding'  'alice'  %prompt
        %-  pairs:enjs:format
        :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check status']
            ['runs' %s '2']
        ==
    ==
  (create:schedule act ['fixture-chat' 'room' 'source' ~['alice'] &] ~ ~2026.9.9)
++  fixture
  ^-  current-state
  =/  s=current-state  *current-state
  =/  cfg  builtin-config:defaults
  =.  defaults.s  cfg(tools ~)
  =.  sessions.s
    %-  my
    :~  ['source' [~[[%config-replaced (pin:hl defaults.s)]] 1]]
        ['schedule-0v1' [~[[%config-replaced (pin:hl defaults.s)]] 2]]
    ==
  =.  bindings.hands.s
    %-  my
    :~  ['source-binding' ['fixture-chat' 'room' 'source' ~['alice'] &]]
        ['schedule-0v1' ['fixture-chat' 'room' 'schedule-0v1' ~['alice'] &]]
    ==
  s
::  Every scry answers %.n, as the old sandbox did: among others, %gu says
::  %harness-tlon isn't running.
::
++  prepare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  (set-scry-gate |=(path `!>(|)))
::  Load from saved state. Loading opens the ACP subscription that frames
::  arrive on.
::
++  setup
  |=  s=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  prepare
  ;<  *  bind:m  (do-load head `!>(s))
  (pure:m ~)
::  Reload, then fire the schedule wake the load set a tick later, as behn
::  does once every agent on the desk has loaded.
::
++  reload
  |=  s=current-state
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  =bowl  bind:m  get-bowl
  ;<  loaded=(list card)  bind:m  (do-load head `!>(s))
  ;<  ~  bind:m  (wait ~s1)
  ;<  woken=(list card)  bind:m
    (do-arvo /schedules/(scot %da +(now.bowl)) [%behn %wake ~])
  (pure:m (weld loaded woken))
::  Every read of the saved state also checks that the head's index equals
::  the derivation of its ledger.
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  ledger=cage  bind:m  (got-peek /x/hand-state)
  ;<  index=cage  bind:m  (got-peek /x/hand-index)
  ;<  ~  bind:m  (ex-equal q.index !>((reindex:hd !<(state:hh q.ledger))))
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
++  do-frame
  |=  payload=@t
  =/  =update:v1:ac  [%messages 'fixture' %agent ~[[1 t0 payload]]]
  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
++  test-delete-detaches-hands-and-cancels-source-and-run-schedules
  %-  eval-mare
  ;<  ~  bind:(mare ,~)  (delete-detaches 'source')
  (delete-detaches 'schedule-0v1')
++  delete-detaches
  |=  sid=@t
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 job]])
  =.  schedule-checkpoints.s  (my ~[['schedule-0v1' `[t0 'private result']]])
  ;<  ~  bind:m  (setup s)
  =/  payload
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['jsonrpc' %s '2.0']  ['id' %n '1']  ['method' %s 'session/delete']
        ['params' (pairs:enjs:format ~[['sessionId' %s sid]])]
    ==
  ;<  out=(list card)  bind:m  (do-frame payload)
  ;<  next=current-state     bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.next) sid)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(has by schedule-checkpoints.next) sid)) !>(|))
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.next) 0v1)) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>(enabled:(~(got by bindings.hands.next) 'schedule-0v1')) !>(|))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien ~(val by bindings.hands.next) |=(b=binding:hh &(=(sid sid.b) enabled.b))))
    !>(|)
  (ex-equal !>((requests out)) !>(~))
++  test-reload-replaces-one-timer-without-spending-budget
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  job  job
  =.  schedules.s  (my ~[[0v1 job]])
  =.  schedule-wake.s  `next.job
  ;<  ~                bind:m  prepare
  ;<  out=(list card)  bind:m  (do-load head `!>(s))
  ;<  next=current-state     bind:m  get-state
  ::  The saved wake is cancelled and exactly one fresh one is set, a tick
  ::  after the load.
  =/  at  next.job
  ;<  ~  bind:m
    %+  ex-cards  (timers out)
    :~  (ex-arvo /schedules/(scot %da at) %b %rest at)
        (ex-arvo /schedules/(scot %da +(t0)) %b %wait +(t0))
    ==
  ;<  ~  bind:m  (ex-equal !>(schedules.next) !>(schedules.s))
  (ex-equal !>(schedule-wake.next) !>(`+(t0)))
::  Gall reloads a desk's agents one by one, so the head can load while the
::  Tlon hand still runs its previous code, which serves no per-speaker
::  authority. Loading must not read it: any read of that path fails here.
::
++  test-reload-reads-no-hand-authority-before-the-hand-reloads
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  bindings.hands.s
    %-  my
    :~  ['source-binding' ['tlon' 'room' 'source' ~['alice'] &]]
        ['schedule-0v1' ['tlon' 'room' 'schedule-0v1' ~['alice'] &]]
    ==
  =/  j  job
  =.  hand.j  'tlon'
  =.  schedules.s  (my ~[[0v1 j]])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %harness-tlon @ %$ ~] path)  `!>(&)
    ?:  ?=([%gx @ %harness-tlon @ %main @ %noun ~] path)  `!>(`(unit @t)`~)
    ?:  ?=([%gx @ %harness-tlon @ %authority @ %noun ~] path)
      `!>(`hand-authority:adapter`[& ~])
    ?:  ?=([%gx @ %harness-tlon *] path)  ~
    `!>(|)
  ;<  out=(list card)  bind:m  (do-load head `!>(s))
  ;<  next=current-state     bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(schedules.next) !>(schedules.s))
  (ex-equal !>(schedule-wake.next) !>(`+(t0)))
++  timers
  |=  cards=(list card)
  (skim cards |=(=card ?=([%pass [%schedules *] %arvo %b *] card)))
++  test-delete-cancels-running-and-queued-input-without-publishing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  sessions.s
    %+  ~(put by sessions.s)
      'source'
    :*  :~  [%llm-requested 0 %turn]  [%input-admitted [%user 'Running input']]
            [%config-replaced (pin:hl defaults.s)]
        ==
        1
    ==
  =.  observations.hands.s
    %-  my
    :~  [0v1 ['source-binding' 'running' 'alice' 'Running input' ~2026.9.9 %running]]
        [0v2 ['source-binding' 'queued' 'alice' 'Queued input' ~2026.9.9 %queued]]
    ==
  =.  active.hands.s  (my ~[['source' 0v1]])
  =.  queue.hands.s  ~[0v2]
  ;<  ~                bind:m  (setup s)
  ;<  out=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%delete 'source']))
  ;<  next=current-state     bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.next) 'source')) !>(|))
  ;<  ~  bind:m  (ex-equal !>(active.hands.next) !>(~))
  ;<  ~  bind:m  (ex-equal !>(queue.hands.next) !>(~))
  ;<  ~  bind:m  (ex-equal !>(phase:(~(got by observations.hands.next) 0v1)) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>(phase:(~(got by observations.hands.next) 0v2)) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.next) 0v1)) !>(%abandoned))
  (ex-equal !>((requests out)) !>(~))
++  test-scheduled-work-keeps-bookkeeping-and-human-reply-context
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  cfg  defaults.s(tools ~[%workspace])
  =.  sessions.s  (~(put by sessions.s) 'source' [~[[%config-replaced (pin:hl cfg)]] 1])
  =/  act=action:c
    :*  %add  0v2  'source-binding'  'alice'  %prompt
        %-  pairs:enjs:format
        ~[['at' %s '2026-09-09T00:01:17Z'] ['prompt' %s 'Finish the task and report the result']]
    ==
  ;<  ~             bind:m  (setup s)
  ;<  *             bind:m  (do-poke %harness-cron !>(`request:c`['fixture' act]))
  ;<  next=current-state  bind:m  get-state
  =/  v  (play:hl log:(~(got by sessions.next) 'schedule-0v2'))
  =/  has
    |=  text=tape
    ?=(^ (find text (trip system.config.v)))
  ;<  ~  bind:m  (ex-equal !>((tool-granted:tools 'workspace' tools.config.v)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(next:(~(got by schedules.next) 0v2)) !>(~2026.9.9..00.01.17))
  ;<  ~  bind:m  (ex-equal !>((tool-granted:tools 'calculate' tools.config.v)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((tool-granted:tools 'schedule_once' tools.config.v)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((tool-granted:tools 'harness_admin' tools.config.v)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((has "Your final message goes directly to the human")) !>(&))
  ;<  ~  bind:m  (ex-equal !>((has "maintain its records silently")) !>(&))
  ;<  ~  bind:m
    %+  ex-equal
      !>((has "Internal task references in the brief are for tools only"))
    !>(&)
  ;<  ~  bind:m  (ex-equal !>((has "both work records and the reply")) !>(&))
  (ex-equal !>(items.v) !>(~))
++  test-reads-and-acks-with-an-active-schedule-do-not-read-authority
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  job  job
  =.  tools.job  ~[%admin]
  =.  schedules.s  (my ~[[0v1 job]])
  ::  A real actor makes live grant evaluation consult the identity boundary.
  ::  Loading may validate it; the subsequent read and ACK must not do so.
  =.  sessions.s
    %+  ~(put by sessions.s)
      'source'
    :*  :~  [%input-received [0v9 [%acp 'fixture'] `~zod ~ ~2026.9.9 [%user 'fixture']]]
            [%config-replaced (pin:hl defaults.s)]
        ==
        1
    ==
  ;<  ~              bind:m  (setup s)
  ;<  ready=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.ready) 0v1)) !>(%active))
  ::  From here any attempted scry, authority included, fails the step.
  ;<  ~                 bind:m  (set-scry-gate |=(path ~))
  ;<  ack=(list card)   bind:m  (do-agent /acp/ack [~zod %acp] [%poke-ack ~])
  ;<  read=(list card)  bind:m
    (do-frame '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}')
  ;<  next=current-state      bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(schedules.next) !>(schedules.ready))
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.next) !>(schedule-wake.ready))
  ;<  ~  bind:m  (ex-equal !>((lent read)) !>(2))
  (ex-equal !>(ack) !>(~))
++  test-unrelated-publication-claim-and-receipt-do-not-poll-schedules
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  j  job
  =.  schedules.s  (my ~[[0v1 j(hand 'tlon')]])
  =.  bindings.hands.s
    (~(put by bindings.hands.s) 'guest' ['fixture-chat' 'other' 'guest' ~['bob'] &])
  =.  sessions.s  (~(put by sessions.s) 'guest' [~[[%config-replaced (pin:hl defaults.s)]] 1])
  ;<  ~  bind:m  (setup s)
  ;<  ready=current-state  bind:m  get-state
  ::  Even checking whether the scheduled hand is online fails this step.
  ;<  ~  bind:m  (set-scry-gate |=(path ~))
  =/  id  (input-id:hd 'guest' 'notice')
  =/  notify=request:hh  ['post' [%notify 'guest' 'notice' 'bob' 'Reply']]
  =/  claim=request:hh  ['claim' [%claim 'fixture-chat' id 'worker']]
  =/  receipt=request:hh  ['done' [%receipt 'fixture-chat' id 'worker' %delivered 'sent']]
  ;<  *  bind:m  (do-poke %harness-hand !>(notify))
  ;<  *  bind:m  (do-poke %harness-hand !>(claim))
  ;<  *  bind:m  (do-poke %harness-hand !>(receipt))
  ;<  next=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.next) id)) !>(%delivered))
  ;<  ~  bind:m  (ex-equal !>(schedules.next) !>(schedules.ready))
  (ex-equal !>(schedule-wake.next) !>(schedule-wake.ready))
++  test-receipt-for-due-busy-job-admits-next-run-without-wake
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  on.proactivity.s  |
  =/  j  job
  =.  schedules.s  (my ~[[0v1 j]])
  ;<  ~  bind:m  (setup s)
  =/  prior  (input-id:hd 'schedule-0v1' 'prior')
  =/  notify=request:hh  ['post' [%notify 'schedule-0v1' 'prior' 'alice' 'Prior']]
  =/  claim=request:hh  ['claim' [%claim 'fixture-chat' prior 'worker']]
  =/  receipt=request:hh  ['done' [%receipt 'fixture-chat' prior 'worker' %delivered 'sent']]
  ;<  *  bind:m  (do-poke %harness-hand !>(notify))
  ;<  *  bind:m  (do-poke %harness-hand !>(claim))
  ;<  ~  bind:m  (wait ~m1)
  ;<  before-wake=current-state  bind:m  get-state
  =/  wake  (need schedule-wake.before-wake)
  ;<  *  bind:m  (do-arvo /schedules/(scot %da wake) [%behn %wake ~])
  ;<  held=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(remaining:(~(got by schedules.held) 0v1)) !>(`(unit @ud)``2))
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.held) !>(`(unit @da)``(add next.j ~s30)))
  ::  Delivering the blocking receipt releases the due run in the same event.
  ;<  *  bind:m  (do-poke %harness-hand !>(receipt))
  ;<  released=current-state  bind:m  get-state
  =/  updated  (~(got by schedules.released) 0v1)
  ;<  ~  bind:m  (ex-equal !>(remaining.updated) !>(`(unit @ud)``1))
  (ex-equal !>(?=(^ last.updated)) !>(&))
++  test-overdue-tlon-schedule-waits-while-adapter-is-stopped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  on.proactivity.s  |
  =.  bindings.hands.s
    %-  my
    :~  ['source-binding' ['tlon' 'room' 'source' ~['alice'] &]]
        ['schedule-0v1' ['tlon' 'room' 'schedule-0v1' ~['alice'] &]]
    ==
  =/  j  job
  =.  hand.j  'tlon'
  =.  schedules.s  (my ~[[0v1 j]])
  ;<  ~             bind:m  prepare
  ;<  ~             bind:m  (wait ~d1)
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  ;<  first=(list card)  bind:m  (reload s)
  ;<  next=current-state  bind:m  get-state
  =/  wake  (need schedule-wake.next)
  ;<  ~  bind:m  (wait ~s30)
  ;<  again=(list card)  bind:m  (do-arvo /schedules/(scot %da wake) [%behn %wake ~])
  =/  reasons
    |=  cards=(list card)
    %+  murn  (told:observed cards)
    |=  [name=@t fields=(map @t json)]
    (~(get by fields) 'reason')
  ;<  ~  bind:m  (ex-equal !>((reasons first)) !>(~[[%s 'adapter-down']]))
  ;<  ~  bind:m  (ex-equal !>((reasons again)) !>(~))
  =/  kept  (~(got by schedules.next) 0v1)
  ;<  ~  bind:m  (ex-equal !>(state.kept) !>(%active))
  ;<  ~  bind:m  (ex-equal !>(remaining.kept) !>(remaining.j))
  (ex-equal !>(observations.hands.next) !>(~))
++  test-added-tools-preserve-schedule-ceilings-and-revocation-pauses
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  cfg  defaults.s(tools ~[%web %workspace])
  =.  sessions.s  (~(put by sessions.s) 'source' [~[[%config-replaced (pin:hl cfg)]] 1])
  =/  j  job
  =.  tools.j  ~[%web]
  =.  schedules.s  (my ~[[0v1 j]])
  ;<  ~             bind:m  (setup s)
  ;<  next=current-state  bind:m  get-state
  =.  sessions.next
    %+  ~(put by sessions.next)
      'source'
    [~[[%config-replaced (pin:hl cfg(tools ~[%workspace]))]] 1]
  ;<  *                bind:m  (reload next)
  ;<  revoked=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.next) 0v1)) !>(%active))
  ;<  ~  bind:m  (ex-equal !>(tools:(~(got by schedules.next) 0v1)) !>(~[%web]))
  (ex-equal !>(state:(~(got by schedules.revoked) 0v1)) !>(%paused))
::  A hand withdraws a conversation by disabling its binding, as the Tlon
::  hand does when a channel is turned off. A schedule made there pauses
::  and stays paused, though the conversation may later bind again.
::
++  test-a-schedule-whose-source-binding-is-disabled-pauses
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 job]])
  ;<  ~  bind:m  (setup s)
  ;<  next=current-state  bind:m  get-state
  =.  bindings.hands.next
    (~(put by bindings.hands.next) 'source-binding' ['fixture-chat' 'room' 'source' ~['alice'] |])
  ;<  *  bind:m  (reload next)
  ;<  paused=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.next) 0v1)) !>(%active))
  %+  ex-equal
    !>([state reason]:(~(got by schedules.paused) 0v1))
  !>([%paused 'Source hand or conversation authority changed; explicit rescheduling is required'])
++  test-edit-is-versioned-and-delete-retains-history
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 job]])
  =.  schedule-checkpoints.s  (my ~[['schedule-0v1' `[t0 'Last check']]])
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check deployment status']
        ['runs' %s '5']
    ==
  =/  =request:c  ['edit' [%edit 0v1 (sham job) args]]
  ;<  ~                  bind:m  (setup s)
  ;<  *                  bind:m  (do-poke %harness-cron !>(request))
  ;<  next=current-state       bind:m  get-state
  ;<  *                  bind:m  (do-poke %harness-cron !>(request))
  ;<  unchanged=current-state  bind:m  get-state
  ;<  *                  bind:m  (do-poke %harness-cron !>(`request:c`['delete' [%delete 0v1]]))
  ;<  final=current-state      bind:m  get-state
  ;<  ~  bind:m
    %+  ex-equal
      !>(prompt:(~(got by schedules.next) 0v1))
    !>('Check deployment status')
  ;<  ~  bind:m  (ex-equal !>(remaining:(~(got by schedules.next) 0v1)) !>(`5))
  ;<  ~  bind:m  (ex-equal !>(schedule-checkpoints.next) !>(schedule-checkpoints.s))
  ;<  ~  bind:m  (ex-equal !>(schedules.unchanged) !>(schedules.next))
  ;<  ~  bind:m  (ex-equal !>(schedules.final) !>(~))
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.final) 'schedule-0v1')) !>(&))
  (ex-equal !>(enabled:(~(got by bindings.hands.final) 'schedule-0v1')) !>(|))
::  A recurring job's runs are optional. Without them the head keeps running
::  it until it is cancelled; a count saved before runs became optional
::  still ends the job as it did.
::
++  unlimited-job
  ^-  schedule:c
  =/  act=action:c
    :*  %add  0v1  'source-binding'  'alice'  %prompt
        %-  pairs:enjs:format
        ~[['schedule' %s '* * * * *'] ['timezone' %s 'UTC'] ['prompt' %s 'Check status']]
    ==
  (create:schedule act ['fixture-chat' 'room' 'source' ~['alice'] &] ~ ~2026.9.9)
::  Load one job a day late, fire its wake and return what the head saved.
++  run-late
  |=  j=schedule:c
  =/  m  (mare ,current-state)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 j]])
  ;<  ~             bind:m  prepare
  ;<  ~             bind:m  (wait ~d1)
  ;<  *             bind:m  (reload s)
  get-state
++  ran-once
  |=  next=current-state
  ^-  ?
  =/  runs
    %+  skim  ~(val by observations.hands.next)
    |=(o=observation:hh =('schedule-0v1' binding.o))
  =(1 (lent runs))
++  test-a-late-wake-reports-the-saved-occurrence-and-next-deadline
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  prior  unlimited-job
  =.  schedules.s  (my ~[[0v1 prior]])
  ;<  ~  bind:m  prepare
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  ;<  ~  bind:m  (wait ~d1)
  ;<  cards=(list card)  bind:m  (reload s)
  ;<  saved=current-state  bind:m  get-state
  =/  advanced  (~(got by schedules.saved) 0v1)
  =/  records  (told:observed cards)
  =/  starts  (skim records |=([* d=(map @t json)] (~(has by d) 'occurrence')))
  =/  loads  (skim records |=([n=@t *] =('harness.scheduler.loaded' n)))
  ?>  &(?=([^ ~] starts) ?=([^ ~] loads))
  =/  fields  fields.i.starts
  ;<  ~  bind:m  (ex-equal !>((~(got by fields.i.loads) 'due_schedules')) !>([%n '1']))
  ;<  ~  bind:m  (ex-equal !>((~(got by fields) 'wake_reason')) !>([%s 'timer']))
  ;<  ~  bind:m  (ex-equal !>((~(got by fields) 'default_preflight_passed')) !>([%b |]))
  ;<  ~  bind:m  (ex-equal !>((~(got by fields) 'occurrence')) !>([%s (scot %uv (need last.advanced))]))
  ;<  ~  bind:m  (ex-equal !>((~(got by fields) 'due_ms')) !>((stamp:j next.prior)))
  (ex-equal !>((~(got by fields) 'next_due_ms')) !>((stamp:j next.advanced)))
++  test-a-job-without-runs-stays-active-after-the-head-runs-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  next=current-state  bind:m  (run-late unlimited-job)
  =/  j  (~(got by schedules.next) 0v1)
  ;<  ~  bind:m  (ex-equal !>((ran-once next)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(state.j) !>(%active))
  ;<  ~  bind:m  (ex-equal !>(remaining.j) !>(`(unit @ud)`~))
  (ex-equal !>((gth next.j (add t0 ~d1))) !>(&))
++  test-a-saved-job-on-its-last-run-completes-as-before
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  `schedule:c`job
  =.  remaining.saved  `1
  ;<  next=current-state  bind:m  (run-late saved)
  =/  j  (~(got by schedules.next) 0v1)
  ;<  ~  bind:m  (ex-equal !>((ran-once next)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(state.j) !>(%complete))
  (ex-equal !>(remaining.j) !>(`0))
++  cron-remaining
  =/  m  (mare ,json)
  ^-  form:m
  ;<  =cage  bind:m  (got-peek /x/cron)
  =/  rows  !<(json q.cage)
  ?>  ?=([%a [%o *] ~] rows)
  (pure:m (~(got by p.i.p.rows) 'remaining'))
++  test-edit-adds-and-removes-a-count-and-listing-shows-null
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  j  unlimited-job
  =.  schedules.s  (my ~[[0v1 j]])
  =/  base=(list [@t json])
    ~[['schedule' %s '0 9 * * *'] ['timezone' %s 'UTC'] ['prompt' %s 'Check status']]
  =/  counted  (pairs:enjs:format (snoc base ['runs' %s '500']))
  ;<  ~                  bind:m  (setup s)
  ;<  open=json          bind:m  cron-remaining
  ;<  *                  bind:m
    (do-poke %harness-cron !>(`request:c`['add-count' [%edit 0v1 (sham j) counted]]))
  ;<  limited=current-state    bind:m  get-state
  =/  lj  (~(got by schedules.limited) 0v1)
  ;<  shown=json         bind:m  cron-remaining
  ;<  *                  bind:m
    %-  do-poke
    [%harness-cron !>(`request:c`['drop-count' [%edit 0v1 (sham lj) (pairs:enjs:format base)]])]
  ;<  unlimited=current-state  bind:m  get-state
  =/  uj  (~(got by schedules.unlimited) 0v1)
  ;<  hidden=json        bind:m  cron-remaining
  ;<  ~  bind:m  (ex-equal !>(open) !>(`json`~))
  ;<  ~  bind:m  (ex-equal !>(remaining.lj) !>(`(unit @ud)``500))
  ;<  ~  bind:m  (ex-equal !>(shown) !>((numb:enjs:format 500)))
  ;<  ~  bind:m  (ex-equal !>(state.uj) !>(%active))
  ;<  ~  bind:m  (ex-equal !>(remaining.uj) !>(`(unit @ud)`~))
  (ex-equal !>(hidden) !>(`json`~))
++  test-a-cancelled-job-without-runs-can-be-cleared
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 unlimited-job]])
  ;<  ~                  bind:m  (setup s)
  ;<  *                  bind:m  (do-poke %harness-cron !>(`request:c`['cancel' [%cancel 0v1]]))
  ;<  cancelled=current-state  bind:m  get-state
  ;<  *                  bind:m  (do-poke %harness-cron !>(`request:c`['clear' [%clear 0v1]]))
  ;<  cleared=current-state    bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.cancelled) 0v1)) !>(%cancelled))
  (ex-equal !>(schedules.cleared) !>(~))
::  A schedule's run gets a binding of its own, and a ledger past 256
::  bindings, enabled and disabled, still binds each new one.
++  test-schedules-are-added-on-a-ledger-past-256-bindings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  on.proactivity.s  |
  =.  bindings.hands.s
    %-  ~(gas by bindings.hands.s)
    %+  turn  (gulf 1 300)
    |=  k=@ud
    ^-  [@t binding:hh]
    =/  id  (cat 3 'seeded-' (scot %ud k))
    [id ['fixture-chat' (cat 3 'room/' (scot %ud k)) id ~['alice'] =(0 (mod k 2))]]
  =/  add
    |=  id=@uv
    ^-  request:c
    :-  'add'
    :*  %add  id  'source-binding'  'alice'  %prompt
        %-  pairs:enjs:format
        :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check status']
            ['runs' %s '5']
        ==
    ==
  ;<  ~               bind:m  (setup s)
  ;<  *               bind:m  (do-poke %harness-cron !>((add 0v2)))
  ;<  added=current-state   bind:m  get-state
  ;<  *               bind:m  (do-poke %harness-cron !>(`request:c`['cancel' [%cancel 0v2]]))
  ;<  *               bind:m  (do-poke %harness-cron !>(`request:c`['clear' [%clear 0v2]]))
  ;<  cleared=current-state  bind:m  get-state
  ;<  *               bind:m  (do-poke %harness-cron !>((add 0v3)))
  ;<  again=current-state   bind:m  get-state
  =/  enabled
    |=  [next=current-state id=@t]
    (bind (~(get by bindings.hands.next) id) |=(b=binding:hh enabled.b))
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.added) 0v2)) !>(%active))
  ;<  ~  bind:m  (ex-equal !>((enabled added 'schedule-0v2')) !>(`&))
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.cleared) 0v2)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((enabled cleared 'schedule-0v2')) !>(`|))
  ;<  ~  bind:m  (ex-equal !>(schedule-checkpoints.cleared) !>(~))
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.again) 0v3)) !>(%active))
  ;<  ~  bind:m  (ex-equal !>((enabled again 'schedule-0v3')) !>(`&))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by bindings.hands.again)) !>(304))
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  ;<  ~  bind:m  (wait ~h1)
  ;<  =bowl  bind:m  get-bowl
  ;<  caz=(list card)  bind:m
    (do-arvo /telemetry/heartbeat/(scot %da now.bowl) [%behn %wake ~])
  =/  beats  (told:observed caz)
  ?>  ?=([* ~] beats)
  (ex-equal !>((~(got by fields.i.beats) 'bindings')) !>(`json`[%n '304']))
++  requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn
    cards
  |=  =card
  ^-((unit http-card:renew) ?:(?=([%pass [%llm *] %arvo %i %request *] card) `card ~))
++  failed-fixture
  ^-  current-state
  =/  s  fixture
  =/  j  job
  =.  last.j  `0v9
  =.  schedules.s  (my ~[[0v1 j]])
  =/  cfg  defaults.s(url device-url:auth, model 'fixture-model')
  =/  input=admitted-input:h
    :*  0v9  [%hand run-sid.j hand.j destination.j 'tick' actor.j]  ~  `[%hand run-sid.j]  ~2026.9.9
        [%user prompt.j]
    ==
  =/  log=(list event:h)
    :~  [%llm-failed 2 'http error 401: token_expired']
        [%llm-requested 2 %turn]
        [%tool-completed 'status' 'current_time' '2026-09-09T00:00:00Z']
        [%tool-requested 'status' 'current_time']
        [%llm-completed 1 %tool-calls [0 0] [%assistant '' ~[['status' 'current_time' '{}']]]]
        [%llm-requested 1 %turn]
        [%input-received input]
        [%config-replaced (pin:hl cfg)]
    ==
  =.  sessions.s  (~(put by sessions.s) run-sid.j [log 3])
  =.  provider-keys.s  (my ~[['openai-device' 'current-subscription-token']])
  =.  observations.hands.s  (my ~[[0v9 [run-sid.j 'tick' actor.j prompt.j ~2026.9.9 %failed]]])
  =.  outbox.hands.s
    %-  my
    :~  :*  0v9
            :*  0v9  run-sid.j  hand.j  destination.j  run-sid.j  %failure  'Authentication failed'
                %delivered  'worker'  'failure-post'  ~
            ==
        ==
    ==
  s
++  test-retry-uses-shared-login-preserves-budget-and-publishes-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  failed-fixture
  =/  =request:c  ['retry' [%retry 0v1 0v9]]
  ;<  ~                      bind:m  (setup s)
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  ;<  retried=(list card)    bind:m  (do-poke %harness-cron !>(request))
  ;<  next=current-state           bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((lent (requests retried))) !>(1))
  =/  http  (snag 0 (requests retried))
  ;<  duplicate=(list card)  bind:m  (do-poke %harness-cron !>(request))
  =/  success=client-response:iris
    :*  %finished  [200 ~]
        :-  ~
        :*  'text/event-stream'
            %-  as-octs:mimes:html
            'data: {"type":"response.output_item.done","item":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"Deployment is healthy."}]}}\0a\0adata: {"type":"response.completed","response":{"usage":{"input_tokens":30,"output_tokens":5}}}\0a\0a'
        ==
    ==
  ;<  done=(list card)       bind:m  (do-arvo wire.http [%iris %http-response success])
  ;<  final=current-state    bind:m  get-state
  =/  j  (~(got by schedules.final) 0v1)
  =/  publication  (~(got by outbox.hands.final) (need last.j))
  =/  obs  (~(got by observations.hands.final) input.publication)
  =/  id  (run-key:observe ~zod run-sid.j input.publication at.obs)
  =/  spans
    %+  murn  done
    |=  c=card
    ^-  (unit span:l)
    ?.  ?=([%pass * %agent [@ %logs] %poke %log-span-1 *] c)  ~
    `!<(span:l +127.c)
  ;<  ~  bind:m  (ex-equal !>((lent spans)) !>(2))
  ;<  ~  bind:m  (ex-equal !>((levy spans |=(s=span:l =(trace-id.s id)))) !>(&))
  =/  root  (snag 0 (skim spans |=(s=span:l =(name.s 'harness.turn'))))
  =/  original  (run-key:observe ~zod run-sid.j 0v9 ~2026.9.9)
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by (my data.root)) 'retry_of_trace_id'))
    !>(q:(trace-field:observe original))
  ;<  *                bind:m  (do-arvo wire.http [%iris %http-response success])
  ;<  repeated=current-state  bind:m  get-state
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  lien
            header-list.request.http
          |=  [key=@t value=@t]
          &(=('authorization' key) =('Bearer current-subscription-token' value))
    !>(&)
  ;<  ~  bind:m  (ex-equal !>(remaining.j) !>(`2))
  ;<  ~  bind:m  (ex-equal !>(next.j) !>(next:(~(got by schedules.s) 0v1)))
  ;<  ~  bind:m  (ex-equal !>((requests duplicate)) !>(~))
  ;<  ~  bind:m
    %+  ex-equal
      !>(items:(play:hl log:(~(got by sessions.next) run-sid.j)))
    !>(items:(play:hl log:(~(got by sessions.s) run-sid.j)))
  ;<  ~  bind:m  (ex-equal !>(kind.publication) !>(%reply))
  ;<  ~  bind:m  (ex-equal !>(body.publication) !>('Deployment is healthy.'))
  ;<  ~  bind:m  (ex-equal !>(status.publication) !>(%pending))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by outbox.hands.final)) !>(2))
  (ex-equal !>(outbox.hands.repeated) !>(outbox.hands.final))
::  Retry the failed run of +failed-fixture, with its conversation moved to
::  .url when one is given, and answer the request with .stream. Returns the
::  request's body and the state the head saved.
::
++  rerun
  |=  [url=(unit @t) stream=@t]
  (rerun-with url ~ stream)
::  +rerun, with .fallbacks as the conversation's fallback models when .url
::  is given.
::
++  rerun-with
  |=  [url=(unit @t) fallbacks=(list model-choice:h) stream=@t]
  =/  m  (mare ,[sent=@t final=current-state])
  ^-  form:m
  =/  s  failed-fixture
  =.  provider-keys.s  (~(put by provider-keys.s) 'openrouter' 'fixture-key')
  ::  A session records no key; the provider store holds it.
  =.  provider-keys.s  (~(put by provider-keys.s) 'anthropic' 'fixture-key')
  =/  cfg
    %=  defaults.s
      url  (fall url device-url:auth)  model  'fixture-model'
      fallbacks  fallbacks
    ==
  =/  session  (~(got by sessions.s) 'schedule-0v1')
  =?  sessions.s  ?=(^ url)
    %+  ~(put by sessions.s)  'schedule-0v1'
    session(log (snoc (snip log.session) [%config-replaced (pin:hl cfg)]))
  ;<  ~                    bind:m  (setup s)
  ;<  retried=(list card)  bind:m
    (do-poke %harness-cron !>(`request:c`['retry' [%retry 0v1 0v9]]))
  =/  http  (snag 0 (requests retried))
  =/  answer=client-response:iris
    [%finished [200 ~] `['text/event-stream' (as-octs:mimes:html stream)]]
  ;<  *              bind:m  (do-arvo wire.http [%iris %http-response answer])
  ;<  final=current-state  bind:m  get-state
  (pure:m [q:(need body.request.http) final])
::  The run .final settled last: its phase, whether it has an outbox record,
::  and whether it still keeps its schedule busy.
::
++  settled
  |=  final=current-state
  ^-  [phase=phase:hh published=? busy=?]
  =/  j  (~(got by schedules.final) 0v1)
  =/  input  (need last.j)
  :*  phase:(~(got by observations.hands.final) input)
      (~(has by outbox.hands.final) input)
      (busy:schedule (job-value:schedule j) [hands.final (reindex:hd hands.final)])
  ==
++  silent-run  [%completed | |]
++  test-a-scheduled-run-is-told-it-may-stay-quiet-and-its-no-reply-is-not-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stream=@t
    'data: {"type":"response.output_item.done","item":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"NO_REPLY"}]}}\0a\0adata: {"type":"response.completed","response":{"usage":{"input_tokens":30,"output_tokens":2}}}\0a\0a'
  ;<  [sent=@t final=current-state]  bind:m  (rerun ~ stream)
  ;<  ~  bind:m
    (ex-equal !>(?=(^ (find "If this run has nothing to deliver" (trip sent)))) !>(&))
  (ex-equal !>((settled final)) !>(silent-run))
++  test-a-scheduled-run-that-answers-with-no-text-is-not-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stream=@t
    'data: {"type":"response.completed","response":{"usage":{"input_tokens":30,"output_tokens":0}}}\0a\0a'
  ;<  [sent=@t final=current-state]  bind:m  (rerun ~ stream)
  (ex-equal !>((settled final)) !>(silent-run))
::  No text at the output limit is not a choice to stay quiet: the run
::  settles as it did before, with its blank reply in the outbox.
::
++  test-a-scheduled-run-cut-off-before-any-text-is-not-silent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stream=@t
    'data: {"type":"response.incomplete","response":{"usage":{"input_tokens":30,"output_tokens":0}}}\0a\0a'
  ;<  [sent=@t final=current-state]  bind:m  (rerun ~ stream)
  =/  j  (~(got by schedules.final) 0v1)
  =/  publication  (~(got by outbox.hands.final) (need last.j))
  (ex-equal !>([kind body]:publication) !>([%reply '']))
::  A refusal carries no text, and still publishes its failure.
::
++  test-a-scheduled-run-that-is-refused-still-publishes-its-failure
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stream=@t
    'data: {"type":"response.output_item.done","item":{"type":"message","role":"assistant","content":[{"type":"refusal","refusal":"No."}]}}\0a\0adata: {"type":"response.completed","response":{"usage":{"input_tokens":30,"output_tokens":2}}}\0a\0a'
  ;<  [sent=@t final=current-state]  bind:m  (rerun ~ stream)
  =/  j  (~(got by schedules.final) 0v1)
  =/  publication  (~(got by outbox.hands.final) (need last.j))
  ;<  ~  bind:m  (ex-equal !>(phase:(settled final)) !>(%failed))
  (ex-equal !>(kind.publication) !>(%failure))
::  A silent run is read from the ledger, not from its schedule: a run that
::  answered NO_REPLY and was settled silent still reports no reply, not its
::  NO_REPLY, once the schedule is gone.
::
++  test-a-silent-run-reports-no-reply-after-its-schedule-is-gone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  failed-fixture
  =/  session  (~(got by sessions.s) 'schedule-0v1')
  =/  answer=event:h  [%llm-completed 2 %stop [0 0] [%assistant 'NO_REPLY' ~]]
  =.  sessions.s
    (~(put by sessions.s) 'schedule-0v1' session(log [answer (slag 1 log.session)]))
  =.  observations.hands.s
    (~(jab by observations.hands.s) 0v9 |=(o=observation:hh o(phase %completed)))
  =.  outbox.hands.s  ~
  =.  schedules.s  ~
  ;<  ~      bind:m  (setup s)
  ;<  =cage  bind:m  (got-peek /x/run/schedule-0v1/0v9)
  =/  report  (need !<((unit json) q.cage))
  ?>  ?=(%o -.report)
  ;<  ~  bind:m  (ex-equal !>((~(got by p.report) 'status')) !>(`json`[%s 'no_reply']))
  (ex-equal !>((~(got by p.report) 'reply')) !>(`json`~))
++  chat-url  'https://openrouter.ai/api/v1/chat/completions'
++  test-a-scheduled-chat-stream-that-stops-with-no-text-is-not-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stream=@t
    'data: {"choices":[{"delta":{"content":""},"finish_reason":"stop"}]}\0a\0a'
  ;<  [sent=@t final=current-state]  bind:m  (rerun `chat-url stream)
  (ex-equal !>((settled final)) !>(silent-run))
::  A clean empty answer is the run's answer, not a provider fault: it
::  settles silent without asking a fallback model.
::
++  test-a-scheduled-empty-answer-settles-silent-without-a-fallback-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stream=@t
    'data: {"choices":[{"delta":{"content":""},"finish_reason":"stop"}]}\0a\0a'
  ;<  [sent=@t final=current-state]  bind:m
    (rerun-with `chat-url ~[['openrouter' 'backup']] stream)
  (ex-equal !>((settled final)) !>(silent-run))
++  test-a-scheduled-anthropic-answer-that-ends-with-no-text-is-not-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  answer=@t
    '{"type":"message","content":[],"stop_reason":"end_turn","usage":{"input_tokens":30,"output_tokens":0}}'
  ;<  [sent=@t final=current-state]  bind:m
    (rerun `'https://api.anthropic.com/v1/messages' answer)
  (ex-equal !>((settled final)) !>(silent-run))
++  test-a-scheduled-chat-stream-cut-off-with-no-text-still-publishes-its-failure
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stream=@t
    'data: {"choices":[{"delta":{},"finish_reason":"length"}]}\0a\0a'
  ;<  [sent=@t final=current-state]  bind:m  (rerun `chat-url stream)
  =/  j  (~(got by schedules.final) 0v1)
  =/  publication  (~(got by outbox.hands.final) (need last.j))
  ;<  ~  bind:m  (ex-equal !>(phase:(settled final)) !>(%failed))
  (ex-equal !>([kind status]:publication) !>([%failure %pending]))
++  test-retry-refuses-uncertain-delivery-and-revoked-authority
  %-  eval-mare
  ;<  ~  bind:(mare ,~)  (retry-refused %.y)
  (retry-refused %.n)
++  retry-refused
  |=  uncertain=?
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  failed-fixture
  =/  pub  (~(got by outbox.hands.s) 0v9)
  =?  outbox.hands.s  uncertain  (my ~[[0v9 pub(status %uncertain)]])
  =?  bindings.hands.s  !uncertain
    %+  ~(put by bindings.hands.s)
      'source-binding'
    ['fixture-chat' 'room' 'source' ~['alice'] |]
  ;<  ~                    bind:m  (setup s)
  ;<  retried=(list card)  bind:m
    (do-poke %harness-cron !>(`request:c`['retry' [%retry 0v1 0v9]]))
  ;<  final=current-state        bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests retried)) !>(~))
  (ex-equal !>(last:(~(got by schedules.final) 0v1)) !>(`0v9))
++  tool-fixture
  |=  [name=@t args=@t actor=@t]
  ^-  current-state
  =/  s  fixture
  =/  job  job
  =/  cfg  defaults.s
  =/  call=tool-call:h  ['control' name args]
  =/  input=admitted-input:h
    :*  0v8  [%hand 'source-binding' 'fixture-chat' 'room' 'human-request' actor]  ~
        `[%hand 'source-binding']  ~2026.9.9  [%user 'Manage my schedule']
    ==
  =/  log=(list event:h)
    :~  [%tool-requested-2 4 'control' name]
        [%llm-completed 3 %tool-calls [0 0] [%assistant '' ~[call]]]  [%llm-requested 3 %turn]
        [%input-received input]  [%config-replaced (pin:hl cfg)]
    ==
  =.  sessions.s  (~(put by sessions.s) 'source' [log 4])
  =.  observations.hands.s
    %-  my
    ~[[0v8 ['source-binding' 'human-request' actor 'Manage my schedule' ~2026.9.9 %running]]]
  =.  active.hands.s  (my ~[['source' 0v8]])
  =.  schedules.s
    %-  my
    :~  [0v1 job]  [0v2 job(actor 'bob', run-sid 'schedule-0v2', prompt 'PRIVATE-BOB')]
        [0v3 job(binding 'elsewhere', run-sid 'schedule-0v3', prompt 'PRIVATE-ROOM')]
    ==
  s
++  do-tool
  |=  [name=@t args=@t]
  =/  req=tool-request:adapter  ['source' 4 ['control' name args]]
  (do-poke %harness-tool !>(req))
++  test-tool-list-hides-other-users-and-other-conversations
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~                bind:m  (setup (tool-fixture 'cron_list' '{}' 'alice'))
  ;<  out=(list card)  bind:m  (do-tool 'cron_list' '{}')
  =/  body=@t
    =/  fact  (need (lien-card out))
    !<(@t q.cage.sign.fact)
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find "Check status" (trip body)))) !>(&))
  (ex-equal !>(?=(~ (find "PRIVATE" (trip body)))) !>(&))
++  lien-card
  |=  cards=(list card)
  ^-  (unit [dt=%give sign=[tag=%fact paths=(list path) cage=cage]])
  ?~  cards  ~
  ?:  ?=([%give %fact * *] i.cards)  `i.cards
  $(cards t.cards)
++  test-tools-refuse-other-actors-cross-binding-and-revoked-callers
  %-  eval-mare
  %-  tools-refused
  %-  zing
  %+  turn  `(list @t)`~['alice' 'mallory']
  |=  actor=@t
  %+  turn  `(list @t)`~['cron_remove' 'cron_delete' 'cron_update' 'cron_retry']
  |=(name=@t [actor name])
++  tools-refused
  |=  cases=(list [actor=@t name=@t])
  =/  m  (mare ,~)
  ^-  form:m
  ?~  cases  (pure:m ~)
  =/  args  '{"id":"0v2","revision":"0v0","input":"0v9","args":{}}'
  ;<  ~                bind:m  (setup (tool-fixture name.i.cases args actor.i.cases))
  ;<  before=current-state   bind:m  get-state
  ;<  out=(list card)  bind:m  (do-tool name.i.cases args)
  ;<  next=current-state     bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(schedules.next) !>(schedules.before))
  ;<  ~  bind:m  (ex-equal !>((requests out)) !>(~))
  (tools-refused t.cases)
++  test-permissioned-human-can-delete-own-schedule
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args  '{"id":"0v1"}'
  ;<  ~             bind:m  (setup (tool-fixture 'cron_delete' args 'alice'))
  ;<  *             bind:m  (do-tool 'cron_delete' args)
  ;<  next=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.next) 0v1)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.next) 0v2)) !>(&))
  (ex-equal !>((~(has by schedules.next) 0v3)) !>(&))
::  Tlon conversations, with ~nec as the bot's owner. The scry gate answers
::  for the Tlon hand: the owner's lane has no ceiling, anyone else's lane is
::  limited to its conversation tools, and only the owner's DM administers.
::
+$  lane  [actor=@p dm=? ceiling=(unit (list tool-grant:h))]
++  owner-dm  'dm/~nec'
++  bus-dm  'dm/~bus'
++  room  'chat/~lux/test'
++  room-thread  (rap 3 room '/' (scot %da t0) ~)
++  trusted-ceiling  `(list tool-grant:h)`~[%tlon-read %tlon-write]
++  allowed-ceiling  `(list tool-grant:h)`~[%web %tlon-read %tlon-write]
++  tlon-scry
  |=  lanes=(map @t lane)
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %harness-tlon @ %$ ~] path)  `!>(&)
  ?:  ?=([%gx @ %harness-tlon @ %main @ %noun ~] path)  `!>(`(unit @t)`~)
  ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] path)
    `!>(`peer-trust:t`[[& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~] |])
  ?:  ?|  ?=([%gx @ %harness-tlon @ %authority @ %noun ~] path)
          ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] path)
      ==
    =/  found  (~(get by lanes) (snag 5 `(list @ta)`path))
    `!>(`hand-authority:adapter`?~(found [| ~] [& ceiling.u.found]))
  ?:  ?=([%gx @ %harness-tlon @ %browser-owner @ %noun ~] path)
    =/  found  (~(get by lanes) (snag 5 `(list @ta)`path))
    ?.  ?&  ?=(^ found)  =(~nec actor.u.found)
            =(%source (snag 5 `(list @ta)`path))
        ==
      `!>(`(unit [@t @t @t])`~)
    `!>(`(unit [@t @t @t])`[~ 'source-binding' ?:(dm.u.found owner-dm room) '~nec'])
  ?:  ?=([%gx @ %harness-tlon @ %admin @ %noun ~] path)
    =/  found  (~(get by lanes) (snag 5 `(list @ta)`path))
    `!>(?~(found | &(=(~nec actor.u.found) dm.u.found)))
  ?:  ?|  ?=([%gx @ %harness-tlon @ %context @ @ %noun ~] path)
          ?=([%gx @ %harness-tlon @ %context @ @ @ @ %noun ~] path)
      ==
    `!>(`(unit @t)`~)
  `!>(|)
++  tlon-lane
  |=  [actor=@p address=@t ceiling=(unit (list tool-grant:h))]
  ^-  lane
  [actor =('dm/' (end [3 3] address)) ceiling]
++  tlon-job
  |=  [actor=@p address=@t]
  ^-  schedule:c
  =/  who  (scot %p actor)
  (create:schedule (tlon-add actor) ['tlon' address 'source' ~[who] &] ~ t0)
::  The creation of +tlon-job.
::
++  tlon-add
  |=  actor=@p
  ^-  action:c
  :*  %add  0v1  'source-binding'  (scot %p actor)  %prompt
      %-  pairs:enjs:format
      :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check status']
          ['runs' %s '2']
      ==
  ==
::  A human's Tlon message with one outstanding model call. .jobs are the
::  caller's own schedules in this conversation.
::
++  tlon-fixture
  |=  [actor=@p address=@t name=@t args=@t jobs=(map @uv schedule:c)]
  ^-  current-state
  =/  s  fixture
  =/  who  (scot %p actor)
  =/  call=tool-call:h  ['control' name args]
  =/  input=admitted-input:h
    :*  0v8  [%hand 'source-binding' 'tlon' address 'human-request' who]  ~
        `[%hand 'source-binding']  t0  [%user 'Manage my schedule']
    ==
  =/  log=(list event:h)
    :~  [%tool-requested-2 4 'control' name]
        [%llm-completed 3 %tool-calls [0 0] [%assistant '' ~[call]]]  [%llm-requested 3 %turn]
        [%input-received input]  [%config-replaced (pin:hl defaults.s)]
    ==
  =.  sessions.s  (~(put by sessions.s) 'source' [log 4])
  =.  bindings.hands.s
    %-  my
    :~  ['source-binding' ['tlon' address 'source' ~[who] &]]
        ['schedule-0v1' ['tlon' address 'schedule-0v1' ~[who] &]]
    ==
  =.  observations.hands.s
    (my ~[[0v8 ['source-binding' 'human-request' who 'Manage my schedule' t0 %running]]])
  =.  active.hands.s  (my ~[['source' 0v8]])
  =.  schedules.s  jobs
  s
++  tlon-setup
  |=  [s=current-state lanes=(map @t lane)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate (tlon-scry lanes))
  ;<  *  bind:m  (do-load head `!>(s))
  (pure:m ~)
::  The scheduling result the head returns to the model for this call.
::
++  tool-body
  |=  cards=(list card)
  ^-  (unit @t)
  ?~  cards  ~
  ?.  ?=([%give %fact *] i.cards)  $(cards t.cards)
  ?.  ?=([[%tools @ ~] ~] paths.p.i.cards)  $(cards t.cards)
  `!<(@t q.cage.p.i.cards)
::  Grants the head resolves for this turn are the catalog the model sees.
::
++  ex-offered
  |=  [expected=? actor=@p address=@t ceiling=(unit (list tool-grant:h))]
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (tlon-fixture actor address 'tlon_read_history' '{}' ~)
  ;<  ~  bind:m  (tlon-setup s (my ~[['source' (tlon-lane actor address ceiling)]]))
  ;<  =cage  bind:m  (got-peek /x/tool-call/source/4/control)
  =/  authority  ;;((unit tool-authority:adapter) q.q.cage)
  ;<  ~  bind:m  (ex-equal !>(?=(^ authority)) !>(&))
  =/  granted  ?~(authority ~ tools.u.authority)
  ;<  ~  bind:m  (ex-equal !>((tool-granted:tools 'cron_add' granted)) !>(expected))
  (ex-equal !>((lien granted |=(g=tool-grant:h =(%cron g)))) !>(expected))
++  test-owner-is-offered-scheduling-in-dm-and-channel
  %-  eval-mare
  ;<  ~  bind:(mare ,~)  (ex-offered & ~nec owner-dm ~)
  (ex-offered & ~nec room ~)
++  test-trusted-ship-is-not-offered-scheduling-in-dm
  %-  eval-mare
  (ex-offered | ~bus bus-dm `trusted-ceiling)
++  test-trusted-ship-is-not-offered-scheduling-in-channel
  %-  eval-mare
  (ex-offered | ~bus room `trusted-ceiling)
++  test-allowed-ship-is-not-offered-scheduling-in-dm
  %-  eval-mare
  (ex-offered | ~bus bus-dm `allowed-ceiling)
++  test-allowed-ship-is-not-offered-scheduling-in-channel
  %-  eval-mare
  (ex-offered | ~bus room `allowed-ceiling)
::  The head asks only the hand's ceiling, whoever the actor is.
::
++  test-no-ceiling-or-a-ceiling-with-cron-is-offered-scheduling
  %-  eval-mare
  ;<  ~  bind:(mare ,~)  (ex-offered & ~bus room ~)
  (ex-offered & ~bus room `~[%cron %tlon-read %tlon-write])
++  test-a-ceiling-without-cron-is-not-offered-scheduling-and-calls-are-refused
  %-  eval-mare
  =/  ceiling  `(list tool-grant:h)`~[%admin %tlon %web %tlon-read %tlon-write]
  ;<  ~  bind:(mare ,~)  (ex-offered | ~nec room `ceiling)
  (ex-refused room `ceiling refused-calls)
++  test-trusted-ship-is-not-offered-scheduling-in-channel-thread
  %-  eval-mare
  (ex-offered | ~bus room-thread `trusted-ceiling)
::  A call the catalog did not offer reaches the scheduler only if forged;
::  it must still change nothing and tell the model why.
::
++  refused-calls
  ^-  (list [name=@t args=@t])
  :~  ['cron_add' '{"schedule":"* * * * *","timezone":"UTC","prompt":"Forged","runs":"1"}']
      ['cron_list' '{}']
      ['cron_remove' '{"id":"0v1"}']
  ==
++  ex-refused
  |=  [address=@t ceiling=(unit (list tool-grant:h)) cases=(list [name=@t args=@t])]
  =/  m  (mare ,~)
  ^-  form:m
  ?~  cases  (pure:m ~)
  =/  s
    (tlon-fixture ~bus address name.i.cases args.i.cases (my ~[[0v1 (tlon-job ~bus address)]]))
  ;<  ~                bind:m  (tlon-setup s (my ~[['source' (tlon-lane ~bus address ceiling)]]))
  ;<  before=current-state   bind:m  get-state
  ;<  out=(list card)  bind:m  (do-tool name.i.cases args.i.cases)
  ;<  next=current-state     bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>([name.i.cases schedules.next]) !>([name.i.cases schedules.before]))
  ;<  ~  bind:m
    %+  ex-equal
      !>([name.i.cases (tool-body out)])
    !>([name.i.cases `'error: No authorized outstanding schedule request in this hand conversation'])
  (ex-refused address ceiling t.cases)
++  test-trusted-ship-scheduling-calls-are-refused-in-dm
  %-  eval-mare
  (ex-refused bus-dm `trusted-ceiling refused-calls)
++  test-trusted-ship-scheduling-calls-are-refused-in-channel
  %-  eval-mare
  (ex-refused room `trusted-ceiling refused-calls)
++  test-allowed-ship-scheduling-calls-are-refused-in-dm
  %-  eval-mare
  (ex-refused bus-dm `allowed-ceiling refused-calls)
++  test-allowed-ship-scheduling-calls-are-refused-in-channel
  %-  eval-mare
  (ex-refused room `allowed-ceiling refused-calls)
++  test-trusted-ship-scheduling-calls-are-refused-in-channel-thread
  %-  eval-mare
  (ex-refused room-thread `trusted-ceiling refused-calls)
::  The owner creates, lists, changes and cancels through the model tools.
::
++  owner-manages
  |=  address=@t
  =/  m  (mare ,~)
  ^-  form:m
  =/  lanes  (my ~[['source' (tlon-lane ~nec address ~)]])
  =/  add  '{"schedule":"0 9 * * *","timezone":"UTC","prompt":"Owner work","runs":"3"}'
  ;<  ~              bind:m  (tlon-setup (tlon-fixture ~nec address 'cron_add' add ~) lanes)
  ;<  *              bind:m  (do-tool 'cron_add' add)
  ;<  added=current-state  bind:m  get-state
  =/  created  ~(val by schedules.added)
  ;<  ~  bind:m
    %+  ex-equal
      !>(?~(created ~ `[actor state prompt]:i.created))
    !>(`['~nec' %active 'Owner work'])
  =/  job  (tlon-job ~nec address)
  ;<  ~  bind:m  (tlon-setup (tlon-fixture ~nec address 'cron_list' '{}' (my ~[[0v1 job]])) lanes)
  ;<  listed=(list card)  bind:m  (do-tool 'cron_list' '{}')
  ;<  ~  bind:m
    (ex-equal !>(?=(^ (find "Check status" (trip (fall (tool-body listed) ''))))) !>(&))
  =/  update
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['id' %s '0v1']  ['revision' %s (scot %uv (sham job))]
        :-  'args'
        %-  pairs:enjs:format
        :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Changed work']
            ['runs' %s '2']
        ==
    ==
  ;<  ~  bind:m
    (tlon-setup (tlon-fixture ~nec address 'cron_update' update (my ~[[0v1 job]])) lanes)
  ;<  *                bind:m  (do-tool 'cron_update' update)
  ;<  updated=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(prompt:(~(got by schedules.updated) 0v1)) !>('Changed work'))
  =/  remove  '{"id":"0v1"}'
  ;<  ~  bind:m
    (tlon-setup (tlon-fixture ~nec address 'cron_remove' remove (my ~[[0v1 job]])) lanes)
  ;<  *                bind:m  (do-tool 'cron_remove' remove)
  ;<  removed=current-state  bind:m  get-state
  (ex-equal !>(state:(~(got by schedules.removed) 0v1)) !>(%cancelled))
++  test-owner-manages-schedules-in-dm
  %-  eval-mare
  (owner-manages owner-dm)
++  test-owner-manages-schedules-in-channel
  %-  eval-mare
  (owner-manages room)
::  The owner's native and ACP schedule methods still create jobs for the
::  owner's own Tlon conversation.
::
++  test-owner-native-and-acp-schedule-paths-still-create
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  lanes  (my ~[['source' (tlon-lane ~nec room ~)]])
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Native work']
        ['runs' %s '1']
    ==
  =/  act=action:c  [%add 0v5 'source-binding' '~nec' %prompt args]
  ;<  ~               bind:m  (tlon-setup (tlon-fixture ~nec room 'calculate' '{}' ~) lanes)
  ;<  *               bind:m  (do-poke %harness-cron !>(`request:c`['native' act]))
  ;<  native=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.native) 0v5)) !>(%active))
  =/  payload
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['jsonrpc' %s '2.0']  ['id' %n '7']  ['method' %s 'harness/cron/add']
        :-  'params'
        %-  pairs:enjs:format
        :~  ['id' %s '0v6']  ['binding' %s 'source-binding']  ['actor' %s '~nec']
            ['kind' %s 'prompt']  ['args' args]
        ==
    ==
  ;<  *            bind:m  (do-frame payload)
  ;<  acp=current-state  bind:m  get-state
  (ex-equal !>(state:(~(got by schedules.acp) 0v6)) !>(%active))
::  The owner's own methods cannot create a Tlon job for another actor.
::
++  test-owner-methods-reject-a-tlon-job-for-a-non-owner-actor
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  lanes  (my ~[['source' (tlon-lane ~bus bus-dm `trusted-ceiling)]])
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'For bus']
        ['runs' %s '1']
    ==
  =/  act=action:c  [%add 0v5 'source-binding' '~bus' %prompt args]
  ;<  ~                bind:m  (tlon-setup (tlon-fixture ~bus bus-dm 'calculate' '{}' ~) lanes)
  ;<  out=(list card)  bind:m  (do-poke %harness-cron !>(`request:c`['native' act]))
  ;<  next=current-state     bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.next) 0v5)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal
      !>((cron-result out))
    !>(`(unit (each json @t))``[%| 'This conversation is not permitted to schedule'])
  =/  payload
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['jsonrpc' %s '2.0']  ['id' %n '7']  ['method' %s 'harness/cron/add']
        :-  'params'
        %-  pairs:enjs:format
        :~  ['id' %s '0v6']  ['binding' %s 'source-binding']  ['actor' %s '~bus']
            ['kind' %s 'prompt']  ['args' args]
        ==
    ==
  ;<  sent=(list card)  bind:m  (do-frame payload)
  ;<  acp=current-state       bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.acp) 0v6)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal
      !>(?=(^ (find "This conversation is not permitted to schedule" (acp-sent sent))))
    !>(&)
  ::  A hand that does not answer is an outage, not a refusal.
  ;<  ~                    bind:m  (tlon-setup (tlon-fixture ~bus bus-dm 'calculate' '{}' ~) ~)
  ;<  down=(list card)     bind:m  (do-poke %harness-cron !>(`request:c`['native' act]))
  %+  ex-equal
    !>((cron-result down))
  !>(`(unit (each json @t))``[%| 'Source hand authority is unavailable'])
++  acp-sent
  |=  cards=(list card)
  ^-  tape
  %-  zing
  %+  murn  cards
  |=  =card
  ^-  (unit tape)
  ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
  =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
  =/  action  !<(action:v1:ac data)
  ?.  ?=(%send -.action)  ~
  `(trip payload.action)
::  A second hand's binding cannot schedule on a Tlon session whose hand
::  ceiling forbids it; a session bound only through another hand still can.
::
++  test-another-hands-binding-cannot-schedule-on-a-forbidden-tlon-session
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  lanes  (my ~[['source' (tlon-lane ~bus bus-dm `trusted-ceiling)]])
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Through bridge']
        ['runs' %s '1']
    ==
  =/  act=action:c  [%add 0v5 'bridge-binding' '~bus' %prompt args]
  =/  bridge=binding:hh  ['bridge' bus-dm 'source' ~['~bus'] &]
  =/  s  (tlon-fixture ~bus bus-dm 'calculate' '{}' ~)
  =.  bindings.hands.s  (~(put by bindings.hands.s) 'bridge-binding' bridge)
  ;<  ~               bind:m  (tlon-setup s lanes)
  ;<  *               bind:m  (do-poke %harness-cron !>(`request:c`['native' act]))
  ;<  shared=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.shared) 0v5)) !>(|))
  =.  bindings.hands.s  (my ~[['bridge-binding' bridge]])
  ;<  ~             bind:m  (tlon-setup s lanes)
  ;<  *             bind:m  (do-poke %harness-cron !>(`request:c`['native' act]))
  ;<  only=current-state  bind:m  get-state
  (ex-equal !>(state:(~(got by schedules.only) 0v5)) !>(%active))
++  cron-result
  |=  cards=(list card)
  ^-  (unit (each json @t))
  ?~  cards  ~
  ?.  ?=([%give %fact *] i.cards)  $(cards t.cards)
  ?.  ?=([[%crons @ ~] ~] paths.p.i.cards)  $(cards t.cards)
  `!<((each json @t) q.cage.p.i.cards)
::  A Tlon conversation the bot is in that nobody has written in yet: its
::  log holds only its configuration, and anyone there may speak.
::
++  fresh-fixture
  |=  address=@t
  ^-  current-state
  =/  s  fixture
  =.  sessions.s  (my ~[['source' [~[[%config-replaced (pin:hl builtin-config:defaults)]] 1]]])
  =.  bindings.hands.s  (my ~[['source-binding' ['tlon' address 'source' ~['*'] &]]])
  s
::  .speaker's first message in that conversation, already answered.
::
++  first-message
  |=  [s=current-state address=@t speaker=@p at=@da]
  ^-  current-state
  =/  who  (scot %p speaker)
  =/  input=admitted-input:h
    :*  0v8  [%hand 'source-binding' 'tlon' address 'human-request' who]  ~
        `[%hand 'source-binding']  at  [%user 'Hello']
    ==
  =/  source  (~(got by sessions.s) 'source')
  =.  sessions.s
    (~(put by sessions.s) 'source' source(log [[%input-received input] log.source]))
  =.  observations.hands.s
    %+  ~(put by observations.hands.s)  0v8
    ['source-binding' 'human-request' who 'Hello' at %completed]
  s
::  Fire the schedule wake the head has armed.
::
++  fire-wake
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  armed=current-state  bind:m  get-state
  =/  at  (need schedule-wake.armed)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at)))
  ;<  *  bind:m  (do-arvo /schedules/(scot %da at) [%behn %wake ~])
  get-state
::  The owner schedules work from a conversation with no input yet. It
::  runs on its own session, and a first message there leaves it active.
::
++  survives-first-message
  |=  [address=@t speaker=@p]
  =/  m  (mare ,~)
  ^-  form:m
  =/  args=json
    %-  pairs:enjs:format
    ~[['schedule' %s '0 * * * *'] ['timezone' %s 'UTC'] ['prompt' %s 'Hourly digest']]
  =/  add=action:c  [%add 0v1 'source-binding' '~nec' %prompt args]
  =/  lanes  (my ~[['source' (tlon-lane ~nec address ~)]])
  ;<  ~  bind:m  (tlon-setup (fresh-fixture address) lanes)
  ;<  added=(list card)  bind:m  (do-poke %harness-cron !>(`request:c`['fresh' add]))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] (cron-result added))) !>(&))
  ;<  created=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.created) 0v1)) !>(%active))
  ::  Loading wakes a tick later for upkeep; the job's own wake follows.
  ;<  woken=current-state  bind:m  fire-wake
  =/  first  (~(got by schedules.woken) 0v1)
  ;<  ran=current-state  bind:m
    ?^  last.first  (pure:(mare ,current-state) woken)
    fire-wake
  =/  job  (~(got by schedules.ran) 0v1)
  ;<  ~  bind:m  (ex-equal !>([state reason]:job) !>([%active '']))
  ;<  ~  bind:m  (ex-equal !>(?=(^ last.job)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  lien  ~(val by observations.hands.ran)
          |=(o=observation:hh =('schedule-0v1' binding.o))
    !>(&)
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m  (reload (first-message ran address speaker now.bowl))
  ;<  spoken=current-state  bind:m  get-state
  (ex-equal !>([state reason]:(~(got by schedules.spoken) 0v1)) !>([%active '']))
::  A schedule's run conversation copies its source's record. From a source
::  that uses the default model, its runs use the default in force when they
::  start; from one with a model of its own, they keep that model. Gives the
::  model of the request its first run dispatches.
::
++  run-model-after-a-default-change
  |=  own=session-config:h
  =/  m  (mare ,@t)
  ^-  form:m
  ;<  body=json  bind:m  (first-run-after-a-default-change own)
  ?>  ?=(%o -.body)
  (pure:m (so:dejs:format (~(got by p.body) 'model')))
::  The body of the request the first run dispatches.
++  first-run-after-a-default-change
  |=  own=session-config:h
  =/  later  builtin-config:defaults
  (first-run own [%defaults later(model 'later-default')])
::  The body of the request the first run dispatches, from a source whose
::  record is .own when the schedule is added, after .change.
++  first-run
  |=  [own=session-config:h change=action:h]
  =/  m  (mare ,json)
  ^-  form:m
  =/  args=json
    %-  pairs:enjs:format
    ~[['schedule' %s '0 * * * *'] ['timezone' %s 'UTC'] ['prompt' %s 'Hourly digest']]
  =/  add=action:c  [%add 0v1 'source-binding' '~nec' %prompt args]
  =/  s  (fresh-fixture room)
  =.  sessions.s  (my ~[['source' [~[[%config-replaced own]] 1]]])
  =.  provider-keys.s
    (~(gas by provider-keys.s) ~[['openai-device' 'fixture-token'] ['openai-account' 'fixture-account']])
  ;<  ~  bind:m  (tlon-setup s (my ~[['source' (tlon-lane ~nec room ~)]]))
  ;<  added=(list card)  bind:m  (do-poke %harness-cron !>(`request:c`['fresh' add]))
  ?>  ?=([~ %& *] (cron-result added))
  ;<  *  bind:m  (do-poke %harness-action-1 !>(change))
  ::  Loading wakes a tick later for upkeep; the job's own wake follows.
  =/  wakes=@ud  3
  |-  ^-  form:m
  ?:  =(0 wakes)  |=(state |+~[leaf+"the schedule dispatched no request"])
  ;<  armed=current-state  bind:m  get-state
  =/  at  (need schedule-wake.armed)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at)))
  ;<  woken=(list card)  bind:m  (do-arvo /schedules/(scot %da at) [%behn %wake ~])
  =/  sent  (requests woken)
  ?~  sent  $(wakes (dec wakes))
  (pure:m (need (de:json:html q:(need body.request.i.sent))))
++  test-a-schedule-from-a-following-conversation-runs-on-the-default-in-force
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  base  builtin-config:defaults
  ;<  model=@t  bind:m  (run-model-after-a-default-change [~ | system.base tools.base])
  (ex-equal !>(model) !>('later-default'))
++  test-a-schedule-from-a-conversation-with-its-own-model-keeps-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  base  builtin-config:defaults
  ;<  model=@t  bind:m  (run-model-after-a-default-change (pin:hl base(model 'own-model')))
  (ex-equal !>(model) !>('own-model'))
::  A run follows its source conversation's zero data retention while its
::  schedule exists, as the source has it when the run's request is issued.
::  The run's own record does not copy it.
++  on-openrouter
  ^-  session-config:h
  =/  base  builtin-config:defaults
  (pin:hl base(url 'https://openrouter.ai/api/v1/chat/completions', model 'own-model'))
++  zdr-routing
  ^-  (unit json)
  `(need (de:json:html '{"zdr":true,"data_collection":"deny"}'))
++  provider-of
  |=  body=json
  ^-  (unit json)
  ?>  ?=(%o -.body)
  (~(get by p.body) 'provider')
++  test-a-schedule-run-follows-its-sources-zero-data-retention-without-copying-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  on-openrouter
  ;<  body=json  bind:m  (first-run own(zdr &) [%config 'source' own(zdr &)])
  ;<  after=current-state  bind:m  get-state
  =/  run  run-sid:(~(got by schedules.after) 0v1)
  =/  records
    %+  murn  log:(~(got by sessions.after) run)
    |=(e=event:h ?.(?=(%config-replaced -.e) ~ `zdr.config.e))
  ;<  ~  bind:m  (ex-equal !>(records) !>(~[|]))
  (ex-equal !>((provider-of body)) !>(zdr-routing))
++  test-a-schedule-run-requires-zero-data-retention-its-source-turned-on-after-it-was-added
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  on-openrouter
  ;<  body=json  bind:m  (first-run own [%config 'source' own(zdr &)])
  (ex-equal !>((provider-of body)) !>(zdr-routing))
++  test-a-schedule-run-stops-requiring-zero-data-retention-its-source-turned-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  on-openrouter
  ;<  body=json  bind:m  (first-run own(zdr &) [%config 'source' own])
  (ex-equal !>((provider-of body)) !>(~))
::  A rehearsal started from a run follows the run's source in turn.
++  test-a-rehearsal-from-a-schedule-run-follows-the-runs-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  own  on-openrouter
  =/  sid  'rehearse--schedule-0v1--1--call-1'
  =/  input=admitted-input:h
    [0v1 [%rehearsal 'schedule-0v1' 'call-1' 'draft'] ~ ~ t0 [%user 'Try it']]
  =.  schedules.s  (my ~[[0v1 job]])
  =.  provider-keys.s  (my ~[['openrouter' 'fixture-key']])
  =.  sessions.s
    %-  my
    :~  ['source' [~[[%config-replaced own(zdr &)]] 1]]
        ['schedule-0v1' [~[[%config-replaced own]] 1]]
        [sid [~[[%input-received input] [%config-replaced own]] 1]]
    ==
  ;<  ~  bind:m  (setup s)
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%send sid 'Again']))
  =/  request  (snag 0 (requests sent))
  (ex-equal !>((provider-of (need (de:json:html q:(need body.request.request))))) !>(zdr-routing))
::  A fork and a fork at a point of a schedule's run start with the zero data
::  retention the run's source requires, recorded above the fork event, and
::  keep it after the source turns it off. A fork at a point of that fork,
::  from below its fork event, starts with it too, as the fork requires it.
++  provider-sent
  |=  sid=@t
  =/  m  (mare ,(unit json))
  ^-  form:m
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%send sid 'Again']))
  =/  request  (snag 0 (requests sent))
  (pure:m (provider-of (need (de:json:html q:(need body.request.request)))))
++  above-fork
  |=  [s=current-state sid=@t]
  ^-  (list event:h)
  =/  log  log:(~(got by sessions.s) sid)
  |-  ^-  (list event:h)
  ?~  log  ~
  ?:  ?=(%forked -.i.log)  ~
  [i.log $(log t.log)]
++  test-forks-of-a-schedule-run-start-with-what-its-source-required
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  own  on-openrouter
  =/  input=admitted-input:h  [0v1 [%poke ~zod] `~zod ~ t0 [%user 'Check status']]
  =/  run=(list event:h)
    :~  [%command-completed 0v1 'help' 'Help.']
        [%input-received input]
        [%config-replaced own]
    ==
  =.  schedules.s  (my ~[[0v1 job]])
  =.  provider-keys.s  (my ~[['openrouter' 'fixture-key']])
  =.  sessions.s
    (my ~[['source' [~[[%config-replaced own(zdr &)]] 1]] ['schedule-0v1' [run 1]]])
  ;<  ~  bind:m  (setup s)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork 'schedule-0v1' 'copy']))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork-at 'schedule-0v1' 'branch' 3]))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork-at 'copy' 'nested' 3]))
  ;<  made=current-state  bind:m  get-state
  ;<  *  bind:m  (do-poke %harness-action-1 !>(`action:h`[%config 'source' own]))
  ;<  from-run=(unit json)  bind:m  (provider-sent 'schedule-0v1')
  ;<  from-copy=(unit json)  bind:m  (provider-sent 'copy')
  ;<  from-branch=(unit json)  bind:m  (provider-sent 'branch')
  ;<  from-nested=(unit json)  bind:m  (provider-sent 'nested')
  =/  record=(list event:h)  ~[[%config-replaced own(zdr &)]]
  ;<  ~  bind:m  (ex-equal !>((above-fork made 'copy')) !>(record))
  ;<  ~  bind:m  (ex-equal !>((above-fork made 'branch')) !>(record))
  ;<  ~  bind:m  (ex-equal !>((above-fork made 'nested')) !>(record))
  ;<  ~  bind:m  (ex-equal !>(from-run) !>(`(unit json)`~))
  ;<  ~  bind:m  (ex-equal !>(from-copy) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>(from-branch) !>(zdr-routing))
  (ex-equal !>(from-nested) !>(zdr-routing))
++  test-a-schedule-from-a-tlon-channel-with-no-input-runs-and-survives-its-first-message
  %-  eval-mare
  (survives-first-message room ~bus)
++  test-a-schedule-from-the-owners-dm-with-no-input-runs-and-survives-its-first-message
  %-  eval-mare
  (survives-first-message owner-dm ~nec)
::  A schedule made in the owner's DM before his first message there, as a
::  Steward create into a DM the hand has just opened is, saves the tools of
::  a conversation nobody administers yet: no %skill-write. One made after
::  his message saves it. The narrower set stays within his live grants once
::  he writes, so his message does not pause the job (the test above), and it
::  runs without that tool. Neither saves a family a Tlon conversation is not
::  offered.
::
++  test-a-dm-schedule-saves-skill-write-only-after-the-owners-first-message-and-no-trimmed-family
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args=json
    %-  pairs:enjs:format
    ~[['schedule' %s '0 * * * *'] ['timezone' %s 'UTC'] ['prompt' %s 'Hourly digest']]
  =/  add=action:c  [%add 0v1 'source-binding' '~nec' %prompt args]
  =/  lanes  (my ~[['source' (tlon-lane ~nec owner-dm ~)]])
  =/  saved
    |=  s=current-state
    =/  m  (mare ,(list tool-grant:h))
    ^-  form:m
    ;<  ~  bind:m  (tlon-setup s lanes)
    ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['fresh' add]))
    ;<  made=current-state  bind:m  get-state
    (pure:m tools:(~(got by schedules.made) 0v1))
  ;<  narrow=(list tool-grant:h)  bind:m  (saved (fresh-fixture owner-dm))
  ;<  wide=(list tool-grant:h)  bind:m
    (saved (first-message (fresh-fixture owner-dm) owner-dm ~nec t0))
  =/  has  |=([tools=(list tool-grant:h) tool=tool-grant:h] ?=(^ (find ~[tool] tools)))
  =/  trimmed
    |=  tools=(list tool-grant:h)
    %+  lien  tools
    |=(g=tool-grant:h |(?=([%clay *] g) =(%author g) =(%peers g) =(%workspace g)))
  ;<  ~  bind:m  (ex-equal !>([(has narrow %skill-write) (has wide %skill-write)]) !>([| &]))
  ;<  ~  bind:m  (ex-equal !>([(trimmed narrow) (trimmed wide)]) !>([| |]))
  %+  ex-equal  !>((skip narrow |=(tool=tool-grant:h (has wide tool))))
  !>(`(list tool-grant:h)`~)
::  A Tlon job whose actor is not the owner must not run, and shows as paused
::  rather than cancelled or removed.
::
++  test-existing-non-owner-schedule-pauses-and-does-not-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  bus
    =/  j  (tlon-job ~bus bus-dm)
    j(binding 'bus-binding', sid 'bus-source', run-sid 'schedule-0v1')
  =/  nec
    =/  j  (tlon-job ~nec owner-dm)
    j(binding 'nec-binding', sid 'nec-source', run-sid 'schedule-0v2')
  =/  gone  bus(binding 'gone-binding', run-sid 'schedule-0v3')
  =.  sessions.s
    %-  my
    :~  ['bus-source' [~[[%config-replaced (pin:hl defaults.s)]] 1]]
        ['nec-source' [~[[%config-replaced (pin:hl defaults.s)]] 1]]
        ['schedule-0v1' [~[[%config-replaced (pin:hl defaults.s)]] 1]]
        ['schedule-0v2' [~[[%config-replaced (pin:hl defaults.s)]] 1]]
    ==
  =.  bindings.hands.s
    %-  my
    :~  ['bus-binding' ['tlon' bus-dm 'bus-source' ~['~bus'] &]]
        ['nec-binding' ['tlon' owner-dm 'nec-source' ~['~nec'] &]]
        ['schedule-0v1' ['tlon' bus-dm 'schedule-0v1' ~['~bus'] &]]
        ['schedule-0v2' ['tlon' owner-dm 'schedule-0v2' ~['~nec'] &]]
    ==
  =.  schedules.s  (my ~[[0v1 bus] [0v2 nec] [0v3 gone]])
  =/  lanes
    %-  my
    :~  ['bus-source' (tlon-lane ~bus bus-dm `trusted-ceiling)]
        ['nec-source' (tlon-lane ~nec owner-dm ~)]
    ==
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate (tlon-scry lanes))
  ;<  ~  bind:m  (wait ~d1)
  ;<  *  bind:m  (reload s)
  ;<  next=current-state  bind:m  get-state
  =/  ran
    |=  run=@t
    (lien ~(val by observations.hands.next) |=(o=observation:hh =(run binding.o)))
  ;<  ~  bind:m  (ex-equal !>((ran 'schedule-0v2')) !>(&))
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.next) 0v1)) !>(%paused))
  ;<  ~  bind:m
    %+  ex-equal
      !>(reason:(~(got by schedules.next) 0v1))
    !>('The source conversation is not permitted to schedule; cancel this schedule to clear it')
  ;<  ~  bind:m
    %+  ex-equal
      !>(reason:(~(got by schedules.next) 0v3))
    !>('Source hand or conversation authority changed; explicit rescheduling is required')
  ;<  ~  bind:m  (ex-equal !>(remaining:(~(got by schedules.next) 0v1)) !>(remaining.bus))
  (ex-equal !>((ran 'schedule-0v1')) !>(|))
::  A conversation's saved config can still list the retired %code grant, so
::  a schedule made there after the upgrade saves it. The owner's DM schedule
::  and reminder carry it and their source conversation no longer does; both
::  stay active and the schedule still runs. Their saved grants also hold the
::  families a Tlon conversation is not offered; the run is still offered them.
::
++  test-an-owners-dm-schedule-saved-with-retired-code-and-trimmed-families-stays-active-and-runs-with-them
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  What the owner's DM turn held when its conversation listed %code, and
  ::  the run configuration a schedule created from it saved.
  =/  held=(list tool-grant:h)
    :~  [%clay ~]  %web  %curl  %skills  %skill-write  %author  %subagents  %peers  %corpus
        %workspace  %code  %tlon  %tlon-read  %tlon-write  %admin  %cron
    ==
  =/  run=(list tool-grant:h)
    :~  [%clay ~]  %web  %curl  %skills  %skill-write  %author  %peers  %corpus  %workspace
        %tlon  %tlon-read  %tlon-write
    ==
  =/  work  (tlon-job ~nec owner-dm)
  =.  tools.work  held
  =/  note
    =/  act=action:c
      :*  %add  0v2  'source-binding'  '~nec'  %reminder
          (pairs:enjs:format ~[['at' %s '2026-09-11T00:00:00Z'] ['text' %s 'Stand up']])
      ==
    (create:schedule act ['tlon' owner-dm 'source' ~['~nec'] &] held t0)
  =/  s  (tlon-fixture ~nec owner-dm 'calculate' '{}' (my ~[[0v1 work] [0v2 note]]))
  =.  s  (with-tools (routed s) 'schedule-0v1' run)
  =.  sessions.s  (~(put by sessions.s) 'schedule-0v2' [~[[%config-replaced (pin:hl defaults.s)]] 1])
  =.  bindings.hands.s
    (~(put by bindings.hands.s) 'schedule-0v2' ['tlon' owner-dm 'schedule-0v2' ~['~nec'] &])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate (tlon-scry (my ~[['source' (tlon-lane ~nec owner-dm ~)]])))
  ;<  ~  bind:m  (wait ~d1)
  ;<  ran=(list card)  bind:m  (reload s)
  ;<  next=current-state  bind:m  get-state
  =/  kept  |=(id=@uv [state reason]:(~(got by schedules.next) id))
  ;<  ~  bind:m  (ex-equal !>((kept 0v1)) !>([%active '']))
  ;<  ~  bind:m  (ex-equal !>((kept 0v2)) !>([%active '']))
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  lien  ~(val by observations.hands.next)
          |=(o=observation:hh =('schedule-0v1' binding.o))
    !>(&)
  =/  offered  (catalog ran)
  %+  ex-equal
    !>((turn `(list @t)`~['read_desk_file' 'propose_skill' 'ask_peer' 'workspace'] (cury offers offered)))
  !>(~[& & & &])
++  test-a-limited-run-denies-ambient-tools-when-the-hand-stops-mid-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  work  (tlon-job ~nec owner-dm)
  =.  tools.work  ~[%limited]
  =/  s  (routed (tlon-fixture ~nec owner-dm 'calculate' '{}' (my ~[[0v1 work]])))
  =.  s  (with-tools s run-sid.work tools.work)
  ;<  ~  bind:m  prepare
  ;<  ~  bind:m  (set-scry-gate (tlon-scry (my ~[['source' (tlon-lane ~nec owner-dm ~)]])))
  ;<  ~  bind:m  (wait ~d1)
  ;<  ran=(list card)  bind:m  (reload s)
  =/  sent  (snag 0 (requests ran))
  ;<  ~  bind:m  (ex-equal !>((catalog ran)) !>(~))
  ::  Stop the adapter while the model is deciding what to call.
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  =/  calls
    :~  ['fact' 'memory' '{"operation":"read","name":"garden"}']
        ['history' 'lcm_search' '{"query":"garden"}']
    ==
  ;<  next=(list card)  bind:m  (do-arvo wire.sent (answer:hand '' calls))
  ;<  final=current-state  bind:m  get-state
  =/  results  (tool-results:hand log:(~(got by sessions.final) run-sid.work))
  =/  denied  'rejected: tool is not granted for this session'
  ;<  ~  bind:m  (ex-equal !>(results) !>((my ~[['fact' denied] ['history' denied]])))
  ;<  ~  bind:m  (ex-equal !>((lent (requests next))) !>(1))
  (ex-equal !>((catalog next)) !>(~))
::
::  A channel schedule whose saved grants hold the families a Tlon
::  conversation is not offered stays active while its source grants them,
::  and pauses once the source stops granting one.
::
++  test-a-channel-schedule-with-trimmed-families-pauses-only-when-its-source-revokes-one
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved=(list tool-grant:h)
    :~  [%clay ~]  %web  %skills  %peers  %corpus  %workspace  %tlon  %tlon-read  %tlon-write
    ==
  =/  after
    |=  granted=(list tool-grant:h)
    =/  m  (mare ,[@tas @t])
    ^-  form:m
    =/  work  (tlon-job ~nec room)
    =.  tools.work  saved
    =/  s  (with-tools (tlon-fixture ~nec room 'calculate' '{}' (my ~[[0v1 work]])) 'source' granted)
    ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
    ;<  ~  bind:m  (set-scry-gate (tlon-scry (my ~[['source' (tlon-lane ~nec room ~)]])))
    ;<  ~  bind:m  (wait ~d1)
    ;<  *  bind:m  (reload s)
    ;<  next=current-state  bind:m  get-state
    (pure:m [state reason]:(~(got by schedules.next) 0v1))
  ;<  live=[@tas @t]  bind:m  (after saved)
  ;<  revoked=[@tas @t]  bind:m  (after (skip saved |=(g=tool-grant:h =(%peers g))))
  (ex-equal !>([live -.revoked]) !>([[%active ''] %paused]))
::  Settle the failed turn's publication before requesting a scheduler retry.
::
++  retry-browser-request
  |=  sent=http-card:renew
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  ;<  *  bind:m  (do-arvo wire.sent [%iris %http-response %finished [401 ~] ~])
  ;<  failed=current-state  bind:m  get-state
  =/  j  (~(got by schedules.failed) 0v1)
  =/  input  (need last.j)
  =/  claim=request:hh  ['claim' [%claim hand.j input 'publisher']]
  =/  delivered=request:hh  ['deliver' [%receipt hand.j input 'publisher' %delivered 'post']]
  ;<  *  bind:m  (do-poke %harness-hand !>(claim))
  ;<  *  bind:m  (do-poke %harness-hand !>(delivered))
  ;<  cards=(list card)  bind:m  (do-poke %harness-cron !>(`request:c`['retry' [%retry 0v1 input]]))
  ;<  ~  bind:m  (ex-equal !>((lent (requests cards))) !>(1))
  (pure:m (snag 0 (requests cards)))
++  scheduled-browser-request
  |=  [mode=?(%retry %follow-up) sent=http-card:renew run=@t]
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  ?:  =(%retry mode)
    ;<  again=http-card:renew  bind:m  (retry-browser-request sent)
    (retry-browser-request again)
  ;<  *  bind:m  (do-arvo wire.sent (answer:hand 'First digest delivered.' ~))
  ::  Same binding, same actor, different input from the timer's.
  =/  follow=request:hh  ['follow' [%observe run 'manual-followup' '~nec' 'Check again']]
  ;<  cards=(list card)  bind:m  (do-poke %harness-hand !>(follow))
  ;<  ~  bind:m  (ex-equal !>((lent (requests cards))) !>(1))
  (pure:m (snag 0 (requests cards)))
::  Run a saved timer to the model, then ask the head to dispatch a browser
::  call. The old desk omitted the direct server from the run's config.
::
++  ex-scheduled-browser
  |=  mode=?(%legacy %narrowed %group %group-revoked %revoked %retry %follow-up)
  =/  m  (mare ,~)
  ^-  form:m
  =/  group  ?=(?(%group %group-revoked) mode)
  =/  address  ?:(group room owner-dm)
  =/  server  ?:(group '~zod-mcp' 'kernel-browser')
  =/  held=(list tool-grant:h)  ~[[%mcp server]]
  =/  work  (tlon-job ~nec address)
  =.  tools.work  held
  =/  s  (routed (tlon-fixture ~nec address 'calculate' '{}' (my ~[[0v1 work]])))
  =.  s  (with-tools s 'source' held)
  =.  mcp-servers.s
    %-  my
    :~  ['kernel-browser' ['Kernel' 'https://kernel.test/mcp' ~ &]]
        ['~zod-mcp' ['Aggregate' 'urbit://~zod/mcp-proxy' ~ &]]
    ==
  =/  run-tools=(list tool-grant:h)
    ?:(group held ~)
  =.  s  (with-tools s run-sid.work run-tools)
  =?  sessions.s  =(%narrowed mode)
    =/  run  (~(got by sessions.s) run-sid.work)
    ::  A new job started with the direct route, then explicitly lost it.
    =.  log.run  (snoc log.run [%config-replaced (pin:hl defaults.s(tools held))])
    (~(put by sessions.s) run-sid.work run)
  =/  lanes  (my ~[['source' (tlon-lane ~nec address ~)]])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate (tlon-scry lanes))
  ;<  ~  bind:m  (wait ~d1)
  ;<  ran=(list card)  bind:m  (reload s)
  =/  request  (snag 0 (requests ran))
  ;<  ~  bind:m  (ex-equal !>((offers (catalog ran) 'browser_share')) !>(|))
  ;<  ~  bind:m
    %+  ex-equal
      !>((offers (catalog ran) 'call_mcp_tool'))
    !>(?=(?(%legacy %group %retry %follow-up %revoked %group-revoked) mode))
  ::  Remove ownership after the model request, before its tool call arrives.
  =?  lanes  ?=(?(%revoked %group-revoked) mode)  (my ~[['source' (tlon-lane ~bus address ~)]])
  ;<  ~  bind:m  (set-scry-gate (tlon-scry lanes))
  ;<  active=http-card:renew  bind:m
    ?.  ?=(?(%retry %follow-up) mode)  (pure:(mare ,http-card:renew) request)
    (scheduled-browser-request mode request run-sid.work)
  =/  name  ?:(group 'browser_browser_session_create' 'browser_session_create')
  =/  args  (en:json:html (pairs:enjs:format ~[['server' %s server] ['name' %s name] ['arguments' %s '{}']]))
  ;<  result=(list card)  bind:m
    (do-arvo wire.active (answer:hand '' ~[['browse' 'call_mcp_tool' args]]))
  ?:  =(%group mode)
    %+  ex-equal
      !>((lien result |=(=card ?=([%pass [%local-mcp-request *] %agent *] card))))
    !>(&)
  ?:  ?=(?(%legacy %retry) mode)
    %+  ex-equal
      !>((lien result |=(=card ?=([%pass [%tool-2 *] %arvo %i %request *] card))))
    !>(&)
  ;<  final=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.final) run-sid.work)
  (ex-equal !>((tool-result:hand log)) !>('rejected: tool is not granted for this session'))
++  test-a-schedule-saved-with-the-direct-browser-route-can-use-it-after-upgrade
  %-  eval-mare
  (ex-scheduled-browser %legacy)
++  test-retrying-a-failed-scheduled-browser-turn-twice-still-dispatches-its-tool
  %-  eval-mare
  (ex-scheduled-browser %retry)
++  test-a-follow-up-on-the-same-run-binding-cannot-borrow-the-schedules-browser
  %-  eval-mare
  (ex-scheduled-browser %follow-up)
++  test-removing-the-direct-route-from-a-schedules-config-stops-browser-calls
  %-  eval-mare
  (ex-scheduled-browser %narrowed)
++  test-an-owners-channel-schedule-can-use-its-saved-proxy-grant
  %-  eval-mare
  (ex-scheduled-browser %group)
++  test-a-channel-schedule-losing-its-owner-before-dispatch-cannot-use-the-browser
  %-  eval-mare
  (ex-scheduled-browser %group-revoked)
++  test-an-owner-dm-schedule-losing-its-owner-before-dispatch-cannot-use-the-browser
  %-  eval-mare
  (ex-scheduled-browser %revoked)
::  .s with .sid's configuration replaced by its Defaults granting .tools.
::
++  with-tools
  |=  [s=current-state sid=@t tools=(list tool-grant:h)]
  ^-  current-state
  =/  found  (~(got by sessions.s) sid)
  =.  log.found  (snoc (snip log.found) [%config-replaced (pin:hl defaults.s(tools tools))])
  s(sessions (~(put by sessions.s) sid found))
::  .s with its Defaults on a provider it has a key for, so that a turn
::  sends a request.
::
++  routed
  |=  s=current-state
  ^-  current-state
  =.  provider-keys.s  (my ~[['openrouter' 'fixture-key']])
  s(url.defaults 'https://openrouter.ai/api/v1/chat/completions')
::  Tool names of the first provider request among .cards.
::
++  catalog
  |=  cards=(list card)
  ^-  (list @t)
  =/  sent  (requests cards)
  ?~  sent  ~
  =,  dejs:format
  %.  (need (de:json:html q:(need body.request.i.sent)))
  (ot ~[tools+(ar (ot ~[function+(ot ~[name+so])]))])
++  offers
  |=  [names=(list @t) name=@t]
  ^-  ?
  ?=(^ (find ~[name] names))
::  A conversation, and a subagent started from it, stay inside the hand's
::  ceiling. The hand's ceiling for another actor does not carry %tlon
::  (harness-tlon-authority); here the head is given one, and the owner's
::  conversation none.
::
++  delegated-tools
  |=  [actor=@p address=@t ceiling=(unit (list tool-grant:h))]
  =/  m  (mare ,[parent=(list tool-grant:h) child=(list @t)])
  ^-  form:m
  =/  granted  `(list tool-grant:h)`~[%subagents %web %tlon %workspace]
  =/  lanes  (my ~[['source' (tlon-lane actor address ceiling)]])
  =/  parent-state
    |=  name=@t
    (with-tools (routed (tlon-fixture actor address name '{}' ~)) 'source' granted)
  ::  The parent's own outstanding hand call shows its grants.
  ;<  ~  bind:m  (tlon-setup (parent-state 'tlon_read_history') lanes)
  ;<  own=cage  bind:m  (got-peek /x/tool-call/source/4/control)
  =/  authority  ;;((unit tool-authority:adapter) q.q.own)
  ::  A child of its outstanding run_subagent call asks the provider.
  ;<  ~  bind:m  (tlon-setup (parent-state 'run_subagent') lanes)
  ;<  spawned=(list card)  bind:m
    (do-poke %harness-effect !>(`effect:h`[4 [%spawn 'source' 'control' 'Child work' ~]]))
  (pure:m [?~(authority ~ tools.u.authority) (catalog spawned)])
++  ex-delegated
  |=  [held=? actor=@p address=@t ceiling=(unit (list tool-grant:h))]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [parent=(list tool-grant:h) child=(list @t)]  bind:m
    (delegated-tools actor address ceiling)
  =/  holds
    |=  grant=tool-grant:h
    (lien parent |=(g=tool-grant:h =(g grant)))
  %+  ex-equal
    !>  :~  [(holds %tlon) (holds %workspace) (holds %web)]
            :*  (offers child 'tlon')  (offers child 'workspace')
                (offers child 'web_search')
            ==
        ==
  !>(~[[held | &] [held | &]])
++  guest-ceiling  `(list tool-grant:h)`~[%subagents %web %workspace %tlon-read %tlon-write]
++  test-subagent-stays-within-its-parent-conversations-ceiling
  %-  eval-mare
  ;<  ~  bind:(mare ,~)  (ex-delegated | ~bus bus-dm `guest-ceiling)
  (ex-delegated | ~bus room `guest-ceiling)
++  test-owner-and-owner-subagents-keep-tlon
  %-  eval-mare
  ;<  ~  bind:(mare ,~)  (ex-delegated & ~nec owner-dm ~)
  (ex-delegated & ~nec room ~)
::  Snapshots the head gave its schedule subscribers in one event.
::
++  feed
  |=  cards=(list card)
  ^-  (list schedules:c)
  %+  murn  cards
  |=  =card
  ^-  (unit schedules:c)
  ?.  ?=([%give %fact [[%v2 %schedule-events ~] ~] %harness-schedules-2 *] card)
    ~
  `!<(schedules:c q.cage.p.card)
++  test-new-schedule-subscriber-alone-gets-the-full-set
  %-  eval-mare
  ;<  ~  bind:(mare ,~)  (ex-initial-set ~)
  (ex-initial-set (my ~[[0v1 job]]))
++  ex-initial-set
  |=  jobs=schedules:c
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  jobs
  ;<  ~                bind:m  (setup s)
  ;<  out=(list card)  bind:m  (do-watch /v2/schedule-events)
  ;<  *                bind:m  (do-leave /v2/schedule-events)
  (ex-cards out ~[(ex-fact ~ %harness-schedules-2 !>(jobs))])
++  test-foreign-ship-cannot-watch-schedules
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup fixture)
  (ex-fail ((do-as ~nec) (do-watch /v2/schedule-events)))
::  The feed moved to /v2 with the delivery mode. A load kicks a subscriber
::  left on /v1, which then watches again, and /v1 is no longer served.
::
++  test-a-load-kicks-the-v1-schedule-feed-and-refuses-a-new-watch-on-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  prepare
  ;<  out=(list card)  bind:m  (do-load head `!>(fixture))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien out |=(c=card =(c [%give %kick ~[/v1/schedule-events] ~]))))
    !>(&)
  (ex-fail (do-watch /v1/schedule-events))
::  Reads change no schedule, so they must not wake subscribers.
::
++  test-each-schedule-change-gives-one-snapshot-and-reads-give-none
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  act=action:c
    :*  %add  0v2  'source-binding'  'alice'  %prompt
        %-  pairs:enjs:format
        ~[['at' %s '2026-09-09T00:01:17Z'] ['prompt' %s 'Finish the task and report the result']]
    ==
  =/  poke
    |=  =action:c
    (do-poke %harness-cron !>(`request:c`['feed' action]))
  ;<  ~                    bind:m  (setup fixture)
  ;<  added=(list card)    bind:m  (poke act)
  ;<  created=current-state      bind:m  get-state
  ;<  listed=(list card)   bind:m  (poke [%list ~])
  ;<  stopped=(list card)  bind:m  (poke [%cancel 0v2])
  ;<  cancelled=current-state    bind:m  get-state
  ;<  cleared=(list card)  bind:m  (poke [%clear 0v2])
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.created) 0v2)) !>(%active))
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.cancelled) 0v2)) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>((feed added)) !>(~[schedules.created]))
  ;<  ~  bind:m  (ex-equal !>((feed listed)) !>(`(list schedules:c)`~))
  ;<  ~  bind:m  (ex-equal !>((feed stopped)) !>(~[schedules.cancelled]))
  (ex-equal !>((feed cleared)) !>(`(list schedules:c)`~[~]))
++  test-an-admitted-run-gives-one-snapshot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  job  job
  =.  schedules.s  (my ~[[0v1 job]])
  ;<  ~               bind:m  (setup s)
  ::  Loading wakes a tick later for upkeep; that wake sets the job's own.
  ;<  loaded=current-state  bind:m  get-state
  =/  tick  (need schedule-wake.loaded)
  ;<  ~               bind:m  (jab-bowl |=(b=bowl b(now tick)))
  ;<  *               bind:m  (do-arvo /schedules/(scot %da tick) [%behn %wake ~])
  ;<  ready=current-state   bind:m  get-state
  =/  at  (need schedule-wake.ready)
  ;<  ~                bind:m  (jab-bowl |=(b=bowl b(now at)))
  ;<  out=(list card)  bind:m  (do-arvo /schedules/(scot %da at) [%behn %wake ~])
  ;<  next=current-state     bind:m  get-state
  =/  ran  (~(got by schedules.next) 0v1)
  ;<  ~  bind:m  (ex-equal !>(remaining.ran) !>((bind remaining.job dec)))
  ;<  ~  bind:m  (ex-equal !>(?=(^ last.ran)) !>(&))
  (ex-equal !>((feed out)) !>(~[schedules.next]))
::
::  The hand grants authority to .speaker alone: a question about anyone
::  else, or with no speaker, gets none.
::
++  speaker-scry
  |=  speaker=@ta
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] path)
    =/  asked  (snag 6 `(list @ta)`path)
    `!>(`hand-authority:adapter`?:(=(speaker asked) [& ~] [| ~]))
  ?:  ?=([%gx @ %harness-tlon @ %authority @ %noun ~] path)
    `!>(`hand-authority:adapter`[| ~])
  ((tlon-scry ~) path)
++  speaker-setup
  |=  [s=current-state speaker=@ta]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate (speaker-scry speaker))
  ;<  *  bind:m  (do-load head `!>(s))
  (pure:m ~)
++  test-turn-authority-is-asked-for-the-running-inputs-speaker
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (tlon-fixture ~bus room 'tlon_read_history' '{}' ~)
  =/  granted
    |=  =cage
    ?=(^ ;;((unit tool-authority:adapter) q.q.cage))
  ;<  ~  bind:m  (speaker-setup s '~bus')
  ;<  own=cage  bind:m  (got-peek /x/tool-call/source/4/control)
  ;<  ~  bind:m  (speaker-setup s '~nec')
  ;<  other=cage  bind:m  (got-peek /x/tool-call/source/4/control)
  (ex-equal !>([(granted own) (granted other)]) !>([& |]))
++  test-scheduled-run-authority-is-asked-for-the-jobs-actor
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  ~nec's input is running in the source conversation; ~bus made the job.
  =/  job  (tlon-job ~bus room)
  =/  s  (tlon-fixture ~nec room 'calculate' '{}' (my ~[[0v1 job]]))
  =.  bindings.hands.s
    %+  ~(put by bindings.hands.s)  'source-binding'
    ['tlon' room 'source' ~['~nec' '~bus'] &]
  =/  peek  /x/cron-authority/[run-sid.job]
  ;<  ~  bind:m  (speaker-setup s '~bus')
  ;<  own=cage  bind:m  (got-peek peek)
  ;<  ~  bind:m  (speaker-setup s '~nec')
  ;<  other=cage  bind:m  (got-peek peek)
  (ex-equal !>([;;(? q.q.own) ;;(? q.q.other)]) !>([& |]))
::  The hand grants only ~zod, our ship. A local ACP or poke prompt is the
::  operator's; a timer, peer or idle hand input, even one naming ~zod, is not.
::  Nor is an ACP prompt recorded on an administrative connection.
::
++  test-only-a-local-prompt-is-answered-as-the-operator
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  base  (tlon-fixture ~bus room 'tlon_read_history' '{}' ~)
  =/  as-input
    |=  [source=input-source:h actor=(unit @p)]
    ^-  current-state
    =/  log  log:(~(got by sessions.base) 'source')
    =/  edited=(list event:h)
      %+  turn  log
      |=  =event:h
      ?.  ?=(%input-received -.event)  event
      event(source.input source, actor.input actor)
    %=  base
      sessions  (~(put by sessions.base) 'source' [edited 4])
      active.hands  ~
    ==
  =/  granted
    |=  s=current-state
    =/  m  (mare ,?)
    ^-  form:m
    ;<  ~  bind:m  (speaker-setup s '~zod')
    ;<  =cage  bind:m  (got-peek /x/tool-call/source/4/control)
    (pure:m ?=(^ ;;((unit tool-authority:adapter) q.q.cage)))
  ;<  poke=?  bind:m  (granted (as-input [%poke ~zod] `~zod))
  ;<  acp=?  bind:m  (granted (as-input [%acp 'client'] `~zod))
  ;<  administrative=?  bind:m
    (granted (as-input [%acp (connection:admin ['source' 3 'control'])] `~zod))
  ;<  timer=?  bind:m  (granted (as-input [%timer %check] ~))
  ;<  peer=?  bind:m  (granted (as-input [%peer ~zod 0v1] `~zod))
  ;<  idle-hand=?  bind:m
    (granted (as-input [%hand 'source-binding' 'tlon' room 'e' '~zod'] `~zod))
  ::  A running hand input is its actor's, whatever the log says.
  =/  running  (as-input [%poke ~zod] `~zod)
  ;<  hand=?  bind:m  (granted running(active.hands active.hands.base))
  %+  ex-equal
    !>([poke acp administrative timer peer idle-hand hand])
  !>([& & | | | | |])
::  The owner's administrative DM turn holds the first five; a child is never
::  given them, so its saved config must not claim them either. A Tlon
::  conversation does not hold %workspace, so its child does not either.
++  test-child-config-saves-only-tools-a-child-can-hold
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (tlon-fixture ~nec owner-dm 'run_subagent' '{}' ~)
  ;<  ~  bind:m  (tlon-setup s (my ~[['source' (tlon-lane ~nec owner-dm ~)]]))
  ;<  *  bind:m
    (do-poke %harness-effect !>(`effect:h`[4 [%spawn 'source' 'control' 'Child work' ~]]))
  ;<  next=current-state  bind:m  get-state
  =/  child  (~(get by sessions.next) (delegated-id:hl 'source' 'control' | `4))
  ;<  ~  bind:m  (ex-equal !>(?=(^ child)) !>(&))
  ?>  ?=(^ child)
  =/  saved  tools.config:(play:hl log.u.child)
  =/  holds  |=(grant=tool-grant:h (lien saved |=(g=tool-grant:h =(g grant))))
  %+  ex-equal
    !>  :~  (holds %subagents)  (holds %admin)  (holds %cron)  (holds %tlon-read)
            (holds %tlon-write)  (holds %workspace)  (holds %web)
        ==
  !>(~[| | | | | | &])
::
::  Schedules whose runs post no reply.
::
++  reply-stream
  ^-  @t
  'data: {"type":"response.output_item.done","item":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"Notes tidied."}]}}\0a\0adata: {"type":"response.completed","response":{"usage":{"input_tokens":30,"output_tokens":3}}}\0a\0a'
++  refusal-stream
  ^-  @t
  'data: {"type":"response.output_item.done","item":{"type":"message","role":"assistant","content":[{"type":"refusal","refusal":"No."}]}}\0a\0adata: {"type":"response.completed","response":{"usage":{"input_tokens":30,"output_tokens":2}}}\0a\0a'
::  +job, posting no reply.
++  silent-job
  ^-  schedule:c
  =/  j  job
  j(delivery %none)
::  +fixture holding .j, whose run conversation's model has a login.
++  model-fixture
  |=  j=schedule:c
  ^-  current-state
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 j]])
  =/  cfg  defaults.s(url device-url:auth, model 'fixture-model')
  =.  sessions.s  (~(put by sessions.s) 'schedule-0v1' [~[[%config-replaced (pin:hl cfg)]] 1])
  =.  provider-keys.s  (my ~[['openai-device' 'current-subscription-token']])
  s
::  Fire the head's armed schedule wakes until one dispatches a model
::  request, and return that wake's cards.
++  wake-until-request
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  wakes=@ud  3
  |-  ^-  form:m
  ?:  =(0 wakes)  |=(state |+~[leaf+"the schedule dispatched no request"])
  ;<  armed=current-state  bind:m  get-state
  =/  at  (need schedule-wake.armed)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at)))
  ;<  woken=(list card)  bind:m  (do-arvo /schedules/(scot %da at) [%behn %wake ~])
  ?~  (requests woken)  $(wakes (dec wakes))
  (pure:m woken)
::  Answer the model request in .cards with .stream.
++  answer
  |=  [cards=(list card) stream=@t]
  =/  m  (mare ,current-state)
  ^-  form:m
  =/  http  (snag 0 (requests cards))
  =/  response=client-response:iris
    [%finished [200 ~] `['text/event-stream' (as-octs:mimes:html stream)]]
  ;<  *  bind:m  (do-arvo wire.http [%iris %http-response response])
  get-state
::  Load .j a day late and fire its wake, as +run-late does, returning the
::  cards of the wake that asked the model.
++  start-late
  |=  j=schedule:c
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  prepare
  ;<  ~  bind:m  (wait ~d1)
  ;<  *  bind:m  (do-load head `!>((model-fixture j)))
  wake-until-request
++  publications
  |=  s=current-state
  ^-  (list [kind=@tas body=@t])
  %+  murn  ~(val by outbox.hands.s)
  |=  p=publication:hh
  ?.  =('schedule-0v1' sid.p)  ~
  `[kind.p body.p]
++  test-connected-runners-require-continuous-history
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  cfg  defaults.s(url 'connected://laptop', model '')
  =.  sessions.s  (~(put by sessions.s) 'source' [~[[%config-replaced (pin:hl cfg)]] 1])
  =/  args=(list [@t json])
    ~[['schedule' %s '0 9 * * *'] ['timezone' %s 'UTC'] ['prompt' %s 'Check']]
  =/  add
    |=  fields=(list [@t json])
    ^-  request:c
    ['add' [%add 0v2 'source-binding' 'alice' %prompt (pairs:enjs:format fields)]]
  =/  explicit  (add [['contextMode' %s 'isolated'] args])
  ;<  ~  bind:m  (setup s)
  ;<  out=(list card)  bind:m  (do-poke %harness-cron !>(explicit))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %| *] (cron-result out))) !>(&))
  ;<  *  bind:m  (do-poke %harness-cron !>((add args)))
  ;<  saved=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.saved) 0v2)) !>(&))
  (ex-equal !>(schedule-checkpoints.saved) !>(~))
++  test-isolated-schedule-pauses-on-a-connected-default-before-spending-a-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  defaults.s  defaults.s(url 'connected://laptop', model '')
  =.  schedules.s  (my ~[[0v1 job]])
  =.  schedule-checkpoints.s  (my ~[['schedule-0v1' ~]])
  =.  sessions.s
    (~(put by sessions.s) 'schedule-0v1' [~[[%config-replaced [~ | '' ~]]] 2])
  ;<  ~  bind:m  prepare
  ;<  ~  bind:m  (wait ~d1)
  ;<  *  bind:m  (reload s)
  ;<  saved=current-state  bind:m  get-state
  =/  paused  (~(got by schedules.saved) 0v1)
  (ex-equal !>([state remaining last]:paused) !>([%paused `2 ~]))
::  The journal survives a reload and the next occurrence starts with just
::  the task checkpoint and brief. Continuous jobs keep the whole exchange.
++  test-only-isolated-jobs-start-fresh-after-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  modes=(list ?)  ~[& |]
  |-  ^-  form:m
  ?~  modes  (pure:m ~)
  =/  s  (model-fixture silent-job)
  =?  schedule-checkpoints.s  i.modes  (my ~[['schedule-0v1' ~]])
  ;<  ~  bind:m  (setup s)
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  first=current-state  bind:m  (answer woken reply-stream)
  ;<  *  bind:m  (do-load head `!>(first))
  ;<  *  bind:m  wake-until-request
  ;<  second=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.second) 'schedule-0v1')
  =/  items  items:(play:hl log)
  ;<  ~  bind:m
    %+  ex-equal
      !>((lent (skim log |=(e=event:h ?=(%input-received -.e)))))
    !>(2)
  ;<  ~  bind:m
    %+  ex-equal
      !>  ?:  i.modes
            ?&  ?=([[%user *] [%user %'Check status'] ~] items)
                (has-text body.i.items "Notes tidied.")
            ==
          ?=([[%user *] [%assistant %'Notes tidied.' ~] [%user %'Check status'] ~] items)
    !>(&)
  $(modes t.modes)
++  test-editing-recurrence-changes-the-returned-mode-and-the-next-context
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (model-fixture silent-job)
  =.  schedule-checkpoints.s  (my ~[['schedule-0v1' ~]])
  ;<  ~  bind:m  (setup s)
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  first=current-state  bind:m  (answer woken reply-stream)
  =/  current  (~(got by schedules.first) 0v1)
  =/  single
    %-  pairs:enjs:format
    ~[['at' %s '2026-09-09T00:03:00Z'] ['prompt' %s 'Once']]
  ;<  [* r=(unit (each json @t)) saved=current-state]  bind:m
    (control [%edit 0v1 (sham current) single])
  ?>  ?=([~ %& *] r)
  ;<  ~  bind:m  (ex-equal !>((get:j p.u.r 'contextMode')) !>(`~))
  ;<  ~  bind:m  (ex-equal !>(schedule-checkpoints.saved) !>(~))
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  second=current-state  bind:m  (answer woken reply-stream)
  =/  log  log:(~(got by sessions.second) 'schedule-0v1')
  ;<  ~  bind:m
    %+  ex-equal
      !>((lent (skim log |=(e=event:h ?=(%context-received -.e)))))
    !>(0)
  =/  current  (~(got by schedules.second) 0v1)
  =/  recurring
    %-  pairs:enjs:format
    :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Repeat']  ['enabled' %b &]
    ==
  ;<  [* r=(unit (each json @t)) *]  bind:m
    (control [%edit 0v1 (sham current) recurring])
  ?>  ?=([~ %& *] r)
  ;<  ~  bind:m  (ex-equal !>((get:j p.u.r 'contextMode')) !>(`[%s 'isolated']))
  ;<  *  bind:m  wake-until-request
  ;<  third=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.third) 'schedule-0v1')
  (ex-equal !>(items:(play:hl log)) !>(~[[%user 'Repeat']]))
++  test-a-one-time-job-made-recurring-keeps-connected-runner-history
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  initial  (paused-once ~2026.9.9..00.01.17)
  =/  s  (model-fixture initial)
  =/  cfg  defaults.s(url 'connected://laptop', model '')
  =.  sessions.s  (~(put by sessions.s) 'schedule-0v1' [~[[%config-replaced (pin:hl cfg)]] 1])
  ;<  ~  bind:m  (setup s)
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Repeat']  ['enabled' %b |]
    ==
  ;<  [* r=(unit (each json @t)) saved=current-state]  bind:m
    (control [%edit 0v1 (sham initial) args])
  ?>  ?=([~ %& *] r)
  ;<  ~  bind:m  (ex-equal !>((get:j p.u.r 'contextMode')) !>(`[%s 'continuous']))
  (ex-equal !>(schedule-checkpoints.saved) !>(~))
::  A silent run's reply is kept in its run: nothing is published, the run
::  completes and frees its schedule, and it is not a failed run to retry.
::  The next run starts on time, and the last run of a counted job ends it.
::
++  test-a-silent-runs-reply-publishes-nothing-and-the-schedule-runs-on-to-its-end
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  woken=(list card)  bind:m  (start-late silent-job)
  ;<  first=current-state  bind:m  (answer woken reply-stream)
  =/  j  (~(got by schedules.first) 0v1)
  ;<  ~  bind:m  (ex-equal !>((settled first)) !>(silent-run))
  ;<  ~  bind:m  (ex-equal !>((publications first)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((~(has by active.hands.first) 'schedule-0v1')) !>(|))
  ;<  ~  bind:m
    %+  ex-equal
      !>((retryable:schedule (job-value:schedule j) [hands.first (reindex:hd hands.first)]))
    !>(|)
  ;<  ~  bind:m  (ex-equal !>([state remaining]:j) !>([%active `1]))
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  second=current-state  bind:m  (answer woken reply-stream)
  =/  j  (~(got by schedules.second) 0v1)
  =/  runs
    %+  skim  ~(val by observations.hands.second)
    |=(o=observation:hh =('schedule-0v1' binding.o))
  ;<  ~  bind:m  (ex-equal !>((lent runs)) !>(2))
  ;<  ~  bind:m  (ex-equal !>((settled second)) !>(silent-run))
  ;<  ~  bind:m  (ex-equal !>((publications second)) !>(~))
  (ex-equal !>([state remaining]:j) !>([%complete `0]))
::  +job as a %9 head saved it, before schedules had a delivery mode.
++  saved-9-job
  ^-  schedule:cron:v1:hv
  =/  j  job
  :*  binding.j  actor.j  hand.j  fingerprint.j  kind.j  timezone.j  destination.j
      sid.j  run-sid.j  expression.j  pattern.j  prompt.j  tools.j  next.j
      remaining.j  state.j  reason.j  last.j
  ==
::  A schedule saved before delivery modes still runs at its next time after
::  the upgrade, and posts its reply.
::
++  test-a-schedule-saved-before-delivery-modes-runs-at-its-time-and-posts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (model-fixture job)
  =/  old  saved-9-job
  =/  saved=state-9  [%9 +>+>:s(schedules (my ~[[0v1 old]]), wording.proactivity '')]
  ;<  ~  bind:m  prepare
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  final=current-state  bind:m  (answer woken reply-stream)
  =/  runs
    %+  skim  ~(val by observations.hands.final)
    |=(o=observation:hh =('schedule-0v1' binding.o))
  ;<  ~  bind:m  (ex-equal !>(delivery:(~(got by schedules.final) 0v1)) !>(%announce))
  ;<  ~  bind:m  (ex-equal !>((turn runs |=(o=observation:hh at.o))) !>(~[next.old]))
  (ex-equal !>((publications final)) !>(~[[%reply 'Notes tidied.']]))
::  A silent run that fails still posts its failure, so the owner sees it.
::
++  test-a-silent-runs-failure-is-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  woken=(list card)  bind:m  (start-late silent-job)
  ;<  final=current-state  bind:m  (answer woken refusal-stream)
  ;<  ~  bind:m  (ex-equal !>(phase:(settled final)) !>(%failed))
  (ex-equal !>((turn (publications final) |=([kind=@tas *] kind))) !>(~[%failure]))
::  A retried silent run that succeeds publishes no reply; its failure
::  notice is the only publication.
::
++  test-a-retried-silent-run-publishes-no-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  failed-fixture
  =.  schedules.s  (~(run by schedules.s) |=(j=schedule:c j(delivery %none)))
  ;<  ~  bind:m  (setup s)
  ;<  retried=(list card)  bind:m
    (do-poke %harness-cron !>(`request:c`['retry' [%retry 0v1 0v9]]))
  ;<  ~  bind:m  (ex-equal !>((lent (requests retried))) !>(1))
  ;<  final=current-state  bind:m  (answer retried reply-stream)
  ;<  ~  bind:m  (ex-equal !>((settled final)) !>(silent-run))
  (ex-equal !>((publications final)) !>(~[[%failure 'Authentication failed']]))
::  A silent run that is cancelled says so where its schedule posts, as
::  any scheduled run does.
::
++  test-a-cancelled-silent-run-is-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (start-late silent-job)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'schedule-0v1']))
  ;<  final=current-state  bind:m  get-state
  (ex-equal !>((publications final)) !>(~[[%cancelled 'Work was cancelled.']]))
::  A silent schedule's run is told it posts nothing but its failures; a
::  posting schedule's is told what it was before.
::
++  test-a-silent-runs-instructions-say-it-posts-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  add
    |=  [id=@uv mode=(unit @t)]
    ^-  action:c
    :*  %add  id  'source-binding'  'alice'  %prompt
        %-  pairs:enjs:format
        %+  weld
          ~[['at' %s '2026-09-09T00:01:17Z'] ['prompt' %s 'Tidy the notes']]
        ?~(mode ~ ~[['deliveryMode' %s u.mode]])
    ==
  ;<  ~  bind:m  (setup fixture)
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['silent' (add 0v2 `'none')]))
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['posting' (add 0v3 ~)]))
  ;<  next=current-state  bind:m  get-state
  =/  system
    |=  sid=@t
    (trip system.config:(play:hl log:(~(got by sessions.next) sid)))
  =/  has  |=([sid=@t text=tape] ?=(^ (find text (system sid))))
  =/  silent
    %+  weld
      "Delivery\0aThis task runs without a reply: your final message is not posted anywhere"
    ", so do not write a report for a reader."
  =/  posting
    "Delivery\0aYour final message goes directly to the human, not back to the coordinating agent. Write the requested deliverable or actual blocker, not an execution report. Internal task references in the brief are for tools only: use descriptive names in the reply, never record IDs, commands, HTTP status codes, or bookkeeping sign-offs. Preserve the recipient's requested scope and format. No unsolicited alternatives, counterfactuals, or relaxed requirements. Verify every factual and numerical claim in both work records and the reply against evidence; another agent's summary is not independent proof. Omit unsupported comparisons and explanations."
  ;<  ~  bind:m  (ex-equal !>(delivery:(~(got by schedules.next) 0v2)) !>(%none))
  ;<  ~  bind:m  (ex-equal !>((has 'schedule-0v2' silent)) !>(&))
  ;<  ~  bind:m
    (ex-equal !>((has 'schedule-0v2' "If the run fails, a short notice is posted to room.")) !>(&))
  ;<  ~  bind:m  (ex-equal !>((has 'schedule-0v2' "Your final message goes directly")) !>(|))
  ;<  ~  bind:m  (ex-equal !>((has 'schedule-0v3' posting)) !>(&))
  (ex-equal !>((has 'schedule-0v3' "without a reply")) !>(|))
::  An edit cannot change whether a schedule posts. One that leaves the
::  mode out or repeats it changes the rest and keeps the job silent.
::
++  test-an-edit-keeps-a-schedules-delivery-mode
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 silent-job]])
  =/  args
    |=  [prompt=@t mode=(unit @t)]
    %-  pairs:enjs:format
    %+  weld
      ~[['schedule' %s '0 9 * * *'] ['timezone' %s 'UTC'] ['prompt' %s prompt]]
    ?~(mode ~ ~[['deliveryMode' %s u.mode]])
  =/  edit
    |=  [j=schedule:c prompt=@t mode=(unit @t)]
    =/  =request:c  ['edit' [%edit 0v1 (sham j) (args prompt mode)]]
    (do-poke %harness-cron !>(request))
  ;<  ~  bind:m  (setup s)
  ;<  refused=(list card)  bind:m  (edit silent-job 'Posting now' `'announce')
  ;<  same=current-state  bind:m  get-state
  ;<  omitted=(list card)  bind:m  (edit (~(got by schedules.same) 0v1) 'Left out' ~)
  ;<  after-omitted=current-state  bind:m  get-state
  =/  j  (~(got by schedules.after-omitted) 0v1)
  ;<  repeated=(list card)  bind:m  (edit j 'Repeated' `'none')
  ;<  final=current-state  bind:m  get-state
  =/  k  (~(got by schedules.final) 0v1)
  ;<  ~  bind:m
    %+  ex-equal  !>((cron-result refused))
    !>(`[%| 'A schedule\'s delivery mode cannot change; delete it and create a new one'])
  ;<  ~  bind:m  (ex-equal !>(schedules.same) !>(schedules.s))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] (cron-result omitted))) !>(&))
  ;<  ~  bind:m  (ex-equal !>([prompt delivery]:j) !>(['Left out' %none]))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] (cron-result repeated))) !>(&))
  (ex-equal !>([prompt delivery]:k) !>(['Repeated' %none]))
::  A deliveryMode that is not a mode's name, such as a number or null, is
::  refused on an edit and changes nothing.
::
++  test-an-edit-with-a-delivery-mode-that-is-not-a-string-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 silent-job]])
  =/  edit
    |=  mode=json
    =/  args=json
      %-  pairs:enjs:format
      :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
          ['prompt' %s 'Changed']  ['deliveryMode' mode]
      ==
    (do-poke %harness-cron !>(`request:c`['edit' [%edit 0v1 (sham silent-job) args]]))
  ;<  ~  bind:m  (setup s)
  ;<  number=(list card)  bind:m  (edit [%n '0'])
  ;<  null=(list card)  bind:m  (edit ~)
  ;<  final=current-state  bind:m  get-state
  =/  refusal  `[%| 'deliveryMode must be a string']
  ;<  ~  bind:m  (ex-equal !>((cron-result number)) !>(refusal))
  ;<  ~  bind:m  (ex-equal !>((cron-result null)) !>(refusal))
  (ex-equal !>(schedules.final) !>(schedules.s))
::  The execution telemetry records a silent task's reply as a reply, not as
::  a silence the model chose.
::
++  test-a-silent-runs-reply-is-recorded-as-a-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  woken=(list card)  bind:m  (start-late silent-job)
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  =/  http  (snag 0 (requests woken))
  =/  response=client-response:iris
    [%finished [200 ~] `['text/event-stream' (as-octs:mimes:html reply-stream)]]
  ;<  done=(list card)  bind:m  (do-arvo wire.http [%iris %http-response response])
  =/  executions
    %+  murn  done
    |=  c=card
    ^-  (unit json)
    ?.  ?=([%pass * %agent [@ %logs] %poke %log-span-1 *] c)  ~
    =/  =span:l  !<(span:l +127.c)
    ?.  =('harness.turn' name.span)  ~
    (~(get by (malt data.span)) 'execution')
  (ex-equal !>(executions) !>(`(list json)`~[[%s 'reply']]))
::  The answer to a scheduling tool call and the state after it.
++  tool-answer
  |=  [name=@t args=@t]
  =/  m  (mare ,[body=@t next=current-state])
  ^-  form:m
  ;<  out=(list card)  bind:m  (do-tool name args)
  ;<  next=current-state  bind:m  get-state
  =/  answers
    %+  murn  out
    |=  =card
    ^-  (unit @t)
    ?.  ?=([%give %fact [[%tools @ ~] ~] *] card)  ~
    `!<(@t q.cage.p.card)
  ?>  ?=([@ ~] answers)
  (pure:m [i.answers next])
::  The delivery modes of the schedules a tool call added to +tool-fixture.
++  added-modes
  |=  next=current-state
  ^-  (list ?(%announce %none))
  %+  murn  ~(tap by schedules.next)
  |=  [id=@uv j=schedule:c]
  ?:  (~(has in (silt ~[0v1 0v2 0v3])) id)  ~
  `delivery.j
++  has-text
  |=  [body=@t text=tape]
  ?=(^ (find text (trip body)))
++  test-cron-update-identifies-a-numeric-runs-and-accepts-the-string
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  update
    |=  runs=@t
    %+  rap  3
    :~  '{"id":"0v1","revision":"'  (scot %uv (sham job))
        '","args":{"schedule":"0 9 * * *","timezone":"UTC","prompt":"Check","runs":'
        runs  '}}'
    ==
  =/  bad  (update '1')
  ;<  ~  bind:m  (setup (tool-fixture 'cron_update' bad 'alice'))
  ;<  [body=@t same=current-state]  bind:m  (tool-answer 'cron_update' bad)
  ;<  ~  bind:m  (ex-equal !>((has-text body "runs must be a string")) !>(&))
  ;<  ~  bind:m  (ex-equal !>((~(got by schedules.same) 0v1)) !>(job))
  =/  good  (update '"1"')
  ;<  ~  bind:m  (setup (tool-fixture 'cron_update' good 'alice'))
  ;<  [* next=current-state]  bind:m  (tool-answer 'cron_update' good)
  (ex-equal !>(remaining:(~(got by schedules.next) 0v1)) !>(`1))
::
::  A model may ask for a background task that posts nothing, recurring or
::  once, and the listing shows it. A literal reminder cannot be silent, and
::  an update cannot change a task's mode.
::
++  test-a-model-makes-a-silent-task-but-not-a-silent-reminder
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  calls=(list [name=@t args=@t mode=(list ?(%announce %none))])
    :~  :+  'cron_add'
          '{"schedule":"0 9 * * *","timezone":"UTC","prompt":"Tidy the notes","deliveryMode":"none"}'
        ~[%none]
        :+  'schedule_once'
          '{"at":"2026-09-10T10:00:00Z","prompt":"Tidy the notes","deliveryMode":"none"}'
        ~[%none]
        :+  'reminder_add'
          '{"at":"2026-09-10T10:00:00Z","text":"Stand up","deliveryMode":"none"}'
        ~
    ==
  |-  ^-  form:m
  ?~  calls  (pure:m ~)
  ;<  ~  bind:m  (setup (tool-fixture name.i.calls args.i.calls 'alice'))
  ;<  [body=@t next=current-state]  bind:m  (tool-answer name.i.calls args.i.calls)
  ;<  ~  bind:m  (ex-equal !>((added-modes next)) !>(mode.i.calls))
  ;<  ~  bind:m
    %+  ex-equal  !>((has-text body "\"deliveryMode\":\"none\""))
    !>(?=(^ mode.i.calls))
  $(calls t.calls)
++  test-cron-add-defaults-to-isolation-and-allows-continuous
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cases=(list [args=@t mode=@t])
    :~  ['{"schedule":"0 9 * * *","timezone":"UTC","prompt":"Check"}' 'isolated']
        :-  '{"schedule":"0 9 * * *","timezone":"UTC","prompt":"Check","contextMode":"continuous"}'
        'continuous'
    ==
  |-  ^-  form:m
  ?~  cases  (pure:m ~)
  =/  args  args.i.cases
  ;<  ~  bind:m  (setup (tool-fixture 'cron_add' args 'alice'))
  ;<  [body=@t next=current-state]  bind:m  (tool-answer 'cron_add' args)
  ;<  ~  bind:m  (ex-equal !>((has-text body (trip mode.i.cases))) !>(&))
  ;<  ~  bind:m
    %+  ex-equal
      !>(~(wyt by schedule-checkpoints.next))
    !>(?:(=('isolated' mode.i.cases) 1 0))
  $(cases t.cases)
++  test-cron-list-shows-paused-work-and-includes-settled-work-on-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cases  `(list [args=@t shown=?])`~[['{}' |] ['{"include_inactive":true}' &]]
  |-
  ?~  cases  (pure:m ~)
  =/  s  (tool-fixture 'cron_list' args.i.cases 'alice')
  =/  j  job
  =.  schedules.s
    %-  my
    :~  [0v1 j]
        [0v2 j(state %paused, run-sid 'schedule-0v2')]
        [0v3 j(state %cancelled, run-sid 'schedule-0v3')]
        [0v4 j(state %complete, run-sid 'schedule-0v4')]
    ==
  ;<  ~  bind:m  (setup s)
  ;<  [body=@t *]  bind:m  (tool-answer 'cron_list' args.i.cases)
  ;<  ~  bind:m  (ex-equal !>((has-text body "\"active\"")) !>(&))
  ;<  ~  bind:m  (ex-equal !>((has-text body "\"paused\"")) !>(&))
  ;<  ~  bind:m  (ex-equal !>((has-text body "\"cancelled\"")) !>(shown.i.cases))
  ;<  ~  bind:m  (ex-equal !>((has-text body "\"complete\"")) !>(shown.i.cases))
  $(cases t.cases)
::
++  test-a-model-sees-a-silent-task-and-cannot-change-its-mode
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (tool-fixture 'cron_list' '{}' 'alice')
  =.  schedules.s  (~(jab by schedules.s) 0v1 |=(j=schedule:c j(delivery %none)))
  ;<  ~  bind:m  (setup s)
  ;<  [body=@t *]  bind:m  (tool-answer 'cron_list' '{}')
  ;<  ~  bind:m  (ex-equal !>((has-text body "\"deliveryMode\":\"none\"")) !>(&))
  =/  update
    %+  rap  3
    :~  '{"id":"0v1","revision":"'  (scot %uv (sham job))
        '","args":{"schedule":"0 9 * * *","timezone":"UTC","prompt":"Check status","deliveryMode":"none"}}'
    ==
  ;<  ~  bind:m  (setup (tool-fixture 'cron_update' update 'alice'))
  ;<  [body=@t next=current-state]  bind:m  (tool-answer 'cron_update' update)
  ;<  ~  bind:m  (ex-equal !>((has-text body "delivery mode cannot change")) !>(&))
  (ex-equal !>(delivery:(~(got by schedules.next) 0v1)) !>(%announce))
::  A scheduled run refused at ledger capacity leaves the schedule active
::  with its budget and last run untouched, so it can be edited, deleted, or
::  cancelled and cleared.
::
++  full-queue-fixture
  ^-  current-state
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 job]])
  =.  sessions.s  (~(put by sessions.s) 'other' [~[[%config-replaced (pin:hl defaults.s)]] 3])
  =.  bindings.hands.s
    (~(put by bindings.hands.s) 'other-binding' ['fixture-chat' 'other-room' 'other' ~['alice'] &])
  =/  ids=(list input-id:h)
    (turn (gulf 1 128) |=(k=@ud (input-id:hd 'other-binding' (cat 3 'q-' (scot %ud k)))))
  =.  observations.hands.s
    %-  ~(gas by observations.hands.s)
    %+  turn  (gulf 1 128)
    |=  k=@ud
    =/  ev  (cat 3 'q-' (scot %ud k))
    [(input-id:hd 'other-binding' ev) ['other-binding' ev 'alice' 'queued' t0 %queued]]
  =.  queue.hands.s  ids
  s
++  test-a-schedule-refused-at-ledger-capacity-can-be-edited-deleted-and-cleared
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refuse
    =/  m  (mare ,current-state)
    ^-  form:m
    ;<  ~  bind:m  prepare
    ;<  ~  bind:m  (wait ~m2)
    ;<  *  bind:m  (reload full-queue-fixture)
    get-state
  ;<  after=current-state  bind:m  refuse
  =/  j  (~(got by schedules.after) 0v1)
  =/  ran=?
    (lien ~(val by observations.hands.after) |=(o=observation:hh =('schedule-0v1' binding.o)))
  ;<  ~  bind:m  (ex-equal !>(ran) !>(|))
  ;<  ~  bind:m  (ex-equal !>(last.j) !>(~))
  ;<  ~  bind:m  (ex-equal !>(remaining.j) !>(`2))
  ;<  ~  bind:m  (ex-equal !>(state.j) !>(%active))
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Updated after refusal']
        ['runs' %s '5']
    ==
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['edit' [%edit 0v1 (sham j) args]]))
  ;<  edited=current-state  bind:m  get-state
  =/  ej  (~(got by schedules.edited) 0v1)
  ;<  ~  bind:m  (ex-equal !>(prompt.ej) !>('Updated after refusal'))
  ;<  ~  bind:m  (ex-equal !>(remaining.ej) !>(`5))
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['delete' [%delete 0v1]]))
  ;<  deleted=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.deleted) 0v1)) !>(|))
  ::  Cancel and clear also succeed from the same refused state.
  ;<  *  bind:m  refuse
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['cancel' [%cancel 0v1]]))
  ;<  cancelled=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.cancelled) 0v1)) !>(%cancelled))
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['clear' [%clear 0v1]]))
  ;<  cleared=current-state  bind:m  get-state
  (ex-equal !>((~(has by schedules.cleared) 0v1)) !>(|))
++  test-a-schedule-paused-by-non-capacity-refusal-has-no-dangling-last-and-can-be-deleted-or-cleared
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refuse
    =/  m  (mare ,current-state)
    ^-  form:m
    =/  s  fixture
    =.  schedules.s  (my ~[[0v1 job]])
    =.  bindings.hands.s
      (~(put by bindings.hands.s) 'schedule-0v1' ['fixture-chat' 'room' 'schedule-0v1' ~['alice'] |])
    ;<  ~  bind:m  prepare
    ;<  ~  bind:m  (wait ~m2)
    ;<  *  bind:m  (reload s)
    get-state
  ;<  paused=current-state  bind:m  refuse
  =/  j  (~(got by schedules.paused) 0v1)
  ;<  ~  bind:m  (ex-equal !>(state.j) !>(%paused))
  ;<  ~  bind:m  (ex-equal !>(last.j) !>(~))
  ;<  ~  bind:m  (ex-equal !>(remaining.j) !>(`2))
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['delete' [%delete 0v1]]))
  ;<  deleted=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by schedules.deleted) 0v1)) !>(|))
  ;<  *  bind:m  refuse
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['cancel' [%cancel 0v1]]))
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['clear' [%clear 0v1]]))
  ;<  cleared=current-state  bind:m  get-state
  (ex-equal !>((~(has by schedules.cleared) 0v1)) !>(|))
::
::  The Tlon hand moves a task Steward made at a fixed offset to the zone
::  it remembers for it, New York here, with +rezone:automation's edit.
::
::  A daily 09:00 job of the owner's at .address, at .tz, made at .at,
::  with .runs runs and delivery mode .mode.
::
++  zone-job
  |=  [address=@t tz=@t runs=(unit @ud) mode=@t at=@da]
  ^-  schedule:c
  =/  args=json
    %-  pairs:enjs:format
    %+  weld
      :~  ['schedule' %s '0 9 * * *']  ['timezone' %s tz]  ['prompt' %s 'Check status']
          ['deliveryMode' %s mode]
      ==
    ^-  (list [@t json])
    ?~(runs ~ ~[['runs' %s (crip (a-co:co u.runs))]])
  =/  source=binding:hh  ['tlon' address 'source' ~['~nec'] &]
  (create:schedule [%add 0v1 'source-binding' '~nec' %prompt args] source ~ at)
::  +model-fixture holding .j on the Tlon hand, at its destination.
::
++  zone-fixture
  |=  j=schedule:c
  ^-  current-state
  =/  s  (model-fixture j)
  ::  Only the jobs under test should arm the shared wake.
  =.  on.proactivity.s  |
  =.  bindings.hands.s
    %-  my
    :~  ['source-binding' ['tlon' destination.j 'source' ~['~nec'] &]]
        ['schedule-0v1' ['tlon' destination.j 'schedule-0v1' ~['~nec'] &]]
    ==
  s
::  Load .s at .at, and give the state the head saved.
::
++  zone-setup
  |=  [s=current-state at=@da]
  =/  m  (mare ,current-state)
  ^-  form:m
  =/  address  destination:(~(got by schedules.s) 0v1)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now at)))
  ;<  ~  bind:m  (set-scry-gate (tlon-scry (my ~[['source' (tlon-lane ~nec address ~)]])))
  ;<  *  bind:m  (do-load head `!>(s))
  get-state
::  The hand's moves of the head's schedules at .at, to New York or .zone.
::
++  zone-moves
  |=  [s=current-state at=@da]
  (zone-moves-to s at 'America/New_York')
::
++  zone-moves-to
  |=  [s=current-state at=@da zone=@t]
  ^-  (list [id=@uv =action:c])
  =/  names  (my ~[[0v1 `task-names:t`[`zone ~ ~ ~ ~]]])
  (rezone:automation schedules.s names ~ ~nec at)
::  The head applies .action at .at, and gives its result and saved state.
::
++  zone-edit
  |=  [=action:c at=@da]
  =/  m  (mare ,[result=(unit (each json @t)) next=current-state])
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at)))
  ;<  caz=(list card)  bind:m  (do-poke %harness-cron !>(`request:c`['rezone-0v1' action]))
  ;<  next=current-state  bind:m  get-state
  (pure:m [(cron-result caz) next])
::  A counted silent job that has run, at -05:00 in July, when New York is
::  at -04:00. The move keeps its runs left, its last run, its run
::  conversation and its mode, runs it at the zone's 09:00, and counts
::  the run.
::
++  test-a-moved-task-keeps-its-runs-left-and-its-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (zone-job owner-dm '-05:00' `5 'none' ~2027.7.1)
  =:  remaining.j  `2
      last.j  `0v9
    ==
  =/  s  (zone-fixture j)
  =.  observations.hands.s
    (my ~[[0v9 ['schedule-0v1' 'tick' '~nec' 'Check status' ~2027.6.30..14.00.00 %completed]]])
  ;<  loaded=current-state  bind:m  (zone-setup s ~2027.7.1..12.00.00)
  =/  sent  (zone-moves loaded ~2027.7.1..12.00.00)
  ?>  ?=([[@ %edit *] ~] sent)
  ;<  [result=(unit (each json @t)) moved=current-state]  bind:m
    (zone-edit action.i.sent ~2027.7.1..12.00.00)
  =/  before  (~(got by schedules.loaded) 0v1)
  =/  after  (~(got by schedules.moved) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] result)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(next.before) !>(~2027.7.1..14.00.00))
  ;<  ~  bind:m
    %+  ex-equal
      !>([timezone next remaining last run-sid delivery state]:after)
    !>(['America/New_York' ~2027.7.1..13.00.00 `2 `0v9 'schedule-0v1' %none %active])
  ;<  ~  bind:m
    %+  ex-equal  !>((~(got by sessions.moved) 'schedule-0v1'))
    !>((~(got by sessions.loaded) 'schedule-0v1'))
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  =bowl  bind:m  get-bowl
  ;<  ~  bind:m  (ex-equal !>(now.bowl) !>(~2027.7.1..13.00.00))
  ;<  ran=current-state  bind:m  (answer woken reply-stream)
  =/  run  (~(got by schedules.ran) 0v1)
  ;<  ~  bind:m  (ex-equal !>((settled ran)) !>(silent-run))
  (ex-equal !>([remaining next]:run) !>([`1 ~2027.7.2..13.00.00]))
::  A 09:00 job at -05:00 runs at 14:00Z in July; New York's 09:00 is
::  13:00Z. A move checked at 12:59:59Z may apply then, running the job an
::  hour sooner, at today's 09:00 on New York's clock. Applied at
::  13:00:00Z, New York's next 09:00 is tomorrow's, which would skip today's
::  run, so keepNext refuses it; the same edit without keepNext applies. A
::  keepNext that is not a boolean is refused.
::
++  test-keep-next-refuses-a-move-that-would-skip-a-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (zone-fixture (zone-job owner-dm '-05:00' ~ 'announce' ~2027.7.1))
  =/  checked  ~2027.7.1..12.59.59
  ;<  loaded=current-state  bind:m  (zone-setup s checked)
  =/  sent  (zone-moves loaded checked)
  ?>  ?=([[@ %edit *] ~] sent)
  =/  =action:c  action.i.sent
  ?>  ?=(%edit -.action)
  ;<  [early=(unit (each json @t)) soon=current-state]  bind:m  (zone-edit action checked)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] early)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>(next:(~(got by schedules.soon) 0v1))
    !>(~2027.7.1..13.00.00)
  ;<  *  bind:m  (zone-setup s checked)
  ;<  [late=(unit (each json @t)) kept=current-state]  bind:m
    (zone-edit action ~2027.7.1..13.00.00)
  ;<  ~  bind:m
    %+  ex-equal  !>(late)
    !>(`(unit (each json @t))``[%| 'The next run would not keep its local date and time; edit again later'])
  ;<  ~  bind:m  (ex-equal !>(schedules.kept) !>(schedules.loaded))
  =/  args  args.action
  ?>  ?=(%o -.args)
  =/  vague=action:c  action(args [%o (~(put by p.args) 'keepNext' [%s 'true'])])
  ;<  [unclear=(unit (each json @t)) *]  bind:m  (zone-edit vague checked)
  ;<  ~  bind:m
    %+  ex-equal  !>(unclear)
    !>(`(unit (each json @t))``[%| 'keepNext must be true or false'])
  =/  plain=action:c  action(args [%o (~(del by p.args) 'keepNext')])
  ;<  *  bind:m  (zone-setup s checked)
  ;<  [owner=(unit (each json @t)) retimed=current-state]  bind:m
    (zone-edit plain ~2027.7.1..13.00.00)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] owner)) !>(&))
  %+  ex-equal  !>([timezone next]:(~(got by schedules.retimed) 0v1))
  !>(['America/New_York' ~2027.7.2..13.00.00])
::  Checked at 13:30Z, the hand makes no edit. The job runs at 14:00Z as
::  it is, and a move after that run applies, before the next one.
::
++  test-a-move-that-would-skip-a-run-waits-for-the-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (zone-fixture (zone-job owner-dm '-05:00' ~ 'none' ~2027.7.1))
  ;<  loaded=current-state  bind:m  (zone-setup s ~2027.7.1..13.30.00)
  ;<  ~  bind:m
    %+  ex-equal  !>((zone-moves loaded ~2027.7.1..13.30.00))
    !>(`(list [id=@uv =action:c])`~)
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  =bowl  bind:m  get-bowl
  ;<  ~  bind:m  (ex-equal !>(now.bowl) !>(~2027.7.1..14.00.00))
  ;<  ran=current-state  bind:m  (answer woken reply-stream)
  ;<  ~  bind:m  (ex-equal !>(next:(~(got by schedules.ran) 0v1)) !>(~2027.7.2..14.00.00))
  =/  sent  (zone-moves ran ~2027.7.1..14.00.00)
  ?>  ?=([[@ %edit *] ~] sent)
  ;<  [result=(unit (each json @t)) moved=current-state]  bind:m
    (zone-edit action.i.sent ~2027.7.1..14.00.00)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] result)) !>(&))
  (ex-equal !>(next:(~(got by schedules.moved) 0v1)) !>(~2027.7.2..13.00.00))
::  A job at a zone's name runs at the same local time on both sides of a
::  clock change: the run at .first, then the next at .second.
::
++  runs-across-a-change
  |=  [zone=@t made=@da first=@da second=@da]
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (zone-fixture (zone-job owner-dm zone ~ 'none' made))
  ;<  loaded=current-state  bind:m  (zone-setup s made)
  ;<  ~  bind:m  (ex-equal !>(next:(~(got by schedules.loaded) 0v1)) !>(first))
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  fired=bowl  bind:m  get-bowl
  ;<  ~  bind:m  (ex-equal !>(now.fired) !>(first))
  ;<  ran=current-state  bind:m  (answer woken reply-stream)
  ;<  ~  bind:m  (ex-equal !>(next:(~(got by schedules.ran) 0v1)) !>(second))
  ;<  *  bind:m  wake-until-request
  ;<  again=bowl  bind:m  get-bowl
  (ex-equal !>(now.again) !>(second))
::  New York moves to -04:00 on 2027-03-14; Sydney to +10:00 on 2027-04-04.
::
++  test-a-job-at-a-zone-name-keeps-its-local-time-across-a-clock-change
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %:  runs-across-a-change
      'America/New_York'
      ~2027.3.13
      ~2027.3.13..14.00.00
      ~2027.3.14..13.00.00
    ==
  %:  runs-across-a-change
    'Australia/Sydney'
    ~2027.4.2
    ~2027.4.2..22.00.00
    ~2027.4.3..23.00.00
  ==
::  The edit names no destination: the head keeps the job's, so a job
::  whose runs post into a thread is moved and still posts there.
::
++  test-a-moved-task-keeps-its-thread
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  thread  (rap 3 owner-dm '/~nec/' (scot %da t0) ~)
  =/  s  (zone-fixture (zone-job thread '-05:00' ~ 'announce' ~2027.7.1))
  ;<  loaded=current-state  bind:m  (zone-setup s ~2027.7.1..12.00.00)
  =/  sent  (zone-moves loaded ~2027.7.1..12.00.00)
  ?>  ?=([[@ %edit *] ~] sent)
  =/  args  args.action.i.sent
  ?>  ?=(%o -.args)
  ;<  ~  bind:m  (ex-equal !>((~(has by p.args) 'destination')) !>(|))
  ;<  [result=(unit (each json @t)) moved=current-state]  bind:m
    (zone-edit action.i.sent ~2027.7.1..12.00.00)
  =/  after  (~(got by schedules.moved) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] result)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>([timezone destination binding sid run-sid]:after)
    !>(['America/New_York' thread 'source-binding' 'source' 'schedule-0v1'])
  %+  ex-equal  !>((~(got by bindings.hands.moved) 'schedule-0v1'))
  !>((~(got by bindings.hands.loaded) 'schedule-0v1'))
::  A two-run 09:00 job held at +11:00 while Sydney is at +10:00 runs at
::  22:00Z, Sydney's 09:00 is 23:00Z. After its first run, on July 2 at
::  09:00 on its clock, its pending run is July 3's. Between the two
::  instants Sydney's next 09:00 is July 2's again: the hand makes no edit
::  and the head refuses one, so nothing runs at 23:00Z. From 23:00Z the
::  move keeps July 3's 09:00, and the job ends after it.
::
++  test-a-move-never-runs-a-slot-twice
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (zone-fixture (zone-job owner-dm '+11:00' `2 'none' ~2027.7.1))
  ;<  *  bind:m  (zone-setup s ~2027.7.1..21.00.00)
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  fired=bowl  bind:m  get-bowl
  ;<  ~  bind:m  (ex-equal !>(now.fired) !>(~2027.7.1..22.00.00))
  ;<  ran=current-state  bind:m  (answer woken reply-stream)
  =/  job  (~(got by schedules.ran) 0v1)
  ;<  ~  bind:m  (ex-equal !>([remaining next]:job) !>([`1 ~2027.7.2..22.00.00]))
  ;<  ~  bind:m
    %+  ex-equal  !>((zone-moves-to ran ~2027.7.1..22.30.00 'Australia/Sydney'))
    !>(`(list [id=@uv =action:c])`~)
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'Australia/Sydney']
        ['prompt' %s 'Check status']  ['runs' %s '1']  ['keepNext' %b &]
    ==
  ;<  [early=(unit (each json @t)) kept=current-state]  bind:m
    (zone-edit [%edit 0v1 (sham job) args] ~2027.7.1..22.30.00)
  ;<  ~  bind:m
    %+  ex-equal  !>(early)
    !>(`(unit (each json @t))``[%| 'The next run would not keep its local date and time; edit again later'])
  ;<  ~  bind:m  (ex-equal !>(schedules.kept) !>(schedules.ran))
  ;<  armed=current-state  bind:m  get-state
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now ~2027.7.1..23.00.00)))
  ;<  idle=(list card)  bind:m
    (do-arvo /schedules/(scot %da (need schedule-wake.armed)) [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((requests idle)) !>(~))
  ;<  waited=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(remaining:(~(got by schedules.waited) 0v1)) !>(`1))
  =/  sent  (zone-moves-to waited ~2027.7.1..23.00.00 'Australia/Sydney')
  ?>  ?=([[@ %edit *] ~] sent)
  ;<  [result=(unit (each json @t)) moved=current-state]  bind:m
    (zone-edit action.i.sent ~2027.7.1..23.00.00)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] result)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>([timezone next remaining]:(~(got by schedules.moved) 0v1))
    !>(['Australia/Sydney' ~2027.7.2..23.00.00 `1])
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  last=bowl  bind:m  get-bowl
  ;<  ~  bind:m  (ex-equal !>(now.last) !>(~2027.7.2..23.00.00))
  ;<  done=current-state  bind:m  (answer woken reply-stream)
  =/  runs
    %+  skim  ~(val by observations.hands.done)
    |=(o=observation:hh =('schedule-0v1' binding.o))
  ;<  ~  bind:m  (ex-equal !>((lent runs)) !>(2))
  (ex-equal !>([state remaining]:(~(got by schedules.done) 0v1)) !>([%complete `0]))
::  Before the job's 22:00Z run, the move keeps that run's 09:00, an hour
::  later in UTC on Sydney's clock.
::
++  test-a-move-before-the-run-keeps-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (zone-fixture (zone-job owner-dm '+11:00' `2 'none' ~2027.7.1))
  ;<  loaded=current-state  bind:m  (zone-setup s ~2027.7.1..21.30.00)
  ;<  ~  bind:m  (ex-equal !>(next:(~(got by schedules.loaded) 0v1)) !>(~2027.7.1..22.00.00))
  =/  sent  (zone-moves-to loaded ~2027.7.1..21.30.00 'Australia/Sydney')
  ?>  ?=([[@ %edit *] ~] sent)
  ;<  [result=(unit (each json @t)) moved=current-state]  bind:m
    (zone-edit action.i.sent ~2027.7.1..21.30.00)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] result)) !>(&))
  %+  ex-equal  !>([timezone next remaining]:(~(got by schedules.moved) 0v1))
  !>(['Australia/Sydney' ~2027.7.1..23.00.00 `2])
::
::  Pausing a schedule and turning it back on. +control gives the cards of
::  the head's handling of .action, its answer and the state it saved.
::
++  control
  |=  =action:c
  =/  m  (mare ,[out=(list card) result=(unit (each json @t)) next=current-state])
  ^-  form:m
  ;<  out=(list card)  bind:m  (do-poke %harness-cron !>(`request:c`['control' action]))
  ;<  next=current-state  bind:m  get-state
  (pure:m [out (cron-result out) next])
::  The edit that turns .j, as it is, back on.
::
++  enabling
  |=  j=schedule:c
  ^-  action:c
  [%edit 0v1 (sham j) (pairs:enjs:format ~[['enabled' %b &]])]
::  The tools the run conversation of .s holds.
::
++  run-grants
  |=  s=current-state
  ^-  (list tool-grant:h)
  tools.config:(play:hl log:(~(got by sessions.s) 'schedule-0v1'))
::  +model-fixture holding .j with a web grant that its source still gives
::  and its run conversation holds, as creation leaves them.
::
++  web-fixture
  |=  j=schedule:c
  ^-  current-state
  =/  s  (model-fixture j(tools ~[%web]))
  =/  source  defaults.s(tools ~[%web])
  =/  run  defaults.s(url device-url:auth, model 'fixture-model', tools ~[%web])
  =.  sessions.s
    %-  ~(gas by sessions.s)
    :~  ['source' [~[[%config-replaced (pin:hl source)]] 1]]
        ['schedule-0v1' [~[[%config-replaced (pin:hl run)]] 1]]
    ==
  s
::  A pause keeps all that makes the job but its state. Turned back on, the
::  same job runs in the same run conversation, with its binding and tools
::  back, at its next time from then: the times it was paused across are
::  not run.
::
++  test-a-paused-job-turns-back-on-as-it-was-and-runs-with-its-tools-at-its-next-time
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (web-fixture job))
  ;<  loaded=current-state  bind:m  get-state
  =/  before  (~(got by schedules.loaded) 0v1)
  ;<  [* paused=(unit (each json @t)) held=current-state]  bind:m  (control [%pause 0v1])
  =/  off  (~(got by schedules.held) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] paused)) !>(&))
  ;<  ~  bind:m  (ex-equal !>([state reason]:off) !>([%paused 'Paused by the owner']))
  ;<  ~  bind:m  (ex-equal !>(enabled:(~(got by bindings.hands.held) 'schedule-0v1')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((run-grants held)) !>(`(list tool-grant:h)`~))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0 ~m5))))
  ;<  [* on=(unit (each json @t)) resumed=current-state]  bind:m  (control (enabling off))
  =/  back  (~(got by schedules.resumed) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] on)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(observations.hands.resumed) !>(observations.hands.loaded))
  ;<  ~  bind:m  (ex-equal !>([state reason next]:back) !>([%active '' ~2026.9.9..00.06.00]))
  ;<  ~  bind:m
    %+  ex-equal
      !>([expression prompt destination remaining run-sid tools last delivery]:back)
    !>([expression prompt destination remaining run-sid tools last delivery]:before)
  ;<  ~  bind:m  (ex-equal !>(enabled:(~(got by bindings.hands.resumed) 'schedule-0v1')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((run-grants resumed)) !>(`(list tool-grant:h)`~[%web]))
  ;<  woken=(list card)  bind:m  wake-until-request
  ;<  =bowl  bind:m  get-bowl
  ;<  ~  bind:m  (ex-equal !>(now.bowl) !>(~2026.9.9..00.06.00))
  =/  http  (snag 0 (requests woken))
  (ex-equal !>(?=(^ (find "http_fetch" (trip q:(need body.request.http))))) !>(&))
::  A pause cancels a run in flight. Its binding disabled, the run's notice
::  of the cancellation could never be handed off, so the pause abandons
::  it: the job is not left busy, and turns back on with nothing settled by
::  hand.
::
++  test-a-pause-cancels-a-run-in-flight-and-the-job-turns-back-on-without-settling-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (start-late job)
  ;<  running=current-state  bind:m  get-state
  =/  input  (need last:(~(got by schedules.running) 0v1))
  ;<  ~  bind:m  (ex-equal !>(phase:(~(got by observations.hands.running) input)) !>(%running))
  ;<  [* * held=current-state]  bind:m  (control [%pause 0v1])
  ;<  ~  bind:m  (ex-equal !>(phase:(~(got by observations.hands.held) input)) !>(%cancelled))
  ;<  ~  bind:m
    %+  ex-equal  !>([kind status]:(~(got by outbox.hands.held) input))
    !>([%cancelled %abandoned])
  ;<  ~  bind:m  (ex-equal !>((settled held)) !>([%cancelled & |]))
  ;<  [* on=(unit (each json @t)) resumed=current-state]  bind:m
    (control (enabling (~(got by schedules.held) 0v1)))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] on)) !>(&))
  (ex-equal !>(state:(~(got by schedules.resumed) 0v1)) !>(%active))
::  The owner's Tlon task posting to a notebook, active, whose last run
::  0v9 answered with a reply in .status: unsent, or claimed while the hand
::  writes the note.
::
++  notes-book  'notes/~nec/book'
++  notes-fixture
  |=  status=delivery-state:hh
  ^-  current-state
  =/  j  (tlon-job ~nec notes-book)
  =.  last.j  `0v9
  =/  s  fixture
  =.  bindings.hands.s
    %-  my
    :~  ['source-binding' ['tlon' notes-book 'source' ~['~nec'] &]]
        ['schedule-0v1' ['tlon' notes-book 'schedule-0v1' ~['~nec'] &]]
    ==
  =.  observations.hands.s
    (my ~[[0v9 ['schedule-0v1' 'tick' '~nec' 'Check status' t0 %completed]]])
  =/  worker=@t  ?:(=(%pending status) '' 'harness-tlon')
  =.  outbox.hands.s
    %-  my
    :~  :-  0v9
        :*  0v9  'schedule-0v1'  'tlon'  notes-book  'schedule-0v1'  %reply
            '# Notes\0aToday went well.'  status  worker  ''  ~
        ==
    ==
  =.  schedules.s  (my ~[[0v1 j]])
  s
++  notes-lanes  (my ~[['source' (tlon-lane ~nec notes-book ~)]])
::  A pause abandons the run's reply still bound for the notebook, which no
::  hand can claim once the run is paused, and the task turns back on.
::
++  test-a-pause-abandons-an-unsent-notes-reply-and-the-task-turns-back-on
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (tlon-setup (notes-fixture %pending) notes-lanes)
  ;<  [* * held=current-state]  bind:m  (control [%pause 0v1])
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.held) 0v9)) !>(%abandoned))
  ;<  [* on=(unit (each json @t)) back=current-state]  bind:m
    (control (enabling (~(got by schedules.held) 0v1)))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] on)) !>(&))
  (ex-equal !>(state:(~(got by schedules.back) 0v1)) !>(%active))
::  A note the hand is writing was claimed, so a pause leaves it in flight
::  and the task stays off until its delivery settles.
::
++  test-a-pause-leaves-a-note-being-written-in-flight-and-the-task-waits-for-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (tlon-setup (notes-fixture %claimed) notes-lanes)
  ;<  [* * held=current-state]  bind:m  (control [%pause 0v1])
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.held) 0v9)) !>(%claimed))
  ;<  [* on=(unit (each json @t)) after=current-state]  bind:m
    (control (enabling (~(got by schedules.held) 0v1)))
  ;<  ~  bind:m
    %+  ex-equal  !>(on)
    !>((refusal 'Work or delivery is still pending; resume after it settles'))
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.after) 0v9)) !>(%claimed))
  (ex-equal !>(schedules.after) !>(schedules.held))
::  A delivery a hand has claimed may already be out. A pause keeps it as
::  it is, and the job is not turned back on until it settles.
::
++  test-a-claimed-delivery-outlives-a-pause-and-holds-the-job-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  failed-fixture
  =.  outbox.hands.s  (~(run by outbox.hands.s) |=(p=publication:hh p(status %claimed)))
  ;<  ~  bind:m  (setup s)
  ;<  [* * held=current-state]  bind:m  (control [%pause 0v1])
  =/  off  (~(got by schedules.held) 0v1)
  ;<  ~  bind:m  (ex-equal !>(state.off) !>(%paused))
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.held) 0v9)) !>(%claimed))
  ;<  [* on=(unit (each json @t)) after=current-state]  bind:m  (control (enabling off))
  ;<  ~  bind:m
    %+  ex-equal  !>(on)
    !>(`(unit (each json @t))``[%| 'Work or delivery is still pending; resume after it settles'])
  (ex-equal !>(schedules.after) !>(schedules.held))
::  A refused activation commits nothing: the abandonment of a stopped
::  run's unsent output is tentative, so the ledger keeps that output
::  pending when a later check refuses.
::
++  test-a-refused-activation-leaves-the-ledger-as-it-was
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  failed-fixture
  =.  outbox.hands.s  (~(run by outbox.hands.s) |=(p=publication:hh p(status %pending)))
  =/  j  (~(got by schedules.s) 0v1)
  =.  schedules.s  (my ~[[0v1 j(state %paused, remaining `0)]])
  ;<  ~  bind:m  (setup s)
  ;<  loaded=current-state  bind:m  get-state
  ;<  [* r=(unit (each json @t)) next=current-state]  bind:m
    (control (enabling (~(got by schedules.loaded) 0v1)))
  ;<  ~  bind:m
    (ex-equal !>(r) !>((refusal 'No future run: the run limit is exhausted')))
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.next) 0v9)) !>(%pending))
  (ex-equal !>(hands.next) !>(hands.loaded))
::  The answer to turning .j on, as the only job of +fixture, which it
::  leaves as it was when it refuses.
::
++  turned-on
  |=  [j=schedule:c =action:c]
  =/  m  (mare ,(unit (each json @t)))
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 j]])
  ;<  ~  bind:m  (setup s)
  ;<  [* result=(unit (each json @t)) next=current-state]  bind:m  (control action)
  ;<  ~  bind:m
    ?:  ?=([~ %& *] result)  (pure:(mare ,~) ~)
    (ex-equal !>(schedules.next) !>(schedules.s))
  (pure:m result)
++  refusal
  |=  message=@t
  `(unit (each json @t))``[%| message]
::  A one-time job of the fixture's source at .at, paused.
::
++  paused-once
  |=  at=@da
  ^-  schedule:c
  =/  act=action:c
    :*  %add  0v1  'source-binding'  'alice'  %prompt
        %-  pairs:enjs:format
        ~[['at' %s '2026-09-09T00:01:17Z'] ['prompt' %s 'Finish the task and report the result']]
    ==
  =/  j  (create:schedule act ['fixture-chat' 'room' 'source' ~['alice'] &] ~ t0)
  j(next at, state %paused)
::  An activation needs a run to make: runs left, and a time ahead. Only a
::  paused or cancelled job is turned on as it is, and a cancelled one can
::  be, as a task switched off before pausing existed was.
::
++  test-an-activation-needs-runs-left-a-time-ahead-and-a-stopped-job
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j=schedule:c  job
  =/  exhausted  j(state %paused, remaining `0)
  ;<  r=(unit (each json @t))  bind:m  (turned-on exhausted (enabling exhausted))
  ;<  ~  bind:m  (ex-equal !>(r) !>((refusal 'No future run: the run limit is exhausted')))
  =/  finished  j(state %complete, remaining `0)
  ;<  r=(unit (each json @t))  bind:m  (turned-on finished (enabling finished))
  ;<  ~  bind:m  (ex-equal !>(r) !>((refusal 'No future run: the run limit is exhausted')))
  =/  past  (paused-once ~2026.9.8..12.00.00)
  ;<  r=(unit (each json @t))  bind:m  (turned-on past (enabling past))
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'No future run exists; provide a new future time or schedule'))
  ;<  r=(unit (each json @t))  bind:m  (turned-on job (enabling job))
  ;<  ~  bind:m
    (ex-equal !>(r) !>((refusal 'Only paused or cancelled schedules can be resumed')))
  =/  ahead  (paused-once ~2026.9.9..00.01.17)
  ;<  r=(unit (each json @t))  bind:m  (turned-on ahead (enabling ahead))
  ;<  on=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>([state next remaining]:(~(got by schedules.on) 0v1))
    !>([%active ~2026.9.9..00.01.17 `1])
  =/  cancelled  j(state %cancelled, reason 'Cancelled by the source conversation or owner')
  ;<  r=(unit (each json @t))  bind:m  (turned-on cancelled (enabling cancelled))
  ;<  back=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  %+  ex-equal  !>([state reason remaining]:(~(got by schedules.back) 0v1))
  !>([%active '' `2])
::  A one-time job's single run is not a run limit: turned on as a
::  recurring job with no count, whether it ran or not, it repeats.
::
++  test-a-one-time-job-turned-on-as-a-recurring-one-has-no-run-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  recurring
    |=  j=schedule:c
    ^-  action:c
    :^  %edit  0v1  (sham j)
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Check status']  ['enabled' %b &]
    ==
  =/  ran  (paused-once ~2026.9.8..12.00.00)
  =.  ran  ran(state %complete, remaining `0)
  =/  unfired  (paused-once ~2026.9.8..12.00.00)
  =/  cases=(list schedule:c)  ~[unfired unfired(state %cancelled) ran]
  |-  ^-  form:m
  ?~  cases  (pure:m ~)
  ;<  r=(unit (each json @t))  bind:m  (turned-on i.cases (recurring i.cases))
  ;<  on=current-state  bind:m  get-state
  =/  after  (~(got by schedules.on) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>([state remaining next]:after)
    !>([%active `(unit @ud)`~ ~2026.9.9..09.00.00])
  $(cases t.cases)
::  An edit that names enabled is checked as any request is: its id, its
::  revision, enabled itself, and the type of each replacement field.
::
++  test-an-activation-names-a-known-job-its-revision-and-a-boolean
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j=schedule:c  job
  =/  off  j(state %paused)
  ;<  r=(unit (each json @t))  bind:m  (turned-on off (enabling off(state %active)))
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'Schedule changed; list schedules again before editing'))
  =/  vague=action:c  [%edit 0v1 (sham off) (pairs:enjs:format ~[['enabled' %s 'true']])]
  ;<  r=(unit (each json @t))  bind:m  (turned-on off vague)
  ;<  ~  bind:m  (ex-equal !>(r) !>((refusal 'enabled must be true or false')))
  =/  mistyped=action:c
    :^  %edit  0v1  (sham off)
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check status']
        ['runs' (numb:enjs:format 1)]  ['enabled' %b &]
    ==
  ;<  r=(unit (each json @t))  bind:m  (turned-on off mistyped)
  ;<  ~  bind:m  (ex-equal !>(r) !>((refusal 'runs must be a string')))
  =/  stray=action:c  [%edit 0v7 (sham off) (pairs:enjs:format ~[['enabled' %b &]])]
  ;<  r=(unit (each json @t))  bind:m  (turned-on off stray)
  (ex-equal !>(r) !>((refusal 'Unknown schedule ID')))
::  A job the head paused for a grant its source took away stays off while
::  the grant is gone, and turns back on once it is given again.
::
++  test-an-activation-waits-for-a-lost-grant-to-come-back
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  cfg  defaults.s(tools ~[%web %workspace])
  =.  sessions.s  (~(put by sessions.s) 'source' [~[[%config-replaced (pin:hl cfg)]] 1])
  =/  j=schedule:c  job
  =.  schedules.s  (my ~[[0v1 j(tools ~[%web])]])
  ;<  ~  bind:m  (setup s)
  ;<  ready=current-state  bind:m  get-state
  =/  revoked
    %+  ~(put by sessions.ready)  'source'
    [~[[%config-replaced (pin:hl cfg(tools ~[%workspace]))]] 1]
  ;<  *  bind:m  (reload ready(sessions revoked))
  ;<  held=current-state  bind:m  get-state
  =/  off  (~(got by schedules.held) 0v1)
  ;<  ~  bind:m  (ex-equal !>(state.off) !>(%paused))
  ;<  [* refused=(unit (each json @t)) *]  bind:m  (control (enabling off))
  ;<  ~  bind:m
    %+  ex-equal  !>(refused)
    !>((refusal 'Source authority or a saved tool grant is no longer available'))
  ;<  *  bind:m  (reload held(sessions sessions.ready))
  ;<  [* on=(unit (each json @t)) back=current-state]  bind:m  (control (enabling off))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] on)) !>(&))
  (ex-equal !>(state:(~(got by schedules.back) 0v1)) !>(%active))
::  The owner's Tlon schedule in his DM, paused, with .bindings as the
::  hand's bindings and .lanes as its authority.
::
++  tlon-paused
  |=  [bindings=(map @t binding:hh) lanes=(unit (map @t lane))]
  =/  m  (mare ,(unit (each json @t)))
  ^-  form:m
  =/  j  (tlon-job ~nec owner-dm)
  =.  state.j  %paused
  =/  s  fixture
  =.  bindings.hands.s  bindings
  =.  schedules.s  (my ~[[0v1 j]])
  ;<  ~  bind:m
    ?~  lanes  (setup s)
    (tlon-setup s u.lanes)
  ;<  [* result=(unit (each json @t)) next=current-state]  bind:m  (control (enabling j))
  ;<  ~  bind:m
    ?:  ?=([~ %& *] result)  (pure:(mare ,~) ~)
    (ex-equal !>(schedules.next) !>(schedules.s))
  (pure:m result)
++  tlon-bindings
  ^-  (map @t binding:hh)
  %-  my
  :~  ['source-binding' ['tlon' owner-dm 'source' ~['~nec'] &]]
      ['schedule-0v1' ['tlon' owner-dm 'schedule-0v1' ~['~nec'] &]]
  ==
::  A stopped adapter says nothing of authority, and a source whose ceiling
::  leaves out scheduling cannot turn its schedule back on, nor can one
::  whose binding is gone while its conversation has no ready route. A
::  source that may schedule can.
::
++  test-a-tlon-activation-needs-the-adapter-and-a-source-that-may-schedule
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  owner  (my ~[['source' (tlon-lane ~nec owner-dm ~)]])
  ;<  r=(unit (each json @t))  bind:m  (tlon-paused tlon-bindings ~)
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'The adapter is stopped; authority is unknown. Try again when it is running'))
  =/  limited  (my ~[['source' (tlon-lane ~nec owner-dm `trusted-ceiling)]])
  ;<  r=(unit (each json @t))  bind:m  (tlon-paused tlon-bindings `limited)
  ;<  ~  bind:m
    (ex-equal !>(r) !>((refusal 'This conversation is not permitted to schedule')))
  =/  closed
    %+  rap  3
    :~  'The source conversation must be opened first; use '
        'harness/tlon/schedule-destination with its saved address and open:true, '
        'wait for ready:true, then retry'
    ==
  ;<  [r=(unit (each json @t)) *]  bind:m
    (retired-on (retired-fixture owner-dm ~ ~) owner-dm [%| closed])
  ;<  ~  bind:m  (ex-equal !>(r) !>((refusal closed)))
  ;<  r=(unit (each json @t))  bind:m  (tlon-paused tlon-bindings `owner)
  (ex-equal !>(?=([~ %& *] r)) !>(&))
::  Deleting the run conversation cancels its job, which then has nowhere
::  to run.
::
++  test-a-job-whose-run-conversation-was-deleted-is-not-turned-back-on
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 job]])
  ;<  ~  bind:m  (setup s)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%delete 'schedule-0v1']))
  ;<  gone=current-state  bind:m  get-state
  =/  off  (~(got by schedules.gone) 0v1)
  ;<  ~  bind:m  (ex-equal !>(state.off) !>(%cancelled))
  ;<  [* r=(unit (each json @t)) after=current-state]  bind:m  (control (enabling off))
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'The run conversation or binding no longer exists; create the task again'))
  (ex-equal !>(schedules.after) !>(schedules.gone))
::  An edit with enabled false applies the edit and leaves the job paused,
::  stopped as a pause stops it. Without runs it keeps its count.
::
++  test-an-edit-that-leaves-the-switch-off-ends-paused-and-stopped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (web-fixture job))
  ;<  loaded=current-state  bind:m  get-state
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check deployment']
        ['enabled' %b |]
    ==
  =/  before  (~(got by schedules.loaded) 0v1)
  ;<  [* r=(unit (each json @t)) next=current-state]  bind:m
    (control [%edit 0v1 (sham before) args])
  =/  after  (~(got by schedules.next) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(schedule-checkpoints.next) !>(~))
  ;<  ~  bind:m
    %+  ex-equal  !>([state reason expression prompt remaining next]:after)
    !>([%paused 'Paused by the owner' '0 9 * * *' 'Check deployment' `2 ~2026.9.9..09.00.00])
  ;<  ~  bind:m  (ex-equal !>(enabled:(~(got by bindings.hands.next) 'schedule-0v1')) !>(|))
  (ex-equal !>((run-grants next)) !>(`(list tool-grant:h)`~))
::  The model's schedule tools do not pause or resume; the owner does.
::
++  test-cron-update-cannot-pause-or-resume
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  update
    %+  rap  3
    :~  '{"id":"0v1","revision":"'  (scot %uv (sham job))
        '","args":{"schedule":"0 9 * * *","timezone":"UTC","prompt":"Check status","enabled":false}}'
    ==
  =/  s  (tool-fixture 'cron_update' update 'alice')
  ;<  ~  bind:m  (setup s)
  ;<  [body=@t next=current-state]  bind:m  (tool-answer 'cron_update' update)
  ;<  ~  bind:m  (ex-equal !>(body) !>('error: cron_update cannot pause or resume a schedule'))
  (ex-equal !>(schedules.next) !>(schedules.s))
::  Each control request's telemetry: action, outcome and category.
::
++  controls
  |=  cards=(list card)
  ^-  (list [json json json])
  %+  murn  (told:observed cards)
  |=  [name=@t fields=(map @t json)]
  ?.  =('harness.schedule.control' name)  ~
  `[(~(got by fields) 'action') (~(got by fields) 'outcome') (~(got by fields) 'category')]
::  A pause and an activation that apply each give subscribers one
::  snapshot. A pause of a job that is not running and a refused
::  activation change nothing and give none. Each is recorded.
::
++  test-a-pause-or-activation-gives-one-snapshot-and-a-no-op-or-refusal-none
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  schedules.s  (my ~[[0v1 job]])
  ;<  ~  bind:m  (setup s)
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  ;<  [paused=(list card) * held=current-state]  bind:m  (control [%pause 0v1])
  ;<  [again=(list card) noop=(unit (each json @t)) *]  bind:m  (control [%pause 0v1])
  =/  off  (~(got by schedules.held) 0v1)
  ;<  [stale=(list card) * *]  bind:m  (control (enabling off(reason '')))
  ;<  [on=(list card) * back=current-state]  bind:m  (control (enabling off))
  =/  changes
    |=  cs=(list card)
    %+  murn  (told:observed cs)
    |=  [name=@t fields=(map @t json)]
    ?.  (~(has by fields) 'previous_state')  ~
    `[(~(got by fields) 'state_after') (~(got by fields) 'schedule')]
  =/  key  `json`[%s (scot %uv (sham run-sid.off))]
  ;<  ~  bind:m  (ex-equal !>((changes paused)) !>(~[[[%s 'paused'] key]]))
  ;<  ~  bind:m  (ex-equal !>((changes again)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((changes on)) !>(~[[[%s 'active'] key]]))
  ;<  ~  bind:m  (ex-equal !>((feed paused)) !>(~[schedules.held]))
  ;<  ~  bind:m  (ex-equal !>((feed again)) !>(`(list schedules:c)`~))
  ;<  ~  bind:m  (ex-equal !>((feed stale)) !>(`(list schedules:c)`~))
  ;<  ~  bind:m  (ex-equal !>((feed on)) !>(~[schedules.back]))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] noop)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>((controls paused))
    !>(~[[[%s 'pause'] [%s 'applied'] [%s '']]])
  ;<  ~  bind:m
    %+  ex-equal  !>((controls again))
    !>(~[[[%s 'pause'] [%s 'noop'] [%s 'paused']]])
  ;<  ~  bind:m
    %+  ex-equal  !>((controls stale))
    !>(~[[[%s 'activate'] [%s 'refused'] [%s 'revision']]])
  %+  ex-equal  !>((controls on))
  !>(~[[[%s 'activate'] [%s 'applied'] [%s '']]])
::
::  Messenger's switch, through the Tlon hand's plan and the head itself.
::  +hand-steps is what the hand would send for .edit of the head's
::  schedules in .s, and +apply-steps sends them to the head in order, as
::  the hand does, stopping at a refusal.
::
++  hand-steps
  |=  [s=current-state =edit:v1:sa]
  ^-  (list action:c)
  =/  planned
    %:  plan:automation
      edit  0v9  switch-at  ~nec  schedules.s  ~
      |=(destination:t [%& 'source-binding'])
      |=(destination:t `(unit @t)`~)
    ==
  ?>  ?=(%& -.planned)
  steps.p.planned
++  apply-steps
  |=  steps=(list action:c)
  =/  m  (mare ,[last=(unit (each json @t)) next=current-state])
  ^-  form:m
  =|  last=(unit (each json @t))
  |-  ^-  form:m
  ?~  steps
    ;<  next=current-state  bind:m  get-state
    (pure:m [last next])
  ;<  out=(list card)  bind:m  (do-poke %harness-cron !>(`request:c`['steward' i.steps]))
  =/  result  (cron-result out)
  ?:  ?=([~ %| *] result)
    ;<  next=current-state  bind:m  get-state
    (pure:m [result next])
  $(steps t.steps, last result)
::  Whether the owner's task .id shows as on, as the hand projects the
::  head's schedules in .s.
::
++  shown-enabled
  |=  [s=current-state id=@uv]
  ^-  (unit ?)
  =/  tasks  (project:automation schedules.s ~ ~nec)
  =/  found  (skim tasks |=(i=identified-task:v1:sa =(id.i (scot %uv id))))
  ?>  ?=([* ~] found)
  enabled.task.i.found
::  The time of these checks, an hour before the owner's daily task runs.
::
++  switch-at  ~2027.7.1..08.00.00
::  The head holding the owner's task .j, loaded at +switch-at.
::
++  switch-setup
  |=  j=schedule:c
  (zone-setup (zone-fixture j) switch-at)
::  Messenger's update of the task: its switch, and its schedule when
::  .timing is given.
::
++  switched
  |=  [on=? timing=(unit cron-schedule:v1:sa)]
  ^-  edit:v1:sa
  =/  task  *task:v1:sa
  [%update '0v1' task(enabled `on, schedule timing)]
::  Messenger's switch pauses the task and turns it back on, and a save
::  that retimes a paused task and switches it on is one head edit. The
::  head applies what the hand sends, and the hand's projection of the
::  result follows the switch. An edit planned against a job that has
::  since changed is refused by its revision.
::
++  test-the-hands-switch-and-retime-apply-through-the-head
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  loaded=current-state  bind:m
    (switch-setup (zone-job owner-dm 'UTC' `5 'announce' ~2027.7.1))
  =/  pause  (hand-steps loaded (switched | ~))
  ;<  ~  bind:m  (ex-equal !>(pause) !>(`(list action:c)`~[[%pause 0v1]]))
  ;<  [r=(unit (each json @t)) held=current-state]  bind:m  (apply-steps pause)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.held) 0v1)) !>(%paused))
  ;<  ~  bind:m  (ex-equal !>((shown-enabled held 0v1)) !>(`|))
  =/  retimed
    (switched & `[%cron `'30 7 * * *' `'UTC' ~])
  =/  save  (hand-steps held retimed)
  ?>  ?=([[%edit *] ~] save)
  ;<  [r=(unit (each json @t)) back=current-state]  bind:m  (apply-steps save)
  =/  on  (~(got by schedules.back) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>([state expression remaining next]:on)
    !>([%active '30 7 * * *' `5 ~2027.7.2..07.30.00])
  ;<  ~  bind:m  (ex-equal !>((shown-enabled back 0v1)) !>(`&))
  ;<  [r=(unit (each json @t)) after=current-state]  bind:m  (apply-steps save)
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'Schedule changed; list schedules again before editing'))
  (ex-equal !>(schedules.after) !>(schedules.back))
::  A one-time task paused past its time is switched on in the same save
::  that gives it a new time, and runs once at that time.
::
++  test-a-paused-one-time-task-past-its-time-turns-back-on-with-a-new-time
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (zone-job owner-dm 'UTC' ~ 'announce' ~2027.6.1)
  =:  pattern.j  *pattern:c
      expression.j  '2027-06-02T09:00:00Z'
      next.j  ~2027.6.2..09.00.00
      remaining.j  `1
      state.j  %paused
    ==
  ;<  loaded=current-state  bind:m  (switch-setup j)
  ;<  [r=(unit (each json @t)) *]  bind:m  (apply-steps (hand-steps loaded (switched & ~)))
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'No future run exists; provide a new future time or schedule'))
  =/  later
    (switched & `[%at `~2027.7.2..09.00.00])
  ;<  [r=(unit (each json @t)) on=current-state]  bind:m
    (apply-steps (hand-steps loaded later))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  %+  ex-equal  !>([state next remaining]:(~(got by schedules.on) 0v1))
  !>([%active ~2027.7.2..09.00.00 `1])
::  A task that has run out of runs is not made unlimited by the switch:
::  switched on alone or with a new time, the head refuses it and its count
::  stays spent.
::
++  test-an-exhausted-task-switched-on-through-the-hand-is-refused-and-stays-limited
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (zone-job owner-dm 'UTC' `5 'announce' ~2027.6.1)
  =:  state.j  %complete
      remaining.j  `0
    ==
  ;<  loaded=current-state  bind:m  (switch-setup j)
  =/  alone  (hand-steps loaded (switched & ~))
  ;<  ~  bind:m
    %+  ex-equal  !>(alone)
    =/  revision  (sham (~(got by schedules.loaded) 0v1))
    !>(`(list action:c)`~[[%edit 0v1 revision (pairs:enjs:format ~[['enabled' %b &]])]])
  ;<  [r=(unit (each json @t)) *]  bind:m  (apply-steps alone)
  ;<  ~  bind:m
    (ex-equal !>(r) !>((refusal 'No future run: the run limit is exhausted')))
  =/  retimed
    (switched & `[%cron `'30 7 * * *' `'UTC' ~])
  ;<  [r=(unit (each json @t)) after=current-state]  bind:m
    (apply-steps (hand-steps loaded retimed))
  ;<  ~  bind:m
    (ex-equal !>(r) !>((refusal 'No future run: the run limit is exhausted')))
  ;<  ~  bind:m  (ex-equal !>(schedules.after) !>(schedules.loaded))
  (ex-equal !>((shown-enabled after 0v1)) !>(`|))
::  A task created with the switch off is added and then paused, and shows
::  as off.
::
++  test-a-task-created-with-the-switch-off-is-added-paused-through-the-head
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  loaded=current-state  bind:m
    (switch-setup (zone-job owner-dm 'UTC' `5 'announce' ~2027.7.1))
  =/  =task:v1:sa
    %*  .  *task:v1:sa
      enabled  `|
      schedule  `[%cron `'0 8 * * *' `'UTC' ~]
      payload  `[`'agentTurn' `'Evening notes' ~]
    ==
  =/  steps  (hand-steps loaded [%create task])
  ;<  ~  bind:m  (ex-equal !>((turn steps |=(=action:c `@tas`-.action))) !>(`(list @tas)`~[%add %pause]))
  ;<  [r=(unit (each json @t)) made=current-state]  bind:m  (apply-steps steps)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  =/  id  (job-id:automation 0v9)
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.made) id)) !>(%paused))
  (ex-equal !>((shown-enabled made id)) !>(`|))
::
::  A paused task whose source binding the hand retired, as turning the bot
::  off and on does, is moved to its conversation's current binding when
::  the owner turns it back on. +retired-fixture holds the owner's task at
::  .address, saved with .tools, its source granting .granted; the old
::  binding disabled and the conversation's current one, fresh-binding.
::
++  retired-fixture
  |=  [address=@t tools=(list tool-grant:h) granted=(list tool-grant:h)]
  ^-  current-state
  =/  j  (tlon-job ~nec address)
  =:  state.j  %paused
      reason.j  'Source hand or conversation authority changed; explicit rescheduling is required'
      tools.j  tools
    ==
  =/  s  fixture
  =/  cfg  defaults.s(tools granted)
  =.  sessions.s  (~(put by sessions.s) 'source' [~[[%config-replaced (pin:hl cfg)]] 1])
  =/  speakers=(list @t)  ?:(=('dm/' (end [3 3] address)) ~['~nec'] ~['*'])
  =.  bindings.hands.s
    %-  my
    :~  ['source-binding' ['tlon' address 'source' ~['~nec'] |]]
        ['fresh-binding' ['tlon' address 'source' speakers &]]
        ['schedule-0v1' ['tlon' address 'schedule-0v1' ~['~nec'] &]]
    ==
  =.  schedules.s  (my ~[[0v1 j]])
  s
::  The hand's answer for the current route of the source conversation.
::
+$  route-answer  (each [binding=@t address=@t actor=@t] @t)
++  fresh
  |=  address=@t
  ^-  route-answer
  [%& 'fresh-binding' address '~nec']
++  retired-setup
  |=  [s=current-state address=@t answer=route-answer]
  =/  m  (mare ,~)
  ^-  form:m
  =/  lanes  (my ~[['source' (tlon-lane ~nec address ~)]])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness-tlon @ %schedule-source %source %'~nec' %noun ~] path)
      `!>(answer)
    ((tlon-scry lanes) path)
  ;<  *  bind:m  (do-load head `!>(s))
  (pure:m ~)
::  The answer to turning the task of .s on, and the state after it.
::
++  retired-on
  |=  [s=current-state address=@t answer=route-answer]
  =/  m  (mare ,[result=(unit (each json @t)) next=current-state])
  ^-  form:m
  ;<  ~  bind:m  (retired-setup s address answer)
  ;<  [* result=(unit (each json @t)) next=current-state]  bind:m
    (control (enabling (~(got by schedules.s) 0v1)))
  (pure:m [result next])
::  Turned back on, the task moves to the conversation's current binding
::  and nothing else of it changes: not its creation fingerprint, which a
::  replay of its creation still matches, nor its run conversation, tools,
::  last run or count. Its next run is admitted on the new binding. So in
::  a DM and in a channel.
::
++  test-a-task-turned-on-after-its-binding-was-retired-moves-to-the-current-one
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (moves-to-the-current-binding owner-dm)
  (moves-to-the-current-binding room)
++  moves-to-the-current-binding
  |=  address=@t
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (retired-fixture address ~ ~)
  =/  before  (~(got by schedules.s) 0v1)
  ;<  [result=(unit (each json @t)) next=current-state]  bind:m
    (retired-on s address (fresh address))
  =/  after  (~(got by schedules.next) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] result)) !>(&))
  ;<  ~  bind:m  (ex-equal !>([binding state]:after) !>(['fresh-binding' %active]))
  ;<  ~  bind:m
    %+  ex-equal
      !>([fingerprint sid destination actor hand run-sid tools last remaining]:after)
    !>([fingerprint sid destination actor hand run-sid tools last remaining]:before)
  ;<  ~  bind:m
    (ex-equal !>(enabled:(~(got by bindings.hands.next) 'source-binding')) !>(|))
  ;<  replay=(list card)  bind:m
    (do-poke %harness-cron !>(`request:c`['replay' (tlon-add ~nec)]))
  ;<  replayed=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] (cron-result replay))) !>(&))
  ;<  ~  bind:m  (ex-equal !>(schedules.replayed) !>(schedules.next))
  ;<  ran=current-state  bind:m  fire-wake
  =/  run  (~(got by schedules.ran) 0v1)
  ;<  ~  bind:m  (ex-equal !>([state binding remaining]:run) !>([%active 'fresh-binding' `1]))
  %+  ex-equal
    !>((lien ~(val by observations.hands.ran) |=(o=observation:hh =('schedule-0v1' binding.o))))
  !>(&)
::  The hand's refusals pass through: a task whose actor is no longer the
::  bot's owner, or whose conversation must be opened first, stays as it
::  is; once the conversation is ready the same edit applies.
::
++  test-a-retired-task-is-refused-what-the-hand-refuses-and-unchanged
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (retired-fixture owner-dm ~ ~)
  =/  owner  'This task\'s actor is no longer the bot\'s owner'
  ;<  [r=(unit (each json @t)) next=current-state]  bind:m  (retired-on s owner-dm [%| owner])
  ;<  ~  bind:m  (ex-equal !>(r) !>((refusal owner)))
  ;<  ~  bind:m  (ex-equal !>(schedules.next) !>(schedules.s))
  =/  closed
    %+  rap  3
    :~  'The source conversation must be opened first; use '
        'harness/tlon/schedule-destination with its saved address and open:true, '
        'wait for ready:true, then retry'
    ==
  =/  edit
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['jsonrpc' %s '2.0']  ['id' %n '7']  ['method' %s 'harness/cron/edit']
        :-  'params'
        %-  pairs:enjs:format
        :~  ['id' %s '0v1']  ['revision' %s (scot %uv (sham (~(got by schedules.s) 0v1)))]
            ['args' (pairs:enjs:format ~[['enabled' %b &]])]
        ==
    ==
  ;<  ~  bind:m  (retired-setup s owner-dm [%| closed])
  ;<  sent=(list card)  bind:m  (do-frame edit)
  ;<  waiting=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find (trip closed) (acp-sent sent)))) !>(&))
  ;<  ~  bind:m  (ex-equal !>(schedules.waiting) !>(schedules.s))
  ;<  ~  bind:m  (retired-setup s owner-dm (fresh owner-dm))
  ;<  *  bind:m  (do-frame edit)
  ;<  ready=current-state  bind:m  get-state
  (ex-equal !>([binding state]:(~(got by schedules.ready) 0v1)) !>(['fresh-binding' %active]))
::  The current binding must be the job's own conversation at its own
::  address, admitting its actor, and the hand's route must name the same
::  address and actor. Anything else is refused and moves nothing.
::
++  test-a-current-binding-of-another-conversation-address-or-actor-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (retired-fixture owner-dm ~ ~)
  =/  gone  'The original source conversation no longer exists; recreate this task'
  =/  with
    |=  =binding:hh
    s(bindings.hands (~(put by bindings.hands.s) 'fresh-binding' binding))
  =/  cases=(list [state=current-state answer=route-answer])
    :~  [(with ['tlon' owner-dm 'other' ~['~nec'] &]) (fresh owner-dm)]
        [(with ['tlon' bus-dm 'source' ~['~nec'] &]) (fresh owner-dm)]
        [(with ['tlon' owner-dm 'source' ~['~bus'] &]) (fresh owner-dm)]
        [(with ['tlon' owner-dm 'source' ~['~nec'] |]) (fresh owner-dm)]
        [s (fresh bus-dm)]
        [s [%& 'fresh-binding' owner-dm '~bus']]
    ==
  |-  ^-  form:m
  ?~  cases  (pure:m ~)
  ;<  [r=(unit (each json @t)) next=current-state]  bind:m
    (retired-on state.i.cases owner-dm answer.i.cases)
  ;<  ~  bind:m  (ex-equal !>(r) !>((refusal gone)))
  ;<  ~  bind:m  (ex-equal !>(schedules.next) !>(schedules.state.i.cases))
  $(cases t.cases)
::  A source that took back a tool the task saved refuses it; one that
::  grants more moves it with the tools it saved.
::
++  test-a-retired-task-needs-every-tool-it-saved-and-gains-none
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  narrow  (retired-fixture room ~[%web] ~)
  ;<  [r=(unit (each json @t)) next=current-state]  bind:m  (retired-on narrow room (fresh room))
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'The source conversation no longer has every tool saved by this task'))
  ;<  ~  bind:m  (ex-equal !>(schedules.next) !>(schedules.narrow))
  =/  wide  (retired-fixture room ~[%web] ~[%web %workspace])
  ;<  [r=(unit (each json @t)) next=current-state]  bind:m  (retired-on wide room (fresh room))
  =/  after  (~(got by schedules.next) 0v1)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] r)) !>(&))
  (ex-equal !>([binding tools]:after) !>(['fresh-binding' `(list tool-grant:h)`~[%web]]))
::  A stale revision or a run still settling is refused before the task
::  moves.
::
++  test-a-retired-task-refused-for-its-revision-or-pending-work-keeps-its-binding
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (retired-fixture owner-dm ~ ~)
  =/  j  (~(got by schedules.s) 0v1)
  ;<  ~  bind:m  (retired-setup s owner-dm (fresh owner-dm))
  ;<  [* r=(unit (each json @t)) next=current-state]  bind:m  (control (enabling j(reason '')))
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'Schedule changed; list schedules again before editing'))
  ;<  ~  bind:m  (ex-equal !>(binding:(~(got by schedules.next) 0v1)) !>('source-binding'))
  =/  busy  s
  =.  schedules.busy  (my ~[[0v1 j(last `0v9)]])
  =.  observations.hands.busy
    (my ~[[0v9 ['schedule-0v1' 'tick' '~nec' 'Check status' t0 %running]]])
  ;<  [r=(unit (each json @t)) next=current-state]  bind:m
    (retired-on busy owner-dm (fresh owner-dm))
  ;<  ~  bind:m
    %+  ex-equal  !>(r)
    !>((refusal 'Work or delivery is still pending; resume after it settles'))
  (ex-equal !>(binding:(~(got by schedules.next) 0v1)) !>('source-binding'))
--
