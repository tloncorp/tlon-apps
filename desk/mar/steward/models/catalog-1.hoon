::  %steward-models-catalog-1: the answer to one model catalog read,
::  given bot → owner on the inquiry path and owner → client on the
::  local read path
::
/-  m=steward-models
/+  mj=steward-models-json
|_  =catalog:v1:m
++  grad  %noun
++  grow
  |%
  ++  noun  catalog
  ++  json  (catalog:enjs:mj catalog)
  --
++  grab
  |%
  ++  noun  catalog:v1:m
  --
--
