::  Personal connections belong to the owner. Only the sanitized grant
::  list is needed here. The local proxy attaches the OAuth header.
::
/-  h=harness, vf=harness-fleet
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
::  Read only grant lifecycle tags and provider ids on the %oauth wire.
::  Never decode or keep the credential-bearing payload.
++  removed
  |=  =sign:agent:gall
  ^-  (unit @t)
  ?.  &(?=(%fact -.sign) =(%oauth-update p.cage.sign))  ~
  =/  event  q.q.cage.sign
  ?.  ?=([%grant-removed @] event)  ~
  ?.  (provider +.event)  ~
  `+.event
::  +added: read the id only, including on an initial subscription fact
::
++  added
  |=  =sign:agent:gall
  ^-  (unit @t)
  ?.  &(?=(%fact -.sign) =(%oauth-update p.cage.sign))  ~
  =/  event  q.q.cage.sign
  ?.  ?=([%grant-added @ *] event)  ~
  ?.  (provider -.+.event)  ~
  `-.+.event
++  clear
  |=  [access=sharing:vf target=@t exact=?]
  ^+  access
  =/  matches  |=(key=@t ?:(exact =(target key) =(target (end [3 (met 3 target)] key))))
  =.  everyone.access  (silt (skip ~(tap in everyone.access) matches))
  =.  destinations.access
    %-  my
    %+  skip  ~(tap by destinations.access)
    |=([key=@t rows=(map @t @uv)] (matches key))
  access
++  share
  |=  [access=sharing:vf key=@t group=@t audience=@uv enabled=?]
  ^+  access
  =/  rows  (~(gut by destinations.access) key *(map @t @uv))
  =.  rows  ?:(!enabled (~(del by rows) group) (~(put by rows) group audience))
  %=  access
    destinations
      ?~  rows  (~(del by destinations.access) key)
      (~(put by destinations.access) key rows)
  ==
::  Drop old workspace permissions as soon as the audience changes.
::  Removing an invite or returning to an old membership cannot silently
::  restore a grant. The owner's bot selection is independent of this.
::
++  retain-audiences
  |=  [access=sharing:vf live=(map @t @uv)]
  ^+  access
  =.  destinations.access
    %-  my
    %+  murn  ~(tap by destinations.access)
    |=  [key=@t rows=(map @t @uv)]
    ^-  (unit (pair @t (map @t @uv)))
    =/  keep
      %+  skim  ~(tap by rows)
      |=  [group=@t stamp=@uv]
      =(`stamp (~(get by live) group))
    ?~  keep  ~
    `[key (my keep)]
  access
++  allowed
  |=  [access=sharing:vf key=@t group=@t audience=@uv]
  ^-  ?
  ?~  rows=(~(get by destinations.access) key)  |
  =(`audience (~(get by u.rows) group))
::  The proxy sends the initial inventory as %grant-added too. Allow
::  exactly one replay per id present when starting a new subscription.
::  All subsequent additions are account changes, even at equal scopes.
::
++  inventory
  |=  entries=(unit json)
  ^-  (set @t)
  ?.  ?=([~ %a *] entries)  ~
  %-  silt
  %+  turn  p.u.entries
  |=(row=json (str:j row 'provider'))
++  registry
  |=  [registered=servers entries=(unit json) accounts=(map @t @da)]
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
  ::  Keep legacy keys until their account actually changes. A fresh
  ::  authorization with identical scopes must reject stale editor keys.
  =/  scopes  (str:j row 'scopes')
  =/  scope
    %+  scot  %uv
    ?~  epoch=(~(get by accounts) id)  (sham scopes)
    (sham [u.epoch scopes])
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
