::  %steward-commands-answer-1: the values a bot offers for one argument
::  of a command, or why there are none, on a completion read
::
/-  c=steward-commands
|_  =answer:v1:c
++  grad  %noun
++  grow
  |%
  ++  noun  answer
  ++  json
    ?-  -.answer
      %values  (frond:enjs:format 'values' values.answer)
      %error   (frond:enjs:format 'error' s+reason.answer)
    ==
  --
++  grab
  |%
  ++  noun  answer:v1:c
  --
--
