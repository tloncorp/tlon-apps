::  Same-ship MCP discovery and calls use the proxy's aggregate catalog.
/-  h=harness
/+  w=harness-provider-wire
|%
++  id
  |=  our=@p
  ^-  @t
  (cat 3 (scot %p our) '-mcp')
++  url
  |=  our=@p
  ^-  @t
  (rap 3 'urbit://' (scot %p our) '/mcp-proxy' ~)
++  aggregate
  |=  [our=@p key=@t server=mcp-server:h]
  ^-  ?
  &(enabled.server =(key (id our)) =(url.server (url our)))
++  ensure
  |=  [registry=(map mcp-server-id:h mcp-server:h) seen=@ud our=@p present=?]
  ^-  [seen=@ud registry=(map mcp-server-id:h mcp-server:h)]
  ?.  &(present =(0 seen))  [seen registry]
  ::  Existing custom/disabled entries win. The durable marker also respects
  ::  later removal; polling must not silently recreate a deleted server.
  ?:  (~(has by registry) (id our))  [1 registry]
  [1 (~(put by registry) (id our) [(id our) (url our) ~ &])]
++  browser-path  '/apps/mcp/mcp/browser'
++  request
  |=  [token=@t payload=json browser=(unit [name=@t args=json])]
  ^-  (unit inbound-request:eyre)
  ?:  =('' token)  ~
  ::  The single-server endpoint checks whether the browser upstream is enabled.
  =?  payload  ?=(^ browser)
    =/  params  (pairs:enjs:format ~[['name' %s name.u.browser] ['arguments' args.u.browser]])
    (put:w payload 'params' params)
  =/  req=request:http
    :*  %'POST'  ?:(?=(^ browser) browser-path '/apps/mcp/mcp')
        :~  ['host' 'localhost']
            ['content-type' 'application/json']
            ['accept' 'application/json, text/event-stream']
            ['x-api-key' token]
        ==
        `(as-octs:mimes:html (en:json:html payload))
    ==
  `[& | [%ipv4 .127.0.0.1] req]
--
