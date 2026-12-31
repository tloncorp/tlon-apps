::  Sparse operational events through the ship's existing Groups log sink.
::  Completed turn spans use the timestamp in the most recent admission.
::  The head counts the current turn's answers once per record it emits.
/-  renew=harness-oauth
/-  h=harness, l=logs, hh=harness-hand, cr=harness-cron
/+  auth=harness-auth
/+  logs, failure=harness-failure, admin=harness-admin, hp=harness-provider,
    hl=harness, ht=harness-tools, j=harness-workspace-json, hd=harness-hand,
    tlon-spec=harness-tlon-tool, bo=harness-browser-observe
/*  build  %txt  /commit/txt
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
::  Session names can contain user text. Only a correlation hash leaves.
::
++  session-field
  |=  sid=@t
  ^-  (pair @t json)
  ['session' %s (scot %uv (sham sid))]
++  tell
  |=  [=bowl:gall sid=@t level=volume:l name=@t data=log-data:l]
  ^-  card:agent:gall
  (local-log bowl level name [(session-field sid) data])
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
+$  attempt
  $:  req=@ud  start=@da  url=@t  model=@t  slot=@t  fallback=?
      decision=(unit @t)  metrics=log-data:l
  ==
+$  label  [name=@t subtool=@t browser=(unit detail:bo)]
+$  tool  [req=@ud start=@da tag=label model=@t link=@t]
+$  timing  [queue=@dr model-time=@dr tool-time=@dr]
+$  open-turn
  $:  id=@  origin=@  at=@da  trigger=@tas
      model=(unit attempt)  tools=(map @t tool)
      times=(unit timing)  retry-of=(unit @)
  ==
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
  =/  entry  (trace-admission log)
  ?~  first.entry  ~
  =/  input  u.first.entry
  ?~  retry.entry
    =/  id  (run-key our.bowl sid id.input at.input)
    `[id origin at.input -.source.input ~ ~ ~ ~]
  ::  Native retry markers have no timestamp. After reload, measure from the
  ::  first observation of this execution; scheduled receipts retain theirs.
  =/  run  (retry-turn bowl sid input u.retry.entry hands original.entry)
  `run(origin origin)
++  failed-turn
  |=  view=stored-view:h
  ?&  ?=(~ pending.view)  =(~ wait.view)
      |(?=(^ err.view) ?=(^ cancelled.view))
  ==
+$  admission
  $:  first=(unit admitted-input:h)  retry=(unit @ud)
      original=(unit admitted-input:h)  slice=(list event:h)
  ==
++  trace-admission
  |=  log=(list event:h)
  ^-  admission
  ?~  log  *admission
  ?:  ?=(%input-admitted -.i.log)  *admission
  ?.  ?=(?(%retried %input-received) -.i.log)  $(log t.log)
  ?:  &(?=(%input-received -.i.log) !?=(%poke -.source.input.i.log))
    [`input.i.log ~ `input.i.log ~]
  ::  After a clock loss, distinguish an input that joined active work from
  ::  one that started it, and a pending retry poke from an actual restart.
  =/  events  (flop `(list event:h)`log)
  =|  view=stored-view:h
  =|  latest=(unit admitted-input:h)
  =|  first=(unit admitted-input:h)
  =|  retry=(unit @ud)
  =|  original=(unit admitted-input:h)
  =|  slice=(list event:h)
  |-
  ^-  admission
  ?~  events  [first retry original slice]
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
  =?  original  starts  latest
  =?  slice  |(starts restarted)  t.events
  =?  first  |(starts restarted)  latest
  =?  retry  |(starts restarted)  ?:(restarted `revision.view ~)
  $(events t.events, view (fold:hl i.events view))
++  retry-turn
  |=  $:  =bowl:gall  sid=@t  input=admitted-input:h  revision=@ud
          hands=state:hh  original=(unit admitted-input:h)
      ==
  ^-  open-turn
  =/  origin  (run-key our.bowl sid id.input at.input)
  =/  initial  (fall original input)
  =/  link  (run-key our.bowl sid id.initial at.initial)
  ::  Scheduled retries reserve a fresh, durable publication identity.
  =/  receipt  (~(get by active.hands) sid)
  =/  obs  (biff receipt |=(key=input-id:h (~(get by observations.hands) key)))
  ?:  &(?=(%hand -.source.input) ?=(^ obs) ?=(^ receipt) !=(u.receipt id.input))
    [(run-key our.bowl sid u.receipt at.u.obs) origin at.u.obs %hand ~ ~ ~ `link]
  =/  id  (max 1 (end [3 16] (sham [%retry origin revision])))
  [id origin now.bowl -.source.input ~ ~ ~ `link]
++  elapsed
  |=  [start=@da finish=@da]
  (milliseconds (sub finish start))
++  milliseconds
  |=  duration=@dr
  (numb:enjs:format (div (mul 1.000 duration) ~s1))
::  Settlement runs before the terminal fact advances the clocks. Include
::  the current wait there, and commit it only when a phase ends.
++  account
  |=  [run=open-turn now=@da]
  ^-  open-turn
  ?~  times.run  run
  ?^  model.run
    =/  spent  (sub now start.u.model.run)
    run(model-time.u.times (add model-time.u.times.run spent))
  ?~  tools.run  run
  ::  All outstanding tools in the batch share the same dispatch time.
  =/  spent  (sub now start.q.n.tools.run)
  run(tool-time.u.times (add tool-time.u.times.run spent))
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
    (weld (stage bowl sid [key key at.obs %hand ~ ~ ~ ~] 'queued' 0 key ~) out)
  %+  roll  ~(tap in (~(dif in old) new))
  |=  [id=input-id:h out=_cards]
  =/  retained  (~(get by observations.after) id)
  ?.  |(?=(~ retained) ?=(%cancelled phase.u.retained))  out
  =/  obs  (~(got by observations.before) id)
  =/  sid  sid:(~(got by bindings.before) binding.obs)
  =/  key  (run-key our.bowl sid id at.obs)
  [(tell bowl sid %info (identified 'harness.run.withdrawn' key) ~[(trace-field key)]) out]
++  schedule-start
  |=  $:  =bowl:gall  job=schedule:cr  input=input-id:h  advanced=schedule:cr
          hands=state:hh  wake=(unit @da)  timer=?  ready=?
      ==
  ^-  card:agent:gall
  =*  sid  run-sid.job
  =*  due  next.job
  =/  key  (run-key our.bowl sid input now.bowl)
  =/  data=log-data:l
    :~  (trace-field key)  ['schedule' %s (scot %uv (sham sid))]
        ['due_ms' (stamp:j due)]  ['started_ms' (stamp:j now.bowl)]
        ['lateness_ms' (elapsed due now.bowl)]
        ['occurrence' %s (scot %uv input)]
        ['wake_reason' %s ?:(timer 'timer' 'maintenance')]
        ['default_preflight_passed' %b ready]
        ['state_after' %s state.advanced]
    ==
  =?  data  ?=(^ wake)  [['wake_ms' (stamp:j u.wake)] data]
  =?  data  =(%active state.advanced)  [['next_due_ms' (stamp:j next.advanced)] data]
  =?  data  ?=(^ last.job)
    =/  previous  (~(get by observations.hands) u.last.job)
    =.  data  [['previous_input' %s (scot %uv u.last.job)] data]
    ?~(previous data [['previous_admitted_ms' (stamp:j at.u.previous)] data])
  %:  tell  bowl  sid  %info  (identified 'harness.schedule.started' key)
    data
  ==
::  Compare committed schedules, including edits from tools and automatic
::  pauses. A normal advance already has its own start record.
::
++  schedule-changes
  |=  [=bowl:gall before=schedules:cr after=schedules:cr]
  ^-  (list card:agent:gall)
  =/  ids  (~(uni in ~(key by before)) ~(key by after))
  %+  murn  ~(tap in ids)
  |=  id=@uv
  ^-  (unit card:agent:gall)
  =/  old  (~(get by before) id)
  =/  new  (~(get by after) id)
  ?:  =(old new)  ~
  =/  job  ?~(new (need old) u.new)
  ?.  =(%prompt kind.job)  ~
  =/  action=@t
    ?~  old  'created'
    ?~  new  'deleted'
    ?:  !=(last.u.old last.u.new)  'advanced'
    ?:  !=(state.u.old state.u.new)  state.u.new
    'edited'
  ?:  =('advanced' action)  ~
  =/  key  (scot %uv (sham run-sid.job))
  =/  data=log-data:l  ~[['action' %s action] ['schedule' %s key]]
  =?  data  ?=(^ old)  [['previous_state' %s state.u.old] data]
  =?  data  ?=(^ new)  [['state_after' %s state.u.new] data]
  =?  data  &(?=(^ new) =(%active state.u.new))
    [['next_due_ms' (stamp:j next.u.new)] data]
  `(local-log bowl %info (cat 3 'harness.schedule.changed ' key) data)
+$  delays  (map @t [due=@da reason=?(%adapter-down %busy %ledger-full)])
++  schedule-delays
  |=  [=bowl:gall before=delays after=delays]
  ^-  (list card:agent:gall)
  ::  The same overdue job can be polled every 30 seconds.
  %+  murn  ~(tap by after)
  |=  [sid=@t due=@da reason=@tas]
  ^-  (unit card:agent:gall)
  ?:  =(`[due reason] (~(get by before) sid))  ~
  =/  key  (sham sid)
  :-  ~
  %:  local-log  bowl  %info  (identified 'harness.schedule.deferred' key)
    :~  ['schedule' %s (scot %uv key)]  ['due_ms' (stamp:j due)]
        ['reason' %s reason]
    ==
  ==
++  scheduler-loaded
  |=  [=bowl:gall source=@t jobs=schedules:cr ready=?]
  ^-  card:agent:gall
  =/  active  (skim ~(val by jobs) |=(j=schedule:cr =(%active state.j)))
  =/  due  (skim active |=(j=schedule:cr (lte next.j now.bowl)))
  %:  local-log  bowl  %info  'harness.scheduler.loaded'
    :~  ['source' %s source]  ['loaded_ms' (stamp:j now.bowl)]
        ['default_preflight_passed' %b ready]
        ['active_schedules' (numb:enjs:format (lent active))]
        ['due_schedules' (numb:enjs:format (lent due))]
    ==
  ==
::  +schedule-control: a requested pause or activation of a schedule, and
::  what came of it. A refusal names the gate that refused it.
::
++  schedule-control
  |=  $:  =bowl:gall
          action=?(%pause %activate)
          outcome=?(%applied %noop %refused)
          category=@t
      ==
  ^-  card:agent:gall
  %:  local-log  bowl  %info  'harness.schedule.control'
    ~[['action' %s action] ['outcome' %s outcome] ['category' %s category]]
  ==
++  child-id
  |=  [name=@t id=@ key=*]
  (max 1 (end [3 8] (sham [name id key])))
::  Only log-span-1 goes exclusively to the configured OTEL collector.
::  Never merge diagnostic fields into the companion log (also PostHog).
::
++  credential-failure
  |=  $:  =bowl:gall  run=(unit open-turn)  stage=@t  kind=request-kind:h
          req=@ud  provider=@t  slot=@t  model=@t  message=@t  fallback=@t  status=@ud
      ==
  ^-  (list card:agent:gall)
  ?~  run  ~
  =*  id  id.u.run
  =/  name  'harness.credential.failed'
  =/  data=log-data:l
    :~  ['failure_stage' %s stage]  ['request_kind' %s kind]
        ['provider' %s provider]  ['credential_slot' %s slot]
        ['model' %s model]  ['error_message' %s message]
        ['fallback_reason' %s fallback]
    ==
  =?  data  !=(0 status)  [['http_status' (numb:enjs:format status)] data]
  =/  key  (child-id name id [stage kind req slot model])
  =/  report=span:l  [id key `(root-id id) name now.bowl now.bowl data]
  ~[(~(span logs bowl /telemetry) report)]
::  Only the diagnostic line belongs in telemetry. HTTP and MCP envelopes
::  can contain page content even when the operation failed.
::
++  tool-message
  |=  raw=@t
  ^-  (unit @t)
  =/  chars  (trip (clip:ht raw 512))
  =/  line  (scag (fall (find "\0a" chars) (lent chars)) chars)
  =.  line  (scag (fall (find "\0d" line) (lent line)) line)
  ?~  line  ~
  =/  lower  (cass line)
  =/  sensitive=(list @t)
    :~  '://'  'authorization'  'bearer '  'cookie'  'password'  'secret'
        'api_key'  'api-key'  'api key'  'apikey'  'token'  'sk-'  'private key'
    ==
  ?:  (lien sensitive |=(part=@t ?=(^ (find (trip part) lower))))  ~
  `(crip line)
::  Provider bodies and tool results can echo arbitrary request content.
::  Retain a correlation key even for errors outside the known vocabulary.
::
++  failure-detail
  |=  [stage=@t raw=@t]
  ^-  log-data:l
  =/  data=log-data:l
    :~  ['failure_stage' %s stage]
        ['error_fingerprint' %s (scot %uv (sham raw))]
    ==
  ?:  =('tool' stage)  data
  =/  status  (http-status:failure raw)
  =?  data  !=(0 status)  [['http_status' (numb:enjs:format status)] data]
  ::  A 401 alone cannot distinguish a rejected key from an expired token.
  ::  Only report fixed markers, even if the response echoes the credential.
  =?  data  &(|(=(401 status) =(403 status)) !=('turn' stage))
    =/  has  |=(part=@t (contains:failure raw part))
    =/  hint=@t
      ?:  |((has 'invalid_api_key') (has 'invalid api key'))  'invalid_api_key'
      ?:  |((has 'token_expired') (has 'token expired'))  'token_expired'
      ?:  (has 'insufficient_scope')  'insufficient_scope'
      ''
    ?:(=('' hint) data [['auth_hint' %s hint] data])
  [['error_message' %s (public-message:failure raw)] data]
++  child
  |=  $:  =bowl:gall  sid=@t  id=@  name=@t  key=*  start=@da
          outcome=@t  data=log-data:l  detail=log-data:l
      ==
  ^-  (list card:agent:gall)
  =/  span-id  (child-id name id key)
  =.  data  [['duration_ms' (elapsed start now.bowl)] ['outcome' %s outcome] data]
  =/  report=span:l  [id span-id `(root-id id) name start now.bowl (weld detail data)]
  :~  (~(span logs bowl /telemetry) report)
      (tell bowl sid %info (identified name span-id) [(trace-field id) data])
  ==
++  tool-label
  |=  [call=tool-call:h decode=decoder:bo]
  ^-  label
  =/  known  |((tool-granted:ht name.call ~) ?=(^ (tool-family:ht name.call)))
  ?.  known  ['unknown' '' ~]
  =/  browser  (describe:bo call decode)
  =/  subtool=@t
    ?:  =('call_mcp_tool' name.call)
      ?~(browser 'unknown' (cat 3 'kernel-browser/' op.u.browser))
    ?.  =('tlon' name.call)  ''
    =/  parsed  (de:json:html args.call)
    ?.  ?=([~ %o *] parsed)  'unknown'
    =/  act  (~(get by p.u.parsed) 'action')
    ?.  ?=([~ %s *] act)  'unknown'
    ?:((known-action:tlon-spec p.u.act) p.u.act 'unknown')
  [name.call subtool browser]
::
++  tool-fields
  |=  tag=label
  ^-  log-data:l
  =/  data=log-data:l  ~[['tool' %s name.tag]]
  =?  data  !=('' subtool.tag)  [['subtool' %s subtool.tag] data]
  ?~  browser.tag  data
  (weld (fields:bo u.browser.tag) data)
::
++  browser-handoff
  |=  $:  =bowl:gall  sid=@t  generation=@ud  call=tool-call:h
          start=@da  stage=@tas  status=@tas  phase=@tas
      ==
  ^-  card:agent:gall
  =/  link  (handoff-id:bo sid generation id.call)
  =/  name  ?:((browser-entry-tool:ht name.call) name.call 'unknown')
  =/  line  (identified 'harness.browser.handoff' (sham [link stage status]))
  %:  tell  bowl  sid  %info  line
    :~  ['browser_handoff' %s link]  ['browser_operation' %s name]
        ['stage' %s stage]  ['outcome' %s status]  ['browser_phase' %s phase]
        ['duration_ms' (elapsed start now.bowl)]
    ==
  ==
::
++  tool-result
  |=  [tag=label body=@t]
  ^-  measured:bo
  ?^  browser.tag  (receipt:bo u.browser.tag body)
  ?:  (is-cancelled:hl body)  [%cancelled '' '']
  ?:((is-error:hl body) [%error '' body] [%ok '' ''])
::  Match fixed diagnostic prefixes. Only literal keys can become labels.
::
++  tlon-error-field
  |=  body=@t
  ^-  (unit @t)
  =/  fields=(list @t)
    :~  'action'  'ship'  'group'  'readers'  'writers'  'title'  'name'
        'notebook'  'note_id'  'query'  'cursor'  'offset'  'revision'  'text'
        'club'  'scope'  'target'  'message_id'
    ==
  |-
  ?~  fields  ~
  =/  key  i.fields
  =/  starts  |=(prefix=@t =(prefix (end [3 (met 3 prefix)] body)))
  ?:  (starts (rap 3 'error: invalid_arg(' key ')' ~))  `key
  ?:  (starts (rap 3 'error: missing required argument "' key '"' ~))  `key
  $(fields t.fields)
::
++  classify-tool-error
  |=  body=@t
  ^-  [kind=@t arg=(unit @t)]
  =/  has  |=(part=@t (contains:failure body part))
  ?:  (has 'missing required argument "action"')  ['missing_arg' `'action']
  ?:  (has 'missing required argument "')  ['missing_arg' ~]
  ?:  (has 'invalid argument "')  ['invalid_arg' ~]
  ?:  (has 'invalid arguments')
    ['invalid_arg' ~]
  ?:  ?|  (has 'unknown tlon action')
          (has 'unknown action')
          (has 'unknown permission')
          (has 'unsupported hand tool')
      ==
    ['unknown_action' ~]
  ?:  (has 'invalid_arg(')  ['invalid_arg' ~]
  ?:  ?|  =('rejected: ' (end [3 10] body))
          (has 'not an admin')
          (has 'requires the owner')
          (has 'unauthorized')
          (has 'permission')
      ==
    ['permission_denied' ~]
  ?:  (has 'uncertain')  ['uncertain' ~]
  ?:  |((has 'timed out') (has 'timeout'))  ['timeout' ~]
  ?:  ?|  (has 'already pending')
          (has 'is pending')
          (has 'already settled')
          (has 'already in progress')
          (has 'replaced this one')
          (has 'conflict')
      ==
    ['conflict' ~]
  ?:  |((has 'not found') (has 'no such') (has 'not one of your'))
    ['not_found' ~]
  ?:  |((has 'unavailable') (has 'http error') (has 'upstream') (has 'oversized reply'))
    ['upstream' ~]
  ?:  |((has 'is required') (has 'provide '))
    ['missing_arg' ~]
  ?:  |((has 'expected ') (has 'invalid ') (has 'must be ') (has 'use either'))
    ['invalid_arg' ~]
  ['other' ~]
::  Inspect the final HTTP byte count after login renewal. A summary
::  request can precede its routing fact, so clocks are opened first.
++  dispatched
  |=  [clocks=active cards=(list card:agent:gall)]
  ^-  active
  ?:  =(~ clocks)  ~
  ?~  cards  clocks
  =/  c  i.cards
  ?.  ?=([%pass [%llm @ @ ?(%turn %compaction) ~] %arvo %i %request *] c)
    $(cards t.cards)
  =/  sent=http-card:renew  c
  ?~  body.request.sent  $(cards t.cards)
  =/  req  (slav %ud i.t.t.p.c)
  =/  estimate  (div (add 3 p.u.body.request.sent) 4)
  =/  fields=log-data:l
    :~  ['request_kind' %s i.t.t.t.p.c]
        ['estimated_input_tokens' (numb:enjs:format estimate)]
    ==
  $(cards t.cards, clocks (attempt-fields clocks i.t.p.c req fields))
++  attempt-fields
  |=  [clocks=active sid=@t req=@ud fields=log-data:l]
  ^-  active
  =/  run  (~(get by clocks) sid)
  ?~  run  clocks
  ?~  model.u.run  clocks
  ?.  =(req req.u.model.u.run)  clocks
  (~(put by clocks) sid u.run(metrics.u.model (weld fields metrics.u.model.u.run)))
++  fallback-decision
  |=  [clocks=active sid=@t req=@ud reason=@t]
  ^-  active
  =/  run  (~(get by clocks) sid)
  ?~  run  clocks
  ?~  model.u.run  clocks
  ?.  =(req req.u.model.u.run)  clocks
  =?  reason  &(fallback.u.model.u.run =('not_configured' reason))  'exhausted'
  (~(put by clocks) sid u.run(decision.u.model `reason))
++  model-end
  |=  [=bowl:gall sid=@t run=open-turn req=@ud outcome=@t usage=(unit usage:h) detail=log-data:l]
  ^-  (list card:agent:gall)
  ?~  model.run  ~
  =*  a  u.model.run
  ?.  =(req req.a)  ~
  =/  data=log-data:l
    :~  ['request' (numb:enjs:format req)]
        ['provider' %s (provider-for-url:hp url.a)]
        ['model' %s model.a]
        ['route' %s ?:(fallback.a 'fallback' 'initial')]
    ==
  =.  data  (weld metrics.a data)
  =?  data  ?=(^ decision.a)
    =/  action=@t
      ?:  =('eligible_route' u.decision.a)  'taken'
      ?:  =('images_refused' u.decision.a)  'retry_without_images'
      'skipped'
    [['fallback_decision' %s action] ['fallback_reason' %s u.decision.a] data]
  =?  data  ?=(^ usage)
    %+  weld  data
    :~  ['prompt_tokens' (numb:enjs:format prompt.u.usage)]
        ['completion_tokens' (numb:enjs:format completion.u.usage)]
    ==
  =?  detail  !=(~ detail)  [['credential_slot' %s slot.a] detail]
  (child bowl sid id.run 'harness.model.attempt' req start.a outcome data detail)
++  tool-end
  |=  $:  =bowl:gall  sid=@t  id=@  call-id=@t  t=tool
          body=(unit @t)
      ==
  ^-  (list card:agent:gall)
  =/  result=measured:bo
    ?~(body [%cancelled '' ''] (tool-result tag.t u.body))
  =*  status  status.result
  =*  handle  handle.result
  =/  outcome=@t
    ?:  (failed:bo status)  'error'
    ?:  =(%ok status)  'success'
    status
  =/  data  (tool-fields tag.t)
  =?  data  ?=(^ browser.tag.t)  [['browser_result' %s status] data]
  =?  data  !=('' handle)  [['browser_session' %s handle] data]
  =?  data  !=('' link.t)  [['browser_handoff' %s link.t] data]
  =?  data  !=('' model.t)  [['model' %s model.t] data]
  =?  data  =('error' outcome)
    =/  [kind=@t arg=(unit @t)]
      ?.  =(%error status)  [status ~]
      (classify-tool-error (fall body ''))
    =?  arg  ?&  =('tlon' name.tag.t)
                   ?=(?(%'invalid_arg' %'missing_arg' %'unknown_action') kind)
               ==
      (tlon-error-field (fall body ''))
    =.  data  [['error_kind' %s kind] data]
    ?~(arg data [['arg' %s u.arg] data])
  =/  detail
    ?.  =('error' outcome)  ~
    =/  fields  (failure-detail 'tool' (fall body ''))
    =/  message  (tool-message diagnostic.result)
    ::  Older %logs agents only export the span. The companion execution
    ::  log goes to PostHog on every version and must stay free of detail.
    :*  ['otel_log_event' %s 'harness.tool.error']
        (session-field sid)
        ?~(message fields [['error_message' %s u.message] fields])
    ==
  (child bowl sid id 'harness.tool.execution' [req.t call-id] start.t outcome data detail)
++  compaction-info
  |=  [log=(list event:h) req=@ud]
  ^-  [reason=@t before=@ud]
  =|  plan=(unit compaction-plan:h)
  =/  overflow=?  |
  |-
  ?~  log
    =/  reason=@t
      ?~  plan  ?:(overflow 'size_recovery' 'threshold')
      ?^  command.u.plan  'manual'
      ?:(overflow 'size_recovery' 'threshold')
    [reason ?~(plan 0 input.u.plan)]
  ::  Input can join a pending summary. A fallback inherits the plan
  ::  with a fresh request ID, and another plan may already follow it.
  ?:  &(?=(^ plan) ?=(?(%input-received %input-admitted %retried) -.i.log))
    $(log ~)
  =?  plan  &(?=(~ plan) ?=(%compaction-planned -.i.log) (lte req.i.log req))
    `plan.i.log
  =?  plan  &(?=(~ plan) ?=(%lcm-planned -.i.log) (lte req.i.log req))
    `checkpoint.plan.i.log
  =?  overflow  &(?=(%llm-failed -.i.log) (oversized:failure err.i.log))
    &
  $(log t.log)
++  compaction-completed
  |=  $:  =bowl:gall  sid=@t  run=(unit open-turn)  log=(list event:h)
          req=@ud  summary=@t  usage=(unit usage:h)
      ==
  ^-  (list card:agent:gall)
  =/  [reason=@t before=@ud]  (compaction-info log req)
  =/  after=@ud  (div (add 3 (met 3 summary)) 4)
  =/  dur=@ud
    ?~  run  0
    ?~  model.u.run  0
    ?.  =(req req.u.model.u.run)  0
    (div (mul 1.000 (sub now.bowl start.u.model.u.run)) ~s1)
  =/  data=log-data:l
    :~  ['request' (numb:enjs:format req)]
        ['reason' %s reason]
        ['before_tokens' (numb:enjs:format before)]
        ['after_tokens' (numb:enjs:format after)]
        ['duration_ms' (numb:enjs:format dur)]
    ==
  =?  data  ?=(^ usage)
    %+  weld  data
    :~  ['prompt_tokens' (numb:enjs:format prompt.u.usage)]
        ['completion_tokens' (numb:enjs:format completion.u.usage)]
    ==
  =?  data  ?=(^ run)  [(trace-field id.u.run) data]
  ~[(tell bowl sid %info 'harness.compaction.completed' data)]
::  Consume the same ordered facts that the head publishes to session watchers.
::  Synchronous tools begin and finish in one Gall event and have zero elapsed time.
++  track
  |=  $:  =bowl:gall  clocks=active  before=(map @t session:h)  after=(map @t session:h)
          cards=(list card:agent:gall)  resolve=resolver  decode=decoder:bo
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
    (advance bowl clocks sid.update event.update (~(get by after) sid.update) decode)
  $(cards t.cards, clocks next, out (weld (flop more) out))
++  advance
  |=  [=bowl:gall clocks=active sid=@t e=event:h session=(unit session:h) decode=decoder:bo]
  ^-  [(list card:agent:gall) active]
  =/  prior  (~(get by clocks) sid)
  ?:  ?=(%input-received -.e)
    =/  id  (run-key our.bowl sid id.input.e at.input.e)
    ?:  &(?=(^ prior) =(origin.u.prior id))  [~ clocks]
    =/  times=timing  [(sub now.bowl at.input.e) ~s0 ~s0]
    =/  run=open-turn  [id id at.input.e -.source.input.e ~ ~ `times ~]
    :-  (stage bowl sid run 'admitted' 1 id ~[['queue_ms' (elapsed at.input.e now.bowl)]])
    (~(put by clocks) sid run)
  ?:  ?=(?(%checkpoint-completed %compaction-completed) -.e)
    =/  log=(list event:h)  ?~(session ~ log.u.session)
    =/  [req=@ud summary=@t usage=(unit usage:h)]
      ?-  -.e
        %checkpoint-completed  [req.e summary.e `usage.e]
        %compaction-completed  [req.e summary.e ~]
      ==
    =/  comp  (compaction-completed bowl sid prior log req summary usage)
    ?~  prior  [comp clocks]
    =/  attempt-cards  (model-end bowl sid u.prior req 'success' usage ~)
    =/  run  (account u.prior now.bowl)
    [(weld attempt-cards comp) (~(put by clocks) sid run(model ~))]
  ?~  prior  [~ clocks]
  =/  run  u.prior
  =/  done  (~(del by clocks) sid)
  ?+  -.e  [~ clocks]
      %llm-routed
    =/  fallback=?
      ?~  model.run  |
      |(fallback.u.model.run !=([url model]:config.e [url model]:u.model.run))
    =.  run  (account run now.bowl)
    =/  a=attempt
      [req.e now.bowl url.config.e model.config.e (credential-for-config:auth config.e) fallback ~ ~]
    =/  rank  (add 2 (mul 2 req.e))
    =/  operation  (child-id 'harness.model.attempt' id.run req.e)
    :-  %:  stage  bowl  sid  run  'waiting_on_model'  rank  operation
          ~[['provider' %s (provider-for-url:hp url.a)] ['model' %s model.a]]
        ==
    (~(put by clocks) sid run(model `a))
      %llm-completed
    =/  active-model=@t  ?~(model.run '' model.u.model.run)
    =/  out  (model-end bowl sid run req.e ?:(=(%error stop.e) 'response' 'success') `usage.e ~)
    ?.  &(?=(%assistant -.item.e) ?=(^ calls.item.e))  [out done]
    =.  run  (account run now.bowl)
    =.  model.run  ~
    =.  tools.run
      %+  roll  `(list tool-call:h)`calls.item.e
      |=  [c=tool-call:h acc=(map @t tool)]
      (~(put by acc) id.c [req.e now.bowl (tool-label c decode) active-model ''])
    =/  rank  (add 3 (mul 2 req.e))
    =.  out
      %+  roll  ~(tap by tools.run)
      |=  [[call-id=@t t=tool] cards=_out]
      =/  operation  (child-id 'harness.tool.execution' id.run [req.t call-id])
      =/  data  (tool-fields tag.t)
      (weld (stage bowl sid run 'waiting_on_tool' rank operation data) cards)
    [out (~(put by clocks) sid run)]
      %tool-requested-2
    ?.  (browser-entry-tool:ht name.e)  [~ clocks]
    =/  entry  (~(get by tools.run) call-id.e)
    ?~  entry  [~ clocks]
    =/  link  (handoff-id:bo sid generation.e call-id.e)
    =.  tools.run  (~(put by tools.run) call-id.e u.entry(link link))
    [~ (~(put by clocks) sid run)]
      %tool-completed
    =/  entry  (~(get by tools.run) call-id.e)
    ?~  entry  [~ clocks]
    :-  (tool-end bowl sid id.run call-id.e u.entry `body.e)
    =/  remaining  (~(del by tools.run) call-id.e)
    =?  run  ?=(~ remaining)  (account run now.bowl)
    (~(put by clocks) sid run(tools remaining))
      %cancelled
    =/  out=(list card:agent:gall)
      ?~(model.run ~ (model-end bowl sid run req.u.model.run 'cancelled' ~ ~))
    =/  pending  ~(tap by tools.run)
    |-
    ^-  [(list card:agent:gall) active]
    ?~  pending  [out done]
    =/  more  (tool-end bowl sid id.run p.i.pending q.i.pending ~)
    $(pending t.pending, out (weld more out))
      ?(%llm-failed %compaction-failed)
    =/  [raw=@t stage=@t usage=(unit usage:h)]
      ?-  -.e
        %llm-failed  [err.e 'inference' ~]
        %compaction-failed  [err.e 'compaction' `usage.e]
      ==
    =/  detail  (failure-detail stage raw)
    :-  (model-end bowl sid run req.e kind:(describe:failure raw) usage detail)
    ::  Size recovery dispatches a checkpoint in this same event.
    ?.  ?&  ?=(%llm-failed -.e)  ?=(^ session)
            ?=([[%llm-routed *] [%lcm-planned *] *] log.u.session)
        ==
      done
    =.  run  (account run now.bowl)
    (~(put by clocks) sid run(model ~))
    ?(%halted %command-completed)  [~ done]
  ==
++  address-surface
  |=  address=@t
  ^-  @t
  =/  slashes=@ud
    (lent (skim (trip address) |=(c=@tD =(c '/'))))
  ?:  =('dm/' (end [3 3] address))
    ?:((lte slashes 1) 'dm' 'thread')
  ?:  =('club/' (end [3 5] address))  'club'
  ?:  ?|  =('chat/' (end [3 5] address))
          =('heap/' (end [3 5] address))
          =('diary/' (end [3 6] address))
          =('notes/' (end [3 6] address))
      ==
    ?:((lte slashes 2) 'group' 'thread')
  'group'
++  turn-surface-role
  |=  [our=@p is-owner=$-(@p ?) input=(unit admitted-input:h) scheduled=?]
  ^-  [surface=@t actor-role=@t is-subagent=?]
  ?~  input  ['internal' 'system' |]
  =*  src  source.u.input
  =/  surface=@t
    ?+  -.src  'internal'
      %acp  'acp'
      %hand  (address-surface address.src)
    ==
  =/  is-sub=?  ?=(%subagent -.src)
  =/  role=@t
    ?:  scheduled  'system'
    ?-  -.src
      ?(%subagent %rehearsal)  'subagent'
      %peer  'peer'
      ?(%timer %webhook %work)  'system'
      ?(%acp %poke)  'owner'
        %hand
      ::  Tlon records the speaker on the hand observation. The admitted
      ::  input's optional ship is unset on this path.
      =/  actor  ?:(=('tlon' hand.src) (slaw %p actor.src) actor.u.input)
      ?~  actor  'system'
      ?:  =(our u.actor)  'system'
      ?:  (is-owner u.actor)  'owner'
      'member'
    ==
  [surface role is-sub]
+$  browser-stats
  [calls=@ud handoffs=@ud errors=@ud unresolved=@ud unknown=@ud]
++  turn-rollup
  |=  [log=(list event:h) result=outcome:h joined=? decode=decoder:bo]
  ^-  [prompt=@ud completion=@ud attempts=@ud tool-errors=@ud recovery=@t stats=browser-stats]
  =/  slice=(list event:h)
    =|  acc=(list event:h)
    |-
    ?~  log  acc
    ::  A joined input or pending retry is not an execution boundary.
    ?:  |(?=(%retried -.i.log) &(joined ?=(%input-received -.i.log)))
      (weld slice:(trace-admission log) acc)
    ?:  ?=(?(%input-received %input-admitted) -.i.log)  acc
    $(log t.log, acc [i.log acc])
  =|  prompt=@ud
  =|  completion=@ud
  =|  routed=@ud
  =|  done=@ud
  =|  tool-errors=@ud
  =|  stats=browser-stats
  =|  calls=(map @t label)
  =|  per-tool=(map [@t @t @t] [errors=@ud recovered=?])
  |-
  ?~  slice
    =/  attempts=@ud  ?:((gth routed 0) routed done)
    =/  recovery=@t
      ?:  =(0 tool-errors)  'none'
      ?:  ?=(?(%failure %cancelled) -.result)  'terminal'
      =/  unrecovered=(list [errors=@ud recovered=?])
        (skim ~(val by per-tool) |=([e=@ud r=?] &((gth e 0) !r)))
      ?:  =(~ unrecovered)  'self_recovered'
      ?:  (lien unrecovered |=([e=@ud *] (gte e 2)))  'repeated_abandoned'
      'abandoned'
    [prompt completion attempts tool-errors recovery stats]
  =*  e  i.slice
  ?+  -.e  $(slice t.slice)
      %llm-routed
    $(slice t.slice, routed +(routed))
      %llm-completed
    =.  prompt  (add prompt prompt.usage.e)
    =.  completion  (add completion completion.usage.e)
    =.  done  +(done)
    ?.  ?=(%assistant -.item.e)  $(slice t.slice)
    =^  fresh  stats
      =/  rest  calls.item.e
      |-
      ^-  [_calls browser-stats]
      ?~  rest  [calls stats]
      =*  c  i.rest
      =/  tag  (tool-label c decode)
      =.  calls  (~(put by calls) id.c tag)
      ?~  browser.tag  $(rest t.rest)
      =.  calls.stats  +(calls.stats)
      =?  handoffs.stats  =(%handoff family.u.browser.tag)  +(handoffs.stats)
      $(rest t.rest)
    $(slice t.slice, calls fresh)
      %llm-failed
    $(slice t.slice, done +(done))
      %checkpoint-completed
    $(slice t.slice, prompt (add prompt prompt.usage.e), completion (add completion completion.usage.e), done +(done))
      %compaction-failed
    $(slice t.slice, prompt (add prompt prompt.usage.e), completion (add completion completion.usage.e), done +(done))
      %tool-completed
    =/  tag=label  (~(gut by calls) call-id.e ['unknown' '' ~])
    =/  result  (tool-result tag body.e)
    =/  key  [name.tag subtool.tag ?~(browser.tag '' handle.u.browser.tag)]
    =/  prev=[errors=@ud recovered=?]  (~(gut by per-tool) key [0 |])
    =/  pending  &((gth errors.prev 0) !recovered.prev)
    ?:  (failed:bo status.result)
      =?  stats  ?=(^ browser.tag)
        stats(errors +(errors.stats), unresolved ?:(pending unresolved.stats +(unresolved.stats)))
      %=  $
        slice        t.slice
        tool-errors  +(tool-errors)
        per-tool     (~(put by per-tool) key [+(errors.prev) |])
      ==
    =?  unknown.stats  ?=(?(%unknown %uncertain) status.result)  +(unknown.stats)
    ::  A projected receipt or an unrecognized MCP call cannot prove recovery.
    ?.  &(pending =(%ok status.result) !=('unknown' subtool.tag) !=('unknown' name.tag))
      $(slice t.slice)
    =?  unresolved.stats  ?=(^ browser.tag)  (dec unresolved.stats)
    $(slice t.slice, per-tool (~(put by per-tool) key [errors.prev &]))
  ==
++  native-root
  |=  $:  =bowl:gall  sid=@t  log=(list event:h)  resolve=resolver
          acp-waiting=?  is-owner=$-(@p ?)  decode=decoder:bo
      ==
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
  (settled bowl sid log u.run u.result | is-owner decode)
++  execution
  |=  $:  =bowl:gall  sid=@t  log=(list event:h)
          result=outcome:h  source=?(%acp %hand)  scheduled=?
          resolve=resolver  is-owner=$-(@p ?)  decode=decoder:bo
      ==
  ^-  (list card:agent:gall)
  =/  run  (resolve sid log)
  ?~  run  ~
  ?.  =(source trigger.u.run)  ~
  (settled bowl sid log u.run result scheduled is-owner decode)
++  settled
  |=  $:  =bowl:gall  sid=@t  log=(list event:h)  run=open-turn
          result=outcome:h  scheduled=?  is-owner=$-(@p ?)  decode=decoder:bo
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
  =/  [surface=@t actor-role=@t is-subagent=?]
    (turn-surface-role our.bowl is-owner (current-input:admin log) scheduled)
  =/  totals  (turn-rollup log result !=(id.run origin.run) decode)
  =*  stats  stats.totals
  =/  data=log-data:l
    :~  ['harness_commit' %s ?~(build 'unknown' -.build)]
        ['trigger' %s ?:(scheduled %scheduled trigger.run)]
        ['schedule' %s ?:(scheduled (scot %uv (sham sid)) '')]
        ['execution' %s -.result]
        ['reason' %s reason]
        ['duration_ms' (elapsed at.run now.bowl)]
        ['surface' %s surface]
        ['actor_role' %s actor-role]
        ['is_subagent' %b is-subagent]
        ['total_prompt_tokens' (numb:enjs:format prompt.totals)]
        ['total_completion_tokens' (numb:enjs:format completion.totals)]
        ['model_attempts' (numb:enjs:format attempts.totals)]
        ['tool_errors' (numb:enjs:format tool-errors.totals)]
        ['tool_recovery' %s recovery.totals]
    ==
  =?  data  (gth calls.stats 0)
    :*  ['browser_calls' (numb:enjs:format calls.stats)]
        ['browser_handoffs' (numb:enjs:format handoffs.stats)]
        ['browser_errors' (numb:enjs:format errors.stats)]
        ['browser_unresolved' (numb:enjs:format unresolved.stats)]
        ['browser_unknown' (numb:enjs:format unknown.stats)]
        data
    ==
  =?  data  ?=(^ retry-of.run)
    [['retry_of_trace_id' q:(trace-field u.retry-of.run)] data]
  =/  times  times:(account run now.bowl)
  =?  data  ?=(^ times)
    :*  ['queue_ms' (milliseconds queue.u.times)]
        ['model_ms' (milliseconds model-time.u.times)]
        ['tool_wait_ms' (milliseconds tool-time.u.times)]
        data
    ==
  =?  data  ?=([[%llm-completed *] *] log)
    [['request' (numb:enjs:format req.i.log)] data]
  =/  root-data
    ?.  ?=(%failure -.result)  data
    (weld (failure-detail 'turn' reason.result) data)
  =/  root  (root-span bowl id at.run root-data)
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
++  approval-requested
  |=  [=bowl:gall kind=@t surface=@t]
  ^-  card:agent:gall
  %:  local-log  bowl  %info  'harness.approval.requested'
    ~[['kind' %s kind] ['surface' %s surface]]
  ==
++  approval-resolved
  |=  [=bowl:gall kind=@t decision=@t opened=@da]
  ^-  card:agent:gall
  %:  local-log  bowl  %info  'harness.approval.resolved'
    :~  ['kind' %s kind]
        ['decision' %s decision]
        ['wait_ms' (elapsed opened now.bowl)]
    ==
  ==
++  input-refused
  |=  [=bowl:gall reason=@t surface=@t]
  ^-  card:agent:gall
  %:  local-log  bowl  %info  'harness.input.refused'
    ~[['reason' %s reason] ['surface' %s surface]]
  ==
++  adapter-rejected
  |=  [=bowl:gall hook=@t]
  ^-  card:agent:gall
  (local-log bowl %warn 'harness.adapter.rejected' ~[['hook' %s hook]])
++  heartbeat
  |=  [=bowl:gall data=log-data:l]
  ^-  card:agent:gall
  (local-log bowl %info 'harness.heartbeat' data)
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
  |=  [=bowl:gall source=?(%command %acp %hosted) reset=@ud refused=@ud]
  ^-  card:agent:gall
  ::  A reset spans every conversation, so it names none.
  =/  data=log-data:l
    :~  ['source' %s source]
        ['conversations_reset' (numb:enjs:format reset)]
        ['default_refused' (numb:enjs:format refused)]
    ==
  (local-log bowl %info 'harness.models.reset' data)
--
