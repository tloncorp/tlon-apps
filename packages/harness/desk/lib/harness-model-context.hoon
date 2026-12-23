::  Model capacity comes from the selected provider and authentication route.
::  Catalog responses cannot change credentials, instructions or tool grants.
/-  h=harness
/+  auth=harness-auth, provider=harness-provider, runner=harness-runner
|%
++  endpoint
  |=  credential=@t
  ^-  (unit @t)
  ?+  credential  ~
    %openai  `'https://api.openai.com/v1/models'
    %openai-device  `device-models:auth
    %claude-code  `local-claude-models:auth
    %anthropic  `'https://api.anthropic.com/v1/models?limit=1000'
    %anthropic-device  `'https://api.anthropic.com/v1/models?limit=1000'
    %xai  `'https://api.x.ai/v1/models'
    %xai-device  `xai-models:auth
    ?(%basic %openrouter)  `'https://openrouter.ai/api/v1/models'
  ==
++  identity
  |=  [keys=(map @t @t) credential=@t]
  (sham [(endpoint credential) (key:auth keys credential) (key:auth keys 'openai-account')])
++  credentials
  |=  config=config:h
  ^-  (list @t)
  :*  (credential-for-config:auth config)
      (turn fallbacks.config |=(choice=model-choice:h provider.choice))
  ==
++  remember
  |=  [catalogs=model-contexts:h keys=(map @t @t) credential=@t windows=(map @t @ud)]
  ^-  model-contexts:h
  ?~  windows  catalogs
  =/  current  (identity keys credential)
  =/  saved  (~(get by catalogs) credential)
  =/  retained=(map @t @ud)
    ?~  saved  ~
    ?:(=(current identity.u.saved) windows.u.saved ~)
  ::  Missing metadata keeps a known limit for the same authenticated route.
  =/  remaining  ~(tap by `(map @t @ud)`windows)
  |-  ^-  model-contexts:h
      ?~  remaining  (~(put by catalogs) credential [current retained])
      =/  [model=@t capacity=@ud]  i.remaining
      =?  retained  (gth capacity 0)  (~(put by retained) model capacity)
      $(remaining t.remaining)
++  resolve
  |=  [config=config:h keys=(map @t @t) catalogs=model-contexts:h]
  ^-  config:h
  =/  credential  (credential-for-config:auth config)
  =/  saved  (~(get by catalogs) credential)
  ?~  saved  config
  ?.  =(identity.u.saved (identity keys credential))  config
  (apply config credential windows.u.saved)
::  The working budget never raises a route's capacity. A provider's
::  preferred window supersedes the local target only on the matching route.
++  working
  |=  [config=config:h keys=(map @t @t) preferred=model-contexts:h long=?]
  ^-  @ud
  ?:  |(long ?=(^ (route:runner url.config)))  max-context.config
  =/  target  (resolve config(max-context 272.000) keys preferred)
  (min max-context.config max-context.target)
::  Decode a bounded response once for both capacity and picker projections.
++  catalog-body
  |=  response=client-response:iris
  ^-  (unit json)
  ?.  ?=(%finished -.response)  ~
  ?.  ?&  (gte status-code.response-header.response 200)
          %+  lth
            status-code.response-header.response
          300
      ==
    ~
  ?~  full-file.response  ~
  ?:  (gth p.data.u.full-file.response 16.777.216)  ~
  (de:json:html q.data.u.full-file.response)
++  parse
  |=  response=client-response:iris
  (capacities (catalog-body response))
++  capacities
  |=  body=(unit json)
  ^-  (unit [limits=(map @t @ud) preferred=(map @t @ud)])
  ?~  body  ~
  =/  parsed  (mole |.((parse-model-list:provider u.body)))
  ?~  parsed  ~
  :-  ~
  %+  roll  u.parsed
  |=  [model=model-info:provider windows=[limits=(map @t @ud) preferred=(map @t @ud)]]
  ?~  context.model  windows
  ?:  =(0 u.context.model)  windows
  =.  limits.windows  (~(put by limits.windows) id.model u.context.model)
  ?~  preferred.model  windows
  ?:  =(0 u.preferred.model)  windows
  windows(preferred (~(put by preferred.windows) id.model u.preferred.model))
++  apply
  |=  [config=config:h credential=@t windows=(map @t @ud)]
  ^-  config:h
  ?.  =(credential (credential-for-config:auth config))  config
  =/  capacity  (~(get by windows) model.config)
  ?~  capacity  config
  config(max-context u.capacity)
--
