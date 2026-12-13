::  Destinations the HTTP tools take. Pure: the head says whether the ship
::  is fake, and a fake ship skips the destination checks so tests can reach
::  local fixture servers. The control-character check applies everywhere.
::
|%
+$  tool  ?(%curl %http-fetch)
++  refusal
  |=  =tool
  ^-  @t
  ?-    tool
      %curl
    'error: curl takes an https:// URL whose host is a DNS name; IP addresses, local or reserved names, and credentials in the URL are not accepted'
  ::
      %http-fetch
    'error: http_fetch takes an https:// URL, or http:// on port 80, whose host is a DNS name; IP addresses, local or reserved names, and credentials in the URL are not accepted'
  ==
++  control-refusal  'error: the URL\'s path or query holds a control character'
++  redirect-refusal  'error: curl does not follow redirects; request the Location URL yourself'
++  header-refusal
  'error: curl does not send the Metadata-Flavor or X-Google-Metadata-Request header'
::  +check: the error a call of .tool with .url completes with, if any
::
++  check
  |=  [=tool fake=? url=@t]
  ^-  (unit @t)
  =/  parsed  (de-purl:html url)
  ?.  |(fake (named tool url parsed))  `(refusal tool)
  ?~  parsed  ~
  ?:  (control u.parsed)  `control-refusal
  ::  The parse drops a decoded zero byte, so look for its escape instead.
  ?^  (find "%00" (trip url))  `control-refusal
  ~
::  +named: .url names a DNS host by a scheme and port .tool takes
::
::    The parse keeps the host's labels with the top-level label first. The
::    authority as written must equal the one the parse writes back.
::
++  named
  |=  [=tool url=@t parsed=(unit purl:eyre)]
  ^-  ?
  ?~  parsed  |
  =*  hart  p.u.parsed
  ?.  ?=(%& -.r.hart)  |
  =/  labels=(list @t)  p.r.hart
  ?.  (gte (lent labels) 2)  |
  ?.  (levy labels dns-label)  |
  ?~  labels  |
  ?.  ?|  (levy (trip i.labels) |=(c=@t &((gte c 'a') (lte c 'z'))))
          =('xn--' (end [3 4] i.labels))
      ==
    |
  ?:  (reserved i.labels)  |
  ?.  ?-  tool
        %curl  p.hart
        %http-fetch  |(p.hart =(~ q.hart) =(`80 q.hart))
      ==
    |
  =/  written=tape  (authority url)
  ?:  (lien written |=(c=@t =(c '@')))  |
  =/  sent=tape  (head:en-purl:html hart)
  =/  start  (find "://" sent)
  ?~  start  |
  =((cass written) (slag (add 3 u.start) sent))
++  reserved
  |=  label=@t
  ^-  ?
  ?=(?(%local %localhost %internal %lan %home %arpa %svc) label)
++  dns-label
  |=  label=@t
  ^-  ?
  ?:  |(=('' label) (gth (met 3 label) 63))  |
  %+  levy  (trip label)
  |=  c=@t
  ?|  &((gte c 'a') (lte c 'z'))
      &((gte c '0') (lte c '9'))
      =(c '-')
  ==
::  +authority: the text between :// and the first /, ? or #
::
++  authority
  |=  url=@t
  ^-  tape
  =/  chars=tape  (trip url)
  =/  start  (find "://" chars)
  ?~  start  ~
  =/  rest=tape  (slag (add 3 u.start) chars)
  |-  ^-  tape
  ?~  rest  ~
  ?:  ?=(?(%'/' %'?' %'#') i.rest)  ~
  [i.rest $(rest t.rest)]
::  +control: a decoded path segment, extension, query key or query value
::  holds a byte below 0x20 or 0x7f
::
++  control
  |=  =purl:eyre
  ^-  ?
  =/  parts=(list @t)
    ;:  weld
      `(list @t)`q.q.purl
      `(list @t)`?~(p.q.purl ~ ~[u.p.q.purl])
      `(list @t)`(zing (turn r.purl |=([key=@t value=@t] `(list @t)`~[key value])))
    ==
  %+  lien  parts
  |=  part=@t
  (lien (rip 3 part) |=(c=@ |((lth c 32) =(c 127))))
::  +refused-header: curl does not send a header by this name
::
++  refused-header
  |=  key=@t
  ^-  ?
  =/  name=@t  (crip (cass (trip key)))
  |(=('metadata-flavor' name) =('x-google-metadata-request' name))
--
