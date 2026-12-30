::  tests for lib/venter
::
/+  *test, venter
|%
+$  ok-val  @t
+$  act-val  [%ping msg=@t]
::
++  t0  ~2026.1.1
++  rid-a  0v1.23456.789ab
++  rid-b  0v2.34567.89abc
++  mount  ~['test' '~' 'v1']
::
++  mk-bowl
  |=  [our=ship src=ship now=@da eny=@uvJ]
  ^-  bowl:gall
  =/  b=bowl:gall  *bowl:gall
  b(our our, src src, dap %tester, now now, eny eny)
::
++  enjs-ok
  |=  v=ok-val
  ^-  json
  s+v
::
++  dejs-act
  |=  jon=json
  ^-  act-val
  =/  m=@t  ((ot:dejs:format ~[msg+so:dejs:format]) jon)
  [%ping m]
::
+$  bod-val  (body:venter ok-val)
::
++  mk-eng
  |=  [=bowl:gall st=(state:venter bod-val)]
  ~(. (core:venter bod-val) bowl st |=(r=(response:venter bod-val) [%test-res !>(r)]) ((default-hooks:venter ok-val) ((enjs-response:venter ok-val) enjs-ok)))
::
++  mk-req
  |=  [auth=? method=method:http url=@t body=(unit @t)]
  ^-  inbound-request:eyre
  :*  auth
      |
      [%ipv4 .127.0.0.1]
      :*  method
          url
          ?:(=(%'POST' method) ~[['content-type' 'application/json']] ~)
          ?~(body ~ `(as-octs:mimes:html u.body))
      ==
  ==
::
++  http-code
  |=  cards=(list card:agent:gall)
  ^-  (unit @ud)
  ?~  cards  ~
  ?.  ?=([%give %fact * %http-response-header *] i.cards)
    $(cards t.cards)
  =/  hdr=response-header:http  !<(response-header:http q.cage.p.i.cards)
  `status-code.hdr
::
++  test-http-post-dispatches-and-deduplicates
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v99)
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =/  eng  (mk-eng b st)
  =/  req-body=@t
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['requestId' s+(scot %uv rid-a)]
        ['action' (frond:enjs:format 'msg' s+'hi')]
    ==
  =/  r1
    %.  ['eyre-1' (mk-req & %'POST' '/test/~/v1' `req-body) mount authenticated:venter dejs-act]
    (handle-http:eng act-val)
  ?>  ?=(%action -.r1)
  ::  retrying while in flight rebinds http-id without re-dispatching
  =/  eng2  (mk-eng b st.r1)
  =/  r2
    %.  ['eyre-2' (mk-req & %'POST' '/test/~/v1' `req-body) mount authenticated:venter dejs-act]
    (handle-http:eng2 act-val)
  ?>  ?=(%done -.r2)
  =/  rec=(incoming:venter bod-val)  (~(got by requests.st.r2) rid-a)
  ::  settling replies on the rebound eyre-2 and clears http-id
  =/  eng3  (mk-eng b st.r2)
  =^  scards  st.r2  (settle:eng3 rid-a [%ok 'pong'])
  =/  rec3=(incoming:venter bod-val)  (~(got by requests.st.r2) rid-a)
  ::  retrying after settlement answers immediately from cache
  =/  eng4  (mk-eng b st.r2)
  =/  r4
    %.  ['eyre-3' (mk-req & %'POST' '/test/~/v1' `req-body) mount authenticated:venter dejs-act]
    (handle-http:eng4 act-val)
  ?>  ?=(%done -.r4)
  ;:  weld
    (expect-eq !>(rid-a) !>(id.r1))
    (expect-eq !>([%ping 'hi']) !>(act.r1))
    (expect-eq !>(`'eyre-2') !>(http-id.rec))
    (expect-eq !>(~) !>(http-id.rec3))
    (expect-eq !>(`200) !>((http-code scards)))
    (expect-eq !>(`200) !>((http-code cards.r4)))
  ==
::
++  test-http-errors-and-pass
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v99)
  =/  eng  (mk-eng b *(state:venter bod-val))
  =/  r-unauth
    %.  ['e1' (mk-req | %'POST' '/test/~/v1' `'{}') mount authenticated:venter dejs-act]
    (handle-http:eng act-val)
  =/  r-badjson
    %.  ['e2' (mk-req & %'POST' '/test/~/v1' `'not-json') mount authenticated:venter dejs-act]
    (handle-http:eng act-val)
  =/  r-badact
    %.  ['e3' (mk-req & %'POST' '/test/~/v1' `'{"action":{}}') mount authenticated:venter dejs-act]
    (handle-http:eng act-val)
  =/  r-method
    %.  ['e4' (mk-req & %'DELETE' '/test/~/v1' ~) mount authenticated:venter dejs-act]
    (handle-http:eng act-val)
  =/  plain-req=inbound-request:eyre
    :*  &  |  [%ipv4 .127.0.0.1]
        [%'POST' '/test/~/v1' ~[['content-type' 'text/plain']] `(as-octs:mimes:html '{"action":{"msg":"hi"}}')]
    ==
  =/  r-ct
    %.  ['e4b' plain-req mount authenticated:venter dejs-act]
    (handle-http:eng act-val)
  =/  r-pass
    %.  ['e5' (mk-req & %'GET' '/other/path' ~) mount authenticated:venter dejs-act]
    (handle-http:eng act-val)
  ?>  ?=(%done -.r-unauth)
  ?>  ?=(%done -.r-badjson)
  ?>  ?=(%done -.r-badact)
  ?>  ?=(%done -.r-method)
  ?>  ?=(%done -.r-ct)
  ;:  weld
    (expect-eq !>(`401) !>((http-code cards.r-unauth)))
    (expect-eq !>(`400) !>((http-code cards.r-badjson)))
    (expect-eq !>(`400) !>((http-code cards.r-badact)))
    (expect-eq !>(`405) !>((http-code cards.r-method)))
    (expect-eq !>(`415) !>((http-code cards.r-ct)))
    (expect-eq !>(%pass) !>(-.r-pass))
  ==
::
++  test-http-get-rejoins-dotted-uv-and-marks-fetched
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v99)
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (track:(mk-eng b st) rid-a ~)
  =^  *  st  (reject:(mk-eng b st) rid-a %not-found 'missing')
  =/  url=@t  (crip "/test/~/v1/request/{(scow %uv rid-a)}")
  =/  r-get
    %.  ['e1' (mk-req & %'GET' url ~) mount authenticated:venter dejs-act]
    (handle-http:(mk-eng b st) act-val)
  ?>  ?=(%done -.r-get)
  =/  rec=(incoming:venter bod-val)  (~(got by requests.st.r-get) rid-a)
  ;:  weld
    (expect-eq !>(`200) !>((http-code cards.r-get)))
    (expect-eq !>(&) !>(fetched.rec))
  ==
::
++  test-sweep-eviction-rules
  =/  b0=bowl:gall  (mk-bowl ~zod ~zod t0 0v1)
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (track:(mk-eng b0 st) rid-a ~)
  =^  *  st  (settle:(mk-eng b0 st) rid-a [%ok 'ok'])
  =^  *  st  (track:(mk-eng b0 st) rid-b ~)
  =^  *  st  (reject:(mk-eng b0 st) rid-b %conflict 'nope')
  ::  after 6m: %ok (rid-a) evicted, unfetched %error (rid-b) kept
  =/  b1=bowl:gall  (mk-bowl ~zod ~zod (add t0 ~m6) 0v2)
  =^  *  st  (track:(mk-eng b1 st) 0v3 ~)
  =/  st5  st
  ::  after 25h: unfetched %error (rid-b) evicted unconditionally
  =/  b2=bowl:gall  (mk-bowl ~zod ~zod (add t0 ~h25) 0v3)
  =^  *  st  (track:(mk-eng b2 st) 0v4 ~)
  =/  st6  st
  ;:  weld
    (expect-eq !>(|) !>((~(has by requests.st5) rid-a)))
    (expect-eq !>(&) !>((~(has by requests.st5) rid-b)))
    (expect-eq !>(|) !>((~(has by requests.st6) rid-b)))
    (expect-eq !>(&) !>((~(has by requests.st6) 0v3)))
  ==
::
++  test-await-fact-lifecycle
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v1)
  =/  bus=dock  [~bus %remote]
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (track:(mk-eng b st) rid-a `'e1')
  =^  acards  st  (await:(mk-eng b st) rid-a bus ~s15)
  =/  timer=card:agent:gall
    [%pass (wake-wire:venter bus rid-a) %arvo %b %wait (add t0 ~s15)]
  =/  fact-res
    (on-agent:(mk-eng b st) (sub-wire:venter bus) [%fact %noun !>(%ans)])
  ?>  ?=(%fact -.fact-res)
  ::  a different host cannot claim rid-a
  =/  forged  (accept:(mk-eng b st) [~dev %remote] rid-a)
  ::  the awaited host claims rid-a and cancels its timer without leaving the sub
  =/  acc  (accept:(mk-eng b st) dock.fact-res rid-a)
  ?>  ?=(%ok -.acc)
  =/  rest=card:agent:gall
    [%pass (wake-wire:venter bus rid-a) %arvo %b %rest (add t0 ~s15)]
  ;:  weld
    (expect-eq !>(`(list card:agent:gall)`~[timer]) !>(acards))
    (expect-eq !>(bus) !>(dock.fact-res))
    (expect-eq !>(%pass) !>(-.forged))
    (expect-eq !>(`(list card:agent:gall)`~[rest]) !>(cards.acc))
    (expect-eq !>(|) !>((~(has by pending.st.acc) rid-a)))
  ==
::
++  test-await-kick-and-timeout-modes
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v1)
  =/  bus=dock  [~bus %remote]
  ::  %kick on standing sub abandons pending requests and arms delayed resubscribe
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (track:(mk-eng b st) rid-a `'e1')
  =^  *  st  (await:(mk-eng b st) rid-a bus ~m2)
  =/  kres
    (on-agent:(mk-eng b st) (sub-wire:venter bus) [%kick ~])
  ?>  ?=(%done -.kres)
  =/  rec-k=(incoming:venter bod-val)  (~(got by requests.st.kres) rid-a)
  ::  delayed resubscribe timer reopens the standing sub
  =/  rres
    (on-arvo:(mk-eng b st.kres) (resub-wire:venter bus) [%behn %wake ~] %pending)
  ?>  ?=(%done -.rres)
  =/  rewatch=card:agent:gall
    [%pass (sub-wire:venter bus) %agent bus %watch (host-path:venter ~zod)]
  ::  %pending timeout answers HTTP with %pending and keeps pending live
  =/  stp=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  stp  (track:(mk-eng b stp) rid-b `'e2')
  =^  *  stp  (await:(mk-eng b stp) rid-b bus ~m2)
  =/  wres
    (on-arvo:(mk-eng b stp) (wake-wire:venter bus rid-b) [%behn %wake ~] %pending)
  ?>  ?=(%done -.wres)
  =/  rec-p=(incoming:venter bod-val)  (~(got by requests.st.wres) rid-b)
  ::  retrying HTTP POST after %pending timeout replies immediately instead of hanging
  =/  retry-body=@t
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['requestId' s+(scot %uv rid-b)]
        ['action' (frond:enjs:format 'msg' s+'hi')]
    ==
  =/  r-pend
    %.  ['e3' (mk-req & %'POST' '/test/~/v1' `retry-body) mount authenticated:venter dejs-act]
    (handle-http:(mk-eng b st.wres) act-val)
  ?>  ?=(%done -.r-pend)
  =/  rec-r=(incoming:venter bod-val)  (~(got by requests.st.r-pend) rid-b)
  ::  a late answer still settles the request the client was told is pending
  =^  *  st.wres  (settle:(mk-eng b st.r-pend) rid-b [%ok 'late'])
  =/  rec-l=(incoming:venter bod-val)  (~(got by requests.st.wres) rid-b)
  ;:  weld
    (expect-eq !>(|) !>((~(has by pending.st.kres) rid-a)))
    (expect-eq !>(~[rid-a]) !>(failed.kres))
    (expect-eq !>(~) !>(http-id.rec-k))
    (expect-eq !>(&) !>(?=([~ %error %unknown *] result.rec-k)))
    (expect-eq !>(`(list card:agent:gall)`~[rewatch]) !>(cards.rres))
    (expect-eq !>(`200) !>((http-code cards.wres)))
    (expect-eq !>(~) !>(http-id.rec-p))
    (expect-eq !>(&) !>(?=([~ %pending %sending] result.rec-p)))
    (expect-eq !>(`200) !>((http-code cards.r-pend)))
    (expect-eq !>(~) !>(http-id.rec-r))
    (expect-eq !>(&) !>(?=([~ %ok %late] result.rec-l)))
    (expect-eq !>(|) !>((~(has by pending.st.wres) rid-b)))
  ==
::  a request that never answers is evicted from pending after max-age
::
++  test-sweep-pending
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v1)
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (track:(mk-eng b st) rid-a ~)
  =^  *  st  (await:(mk-eng b st) rid-a [~bus %remote] ~s15)
  =/  wres
    (on-arvo:(mk-eng b st) (wake-wire:venter [~bus %remote] rid-a) [%behn %wake ~] %pending)
  ?>  ?=(%done -.wres)
  =/  later=bowl:gall  (mk-bowl ~zod ~zod (add t0 ~h25) 0v2)
  =^  cards  st  (track:(mk-eng later st.wres) rid-b ~)
  ;:  weld
    (expect-eq !>(~) !>(cards))
    (expect-eq !>(|) !>((~(has by pending.st) rid-a)))
  ==
::  a host is asked once whether it answers; when the probe acks we open
::  one standing response sub and mark the host ready once that sub acks
::
++  test-probe
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v1)
  =/  bus=dock  [~bus %remote]
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =/  ask=card:agent:gall
    [%pass (probe-wire:venter bus) %agent bus %watch /~/negotiate/version/venter]
  =/  unknown=?  (answers:(mk-eng b st) bus)
  =^  first  st  (probe:(mk-eng b st) bus)
  =^  again  st  (probe:(mk-eng b st) bus)
  =/  waiting=?  (answers:(mk-eng b st) bus)
  ::  an older host nacks
  =/  no  (on-agent:(mk-eng b st) (probe-wire:venter bus) [%watch-ack `~['no']])
  ?>  ?=(%done -.no)
  =/  refused=?  (answers:(mk-eng b st.no) bus)
  =^  soon  st.no  (probe:(mk-eng b st.no) bus)
  =/  later=bowl:gall  (mk-bowl ~zod ~zod (add t0 ~d1) 0v2)
  =^  retry  st.no  (probe:(mk-eng later st.no) bus)
  ::  probe ack leaves the probe wire and opens the standing response sub
  =/  probed  (on-agent:(mk-eng later st.no) (probe-wire:venter bus) [%watch-ack ~])
  ?>  ?=(%done -.probed)
  =/  leave=card:agent:gall
    [%pass (probe-wire:venter bus) %agent bus %leave ~]
  =/  open=card:agent:gall
    [%pass (sub-wire:venter bus) %agent bus %watch (host-path:venter ~zod)]
  ::  still not ready until the standing sub itself acks
  =/  pre-sub=?  (answers:(mk-eng later st.probed) bus)
  =/  yes  (on-agent:(mk-eng later st.probed) (sub-wire:venter bus) [%watch-ack ~])
  ?>  ?=(%done -.yes)
  =^  known  st.yes  (probe:(mk-eng later st.yes) bus)
  ::  same-ship agents skip negotiate probe and watch /v1/responses directly
  =/  local=dock  [~zod %remote]
  =/  local-pre=?  (answers:(mk-eng b st) local)
  =^  local-cards  st  (probe:(mk-eng b st) local)
  =/  local-open=card:agent:gall
    [%pass (sub-wire:venter local) %agent local %watch (host-path:venter ~zod)]
  =/  local-yes  (on-agent:(mk-eng b st) (sub-wire:venter local) [%watch-ack ~])
  ?>  ?=(%done -.local-yes)
  ;:  weld
    (expect-eq !>(|) !>(unknown))
    (expect-eq !>(`(list card:agent:gall)`~[ask]) !>(first))
    (expect-eq !>(~) !>(again))
    (expect-eq !>(|) !>(waiting))
    (expect-eq !>(|) !>(refused))
    (expect-eq !>(~) !>(soon))
    (expect-eq !>(`(list card:agent:gall)`~[ask]) !>(retry))
    (expect-eq !>(`(list card:agent:gall)`~[leave open]) !>(cards.probed))
    (expect-eq !>(|) !>(pre-sub))
    (expect-eq !>(&) !>((answers:(mk-eng later st.yes) bus)))
    (expect-eq !>(~) !>(known))
    (expect-eq !>(|) !>(local-pre))
    (expect-eq !>(`(list card:agent:gall)`~[local-open]) !>(local-cards))
    (expect-eq !>(&) !>((answers:(mk-eng b st.local-yes) local)))
  ==
::  eyre's watch for the response must be accepted locally and rejected from
::  foreign ships so remote peers cannot eavesdrop on held-open responses
::
++  test-http-response-watch
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v1)
  =/  res  (on-watch:(mk-eng b *(state:venter bod-val)) /http-response/'eyre-1')
  ?>  ?=(%done -.res)
  =/  bf=bowl:gall  (mk-bowl ~zod ~bus t0 0v1)
  =/  foreign=(each * tang)
    (mule |.((on-watch:(mk-eng bf *(state:venter bod-val)) /http-response/'eyre-1')))
  ;:  weld
    (expect-eq !>(~) !>(cards.res))
    (expect-eq !>(%|) !>(-.foreign))
  ==
::  a foreign ship poking a request it built itself is rejected before dispatch
::
++  test-http-foreign-src-rejected
  =/  b=bowl:gall  (mk-bowl ~zod ~bus t0 0v1)
  =/  req-body=@t
    (en:json:html (frond:enjs:format 'action' (frond:enjs:format 'msg' s+'hi')))
  =/  got=(each * tang)
    %-  mule  |.
    %.  ['e1' (mk-req & %'POST' '/test/~/v1' `req-body) mount authenticated:venter dejs-act]
    (handle-http:(mk-eng b *(state:venter bod-val)) act-val)
  (expect-eq !>(%|) !>(-.got))
::
++  test-host-isolation-and-late-watch
  =/  b-bus=bowl:gall  (mk-bowl ~zod ~bus t0 0v1)
  =/  b-dev=bowl:gall  (mk-bowl ~zod ~dev t0 0v2)
  ::  same request-id from two different ships does not collide
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (host-settle:(mk-eng b-bus st) ~bus rid-a [%ok 'for-bus'])
  =^  *  st  (host-settle:(mk-eng b-dev st) ~dev rid-a [%ok 'for-dev'])
  ::  standing watch from ~bus replays only ~bus's cached answer without kicking
  =/  w-bus  (on-watch:(mk-eng b-bus st) (host-path:venter ~bus))
  ?>  ?=(%done -.w-bus)
  ::  standing watch from a ship with no cached answers emits nothing
  =/  b-nec=bowl:gall  (mk-bowl ~zod ~nec t0 0v3)
  =/  w-miss  (on-watch:(mk-eng b-nec st) (host-path:venter ~nec))
  ?>  ?=(%done -.w-miss)
  ;:  weld
    (expect-eq !>(1) !>((lent cards.w-bus)))
    (expect-eq !>(~) !>(cards.w-miss))
    (expect-eq !>(|) !>((~(has by hosted.st.w-miss) [~nec rid-b])))
  ==
::  sweeps tolerate now stepping backward without subtracting underflow
::
++  test-sweep-handles-backward-clock
  =/  b-later=bowl:gall  (mk-bowl ~zod ~zod (add t0 ~m10) 0v1)
  =/  b-early=bowl:gall  (mk-bowl ~zod ~zod t0 0v2)
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (track:(mk-eng b-later st) rid-a ~)
  =^  *  st  (await:(mk-eng b-later st) rid-a [~bus %remote] ~s15)
  =^  *  st  (settle:(mk-eng b-later st) rid-a [%ok 'ok'])
  =^  *  st  (host-settle:(mk-eng b-later st) ~bus rid-a [%ok 'ok'])
  =^  *  st  (track:(mk-eng b-early st) rid-b ~)
  =/  hres  (host-track:(mk-eng b-early st) ~bus rid-b)
  ?>  ?=(%run -.hres)
  ;:  weld
    (expect-eq !>(&) !>((~(has by requests.st.hres) rid-a)))
    (expect-eq !>(&) !>((~(has by hosted.st.hres) [~bus rid-a])))
  ==
::  host-track deduplicates retries while in-flight and replays cached answers
::
++  test-host-track-deduplicates-retries
  =/  b=bowl:gall  (mk-bowl ~zod ~bus t0 0v1)
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =/  h1  (host-track:(mk-eng b st) ~bus rid-a)
  ?>  ?=(%run -.h1)
  =/  h2  (host-track:(mk-eng b st.h1) ~bus rid-a)
  ?>  ?=(%done -.h2)
  =^  *  st  (host-settle:(mk-eng b st.h2) ~bus rid-a [%ok 'done'])
  =/  h3  (host-track:(mk-eng b st) ~bus rid-a)
  ?>  ?=(%done -.h3)
  ;:  weld
    (expect-eq !>(~) !>(cards.h2))
    (expect-eq !>(1) !>((lent cards.h3)))
  ==
--
