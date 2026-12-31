/-  l=logs
/+  *test-agent, logs
/=  agent  /app/logs
|%
++  dap  %logs
++  test-log-fail
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(sap /gall/test)))
  ;<  =bowl:gall  bind:m  get-bowl
  =/  fail=log-event:l
    [%fail %error ~[leaf+"test fail"] ~[leaf+"test stacktrace"]]
  ;<  caz=(list card)  bind:m
    (do-poke log-action-1+!>(`a-log:l`[%log fail ~]))
  =/  =log-item:l
    [now.bowl fail]
  =/  fpr  (need (fingerprint:logs /gall/test fail))
  =/  =log-data:l
    :~  'fingerprint'^s+fp.fpr
        'fingerprint_exact'^s+exact.fpr
        'signature'^s+sig.fpr
        'commit'^s+'development'
    ==
  =/  fard=(fyrd:khan cage)
    [q.byk.bowl %posthog noun+!>(`[`path`/gall/test log-item log-data])]
  ::  expect log submission -posthog
  ::
  ?>  ?=([[%pass *] ~] caz)
  =/  card=card:agent:gall  i.caz
  ?>  ?=([%pass [%send %posthog ~] %arvo %k %fard *] card)
  ::  compare fard args value
  ::
  ;<  ~  bind:m
    %+  ex-equal
      !>(q.q.args.fard)
      !>(q.q.args.p.q.card)
  ::  compare fard type
  ::
  %+  ex-equal
    !>((~(nest ut p.q.args.fard) | p.q.args.p.q.card))
  !>(&)
++  test-span-uses-configured-collector
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(sap /gall/test)))
  ;<  =bowl:gall  bind:m  get-bowl
  =/  report=span:v1:l  [0x1 0x2 `0x3 'test.operation' now.bowl now.bowl ~]
  =/  poke  log-span-1+!>(report)
  ;<  before=(list card)  bind:m  (do-poke poke)
  ;<  ~  bind:m  (ex-equal !>(before) !>(~))
  =/  url  'http://collector/v1/logs'
  ;<  *  bind:m  (do-poke log-action-1+!>(`a-log:l`[%set-otel `url]))
  ;<  cards=(list card)  bind:m  (do-poke poke)
  ?>  ?=([[%pass [%send %otel ~] %arvo %k %fard *] ~] cards)
  =/  [* name=@ args=cage]  p.q.i.cards
  ;<  ~  bind:m  (ex-equal !>(name) !>(%send-span))
  =/  decoded  (need !<((unit [@t path span:v1:l]) q.args))
  ;<  ~  bind:m  (ex-equal !>(decoded) !>([url `path`/gall/test report]))
  ;<  *  bind:m  (do-poke log-action-1+!>(`a-log:l`[%set-volume ~]))
  ;<  muted=(list card)  bind:m  (do-poke poke)
  (ex-equal !>(muted) !>(~))
++  test-span-log-goes-only-to-the-collector
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(sap /gall/harness)))
  ;<  =bowl:gall  bind:m  get-bowl
  =/  data=log-data:l
    :~  ['otel_log_event' %s 'harness.tool.error']
        ['error_message' %s 'PRIVATE']
        ['error_fingerprint' %s 'fingerprint']
    ==
  =/  report=span:v1:l  [0x1 0x2 `0x3 'harness.tool.execution' now.bowl now.bowl data]
  =/  poke  log-span-1+!>(report)
  ;<  before=(list card)  bind:m  (do-poke poke)
  ;<  ~  bind:m  (ex-equal !>(before) !>(~))
  =/  url  'http://collector/v1/logs'
  ;<  *  bind:m  (do-poke log-action-1+!>(`a-log:l`[%set-otel `url]))
  ;<  cards=(list card)  bind:m  (do-poke poke)
  ?>  ?=([[%pass [%send %otel ~] %arvo %k %fard *] [%pass [%send %otel ~] %arvo %k %fard *] ~] cards)
  =/  [* first=@ *]  p.q.i.cards
  =/  [* second=@ args=cage]  p.q.i.t.cards
  ;<  ~  bind:m  (ex-equal !>([first second]) !>([%send-span %send-otel]))
  =/  actual  (need !<((unit [@t path log-item:l log-data:l]) q.args))
  =/  item=log-item:l  [now.bowl %tell %info ~[leaf+"harness.tool.error 0v2"]]
  =/  fields=log-data:l
    :*  ['commit' %s 'development']
        ['trace_id' %s '00000000000000000000000000000001']
        ['span_id' %s '0000000000000002']
        data
    ==
  ;<  ~  bind:m  (ex-equal !>(actual) !>([url `path`/gall/harness item fields]))
  ;<  *  bind:m  (do-poke log-action-1+!>(`a-log:l`[%set-volume `%warn]))
  ;<  quiet=(list card)  bind:m  (do-poke poke)
  (ex-equal !>(1) !>((lent quiet)))
--
