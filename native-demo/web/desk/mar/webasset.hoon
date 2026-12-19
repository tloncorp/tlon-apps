::  Keep binary assets byte-for-byte, including trailing zero octets.
|_  bytes=octs
++  grow
  |%
  ++  mime  `^mime`[/application/octet-stream bytes]
  ++  noun  bytes
  --
++  grab
  |%
  ++  mime  |=([=mite data=octs] data)
  ++  noun  octs
  --
++  grad  %noun
--
