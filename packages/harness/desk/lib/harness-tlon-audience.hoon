::  Audience containment for Tlon conversations, mirroring %groups read rules.
::  Pure noun logic: never scries or mutates state. Unknown or public groups
::  fail closed so cross-conversation context and memory never widen reach.
/-  g=groups-ver, c=channels, t=harness-tlon
|%
+$  surface
  $%  [%dm who=@p]
      [%channel =nest:g]
  ==
::
++  from-destination
  |=  to=destination:t
  ^-  surface
  ?-  -.to
    %dm       [%dm who.to]
    %channel  [%channel nest.to]
  ==
::  Upcast /v2/groups (v9) when an older %groups desk lacks /v3/groups (v11).
::
++  from-v9
  |=  old=groups:v9:g
  ^-  groups:v11:g
  %-  ~(run by old)
  |=  gr=group:v9:g
  ^-  group:v11:g
  :*  meta.gr
      ~
      admissions.gr
      seats.gr
      roles.gr
      admins.gr
      channels.gr
      active-channels.gr
      sections.gr
      section-order.gr
      flagged-content.gr
  ==
::
++  find-group
  |=  [=groups:v11:g =nest:g]
  ^-  (unit [=flag:g =group:v11:g =channel:v11:g])
  =/  entries=(list [flag:g group:v11:g])  ~(tap by groups)
  =/  found=(unit [=flag:g =group:v11:g =channel:v11:g])  ~
  |-
  ?~  entries  found
  =/  [=flag:g =group:v11:g]  i.entries
  =/  ch  (~(get by channels.group) nest)
  ?~  ch  $(entries t.entries)
  ::  Reject ambiguous nest-to-group listings so a foreign group cannot shadow a real channel.
  ?^  found  ~
  $(entries t.entries, found `[flag group u.ch])
::
++  is-banned
  |=  [who=@p =group:v11:g]
  ^-  ?
  ?|  (~(has in ships.banned.admissions.group) who)
      (~(has in ranks.banned.admissions.group) (clan:title who))
  ==
++  is-admin
  |=  [who=@p =flag:g =group:v11:g]
  ^-  ?
  ?:  =(who p.flag)  &
  =/  seat  (~(get by seats.group) who)
  ?~  seat  |
  !=(~ (~(int in roles.u.seat) admins.group))
::  Whether a seated ship can currently read a channel (conservative lower bound).
::  Mirrors %groups +go-can-read: host and admin-role members bypass readers.
::
++  can-read
  |=  [who=@p =flag:g =group:v11:g =channel:v11:g]
  ^-  ?
  ?:  =(who p.flag)  &
  ?:  (is-banned who group)  |
  ?:  (is-admin who flag group)  &
  =/  seat  (~(get by seats.group) who)
  ?~  seat  |
  ?:  =(~ readers.channel)  &
  !=(~ (~(int in roles.u.seat) readers.channel))
++  has-open-token
  |=  =group:v11:g
  ^-  ?
  %+  lien  ~(val by tokens.admissions.group)
  |=  meta=token-meta:v11:g
  ?-  -.scheme.meta
    %forever   &
    %limited   (gth count.scheme.meta 0)
    %personal  |
  ==
::  Upper bound on non-bot ships that can read a channel.
::  Public groups, groups where this ship lacks host/admin visibility into
::  admissions (tokens/pending are censored by %groups), and groups with
::  reusable invite tokens are unbounded (~) and fail closed.
::
++  channel-readers-upper
  |=  [our=@p =flag:g =group:v11:g =channel:v11:g]
  ^-  (unit (set @p))
  ?:  ?|  =(%public privacy.admissions.group)
          !(is-admin our flag group)
          (has-open-token group)
      ==
    ~
  =/  ships=(set @p)  ~
  =?  ships  !=(p.flag our)  (~(put in ships) p.flag)
  ::  Every seated ship that can read this channel.
  =.  ships
    %+  roll  ~(tap by seats.group)
    |=  [[who=@p =seat:v11:g] acc=_ships]
    ?:  =(who our)  acc
    ?.  (can-read who flag group channel)  acc
    (~(put in acc) who)
  ::  Pending ships whose pending roles would grant read access (including admin roles).
  =.  ships
    %+  roll  ~(tap by pending.admissions.group)
    |=  [[who=@p roles=(set role-id:g)] acc=_ships]
    ?:  |(=(who our) (is-banned who group))  acc
    ?.  ?|  =(~ readers.channel)
            !=(~ (~(int in roles) admins.group))
            !=(~ (~(int in roles) readers.channel))
        ==
      acc
    (~(put in acc) who)
  ::  Invited ships and %personal token holders (conservative upper bound).
  =.  ships
    %+  roll  ~(tap by invited.admissions.group)
    |=  [[who=@p *] acc=_ships]
    ?:  |(=(who our) (is-banned who group))  acc
    (~(put in acc) who)
  =.  ships
    %+  roll  ~(val by tokens.admissions.group)
    |=  [meta=token-meta:v11:g acc=_ships]
    ?.  ?=(%personal -.scheme.meta)  acc
    =/  who=@p  ship.scheme.meta
    ?:  |(=(who our) (is-banned who group))  acc
    (~(put in acc) who)
  `ships
::  Whether every ship that can read .reader can already read .source
::  (reader <= source). Unknown or public groups fail closed.
::
++  audience-contains
  |=  [our=@p =groups:v11:g reader=surface source=surface]
  ^-  ?
  ?:  =(reader source)  &
  ::  Fast path for two channels in the same non-public group: compare role sets
  ::  directly so pending/invited group members don't block sibling sharing.
  ?:  &(?=(%channel -.reader) ?=(%channel -.source))
    =/  rf  (find-group groups nest.reader)
    =/  sf  (find-group groups nest.source)
    ?~  rf  |
    ?~  sf  |
    ?:  =(flag.u.rf flag.u.sf)
      ?:  =(%public privacy.admissions.group.u.rf)  |
      ?:  =(~ readers.channel.u.sf)  &
      &(!=(~ readers.channel.u.rf) =(~ (~(dif in readers.channel.u.rf) readers.channel.u.sf)))
    (subset-check our groups reader source)
  (subset-check our groups reader source)
::
++  subset-check
  |=  [our=@p =groups:v11:g reader=surface source=surface]
  ^-  ?
  =/  upper=(unit (set @p))
    ?-  -.reader
      %dm  `(silt ?:(=(who.reader our) ~ ~[who.reader]))
    ::
        %channel
      =/  rf  (find-group groups nest.reader)
      ?~  rf  ~
      (channel-readers-upper our flag.u.rf group.u.rf channel.u.rf)
    ==
  ?~  upper  |
  ?-  -.source
      %dm
    %+  levy  ~(tap in u.upper)
    |=(who=@p =(who who.source))
  ::
      %channel
    =/  sf  (find-group groups nest.source)
    ?~  sf  |
    %+  levy  ~(tap in u.upper)
    |=(who=@p (can-read who flag.u.sf group.u.sf channel.u.sf))
  ==
::  All channels whose audience contains .reader's audience.
::
++  visible-channels
  |=  [our=@p =groups:v11:g reader=surface]
  ^-  (set [@t @p @t])
  %+  roll  ~(tap by groups)
  |=  [[=flag:g =group:v11:g] acc=(set [@t @p @t])]
  %+  roll  ~(tap by channels.group)
  |=  [[=nest:g =channel:v11:g] inner=_acc]
  ?.  (audience-contains our groups reader [%channel nest])  inner
  (~(put in inner) [p.nest p.q.nest q.q.nest])
--
