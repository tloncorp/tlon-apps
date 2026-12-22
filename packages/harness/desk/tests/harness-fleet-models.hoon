/-  h=harness
/+  *test, picker=harness-fleet-models, policy=harness-defaults, context=harness-model-context,
    providers=harness-fleet-providers, auth=harness-auth, j=harness-provider-wire
|%
++  response
  |=  [status=@ud body=@t]
  ^-  client-response:iris
  [%finished [status ~] `['application/json' (as-octs:mimes:html body)]]
++  fixture
  ^-  @t
  %+  rap  3
  :~  '{"models":[{"slug":"first","display_name":"First","visibility":"list",'
      '"base_instructions":"PRIVATE","token":"PRIVATE"},'
      '{"slug":"audio","api_backend":"audio"},'
      '{"slug":"old","visibility":"hide"},'
      '{"slug":17},{"slug":"second"}]}'
  ==
++  test-project-only-names-and-ids-of-visible-chat-models
  =/  expected=(list json)
    :~  (pairs:enjs:format ~[['id' %s 'first'] ['name' %s 'First']])
        (pairs:enjs:format ~[['id' %s 'second'] ['name' %s 'second']])
    ==
  (expect-eq !>(expected) !>((catalog:picker 'openai-device' (response 200 fixture))))
++  test-picker-keeps-provider-window-separate-from-capacity
  =/  row  '{"models":[{"slug":"large","max_context_window":872000,"context_window":196000}]}'
  =/  body  (catalog-body:context (response 200 row))
  =/  windows  (need (capacities:context body))
  =/  entry  (pairs:enjs:format ~[['id' %s 'large'] ['name' %s 'large']])
  ;:  weld
      (expect-eq !>(~[entry]) !>((project:picker 'openai-device' body)))
      (expect-eq !>(872.000) !>((~(got by limits.windows) 'large')))
      (expect-eq !>(196.000) !>((~(got by preferred.windows) 'large')))
      (expect-eq !>(~) !>((parse:context (response 401 row))))
  ==
++  test-failure-does-not-publish-an-error-body
  %-  expect
  !>  ?&  =(~ (catalog:picker 'openai-device' (response 401 fixture)))
          =(~ (catalog:picker 'openai-device' (response 200 '{"error":"private"}')))
          =(~ (catalog:picker 'openai-device' (response 200 'invalid')))
          =(~ (catalog:picker 'openai-device' [%cancel ~]))
      ==
++  test-reply-is-bound-to-the-owner-request
  =/  cfg  builtin-config:policy
  =.  model.cfg  'saved'
  =/  result  (reply:picker ~zod cfg 'mine' 'openai-device' | (catalog:picker 'openai-device' (response 200 fixture)))
  =/  expected=json
    %-  pairs:enjs:format
    :~  ['owner' %s '~zod']
        ['provider' %s 'openai-device']
        ['defaultModel' %s 'saved']
        ['status' %s 'disconnected']
        ['models' %a ~]
    ==
  =/  fact=card:agent:gall  [%give %fact ~[/v1/bots/models/mine] %json !>(expected)]
  (expect-eq !>(fact) !>(result))
++  test-token-renewal-is-not-an-account-switch
  =/  keys=(map @t @t)  (malt ~[['openai-account' 'one'] ['openai-device' 'before']])
  =/  renewed  (~(put by keys) 'openai-device' 'after')
  =/  other  (~(put by renewed) 'openai-account' 'two')
  %-  expect
  !>  ?&  =((account:picker keys 'openai-device') (account:picker renewed 'openai-device'))
          !=((account:picker keys 'openai-device') (account:picker other 'openai-device'))
          !=((account:picker keys 'openai-device') (account:picker ~ 'openai-device'))
      ==
++  test-model-cache-holds-only-success-for-five-minutes-on-one-login
  =/  keys=(map @t @t)  (malt ~[['openai-account' 'one'] ['openai-device' 'login']])
  =/  other  (~(put by keys) 'openai-device' 'changed')
  =/  time  ~2026.12.18
  =/  choices  (catalog:picker 'openai-device' (response 200 fixture))
  =/  saved  (remember:picker ~ 'openai-device' keys time choices)
  %-  expect
  !>  ?&  ?=(^ choices)
          =(choices (cached:picker saved 'openai-device' keys (add time ~m4)))
          =(~ (cached:picker saved 'openai-device' keys (add time ~m5)))
          =(~ (cached:picker saved 'openai-device' other time))
          =(~ (cached:picker saved 'openai-device' ~ time))
          =(~ (remember:picker ~ 'openai-device' keys time ~))
          =(saved (remember:picker saved 'openai-device' keys (add time ~m2) ~))
      ==
++  test-truncated-catalog-retries-only-twice-and-only-for-transport-failures
  =/  at  ~2026.12.18
  =/  missing=client-response:iris  [%finished [504 ~] ~]
  =/  wire=^wire  /models/picker/sample/login/openai-device
  =/  once=^wire  /models/picker/sample/login/openai-device/once
  =/  twice=^wire  /models/picker/sample/login/openai-device/twice
  =/  first=card:agent:gall  [%pass once %arvo %b %wait (add at ~s1)]
  =/  last=card:agent:gall  [%pass twice %arvo %b %wait (add at ~s2)]
  %-  expect
  !>  ?&  =(`first (retry:picker at wire missing))
          =(`last (retry:picker at once missing))
          =(~ (retry:picker at twice missing))
          =(~ (retry:picker at wire (response 401 'denied')))
          =(~ (retry:picker at wire (response 429 'limited')))
          =(~ (retry:picker at wire (response 504 'upstream')))
          =(~ (retry:picker at wire (response 200 fixture)))
          =(~ (retry:picker at wire [%cancel ~]))
          =(~ (retry:picker at /llm/other missing))
      ==
++  test-identical-model-ids-retain-the-selected-credential-for-workspaces
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(key 'never-copy', system 'owner only', tools ~, fallbacks ~[['basic' 'default']])
  %-  expect
  !>  %+  levy  sources:providers
      |=  slot=@t
      =/  bot  (choose:providers cfg ~ slot 'same' |)
      =/  extra  [['private' 'never-copy'] headers.bot]
      =/  room  (public-route:providers bot(headers extra, fallbacks fallbacks.cfg))
      ?&  =(slot (credential-for-config:auth bot))
          =(slot (credential-for-config:auth room))
          =('same' model.room)
          =('owner only' system.bot)
          !=(system.bot system.room)
          =(~ tools.bot)
          =('' key.bot)
          =('' key.room)
          =(headers.bot headers.room)
          =(~ fallbacks.room)
          =(~ fallbacks.bot)
      ==
++  test-new-bots-are-routed-on-the-first-event
  =/  base  builtin-config:policy
  =/  old  (initial:providers 'legacy' base ~)
  =/  value  'harness-1:{"provider":"openrouter","model":"org/model:free","zdr":true}'
  =/  bot  (initial:providers value base ~)
  %-  expect
  !>  ?&  =('openai-device' (credential-for-config:auth old))
          =('legacy' model.old)
          =('openrouter' (credential-for-config:auth bot))
          =('org/model:free' model.bot)
          zdr.bot
          zdr:(public-route:providers bot)
          ?=(~ (mole |.((choose:providers base ~ 'xai' 'model' &))))
          ?=(~ (mole |.((choose:providers base ~ 'custom' 'model' |))))
      ==
++  test-save-requires-a-connected-source-and-current-revision
  =/  cfg  builtin-config:policy
  =/  keys=(map @t @t)  (my ~[['openai-device' 'login'] ['anthropic' 'owner-key']])
  =/  args=json
    %-  pairs:enjs:format
    :~  ['provider' %s 'anthropic']
        ['body' %s 'claude']
        ['revision' %s (revision:providers cfg)]
        ['url' %s 'forbidden']
        ['apiKey' %s 'forbidden']
    ==
  =/  bot  (edit:providers cfg keys ~ ~ args)
  %-  expect
  !>  ?&  =('anthropic' (credential-for-config:auth bot))
          =('' key.bot)
          =(~ headers.bot)
          ?=(~ (mole |.((edit:providers cfg ~ ~ ~ args))))
          ?=(~ (mole |.((edit:providers bot keys ~ ~ args))))
          ?=(~ (mole |.((edit:providers cfg keys ~ ~ (put:j args 'provider' [%s 'anthropic-device'])))))
          ?=(~ (mole |.((edit:providers cfg keys ~ ~ (put:j args 'body' [%s 'bad model'])))))
      ==
++  test-local-inference-cannot-use-a-remote-login
  =/  cfg  (choose:providers builtin-config:policy ~ 'claude-code' 'claude-sonnet' |)
  =/  keys=(map @t @t)  (my ~[['openai-device' 'chatgpt'] ['anthropic' 'api'] ['anthropic-device' 'other']])
  =/  slot  (credential-for-config:auth cfg)
  =/  paired  (~(put by keys) slot 'local-key')
  %-  expect
  !>  ?&  =('claude-code' slot)
          =('http://127.0.0.1:12924/v1/chat/completions' url.cfg)
          !(ready:providers slot keys ~)
          ?=(^ (missing:auth keys cfg))
          =(~ (missing:auth paired cfg))
          =(~ (request-headers:auth keys cfg ''))
          =(~[['authorization' 'Bearer local-key']] (request-headers:auth paired cfg (key:auth paired slot)))
          ?=(~ (mole |.((choose:providers cfg ~ slot 'claude-sonnet' &))))
      ==
++  test-managed-model-has-its-own-provisioned-slot
  =/  preset=(unit hosted-preset:h)  `['main' ~[['basic' 'fallback']]]
  =/  keys=(map @t @t)  (my ~[['hosted-basic' 'test']])
  =/  cfg  (choose:providers builtin-config:policy preset 'basic' 'default' &)
  %-  expect
  !>  ?&  !(ready:providers 'basic' keys ~)
          !(ready:providers 'basic' ~ preset)
          (ready:providers 'basic' keys preset)
          =('basic' (credential-for-config:auth cfg))
          =('main' model.cfg)
          =(~[['basic' 'fallback']] fallbacks.cfg)
          =(fallbacks.cfg fallbacks:(public-route:providers cfg))
          zdr.cfg
      ==
++  test-catalog-separates-api-models-from-subscription-models
  =/  api  '{"data":[{"id":"chat","name":"Shown","key":"private"},{"id":"tts-1"},{"id":"text-embedding-3"}]}'
  =/  router  '{"data":[{"id":"org/a","architecture":{"output_modalities":["image"]}},{"id":"org/b","architecture":{"output_modalities":["text"]}}]}'
  =/  anthropic  '{"data":[{"id":"claude","display_name":"Claude"}]}'
  =/  grok  '{"data":[{"model":"grok","name":"Grok"},{"id":"ignored","api_backend":"audio"}]}'
  =/  expected=(list json)  ~[(pairs:enjs:format ~[['id' %s 'chat'] ['name' %s 'Shown']])]
  =/  rows  (catalog:picker 'openai' (response 200 api))
  =/  other  (catalog:picker 'openrouter' (response 200 router))
  =/  keys=(map @t @t)  (my ~[['openai' 'api'] ['openai-device' 'login']])
  =/  saved  (remember:picker ~ 'openai' keys ~2026.1.1 rows)
  %-  expect
  !>  ?&  =(expected rows)
          =(~ (catalog:picker 'openai-device' (response 200 api)))
          =(~ (catalog:picker 'custom' (response 200 api)))
          =(1 (lent other))
          =('org/b' (str:j (snag 0 other) 'id'))
          =('Claude' (str:j (snag 0 (catalog:picker 'anthropic-device' (response 200 anthropic))) 'name'))
          =('Grok' (str:j (snag 0 (catalog:picker 'xai-device' (response 200 grok))) 'name'))
          =(rows (cached:picker saved 'openai' keys ~2026.1.1))
          =(~ (cached:picker saved 'openai-device' keys ~2026.1.1))
          =(~ (cached:picker saved 'openai' (~(put by keys) 'openai' 'new') ~2026.1.1))
          =(/v1/bots/models/openai/request (watch:picker 'request' 'openai'))
      ==
--
