/-  h=harness
/+  *test, hl=harness, hp=harness-provider, hs=harness-session,
    ctx=harness-context, cmd=harness-command, failure=harness-failure
|%
::  A replayed view as a request sees it; the logs here record complete
::  configurations, so no defaults are filled in.
++  replay
  |=  log=(list event:h)
  ^-  view:h
  (resolve-view:hs (play:hl log) *config:h)
++  config
  ^-  config:h
  =/  cfg  *config:h
  cfg(url 'https://example.test/v1/chat/completions', model 'fixture', max-context 872.000)
++  history
  ^-  (list event:h)
  :~  [%tool-completed 'call' 'http_fetch' 'new evidence']
      [%llm-completed 2 %tool-calls [900.146 367] [%assistant '' ~[['call' 'http_fetch' '{}']]]]
      [%llm-routed 2 config]
      [%llm-requested 2 %turn]
      [%input-admitted [%user 'Read the evidence']]
      [%config-replaced (pin:hl config)]
  ==
++  test-reported-usage-triggers-compaction-despite-small-byte-estimate
  =/  v  (replay history)
  =/  inspected  (inspect:hs [history 3] ~ *config:h |=(c=config:h max-context.c))
  %-  expect
  !>  ?&  (lth (estimate:hp v %turn ~ ~ %none) (input-budget:ctx max-context.config.v))
          (gte (est-tokens:hp v ~ history ~ %none) 900.146)
          ?=([~ %compact ~] (next:hs v ~ history ~ %none))
          ?=([~ %compact ~] next.inspected)
      ==
++  test-working-window-compacts-before-the-provider-ceiling
  =/  log=(list event:h)
    :~  [%input-admitted [%user 'Continue']]
        [%llm-completed 2 %stop [250.000 20] [%assistant 'Done' ~]]
        [%llm-routed 2 config]
        [%llm-requested 2 %turn]
        [%input-admitted [%user 'Start']]
        [%config-replaced (pin:hl config)]
    ==
  =/  v  (replay log)
  %-  expect
  !>  ?&  =(240.704 (input-budget:ctx 272.000))
          ?=([~ %compact ~] (next-within:hs v ~ log ~ %none 272.000))
          ?=([~ %turn ~] (next-within:hs v ~ log ~ %none 872.000))
      ==
++  test-fresh-input-can-exceed-the-target-within-the-provider-budget
  =/  log=(list event:h)
    ~[[%input-admitted [%user 'Hello']] [%config-replaced (pin:hl config)]]
  =/  v  (replay log)
  %-  expect
  !>  ?&  ?=([~ %turn ~] (next-within:hs v ~ log ~ %none 1))
          ?=([~ %compact ~] (next-within:hs v(max-context.config 1) ~ log ~ %none 1))
      ==
++  test-measurement-matches-the-request-boundary
  (expect-eq !>(`[at=3 usage=`usage:h`[900.146 367]]) !>((reported-usage:hp history config)))
++  test-growth-reserves-new-items-and-current-request-overhead
  =/  v  (replay history)
  =/  overhead  (encoded-bytes:hp v(items ~, summary ~) %turn ~ ~ %none)
  =/  encoded  (encoded-bytes:hp v(items (slag 1 items.v), summary ~) %turn ~ ~ %none)
  %+  expect-eq
    !>((add 900.146 (max 367 (sub encoded overhead))))
  !>((est-tokens:hp v ~ history ~ %none))
++  test-parallel-tool-growth-can-cross-budget-before-next-response
  =/  body  (rap 3 (reap 10.000 'x'))
  =/  log
    :~  [%tool-completed 'second' 'http_fetch' body]
        [%tool-completed 'first' 'http_fetch' body]
        :*  %llm-completed  2  %tool-calls  [770.000 367]
            [%assistant '' ~[['first' 'http_fetch' '{}'] ['second' 'http_fetch' '{}']]]
        ==
        [%llm-routed 2 config]
        [%llm-requested 2 %turn]
        [%input-admitted [%user 'Read the evidence']]
        [%config-replaced (pin:hl config)]
    ==
  =/  v  (replay log)
  %-  expect
  !>  ?&  (lth 770.000 (input-budget:ctx max-context.config.v))
          (lth (estimate:hp v %turn ~ ~ %none) (input-budget:ctx max-context.config.v))
          (gte (est-tokens:hp v ~ log ~ %none) 790.000)
          ?=([~ %compact ~] (next:hs v ~ log ~ %none))
      ==
++  test-latest-usage-is-not-cumulative-usage
  =/  log=(list event:h)
    :*  [%input-admitted [%user 'Continue']]
        [%llm-completed 3 %stop [100 10] [%assistant 'Done' ~]]
        [%llm-routed 3 config]
        [%llm-requested 3 %turn]
        history
    ==
  =/  v  (replay log)
  %-  expect
  !>  ?&  =(900.246 prompt.total.v)  (lth (est-tokens:hp v ~ log ~ %none) 10.000)
          ?=([~ %turn ~] (next:hs v ~ log ~ %none))
      ==
++  test-model-and-endpoint-changes-do-not-borrow-usage
  =/  v  (replay history)
  =/  model  v(model.config 'different')
  =/  endpoint  v(url.config 'https://other.test/v1/chat/completions')
  %-  expect
  !>  ?&  =(~ (reported-usage:hp history config.model))
          =(~ (reported-usage:hp history config.endpoint))
          =((estimate:hp model %turn ~ ~ %none) (est-tokens:hp model ~ history ~ %none))
          =((estimate:hp endpoint %turn ~ ~ %none) (est-tokens:hp endpoint ~ history ~ %none))
      ==
++  test-checkpoint-usage-does-not-measure-retained-context
  =/  log=(list event:h)
    [[%checkpoint-completed 3 'checkpoint' [800.000 200] ~] history]
  =/  simple=(list event:h)  [[%compaction-completed 3 'checkpoint'] history]
  %-  expect
  !>  ?&  =(~ (reported-usage:hp log config))
          =(~ (reported-usage:hp simple config))
      ==
++  test-missing-usage-uses-encoding-estimate
  =/  log=(list event:h)
    :~  [%input-admitted [%user 'Continue']]
        [%llm-completed 2 %stop [0 0] [%assistant 'Done' ~]]
        [%llm-routed 2 config]
        [%llm-requested 2 %turn]
        [%input-admitted [%user 'Read the evidence']]
        [%config-replaced (pin:hl config)]
    ==
  =/  v  (replay log)
  (expect-eq !>((estimate:hp v %turn ~ ~ %none)) !>((est-tokens:hp v ~ log ~ %none)))
++  test-newer-failed-request-does-not-replace-measured-route
  =/  cfg  config
  =/  log=(list event:h)
    :*  [%llm-failed 3 'provider error']
        [%llm-routed 3 cfg(model 'other')]
        [%llm-requested 3 %turn]
        history
    ==
  (expect-eq !>((reported-usage:hp history config)) !>((reported-usage:hp log config)))
++  test-inflight-input-is-unmeasured-growth
  =/  body  (rap 3 (reap 10.000 'x'))
  =/  =event:h  [%input-admitted [%user body]]
  =/  log  (weld (scag 2 history) [event (slag 2 history)])
  (expect !>((gte (est-tokens:hp (replay log) ~ log ~ %none) (add 900.146 10.000))))
++  test-instructions-and-memory-are-not-counted-twice
  =/  body  (rap 3 (reap 8.000 'x'))
  =/  cfg  config
  =/  with-sys  cfg(system body)
  =/  log-with-sys=(list event:h)
    :~  [%tool-completed 'call' 'http_fetch' 'new evidence']
        [%llm-completed 2 %tool-calls [900.146 367] [%assistant '' ~[['call' 'http_fetch' '{}']]]]
        [%llm-routed 2 with-sys]
        [%llm-requested 2 %turn]
        [%input-admitted [%user 'Read the evidence']]
        [%config-replaced (pin:hl with-sys)]
    ==
  =/  v  (replay history)
  =/  changed  (replay log-with-sys)
  =.  memory.changed  (~(put by memory.changed) 'reference' body)
  (expect-eq !>((est-tokens:hp v ~ history ~ %none)) !>((est-tokens:hp changed ~ log-with-sys ~ %none)))
++  test-context-report-labels-reported-usage
  =/  report  (context-report:cmd (replay history) ~ history)
  (expect !>((contains:failure report 'reported usage plus unmeasured context reserve')))
::  With no reported usage, a hand's reference is encoded and counted as
::  memory of the same size is: one large enough tips the request into
::  compaction.
::
++  test-an-unmeasured-reference-counts-as-memory-does
  =/  open=(list event:h)  ~[[%input-admitted [%user 'Hello']] [%config-replaced (pin:hl config)]]
  ::  A window with room for the request and half the reference.
  =/  room  (add (est-tokens:hp (replay open) ~ open ~ %none) 1.000)
  =/  small  config
  =.  max-context.small
    =/  w=@ud  1.024
    |-  ^-  @ud
    ?:  (gte (input-budget:ctx w) room)  w
    $(w (add w 16))
  =/  log=(list event:h)
    :~  [%input-admitted [%user 'Hello']]
        [%config-replaced (pin:hl small)]
    ==
  =/  v  (replay log)
  =/  body  (rap 3 (reap 8.000 'x'))
  =/  remembered  v(memory (my ~[['reference' body]]))
  ;:  weld
      (expect-eq !>(`(unit step:h)`[~ %turn ~]) !>((next:hs v ~ log ~ %none)))
      (expect-eq !>(`(unit step:h)`[~ %compact ~]) !>((next:hs v ~ log `body %none)))
      (expect-eq !>(`(unit step:h)`[~ %compact ~]) !>((next:hs remembered ~ log ~ %none)))
      (expect !>((gte (est-tokens:hp v ~ log `body %none) (add (est-tokens:hp v ~ log ~ %none) 2.000))))
  ==
::  Reported usage already includes the reference the measured request
::  carried, so a changed one is covered by the margin, as memory is.
::
++  test-a-measured-reference-is-not-counted-twice
  =/  v  (replay history)
  =/  body  (rap 3 (reap 8.000 'x'))
  (expect-eq !>((est-tokens:hp v ~ history ~ %none)) !>((est-tokens:hp v ~ history `body %none)))
::  A turn before /new measured context the requests after it do not carry,
::  so the estimate after the reset uses no usage from before it.
::
++  test-the-estimate-after-a-context-reset-uses-no-usage-from-before-it
  =/  settled=(list event:h)
    :*  [%llm-completed 2 %stop [900.146 367] [%assistant 'Read.' ~]]
        (slag 2 history)
    ==
  =/  new=(list event:h)
    :~  [%command-completed 0v2 'new' 'New session started.']
        [%input-received [0v2 [%acp 'owner'] ~ ~ ~2026.10.2 [%user '/new']]]
    ==
  =/  log=(list event:h)  (weld new `(list event:h)`[[%context-reset ~] settled])
  =/  v  (replay log)
  ;:  weld
      (expect !>(?=(^ (reported-usage:hp (weld new settled) config))))
      (expect-eq !>(~) !>((reported-usage:hp log config)))
      (expect !>((lth (est-tokens:hp v ~ log ~ %none) 10.000)))
  ==
--
