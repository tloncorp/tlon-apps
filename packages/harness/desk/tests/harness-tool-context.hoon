/-  h=harness, c=harness-corpus
/+  *test, hl=harness, hp=harness-provider, hs=harness-session, tc=harness-tool-context,
    corpus=harness-corpus, cj=harness-corpus-json, w=harness-provider-wire
|%
++  large
  ^-  @t
  (rap 3 ~[(rap 3 (reap 11.999 'x')) '€' (rap 3 (reap 8.000 'z')) 'tail'])
++  history
  ^-  (list event:h)
  :~  [%tool-completed 'a' 'call_mcp_tool' large]
      [%llm-completed 2 %tool-calls [500 10] [%assistant '' ~[['a' 'call_mcp_tool' '{}']]]]
      [%llm-routed 2 *config:h]
      [%llm-requested 2 %turn]
      [%input-admitted [%user 'Question']]
  ==
++  test-preview-keeps-utf8-address-and-original
  =/  v  (resolve-view:hs (play:hl history) *config:h)
  =/  result  (snag 2 (project:tc v))
  ?>  ?=(%tool -.result)
  =/  db  (capture:corpus *state:c 'thread' history)
  =.  db
    |-  ^-  state:c
        ?~  queued.db  db
        $(db (work:corpus db 32 65.536))
  =/  part  (read:cj db (silt ~[0v1]) 0v1 5 12.000)
  ?>  ?=(%& -.part)
  =/  suffix  (str:w p.part 'body')
  %-  expect
  !>  ?&  =((end [3 11.999] large) (end [3 11.999] body.result))
          =(10 (cut 3 [11.999 1] body.result))
          ?=(^ (find (trip 'eventCount="5"') (trip (rsh [3 11.999] body.result))))
          =('tail' (rsh [3 (sub (met 3 suffix) 4)] suffix))
          =(items.v (project:tc v(url.config 'connected://laptop')))
          =(items.v (project:tc v(tools.config ~[%limited])))
          =(items.v (project:tc v(tools.config ~[%review %corpus])))
      ==
++  test-preview-recovery-before-indexing-is-local-and-tool-only
  =/  db  (capture:corpus *state:c 'thread' history)
  =/  allowed  (silt `(list @uv)`~[0v1])
  =/  first  (read-point:cj db allowed 0v1 5 0 `0v1)
  =/  rest  (read-point:cj db allowed 0v1 5 12.000 `0v1)
  ?>  &(?=(%& -.first) ?=(%& -.rest))
  =/  original  (cat 3 'call_mcp_tool (a): ' large)
  %-  expect
  !>  ?&  =(12.000 (num:w p.first 'nextOffset'))
          =(original (cat 3 (str:w p.first 'body') (str:w p.rest 'body')))
          ?=([%| *] (read-point:cj db ~ 0v1 5 0 `0v1))
          ?=([%| *] (read-point:cj db allowed 0v1 5 0 `0v2))
          ?=([%| *] (read-point:cj db allowed 0v1 1 0 `0v1))
          ?=([%| *] (read:cj db allowed 0v1 5 0))
      ==
++  test-provider-reserves-projected-growth
  ::  The event address grows a digit between the request and its result.
  =/  log=(list event:h)  (weld history (reap 5 `event:h`[%prompt-pinned |]))
  =/  v  (resolve-view:hs (play:hl log) *config:h)
  =/  empty  (encoded-bytes:hp v(items ~, summary ~) %turn ~ ~ %none)
  =/  added  v(items (slag 1 items.v), positions ~[9 10])
  =/  growth  (sub (encoded-bytes:hp added %turn ~ ~ %none) empty)
  %-  expect
  !>  ?&  (lth growth 14.000)
          =((add 500 growth) (est-tokens:hp v ~ log ~ %none))
          (gth (encoded-bytes:hp v %compaction ~ ~ %none) (met 3 large))
      ==
::  Hold previews and the workload fixed. Only the stale batch changes.
++  test-pruned-bytes-count-the-difference-from-preview-only
  =/  v  *view:h
  =/  body  (rap 3 (reap 20.000 'x'))
  =.  items.v
    :~  [%user 'old']
        [%assistant '' ~[['a' 'http_fetch' '{}'] ['b' 'http_fetch' '{}'] ['c' 'http_fetch' '{}']]]
        [%tool 'a' 'http_fetch' body]
        [%tool 'b' 'http_fetch' body]
        [%tool 'c' 'http_fetch' body]
        [%assistant 'old result' ~]
        [%user 'previous']  [%assistant 'previous result' ~]
        [%user 'active']
    ==
  =.  positions.v  ~[1 2 3 4 5 6 7 8 9]
  =/  before  v(items (scag 7 items.v), positions (scag 7 positions.v))
  =/  control  (weld (project:tc before) (slag 7 items.v))
  =/  bytes  (encoded-bytes:hp v(items control, positions ~) %turn ~ ~ %none)
  =/  actual  (encoded-bytes:hp v %turn ~ ~ %none)
  ;:  weld
      (expect-eq !>(0) !>((pruned-bytes:tc before)))
      (expect-eq !>(36.000) !>((pruned-bytes:tc v)))
      (expect-eq !>(36.000) !>((sub bytes actual)))
      (expect-eq !>(0) !>((pruned-bytes:tc v(tools.config ~[%limited]))))
  ==
++  test-stale-batches-protect-active-work-and-stable-prefix
  =/  v  *view:h
  =/  body  (rap 3 (reap 12.000 'x'))
  =/  args  '{"server":"kernel-browser","name":"kernel_playwright_execute"}'
  =.  items.v
    :~  [%user 'old']
        :+  %assistant  ''
        ~[['a' 'call_mcp_tool' args] ['b' 'http_fetch' '{}'] ['c' 'http_fetch' '{}']]
        [%tool 'a' 'call_mcp_tool' body]
        [%tool 'b' 'http_fetch' body]  [%tool 'c' 'http_fetch' body]
        [%assistant 'old result' ~]
        [%user 'previous']  [%tool 'd' 'http_fetch' body]  [%assistant 'previous result' ~]
        [%user 'active']  [%tool 'e' 'http_fetch' body]
    ==
  =.  positions.v  ~[1 2 3 4 5 6 7 8 9 10 11]
  =/  first  (project:tc v)
  =/  browser  (snag 2 first)
  ?>  ?=(%tool -.browser)
  =/  more  (weld items.v `(list item:h)`~[[%assistant 'done' ~] [%user 'next']])
  =/  pos  (weld positions.v `(list @ud)`~[12 13])
  =/  later  (project:tc v(items more, positions pos))
  %-  expect
  !>  ?&  =(items.v (project:tc v(positions ~)))
          =(~ (stale:tc (scag 7 items.v) (scag 7 positions.v)))
          =((silt ~[3 4 5]) (stale:tc items.v positions.v))
          =('a' call-id.browser)
          (lth (met 3 body.browser) 128)
          =((slag 5 items.v) (slag 5 first))
          =(first (scag 11 later))
      ==
--
