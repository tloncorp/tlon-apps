::  Exercise the hand against local %buckets and Iris responses only.
/-  ad=harness-adapter, b=buckets, t=harness-tlon, g=groups-ver
/+  *test-agent
/=  adapter  /app/harness-tlon
|%
++  boot
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now ~2026.10.1))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load adapter `!>(*state-13:t))
  (pure:m ~)
::
++  link-request
  ^-  tool-request:ad
  ['sid' 0 'call' 'tlon' '{"action":"create_invite_link","group":"~zod/test"}']
++  link-scries
  |=  url=@t
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness @ %tool-call *] path)
    `!>(`(unit tool-authority:ad)``[call:link-request ~])
  ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)
    `!>(`groups:v9:g`(my ~[[[~zod %test] *group:v9:g]]))
  ?:  ?=([%gu @ %reel @ %$ ~] path)  `!>(&)
  ?:  ?=([%gx @ %reel @ %v1 %id-url *] path)  `!>(`json`[%s url])
  `!>(|)
++  test-invite-waits-for-a-token-without-repeating-the-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  key  (sham link-request)
  =/  ack  /tlon-tool/(scot %uv key)
  =/  timer  /invite-read/(scot %uv key)
  ;<  ~  bind:m  boot
  ;<  ~  bind:m  (set-scry-gate (link-scries ''))
  ;<  start=(list card)  bind:m  (do-poke %harness-tool !>(link-request))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien start |=(c=card ?=([%pass * %agent [@ %reel] %poke %reel-describe *] c))))
    !>(&)
  ;<  wait=(list card)  bind:m  (do-agent ack [~zod %reel] [%poke-ack ~])
  =/  wake=card  [%pass timer %arvo %b %wait ~2026.10.1..00.00.01]
  ;<  ~  bind:m  (ex-equal !>(wait) !>(~[wake]))
  ;<  ~  bind:m  (set-scry-gate (link-scries 'https://invite.tlon.io/0v1'))
  ;<  enable=(list card)  bind:m  (do-arvo timer [%behn %wake ~])
  =/  poke=card  [%pass ack %agent [~zod %grouper] %poke %grouper-enable !>(`cord`%test)]
  ;<  ~  bind:m  (ex-equal !>(enable) !>(~[poke]))
  ;<  *  bind:m  (do-agent ack [~zod %grouper] [%poke-ack ~])
  ;<  =vase  bind:m  get-save
  =/  state  !<(state-13:t vase)
  =/  result  (~(got by tool-receipts.state) key)
  =/  ready  ?=(^ (find "https://invite.tlon.io/0v1" (trip body.result)))
  (ex-equal !>([stage.result ready]) !>([%done &]))
::
++  request
  ^-  tool-request:ad
  :*  'sid'  0  'call'  'tlon'
      '{"action":"upload_to_bucket","url":"https://example.org/file","bucket":"~nec/files","name":"file.txt"}'
  ==
++  id  (sham request)
++  wire  /bucket-upload/(scot %uv id)
++  fact
  |=  [rid=@uv body=response-body:b]
  (do-agent wire [~zod %buckets] [%fact %buckets-req-response-1 !>(`req-response:b`[rid body])])
++  test-bucket-upload-waits-for-correlated-confirmation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  boot
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness @ %tool-call *] path)
      `!>(`(unit tool-authority:ad)``[call:request ~])
    ?:  ?=([%gu @ %buckets *] path)  `!>(&)
    ?:  ?=([%gx @ %buckets *] path)
      `!>(`response:b`[%snapshot [~nec %files] *bucket-state:b])
    `!>(|)
  ;<  *  bind:m  (do-poke %harness-tool !>(request))
  ;<  watch=(list card)  bind:m
    %+  do-arvo  /media/(scot %uv id)/fetch
    [%iris %http-response %finished [200 ~] `['text/plain' [1 'a']]]
  =/  subscription=card  [%pass wire %agent [~zod %buckets] %watch /v1/requests]
  ;<  ~  bind:m  (ex-equal !>((lien watch |=(c=card =(subscription c)))) !>(&))
  ;<  start=(list card)  bind:m  (do-agent wire [~zod %buckets] [%watch-ack ~])
  =/  begin  (sham [id %begin-upload])
  =/  =command:b  [begin %bucket [~nec %files] %begin-upload ~ 'file.txt' 'text/plain' 1 ~]
  =/  poke=card  [%pass wire %agent [~zod %buckets] %poke %buckets-action-1 !>(command)]
  ;<  ~  bind:m  (ex-equal !>((lien start |=(c=card =(poke c)))) !>(&))
  =/  grant=response-body:b
    [%upload 0v9 42 'https://storage.googleapis.com/bucket/entry?sig=abc' ~ ~2026.10.2]
  ;<  other=(list card)  bind:m  (fact 0v2 grant)
  ;<  pending=(list card)  bind:m  (fact begin [%pending ~])
  ;<  ~  bind:m  (ex-equal !>([other pending]) !>([~ ~]))
  ;<  put=(list card)  bind:m  (fact begin grant)
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien put |=(c=card ?=([%pass * %arvo %i %request [%'PUT' *] *] c))))
    !>(&)
  ;<  duplicate=(list card)  bind:m  (fact begin grant)
  ;<  ~  bind:m  (ex-equal !>(duplicate) !>(~))
  ;<  finish=(list card)  bind:m
    (do-arvo /media/(scot %uv id)/bucket-put [%iris %http-response %finished [200 ~] ~])
  =/  rid  (sham [id %finish-upload])
  =.  command  [rid %bucket [~nec %files] %finish-upload 0v9]
  =.  poke  [%pass wire %agent [~zod %buckets] %poke %buckets-action-1 !>(command)]
  ;<  ~  bind:m  (ex-equal !>((lien finish |=(c=card =(poke c)))) !>(&))
  ;<  *  bind:m  (fact rid [%ok ~])
  ;<  =vase  bind:m  get-save
  =/  state  !<(state-13:t vase)
  =/  receipt  (~(got by tool-receipts.state) id)
  (ex-equal !>([uploads.state stage.receipt body.receipt]) !>([~ %done '{"entry_id":"42"}']))
--
