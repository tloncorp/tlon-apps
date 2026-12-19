::  the owner selects an existing credential slot, never a URL, header,
::  key, or inherited fallback. the route lives in the engine's defaults.
/-  h=harness
/+  auth=harness-auth, routing=harness-model-routing, policy=harness-defaults,
    context=harness-model-context, provision=harness-hosted-provision,
    j=harness-workspace-json, settings=harness-hosted-settings
|%
++  sources
  ^-  (list @t)
  :~  'openai-device'  'claude-code'  'anthropic-device'  'xai-device'
      'openai'  'anthropic'  'openrouter'  'xai'
  ==
++  subscription
  |=  slot=@t
  ^-  (unit @t)
  ?+  slot  ~
    %openai-device      `'openai'
    %anthropic-device   `'anthropic'
    %xai-device         `'xai'
  ==
++  supported
  |=  slot=@t
  (lien sources |=(known=@t =(known slot)))
++  ready
  |=  [slot=@t keys=(map @t @t) preset=(unit hosted-preset:h)]
  ?&  ?:(=('basic' slot) ?=(^ preset) (supported slot))
      !=('' (key:auth keys slot))
  ==
++  choices
  |=  [keys=(map @t @t) preset=(unit hosted-preset:h)]
  ^-  json
  =/  available  (ready 'basic' keys preset)
  ::  Existing provisioned connections can still be selected. The
  ::  virtual editor never accepts Claude subscription credentials.
  =/  offered
    %+  skim  sources
    |=  name=@t
    |(!=('anthropic-device' name) (ready name keys preset))
  :-  %a
  %+  turn  ?:(available ['basic' offered] offered)
  |=  slot=@t
  %-  pairs:enjs:format
  :~  ['id' %s slot]
      ['connected' %b (ready slot keys preset)]
  ==
++  revision  revision:settings
++  valid
  |=  model=@t
  ?&  !=('' model)
      (lte (met 3 model) 128)
      (levy (trip model) |=(c=@ &((gth c 32) !=(127 c))))
  ==
++  choose
  |=  $:  cfg=config:h  preset=(unit hosted-preset:h)
          slot=@t  model=@t  zdr=?
      ==
  ^-  config:h
  ?:  =('basic' slot)
    ?>  =('default' model)
    (select:provision cfg(zdr zdr) (need preset))
  ?>  &((supported slot) (valid model) |(!zdr =('openrouter' slot)))
  =/  sub  (subscription slot)
  =/  route=[url=@t headers=(list [name=@t value=@t])]
    ?:  =('claude-code' slot)  [local-claude-url:auth ~]
    (provider-route:routing (fall sub slot) ?=(^ sub))
  ?>  !=('' url.route)
  %=  cfg
    url  url.route
    headers  headers.route
    model  model
    max-context  fallback-context:policy
    key  ''
    fallbacks  ~
    zdr  zdr
  ==
++  edit
  |=  $:  cfg=config:h  keys=(map @t @t)  preset=(unit hosted-preset:h)
          catalogs=model-contexts:h  args=json
      ==
  ^-  config:h
  ?>  =((revision cfg) (string:j args 'revision'))
  =/  slot  (string:j args 'provider')
  ?>  (ready slot keys preset)
  =/  model  (string:j args 'body')
  =/  chosen  (choose cfg preset slot model (boolean:j args 'zdr' zdr.cfg))
  (resolve:context chosen keys catalogs)
::  +initial: steward's model field is an opaque runner setting
::
::  an existing bare model id denotes the original chatgpt route.
::  initialize a new engine in one event, before its first message.
++  initial
  |=  [value=@t cfg=config:h preset=(unit hosted-preset:h)]
  ^-  config:h
  =/  base  builtin-config:policy
  =/  prefix  'harness-1:'
  =/  n  (met 3 prefix)
  ?.  =(prefix (end [3 n] value))
    =.  model.base  ?:(=('' value) model.cfg value)
    base
  ?>  (lte (met 3 value) 1.024)
  =/  args  (need (de:json:html (rsh [3 n] value)))
  %:  choose
    base  preset  (string:j args 'provider')
    (string:j args 'model')  (boolean:j args 'zdr' |)
  ==
++  current
  |=  $:  cfg=config:h  keys=(map @t @t)  preset=(unit hosted-preset:h)
          catalogs=model-contexts:h
      ==
  ^-  config:h
  =?  cfg  &(?=(^ preset) =('basic' (credential-for-config:auth cfg)))
    (select:provision cfg (need preset))
  (resolve:context cfg keys catalogs)
::  +public-route: only model settings cross into a workspace
::
++  public-route
  |=  cfg=config:h
  ^-  config:h
  =/  slot  (credential-for-config:auth cfg)
  =/  claude  (provider-route:routing 'anthropic' &)
  %*  .  builtin-config:policy
    url  url.cfg
    headers  ?:(=('anthropic-device' slot) headers.claude ~)
    model  model.cfg
    max-context  max-context.cfg
    fallbacks  ?:(=('basic' slot) fallbacks.cfg ~)
    zdr  zdr.cfg
  ==
--
