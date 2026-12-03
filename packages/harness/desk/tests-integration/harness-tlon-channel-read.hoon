::  The native state that decides whether a ship may read a channel: whether
::  %groups and %channels run, which channels the bot holds, and the group
::  each held channel names in its permissions. A suite asks +answer before
::  its broader matches, which would answer these paths with another noun.
::
::    +answer is ~ for a path it does not own, [~ ~] for one it leaves
::    unanswered, so that the read blocks the test, and [~ ~ vase] otherwise.
::    A channel's existence is one answer at every protocol version, and a
::    read that depends on a missing agent or channel is left unanswered.
::
/-  d=channels-ver, g=groups-ver
|%
+$  native
  $:  groups=?
      channels=?
      held=(map nest:g flag:g)
  ==
::  Both agents running and .nest held, governed by .flag.
::
++  holding
  |=  [=nest:g =flag:g]
  ^-  native
  [& & (my ~[[nest flag]])]
++  answer
  |=  [=native =path]
  ^-  (unit (unit vase))
  ?:  ?=([%gu @ %groups @ %$ ~] path)  ``!>(groups.native)
  ?:  ?=([%gu @ %channels @ %$ ~] path)  ``!>(channels.native)
  ?:  ?=([%gu @ %channels @ @ @ @ @ ~] path)
    =/  nest  (parse i.t.t.t.t.t.path i.t.t.t.t.t.t.path i.t.t.t.t.t.t.t.path)
    ?~  nest  ~
    ?.  channels.native  [~ ~]
    ``!>((~(has by held.native) u.nest))
  ?:  ?=([%gx @ %channels @ @ @ @ %perm %channel-perm ~] path)
    =/  nest  (parse i.t.t.t.t.path i.t.t.t.t.t.path i.t.t.t.t.t.t.path)
    ?~  nest  ~
    ?.  channels.native  [~ ~]
    =/  flag  (~(get by held.native) u.nest)
    ?~  flag  [~ ~]
    ``!>(`perm:v9:d`[~ u.flag])
  ~
++  parse
  |=  [kind=@ta ship=@ta name=@ta]
  ^-  (unit nest:g)
  ?.  ?=(?(%chat %diary %heap) kind)  ~
  =/  host  (slaw %p ship)
  ?~  host  ~
  `[kind u.host name]
--
