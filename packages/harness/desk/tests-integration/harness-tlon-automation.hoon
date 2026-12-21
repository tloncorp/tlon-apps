::  The hand plays Steward's local harness: it projects the owner's Tlon
::  schedules and applies Steward's edits through the head's cron API.
::  Steward and the head are answered by the fixture's scries and facts;
::  their pokes stay in the fixture.
/-  t=harness-tlon, c=harness-cron, hh=harness-hand, sa=steward-automation,
    steward-gateway, ad=harness-adapter, h=harness, g=groups-ver,
    d=channels-ver, cv=chat-ver, ac=acp
/+  restore=harness-restore
/+  *test-agent, schedule=harness-schedule, continuity=harness-tlon-continuity,
    hj=harness-json, migrate=harness-tlon-migrate, p=harness-tlon-policy,
    hd=harness-hand, calendar=harness-cron, automation=harness-tlon-automation
/=  adapter  /app/harness-tlon
/=  head  /app/harness
/=  observed  /tests/harness-observe
/=  sched  /tests-integration/harness-schedule
|%
++  now  ~2026.11.23..12.00.00
::  The owner ~nec has a ready DM conversation with the bot.
::
++  saved
  |=  owner=(unit @p)
  ^-  state-14:t
  =/  saved=state-14:t  *state-14:t
  %=  saved  owner-initialized  1  policy  [& owner ~ %mentions ~ ~ ~ ~ & ~ ~]  watching  &
    activity-through  now
    identities  (my ~[[[%dm ~nec ~] 'nec-dm']])
    routes  (my ~[['nec-dm' ['owner-dm' %ready]]])
    lanes  (my ~[['nec-dm' [[%dm ~nec ~] 0 ~]]])
  ==
::  Loads the hand online. .lease is whether Steward holds this hand's
::  gateway lease; a Steward without it is new to the hand. Steward, when
::  running, acknowledges the watch on its automation feed, which makes the
::  first projection, with Steward holding no tasks.
::
++  boot
  |=  [owner=(unit @p) running=? lease=?]
  (boot-from (saved owner) running lease)
::
++  boot-from
  |=  [saved=state-14:t running=? lease=?]
  (boot-left saved running lease `~)
::
::  Loads the hand as +boot does, with .left Steward's task map, and returns
::  the cards of loading and of the watch's acknowledgement.
::
++  boot-left
  |=  [saved=state-14:t running=? lease=? left=(unit (map @p tasks:v1:sa))]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  loaded=(list card)  bind:m  (load-only saved running lease left)
  ?~  owner.policy.saved  (pure:m loaded)
  ?~  (configures loaded)  (pure:m loaded)
  ;<  opened=(list card)  bind:m  (configure-ack u.owner.policy.saved)
  =.  loaded  (weld loaded opened)
  ;<  =bowl  bind:m  get-bowl
  ?.  (~(has by wex.bowl) [/steward/dispatch ~zod %steward])  (pure:m loaded)
  ;<  acked=(list card)  bind:m  dispatch-ack
  (pure:m (weld loaded acked))
::
++  load-only
  |=  [saved=state-14:t running=? lease=? left=(unit (map @p tasks:v1:sa))]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    %=  b  wex
      %-  ~(gas by wex.b)
      :~  [[/head ~zod %harness] [& /hand-events]]
          [[/activity ~zod %activity] [& /v6]]
      ==
    ==
  ;<  ~  bind:m  (set-scry-gate (scries-left running lease left))
  ;<  *  bind:m  (do-load adapter `!>(saved))
  (do-arvo /boot [%behn %wake ~])
::
++  configure-ack
  |=  owner=@p
  (do-agent /steward/configure/(scot %p owner) [~zod %steward] [%poke-ack ~])
::
++  dispatch-ack
  (do-agent /steward/dispatch [~zod %steward] [%watch-ack ~])
::
++  scries
  |=  [running=? lease=?]
  (scries-left running lease `~)
::  .left is Steward's task map, ~ for one whose read crashes, as it does on
::  a Steward without the automation module.
::
++  scries-left
  |=  [running=? lease=? left=(unit (map @p tasks:v1:sa))]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(running)
  ?:  ?=([%gx @ %steward @ %v1 %automation %tasks %steward-automation-tasks-1 ~] path)
    ?~  left  ~|(%steward-tasks-read !!)
    `!>(u.left)
  ?:  ?=([%gx @ %steward @ %v1 %gateway %status %noun ~] path)
    =/  status  ?:(lease [%up `(add now ~m15)] [%down ~])
    `!>(`[status:v1:steward-gateway (unit @da)]`status)
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  =(%$ (rear path))  `!>(&)
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
  ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
  ?:  (lien path |=(part=@ta =(%hand-index part)))  `!>(*index:hh)
  ?:  (lien path |=(part=@ta =(%activity part)))  `!>(~)
  ::  The bot hosts general and has joined no remote channels or notebooks.
  ?:  ?=([%gu @ %channels @ %v0 %chat @ @ ~] path)
    `!>(?=([%gu @ %channels @ %v0 %chat %'~zod' %general ~] path))
  ?:  ?=([%gu @ %notes @ %joined @ @ ~] path)  `!>(|)
  ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)  `!>(~)
  ::  A new conversation has no saved session; the owner's Defaults.
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)  `!>(`json`[%a ~])
  ?:  ?=([%gx @ %harness @ %defaults %json ~] path)
    `!>((config-json:hj %*(. *config:h tools ~[%web])))
  ~
::
::  A schedule of .actor's in the owner DM, on .hand.
::
++  job
  |=  [id=@uv hand=@t actor=@t]
  ^-  schedule:c
  =/  source=binding:hh  [hand 'dm/~nec' 'nec-dm' ~[actor] &]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Morning brief']  ['runs' %s '5']
    ==
  (create:schedule [%add id 'owner-dm' actor %prompt args] source ~ now)
::
++  snapshot
  ^-  (map @uv schedule:c)
  %-  my
  :~  [0v1 (job 0v1 'tlon' '~nec')]
      [0v2 (job 0v2 'tlon' '~bus')]
      [0v3 (job 0v3 'web' '~nec')]
  ==
::
++  schedules
  |=  jobs=(map @uv schedule:c)
  %+  do-agent  /steward/schedules
  [[~zod %harness] [%fact %harness-schedules-2 !>(`schedules:c`jobs)]]
::
++  dispatch
  |=  [id=@uv =edit:v1:sa]
  %+  do-agent  /steward/dispatch
  :-  [~zod %steward]
  [%fact %steward-automation-dispatch-1 !>(`dispatch:v1:sa`[id edit])]
::  The head's answer to the edit's current request.
::
++  head-result
  |=  [id=@uv result=(each json @t)]
  (do-agent /steward/edit/(scot %uv id) [~zod %harness] [%fact %noun !>(result)])
::
++  projections
  |=  cards=(list card)
  ^-  (list (list identified-task:v1:sa))
  %+  murn  cards
  |=  =card
  ^-  (unit (list identified-task:v1:sa))
  ?.  ?=([%pass [%steward %project ~] %agent [@ %steward] %poke *] card)  ~
  =/  [* * * * * * data=vase]  card
  =/  action  !<(action:v1:sa data)
  ?>  ?=(%project -.action)
  `tasks.action
::
++  leases
  |=  cards=(list card)
  ^-  (list card)
  %+  skim  cards
  |=  =card
  ?=([%pass [%steward %lease ~] %agent [@ %steward] %poke *] card)
::
++  configures
  |=  cards=(list card)
  ^-  (list card)
  %+  skim  cards
  |=  =card
  ?=([%pass [%steward %configure @ ~] %agent [@ %steward] %poke *] card)
::
++  answers
  |=  cards=(list card)
  ^-  (list response:v1:sa)
  %+  murn  cards
  |=  =card
  ^-  (unit response:v1:sa)
  ?.  ?=([%pass [%steward %finalize ~] %agent [@ %steward] %poke *] card)  ~
  =/  [* * * * * * data=vase]  card
  =/  action  !<(action:v1:sa data)
  ?>  ?=(%finalize -.action)
  `[request-id.action body.action]
::
++  requests
  |=  cards=(list card)
  ^-  (list action:c)
  %+  murn  cards
  |=  =card
  ^-  (unit action:c)
  ?.  ?=([%pass [%steward %edit @ ~] %agent [@ %harness] %poke %harness-cron *] card)  ~
  =/  [* * * * * * data=vase]  card
  `act:!<(request:c data)
::
++  watches
  |=  cards=(list card)
  ^-  (list wire)
  %+  murn  cards
  |=  =card
  ^-  (unit wire)
  ?.  ?=([%pass [%steward ?(%schedules %dispatch) ~] %agent * %watch *] card)  ~
  =/  [* =wire *]  card
  `wire
::
++  create
  |=  [schedule=cron-schedule:v1:sa message=(unit @t) to=(unit @t)]
  ^-  edit:v1:sa
  =/  =task:v1:sa  *task:v1:sa
  =:  name.task  `'Brief'
      schedule.task  `schedule
      payload.task  `[`'agentTurn' message ~]
      delivery.task  ?~(to ~ `[`%announce `'tlon' to ~ ~])
    ==
  [%create task]
::
++  refuses
  |=  [=edit:v1:sa type=action-error:v1:sa]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (dispatch 0v9 edit)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  =/  answered  (answers caz)
  ?>  ?=([[@ %error *] ~] answered)
  (ex-equal !>(type.body.i.answered) !>(type))
::
::  Steward's task map holding a task another runtime wrote for the bot.
::
++  left-behind
  ^-  (map @p tasks:v1:sa)
  (my ~[[~zod (my ~[['openclaw-1' %*(. *task:v1:sa name `'Old brief')]])]])
::  A new schedule watch is the hand's usual first projection.
::
::  The owner's choice of a new owner, as Settings sends it.
::
++  set-owner
  |=  owner=@p
  =/  params=json
    %-  pairs:enjs:format
    :~  ['owner' %s (scot %p owner)]
        ['expectedOwner' %s '~nec']
        ['siblingMoonOwners' %b |]
        ['expectedSiblingMoonOwners' %b |]
    ==
  %+  do-poke  %noun
  !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/owner/set' `params])
::
++  schedule-watch
  (do-agent /steward/schedules [~zod %harness] [%watch-ack ~])
::
++  held-status
  =/  m  (mare ,?)
  ^-  form:m
  ;<  =cage  bind:m  (got-peek /x/status)
  =/  status  !<(json q.cage)
  ?>  ?=(%o -.status)
  =/  held  (~(got by p.status) 'automationHeld')
  ?>  ?=(%b -.held)
  (pure:m p.held)
::
++  test-restore-clears-only-a-task-list-the-hand-already-owns
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  bak  (saved `~nec)
  ;<  held=(list card)  bind:m  (boot-left (hand:restore bak ~ now) & & `left-behind)
  ;<  ~  bind:m  (ex-equal !>((lent (projections held))) !>(0))
  =.  projected.automation.bak  &
  ;<  sent=(list card)  bind:m  (boot-left (hand:restore bak ~ now) & & `left-behind)
  (ex-equal !>((projections sent)) !>(`(list (list identified-task:v1:sa))`~[~]))
::
++  test-a-steward-with-no-entry-or-an-empty-one-is-projected-at-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  none=(list (list identified-task:v1:sa))  ~[~]
  ;<  caz=(list card)  bind:m  (boot-left (saved `~nec) & & `~)
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(none))
  ;<  caz=(list card)  bind:m  (boot-left (saved `~nec) & & `(my ~[[~zod ~]]))
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(none))
  ;<  held=?  bind:m  held-status
  (ex-equal !>(held) !>(|))
::  Another runtime's tasks stay in Steward for the operator's import, so
::  Messenger keeps showing them, while the hand has no task of its own.
::
++  test-tasks-another-runtime-left-in-steward-are-not-projected-over-while-the-hand-has-none
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  others  (~(del by snapshot) 0v1)
  ;<  caz=(list card)  bind:m  (boot-left (saved `~nec) & & `left-behind)
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  ;<  caz=(list card)  bind:m  schedule-watch
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  ;<  caz=(list card)  bind:m  (schedules others)
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  ::  A Steward new to the hand, which takes the lease, is held too.
  ;<  ~  bind:m  (set-scry-gate (scries-left & | `left-behind))
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((lent (leases caz))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  ;<  held=?  bind:m  held-status
  ;<  ~  bind:m  (ex-equal !>(held) !>(&))
  ::  An edit of an old task finds no schedule of the hand's.
  (refuses [%delete 'openclaw-1'] %not-found)
::
++  test-the-first-task-of-its-own-ends-the-hold-and-replaces-the-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-left (saved `~nec) & & `left-behind)
  ;<  *  bind:m  schedule-watch
  ;<  caz=(list card)  bind:m  (schedules snapshot)
  =/  projected  (projections caz)
  ?>  ?=([* ~] projected)
  ;<  ~  bind:m
    (ex-equal !>((turn i.projected |=(i=identified-task:v1:sa id.i))) !>(~['0v1']))
  ;<  held=?  bind:m  held-status
  (ex-equal !>(held) !>(|))
::  The fixture crashes a step that reads Steward's tasks once the hand has
::  projected, so these projections are made without a read.
::
++  test-a-hand-that-has-projected-never-reads-stewards-tasks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  none=(list (list identified-task:v1:sa))  ~[~]
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  ~  bind:m  (set-scry-gate (scries-left & & ~))
  ;<  caz=(list card)  bind:m  (schedules (~(del by snapshot) 0v1))
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(none))
  ;<  caz=(list card)  bind:m  schedule-watch
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(none))
  ::  A Steward without the lease is projected to again, as the head
  ::  connects and on a reload.
  ;<  ~  bind:m  (set-scry-gate (scries-left & | ~))
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(none))
  ;<  =vase  bind:m  get-save
  ;<  *  bind:m  (do-load adapter `vase)
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(none))
  ::  A kick and a new watch project again, still without a read.
  ;<  caz=(list card)  bind:m  (do-agent /steward/dispatch [~zod %steward] [%kick ~])
  ;<  ~  bind:m  (ex-equal !>((lent (configures caz))) !>(1))
  ;<  caz=(list card)  bind:m  (configure-ack ~nec)
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~[/steward/dispatch]))
  ;<  caz=(list card)  bind:m  dispatch-ack
  (ex-equal !>((projections caz)) !>(none))
::  The fixture crashes a step that reads Steward's tasks, so loading a held
::  hand that Steward has never leased, the case that once read them, makes
::  no read. The lease it sends shows the load reached the Steward path.
::
++  test-a-reload-while-held-stays-held-and-projects-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-left (saved `~nec) & & `left-behind)
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  *  bind:m  schedule-watch
  ;<  =vase  bind:m  get-save
  ;<  ~  bind:m  (set-scry-gate (scries-left & | ~))
  ;<  *  bind:m  (do-load adapter `vase)
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((lent (leases caz))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  ;<  held=?  bind:m  held-status
  (ex-equal !>(held) !>(&))
::  The read is of this ship's entry whoever owns the bot, so a new owner's
::  hand still holds until it has a task of its own.
::
++  test-an-owner-change-while-held-still-holds-until-the-new-owner-has-a-task
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  web  (my ~[[0v3 (~(got by snapshot) 0v3)]])
  ;<  *  bind:m  (boot-left (saved `~nec) & & `left-behind)
  ;<  *  bind:m  (schedules web)
  ;<  caz=(list card)  bind:m  (set-owner ~bus)
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  ;<  stale=(list card)  bind:m  (configure-ack ~nec)
  ;<  ~  bind:m  (ex-cards stale ~)
  ;<  *  bind:m  (configure-ack ~bus)
  ;<  *  bind:m  dispatch-ack
  ;<  caz=(list card)  bind:m  schedule-watch
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  ;<  caz=(list card)  bind:m  (schedules (~(put by web) 0v4 (job 0v4 'tlon' '~bus')))
  =/  projected  (projections caz)
  ?>  ?=([* ~] projected)
  (ex-equal !>((turn i.projected |=(i=identified-task:v1:sa id.i))) !>(~['0v4']))
::
::  Loading an owned, online hand that Steward has not leased once read
::  Steward's tasks. The fixture crashes a step that reads them; the owner,
::  the lease and the watches show the load reached Steward.
::
++  test-loading-an-owned-online-hand-reads-no-steward-tasks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (load-only (saved `~nec) & | ~)
  ;<  ~  bind:m  (ex-equal !>((lent (configures caz))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (leases caz))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~))
  ;<  caz=(list card)  bind:m  (configure-ack ~nec)
  ;<  ~  bind:m
    (ex-equal !>((watches caz)) !>(`(list wire)`~[/steward/schedules /steward/dispatch]))
  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
++  ex-rejection
  |=  [caz=(list card) hook=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>((lent caz)) !>(1))
  =/  records
    %+  turn  (told:observed caz)
    |=  [name=@t fields=(map @t json)]
    [name (~(get by fields) 'hook')]
  (ex-equal !>(records) !>(~[['harness.adapter.rejected' `[%s hook]]]))
::
::  Steward before the automation module refuses the watch on its feed and
::  crashes a read of its tasks, as the fixture does. It still gets the
::  owner and the lease; the hand sends it no projection, does not watch
::  again until it loads, and does not say it holds Steward's tasks.
::
++  test-a-steward-without-the-automation-module-gets-the-owner-and-lease-and-nothing-else
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refusal  [%watch-ack `~[leaf+"bad-watch-path"]]
  ;<  caz=(list card)  bind:m  (load-only (saved `~nec) & | ~)
  ;<  ~  bind:m  (ex-equal !>((lent (configures caz))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (leases caz))) !>(1))
  ;<  *  bind:m  (configure-ack ~nec)
  ;<  caz=(list card)  bind:m  (do-agent /steward/dispatch [~zod %steward] refusal)
  ;<  ~  bind:m  (ex-rejection caz 'steward_automation')
  ::  Steward has taken the lease.
  ;<  ~  bind:m  (set-scry-gate (scries-left & & ~))
  ;<  caz=(list card)  bind:m  schedule-watch
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~))
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
  ;<  caz=(list card)  bind:m  (schedules snapshot)
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~))
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~))
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
  ;<  held=?  bind:m  held-status
  ;<  ~  bind:m  (ex-equal !>(held) !>(|))
  ::  A reload asks once more, and its refusal again emits only telemetry.
  ;<  =vase  bind:m  get-save
  ;<  *  bind:m  (do-load adapter `vase)
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  caz=(list card)  bind:m  (configure-ack ~nec)
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~[/steward/dispatch]))
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
  ;<  caz=(list card)  bind:m  (do-agent /steward/dispatch [~zod %steward] refusal)
  (ex-rejection caz 'steward_automation')
::  The upgrade from a %4 save, which has no automation, on a ship whose
::  Steward lacks the module.
::
++  test-the-upgrade-from-a-version-four-save-reads-no-steward-tasks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  new  (saved `~nec)
  =/  old  *state-4:migrate
  =:  owner-initialized.old  owner-initialized.new
      policy.old  [enabled owner trusted response allowed channels]:policy.new
      watching.old  &
      activity-through.old  activity-through.new
    ==
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    %=  b  wex
      %-  ~(gas by wex.b)
      :~  [[/head ~zod %harness] [& /hand-events]]
          [[/activity ~zod %activity] [& /v6]]
      ==
    ==
  ;<  ~  bind:m  (set-scry-gate (scries-left & | ~))
  ;<  *  bind:m  (do-load adapter `!>(old))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((lent (configures caz))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (leases caz))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~))
  ;<  caz=(list card)  bind:m  (configure-ack ~nec)
  ;<  ~  bind:m
    (ex-equal !>((watches caz)) !>(`(list wire)`~[/steward/schedules /steward/dispatch]))
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
  ;<  caz=(list card)  bind:m
    (do-agent /steward/dispatch [~zod %steward] [%watch-ack `~[leaf+"bad-watch-path"]])
  (ex-rejection caz 'steward_automation')
::
::  The paths of the hand's watches on the head's schedule feed.
::
++  schedule-paths
  |=  cards=(list card)
  ^-  (list path)
  %+  murn  cards
  |=  =card
  ^-  (unit path)
  ?.  ?=([%pass [%steward %schedules ~] %agent [@ %harness] %watch *] card)  ~
  =/  [* * * * * =path]  card
  `path
::  The hand takes the schedule feed from /v2 at boot, and again when the
::  head kicks it, as a head reload kicks a watch on /v1.
::
++  test-the-hand-watches-the-v2-schedule-feed-at-boot-and-after-a-kick
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  v2  `(list path)`~[/v2/schedule-events]
  ;<  caz=(list card)  bind:m  (boot `~nec & &)
  ;<  ~  bind:m  (ex-equal !>((schedule-paths caz)) !>(v2))
  ;<  caz=(list card)  bind:m  (do-agent /steward/schedules [~zod %harness] [%kick ~])
  (ex-equal !>((schedule-paths caz)) !>(v2))
::
++  test-the-projection-holds-exactly-the-owners-tlon-schedules
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot `~nec & &)
  ;<  ~  bind:m
    (ex-equal !>((watches caz)) !>(`(list wire)`~[/steward/schedules /steward/dispatch]))
  ;<  caz=(list card)  bind:m  (schedules snapshot)
  =/  projected  (projections caz)
  ?>  ?=([* ~] projected)
  ;<  ~  bind:m
    (ex-equal !>((turn i.projected |=(i=identified-task:v1:sa id.i))) !>(~['0v1']))
  =/  =task:v1:sa  task:(snag 0 i.projected)
  ;<  ~  bind:m  (ex-equal !>(name.task) !>(`'Morning brief'))
  ;<  ~  bind:m  (ex-equal !>(schedule.task) !>(`[%cron `'0 9 * * *' `'UTC' ~]))
  (ex-equal !>(delivery.task) !>(`[`%announce `'tlon' `'~nec' ~ ~]))
::  Steward creates the bot's entry on its first projection, so a new
::  watch projects even when the owner has no schedules.
::
++  test-a-new-schedule-watch-projects-even-an-empty-set
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  caz=(list card)  bind:m  (do-agent /steward/schedules [~zod %harness] [%watch-ack ~])
  (ex-equal !>((projections caz)) !>(~[`(list identified-task:v1:sa)`~]))
::  A run advancing a job's bookkeeping changes the head's snapshot but not
::  the task, so Steward is not poked again.
::
++  test-a-changed-snapshot-reprojects-and-an-unchanged-task-set-sends-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  =/  ran  (~(jab by snapshot) 0v1 |=(j=schedule:c j(remaining `4, next (add next.j ~d1))))
  ;<  caz=(list card)  bind:m  (schedules ran)
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  =/  cancelled  (~(jab by ran) 0v1 |=(j=schedule:c j(state %cancelled)))
  ;<  caz=(list card)  bind:m  (schedules cancelled)
  =/  projected  (projections caz)
  ?>  ?=([[* ~] ~] projected)
  (ex-equal !>(enabled.task.i.i.projected) !>(`|))
::
++  test-no-steward-or-no-owner-means-no-projection-and-no-feed-watch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot `~nec | |)
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~))
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(0))
  ;<  caz=(list card)  bind:m  (boot ~ & |)
  ;<  ~  bind:m  (ex-equal !>((watches caz)) !>(`(list wire)`~))
  (ex-equal !>((lent (projections caz))) !>(0))
::  A Steward that started after the hand holds no lease for it; the hand
::  takes one and fills Steward with the schedules it already has.
::
++  test-a-steward-without-the-lease-gets-the-projection
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  ~  bind:m  (set-scry-gate (scries & |))
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  =/  projected  (projections caz)
  ?>  ?=([* ~] projected)
  (ex-equal !>((lent i.projected)) !>(1))
::
++  test-a-create-with-a-zone-name-sends-the-name-and-projects-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  caz=(list card)  bind:m
    (dispatch 0v9 (create [%cron `'0 9 * * *' `'America/New_York' ~] `'Brief me' `'~nec'))
  =/  sent  (requests caz)
  ?>  ?=([[%add *] ~] sent)
  =/  args  args.i.sent
  ?>  ?=(%o -.args)
  ;<  ~  bind:m  (ex-equal !>(binding.i.sent) !>('owner-dm'))
  ;<  ~  bind:m  (ex-equal !>(actor.i.sent) !>('~nec'))
  ;<  ~  bind:m  (ex-equal !>((~(get by p.args) 'timezone')) !>(`[%s 'America/New_York']))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%& ~])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %created '0v9']]))
  =/  created  (create:schedule i.sent ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] &] ~ now)
  ;<  caz=(list card)  bind:m  (schedules (~(put by snapshot) 0v9 created))
  =/  projected  (projections caz)
  ?>  ?=([* ~] projected)
  =/  =task:v1:sa  task:(snag 1 i.projected)
  ;<  ~  bind:m  (ex-equal !>(name.task) !>(`'Brief'))
  ;<  ~  bind:m  (ex-equal !>(schedule.task) !>(`[%cron `'0 9 * * *' `'America/New_York' ~]))
  ;<  =vase  bind:m  get-save
  (ex-equal !>(zone:(~(got by names.automation:!<(state-14:t vase)) 0v9)) !>(`(unit @t)`~))
::
::  A channel's conversation is shared, whoever opened it. The owner's task
::  there runs in it as the owner.
::
++  test-a-channel-create-runs-in-the-channels-shared-conversation-as-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  room=destination:t  [%channel [%chat ~bus %general] ~]
  =/  s  (saved `~nec)
  =.  s
    %=  s
      identities  (~(put by identities.s) room 'room')
      routes  (~(put by routes.s) 'room' ['room-binding' %ready])
      lanes  (~(put by lanes.s) 'room' [room 0 ~])
    ==
  ;<  *  bind:m  (boot-from s & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  caz=(list card)  bind:m
    (dispatch 0v9 (create [%cron `'0 9 * * *' ~ ~] `'Brief the room' `'chat/~bus/general'))
  =/  sent  (requests caz)
  ?>  ?=([[%add *] ~] sent)
  ;<  ~  bind:m  (ex-equal !>(binding.i.sent) !>('room-binding'))
  (ex-equal !>(actor.i.sent) !>('~nec'))
::
++  test-an-unsupported-create-finalizes-invalid-and-creates-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  ~  bind:m  (refuses (create [%cron `'0 9 * * *' `'Mars/Olympus' ~] `'Brief' ~) %invalid)
  ;<  ~  bind:m  (refuses (create [%every `~m45 ~] `'Brief' ~) %invalid)
  ;<  ~  bind:m  (refuses [%update '0v1' %*(. *task:v1:sa agent-id `'ops')] %invalid)
  ;<  ~  bind:m  (refuses (create [%cron `'0 9 * * *' ~ ~] `'Brief' `'chat/~bus/general') %invalid)
  (refuses (create [%cron `'0 9 * * *' ~ ~] ~ ~) %invalid)
::
::  Each task field the hand cannot honor finalizes invalid and reaches
::  no head request.
::
++  test-each-unsupported-field-finalizes-invalid
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  fields=(list task:v1:sa)
    :~  %*(. *task:v1:sa agent-id `'ops')
        %*(. *task:v1:sa session-target `'main')
        %*(. *task:v1:sa wake-mode `'next-heartbeat')
        %*(. *task:v1:sa schedule `[%cron `'0 9 * * *' ~ `~s30])
        %*(. *task:v1:sa payload `[`'agentTurn' `'Brief' `~['web']])
        %*(. *task:v1:sa delivery `[`%webhook ~ `'https://x.example' ~ ~])
        =/  away  [`%announce `'tlon' `'notes/~bus/plans' ~]
        %*(. *task:v1:sa delivery `[`%announce `'tlon' `'~nec' ~ `away])
        %*(. *task:v1:sa delivery `[`%announce `'tlon' `'~nec' `'default' ~])
    ==
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  |-
  ?~  fields  (pure:m ~)
  ;<  ~  bind:m  (refuses [%update '0v1' i.fields] %invalid)
  $(fields t.fields)
::
++  test-an-edit-of-an-unknown-task-finalizes-not-found
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  ~  bind:m  (refuses [%update '0v77' *task:v1:sa] %not-found)
  ;<  ~  bind:m  (refuses [%delete '0v77'] %not-found)
  (refuses [%delete '0v2'] %not-found)
::  The head has added the job; the hand still owes the pause. A replay
::  two minutes later must use the same hourly anchor and finish disabling it.
++  test-restore-holds-a-disabled-create-and-replays-its-original-add
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  edit  (create [%every `~h1 ~] `'Brief me' ~)
  ?>  ?=(%create -.edit)
  =.  enabled.task.edit  `|
  ;<  *  bind:m  (boot `~nec & &)
  ;<  sent=(list card)  bind:m  (dispatch 0v9 edit)
  =/  actions  (requests sent)
  ?>  ?=([[%add *] ~] actions)
  =/  job  (create:schedule i.actions ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] &] ~ now)
  ;<  =vase  bind:m  get-save
  =/  bak  !<(state-14:t vase)
  =/  held  (schedule:restore job now (~(get by (holds:restore bak)) 0v9))
  ;<  ~  bind:m  (ex-equal !>(state.held) !>(%paused))
  =/  jobs  (my ~[[0v9 held]])
  =/  later  (add now ~m2)
  =/  restored  (hand:restore bak jobs later)
  ;<  *  bind:m  (boot-from restored & &)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now later)))
  ;<  replay=(list card)  bind:m  (dispatch 0v9 edit)
  ;<  ~  bind:m  (ex-equal !>((requests replay)) !>(actions))
  ;<  next=(list card)  bind:m  (head-result 0v9 [%& ~])
  ;<  ~  bind:m  (ex-equal !>((requests next)) !>(`(list action:c)`~[[%pause 0v9]]))
  ;<  done=(list card)  bind:m  (head-result 0v9 [%& ~])
  (ex-equal !>((answers done)) !>(`(list response:v1:sa)`~[[0v9 %created '0v9']]))
::
::  Steward replays unanswered commands to a new subscriber. One already
::  applying is not sent again, and a replay after the answer repeats the
::  same create, which the head answers with the job it already made.
::
++  test-a-replayed-dispatch-does-not-create-a-second-job
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  edit  (create [%cron `'0 9 * * *' ~ ~] `'Brief me' ~)
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Brief me']
    ==
  =/  add=(list action:c)  ~[[%add 0v9 'owner-dm' '~nec' %prompt args]]
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 edit)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(add))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 edit)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  ;<  *  bind:m  (head-result 0v9 [%& ~])
  ;<  caz=(list card)  bind:m  (dispatch 0v9 edit)
  (ex-equal !>((requests caz)) !>(add))
::
++  test-the-switch-pauses-the-job
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 [%update '0v1' %*(. *task:v1:sa enabled `|)])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~[[%pause 0v1]]))
  ;<  saved=vase  bind:m  get-save
  =/  holds  (holds:restore !<(state-14:t saved))
  ;<  ~  bind:m  (ex-equal !>((~(get by holds) 0v1)) !>(`~nec))
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%& ~])
  ;<  saved=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>((holds:restore !<(state-14:t saved))) !>(~))
  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %updated '0v1']]))
::
++  test-restore-holds-deletion-and-an-edit-that-switches-the-task-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  patch  %*(. *task:v1:sa payload `[`'agentTurn' `'Changed' ~], enabled `|)
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  *  bind:m  (dispatch 0v9 [%update '0v1' patch])
  ;<  saved=vase  bind:m  get-save
  =/  held  (my ~[[0v1 ~nec]])
  ;<  ~  bind:m  (ex-equal !>((holds:restore !<(state-14:t saved))) !>(held))
  ;<  *  bind:m  (head-result 0v9 [%| 'Refused'])
  ;<  saved=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>((holds:restore !<(state-14:t saved))) !>(~))
  ;<  *  bind:m  (dispatch 0va [%delete '0v1'])
  ;<  saved=vase  bind:m  get-save
  (ex-equal !>((holds:restore !<(state-14:t saved))) !>(held))
::
++  test-a-head-refusal-finalizes-harness-error
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  *  bind:m  (dispatch 0v9 [%delete '0v1'])
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%| 'Work or delivery is still pending'])
  %+  ex-equal  !>((answers caz))
  !>(`(list response:v1:sa)`~[[0v9 %error %harness-error ~[leaf+"Work or delivery is still pending"]]])
::
++  test-delete-removes-the-task-from-the-next-projection
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 [%delete '0v1'])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~[[%delete 0v1]]))
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%& ~])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %deleted '0v1']]))
  ;<  caz=(list card)  bind:m  (schedules (~(del by snapshot) 0v1))
  (ex-equal !>((projections caz)) !>(~[`(list identified-task:v1:sa)`~]))
::  Gall hands an ack back before a poke queued behind it, so an ack that
::  sent again would poke Steward without end.
::
++  test-a-steward-ack-never-retries-the-poke
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused=sign:agent:gall  [%poke-ack `~[leaf+"refused"]]
  ;<  *  bind:m  (boot `~nec & |)
  ;<  *  bind:m  (schedules snapshot)
  ;<  caz=(list card)  bind:m  (do-agent /steward/project [~zod %steward] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~))
  ;<  caz=(list card)  bind:m  (do-agent /steward/project [~zod %steward] refused)
  ;<  ~  bind:m  (ex-rejection caz 'steward_project')
  ;<  caz=(list card)  bind:m  (do-agent /steward/finalize [~zod %steward] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~))
  ;<  caz=(list card)  bind:m  (do-agent /steward/finalize [~zod %steward] refused)
  ;<  ~  bind:m  (ex-rejection caz 'steward_finalize')
  ;<  caz=(list card)  bind:m  (do-agent /steward/lease [~zod %steward] refused)
  ;<  ~  bind:m  (ex-rejection caz 'steward_lease')
  ;<  caz=(list card)  bind:m  (do-agent /claims [~zod %contacts] refused)
  (ex-rejection caz 'claims')
::  A kicked head watch lost the edit's result. The edit answers an error
::  and ends, so Steward's replay of it is applied rather than ignored.
::
++  test-a-kicked-head-result-fails-the-edit-and-the-replay-applies
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  edit  (create [%cron `'0 9 * * *' ~ ~] `'Brief me' ~)
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  first=(list card)  bind:m  (dispatch 0v9 edit)
  ;<  caz=(list card)  bind:m
    (do-agent /steward/edit/(scot %uv 0v9) [~zod %harness] [%kick ~])
  =/  lost=tang
    ~[leaf+"the head dropped the result; the change may have applied, so check the task"]
  ;<  ~  bind:m
    (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %error %harness-error lost]]))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 edit)
  ;<  ~  bind:m  (ex-equal !>(=(~ (requests caz))) !>(|))
  (ex-equal !>((requests caz)) !>((requests first)))
::  A head fact under another mark is not a result.
::
++  test-a-head-fact-of-another-mark-is-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  *  bind:m  (dispatch 0v9 [%delete '0v1'])
  ;<  caz=(list card)  bind:m
    (do-agent /steward/edit/(scot %uv 0v9) [~zod %harness] [%fact %json !>(~)])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%& ~])
  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %deleted '0v1']]))
::  Messenger's Scheduled Tasks screen, as the client builds its edits:
::  buildTaskCreate, buildTaskUpdate and deliveryFor in
::  packages/app/ui/components/automationTaskDraft.ts, sent unchanged by
::  packages/api/src/client/stewardAutomationApi.ts. A change to what those
::  send belongs here too.
::
++  client-create
  |=  [expr=@t tz=(unit @t) to=(unit @t)]
  ^-  task:v1:sa
  :*  agent-id=~
      name=`'Night summary'
      description=~
      enabled=`&
      schedule=`[%cron `expr tz ~]
      session-target=`'isolated'
      wake-mode=`'now'
      payload=`[`'agentTurn' `'Summarize the night' ~]
      delivery=?~(to ~ `[`%announce `'tlon' to ~ ~])
      created-at=~
      updated-at=~
  ==
::  A create reaches the head as one job in .binding at .timezone, and
::  answers created once the head has it.
::
++  creates
  |=  [id=@uv =task:v1:sa binding=@t timezone=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ?>  ?=([~ %cron [~ @] *] schedule.task)
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s u.expr.u.schedule.task]  ['timezone' %s timezone]
        ['prompt' %s 'Summarize the night']
    ==
  ;<  caz=(list card)  bind:m  (dispatch id [%create task])
  ;<  ~  bind:m
    %+  ex-equal  !>((requests caz))
    !>(`(list action:c)`~[[%add id binding '~nec' %prompt args]])
  ;<  caz=(list card)  bind:m  (head-result id [%& ~])
  %+  ex-equal  !>((answers caz))
  !>(`(list response:v1:sa)`~[[id %created (scot %uv id)]])
::
++  test-each-create-messenger-builds-is-created
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  room=destination:t  [%channel [%chat ~bus %general] ~]
  =/  s  (saved `~nec)
  =.  s
    %=  s
      identities  (~(put by identities.s) room 'room')
      routes  (~(put by routes.s) 'room' ['room-binding' %ready])
      lanes  (~(put by lanes.s) 'room' [room 0 ~])
    ==
  ;<  *  bind:m  (boot-from s & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  ~  bind:m
    (creates 0v9 (client-create '30 7 * * 1,3' ~ `'~nec') 'owner-dm' 'UTC')
  ;<  ~  bind:m
    %:  creates
      0va
      (client-create '30 7 * * *' `'America/Chicago' `'~nec')
      'owner-dm'
      'America/Chicago'
    ==
  ;<  ~  bind:m
    %:  creates
      0vb
      (client-create '0 18 * * 5' `'Asia/Kolkata' `'chat/~bus/general')
      'room-binding'
      'Asia/Kolkata'
    ==
  (creates 0vc (client-create '0 8 * * *' ~ ~) 'owner-dm' 'UTC')
::  Each patch buildTaskUpdate makes of a task the hand projected. The
::  schedule patch copies the projected tz and staggerMs back, and the hand
::  projects no stagger, so it goes back without one.
::
++  test-each-patch-messenger-builds-gets-its-answer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  job  (~(got by snapshot) 0v1)
  ;<  *  bind:m  (boot `~nec & &)
  ;<  caz=(list card)  bind:m  (schedules snapshot)
  =/  projected  (projections caz)
  ?>  ?=([* ~] projected)
  =/  current=task:v1:sa  task:(snag 0 i.projected)
  ?>  ?=([~ %cron *] schedule.current)
  ?>  ?=(^ payload.current)
  ;<  ~  bind:m  (ex-equal !>(stagger.u.schedule.current) !>(`(unit @dr)`~))
  ::  name only
  ;<  caz=(list card)  bind:m
    (dispatch 0v9 [%update '0v1' %*(. *task:v1:sa name `'Renamed')])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  ;<  ~  bind:m
    (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %updated '0v1']]))
  ::  payload, with the task's own kind
  =/  prompt  %*(. *task:v1:sa payload `[kind.u.payload.current `'New prompt' ~])
  ;<  caz=(list card)  bind:m  (dispatch 0va [%update '0v1' prompt])
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'New prompt']  ['runs' %s '5']
    ==
  ;<  ~  bind:m
    (ex-equal !>((requests caz)) !>(`(list action:c)`~[[%edit 0v1 (sham job) args]]))
  ;<  caz=(list card)  bind:m  (head-result 0va [%& ~])
  ;<  ~  bind:m
    (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0va %updated '0v1']]))
  ::  schedule, with the projected tz and stagger copied back
  =/  retimed
    %*  .  *task:v1:sa
      schedule  `[%cron `'30 7 * * 1,3' tz.u.schedule.current stagger.u.schedule.current]
    ==
  ;<  caz=(list card)  bind:m  (dispatch 0vb [%update '0v1' retimed])
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '30 7 * * 1,3']  ['timezone' %s 'UTC']
        ['prompt' %s 'Morning brief']  ['runs' %s '5']
    ==
  ;<  ~  bind:m
    (ex-equal !>((requests caz)) !>(`(list action:c)`~[[%edit 0v1 (sham job) args]]))
  ;<  caz=(list card)  bind:m  (head-result 0vb [%& ~])
  ;<  ~  bind:m
    (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0vb %updated '0v1']]))
  ::  delivery to another conversation
  =/  moved
    %*(. *task:v1:sa delivery `[`%announce `'tlon' `'chat/~bus/general' ~ ~])
  ;<  ~  bind:m  (refuses [%update '0v1' moved] %invalid)
  ::  the pause switch
  ;<  caz=(list card)  bind:m
    (dispatch 0vc [%update '0v1' %*(. *task:v1:sa enabled `|)])
  (ex-equal !>((requests caz)) !>(`(list action:c)`~[[%pause 0v1]]))
::  A Steward create of a task that delivers nowhere, to .to.
::
++  nowhere
  |=  to=(unit @t)
  ^-  edit:v1:sa
  =/  base  (create [%cron `'0 9 * * *' ~ ~] `'Brief me' ~)
  ?>  ?=(%create -.base)
  [%create task.base(delivery `[`%none `'tlon' to ~ ~])]
::  A task that delivers nowhere is made silent in the owner's DM, with or
::  without the owner's ship as its .to, and projects back as nowhere. One
::  that names a channel is refused.
::
++  test-a-task-that-delivers-nowhere-runs-silent-in-the-owners-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Brief me']
        ['deliveryMode' %s 'none']
    ==
  =/  add  |=(id=@uv `(list action:c)`~[[%add id 'owner-dm' '~nec' %prompt args]])
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (nowhere ~))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>((add 0v9)))
  ;<  *  bind:m  (head-result 0v9 [%& ~])
  ;<  caz=(list card)  bind:m  (dispatch 0va (nowhere `'~nec'))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>((add 0va)))
  ;<  *  bind:m  (head-result 0va [%& ~])
  ;<  ~  bind:m  (refuses (nowhere `'chat/~bus/general') %invalid)
  =/  created
    %:  create:schedule
      [%add 0v9 'owner-dm' '~nec' %prompt args]
      ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] &]
      ~  now
    ==
  ;<  caz=(list card)  bind:m  (schedules (~(put by snapshot) 0v9 created))
  =/  projected  (projections caz)
  ?>  ?=([* ~] projected)
  =/  =task:v1:sa  task:(snag 1 i.projected)
  (ex-equal !>(delivery.task) !>(`(unit delivery:v1:sa)``[`%none `'tlon' ~ ~ ~]))
::  A silent task's timing edit, with no delivery or with one that has no
::  mode, keeps it silent and does not name the mode to the head. One that
::  names the other mode is refused.
::
++  test-a-silent-tasks-timing-edits-keep-it-silent-and-its-mode-cannot-change
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  jobs  (~(jab by snapshot) 0v1 |=(j=schedule:c j(delivery %none)))
  =/  retimed  %*(. *task:v1:sa schedule `[%cron `'30 7 * * *' ~ ~])
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '30 7 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Morning brief']  ['runs' %s '5']
    ==
  =/  edit  `(list action:c)`~[[%edit 0v1 (sham (~(got by jobs) 0v1)) args]]
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules jobs)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 [%update '0v1' retimed])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(edit))
  ;<  *  bind:m  (head-result 0v9 [%& ~])
  ;<  caz=(list card)  bind:m
    (dispatch 0va [%update '0v1' retimed(delivery `[~ `'tlon' ~ ~ ~])])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(edit))
  ;<  *  bind:m  (head-result 0va [%& ~])
  (refuses [%update '0v1' retimed(delivery `[`%announce `'tlon' `'~nec' ~ ~])] %invalid)
::
::  The owner with no conversation yet, in his DM or anywhere else.
::
++  unopened
  ^-  state-14:t
  =/  s  (saved `~nec)
  s(identities ~, routes ~, lanes ~)
::
++  owner-dm  `destination:t`[%dm ~nec ~]
++  hosted  `destination:t`[%channel [%chat ~zod %general] ~]
++  sid-of  |=(to=destination:t (identity:continuity to))
++  open-wire  |=(to=destination:t /hand/open/(scot %uv (sham [(sid-of to) 0])))
::
++  head-acts
  |=  caz=(list card)
  ^-  (list action:h)
  %+  murn  caz
  |=  =card
  ^-  (unit action:h)
  ?.  ?=([%pass [%route *] %agent [@ %harness] %poke %harness-action-1 *] card)  ~
  =/  [* * * * * * data=vase]  card
  `!<(action:h data)
::
++  hand-acts
  |=  caz=(list card)
  ^-  (list action:hh)
  %+  murn  caz
  |=  =card
  ^-  (unit action:hh)
  ?.  ?=([%pass * %agent [@ %harness] %poke %harness-hand *] card)  ~
  =/  [* * * * * * data=vase]  card
  `act:!<(request:hh data)
::
++  brief
  |=  to=@t
  (create [%cron `'0 9 * * *' ~ ~] `'Brief me' `to)
::
++  brief-add
  |=  [id=@uv to=destination:t]
  ^-  action:c
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Brief me']
    ==
  [%add id (binding:continuity (sid-of to) 0) '~nec' %prompt args]
::  The head sets the conversation up and binds it, as each answer arrives.
::
++  route-ack
  |=  to=destination:t
  (do-agent /route/(sid-of to)/'0'/create [~zod %harness] [%poke-ack ~])
::
++  open-result
  |=  [to=destination:t result=(each json @t)]
  (do-agent (open-wire to) [~zod %harness] [%fact %noun !>(result)])
::
++  error-answer
  |=  [id=@uv message=tape]
  ^-  response:v1:sa
  [id %error %harness-error ~[leaf+message]]
::
++  test-a-create-for-an-unopened-dm-opens-it-then-creates-in-its-binding
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sid  (sid-of owner-dm)
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  *  bind:m  (schedules snapshot)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (brief '~nec'))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  =/  created  (head-acts caz)
  ?>  ?=([[%new-with-suffix *] ~] created)
  ;<  ~  bind:m  (ex-equal !>(sid.i.created) !>(sid))
  ;<  caz=(list card)  bind:m  (route-ack owner-dm)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((hand-acts caz))
    !>  ^-  (list action:hh)
    ~[[%bind (binding:continuity sid 0) ['tlon' 'dm/~nec' sid ~['~nec'] &]]]
  ;<  caz=(list card)  bind:m  (open-result owner-dm [%& ~])
  ;<  ~  bind:m
    (ex-equal !>((requests caz)) !>(`(list action:c)`~[(brief-add 0v9 owner-dm)]))
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%& ~])
  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %created '0v9']]))
::  A channel the bot cannot post in, or whose replies are off where
::  neither the bot nor an owner hosts it and owner-listen is not on there,
::  is not opened; the create says why.
::
++  test-a-create-for-a-channel-the-bot-cannot-post-in-is-invalid-and-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  closed  unopened
  =.  channels.policy.closed  (my ~[[[%chat ~bus %general] [%off |]]])
  =/  refused
    |=  [to=@t message=tape]
    =/  m  (mare ,~)
    ^-  form:m
    ;<  caz=(list card)  bind:m  (dispatch 0v9 (brief to))
    ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~))
    ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
    %+  ex-equal  !>((answers caz))
    !>(`(list response:v1:sa)`~[[0v9 %error %invalid ~[leaf+message]]])
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  ~  bind:m
    %+  refused  'chat/~bus/general'
    "the bot cannot post in chat/~bus/general; add it to the channel with permission to write"
  ;<  =vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>(identities:!<(state-14:t vase)) !>(~))
  ;<  *  bind:m  (boot-from closed & &)
  %+  refused  'chat/~bus/general'
  "the bot's replies are off in chat/~bus/general; turn them on in its Tlon settings"
::  An %off channel the bot hosts still answers the owner, a schedule's run
::  included, so a create there opens it as in any other channel.
::
++  test-a-create-for-an-off-channel-the-bot-hosts-opens-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  off  unopened
  =.  channels.policy.off  (my ~[[[%chat ~zod %general] [%off |]]])
  ;<  *  bind:m  (boot-from off & &)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (brief 'chat/~zod/general'))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  =/  created  (head-acts caz)
  ?>  ?=([[%new-with-suffix *] ~] created)
  (ex-equal !>(sid.i.created) !>((sid-of hosted)))
::  An %off channel another ship hosts answers the owner, a schedule's run
::  included, while owner-listen is on there, so a create there opens it.
::
++  test-a-create-for-an-off-channel-the-owner-hears-opens-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  off  unopened
  =.  channels.policy.off  (my ~[[[%chat ~bus %general] [%off |]]])
  =.  heard.policy.off  (my ~[[[%chat ~bus %general] &]])
  ;<  *  bind:m  (boot-from off & &)
  ;<  ~  bind:m  (set-scry-gate (member-of ~2026.1.1 `[| ~]))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (brief 'chat/~bus/general'))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  =/  created  (head-acts caz)
  ?>  ?=([[%new-with-suffix *] ~] created)
  (ex-equal !>(sid.i.created) !>((sid-of [%channel [%chat ~bus %general] ~])))
::
::  ~zod holds a seat, joined at .joined, in ~bus's group with
::  chat/~bus/general, whose writers are empty; .write is what groups'
::  can-write scry answers for the bot there.
::
++  member-of
  |=  [joined=@da write=(unit [admin=? roles=(set @tas)])]
  =/  base  (scries & &)
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)
    =/  group=group:v9:g  *group:v9:g
    =.  seats.group  (my ~[[~zod [~ joined]]])
    =.  channels.group  (my ~[[[%chat ~bus %general] *channel:v9:g]])
    `!>(`groups:v9:g`(my ~[[[~bus %club] group]]))
  ?:  ?=([%gu @ %channels @ %v0 %chat %'~bus' %general ~] path)  `!>(&)
  ?:  ?=([%gx @ %channels @ %chat %'~bus' %general %perm %channel-perm ~] path)
    `!>(`perm:v9:d`[~ [~bus %club]])
  ?:  ?=  $:  %gx  @  %groups  @  %v2  %groups  %'~bus'  %club
              %channels  %chat  %'~bus'  %general  %can-write  %'~zod'  %noun  ~
          ==
      path
    `!>(write)
  (base path)
::  The bot posts where groups says it may write. A ban keeps its seat, but
::  groups answers nothing for a banned ship, so it cannot post there.
::
++  test-a-channel-the-bot-is-banned-from-is-invalid-and-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused
    "the bot cannot post in chat/~bus/general; add it to the channel with permission to write"
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  ~  bind:m  (set-scry-gate (member-of ~2026.1.1 ~))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (brief 'chat/~bus/general'))
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((answers caz))
    !>(`(list response:v1:sa)`~[[0v9 %error %invalid ~[leaf+refused]]])
  ::  a seat not yet joined
  ;<  ~  bind:m  (set-scry-gate (member-of `@da`0 `[& ~]))
  ;<  caz=(list card)  bind:m  (dispatch 0va (brief 'chat/~bus/general'))
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((answers caz))
    !>(`(list response:v1:sa)`~[[0va %error %invalid ~[leaf+refused]]])
  ;<  ~  bind:m  (set-scry-gate (member-of ~2026.1.1 `[| ~]))
  ;<  caz=(list card)  bind:m  (dispatch 0vb (brief 'chat/~bus/general'))
  =/  created  (head-acts caz)
  ?>  ?=([[%new-with-suffix *] ~] created)
  (ex-equal !>(sid.i.created) !>((sid-of [%channel [%chat ~bus %general] ~])))
::
::  %channels has no copy of a channel the bot has not joined, and reading
::  its permissions would crash the event, as the fixture's read does.
::
++  test-a-channel-the-bot-has-not-joined-is-invalid-without-reading-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused
    "the bot cannot post in chat/~bus/general; add it to the channel with permission to write"
  =/  member  (member-of ~2026.1.1 `[& ~])
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %channels @ %v0 %chat %'~bus' %general ~] path)  `!>(|)
    ?:  ?=([%gx @ %channels @ %chat %'~bus' %general %perm %channel-perm ~] path)
      ~|(%channel-permissions-read !!)
    (member path)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (brief 'chat/~bus/general'))
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~))
  %+  ex-equal  !>((answers caz))
  !>(`(list response:v1:sa)`~[[0v9 %error %invalid ~[leaf+refused]]])
::
++  test-a-failed-open-answers-the-waiting-create
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  *  bind:m  (dispatch 0v9 (brief 'chat/~zod/general'))
  ;<  *  bind:m  (route-ack hosted)
  ;<  caz=(list card)  bind:m  (open-result hosted [%| 'Binding capacity reached'])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  %+  ex-equal  !>((answers caz))
  !>(`(list response:v1:sa)`~[(error-answer 0v9 "Binding capacity reached")])
::  A route the head refuses to set up answers the create too.
::
++  test-a-refused-conversation-setup-answers-the-waiting-create
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  *  bind:m  (dispatch 0v9 (brief '~nec'))
  ;<  caz=(list card)  bind:m
    %^  do-agent  /route/(sid-of owner-dm)/'0'/create  [~zod %harness]
    [%poke-ack `~[leaf+"refused"]]
  %+  ex-equal  !>((answers caz))
  !>  ^-  (list response:v1:sa)
  ~[(error-answer 0v9 "Conversation authorization setup failed; inspect the ship log.")]
::
++  test-two-creates-for-one-new-conversation-open-it-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  first=(list card)  bind:m  (dispatch 0v9 (brief '~nec'))
  ;<  second=(list card)  bind:m  (dispatch 0va (brief '~nec'))
  ;<  ~  bind:m  (ex-equal !>((lent (head-acts first))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((head-acts second)) !>(`(list action:h)`~))
  ;<  caz=(list card)  bind:m  (route-ack owner-dm)
  ;<  ~  bind:m  (ex-equal !>((lent (hand-acts caz))) !>(1))
  ;<  caz=(list card)  bind:m  (open-result owner-dm [%& ~])
  %+  ex-equal  !>((silt (requests caz)))
  !>((silt ~[(brief-add 0v9 owner-dm) (brief-add 0va owner-dm)]))
::  Steward replays an unanswered command to a new subscriber.
::
++  test-a-pending-steward-create-reaches-the-moon-only-after-restore
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sponsor=@p  ~sampel-palnet
  =/  moon=@p  (add sponsor (bex 32))
  =/  pending=dispatch:v1:sa  [0v9 (brief (scot %p sponsor))]
  =/  reads
    |=  running=?
    |=  p=path
    ^-  (unit vase)
    ?:  ?=([%j *] p)  `!>(sponsor)
    ?:  ?=([%gx @ %harness @ %restore @ %noun ~] p)  `!>(&)
    ((scries running &) p)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our moon, src moon)))
  ;<  *  bind:m  (do-init %harness-tlon adapter)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now now)))
  ;<  ~  bind:m  (set-scry-gate (reads |))
  ;<  first=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((watches first)) !>(`(list wire)`~))
  ;<  saved=vase  bind:m  get-save
  =/  live  !<(state-14:t saved)
  ;<  ~  bind:m  (ex-equal !>(owner.policy.live) !>(`sponsor))
  =/  data  *$>(%live egg:gall)
  =.  data  data(p.beak moon, +.old-state !>(live))
  ;<  *  bind:m  (do-poke %egg-any !>(`egg-any:gall`[%20 data]))
  ;<  cg=cage  bind:m  (got-peek /x/restore)
  =/  ticket  (need !<((unit @uv) q.cg))
  ;<  *  bind:m  (do-poke %harness-restore !>([ticket *schedules:c]))
  ;<  booted=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((watches booted)) !>(`(list wire)`~))
  ::  Steward resumes with a live gateway lease and replays on subscription.
  ;<  ~  bind:m  (set-scry-gate (reads &))
  ;<  resumed=(list card)  bind:m  (do-agent /steward/gateway [moon %steward] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((lent (configures resumed))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((watches resumed)) !>(`(list wire)`~))
  ;<  ~  bind:m  (ex-equal !>((lent (projections resumed))) !>(0))
  =/  confirm  /steward/configure/(scot %p sponsor)
  ;<  ready=(list card)  bind:m  (do-agent confirm [moon %steward] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>((watches ready)) !>(`(list wire)`~[/steward/schedules /steward/dispatch]))
  ;<  *  bind:m  (do-agent /steward/dispatch [moon %steward] [%watch-ack ~])
  ;<  caz=(list card)  bind:m
    (do-agent /steward/dispatch [moon %steward] [%fact %steward-automation-dispatch-1 !>(pending)])
  =/  created  (head-acts caz)
  ?>  ?=([[%new-with-suffix *] ~] created)
  (ex-equal !>(sid.i.created) !>((sid-of [%dm sponsor ~])))
::
++  test-a-replayed-create-while-opening-is-not-started-twice
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  *  bind:m  (dispatch 0v9 (brief '~nec'))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (brief '~nec'))
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~))
  ;<  *  bind:m  (route-ack owner-dm)
  ;<  caz=(list card)  bind:m  (open-result owner-dm [%& ~])
  (ex-equal !>((requests caz)) !>(`(list action:c)`~[(brief-add 0v9 owner-dm)]))
::  A kick lost the open's answer. The create goes on, and the head's own
::  answer to it is the edit's answer.
::
++  test-a-kicked-open-still-answers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  *  bind:m  (dispatch 0v9 (brief '~nec'))
  ;<  *  bind:m  (route-ack owner-dm)
  ;<  caz=(list card)  bind:m  (do-agent (open-wire owner-dm) [~zod %harness] [%kick ~])
  ;<  ~  bind:m
    (ex-equal !>((requests caz)) !>(`(list action:c)`~[(brief-add 0v9 owner-dm)]))
  ;<  caz=(list card)  bind:m
    (head-result 0v9 [%| 'An enabled source hand binding is required'])
  %+  ex-equal  !>((answers caz))
  !>  ^-  (list response:v1:sa)
  ~[(error-answer 0v9 "An enabled source hand binding is required")]
::  The command came from an owner the bot no longer has.
::
++  test-an-owner-change-while-opening-refuses-the-create
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  *  bind:m  (dispatch 0v9 (brief 'chat/~zod/general'))
  ;<  caz=(list card)  bind:m  (set-owner ~bus)
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  ;<  *  bind:m  (route-ack hosted)
  ;<  caz=(list card)  bind:m  (open-result hosted [%& ~])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  %+  ex-equal  !>((answers caz))
  !>  ^-  (list response:v1:sa)
  ~[(error-answer 0v9 "the bot's owner changed; send the change again")]
::  A change to the bot's settings that withdraws the conversation being
::  opened answers the create.
::
++  test-a-settings-change-that-withdraws-an-opening-conversation-refuses-the-create
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  *  bind:m  (dispatch 0v9 (brief '~nec'))
  ;<  caz=(list card)  bind:m  (set-owner ~bus)
  %+  ex-equal  !>((answers caz))
  !>  ^-  (list response:v1:sa)
  :~  %+  error-answer  0v9
      "the bot's settings for this conversation changed; send the change again"
  ==
::  Messenger offers any channel the bot can write in, conversation or not.
::
++  test-a-messenger-create-into-a-channel-with-no-conversation-opens-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =task:v1:sa  (client-create '0 18 * * 5' ~ `'chat/~zod/general')
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 18 * * 5']  ['timezone' %s 'UTC']
        ['prompt' %s 'Summarize the night']
    ==
  =/  sid  (sid-of hosted)
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  caz=(list card)  bind:m  (dispatch 0v9 [%create task])
  ;<  ~  bind:m  (ex-equal !>((lent (head-acts caz))) !>(1))
  ;<  caz=(list card)  bind:m  (route-ack hosted)
  ;<  ~  bind:m
    %+  ex-equal  !>((hand-acts caz))
    !>  ^-  (list action:hh)
    ~[[%bind (binding:continuity sid 0) ['tlon' 'chat/~zod/general' sid ~['*'] &]]]
  ;<  caz=(list card)  bind:m  (open-result hosted [%& ~])
  ;<  ~  bind:m
    %+  ex-equal  !>((requests caz))
    !>(`(list action:c)`~[[%add 0v9 (binding:continuity sid 0) '~nec' %prompt args]])
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%& ~])
  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %created '0v9']]))
::  The importer sets a schedule up in a thread: chat/~zod/general's under
::  the post sent at .sent, or the owner's DM's under a message sent then,
::  which %chat stored at .stored.
::
++  sent  ~2026.11.20..10.00.00
++  stored  ~2026.11.20..10.00.07
++  room-thread  `destination:t`[%channel [%chat ~zod %general] `sent]
++  dm-thread  |=(author=@p `destination:t`[%dm ~nec `[author sent]])
++  live-post
  ^-  (may:v9:d post:v9:d)
  =/  post=post:v9:d  *post:v9:d
  [%& post(id sent, author ~nec)]
++  deleted-post
  ^-  (may:v9:d post:v9:d)
  [%| [sent ~nec 1 now]]
::  Native reads of a thread's first message: .post is the row %channels
::  holds at .sent in chat/~zod/general, if any, and .writ the durable id
::  of the message %chat holds with ~nec, if any, and whether it is live.
::  %chat stored that one at .stored, so a page of the DM read by .sent finds
::  nothing. The page around a message is served as %chat serves it, one
::  entry at its stored time; reading it for an id %chat lacks fails the
::  test, since %chat answers that under another mark.
::
++  first-messages
  |=  [post=(unit (may:v9:d post:v9:d)) writ=(unit [id=[@p @da] live=?])]
  =/  base  (scries & &)
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?:  ?=([%gu @ %channels @ %v4 %chat %'~zod' %general ~] path)  `!>(&)
  ?:  ?=  [%gx @ %channels @ %v4 %chat %'~zod' %general %posts %older @ %'1' %outline %channel-posts-4 ~]
      path
    =/  rows=(list [@da (may:v9:d post:v9:d)])
      ?.  &(?=(^ post) =(+(sent) (slav %ud (snag 10 parts))))  ~
      ~[[sent u.post]]
    `!>(`paged-posts:v9:d`[(gas:on-posts:v9:d ~ rows) ~ ~ 0 0])
  ?:  ?=([%gu @ %chat @ %dm %'~nec' ~] path)  `!>(&)
  =/  asked  |.([(slav %p (snag 9 parts)) `@da`(slav %ud (snag 10 parts))])
  ?:  ?=([%gu @ %chat @ %dm %'~nec' %writs %writ %id @ @ ~] path)
    `!>(&(?=(^ writ) =(id.u.writ (asked))))
  ?:  ?=  [%gx @ %chat @ %v4 %dm %'~nec' %writs %around @ @ %'0' %light %chat-paged-writs-4 ~]
      path
    ?.  &(?=(^ writ) =(id.u.writ (asked)))  ~|(%around-read-for-an-unknown-id !!)
    =/  message=writ:v7:cv  *writ:v7:cv
    =/  row=[@da (may:v7:cv writ:v7:cv)]
      ?.  live.u.writ  [stored %| [id.u.writ 1 stored -.id.u.writ now]]
      [stored %& message(id id.u.writ, author -.id.u.writ)]
    =/  page=paged-writs:v7:cv  *paged-writs:v7:cv
    `!>(page(writs (gas:on:writs:v7:cv ~ ~[row])))
  ?:  ?=([%gx @ %chat @ %v4 %dm %'~nec' %writs *] path)  `!>(*paged-writs:v7:cv)
  (base path)
::
++  replies
  |=  cards=(list card)
  ^-  (list json)
  %+  murn  cards
  |=  =card
  ^-  (unit json)
  ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
  =/  [* * * * * * data=vase]  card
  =/  action  !<(action:v1:ac data)
  ?>  ?=(%send -.action)
  (de:json:html payload.action)
::  The owner with no conversation yet, the head connected, as the
::  importer finds it, and .native answering the reads.
::
++  importing
  |=  native=$-(path (unit vase))
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from unopened & &)
  ;<  ~  bind:m  (set-scry-gate native)
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/head ~zod %harness] [& /hand-events]))
::  The importer's harness/tlon/schedule-destination request and the
::  result it is answered with
::
++  destination-request
  |=  [address=@t open=?]
  =/  m  (mare ,[answer=json caz=(list card)])
  ^-  form:m
  ;<  [frame=(map @t json) caz=(list card)]  bind:m  (destination-frame address open)
  (pure:m (~(got by frame) 'result') caz)
++  destination-frame
  |=  [address=@t open=?]
  =/  m  (mare ,[frame=(map @t json) caz=(list card)])
  ^-  form:m
  =/  params=json
    %-  pairs:enjs:format
    :~  ['owner' %s '~nec']  ['address' %s address]  ['open' %b open]
    ==
  ;<  caz=(list card)  bind:m
    %+  do-poke  %noun
    !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/schedule-destination' `params])
  =/  frames  (replies caz)
  ?>  ?=([[%o *] ~] frames)
  (pure:m p.i.frames caz)
::
++  bound
  |=  to=destination:t
  ^-  json
  %-  pairs:enjs:format
  :~  ['binding' %s (binding:continuity (sid-of to) 0)]
      ['ready' %b |]
  ==
++  orphan
  |=  where=@t
  ^-  json
  %-  pairs:enjs:format
  :~  :-  'refuse'
      [%s (rap 3 'the first message of that thread is not in ' where '; it may have been deleted' ~)]
  ==
::  Nothing was opened: no session, route, binding or conversation.
::
++  ex-unopened
  |=  caz=(list card)
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~))
  ;<  ~  bind:m  (ex-equal !>((hand-acts caz)) !>(`(list action:hh)`~))
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(identities.s) !>(~))
  ;<  ~  bind:m  (ex-equal !>(lanes.s) !>(~))
  (ex-equal !>(routes.s) !>(~))
::
++  test-a-channel-thread-under-a-live-post-is-checked-without-opening-then-opened
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  address  (address:p room-thread)
  =/  sid  (sid-of room-thread)
  ;<  ~  bind:m  (importing (first-messages `live-post ~))
  ;<  [answer=json caz=(list card)]  bind:m  (destination-request address |)
  ;<  ~  bind:m  (ex-equal !>(answer) !>((bound room-thread)))
  ;<  ~  bind:m  (ex-unopened caz)
  ;<  [answer=json caz=(list card)]  bind:m  (destination-request address &)
  ;<  ~  bind:m  (ex-equal !>(answer) !>((bound room-thread)))
  =/  created  (head-acts caz)
  ?>  ?=([[%new-with-suffix *] ~] created)
  ;<  ~  bind:m  (ex-equal !>(sid.i.created) !>(sid))
  ;<  caz=(list card)  bind:m  (route-ack room-thread)
  %+  ex-equal  !>((hand-acts caz))
  !>  ^-  (list action:hh)
  ~[[%bind (binding:continuity sid 0) ['tlon' address sid ~['*'] &]]]
::
++  test-a-channel-thread-whose-first-post-is-gone-is-refused-and-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused
    |=  [post=(unit (may:v9:d post:v9:d)) open=?]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  ~  bind:n  (importing (first-messages post ~))
    ;<  [answer=json caz=(list card)]  bind:n
      (destination-request (address:p room-thread) open)
    ;<  ~  bind:n  (ex-equal !>(answer) !>((orphan 'chat/~zod/general')))
    (ex-unopened caz)
  ;<  ~  bind:m  (refused ~ |)
  ;<  ~  bind:m  (refused ~ &)
  ;<  ~  bind:m  (refused `deleted-post |)
  (refused `deleted-post &)
::  %chat stores a DM message at its own time, which is not the time in its
::  durable id, so the first message is found by that id. The owner or the
::  bot may have written it.
::
++  test-a-dm-thread-is-found-by-its-first-messages-durable-id
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  accepted
    |=  author=@p
    =/  n  (mare ,~)
    ^-  form:n
    ;<  ~  bind:n  (importing (first-messages ~ `[[author sent] &]))
    ;<  [answer=json caz=(list card)]  bind:n
      (destination-request (address:p (dm-thread author)) |)
    ;<  ~  bind:n  (ex-equal !>(answer) !>((bound (dm-thread author))))
    (ex-unopened caz)
  ;<  ~  bind:m  (accepted ~nec)
  (accepted ~zod)
::
++  test-a-dm-thread-whose-first-message-is-missing-is-refused-and-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused
    |=  open=?
    =/  n  (mare ,~)
    ^-  form:n
    ;<  ~  bind:n  (importing (first-messages ~ `[[~nec stored] &]))
    ;<  [answer=json caz=(list card)]  bind:n
      (destination-request (address:p (dm-thread ~nec)) open)
    ;<  ~  bind:n  (ex-equal !>(answer) !>((orphan 'the DM with ~nec')))
    (ex-unopened caz)
  ;<  ~  bind:m  (refused |)
  (refused &)
::  %chat keeps a deleted DM message under its id, as a tombstone.
::
++  test-a-dm-thread-whose-first-message-was-deleted-is-refused-and-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused
    |=  open=?
    =/  n  (mare ,~)
    ^-  form:n
    ;<  ~  bind:n  (importing (first-messages ~ `[[~nec sent] |]))
    ;<  [answer=json caz=(list card)]  bind:n
      (destination-request (address:p (dm-thread ~nec)) open)
    ;<  ~  bind:n  (ex-equal !>(answer) !>((orphan 'the DM with ~nec')))
    (ex-unopened caz)
  ;<  ~  bind:m  (refused |)
  (refused &)
::  A date +slaw parses but cannot convert is no address, not a crash.
::
++  test-a-thread-date-with-too-many-fraction-chunks-is-no-address
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  error
    %-  pairs:enjs:format
    :~  ['code' %n '-32602']
        ['message' %s 'Expected a DM, channel or notes address']
    ==
  ;<  ~  bind:m  (importing (first-messages ~ ~))
  =/  date  '~2026.01.05..00.00.00..0001.0002.0003.0004.0005'
  ;<  [frame=(map @t json) caz=(list card)]  bind:m
    (destination-frame (rap 3 'dm/~nec/~nec/' date ~) &)
  ;<  ~  bind:m  (ex-equal !>((~(get by frame) 'error')) !>(`error))
  ;<  ~  bind:m  (ex-unopened caz)
  ;<  [frame=(map @t json) caz=(list card)]  bind:m
    (destination-frame (rap 3 'chat/~zod/general/' date ~) &)
  ;<  ~  bind:m  (ex-equal !>((~(get by frame) 'error')) !>(`error))
  (ex-unopened caz)
::
++  test-a-top-level-destination-needs-no-first-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (importing (first-messages ~ ~))
  ;<  [answer=json caz=(list card)]  bind:m  (destination-request 'chat/~zod/general' |)
  ;<  ~  bind:m  (ex-equal !>(answer) !>((bound hosted)))
  ;<  [answer=json caz=(list card)]  bind:m  (destination-request 'dm/~nec' |)
  (ex-equal !>(answer) !>((bound owner-dm)))
::  A schedule's run in a thread opened for it, as far as this agent's rig
::  reaches. The hand's own arms open the thread from no conversation and
::  publish the run. The head is a separate agent, so its Gall arms are stood
::  in for by the library calls they make, in their order: the binding the
::  open emitted is bound, +create:schedule makes the job on it, the run's
::  own binding is bound, and the run is +advance:schedule then %notify. A
::  reminder is used, since a prompt's run needs a model turn. The binding
::  and the address come from the open; nothing is constant but the time.
::
++  run-in-thread
  |=  [to=destination:t native=$-(path (unit vase))]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (importing native)
  ;<  *  bind:m  (destination-request (address:p to) &)
  ;<  caz=(list card)  bind:m  (route-ack to)
  =/  bound  (hand-acts caz)
  ?>  ?=([[%bind *] ~] bound)
  =/  id  id.i.bound
  =/  config  config.i.bound
  ;<  *  bind:m  (open-result to [%& ~])
  =/  applied
    |=  [db=state:hh act=action:hh]
    ^-  state:hh
    =/  res  (apply:hd db act now)
    ?>  ?=(%& -.res)
    db.p.res
  =/  args=json
    (pairs:enjs:format ~[['at' %s '2026-11-24T09:00:00Z'] ['text' %s 'Stand up']])
  =/  job  (create:schedule [%add 0v9 id '~nec' %reminder args] config ~ now)
  =/  db  (applied *state:hh [%bind id config])
  =.  db
    (applied db [%bind run-sid.job [hand.job destination.job run-sid.job ~[actor.job] &]])
  =/  event  (event:calendar 0v9 next.job)
  =/  input  (input-id:hd run-sid.job event)
  =.  job  (advance:schedule job input now)
  =.  db  (applied db [%notify run-sid.job event actor.job prompt.job])
  ;<  ~  bind:m  (set-scry-gate (head-gate db job native))
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/publications ~zod %channels] [& /v3])))
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(~)])
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim (hand-acts caz) |=(a=action:hh ?=(%claim -.a))))
    !>(`(list action:hh)`~[[%claim 'tlon' input 'harness-tlon']])
  =/  claim  (apply:hd db [%claim 'tlon' input 'harness-tlon'] now)
  ?>  ?=(%& -.claim)
  ;<  ~  bind:m  (set-scry-gate (head-gate db.p.claim job native))
  =/  =wire  /hand/claim/(scot %uv input)
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/tlon-claim])))
  (do-agent wire [~zod %harness] [%fact %noun !>(`(each json @t)`[%& result.p.claim])])
::  The head's ledger and its schedule, as the hand reads them
::
++  head-gate
  |=  [db=state:hh job=schedule:c native=$-(path (unit vase))]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(db)
  ?:  ?=([%gx @ %harness @ %hand-index %noun ~] path)  `!>((reindex:hd db))
  ?:  ?=([%gx @ %harness @ %cron-session @ %noun ~] path)
    `!>(`(unit schedule:c)`?:(=(run-sid.job (snag 5 `(list @ta)`path)) `job ~))
  ?:  ?=([%gx @ %harness @ %cron-authority @ %noun ~] path)  `!>(&)
  ?:  ?=([%gx @ %harness @ %work-card @ %noun ~] path)  `!>(`(unit @t)`~)
  (native path)
::  The pokes the hand sent to .dude with .mark, as nouns
::
++  pokes
  |=  [caz=(list card) dude=@tas mark=@tas]
  ^-  (list *)
  %+  murn  caz
  |=  =card
  ^-  (unit *)
  ?.  ?=([%pass [%publish *] %agent [@ @] %poke @ *] card)  ~
  =/  [* * * [* to=@tas] * =cage]  card
  ?.  &(=(dude to) =(mark p.cage))  ~
  `q.q.cage
::
++  test-a-reminder-in-a-channel-thread-opened-for-it-replies-under-its-post
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (run-in-thread room-thread (first-messages `live-post ~))
  =/  posts  (pokes caz %channels %channel-action-2)
  ?>  ?=([[%channel * %post %reply @ *] ~] posts)
  %+  ex-equal  !>(`[* *]`[+<.i.posts -.+>+>.i.posts])
  !>(`[* *]`[[%chat ~zod %general] sent])
::
++  test-a-reminder-in-a-dm-thread-opened-for-it-replies-under-its-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  to  (dm-thread ~zod)
  ;<  caz=(list card)  bind:m  (run-in-thread to (first-messages ~ `[[~zod sent] &]))
  =/  dms  (pokes caz %chat %chat-dm-action-2)
  ?>  ?=([[@ [@ @] %reply *] ~] dms)
  %+  ex-equal  !>(`[* * *]`[-.i.dms +<.i.dms +>-.i.dms])
  !>(`[* * *]`[~nec [~zod sent] %reply])
++  test-creating-a-task-for-an-unheld-notes-notebook-is-refused-without-crashing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (schedules snapshot)
  =/  missing  [%create (client-create '0 9 * * *' ~ `'notes/~bus/missing')]
  ;<  caz=(list card)  bind:m  (dispatch 0v9 missing)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  %+  ex-equal  !>((answers caz))
  !>  ^-  (list response:v1:sa)
      ~[[0v9 %error %invalid ~[leaf+"the bot cannot write in notes/~bus/missing; add it to the notebook as an editor"]]]
::
::  Tasks Steward made before the hand sent zone names: the head holds 0v1
::  at Chicago's November offset and 0v5 at an offset Chicago never has.
::
++  held
  |=  [id=@uv tz=@t]
  ^-  schedule:c
  =/  source=binding:hh  ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] &]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s tz]
        ['prompt' %s 'Morning brief']  ['runs' %s '5']
    ==
  (create:schedule [%add id 'owner-dm' '~nec' %prompt args] source ~ now)
::
++  zoned
  ^-  state-14:t
  =/  s  (saved `~nec)
  =.  schedules.automation.s  (my ~[[0v1 (held 0v1 '-06:00')] [0v5 (held 0v5 '-07:00')]])
  =.  names.automation.s
    (my ~[[0v1 [`'America/Chicago' ~ `'Brief' ~ ~]] [0v5 [`'America/Chicago' ~ ~ ~ ~]]])
  s
::  The snapshot once the head holds 0v1 at the zone's name.
::
++  moved-snapshot
  ^-  (map @uv schedule:c)
  =/  jobs  schedules.automation:zoned
  (~(jab by jobs) 0v1 |=(j=schedule:c j(timezone 'America/Chicago')))
::  The head edits the hand sends to move tasks, by job id.
::
++  moves
  |=  cards=(list card)
  ^-  (list [id=@uv =action:c])
  %+  murn  cards
  |=  =card
  ^-  (unit [id=@uv =action:c])
  ?.  ?=([%pass [%steward %rezone @ ~] %agent [@ %harness] %poke %harness-cron *] card)  ~
  =/  [* =wire * * * * data=vase]  card
  `[(slav %uv (rear wire)) act:!<(request:c data)]
::  The hand's moves on their wires, in the order it sends them.
::
++  move-steps
  |=  cards=(list card)
  ^-  (list [wire @tas])
  %+  murn  cards
  |=  =card
  ^-  (unit [wire @tas])
  ?.  ?=([%pass [%steward %rezone @ ~] %agent [@ %harness] *] card)  ~
  =/  [* =wire *]  card
  ?:  ?=([%pass * %agent * %watch *] card)  `[wire %watch]
  ?:  ?=([%pass * %agent * %poke *] card)  `[wire %poke]
  ?:  ?=([%pass * %agent * %leave *] card)  `[wire %leave]
  ~
::  Gall holds the move's watch, as it does once the head takes it.
::
++  watching-move
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/steward/rezone/0v1 ~zod %harness] [& /crons/rezone-0v1]))
::
++  move-result
  |=  =sign:agent:gall
  (do-agent /steward/rezone/0v1 [~zod %harness] sign)
::
++  succeeded  `sign:agent:gall`[%fact %noun !>(`(each json @t)`[%& ~])]
++  refused-move
  `sign:agent:gall`[%fact %noun !>(`(each json @t)`[%| 'Schedule changed; list schedules again before editing'])]
::  The zone the hand remembers for 0v1, and the tz Messenger is shown.
::
++  zone-shown
  =/  m  (mare ,[kept=(unit @t) shown=(unit @t)])
  ^-  form:m
  ;<  =vase  bind:m  get-save
  =/  saved  !<(state-14:t vase)
  =/  tasks  (project:automation schedules.automation.saved names.automation.saved ~nec)
  =/  task  (snag 0 (skim tasks |=(i=identified-task:v1:sa =('0v1' id.i))))
  ?>  ?=([~ %cron *] schedule.task.task)
  (pure:m [zone:(~(got by names.automation.saved) 0v1) tz.u.schedule.task.task])
::
::  An acknowledged /head watch for the next event. Booting watches the
::  head again, and the acknowledgement it replaces is still in the bowl
::  while that event builds its cards.
::
++  head-acked
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/head ~zod %harness] [& /hand-events]))
::
++  reload
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  head-acked
  ;<  =vase  bind:m  get-save
  ;<  *  bind:m  (do-load adapter `vase)
  (do-arvo /boot [%behn %wake ~])
::
++  chicago  `[(unit @t) (unit @t)]`[`'America/Chicago' `'America/Chicago']
++  forgotten  `[(unit @t) (unit @t)]`[~ `'America/Chicago']
::  A load moves the task held at its zone's offset, watching the result
::  before it pokes. The result changes nothing; the snapshot holding the
::  name forgets the zone without a new projection, and the next load has
::  nothing to move.
::
++  test-a-load-moves-a-task-held-at-its-zones-offset-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot-from zoned & &)
  =/  sent  (moves caz)
  ?>  ?=([[@ %edit *] ~] sent)
  =/  args  args.action.i.sent
  ?>  ?=(%o -.args)
  ;<  ~  bind:m  (ex-equal !>(id.i.sent) !>(0v1))
  ;<  ~  bind:m  (ex-equal !>((~(get by p.args) 'timezone')) !>(`[%s 'America/Chicago']))
  ;<  ~  bind:m  (ex-equal !>((~(get by p.args) 'keepNext')) !>(`[%b &]))
  ;<  ~  bind:m
    %+  ex-equal  !>((move-steps caz))
    !>(`(list [wire @tas])`~[[/steward/rezone/0v1 %watch] [/steward/rezone/0v1 %poke]])
  ;<  ~  bind:m  watching-move
  ;<  caz=(list card)  bind:m  (move-result succeeded)
  ;<  ~  bind:m  (ex-equal !>((move-steps caz)) !>(`(list [wire @tas])`~[[/steward/rezone/0v1 %leave]]))
  ;<  shown=[(unit @t) (unit @t)]  bind:m  zone-shown
  ;<  ~  bind:m  (ex-equal !>(shown) !>(chicago))
  ;<  caz=(list card)  bind:m  (schedules moved-snapshot)
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
  ;<  shown=[(unit @t) (unit @t)]  bind:m  zone-shown
  ;<  ~  bind:m  (ex-equal !>(shown) !>(forgotten))
  ;<  =vase  bind:m  get-save
  ;<  ~  bind:m
    %+  ex-equal  !>((~(got by names.automation:!<(state-14:t vase)) 0v1))
    !>(`task-names:t`[~ ~ `'Brief' ~ ~])
  ;<  caz=(list card)  bind:m  reload
  (ex-equal !>((moves caz)) !>(`(list [id=@uv =action:c])`~))
::  The snapshot can come before the result. The zone is forgotten with
::  the snapshot, and the result changes nothing more.
::
++  test-a-snapshot-before-the-result-forgets-the-zone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from zoned & &)
  ;<  ~  bind:m  watching-move
  ;<  shown=[(unit @t) (unit @t)]  bind:m  zone-shown
  ;<  ~  bind:m  (ex-equal !>(shown) !>(chicago))
  ;<  caz=(list card)  bind:m  (schedules moved-snapshot)
  ;<  ~  bind:m  (ex-equal !>((projections caz)) !>(`(list (list identified-task:v1:sa))`~))
  ;<  shown=[(unit @t) (unit @t)]  bind:m  zone-shown
  ;<  ~  bind:m  (ex-equal !>(shown) !>(forgotten))
  ;<  caz=(list card)  bind:m  (move-result succeeded)
  ;<  ~  bind:m  (ex-equal !>((move-steps caz)) !>(`(list [wire @tas])`~[[/steward/rezone/0v1 %leave]]))
  ;<  shown=[(unit @t) (unit @t)]  bind:m  zone-shown
  (ex-equal !>(shown) !>(forgotten))
::  A refusal, a nack and a kick each end the move and keep the zone, and
::  the next load sends the move again.
::
++  test-a-failed-move-keeps-the-zone-and-the-next-load-sends-it-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  failures=(list sign:agent:gall)
    :~  refused-move
        [%poke-ack `~[leaf+"head crashed"]]
        [%watch-ack `~[leaf+"bad-watch-path"]]
        [%kick ~]
    ==
  |-
  ?~  failures  (pure:m ~)
  ;<  *  bind:m  (boot-from zoned & &)
  ;<  *  bind:m  (move-result i.failures)
  ;<  shown=[(unit @t) (unit @t)]  bind:m  zone-shown
  ;<  ~  bind:m  (ex-equal !>(shown) !>(chicago))
  ;<  caz=(list card)  bind:m  reload
  ;<  ~  bind:m  (ex-equal !>((turn (moves caz) |=([id=@uv *] id))) !>(~[0v1]))
  $(failures t.failures)
::  A refused move is not sent again until the next load: an Activity kick
::  and turning the hand off and on boot it, but do not move tasks.
::
++  test-only-a-load-moves-tasks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  policy  policy:zoned
  =/  configure
    |=  enabled=?
    %+  do-poke  %noun
    !>  ^-  request:ad
    ['fixture' [%n '1'] 'harness/tlon/configure' `(policy-json:p policy(enabled enabled))]
  ;<  *  bind:m  (boot-from zoned & &)
  ;<  *  bind:m  (move-result refused-move)
  ;<  ~  bind:m  head-acked
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%kick ~])
  =/  rewatched  (skim caz |=(=card ?=([%pass [%activity ~] %agent * %watch *] card)))
  ;<  ~  bind:m  (ex-equal !>((lent rewatched)) !>(1))
  ;<  ~  bind:m  (ex-equal !>((moves caz)) !>(`(list [id=@uv =action:c])`~))
  ;<  *  bind:m  (configure |)
  ;<  ~  bind:m  head-acked
  ;<  caz=(list card)  bind:m  (configure &)
  ;<  =vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>(enabled.policy:!<(state-14:t vase)) !>(&))
  (ex-equal !>((moves caz)) !>(`(list [id=@uv =action:c])`~))
::  The rig's Steward runs; the head's watch is not acknowledged, so the
::  head is not live and nothing is moved.
::
++  test-no-move-is-sent-while-the-head-is-not-live
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    %=  b  wex
      %-  ~(gas by wex.b)
      :~  [[/head ~zod %harness] [| /hand-events]]
          [[/activity ~zod %activity] [& /v6]]
      ==
    ==
  ;<  ~  bind:m  (set-scry-gate (scries & &))
  ;<  *  bind:m  (do-load adapter `!>(zoned))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  (ex-equal !>((moves caz)) !>(`(list [id=@uv =action:c])`~))
::  A Steward update of the task whose only step is already sent names it
::  only in its answer, under a request id of its own.
::
++  test-a-task-a-steward-edit-in-flight-names-is-not-moved
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  zoned
  =.  edits.automation.s  (my ~[[0v77 [~ [%updated '0v1'] ~ ~ ~nec]]])
  ;<  caz=(list card)  bind:m  (boot-from s & &)
  (ex-equal !>((moves caz)) !>(`(list [id=@uv =action:c])`~))
::
::  Turning a task back on after the bot was turned off and on. The hand
::  keeps each conversation's identity but drops its lane and route, and
::  the head holds the owner's tasks paused on the bindings it retired.
::
++  reopened
  |=  idents=(list [destination:t @t])
  ^-  state-14:t
  =/  s  (saved `~nec)
  s(identities (~(gas by *(map destination:t @t)) idents), routes ~, lanes ~)
::  The owner's task .id at .address in conversation .sid, paused on its
::  retired binding.
::
++  paused-job
  |=  [id=@uv address=@t sid=@t]
  ^-  schedule:c
  =/  source=binding:hh  ['tlon' address sid ~['~nec'] &]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Morning brief']  ['runs' %s '5']
    ==
  =/  j  (create:schedule [%add id 'retired-binding' '~nec' %prompt args] source ~ now)
  j(state %paused)
++  switched
  |=  [id=@t on=?]
  ^-  edit:v1:sa
  [%update id %*(. *task:v1:sa enabled `on)]
::  The edit that turns .j back on as it is.
::
++  resume-step
  |=  [id=@uv j=schedule:c]
  ^-  action:c
  [%edit id (sham j) (pairs:enjs:format ~[['enabled' %b &]])]
::  The head's acknowledgement that it set conversation .sid up, and its
::  result for the binding the hand then asks for.
::
::  The head still holds the sessions .sids, as it does after the bot was
::  turned off and on.
::
++  retained
  |=  sids=(list @t)
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)
    `!>(`json`[%a (turn sids |=(sid=@t `json`[%s sid]))])
  ?:  ?=([%gx @ %harness @ %head @ %noun ~] path)
    `!>(`[revision=@ud view=view:h next=(unit step:h)]`[0 *view:h ~])
  ((scries & &) path)
::  The hand after the bot was turned off and on, its head holding .sids.
::
++  boot-reopened
  |=  [idents=(list [destination:t @t]) sids=(list @t)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-from (reopened idents) & &)
  (set-scry-gate (retained sids))
::  The head fences and configures the retained conversation .sid again.
::
++  sid-ready
  |=  sid=@t
  (sid-ready-at sid 0)
::  As +sid-ready, for a conversation opened under generation .gen.
::
++  sid-ready-at
  |=  [sid=@t gen=@ud]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  at  (scot %ud gen)
  ;<  *  bind:m  (do-agent /route/[sid]/[at]/fence [~zod %harness] [%poke-ack ~])
  (do-agent /route/[sid]/[at]/config [~zod %harness] [%poke-ack ~])
++  sid-open
  |=  [sid=@t result=(each json @t)]
  (sid-open-at sid 0 result)
++  sid-open-at
  |=  [sid=@t gen=@ud result=(each json @t)]
  (do-agent /hand/open/(scot %uv (sham [sid gen])) [~zod %harness] [%fact %noun !>(result)])
::  The bot was turned off and on, and the owner turns a task back on before
::  anyone writes in its DM: the hand opens that same conversation, on the
::  session the head kept, and once it is ready sends the one edit, under
::  the revision it planned.
::
++  test-a-task-turned-on-after-the-bot-was-off-opens-its-conversation-first
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (paused-job 0v1 'dm/~nec' 'nec-dm')
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~['nec-dm'])
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~[[%fence 'nec-dm']]))
  ;<  caz=(list card)  bind:m  (sid-ready 'nec-dm')
  ;<  ~  bind:m
    %+  ex-equal  !>((hand-acts caz))
    !>  ^-  (list action:hh)
    ~[[%bind (binding:continuity 'nec-dm' 0) ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] &]]]
  ;<  caz=(list card)  bind:m  (sid-open 'nec-dm' [%& ~])
  ;<  ~  bind:m
    (ex-equal !>((requests caz)) !>(`(list action:c)`~[(resume-step 0v1 j)]))
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%& ~])
  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %updated '0v1']]))
::  Two tasks of one conversation turned on before it is open share one
::  open, and each gets its edit once it is ready.
::
++  test-two-tasks-of-one-conversation-share-one-open
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  one  (paused-job 0v1 'dm/~nec' 'nec-dm')
  =/  two  (paused-job 0v4 'dm/~nec' 'nec-dm')
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~['nec-dm'])
  ;<  *  bind:m  (schedules (my ~[[0v1 one] [0v4 two]]))
  ;<  first=(list card)  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  second=(list card)  bind:m  (dispatch 0va (switched '0v4' &))
  ;<  ~  bind:m  (ex-equal !>((lent (head-acts first))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((head-acts second)) !>(`(list action:h)`~))
  ;<  *  bind:m  (sid-ready 'nec-dm')
  ;<  caz=(list card)  bind:m  (sid-open 'nec-dm' [%& ~])
  %+  ex-equal  !>((silt (requests caz)))
  !>((silt `(list action:c)`~[(resume-step 0v1 one) (resume-step 0v4 two)]))
::  A task switched off, or deleted, while its conversation opens is not
::  turned on when the open finishes: its waiting edit is answered and
::  dropped.
::
++  test-a-pause-or-delete-while-the-conversation-opens-drops-the-waiting-edit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (paused-job 0v1 'dm/~nec' 'nec-dm')
  =/  dropped
    (error-answer 0v9 "the task was switched off or deleted before its conversation opened")
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~['nec-dm'])
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  *  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  caz=(list card)  bind:m  (dispatch 0va (switched '0v1' |))
  ;<  ~  bind:m
    %+  ex-equal  !>((silt (answers caz)))
    !>((silt `(list response:v1:sa)`~[dropped [0va %updated '0v1']]))
  ;<  *  bind:m  (sid-ready 'nec-dm')
  ;<  caz=(list card)  bind:m  (sid-open 'nec-dm' [%& ~])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~['nec-dm'])
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  *  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  caz=(list card)  bind:m  (dispatch 0va [%delete '0v1'])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~[[%delete 0v1]]))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[dropped]))
  ;<  *  bind:m  (sid-ready 'nec-dm')
  ;<  caz=(list card)  bind:m  (sid-open 'nec-dm' [%& ~])
  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
::  The task's place now names another conversation, the bot is off, or it
::  can no longer post there: the switch is refused, and nothing opens.
::
++  test-a-task-whose-conversation-cannot-be-reopened-is-refused-and-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  The bot is turned off after the hand has the task.
  =/  refused
    |=  [s=state-14:t j=schedule:c message=tape]
    =/  m  (mare ,~)
    ^-  form:m
    ;<  *  bind:m  (boot-from s(enabled.policy &) & &)
    ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
    ;<  =vase  bind:m  get-save
    =/  held  !<(state-14:t vase)
    ;<  *  bind:m  (do-load adapter `!>(held(enabled.policy enabled.policy.s)))
    ;<  caz=(list card)  bind:m  (dispatch 0v9 (switched '0v1' &))
    ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~))
    ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
    %+  ex-equal  !>((answers caz))
    !>(`(list response:v1:sa)`~[[0v9 %error %invalid ~[leaf+message]]])
  =/  dm  (paused-job 0v1 'dm/~nec' 'nec-dm')
  ;<  ~  bind:m
    %^  refused  (reopened ~[[owner-dm 'other-dm']])  dm
    "The original source conversation no longer exists; recreate this task"
  =/  off  (reopened ~[[owner-dm 'nec-dm']])
  ;<  ~  bind:m
    %^  refused  off(enabled.policy |)  dm
    "the bot is turned off; turn it on in its Tlon settings"
  =/  room  (paused-job 0v1 'chat/~bus/general' 'bus-room')
  %^  refused  (reopened ~[[[%channel [%chat ~bus %general] ~] 'bus-room']])  room
  "the bot cannot post in chat/~bus/general; add it to the channel with permission to write"
::  A task in a DM thread reopens that thread's conversation, bound at the
::  thread's address.
::
++  test-a-thread-task-reopens-its-thread
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  address  'dm/~nec/~zod/~2026.11.20..10.00.00'
  =/  j  (paused-job 0v1 address 'nec-thread')
  ;<  *  bind:m  (boot-reopened ~[[(dm-thread ~zod) 'nec-thread']] ~['nec-thread'])
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  *  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  caz=(list card)  bind:m  (sid-ready 'nec-thread')
  ;<  ~  bind:m
    %+  ex-equal  !>((hand-acts caz))
    !>  ^-  (list action:hh)
    ~[[%bind (binding:continuity 'nec-thread' 0) ['tlon' address 'nec-thread' ~['~nec'] &]]]
  ;<  caz=(list card)  bind:m  (sid-open 'nec-thread' [%& ~])
  (ex-equal !>((requests caz)) !>(`(list action:c)`~[(resume-step 0v1 j)]))
::  The hand and the head together, after the bot was off and on: the
::  owner's switch opens the conversation in the hand, the hand gives the
::  head that route, the head moves the task to it, and the hand answers
::  and shows the task on.
::
++  test-a-task-turned-on-after-the-bot-was-off-moves-through-the-real-head
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (paused-job 0v1 'dm/~nec' 'nec-dm')
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~['nec-dm'])
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  *  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  *  bind:m  (sid-ready 'nec-dm')
  ;<  caz=(list card)  bind:m  (sid-open 'nec-dm' [%& ~])
  (through-the-head j 0 (requests caz))
::  The hand's route for 'nec-dm', given to the real head with the edit the
::  hand sent for .j, which the head holds paused on its old binding, with
::  its run binding disabled and its run conversation's tools taken as a
::  pause leaves them. The head moves the task and gives its run back; the
::  hand, back with its own state, answers the edit and shows the task on.
::
++  through-the-head
  |=  [j=schedule:c gen=@ud sent=(list action:c)]
  =/  m  (mare ,~)
  ^-  form:m
  ?>  ?=([* ~] sent)
  =/  current  (binding:continuity 'nec-dm' gen)
  ;<  =cage  bind:m  (got-peek `path`~[%x %schedule-source 'nec-dm' '~nec'])
  =/  answer  !<((each [binding=@t address=@t actor=@t] @t) q.cage)
  ;<  ~  bind:m  (ex-equal !>(answer) !>([%& current 'dm/~nec' '~nec']))
  ;<  hand-state=vase  bind:m  get-save
  =/  s  fixture:sched
  ::  The source conversation grants web, which .j may have saved.
  =/  source  (~(got by sessions:(web-fixture:sched j)) 'source')
  =.  sessions.s  (~(put by sessions.s) 'nec-dm' source)
  =.  bindings.hands.s
    %-  my
    :~  [binding.j ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] |]]
        [current ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] &]]
        ['schedule-0v1' ['tlon' 'dm/~nec' 'schedule-0v1' ~['~nec'] |]]
    ==
  =.  schedules.s  (my ~[[0v1 j]])
  =/  lanes  (my ~[['nec-dm' (tlon-lane:sched ~nec 'dm/~nec' ~)]])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness-tlon @ %schedule-source *] path)  `!>(answer)
    ((tlon-scry:sched lanes) path)
  ;<  *  bind:m  (do-load head `!>(s))
  ;<  out=(list card)  bind:m  (do-poke %harness-cron !>(`request:c`['steward' i.sent]))
  =/  result  (cron-result:sched out)
  ;<  ~  bind:m  (ex-equal !>(?=([~ %& *] result)) !>(&))
  ;<  moved=vase  bind:m  get-save
  =/  head-state  !<(_s moved)
  =/  after  (~(got by schedules.head-state) 0v1)
  ;<  ~  bind:m  (ex-equal !>([binding state]:after) !>([current %active]))
  ;<  ~  bind:m
    (ex-equal !>(enabled:(~(got by bindings.hands.head-state) 'schedule-0v1')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((run-grants:sched head-state)) !>(tools.j))
  ;<  ~  bind:m  (set-scry-gate (retained ~['nec-dm']))
  ;<  *  bind:m  (do-load adapter `hand-state)
  ;<  caz=(list card)  bind:m  (head-result 0v9 (need result))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %updated '0v1']]))
  ;<  caz=(list card)  bind:m  (schedules (my ~[[0v1 after]]))
  =/  shown  (projections caz)
  ?>  ?=([[* ~] ~] shown)
  (ex-equal !>(enabled.task.i.i.shown) !>(`&))
::  The bot's own settings turn it off and on: the hand retires the DM's
::  route and disables its binding. The head's pause of the task follows
::  in its snapshot. Switched on before anyone writes there, the task is
::  reopened and moved through the real head to the new binding.
::
++  test-the-bot-turned-off-and-on-in-its-settings-resumes-a-task-on-the-new-binding
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  made  (paused-job 0v1 'dm/~nec' 'nec-dm')
  =/  j  made(state %active, binding 'owner-dm', tools ~[%web])
  =/  ledger  *state:hh
  =.  bindings.ledger  (my ~[['owner-dm' ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] &]]])
  =/  settings
    |=  on=?
    =/  params=json
      %-  pairs:enjs:format
      :~  ['enabled' %b on]  ['owner' %s '~nec']  ['response' %s 'mentions']
          ['allowed' %a ~]  ['channels' %a ~]  ['trusted' %a ~]
      ==
    %+  do-poke  %noun
    !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/configure' `params])
  ;<  *  bind:m  (boot-from (saved `~nec) & &)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(ledger)
    ((retained ~['nec-dm']) path)
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  off=(list card)  bind:m  (settings |)
  ;<  ~  bind:m
    %+  ex-equal  !>((lien (hand-acts off) |=(=action:hh =(action [%enable 'owner-dm' |]))))
    !>(&)
  ;<  left=vase  bind:m  get-save
  =/  dropped  !<(state-14:t left)
  ;<  ~  bind:m  (ex-equal !>((~(has by routes.dropped) 'nec-dm')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(get by identities.dropped) owner-dm)) !>(`'nec-dm'))
  ;<  *  bind:m  (settings &)
  ;<  again=vase  bind:m  get-save
  =/  gen  epoch:!<(state-14:t again)
  =/  paused  j(state %paused)
  ;<  *  bind:m  (schedules (my ~[[0v1 paused]]))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~[[%fence 'nec-dm']]))
  ;<  *  bind:m  (sid-ready-at 'nec-dm' gen)
  ;<  caz=(list card)  bind:m  (sid-open-at 'nec-dm' gen [%& ~])
  (through-the-head paused gen (requests caz))
::  A task whose source session was deleted is not resumed in a session
::  made for it: the hand refuses the switch and creates nothing, also when
::  the session goes while the conversation opens and the hand reloads.
::
++  test-a-task-whose-source-session-was-deleted-is-not-resumed-in-a-new-one
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (paused-job 0v1 'dm/~nec' 'nec-dm')
  =.  state.j  %cancelled
  =/  gone
    (error-answer 0v9 "The original source conversation no longer exists; recreate this task")
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~)
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[gone]))
  ;<  =vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>((~(has by routes:!<(state-14:t vase)) 'nec-dm')) !>(|))
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~['nec-dm'])
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~[[%fence 'nec-dm']]))
  ;<  caz=(list card)  bind:m  (reload-hand ~)
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~))
  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[gone]))
::  A create and a task switched back on wait on the same conversation,
::  whose session the head no longer holds: the create opens a new one and
::  is made there, and the old task is refused rather than riding along.
::
++  test-a-task-turned-on-does-not-join-a-creates-new-session
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (paused-job 0v1 'dm/~nec' 'nec-dm')
  =.  state.j  %cancelled
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Brief me']
    ==
  =/  add=action:c  [%add 0v9 (binding:continuity 'nec-dm' 0) '~nec' %prompt args]
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~)
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  caz=(list card)  bind:m  (dispatch 0v9 (brief '~nec'))
  =/  created  (head-acts caz)
  ?>  ?=([[%new-with-suffix *] ~] created)
  ;<  caz=(list card)  bind:m  (dispatch 0va (switched '0v1' &))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((answers caz))
    !>  ^-  (list response:v1:sa)
    ~[(error-answer 0va "The original source conversation no longer exists; recreate this task")]
  ;<  *  bind:m  (do-agent /route/nec-dm/'0'/create [~zod %harness] [%poke-ack ~])
  ;<  caz=(list card)  bind:m  (sid-open 'nec-dm' [%& ~])
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list action:c)`~[add]))
  ;<  caz=(list card)  bind:m  (head-result 0v9 [%& ~])
  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~[[0v9 %created '0v9']]))
::  The hand reloaded from its own state, its head holding .sids, and the
::  cards of the load, the boot wake and the head's acknowledgement.
::
++  reload-hand
  |=  sids=(list @t)
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  =vase  bind:m  get-save
  ;<  ~  bind:m  (set-scry-gate (retained sids))
  ;<  loaded=(list card)  bind:m  (do-load adapter `vase)
  ;<  woken=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ::  The head's acknowledgement of the hand's watch resumes unfinished
  ::  conversation setup.
  ;<  acked=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  (pure:m :(weld loaded woken acked))
::  Switching one task off drops only its own waiting edit: another task
::  of the same conversation is still turned on when the open finishes.
::
++  test-pausing-one-task-keeps-another-tasks-waiting-edit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  one  (paused-job 0v1 'dm/~nec' 'nec-dm')
  =/  two  (paused-job 0v4 'dm/~nec' 'nec-dm')
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~['nec-dm'])
  ;<  *  bind:m  (schedules (my ~[[0v1 one] [0v4 two]]))
  ;<  *  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  *  bind:m  (dispatch 0va (switched '0v4' &))
  ;<  caz=(list card)  bind:m  (dispatch 0vb (switched '0v1' |))
  ;<  ~  bind:m
    %+  ex-equal  !>((silt (turn (answers caz) |=(r=response:v1:sa `@uv`-.r))))
    !>((silt `(list @uv)`~[0v9 0vb]))
  ;<  *  bind:m  (sid-ready 'nec-dm')
  ;<  caz=(list card)  bind:m  (sid-open 'nec-dm' [%& ~])
  (ex-equal !>((requests caz)) !>(`(list action:c)`~[(resume-step 0v4 two)]))
::  An edit waiting on its conversation outlives a reload of the hand,
::  which restarts the open, and is sent once the conversation is ready.
::
++  test-a-waiting-edit-survives-a-reload-and-is-sent-when-the-conversation-is-ready
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  j  (paused-job 0v1 'dm/~nec' 'nec-dm')
  ;<  *  bind:m  (boot-reopened ~[[owner-dm 'nec-dm']] ~['nec-dm'])
  ;<  *  bind:m  (schedules (my ~[[0v1 j]]))
  ;<  *  bind:m  (dispatch 0v9 (switched '0v1' &))
  ;<  caz=(list card)  bind:m  (reload-hand ~['nec-dm'])
  ;<  ~  bind:m  (ex-equal !>((head-acts caz)) !>(`(list action:h)`~[[%fence 'nec-dm']]))
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list response:v1:sa)`~))
  ;<  *  bind:m  (sid-ready 'nec-dm')
  ;<  caz=(list card)  bind:m  (sid-open 'nec-dm' [%& ~])
  (ex-equal !>((requests caz)) !>(`(list action:c)`~[(resume-step 0v1 j)]))
--
