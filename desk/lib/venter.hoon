::  venter: request/response tracking, HTTP surface, and answers from remote hosts.
::
::  Provides a single-shot request/response lifecycle for Gall agents:
::  held-open Eyre POST with idempotent retry deduplication, GET status
::  polling, per-request SSE delivery, cross-ship answers with unified
::  failure handling, and host-side per-ship response caching.
::
::  the request to a remote host is poked by the agent itself, on the wire
::  it has always used for that host, so that requests keep their order and
::  an older host can be sent the mark it already knows. this library only
::  opens the subscription the answer comes back on, and tracks which
::  hosts answer at all.
::
/+  server, eyre-reply
|%
+$  card  card:agent:gall
+$  request-id  @uv
+$  poke-status  ?(%sending %acked %nacked)
+$  timeout-mode  ?(%fail %pending)
+$  hosted-key  [src=ship id=request-id]
::  $action-error: enumerated failure modes returned to a requester.
::
+$  action-error
  $?  %not-authorized
      %not-found
      %invalid-input
      %conflict
      %request-too-large
      %timeout
      %unknown
  ==
::  $body: default parameterized answer to a single request.
::
++  body
  |$  [ok]
  $%  [%ok p=ok]
      [%pending status=poke-status]
      [%error type=action-error message=@t]
  ==
::  $response: a body addressed to one request-id.
::
++  response
  |$  [bod]
  [id=request-id body=bod]
::  $hooks: adapter callbacks letting any response-body mold use +core.
::
++  hooks
  |$  [bod]
  $:  enjs=$-([request-id bod] json)
      mk-pending=$-(poke-status bod)
      mk-error=$-([action-error @t] bod)
      is-terminal=$-(bod ?)
      is-ok=$-(bod ?)
  ==
::  $incoming: subscriber-side tracking record for an in-flight action.
::
::  .http-id is set while an Eyre POST is held open waiting for the
::  terminal answer and cleared on delivery. .final is stamped when
::  .result settles (or when a %pending timeout fires) so +sweep can
::  evict the entry without a periodic timer.
::
++  incoming
  |$  [bod]
  $:  id=request-id
      http-id=(unit @ta)
      =poke-status
      result=(unit bod)
      final=(unit @da)
      fetched=?
  ==
::  $pending-remote: a request awaiting a host's answer on its standing sub.
::
::  .until is cleared once the timeout fires in %pending mode so a later
::  answer skips %rest. .made lets +sweep-pending give up on a host that
::  never answers.
::
+$  pending-remote
  $:  =dock
      until=(unit @da)
      made=@da
  ==
::  $peer: whether a remote agent has an open standing response subscription.
::
::  %wait while the probe or standing subscription is being established
::  (or reconnecting after %kick), during which the host is treated as not
::  answering. %no is asked again after probe-retry, since a host may upgrade.
::
+$  peer
  $%  [%wait ~]
      [%yes ~]
      [%no at=@da]
  ==
::  $hosted: host-side cached answer for one [src id] pair.
::
++  hosted
  |$  [bod]
  $:  result=(unit bod)
      final=(unit @da)
  ==
::  $state: complete venter state embedded as one field in an agent.
::
++  state
  |$  [bod]
  $:  requests=(map request-id (incoming bod))
      pending=(map request-id pending-remote)
      hosted=(map hosted-key (hosted bod))
      peers=(map dock peer)
  ==
::
++  ok-grace  ~m5
++  max-age  ~d1
++  probe-retry  ~h12
++  resub-delay  ~s30
::  +protocol: the lib negotiate protocol a venter host exposes.
::
::  an agent wrapped by lib negotiate nacks a watch for a protocol it does
::  not list, which is what +probe relies on to find hosts a release behind.
::
++  protocol  ~.venter
::  +local-path: SSE path for a local subscriber request.
::
++  local-path
  |=  id=request-id
  ^-  path
  /v1/request/(scot %uv id)
::  +host-path: standing per-requester response path on the host.
::
++  host-path
  |=  src=ship
  ^-  path
  /v1/responses/(scot %p src)
::  +sub-wire: wire for the standing response subscription to a host.
::
++  sub-wire
  |=  =dock
  ^-  wire
  /~/venter/sub/(scot %p p.dock)/[q.dock]
::  +parse-sub-wire: decode a standing response subscription wire.
::
++  parse-sub-wire
  |=  =wire
  ^-  (unit dock)
  ?.  ?=([%~.~ %venter %sub @ @ ~] wire)  ~
  ?~  who=(slaw %p i.t.t.t.wire)  ~
  `[u.who i.t.t.t.t.wire]
::  +resub-wire: wire for the delayed resubscribe timer after %kick.
::
++  resub-wire
  |=  =dock
  ^-  wire
  /~/venter/resub/(scot %p p.dock)/[q.dock]
::  +parse-resub-wire: decode a delayed resubscribe wire into its dock.
::
++  parse-resub-wire
  |=  =wire
  ^-  (unit dock)
  ?.  ?=([%~.~ %venter %resub @ @ ~] wire)  ~
  ?~  who=(slaw %p i.t.t.t.wire)  ~
  `[u.who i.t.t.t.t.wire]
::  +probe-wire: wire for asking a remote agent whether it answers.
::
++  probe-wire
  |=  =dock
  ^-  wire
  /~/venter/probe/(scot %p p.dock)/[q.dock]
::  +parse-probe-wire: decode a venter probe wire into its dock.
::
++  parse-probe-wire
  |=  =wire
  ^-  (unit dock)
  ?.  ?=([%~.~ %venter %probe @ @ ~] wire)  ~
  ?~  who=(slaw %p i.t.t.t.wire)  ~
  `[u.who i.t.t.t.t.wire]
::  +wake-wire: wire for the timer on a host's answer.
::
++  wake-wire
  |=  [=dock id=request-id]
  ^-  wire
  /~/venter/req/(scot %p p.dock)/[q.dock]/(scot %uv id)/wake
::  +parse-wire: decode a venter remote wire into [dock id kind].
::
++  parse-wire
  |=  =wire
  ^-  (unit [=dock id=request-id kind=@tas])
  ?.  ?=([%~.~ %venter %req @ @ @ @ ~] wire)  ~
  ?~  who=(slaw %p i.t.t.t.wire)  ~
  =/  got=(each @uv tang)  (mule |.((slav %uv i.t.t.t.t.t.wire)))
  ?:  ?=(%| -.got)  ~
  `[[u.who i.t.t.t.t.wire] p.got i.t.t.t.t.t.t.wire]
::  +authenticated: default Eyre auth check (session cookie).
::
++  authenticated
  |=  req=inbound-request:eyre
  ^-  ?
  authenticated.req
::  +json-request: require application/json so browsers run a CORS preflight.
::
::  Eyre's urbauth cookie is SameSite=None, so without this check a
::  cross-site page could submit a CORS-simple text/plain POST with a JSON
::  body and forge authenticated actions as our.bowl.
::
++  json-request
  |=  req=inbound-request:eyre
  ^-  ?
  =/  ct=(unit @t)  (get-header:http 'content-type' header-list.request.req)
  ?~  ct  |
  =(`0 (find "application/json" (cass (trip u.ct))))
::  +enjs-response: default JSON encoder for a standard $body envelope.
::
++  enjs-response
  |*  ok=mold
  |=  enjs-ok=$-(ok json)
  |=  res=[id=request-id body=(body ok)]
  ^-  json
  %-  pairs:enjs:format
  :~  ['id' s+(scot %uv id.res)]
      :-  'body'
      ?-    -.body.res
          %ok
        (frond:enjs:format 'ok' (enjs-ok p.body.res))
      ::
          %pending
        (frond:enjs:format 'pending' s+status.body.res)
      ::
          %error
        %+  frond:enjs:format  'error'
        %-  pairs:enjs:format
        :~  ['type' s+type.body.res]
            ['message' s+message.body.res]
        ==
      ==
  ==
::  +default-hooks: build $hooks for agents using the standard $body.
::
++  default-hooks
  |*  ok=mold
  |=  enjs=$-([request-id (body ok)] json)
  ^-  (hooks (body ok))
  :*  enjs
      |=(s=poke-status [%pending s])
      |=([e=action-error m=@t] [%error e m])
      |=(b=(body ok) !?=(%pending -.b))
      |=(b=(body ok) ?=(%ok -.b))
  ==
::  +core: stateful request/response engine parameterized over .bod.
::
++  core
  |*  bod=mold
  |_  $:  =bowl:gall
          st=(state bod)
          to-cage=$-((response bod) cage)
          hk=(hooks bod)
      ==
  ::  +sweep-requests: evict settled subscriber requests past their grace.
  ::
  ::  In-flight entries are always kept. Terminal entries age out after
  ::  max-age unconditionally, ok bodies after ok-grace, and errors once
  ::  fetched.
  ::
  ++  sweep-requests
    |=  [now=@da reqs=(map request-id (incoming bod))]
    ^-  (map request-id (incoming bod))
    %-  ~(gas by *(map request-id (incoming bod)))
    %+  murn  ~(tap by reqs)
    |=  [id=request-id req=(incoming bod)]
    ^-  (unit [request-id (incoming bod)])
    ?~  result.req  `[id req]
    ?~  final.req   `[id req]
    ?:  (gth now (add u.final.req max-age))  ~
    ?:  (is-ok.hk u.result.req)
      ?:  (gth now (add u.final.req ok-grace))  ~
      `[id req]
    ?:  fetched.req  ~
    `[id req]
  ::  +sweep-hosted: evict settled host responses past ok-grace.
  ::
  ++  sweep-hosted
    |=  [now=@da hst=(map hosted-key (hosted bod))]
    ^-  (map hosted-key (hosted bod))
    %-  ~(gas by *(map hosted-key (hosted bod)))
    %+  murn  ~(tap by hst)
    |=  [key=hosted-key rec=(hosted bod)]
    ^-  (unit [hosted-key (hosted bod)])
    ?~  result.rec  `[key rec]
    ?~  final.rec   `[key rec]
    ?:  (gth now (add u.final.rec ok-grace))  ~
    `[key rec]
  ::  +track: register a local request (idempotent), sweeping on insert.
  ::
  ++  track
    |=  [id=request-id http-id=(unit @ta)]
    ^-  [(list card) (state bod)]
    ?:  (~(has by requests.st) id)
      [~ st]
    =.  requests.st  (sweep-requests now.bowl requests.st)
    =^  cards  st  sweep-pending
    =.  requests.st
      (~(put by requests.st) id [id http-id %sending ~ ~ |])
    [cards st]
  ::  +local-track: register a local poke request, deduplicating retries.
  ::
  ::  If .id is already tracked, skips dispatch and replays its cached
  ::  result (if any) on the local request path.
  ::
  ++  local-track
    |=  id=request-id
    ^-  $%([%run cards=(list card) st=(state bod)] [%done cards=(list card) st=(state bod)])
    ?^  req=(~(get by requests.st) id)
      ?~  result.u.req
        [%done ~ st]
      =/  res=(response bod)  [id u.result.u.req]
      [%done ~[[%give %fact ~[(local-path id)] (to-cage res)]] st]
    =^  cards  st  (track id ~)
    [%run cards st]
  ::  +sweep-pending: stop waiting on hosts that never answered.
  ::
  ::  after a %pending timeout the subscription stays open for a late
  ::  answer. a host that is gone for good would keep it open forever.
  ::
  ++  sweep-pending
    ^-  [(list card) (state bod)]
    =/  old=(list request-id)
      %+  murn  ~(tap by pending.st)
      |=  [id=request-id rem=pending-remote]
      ?.  (gth now.bowl (add made.rem max-age))  ~
      `id
    =|  cards=(list card)
    |-
    ?~  old  [cards st]
    =^  caz  st  (close-remote i.old)
    $(old t.old, cards (weld cards caz))
  ::  +set-poke-status: update poke-status for an existing request.
  ::
  ++  set-poke-status
    |=  [id=request-id status=poke-status]
    ^-  (state bod)
    ?~  req=(~(get by requests.st) id)  st
    st(requests (~(put by requests.st) id u.req(poke-status status)))
  ::  +close-remote: drop pending tracking for a request and cancel its timer.
  ::
  ::  The standing per-host response subscription stays open for later writes.
  ::
  ++  close-remote
    |=  id=request-id
    ^-  [(list card) (state bod)]
    ?~  got=(~(get by pending.st) id)
      [~ st]
    =.  pending.st  (~(del by pending.st) id)
    ?~  until.u.got
      [~ st]
    :_  st
    [%pass (wake-wire dock.u.got id) %arvo %b %rest u.until.u.got]~
  ::  +accept: claim an answer arriving on .dock's standing response sub.
  ::
  ::  Returns %pass if .id is not awaiting .dock, preventing a host from
  ::  forging answers for another host or re-settling an already-settled id.
  ::
  ++  accept
    |=  [=dock id=request-id]
    ^-  $%([%pass ~] [%ok cards=(list card) st=(state bod)])
    ?~  got=(~(get by pending.st) id)
      [%pass ~]
    ?.  =(dock dock.u.got)
      [%pass ~]
    =^  cards  st  (close-remote id)
    [%ok cards st]
  ::  +settle: record a terminal answer, notify SSE and any held HTTP POST.
  ::
  ++  settle
    |=  [id=request-id res-bod=bod]
    ^-  [(list card) (state bod)]
    =^  close-cards  st  (close-remote id)
    =/  res=(response bod)  [id res-bod]
    =/  cards=(list card)
      %+  snoc  close-cards
      [%give %fact ~[(local-path id)] (to-cage res)]
    ?~  req=(~(get by requests.st) id)
      [cards st]
    =/  eyre=(unit @ta)  http-id.u.req
    =.  requests.st
      %+  ~(put by requests.st)  id
      u.req(http-id ~, result `res-bod, final `now.bowl)
    =?  cards  ?=(^ eyre)
      (weld cards (json-reply:eyre-reply u.eyre (enjs.hk res)))
    [cards st]
  ::  +settle-pending: reply %pending to a held HTTP POST on soft timeout.
  ::
  ::  Stamps final=now so a never-answered request ages out in +sweep,
  ::  clears http-id, and keeps the request open for a late answer.
  ::
  ++  settle-pending
    |=  id=request-id
    ^-  [(list card) (state bod)]
    ?~  req=(~(get by requests.st) id)
      [~ st]
    ?:  ?&(?=(^ result.u.req) (is-terminal.hk u.result.u.req))
      [~ st]
    =/  res-bod=bod  (mk-pending.hk poke-status.u.req)
    =/  res=(response bod)  [id res-bod]
    =/  eyre=(unit @ta)  http-id.u.req
    =.  requests.st
      %+  ~(put by requests.st)  id
      u.req(http-id ~, result `res-bod, final `now.bowl)
    =/  cards=(list card)
      ~[[%give %fact ~[(local-path id)] (to-cage res)]]
    =?  cards  ?=(^ eyre)
      (weld cards (json-reply:eyre-reply u.eyre (enjs.hk res)))
    [cards st]
  ::  +reject: settle a local request with a typed %error.
  ::
  ++  reject
    |=  [id=request-id err=action-error msg=@t]
    ^-  [(list card) (state bod)]
    (settle id (mk-error.hk err msg))
  ::  +abandon: fail a request still awaiting its host.
  ::
  ++  abandon
    |=  [id=request-id err=action-error msg=@t]
    ^-  [(list card) (state bod)]
    ?.  (~(has by pending.st) id)
      [~ st]
    (reject id err msg)
  ::  +abandon-dock: fail every pending request awaiting .dock.
  ::
  ++  abandon-dock
    |=  [=dock err=action-error msg=@t]
    ^-  [(list request-id) (list card) (state bod)]
    =/  ids=(list request-id)
      %+  murn  ~(tap by pending.st)
      |=  [id=request-id rem=pending-remote]
      ?.  =(dock dock.rem)  ~
      `id
    =|  cards=(list card)
    =/  cur=(list request-id)  ids
    |-
    ?~  cur  [ids cards st]
    =^  caz  st  (abandon i.cur err msg)
    $(cur t.cur, cards (weld cards caz))
  ::  +host-track: register an incoming remote request on the host.
  ::
  ::  Deduplicates retries: an already-settled [src id] replays its
  ::  cached answer on the requester's standing response path without
  ::  re-executing; an in-flight one is a no-op.
  ::
  ++  host-track
    |=  [src=ship id=request-id]
    ^-  $%([%run st=(state bod)] [%done cards=(list card) st=(state bod)])
    =/  key=hosted-key  [src id]
    ?^  rec=(~(get by hosted.st) key)
      ?~  result.u.rec
        [%done ~ st]
      =/  pax=path  (host-path src)
      =/  res=(response bod)  [id u.result.u.rec]
      [%done ~[[%give %fact ~[pax] (to-cage res)]] st]
    =.  hosted.st  (sweep-hosted now.bowl hosted.st)
    [%run st(hosted (~(put by hosted.st) key [~ ~]))]
  ::  +host-settle: cache a host answer and fact the requester's standing path.
  ::
  ++  host-settle
    |=  [src=ship id=request-id res-bod=bod]
    ^-  [(list card) (state bod)]
    =/  key=hosted-key  [src id]
    =.  hosted.st  (sweep-hosted now.bowl hosted.st)
    =.  hosted.st  (~(put by hosted.st) key [`res-bod `now.bowl])
    =/  pax=path  (host-path src)
    =/  res=(response bod)  [id res-bod]
    :_  st
    [%give %fact ~[pax] (to-cage res)]~
  ::  +host-reject: settle a hosted request with %error.
  ::
  ++  host-reject
    |=  [src=ship id=request-id err=action-error msg=@t]
    ^-  [(list card) (state bod)]
    (host-settle src id (mk-error.hk err msg))
  ::  +await: record a pending remote request and arm its soft-timeout timer.
  ::
  ::  Answers arrive on the standing per-host response subscription opened
  ::  when +probe confirmed the host; no per-write %watch is created.
  ::
  ++  await
    |=  [id=request-id =dock timeout=@dr]
    ^-  [(list card) (state bod)]
    =/  until=@da  (add now.bowl timeout)
    =.  pending.st  (~(put by pending.st) id [dock `until now.bowl])
    :_  st
    [%pass (wake-wire dock id) %arvo %b %wait until]~
  ::  +answers: whether a dock has an open standing response subscription.
  ::
  ++  answers
    |=  =dock
    ^-  ?
    ?=([~ %yes ~] (~(get by peers.st) dock))
  ::  +probe: open a standing response sub (after negotiate probe for remotes).
  ::
  ::  Same-ship agents (e.g. %channels -> %channels-server) run on the same
  ::  desk release, so skip the negotiate probe and watch /v1/responses/<our>
  ::  directly.
  ::
  ++  probe
    |=  =dock
    ^-  [(list card) (state bod)]
    =/  known=(unit peer)  (~(get by peers.st) dock)
    ?:  ?=([~ ?(%wait %yes) ~] known)  [~ st]
    ?:  &(?=([~ %no @] known) (lth now.bowl (add at.u.known probe-retry)))
      [~ st]
    =.  peers.st  (~(put by peers.st) dock [%wait ~])
    ?:  =(our.bowl p.dock)
      :_  st
      [%pass (sub-wire dock) %agent dock %watch (host-path our.bowl)]~
    :_  st
    [%pass (probe-wire dock) %agent dock %watch /~/negotiate/version/[protocol]]~
  ::  +on-watch: serve local and per-ship host request subscriptions.
  ::
  ::  Never invents a request on watch. If a terminal answer is already
  ::  cached, delivers it immediately (and kicks on the host path).
  ::
  ++  on-watch
    |=  =path
    ^-  $%([%pass ~] [%done cards=(list card) st=(state bod)])
    ::  eyre watches here for the answer to each http request it pokes us
    ::  with, and reports a nack to the client as a failure.
    ::
    ?:  ?=([%http-response @ ~] path)
      ?>  =(src.bowl our.bowl)
      [%done ~ st]
    ?:  ?=([%v1 %request @ ~] path)
      ?>  =(src.bowl our.bowl)
      =/  id=request-id  (slav %uv i.t.t.path)
      ?~  req=(~(get by requests.st) id)
        [%done ~ st]
      ?~  result.u.req
        [%done ~ st]
      :-  %done
      :_  st
      ~[[%give %fact ~ (to-cage [id u.result.u.req])]]
    ?:  ?=([%v1 %responses @ ~] path)
      =/  who=ship  (slav %p i.t.t.path)
      ?>  =(src.bowl who)
      =/  cards=(list card)
        %+  murn  ~(tap by hosted.st)
        |=  [key=hosted-key rec=(hosted bod)]
        ^-  (unit card)
        ?.  =(who src.key)  ~
        ?~  result.rec  ~
        `[%give %fact ~ (to-cage [id.key u.result.rec])]
      [%done cards st]
    [%pass ~]
  ::  +on-agent: handle probe and standing response subscription signs.
  ::
  ++  on-agent
    |=  [=wire =sign:agent:gall]
    ^-  $%  [%pass ~]
            [%done cards=(list card) st=(state bod) failed=(list request-id)]
            [%fact =dock =cage]
        ==
    ?^  asked=(parse-probe-wire wire)
      =*  dock  u.asked
      ?+    -.sign  [%done ~ st ~]
          %kick
        [%done ~ st(peers (~(del by peers.st) dock)) ~]
      ::
          %watch-ack
        ?^  p.sign
          [%done ~ st(peers (~(put by peers.st) dock [%no now.bowl])) ~]
        :+  %done
          :~  [%pass wire %agent dock %leave ~]
              [%pass (sub-wire dock) %agent dock %watch (host-path our.bowl)]
          ==
        [st ~]
      ==
    ?^  sub=(parse-sub-wire wire)
      =*  dock  u.sub
      ?-    -.sign
          %poke-ack  [%done ~ st ~]
      ::
          %watch-ack
        ?~  p.sign
          [%done ~ st(peers (~(put by peers.st) dock [%yes ~])) ~]
        =.  peers.st  (~(put by peers.st) dock [%no now.bowl])
        =/  [failed=(list request-id) cards=(list card) next-st=(state bod)]
          (abandon-dock dock %unknown 'remote watch rejected')
        [%done cards next-st failed]
      ::
          %kick
        =.  peers.st  (~(put by peers.st) dock [%wait ~])
        =/  [failed=(list request-id) cards=(list card) next-st=(state bod)]
          (abandon-dock dock %unknown 'remote host closed request')
        =/  resub=card
          [%pass (resub-wire dock) %arvo %b %wait (add now.bowl resub-delay)]
        [%done (snoc cards resub) next-st failed]
      ::
          %fact
        [%fact dock cage.sign]
      ==
    [%pass ~]
  ::  +on-arvo: handle delayed resubscribes and per-request Behn timeouts.
  ::
  ++  on-arvo
    |=  [=wire =sign-arvo mode=timeout-mode]
    ^-  $%([%pass ~] [%done cards=(list card) st=(state bod)])
    ?^  resub=(parse-resub-wire wire)
      ?.  ?=([%behn %wake *] sign-arvo)
        [%pass ~]
      =*  dock  u.resub
      ?.  ?=([~ %wait ~] (~(get by peers.st) dock))
        [%done ~ st]
      ?:  (~(has by wex.bowl) [(sub-wire dock) dock])
        [%done ~ st]
      :+  %done
        [%pass (sub-wire dock) %agent dock %watch (host-path our.bowl)]~
      st
    ?~  parsed=(parse-wire wire)
      [%pass ~]
    ?.  ?&(=(%wake kind.u.parsed) ?=([%behn %wake *] sign-arvo))
      [%pass ~]
    =*  id  id.u.parsed
    ?~  pend=(~(get by pending.st) id)
      [%done ~ st]
    ?-    mode
        %fail
      =^  cards  st  (abandon id %timeout 'request timed out')
      [%done cards st]
    ::
        %pending
      =.  pending.st  (~(put by pending.st) id u.pend(until ~))
      =^  cards  st  (settle-pending id)
      [%done cards st]
    ==
  ::  +handle-http: serve POST /<mount> and GET /<mount>/request/<uv>.
  ::
  ::  Defensive parsing: malformed JSON, action, or @uv returns 400.
  ::  POST with a previously seen requestId deduplicates instead of
  ::  re-executing: settled requests answer immediately, in-flight ones
  ::  rebind http-id to the retried connection.
  ::
  ++  handle-http
    |*  act=mold
    |=  $:  eyre-id=@ta
            req=inbound-request:eyre
            mount=(list @t)
            auth=$-(inbound-request:eyre ?)
            dejs=$-(json act)
        ==
    ^-  $%  [%pass ~]
            [%done cards=(list card) st=(state bod)]
            [%action cards=(list card) st=(state bod) id=request-id act=act]
        ==
    =/  =request-line:server
      (parse-request-line:server url.request.req)
    =*  site    site.request-line
    =*  method  method.request.req
    =/  mlen=@ud  (lent mount)
    ?.  =(mount (scag mlen site))
      [%pass ~]
    ::  eyre pokes as our ship for local sessions (including unauthenticated
    ::  requests such as api-key callers). crash nonlocal pokes so a foreign
    ::  ship cannot forge authenticated=%.y or emit /http-response facts.
    ::
    ?>  =(our.bowl src.bowl)
    =/  tail=(list @t)  (slag mlen site)
    ?:  =(~ tail)
      ?.  (auth req)
        [%done (error:eyre-reply eyre-id 401 'unauthorized') st]
      ?.  =(%'POST' method)
        [%done (error:eyre-reply eyre-id 405 'method not allowed') st]
      ?.  (json-request req)
        [%done (error:eyre-reply eyre-id 415 'content-type must be application/json') st]
      ?~  body.request.req
        [%done (error:eyre-reply eyre-id 400 'missing body') st]
      ?~  jon=(de:json:html q.u.body.request.req)
        [%done (error:eyre-reply eyre-id 400 'invalid json') st]
      ?.  ?=([%o *] u.jon)
        [%done (error:eyre-reply eyre-id 400 'body must be a json object') st]
      ?~  act-j=(~(get by p.u.jon) 'action')
        [%done (error:eyre-reply eyre-id 400 'missing action field') st]
      =/  parsed=(each act tang)
        (mule |.((dejs u.act-j)))
      ?:  ?=(%| -.parsed)
        [%done (error:eyre-reply eyre-id 400 'malformed action') st]
      =/  id=request-id
        =/  rj=(unit json)  (~(get by p.u.jon) 'requestId')
        ?.  ?&(?=(^ rj) ?=([%s *] u.rj))
          `@uv`eny.bowl
        =/  got=(each @uv tang)  (mule |.((slav %uv p.u.rj)))
        ?:(?=(%& -.got) p.got `@uv`eny.bowl)
      ?^  seen=(~(get by requests.st) id)
        ?^  result.u.seen
          :-  %done
          :_  st
          (json-reply:eyre-reply eyre-id (enjs.hk [id u.result.u.seen]))
        =.  requests.st
          (~(put by requests.st) id u.seen(http-id `eyre-id))
        [%done ~ st]
      =^  cards  st  (track id `eyre-id)
      [%action cards st id p.parsed]
    ?.  ?=([%request @ ~] tail)
      [%pass ~]
    ?.  (auth req)
      [%done (error:eyre-reply eyre-id 401 'unauthorized') st]
    ?.  =(%'GET' method)
      [%done (error:eyre-reply eyre-id 405 'method not allowed') st]
    =/  rejoined=(list @t)
      (rejoin-ext:eyre-reply ~[i.t.tail] ext.request-line)
    =/  rid-knot=@t  ?~(rejoined i.t.tail i.rejoined)
    =/  got=(each @uv tang)  (mule |.((slav %uv rid-knot)))
    ?:  ?=(%| -.got)
      [%done (error:eyre-reply eyre-id 400 'malformed request id') st]
    ?~  rec=(~(get by requests.st) p.got)
      [%done (error:eyre-reply eyre-id 404 'no such request') st]
    =/  res-bod=bod
      ?~  result.u.rec  (mk-pending.hk poke-status.u.rec)
      u.result.u.rec
    =?  requests.st  ?&(?=(^ result.u.rec) (is-terminal.hk u.result.u.rec))
      (~(put by requests.st) p.got u.rec(fetched &))
    :-  %done
    :_  st
    (json-reply:eyre-reply eyre-id (enjs.hk [p.got res-bod]))
  --
--
