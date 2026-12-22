::  Full adapter acknowledgement handling; emitted Messenger cards never run.
/-  h=harness, t=harness-tlon, hh=harness-hand, g=groups-ver, cr=harness-cron, steward-lens,
    cv=chat-ver, dv=channels-ver, notes
/+  *test-agent, tp=harness-tlon-policy, hd=harness-hand,
    failure=harness-failure, observe=harness-observe, presence=harness-tlon-presence
/=  adapter  /app/harness-tlon
/=  channel-read  /tests-integration/harness-tlon-channel-read
|%
::  Hand ledger receipts among the emitted cards, in order.
::
++  receipts
  |=  cards=(list card)
  ^-  (list action:hh)
  %+  murn  cards
  |=  =card
  ^-  (unit action:hh)
  ?.  ?=([%pass * %agent * %poke %harness-hand *] card)  ~
  =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  card
  =/  request  !<(request:hh data)
  `act.request
::
++  acknowledge
  |=  [address=@t attempt=@ud rejected=?]
  =/  m  (mare ,[deliveries=(map @uv delivery:t) receipts=(list action:hh)])
  ^-  form:m
  =/  saved=state-14:t  *state-14:t
  =.  saved
    %=  saved  owner-initialized  1  enabled.policy  |  deliveries
        (my ~[[0v1 [7 %send %uncertain 'external' ~]]])
    ==
  =/  ledger=state:hh  *state:hh
  =.  outbox.ledger
    %-  my
    :~  :*  0v1
            :*  0v1  'binding'  'tlon'  address  'conversation'  %reply  'Hello'  %claimed
                'harness-tlon'  'external'  ~
            ==
        ==
    ==
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.10.1)))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(ledger)
    `!>(|)
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ::  DMs go to Chat, channel posts to Channels; either acknowledges the poke.
  =/  =gill:gall  [~zod ?:(=('dm/' (cut 3 [0 3] address)) %chat %channels)]
  ;<  caz=(list card)  bind:m
    %^  do-agent  /publish/0v1/(scot %ud attempt)  gill
    [%poke-ack ?:(rejected `~ ~)]
  ;<  =vase  bind:m  get-save
  (pure:m deliveries:!<(state-14:t vase) (receipts caz))
::
++  test-channel-ack-waits-for-host-confirmation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  result=[deliveries=(map @uv delivery:t) receipts=(list action:hh)]  bind:m
    (acknowledge 'chat/~zod/channel' 7 |)
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by deliveries.result) 0v1))
    !>(`delivery:t`[7 %send %uncertain 'external' ~])
  (ex-equal !>(receipts.result) !>(~))
::
++  test-dm-ack-and-rejection-record-only-the-current-attempt
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  accepted=[deliveries=(map @uv delivery:t) receipts=(list action:hh)]  bind:m
    (acknowledge 'dm/~nec' 7 |)
  ;<  rejected=[deliveries=(map @uv delivery:t) receipts=(list action:hh)]  bind:m
    (acknowledge 'chat/~zod/channel' 7 &)
  ;<  stale=[deliveries=(map @uv delivery:t) receipts=(list action:hh)]  bind:m
    (acknowledge 'dm/~nec' 6 |)
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by deliveries.accepted) 0v1))
    !>(`delivery:t`[7 %receipt %delivered 'external' ~])
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by deliveries.rejected) 0v1))
    !>(`delivery:t`[7 %receipt %failed 'external' ~])
  ;<  ~  bind:m
    %+  ex-equal
      !>(receipts.accepted)
    !>(`(list action:hh)`~[[%receipt-at 'tlon' 0v1 'harness-tlon' 7 %delivered 'external']])
  ;<  ~  bind:m
    %+  ex-equal
      !>(receipts.rejected)
    !>(`(list action:hh)`~[[%receipt-at 'tlon' 0v1 'harness-tlon' 7 %failed 'external']])
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by deliveries.stale) 0v1))
    !>(`delivery:t`[7 %send %uncertain 'external' ~])
  (ex-equal !>(receipts.stale) !>(`(list action:hh)`~))
::  A claimed reply to ~bus in a channel conversation the owner opened.
::  ~bus asked at .asked under .policy, with authority cutoffs .cuts.
::  Produces whether the adapter sent it to Messenger, and its receipts.
::
++  claim
  |=  [policy=policy:t cuts=(map @p @da) asked=@da]
  (claim-by ~zod ~bus policy cuts *@da asked)
::  +claim on ship .our, for speaker .who, with sibling cutoff .siblings.
::
++  claim-by
  |=  [our=@p who=@p policy=policy:t cuts=(map @p @da) siblings=@da asked=@da]
  (claim-with our who policy cuts ~ siblings asked)
::  +claim-by, with per-place cutoffs .place-cuts.
::
++  claim-with
  |=  $:  our=@p  who=@p  policy=policy:t  cuts=(map @p @da)
          place-cuts=(map [@p place:t] @da)  siblings=@da  asked=@da
      ==
  =/  m  (mare ,[sent=? receipts=(list action:hh)])
  ^-  form:m
  =/  to=destination:t  [%channel [%chat ~lux %test] ~]
  =/  saved=state-14:t  *state-14:t
  =.  saved
    %=  saved
      owner-initialized  1
      policy  policy
      cuts  cuts
      place-cuts  place-cuts
      sibling-owner-after  siblings
      lanes  (my ~[['room' [to 1 ~[%web]]]])
      routes  (my ~[['room' ['binding' %ready]]])
      deliveries  (my ~[[0v1 [0 %claim %uncertain '' ~]]])
    ==
  =/  ledger=state:hh  *state:hh
  =.  observations.ledger
    (my ~[[0v1 ['binding' 'event' (scot %p who) 'hello' asked %completed]]])
  =.  outbox.ledger
    %-  my
    :~  :*  0v1
            :*  0v1  'binding'  'tlon'  'chat/~lux/test'  'room'  %reply  'Hi'  %claimed
                'harness-tlon'  ''  ~
            ==
        ==
    ==
  ;<  ~  bind:m  (set-bowl %*(. *bowl our our, src our, now ~2026.10.1))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    =/  native  (answer:channel-read room-held path)
    ?^  native  u.native
    ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
    ::  Jael names each ship's parent.
    ?:  ?=([%j @ %sein @ @ ~] path)  `!>(`@p`(end 5 (slav %p i.t.t.t.t.path)))
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(ledger)
    ::  .who has joined the group of chat/~lux/test and may read it.
    ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([reader=@p *] =(who reader)))
    ?:  (lien path |=(part=@ta =(%groups part)))  `!>((my ~[[[~lux %test] (room-group who)]]))
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
    ?:  =(%$ (rear path))  `!>(&)
    ~
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    =.  wex.b  (~(put by wex.b) [/publications our %channels] [& /v2])
    ::  The claim's result arrives on its own watch of the head.
    b(wex (~(put by wex.b) [/hand/claim/0v1 our %harness] [& /hands/tlon-claim-0v1]))
  =/  acquired=json
    (pairs:enjs:format ~[['acquired' %b &] ['attempt' (numb:enjs:format 0)]])
  ;<  caz=(list card)  bind:m
    (do-agent /hand/claim/0v1 [our %harness] [%fact %noun !>(`(each json @t)`[%& acquired])])
  =/  sent
    %+  lien  caz
    |=(=card ?=([%pass [%publish *] %agent [* %channels] %poke *] card))
  (pure:m sent (receipts caz))
::
++  room-group
  |=  who=@p
  ^-  group:v9:g
  =/  group  *group:v9:g
  =.  seats.group  (my ~[[who `seat:v9:g`[~ ~2026.9.9]]])
  group(channels (my ~[[[%chat ~lux %test] *channel:v9:g]]))
++  bus-trusted
  ^-  policy:t
  [& `~nec (my ~[[~bus ~[%web]]]) %all ~ ~ ~ ~ & ~ ~]
++  failed
  ^-  (list action:hh)
  ~[[%receipt-at 'tlon' 0v1 'harness-tlon' 0 %failed '']]
++  test-reply-to-a-speaker-revoked-mid-turn-is-not-published
  %-  eval-mare
  =/  n  (mare ,~)
  ^-  form:n
  =/  policy  bus-trusted
  ;<  granted=[sent=? receipts=(list action:hh)]  bind:n
    (claim policy ~ ~2026.9.30)
  ::  The owner removed ~bus after it asked; the room's own actor is unchanged.
  ;<  revoked=[sent=? receipts=(list action:hh)]  bind:n
    (claim policy(trusted ~) (my ~[[~bus ~2026.9.30..01.00.00]]) ~2026.9.30)
  ;<  ~  bind:n  (ex-equal !>(granted) !>([& `(list action:hh)`~]))
  (ex-equal !>(revoked) !>([| failed]))
++  test-stale-reply-is-not-published-after-regrant
  %-  eval-mare
  =/  n  (mare ,~)
  ^-  form:n
  ::  ~bus is granted again, after the turn it asked in.
  ;<  stale=[sent=? receipts=(list action:hh)]  bind:n
    (claim bus-trusted (my ~[[~bus ~2026.9.30..01.00.00]]) ~2026.9.30)
  ;<  fresh=[sent=? receipts=(list action:hh)]  bind:n
    (claim bus-trusted (my ~[[~bus ~2026.9.30..01.00.00]]) ~2026.9.30..02.00.00)
  ;<  ~  bind:n  (ex-equal !>(stale) !>([| failed]))
  (ex-equal !>(fresh) !>([& `(list action:hh)`~]))
::  An allow grants ~bus the room and admits its waiting message in one
::  event, so the head observes it at the instant of the room's cutoff.
::
++  test-reply-observed-in-the-event-of-the-grant-is-published
  %-  eval-mare
  =/  n  (mare ,~)
  ^-  form:n
  =/  policy=policy:t  [& `~nec ~ %all ~ ~ ~ (my ~[[[%chat ~lux %test] (silt ~[~bus])]]) & ~ ~]
  =/  granted  ~2026.9.30..01.00.00
  =/  place-cuts  (my ~[[[~bus `[%chat ~lux %test]] granted]])
  ;<  same=[sent=? receipts=(list action:hh)]  bind:n
    (claim-with ~zod ~bus policy ~ place-cuts *@da granted)
  (ex-equal !>(same) !>([& `(list action:hh)`~]))
::  A sibling moon's owner asked with owner authority; sibling ownership was
::  then turned off. The sibling is still trusted in the channel, but a reply
::  from before the change is not sent.
::
++  test-sibling-reply-from-before-sibling-ownership-ended-is-not-published
  %-  eval-mare
  =/  n  (mare ,~)
  ^-  form:n
  =/  parent=@p  ~sampel-palnet
  =/  our=@p  (add parent (bex 32))
  =/  sibling=@p  (add parent (bex 33))
  =/  policy=policy:t  [& `~nec (my ~[[sibling ~[%web]]]) %all ~ ~ ~ ~ & ~ ~]
  =/  ended  ~2026.9.30..01.00.00
  ;<  stale=[sent=? receipts=(list action:hh)]  bind:n
    (claim-by our sibling policy ~ ended ~2026.9.30)
  ;<  fresh=[sent=? receipts=(list action:hh)]  bind:n
    (claim-by our sibling policy ~ ended ~2026.9.30..02.00.00)
  ;<  ~  bind:n  (ex-equal !>(stale) !>([| failed]))
  (ex-equal !>(fresh) !>([& `(list action:hh)`~]))
::  ~bus holds a grant for the room only. Its room cutoff, set after it
::  asked, holds back the reply although its ship-wide cutoff is older.
::
++  test-reply-from-before-a-ships-place-cutoff-is-not-published
  %-  eval-mare
  =/  n  (mare ,~)
  ^-  form:n
  =/  policy=policy:t  [& `~nec ~ %all ~ ~ ~ (my ~[[[%chat ~lux %test] (silt ~[~bus])]]) & ~ ~]
  =/  cuts  (my ~[[~bus ~2026.9.29]])
  =/  place-cuts  (my ~[[[~bus `[%chat ~lux %test]] ~2026.9.30..01.00.00]])
  ;<  stale=[sent=? receipts=(list action:hh)]  bind:n
    (claim-with ~zod ~bus policy cuts place-cuts *@da ~2026.9.30)
  ;<  fresh=[sent=? receipts=(list action:hh)]  bind:n
    (claim-with ~zod ~bus policy cuts place-cuts *@da ~2026.9.30..02.00.00)
  ;<  ~  bind:n  (ex-equal !>(stale) !>([| failed]))
  (ex-equal !>(fresh) !>([& `(list action:hh)`~]))
::  In chat/~lux/test, turned %off, the owner's reply is published where
::  the owner (~lux) hosts the channel, owner-listen off there or not, and
::  a trusted ship's (~bus) is not. Where another ship hosts it, the
::  owner's (~nec) is published only while owner-listen is on there.
::
++  test-in-an-off-channel-only-a-hosting-or-heard-owners-reply-is-published
  %-  eval-mare
  =/  n  (mare ,~)
  ^-  form:n
  =/  off  (my ~[[[%chat ~lux %test] `channel-rule:t`[%off |]]])
  =/  hosted=policy:t  [& `~lux (my ~[[~bus ~[%web]]]) %all ~ off ~ ~ & ~ ~]
  ;<  owner=[sent=? receipts=(list action:hh)]  bind:n
    (claim-by ~zod ~lux hosted ~ *@da ~2026.9.30)
  ;<  unheard=[sent=? receipts=(list action:hh)]  bind:n
    (claim-by ~zod ~lux hosted(owner-listen |, heard (my ~[[[%chat ~lux %test] |]])) ~ *@da ~2026.9.30)
  ;<  trusted=[sent=? receipts=(list action:hh)]  bind:n
    (claim hosted ~ ~2026.9.30)
  ;<  elsewhere=[sent=? receipts=(list action:hh)]  bind:n
    (claim-by ~zod ~nec hosted(owner `~nec) ~ *@da ~2026.9.30)
  ;<  chosen=[sent=? receipts=(list action:hh)]  bind:n
    (claim-by ~zod ~nec hosted(owner `~nec, heard (my ~[[[%chat ~lux %test] &]])) ~ *@da ~2026.9.30)
  ;<  ~  bind:n  (ex-equal !>(owner) !>([& `(list action:hh)`~]))
  ;<  ~  bind:n  (ex-equal !>(unheard) !>([& `(list action:hh)`~]))
  ;<  ~  bind:n  (ex-equal !>(trusted) !>([| failed]))
  ;<  ~  bind:n  (ex-equal !>(elsewhere) !>([| failed]))
  (ex-equal !>(chosen) !>([& `(list action:hh)`~]))
++  test-an-accepted-observe-posts-no-notice
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  to=destination:t  [%dm ~nec ~]
  =/  saved=state-14:t  *state-14:t
  =.  saved
    %=  saved  owner-initialized  1  policy  [& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~]
        lanes  (my ~[['conversation' [to 0 ~]]])
        routes  (my ~[['conversation' ['binding' %ready]]])
        jobs  (my ~[[0v1 [[~nec 'event' to 'Hello'] 'conversation' %observe '']]])
    ==
  =/  =wire  /hand/observe/0v1
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.10.1)))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
    `!>(|)
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ;<  ~  bind:m
    (jab-bowl |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/x]))))
  ;<  caz=(list card)  bind:m
    (do-agent wire [~zod %harness] [%fact %noun !>(`(each json @t)`[%& [%o ~]])])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim caz |=(=card ?=([%pass * %agent [* ?(%chat %channels)] %poke *] card))))
    !>(`(list card)`~)
  (ex-equal !>(notices.s) !>(`(list notice:t)`~))
::  Silence. The owner (~nec) said something the bot (~zod) answers with
::  .body; the bot holds the claim on that reply at attempt 1. Only for a
::  channel message heard without a mention, outside a schedule, a failure
::  notice, or a reply that is empty or only the NO_REPLY token, is left
::  unsent, by abandoning the claim. A later reply to the room, 0v2, waits
::  behind it.
::
++  heard  'unaddressed/0v1'
++  quiet-reason  'The bot chose not to reply.'
++  failed-reason  'The run failed on a message that did not mention the bot.'
++  provider-error
  'The model provider rejected the request format or options. The owner can inspect the session details and check model compatibility.'
++  thread  `destination:t`[%channel [%chat ~lux %test] `~2026.9.30]
++  room  `destination:t`[%channel [%chat ~lux %test] ~]
+$  said  [to=destination:t event=@t kind=?(%reply %failure %cancelled) body=@t]
+$  claimed  [sent=? acts=(list action:hh) saved=state-14:t told=(list notified)]
+$  notified  [to=@p content=story:v9:dv id=@da]
++  quiet-now  ~2026.10.1..00.01.00
++  run-of
  |=  kind=?(%prompt %reminder)
  ^-  schedule:cr
  =/  s  *schedule:cr
  s(binding 'binding', actor '~nec', hand 'tlon', kind kind, sid 'room', run-sid 'run')
::  The pending reply, by a scheduled run when .scheduled, and the later one.
::
++  pending-ledger
  |=  [=said scheduled=?]
  ^-  state:hh
  =/  [binding=@t sid=@t]  ?:(scheduled ['run' 'run'] ['binding' 'room'])
  =/  address  (address:tp to.said)
  =/  later  (address:tp room)
  =/  =phase:hh
    ?-  kind.said
      %reply  %completed
      %failure  %failed
      %cancelled  %cancelled
    ==
  =/  db  *state:hh
  %=  db
      bindings
    %-  my
    :~  [binding ['tlon' address sid ~['*'] &]]
        ['binding' ['tlon' later 'room' ~['*'] &]]
    ==
      observations
    %-  my
    :~  [0v1 [binding event.said '~nec' 'hello' ~2026.10.1 phase]]
        [0v2 ['binding' '0v2' '~nec' 'again' ~2026.10.1..00.00.30 %completed]]
    ==
      outbox
    %-  my
    :~  [0v1 [0v1 binding 'tlon' address sid kind.said body.said %pending '' '' ~]]
        [0v2 [0v2 'binding' 'tlon' later 'room' %reply 'Later answer' %pending '' '' ~]]
    ==
  ==
::  The head applies .act to .db, as it would answer the adapter.
::
++  applied
  |=  [db=state:hh act=action:hh]
  ^-  [db=state:hh result=(each json @t)]
  =/  res  (apply:hd db act quiet-now)
  ?:  ?=(%| -.res)  [db [%| p.res]]
  [db.p.res [%& result.p.res]]
++  quiet-gate
  |=  [ledger=state:hh scheduled=(unit schedule:cr)]
  |=  =path
  ^-  (unit vase)
  =/  native  (answer:channel-read room-held path)
  ?^  native  u.native
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %activity @ %$ ~] path)  `!>(|)
  ?:  ?=([%j @ %sein @ @ ~] path)  `!>(`@p`(end 5 (slav %p i.t.t.t.t.path)))
  ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(ledger)
  ?:  ?=([%gx @ %harness @ %hand-index %noun ~] path)  `!>((reindex:hd ledger))
  ?:  ?=([%gx @ %harness @ %cron-session @ %noun ~] path)
    =/  sid=@ta  (snag 5 `(list @ta)`path)
    `!>(`(unit schedule:cr)`?:(|(=('run' sid) =('schedule-0v9' sid)) scheduled ~))
  ?:  ?=([%gu @ %notes @ %joined @ @ ~] path)
    `!>(&)
  ?:  ?=([%gx @ %notes @ %v0 %notebooks %noun ~] path)
    `!>(`(list notebook-summary:notes)`~[[[~lux %briefs] [41 'Briefs' ~lux ~2026.10.1 ~2026.10.1 ~lux] %private]])
  ?:  ?=([%gx @ %harness @ %cron-authority @ %noun ~] path)  `!>(&)
  ?:  ?=([%gx @ %harness @ %work-card @ %noun ~] path)  `!>(`(unit @t)`~)
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)  `!>(`json`[%a ~])
  ::  Context Lens reads these when it is on.
  ?:  ?=([%gx @ %harness @ %head @ %noun ~] path)
    `!>(`[revision=@ud view=view:h next=(unit step:h)]`[0 *view:h ~])
  ?:  ?=([%gx @ %harness @ %run @ @ %noun ~] path)  `!>(`(unit json)`[~ [%o ~]])
  ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([reader=@p *] =(~nec reader)))
  ?:  (lien path |=(part=@ta =(%groups part)))  `!>((my ~[[[~lux %test] (room-group ~nec)]]))
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
  ?:  =(%$ (rear path))  `!>(&)
  ~
::  The bot holds chat/~lux/test, which names ~lux/test in its permissions.
::
++  room-held  (holding:channel-read [%chat ~lux %test] [~lux %test])
::  The head and channel publication watches are up.
::
++  connected
  %-  jab-bowl
  |=  b=bowl
  =.  wex.b  (~(put by wex.b) [/publications ~zod %channels] [& /v3])
  b(wex (~(put by wex.b) [/head ~zod %harness] [& /hand-events]))
++  quiet-saved
  |=  to=destination:t
  ^-  state-14:t
  =/  s  *state-14:t
  %=  s
    owner-initialized  1
    policy  [& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~]
    lanes  (my ~[['room' [to 1 ~]]])
    routes  (my ~[['room' ['binding' %ready]]])
    deliveries  (my ~[[0v1 [0 %claim %uncertain '' ~]]])
  ==
++  hand-result
  |=  [=wire result=(each json @t)]
  (do-agent wire [~zod %harness] [%fact %noun !>(result)])
++  head-fact  (do-agent /head [~zod %harness] [%fact %noun !>(~)])
++  published
  |=  caz=(list card)
  ^-  ?
  (lien caz |=(=card ?=([%pass [%publish *] %agent * %poke *] card)))
::  The DMs sent other than as publications: to whom, their native content
::  and their message id.
::
++  owner-dms
  |=  caz=(list card)
  ^-  (list notified)
  %+  murn  caz
  |=  c=card
  ?:  ?=([%pass [%publish *] *] c)  ~
  ?.  ?=([%pass * %agent [@ %chat] %poke %chat-dm-action-2 *] c)  ~
  =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
  ?>  ?=(%add -.q.q.act)
  `[p.act content.essay.q.q.act q.p.q.act]
++  saved
  =/  m  (mare ,state-14:t)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(state-14:t vase))
::  The head grants the claim on .said's reply and the adapter takes the
::  result. Produces the ledger after the claim.
::
++  claim-said
  |=  [=said scheduled=(unit schedule:cr)]
  (claim-at (quiet-saved to.said) quiet-now (pending-ledger said ?=(^ scheduled)) 0v1 scheduled)
::  The head grants the claim on publication .id in .db, and the adapter,
::  loaded from .s at .now with only an empty entry for it, takes the result.
::
++  claim-at
  |=  [s=state-14:t now=@da db=state:hh id=@uv scheduled=(unit schedule:cr)]
  =/  m  (mare ,[db=state:hh out=claimed])
  ^-  form:m
  =/  [taken=state:hh claim=(each json @t)]  (applied db [%claim 'tlon' id 'harness-tlon'])
  =/  =wire  /hand/claim/(scot %uv id)
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken scheduled))
  ;<  *  bind:m  (do-load adapter `!>(s(deliveries (my ~[[id [0 %claim %uncertain '' ~]]]))))
  ;<  ~  bind:m  connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/tlon-claim])))
  ;<  caz=(list card)  bind:m  (hand-result wire claim)
  ;<  after=state-14:t  bind:m  saved
  (pure:m taken [(published caz) (receipts caz) after (owner-dms caz)])
++  abandoned-as
  |=  reason=@t
  `action:hh`[%resolve 'tlon' 0v1 1 %abandoned '' reason]
++  abandonment  (abandoned-as quiet-reason)
::  The reply was left unsent: the claim is being abandoned at its attempt.
::
++  ex-silent
  |=  out=claimed
  (ex-left out quiet-reason)
++  ex-left
  |=  [out=claimed reason=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>(sent.out) !>(|))
  ;<  ~  bind:m  (ex-equal !>(acts.out) !>(`(list action:hh)`~[(abandoned-as reason)]))
  ;<  ~  bind:m  (ex-equal !>(told.out) !>(`(list notified)`~))
  %+  ex-equal  !>(deliveries.saved.out)
  !>(`(map @uv delivery:t)`(my ~[[0v1 [1 %claim %uncertain 'no-reply' ~]]]))
++  ex-sent
  |=  out=claimed
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>(sent.out) !>(&))
  ;<  ~  bind:m  (ex-equal !>(acts.out) !>(`(list action:hh)`~))
  (ex-equal !>(told.out) !>(`(list notified)`~))
::  A head fact claims the later reply, which is sent, and no entry for the
::  settled one remains. .caz answered the step that settled it.
::
++  later-delivered
  |=  [caz=(list card) db=state:hh]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal  !>((receipts caz))
    !>(`(list action:hh)`~[[%claim 'tlon' 0v2 'harness-tlon']])
  =/  [taken=state:hh claim=(each json @t)]  (applied db [%claim 'tlon' 0v2 'harness-tlon'])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gu @ %logs @ %$ ~] path)  `!>(|)
    ((quiet-gate taken ~) path)
  ;<  ~  bind:m  connected
  ;<  sent=(list card)  bind:m  (hand-result /hand/claim/0v2 claim)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((published sent)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien sent |=(c=card ?=([%pass * %agent [@ %logs] *] c))))
    !>(|)
  (ex-equal !>(~(key by deliveries.s)) !>((silt ~[0v2])))
::
++  test-an-unaddressed-channel-reply-of-no-reply-or-nothing-is-left-unsent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  silent
    |=  [to=destination:t body=@t]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  [* out=claimed]  bind:n  (claim-said [to heard %reply body] ~)
    (ex-silent out)
  ;<  ~  bind:m  (silent room 'NO_REPLY')
  ;<  ~  bind:m  (silent room '  NO_REPLY\0a')
  ;<  ~  bind:m  (silent room '')
  ;<  ~  bind:m  (silent room ' \0a\09 ')
  ;<  ~  bind:m  (silent thread 'NO_REPLY')
  ;<  ~  bind:m  (silent thread '')
  ;<  ~  bind:m  (silent room 'NO_REPLY.')
  ;<  ~  bind:m  (silent room '`NO_REPLY`')
  ;<  ~  bind:m  (silent room '"NO_REPLY"')
  ;<  ~  bind:m  (silent room '**NO_REPLY**')
  ;<  ~  bind:m  (silent room 'no_reply')
  ;<  ~  bind:m  (silent room 'NO_REPLY NO_REPLY')
  (silent room ' "No_Reply \0a NO_REPLY". ')
::  A DM reaction is marked too, so its answer that says nothing is left
::  unsent, as a channel one's is.
::
++  test-a-quiet-dm-reaction-whose-answer-says-nothing-is-left-unsent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  reaction  'unaddressed/reaction/0v1'
  ;<  [* empty=claimed]  bind:m  (claim-said [[%dm ~nec ~] reaction %reply ''] ~)
  ;<  ~  bind:m  (ex-silent empty)
  ;<  [* thread=claimed]  bind:m
    (claim-said [[%dm ~nec `[~nec ~2026.9.30]] reaction %reply 'NO_REPLY'] ~)
  (ex-silent thread)
::  Text beside the token, a near spelling and punctuation alone are a reply.
::
++  test-an-unaddressed-reply-with-more-than-no-reply-is-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sent
    |=  body=@t
    =/  n  (mare ,~)
    ^-  form:n
    ;<  [* out=claimed]  bind:n  (claim-said [room heard %reply body] ~)
    (ex-sent out)
  ;<  ~  bind:m  (sent 'NO_REPLY and more')
  ;<  ~  bind:m  (sent 'Sure. NO_REPLY')
  ;<  ~  bind:m  (sent 'NO_REPLYX')
  ;<  ~  bind:m  (sent 'NO REPLY')
  ;<  ~  bind:m  (sent '?')
  (sent '...')
::  A mention, a DM, a scheduled run, a reminder, a task reply and a Lens
::  retry are always answered. The DM and the scheduled run carry the
::  unaddressed prefix so that only their lane or schedule decides.
::
++  test-addressed-dm-and-scheduled-replies-are-published-whatever-their-text
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sent
    |=  [=said scheduled=(unit schedule:cr)]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  [* out=claimed]  bind:n  (claim-said said scheduled)
    (ex-sent out)
  =/  dm  `destination:t`[%dm ~nec ~]
  =/  dm-thread  `destination:t`[%dm ~nec `[~nec ~2026.9.30]]
  ;<  ~  bind:m  (sent [room '0v1' %reply 'NO_REPLY'] ~)
  ;<  ~  bind:m  (sent [room '0v1' %reply ''] ~)
  ;<  ~  bind:m  (sent [thread '0v1' %reply 'NO_REPLY'] ~)
  ;<  ~  bind:m  (sent [dm heard %reply 'NO_REPLY'] ~)
  ;<  ~  bind:m  (sent [dm heard %reply ''] ~)
  ;<  ~  bind:m  (sent [dm-thread heard %reply 'NO_REPLY'] ~)
  ;<  ~  bind:m  (sent [room heard %reply 'NO_REPLY'] `(run-of %prompt))
  ;<  ~  bind:m  (sent [room 'cron/0v1/~2026.10.1' %reply ''] `(run-of %reminder))
  ;<  ~  bind:m  (sent [room 'work-reply/0v1' %reply 'NO_REPLY'] ~)
  (sent [room 'lens-retry/0v1' %reply 'NO_REPLY'] ~)
::  In a channel whose replies are %off, the owner's schedule posts where
::  the owner hosts it (~lux): a prompt's reply and a literal reminder,
::  which makes no model request. Where another ship hosts it, the owner
::  (~nec) is not answered there, so neither is sent.
::
++  test-the-owners-schedule-posts-in-an-off-channel-only-where-hosted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  run
    |=  [who=@p kind=?(%prompt %reminder)]
    =/  n  (mare ,claimed)
    ^-  form:n
    =/  s  (quiet-saved room)
    =.  policy.s  policy.s(owner `who, channels (my ~[[[%chat ~lux %test] [%off |]]]))
    =/  =said  [room 'cron/0v1/~2026.10.1' %reply 'Stand up']
    =/  job  (run-of kind)
    ;<  [* out=claimed]  bind:n
      (claim-at s quiet-now (pending-ledger said &) 0v1 `job(actor (scot %p who)))
    (pure:n out)
  ;<  hosted-reminder=claimed  bind:m  (run ~lux %reminder)
  ;<  ~  bind:m  (ex-sent hosted-reminder)
  ;<  hosted-prompt=claimed  bind:m  (run ~lux %prompt)
  ;<  ~  bind:m  (ex-sent hosted-prompt)
  ;<  elsewhere-reminder=claimed  bind:m  (run ~nec %reminder)
  ;<  elsewhere-prompt=claimed  bind:m  (run ~nec %prompt)
  ;<  ~  bind:m  (ex-equal !>(sent.elsewhere-reminder) !>(|))
  (ex-equal !>(sent.elsewhere-prompt) !>(|))
::  A failure notice for a channel message heard without a mention is left
::  unsent whatever its text, with its own reason.
::
++  test-an-unaddressed-channel-failure-is-left-unsent-and-a-later-reply-is-delivered
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* threaded=claimed]  bind:m  (claim-said [thread heard %failure provider-error] ~)
  ;<  ~  bind:m  (ex-left threaded failed-reason)
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room heard %failure provider-error] ~)
  ;<  ~  bind:m  (ex-left out failed-reason)
  =/  [abandoned=state:hh result=(each json @t)]  (applied db (abandoned-as failed-reason))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate abandoned ~))
  ;<  caz=(list card)  bind:m  (hand-result /hand/resolve/0v1 result)
  (later-delivered caz abandoned)
::  Recovery picks the reason from the publication again.
::
++  test-a-reload-before-a-failure-abandonment-commits-sends-it-again-with-its-reason
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room heard %failure provider-error] ~)
  ;<  caz=(list card)  bind:m  (reload saved.out db)
  ;<  ~  bind:m
    (ex-equal !>((receipts caz)) !>(`(list action:hh)`~[(abandoned-as failed-reason)]))
  (ex-equal !>((published caz)) !>(|))
::  A failure the asker can act on is posted for a mention; any failure is
::  posted for a DM, a scheduled run and a Lens retry; so is a cancellation,
::  even for a message heard without a mention.
::
++  test-addressed-dm-scheduled-and-retried-failures-and-cancellations-are-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sent
    |=  [=said scheduled=(unit schedule:cr)]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  [* out=claimed]  bind:n  (claim-said said scheduled)
    (ex-sent out)
  ;<  ~  bind:m  (sent [room '0v1' %failure (text-of %rate-limit)] ~)
  ;<  ~  bind:m  (sent [[%dm ~nec ~] heard %failure provider-error] ~)
  ;<  ~  bind:m  (sent [[%dm ~nec ~] '0v1' %failure provider-error] ~)
  ;<  ~  bind:m  (sent [room heard %failure provider-error] `(run-of %prompt))
  ;<  ~  bind:m  (sent [room 'cron/0v1/~2026.10.1' %failure provider-error] `(run-of %prompt))
  ;<  ~  bind:m  (sent [room 'lens-retry/0v1' %failure provider-error] ~)
  (sent [room heard %cancelled 'Work was cancelled.'] ~)
::  The owner can retry an abandoned failure from Context Lens: the retry is
::  a fresh event, admitted again, and its reply is posted.
::
++  test-a-lens-retry-of-an-abandoned-failure-is-admitted-and-its-reply-delivered
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room heard %failure provider-error] ~)
  ::  Without the later reply, the retry's answer is the next for the room.
  =/  abandoned  db:(applied db (abandoned-as failed-reason))
  =.  outbox.abandoned  (~(del by outbox.abandoned) 0v2)
  =/  s  saved.out
  ;<  *  bind:m  (reload s(lens [& `~nec `@da`0 ~ '']) abandoned)
  ;<  ~  bind:m  connected
  ;<  caz=(list card)  bind:m
    %^  do-agent  /lens/events  [~zod %steward]
    [%fact %steward-lens-update-1 !>(`update:v1:steward-lens`[%retry-requested '0v1' ~nec])]
  =/  retry  `action:hh`[%observe 'binding' 'lens-retry/0v1' '~nec' 'hello']
  ;<  ~  bind:m  (ex-equal !>((receipts caz)) !>(`(list action:hh)`~[retry]))
  =/  id  (input-id:hd 'binding' 'lens-retry/0v1')
  =/  answered
    %^  finish:hd  (start:hd db:(applied abandoned retry) 'room' id)  'room'
    [%reply 'Retried answer']
  ;<  ~  bind:m  (set-scry-gate (quiet-gate answered ~))
  ;<  claims=(list card)  bind:m  head-fact
  ;<  ~  bind:m
    %+  ex-equal  !>((receipts claims))
    !>(`(list action:hh)`~[[%claim 'tlon' id 'harness-tlon']])
  =/  [taken=state:hh claim=(each json @t)]  (applied answered [%claim 'tlon' id 'harness-tlon'])
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken ~))
  ;<  sent=(list card)  bind:m  (hand-result /hand/claim/(scot %uv id) claim)
  (ex-equal !>((published sent)) !>(&))
::  A failure on a message heard without a mention has no publication. The
::  owner can still retry it from Context Lens, and the retry's reply is
::  posted.
::
++  test-a-lens-retry-of-a-failure-with-no-publication-is-admitted-and-its-reply-delivered
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  failed  (pending-ledger [room heard %failure provider-error] |)
  =.  outbox.failed  ~
  =/  s  (quiet-saved room)
  =.  deliveries.s  ~
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  *  bind:m  (reload s(lens [& `~nec `@da`0 ~ '']) failed)
  ;<  ~  bind:m  connected
  ;<  caz=(list card)  bind:m
    %^  do-agent  /lens/events  [~zod %steward]
    [%fact %steward-lens-update-1 !>(`update:v1:steward-lens`[%retry-requested '0v1' ~nec])]
  =/  retry  `action:hh`[%observe 'binding' 'lens-retry/0v1' '~nec' 'hello']
  ;<  ~  bind:m  (ex-equal !>((receipts caz)) !>(`(list action:hh)`~[retry]))
  =/  id  (input-id:hd 'binding' 'lens-retry/0v1')
  =/  answered
    %^  finish:hd  (start:hd db:(applied failed retry) 'room' id)  'room'
    [%reply 'Retried answer']
  ;<  ~  bind:m  (set-scry-gate (quiet-gate answered ~))
  ;<  claims=(list card)  bind:m  head-fact
  ;<  ~  bind:m
    %+  ex-equal  !>((receipts claims))
    !>(`(list action:hh)`~[[%claim 'tlon' id 'harness-tlon']])
  =/  [taken=state:hh claim=(each json @t)]  (applied answered [%claim 'tlon' id 'harness-tlon'])
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken ~))
  ;<  sent=(list card)  bind:m  (hand-result /hand/claim/(scot %uv id) claim)
  (ex-equal !>((published sent)) !>(&))
::  Every head fact reconciles; only recovery sends an abandonment again.
::
++  test-head-facts-before-the-abandonment-result-send-it-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room heard %reply 'NO_REPLY'] ~)
  ;<  ~  bind:m  (ex-silent out)
  ;<  first=(list card)  bind:m  head-fact
  ;<  second=(list card)  bind:m  head-fact
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((receipts (weld first second))) !>(`(list action:hh)`~))
  ;<  ~  bind:m  (ex-equal !>((published (weld first second))) !>(|))
  ;<  ~  bind:m  (ex-equal !>(deliveries.s) !>(deliveries.saved.out))
  =/  [abandoned=state:hh result=(each json @t)]  (applied db abandonment)
  ;<  ~  bind:m  (set-scry-gate (quiet-gate abandoned ~))
  ;<  caz=(list card)  bind:m  (hand-result /hand/resolve/0v1 result)
  (later-delivered caz abandoned)
++  test-a-lost-abandonment-result-is-settled-by-the-next-head-fact
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh *]  bind:m  (claim-said [room heard %reply 'NO_REPLY'] ~)
  =/  abandoned  db:(applied db abandonment)
  ;<  ~  bind:m  (set-scry-gate (quiet-gate abandoned ~))
  ;<  caz=(list card)  bind:m  head-fact
  ;<  ~  bind:m  (ex-equal !>((published caz)) !>(|))
  (later-delivered caz abandoned)
::  The adapter reloads, and the head's watch is acknowledged again.
::
++  reload
  |=  [s=state-14:t db=state:hh]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (set-scry-gate (quiet-gate db ~))
  ;<  loaded=(list card)  bind:m  (do-load adapter `!>(s))
  ;<  booted=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  *  bind:m  (do-agent /publications [~zod %channels] [%watch-ack ~])
  ;<  acked=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  (pure:m (weld (weld loaded booted) acked))
++  test-a-reload-before-the-abandonment-commits-sends-it-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room heard %reply 'NO_REPLY'] ~)
  ;<  caz=(list card)  bind:m  (reload saved.out db)
  ;<  ~  bind:m  (ex-equal !>((receipts caz)) !>(`(list action:hh)`~[abandonment]))
  ;<  ~  bind:m  (ex-equal !>((published caz)) !>(|))
  =/  [abandoned=state:hh result=(each json @t)]  (applied db abandonment)
  ;<  ~  bind:m  (set-scry-gate (quiet-gate abandoned ~))
  ;<  done=(list card)  bind:m  (hand-result /hand/resolve/0v1 result)
  (later-delivered done abandoned)
++  test-a-reload-after-the-abandonment-commits-publishes-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room heard %reply 'NO_REPLY'] ~)
  =/  abandoned  db:(applied db abandonment)
  ;<  caz=(list card)  bind:m  (reload saved.out abandoned)
  ;<  ~  bind:m  (ex-equal !>((published caz)) !>(|))
  (later-delivered caz abandoned)
::  The ledger checks the attempt before whether the publication is
::  terminal, so a repeated abandonment is refused as stale; the adapter
::  reads the publication instead of the reason.
::
++  test-a-refused-abandonment-of-a-terminal-publication-sets-no-error
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh *]  bind:m  (claim-said [room heard %reply 'NO_REPLY'] ~)
  =/  abandoned  db:(applied db abandonment)
  =/  refused  result:(applied abandoned abandonment)
  ;<  ~  bind:m  (ex-equal !>(?=(%| -.refused)) !>(&))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate abandoned ~))
  ;<  caz=(list card)  bind:m  (hand-result /hand/resolve/0v1 refused)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(error.s) !>(''))
  ;<  ~  bind:m  (ex-equal !>((published caz)) !>(|))
  (later-delivered caz abandoned)
::  A refusal changes nothing in the ledger, so no head fact would follow:
::  the adapter sends the abandonment again at once and reports the error.
::
++  test-a-refused-abandonment-of-a-claimed-publication-is-retried
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh *]  bind:m  (claim-said [room heard %reply 'NO_REPLY'] ~)
  =/  reason  'Wrong hand or stale recovery attempt'
  ;<  caz=(list card)  bind:m  (hand-result /hand/resolve/0v1 [%| reason])
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((receipts caz)) !>(`(list action:hh)`~[abandonment]))
  ;<  ~  bind:m  (ex-equal !>((published caz)) !>(|))
  ;<  ~  bind:m  (ex-equal !>(error.s) !>(reason))
  =/  [abandoned=state:hh result=(each json @t)]  (applied db abandonment)
  ;<  ~  bind:m  (set-scry-gate (quiet-gate abandoned ~))
  ;<  done=(list card)  bind:m  (hand-result /hand/resolve/0v1 result)
  ;<  ~  bind:m  (later-delivered done abandoned)
  ;<  after=state-14:t  bind:m  saved
  (ex-equal !>(error.after) !>(reason))
++  test-a-late-claim-result-does-not-reopen-a-reply-being-abandoned
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room heard %reply 'NO_REPLY'] ~)
  =/  again  result:(applied db [%claim 'tlon' 0v1 'harness-tlon'])
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/hand/claim/0v1 ~zod %harness] [& /hands/tlon-claim-0v1])))
  ;<  caz=(list card)  bind:m  (hand-result /hand/claim/0v1 again)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((receipts caz)) !>(`(list action:hh)`~))
  ;<  ~  bind:m  (ex-equal !>((published caz)) !>(|))
  (ex-equal !>(deliveries.s) !>(deliveries.saved.out))
::  Failure notices for the owner. On a mention in a channel, a failure only
::  the owner can fix is withheld from the channel and the owner, here ~nec,
::  who asked, is told by DM, at most once per lasting kind for the whole bot
::  per six hours, or once per channel per fifteen minutes for another kind.
::
++  withheld-reason  'The failure notice was withheld from the channel.'
++  text-of
  |=  name=@tas
  ^-  @t
  message:(~(got by texts:failure) name)
++  other  `destination:t`[%channel [%chat ~lux %other] ~]
++  third  `destination:t`[%channel [%chat ~lux %third] ~]
::  The owner's DM about a failure in .place: one literal inline, so neither
::  the asker nor the host becomes a mention.
::
++  told-in
  |=  [place=@t body=@t]
  ^-  story:v9:dv
  ~[[%inline ~[(rap 3 '⚠️ A request from ~nec in ' place ' failed. ' body ~)]]]
::  .out abandons publication .id with the reason for the owner's notice,
::  having sent the owner .told.
::
++  ex-withheld
  |=  [out=claimed id=@uv told=(list notified)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>(sent.out) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>(acts.out)
    !>(`(list action:hh)`~[[%resolve 'tlon' id 1 %abandoned '' withheld-reason]])
  ;<  ~  bind:m  (ex-equal !>(told.out) !>(told))
  %+  ex-equal  !>((~(get by deliveries.saved.out) id))
  !>(`(unit delivery:t)``[1 %claim %uncertain 'owner-notice' ~])
::  The adapter's feed entries for the owner's notices, without their
::  sequence numbers.
::
++  owner-notes
  |=  s=state-14:t
  ^-  (list [at=@da kind=@t actor=@p address=@t event=@t])
  %+  murn  notices.s
  |=  =notice:t
  ?.  =('failure-notice' kind.notice)  ~
  `+.notice
::  A ledger holding only .said's pending publication .id, by ~nec, in the
::  room's conversation.
::
++  lone-ledger
  |=  [id=@uv =said]
  ^-  state:hh
  =/  address  (address:tp to.said)
  =/  db  *state:hh
  %=  db
    bindings  (my ~[['binding' ['tlon' address 'room' ~['*'] &]]])
    observations  (my ~[[id ['binding' event.said '~nec' 'hello' ~2026.10.1 %failed]]])
    outbox  (my ~[[id [id 'binding' 'tlon' address 'room' kind.said body.said %pending '' '' ~]]])
  ==
::  The adapter, as .s left it, claims .said's publication .id at .now, in
::  the room's conversation, which now goes to .said's destination.
::
++  claim-next
  |=  [s=state-14:t now=@da id=@uv =said]
  (claim-at s(lanes (my ~[['room' [to.said 1 ~]]])) now (lone-ledger id said) id ~)
++  test-a-failure-only-the-owner-can-fix-on-a-mention-is-withheld-and-the-owner-told
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* out=claimed]  bind:m  (claim-said [room '0v1' %failure provider-error] ~)
  ;<  ~  bind:m
    (ex-withheld out 0v1 ~[[~nec (told-in 'chat/~lux/test' provider-error) quiet-now]])
  %+  ex-equal  !>((owner-notes saved.out))
  !>(~[[quiet-now 'failure-notice' ~nec 'chat/~lux/test' (scot %uv 0v1)]])
::  A turn stopped for zero data retention is told to the owner as an
::  unknown failure was, in that channel's window, not a lasting kind's.
::
++  test-a-zero-data-retention-failure-on-a-mention-is-withheld-and-the-owner-told
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* out=claimed]  bind:m  (claim-said [room '0v1' %failure (text-of %zdr)] ~)
  ;<  ~  bind:m
    (ex-withheld out 0v1 ~[[~nec (told-in 'chat/~lux/test' (text-of %zdr)) quiet-now]])
  %+  ex-equal  !>((owner-notes saved.out))
  !>(~[[quiet-now 'failure-notice' ~nec 'chat/~lux/test' (scot %uv 0v1)]])
::  Each kind only the owner can fix is withheld; every other kind is posted.
::
++  test-only-failures-only-the-owner-can-fix-leave-the-channel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  moved=(list @tas)
    ~[%authentication %credits %permission %model %request %compaction %zdr %zdr-policy %unknown]
  =/  kept=(list @tas)
    :~  %left-out  %loop-guard  %too-large  %rate-limit  %budget  %timeout
        %unavailable  %renewal  %response
    ==
  =/  withheld
    |=  name=@tas
    =/  n  (mare ,~)
    ^-  form:n
    ;<  [* out=claimed]  bind:n  (claim-said [room '0v1' %failure (text-of name)] ~)
    (ex-withheld out 0v1 ~[[~nec (told-in 'chat/~lux/test' (text-of name)) quiet-now]])
  =/  posted
    |=  name=@tas
    =/  n  (mare ,~)
    ^-  form:n
    ;<  [* out=claimed]  bind:n  (claim-said [room '0v1' %failure (text-of name)] ~)
    (ex-sent out)
  |-
  ?^  moved
    ;<  ~  bind:m  (withheld i.moved)
    $(moved t.moved)
  ?~  kept  (pure:m ~)
  ;<  ~  bind:m  (posted i.kept)
  $(kept t.kept)
::  A thread shares its channel's window; another channel has its own. The
::  window ends fifteen minutes after the notice. Inside it a failure of
::  another kind with a channel window is still withheld and nobody is told.
::
++  test-the-owner-is-told-once-per-channel-per-fifteen-minutes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  soon  (add quiet-now (sub ~m15 ~s1))
  =/  later  (add quiet-now ~m15)
  ;<  [* first=claimed]  bind:m  (claim-said [room '0v1' %failure provider-error] ~)
  ;<  ~  bind:m
    (ex-withheld first 0v1 ~[[~nec (told-in 'chat/~lux/test' provider-error) quiet-now]])
  ;<  [* threaded=claimed]  bind:m
    (claim-next saved.first soon 0v3 [thread '0v3' %failure provider-error])
  ;<  ~  bind:m  (ex-withheld threaded 0v3 ~)
  ;<  [* again=claimed]  bind:m
    (claim-next saved.threaded soon 0v4 [room '0v4' %failure (text-of %unknown)])
  ;<  ~  bind:m  (ex-withheld again 0v4 ~)
  ;<  [* elsewhere=claimed]  bind:m
    (claim-next saved.again soon 0v5 [other '0v5' %failure provider-error])
  ;<  ~  bind:m
    (ex-withheld elsewhere 0v5 ~[[~nec (told-in 'chat/~lux/other' provider-error) soon]])
  ;<  [* after=claimed]  bind:m
    (claim-next saved.elsewhere later 0v6 [room '0v6' %failure provider-error])
  ;<  ~  bind:m
    (ex-withheld after 0v6 ~[[~nec (told-in 'chat/~lux/test' provider-error) later]])
  %+  ex-equal  !>((owner-notes saved.after))
  !>  :~  [later 'failure-notice' ~nec 'chat/~lux/test' (scot %uv 0v6)]
          [soon 'failure-notice' ~nec 'chat/~lux/other' (scot %uv 0v5)]
          [quiet-now 'failure-notice' ~nec 'chat/~lux/test' (scot %uv 0v1)]
      ==
::  A notice from a thread names its channel and holds the channel's window.
::
++  test-a-failure-in-a-thread-tells-the-owner-of-its-channel-and-holds-its-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* first=claimed]  bind:m  (claim-said [thread '0v1' %failure provider-error] ~)
  ;<  ~  bind:m
    (ex-withheld first 0v1 ~[[~nec (told-in 'chat/~lux/test' provider-error) quiet-now]])
  ;<  [* again=claimed]  bind:m
    (claim-next saved.first (add quiet-now ~m1) 0v3 [room '0v3' %failure provider-error])
  (ex-withheld again 0v3 ~)
::  A lasting kind fails in every channel until the owner acts, so its window
::  is the whole bot's: another channel inside six hours tells nobody. The
::  window ends six hours after the notice.
::
++  test-the-owner-is-told-of-a-lasting-kind-once-per-six-hours
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  credits  (text-of %credits)
  =/  soon  (add quiet-now ~m16)
  =/  late  (add quiet-now (sub ~h6 ~s1))
  =/  later  (add quiet-now ~h6)
  ;<  [* first=claimed]  bind:m  (claim-said [room '0v1' %failure credits] ~)
  ;<  ~  bind:m
    (ex-withheld first 0v1 ~[[~nec (told-in 'chat/~lux/test' credits) quiet-now]])
  ;<  [* elsewhere=claimed]  bind:m
    (claim-next saved.first soon 0v3 [other '0v3' %failure credits])
  ;<  ~  bind:m  (ex-withheld elsewhere 0v3 ~)
  ;<  [* again=claimed]  bind:m
    (claim-next saved.elsewhere late 0v4 [third '0v4' %failure credits])
  ;<  ~  bind:m  (ex-withheld again 0v4 ~)
  ;<  [* after=claimed]  bind:m
    (claim-next saved.again later 0v5 [other '0v5' %failure credits])
  ;<  ~  bind:m
    (ex-withheld after 0v5 ~[[~nec (told-in 'chat/~lux/other' credits) later]])
  %+  ex-equal  !>((owner-notes saved.after))
  !>  :~  [later 'failure-notice' ~nec 'credits' (scot %uv 0v5)]
          [quiet-now 'failure-notice' ~nec 'credits' (scot %uv 0v1)]
      ==
::  Each lasting kind has its own window.
::
++  test-another-lasting-kind-inside-a-window-tells-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  soon  (add quiet-now ~m1)
  ;<  [* first=claimed]  bind:m  (claim-said [room '0v1' %failure (text-of %credits)] ~)
  ;<  [* again=claimed]  bind:m
    (claim-next saved.first soon 0v3 [other '0v3' %failure (text-of %authentication)])
  ;<  ~  bind:m
    %^  ex-withheld  again  0v3
    ~[[~nec (told-in 'chat/~lux/other' (text-of %authentication)) soon]]
  %+  ex-equal  !>((owner-notes saved.again))
  !>  :~  [soon 'failure-notice' ~nec 'authentication' (scot %uv 0v3)]
          [quiet-now 'failure-notice' ~nec 'credits' (scot %uv 0v1)]
      ==
::  A lasting kind's window holds no channel's window, so a channel-window
::  kind keeps its own windows, per channel, while a lasting one is live.
::
++  test-a-lasting-window-leaves-the-channel-windows-alone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  credits  (text-of %credits)
  =/  one  (add quiet-now ~m1)
  =/  two  (add quiet-now ~m2)
  =/  soon  (add one (sub ~m15 ~s1))
  =/  later  (add one ~m15)
  ;<  [* first=claimed]  bind:m  (claim-said [room '0v1' %failure credits] ~)
  ;<  [* here=claimed]  bind:m
    (claim-next saved.first one 0v3 [room '0v3' %failure provider-error])
  ;<  ~  bind:m
    (ex-withheld here 0v3 ~[[~nec (told-in 'chat/~lux/test' provider-error) one]])
  ;<  [* elsewhere=claimed]  bind:m
    (claim-next saved.here two 0v4 [other '0v4' %failure provider-error])
  ;<  ~  bind:m
    (ex-withheld elsewhere 0v4 ~[[~nec (told-in 'chat/~lux/other' provider-error) two]])
  ;<  [* again=claimed]  bind:m
    (claim-next saved.elsewhere soon 0v5 [room '0v5' %failure provider-error])
  ;<  ~  bind:m  (ex-withheld again 0v5 ~)
  ;<  [* after=claimed]  bind:m
    (claim-next saved.again later 0v6 [room '0v6' %failure provider-error])
  ;<  ~  bind:m
    (ex-withheld after 0v6 ~[[~nec (told-in 'chat/~lux/test' provider-error) later]])
  %+  ex-equal  !>((owner-notes saved.after))
  !>  :~  [later 'failure-notice' ~nec 'chat/~lux/test' (scot %uv 0v6)]
          [two 'failure-notice' ~nec 'chat/~lux/other' (scot %uv 0v4)]
          [one 'failure-notice' ~nec 'chat/~lux/test' (scot %uv 0v3)]
          [quiet-now 'failure-notice' ~nec 'credits' (scot %uv 0v1)]
      ==
::  A channel's window holds no lasting kind's window.
::
++  test-a-channel-window-leaves-a-lasting-kind-alone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  soon  (add quiet-now ~m1)
  ;<  [* first=claimed]  bind:m  (claim-said [room '0v1' %failure provider-error] ~)
  ;<  [* again=claimed]  bind:m
    (claim-next saved.first soon 0v3 [room '0v3' %failure (text-of %credits)])
  (ex-withheld again 0v3 ~[[~nec (told-in 'chat/~lux/test' (text-of %credits)) soon]])
::  A lasting kind in a thread names the thread's channel and holds the
::  whole bot's window.
::
++  test-a-lasting-kind-in-a-thread-holds-the-whole-bots-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  credits  (text-of %credits)
  ;<  [* first=claimed]  bind:m  (claim-said [thread '0v1' %failure credits] ~)
  ;<  ~  bind:m
    (ex-withheld first 0v1 ~[[~nec (told-in 'chat/~lux/test' credits) quiet-now]])
  ;<  ~  bind:m
    %+  ex-equal  !>((owner-notes saved.first))
    !>(~[[quiet-now 'failure-notice' ~nec 'credits' (scot %uv 0v1)]])
  ;<  [* again=claimed]  bind:m
    (claim-next saved.first (add quiet-now ~m16) 0v3 [other '0v3' %failure credits])
  (ex-withheld again 0v3 ~)
::  The DM goes to the owner and names whoever asked.
::
++  test-the-owner-is-told-who-asked
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (quiet-saved room)
  ;<  [* out=claimed]  bind:m
    %:  claim-at
      s(policy [& `~bus ~ %mentions (silt ~[~nec]) ~ ~ ~ & ~ ~])
      quiet-now
      (pending-ledger [room '0v1' %failure provider-error] |)
      0v1
      ~
    ==
  (ex-withheld out 0v1 ~[[~bus (told-in 'chat/~lux/test' provider-error) quiet-now]])
::  Without an owner, nobody else can be told, so the notice is posted.
::
++  test-with-no-owner-a-failure-on-a-mention-is-posted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (quiet-saved room)
  ;<  [* out=claimed]  bind:m
    %:  claim-at
      s(policy [& ~ ~ %mentions (silt ~[~nec]) ~ ~ ~ & ~ ~])
      quiet-now
      (pending-ledger [room '0v1' %failure provider-error] |)
      0v1
      ~
    ==
  (ex-sent out)
::  A body an older build wrote with a text that has since changed is posted.
::
++  test-a-failure-text-that-is-no-longer-current-is-posted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* out=claimed]  bind:m
    (claim-said [room '0v1' %failure 'The model provider rejected the request.'] ~)
  (ex-sent out)
::
++  test-a-withheld-failure-is-abandoned-and-a-later-reply-is-delivered
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room '0v1' %failure provider-error] ~)
  =/  [abandoned=state:hh result=(each json @t)]  (applied db (abandoned-as withheld-reason))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate abandoned ~))
  ;<  caz=(list card)  bind:m  (hand-result /hand/resolve/0v1 result)
  ;<  ~  bind:m  (ex-equal !>((owner-dms caz)) !>(`(list notified)`~))
  (later-delivered caz abandoned)
::  The claim's result was delayed past a reload; recovery takes the claim,
::  and the owner is told once. The original result arriving after the
::  window tells nobody and changes nothing.
::
++  test-recovery-of-a-lost-claim-result-tells-the-owner-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [db=state:hh original=(each json @t)]
    (applied (pending-ledger [room '0v1' %failure provider-error] |) [%claim 'tlon' 0v1 'harness-tlon'])
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  connected
  ;<  caz=(list card)  bind:m  (reload (quiet-saved room) db)
  ;<  ~  bind:m  (ex-equal !>((receipts caz)) !>(`(list action:hh)`~[(abandoned-as withheld-reason)]))
  ;<  ~  bind:m  (ex-equal !>((published caz)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((owner-dms caz))
    !>(`(list notified)`~[[~nec (told-in 'chat/~lux/test' provider-error) quiet-now]])
  ;<  before=state-14:t  bind:m  saved
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add quiet-now ~m16))))
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/hand/claim/0v1 ~zod %harness] [& /hands/tlon-claim])))
  ;<  late=(list card)  bind:m  (hand-result /hand/claim/0v1 original)
  ;<  after=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((owner-dms late)) !>(`(list notified)`~))
  ;<  ~  bind:m  (ex-equal !>((receipts late)) !>(`(list action:hh)`~))
  ;<  ~  bind:m  (ex-equal !>((published late)) !>(|))
  %+  ex-equal  !>([deliveries notices last-sent]:after)
  !>([deliveries notices last-sent]:before)
::  Recovery sends the abandonment again with the saved reason and never
::  tells the owner again, even once the window and its entry are gone, the
::  owner is removed or the conversation is retired. The failure is of a
::  lasting kind, recovered past its six-hour window.
::
++  test-recovery-of-a-withheld-failure-keeps-its-reason-and-tells-nobody
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room '0v1' %failure (text-of %credits)] ~)
  =/  s  saved.out
  =/  recovered
    |=  s=state-14:t
    =/  n  (mare ,~)
    ^-  form:n
    ;<  ~  bind:n  (jab-bowl |=(b=bowl b(now (add quiet-now ~h7))))
    ;<  caz=(list card)  bind:n  (reload s db)
    ;<  ~  bind:n
      (ex-equal !>((receipts caz)) !>(`(list action:hh)`~[(abandoned-as withheld-reason)]))
    ;<  ~  bind:n  (ex-equal !>((published caz)) !>(|))
    (ex-equal !>((owner-dms caz)) !>(`(list notified)`~))
  ;<  ~  bind:m  (recovered s)
  ;<  ~  bind:m  (recovered s(notices ~))
  ;<  ~  bind:m  (recovered s(policy [& ~ ~ %mentions (silt ~[~nec]) ~ ~ ~ & ~ ~]))
  (recovered s(lanes ~))
::  Neither a refused abandonment, head facts nor the original claim result
::  arriving again tells the owner again, after the window too.
::
++  test-a-withheld-failure-tells-the-owner-only-when-claimed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [db=state:hh out=claimed]  bind:m  (claim-said [room '0v1' %failure provider-error] ~)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add quiet-now ~h1))))
  ;<  refused=(list card)  bind:m  (hand-result /hand/resolve/0v1 [%| 'Wrong hand or stale recovery attempt'])
  ;<  ~  bind:m
    (ex-equal !>((receipts refused)) !>(`(list action:hh)`~[(abandoned-as withheld-reason)]))
  ;<  first=(list card)  bind:m  head-fact
  ;<  second=(list card)  bind:m  head-fact
  ;<  ~  bind:m  (ex-equal !>((receipts (weld first second))) !>(`(list action:hh)`~))
  =/  original
    result:(applied (pending-ledger [room '0v1' %failure provider-error] |) [%claim 'tlon' 0v1 'harness-tlon'])
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/hand/claim/0v1 ~zod %harness] [& /hands/tlon-claim])))
  ;<  late=(list card)  bind:m  (hand-result /hand/claim/0v1 original)
  ;<  ~  bind:m  (ex-equal !>((receipts late)) !>(`(list action:hh)`~))
  =/  all  :(weld refused first second late)
  ;<  ~  bind:m  (ex-equal !>((published all)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((owner-dms all)) !>(`(list notified)`~))
  ;<  s=state-14:t  bind:m  saved
  (ex-equal !>((~(get by deliveries.s) 0v1)) !>(`(unit delivery:t)``[1 %claim %uncertain 'owner-notice' ~]))
::  Messenger rejected the DM: it is reported, the window is spent, and the
::  channel post stays withheld.
::
++  test-a-rejected-owner-notice-is-reported-and-spends-the-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* out=claimed]  bind:m  (claim-said [room '0v1' %failure provider-error] ~)
  =/  trace=tang  ~[leaf+"rejected"]
  ;<  caz=(list card)  bind:m
    (do-agent /failure-notice/(scot %uv 0v1) [~zod %chat] [%poke-ack `trace])
  ;<  =bowl  bind:m  get-bowl
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~[(crash:observe bowl %failure-notice trace)]))
  ;<  ~  bind:m
    %+  ex-equal  !>(error.s)
    !>('Messenger rejected a failure notice to the owner; inspect the ship log.')
  ;<  ~  bind:m
    (ex-equal !>((~(get by deliveries.s) 0v1)) !>(`(unit delivery:t)``[1 %claim %uncertain 'owner-notice' ~]))
  ;<  ~  bind:m  (ex-equal !>((lent (owner-notes s))) !>(1))
  ;<  [* again=claimed]  bind:m
    (claim-next s (add quiet-now ~m1) 0v3 [room '0v3' %failure provider-error])
  (ex-withheld again 0v3 ~)
::  Recovery can take two lost claim results in one event; each DM has its
::  own message id.
::
++  test-two-owner-notices-in-one-event-have-distinct-ids
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  *state:hh
  =.  db
    %=  db
        bindings
      %-  my
      :~  ['binding' ['tlon' 'chat/~lux/test' 'room' ~['*'] &]]
          ['binding-2' ['tlon' 'chat/~lux/other' 'other' ~['*'] &]]
      ==
        observations
      %-  my
      :~  [0v1 ['binding' '0v1' '~nec' 'hello' ~2026.10.1 %failed]]
          [0v2 ['binding-2' '0v2' '~nec' 'hello' ~2026.10.1 %failed]]
      ==
        outbox
      %-  my
      :~  [0v1 [0v1 'binding' 'tlon' 'chat/~lux/test' 'room' %failure provider-error %pending '' '' ~]]
          [0v2 [0v2 'binding-2' 'tlon' 'chat/~lux/other' 'other' %failure provider-error %pending '' '' ~]]
      ==
    ==
  =.  db  db:(applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =.  db  db:(applied db [%claim 'tlon' 0v2 'harness-tlon'])
  =/  s  (quiet-saved room)
  =.  s
    %=  s
      lanes  (my ~[['room' [room 1 ~]] ['other' [other 1 ~]]])
      routes  (my ~[['room' ['binding' %ready]] ['other' ['binding-2' %ready]]])
      deliveries  (my ~[[0v1 [0 %claim %uncertain '' ~]] [0v2 [0 %claim %uncertain '' ~]]])
    ==
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  connected
  ;<  caz=(list card)  bind:m  (reload s db)
  =/  told  (owner-dms caz)
  ;<  ~  bind:m
    %+  ex-equal  !>((silt (turn told |=(notified [to content]))))
    !>  %-  silt
        :~  [~nec (told-in 'chat/~lux/test' provider-error)]
            [~nec (told-in 'chat/~lux/other' provider-error)]
        ==
  (ex-equal !>(~(wyt in (silt (turn told |=(notified id))))) !>(2))
::  A failed delivery the owner retries supersedes the abandonment of its
::  withheld notice: the stale entry is dropped, a fresh claim goes out, and
::  its result is a new attempt, abandoned at that attempt (3: the
::  resolution and the claim each advance it). Past the window, the owner is
::  told again.
::
++  test-a-retried-owner-notice-is-claimed-and-handled-afresh
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =said  [room '0v1' %failure provider-error]
  ;<  [db=state:hh out=claimed]  bind:m
    (claim-at (quiet-saved room) quiet-now (lone-ledger 0v1 said) 0v1 ~)
  ;<  ~  bind:m
    (ex-withheld out 0v1 ~[[~nec (told-in 'chat/~lux/test' provider-error) quiet-now]])
  =/  failed  (applied db [%resolve 'tlon' 0v1 1 %failed '' 'Marked failed'])
  =/  retried  (applied db.failed [%retry 'tlon' 0v1])
  ;<  ~  bind:m  (ex-equal !>(-.result.retried) !>(&))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate db.retried ~))
  ;<  claims=(list card)  bind:m  head-fact
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m
    %+  ex-equal  !>((receipts claims))
    !>(`(list action:hh)`~[[%claim 'tlon' 0v1 'harness-tlon']])
  ;<  ~  bind:m
    (ex-equal !>((~(get by deliveries.s) 0v1)) !>(`(unit delivery:t)``[0 %claim %uncertain '' `room]))
  =/  later  (add quiet-now ~m16)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now later)))
  =/  [taken=state:hh claim=(each json @t)]  (applied db.retried [%claim 'tlon' 0v1 'harness-tlon'])
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken ~))
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/hand/claim/0v1 ~zod %harness] [& /hands/tlon-claim])))
  ;<  caz=(list card)  bind:m  (hand-result /hand/claim/0v1 claim)
  ;<  after=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((published caz)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((receipts caz))
    !>(`(list action:hh)`~[[%resolve 'tlon' 0v1 3 %abandoned '' withheld-reason]])
  ;<  ~  bind:m
    %+  ex-equal  !>((owner-dms caz))
    !>(`(list notified)`~[[~nec (told-in 'chat/~lux/test' provider-error) later]])
  %+  ex-equal  !>((~(get by deliveries.after) 0v1))
  !>(`(unit delivery:t)``[3 %claim %uncertain 'owner-notice' ~])
::  The owner's DMs and the publications among .caz, in order, each with its
::  message stamp.
::
++  stamped
  |=  caz=(list card)
  ^-  (list [publication=? sent=@da])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass * %agent [@ ?(%chat %channels)] %poke *] c)  ~
  =/  publication  ?=([%publish *] p.c)
  ?:  ?=(%chat-dm-action-2 p.cage.task.q.c)
    =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
    ?>  ?=(%add -.q.q.act)
    `[publication q.p.q.act]
  ?.  ?=(%channel-action-2 p.cage.task.q.c)  ~
  =/  act  ;;([%channel * %post %add e=essay:v10:dv] q.q.cage.task.q.c)
  `[publication sent.e.act]
::  Recovery tells the owner of one lost claim result and publishes another,
::  for another channel, in one event: each has its own stamp, in order.
::
++  test-an-owner-notice-and-a-publication-in-one-event-have-ordered-stamps
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  *state:hh
  =.  db
    %=  db
        bindings
      %-  my
      :~  ['binding' ['tlon' 'chat/~lux/test' 'room' ~['*'] &]]
          ['binding-2' ['tlon' 'chat/~lux/other' 'other' ~['*'] &]]
      ==
        observations
      %-  my
      :~  [0v1 ['binding-2' '0v1' '~nec' 'hello' ~2026.10.1 %completed]]
          [0v2 ['binding' '0v2' '~nec' 'hello' ~2026.10.1 %failed]]
      ==
        outbox
      %-  my
      :~  [0v1 [0v1 'binding-2' 'tlon' 'chat/~lux/other' 'other' %reply 'Answer' %pending '' '' ~]]
          [0v2 [0v2 'binding' 'tlon' 'chat/~lux/test' 'room' %failure provider-error %pending '' '' ~]]
      ==
    ==
  =.  db  db:(applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =.  db  db:(applied db [%claim 'tlon' 0v2 'harness-tlon'])
  =/  s  (quiet-saved room)
  =.  s
    %=  s
      lanes  (my ~[['room' [room 1 ~]] ['other' [other 1 ~]]])
      routes  (my ~[['room' ['binding' %ready]] ['other' ['binding-2' %ready]]])
      deliveries  (my ~[[0v1 [0 %claim %uncertain '' ~]] [0v2 [0 %claim %uncertain '' ~]]])
    ==
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  connected
  ;<  caz=(list card)  bind:m  (reload s db)
  =/  order  (stamped caz)
  ;<  ~  bind:m  (ex-equal !>((turn order head)) !>(`(list ?)`~[| &]))
  =/  stamps  (turn order tail)
  (ex-equal !>((lth (snag 0 stamps) (snag 1 stamps))) !>(&))
::  Model lists. Model ids are text a provider controls; each line of this
::  one would mean something as Markdown or in Messenger.
::
++  model-list
  %-  joined
  :~  'Models from openrouter:'
      'openrouter/**bold**'
      'openrouter/_slanted_'
      'openrouter/`code`'
      'openrouter/[link](https://example.test)'
      'openrouter/![image](https://example.test/i.png)'
      'openrouter/https://example.test/page'
      'openrouter/~nec'
      'openrouter/# heading'
      'openrouter/> quote'
  ==
++  joined
  |=  rows=(list @t)
  ^-  @t
  ?~  rows  ''
  (rap 3 [i.rows (turn t.rows |=(row=@t (cat 3 '\0a' row)))])
::  The head grants the claim on .said's reply and the adapter takes the
::  result. Produces the cards it emits.
::
++  claim-cards
  |=  =said
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  db  (pending-ledger said |)
  =/  [taken=state:hh claim=(each json @t)]  (applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =/  =wire  /hand/claim/0v1
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken ~))
  ;<  *  bind:m  (do-load adapter `!>((quiet-saved to.said)))
  ;<  ~  bind:m  connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/tlon-claim])))
  (hand-result wire claim)
::  The head serves no usage scry during dispatch. Only the later wake
::  may read the estimate, and only for the same DM and binding.
::
++  test-dm-dispatch-defers-context-usage-and-drops-stale-wakes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  sent=(list card)  bind:m
    (claim-cards [[%dm ~nec ~] '0v1' %reply 'Answer'])
  ;<  ~  bind:m  (ex-equal !>((lent (dm-posts sent))) !>(1))
  =/  =wire  /context-usage/room/binding/~nec
  =/  wake=card  [%pass wire %arvo %b %wait +(quiet-now)]
  ;<  ~  bind:m  (ex-equal !>((lien sent |=(c=card =(wake c)))) !>(&))
  ;<  stale=(list card)  bind:m  (do-arvo /context-usage/room/old/~nec [%behn %wake ~])
  ;<  other=(list card)  bind:m  (do-arvo /context-usage/room/binding/~lux [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((weld stale other)) !>(~))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness @ %context-usage %room %noun ~] path)
      `!>(`(unit [used=@ud budget=@ud])``[10 100])
    ((quiet-gate *state:hh ~) path)
  ;<  shown=(list card)  bind:m  (do-arvo wire [%behn %wake ~])
  (ex-equal !>(shown) !>(~[(usage:presence ~zod ~nec 10 100)]))
::
::  The content of each DM posted as a publication.
::
++  dm-posts
  |=  caz=(list card)
  ^-  (list story:v9:dv)
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%publish *] %agent [@ %chat] %poke %chat-dm-action-2 *] c)  ~
  =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
  ?>  ?=(%add -.q.q.act)
  `content.essay.q.q.act
::  .content as text, if it is only plain text and line breaks; its verses
::  are lines too.
::
++  plain
  |=  content=story:v9:dv
  ^-  (unit @t)
  =/  texts=(list (unit @t))
    %+  turn  content
    |=  =verse:v9:dv
    ^-  (unit @t)
    ?.  ?=(%inline -.verse)  ~
    =/  parts=(list (unit @t))
      %+  turn  p.verse
      |=  part=inline:v9:dv
      ^-  (unit @t)
      ?@  part  `part
      ?:(?=([%break ~] part) `'\0a' ~)
    ?.  (levy parts |=(u=(unit @t) ?=(^ u)))  ~
    `(rap 3 (turn parts need))
  ?.  (levy texts |=(u=(unit @t) ?=(^ u)))  ~
  `(joined (turn texts need))
::  Harness gives a model list under the event id it reserves. The Tlon hand
::  posts it as it is: plain text, a line break between lines.
::
++  test-a-model-list-is-posted-literally-as-its-lines
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m
    (claim-cards [[%dm ~nec ~] 'models/0v1' %reply model-list])
  =/  posted  (dm-posts caz)
  ;<  ~  bind:m  (ex-equal !>((lent posted)) !>(1))
  ?>  ?=(^ posted)
  (ex-equal !>((plain i.posted)) !>(`model-list))
::  Any other reply is still read as Markdown.
::
++  test-other-replies-are-still-posted-from-markdown
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m
    (claim-cards [[%dm ~nec ~] '0v1' %reply 'A **bold** reply'])
  =/  posted  (dm-posts caz)
  ;<  ~  bind:m  (ex-equal !>((lent posted)) !>(1))
  ?>  ?=(^ posted)
  (ex-equal !>((plain i.posted)) !>(`(unit @t)`~))
::  A scheduled run targeting a notes notebook writes one note to the root
::  folder on %reply, watches /v1/request/<req-id> on poke-ack, and settles
::  %delivered with the created note's id on %ok.
::
++  notes-pokes
  |=  caz=(list card)
  ^-  (list action:v1:notes)
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%publish-notes-poke *] %agent [@ %notes] %poke %notes-action-1 *] c)  ~
  `!<(action:v1:notes q.cage.task.q.c)
::
++  notes-job
  ^-  schedule:cr
  =/  s  *schedule:cr
  s(binding 'binding', actor '~nec', hand 'tlon', kind %prompt, sid 'room', run-sid 'schedule-0v9', destination 'notes/~lux/briefs')
::
++  notes-ledger
  |=  [kind=?(%reply %failure %cancelled) body=@t]
  ^-  state:hh
  =/  =phase:hh
    ?-  kind
      %reply      %completed
      %failure    %failed
      %cancelled  %cancelled
    ==
  =/  db  *state:hh
  %=  db
      bindings
    (my ~[['schedule-0v9' ['tlon' 'notes/~lux/briefs' 'schedule-0v9' ~['~nec'] &]]])
      observations
    (my ~[[0v1 ['schedule-0v9' 'cron-1' '~nec' 'Brief me' ~2026.10.1 phase]]])
      outbox
    (my ~[[0v1 [0v1 'schedule-0v9' 'tlon' 'notes/~lux/briefs' 'schedule-0v9' kind body %pending '' '' ~]]])
  ==
::
++  test-a-scheduled-reply-to-a-notes-notebook-writes-one-note-and-settles
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  book=destination:t  [%notes [~lux %briefs]]
  =/  db  (notes-ledger %reply '# Morning Brief\0a\0aAll systems green.')
  =/  [taken=state:hh claim=(each json @t)]  (applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =/  =wire  /hand/claim/0v1
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken `notes-job))
  ;<  *  bind:m  (do-load adapter `!>((quiet-saved book)))
  ;<  ~  bind:m  connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/tlon-claim])))
  ;<  caz=(list card)  bind:m  (hand-result wire claim)
  =/  pokes  (notes-pokes caz)
  ;<  ~  bind:m  (ex-equal !>((lent pokes)) !>(1))
  ?>  ?=(^ pokes)
  =/  req-id=@uv  (sham [%notes-delivery 0v1 1])
  ;<  ~  bind:m
    %+  ex-equal  !>(i.pokes)
    !>(`action:v1:notes`[req-id %notebook [~lux %briefs] %create-note 42 'Morning Brief' 'All systems green.'])
  ;<  watched=(list card)  bind:m
    (do-agent /publish-notes-poke/0v1/1 [~zod %notes] [%poke-ack ~])
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien watched |=(c=card ?=([%pass [%publish-notes %'0v1' %'1' ~] %agent [@ %notes] %watch *] c))))
    !>(&)
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien watched |=(c=card ?=([%pass [%publish-notes-timeout %'0v1' %'1' ~] %arvo %b %wait @] c))))
    !>(&)
  =/  created=note:notes
    [77 41 42 'Morning Brief' ~ 'All systems green.' ~zod quiet-now ~zod quiet-now 0]
  ::  A %pending response from a slow remote host keeps the watch open until %ok arrives.
  ;<  still=(list card)  bind:m
    (do-agent /publish-notes/0v1/1 [~zod %notes] [%fact %notes-response-1 !>(`response:v1:notes`[req-id %pending %acked])])
  ;<  ~  bind:m  (ex-equal !>(still) !>(~))
  =/  resp=response:v1:notes
    [req-id %ok %update [~lux %briefs] quiet-now [%note 77 %created created]]
  ;<  done=(list card)  bind:m
    (do-agent /publish-notes/0v1/1 [~zod %notes] [%fact %notes-response-1 !>(resp)])
  %+  ex-equal  !>((receipts done))
  !>(`(list action:hh)`~[[%receipt-at 'tlon' 0v1 'harness-tlon' 1 %delivered 'notes/~lux/briefs/77']])
::
++  test-a-notes-delivery-when-the-notebook-is-gone-fails-without-crashing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  book=destination:t  [%notes [~lux %briefs]]
  =/  db  (notes-ledger %reply '# Morning Brief\0aBody')
  =/  [taken=state:hh claim=(each json @t)]  (applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =/  =wire  /hand/claim/0v1
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %notes @ %joined @ @ ~] path)  `!>(|)
    ?:  ?=([%gx @ %notes @ %v0 %notebooks %noun ~] path)
      `!>(`(list notebook-summary:notes)`~)
    ((quiet-gate taken `notes-job) path)
  ;<  *  bind:m  (do-load adapter `!>((quiet-saved book)))
  ;<  ~  bind:m  connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/tlon-claim])))
  ;<  caz=(list card)  bind:m  (hand-result wire claim)
  ;<  ~  bind:m  (ex-equal !>((lent (notes-pokes caz))) !>(0))
  %+  ex-equal  !>((receipts caz))
  !>(`(list action:hh)`~[[%receipt-at 'tlon' 0v1 'harness-tlon' 1 %failed '']])
::
++  test-a-notes-delivery-timeout-leaves-watch-and-settles-uncertain
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  book=destination:t  [%notes [~lux %briefs]]
  =/  db  (notes-ledger %reply '# Slow Brief\0aBody')
  =/  [taken=state:hh claim=(each json @t)]  (applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =/  =wire  /hand/claim/0v1
  =/  req-id=@uv  (sham [%notes-delivery 0v1 1])
  =/  ext=@t  (rap 3 'notes/~lux/briefs/req/' (scot %uv req-id) ~)
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken `notes-job))
  ;<  *  bind:m  (do-load adapter `!>((quiet-saved book)))
  ;<  ~  bind:m  connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/tlon-claim])))
  ;<  *  bind:m  (hand-result wire claim)
  ;<  *  bind:m  (do-agent /publish-notes-poke/0v1/1 [~zod %notes] [%poke-ack ~])
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/publish-notes/0v1/1 ~zod %notes] [& /v1/request/(scot %uv req-id)])))
  ;<  timed=(list card)  bind:m  (do-arvo /publish-notes-timeout/0v1/1 [%behn %wake ~])
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien timed |=(c=card ?=([%pass [%publish-notes %'0v1' %'1' ~] %agent [@ %notes] %leave ~] c))))
    !>(&)
  ;<  ~  bind:m
    %+  ex-equal  !>((receipts timed))
    !>(`(list action:hh)`~[[%receipt-at 'tlon' 0v1 'harness-tlon' 1 %uncertain ext]])
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m
    %+  ex-equal  !>(error.s)
    !>('Notes did not confirm a publication in time; inspect the notebook before retrying.')
  ::  A late %fact on a lingering watch after settlement emits %leave and writes no second receipt or note.
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/publish-notes/0v1/1 ~zod %notes] [& /v1/request/(scot %uv req-id)])))
  ;<  late=(list card)  bind:m
    (do-agent /publish-notes/0v1/1 [~zod %notes] [%fact %notes-response-1 !>(`response:v1:notes`[req-id %pending %acked])])
  ;<  ~  bind:m  (ex-equal !>((receipts late)) !>(`(list action:hh)`~))
  %+  ex-equal
    !>((lien late |=(c=card ?=([%pass [%publish-notes %'0v1' %'1' ~] %agent [@ %notes] %leave ~] c))))
  !>(&)
::
++  test-a-notes-delivery-reloaded-in-flight-settles-uncertain-and-never-rewrites
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  book=destination:t  [%notes [~lux %briefs]]
  =/  db  (notes-ledger %reply '# Brief\0aBody')
  =/  [taken=state:hh *]  (applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =/  s  (quiet-saved book)
  =.  deliveries.s  (my ~[[0v1 [1 %send %uncertain 'notes/~lux/briefs/req/0v1' `book]]])
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken `notes-job))
  ;<  loaded=(list card)  bind:m  (do-load adapter `!>(s))
  ;<  booted=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  *  bind:m  (do-agent /publications [~zod %channels] [%watch-ack ~])
  ;<  acked=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  =/  caz=(list card)  (weld (weld loaded booted) acked)
  ;<  ~  bind:m  (ex-equal !>((lent (notes-pokes caz))) !>(0))
  %+  ex-equal  !>((receipts caz))
  !>(`(list action:hh)`~[[%receipt-at 'tlon' 0v1 'harness-tlon' 1 %uncertain 'notes/~lux/briefs/req/0v1']])
::
++  test-a-failed-notes-run-with-a-failure-destination-posts-there-not-to-notes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  book=destination:t  [%notes [~lux %briefs]]
  =/  db  (notes-ledger %failure 'Provider timed out.')
  =/  [taken=state:hh claim=(each json @t)]  (applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =/  s  (quiet-saved book)
  =.  names.automation.s  (my ~[[0v9 [~ ~ ~ ~ `room]]])
  =/  =wire  /hand/claim/0v1
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken `notes-job))
  ;<  *  bind:m  (do-load adapter `!>(s))
  ;<  ~  bind:m  connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/tlon-claim])))
  ;<  caz=(list card)  bind:m  (hand-result wire claim)
  ;<  ~  bind:m  (ex-equal !>((lent (notes-pokes caz))) !>(0))
  %+  ex-equal
    !>((lien caz |=(c=card ?=([%pass [%publish *] %agent [@ %channels] %poke %channel-action-2 *] c))))
  !>(&)
::
++  test-a-failed-notes-run-without-a-failure-destination-defaults-to-owner-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  book=destination:t  [%notes [~lux %briefs]]
  =/  db  (notes-ledger %cancelled 'Cancelled by owner.')
  =/  [taken=state:hh claim=(each json @t)]  (applied db [%claim 'tlon' 0v1 'harness-tlon'])
  =/  =wire  /hand/claim/0v1
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now quiet-now))
  ;<  ~  bind:m  (set-scry-gate (quiet-gate taken `notes-job))
  ;<  *  bind:m  (do-load adapter `!>((quiet-saved book)))
  ;<  ~  bind:m  connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/tlon-claim])))
  ;<  caz=(list card)  bind:m  (hand-result wire claim)
  ;<  ~  bind:m  (ex-equal !>((lent (notes-pokes caz))) !>(0))
  (ex-equal !>((lent (dm-posts caz))) !>(1))
--
