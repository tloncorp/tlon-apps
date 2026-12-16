::  Full adapter, synthetic scries only. A turn in a workspace channel is told
::  the workspace's rules when it holds the tool they speak of.
::  -test /=harness=/tests-integration/harness-tlon-project
/-  t=harness-tlon, h=harness, hh=harness-hand, gv=groups-ver, a=activity-ver
/+  *test-agent, ht=harness-tools
/=  adapter  /app/harness-tlon
|%
++  now  ~2026.10.1..00.00.10
++  nest  ^-  nest:gv  [%chat ~nec %general]
++  fixture
  |=  tools=(list tool-grant:h)
  ^-  state-14:t
  =/  s=state-14:t  *state-14:t
  %=  s
    owner-initialized  1
    policy             [& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~]
    watching           &
    activity-through   ~2026.10.1
    lanes              (my ~[['sid' [[%channel [%chat ~nec %general] ~] 0 tools]]])
    routes             (my ~[['sid' ['binding' %ready]]])
  ==
++  group
  |=  blob=(unit @t)
  ^-  groups:v11:gv
  =/  group  *group:v11:gv
  =.  channels.group  (my ~[[nest *channel:v11:gv]])
  %-  my
  :~  [[~nec %kitchen] group(blob blob, seats (my ~[[~zod [~ ~2026.9.9]]]))]
  ==
++  config  `'{"version":2,"mainChat":"chat/~nec/general"}'
::  .groups is what Groups serves; ~ is a Groups from before the blob, whose
::  read would crash the event.
++  context
  |=  [tools=(list tool-grant:h) groups=(unit groups:v11:gv)]
  =/  m  (mare ,(unit @t))
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gd @ %groups @ %$ ~] path)  `!>(%groups)
    ?:  ?=([%cu @ %groups @ %mar %groups-3 %hoon ~] path)  `!>(?=(^ groups))
    ?:  ?=([%gx @ %groups @ %v3 %groups %noun ~] path)
      ?~(groups ~ `!>(u.groups))
    ?:  ?=([%gu @ %groups @ %$ ~] path)  `!>(&)
    ?:  ?=([%gu @ ?(%channels %contacts %steward) @ %$ ~] path)  `!>(|)
    ?:  =(%$ (rear path))  `!>(&)
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
    ?:  ?=([%gx @ %activity @ %v6 %all %noun ~] path)  `!>(*stream:v10:a)
    ?:  ?=([%gx @ %harness @ %defaults %json ~] path)  `!>(`json`[%o ~])
    ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(*state:hh)
    ?:  ?=([%gx @ %harness @ %hand-index %noun ~] path)  `!>(*index:hh)
    ?:  ?=([%gx @ %harness @ %cron-session @ %noun ~] path)  `!>(~)
    ?:  ?=([%gx @ %harness @ %sessions %json ~] path)  `!>(`json`[%a ~])
    ~
  ;<  *  bind:m  (do-load adapter `!>((fixture tools)))
  ;<  =cage  bind:m  (got-peek /x/context/sid/binding/(scot %p ~bus)/event)
  (pure:m !<((unit @t) q.cage))
++  test-a-workspace-turn-is-told-its-rules
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(unit @t)  bind:m  (context ~[%tlon] `(group config))
  (ex-equal !>(&) !>(&(?=(^ got) (find-sub:ht 'Workspace rules' u.got))))
++  test-a-workspace-without-a-config-is-told-them-too
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(unit @t)  bind:m  (context ~[%tlon] `(group ~))
  (ex-equal !>(&) !>(&(?=(^ got) (find-sub:ht 'Workspace rules' u.got))))
++  test-a-conversation-without-the-tool-is-told-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(unit @t)  bind:m  (context ~ `(group config))
  (ex-equal !>(got) !>(`(unit @t)`~))
++  test-a-groups-without-blobs-is-never-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(unit @t)  bind:m  (context ~[%tlon] ~)
  (ex-equal !>(got) !>(`(unit @t)`~))
--
