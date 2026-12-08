::  Role changes grant access, not subscriptions. Reconcile only our own role
::  notifications, using the native group's live read policy and joined state.
/-  a=activity-ver, g=groups-ver, ng=groups, dv=channels-ver
/+  paths=harness-tlon-paths
|%
++  target
  |=  [our=@p enabled=? event=incoming-event:v8:a]
  ^-  (unit flag:g)
  ?.  enabled  ~
  ?.  ?=(%group-role -.event)  ~
  ?.  =(our ship.event)  ~
  `group.event
++  ready
  |=  [active=(set nest:g) channels=v-channels:v10:dv]
  ^-  (set nest:g)
  %-  silt
  %+  skim  ~(tap in active)
  |=  nest=nest:g
  ?.  ?=(?(%chat %diary %heap) p.nest)  &
  (loaded nest channels)
++  loaded
  |=  [=nest:g channels=v-channels:v10:dv]
  ^-  ?
  ::  Native Groups can mark a channel active before its first checkpoint
  ::  arrives. A denied initial subscription can leave such a local stub.
  ?.  ?=(?(%chat %diary %heap) p.nest)  |
  =/  channel  (~(get by channels) nest)
  ?~  channel  |
  load.net.u.channel
++  missing
  |=  [our=@p group=group:v9:g can-read=$-([@p nest:g] ?)]
  ^-  (list nest:g)
  ::  A directory entry without our seat is not a joined group. In particular,
  ::  public readability alone must not subscribe us to an unrelated group.
  ?~  seat=(~(get by seats.group) our)  ~
  ?:  =(0 joined.u.seat)  ~
  %+  skim  ~(tap in ~(key by channels.group))
  |=  nest=nest:g
  &(!(~(has in active-channels.group) nest) (can-read our nest))
::  +alone: whether .who and our ship hold the only seats of a group, given
::  its .seats. A seat's join time is not asked: Groups leaves it unset for
::  the host and for members an admin added. A ship invited when the group
::  was made holds a seat before it accepts, and counts.
::
++  alone
  |=  [our=@p who=@p seats=(set ship)]
  ^-  ?
  &(!=(our who) =(seats (silt ~[our who])))
++  io
  |_  bowl=bowl:gall
  +*  read-path  ~(. paths [our now]:bowl)
  ::  +alone-with: +alone for the seats of our copy of the group .flag. A
  ::  read of a group we do not hold crashes the event, so Groups is asked
  ::  for it first.
  ::
  ++  alone-with
    |=  [flag=flag:g who=@p]
    ^-  ?
    ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)  |
    ?.  .^(? %gu (group-exists:read-path flag))  |
    (alone our.bowl who .^((set ship) %gx (group-seats:read-path flag)))
  ++  join
    |=  [flag=flag:g nest=nest:g]
    ^-  card:agent:gall
    =/  wire  /channel-join/[p.nest]/(scot %p p.q.nest)/[q.q.nest]
    ?:  ?=(?(%chat %diary %heap) p.nest)
      :*  %pass  wire  %agent  [our.bowl %channels]  %poke  %channel-action-2
          !>(`a-channels:v10:dv`[%channel nest %join flag])
      ==
    ::  Native group-linked apps (including Notes) own their subscriptions.
    [%pass wire %agent [our.bowl p.nest] %poke %group-channel-join !>(`channel-join:ng`[nest flag])]
  ++  reconcile
    |=  flag=flag:g
    ^-  (list card:agent:gall)
    ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)  ~
    =/  =groups:v9:g
      .^(groups:v9:g %gx /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/noun)
    =/  group  (~(get by groups) flag)
    ?~  group  ~
    ::  Use Groups' own policy, including bans and admin roles. Do not infer
    ::  authority from the roles carried in a potentially replayed notification.
    =/  can-read=$-([@p nest:g] ?)
      .^  $-([@p nest:g] ?)  %gx
        (group-can-read:read-path flag)
      ==
    =/  channels=v-channels:v10:dv
      ?.  .^(? %gu /(scot %p our.bowl)/channels/(scot %da now.bowl)/$)  ~
      .^(v-channels:v10:dv %gx v-channels:read-path)
    =.  active-channels.u.group  (ready active-channels.u.group channels)
    (turn (missing our.bowl u.group can-read) |=(nest=nest:g (join flag nest)))
  --
--
