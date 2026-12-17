/-  cv=channels-ver
/+  j=channel-json, venter
|_  act=[=request-id:venter =a-channels:v10:cv]
++  grad  %noun
++  grow
  |%
  ++  noun  act
  --
++  grab
  |%
  ++  noun  ,[=request-id:venter =a-channels:v10:cv]
  ++  json
    |=  jon=^json
    ^-  [=request-id:venter =a-channels:v10:cv]
    %.  jon
    %-  ot:dejs:format
    :~  ['requestId' (se:dejs:format %uv)]
        ['action' a-channels:v10:dejs:j]
    ==
  --
--
