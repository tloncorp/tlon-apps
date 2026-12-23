::  one workspace turn and one job have outstanding provider requests.
::  no cards leave the test agent.
/-  vf=harness-fleet, wr=harness-rooms, h=harness, *harness-store
/+  *test-agent, fleet=harness-fleet, timed=harness-room-tasks,
    defaults=harness-defaults, hl=harness
/=  head  /app/harness
/=  regular  /tests-integration/harness-schedule
|%
++  seat
  ^-  seat:wr
  [0v9 ~nec [%chat ~zod %general] [~zod %team] ~2026.9.1 %mentions |]
++  sibling
  =/  row  seat
  row(token 0va, moon ~bud)
++  channel  (target:timed seat `~2026.9.5)
++  due  (add t0:regular ~m15)
++  job
  =/  j  job:regular
  %=  j
    destination  addr:channel
    binding  sid:channel
    sid  sid:channel
    hand  'workspace'
    actor  '~zod'
    last  `0v3
    next  due
    tools  ~[%virtual]
  ==
++  running
  |=  words=@t
  ^-  session:h
  :*  :~  [%llm-requested 4 %turn]  [%input-admitted [%user words]]
          [%config-replaced (pin:hl builtin-config:defaults)]
      ==
      5
  ==
++  workspace
  ^-  room-state:vf
  =/  s  *current-state
  =.  defaults.s  builtin-config:defaults
  =.  tools.defaults.s  ~[%virtual]
  =/  sid  sid:channel
  =/  run  run-sid:job
  =.  sessions.s  (my ~[[sid (running 'Prior history')] [run (running prompt:job)]])
  =.  bindings.hands.s
    %-  my
    :~  [sid ['workspace' addr:channel sid ~['*'] &]]
        [run ['workspace' addr:channel run ~['~zod'] &]]
    ==
  =.  observations.hands.s
    %-  my
    :~  [0v1 [sid 'channel-a' '~zod' 'Prior history' t0:regular %running]]
        [0v2 [sid 'channel-b' '~zod' 'Queued' t0:regular %queued]]
        [0v3 [run 'tick' '~zod' prompt:job t0:regular %running]]
        [0v4 [sid 'channel-c' '~zod' 'Previously answered' t0:regular %completed]]
    ==
  =.  active.hands.s  (my ~[[sid 0v1] [run 0v3]])
  =.  queue.hands.s  ~[0v2]
  =.  outbox.hands.s
    %-  my
    ~[[0v4 [0v4 sid 'workspace' addr:channel sid %reply 'Prior reply' %claimed 'harness-tlon' '' ~]]]
  =.  schedules.s  (my ~[[0v1 job]])
  =.  schedule-wake.s  `due
  =/  route=route:wr  [`~2026.9.5 0]
  =/  lane=lane:wr
    :*  seat
        (my ~[[0v1 route] [0v2 route] [0v3 route] [0v4 route]])
        (my ~[[t0:regular [0v4 0v1]]])
    ==
  =/  spec  (fresh:fleet ~nec 'Scout')
  [lane spec(tools (silt ~['workspace_schedule'])) s]
++  start
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  *archive-4:vf
  =/  bot  *current-state
  =.  defaults.bot  builtin-config:defaults
  =.  bots.home.db
    %-  my
    ~[[~nec [(fresh:fleet ~nec 'Scout') bot]] [~bud [(fresh:fleet ~bud 'Quill') bot]]]
  =.  seats.registry.db  (my ~[[token:seat seat] [token:sibling sibling]])
  =.  shared.db  (my ~[[token:seat workspace]])
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(db))
  (pure:m ~)
++  grant
  |=  enabled=?
  =/  args=json
    %-  pairs:enjs:format
    :~  ['bot' %s '~nec']  ['op' %s 'tool']
        ['name' %s 'channel_history']  ['enabled' %b enabled]
    ==
  (do-poke %harness-fleet-1 !>(args))
++  cancel
  |=  sid=@t
  ^-  card
  [%pass /room/0v9/llm/[sid]/4/turn %arvo %i %cancel-request ~]
++  rest
  ^-  card
  [%pass /room/0v9/schedules/(scot %da due) %arvo %b %rest due]
++  has
  |=  [cards=(list card) expected=card]
  ^-  ?
  (lien cards |=(c=card =(expected c)))
::  The fleet tag stays the same as the Harness head changes.
::  Check all three embedded heads, including a room with a pending job.
++  legacy  (layout:vf state-10)
++  test-upgrade-preserves-private-and-room-heads
  %-  eval-mare
  =/  m  (mare ,~)
  =/  old  *archive-9:legacy
  =.  accounts.services.old  (my ~[['docs' t0:regular]])
  =/  base  previous.previous.previous.previous.previous.old
  =.  owner-timezone.primary.home.base  `'America/New_York'
  =/  private  *state-10
  =.  defaults.private  builtin-config:defaults
  =.  sessions.private  (my ~[['dm' (running 'Private history')]])
  =/  bot  (fresh:fleet ~nec 'Scout')
  =.  tools.bot  (silt ~['workspace_schedule' 'oauth/docs/key'])
  =.  bots.home.base  (my ~[[~nec [bot private]]])
  =/  room  *state-10
  =.  defaults.room  defaults.head.bot:workspace
  =.  sessions.room  sessions.head.bot:workspace
  =.  schedules.room  schedules.head.bot:workspace
  =.  hands.room  hands.head.bot:workspace
  =.  seats.registry.base  (my ~[[token:seat seat]])
  =.  shared.base  (my ~[[token:seat [lane:workspace spec.bot:workspace room]]])
  =.  previous.previous.previous.previous.previous.old  base
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(old))
  ;<  saved=vase  bind:m  get-save
  =/  current  !<(archive-9:vf saved)
  =/  db  previous.previous.previous.previous.previous.current
  =/  dm  (~(got by bots.home.db) ~nec)
  =/  live  bot:(~(got by shared.db) token:seat)
  ;<  ~  bind:m  (ex-equal !>(accounts.services.current) !>(accounts.services.old))
  ;<  ~  bind:m  (ex-equal !>(owner-timezone.primary.home.db) !>(owner-timezone.primary.home.base))
  ;<  ~  bind:m  (ex-equal !>(tools.spec.dm) !>(tools.bot))
  ;<  ~  bind:m  (ex-equal !>(sessions.head.dm) !>(sessions.private))
  ;<  ~  bind:m  (ex-equal !>(sessions.head.live) !>(sessions.room))
  ;<  ~  bind:m  (ex-equal !>(schedules.head.live) !>(schedules.room))
  (ex-equal !>([model-defaults.primary.home.db long-contexts.head.dm schedule-checkpoints.head.live]) !>([~ ~ ~]))
++  prior  (layout:vf state-11)
++  test-upgrade-keeps-each-review-choice-and-the-workspace-task
  %-  eval-mare
  =/  m  (mare ,~)
  =/  old  *archive-9:prior
  ::  Without a connection or recorded evidence the save can use %fleet-7.
  =.  accounts.services.old  (my ~[['docs' t0:regular]])
  =/  base  previous.previous.previous.previous.previous.old
  =.  on.proactivity.primary.home.base  |
  =/  private  *state-11
  =.  wording.proactivity.private  'My private reviewer'
  =.  sessions.private  (my ~[['dm' (running 'Owner DM')]])
  =/  spec  (fresh:fleet ~nec 'Scout')
  =.  bots.home.base  (my ~[[~nec [spec private]]])
  =/  room  *state-11
  =.  defaults.room  defaults.head.bot:workspace
  =.  sessions.room  sessions.head.bot:workspace
  =.  schedules.room  schedules.head.bot:workspace
  =.  hands.room  hands.head.bot:workspace
  =.  seats.registry.base  (my ~[[token:seat seat]])
  =.  shared.base  (my ~[[token:seat [lane:workspace spec.bot:workspace room]]])
  =.  previous.previous.previous.previous.previous.old  base
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(old))
  ;<  saved=vase  bind:m  get-save
  =/  current  !<(archive-9:vf saved)
  =/  db  previous.previous.previous.previous.previous.current
  =/  dm  head:(~(got by bots.home.db) ~nec)
  =/  live  head.bot:(~(got by shared.db) token:seat)
  ;<  ~  bind:m  (ex-equal !>(services.current) !>(services.old))
  ;<  ~  bind:m  (ex-equal !>(on.proactivity.primary.home.db) !>(|))
  ;<  ~  bind:m  (ex-equal !>(wording.proactivity.dm) !>(`'My private reviewer'))
  ;<  ~  bind:m  (ex-equal !>(sessions.dm) !>(sessions.private))
  ;<  ~  bind:m  (ex-equal !>(wording.proactivity.live) !>(~))
  (ex-equal !>(schedules.live) !>(schedules.room))
++  test-grant-keeps-work-and-window-across-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  cards=(list card)  bind:m  (grant &)
  ;<  saved=vase  bind:m  get-save
  =/  snapshot  !<(archive-8:vf saved)
  =/  db  previous.previous.previous.previous.snapshot
  ;<  ~  bind:m  (ex-equal !>(history.snapshot) !>((my ~[[~nec t0:regular]])))
  ;<  ~  bind:m  (ex-equal !>((~(got by seats.registry.db) token:seat)) !>(seat))
  =/  bot  (~(got by shared.db) token:seat)
  ;<  ~  bind:m  (ex-equal !>(sessions.head.bot.bot) !>(sessions.head.bot:workspace))
  ;<  ~  bind:m  (ex-equal !>(schedules.head.bot.bot) !>((my ~[[0v1 job]])))
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.head.bot.bot) !>(`due))
  ;<  ~  bind:m  (ex-equal !>((has cards rest)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((has cards (cancel sid:channel))) !>(|))
  ;<  ~  bind:m  (ex-equal !>((has cards (cancel run-sid:job))) !>(|))
  ;<  *  bind:m  (do-load head `saved)
  ;<  ~  bind:m  (wait ~s1)
  ;<  *  bind:m  (grant &)
  ;<  again=vase  bind:m  get-save
  =/  resumed  !<(archive-8:vf again)
  (ex-equal !>(history.resumed) !>(history.snapshot))
++  test-revoke-fences-only-interactive-state
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (grant &)
  ;<  cards=(list card)  bind:m  (grant |)
  ;<  saved=vase  bind:m  get-save
  =/  snapshot  !<(archive-7:vf saved)
  =/  db  previous.previous.previous.snapshot
  =/  data  (~(got by shared.db) token:seat)
  =*  s  head.bot.data
  =/  source  (~(got by sessions.s) sid:channel)
  ;<  ~  bind:m  (ex-equal !>((~(got by seats.registry.db) token:seat)) !>(seat))
  ;<  ~  bind:m  (ex-equal !>(schedules.s) !>((my ~[[0v1 job]])))
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.s) !>(`due))
  ;<  ~  bind:m  (ex-equal !>((~(got by sessions.s) run-sid:job)) !>((running prompt:job)))
  ;<  ~  bind:m  (ex-equal !>(next-req.source) !>(5))
  ;<  ~  bind:m  (ex-equal !>(?=([[%config-replaced *] ~] log.source)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(text:(~(got by observations.hands.s) 0v1)) !>(''))
  ;<  ~  bind:m  (ex-equal !>(text:(~(got by observations.hands.s) 0v3)) !>(prompt:job))
  ;<  ~  bind:m  (ex-equal !>(enabled:(~(got by bindings.hands.s) sid:channel)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(active.hands.s) !>((my ~[[run-sid:job 0v3]])))
  ;<  ~  bind:m  (ex-equal !>(queue.hands.s) !>(~))
  ;<  ~  bind:m  (ex-equal !>(outbox.hands.s) !>(~))
  ;<  ~  bind:m  (ex-equal !>(~(key by routes.lane.data)) !>((silt ~[0v3])))
  ;<  ~  bind:m  (ex-equal !>(awaiting.lane.data) !>(~))
  ;<  ~  bind:m  (ex-equal !>((has cards rest)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((has cards (cancel run-sid:job))) !>(|))
  ;<  ~  bind:m  (ex-equal !>((has cards (cancel sid:channel))) !>(&))
  ;<  ~  bind:m  (wait ~m1)
  ;<  *  bind:m  (grant &)
  ;<  again=vase  bind:m  get-save
  =/  regranted  !<(archive-8:vf again)
  (ex-equal !>(history.regranted) !>((my ~[[~nec (add t0:regular ~m1)]])))
++  test-participation-off-withdraws-requests-and-schedule-wake
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  =/  args=json
    %-  pairs:enjs:format
    :~  ['bot' %s '~nec']  ['op' %s 'participate']
        ['name' %s 'chat/~zod/general']  ['mode' %s 'off']
    ==
  ;<  cards=(list card)  bind:m  (do-poke %harness-fleet-1 !>(args))
  ;<  saved=vase  bind:m  get-save
  =/  snapshot  !<(archive-7:vf saved)
  =/  db  previous.previous.previous.snapshot
  ;<  ~  bind:m  (ex-equal !>(seats.registry.db) !>((my ~[[token:sibling sibling]])))
  ;<  ~  bind:m  (ex-equal !>(shared.db) !>(~))
  ;<  ~  bind:m  (ex-equal !>((has cards rest)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((has cards (cancel run-sid:job))) !>(&))
  (ex-equal !>((has cards (cancel sid:channel))) !>(&))
--
