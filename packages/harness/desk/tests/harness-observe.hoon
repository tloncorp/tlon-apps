/-  h=harness, l=logs, hh=harness-hand
/+  *test, observe=harness-observe, failure=harness-failure,
    bindings=harness-effects, bo=harness-browser-observe, ht=harness-tools,
    image=harness-browser-image
|%
++  decode
  ~(browser-call bindings [*bowl:gall ~])
++  subtool-of
  |=  [name=@t args=@t]
  subtool:(tool-label:observe ['id' name args] decode)
++  test-routine-events-are-silent
  =/  events=(list event:h)
    :~  [%llm-requested 1 %turn]
        [%llm-completed 1 %tool-calls [100 20] [%assistant 'private' ~[['c' 'calculate' '{}']]]]
        [%llm-completed 1 %length [100 20] [%assistant 'private' ~[['c' 'calculate' '{}']]]]
        [%llm-reasoning 1 'private-url' 'model' 'private reasoning']
        [%tool-requested-2 1 'c' 'calculate']
        [%tool-completed 'c' 'calculate' 'private output']
        [%input-admitted [%user 'private prompt']]
        [%checkpoint-completed 1 'private summary' [100 20] ~]
    ==
  (expect !>((levy events |=(e=event:h =(~ (summary:observe e))))))
::  Apart from numbers, a completion carries only its stop reason, a term
::  from a closed set; no answer text.
::
++  test-completion-has-only-request-usage-and-stop-reason
  =/  out  (need (summary:observe [%llm-completed 1 %stop [100 20] [%assistant 'PRIVATE_REPLY' ~]]))
  ;:  weld
      (expect-eq !>(%info) !>(level.out))
      (expect-eq !>('harness.turn.completed') !>(name.out))
      %+  expect-eq
        !>  ^-  log-data:l
            :~  ['request' %n '1']
                ['prompt_tokens' %n '100']
                ['completion_tokens' %n '20']
                ['stop' %s 'stop']
            ==
      !>(data.out)
      %-  expect
      !>(!(contains:failure (en:json:html (pairs:enjs:format data.out)) 'PRIVATE_REPLY'))
  ==
::  An answer cut off at its output limit with no call settles the turn, so
::  it is a completion too, told apart by its stop reason.
::
++  test-a-cut-off-answer-without-calls-completes-the-turn
  =/  out  (need (summary:observe [%llm-completed 1 %length [100 20] [%assistant 'PRIVATE_REPLY' ~]]))
  ;:  weld
      (expect-eq !>(%info) !>(level.out))
      (expect-eq !>('harness.turn.completed') !>(name.out))
      %+  expect-eq
        !>  ^-  log-data:l
            :~  ['request' %n '1']
                ['prompt_tokens' %n '100']
                ['completion_tokens' %n '20']
                ['stop' %s 'length']
            ==
      !>(data.out)
  ==
++  test-failure-export-is-allowlisted
  =/  out  (need (summary:observe [%llm-failed 1 'http error 401: PRIVATE_KEY PRIVATE_PROMPT']))
  ;:  weld
      (expect-eq !>(%error) !>(level.out))
      (expect-eq !>(`log-data:l`~[['request' %n '1'] ['kind' %s 'authentication']]) !>(data.out))
      (expect !>(?=(^ (summary:observe [%compaction-failed 1 'private' [0 0]]))))
      (expect !>(?=(^ (summary:observe [%halted 'private']))))
      (expect !>(?=(^ (summary:observe [%cancelled ~ ~ 'private']))))
  ==
++  test-provider-bodies-and-tool-credentials-stay-out-of-span-text
  =/  raw  'http error 401: Authorization: Bearer PRIVATE_KEY PRIVATE_REASONING'
  =/  fingerprint  (scot %uv (sham raw))
  ;:  weld
      %+  expect-eq
        !>  ^-  log-data:l
            :~  ['error_message' %s (public-message:failure raw)]
                ['http_status' %n '401']
                ['failure_stage' %s 'inference']
                ['error_fingerprint' %s fingerprint]
            ==
      !>((failure-detail:observe 'inference' raw))
      %+  expect-eq
        !>(`log-data:l`~[['failure_stage' %s 'tool'] ['error_fingerprint' %s fingerprint]])
      !>((failure-detail:observe 'tool' raw))
      (expect-eq !>(~) !>((tool-message:observe (cat 3 'error: ' raw))))
      (expect-eq !>(~) !>((tool-message:observe 'error: failed at https://example.com/private')))
  ==
++  test-tool-errors-export-only-a-bounded-diagnostic-line
  =/  first  'error: invalid arguments or unavailable native state for action "mute"'
  =/  long  (cat 3 'error: ' (rap 3 (reap 600 'x')))
  ;:  weld
      (expect-eq !>(`first) !>((tool-message:observe (cat 3 first '\0d\0aPRIVATE'))))
      (expect-eq !>(`(clip:ht long 512)) !>((tool-message:observe long)))
  ==
++  test-card-uses-shared-sink-without-private-session-name
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod)
  =/  cards
    %:  event:observe  bowl  'PRIVATE_SESSION'  [%llm-failed 1 'PRIVATE_KEY']
      ~  (resolver-for:observe bowl *state:hh ~)  |.([1 | |])
    ==
  =/  card  (snag 0 cards)
  ?>  ?=([%pass [%telemetry ~] %agent [@ %logs] %poke %log-action-1 *] card)
  =/  action  !<(a-log:l +127.card)
  ?>  ?=(%log -.action)
  =/  data  (en:json:html (pairs:enjs:format data.action))
  ;:  weld
      (expect-eq !>(1) !>((lent cards)))
      (expect !>(!(contains:failure data 'private')))
  ==
++  test-withdrawn-queued-inputs-close-distinct-traces
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod, now ~2026.9.17)
  =/  db  *state:hh
  =/  obs=observation:hh  ['binding' 'event' 'actor' 'private' now.bowl %queued]
  =.  db
    %=  db
      bindings  (my ~[['binding' ['tlon' 'dm' 'sid' ~['actor'] &]]])
      observations  (my ~[[0v1 obs] [0v2 obs(event 'other')]])
      queue  ~[0v1 0v2]
    ==
  =/  cleared
    db(queue ~, observations (~(run by observations.db) |=(o=observation:hh o(phase %cancelled))))
  =/  cards  (queued:observe bowl db cleared)
  =/  lines
    %+  turn  cards
    |=  c=card:agent:gall
    ?>  ?=([%pass * %agent [@ %logs] %poke %log-action-1 *] c)
    =/  action  !<(a-log:l +127.c)
    ?>  ?=(%log -.action)
    [line=event.action id=(~(got by (my data.action)) 'trace_id')]
  ;:  weld
      (expect-eq !>((lent lines)) !>(2))
      (expect !>(!=(line:(snag 0 lines) line:(snag 1 lines))))
      (expect !>(!=(id:(snag 0 lines) id:(snag 1 lines))))
      (expect !>(=(~ (queued:observe bowl cleared cleared))))
  ==
++  test-size-recovery-requires-a-size-rejection-in-this-turn
  =/  plan  *lcm-plan:h
  =.  checkpoint.plan  checkpoint.plan(input 250.000)
  =/  input=event:h  [%input-received [0v1 [%poke ~zod] ~ ~ ~2026.9.17 [%user 'hi']]]
  =/  rejected=event:h  [%llm-failed 1 'context_length_exceeded']
  =/  info
    |=  prior=(list event:h)
    (compaction-info:observe [[%lcm-planned 2 plan] prior] 2)
  ;:  weld
      (expect-eq !>(['threshold' 250.000]) !>((info ~[input])))
      (expect-eq !>(['size_recovery' 250.000]) !>((info ~[rejected input])))
      (expect-eq !>(['threshold' 250.000]) !>((info ~[input rejected])))
  ==
++  test-joined-input-and-fallback-keep-the-summary-plan
  =/  input=admitted-input:h  [0v1 [%poke ~zod] ~ ~ ~2026.9.17 [%user 'hi']]
  =/  plan  *lcm-plan:h
  =.  checkpoint.plan  checkpoint.plan(input 125, command `0v1)
  =/  log=(list event:h)
    :~  [%checkpoint-completed 3 'summary' [120 5] ~]
        [%llm-requested 3 %compaction]
        [%input-received input]
        [%lcm-planned 2 plan]
        [%input-received input]
    ==
  (expect-eq !>(['manual' 125]) !>((compaction-info:observe log 3)))
++  test-timing-counts-a-parallel-batch-once
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod, now ~2026.9.17)
  =/  input=admitted-input:h  [0v1 [%acp 'client'] ~ ~ now.bowl [%user 'hi']]
  =/  step
    |=  [clocks=active:observe delay=@dr e=event:h]
    +:(advance:observe bowl(now (add now.bowl delay)) clocks 'sid' e ~ decode)
  =/  clocks  (step ~ ~s2 [%input-received input])
  =.  clocks  (step clocks ~s2 [%llm-routed 0 *config:h])
  =/  calls=(list tool-call:h)  ~[['a' 'calculate' '{}'] ['b' 'calculate' '{}']]
  =.  clocks  (step clocks ~s5 [%llm-completed 0 %tool-calls [2 1] [%assistant '' calls]])
  =.  clocks  (step clocks ~s6 [%tool-completed 'a' 'calculate' 'ok'])
  =.  clocks  (step clocks ~s9 [%tool-completed 'b' 'calculate' 'ok'])
  =.  clocks  (step clocks ~s9 [%llm-routed 1 *config:h])
  =/  run  (account:observe (~(got by clocks) 'sid') (add now.bowl ~s11))
  (expect-eq !>([~s2 ~s5 ~s4]) !>((need times.run)))
++  test-tools-starting-after-reload-keep-the-admitted-trace
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod, now ~2026.9.17)
  =/  input=admitted-input:h  [0v1a [%acp 'client'] ~ ~ now.bowl [%user 'PRIVATE']]
  =/  sessions=(map @t session:h)  (my ~[['sid' [~[[%input-received input]] 2]]])
  =/  update-card
    |=  e=event:h
    ^-  card:agent:gall
    [%give %fact ~[/session/sid] %harness-update !>(`update:h`[%event 'sid' e])]
  =/  call=tool-call:h  ['PRIVATE_ID' 'PRIVATE_TOOL' '{}']
  =/  result=event:h  [%llm-completed 1 %tool-calls [2 1] [%assistant '' ~[call]]]
  =/  [unmeasured=(list card:agent:gall) clocks=active:observe]
    %:  track:observe  bowl  ~  sessions  sessions
      ~[(update-card result)]  (resolver-for:observe bowl *state:hh ~)  decode
    ==
  =/  ended=event:h  [%tool-completed id.call name.call 'rejected: PRIVATE_DATA']
  =/  [cards=(list card:agent:gall) remaining=active:observe]
    %:  track:observe  bowl(now (add now.bowl ~s1))  clocks  sessions  sessions
      ~[(update-card ended)]  (resolver-for:observe bowl *state:hh clocks)  decode
    ==
  =/  c  (snag 0 cards)
  ?>  ?=([%pass * %agent [@ %logs] %poke %log-span-1 *] c)
  =/  report  !<(span:l +127.c)
  =/  data  (my data.report)
  ;:  weld
      ::  The tool start is visible even though the interrupted model has no span.
      (expect-eq !>((lent unmeasured)) !>(1))
      (expect !>(?=([%pass * %agent [@ %logs] %poke %log-action-1 *] (snag 0 unmeasured))))
      (expect-eq !>(trace-id.report) !>((run-key:observe ~zod 'sid' id.input at.input)))
      (expect-eq !>((sub finish.report start.report)) !>(~s1))
      (expect !>(=([%s 'unknown'] (~(got by data) 'tool'))))
      (expect !>(=([%s 'error'] (~(got by data) 'outcome'))))
  ==
::  Every record a conversation emits says how many answers its turn has
::  had, whether they passed the step limit, and whether it is a schedule's
::  run. The count is not read for an event that emits nothing.
::
++  test-every-record-carries-the-turns-progress
  =/  records=(list event:h)
    :~  [%llm-completed 1 %stop [100 20] [%assistant 'private' ~]]
        [%llm-completed 1 %length [100 20] [%assistant 'private' ~]]
        [%llm-failed 1 'private']
        [%compaction-failed 1 'private' [0 0]]
        [%halted 'private']
        [%cancelled ~ ~ 'private']
    ==
  =/  last
    %+  turn  records
    |=  =event:h
    (turn (told (record event |.([49 & &]))) progress)
  =/  short
    %+  turn  records
    |=  =event:h
    (turn (told (record event |.([48 | |]))) progress)
  ;:  weld
      (expect-eq !>((reap (lent records) ~[[49 & &]])) !>(last))
      (expect-eq !>((reap (lent records) ~[[48 | |]])) !>(short))
      (expect-eq !>(~) !>((record [%llm-requested 1 %turn] |.(!!))))
  ==
::  The cards .event emits in a conversation with no trace.
::
++  record
  |=  [=event:h facts=(trap [steps=@ud at-limit=? scheduled=?])]
  ^-  (list card:agent:gall)
  (event:observe *bowl:gall 'fixture' event ~ (resolver-for:observe *bowl:gall *state:hh ~) facts)
::  The telemetry records in .cards: each one's name and fields.
::
++  told
  |=  cards=(list card:agent:gall)
  ^-  (list [name=@t fields=(map @t json)])
  %+  murn  cards
  |=  c=card:agent:gall
  ^-  (unit [name=@t fields=(map @t json)])
  ?.  ?=([%pass [%telemetry ~] %agent * %poke %log-action-1 *] c)  ~
  =/  action  !<(a-log:l +127.c)
  ?.  ?=([%log [%tell * [%leaf *] ~] *] action)  ~
  `[(crip p.i.echo.event.action) (malt data.action)]
::  The step count, limit flag and schedule flag of each record named .name.
::
++  progress-of
  |=  [name=@t cards=(list card:agent:gall)]
  ^-  (list [steps=@ud at-limit=? scheduled=?])
  (turn (skim (told cards) |=([record=@t *] =(name record))) progress)
++  progress
  |=  [name=@t fields=(map @t json)]
  ^-  [steps=@ud at-limit=? scheduled=?]
  =/  steps  (~(got by fields) 'steps')
  =/  at-limit  (~(got by fields) 'at_limit')
  =/  scheduled  (~(got by fields) 'scheduled')
  ?>  &(?=(%n -.steps) ?=(%b -.at-limit) ?=(%b -.scheduled))
  [(rash p.steps dem) p.at-limit p.scheduled]
++  test-crashes-export-no-stack-or-payload
  =/  card  (crash:observe *bowl:gall %poke ~[leaf+"PRIVATE_CREDENTIAL"])
  ?>  ?=([%pass [%telemetry ~] %agent * %poke %log-action-1 *] card)
  =/  action  !<(a-log:l +127.card)
  ?>  ?=(%log -.action)
  ;:  weld
      (expect-eq !>(`log-event:l`[%tell %error ~[leaf+"harness.agent.failed"]]) !>(event.action))
      %-  expect
      !>(!(contains:failure (en:json:html (pairs:enjs:format data.action)) 'PRIVATE_CREDENTIAL'))
  ==
++  test-tool-subtool-and-error-classification-stay-allowlisted
  ;:  weld
      (expect-eq !>('history') !>((subtool-of 'tlon' '{"action":"history","ship":"~nec"}')))
      (expect-eq !>('unknown') !>((subtool-of 'tlon' '{"action":"PRIVATE_ACTION"}')))
      %+  expect-eq
        !>('kernel-browser/kernel_computer_click')
      !>  %+  subtool-of  'call_mcp_tool'
          '{"server":"kernel-browser","name":"kernel_computer_click"}'
      %+  expect-eq
        !>('unknown')
      !>((subtool-of 'call_mcp_tool' '{"server":"PRIVATE_ID","name":"PRIVATE_TOOL"}'))
      %+  expect-eq
        !>('unknown')
      !>((subtool-of 'call_mcp_tool' '{"server":"kernel-browser","name":"PRIVATE_TOOL"}'))
      (expect-eq !>('') !>((subtool-of 'calculate' '{"expr":"1+1"}')))
      %+  expect-eq
        !>([kind='missing_arg' arg=`'action'])
      !>((classify-tool-error:observe 'error: missing required argument "action"; use action help'))
      %+  expect-eq
        !>([kind='missing_arg' arg=~])
      !>((classify-tool-error:observe 'error: missing required argument "PRIVATE_ID"; use action help'))
      %+  expect-eq
        !>([kind='unknown_action' arg=~])
      !>((classify-tool-error:observe 'error: invalid_arg(action) unknown Tlon action. Use help to list topics.'))
      %+  expect-eq
        !>([kind='invalid_arg' arg=~])
      !>((classify-tool-error:observe 'error: invalid_arg(group) use ~ship/name from list_groups'))
      %+  expect-eq
        !>([kind='permission_denied' arg=~])
      !>((classify-tool-error:observe 'rejected: PRIVATE_DATA'))
      %+  expect-eq
        !>([kind='timeout' arg=~])
      !>((classify-tool-error:observe 'error: Open browser card lookup timed out'))
      %+  expect-eq
        !>([kind='upstream' arg=~])
      !>((classify-tool-error:observe 'error: the Kernel browser server is unavailable'))
      %+  expect-eq
        !>([kind='invalid_arg' arg=~])
      !>((classify-tool-error:observe 'error: invalid arguments or unavailable native state for action "history"'))
  ==
++  test-only-failed-tools-request-a-private-collector-log
  =/  b=bowl:gall  *bowl:gall
  =.  b  b(our ~zod, now ~2026.9.17)
  =/  t=tool:observe  [1 now.b ['tlon' 'search_notes' ~] 'model' '']
  =/  message  'error: invalid_arg(cursor) use next_cursor from the same query and notebook or omit cursor to restart'
  =/  check
    |=  [body=(unit @t) failed=?]
    =/  cards  (tool-end:observe b 'sid' 1 'call' t body)
    =/  c  (snag 0 cards)
    ?>  ?=([%pass * %agent [@ %logs] %poke %log-span-1 *] c)
    =/  report  !<(span:l +127.c)
    =/  data  (my data.report)
    =/  log  fields:(snag 0 (told cards))
    %-  expect
    !>  ?&  =(?:(failed `[%s message] ~) (~(get by data) 'error_message'))
            =(failed (~(has by data) 'error_fingerprint'))
            =(?:(failed `[%s 'harness.tool.error'] ~) (~(get by data) 'otel_log_event'))
            |(!failed =((~(get by data) 'session') (~(get by log) 'session')))
            !(~(has by log) 'otel_log_event')
            !(~(has by log) 'error_message')
            !(~(has by log) 'error_fingerprint')
            !(contains:failure (en:json:html (pairs:enjs:format ~(tap by log))) 'next_cursor')
        ==
  ;:  weld
      (check `message &)
      (check `'PRIVATE result' |)
      (check ~ |)
  ==
++  test-tool-execution-pairs-tlon-error-kind-with-safe-field
  =/  b=bowl:gall  *bowl:gall
  =.  b  b(our ~zod, now ~2026.9.17)
  =/  failed
    |=  [name=@t message=@t]
    =/  t=tool:observe  [1 now.b [name 'search_notes' ~] 'model' '']
    =/  cards  (tool-end:observe b 'sid' 1 'call' t `message)
    fields:(snag 0 (told cards))
  =/  data  (failed 'tlon' 'error: invalid_arg(cursor) PRIVATE')
  =/  other  (failed 'http_fetch' 'error: invalid_arg(cursor) PRIVATE')
  ;:  weld
      (expect-eq !>([%s 'invalid_arg']) !>((~(got by data) 'error_kind')))
      (expect-eq !>([%s 'cursor']) !>((~(got by data) 'arg')))
      (expect-eq !>(|) !>((~(has by other) 'arg')))
  ==
++  test-tlon-error-fields-exclude-values-and-untrusted-names
  =/  field  tlon-error-field:observe
  %-  expect
  !>  ?&  =(`'notebook' (field 'error: invalid_arg(notebook) PRIVATE'))
          =(`'revision' (field 'error: missing required argument "revision"; PRIVATE'))
          =(`'action' (field 'error: invalid_arg(action) unknown Tlon action'))
          =(~ (field 'error: invalid_arg(PRIVATE)'))
          =(~ (field 'error: invalid_arg(query_PRIVATE)'))
          =(~ (field 'error: missing required argument "PRIVATE"'))
          =(~ (field 'other error: invalid_arg(query)'))
      ==
++  test-turn-rollup-totals-tokens-and-classifies-tool-recovery
  =/  call-a=tool-call:h  ['c1' 'tlon' '{"action":"history"}']
  =/  call-b=tool-call:h  ['c2' 'tlon' '{"action":"history"}']
  =/  input=admitted-input:h  [0v1 [%acp 'cli'] ~ ~ ~2026.9.17 [%user 'hi']]
  =/  recovered-log=(list event:h)
    :~  [%llm-completed 2 %stop [150 30] [%assistant 'ok' ~]]
        [%tool-completed 'c2' 'tlon' '{"ok":true}']
        [%llm-completed 1 %tool-calls [120 15] [%assistant '' ~[call-b]]]
        [%tool-completed 'c1' 'tlon' 'error: invalid arguments for action "history"']
        [%llm-completed 0 %tool-calls [100 10] [%assistant '' ~[call-a]]]
        [%input-received input]
    ==
  =/  abandoned-log=(list event:h)
    :~  [%llm-completed 1 %stop [120 20] [%assistant 'sorry' ~]]
        [%tool-completed 'c1' 'tlon' 'error: invalid arguments for action "history"']
        [%llm-completed 0 %tool-calls [100 10] [%assistant '' ~[call-a]]]
        [%input-received input]
    ==
  =/  repeated-log=(list event:h)
    :~  [%llm-completed 2 %stop [140 20] [%assistant 'sorry' ~]]
        [%tool-completed 'c2' 'tlon' 'error: invalid arguments for action "history"']
        [%llm-completed 1 %tool-calls [120 15] [%assistant '' ~[call-b]]]
        [%tool-completed 'c1' 'tlon' 'error: invalid arguments for action "history"']
        [%llm-completed 0 %tool-calls [100 10] [%assistant '' ~[call-a]]]
        [%input-received input]
    ==
  ;:  weld
      %+  expect-eq
        !>([370 55 3 1 'self_recovered' *browser-stats:observe])
      !>((turn-rollup:observe recovered-log [%reply 'ok'] | decode))
      %+  expect-eq
        !>([220 30 2 1 'abandoned' *browser-stats:observe])
      !>((turn-rollup:observe abandoned-log [%reply 'sorry'] | decode))
      %+  expect-eq
        !>([360 45 3 2 'repeated_abandoned' *browser-stats:observe])
      !>((turn-rollup:observe repeated-log [%reply 'sorry'] | decode))
      %+  expect-eq
        !>([220 30 2 1 'terminal' *browser-stats:observe])
      !>((turn-rollup:observe abandoned-log [%failure 'boom'] | decode))
  ==
++  browser-decode
  =/  registry=(map mcp-server-id:h mcp-server:h)
    (my ~[['~zod-mcp' ['Local' 'urbit://~zod/mcp-proxy' ~ &]]])
  =/  b=bowl:gall  *bowl:gall
  ~(browser-call bindings [b(our ~zod) registry])
::
++  local-call
  |=  [id=@t op=@t args=@t]
  ^-  tool-call:h
  :+  id  'call_mcp_tool'
  %-  en:json:html
  (pairs:enjs:format ~[['server' %s '~zod-mcp'] ['name' %s op] ['arguments' %s args]])
::
++  test-browser-labels-follow-the-registered-route-and-hide-private-data
  =/  args  '{"session_id":"PRIVATE_ID","code":"PRIVATE_SCRIPT"}'
  =/  prefixed  (local-call 'a' 'browser_kernel_playwright_execute' args)
  =/  nested
    %^  local-call  'b'  'mcp_call'
    '{"name":"browser_kernel_playwright_execute","arguments":{"session_id":"PRIVATE_ID"}}'
  =/  wrapped  (local-call 'c' 'call' '{"name":"browser_PRIVATE_NAME"}')
  =/  tag  (tool-label:observe prefixed browser-decode)
  =/  data  (tool-fields:observe tag)
  =/  info  (need browser.tag)
  =/  opened=detail:bo  ['browser_session_create' %session %direct '']
  =/  body  'HTTP 200\0a\0a{"id":1,"result":{"content":[],"structuredContent":{"session_id":"PRIVATE_ID"}}}'
  ;:  weld
      (expect-eq !>('kernel-browser/kernel_playwright_execute') !>(subtool.tag))
      (expect-eq !>(%local) !>(route.info))
      (expect-eq !>(tag) !>((tool-label:observe nested browser-decode)))
      (expect-eq !>('unknown') !>(subtool:(tool-label:observe prefixed decode)))
      (expect-eq !>('unknown') !>(subtool:(tool-label:observe wrapped browser-decode)))
      (expect !>(!=('' handle.info)))
      (expect-eq !>([%ok handle.info '']) !>((receipt:bo opened body)))
      (expect !>(!(contains:failure (en:json:html (pairs:enjs:format data)) 'PRIVATE')))
  ==
::
++  test-browser-failures-select-messages-without-response-content
  =/  info=detail:bo  ['browser_session_create' %session %direct '']
  =/  message
    |=  body=@t
    (tool-message:observe diagnostic:(receipt:bo info body))
  ;:  weld
      (expect-eq !>(`'HTTP 503') !>((message 'HTTP 503\0a\0aPRIVATE')))
      %+  expect-eq  !>(`'Invalid params')
      !>((message 'HTTP 200\0a\0a{"id":1,"error":{"message":"Invalid params","data":"PRIVATE"}}'))
      %+  expect-eq  !>(`'unsupported_field')
      !>((message 'HTTP 200\0a\0a{"id":1,"result":{"content":["PRIVATE"],"isError":true,"structuredContent":{"error":{"message":"unsupported_field"}}}}'))
      %+  expect-eq  !>(~)
      !>((message 'HTTP 200\0a\0a{"id":1,"result":{"content":["PRIVATE"],"isError":true}}'))
      %+  expect-eq  !>(~)
      !>((message 'HTTP 200\0a\0a{"id":1,"error":{"message":"Bearer PRIVATE"}}'))
  ==
::
++  test-computer-failures-keep-the-fingerprint-without-projected-text
  =/  b=bowl:gall  *bowl:gall
  =.  b  b(our ~zod, now ~2026.9.17)
  =/  call=tool-call:h
    ['c' 'call_mcp_tool' '{"server":"kernel-browser","name":"kernel_computer_click"}']
  =/  t=tool:observe  [1 now.b (tool-label:observe call decode) 'model' '']
  %-  zing
  %+  turn  ~['error: could not fill account 123456789' 'failed: field 987654321']
  |=  text=@t
  =/  reply
    %+  rap  3
    :~  'HTTP 200\0a\0a{"id":1,"result":{"isError":true,"content":[{"type":"text","text":"'
        text  '"}]}}'
    ==
  =/  body  body:(receipt:image reply &)
  =/  cards  (tool-end:observe b 'sid' 1 id.call t `body)
  =/  c  (snag 0 cards)
  ?>  ?=([%pass * %agent [@ %logs] %poke %log-span-1 *] c)
  =/  report  !<(span:l +127.c)
  =/  data  (my data.report)
  =/  log  fields:(snag 0 (told cards))
  %-  expect
  !>  ?&  =(text body)
          =([%s 'error'] (~(got by data) 'browser_result'))
          =([%s 'harness.tool.error'] (~(got by data) 'otel_log_event'))
          =([%s (scot %uv (sham text))] (~(got by data) 'error_fingerprint'))
          !(~(has by data) 'error_message')
          !(~(has by log) 'error_message')
          !(~(has by log) 'error_fingerprint')
      ==
::
++  test-only-a-confirmed-browser-retry-in-the-same-session-recovers
  =/  first  (local-call 'a' 'browser_kernel_playwright_execute' '{"session_id":"one"}')
  =/  other  (local-call 'b' 'browser_kernel_playwright_execute' '{"session_id":"two"}')
  =/  bad  'HTTP 200\0a\0a{"id":1,"result":{"isError":true,"content":[]}}'
  =/  ok  'HTTP 200\0a\0a{"id":1,"result":{"content":[]}}'
  =/  run
    |=  [retry=tool-call:h body=@t]
    =/  log=(list event:h)
      :~  [%tool-completed id.retry name.retry body]
          [%llm-completed 2 %tool-calls [5 6] [%assistant '' ~[retry]]]
          [%tool-completed id.first name.first bad]
          [%llm-completed 1 %tool-calls [3 4] [%assistant '' ~[first]]]
      ==
    (turn-rollup:observe log [%reply 'ok'] | browser-decode)
  =/  retry  first(id 'b')
  =/  malformed
    |=  body=@t
    (expect-eq !>([8 10 2 1 'abandoned' 2 0 1 1 1]) !>((run retry body)))
  ;:  weld
      (expect-eq !>([8 10 2 1 'abandoned' 2 0 1 1 0]) !>((run other ok)))
      (expect-eq !>([8 10 2 1 'self_recovered' 2 0 1 0 0]) !>((run retry ok)))
      %+  expect-eq
        !>((run retry ok))
      !>((run retry 'HTTP 200\0a\0a{"id":1,"result":{"content":[],"isError":false}}'))
      (malformed 'HTTP 200\0a\0a{')
      (malformed 'HTTP 200\0a\0a{"id":1,"result":{}}')
      (malformed 'HTTP 200\0a\0a{"id":1,"result":{"content":{}}}')
      (malformed 'HTTP 200\0a\0a{"id":1,"result":{"content":[],"isError":"true"}}')
      (malformed 'HTTP 200\0a\0a{"id":1,"result":{"content":[],"isError":null}}')
      (expect-eq !>(2) !>(tool-errors:(run other 'HTTP 503\0a\0aPRIVATE')))
      (expect-eq !>(2) !>(tool-errors:(run other 'HTTP 200\0a\0a{"id":1,"error":{"code":1}}')))
      (expect-eq !>(1) !>(unresolved.stats:(run (local-call 'c' 'calendar' '{}') ok)))
  ==
::
++  test-browser-errors-and-cost-survive-a-normal-reply
  =/  b=bowl:gall  *bowl:gall
  =.  b  b(our ~zod, now ~2026.9.17)
  =/  call  (local-call 'a' 'browser_browser_session_create' '{}')
  =/  bad  'HTTP 200\0a\0a{"id":1,"result":{"isError":true,"content":["PRIVATE"]}}'
  =/  log=(list event:h)
    :~  [%llm-completed 2 %stop [20 5] [%assistant 'PRIVATE' ~]]
        [%tool-completed 'a' name.call bad]
        [%llm-completed 1 %tool-calls [10 3] [%assistant '' ~[call]]]
    ==
  =/  run=open-turn:observe  [1 1 (sub now.b ~s3) %acp ~ ~ ~ ~]
  =/  cards
    %:  settled:observe  b  'sid'  log  run  [%reply 'PRIVATE']  |
      |=(who=@p =(who ~zod))  browser-decode
    ==
  =/  data  fields:(snag 0 (told cards))
  ;:  weld
      (expect-eq !>([%s 'reply']) !>((~(got by data) 'execution')))
      (expect-eq !>([%n '1']) !>((~(got by data) 'browser_calls')))
      (expect-eq !>([%n '1']) !>((~(got by data) 'browser_errors')))
      (expect-eq !>([%n '1']) !>((~(got by data) 'browser_unresolved')))
      (expect-eq !>([%n '30']) !>((~(got by data) 'total_prompt_tokens')))
      (expect-eq !>([%n '8']) !>((~(got by data) 'total_completion_tokens')))
  ==
::
++  test-browser-handoff-connects-request-and-receipt-without-the-form
  =/  b=bowl:gall  *bowl:gall
  =.  b  b(our ~zod, now ~2026.9.17)
  =/  input=admitted-input:h  [0v1 [%acp 'client'] ~ ~ now.b [%user 'hi']]
  =/  call=tool-call:h
    ['PRIVATE_CALL' 'browser_secure_entry' '{"session_id":"PRIVATE_ID","markers":["PRIVATE"]}']
  =/  step
    |=  [clocks=active:observe e=event:h]
    (advance:observe b clocks 'PRIVATE_SID' e ~ decode)
  =/  clocks  +:(step ~ [%input-received input])
  =/  result=event:h  [%llm-completed 1 %tool-calls [1 1] [%assistant '' ~[call]]]
  =/  [started=(list card:agent:gall) active=active:observe]  (step clocks result)
  =.  active  +:(step active [%tool-requested-2 2 id.call name.call])
  =/  finish  -:(step active [%tool-completed id.call name.call 'PRIVATE_RESULT'])
  =/  hand
    %:  browser-handoff:observe  b(now (add now.b ~s5))  'PRIVATE_SID'  2  call
      now.b  %resolved  %cancelled  %check
    ==
  =/  stage  fields:(snag 0 (told started))
  =/  end-data  fields:(snag 0 (told finish))
  =/  fields  fields:(snag 0 (told ~[hand]))
  ;:  weld
      (expect-eq !>([%s 'handoff']) !>((~(got by stage) 'browser_family')))
      (expect-eq !>([%s 'cancelled']) !>((~(got by fields) 'outcome')))
      (expect-eq !>([%s 'check']) !>((~(got by fields) 'browser_phase')))
      (expect-eq !>([%s 'returned']) !>((~(got by end-data) 'outcome')))
      (expect-eq !>([%n '5000']) !>((~(got by fields) 'duration_ms')))
      %+  expect-eq
        !>((~(got by fields) 'browser_handoff'))
      !>((~(got by end-data) 'browser_handoff'))
      %-  expect
      !>  %+  levy  `(list (map @t json))`~[stage end-data fields]
          |=  data=(map @t json)
          !(contains:failure (en:json:html (pairs:enjs:format ~(tap by data))) 'PRIVATE')
  ==
++  test-surface-and-actor-role-segment-turns
  =/  is-owner  |=(who=@p =(who ~nec))
  =/  mk
    |=  [src=input-source:h actor=(unit @p)]
    ^-  (unit admitted-input:h)
    `[0v1 src actor ~ ~2026.9.17 [%user 'hi']]
  ;:  weld
      %+  expect-eq
        !>(['dm' 'owner' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'dm/~nec' 'e' '~nec'] ~) |))
      %+  expect-eq
        !>(['thread' 'member' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'dm/~bus/~bus/~2026.1.1' 'e' '~bus'] ~) |))
      %+  expect-eq
        !>(['group' 'member' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'chat/~nec/general' 'e' '~bus'] ~) |))
      %+  expect-eq
        !>(['thread' 'system' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'chat/~nec/general/~2026.1.1' 'e' '~nec'] ~) &))
      %+  expect-eq
        !>(['club' 'member' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'club/0v1.abc' 'e' '~bus'] ~) |))
      %+  expect-eq
        !>(['dm' 'system' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'dm/~nec' 'e' '~zod'] ~) |))
      %+  expect-eq
        !>(['thread' 'owner' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'chat/~bus/general/~2026.1.1' 'e' '~nec'] ~) |))
      %+  expect-eq
        !>(['internal' 'subagent' &])
      !>((turn-surface-role:observe ~zod is-owner (mk [%subagent 'parent' 'call'] ~) |))
      %+  expect-eq
        !>(['acp' 'owner' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%acp 'client'] ~) |))
  ==
++  test-p1-events-emit-structured-telemetry
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod, now ~2026.9.17..00.01.00)
  =/  cards=(list card:agent:gall)
    :~  (approval-requested:observe bowl 'group_join' 'group')
        (approval-resolved:observe bowl 'group_join' 'approved' ~2026.9.17..00.00.00)
        (input-refused:observe bowl 'queue_full' 'dm')
        (adapter-rejected:observe bowl 'steward_lease')
        (heartbeat:observe bowl ~[['provider_configured' %b &]])
    ==
  =/  names  (turn (told cards) |=([name=@t *] name))
  %+  expect-eq
    !>  ^-  (list @t)
        :~  'harness.approval.requested'
            'harness.approval.resolved'
            'harness.input.refused'
            'harness.adapter.rejected'
            'harness.heartbeat'
        ==
  !>(names)
::  A schedule control record names the action, its outcome and the gate
::  that refused it, and no schedule or conversation.
::
++  test-a-schedule-control-records-its-action-outcome-and-category
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod, now ~2026.9.17..00.01.00)
  =/  records  (told ~[(schedule-control:observe bowl %activate %refused 'busy')])
  %+  expect-eq
    !>  ^-  (list [@t (map @t json)])
        :~  :-  'harness.schedule.control'
            %-  my
            :~  ['src' %s '~zod']  ['action' %s 'activate']  ['outcome' %s 'refused']
                ['category' %s 'busy']
            ==
        ==
  !>(records)
--
