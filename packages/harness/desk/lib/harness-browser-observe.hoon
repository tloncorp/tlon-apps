::  browser telemetry keeps only closed labels and opaque correlation keys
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
++  receipt
  |=  [info=detail body=@t]
  ^-  [status=@tas handle=@t]
  ?:  (is-cancelled:hl body)  [%cancelled '']
  ?:  |((is-error:hl body) =('failed: ' (end 3^8 body)))  [%error '']
  ?:  =('uncertain: ' (end 3^11 body))  [%uncertain '']
  ?:  =(%handoff family.info)  [%returned '']
  ?:  =(%computer family.info)
    ?:(=('HTTP ' (end 3^5 body)) [%http-error ''] [%returned ''])
  ?.  =('HTTP ' (end 3^5 body))  [%unknown '']
  ?.  =('HTTP 200\0a\0a' (end 3^10 body))  [%http-error '']
  ::  bound the work on untrusted page output, including journal replay
  ?:  (gth (met 3 body) 262.154)  [%unknown '']
  =/  reply  (mole |.((rpc:mcp (rsh 3^10 body))))
  ?~  reply  [%unknown '']
  ?^  (get:w u.reply 'error')  [%rpc-error '']
  =/  result  (get:w u.reply 'result')
  ?.  ?=([~ %o *] result)  [%unknown '']
  ?.  ?=([~ %a *] (get:w u.result 'content'))  [%unknown '']
  =/  flag=json  (fall (get:w u.result 'isError') [%b |])
  ?.  ?=([%b *] flag)  [%unknown '']
  ?:  p.flag  [%tool-error '']
  ?.  =('browser_session_create' op.info)  [%ok '']
  =/  handle  (session-key (fall (get:w u.result 'structuredContent') ~))
  ?:(=('' handle) [%unknown ''] [%ok handle])
::
++  failed
  |=  status=@tas
  ?=(?(%error %http-error %rpc-error %tool-error) status)
--
