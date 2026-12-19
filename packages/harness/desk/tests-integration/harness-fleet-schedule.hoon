::  Settings writes run in a selected virtual engine, then Gall applies
::  the resulting timers to the planet. Check both sides without inference.
/-  vf=harness-fleet, *harness-store
/+  *test-agent, fleet=harness-fleet, defaults=harness-defaults
/=  head  /app/harness
/=  regular  /tests-integration/harness-schedule
|%
++  start
  =/  m  (mare ,~)
  ^-  form:m
  =/  bot=current-state  *current-state
  =/  spec  (fresh:fleet ~nec 'Dawn')
  =.  defaults.bot  builtin-config:defaults
  =.  tools.defaults.bot  (grants-for:fleet spec | |)
  =/  db=archive:vf  *archive:vf
  =.  bots.db  (my ~[[~nec [spec bot]]])
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(db))
  (pure:m ~)
++  add-job
  |=  [id=@uv pattern=@t]
  =/  timing=json
    %-  pairs:enjs:format
    :~  ['schedule' %s pattern]  ['timezone' %s 'UTC']
        ['prompt' %s 'Check status']  ['runs' %s '1']
    ==
  =/  args=json
    %-  pairs:enjs:format
    :~  ['bot' %s '~nec']  ['op' %s 'schedule']
        ['name' %s (scot %uv id)]  ['timing' timing]
    ==
  (do-poke %harness-fleet-1 !>(args))
++  snapshot
  =/  m  (mare ,archive:vf)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(archive:vf vase))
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
