::  browser metrics use closed labels and opaque correlation keys
/-  h=harness, l=logs
/+  ht=harness-tools, w=harness-provider-wire, mcp=harness-mcp,
    image=harness-browser-image, hl=harness
|%
+$  decoder  $-(tool-call:h (unit browser-operation:ht))
+$  detail  [op=@t family=@tas route=@tas handle=@t]
++  session-key
  |=  data=json
  ^-  @t
  =/  key  (str:w data 'session_id')
  ?:  |(=('' key) (gth (met 3 key) 128))  ''
  (scot %uv (sham [%browser-session key]))
::
++  describe
  |=  [call=tool-call:h decode=decoder]
  ^-  (unit detail)
  ?:  (browser-entry-tool:ht name.call)
    =/  data  (fall (de:json:html args.call) ~)
    =?  data  =('browser_request_payment' name.call)
      (fall (de:json:html (str:w data 'arguments')) ~)
    `[name.call %handoff %tlon (session-key data)]
  ?.  =('call_mcp_tool' name.call)  ~
  =/  op  (decode call)
  ?~  op  ~
  =/  family=@tas
    ?:  (ordinary-browser-call:ht u.op)
      ?:  =('kernel_playwright_execute' name.u.op)  %playwright
      ?:  (computer:image `name.u.op)  %computer
      %session
    ?+  name.u.op  %$
      %'browser_login'  %login
      %'browser_fill_payment'  %payment
      %'payment_status'  %payment
      %'payment_cancel'  %payment
      %'wallet_details'  %wallet
      %'wallet_status'  %wallet
    ==
  ?:  =(%$ family)  ~
  =/  route  ?:(=('kernel-browser' server.u.op) %direct %local)
  =/  handle  ?:(=('browser_session_create' name.u.op) '' (session-key args.u.op))
  `[name.u.op family route handle]
::
++  fields
  |=  info=detail
  ^-  log-data:l
  :*  ['browser_operation' %s op.info]
      ['browser_family' %s family.info]
      ['browser_route' %s route.info]
      ?:(=('' handle.info) ~ ~[['browser_session' %s handle.info]])
  ==
::
++  handoff-id
  |=  [sid=@t generation=@ud call-id=@t]
  ^-  @t
  (scot %uv (sham [%browser-handoff sid generation call-id]))
::
::  +receipt: measure the operation, never infer page or task success
::
::  the computer projection has already removed the RPC envelope. A
::  Messenger receipt can represent an owner declining or a form expiring.
::
+$  measured  [status=@tas handle=@t diagnostic=@t]
++  receipt
  |=  [info=detail body=@t]
  ^-  measured
  ?:  (is-cancelled:hl body)  [%cancelled '' '']
  ?:  |((is-error:hl body) =('failed: ' (end 3^8 body)))
    ::  An error prefix can come from the computer action's MCP content.
    [%error '' ?:(=(%computer family.info) '' body)]
  ?:  =('uncertain: ' (end 3^11 body))  [%uncertain '' '']
  ?:  =(%handoff family.info)  [%returned '' '']
  ?.  =('HTTP ' (end 3^5 body))
    [?:(=(%computer family.info) %returned %unknown) '' '']
  ?:  |(=(%computer family.info) !=('HTTP 200\0a\0a' (end 3^10 body)))
    =/  code  (rush (cut 3 [5 3] body) dem)
    [%http-error '' ?~(code '' (cat 3 'HTTP ' (scot %ud u.code)))]
  ::  bound the work on untrusted page output, including journal replay
  ?:  (gth (met 3 body) 262.154)  [%unknown '' '']
  =/  reply  (mole |.((rpc:mcp (rsh 3^10 body))))
  ?~  reply  [%unknown '' '']
  ::  MCP content can include page text and images even on failure.
  =/  err  (get:w u.reply 'error')
  ?^  err  [%rpc-error '' (str:w u.err 'message')]
  =/  result  (get:w u.reply 'result')
  ?.  ?=([~ %o *] result)  [%unknown '' '']
  ?.  ?=([~ %a *] (get:w u.result 'content'))  [%unknown '' '']
  =/  flag=json  (fall (get:w u.result 'isError') [%b |])
  ?.  ?=([%b *] flag)  [%unknown '' '']
  =/  details  (fall (get:w u.result 'structuredContent') ~)
  ?:  p.flag  [%tool-error '' (str:w (fall (get:w details 'error') ~) 'message')]
  ?.  =('browser_session_create' op.info)  [%ok '' '']
  =/  handle  (session-key details)
  ?:(=('' handle) [%unknown '' ''] [%ok handle ''])
::
++  failed
  |=  status=@tas
  ?=(?(%error %http-error %rpc-error %tool-error) status)
--
