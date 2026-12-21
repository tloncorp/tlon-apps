::  Approval requests: a ship without access that writes to the bot opens
::  one request per place, and the owner is sent one card for it. Full
::  adapter, synthetic scries only; no emitted cards are executed.
::  -test /=harness=/tests-integration/harness-tlon-approvals
/-  cr=harness-cron, t=harness-tlon, ad=harness-adapter, h=harness, g=groups-ver,
    a=activity-ver, hh=harness-hand, dv=channels-ver, cv=chat-ver
/+  restore=harness-restore
/+  *test-agent, policy-lib=harness-tlon-policy, hj=harness-json,
    story=harness-tlon-story, ht=harness-tools, ask=harness-tlon-approval,
    continuity=harness-tlon-continuity, hd=harness-hand
/=  adapter  /app/harness-tlon
/=  sigs  /tests-integration/harness-tlon-signed
/=  channel-read  /tests-integration/harness-tlon-channel-read
|%
++  room-nest  `nest:dv`[%chat ~lux %test]
++  off-nest  `nest:dv`[%chat ~lux %quiet]
++  open-nest  `nest:dv`[%chat ~lux %open]
++  all-nest  `nest:dv`[%chat ~lux %busy]
++  left-nest  `nest:dv`[%chat ~lux %gone]
++  start  ~2026.9.10
++  comet  `@p`(bex 100)
++  later  ~2026.9.10..00.10.00
::  ~nec owns the bot; ~bus holds its DM. ~dev and ~bel have no access, and
::  the bot blocks ~bel.
::
++  fixture
  ^-  state-14:t
  =/  s=state-14:t  *state-14:t
  =.  owner-initialized.s  1
  =.  activity-through.s  ~2026.9.9
  =.  policy.s
    :*  &  `~nec  ~  %mentions  ~
        %-  my
        :~  [room-nest [%mentions |]]
            [off-nest [%off |]]
            [open-nest [%mentions &]]
            [all-nest [%all |]]
        ==
        (silt ~[~bus])
        ~
        &
        ~
        ~
    ==
  s
++  room-group
  ^-  group:v9:g
  =/  group  *group:v9:g
  =.  seats.group
    %-  malt
    %+  turn  `(list @p)`~[~bus ~dev ~bel]
    |=(who=@p [who `seat:v9:g`[~ ~2026.9.9]])
  =/  room  *channel:v9:g
  =.  title.meta.room  'Room'
  =.  title.meta.group  'Lux group'
  %=  group
    channels
      %-  my
      :~  [room-nest room]
          [off-nest *channel:v9:g]
          [open-nest *channel:v9:g]
          [all-nest *channel:v9:g]
      ==
  ==
++  head-connected
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/head our.b %harness] [& /hand-events]))
++  mention
  |=  [who=@p nest=nest:dv at=@da]
  ^-  incoming-event:v8:a
  [%post [[who at] at] nest [~lux %test] ~[[%inline ~['hello there']]] &]
++  unmentioned
  |=  [who=@p nest=nest:dv at=@da]
  ^-  incoming-event:v8:a
  [%post [[who at] at] nest [~lux %test] ~[[%inline ~['just chatting']]] |]
::  A reply in the thread of the bot's own post, which addresses the bot.
::
++  reply
  |=  [who=@p nest=nest:dv at=@da]
  ^-  incoming-event:v8:a
  =/  parent  ~2026.9.9..10.00.00
  [%reply [[who at] at] [[~zod parent] parent] nest [~lux %test] ~[[%inline ~['and also']]] |]
++  dm
  |=  [who=@p at=@da]
  ^-  incoming-event:v8:a
  [%dm-post [[who at] at] [%ship who] ~[[%inline ~['hello from a stranger']]] |]
::  ~dev's pending invitation, as local %chat holds it
::
++  invited
  ^-  paged-writs:v7:cv
  =/  w  *writ:v7:cv
  =/  at  ~2026.9.9..12.00.00
  =/  =writ:v7:cv
    [-.w(id [~dev at], time at) +.w(content ~[[%inline ~['may I ask you something?']]], author ~dev, sent at)]
  :_  [~ ~ 0 0]
  (gas:on:writs:v7:cv ~ ~[[at %& writ]])
++  stream
  |=  events=(list [at=@da event=incoming-event:v8:a])
  ^-  stream:v10:a
  %+  roll  events
  |=  [[at=@da event=incoming-event:v8:a] =stream:v10:a]
  (put:on-stream:v10:a stream at [event | |])
++  scries
  |=  events=stream:v10:a
  |=  =path
  ^-  (unit vase)
  =/  native  (answer:channel-read channel-state path)
  ?^  native  u.native
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ::  harness-tlon-steward covers the Steward lease.
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
  ::  Of the DMs only ~dev's and the comet's are on the ship.
  ?:  ?=([%gu @ %chat @ %dm %'~dev' ~] path)  `!>(&)
  ?:  &(?=([%gu @ %chat @ %dm @ ~] path) =((scot %p comet) i.t.t.t.t.t.path))  `!>(&)
  ?:  ?=([%gu @ %chat @ %dm @ ~] path)  `!>(|)
  ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([who=@p *] &))
  ::  The bot holds no group invites.
  ?:  ?=([%gx @ %groups @ %v1 %foreigns %noun ~] path)  `!>(*foreigns:v8:g)
  ::  No group is read on its own, so no speaker is alone with the bot.
  ?:  ?=([%gu @ %groups @ %groups @ @ ~] path)  `!>(|)
  ?:  (lien path |=(part=@ta =(%groups part)))  `!>((my ~[[[~lux %test] room-group]]))
  ?:  (lien path |=(part=@ta =(%cron-session part)))  `!>(~)
  ?:  =(%$ (rear path))  `!>(&)
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>((silt ~[~dev comet]))
  ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>((silt ~[~bel]))
  ?:  ?=([%gx @ %chat @ %v4 %dm %'~dev' %writs %newest *] path)  `!>(invited)
  ?:  ?=([%gx @ %activity @ %v6 %all %noun ~] path)  `!>(events)
  ::  Only the owner's posts in .room-nest have signed native copies.
  =/  signed  (answer:sigs events path)
  ?^  signed  signed
  ?:  ?=([%gx @ %channels @ %v4 @ @ @ %posts *] path)
    `!>(*paged-posts:v9:dv)
  ?:  ?=([%gx @ %channels @ %v5 @ @ @ %posts *] path)
    `!>(*paged-posts:v10:dv)
  ?:  ?=([%gx @ %chat @ %v4 %dm @ %writs %older *] path)  `!>(*paged-writs:v7:cv)
  ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)  `!>(`json`[%a ~])
  ?:  ?=([%gx @ %harness @ %proactive-owner %noun ~] path)  `!>(`(unit @p)`~)
  ?:  ?=([%gx @ %harness @ %defaults %json ~] path)
    `!>((config-json:hj %*(. *config:h tools ~[%web])))
  ~
::  The bot is in every channel of ~lux/test's but .left-nest, and each
::  names ~lux/test in its permissions.
::
++  channel-state
  ^-  native:channel-read
  :^  &  &
    %-  malt
    %+  turn  `(list nest:dv)`~[room-nest off-nest open-nest all-nest]
    |=(=nest:dv [nest `flag:g`[~lux %test]])
  ~
++  boot
  |=  [saved=state-14:t now=@da events=stream:v10:a]
  (boot-seeded saved now events (shax 'approvals'))
++  boot-seeded
  |=  [saved=state-14:t now=@da events=stream:v10:a eny=@uvJ]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now, eny eny))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m  (set-scry-gate (scries events))
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ;<  ~  bind:m  head-connected
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  head-connected
::  Load .saved at .now, then deliver .events through Activity catch-up.
::
++  admit
  |=  [saved=state-14:t now=@da events=(list [@da incoming-event:v8:a])]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  (admit-seeded saved now events (shax 'approvals'))
++  admit-seeded
  |=  [saved=state-14:t now=@da events=(list [@da incoming-event:v8:a]) eny=@uvJ]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  ;<  ~  bind:m  (boot-seeded saved now (stream events) eny)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  Load .saved at .now with %chat holding .invited's invitations, or not
::  running, and fire the maintenance wake as the only event after the load:
::  Activity is already subscribed.
::
++  wake
  |=  [saved=state-14:t now=@da invited=(unit (set @p))]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now, eny (shax 'approvals')))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/activity ~zod %activity] [& /v6])))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  &(?=(~ invited) ?=([%gu @ %chat @ %$ ~] path))  `!>(|)
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  ?~(invited ~ `!>(u.invited))
    ((scries *stream:v10:a) path)
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ;<  ~  bind:m  head-connected
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  Load .saved, then save .next through the policy endpoint.
::
++  configure
  |=  [saved=state-14:t next=policy:t]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  ;<  ~  bind:m  (boot saved later *stream:v10:a)
  ;<  caz=(list card)  bind:m
    %+  do-poke  %noun
    !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/configure' `(policy-json:policy-lib next)])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  As +configure, with Activity connected, so that only requests set the
::  maintenance wake.
::
++  configure-live
  |=  [saved=state-14:t next=policy:t]
  =/  m  (mare ,state-14:t)
  ^-  form:m
  ;<  ~  bind:m  (boot saved later *stream:v10:a)
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  *  bind:m
    %+  do-poke  %noun
    !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/configure' `(policy-json:policy-lib next)])
  ;<  =vase  bind:m  get-save
  (pure:m !<(state-14:t vase))
::  Load .saved, then hear from %channels that the bot left .nest.
::
++  leave
  |=  [saved=state-14:t nest=nest:dv]
  =/  m  (mare ,state-14:t)
  ^-  form:m
  ;<  ~  bind:m  (boot saved later *stream:v10:a)
  ;<  *  bind:m
    %^  do-agent  /publications  [~zod %channels]
    [%fact %channel-response-4 !>(`r-channels:v9:dv`[nest %leave ~])]
  ;<  =vase  bind:m  get-save
  (pure:m !<(state-14:t vase))
::  The cards sent: to whom, their text and their blob.
::
++  sent
  |=  caz=(list card)
  ^-  (list [to=@p text=@t blob=@t])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%approval @ @ *] %agent [@ %chat] %poke *] c)  ~
  =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
  ?>  ?=(%add -.q.q.act)
  `[p.act (story-to-text:story content.essay.q.q.act) (need blob.essay.q.q.act)]
::  The notices that the queue is full: to whom and their text.
::
++  full
  |=  caz=(list card)
  ^-  (list [to=@p text=@t])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%approval-full @ ~] %agent [@ %chat] %poke *] c)  ~
  =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
  ?>  ?=(%add -.q.q.act)
  `[p.act (story-to-text:story content.essay.q.q.act)]
::  The DM invitations declined.
::
++  declined
  |=  caz=(list card)
  ^-  (list [@p ?])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%invite %decline @ ~] %agent [@ %chat] %poke %chat-dm-rsvp *] c)  ~
  `!<([@p ?] q.cage.task.q.c)
::  Every answer to a DM invitation, by any wire.
::
++  rsvps
  |=  caz=(list card)
  ^-  (list [@p ?])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass * %agent [@ %chat] %poke %chat-dm-rsvp *] c)  ~
  `!<([@p ?] q.cage.task.q.c)
::  +dm-effects: what the cards do to DMs, in dispatch order, each with its
::  ship: decline or accept an invitation, post a message from a tool call,
::  or change it otherwise
::
++  dm-effects
  |=  caz=(list card)
  ^-  (list [@tas @p])
  %+  murn  caz
  |=  c=card
  ?:  ?=([%pass * %agent [@ %chat] %poke %chat-dm-rsvp *] c)
    =/  [who=@p ok=?]  !<([@p ?] q.cage.task.q.c)
    `[?:(ok %accept %decline) who]
  ?.  ?=([%pass [%tlon-tool *] %agent [@ %chat] %poke %chat-dm-action-2 *] c)  ~
  =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
  `[?:(?=(%add -.q.q.act) %post %other) p.act]
::  +call-tool: load .saved at .now, then run an authorized Tlon tool call
::  with .args
::
++  call-tool
  |=  [saved=state-14:t now=@da args=@t]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  call=tool-call:h  ['call-1' 'tlon' args]
  ;<  ~  bind:m  (boot saved now *stream:v10:a)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %harness @ %tool-call *] path)
      `!>(`(unit tool-authority:ad)``[call ~])
    ((scries *stream:v10:a) path)
  ;<  caz=(list card)  bind:m
    (do-poke %harness-tool !>(`tool-request:ad`['sid' 0 call]))
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  .saved with .count requests in place of its own, from planets with no
::  access, each in .room-nest, opened at .at.
::
++  crowd
  |=  [saved=state-14:t count=@ud at=@da]
  ^-  state-14:t
  %=    saved
      approvals
    %+  roll  (gulf 1 count)
    |=  [n=@ud =approvals:t]
    (open:ask approvals (cat 3 'c' (crip (a-co:co n))) [`@p`(add 0x1.0000 n) [%place `room-nest] at])
  ==
::  ~dev's DM and four other channels: as many requests as a ship may hold.
::
++  busy-dev
  ^-  state-14:t
  =/  s  fixture
  =.  approvals.s
    %+  roll  (gulf 1 4)
    |=  [n=@ud =approvals:t]
    =/  nest=nest:dv  [%chat ~lux `@tas`(crip (weld "other" (a-co:co n)))]
    (open:ask approvals (cat 3 'c' (crip (a-co:co n))) [~dev [%place `nest] ~2026.9.9..12.00.00])
  s(approvals (open:ask approvals.s 'd0' [~dev [%place ~] ~2026.9.9..12.00.00]))
::  Open requests by ship and place.
::
++  open
  |=  s=state-14:t
  ^-  (set [@p place:t])
  %-  silt
  %+  murn  ~(tap in ~(key by by-topic.approvals.s))
  |=  [who=@p =topic:t]
  ?.  ?=(%place -.topic)  ~
  `[who place.topic]
++  places
  |=  places=(list [@p place:t])
  ^-  (set [@p place:t])
  (silt places)
++  requested
  |=  [s=state-14:t who=@p =place:t]
  ^-  @t
  (~(got by by-topic.approvals.s) [who %place place])
++  kinds
  |=  [s=state-14:t kind=@t]
  ^-  @ud
  (lent (skim notices.s |=(n=notice:t =(kind kind.n))))
++  dig
  |=  [=json keys=(list @t)]
  ^-  ^json
  ?~  keys  json
  ?>  ?=(%o -.json)
  $(json (~(got by p.json) i.keys), keys t.keys)
::  The card's components, from its A2UI update message.
::
++  components
  |=  blob=@t
  ^-  (list json)
  =/  parsed  (need (de:json:html blob))
  ?>  ?=([%a [%o *] ~] parsed)
  =/  messages  (dig i.p.parsed ~['messages'])
  ?>  ?=([%a * * ~] messages)
  =/  parts  (dig i.t.p.messages ~['updateComponents' 'components'])
  ?>  ?=(%a -.parts)
  p.parts
::  Each button's label and the text it sends.
::
++  buttons
  |=  blob=@t
  ^-  (list [label=@t text=@t])
  =/  all  (components blob)
  =/  text
    |=  id=json
    ^-  @t
    =/  found
      (skim all |=(c=json =(id (dig c ~['id']))))
    ?>  ?=([* ~] found)
    (so:dejs:format (dig i.found ~['text']))
  %+  murn  all
  |=  c=json
  ?.  =([%s 'Button'] (dig c ~['component']))  ~
  :-  ~
  :-  (text (dig c ~['child']))
  (so:dejs:format (dig c ~['action' 'event' 'context' 'text']))
::  Whether any component's text is .words.
::
++  says
  |=  [blob=@t words=@t]
  ^-  ?
  %+  lien  (components blob)
  |=  c=json
  ?>  ?=(%o -.c)
  =(`[%s words] (~(get by p.c) 'text'))
::
++  test-a-dm-from-a-ship-without-access-opens-one-request-and-sends-the-owner-one-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((open s)) !>((places ~[[~dev ~]])))
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m  (ex-equal !>(to.i.cards) !>(~nec))
  ;<  ~  bind:m  (ex-equal !>(text.i.cards) !>('DM request from ~dev'))
  ;<  ~  bind:m  (ex-equal !>((says blob.i.cards 'Allow ~dev to DM the bot?')) !>(&))
  ;<  ~  bind:m
    (ex-equal !>((says blob.i.cards 'Message: "hello from a stranger"')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-request')) !>(1))
  (ex-equal !>((kinds s 'permission-denied')) !>(1))
::  %chat reports a pending invitation once; its message is read from the
::  ship for the card.
::
++  test-a-dm-invitation-opens-a-request-whose-card-previews-the-invited-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.01 [%dm-invite [%ship ~dev]]]])
  ;<  ~  bind:m  (ex-equal !>((open s)) !>((places ~[[~dev ~]])))
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  (ex-equal !>((says blob.i.cards 'Message: "may I ask you something?"')) !>(&))
++  test-a-channel-mention-from-a-ship-without-access-opens-one-request-and-sends-the-owner-one-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((open s)) !>((places ~[[~dev `room-nest]])))
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m  (ex-equal !>(to.i.cards) !>(~nec))
  ;<  ~  bind:m  (ex-equal !>(text.i.cards) !>('Channel mention request from ~dev'))
  ;<  ~  bind:m
    (ex-equal !>((says blob.i.cards 'Let the bot reply to ~dev in Room?')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((says blob.i.cards 'Channel: Room')) !>(&))
  (ex-equal !>((says blob.i.cards 'Group: Lux group')) !>(&))
::  The second message comes after the denial limit has passed, so only the
::  open request stops a second card.
::
++  test-a-second-message-in-the-same-place-joins-the-open-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit s later ~[[~2026.9.10..00.05.00 (dm ~dev ~2026.9.10..00.05.00)]])
  ;<  ~  bind:m  (ex-equal !>((kinds w 'permission-denied')) !>(2))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>(approvals.w) !>(approvals.s))
++  test-the-same-ship-in-a-second-place-opens-a-second-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit s later ~[[~2026.9.10..00.05.00 (mention ~dev room-nest ~2026.9.10..00.05.00)]])
  ;<  ~  bind:m  (ex-equal !>((open w)) !>((places ~[[~dev ~] [~dev `room-nest]])))
  ;<  ~  bind:m  (ex-equal !>((lent (sent caz))) !>(1))
  =/  dm-id  (requested w ~dev ~)
  =/  room-id  (requested w ~dev `room-nest)
  ;<  ~  bind:m  (ex-equal !>(=(dm-id room-id)) !>(|))
  (ex-equal !>([(cut 3 [0 1] dm-id) (cut 3 [0 1] room-id)]) !>(['d' 'c']))
++  test-a-thread-reply-joins-its-channels-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit s later ~[[~2026.9.10..00.05.00 (reply ~dev room-nest ~2026.9.10..00.05.00)]])
  ;<  ~  bind:m  (ex-equal !>((kinds w 'permission-denied')) !>(2))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>(approvals.w) !>(approvals.s))
::  Not even in a channel that answers every message.
::
++  test-an-unmentioned-channel-post-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  start
    :~  [~2026.9.9..12.00.00 (unmentioned ~dev room-nest ~2026.9.9..12.00.00)]
        [~2026.9.9..12.00.01 (unmentioned ~dev all-nest ~2026.9.9..12.00.01)]
    ==
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>((kinds s 'permission-denied')) !>(0))
++  test-a-blocked-ship-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~bel room-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>((kinds s 'approval-request')) !>(0))
::  The stored request is the ship, the place and the time it opened, under
::  its id: nothing of the message.
::
++  test-the-request-stores-no-message-text-or-id
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  =/  id  (requested s ~dev `room-nest)
  %+  ex-equal
    !>(approvals.s)
  !>(`approvals:t`[(my ~[[id [~dev [%place `room-nest] start]]]) (my ~[[[~dev %place `room-nest] id]]) ~])
++  test-the-cards-buttons-send-allow-reject-and-ban-with-the-requests-id-and-token
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  =/  id  (requested s ~dev `room-nest)
  =/  token  (scot %uv (button-token:ask id [~dev [%place `room-nest] start]))
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m  (ex-equal !>((met 3 id)) !>(5))
  %+  ex-equal
    !>((buttons blob.i.cards))
  !>  ^-  (list [@t @t])
      :~  ['Allow' (rap 3 '/allow ' id ' ' token ~)]
          ['Reject' (rap 3 '/reject ' id ' ' token ~)]
          ['Block' (rap 3 '/ban ' id ' ' token ~)]
      ==
++  test-a-message-from-a-ship-without-access-is-never-admitted-as-a-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  start
    :~  [~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]
        [~2026.9.9..12.00.01 (mention ~dev room-nest ~2026.9.9..12.00.01)]
        [~2026.9.9..12.00.02 (reply ~dev room-nest ~2026.9.9..12.00.02)]
    ==
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  ;<  ~  bind:m  (ex-equal !>(lanes.s) !>(`(map @t lane:t)`~))
  %+  ex-equal
    !>  %+  lien  caz
        |=(c=card ?=([%pass * %agent [@ %harness] %poke %harness-hand *] c))
  !>(|)
::  A ship's DM grant closes its DM request; ship-wide access closes the
::  rest.
::
++  test-a-request-closes-when-its-ship-gains-access-there
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  [* s=state-14:t]  bind:m
    (admit s later ~[[~2026.9.10..00.05.00 (mention ~dev room-nest ~2026.9.10..00.05.00)]])
  =/  dm-granted  policy.s
  =.  dm-grants.dm-granted  (~(put in dm-grants.dm-granted) ~dev)
  ;<  [* w=state-14:t]  bind:m  (configure s dm-granted)
  ;<  ~  bind:m  (ex-equal !>((open w)) !>((places ~[[~dev `room-nest]])))
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.w)) !>((sy ~[(requested s ~dev `room-nest)])))
  =/  allowed  dm-granted
  =.  allowed.allowed  (silt ~[~dev])
  ;<  [* u=state-14:t]  bind:m  (configure w allowed)
  (ex-equal !>(approvals.u) !>(*approvals:t))
::  A host that removes the channel and adds it back frees no slot: ~dev's
::  request stays through the leave, its mention after the bot joins again
::  opens nothing and sends no card, and the request expires as any other.
::
++  test-leaving-and-rejoining-a-channel-keeps-its-request-and-sends-no-second-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  [* s=state-14:t]  bind:m
    (admit s later ~[[~2026.9.10..00.05.00 (mention ~dev room-nest ~2026.9.10..00.05.00)]])
  ;<  w=state-14:t  bind:m  (leave s room-nest)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals.s))
  ;<  [caz=(list card) u=state-14:t]  bind:m
    %^  admit  w  ~2026.9.10..00.30.00
    ~[[~2026.9.10..00.20.00 (mention ~dev room-nest ~2026.9.10..00.20.00)]]
  ;<  ~  bind:m  (ex-equal !>(approvals.u) !>(approvals.s))
  ;<  ~  bind:m  (ex-equal !>((held:ask approvals.u ~dev)) !>(2))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((kinds u 'permission-denied')) !>(3))
  ;<  ~  bind:m  (ex-equal !>((kinds u 'approval-request')) !>(2))
  ;<  [* x=state-14:t]  bind:m  (wake u (add later ~h48) `~)
  ;<  ~  bind:m  (ex-equal !>((open x)) !>(`(set [@p place:t])`~))
  (ex-equal !>((kinds x 'approval-expired')) !>(2))
++  test-no-owner-or-a-disabled-adapter-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]]
  =/  ownerless  fixture
  =.  owner.policy.ownerless  ~
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit ownerless start events)
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ::  A disabled hand does not subscribe; hand it the acknowledgement anyway.
  =/  disabled  fixture
  =.  enabled.policy.disabled  |
  ;<  ~  bind:m  (boot disabled start (stream events))
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/activity ~zod %activity] [| /v6])))
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>((kinds s 'permission-denied')) !>(0))
::  A channel that answers nobody opens none; an open channel answers the
::  ship instead.
::
++  test-an-off-or-open-channel-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  start
    :~  [~2026.9.9..12.00.00 (mention ~dev off-nest ~2026.9.9..12.00.00)]
        [~2026.9.9..12.00.01 (mention ~bus open-nest ~2026.9.9..12.00.01)]
    ==
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev open-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((open w)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>(~(wyt by jobs.w)) !>(1))
::  ~dev lost access at 13:00; catch-up meets its mention from noon.
::
++  test-catch-up-opens-no-request-for-a-post-before-the-cutoff
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  cuts.saved  (my ~[[~dev ~2026.9.9..13.00.00]])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit saved start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  (ex-equal !>((sent caz)) !>(~))
::  The channel's policy changed at 13:00, once for every channel and once
::  for .room-nest alone; catch-up meets mentions from before each.
::
++  test-catch-up-opens-no-request-for-a-mention-before-a-channel-policy-change
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]]
  =/  everywhere  fixture
  =.  channel-after.everywhere  ~2026.9.9..13.00.00
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit everywhere start events)
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  =/  here  fixture
  =.  channel-cuts.here  (my ~[[room-nest ~2026.9.9..13.00.00]])
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit here start events)
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  (ex-equal !>((sent caz)) !>(~))
::  Activity keeps the row after the bot leaves the channel.
::
++  test-a-mention-in-a-channel-the-bot-is-not-in-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev left-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>((kinds s 'approval-request')) !>(0))
::  The host revoked ~dev's read permission before catch-up met its mention.
::
++  test-a-mention-from-a-ship-that-cannot-read-the-channel-opens-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  (stream ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (boot fixture start events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([who=@p *] !=(~dev who)))
    ((scries events) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>((kinds s 'approval-request')) !>(0))
::  ~lux/test and ~nec/other both list .room-nest, which names ~lux/test in
::  its permissions. ~dev mentions the bot there, with .governing the ships
::  ~lux/test's read gate admits and .other those ~nec/other's admits.
::
++  mention-under
  |=  [governing=(set @p) other=(set @p)]
  =/  m  (mare ,state-14:t)
  ^-  form:m
  =/  events  (stream ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (boot fixture start events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)
      `!>((my ~[[[~lux %test] room-group] [[~nec %other] room-group]]))
    ?:  ?=([%gx @ %groups @ %v2 %groups @ @ %channels %can-read %noun ~] path)
      =/  readers  ?:(=((scot %p ~lux) i.t.t.t.t.t.t.path) governing other)
      `!>(|=([who=@p *] (~(has in readers) who)))
    ((scries events) path)
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m !<(state-14:t vase))
++  test-a-request-opens-only-for-a-ship-the-channels-own-group-admits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  admitted=state-14:t  bind:m  (mention-under (silt ~[~dev]) ~)
  ;<  refused=state-14:t  bind:m  (mention-under ~ (silt ~[~dev]))
  ;<  ~  bind:m  (ex-equal !>((open admitted)) !>((places ~[[~dev `room-nest]])))
  (ex-equal !>((open refused)) !>(`(set [@p place:t])`~))
::  ~wes's invitation was declined, so %chat no longer has the DM, though
::  Activity keeps the invitation; reading its messages would crash the event.
::
++  test-an-invitation-whose-dm-is-gone-opens-nothing-and-does-not-crash
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.01 [%dm-invite [%ship ~wes]]]])
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>(activity-through.s) !>(~2026.9.9..12.00.01))
::  ~dev is answered in the open channel; a mention whose text is too long to
::  admit is still not an attempt from a ship without access.
::
++  test-a-ship-with-access-never-opens-a-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  long=@t  (crip (reap 70.000 'a'))
  =/  at  ~2026.9.9..12.00.00
  =/  event=incoming-event:v8:a
    [%post [[~dev at] at] open-nest [~lux %test] ~[[%inline ~[long]]] &]
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit fixture start ~[[at event]])
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.s)) !>(0))
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>((kinds s 'permission-denied')) !>(0))
::  Within the denial limit a ship's attempt in a second place opens nothing;
::  its next attempt there may.
::
++  test-the-denial-limit-holds-back-a-new-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  start
    :~  [~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]
        [~2026.9.9..12.00.01 (mention ~dev room-nest ~2026.9.9..12.00.01)]
    ==
  ;<  ~  bind:m  (ex-equal !>((open s)) !>((places ~[[~dev ~]])))
  (ex-equal !>((lent (sent caz))) !>(1))
++  test-a-rejected-card-closes-its-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  [* w=state-14:t]  bind:m  (ack-card caz `~[leaf+"no"])
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  (ex-equal !>((kinds w 'approval-card-rejected')) !>(1))
::  The second attempt is within ten minutes of the notice.
::
++  test-the-101st-request-opens-nothing-and-the-owner-gets-one-notice
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  crowded  (crowd fixture 100 ~2026.9.9..12.00.00)
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit crowded start ~[[~2026.9.9..13.00.00 (mention ~dev room-nest ~2026.9.9..13.00.00)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.crowded))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  ~  bind:m
    %+  ex-equal  !>((full caz))
    !>  ^-  (list [@p @t])
    :~  :-  ~nec
        'Pending approval queue is full (100). New requests are dropped until existing ones are approved, denied, or blocked.'
    ==
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-cap')) !>(1))
  ;<  [caz=(list card) w=state-14:t]  bind:m
    %^  admit  s  ~2026.9.10..00.09.59
    ~[[~2026.9.10..00.05.00 (mention ~wes room-nest ~2026.9.10..00.05.00)]]
  ;<  ~  bind:m  (ex-equal !>((kinds w 'permission-denied')) !>(2))
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals.crowded))
  ;<  ~  bind:m  (ex-equal !>((full caz)) !>(~))
  (ex-equal !>((kinds w 'approval-cap')) !>(1))
++  test-a-ships-sixth-place-opens-nothing-silently-until-one-of-its-requests-closes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  busy  busy-dev
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit busy start ~[[~2026.9.9..13.00.00 (mention ~dev room-nest ~2026.9.9..13.00.00)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.busy))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((full caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-cap')) !>(0))
  =/  fewer  s(approvals (close:ask approvals.s 'c1'))
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit fewer later ~[[~2026.9.10..00.05.00 (mention ~dev room-nest ~2026.9.10..00.05.00)]])
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find:ask approvals.w ~dev `room-nest))) !>(&))
  (ex-equal !>((lent (sent caz))) !>(1))
++  test-a-request-expires-after-48-hours-and-one-a-second-younger-is-kept
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved
    =/  one  (open:ask approvals.saved 'c1' [~dev [%place `room-nest] start])
    (open:ask one 'c2' [~wes [%place `room-nest] (add start ~s1)])
  ;<  [caz=(list card) w=state-14:t]  bind:m  (wake saved (add start ~h48) `~)
  ;<  ~  bind:m  (ex-equal !>((open w)) !>((places ~[[~wes `room-nest]])))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-expired')) !>(1))
  (ex-equal !>(wake.w) !>(`(add start (add ~h48 ~s1))))
::  %chat would otherwise keep ~dev's invitation, and report none of its
::  later messages.
::
++  test-a-dm-requests-expiry-declines-its-still-pending-invitation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved  (open:ask approvals.saved 'd1' [~dev [%place ~] start])
  ;<  [caz=(list card) w=state-14:t]  bind:m  (wake saved (add start ~h48) `(silt ~[~dev ~wes]))
  ;<  ~  bind:m  (ex-equal !>((open w)) !>(`(set [@p place:t])`~))
  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~[[~dev |]]))
::  No invitation of ~dev's, then a %chat that cannot answer.
::
++  test-a-dm-requests-expiry-declines-nothing-and-does-not-crash-when-the-invitation-is-gone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved  (open:ask approvals.saved 'd1' [~dev [%place ~] start])
  ;<  [caz=(list card) w=state-14:t]  bind:m  (wake saved (add start ~h48) `(silt ~[~wes]))
  ;<  ~  bind:m  (ex-equal !>((open w)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~))
  ;<  [caz=(list card) w=state-14:t]  bind:m  (wake saved (add start ~h48) ~)
  ;<  ~  bind:m  (ex-equal !>((open w)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-expired')) !>(1))
  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~))
++  test-a-channel-requests-expiry-declines-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved  (open:ask approvals.saved 'c1' [~dev [%place `room-nest] start])
  ;<  [caz=(list card) w=state-14:t]  bind:m  (wake saved (add start ~h48) `(silt ~[~dev]))
  ;<  ~  bind:m  (ex-equal !>((open w)) !>(`(set [@p place:t])`~))
  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~))
::  The DM request opens first and closes first, when ~dev gains DM access.
::
++  test-the-wake-is-the-earliest-expiry-and-moves-when-that-request-closes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>(wake.s) !>(`(add start ~h48)))
  ;<  [* s=state-14:t]  bind:m
    (admit s later ~[[~2026.9.10..00.05.00 (mention ~dev room-nest ~2026.9.10..00.05.00)]])
  ;<  ~  bind:m  (ex-equal !>(wake.s) !>(`(add start ~h48)))
  =/  dm-granted  policy.s
  =.  dm-grants.dm-granted  (~(put in dm-grants.dm-granted) ~dev)
  ;<  w=state-14:t  bind:m  (configure-live s dm-granted)
  ;<  ~  bind:m  (ex-equal !>((open w)) !>((places ~[[~dev `room-nest]])))
  (ex-equal !>(wake.w) !>(`(add later ~h48)))
++  test-after-expiry-the-same-ship-in-the-same-place-opens-a-new-request-with-a-new-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  =/  first  (requested s ~dev ~)
  ;<  [* w=state-14:t]  bind:m  (wake s (add start ~h48) `~)
  ;<  ~  bind:m  (ex-equal !>((open w)) !>(`(set [@p place:t])`~))
  =/  again  (add start (add ~h48 ~s30))
  ;<  [caz=(list card) u=state-14:t]  bind:m
    (admit-seeded w (add again ~s30) ~[[again (dm ~dev again)]] (shax 'again'))
  ;<  ~  bind:m  (ex-equal !>((open u)) !>((places ~[[~dev ~]])))
  ;<  ~  bind:m  (ex-equal !>(=(first (requested u ~dev ~))) !>(|))
  (ex-equal !>((lent (sent caz))) !>(1))
::  A comet is still recorded as denied.
::
++  test-a-comet-opens-no-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention comet room-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((full caz)) !>(~))
  (ex-equal !>((kinds s 'permission-denied')) !>(1))
::  The owner gave it DM access by hand.
::
++  test-a-comet-with-access-is-admitted-to-a-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  dm-grants.policy.saved  (~(put in dm-grants.policy.saved) comet)
  ;<  [* s=state-14:t]  bind:m
    (admit saved start ~[[~2026.9.9..12.00.00 (dm comet ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.s)) !>(1))
  (ex-equal !>((kinds s 'permission-denied')) !>(0))
::  The reload itself sets the wake; the load does not expire anything, and
::  the wake it set does. Before the request is due, the wake is its expiry.
::  Overdue, it is a second after the load, sooner than Activity's resubscribe.
::
++  test-a-reload-keeps-open-requests-and-sets-a-wake-for-their-expiry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  [* w=state-14:t]  bind:m  (admit s later ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals.s))
  ;<  ~  bind:m  (ex-equal !>(wake.w) !>(`(add start ~h48)))
  =/  overdue  (add start ~h49)
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now overdue, eny (shax 'approvals')))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m  (set-scry-gate (scries *stream:v10:a))
  ;<  caz=(list card)  bind:m  (do-load adapter `!>(s))
  ;<  loaded=vase  bind:m  get-save
  =/  u  !<(state-14:t loaded)
  ;<  ~  bind:m  (ex-equal !>(approvals.u) !>(approvals.s))
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim caz |=(c=card ?=([%pass [%poll ~] %arvo %b %wait *] c))))
    !>(`(list card)`~[[%pass /poll %arvo %b %wait (add overdue ~s1)]])
  ;<  ~  bind:m  head-connected
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  woken=vase  bind:m  get-save
  (ex-equal !>((open !<(state-14:t woken))) !>(`(set [@p place:t])`~))
::  Under steady traffic each event would move an overdue wake later; the
::  event itself expires the request. Loading alone does not.
::
++  test-an-event-after-a-requests-expiry-expires-it-without-the-wake
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved  (open:ask approvals.saved 'c1' [~dev [%place `room-nest] start])
  ;<  ~  bind:m  (boot saved (add start ~h48) *stream:v10:a)
  ;<  loaded=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>((open !<(state-14:t loaded))) !>((places ~[[~dev `room-nest]])))
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  after=vase  bind:m  get-save
  =/  w  !<(state-14:t after)
  ;<  ~  bind:m  (ex-equal !>((open w)) !>(`(set [@p place:t])`~))
  (ex-equal !>((kinds w 'approval-expired')) !>(1))
::  %chat reports a pending invitation once; declined, ~dev's next message
::  invites the bot again.
::
++  test-a-first-dm-dropped-at-the-request-limit-declines-its-invitation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  crowded  (crowd fixture 100 ~2026.9.9..12.00.00)
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit crowded start ~[[~2026.9.9..13.00.00 [%dm-invite [%ship ~dev]]]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.crowded))
  ;<  ~  bind:m  (ex-equal !>((lent (full caz))) !>(1))
  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~[[~dev |]]))
++  test-a-first-dm-dropped-at-a-ships-limit-declines-its-invitation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  busy  fixture
  =.  approvals.busy
    %+  roll  (gulf 1 5)
    |=  [n=@ud =approvals:t]
    =/  nest=nest:dv  [%chat ~lux `@tas`(crip (weld "other" (a-co:co n)))]
    (open:ask approvals (cat 3 'c' (crip (a-co:co n))) [~dev [%place `nest] ~2026.9.9..12.00.00])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit busy start ~[[~2026.9.9..13.00.00 [%dm-invite [%ship ~dev]]]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.busy))
  ;<  ~  bind:m  (ex-equal !>((full caz)) !>(~))
  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~[[~dev |]]))
::  ~dev's channel mention a second earlier uses its turn under the limit.
::
++  test-a-first-dm-dropped-by-the-denial-limit-declines-its-invitation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  start
    :~  [~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]
        [~2026.9.9..12.00.01 [%dm-invite [%ship ~dev]]]
    ==
  ;<  ~  bind:m  (ex-equal !>((open s)) !>((places ~[[~dev `room-nest]])))
  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~[[~dev |]]))
::  Neither attempt could open a request: a comet's is not a limit's to
::  decline, and the repeated invitation already has its request.
::
++  test-an-invitation-that-could-open-no-request-is-not-declined-at-a-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  crowded  (crowd fixture 100 ~2026.9.9..12.00.00)
  ;<  [caz=(list card) *]  bind:m
    %^  admit  crowded  start
    :~  [~2026.9.9..13.00.00 [%dm-invite [%ship comet]]]
        [~2026.9.9..13.00.01 (mention comet room-nest ~2026.9.9..13.00.01)]
        [~2026.9.9..13.00.02 [%dm-invite [%ship comet]]]
    ==
  ;<  ~  bind:m  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~))
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  start
    :~  [~2026.9.9..12.00.00 [%dm-invite [%ship ~dev]]]
        [~2026.9.9..12.00.01 [%dm-invite [%ship ~dev]]]
    ==
  ;<  ~  bind:m  (ex-equal !>((open s)) !>((places ~[[~dev ~]])))
  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~))
::  The owner's accept_dm, then ~dev's DM access, each accept ~dev's
::  invitation when its request is overdue. A decline after the accept would
::  be taken by %chat as leaving the accepted DM, deleting its history; one
::  before it is the expiry's.
::
++  test-accepting-an-invitation-whose-request-is-overdue-sends-no-decline-after-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved  (open:ask approvals.saved 'd1' [~dev [%place ~] start])
  =/  due  (add start ~h48)
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (call-tool saved due '{"action":"accept_dm","ship":"~dev"}')
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((dm-effects caz)) !>(`(list [@tas @p])`~[[%decline ~dev] [%accept ~dev]]))
  =.  dm-grants.policy.saved  (~(put in dm-grants.policy.saved) ~dev)
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now due, eny (shax 'approvals')))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m  (set-scry-gate (scries *stream:v10:a))
  ;<  loaded=(list card)  bind:m  (do-load adapter `!>(saved))
  ;<  ~  bind:m  head-connected
  ;<  booted=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  head-connected
  ;<  woken=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  granted=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>((open !<(state-14:t granted))) !>(`(set [@p place:t])`~))
  (ex-equal !>((weld (rsvps (weld loaded booted)) (rsvps woken))) !>(`(list [@p ?])`~[[~dev &] [~dev &]]))
::  Before expiry, only the tool's own cleanup can close the request.
::
++  test-accepting-an-invitation-before-its-request-expires-closes-it-and-declines-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved  (open:ask approvals.saved 'd1' [~dev [%place ~] start])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (call-tool saved (add start ~h1) '{"action":"accept_dm","ship":"~dev"}')
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-expired')) !>(0))
  (ex-equal !>((dm-effects caz)) !>(`(list [@tas @p])`~[[%accept ~dev]]))
::  A message into a pending DM accepts its invitation in %chat, so a decline
::  after it would delete the DM.
::
++  test-send-dm-to-a-ship-whose-request-is-overdue-leaves-no-decline-after-the-send
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved  (open:ask approvals.saved 'd1' [~dev [%place ~] start])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (call-tool saved (add start ~h48) '{"action":"send_dm","ship":"~dev","text":"hello"}')
  ;<  ~  bind:m  (ex-equal !>((open s)) !>(`(set [@p place:t])`~))
  (ex-equal !>((dm-effects caz)) !>(`(list [@tas @p])`~[[%decline ~dev] [%post ~dev]]))
::  The cap declines ~dev's first invitation; ten minutes later, with a slot
::  free, ~dev's next one is a new attempt.
::
++  test-after-a-limit-declined-an-invitation-a-new-one-after-five-minutes-with-a-slot-free-opens-a-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  crowded  (crowd fixture 100 ~2026.9.9..12.00.00)
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit crowded start ~[[~2026.9.9..13.00.00 [%dm-invite [%ship ~dev]]]])
  ;<  ~  bind:m  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~[[~dev |]]))
  =/  fewer  s(approvals (close:ask approvals.s 'c1'))
  ;<  [caz=(list card) u=state-14:t]  bind:m
    (admit fewer later ~[[~2026.9.10..00.05.00 [%dm-invite [%ship ~dev]]]])
  ;<  ~  bind:m  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find:ask approvals.u ~dev ~))) !>(&))
  (ex-equal !>((lent (sent caz))) !>(1))
::
::  The owner's approval commands
::
++  told  ~2026.9.10..00.05.00
::  ~dev's DM request and its request in .room-nest, and ~wes's in
::  .room-nest, a minute apart, ~wes's the newest
::
++  asked
  ^-  state-14:t
  =/  s  fixture
  =.  approvals.s
    =/  one  (open:ask approvals.s 'd0001' [~dev [%place ~] start])
    =/  two  (open:ask one 'c0001' [~dev [%place `room-nest] (add start ~m1)])
    (open:ask two 'c0002' [~wes [%place `room-nest] (add start ~m2)])
  s
::  The token the card of request .id in .s sends with its buttons
::
++  token
  |=  [s=state-14:t id=@t]
  ^-  @t
  (scot %uv (button-token:ask id (~(got by by-id.approvals.s) id)))
::  A DM post from .who
::
++  said
  |=  [who=@p text=@t at=@da]
  ^-  incoming-event:v8:a
  [%dm-post [[who at] at] [%ship who] ~[[%inline ~[text]]] |]
::  A channel post from .who that mentions the bot ahead of .text
::
++  addressed
  |=  [who=@p nest=nest:dv text=@t at=@da]
  ^-  incoming-event:v8:a
  [%post [[who at] at] nest [~lux %test] ~[[%inline ~[[%ship ~zod] ' ' text]]] &]
::  As +admit, with %chat holding .invited's DM invitations
::
++  admit-invited
  |=  [saved=state-14:t now=@da events=(list [@da incoming-event:v8:a]) invited=(set @p)]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  events  (stream events)
  ;<  ~  bind:m  (boot saved now events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(invited)
    ((scries events) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  Acknowledge the one block in .caz with .ack, to the running adapter
::
++  ack-block
  |=  [caz=(list card) ack=(unit tang)]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  wires  (turn (ship-pokes %chat-block-ship caz) head)
  ?>  ?=([* ~] wires)
  ;<  out=(list card)  bind:m  (do-agent i.wires [~zod %chat] [%poke-ack ack])
  ;<  =vase  bind:m  get-save
  (pure:m out !<(state-14:t vase))
::  The replies to approval commands: where they go and their text.
::
++  answered
  |=  caz=(list card)
  ^-  (list [to=@t text=@t])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%approval-reply @ ~] %agent * %poke *] c)  ~
  =/  =cage  cage.task.q.c
  ?:  =(%chat-dm-action-2 p.cage)
    =/  act  !<(action:dm:v7:cv q.cage)
    ?:  ?=(%reply -.q.q.act)
      =/  in-thread  delta.q.q.act
      ?>  ?=(%add -.in-thread)
      :-  ~
      :-  (address:policy-lib [%dm p.act `p.q.act])
      (story-to-text:story content.reply-essay.in-thread)
    ?>  ?=(%add -.q.q.act)
    `[(address:policy-lib [%dm p.act ~]) (story-to-text:story content.essay.q.q.act)]
  =/  act  ;;([%channel =nest:dv %post %add [=memo:v9:dv *]] q.q.cage)
  `[(address:policy-lib [%channel nest.act ~]) (story-to-text:story content.memo.act)]
::  Whether a reply to an approval command in a DM mentions a ship.
::
++  mentions
  |=  caz=(list card)
  ^-  ?
  %+  lien  caz
  |=  c=card
  ?.  ?=([%pass [%approval-reply @ ~] %agent * %poke %chat-dm-action-2 *] c)  |
  =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
  ?.  ?=(%add -.q.q.act)  |
  %+  lien  content.essay.q.q.act
  |=  =verse:v9:dv
  ?&  ?=(%inline -.verse)
      (lien p.verse |=(=inline:v9:dv ?=([%ship *] inline)))
  ==
::  The native blocks or unblocks, by .mark, asked of %chat: their wires and
::  ships
::
++  ship-pokes
  |=  [=mark caz=(list card)]
  ^-  (list [wire @p])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass * %agent [@ %chat] %poke * *] c)  ~
  ?.  =(mark p.cage.task.q.c)  ~
  `[p.c !<(@p q.cage.task.q.c)]
::  The DM invitations accepted.
::
++  accepted
  |=  caz=(list card)
  ^-  (list [@p ?])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%invite %dm @ ~] %agent [@ %chat] %poke %chat-dm-rsvp *] c)  ~
  `!<([@p ?] q.cage.task.q.c)
::  Whether any card hands the head work for a turn.
::
++  turned
  |=  caz=(list card)
  ^-  ?
  (lien caz |=(c=card ?=([%pass * %agent [@ %harness] %poke %harness-hand *] c)))
++  channel-ships
  |=  [s=state-14:t nest=nest:dv]
  ^-  (set @p)
  (fall (~(get by channel-grants.policy.s) nest) ~)
::  The turns admitted: speaker, destination and text.
::
++  admitted
  |=  s=state-14:t
  ^-  (list [@p destination:t @t])
  %+  turn  ~(val by jobs.s)
  |=(=job:t [actor to text]:input.job)
::  ~dev's DM as local %chat holds it: .posts, each still there or deleted
::
++  dm-page
  |=  posts=(list [at=@da text=@t live=?])
  ^-  paged-writs:v7:cv
  =/  w  *writ:v7:cv
  :_  [~ ~ 0 0]
  %+  gas:on:writs:v7:cv  ~
  %+  turn  posts
  |=  [at=@da text=@t live=?]
  ^-  [@da (may:v7:cv writ:v7:cv)]
  ?.  live  [at %| [~dev at] 1 at ~dev later]
  :+  at  %&
  [-.w(id [~dev at], time at) +.w(content ~[[%inline ~[text]]], author ~dev, sent at)]
::  As +scries, with ~dev's DM holding .page and local %channels holding
::  ~dev's posts .held in .room-nest and .all-nest, each still there or
::  deleted
::
++  holding
  |=  [events=stream:v10:a page=paged-writs:v7:cv held=(list [at=@da live=?])]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %chat @ %v4 %dm %'~dev' %writs %newest *] path)  `!>(page)
  =/  parts=(list @ta)  path
  ?.  ?=([%gx @ %channels @ %v4 %chat %'~lux' @ %posts %older @ %'1' %outline %channel-posts-4 ~] path)
    ((scries events) path)
  ::  The exclusive upper bound names the one post read.
  =/  top  (dec (slav %ud (snag 10 parts)))
  =/  blank  *post:v9:dv
  =/  posts=(list [@da (may:v9:dv post:v9:dv)])
    %+  murn  held
    |=  [at=@da live=?]
    ?.  =(at top)  ~
    ?.  live  `[at %| [at ~dev 1 later]]
    `[at %& blank(id at, author ~dev)]
  `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ posts) ~ ~ 0 0])
::  Load .saved at .now, with local state as +holding has it, and deliver
::  .events through Activity catch-up
::
++  admit-holding
  |=  $:  saved=state-14:t  now=@da  events=(list [@da incoming-event:v8:a])
          page=paged-writs:v7:cv  held=(list [at=@da live=?])
      ==
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  events  (stream events)
  ;<  ~  bind:m  (boot saved now events)
  ;<  ~  bind:m  (set-scry-gate (holding events page held))
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  As +admit-holding, with the head's ledger holding input from the source
::  events .taken, under a binding of its own
::
++  admit-taken
  |=  $:  saved=state-14:t  now=@da  events=(list [@da incoming-event:v8:a])
          page=paged-writs:v7:cv  taken=(list @t)
      ==
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  events  (stream events)
  =/  hands  *state:hh
  =.  observations.hands
    %-  malt
    %+  turn  taken
    |=  event=@t
    [(sham event) ['tlon-binding-old' event '~dev' 'earlier' start %completed]]
  ;<  ~  bind:m  (boot saved now events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(hands)
    ((holding events page ~) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  The head sets up the route of the one job in .s and takes its input, to
::  the running adapter, which then drops the job
::
++  observed
  |=  s=state-14:t
  =/  m  (mare ,state-14:t)
  ^-  form:m
  =/  jobs  ~(tap by jobs.s)
  ?>  ?=([* ~] jobs)
  =/  [id=@uv =job:t]  i.jobs
  =/  epoch  (scot %ud epoch:(~(got by lanes.s) sid.job))
  =/  done=sign:agent:gall  [%fact %noun !>(`(each json @t)`[%& ~])]
  ;<  *  bind:m  (do-agent /route/[sid.job]/[epoch]/create [~zod %harness] [%poke-ack ~])
  ;<  *  bind:m  (do-agent /hand/bind/(scot %uv id) [~zod %harness] done)
  ;<  *  bind:m  (do-agent /hand/observe/(scot %uv id) [~zod %harness] done)
  ;<  =vase  bind:m  get-save
  (pure:m !<(state-14:t vase))
::  %chat's acknowledgement of the bot's acceptance of ~dev's invitation, to
::  the running adapter, which then catches up on the DM
::
++  ack-acceptance
  =/  m  (mare ,state-14:t)
  ^-  form:m
  ;<  *  bind:m  (do-agent /invite/dm/(scot %p ~dev) [~zod %chat] [%poke-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m !<(state-14:t vase))
::  Chat is paused before installation. Even a sponsor invitation in
::  Activity must not queue an RSVP under the fresh moon's default policy.
++  test-a-disabled-restore-leaves-the-sponsors-invitation-pending
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sponsor=@p  ~sampel-palnet
  =/  moon=@p  (add sponsor (bex 32))
  =/  reads
    |=  live=?
    |=  p=path
    ^-  (unit vase)
    ?:  ?=([%j *] p)  `!>(sponsor)
    ?:  ?=([%gu @ %chat @ %$ ~] p)  `!>(live)
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] p)  `!>((silt ~[sponsor]))
    ?:  ?=([%gx @ %harness @ %restore @ %noun ~] p)  `!>(&)
    ((scries (stream ~[[later [%dm-invite [%ship sponsor]]]])) p)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our moon, src moon)))
  ;<  *  bind:m  (do-init %harness-tlon adapter)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now start)))
  ;<  ~  bind:m  (set-scry-gate (reads |))
  ;<  first=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now later)))
  ;<  ~  bind:m  head-connected
  ;<  heard=(list card)  bind:m  (do-agent /activity [moon %activity] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((rsvps (weld first heard))) !>(~))
  ;<  saved=vase  bind:m  get-save
  =/  live  !<(state-14:t saved)
  ;<  ~  bind:m  (ex-equal !>(owner.policy.live) !>(`sponsor))
  ;<  ~  bind:m  (ex-equal !>(activity-through.live) !>(later))
  =/  data  *$>(%live egg:gall)
  =.  data  data(p.beak moon, +.old-state !>(live(enabled.policy |)))
  ;<  *  bind:m  (do-poke %egg-any !>(`egg-any:gall`[%20 data]))
  ;<  cg=cage  bind:m  (got-peek /x/restore)
  =/  ticket  (need !<((unit @uv) q.cg))
  ;<  *  bind:m  (do-poke %harness-restore !>([ticket *schedules:cr]))
  ;<  ~  bind:m  (set-scry-gate (reads &))
  ;<  booted=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  (ex-equal !>((rsvps booted)) !>(~))
::
::  Chat holds an invitation newer than the export and older than restore.
++  test-restore-accepts-a-trusted-invitation-without-its-old-posts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  bak  fixture
  =.  allowed.policy.bak  (silt ~[~dev])
  =/  restored  (hand:restore bak ~ start)
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now later))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m  (set-scry-gate (scries (stream ~)))
  ;<  *  bind:m  (do-load adapter `!>(restored))
  ;<  cards=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((accepted cards)) !>(`(list [@p ?])`~[[~dev &]]))
  ;<  after=state-14:t  bind:m  ack-acceptance
  (ex-equal !>((admitted after)) !>(~))
::
++  one-at  ~2026.9.10..00.01.00
++  two-at  ~2026.9.10..00.02.00
++  three-at  ~2026.9.10..00.03.00
::  ~dev's post in .room-nest that mentions the bot
::
++  mentioned
  |=  [text=@t at=@da]
  ^-  [@da incoming-event:v8:a]
  [at (addressed ~dev room-nest text at)]
++  mention-text
  |=  text=@t
  ^-  @t
  (story-to-text:story ~[[%inline ~[[%ship ~zod] ' ' text]]])
::
++  test-allow-of-a-dm-request-grants-dm-access-only-and-accepts-the-pending-invitation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-invited asked later ~[[told (said ~nec '/allow d0001' told)]] (silt ~[~dev]))
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus ~dev])))
  ;<  ~  bind:m  (ex-equal !>(channel-grants.policy.s) !>(channel-grants.policy:asked))
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.s)) !>((silt ~['c0001' 'c0002'])))
  ;<  ~  bind:m  (ex-equal !>((accepted caz)) !>(`(list [@p ?])`~[[~dev &]]))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    ~[['dm/~nec' 'Approved DM access for ~dev. They will be able to message the bot.']]
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-allowed')) !>(1))
  ::  %chat stamps the owner's join of the DM [our now] in the same event.
  =/  stamps=(list @da)
    %+  murn  caz
    |=  c=card
    ?.  ?=([%pass [%approval-reply @ ~] %agent * %poke %chat-dm-action-2 *] c)  ~
    `q.p.q:!<(action:dm:v7:cv q.cage.task.q.c)
  ;<  ~  bind:m  (ex-equal !>((levy stamps |=(at=@da (gth at later)))) !>(&))
  (ex-equal !>(wake.s) !>(`(add start (add ~h48 ~m1))))
++  test-allow-of-a-channel-request-grants-that-channel-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/allow c0001' told)]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~dev])))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by channel-grants.policy.s)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>(dm-grants.policy:asked))
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.s)) !>((silt ~['d0001' 'c0002'])))
  ;<  ~  bind:m  (ex-equal !>((accepted caz)) !>(`(list [@p ?])`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  :-  'dm/~nec'
        'Approved ~dev for Room in Lux group (chat/~lux/test). They will be able to interact in this channel.'
    ==
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turned caz)) !>(|))
::  ~dev wrote once and waited. Allowed, it gets one turn, in its DM, on that
::  message. Once the head has taken it, the catch-up after %chat accepts
::  the invitation answers it no second time.
::
++  test-allow-answers-a-waiting-dm-message-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later  ~[[told (said ~nec '/allow d0001' told)]]
        (dm-page ~[[one-at 'may I ask?' &]])  ~
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>((admitted s))
    !>(`(list [@p destination:t @t])`~[[~dev [%dm ~dev ~] 'may I ask?']])
  ;<  ~  bind:m  (ex-equal !>((kinds s 'message')) !>(1))
  ;<  done=state-14:t  bind:m  (observed s)
  ;<  ~  bind:m  (ex-equal !>(jobs.done) !>(`(map @uv job:t)`~))
  ;<  w=state-14:t  bind:m  ack-acceptance
  ;<  ~  bind:m  (ex-equal !>(jobs.w) !>(`(map @uv job:t)`~))
  (ex-equal !>((kinds w 'message')) !>(1))
::  Attachments ride in a message's blob, which admission reads at the
::  message's exact id.
::
++  memo-blob
  ^-  @t
  %-  crip
  %+  weld  "[\{\"type\":\"metadata\",\"version\":1,\"data\":\{\"tlon.client\":\{\"version\":1,\"rendererRevision\":1}}},"
  "\{\"type\":\"voicememo\",\"version\":1,\"fileUri\":\"https://a.example/m.m4a\",\"size\":-1,\"duration\":3.2,\"transcription\":\"see you at noon\"}]"
++  file-blob
  '[{"type":"file","version":1,"fileUri":"https://a.example/f.pdf","size":2048,"name":"f.pdf"}]'
::  ~dev's DM post at .one-at with no text, only .blob
::
++  blob-page
  |=  blob=@t
  ^-  paged-writs:v7:cv
  =/  w  *writ:v7:cv
  :_  [~ ~ 0 0]
  %+  gas:on:writs:v7:cv  ~
  :_  ~
  :+  one-at  %&
  [-.w(id [~dev one-at], time one-at) +.w(author ~dev, sent one-at, blob `blob)]
::  As +admit-holding, with ~dev's DM post and its live posts .held in
::  .room-nest also read one at a time, for their blobs: the DM's from
::  .page, each post's .blob
::
++  admit-attached
  |=  $:  saved=state-14:t  now=@da  events=(list [@da incoming-event:v8:a])
          page=paged-writs:v7:cv  held=(list @da)  blob=@t
      ==
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  events  (stream events)
  =/  blank  *post:v10:dv
  =/  posts=paged-posts:v10:dv
    :_  [~ ~ 0 0]
    %+  gas:on-posts:v10:dv  ~
    %+  turn  held
    |=  at=@da
    ^-  [@da (may:v10:dv post:v10:dv)]
    [at %& blank(id at, author ~dev, blob `blob)]
  ;<  ~  bind:m  (boot saved now events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %chat @ %v4 %dm %'~dev' %writs %older *] path)  `!>(page)
    ?:  ?=([%gx @ %channels @ %v5 %chat %'~lux' %test %posts %older *] path)  `!>(posts)
    ((holding events page (turn held |=(at=@da [at &]))) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  ~dev's waiting DM is only a voice memo. Allowed, it is answered, and
::  the turn is the memo's line, as it would be had ~dev had access.
::
++  test-allow-answers-a-waiting-dm-message-that-is-only-an-attachment
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-attached  asked  later  ~[[told (said ~nec '/allow d0001' told)]]
        (blob-page memo-blob)  ~  ''
    ==
  %+  ex-equal  !>((admitted s))
  !>  ^-  (list [@p destination:t @t])
  ~[[~dev [%dm ~dev ~] '[Voice memo (3s): "see you at noon" - https://a.example/m.m4a]']]
::  The allow answered ~dev's DM message A; ~dev lost its access, and a
::  settings save dropped its cutoff. A new request's allow does not answer
::  A again, though nothing but the head's ledger remembers it.
::
++  test-allow-answers-no-dm-message-an-earlier-allow-answered
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  granted  policy:asked
  =.  dm-grants.granted  (~(put in dm-grants.granted) ~dev)
  =/  a  (need (normalize-owned:policy-lib ~zod later granted (said ~dev 'A' one-at) |=(@p |)))
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-taken  asked  later  ~[[told (said ~nec '/allow d0001' told)]]
        (dm-page ~[[one-at 'A' &]])  ~[event.a]
    ==
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus ~dev])))
  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
::  In a channel that answers every message, an unaddressed post is no
::  attempt, so it is not what an allow answers.
::
++  test-allow-in-a-channel-answering-everything-answers-the-mention-not-a-later-comment
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  approvals.saved  (open:ask approvals.saved 'c0003' [~dev [%place `all-nest] start])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  saved  later
        :~  [one-at (addressed ~dev all-nest 'the question' one-at)]
            [two-at (unmentioned ~dev all-nest two-at)]
            [told (said ~nec '/allow c0003' told)]
        ==
        (dm-page ~)  ~[[one-at &] [two-at &]]
    ==
  ;<  ~  bind:m  (ex-equal !>((channel-ships s all-nest)) !>((silt ~[~dev])))
  %+  ex-equal  !>((admitted s))
  !>  ^-  (list [@p destination:t @t])
  ~[[~dev [%channel all-nest ~] (mention-text 'the question')]]
::  An allow answers a mention or a reply to the bot, so its turn is
::  addressed, even in a channel where an unmentioned post would be one the
::  bot may leave unanswered.
::
++  test-an-allowed-waiting-message-is-answered-as-addressed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  approvals.saved  (open:ask approvals.saved 'c0003' [~dev [%place `all-nest] start])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  saved  later
        :~  [one-at (addressed ~dev all-nest 'the question' one-at)]
            [told (said ~nec '/allow c0003' told)]
        ==
        (dm-page ~)  ~[[one-at &]]
    ==
  =/  events  (turn ~(val by jobs.s) |=(=job:t event.input.job))
  ;<  ~  bind:m  (ex-equal !>((lent events)) !>(1))
  (ex-equal !>((lien events unaddressed:hd)) !>(|))
++  test-allow-answers-only-the-newest-of-three-waiting-dm-messages
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later  ~[[told (said ~nec '/allow d0001' told)]]
        (dm-page ~[[one-at 'one' &] [two-at 'two' &] [three-at 'three' &]])  ~
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>((admitted s))
    !>(`(list [@p destination:t @t])`~[[~dev [%dm ~dev ~] 'three']])
  ;<  w=state-14:t  bind:m  ack-acceptance
  (ex-equal !>((admitted w)) !>((admitted s)))
++  test-allow-answers-nothing-when-the-newest-dm-message-was-deleted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later  ~[[told (said ~nec '/allow d0001' told)]]
        (dm-page ~[[one-at 'one' &] [two-at 'two' |]])  ~
    ==
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus ~dev])))
  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
::  The owner blocked ~dev in Tlon after it wrote, then taps the old card's
::  Allow: the grant is made, and ~dev's message is answered with nothing.
::
++  test-allow-answers-nothing-from-a-ship-blocked-since-it-wrote
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  (stream ~[[told (said ~nec '/allow d0001' told)]])
  ;<  ~  bind:m  (boot asked later events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>((silt ~[~bel ~dev]))
    ((holding events (dm-page ~[[one-at 'may I ask?' &]]) ~) path)
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus ~dev])))
  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
::  ~dev's newest DM message is an approval command, which only the owner
::  gives. As a deleted newest message, it is answered with nothing.
::
++  test-allow-answers-nothing-when-the-newest-dm-message-is-an-approval-command
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later  ~[[told (said ~nec '/allow d0001' told)]]
        (dm-page ~[[one-at 'one' &] [two-at '/allow d0001' &]])  ~
    ==
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus ~dev])))
  ;<  ~  bind:m  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  ~[['dm/~nec' 'Approved DM access for ~dev. They will be able to message the bot.']]
::  ~dev's DM grant was taken back at .two-at. What it wrote before then was
::  past its cutoff, never an attempt of this request.
::
++  test-allow-answers-no-dm-message-from-before-the-requests-cutoff
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  place-cuts.saved  (~(put by place-cuts.saved) [~dev ~] two-at)
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  saved  later  ~[[told (said ~nec '/allow d0001' told)]]
        (dm-page ~[[one-at 'before' &]])  ~
    ==
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus ~dev])))
  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
++  test-allow-answers-a-waiting-channel-mention-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later
        ~[(mentioned 'may I ask?' one-at) [told (said ~nec '/allow c0001' told)]]
        (dm-page ~)  ~[[one-at &]]
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>((admitted s))
    !>  ^-  (list [@p destination:t @t])
    ~[[~dev [%channel room-nest ~] (mention-text 'may I ask?')]]
  ;<  ~  bind:m  (ex-equal !>((kinds s 'message')) !>(1))
  ;<  *  bind:m  (observed s)
  ::  Activity kicks the adapter, which watches again and catches up.
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%kick ~])
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  w  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(jobs.w) !>(`(map @uv job:t)`~))
  (ex-equal !>((kinds w 'message')) !>(1))
::  ~dev's waiting post mentions the bot and holds nothing else but a file.
::  Allowed, it is answered, and the turn is the file's line, attributed.
::
++  test-allow-answers-a-waiting-channel-mention-that-is-only-an-attachment
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  post=incoming-event:v8:a  [%post [[~dev one-at] one-at] room-nest [~lux %test] ~ &]
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-attached  asked  later
        ~[[one-at post] [told (said ~nec '/allow c0001' told)]]
        (dm-page ~)  ~[one-at]  file-blob
    ==
  %+  ex-equal  !>((admitted s))
  !>  ^-  (list [@p destination:t @t])
  ~[[~dev [%channel room-nest ~] '~dev: [File: f.pdf (2 KB) - https://a.example/f.pdf]']]
::  .s with eight of ~bus's messages queued in conversation .to, a full
::  lane
::
++  full-lane
  |=  [s=state-14:t to=destination:t]
  ^-  state-14:t
  =/  sid  (identity:continuity to)
  %=  s
    identities  (my ~[[to sid]])
    lanes  (my ~[[sid [to 1 ~[%web]]]])
    routes  (my ~[[sid ['binding-full' %ready]]])
    jobs
      %-  malt
      %+  turn  (gulf 1 8)
      |=  n=@ud
      ^-  [@uv job:t]
      [`@uv`n [[~bus (scot %ud n) to 'hi'] sid %bind '']]
  ==
::  The allow hands ~dev's mention on to .room-nest, whose lane is full:
::  the head would refuse it there, behind the cutoff the grant moves. The
::  allow holds the global cursor until there is room, then runs, and the
::  mention is answered.
::
++  test-an-allow-waits-for-room-where-it-hands-on-its-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[(mentioned 'may I ask?' one-at) [told (said ~nec '/allow c0001' told)]]
  =/  saved  (full-lane asked [%channel room-nest ~])
  =.  activity-through.saved  one-at
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-holding saved later events (dm-page ~) ~[[one-at &]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>(`(set @p)`~))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit-holding s(jobs ~) later events (dm-page ~) ~[[one-at &]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships w room-nest)) !>((silt ~[~dev])))
  %+  ex-equal  !>((admitted w))
  !>  ^-  (list [@p destination:t @t])
  ~[[~dev [%channel room-nest ~] (mention-text 'may I ask?')]]
::  Deleting the waiting message while its /allow waits for room still lets
::  the /allow grant access and reply to the owner, even while the channel
::  remains full, without starting a turn.
::
++  test-deleting-a-waiting-message-still-carries-out-the-held-allow
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[(mentioned 'may I ask?' one-at) [told (said ~nec '/allow c0001' told)]]
  =/  saved  (full-lane asked [%channel room-nest ~])
  =.  activity-through.saved  one-at
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-holding saved later events (dm-page ~) ~[[one-at &]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>(`(set @p)`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit-holding s later events (dm-page ~) ~[[one-at |]])
  ;<  ~  bind:m  (ex-equal !>((~(has by by-id.approvals.w) 'c0001')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((channel-ships w room-nest)) !>((silt ~[~dev])))
  ;<  ~  bind:m  (ex-equal !>((lent (answered caz))) !>(1))
  (ex-equal !>((skim (admitted w) |=([who=@p *] =(~dev who)))) !>(`(list [@p destination:t @t])`~))
::  Draining a deferred owner DM across an already-executed bare /allow inside
::  its [after, until] stretch never replays that command against a newer
::  pending request.
::
++  test-a-deferred-lane-drain-does-not-replay-an-earlier-bare-allow
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [t1=@da t2=@da t3=@da t4=@da]
    [(add one-at ~s1) (add one-at ~s2) (add one-at ~s3) (add one-at ~s4)]
  =/  events=(list [@da incoming-event:v8:a])
    :~  [t1 (said ~nec 'first deferred' t1)]
        [t2 (said ~nec '/allow' t2)]
        (mentioned 'may I join?' t3)
        [t4 (said ~nec 'second deferred' t4)]
    ==
  =/  saved  (full-lane fixture [%dm ~nec ~])
  =.  approvals.saved
    :+  (my ~[['d0001' [~bud [%place ~] one-at]]])
      (my ~[[[~bud %place ~] 'd0001']])
    ~
  =.  activity-through.saved  one-at
  ;<  [* s=state-14:t]  bind:m
    (admit-holding saved later events (dm-page ~) ~[[t3 &]])
  ;<  ~  bind:m  (ex-equal !>((~(has in dm-grants.policy.s) ~bud)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>(`(set @p)`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by by-id.approvals.s)) !>(1))
  ;<  ~  bind:m
    (ex-equal !>(deferred.s) !>(`(map destination:t [after=@da until=@da])`(my ~[[[%dm ~nec ~] [one-at t4]]])))
  ::  Free owner-dm and drain across t1..t4 (passing t2 inside the stretch):
  ::  both deferred owner messages are admitted, while the old bare /allow at t2
  ::  is skipped and ~dev is NOT granted access.
  ;<  [* w=state-14:t]  bind:m
    (admit-holding s(jobs ~) later events (dm-page ~) ~[[t3 &]])
  ;<  ~  bind:m  (ex-equal !>(deferred.w) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.w) !>(|))
  ;<  ~  bind:m  (ex-equal !>((channel-ships w room-nest)) !>(`(set @p)`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by by-id.approvals.w)) !>(1))
  (ex-equal !>((lent (skim (admitted w) |=([who=@p *] =(~nec who))))) !>(2))
::  An /allow for a deferred channel runs as soon as the channel has room
::  (without waiting for the deferred backlog to clear), lets another
::  conversation's row behind the /allow run immediately, and admits the
::  handed-on message inside the deferred stretch exactly once.
::
++  test-an-allow-for-a-deferred-channel-runs-on-room-and-admits-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  room=destination:t  [%channel room-nest ~]
  =/  noise=(list [@da incoming-event:v8:a])
    %+  turn  (gulf 1 64)
    |=  k=@ud
    [(add one-at (mul k ~s1)) [%group-join [~bud %home] ~bud]]
  =/  [t65=@da t66=@da t67=@da t68=@da t69=@da]
    :*  (add one-at (mul 65 ~s1))
        (add one-at (mul 66 ~s1))
        (add one-at (mul 67 ~s1))
        (add one-at (mul 68 ~s1))
        (add one-at (mul 69 ~s1))
    ==
  =/  bus1=[@da incoming-event:v8:a]
    [t65 [%post [[~bus t65] t65] room-nest [~nec %home] ~[[%inline ~[[%ship ~zod] ' deferred 1']]] &]]
  =/  bus2=[@da incoming-event:v8:a]
    [t67 [%post [[~bus t67] t67] room-nest [~nec %home] ~[[%inline ~[[%ship ~zod] ' deferred 2']]] &]]
  =/  events=(list [@da incoming-event:v8:a])
    %+  weld  noise
    ^-  (list [@da incoming-event:v8:a])
    :~  bus1
        (mentioned 'may I ask?' t66)
        bus2
        [t68 (said ~nec '/allow c0001' t68)]
        [t69 (said ~nec 'behind allow' t69)]
    ==
  =/  saved  (full-lane asked room)
  =.  jobs.saved  ~
  =.  allowed.policy.saved  (silt ~[~bus])
  =.  activity-through.saved  t67
  =.  deferred.saved  (my ~[[room [one-at t67]]])
  =.  catching-up.saved  &
  ::  Wake 1: drain scans 64 noise rows (room stays deferred with 0 jobs).
  ::  Frontier runs /allow c0001 immediately (room has space) and admits ~dev's
  ::  t66 mention plus the owner's DM at t69 behind it.
  ;<  [* s1=state-14:t]  bind:m
    (admit-holding saved later events (dm-page ~) ~[[t66 &]])
  ;<  ~  bind:m  (ex-equal !>(activity-through.s1) !>(t69))
  ;<  ~  bind:m  (ex-equal !>((channel-ships s1 room-nest)) !>((silt ~[~dev])))
  ;<  ~  bind:m  (ex-equal !>((~(has by deferred.s1) room)) !>(&))
  ;<  ~  bind:m
    (ex-equal !>((lent (skim (admitted s1) |=([who=@p *] =(~nec who))))) !>(1))
  ;<  ~  bind:m
    (ex-equal !>((lent (skim (admitted s1) |=([who=@p *] =(~dev who))))) !>(1))
  ::  Wake 2: clear jobs (so job-id dedup cannot hide a replay) and finish
  ::  draining room across t65..t67: ~bus's two mentions are admitted, while
  ::  ~dev's t66 inside the stretch is skipped and stays at 1 notice total.
  ;<  [* s2=state-14:t]  bind:m
    (admit-holding s1(jobs ~) later events (dm-page ~) ~[[t66 &]])
  ;<  ~  bind:m  (ex-equal !>(deferred.s2) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s2) !>(|))
  ;<  ~  bind:m
    (ex-equal !>((lent (skim (admitted s2) |=([who=@p *] =(~bus who))))) !>(2))
  (ex-equal !>((lent (skim notices.s2 |=(n=notice:t &(=('message' kind.n) =(~dev actor.n)))))) !>(1))
::  An /allow whose waiting message goes to a channel with room runs even while
::  the owner's DM is full.
::
++  test-an-allow-runs-while-the-owners-dm-is-full
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[(mentioned 'may I ask?' one-at) [told (said ~nec '/allow c0001' told)]]
  =/  saved  (full-lane asked [%dm ~nec ~])
  =.  activity-through.saved  one-at
  ;<  [* s=state-14:t]  bind:m
    (admit-holding saved later events (dm-page ~) ~[[one-at &]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~dev])))
  %+  ex-equal  !>((skim (admitted s) |=([who=@p *] =(~dev who))))
  !>  ^-  (list [@p destination:t @t])
  ~[[~dev [%channel room-nest ~] (mention-text 'may I ask?')]]
::  ~bus's message in .room-nest waits on that conversation's first route,
::  which the head is still creating. The allow waits for the route as a
::  message there would, then runs and the mention is answered.
::
++  test-an-allow-waits-for-the-first-route-where-it-hands-on-its-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[(mentioned 'may I ask?' one-at) [told (said ~nec '/allow c0001' told)]]
  =/  to  `destination:t`[%channel room-nest ~]
  =/  sid  (identity:continuity to)
  =/  saved  asked
  =.  identities.saved  (my ~[[to sid]])
  =.  lanes.saved  (my ~[[sid [to 1 ~[%web]]]])
  =.  routes.saved  (my ~[[sid ['binding-new' %create]]])
  =.  jobs.saved  (my ~[[`@uv`1 [[~bus '1' to 'hi'] sid %create '']]])
  =.  activity-through.saved  one-at
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-holding saved later events (dm-page ~) ~[[one-at &]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>(`(set @p)`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  ;<  [caz=(list card) w=state-14:t]  bind:m
    %:  admit-holding  s(jobs ~, routes (my ~[[sid ['binding-new' %ready]]]))  later
        events  (dm-page ~)  ~[[one-at &]]
    ==
  ;<  ~  bind:m  (ex-equal !>((channel-ships w room-nest)) !>((silt ~[~dev])))
  %+  ex-equal  !>((admitted w))
  !>  ^-  (list [@p destination:t @t])
  ~[[~dev [%channel room-nest ~] (mention-text 'may I ask?')]]
::  A full lane elsewhere does not hold back an allow whose message goes
::  where there is room.
::
++  test-a-full-lane-elsewhere-does-not-delay-an-allow
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[(mentioned 'may I ask?' one-at) [told (said ~nec '/allow c0001' told)]]
  =/  saved  (full-lane asked [%channel all-nest ~])
  =.  activity-through.saved  one-at
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-holding saved later events (dm-page ~) ~[[one-at &]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~dev])))
  %+  ex-equal  !>((skim (admitted s) |=([who=@p *] =(~dev who))))
  !>  ^-  (list [@p destination:t @t])
  ~[[~dev [%channel room-nest ~] (mention-text 'may I ask?')]]
::  The bot's post in .room-nest whose thread ~dev replied in
::
++  parent-at  ~2026.9.9..10.00.00
::  As +admit-holding, with no DM page and local %channels holding the bot's
::  post at .parent-at and, live in its thread, ~dev's reply at .at
::
++  admit-replied
  |=  [saved=state-14:t now=@da events=(list [@da incoming-event:v8:a]) at=@da]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  events  (stream events)
  ;<  ~  bind:m  (boot saved now events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  (lien path |=(part=@ta =(%replies part)))
      =/  blank  *reply:v9:dv
      `!>(`replies:v9:dv`(gas:on-replies:v9:dv ~ ~[[at %& blank(id at, author ~dev)]]))
    ((holding events (dm-page ~) ~[[parent-at &]]) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  ~dev's waiting message is a reply in the thread of the bot's post, whose
::  lane is full though the channel's has room: the allow waits for room in
::  the thread, then runs and the reply is answered there.
::
++  test-an-allow-waits-for-room-in-the-thread-its-message-goes-to
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  thread  `destination:t`[%channel room-nest `parent-at]
  =/  events  ~[[one-at (reply ~dev room-nest one-at)] [told (said ~nec '/allow c0001' told)]]
  =/  saved  (full-lane asked thread)
  =.  activity-through.saved  one-at
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit-replied saved later events one-at)
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  ;<  [caz=(list card) w=state-14:t]  bind:m  (admit-replied s(jobs ~) later events one-at)
  ;<  ~  bind:m  (ex-equal !>((channel-ships w room-nest)) !>((silt ~[~dev])))
  %+  ex-equal
    !>((turn (admitted w) |=([who=@p to=destination:t *] [who to])))
  !>(`(list [@p destination:t])`~[[~dev thread]])
::  ~dev's newest message was deleted, so the allow hands nothing on and
::  needs no room: it runs at once, though .room-nest's lane is full.
::
++  test-an-allow-with-nothing-to-hand-on-does-not-wait-for-room
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[(mentioned 'may I ask?' one-at) [told (said ~nec '/allow c0001' told)]]
  =/  saved  (full-lane asked [%channel room-nest ~])
  =.  activity-through.saved  one-at
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-holding saved later events (dm-page ~) ~[[one-at |]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~dev])))
  (ex-equal !>((skim (admitted s) |=([who=@p *] =(~dev who)))) !>(`(list [@p destination:t @t])`~))
++  test-allow-answers-only-the-newest-of-three-waiting-channel-mentions
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later
        :~  (mentioned 'one' one-at)
            (mentioned 'two' two-at)
            (mentioned 'three' three-at)
            [told (said ~nec '/allow c0001' told)]
        ==
        (dm-page ~)  ~[[one-at &] [two-at &] [three-at &]]
    ==
  %+  ex-equal  !>((admitted s))
  !>  ^-  (list [@p destination:t @t])
  ~[[~dev [%channel room-nest ~] (mention-text 'three')]]
::  Activity still holds the deleted mention; local %channels has its
::  tombstone.
::
++  test-allow-answers-nothing-when-the-newest-channel-mention-was-deleted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later
        ~[(mentioned 'one' one-at) (mentioned 'two' two-at) [told (said ~nec '/allow c0001' told)]]
        (dm-page ~)  ~[[one-at &] [two-at |]]
    ==
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~dev])))
  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
::  A settings save that gives ~dev its DM accepts the invitation as an
::  allow does, but leaves what ~dev wrote before unanswered.
::
++  test-a-settings-grant-answers-no-earlier-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  next  policy:asked
  =.  dm-grants.next  (~(put in dm-grants.next) ~dev)
  ;<  [caz=(list card) s=state-14:t]  bind:m  (configure asked next)
  ;<  ~  bind:m  (ex-equal !>((accepted caz)) !>(`(list [@p ?])`~[[~dev &]]))
  ;<  ~  bind:m  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
  ;<  w=state-14:t  bind:m  ack-acceptance
  (ex-equal !>((admitted w)) !>(`(list [@p destination:t @t])`~))
++  test-reject-answers-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later
        ~[(mentioned 'hello' one-at) [told (said ~nec '/reject c0001' told)]]
        (dm-page ~[[one-at 'hello' &]])  ~[[one-at &]]
    ==
  ;<  ~  bind:m  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later  ~[[told (said ~nec '/reject d0001' told)]]
        (dm-page ~[[one-at 'hello' &]])  ~
    ==
  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
::  The ship can ask again: its next message opens a new request.
::
++  test-reject-of-a-dm-request-grants-nothing-and-declines-the-pending-invitation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-invited asked later ~[[told (said ~nec '/reject d0001' told)]] (silt ~[~dev]))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.s)) !>((silt ~['c0001' 'c0002'])))
  ;<  ~  bind:m  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~[[~dev |]]))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>(`(list [@t @t])`~[['dm/~nec' 'Denied DM request from ~dev.']])
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-rejected')) !>(1))
  ;<  ~  bind:m  (ex-equal !>(wake.s) !>(`(add start (add ~h48 ~m1))))
  ;<  ~  bind:m  (ex-equal !>((turned caz)) !>(|))
  =/  again  ~2026.9.10..00.20.00
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit s (add again ~s1) ~[[again (dm ~dev again)]])
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find:ask approvals.w ~dev ~))) !>(&))
  (ex-equal !>((lent (sent caz))) !>(1))
++  test-reject-of-a-channel-request-grants-nothing-and-declines-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-invited asked later ~[[told (said ~nec '/reject c0001' told)]] (silt ~[~dev]))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.s)) !>((silt ~['d0001' 'c0002'])))
  ;<  ~  bind:m  (ex-equal !>((declined caz)) !>(`(list [@p ?])`~))
  %+  ex-equal  !>((answered caz))
  !>(`(list [@t @t])`~[['dm/~nec' 'Denied ~dev for Room in Lux group (chat/~lux/test).']])
::  ~dev already holds a DM grant and asks in two channels; ~wes's request
::  stays. Nothing is done until %chat has the block.
::
++  test-ban-blocks-the-ship-natively-closes-all-its-requests-and-removes-its-dm-grant
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  dm-grants.policy.saved  (~(put in dm-grants.policy.saved) ~dev)
  =.  approvals.saved
    =/  open  (close:ask approvals.saved 'd0001')
    (open:ask open 'c0003' [~dev [%place `all-nest] start])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit saved later ~[[told (said ~nec '/ban c0001' told)]])
  ;<  ~  bind:m  (ex-equal !>((turn (ship-pokes %chat-block-ship caz) tail)) !>(`(list @p)`~[~dev]))
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.saved))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  [out=(list card) w=state-14:t]  bind:m  (ack-block caz ~)
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.w)) !>((silt ~['c0002'])))
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.w) !>(dm-grants.policy:asked))
  ;<  ~  bind:m  (ex-equal !>(allowed.policy.w) !>(allowed.policy.saved))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered out))
    !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-banned')) !>(1))
  (ex-equal !>(wake.w) !>(`(add start (add ~h48 ~m2))))
++  test-ban-of-a-dm-request-declines-the-pending-invitation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/ban d0001' told)]])
  ;<  ~  bind:m  (boot s later *stream:v10:a)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>((silt ~[~dev]))
    ((scries *stream:v10:a) path)
  =/  wires  (turn (ship-pokes %chat-block-ship caz) head)
  ?>  ?=([* ~] wires)
  ;<  out=(list card)  bind:m  (do-agent i.wires [~zod %chat] [%poke-ack ~])
  ;<  =vase  bind:m  get-save
  =/  w  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.w)) !>((silt ~['c0002'])))
  (ex-equal !>((declined out)) !>(`(list [@p ?])`~[[~dev |]]))
::  Two taps on Block: both see ~dev unblocked and ask %chat to block it.
::  The first block takes; the second is refused as already blocked, which
::  is the ban the owner asked for, not a failure.
::
++  test-a-second-ban-refused-as-already-blocked-is-told-as-a-ban
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  asked  later
    =/  tap  (rap 3 '/ban c0001 ' (token asked 'c0001') ~)
    :~  [told (said ~nec tap told)]
        [(add told ~s1) (said ~nec tap (add told ~s1))]
    ==
  =/  wires  (turn (ship-pokes %chat-block-ship caz) head)
  ?>  ?=([* * ~] wires)
  ;<  first=(list card)  bind:m  (do-agent i.wires [~zod %chat] [%poke-ack ~])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>((silt ~[~bel ~dev]))
    ((scries *stream:v10:a) path)
  ;<  second=(list card)  bind:m
    (do-agent i.t.wires [~zod %chat] [%poke-ack `~[leaf+"already blocked"]])
  ;<  =vase  bind:m  get-save
  =/  w  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.w)) !>((silt ~['c0002'])))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-ban-failed')) !>(0))
  =/  told-banned  'Blocked ~dev. They will no longer be able to contact the bot.'
  ;<  ~  bind:m  (ex-equal !>((answered first)) !>(`(list [@t @t])`~[['dm/~nec' told-banned]]))
  (ex-equal !>((answered second)) !>(`(list [@t @t])`~[['dm/~nec' told-banned]]))
::  A request must not look handled when the ship was never blocked.
::
++  test-a-refused-block-leaves-the-request-open-and-tells-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/ban c0001' told)]])
  ;<  [out=(list card) w=state-14:t]  bind:m  (ack-block caz `~[leaf+"no"])
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.w) !>(policy:asked))
  ;<  ~  bind:m  (ex-equal !>((declined out)) !>(`(list [@p ?])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-ban-failed')) !>(1))
  %+  ex-equal  !>((answered out))
  !>  ^-  (list [@t @t])
  ~[['dm/~nec' 'Could not block ~dev: block failed. Request stays pending, try again.']]
::  Two taps on Block: the first block is refused, the second takes. Status
::  must not keep the refusal once the owner has been told the ship is
::  blocked.
::
++  test-a-ban-that-takes-after-a-refused-block-clears-the-refusal-from-status
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  asked  later
    =/  tap  (rap 3 '/ban c0001 ' (token asked 'c0001') ~)
    :~  [told (said ~nec tap told)]
        [(add told ~s1) (said ~nec tap (add told ~s1))]
    ==
  =/  wires  (turn (ship-pokes %chat-block-ship caz) head)
  ?>  ?=([* * ~] wires)
  ;<  first=(list card)  bind:m
    (do-agent i.wires [~zod %chat] [%poke-ack `~[leaf+"no"]])
  ;<  refused=vase  bind:m  get-save
  ;<  ~  bind:m
    %+  ex-equal  !>(error:!<(state-14:t refused))
    !>('Messenger rejected a block; inspect the ship log.')
  ;<  second=(list card)  bind:m  (do-agent i.t.wires [~zod %chat] [%poke-ack ~])
  ;<  taken=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>(error:!<(state-14:t taken)) !>(''))
  %+  ex-equal  !>((answered second))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
::  %chat crashes on a block it already has, so none is asked for.
::
++  test-ban-of-a-ship-already-blocked-asks-no-block-and-closes-its-requests
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  approvals.saved  (open:ask approvals.saved 'c0004' [~bel [%place `room-nest] start])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit saved later ~[[told (said ~nec '/ban c0004' told)]])
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-block-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  %+  ex-equal  !>((answered caz))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~bel. They will no longer be able to contact the bot.']])
::  An id no request has, one a request had before it closed, and one whose
::  request expired before the wake removed it.
::
++  test-an-unknown-closed-or-expired-id-changes-nothing-and-gets-the-unknown-id-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/allow d9999' told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval found for ID: #d9999']])
  ;<  ~  bind:m  (ex-equal !>((turned caz)) !>(|))
  =/  closed  asked
  =.  approvals.closed  (close:ask approvals.closed 'd0001')
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit closed later ~[[told (said ~nec '/ban d0001' told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.closed))
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-block-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval found for ID: #d0001']])
  =/  late  (add start (add ~h48 ~m3))
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked (add late ~s1) ~[[late (said ~nec '/allow c0001' late)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  %+  ex-equal  !>((answered caz))
  !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval found for ID: #c0001']])
::  A reload catches up on the owner's command waiting in Activity without
::  the expiry each other event runs first; the overdue request is found
::  as no request.
::
++  test-a-command-caught-up-on-reload-acts-on-no-overdue-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  late  (add start (add ~h48 ~m3))
  =/  events  (stream ~[[late (said ~nec '/allow c0001' late)]])
  ;<  ~  bind:m
    (set-bowl %*(. *bowl our ~zod, src ~zod, now (add late ~s1), eny (shax 'approvals')))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/activity ~zod %activity] [& /v6])))
  ;<  ~  bind:m  (set-scry-gate (scries events))
  ;<  *  bind:m  (do-load adapter `!>(asked))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-allowed')) !>(0))
  %+  ex-equal  !>((answered caz))
  !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval found for ID: #c0001']])
::  ~bus has DM access, ~ryd is trusted, ~wes has no access. None of their
::  DM commands opens a request, records an attempt or starts a turn.
::
++  test-a-command-from-a-ship-that-is-not-the-owner-changes-nothing-and-gets-no-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  trusted.policy.saved  (my ~[[~ryd ~[%web]]])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    :~  [told (said ~bus '/allow c0001' told)]
        [(add told ~s1) (said ~wes '/ban c0002' (add told ~s1))]
        [(add told ~s2) (said ~ryd '/allow c0001' (add told ~s2))]
        [(add told ~s3) (said ~bel '/reject d0001' (add told ~s3))]
        :-  (add told ~s4)
        :*  %dm-reply  [[~bus (add told ~s4)] (add told ~s4)]  [[~zod told] told]
            [%ship ~bus]  ~[[%inline ~['/allow c0001']]]  |
        ==
    ==
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy.saved))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-block-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'permission-denied')) !>(0))
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turned caz)) !>(|))
::  Even a signed channel command is an ordinary message. The owner's
::  mention is admitted as a turn, ~dev's joins its open request.
::
++  test-a-command-in-a-channel-is-an-ordinary-message-even-from-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events
    %-  stream
    :~  [told (addressed ~nec room-nest '/allow c0001' told)]
        [(add told ~s1) (addressed ~dev room-nest '/allow c0001' (add told ~s1))]
    ==
  ;<  ~  bind:m  (boot asked later events)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~(val by jobs.s) |=(=job:t actor.input.job)))
    !>(`(list @p)`~[~nec])
  (ex-equal !>((kinds s 'permission-denied')) !>(1))
::  The host chooses the post id. Replaying a valid message under a new
::  id, changing its story in Activity or rebroadcasting an old post must
::  not give the owner another turn.
::
++  test-foreign-owner-turn-needs-a-fresh-matching-proof-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  signed
    |=  [id=@da at=@da]
    (post:sigs id at ~[[%inline ~['hello there']]])
  =/  missing  (sub told ~s1)
  =/  two  (add told ~s1)
  =/  three  (add told ~s2)
  =/  four  (add told ~s3)
  =/  posts=paged-posts:v10:dv
    :_  [~ ~ 0 0]
    %+  gas:on-posts:v10:dv  ~
    :~  (signed told told)
        (signed two told)
        (signed three three)
        (signed four (sub later ~m11))
    ==
  =/  events
    %-  stream
    :~  [missing (reply ~nec room-nest missing)]
        [told (mention ~nec room-nest told)]
    ==
  =/  retries
    %-  stream
    :~  [two (mention ~nec room-nest two)]
        [three (addressed ~nec room-nest 'different' three)]
        [four (mention ~nec room-nest four)]
    ==
  ::  Keep the route ready so catch-up can proceed past the missing parent.
  =/  ready  fixture
  =/  to=destination:t  [%channel room-nest ~]
  =/  sid  (identity:continuity to)
  =.  identities.ready  (my ~[[to sid]])
  =.  lanes.ready  (my ~[[sid [to 1 ~[%web]]]])
  =.  routes.ready  (my ~[[sid ['binding-room' %ready]]])
  =/  hands  *state:hh
  =.  bindings.hands  (my ~[['binding-room' ['tlon' 'chat/~lux/test' sid ~['*'] &]]])
  =/  read
    |=  rows=stream:v10:a
    |=  =path
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(hands)
    ?:  ?=([%gx @ %channels @ %v5 @ @ @ %posts %older *] path)  `!>(posts)
    ?:  ?=([%j *] path)  (jael:sigs path)
    ((scries rows) path)
  ;<  ~  bind:m  (boot ready later events)
  ;<  ~  bind:m  (set-scry-gate (read events))
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  first=vase  bind:m  get-save
  =/  before  !<(state-14:t first)
  ;<  ~  bind:m  (ex-equal !>((kinds before 'owner-unverified')) !>(1))
  ;<  ~  bind:m  (ex-equal !>((kinds before 'message')) !>(1))
  ::  The host resends the first signed post under a new id after reload.
  ;<  ~  bind:m  (boot before later retries)
  ;<  ~  bind:m  (set-scry-gate (read retries))
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  saved=vase  bind:m  get-save
  =/  s  !<(state-14:t saved)
  %+  ex-equal
    !>  :*  ~(wyt by jobs.s)
            (kinds s 'message')
            (kinds s 'owner-unverified')
            (kinds s 'owner-proof-refused')
        ==
  !>([1 1 2 2])
::
++  test-unverified-owner-on-foreign-host-cannot-start-a-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture later ~[[told (addressed ~nec open-nest 'use my browser' told)]])
  ;<  ~  bind:m  (ex-equal !>((kinds s 'owner-unverified')) !>(1))
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turned caz)) !>(|))
::
::  The owner hosts .home-nest, which has no rule of its own, so the owner is
::  heard there without a mention: admitted as a turn, with no request or
::  card, and the open requests unchanged.
::
++  home-nest  `nest:dv`[%chat ~nec %home]
++  test-an-unmentioned-owner-post-in-an-owner-hosted-channel-is-admitted-and-opens-no-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  (stream ~[[told (unmentioned ~nec home-nest told)]])
  ;<  ~  bind:m  (boot asked later events)
  ::  Admission reads the owner's post to tell a bot's message; it is none.
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  (lien path |=(part=@ta =(%older part)))  `!>(*paged-posts:v9:dv)
    ((scries events) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~(val by jobs.s) |=(=job:t [actor to]:input.job)))
    !>(`(list [@p destination:t])`~[[~nec [%channel home-nest ~]]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'permission-denied')) !>(0))
  (ex-equal !>((kinds s 'approval-request')) !>(0))
::  The owner's command in a DM thread is answered in that thread.
::
++  test-a-command-in-a-dm-thread-is-carried-out-and-answered-in-the-thread
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  parent  ~2026.9.10..00.01.00
  =/  event=incoming-event:v8:a
    :*  %dm-reply  [[~nec told] told]  [[~zod parent] parent]  [%ship ~nec]
        ~[[%inline ~['/reject c0001']]]  |
    ==
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit asked later ~[[told event]])
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.s)) !>((silt ~['d0001' 'c0002'])))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  :-  (address:policy-lib [%dm ~nec `[~zod parent]])
        'Denied ~dev for Room in Lux group (chat/~lux/test).'
    ==
  (ex-equal !>((turned caz)) !>(|))
::  The card's Allow button sends its text as the owner's DM post; Activity
::  reports that post as it reports a typed one.
::
++  test-a-cards-allow-button-has-the-effect-of-the-typed-command
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  =/  allow  (head (buttons blob.i.cards))
  ;<  ~  bind:m  (ex-equal !>(label.allow) !>('Allow'))
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit s later ~[[told (said ~nec text.allow told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((channel-ships w room-nest)) !>((silt ~[~dev])))
  ;<  ~  bind:m  (ex-equal !>((lent (answered caz))) !>(1))
  (ex-equal !>((turned caz)) !>(|))
::  Only code and quotes keep a DM command from running: styled text, which
::  a channel never reads as a command, is still one here.
::
++  test-a-bold-approval-command-in-the-owners-dm-is-carried-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =incoming-event:v8:a
    [%dm-post [[~nec told] told] [%ship ~nec] ~[[%inline ~[[%bold ~['/allow c0001']]]]] |]
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit asked later ~[[told incoming-event]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~dev])))
  ;<  ~  bind:m  (ex-equal !>(~(key by by-id.approvals.s)) !>((silt ~['d0001' 'c0002'])))
  ;<  ~  bind:m  (ex-equal !>((lent (answered caz))) !>(1))
  (ex-equal !>((turned caz)) !>(|))
::  The owner's DM post of .content, which shows a command rather than
::  giving it: nothing runs and nothing is answered.
::
++  runs-nothing
  |=  content=story:v9:dv
  =/  m  (mare ,~)
  ^-  form:m
  =/  =incoming-event:v8:a  [%dm-post [[~nec told] told] [%ship ~nec] content |]
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit asked later ~[[told incoming-event]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
++  test-a-command-in-inline-code-does-not-run
  %-  eval-mare
  (runs-nothing ~[[%inline ~[[%inline-code '/allow c0001']]]])
++  test-a-command-in-a-blockquote-does-not-run
  %-  eval-mare
  (runs-nothing ~[[%inline ~[[%blockquote ~['/allow c0001']]]]])
::  The command is outside the code block, and its text comes first.
::
++  test-a-command-beside-a-code-block-does-not-run
  %-  eval-mare
  (runs-nothing ~[[%inline ~['/allow c0001']] [%block %code 'echo' '']])
++  test-a-command-in-inline-code-in-a-heading-does-not-run
  %-  eval-mare
  (runs-nothing ~[[%block %header %h2 ~[[%inline-code '/allow c0001']]]])
++  test-a-command-in-inline-code-in-a-list-does-not-run
  %-  eval-mare
  %-  runs-nothing
  ~[[%block %listing [%list %unordered ~[[%item ~[[%inline-code '/allow c0001']]]] ~]]]
::  A stale card's button: its request closed and a later request got its
::  id, ~wes's or ~dev's own in another channel, or its id begins a longer
::  open id. None acts.
::
++  test-a-button-acts-only-on-the-request-its-card-was-made-for
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  tapped  (rap 3 '/allow c0001 ' (token asked 'c0001') ~)
  =/  recycled  asked
  =.  approvals.recycled
    (open:ask (close:ask approvals.recycled 'c0001') 'c0001' [~wes [%place `all-nest] start])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit recycled later ~[[told (said ~nec tapped told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.recycled))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval found for ID: #c0001']])
  =/  moved  asked
  =.  approvals.moved
    (open:ask (close:ask approvals.moved 'c0001') 'c0001' [~dev [%place `all-nest] (add start ~m6)])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit moved later ~[[told (said ~nec tapped told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.moved))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval found for ID: #c0001']])
  =/  extended  asked
  =.  approvals.extended
    (open:ask (close:ask approvals.extended 'c0001') 'c00011234' [~dev [%place `room-nest] start])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit extended later ~[[told (said ~nec (rap 3 '/ban c0001 ' (token asked 'c0001') ~) told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.extended))
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-block-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval found for ID: #c0001']])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit extended later ~[[told (said ~nec '/reject c0001' told)]])
  (ex-equal !>(~(key by by-id.approvals.s)) !>((silt ~['d0001' 'c0002'])))
::  With several open, unlike OpenClaw, a bare command acts on none and
::  lists them; with one, it acts on that one; with none, it says so.
::
++  test-a-command-without-an-id-acts-only-on-the-only-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/allow' told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  :-  'dm/~nec'
        %+  rap  3
        :~  'More than one approval is pending. Send the command again with an ID:'
            '\0ad0001 ~dev dm/~dev'
            '\0ac0001 ~dev chat/~lux/test'
            '\0ac0002 ~wes chat/~lux/test'
        ==
    ==
  =/  single  asked
  =.  approvals.single  (close:ask (close:ask approvals.single 'd0001') 'c0001')
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit single later ~[[told (said ~nec '/reject' told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(*approvals:t))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>(`(list [@t @t])`~[['dm/~nec' 'Denied ~wes for Room in Lux group (chat/~lux/test).']])
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit fixture later ~[[told (said ~nec '/reject' told)]])
  %+  ex-equal  !>((answered caz))
  !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval found.']])
::
::  The bot tells a ship whose channel mention opened a request that it waits
::  for its owner, once the owner's card is acknowledged.
::
++  waits-sent
  '~dev: I need approval from my owner, ~nec, before I can respond in this channel — I\'ve sent them the request.'
++  waits-unsent
  '~dev: I need approval from my owner, ~nec, before I can respond in this channel. I couldn\'t reach them just now — please mention me again later.'
::  The replies that tell a ship the bot waits: where they go and their text.
::
++  waiting
  |=  caz=(list card)
  ^-  (list [to=@t text=@t])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%approval-waiting @ ~] %agent [@ %channels] %poke %channel-action-2 *] c)  ~
  =/  act=*  q.q.cage.task.q.c
  ?:  ?=([%channel * %post %reply *] act)
    =/  in  ;;([%channel =nest:dv %post %reply parent=@da %add [=memo:v9:dv *]] act)
    :-  ~
    :-  (address:policy-lib [%channel nest.in `parent.in])
    (story-to-text:story content.memo.in)
  =/  in  ;;([%channel =nest:dv %post %add [=memo:v9:dv *]] act)
  `[(address:policy-lib [%channel nest.in ~]) (story-to-text:story content.memo.in)]
::  %chat's acknowledgement of the one card in .caz, with .ack, to the
::  running adapter
::
++  ack-card
  |=  [caz=(list card) ack=(unit tang)]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  wires
    %+  murn  caz
    |=(c=card ?.(?=([%pass [%approval @ @ *] %agent [@ %chat] *] c) ~ `p.c))
  ?>  ?=([* ~] wires)
  ;<  out=(list card)  bind:m  (do-agent i.wires [~zod %chat] [%poke-ack ack])
  ;<  =vase  bind:m  get-save
  (pure:m out !<(state-14:t vase))
::
++  test-a-first-channel-mention-without-access-is-told-the-bot-waits-for-its-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((waiting caz)) !>(`(list [@t @t])`~))
  ;<  [out=(list card) w=state-14:t]  bind:m  (ack-card caz ~)
  ;<  ~  bind:m
    (ex-equal !>((waiting out)) !>(`(list [@t @t])`~[['chat/~lux/test' waits-sent]]))
  (ex-equal !>(approvals.w) !>(approvals.s))
::  After the denial limit, so only the open request keeps it from being
::  told again.
::
++  test-a-second-mention-while-the-request-is-open-is-told-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  [* s=state-14:t]  bind:m  (ack-card caz ~)
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit s later ~[[~2026.9.10..00.05.00 (mention ~dev room-nest ~2026.9.10..00.05.00)]])
  ;<  ~  bind:m  (ex-equal !>((kinds w 'permission-denied')) !>(2))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>((waiting caz)) !>(`(list [@t @t])`~))
++  test-a-mention-in-a-thread-is-told-in-that-thread
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (reply ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  [out=(list card) *]  bind:m  (ack-card caz ~)
  %+  ex-equal  !>((waiting out))
  =/  thread  (address:policy-lib [%channel room-nest `~2026.9.9..10.00.00])
  !>(`(list [@t @t])`~[[thread waits-sent]])
++  test-a-blocked-ship-is-told-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~bel room-nest ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  (ex-equal !>((waiting caz)) !>(`(list [@t @t])`~))
::  A known bot's request opens and its owner is sent the card; the bot is
::  told nothing, so two bots without access to each other cannot trade
::  replies.
::
++  test-a-known-bot-is-told-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  at  ~2026.9.9..12.00.00
  =/  events  (stream ~[[at (mention ~dev room-nest at)]])
  ;<  ~  bind:m  (boot fixture start events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?.  ?=([%gx @ %channels @ %v4 %chat %'~lux' %test %posts *] path)
      ((scries events) path)
    =/  blank  *post:v9:dv
    =/  post=post:v9:dv  blank(id at, author [~dev ~ ~])
    `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ ~[[at %& post]]) ~ ~ 0 0])
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((lent (sent caz))) !>(1))
  ;<  [out=(list card) *]  bind:m  (ack-card caz ~)
  (ex-equal !>((waiting out)) !>(`(list [@t @t])`~))
++  test-a-dm-is-told-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (dm ~dev ~2026.9.9..12.00.00)]])
  ;<  ~  bind:m  (ex-equal !>((lent (sent caz))) !>(1))
  ;<  [out=(list card) *]  bind:m  (ack-card caz ~)
  ::  Nothing is posted anywhere, by DM or in a channel.
  %+  ex-equal
    !>((lien out |=(c=card ?=([%pass * %agent [@ ?(%chat %channels)] %poke *] c))))
  !>(|)
::  The rejected card closes the request, so the next mention opens it again.
::
++  test-a-mention-whose-card-is-rejected-is-told-to-mention-the-bot-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  [out=(list card) w=state-14:t]  bind:m  (ack-card caz `~[leaf+"no"])
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  (ex-equal !>((waiting out)) !>(`(list [@t @t])`~[['chat/~lux/test' waits-unsent]]))
++  test-a-refused-waiting-reply-leaves-the-request-open
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (mention ~dev room-nest ~2026.9.9..12.00.00)]])
  ;<  [out=(list card) *]  bind:m  (ack-card caz ~)
  =/  wires
    %+  murn  out
    |=(c=card ?.(?=([%pass [%approval-waiting @ ~] *] c) ~ `p.c))
  ?>  ?=([* ~] wires)
  ;<  *  bind:m  (do-agent i.wires [~zod %channels] [%poke-ack `~[leaf+"no"]])
  ;<  =vase  bind:m  get-save
  =/  w  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals.s))
  (ex-equal !>(=('' error.w)) !>(|))
::
::  The owner's listings and unban
::
::  The replies to owner commands with the card each carries, if any
::
++  carded
  |=  caz=(list card)
  ^-  (list (unit @t))
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%approval-reply @ ~] %agent [@ %chat] %poke %chat-dm-action-2 *] c)  ~
  =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
  ?>  ?=(%add -.q.q.act)
  `blob.essay.q.q.act
::  As +admit, with %chat blocking .blocked
::
++  admit-blocking
  |=  [saved=state-14:t events=(list [@da incoming-event:v8:a]) blocked=(set @p)]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  events  (stream events)
  ;<  ~  bind:m  (boot saved later events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>(blocked)
    ((scries events) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  %chat's acknowledgement, with .ack, of the unblock on .wire, while it
::  blocks .blocked
::
++  ack-unblock
  |=  [=wire ack=(unit tang) blocked=(set @p)]
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>(blocked)
    ((scries *stream:v10:a) path)
  ;<  out=(list card)  bind:m  (do-agent wire [~zod %chat] [%poke-ack ack])
  ;<  =vase  bind:m  get-save
  (pure:m out !<(state-14:t vase))
::  The buttons the owner can tap: each label and the text it sends, in
::  order, reached from the card's root through its children
::
++  tappable
  |=  blob=@t
  ^-  (list [label=@t text=@t])
  =/  all  (components blob)
  =/  find
    |=  id=json
    ^-  json
    =/  found  (skim all |=(c=json =(id (dig c ~['id']))))
    ?>  ?=([* ~] found)
    i.found
  =/  id=json  [%s 'root']
  |-  ^-  (list [label=@t text=@t])
  =/  node  (find id)
  ?>  ?=(%o -.node)
  ?:  =([%s 'Button'] (dig node ~['component']))
    :~  :-  (so:dejs:format (dig (find (dig node ~['child'])) ~['text']))
        (so:dejs:format (dig node ~['action' 'event' 'context' 'text']))
    ==
  =/  child  (~(get by p.node) 'child')
  ?^  child  $(id u.child)
  =/  kids  (~(get by p.node) 'children')
  ?~  kids  ~
  ?>  ?=(%a -.u.kids)
  %+  roll  (flop p.u.kids)
  |=  [kid=json found=(list [label=@t text=@t])]
  (weld ^$(id kid) found)
++  room-label  'Room in Lux group (chat/~lux/test)'
++  pending-tail  '\0aUse /allow, /reject, or /ban with the ID.'
::  The three open requests, oldest first, each with its id, and a card
::  whose buttons, each in its request's row, are each request's own
::
++  test-pending-lists-the-open-requests-oldest-first-with-their-ids
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/pending' told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m  (ex-equal !>((turned caz)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  :-  'dm/~nec'
        %+  rap  3
        :~  'Pending requests (3):'
            '\0a  #d0001 - DM from ~dev'
            '\0a  #c0001 - Mention in '  room-label  ' by ~dev'
            '\0a  #c0002 - Mention in '  room-label  ' by ~wes'
            pending-tail
        ==
    ==
  =/  cards  (carded caz)
  ?>  ?=([[~ @] ~] cards)
  =/  sends
    |=  [action=@t id=@t]
    (rap 3 action ' ' id ' ' (token asked id) ~)
  %+  ex-equal  !>((tappable u.i.cards))
  !>  ^-  (list [@t @t])
  %-  zing
  %+  turn  `(list @t)`~['d0001' 'c0001' 'c0002']
  |=  id=@t
  :~  ['Allow' (sends '/allow' id)]
      ['Reject' (sends '/reject' id)]
      ['Block' (sends '/ban' id)]
  ==
++  test-pending-says-so-when-none-are-open
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit fixture later ~[[told (said ~nec '/pending' told)]])
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>(`(list [@t @t])`~[['dm/~nec' 'No pending approval requests.']])
  (ex-equal !>((carded caz)) !>(`(list (unit @t))`~[~]))
::  A reload catches up on /pending before anything expires the two overdue
::  requests; only the third is listed.
::
++  test-pending-leaves-out-a-request-past-its-expiry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  late  (add start (add ~h48 ~m1))
  =/  events  (stream ~[[late (said ~nec '/pending' late)]])
  ;<  ~  bind:m
    (set-bowl %*(. *bowl our ~zod, src ~zod, now (add late ~s1), eny (shax 'approvals')))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/activity ~zod %activity] [& /v6])))
  ;<  ~  bind:m  (set-scry-gate (scries events))
  ;<  *  bind:m  (do-load adapter `!>(asked))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  :-  'dm/~nec'
      (rap 3 'Pending requests (1):\0a  #c0002 - Mention in ' room-label ' by ~wes' pending-tail ~)
  ==
::  At most 25 named and the rest counted, and a card for at most four.
::
++  test-pending-counts-the-requests-past-its-limits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit (crowd fixture 30 start) later ~[[told (said ~nec '/pending' told)]])
  =/  replies  (answered caz)
  ?>  ?=([[@ @] ~] replies)
  =/  text  (trip text.i.replies)
  ;<  ~  bind:m  (ex-equal !>((scag 22 text)) !>("Pending requests (30):"))
  ;<  ~  bind:m  (ex-equal !>((lent (fand "\0a  #" text))) !>(25))
  ;<  ~  bind:m
    %+  ex-equal  !>((crip (slag (sub (lent text) 56) text)))
    !>(`@t`(cat 3 '\0a  and 5 more.' pending-tail))
  ;<  ~  bind:m  (ex-equal !>((carded caz)) !>(`(list (unit @t))`~[~]))
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit (crowd fixture 5 start) later ~[[told (said ~nec '/pending' told)]])
  ;<  ~  bind:m  (ex-equal !>((carded caz)) !>(`(list (unit @t))`~[~]))
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit (crowd fixture 4 start) later ~[[told (said ~nec '/pending' told)]])
  =/  cards  (carded caz)
  ?>  ?=([[~ @] ~] cards)
  (ex-equal !>((lent (tappable u.i.cards))) !>(12))
::  Channel and group titles longer than a card's or a listing's room, and
::  what they are cut to
::
++  long-channel  (crip (reap 100 'c'))
++  long-group  (crip (reap 90 'g'))
++  cut-channel  (cat 3 (crip (reap 77 'c')) '...')
++  cut-group  (cat 3 (crip (reap 77 'g')) '...')
::  As +admit, with .room-nest and its group titled .long-channel and
::  .long-group
::
++  admit-titled
  |=  [saved=state-14:t now=@da events=(list [@da incoming-event:v8:a])]
  (admit-named saved now events long-channel long-group)
::  As +admit, with .room-nest titled .channel and its group .title
::
++  admit-named
  |=  $:  saved=state-14:t  now=@da  events=(list [@da incoming-event:v8:a])
          channel=@t  title=@t
      ==
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  =/  events  (stream events)
  =/  group  room-group
  =.  title.meta.group  title
  =.  channels.group
    %+  ~(jab by channels.group)  room-nest
    |=(room=channel:v9:g room(title.meta channel))
  ;<  ~  bind:m  (boot saved now events)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?&  =(%gx (snag 0 path))
            (lien path |=(part=@ta =(%groups part)))
            !(lien path |=(part=@ta =(%can-read part)))
        ==
      `!>((my ~[[[~lux %test] group]]))
    ((scries events) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::  The UTF-8 decoder crashes on a tab, which a group's title may hold. The
::  request opens, its card goes out and catch-up moves past the mention.
::
++  test-a-group-title-with-a-tab-opens-the-request-and-catch-up-moves-on
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  at  ~2026.9.9..12.00.00
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-named fixture start ~[[at (mention ~dev room-nest at)]] 'Room' (crip "Lux\09group"))
  ;<  ~  bind:m  (ex-equal !>((open s)) !>((places ~[[~dev `room-nest]])))
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>(at))
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  (ex-equal !>((says blob.i.cards 'Group: Lux group')) !>(&))
::  An untitled channel is named by its nest, which a host may make long:
::  the card's row names it by its start and end, within Messenger's limit.
::
++  test-pending-cuts-a-long-nest-in-its-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  long  `nest:dv`[%chat ~lux (crip (reap 300 'a'))]
  =/  saved  fixture
  =.  approvals.saved  (open:ask approvals.saved 'c0001' [~dev [%place `long] start])
  ;<  [caz=(list card) *]  bind:m  (admit saved later ~[[told (said ~nec '/pending' told)]])
  =/  shown  (rap 3 (crip (weld "chat/~lux/" (reap 28 'a'))) '...' (crip (reap 39 'a')) ~)
  =/  cards  (carded caz)
  ?>  ?=([[~ @] ~] cards)
  ;<  ~  bind:m  (ex-equal !>((says u.i.cards (cat 3 'Channel: ' shown))) !>(&))
  %+  ex-equal
    !>  %+  levy  (components u.i.cards)
        |=  c=json
        ?>  ?=(%o -.c)
        =/  text  (~(get by p.c) 'text')
        ?.  ?=([~ %s *] text)  &
        (lth (met 3 p.u.text) 1.000)
  !>(&)
++  test-a-card-cuts-a-long-channel-and-group-title
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  at  ~2026.9.9..12.00.00
  ;<  [caz=(list card) *]  bind:m  (admit-titled fixture start ~[[at (mention ~dev room-nest at)]])
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m
    %+  ex-equal  !>((says blob.i.cards (rap 3 'Let the bot reply to ~dev in ' cut-channel '?' ~)))
    !>(&)
  ;<  ~  bind:m  (ex-equal !>((says blob.i.cards (cat 3 'Channel: ' cut-channel))) !>(&))
  (ex-equal !>((says blob.i.cards (cat 3 'Group: ' cut-group))) !>(&))
++  test-pending-cuts-a-long-channel-and-group-title-in-its-text-and-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m  (admit-titled asked later ~[[told (said ~nec '/pending' told)]])
  =/  label  (rap 3 cut-channel ' in ' cut-group ' (chat/~lux/test)' ~)
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  :-  'dm/~nec'
        %+  rap  3
        :~  'Pending requests (3):'
            '\0a  #d0001 - DM from ~dev'
            '\0a  #c0001 - Mention in '  label  ' by ~dev'
            '\0a  #c0002 - Mention in '  label  ' by ~wes'
            pending-tail
        ==
    ==
  =/  cards  (carded caz)
  ?>  ?=([[~ @] ~] cards)
  (ex-equal !>((says u.i.cards (cat 3 'Channel: ' label))) !>(&))
++  test-banned-lists-the-blocked-ships
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-blocking fixture ~[[told (said ~nec '/banned' told)]] (silt ~[~bel ~dev]))
  ;<  ~  bind:m  (ex-equal !>((turned caz)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    ~[['dm/~nec' 'Blocked users (2):\0a  ~bel\0a  ~dev\0aTo unban: /unban ~sampel-palnet']]
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-blocking fixture ~[[told (said ~nec '/banned' told)]] ~)
  %+  ex-equal  !>((answered caz))
  !>(`(list [@t @t])`~[['dm/~nec' 'No users are currently blocked.']])
::  Nothing is granted and no request opens; ~bel may simply ask again.
::
++  test-unban-unblocks-the-ship-and-confirms-once-chat-has-the-unblock
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/unban ~bel' told)]])
  =/  asks  (ship-pokes %chat-unblock-ship caz)
  ;<  ~  bind:m  (ex-equal !>((turn asks tail)) !>(`(list @p)`~[~bel]))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ?>  ?=([* ~] asks)
  ;<  [out=(list card) w=state-14:t]  bind:m  (ack-unblock -.i.asks ~ ~)
  ;<  ~  bind:m  (ex-equal !>((answered out)) !>(`(list [@t @t])`~[['dm/~nec' 'Unblocked ~bel.']]))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-unbanned')) !>(1))
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.w) !>(policy:asked))
  ::  As OpenClaw reads it, the sig and the case are optional.
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/unban BEL' told)]])
  (ex-equal !>((turn (ship-pokes %chat-unblock-ship caz) tail)) !>(`(list @p)`~[~bel]))
++  test-a-refused-unblock-is-reported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/unban ~bel' told)]])
  =/  asks  (ship-pokes %chat-unblock-ship caz)
  ?>  ?=([* ~] asks)
  ;<  [out=(list card) w=state-14:t]  bind:m  (ack-unblock -.i.asks `~[leaf+"no"] (silt ~[~bel]))
  ;<  ~  bind:m
    (ex-equal !>((answered out)) !>(`(list [@t @t])`~[['dm/~nec' 'Failed to unblock ~bel.']]))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-unban-failed')) !>(1))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-unbanned')) !>(0))
  (ex-equal !>(=('' error.w)) !>(|))
::  Two unbans: the first unblock is refused, the second takes. Status must
::  not keep the refusal once the owner has been told the ship is unblocked.
::
++  test-an-unban-that-takes-after-a-refused-unblock-clears-the-refusal-from-status
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  asked  later
    :~  [told (said ~nec '/unban ~bel' told)]
        [(add told ~s1) (said ~nec '/unban ~bel' (add told ~s1))]
    ==
  =/  asks  (ship-pokes %chat-unblock-ship caz)
  ?>  ?=([* * ~] asks)
  ;<  [first=(list card) refused=state-14:t]  bind:m
    (ack-unblock -.i.asks `~[leaf+"no"] (silt ~[~bel]))
  ;<  ~  bind:m
    %+  ex-equal  !>(error.refused)
    !>('Messenger rejected an unblock; inspect the ship log.')
  ;<  [second=(list card) w=state-14:t]  bind:m  (ack-unblock -.i.t.asks ~ ~)
  ;<  ~  bind:m  (ex-equal !>(error.w) !>(''))
  (ex-equal !>((answered second)) !>(`(list [@t @t])`~[['dm/~nec' 'Unblocked ~bel.']]))
::  Two unbans both see ~bel blocked; the second unblock is refused because
::  the first took, which is the unban the owner asked for.
::
++  test-a-second-unban-refused-as-not-blocked-is-told-as-an-unban
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  asked  later
    :~  [told (said ~nec '/unban ~bel' told)]
        [(add told ~s1) (said ~nec '/unban ~bel' (add told ~s1))]
    ==
  =/  asks  (ship-pokes %chat-unblock-ship caz)
  ?>  ?=([* * ~] asks)
  ;<  [first=(list card) *]  bind:m  (ack-unblock -.i.asks ~ ~)
  ;<  [second=(list card) w=state-14:t]  bind:m
    (ack-unblock -.i.t.asks `~[leaf+"not blocked"] ~)
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-unban-failed')) !>(0))
  ;<  ~  bind:m  (ex-equal !>((answered first)) !>(`(list [@t @t])`~[['dm/~nec' 'Unblocked ~bel.']]))
  (ex-equal !>((answered second)) !>(`(list [@t @t])`~[['dm/~nec' 'Unblocked ~bel.']]))
::  %chat crashes on an unblock of a ship it does not block, so none is
::  asked for.
::
++  test-unban-of-a-ship-not-blocked-asks-nothing-and-says-so
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit asked later ~[[told (said ~nec '/unban ~dev' told)]])
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-unblock-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  %+  ex-equal  !>((answered caz))
  !>(`(list [@t @t])`~[['dm/~nec' '~dev is not blocked.']])
++  test-unban-without-a-ship-gets-the-usage-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  asked  later
    :~  [told (said ~nec '/unban' told)]
        [(add told ~s1) (said ~nec '/unban sampel palnet' (add told ~s1))]
    ==
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-unblock-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m  (ex-equal !>((turned caz)) !>(|))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  ['dm/~nec' 'Usage: /unban ~ship-name']
      ['dm/~nec' 'Usage: /unban ~ship-name']
  ==
::  ~bus has DM access, ~ryd is trusted, ~wes has no access: each command is
::  dropped as their /allow is, opening no request and starting no turn.
::
++  test-a-listing-or-unban-from-a-ship-that-is-not-the-owner-changes-nothing-and-gets-no-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  trusted.policy.saved  (my ~[[~ryd ~[%web]]])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    :~  [told (said ~bus '/pending' told)]
        [(add told ~s1) (said ~wes '/banned' (add told ~s1))]
        [(add told ~s2) (said ~ryd '/unban ~bel' (add told ~s2))]
        [(add told ~s3) (said ~wes '/pending' (add told ~s3))]
    ==
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy.saved))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-unblock-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'permission-denied')) !>(0))
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turned caz)) !>(|))
::  In a channel the owner's /pending is an ordinary message, admitted as a
::  turn; ~dev's /unban is an attempt that joins its open request.
::
++  test-the-owners-listing-in-a-channel-is-not-taken
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events
    %-  stream
    :~  [told (addressed ~nec room-nest '/pending' told)]
        [(add told ~s1) (addressed ~dev room-nest '/unban ~bel' (add told ~s1))]
    ==
  ;<  ~  bind:m  (boot asked later events)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-unblock-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~(val by jobs.s) |=(=job:t actor.input.job)))
    !>(`(list @p)`~[~nec])
  (ex-equal !>((kinds s 'permission-denied')) !>(1))
::  The owner's approval commands in a channel, /revoke included, are each an ordinary message, admitted as a turn.
::
++  test-the-owners-approval-commands-in-a-channel-are-ordinary-messages
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  %+  roll
    ^-  (list @t)
    :~  '/allow c0001'  '/reject c0001'  '/ban c0002'  '/pending'  '/banned'
        '/unban ~bel'  '/revoke ~bus'  '/revoke ~bus chat/~lux/test'
    ==
  |=  [text=@t done=_(pure:m ~)]
  ;<  ~  bind:m  done
  (not-taken text)
::  The owner's .text in .room-nest changes nothing and is admitted as a turn
::
++  not-taken
  |=  text=@t
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  channel-grants.policy.saved  (my ~[[room-nest (silt ~[~bus])]])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit saved later ~[[told (addressed ~nec room-nest text told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy.saved))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-block-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-unblock-ship caz)) !>(`(list [wire @p])`~))
  %+  ex-equal  !>((turn ~(val by jobs.s) |=(=job:t actor.input.job)))
  !>(`(list @p)`~[~nec])
::
::  /revoke: in the owner's DM, the owner takes back a ship's grant in one
::  place
::
++  afterwards  ~2026.9.10..00.20.00
::  ~bus holds its DM, .room-nest and .all-nest; ~dev holds .room-nest.
::
++  revoking
  ^-  state-14:t
  =/  s  fixture
  =.  channel-grants.policy.s
    (my ~[[room-nest (silt ~[~bus ~dev])] [all-nest (silt ~[~bus])]])
  s
::  ~bus writes to the bot in .room-nest, .all-nest and its DM, after
::  .later
::
++  bus-everywhere
  ^-  (list [@da incoming-event:v8:a])
  =/  one  (add later ~m1)
  =/  two  (add later ~m2)
  =/  three  (add later ~m3)
  :~  [one (addressed ~bus room-nest 'in the room' one)]
      [two (addressed ~bus all-nest 'in the busy channel' two)]
      [three (said ~bus 'in the dm' three)]
  ==
++  where-admitted
  |=  s=state-14:t
  ^-  (set [@p destination:t])
  (silt (turn ~(val by jobs.s) |=(=job:t [actor to]:input.job)))
++  room-revoked
  |=  who=@p
  ^-  @t
  %+  rap  3
  :~  'Revoked '  (scot %p who)  ' for Room in Lux group (chat/~lux/test).'
      ' They will no longer be able to interact in this channel.'
  ==
::  ~dev holds .room-nest alone, and ~wes its DM alone: each /revoke takes
::  back that one grant. The reply goes to the owner's DM; no turn starts.
::
++  test-revoke-of-a-ship-with-one-grant-takes-it-back
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  revoking
  =.  dm-grants.policy.saved  (silt ~[~bus ~wes])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    :~  [told (said ~nec '/revoke ~dev' told)]
        [(add told ~s1) (said ~nec '/revoke ~wes' (add told ~s1))]
    ==
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~bus])))
  ;<  ~  bind:m  (ex-equal !>((channel-ships s all-nest)) !>((silt ~[~bus])))
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus])))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  ['dm/~nec' (room-revoked ~dev)]
        ['dm/~nec' 'Revoked DM access for ~wes. They will no longer be able to message the bot.']
    ==
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-revoked')) !>(2))
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-block-ship caz)) !>(`(list [wire @p])`~))
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turned caz)) !>(|))
::  ~bus holds three grants: nothing is taken back, and the owner is told
::  what to type for each.
::
++  test-revoke-of-a-ship-with-several-grants-takes-none-back-and-lists-them
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit revoking later ~[[told (said ~nec '/revoke ~bus' told)]])
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:revoking))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-revoked')) !>(0))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  :-  'dm/~nec'
      %+  rap  3
      :~  '~bus has access in more than one place. Send the command again with one:'
          '\0a/revoke ~bus dm'
          '\0a/revoke ~bus chat/~lux/busy'
          '\0a/revoke ~bus chat/~lux/test'
      ==
  ==
::  Naming .room-nest takes back that grant alone: ~bus is no longer
::  answered there, and still is in its DM and in .all-nest. Naming its DM
::  takes back that grant alone.
::
++  test-revoke-of-a-ship-in-a-named-place-takes-back-that-grant-alone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit revoking later ~[[told (said ~nec '/revoke ~bus chat/~lux/test' told)]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~dev])))
  ;<  ~  bind:m  (ex-equal !>((channel-ships s all-nest)) !>((silt ~[~bus])))
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus])))
  ;<  ~  bind:m
    (ex-equal !>((answered caz)) !>(`(list [@t @t])`~[['dm/~nec' (room-revoked ~bus)]]))
  ;<  [* w=state-14:t]  bind:m  (admit s afterwards bus-everywhere)
  ;<  ~  bind:m
    %+  ex-equal  !>((where-admitted w))
    !>((silt `(list [@p destination:t])`~[[~bus [%channel all-nest ~]] [~bus [%dm ~bus ~]]]))
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit revoking later ~[[told (said ~nec '/revoke ~bus dm' told)]])
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>(`(set @p)`~))
  ;<  ~  bind:m  (ex-equal !>(channel-grants.policy.s) !>(channel-grants.policy:revoking))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  ~[['dm/~nec' 'Revoked DM access for ~bus. They will no longer be able to message the bot.']]
::  ~bus's queued work in .room-nest is dropped and its running work there
::  fenced; its work in .all-nest and ~dev's in .room-nest are kept, with
::  every route.
::
++  test-revoke-cancels-the-ships-work-in-that-place-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  room  `destination:t`[%channel room-nest ~]
  =/  busy  `destination:t`[%channel all-nest ~]
  =/  room-sid  (identity:continuity room)
  =/  busy-sid  (identity:continuity busy)
  =/  saved  revoking
  =.  saved
    %=  saved
      identities  (my ~[[room room-sid] [busy busy-sid]])
      lanes  (my ~[[room-sid [room 1 ~[%web]]] [busy-sid [busy 1 ~[%web]]]])
      routes  (my ~[[room-sid ['binding-room' %ready]] [busy-sid ['binding-busy' %ready]]])
      jobs
        %-  my
        :~  [0v1 [[~bus 'e1' room 'hi'] room-sid %bind '']]
            [0v2 [[~bus 'e2' busy 'hi'] busy-sid %bind '']]
            [0v3 [[~dev 'e3' room 'hi'] room-sid %bind '']]
        ==
    ==
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit saved later ~[[told (said ~nec '/revoke ~bus chat/~lux/test' told)]])
  =/  acts=(list *)
    %+  murn  caz
    |=  c=card
    ?.  ?=([%pass * %agent * %poke %harness-action-1 *] c)  ~
    `q.q.cage.task.q.c
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim acts |=(act=* ?=([%fence-actor *] act))))
    !>(`(list *)`~[[%fence-actor room-sid '~bus']])
  ;<  ~  bind:m  (ex-equal !>((lien acts |=(act=* ?=([%fence *] act)))) !>(|))
  ;<  ~  bind:m  (ex-equal !>(~(key by routes.s)) !>((silt ~[room-sid busy-sid])))
  (ex-equal !>(~(key by jobs.s)) !>((silt ~[0v2 0v3])))
::  Eight of the owner's messages fill its DM's queue. The owner's /revoke
::  there starts no turn, so it is carried out at once.
::
++  test-a-full-queue-in-the-owners-dm-does-not-delay-its-revoke
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  `destination:t`[%dm ~nec ~]
  =/  own-sid  (identity:continuity own)
  =/  saved  revoking
  =.  saved
    %=  saved
      identities  (my ~[[own own-sid]])
      lanes  (my ~[[own-sid [own 1 ~[%web]]]])
      routes  (my ~[[own-sid ['binding-own' %ready]]])
      jobs
        %-  malt
        %+  turn  (gulf 1 8)
        |=  n=@ud
        ^-  [@uv job:t]
        [`@uv`n [[~nec (scot %ud n) own 'hi'] own-sid %bind '']]
    ==
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit saved later ~[[told (said ~nec '/revoke ~dev' told)]])
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~bus])))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.s)) !>(8))
  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~[['dm/~nec' (room-revoked ~dev)]]))
::  .s with sixty-four of ~bus's jobs in .all-nest, a full adapter queue
::
++  busy-jobs
  |=  s=state-14:t
  ^-  state-14:t
  =/  busy  `destination:t`[%channel all-nest ~]
  =/  busy-sid  (identity:continuity busy)
  %=  s
    identities  (my ~[[busy busy-sid]])
    lanes  (my ~[[busy-sid [busy 1 ~[%web]]]])
    routes  (my ~[[busy-sid ['binding-busy' %ready]]])
    jobs
      %-  malt
      %+  turn  (gulf 1 64)
      |=  n=@ud
      ^-  [@uv job:t]
      [`@uv`n [[~bus (scot %ud n) busy 'hi'] busy-sid %bind '']]
  ==
::  Catch-up stops before the next message at a full queue. The owner's
::  /revoke and /pending next in line start no turn, so they are carried
::  out at once; ~bus's mention in .room-nest, whose lane has room, waits.
::
++  test-a-full-adapter-queue-does-not-delay-the-owners-revoke-next-in-line
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  next  (add told ~s1)
  =/  after  (add told ~s2)
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  (busy-jobs revoking)  later
    :~  [told (said ~nec '/revoke ~dev' told)]
        [next (said ~nec '/pending' next)]
        [after (addressed ~bus room-nest 'one more' after)]
    ==
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~bus])))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.s)) !>(64))
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>(next))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  ['dm/~nec' (room-revoked ~dev)]
      ['dm/~nec' 'No pending approval requests.']
  ==
::  An allow answers the message waiting on its request, which a full
::  queue would refuse behind the cutoff the grant moves: it waits for room
::  as that message would, then runs and the message is answered.
::
++  test-an-allow-waits-for-room-in-a-full-queue-then-answers-its-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[[told (said ~nec '/allow d0001' told)]]
  =/  page  (dm-page ~[[one-at 'may I ask?' &]])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-holding (busy-jobs asked) later events page ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>(dm-grants.policy:asked))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit-holding s(jobs ~) later events page ~)
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.w) !>((silt ~[~bus ~dev])))
  %+  ex-equal  !>((admitted w))
  !>(`(list [@p destination:t @t])`~[[~dev [%dm ~dev ~] 'may I ask?']])
::  ~dev's waiting message was deleted, so the allow hands nothing on and
::  starts no turn: it passes the full adapter queue at once.
::
++  test-an-allow-with-nothing-to-hand-on-passes-a-full-queue
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[[told (said ~nec '/allow d0001' told)]]
  =/  page  (dm-page ~[[one-at 'may I ask?' |]])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit-holding (busy-jobs asked) later events page ~)
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.s) !>((silt ~[~bus ~dev])))
  (ex-equal !>(activity-through.s) !>(told))
::  .open-nest answers every reader: once ~bus's grant there is gone, the
::  owner is told ~bus still has access.
::
++  test-revoke-in-a-channel-open-to-everyone-says-the-ship-keeps-access
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  revoking
  =.  channel-grants.policy.saved
    (~(put by channel-grants.policy.saved) open-nest (silt ~[~bus]))
  ;<  [caz=(list card) s=state-14:t]  bind:m
    (admit saved later ~[[told (said ~nec '/revoke ~bus chat/~lux/open' told)]])
  ;<  ~  bind:m  (ex-equal !>(channel-grants.policy.s) !>(channel-grants.policy:revoking))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  :-  'dm/~nec'
      'Removed ~bus\'s grant for Lux group (chat/~lux/open), but they still have access there from settings; change it there.'
  ==
::  ~ryd is trusted and ~bud allowed, ~bud with a DM grant as well. Neither
::  /revoke changes anything, and the owner is told why.
::
++  test-revoke-of-a-ship-with-access-everywhere-changes-nothing-and-says-so
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  revoking
  =.  trusted.policy.saved  (my ~[[~ryd ~[%web]]])
  =.  allowed.policy.saved  (silt ~[~bud])
  =.  dm-grants.policy.saved  (silt ~[~bus ~bud])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    :~  [told (said ~nec '/revoke ~ryd' told)]
        [(add told ~s1) (said ~nec '/revoke ~bud dm' (add told ~s1))]
    ==
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy.saved))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-revoked')) !>(0))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  ['dm/~nec' '~ryd has access everywhere from settings; change it there.']
      ['dm/~nec' '~bud has access everywhere from settings; change it there.']
  ==
::  ~dev holds .room-nest but not its DM; ~wes holds nothing.
::
++  test-revoke-of-a-ship-without-a-grant-there-changes-nothing-and-says-so
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  revoking  later
    :~  [told (said ~nec '/revoke ~dev dm' told)]
        [(add told ~s1) (said ~nec '/revoke ~wes chat/~lux/test' (add told ~s1))]
        [(add told ~s2) (said ~nec '/revoke ~wes' (add told ~s2))]
    ==
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:revoking))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-revoked')) !>(0))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  ['dm/~nec' '~dev has no DM access to revoke.']
      ['dm/~nec' '~wes has no access to revoke in Room in Lux group (chat/~lux/test).']
      ['dm/~nec' '~wes has no access to revoke.']
  ==
::  No ship, or a place that is not `dm` or a channel's nest.
::
++  test-revoke-without-a-ship-or-a-place-gets-the-usage-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  revoking  later
    :~  [told (said ~nec '/revoke' told)]
        [(add told ~s1) (said ~nec '/revoke sampel palnet' (add told ~s1))]
        [(add told ~s2) (said ~nec '/revoke ~bus the room' (add told ~s2))]
    ==
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:revoking))
  ;<  ~  bind:m  (ex-equal !>((turned caz)) !>(|))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  ['dm/~nec' 'Usage: /revoke ~ship-name']
      ['dm/~nec' 'Usage: /revoke ~ship-name']
      ['dm/~nec' 'Usage: /revoke ~ship-name']
  ==
::  ~bus holds its DM and .room-nest; ~dev and ~wes hold neither. Each DM
::  /revoke is dropped as their /allow is.
::
++  test-a-revoke-from-a-ship-that-is-not-the-owner-changes-nothing-and-gets-no-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  revoking
  =.  channel-grants.policy.saved
    (my ~[[room-nest (silt ~[~bus])] [all-nest (silt ~[~bus])]])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    :~  [told (said ~bus '/revoke ~dev' told)]
        [(add told ~s1) (said ~wes '/revoke ~bus dm' (add told ~s1))]
    ==
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy.saved))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-revoked')) !>(0))
  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
::  Revoked, ~dev is not blocked: its next mention there opens a new
::  request, and the owner gets its card.
::
++  test-a-revoked-ship-may-ask-again-and-a-new-request-opens
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [revoked=(list card) s=state-14:t]  bind:m
    (admit revoking later ~[[told (said ~nec '/revoke ~dev' told)]])
  ;<  ~  bind:m  (ex-equal !>((ship-pokes %chat-block-ship revoked)) !>(`(list [wire @p])`~))
  =/  at  (add later ~m1)
  ;<  [caz=(list card) w=state-14:t]  bind:m
    (admit s afterwards ~[[at (addressed ~dev room-nest 'may I again?' at)]])
  ;<  ~  bind:m  (ex-equal !>((open w)) !>((places ~[[~dev `room-nest]])))
  ;<  ~  bind:m  (ex-equal !>((lent (sent caz))) !>(1))
  (ex-equal !>(jobs.w) !>(`(map @uv job:t)`~))
::  Open ~dev's request by a mention in .room-nest, reload the adapter at
::  .now with .change made to its state, then acknowledge the card with
::  .ack: the replies that tell a ship the bot waits, and the state after
::
++  ack-after
  |=  [change=$-(state-14:t state-14:t) now=@da ack=(unit tang)]
  =/  m  (mare ,[(list [@t @t]) state-14:t])
  ^-  form:m
  =/  at  ~2026.9.9..12.00.00
  ;<  [caz=(list card) s=state-14:t]  bind:m  (admit fixture start ~[[at (mention ~dev room-nest at)]])
  ;<  ~  bind:m  (boot (change s) now *stream:v10:a)
  ;<  [out=(list card) w=state-14:t]  bind:m  (ack-card caz ack)
  (pure:m (waiting out) w)
::  The acknowledgement names its request by its button token, so a request
::  that closed, expired or gave its id to another meanwhile is told
::  nothing.
::
++  test-a-card-acknowledged-after-its-request-closed-expired-or-gave-up-its-id-tells-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  closed
    |=  s=state-14:t
    s(approvals (close:ask approvals.s (requested s ~dev `room-nest)))
  =/  reused
    |=  s=state-14:t
    =/  id  (requested s ~dev `room-nest)
    s(approvals (open:ask (close:ask approvals.s id) id [~wes [%place `room-nest] (add start ~m1)]))
  ;<  [told=(list [@t @t]) *]  bind:m  (ack-after closed start ~)
  ;<  ~  bind:m  (ex-equal !>(told) !>(`(list [@t @t])`~))
  ;<  [told=(list [@t @t]) *]  bind:m  (ack-after closed start `~[leaf+"no"])
  ;<  ~  bind:m  (ex-equal !>(told) !>(`(list [@t @t])`~))
  ;<  [told=(list [@t @t]) w=state-14:t]  bind:m
    (ack-after |=(s=state-14:t s) (add start ~h49) ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>(told) !>(`(list [@t @t])`~))
  ;<  [told=(list [@t @t]) w=state-14:t]  bind:m  (ack-after reused start ~)
  ;<  ~  bind:m  (ex-equal !>(~(wyt by by-id.approvals.w)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(told) !>(`(list [@t @t])`~))
  ::  A refused card does not close the request that took its id.
  ;<  [told=(list [@t @t]) w=state-14:t]  bind:m  (ack-after reused start `~[leaf+"no"])
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~(val by by-id.approvals.w) |=(=approval:t who.approval)))
    !>(`(list @p)`~[~wes])
  (ex-equal !>(told) !>(`(list [@t @t])`~))
::  In one catch-up, ~dev's mention opens a request, the owner's bare
::  /reject closes it, and ~bus's mention opens another with the same id
::  and opening time. ~dev's card's acknowledgement tells nobody; ~bus's
::  tells ~bus once.
::
++  test-a-card-acknowledged-after-its-id-and-time-went-to-another-tells-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  one  ~2026.9.9..12.00.00
  =/  two  ~2026.9.9..12.00.01
  =/  three  ~2026.9.9..12.00.02
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  start
    :~  [one (mention ~dev room-nest one)]
        [two (said ~nec '/reject' two)]
        [three (mention ~bus room-nest three)]
    ==
  ;<  ~  bind:m  (ex-equal !>(~(wyt by by-id.approvals.s)) !>(1))
  =/  wires
    %+  murn  caz
    |=(c=card ?.(?=([%pass [%approval @ @ *] %agent [@ %chat] *] c) ~ `p.c))
  ;<  ~  bind:m  (ex-equal !>((lent wires)) !>(2))
  ?>  ?=([* * ~] wires)
  ;<  first=(list card)  bind:m  (do-agent i.wires [~zod %chat] [%poke-ack ~])
  ;<  second=(list card)  bind:m  (do-agent i.t.wires [~zod %chat] [%poke-ack ~])
  =/  waits  '~bus: I need approval from my owner, ~nec, before I can respond in this channel — I\'ve sent them the request.'
  %+  ex-equal  !>((weld (waiting first) (waiting second)))
  !>(`(list [@t @t])`~[['chat/~lux/test' waits]])
::  The reply would name the owner now; the card went to the one before.
::
++  test-a-card-acknowledged-after-the-owner-changed-tells-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  moved  |=(s=state-14:t s(owner.policy `~bus))
  ;<  [told=(list [@t @t]) w=state-14:t]  bind:m  (ack-after moved start ~)
  ;<  ~  bind:m  (ex-equal !>(told) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by by-id.approvals.w)) !>(1))
  ;<  [told=(list [@t @t]) w=state-14:t]  bind:m  (ack-after moved start `~[leaf+"no"])
  ;<  ~  bind:m  (ex-equal !>(told) !>(`(list [@t @t])`~))
  (ex-equal !>(approvals.w) !>(*approvals:t))
::  The story of the owner's one DM reply in .caz
::
++  reply-story
  |=  caz=(list card)
  ^-  story:v9:dv
  =/  stories
    %+  murn  caz
    |=  c=card
    ?.  ?=([%pass [%approval-reply @ ~] %agent [@ %chat] %poke %chat-dm-action-2 *] c)  ~
    =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
    ?>  ?=(%add -.q.q.act)
    `content.essay.q.q.act
  ?>  ?=([* ~] stories)
  i.stories
::  Titles and names a host could set to make the owner's client show a
::  link, an image or a table, a mention, formatting, a line of its own or
::  reversed text, or more than a label's eighty characters, each with what
::  a reply or a card shows of it
::
++  hostile
  ^-  (list [title=@t shown=@t])
  =/  fffd  0xbd.bfef
  :~  ['[Tap](https://evil.example)' '[Tap](https://evil.example)']
      ['x\0a![a](https://evil.example/a.png)\0a' 'x ![a](https://evil.example/a.png) ']
      ['a ~zod b' 'a ~zod b']
      ['**x**' '**x**']
      :-  '| a | b |\0a|---|---|\0a| [x](https://evil.example) | c |'
      '| a | b | |---|---| | [x](https://evil.example) | c |'
      [(rap 3 'Room' 0xa8.80e2 'Next' ~) 'Room Next']
      [(rap 3 'Room' 0xae.80e2 'ABC' ~) 'RoomABC']
      [(rep 3 (reap 400 0x80)) (rap 3 (snoc `(list @)`(reap 77 fffd) '...'))]
  ==
::  Whether .reply shows a host's value as written: the verses and line
::  breaks of .ordinary, the reply for an ordinary value; plain text with no
::  control character but for mentions of ships other than ~zod; and .shown,
::  if given, among its text
::
++  as-written
  |=  [reply=story:v9:dv ordinary=story:v9:dv shown=(unit @t)]
  ^-  ?
  =/  inlines
    |=  verses=story:v9:dv
    ^-  (list inline:v9:dv)
    %-  zing
    %+  turn  verses
    |=  =verse:v9:dv
    ^-  (list inline:v9:dv)
    ?.(?=(%inline -.verse) ~ p.verse)
  =/  breaks
    |=  verses=story:v9:dv
    (lent (skim (inlines verses) |=(i=inline:v9:dv ?=([%break *] i))))
  ?&  =((lent reply) (lent ordinary))
      (levy reply |=(=verse:v9:dv ?=(%inline -.verse)))
      =((breaks reply) (breaks ordinary))
      %+  levy  (inlines reply)
      |=  i=inline:v9:dv
      ?@  i  (levy (trip i) |=(c=@ (gte c 32)))
      &(?=(?(%ship %break) -.i) !=([%ship ~zod] i))
      ?~  shown  &
      ?=(^ (find (trip u.shown) (trip (story-to-text:story reply))))
  ==
::  A host's channel title is shown in the reply to /allow and to /reject as
::  written, and an ordinary title as before.
::
++  test-allow-and-reject-show-a-channel-title-as-written
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  orders=(list [command=@t ordinary=@t])
    :~  :-  '/allow c0001'
        'Approved ~dev for Room in Lux group (chat/~lux/test). They will be able to interact in this channel.'
        ['/reject c0001' 'Denied ~dev for Room in Lux group (chat/~lux/test).']
    ==
  |-  ^-  form:m
  ?~  orders  (pure:m ~)
  =/  events  ~[[told (said ~nec command.i.orders told)]]
  ;<  [caz=(list card) *]  bind:m  (admit-named asked later events 'Room' 'Lux group')
  =/  ordinary  (reply-story caz)
  ;<  ~  bind:m  (ex-equal !>(ordinary) !>((text-to-story:story ordinary.i.orders)))
  =/  titles  hostile
  |-  ^-  form:m
  ?~  titles  ^$(orders t.orders)
  ;<  [caz=(list card) *]  bind:m  (admit-named asked later events title.i.titles 'Lux group')
  ;<  ~  bind:m
    (ex-equal !>((as-written (reply-story caz) ordinary `shown.i.titles)) !>(&))
  $(titles t.titles)
::  The card for a mention names the channel by its host's title as written,
::  on one line of at most eighty characters.
::
++  test-a-request-card-shows-a-channel-title-as-written
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  at  ~2026.9.9..12.00.00
  =/  events  ~[[at (mention ~dev room-nest at)]]
  =/  titles=(list [title=@t shown=@t])  [['Room' 'Room'] hostile]
  |-  ^-  form:m
  ?~  titles  (pure:m ~)
  ;<  [caz=(list card) *]  bind:m  (admit-named fixture start events title.i.titles 'Lux group')
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m
    (ex-equal !>((says blob.i.cards (cat 3 'Channel: ' shown.i.titles))) !>(&))
  ;<  ~  bind:m
    %+  ex-equal
      !>((says blob.i.cards (rap 3 'Let the bot reply to ~dev in ' shown.i.titles '?' ~)))
    !>(&)
  $(titles t.titles)
::  A bare command among several requests lists each with its place, a
::  channel's name, which its host sets, as written.
::
++  test-choices-show-a-channel-name-as-written
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[[told (said ~nec '/allow' told)]]
  ;<  [caz=(list card) *]  bind:m  (admit asked later events)
  =/  ordinary  (reply-story caz)
  ;<  ~  bind:m
    %+  ex-equal  !>(ordinary)
    !>  %-  text-to-story:story
        %+  rap  3
        :~  'More than one approval is pending. Send the command again with an ID:'
            '\0ad0001 ~dev dm/~dev'
            '\0ac0001 ~dev chat/~lux/test'
            '\0ac0002 ~wes chat/~lux/test'
        ==
  =/  titles  hostile
  |-  ^-  form:m
  ?~  titles  (pure:m ~)
  =/  saved  asked
  =/  nest  `nest:dv`[%chat ~lux ^-(@tas ^-(@ title.i.titles))]
  =.  approvals.saved
    (open:ask (close:ask approvals.saved 'c0002') 'c0002' [~wes [%place `nest] (add start ~m2)])
  ;<  [caz=(list card) *]  bind:m  (admit saved later events)
  ;<  ~  bind:m  (ex-equal !>((as-written (reply-story caz) ordinary ~)) !>(&))
  $(titles t.titles)
::  A host's channel title is shown as written in the /pending reply and on
::  one line in its card, and an ordinary title as before.
::
++  test-pending-shows-a-channel-title-as-written
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  ~[[told (said ~nec '/pending' told)]]
  ;<  [caz=(list card) *]  bind:m  (admit-named asked later events 'Room' 'Lux group')
  =/  ordinary  (reply-story caz)
  ;<  ~  bind:m
    %+  ex-equal  !>(ordinary)
    !>  %-  text-to-story:story
        %+  rap  3
        :~  'Pending requests (3):\0a'
            '\0a  #d0001 - DM from ~dev'
            '\0a  #c0001 - Mention in '  room-label  ' by ~dev'
            '\0a  #c0002 - Mention in '  room-label  ' by ~wes'
            '\0a\0aUse /allow, /reject, or /ban with the ID.'
        ==
  =/  titles  hostile
  |-  ^-  form:m
  ?~  titles  (pure:m ~)
  ;<  [caz=(list card) *]  bind:m  (admit-named asked later events title.i.titles 'Lux group')
  ;<  ~  bind:m
    (ex-equal !>((as-written (reply-story caz) ordinary `shown.i.titles)) !>(&))
  =/  cards  (carded caz)
  ?>  ?=([[~ @] ~] cards)
  =/  label  (rap 3 shown.i.titles ' in Lux group (chat/~lux/test)' ~)
  ;<  ~  bind:m  (ex-equal !>((says u.i.cards (cat 3 'Channel: ' label))) !>(&))
  $(titles t.titles)
::  A host's channel title is shown as written in the /revoke replies that
::  name the channel, and an ordinary title as before.
::
++  test-revoke-shows-a-channel-title-as-written
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  orders=(list [command=@t ordinary=@t])
    :~  ['/revoke ~dev' (room-revoked ~dev)]
        :-  '/revoke ~wes chat/~lux/test'
        '~wes has no access to revoke in Room in Lux group (chat/~lux/test).'
    ==
  |-  ^-  form:m
  ?~  orders  (pure:m ~)
  =/  events  ~[[told (said ~nec command.i.orders told)]]
  ;<  [caz=(list card) *]  bind:m  (admit-named revoking later events 'Room' 'Lux group')
  =/  ordinary  (reply-story caz)
  ;<  ~  bind:m  (ex-equal !>(ordinary) !>((text-to-story:story ordinary.i.orders)))
  =/  titles  hostile
  |-  ^-  form:m
  ?~  titles  ^$(orders t.orders)
  ;<  [caz=(list card) *]  bind:m  (admit-named revoking later events title.i.titles 'Lux group')
  ;<  ~  bind:m
    (ex-equal !>((as-written (reply-story caz) ordinary `shown.i.titles)) !>(&))
  $(titles t.titles)
::  The commands /revoke suggests are text to type back, not mentions.
::
++  test-revoke-suggests-commands-as-plain-text
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    (admit revoking later ~[[told (said ~nec '/revoke ~bus' told)]])
  %+  ex-equal  !>((reply-story caz))
  !>  ^-  story:v9:dv
  :~  :-  %inline
      :~  [%ship ~bus]
          ' has access in more than one place. Send the command again with one:'
          [%break ~]  '/revoke ~bus dm'
          [%break ~]  '/revoke ~bus chat/~lux/busy'
          [%break ~]  '/revoke ~bus chat/~lux/test'
  ==  ==
::  A channel title that shows nothing, here only a direction control, is
::  no title: the card and the reply name the channel by its name.
::
++  test-a-channel-title-that-shows-nothing-is-no-title
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  blank  (rap 3 0xae.80e2 ' ' ~)
  =/  at  ~2026.9.9..12.00.00
  ;<  [caz=(list card) *]  bind:m
    (admit-named fixture start ~[[at (mention ~dev room-nest at)]] blank 'Lux group')
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m
    (ex-equal !>((says blob.i.cards 'Let the bot reply to ~dev in test?')) !>(&))
  ;<  [caz=(list card) *]  bind:m
    (admit-named asked later ~[[told (said ~nec '/allow c0001' told)]] blank 'Lux group')
  %+  ex-equal  !>((reply-story caz))
  !>  %-  text-to-story:story
      'Approved ~dev for Lux group (chat/~lux/test). They will be able to interact in this channel.'
::  A channel's nest over eighty characters is suggested whole, and the
::  command, sent back, takes the grant there back.
::
++  test-revoke-suggests-a-long-nest-whole
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  long  `nest:dv`[%chat ~lux ^-(@tas ^-(@ (crip (reap 100 'a'))))]
  =/  saved  fixture
  =.  channel-grants.policy.saved  (my ~[[long (silt ~[~bus])]])
  ;<  [caz=(list card) *]  bind:m
    (admit saved later ~[[told (said ~nec '/revoke ~bus' told)]])
  =/  command  (rap 3 '/revoke ~bus chat/~lux/' (crip (reap 100 'a')) ~)
  ;<  ~  bind:m
    %+  ex-equal  !>((reply-story caz))
    !>  ^-  story:v9:dv
    :~  :-  %inline
        :~  [%ship ~bus]
            ' has access in more than one place. Send the command again with one:'
            [%break ~]  '/revoke ~bus dm'
            [%break ~]  command
    ==  ==
  ;<  [* s=state-14:t]  bind:m  (admit saved later ~[[told (said ~nec command told)]])
  (ex-equal !>((channel-ships s long)) !>(`(set @p)`~))
::  ~dev's newest mention is too long for the bot to take. It is still the
::  newest attempt, so the allow answers neither it nor the older mention.
::
++  test-allow-answers-nothing-when-the-newest-mention-is-too-long
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %:  admit-holding  asked  later
        :~  (mentioned 'may I ask?' one-at)
            (mentioned (crip (reap 70.000 'a')) two-at)
            [told (said ~nec '/allow c0001' told)]
        ==
        (dm-page ~)  ~[[one-at &] [two-at &]]
    ==
  ;<  ~  bind:m  (ex-equal !>((channel-ships s room-nest)) !>((silt ~[~dev])))
  (ex-equal !>((admitted s)) !>(`(list [@p destination:t @t])`~))
::
::  /owner-listen: in the owner's DM, the owner reads and sets the switch
::  and its choice for a channel
::
++  owned-nest  `nest:dv`[%chat ~nec %home]
++  bot-nest  `nest:dv`[%chat ~zod %own]
::  The switch is read, turned off and read again; each reply goes to the
::  owner's DM and no turn starts.
::
++  test-owner-listen-all-sets-the-switch-and-answers-in-the-owners-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  later
    :~  [told (said ~nec '/owner-listen all' told)]
        [(add told ~s1) (said ~nec '/owner-listen ALL off' (add told ~s1))]
        [(add told ~s2) (said ~nec '/owner-listen all' (add told ~s2))]
    ==
  ;<  ~  bind:m  (ex-equal !>(owner-listen.policy.s) !>(|))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(%*(. policy:fixture owner-listen |)))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  ['dm/~nec' 'Global owner-listen: on.']
        ['dm/~nec' 'Global owner-listen is now off.']
        ['dm/~nec' 'Global owner-listen: off.']
    ==
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turned caz)) !>(|))
::  A channel without a choice reports the default by its host: off in
::  ~lux's, on in another of the owner's. The owner turns a channel off or
::  on whoever hosts it: an owner's, the bot's own and ~lux's. A choice of
::  on where the owner hosts the channel, the default there, is stored too.
::  The status lists only the owner's choices, off and then on.
::
++  test-owner-listen-sets-and-lists-the-owners-choices
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  later
    :~  [told (said ~nec '/owner-listen chat/~lux/test' told)]
        [(add told ~s1) (said ~nec '/owner-listen chat/~nec/home off' (add told ~s1))]
        [(add told ~s2) (said ~nec '/owner-listen chat/~zod/own Off' (add told ~s2))]
        [(add told ~s3) (said ~nec '/owner-listen chat/~lux/test on' (add told ~s3))]
        [(add told ~s4) (said ~nec '/owner-listen chat/~nec/kept on' (add told ~s4))]
        [(add told ~s5) (said ~nec '/owner-listen all' (add told ~s5))]
        [(add told ~s6) (said ~nec '/owner-listen chat/~nec/home on' (add told ~s6))]
        [(add told ~s7) (said ~nec '/owner-listen chat/~zod/own' (add told ~s7))]
        [(add told ~s8) (said ~nec '/owner-listen chat/~nec/else' (add told ~s8))]
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>(heard.policy.s)
    !>  %-  my
        ^-  (list [p=nest:dv q=?])
        :~  [owned-nest &]  [bot-nest |]  [[%chat ~lux %test] &]  [[%chat ~nec %kept] &]
        ==
  ;<  ~  bind:m  (ex-equal !>(owner-listen.policy.s) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  ['dm/~nec' 'Owner-listen is off in chat/~lux/test.']
        ['dm/~nec' 'Owner-listen is off in chat/~nec/home.']
        ['dm/~nec' 'Owner-listen is off in chat/~zod/own.']
        ['dm/~nec' 'Owner-listen is on in chat/~lux/test.']
        ['dm/~nec' 'Owner-listen is on in chat/~nec/kept.']
        :-  'dm/~nec'
        %-  crip
        ;:  weld
          "Global owner-listen: on.\0aOff in:\0a• chat/~nec/home\0a• chat/~zod/own"
          "\0aOn in:\0a• chat/~lux/test\0a• chat/~nec/kept"
        ==
        ['dm/~nec' 'Owner-listen is on in chat/~nec/home.']
        ['dm/~nec' 'Owner-listen is off in chat/~zod/own.']
        ['dm/~nec' 'Owner-listen is on in chat/~nec/else.']
    ==
  ::  A host inside a nest stays text, as /owner-listen reads it back.
  ;<  ~  bind:m  (ex-equal !>((mentions caz)) !>(|))
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turned caz)) !>(|))
::  With the switch off, turning a channel on is stored, and the reply says
::  the switch is off and how to turn it on. The owner is heard there once
::  the switch is on.
::
++  test-a-channel-turned-on-while-the-switch-is-off-is-stored-and-says-so
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  owner-listen.policy.saved  |
  =.  heard.policy.saved  (my ~[[owned-nest |]])
  =/  room=nest:dv  [%chat ~lux %test]
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    :~  [told (said ~nec '/owner-listen chat/~nec/home on' told)]
        [(add told ~s1) (said ~nec '/owner-listen chat/~lux/test on' (add told ~s1))]
        [(add told ~s2) (said ~nec '/owner-listen chat/~lux/test' (add told ~s2))]
        [(add told ~s3) (said ~nec '/owner-listen all on' (add told ~s3))]
        [(add told ~s4) (said ~nec '/owner-listen chat/~lux/test' (add told ~s4))]
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>(heard.policy.s)
    !>((my `(list [p=nest:dv q=?])`~[[owned-nest &] [room &]]))
  ;<  ~  bind:m  (ex-equal !>(owner-listen.policy.s) !>(&))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  :-  'dm/~nec'
      'Owner-listen is on in chat/~nec/home, but off for all channels. Send /owner-listen all on.'
      :-  'dm/~nec'
      'Owner-listen is on in chat/~lux/test, but off for all channels. Send /owner-listen all on.'
      ['dm/~nec' 'Owner-listen is off for all channels.']
      ['dm/~nec' 'Global owner-listen is now on.']
      ['dm/~nec' 'Owner-listen is on in chat/~lux/test.']
  ==
::  With the switch off, turning a channel off is still stored, so it stays
::  unheard once the switch is turned back on.
::
++  test-a-channel-turned-off-while-the-switch-is-off-is-stored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  owner-listen.policy.saved  |
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    ~[[told (said ~nec '/owner-listen chat/~nec/home off' told)]]
  ;<  ~  bind:m  (ex-equal !>(owner-listen.policy.s) !>(|))
  ;<  ~  bind:m  (ex-equal !>(heard.policy.s) !>((my ~[[owned-nest |]])))
  %+  ex-equal  !>((answered caz))
  !>(`(list [@t @t])`~[['dm/~nec' 'Owner-listen is off in chat/~nec/home.']])
::  Text outside the grammar, OpenClaw's own forms included, changes
::  nothing and gets the usage reply.
::
++  test-owner-listen-outside-its-grammar-gets-the-usage-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  fixture  later
    :~  [told (said ~nec '/owner-listen' told)]
        [(add told ~s1) (said ~nec '/owner-listen off all' (add told ~s1))]
        [(add told ~s2) (said ~nec '/owner-listen off chat/~nec/home' (add told ~s2))]
        [(add told ~s3) (said ~nec '/owner-listen dm off' (add told ~s3))]
    ==
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:fixture))
  ;<  ~  bind:m  (ex-equal !>((turned caz)) !>(|))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  =/  usage  'Usage: /owner-listen <channel-nest|all> [on|off]'
  :~  ['dm/~nec' usage]
      ['dm/~nec' usage]
      ['dm/~nec' usage]
      ['dm/~nec' usage]
  ==
::  ~bus has DM access, ~ryd is trusted, ~wes has no access: each one's
::  /owner-listen is dropped as their /allow is.
::
++  test-an-owner-listen-from-a-ship-that-is-not-the-owner-changes-nothing-and-gets-no-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  trusted.policy.saved  (my ~[[~ryd ~[%web]]])
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    :~  [told (said ~bus '/owner-listen all off' told)]
        [(add told ~s1) (said ~ryd '/owner-listen chat/~nec/home off' (add told ~s1))]
        [(add told ~s2) (said ~wes '/owner-listen all' (add told ~s2))]
    ==
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy.saved))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'permission-denied')) !>(0))
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turned caz)) !>(|))
::  A heard /owner-listen in a channel, the owner's or an allowed ship's,
::  gets a pointer to the DM in the channel, changes nothing and starts no
::  turn, the owner's unmentioned one heard by owner-listen included. An
::  unheard one gets nothing, and a quoted one is the speaker's words,
::  admitted as a turn.
::
++  test-owner-listen-in-a-channel-points-to-the-dm-and-changes-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  allowed.policy.saved  (silt ~[~bus])
  =.  heard.policy.saved  (my ~[[room-nest &]])
  =/  quoted=incoming-event:v8:a
    =/  at  (add told ~s4)
    :*  %post  [[~nec at] at]  room-nest  [~lux %test]
        ~[[%inline ~[[%ship ~zod] ' ' [%blockquote ~['/owner-listen all off']]]]]
        &
    ==
  ;<  [caz=(list card) s=state-14:t]  bind:m
    %^  admit  saved  later
    :~  [told (addressed ~nec room-nest '/owner-listen all off' told)]
        [(add told ~s1) (addressed ~bus room-nest '/owner-listen chat/~nec/home off' (add told ~s1))]
        :-  (add told ~s2)
        [%post [[~bus (add told ~s2)] (add told ~s2)] room-nest [~lux %test] ~[[%inline ~['/owner-listen all off']]] |]
        :-  (add told ~s3)
        [%post [[~nec (add told ~s3)] (add told ~s3)] room-nest [~lux %test] ~[[%inline ~['/owner-listen all off']]] |]
        [(add told ~s4) quoted]
    ==
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy.saved))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  ['chat/~lux/test' 'Send /owner-listen in a DM with me.']
        ['chat/~lux/test' 'Send /owner-listen in a DM with me.']
        ['chat/~lux/test' 'Send /owner-listen in a DM with me.']
    ==
  %+  ex-equal  !>((turn ~(val by jobs.s) |=(=job:t actor.input.job)))
  !>(`(list @p)`~[~nec])
::
::  Quotes for an allowed message. ~dev's waiting DM cites a post, and the
::  owner allows it. The reference is read for the actor and event of the
::  input the adapter hands the head. ~lux/staff seats only ~nec and governs
::  .staff-nest; ~lux/lore seats only ~dev and governs .lore-nest.
::
++  staff-nest  `nest:dv`[%chat ~lux %staff]
++  lore-nest  `nest:dv`[%chat ~lux %lore]
++  cited-at  ~2026.9.9..11.00.00
++  seating
  |=  [chan=nest:dv who=@p]
  ^-  group:v9:g
  =/  group  *group:v9:g
  =.  seats.group  (my ~[[who `seat:v9:g`[~ ~2026.9.9]]])
  group(channels (my ~[[chan *channel:v9:g]]))
::  As +holding, with staff and lore held, each group's read gate admitting
::  the ships it seats, and lore holding ~nec's post at .cited-at. A read
::  of a message in staff blocks the test.
::
++  quote-scries
  |=  [events=stream:v10:a page=paged-writs:v7:cv]
  |=  =path
  ^-  (unit vase)
  =/  held=native:channel-read
    =/  n  channel-state
    n(held (~(gas by held.n) ~[[staff-nest [~lux %staff]] [lore-nest [~lux %lore]]]))
  =/  native  (answer:channel-read held path)
  ?^  native  u.native
  =/  groups=(map flag:g group:v9:g)
    %-  my
    :~  [[~lux %test] room-group]
        [[~lux %staff] (seating staff-nest ~nec)]
        [[~lux %lore] (seating lore-nest ~dev)]
    ==
  ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)  `!>(groups)
  ?:  ?=([%gx @ %groups @ %v2 %groups @ @ %channels %can-read %noun ~] path)
    =/  =flag:g  [(slav %p i.t.t.t.t.t.t.path) i.t.t.t.t.t.t.t.path]
    =/  seats  seats:(~(got by groups) flag)
    `!>(|=([who=@p *] (~(has by seats) who)))
  ?:  ?=([%gx @ %harness @ %hand-index %noun ~] path)  `!>((reindex:hd *state:hh))
  ?:  ?=([%gd @ %groups @ %$ ~] path)  `!>(%groups)
  ?:  ?=([%cu @ %groups @ %mar %groups-3 %hoon ~] path)  `!>(|)
  ?:  ?=([%gx @ %channels @ %v4 %chat %'~lux' %staff *] path)  ~
  ?:  ?=([%gx @ %channels @ %v4 %chat %'~lux' %lore %posts %older @ %'1' %outline %channel-posts-4 ~] path)
    =/  p=post:v9:dv  *post:v9:dv
    =/  row=[@da (may:v9:dv post:v9:dv)]
      [cited-at %& p(id cited-at, author ~nec, sent cited-at, content ~[[%inline ~['the lore words']]])]
    `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ ~[row]) ~ ~ 0 0])
  ((holding events page ~) path)
::  The observations among .caz the adapter hands the head
::
++  handed
  |=  caz=(list card)
  ^-  (list [binding=@t event=@t actor=@t text=@t])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass * %agent [@ %harness] %poke %harness-hand *] c)  ~
  =/  act  act:;;(request:hh q.q.cage.task.q.c)
  ?.  ?=(%observe -.act)  ~
  `+.act
::  ~dev's waiting DM cites ~nec's post in .cite; the owner allows it. The
::  reference read for the input handed to the head, with its actor and
::  event, while the head has bound it and not yet taken it
::
++  allowed-reference
  |=  cite=nest:dv
  =/  m  (mare ,(unit @t))
  ^-  form:m
  =/  text
    (rap 3 '[citation: /1/chan/chat/~lux/' name.cite '/msg/' (crip (a-co:co cited-at)) ']' ~)
  =/  page  (dm-page ~[[one-at text &]])
  =/  events  (stream ~[[told (said ~nec '/allow d0001' told)]])
  ;<  ~  bind:m  (boot asked later events)
  ;<  ~  bind:m  (set-scry-gate (quote-scries events page))
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-14:t vase)
  =/  jobs  ~(tap by jobs.s)
  ?>  ?=([* ~] jobs)
  =/  [id=@uv =job:t]  i.jobs
  =/  epoch  (scot %ud epoch:(~(got by lanes.s) sid.job))
  =/  done=sign:agent:gall  [%fact %noun !>(`(each json @t)`[%& ~])]
  ;<  *  bind:m  (do-agent /route/[sid.job]/[epoch]/create [~zod %harness] [%poke-ack ~])
  ;<  caz=(list card)  bind:m  (do-agent /hand/bind/(scot %uv id) [~zod %harness] done)
  =/  seen  (handed caz)
  ?>  ?=([* ~] seen)
  =/  [binding=@t event=@t actor=@t *]  i.seen
  ;<  =cage  bind:m  (got-peek /x/context/[sid.job]/[binding]/[actor]/[event])
  (pure:m !<((unit @t) q.cage))
++  quotes-any
  |=  reference=(unit @t)
  ^-  ?
  ?~  reference  |
  ?=(^ (find "Posts the current speaker quoted." (trip u.reference)))
::  Staff is readable by the owner who allowed the message, not by ~dev,
::  who sent it: no quote. Lore is readable by ~dev, whatever the owner's
::  seat: the quote is shown.
::
++  test-an-allowed-message-is-quoted-for-its-sender-not-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  staff=(unit @t)  bind:m  (allowed-reference staff-nest)
  ;<  lore=(unit @t)  bind:m  (allowed-reference lore-nest)
  ?>  ?=(^ lore)
  %+  ex-equal
    !>([(quotes-any staff) (quotes-any lore) ?=(^ (find "the lore words" (trip u.lore)))])
  !>([| & &])
--
