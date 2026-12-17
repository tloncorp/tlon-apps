::  The Kernel MCP result carries the private viewer capability. Only the
::  Messenger card and the service's result request receive that capability.
/-  h=harness
/+  w=harness-provider-wire, destination=harness-destination, mcp=harness-mcp,
    local-mcp=harness-local-mcp, ht=harness-tools
|%
+$  endpoint  [url=@t headers=(list [name=@t value=@t]) proxy=?]
+$  prepared  [blob=@t result-url=@t]
+$  saved-login  [form=@t record=json bindings=json]
+$  selection  $%([%manual fields=(list json)] [%saved login=saved-login])
::
++  session-id
  |=  args=json
  ^-  @t
  =/  session  (str:w args 'session_id')
  ?>  &(!=('' session) (lte (met 3 session) 128))
  session
::
++  arguments
  |=  [name=@t raw=@t]
  ^-  [session=@t selected=selection]
  =/  args  (need (de:json:html raw))
  =/  session  (session-id args)
  ?:  =('browser_approve_login' name)
    =/  form  (str:w args 'form_id')
    ?>  (uuid form)
    =/  choice  (need (get:w args 'record'))
    =/  id  (str:w choice 'id')
    =/  revision  (num:w choice 'revision')
    ?>  &(!=('' id) (lte (met 3 id) 128) (gth revision 0) (lth revision (bex 53)))
    =/  record  (pairs:enjs:format ~[['id' %s id] ['revision' (need (get:w choice 'revision'))]])
    =/  bindings  (need (get:w args 'bindings'))
    ?>  &(?=(%a -.bindings) ?=(^ p.bindings) (lte (lent p.bindings) 2))
    :-  session
    :-  %saved
    :+  form  record
    :-  %a
    %+  turn  p.bindings
    |=  binding=json
    ^-  json
    =/  source  (str:w binding 'sourceField')
    =/  target  (str:w binding 'targetField')
    ?>  &(!=('' source) (lte (met 3 source) 64) (lte 2 (met 3 target)) (lte (met 3 target) 3))
    (pairs:enjs:format ~[['sourceField' %s source] ['targetField' %s target]])
  =/  markers  (need (get:w args 'markers'))
  ?>  ?=(%a -.markers)
  ?>  &(!=(~ p.markers) (lte (lent p.markers) 40))
  ?>  =((lent p.markers) ~(wyt in (silt p.markers)))
  :-  session
  :-  %manual
  %+  turn  p.markers
  |=  value=json
  ^-  json
  ?>  ?=(%s -.value)
  ?>  &(!=('' p.value) (lte (met 3 p.value) 128))
  ?>  (levy (trip p.value) token-char)
  (pairs:enjs:format ~[['name' %s (cat 3 'tlon-mark:' p.value)]])
::
++  browser-route
  |=  [our=@p tools=(list tool-grant:h)]
  ^-  (unit @t)
  ?:  (mcp-granted:ht 'kernel-browser' tools)  `'kernel-browser'
  =/  local  (id:local-mcp our)
  ?:(&((browser-granted:ht tools) (mcp-granted:ht local tools)) `local ~)
++  proxy-endpoint
  |=  [port=@ud key=@t]
  ^-  endpoint
  ?>  &(!=(0 port) !=('' key))
  [(rap 3 'http://127.0.0.1:' (crip (a-co:co port)) browser-path:local-mcp ~) ~[['x-api-key' key]] &]
::
++  local-viewer
  |=  server=endpoint
  ^-  ?
  ::  A loopback proxy can serve remote Kernel upstreams.
  &(!proxy.server (loopback url.server))
::
++  request
  |=  [server=endpoint session=@t selected=selection]
  ^-  request:http
  =/  fields=(list [@t json])  ~[['session_id' %s session] ['action' %s 'prepare_form']]
  =.  fields  ?-(selected [%manual *] [['fields' %a fields.selected] fields], [%saved *] [['form_id' %s form.login.selected] fields])
  (mcp-request server 'browser_session_live_view' fields)
::
++  authorize
  |=  [server=endpoint session=@t login=saved-login]
  ^-  request:http
  %:  mcp-request  server  'browser_login'
    :~  ['session_id' %s session]  ['action' %s 'use']  ['form_id' %s form.login]
        ['record' record.login]  ['bindings' bindings.login]
    ==
  ==
::
++  mcp-request
  |=  [server=endpoint name=@t args=(list [@t json])]
  ^-  request:http
  =/  params
    %-  pairs:enjs:format
    ~[['name' %s name] ['arguments' (pairs:enjs:format args)]]
  =/  body
    %-  pairs:enjs:format
    :~  ['jsonrpc' %s '2.0']  ['id' %n '1']
        ['method' %s 'tools/call']  ['params' params]
    ==
  :*  %'POST'
      url.server
      (weld headers.server ~[['Content-Type' 'application/json'] ['Accept' 'application/json, text/event-stream']])
      `(as-octs:mimes:html (en:json:html body))
  ==
::
++  metadata
  |=  [session=@t body=@t]
  ^-  json
  =/  details  (mcp-details body)
  ?>  =(session (str:w details 'session_id'))
  details
::
++  mcp-result
  |=  body=@t
  ^-  json
  =/  reply  (rpc:mcp body)
  ?>  =('2.0' (str:w reply 'jsonrpc'))
  (need (get:w reply 'result'))
::
++  mcp-details
  |=  body=@t
  ^-  json
  =/  result  (mcp-result body)
  ?>  !=(`[%b &] (get:w result 'isError'))
  (need (get:w result 'structuredContent'))
::
++  prepare-error
  |=  body=@t
  ^-  @t
  =/  unsupported
    %-  mole
    |.
    =/  result  (mcp-result body)
    ?>  =(`[%b &] (get:w result 'isError'))
    =/  details  (need (get:w result 'structuredContent'))
    =/  err  (need (get:w details 'error'))
    &(=('steel_error' (str:w err 'code')) =('unsupported_field' (str:w err 'message')))
  ?:  =(`& unsupported)
    'error: secure entry supports login and verification fields. Offer browser_share with the same session_id so the owner can enter this field.'
  'error: could not prepare secure entry; inspect the selected fields'
::
++  approval-required
  |=  [session=@t body=@t]
  ^-  ?
  =/  details  (metadata session body)
  =('approval_required' (str:w (need (get:w details 'login')) 'status'))
::
++  payment-arguments
  |=  raw=@t
  ^-  [session=@t fields=(map @t json)]
  =/  args  (need (de:json:html raw))
  =/  payment  (need (de:json:html (str:w args 'arguments')))
  ?>  ?=(%o -.payment)
  =/  session  (str:w payment 'session_id')
  ?>  !=('' session)
  [session p.payment]
::
::  Check new requests before dispatch. Pending receipts still need their
::  original session for status checks, even if the arguments were incomplete.
++  checkout
  |=  raw=@t
  ^-  (list [@t json])
  =/  fields  fields:(payment-arguments raw)
  =/  payment=json  [%o fields]
  ?>  (gth (num:w payment 'amount') 0)
  =/  currency  (str:w payment 'currency')
  ?>  =(3 (met 3 currency))
  ?>  (levy (trip currency) |=(c=@t &((gte c 'a') (lte c 'z'))))
  =/  required=(list @t)  ~['page_url' 'merchant_name' 'request_key' 'context']
  ?>  (levy required |=(key=@t !=('' (str:w payment key))))
  ~(tap by fields)
::
++  wallet-reply
  |=  [session=(unit @t) body=@t]
  ^-  [id=@t status=@t owner=? expires=@da]
  =/  details  ?~(session (mcp-details body) (metadata u.session body))
  =/  status  (str:w details 'status')
  ?:  &(?=(~ session) =('connected' status) =('link' (str:w details 'provider')))
    ['' status | `@da`0]
  ?>  =(?~(session 'connect' 'payment') (str:w details 'kind'))
  =/  id  (str:w details 'request_id')
  ?>  (uuid id)
  =/  expires=@da
    ?~  session  `@da`0
    =/  millis  (num:w details 'expires_at')
    ?>  &((gth millis 0) (lth millis (bex 53)))
    (from-unix-ms:chrono:userlib millis)
  [id status =(`[%b &] (get:w details 'owner_action_required')) expires]
::
++  wallet-card
  |=  id=@t
  ^-  @t
  =/  card  (pairs:enjs:format ~[['type' %s 'browser-wallet'] ['version' %n '1'] ['requestId' %s id]])
  (en:json:html [%a ~[card]])
::
++  payment-unconfirmed
  'Payment status is uncertain. Check payment_status and inspect the checkout before taking another action.'
::
+$  resolution
  [status=?(%connected %approved %filled %cancelled %expired %failed %uncertain %released) text=@t]
++  wallet-outcome
  |=  [connect=? status=@t expires=@da now=@da]
  ^-  (unit resolution)
  ?:  connect
    ?+  status  ~
      %'connected'  `[%connected 'Stripe Link is connected. Check the checkout and request separate payment approval.']
      %'cancelled'  `[%cancelled 'The owner cancelled the Stripe Link connection.']
      %'expired'  `[%expired 'The Stripe Link connection request expired.']
      %'failed'  `[%failed 'The Stripe Link connection failed.']
      %'unknown'  `[%uncertain 'The Stripe Link connection outcome is uncertain. Check wallet_status before trying again.']
    ==
  =/  elapsed=(unit resolution)  ?:((gte now expires) `[%uncertain payment-unconfirmed] ~)
  ?+  status  elapsed
    %'ready'
      ?^  elapsed  `[%expired 'The payment approval window ended. Check payment_status and the checkout before continuing.']
      `[%approved 'The owner approved the reviewed checkout. Check payment_status for the payment source. For Link, fill the approved card fields before submitting. Recheck the order and verify the confirmation.']
    %'filled'  `[%filled 'Payment fields were filled. Inspect the page and confirm the order status.']
    %'cancelled'  `[%cancelled 'The owner cancelled payment approval.']
    %'expired'  `[%expired 'Payment approval expired.']
    %'failed'  `[%failed 'Payment approval failed.']
    %'unknown'  `[%uncertain 'The payment outcome is uncertain. Inspect the checkout or order history before taking another action.']
  ==
::
++  uuid
  |=  id=@t
  ^-  ?
  =/  chars  (trip id)
  ?.  =(36 (lent chars))  |
  %+  levy  (gulf 0 35)
  |=  index=@ud
  =/  char  (snag index chars)
  ?:  |(=(8 index) =(13 index) =(18 index) =(23 index))  =('-' char)
  |(&((gte char '0') (lte char '9')) &((gte char 'a') (lte char 'f')))
::
++  prepare-reply
  |=  [session=@t local=? selected=selection body=@t]
  ^-  prepared
  =/  details  (metadata session body)
  =/  viewer  (str:w details 'viewer_url')
  =/  result-url  (result-endpoint viewer local)
  =/  fields=(list [@t json])
    :~  ['type' %s 'browser-secure-entry']
        ['version' %n '1']
        ['viewerUrl' %s viewer]
    ==
  =?  fields  ?=(%saved -.selected)
    [['loginApproval' (pairs:enjs:format ~[['record' record.login.selected]])] fields]
  =/  card  (get:w details 'card')
  =?  fields  ?=(^ card)
    =/  purpose  (str:w u.card 'purpose')
    =/  site  (str:w u.card 'site')
    ?.  &(|(=('login' purpose) =('otp' purpose) =('details' purpose)) (lth 0 (met 3 site)) (lte (met 3 site) 253))
      fields
    [['presentation' (pairs:enjs:format ~[['purpose' %s purpose] ['site' %s site]])] fields]
  [(en:json:html [%a ~[(pairs:enjs:format fields)]]) result-url]
::
++  token-char
  |=  c=@t
  |(&((gte c 'A') (lte c 'Z')) &((gte c 'a') (lte c 'z')) &((gte c '0') (lte c '9')) =(c '-') =(c '_'))
::
++  loopback
  |=  url=@t
  ^-  ?
  =/  parsed  (de-purl:html url)
  ?.  ?=(^ parsed)  |
  =/  host  (crip (head:en-purl:html p.u.parsed))
  |(=('http://127.0.0.1' host) =('http://127.0.0.1:' (end 3^17 host)))
::
++  viewer-link
  |=  [viewer=@t local=?]
  ^-  [url=@t origin=@t token=@t]
  ?>  &((lte (met 3 viewer) 8.192) !(lien (trip viewer) |=(c=@t |((lte c 32) (gte c 127) =(c '#') =(c '@') =(c 92)))))
  =/  parsed  (need (de-purl:html viewer))
  =/  origin  (crip (head:en-purl:html p.parsed))
  ?>  |(&(local (loopback viewer)) (trusted-origin origin))
  =/  prefix  (cat 3 origin '/s/')
  =/  width  (met 3 prefix)
  ?>  =(prefix (end [3 width] viewer))
  =/  tail=tape  (trip (rsh [3 width] viewer))
  =/  token=tape  (scag (fall (find "?" tail) (lent tail)) tail)
  =/  dot  (need (find "." token))
  ?>  (gth dot 0)
  =/  signature  (slag +(dot) token)
  ?>  &((levy (scag dot token) token-char) =(43 (lent signature)) (levy signature token-char))
  [viewer origin (crip token)]
::
++  result-endpoint
  |=  [viewer=@t local=?]
  ^-  @t
  =/  link  (viewer-link viewer local)
  (rap 3 origin.link '/credential-result/' token.link ~)
::
++  session-card
  |=  [session=@t local=? body=@t]
  ^-  @t
  =/  details  (metadata session body)
  =/  link  (viewer-link (str:w details 'viewer_url') local)
  =/  card  (pairs:enjs:format ~[['type' %s 'browser-session'] ['version' %n '1'] ['viewerUrl' %s url.link]])
  (en:json:html [%a ~[card]])
::
++  revoke-request
  |=  result-url=@t
  ^-  request:http
  ::  The stored result URL was already checked against the viewer origin.
  =/  path  "/credential-result/"
  =/  url  (trip result-url)
  =/  split  (need (find path url))
  =/  endpoint
    (rap 3 (crip (scag split url)) '/credentials/' (crip (slag (add split (lent path)) url)) ~)
  [%'DELETE' endpoint ~ ~]
::
++  revocation-outcome
  |=  status=(unit @ud)
  ^-  @t
  ::  Kernel also returns 200 for an already finished form.
  ?:  =(`200 status)  'Secure entry is closed. A prior fill may have applied.'
  ?:  =(`409 status)
    'uncertain: secure entry was already being filled. A fill may have applied.'
  'uncertain: secure entry revocation was not confirmed. A fill may have applied.'
::
++  trusted-origin
  |=  origin=@t
  ^-  ?
  ?.  =('https://' (end 3^8 origin))  |
  =/  host=tape  (trip (rsh 3^8 origin))
  =/  dot  (find "." host)
  ?~  dot  |
  ?.  |(=(".tlon.network" (slag u.dot host)) =(".test.tlon.systems" (slag u.dot host)))  |
  =/  label  (crip (scag u.dot host))
  ?.  (dns-label:destination label)  |
  |(=('browser-session' label) =('session-viewer' label) &((gth u.dot 16) =('browser-session-' (end 3^16 label))))
::
++  outcome
  |=  body=@t
  ^-  (unit resolution)
  =/  data  (de:json:html body)
  ?~  data  ~
  ?+  (str:w u.data 'status')  ~
    %'pending'  ~
    %'filled'
      ?:  =(`[%b &] (get:w u.data 'submitted'))
        `[%filled 'Secure entry filled; submission was attempted. Inspect the page before continuing.']
      `[%filled 'Secure entry filled. Inspect the page and choose the next action.']
    %'cancelled'  `[%cancelled 'The owner cancelled secure entry.']
    %'expired'  `[%expired 'Secure entry expired or is no longer available.']
    %'released'  `[%released 'The browser session ended before secure entry completed.']
    %'failed'
      ?+  (str:w u.data 'outcome')  `[%failed 'Secure entry failed. Inspect the page before requesting a new form.']
        %'expired'  `[%expired 'Secure entry expired or is no longer available.']
        %'unknown'  `[%uncertain 'Secure entry outcome is uncertain. Inspect the page before taking another action.']
      ==
    %'unknown'  `[%uncertain 'Secure entry outcome is uncertain. Inspect the page before taking another action.']
  ==
--
