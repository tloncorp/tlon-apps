::  Sparse operational events through the ship's existing Groups log sink.
::  Completed turn spans use the timestamp in the most recent admission.
/-  h=harness, l=logs
/+  logs, failure=harness-failure, admin=harness-admin, hp=harness-provider,
    hl=harness, ht=harness-tools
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
++  root-id
  |=  id=@
  (max 1 (end [3 8] (sham [%harness-turn id])))
++  root-span
  |=  [=bowl:gall id=@ start=@da data=log-data:l]
  ^-  card:agent:gall
  =/  report=span:l  [id (root-id id) ~ 'harness.turn' start now.bowl data]
  (~(span logs bowl /telemetry) report)
::  Only open work needs a clock. The next admission always starts a new trace.
+$  attempt  [req=@ud start=@da provider=@t model=@t fallback=?]
+$  tool  [req=@ud start=@da name=@t]
+$  open-turn  [id=@ model=(unit attempt) tools=(map @t tool)]
+$  active  (map @t open-turn)
++  child
  |=  $:  =bowl:gall  sid=@t  id=@  name=@t  key=*  start=@da
          outcome=@t  data=log-data:l
      ==
  ^-  (list card:agent:gall)
  =/  span-id  (max 1 (end [3 8] (sham [name id key])))
  =/  duration  (div (mul 1.000 (sub now.bowl start)) ~s1)
  =.  data  [['duration_ms' (numb:enjs:format duration)] ['outcome' %s outcome] data]
  =/  report=span:l  [id span-id `(root-id id) name start now.bowl data]
  :~  (~(span logs bowl /telemetry) report)
      (tell bowl sid %info name [(trace-field id) data])
  ==
++  model-end
  |=  [=bowl:gall sid=@t run=open-turn req=@ud outcome=@t]
  ^-  (list card:agent:gall)
  ?~  model.run  ~
  =*  a  u.model.run
  ?.  =(req req.a)  ~
  %:  child  bowl  sid  id.run  'harness.model.attempt'  req  start.a  outcome
    :~  ['request' (numb:enjs:format req)]
        ['provider' %s provider.a]
        ['model' %s model.a]
        ['route' %s ?:(fallback.a 'fallback' 'initial')]
    ==
  ==
++  tool-end
  |=  [=bowl:gall sid=@t id=@ call-id=@t t=tool outcome=@t]
  ^-  (list card:agent:gall)
  %:  child  bowl  sid  id  'harness.tool.execution'  [req.t call-id]  start.t  outcome
    ~[['tool' %s name.t]]
  ==
::  Consume the same ordered facts that the head publishes to session watchers.
::  Synchronous tools begin and finish in one Gall event and have zero elapsed time.
++  track
  |=  [=bowl:gall clocks=active sessions=(map @t session:h) cards=(list card:agent:gall)]
  ^-  [(list card:agent:gall) active]
  =|  out=(list card:agent:gall)
  |-
  ^-  [(list card:agent:gall) active]
  ?~  cards  [(flop out) clocks]
  ?.  ?=([%give %fact * %harness-update *] i.cards)  $(cards t.cards)
  =/  update  !<(update:h q.cage.p.i.cards)
  ::  After a reload the admission is durable, but an interrupted clock is gone.
  ::  A fresh dispatch can still attach to the original turn.
  =?  clocks
    ?&  ?|  ?=(%llm-routed -.event.update)
            ?=([%llm-completed @ %tool-calls *] event.update)
        ==
        !(~(has by clocks) sid.update)
    ==
    =/  session  (~(get by sessions) sid.update)
    ?~  session  clocks
    =/  input  (current-input:admin log.u.session)
    ?~  input  clocks
    =/  id  (run-key our.bowl sid.update id.u.input at.u.input)
    (~(put by clocks) sid.update [id ~ ~])
  =/  [more=(list card:agent:gall) next=active]
    (advance bowl clocks sid.update event.update)
  $(cards t.cards, clocks next, out (weld (flop more) out))
++  advance
  |=  [=bowl:gall clocks=active sid=@t e=event:h]
  ^-  [(list card:agent:gall) active]
  ?:  ?=(%input-received -.e)
    =/  id  (run-key our.bowl sid id.input.e at.input.e)
    [~ (~(put by clocks) sid [id ~ ~])]
  =/  prior  (~(get by clocks) sid)
  ?~  prior  [~ clocks]
  =/  run  u.prior
  =/  done  (~(del by clocks) sid)
  ?+  -.e  [~ clocks]
      %llm-routed
    =/  a=attempt
      [req.e now.bowl (provider-for-url:hp url.config.e) model.config.e ?=(^ model.run)]
    [~ (~(put by clocks) sid run(model `a))]
      %llm-completed
    =/  out  (model-end bowl sid run req.e ?:(=(%error stop.e) 'response' 'success'))
    ?.  &(?=(%assistant -.item.e) ?=(^ calls.item.e))  [out done]
    =.  model.run  ~
    =.  tools.run
      %+  roll  `(list tool-call:h)`calls.item.e
      |=  [c=tool-call:h acc=(map @t tool)]
      ::  A rejected, model-invented tool name can contain arbitrary text.
      =/  known  |((tool-granted:ht name.c ~) ?=(^ (tool-family:ht name.c)))
      (~(put by acc) id.c [req.e now.bowl ?:(known name.c 'unknown')])
    [out (~(put by clocks) sid run)]
      %tool-completed
    =/  entry  (~(get by tools.run) call-id.e)
    ?~  entry  [~ clocks]
    =/  outcome  ?:((is-cancelled:hl body.e) 'cancelled' ?:((is-error:hl body.e) 'error' 'success'))
    :-  (tool-end bowl sid id.run call-id.e u.entry outcome)
    (~(put by clocks) sid run(tools (~(del by tools.run) call-id.e)))
      %cancelled
    =/  out=(list card:agent:gall)
      ?~(model.run ~ (model-end bowl sid run req.u.model.run 'cancelled'))
    =/  pending  ~(tap by tools.run)
    |-
    ^-  [(list card:agent:gall) active]
    ?~  pending  [out done]
    =/  more  (tool-end bowl sid id.run p.i.pending q.i.pending 'cancelled')
    $(pending t.pending, out (weld more out))
      ?(%llm-failed %compaction-failed)
    =/  failure-kind
      ?:  ?=(%llm-failed -.e)  kind:(describe:failure err.e)
      kind:(describe:failure err.e)
    [(model-end bowl sid run req.e failure-kind) done]
      ?(%checkpoint-completed %compaction-completed)
    :-  (model-end bowl sid run req.e 'success')
    (~(put by clocks) sid run(model ~))
    ?(%halted %command-completed)  [~ done]
  ==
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
