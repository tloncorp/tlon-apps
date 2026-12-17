::  Full adapter, synthetic authority and clock; emitted requests are inspected.
/-  t=harness-tlon, h=harness, hh=harness-hand, ad=harness-adapter
/+  *test-agent, policy=harness-tlon-policy, restore=harness-restore
/=  adapter  /app/harness-tlon
|%
++  owner-dm  `destination:t`[%dm ~nec ~]
++  form-url  'http://127.0.0.1:8787/credential-result/fixture'
++  payment-id  '187d7950-bf80-4667-ad9d-5dd01f84a5da'
++  minute-seven  ~2026.9.6..00.07.00
++  run
  |=  [phase=browser-phase:t live=? changed=? tool=@t clock=@da]
  (run-via phase live changed tool clock | owner-dm |)
++  run-via
  |=  [phase=browser-phase:t live=? changed=? tool=@t clock=@da proxy=? to=destination:t restored=?]
  =/  m  (mare ,[(list card) state-13:t])
  ^-  form:m
  =/  saved  *state-13:t
  =.  owner-initialized.saved  1
  =.  policy.saved  [& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~]
  =.  lanes.saved  (my ~[['source' [to 1 ~[%web]]]])
  =.  routes.saved  (my ~[['source' ['binding' %ready]]])
  =/  requested=tool-call:h
    :+  'call'  tool
    ?.  =('browser_request_payment' tool)  '{}'
    (en:json:html (pairs:enjs:format ~[['arguments' %s '{"session_id":"session-1"}']]))
  =.  tool-receipts.saved
    (my ~[[0v1 [['source' 1 requested] %sending ?:(proxy '~zod-mcp' '') ~2026.9.6]]])
  =/  deadline  ?:(restored (add clock ~m5) clock)
  =.  browser-entries.saved  (my ~[[0v1 [deadline phase]]])
  =?  saved  restored  (hand:restore saved ~ clock)
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now clock))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
    ?:  ?=([%gu @ %harness @ %$ ~] path)  `!>(live)
    ::  harness-tlon-steward covers the Steward lease.
    ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
    ?:  =(%$ (rear path))  `!>(&)
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
    ?:  (lien path |=(part=@ta =(%tool-call part)))
      =/  grants=(list tool-grant:h)
        ?:(proxy ~[%browser [%mcp '~zod-mcp']] ~[[%mcp 'kernel-browser']])
      `!>(`(unit tool-authority:ad)`[~ requested grants])
    ?:  (lien path |=(part=@ta =(%cron-session part)))  `!>(~)
    ?:  ?=([%e @ %ports @ ~] path)  `!>([8.787 ~])
    ?:  (lien path |=(part=@ta =(%client-key part)))  `!>('fixture-key')
    ?:  (lien path |=(part=@ta =(%mcp part)))
      ?:  proxy
        `!>((need (de:json:html '[{"id":"kernel-browser","name":"Direct","url":"http://127.0.0.1:1234/mcp","headers":[],"enabled":true},{"id":"~zod-mcp","name":"~zod-mcp","url":"urbit://~zod/mcp-proxy","headers":[],"enabled":true}]')))
      `!>((need (de:json:html '[{"id":"kernel-browser","name":"Kernel","url":"http://127.0.0.1:8787/mcp","headers":[],"enabled":true}]')))
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
    ?:  (lien path |=(part=@ta =(%activity part)))  `!>(~)
    ~
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(wex ?:(live (~(put by wex.b) [/head ~zod %harness] [& /hand-events]) wex.b))
  ;<  caz=(list card)  bind:m
    ?.  changed  (do-arvo /poll [%behn %wake ~])
    =/  params  (policy-json:policy policy.saved(owner `~zod))
    (do-poke %noun !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/configure' `params]))
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-13:t vase))
::
++  only-request
  |=  caz=(list card)
  ^-  request:http
  =/  requests  (skim caz |=(c=card ?=([%pass * %arvo %i %request *] c)))
  ?>  ?=([^ ~] requests)
  =/  request  i.requests
  ?>  ?=([%pass * %arvo %i %request *] request)
  =/  envelope=[@tas wire @tas @tas @tas fetch=request:http outbound-config:iris]  request
  fetch.envelope
::
++  check
  |=  [phase=browser-phase:t live=? changed=? wallet=?]
  =/  m  (mare ,~)
  ^-  form:m
  =/  tool  ?:(wallet 'browser_connect_wallet' 'browser_secure_entry')
  ;<  [caz=(list card) saved=state-13:t]  bind:m  (run phase live changed tool minute-seven)
  =/  fetch  (only-request caz)
  ;<  ~  bind:m  (ex-equal !>(method.fetch) !>(?:(wallet %'POST' %'DELETE')))
  =/  entry  (~(got by browser-entries.saved) 0v1)
  ;<  ~  bind:m  (ex-equal !>(phase.entry) !>(`browser-phase:t`[%revoke ~]))
  ?.  wallet
    (ex-equal !>(url.fetch) !>('http://127.0.0.1:8787/credentials/fixture'))
  =/  body  q:(need body.fetch)
  (ex-equal !>(?=(^ (find "payment_cancel" (trip body)))) !>(&))
::
++  test-restore-revokes-live-handoffs-before-their-deadline
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [forms=(list card) *]  bind:m
    (run-via [%post [%form form-url]] & | 'browser_secure_entry' minute-seven | owner-dm &)
  =/  fetch  (only-request forms)
  ;<  ~  bind:m  (ex-equal !>(method.fetch) !>(%'DELETE'))
  ;<  [wallets=(list card) *]  bind:m
    (run-via [%wait [%payment payment-id]] & | 'browser_connect_wallet' minute-seven & owner-dm &)
  =/  cancel  (only-request wallets)
  ;<  ~  bind:m  (ex-equal !>(url.cancel) !>('http://127.0.0.1:8787/apps/mcp/mcp/browser'))
  (ex-equal !>(?=(^ (find "payment_cancel" (trip q:(need body.cancel))))) !>(&))
::
++  test-owner-change-revokes-a-form-with-the-head-offline
  (eval-mare (check [%wait [%form form-url]] | & |))
++  test-owner-change-revokes-a-channel-thread-form-even-when-the-route-survives
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  thread=destination:t  [%channel [%chat ~lux %test] `~2026.9.5]
  ;<  [caz=(list card) saved=state-13:t]  bind:m
    (run-via [%wait [%form form-url]] | & 'browser_secure_entry' minute-seven | thread |)
  ;<  ~  bind:m  (ex-equal !>((~(has by routes.saved) 'source')) !>(&))
  =/  fetch  (only-request caz)
  (ex-equal !>([method.fetch url.fetch]) !>([%'DELETE' 'http://127.0.0.1:8787/credentials/fixture']))
++  test-form-timeout-revokes-the-form-before-settling
  (eval-mare (check [%wait [%form form-url]] & | |))
++  test-unacknowledged-post-revokes-the-form
  (eval-mare (check [%post [%form form-url]] & | |))
++  test-wallet-timeout-cancels-the-known-request
  (eval-mare (check [%wait [%payment payment-id]] & | &))
++  test-wallet-timeout-cancels-through-configured-aggregate
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) saved=state-13:t]  bind:m
    (run-via [%wait [%payment payment-id]] & | 'browser_connect_wallet' minute-seven & owner-dm |)
  =/  fetch  (only-request caz)
  ;<  ~  bind:m  (ex-equal !>(url.fetch) !>('http://127.0.0.1:8787/apps/mcp/mcp/browser'))
  ;<  ~  bind:m  (ex-equal !>((get-header:http 'x-api-key' header-list.fetch)) !>(`'fixture-key'))
  =/  body  (trip q:(need body.fetch))
  (ex-equal !>(?=(^ (find "\"payment_cancel\"" body))) !>(&))
++  test-owner-change-cancels-a-wallet-request-with-the-head-offline
  (eval-mare (check [%wait [%payment payment-id]] | & &))
++  cancel-result
  |=  confirmed=?
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) saved=state-13:t]  bind:m
    (run [%wait [%payment payment-id]] | & 'browser_connect_wallet' minute-seven)
  =/  entry  (~(got by browser-entries.saved) 0v1)
  =/  body
    ?:  confirmed
      '{"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"kind":"connect","request_id":"187d7950-bf80-4667-ad9d-5dd01f84a5da","status":"cancelled"}}}'
    '{"jsonrpc":"2.0","id":1,"result":{"isError":true,"content":[{"type":"text","text":"Reconcile this payment."}]}}'
  ;<  *  bind:m
    %+  do-arvo
      /browser-entry/0v1/(scot %da next.entry)
    [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
  ;<  =vase  bind:m  get-save
  =/  settled  !<(state-13:t vase)
  =/  receipt  (~(got by tool-receipts.settled) 0v1)
  ;<  ~  bind:m  (ex-equal !>(stage.receipt) !>(%done))
  ;<  ~  bind:m  (ex-equal !>(browser-entries.settled) !>(~))
  =/  expected
    ?:  confirmed
      'Wallet request is closed. Check wallet_status or payment_status before continuing.'
    'Stripe Link cancellation was not confirmed. Check wallet_status before continuing.'
  (ex-equal !>(body.receipt) !>(expected))
++  test-wallet-cancellation-settles-only-after-kernel-confirms
  (eval-mare (cancel-result &))
++  test-wallet-cancellation-rpc-error-is-an-uncertain-outcome
  (eval-mare (cancel-result |))
++  purchase-result
  |=  scenario=?(%approved %late-ready %unavailable)
  =/  m  (mare ,~)
  ^-  form:m
  =/  clock
    ?+  scenario  minute-seven
      %late-ready   ~2026.9.6..00.04.59
      %unavailable  ~2026.9.6..00.10.45
    ==
  =/  target=browser-result:t  [%payment payment-id]
  ;<  [caz=(list card) saved=state-13:t]  bind:m
    (run [%wait target] & | 'browser_request_payment' clock)
  =/  fetch  (only-request caz)
  =/  body  (trip q:(need body.fetch))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find "payment_status" body))) !>(&))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find (trip payment-id) body))) !>(&))
  =/  entry  (~(got by browser-entries.saved) 0v1)
  ;<  ~  bind:m  (ex-equal !>(phase.entry) !>(`browser-phase:t`[%check target]))
  =/  after
    ?+  scenario  ~2026.9.6..00.07.01
      %late-ready    ~2026.9.6..00.05.01
      %unavailable   ~2026.9.6..00.11.13
    ==
  ::  The first poll renews the head watch. Only Kernel is offline in the outage case.
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(now after, wex (~(put by wex.b) [/head ~zod %harness] [& /hand-events]))
  ;<  final=(list card)  bind:m
    ?:  =(%unavailable scenario)  (do-arvo /poll [%behn %wake ~])
    =/  reply
      %+  rap  3
      :~  '{"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"kind":"payment",'
          '"session_id":"session-1","request_id":"'
          payment-id
          '","status":"ready","expires_at":'
          ?:(=(%late-ready scenario) '1788653100000' '1788653280000')
          '}}}'
      ==
    %+  do-arvo
      /browser-entry/0v1/(scot %da next.entry)
    [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html reply)]]
  ;<  ~  bind:m  (ex-equal !>((lien final |=(c=card ?=([%pass * %arvo %i %request *] c)))) !>(|))
  ;<  =vase  bind:m  get-save
  =/  settled  !<(state-13:t vase)
  =/  receipt  (~(got by tool-receipts.settled) 0v1)
  ;<  ~  bind:m  (ex-equal !>(stage.receipt) !>(%done))
  ;<  ~  bind:m  (ex-equal !>(browser-entries.settled) !>(~))
  =/  message  (trip body.receipt)
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find "owner approved" message))) !>(=(%approved scenario)))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find "payment_status" message))) !>(&))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find "window ended" message))) !>(=(%late-ready scenario)))
  (ex-equal !>(?=(^ (find "uncertain" message))) !>(=(%unavailable scenario)))
++  test-purchase-approval-at-minute-seven-before-kernel-expiry
  (eval-mare (purchase-result %approved))
++  test-ready-received-after-kernel-expiry-cannot-approve-purchase
  (eval-mare (purchase-result %late-ready))
++  test-kernel-outage-settles-after-request-window-without-cancellation
  (eval-mare (purchase-result %unavailable))
++  test-head-outage-alone-preserves-a-pending-form
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) saved=state-13:t]  bind:m
    (run [%wait [%form form-url]] | | 'browser_secure_entry' minute-seven)
  ;<  ~  bind:m
    (ex-equal !>((lien caz |=(c=card ?=([%pass * %arvo %i %request *] c)))) !>(|))
  %+  ex-equal
    !>(phase:(~(got by browser-entries.saved) 0v1))
  !>(`browser-phase:t`[%wait [%form form-url]])
--
