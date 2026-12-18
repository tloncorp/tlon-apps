::  A session without model settings of its own uses the defaults' at each
::  request; one with them keeps them. The full head runs against fixture
::  Iris responses; emitted requests are inspected, never delivered.
/-  h=harness, hh=harness-hand, c=harness-cron, *harness-store, renew=harness-oauth, ac=acp,
    hosted=harness-hosted, l=logs
/+  *test-agent, policy=harness-defaults, hl=harness, j=harness-workspace-json,
    hj=harness-json, command=harness-command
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
  %+  do-frame  id
  %+  rap  3
  :~  '{"jsonrpc":"2.0","id":'  (scot %ud id)  ',"method":"'  method
      '","params":'  params  '}'
  ==
++  do-frame
  |=  [id=@ud frame=@t]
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
  [~ | 'Session system.' ~[%web]]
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
++  choose-listed
  |=  arg=@t
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  sent=(list card)  bind:m  (do-send (cat 3 '/model ' arg))
  =/  request
    %+  snag  0
    %+  murn  sent
    |=  c=card
    ^-  (unit http-card:renew)
    ?.  ?=([%pass [%models %direct %fixture @ %openrouter @ ~] %arvo %i %request *] c)  ~
    `c
  =/  catalog  (reply '{"data":[{"id":"chosen"},{"id":"vendor/model"}]}')
  (do-arvo wire.request [%iris %http-response catalog])
::
++  test-model-command-pins-and-a-later-default-change-does-not-move-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  *  bind:m  (choose-listed 'chosen')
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
    [~ 'https://other.example/v1/chat/completions' 'other-model' ~ 64.000]
  (ex-equal !>(model.own.configured) !>(`(unit model-settings:h)`[~ expected]))
::  A complete call is taken as written, as before model fields could be
::  left out: leaving out fallbacks clears them, even for the same endpoint.
::  zdr is not a model field, so leaving it out keeps the session's own.
::
++  test-a-complete-configure-call-that-leaves-out-fallbacks-clears-them
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  pinned
  =.  zdr.own  &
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
  =/  expected=model-settings:h  [~ url:base 'old' ~ 64.000]
  ;<  ~  bind:m  (ex-equal !>(zdr.own.configured) !>(&))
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
::  schedule's run, one a webhook posts into and 'private', whose own
::  settings require zero data retention, since the default model is on
::  OpenRouter. A connected runner's session, a peer's, a subagent, a
::  rehearsal, a conversation of another hand and the running review keep
::  theirs, and none is counted as refused.
::
++  reset-scope
  ^-  (list @t)
  ~['dm' 'room' 'direct' 'fresh' 'welcome' 'fork' 'schedule-0v1' 'hook' 'private']
++  kept-scope
  ^-  (list @t)
  :~  'runner'  'peer--~bus'  'child'  'rehearse--direct--call-8'
      'other-hand'  '~proactive'  'following'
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
        ['~proactive' (with pinned ~)]
        ['following' (with following ~)]
    ==
  =.  running.proactivity.s  &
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
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '9']))
  ;<  ~  bind:m  (ex-equal !>((refused-count replied)) !>(`(unit json)`[~ %n '0']))
  ;<  ~  bind:m  (ex-equal !>((logs after reset-scope)) !>(unpinned))
  ::  One event each, in the order the sessions are visited.
  ;<  ~  bind:m
    %+  ex-equal  !>((published replied))
    !>((skim (turn ~(tap by sessions.before) |=([sid=@t *] sid)) |=(sid=@t ?=(^ (find ~[sid] reset-scope)))))
  ;<  ~  bind:m  (ex-equal !>((logs after kept-scope)) !>((logs before kept-scope)))
  ::  'direct' is waiting on a tool: its turn keeps the model it started on.
  =/  next=(list @t)
    ~['second' 'second' 'old' 'second' 'second' 'second' 'second' 'second' 'second']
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
  ;<  ~  bind:m
    %+  ex-equal  !>((answer log))
    !>('Using the default model, including later changes, in 1 more conversation: openrouter / first.')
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
::  A reset changes only a conversation's model: its own zero data retention
::  setting stays on, so its next request and that request's fallback still
::  require it, under a default with it off or on.
::
++  zdr-pinned
  ^-  session-config:h
  =/  own  pinned
  own(zdr &)
++  refused-count
  |=  cards=(list card)
  ^-  (unit json)
  (get:j (result cards) 'defaultRefused')
++  test-a-reset-keeps-a-conversations-own-zdr-for-its-request-and-fallback
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture zdr-pinned))
  ;<  replied=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  =/  own  zdr-pinned
  ;<  ~  bind:m  (ex-equal !>(own.view) !>(own(model ~)))
  ;<  ~  bind:m  (ex-equal !>((model-sent primary)) !>('first'))
  ;<  ~  bind:m  (ex-equal !>((get:j (body primary) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>((model-sent backup)) !>('first-backup'))
  ;<  ~  bind:m  (ex-equal !>((get:j (body backup) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '1']))
  (ex-equal !>((refused-count replied)) !>(`(unit json)`[~ %n '0']))
::
++  test-a-reset-puts-a-zdr-conversation-on-a-default-with-zdr-and-keeps-its-own
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  (fixture zdr-pinned)
  ;<  ~  bind:m  (setup start(defaults changed))
  ;<  replied=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  view=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(model.own.view) !>(`(unit model-settings:h)`~))
  ;<  ~  bind:m  (ex-equal !>(zdr.own.view) !>(&))
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '1']))
  (ex-equal !>((refused-count replied)) !>(`(unit json)`[~ %n '0']))
::  Where /model default would be refused, because the conversation's
::  requests require zero data retention and the default model is not on
::  OpenRouter, a reset keeps the model, changes nothing in the conversation
::  and counts it as refused, whether the requirement is the conversation's
::  own, its source's or the default's.
::
++  off-router
  ^-  config:h
  =/  cfg  base
  cfg(url 'https://api.anthropic.com/v1/messages', fallbacks ~)
++  kept-private
  ^-  current-state
  =/  s  (fixture pinned)
  =.  defaults.s  off-router
  =.  sessions.s  (~(put by sessions.s) 'private' (with zdr-pinned ~))
  s
++  hosted-body
  |=  cards=(list card)
  ^-  (unit json)
  =/  replies
    %+  murn  cards
    |=  c=card
    ^-  (unit json)
    ?.  ?=([%give %fact [[%hosted @ ~] ~] %json *] c)  ~
    =/  [give=* fact=* paths=(list path) mark=* data=vase]  c
    `!<(json data)
  (get:j (snag 0 replies) 'body')
++  one-kept
  ^-  json
  (pairs:enjs:format ~[['conversationsReset' %n '1'] ['defaultRefused' %n '1']])
++  test-a-reset-keeps-and-counts-a-conversation-model-default-would-refuse
  ;:  weld
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup kept-private)
    ;<  ~  bind:m  logs-up
    ;<  before=current-state  bind:m  get-state
    ;<  *  bind:m
      (do-poke %harness-action !>(`action:h`[%send 'fixture' '/model default all']))
    ;<  shown=(list event:h)  bind:m  get-log
    ;<  confirmed=(list card)  bind:m
      (do-poke %harness-action !>(`action:h`[%send 'fixture' '/model default all confirm']))
    ;<  after=current-state  bind:m  get-state
    ;<  ~  bind:m
      %+  ex-equal  !>((answer shown))
      !>  %+  rap  3
          :~  '1 conversation would go back to the default model: anthropic / first. '
              '1 requiring zero data retention would keep its model, since the default '
              'model is not on OpenRouter. If only the conversation requires it, send '
              '/zdr off there, then repeat the reset. Send /model default all confirm to apply.'
          ==
    ;<  ~  bind:m
      %+  ex-equal  !>((answer log:(~(got by sessions.after) 'fixture')))
      !>  %+  rap  3
          :~  'Using the default model, including later changes, in 1 more conversation: '
              'anthropic / first. 1 requiring zero data retention kept its model, since '
              'the default model is not on OpenRouter. If only the conversation requires '
              'it, send /zdr off there, then repeat the reset.'
          ==
    ;<  ~  bind:m  (ex-equal !>((told-resets confirmed)) !>((told 'command' '1' '1')))
    (ex-equal !>((logs after ~['private'])) !>((logs before ~['private'])))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup kept-private)
    ;<  ~  bind:m  logs-up
    ;<  before=current-state  bind:m  get-state
    ;<  dry=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{"dryRun":true}')
    ;<  real=(list card)  bind:m  (do-rpc 2 'harness/models/reset' '{}')
    ;<  after=current-state  bind:m  get-state
    ;<  ~  bind:m  (ex-equal !>((result dry)) !>(one-kept))
    ;<  ~  bind:m  (ex-equal !>((result real)) !>(one-kept))
    ;<  ~  bind:m  (ex-equal !>((told-resets real)) !>((told 'acp' '1' '1')))
    (ex-equal !>((logs after ~['private'])) !>((logs before ~['private'])))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup kept-private)
    ;<  ~  bind:m  logs-up
    ;<  before=current-state  bind:m  get-state
    ;<  real=(list card)  bind:m  (do-hosted 'real' '{}')
    ;<  after=current-state  bind:m  get-state
    ;<  ~  bind:m  (ex-equal !>((hosted-body real)) !>(`(unit json)``one-kept))
    ;<  ~  bind:m  (ex-equal !>((told-resets real)) !>((told 'hosted' '1' '1')))
    (ex-equal !>((logs after ~['private'])) !>((logs before ~['private'])))
  ==
::  A schedule's run whose own setting is off, but whose source conversation
::  requires zero data retention: the source follows the default, so only
::  the run is counted.
::
++  test-a-reset-keeps-a-schedules-run-whose-source-requires-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (fixture pinned)
  =/  job=schedule:c  *schedule:c
  =/  source  following
  =.  defaults.s  off-router
  =.  sessions.s
    %-  my
    :~  ['dm' (with source(zdr &) ~)]
        ['schedule-0v1' (with pinned ~)]
    ==
  =.  schedules.s  (my ~[[0v1 job(run-sid 'schedule-0v1', sid 'dm', state %paused)]])
  ;<  ~  bind:m  (setup s)
  ;<  replied=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '0']))
  ;<  ~  bind:m  (ex-equal !>((refused-count replied)) !>(`(unit json)`[~ %n '1']))
  =/  both  ~['dm' 'schedule-0v1']
  (ex-equal !>((logs after both)) !>((logs s both)))
::  The default requires zero data retention and has no OpenRouter fallback;
::  a conversation whose own setting and source do not keeps its model.
::
++  test-a-reset-keeps-a-conversation-the-defaults-zdr-holds-off-openrouter
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (fixture pinned)
  =/  private  off-router
  =.  defaults.s  private(zdr &)
  ;<  ~  bind:m  (setup s)
  ;<  replied=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '0']))
  ;<  ~  bind:m  (ex-equal !>((refused-count replied)) !>(`(unit json)`[~ %n '1']))
  (ex-equal !>((logs after ~['fixture'])) !>((logs s ~['fixture'])))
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
  ;<  ~  bind:m
    %+  ex-equal  !>((answer fresh))
    !>  %+  rap  3
        :~  '9 conversations would go back to the default model: openrouter / first. '
            'Send /model default all confirm to apply.'
        ==
  ;<  ~  bind:m  (ex-equal !>(`@tas`-:(snag 1 fresh)) !>(`@tas`%input-received))
  ;<  ~  bind:m  (ex-equal !>((slag 2 fresh)) !>(log:(~(got by sessions.before) 'fresh')))
  ;<  ~  bind:m
    %+  ex-equal  !>((~(del by sessions.shown) 'fresh'))
    !>((~(del by sessions.before) 'fresh'))
  ;<  ~  bind:m  (ex-equal !>((requesting previewed)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((answer log:(~(got by sessions.after) 'fresh')))
    !>('Using the default model, including later changes, in 9 more conversations: openrouter / first.')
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
  ;<  ~  bind:m  (ex-equal !>((reset-count dry)) !>(`(unit json)`[~ %n '9']))
  (ex-equal !>(=(sessions.after sessions.before)) !>(|))
::  A reset request with any field but dryRun is refused and changes
::  nothing; one without params applies, as {} does.
::
++  test-a-reset-request-with-another-field-is-refused-and-changes-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup everyone)
  ;<  before=current-state  bind:m  get-state
  ;<  snake=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{"dry_run":true}')
  ;<  extra=(list card)  bind:m  (do-rpc 2 'harness/models/reset' '{"dryRun":true,"x":1}')
  ;<  refused=current-state  bind:m  get-state
  ;<  bare=(list card)  bind:m
    (do-frame 3 '{"jsonrpc":"2.0","id":3,"method":"harness/models/reset"}')
  =/  invalid  `(unit json)`[~ %n '-32602']
  ;<  ~  bind:m  (ex-equal !>((get:j (result-error snake) 'code')) !>(invalid))
  ;<  ~  bind:m  (ex-equal !>((get:j (result-error extra) 'code')) !>(invalid))
  ;<  ~  bind:m
    %+  ex-equal  !>((get:j (result-error snake) 'message'))
    !>(`(unit json)`[~ %s 'Expected {} or {dryRun: boolean}, with no other field'])
  ;<  ~  bind:m  (ex-equal !>(sessions.refused) !>(sessions.before))
  (ex-equal !>((reset-count bare)) !>(`(unit json)`[~ %n '9']))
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
  |=  [source=@t reset=@t refused=@t]
  ^-  (list log-data:l)
  :~  :~  ['src' %s '~zod']
          ['source' %s source]
          ['conversations_reset' %n reset]
          ['default_refused' %n refused]
  ==  ==
++  do-hosted
  |=  [id=@t args=@t]
  %+  do-poke  %harness-hosted
  !>(`request:hosted`[id 'reset-models' (need (de:json:html args))])
::  Telemetry leaves only while %logs runs.
::
++  logs-up
  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
++  test-an-applied-reset-is-told-once-with-its-counts-and-source
  ;:  weld
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup everyone)
    ;<  ~  bind:m  logs-up
    ;<  previewed=(list card)  bind:m
      (do-poke %harness-action !>(`action:h`[%send 'fresh' '/model default all']))
    ;<  confirmed=(list card)  bind:m
      (do-poke %harness-action !>(`action:h`[%send 'fresh' '/model default all confirm']))
    ;<  ~  bind:m  (ex-equal !>((told-resets previewed)) !>(`(list log-data:l)`~))
    (ex-equal !>((told-resets confirmed)) !>((told 'command' '9' '0')))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup everyone)
    ;<  ~  bind:m  logs-up
    ;<  dry=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{"dryRun":true}')
    ;<  real=(list card)  bind:m  (do-rpc 2 'harness/models/reset' '{}')
    ;<  again=(list card)  bind:m  (do-rpc 3 'harness/models/reset' '{}')
    ;<  ~  bind:m  (ex-equal !>((told-resets dry)) !>(`(list log-data:l)`~))
    ;<  ~  bind:m  (ex-equal !>((told-resets real)) !>((told 'acp' '9' '0')))
    (ex-equal !>((told-resets again)) !>((told 'acp' '0' '0')))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (setup everyone)
    ;<  ~  bind:m  logs-up
    ;<  dry=(list card)  bind:m  (do-hosted 'dry' '{"dryRun":true}')
    ;<  real=(list card)  bind:m  (do-hosted 'real' '{}')
    ;<  ~  bind:m  (ex-equal !>((told-resets dry)) !>(`(list log-data:l)`~))
    (ex-equal !>((told-resets real)) !>((told 'hosted' '9' '0')))
  ==
::  Under a default that requires zero data retention off OpenRouter,
::  /model default would be refused in every conversation: a reset changes
::  nothing and counts as refused only those it would otherwise reset. Those
::  that keep their own model, and 'following', are not counted.
::
++  test-a-reset-under-a-refusing-default-counts-only-what-it-would-reset
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  everyone
  =/  private  off-router
  =.  defaults.s  private(zdr &)
  ;<  ~  bind:m  (setup s)
  ;<  ~  bind:m  logs-up
  ;<  before=current-state  bind:m  get-state
  ;<  replied=(list card)  bind:m  (do-rpc 1 'harness/models/reset' '{}')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((reset-count replied)) !>(`(unit json)`[~ %n '0']))
  ;<  ~  bind:m  (ex-equal !>((refused-count replied)) !>(`(unit json)`[~ %n '9']))
  ;<  ~  bind:m  (ex-equal !>((told-resets replied)) !>((told 'acp' '0' '9')))
  (ex-equal !>(sessions.after) !>(sessions.before))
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
  (pure:m zdr.own.view)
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
::  A turn that started while the default required zero data retention
::  keeps it after the default is turned off: the request after a tool result
::  still requires it, and the next turn does not.
++  test-a-turn-started-under-a-private-default-keeps-zdr-when-it-is-turned-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (setup saved)
  ;<  [first=http-card:renew second=http-card:renew next=http-card:renew]  bind:m
    (turn-around (with-zdr |))
  ;<  ~  bind:m  (ex-equal !>((get:j (body first) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>((get:j (body second) 'provider')) !>(zdr-routing))
  (ex-equal !>((get:j (body next) 'provider')) !>(~))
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
  ;<  ~  bind:m  (ex-equal !>(zdr.own.refreshed) !>(|))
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
  =.  zdr.own  &
  =/  saved  (fixture own)
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (with-zdr |)
  ;<  sent=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  after=?  bind:m  own-zdr
  ;<  ~  bind:m  (ex-equal !>(after) !>(&))
  (ex-equal !>((get:j (body sent) 'provider')) !>(zdr-routing))
::  A conversation that requires zero data retention itself gets it for its
::  fallback too, with the default off.
::
++  test-a-conversations-own-zdr-reaches-its-fallback
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  pinned
  =.  zdr.own  &
  ;<  ~  bind:m  (setup (fixture own))
  ;<  [primary=http-card:renew backup=http-card:renew]  bind:m  turn-and-fallback
  ;<  ~  bind:m  (ex-equal !>((model-sent backup)) !>('old-backup'))
  ;<  ~  bind:m  (ex-equal !>((get:j (body primary) 'provider')) !>(zdr-routing))
  (ex-equal !>((get:j (body backup) 'provider')) !>(zdr-routing))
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
::  ACP configure and the native action take zdr on a conversation that is
::  not on OpenRouter; its next turn then stops with the privacy refusal.
++  test-zdr-set-off-openrouter-is-taken-and-the-next-turn-stops
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  anthropic  (on-anthropic ~)
  =/  saved  (fixture anthropic)
  =.  provider-keys.saved  (~(put by provider-keys.saved) 'anthropic' 'fixture-anthropic')
  =/  stops
    =/  m  (mare ,?)
    ^-  form:m
    ;<  sent=(list card)  bind:m  (do-send 'Reply with hello')
    ;<  log=(list event:h)  bind:m  get-log
    ;<  own=?  bind:m  own-zdr
    %-  pure:m
    ?&  own
        =(~ (requests sent))
        ?=([[%halted *] *] log)
        ?>(?=([[%halted *] *] log) =(reason.i.log zdr-refusal))
    ==
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m
    (do-rpc 1 'harness/session/configure' (configure-params (pairs:enjs:format ~[['zdr' %b &]])))
  ;<  by-acp=?  bind:m  stops
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (do-poke %harness-action-1 !>(`action:h`[%config 'fixture' anthropic(zdr &)]))
  ;<  by-action=?  bind:m  stops
  ;<  ~  bind:m  (ex-equal !>(by-acp) !>(&))
  (ex-equal !>(by-action) !>(&))
::  After the upgrade, a conversation saved without a model of its own still
::  requires zero data retention when the defaults do: the request is
::  checked, not the stored record.
++  test-an-upgraded-conversation-without-a-model-meets-a-private-default
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  old=state-7  *state-7
  =/  private  base
  =.  old
    %=  old
      defaults  private(zdr &)
      local-mcp-seen  1
      welcome-seen  1
      provider-keys  (my ~[['openrouter' 'fixture-key']])
      sessions  (my ~[['fixture' [~[[%config-replaced [~ 'Session system.' ~[%web]]]] 0]]])
    ==
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(old))
  ;<  sent=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  after=?  bind:m  own-zdr
  ;<  ~  bind:m  (ex-equal !>(after) !>(|))
  (ex-equal !>((get:j (body sent) 'provider')) !>(zdr-routing))
::  A conversation's own zero data retention is apart from its model:
::  /model default, /model <id> and ACP use-default-model each leave it on,
::  and a model chosen under a default that requires it does not keep it.
::
++  replies
  |=  log=(list event:h)
  ^-  (list @t)
  %+  murn  log
  |=(e=event:h ?.(?=(%command-completed -.e) ~ `body.e))
++  test-a-model-change-keeps-the-conversations-own-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  *  bind:m  (do-send '/zdr on')
  ;<  *  bind:m  (do-send '/model default')
  ;<  log=(list event:h)  bind:m  get-log
  ;<  defaulted=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  *  bind:m  (ends defaulted)
  ;<  *  bind:m  (choose-listed 'chosen')
  ;<  chosen=http-card:renew  bind:m  (first-request 'Again')
  ;<  *  bind:m  (ends chosen)
  ;<  *  bind:m  (do-rpc 1 'harness/session/use-default-model' '{"sessionId":"fixture"}')
  ;<  unpinned=http-card:renew  bind:m  (first-request 'Once more')
  ;<  after=?  bind:m  own-zdr
  =/  expected=(list @t)
    :~  'Using the default model, including later changes: openrouter / first'
        'Zero data retention is now on for this conversation.'
    ==
  ;<  ~  bind:m  (ex-equal !>((replies log)) !>(expected))
  ;<  ~  bind:m  (ex-equal !>((model-sent chosen)) !>('chosen'))
  ;<  ~  bind:m  (ex-equal !>((get:j (body defaulted) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>((get:j (body chosen) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>((get:j (body unpinned) 'provider')) !>(zdr-routing))
  (ex-equal !>(after) !>(&))
++  test-a-model-chosen-under-a-private-default-stops-requiring-it-with-the-default
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (choose-listed 'chosen')
  ;<  *  bind:m  (with-zdr |)
  ;<  sent=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  after=?  bind:m  own-zdr
  ;<  ~  bind:m  (ex-equal !>((model-sent sent)) !>('chosen'))
  ;<  ~  bind:m  (ex-equal !>((get:j (body sent) 'provider')) !>(~))
  (ex-equal !>(after) !>(|))
::  ACP configure: zdr alone changes only the conversation's own setting,
::  pinned or not, and false clears it. A record read while only the default
::  requires it, sent back, leaves the conversation's own setting off.
::
++  configure-params
  |=  config=json
  (en:json:html (pairs:enjs:format ~[['sessionId' %s 'fixture'] ['config' config]]))
++  test-configure-with-only-zdr-keeps-the-model-instructions-and-grants
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  on  (configure-params (pairs:enjs:format ~[['zdr' %b &]]))
  =/  off  (configure-params (pairs:enjs:format ~[['zdr' %b |]]))
  =/  unpinned=session-config:h  following
  =/  pin=session-config:h  pinned
  ;<  ~  bind:m  (setup (fixture following))
  ;<  *  bind:m  (do-rpc 1 'harness/session/configure' on)
  ;<  following-on=view:h  bind:m  (get-head 'fixture')
  ;<  *  bind:m  (do-rpc 2 'harness/session/configure' off)
  ;<  following-off=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  *  bind:m  (do-rpc 3 'harness/session/configure' on)
  ;<  pinned-on=view:h  bind:m  (get-head 'fixture')
  ;<  *  bind:m  (do-rpc 4 'harness/session/configure' off)
  ;<  pinned-off=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(own.following-on) !>(unpinned(zdr &)))
  ;<  ~  bind:m  (ex-equal !>(own.following-off) !>(unpinned))
  ;<  ~  bind:m  (ex-equal !>(own.pinned-on) !>(pin(zdr &)))
  (ex-equal !>(own.pinned-off) !>(pin))
::  A record read from a conversation that follows the default, sent back
::  after a model was chosen there, returns it to the defaults' model: zdr
::  is not a model field. Its zero data retention is as the record gives it.
++  test-a-record-read-while-following-the-default-sent-back-follows-it-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  following
  ;<  ~  bind:m  (setup (fixture own(zdr &)))
  ;<  read=(list card)  bind:m  (do-rpc 1 'harness/session/config' '{"sessionId":"fixture"}')
  =/  record  (result read)
  ;<  *  bind:m  (choose-listed 'chosen')
  ;<  chosen=view:h  bind:m  (get-head 'fixture')
  ;<  *  bind:m  (do-rpc 2 'harness/session/configure' (configure-params record))
  ;<  restored=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>((get:j record 'zdr')) !>(`(unit json)``[%b &]))
  ;<  ~  bind:m  (ex-equal !>(?=(^ model.own.chosen)) !>(&))
  (ex-equal !>(own.restored) !>(own(zdr &)))
::  A request routed before the conversation's own zero data retention was
::  turned on: its fallback still requires it.
++  test-a-fallback-meets-zdr-turned-on-while-its-request-was-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture pinned))
  ;<  primary=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  *  bind:m
    (do-rpc 1 'harness/session/configure' (configure-params (pairs:enjs:format ~[['zdr' %b &]])))
  ;<  retried=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  =/  backup  (snag 0 (requests retried))
  ;<  ~  bind:m  (ex-equal !>((get:j (body primary) 'provider')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((model-sent backup)) !>('old-backup'))
  (ex-equal !>((get:j (body backup) 'provider')) !>(zdr-routing))
::  The %harness-action-1 JSON action replaces a conversation's whole
::  record, so its %config must state zdr and is refused without it; a %new
::  may leave it out, as off.
++  native
  |=  [tag=@t sid=@t zdr=(unit ?)]
  ^-  json
  =/  fields=(list [@t json])
    :~  ['sid' %s sid]
        ['system' %s 'Session system.']
        ['tools' [%a ~[[%s 'web']]]]
    ==
  =?  fields  ?=(^ zdr)  [['zdr' %b u.zdr] fields]
  (frond:enjs:format tag (pairs:enjs:format fields))
++  test-a-native-config-must-state-zdr-and-a-native-new-may-leave-it-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  *  bind:m  (do-poke %harness-action-1 !>((json-action:hj (native 'config' 'fixture' `&))))
  ;<  on=view:h  bind:m  (get-head 'fixture')
  =/  refused  (mule |.((json-action:hj (native 'config' 'fixture' ~))))
  ;<  *  bind:m  (do-poke %harness-action-1 !>((json-action:hj (native 'config' 'fixture' `|))))
  ;<  off=view:h  bind:m  (get-head 'fixture')
  ;<  *  bind:m  (do-poke %harness-action-1 !>((json-action:hj (native 'new' 'fresh' ~))))
  ;<  fresh=view:h  bind:m  (get-head 'fresh')
  ;<  ~  bind:m  (ex-equal !>(zdr.own.on) !>(&))
  ;<  ~  bind:m  (ex-equal !>(-.refused) !>(%|))
  ;<  ~  bind:m  (ex-equal !>(zdr.own.off) !>(|))
  (ex-equal !>(zdr.own.fresh) !>(|))
::  The published %harness-action keeps its published records: zero data
::  retention travels inside model settings, a record without them keeps a
::  conversation's own setting, and a new conversation without them starts
::  with it off.
::
++  owning
  ^-  session-config:h
  =/  own  following
  own(zdr &)
++  pin  (need model:pinned)
::  The settings record the head reports for 'fixture'.
++  reported
  =/  m  (mare ,(map @t json))
  ^-  form:m
  ;<  read=(list card)  bind:m  (do-rpc 1 'harness/session/config' '{"sessionId":"fixture"}')
  =/  record  (result read)
  ?>  ?=(%o -.record)
  (pure:m p.record)
::  .fields as the JSON action .tag for 'fixture'.
++  as-action
  |=  [tag=@t fields=(map @t json)]
  ^-  json
  (frond:enjs:format tag [%o (~(put by fields) 'sid' [%s 'fixture'])])
::  A JSON action .tag for .sid with instructions, grants and .extra.
++  record
  |=  [tag=@t sid=@t extra=(list [@t json])]
  ^-  json
  %+  frond:enjs:format  tag
  %-  pairs:enjs:format
  %+  weld
    ^-  (list [@t json])
    :~  ['sid' %s sid]
        ['system' %s 'Session system.']
        ['tools' [%a ~[[%s 'web']]]]
    ==
  extra
++  complete
  ^-  (list [@t json])
  :~  ['url' %s url:pin]
      ['model' %s 'chosen']
      ['headers' %a ~]
      ['max-context' (numb:enjs:format 1.000)]
  ==
++  test-a-published-record-without-zdr-keeps-the-conversations-own-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture owning))
  ;<  fields=(map @t json)  bind:m  reported
  ::  As the published encoder wrote it for a conversation without a model
  ::  of its own: no zdr.
  =.  fields  (~(put by (~(del by fields) 'zdr')) 'system' [%s 'Edited system.'])
  ;<  *  bind:m  (do-poke %harness-action !>((json-action-0:hj (as-action 'config' fields))))
  ;<  after=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(system.own.after) !>('Edited system.'))
  ;<  ~  bind:m  (ex-equal !>(model.own.after) !>(`(unit model-settings:h)`~))
  (ex-equal !>(zdr.own.after) !>(&))
++  test-a-published-config-noun-keeps-own-zdr-without-a-pin-and-takes-a-pins
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture owning))
  ;<  *  bind:m
    (do-poke %harness-action !>(`action-0:h`[%config 'fixture' [~ 'Edited system.' ~[%web]]]))
  ;<  kept=view:h  bind:m  (get-head 'fixture')
  ;<  *  bind:m
    (do-poke %harness-action !>(`action-0:h`[%config 'fixture' [`[| pin] 'Edited system.' ~[%web]]]))
  ;<  moved=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>([system model zdr]:own.kept) !>(['Edited system.' ~ &]))
  (ex-equal !>([model zdr]:own.moved) !>([`pin |]))
++  test-a-published-new-takes-its-pins-zdr-and-is-off-without-one
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  *  bind:m  (do-poke %harness-action !>(`action-0:h`[%new 'pinned' [`[& pin] 'S.' ~]]))
  ;<  *  bind:m  (do-poke %harness-action !>(`action-0:h`[%new 'plain' [~ 'S.' ~]]))
  =/  pinned-json  (record 'new' 'pinned-json' [['zdr' %b &] complete])
  ;<  *  bind:m  (do-poke %harness-action !>((json-action-0:hj pinned-json)))
  ;<  *  bind:m  (do-poke %harness-action !>((json-action-0:hj (record 'new' 'plain-json' ~))))
  ;<  a=view:h  bind:m  (get-head 'pinned')
  ;<  b=view:h  bind:m  (get-head 'plain')
  ;<  c=view:h  bind:m  (get-head 'pinned-json')
  ;<  d=view:h  bind:m  (get-head 'plain-json')
  =/  views=(list view:h)  ~[a b c d]
  ;<  ~  bind:m
    (ex-equal !>((turn views |=(v=view:h zdr.own.v))) !>(`(list ?)`~[& | & |]))
  (ex-equal !>((turn views |=(v=view:h ?=(^ model.own.v)))) !>(`(list ?)`~[& | & |]))
::  A %noun poke reads the published shape too, %new-with-suffix included.
++  test-the-noun-ingress-and-new-with-suffix-take-the-published-shape
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture owning))
  ;<  *  bind:m  (do-poke %noun !>(`action-0:h`[%config 'fixture' [~ 'Edited system.' ~[%web]]]))
  ;<  *  bind:m
    %+  do-poke  %noun
    !>(`action-0:h`[%new-with-suffix 'suffixed' [`[& pin] '' ~] 'Suffix.'])
  ;<  kept=view:h  bind:m  (get-head 'fixture')
  ;<  suffixed=view:h  bind:m  (get-head 'suffixed')
  ;<  ~  bind:m  (ex-equal !>([system zdr]:own.kept) !>(['Edited system.' &]))
  ;<  ~  bind:m  (ex-equal !>(prompt-suffix.suffixed) !>(`(unit @t)``'Suffix.'))
  (ex-equal !>([model zdr]:own.suffixed) !>([`pin &]))
++  test-a-published-complete-pin-is-taken-and-a-partial-one-or-a-key-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  taken  (json-action-0:hj (record 'config' 'fixture' complete))
  =/  partial  (mule |.((json-action-0:hj (record 'config' 'fixture' ~[['model' %s 'chosen']]))))
  =/  keyed
    (mule |.((json-action-0:hj (record 'config' 'fixture' [['key' %s 'secret'] complete]))))
  =/  chosen=model-settings:h  [~ url:pin 'chosen' ~ 1.000]
  ;<  ~  bind:m
    (ex-equal !>(taken) !>(`action-0:h`[%config 'fixture' [`[| chosen] 'Session system.' ~[%web]]]))
  ;<  ~  bind:m  (ex-equal !>(-.partial) !>(%|))
  (ex-equal !>(-.keyed) !>(%|))
::  A record that names zdr with no model field is refused on the published
::  mark, whatever zdr says, and the conversation is unchanged; the same
::  record is taken on %harness-action-1.
++  test-a-published-record-naming-zdr-without-a-model-field-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture owning))
  ;<  fields=(map @t json)  bind:m  reported
  =.  fields  (~(put by fields) 'system' [%s 'Edited system.'])
  =/  refused
    %+  turn  `(list json)`~[[%b &] [%b |] [%s 'x']]
    |=  zdr=json
    -:(mule |.((json-action-0:hj (as-action 'config' (~(put by fields) 'zdr' zdr)))))
  ;<  kept=view:h  bind:m  (get-head 'fixture')
  ;<  *  bind:m  (do-poke %harness-action-1 !>((json-action:hj (as-action 'config' fields))))
  ;<  taken=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>((get:j [%o fields] 'zdr')) !>(`(unit json)``[%b &]))
  ;<  ~  bind:m  (ex-equal !>(refused) !>(`(list ?(%& %|))`~[%| %| %|]))
  ;<  ~  bind:m  (ex-equal !>([system zdr]:own.kept) !>(['Session system.' &]))
  (ex-equal !>([system zdr]:own.taken) !>(['Edited system.' &]))
::  A pinned record as the head reports it, sent back on %harness-action-1,
::  leaves the conversation's own record as it was.
++  test-a-reported-record-sent-back-on-the-current-mark-is-unchanged
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  pinned
  ;<  ~  bind:m  (setup (fixture own(zdr &)))
  ;<  before=view:h  bind:m  (get-head 'fixture')
  ;<  fields=(map @t json)  bind:m  reported
  ;<  *  bind:m  (do-poke %harness-action-1 !>((json-action:hj (as-action 'config' fields))))
  ;<  after=view:h  bind:m  (get-head 'fixture')
  ;<  ~  bind:m  (ex-equal !>(zdr.own.after) !>(&))
  (ex-equal !>(own.after) !>(own.before))
::  A published pin with zdr off cannot take a request below the ship's
::  default, which still requires it.
++  test-a-published-pin-without-zdr-still-meets-a-private-default
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m
    (do-poke %harness-action !>(`action-0:h`[%config 'fixture' [`[| pin] 'Session system.' ~]]))
  ;<  sent=http-card:renew  bind:m  (first-request 'Reply with hello')
  ;<  after=?  bind:m  own-zdr
  ;<  ~  bind:m  (ex-equal !>(after) !>(|))
  (ex-equal !>((get:j (body sent) 'provider')) !>(zdr-routing))
::  A variant both marks carry alike, in a vase typed as the current action,
::  is handled on the published mark.
++  test-an-action-typed-as-the-current-one-is-read-on-the-published-mark
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (fixture following))
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%send 'fixture' 'Hello']))
  (ex-equal !>((lent (requests sent))) !>(1))
++  test-a-record-read-under-a-private-default-sent-back-stays-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (setup saved)
  ;<  read=(list card)  bind:m  (do-rpc 1 'harness/session/config' '{"sessionId":"fixture"}')
  =/  record  (result read)
  ;<  *  bind:m  (do-rpc 2 'harness/session/configure' (configure-params record))
  ;<  after=?  bind:m  own-zdr
  ;<  ~  bind:m  (ex-equal !>((get:j record 'zdr')) !>(`(unit json)``[%b |]))
  (ex-equal !>(after) !>(|))
::  The events recorded on .sid above its fork event, newest first.
++  above-fork
  |=  [saved=current-state sid=@t]
  ^-  (list event:h)
  =/  log  log:(~(got by sessions.saved) sid)
  |-  ^-  (list event:h)
  ?~  log  ~
  ?:  ?=(%forked -.i.log)  ~
  [i.log $(log t.log)]
::  A conversation's own zero data retention comes with its settings record:
::  a fork, a fork at a point, a rename, a subagent and a rehearsal carry it.
::  A fork at a point from before the setting was turned on starts with it on,
::  as the conversation requires it when forked; a fork whose copied history
::  has it on records nothing more.
::
++  private-history
  ^-  (list event:h)
  =/  own  following
  =/  hello=event:h  [%input-received [0v1 [%poke ~zod] `~zod ~ t0 [%user 'Hello']]]
  =/  again=event:h  [%input-received [0v2 [%poke ~zod] `~zod ~ t0 [%user 'Again']]]
  :~  [%command-completed 0v2 'help' 'Help.']
      again
      [%config-replaced own(zdr &)]
      [%command-completed 0v1 'help' 'Help.']
      hello
      [%config-replaced own]
  ==
++  test-forks-and-a-rename-carry-the-conversations-own-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  ;<  ~  bind:m  (setup saved(sessions (my ~[['fixture' [private-history 0]]])))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork 'fixture' 'copy']))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork-at 'fixture' 'before' 3]))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork-at 'fixture' 'after' 6]))
  ;<  forked=current-state  bind:m  get-state
  ;<  *  bind:m  (do-rpc 1 'harness/session/rename' '{"sessionId":"copy","name":"renamed"}')
  ;<  before=view:h  bind:m  (get-head 'before')
  ;<  after=view:h  bind:m  (get-head 'after')
  ;<  renamed=view:h  bind:m  (get-head 'renamed')
  =/  own  following
  ;<  ~  bind:m
    %+  ex-equal  !>((above-fork forked 'before'))
    !>(`(list event:h)`~[[%config-replaced own(zdr &)]])
  ;<  ~  bind:m  (ex-equal !>((above-fork forked 'after')) !>(`(list event:h)`~))
  ;<  ~  bind:m  (ex-equal !>((above-fork forked 'copy')) !>(`(list event:h)`~))
  ;<  ~  bind:m  (ex-equal !>(zdr.own.before) !>(&))
  ;<  ~  bind:m  (ex-equal !>(zdr.own.after) !>(&))
  (ex-equal !>(zdr.own.renamed) !>(&))
++  delegating
  |=  [call=tool-call:h own=session-config:h]
  ^-  (list event:h)
  :~  [%tool-requested id.call name.call]
      [%llm-completed 0 %tool-calls [0 0] [%assistant '' ~[call]]]
      [%llm-requested 0 %turn]
      [%input-received [0v1 [%poke ~zod] `~zod ~ t0 [%user 'Delegate this.']]]
      [%config-replaced own]
  ==
++  test-a-subagent-and-a-rehearsal-carry-the-parents-own-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  following
  =/  sub
    (delegating ['call-1' 'run_subagent' '{"prompt":"Do it"}'] own(zdr &, tools ~[%subagents %web]))
  =/  author
    (delegating ['call-2' 'rehearse_skill' '{"name":"draft","input":"Try it"}'] own(zdr &, tools ~[%author %web]))
  =/  saved  (fixture following)
  =.  sessions.saved  (my ~[['fixture' [sub 1]] ['author' [author 1]]])
  =.  staged.saved  (my ~[['draft' ['Draft skill' 'Draft body.']]])
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%spawn 'fixture' 'call-1' 'Do it' ~]))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%rehearse 'author' 'call-2' 'draft' 'Try it']))
  ;<  child=view:h  bind:m  (get-head 'fixture--1--call-1')
  ;<  rehearsal=view:h  bind:m  (get-head 'rehearse--author--1--call-2')
  ;<  ~  bind:m  (ex-equal !>(zdr.own.child) !>(&))
  (ex-equal !>(zdr.own.rehearsal) !>(&))
::  A peer's conversation follows the peer defaults' zero data retention at
::  each request, both ways, and its own record starts off. The record
::  written for each later ask keeps the conversation's own, so a change the
::  owner made there stands.
::
++  peer-config
  |=  zdr=?
  =/  peer  base
  (do-poke %harness-action !>(`action:h`[%peer-config peer(zdr zdr)]))
::  .who asks, and the answer ends the turn. Gives the ask's request.
++  peer-ask
  |=  [who=@p id=@uv]
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(src who)))
  ;<  asked=(list card)  bind:m  (do-poke %harness-a2a-0 !>(`a2a:h`[%ask id %text 'Do the work.']))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(src ~zod)))
  =/  sent  (snag 0 (requests asked))
  ;<  *  bind:m  (ends sent)
  (pure:m sent)
++  peer-records
  |=  [saved=current-state sid=@t]
  ^-  (list ?)
  %+  murn  log:(~(got by sessions.saved) sid)
  |=(e=event:h ?.(?=(%config-replaced -.e) ~ `zdr.config.e))
++  test-a-peer-conversation-follows-the-peer-defaults-zdr-and-keeps-its-own
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  peers.saved  (my ~[[~nec [~[%workspace] ~ 0 ~]]])
  =.  peer-base.saved  `base
  ;<  ~  bind:m  (setup saved)
  ;<  off=http-card:renew  bind:m  (peer-ask ~nec 0v1)
  ;<  *  bind:m  (peer-config &)
  ;<  on=http-card:renew  bind:m  (peer-ask ~nec 0v2)
  ;<  following=view:h  bind:m  (get-head 'peer--~nec')
  ;<  *  bind:m  (peer-config |)
  ;<  again=http-card:renew  bind:m  (peer-ask ~nec 0v3)
  ;<  *  bind:m
    (do-rpc 1 'harness/session/configure' '{"sessionId":"peer--~nec","config":{"zdr":true}}')
  ;<  own=http-card:renew  bind:m  (peer-ask ~nec 0v4)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((get:j (body off) 'provider')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((get:j (body on) 'provider')) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>(zdr.own.following) !>(|))
  ;<  ~  bind:m  (ex-equal !>((get:j (body again) 'provider')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((get:j (body own) 'provider')) !>(zdr-routing))
  (ex-equal !>((peer-records after 'peer--~nec')) !>(~[& & | | |]))
::  A conversation is a peer's by the requests in its log, not by its name:
::  one the owner made under a peer conversation's name does not follow the
::  peer defaults.
++  test-an-owner-made-conversation-with-a-peer-name-does-not-follow-the-peer-defaults
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =/  peer  base
  =.  peer-base.saved  `peer(zdr &)
  =.  sessions.saved  (~(put by sessions.saved) 'peer--~nec' [~[[%config-replaced following]] 0])
  ;<  ~  bind:m  (setup saved)
  ;<  sent=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'peer--~nec' 'Reply with hello']))
  (ex-equal !>((get:j (body (snag 0 (requests sent))) 'provider')) !>(~))
::  A subagent follows its parent's zero data retention: turned on in the
::  parent after the spawn, it reaches the child's next request.
++  test-a-subagent-follows-zdr-its-parent-turned-on-after-the-spawn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  own  pinned
  =/  sub  (delegating ['call-1' 'run_subagent' '{"prompt":"Do it"}'] own(tools ~[%subagents %web]))
  =/  saved  (fixture following)
  =.  sessions.saved  (my ~[['fixture' [sub 1]]])
  ;<  ~  bind:m  (setup saved)
  ;<  spawned=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%spawn 'fixture' 'call-1' 'Do it' ~]))
  =/  primary  (snag 0 (requests spawned))
  ;<  *  bind:m
    (do-rpc 1 'harness/session/configure' (configure-params (pairs:enjs:format ~[['zdr' %b &]])))
  ;<  retried=(list card)  bind:m  (do-arvo wire.primary [%iris %http-response failed])
  ;<  child=view:h  bind:m  (get-head 'fixture--1--call-1')
  ;<  ~  bind:m  (ex-equal !>((get:j (body primary) 'provider')) !>(~))
  ;<  ~  bind:m  (ex-equal !>(zdr.own.child) !>(|))
  (ex-equal !>((get:j (body (snag 0 (requests retried))) 'provider')) !>(zdr-routing))
::  The child of a peer conversation follows the peer defaults through it. A
::  fork of a subagent starts with what the subagent required and does not
::  follow the subagent's parent afterward, and a conversation that names
::  itself as its parent is answered.
++  delegated
  |=  [sid=@t parent=@t]
  ^-  [@t session:h]
  =/  input=admitted-input:h
    [0v2 [%subagent parent 'call-1'] ~ `[%session parent 'call-1'] t0 [%user 'Do it']]
  [sid [~[[%input-received input] [%config-replaced pinned]] 1]]
++  peer-asked
  ^-  [@t session:h]
  =/  input=admitted-input:h
    [0v1 [%peer ~nec 0v1] `~nec `[%peer ~nec 0v1] t0 [%user 'Do the work.']]
  ['peer--~nec' [~[[%input-received input] [%config-replaced pinned]] 1]]
++  sent-to
  |=  sid=@t
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  ;<  sent=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%send sid 'Again']))
  (pure:m (snag 0 (requests sent)))
++  test-a-subagent-of-a-peer-conversation-follows-the-peer-defaults
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =/  peer  base
  =.  peer-base.saved  `peer(zdr &)
  =.  sessions.saved  (my ~[peer-asked (delegated 'peer--~nec--call-1' 'peer--~nec')])
  ;<  ~  bind:m  (setup saved)
  ;<  sent=http-card:renew  bind:m  (sent-to 'peer--~nec--call-1')
  (ex-equal !>((get:j (body sent) 'provider')) !>(zdr-routing))
++  test-a-fork-of-a-subagent-does-not-follow-the-subagents-parent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture pinned)
  =.  sessions.saved  (~(gas by sessions.saved) ~[(delegated 'child' 'fixture')])
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork 'child' 'copy']))
  ;<  forked=current-state  bind:m  get-state
  ;<  *  bind:m
    (do-rpc 1 'harness/session/configure' '{"sessionId":"fixture","config":{"zdr":true}}')
  ;<  child=http-card:renew  bind:m  (sent-to 'child')
  ;<  copy=http-card:renew  bind:m  (sent-to 'copy')
  ;<  ~  bind:m  (ex-equal !>((above-fork forked 'copy')) !>(`(list event:h)`~))
  ;<  ~  bind:m  (ex-equal !>((get:j (body child) 'provider')) !>(zdr-routing))
  (ex-equal !>((get:j (body copy) 'provider')) !>(~))
::  A fork of a peer conversation starts with the zero data retention the
::  peer defaults require of it, recorded above its fork event in the copied
::  history's own settings; a fork at a point over ACP does the same with the
::  settings as of that point. Each keeps it after the peer defaults turn it
::  off.
++  peer-history
  ^-  (list event:h)
  =/  own  following
  =/  input=admitted-input:h
    [0v1 [%peer ~nec 0v1] `~nec `[%peer ~nec 0v1] t0 [%user 'Do the work.']]
  :~  [%config-replaced own(system 'Later system.')]
      [%command-completed 0v1 'help' 'Help.']
      [%input-received input]
      [%config-replaced own]
  ==
++  test-a-fork-of-a-peer-conversation-starts-with-what-it-required
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =/  peer  base
  =.  peer-base.saved  `peer(zdr &)
  =.  sessions.saved  (~(put by sessions.saved) 'peer--~nec' [peer-history 1])
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork 'peer--~nec' 'copy']))
  ;<  forked=(list card)  bind:m
    (do-rpc 1 'harness/session/fork' '{"sessionId":"peer--~nec","name":"branch","eventCount":3}')
  ;<  made=current-state  bind:m  get-state
  ;<  *  bind:m  (peer-config |)
  ;<  original=http-card:renew  bind:m  (sent-to 'peer--~nec')
  ;<  copy=http-card:renew  bind:m  (sent-to 'copy')
  ;<  branch=http-card:renew  bind:m  (sent-to 'branch')
  =/  own  following
  ;<  ~  bind:m
    (ex-equal !>((result forked)) !>((pairs:enjs:format ~[['sessionId' %s 'branch']])))
  ;<  ~  bind:m
    %+  ex-equal  !>((above-fork made 'copy'))
    !>(`(list event:h)`~[[%config-replaced own(system 'Later system.', zdr &)]])
  ;<  ~  bind:m
    %+  ex-equal  !>((above-fork made 'branch'))
    !>(`(list event:h)`~[[%config-replaced own(zdr &)]])
  ;<  ~  bind:m  (ex-equal !>((get:j (body original) 'provider')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((get:j (body copy) 'provider')) !>(zdr-routing))
  (ex-equal !>((get:j (body branch) 'provider')) !>(zdr-routing))
++  test-a-conversation-that-names-itself-as-its-parent-is-answered
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture following)
  =.  sessions.saved  (my ~[(delegated 'fixture' 'fixture')])
  ;<  ~  bind:m  (setup saved)
  ;<  sent=http-card:renew  bind:m  (sent-to 'fixture')
  (ex-equal !>((get:j (body sent) 'provider')) !>(~))
--
