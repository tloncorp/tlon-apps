::  Authorization changes rotate routes without discarding conversation
::  history. Detaching a conversation gives subsequent input a fresh identity.
/-  t=harness-tlon, h=harness, a=activity-ver, c=channels, hh=harness-hand
/+  p=harness-tlon-policy, ht=harness-tools
|%
::
::  Never evict a live receipt to admit another turn. A receipt stays
::  live through the last instant at which the signature is fresh.
++  accept-proof
  |=  [now=@da cutoff=@da saved=(map @uv @da) id=@uv at=@da]
  ^-  (unit (map @uv @da))
  =/  expires  (add at ~m10)
  ?.  &((gth at cutoff) (lte at (add now ~m1)) (gte expires now))  ~
  =.  saved
    %-  my
    %+  skim  ~(tap by saved)
    |=([key=@uv until=@da] (gte until now))
  ?:  |((~(has by saved) id) (gte ~(wyt by saved) 4.096))  ~
  `(~(put by saved) id expires)
::
++  detach-routes
  |=  [saved=state-14:t hands=state:hh]
  ^-  state-14:t
  ::  Disabled bindings cannot authorize new input. Keep send receipts, but
  ::  start a fresh conversation so late results cannot enter its new history.
  =/  detached
    %-  silt
    %+  murn  ~(tap by routes.saved)
    |=  [sid=@t route=route:t]
    =/  binding  (~(get by bindings.hands) binding.route)
    ?:(&(?=(^ binding) !enabled.u.binding) `sid ~)
  ?:  =(~ detached)  saved
  =.  epoch.saved  +(epoch.saved)
  =.  identities.saved
    %+  roll  ~(tap by identities.saved)
    |=  [[to=destination:t sid=@t] identities=(map destination:t @t)]
    =/  replacement
      ?.  (~(has in detached) sid)  sid
      (cat 3 (session-id:p epoch.saved to) '-stable')
    (~(put by identities) to replacement)
  =.  routes.saved
    %-  my
    %+  skip  ~(tap by routes.saved)
    |=  [sid=@t route=route:t]
    (~(has in detached) sid)
  =.  lanes.saved
    %-  my
    %+  skip  ~(tap by lanes.saved)
    |=  [sid=@t lane=lane:t]
    (~(has in detached) sid)
  =.  jobs.saved
    %-  my
    %+  skip  ~(tap by jobs.saved)
    |=  [id=@uv job=job:t]
    (~(has in detached) sid.job)
  saved
+$  authority
  $%  [%denied ~]
      [%owner ~]
      [%trusted tools=(set tool-grant:h)]
  ==
::
++  actor
  |=  event=incoming-event:v8:a
  ^-  (unit @p)
  ?+  -.event  ~
    %dm-post  `p.id.key.event
    %dm-reply  `p.id.key.event
    %post  `p.id.key.event
    %reply  `p.id.key.event
    %group-join  `ship.event
    %group-kick  `ship.event
    %group-role  `ship.event
    %group-ask  `ship.event
    %group-invite  `ship.event
    %contact  `who.event
    %dm-invite  ?:(?=(%ship -.whom.event) `p.whom.event ~)
  ==
::
++  authority-for
  |=  [policy=policy:t actor=@p]
  ^-  authority
  ?:  =(`actor owner.policy)  [%owner ~]
  =/  tools  (~(get by trusted.policy) actor)
  ?~  tools  ?:((~(has in allowed.policy) actor) [%trusted (silt ~[%web])] [%denied ~])
  ::  Grants only the owner can use don't count here; +actor-changed
  ::  counts their removal.
  [%trusted (silt (guest-tools:ht u.tools))]
::
++  actor-changed
  |=  [before=policy:t after=policy:t actor=@p]
  ^-  ?
  ?|  !=(enabled.before enabled.after)
      !=((authority-for before actor) (authority-for after actor))
      (owner-only-revoked before after actor)
  ==
::  $owners: the bot, and who owns the ship before and after a policy change
::
::    Together they decide where the owner is heard without a mention.
::
+$  owners  [our=@p before=$-(@p ?) after=$-(@p ?)]
::  +place-changed: whether admission decides differently for an actor in a place
::
::    A grant beside access the actor already has there, as the owner, a
::    sibling moon's owner, a ship-wide grant or an open channel's reader,
::    changes nothing.
::
++  place-changed
  |=  [before=policy:t after=policy:t =owners actor=@p =place:t]
  ^-  ?
  =/  to=destination:t  ?~(place [%dm actor ~] [%channel u.place ~])
  =/  was  (before.owners actor)
  =/  is  (after.owners actor)
  ::  Grant order alone is not a change.
  ?!  .=  [was (bind (destination-grants:p our.owners before actor to ~ before.owners) silt)]
  [is (bind (destination-grants:p our.owners after actor to ~ after.owners) silt)]
::  +place-keys: every actor and place a policy grants per place
::
++  place-keys
  |=  policy=policy:t
  ^-  (set [@p place:t])
  =/  dms=(list [@p place:t])
    (turn ~(tap in dm-grants.policy) |=(who=@p [who ~]))
  =/  channels=(list [@p place:t])
    %-  zing
    %+  turn  ~(tap by channel-grants.policy)
    |=  [nest=nest:c ships=(set @p)]
    (turn ~(tap in ships) |=(who=@p [who `nest]))
  (silt (weld dms channels))
::  Adding an owner-only tool for another ship changes nothing it can do, but
::  removing one is a change, so the owner can stop work that holds it.
++  owner-only-revoked
  |=  [before=policy:t after=policy:t actor=@p]
  ^-  ?
  ?:  =(`actor owner.before)  |
  =/  kept  (fall (~(get by trusted.after) actor) ~)
  %+  lien  (fall (~(get by trusted.before) actor) ~)
  |=  grant=tool-grant:h
  &((owner-only-tool:ht grant) !(lien kept |=(held=tool-grant:h =(held grant))))
::
++  cutoffs
  |=  $:  before=policy:t
          new=policy:t
          known=(map destination:t @t)
          speakers=(set @p)
          prior=(map @p @da)
          now=@da
      ==
  ^-  (map @p @da)
  ::  Keep unchanged cutoffs. Removed actors without conversations need no
  ::  tombstone: granting them again establishes a fresh cutoff. This bounds
  ::  the map by DM partners, pending speakers and the two policy snapshots,
  ::  per-place grants included.
  =/  placed=(list @p)
    %+  turn  ~(tap in (~(uni in (place-keys before)) (place-keys new)))
    |=([who=@p *] who)
  =/  actors=(set @p)
    %-  silt
    ;:  weld
        placed
        %+  murn  ~(tap by known)
        |=  [to=destination:t sid=@t]
        ?.(?=(%dm -.to) ~ `who.to)
        ~(tap in speakers)
        ~(tap in ~(key by trusted.before))
        ~(tap in ~(key by trusted.new))
        ~(tap in allowed.before)
        ~(tap in allowed.new)
        ?~(owner.before ~ ~[u.owner.before])
        ?~(owner.new ~ ~[u.owner.new])
    ==
  %+  roll  ~(tap in actors)
  |=  [actor=@p cutoffs=(map @p @da)]
  =/  cutoff=(unit @da)
    ?:  (actor-changed before new actor)  `now
    (~(get by prior) actor)
  ?~  cutoff  cutoffs
  (~(put by cutoffs) actor u.cutoff)
::
::  +place-cutoffs: a per-place grant change moves only that place's cutoff
::
::    Keys outside both snapshots are dropped: granting that place again
::    establishes a fresh cutoff, and a ship-wide change moves its own.
::
++  place-cutoffs
  |=  $:  before=policy:t
          new=policy:t
          =owners
          prior=(map [@p place:t] @da)
          now=@da
      ==
  ^-  (map [@p place:t] @da)
  %+  roll  ~(tap in (~(uni in (place-keys before)) (place-keys new)))
  |=  [[actor=@p =place:t] cutoffs=(map [@p place:t] @da)]
  =/  cutoff=(unit @da)
    ?:  (place-changed before new owners actor place)  `now
    (~(get by prior) [actor place])
  ?~  cutoff  cutoffs
  (~(put by cutoffs) [actor place] u.cutoff)
::
++  channel-cutoffs
  |=  [=owners before=policy:t after=policy:t prior=(map nest:c @da) now=@da]
  ^-  (map nest:c @da)
  ::  Removed overrides and owner-listen choices retain a cutoff until a
  ::  default or switch change covers it.
  =?  prior
      ?|  !=(response.before response.after)
          !=(owner-listen.before owner-listen.after)
      ==
    ~
  =/  nests
    %-  ~(uni in ~(key by prior))
    %-  ~(uni in (~(uni in ~(key by channels.before)) ~(key by channels.after)))
    (~(uni in ~(key by heard.before)) ~(key by heard.after))
  %+  roll  ~(tap in nests)
  |=  [nest=nest:c cutoffs=(map nest:c @da)]
  =/  cutoff=(unit @da)
    ?:  (channel-changed owners before after nest)  `now
    (~(get by prior) nest)
  ?~  cutoff  cutoffs
  (~(put by cutoffs) nest u.cutoff)
::
::  A DM belongs to its partner. A channel is shared, so no one speaker's
::  change resets it; only the channel's rule, whether the owner is heard
::  there unmentioned, or the adapter itself does.
::
++  affected
  |=  [=owners before=policy:t after=policy:t lane=lane:t]
  ^-  ?
  ?-  -.to.lane
    %dm  (actor-changed before after who.to.lane)
    %notes  |(!=(enabled.before enabled.after) !=(owner.before owner.after))
  ::
      %channel
    ?|  !=(enabled.before enabled.after)
        (channel-changed owners before after nest.to.lane)
    ==
  ==
::  A channel changes when its effective rule does, or when whether the
::  owner is heard there unmentioned does: the switch, the owner's choice
::  for the channel, or, without one, whether the bot or an owner hosts it.
::  A channel answering %all admits the owner by its rule either way. An
::  %off channel answers the owner's mention as +owner-answered says, so a
::  change of that is a change too.
::
++  channel-changed
  |=  [=owners before=policy:t after=policy:t nest=nest:c]
  ^-  ?
  =/  rule  (channel-rule:p after nest)
  ?:  !=((channel-rule:p before nest) rule)  &
  ?:  ?&  =(%off response.rule)
          ?!  .=  (owner-answered:p our.owners before nest before.owners)
          (owner-answered:p our.owners after nest after.owners)
      ==
    &
  ?&  !=(%all response.rule)
      ?!  .=  (owner-channel:p our.owners before nest before.owners)
      (owner-channel:p our.owners after nest after.owners)
  ==
::
++  identity
  |=  to=destination:t
  ^-  @t
  (cat 3 (session-id:p 0 to) '-stable')
::
++  binding
  |=  [sid=@t generation=@ud]
  ^-  @t
  (cat 3 'tlon-binding-' (scot %uv (sham [sid generation])))
::
++  posted-at
  |=  event=incoming-event:v8:a
  ^-  @da
  ?+  -.event  `@da`0
    %dm-post  time.key.event
    %dm-reply  time.key.event
    %post  time.key.event
    %reply  time.key.event
  ==
--
