/-  h=harness, ac=acp, l=logs, *harness-store, renew=harness-oauth, c=harness-cron,
    hh=harness-hand
/+  hl=harness, *test-agent, policy=harness-defaults, observe=harness-observe, hd=harness-hand
/+  failure=harness-failure
/=  head  /app/harness
/=  observed  /tests/harness-observe
|%
++  reports
  |=  cards=(list card)
  ^-  (list a-log:l)
  %+  murn
    cards
  |=  c=card
  ?:(?=([%pass [%telemetry ~] %agent * %poke %log-action-1 *] c) `!<(a-log:l +127.c) ~)
::  Only the local telemetry sink is running.
::
++  setup
  |=  [now=@da saved=current-state]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now now)))
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
++  do-response
  |=  [=wire response=client-response:iris]
  (do-arvo wire [%iris %http-response response])
::
++  test-terminal-events-emit-once-and-sink-failure-is-inert
  ::  A repeated response and a telemetry nack each follow the first
  ::  completion; a failure follows the load. Run each branch from a fresh load.
  ;:  weld
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  private-setup
    ;<  completed=(list card)  bind:m  (do-response private-wire private-reply)
    ;<  again=(list card)  bind:m  (do-response private-wire private-reply)
    ;<  ~  bind:m  (ex-equal !>((lent (reports completed))) !>(1))
    (ex-equal !>((reports again)) !>(~))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  private-setup
    ;<  *  bind:m  (do-response private-wire private-reply)
    ;<  completed=vase  bind:m  get-save
    ;<  nack=(list card)  bind:m
      (do-agent /telemetry [~zod %logs] [%poke-ack `~[leaf+"sink unavailable"]])
    ;<  after=vase  bind:m  get-save
    ;<  ~  bind:m  (ex-equal !>(nack) !>(~))
    (ex-equal after completed)
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  private-setup
    ;<  failed=(list card)  bind:m
      %+  do-response  private-wire
      [%finished [401 ~] `['application/json' (as-octs:mimes:html 'PRIVATE_ERROR')]]
    (ex-equal !>((lent (reports failed))) !>(1))
  ==
++  private-wire  /llm/private-session/0/turn
++  private-setup
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(key 'PRIVATE_KEY')
  =/  log=(list event:h)
    ~[[%llm-requested 0 %turn] [%input-admitted [%user 'PRIVATE_PROMPT']] [%config-replaced (pin:hl cfg)]]
  =/  saved=current-state  *current-state
  =.  saved  saved(local-mcp-seen 1, sessions (my ~[['private-session' [log 1]]]))
  (setup ~2026.9.25 saved(on.proactivity |))
++  private-reply
  ^-  client-response:iris
  :*  %finished  [200 ~]
      :-  ~
      :*  'application/json'
          %-  as-octs:mimes:html
          '{"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"PRIVATE_REPLY"}}],"usage":{"prompt_tokens":10,"completion_tokens":5}}'
      ==
  ==
::
++  only-span
  |=  [cards=(list card) name=@t]
  =/  spans
    %+  murn  cards
    |=  c=card
    ^-  (unit span:l)
    ?.  ?=([%pass * %agent [@ %logs] %poke %log-span-1 *] c)  ~
    =/  span  !<(span:l +127.c)
    ?:(=(name name.span) `span ~)
  ?>  ?=([^ ~] spans)
  i.spans
++  test-native-retry-settles-a-failed-acp-prompt-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.9.17 fallback-fixture)
  =/  rpc  '{"jsonrpc":"2.0","id":1,"method":"session/prompt","params":{"sessionId":"fixture","prompt":[{"type":"text","text":"Reply"}]}}'
  =/  update=update:v1:ac  [%messages 'client' %agent ~[[1 ~2026.9.17 rpc]]]
  ;<  sent=(list card)  bind:m  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
  =/  primary  (snag 0 (requests sent))
  ;<  routed=(list card)  bind:m  (do-response wire.primary fallback-failed)
  =/  backup  (snag 0 (requests routed))
  ;<  stopped=(list card)  bind:m  (do-response wire.backup fallback-failed)
  =/  responses  |=(cs=(list card) (skim cs |=(c=card ?=([%pass [%acp %send ~] *] c))))
  ;<  ~  bind:m  (ex-equal !>((gth (lent (responses stopped)) 0)) !>(&))
  ;<  retry=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'fixture']))
  =/  request  (snag 0 (requests retry))
  ;<  done=(list card)  bind:m  (do-response wire.request private-reply)
  =/  original  (only-span stopped 'harness.turn')
  =/  root  (only-span done 'harness.turn')
  =/  child  (only-span done 'harness.model.attempt')
  ;<  ~  bind:m  (ex-equal !>(=(trace-id.original trace-id.root)) !>(|))
  ;<  ~  bind:m  (ex-equal !>([trace-id.child parent.child]) !>([trace-id.root `span-id.root]))
  =/  line  (identified:observe 'harness.run.settled' trace-id.root)
  =/  records
    %+  murn  (reports done)
    |=  a=a-log:l
    ?.  ?=([%log [%tell @ [[%leaf *] ~]] *] a)  ~
    ?.  =(line (crip p.i.echo.event.a))  ~
    =/  data  (my data.a)
    `[(~(got by data) 'execution') (~(got by data) 'trace_id')]
  =/  trace  (trace-field:observe trace-id.root)
  ;<  ~  bind:m  (ex-equal !>(records) !>(`(list [json json])`~[[[%s 'reply'] q.trace]]))
  (ex-equal !>((responses done)) !>(~))
++  test-preflight-explains-the-missing-slot-only-on-the-trace
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fallback-fixture
  =.  defaults.s  builtin-config:policy
  =.  sessions.s  (my ~[['fixture' [~[[%config-replaced (pin:hl defaults.s)]] 0]]])
  ;<  *  bind:m  (setup ~2026.9.17 s)
  ;<  sent=(list card)  bind:m  send-private
  =/  root  (only-span sent 'harness.turn')
  =/  refused  (only-span sent 'harness.credential.failed')
  =/  data  (my data.refused)
  ;<  ~  bind:m  (ex-equal !>((requests sent)) !>(~))
  ;<  ~  bind:m  (ex-equal !>([trace-id.refused parent.refused]) !>([trace-id.root `span-id.root]))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'credential_slot')) !>([%s 'openai-device']))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'failure_stage')) !>([%s 'preflight']))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'fallback_reason')) !>([%s 'not_configured']))
  =/  message  (~(got by data) 'error_message')
  ?>  ?=([%s *] message)
  ?>  (contains:failure p.message 'no openai device credential')
  %+  ex-equal  !>(&)
  !>  %+  levy  (told:observed sent)
      |=  [name=@t fields=(map @t json)]
      &(!(~(has by fields) 'error_message') !(~(has by fields) 'credential_slot'))
++  test-provider-auth-keeps-only-the-known-hint-on-the-attempt
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fallback-fixture
  =.  fallbacks.defaults.s  ~
  =.  sessions.s  (my ~[['fixture' [~[[%config-replaced (pin:hl defaults.s)]] 0]]])
  ;<  *  bind:m  (setup ~2026.9.17 s)
  ;<  sent=(list card)  bind:m  send-private
  =/  request  (snag 0 (requests sent))
  =/  body  '{"error":{"code":"invalid_api_key","message":"Authorization: Bearer PRIVATE_KEY PRIVATE_REASONING"}}'
  ;<  stopped=(list card)  bind:m
    %+  do-response  wire.request
    [%finished [401 ~] `['application/json' (as-octs:mimes:html body)]]
  =/  attempt  (only-span stopped 'harness.model.attempt')
  =/  root  (only-span stopped 'harness.turn')
  =/  data  (my data.attempt)
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'auth_hint')) !>([%s 'invalid_api_key']))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'http_status')) !>([%n '401']))
  =/  private
    |=  fields=log-data:l
    (contains:failure (en:json:html (pairs:enjs:format fields)) 'private_')
  ;<  ~  bind:m  (ex-equal !>(|((private data.attempt) (private data.root))) !>(|))
  %+  ex-equal  !>(&)
  !>  %+  levy  (told:observed stopped)
      |=  [name=@t fields=(map @t json)]
      ?&  !(~(has by fields) 'auth_hint')
          !(~(has by fields) 'error_fingerprint')
          !(private ~(tap by fields))
      ==
++  test-timeout-reports-why-no-fallback-was-sent
  =/  check
    |=  [choices=(list model-choice:h) expected=@t]
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    =/  s  fallback-fixture
    =.  defaults.s  defaults.s(fallbacks choices, zdr |)
    =.  sessions.s  (my ~[['fixture' [~[[%config-replaced (pin:hl defaults.s)]] 0]]])
    ;<  ~  bind:m  (setup ~2026.9.17 s)
    ;<  sent=(list card)  bind:m  send-private
    =/  request  (snag 0 (requests sent))
    ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s63))))
    ;<  stopped=(list card)  bind:m  (do-response wire.request [%finished [504 ~] ~])
    =/  attempt  (only-span stopped 'harness.model.attempt')
    =/  data  (my data.attempt)
    ;<  ~  bind:m  (ex-equal !>((requests stopped)) !>(~))
    ;<  ~  bind:m  (ex-equal !>((~(got by data) 'outcome')) !>([%s 'timeout']))
    ;<  ~  bind:m  (ex-equal !>((~(got by data) 'http_status')) !>([%n '504']))
    ;<  ~  bind:m  (ex-equal !>((~(got by data) 'fallback_decision')) !>([%s 'skipped']))
    (ex-equal !>((~(got by data) 'fallback_reason')) !>([%s expected]))
  (weld (check ~ 'not_configured') (check ~[['anthropic' 'backup']] 'missing_credentials'))
++  test-fallback-logs-once-without-logging-stream-chunks
  ::  A late failure follows the retry; a stream chunk follows the send.
  =/  saved  fallback-fixture
  =.  on.proactivity.saved  |
  ;:  weld
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup ~2026.9.17 saved)
    ;<  sent=(list card)  bind:m  send-private
    =/  request  (snag 0 (requests sent))
    ;<  retried=(list card)  bind:m  (do-response wire.request fallback-failed)
    ;<  late=(list card)  bind:m  (do-response wire.request fallback-failed)
    ;<  ~  bind:m  (ex-equal !>((reports sent)) !>(~))
    =/  names
      %+  turn  (reports retried)
      |=  a=a-log:l
      ?>  ?=([%log [%tell @ [[%leaf *] ~]] *] a)
      =/  line  p.i.echo.event.a
      (crip (scag (fall (find " " line) (lent line)) line))
    ;<  ~  bind:m
      %+  ex-equal
        !>((sort names aor))
      !>((sort ~['harness.inference.fallback' 'harness.model.attempt'] aor))
    (ex-equal !>((reports late)) !>(~))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup ~2026.9.17 saved)
    ;<  sent=(list card)  bind:m  send-private
    =/  request  (snag 0 (requests sent))
    =/  chunk  (as-octs:mimes:html 'data: {"choices":[{"delta":{"content":"private"}}]}\0a\0a')
    =/  progress=client-response:iris  [%progress [200 ~] p.chunk ~ `chunk]
    ;<  streamed=(list card)  bind:m  (do-response wire.request progress)
    ;<  ~  bind:m  (ex-equal !>((reports streamed)) !>(~))
    ;<  stopped=(list card)  bind:m  (do-response wire.request fallback-failed)
    =/  attempt  (only-span stopped 'harness.model.attempt')
    (ex-equal !>((~(got by (my data.attempt)) 'fallback_reason')) !>([%s 'output_streamed']))
  ==
++  send-private
  (do-poke %harness-action !>(`action:h`[%send 'fixture' 'private']))
++  test-turn-completes-without-queuing-telemetry-for-an-absent-sink
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.9.17 fallback-fixture)
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  sent=(list card)  bind:m  send-private
  =/  request  (snag 0 (requests sent))
  ;<  done=(list card)  bind:m  (do-response wire.request private-reply)
  ;<  saved=vase  bind:m  get-save
  =/  s  !<(current-state saved)
  =/  view  (play:hl log:(~(got by sessions.s) 'fixture'))
  ;<  ~  bind:m  (ex-equal !>((rear items.view)) !>(`item:h`[%assistant 'PRIVATE_REPLY' ~]))
  %+  ex-equal
    !>((skim (weld sent done) |=(c=card ?=([%pass * %agent [@ %logs] *] c))))
  !>(~)
++  test-peer-tool-result-logs-only-the-observing-ship
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fallback-fixture
  =.  defaults.s  defaults.s(tools ~[%peers])
  =.  sessions.s  (my ~[['fixture' [~[[%config-replaced (pin:hl defaults.s)]] 0]]])
  =.  peers.s  (my ~[[~nec [~[%peers] ~ 0 ~]]])
  ;<  ~  bind:m  (setup ~2026.9.17 s)
  ;<  sent=(list card)  bind:m  send-private
  =/  primary  (snag 0 (requests sent))
  =/  body
    '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"","tool_calls":[{"id":"call","type":"function","function":{"name":"ask_peer","arguments":"{\\"ship\\":\\"~nec\\",\\"prompt\\":\\"Hello\\"}"}}]}}],"usage":{"prompt_tokens":4,"completion_tokens":1}}'
  ;<  calls=(list card)  bind:m
    %+  do-response  wire.primary
    [%finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
  =/  ask  (need (find-effect calls))
  ;<  *  bind:m  (do-poke %harness-effect ask)
  ;<  saved=vase  bind:m  get-save
  =/  pending  ~(tap by asks:!<(current-state saved))
  ?>  ?=([* ~] pending)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s2))))
  ;<  *  bind:m  send-private
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s3))))
  ;<  cards=(list card)  bind:m
    %-  (do-as ~nec)
    (do-poke %harness-a2a-0 !>(`a2a:h`[%answer p.i.pending [%& 'Peer reply']]))
  =/  model  (only-span calls 'harness.model.attempt')
  =/  tool  (only-span cards 'harness.tool.execution')
  ;<  ~  bind:m  (ex-equal !>([trace-id.tool parent.tool]) !>([trace-id.model parent.model]))
  ;<  ~  bind:m  (ex-equal !>((sub finish.tool start.tool)) !>(~s5))
  =/  sources
    %+  murn  (reports cards)
    |=  a=a-log:l
    ?.  ?=(%log -.a)  ~
    =/  data  (my data.a)
    ?.  =(`[%s 'ask_peer'] (~(get by data) 'tool'))  ~
    `(~(got by data) 'src')
  (ex-equal !>(sources) !>(`(list json)`~[[%s '~zod']]))
++  find-effect
  |=  cards=(list card)
  ^-  (unit vase)
  ?~  cards  ~
  ?.  ?=([%pass [%aski *] %agent * %poke %harness-effect *] i.cards)  $(cards t.cards)
  `+127.i.cards
::  Fallback fixture, as in harness-model-routing: a primary model with one
::  backup, and a rate-limited response.
::
++  requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn
    cards
  |=  c=card
  ^-((unit http-card:renew) ?:(?=([%pass [%llm *] %arvo %i %request *] c) `c ~))
++  fallback-fixture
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
++  fallback-failed
  ^-  client-response:iris
  [%finished [429 ~] `['application/json' (as-octs:mimes:html '{"error":"limited"}')]]
::  A completed turn's record carries exactly these fields, with the logs
::  library's source ship, the hashed session and the trace ahead of them,
::  and says whether the conversation is a schedule's run. The schedule is
::  paused, so loading starts no run of it.
::
++  test-a-completed-turn-reports-its-steps-and-whether-it-is-scheduled
  =/  case
    |=  scheduled=?
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    =/  saved  fallback-fixture
    =/  job=schedule:c  *schedule:c
    =.  job  job(run-sid 'fixture', state %paused, next ~2100.1.1)
    =?  schedules.saved  scheduled  (my ~[[0v1 job]])
    ;<  ~  bind:m  (setup ~2026.9.17 saved)
    ;<  sent=(list card)  bind:m  send-private
    ;<  completed=(list card)  bind:m
      (do-response wire:(snag 0 (requests sent)) private-reply)
    =/  records
      (skim (told:observed completed) |=([name=@t *] =('harness.turn.completed' name)))
    ?>  ?=([* ~] records)
    ;<  ~  bind:m
      %+  ex-equal
        !>  ~(tap in ~(key by fields.i.records))
      !>  %~  tap  in
          %-  silt
          ^-  (list @t)
          :~  'src'  'session'  'trace_id'  'request'  'prompt_tokens'
              'completion_tokens'  'stop'  'steps'  'at_limit'  'scheduled'
          ==
    (ex-equal !>((progress-of:observed 'harness.turn.completed' completed)) !>(~[[1 | scheduled]]))
  (weld (case |) (case &))
++  test-settled-turn-and-model-attempt-carry-tokens-surface-and-recovery
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fallback-fixture
  =.  defaults.s  defaults.s(tools ~[%calculate])
  =.  sessions.s  (my ~[['fixture' [~[[%config-replaced (pin:hl defaults.s)]] 0]]])
  ;<  ~  bind:m  (setup ~2026.9.17 s)
  =/  rpc  '{"jsonrpc":"2.0","id":1,"method":"session/prompt","params":{"sessionId":"fixture","prompt":[{"type":"text","text":"Compute"}]}}'
  =/  update=update:v1:ac  [%messages 'client' %agent ~[[1 ~2026.9.17 rpc]]]
  ;<  sent=(list card)  bind:m  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
  =/  req1  (snag 0 (requests sent))
  =/  bad-tool
    '{"provider":"Fireworks","choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"","tool_calls":[{"id":"c1","type":"function","function":{"name":"calculate","arguments":"{\\"expr\\":\\"1/0\\"}"}}]}}],"usage":{"prompt_tokens":100,"prompt_tokens_details":{"cached_tokens":60,"cache_write_tokens":5},"cost":0.003,"completion_tokens":10}}'
  ;<  step1=(list card)  bind:m
    %+  do-response  wire.req1
    [%finished [200 ~] `['application/json' (as-octs:mimes:html bad-tool)]]
  =/  req2  (snag 0 (requests step1))
  =/  good-tool
    '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"","tool_calls":[{"id":"c2","type":"function","function":{"name":"calculate","arguments":"{\\"operation\\":\\"sum\\",\\"values\\":[1,1]}"}}]}}],"usage":{"prompt_tokens":130,"completion_tokens":12}}'
  ;<  step2=(list card)  bind:m
    %+  do-response  wire.req2
    [%finished [200 ~] `['application/json' (as-octs:mimes:html good-tool)]]
  =/  req3  (snag 0 (requests step2))
  ;<  done=(list card)  bind:m  (do-response wire.req3 private-reply)
  =/  attempt1  (only-span step1 'harness.model.attempt')
  =/  tool1  (only-span step1 'harness.tool.execution')
  =/  root  (only-span done 'harness.turn')
  =/  a1  (my data.attempt1)
  =/  a2  (my data:(only-span step2 'harness.model.attempt'))
  =/  estimate  (div (add 3 p:(need body.request.req1)) 4)
  ;<  ~  bind:m
    (ex-equal !>((~(got by a1) 'estimated_input_tokens')) !>((numb:enjs:format estimate)))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'request_kind')) !>([%s 'turn']))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'pruned_bytes')) !>([%n '0']))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'cache_read_tokens')) !>([%n '60']))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'cache_write_tokens')) !>([%n '5']))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'uncached_input_tokens')) !>([%n '40']))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'cost_usd')) !>([%n '0.003']))
  ;<  ~  bind:m  (ex-equal !>((~(has by a2) 'cache_read_tokens')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(has by a2) 'cost_usd')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'provider')) !>(`json`[%s 'openrouter']))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'inference_provider')) !>(`json`[%s 'Fireworks']))
  ;<  ~  bind:m  (ex-equal !>((~(has by a2) 'inference_provider')) !>(|))
  =/  t1  (my data.tool1)
  =/  r  (my data.root)
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'prompt_tokens')) !>(`json`[%n '100']))
  ;<  ~  bind:m  (ex-equal !>((~(got by a1) 'completion_tokens')) !>(`json`[%n '10']))
  ;<  ~  bind:m  (ex-equal !>((~(got by t1) 'outcome')) !>(`json`[%s 'error']))
  ;<  ~  bind:m  (ex-equal !>((~(got by t1) 'model')) !>(`json`[%s 'primary']))
  ;<  ~  bind:m  (ex-equal !>((~(has by t1) 'error_kind')) !>(&))
  =/  diagnostic  (~(got by t1) 'error_message')
  ;<  ~  bind:m  (ex-equal !>((~(got by t1) 'otel_log_event')) !>([%s 'harness.tool.error']))
  ;<  ~  bind:m  (ex-equal !>((~(has by a1) 'otel_log_event')) !>(|))
  ?>  ?=(%s -.diagnostic)
  ;<  ~  bind:m  (ex-equal !>((contains:failure p.diagnostic 'calculate needs operation')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((~(has by r) 'error_message')) !>(|))
  =/  t2  (my data:(only-span step2 'harness.tool.execution'))
  ;<  ~  bind:m  (ex-equal !>((~(has by t2) 'error_message')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(got by r) 'total_prompt_tokens')) !>(`json`[%n '240']))
  ;<  ~  bind:m  (ex-equal !>((~(got by r) 'total_completion_tokens')) !>(`json`[%n '27']))
  ;<  ~  bind:m  (ex-equal !>((~(got by r) 'model_attempts')) !>(`json`[%n '3']))
  ;<  ~  bind:m  (ex-equal !>((~(got by r) 'tool_errors')) !>(`json`[%n '1']))
  ;<  ~  bind:m  (ex-equal !>((~(got by r) 'tool_recovery')) !>(`json`[%s 'self_recovered']))
  ;<  ~  bind:m  (ex-equal !>((~(got by r) 'surface')) !>(`json`[%s 'acp']))
  ;<  ~  bind:m  (ex-equal !>((~(got by r) 'actor_role')) !>(`json`[%s 'owner']))
  (ex-equal !>((~(got by r) 'is_subagent')) !>(`json`[%b |]))
++  test-summary-usage-belongs-to-its-own-attempt
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fallback-fixture
  =/  log=(list event:h)
    :~  [%llm-completed 0 %stop [0 0] [%assistant (rap 3 (reap 40 'Earlier answer with project detail. ')) ~]]
        [%input-admitted [%user 'Earlier question']]
        [%config-replaced (pin:hl defaults.s)]
    ==
  =.  sessions.s  (my ~[['fixture' [log 1]]])
  ;<  ~  bind:m  (setup ~2026.9.17 s)
  ;<  sent=(list card)  bind:m  send-private
  =/  reject  '{"error":{"code":"context_length_exceeded"}}'
  ;<  compacting=(list card)  bind:m
    %+  do-response  wire:(snag 0 (requests sent))
    [%finished [400 ~] `['application/json' (as-octs:mimes:html reject)]]
  =/  summary  (snag 0 (requests compacting))
  =/  body
    %+  rap  3
    :~  '{"choices":[{"message":{"role":"assistant","content":"Summary."},"finish_reason":"stop"}],'
        '"provider":"Fireworks","usage":{"prompt_tokens":100,"completion_tokens":1,'
        '"prompt_tokens_details":{"cached_tokens":0}}}'
    ==
  ;<  retried=(list card)  bind:m
    %+  do-response  wire.summary
    [%finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
  =/  data  (my data:(only-span retried 'harness.model.attempt'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'request_kind')) !>([%s 'compaction']))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'cache_read_tokens')) !>([%n '0']))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'inference_provider')) !>([%s 'Fireworks']))
  ;<  ~  bind:m  (ex-equal !>((~(has by data) 'pruned_bytes')) !>(|))
  ;<  done=(list card)  bind:m  (do-response wire:(snag 0 (requests retried)) private-reply)
  =/  turn  (my data:(only-span done 'harness.model.attempt'))
  ;<  ~  bind:m  (ex-equal !>((~(got by turn) 'request_kind')) !>([%s 'turn']))
  (ex-equal !>((~(has by turn) 'cache_read_tokens')) !>(|))
++  test-heartbeat-wake-emits-readiness-and-rearms
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  t0=@da  ~2026.9.17
  =/  config=binding:hh  ['fixture' 'room' 'fixture' ~['alice'] &]
  =/  saved  fallback-fixture
  =.  bindings.hands.saved  (my ~[['old' config(enabled |)] ['keep' config]])
  =/  ask
    |=  =action:hh
    (do-poke %harness-hand !>(`request:hh`[-.action action]))
  =/  digest  (archive-digest:hd hands.saved 'old')
  ;<  ~  bind:m  (setup t0 saved)
  ;<  *  bind:m  (ask [%bind 'added' config])
  ;<  *  bind:m  (ask [%bind 'added' config])
  ;<  *  bind:m  (ask [%register config])
  ;<  *  bind:m  (ask [%enable 'added' |])
  =/  due=@da  (add t0 ~h1)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now due)))
  ;<  caz=(list card)  bind:m
    (do-arvo /telemetry/heartbeat/(scot %da due) [%behn %wake ~])
  =/  beats
    (skim (told:observed caz) |=([name=@t *] =('harness.heartbeat' name)))
  ?>  ?=([* ~] beats)
  =/  next=@da  (add due ~h1)
  =/  rearmed
    (skim caz |=(=card =(card [%pass /telemetry/heartbeat/(scot %da next) %arvo %b %wait next])))
  ;<  ~  bind:m  (ex-equal !>((~(got by fields.i.beats) 'provider_configured')) !>(`json`[%b &]))
  ;<  ~  bind:m  (ex-equal !>((~(got by fields.i.beats) 'active_schedules')) !>(`json`[%n '0']))
  ;<  ~  bind:m  (ex-equal !>((~(got by fields.i.beats) 'bindings')) !>(`json`[%n '4']))
  ;<  ~  bind:m  (ex-equal !>((lent rearmed)) !>(1))
  ;<  *  bind:m  (ask [%remove 'keep'])
  ;<  *  bind:m  (ask [%retire 'old' digest 'archive'])
  ;<  *  bind:m  (ask [%retire 'old' digest 'archive'])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now next)))
  ;<  later=(list card)  bind:m
    (do-arvo /telemetry/heartbeat/(scot %da next) [%behn %wake ~])
  =/  after  (skim (told:observed later) |=([name=@t *] =('harness.heartbeat' name)))
  ?>  ?=([* ~] after)
  (ex-equal !>((~(got by fields.i.after) 'bindings')) !>(`json`[%n '2']))
--
