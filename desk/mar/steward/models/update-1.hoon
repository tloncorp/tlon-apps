::  %steward-models-update-1: a change to one ship's models entry, on the
::  models feed and the local entries path
::
/-  m=steward-models
/+  mj=steward-models-json
|_  =update:v1:m
++  grad  %noun
++  grow
  |%
  ++  noun  update
  ++  json  (update:enjs:mj update)
  --
++  grab
  |%
  ++  noun  update:v1:m
  --
--
