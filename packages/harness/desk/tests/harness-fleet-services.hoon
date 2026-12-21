::  Owner registrations, bot grants, and the scoped MCP proxy protocol.
/-  h=harness, vf=harness-fleet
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
  (registry:svc ~ `grants ~)
++  test-only-a-removal-from-oauth-retires-consent
  =/  lost  !>([%grant-removed %reports])
  =/  kept  !>([%grant-added %reports 'ignored'])
  =/  renewed  !>([%grant-refreshed %reports 'ignored'])
  %-  expect
  !>  ?&  =(`'reports' (removed:svc [%fact %oauth-update lost]))
          =(~ (removed:svc [%fact %noun lost]))
          =(~ (removed:svc [%fact %oauth-update kept]))
          =(~ (removed:svc [%fact %oauth-update renewed]))
          =(`'reports' (added:svc [%fact %oauth-update kept]))
          =(~ (added:svc [%fact %oauth-update renewed]))
          =(~ (added:svc [%fact %oauth-update lost]))
          =(~ (added:svc [%fact %noun kept]))
      ==
++  test-unclaimed-or-changed-registration-gives-no-bot-access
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
          =(0 ~(wyt by (registry:svc allowed ~ ~)))
      ==
++  test-a-second-account-with-identical-scopes-needs-new-consent
  =/  entries=json  [%a ~[(live 'reports' 'read')]]
  =/  before  (registry:svc ~ `entries (my ~[['reports' ~2026.1.1]]))
  =/  after  (registry:svc ~ `entries (my ~[['reports' ~2026.1.2]]))
  =/  key  (need (connector:fleet 'oauth-reports' (~(got by before) 'oauth-reports')))
  =/  bot  fresh
  =.  tools.bot  (~(put in tools.bot) key)
  %-  expect
  !>  ?&  =(before (approved-servers:fleet bot before))
          =(~ (approved-servers:fleet bot after))
          (~(has in (inventory:svc `entries)) 'reports')
      ==
++  test-workspace-grant-needs-the-exact-service-bot-workspace-and-members
  =/  servers  (registry 'read')
  =/  key  (need (connector:fleet 'oauth-reports' (~(got by servers) 'oauth-reports')))
  =/  scout  fresh
  =.  tools.scout  (~(put in tools.scout) key)
  =/  enabled  (approved-servers:fleet scout servers)
  =/  share  (share:svc *sharing:vf key 'one' 0v1 &)
  =/  off  (share:svc share key 'one' 0v1 |)
  %-  expect
  !>  ?&  !=(~ enabled)
          =(enabled (shared-servers:fleet share 'one' 0v1 servers))
          =(~ (shared-servers:fleet share 'one' 0v1 (approved-servers:fleet fresh servers)))
          =(~ (shared-servers:fleet share 'one' 0v1 (registry 'write')))
          =(~ (shared-servers:fleet share 'one' 0v2 enabled))
          =(~ (shared-servers:fleet share 'two' 0v1 enabled))
          =(~ (shared-servers:fleet off 'one' 0v1 enabled))
      ==
++  test-member-change-or-withdrawn-invite-cannot-revive-old-consent
  =/  key  'oauth/reports/1'
  =/  access=sharing:vf  [(silt ~[key]) ~ ~]
  =.  access  (share:svc access key 'one' 0v1 &)
  =.  access  (share:svc access key 'two' 0v2 &)
  =/  then  (retain-audiences:svc access (my ~[['one' 0v3] ['two' 0v2]]))
  =/  back  (retain-audiences:svc then (my ~[['one' 0v1] ['two' 0v2]]))
  %-  expect
  !>  ?&  !(allowed:svc back key 'one' 0v1)
          !(allowed:svc back key 'one' 0v3)
          (allowed:svc back key 'two' 0v2)
          (~(has in everyone.back) key)
          =(~ destinations:(retain-audiences:svc access ~))
      ==
++  test-release-clears-only-this-provider-for-workspaces-and-future-bots
  =/  key  'oauth/reports/1'
  =/  keep  'oauth/reports-extra/2'
  =/  access=sharing:vf  [(silt ~[key keep]) ~ ~]
  =.  access  (share:svc access key 'one' 0v1 &)
  =.  access  (share:svc access keep 'one' 0v1 &)
  =/  revoked  (clear:svc access (prefix:svc 'reports') |)
  %-  expect
  !>  ?&  !(allowed:svc revoked key 'one' 0v1)
          !(~(has in everyone.revoked) key)
          (~(has in everyone.revoked) keep)
          (allowed:svc revoked keep 'one' 0v1)
          =(*sharing:vf (clear:svc revoked keep &))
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
++  test-local-proxy-cards-route-to-the-exact-private-or-room-engine
  =/  watch=card:agent:gall
    [%pass /local-mcp/a/1/b %agent [~zod %mcp-proxy] %watch /http-response/local]
  =/  own  (route-card:fleet ~zod ~nec ~)
  =/  room  (route-card:fleet ~zod ~nec `0v1)
  %-  expect
  !>  ?&  ?=([~ %pass [%moon @ %local-mcp *] *] (own watch))
          ?=([~ %pass [%room @ %local-mcp *] *] (room watch))
          ?=(~ ((route-card:fleet ~bud ~nec ~) watch))
          ?=(~ ((route-card:fleet ~bud ~nec `0v1) watch))
          ?=(~ (room [%pass /unexpected/a/1/b %agent [~zod %mcp-proxy] %watch /http-response/local]))
          ?=(~ (room [%pass /local-mcp/a/1/b %agent [~zod %mcp-proxy] %watch /unexpected]))
          ?=(~ (room [%pass /local-mcp/a/1/b %agent [~zod %mcp-proxy] %poke %other !>(~)]))
          ?=([~ %pass [%room @ %local-mcp *] %agent * %leave ~] (room [%pass /local-mcp/a/1/b %agent [~zod %mcp-proxy] %leave ~]))
      ==
++  test-room-loopback-only-accepts-a-local-mcp-effect
  =/  route  (route-card:fleet ~zod ~nec `0v1)
  =/  poke
    |=  [ship=@p a=action:h]
    ^-  card:agent:gall
    :*  %pass  /local-mcp-request/s/1/c  %agent  [ship %harness]
        %poke  %harness-effect  !>(`effect:h`[1 a])
    ==
  =/  local=action:h  [%local-mcp 's' 'c']
  %-  expect
  !>  ?&  ?=([~ %pass [%room @ %local-mcp-request *] %agent [@ %harness] %poke %harness-room-mcp *] (route (poke ~zod local)))
          ?=(~ (route (poke ~bud local)))
          ?=(~ (route (poke ~zod [%cancel 's'])))
      ==
--
