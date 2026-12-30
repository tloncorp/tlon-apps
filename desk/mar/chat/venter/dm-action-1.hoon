/-  cv=chat-ver
/+  j=chat-json, venter
|_  act=[=request-id:venter =action:dm:v7:cv]
++  grad  %noun
++  grow
  |%
  ++  noun  act
  --
++  grab
  |%
  ++  noun  ,[=request-id:venter =action:dm:v7:cv]
  ++  json
    |=  jon=^json
    ^-  [=request-id:venter =action:dm:v7:cv]
    %.  jon
    %-  ot:dejs:format
    :~  ['requestId' (se:dejs:format %uv)]
        ['action' dm-action:v7:dejs:j]
    ==
  --
--
