/-  h=harness
/+  *test, cmd=harness-command, hl=harness, hs=harness-session, hj=harness-json,
    policy=harness-defaults, ht=harness-tools, auth=harness-auth
|%
++  disconnected  |=(slot=@t |)
++  connected
  |=  slots=(list @t)
  |=(slot=@t (~(has in (silt slots)) slot))
++  openrouter-url  'https://openrouter.ai/api/v1/chat/completions'
++  openai-url  'https://api.openai.com/v1/responses'
++  anthropic-url  'https://api.anthropic.com/v1/messages'
++  oauth-beta  ['anthropic-beta' 'oauth-2025-04-20']
++  xai-url  'https://api.x.ai/v1/chat/completions'
::  an OpenRouter conversation whose key and header a switch drops, whose
::  fallbacks, instructions and tools it keeps, and whose context limit
::  differs from the fallback a new model gets.
++  on-openrouter
  ^-  config:h
  =/  cfg=config:h  builtin-config:policy
  %=  cfg
    url  openrouter-url
    key  'router-only'
    headers  ~[['x-provider' 'router-only']]
    system  'Keep me'
    tools  ~[%clay]
    fallbacks  ~[['xai' 'grok-fallback']]
    max-context  200.000
  ==
++  switched
  |=  [cfg=config:h url=@t headers=(list [name=@t value=@t]) model=@t]
  ^-  config:h
  cfg(url url, headers headers, key '', model model, max-context fallback-context:policy)
++  select
  |=  [arg=@t cfg=config:h defaults=config:h slots=(list @t)]
  =/  v=view:h  *view:h
  (run:cmd ['model' arg] v(config cfg) defaults (connected slots))
++  test-command-whitespace-and-model-path
  =/  want=(unit command:cmd)  `['model' 'vendor/model']
  (expect-eq !>(want) !>((parse:cmd ' \09/model vendor/model\0a')))
++  test-paths-and-prose-are-not-commands
  %-  expect
  !>  ?&  ?=(~ (parse:cmd '/tmp/file'))
          ?=(~ (parse:cmd '//status'))
          ?=(~ (parse:cmd 'please /stop'))
          ?=(~ (parse:cmd '/'))
      ==
++  test-only-exact-stop-interrupts
  (expect !>(&((stopping:cmd '/stop\0a') !(stopping:cmd '/stop now') !(stopping:cmd '/stopping'))))
++  test-unknown-command-is-local
  =/  parsed  (need (parse:cmd '/unknown'))
  =/  result  (run:cmd parsed *view:h builtin-config:policy disconnected)
  %-  expect
  !>(&(=(~ config.result) =('Unknown command. Send /help for the available commands.' body.result)))
++  test-model-change-preserves-authority
  =/  cfg=config:h  builtin-config:policy
  =.  cfg
    cfg(system 'Keep me', tools ~[%clay], key 'fixture-secret', headers ~[['x-test' 'private']])
  =/  v=view:h  *view:h
  =/  result  (run:cmd ['model' 'vendor/other'] v(config cfg) builtin-config:policy disconnected)
  =/  expected  cfg(model 'vendor/other', max-context 800.000)
  (expect-eq !>(`expected) !>(config.result))
++  test-qualified-model-switches-to-openai-subscription
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(key 'router-only', headers ~[['x-provider' 'router-only']])
  =.  cfg  cfg(url 'https://openrouter.ai/api/v1/chat/completions')
  =/  v=view:h  *view:h
  =.  config.v  cfg
  =/  connected  |=(slot=@t =('openai-device' slot))
  =/  out  (run:cmd ['model' 'openai/gpt-6.1-sol'] v cfg connected)
  =/  selected  (need config.out)
  ;:  weld
      (expect-eq !>('Model set to: openai / gpt-6.1-sol') !>(body.out))
      (expect-eq !>('https://chatgpt.com/backend-api/codex/responses') !>(url.selected))
      (expect-eq !>('') !>(key.selected))
      (expect-eq !>(~) !>(headers.selected))
  ==
++  test-openrouter-qualified-model-retains-vendor-prefix
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(url 'https://openrouter.ai/api/v1/chat/completions')
  =/  v=view:h  *view:h
  =/  out  (run:cmd ['model' 'openrouter/openai/gpt-6.1-sol'] v(config cfg) cfg disconnected)
  (expect-eq !>('Model set to: openrouter / openai/gpt-6.1-sol') !>(body.out))
++  test-unavailable-provider-keeps-current-model
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(url 'https://openrouter.ai/api/v1/chat/completions')
  =/  v=view:h  *view:h
  =/  out  (run:cmd ['model' 'openai/gpt-6.1-sol'] v(config cfg) cfg disconnected)
  (expect-eq !>(`(unit config:h)`~) !>(config.out))
::  with both OpenAI credentials, the API key is used only when the defaults
::  select it; otherwise the subscription.
++  test-a-switch-uses-the-api-key-only-when-the-defaults-select-it
  =/  cfg  on-openrouter
  =/  both  ~['openai' 'openai-device']
  =/  api  (select 'openai/gpt-5.6-luna' cfg cfg(url openai-url) both)
  =/  login  (select 'openai/gpt-5.6-luna' cfg cfg(url device-url:auth) both)
  =/  other  (select 'openai/gpt-5.6-luna' cfg cfg both)
  ;:  weld
      (expect-eq !>('Model set to: openai / gpt-5.6-luna') !>(body.api))
      (expect-eq !>(`(switched cfg openai-url ~ 'gpt-5.6-luna')) !>(config.api))
      (expect-eq !>('openai') !>((credential-for-config:auth (need config.api))))
      (expect-eq !>(`(switched cfg device-url:auth ~ 'gpt-5.6-luna')) !>(config.login))
      (expect-eq !>('openai-device') !>((credential-for-config:auth (need config.login))))
      (expect-eq !>(config.login) !>(config.other))
  ==
++  test-a-switch-uses-the-one-connected-credential
  =/  cfg  on-openrouter
  =/  api  (select 'openai/gpt-5.6-luna' cfg cfg(url device-url:auth) ~['openai'])
  =/  login  (select 'openai/gpt-5.6-luna' cfg cfg(url openai-url) ~['openai-device'])
  ;:  weld
      (expect-eq !>(`(switched cfg openai-url ~ 'gpt-5.6-luna')) !>(config.api))
      (expect-eq !>(`(switched cfg device-url:auth ~ 'gpt-5.6-luna')) !>(config.login))
  ==
++  test-a-prefix-naming-the-current-provider-keeps-the-route
  =/  cfg  on-openrouter
  =/  api  cfg(url openai-url)
  =/  login  cfg(url anthropic-url, headers ~[oauth-beta], key '')
  =/  same-api  (select 'openai/gpt-5.6-luna' api api ~)
  =/  same-login  (select 'anthropic/claude-x' login login ~)
  ;:  weld
      (expect-eq !>(`api(model 'gpt-5.6-luna', max-context 800.000)) !>(config.same-api))
      (expect-eq !>(`login(model 'claude-x', max-context 800.000)) !>(config.same-login))
      (expect-eq !>('Model set to: anthropic / claude-x') !>(body.same-login))
  ==
::  on OpenRouter, each refusal suggests the argument as an OpenRouter model,
::  and zero data retention is checked before the credential.
++  test-on-openrouter-a-refused-switch-names-the-openrouter-model
  =/  cfg  on-openrouter
  =/  missing  (select 'openai/gpt-5.6-luna' cfg cfg ~)
  =/  private  (select 'openai/gpt-5.6-luna' cfg(zdr &) cfg ~['openai'])
  =/  private-missing  (select 'openai/gpt-5.6-luna' cfg(zdr &) cfg ~)
  =/  zdr-refusal
    %+  rap  3
    :~  'Zero data retention routing requires OpenRouter. '
        'If this is an OpenRouter model ID copied from settings, '
        'send /model openrouter/openai/gpt-5.6-luna'
    ==
  =/  connect-refusal
    %+  rap  3
    :~  'Connect this provider before selecting its model: openai. '
        'If this is an OpenRouter model ID copied from settings, '
        'send /model openrouter/openai/gpt-5.6-luna'
    ==
  ;:  weld
      (expect-eq !>(`(unit config:h)`~) !>(config.missing))
      (expect-eq !>(connect-refusal) !>(body.missing))
      (expect-eq !>(`(unit config:h)`~) !>(config.private))
      (expect-eq !>(zdr-refusal) !>(body.private))
      (expect-eq !>(zdr-refusal) !>(body.private-missing))
  ==
++  test-off-openrouter-a-refused-switch-is-unchanged
  =/  cfg  on-openrouter
  =.  url.cfg  openai-url
  =/  missing  (select 'anthropic/claude-x' cfg cfg ~['openai'])
  =/  private  (select 'anthropic/claude-x' cfg(zdr &) cfg ~['openai' 'anthropic'])
  ;:  weld
      (expect-eq !>(`(unit config:h)`~) !>(config.missing))
      %+  expect-eq
        !>('Connect this provider before selecting its model: anthropic')
      !>(body.missing)
      (expect-eq !>(`(unit config:h)`~) !>(config.private))
      (expect-eq !>('Zero data retention routing requires OpenRouter.') !>(body.private))
  ==
++  test-an-openrouter-model-is-written-with-its-vendor
  =/  cfg  on-openrouter
  =/  stays  (select 'openrouter/openai/gpt-5.6-luna' cfg cfg ~['openai'])
  =/  direct  cfg(url openai-url)
  =/  moves  (select 'openrouter/openai/gpt-5.6-luna' direct direct ~['openrouter'])
  =/  refused  (select 'openrouter/openai/gpt-5.6-luna' direct direct ~['openai'])
  ;:  weld
      (expect-eq !>('Model set to: openrouter / openai/gpt-5.6-luna') !>(body.stays))
      (expect-eq !>(`cfg(model 'openai/gpt-5.6-luna', max-context 800.000)) !>(config.stays))
      %+  expect-eq
        !>(`(switched direct openrouter-url ~ 'openai/gpt-5.6-luna'))
      !>(config.moves)
      (expect-eq !>('openrouter') !>((credential-for-config:auth (need config.moves))))
      (expect-eq !>(`(unit config:h)`~) !>(config.refused))
      %+  expect-eq
        !>('Connect this provider before selecting its model: openrouter')
      !>(body.refused)
  ==
::  OpenRouter's own vendor names are not provider prefixes.
++  test-x-ai-is-an-openrouter-vendor-and-xai-a-provider
  =/  cfg  on-openrouter
  =/  vendor  (select 'x-ai/grok' cfg cfg ~['xai' 'xai-device'])
  =/  named  (select 'xai/grok' cfg cfg ~['xai'])
  ;:  weld
      (expect-eq !>('Model set to: openrouter / x-ai/grok') !>(body.vendor))
      (expect-eq !>(`cfg(model 'x-ai/grok', max-context 800.000)) !>(config.vendor))
      (expect-eq !>('Model set to: xai / grok') !>(body.named))
      (expect-eq !>(`(switched cfg xai-url ~ 'grok')) !>(config.named))
  ==
++  test-a-switch-adds-and-removes-the-anthropic-subscription-header
  =/  cfg  on-openrouter
  =/  to  (select 'anthropic/claude-x' cfg cfg ~['anthropic-device'])
  =/  login  (need config.to)
  =/  away  (select 'openai/gpt-5.6-luna' login cfg ~['openai'])
  ;:  weld
      (expect-eq !>(`(switched cfg anthropic-url ~[oauth-beta] 'claude-x')) !>(config.to))
      (expect-eq !>('anthropic-device') !>((credential-for-config:auth login)))
      (expect-eq !>(`(switched cfg openai-url ~ 'gpt-5.6-luna')) !>(config.away))
  ==
::  a model on another provider gets the fallback even under the same model
::  string; the same model on the same provider keeps the current limit.
++  test-a-new-provider-gets-the-fallback-and-the-same-model-keeps-its-limit
  =/  cfg  on-openrouter
  =.  model.cfg  'gpt-5.6-luna'
  =/  moved  (select 'openai/gpt-5.6-luna' cfg cfg ~['openai'])
  =/  renamed  (select 'openai/gpt-6.1-sol' cfg cfg ~['openai'])
  =/  same  (select 'gpt-5.6-luna' cfg cfg ~)
  =/  same-named  (select 'openrouter/gpt-5.6-luna' cfg cfg ~)
  ;:  weld
      (expect-eq !>(`(switched cfg openai-url ~ 'gpt-5.6-luna')) !>(config.moved))
      (expect-eq !>(fallback-context:policy) !>(max-context:(need config.moved)))
      (expect-eq !>(`(switched cfg openai-url ~ 'gpt-6.1-sol')) !>(config.renamed))
      (expect-eq !>(`cfg) !>(config.same))
      (expect-eq !>(200.000) !>(max-context:(need config.same)))
      (expect-eq !>(`cfg) !>(config.same-named))
  ==
::  the Anthropic API key is used when it is the one connected credential or
::  the defaults select it, and its route carries no subscription header.
++  test-a-switch-to-anthropic-by-api-key-has-no-subscription-header
  =/  cfg  on-openrouter
  =/  both  ~['anthropic' 'anthropic-device']
  =/  one  (select 'anthropic/claude-x' cfg cfg ~['anthropic'])
  =/  api  (select 'anthropic/claude-x' cfg cfg(url anthropic-url) both)
  =/  login  (select 'anthropic/claude-x' cfg cfg both)
  =/  selected  (need config.one)
  ;:  weld
      (expect-eq !>('Model set to: anthropic / claude-x') !>(body.one))
      (expect-eq !>(`(switched cfg anthropic-url ~ 'claude-x')) !>(config.one))
      (expect-eq !>(anthropic-url) !>(url.selected))
      (expect-eq !>('claude-x') !>(model.selected))
      (expect-eq !>('anthropic') !>((credential-for-config:auth selected)))
      (expect-eq !>(~) !>(headers.selected))
      (expect-eq !>(fallbacks.cfg) !>(fallbacks.selected))
      (expect-eq !>(tools.cfg) !>(tools.selected))
      (expect-eq !>(config.one) !>(config.api))
      (expect-eq !>(`(switched cfg anthropic-url ~[oauth-beta] 'claude-x')) !>(config.login))
  ==
::  the xAI subscription is used when it is the one connected credential or
::  the defaults do not select the API key.
++  test-a-switch-to-xai-by-subscription-uses-the-grok-proxy
  =/  cfg  on-openrouter
  =/  both  ~['xai' 'xai-device']
  =/  one  (select 'xai/grok' cfg cfg ~['xai-device'])
  =/  login  (select 'xai/grok' cfg cfg both)
  =/  api  (select 'xai/grok' cfg cfg(url xai-url) both)
  =/  selected  (need config.one)
  ;:  weld
      (expect-eq !>('Model set to: xai / grok') !>(body.one))
      (expect-eq !>(`(switched cfg xai-url:auth ~ 'grok')) !>(config.one))
      (expect-eq !>(xai-url:auth) !>(url.selected))
      (expect-eq !>('grok') !>(model.selected))
      (expect-eq !>('xai-device') !>((credential-for-config:auth selected)))
      (expect-eq !>(~) !>(headers.selected))
      (expect-eq !>(fallbacks.cfg) !>(fallbacks.selected))
      (expect-eq !>(tools.cfg) !>(tools.selected))
      (expect-eq !>(config.one) !>(config.login))
      (expect-eq !>(`(switched cfg xai-url ~ 'grok')) !>(config.api))
      (expect-eq !>('xai') !>((credential-for-config:auth (need config.api))))
  ==
++  test-default-model-preserves-instructions-and-tools
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(system 'Keep me', tools ~[%clay])
  =/  defaults
    %=  cfg  url  'https://example.test/api'  model  'new'  headers  ~[['x-test' 'fixture']]
      max-context  123.456
    ==
  =/  v=view:h  *view:h
  =/  result  (run:cmd ['model' 'default'] v(config cfg) defaults disconnected)
  (expect-eq !>(`defaults) !>(config.result))
++  test-status-reports-the-turns-tools-not-the-saved-grants
  =/  cfg=config:h  builtin-config:policy
  =/  v=view:h  *view:h
  =.  config.v  cfg(tools ~[%clay])
  =/  granted=(list tool-grant:h)  ~[%clay %web %admin]
  =/  owner  (evaluate:cmd ['status' ''] v cfg ~ ~ granted & disconnected)
  =/  other  (evaluate:cmd ['status' ''] v cfg ~ ~ ~ | disconnected)
  =/  line  'Tool grants: 3 (owner turn: saved grants do not limit it, except Run JS)\0a'
  ;:  weld
      (expect-eq !>(~) !>(events.owner))
      (expect !>((find-sub:ht line body.owner)))
      (expect !>((find-sub:ht 'Tool grants: 0\0a' body.other)))
  ==
++  test-model-change-saves-the-saved-grants-not-the-turns-tools
  =/  cfg=config:h  builtin-config:policy
  =/  v=view:h  *view:h
  =.  config.v  cfg(tools ~[%clay])
  =/  result  (evaluate:cmd ['model' 'vendor/other'] v cfg ~ ~ ~[%clay %web %admin] & disconnected)
  ?>  ?=([[%config-replaced *] ~] events.result)
  (expect-eq !>(`(list tool-grant:h)`~[%clay]) !>(tools.config.i.events.result))
++  test-command-model-validation
  =/  result  (run:cmd ['model' 'two names'] *view:h builtin-config:policy disconnected)
  (expect-eq !>(`(unit config:h)`~) !>(config.result))
++  test-command-replay-has-no-inference-or-usage
  =/  log=(list event:h)
    :~  [%command-completed 0v1 'help' help:cmd]
        [%input-received [0v1 [%acp 'fixture'] ~ ~ ~2000.1.1 [%user '/help']]]
        [%config-replaced builtin-config:policy]
    ==
  ?>  ?=(^ log)
  =/  v  (play:hl log)
  =/  branch  (branch:hs 'fixture' [log 0] 3)
  =/  projected  (event-json:hj i.log)
  %-  expect
  !>  ?&  =(~ (next:hs v ~ log ~))  =([0 0] total.v)  =(2 (lent (transcript:hl log)))
          ?=([~ %reply *] (outcome:hl v))  ?=(%& -.branch)  ?=(%o -.projected)
      ==
--
