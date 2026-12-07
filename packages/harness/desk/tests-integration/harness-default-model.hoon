::  A session without model settings of its own uses the defaults' at each
::  request; one with them keeps them. The full head runs against fixture
::  Iris responses; emitted requests are inspected, never delivered.
/-  h=harness, hh=harness-hand, c=harness-cron, *harness-store, renew=harness-oauth, ac=acp,
    hosted=harness-hosted, l=logs
/+  *test-agent, policy=harness-defaults, hl=harness, j=harness-workspace-json,
    command=harness-command
/=  head  /app/harness
|%
++  t0  ~2026.9.17
++  setup
  |=  saved=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
++  get-log
  =/  m  (mare ,(list event:h))
  ^-  form:m
  ;<  saved=current-state  bind:m  get-state
  (pure:m log:(~(got by sessions.saved) 'fixture'))
::  The session as its next request sees it.
++  get-head
  |=  sid=@t
  =/  m  (mare ,view:h)
  ^-  form:m
  ;<  =cage  bind:m  (got-peek /x/head/[sid])
  (pure:m view:!<([revision=@ud =view:h next=(unit step:h)] q.cage))
++  do-send
  |=  text=@t
  (do-poke %harness-action !>(`action:h`[%send 'fixture' text]))
++  set-defaults
  (do-poke %harness-action !>(`action:h`[%defaults changed]))
++  do-rpc
  |=  [id=@ud method=@t params=@t]
  =/  frame
    %+  rap  3
    :~  '{"jsonrpc":"2.0","id":'  (scot %ud id)  ',"method":"'  method
        '","params":'  params  '}'
    ==
  =/  =update:v1:ac  [%messages 'client' %agent ~[[id t0 frame]]]
  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
::  The result of the JSON-RPC reply among .cards.
++  result
  |=  cards=(list card)
  ^-  json
  =/  replies
    %+  murn  cards
    |=  =card
    ^-  (unit json)
    ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
    =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
    =/  action  !<(action:v1:ac data)
    ?>  ?=(%send -.action)
    =/  reply  (need (de:json:html payload.action))
    ?~((get:j reply 'id') ~ `reply)
  (need (get:j (snag 0 replies) 'result'))
::  The error of the JSON-RPC reply among .cards.
++  result-error
  |=  cards=(list card)
  ^-  json
  =/  replies
    %+  murn  cards
    |=  =card
    ^-  (unit json)
    ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
    =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
    =/  action  !<(action:v1:ac data)
    ?>  ?=(%send -.action)
    =/  reply  (need (de:json:html payload.action))
    ?~((get:j reply 'id') ~ `reply)
  (need (get:j (snag 0 replies) 'error'))
++  requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn
    cards
  |=  c=card
  ^-((unit http-card:renew) ?:(?=([%pass [%llm *] %arvo %i %request *] c) `c ~))
++  body
  |=  c=http-card:renew
  =/  octs  (need body.request.c)
  (need (de:json:html q.octs))
++  model-sent
  |=  c=http-card:renew
  (string:j (body c) 'model')
++  failed
  ^-  client-response:iris
  [%finished [429 ~] `['application/json' (as-octs:mimes:html '{"error":"limited"}')]]
::  OpenRouter, so that zero-data-retention shows in the request.
++  base
  ^-  config:h
  =/  cfg  builtin-config:policy
  %=  cfg
    url  'https://openrouter.ai/api/v1/chat/completions'
    model  'first'
    zdr  |
    fallbacks  ~[['openrouter' 'first-backup']]
    system  'Default system.'
    tools  ~
  ==
++  changed
  ^-  config:h
  =/  cfg  base
  %=  cfg
    model  'second'
    zdr  &
    fallbacks  ~[['openrouter' 'second-backup']]
    max-context  99.000
    system  'Changed default system.'
  ==
++  following
  ^-  session-config:h
  [~ 'Session system.' ~[%web]]
++  pinned
  ^-  session-config:h
  =/  cfg  base
  =/  own  (pin:hl cfg(model 'old', fallbacks ~[['openrouter' 'old-backup']]))
  own(system 'Session system.', tools ~[%web])
++  fixture
  |=  own=session-config:h
  ^-  current-state
  =/  s  *current-state
  %=  s
    defaults  base
    local-mcp-seen  1
    welcome-seen  1
    provider-keys  (my ~[['openrouter' 'fixture-key']])
    sessions  (my ~[['fixture' [~[[%config-replaced own]] 0]]])
  ==
::  Sends a turn, fails it once, and gives the primary and fallback requests.
++  turn-and-fallback
  =/  m  (mare ,[http-card:renew http-card:renew])
  ^-  form:m
  ;<  sent=(list card)  bind:m  (do-send 'Reply with hello')
  =/  primary  (snag 0 (requests sent))
  ;<  retried=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  (pure:m [primary (snag 0 (requests retried))])
++  zdr-routing
  `(need (de:json:html '{"zdr":true,"data_collection":"deny"}'))
::
++  test-a-session-without-its-own-model-uses-a-changed-default-on-its-next-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  before=(list event:h)  bind:m  get-log
  ;<  *  bind:m  set-defaults
  ;<  after=(list event:h)  bind:m  get-log
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  ;<  ~  bind:m  (ex-equal !>(after) !>(before))
  ;<  ~  bind:m  (ex-equal !>((model-sent primary)) !>('second'))
  ;<  ~  bind:m  (ex-equal !>((model-sent backup)) !>('second-backup'))
  (ex-equal !>((get:j (body primary) 'provider')) !>(zdr-routing))
::
++  test-an-unpinned-session-keeps-its-own-instructions-and-tools
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  *  bind:m  set-defaults
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(own.view) !>(following))
  ;<  ~  bind:m  (ex-equal !>(model.config.view) !>('second'))
  ;<  ~  bind:m  (ex-equal !>(max-context.config.view) !>(99.000))
  ;<  ~  bind:m  (ex-equal !>(system.config.view) !>('Session system.'))
  (ex-equal !>(tools.config.view) !>(`(list tool-grant:h)`~[%web]))
::
++  test-model-command-pins-and-a-later-default-change-does-not-move-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  *  bind:m  (do-send '/model chosen')
  ;<  log=(list event:h)  bind:m  get-log
  ;<  *  bind:m  set-defaults
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  =/  recorded
    %+  murn  log
    |=(e=event:h ?.(?=(%config-replaced -.e) ~ `config.e))
  ::  The settings in use when it was set come with the model.
  =/  cfg  base
  =/  own  (pin:hl cfg(model 'chosen', max-context fallback-context:policy))
  ;<  ~  bind:m  (ex-equal !>((snag 0 recorded)) !>(own(system 'Session system.', tools ~[%web])))
  ;<  ~  bind:m  (ex-equal !>((model-sent primary)) !>('chosen'))
  ;<  ~  bind:m  (ex-equal !>((model-sent backup)) !>('first-backup'))
  ::  Its own model stays, but the default's zero data retention reaches it.
  ;<  ~  bind:m  (ex-equal !>((get:j (body primary) 'provider')) !>(zdr-routing))
  (ex-equal !>((get:j (body backup) 'provider')) !>(zdr-routing))
::
++  test-model-default-follows-later-defaults-with-their-fallbacks-and-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  *  bind:m  (do-send '/model default')
  ;<  *  bind:m  set-defaults
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(own.view) !>(following))
  ;<  ~  bind:m  (ex-equal !>((model-sent primary)) !>('second'))
  ;<  ~  bind:m  (ex-equal !>((model-sent backup)) !>('second-backup'))
  (ex-equal !>((get:j (body primary) 'provider')) !>(zdr-routing))
::
++  test-use-default-model-unpins-as-model-default-does
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  replied=(list card)  bind:m
    (do-rpc 1 'harness/session/use-default-model' '{"sessionId":"fixture"}')
  ;<  *  bind:m  set-defaults
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  ;<  view=view:h  bind:m  (get-head 'fixture')
  =/  reply  (result replied)
  ;<  ~  bind:m  (ex-equal !>(own.view) !>(following))
  ;<  ~  bind:m  (ex-equal !>((get:j reply 'model')) !>(`(unit json)`~))
  ;<  ~  bind:m  (ex-equal !>((model-sent primary)) !>('second'))
  (ex-equal !>((model-sent backup)) !>('second-backup'))
::  A client that reads the record, changes the tools and sends it back
::  leaves the session following the defaults. Sending it back with only a
::  new model pins it to the settings in use with that model, as /model does.
::
++  test-configure-pins-only-with-model-fields
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  read=(list card)  bind:m  (do-rpc 1 'harness/session/config' '{"sessionId":"fixture"}')
  =/  record  (result read)
  ?>  ?=(%o -.record)
  =/  changed-tools  (~(put by p.record) 'tools' [%a ~[[%s 'skills']]])
  =/  params
    |=  record=json
    (en:json:html (pairs:enjs:format ~[['sessionId' %s 'fixture'] ['config' record]]))
  ;<  *  bind:m  (do-rpc 2 'harness/session/configure' (params [%o changed-tools]))
  ;<  rewritten=view:h  bind:m  (get-head 'fixture')
  =/  with-model  (~(put by changed-tools) 'model' [%s 'configured'])
  ;<  *  bind:m  (do-rpc 3 'harness/session/configure' (params [%o with-model]))
  ;<  configured=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>((get:j record 'model')) !>(`(unit json)`~))
  =/  in-use  (pairs:enjs:format ~[['url' %s url:base] ['model' %s 'first']])
  ;<  ~  bind:m  (ex-equal !>((get:j record 'model-in-use')) !>(`(unit json)`[~ in-use]))
  =/  own  following
  ;<  ~  bind:m  (ex-equal !>(own.rewritten) !>(own(tools ~[%skills])))
  =/  cfg  base
  =/  pinned  (model-of:hl cfg(model 'configured', max-context fallback-context:policy))
  (ex-equal !>(own.configured) !>(own(model `pinned, tools ~[%skills])))
::  Headers belong to the endpoint they were set for. Sending the record
::  back with another url and no headers is refused; with headers, nothing
::  else of the old endpoint comes along.
::
++  test-a-configure-call-that-changes-the-endpoint-does-not-carry-the-old-endpoints-headers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  headers.defaults.saved  ~[['authorization' 'Bearer first-host']]
  ;<  ~  bind:m  (setup saved)
  ;<  read=(list card)  bind:m  (do-rpc 1 'harness/session/config' '{"sessionId":"fixture"}')
  =/  record  (result read)
  ?>  ?=(%o -.record)
  =/  params
    |=  record=json
    (en:json:html (pairs:enjs:format ~[['sessionId' %s 'fixture'] ['config' record]]))
  =/  moved  (~(put by p.record) 'url' [%s 'https://other.example/v1/chat/completions'])
  =.  moved  (~(put by moved) 'model' [%s 'other-model'])
  =.  moved  (~(put by moved) 'max-context' (numb:enjs:format 64.000))
  ;<  refused=(list card)  bind:m  (do-rpc 2 'harness/session/configure' (params [%o moved]))
  ;<  unchanged=view:h  bind:m  (get-head 'fixture')
  =.  moved  (~(put by moved) 'headers' [%a ~])
  ;<  *  bind:m  (do-rpc 3 'harness/session/configure' (params [%o moved]))
  ;<  configured=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(?=(^ (get:j (result-error refused) 'code'))) !>(&))
  ;<  ~  bind:m  (ex-equal !>(own.unchanged) !>(following))
  =/  expected=model-settings:h
    [| ~ 'https://other.example/v1/chat/completions' 'other-model' ~ 64.000]
  (ex-equal !>(model.own.configured) !>(`(unit model-settings:h)`[~ expected]))
::  A complete call is taken as written, as before model fields could be
::  left out: leaving out fallbacks and zdr clears them, even for the same
::  endpoint.
::
++  test-a-complete-configure-call-that-leaves-out-fallbacks-clears-them
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  pinned
  ?>  ?=(^ model.own)
  =.  model.own  `u.model.own(zdr &)
  ;<  ~  bind:m  (setup (fixture own))
  =/  config
    %-  pairs:enjs:format
    :~  ['url' %s url:base]
        ['model' %s 'old']
        ['headers' [%a ~]]
        ['max-context' (numb:enjs:format 64.000)]
        ['system' %s 'Session system.']
        ['tools' [%a ~[[%s 'web']]]]
    ==
  =/  params
    (en:json:html (pairs:enjs:format ~[['sessionId' %s 'fixture'] ['config' config]]))
  ;<  *  bind:m  (do-rpc 1 'harness/session/configure' params)
  ;<  configured=view:h  bind:m  (get-head 'fixture')
  =/  expected=model-settings:h  [| ~ url:base 'old' ~ 64.000]
  (ex-equal !>(model.own.configured) !>(`(unit model-settings:h)`[~ expected]))
::  A turn is one input through every model and tool call to its answer.
::  The first model call fixes the model settings for all of them.
::
++  elsewhere
  ^-  config:h
  =/  cfg  base
  %=  cfg
    url  'https://example.test/v1/chat/completions'
    model  'elsewhere'
    fallbacks  ~
    zdr  |
  ==
++  reply
  |=  body=@t
  ^-  client-response:iris
  [%finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
++  calls-a-tool
  %-  reply
  '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"","tool_calls":[{"id":"fetch","type":"function","function":{"name":"http_fetch","arguments":"{\\"url\\":\\"https://example.test/page\\"}"}}]}}],"usage":{"prompt_tokens":4,"completion_tokens":1}}'
++  answers
  %-  reply
  '{"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"done"}}],"usage":{"prompt_tokens":4,"completion_tokens":1}}'
++  tool-requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn  cards
  |=  c=card
  ^-((unit http-card:renew) ?:(?=([%pass [%tool-2 *] %arvo %i %request *] c) `c ~))
::  Sends a turn whose model calls a tool, runs .change while the tool is out,
::  finishes the tool and the turn, then sends the next turn. Gives the
::  turn's first and second model requests and the next turn's first.
++  turn-around
  |=  change=(form-raw (list card))
  =/  m  (mare ,[http-card:renew http-card:renew http-card:renew])
  ^-  form:m
  ;<  sent=(list card)  bind:m  (do-send 'Fetch the page')
  =/  first  (snag 0 (requests sent))
  ;<  called=(list card)  bind:m  (do-arvo wire.first [%iris %http-response calls-a-tool])
  =/  tool  (snag 0 (tool-requests called))
  ;<  *  bind:m  change
  ;<  fetched=(list card)  bind:m
    (do-arvo wire.tool [%iris %http-response (reply 'The page.')])
  =/  second  (snag 0 (requests fetched))
  ;<  *  bind:m  (do-arvo wire.second [%iris %http-response answers])
  ;<  next=(list card)  bind:m  (do-send 'Again')
  (pure:m [first second (snag 0 (requests next))])
++  test-a-turn-keeps-the-default-it-started-on-until-it-ends
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  [first=http-card:renew second=http-card:renew next=http-card:renew]  bind:m
    %-  turn-around
    (do-poke %harness-action !>(`action:h`[%defaults elsewhere]))
  ;<  ~  bind:m  (ex-equal !>((model-sent first)) !>('first'))
  ;<  ~  bind:m  (ex-equal !>(url.request.second) !>(url:base))
  ;<  ~  bind:m  (ex-equal !>((model-sent second)) !>('first'))
  ;<  ~  bind:m  (ex-equal !>(url.request.next) !>(url:elsewhere))
  (ex-equal !>((model-sent next)) !>('elsewhere'))
++  test-a-turn-keeps-its-model-when-configure-changes-it-mid-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  =/  params  '{"sessionId":"fixture","config":{"model":"reconfigured","system":"Session system.","tools":["web"]}}'
  ;<  [first=http-card:renew second=http-card:renew next=http-card:renew]  bind:m
    (turn-around (do-rpc 1 'harness/session/configure' params))
  ;<  ~  bind:m  (ex-equal !>((model-sent first)) !>('old'))
  ;<  ~  bind:m  (ex-equal !>((model-sent second)) !>('old'))
  (ex-equal !>((model-sent next)) !>('reconfigured'))
::  A retry while the turn still waits on its tool restarts nothing, so it
::  does not begin a new turn.
::
++  reconfigure-and-retry
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  params  '{"sessionId":"fixture","config":{"model":"reconfigured","system":"Session system.","tools":["web"]}}'
  ;<  *  bind:m  (do-rpc 1 'harness/session/configure' params)
  (do-poke %harness-action !>(`action:h`[%retry 'fixture']))
++  test-a-retry-during-a-tool-wait-does-not-begin-a-new-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  [first=http-card:renew second=http-card:renew next=http-card:renew]  bind:m
    (turn-around reconfigure-and-retry)
  ;<  ~  bind:m  (ex-equal !>((model-sent second)) !>('old'))
  (ex-equal !>((model-sent next)) !>('reconfigured'))
::  Mid-turn, a client reads the new choice as the session's own and the
::  turn's model as the one in use.
::
++  test-a-read-during-a-turn-shows-the-new-choice-and-the-turns-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  sent=(list card)  bind:m  (do-send 'Fetch the page')
  =/  first  (snag 0 (requests sent))
  ;<  *  bind:m  (do-arvo wire.first [%iris %http-response calls-a-tool])
  =/  params  '{"sessionId":"fixture","config":{"model":"reconfigured","system":"Session system.","tools":["web"]}}'
  ;<  *  bind:m  (do-rpc 1 'harness/session/configure' params)
  ;<  read=(list card)  bind:m  (do-rpc 2 'harness/session/config' '{"sessionId":"fixture"}')
  =/  record  (result read)
  ;<  ~  bind:m  (ex-equal !>((get:j record 'model')) !>(`(unit json)`[~ %s 'reconfigured']))
  =/  in-use  (need (get:j record 'model-in-use'))
  (ex-equal !>((get:j in-use 'model')) !>(`(unit json)`[~ %s 'old']))
::  A fork leaves the turn under way behind: its first request uses the
::  default in force.
::
++  test-a-fork-made-mid-turn-starts-on-the-current-default
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  sent=(list card)  bind:m  (do-send 'Fetch the page')
  =/  first  (snag 0 (requests sent))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%defaults elsewhere]))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork 'fixture' 'forked']))
  ;<  forked=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'forked' 'Continue here']))
  =/  fork-first  (snag 0 (requests forked))
  ;<  ~  bind:m  (ex-equal !>((model-sent first)) !>('first'))
  ;<  ~  bind:m  (ex-equal !>(url.request.fork-first) !>(url:elsewhere))
  (ex-equal !>((model-sent fork-first)) !>('elsewhere'))
::  A partial configure edits the session's choice, not the turn under way:
::  after a complete call to another endpoint, a model-only call keeps it.
::
++  configure-elsewhere-then-rename
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  complete
    %+  rap  3
    :~  '{"sessionId":"fixture","config":{"url":"https://example.test/v1/chat/completions",'
        '"model":"b-model","headers":[],"max-context":64000,'
        '"system":"Session system.","tools":["web"]}}'
    ==
  ;<  *  bind:m  (do-rpc 1 'harness/session/configure' complete)
  =/  partial  '{"sessionId":"fixture","config":{"model":"b-renamed","system":"Session system.","tools":["web"]}}'
  (do-rpc 2 'harness/session/configure' partial)
++  test-a-model-only-configure-mid-turn-keeps-the-endpoint-chosen-before-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  [first=http-card:renew second=http-card:renew next=http-card:renew]  bind:m
    (turn-around configure-elsewhere-then-rename)
  ;<  ~  bind:m  (ex-equal !>((model-sent second)) !>('old'))
  ;<  ~  bind:m  (ex-equal !>(url.request.next) !>('https://example.test/v1/chat/completions'))
  (ex-equal !>((model-sent next)) !>('b-renamed'))
::  The parent has asked for a subagent and waits for it.
::
++  parent-log
  ^-  (list event:h)
  =/  call=tool-call:h  ['call-1' 'run_subagent' '{"prompt":"Do it"}']
  :~  [%tool-requested 'call-1' 'run_subagent']
      [%llm-completed 0 %tool-calls [0 0] [%assistant '' ~[call]]]
      [%llm-requested 0 %turn]
      [%input-received [0v1 [%poke ~zod] `~zod ~ t0 [%user 'Delegate this.']]]
      =/  own  following
      [%config-replaced own(tools ~[%subagents %web])]
  ==
++  test-a-subagent-of-a-following-session-follows-too
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  ;<  ~  bind:m  (setup saved(sessions (my ~[['fixture' [parent-log 1]]])))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%spawn 'fixture' 'call-1' 'Do it' ~]))
  ;<  after=current-state  bind:m  get-state
  =/  child  (~(got by sessions.after) 'fixture--1--call-1')
  =/  recorded
    %+  murn  log.child
    |=(e=event:h ?.(?=(%config-replaced -.e) ~ `config.e))
  (ex-equal !>(model:(snag 0 recorded)) !>(`(unit model-settings:h)`~))
::  A peer's session takes the model the owner chose for it, else the
::  default's at each request.
::
++  test-peer-sessions-store-a-model-only-when-the-owner-chose-one
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  peers.saved
    (my ~[[~nec [~[%workspace] ~ 0 ~]] [~bus [~[%workspace] `'small' 0 ~]]])
  ;<  ~  bind:m  (setup saved)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(src ~nec)))
  ;<  *  bind:m  (do-poke %harness-a2a-0 !>(`a2a:h`[%ask 0v1 %text 'Do the work.']))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(src ~bus)))
  ;<  *  bind:m  (do-poke %harness-a2a-0 !>(`a2a:h`[%ask 0v2 %text 'Do the work.']))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(src ~zod)))
  ;<  nec=view:h  bind:m  (get-head 'peer--~nec')
  ;<  bus=view:h  bind:m  (get-head 'peer--~bus')
  ;<  ~  bind:m  (ex-equal !>(model.own.nec) !>(`(unit model-settings:h)`~))
  ;<  ~  bind:m  (ex-equal !>(model.config.nec) !>('first'))
  ;<  ~  bind:m  (ex-equal !>(?=(^ model.own.bus)) !>(&))
  (ex-equal !>(model.config.bus) !>('small'))
::  Every kind of conversation a reset meets, each with a model of its own
::  except 'following'. A reset puts back on the default an owner's DM and
::  a channel, direct sessions used or not, the seeded welcome, a fork, a
::  schedule's run and one a webhook posts into. A connected runner's
::  session, a peer's, a subagent, a rehearsal and a conversation of another
::  hand keep theirs, as does 'private', whose own settings have zero data
::  retention on while the default's do not; only it is counted as skipped,
::  though the peer has it on too.
::
++  reset-scope
  ^-  (list @t)
  ~['dm' 'room' 'direct' 'fresh' 'welcome' 'fork' 'schedule-0v1' 'hook']
++  kept-scope
  ^-  (list @t)
  :~  'runner'  'peer--~bus'  'child'  'rehearse--direct--call-8'
      'other-hand'  'private'  'following'
  ==
++  input
  |=  [id=@uv source=input-source:h actor=(unit @p)]
  ^-  event:h
  [%input-received [id source actor ~ t0 [%user 'Hello']]]
++  heard
  |=  [binding=@t hand=@t address=@t actor=@t]
  ^-  event:h
  (input 0v1 [%hand binding hand address 'heard' actor] ~)
::  A direct session with pinned instructions and a place suffix, whose turn
::  has used tokens and waits on a tool.
++  in-flight
  ^-  (list event:h)
  =/  call=tool-call:h  ['call-1' 'http_fetch' '{"url":"https://example.test/page"}']
  :~  [%tool-requested 'call-1' 'http_fetch']
      [%llm-completed 0 %tool-calls [7 3] [%assistant '' ~[call]]]
      [%llm-routed 0 (fill:hl pinned base)]
      [%llm-requested 0 %turn]
      (input 0v6 [%poke ~zod] `~zod)
      [%prompt-suffix 'Place suffix.']
      [%prompt-pinned &]
  ==
++  with
  |=  [own=session-config:h events=(list event:h)]
  ^-  session:h
  [(snoc events [%config-replaced own]) 1]
++  everyone
  ^-  current-state
  =/  s  (fixture pinned)
  =/  cfg  base
  =/  runner  (pin:hl cfg(url 'connected://laptop', model ''))
  =/  job=schedule:c  *schedule:c
  =.  sessions.s
    %-  my
    :~  ['dm' (with pinned ~[(heard 'dm' 'tlon' 'dm/~nec' '~nec')])]
        ['room' (with pinned ~[(heard 'room' 'tlon' 'chat/~lux/test' '~bus')])]
        ['direct' (with pinned in-flight)]
        ['fresh' (with pinned ~)]
        ['welcome' (with pinned ~[[%command-completed 0v0 'welcome' 'Welcome.']])]
        ['fork' (with pinned ~[[%forked 'direct' 1 ~ ~]])]
        ['schedule-0v1' (with pinned ~)]
        ['runner' (with runner ~)]
        ['peer--~bus' (with zdr-pinned ~[(input 0v2 [%peer ~bus 0v2] `~bus)])]
        ['child' (with pinned ~[(input 0v3 [%subagent 'direct' 'call-9'] ~)])]
        :-  'rehearse--direct--call-8'
        (with pinned ~[(input 0v4 [%rehearsal 'direct' 'call-8' 'skill'] ~)])
        ['hook' (with pinned ~[(input 0v5 [%webhook '/hook'] ~)])]
        ['other-hand' (with pinned ~[(heard 'other' 'fixture' 'room-x' 'alice')])]
        ['private' (with zdr-pinned ~)]
        ['following' (with following ~)]
    ==
  =.  bindings.hands.s
    %-  my
    :~  ['dm' ['tlon' 'dm/~nec' 'dm' ~['~nec'] &]]
        ['room' ['tlon' 'chat/~lux/test' 'room' ~['*'] &]]
        ['schedule-0v1' ['tlon' 'dm/~nec' 'schedule-0v1' ~['~nec'] &]]
        ['other' ['fixture' 'room-x' 'other-hand' ~['alice'] &]]
    ==
  =.  schedules.s  (my ~[[0v1 job(run-sid 'schedule-0v1', sid 'dm', state %paused)]])
  s
++  logs
  |=  [saved=current-state sids=(list @t)]
  ^-  (list (list event:h))
  (turn sids |=(sid=@t log:(~(got by sessions.saved) sid)))
::  The models the next requests of .sids would use.
++  heads
  |=  sids=(list @t)
  =/  m  (mare ,(list @t))
  ^-  form:m
  ?~  sids  (pure:m ~)
  ;<  view=view:h  bind:m  (get-head i.sids)
  ;<  rest=(list @t)  bind:m  (heads t.sids)
  (pure:m [model.config.view rest])
::  Whether .cards make any HTTP request, to a model or elsewhere.
++  requesting
  |=  cards=(list card)
  ^-  ?
  (lien cards |=(c=card ?=([%pass * %arvo %i %request *] c)))
++  reset-count
  |=  cards=(list card)
  ^-  (unit json)
  (get:j (result cards) 'conversationsReset')
::  The sessions whose events .cards publish, in order.
++  published
  |=  cards=(list card)
  ^-  (list @t)
  %+  murn  cards
  |=  c=card
  ^-  (unit @t)
  ?.  ?=([%give %fact * %harness-update *] c)  ~
  =/  [give=* fact=* paths=(list path) mark=* data=*]  c
  ?>  ?=([[%session @ ~] ~] paths)
  `i.t.i.paths
++  test-a-reset-puts-every-conversation-that-may-follow-on-the-default
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup everyone)
  ;<  before=current-state  bind:m  get-state
  ;<  replied=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  after=current-state  bind:m  get-state
  ;<  *  bind:m  set-defaults
  ;<  reset=(list @t)  bind:m  (heads reset-scope)
  ;<  kept=(list @t)  bind:m  (heads kept-scope)
  =/  unpinned
    %+  turn  (logs before reset-scope)
    |=  log=(list event:h)
    =/  own  config:(play:hl log)
    [`event:h`[%config-replaced own(model ~)] log]
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '8']))
  ;<  ~  bind:m  (ex-equal !>((skipped-count replied)) !>(`(unit json)`[~ %n '1']))
  ;<  ~  bind:m  (ex-equal !>((logs after reset-scope)) !>(unpinned))
  ::  One event each, in the order the sessions are visited.
  ;<  ~  bind:m
    %+  ex-equal  !>((published replied))
    !>((skim (turn ~(tap by sessions.before) |=([sid=@t *] sid)) |=(sid=@t ?=(^ (find ~[sid] reset-scope)))))
  ;<  ~  bind:m  (ex-equal !>((logs after kept-scope)) !>((logs before kept-scope)))
  ::  'direct' is waiting on a tool: its turn keeps the model it started on.
  =/  next=(list @t)  ~['second' 'second' 'old' 'second' 'second' 'second' 'second' 'second']
  ;<  ~  bind:m  (ex-equal !>(reset) !>(next))
  ;<  ~  bind:m  (ex-equal !>(kept) !>(`(list @t)`~['' 'old' 'old' 'old' 'old' 'old' 'second']))
  (ex-equal !>((requesting replied)) !>(|))
::  A reset records only the model: instructions and their pin, the place
::  suffix, tools, usage, the route of the request in flight and the tool
::  wait set are as they were.
::
++  apart-from-model
  |=  log=(list event:h)
  ^-  stored-view:h
  =/  view  (play:hl log)
  view(revision 0, model.config ~)
++  test-a-reset-changes-nothing-but-the-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup everyone)
  ;<  before=current-state  bind:m  get-state
  ;<  *  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  after=current-state  bind:m  get-state
  =/  apart
    |=  saved=current-state
    (turn (logs saved reset-scope) apart-from-model)
  =/  direct  (apart-from-model log:(~(got by sessions.after) 'direct'))
  ;<  ~  bind:m  (ex-equal !>((apart after)) !>((apart before)))
  ;<  ~  bind:m  (ex-equal !>(wait.direct) !>((sy ~['call-1'])))
  ;<  ~  bind:m  (ex-equal !>(route.direct) !>(`(unit [@ud config:h])`[~ 0 (fill:hl pinned base)]))
  ;<  ~  bind:m  (ex-equal !>([prompt-pinned prompt-suffix]:direct) !>([& `'Place suffix.']))
  (ex-equal !>(total.direct) !>(`usage:h`[7 3]))
::  The body of the command answer that heads .log.
++  answer
  |=  log=(list event:h)
  ^-  @t
  ?>  ?=([[%command-completed *] *] log)
  body.i.log
::  A turn waiting on a tool when the reset comes finishes on the model it
::  started on; the next turn uses the default.
::
++  test-a-turn-waiting-on-a-tool-during-a-reset-finishes-on-its-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  [first=http-card:renew second=http-card:renew next=http-card:renew]  bind:m
    (turn-around (do-rpc 1 'harness/models/reset' '{}'))
  ;<  ~  bind:m  (ex-equal !>((model-sent first)) !>('old'))
  ;<  ~  bind:m  (ex-equal !>((model-sent second)) !>('old'))
  (ex-equal !>((model-sent next)) !>('first'))
::  Sent from a conversation with a model of its own, the command resets it
::  too, and its answer comes after the reset.
::
++  test-model-default-all-resets-the-conversation-it-is-sent-from
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  sent=(list card)  bind:m  (do-send '/model default all confirm')
  ;<  log=(list event:h)  bind:m  get-log
  ;<  ~  bind:m  (ex-equal !>((answer log)) !>((reset:command 1 0 base)))
  ;<  ~  bind:m  (ex-equal !>((snag 1 log)) !>(`event:h`[%config-replaced following]))
  ;<  ~  bind:m  (ex-equal !>(`@tas`-:(snag 2 log)) !>(`@tas`%input-received))
  ;<  ~  bind:m  (ex-equal !>((slag 3 log)) !>(`(list event:h)`~[[%config-replaced pinned]]))
  (ex-equal !>((requesting sent)) !>(|))
::  The owner's local prompt in a conversation others speak in, a channel
::  here, is refused and changes nothing, preview or not.
::
++  test-model-default-all-is-refused-locally-in-a-channel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (refused-locally 'room' '/model default all')
  (refused-locally 'room' '/model default all confirm')
::  A session a webhook has posted into is not the owner's own, though no
::  hand binds it: the owner's local prompt there is refused too.
::
++  test-model-default-all-is-refused-locally-after-webhook-input
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (refused-locally 'hook' '/model default all')
  (refused-locally 'hook' '/model default all confirm')
++  refused-locally
  |=  [sid=@t text=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup everyone)
  ;<  before=current-state  bind:m  get-state
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%send sid text]))
  ;<  after=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.after) sid)
  ;<  ~  bind:m  (ex-equal !>((answer log)) !>(refused-reset:command))
  ;<  ~  bind:m  (ex-equal !>(`@tas`-:(snag 1 log)) !>(`@tas`%input-received))
  ;<  ~  bind:m  (ex-equal !>((slag 2 log)) !>(log:(~(got by sessions.before) sid)))
  %+  ex-equal
    !>((~(del by sessions.after) sid))
  !>((~(del by sessions.before) sid))
::
++  test-a-second-reset-records-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup everyone)
  ;<  *  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  once=current-state  bind:m  get-state
  ;<  again=(list card)  bind:m  (do-rpc 2 'harness/models/reset' '{}')
  ;<  twice=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((reset-count again)) !>(`(unit json)`[~ %n '0']))
  (ex-equal !>(sessions.twice) !>(sessions.once))
::  What a reset costs: conversations with a model of their own and 100
::  exchanges each.
::
++  crowd
  |=  count=@ud
  ^-  current-state
  =/  s  (fixture pinned)
  =/  history=(list event:h)
    %-  zing
    %+  reap  100
    ^-  (list event:h)
    :~  [%llm-completed 0 %stop [4 1] [%assistant 'An answer.' ~]]
        [%input-admitted [%user 'A question.']]
    ==
  =.  sessions.s
    %-  malt
    %+  turn  (gulf 1 count)
    |=(n=@ud [(cat 3 'conversation-' (scot %ud n)) (with pinned history)])
  s
++  test-a-reset-of-300-conversations
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (crowd 300))
  ;<  replied=(list card)  bind:m
    |=  =state
    ~>  %bout.[1 'perf-reset-300-conversations-of-200-events']
    ((do-rpc 1 'harness/models/reset' '{}') state)
  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '300']))
::  Zero data retention set in a conversation's own model settings is never
::  lowered by a reset: under a default without it the conversation keeps its
::  model, is counted apart, and its next request still carries it. Under a
::  default with it on, the conversation is reset.
::
++  zdr-pinned
  ^-  session-config:h
  =/  own  pinned
  ?>  ?=(^ model.own)
  own(model `u.model.own(zdr &))
++  skipped-count
  |=  cards=(list card)
  ^-  (unit json)
  (get:j (result cards) 'skippedZdr')
++  test-a-reset-keeps-zdr-a-conversation-set-when-the-default-has-it-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture zdr-pinned))
  ;<  replied=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  ;<  ~  bind:m  (ex-equal !>(own.view) !>(zdr-pinned))
  ;<  ~  bind:m  (ex-equal !>((model-sent primary)) !>('old'))
  ;<  ~  bind:m  (ex-equal !>((get:j (body primary) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '0']))
  (ex-equal !>((skipped-count replied)) !>(`(unit json)`[~ %n '1']))
::
++  test-a-reset-puts-a-zdr-conversation-on-a-default-with-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  (fixture zdr-pinned)
  ;<  ~  bind:m  (setup start(defaults changed))
  ;<  replied=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(model.own.view) !>(`(unit model-settings:h)`~))
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '1']))
  (ex-equal !>((skipped-count replied)) !>(`(unit json)`[~ %n '0']))
::  The preview changes nothing but its own conversation, where it records
::  the command and an answer with the numbers the confirmed reset then gives.
::
++  test-model-default-all-previews-what-confirm-then-does
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup everyone)
  ;<  before=current-state  bind:m  get-state
  ;<  previewed=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'fresh' '/model default all']))
  ;<  shown=current-state  bind:m  get-state
  ;<  *  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'fresh' '/model default all confirm']))
  ;<  after=current-state  bind:m  get-state
  =/  fresh  log:(~(got by sessions.shown) 'fresh')
  ;<  ~  bind:m  (ex-equal !>((answer fresh)) !>((preview-reset:command 8 1 base)))
  ;<  ~  bind:m  (ex-equal !>(`@tas`-:(snag 1 fresh)) !>(`@tas`%input-received))
  ;<  ~  bind:m  (ex-equal !>((slag 2 fresh)) !>(log:(~(got by sessions.before) 'fresh')))
  ;<  ~  bind:m
    %+  ex-equal  !>((~(del by sessions.shown) 'fresh'))
    !>((~(del by sessions.before) 'fresh'))
  ;<  ~  bind:m  (ex-equal !>((requesting previewed)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((answer log:(~(got by sessions.after) 'fresh')))
    !>((reset:command 8 1 base))
  %+  ex-equal
    !>((turn (logs after reset-scope) |=(log=(list event:h) model:config:(play:hl log))))
  !>((reap (lent reset-scope) `(unit model-settings:h)`~))
::  A dry run changes nothing and gives the numbers of the reset that
::  follows; a dryRun that is not a boolean is refused.
::
++  test-a-dry-run-changes-nothing-and-counts-as-the-reset-does
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup everyone)
  ;<  before=current-state  bind:m  get-state
  ;<  bad=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{"dryRun":"yes"}')
  ;<  dry=(list card)  bind:m  (do-rpc 2 'harness/models/reset' '{"dryRun":true}')
  ;<  counted=current-state  bind:m  get-state
  ;<  real=(list card)  bind:m  (do-rpc 3 'harness/models/reset' '{"dryRun":false}')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((get:j (result-error bad) 'code')) !>(`(unit json)`[~ %n '-32602']))
  ;<  ~  bind:m  (ex-equal !>(sessions.counted) !>(sessions.before))
  ;<  ~  bind:m  (ex-equal !>((requesting dry)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((result dry)) !>((result real)))
  ;<  ~  bind:m  (ex-equal !>((reset-count dry)) !>(`(unit json)`[~ %n '8']))
  (ex-equal !>(=(sessions.after sessions.before)) !>(|))
::  Each applied reset is told in telemetry once, with its counts and where
::  it came from, even when it changes nothing; a preview or a dry run is
::  not told.
::
++  told-resets
  |=  cards=(list card)
  ^-  (list log-data:l)
  %+  murn  cards
  |=  c=card
  ^-  (unit log-data:l)
  ?.  ?=([%pass [%telemetry ~] %agent * %poke %log-action-1 *] c)  ~
  =/  report  !<(a-log:l +127.c)
  ?.  ?=([%log [%tell *] *] report)  ~
  ?.  =(~[leaf+"harness.models.reset"] echo.event.report)  ~
  `data.report
++  told
  |=  [source=@t reset=@t zdr=@t]
  ^-  (list log-data:l)
  :~  :~  ['src' %s '~zod']
          ['source' %s source]
          ['conversations_reset' %n reset]
          ['skipped_zdr' %n zdr]
  ==  ==
++  do-hosted
  |=  [id=@t args=@t]
  %+  do-poke  %harness-hosted
  !>(`request:hosted`[id 'reset-models' (need (de:json:html args))])
++  test-an-applied-reset-is-told-once-with-its-counts-and-source
  ;:  weld
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup everyone)
    ;<  previewed=(list card)  bind:m
      (do-poke %harness-action !>(`action:h`[%send 'fresh' '/model default all']))
    ;<  confirmed=(list card)  bind:m
      (do-poke %harness-action !>(`action:h`[%send 'fresh' '/model default all confirm']))
    ;<  ~  bind:m  (ex-equal !>((told-resets previewed)) !>(`(list log-data:l)`~))
    (ex-equal !>((told-resets confirmed)) !>((told 'command' '8' '1')))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup everyone)
    ;<  dry=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{"dryRun":true}')
    ;<  real=(list card)  bind:m  (do-rpc 2 'harness/models/reset' '{}')
    ;<  again=(list card)  bind:m  (do-rpc 3 'harness/models/reset' '{}')
    ;<  ~  bind:m  (ex-equal !>((told-resets dry)) !>(`(list log-data:l)`~))
    ;<  ~  bind:m  (ex-equal !>((told-resets real)) !>((told 'acp' '8' '1')))
    (ex-equal !>((told-resets again)) !>((told 'acp' '0' '1')))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup everyone)
    ;<  dry=(list card)  bind:m  (do-hosted 'dry' '{"dryRun":true}')
    ;<  real=(list card)  bind:m  (do-hosted 'real' '{}')
    ;<  ~  bind:m  (ex-equal !>((told-resets dry)) !>(`(list log-data:l)`~))
    (ex-equal !>((told-resets real)) !>((told 'hosted' '8' '1')))
  ==
::  Zero data retention is required of a request when the conversation's
::  settings or the current defaults ask for it, wherever the request is
::  issued. What the conversation stores does not change.
::
++  with-zdr
  |=  on=?
  =/  cfg  base
  (do-poke %harness-action !>(`action:h`[%defaults cfg(zdr on)]))
++  own-zdr
  =/  m  (mare ,?)
  ^-  form:m
  ;<  view=view:h  bind:m  (get-head 'fixture')
  (pure:m zdr:(need model.own.view))
++  first-request
  |=  text=@t
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  ;<  sent=(list card)  bind:m  (do-send text)
  (pure:m (snag 0 (requests sent)))
++  ends
  |=  c=http-card:renew
  (do-arvo wire.c [%iris %http-response answers])
++  test-zdr-turned-on-mid-turn-reaches-the-request-after-a-tool-result
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  [first=http-card:renew second=http-card:renew next=http-card:renew]  bind:m
    (turn-around (with-zdr &))
  ;<  ~  bind:m  (ex-equal !>((get:j (body first) 'provider')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((model-sent second)) !>('old'))
  ;<  ~  bind:m  (ex-equal !>((get:j (body second) 'provider')) !>(zdr-routing))
  (ex-equal !>((get:j (body next) 'provider')) !>(zdr-routing))
++  test-a-fallback-after-zdr-was-turned-on-carries-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  primary=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  *  bind:m  (with-zdr &)
  ;<  retried=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  =/  backup  (snag 0 (requests retried))
  ;<  ~  bind:m  (ex-equal !>((get:j (body primary) 'provider')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((model-sent backup)) !>('old-backup'))
  (ex-equal !>((get:j (body backup) 'provider')) !>(zdr-routing))
::  The default's zero data retention changes no stored setting, a capacity
::  refresh included, so turning it off again ends it for a conversation
::  whose own setting is off, from its next turn.
::
++  test-zdr-from-the-default-leaves-a-conversations-own-setting-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture pinned)
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  loaded=(list card)  bind:m  (do-load head `!>(saved))
  =/  catalog
    %+  snag  0
    %+  murn  loaded
    |=  c=card
    ^-  (unit http-card:renew)
    ?:(?=([%pass [%model-context *] %arvo %i %request *] c) `c ~)
  ;<  before=?  bind:m  own-zdr
  ;<  *  bind:m
    (do-arvo wire.catalog [%iris %http-response (reply '{"data":[{"id":"old","context_length":32000}]}')])
  ;<  refreshed=view:h  bind:m  (get-head 'fixture')
  ;<  on=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  *  bind:m  (ends on)
  ;<  *  bind:m  (with-zdr |)
  ;<  off=http-card:renew  bind:m  (first-request 'Again')
  ;<  after=?  bind:m  own-zdr
  ;<  ~  bind:m  (ex-equal !>(before) !>(|))
  ;<  ~  bind:m  (ex-equal !>(max-context:(need model.own.refreshed)) !>(32.000))
  ;<  ~  bind:m  (ex-equal !>(zdr:(need model.own.refreshed)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((get:j (body on) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>((get:j (body off) 'provider')) !>(~))
  (ex-equal !>(after) !>(|))
::  A conversation that set zero data retention itself keeps it after the
::  default is turned off.
::
++  test-a-conversations-own-zdr-outlasts-the-default
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  pinned
  ?>  ?=(^ model.own)
  =.  model.own  `u.model.own(zdr &)
  =/  saved  (fixture own)
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (with-zdr |)
  ;<  sent=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  after=?  bind:m  own-zdr
  ;<  ~  bind:m  (ex-equal !>(after) !>(&))
  (ex-equal !>((get:j (body sent) 'provider')) !>(zdr-routing))
::  A conversation on a route that cannot carry zero data retention stops
::  when the default requires it, unless an OpenRouter fallback can take it.
::
++  on-anthropic
  |=  fallbacks=(list model-choice:h)
  ^-  session-config:h
  =/  cfg  base
  =/  own
    (pin:hl cfg(url 'https://api.anthropic.com/v1/messages', model 'claude-x', fallbacks fallbacks))
  own(system 'Session system.', tools ~[%web])
++  zdr-refusal
  'Zero data retention routing requires OpenRouter. Change the provider or privacy setting.'
++  test-a-conversation-off-openrouter-stops-when-the-default-requires-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture (on-anthropic ~))
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (setup saved)
  ;<  sent=(list card)  bind:m  (do-send 'Reply with hello')
  ;<  log=(list event:h)  bind:m  get-log
  ;<  after=?  bind:m  own-zdr
  ;<  ~  bind:m  (ex-equal !>((requests sent)) !>(~))
  ?>  ?=([[%halted *] *] log)
  ;<  ~  bind:m  (ex-equal !>(reason.i.log) !>(zdr-refusal))
  (ex-equal !>(after) !>(|))
++  test-a-conversation-off-openrouter-answers-through-an-openrouter-fallback
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture (on-anthropic ~[['openrouter' 'claude-backup']]))
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (setup saved)
  ;<  sent=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  ~  bind:m  (ex-equal !>(url.request.sent) !>(url:base))
  ;<  ~  bind:m  (ex-equal !>((model-sent sent)) !>('claude-backup'))
  (ex-equal !>((get:j (body sent) 'provider')) !>(zdr-routing))
::  /model default says so when it turns zero data retention off.
::
++  replies
  |=  log=(list event:h)
  ^-  (list @t)
  %+  murn  log
  |=(e=event:h ?.(?=(%command-completed -.e) ~ `body.e))
++  test-model-default-says-when-it-turns-zdr-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  pinned
  ?>  ?=(^ model.own)
  =.  model.own  `u.model.own(zdr &)
  ;<  ~  bind:m  (setup (fixture own))
  ;<  *  bind:m  (do-send '/model default')
  ;<  log=(list event:h)  bind:m  get-log
  ;<  sent=http-card:renew  bind:m  (first-request 'Reply with hello')
  =/  expected=(list @t)
    :~  %+  rap  3
        :~  'Using the default model, including later changes: openrouter / first'
            ' Zero data retention is now off here, as in the default.'
    ==  ==
  ;<  ~  bind:m  (ex-equal !>((replies log)) !>(expected))
  (ex-equal !>((get:j (body sent) 'provider')) !>(~))
--
