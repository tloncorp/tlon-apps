::  Tlon addressing and pointer metadata around the shared run projection.
/-  t=harness-tlon, hh=harness-hand
/+  report=harness-run-report, policy=harness-tlon-policy
|%
++  payload
  |=  [base=json to=destination:t observation=observation:hh now=@da]
  ^-  json
  ?>  ?=(%o -.base)
  =/  kind=@t  ?:(?=(%dm -.to) 'dm' 'channel')
  =/  conversation=@t
    ?-  -.to
      %dm  (scot %p who.to)
      %channel  (address:policy [%channel nest.to ~])
    ==
  =/  trigger  ?:(?=(%dm -.to) 'dm' 'unknown')
  =/  details
    %-  pairs:enjs:format
    :~  ['type' %s trigger]
        ['messageId' %s event.observation]
        ['authorShip' %s actor.observation]
        ['conversationId' %s conversation]
        ['conversationKind' %s kind]
        ['receivedAt' (stamp:report at.observation)]
        ['preview' %s (preview:report [%user text.observation])]
    ==
  =/  fields=(list [key=@t value=json])
    :~  ['chatType' `json`[%s kind]]
        ['runKind' `json`[%s 'conversation']]
        ['trigger' `json`[%s trigger]]
        ['triggerDetails' details]
        ['updatedAt' (stamp:report now)]
        ['outputs' (outputs base kind conversation)]
    ==
  =.  p.base
    |-  ^-  (map @t json)
        ?~  fields  p.base
        $(fields t.fields, p.base (~(put by p.base) key.i.fields value.i.fields))
  ::
  (pairs:enjs:format ~[['schemaVersion' %n '1'] ['lens' base]])
::  The delivered reply, identified as Messenger keys it: the bot ship and
::  the @ud of the send stamp, which the client resolves to the post.
::
++  outputs
  |=  [base=json kind=@t conversation=@t]
  ^-  json
  ?>  ?=(%o -.base)
  =/  delivery  (~(get by p.base) 'delivery')
  ?.  ?=([~ %o *] delivery)  [%a ~]
  ?.  =(`[%s 'delivered'] (~(get by p.u.delivery) 'status'))  [%a ~]
  =/  external  (~(get by p.u.delivery) 'messageId')
  ?.  ?=([~ %s *] external)  [%a ~]
  =/  sent  (sent-stamp p.u.external)
  ?~  sent  [%a ~]
  =/  reply  (~(get by p.base) 'reply')
  :-  %a
  :_  ~
  %-  pairs:enjs:format
  :~  ['messageId' %s (rap 3 (scot %p who.u.sent) '/' (scot %ud at.u.sent) ~)]
      ['conversationId' %s conversation]
      ['kind' %s kind]
      ['sentAt' (stamp:report at.u.sent)]
      ['preview' ?.(?=([~ %s *] reply) ~ [%s (preview:report [%assistant p.u.reply ~])])]
  ==
::
::  A sent reply's external value is ~ship/<@da send stamp>; an abandoned
::  one's is a marker that names no message.
::
++  sent-stamp
  |=  external=@t
  ^-  (unit [who=@p at=@da])
  =/  =tape  (trip external)
  =/  cut  (find "/" tape)
  ?~  cut  ~
  =/  who  (slaw %p (crip (scag u.cut tape)))
  =/  at  (slaw %da (crip (slag +(u.cut) tape)))
  ?.  &(?=(^ who) ?=(^ at))  ~
  `[u.who u.at]
::
++  pointer
  |=  [bot=@p id=@uv blob=(unit @t)]
  ^-  @t
  =/  entries=(list json)
    ?~  blob  ~
    =/  parsed  (de:json:html u.blob)
    ?.  ?=([~ %a *] parsed)  ~
    p.u.parsed
  =/  entry
    %-  pairs:enjs:format
    :~  ['type' %s 'tlon-context-lens']
        ['version' %n '1']
        ['lensId' %s (scot %uv id)]
        ['botShip' %s (scot %p bot)]
    ==
  (en:json:html [%a [entry entries]])
--
