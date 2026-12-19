::  Personal connections belong to the owner. Only the sanitized grant
::  list is needed here. The local proxy attaches the OAuth header.
::
/-  h=harness
/+  j=harness-provider-wire, destination=harness-destination
|%
+$  servers  (map @t mcp-server:h)
++  provider
  |=  id=@t
  ^-  ?
  ?.  &((gth (met 3 id) 0) (lte (met 3 id) 96))  |
  ?:  ?=(?(%owner %browser %kernel-browser %mcp %list %self %urbit) id)  |
  ::  the proxy splits tool names at the first underscore
  ?.  &((gte (end 3 id) 'a') (lte (end 3 id) 'z'))  |
  %+  levy  (trip id)
  |=  c=@
  |(=(c '-') &((gte c 'a') (lte c 'z')) &((gte c '0') (lte c '9')))
++  linked
  |=  [id=@t server=mcp-server:h]
  ^-  ?
  ?&  enabled.server  =(~ headers.server)
      =('oauth://' (end 3^8 url.server))
      =(id (cat 3 'oauth-' name.server))
      (provider name.server)
  ==
++  grants
  |=  =bowl:gall
  ^-  (unit json)
  =/  our  (scot %p our.bowl)
  =/  now  (scot %da now.bowl)
  ?.  .^(? %gu /[our]/oauth/[now]/$)  ~
  ?.  .^(? %gu /[our]/mcp-proxy/[now]/$)  ~
  `.^(json %gx /[our]/oauth/[now]/grants/json)
::  %oauth also sends grants on this wire. Recognize only a removal
::  tag and provider id. Never decode or keep a credential-bearing fact.
++  removed
  |=  =sign:agent:gall
  ^-  (unit @t)
  ?.  &(?=(%fact -.sign) =(%oauth-update p.cage.sign))  ~
  =/  event  q.q.cage.sign
  ?.  ?=([%grant-removed @] event)  ~
  ?.  (provider +.event)  ~
  `+.event
++  registry
  |=  [registered=servers entries=(unit json)]
  ^-  servers
  ::  scoped aliases are never sourced from a saved ACP URL
  =/  base=servers
    %-  my
    %+  skip  ~(tap by registered)
    |=([id=@t server=mcp-server:h] =('oauth://' (end 3^8 url.server)))
  ?.  ?=([~ %a *] entries)  base
  %-  ~(gas by base)
  %+  murn  p.u.entries
  |=  row=json
  ^-  (unit [@t mcp-server:h])
  =/  id  (str:j row 'provider')
  ?.  ?&  (provider id)
          =(`[%b &] (get:j row 'connected'))
          =(`[%b |] (get:j row 'expired'))
      ==
    ~
  =/  scope  (scot %uv (sham (str:j row 'scopes')))
  `[(cat 3 'oauth-' id) id (rap 3 'oauth://' id '/' scope ~) ~ &]
++  prefix
  |=  id=@t
  ^-  @t
  (rap 3 'oauth/' id '/' ~)
++  uses-oauth
  |=  flags=(set @t)
  ^-  ?
  (lien ~(tap in flags) |=(flag=@t =('oauth/' (end 3^6 flag))))
++  registration
  |=  args=json
  ^-  [id=@t server=mcp-server:h]
  =/  id  (str:j args 'id')
  =/  name  (str:j args 'name')
  =/  url  (str:j args 'url')
  =/  token  (str:j args 'secret')
  ?>  ?&  =('custom-' (end 3^7 id))  (provider id)
          !=('' name)  (lte (met 3 name) 100)
          (levy (trip name) |=(c=@ (gte c 32)))
          (lte (met 3 url) 2.048)
          =('https://' (end 3^8 url))
          ?=(~ (check:destination %curl | url))
          (levy (trip url) |=(c=@ &((gth c 32) (lth c 127) !=(c '#') !=(c 92))))
          (lte (met 3 token) 8.192)
          (levy (trip token) |=(c=@ &((gth c 32) (lth c 127))))
      ==
  =/  headers=(list [@t @t])
    ?:  =('' token)  ~
    ~[['authorization' (cat 3 'Bearer ' token)]]
  [id name url headers &]
--
