::  Full adapter with synthetic scries; emitted effects never execute.
::  -test /=harness=/tests-integration/harness-tlon-subscription
/-  t=harness-tlon, hh=harness-hand, ad=harness-adapter, ac=acp
/+  *test-agent, policy=harness-tlon-policy
/=  adapter  /app/harness-tlon
|%
+$  outcome  [cards=(list card) replies=(list json) saved=state-14:t]
++  fixture
  ^-  state-14:t
  =/  s=state-14:t  *state-14:t
  %=  s  owner-initialized  1  policy  [& `~zod ~ %mentions ~ ~ ~ ~ & ~ ~]  activity-through  ~2026.10.1
    error  'Activity recovery failed'
  ==
::  Gall's acknowledged head subscription. Loading leaves and re-watches it;
::  the fixture keeps it acknowledged, as before.
::
++  head-connected
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/head ~zod %harness] [& /hand-events]))
::
++  activity-sub
  |=  sub=[acked=? path=path]
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/activity ~zod %activity] sub))
::
++  run
  |=  $:  saved=state-14:t
          sub=(unit [acked=? path=path])
          event=?(%load %wake %kick %enable %disable %ack %nack)
      ==
  =/  m  (mare ,outcome)
  =/  n  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now ~2026.10.1..00.00.10))
  ;<  ~  bind:m  head-connected
  ::  A retry wake loads without the Activity watch; see below.
  ;<  ~  bind:m
    ?:  |(?=(~ sub) =(%wake event))  (pure:(mare ,~) ~)
    (activity-sub (need sub))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
    ::  harness-tlon-steward covers the Steward lease.
    ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
    ?:  =(%$ (rear path))  `!>(&)
    ::  Native Chat is installed and has no pending invitations.
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
    ::  The current Activity feed is empty; its cursor remains untouched.
    ?:  (lien path |=(part=@ta =(%activity part)))  `!>(~)
    ~
  ;<  loaded=(list card)  bind:m  (do-load adapter `!>(saved))
  ;<  ~  bind:m  head-connected
  ;<  caz=(list card)  bind:m
    ?-  event
      %load  (do-arvo /boot [%behn %wake ~])
        %kick
      ;<  *  bind:n  (do-arvo /boot [%behn %wake ~])
      (do-agent /activity [~zod %activity] [%kick ~])
      %ack   (do-agent /activity [~zod %activity] [%watch-ack ~])
      %nack  (do-agent /activity [~zod %activity] [%watch-ack `~[leaf+"refused"]])
        %wake
      ::  A retry wake receives Gall's acknowledged watch while the saved
      ::  adapter still has watching=false, as after an acknowledgement crash:
      ::  Gall holds the acknowledged watch, the adapter never processed it.
      ;<  ~  bind:n  ?~(sub (pure:(mare ,~) ~) (activity-sub u.sub))
      (do-arvo /poll [%behn %wake ~])
        ?(%enable %disable)
      =/  params  (policy-json:policy policy.saved(enabled =(%enable event)))
      %+  do-poke  %noun
      !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/configure' `params])
    ==
  ;<  =vase  bind:m  get-save
  (pure:m (activity-cards caz) (replies caz) !<(state-14:t vase))
++  replies
  |=  cards=(list card)
  ^-  (list json)
  %+  murn  cards
  |=  =card
  ^-  (unit json)
  ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
  =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  card
  =/  action  !<(action:v1:ac data)
  ?>  ?=(%send -.action)
  (de:json:html payload.action)
++  reply-status
  |=  frames=(list json)
  ^-  (map @t json)
  ?>  ?=([* ~] frames)
  =/  frame  i.frames
  ?>  ?=(%o -.frame)
  ?>  =([%n '1'] (~(got by p.frame) 'id'))
  =/  result  (~(got by p.frame) 'result')
  ?>  ?=(%o -.result)
  p.result
++  reply-policy
  |=  frames=(list json)
  (~(got by (reply-status frames)) 'policy')
++  activity-cards
  |=  cards=(list card)
  (skim cards |=(c=card ?=([%pass [%activity ~] %agent *] c)))
++  watch  `card`[%pass /activity %agent [~zod %activity] %watch /v6]
++  leave  `card`[%pass /activity %agent [~zod %activity] %leave ~]
++  test-acknowledged-watch-repairs-local-flag-on-reload-and-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  ;<  reloaded=outcome  bind:m  (run fixture `[& /v6] %load)
  ;<  retried=outcome   bind:m  (run fixture `[& /v6] %wake)
  ;<  ~  bind:m  (ex-equal !>(watching.saved.reloaded) !>(&))
  ;<  ~  bind:m  (ex-equal !>(watching.saved.retried) !>(&))
  ;<  ~  bind:m  (ex-equal !>((activity-cards cards.reloaded)) !>(`(list card)`~))
  ;<  ~  bind:m  (ex-equal !>((activity-cards cards.retried)) !>(`(list card)`~))
  ;<  ~  bind:m  (ex-equal !>(error.saved.reloaded) !>(''))
  (ex-equal !>(activity-through.saved.retried) !>(activity-through.s))
++  test-pending-watch-is-not-duplicated-or-treated-as-connected
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  ;<  out=outcome  bind:m  (run s(watching &) `[| /v6] %load)
  %+  ex-equal
    !>(&(!watching.saved.out =(~ (activity-cards cards.out)) ?=(^ wake.saved.out)))
  !>(&)
++  test-missing-watch-and-kick-create-one-watch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  ;<  loaded=outcome  bind:m  (run s(watching &) ~ %load)
  ;<  kicked=outcome  bind:m  (run fixture ~ %kick)
  %+  ex-equal
    !>  ?&  !watching.saved.loaded  =(~[watch] (activity-cards cards.loaded))
            !watching.saved.kicked  =(~[watch] (activity-cards cards.kicked))
        ==
  !>(&)
::  An upgraded bot holds the watch an earlier build made on /v4, which
::  carries no reactions. Loading leaves it and watches /v6 on the same wire,
::  in that order, whether Gall has acknowledged it or not, and keeps the
::  cursor. The new watch's acknowledgement connects the bot, and a kick
::  watches /v6 again.
::
++  test-an-upgraded-bot-replaces-its-v4-watch-with-one-on-v6
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  ;<  pending=outcome  bind:m  (run s `[| /v4] %load)
  ;<  ~  bind:m  (ex-equal !>(cards.pending) !>(~[leave watch]))
  ;<  acked=outcome  bind:m  (run s(watching &) `[& /v4] %load)
  ;<  ~  bind:m  (ex-equal !>(cards.acked) !>(~[leave watch]))
  ;<  ~  bind:m  (ex-equal !>(watching.saved.acked) !>(|))
  ;<  ~  bind:m  (ex-equal !>(activity-through.saved.acked) !>(activity-through.s))
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  connected=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>(watching:!<(state-14:t connected)) !>(&))
  ;<  kicked=(list card)  bind:m  (do-agent /activity [~zod %activity] [%kick ~])
  (ex-equal !>((activity-cards kicked)) !>(~[watch]))
::  A refused watch disconnects the bot until the retry wake watches /v6
::  again, and that watch's acknowledgement connects it.
::
++  test-a-nacked-v6-watch-is-retried-on-v6
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  ;<  nacked=outcome  bind:m  (run s `[| /v6] %nack)
  ;<  ~  bind:m  (ex-equal !>(watching.saved.nacked) !>(|))
  ;<  ~  bind:m  (ex-equal !>(cards.nacked) !>(`(list card)`~))
  ;<  retried=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((activity-cards retried)) !>(~[watch]))
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  after  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(watching.after) !>(&))
  (ex-equal !>(activity-through.after) !>(activity-through.s))
++  test-enable-reuses-watch-and-disable-only-leaves
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  ;<  enabled=outcome   bind:m  (run s(enabled.policy |) `[& /v6] %enable)
  ;<  disabled=outcome  bind:m  (run fixture `[& /v6] %disable)
  ;<  upgraded=outcome  bind:m  (run fixture `[& /v4] %disable)
  %+  ex-equal
    !>  ?&  watching.saved.enabled  =(~ (activity-cards cards.enabled))
            !watching.saved.disabled  =(~[leave] (activity-cards cards.disabled))
            !watching.saved.upgraded  =(~[leave] (activity-cards cards.upgraded))
        ==
  !>(&)
::  Disabling left the watch, so enabling again watches /v6, and its
::  acknowledgement connects the bot.
::
++  test-re-enabling-watches-v6-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  ;<  enabled=outcome  bind:m  (run s(enabled.policy |) ~ %enable)
  ;<  acked=outcome    bind:m  (run saved.enabled `[| /v6] %ack)
  ;<  ~  bind:m  (ex-equal !>(cards.enabled) !>(~[watch]))
  ;<  ~  bind:m  (ex-equal !>(watching.saved.enabled) !>(|))
  (ex-equal !>(watching.saved.acked) !>(&))
++  test-disabled-reload-never-subscribes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  ;<  out=outcome  bind:m  (run s(enabled.policy |, watching &) `[& /v6] %load)
  (ex-equal !>(&(!watching.saved.out =(~ (activity-cards cards.out)))) !>(&))
::
++  test-configuration-reply-reports-the-wake-it-arms-or-cancels
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  ;<  on=outcome  bind:m  (run saved(enabled.policy |) ~ %enable)
  ;<  off=outcome  bind:m  (run saved(watching |) ~ %disable)
  ;<  ~  bind:m  (ex-equal !>(wake.saved.on) !>(`(unit @da)``~2026.10.1..00.00.12))
  ;<  ~  bind:m  (ex-equal !>(wake.saved.off) !>(`(unit @da)`~))
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by (reply-status replies.on)) 'maintenanceWake'))
    !>(`json`[%s (scot %da (need wake.saved.on))])
  (ex-equal !>((~(got by (reply-status replies.off)) 'maintenanceWake')) !>(`json`~))
::
++  test-configuration-reply-reports-the-applied-policy
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  ;<  enabled=outcome   bind:m  (run saved(enabled.policy |) `[& /v6] %enable)
  ;<  disabled=outcome  bind:m  (run saved `[& /v6] %disable)
  ;<  ~  bind:m
    %+  ex-equal
      !>((reply-policy replies.enabled))
    !>((policy-json:policy policy.saved.enabled))
  %+  ex-equal
    !>((reply-policy replies.disabled))
  !>((policy-json:policy policy.saved.disabled))
--
