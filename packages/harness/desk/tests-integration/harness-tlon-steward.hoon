::  Steward's owner and gateway lease do not depend on Lens sync. Steward is
::  answered by the fixture's scries; its pokes stay in the fixture.
/-  t=harness-tlon, ad=harness-adapter, hh=harness-hand, hosted=harness-hosted,
    steward, steward-gateway, sa=steward-automation, l=logs, pr=presence, pd=steward-presence
/+  *test-agent, hd=harness-hand
/=  adapter  /app/harness-tlon
|%
++  saved
  |=  [owner=(unit @p) lens=?]
  ^-  state-10:t
  =/  saved=state-10:t  *state-10:t
  %=  saved  owner-initialized  1  policy  [& owner ~ %mentions ~ ~ ~ ~]  watching  &
    activity-through  ~2026.10.1
    lens  ?.(lens *lens-sync:t [& owner ~2026.10.1 ~ ''])
  ==
::  Loads the hand, online, with Steward running or not, and returns the
::  cards of loading.
::
++  boot
  |=  [owner=(unit @p) lens=? running=?]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now ~2026.10.1..00.00.10))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    %=  b  wex
      %-  ~(gas by wex.b)
      :~  [[/head ~zod %harness] [& /hand-events]]
          [[/activity ~zod %activity] [& /v6]]
      ==
    ==
  ;<  ~  bind:m  (set-scry-gate (scries running))
  ;<  *  bind:m  (do-load adapter `!>((saved owner lens)))
  (do-arvo /boot [%behn %wake ~])
::
++  scries
  |=  running=?
  (leased running ~)
::  A rejected receipt records one local failure. The peer's tang can
::  contain its private display or original payload.
++  test-presence-receipt-acks-log-only-a-sanitized-refusal
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~bus | &)
  ;<  before=vase  bind:m  get-save
  ;<  ok=(list card)  bind:m  (do-agent /lens/presence [~bus %steward] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>(ok) !>(~))
  ;<  caz=(list card)  bind:m
    (do-agent /lens/presence [~bus %steward] [%poke-ack `~[leaf+"private display from peer"]])
  =/  event=log-event:l  [%fail %warn ~['Steward rejected Harness presence history'] ~]
  =/  record=a-log:l  [%log event ~[['src' %s '~bus'] ['event' %s 'Lens Presence Receipt Nacked']]]
  =/  expected=card  [%pass /telemetry %agent [~zod %logs] %poke %log-action-1 !>(record)]
  ;<  ~  bind:m  (ex-equal !>(caz) !>(~[expected]))
  ;<  after=vase  bind:m  get-save
  (ex-equal before after)
::  Steward's gateway status reports a lease until the time given, or down.
::
++  leased
  |=  [running=? until=(unit @da)]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(running)
  ?:  ?=([%gx @ %steward @ %v1 %gateway %status %noun ~] path)
    `!>(`[status:v1:steward-gateway (unit @da)]`[?~(until %down %up) until])
  ?:  ?=([%gx @ %steward @ %v1 %automation %tasks @ ~] path)
    `!>(`(map @p tasks:v1:sa)`~)
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  =(%$ (rear path))  `!>(&)
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
  ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
  ?:  (lien path |=(part=@ta =(%hand-index part)))  `!>(*index:hh)
  ?:  (lien path |=(part=@ta =(%activity part)))  `!>(~)
  ~
::  The owners of the core %configure pokes to Steward among the cards.
::
++  owners
  |=  cards=(list card)
  ^-  (list @p)
  %+  murn  cards
  |=  =card
  ^-  (unit @p)
  ?.  ?=([%pass [%steward %configure ~] %agent [@ %steward] %poke %steward-action-1 *] card)
    ~
  =/  [* * * * * * data=vase]  card
  =/  action  !<(action:v1:steward data)
  ?>  ?=(%configure -.action)
  `owner.action
::
++  leases
  |=  cards=(list card)
  ^-  @ud
  %-  lent
  %+  skim  cards
  |=  =card
  ?=([%pass [%steward %lease ~] %agent [@ %steward] %poke %steward-gateway-action-1 *] card)
::  How many times the cards watch, and leave, Steward's gateway feed.
::
++  gateway
  |=  cards=(list card)
  ^-  [watches=@ud leaves=@ud]
  =/  watch=card  [%pass /steward/gateway %agent [~zod %steward] %watch /v1/gateway]
  =/  leave=card  [%pass /steward/gateway %agent [~zod %steward] %leave ~]
  :-  (lent (skim cards |=(=card =(card watch))))
  (lent (skim cards |=(=card =(card leave))))
::
++  set-owner
  |=  [owner=(unit @p) expected=(unit @p)]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  ship  |=(who=(unit @p) ?~(who ~ [%s (scot %p u.who)]))
  =/  params=json
    %-  pairs:enjs:format
    :~  ['owner' (ship owner)]
        ['expectedOwner' (ship expected)]
        ['siblingMoonOwners' %b |]
        ['expectedSiblingMoonOwners' %b |]
    ==
  %+  do-poke  %noun
  !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/owner/set' `params])
::
::  One configure request that enables the hand and names its owner.
::
++  enable-owner
  |=  owner=@p
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  params=json
    %-  pairs:enjs:format
    :~  ['enabled' %b &]
        ['owner' %s (scot %p owner)]
        ['trusted' %a ~]
        ['response' %s 'mentions']
        ['allowed' %a ~]
        ['channels' %a ~]
    ==
  %+  do-poke  %noun
  !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/configure' `params])
::
++  saved-wake
  =/  m  (mare ,(unit @da))
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m wake:!<(state-10:t vase))
::
++  errors
  =/  m  (mare ,[@t @t])
  ^-  form:m
  ;<  =vase  bind:m  get-save
  =/  state  !<(state-10:t vase)
  (pure:m [error.state error.lens.state])
::
++  test-steward-gets-the-owner-and-lease-without-lens-sync
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~nec]))
  (ex-equal !>((leases caz)) !>(1))
::
++  test-a-ship-without-steward-gets-no-steward-pokes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot `~nec & |)
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(`(list @p)`~))
  (ex-equal !>((leases caz)) !>(0))
::
++  test-a-steward-started-after-the-hand-gets-the-owner-with-the-lease
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot `~nec | |)
  ;<  ~  bind:m  (ex-equal !>((gateway caz)) !>([1 0]))
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(`(list @p)`~))
  ;<  ~  bind:m  (ex-equal !>((leases caz)) !>(0))
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(`(list @p)`~))
  ;<  ~  bind:m  (ex-equal !>((leases caz)) !>(0))
  ;<  ~  bind:m  (set-scry-gate (scries &))
  ::  Gall replays the held watch when Steward starts; its ack is the next event.
  ;<  caz=(list card)  bind:m  (do-agent /steward/gateway [~zod %steward] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~nec]))
  ;<  ~  bind:m  (ex-equal !>((leases caz)) !>(1))
  (ex-equal !>((gateway caz)) !>([0 0]))
::
++  test-the-hand-holds-one-watch-on-the-steward-gateway
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (ex-equal !>((gateway caz)) !>([1 0]))
  ;<  *  bind:m  (do-load adapter `!>((saved `~nec |)))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((gateway caz)) !>([0 0]))
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  (ex-equal !>((gateway caz)) !>([0 0]))
::
++  test-an-ownerless-hand-does-not-watch-steward-and-a-cleared-owner-leaves
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot ~ | &)
  ;<  ~  bind:m  (ex-equal !>((gateway caz)) !>([0 0]))
  ;<  *  bind:m  (boot `~nec | &)
  ;<  caz=(list card)  bind:m  (set-owner ~ `~nec)
  (ex-equal !>((gateway caz)) !>([0 1]))
::
::
::  Steward refuses a lease while it has no owner.
::
++  test-an-ownerless-hand-gives-steward-no-owner-and-asks-for-no-lease
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot ~ | &)
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(`(list @p)`~))
  (ex-equal !>((leases caz)) !>(0))
::  Gall hands the owner's ack back before it delivers the lease poke sent
::  behind it, so an ack that took the lease would poke Steward without end.
::
++  test-a-steward-ack-sends-steward-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  caz=(list card)  bind:m  (do-agent /steward/configure [~zod %steward] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~))
  ;<  caz=(list card)  bind:m  (do-agent /steward/lease [~zod %steward] [%poke-ack ~])
  (ex-equal !>(caz) !>(`(list card)`~))
::  Steward gives a gateway fact in answer to the lease poke, before Gall
::  delivers what was sent behind it, so a fact that took the lease would poke
::  Steward without end.
::
++  test-a-steward-gateway-fact-sends-steward-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  =/  =update:v1:steward-gateway  [%status %up `~2026.10.1..00.15.10]
  =/  =cage  [%steward-gateway-update-1 !>(update)]
  ;<  caz=(list card)  bind:m  (do-agent /steward/gateway [~zod %steward] [%fact cage])
  (ex-equal !>(caz) !>(`(list card)`~))
::
++  test-a-kicked-steward-gateway-watch-is-renewed-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  caz=(list card)  bind:m  (do-agent /steward/gateway [~zod %steward] [%kick ~])
  (ex-equal !>(caz) !>(`(list card)`~[[%pass /steward/gateway %agent [~zod %steward] %watch /v1/gateway]]))
::
++  test-an-owner-change-reconfigures-steward-and-a-cleared-owner-sends-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  caz=(list card)  bind:m  (set-owner `~bud `~nec)
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~bud]))
  ;<  caz=(list card)  bind:m  (set-owner ~ `~bud)
  (ex-equal !>((owners caz)) !>(`(list @p)`~))
::
++  test-only-lens-sync-shows-a-steward-refusal
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused=sign:agent:gall  [%poke-ack `~[leaf+"refused"]]
  ;<  *  bind:m  (boot `~nec | &)
  ;<  *  bind:m  (do-agent /steward/configure [~zod %steward] refused)
  ;<  quiet=[@t @t]  bind:m  errors
  ;<  ~  bind:m  (ex-equal !>(quiet) !>(['' '']))
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (do-agent /steward/configure [~zod %steward] refused)
  ;<  shown=[@t @t]  bind:m  errors
  %+  ex-equal  !>(shown)
  !>(['' 'Steward is unavailable on this ship. Install or update Tlon, then retry sync.'])
::  Steward applies a lease after the event that sends it, so the renewal
::  wake is armed when its ack shows the new expiry.
::
++  test-the-lease-ack-arms-the-next-renewal
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (set-scry-gate (leased & `~2026.10.1..00.06.00))
  ;<  *  bind:m  (do-load adapter `!>((saved `~nec |)))
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  wake=(unit @da)  bind:m  saved-wake
  ;<  ~  bind:m  (ex-equal !>(wake) !>(`(unit @da)``~2026.10.1..00.01.00))
  ;<  ~  bind:m  (wait ~s50)
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((leases caz)) !>(1))
  ;<  ~  bind:m  (set-scry-gate (leased & `~2026.10.1..00.16.00))
  ;<  caz=(list card)  bind:m  (do-agent /steward/lease [~zod %steward] [%poke-ack ~])
  ;<  ~  bind:m
    (ex-equal !>(caz) !>(`(list card)`~[[%pass /poll %arvo %b %wait ~2026.10.1..00.11.00]]))
  ;<  wake=(unit @da)  bind:m  saved-wake
  (ex-equal !>(wake) !>(`(unit @da)``~2026.10.1..00.11.00))
::
++  test-the-first-lease-ack-arms-its-renewal
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (ex-equal !>((leases caz)) !>(1))
  ::  Gall hands back the head's watch ack before Steward takes the lease.
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  ~  bind:m  (set-scry-gate (leased & `~2026.10.1..00.15.10))
  ;<  caz=(list card)  bind:m  (do-agent /steward/lease [~zod %steward] [%poke-ack ~])
  ;<  ~  bind:m
    (ex-equal !>(caz) !>(`(list card)`~[[%pass /poll %arvo %b %wait ~2026.10.1..00.10.10]]))
  ;<  wake=(unit @da)  bind:m  saved-wake
  (ex-equal !>(wake) !>(`(unit @da)``~2026.10.1..00.10.10))
::  Steward keeps authorizing its previous owner until it is told the new one.
::
++  test-enabling-the-hand-with-a-new-owner-reconfigures-steward
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (set-scry-gate (leased & `~2026.10.1..00.15.10))
  ;<  *  bind:m  (do-load adapter `!>(=/(old (saved `~nec |) old(enabled.policy |, watching |))))
  ;<  caz=(list card)  bind:m  (enable-owner ~bud)
  (ex-equal !>((owners caz)) !>(~[~bud]))
::  The owner goes with a lease, and a change of owner sends it too.
::
++  test-an-owner-change-with-a-lease-names-the-owner-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  caz=(list card)  bind:m  (set-owner `~bud `~nec)
  ;<  ~  bind:m  (ex-equal !>((leases caz)) !>(1))
  (ex-equal !>((owners caz)) !>(~[~bud]))
::  The Steward capability and owner can change independently of the hand.
++  presence-scries
  |=  [head=? capable=? confirmed=@p]
  |=  p=path
  ^-  (unit vase)
  ?:  ?=([%gu @ %harness @ %$ ~] p)  `!>(head)
  ?:  ?=([%gd @ %steward @ %$ ~] p)  `!>(%groups)
  ?:  ?=([%cu @ %groups @ *] p)  `!>(capable)
  ?:  ?=([%gx @ %steward @ %v1 %lens %presence %owner @ %json ~] p)
    `!>(`json`[%b =((scot %p confirmed) (snag 8 `path`p))])
  ((scries &) p)
::
++  active-lease
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (set-scry-gate (presence-scries & & ~nec))
  ;<  old=vase  bind:m  get-save
  =/  s  !<(state-10:t old)
  =/  j=job:t  [[~ten 'event' [%dm ~ten ~] 'hello'] 'sid' %observe '']
  =.  s
    %=  s
      allowed.policy  (silt ~[~ten])
      computing  (~(put by computing.s) /dm/~ten [~2026.10.1..00.00.10 ~])
      jobs  (~(put by jobs.s) 0v1 j)
      routes  (~(put by routes.s) 'sid' ['binding' %ready])
    ==
  ;<  *  bind:m  (do-load adapter `!>(s))
  (pure:m ~)
::
++  lens-toggle
  |=  [owner=@p on=?]
  =/  args=json  (pairs:enjs:format ~[['enabled' %b on] ['expectedOwner' %s (scot %p owner)]])
  (do-poke %noun !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/lens/configure' `args]))
::
++  check-publication
  |=  [caz=(list card) owner=(unit @p) withdrawn=?]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  saved=vase  bind:m  get-save
  =/  s  !<(state-10:t saved)
  =/  ep  (~(get by episodes.s) /dm/~ten)
  =/  sent
    %+  murn  caz
    |=  c=card
    ^-  (unit action-1:pr)
    ?.  ?=([%pass * %agent [@ %presence] %poke %presence-action-1 *] c)  ~
    `!<(action-1:pr q.cage.task.q.c)
  =/  receipts
    %+  murn  caz
    |=  c=card
    ^-  (unit [ship event:v1:pd])
    ?.  ?=([%pass * %agent [@ %steward] %poke %steward-presence-event-1 *] c)  ~
    `[ship.q.c !<(event:v1:pd q.cage.task.q.c)]
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  =/  a  (snag 0 sent)
  ?:  withdrawn
    ;<  ~  bind:m  (ex-equal !>(a) !>(`action-1:pr`[%clear /dm/~ten ~zod %computing]))
    (ex-equal !>([ep receipts]) !>([~ ~]))
  ?>  ?=(%set -.a)
  ;<  ~  bind:m  (ex-equal !>([key.a text.display.a]) !>([[/dm/~ten ~zod %computing] `'Thinking...']))
  =/  blob  (need (de:json:html (need blob.display.a)))
  ?>  ?=(%o -.blob)
  =/  tag  (~(get by p.blob) 'episodeId')
  ?~  owner
    (ex-equal !>([ep receipts tag (~(get by p.blob) 'sequence') (~(get by p.blob) 'membershipSequence')]) !>([~ ~ ~ ~ ~]))
  ?>  ?=(^ ep)
  ;<  ~  bind:m  (ex-equal !>([tag (~(get by p.blob) 'sequence')]) !>([`[%s id.u.ep] `[%n '1']]))
  ;<  ~  bind:m  (ex-equal !>((lent receipts)) !>(1))
  =/  [to=ship evt=event:v1:pd]  (snag 0 receipts)
  ?>  ?=(%o -.detail.evt)
  %-  ex-equal
  :-  !>([to owner.u.ep episode.evt runs.evt step.evt (~(got by p.detail.evt) 'recipient')])
  !>([u.owner u.owner id.u.ep ~[(scot %uv (input-id:hd 'binding' 'event'))] %set [%s (scot %p u.owner)]])
::
++  test-lens-toggle-republishes-an-active-lease-immediately
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  active-lease
  ;<  on=(list card)  bind:m  (lens-toggle ~nec &)
  ;<  ~  bind:m  (check-publication on `~nec |)
  ;<  first=vase  bind:m  get-save
  ;<  ~  bind:m  (wait ~s1)
  ;<  off=(list card)  bind:m  (lens-toggle ~nec |)
  ;<  ~  bind:m  (check-publication off ~ |)
  ;<  ~  bind:m  (wait ~s1)
  ;<  again=(list card)  bind:m  (lens-toggle ~nec &)
  ;<  ~  bind:m  (check-publication again `~nec |)
  ;<  second=vase  bind:m  get-save
  =/  ids  |=(v=vase id:(~(got by episodes:!<(state-10:t v)) /dm/~ten))
  (ex-equal !>(!=((ids first) (ids second))) !>(&))
::
++  test-owner-change-withdraws-the-episode-before-new-owner-consent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  active-lease
  ;<  on=(list card)  bind:m  (lens-toggle ~nec &)
  ;<  ~  bind:m  (check-publication on `~nec |)
  ;<  ~  bind:m  (wait ~s1)
  ;<  swapped=(list card)  bind:m  (set-owner `~bud `~nec)
  ;<  ~  bind:m  (check-publication swapped ~ |)
  ;<  *  bind:m
    (do-poke %harness-hosted !>(`request:hosted`['prov' 'provision' [%o ~]]))
  ;<  s=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal !>(episodes:!<(state-10:t s)) !>(~))
  ;<  ~  bind:m  (set-scry-gate (presence-scries & & ~bud))
  ;<  ack=(list card)  bind:m  (do-agent /steward/configure [~zod %steward] [%poke-ack ~])
  (check-publication ack `~bud |)
::
++  test-lens-consent-with-an-offline-head-or-older-steward
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  active-lease
  ;<  *  bind:m  (lens-toggle ~nec &)
  ;<  ~  bind:m  (set-scry-gate (presence-scries & | ~nec))
  ;<  old=(list card)  bind:m  (lens-toggle ~nec &)
  ;<  ~  bind:m  (check-publication old ~ |)
  ;<  ~  bind:m  (set-scry-gate (presence-scries & & ~nec))
  ;<  *  bind:m  (lens-toggle ~nec &)
  ;<  ~  bind:m  (set-scry-gate (presence-scries | & ~nec))
  ;<  off=(list card)  bind:m  (lens-toggle ~nec |)
  (check-publication off ~ &)
::
::  Hosted provisioning enables Context Lens sync for the current owner once,
::  and preserves existing Lens state on re-provision.
++  test-hosted-provision-enables-lens-sync-for-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  caz=(list card)  bind:m
    (do-poke %harness-hosted !>(`request:hosted`['prov' 'provision' [%o ~]]))
  =/  watch=card  [%pass /lens/events %agent [~zod %steward] %watch /v1/lens]
  ;<  ~  bind:m  (ex-equal !>((lent (skim caz |=(=card =(card watch))))) !>(1))
  ;<  first=vase  bind:m  get-save
  =/  state-one=state-10:t  !<(state-10:t first)
  =/  lens-one=lens-sync:t  lens.state-one
  ;<  ~  bind:m  (ex-equal !>([enabled.lens-one owner.lens-one]) !>([& `~nec]))
  =/  rec=lens-record:t  ['sid' 0v1 0v2 [%o ~] | %sent 1 ~]
  =/  seeded=state-10:t
    state-one(records.lens (~(put by records.lens.state-one) 0v1 rec))
  ;<  *  bind:m  (do-load adapter `!>(seeded))
  ;<  ~  bind:m  (wait ~s30)
  ;<  *  bind:m
    (do-poke %harness-hosted !>(`request:hosted`['prov2' 'provision' [%o ~]]))
  ;<  second=vase  bind:m  get-save
  =/  lens-two=lens-sync:t  lens:!<(state-10:t second)
  ;<  ~  bind:m  (ex-equal !>(after.lens-two) !>(after.lens-one))
  (ex-equal !>(records.lens-two) !>(records.lens.seeded))
::
++  test-hosted-provision-leaves-lens-off-without-an-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot ~ | &)
  ;<  caz=(list card)  bind:m
    (do-poke %harness-hosted !>(`request:hosted`['prov' 'provision' [%o ~]]))
  =/  watch=card  [%pass /lens/events %agent [~zod %steward] %watch /v1/lens]
  ;<  ~  bind:m  (ex-equal !>((lent (skim caz |=(=card =(card watch))))) !>(0))
  ;<  saved=vase  bind:m  get-save
  =/  lens-state=lens-sync:t  lens:!<(state-10:t saved)
  (ex-equal !>([enabled.lens-state owner.lens-state]) !>([| ~]))
::
++  test-hosted-provision-preserves-an-explicit-lens-opt-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec & &)
  =/  disable=json
    (pairs:enjs:format ~[['enabled' %b |] ['expectedOwner' %s '~nec']])
  ;<  *  bind:m
    (do-poke %noun !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/lens/configure' `disable]))
  ;<  caz=(list card)  bind:m
    (do-poke %harness-hosted !>(`request:hosted`['prov' 'provision' [%o ~]]))
  =/  watch=card  [%pass /lens/events %agent [~zod %steward] %watch /v1/lens]
  ;<  ~  bind:m  (ex-equal !>((lent (skim caz |=(=card =(card watch))))) !>(0))
  ;<  saved=vase  bind:m  get-save
  =/  lens-state=lens-sync:t  lens:!<(state-10:t saved)
  (ex-equal !>([enabled.lens-state owner.lens-state]) !>([| `~nec]))
::
++  test-hosted-provision-enables-lens-after-an-owner-change
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  =/  disable=json
    (pairs:enjs:format ~[['enabled' %b |] ['expectedOwner' %s '~nec']])
  ;<  *  bind:m
    (do-poke %noun !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/lens/configure' `disable]))
  ;<  *  bind:m  (set-owner `~bud `~nec)
  ;<  caz=(list card)  bind:m
    (do-poke %harness-hosted !>(`request:hosted`['prov' 'provision' [%o ~]]))
  =/  watch=card  [%pass /lens/events %agent [~zod %steward] %watch /v1/lens]
  ;<  ~  bind:m  (ex-equal !>((lent (skim caz |=(=card =(card watch))))) !>(1))
  ;<  saved=vase  bind:m  get-save
  =/  lens-state=lens-sync:t  lens:!<(state-10:t saved)
  (ex-equal !>([enabled.lens-state owner.lens-state]) !>([& `~bud]))
--
