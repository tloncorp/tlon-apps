::  %steward-commands-1: every ship's command list, returned by the
::  commands scry
::
::    json is an object keyed by @p, each value that ship's list in its
::    own order; a command with no hint leaves the field out
::
/-  c=steward-commands
|_  lists=(map ship commands:v1:c)
++  grad  %noun
++  grow
  |%
  ++  noun  lists
  ++  json
    %-  pairs:enjs:format
    %+  turn  ~(tap by lists)
    |=  [=ship =commands:v1:c]
    :-  (scot %p ship)
    :-  %a
    %+  turn  commands
    |=  =command:v1:c
    %-  pairs:enjs:format
    =/  fields=(list [@t ^json])
      :~  ['name' s+name.command]
          ['description' s+description.command]
          ['ownerOnly' b+owner-only.command]
      ==
    ?:  =('' hint.command)  fields
    [['hint' s+hint.command] fields]
  --
++  grab
  |%
  ++  noun  (map ship commands:v1:c)
  --
--
