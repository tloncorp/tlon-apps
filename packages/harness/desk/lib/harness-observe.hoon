::  Sparse operational events through the ship's existing Groups log sink.
::  No transcript scans, retained telemetry state, or exporter in Harness;
::  the head counts the current turn's answers once per record it emits.
/-  h=harness, l=logs
/+  logs, failure=harness-failure
|%
++  summary
  |=  event=event:h
  ^-  (unit [level=volume:l name=@t data=log-data:l])
  ?+  -.event  ~
      %llm-completed
    ::  An answer cut off at its output limit with no call settles the turn
    ::  as a clean stop does; one with calls continues it.
    ?.  ?|  =(%stop stop.event)
            &(=(%length stop.event) ?=([%assistant * ~] item.event))
        ==
      ~
    ::  Usage belongs to this final request, not the preceding tool rounds.
    :-  ~
    :*  %info
        'harness.turn.completed'
        :~  ['request' (numb:enjs:format req.event)]
            ['prompt_tokens' (numb:enjs:format prompt.usage.event)]
            ['completion_tokens' (numb:enjs:format completion.usage.event)]
            ['stop' %s stop.event]
        ==
    ==
      %llm-failed
    :-  ~
    :*  %error
        'harness.inference.failed'
        :~  ['request' (numb:enjs:format req.event)]
            ['kind' %s kind:(describe:failure err.event)]
        ==
    ==
      %compaction-failed
    :-  ~
    :*  %error
        'harness.compaction.failed'
        :~  ['request' (numb:enjs:format req.event)]
            ['kind' %s kind:(describe:failure err.event)]
        ==
    ==
      %halted
    `[%warn 'harness.turn.halted' ~[['kind' %s kind:(describe:failure reason.event)]]]
      %cancelled
    `[%info 'harness.turn.cancelled' ~]
  ==
++  tell
  |=  [=bowl:gall sid=@t level=volume:l name=@t data=log-data:l]
  ^-  card:agent:gall
  ::  Session names can contain user text; only a correlation hash leaves.
  =.  data  [['session' %s (scot %uv (sham sid))] data]
  (~(tell logs bowl /telemetry) level ~[leaf+(trip name)] data)
::  +progress: what every conversation record carries about its turn: model
::  answers since the latest admitted input, whether they passed the step
::  limit, and whether the conversation is a schedule's run.
::
++  progress
  |=  [steps=@ud at-limit=? scheduled=?]
  ^-  log-data:l
  :~  ['steps' (numb:enjs:format steps)]
      ['at_limit' %b at-limit]
      ['scheduled' %b scheduled]
  ==
::  .facts is forced only for an event that is recorded, since it reads the
::  log and the schedules.
::
++  event
  |=  [=bowl:gall sid=@t event=event:h facts=(trap [steps=@ud at-limit=? scheduled=?])]
  ^-  (list card:agent:gall)
  =/  entry  (summary event)
  ?~  entry  ~
  ~[(tell bowl sid level.u.entry name.u.entry (weld data.u.entry (progress $:facts)))]
++  crash
  |=  [=bowl:gall hook=term trace=tang]
  ^-  card:agent:gall
  ::  Stack traces may contain credentials or user input. Keep them local;
  ::  export only the Gall hook and a hash to correlate repeated failures.
  =/  data=log-data:l
    :~  ['hook' %s hook]
        ['failure' %s (scot %uv (sham trace))]
    ==
  (~(tell logs bowl /telemetry) %error ~[leaf+"harness.agent.failed"] data)
--
