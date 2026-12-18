::  %steward-commands-1: every ship's command list, returned by the
::  commands scry
::
::    json is an object keyed by @p, each value that ship's list in its
::    own order; a command with no hint leaves the field out
::
/-  c=steward-commands
/+  cj=steward-commands-json
|_  lists=(map ship commands:v1:c)
++  grad  %noun
++  grow
  |%
  ++  noun  lists
  ++  json  (lists:enjs:cj lists)
  --
++  grab
  |%
  ++  noun  (map ship commands:v1:c)
  --
--
