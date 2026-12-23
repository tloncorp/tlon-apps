::  The planet's MCP proxy groups both REST and MCP services behind a
::  single endpoint. Give each granted service its own tools/list and
::  tools/call interface. Never forward a model-supplied proxy command,
::  server filter or tool prefix. The proxy owns credentials and refresh.
::
/-  h=harness
/+  j=harness-provider-wire, mcp=harness-mcp, services=harness-fleet-services
|%
++  payload
  |=  [provider=@t call=tool-call:h ordinary=json check=?]
  ^-  json
  ?>  (provider:services provider)
  =/  name  (str:j (need (de:json:html args.call)) 'name')
  =/  full  (rap 3 provider '_' name ~)
  =/  [op=@t input=json]
    ?:  =('list_mcp_tools' name.call)
      :-  'mcp_search'
      (pairs:enjs:format ~[['server' %s provider] ['query' %s ''] ['limit' %s '200']])
    ?>  !=('' name)
    ?:  |(check =('describe_mcp_tool' name.call))
      ['mcp_describe' (pairs:enjs:format ~[['name' %s full]])]
    ?>  =('call_mcp_tool' name.call)
    =/  params  (need (get:j ordinary 'params'))
    ['mcp_call' (put:j params 'name' [%s full])]
  =/  params  (pairs:enjs:format ~[['name' %s op] ['arguments' input]])
  (put:j (put:j ordinary 'method' [%s 'tools/call']) 'params' params)
::
++  unpack
  |=  [provider=@t tool=json]
  ^-  json
  =/  prefix  (cat 3 provider '_')
  =/  name  (str:j tool 'name')
  ?>  =(prefix (end [3 (met 3 prefix)] name))
  =/  raw  (rsh [3 (met 3 prefix)] name)
  ?>  !=('' raw)
  (put:j tool 'name' [%s raw])
::
::  Only accept a response to the exact scoped request. A describe before a
::  call tests the proxy's live catalog (including enabled and tool filters).
::  The caller catches invalid replies and fails closed.
++  catalog
  |=  [provider=@t call=tool-call:h body=@t]
  ^-  @t
  =/  rpc  (rpc:mcp body)
  ?>  ?=(~ (get:j rpc 'error'))
  =/  result  (need (get:j rpc 'result'))
  ?>  =(`[%b |] (get:j result 'isError'))
  =/  content  (need (get:j result 'content'))
  ?>  ?=([%a * ~] content)
  ?>  =('text' (str:j i.p.content 'type'))
  =/  data  (need (de:json:html (str:j i.p.content 'text')))
  =/  tools=(list json)
    ?.  =('list_mcp_tools' name.call)
      =/  tool  (unpack provider data)
      =/  input  (need (de:json:html args.call))
      ?>  =((str:j input 'name') (str:j tool 'name'))
      ~[tool]
    =/  rows  (need (get:j data 'tools'))
    ?>  ?=(%a -.rows)
    %+  turn  p.rows
    |=  row=json
    ?>  =(provider (str:j row 'server'))
    (unpack provider row)
  =/  output  (pairs:enjs:format ~[['tools' %a tools]])
  %-  encode-receipt:mcp
  (pairs:enjs:format ~[['jsonrpc' %s '2.0'] ['id' %n '1'] ['result' output]])
--
