::  The bot's models as Steward's models module carries them to the owner:
::  the default, and the model pinned in each Tlon conversation the hand
::  has, keyed by its address, within the module's v1 limits; and the
::  answers to the owner's reads of what the bot can be switched to.
/-  h=harness, t=harness-tlon, sm=steward-models
/+  p=harness-tlon-policy, command=harness-command, utf=harness-text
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
::  +answer: the head's answer to a catalog read, within v1's limits.
::
::    A refusal's text is cut to the message limit. A model whose id /model
::    would not take is left out, and so is a price either of whose strings
::    is empty or over 32 bytes; a name is cut to 128 bytes. Over 1,024
::    models the listing keeps the first, in the head's order, and is
::    partial.
::
++  answer
  |=  result=(each model-catalog:h @t)
  ^-  catalog:v1:sm
  ?:  ?=(%| -.result)  [%error %refused (clip-plain:utf p.result 1.024)]
  =/  got  p.result
  ?-  -.got
      %providers
    =/  names  (skim providers.got |=(name=@t (sized name 1 64)))
    [%providers (scag 8 names) zdr.got]
  ::
      %models
    =/  entries=(list entry:v1:sm)
      %+  murn  models.got
      |=  =catalog-entry:h
      ^-  (unit entry:v1:sm)
      ?.  (selectable:command id.catalog-entry)  ~
      =/  price  price.catalog-entry
      =?  price  ?&  ?=(^ price)
                     !&((sized prompt.u.price 1 32) (sized completion.u.price 1 32))
                 ==
        ~
      `[id.catalog-entry (clip-plain:utf name.catalog-entry 128) price]
    =/  over  (gth (lent entries) 1.024)
    [%models provider.got (scag 1.024 entries) |(partial.got over) zdr.got]
  ==
++  sized
  |=  [text=@t least=@ud most=@ud]
  ^-  ?
  &((gte (met 3 text) least) (lte (met 3 text) most))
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
