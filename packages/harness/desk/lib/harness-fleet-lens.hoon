::  Owner-only read-through projection. A room disappears with its seat,
::  an old permission epoch cannot be queried, and a literal command with
::  no model admission never gets an inspect button. No second transcript.
/-  h=harness, hh=harness-hand, store=harness-store, vf=harness-fleet,
    t=harness-tlon, w=harness-rooms
/+  auth=harness-auth, providers=harness-fleet-providers
/+  timers=harness-schedule, rooms=harness-tlon-rooms, tasks=harness-room-tasks
/+  report=harness-run-report, lens=harness-tlon-lens, hand=harness-hand,
    policy=harness-tlon-policy, fleet=harness-fleet, j=harness-provider-wire
|%
+$  source
  [head=current-state:store spec=profile:vf room=(unit seat:w)]
+$  record  [sid=@t obs=observation:hh]
+$  row  [at=@da id=@uv active=? entry=json]
++  local-id
  |=  id=@uv
  ^-  @t
  (cat 3 'virtual-' (scot %uv id))
++  dest
  |=  layer=source
  ^-  destination:t
  ?~  room.layer  [%dm moon.spec.layer ~]
  [%channel ch.u.room.layer ~]
::  Reconstruct the public parent from the binding rather than from a
::  client hint or transcript. Session ids stay local. For DMs the stamp
::  after the slash is the original message's @da, as it is for channels.
++  parent
  |=  [layer=source sid=@t]
  ^-  json
  ?~  bound=(~(get by bindings.hands.head.layer) sid)  ~
  =/  addr  address.u.bound
  =/  prefix
    ?~  room.layer  'dm:'
    (cat 3 (address:policy (dest layer)) '/')
  =/  size  (met 3 prefix)
  ?.  =(prefix (end [3 size] addr))  ~
  =/  tail  (rsh [3 size] addr)
  ?:  =('' tail)  ~
  =/  stamp
    ?^  room.layer  (slaw %da tail)
    ?~  parts=(rush (cat 3 '/' tail) stap)  ~
    ?.  ?=([@ @ ~] u.parts)  ~
    (slaw %da i.t.u.parts)
  ?~  stamp  ~
  [%s (scot %ud u.stamp)]
++  admitted
  |=  [layer=source id=@uv]
  ^-  (unit record)
  =*  hands  hands.head.layer
  ?~  obs=(~(get by observations.hands) id)  ~
  ?~  binding=(~(get by bindings.hands) binding.u.obs)  ~
  ?.  enabled.u.binding  ~
  =/  sid  sid.u.binding
  ?.  ?~  room.layer
        =/  job  (for-session:timers schedules.head.layer sid)
        =/  source  ?~(job sid sid.u.job)
        ?~  ctx=(~(get by viewed.spec.layer) source)  |
        ?&  =('virtual' hand.u.binding)
            =(epoch.spec.layer epoch.u.ctx)
            (subject-allowed:fleet spec.layer subject.u.ctx)
        ==
      =('workspace' hand.u.binding)
    ~
  `[sid u.obs]
::  A retry of scheduled work resumes the request without repeating
::  the prompt or its tools. In the event journal each %retried starts
::  a separate attempt. Pair those boundaries with the scheduler's
::  deterministic publication ids. Never append a fabricated admission.
+$  span  [size=@ud end=(list event:h)]
+$  frame  [id=@uv input=admitted-input:h =span]
++  frames
  |=  [clock=(unit @t) log=(list event:h) target=(unit @uv)]
  ^-  (list frame)
  =/  found=(list frame)  ~
  =/  later=(list span)  ~
  =/  boundary  log
  =/  size=@ud  0
  =|  command=(unit @uv)
  =/  requested=?  |
  |-  ^-  (list frame)
  ?:  |(?=(~ log) ?=(%context-reset -.i.log))  found
  ?:  &(?=(^ clock) ?=(%retried -.i.log))
    $(log t.log, later [[+(size) boundary] later], boundary t.log, size 0)
  ::  A local /status, /work or memory change is also journalled.
  ::  Exclude only an attested command receipt for that input. Never
  ::  classify by a leading slash, and keep a model-backed compaction.
  ?:  ?=(%command-completed -.i.log)
    $(log t.log, size +(size), command `input-id.i.log)
  ?:  ?=(%llm-requested -.i.log)
    $(log t.log, size +(size), requested &)
  ?.  ?=(%input-received -.i.log)  $(log t.log, size +(size))
  =*  seed  input.i.log
  ?:  &(!requested =(command `id.seed))
    $(log t.log, later ~, boundary t.log, size 0, command ~, requested |)
  =/  group=(list frame)
    =/  acc=(list frame)  ~[[id.seed seed +(size) boundary]]
    ?~  clock  acc
    |-  ^-  (list frame)
    ?~  later  acc
    ?>  ?=(^ acc)
    =/  next  (input-id:hand u.clock (retry-event:timers id.i.acc))
    $(later t.later, acc [[next seed i.later] acc])
  ?~  target
    =.  found  (weld found group)
    ?:  (gte (lent found) 24)  (scag 24 found)
    $(log t.log, later ~, boundary t.log, size 0, command ~, requested |)
  =/  selected  (skim group |=(r=frame =(u.target id.r)))
  ?^  selected  selected
  $(log t.log, later ~, boundary t.log, size 0, command ~, requested |)
++  entries
  |=  [layer=source sid=@t log=(list event:h) target=(unit @uv)]
  ^-  (list frame)
  =/  clock  (for-session:timers schedules.head.layer sid)
  (frames ?~(clock ~ `sid) log target)
++  lookup
  |=  [layer=source id=@uv]
  ^-  (unit frame)
  ?~  found=(admitted layer id)  ~
  ?~  session=(~(get by sessions.head.layer) sid.u.found)  ~
  =/  results  (entries layer sid.u.found log.u.session `id)
  ?~(results ~ `i.results)
++  has-input
  |=  [layer=source id=@uv]
  ^-  ?
  ?=(^ (lookup layer id))
++  trigger-event
  |=  [bowl=bowl:gall layer=source entry=record]
  ^-  @t
  =*  event  event.obs.entry
  ?~  room.layer  event
  ?~  bound=(~(get by bindings.hands.head.layer) sid.entry)  event
  ?~  route=(route:tasks u.room.layer sid.entry address.u.bound)  event
  (origin:~(. rooms bowl) u.room.layer parent.u.route actor.obs.entry event at.obs.entry)
::  Activity is an owner-only view. Follow the last recorded dispatch in
::  this attempt, as the shared report does. Never label an undispatched
::  turn with a previous attempt or the bot's settings at inspection time.
::  Project a known route name and model alone. No URL, headers or key.
++  recorded-route
  |=  [size=@ud end=(list event:h)]
  ^-  json
  |-  ^-  json
  ?:  =(0 size)  ~
  ?~  end  ~
  ?.  ?=(%llm-routed -.i.end)  $(size (dec size), end t.end)
  =*  cfg  config.i.end
  =/  slot  (credential-for-config:auth cfg)
  ?.  &(|(=('basic' slot) (supported:providers slot)) (valid:providers model.cfg))  ~
  (pairs:enjs:format ~[['provider' %s slot] ['model' %s model.cfg]])
++  project
  |=  [bowl=bowl:gall layer=source id=@uv refs=(list citation:w)]
  ^-  (unit json)
  ?~  run=(lookup layer id)  ~
  =/  entry  (need (admitted layer id))
  =*  head  head.layer
  =/  silent  (ended-silent:hand hands.head id)
  =/  input  input.u.run
  =?  input  !=(id id.input)  input(id id, at at.obs.entry)
  =*  cut  span.u.run
  =/  base  (project:report silent input end.cut (scag size.cut end.cut) defaults.head)
  =?  base  &(?=(^ room.layer) !=(~ refs))
    =/  seat  (need room.layer)
    =/  addr  address:(~(got by bindings.hands.head) sid.entry)
    ?~  route=(route:tasks seat sid.entry addr)  base
    =/  sources  (citations:~(. rooms bowl) seat parent.u.route refs)
    =/  context  (need (get:j base 'context'))
    =/  prior  (need (get:j context 'sources'))
    ?>  ?=(%a -.prior)
    (put:j base 'context' (put:j context 'sources' [%a (weld sources p.prior)]))
  =/  pub  (~(get by outbox.hands.head) id)
  =?  pub  &(?=(^ room.layer) ?=(^ pub) !=('' external.u.pub))
    `u.pub(external (cat 3 'room/' external.u.pub))
  =/  record  (with-delivery:report base pub)
  =/  keyed  (put:j record 'lensId' [%s (local-id id)])
  =.  keyed  (put:j keyed 'botShip' [%s (scot %p moon.spec.layer)])
  =.  keyed  (put:j keyed 'threadId' (parent layer sid.entry))
  =.  keyed  (put:j keyed 'botRoute' (recorded-route cut))
  =?  keyed  ?=(^ (for-session:timers schedules.head sid.entry))
    =/  id  (rsh [3 (met 3 'schedule-')] sid.entry)
    (put:j keyed 'cron' (pairs:enjs:format ~[['jobId' %s id]]))
  ::  Opening the inspector later must not move the delivery timestamp.
  =/  at  (fall (biff pub settled-at:report) at.obs.entry)
  =/  shown  (preview ?=(^ room.layer) text.obs.entry)
  =/  trigger  (trigger-event bowl layer entry)
  `(payload:lens moon.spec.layer keyed (dest layer) obs.entry(text shown, event trigger) at)
::  The two steering lines added by +submitted are useful in the
::  inspected context, but should not replace the post in the run list.
++  preview
  |=  [room=? text=@t]
  ^-  @t
  ?.  &(room =('Workspace message from ' (end [3 23] text)))  (preview:report [%user text])
  =/  lines  (trip text)
  =/  left  2
  |-  ^-  @t
  ?:  =(0 left)
    =/  cut  (find "\0aEarlier public messages in this exchange, quoted for context only\0a" lines)
    (preview:report [%user (crip ?~(cut lines (scag u.cut lines)))])
  ?~  end=(find "\0a" lines)  (preview:report [%user text])
  $(lines (slag +(u.end) lines), left (dec left))
++  recent
  |=  [layer=source prior=(list row)]
  ^-  (list row)
  =/  where  (dest layer)
  =/  conversation
    ?:  ?=(%channel -.where)  (address:policy where)
    (scot %p moon.spec.layer)
  %+  roll  ~(tap by sessions.head.layer)
  |=  [[sid=@t session=session:h] acc=_prior]
  %+  roll  (entries layer sid log.session ~)
  |=  [run=frame prior=_acc]
  =/  id  id.run
  ?~  hit=(admitted layer id)  prior
  ::  A retired task journal has no live binding of its own.
  ?.  =(sid sid.u.hit)  prior
  =*  obs  obs.u.hit
  =/  output
    %-  pairs:enjs:format
    :~  ['lensId' %s (local-id id)]
        ['botShip' %s (scot %p moon.spec.layer)]
        ['threadId' (parent layer sid.u.hit)]
        ['botRoute' (recorded-route span.run)]
        ['createdAt' (stamp:report at.obs)]
        ['conversation' %s conversation]
        ['status' %s phase.obs]
        ['ownerListen' %b (owner-listened:hand event.obs)]
        ['scheduled' %b ?=(^ (for-session:timers schedules.head.layer sid.u.hit))]
        ['preview' %s (preview ?=(^ room.layer) text.obs)]
    ==
  =/  active  |(=(%running phase.obs) =(%queued phase.obs))
  [[at.obs id active output] prior]
::  Apply the surface filter before the page limit. A busy main chat
::  cannot push the selected thread's recent runs off the first page.
++  scoped
  |=  [rows=(list row) target=@t]
  ^-  json
  ?:  =('all' target)  (page rows)
  ?.  ?=(^ (slaw %ud target))  [%a ~]
  %-  page
  %+  skim  rows
  |=(r=row =(target (str:j entry.r 'threadId')))
++  page
  |=  rows=(list row)
  ^-  json
  ::  One slow participant must remain inspectable even if many
  ::  teammates have already replied. Retain the whole active cohort.
  =/  live  (lent (skim rows |=(r=row active.r)))
  :-  %a
  %+  turn
    %+  scag  (max 24 live)
    %+  sort  rows
    |=  [a=row b=row]
    ?:  !=(active.a active.b)  active.a
    ?:  =(at.a at.b)  (gth id.a id.b)
    (gth at.a at.b)
  |=(r=row entry.r)
--
