/-  h=harness, l=logs, hh=harness-hand
/+  *test, observe=harness-observe, failure=harness-failure
|%
++  test-routine-events-are-silent
  =/  events=(list event:h)
    :~  [%llm-requested 1 %turn]
        [%llm-completed 1 %tool-calls [100 20] [%assistant 'private' ~[['c' 'calculate' '{}']]]]
        [%llm-reasoning 1 'private-url' 'model' 'private reasoning']
        [%tool-requested-2 1 'c' 'calculate']
        [%tool-completed 'c' 'calculate' 'private output']
        [%input-admitted [%user 'private prompt']]
        [%checkpoint-completed 1 'private summary' [100 20] ~]
    ==
  (expect !>((levy events |=(e=event:h =(~ (summary:observe e))))))
++  test-completion-has-only-numeric-request-usage
  =/  out  (need (summary:observe [%llm-completed 1 %stop [100 20] [%assistant 'PRIVATE_REPLY' ~]]))
  ;:  weld
      (expect-eq !>(%info) !>(level.out))
      (expect-eq !>('harness.turn.completed') !>(name.out))
      %+  expect-eq
        !>  ^-  log-data:l
            :~  ['request' %n '1']
                ['prompt_tokens' %n '100']
                ['completion_tokens' %n '20']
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
++  test-card-uses-shared-sink-without-private-session-name
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod)
  =/  cards  (event:observe bowl 'PRIVATE_SESSION' [%llm-failed 1 'PRIVATE_KEY'] ~ (resolver-for:observe bowl *state:hh ~))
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
    (track:observe bowl ~ sessions sessions ~[(update-card result)] (resolver-for:observe bowl *state:hh ~))
  =/  ended=event:h  [%tool-completed id.call name.call 'rejected: PRIVATE_DATA']
  =/  [cards=(list card:agent:gall) remaining=active:observe]
    (track:observe bowl(now (add now.bowl ~s1)) clocks sessions sessions ~[(update-card ended)] (resolver-for:observe bowl *state:hh clocks))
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
--
