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
::  an OpenRouter conversation whose header a switch drops, whose
::  fallbacks, instructions and tools it keeps, and whose context limit
::  differs from the fallback a new model gets. A conversation records no key.
++  on-openrouter
  ^-  config:h
  =/  cfg=config:h  builtin-config:policy
  %=  cfg
    url  openrouter-url
    key  ''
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
::  /model on a conversation that set .cfg as its own, as the full
::  configuration its new choice gives.
++  select
  |=  [arg=@t cfg=config:h defaults=config:h slots=(list @t)]
  ^-  [config=(unit config:h) body=@t]
  =/  v=view:h  *view:h
  =/  out  (run:cmd ['model' arg] v(own (pin:hl cfg), config cfg) defaults (connected slots))
  :_  body.out
  (bind config.out |=(own=session-config:h (fill:hl own cfg(key ''))))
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
++  test-model-command-pins-the-model-in-use-and-keeps-instructions-and-tools
  =/  defaults=config:h  builtin-config:policy
  =.  defaults
    %=  defaults
      url  openrouter-url
      headers  ~[['x-test' 'private']]
      fallbacks  ~[['openrouter' 'backup']]
      zdr  &
    ==
  =/  own=session-config:h  [~ 'Keep me' ~[%clay]]
  =/  v=view:h  *view:h
  =/  result
    (run:cmd ['model' 'vendor/other'] v(own own, config (fill:hl own defaults)) defaults disconnected)
  =/  pinned  (model-of:hl defaults(model 'vendor/other', max-context 800.000))
  (expect-eq !>(`own(model `pinned)) !>(config.result))
::  A provider switch on a conversation that uses the default pins it to the
::  settings the switch gives; /model default makes it follow again.
++  test-a-provider-switch-pins-a-following-conversation
  =/  defaults  on-openrouter
  =/  own=session-config:h  [~ system.defaults tools.defaults]
  =/  v=view:h  *view:h
  =.  v  v(own own, config (fill:hl own defaults))
  =/  switched-out  (run:cmd ['model' 'openai/gpt-6.1-sol'] v defaults (connected ~['openai']))
  =/  chosen  (need config.switched-out)
  =/  back  (run:cmd ['model' 'default'] v(own chosen) defaults disconnected)
  ;:  weld
      %+  expect-eq
        !>(`(model-of:hl (switched defaults openai-url ~ 'gpt-6.1-sol')))
      !>(model.chosen)
      (expect-eq !>(`own) !>(config.back))
  ==
++  test-an-explicit-openrouter-model-leaves-the-hosted-preset
  =/  cfg  on-openrouter
  =.  cfg  cfg(url 'tlon://default', fallbacks ~[['basic' 'backup']])
  =/  out  (select 'openrouter/vendor/model' cfg cfg ~['openrouter' 'basic'])
  =/  selected  (need config.out)
  ;:  weld
      (expect-eq !>(openrouter-url) !>(url.selected))
      (expect-eq !>('vendor/model') !>(model.selected))
      (expect-eq !>(~) !>(fallbacks.selected))
      (expect-eq !>(~) !>(config:(select 'vendor/model' cfg cfg ~['basic'])))
  ==
++  test-qualified-model-switches-to-openai-subscription
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(key 'router-only', headers ~[['x-provider' 'router-only']])
  =.  cfg  cfg(url 'https://openrouter.ai/api/v1/chat/completions')
  =/  out  (select 'openai/gpt-6.1-sol' cfg cfg ~['openai-device'])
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
  (expect-eq !>(`(unit session-config:h)`~) !>(config.out))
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
  =/  private  (select 'openai/gpt-5.6-luna' cfg(zdr &, fallbacks ~) cfg ~['openai'])
  =/  private-missing  (select 'openai/gpt-5.6-luna' cfg(zdr &, fallbacks ~) cfg ~)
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
  =/  private  (select 'anthropic/claude-x' cfg(zdr &, fallbacks ~) cfg ~['openai' 'anthropic'])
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
++  test-model-default-unpins-and-keeps-instructions-and-tools
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(system 'Keep me', tools ~[%clay], model 'old', fallbacks ~[['openrouter' 'old']])
  =/  defaults  cfg(url 'https://example.test/api', model 'new', max-context 123.456)
  =/  v=view:h  *view:h
  =/  result  (run:cmd ['model' 'default'] v(own (pin:hl cfg), config cfg) defaults disconnected)
  (expect-eq !>(`[~ 'Keep me' ~[%clay]]) !>(config.result))
++  test-model-says-whether-the-conversation-set-it
  =/  cfg=config:h  builtin-config:policy
  =/  v=view:h  *view:h
  =.  config.v  cfg
  =/  following  (run:cmd ['model' ''] v(own [~ system.cfg tools.cfg]) cfg disconnected)
  =/  pinned  (run:cmd ['model' ''] v(own (pin:hl cfg)) cfg disconnected)
  ;:  weld
      (expect !>((find-sub:ht '(the default)' body.following)))
      (expect !>((find-sub:ht '(set for this conversation)' body.pinned)))
  ==
++  test-status-reports-the-turns-tools-not-the-saved-grants
  =/  cfg=config:h  builtin-config:policy
  =/  v=view:h  *view:h
  =.  config.v  cfg(tools ~[%clay])
  =/  granted=(list tool-grant:h)  ~[%clay %web %admin]
  =/  owner  (evaluate:cmd ['status' ''] v cfg ~ ~ granted & disconnected)
  =/  other  (evaluate:cmd ['status' ''] v cfg ~ ~ ~ | disconnected)
  =/  line  'Tool grants: 3 (owner turn: saved grants do not limit it)\0a'
  ;:  weld
      (expect-eq !>(~) !>(events.owner))
      (expect !>((find-sub:ht line body.owner)))
      (expect !>((find-sub:ht 'Tool grants: 0\0a' body.other)))
  ==
++  test-model-change-saves-the-saved-grants-not-the-turns-tools
  =/  cfg=config:h  builtin-config:policy
  =/  v=view:h  *view:h
  =.  config.v  cfg(tools ~[%clay])
  =.  own.v  (pin:hl config.v)
  =/  result  (evaluate:cmd ['model' 'vendor/other'] v cfg ~ ~ ~[%clay %web %admin] & disconnected)
  ?>  ?=([[%config-replaced *] ~] events.result)
  (expect-eq !>(`(list tool-grant:h)`~[%clay]) !>(tools.config.i.events.result))
++  test-command-model-validation
  =/  result  (run:cmd ['model' 'two names'] *view:h builtin-config:policy disconnected)
  (expect-eq !>(`(unit session-config:h)`~) !>(config.result))
++  test-command-replay-has-no-inference-or-usage
  =/  log=(list event:h)
    :~  [%command-completed 0v1 'help' help:cmd]
        [%input-received [0v1 [%acp 'fixture'] ~ ~ ~2000.1.1 [%user '/help']]]
        [%config-replaced (pin:hl builtin-config:policy)]
    ==
  ?>  ?=(^ log)
  =/  v  (play:hl log)
  =/  branch  (branch:hs 'fixture' [log 0] 3)
  =/  projected  (event-json:hj i.log)
  %-  expect
  !>  ?&  =(~ (next:hs (resolve-view:hs v builtin-config:policy) ~ log ~ %none))
          =([0 0] total.v)  =(2 (lent (transcript:hl log)))
          ?=([~ %reply *] (outcome:hl v))  ?=(%& -.branch)  ?=(%o -.projected)
      ==
::  Zero data retention from the defaults counts: a named provider other than
::  OpenRouter is refused up front, the current one included, and the
::  conversation keeps its settings.
++  test-a-named-provider-without-zdr-is-refused-when-the-default-requires-it
  =/  cfg  on-openrouter
  =/  anthropic  cfg(url anthropic-url, fallbacks ~)
  =/  switch  (select 'anthropic/claude-x' cfg cfg(zdr &, fallbacks ~) ~['anthropic'])
  =/  same  (select 'anthropic/claude-y' anthropic cfg(zdr &, fallbacks ~) ~['anthropic'])
  =/  router  (select 'openrouter/vendor/model' anthropic cfg(zdr &, fallbacks ~) ~['openrouter'])
  =/  refusal  'Zero data retention routing requires OpenRouter.'
  ;:  weld
      (expect-eq !>(`(unit config:h)`~) !>(config.switch))
      %+  expect-eq
        !>  %+  rap  3
            :~  refusal  ' If this is an OpenRouter model ID copied from settings, '
                'send /model openrouter/anthropic/claude-x'
            ==
      !>(body.switch)
      (expect-eq !>(`(unit config:h)`~) !>(config.same))
      (expect-eq !>(refusal) !>(body.same))
      (expect-eq !>('Model set to: openrouter / vendor/model') !>(body.router))
      (expect-eq !>(|) !>(zdr:(need config.router)))
  ==
::  A bare model id keeps the current provider, which is checked too.
++  test-a-bare-model-id-off-openrouter-is-refused-when-the-default-requires-zdr
  =/  cfg  on-openrouter
  =/  anthropic  cfg(url anthropic-url, fallbacks ~)
  =/  refused  (select 'claude-y' anthropic cfg(zdr &, fallbacks ~) ~['anthropic'])
  =/  router  (select 'claude-y' cfg cfg(zdr &, fallbacks ~) ~)
  =/  today  (select 'claude-y' anthropic cfg ~['anthropic'])
  ;:  weld
      (expect-eq !>(`(unit config:h)`~) !>(config.refused))
      (expect-eq !>('Zero data retention routing requires OpenRouter.') !>(body.refused))
      (expect-eq !>('Model set to: openrouter / claude-y') !>(body.router))
      (expect-eq !>(`cfg(model 'claude-y', max-context 800.000)) !>(config.router))
      (expect-eq !>('Model set to: anthropic / claude-y') !>(body.today))
      (expect-eq !>(`anthropic(model 'claude-y', max-context 800.000)) !>(config.today))
  ==
::  /model default says when it turns the conversation's own zero data
::  retention off, and is unchanged otherwise.
++  test-model-default-says-only-when-zdr-turns-off
  =/  cfg=config:h  on-openrouter
  =.  fallbacks.cfg  ~
  =/  v=view:h  *view:h
  =/  default
    |=  [mine=? theirs=?]
    body:(run:cmd ['model' 'default'] v(own (pin:hl cfg(zdr mine)), config cfg) cfg(zdr theirs) disconnected)
  =/  plain  'Using the default model, including later changes: openrouter / gpt-6-luna'
  =/  following
    body:(run:cmd ['model' 'default'] v(own [~ 'Keep me' ~], config cfg) cfg(zdr |) disconnected)
  ;:  weld
      (expect-eq !>((cat 3 plain ' Zero data retention is now off here, as in the default.')) !>((default & |)))
      (expect-eq !>(plain) !>((default & &)))
      (expect-eq !>(plain) !>((default | |)))
      (expect-eq !>(plain) !>((default | &)))
      (expect-eq !>(plain) !>(following))
  ==
::  /status and /model say whether the next request requires zero data
::  retention and whose setting asks for it.
++  test-status-and-model-show-zero-data-retention
  =/  cfg=config:h  on-openrouter
  =.  fallbacks.cfg  ~
  =/  v=view:h  *view:h
  =/  line
    |=  [own=session-config:h theirs=?]
    =/  w  v(own own, config (fill:hl own cfg(zdr theirs)))
    =/  status  body:(evaluate:cmd ['status' ''] w cfg(zdr theirs) ~ ~ ~ | disconnected)
    =/  model  body:(run:cmd ['model' ''] w cfg(zdr theirs) disconnected)
    =/  status-lines  (to-wain:format status)
    =/  model-lines  (to-wain:format model)
    ?>  =((snag 1 status-lines) (snag 1 model-lines))
    (snag 1 status-lines)
  =/  following=session-config:h  [~ 'Keep me' ~]
  ;:  weld
      (expect-eq !>('Zero data retention: off') !>((line following |)))
      (expect-eq !>('Zero data retention: off') !>((line (pin:hl cfg(zdr |)) |)))
      (expect-eq !>('Zero data retention: on (default)') !>((line following &)))
      (expect-eq !>('Zero data retention: on (default)') !>((line (pin:hl cfg(zdr |)) &)))
      (expect-eq !>('Zero data retention: on (this conversation)') !>((line (pin:hl cfg(zdr &)) |)))
      (expect-eq !>('Zero data retention: on') !>((line (pin:hl cfg(zdr &)) &)))
  ==
--
