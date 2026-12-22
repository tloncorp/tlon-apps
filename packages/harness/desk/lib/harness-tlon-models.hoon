::  The bot's models as Steward's models module carries them to the owner:
::  the default, and the model pinned in each Tlon conversation the hand
::  has, keyed by its address, within the module's v1 limits.
/-  h=harness, t=harness-tlon, sm=steward-models
/+  p=harness-tlon-policy
|%
::  v1's limits, as Steward checks them on a projection
::
++  cap  256
++  valid-choice
  |=  =model-choice:h
  ^-  ?
  ?&  (gte (met 3 provider.model-choice) 1)
      (lte (met 3 provider.model-choice) 64)
      (gte (met 3 model.model-choice) 1)
      (lte (met 3 model.model-choice) 256)
  ==
++  valid-address
  |=  address=@t
  ^-  ?
  &((gte (met 3 address) 1) (lte (met 3 address) 512))
::  +project: the entry, or ~ when the default is outside the limits
::
::    A conversation is listed when its session is pinned. One outside the
::    limits is left out; then, over the cap, the owner's DM is kept first,
::    other DMs next, then channels and notebooks, then threads, each in
::    address order. So an entry lists the owner's DM whenever it is pinned
::    to a model Steward can carry, and one that leaves anything out is
::    partial.
::
++  project
  |=  [owner=@p pins=model-pins:h identities=(map destination:t @t)]
  ^-  (unit models:v1:sm)
  ?.  (valid-choice default.pins)  ~
  =/  pinned=(list [rank=@ud address=@t choice=model-choice:h])
    %+  murn  ~(tap by identities)
    |=  [to=destination:t sid=@t]
    ^-  (unit [@ud @t model-choice:h])
    =/  choice  (~(get by pins.pins) sid)
    ?~  choice  ~
    `[(rank owner to) (address:p to) u.choice]
  =/  kept
    %+  scag  cap
    %+  sort
      %+  skim  pinned
      |=  [* address=@t choice=model-choice:h]
      &((valid-address address) (valid-choice choice))
    |=  [a=[rank=@ud address=@t *] b=[rank=@ud address=@t *]]
    ?.  =(rank.a rank.b)  (lth rank.a rank.b)
    (aor address.a address.b)
  :^  ~  default.pins
    %-  ~(gas by *(map @t choice:v1:sm))
    (turn kept |=([* address=@t choice=model-choice:h] [address choice]))
  (lth (lent kept) (lent pinned))
::
++  rank
  |=  [owner=@p to=destination:t]
  ^-  @ud
  ?:  =(to [%dm owner ~])  0
  ?-  -.to
    %dm       ?~(parent.to 1 3)
    %channel  ?~(parent.to 2 3)
    %notes    2
  ==
--
