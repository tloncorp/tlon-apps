::  Native readiness updates the public badge; all effects stay in the fixture.
/-  t=harness-tlon, ct=contacts, hh=harness-hand, ad=harness-adapter
/+  *test-agent, policy=harness-tlon-policy, profile=harness-tlon-profile
/=  adapter  /app/harness-tlon
|%
::  Gall's head subscription, acknowledged when .head. Loading leaves and
::  re-watches it; the fixture keeps Gall's answer, as before.
::
++  head-sub
  |=  head=?
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/head our.b %harness] [head /hand-events]))
::  Profile claim patches among the emitted cards, in order.
::
++  badges
  |=  cards=(list card)
  ^-  (list contact:ct)
  %+  murn  cards
  |=  =card
  ^-  (unit contact:ct)
  ?.  ?=([%pass [%claims ~] %agent * %poke %contact-action-1 *] card)  ~
  =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  card
  =/  action  !<(action:ct data)
  ?>  ?=(%self -.action)
  `+.action
::
+$  trial
  $:  enabled=?  head=?  contact=(unit contact:ct)
      event=?(%load %disable %enable %kick %recover %nack)
  ==
++  run
  |=  sample=trial
  =.  contact.sample
    (bind contact.sample |=(con=contact:ct (~(uni by (bot-info:profile ~)) con)))
  (run-as ~zod `~zod sample)
++  run-as
  |=  [who=@p owner=(unit @p) trial]
  =/  m  (mare ,(list contact:ct))
  =/  n  (mare ,(list card))
  ^-  form:m
  =/  saved=state-14:t  *state-14:t
  =.  saved
    %=  saved  owner-initialized  1  policy  [enabled owner ~ %mentions ~ ~ ~ ~ & ~ ~]  watching  &
      activity-through  ~2026.10.1
    ==
  ;<  ~  bind:m  (set-bowl %*(. *bowl our who, src who, now ~2026.10.1..00.00.10))
  ;<  ~  bind:m  (head-sub head)
  ::  The Activity watch is acknowledged, except that recovery needs Gall's
  ::  acknowledgement still to arrive.
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(wex (~(put by wex.b) [/activity our.b %activity] [!=(%recover event) /v6]))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(?=(^ contact))
    ::  harness-tlon-steward covers the Steward lease.
    ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
    ?:  =(%$ (rear path))  `!>(&)
    ?:  ?=([%gx @ %contacts @ %v1 %self %contact-1 ~] path)
      ?~(contact ~ `!>(u.contact))
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
    ?:  (lien path |=(part=@ta =(%activity part)))  `!>(~)
    ~
  ;<  loaded=(list card)  bind:m  (do-load adapter `!>(saved))
  ;<  ~  bind:m  (head-sub head)
  ;<  caz=(list card)  bind:m
    ?-  event
      %load     (do-arvo /boot [%behn %wake ~])
      %kick     (do-agent /activity [who %activity] [%kick ~])
      %recover  (do-agent /activity [who %activity] [%watch-ack ~])
      %nack     (do-agent /claims [who %contacts] [%poke-ack `~])
        ?(%enable %disable)
      =/  params  (policy-json:policy policy.saved(enabled =(%enable event)))
      %+  do-poke  %noun
      !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/configure' `params])
    ==
  (pure:m (badges caz))
::
++  expect-badges
  |=  [expected=(list contact:ct) actual=(form-raw (list contact:ct))]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(list contact:ct)  bind:m  actual
  (ex-equal !>(got) !>(expected))
++  online
  (my ~[[%bot-liveness [%text '{"v":1,"state":"online"}']]])
++  offline
  (my ~[[%bot-liveness [%text '{"v":1,"state":"offline"}']]])
++  test-planet-host-withdraws-native-claims-and-stays-quiet
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  clean=contact:ct  (my ~[[%nickname %text 'Human']])
  =/  stale  (~(uni by clean) (~(uni by `contact:ct`online) (bot-info:profile ~)))
  =/  clear=contact:ct  (my ~[[%bot-info ~] [%bot-liveness ~]])
  ;<  ~  bind:m  (expect-badges ~[clear] (run-as ~sampel-sampel ~ & & `stale %load))
  (expect-badges ~ (run-as ~sampel-sampel ~ & & `clean %load))
++  test-configured-standalone-planet-and-real-moon-still-advertise
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  patch  (~(uni by `contact:ct`online) (bot-info:profile ~))
  ;<  ~  bind:m  (expect-badges ~[patch] (run-as ~sampel-sampel `~zod & & `~ %load))
  (expect-badges ~[patch] (run-as ~lanbur-posmul-sampel-sampel ~ & & `~ %load))
++  test-reload-repairs-offline-badge-and-current-badge-is-quiet
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (expect-badges ~[online] (run & & `offline %load))
  (expect-badges ~ (run & & `online %load))
++  test-disabled-or-disconnected-hand-is-offline
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (expect-badges ~[offline] (run | & `online %load))
  ;<  ~  bind:m  (expect-badges ~[offline] (run & | `online %load))
  ;<  ~  bind:m  (expect-badges ~[offline] (run & & `online %kick))
  (expect-badges ~[online] (run & & `offline %recover))
++  test-enable-and-disable-update-liveness
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (expect-badges ~[online] (run | & `offline %enable))
  (expect-badges ~[offline] (run & & `online %disable))
++  test-unavailable-contacts-and-nacks-do-not-loop-or-block-the-hand
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (expect-badges ~ (run & & ~ %load))
  (expect-badges ~ (run & & `offline %nack))
++  test-stale-bot-info-is-republished-with-liveness-in-one-edit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stale=[@tas value:ct]  [%bot-info [%text '{"v":1,"harness":"harness","version":"0.0.0"}']]
  =/  info  (bot-info:profile ~)
  ;<  ~  bind:m  (expect-badges ~[info] (run & & `(~(put by `contact:ct`online) stale) %load))
  (expect-badges ~[(~(uni by `contact:ct`online) info)] (run & & `(~(put by `contact:ct`offline) stale) %load))
--
