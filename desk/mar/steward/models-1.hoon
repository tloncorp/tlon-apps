::  %steward-models-1: every ship's models entry, returned by the models
::  scry
::
/-  m=steward-models
/+  mj=steward-models-json
|_  entries=(map ship models:v1:m)
++  grad  %noun
++  grow
  |%
  ++  noun  entries
  ++  json  (entries:enjs:mj entries)
  --
++  grab
  |%
  ++  noun  (map ship models:v1:m)
  --
--
