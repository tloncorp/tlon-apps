::  bucket_file_url asks this ship's %buckets for a read token on its request
::  path, then storage for a link. %buckets and storage are answered by the
::  fixture's scries, facts and HTTP responses.
/-  t=harness-tlon, ad=harness-adapter, h=harness, hh=harness-hand, b=buckets
/+  *test-agent
/=  adapter  /app/harness-tlon
|%
++  args  '{"action":"bucket_file_url","bucket":"~zod/files","entry_id":"2"}'
++  call
  |=  args=@t
  ^-  tool-call:h
  ['call-1' 'tlon' args]
++  call-id
  |=  args=@t
  ^-  @uv
  (sham `tool-request:ad`['sid' 0 (call args)])
++  read-wire  /tlon-bucket-read/(scot %uv (call-id args))
++  grant-wire  /tlon-bucket-grant/(scot %uv (call-id args))
++  leave  `card`[%pass read-wire %agent [~zod %buckets] %leave ~]
++  files
  ^-  response:b
  =/  =file:b  ['application/pdf' 2.048 ~ 'report-key' %ready]
  =/  =entry:b  [2 ~ 'report.pdf' ~nec ~2026.9.1 ~nec ~2026.9.2 [%file file]]
  [%snapshot [~zod %files] %*(. *bucket-state:b entries (my ~[[2 entry]]))]
::  +scries: .args an authorized call or, without .live, one no longer
::  authorized; .synced whether this ship has the bucket's snapshot yet
::
++  scries
  |=  [args=@t live=? synced=?]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness @ %tool-call *] path)
    ?.  live  `!>(`(unit tool-authority:ad)`~)
    `!>(`(unit tool-authority:ad)``[(call args) ~])
  ?:  ?=([%gx @ %buckets @ %v1 %buckets %noun ~] path)
    ?.  synced  `!>(`(list summary:b)`~)
    `!>(`(list summary:b)`~[%*(. *summary:b flag [~zod %files])])
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ @ @ %$ ~] path)  `!>(&)
  ?:  ?=([%gu @ %buckets @ %joined %'~zod' %files ~] path)  `!>(&)
  ?:  ?=([%gx @ %buckets @ %v1 %buckets %'~zod' %files %noun ~] path)  `!>(files)
  ?:  ?=([%gx @ %buckets @ %v1 %broker %base %json ~] path)
    `!>(`json`s+'https://storage.example/v2/buckets')
  ?:  ?=([%gx @ %steward @ %v1 %automation %tasks @ ~] path)  `!>(~)
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
  ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
  ?:  (lien path |=(part=@ta =(%hand-index part)))  `!>(*index:hh)
  ?:  (lien path |=(part=@ta =(%activity part)))  `!>(~)
  ~
::  +ask: the hand, loaded with an owner, runs an authorized tlon call with
::  .args, and returns its cards
::
++  ask  |=(args=@t (ask-on & args))
++  ask-on
  |=  [synced=? args=@t]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  saved=state-13:t  *state-13:t
  =.  saved
    %=  saved  owner-initialized  1  policy  [& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~]
      watching  &  activity-through  ~2026.10.1
    ==
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now ~2026.10.1..00.00.10))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(wex (~(gas by wex.b) ~[[[/head ~zod %harness] [& /hand-events]]]))
  ;<  ~  bind:m  (set-scry-gate (scries args & synced))
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  (do-poke %harness-tool !>(`tool-request:ad`['sid' 0 (call args)]))
::  +asked: +ask for .args, with %buckets' acks, and the request ID it sent
::
++  asked
  =/  m  (mare ,@uv)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (ask args)
  =/  pokes  (skim caz |=(=card ?=([%pass * %agent [@ %buckets] %poke %buckets-action-1 *] card)))
  ?>  ?=([* ~] pokes)
  =/  poke  i.pokes
  ?>  ?=([%pass * %agent [@ %buckets] %poke %buckets-action-1 *] poke)
  =/  [* * * * * * data=vase]  poke
  =/  =command:b  !<(command:b data)
  ;<  *  bind:m  (do-agent read-wire [~zod %buckets] [%watch-ack ~])
  ;<  *  bind:m  (do-agent read-wire [~zod %buckets] [%poke-ack ~])
  (pure:m request-id.command)
++  answer
  |=  [rid=@uv body=response-body:b]
  %^  do-agent  read-wire  [~zod %buckets]
  [%fact %buckets-req-response-1 !>(`req-response:b`[rid body])]
++  token  `response-body:b`[%token 'secret-token' ~2026.10.1..01.00.00]
++  storage
  |=  [code=@ud body=@t]
  %+  do-arvo  grant-wire
  [%iris %http-response %finished [code ~] `['application/json' (as-octs:mimes:html body)]]
::  The tool results among the cards.
::
++  bodies
  |=  cards=(list card)
  ^-  (list @t)
  %+  murn  cards
  |=  =card
  ?.  ?=([%give %fact [[%tools *] ~] %noun *] card)  ~
  `;;(@t q.q.cage.p.card)
++  requests
  |=  cards=(list card)
  ^-  (list request:http)
  %+  murn  cards
  |=  =card
  ?.  ?=([%pass * %arvo %i %request *] card)  ~
  =/  [* * * * * r=request:http *]  card
  `r
::
++  test-the-token-watch-goes-to-buckets-ahead-of-its-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (ask args)
  =/  sent  (skim caz |=(=card ?=([%pass [%tlon-bucket-read *] *] card)))
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(2))
  ;<  ~  bind:m
    %+  ex-equal  !>((snag 0 sent))
    !>(`card`[%pass read-wire %agent [~zod %buckets] %watch /v1/requests])
  =/  poke  (snag 1 sent)
  ?>  ?=([%pass * %agent [@ %buckets] %poke %buckets-action-1 *] poke)
  =/  [* * * * * * data=vase]  poke
  ;<  ~  bind:m
    %+  ex-equal  !>(act:!<(command:b data))
    !>(`a-buckets:b`[%bucket [~zod %files] %issue-bucket-read ~])
  (ex-equal !>((bodies caz)) !>(`(list @t)`~))
::
++  test-one-storage-request-follows-this-calls-token-and-answers-the-link
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  rid=@uv  bind:m  asked
  ::  another request's answer, and this one's %pending, are not the answer
  ;<  other=(list card)  bind:m  (answer +(rid) token)
  ;<  pending=(list card)  bind:m  (answer rid [%pending ~])
  ;<  ~  bind:m  (ex-equal !>((weld other pending)) !>(`(list card)`~))
  ;<  caz=(list card)  bind:m  (answer rid token)
  ;<  ~  bind:m  (ex-equal !>((bodies caz)) !>(`(list @t)`~))
  ;<  ~  bind:m
    %+  ex-equal  !>((turn (requests caz) |=(r=request:http [method url header-list]:r)))
    !>  :~  :+  %'POST'  'https://storage.example/v2/buckets/objects/report-key/read-grant'
            ~[['Authorization' 'Bearer secret-token'] ['Content-Type' 'application/json']]
        ==
  ;<  caz=(list card)  bind:m
    (storage 200 '{"readUrl":"https://storage.example/o?sig=1","expiresAt":"2026-10-01T00:10:00Z"}')
  ;<  ~  bind:m  (ex-equal !>((skim caz |=(=card =(card leave)))) !>(~[leave]))
  =/  result  (bodies caz)
  ?>  ?=([@ ~] result)
  =/  got  (need (de:json:html i.result))
  ?>  ?=(%o -.got)
  ;<  ~  bind:m
    (ex-equal !>((~(got by p.got) 'url')) !>(`json`s+'https://storage.example/o?sig=1'))
  (ex-equal !>(?=(^ (find "secret-token" (trip i.result)))) !>(|))
::
++  test-a-refused-token-or-read-fails-and-leaves
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  rid=@uv  bind:m  asked
  ;<  refused=(list card)  bind:m
    (answer rid [%error %not-authorized 'not authorized for this bucket'])
  ;<  rid=@uv  bind:m  asked
  ;<  *  bind:m  (answer rid token)
  ;<  denied=(list card)  bind:m  (storage 403 '{"message":"secret-token"}')
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~[refused denied] |=(c=(list card) (skim c |=(=card =(card leave))))))
    !>(~[~[leave] ~[leave]])
  %+  ex-equal  !>((turn ~[refused denied] bodies))
  !>  ^-  (list (list @t))
  :~  ~['failed: no read token for this bucket: not authorized for this bucket. Nothing was read.']
      ~['failed: storage refused this ship\'s read token (HTTP 403); this ship may not read this bucket. Nothing was read.']
  ==
::
++  test-no-link-within-a-minute-fails-and-stops-waiting
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  rid=@uv  bind:m  asked
  ;<  *  bind:m  (answer rid token)
  ;<  ~  bind:m  (wait ~m1)
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim caz |=(=card |(=(card leave) ?=([%pass * %arvo %i %cancel-request ~] card)))))
    !>(`(list card)`~[[%pass grant-wire %arvo %i %cancel-request ~] leave])
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'failed: no read link came within a minute; this ship or the bucket\'s host may be slow or offline. Nothing was read.'
  ==
::
++  test-a-bucket-not-yet-synced-is-an-error-not-a-crash
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (ask-on | args)
  ;<  ~  bind:m
    (ex-equal !>((skim caz |=(=card ?=([%pass * %agent [@ %buckets] *] card)))) !>(`(list card)`~))
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'error: this bucket has not finished syncing to this ship yet; try again shortly'
  ==
::
++  revoked
  'failed: this call is no longer authorized, so the read stopped. Nothing was read.'
::
++  test-a-call-cancelled-before-its-token-asks-storage-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  rid=@uv  bind:m  asked
  ;<  ~  bind:m  (set-scry-gate (scries args | &))
  ;<  caz=(list card)  bind:m  (answer rid token)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list request:http)`~))
  ;<  ~  bind:m  (ex-equal !>((skim caz |=(=card =(card leave)))) !>(~[leave]))
  (ex-equal !>((bodies caz)) !>(`(list @t)`~[revoked]))
::
++  test-a-call-cancelled-while-storage-answers-stops-waiting
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  rid=@uv  bind:m  asked
  ;<  *  bind:m  (answer rid token)
  ;<  ~  bind:m  (set-scry-gate (scries args | &))
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim caz |=(=card |(=(card leave) ?=([%pass * %arvo %i %cancel-request ~] card)))))
    !>(`(list card)`~[[%pass grant-wire %arvo %i %cancel-request ~] leave])
  (ex-equal !>((bodies caz)) !>(`(list @t)`~[revoked]))
::
++  test-the-owners-account-is-not-offered
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  owner  '{"action":"bucket_file_url","bucket":"~zod/files","entry_id":"2","account":"owner"}'
  ;<  caz=(list card)  bind:m  (ask owner)
  ;<  ~  bind:m
    (ex-equal !>((skim caz |=(=card ?=([%pass * %agent [@ %buckets] *] card)))) !>(`(list card)`~))
  %+  ex-equal  !>((bodies caz))
  !>  ^-  (list @t)
  :~  'error: account=owner works only with mark_read, mute, unmute, set_notification_level, create_group, delete_group, create_channel, create_notebook and create_bucket'
  ==
--
