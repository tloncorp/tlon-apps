::  Catalog metadata updates capacity without admitting or retrying model work.
/-  h=harness, *harness-store, renew=harness-oauth, ac=acp
/+  hs=harness-session, *test-agent, policy=harness-defaults, hl=harness, auth=harness-auth, mc=harness-model-context
/=  head  /app/harness
|%
::  Load the fixture as ~zod; every scry answers %.n, as the old sandbox did.
::  Produces the load's cards, which carry the catalog request.
::
++  setup
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.10.2)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  (do-load head `!>(fixture))
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::
++  fixture
  ^-  current-state
  =/  saved  *current-state
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(url device-url:auth, model 'gpt-6-luna', max-context 80.000)
  =/  failed=(list event:h)
    :~  [%llm-failed 0 'context budget exhausted']
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Keep the current request']]
        [%config-replaced (pin:hl cfg)]
    ==
  =/  waiting=(list event:h)
    :~  [%llm-routed 0 cfg]
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Wait for my response']]
        [%config-replaced (pin:hl cfg)]
    ==
  %=  saved
    defaults  cfg(model 'gpt-6-astra', max-context 272.000)
    peer-base  `cfg
    summary-models  [`cfg `cfg]
    local-mcp-seen  1
    provider-keys  (my ~[['openai-device' 'fixture-token'] ['openai-account' 'fixture-account']])
    sessions
      %-  my
      :~  ['failed' [failed 1]]
          ['pending' [waiting 1]]
          ['unknown' [~[[%config-replaced (pin:hl cfg(model 'unknown', max-context 123.456))]] 0]]
          ['custom' [~[[%config-replaced (pin:hl cfg(url 'https://example.test/responses'))]] 0]]
      ==
  ==
++  requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn
    cards
  |=  c=card
  ^-((unit http-card:renew) ?:(?=([%pass [%model-context *] %arvo %i %request *] c) `c ~))
++  release-request
  |=  cards=(list card)
  ^-  http-card:renew
  =/  found
    %+  murn  cards
    |=  c=card
    ^-  (unit http-card:renew)
    ?:(?=([%pass [%codex-release %model-context *] %arvo %i %request *] c) `c ~)
  ?>  ?=([* ~] found)
  i.found
++  reply
  |=  raw=@t
  ^-  client-response:iris
  [%finished [200 ~] `['application/json' (as-octs:mimes:html raw)]]
++  catalog
  %-  reply
  '{"models":[{"slug":"gpt-6-luna","context_window":272000,"max_context_window":872000},{"slug":"gpt-6-astra","context_window":272000,"max_context_window":872000}]}'
++  test-reload-refreshes-every-known-route-without-retrying-work
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  loaded=(list card)  bind:m  setup
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%peer-refresh ~]))
  ;<  initial=current-state  bind:m  get-state
  =/  lookup  (release-request loaded)
  ;<  ~  bind:m  (ex-equal !>(url.request.lookup) !>(codex-release-url:auth))
  ;<  ~  bind:m  (ex-equal !>(header-list.request.lookup) !>(~))
  ;<  ~  bind:m  (ex-equal !>((requests loaded)) !>(~))
  ;<  fetched=(list card)  bind:m
    (do-arvo wire.lookup [%iris %http-response (reply '{"version":"1.2.3"}')])
  =/  deadline=@da  (add ~2026.10.2 ~s3)
  =/  rest=card  [%pass wire.lookup %arvo %b %rest deadline]
  ;<  ~  bind:m  (ex-equal !>((lien fetched |=(c=card =(c rest)))) !>(&))
  =/  sent  (requests fetched)
  =/  request  (snag 0 sent)
  ;<  updated=(list card)  bind:m  (do-arvo wire.request [%iris %http-response catalog])
  ;<  saved=current-state  bind:m  get-state
  ;<  *  bind:m  (do-arvo wire.request [%iris %http-response catalog])
  ;<  repeated=current-state  bind:m  get-state
  =/  failed  (resolve-view:hs (play:hl log:(~(got by sessions.saved) 'failed')) defaults.saved)
  =/  pending  (play:hl log:(~(got by sessions.saved) 'pending'))
  ?>  ?&  ?=(^ peer-base.saved)
          ?=(^ compaction.summary-models.saved)
          ?=(^ lcm.summary-models.saved)
          ?=(^ route.pending)
      ==
  ;<  ~  bind:m
    %+  ex-equal  !>(272.000)
    !>((working:mc defaults.saved provider-keys.saved model-defaults.saved |))
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(method.request.request) !>(%'GET'))
  ;<  ~  bind:m
    %+  ex-equal
      !>(url.request.request)
    !>('https://chatgpt.com/backend-api/codex/models?client_version=1.2.3')
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  lien  header-list.request.request
          |=([name=@t value=@t] =([name value] ['authorization' 'Bearer fixture-token']))
    !>(&)
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  lien
            header-list.request.request
          |=([name=@t value=@t] &(=('chatgpt-account-id' name) =(value 'fixture-account')))
    !>(&)
  ;<  ~  bind:m  (ex-equal !>(max-context.defaults.saved) !>(872.000))
  ;<  ~  bind:m  (ex-equal !>(max-context.u.peer-base.saved) !>(872.000))
  ;<  ~  bind:m  (ex-equal !>(max-context.u.compaction.summary-models.saved) !>(872.000))
  ;<  ~  bind:m  (ex-equal !>(max-context.u.lcm.summary-models.saved) !>(872.000))
  ;<  ~  bind:m  (ex-equal !>(max-context.config.failed) !>(872.000))
  ;<  ~  bind:m  (ex-equal !>(err.failed) !>(`'context budget exhausted'))
  ;<  ~  bind:m  (ex-equal !>(items.failed) !>(~[[%user 'Keep the current request']]))
  ;<  ~  bind:m  (ex-equal !>(pending.pending) !>(`[0 %turn]))
  ;<  ~  bind:m  (ex-equal !>(max-context.config.u.route.pending) !>(80.000))
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by sessions.saved) 'unknown'))
    !>((~(got by sessions.initial) 'unknown'))
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(got by sessions.saved) 'custom'))
    !>((~(got by sessions.initial) 'custom'))
  ;<  ~  bind:m  (ex-equal !>(repeated) !>(saved))
  %+  ex-equal
    !>(!(lien updated |=(c=card ?=([%pass * %arvo %i %request *] c))))
  !>(&)
++  test-concurrent-context-refreshes-share-one-lookup-and-timer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  loaded=(list card)  bind:m  setup
  =/  initial  (release-request loaded)
  ;<  *  bind:m  (do-arvo wire.initial [%iris %http-response (reply '{}')])
  ;<  ~  bind:m  (wait ~h6)
  ;<  =bowl  bind:m  get-bowl
  =/  first  '{"jsonrpc":"2.0","id":1,"method":"session/new"}'
  =/  second  '{"jsonrpc":"2.0","id":2,"method":"session/new"}'
  =/  =update:v1:ac  [%messages 'fixture' %agent ~[[1 now.bowl first] [2 now.bowl second]]]
  ;<  batch=(list card)  bind:m
    (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
  =/  lookup  (release-request batch)
  =/  timers  (skim batch |=(c=card ?=([%pass [%codex-release *] %arvo %b %wait *] c)))
  ;<  ~  bind:m  (ex-equal !>((lent timers)) !>(1))
  ;<  ~  bind:m  (wait ~s1)
  ;<  more=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%new 'another' [~ | '' ~]]))
  ;<  ~  bind:m  (ex-equal !>((lien more |=(c=card ?=([%pass [%codex-release *] *] c)))) !>(|))
  ;<  fetched=(list card)  bind:m
    (do-arvo wire.lookup [%iris %http-response (reply '{"version":"2.3.4"}')])
  ;<  ~  bind:m  (ex-equal !>((lent (requests fetched))) !>(1))
  ;<  ~  bind:m  (wait ~s2)
  ;<  stale=(list card)  bind:m  (do-arvo wire.lookup [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((requests stale)) !>(~))
  ;<  cached=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%new 'cached' [~ | '' ~]]))
  =/  sent  (requests cached)
  ?>  ?=([* ~] sent)
  (ex-equal !>(url.request.i.sent) !>((cat 3 catalog-prefix:auth '2.3.4')))
++  test-registry-timeout-refreshes-model-context-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  loaded=(list card)  bind:m  setup
  =/  lookup  (release-request loaded)
  =/  deadline=@da  (add ~2026.10.2 ~s3)
  =/  timer=card  [%pass wire.lookup %arvo %b %wait deadline]
  ;<  ~  bind:m  (ex-equal !>((rear wire.lookup)) !>((scot %da deadline)))
  ;<  ~  bind:m  (ex-equal !>((lien loaded |=(c=card =(c timer)))) !>(&))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now deadline)))
  ;<  woken=(list card)  bind:m  (do-arvo wire.lookup [%behn %wake ~])
  =/  cancel=card  [%pass wire.lookup %arvo %i %cancel-request ~]
  ;<  ~  bind:m  (ex-equal !>((lien woken |=(c=card =(c cancel)))) !>(&))
  =/  sent  (requests woken)
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  =/  request  (snag 0 sent)
  ;<  ~  bind:m  (ex-equal !>(url.request.request) !>(device-models:auth))
  ;<  late=(list card)  bind:m
    (do-arvo wire.lookup [%iris %http-response (reply '{"version":"1.2.3"}')])
  ;<  ~  bind:m  (ex-equal !>(late) !>(~))
  ;<  *  bind:m  (do-arvo wire.request [%iris %http-response catalog])
  ;<  ~  bind:m  (wait ~h5)
  ;<  cached=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%new 'cached' [~ | '' ~]]))
  =/  reuse  (requests cached)
  ?>  ?=([* ~] reuse)
  ;<  ~  bind:m  (ex-equal !>(url.request.i.reuse) !>(device-models:auth))
  ;<  saved=current-state  bind:m  get-state
  (ex-equal !>(max-context.defaults.saved) !>(872.000))
::  Each response lands on a freshly loaded agent.
::
++  test-unavailable-or-invalid-metadata-preserves-saved-capacity
  %-  zing
  %+  turn
    ^-  (list client-response:iris)
    :~  [%finished [401 ~] ~]  (reply 'invalid JSON')
        (reply '{"models":[{"slug":"gpt-6-luna","max_context_window":0}]}')
    ==
  |=  response=client-response:iris
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  loaded=(list card)  bind:m  setup
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%peer-refresh ~]))
  ;<  initial=current-state  bind:m  get-state
  =/  lookup  (release-request loaded)
  ;<  fetched=(list card)  bind:m  (do-arvo wire.lookup [%iris %http-response (reply '{}')])
  =/  request  (snag 0 (requests fetched))
  ;<  ~  bind:m  (ex-equal !>(url.request.request) !>(device-models:auth))
  ;<  *  bind:m  (do-arvo wire.request [%iris %http-response response])
  ;<  updated=current-state  bind:m  get-state
  (ex-equal !>(updated) !>(initial))
++  test-credential-identity-fences-late-catalog-responses
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  loaded=(list card)  bind:m  setup
  =/  lookup  (release-request loaded)
  ;<  fetched=(list card)  bind:m  (do-arvo wire.lookup [%iris %http-response (reply '{}')])
  =/  request  (snag 0 (requests fetched))
  ;<  initial=current-state  bind:m  get-state
  =.  provider-keys.initial
    %+  ~(put by provider-keys.initial)
      'openai-device'
    'replacement-token'
  ;<  =agent  bind:m  get-agent
  ;<  *  bind:m  (do-load agent `!>(initial))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%peer-refresh ~]))
  ;<  current=current-state  bind:m  get-state
  ;<  stale=(list card)  bind:m
    (do-arvo wire.lookup [%iris %http-response (reply '{"version":"1.2.3"}')])
  ;<  ~  bind:m  (ex-equal !>((requests stale)) !>(~))
  ;<  *  bind:m  (do-arvo wire.request [%iris %http-response catalog])
  ;<  updated=current-state  bind:m  get-state
  (ex-equal !>(updated) !>(current))
--
