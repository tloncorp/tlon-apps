::  The owner picks a live enrollment, never a send-as address. Jobs stay
::  inside one room head, bound to its admission and original thread.
/-  wr=harness-rooms, t=harness-tlon, cr=harness-cron, h=harness, hh=harness-hand
/+  social=harness-tlon-policy, j=harness-provider-wire
|%
++  action
  |=  op=@t
  ^-  ?
  ?=(?(%schedule %reschedule %pause %resume %cancel %clear %retry) op)
++  target
  |=  [seat=seat:wr parent=(unit @da)]
  ^-  [sid=@t addr=@t]
  =/  to=destination:t  [%channel ch.seat parent]
  [(session-id:social `@ud``@`token.seat to) (address:social to)]
++  route
  |=  [seat=seat:wr sid=@t address=@t]
  ^-  (unit route:wr)
  =/  parts  (rush (cat 3 '/' address) stap)
  ?.  ?=([~ @ @ @ ?(~ [@ ~])] parts)  ~
  =/  parent=(unit @da)
    ?~  t.t.t.u.parts  ~
    (slaw %da i.t.t.t.u.parts)
  ?.  =([sid address] (target seat parent))  ~
  ?:  &(?=(^ parent) (lte u.parent since.seat))  ~
  `[parent 0]
++  job-route
  |=  [seat=seat:wr job=schedule:cr owner=@p]
  ^-  (unit route:wr)
  ?.  ?&  =('workspace' hand.job)
          =(actor.job (scot %p owner))
          =(sid.job binding.job)
          =(owner ship.ch.seat)
          =(owner -.group.seat)
      ==
    ~
  (route seat sid.job destination.job)
++  scope
  |=  [seat=seat:wr parent=(unit @da)]
  ^-  json
  =/  info
    %-  pairs:enjs:format
    :~  ['id' %s (address:social [%channel ch.seat ~])]
        ['since' %s (scot %da since.seat)]
    ==
  ?~  parent  info
  (put:j info 'threadId' [%s (scot %ud u.parent)])
::  Parse a canonical settings payload. Missing, malformed and stale
::  destinations cannot be interpreted as an instruction to DM the owner.
++  parse
  |=  [seat=seat:wr value=json]
  ^-  (unit @da)
  =/  parent=(unit @da)
    ?~  (get:j value 'threadId')  ~
    `(slav %ud (str:j value 'threadId'))
  ?>  =(value (scope seat parent))
  ?>  ?~(parent & (gth u.parent since.seat))
  parent
::  An owner-created public task can carry only the inline read-only
::  calculation and clock grants. It can neither create nor delegate work.
++  ceiling
  |=  flags=(list tool-grant:h)
  ^+  flags
  (skim flags |=(g=tool-grant:h ?=(?(%virtual %v-time %v-calc) g)))
::  +without-history: keep receipts and scheduled deliveries after revocation
::
::  previously observed ids still prevent replay. a delayed /coord/emit
::  must find both the route and the claim.
::
++  without-history
  |=  [runs=(set @t) hands=state:hh lane=lane:wr]
  ^-  [state:hh lane:wr]
  =/  keep
    |=  id=@uv
    ?~  obs=(~(get by observations.hands) id)  |
    (~(has in runs) binding.u.obs)
  =.  observations.hands
    %-  ~(run by observations.hands)
    |=  obs=observation:hh
    ?:  (~(has in runs) binding.obs)  obs
    obs(text '')
  =.  outbox.hands
    %-  my
    (skim ~(tap by outbox.hands) |=([id=@uv val=publication:hh] (keep id)))
  =.  controls.hands
    %-  my
    (skim ~(tap by controls.hands) |=([id=@uv val=control:hh] (keep id)))
  =.  routes.lane
    %-  my
    (skim ~(tap by routes.lane) |=([id=@uv val=route:wr] (keep id)))
  =.  awaiting.lane
    %-  my
    (skim ~(tap by awaiting.lane) |=([at=@da val=confirmation:wr] (keep effect.val)))
  [hands lane]
--
