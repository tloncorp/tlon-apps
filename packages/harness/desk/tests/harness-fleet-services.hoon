::  Owner registrations, bot grants, and the scoped MCP proxy protocol.
/-  h=harness
/+  *test, svc=harness-fleet-services, fleet=harness-fleet,
    proxy=harness-fleet-proxy, wire=harness-provider-wire, effects=harness-effects
|%
++  fresh  (fresh:fleet ~nec 'Scout')
++  live
  |=  [id=@t scope=@t]
  ^-  json
  %-  pairs:enjs:format
  :~  ['provider' %s id]  ['scopes' %s scope]
      ['connected' %b &]  ['expired' %b |]
  ==
++  registry
  |=  scope=@t
  ^-  servers:svc
  =/  connected  (live 'reports' scope)
  =/  expired  (put:wire (live 'expired' 'read') 'expired' [%b &])
  =/  offline  (put:wire (live 'old' 'read') 'connected' [%b |])
  =/  grants=json
    [%a ~[connected expired offline (live 'notes' 'full') (live 'browser' '') (live 'notes_other' '')]]
  (registry:svc ~ `grants)
++  test-only-a-removal-from-oauth-retires-consent
  =/  lost  !>([%grant-removed %reports])
  =/  kept  !>([%grant-added %reports 'ignored'])
  =/  renewed  !>([%grant-refreshed %reports 'ignored'])
  %-  expect
  !>  ?&  =(`'reports' (removed:svc [%fact %oauth-update lost]))
          =(~ (removed:svc [%fact %noun lost]))
          =(~ (removed:svc [%fact %oauth-update kept]))
          =(~ (removed:svc [%fact %oauth-update renewed]))
      ==
++  test-sign-in-gives-no-bot-access
  =/  servers  (registry 'read')
  =/  reports  (~(got by servers) 'oauth-reports')
  =/  key  (need (connector:fleet 'oauth-reports' reports))
  =/  granted  fresh
  =.  tools.granted  (~(put in tools.granted) key)
  =/  allowed  (approved-servers:fleet granted servers)
  %-  expect
  !>  ?&  =(2 ~(wyt by servers))
          =(0 ~(wyt by (approved-servers:fleet fresh servers)))
          =(1 ~(wyt by allowed))
          (~(has by allowed) 'oauth-reports')
          !(~(has by allowed) 'oauth-notes')
          =(0 ~(wyt by (approved-servers:fleet granted (registry 'write'))))
          =(0 ~(wyt by (registry:svc allowed ~)))
      ==
++  test-registration-never-projects-headers-or-url
  =/  args
    (need (de:json:html '{"id":"custom-test","name":"Board","url":"https://example.com/tools","secret":"test-only"}'))
  =/  [id=@t server=mcp-server:h]  (registration:svc args)
  =/  view  (en:json:html (connectors:fleet fresh (my ~[[id server]])))
  %-  expect
  !>  ?&  ?=(^ (find "Board" (trip view)))
          ?=(~ (find "test-only" (trip view)))
          ?=(~ (find "example.com" (trip view)))
          ?=(~ (mole |.((registration:svc (put:wire args 'url' [%s 'http://localhost/'])))))
          ?=(~ (mole |.((registration:svc (put:wire args 'secret' [%s 'line\0abreak'])))))
      ==
++  call
  ^-  tool-call:h
  ['t' 'call_mcp_tool' '{"server":"oauth-reports","name":"notes_read","arguments":"{}"}']
++  project
  |=  [c=tool-call:h checking=?]
  ^-  json
  =/  ordinary  (need (mcp-payload:~(. effects [*bowl:gall ~]) c))
  (need (get:wire (payload:proxy 'reports' c ordinary checking) 'params'))
++  test-requests-pin-the-service-and-check-tool-availability
  =/  lookup  (project ['l' 'list_mcp_tools' '{"server":"oauth-reports","query":"notes"}'] |)
  =/  filters  (need (get:wire lookup 'arguments'))
  =/  check  (project call &)
  =/  sent  (project call |)
  %-  expect
  !>  ?&  =('mcp_search' (str:wire lookup 'name'))
          =('reports' (str:wire filters 'server'))
          =('' (str:wire filters 'query'))
          =('mcp_describe' (str:wire check 'name'))
          =('reports_notes_read' (str:wire (need (get:wire check 'arguments')) 'name'))
          =('mcp_call' (str:wire sent 'name'))
          =('reports_notes_read' (str:wire (need (get:wire sent 'arguments')) 'name'))
      ==
++  reply
  |=  value=@t
  ^-  @t
  =/  part  (pairs:enjs:format ~[['type' %s 'text'] ['text' %s value]])
  =/  result  (pairs:enjs:format ~[['isError' %b |] ['content' %a ~[part]]])
  (en:json:html (pairs:enjs:format ~[['id' %n '1'] ['result' result]]))
++  test-other-service-and-wrong-tool-results-are-never-forwarded
  =/  right  (reply '{"name":"reports_notes_read","inputSchema":{}}')
  =/  wrong  (reply '{"name":"reports_delete"}')
  =/  other  (reply '{"tools":[{"server":"notes","name":"notes_read"}]}')
  =/  discovery=tool-call:h  ['l' 'list_mcp_tools' '{"server":"oauth-reports"}']
  =/  visible  (catalog:proxy 'reports' call right)
  %-  expect
  !>  ?&  ?=(^ (find "notes_read" (trip visible)))
          ?=(~ (find "reports_notes_read" (trip visible)))
          ?=(~ (mole |.((catalog:proxy 'reports' call wrong))))
          ?=(~ (mole |.((catalog:proxy 'reports' discovery other))))
      ==
++  test-only-a-private-moon-can-watch-the-local-proxy
  =/  watch=card:agent:gall
    [%pass /local-mcp/a/1/b %agent [~zod %mcp-proxy] %watch /http-response/local]
  =/  own  (route-card:fleet ~zod ~nec ~)
  =/  room  (route-card:fleet ~zod ~nec `0v1)
  %-  expect
  !>  ?&  ?=([~ %pass [%moon @ %local-mcp *] *] (own watch))
          ?=(~ (room watch))
          ?=(~ ((route-card:fleet ~bud ~nec ~) watch))
      ==
--
