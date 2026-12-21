::  Run the complete head against fixture Iris responses; no network effects
::  are delivered. Assert the actual emitted requests, not just configuration.
/-  h=harness, *harness-store, renew=harness-oauth, ac=acp, l=logs, c=harness-cron
/+  hs=harness-session, *test-agent, policy=harness-defaults, hl=harness, j=harness-workspace-json,
    failure=harness-failure
/=  head  /app/harness
/=  observed  /tests/harness-observe
/=  hand  /tests-integration/harness-hand
|%
::  Load saved state as ~zod with the local telemetry sink running.
::  Produces the load's cards.
::
++  setup
  |=  saved=current-state
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.9.17)))
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  (do-load head `!>(saved))
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::  Branch points: the old tests fed different signs to the same agent core.
::
++  snapshot
  =/  m  (mare ,state)
  ^-  form:m
  |=(s=state &+[s s])
++  restore
  |=  saved=state
  (jab-state |=(* saved))
++  do-send
  |=  text=@t
  (do-poke %harness-action !>(`action:h`[%send 'fixture' text]))
++  requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn
    cards
  |=  c=card
  ^-((unit http-card:renew) ?:(?=([%pass [%llm *] %arvo %i %request *] c) `c ~))
++  spans
  |=  cards=(list card)
  ^-  (list span:l)
  %+  murn  cards
  |=  c=card
  ^-  (unit span:l)
  ?.  ?=([%pass * %agent [@ %logs] %poke %log-span-1 *] c)  ~
  `!<(span:l +127.c)
++  span-label
  |=  [s=span:l key=@t]
  (~(got by (my data.s)) key)
++  named
  |=  [cards=(list card) name=@t]
  %+  skim  (spans cards)
  |=  s=span:l
  =(name name.s)
++  body
  |=  c=http-card:renew
  =/  octs  (need body.request.c)
  (need (de:json:html q.octs))
::  JSON-RPC frames sent to the connection, among the other cards.
::
++  frames
  |=  cards=(list card)
  ^-  (list json)
  %+  murn  cards
  |=  =card
  ^-  (unit json)
  ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
  =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
  =/  action  !<(action:v1:ac data)
  ?>  ?=(%send -.action)
  (de:json:html payload.action)
++  fixture
  ^-  current-state
  =/  s  *current-state
  =/  cfg  builtin-config:policy
  =.  cfg
    %=  cfg  url  'https://openrouter.ai/api/v1/chat/completions'  model  'primary'  zdr  &
      fallbacks  ~[['openrouter' 'backup']]  tools  ~
    ==
  %=  s  defaults  cfg  local-mcp-seen  1  provider-keys  (my ~[['openrouter' 'fixture-key']])
    sessions  (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]])
  ==
++  failed
  ^-  client-response:iris
  [%finished [429 ~] `['application/json' (as-octs:mimes:html '{"error":"limited"}')]]
++  test-failover-is-ordered-fenced-and-does-not-replace-the-primary
  (eval-mare failover)
++  failover
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup fixture)
  ;<  sent=(list card)  bind:m  (do-send 'Reply with hello')
  =/  primary  (snag 0 (requests sent))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s2))))
  ;<  retried=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  =/  backup  (snag 0 (requests retried))
  ;<  late=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  =/  success=client-response:iris
    :*  %finished  [200 ~]
        :-  ~
        :*  'application/json'
            %-  as-octs:mimes:html
            '{"choices":[{"message":{"role":"assistant","content":"hello"},"finish_reason":"stop"}],"usage":{"prompt_tokens":4,"completion_tokens":1}}'
        ==
    ==
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s3))))
  ;<  completed=(list card)  bind:m  (do-arvo wire.backup [%iris %http-response success])
  =/  first  (spans retried)
  =/  last  (spans completed)
  ;<  ~  bind:m  (ex-equal !>([(lent first) (lent (spans late)) (lent last)]) !>([1 0 2]))
  =/  a  (snag 0 first)
  =/  backup-span  (snag 0 (skim last |=(s=span:l =(name.s 'harness.model.attempt'))))
  =/  root  (snag 0 (skim last |=(s=span:l =(name.s 'harness.turn'))))
  ;<  ~  bind:m
    %+  ex-equal
      !>([(span-label a 'route') (span-label a 'outcome') (span-label a 'model')])
    !>([[%s 'initial'] [%s 'rate-limit'] [%s 'primary']])
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (span-label backup-span 'route')
              (span-label backup-span 'outcome')
              (span-label backup-span 'model')
          ==
    !>([[%s 'fallback'] [%s 'success'] [%s 'backup']])
  ;<  ~  bind:m  (ex-equal !>((span-label a 'fallback_decision')) !>([%s 'taken']))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'model_attempts')) !>([%n '2']))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'model_ms')) !>([%n '5000']))
  ;<  ~  bind:m  (ex-equal !>((span-label backup-span 'provider')) !>([%s 'openrouter']))
  ;<  ~  bind:m  (ex-equal !>([trace-id.a trace-id.backup-span]) !>([trace-id.root trace-id.root]))
  ;<  ~  bind:m  (ex-equal !>([parent.a parent.backup-span]) !>([`span-id.root `span-id.root]))
  ;<  ~  bind:m  (ex-equal !>(=(span-id.a span-id.backup-span)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal
      !>([(sub finish.a start.a) (sub finish.backup-span start.backup-span)])
    !>([~s2 ~s3])
  ;<  finished=current-state  bind:m  get-state
  =/  view  (resolve-view:hs (play:hl log:(~(got by sessions.finished) 'fixture')) defaults.finished)
  ;<  repeated=(list card)  bind:m  (do-send 'Again')
  ;<  ~  bind:m  (ex-equal !>((string:j (body primary) 'model')) !>('primary'))
  ;<  ~  bind:m  (ex-equal !>((string:j (body backup) 'model')) !>('backup'))
  ;<  ~  bind:m  (ex-equal !>(!=(wire.primary wire.backup)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((requests late)) !>(~))
  ;<  ~  bind:m
    %+  ex-equal
      !>((get:j (body backup) 'provider'))
    !>(zdr-routing)
  ;<  ~  bind:m  (ex-equal !>(model.config.view) !>('primary'))
  ;<  ~  bind:m  (ex-equal !>((rear items.view)) !>(`item:h`[%assistant 'hello' ~]))
  ;<  ~  bind:m  (ex-equal !>(pending.view) !>(~))
  (ex-equal !>((string:j (body (snag 0 (requests repeated))) 'model')) !>('primary'))
++  test-fallback-exhaustion-stops-and-cancellation-never-retries
  (eval-mare exhausted)
++  exhausted
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup fixture)
  ;<  sent=(list card)  bind:m  (do-send 'Reply')
  ;<  after-send=state  bind:m  snapshot
  =/  primary  (snag 0 (requests sent))
  ;<  retried=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  =/  backup  (snag 0 (requests retried))
  ;<  done=(list card)  bind:m  (do-arvo wire.backup [%iris %http-response failed])
  ;<  saved=current-state  bind:m  get-state
  =/  view  (play:hl log:(~(got by sessions.saved) 'fixture'))
  =/  last  (only (named done 'harness.model.attempt'))
  ;<  ~  bind:m  (ex-equal !>((span-label last 'fallback_decision')) !>([%s 'skipped']))
  ;<  ~  bind:m  (ex-equal !>((span-label last 'fallback_reason')) !>([%s 'exhausted']))
  ::  Cancel instead, straight after the send.
  ;<  ~  bind:m  (restore after-send)
  ;<  cancelled=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'fixture']))
  =/  root  (only (named cancelled 'harness.turn'))
  =/  model  (only (named cancelled 'harness.model.attempt'))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'execution')) !>([%s 'cancelled']))
  ;<  ~  bind:m  (ex-equal !>((span-label model 'outcome')) !>([%s 'cancelled']))
  ;<  ~  bind:m  (ex-equal !>([trace-id.model parent.model]) !>([trace-id.root `span-id.root]))
  ;<  repeat=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'fixture']))
  ;<  ~  bind:m  (ex-equal !>((spans repeat)) !>(~))
  ;<  late=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  ;<  ~  bind:m  (ex-equal !>((requests done)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(pending.view) !>(~))
  ;<  ~  bind:m  (ex-equal !>(?=(^ err.view)) !>(&))
  (ex-equal !>((requests late)) !>(~))
++  only
  |=  ss=(list span:l)
  ?>  ?=([^ ~] ss)
  i.ss
++  test-input-during-a-request-keeps-its-clock-and-root
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (setup fixture)
  ;<  sent=(list card)  bind:m  (do-send 'Start')
  =/  request  (snag 0 (requests sent))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s2))))
  ;<  joined=(list card)  bind:m  (do-send 'One more detail')
  ;<  ~  bind:m  (ex-equal !>((requests joined)) !>(~))
  ;<  saved=current-state  bind:m  get-state
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s3))))
  ;<  done=(list card)  bind:m  (do-arvo wire.request [%iris %http-response answered])
  =/  root  (only (named done 'harness.turn'))
  =/  model  (only (named done 'harness.model.attempt'))
  ;<  ~  bind:m  (ex-equal !>([trace-id.model parent.model]) !>([trace-id.root `span-id.root]))
  ;<  ~  bind:m  (ex-equal !>([start.root start.model]) !>([~2026.9.17 ~2026.9.17]))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'model_ms')) !>([%n '5000']))
  ;<  next=(list card)  bind:m  (do-send 'New turn')
  =/  fresh  (snag 0 (requests next))
  ;<  again=(list card)  bind:m  (do-arvo wire.fresh [%iris %http-response answered])
  =/  later  (only (named again 'harness.turn'))
  ;<  ~  bind:m  (ex-equal !>(=(trace-id.later trace-id.root)) !>(|))
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  restored=(list card)  bind:m  (do-arvo wire.request [%iris %http-response answered])
  =/  recovered  (only (named restored 'harness.turn'))
  ;<  ~  bind:m  (ex-equal !>((~(has by (my data.recovered)) 'model_ms')) !>(|))
  (ex-equal !>([trace-id.recovered start.recovered]) !>([trace-id.root start.root]))
++  test-retrying-a-terminal-failure-starts-a-new-trace
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (setup fixture)
  ;<  sent=(list card)  bind:m  (do-send 'Reply')
  =/  primary  (snag 0 (requests sent))
  ;<  routed=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  =/  backup  (snag 0 (requests routed))
  ;<  *  bind:m  (do-send 'Joined detail')
  ;<  stopped=(list card)  bind:m  (do-arvo wire.backup [%iris %http-response failed])
  =/  original  (only (named stopped 'harness.turn'))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~m2))))
  ;<  retry=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'fixture']))
  =/  resumed  (snag 0 (requests retry))
  ;<  again=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'fixture']))
  ;<  ~  bind:m  (ex-equal !>((requests again)) !>(~))
  ;<  saved=current-state  bind:m  get-state
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s3))))
  ;<  done=(list card)  bind:m  (do-arvo wire.resumed [%iris %http-response answered])
  =/  root  (only (named done 'harness.turn'))
  =/  model  (only (named done 'harness.model.attempt'))
  ;<  ~  bind:m  (ex-equal !>(=(trace-id.original trace-id.root)) !>(|))
  ;<  ~  bind:m  (ex-equal !>(=(span-id.original span-id.root)) !>(|))
  ;<  ~  bind:m  (ex-equal !>([trace-id.model parent.model]) !>([trace-id.root `span-id.root]))
  =/  link  [%s (crip ((x-co:co 32) trace-id.original))]
  ;<  ~  bind:m  (ex-equal !>((span-label original 'model_attempts')) !>([%n '2']))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'retry_of_trace_id')) !>(link))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'model_attempts')) !>([%n '1']))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'model_ms')) !>([%n '3000']))
  ;<  ~  bind:m  (ex-equal !>((sub finish.root start.root)) !>(~s3))
  ;<  ~  bind:m
    %+  ex-equal
      !>([(span-label original 'execution') (span-label root 'execution')])
    !>([[%s 'failure'] [%s 'reply']])
  ::  A desk reload between retry and response must recover the same root.
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  after-load=(list card)  bind:m  (do-arvo wire.resumed [%iris %http-response answered])
  =/  restored  (only (named after-load 'harness.turn'))
  ;<  ~  bind:m  (ex-equal !>((span-label restored 'retry_of_trace_id')) !>(link))
  (ex-equal !>([trace-id.restored span-id.restored]) !>([trace-id.root span-id.root]))
++  test-renewal-failure-and-successful-fallback-share-a-root
  %-  eval-mare
  =/  m  (mare ,~)
  =/  saved  fixture
  =/  cfg  defaults.saved
  =.  cfg  cfg(url 'https://chatgpt.com/backend-api/codex/responses', zdr |)
  =.  saved  saved(defaults cfg, sessions (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]]))
  =.  provider-keys.saved
    %-  ~(gas by provider-keys.saved)
    :~  ['openai-device' 'fixture-token']  ['openai-refresh' 'fixture-refresh']
        ['openai-expires' '~2026.1.1']
    ==
  ;<  *  bind:m  (setup saved)
  ;<  *  bind:m  (do-send 'Reply')
  ;<  waiting=current-state  bind:m  get-state
  =/  renewal  (need active.openai-auth.waiting)
  =/  rejected=client-response:iris  [%finished [401 ~] ~]
  ;<  retried=(list card)  bind:m
    (do-arvo /openai-renew/(scot %ud serial.renewal) [%iris %http-response rejected])
  =/  backup  (snag 0 (requests retried))
  ;<  done=(list card)  bind:m  (do-arvo wire.backup [%iris %http-response answered])
  =/  a  (only (named retried 'harness.model.attempt'))
  =/  b  (only (named done 'harness.model.attempt'))
  =/  root  (only (named done 'harness.turn'))
  =/  diagnostic  (only (named retried 'harness.credential.failed'))
  ;<  ~  bind:m  (ex-equal !>(trace-id.diagnostic) !>(trace-id.root))
  ;<  ~  bind:m  (ex-equal !>((span-label diagnostic 'failure_stage')) !>([%s 'renewal']))
  ;<  ~  bind:m  (ex-equal !>((span-label diagnostic 'credential_slot')) !>([%s 'openai-device']))
  ;<  ~  bind:m  (ex-equal !>((span-label diagnostic 'http_status')) !>([%n '401']))
  ::  A reload drops the transient model clock while renewal is in flight.
  ;<  *  bind:m  (do-load head `!>(waiting))
  ;<  resumed=(list card)  bind:m
    (do-arvo /openai-renew/(scot %ud serial.renewal) [%iris %http-response rejected])
  =/  restored  (only (named resumed 'harness.credential.failed'))
  ;<  ~  bind:m  (ex-equal !>((span-label restored 'model')) !>([%s model.cfg]))
  ;<  ~  bind:m  (ex-equal !>(trace-id.restored) !>(trace-id.root))
  ;<  ~  bind:m
    %+  ex-equal
      !>([(span-label a 'outcome') (span-label b 'outcome') (span-label b 'route')])
    !>([[%s 'authentication'] [%s 'success'] [%s 'fallback']])
  ;<  ~  bind:m  (ex-equal !>([trace-id.a trace-id.b]) !>([trace-id.root trace-id.root]))
  (ex-equal !>([parent.a parent.b]) !>([`span-id.root `span-id.root]))
::  A scheduled run renews its expired login before its first request. When
::  the renewal is refused, the run completes on its fallback, and both
::  attempts share the run's root.
::
++  test-a-scheduled-runs-refused-renewal-falls-back-under-one-root
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned:hand
  =.  fallbacks.defaults.saved  ~[['openrouter' 'backup']]
  =/  [run=@t scheduled=current-state]
    %-  owner-schedule:hand
    (expired-subscription:hand saved 'openai' 'https://chatgpt.com/backend-api/codex/responses')
  =/  logged
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %logs @ %$ ~] path)  `!>(&)
    ((scheduled-scry:hand run) path)
  ;<  fired=(list card)  bind:m  (fire-run-with:hand scheduled logged)
  ;<  ~  bind:m  (ex-equal !>((requests fired)) !>(~))
  ;<  retried=(list card)  bind:m  (answer-renewal:hand fired 401)
  =/  backup  (snag 0 (requests retried))
  ;<  done=(list card)  bind:m  (do-arvo wire.backup [%iris %http-response answered])
  ;<  after=current-state  bind:m  get-state
  =/  a  (only (named retried 'harness.model.attempt'))
  =/  b  (only (named done 'harness.model.attempt'))
  =/  root  (only (named done 'harness.turn'))
  ;<  ~  bind:m
    %+  ex-equal
      !>([(span-label a 'outcome') (span-label b 'outcome') (span-label b 'route')])
    !>([[%s 'authentication'] [%s 'success'] [%s 'fallback']])
  ;<  ~  bind:m  (ex-equal !>([trace-id.a trace-id.b]) !>([trace-id.root trace-id.root]))
  ;<  ~  bind:m  (ex-equal !>([parent.a parent.b]) !>([`span-id.root `span-id.root]))
  ;<  ~  bind:m  (ex-equal !>((string:j (body backup) 'model')) !>('backup'))
  (ex-equal !>((last-run:hand after)) !>(%completed))
++  test-failed-subagent-emits-one-root-for-its-first-model
  %-  eval-mare
  =/  m  (mare ,~)
  =/  saved  fixture
  =/  cfg  defaults.saved
  =.  cfg  cfg(fallbacks ~, tools ~[%subagents])
  =/  call=tool-call:h  ['call' 'run_subagent' '{"prompt":"delegate"}']
  =/  log=(list event:h)
    :~  [%tool-requested 'call' 'run_subagent']
        [%llm-completed 0 %tool-calls [0 0] [%assistant '' ~[call]]]
        [%llm-requested 0 %turn]
        [%input-received [0v1 [%poke ~zod] `~zod ~ ~2026.9.17 [%user 'delegate']]]
        [%config-replaced (pin:hl cfg)]
    ==
  ;<  *  bind:m  (setup saved(defaults cfg, sessions (my ~[['parent' [log 1]]])))
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%spawn 'parent' 'call' 'delegate' ~]))
  =/  req  (snag 0 (requests sent))
  ;<  done=(list card)  bind:m  (do-arvo wire.req [%iris %http-response failed])
  =/  root  (only (named done 'harness.turn'))
  =/  model  (only (named done 'harness.model.attempt'))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'trigger')) !>([%s 'subagent']))
  ;<  ~  bind:m  (ex-equal !>((span-label root 'execution')) !>([%s 'failure']))
  ;<  ~  bind:m  (ex-equal !>([trace-id.model parent.model]) !>([trace-id.root `span-id.root]))
  ;<  late=(list card)  bind:m  (do-arvo wire.req [%iris %http-response failed])
  (ex-equal !>((spans late)) !>(~))
++  test-streamed-text-prevents-failover
  (eval-mare partial)
++  partial
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup fixture)
  ;<  sent=(list card)  bind:m  (do-send 'Reply')
  =/  primary  (snag 0 (requests sent))
  =/  chunk  (as-octs:mimes:html 'data: {"choices":[{"delta":{"content":"hello"}}]}\0a\0a')
  =/  progress=client-response:iris  [%progress [200 ~] p.chunk ~ `chunk]
  ;<  waiting=current-state  bind:m  get-state
  =.  acp-prompts.waiting  (my ~[['fixture' ['client' [%n '1'] 0]]])
  ;<  *  bind:m  (do-load head `!>(waiting))
  ;<  streamed=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response progress])
  ;<  after-stream=state  bind:m  snapshot
  =/  update  (need (get:j (need (get:j (snag 0 (frames streamed)) 'params')) 'update'))
  ;<  saved=current-state  bind:m  get-state
  =/  view  (play:hl log:(~(got by sessions.saved) 'fixture'))
  ?>  ?=(^ pending.view)
  ?>  =(5 sent:(~(got by streams.saved) ['fixture' req.u.pending.view]))
  ;<  done=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  ;<  finished=current-state  bind:m  get-state
  ::  Cancel instead, straight after the streamed chunk.
  ;<  ~  bind:m  (restore after-stream)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'fixture']))
  ;<  stopped=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests done)) !>(~))
  ;<  ~  bind:m
    (ex-equal !>((string:j update 'sessionUpdate')) !>('harness_agent_stream_chunk'))
  ;<  ~  bind:m
    %+  ex-equal
      !>((number:j update 'revision' 0))
    !>((lent log:(~(got by sessions.saved) 'fixture')))
  ;<  ~  bind:m  (ex-equal !>((number:j update 'offset' 999)) !>(0))
  ;<  ~  bind:m
    (ex-equal !>((string:j (need (get:j update 'content')) 'text')) !>('hello'))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by streams.finished)) !>(0))
  (ex-equal !>(~(wyt by streams.stopped)) !>(0))
::  A route that takes images in messages, and a provider that cannot fetch
::  one: it answers 400 for the whole request.
::
++  vision
  |=  fallbacks=?
  ^-  current-state
  =/  s  fixture
  =/  cfg  defaults.s
  =.  cfg  cfg(model 'deepseek/deepseek-v4.1-flash-1017')
  =?  cfg  !fallbacks  cfg(fallbacks ~)
  s(defaults cfg, sessions (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]]))
++  hotdog  '[Image: https://storage.example.com/hotdog.png]'
++  unfetchable
  ^-  client-response:iris
  :*  %finished  [400 ~]
      :-  ~
      :-  'application/json'
      %-  as-octs:mimes:html
      '{"error":{"message":"Received 404 status code when fetching image from URL","code":400}}'
  ==
++  answered
  ^-  client-response:iris
  :*  %finished  [200 ~]
      :-  ~
      :-  'application/json'
      %-  as-octs:mimes:html
      '{"choices":[{"message":{"role":"assistant","content":"A hot dog."},"finish_reason":"stop"}],"usage":{"prompt_tokens":4,"completion_tokens":1}}'
  ==
::  Whether a request's latest message shows the model images.
++  shows
  |=  c=http-card:renew
  ^-  ?
  =/  messages  (need (get:j (body c) 'messages'))
  ?>  ?=([%a ^] messages)
  ?=([~ %a *] (get:j (rear p.messages) 'content'))
++  test-a-turn-whose-images-a-provider-refuses-is-answered-without-them
  (eval-mare refused-images)
++  refused-images
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup (vision &))
  ;<  sent=(list card)  bind:m  (do-send hotdog)
  =/  first  (snag 0 (requests sent))
  ;<  retried=(list card)  bind:m  (do-arvo wire.first [%iris %http-response unfetchable])
  =/  retry  (snag 0 (requests retried))
  ;<  completed=(list card)  bind:m  (do-arvo wire.retry [%iris %http-response answered])
  =/  rejected  (snag 0 (spans retried))
  =/  recovered  (snag 0 (skim (spans completed) |=(s=span:l =(name.s 'harness.model.attempt'))))
  ;<  ~  bind:m  (ex-equal !>(trace-id.rejected) !>(trace-id.recovered))
  ;<  ~  bind:m  (ex-equal !>(=(span-id.rejected span-id.recovered)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((span-label rejected 'route')) !>([%s 'initial']))
  ;<  ~  bind:m  (ex-equal !>((span-label rejected 'outcome')) !>([%s 'request']))
  ;<  ~  bind:m  (ex-equal !>((span-label recovered 'route')) !>([%s 'initial']))
  ;<  ~  bind:m  (ex-equal !>((span-label recovered 'outcome')) !>([%s 'success']))
  ;<  finished=current-state  bind:m  get-state
  =/  view  (play:hl log:(~(got by sessions.finished) 'fixture'))
  ;<  next=(list card)  bind:m  (do-send hotdog)
  ;<  ~  bind:m  (ex-equal !>((shows first)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lent (requests retried))) !>(1))
  ;<  ~  bind:m  (ex-equal !>(!=(wire.first wire.retry)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal
      !>((string:j (body retry) 'model'))
    !>('deepseek/deepseek-v4.1-flash-1017')
  ;<  ~  bind:m  (ex-equal !>((shows retry)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien log:(~(got by sessions.finished) 'fixture') |=(e=event:h ?=(%llm-failed -.e))))
    !>(|)
  ;<  ~  bind:m  (ex-equal !>((rear items.view)) !>(`item:h`[%assistant 'A hot dog.' ~]))
  ;<  ~  bind:m  (ex-equal !>(pending.view) !>(~))
  ::  The next message's images are shown again.
  (ex-equal !>((shows (snag 0 (requests next)))) !>(&))
::  The refusal record says how far the turn had come and that the
::  conversation is a schedule's run. The schedule is paused, so loading
::  starts no run of it.
::
++  test-an-image-refusal-on-a-schedules-run-reports-its-progress
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (vision &)
  =/  job=schedule:c  *schedule:c
  =.  schedules.s  (my ~[[0v1 job(run-sid 'fixture', state %paused, next ~2100.1.1)]])
  ;<  *  bind:m  (setup s)
  ;<  sent=(list card)  bind:m  (do-send hotdog)
  ;<  retried=(list card)  bind:m
    (do-arvo wire:(snag 0 (requests sent)) [%iris %http-response unfetchable])
  %+  ex-equal
    !>((progress-of:observed 'harness.inference.images-refused' retried))
  !>(~[[0 | &]])
::  OpenRouter's answer when no endpoint of the model takes image input.
::
++  no-image-input
  ^-  client-response:iris
  :*  %finished  [404 ~]
      :-  ~
      :-  'application/json'
      %-  as-octs:mimes:html
      '{"error":{"message":"No endpoints found that support image input","code":404}}'
  ==
++  test-a-model-without-image-input-is-answered-without-images
  (eval-mare text-only-model)
++  text-only-model
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup fixture)
  ;<  sent=(list card)  bind:m  (do-send hotdog)
  =/  first  (snag 0 (requests sent))
  ;<  retried=(list card)  bind:m  (do-arvo wire.first [%iris %http-response no-image-input])
  =/  retry  (snag 0 (requests retried))
  ;<  *  bind:m  (do-arvo wire.retry [%iris %http-response answered])
  ;<  finished=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((shows first)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((string:j (body retry) 'model')) !>('primary'))
  ;<  ~  bind:m  (ex-equal !>((shows retry)) !>(|))
  %+  ex-equal
    !>((lien log:(~(got by sessions.finished) 'fixture') |=(e=event:h ?=(%llm-failed -.e))))
  !>(|)
::  OpenRouter's answer when no provider for the model offers zero data
::  retention. The person is told it is the privacy setting, not a missing
::  model; a fallback model on OpenRouter answers if it can.
::
++  no-zdr-endpoint
  ^-  client-response:iris
  :*  %finished  [404 ~]
      :-  ~
      :-  'application/json'
      %-  as-octs:mimes:html
      '{"error":{"message":"No endpoints found matching your data policy (Zero data retention)","code":404}}'
  ==
++  not-found
  ^-  client-response:iris
  :*  %finished  [404 ~]
      :-  ~
      :-  'application/json'
      %-  as-octs:mimes:html
      '{"error":{"message":"Model not found","code":404}}'
  ==
::  The reply a person sees after .response ends a turn with no fallback.
++  stopped-with
  |=  response=client-response:iris
  =/  m  (mare ,@t)
  ^-  form:m
  =/  s  fixture
  =.  defaults.s  defaults.s(fallbacks ~)
  ;<  *  bind:m  (setup s(sessions (my ~[['fixture' [~[[%config-replaced (pin:hl defaults.s)]] 0]]])))
  ;<  sent=(list card)  bind:m  (do-send 'Reply')
  ;<  done=(list card)  bind:m  (do-arvo wire:(snag 0 (requests sent)) [%iris %http-response response])
  ;<  saved=current-state  bind:m  get-state
  =/  view  (play:hl log:(~(got by sessions.saved) 'fixture'))
  ?>  =(~ (requests done))
  ?>  =(~ pending.view)
  (pure:m (public-message:failure (need err.view)))
++  test-a-data-policy-404-for-zero-data-retention-names-the-privacy-setting
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  policy=@t  bind:m  (stopped-with no-zdr-endpoint)
  ;<  plain=@t  bind:m  (stopped-with not-found)
  ;<  ~  bind:m
    %+  ex-equal  !>(policy)
    !>('Zero data retention is on, and no provider for this conversation\'s model offers it. The owner can switch this conversation\'s model with /model or change the privacy setting.')
  (ex-equal !>(plain) !>(message:(~(got by texts:failure) %model)))
++  test-a-data-policy-404-for-zero-data-retention-falls-back
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup fixture)
  ;<  sent=(list card)  bind:m  (do-send 'Reply')
  =/  first  (snag 0 (requests sent))
  ;<  routed=(list card)  bind:m  (do-arvo wire.first [%iris %http-response no-zdr-endpoint])
  =/  backup  (snag 0 (requests routed))
  ;<  ~  bind:m  (ex-equal !>((string:j (body backup) 'model')) !>('backup'))
  (ex-equal !>((get:j (body backup) 'provider')) !>(zdr-routing))
::  OpenRouter's more common answer to an image it cannot read: a 200
::  stream that holds one error event.
::
++  unreadable
  ^-  client-response:iris
  :*  %finished  [200 ~]
      :-  ~
      :-  'text/event-stream'
      %-  as-octs:mimes:html
      %+  rap  3
      :~  ': OPENROUTER PROCESSING\0a\0a'
          'data: {"id":"gen-1796251835-eRXDwFetsAalX8SabHhO","object":"chat.completion.chunk","created":1796251835,"model":"unknown","provider":"CoreWeave","choices":[],"error":{"code":415,"message":"Unsupported media type","metadata":{"error_type":"unmapped"}}}\0a\0a'
      ==
  ==
++  test-a-turn-whose-image-is-refused-inside-a-stream-is-answered-without-images
  (eval-mare refused-in-stream)
++  refused-in-stream
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup (vision &))
  ;<  sent=(list card)  bind:m  (do-send hotdog)
  =/  first  (snag 0 (requests sent))
  ;<  retried=(list card)  bind:m  (do-arvo wire.first [%iris %http-response unreadable])
  =/  retry  (snag 0 (requests retried))
  ;<  *  bind:m  (do-arvo wire.retry [%iris %http-response answered])
  ;<  finished=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((shows first)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lent (requests retried))) !>(1))
  ;<  ~  bind:m
    %+  ex-equal
      !>((string:j (body retry) 'model'))
    !>('deepseek/deepseek-v4.1-flash-1017')
  ;<  ~  bind:m  (ex-equal !>((shows retry)) !>(|))
  %+  ex-equal
    !>((lien log:(~(got by sessions.finished) 'fixture') |=(e=event:h ?=(%llm-failed -.e))))
  !>(|)
++  test-a-refused-request-without-images-is-not-retried-without-them
  (eval-mare refused-text)
++  refused-text
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup (vision &))
  ;<  sent=(list card)  bind:m  (do-send 'Reply')
  =/  first  (snag 0 (requests sent))
  ;<  routed=(list card)  bind:m  (do-arvo wire.first [%iris %http-response unfetchable])
  (ex-equal !>((string:j (body (snag 0 (requests routed))) 'model')) !>('backup'))
++  test-a-second-image-refusal-fails-the-turn-as-before
  (eval-mare refused-twice)
++  refused-twice
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup (vision |))
  ;<  sent=(list card)  bind:m  (do-send hotdog)
  =/  first  (snag 0 (requests sent))
  ;<  retried=(list card)  bind:m  (do-arvo wire.first [%iris %http-response unfetchable])
  =/  retry  (snag 0 (requests retried))
  ;<  done=(list card)  bind:m  (do-arvo wire.retry [%iris %http-response unfetchable])
  ;<  saved=current-state  bind:m  get-state
  =/  view  (play:hl log:(~(got by sessions.saved) 'fixture'))
  ;<  ~  bind:m  (ex-equal !>((requests done)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(pending.view) !>(~))
  (ex-equal !>(?=(^ err.view)) !>(&))
::  A retry without images is a new request: zero data retention turned on
::  in the defaults after the turn was sent reaches it.
::
++  test-a-retry-without-images-carries-zdr-turned-on-after-the-turn-was-sent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (vision &)
  =/  cfg  defaults.s(zdr |)
  ;<  *  bind:m  (setup s(defaults cfg, sessions (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]])))
  ;<  sent=(list card)  bind:m  (do-send hotdog)
  =/  first  (snag 0 (requests sent))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%defaults cfg(zdr &)]))
  ;<  retried=(list card)  bind:m  (do-arvo wire.first [%iris %http-response unfetchable])
  =/  retry  (snag 0 (requests retried))
  ;<  saved=current-state  bind:m  get-state
  =/  own  own:(resolve-view:hs (play:hl log:(~(got by sessions.saved) 'fixture')) defaults.saved)
  ;<  ~  bind:m  (ex-equal !>((get:j (body first) 'provider')) !>(`(unit json)`~))
  ;<  ~  bind:m  (ex-equal !>((shows retry)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((get:j (body retry) 'provider')) !>(zdr-routing))
  (ex-equal !>(zdr.own) !>(|))
::  An image retry whose route cannot carry zero data retention, turned on
::  after the turn was sent, moves to the OpenRouter fallback: one new request,
::  without images and with the restriction, told in telemetry by the route
::  it took, and the turn settles once.
::
++  test-an-image-retry-moves-to-an-openrouter-fallback-after-zdr-is-turned-on
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (vision &)
  =.  defaults.s  defaults.s(zdr |)
  =/  cfg  defaults.s(url 'https://api.anthropic.com/v1/messages', model 'claude-x')
  =.  provider-keys.s  (~(put by provider-keys.s) 'anthropic' 'fixture-anthropic')
  ;<  *  bind:m  (setup s(sessions (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]])))
  ;<  sent=(list card)  bind:m  (do-send hotdog)
  =/  first  (snag 0 (requests sent))
  ;<  waiting=current-state  bind:m  get-state
  =.  acp-prompts.waiting  (my ~[['fixture' ['client' [%n '1'] 0]]])
  ;<  *  bind:m  (do-load head `!>(waiting))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%defaults defaults.s(zdr &)]))
  ;<  before=current-state  bind:m  get-state
  ;<  retried=(list card)  bind:m  (do-arvo wire.first [%iris %http-response unfetchable])
  ;<  after=current-state  bind:m  get-state
  =/  retry  (snag 0 (requests retried))
  ;<  done=(list card)  bind:m  (do-arvo wire.retry [%iris %http-response answered])
  ;<  finished=current-state  bind:m  get-state
  =/  old  log:(~(got by sessions.before) 'fixture')
  =/  new  log:(~(got by sessions.after) 'fixture')
  =/  added  (scag (sub (lent new) (lent old)) new)
  =/  fresh  next-req:(~(got by sessions.before) 'fixture')
  =/  reports
    %+  murn  retried
    |=  c=card
    ^-  (unit a-log:l)
    ?.  ?=([%pass [%telemetry ~] %agent * %poke %log-action-1 *] c)  ~
    `!<(a-log:l +127.c)
  =/  refusals
    %+  skim  reports
    |=  report=a-log:l
    ?&  ?=([%log [%tell * *] *] report)
        =(~[leaf+"harness.inference.images-refused"] echo.event.report)
    ==
  ?>  ?=([[%log [%tell * *] *] ~] refusals)
  =/  data  (malt data.i.refusals)
  =/  terminals
    %+  skim  (frames (weld retried done))
    |=(frame=json |(?=(^ (get:j frame 'result')) ?=(^ (get:j frame 'error'))))
  =/  view  (play:hl log:(~(got by sessions.finished) 'fixture'))
  ;<  ~  bind:m  (ex-equal !>(url.request.first) !>(url.cfg))
  ;<  ~  bind:m  (ex-equal !>((lent (requests retried))) !>(1))
  ;<  ~  bind:m  (ex-equal !>(url.request.retry) !>(url.defaults.s))
  ;<  ~  bind:m  (ex-equal !>((string:j (body retry) 'model')) !>('backup'))
  ;<  ~  bind:m  (ex-equal !>((shows retry)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((get:j (body retry) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>(?=([[%llm-routed @ *] [%llm-requested @ %turn] ~] added)) !>(&))
  ?>  ?=([[%llm-routed @ *] [%llm-requested @ %turn] ~] added)
  ;<  ~  bind:m  (ex-equal !>(req.i.added) !>(fresh))
  ;<  ~  bind:m  (ex-equal !>(req.i.t.added) !>(fresh))
  ;<  ~  bind:m  (ex-equal !>(!=(wire.first wire.retry)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((~(get by data) 'provider')) !>(`(unit json)`[~ %s 'openrouter']))
  ;<  ~  bind:m
    (ex-equal !>((~(get by data) 'next_request')) !>(`(unit json)`[~ (numb:enjs:format fresh)]))
  ;<  ~  bind:m  (ex-equal !>((rear items.view)) !>(`item:h`[%assistant 'A hot dog.' ~]))
  ;<  ~  bind:m  (ex-equal !>(pending.view) !>(~))
  ;<  ~  bind:m  (ex-equal !>((lent terminals)) !>(1))
  (ex-equal !>(?=(^ (get:j (snag 0 terminals) 'result'))) !>(&))
::  An image retry on a route that cannot carry zero data retention stops
::  like any other request, and the waiting prompt gets its answer.
::
++  test-an-image-retry-on-a-route-without-zdr-stops-and-settles
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (vision |)
  =.  defaults.s  defaults.s(zdr |)
  =/  cfg  defaults.s(url 'https://api.anthropic.com/v1/messages', model 'claude-x')
  =.  provider-keys.s  (~(put by provider-keys.s) 'anthropic' 'fixture-anthropic')
  ;<  *  bind:m  (setup s(sessions (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]])))
  ;<  sent=(list card)  bind:m  (do-send hotdog)
  =/  first  (snag 0 (requests sent))
  ;<  waiting=current-state  bind:m  get-state
  =.  acp-prompts.waiting  (my ~[['fixture' ['client' [%n '1'] 0]]])
  ;<  *  bind:m  (do-load head `!>(waiting))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%defaults defaults.s(zdr &)]))
  ;<  before=current-state  bind:m  get-state
  ;<  done=(list card)  bind:m  (do-arvo wire.first [%iris %http-response unfetchable])
  ;<  saved=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.saved) 'fixture')
  =/  view  (play:hl log)
  ::  The prompt's one terminal frame: an error naming why it stopped.
  =/  errors
    (murn (frames done) |=(frame=json (get:j frame 'error')))
  ;<  ~  bind:m  (ex-equal !>(url.request.first) !>(url.cfg))
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.before) 'fixture')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((requests done)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(?=([[%halted *] *] log)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(pending.view) !>(~))
  ;<  ~  bind:m  (ex-equal !>((lent errors)) !>(1))
  ;<  ~  bind:m
    %+  ex-equal  !>((get:j (snag 0 errors) 'message'))
    !>(`(unit json)`[~ %s 'Zero data retention routing requires OpenRouter. Change the provider or privacy setting.'])
  (ex-equal !>((~(has by acp-prompts.saved) 'fixture')) !>(|))
++  zdr-routing
  `(unit json)`[~ (need (de:json:html '{"zdr":true,"data_collection":"deny"}'))]
++  test-failover-uses-persisted-catalog-capacity-and-skips-small-models
  (eval-mare (catalog-failover |))
++  test-missing-primary-credentials-use-the-same-fallback-budget
  (eval-mare (catalog-failover &))
++  catalog-failover
  |=  missing=?
  =/  m  (mare ,~)
  ^-  form:m
  =/  initial  fixture
  =/  cfg  defaults.initial
  =.  cfg  cfg(fallbacks ~[['openrouter' 'small'] ['openrouter' 'backup']])
  =?  cfg  missing
    cfg(url 'https://api.openai.com/v1/responses', zdr |)
  =.  initial  initial(defaults cfg, sessions (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]]))
  ;<  loaded=(list card)  bind:m  (setup initial)
  =/  catalogs
    %+  murn  loaded
    |=  c=card
    ^-  (unit http-card:renew)
    ?:(?=([%pass [%model-context *] %arvo %i %request *] c) `c ~)
  ?>  =(1 (lent catalogs))
  =/  catalog  (snag 0 catalogs)
  =/  response=client-response:iris
    :*  %finished  [200 ~]
        :-  ~
        :*  'application/json'
            %-  as-octs:mimes:html
            '{"data":[{"id":"small","context_length":32000},{"id":"backup","context_length":128000}]}'
        ==
    ==
  ;<  *  bind:m  (do-arvo wire.catalog [%iris %http-response response])
  ;<  cached=current-state  bind:m  get-state
  ;<  *  bind:m  (do-load head ~)
  ::  This prompt requires the larger fallback's advertised window.
  =/  prompt  (rap 3 (reap 380.000 'x'))
  ;<  sent=(list card)  bind:m  (do-send prompt)
  =/  first  (snag 0 (requests sent))
  ;<  routed=(list card)  bind:m
    ?:  missing  (pure:(mare ,(list card)) sent)
    (do-arvo wire.first [%iris %http-response failed])
  =/  backup  (snag 0 (requests routed))
  ;<  saved=current-state  bind:m  get-state
  =/  view  (resolve-view:hs (play:hl log:(~(got by sessions.saved) 'fixture')) defaults.saved)
  ?>  ?=(^ route.view)
  ;<  ~  bind:m  (ex-equal !>(url.request.catalog) !>('https://openrouter.ai/api/v1/models'))
  ;<  ~  bind:m  (ex-equal !>((string:j (body backup) 'model')) !>('backup'))
  ;<  ~  bind:m  (ex-equal !>(max-context.config.u.route.view) !>(128.000))
  ::  The session's own choice keeps the primary; only this turn runs on the
  ::  fallback it started with.
  ;<  ~  bind:m  (ex-equal !>(max-context:(need model.own.view)) !>(800.000))
  ;<  ~  bind:m  (ex-equal !>(model-contexts.saved) !>(model-contexts.cached))
  ;<  ~  bind:m  (ex-equal !>(zdr.config.u.route.view) !>(zdr.cfg))
  (ex-equal !>((lent (requests routed))) !>(1))
--
