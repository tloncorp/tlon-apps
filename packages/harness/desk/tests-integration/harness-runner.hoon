::  Public transport exercises the full head without executing outbound cards.
/-  hv=harness-ver, *harness-store, r=harness-runner, h=harness, ac=acp
/+  *test-agent, j=harness-provider-wire, hl=harness, policy=harness-defaults,
    runner=harness-runner
/=  head  /app/harness
/=  seed  /tests/harness-runner
/=  guards  /tests/harness-failure
|%
++  t0  ~2026.10.1
++  saved
  ^-  current-state
  =/  s=current-state  *current-state
  s(runners issued:seed, local-mcp-seen 1)
::  Load from saved state. Every scry answers %.n, as the old sandbox did.
::
++  setup
  |=  initial=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(initial))
  (pure:m ~)
::  Several checks branch from one point: take the whole test state and
::  return to it afterwards.
::
++  snapshot
  =/  m  (mare state)
  ^-  form:m
  |=(s=state &+[s s])
++  restore
  |=  =state
  (jab-state |=(* state))
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
++  request
  |=  body=@t
  ^-  inbound-request:eyre
  :*  |  |  [%ipv4 .127.0.0.1]
      :*  %'POST'  '/harness/runners/laptop/events'
          ~[['authorization' (cat 3 'Bearer ' key:seed)] ['content-type' 'application/json']]
          `(as-octs:mimes:html body)
      ==
  ==
++  do-http
  |=  [id=@ta req=inbound-request:eyre]
  (do-poke %handle-http-request !>([id req]))
++  code
  |=  cards=(list card)
  ^-  @ud
  =/  headers
    %+  murn  cards
    |=  c=card
    ?.  ?=([%give %fact * %http-response-header *] c)  ~
    =/  [give=* fact=* paths=* mark=* data=vase]  c
    `!<(response-header:http data)
  status-code:(snag 0 headers)
++  test-transport-key-origin-tls-path-version-and-sequence
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~             bind:m  (setup saved)
  ;<  loaded=state  bind:m  snapshot
  =/  req  (request '{"version":1,"sequence":1,"type":"ack","through":0}')
  =/  cases=(list [inbound-request:eyre @ud])
    :~  [req 200]
        [req(header-list.request ~[['cookie' 'urbauth-~zod=not-a-key']]) 401]
        [req(header-list.request [['origin' 'null'] ['Origin' 'null'] header-list.request.req]) 403]
        [req(address [%ipv4 .10.0.0.1]) 403]
        [req(address [%ipv4 .10.0.0.1], secure &) 200]
        [req(url.request '/harness/runners/laptop/events?key=no') 404]
        [(request '{"version":2,"sequence":1,"type":"ack","through":0}') 400]
        [(request '{"version":1,"sequence":2,"type":"ack","through":0}') 409]
    ==
  (pose-cases loaded cases)
::  Each case is posed to the freshly loaded agent.
::
++  pose-cases
  |=  [loaded=state cases=(list [inbound-request:eyre @ud])]
  =/  m  (mare ,~)
  ^-  form:m
  ?~  cases  (pure:m ~)
  ;<  ~                bind:m  (restore loaded)
  ;<  caz=(list card)  bind:m  (do-http %fixture -.i.cases)
  ;<  ~                bind:m  (ex-equal !>((code caz)) !>(+.i.cases))
  (pose-cases loaded t.cases)
++  test-native-dispatch-reply-replay-and-cancel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(url 'connected://laptop', model '', tools ~[%web])
  =/  initial  saved
  =.  initial
    initial(defaults cfg, sessions (my ~[['channel' [~[[%config-replaced (pin:hl cfg)]] 0]]]))
  ;<  ~                bind:m  (setup initial)
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%send 'channel' 'Hello']))
  =/  submits
    %+  murn  sent
    |=  c=card
    ?.  ?=([%pass * %agent * %poke %harness-runner-request *] c)  ~
    =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  c
    `!<(request:r data)
  ;<  ~  bind:m  (ex-equal !>((lent submits)) !>(1))
  ?>  ?=(^ submits)
  =/  job  i.submits
  ;<  *  bind:m  (do-poke %harness-runner-request !>(job))
  ;<  queued=state      bind:m  snapshot
  ;<  queue-state=current-state  bind:m  get-state
  =/  envelope  (~(got by events:(~(got by registry.runners.queue-state) 'laptop')) 1)
  =/  event
    |=  [sequence=@ud type=@t]
    %-  pairs:enjs:format
    :~  ['version' %n '1']
        ['sequence' (numb:enjs:format sequence)]
        ['type' %s type]
        ['attemptId' %s attempt.job]
        ['conversationId' %s 'channel']
        ['turnId' %s (scot %ud req.job)]
    ==
  =/  claim  (request (en:json:html (event 1 'claim')))
  ;<  claimed=(list card)  bind:m  (do-http %fixture claim)
  ;<  after-claim=state    bind:m  snapshot
  ;<  again=(list card)    bind:m  (do-http %fixture claim)
  ::  Reply and replay, continuing after the repeated claim.
  =/  delta  (put:j (event 2 'delta') 'text' [%s 'Hello 🙂'])
  ;<  *                    bind:m  (do-http %fixture (request (en:json:html delta)))
  ;<  streaming=current-state    bind:m  get-state
  =/  complete
    %^  put:j
      (event 3 'complete')
      'response'
    %-  need
    %-  de:json:html
    '{"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"Hello back"}}]}'
  ;<  done=(list card)      bind:m  (do-http %fixture (request (en:json:html complete)))
  ;<  repeated=(list card)  bind:m  (do-http %fixture (request (en:json:html complete)))
  ;<  final=current-state         bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((str:j envelope 'type')) !>('prompt'))
  ;<  ~  bind:m  (ex-equal !>((code claimed)) !>(200))
  ;<  ~  bind:m  (ex-equal !>((code again)) !>(200))
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by streams.streaming) ['channel' req.job]))
    !>(`stream-progress`['Hello 🙂' 10])
  ;<  ~  bind:m  (ex-equal !>(~(wyt by streams.final)) !>(0))
  ;<  ~  bind:m  (ex-equal !>((code done)) !>(200))
  ;<  ~  bind:m  (ex-equal !>((code repeated)) !>(200))
  ;<  ~  bind:m
    %+  ex-equal
      !>((rear items:(play:hl log:(~(got by sessions.final) 'channel'))))
    !>(`item:h`[%assistant 'Hello back' ~])
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.runners.final)) !>(0))
  ::  Cancel a job parked on a tool call, from the first claim.
  =/  tool-complete
    %^  put:j
      (event 2 'complete')
      'response'
    %-  need
    %-  de:json:html
    '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"","tool_calls":[{"id":"fetch","type":"function","function":{"name":"http_fetch","arguments":"{\\"url\\":\\"https://example.test\\"}"}}]}}]}'
  ;<  ~                       bind:m  (restore after-claim)
  ;<  *                       bind:m  (do-http %fixture (request (en:json:html tool-complete)))
  ;<  parked-state=current-state    bind:m  get-state
  ;<  *                       bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'channel']))
  ;<  parked-stopped=current-state  bind:m  get-state
  ::  Cancel a queued job before any claim.
  ;<  ~                       bind:m  (restore queued)
  ;<  *                       bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'channel']))
  ;<  stopped-state=current-state   bind:m  get-state
  ::  Revoking the runner and reloading drops its jobs on the deferred wake,
  ::  after sibling hands on the desk have loaded.
  =/  revoked  (owner:runner runners.queue-state 'revoke' args:seed t0)
  ?>  ?=(%& -.revoked)
  ;<  *                       bind:m  (do-load head `!>(queue-state(runners db.p.revoked)))
  ;<  *                       bind:m  (do-arvo /runner-wake/(scot %da +(t0)) [%behn %wake ~])
  ;<  revoke-state=current-state    bind:m  get-state
  ;<  ~  bind:m
    (ex-equal !>(parked:(~(got by jobs.runners.parked-state) attempt.job)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.runners.parked-stopped)) !>(0))
  ;<  ~  bind:m
    %+  ex-equal
      !>((str:j (~(got by events:(~(got by registry.runners.parked-stopped) 'laptop')) 2) 'type'))
    !>('cancel')
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.runners.stopped-state)) !>(0))
  ;<  ~  bind:m
    %+  ex-equal
      !>((str:j (~(got by events:(~(got by registry.runners.stopped-state) 'laptop')) 2) 'type'))
    !>('cancel')
  (ex-equal !>(~(wyt by jobs.runners.revoke-state)) !>(0))
::
::  A save from before model settings became optional, with a runner that
::  has claimed a turn and not yet answered. The update rewrites the log the
::  job was dispatched from; the job stays, and the answer that arrives
::  afterwards completes the turn.
::
++  test-the-model-settings-update-keeps-a-claimed-runner-turn-and-its-completion
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  config  builtin-config:policy
  =.  config  config(url 'connected://laptop', model '', tools ~)
  =/  events=(list event:h:v1:hv)
    :~  [%llm-routed 0 config]
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Hello']]
        [%config-replaced config]
    ==
  =/  job=request:r  ['laptop' 'upgrade' 0 %turn 'attempt' (sham events) ~]
  =/  old=state-1  *state-1
  =.  old  old(defaults builtin-config:policy, local-mcp-seen 1, runners issued:seed)
  =.  sessions.old  (my ~[['upgrade' [events 1]]])
  =/  laptop  (~(got by registry.runners.old) 'laptop')
  =.  registry.runners.old  (~(put by registry.runners.old) 'laptop' laptop(sequence 1))
  =.  jobs.runners.old  (my ~[['attempt' [job t0 & |]]])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(old))
  ;<  loaded=current-state  bind:m  get-state
  =/  complete
    %-  pairs:enjs:format
    :~  ['version' %n '1']
        ['sequence' %n '2']
        ['type' %s 'complete']
        ['attemptId' %s 'attempt']
        ['conversationId' %s 'upgrade']
        ['turnId' %s '0']
        :-  'response'
        %-  need
        %-  de:json:html
        '{"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"Hello back"}}]}'
    ==
  ;<  done=(list card)  bind:m  (do-http %fixture (request (en:json:html complete)))
  ;<  final=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by jobs.runners.loaded) 'attempt')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((code done)) !>(200))
  ;<  ~  bind:m
    %+  ex-equal
      !>((rear items:(play:hl log:(~(got by sessions.final) 'upgrade'))))
    !>(`item:h`[%assistant 'Hello back' ~])
  (ex-equal !>(~(wyt by jobs.runners.final)) !>(0))
::  A runner parked on a tool keeps its job when the session's endpoint
::  changes during that tool: the turn stays on the runner until it ends.
::
++  test-a-runner-parked-on-a-tool-keeps-its-job-when-the-endpoint-changes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(url 'connected://laptop', model '', tools ~[%web])
  =/  initial  saved
  =.  initial
    initial(defaults cfg, sessions (my ~[['channel' [~[[%config-replaced (pin:hl cfg)]] 0]]]))
  ;<  ~  bind:m  (setup initial)
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%send 'channel' 'Hello']))
  =/  submits
    %+  murn  sent
    |=  c=card
    ?.  ?=([%pass * %agent * %poke %harness-runner-request *] c)  ~
    =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  c
    `!<(request:r data)
  ?>  ?=(^ submits)
  =/  job  i.submits
  ;<  *  bind:m  (do-poke %harness-runner-request !>(job))
  =/  event
    |=  [sequence=@ud type=@t]
    %-  pairs:enjs:format
    :~  ['version' %n '1']
        ['sequence' (numb:enjs:format sequence)]
        ['type' %s type]
        ['attemptId' %s attempt.job]
        ['conversationId' %s 'channel']
        ['turnId' %s (scot %ud req.job)]
    ==
  ;<  *  bind:m  (do-http %fixture (request (en:json:html (event 1 'claim'))))
  =/  tool-complete
    %^  put:j
      (event 2 'complete')
      'response'
    %-  need
    %-  de:json:html
    '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"","tool_calls":[{"id":"fetch","type":"function","function":{"name":"http_fetch","arguments":"{\\"url\\":\\"https://example.test\\"}"}}]}}]}'
  ;<  *  bind:m  (do-http %fixture (request (en:json:html tool-complete)))
  =/  elsewhere  cfg(url 'https://example.test/v1/chat/completions', model 'other')
  ;<  *  bind:m
    (do-poke %harness-action-1 !>(`action:h`[%config 'channel' (pin:hl elsewhere)]))
  ::  Runner upkeep runs at every load.
  ;<  parked=current-state  bind:m  get-state
  ;<  *  bind:m  (do-load head `!>(parked))
  ;<  reloaded=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(parked:(~(got by jobs.runners.parked) attempt.job)) !>(&))
  (ex-equal !>((~(has by jobs.runners.reloaded) attempt.job)) !>(&))
++  test-expired-job-notifies-hands-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  config  builtin-config:policy
  =.  config  config(url 'connected://laptop', model '', tools ~)
  =/  events=(list event:h)
    :~  [%llm-routed 0 config]
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Hello']]
        [%config-replaced (pin:hl config)]
    ==
  =/  job=request:r  ['laptop' 'timeout' 0 %turn 'attempt' (sham events) ~]
  =/  initial  saved
  =.  sessions.initial  (~(put by sessions.initial) 'timeout' [events 1])
  =.  jobs.runners.initial
    (~(put by jobs.runners.initial) 'attempt' [job (sub t0 ~m31) | |])
  ;<  ~                 bind:m  (setup initial)
  ;<  running=current-state   bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(?=(^ wake.runners.running)) !>(&))
  ?>  ?=(^ wake.runners.running)
  =/  at  u.wake.runners.running
  ;<  ~                    bind:m  (jab-bowl |=(b=bowl b(now at)))
  ;<  expired=(list card)  bind:m  (do-arvo /runner-wake/(scot %da at) [%behn %wake ~])
  ;<  final=current-state        bind:m  get-state
  =/  notifications
    %+  skim  expired
    |=  =card
    ?=([%give %fact [[%hand-events ~] ~] %noun *] card)
  =/  view  (play:hl log:(~(got by sessions.final) 'timeout'))
  ;<  ~  bind:m  (ex-equal !>((lent notifications)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.runners.final)) !>(0))
  ;<  ~  bind:m  (ex-equal !>(pending.view) !>(~))
  (ex-equal !>(?=(^ err.view)) !>(&))
::
++  test-reconnect-replays-after-cursor-and-closes-prior-stream
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  initial  saved
  =/  row  (~(got by registry.runners.initial) 'laptop')
  =.  row
    row(next 4, acknowledged 1, events (my ~[[2 [%s 'two']] [3 [%s 'three']]]))
  =.  registry.runners.initial  (~(put by registry.runners.initial) 'laptop' row)
  =/  connect
    |=  cursor=@t
    =/  inbound  (request '')
    %=  inbound  method.request  %'GET'  body.request  ~  header-list.request
        [['last-event-id' cursor] header-list.request.inbound]
    ==
  ;<  ~                   bind:m  (setup initial)
  ;<  *                   bind:m  (do-http %first (connect '1'))
  ;<  second=(list card)  bind:m  (do-http %second (connect '2'))
  ;<  final=current-state       bind:m  get-state
  ;<  connected-at=state  bind:m  snapshot
  =/  connected  (~(got by registry.runners.final) 'laptop')
  =/  data
    (as-octs:mimes:html (cat 3 ': connected\0a\0a' (frame:runner 3 [%s 'three'])))
  =/  transport
    %+  skim  second
    |=  =card
    ?=(%give -.card)
  ;<  stale=(list card)   bind:m  (do-http %stale (connect '0'))
  ;<  unchanged=current-state   bind:m  get-state
  ;<  ~                   bind:m  (restore connected-at)
  ;<  future=(list card)  bind:m  (do-http %future (connect '4'))
  ;<  ~  bind:m
    %+  ex-cards  transport
    :~  (ex-card [%give %fact ~[/http-response/first] %http-response-data !>(`(unit octs)`~)])
        (ex-card [%give %kick ~[/http-response/first] ~])
        %-  ex-card
        :*  %give  %fact  ~[/http-response/second]  %http-response-header
            !>  ^-  response-header:http
                :-  200
                :~  ['content-type' 'text/event-stream']
                    ['cache-control' 'no-store']
                    ['x-accel-buffering' 'no']
                ==
        ==
        %-  ex-card
        [%give %fact ~[/http-response/second] %http-response-data !>(`(unit octs)`(some data))]
    ==
  ;<  ~  bind:m  (ex-equal !>((need stream.connected)) !>(`@ta`%second))
  ;<  ~  bind:m  (ex-equal !>(events.connected) !>(events.row))
  ;<  ~  bind:m  (ex-equal !>((code stale)) !>(409))
  ;<  ~  bind:m  (ex-equal !>((code future)) !>(409))
  (ex-equal !>(runners.unchanged) !>(runners.final))
::  A runner's claimed turn in a conversation whose next turn the owner has
::  moved elsewhere: a reset then resets the conversation, and the runner's
::  answer is still accepted after the event the reset appended.
::
++  test-a-runner-answer-is-accepted-after-a-reset-appends-to-its-conversation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  builtin-config:policy
  =/  runner-cfg  cfg(url 'connected://laptop', model '', tools ~)
  =/  elsewhere  cfg(url 'https://example.test/v1/chat/completions', model 'other', tools ~)
  =/  initial  saved
  =.  initial
    %=  initial
      defaults  elsewhere
      sessions  (my ~[['channel' [~[[%config-replaced (pin:hl runner-cfg)]] 0]]])
    ==
  ;<  ~                bind:m  (setup initial)
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%send 'channel' 'Hello']))
  =/  submits
    %+  murn  sent
    |=  c=card
    ?.  ?=([%pass * %agent * %poke %harness-runner-request *] c)  ~
    =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  c
    `!<(request:r data)
  ?>  ?=(^ submits)
  =/  job  i.submits
  ;<  *  bind:m  (do-poke %harness-runner-request !>(job))
  =/  event
    |=  [sequence=@ud type=@t]
    %-  pairs:enjs:format
    :~  ['version' %n '1']
        ['sequence' (numb:enjs:format sequence)]
        ['type' %s type]
        ['attemptId' %s attempt.job]
        ['conversationId' %s 'channel']
        ['turnId' %s (scot %ud req.job)]
    ==
  ;<  *  bind:m  (do-http %fixture (request (en:json:html (event 1 'claim'))))
  ;<  *  bind:m
    (do-poke %harness-action-1 !>(`action:h`[%config 'channel' (pin:hl elsewhere)]))
  =/  frame  '{"jsonrpc":"2.0","id":1,"method":"harness/models/reset","params":{}}'
  =/  =update:v1:ac  [%messages 'client' %agent ~[[1 t0 frame]]]
  ;<  *  bind:m  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
  ;<  reset=current-state  bind:m  get-state
  =/  complete
    %^  put:j
      (event 2 'complete')
      'response'
    %-  need
    %-  de:json:html
    '{"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"Hello back"}}]}'
  ;<  done=(list card)  bind:m  (do-http %fixture (request (en:json:html complete)))
  ;<  final=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.reset) 'channel')
  ;<  ~  bind:m
    (ex-equal !>((snag 0 log)) !>(`event:h`[%config-replaced ~ | system.cfg ~]))
  ;<  ~  bind:m  (ex-equal !>((code done)) !>(200))
  ;<  ~  bind:m
    %+  ex-equal
      !>((rear items:(play:hl log:(~(got by sessions.final) 'channel'))))
    !>(`item:h`[%assistant 'Hello back' ~])
  (ex-equal !>(~(wyt by jobs.runners.final)) !>(0))
::  A connected runner's provider takes only its saved history and one tool
::  result, so a retried request at a turn's last step reaches the runner
::  with the no-tool choice and without the note: it ends with the result.
::
++  test-a-runner-request-at-the-last-step-has-the-choice-and-no-note
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(url 'connected://laptop', model '', tools ~)
  =/  last  max-steps:hl
  =/  log=(list event:h)
    :*  [%llm-failed last 'Local agent rejected the request (500).']
        [%llm-routed last cfg]
        [%llm-requested last %turn]
        %+  weld  (rounds:guards last 'current_time' 'ok')
        `(list event:h)`~[[%config-replaced (pin:hl cfg)]]
    ==
  =/  initial  saved
  =.  initial  initial(defaults cfg, sessions (my ~[['channel' [log +(last)]]]))
  ;<  ~  bind:m  (setup initial)
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'channel']))
  =/  submits
    %+  murn  sent
    |=  c=card
    ?.  ?=([%pass * %agent * %poke %harness-runner-request *] c)  ~
    =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  c
    `!<(request:r data)
  ?>  ?=([* ~] submits)
  =/  messages  (need (get:j body.i.submits 'messages'))
  ?>  ?=(%a -.messages)
  ;<  ~  bind:m  (ex-equal !>((get:j body.i.submits 'tool_choice')) !>(`(unit json)``[%s 'none']))
  (ex-equal !>((str:j (rear p.messages) 'role')) !>('tool'))
--
