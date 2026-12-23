::  Settings writes run in a selected virtual engine, then Gall applies
::  the resulting timers to the planet. Only the model response is simulated.
/-  vf=harness-fleet, vb=harness-virtual, h=harness, *harness-store, cv=chat-ver
/+  *test-agent, fleet=harness-fleet, defaults=harness-defaults,
    room=harness-rooms, failure=harness-failure, hd=harness-hand, hl=harness
/=  head  /app/harness
/=  regular  /tests-integration/harness-schedule
/=  hand  /tests-integration/harness-hand
|%
++  fixture
  ^-  archive:vf
  =/  bot=current-state  *current-state
  =/  spec  (fresh:fleet ~nec 'Dawn')
  =.  policy.spec  'ask'
  =.  tools.spec  (~(put in tools.spec) 'work')
  =.  files.spec  (my ~[['draft.md' 'Draft']])
  =.  defaults.bot  builtin-config:defaults
  =.  url.defaults.bot  chat-url:regular
  =.  model.defaults.bot  'fixture-model'
  =.  tools.defaults.bot  (grants-for:fleet spec | |)
  =/  db=archive:vf  *archive:vf
  ::  Leave the primary timer idle so the alarm checks can detect a
  ::  virtual wake incorrectly installed on the primary head.
  =.  on.proactivity.primary.db  |
  =.  provider-keys.primary.db  (my ~[['openrouter' 'fixture-key']])
  =.  bots.db  (my ~[[~nec [spec bot]] [~bud [spec(moon ~bud, nickname 'Dusk') bot]]])
  db
++  start
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(fixture))
  (pure:m ~)
++  add-job
  |=  [id=@uv pattern=@t]
  (plan ~nec id pattern '1')
++  plan
  |=  [moon=@p id=@uv pattern=@t runs=@t]
  =/  timing=json
    %-  pairs:enjs:format
    :~  ['schedule' %s pattern]  ['timezone' %s 'UTC']
        ['prompt' %s 'Check status']  ['runs' %s runs]
    ==
  =/  args=json
    %-  pairs:enjs:format
    :~  ['bot' %s (scot %p moon)]  ['op' %s 'schedule']
        ['name' %s (scot %uv id)]  ['timing' timing]
    ==
  (do-poke %harness-fleet-1 !>(args))
++  snapshot
  =/  m  (mare ,archive:vf)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(archive:vf vase))
++  dm
  |=  [moon=@p event=@t thread=@t text=@t]
  (do-poke %harness-virtual-input-1 !>(`action:vb`[%input moon ~zod event thread text]))
++  announced
  |=  [cards=(list card) moon=@p thread=@t body=@t]
  ^-  ?
  %+  lien  cards
  |=  c=card
  ?.  ?=([%pass * %agent * %poke %harness-virtual-output-1 *] c)  |
  =/  [%pass * %agent * %poke * data=vase]  c
  =/  pub  !<(publication:vb data)
  =([moon thread body] [moon.pub thread.pub text.pub])
++  reply
  |=  [cards=(list card) text=@t calls=(list tool-call:h)]
  =/  wires
    %+  murn  cards
    |=  c=card
    ^-  (unit wire)
    ?.  ?=([%pass [%moon @ %llm @ @ %turn ~] %arvo %i %request *] c)  ~
    `p.c
  ?>  ?=([* ~] wires)
  (do-arvo i.wires (answer:hand text calls))
++  fire
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (wait ~m15)
  (do-arvo /moon/~nec/schedules/(scot %da (add t0:regular ~m15)) [%behn %wake ~])
++  requests
  |=  cards=(list card)
  ^-  (list card)
  %+  murn  cards
  |=  c=card
  ^-  (unit card)
  ?.  ?=([%pass [%moon @ %llm *] %arvo %i %request *] c)  ~
  `c(p t.t.p.c)
++  test-private-forget-keeps-a-dm-task-running
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (dm ~nec 'save' '' '/remember trail bluejay')
  ;<  *  bind:m  (add-job 0v1 '15 * * * *')
  ;<  *  bind:m  (dm ~nec 'forget' '' '/forget trail')
  ;<  cards=(list card)  bind:m  fire
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  =/  job  (~(got by schedules.head.bot) 0v1)
  ;<  ~  bind:m  (ex-equal !>(epoch.spec.bot) !>(1))
  ;<  ~  bind:m  (ex-equal !>([state.job remaining.job]) !>([%complete `0]))
  ;<  ~  bind:m  (ex-equal !>((mentions:hand (requests cards) 'bluejay')) !>(|))
  ;<  sent=(list card)  bind:m  (reply cards 'Checked.' ~)
  (ex-equal !>((announced sent ~nec '' 'Checked.')) !>(&))
++  test-global-forget-keeps-both-bots-timers-on-their-original-dms
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (dm ~nec 'save' '' '/global trail: bluejay')
  ;<  *  bind:m  (add-job 0v1 '15 * * * *')
  ;<  *  bind:m  (plan ~bud 0v1 '15 * * * *' '1')
  ;<  *  bind:m  (dm ~nec 'forget' '' 'Forget this for all my bots: trail')
  ;<  first=(list card)  bind:m  fire
  ;<  second=(list card)  bind:m
    (do-arvo /moon/~bud/schedules/(scot %da (add t0:regular ~m15)) [%behn %wake ~])
  ;<  db=archive:vf  bind:m  snapshot
  =/  a  (~(got by bots.db) ~nec)
  =/  b  (~(got by bots.db) ~bud)
  ;<  ~  bind:m  (ex-equal !>([epoch.spec.a epoch.spec.b]) !>([1 1]))
  ;<  ~  bind:m  (ex-equal !>((lent (requests first))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (requests second))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((mentions:hand (requests first) 'bluejay')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((mentions:hand (requests second) 'bluejay')) !>(|))
  ;<  one=(list card)  bind:m  (reply first 'Dawn.' ~)
  ;<  two=(list card)  bind:m  (reply second 'Dusk.' ~)
  ;<  ~  bind:m  (ex-equal !>((announced one ~nec '' 'Dawn.')) !>(&))
  (ex-equal !>((announced two ~bud '' 'Dusk.')) !>(&))
++  test-previous-result-is-retired-before-the-next-tick-and-across-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (dm ~nec 'save' '' '/remember trail bluejay')
  ;<  *  bind:m  (plan ~nec 0v1 '*/15 * * * *' '3')
  ;<  one=(list card)  bind:m  fire
  ;<  sent=(list card)  bind:m  (reply one 'bluejay' ~)
  ;<  ~  bind:m  (ex-equal !>((announced sent ~nec '' 'bluejay')) !>(&))
  ;<  first=archive:vf  bind:m  snapshot
  =/  old  (~(got by bots.first) ~nec)
  =/  prior  (~(got by schedules.head.old) 0v1)
  =/  rid  run-sid.prior
  =/  stamp  (~(got by schedule-checkpoints.head.old) rid)
  ;<  ~  bind:m  (ex-equal !>(report:(need stamp)) !>('bluejay'))
  ;<  *  bind:m
    (do-poke %harness-virtual-input-1 !>(`action:vb`[%receipt ~nec (need last.prior) & 'first']))
  ;<  *  bind:m  (dm ~nec 'forget' '' '/forget trail')
  ;<  reset=archive:vf  bind:m  snapshot
  =/  fresh  (~(got by bots.reset) ~nec)
  =/  job  (~(got by schedules.head.fresh) 0v1)
  ;<  ~  bind:m  (ex-equal !>([state.job remaining.job next.job last.job]) !>([%active `2 next.prior ~]))
  ;<  ~  bind:m  (ex-equal !>([destination.job tools.job]) !>([destination.prior tools.prior]))
  ;<  ~  bind:m  (ex-equal !>((~(got by schedule-checkpoints.head.fresh) rid)) !>(~))
  =/  scope  (~(got by names.corpus.head.old) rid)
  ;<  ~  bind:m  (ex-equal !>(=(`scope (~(get by names.corpus.head.fresh) rid))) !>(|))
  ;<  *  bind:m  (do-load head `!>(reset))
  ;<  ~  bind:m  (wait ~s1)
  ;<  *  bind:m  (do-arvo /resume-moon/~nec [%behn %wake ~])
  ;<  =bowl  bind:m  get-bowl
  ;<  ~  bind:m  (wait (sub next.job now.bowl))
  ;<  two=(list card)  bind:m  (do-arvo /moon/~nec/schedules/(scot %da next.job) [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((mentions:hand (requests two) 'bluejay')) !>(|))
  ;<  again=(list card)  bind:m  (reply two 'Fresh result.' ~)
  (ex-equal !>((announced again ~nec '' 'Fresh result.')) !>(&))
++  test-a-forget-at-the-deadline-runs-once-with-fresh-context
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (dm ~nec 'save' '' '/remember trail bluejay')
  ;<  *  bind:m  (plan ~nec 0v1 '*/15 * * * *' '3')
  ;<  ~  bind:m  (wait ~m15)
  ;<  due=(list card)  bind:m  (dm ~nec 'forget' '' '/forget trail')
  ;<  ~  bind:m  (ex-equal !>((lent (requests due))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((mentions:hand (requests due) 'bluejay')) !>(|))
  ;<  late=(list card)  bind:m
    (do-arvo /moon/~nec/schedules/(scot %da (add t0:regular ~m15)) [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((requests late)) !>(~))
  ;<  sent=(list card)  bind:m  (reply due 'Still scheduled.' ~)
  (ex-equal !>((announced sent ~nec '' 'Still scheduled.')) !>(&))
++  tool
  |=  [name=@t yes=?]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['bot' %s '~nec']  ['op' %s 'tool']
        ['name' %s name]  ['enabled' %b yes]
    ==
  (do-poke %harness-fleet-1 !>(args))
++  test-revoking-a-saved-tool-or-scheduling-still-pauses-through-forget
  %-  eval-mare
  =/  m  (mare ,~)
  =/  tools=(list @t)  ~['files' 'calculate' 'schedule']
  |-  ^-  form:m
  ?~  tools  (pure:m ~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (dm ~nec 'save' '' '/remember trail bluejay')
  ;<  *  bind:m  (add-job 0v1 '15 * * * *')
  ;<  *  bind:m  (tool i.tools |)
  ;<  *  bind:m  (dm ~nec 'forget' '' '/forget trail')
  ;<  *  bind:m  (tool i.tools &)
  ;<  cards=(list card)  bind:m  fire
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  =/  job  (~(got by schedules.head.bot) 0v1)
  ;<  ~  bind:m  (ex-equal !>([state.job remaining.job]) !>([%paused `1]))
  ;<  ~  bind:m  (ex-equal !>(enabled:(~(got by bindings.hands.head.bot) run-sid.job)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((requests cards)) !>(~))
  $(tools t.tools)
++  switch
  |=  [moon=@p op=@t id=@uv rev=@uvH]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['bot' %s (scot %p moon)]  ['op' %s op]
        ['name' %s (scot %uv id)]  ['revision' %s (scot %uv rev)]
    ==
  (do-poke %harness-fleet-1 !>(args))
++  test-pause-can-be-the-first-event-on-another-bot-after-global-forget
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (dm ~nec 'save' '' '/global trail: bluejay')
  ;<  *  bind:m  (plan ~bud 0v1 '15 * * * *' '2')
  ;<  db=archive:vf  bind:m  snapshot
  =/  prior  (~(got by bots.db) ~bud)
  =/  job  (~(got by schedules.head.prior) 0v1)
  ;<  *  bind:m  (dm ~nec 'forget' '' 'Forget this for all my bots: trail')
  ;<  *  bind:m  (switch ~bud 'pause' 0v1 (sham job))
  ;<  *  bind:m  (dm ~bud 'save' '' '/remember place meadow')
  ;<  *  bind:m  (dm ~bud 'forget' '' '/forget place')
  ;<  held=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.held) ~bud)
  =/  paused  (~(got by schedules.head.bot) 0v1)
  ;<  ~  bind:m  (ex-equal !>([state.paused epoch.spec.bot]) !>([%paused 2]))
  ;<  *  bind:m  (switch ~bud 'resume' 0v1 (sham paused))
  ;<  ~  bind:m  (wait ~m15)
  ;<  cards=(list card)  bind:m
    (do-arvo /moon/~bud/schedules/(scot %da (add t0:regular ~m15)) [%behn %wake ~])
  (ex-equal !>((lent (requests cards))) !>(1))
::  Use a real cron_add from the DM, including the planet-local return
::  poke. This exercises a focused thread and exact toolLimit grants
::  that are not exposed in the settings editor.
++  from-chat
  |=  [thread=@t args=@t]
  =/  m  (mare ,~)
  ^-  form:m
  =/  enable  (pairs:enjs:format ~[['op' %s 'policy'] ['bot' %s '~nec'] ['body' %s 'allow']])
  ;<  *  bind:m  (do-poke %harness-fleet-1 !>(enable))
  ;<  begun=(list card)  bind:m  (dm ~nec 'plan' thread 'Schedule this.')
  ;<  emitted=(list card)  bind:m  (reply begun '' ~[['add' 'cron_add' args]])
  =/  pokes
    %+  murn  emitted
    |=  c=card
    ^-  (unit vase)
    ?.  ?=([%pass * %agent * %poke %harness-virtual-local-1 *] c)  ~
    =/  [%pass * %agent * %poke * data=vase]  c
    `data
  ?>  ?=([* ~] pokes)
  ;<  *  bind:m  (do-poke %harness-virtual-local-1 i.pokes)
  (pure:m ~)
++  test-deleting-a-file-only-invalidates-its-own-task
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  =/  thread  (cat 3 '~zod/' (scot %da t0:regular))
  ;<  *  bind:m  (dm ~nec 'focus' thread '/focus file/draft.md')
  ;<  *  bind:m
    (from-chat thread '{"schedule":"15 * * * *","timezone":"UTC","prompt":"Check draft","runs":"1"}')
  ;<  db=archive:vf  bind:m  snapshot
  =/  old  (~(got by bots.db) ~nec)
  =/  ids  ~(tap in ~(key by schedules.head.old))
  ?>  ?=([* ~] ids)
  =/  id  i.ids
  ;<  *  bind:m  (add-job 0v1 '15 * * * *')
  =/  drop  (pairs:enjs:format ~[['op' %s 'file'] ['bot' %s '~nec'] ['name' %s 'draft.md'] ['body' %s '']])
  ;<  *  bind:m  (do-poke %harness-fleet-1 !>(drop))
  ;<  cards=(list card)  bind:m  fire
  ;<  after=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.after) ~nec)
  =/  linked  (~(got by schedules.head.bot) id)
  =/  other  (~(got by schedules.head.bot) 0v1)
  ;<  ~  bind:m  (ex-equal !>([state.linked destination.linked remaining.linked]) !>([%paused (cat 3 'dm:' thread) `1]))
  ;<  ~  bind:m  (ex-equal !>([state.other remaining.other]) !>([%complete `0]))
  ;<  ~  bind:m  (ex-equal !>((lent (requests cards))) !>(1))
  ;<  out=(list card)  bind:m  (reply cards 'Main DM.' ~)
  (ex-equal !>((announced out ~nec '' 'Main DM.')) !>(&))
++  test-revoking-an-exact-read-pauses-a-limited-task
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m
    (from-chat '' '{"schedule":"15 * * * *","timezone":"UTC","prompt":"Check status","toolLimit":["memory-read"]}')
  ;<  before=archive:vf  bind:m  snapshot
  =/  old  (~(got by bots.before) ~nec)
  =/  jobs  ~(val by schedules.head.old)
  ?>  ?=([* ~] jobs)
  ;<  ~  bind:m  (ex-equal !>([state tools]:i.jobs) !>([%active ~[%limited %memory-read]]))
  ;<  *  bind:m  (tool 'memory' |)
  ;<  cards=(list card)  bind:m  fire
  ;<  after=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.after) ~nec)
  =/  final  ~(val by schedules.head.bot)
  ?>  ?=([* ~] final)
  ;<  ~  bind:m  (ex-equal !>(state.i.final) !>(%paused))
  (ex-equal !>((requests cards)) !>(~))
++  test-an-in-flight-response-cannot-satisfy-the-new-run
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (dm ~nec 'save' '' '/remember trail bluejay')
  ;<  *  bind:m  (plan ~nec 0v1 '*/15 * * * *' '3')
  ;<  first=(list card)  bind:m  fire
  ;<  started=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.started) ~nec)
  =/  work  (~(got by schedules.head.bot) 0v1)
  ;<  *  bind:m  (dm ~nec 'forget' '' '/forget trail')
  ;<  *  bind:m
    (do-poke %harness-virtual-input-1 !>(`action:vb`[%receipt ~nec (need last.work) & 'stopped']))
  ;<  ~  bind:m  (wait ~m15)
  ;<  second=(list card)  bind:m
    (do-arvo /moon/~nec/schedules/(scot %da next.work) [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((lent (requests second))) !>(1))
  ;<  late=(list card)  bind:m  (reply first 'Wrong.' ~)
  ;<  ~  bind:m  (ex-equal !>((announced late ~nec '' 'Wrong.')) !>(|))
  ;<  done=(list card)  bind:m  (reply second 'Current.' ~)
  (ex-equal !>((announced done ~nec '' 'Current.')) !>(&))
++  changes
  ^-  (list tool-call:h)
  ~[['write' 'files' '{"operation":"write","name":"scheduled.md","body":"Approved"}']]
::  Ask in a separate schedule session after the DM has selected a file.
::  The original job must keep running with only scheduled tools.
::
++  proposed
  =/  m  (mare ,[code=@t input=@uv])
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  *  bind:m  (add-job 0v1 '15 * * * *')
  ;<  *  bind:m  (dm ~nec 'focus' '' '/focus file/draft.md')
  ;<  started=(list card)  bind:m  fire
  ;<  shown=(list card)  bind:m  (reply started '' changes)
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  =/  job  (~(got by schedules.head.bot) 0v1)
  =/  session  (~(got by sessions.head.bot) run-sid.job)
  =/  code  (ticket:fleet ~nec run-sid.job next-req.session changes)
  =/  details  (review:room code changes '')
  =/  expected  (grants-for:fleet spec.bot & |)
  ;<  ~  bind:m  (ex-equal !>(tools.job) !>(expected))
  ;<  ~  bind:m  (ex-equal !>(state.job) !>(%complete))
  ;<  ~  bind:m  (ex-equal !>((~(got by contexts.spec.bot) '')) !>('file/draft.md'))
  ;<  ~  bind:m  (ex-equal !>((~(has by files.spec.bot) 'scheduled.md')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((announced shown ~nec '' details)) !>(&))
  (pure:m [code (need last.job)])
++  test-approve-schedule-from-owner-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  [code=@t input=@uv]  bind:m  proposed
  =/  order  (cat 3 '/approve ' code)
  =/  absent  'No matching change is waiting in this conversation.'
  ;<  other=(list card)  bind:m  (dm ~bud 'other' '' order)
  ;<  ~  bind:m  (ex-equal !>((announced other ~bud '' absent)) !>(&))
  ;<  wrong=(list card)  bind:m  (dm ~nec 'wrong' 'elsewhere' order)
  ;<  ~  bind:m  (ex-equal !>((announced wrong ~nec 'elsewhere' absent)) !>(&))
  ;<  pending=(list card)  bind:m  (dm ~nec 'list' '' '/pending')
  ;<  ~  bind:m  (ex-equal !>((announced pending ~nec '' (review:room code changes ''))) !>(&))
  ;<  resumed=(list card)  bind:m  (dm ~nec 'ok' '' order)
  =/  expires  (add (add t0:regular ~m15) ~h48)
  =/  stop=card  [%pass /moon/~nec/bot-approval/(scot %uv input) %arvo %b %rest expires]
  ;<  ~  bind:m  (ex-equal !>((lien resumed |=(c=card =(c stop)))) !>(&))
  ;<  done=(list card)  bind:m  (reply resumed 'Done.' ~)
  ;<  ~  bind:m  (ex-equal !>((announced done ~nec '' 'Done.')) !>(&))
  ;<  stale=(list card)  bind:m  (dm ~nec 'again' '' order)
  ;<  ~  bind:m  (ex-equal !>((announced stale ~nec '' absent)) !>(&))
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  ;<  ~  bind:m  (ex-equal !>(active.hands.head.bot) !>(~))
  (ex-equal !>((~(got by files.spec.bot) 'scheduled.md')) !>('Approved'))
++  test-dm-and-timer-reviews-are-independent
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  [code=@t input=@uv]  bind:m  proposed
  ;<  started=(list card)  bind:m  (dm ~nec 'also' '' 'Save a copy.')
  ;<  *  bind:m  (reply started '' changes)
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  =/  sid  (conversation:fleet spec.bot '')
  =/  session  (~(got by sessions.head.bot) sid)
  =/  direct  (ticket:fleet ~nec sid next-req.session changes)
  ;<  pending=(list card)  bind:m  (dm ~nec 'list' '' '/pending')
  ;<  ~  bind:m  (ex-equal !>((announced pending ~nec '' (review:room code changes ''))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((announced pending ~nec '' (review:room direct changes ''))) !>(&))
  ;<  denied=(list card)  bind:m  (dm ~nec 'no' '' (cat 3 '/deny ' direct))
  ;<  *  bind:m  (reply denied 'Skipped.' ~)
  ;<  waiting=archive:vf  bind:m  snapshot
  =/  current  (~(got by bots.waiting) ~nec)
  ;<  ~  bind:m  (ex-equal !>((~(got by active.hands.head.current) 'schedule-0v1')) !>(input))
  ;<  ~  bind:m  (ex-equal !>((~(has by files.spec.current) 'scheduled.md')) !>(|))
  ;<  allowed=(list card)  bind:m  (dm ~nec 'yes' '' (cat 3 '/approve ' code))
  ;<  *  bind:m  (reply allowed 'Saved.' ~)
  ;<  finished=archive:vf  bind:m  snapshot
  =/  final  (~(got by bots.finished) ~nec)
  (ex-equal !>((~(got by files.spec.final) 'scheduled.md')) !>('Approved'))
++  test-deny-schedule-after-load
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  [code=@t input=@uv]  bind:m  proposed
  ;<  saved=vase  bind:m  get-save
  ;<  *  bind:m  (do-load head `saved)
  ;<  ~  bind:m  (wait ~s1)
  ;<  reloaded=(list card)  bind:m  (do-arvo /resume-moon/~nec [%behn %wake ~])
  =/  expires  (add (add t0:regular ~m15) ~h48)
  =/  again=card  [%pass /moon/~nec/bot-approval/(scot %uv input) %arvo %b %wait expires]
  ;<  ~  bind:m  (ex-equal !>((lien reloaded |=(c=card =(c again)))) !>(&))
  ;<  resumed=(list card)  bind:m  (dm ~nec 'no' '' (cat 3 '/deny ' code))
  ;<  ~  bind:m  (ex-equal !>((announced resumed ~nec '' 'Denied this request.')) !>(&))
  ;<  *  bind:m  (reply resumed 'Skipped.' ~)
  ;<  pending=(list card)  bind:m  (dm ~nec 'list' '' '/pending')
  =/  empty  'No changes are waiting in this conversation.'
  ;<  ~  bind:m  (ex-equal !>((announced pending ~nec '' empty)) !>(&))
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  ;<  ~  bind:m  (ex-equal !>(active.hands.head.bot) !>(~))
  (ex-equal !>((~(has by files.spec.bot) 'scheduled.md')) !>(|))
++  test-expired-scheduled-review-cannot-resume
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  [code=@t input=@uv]  bind:m  proposed
  ;<  ~  bind:m  (wait ~h48)
  ;<  *  bind:m  (do-arvo /moon/~nec/bot-approval/(scot %uv input) [%behn %wake ~])
  ;<  stale=(list card)  bind:m  (dm ~nec 'late' '' (cat 3 '/approve ' code))
  =/  absent  'No matching change is waiting in this conversation.'
  ;<  ~  bind:m  (ex-equal !>((announced stale ~nec '' absent)) !>(&))
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  ;<  ~  bind:m  (ex-equal !>(active.hands.head.bot) !>(~))
  (ex-equal !>((~(has by files.spec.bot) 'scheduled.md')) !>(|))
++  test-oversized-review-runs-no-calls
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  started=(list card)  bind:m  (dm ~nec 'edit' '' 'Save two documents.')
  =/  args  (rap 3 '{"operation":"write","name":"large.md","body":"' (rap 3 (reap 6.144 'x')) '"}' ~)
  =/  calls  (snoc changes ['large' 'files' args])
  ;<  done=(list card)  bind:m  (reply started '' calls)
  ;<  ~  bind:m  (ex-equal !>((announced done ~nec '' review-too-large:failure)) !>(&))
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  =/  ses  (~(got by sessions.head.bot) (conversation:fleet spec.bot ''))
  ;<  ~  bind:m  (ex-equal !>((open-calls:hl items:(play:hl log.ses))) !>(~))
  ;<  ~  bind:m  (ex-equal !>(active.hands.head.bot) !>(~))
  (ex-equal !>(files.spec.bot) !>((my ~[['draft.md' 'Draft']])))
::  A workspace wizard can authorize one fixed brief. Consuming that
::  authorization or writing a new brief must not strand a private timer.
::
++  wizard
  |=  mode=?(%same %used %changed)
  =/  m  (mare ,~)
  ^-  form:m
  =/  db=archive-4:vf  *archive-4:vf
  =.  home.db  fixture
  =/  brief  'Review the public launch plan.'
  =.  rules.registry.db  (my ~[[~nec [| & '' brief]] [~bud [& | '' '']]])
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(db))
  ;<  *  bind:m  (add-job 0v1 '15 * * * *')
  ;<  saved=vase  bind:m  get-save
  =/  archive  !<(archive-7:vf saved)
  =.  db  previous.previous.previous.archive
  =/  bot  (~(got by bots.home.db) ~nec)
  =/  job  (~(got by schedules.head.bot) 0v1)
  =/  key  (assignment-key:room ~nec brief)
  ;<  ~  bind:m  (ex-equal !>((~(has in (silt tools.job)) key)) !>(&))
  =?  used.registry.db  =(%used mode)  (silt ~[(ticket:room ~nec brief)])
  =?  rules.registry.db  =(%changed mode)
    (~(put by rules.registry.db) ~nec [| & '' 'Different task.'])
  ;<  *  bind:m  (do-load head `!>(db))
  ;<  cards=(list card)  bind:m  fire
  ;<  ~  bind:m  (ex-equal !>((mentions:hand (requests cards) 'create_workspace')) !>(=(%same mode)))
  ;<  done=(list card)  bind:m  (reply cards 'Done.' ~)
  (ex-equal !>((announced done ~nec '' 'Done.')) !>(&))
++  test-schedule-keeps-exact-workspace-brief
  (eval-mare (wizard %same))
++  test-schedule-continues-after-one-shot-consumed
  (eval-mare (wizard %used))
++  test-schedule-cannot-inherit-new-brief
  (eval-mare (wizard %changed))
++  test-the-desk-reviewer-does-not-arm-a-virtual-bot-without-opt-in
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (dm ~nec 'remember' '' '/remember trail bluejay')
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  ;<  ~  bind:m  (ex-equal !>(checks.counts.proactivity.head.bot) !>(0))
  (ex-equal !>(schedule-wake.head.bot) !>(~))
::  The primary head permits keyless OpenRouter for local tests. A private
::  review must skip before building a synthetic session on the same route.
++  test-virtual-review-without-openrouter-credential-skips-before-dispatch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  initial  fixture
  =.  provider-keys.primary.initial  ~
  =.  owner-timezone.primary.initial  `'Pacific/Auckland'
  ;<  ~  bind:m  prepare:regular
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  parts=path
    ^-  (unit vase)
    ?:  ?=([%gu @ %chat @ *] parts)  `!>(&)
    ?:  ?=([%gx @ %chat @ %v4 %dm @ %writs *] parts)  `!>(*paged-writs:v7:cv)
    `!>(|)
  ;<  *  bind:m  (do-load head `!>(initial))
  ;<  *  bind:m  (dm ~nec 'enable' '' '/proactive on')
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  =/  wake  (need schedule-wake.head.bot)
  ;<  ~  bind:m  (wait (sub wake t0:regular))
  ;<  out=(list card)  bind:m  (do-arvo /moon/~nec/schedules/(scot %da wake) [%behn %wake ~])
  ;<  after=archive:vf  bind:m  snapshot
  =/  saved  (~(got by bots.after) ~nec)
  =/  audit  proactivity.head.saved
  ;<  ~  bind:m  (ex-equal !>((~(gut by skips.counts.audit) %no-provider 0)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(running.audit) !>(|))
  (ex-equal !>((lien out |=(c=card ?=([%pass * %arvo %i %request *] c)))) !>(|))
++  check-alarm
  |=  [out=(list card) earlier=@da later=@da]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.primary.db) !>(~))
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.head.bot) !>(`earlier))
  =/  wait-card=card  [%pass /moon/~nec/schedules/(scot %da earlier) %arvo %b %wait earlier]
  =/  rest-card=card  [%pass /moon/~nec/schedules/(scot %da later) %arvo %b %rest later]
  ;<  ~  bind:m  (ex-equal !>((lien out |=(c=card =(c rest-card)))) !>(&))
  (ex-equal !>((lien out |=(c=card =(c wait-card)))) !>(&))
++  test-earlier-job-replaces-future-wake
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (add-job 0v1 '45 * * * *')
  ;<  out=(list card)  bind:m  (add-job 0v2 '15 * * * *')
  (check-alarm out (add t0:regular ~m15) (add t0:regular ~m45))
++  test-resume-repairs-stale-wake
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start
  ;<  *  bind:m  (add-job 0v1 '15 * * * *')
  ;<  db=archive:vf  bind:m  snapshot
  =/  bot  (~(got by bots.db) ~nec)
  =.  schedule-wake.head.bot  `(add t0:regular ~m45)
  =.  bots.db  (~(put by bots.db) ~nec bot)
  ;<  *  bind:m  (do-load head `!>(db))
  ;<  ~  bind:m  (wait ~s1)
  ;<  out=(list card)  bind:m  (do-arvo /resume-moon/~nec [%behn %wake ~])
  (check-alarm out (add t0:regular ~m15) (add t0:regular ~m45))
--
