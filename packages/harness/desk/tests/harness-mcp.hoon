/-  h=harness, t=harness-tlon, *harness-store
/+  *test, ht=harness-tools, hj=harness-json, hl=harness, storage=harness-store,
    policy=harness-defaults, tp=harness-tlon-policy, effects=harness-effects
|%
++  test-grants-roundtrip-and-reject-ambient-authority
  =/  grant=tool-grant:h  [%mcp 'calendar']
  =/  legacy  (mule |.((json-grant:hj [%s 'mcp'])))
  %-  expect
  !>  ?&  =(grant (json-grant:hj (grant-json:hj grant)))  ?=(%| -.legacy)
          !(tool-granted:ht 'list_mcp_servers' ~[%mcp])
      ==
++  test-server-is-the-boundary-not-the-tool-name
  =/  tools=(list tool-grant:h)  ~[[%mcp 'calendar']]
  =/  allowed=tool-call:h  ['a' 'call_mcp_tool' '{"server":"calendar","name":"any_tool"}']
  =/  denied  allowed(args '{"server":"notes","name":"any_tool"}')
  %-  expect
  !>  ?&  (call-granted:effects allowed tools)  !(call-granted:effects denied tools)
          !(call-granted:effects allowed ~[%mcp])  !(call-granted:effects allowed (rehearsal-tools:ht tools))
      ==
++  test-multiple-servers-advertise-one-schema-family
  (expect-eq !>((tool-defs:ht ~[[%mcp 'a']])) !>((tool-defs:ht ~[[%mcp 'a'] [%mcp 'b']])))
++  test-browser-worker-on-the-aggregate-can-discover-and-call-only-the-browser
  =/  grants=(list tool-grant:h)  ~[%browser-worker %browser [%mcp 'proxy']]
  =/  browse  `tool-call:h`['a' 'call_mcp_tool' '{"server":"proxy","name":"browser_kernel_playwright_execute"}']
  =/  search  browse(args '{"server":"proxy","name":"search"}')
  =/  other  browse(args '{"server":"proxy","name":"other_action"}')
  %-  expect
  !>  ?&  (call-granted:ht search grants ~)
          (call-granted:ht browse grants (browser-operation-for:ht (need (de:json:html args.browse)) &))
          !(call-granted:ht other grants (browser-operation-for:ht (need (de:json:html args.other)) &))
      ==
++  test-only-the-launching-dm-can-start-another-browser-task
  =/  launch=tool-call:h  ['a' 'browser_task' '{"prompt":"Check the page"}']
  =/  worker=(list tool-grant:h)  ~[[%mcp 'kernel-browser']]
  =/  owner=(list tool-grant:h)  [%browser-launch worker]
  %-  expect
  !>  ?&  (call-granted:effects launch owner)
          !(call-granted:effects launch worker)
          !(call-granted:effects launch (scheduled-tools:ht owner))
          !(call-granted:effects launch (guest-tools:ht owner))
          (call-granted:effects ['b' 'browser_share' '{}'] worker)
          =(`%harness-tlon (tool-hand:ht 'browser_task'))
      ==
++  test-mcp-call-without-a-tool-name-produces-no-request
  =/  call=tool-call:h  ['a' 'call_mcp_tool' '{"server":"kernel-browser"}']
  =/  valid  call(args '{"server":"kernel-browser","name":"browser_session_create"}')
  (expect !>(&(?=(~ (mcp-payload:effects call)) ?=(^ (mcp-payload:effects valid)))))
++  test-proxy-browser-checks-the-upstream-and-the-underlying-operation
  =/  registry=(map mcp-server-id:h mcp-server:h)
    (my ~[['~zod-mcp' ['Local' 'urbit://~zod/mcp-proxy' ~ &]]])
  =/  b=bowl:gall  *bowl:gall
  =/  fx  ~(. effects [b(our ~zod) registry])
  =/  granted=(list tool-grant:h)  ~[[%mcp '~zod-mcp']]
  =/  owner  [%browser granted]
  =/  raw
    |=  [name=@t args=@t]
    ^-  tool-call:h
    :+  'c'  'call_mcp_tool'
    %-  en:json:html
    (pairs:enjs:format ~[['server' %s '~zod-mcp'] ['name' %s name] ['arguments' %s args]])
  =/  create  (raw 'browser_browser_session_create' '{}')
  =/  share=tool-call:h  ['c' 'browser_share' '{}']
  =/  handoff  (raw 'browser_browser_session_handoff' '{}')
  =/  live  (raw 'mcp_call' '{"name":"browser_browser_session_live_view","arguments":{}}')
  =/  list  (raw 'call' '{"name":"browser_browser_login","arguments":{"action":"list"}}')
  =/  approve  (raw 'call' '{"name":"browser_browser_login","arguments":"{\\"action\\":\\"approve\\"}"}')
  =/  other  (raw 'call' '{"name":"calendar_list"}')
  %-  expect
  !>  ?&  (call-granted:fx create owner)  !(call-granted:fx create granted)
          (call-granted:fx share owner)  !(call-granted:fx share granted)
          !(call-granted:fx handoff owner)  !(call-granted:fx live owner)
          (call-granted:fx list owner)  !(call-granted:fx approve owner)
          (call-granted:fx other granted)
          !(mcp-granted:ht 'kernel-browser' owner)
      ==
++  test-kernel-owner-handoffs-cannot-use-the-raw-mcp-mutation
  =/  tools=(list tool-grant:h)  ~[[%mcp 'kernel-browser']]
  =/  list-login=tool-call:h
    ['a' 'call_mcp_tool' '{"server":"kernel-browser","name":"browser_login","arguments":"{\\"action\\":\\"list\\"}"}']
  =/  raw-login=tool-call:h
    ['a' 'call_mcp_tool' '{"server":"kernel-browser","name":"browser_login","arguments":"{}"}']
  =/  raw-payment=tool-call:h
    ['a' 'call_mcp_tool' '{"server":"kernel-browser","name":"payment_request","arguments":"{}"}']
  =/  raw-wallet=tool-call:h
    ['a' 'call_mcp_tool' '{"server":"kernel-browser","name":"wallet_connect","arguments":"{}"}']
  %-  expect
  !>  ?&  (call-granted:effects list-login tools)
          !(call-granted:effects raw-login tools)
          !(call-granted:effects ['a' 'call_mcp_tool' '{"server":"kernel-browser","name":"browser_session_live_view"}'] tools)
          (call-granted:effects ['a' 'browser_share' '{}'] tools)
          !(call-granted:effects ['a' 'browser_share' '{}'] ~[[%mcp 'other']])
          !(call-granted:effects raw-payment tools)
          !(call-granted:effects raw-wallet tools)
          (call-granted:effects ['a' 'browser_approve_login' '{}'] tools)
          (call-granted:effects ['a' 'browser_request_payment' '{}'] tools)
          (call-granted:effects ['a' 'browser_connect_wallet' '{}'] tools)
          !(call-granted:effects ['a' 'browser_approve_login' '{}'] ~[[%mcp 'other']])
      ==
++  test-discovery-hides-enabled-but-ungranted-servers
  =/  servers=(map mcp-server-id:h mcp-server:h)
    (my ~[['a' ['Allowed' 'https://a.example' ~ &]] ['b' ['Not granted' 'https://b.example' ~ &]]])
  =/  run  ~(. effects [*bowl:gall servers])
  =/  out  (run-tool:run ['call' 'list_mcp_servers' '{}'] ~ ~[[%mcp 'a']] |)
  ?>  ?=(%tool-completed -.out)
  (expect-eq !>((de:json:html '[{"id":"a","name":"Allowed"}]')) !>((de:json:html body.out)))
--
