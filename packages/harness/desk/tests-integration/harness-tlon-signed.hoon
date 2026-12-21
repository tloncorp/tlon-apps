::  Native copies of ~nec's owner posts on ~lux's channel. The host
::  assigns .id independently of the sender's timestamp.
/-  a=activity-ver, dv=channels-ver
/+  proof=channel-proof
|%
++  cic  (pit:nu:cric:crypto 8 ~nec %b ~)
++  post
  |=  [id=@da at=@da story=story:v10:dv]
  ^-  [@da (may:v10:dv post:v10:dv)]
  =/  row  *post:v10:dv
  =.  row  row(id id, author ~nec, sent at, content story)
  =/  msg  (with-blob:proof [%post +.+.row] '[]')
  =/  data  (payload:proof ~nec 1 0 at [%chat ~lux %test] ~ msg)
  =/  sig  (sigh:as:cic data)
  [id %& row(blob `(append:proof '[]' at sig))]
++  jael
  |=  =path
  ^-  (unit vase)
  ?+  path  ~
    [%j @ %lyfe @ %'~nec' ~]     `!>((some 1))
    [%j @ %ryft @ %'~nec' ~]     `!>((some 0))
    [%j @ %puby @ %'~nec' @ ~]   `!>((some [1 pub:ex:cic]))
  ==
++  answer
  |=  [stream=stream:v10:a =path]
  ^-  (unit vase)
  ?.  ?=([%gx @ %channels @ %v5 %chat %'~lux' %test %posts %older *] path)
    (jael path)
  =/  page=paged-posts:v10:dv
    :_  [~ ~ 0 0]
    %+  gas:on-posts:v10:dv  ~
    %+  murn  (tap:on-stream:v10:a stream)
    |=  [at=@da [event=incoming-event:v10:a ? ?]]
    ?.  ?=(%post -.event)  ~
    ?.  =(channel.event [%chat ~lux %test])  ~
    ?.  =(~nec p.id.key.event)  ~
    `(post time.key.event at content.event)
  `!>(page)
--
