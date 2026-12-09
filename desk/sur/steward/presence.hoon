::  Private diagnostics for one continuous computing status in a conversation.
::
|%
+$  origin  ?(%harness %transport %host %client)
+$  observation  [source=origin step=@tas at=@da detail=json]
+$  event  [bot=@p episode=@t runs=(list @t) observation]
+$  sample  [id=@uv bytes=@ud display=? data=observation]
+$  episode
  $:  received=@da
      runs=(list @t)
      trimmed=@ud
      display-trimmed=@ud
      events=(list sample)
  ==
+$  episodes  (map @t episode)
+$  state  (map @p episodes)
++  v1  .
--
