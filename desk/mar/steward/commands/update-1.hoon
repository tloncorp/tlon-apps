::  %steward-commands-update-1: a change to one ship's command list, on
::  the commands feed and the local lists path
::
/-  c=steward-commands
/+  cj=steward-commands-json
|_  =update:v1:c
++  grad  %noun
++  grow
  |%
  ++  noun  update
  ++  json  (update:enjs:cj update)
  --
++  grab
  |%
  ++  noun  update:v1:c
  --
--
