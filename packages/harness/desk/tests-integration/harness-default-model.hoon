::  A session without model settings of its own uses the defaults' at each
::  request; one with them keeps them. The full head runs against fixture
::  Iris responses; emitted requests are inspected, never delivered.
/-  h=harness, *harness-store, renew=harness-oauth, ac=acp, hosted=harness-hosted
/+  *test-agent, policy=harness-defaults, hl=harness, j=harness-workspace-json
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
++  provision-basic
  |=  model=@t
  (provision-preset model ~[['basic' %s 'included'] ['openrouter' %s 'personal']])
++  provision-preset
  |=  [model=@t keys=(list [@t json])]
  =/  preset
    %-  pairs:enjs:format
    :~  ['providerKeys' (pairs:enjs:format keys)]
        ['primary' (pairs:enjs:format ~[['provider' %s 'basic'] ['model' %s model]])]
        ['fallbacks' %a ~[(pairs:enjs:format ~[['provider' %s 'basic'] ['model' %s 'backup']])]]
    ==
  (do-poke %harness-hosted !>(`request:hosted`['fixture' 'provision' preset]))
++  test-hosted-default-rotates-and-uses-the-included-key-for-both-attempts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  *  bind:m  (provision-basic 'first')
  ;<  *  bind:m  (do-load head ~)
  ;<  *  bind:m  (provision-basic 'rotated')
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  ;<  ~  bind:m  (ex-equal !>((model-sent primary)) !>('rotated'))
  ;<  ~  bind:m  (ex-equal !>((model-sent backup)) !>('backup'))
  %+  ex-equal
    !>  %+  levy  `(list http-card:renew)`~[primary backup]
        |=  c=http-card:renew
        ?&  =(url.request.c 'https://openrouter.ai/api/v1/chat/completions')
            %+  lien  header-list.request.c
            |=([name=@t value=@t] &(=('authorization' name) =('Bearer included' value)))
        ==
  !>(&)
::
++  test-personal-primary-tries-the-whole-managed-preset-before-the-next-fallback
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  model-defaults-set.saved  &
  =.  url.defaults.saved  'https://api.openai.com/v1/responses'
  =.  fallbacks.defaults.saved  ~[['openrouter' 'included-model'] ['xai' 'last']]
  =.  provider-keys.saved
    (my ~[['openai' 'personal'] ['hosted-openrouter' 'included'] ['xai' 'other']])
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (provision-basic 'managed')
  ;<  *  bind:m  (provision-basic 'rotated')
  ;<  sent=(list card)  bind:m  (do-send 'Reply with hello')
  =/  primary  (snag 0 (requests sent))
  ;<  *  bind:m  (provision-basic 'next-turn')
  ;<  retried=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  =/  first  (snag 0 (requests retried))
  ;<  second=(list card)  bind:m  (do-arvo wire.first [%iris %http-response failed])
  =/  backup  (snag 0 (requests second))
  ;<  third=(list card)  bind:m  (do-arvo wire.backup [%iris %http-response failed])
  =/  last  (snag 0 (requests third))
  %+  ex-equal
    !>((turn `(list http-card:renew)`~[primary first backup last] model-sent))
  !>(`(list @t)`~['first' 'rotated' 'backup' 'last'])
::
++  test-included-openrouter-credential-moves-the-default-and-a-pin-to-the-preset
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture pinned)
  =.  model-defaults-set.saved  &
  =.  provider-keys.saved  (my ~[['hosted-openrouter' 'included']])
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (provision-preset 'first' ~[['basic' %s 'included']])
  ;<  initial=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(url.defaults.initial) !>('tlon://default'))
  ;<  before=(list event:h)  bind:m  get-log
  ;<  *  bind:m  (provision-preset 'first' ~[['basic' %s 'included']])
  ;<  after=(list event:h)  bind:m  get-log
  ;<  ~  bind:m  (ex-equal !>(after) !>(before))
  ;<  *  bind:m  (provision-basic 'rotated')
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(system.config.view) !>('Session system.'))
  ;<  ~  bind:m  (ex-equal !>(tools.config.view) !>(`(list tool-grant:h)`~[%web]))
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  ;<  ~  bind:m  (ex-equal !>((model-sent primary)) !>('rotated'))
  (ex-equal !>((model-sent backup)) !>('backup'))
::
++  test-personal-openrouter-override-keeps-the-default-and-pin
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture pinned)
  =.  model-defaults-set.saved  &
  =.  provider-keys.saved  (~(put by provider-keys.saved) 'hosted-openrouter' 'included')
  ;<  ~  bind:m  (setup saved)
  ;<  before=(list event:h)  bind:m  get-log
  ;<  *  bind:m  (provision-preset 'managed' ~[['basic' %s 'included']])
  ;<  current=current-state  bind:m  get-state
  ;<  after=(list event:h)  bind:m  get-log
  ;<  ~  bind:m  (ex-equal !>(after) !>(before))
  (ex-equal !>((model-of:hl defaults.current)) !>((model-of:hl defaults.saved)))
::
++  choose-session-model
  (do-rpc 1 'harness/session/configure' '{"sessionId":"fixture","config":{"model":"chosen","tools":[]}}')
++  test-acp-model-choice-uses-personal-openrouter-and-drops-managed-fallbacks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  ;<  ~  bind:m  (setup saved(provider-keys ~))
  ;<  *  bind:m  (provision-basic 'managed')
  ;<  *  bind:m  choose-session-model
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(fallbacks.config.view) !>(~))
  ;<  cards=(list card)  bind:m  (do-send 'Reply with hello')
  =/  req  (snag 0 (requests cards))
  ;<  ~  bind:m  (ex-equal !>((model-sent req)) !>('chosen'))
  %+  ex-equal
    !>  %+  lien  header-list.request.req
        |=([name=@t value=@t] &(=('authorization' name) =('Bearer personal' value)))
  !>(&)
::
++  test-acp-model-choice-requires-a-personal-key-on-tlon-default
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  ;<  ~  bind:m  (setup saved(provider-keys ~))
  =/  args
    %-  need
    %-  de:json:html
    '{"providerKeys":{"basic":"included"},"primary":{"provider":"basic","model":"managed"}}'
  ;<  *  bind:m  (do-poke %harness-hosted !>(`request:hosted`['fixture' 'provision' args]))
  ;<  refused=(list card)  bind:m  choose-session-model
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(own.view) !>(following))
  %+  ex-equal
    !>((string:j (result-error refused) 'message'))
  !>('Connect this provider before selecting its model: openrouter')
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
