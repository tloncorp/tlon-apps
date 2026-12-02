::  Sparse operational events through the ship's existing Groups log sink.
::  Completed turn spans use the timestamp in the most recent admission.
/-  h=harness, l=logs
/+  logs, failure=harness-failure, admin=harness-admin
|%
++  summary
  |=  event=event:h
  ^-  (unit [level=volume:l name=@t data=log-data:l])
  ?+  -.event  ~
      %llm-completed
    ?.  =(%stop stop.event)  ~
    ::  Usage belongs to this final request, not the preceding tool rounds.
    :-  ~
    :*  %info
        'harness.turn.completed'
        :~  ['request' (numb:enjs:format req.event)]
            ['prompt_tokens' (numb:enjs:format prompt.usage.event)]
            ['completion_tokens' (numb:enjs:format completion.usage.event)]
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
++  event
  |=  [=bowl:gall sid=@t event=event:h log=(list event:h)]
  ^-  (list card:agent:gall)
  =/  entry  (summary event)
  ?~  entry  ~
  =/  plain  |.(~[(tell bowl sid level.u.entry name.u.entry data.u.entry)])
  ?.  ?=([%llm-completed @ %stop *] event)  $:plain
  =/  input  (current-input:admin log)
  ?~  input  $:plain
  =/  id  (run-key our.bowl sid id.u.input at.u.input)
  =/  data  [(trace-field id) data.u.entry]
  =/  line  (tell bowl sid level.u.entry name.u.entry data)
  ?:  ?=(?(%acp %hand) -.source.u.input)  ~[line]
  :~  line
      %:  root-span
        bowl  id  at.u.input
        ~[['request' (numb:enjs:format req.event)] ['trigger' %s -.source.u.input]]
      ==
  ==
++  run-key
  |=  [our=@p sid=@t id=input-id:h at=@da]
  ^-  @
  (max 1 (end [3 16] (sham [our sid id at])))
++  trace-field
  |=  id=@
  ^-  (pair @t json)
  ['trace_id' %s (crip ((x-co:co 32) id))]
++  root-span
  |=  [=bowl:gall id=@ start=@da data=log-data:l]
  ^-  card:agent:gall
  =/  span-id  (max 1 (end [3 8] (sham [%harness-turn id])))
  =/  report=span:l  [id span-id ~ 'harness.turn' start now.bowl data]
  (~(span logs bowl /telemetry) report)
++  execution
  |=  $:  =bowl:gall  sid=@t  log=(list event:h)
          result=outcome:h  source=?(%acp %hand)  scheduled=?
      ==
  ^-  (list card:agent:gall)
  =/  input  (current-input:admin log)
  ?~  input  ~
  ?.  =(source -.source.u.input)  ~
  =/  id  (run-key our.bowl sid id.u.input at.u.input)
  =/  duration  (div (mul 1.000 (sub now.bowl at.u.input)) ~s1)
  =/  reason=@t
    ?-  -.result
      %reply  ''
      %silent  'intentional_silence'
      %cancelled  'cancelled'
      %failure  kind:(describe:failure reason.result)
    ==
  =/  data=log-data:l
    :~  ['trigger' %s ?:(scheduled %scheduled -.source.u.input)]
        ['schedule' %s ?:(scheduled (scot %uv (sham sid)) '')]
        ['execution' %s -.result]
        ['reason' %s reason]
        ['duration_ms' (numb:enjs:format duration)]
    ==
  =?  data  ?=([[%llm-completed *] *] log)
    [['request' (numb:enjs:format req.i.log)] data]
  =/  level=volume:l  ?:(=(%failure -.result) %error %info)
  :~  (tell bowl sid level 'harness.run.settled' [(trace-field id) data])
      (root-span bowl id at.u.input data)
  ==
++  delivery
  |=  $:  =bowl:gall  sid=@t  input=input-id:h  at=@da
          attempt=@ud  status=?(%requested %delivered %failed %uncertain)
      ==
  ^-  card:agent:gall
  =/  id  (run-key our.bowl sid input at)
  =/  score=@ud  ?-(status %requested 0, %uncertain 1, %failed 2, %delivered 3)
  ::  Poke and acknowledgement can share a timestamp; rank the ledger stages.
  =/  rank  (add (mul attempt 4) score)
  =/  data=log-data:l
    :~  (trace-field id)
        ['attempt' (numb:enjs:format attempt)]
        ['delivery' %s status]
        ['delivery_rank' (numb:enjs:format rank)]
    ==
  (tell bowl sid %info 'harness.delivery' data)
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
