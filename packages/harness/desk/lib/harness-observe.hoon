::  Sparse operational events through the ship's existing Groups log sink.
::  Completed turn spans use the timestamp in the most recent admission.
::  The head counts the current turn's answers once per record it emits.
/-  h=harness, l=logs, hh=harness-hand
/+  logs, failure=harness-failure, admin=harness-admin, hp=harness-provider,
    hl=harness, ht=harness-tools, j=harness-workspace-json, hd=harness-hand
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
++  dispatch
  |=  [=bowl:gall cards=(list card:agent:gall)]
  ^+  cards
  =/  telemetry  |=(c=card:agent:gall ?=([%pass [%telemetry ~] %agent [@ %logs] %poke *] c))
  ?.  (lien cards telemetry)  cards
  ::  Gall queues local pokes for absent agents. Only check on events that log.
  ?:  .^(? %gu /(scot %p our.bowl)/logs/(scot %da now.bowl)/$)  cards
  (skip cards telemetry)
++  local-log
  |=  [=bowl:gall level=volume:l name=@t data=log-data:l]
  ^-  card:agent:gall
  ::  Attribute observations to this ship, including when a peer supplied a tool result.
  (~(tell logs bowl(src our.bowl) /telemetry) level ~[leaf+(trip name)] data)
++  tell
  |=  [=bowl:gall sid=@t level=volume:l name=@t data=log-data:l]
  ^-  card:agent:gall
  ::  Session names can contain user text; only a correlation hash leaves.
  =.  data  [['session' %s (scot %uv (sham sid))] data]
  (local-log bowl level name data)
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
  |=  $:  =bowl:gall  sid=@t  event=event:h  log=(list event:h)  resolve=resolver
          facts=(trap [steps=@ud at-limit=? scheduled=?])
      ==
  ^-  (list card:agent:gall)
  =/  entry  (summary event)
  ?~  entry  ~
  =/  data  (weld data.u.entry (progress $:facts))
  =/  run  ?.(?=(%llm-completed -.event) ~ (resolve sid log))
  =?  data  ?=(^ run)  [(trace-field id.u.run) data]
  ~[(tell bowl sid level.u.entry name.u.entry data)]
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
::  Only open work needs a clock. Its origin tracks the latest joined admission.
+$  attempt  [req=@ud start=@da url=@t model=@t fallback=?]
+$  tool  [req=@ud start=@da name=@t]
+$  open-turn  [id=@ origin=@ at=@da trigger=@tas model=(unit attempt) tools=(map @t tool)]
+$  active  (map @t open-turn)
::  Resolve the trace from the journal, separately from the original admission
::  used for authority and transcript replay. Only a retry of settled work
::  starts a new execution; a retry poke while the request is live is inert.
+$  resolver  $-([@t (list event:h)] (unit open-turn))
++  resolver-for
  |=  [=bowl:gall hands=state:hh clocks=active]
  ^-  resolver
  |=  [sid=@t log=(list event:h)]
  =/  input  (current-input:admin log)
  ?~  input  ~
  =/  origin  (run-key our.bowl sid id.u.input at.u.input)
  =/  live  (~(get by clocks) sid)
  ?:  &(?=(^ live) =(origin origin.u.live))  live
  =/  [first=(unit admitted-input:h) retry=(unit @ud)]  (trace-admission log)
  ?~  first  ~
  ?~  retry
    =/  id  (run-key our.bowl sid id.u.first at.u.first)
    `[id origin at.u.first -.source.u.first ~ ~]
  ::  Native retry markers have no timestamp. After reload, measure from the
  ::  first observation of this execution; scheduled receipts retain theirs.
  =/  run  (retry-turn bowl sid u.first u.retry hands)
  `run(origin origin)
++  failed-turn
  |=  view=stored-view:h
  ?&  ?=(~ pending.view)  =(~ wait.view)
      |(?=(^ err.view) ?=(^ cancelled.view))
  ==
++  trace-admission
  |=  log=(list event:h)
  ^-  [(unit admitted-input:h) (unit @ud)]
  ?~  log  [~ ~]
  ?:  ?=(%input-admitted -.i.log)  [~ ~]
  ?.  ?=(?(%retried %input-received) -.i.log)  $(log t.log)
  ?:  &(?=(%input-received -.i.log) !?=(%poke -.source.input.i.log))
    [`input.i.log ~]
  ::  After a clock loss, distinguish an input that joined active work from
  ::  one that started it, and a pending retry poke from an actual restart.
  =/  events  (flop `(list event:h)`log)
  =|  view=stored-view:h
  =|  latest=(unit admitted-input:h)
  =|  first=(unit admitted-input:h)
  =|  retry=(unit @ud)
  |-
  ^-  [(unit admitted-input:h) (unit @ud)]
  ?~  events  [first retry]
  =.  latest
    ?+  -.i.events  latest
      %input-admitted  ~
      %input-received  `input.i.events
    ==
  =/  starts=?
    ?|  ?=(%input-admitted -.i.events)
        ?&  ?=(%input-received -.i.events)
            |(?=(~ first) !?=(%poke -.source.input.i.events) &(?=(~ pending.view) =(~ wait.view)))
        ==
    ==
  =/  restarted=?  &(?=(%retried -.i.events) (failed-turn view))
  =?  first  |(starts restarted)  latest
  =?  retry  |(starts restarted)  ?:(restarted `revision.view ~)
  $(events t.events, view (fold:hl i.events view))
++  retry-turn
  |=  [=bowl:gall sid=@t input=admitted-input:h revision=@ud hands=state:hh]
  ^-  open-turn
  =/  origin  (run-key our.bowl sid id.input at.input)
  ::  Scheduled retries reserve a fresh, durable publication identity.
  =/  receipt  (~(get by active.hands) sid)
  =/  obs  (biff receipt |=(key=input-id:h (~(get by observations.hands) key)))
  ?:  &(?=(%hand -.source.input) ?=(^ obs) ?=(^ receipt) !=(u.receipt id.input))
    [(run-key our.bowl sid u.receipt at.u.obs) origin at.u.obs %hand ~ ~]
  =/  id  (max 1 (end [3 16] (sham [%retry origin revision])))
  [id origin now.bowl -.source.input ~ ~]
++  elapsed
  |=  [start=@da finish=@da]
  (numb:enjs:format (div (mul 1.000 (sub finish start)) ~s1))
++  identified
  |=  [name=@t operation=@]
  (rap 3 name ' ' (scot %uv operation) ~)
++  stage
  |=  $:  =bowl:gall  sid=@t  run=open-turn  name=@t  rank=@ud  operation=@  data=log-data:l
      ==
  ^-  (list card:agent:gall)
  ?.  ?=(?(%acp %hand %proactive) trigger.run)  ~
  =.  data
    %+  weld
      :~  (trace-field id.run)  ['trigger' %s trigger.run]  ['stage' %s name]
          ['admitted_ms' (stamp:j at.run)]  ['stage_rank' (numb:enjs:format rank)]
      ==
    data
  ::  Loki can coalesce equal lines from one Gall timestamp even when their
  ::  structured metadata differs. Keep the transition identity in the line.
  =/  line  (identified (cat 3 'harness.run.stage.' name) operation)
  ~[(tell bowl sid %info line data)]
::  The hand queue is bounded. Compare membership once per queue change so
::  duplicate observations and inputs cancelled before execution stay accurate.
++  queued
  |=  [=bowl:gall before=state:hh after=state:hh]
  ^-  (list card:agent:gall)
  =/  old  (silt queue.before)
  =/  new  (silt queue.after)
  =|  cards=(list card:agent:gall)
  =.  cards
    %+  roll  ~(tap in (~(dif in new) old))
    |=  [id=input-id:h out=(list card:agent:gall)]
    =/  obs  (~(got by observations.after) id)
    =/  sid  sid:(~(got by bindings.after) binding.obs)
    =/  key  (run-key our.bowl sid id at.obs)
    (weld (stage bowl sid [key key at.obs %hand ~ ~] 'queued' 0 key ~) out)
  %+  roll  ~(tap in (~(dif in old) new))
  |=  [id=input-id:h out=_cards]
  =/  retained  (~(get by observations.after) id)
  ?.  |(?=(~ retained) ?=(%cancelled phase.u.retained))  out
  =/  obs  (~(got by observations.before) id)
  =/  sid  sid:(~(got by bindings.before) binding.obs)
  =/  key  (run-key our.bowl sid id at.obs)
  [(tell bowl sid %info (identified 'harness.run.withdrawn' key) ~[(trace-field key)]) out]
++  schedule-start
  |=  [=bowl:gall sid=@t input=input-id:h due=@da]
  ^-  card:agent:gall
  =/  key  (run-key our.bowl sid input now.bowl)
  %:  tell  bowl  sid  %info  (identified 'harness.schedule.started' key)
    :~  (trace-field key)  ['schedule' %s (scot %uv (sham sid))]
        ['due_ms' (stamp:j due)]  ['started_ms' (stamp:j now.bowl)]
        ['lateness_ms' (elapsed due now.bowl)]
    ==
  ==
++  child-id
  |=  [name=@t id=@ key=*]
  (max 1 (end [3 8] (sham [name id key])))
++  child
  |=  $:  =bowl:gall  sid=@t  id=@  name=@t  key=*  start=@da
          outcome=@t  data=log-data:l
      ==
  ^-  (list card:agent:gall)
  =/  span-id  (child-id name id key)
  =.  data  [['duration_ms' (elapsed start now.bowl)] ['outcome' %s outcome] data]
  =/  report=span:l  [id span-id `(root-id id) name start now.bowl data]
  :~  (~(span logs bowl /telemetry) report)
      (tell bowl sid %info (identified name span-id) [(trace-field id) data])
  ==
++  model-end
  |=  [=bowl:gall sid=@t run=open-turn req=@ud outcome=@t]
  ^-  (list card:agent:gall)
  ?~  model.run  ~
  =*  a  u.model.run
  ?.  =(req req.a)  ~
  %:  child  bowl  sid  id.run  'harness.model.attempt'  req  start.a  outcome
    :~  ['request' (numb:enjs:format req)]
        ['provider' %s (provider-for-url:hp url.a)]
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
  |=  $:  =bowl:gall  clocks=active  before=(map @t session:h)  after=(map @t session:h)
          cards=(list card:agent:gall)  resolve=resolver
      ==
  ^-  [(list card:agent:gall) active]
  =|  out=(list card:agent:gall)
  |-
  ^-  [(list card:agent:gall) active]
  ?~  cards  [(flop out) clocks]
  ?.  ?=([%give %fact * %harness-update *] i.cards)  $(cards t.cards)
  =/  update  !<(update:h q.cage.p.i.cards)
  ::  After a reload the admission is durable, but an interrupted clock is gone.
  ::  A fresh dispatch can still attach to the original turn.
  =/  request=(unit @ud)
    ?+  -.event.update  ~
      %llm-routed  `req.event.update
      %llm-completed  ?:(=(%tool-calls stop.event.update) `req.event.update ~)
    ==
  =?  clocks  &(?=(^ request) !(~(has by clocks) sid.update))
    ::  A review may expire and be replaced at the same name in one event.
    ::  Resolve a fresh request against the journal which allocated its ID.
    =/  session  (~(get by before) sid.update)
    =/  current  (~(get by after) sid.update)
    =?  session  ?&  ?=(^ current)
                     |(?=(~ session) (gte (need request) next-req.u.session))
                 ==
      current
    ?~  session  clocks
    =/  run  (resolve sid.update log.u.session)
    ?~  run  clocks
    (~(put by clocks) sid.update u.run)
  =/  [more=(list card:agent:gall) next=active]
    (advance bowl clocks sid.update event.update)
  $(cards t.cards, clocks next, out (weld (flop more) out))
++  advance
  |=  [=bowl:gall clocks=active sid=@t e=event:h]
  ^-  [(list card:agent:gall) active]
  =/  prior  (~(get by clocks) sid)
  ?:  ?=(%input-received -.e)
    =/  id  (run-key our.bowl sid id.input.e at.input.e)
    ?:  &(?=(^ prior) =(origin.u.prior id))  [~ clocks]
    =/  run=open-turn  [id id at.input.e -.source.input.e ~ ~]
    :-  (stage bowl sid run 'admitted' 1 id ~[['queue_ms' (elapsed at.input.e now.bowl)]])
    (~(put by clocks) sid run)
  ?~  prior  [~ clocks]
  =/  run  u.prior
  =/  done  (~(del by clocks) sid)
  ?+  -.e  [~ clocks]
      %llm-routed
    =/  fallback=?
      ?~  model.run  |
      |(fallback.u.model.run !=([url model]:config.e [url model]:u.model.run))
    =/  a=attempt  [req.e now.bowl url.config.e model.config.e fallback]
    =/  rank  (add 2 (mul 2 req.e))
    =/  operation  (child-id 'harness.model.attempt' id.run req.e)
    :-  %:  stage  bowl  sid  run  'waiting_on_model'  rank  operation
          ~[['provider' %s (provider-for-url:hp url.a)] ['model' %s model.a]]
        ==
    (~(put by clocks) sid run(model `a))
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
    =/  rank  (add 3 (mul 2 req.e))
    =.  out
      %+  roll  ~(tap by tools.run)
      |=  [[call-id=@t t=tool] cards=_out]
      =/  operation  (child-id 'harness.tool.execution' id.run [req.t call-id])
      (weld (stage bowl sid run 'waiting_on_tool' rank operation ~[['tool' %s name.t]]) cards)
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
++  native-root
  |=  [=bowl:gall sid=@t log=(list event:h) resolve=resolver acp-waiting=?]
  ^-  (list card:agent:gall)
  ?~  log  ~
  ?.  ?=(?(%llm-completed %llm-failed %halted %compaction-failed %cancelled %command-completed) -.i.log)
    ~
  =/  run  (resolve sid log)
  ?~  run  ~
  ::  A native retry of a failed ACP prompt has already answered its caller.
  ?:  |(=(%hand trigger.u.run) &(=(%acp trigger.u.run) acp-waiting))  ~
  =/  result  (outcome:hl (play:hl log))
  ?~  result  ~
  (settled bowl sid log u.run u.result |)
++  execution
  |=  $:  =bowl:gall  sid=@t  log=(list event:h)
          result=outcome:h  source=?(%acp %hand)  scheduled=?  resolve=resolver
      ==
  ^-  (list card:agent:gall)
  =/  run  (resolve sid log)
  ?~  run  ~
  ?.  =(source trigger.u.run)  ~
  (settled bowl sid log u.run result scheduled)
++  settled
  |=  $:  =bowl:gall  sid=@t  log=(list event:h)  run=open-turn
          result=outcome:h  scheduled=?
      ==
  ^-  (list card:agent:gall)
  =*  id  id.run
  =/  reason=@t
    ?-  -.result
      %reply  ''
      %silent  'intentional_silence'
      %cancelled  'cancelled'
      %failure  kind:(describe:failure reason.result)
    ==
  =/  data=log-data:l
    :~  ['trigger' %s ?:(scheduled %scheduled trigger.run)]
        ['schedule' %s ?:(scheduled (scot %uv (sham sid)) '')]
        ['execution' %s -.result]
        ['reason' %s reason]
        ['duration_ms' (elapsed at.run now.bowl)]
    ==
  =?  data  ?=([[%llm-completed *] *] log)
    [['request' (numb:enjs:format req.i.log)] data]
  =/  root  (root-span bowl id at.run data)
  ?.  ?=(?(%acp %hand %proactive) trigger.run)  ~[root]
  =/  level=volume:l  ?:(=(%failure -.result) %error %info)
  :~  (tell bowl sid level (identified 'harness.run.settled' id) [(trace-field id) data])
      root
  ==
::  Each claim advances the ledger attempt. Within one attempt, a request
::  precedes a receipt, then an explicit retry can reopen the handoff.
++  handoff
  |=  [=bowl:gall db=state:hh effect=input-id:h]
  ^-  (list card:agent:gall)
  =/  pub  (~(got by outbox.db) effect)
  ?.  =('tlon' hand.pub)  ~
  =/  at  at:(~(got by observations.db) input.pub)
  =/  id  (run-key our.bowl sid.pub input.pub at)
  =/  attempt  attempt:(get-control:hd db effect)
  =/  score  ?:(=(%pending status.pub) 5 ?:(=(%abandoned status.pub) 6 4))
  =/  line  (identified 'harness.handoff' (sham [id attempt status.pub]))
  :~  %:  tell  bowl  sid.pub  %info  line
        :~  (trace-field id)  ['admitted_ms' (stamp:j at)]
            ['live_rank' (numb:enjs:format (add (mul attempt 8) score))]
        ==
      ==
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
        ['live_rank' (numb:enjs:format (add (mul attempt 8) score))]
        ['admitted_ms' (stamp:j at)]
        ['elapsed_ms' (elapsed at now.bowl)]
    ==
  (tell bowl sid %info (identified 'harness.delivery' (sham [id rank])) data)
++  crash
  |=  [=bowl:gall hook=term trace=tang]
  ^-  card:agent:gall
  ::  Stack traces may contain credentials or user input. Keep them local;
  ::  export only the Gall hook and a hash to correlate repeated failures.
  =/  data=log-data:l
    :~  ['hook' %s hook]
        ['failure' %s (scot %uv (sham trace))]
    ==
  (local-log bowl %error 'harness.agent.failed' data)
++  reset
  |=  [=bowl:gall source=?(%command %acp %hosted) reset=@ud zdr=@ud]
  ^-  card:agent:gall
  ::  A reset spans every conversation, so it names none.
  =/  data=log-data:l
    :~  ['source' %s source]
        ['conversations_reset' (numb:enjs:format reset)]
        ['skipped_zdr' (numb:enjs:format zdr)]
    ==
  (~(tell logs bowl /telemetry) %info ~[leaf+"harness.models.reset"] data)
--
