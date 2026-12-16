/-  h=harness
/+  *test, hl=harness, hs=harness-session, hp=harness-provider, hj=harness-json,
    ctx=harness-context, lcm=harness-lcm
/=  guards  /tests/harness-failure
|%
::  A replayed view as a request sees it; the logs here record complete
::  configurations, so no defaults are filled in.
++  replay
  |=  log=(list event:h)
  ^-  view:h
  (resolve-view:hs (play:hl log) *config:h)
++  test-outcome-waits-for-effects
  =/  v=stored-view:h  *stored-view:h
  =/  pending  (outcome:hl v(pending `[0 %turn]))
  =/  tools  (outcome:hl v(wait (silt ~['call'])))
  (expect !>(&(=(~ pending) =(~ tools))))
++  test-outcome-requires-a-final-answer
  =/  v=stored-view:h  *stored-view:h
  =/  expected=(unit outcome:h)  `[%failure 'Session ended without a response']
  (expect-eq !>(expected) !>((outcome:hl v)))
++  test-outcome-preserves-empty-reply
  =/  v=stored-view:h  *stored-view:h
  =/  expected=(unit outcome:h)  `[%reply '']
  (expect-eq !>(expected) !>((outcome:hl v(items ~[[%assistant '' ~]]))))
++  test-outcome-does-not-call-tool-requests-replies
  =/  v=stored-view:h  *stored-view:h
  =/  result  (outcome:hl v(items ~[[%assistant 'working' ~[['call' 'http_fetch' '{}']]]]))
  (expect !>(?=([~ %failure *] result)))
++  test-outcome-cancellation-survives-config-edit
  =/  v  (play:hl [[%config-replaced *session-config:h] interrupted-tools])
  =/  expected=(unit outcome:h)  `[%cancelled 'cancelled by client']
  (expect-eq !>(expected) !>((outcome:hl v)))
++  test-outcome-error-is-terminal
  =/  v=stored-view:h  *stored-view:h
  =/  expected=(unit outcome:h)  `[%failure 'provider failed']
  (expect-eq !>(expected) !>((outcome:hl v(err `'provider failed'))))
++  test-a-reply-says-nothing-only-when-blank-or-the-no-reply-token
  ;:  weld
      (expect !>((silent-reply:hl '')))
      (expect !>((silent-reply:hl ' \0a\09 ')))
      (expect !>((silent-reply:hl 'NO_REPLY')))
      (expect !>((silent-reply:hl '  no_reply\0a')))
      (expect !>((silent-reply:hl '`NO_REPLY`.')))
      (expect !>((silent-reply:hl '**No_Reply**')))
      (expect !>((silent-reply:hl 'NO_REPLY\0aNO_REPLY')))
      (expect !>(!(silent-reply:hl '...')))
      (expect !>(!(silent-reply:hl 'Sure. NO_REPLY')))
      (expect !>(!(silent-reply:hl 'NO_REPLY: today is not a payday')))
      (expect !>(!(silent-reply:hl 'NO_REPLYING')))
      (expect !>(!(silent-reply:hl '(empty - today is not a payday)')))
  ==
::  A turn's log, newest event first: answered with .body and stop reason
::  .stop, or failed with .reason.
::
++  answered
  |=  [stop=stop-reason:h body=@t]
  ^-  (list event:h)
  :~  [%llm-completed 0 stop [0 0] [%assistant body ~]]
      [%llm-requested 0 %turn]
      [%input-admitted [%user 'Is today a payday?']]
  ==
++  unanswered
  |=  reason=@t
  ^-  (list event:h)
  :~  [%llm-failed 0 reason]
      [%llm-requested 0 %turn]
      [%input-admitted [%user 'Is today a payday?']]
  ==
++  test-a-quiet-turn-that-says-nothing-is-silent
  =/  silent=(unit outcome:h)  `[%silent silence:hl]
  ;:  weld
      (expect-eq !>(silent) !>((outcome-for:hl & (answered %stop 'NO_REPLY'))))
      (expect-eq !>(silent) !>((outcome-for:hl & (answered %stop ''))))
      (expect-eq !>(silent) !>((outcome-for:hl & (unanswered empty-answer:hl))))
  ==
++  test-a-quiet-turn-with-something-to-say-or-a-real-failure-is-not-silent
  =/  reply=(unit outcome:h)  `[%reply 'Payday is today.']
  =/  failed=(unit outcome:h)  `[%failure 'provider stream ended before completion']
  ;:  weld
      (expect-eq !>(reply) !>((outcome-for:hl & (answered %stop 'Payday is today.'))))
      %+  expect-eq  !>(failed)
      !>((outcome-for:hl & (unanswered 'provider stream ended before completion')))
  ==
::  No text at an output limit, or after a provider error, is not a choice
::  to stay quiet.
::
++  test-a-quiet-turn-cut-off-before-any-text-is-not-silent
  =/  blank=(unit outcome:h)  `[%reply '']
  ;:  weld
      (expect-eq !>(blank) !>((outcome-for:hl & (answered %length ''))))
      (expect-eq !>(blank) !>((outcome-for:hl & (answered %error ''))))
  ==
++  test-no-reply-on-a-turn-that-may-not-stay-quiet-is-not-silenced
  =/  reply=(unit outcome:h)  `[%reply 'NO_REPLY']
  =/  failed=(unit outcome:h)  `[%failure empty-answer:hl]
  ;:  weld
      (expect-eq !>(reply) !>((outcome-for:hl | (answered %stop 'NO_REPLY'))))
      (expect-eq !>(failed) !>((outcome-for:hl | (unanswered empty-answer:hl))))
  ==
++  history
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~  [%config-replaced *session-config:h]
      [%input-admitted [%user 'one']]
      [%llm-completed 0 %stop [10 2] [%assistant 'first' ~]]
      [%input-admitted [%user 'two']]
      [%llm-completed 1 %stop [20 3] [%assistant 'second' ~]]
      [%input-admitted [%user 'three']]
      [%llm-completed 2 %stop [30 4] [%assistant 'third' ~]]
      [%input-admitted [%user 'four']]
      [%compaction-completed 3 'summary']
  ==
++  test-transcript-survives-compaction
  =/  context  items:(replay history)
  =/  transcript  (transcript-items:hl history)
  (expect !>(&(=(7 (lent transcript)) (lth (lent context) (lent transcript)))))
++  test-replay-order-and-usage
  =/  view  (replay history)
  =/  before  (replay (slag 1 history))
  =/  expected=(list item:h)
    :~  [%assistant 'first' ~]  [%user 'two']  [%assistant 'second' ~]  [%user 'three']
        [%assistant 'third' ~]  [%user 'four']
    ==
  %-  expect
  !>  ?&  =(expected items.view)  =(items.before (transcript-items:hl (slag 1 history)))
          =([60 9] total.view)  =(`'summary' summary.view)
      ==
++  check-advance
  |=  log=(list event:h)
  ^-  tang
  =/  expected  (play:hl log)
  =/  remaining  (flop log)
  =|  recorded=(list event:h)
  =|  checks=tang
  |-  ^-  tang
      =.  checks
        %+  weld  checks
        (expect-eq !>(expected) !>((advance:hl remaining (play:hl recorded))))
      ?~  remaining  checks
      $(remaining t.remaining, recorded [i.remaining recorded])
++  test-incremental-view-matches-replay-at-every-boundary
  ;:  weld
      (check-advance history)
      (check-advance interrupted-tools)
      %-  check-advance
      [[%input-admitted [%user 'continue']] [%config-replaced *session-config:h] interrupted-tools]
      %-  check-advance
      :~  [%llm-failed 0 'failed']  [%llm-reasoning 0 'provider' 'model' 'opaque']
          [%llm-requested 0 %turn]
      ==
  ==
++  test-stable-event-addresses
  %+  expect-eq
    !>(`(list @ud)`~[2 3 4 5 6 7 8])
  !>((turn (transcript:hl history) |=([at=@ud (unit input-id:h) item:h] at)))
++  test-branch-keeps-prefix
  =/  result  (branch:hs 'parent' [history 4] 3)
  ?>  ?=(%& -.result)
  =/  view  (replay log.p.result)
  %-  expect
  !>  ?&  =(`[from='parent' at=3] origin.view)  =(2 (lent items.view))  =(~ pending.view)
          =(~ (next:hs view ~ ~ ~ %none))
      ==
++  test-branch-rejects-invalid-point
  =/  out-of-range  (branch:hs 'parent' [history 4] 100)
  =/  user-message  (branch:hs 'parent' [history 4] 4)
  (expect !>(&(?=(%| -.out-of-range) ?=(%| -.user-message))))
++  test-branch-rejects-open-tool-exchange
  =/  log=(list event:h)
    ~[[%llm-completed 0 %tool-calls [1 1] [%assistant '' ~[['call' 'list_desk_files' '{}']]]]]
  =/  result  (branch:hs 'parent' [log 1] 1)
  (expect !>(?=(%| -.result)))
++  test-stream-rejects-unfinished-text
  =/  wire=@t  'data: {"choices":[{"delta":{"content":"partial"},"finish_reason":null}]}\0a\0a'
  =/  result  (parse-chat-sse:hp wire)
  (expect !>(?=(%| -.result)))
++  test-stream-joins-fragmented-tools
  =/  wire=@t
    %+  rap  3
    :~
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call","function":{"name":"list_desk_files","arguments":"{"}}]},"finish_reason":null}]}\0a\0a'
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"}"}}]},"finish_reason":"tool_calls"}]}\0a\0a'
    ==
  =/  result  (parse-chat-sse:hp wire)
  ?>  ?=(%& -.result)
  (expect-eq !>(`item:h`[%assistant '' ~[['call' 'list_desk_files' '{}']]]) !>(it.p.result))
++  test-response-format-selection-preserves-stream-errors
  =/  partial  'data: {"choices":[{"delta":{"content":"partial"},"finish_reason":null}]}\0a\0a'
  =/  rejected
    %^  cat
      3
      partial
    'data: {"error":{"code":"rate_limit","message":"Rate limit reached"}}\0a\0a'
  =/  err  (parse-chat-body:hp rejected)
  ?>  ?=(%| -.err)
  =/  plain  (parse-chat-body:hp '{"error":{"code":"rate_limit","message":"Rate limit reached"}}')
  ?>  ?=(%| -.plain)
  ;:  weld
      (expect-eq !>((parse-chat-sse:hp partial)) !>((parse-chat-body:hp partial)))
      (expect-eq !>(p.plain) !>(p.err))
  ==
++  test-response-format-selection-accepts-completed-json-and-streams
  =/  json
    '{"choices":[{"message":{"content":"checked"},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":2}}'
  =/  stream
    'data: {"choices":[{"delta":{"content":"checked"},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":2}}\0a\0a'
  (expect-eq !>((parse-chat-body:hp json)) !>((parse-chat-body:hp stream)))
++  test-incomplete-tool-response-reports-output-exhaustion
  =/  stream
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call","function":{"name":"workspace","arguments":"{"}}]},"finish_reason":"length"}]}\0a\0a'
  =/  result  (parse-chat-body:hp stream)
  ?>  ?=(%| -.result)
  (expect-eq !>('provider response reached its output limit during a tool call') !>(p.result))
++  interrupted-tools
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~  [%config-replaced *session-config:h]
      [%input-admitted [%user 'start']]
      :*  %llm-completed  0  %tool-calls  [1 1]
          :*  %assistant  ''
              :~  ['done' 'http_fetch' '{}']  ['pending' 'http_fetch' '{}']
                  ['undispatched' 'http_fetch' '{}']
              ==
          ==
      ==
      [%tool-requested 'done' 'http_fetch']
      [%tool-requested 'pending' 'http_fetch']
      [%tool-completed 'done' 'http_fetch' 'HTTP 200']
      [%cancelled ~ (silt ~['pending']) 'cancelled by client']
  ==
++  test-cancel-closes-all-unfinished-calls
  =/  v  (replay interrupted-tools)
  =/  results  (skim items.v |=(it=item:h ?=(%tool -.it)))
  %-  expect
  !>  ?&  =(3 (lent results))  =(~ wait.v)  =(~ pending.v)  =(~ (open-calls:hl items.v))
          =(~ (next:hs v ~ interrupted-tools ~ %none))  =(items.v (transcript-items:hl interrupted-tools))
      ==
++  test-cancel-preserves-completed-results
  =/  v  (replay interrupted-tools)
  =/  results  (skim items.v |=(it=item:h ?=(%tool -.it)))
  ?>  ?=(^ results)
  (expect-eq !>(`item:h`[%tool 'done' 'http_fetch' 'HTTP 200']) !>(i.results))
++  test-new-input-after-cancel-does-not-repeat-tools
  =/  cfg=config:h  *config:h
  =.  max-context.cfg  100.000
  =/  log  [[%input-admitted [%user 'new request']] [%config-replaced (pin:hl cfg)] interrupted-tools]
  =/  v  (replay log)
  (expect-eq !>(`(unit step:h)`[~ %turn ~]) !>((next:hs v ~ log ~ %none)))
++  test-config-does-not-retry-provider-failure
  =/  log=(list event:h)
    :~  [%config-replaced *session-config:h]  [%llm-failed 0 'http error 401']
        [%input-admitted [%user 'hello']]
    ==
  =/  v  (replay log)
  (expect !>(&(=(`'http error 401' err.v) =(~ (next:hs v ~ log ~ %none)))))
++  test-recorded-continuation-clears-prior-failure
  =/  log=(list event:h)
    ~[[%llm-requested 1 %turn] [%config-replaced *session-config:h] [%llm-failed 0 'http error 401']]
  (expect-eq !>(`(unit @t)`~) !>(err:(replay log)))
++  test-config-does-not-resume-cancelled-work
  =/  v  (replay [[%config-replaced *session-config:h] interrupted-tools])
  (expect-eq !>(`(unit step:h)`~) !>((next:hs v ~ ~ ~ %none)))
++  test-repeated-cancel-does-not-duplicate-receipts
  =/  log  [[%cancelled ~ ~ 'again'] interrupted-tools]
  (expect-eq !>((transcript-items:hl interrupted-tools)) !>((transcript-items:hl log)))
++  test-cancellation-projection-stays-with-its-exchange
  =/  log=(list event:h)
    :~  [%cancelled ~ ~ 'second interruption']
        [%tool-completed 'done' 'http_fetch' 'new result']
        :*  %llm-completed  1  %tool-calls  [0 0]
            [%assistant '' ~[['done' 'http_fetch' '{}'] ['pending' 'http_fetch' '{}']]]
        ==
        [%input-received [0v7 [%acp 'client'] `~zod ~ ~2026.10.2 [%user 'next']]]
        [%cancelled ~ ~ 'repeated interruption']
        [%config-replaced *session-config:h]
    ==
  =.  log  (weld log interrupted-tools)
  =/  closed
    %+  cancel-results:hl
      ~[[%assistant '' ~[['pending' 'http_fetch' '{}']]]]
    'second interruption'
  ?>  ?=(^ closed)
  =/  expected
    (turn closed |=(it=item:h [13 ~ it]))
  =/  added=(list [@ud (unit input-id:h) item:h])
    :~  [10 `0v7 [%user 'next']]
        [11 ~ [%assistant '' ~[['done' 'http_fetch' '{}'] ['pending' 'http_fetch' '{}']]]]
        [12 ~ [%tool 'done' 'http_fetch' 'new result']]
        [13 ~ i.closed]
    ==
  ;:  weld
      (expect-eq !>(expected) !>((transcript-event:hl 13 log)))
      %+  expect-eq
        !>(`(list [@ud (unit input-id:h) item:h])`~)
      !>((transcript-event:hl 9 (slag 4 log)))
      (expect-eq !>((weld (transcript:hl interrupted-tools) added)) !>((transcript:hl log)))
  ==
++  test-cancelled-tool-addresses-are-unique
  =/  rows  (transcript-json:hj interrupted-tools)
  ?>  ?=(%a -.rows)
  =/  ids
    %+  turn  p.rows
    |=  row=json
    ?>  ?=(%o -.row)
    (~(got by p.row) 'id')
  (expect-eq !>((lent ids)) !>((lent ~(tap in (silt ids)))))
++  test-idle-head-does-not-evaluate-provider-budget
  =/  v  (replay interrupted-tools)
  (expect-eq !>(`(unit step:h)`~) !>((decide:hl v 0 |=(~ !!))))
++  test-final-answer-does-not-resolve-tools-again
  =/  answer=(list item:h)  ~[[%user 'Question'] [%assistant 'Answered' ~]]
  =/  tools=(list tool-grant:h)  ~[%skills]
  =/  lookup  |=(~ tools)
  =/  asking=(list item:h)  ~[[%assistant 'Checking' ~[['id' 'read_skill' '{}']]]]
  =/  follow-up  (snoc answer `item:h`[%user 'One more'])
  =/  v=view:h  *view:h
  ?>  =(~ (decide:hl v(items answer) 0 |=(~ !!)))
  ?>  =(~ (step-tools:hs answer |=(~ !!)))
  ?>  =(tools (step-tools:hs asking lookup))
  ?>  =(tools (step-tools:hs follow-up lookup))
  (expect-eq !>(tools) !>((step-tools:hs ~ lookup)))
++  test-head-accepts-an-independent-budget-policy
  =/  v  (replay (slag 1 history))
  =.  max-context.config.v  100
  =/  small  (decide:hl v 0 |=(~ 0))
  =/  large  (decide:hl v 0 |=(~ 1.000))
  (expect !>(&(?=([~ %turn ~] small) ?=([~ %compact ~] large))))
::  The reducer holds a turn's model settings from its first request to its
::  answer, stop or fork; a failure stops them applying until the next input.
::
++  turn-config
  |=  model=@t
  ^-  config:h
  =/  cfg  *config:h
  cfg(model model, url 'https://example.test/v1')
++  test-a-turn-holds-its-first-requests-settings-until-it-ends
  =/  first  (turn-config 'first')
  =/  started=(list event:h)
    :~  [%llm-routed 1 (turn-config 'fallback')]
        [%llm-requested 1 %turn]
        [%llm-routed 0 first]
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Hi']]
        [%config-replaced *session-config:h]
    ==
  =/  calls=event:h  [%llm-completed 1 %tool-calls [0 0] [%assistant '' ~[['c' 'http_fetch' '{}']]]]
  =/  answered=(list event:h)  [[%llm-completed 2 %stop [0 0] [%assistant 'Done.' ~]] [%llm-requested 2 %turn] calls started]
  =/  stopped=(list event:h)  [[%cancelled ~ ~ 'stop'] calls started]
  =/  forked=(list event:h)  [[%forked 'other' 6 ~ ~] started]
  =/  compacting=(list event:h)
    :~  [%llm-routed 0 first]
        [%compaction-planned 0 *compaction-plan:h]
        [%input-admitted [%user 'Hi']]
    ==
  ;:  weld
      (expect-eq !>(`[zdr.first (model-of:hl first)]) !>(turn:(play:hl started)))
      (expect-eq !>(`[zdr.first (model-of:hl first)]) !>(turn:(play:hl [calls started])))
      (expect-eq !>(~) !>(turn:(play:hl answered)))
      (expect-eq !>(~) !>(turn:(play:hl stopped)))
      (expect-eq !>(~) !>(turn:(play:hl forked)))
      (expect-eq !>(~) !>(turn:(play:hl compacting)))
  ==
++  test-a-failure-ends-the-turns-settings-and-a-retry-mid-turn-does-not
  =/  first  (turn-config 'first')
  =/  started=(list event:h)
    :~  [%llm-routed 0 first]
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Hi']]
        [%config-replaced *session-config:h]
    ==
  =/  failed=(list event:h)  [[%llm-failed 0 'http error 500'] started]
  =/  waiting=(list event:h)
    :*  [%tool-requested 'c' 'http_fetch']
        [%llm-completed 0 %tool-calls [0 0] [%assistant '' ~[['c' 'http_fetch' '{}']]]]
        started
    ==
  =/  defaults  (turn-config 'default')
  ;:  weld
      ::  A failed turn's settings no longer apply; the next input clears them.
      (expect-eq !>('default') !>(model.config:(resolve-view:hs (play:hl failed) defaults)))
      (expect-eq !>(~) !>(turn:(play:hl [[%input-admitted [%user 'Again']] failed])))
      (expect-eq !>(~) !>(turn:(play:hl [[%retried ~] failed])))
      ::  A retry or input while a tool is out joins the turn.
      (expect-eq !>(`[zdr.first (model-of:hl first)]) !>(turn:(play:hl [[%retried ~] waiting])))
      %+  expect-eq  !>(`[zdr.first (model-of:hl first)])
      !>(turn:(play:hl [[%input-admitted [%user 'More']] waiting]))
      (expect-eq !>('first') !>(model.config:(resolve-view:hs (play:hl waiting) defaults)))
  ==
::  A failed turn's settings end with a typed /compact after the failure, a
::  compaction after a size refusal marked final, or a context reference
::  after one; size recovery keeps them.
::
++  failed-turn
  |=  err=@t
  ^-  (list event:h)
  :~  [%llm-failed 0 err]
      [%llm-routed 0 (turn-config 'first')]
      [%llm-requested 0 %turn]
      [%input-admitted [%user 'Hi']]
      [%config-replaced *session-config:h]
  ==
++  test-only-size-recovery-continues-a-failed-turn
  =/  summary=event:h  [%llm-routed 1 (turn-config 'summary')]
  =/  plan  *compaction-plan:h
  =/  typed=event:h  [%compaction-planned 1 plan(command `0v9)]
  =/  planned=event:h  [%compaction-planned 1 plan]
  =/  next=event:h
    [%input-received [0v1 [%poke ~zod] `~zod ~ ~2026.1.1 [%user 'Next']]]
  =/  typed-compact=(list event:h)
    [next summary typed (failed-turn 'http error 500: overloaded')]
  =/  marked=(list event:h)
    [next summary planned (failed-turn (overflow:hl 'http error 413: request too large'))]
  =/  overflowed=(list event:h)
    :*  [%input-received [0v2 [%poke ~zod] `~zod ~ ~2026.1.1 [%user 'See this']]]
        [%context-received 0v2 'Referenced message.']
        (failed-turn (overflow:hl 'http error 413: request too large'))
    ==
  =/  recovering=(list event:h)
    [summary planned (failed-turn 'http error 413: request too large')]
  =/  halted=(list event:h)
    :*  summary  planned  [%halted 'context budget: no room']
        (failed-turn 'http error 413: request too large')
    ==
  ;:  weld
      (expect-eq !>(~) !>(turn:(play:hl halted)))
      (expect-eq !>(~) !>(turn:(play:hl typed-compact)))
      (expect-eq !>(~) !>(turn:(play:hl marked)))
      (expect-eq !>(~) !>(turn:(play:hl overflowed)))
      (expect-eq !>(`[| (model-of:hl (turn-config 'first'))]) !>(turn:(play:hl recovering)))
  ==
::  .count rounds of current_time calls after one input
::
++  rounds
  |=  count=@ud
  ^-  (list event:h)
  (rounds:guards count 'current_time' 'ok')
::  What the head does next with .log, with room in the context window.
::
++  next-step
  |=  log=(list event:h)
  ^-  (unit step:h)
  =/  v  (replay log)
  =.  max-context.config.v  1.000.000
  (next:hs v ~ log ~ %none)
++  test-a-turn-is-asked-again-up-to-the-step-limit
  ;:  weld
      (expect-eq !>(`(unit step:h)``[%turn ~]) !>((next-step (rounds (dec max-steps:hl)))))
      (expect-eq !>(`(unit step:h)``[%turn ~]) !>((next-step (rounds max-steps:hl))))
  ==
++  test-a-turn-past-the-step-limit-halts-with-the-loop-guard
  =/  step  (next-step (rounds +(max-steps:hl)))
  ?>  ?=([~ %halt *] step)
  (expect !>((guarded:hl reason.u.step)))
++  test-an-answer-without-calls-is-idle-at-any-step-count
  =/  log=(list event:h)
    :*  [%llm-completed 99 %stop [0 0] [%assistant 'Done.' ~]]
        [%llm-requested 99 %turn]
        (rounds (add 5 max-steps:hl))
    ==
  (expect-eq !>(`(unit step:h)`~) !>((next-step log)))
::  The count is read from the log, so a checkpoint that replaces a turn's
::  earlier answers with a summary does not give the turn more steps.
::
++  test-a-checkpoint-does-not-lower-the-step-count
  =/  before  (rounds +(max-steps:hl))
  =/  planned  (replay before)
  =.  max-context.config.planned  1.000.000
  =/  plan  (plan:ctx planned (lent before) ~ |=(view:h 1))
  ?>  ?=(%& -.plan)
  =/  log=(list event:h)
    [[%checkpoint-completed 999 'Summary' [0 0] ~] [%compaction-planned 999 p.plan] before]
  =/  v  (replay log)
  =/  answers  (lent (skim items.v |=(it=item:h ?=(%assistant -.it))))
  =/  step  (next-step log)
  ;:  weld
      (expect-eq !>(`'Summary') !>(summary.v))
      (expect !>((lth answers max-steps:hl)))
      (expect-eq !>(`(unit %halt)``%halt) !>((bind step head)))
  ==
::  Only the request after the last step forbids tools, and only for a turn;
::  an input restarts the count.
::
++  test-only-the-request-after-the-last-step-forbids-tools
  ;:  weld
      (expect !>(!(last-step:hl %turn (rounds (dec max-steps:hl)))))
      (expect !>((last-step:hl %turn (rounds max-steps:hl))))
      (expect !>(!(last-step:hl %turn (rounds +(max-steps:hl)))))
      (expect !>(!(last-step:hl %compaction (rounds max-steps:hl))))
      %+  expect-eq  !>(0)
      !>((steps-since-input:hl [[%input-admitted [%user 'More.']] (rounds max-steps:hl)]))
  ==
::  A settled exchange with a summary, a pinned prompt and suffix, a fork
::  origin and a failed request, newest first.
::
++  before-reset
  ^-  (list event:h)
  =/  cfg  *config:h
  =.  cfg  cfg(url 'https://example.test/v1/chat/completions', model 'kept-model', system 'Kept.')
  %-  flop
  ^-  (list event:h)
  :~  [%config-replaced (pin:hl cfg)]
      [%prompt-pinned &]
      [%prompt-suffix 'Kept suffix.']
      [%forked 'parent' 1 ~ ~]
      [%input-received [0v1 [%acp 'owner'] ~ ~ ~2026.10.2 [%user 'Earlier question']]]
      [%llm-requested 0 %turn]
      [%llm-routed 0 cfg]
      [%llm-completed 0 %stop [10 5] [%assistant 'Earlier answer' ~]]
      [%compaction-completed 1 'Earlier summary']
      [%input-received [0v2 [%acp 'owner'] ~ ~ ~2026.10.2 [%user 'Failed question']]]
      [%llm-requested 2 %turn]
      [%llm-routed 2 cfg]
      [%llm-failed 2 'provider unavailable']
  ==
::  A context reset clears what the next request would carry and keeps the
::  settings, route, usage, selected memories, lineage and prompt fields.
::  Its LCM nodes stay, with no roots to render.
::
++  test-a-context-reset-clears-the-context-and-keeps-the-settings
  =/  before  (play:hl before-reset)
  =/  after  (play:hl [[%context-reset ~] before-reset])
  ;:  weld
      (expect !>(?=(^ summary.before)))
      (expect !>(?=(^ items.before)))
      (expect !>(?=(^ err.before)))
      (expect !>(?=(^ roots.lcm.before)))
      (expect !>(?=(^ turn.before)))
      %+  expect-eq
        !>  %=  before
              summary  ~
              items  ~
              positions  ~
              pending  ~
              wait  ~
              err  ~
              cancelled  ~
              compaction  ~
              lcm-plan  ~
              turn  ~
              compact-attempts  0
              roots.lcm  ~
              revision  +(revision.before)
            ==
      !>(after)
      (expect-eq !>(~) !>((render:lcm lcm.after)))
  ==
::  A checkpoint planned before a reset and answered after it is dropped:
::  the reset leaves no compaction pending for it to complete.
::
++  test-a-checkpoint-answered-after-a-context-reset-changes-nothing
  =/  before  (rounds 4)
  =/  planned  (replay before)
  =.  max-context.config.planned  1.000.000
  =/  plan  (plan:ctx planned (lent before) ~ |=(view:h 1))
  ?>  ?=(%& -.plan)
  =/  waiting=(list event:h)  [[%compaction-planned 999 p.plan] before]
  =/  result=event:h  [%checkpoint-completed 999 'Summary' [3 1] ~]
  =/  reset  (play:hl [[%context-reset ~] waiting])
  ;:  weld
      (expect-eq !>(`'Summary') !>(summary:(play:hl [result waiting])))
      %+  expect-eq  !>(reset(revision +(revision.reset)))
      !>((play:hl [result [%context-reset ~] waiting]))
  ==
::  A fork before the reset has the earlier exchange as context; a fork
::  after it has only the /new exchange.
::
++  test-a-fork-before-a-context-reset-keeps-the-earlier-context
  =/  log=(list event:h)
    %-  flop
    ^-  (list event:h)
    :~  [%config-replaced *session-config:h]
        [%input-received [0v1 [%acp 'owner'] ~ ~ ~2026.10.2 [%user 'Earlier question']]]
        [%llm-requested 0 %turn]
        [%llm-completed 0 %stop [10 5] [%assistant 'Earlier answer' ~]]
        [%context-reset ~]
        [%input-received [0v2 [%acp 'owner'] ~ ~ ~2026.10.2 [%user '/new']]]
        [%command-completed 0v2 'new' 'New session started.']
    ==
  =/  items
    |=  at=@ud
    ^-  (list item:h)
    =/  fork  (branch:hs 'source' [log 1] at)
    ?>  ?=(%& -.fork)
    items:(play:hl log.p.fork)
  ;:  weld
      %+  expect-eq
        !>(`(list item:h)`~[[%user 'Earlier question'] [%assistant 'Earlier answer' ~]])
      !>((items 4))
      %+  expect-eq
        !>(`(list item:h)`~[[%user '/new'] [%assistant 'New session started.' ~]])
      !>((items 7))
  ==
--
