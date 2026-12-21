::  Tlon addressing and pointer metadata around the shared run projection.
/-  t=harness-tlon, hh=harness-hand
/+  report=harness-run-report, policy=harness-tlon-policy, hd=harness-hand
|%
++  payload
  |=  [bot=@p base=json to=destination:t observation=observation:hh now=@da]
  ^-  json
  ?>  ?=(%o -.base)
  =/  kind=@t
    ?-  -.to
      %dm       'dm'
      %channel  'channel'
      %notes    'notebook'
    ==
  =/  conversation=@t
    ?-  -.to
      %dm       (scot %p who.to)
      %channel  (address:policy [%channel nest.to ~])
      %notes    (address:policy to)
    ==
  =/  owner-listen=?  (owner-listened:hd event.observation)
  =/  trigger
    ?:  ?=(%dm -.to)  'dm'
    ?:(owner-listen 'owner-listen' 'unknown')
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
        ['runKind' `json`[%s ?:(owner-listen 'owner_listen' 'conversation')]]
        ['trigger' `json`[%s trigger]]
        ['triggerDetails' details]
        ['updatedAt' (stamp:report now)]
        ['outputs' (outputs bot base kind conversation)]
    ==
  =.  p.base
    |-  ^-  (map @t json)
        ?~  fields  p.base
        $(fields t.fields, p.base (~(put by p.base) key.i.fields value.i.fields))
  ::
  (pairs:enjs:format ~[['schemaVersion' %n '1'] ['lens' base]])
::  The delivered reply, keyed as the client keys the bot's post: the bot
::  ship and the @ud of the post's id.
::
++  outputs
  |=  [bot=@p base=json kind=@t conversation=@t]
  ^-  json
  ?>  ?=(%o -.base)
  =/  delivery  (~(get by p.base) 'delivery')
  ?.  ?=([~ %o *] delivery)  [%a ~]
  ?.  =(`[%s 'delivered'] (~(get by p.u.delivery) 'status'))  [%a ~]
  =/  external  (~(get by p.u.delivery) 'messageId')
  ?.  ?=([~ %s *] external)  [%a ~]
  =/  id  (post-id p.u.external)
  ?~  id  [%a ~]
  =/  reply  (~(get by p.base) 'reply')
  :-  %a
  :_  ~
  %-  pairs:enjs:format
  :~  ['messageId' %s (rap 3 (scot %p bot) '/' (scot %ud u.id) ~)]
      ['conversationId' %s conversation]
      ['kind' %s kind]
      ['sentAt' (stamp:report u.id)]
      ['preview' ?.(?=([~ %s *] reply) ~ [%s (preview:report [%assistant p.u.reply ~])])]
  ==
::
::  A delivered external value ends in the post's id: a DM's acknowledged
::  ~bot/<send stamp>, or a channel's host-confirmed <address>/<host stamp>.
::
++  post-id
  |=  external=@t
  ^-  (unit @da)
  =/  backward  (flop (trip external))
  =/  cut  (find "/" backward)
  ?~  cut  ~
  (slaw %da (crip (flop (scag u.cut backward))))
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
