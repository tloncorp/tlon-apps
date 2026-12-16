/-  h=harness, l=logs, hh=harness-hand
/+  *test, observe=harness-observe, failure=harness-failure
|%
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
    +:(advance:observe bowl(now (add now.bowl delay)) clocks 'sid' e ~)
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
      (expect-eq !>('history') !>((subtool-of:observe 'tlon' '{"action":"history","ship":"~nec"}')))
      (expect-eq !>('unknown') !>((subtool-of:observe 'tlon' '{"action":"PRIVATE_ACTION"}')))
      %+  expect-eq
        !>('kernel-browser/kernel_computer_click')
      !>  %+  subtool-of:observe  'call_mcp_tool'
          '{"server":"kernel-browser","name":"kernel_computer_click"}'
      %+  expect-eq
        !>('unknown')
      !>((subtool-of:observe 'call_mcp_tool' '{"server":"PRIVATE_ID","name":"PRIVATE_TOOL"}'))
      %+  expect-eq
        !>('unknown')
      !>((subtool-of:observe 'call_mcp_tool' '{"server":"kernel-browser","name":"PRIVATE_TOOL"}'))
      (expect-eq !>('') !>((subtool-of:observe 'calculate' '{"expr":"1+1"}')))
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
        !>([370 55 3 1 'self_recovered'])
      !>((turn-rollup:observe recovered-log [%reply 'ok'] |))
      %+  expect-eq
        !>([220 30 2 1 'abandoned'])
      !>((turn-rollup:observe abandoned-log [%reply 'sorry'] |))
      %+  expect-eq
        !>([360 45 3 2 'repeated_abandoned'])
      !>((turn-rollup:observe repeated-log [%reply 'sorry'] |))
      %+  expect-eq
        !>([220 30 2 1 'terminal'])
      !>((turn-rollup:observe abandoned-log [%failure 'boom'] |))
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
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'dm/~nec' 'e' '~nec'] `~nec) |))
      %+  expect-eq
        !>(['thread' 'member' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'dm/~bus/~bus/~2026.1.1' 'e' '~bus'] `~bus) |))
      %+  expect-eq
        !>(['group' 'member' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'chat/~nec/general' 'e' '~bus'] `~bus) |))
      %+  expect-eq
        !>(['thread' 'system' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'chat/~nec/general/~2026.1.1' 'e' '~nec'] `~nec) &))
      %+  expect-eq
        !>(['club' 'member' |])
      !>((turn-surface-role:observe ~zod is-owner (mk [%hand 'b' 'tlon' 'club/0v1.abc' 'e' '~bus'] `~bus) |))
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
