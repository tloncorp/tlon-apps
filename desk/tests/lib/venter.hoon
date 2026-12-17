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
          ~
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
  =/  r-pass
    %.  ['e5' (mk-req & %'GET' '/other/path' ~) mount authenticated:venter dejs-act]
    (handle-http:eng act-val)
  ?>  ?=(%done -.r-unauth)
  ?>  ?=(%done -.r-badjson)
  ?>  ?=(%done -.r-badact)
  ?>  ?=(%done -.r-method)
  ;:  weld
    (expect-eq !>(`401) !>((http-code cards.r-unauth)))
    (expect-eq !>(`400) !>((http-code cards.r-badjson)))
    (expect-eq !>(`400) !>((http-code cards.r-badact)))
    (expect-eq !>(`405) !>((http-code cards.r-method)))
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
++  test-forward-poke-ack-and-fact-lifecycle
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v1)
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (track:(mk-eng b st) rid-a `'e1')
  =^  fcards  st
    (forward:(mk-eng b st) rid-a [~bus %remote] [%noun !>(%cmd)] /v1/request/~zod/0v1 ~m2)
  =/  ack-res
    (on-agent:(mk-eng b st) (poke-wire:venter [~bus %remote] rid-a) [%poke-ack ~])
  ?>  ?=(%done -.ack-res)
  =/  rec=(incoming:venter bod-val)  (~(got by requests.st.ack-res) rid-a)
  =/  fact-res
    (on-agent:(mk-eng b st.ack-res) (watch-wire:venter [~bus %remote] rid-a) [%fact %noun !>(%ans)])
  ?>  ?=(%fact -.fact-res)
  ;:  weld
    (expect-eq !>(3) !>((lent fcards)))
    (expect-eq !>(%acked) !>(poke-status.rec))
    (expect-eq !>(rid-a) !>(id.fact-res))
    (expect-eq !>(|) !>((~(has by pending.st.fact-res) rid-a)))
  ==
::
++  test-forward-kick-and-timeout-modes
  =/  b=bowl:gall  (mk-bowl ~zod ~zod t0 0v1)
  ::  %kick while pending abandons with error
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (track:(mk-eng b st) rid-a `'e1')
  =^  *  st
    (forward:(mk-eng b st) rid-a [~bus %remote] [%noun !>(%cmd)] /p ~m2)
  =/  kres
    (on-agent:(mk-eng b st) (watch-wire:venter [~bus %remote] rid-a) [%kick ~])
  ?>  ?=(%done -.kres)
  =/  rec-k=(incoming:venter bod-val)  (~(got by requests.st.kres) rid-a)
  ::  %pending timeout answers HTTP with %pending and keeps pending live
  =/  stp=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  stp  (track:(mk-eng b stp) rid-b `'e2')
  =^  *  stp
    (forward:(mk-eng b stp) rid-b [~bus %remote] [%noun !>(%cmd)] /p ~m2)
  =/  wres
    (on-arvo:(mk-eng b stp) (wake-wire:venter [~bus %remote] rid-b) [%behn %wake ~] %pending)
  ?>  ?=(%done -.wres)
  =/  rec-p=(incoming:venter bod-val)  (~(got by requests.st.wres) rid-b)
  ;:  weld
    (expect-eq !>(|) !>((~(has by pending.st.kres) rid-a)))
    (expect-eq !>(~) !>(http-id.rec-k))
    (expect-eq !>(&) !>(?=([~ %error %unknown *] result.rec-k)))
    (expect-eq !>(&) !>((~(has by pending.st.wres) rid-b)))
    (expect-eq !>(~) !>(http-id.rec-p))
    (expect-eq !>(&) !>(?=([~ %pending %sending] result.rec-p)))
  ==
::
++  test-host-isolation-and-late-watch
  =/  b-bus=bowl:gall  (mk-bowl ~zod ~bus t0 0v1)
  =/  b-dev=bowl:gall  (mk-bowl ~zod ~dev t0 0v2)
  ::  same request-id from two different ships does not collide
  =/  st=(state:venter bod-val)  *(state:venter bod-val)
  =^  *  st  (host-settle:(mk-eng b-bus st) ~bus rid-a [%ok 'for-bus'])
  =^  *  st  (host-settle:(mk-eng b-dev st) ~dev rid-a [%ok 'for-dev'])
  ::  late watch from ~bus gets cached answer + kick immediately
  =/  w-bus  (on-watch:(mk-eng b-bus st) (host-path:venter ~bus rid-a))
  ?>  ?=(%done -.w-bus)
  ::  watch for unknown id does not invent a hosted entry
  =/  w-miss  (on-watch:(mk-eng b-bus st) (host-path:venter ~bus rid-b))
  ?>  ?=(%done -.w-miss)
  ;:  weld
    (expect-eq !>(2) !>((lent cards.w-bus)))
    (expect-eq !>(~) !>(cards.w-miss))
    (expect-eq !>(|) !>((~(has by hosted.st.w-miss) [~bus rid-b])))
  ==
--
