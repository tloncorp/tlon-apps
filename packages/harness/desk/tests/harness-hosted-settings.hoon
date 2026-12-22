/-  h=harness
/+  *test, settings=harness-hosted-settings, hosted=harness-hosted-auth, auth=harness-auth,
    j=harness-workspace-json
|%
++  config
  ^-  config:h
  :*  |  ~  'https://openrouter.ai/api/v1/chat/completions'  'fixture'  ''  ~  'KEEP INSTRUCTIONS'
      80.000  ~[%web]
  ==
++  args
  |=  [revision=@t method=@t]
  %-  pairs:enjs:format
  :~  ['revision' %s revision]  ['provider' %s 'openai']  ['model' %s 'selected-model']
      ['auth' %s method]
  ==
++  test-settings-preserve-instructions-and-grants
  =/  cfg=config:h  config
  =/  result
    %:  apply:settings
      cfg
      (my ~[['openai-device' 'PRIVATE']])
      ~
      (args (revision:settings cfg) 'subscription')
    ==
  ;:  weld
      (expect-eq !>(system.cfg) !>(system.config.result))
      (expect-eq !>(tools.cfg) !>(tools.config.result))
      (expect-eq !>(device-url:auth) !>(url.config.result))
      (expect-eq !>('selected-model') !>(model.config.result))
      (expect-eq !>('') !>(key.config.result))
  ==
++  test-personal-model-edit-retains-and-round-trips-the-managed-fallback
  =/  cfg=config:h  config
  =.  cfg  cfg(url device-url:auth, fallbacks ~[['basic' 'default']])
  =/  keys  (my ~[['openai-device' 'subscription'] ['hosted-basic' 'included']])
  =/  preset=(unit hosted-preset:h)  `['one' ~[['basic' 'two']]]
  =/  input  (args (revision:settings cfg) 'subscription')
  =/  updated  (apply:settings cfg keys preset input)
  =/  data  (need (get:j response.updated 'body'))
  =/  edit  (args (revision:settings config.updated) 'subscription')
  ?>  ?=(%o -.edit)
  =.  p.edit  (~(put by p.edit) 'fallbacks' (need (get:j data 'fallbacks')))
  =/  saved  (apply:settings config.updated keys preset edit)
  ;:  weld
      (expect-eq !>(200) !>((number:j response.updated 'status' 0)))
      (expect-eq !>('selected-model') !>(model.config.updated))
      (expect-eq !>(fallbacks.cfg) !>(fallbacks.config.updated))
      (expect-eq !>(200) !>((number:j response.saved 'status' 0)))
      (expect-eq !>(config.updated) !>(config.saved))
  ==
++  test-subscription-model-edit-after-context-discovery
  =/  cfg=config:h  config
  =/  keys  (my ~[['openai-device' 'SUBSCRIPTION']])
  =/  first  (apply:settings cfg keys ~ (args (revision:settings cfg) 'subscription'))
  =/  body  (need (get:j response.first 'body'))
  =/  input  (args (string:j body 'revision') 'subscription')
  ?>  ?=(%o -.input)
  =.  p.input  (~(put by p.input) 'model' [%s 'another-model'])
  =/  refreshed  config.first(max-context 272.000)
  =/  result  (apply:settings refreshed keys ~ input)
  ;:  weld
      (expect-eq !>(200) !>((number:j response.result 'status' 0)))
      (expect-eq !>('another-model') !>(model.config.result))
      (expect-eq !>(272.000) !>(max-context.config.result))
  ==
++  test-settings-reject-conflicts-without-saving-key
  =/  cfg=config:h  config
  =/  input  (args 'stale-revision' 'api-key')
  ?>  ?=(%o -.input)
  =.  p.input  (~(put by p.input) 'apiKey' [%s 'MUST_NOT_SAVE'])
  =/  result  (apply:settings cfg ~ ~ input)
  ;:  weld
      (expect-eq !>(cfg) !>(config.result))
      (expect-eq !>(~) !>(keys.result))
      (expect-eq !>(409) !>((number:j response.result 'status' 0)))
  ==
++  test-settings-key-is-never-in-response-or-config
  =/  cfg=config:h  config
  =/  input  (args (revision:settings cfg) 'api-key')
  ?>  ?=(%o -.input)
  =.  p.input  (~(put by p.input) 'apiKey' [%s 'PRIVATE_API_KEY'])
  =/  result  (apply:settings cfg ~ ~ input)
  =/  body  (need (get:j response.result 'body'))
  ;:  weld
      (expect-eq !>('PRIVATE_API_KEY') !>((key:auth keys.result 'openai')))
      (expect-eq !>('') !>(key.config.result))
      (expect-eq !>(~) !>((get:j body 'apiKey')))
      (expect-eq !>(~) !>((get:j body 'key')))
  ==
++  test-settings-reject-unsupported-fields
  =/  cfg=config:h  config
  =/  input  (args (revision:settings cfg) 'subscription')
  ?>  ?=(%o -.input)
  =.  p.input  (~(put by p.input) 'unknown' [%a ~])
  =/  result  (apply:settings cfg ~ ~ input)
  ;:  weld
      (expect-eq !>(cfg) !>(config.result))
      (expect-eq !>(400) !>((number:j response.result 'status' 0)))
  ==
++  test-key-management-does-not-switch-provider-or-model
  =/  cfg=config:h  config
  =/  input
    %-  pairs:enjs:format
    ~[['revision' %s (revision:settings cfg)] ['provider' %s 'anthropic'] ['apiKey' %s 'PRIVATE']]
  =/  result  (apply:settings cfg ~ ~ input)
  =/  body  (need (get:j response.result 'body'))
  ;:  weld
      (expect-eq !>(cfg) !>(config.result))
      (expect-eq !>('PRIVATE') !>((key:auth keys.result 'anthropic')))
      %+  expect-eq
        !>  ^-  (unit json)
            :*  ~
                :*  %o
                    %-  my
                    ~[['anthropic' [%b &]] ['openai' [%b |]] ['openrouter' [%b |]] ['xai' [%b |]]]
                ==
            ==
      !>((get:j body 'apiKeys'))
  ==
++  test-clearing-api-key-keeps-subscription-credential
  =/  cfg=config:h  config
  =/  input  (args (revision:settings cfg) 'api-key')
  ?>  ?=(%o -.input)
  =.  p.input  (~(put by p.input) 'apiKey' [%s ''])
  =/  keys  (my ~[['openai' 'API_KEY'] ['openai-device' 'SUBSCRIPTION']])
  =/  result  (apply:settings cfg keys ~ input)
  ;:  weld
      (expect-eq !>('') !>((key:auth keys.result 'openai')))
      (expect-eq !>('SUBSCRIPTION') !>((key:auth keys.result 'openai-device')))
  ==
++  test-settings-require-selected-credential
  =/  cfg=config:h  config
  =/  result
    %:  apply:settings
      cfg
      (my ~[['openai' 'API_KEY']])
      ~
      (args (revision:settings cfg) 'subscription')
    ==
  ;:  weld
      (expect-eq !>(cfg) !>(config.result))
      (expect-eq !>(409) !>((number:j response.result 'status' 0)))
  ==
++  test-hosting-applies-privacy-and-fallbacks-and-fences-routing-edits
  =/  cfg=config:h  config
  =/  input
    %-  need
    %-  de:json:html
    '{"provider":"openrouter","model":"primary","auth":"api-key","zdr":true,"fallbacks":[{"provider":"openrouter","model":"backup"}]}'
  ?>  ?=(%o -.input)
  =.  p.input  (~(put by p.input) 'revision' [%s (revision:settings cfg)])
  =/  keys  (my ~[['openrouter' 'fixture-key']])
  =/  out  (apply:settings cfg keys ~ input)
  =/  body  (need (get:j response.out 'body'))
  =/  stale  (apply:settings config.out keys ~ input)
  ;:  weld
      (expect-eq !>(200) !>((number:j response.out 'status' 0)))
      (expect !>(zdr.config.out))
      (expect-eq !>(`(list model-choice:h)`~[['openrouter' 'backup']]) !>(fallbacks.config.out))
      (expect-eq !>(`json`[%b &]) !>((need (get:j body 'zdr'))))
      (expect-eq !>(409) !>((number:j response.stale 'status' 0)))
  ==
++  test-mobile-model-selection-uses-saved-api-key-without-changing-tools
  =/  config  config
  =/  keys  (my ~[['hosted-openrouter' 'fixture-key']])
  =/  body
    %-  need
    %-  de:json:html
    '{"models":[{"provider":"openrouter","model":"primary","zdr":true},{"provider":"openrouter","model":"backup"}]}'
  =/  out  (apply:settings config keys ~ (models:settings config keys body))
  ;:  weld
      (expect-eq !>(200) !>((number:j response.out 'status' 0)))
      (expect-eq !>('primary') !>(model.config.out))
      (expect-eq !>(tools.config) !>(tools.config.out))
      (expect-eq !>(keys) !>(keys.out))
      (expect !>(zdr.config.out))
  ==
++  test-mobile-model-edit-preserves-subscription-authentication
  =/  config  config
  =/  cfg  config(url device-url:auth)
  =/  keys  (my ~[['openai-device' 'subscription'] ['openai' 'api']])
  =/  body  (need (de:json:html '{"models":[{"provider":"openai","model":"selected"}]}'))
  =/  out  (apply:settings cfg keys ~ (models:settings cfg keys body))
  ;:  weld
      (expect-eq !>(200) !>((number:j response.out 'status' 0)))
      (expect-eq !>(device-url:auth) !>(url.config.out))
      (expect-eq !>('selected') !>(model.config.out))
  ==
++  test-tlon-default-can-be-selected-alongside-a-personal-key
  =/  keys  (my ~[['hosted-basic' 'included'] ['openrouter' 'personal']])
  =/  preset=hosted-preset:h  ['primary' ~[['basic' 'backup']]]
  =/  body  (need (de:json:html '{"models":[{"provider":"basic","model":"default","zdr":true}]}'))
  =/  out  (apply:settings config keys `preset (models:settings config keys body))
  =/  data  (need (get:j response.out 'body'))
  =/  models  (need (get:j data 'defaultModels'))
  =/  own  (need (de:json:html '{"models":[{"provider":"openrouter","model":"primary"}]}'))
  =/  switched  (apply:settings config.out keys `preset (models:settings config.out keys own))
  ;:  weld
      (expect-eq !>(200) !>((number:j response.out 'status' 0)))
      (expect-eq !>('basic') !>((string:j data 'provider')))
      (expect-eq !>('basic') !>((string:j data 'auth')))
      (expect-eq !>('default') !>((string:j data 'model')))
      (expect !>((boolean:j data 'basicAvailable' |)))
      (expect-eq !>('primary') !>((string:j models 'primaryModel')))
      (expect-eq !>(`json`[%a ~[[%s 'backup']]]) !>((need (get:j models 'fallbackModels'))))
      (expect-eq !>(`json`[%a ~]) !>((need (get:j data 'fallbacks'))))
      (expect !>(zdr.config.out))
      (expect-eq !>(fallbacks.preset) !>(fallbacks.config.out))
      (expect-eq !>(200) !>((number:j response.switched 'status' 0)))
      (expect-eq !>('openrouter') !>((credential-for-config:auth config.switched)))
      (expect-eq !>(~) !>(fallbacks.config.switched))
      (expect-eq !>(keys) !>(keys.switched))
  ==
++  test-live-basic-edit-turns-zdr-off
  =/  keys  (my ~[['hosted-basic' 'included']])
  =/  preset=hosted-preset:h  ['primary' ~[['basic' 'backup']]]
  =/  edit
    |=  [cfg=config:h body=@t]
    =/  args  (models:settings cfg keys (need (de:json:html body)))
    (apply:settings cfg keys `preset args)
  =/  on  (edit config '{"models":[{"provider":"basic","model":"default","zdr":true}]}')
  =/  off  (edit config.on '{"models":[{"provider":"basic","model":"default","zdr":false}]}')
  ;:  weld
      (expect !>(zdr.config.on))
      (expect-eq !>(200) !>((number:j response.off 'status' 0)))
      (expect !>(!zdr.config.off))
      (expect-eq !>('basic') !>((credential-for-config:auth config.off)))
      (expect-eq !>(fallbacks.preset) !>(fallbacks.config.off))
  ==
++  test-tlon-default-requires-the-included-key-and-provisioned-preset
  =/  preset=hosted-preset:h  ['primary' ~]
  =/  keys  (my ~[['hosted-openrouter' 'personal']])
  =/  body  (need (de:json:html '{"models":[{"provider":"basic","model":"default"}]}'))
  =/  input  (models:settings config keys body)
  =/  missing-key  (apply:settings config keys `preset input)
  =/  missing-preset  (apply:settings config (my ~[['hosted-basic' 'included']]) ~ input)
  ;:  weld
      (expect-eq !>(409) !>((number:j response.missing-key 'status' 0)))
      (expect-eq !>(409) !>((number:j response.missing-preset 'status' 0)))
      (expect-eq !>(config) !>(config.missing-key))
      (expect-eq !>(keys) !>(keys.missing-key))
  ==
++  test-settings-cannot-override-hosted-models-or-key
  =/  preset=hosted-preset:h  ['primary' ~]
  =/  keys  (my ~[['hosted-basic' 'included']])
  =/  invalid
    |=  [provider=@t model=@t method=@t field=@t value=json]
    =/  input
      %-  pairs:enjs:format
      :~  ['revision' %s (revision:settings config)]
          ['provider' %s provider]  ['model' %s model]  ['auth' %s method]  [field value]
      ==
    =/  out  (apply:settings config keys `preset input)
    &(=(400 (number:j response.out 'status' 0)) =(config config.out) =(keys keys.out))
  =/  route  (pairs:enjs:format ~[['provider' %s 'basic'] ['model' %s 'custom']])
  ;:  weld
      (expect !>((invalid 'basic' 'custom' 'basic' 'zdr' [%b &])))
      (expect !>((invalid 'basic' 'default' 'basic' 'apiKey' [%s 'supplied'])))
      (expect !>((invalid 'basic' 'default' 'basic' 'fallbacks' [%a ~[route]])))
      (expect !>((invalid 'openrouter' 'selected' 'api-key' 'fallbacks' [%a ~[route]])))
  ==
--
