::  Ordered, bounded model failover. Routing never carries credentials or
::  relaxes the request's privacy policy, instructions, or tool grants.
/-  h=harness
/+  auth=harness-auth, provider=harness-provider, j=harness-workspace-json,
    context=harness-model-context, policy=harness-defaults
|%
++  endpoint
  |=  name=@t
  ?:  =('basic' name)  basic-url:provider
  ?:  =('openrouter' name)  openrouter-url:provider
  ?:  =('openai' name)  'https://api.openai.com/v1/responses'
  ?:  =('anthropic' name)  'https://api.anthropic.com/v1/messages'
  ?:  =('xai' name)  'https://api.x.ai/v1/chat/completions'
  ''
::  +named: a model as its provider's name and its id, as /model takes them
++  named
  |=  [url=@t model=@t]
  ^-  model-choice:h
  :_  model
  ?:(=(basic-url:provider url) 'basic' (provider-for-url:provider url))
::  An explicit OpenRouter model leaves the managed preset and its fallbacks.
++  personal-model
  |=  [settings=model-settings:h model=@t has-key=?]
  ^-  (each model-settings:h @t)
  ?.  has-key  [%| 'Connect this provider before selecting its model: openrouter']
  :-  %&
  %=  settings
    url  openrouter-url:provider
    model  model
    headers  ~
    fallbacks  ~
    max-context  fallback-context:policy
  ==
++  provider-route
  |=  [provider=@t subscription=?]
  ^-  [url=@t headers=(list [name=@t value=@t])]
  ?.  subscription  [(endpoint provider) ~]
  ?+  provider  ['' ~]
    %openai  [device-url:auth ~]
    %anthropic  [(endpoint provider) ~[['anthropic-beta' 'oauth-2025-04-20']]]
    %xai  [xai-url:auth ~]
  ==
++  parse
  |=  value=json
  ^-  (list model-choice:h)
  ?>  ?=(%a -.value)
  ?>  (lte (lent p.value) 4)
  =/  models
    %+  turn  p.value
    |=  entry=json
    =/  name  (string:j entry 'provider')
    =/  model  (string:j entry 'model')
    ?>  &(!=('' (endpoint name)) !=('' model) (lte (met 3 model) 256))
    [name model]
  ?>  =((lent models) (lent ~(tap in (silt models))))
  models
++  managed-fallback  `model-choice:h`['basic' 'default']
::  Freeze the selected preset in the request alongside the other routes.
++  expand-fallbacks
  |=  [config=config:h preset=(unit hosted-preset:h)]
  ^-  config:h
  =.  fallbacks.config
    %-  zing
    %+  turn  fallbacks.config
    |=  choice=model-choice:h
    ^-  (list model-choice:h)
    ?.  =(choice managed-fallback)  ~[choice]
    ?~  preset  ~
    [['basic' primary.u.preset] fallbacks.u.preset]
  config
++  next
  |=  [config=config:h keys=(map @t @t) catalogs=model-contexts:h]
  ^-  (unit config:h)
  selected:(select-next config keys catalogs)
++  select-next
  |=  [config=config:h keys=(map @t @t) catalogs=model-contexts:h]
  ^-  [selected=(unit config:h) reason=@t]
  =/  reason=@t  'not_configured'
  |-
  ^-  [selected=(unit config:h) reason=@t]
  ?~  fallbacks.config  [~ reason]
  =/  choice  i.fallbacks.config
  =/  remaining=config:h  config(fallbacks t.fallbacks.config)
  =/  url  (endpoint provider.choice)
  ?:  =('' url)  $(config remaining, reason 'unknown_provider')
  ?:  &(zdr.config !=('openrouter' (provider-for-url:provider url)))
    $(config remaining, reason 'privacy_policy')
  ?:  &(=(url url.config) =(model.choice model.config))
    $(config remaining, reason 'same_model')
  =/  candidate
    %=  remaining
      url  url
      model  model.choice
      headers  ~
      key  ''
      max-context  fallback-context:policy
    ==
  ?:  |(=('' (key:auth keys provider.choice)) ?=(^ (missing:auth keys candidate)))
    $(config remaining, reason 'missing_credentials')
  [`(resolve:context candidate keys catalogs) 'eligible_route']
++  active
  |=  [view=view:h req=@ud]
  ^-  config:h
  ?:  &(?=(^ route.view) =(req req.u.route.view))  config.u.route.view
  config.view
--
