::  Steward's owner and gateway lease do not depend on Lens sync, and the
::  tlon tool's account=owner commands go through Steward. Steward is
::  answered by the fixture's scries; its pokes stay in the fixture.
/-  t=harness-tlon, ad=harness-adapter, hh=harness-hand, hosted=harness-hosted,
    h=harness, a=activity-ver, steward, steward-gateway, sa=steward-automation,
    deputy=steward-deputy, notes, cv=chat-ver, gv=groups-ver, steward-commands,
    sm=steward-models
/+  *test-agent, oc=harness-tlon-owner-confirm, p=harness-tlon-policy,
    command=harness-command, hj=harness-json
/+  project=harness-tlon-project, tlon-commands=harness-tlon-commands
/=  adapter  /app/harness-tlon
/=  observed  /tests/harness-observe
|%
++  saved
  |=  [owner=(unit @p) lens=?]
  ^-  state-14:t
  =/  saved=state-14:t  *state-14:t
  %=  saved  owner-initialized  1  policy  [& owner ~ %mentions ~ ~ ~ ~ & ~ ~]  watching  &
    activity-through  ~2026.10.1
    lens  ?.(lens *lens-sync:t [& owner ~2026.10.1 ~ ''])
  ==
::  Loads the hand, online, with Steward running or not, and returns the
::  cards of loading.
::
++  boot
  |=  [owner=(unit @p) lens=? running=?]
  (boot-with (saved owner lens) (scries running))
::  Loads .old, online, with the fixture's scries .gate, and returns the
::  cards of loading.
::
++  boot-with
  |=  [old=state-14:t gate=scry]
  (boot-head old & gate)
::
++  boot-head
  |=  [old=state-14:t head=? gate=scry]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now ~2026.10.1..00.00.10))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    %=  b  wex
      %-  ~(gas by wex.b)
      :~  [[/head ~zod %harness] [head /hand-events]]
          [[/activity ~zod %activity] [& /v6]]
      ==
    ==
  ;<  ~  bind:m  (set-scry-gate gate)
  ;<  *  bind:m  (do-load adapter `!>(old))
  (do-arvo /boot [%behn %wake ~])
::
++  scries
  |=  running=?
  (leased running ~)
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
  ?.  ?=([%pass [%steward %configure @ ~] %agent [@ %steward] %poke %steward-action-1 *] card)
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
  (pure:m wake:!<(state-14:t vase))
::
++  errors
  =/  m  (mare ,[@t @t])
  ^-  form:m
  ;<  =vase  bind:m  get-save
  =/  state  !<(state-14:t vase)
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
++  test-an-offline-hand-takes-no-steward-lease
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  initial  (saved `~nec |)
  ;<  disabled=(list card)  bind:m  (boot-head initial(enabled.policy |) & (leased & ~))
  ;<  ~  bind:m  (ex-equal !>((owners disabled)) !>(`(list @p)`~))
  ;<  ~  bind:m  (ex-equal !>((leases disabled)) !>(0))
  ::  Even an unexpired lease from before disabling must not arm a renewal.
  ;<  ~  bind:m  (set-scry-gate (leased & `~2026.10.1..00.15.10))
  ;<  *  bind:m  (do-agent /command [~zod %harness] [%poke-ack ~])
  ;<  wake=(unit @da)  bind:m  saved-wake
  ;<  ~  bind:m  (ex-equal !>(wake) !>(`(unit @da)`~))
  ::  An enabled hand still configures Steward at boot, but takes no lease
  ::  until its head watch is live.
  ;<  pending=(list card)  bind:m  (boot-head initial | (leased & ~))
  ;<  ~  bind:m  (ex-equal !>((owners pending)) !>(~[~nec]))
  (ex-equal !>((leases pending)) !>(0))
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
++  test-a-steward-ack-never-renews-the-lease
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  caz=(list card)  bind:m
    (do-agent /steward/configure/(scot %p ~nec) [~zod %steward] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>((leases caz)) !>(0))
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(`(list @p)`~))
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
  ;<  *  bind:m  (do-agent /steward/configure/(scot %p ~nec) [~zod %steward] refused)
  ;<  quiet=[@t @t]  bind:m  errors
  ;<  ~  bind:m  (ex-equal !>(quiet) !>(['' '']))
  ;<  *  bind:m  (boot `~nec & &)
  ;<  *  bind:m  (do-agent /steward/configure/(scot %p ~nec) [~zod %steward] refused)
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
++  test-a-command-ack-shares-the-lease-check-only-within-its-event
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  valid  (leased & `~2026.10.1..00.15.10)
  ;<  *  bind:m  (boot-with (saved `~nec |) valid)
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  *  bind:m  (do-agent /command [~zod %harness] [%poke-ack ~])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?<  ?=([%gx @ %steward @ %v1 %gateway %status %noun ~] path)
    (valid path)
  ;<  *  bind:m  (do-agent /presence [~zod %presence] [%poke-ack ~])
  ;<  wake=(unit @da)  bind:m  saved-wake
  ;<  ~  bind:m  (ex-equal !>(wake) !>(`(unit @da)``~2026.10.1..00.10.10))
  ;<  ~  bind:m  (set-scry-gate (scries &))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now +(now.b))))
  ;<  caz=(list card)  bind:m  (do-agent /command [~zod %harness] [%poke-ack ~])
  (ex-equal !>((leases caz)) !>(1))
::
++  test-a-gateway-event-invalidates-the-shared-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot-with (saved `~nec |) (leased & `~2026.10.1..00.15.10))
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  *  bind:m  (do-agent /presence [~zod %presence] [%poke-ack ~])
  ;<  ~  bind:m  (set-scry-gate (scries &))
  ;<  *  bind:m  (do-agent /steward/gateway [~zod %steward] [%kick ~])
  ;<  caz=(list card)  bind:m  (do-agent /command [~zod %harness] [%poke-ack ~])
  (ex-equal !>((leases caz)) !>(1))
::
++  test-status-distinguishes-head-connection-from-lease-renewal
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  initial  (saved `~nec |)
  ;<  *  bind:m  (boot-head initial(enabled.policy |) & (scries &))
  ;<  ~  bind:m  (set-scry-gate (leased & `~2026.10.1..00.15.10))
  ;<  off-cage=cage  bind:m  (got-peek /x/status)
  =/  off  !<(json q.off-cage)
  ?>  ?=(%o -.off)
  ;<  ~  bind:m  (ex-equal !>((~(got by p.off) 'headConnected')) !>(`json`[%b &]))
  ;<  ~  bind:m  (ex-equal !>((~(got by p.off) 'leaseRenewal')) !>(`json`~))
  ;<  *  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (set-scry-gate (leased & `~2026.10.1..00.15.10))
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  wake=(unit @da)  bind:m  saved-wake
  ;<  on-cage=cage  bind:m  (got-peek /x/status)
  =/  on  !<(json q.on-cage)
  ?>  ?=(%o -.on)
  %+  ex-equal
    !>((~(got by p.on) 'leaseRenewal'))
  !>(`json`[%s (scot %da (need wake))])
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
::  Hosted provisioning enables Context Lens sync for the current owner once,
::  and preserves existing Lens state on re-provision.
::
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
  =/  state-one=state-14:t  !<(state-14:t first)
  =/  lens-one=lens-sync:t  lens.state-one
  ;<  ~  bind:m  (ex-equal !>([enabled.lens-one owner.lens-one]) !>([& `~nec]))
  =/  rec=lens-record:t  ['sid' 0v1 0v2 [%o ~] | %sent 1 ~]
  =/  seeded=state-14:t
    state-one(records.lens (~(put by records.lens.state-one) 0v1 rec))
  ;<  *  bind:m  (do-load adapter `!>(seeded))
  ;<  ~  bind:m  (wait ~s30)
  ;<  *  bind:m
    (do-poke %harness-hosted !>(`request:hosted`['prov2' 'provision' [%o ~]]))
  ;<  second=vase  bind:m  get-save
  =/  lens-two=lens-sync:t  lens:!<(state-14:t second)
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
  =/  lens-state=lens-sync:t  lens:!<(state-14:t saved)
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
  =/  lens-state=lens-sync:t  lens:!<(state-14:t saved)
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
  =/  lens-state=lens-sync:t  lens:!<(state-14:t saved)
  (ex-equal !>([enabled.lens-state owner.lens-state]) !>([& `~bud]))
::
++  read-dm  '{"action":"mark_read","ship":"~bus","account":"owner"}'
++  call
  |=  args=@t
  ^-  tool-call:h
  ['call-1' 'tlon' args]
++  call-id
  |=  args=@t
  ^-  @uv
  (sham `tool-request:ad`['sid' 0 (call args)])
::  +ask: the hand, booted as in +boot, runs an authorized tlon call with
::  .args, and returns its cards
::
++  ask
  |=  [owner=(unit @p) running=? args=@t]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  *  bind:m  (boot owner | running)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %harness @ %tool-call *] path)
      `!>(`(unit tool-authority:ad)``[(call args) ~])
    ((scries running) path)
  (do-poke %harness-tool !>(`tool-request:ad`['sid' 0 (call args)]))
::  +ask-in: +ask for ~nec, whose DM with this ship holds .posts
::
++  ask-in
  |=  [posts=(list [at=@da who=@p text=@t blob=(unit @t)]) args=@t]
  (ask-with `~nec *groups:v9:gv posts args)
::  +ask-with: +ask on a ship that has .groups, whose DM with .owner holds
::  .posts
::
++  ask-with
  |=  $:  owner=(unit @p)
          groups=groups:v9:gv
          posts=(list [at=@da who=@p text=@t blob=(unit @t)])
          args=@t
      ==
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  page=paged-writs:v7:cv
    :_  [~ ~ 0 0]
    %+  gas:on:writs:v7:cv  ~
    %+  turn  posts
    |=  [at=@da who=@p text=@t blob=(unit @t)]
    =/  w  *writ:v7:cv
    =/  essay  +.w
    =/  seal  -.w
    :+  at  %&
    [seal(id [who at], time at) essay(content ~[[%inline ~[text]]], author who, sent at, blob blob)]
  ;<  *  bind:m  (boot owner | &)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %harness @ %tool-call *] path)
      `!>(`(unit tool-authority:ad)``[(call args) ~])
    ?:  ?=([%gx @ %chat @ %v4 %dm @ %writs %newest *] path)  `!>(page)
    ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)  `!>(groups)
    ((scries &) path)
  (do-poke %harness-tool !>(`tool-request:ad`['sid' 0 (call args)]))
::  +sent: .args asked of ~nec's ship, with Steward's acks of the watch
::  and of the command it relays
::
++  sent
  |=  args=@t
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  id  (call-id args)
  ;<  *  bind:m  (ask `~nec & args)
  ;<  *  bind:m
    (do-agent /tlon-owner/(scot %uv id) [~zod %steward] [%watch-ack ~])
  (do-agent /tlon-owner-poke/(scot %uv id) [~zod %steward] [%poke-ack ~])
++  answer
  |=  [args=@t =result:v1:deputy]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  id  (call-id args)
  =/  =cage  [%steward-deputy-response-1 !>(`response:v1:deputy`[id result])]
  (do-agent /tlon-owner/(scot %uv id) [~zod %steward] [%fact cage])
::  The tool results among the cards.
::
++  bodies
  |=  cards=(list card)
  ^-  (list @t)
  %+  murn  cards
  |=  =card
  ?.  ?=([%give %fact [[%tools *] ~] %noun *] card)  ~
  `;;(@t q.q.cage.p.card)
::  The commands the cards ask Steward to run on the owner's ship.
::
++  commands
  |=  cards=(list card)
  ^-  (list action:v1:deputy)
  %+  murn  cards
  |=  =card
  ^-  (unit action:v1:deputy)
  ?.  ?=([%pass [%tlon-owner-poke @ ~] %agent [@ %steward] %poke %steward-deputy-action-1 *] card)
    ~
  =/  [* * * * * * data=vase]  card
  `!<(action:v1:deputy data)
::  The cards on the owner path's wires.
::
++  owner-cards
  |=  cards=(list card)
  ^-  (list card)
  (skim cards |=(=card ?=([%pass [?(%tlon-owner %tlon-owner-poke) *] *] card)))
++  leave
  |=  args=@t
  ^-  card
  [%pass /tlon-owner/(scot %uv (call-id args)) %agent [~zod %steward] %leave ~]
::
++  test-empty-readers-allow-local-and-owner-channel-creation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cases  `(list @t)`~['""' 'null']
  |-
  ?~  cases  (pure:m ~)
  =/  args
    %^  cat  3
      '{"action":"create_channel","group":"~nec/trip","name":"plans","title":"Plans","readers":'
    i.cases
  ;<  local=(list card)  bind:m  (ask `~nec & (cat 3 args '}'))
  ;<  owner=(list card)  bind:m  (ask `~nec & (cat 3 args ',"account":"owner"}'))
  =/  creates
    %+  skim  local
    |=  =card
    ?=([%pass * %agent [@ %channels] %poke %channel-action-2 *] card)
  ;<  ~  bind:m  (ex-equal !>((lent creates)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(?=([[%run @ @ %create-channel *] ~] (commands owner))) !>(&))
  $(cases t.cases)
::
++  test-restricted-chat-creation-never-dispatches-locally-or-through-steward
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args
    '{"action":"create_channel","group":"~nec/trip","name":"plans","title":"Plans","readers":"[\\"admin\\"]"'
  ;<  local=(list card)  bind:m  (ask `~nec & (cat 3 args '}'))
  ;<  owner=(list card)  bind:m  (ask `~nec & (cat 3 args ',"account":"owner"}'))
  =/  error
    'error: invalid_arg(readers) only Notes accepts readers at creation. Chat, diary and heap channels open to all members.'
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~[local owner] bodies))
    !>(~[~[error] ~[error]])
  =/  sent  (skim (weld local owner) |=(=card ?=([%pass * %agent * %poke *] card)))
  (ex-equal !>(sent) !>(`(list card)`~))
::
++  test-the-answer-watch-goes-to-steward-ahead-of-the-command
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  id  (call-id read-dm)
  ;<  caz=(list card)  bind:m  (ask `~nec & read-dm)
  =/  sent  (owner-cards caz)
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(2))
  ;<  ~  bind:m
    %+  ex-equal  !>((snag 0 sent))
    !>(`card`[%pass /tlon-owner/(scot %uv id) %agent [~zod %steward] %watch /v1/deputy/(scot %uv id)])
  ;<  ~  bind:m
    %+  ex-equal  !>((commands ~[(snag 1 sent)]))
    !>(`(list action:v1:deputy)`~[[%run id ~nec [%read [%dm %ship ~bus]]]])
  ;<  ~  bind:m  (ex-equal !>((bodies caz)) !>(`(list @t)`~))
  ::  Steward's acks are not the answer
  ::
  ;<  caz=(list card)  bind:m
    (do-agent /tlon-owner/(scot %uv id) [~zod %steward] [%watch-ack ~])
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~))
  ;<  caz=(list card)  bind:m
    (do-agent /tlon-owner-poke/(scot %uv id) [~zod %steward] [%poke-ack ~])
  (ex-equal !>(caz) !>(`(list card)`~))
::  Steward kicks the watch after its answer, which the hand has left by
::  then. A kick with no answer leaves the command's outcome unknown.
::
++  test-a-watch-closed-before-the-answer-is-uncertain
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (sent read-dm)
  ;<  caz=(list card)  bind:m
    (do-agent /tlon-owner/(scot %uv (call-id read-dm)) [~zod %steward] [%kick ~])
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'uncertain: the wait for your owner\'s answer closed; ask your owner what changed and do not automatically repeat this action'
  ==
::
++  test-an-owner-command-is-reported-as-the-owner-ships
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (sent read-dm)
  ;<  caz=(list card)  bind:m  (answer read-dm [%done ~])
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(~[(leave read-dm)]))
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  %-  crip
      "accepted: your owner's ship acknowledged mark_read; that chat is marked read on your owner's account"
  ==
::
++  test-a-failed-or-refused-owner-command-is-never-accepted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (sent read-dm)
  ;<  failed=(list card)  bind:m  (answer read-dm [%failed ~[leaf+"no such chat"]])
  ;<  *  bind:m  (sent read-dm)
  ;<  refused=(list card)  bind:m  (answer read-dm [%refused ~[leaf+"untrusted"]])
  ;<  ~  bind:m
    %+  ex-equal  !>((bodies failed))
    !>(`(list @t)`~['failed: your owner\'s Tlon rejected the action; no such chat'])
  %+  ex-equal  !>((bodies refused))
  !>  ^-  (list @t)
  :~  'rejected: your owner\'s ship refused the command and nothing was changed: untrusted. This is final: do not attempt it another way, an MCP server included.'
  ==
::
++  test-an-owner-or-a-steward-too-old-for-the-command-is-unavailable-not-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  id  (call-id read-dm)
  ;<  *  bind:m  (sent read-dm)
  ;<  owner=(list card)  bind:m  (answer read-dm [%unsupported ~[leaf+"no mark"]])
  ::  a Steward without the path nacks the watch, then the command's mark
  ::
  ;<  *  bind:m  (ask `~nec & read-dm)
  ;<  local=(list card)  bind:m
    (do-agent /tlon-owner/(scot %uv id) [~zod %steward] [%watch-ack `~[leaf+"no path"]])
  ;<  after=(list card)  bind:m
    (do-agent /tlon-owner-poke/(scot %uv id) [~zod %steward] [%poke-ack `~[leaf+"no mark"]])
  ;<  ~  bind:m  (ex-equal !>(after) !>(`(list card)`~))
  %+  ex-equal  !>((turn ~[owner local] bodies))
  !>  ^-  (list (list @t))
  :~  ~['unavailable: your owner\'s ship runs a Tlon that cannot take this command, and nothing was changed. An MCP server granted to act on your owner\'s account may do it instead.']
      ~['unavailable: this ship runs a Tlon that cannot act on your owner\'s account, and no command was sent. An MCP server granted to act on your owner\'s account may do it instead.']
  ==
::
++  delete-trip
  '{"action":"delete_group","account":"owner","group":"~nec/trip","confirm":"~nec/trip"}'
++  trip-card
  ^-  [at=@da who=@p text=@t blob=(unit @t)]
  :^  ~2026.10.1..00.00.02  ~zod  'Delete the group?'
  `(blob:oc 'group-delete-0123456789ab' [~nec %trip] 'Trip')
++  trip-tap
  |=  [who=@p component=@t]
  ^-  [at=@da who=@p text=@t blob=(unit @t)]
  :^  ~2026.10.1..00.00.05  who  'Delete the group ~nec/trip'
  `(selection 'group-delete-0123456789ab' component)
::  +selection: the app's receipt for a tap on .component of card .surface
::
++  selection
  |=  [surface=@t component=@t]
  ^-  @t
  %-  en:json:html
  :-  %a
  :~  %-  pairs:enjs:format
      :~  ['type' %s 'tlon-a2ui-selection']
          ['version' %n '1']
          ['surfaceId' %s surface]
          ['componentId' %s component]
      ==
  ==
::  +dm-post: whose DM a post goes to, and the blob it carries
::
++  dm-post
  |=  =card
  ^-  [who=@p blob=(unit @t)]
  ?>  ?=([%pass * %agent [@ %chat] %poke %chat-dm-action-2 *] card)
  =/  [* * * * * * data=vase]  card
  =/  [who=@p * * [* * * blob=(unit @t)] *]
    ;;([@p * %add [* * * (unit @t)] *] q.data)
  [who blob]
::  The cards posted to the owner's DM as the call's own effect.
::
++  posted
  |=  cards=(list card)
  ^-  (list card)
  %+  skim  cards
  |=  =card
  ?=([%pass [%tlon-tool @ ~] %agent [@ %chat] %poke *] card)
::
++  test-an-owner-group-is-not-deleted-on-the-models-confirm-alone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  id  (call-id delete-trip)
  ;<  caz=(list card)  bind:m  (ask-in ~ delete-trip)
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(`(list card)`~))
  ;<  ~  bind:m  (ex-equal !>((lent (posted caz))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((bodies caz)) !>(`(list @t)`~))
  ;<  caz=(list card)  bind:m
    (do-agent /tlon-tool/(scot %uv id) [~zod %chat] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(`(list card)`~))
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'Posted a card in your DM with your owner asking whether to delete ~nec/trip. Nothing is deleted: only their tap on Delete allows it, and you will be told when they tap. Say in one line that the card is waiting, and do not call delete_group again before then.'
  ==
::  The card the hand posts is the one a tap is read against: it goes to
::  the owner's DM, reads back as this group, and the owner's Delete on it
::  sends the command.
::
++  test-the-card-the-hand-posts-is-the-one-the-owners-tap-allows
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  id  (call-id delete-trip)
  ;<  caz=(list card)  bind:m  (ask-in ~ delete-trip)
  =/  made  (posted caz)
  ?>  ?=([* ~] made)
  =/  [dm=@p blob=(unit @t)]  (dm-post i.made)
  ;<  ~  bind:m  (ex-equal !>(dm) !>(~nec))
  =/  read  (card:oc blob)
  ?>  ?=(^ read)
  ;<  ~  bind:m  (ex-equal !>(flag.u.read) !>(`[@p @tas]`[~nec %trip]))
  =/  hung=[at=@da who=@p text=@t blob=(unit @t)]
    [~2026.10.1..00.00.02 ~zod 'Delete the group?' blob]
  =/  tap=[at=@da who=@p text=@t blob=(unit @t)]
    :^  ~2026.10.1..00.00.05  ~nec  (delete-message:oc [~nec %trip])
    `(selection id.u.read 'delete')
  ;<  caz=(list card)  bind:m  (ask-in ~[hung tap] delete-trip)
  ;<  ~  bind:m  (ex-equal !>((posted caz)) !>(`(list card)`~))
  %+  ex-equal  !>((commands caz))
  !>(`(list action:v1:deputy)`~[[%run id ~nec %delete-group ~nec %trip]])
::
++  test-an-owner-group-is-deleted-once-the-owner-tapped-delete-on-its-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  id  (call-id delete-trip)
  ;<  caz=(list card)  bind:m
    (ask-in ~[trip-card (trip-tap ~nec 'delete')] delete-trip)
  ;<  ~  bind:m  (ex-equal !>((lent (posted caz))) !>(0))
  %+  ex-equal  !>((commands caz))
  !>(`(list action:v1:deputy)`~[[%run id ~nec %delete-group ~nec %trip]])
::
++  test-typed-words-or-another-ships-receipt-delete-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  typed  [~2026.10.1..00.00.05 ~nec 'Delete the group ~nec/trip' ~]
  ;<  words=(list card)  bind:m  (ask-in ~[trip-card typed] delete-trip)
  ;<  other=(list card)  bind:m
    (ask-in ~[trip-card (trip-tap ~zod 'delete')] delete-trip)
  ;<  ~  bind:m
    %+  ex-equal  !>((zing (turn ~[words other] owner-cards)))
    !>(`(list card)`~)
  ;<  ~  bind:m
    %+  ex-equal  !>((zing (turn ~[words other] posted)))
    !>(`(list card)`~)
  =/  waiting
    'waiting: a card in your DM with your owner already asks about ~nec/trip, and nothing is deleted until they tap Delete on it. Do not call delete_group again before you are told they did.'
  (ex-equal !>((turn ~[words other] bodies)) !>(`(list (list @t))`~[~[waiting] ~[waiting]]))
::  Keep ends its card, so the owner can still ask for the deletion: the
::  next call sends nothing and asks again.
::
++  test-a-call-after-keep-deletes-nothing-and-posts-a-new-card
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m
    (ask-in ~[trip-card (trip-tap ~nec 'keep')] delete-trip)
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(`(list card)`~))
  (ex-equal !>((lent (posted caz))) !>(1))
::
::  A group this ship hosts, deleted on its own account.
::
++  delete-camp
  '{"action":"delete_group","group":"~zod/camp","confirm":"~zod/camp"}'
++  camp
  ^-  groups:v9:gv
  (~(put by *groups:v9:gv) [~zod %camp] *group:v9:gv)
++  camp-card
  ^-  [at=@da who=@p text=@t blob=(unit @t)]
  :^  ~2026.10.1..00.00.02  ~zod  'Delete the group?'
  `(blob:oc 'group-delete-0123456789ab' [~zod %camp] 'Camp')
::  Tool pokes to Groups on this ship.
::
++  group-writes
  |=  cards=(list card)
  ^-  (list card)
  %+  skim  cards
  |=  =card
  ?=([%pass [%tlon-tool @ ~] %agent [@ %groups] %poke *] card)
::
::  Different call IDs in one generation share the same local Groups view.
++  workspace-request
  |=  id=@t
  ^-  tool-request:ad
  =/  args
    ?:  =('main' id)
      '{"action":"set_main_chat","group":"~zod/camp","channel":"chat/~zod/new"}'
    ?:  =('other' id)
      '{"action":"pin_channel","channel":"heap/~zod/other"}'
    ?:  =('unpin' id)
      '{"action":"unpin_channel","channel":"heap/~zod/gallery"}'
    '{"action":"pin_channel","channel":"heap/~zod/gallery"}'
  ['sid' 0 id 'tlon' args]
::
++  workspace-scries
  |=  blob=(unit @t)
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness @ %tool-call @ @ @ %noun ~] path)
    =/  [* * * * * * * id=@ta *]  path
    =/  request  (workspace-request id)
    `!>(`(unit tool-authority:ad)``[call.request ~])
  ?:  ?=([%gd @ %groups @ %$ ~] path)  `!>(%groups)
  ?:  ?=([%cu @ %groups @ %mar *] path)  `!>(&)
  ?:  ?=([%gx @ %groups @ %v3 %groups %noun ~] path)
    =/  group  *group:v11:gv
    =/  channel  *channel:v11:gv
    =.  channels.group
      %-  my
      :~  [[%chat ~zod %old] channel]
          [[%chat ~zod %new] channel]
          [[%heap ~zod %gallery] channel]
      ==
    =/  other  group(channels (my ~[[[%heap ~zod %other] channel]]))
    `!>(`groups:v11:gv`(my ~[[[~zod %camp] group(blob blob)] [[~zod %other] other]]))
  ((scries &) path)
::
++  workspace-call
  |=  id=@t
  (do-poke %harness-tool !>((workspace-request id)))
::
++  workspace-ack
  |=  id=@t
  =/  =wire  /tlon-tool/(scot %uv (sham (workspace-request id)))
  (do-agent wire [~zod %groups] [%poke-ack ~])
::
++  test-a-pin-waits-for-the-new-main-chat-in-its-own-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (set-scry-gate (workspace-scries ~))
  ;<  main=(list card)  bind:m  (workspace-call 'main')
  ;<  pin=(list card)  bind:m  (workspace-call 'pin')
  ;<  other=(list card)  bind:m  (workspace-call 'other')
  ;<  ack=(list card)  bind:m  (workspace-ack 'main')
  ?>  ?=([[%pass [%group-read @ @ ~] %arvo %b %wait *] ~] ack)
  =/  =wire  +<.i.ack
  ;<  ~  bind:m  (wait ~s1)
  ;<  b=bowl  bind:m  get-bowl
  ;<  retry=(list card)  bind:m  (do-arvo wire [%behn %wake ~])
  =/  reads  (skim retry |=(=card ?=([%pass [%group-read *] *] card)))
  ;<  ~  bind:m
    %+  ex-equal  !>(reads)
    !>(`(list card)`~[[%pass wire %arvo %b %wait (add now.b ~s1)]])
  ;<  ~  bind:m  (ex-equal !>([(group-writes retry) (bodies retry)]) !>([~ ~]))
  ;<  stale=(list card)  bind:m  (workspace-call 'stale')
  =/  refused
    'rejected: another edit to this workspace is pending. Wait for it to appear before retrying.'
  ;<  ~  bind:m
    %+  ex-equal  !>((weld (bodies pin) (bodies stale)))
    !>(`(list @t)`~[refused refused])
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~[main pin other stale] |=(cs=(list card) (lent (group-writes cs)))))
    !>(`(list @ud)`~[1 0 1 0])
  ;<  ~  bind:m  (wait ~s1)
  ;<  ~  bind:m  (set-scry-gate (workspace-scries `'{"version":2,"mainChat":"chat/~zod/new"}'))
  ;<  done=(list card)  bind:m  (do-arvo wire [%behn %wake ~])
  ;<  ~  bind:m
    %+  ex-equal  !>((bodies done))
    !>(`(list @t)`~['accepted: set_main_chat is visible in local Groups'])
  ;<  after=(list card)  bind:m  (workspace-call 'after')
  =/  write  (snag 0 (group-writes after))
  ?>  ?=([%pass * %agent [@ %groups] %poke %group-action-5 *] write)
  =/  [* * * * * * data=vase]  write
  =/  command  !<(a-groups:v11:gv data)
  ?>  ?=([%group * %blob *] command)
  =/  layout  (read-layout:project blob.a-group.command)
  (ex-equal !>(layout) !>(`layout:project`[`[%chat ~zod %new] ~[[%heap ~zod %gallery]]]))
::
++  test-a-pending-pin-blocks-the-main-chat-change-after-ack
  (blocked-main 'pin' ~)
++  test-a-pending-unpin-blocks-the-main-chat-change-after-ack
  (blocked-main 'unpin' `'{"version":2,"pins":["heap/~zod/gallery"]}')
++  blocked-main
  |=  [id=@t blob=(unit @t)]
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (set-scry-gate (workspace-scries blob))
  ;<  *  bind:m  (workspace-call id)
  ;<  ack=(list card)  bind:m  (workspace-ack id)
  ?>  ?=([[%pass [%group-read @ @ ~] %arvo %b %wait *] ~] ack)
  ;<  main=(list card)  bind:m  (workspace-call 'main')
  (ex-equal !>((group-writes main)) !>(`(list card)`~))
::
++  test-the-main-chat-timeout-names-the-read-to-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (set-scry-gate (workspace-scries ~))
  ;<  *  bind:m  (workspace-call 'main')
  ;<  ack=(list card)  bind:m  (workspace-ack 'main')
  ?>  ?=([[%pass [%group-read @ @ ~] %arvo %b %wait *] ~] ack)
  ;<  ~  bind:m  (wait ~s5)
  ;<  done=(list card)  bind:m  (do-arvo +<.i.ack [%behn %wake ~])
  =/  expected
    'accepted: check main_chat in get_group(group) before deleting the old chat. Do not resend.'
  (ex-equal !>((bodies done)) !>(`(list @t)`~[expected]))
::
++  test-an-unconfirmed-rename-waits-for-the-read-without-resending
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args  '{"action":"update_group","group":"~zod/camp","title":"Trip"}'
  ;<  sent=(list card)  bind:m  (ask-with `~nec camp ~ args)
  ;<  ~  bind:m  (ex-equal !>((lent (group-writes sent))) !>(1))
  ;<  ack=(list card)  bind:m
    (do-agent /tlon-tool/(scot %uv (call-id args)) [~zod %groups] [%poke-ack ~])
  ?>  ?=([[%pass [%group-read @ @ ~] %arvo %b %wait *] ~] ack)
  =/  =wire  +<.i.ack
  ;<  ~  bind:m  (wait ~s5)
  ;<  done=(list card)  bind:m  (do-arvo wire [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((group-writes done)) !>(`(list card)`~))
  %+  ex-equal  !>((bodies done))
  !>(`(list @t)`~['accepted: awaiting local update. Check again without repeating the write.'])
::
++  test-a-group-this-ship-hosts-is-not-deleted-on-the-models-confirm-alone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  asked=(list card)  bind:m  (ask-with `~nec camp ~ delete-camp)
  ;<  ~  bind:m  (ex-equal !>((group-writes asked)) !>(`(list card)`~))
  ;<  ~  bind:m  (ex-equal !>((lent (posted asked))) !>(1))
  ;<  words=(list card)  bind:m
    %:  ask-with  `~nec  camp
      ~[camp-card [~2026.10.1..00.00.05 ~nec 'Delete the group ~zod/camp' ~]]
      delete-camp
    ==
  ;<  ~  bind:m  (ex-equal !>((group-writes words)) !>(`(list card)`~))
  ;<  ~  bind:m  (ex-equal !>((posted words)) !>(`(list card)`~))
  %+  ex-equal  !>((bodies words))
  !>  ^-  (list @t)
  :~  'waiting: a card in your DM with your owner already asks about ~zod/camp, and nothing is deleted until they tap Delete on it. Do not call delete_group again before you are told they did.'
  ==
::
++  test-a-group-this-ship-hosts-is-deleted-once-the-owner-tapped-delete
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m
    (ask-with `~nec camp ~[camp-card (trip-tap ~nec 'delete')] delete-camp)
  ;<  ~  bind:m  (ex-equal !>((posted caz)) !>(`(list card)`~))
  (ex-equal !>((lent (group-writes caz))) !>(1))
::
++  test-no-card-asks-about-a-group-the-call-could-not-delete
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  wrong  '{"action":"delete_group","group":"~zod/camp","confirm":"~zod/other"}'
  ;<  caz=(list card)  bind:m  (ask-with `~nec camp ~ wrong)
  ;<  ~  bind:m  (ex-equal !>((posted caz)) !>(`(list card)`~))
  (ex-equal !>((group-writes caz)) !>(`(list card)`~))
::
++  test-a-ship-with-nobody-to-ask-deletes-no-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ownerless=(list card)  bind:m  (ask-with ~ camp ~ delete-camp)
  ;<  own=(list card)  bind:m  (ask-with `~zod camp ~ delete-camp)
  ;<  ~  bind:m
    %+  ex-equal  !>((zing (turn ~[ownerless own] group-writes)))
    !>(`(list card)`~)
  ;<  ~  bind:m
    %+  ex-equal  !>((zing (turn ~[ownerless own] posted)))
    !>(`(list card)`~)
  =/  nobody
    'rejected: a group is deleted only on your owner\'s tap on a card in their DM with this ship, and this ship has no owner but itself, so there is nobody to ask. Nothing was deleted; the group can be deleted in the app.'
  (ex-equal !>((turn ~[ownerless own] bodies)) !>(`(list (list @t))`~[~[nobody] ~[nobody]]))
::
++  test-owner-group-waits-for-the-local-admin-seat
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args  '{"action":"create_group","name":"trip","title":"Trip","account":"owner"}'
  =/  cases  `(list ?)`~[& |]
  |-
  ?~  cases  (pure:m ~)
  ;<  *  bind:m  (ask-with `~nec ~ ~ args)
  ::  Boot renews the head watch. Until it connects, the hand schedules
  ::  a head retry instead of the tool deadline.
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  ack=(list card)  bind:m  (answer args [%done ~])
  ;<  ~  bind:m  (ex-equal !>((bodies ack)) !>(`(list @t)`~))
  ;<  b=bowl  bind:m  get-bowl
  =/  polls  (skim ack |=(=card ?=([%pass [%poll ~] %arvo %b %wait *] card)))
  ;<  ~  bind:m
    %+  ex-equal  !>(polls)
    !>(`(list card)`~[[%pass /poll %arvo %b %wait (add now.b ~s1)]])
  =/  roles  (sy %admin ~)
  =/  seat  *seat:v9:gv
  =/  group  *group:v9:gv
  =.  group  group(admins roles, seats (my ~[[~zod seat(roles roles)]]))
  =/  =groups:v9:gv  ?:(i.cases (my ~[[[~nec %trip] group]]) ~)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)  `!>(groups)
    ((scries &) path)
  ;<  ~  bind:m  (wait ?:(i.cases ~s1 ~s8))
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((commands caz)) !>(`(list action:v1:deputy)`~))
  =/  expected
    %-  pairs:enjs:format
    :~  ['group' %s '~nec/trip']
        ['status' %s 'created']
        ['admin_ready' %b i.cases]
    ==
  ;<  ~  bind:m  (ex-equal !>((bodies caz)) !>(~[(en:json:html expected)]))
  $(cases t.cases)
::
++  owner-notebook
  '{"action":"create_notebook","group":"~nec/trip","title":"Plans","account":"owner"}'
::
++  test-owner-notebook-uses-the-assigned-flag-and-root
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args  owner-notebook
  =/  =groups:v9:gv  (my ~[[[~nec %trip] *group:v9:gv]])
  ;<  *  bind:m  (ask-with `~nec groups ~ args)
  =/  id  (call-id args)
  =/  =wire  /tlon-owner/(scot %uv id)/notebook
  =/  book  *notebook:notes
  =/  res=response:v1:notes  [id %notebook [~nec %plans-two] book(id 41) %private]
  ;<  caz=(list card)  bind:m
    (do-agent wire [~zod %steward] %fact %notes-response-1 !>(res))
  =/  expected
    %-  pairs:enjs:format
    :~  ['group' %s '~nec/trip']
        ['status' %s 'created']
        ['notebook' %s '~nec/plans-two']
        ['root_folder_id' %s '42']
    ==
  ;<  ~  bind:m  (ex-equal !>((bodies caz)) !>(~[(en:json:html expected)]))
  %+  ex-equal  !>((owner-cards caz))
  !>(`(list card)`~[(leave args) [%pass wire %agent [~zod %steward] %leave ~]])
::
++  test-owner-notebook-reports-an-unavailable-main-watch-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args  owner-notebook
  =/  id  (call-id args)
  =/  =groups:v9:gv  (my ~[[[~nec %trip] *group:v9:gv]])
  ;<  *  bind:m  (ask-with `~nec groups ~ args)
  ;<  nack=(list card)  bind:m
    (do-agent /tlon-owner/(scot %uv id) [~zod %steward] [%watch-ack `~[leaf+"no path"]])
  =/  result  (bodies nack)
  ?>  ?=([* ~] result)
  =/  prefix  "unavailable: this ship"
  ;<  ~  bind:m  (ex-equal !>((scag (lent prefix) (trip i.result))) !>(prefix))
  ;<  after=(list card)  bind:m
    (do-agent /tlon-owner-poke/(scot %uv id) [~zod %steward] [%poke-ack `~[leaf+"no mark"]])
  (ex-equal !>(after) !>(`(list card)`~))
::
++  test-owner-notebook-acknowledged-without-a-receipt-watch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args  owner-notebook
  =/  id  (call-id args)
  =/  =wire  /tlon-owner/(scot %uv id)
  =/  =path  /v1/deputy/(scot %uv id)
  =/  =groups:v9:gv  (my ~[[[~nec %trip] *group:v9:gv]])
  ;<  caz=(list card)  bind:m  (ask-with `~nec groups ~ args)
  =/  cards  (owner-cards caz)
  ;<  ~  bind:m
    %+  ex-equal  !>((scag 2 cards))
    !>  ^-  (list card)
    :~  [%pass wire %agent [~zod %steward] %watch path]
        [%pass (snoc wire %notebook) %agent [~zod %steward] %watch (snoc path %notebook)]
    ==
  ;<  ~  bind:m  (ex-equal !>((lent (commands cards))) !>(1))
  ;<  *  bind:m  (do-agent wire [~zod %steward] %watch-ack ~)
  ;<  nack=(list card)  bind:m
    (do-agent (snoc wire %notebook) [~zod %steward] %watch-ack `~[leaf+"no path"])
  ;<  ~  bind:m  (ex-equal !>(nack) !>(`(list card)`~))
  ;<  got=(list card)  bind:m  (answer args [%done ~])
  ;<  ~  bind:m  (ex-equal !>((owner-cards got)) !>(~[(leave args)]))
  =/  result  (bodies got)
  ?>  ?=([* ~] result)
  =/  prefix  "accepted: your owner's ship acknowledged create_notebook"
  (ex-equal !>((scag (lent prefix) (trip i.result))) !>(prefix))
::
++  test-a-command-that-reached-the-owner-late-is-expired-not-uncertain
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (sent read-dm)
  ;<  caz=(list card)  bind:m  (answer read-dm [%expired ~])
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(~[(leave read-dm)]))
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'expired: the command took too long to reach your owner\'s ship, which dropped it. Nothing was changed, so it is safe to send again.'
  ==
::
::  Steward takes no answer from a former owner, so the call ends as an
::  unanswered one does, and its watch is found and left.
::
++  test-a-command-pending-when-the-owner-changes-ends-uncertain-and-leaves
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (sent read-dm)
  ;<  *  bind:m  (set-owner `~bud `~nec)
  ;<  ~  bind:m  (wait ~m1)
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(~[(leave read-dm)]))
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'uncertain: your owner\'s ship did not answer within a minute; it may be offline. It drops a command that reaches it this late, so this one will not run from now on, but it may have run already: check what changed before repeating it'
  ==
::
++  test-an-owner-command-without-an-owner-or-steward-sends-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ownerless=(list card)  bind:m  (ask ~ & read-dm)
  ;<  own=(list card)  bind:m  (ask `~zod & read-dm)
  ;<  stopped=(list card)  bind:m  (ask `~nec | read-dm)
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~[ownerless own stopped] owner-cards))
    !>(`(list (list card))`~[~ ~ ~])
  %+  ex-equal  !>((turn ~[ownerless own stopped] bodies))
  !>  ^-  (list (list @t))
  :~  ~['error: this ship has no owner, so account=owner has no account to act on']
      ~['error: your owner is this ship; omit account to act on its account']
      ~['error: native %steward is not running on this ship, so it cannot act on your owner\'s account']
  ==
::
++  test-an-unanswered-owner-command-is-uncertain-after-a-minute-and-leaves
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (sent read-dm)
  ;<  ~  bind:m  (wait ~s59)
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((bodies caz)) !>(`(list @t)`~))
  ;<  ~  bind:m  (wait ~s2)
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(~[(leave read-dm)]))
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'uncertain: your owner\'s ship did not answer within a minute; it may be offline. It drops a command that reaches it this late, so this one will not run from now on, but it may have run already: check what changed before repeating it'
  ==
::
++  test-a-steward-set-up-for-another-owner-is-misconfigured-not-failed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (sent read-dm)
  =/  nack=sign:agent:gall  [%poke-ack `~[leaf+"no owner"]]
  ;<  caz=(list card)  bind:m
    (do-agent /tlon-owner-poke/(scot %uv (call-id read-dm)) [~zod %steward] nack)
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(~[(leave read-dm)]))
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'misconfigured: this ship\'s Steward has no owner, or not the same owner as this hand, so no command was sent and nothing was changed on your owner\'s ship. Tell your owner; this is not their ship refusing.'
  ==
::
++  test-a-tlon-call-without-account-still-pokes-the-local-agent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args  '{"action":"mark_read","ship":"~bus"}'
  ;<  caz=(list card)  bind:m  (ask `~nec & args)
  ;<  ~  bind:m  (ex-equal !>((owner-cards caz)) !>(`(list card)`~))
  =/  local
    %+  murn  caz
    |=  =card
    ^-  (unit [wire action:v10:a])
    ?.  ?=([%pass * %agent [@ %activity] %poke %activity-action-2 *] card)  ~
    =/  [* =wire * * * * data=vase]  card
    `[wire !<(action:v10:a data)]
  %+  ex-equal  !>(local)
  !>  ^-  (list [wire action:v10:a])
  ~[[/tlon-tool/(scot %uv (call-id args)) [%read [%dm %ship ~bus] [%all ~ &]]]]
::  The command lists among .cards that the hand gives Steward, each with
::  the wire it was sent on.
::
++  command-lists
  |=  cards=(list card)
  ^-  (list [wire commands:v1:steward-commands])
  %+  murn  cards
  |=  =card
  ^-  (unit [wire commands:v1:steward-commands])
  ?.  ?=([%pass * %agent [@ %steward] %poke %steward-commands-action-1 *] card)  ~
  =/  [* =wire * * * * data=vase]  card
  =/  =action:v1:steward-commands  !<(action:v1:steward-commands data)
  `[wire commands.action]
::
++  sent-list
  |=  when=?(%boot %beat)
  ^-  (list [wire commands:v1:steward-commands])
  ~[[/steward/commands/[when] published:tlon-commands]]
::  The heartbeat that +boot arms, and the wake that each heartbeat arms.
::
++  first-beat  (add ~2026.10.1..00.00.10 ~h1)
++  beat-wait
  |=  at=@da
  ^-  card
  [%pass /telemetry/heartbeat/(scot %da at) %arvo %b %wait at]
++  beat
  |=  at=@da
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at)))
  (do-arvo /telemetry/heartbeat/(scot %da at) [%behn %wake ~])
::  Steward mirrors the bot's commands to the owner's clients and ignores a
::  list it already holds, so the hand sends the whole list on each load and
::  each heartbeat.
::
++  test-each-load-and-heartbeat-give-a-running-steward-the-command-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (boot `~nec | &)
  ;<  ~  bind:m  (ex-equal !>((command-lists caz)) !>((sent-list %boot)))
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-equal !>((command-lists caz)) !>((sent-list %beat)))
  ;<  caz=(list card)  bind:m  (beat (add first-beat ~h1))
  (ex-equal !>((command-lists caz)) !>((sent-list %beat)))
::  Gall queues a poke to an agent that is not running, and a disabled hand
::  answers no commands.
::
++  test-a-ship-without-steward-or-a-disabled-hand-gets-no-command-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  none  `(list [wire commands:v1:steward-commands])`~
  ;<  caz=(list card)  bind:m  (boot `~nec | |)
  ;<  ~  bind:m  (ex-equal !>((command-lists caz)) !>(none))
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-equal !>((command-lists caz)) !>(none))
  ;<  ~  bind:m  (set-scry-gate (scries &))
  ;<  *  bind:m  (do-load adapter `!>(=/(old (saved `~nec |) old(enabled.policy |, watching |))))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((command-lists caz)) !>(none))
  ;<  caz=(list card)  bind:m  (beat (add first-beat ~h1))
  (ex-equal !>((command-lists caz)) !>(none))
::  A Steward that predates the commands module, or refuses the list,
::  nacks it. The load's refusal is reported once; the heartbeat's resends
::  are quiet, and neither sends Steward anything.
::
++  test-a-refused-command-list-is-reported-once-per-load
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused=sign:agent:gall  [%poke-ack `~[leaf+"no mark"]]
  ;<  *  bind:m  (boot `~nec | &)
  ;<  caz=(list card)  bind:m  (do-agent /steward/commands/boot [~zod %steward] refused)
  ;<  ~  bind:m  (ex-equal !>((lent caz)) !>(1))
  =/  records
    %+  turn  (told:observed caz)
    |=  [name=@t fields=(map @t json)]
    [name (~(get by fields) 'hook')]
  ;<  ~  bind:m
    (ex-equal !>(records) !>(~[['harness.adapter.rejected' `[%s 'steward_commands']]]))
  ;<  caz=(list card)  bind:m  (do-agent /steward/commands/beat [~zod %steward] refused)
  (ex-equal !>(caz) !>(`(list card)`~))
::  Gall hands back a command list's ack before it delivers the lease poke
::  sent behind it, so an ack that took the lease would poke Steward without
::  end.
::
++  test-a-command-list-ack-never-renews-the-lease
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (boot `~nec | &)
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  caz=(list card)  bind:m  (do-agent /steward/commands/boot [~zod %steward] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~))
  ;<  caz=(list card)  bind:m  (do-agent /steward/commands/beat [~zod %steward] [%poke-ack ~])
  (ex-equal !>(caz) !>(`(list card)`~))
::  The hand keeps no record of what Steward holds, so a list Steward did
::  not take at load, absent or refusing, is sent again on the next
::  heartbeat, which arms the one after it.
::
++  retried
  |=  refusing=?
  =/  m  (mare ,~)
  ^-  form:m
  =/  next  (add first-beat ~h1)
  ;<  caz=(list card)  bind:m  (boot `~nec | refusing)
  ;<  ~  bind:m  (ex-equal !>((lien caz |=(=card =(card (beat-wait first-beat))))) !>(&))
  ;<  ~  bind:m
    ?.  refusing  (ex-equal !>((command-lists caz)) !>(`(list [wire commands:v1:steward-commands])`~))
    ;<  *  bind:(mare ,~)
      (do-agent /steward/commands/boot [~zod %steward] [%poke-ack `~[leaf+"no mark"]])
    (pure:(mare ,~) ~)
  ;<  ~  bind:m  (set-scry-gate (scries &))
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-equal !>((command-lists caz)) !>((sent-list %beat)))
  ;<  ~  bind:m  (ex-equal !>((lien caz |=(=card =(card (beat-wait next))))) !>(&))
  ;<  caz=(list card)  bind:m  (beat next)
  ;<  ~  bind:m  (ex-equal !>((command-lists caz)) !>((sent-list %beat)))
  (ex-equal !>((lien caz |=(=card =(card (beat-wait (add next ~h1)))))) !>(&))
::
++  test-a-steward-absent-at-load-gets-the-command-list-on-the-next-heartbeat
  (eval-mare (retried |))
::
++  test-a-steward-refusing-at-load-gets-the-command-list-on-the-next-heartbeat
  (eval-mare (retried &))
::
::  The models module. The hand tells Steward the bot's default model and the
::  model pinned in each conversation it has, and answers a change Steward
::  relays from the owner by asking the head.
::
::  The owner ~nec has a DM with the bot and a thread in it, and the bot
::  talks in a channel and a thread under it. ~bus's DM has a session id with
::  no session behind it.
::
++  owner-dm  `destination:t`[%dm ~nec ~]
++  dm-thread  `destination:t`[%dm ~nec `[~nec ~2026.9.1]]
++  room  `destination:t`[%channel [%chat ~zod %general] ~]
++  room-thread  `destination:t`[%channel [%chat ~zod %general] `~2026.9.1]
++  rotated  `destination:t`[%dm ~bus ~]
++  conversations
  ^-  (map destination:t @t)
  %-  my
  :~  [owner-dm 'nec-dm']
      [dm-thread 'nec-thread']
      [room 'room']
      [room-thread 'room-thread']
      [rotated 'bus-dm-stable']
  ==
++  pinned
  ^-  model-pins:h
  :-  ['openrouter' 'default-model']
  %-  my
  :~  ['nec-dm' ['anthropic' 'claude-x']]
      ['nec-thread' ['openai' 'gpt-x']]
      ['room-thread' ['basic' 'managed']]
      ['schedule-0v1' ['xai' 'grok-x']]
  ==
::  The sessions the head has: all but ~bus's.
::
++  live-sessions  `(list @t)`~['nec-dm' 'nec-thread' 'room' 'room-thread']
++  conversing
  |=  owner=(unit @p)
  ^-  state-14:t
  =/  old  (saved owner |)
  old(identities conversations)
::  The fixture's scries, with the head's pins .pins and sessions .live.
::
++  modeled
  |=  [running=? pins=model-pins:h live=(list @t)]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness @ %model-pins %noun ~] path)  `!>(pins)
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)
    `!>(`json`[%a (turn live |=(sid=@t `json`[%s sid]))])
  ?:  ?=([%gx @ %harness @ %head @ %noun ~] path)
    `!>(`[@ud view:h (unit step:h)]`[0 *view:h ~])
  ::  A new conversation is set up on the owner's defaults.
  ?:  ?=([%gx @ %harness @ %defaults %json ~] path)
    `!>((config-json:hj %*(. *config:h tools ~[%web])))
  ((leased running ~) path)
::  Loads .old as +boot does, with the head's pins and sessions as given.
::
++  start
  |=  [old=state-14:t running=? pins=model-pins:h live=(list @t)]
  (boot-with old (modeled running pins live))
++  configured
  |=  owner=@p
  (do-agent /steward/configure/(scot %p owner) [~zod %steward] [%poke-ack ~])
++  feed-acked  (do-agent /steward/models/feed [~zod %steward] [%watch-ack ~])
++  head-acked  (do-agent /head [~zod %harness] [%watch-ack ~])
::  The hand, up: Steward took the owner ~nec, the head's watch and the
::  models feed are acknowledged. Gives the cards of all of it.
::
++  up
  |=  [pins=model-pins:h live=(list @t)]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  a=(list card)  bind:m  (start (conversing `~nec) & pins live)
  ;<  b=(list card)  bind:m  (configured ~nec)
  ;<  c=(list card)  bind:m  head-acked
  ;<  d=(list card)  bind:m  feed-acked
  (pure:m :(weld a b c d))
::  How many times .cards watch, and leave, Steward's models feed.
::
++  feed
  |=  cards=(list card)
  ^-  [watches=@ud leaves=@ud]
  =/  watch=card  [%pass /steward/models/feed %agent [~zod %steward] %watch /v1/models/harness]
  =/  leave=card  [%pass /steward/models/feed %agent [~zod %steward] %leave ~]
  :-  (lent (skim cards |=(=card =(card watch))))
  (lent (skim cards |=(=card =(card leave))))
::  The entries .cards give Steward.
::
++  projections
  |=  cards=(list card)
  ^-  (list models:v1:sm)
  %+  murn  cards
  |=  =card
  ^-  (unit models:v1:sm)
  ?.  ?=([%pass [%steward %models %project ~] %agent [@ %steward] %poke %steward-models-action-1 *] card)
    ~
  =/  [* * * * * * data=vase]  card
  =/  =action:v1:sm  !<(action:v1:sm data)
  ?>  ?=(%project -.action)
  `models.action
++  projected
  |=  cards=(list card)
  =/  m  (mare ,models:v1:sm)
  ^-  form:m
  =/  sent  (projections cards)
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ?>  ?=(^ sent)
  (pure:m i.sent)
++  ex-none
  |=  cards=(list card)
  (ex-equal !>((projections cards)) !>(`(list models:v1:sm)`~))
::  The answers .cards give Steward.
::
++  answers
  |=  cards=(list card)
  ^-  (list [request-id:v1:sm @p body:v1:sm])
  %+  murn  cards
  |=  =card
  ^-  (unit [request-id:v1:sm @p body:v1:sm])
  ?.  ?=([%pass [%steward %models %finalize ~] %agent [@ %steward] %poke %steward-models-action-1 *] card)
    ~
  =/  [* * * * * * data=vase]  card
  =/  =action:v1:sm  !<(action:v1:sm data)
  ?>  ?=(%finalize -.action)
  `[id requester body]:action
::  The requests .cards make of the head, with their wires.
::
++  edits
  |=  cards=(list card)
  ^-  (list [wire model-request:h])
  %+  murn  cards
  |=  =card
  ^-  (unit [wire model-request:h])
  ?.  ?=([%pass * %agent [@ %harness] %poke %harness-model *] card)  ~
  =/  [* =wire * * * * data=vase]  card
  `[wire !<(model-request:h data)]
::  The sessions .cards ask the head to create.
::
++  creations
  |=  cards=(list card)
  ^-  (list @t)
  %+  murn  cards
  |=  =card
  ^-  (unit @t)
  ?.  ?=([%pass [%route @ @ %create ~] %agent [@ %harness] %poke %harness-action-1 *] card)
    ~
  =/  [* * * * * * data=vase]  card
  =/  =action:h  !<(action:h data)
  ?.  ?=(%new-with-suffix -.action)  ~
  `sid.action
++  relay
  |=  [id=@uv requester=@p =edit:v1:sm]
  %+  do-agent  /steward/models/feed
  :-  [~zod %steward]
  [%fact %steward-models-dispatch-1 !>(`dispatch:v1:sm`[id requester edit])]
++  edit-wire
  |=  id=@uv
  `wire`/steward/models/edit/(scot %uv id)/(scot %p ~nec)
++  result
  |=  [id=@uv answer=(each @t @t)]
  (do-agent (edit-wire id) [~zod %harness] [%fact %noun !>(answer)])
::  .edit is answered at once with .body, and nothing goes to the head.
::
++  ex-answered
  |=  [id=@uv requester=@p =edit:v1:sm =body:v1:sm]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (relay id requester edit)
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(~[[id requester body]]))
  (ex-equal !>((edits caz)) !>(`(list [wire model-request:h])`~))
::
::  Feed
::
::  As the automation feed: Steward gives its feed to the owner it was last
::  told, so the hand watches it once Steward took the current owner.
::
++  test-the-models-feed-opens-when-steward-takes-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start (conversing `~nec) & pinned live-sessions)
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([0 0]))
  ;<  caz=(list card)  bind:m  (configured ~nec)
  (ex-equal !>((feed caz)) !>([1 0]))
::
++  test-an-owner-change-or-clear-leaves-the-models-feed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  caz=(list card)  bind:m  (set-owner `~bus `~nec)
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([0 1]))
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~bus]))
  ;<  caz=(list card)  bind:m  (configured ~bus)
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([1 0]))
  ;<  *  bind:m  feed-acked
  ;<  caz=(list card)  bind:m  (set-owner ~ `~bus)
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([0 1]))
  (ex-equal !>((owners caz)) !>(`(list @p)`~))
::
::  An older Steward refuses the feed. That is reported once per load, and
::  each heartbeat tells Steward the owner again, which a Steward that
::  gained the module answers by letting the feed open.
::
++  test-a-refused-models-feed-is-reported-once-per-load-and-retried-each-heartbeat
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused=sign:agent:gall  [%watch-ack `~[leaf+"bad-watch-path"]]
  =/  hooks
    |=  cards=(list card)
    %+  turn  (told:observed cards)
    |=([name=@t fields=(map @t json)] [name (~(get by fields) 'hook')])
  ;<  *  bind:m  (start (conversing `~nec) & pinned live-sessions)
  ;<  *  bind:m  (configured ~nec)
  ;<  caz=(list card)  bind:m  (do-agent /steward/models/feed [~zod %steward] refused)
  ;<  ~  bind:m
    (ex-equal !>((hooks caz)) !>(~[['harness.adapter.rejected' `[%s 'steward_models']]]))
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~nec]))
  ;<  caz=(list card)  bind:m  (configured ~nec)
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([1 0]))
  ;<  caz=(list card)  bind:m  (do-agent /steward/models/feed [~zod %steward] refused)
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~))
  ;<  caz=(list card)  bind:m  (beat (add first-beat ~h1))
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~nec]))
  ;<  *  bind:m  (configured ~nec)
  ;<  *  bind:m  head-acked
  ;<  caz=(list card)  bind:m  feed-acked
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(1))
  ::  With the feed up, a heartbeat does not tell Steward the owner again.
  ;<  caz=(list card)  bind:m  (beat (add first-beat ~h2))
  (ex-equal !>((owners caz)) !>(`(list @p)`~))
::
++  test-a-ship-without-steward-gets-no-models-feed-or-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start (conversing `~nec) | pinned live-sessions)
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([0 0]))
  ;<  caz=(list card)  bind:m  head-acked
  ;<  ~  bind:m  (ex-none caz)
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([0 0]))
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(`(list @p)`~))
  (ex-none caz)
::
::  Publish
::
::  Pinned conversations by address: the owner's DM as dm/~nec, a thread
::  with its suffix, Tlon Default as basic. A conversation with no pin, a
::  scheduled run's session, which is in no conversation, and an identity
::  with no session are left out.
::
++  test-the-entry-names-each-pinned-conversation-by-its-address
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (up pinned live-sessions)
  ;<  got=models:v1:sm  bind:m  (projected caz)
  %+  ex-equal  !>(got)
  !>  ^-  models:v1:sm
      :+  ['openrouter' 'default-model']
        %-  my
        :~  [(address:p owner-dm) ['anthropic' 'claude-x']]
            [(address:p dm-thread) ['openai' 'gpt-x']]
            [(address:p room-thread) ['basic' 'managed']]
        ==
      |
::
::  At boot either watch can be acknowledged first; the entry goes out
::  when both are.
::
++  test-the-entry-goes-out-when-the-head-and-the-feed-are-both-acknowledged
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (start (conversing `~nec) & pinned live-sessions)
  ;<  *  bind:m  (configured ~nec)
  ;<  caz=(list card)  bind:m  feed-acked
  ;<  ~  bind:m  (ex-none caz)
  ;<  caz=(list card)  bind:m  head-acked
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(1))
  ;<  *  bind:m  (start (conversing `~nec) & pinned live-sessions)
  ;<  caz=(list card)  bind:m  head-acked
  ;<  ~  bind:m  (ex-none caz)
  ;<  *  bind:m  (configured ~nec)
  ;<  caz=(list card)  bind:m  feed-acked
  (ex-equal !>((lent (projections caz))) !>(1))
::
::  A reload keeps the feed, whose acknowledgement does not come again; the
::  head's watch, renewed at boot, sends the entry.
::
++  test-a-reload-with-the-feed-up-sends-the-entry-when-the-head-answers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m  (do-load adapter ~)
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([0 0]))
  ;<  caz=(list card)  bind:m  head-acked
  (ex-equal !>((lent (projections caz))) !>(1))
::
::  The head says when a model changed; a %changed fact that changes no
::  conversation sends nothing.
::
++  test-a-models-fact-sends-the-entry-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  =/  moved=model-pins:h  pinned
  =.  default.moved  ['anthropic' 'claude-y']
  ;<  ~  bind:m  (set-scry-gate (modeled & moved live-sessions))
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  ;<  ~  bind:m  (ex-none caz)
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%models)])
  ;<  got=models:v1:sm  bind:m  (projected caz)
  (ex-equal !>(default.got) !>(`choice:v1:sm`['anthropic' 'claude-y']))
::
++  test-each-heartbeat-sends-the-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-equal !>((lent (projections caz))) !>(1))
  ;<  caz=(list card)  bind:m  (beat (add first-beat ~h1))
  (ex-equal !>((lent (projections caz))) !>(1))
::
::  A conversation whose binding the head disabled gets a new session id,
::  and its pin is no longer its conversation's.
::
++  test-a-rotated-conversation-sends-the-entry-without-its-old-pin
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  old  (conversing `~nec)
  =.  old
    %=  old
      routes  (my ~[['nec-dm' ['owner-dm' %ready]]])
      lanes  (my ~[['nec-dm' [owner-dm 0 ~]]])
    ==
  ;<  *  bind:m  (start old & pinned live-sessions)
  ;<  *  bind:m  (configured ~nec)
  ;<  *  bind:m  head-acked
  ;<  caz=(list card)  bind:m  feed-acked
  ;<  before=models:v1:sm  bind:m  (projected caz)
  ;<  ~  bind:m  (ex-equal !>((~(has by pinned.before) 'dm/~nec')) !>(&))
  =/  hands  *state:hh
  =.  bindings.hands  (my ~[['owner-dm' ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] |]]])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(hands)
    ((modeled & pinned live-sessions) path)
  ;<  caz=(list card)  bind:m  (do-agent /head [~zod %harness] [%fact %noun !>(%changed)])
  ;<  got=models:v1:sm  bind:m  (projected caz)
  (ex-equal !>((~(has by pinned.got) 'dm/~nec')) !>(|))
::
::  The owner's DM with no session is opened for a relayed change; the
::  conversation it adds sends the entry.
::
++  test-an-opened-conversation-sends-the-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  old  (conversing `~nec)
  ;<  *  bind:m  (start old(identities (~(del by identities.old) owner-dm)) & pinned ~)
  ;<  *  bind:m  (configured ~nec)
  ;<  *  bind:m  head-acked
  ;<  *  bind:m  feed-acked
  ;<  caz=(list card)  bind:m  (relay 0v1 ~nec [%clear 'dm/~nec'])
  (ex-equal !>((lent (projections caz))) !>(1))
::
::  Nothing goes out before the feed is up, from a disabled hand whose
::  watches are still up, or once the owner is cleared.
::
++  test-no-entry-before-the-feed-or-while-disabled-or-ownerless
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  models-fact  (do-agent /head [~zod %harness] [%fact %noun !>(%models)])
  ;<  *  bind:m  (start (conversing `~nec) & pinned live-sessions)
  ;<  caz=(list card)  bind:m  head-acked
  ;<  ~  bind:m  (ex-none caz)
  ;<  caz=(list card)  bind:m  models-fact
  ;<  ~  bind:m  (ex-none caz)
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-none caz)
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m
    %+  do-poke  %noun
    !>  ^-  request:ad
    :*  'fixture'  [%n '1']  'harness/tlon/configure'
        `(policy-json:p =/(old (saved `~nec |) policy.old(enabled |)))
    ==
  ;<  =bowl  bind:m  get-bowl
  ;<  ~  bind:m
    (ex-equal !>((~(has by wex.bowl) [/steward/models/feed ~zod %steward])) !>(&))
  ;<  caz=(list card)  bind:m  models-fact
  ;<  ~  bind:m  (ex-none caz)
  ::  Loading again armed the first heartbeat anew.
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-equal !>((lien caz |=(=card =(card (beat-wait (add first-beat ~h1)))))) !>(&))
  ;<  ~  bind:m  (ex-none caz)
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m  (set-owner ~ `~nec)
  ;<  caz=(list card)  bind:m  models-fact
  (ex-none caz)
::
::  Steward's limits: a conversation whose model is empty or over 256
::  bytes is left out, and the entry says it is partial.
::
++  test-a-model-outside-stewards-limits-is-left-out-and-the-entry-is-partial
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  long  (fil 3 257 'm')
  =/  pins=model-pins:h  pinned
  =.  pins.pins
    %-  my
    :~  ['nec-dm' ['anthropic' 'claude-x']]
        ['room' ['openai' '']]
        ['nec-thread' ['openai' long]]
    ==
  ;<  caz=(list card)  bind:m  (up pins live-sessions)
  ;<  got=models:v1:sm  bind:m  (projected caz)
  ;<  ~  bind:m  (ex-equal !>(partial.got) !>(&))
  %+  ex-equal  !>(pinned.got)
  !>(`(map @t choice:v1:sm)`(my ~[['dm/~nec' ['anthropic' 'claude-x']]]))
::
::  Over 256 pinned conversations, the owner's DM is kept, then other DMs,
::  channels, and threads last.
::
++  test-over-the-cap-the-owners-dm-is-kept-and-threads-go-first
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  choice  `model-choice:h`['openai' 'gpt-x']
  =/  numbered
    |=  [n=@ud make=$-(@ud destination:t)]
    ^-  (list [destination:t @t])
    %+  turn  (gulf 1 n)
    |=(i=@ud [(make i) (cat 3 (scot %ud i) (scot %tas -:(make i)))])
  =/  dms  (numbered 150 |=(i=@ud `destination:t`[%dm (add ~marzod i) ~]))
  =/  rooms
    %+  weld
      (numbered 49 |=(i=@ud `destination:t`[%channel [%chat ~zod (crip "room-{(a-co:co i)}")] ~]))
    ~[[`destination:t`[%notes [~zod %book]] 'book']]
  =/  threads
    (numbered 99 |=(i=@ud `destination:t`[%channel [%chat ~zod %general] `(add ~2026.9.1 i)]))
  =/  all=(list [destination:t @t])
    [[owner-dm 'nec-dm'] :(weld threads rooms dms)]
  =/  pins
    ^-  model-pins:h
    [['openrouter' 'default-model'] (malt (turn all |=([* sid=@t] [sid choice])))]
  =/  old  (conversing `~nec)
  ;<  *  bind:m  (start old(identities (malt all)) & pins (turn all tail))
  ;<  *  bind:m  (configured ~nec)
  ;<  *  bind:m  head-acked
  ;<  caz=(list card)  bind:m  feed-acked
  ;<  got=models:v1:sm  bind:m  (projected caz)
  =/  thread-addresses=(list @t)
    (sort (turn threads |=([to=destination:t *] (address:p to))) aor)
  ;<  ~  bind:m  (ex-equal !>(partial.got) !>(&))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by pinned.got)) !>(256))
  ;<  ~  bind:m  (ex-equal !>((~(has by pinned.got) 'dm/~nec')) !>(&))
  ;<  ~  bind:m
    %+  ex-equal
      !>((levy (weld dms rooms) |=([to=destination:t *] (~(has by pinned.got) (address:p to)))))
    !>(&)
  ;<  ~  bind:m
    (ex-equal !>((levy (scag 55 thread-addresses) ~(has by pinned.got))) !>(&))
  (ex-equal !>((lien (slag 55 thread-addresses) ~(has by pinned.got))) !>(|))
::
::  The owner's DM is kept by its rank alone, even when more than 256 other
::  DMs sort ahead of it.
::
++  test-over-the-cap-the-owners-dm-is-kept-ahead-of-every-other-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  choice  `model-choice:h`['openai' 'gpt-x']
  =/  ahead=(list [destination:t @t])
    %+  scag  300
    %+  murn  (gulf 1 1.000)
    |=  i=@ud
    ^-  (unit [destination:t @t])
    =/  to=destination:t  [%dm (add ~marzod i) ~]
    ?.  (aor (address:p to) (address:p owner-dm))  ~
    `[to (cat 3 'dm-' (scot %ud i))]
  ;<  ~  bind:m  (ex-equal !>((lent ahead)) !>(300))
  =/  all=(list [destination:t @t])  [[owner-dm 'nec-dm'] ahead]
  =/  pins
    ^-  model-pins:h
    [['openrouter' 'default-model'] (malt (turn all |=([* sid=@t] [sid choice])))]
  =/  old  (conversing `~nec)
  ;<  *  bind:m  (start old(identities (malt all)) & pins (turn all tail))
  ;<  *  bind:m  (configured ~nec)
  ;<  *  bind:m  head-acked
  ;<  caz=(list card)  bind:m  feed-acked
  ;<  got=models:v1:sm  bind:m  (projected caz)
  ;<  ~  bind:m  (ex-equal !>(partial.got) !>(&))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by pinned.got)) !>(256))
  (ex-equal !>((~(has by pinned.got) 'dm/~nec')) !>(&))
::
::  Relay
::
++  test-a-relayed-change-goes-to-the-head-and-success-answers-ok
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  caz=(list card)  bind:m  (relay 0v1 ~nec [%set 'chat/~zod/general' ['openai' 'gpt-x']])
  =/  wire  (edit-wire 0v1)
  ;<  ~  bind:m
    %+  ex-equal  !>((edits caz))
    !>(`(list [^wire model-request:h])`~[[wire ['0v1' 'room' [%set ['openai' 'gpt-x']]]]])
  ::  The head answers during the poke, so the watch goes ahead of it.
  =/  to-head
    %+  skim  caz
    |=(=card ?=([%pass * %agent [@ %harness] ?(%watch %poke) *] card))
  ;<  ~  bind:m
    %+  ex-equal  !>((turn to-head |=(=card ^-(@tas ?>(?=([%pass * %agent * *] card) -.task.q.card)))))
    !>(`(list @tas)`~[%watch %poke])
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien caz |=(=card =(card [%pass wire %agent [~zod %harness] %watch /model-edits/'0v1']))))
    !>(&)
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list [request-id:v1:sm @p body:v1:sm])`~))
  ;<  caz=(list card)  bind:m  (result 0v1 [%& 'Model set to: openai / gpt-x'])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(~[[0v1 ~nec [%ok '']]]))
  ;<  ~  bind:m
    (ex-equal !>((lien caz |=(=card =(card [%pass wire %agent [~zod %harness] %leave ~])))) !>(&))
  ::  A later sign on the wire is ignored.
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%poke-ack `~[leaf+"late"]])
  (ex-equal !>((answers caz)) !>(`(list [request-id:v1:sm @p body:v1:sm])`~))
::
::  The head's refusal is the answer, cut to Steward's 1,024 bytes.
::
++  test-a-refusal-is-the-answer-cut-to-stewards-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m  (relay 0v1 ~nec [%clear 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (result 0v1 [%| (fil 3 1.100 'x')])
  (ex-equal !>((answers caz)) !>(~[[0v1 ~nec [%error %refused (fil 3 1.024 'x')]]]))
::
::  A head that refused the request or the watch, or dropped the watch,
::  could not apply the change, and is answered so once.
::
++  test-a-head-that-cannot-answer-refuses-the-change-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  failed=body:v1:sm  [%error %refused 'The bot could not apply the change.']
  =/  wire  (edit-wire 0v1)
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m  (relay 0v1 ~nec [%clear 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%poke-ack `~[leaf+"crash"]])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(~[[0v1 ~nec failed]]))
  ;<  ~  bind:m
    (ex-equal !>((lien caz |=(=card =(card [%pass wire %agent [~zod %harness] %leave ~])))) !>(&))
  ;<  *  bind:m  (relay 0v1 ~nec [%clear 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%watch-ack `~[leaf+"crash"]])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(~[[0v1 ~nec failed]]))
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%poke-ack `~[leaf+"crash"]])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list [request-id:v1:sm @p body:v1:sm])`~))
  ;<  *  bind:m  (relay 0v2 ~nec [%clear 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (do-agent (edit-wire 0v2) [~zod %harness] [%kick ~])
  (ex-equal !>((answers caz)) !>(~[[0v2 ~nec failed]]))
::
::  A disabled hand, or one whose head is not running, is offline.
::
++  test-an-offline-hand-answers-harness-offline-and-asks-the-head-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  edit=edit:v1:sm  [%clear 'dm/~nec']
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %harness @ %$ ~] path)  `!>(|)
    ((modeled & pinned live-sessions) path)
  ;<  ~  bind:m  (ex-answered 0v1 ~nec edit [%error %harness-offline ''])
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m
    %+  do-poke  %noun
    !>  ^-  request:ad
    :*  'fixture'  [%n '1']  'harness/tlon/configure'
        `(policy-json:p =/(old (saved `~nec |) policy.old(enabled |)))
    ==
  (ex-answered 0v2 ~nec edit [%error %harness-offline ''])
::
++  test-a-change-from-another-ship-is-refused-as-model-refuses-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  (ex-answered 0v1 ~bus [%clear 'dm/~nec'] [%error %refused refused:command])
::
++  test-an-address-that-is-not-a-conversation-is-invalid
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  (ex-answered 0v1 ~nec [%clear 'nowhere'] [%error %invalid ''])
::
::  An identity with no session, as a conversation given a new one, has not
::  started; nor has a conversation the hand does not have.
::
++  test-a-conversation-with-no-session-has-not-started
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  body=body:v1:sm  [%error %refused 'This conversation has not started yet.']
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  ~  bind:m  (ex-answered 0v1 ~nec [%clear 'dm/~bus'] body)
  (ex-answered 0v2 ~nec [%clear 'chat/~zod/elsewhere'] body)
::
::  The owner's DM with no session is opened and the owner asked to try
::  again. A retry before it is ready asks the head to create the same
::  session again, which the head refuses, and records no second
::  conversation; one after it is ready goes to the head.
::
++  test-the-owners-dm-without-a-session-is-opened-for-a-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  opening=body:v1:sm
    [%error %refused 'The bot is opening this conversation. Try again in a moment.']
  =/  old  (conversing `~nec)
  =/  others  (~(del by identities.old) owner-dm)
  ;<  *  bind:m  (start old(identities others) & pinned ~)
  ;<  *  bind:m  (configured ~nec)
  ;<  *  bind:m  head-acked
  ;<  *  bind:m  feed-acked
  ;<  caz=(list card)  bind:m  (relay 0v1 ~nec [%clear 'dm/~nec'])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(~[[0v1 ~nec opening]]))
  ;<  first=vase  bind:m  get-save
  =/  opened  !<(state-14:t first)
  =/  sid  (~(got by identities.opened) owner-dm)
  ;<  ~  bind:m  (ex-equal !>((creations caz)) !>(~[sid]))
  ;<  ~  bind:m  (ex-equal !>((edits caz)) !>(`(list [wire model-request:h])`~))
  ;<  caz=(list card)  bind:m  (relay 0v2 ~nec [%clear 'dm/~nec'])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(~[[0v2 ~nec opening]]))
  ;<  ~  bind:m  (ex-equal !>((creations caz)) !>(~[sid]))
  ;<  ~  bind:m  (ex-equal !>((edits caz)) !>(`(list [wire model-request:h])`~))
  ;<  later=vase  bind:m  get-save
  =/  again  !<(state-14:t later)
  ;<  ~  bind:m  (ex-equal !>(identities.again) !>(identities.opened))
  ;<  ~  bind:m  (ex-equal !>(lanes.again) !>(lanes.opened))
  ;<  ~  bind:m  (set-scry-gate (modeled & pinned ~[sid]))
  ;<  caz=(list card)  bind:m  (relay 0v3 ~nec [%clear 'dm/~nec'])
  %+  ex-equal  !>((edits caz))
  !>(`(list [wire model-request:h])`~[[/steward/models/edit/'0v3'/'~nec' ['0v3' sid [%clear ~]]]])
::
::  A thread's address, as the entry gives it, reads back to its
::  conversation.
::
++  test-a-change-to-a-thread-by-its-published-address-reaches-its-session
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (up pinned live-sessions)
  ;<  got=models:v1:sm  bind:m  (projected caz)
  =/  address  (address:p dm-thread)
  ;<  ~  bind:m  (ex-equal !>((~(has by pinned.got) address)) !>(&))
  ;<  caz=(list card)  bind:m  (relay 0v1 ~nec [%clear address])
  %+  ex-equal  !>((edits caz))
  !>(`(list [wire model-request:h])`~[[(edit-wire 0v1) ['0v1' 'nec-thread' [%clear ~]]]])
::
::  As the automation feed's, a kicked models feed tells Steward the owner
::  again, and the feed reopens on that acknowledgement.
::
++  test-a-kicked-models-feed-configures-steward-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ::  With a live lease, the lease renewal sends Steward nothing.
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %steward @ %v1 %gateway %status %noun ~] path)
      `!>(`[status:v1:steward-gateway (unit @da)]`[%up `~2026.10.2])
    ((modeled & pinned live-sessions) path)
  ;<  caz=(list card)  bind:m  (do-agent /steward/models/feed [~zod %steward] [%kick ~])
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~nec]))
  ;<  caz=(list card)  bind:m  (configured ~nec)
  (ex-equal !>((feed caz)) !>([1 0]))
::
++  test-a-fact-on-the-models-feed-under-another-mark-is-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  =/  =dispatch:v1:sm  [0v1 ~nec [%clear 'dm/~nec']]
  ;<  caz=(list card)  bind:m
    (do-agent /steward/models/feed [~zod %steward] [%fact %noun !>(dispatch)])
  ;<  ~  bind:m  (ex-equal !>((answers caz)) !>(`(list [request-id:v1:sm @p body:v1:sm])`~))
  (ex-equal !>((edits caz)) !>(`(list [wire model-request:h])`~))
::
::  With DMs and channels over the cap together, every DM is kept and the
::  channels and notebooks are cut in address order; a notebook ranks with
::  the channels, and threads go before either.
::
++  test-over-the-cap-dms-are-kept-ahead-of-channels-cut-in-address-order
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  choice  `model-choice:h`['openai' 'gpt-x']
  =/  numbered
    |=  [n=@ud tag=@t make=$-(@ud destination:t)]
    ^-  (list [destination:t @t])
    %+  turn  (gulf 1 n)
    |=(i=@ud [(make i) (rap 3 tag '-' (scot %ud i) ~)])
  =/  dms  (numbered 200 'dm' |=(i=@ud `destination:t`[%dm (add ~marzod i) ~]))
  =/  rooms
    %+  weld
      (numbered 80 'room' |=(i=@ud `destination:t`[%channel [%chat ~zod (crip "room-{(a-co:co i)}")] ~]))
    ~[[`destination:t`[%notes [~zod %book]] 'book']]
  =/  threads
    (numbered 10 'thread' |=(i=@ud `destination:t`[%channel [%chat ~zod %general] `(add ~2026.9.1 i)]))
  =/  all=(list [destination:t @t])
    [[owner-dm 'nec-dm'] :(weld threads rooms dms)]
  =/  pins
    ^-  model-pins:h
    [['openrouter' 'default-model'] (malt (turn all |=([* sid=@t] [sid choice])))]
  =/  old  (conversing `~nec)
  ;<  *  bind:m  (start old(identities (malt all)) & pins (turn all tail))
  ;<  *  bind:m  (configured ~nec)
  ;<  *  bind:m  head-acked
  ;<  caz=(list card)  bind:m  feed-acked
  ;<  got=models:v1:sm  bind:m  (projected caz)
  =/  kept  |=(to=destination:t (~(has by pinned.got) (address:p to)))
  =/  room-addresses=(list @t)
    (sort (turn rooms |=([to=destination:t *] (address:p to))) aor)
  ;<  ~  bind:m  (ex-equal !>(partial.got) !>(&))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by pinned.got)) !>(256))
  ;<  ~  bind:m  (ex-equal !>((~(has by pinned.got) 'dm/~nec')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((levy dms |=([to=destination:t *] (kept to)))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lien threads |=([to=destination:t *] (kept to)))) !>(|))
  ;<  ~  bind:m
    (ex-equal !>((levy (scag 55 room-addresses) ~(has by pinned.got))) !>(&))
  (ex-equal !>((lien (slag 55 room-addresses) ~(has by pinned.got))) !>(|))
::
::  The model catalog. Steward relays the owner's read of what the bot can
::  be switched to as a question on a feed of its own; the hand asks the
::  head for the conversation's session and pokes the answer back, within
::  Steward's limits.
::
++  catalog-feed
  |=  cards=(list card)
  ^-  [watches=@ud leaves=@ud]
  =/  watch=card
    [%pass /steward/models/catalog %agent [~zod %steward] %watch /v1/models/catalog/harness]
  =/  leave=card  [%pass /steward/models/catalog %agent [~zod %steward] %leave ~]
  :-  (lent (skim cards |=(=card =(card watch))))
  (lent (skim cards |=(=card =(card leave))))
::  The token the fixture's Steward gives the watch that asks read .id.
::
++  token
  |=  id=@uv
  ^-  @uv
  (mix id 0v7.77777)
++  question
  |=  [id=@uv requester=@p =inquiry:v1:sm]
  (asked id (token id) requester inquiry)
++  asked
  |=  [id=@uv token=@uv requester=@p =inquiry:v1:sm]
  %+  do-agent  /steward/models/catalog
  :-  [~zod %steward]
  [%fact %steward-models-question-1 !>(`question:v1:sm`[id token requester inquiry])]
::  The answers .cards poke to Steward.
::
++  replies
  |=  cards=(list card)
  ^-  (list reply:v1:sm)
  %+  murn  cards
  |=  =card
  ^-  (unit reply:v1:sm)
  ?.  ?=([%pass [%steward %models %reply ~] %agent [@ %steward] %poke %steward-models-reply-1 *] card)
    ~
  =/  [* * * * * * data=vase]  card
  `!<(reply:v1:sm data)
::  The reads .cards ask of the head, with their wires.
::
++  reads
  |=  cards=(list card)
  ^-  (list [wire catalog-request:h])
  %+  murn  cards
  |=  =card
  ^-  (unit [wire catalog-request:h])
  ?.  ?=([%pass * %agent [@ %harness] %poke %harness-catalog *] card)  ~
  =/  [* =wire * * * * data=vase]  card
  `[wire !<(catalog-request:h data)]
++  read-wire
  |=  id=@uv
  (read-of id (token id))
++  read-of
  |=  [id=@uv token=@uv]
  `wire`/steward/models/read/(scot %uv token)/(scot %uv id)
::  The head's request id for read .id.
::
++  head-id
  |=  id=@uv
  (scot %uv (token id))
++  head-answers
  |=  [id=@uv answer=(each model-catalog:h @t)]
  (do-agent (read-wire id) [~zod %harness] [%fact %noun !>(answer)])
::  .inquiry is answered at once with .catalog, and the head is asked
::  nothing.
::
++  ex-replied
  |=  [id=@uv requester=@p =inquiry:v1:sm =catalog:v1:sm]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (question id requester inquiry)
  ;<  ~  bind:m  (ex-equal !>((replies caz)) !>(`(list reply:v1:sm)`~[[id (token id) catalog]]))
  (ex-equal !>((reads caz)) !>(`(list [wire catalog-request:h])`~))
++  could-not  `catalog:v1:sm`[%error %refused 'The bot could not list its models.']
::
++  test-the-catalog-feed-opens-and-closes-with-the-models-feed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start (conversing `~nec) & pinned live-sessions)
  ;<  ~  bind:m  (ex-equal !>((catalog-feed caz)) !>([0 0]))
  ;<  caz=(list card)  bind:m  (configured ~nec)
  ;<  ~  bind:m  (ex-equal !>((catalog-feed caz)) !>([1 0]))
  ;<  *  bind:m  head-acked
  ;<  *  bind:m  feed-acked
  ;<  caz=(list card)  bind:m  (set-owner `~bus `~nec)
  (ex-equal !>((catalog-feed caz)) !>([0 1]))
::
::  With the models feed up and the catalog feed refused, as by a Steward
::  without the catalog, the refusal is reported once per load and each
::  heartbeat tells Steward the owner again.
::
++  test-a-refused-catalog-feed-alone-is-retried-each-heartbeat
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused=sign:agent:gall  [%watch-ack `~[leaf+"bad-watch-path"]]
  =/  hooks
    |=  cards=(list card)
    %+  turn  (told:observed cards)
    |=([name=@t fields=(map @t json)] [name (~(get by fields) 'hook')])
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  caz=(list card)  bind:m  (do-agent /steward/models/catalog [~zod %steward] refused)
  ;<  ~  bind:m
    (ex-equal !>((hooks caz)) !>(~[['harness.adapter.rejected' `[%s 'steward_model_catalog']]]))
  ;<  caz=(list card)  bind:m  (beat first-beat)
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~nec]))
  ;<  caz=(list card)  bind:m  (configured ~nec)
  ;<  ~  bind:m  (ex-equal !>((catalog-feed caz)) !>([1 0]))
  ;<  ~  bind:m  (ex-equal !>((feed caz)) !>([0 0]))
  ;<  caz=(list card)  bind:m  (do-agent /steward/models/catalog [~zod %steward] refused)
  ;<  ~  bind:m  (ex-equal !>(caz) !>(`(list card)`~))
  ;<  *  bind:m  (beat (add first-beat ~h1))
  ;<  *  bind:m  (configured ~nec)
  ;<  *  bind:m  (do-agent /steward/models/catalog [~zod %steward] [%watch-ack ~])
  ;<  caz=(list card)  bind:m  (beat (add first-beat ~h2))
  (ex-equal !>((owners caz)) !>(`(list @p)`~))
::
::  The owner's read goes to the head for the conversation's session, the
::  watch ahead of the poke, and the head's answer goes to Steward; the
::  hand then leaves the head's path, and a later sign there is ignored.
::
++  test-a-read-goes-to-the-head-and-its-answer-to-steward
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  caz=(list card)  bind:m  (question 0v1 ~nec [%providers 'dm/~nec'])
  =/  wire  (read-wire 0v1)
  ;<  ~  bind:m
    %+  ex-equal  !>((reads caz))
    !>(`(list [^wire catalog-request:h])`~[[wire [(head-id 0v1) `'nec-dm' [%providers ~]]]])
  =/  to-head
    %+  skim  caz
    |=(=card ?=([%pass * %agent [@ %harness] ?(%watch %poke) *] card))
  ;<  ~  bind:m
    %+  ex-equal  !>((turn to-head |=(=card ^-(@tas ?>(?=([%pass * %agent * *] card) -.task.q.card)))))
    !>(`(list @tas)`~[%watch %poke])
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien caz |=(=card =(card [%pass wire %agent [~zod %harness] %watch /model-catalogs/(head-id 0v1)]))))
    !>(&)
  ;<  ~  bind:m  (ex-equal !>((replies caz)) !>(`(list reply:v1:sm)`~))
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%poke-ack ~])
  ;<  ~  bind:m  (ex-equal !>((replies caz)) !>(`(list reply:v1:sm)`~))
  ;<  caz=(list card)  bind:m  (head-answers 0v1 [%& %providers ~['openrouter'] &])
  ;<  ~  bind:m
    (ex-equal !>((replies caz)) !>(`(list reply:v1:sm)`~[[0v1 (token 0v1) [%providers ~['openrouter'] &]]]))
  ;<  ~  bind:m
    (ex-equal !>((lien caz |=(=card =(card [%pass wire %agent [~zod %harness] %leave ~])))) !>(&))
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%poke-ack `~[leaf+"late"]])
  (ex-equal !>((replies caz)) !>(`(list reply:v1:sm)`~))
::
::  A provider's models, read for a channel thread by its address, and the
::  defaults for an address the hand has no conversation for.
::
++  test-a-models-read-names-the-provider-and-the-session-or-none
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  caz=(list card)  bind:m
    (question 0v1 ~nec [%models 'openrouter' (address:p room-thread)])
  ;<  ~  bind:m
    %+  ex-equal  !>((reads caz))
    !>(`(list [wire catalog-request:h])`~[[(read-wire 0v1) [(head-id 0v1) `'room-thread' [%models 'openrouter']]]])
  ;<  caz=(list card)  bind:m  (question 0v2 ~nec [%models 'openrouter' 'chat/~zod/elsewhere'])
  ;<  ~  bind:m
    %+  ex-equal  !>((reads caz))
    !>(`(list [wire catalog-request:h])`~[[(read-wire 0v2) [(head-id 0v2) ~ [%models 'openrouter']]]])
  =/  listing=model-catalog:h
    [%models 'openrouter' ~[['vendor/a' 'A' `['0.1' '0.2']]] | &]
  ;<  caz=(list card)  bind:m  (head-answers 0v1 [%& listing])
  %+  ex-equal  !>((replies caz))
  !>  ^-  (list reply:v1:sm)
      ~[[0v1 (token 0v1) [%models 'openrouter' ~[['vendor/a' 'A' `['0.1' '0.2']]] | &]]]
::
::  The head's refusal is the answer, cut to Steward's 1,024 bytes.
::
++  test-a-head-refusal-is-the-answer-cut-to-stewards-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m  (question 0v1 ~nec [%models 'openrouter' 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (head-answers 0v1 [%| (fil 3 1.100 'x')])
  %+  ex-equal  !>((replies caz))
  !>(`(list reply:v1:sm)`~[[0v1 (token 0v1) [%error %refused (fil 3 1.024 'x')]]])
::
::  Only the owner may read the bot's models, whatever the hand's state.
::
++  test-a-read-from-another-ship-is-refused-as-model-refuses-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  ~  bind:m
    (ex-replied 0v1 ~bus [%providers 'dm/~nec'] [%error %refused refused:command])
  (ex-replied 0v2 ~bus [%models 'openrouter' 'dm/~nec'] [%error %refused refused:command])
::
::  A disabled hand, or one whose head is not running, cannot answer.
::
++  test-an-offline-hand-answers-unavailable-and-asks-the-head-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =inquiry:v1:sm  [%providers 'dm/~nec']
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %harness @ %$ ~] path)  `!>(|)
    ((modeled & pinned live-sessions) path)
  ;<  ~  bind:m  (ex-replied 0v1 ~nec inquiry [%error %unavailable ''])
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m
    %+  do-poke  %noun
    !>  ^-  request:ad
    :*  'fixture'  [%n '1']  'harness/tlon/configure'
        `(policy-json:p =/(old (saved `~nec |) policy.old(enabled |)))
    ==
  (ex-replied 0v2 ~nec inquiry [%error %unavailable ''])
::
++  test-an-address-that-is-not-a-conversation-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  %^  ex-replied  0v1  ~nec
  [[%providers 'nowhere'] [%error %refused 'This is not a conversation address.']]
::
::  A head that refused the read or the watch, or dropped the watch, as a
::  load does, could not list, and is answered so once.
::
++  test-a-head-that-cannot-answer-refuses-the-read-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  wire  (read-wire 0v1)
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m  (question 0v1 ~nec [%providers 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%poke-ack `~[leaf+"crash"]])
  ;<  ~  bind:m  (ex-equal !>((replies caz)) !>(~[[0v1 (token 0v1) could-not]]))
  ;<  ~  bind:m
    (ex-equal !>((lien caz |=(=card =(card [%pass wire %agent [~zod %harness] %leave ~])))) !>(&))
  ;<  *  bind:m  (question 0v1 ~nec [%providers 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%watch-ack `~[leaf+"crash"]])
  ;<  ~  bind:m  (ex-equal !>((replies caz)) !>(~[[0v1 (token 0v1) could-not]]))
  ;<  caz=(list card)  bind:m  (do-agent wire [~zod %harness] [%poke-ack `~[leaf+"crash"]])
  ;<  ~  bind:m  (ex-equal !>((replies caz)) !>(`(list reply:v1:sm)`~))
  ;<  *  bind:m  (question 0v2 ~nec [%models 'openrouter' 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (do-agent (read-wire 0v2) [~zod %harness] [%kick ~])
  (ex-equal !>((replies caz)) !>(~[[0v2 (token 0v2) could-not]]))
::
::  Within Steward's limits: an id /model would not take is left out, a
::  name is cut to 128 bytes on a character boundary, a price with a string
::  over 32 bytes or empty is dropped, and over 1,024 models the listing is
::  cut and partial; over eight providers, or one over 64 bytes, likewise.
::
++  test-an-answer-is-kept-within-stewards-limits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  127 bytes and a two-byte character.
  =/  name  (cat 3 (fil 3 127 'n') `@t`0xa9c3)
  =/  entries=(list catalog-entry:h)
    :~  ['vendor/a' name `['1' (fil 3 33 '9')]]
        ['two words' 'Bad' ~]
        [(fil 3 257 'm') 'Long' ~]
        ['vendor/b' 'B' `['' '1']]
        ['vendor/c' 'C' `[(fil 3 32 '1') '2']]
    ==
  =/  many=(list catalog-entry:h)
    (turn (gulf 1 1.030) |=(i=@ud [(cat 3 'vendor/m' (scot %ud i)) '' ~]))
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m  (question 0v1 ~nec [%models 'openrouter' 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (head-answers 0v1 [%& %models 'openrouter' entries | |])
  ;<  ~  bind:m
    %+  ex-equal  !>((replies caz))
    !>  ^-  (list reply:v1:sm)
        :~  :+  0v1  (token 0v1)
            :^  %models  'openrouter'
              :~  ['vendor/a' (fil 3 127 'n') ~]
                  ['vendor/b' 'B' ~]
                  ['vendor/c' 'C' `[(fil 3 32 '1') '2']]
              ==
            [| |]
        ==
  ;<  *  bind:m  (question 0v2 ~nec [%models 'openrouter' 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (head-answers 0v2 [%& %models 'openrouter' many | &])
  =/  got  (replies caz)
  ?>  ?=([[* * %models * *] ~] got)
  ;<  ~  bind:m  (ex-equal !>((lent models.listing.catalog.i.got)) !>(1.024))
  ;<  ~  bind:m  (ex-equal !>(partial.listing.catalog.i.got) !>(&))
  ;<  ~  bind:m  (ex-equal !>(zdr.listing.catalog.i.got) !>(&))
  =/  names=(list @t)  ~['a' 'b' 'c' 'd' 'e' 'f' 'g' 'h' 'i']
  ;<  *  bind:m  (question 0v3 ~nec [%providers 'dm/~nec'])
  ;<  caz=(list card)  bind:m
    (head-answers 0v3 [%& %providers [(fil 3 65 'p') names] |])
  %+  ex-equal  !>((replies caz))
  !>(`(list reply:v1:sm)`~[[0v3 (token 0v3) [%providers (scag 8 names) |]]])
::
::  A question under another mark is ignored.
::
++  test-a-fact-on-the-catalog-feed-under-another-mark-is-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  =/  =question:v1:sm  [0v1 (token 0v1) ~nec [%providers 'dm/~nec']]
  ;<  caz=(list card)  bind:m
    (do-agent /steward/models/catalog [~zod %steward] [%fact %noun !>(question)])
  ;<  ~  bind:m  (ex-equal !>((replies caz)) !>(`(list reply:v1:sm)`~))
  (ex-equal !>((reads caz)) !>(`(list [wire catalog-request:h])`~))
::
::  A question whose id has a read out is dropped: nothing goes to the head
::  or to Steward, and the first read is still answered.
::
++  test-a-second-question-with-a-read-out-is-dropped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  *  bind:m  (question 0v1 ~nec [%providers 'dm/~nec'])
  ;<  caz=(list card)  bind:m  (question 0v1 ~nec [%models 'openrouter' 'dm/~nec'])
  ;<  ~  bind:m  (ex-equal !>((reads caz)) !>(`(list [wire catalog-request:h])`~))
  ;<  ~  bind:m  (ex-equal !>((replies caz)) !>(`(list reply:v1:sm)`~))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien caz |=(=card ?=([%pass [%steward %models %read *] *] card))))
    !>(|)
  ;<  caz=(list card)  bind:m  (head-answers 0v1 [%& %providers ~['openrouter'] |])
  %+  ex-equal  !>((replies caz))
  !>(`(list reply:v1:sm)`~[[0v1 (token 0v1) [%providers ~['openrouter'] |]]])
::
::  A hand upgraded from a build without the catalog loads with the models
::  feed up and no catalog feed. Its boot tells Steward the owner, and the
::  catalog feed is watched on that acknowledgement, before any heartbeat.
::
++  test-an-upgraded-hand-watches-the-catalog-feed-at-boot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now ~2026.10.1..00.00.10))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    %=  b  wex
      %-  ~(gas by wex.b)
      :~  [[/head ~zod %harness] [& /hand-events]]
          [[/activity ~zod %activity] [& /v6]]
          [[/steward/models/feed ~zod %steward] [& /v1/models/harness]]
      ==
    ==
  ;<  ~  bind:m  (set-scry-gate (modeled & pinned live-sessions))
  ;<  *  bind:m  (do-load adapter `!>((conversing `~nec)))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((owners caz)) !>(~[~nec]))
  ;<  ~  bind:m  (ex-equal !>((catalog-feed caz)) !>([0 0]))
  ;<  caz=(list card)  bind:m  (configured ~nec)
  ;<  ~  bind:m  (ex-equal !>((catalog-feed caz)) !>([1 0]))
  (ex-equal !>((feed caz)) !>([0 0]))
::
::  An id read again under a new token, while its first read is out, is a
::  read of its own: both reach the head as separate requests, and each
::  answer is replied with its own read's token.
::
++  test-one-id-under-two-tokens-is-two-reads-each-answered-with-its-token
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [a=@uv b=@uv]  [0vaaa 0vbbb]
  ;<  *  bind:m  (up pinned live-sessions)
  ;<  first=(list card)  bind:m  (asked 0v1 a ~nec [%models 'openrouter' 'dm/~nec'])
  ;<  second=(list card)  bind:m
    (asked 0v1 b ~nec [%models 'openrouter' (address:p room-thread)])
  ;<  ~  bind:m
    %+  ex-equal  !>((reads (weld first second)))
    !>  ^-  (list [wire catalog-request:h])
        :~  [(read-of 0v1 a) [(scot %uv a) `'nec-dm' [%models 'openrouter']]]
            [(read-of 0v1 b) [(scot %uv b) `'room-thread' [%models 'openrouter']]]
        ==
  =/  listing
    |=  id=@t
    ^-  model-catalog:h
    [%models 'openrouter' ~[[id '' ~]] | |]
  ;<  caz=(list card)  bind:m
    (do-agent (read-of 0v1 a) [~zod %harness] [%fact %noun !>(`(each model-catalog:h @t)`[%& (listing 'for-a')])])
  ;<  ~  bind:m
    %+  ex-equal  !>((replies caz))
    !>(`(list reply:v1:sm)`~[[0v1 a [%models 'openrouter' ~[['for-a' '' ~]] | |]]])
  ;<  caz=(list card)  bind:m
    (do-agent (read-of 0v1 b) [~zod %harness] [%fact %noun !>(`(each model-catalog:h @t)`[%& (listing 'for-b')])])
  %+  ex-equal  !>((replies caz))
  !>(`(list reply:v1:sm)`~[[0v1 b [%models 'openrouter' ~[['for-b' '' ~]] | |]]])
--
