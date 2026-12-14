::  Full head execution with fixture HTTP responses; emitted network cards
::  are inspected, never delivered to providers or the installed agent.
/-  h=harness, *harness-store, hosted=harness-hosted, ac=acp, renew=harness-oauth
/+  hl=harness, *test-agent, auth=harness-auth, ha=harness-hosted-auth, defaults=harness-defaults,
    ht=harness-tools, j=harness-workspace-json, settings=harness-hosted-settings
/=  head  /app/harness
|%
::  Load saved state as the owner. Every scry answers %.n; loading opens the
::  ACP subscription that frames arrive on.
::
++  setup
  |=  [now=@da saved=current-state]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now now)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::
++  do-hosted
  |=  [id=@t kind=@t args=json]
  (do-poke %harness-hosted !>(`request:hosted`[id kind args]))
::
++  do-acp-frame
  |=  [id=@ud connection=@t payload=@t]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  =bowl  bind:m  get-bowl
  =/  =update:v1:ac  [%messages connection %agent ~[[id now.bowl payload]]]
  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
::
++  do-iris
  |=  [=wire reply=client-response:iris]
  (do-arvo wire [%iris %http-response reply])
::
++  test-mobile-model-selection-survives-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved=current-state  *current-state
  =.  provider-keys.saved  (my ~[['hosted-openrouter' 'fixture-key']])
  ;<  ~  bind:m  (setup ~2026.9.23 saved)
  =/  args
    %-  need
    (de:json:html '{"models":[{"provider":"openrouter","model":"selected","zdr":true}]}')
  ;<  *  bind:m  (do-hosted 'mobile' 'models' args)
  ;<  *  bind:m  (do-load head ~)
  ;<  retained=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(model-defaults-set.retained) !>(&))
  ;<  ~  bind:m  (ex-equal !>(model.defaults.retained) !>('selected'))
  ;<  ~  bind:m  (ex-equal !>(zdr.defaults.retained) !>(&))
  (ex-equal !>(provider-keys.retained) !>(provider-keys.saved))
::
++  test-owner-model-selection-survives-first-provision-and-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.9.21 *current-state)
  ;<  initial=current-state  bind:m  get-state
  =/  args
    %-  need
    %-  de:json:html
    '{"provider":"openrouter","model":"owner-model","auth":"api-key","apiKey":"owner-key"}'
  ?>  ?=(%o -.args)
  =.  p.args  (~(put by p.args) 'revision' [%s (revision:settings defaults.initial)])
  ;<  *  bind:m  (do-hosted 'settings' 'settings' args)
  ;<  saved=current-state  bind:m  get-state
  ;<  *  bind:m  (do-load head ~)
  =/  supplied
    %-  need
    %-  de:json:html
    '{"providerKeys":{"openrouter":"platform-key"},"primary":{"provider":"openrouter","model":"platform-model"},"fallbacks":[]}'
  ;<  *  bind:m  (do-hosted 'provision' 'provision' supplied)
  ;<  retained=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(model-defaults-set.saved) !>(&))
  ;<  ~  bind:m  (ex-equal !>(model.defaults.retained) !>('owner-model'))
  (ex-equal !>((key:auth provider-keys.retained 'openrouter')) !>('owner-key'))
::
++  test-provision-rejects-removing-the-active-tlon-default-key
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.9.21 *current-state)
  =/  initial
    %-  need
    %-  de:json:html
    '{"providerKeys":{"basic":"included","openrouter":"personal"},"primary":{"provider":"basic","model":"main"}}'
  ;<  *  bind:m  (do-hosted 'initial' 'provision' initial)
  ;<  before=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(url.defaults.before) !>('tlon://default'))
  =/  snapshot
    %-  need
    %-  de:json:html
    '{"providerKeys":{"openrouter":"replacement"},"primary":{"provider":"openrouter","model":"other"}}'
  ;<  cards=(list card)  bind:m  (do-hosted 'snapshot' 'provision' snapshot)
  =/  response  (snag 0 cards)
  ?>  ?=([%give %fact * %json *] response)
  =/  body  !<(json q.cage.p.response)
  ;<  ~  bind:m  (ex-equal !>(body) !>((error:ha 400 'Invalid provisioning settings.')))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(defaults.after) !>(defaults.before))
  ;<  ~  bind:m  (ex-equal !>(basic-preset.after) !>(basic-preset.before))
  (ex-equal !>(provider-keys.after) !>(provider-keys.before))
::
++  test-credential-cleanup-survives-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved=current-state  *current-state
  =.  api-key.saved  'private'
  =.  provider-keys.saved
    %-  my
    ~[['openai-device' 'subscription'] ['xai-refresh' 'refresh'] ['hosted-openrouter' 'managed']]
  ;<  ~  bind:m  (setup ~2026.9.17 saved)
  =/  args  (pairs:enjs:format ~[['provider' %s 'openai'] ['requestId' %s 'pending-cleanup']])
  ;<  *  bind:m  (do-hosted 'login' 'start' args)
  ;<  *  bind:m  (do-hosted 'cleanup' 'clear-credentials' [%o ~])
  ;<  *  bind:m  (do-load head ~)
  ;<  retained=current-state  bind:m  get-state
  ;<  *  bind:m
    %+  do-iris  /hosted-auth/pending-cleanup/1
    (reply '{"device_auth_id":"PRIVATE_DEVICE","user_code":"VISIBLE_CODE","interval":5}')
  ;<  late-state=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(provider-keys.retained) !>(~))
  ;<  ~  bind:m  (ex-equal !>(api-key.retained) !>(''))
  ;<  ~  bind:m  (ex-equal !>(flows.hosted.retained) !>(~))
  ;<  ~  bind:m  (ex-equal !>(active.openai-auth.retained) !>(~))
  ;<  ~  bind:m  (ex-equal !>(active.xai-auth.retained) !>(~))
  ;<  ~  bind:m  (ex-equal !>(flows.hosted.late-state) !>(~))
  (ex-equal !>(provider-keys.late-state) !>(~))
::
++  sends-hosted-auth-request
  |=  cards=(list card)
  (lien cards |=(c=card ?=([%pass [%hosted-auth *] %arvo %i %request *] c)))
::
++  test-hosted-login-survives-reload-and-disconnect-fences-response
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.9.17 *current-state)
  =/  args  (pairs:enjs:format ~[['provider' %s 'openai'] ['requestId' %s 'integration-login']])
  =/  device
    (reply '{"device_auth_id":"PRIVATE_DEVICE","user_code":"VISIBLE_CODE","interval":5}')
  ;<  *  bind:m  (do-hosted 'start' 'start' args)
  ;<  saved=current-state  bind:m  get-state
  ;<  *  bind:m  (do-load head ~)
  ;<  retained=current-state  bind:m  get-state
  ;<  *  bind:m  (do-iris /hosted-auth/integration-login/1 device)
  ;<  polled=current-state  bind:m  get-state
  ;<  ~  bind:m  (wait ~s5)
  ;<  wake=(list card)  bind:m  (do-arvo /hosted-auth-poll/integration-login/1 [%behn %wake ~])
  ::  Only the wake runs late; what follows is back at the original time.
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now ~2026.9.17)))
  ;<  polling=current-state  bind:m  get-state
  ;<  *  bind:m  (do-hosted 'disconnect' 'disconnect' args)
  ;<  cleared=current-state  bind:m  get-state
  ;<  *  bind:m  (do-iris /hosted-auth/integration-login/2 device)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(hosted.retained) !>(hosted.saved))
  ;<  ~  bind:m
    (ex-equal !>(phase:(~(got by flows.hosted.polled) 'integration-login')) !>(%poll))
  ;<  ~  bind:m  (ex-equal !>(flows.hosted.after) !>(~))
  ;<  ~  bind:m  (ex-equal !>(provider-keys.after) !>(provider-keys.cleared))
  ;<  ~  bind:m
    (ex-equal !>(serial:(~(got by flows.hosted.polling) 'integration-login')) !>(2))
  ;<  ~  bind:m
    (ex-equal !>(pending:(~(got by flows.hosted.polling) 'integration-login')) !>(&))
  (ex-equal !>((sends-hosted-auth-request wake)) !>(&))
::
++  test-hosted-access-rejects-remote-ships
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.9.17 *current-state)
  ;<  ~  bind:m  (set-src ~nec)
  ;<  ~  bind:m  (ex-fail (do-hosted 'foreign' 'status' [%o ~]))
  (ex-fail (do-watch /hosted/foreign))
::
++  test-provision-survives-reload-and-preserves-owner-configuration
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved=current-state  *current-state
  =.  local-mcp-seen.saved  1
  =.  defaults.saved  builtin-config:defaults
  =.  model.defaults.saved  'owner-choice'
  =.  provider-keys.saved  (my ~[['openai-device' 'subscription']])
  =.  mcp-servers.saved  (my ~[['local' ['Local' 'urbit://~zod/mcp-proxy' ~ &]]])
  ;<  ~  bind:m  (setup ~2026.9.17 saved)
  =/  args
    %-  need
    %-  de:json:html
    '{"providerKeys":{"openrouter":"platform","brave":"search"},"fallbacks":[{"provider":"openrouter","model":"z-ai/glm-5.3-flash:nitro"}]}'
  ;<  *  bind:m  (do-hosted 'provision' 'provision' args)
  ;<  next=current-state  bind:m  get-state
  ;<  ~  bind:m
    (ex-equal !>(fallbacks.defaults.next) !>(~[['openrouter' 'z-ai/glm-5.3-flash:nitro']]))
  ::  An explicit empty chain survives subsequent platform provisioning.
  =.  fallbacks.defaults.next  ~
  ;<  *  bind:m  (do-load head `!>(next))
  ;<  *  bind:m  (do-hosted 'again' 'provision' args)
  ;<  after=current-state  bind:m  get-state
  ::  A saved owner choice also takes precedence before initial provisioning;
  ::  start again from the original saved state.
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%defaults defaults.saved]))
  ;<  *  bind:m  (do-hosted 'owner-first' 'provision' args)
  ;<  owner-first=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(fallbacks.defaults.owner-first) !>(~))
  ;<  ~  bind:m  (ex-equal !>(provider-keys.after) !>(provider-keys.next))
  ;<  ~  bind:m  (ex-equal !>(model.defaults.after) !>('owner-choice'))
  ;<  ~  bind:m  (ex-equal !>(fallbacks.defaults.after) !>(~))
  ;<  ~  bind:m
    (ex-equal !>((key:auth provider-keys.after 'openai-device')) !>('subscription'))
  ;<  ~  bind:m  (ex-equal !>((key:auth provider-keys.after 'openrouter')) !>('platform'))
  ;<  ~  bind:m  (ex-equal !>((mcp-granted:ht 'local' tools.defaults.after)) !>(&))
  (ex-equal !>(sessions.after) !>(sessions.saved))
::
::  Bodies of the LLM requests among the emitted cards.
::
++  llm-bodies
  |=  cards=(list card)
  ^-  (list @t)
  %+  murn  cards
  |=  c=card
  ^-  (unit @t)
  ?.  ?=([%pass [%llm *] %arvo %i %request *] c)  ~
  =/  sent=http-card:renew  c
  ?~  body.request.sent  ~
  `q.u.body.request.sent
::
::  Tool names advertised on the owner's first local turn, given the
::  conversation's saved grants.
::
++  owner-turn-tools
  |=  granted=(list tool-grant:h)
  =/  m  (mare ,(list @t))
  ^-  form:m
  =/  saved=current-state  *current-state
  =.  local-mcp-seen.saved  1
  =.  mcp-servers.saved  (my ~[['local' ['Local' 'urbit://~zod/mcp-proxy' ~ &]]])
  ;<  ~  bind:m  (setup ~2026.9.17 saved)
  =/  cfg  builtin-config:defaults
  =.  cfg  cfg(tools granted, url 'https://openrouter.ai/api/v1/chat/completions', key 'fixture-key')
  ;<  *  bind:m  (do-poke %harness-action-1 !>(`action:h`[%new 'owner' (pin:hl cfg)]))
  ;<  caz=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'owner' 'What tools can you use?']))
  =/  requests  (llm-bodies caz)
  ;<  ~  bind:m  (ex-equal !>((lent requests)) !>(1))
  =/  payload  (need (de:json:html (snag 0 requests)))
  =/  tools  (need (get:j payload 'tools'))
  ?>  ?=(%a -.tools)
  %-  pure:m
  (turn p.tools |=(entry=json (string:j (need (get:j entry 'function')) 'name')))
::
++  test-owner-turn-advertises-live-tools-despite-empty-session-grants
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  names=(list @t)  bind:m  (owner-turn-tools ~)
  ;<  ~  bind:m  (ex-equal !>((lien names |=(n=@t =('list_mcp_tools' n)))) !>(&))
  (ex-equal !>((lien names |=(n=@t =('harness_admin' n)))) !>(&))
::
::  A conversation saved with the retired %code grant is offered no run_js.
::
++  test-owner-turn-never-advertises-run-js-even-with-a-saved-code-grant
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  names=(list @t)  bind:m  (owner-turn-tools ~[%code])
  ;<  ~  bind:m  (ex-equal !>((lien names |=(n=@t =('run_js' n)))) !>(|))
  (ex-equal !>((lien names |=(n=@t =('harness_admin' n)))) !>(&))
::
::  The command is evaluated before its input is recorded; a new conversation
::  has no earlier input to take authority from.
::
++  test-owner-status-reports-the-tools-of-its-own-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.9.17 *current-state)
  =/  cfg  builtin-config:defaults
  ;<  *  bind:m  (do-poke %harness-action-1 !>(`action:h`[%new 'owner' (pin:hl cfg(tools ~))]))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%send 'owner' '/status']))
  ;<  after=current-state  bind:m  get-state
  =/  replies
    %+  murn  log:(~(got by sessions.after) 'owner')
    |=  =event:h
    ?.(?=(%command-completed -.event) ~ `body.event)
  ;<  ~  bind:m  (ex-equal !>((lent replies)) !>(1))
  (ex-equal !>((find-sub:ht '(owner turn: ' (snag 0 replies))) !>(&))
::
++  reply
  |=  body=@t
  ^-  client-response:iris
  [%finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
::
::  Model-list requests among the emitted cards.
::
++  model-requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn  cards
  |=  c=card
  ^-  (unit http-card:renew)
  ?.  ?=([%pass [%models *] %arvo %i %request *] c)  ~
  `c
::
++  start-acp-codex-lookup
  =/  m  (mare ,[wire @da])
  ^-  form:m
  =/  saved=current-state  *current-state
  =.  provider-keys.saved  (my ~[['openai-device' 'ACCESS'] ['openai-account' 'ACCOUNT']])
  ;<  ~  bind:m  (setup ~2026.9.17 saved)
  =/  frame
    %+  rap  3
    :~  '{"jsonrpc":"2.0","id":1,"method":"harness/provider/models","params":{"provider":"openai","url":'
        (en:json:html s+(cat 3 catalog-prefix:auth '2.3.4'))  '}}'
    ==
  ;<  first=(list card)  bind:m  (do-acp-frame 1 'fixture' frame)
  ;<  =bowl  bind:m  get-bowl
  =/  at=@da  (add now.bowl ~s3)
  =/  lookup  /codex-release/models/(scot %ud next-model-request.saved)/(scot %da at)
  =/  get=card  [%pass lookup %arvo %i %request [%'GET' codex-release-url:auth ~ ~] [0 0]]
  =/  timer=card  [%pass lookup %arvo %b %wait at]
  ;<  ~  bind:m  (ex-equal !>((lien first |=(c=card =(c get)))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lien first |=(c=card =(c timer)))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((model-requests first)) !>(~))
  (pure:m [lookup at])
::
++  test-acp-fetches-the-codex-release-before-the-authenticated-catalog
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [lookup=wire at=@da]  bind:m  start-acp-codex-lookup
  ;<  ~  bind:m  (wait ~s2)
  ;<  next=(list card)  bind:m  (do-iris lookup (reply '{"version":"1.2.3"}'))
  =/  rest=card  [%pass lookup %arvo %b %rest at]
  ;<  ~  bind:m  (ex-equal !>((lien next |=(c=card =(c rest)))) !>(&))
  =/  requests  (model-requests next)
  ?>  ?=([* ~] requests)
  =/  sent  i.requests
  ;<  ~  bind:m
    (ex-equal !>(url.request.sent) !>('https://chatgpt.com/backend-api/codex/models?client_version=1.2.3'))
  ;<  ~  bind:m
    (ex-equal !>((lien header-list.request.sent |=([k=@t v=@t] =([k v] ['authorization' 'Bearer ACCESS'])))) !>(&))
  (ex-equal !>((lien header-list.request.sent |=([k=@t v=@t] =([k v] ['chatgpt-account-id' 'ACCOUNT'])))) !>(&))
::
++  test-acp-cancelled-lookup-uses-the-bundled-catalog
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [lookup=wire at=@da]  bind:m  start-acp-codex-lookup
  ;<  next=(list card)  bind:m  (do-iris lookup [%cancel ~])
  =/  rest=card  [%pass lookup %arvo %b %rest at]
  ;<  ~  bind:m  (ex-equal !>((lien next |=(c=card =(c rest)))) !>(&))
  =/  sent  (model-requests next)
  (ex-equal !>((turn sent |=(r=http-card:renew url.request.r))) !>(~[device-models:auth]))
::
++  test-acp-catalog-proceeds-when-the-release-lookup-times-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [lookup=wire at=@da]  bind:m  start-acp-codex-lookup
  ;<  ~  bind:m  (wait ~s3)
  ;<  woke=(list card)  bind:m  (do-arvo lookup [%behn %wake ~])
  =/  cancel=card  [%pass lookup %arvo %i %cancel-request ~]
  ;<  ~  bind:m  (ex-equal !>((lien woke |=(c=card =(c cancel)))) !>(&))
  =/  requests  (model-requests woke)
  ?>  ?=([* ~] requests)
  ;<  ~  bind:m  (ex-equal !>(url.request.i.requests) !>(device-models:auth))
  ;<  late=(list card)  bind:m  (do-iris lookup (reply '{"version":"9.9.9"}'))
  (ex-equal !>(late) !>(~))
::
++  test-xai-native-login-and-renewal-survive-head-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.9.17 *current-state)
  ;<  *  bind:m
    %^  do-acp-frame  1  'xai-fixture'
    '{"jsonrpc":"2.0","id":1,"method":"harness/provider/login","params":{"action":"start","provider":"xai","requestId":"xai-integration"}}'
  ;<  *  bind:m
    %+  do-iris  /hosted-auth/xai-integration/1
    %-  reply
    '{"device_code":"PRIVATE","user_code":"ABCD-1234","verification_uri":"https://accounts.x.ai/oauth2/device","expires_in":1800,"interval":5}'
  ;<  ~  bind:m  (wait ~s5)
  ;<  *  bind:m  (do-arvo /hosted-auth-poll/xai-integration/1 [%behn %wake ~])
  ;<  *  bind:m
    %+  do-iris  /hosted-auth/xai-integration/2
    (reply '{"access_token":"ACCESS","refresh_token":"REFRESH","expires_in":3600}')
  ;<  *  bind:m
    (do-iris /hosted-auth/xai-integration/3 (reply '{"data":[{"id":"grok-build"}]}'))
  ;<  saved=current-state  bind:m  get-state
  ;<  ~  bind:m  (wait ~h1)
  ;<  *  bind:m  (do-load head ~)
  ;<  *  bind:m
    %^  do-acp-frame  2  'xai-fixture'
    '{"jsonrpc":"2.0","id":2,"method":"harness/provider/models","params":{"provider":"xai","url":"https://cli-chat-proxy.grok.com/v1/models"}}'
  ;<  pending=current-state  bind:m  get-state
  ;<  *  bind:m  (do-load head ~)
  ;<  renewed=(list card)  bind:m
    %+  do-iris  /xai-renew/1
    %-  reply
    '{"access_token":"ROTATED_ACCESS","refresh_token":"ROTATED_REFRESH","expires_in":3600}'
  ;<  after=current-state  bind:m  get-state
  =/  requests  (model-requests renewed)
  ;<  ~  bind:m  (ex-equal !>(?=(^ requests)) !>(&))
  ?>  ?=(^ requests)
  =/  sent  i.requests
  ;<  ~  bind:m  (ex-equal !>((key:auth provider-keys.saved 'xai-device')) !>('ACCESS'))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by waiting.xai-auth.pending)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(active.openai-auth.pending) !>(~))
  ;<  ~  bind:m
    (ex-equal !>((key:auth provider-keys.after 'xai-device')) !>('ROTATED_ACCESS'))
  ;<  ~  bind:m
    (ex-equal !>((key:auth provider-keys.after 'xai-refresh')) !>('ROTATED_REFRESH'))
  ;<  ~  bind:m  (ex-equal !>(url.request.sent) !>(xai-models:auth))
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  lien  header-list.request.sent
          |=([name=@t value=@t] &(=('authorization' name) =('Bearer ROTATED_ACCESS' value)))
    !>(&)
  %+  ex-equal
    !>(identity:(~(got by catalogs.hosted.after) 'xai'))
  !>((identity:ha provider-keys.after 'xai'))
::  The JSON that answers hosted request .id among .cards.
::
++  hosted-reply
  |=  [id=@t cards=(list card)]
  ^-  json
  =/  replies
    %+  murn  cards
    |=  c=card
    ^-  (unit json)
    ?.  ?=([%give %fact [[%hosted @ ~] ~] %json *] c)  ~
    =/  [give=* fact=* paths=(list path) mark=* data=vase]  c
    ?.  =(~[/hosted/[id]] paths)  ~
    `!<(json data)
  (snag 0 replies)
++  pinned-conversation
  ^-  current-state
  =/  saved=current-state  *current-state
  =/  cfg  builtin-config:defaults
  =.  url.cfg  'https://openrouter.ai/api/v1/chat/completions'
  =.  defaults.saved  cfg
  =.  local-mcp-seen.saved  1
  =.  provider-keys.saved  (my ~[['openrouter' 'fixture-key']])
  =.  sessions.saved  (my ~[['pinned' [~[[%config-replaced (pin:hl cfg(model 'old'))]] 1]]])
  saved
::  The reset-models action resets the conversations, or with dryRun only
::  counts them, and answers both counts. Any other field, or a dryRun that
::  is not a boolean, is refused; hosted-settings knows no reset flag. None
::  of the refused requests or the dry run changes anything.
::
++  test-hosted-reset-models-resets-or-counts-and-refuses-other-fields
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  pinned-conversation
  =/  parse  |=(text=@t (need (de:json:html text)))
  ;<  ~  bind:m  (setup ~2026.9.21 start)
  ;<  loaded=current-state  bind:m  get-state
  ;<  flag=(list card)  bind:m
    (do-hosted 'flag' 'settings' (parse '{"resetConversationModels":true}'))
  ;<  other=(list card)  bind:m
    (do-hosted 'other' 'reset-models' (parse '{"dryRun":true,"model":"other"}'))
  ;<  string=(list card)  bind:m
    (do-hosted 'string' 'reset-models' (parse '{"dryRun":"yes"}'))
  ;<  dry=(list card)  bind:m  (do-hosted 'dry' 'reset-models' (parse '{"dryRun":true}'))
  ;<  refused=current-state  bind:m  get-state
  ;<  reset=(list card)  bind:m  (do-hosted 'reset' 'reset-models' [%o ~])
  ;<  after=current-state  bind:m  get-state
  ;<  caps=(list card)  bind:m  (do-hosted 'caps' 'capabilities' [%o ~])
  =/  status  |=(reply=json (get:j reply 'status'))
  =/  bad  `(unit json)`[~ %n '400']
  =/  counts
    `(unit json)`[~ (pairs:enjs:format ~[['conversationsReset' %n '1'] ['defaultRefused' %n '0']])]
  ;<  ~  bind:m
    %+  ex-equal  !>((hosted-reply 'flag' flag))
    !>((error:ha 400 'Unsupported model setting. Read hosted capabilities.'))
  ;<  ~  bind:m  (ex-equal !>((status (hosted-reply 'other' other))) !>(bad))
  ;<  ~  bind:m  (ex-equal !>((status (hosted-reply 'string' string))) !>(bad))
  ;<  ~  bind:m  (ex-equal !>(sessions.refused) !>(sessions.loaded))
  ;<  ~  bind:m  (ex-equal !>(defaults.refused) !>(defaults.loaded))
  ;<  ~  bind:m  (ex-equal !>((status (hosted-reply 'dry' dry))) !>(`(unit json)`[~ %n '200']))
  ;<  ~  bind:m  (ex-equal !>((get:j (hosted-reply 'dry' dry) 'body')) !>(counts))
  ;<  ~  bind:m  (ex-equal !>((status (hosted-reply 'reset' reset))) !>(`(unit json)`[~ %n '200']))
  ;<  ~  bind:m  (ex-equal !>((get:j (hosted-reply 'reset' reset) 'body')) !>(counts))
  ;<  ~  bind:m
    %+  ex-equal  !>(model:config:(play:hl log:(~(got by sessions.after) 'pinned')))
    !>(`(unit model-settings:h)`~)
  ;<  ~  bind:m  (ex-equal !>(defaults.after) !>(defaults.loaded))
  %+  ex-equal  !>((get:j (need (get:j (hosted-reply 'caps' caps) 'body')) 'modelReset'))
  !>(`(unit json)`[~ %b &])
--
