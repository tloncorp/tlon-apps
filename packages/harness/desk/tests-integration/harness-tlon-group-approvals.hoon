::  Group invite requests: an invite to a group from a ship that is not an
::  owner and is not on the group invite list opens one request for the
::  group, and the owner is sent one card for it. Full adapter, synthetic scries only; no emitted cards
::  are executed.
::  -test /=harness=/tests-integration/harness-tlon-group-approvals
/-  t=harness-tlon, g=groups-ver, a=activity-ver, hh=harness-hand,
    dv=channels-ver, cv=chat-ver
/+  *test-agent, policy-lib=harness-tlon-policy, story=harness-tlon-story,
    ask=harness-tlon-approval, migrate=harness-tlon-migrate
/=  adapter  /app/harness-tlon
/=  channel-read  /tests-integration/harness-tlon-channel-read
|%
++  club  `flag:g`[~lux %club]
++  room-nest  `nest:dv`[%chat ~lux %test]
++  start  ~2026.9.10
++  later  ~2026.9.10..00.10.00
++  told  ~2026.9.10..00.05.00
++  comet  `@p`(bex 100)
::  ~nec owns the bot, ~wes is on the allowed list and ~sev on the group
::  invite list; ~dev, ~bus and ~bel have no ship-wide access, ~bus holds a
::  DM grant, and the bot blocks ~bel.
::
++  fixture
  ^-  state-13:t
  =/  s=state-13:t  *state-13:t
  =.  owner-initialized.s  1
  =.  activity-through.s  ~2026.9.9
  =.  policy.s  [& `~nec ~ %mentions (silt ~[~wes]) ~ (silt ~[~bus]) ~ & ~ (silt ~[~sev])]
  s
::  ~dev's request for .club, opened at .start
::
++  asked
  ^-  state-13:t
  =/  s  fixture
  s(approvals (open:ask *approvals:t 'g0001' [~dev [%group club] start]))
::  The group the bot was invited to and has joined: .room-nest, whose
::  members are ~dev and ~bus
::
++  room-group
  ^-  group:v9:g
  =/  group  *group:v9:g
  =.  seats.group
    %-  malt
    %+  turn  `(list @p)`~[~dev ~bus]
    |=(who=@p [who `seat:v9:g`[~ ~2026.9.9]])
  =/  room  *channel:v9:g
  =.  title.meta.room  'Room'
  =.  title.meta.group  'Club'
  group(channels (my ~[[room-nest room]]))
::  The groups' records on the ship: .club's preview, which a decline
::  leaves, and an invite to each group in .held from its ship
::
++  invites
  |=  held=(list [=flag:g who=@p])
  ^-  foreigns:v8:g
  (titled-invites 'Club' held)
::  As +invites, with .club's preview titled .title
::
++  titled-invites
  |=  [title=@t held=(list [=flag:g who=@p])]
  ^-  foreigns:v8:g
  =/  =preview:v8:g  *preview:v8:g
  =.  title.meta.preview  title
  =/  base=foreigns:v8:g  (my ~[[club `foreign:v8:g`[~ ~ `preview ~ ~]]])
  %+  roll  held
  |:  [[flag=*flag:g who=*@p] foreigns=base]
  =/  =invite:v8:g  *invite:v8:g
  =.  invite  invite(flag flag, from who, preview preview, valid &)
  =/  had  (~(gut by foreigns) flag `foreign:v8:g`[~ ~ `preview ~ ~])
  (~(put by foreigns) flag had(invites [invite invites.had]))
::  ~dev's invite to .club, on the ship
::
++  dev-invite  `(list [flag:g @p])`~[[club ~dev]]
++  head-connected
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/head ~zod %harness] [& /hand-events]))
++  invite
  |=  who=@p
  ^-  incoming-event:v8:a
  [%group-invite club who]
++  mention
  |=  [who=@p at=@da]
  ^-  incoming-event:v8:a
  [%post [[who at] at] room-nest [~lux %club] ~[[%inline ~[[%ship ~zod] ' hello']]] &]
++  said
  |=  [who=@p text=@t at=@da]
  ^-  incoming-event:v8:a
  [%dm-post [[who at] at] [%ship who] ~[[%inline ~[text]]] |]
++  stream
  |=  events=(list [at=@da event=incoming-event:v8:a])
  ^-  stream:v10:a
  %+  roll  events
  |=  [[at=@da event=incoming-event:v8:a] =stream:v10:a]
  (put:on-stream:v10:a stream at [event | |])
::  The ship's agents, with the invites in .held on the ship
::
++  scries
  |=  [events=stream:v10:a held=(list [flag:g @p])]
  |=  =path
  ^-  (unit vase)
  ::  The bot is in .room-nest, which names .club in its permissions.
  =/  native  (answer:channel-read (holding:channel-read room-nest club) path)
  ?^  native  u.native
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %chat @ %dm @ ~] path)  `!>(|)
  ?:  ?=([%gx @ %groups @ %v1 %foreigns %noun ~] path)  `!>((invites held))
  ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([who=@p *] &))
  ?:  (lien path |=(part=@ta =(%groups part)))  `!>((my ~[[club room-group]]))
  ?:  (lien path |=(part=@ta =(%cron-session part)))  `!>(~)
  ?:  =(%$ (rear path))  `!>(&)
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(`(set @p)`~)
  ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>((silt ~[~bel]))
  ?:  ?=([%gx @ %activity @ %v6 %all %noun ~] path)  `!>(events)
  ?:  ?=([%gx @ %channels @ %v4 @ @ @ %posts *] path)
    `!>(*paged-posts:v9:dv)
  ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)  `!>(`json`[%a ~])
  ~
++  boot
  |=  [saved=vase now=@da events=stream:v10:a held=(list [flag:g @p])]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now, eny (shax 'groups')))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m  (set-scry-gate (scries events held))
  ;<  *  bind:m  (do-load adapter `saved)
  ;<  ~  bind:m  head-connected
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  head-connected
::  Load .saved at .now, then deliver .events through Activity catch-up,
::  with ~dev's invite to .club on the ship
::
++  admit
  |=  [saved=state-13:t now=@da events=(list [@da incoming-event:v8:a])]
  (admit-held saved now events dev-invite)
::  As +admit, with the invites in .held on the ship
::
++  admit-held
  |=  $:  saved=state-13:t  now=@da  events=(list [@da incoming-event:v8:a])
          held=(list [flag:g @p])
      ==
  =/  m  (mare ,[(list card) state-13:t])
  ^-  form:m
  ;<  ~  bind:m  (boot !>(saved) now (stream events) held)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-13:t vase))
::  %groups' acknowledgement, with .ack, of the one join or decline in .caz,
::  while the invites in .held are on the ship
::
++  ack-groups
  |=  [caz=(list card) ack=(unit tang) held=(list [flag:g @p])]
  =/  m  (mare ,[(list card) state-13:t])
  ^-  form:m
  =/  wires
    %+  murn  caz
    |=  c=card
    ?.  ?=([%pass * %agent [@ %groups] %poke ?(%group-join %invite-decline) *] c)  ~
    `p.c
  ?>  ?=([* ~] wires)
  ;<  ~  bind:m  (set-scry-gate (scries *stream:v10:a held))
  ;<  out=(list card)  bind:m  (do-agent i.wires [~zod %groups] [%poke-ack ack])
  ;<  =vase  bind:m  get-save
  (pure:m out !<(state-13:t vase))
::  %chat's acknowledgement of the one block in .caz
::
++  ack-block
  |=  caz=(list card)
  (ack-block-with caz ~)
::  %chat's acknowledgement, with .ack, of the one block in .caz
::
++  ack-block-with
  |=  [caz=(list card) ack=(unit tang)]
  =/  m  (mare ,[(list card) state-13:t])
  ^-  form:m
  =/  wires
    %+  murn  caz
    |=  c=card
    ?.  ?=([%pass * %agent [@ %chat] %poke %chat-block-ship *] c)  ~
    `p.c
  ?>  ?=([* ~] wires)
  ;<  out=(list card)  bind:m  (do-agent i.wires [~zod %chat] [%poke-ack ack])
  ;<  =vase  bind:m  get-save
  (pure:m out !<(state-13:t vase))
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
::  The groups joined.
::
++  joins
  |=  caz=(list card)
  ^-  (list flag:g)
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass * %agent [@ %groups] %poke %group-join *] c)  ~
  `-:!<([flag:g ?] q.cage.task.q.c)
::  The group invites declined: their wires and groups.
::
++  declines
  |=  caz=(list card)
  ^-  (list [wire flag:g])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass * %agent [@ %groups] %poke %invite-decline *] c)  ~
  `[p.c !<(flag:g q.cage.task.q.c)]
::  The native blocks asked of %chat.
::
++  blocks
  |=  caz=(list card)
  ^-  (list @p)
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass * %agent [@ %chat] %poke %chat-block-ship *] c)  ~
  `!<(@p q.cage.task.q.c)
::  The replies to approval commands: where they go and their text.
::
++  answered
  |=  caz=(list card)
  ^-  (list [to=@t text=@t])
  %+  murn  caz
  |=  c=card
  ?.  ?=([%pass [%approval-reply @ ~] %agent * %poke *] c)  ~
  =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
  ?>  ?=(%add -.q.q.act)
  `[(address:policy-lib [%dm p.act ~]) (story-to-text:story content.essay.q.q.act)]
::  Whether any card hands the head work for a turn.
::
++  turned
  |=  caz=(list card)
  ^-  ?
  (lien caz |=(c=card ?=([%pass * %agent [@ %harness] %poke %harness-hand *] c)))
++  kinds
  |=  [s=state-13:t kind=@t]
  ^-  @ud
  (lent (skim notices.s |=(n=notice:t =(kind kind.n))))
++  requests
  |=  s=state-13:t
  ^-  (list approval:t)
  ~(val by by-id.approvals.s)
++  dig
  |=  [=json keys=(list @t)]
  ^-  ^json
  ?~  keys  json
  ?>  ?=(%o -.json)
  $(json (~(got by p.json) i.keys), keys t.keys)
::  Whether any component of the card's A2UI update says .words.
::
++  says
  |=  [blob=@t words=@t]
  ^-  ?
  =/  parsed  (need (de:json:html blob))
  ?>  ?=([%a [%o *] ~] parsed)
  =/  messages  (dig i.p.parsed ~['messages'])
  ?>  ?=([%a * * ~] messages)
  =/  parts  (dig i.t.p.messages ~['updateComponents' 'components'])
  ?>  ?=(%a -.parts)
  %+  lien  p.parts
  |=  c=json
  ?>  ?=(%o -.c)
  =(`[%s words] (~(get by p.c) 'text'))
++  label  'Club (~lux/club)'
::
++  test-a-group-invite-from-a-ship-without-ship-wide-access-sends-the-owner-one-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (invite ~dev)]])
  ;<  ~  bind:m  (ex-equal !>((requests s)) !>(`(list approval:t)`~[[~dev [%group club] start]]))
  ;<  ~  bind:m  (ex-equal !>((cut 3 [0 1] (head ~(tap in ~(key by by-id.approvals.s))))) !>('g'))
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m  (ex-equal !>(to.i.cards) !>(~nec))
  ;<  ~  bind:m
    (ex-equal !>(text.i.cards) !>((cat 3 'Group invite request from ~dev for ' label)))
  ;<  ~  bind:m  (ex-equal !>((says blob.i.cards 'Group invite')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((says blob.i.cards 'Let the bot join Club?')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((says blob.i.cards 'Inviter: ~dev')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((says blob.i.cards (cat 3 'Group: ' label))) !>(&))
  (ex-equal !>((kinds s 'approval-request')) !>(1))
::  From the inviter again, then from another ship: one request per group.
::
++  test-a-second-invite-to-the-group-from-any-ship-sends-no-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-13:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (invite ~dev)]])
  ;<  ~  bind:m  (ex-equal !>((lent (requests s))) !>(1))
  ;<  [caz=(list card) w=state-13:t]  bind:m
    %:  admit-held  s  later
      :~  [~2026.9.10..00.06.00 (invite ~dev)]
          [~2026.9.10..00.07.00 (invite ~bus)]
      ==
      ~[[club ~dev] [club ~bus]]
    ==
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(`(list [@p @t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  (ex-equal !>(approvals.w) !>(approvals.s))
++  test-an-invite-from-the-owner-or-a-ship-on-the-invite-list-joins-without-a-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held fixture start ~[[~2026.9.9..12.00.00 (invite ~sev)]] ~[[club ~sev]])
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~[club]))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(`(list [@p @t @t])`~))
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(*approvals:t))
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held fixture start ~[[~2026.9.9..12.00.00 (invite ~nec)]] ~[[club ~nec]])
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~[club]))
  (ex-equal !>(approvals.s) !>(*approvals:t))
::  ~bel is on the group invite list but the bot blocks it now: its invite
::  joins nothing, and no card asks about a ship the owner blocked.
::
++  test-a-blocked-ship-on-the-invite-list-does-not-make-the-bot-join
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  listed  fixture
  =.  invite-allowed.policy.listed  (silt ~[~bel])
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held listed start ~[[~2026.9.9..12.00.00 (invite ~bel)]] ~[[club ~bel]])
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(`(list [@p @t @t])`~))
  (ex-equal !>(approvals.s) !>(*approvals:t))
::  ~wes may DM the bot but is not on the group invite list: its invite
::  asks the owner, as any other ship's does, and joins nothing.
::
++  test-a-ship-allowed-to-dm-the-bot-but-not-on-the-invite-list-asks-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held fixture start ~[[~2026.9.9..12.00.00 (invite ~wes)]] ~[[club ~wes]])
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>((requests s)) !>(`(list approval:t)`~[[~wes [%group club] start]]))
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m  (ex-equal !>(to.i.cards) !>(~nec))
  (ex-equal !>(text.i.cards) !>((cat 3 'Group invite request from ~wes for ' label)))
::  A trusted ship not on the group invite list is asked about too.
::
++  test-a-trusted-ship-not-on-the-invite-list-asks-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  trusting  fixture
  =.  trusted.policy.trusting  (my ~[[~lur ~[%web]]])
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held trusting start ~[[~2026.9.9..12.00.00 (invite ~lur)]] ~[[club ~lur]])
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>((requests s)) !>(`(list approval:t)`~[[~lur [%group club] start]]))
  (ex-equal !>((lent (sent caz))) !>(1))
::  Turned off, the bot does not watch Activity, so neither the owner's nor
::  a listed ship's invite on the ship joins a group or asks anybody.
::
++  test-a-disabled-bot-watches-no-activity-so-no-invite-joins-or-asks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  off  fixture
  =.  enabled.policy.off  |
  =/  events
    %-  stream
    :~  [~2026.9.9..12.00.00 (invite ~nec)]
        [~2026.9.9..12.00.01 (invite ~sev)]
    ==
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now start, eny (shax 'groups')))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m  (set-scry-gate (scries events ~[[club ~nec] [club ~sev]]))
  ;<  loaded=(list card)  bind:m  (do-load adapter `!>(off))
  ;<  ~  bind:m  head-connected
  ;<  woken=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  =/  caz  (weld loaded woken)
  ;<  ~  bind:m
    %+  ex-equal  !>((lien caz |=(c=card ?=([%pass * %agent [@ %activity] %watch *] c))))
    !>(|)
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(`(list [@p @t @t])`~))
  ;<  =vase  bind:m  get-save
  (ex-equal !>(approvals:!<(state-13:t vase)) !>(*approvals:t))
::  An invite from ~wes, pending on the ship when the bot upgraded from the
::  version without the group invite list, is not joined on catch-up:
::  ~wes is asked about like any ship not on the list.
::
++  test-an-invite-pending-at-the-upgrade-from-a-ship-allowed-to-dm-asks-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  old  *state-12:migrate
  =.  owner-initialized.old  1
  =.  activity-through.old  ~2026.9.9
  =.  policy.old  [& `~nec ~ %mentions (silt ~[~wes]) ~ (silt ~[~bus]) ~ & ~]
  =/  held  `(list [flag:g @p])`~[[club ~wes]]
  ;<  ~  bind:m  (boot !>(old) start (stream ~[[~2026.9.9..12.00.00 (invite ~wes)]]) held)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  =/  s  !<(state-13:t vase)
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>(invite-allowed.policy.s) !>(`(set @p)`~))
  ;<  ~  bind:m  (ex-equal !>((requests s)) !>(`(list approval:t)`~[[~wes [%group club] start]]))
  (ex-equal !>((lent (sent caz))) !>(1))
::  The owner's and ~sev's invites are reported, but the ship holds only
::  ~dev's, or none: the bot joins nothing, through another ship's invite
::  or a public group.
::
++  test-a-listed-invite-no-longer-on-the-ship-joins-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events
    :~  [~2026.9.9..12.00.00 (invite ~sev)]
        [~2026.9.9..12.00.01 (invite ~nec)]
    ==
  ;<  [caz=(list card) s=state-13:t]  bind:m  (admit-held fixture start events dev-invite)
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  ;<  [caz=(list card) s=state-13:t]  bind:m  (admit-held fixture start events ~)
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  (ex-equal !>(approvals.s) !>(*approvals:t))
::  ~bus's invite is reported, but the ship holds only ~dev's: no request
::  opens, so no card names ~bus for an invite it did not send.
::
++  test-an-invite-no-longer-on-the-ship-opens-no-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (invite ~bus)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(`(list [@p @t @t])`~))
  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
++  test-an-invite-from-a-blocked-ship-or-a-comet-opens-no-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    %:  admit-held  fixture  start
      :~  [~2026.9.9..12.00.00 (invite ~bel)]
          [~2026.9.9..12.00.01 (invite comet)]
      ==
      ~[[club ~bel] [club comet]]
    ==
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(`(list [@p @t @t])`~))
  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
::  The request closes and the owner is told once %groups has the join.
::  Allowing stores no grant, so after the join neither the inviter nor
::  another member of the group is answered in its channel: each mention
::  opens a request of its own instead.
::
++  test-allow-joins-the-group-and-gives-the-inviter-and-the-members-no-access
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit asked later ~[[told (said ~nec '/allow g0001' told)]])
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~[club]))
  ;<  ~  bind:m  (ex-equal !>(by-id.approvals.s) !>(by-id.approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  [out=(list card) s=state-13:t]  bind:m  (ack-groups caz ~ ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>(policy.s) !>(policy:asked))
  ;<  ~  bind:m  (ex-equal !>((turned out)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-allowed')) !>(1))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered out))
    !>  ^-  (list [@t @t])
    ~[['dm/~nec' (rap 3 'Approved group invite from ~dev to ' label '. Joining group...' ~)]]
  =/  next  ~2026.9.10..00.20.00
  ;<  [caz=(list card) w=state-13:t]  bind:m
    %^  admit  s  (add next ~s1)
    :~  [next (mention ~dev next)]
        [(add next ~s1) (mention ~bus (add next ~s1))]
    ==
  ;<  ~  bind:m  (ex-equal !>((turned caz)) !>(|))
  ;<  ~  bind:m  (ex-equal !>(jobs.w) !>(jobs.s))
  %+  ex-equal
    !>((silt (turn (requests w) |=(=approval:t [who topic]:approval))))
  !>((silt `(list [@p topic:t])`~[[~dev %place `room-nest] [~bus %place `room-nest]]))
::  ~wes may DM the bot but is not on the group invite list. The owner's
::  /allow of its invite joins the group and puts nobody on the list.
::
++  test-allowing-an-unlisted-inviter-joins-the-group-and-leaves-the-invite-list-alone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  held  `(list [flag:g @p])`~[[club ~wes]]
  =/  asked-wes  fixture
  =.  approvals.asked-wes  (open:ask *approvals:t 'g0001' [~wes [%group club] start])
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held asked-wes later ~[[told (said ~nec '/allow g0001' told)]] held)
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~[club]))
  ;<  [* s=state-13:t]  bind:m  (ack-groups caz ~ held)
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(*approvals:t))
  (ex-equal !>(policy.s) !>(policy:asked-wes))
::  The request stays open and takes the same command again.
::
++  test-a-refused-join-leaves-the-request-open-and-tells-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit asked later ~[[told (said ~nec '/allow g0001' told)]])
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups caz `~[leaf+"no"] dev-invite)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-join-failed')) !>(1))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-allowed')) !>(0))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered out))
    !>  ^-  (list [@t @t])
    ~[['dm/~nec' 'Could not join ~lux/club: invite accept failed. Request stays pending, try again.']]
  ;<  [caz=(list card) *]  bind:m
    (admit w later ~[[(add told ~s1) (said ~nec '/allow g0001' (add told ~s1))]])
  (ex-equal !>((joins caz)) !>(`(list flag:g)`~[club]))
::  A reject sent, a second answer before %groups has the decline runs
::  nothing; the owner is told the first is under way.
::
++  test-a-request-whose-answer-is-in-flight-takes-no-other-answer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    %^  admit  asked  later
    :~  [told (said ~nec '/reject g0001' told)]
        [(add told ~s1) (said ~nec '/allow g0001' (add told ~s1))]
        [(add told ~s2) (said ~nec '/ban g0001' (add told ~s2))]
    ==
  ;<  ~  bind:m  (ex-equal !>((turn (declines caz) tail)) !>(`(list flag:g)`~[club]))
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>((blocks caz)) !>(`(list @p)`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>  ^-  (list [@t @t])
    :~  ['dm/~nec' 'Request #g0001 is already being answered; wait for its result.']
        ['dm/~nec' 'Request #g0001 is already being answered; wait for its result.']
    ==
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups caz ~ ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  (ex-equal !>((kinds w 'approval-rejected')) !>(1))
::  Nothing changes until %groups has the decline.
::
++  test-reject-declines-the-invite-and-closes-the-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit asked later ~[[told (said ~nec '/reject g0001' told)]])
  ;<  ~  bind:m  (ex-equal !>((turn (declines caz) tail)) !>(`(list flag:g)`~[club]))
  ;<  ~  bind:m  (ex-equal !>(by-id.approvals.s) !>(by-id.approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((answered caz)) !>(`(list [@t @t])`~))
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups caz ~ ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>(policy.w) !>(policy:asked))
  ;<  ~  bind:m  (ex-equal !>((joins out)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-rejected')) !>(1))
  %+  ex-equal  !>((answered out))
  !>(`(list [@t @t])`~[['dm/~nec' (rap 3 'Denied group invite from ~dev to ' label '.' ~)]])
::  Closed with the invite still on the ship, the request could not be asked
::  again: %groups would report no new invite.
::
++  test-a-refused-decline-leaves-the-request-open-and-tells-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit asked later ~[[told (said ~nec '/reject g0001' told)]])
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups caz `~[leaf+"no"] dev-invite)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-decline-failed')) !>(1))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-rejected')) !>(0))
  %+  ex-equal  !>((answered out))
  !>  ^-  (list [@t @t])
  ~[['dm/~nec' 'Could not decline ~lux/club: invite decline failed. Request stays pending, try again.']]
::  ~dev also holds a DM grant, which the ban takes back once %chat has the
::  block; the request closes once %groups has the decline.
::
++  test-ban-blocks-the-ship-removes-its-dm-grant-and-closes-on-the-declines-ack
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  dm-grants.policy.saved  (~(put in dm-grants.policy.saved) ~dev)
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit saved later ~[[told (said ~nec '/ban g0001' told)]])
  ;<  ~  bind:m  (ex-equal !>((blocks caz)) !>(`(list @p)`~[~dev]))
  ;<  ~  bind:m  (ex-equal !>(by-id.approvals.s) !>(by-id.approvals.saved))
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>((turn (declines out) tail)) !>(`(list flag:g)`~[club]))
  ;<  ~  bind:m  (ex-equal !>(dm-grants.policy.w) !>((silt ~[~bus])))
  ;<  ~  bind:m  (ex-equal !>(by-id.approvals.w) !>(by-id.approvals.saved))
  ;<  ~  bind:m  (ex-equal !>((answered out)) !>(`(list [@t @t])`~))
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups out ~ ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((joins out)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-banned')) !>(1))
  %+  ex-equal  !>((answered out))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
::  ~dev is blocked, but %groups refuses the decline with the invite still
::  on the ship: the request stays open, and a second ban, finding ~dev
::  blocked, sends no block and declines again.
::
++  test-a-refused-decline-after-a-ban-leaves-the-request-open-and-a-second-ban-declines-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit asked later ~[[told (said ~nec '/ban g0001' told)]])
  ;<  [out=(list card) *]  bind:m  (ack-block caz)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups out `~[leaf+"no"] dev-invite)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals:asked))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-decline-failed')) !>(1))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-banned')) !>(0))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered out))
    !>  ^-  (list [@t @t])
    ~[['dm/~nec' 'Blocked ~dev, but could not submit the decline for ~lux/club. Request stays pending, try again.']]
  ::  %chat now blocks ~dev, as the fixture's ~bel.
  =/  again  (add told ~s1)
  ;<  ~  bind:m  (boot !>(w) later (stream ~[[again (said ~nec '/ban g0001' again)]]) dev-invite)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>((silt ~[~bel ~dev]))
    ((scries (stream ~[[again (said ~nec '/ban g0001' again)]]) dev-invite) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((blocks caz)) !>(`(list @p)`~))
  ;<  ~  bind:m  (ex-equal !>((turn (declines caz) tail)) !>(`(list flag:g)`~[club]))
  ;<  [out=(list card) u=state-13:t]  bind:m  (ack-groups caz ~ ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.u) !>(*approvals:t))
  %+  ex-equal  !>((answered out))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
::  ~dev also invited the bot to .den, with no request: the ban declines
::  every invite of ~dev's on the ship.
::
++  test-ban-declines-every-invite-of-the-ships-on-the-ship
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  den  `flag:g`[~lux %den]
  =/  held  `(list [flag:g @p])`~[[club ~dev] [den ~dev] [[~lux %other] ~bus]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held asked later ~[[told (said ~nec '/ban g0001' told)]] held)
  ;<  [out=(list card) *]  bind:m  (ack-block caz)
  %+  ex-equal  !>((silt (turn (declines out) tail)))
  !>((silt `(list flag:g)`~[club den]))
::  As a reject does, expiry declines the invite, then the inviter's next
::  invite opens a new request with a new card.
::
++  test-a-group-request-expires-after-48-hours-and-declines-its-invite
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  due  (add start ~h48)
  ;<  ~  bind:m  (boot !>(asked) due *stream:v10:a dev-invite)
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/activity ~zod %activity] [& /v6])))
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  =vase  bind:m  get-save
  =/  w  !<(state-13:t vase)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-expired')) !>(1))
  ;<  ~  bind:m  (ex-equal !>((turn (declines caz) tail)) !>(`(list flag:g)`~[club]))
  ;<  [out=(list card) *]  bind:m  (ack-groups caz ~ ~)
  ;<  ~  bind:m  (ex-equal !>((answered out)) !>(`(list [@t @t])`~))
  =/  again  (add due ~m5)
  ;<  [caz=(list card) u=state-13:t]  bind:m  (admit w (add again ~s1) ~[[again (invite ~dev)]])
  ;<  ~  bind:m  (ex-equal !>((requests u)) !>(`(list approval:t)`~[[~dev [%group club] (add again ~s1)]]))
  (ex-equal !>((lent (sent caz))) !>(1))
::  The request is gone, so the owner, who could no longer reject it, is
::  told the invite stays.
::
++  test-a-refused-decline-on-expiry-tells-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  due  (add start ~h48)
  ;<  ~  bind:m  (boot !>(asked) due *stream:v10:a dev-invite)
  ;<  ~  bind:m
    %-  jab-bowl
    |=(b=bowl b(wex (~(put by wex.b) [/activity ~zod %activity] [& /v6])))
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups caz `~[leaf+"no"] dev-invite)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-decline-failed')) !>(1))
  %+  ex-equal  !>((answered out))
  !>  ^-  (list [@t @t])
  :~  :-  'dm/~nec'
      'Could not decline ~lux/club after its request expired: invite decline failed. The invite stays on the ship.'
  ==
::  ~bus also invited the bot to .club, whose request is ~dev's. Banning
::  ~bus from its DM request leaves .club's invites alone: %groups would
::  decline ~dev's with them.
::
++  test-a-ban-declines-no-group-another-ship-also-invited-the-bot-to
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  approvals.saved  (open:ask approvals.saved 'd0001' [~bus [%place ~] start])
  =/  held  `(list [flag:g @p])`~[[club ~dev] [club ~bus]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held saved later ~[[told (said ~nec '/ban d0001' told)]] held)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>((declines out)) !>(`(list [wire flag:g])`~))
  (ex-equal !>(~(key by by-id.approvals.w)) !>((silt ~['g0001'])))
::  ~dev's request closed and its id went to ~wes's, in flight, while the
::  block was on its way: %chat's acknowledgement bans ~dev, and leaves
::  ~wes's request open and in flight.
::
++  test-a-block-acknowledged-after-its-requests-id-went-to-another-leaves-that-one
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  den  `flag:g`[~lux %den]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit asked later ~[[told (said ~nec '/ban g0001' told)]])
  =/  moved  s(approvals (open:ask (close:ask approvals.s 'g0001') 'g0001' [~wes [%group den] later]))
  =.  busy.approvals.moved  (silt ~['g0001'])
  ;<  ~  bind:m  (boot !>(moved) later *stream:v10:a ~)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(approvals.moved))
  ;<  ~  bind:m  (ex-equal !>((declines out)) !>(`(list [wire flag:g])`~))
  %+  ex-equal  !>((answered out))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
::  As above, %chat refuses the block: ~wes's request stays in flight.
::
++  test-a-block-refused-after-its-requests-id-went-to-another-leaves-that-one-in-flight
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  den  `flag:g`[~lux %den]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit asked later ~[[told (said ~nec '/ban g0001' told)]])
  =/  moved  s(approvals (open:ask (close:ask approvals.s 'g0001') 'g0001' [~wes [%group den] later]))
  =.  busy.approvals.moved  (silt ~['g0001'])
  ;<  ~  bind:m  (boot !>(moved) later *stream:v10:a ~)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block-with caz `~[leaf+"no"])
  (ex-equal !>(approvals.w) !>(approvals.moved))
::  ~dev withdrew its invite before the owner tapped Allow: nothing is
::  joined, the request closes and the owner is told.
::
++  test-allow-after-the-invite-was-withdrawn-joins-nothing-and-says-so
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held asked later ~[[told (said ~nec '/allow g0001' told)]] ~)
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~))
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-invite-gone')) !>(1))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  :-  'dm/~nec'
      (rap 3 'The group invite from ~dev to ' label ' is no longer on the ship; nothing to join.' ~)
  ==
::  A request in flight is still open: /pending lists it, and a bare
::  command counts it among the open ones.
::
++  test-pending-lists-a-request-in-flight-and-a-bare-command-counts-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  approvals.saved  (open:ask approvals.saved 'd0001' [~bus [%place ~] (add start ~m1)])
  =.  busy.approvals.saved  (silt ~['g0001'])
  ;<  [caz=(list card) s=state-13:t]  bind:m
    %^  admit  saved  later
    :~  [told (said ~nec '/pending' told)]
        [(add told ~s1) (said ~nec '/reject' (add told ~s1))]
    ==
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals.saved))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  :-  'dm/~nec'
      %+  rap  3
      :~  'Pending requests (2):'
          '\0a  #g0001 - Group invite from ~dev to '  label
          '\0a  #d0001 - DM from ~bus'
          '\0aUse /allow, /reject, or /ban with the ID.'
      ==
    ::
      :-  'dm/~nec'
      %+  rap  3
      :~  'More than one approval is pending. Send the command again with an ID:'
          '\0ag0001 ~dev ~lux/club'
          '\0ad0001 ~bus dm/~bus'
      ==
  ==
::  ~bus also invited the bot to .club, whose request is ~dev's. A ban from
::  .club's own card blocks ~dev and closes its request, but declines no
::  invite, which would take ~bus's too: a request opens for ~bus instead,
::  and the owner gets its card.
::
++  test-a-ban-from-the-group-card-with-another-inviter-asks-for-that-one
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  held  `(list [flag:g @p])`~[[club ~dev] [club ~bus]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held asked later ~[[told (said ~nec '/ban g0001' told)]] held)
  ;<  ~  bind:m  (ex-equal !>((blocks caz)) !>(`(list @p)`~[~dev]))
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>((declines out)) !>(`(list [wire flag:g])`~))
  ;<  ~  bind:m  (ex-equal !>((requests w)) !>(`(list approval:t)`~[[~bus [%group club] later]]))
  ;<  ~  bind:m  (ex-equal !>(busy.approvals.w) !>(`(set @t)`~))
  =/  cards  (sent out)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m
    (ex-equal !>(text.i.cards) !>((cat 3 'Group invite request from ~bus for ' label)))
  %+  ex-equal  !>((answered out))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
::  ~bel, whom the bot blocks, also invited the bot to .club, whose request
::  is ~dev's. No request could open for ~bel, so a ban from .club's card
::  declines the group, as with no other inviter, and the request closes
::  once %groups has the decline.
::
++  test-a-ban-from-the-group-card-whose-other-inviter-is-blocked-declines-the-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  held  `(list [flag:g @p])`~[[club ~dev] [club ~bel]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held asked later ~[[told (said ~nec '/ban g0001' told)]] held)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>((turn (declines out) tail)) !>(`(list flag:g)`~[club]))
  ;<  ~  bind:m  (ex-equal !>(by-id.approvals.w) !>(by-id.approvals:asked))
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups out ~ ~)
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  %+  ex-equal  !>((answered out))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
::  ~bus also invited the bot to .club, whose request is ~dev's, but holds
::  as many requests as one ship may. No request could open for ~bus, so a
::  ban from .club's card declines the group and opens nothing.
::
++  test-a-ban-from-the-group-card-whose-other-inviter-is-at-its-limit-declines-the-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  asked
  =.  approvals.saved
    %+  roll  (gulf 1 ship-limit:ask)
    |=  [n=@ud approvals=_approvals.saved]
    =/  nest=nest:dv  [%chat ~lux `@tas`(crip (weld "other" (a-co:co n)))]
    (open:ask approvals (cat 3 'c' (crip (a-co:co n))) [~bus [%place `nest] start])
  =/  busy  (close:ask approvals.saved 'g0001')
  =/  held  `(list [flag:g @p])`~[[club ~dev] [club ~bus]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held saved later ~[[told (said ~nec '/ban g0001' told)]] held)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>((turn (declines out) tail)) !>(`(list flag:g)`~[club]))
  ;<  ~  bind:m  (ex-equal !>(by-id.approvals.w) !>(by-id.approvals.saved))
  ;<  ~  bind:m  (ex-equal !>((sent out)) !>(`(list [@p @t @t])`~))
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups out ~ ~)
  (ex-equal !>(approvals.w) !>(busy))
::  ~dev, whose request for .club ~bus's invite shares, also has a DM
::  request d0001
::
++  dev-dm-asked
  ^-  state-13:t
  =/  s  asked
  s(approvals (open:ask approvals.s 'd0001' [~dev [%place ~] start]))
::  A ban from ~dev's DM card blocks ~dev and closes its request for .club
::  too, which ~bus also invited the bot to: a request opens for ~bus
::  instead, and the owner gets its card.
::
++  test-a-ban-elsewhere-hands-the-ships-group-request-to-another-inviter
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  held  `(list [flag:g @p])`~[[club ~dev] [club ~bus]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held dev-dm-asked later ~[[told (said ~nec '/ban d0001' told)]] held)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>((declines out)) !>(`(list [wire flag:g])`~))
  ;<  ~  bind:m  (ex-equal !>((requests w)) !>(`(list approval:t)`~[[~bus [%group club] later]]))
  =/  cards  (sent out)
  ?>  ?=([* ~] cards)
  ;<  ~  bind:m
    (ex-equal !>(text.i.cards) !>((cat 3 'Group invite request from ~bus for ' label)))
  %+  ex-equal  !>((answered out))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
::  As above, but the bot blocks ~bel, the other inviter: no request could
::  open for ~bel, so the ban declines .club and leaves no request.
::
++  test-a-ban-elsewhere-declines-the-ships-group-when-no-other-inviter-can-be-asked
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  held  `(list [flag:g @p])`~[[club ~dev] [club ~bel]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held dev-dm-asked later ~[[told (said ~nec '/ban d0001' told)]] held)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m
    (ex-equal !>((declines out)) !>(`(list [wire flag:g])`~[[/invite/group-decline club]]))
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((sent out)) !>(`(list [@p @t @t])`~))
  %+  ex-equal  !>((answered out))
  !>(`(list [@t @t])`~[['dm/~nec' 'Blocked ~dev. They will no longer be able to contact the bot.']])
::  The owner rejects ~dev's request for .club, which ~bus also invited the
::  bot to, then bans ~dev from its DM card before %groups has the decline.
::  The ban leaves the request to the decline's acknowledgement: it declines
::  nothing more and opens no request for ~bus, and the acknowledgement
::  closes the request.
::
++  test-a-ban-leaves-a-group-request-whose-decline-is-in-flight
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  held  `(list [flag:g @p])`~[[club ~dev] [club ~bus]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    %^  admit-held  dev-dm-asked  later
    :_  held
    :~  [told (said ~nec '/reject g0001' told)]
        [(add told ~s1) (said ~nec '/ban d0001' (add told ~s1))]
    ==
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>((declines out)) !>(`(list [wire flag:g])`~))
  ;<  ~  bind:m  (ex-equal !>((sent out)) !>(`(list [@p @t @t])`~))
  =/  pending  approvals:asked
  ;<  ~  bind:m  (ex-equal !>(approvals.w) !>(pending(busy (silt ~['g0001']))))
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-groups caz ~ ~)
  (ex-equal !>(approvals.w) !>(*approvals:t))
::  ~bus, which holds one request fewer than a ship may, also invited the
::  bot to both groups ~dev's requests are for. A ban of ~dev hands one of
::  them to ~bus, which is then at its limit, and declines the other.
::
++  test-a-ban-hands-off-one-group-per-free-slot-of-the-other-inviter
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  den  `flag:g`[~lux %den]
  =/  saved  dev-dm-asked
  =.  approvals.saved  (open:ask approvals.saved 'g0002' [~dev [%group den] start])
  =.  approvals.saved
    %+  roll  (gulf 1 (dec ship-limit:ask))
    |=  [n=@ud approvals=_approvals.saved]
    =/  nest=nest:dv  [%chat ~lux `@tas`(crip (weld "other" (a-co:co n)))]
    (open:ask approvals (cat 3 'c' (crip (a-co:co n))) [~bus [%place `nest] start])
  =/  held  `(list [flag:g @p])`~[[club ~dev] [club ~bus] [den ~dev] [den ~bus]]
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit-held saved later ~[[told (said ~nec '/ban d0001' told)]] held)
  ;<  [out=(list card) w=state-13:t]  bind:m  (ack-block caz)
  ;<  ~  bind:m  (ex-equal !>((lent (declines out))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (sent out))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((held:ask approvals.w ~bus)) !>(ship-limit:ask))
  ;<  ~  bind:m  (ex-equal !>((held:ask approvals.w ~dev)) !>(0))
  %+  ex-equal  !>((lent (skim (requests w) |=(=approval:t ?=(%group -.topic.approval)))))
  !>(1)
::  Activity reports an invite once, so one a request limit keeps from
::  opening a request is declined rather than left with none.
::
++  test-a-group-invite-dropped-at-a-ships-limit-declines-the-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved
    %+  roll  (gulf 1 ship-limit:ask)
    |=  [n=@ud approvals=_approvals.saved]
    =/  nest=nest:dv  [%chat ~lux `@tas`(crip (weld "other" (a-co:co n)))]
    (open:ask approvals (cat 3 'c' (crip (a-co:co n))) [~dev [%place `nest] start])
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit saved later ~[[told (invite ~dev)]])
  ;<  ~  bind:m
    (ex-equal !>((declines caz)) !>(`(list [wire flag:g])`~[[/invite/group-decline club]]))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(`(list [@p @t @t])`~))
  (ex-equal !>(approvals.s) !>(approvals.saved))
::  As above at the limit on open requests: the owner is still told the
::  queue is full.
::
++  test-a-group-invite-dropped-at-the-request-limit-declines-the-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  approvals.saved
    %+  roll  (gulf 1 limit:ask)
    |=  [n=@ud approvals=_approvals.saved]
    (open:ask approvals (cat 3 'c' (crip (a-co:co n))) [`@p`(add 0x1.0000 n) [%place `room-nest] start])
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit saved later ~[[told (invite ~dev)]])
  ;<  ~  bind:m
    (ex-equal !>((declines caz)) !>(`(list [wire flag:g])`~[[/invite/group-decline club]]))
  ;<  ~  bind:m  (ex-equal !>((sent caz)) !>(`(list [@p @t @t])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds s 'approval-cap')) !>(1))
  ;<  ~  bind:m
    %+  ex-equal  !>((lent (skim caz |=(c=card ?=([%pass [%approval-full @ ~] *] c)))))
    !>(1)
  (ex-equal !>(approvals.s) !>(approvals.saved))
::  %chat rejects the card of ~dev's group request. An invite is reported
::  once, so the request stays open, and /pending lists it.
::
++  test-a-rejected-card-leaves-a-group-request-open-for-pending
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (invite ~dev)]])
  =/  wires
    %+  murn  caz
    |=(c=card ?.(?=([%pass [%approval @ @ *] %agent [@ %chat] *] c) ~ `p.c))
  ?>  ?=([* ~] wires)
  ;<  *  bind:m  (do-agent i.wires [~zod %chat] [%poke-ack `~[leaf+"no"]])
  ;<  =vase  bind:m  get-save
  =/  w  !<(state-13:t vase)
  ;<  ~  bind:m  (ex-equal !>((requests w)) !>(`(list approval:t)`~[[~dev [%group club] start]]))
  ;<  ~  bind:m  (ex-equal !>((kinds w 'approval-card-rejected')) !>(1))
  ;<  [out=(list card) *]  bind:m  (admit w later ~[[told (said ~nec '/pending' told)]])
  %+  ex-equal
    !>((lien (answered out) |=([* text=@t] ?=(^ (find "Group invite from ~dev" (trip text))))))
  !>(&)
::  ~sev, on the group invite list, invites the bot to .club too: the bot
::  joins, and ~dev's request for .club closes.
::
++  test-a-listed-invite-that-joins-a-group-closes-its-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* s=state-13:t]  bind:m
    (admit fixture start ~[[~2026.9.9..12.00.00 (invite ~dev)]])
  ;<  ~  bind:m  (ex-equal !>((lent (requests s))) !>(1))
  ;<  [caz=(list card) w=state-13:t]  bind:m
    (admit-held s later ~[[told (invite ~sev)]] ~[[club ~dev] [club ~sev]])
  ;<  ~  bind:m  (ex-equal !>((joins caz)) !>(`(list flag:g)`~[club]))
  (ex-equal !>(approvals.w) !>(*approvals:t))
++  test-pending-lists-a-group-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) s=state-13:t]  bind:m
    (admit asked later ~[[told (said ~nec '/pending' told)]])
  ;<  ~  bind:m  (ex-equal !>(approvals.s) !>(approvals:asked))
  %+  ex-equal  !>((answered caz))
  !>  ^-  (list [@t @t])
  :~  :-  'dm/~nec'
      %+  rap  3
      :~  'Pending requests (1):'
          '\0a  #g0001 - Group invite from ~dev to '  label
          '\0aUse /allow, /reject, or /ban with the ID.'
      ==
  ==
::  A group whose host gave it a 1,100-character name and no title
::
++  long-club  `flag:g`[~lux (crip (reap 1.100 'a'))]
::  The components of the card's A2UI update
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
::  Untitled, the group is named in the card's heading by its cut name, so
::  every Text stays within Messenger's 1,000 characters and the card keeps
::  its three buttons.
::
++  test-an-untitled-invite-with-a-long-name-gets-a-card-within-messengers-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  events  (stream ~[[~2026.9.9..12.00.00 [%group-invite long-club ~dev]]])
  ;<  ~  bind:m  (boot !>(fixture) start events ~)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?.  ?=([%gx @ %groups @ %v1 %foreigns %noun ~] path)  ((scries events ~) path)
    =/  =invite:v8:g  *invite:v8:g
    =.  invite  invite(flag long-club, from ~dev, valid &)
    `!>(`foreigns:v8:g`(my ~[[long-club `foreign:v8:g`[~[invite] ~ `*preview:v8:g ~ ~]]]))
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  =/  parts  (components blob.i.cards)
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  levy  parts
          |=  c=json
          ?>  ?=(%o -.c)
          =/  text  (~(get by p.c) 'text')
          ?.  ?=([~ %s *] text)  &
          (lte (lent (tuba (trip p.u.text))) 1.000)
    !>(&)
  =/  shown  (squeezed:ask (crip (weld "~lux/" (reap 1.100 'a'))))
  ;<  ~  bind:m  (ex-equal !>((says blob.i.cards (rap 3 'Let the bot join ' shown '?' ~))) !>(&))
  %+  ex-equal
    !>((lent (skim parts |=(c=json =([%s 'Button'] (dig c ~['component']))))))
  !>(3)
::  As +admit-held, with .club's preview titled .title
::
++  admit-titled
  |=  $:  saved=state-13:t  now=@da  events=(list [@da incoming-event:v8:a])
          held=(list [flag:g @p])  title=@t
      ==
  =/  m  (mare ,[(list card) state-13:t])
  ^-  form:m
  =/  events  (stream events)
  ;<  ~  bind:m  (boot !>(saved) now events held)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %groups @ %v1 %foreigns %noun ~] path)
      `!>((titled-invites title held))
    ((scries events held) path)
  ;<  caz=(list card)  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-13:t vase))
::  The story of the one DM in .caz on a wire that starts with .tag
::
++  dm-story
  |=  [caz=(list card) tag=@ta]
  ^-  story:v9:dv
  =/  stories
    %+  murn  caz
    |=  c=card
    ?.  ?=([%pass [@ *] %agent [@ %chat] %poke %chat-dm-action-2 *] c)  ~
    ?.  =(tag -.p.c)  ~
    =/  act  !<(action:dm:v7:cv q.cage.task.q.c)
    ?>  ?=(%add -.q.q.act)
    `content.essay.q.q.act
  ?>  ?=([* ~] stories)
  i.stories
::  The card blob in .caz
::
++  card-blob
  |=  caz=(list card)
  ^-  @t
  =/  cards  (sent caz)
  ?>  ?=([* ~] cards)
  blob.i.cards
::  Titles a host could set, as harness-tlon-approvals' +hostile, each with
::  what a reply or a card shows of it
::
++  hostile
  ^-  (list [title=@t shown=@t])
  =/  fffd  0xbd.bfef
  :~  ['[Tap](https://evil.example)' '[Tap](https://evil.example)']
      ['Club\0a![x](https://example.com/x.png)\0a' 'Club ![x](https://example.com/x.png) ']
      ['a ~zod b' 'a ~zod b']
      ['**x**' '**x**']
      :-  '| a | b |\0a|---|---|\0a| [x](https://evil.example) | c |'
      '| a | b | |---|---| | [x](https://evil.example) | c |'
      [(rap 3 'Room' 0xa8.80e2 'Next' ~) 'Room Next']
      [(rap 3 'Room' 0xae.80e2 'ABC' ~) 'RoomABC']
      [(rep 3 (reap 400 0x80)) (rap 3 (snoc `(list @)`(reap 77 fffd) '...'))]
  ==
::  Whether .reply shows a host's title as written: the verses and line
::  breaks of .ordinary; plain text on one line but for mentions of ships
::  other than ~zod; and .shown among its text
::
++  as-written
  |=  [reply=story:v9:dv ordinary=story:v9:dv shown=@t]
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
      ?=(^ (find (trip shown) (trip (story-to-text:story reply))))
  ==
::  A host's group title is shown as written in the card's notice and its
::  lines, and in the reply to an allow after the invite was withdrawn, and
::  an ordinary title as before.
::
++  test-a-group-title-is-shown-as-written
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  invited  ~[[~2026.9.9..12.00.00 (invite ~dev)]]
  =/  allowed  ~[[told (said ~nec '/allow g0001' told)]]
  ;<  [caz=(list card) *]  bind:m  (admit-titled fixture start invited dev-invite 'Club')
  =/  notice  (dm-story caz %approval)
  ;<  ~  bind:m
    %+  ex-equal  !>(notice)
    !>((text-to-story:story (cat 3 'Group invite request from ~dev for ' label)))
  ;<  [caz=(list card) *]  bind:m  (admit-titled asked later allowed ~ 'Club')
  =/  reply  (dm-story caz %approval-reply)
  ;<  ~  bind:m
    %+  ex-equal  !>(reply)
    !>  %-  text-to-story:story
        (rap 3 'The group invite from ~dev to ' label ' is no longer on the ship; nothing to join.' ~)
  =/  titles  hostile
  |-  ^-  form:m
  ?~  titles  (pure:m ~)
  ;<  [caz=(list card) *]  bind:m  (admit-titled fixture start invited dev-invite title.i.titles)
  ;<  ~  bind:m
    (ex-equal !>((as-written (dm-story caz %approval) notice shown.i.titles)) !>(&))
  =/  group  (rap 3 shown.i.titles ' (~lux/club)' ~)
  ;<  ~  bind:m  (ex-equal !>((says (card-blob caz) (cat 3 'Group: ' group))) !>(&))
  ;<  [caz=(list card) *]  bind:m  (admit-titled asked later allowed ~ title.i.titles)
  ;<  ~  bind:m
    (ex-equal !>((as-written (dm-story caz %approval-reply) reply shown.i.titles)) !>(&))
  $(titles t.titles)
::  A group title that shows nothing, here only a direction control, is no
::  title: the notice and the card name the group by its flag.
::
++  test-a-group-title-that-shows-nothing-is-no-title
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  blank  (rap 3 0xae.80e2 ' ' ~)
  =/  invited  ~[[~2026.9.9..12.00.00 (invite ~dev)]]
  ;<  [caz=(list card) *]  bind:m  (admit-titled fixture start invited dev-invite blank)
  ;<  ~  bind:m
    %+  ex-equal  !>((dm-story caz %approval))
    !>((text-to-story:story 'Group invite request from ~dev for ~lux/club'))
  ;<  ~  bind:m  (ex-equal !>((says (card-blob caz) 'Let the bot join ~lux/club?')) !>(&))
  (ex-equal !>((says (card-blob caz) 'Group: ~lux/club')) !>(&))
--
