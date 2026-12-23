::  Audience containment for Tlon conversations, backed by each channel's
::  governing group (%channels perm.group) and native %groups read gate.
::  Pure noun logic: never scries or mutates state. Unknown, unverified,
::  public, or non-admin groups fail closed.
/-  g=groups-ver, c=channels, t=harness-tlon
|%
+$  surface
  $%  [%dm who=@p]
      [%channel =nest:g]
  ==
+$  scope
  $:  =groups:v11:g
      owner-of=$-(nest:g (unit flag:g))
      gate-of=$-(flag:g (unit $-([@p nest:g] ?)))
  ==
::
++  from-destination
  |=  to=destination:t
  ^-  surface
  ?-  -.to
    %dm       [%dm who.to]
    %channel  [%channel nest.to]
    %notes    [%channel [%notes flag.to]]
  ==
::  Resolve a channel to its verified governing group (from %channels
::  perm.group), requiring that group to exist and list the channel.
::
++  resolve-channel
  |=  [=scope =nest:g]
  ^-  (unit [=flag:g =group:v11:g =channel:v11:g])
  =/  flag=(unit flag:g)  (owner-of.scope nest)
  ?~  flag  ~
  =/  gr=(unit group:v11:g)  (~(get by groups.scope) u.flag)
  ?~  gr  ~
  =/  ch=(unit channel:v11:g)  (~(get by channels.u.gr) nest)
  ?~  ch  ~
  `[u.flag u.gr u.ch]
::
++  is-banned
  |=  [who=@p =group:v11:g]
  ^-  ?
  ?|  (~(has in ships.banned.admissions.group) who)
      (~(has in ranks.banned.admissions.group) (clan:title who))
  ==
::
++  is-admin
  |=  [who=@p =flag:g =group:v11:g]
  ^-  ?
  ?:  =(who p.flag)  &
  =/  seat  (~(get by seats.group) who)
  ?~  seat  |
  !=(~ (~(int in roles.u.seat) admins.group))
::  Local %groups read check for seated members, mirroring +go-can-read
::  (bans checked before host/admin/roles).
::
++  can-read
  |=  [who=@p =flag:g =group:v11:g =channel:v11:g]
  ^-  ?
  ?:  (is-banned who group)  |
  ?:  (is-admin who flag group)  &
  =/  seat  (~(get by seats.group) who)
  ?~  seat  |
  ?:  =(~ readers.channel)  &
  !=(~ (~(int in roles.u.seat) readers.channel))
::  Source-side read check: the channel's own host always reads it
::  (channel-utils +can-read); everyone else is checked by the governing
::  group's native /channels/can-read gate.
::
++  source-can-read
  |=  [gate=(unit $-([@p nest:g] ?)) who=@p =nest:g]
  ^-  ?
  ?:  =(who p.q.nest)  &
  ?~  gate  |
  (u.gate who nest)
::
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
  |=  [our=@p =flag:g =group:v11:g =nest:g =channel:v11:g]
  ^-  (unit (set @p))
  ?:  ?|  =(%public privacy.admissions.group)
          !(is-admin our flag group)
          (has-open-token group)
      ==
    ~
  =/  ships=(set @p)  ~
  ::  The channel's own host always reads it without needing a group seat.
  =?  ships  !=(p.q.nest our)  (~(put in ships) p.q.nest)
  ::  Group host unless banned.
  =?  ships  &(!=(p.flag our) !(is-banned p.flag group))  (~(put in ships) p.flag)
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
::  (reader <= source). Unknown, unverified, or public groups fail closed.
::
++  audience-contains
  |=  [our=@p =scope reader=surface source=surface]
  ^-  ?
  ?:  =(reader source)  &
  ::  Fast path for two channels in the same verified non-public group with
  ::  the same channel host: compare role sets directly so pending/invited
  ::  group members don't block sibling sharing.
  ?:  &(?=(%channel -.reader) ?=(%channel -.source))
    =/  rf  (resolve-channel scope nest.reader)
    =/  sf  (resolve-channel scope nest.source)
    ?~  rf  |
    ?~  sf  |
    ?:  &(=(flag.u.rf flag.u.sf) =(p.q.nest.reader p.q.nest.source))
      ?:  =(%public privacy.admissions.group.u.rf)  |
      ?:  =(~ readers.channel.u.sf)  &
      &(!=(~ readers.channel.u.rf) =(~ (~(dif in readers.channel.u.rf) readers.channel.u.sf)))
    (subset-check our scope reader source)
  (subset-check our scope reader source)
::
++  subset-check
  |=  [our=@p =scope reader=surface source=surface]
  ^-  ?
  =/  upper=(unit (set @p))
    ?-  -.reader
      %dm  `(silt ?:(=(who.reader our) ~ ~[who.reader]))
    ::
        %channel
      =/  rf  (resolve-channel scope nest.reader)
      ?~  rf  ~
      (channel-readers-upper our flag.u.rf group.u.rf nest.reader channel.u.rf)
    ==
  ?~  upper  |
  ?-  -.source
      %dm
    %+  levy  ~(tap in u.upper)
    |=(who=@p =(who who.source))
  ::
      %channel
    =/  sf  (resolve-channel scope nest.source)
    ?~  sf  |
    =/  gate  (gate-of.scope flag.u.sf)
    %+  levy  ~(tap in u.upper)
    |=(who=@p (source-can-read gate who nest.source))
  ==
::  Share a group's native gate only within this traversal. A channel may be
::  listed in a different group from its verified owner. Always use the
::  owner's gate, and still apply it to each individual reader and channel.
::
++  group-scope
  |=  [sc=scope outer=flag:g]
  ^-  scope
  =/  gate  (gate-of.sc outer)
  =/  lookup
    |=  queried=flag:g
    ^-  (unit $-([@p nest:g] ?))
    ?:  =(queried outer)  gate
    (gate-of.sc queried)
  sc(gate-of lookup)
::  All channels whose audience contains .reader's audience.
::
++  visible-channels
  |=  [our=@p =scope reader=surface]
  ^-  (set [@t @p @t])
  %+  roll  ~(tap by groups.scope)
  |=  [[=flag:g =group:v11:g] acc=(set [@t @p @t])]
  ::  A DM reader always reaches +subset-check, and a single channel saves nothing.
  =?  scope  &(?=(%dm -.reader) (gth ~(wyt by channels.group) 1))
    (group-scope scope flag)
  %+  roll  ~(tap by channels.group)
  |=  [[=nest:g =channel:v11:g] inner=_acc]
  ?.  (audience-contains our scope reader [%channel nest])  inner
  (~(put in inner) [p.nest p.q.nest q.q.nest])
--
