::  A complete platform key snapshot replaces only platform-owned slots.
/-  h=harness
/+  ht=harness-tools, j=harness-workspace-json, routing=harness-model-routing,
    policy=harness-defaults, tz=harness-timezone, auth=harness-auth
|%
++  apply
  |=  $:  config=config:h  keys=(map @t @t)  servers=(map mcp-server-id:h mcp-server:h)  args=json
          initialize=?
      ==
  ^-  [config=config:h keys=(map @t @t) preset=(unit hosted-preset:h)]
  =/  supplied  (need (get:j args 'providerKeys'))
  =/  primary  (get:j args 'primary')
  =/  choice  (bind primary |=(entry=json (snag 0 (parse:routing [%a ~[entry]]))))
  =/  chain  (bind (get:j args 'fallbacks') parse:routing)
  =/  preset=(unit hosted-preset:h)
    ?~  choice  ~
    ?.  =('basic' provider.u.choice)  ~
    =/  fallbacks  (fall chain ~)
    ?>  (levy fallbacks |=(entry=model-choice:h =('basic' provider.entry)))
    `[model.u.choice fallbacks]
  =.  config
    ?^  preset
      ?.  |(initialize =((endpoint:routing 'basic') url.config))  config
      (select config(zdr |(initialize zdr.config)) u.preset)
    ?.  initialize  config
    =.  fallbacks.config  (fall chain fallbacks.config)
    ?~  choice  config
    %*  .  config
      url  (endpoint:routing provider.u.choice)
      model  model.u.choice
      zdr  =('openrouter' provider.u.choice)
      key  ''
      headers  ~
      max-context  fallback-context:policy
    ==
  ?>  ?=(%o -.supplied)
  =/  names=(list @t)  ~['openai' 'anthropic' 'xai' 'openrouter' 'basic' 'brave']
  =/  valid
    %+  levy  ~(tap by p.supplied)
    |=  [name=@t value=json]
    ?&  (lien names |=(candidate=@t =(candidate name)))
        ?=(%s -.value)
        (lte (met 3 p.value) 8.192)
    ==
  ?>  valid
  ::  Absent platform keys remove their slot; owner-managed keys stay intact.
  =.  keys
    =/  remaining  names
    |-
    ^+  keys
    ?~  remaining  keys
    =/  slot  (cat 3 'hosted-' i.remaining)
    =/  value  (~(get by p.supplied) i.remaining)
    ?~  value  $(remaining t.remaining, keys (~(del by keys) slot))
    ?>  ?=(%s -.u.value)
    $(remaining t.remaining, keys (~(put by keys) slot p.u.value))
  ?:  &(=((endpoint:routing 'basic') url.config) =('' (key:auth keys 'basic')))
    !!
  =/  grants
    %+  turn  (enabled-mcp:ht servers)
    |=  id=@t
    `tool-grant:h`[%mcp id]
  =.  tools.config  ~(tap in (~(uni in (silt tools.config)) (silt grants)))
  [config keys preset]
++  select
  |=  [config=config:h preset=hosted-preset:h]
  ^-  config:h
  =/  url  (endpoint:routing 'basic')
  %*  .  config
    url  url
    model  primary.preset
    fallbacks  fallbacks.preset
    key  ''
    headers  ~
    max-context
      ?:  &(=(url url.config) =(primary.preset model.config))  max-context.config
      fallback-context:policy
  ==
::  Initialize the owner timezone once; re-provisioning preserves owner choices.
++  timezone
  |=  [current=(unit @t) args=json]
  ^-  (unit @t)
  =/  supplied  (get:j args 'timezone')
  ?~  supplied  current
  ?>  ?=(%s -.u.supplied)
  ?>  (valid:tz p.u.supplied)
  ?^  current  current
  `p.u.supplied
--
