/-  gv=groups-ver
/+  j=groups-json, venter
|_  act=[=request-id:venter =a-groups:v11:gv]
++  grad  %noun
++  grow
  |%
  ++  noun  act
  --
++  grab
  |%
  ++  noun  ,[=request-id:venter =a-groups:v11:gv]
  ++  json
    |=  jon=^json
    ^-  [=request-id:venter =a-groups:v11:gv]
    %.  jon
    %-  ot:dejs:format
    :~  ['requestId' (se:dejs:format %uv)]
        ['action' a-groups:v11:dejs:j]
    ==
  --
--
