/+  *test, browser=harness-browser-entry
|%
++  test-revocation-preserves-form-capability-and-reports-busy-as-uncertain
  =/  result-url
    'http://127.0.0.1:8080/credential-result/fixture.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
  =/  cancel-url
    'http://127.0.0.1:8080/credentials/fixture.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
  ;:  weld
    (expect-eq !>([%'DELETE' cancel-url ~ ~]) !>((revoke-request:browser result-url)))
    %+  expect-eq
      !>('Secure entry is closed. A prior fill may have applied.')
    !>((revocation-outcome:browser `200))
    %+  expect-eq
      !>('uncertain: secure entry was already being filled. A fill may have applied.')
    !>((revocation-outcome:browser `409))
    (expect-eq !>((revocation-outcome:browser `503)) !>((revocation-outcome:browser ~)))
  ==
::
++  test-handoff-route-prefers-only-a-granted-direct-registration
  =/  local  '~zod-mcp'
  ;:  weld
    (expect-eq !>(`local) !>((browser-route:browser ~zod ~[%browser [%mcp local]])))
    (expect-eq !>(`'kernel-browser') !>((browser-route:browser ~zod ~[%browser [%mcp local] [%mcp 'kernel-browser']])))
    (expect-eq !>(~) !>((browser-route:browser ~zod ~[[%mcp local]])))
  ==
++  test-proxy-browser-selects-one-upstream-and-checks-viewer-trust
  =/  proxy  (proxy-endpoint:browser 8.787 'fixture-key')
  =/  direct=endpoint:browser  ['http://127.0.0.1:8787/mcp' ~ |]
  =/  command
    |=  server=endpoint:browser
    =/  fetch  (mcp-request:browser server 'browser_session_live_view' ~[['session_id' %s 'fixture']])
    (need (de:json:html q:(need body.fetch)))
  =/  call
    |=  name=@t
    =/  args  (pairs:enjs:format ~[['session_id' %s 'fixture']])
    =/  params  (pairs:enjs:format ~[['name' %s name] ['arguments' args]])
    (pairs:enjs:format ~[['jsonrpc' %s '2.0'] ['id' %n '1'] ['method' %s 'tools/call'] ['params' params]])
  ;:  weld
    (expect-eq !>(url.proxy) !>('http://127.0.0.1:8787/apps/mcp/mcp/browser'))
    (expect-eq !>(`'fixture-key') !>((get-header:http 'x-api-key' headers.proxy)))
    (expect-eq !>((command proxy)) !>((call 'browser_session_live_view')))
    (expect-eq !>((command direct)) !>((call 'browser_session_live_view')))
    (expect !>(&((local-viewer:browser direct) !(local-viewer:browser proxy))))
    (expect !>(=(~ (mole |.((proxy-endpoint:browser 0 'fixture-key'))))))
    (expect !>(=(~ (mole |.((proxy-endpoint:browser 8.787 ''))))))
  ==
::
++  viewer-path
  '/s/fixture.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA?clipboardBridge=true'
::
++  test-viewer-result-origin
  =/  trusted  (cat 3 'https://browser-session.test.tlon.systems' viewer-path)
  =/  local  (cat 3 'http://127.0.0.1:8787' viewer-path)
  =/  untrusted  (cat 3 'https://browser-session.tlon.network.example.test' viewer-path)
  ;:  weld
    %+  expect-eq
      !>('https://browser-session.test.tlon.systems/credential-result/fixture.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
    !>((result-endpoint:browser trusted |))
    %+  expect-eq
      !>('http://127.0.0.1:8787/credential-result/fixture.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
    !>((result-endpoint:browser local &))
    (expect !>(=(~ (mole |.((result-endpoint:browser local |))))))
    (expect !>(=(~ (mole |.((result-endpoint:browser untrusted &))))))
  ==
::
++  test-share-card-preserves-the-selected-session-viewer
  =/  viewer  (cat 3 'https://session-viewer.tlon.network' viewer-path)
  =/  body
    (rap 3 '{"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"session_id":"cart","viewer_url":"' viewer '","private":"omit"}}}' ~)
  =/  expected  (rap 3 '[{"type":"browser-session","version":1,"viewerUrl":"' viewer '"}]' ~)
  ;:  weld
    (expect-eq !>((de:json:html expected)) !>((de:json:html (session-card:browser 'cart' | body))))
    (expect !>(=(~ (mole |.((session-card:browser 'other-cart' | body))))))
  ==
::
++  test-unsupported-field-offers-live-control-for-the-same-session
  =/  response
    |=  [failed=@t code=@t reason=@t]
    %-  rap
    :*  3
        '{"jsonrpc":"2.0","id":1,"result":{"isError":'  failed
        ',"structuredContent":{"error":{"code":"'  code  '","message":"'  reason  '"}}}}'
        ~
    ==
  =/  generic  'error: could not prepare secure entry; inspect the selected fields'
  ;:  weld
    %+  expect-eq
      !>('error: secure entry supports login and verification fields. Offer browser_share with the same session_id so the owner can enter this field.')
    !>((prepare-error:browser (response 'true' 'steel_error' 'unsupported_field')))
    (expect-eq !>(generic) !>((prepare-error:browser (response 'true' 'steel_error' 'other private reason'))))
    (expect-eq !>(generic) !>((prepare-error:browser (response 'true' 'other' 'unsupported_field'))))
    (expect-eq !>(generic) !>((prepare-error:browser (response 'false' 'steel_error' 'unsupported_field'))))
    (expect-eq !>(generic) !>((prepare-error:browser 'invalid response')))
  ==
::
++  test-private-result-projection
  =/  result  (outcome:browser '{"status":"filled","submitted":false,"private":"synthetic-secret"}')
  %+  expect-eq
    !>(`(unit resolution:browser)`[~ %filled 'Secure entry filled. Inspect the page and choose the next action.'])
  !>(result)
::
++  test-expired-form-result
  %+  expect-eq
    !>(`(unit resolution:browser)`[~ %expired 'Secure entry expired or is no longer available.'])
  !>((outcome:browser '{"status":"failed","outcome":"expired"}'))
::
++  test-saved-login-card-binds-record-revision
  =/  session  'session-1'
  =/  raw  '{"session_id":"session-1","form_id":"187d7950-bf80-4667-ad9d-5dd01f84a5da","record":{"id":"saved","revision":1001},"bindings":[{"sourceField":"email","targetField":"f0"}]}'
  =/  input  (arguments:browser 'browser_approve_login' raw)
  =/  body  '{"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"session_id":"session-1","viewer_url":"https://browser-session.test.tlon.systems/s/fixture.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"}}}'
  =/  card  (prepare-reply:browser session | selected.input body)
  =/  expected  '[{"type":"browser-secure-entry","version":1,"viewerUrl":"https://browser-session.test.tlon.systems/s/fixture.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA","loginApproval":{"record":{"id":"saved","revision":1001}}}]'
  (expect-eq !>((de:json:html expected)) !>((de:json:html blob.card)))
::
++  test-payment-card-contains-only-the-request-id
  =/  id  '187d7950-bf80-4667-ad9d-5dd01f84a5da'
  =/  body  '{"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"session_id":"session-1","kind":"payment","request_id":"187d7950-bf80-4667-ad9d-5dd01f84a5da","status":"review","expires_at":1788653400000,"owner_action_required":true,"action":{"url":"https://example.com/private"}}}}'
  =/  payment  (wallet-reply:browser `'session-1' body)
  ;:  weld
    (expect !>(=([id 'review' & ~2026.9.6..00.10.00] payment)))
    %+  expect-eq
      !>((de:json:html '[{"type":"browser-wallet","version":1,"requestId":"187d7950-bf80-4667-ad9d-5dd01f84a5da"}]'))
    !>((de:json:html (wallet-card:browser id.payment)))
  ==
::
++  test-link-connect-response-needs-no-browser-session
  =/  body  '{"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"kind":"connect","request_id":"187d7950-bf80-4667-ad9d-5dd01f84a5da","status":"pending","owner_action_required":true}}}'
  =/  connected  '{"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"status":"connected","provider":"link"}}}'
  ;:  weld
    (expect !>(=(['187d7950-bf80-4667-ad9d-5dd01f84a5da' 'pending' & 0] (wallet-reply:browser ~ body))))
    (expect !>(=(['' 'connected' | 0] (wallet-reply:browser ~ connected))))
    (expect !>(=(~ (mole |.((wallet-reply:browser `'session-1' body))))))
    (expect !>(=(~ (wallet-outcome:browser & 'ready' `@da`0 ~2026.9.6))))
  ==
--
