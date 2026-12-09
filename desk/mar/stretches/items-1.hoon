::  stretches-items-1: items from a group's feed, each with when it was filed
::
/-  st=stretches
/+  sj=stretches-json
|_  =filed:v1:st
++  grad  %noun
++  grow
  |%
  ++  noun  filed
  ++  json  (items:enjs:sj filed)
  --
++  grab
  |%
  ++  noun  filed:v1:st
  --
--
