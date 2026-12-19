::  The owner picks a live enrollment, never a send-as address. Jobs stay
::  inside one room head, bound to its admission and original thread.
/-  wr=harness-rooms, t=harness-tlon, cr=harness-cron, h=harness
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
--
