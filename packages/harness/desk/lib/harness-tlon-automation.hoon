::  Steward's automation module, played by the Tlon hand: the owner's Tlon
::  schedules as Steward tasks, and a Steward edit as head schedule actions.
::  Pure; the hand sends the actions and the answers.
/-  t=harness-tlon, cr=harness-cron, sa=steward-automation
/+  p=harness-tlon-policy, calendar=harness-cron, reminder=harness-reminder,
    tz=harness-timezone, schedule=harness-schedule
|%
+$  refusal  [type=action-error:v1:sa message=@t]
::  A Steward schedule as head job arguments, with what the hand keeps of
::  it: the every it was made from, and the zone it remembers for a job the
::  head holds at an offset, which only a new message alone carries over.
::  A schedule timed now has no zone, since the head keeps a zone's name.
+$  timed  [args=json zone=(unit @t) every=(unit cadence:t)]
::  +owned: a schedule Steward mirrors, the owner's own on the Tlon hand.
::  Other hands' schedules and other actors' never leave Harness.
::
++  owned
  |=  [job=schedule:cr owner=@p]
  ^-  ?
  &(=('tlon' hand.job) =((scot %p owner) actor.job))
::
++  project
  |=  [schedules=(map @uv schedule:cr) names=(map @uv task-names:t) owner=@p]
  ^-  (list identified-task:v1:sa)
  %+  sort
    %+  murn  ~(tap by schedules)
    |=  [id=@uv job=schedule:cr]
    ^-  (unit identified-task:v1:sa)
    ?.  (owned job owner)  ~
    `[(scot %uv id) (task job (~(gut by names) id *task-names:t))]
  |=([a=identified-task:v1:sa b=identified-task:v1:sa] (aor id.a id.b))
::
::  +task: what Steward may know of a schedule. Tool grants, fingerprints and
::  run bookkeeping have no task field and stay out. A cancelled or finished
::  job is still a task, shown disabled, so the owner can see and delete it.
::
++  task
  |=  [job=schedule:cr names=task-names:t]
  ^-  task:v1:sa
  ::  A reminder publishes its text without inference. Of OpenClaw's kinds
  ::  that is closest to a system event, not an agent turn.
  =/  kind=@t
    ?:  =(%reminder kind.job)  'systemEvent'
    'agentTurn'
  =/  fail=(unit failure-destination:v1:sa)
    (bind failure.names |=(to=destination:t [`%announce `'tlon' `(target (address:p to)) ~]))
  :*  agent-id=~
      name=?^(name.names name.names (title prompt.job))
      description=description.names
      enabled=`=(%active state.job)
      schedule=`(when job names)
      session-target=~
      wake-mode=~
      payload=`[`kind `prompt.job ~]
      ::  A job that posts nothing runs in the owner's DM, which a task
      ::  that delivers nowhere does not name.
      ^=  delivery
      ?:  =(%none delivery.job)  `[`%none `'tlon' ~ ~ fail]
      `[`%announce `'tlon' `(target destination.job) ~ fail]
      created-at=~
      updated-at=~
  ==
::
::  +when: a job's schedule as Steward shows it. A job made from an every
::  shows that every while it runs the expression the hand made of it.
::
++  when
  |=  [job=schedule:cr names=task-names:t]
  ^-  cron-schedule:v1:sa
  ?:  (once:schedule job)  [%at `next.job]
  =/  every  every.names
  ?:  &(?=(^ every) =(expression.u.every expression.job))
    [%every `interval.u.every `anchor.u.every]
  [%cron `expression.job `(fall zone.names timezone.job) ~]
::
::  +title: a job's first line, for a job that has no name
::
++  title
  |=  prompt=@t
  ^-  (unit @t)
  =/  chars  (strip (trip prompt))
  =/  line  (scag (fall (find "\0a" chars) (lent chars)) chars)
  =/  cut=tape  (flop (strip (flop (tufa (scag 64 (tuba line))))))
  ?~(cut ~ `(crip cut))
::
++  strip
  |=  chars=tape
  ^-  tape
  ?~  chars  ~
  ?:  (lte i.chars ' ')  $(chars t.chars)
  chars
::
::  +target: a Tlon address as a task's delivery.to, the form Messenger
::  writes: a ship for a DM, a nest for a channel, either without a thread
::
++  target
  |=  address=@t
  ^-  @t
  =/  parts  (split:calendar address '/')
  ?:  =('dm' (snag 0 parts))  (snag 1 parts)
  (rap 3 (snag 0 parts) '/' (snag 1 parts) '/' (snag 2 parts) ~)
::
::  +conversation: a delivery.to back to a top-level destination
::
++  conversation
  |=  to=@t
  ^-  (unit destination:t)
  =/  parts  (split:calendar to '/')
  ?:  ?=([@ ~] parts)
    (bind (slaw %p i.parts) |=(who=@p [%dm who ~]))
  ?:  ?=([%dm @ ~] parts)
    (bind (slaw %p i.t.parts) |=(who=@p [%dm who ~]))
  ?.  ?=([@ @ @ ~] parts)  ~
  =/  host  (slaw %p i.t.parts)
  ?~  host  ~
  ?.  ((sane %tas) i.t.t.parts)  ~
  =/  name  (@tas i.t.t.parts)
  ?+  i.parts  ~
    %chat   `[%channel [%chat u.host name] ~]
    %heap   `[%channel [%heap u.host name] ~]
    %diary  `[%channel [%diary u.host name] ~]
    %notes  `[%notes [u.host name]]
  ==
::
::  +place: an address as +address:p writes it back to its destination, a
::  thread's included, or any form +conversation reads. A date with more
::  than four fraction chunks parses, then crashes in +slaw, so it is read
::  under +mole.
::
++  place
  |=  address=@t
  ^-  (unit destination:t)
  =/  parts  (split:calendar address '/')
  =/  date  |=(text=@t `(unit @da)`(fall (mole |.((slaw %da text))) ~))
  ?:  ?=([%dm @ @ @ ~] parts)
    =/  who  (slaw %p i.t.parts)
    =/  author  (slaw %p i.t.t.parts)
    =/  sent  (date i.t.t.t.parts)
    ?.  &(?=(^ who) ?=(^ author) ?=(^ sent))  ~
    `[%dm u.who `[u.author u.sent]]
  ?.  ?=([@ @ @ @ ~] parts)  (conversation address)
  =/  top  (conversation (rap 3 i.parts '/' i.t.parts '/' i.t.t.parts ~))
  =/  sent  (date i.t.t.t.parts)
  ?.  &(?=([~ %channel *] top) ?=(^ sent))  ~
  `[%channel nest.u.top sent]
::
::  +unsupported: the first field of a task the hand cannot honor, named
::  as Messenger sends it. The hand applies every other field but two:
::  createdAtMs and updatedAtMs are the host's record of the task, which an
::  edit does not set, so they are ignored.
::
::    Three fields are accepted at the one value that says what a job here
::    does, as Messenger's create sends them: agentId main, OpenClaw's
::    default agent and the only one a bot has; sessionTarget isolated, a
::    fresh session for each run, as a Harness schedule runs without its
::    source's transcript; and wakeMode now, a run at its time rather than
::    at the next heartbeat, which Harness does not have.
::
++  unsupported
  |=  task=task:v1:sa
  ^-  (unit @t)
  ?:  &(?=(^ agent-id.task) !=('main' u.agent-id.task))
    :-  ~
    %+  rap  3
    :~  'agentId '  u.agent-id.task
        ' is not supported; a job runs as the bot\'s main agent'
    ==
  ?:  &(?=(^ session-target.task) !=('isolated' u.session-target.task))
    :-  ~
    %+  rap  3
    :~  'sessionTarget '  u.session-target.task
        ' is not supported; each run has a session of its own (isolated)'
    ==
  ?:  &(?=(^ wake-mode.task) !=('now' u.wake-mode.task))
    :-  ~
    %+  rap  3
    :~  'wakeMode '  u.wake-mode.task
        ' is not supported; a job runs at its time (now)'
    ==
  ?:  ?&  ?=([~ %cron *] schedule.task)
          ?=(^ stagger.u.schedule.task)
          !=(~s0 u.stagger.u.schedule.task)
      ==
    `'schedule.staggerMs is not supported; a job runs at its exact time'
  ?:  &(?=(^ payload.task) ?=(^ tools-allow.u.payload.task))
    `'payload.toolsAllow is not supported; a job has its conversation\'s tools'
  ?~  delivery.task  ~
  =/  d  u.delivery.task
  ?:  =(`%webhook mode.d)
    `'webhook delivery is not supported; deliver to a Tlon conversation'
  ?^  account-id.d
    `'delivery.accountId is not supported; the bot delivers as itself'
  ?~  failure-destination.d  ~
  =/  f  u.failure-destination.d
  ?:  =(`%webhook mode.f)
    `'webhook delivery.failureDestination is not supported; deliver to a Tlon conversation'
  ?^  account-id.f
    `'delivery.failureDestination.accountId is not supported; the bot delivers as itself'
  ~
::
::  +deliver: where a task's delivery sends its runs, and whether they post
::  their result. The hand posts only into Tlon conversations, the owner's
::  DM unless the task names another. A task with mode none keeps its
::  result in the run and runs in the owner's DM, where its failures post.
::
++  deliver
  |=  [delivery=(unit delivery:v1:sa) owner=@p]
  ^-  (each [to=destination:t mode=?(%announce %none)] @t)
  =/  dm=destination:t  [%dm owner ~]
  ?~  delivery  [%& dm %announce]
  =/  d  u.delivery
  =/  refused  (transport d)
  ?^  refused  [%| u.refused]
  ?:  =(`%none mode.d)
    ?:  |(?=(~ to.d) =(`dm (conversation u.to.d)))  [%& dm %none]
    [%| 'a task that delivers nowhere runs in your DM; leave delivery.to out']
  ?~  to.d  [%| 'delivery.to is required']
  =/  found  (conversation u.to.d)
  ?~  found  [%| (cat 3 'delivery.to is not a ship or channel: ' u.to.d)]
  ?:  &(?=(%dm -.u.found) !=(owner who.u.found))
    [%| 'a task delivers only to the owner\'s DM or a channel']
  [%& u.found %announce]
::
::  +transport: why a delivery's channel is refused; the hand posts only
::  through Tlon.
::
++  transport
  |=  d=delivery:v1:sa
  ^-  (unit @t)
  ?:  |(?=(~ channel.d) =(`'tlon' channel.d))  ~
  `'only Tlon delivery is supported'
::
::  +failure-deliver: where a task sends failure and cancellation notices,
::  if it names one. Must be the owner's DM or a chat, gallery or diary
::  channel, never a notes notebook.
::
++  failure-deliver
  |=  [delivery=(unit delivery:v1:sa) owner=@p]
  ^-  (each (unit destination:t) @t)
  ?~  delivery  [%& ~]
  ?~  failure-destination.u.delivery  [%& ~]
  =/  f  u.failure-destination.u.delivery
  ?.  |(?=(~ channel.f) =(`'tlon' channel.f))
    [%| 'only Tlon delivery is supported for delivery.failureDestination']
  ?~  to.f  [%| 'delivery.failureDestination.to is required']
  =/  found  (conversation u.to.f)
  ?~  found  [%| (cat 3 'delivery.failureDestination.to is not a ship or channel: ' u.to.f)]
  ?:  ?=(%notes -.u.found)
    [%| 'delivery.failureDestination cannot be a notes channel; pick a chat, gallery or notebook, or your DM']
  ?:  &(?=(%dm -.u.found) !=(owner who.u.found))
    [%| 'delivery.failureDestination delivers only to the owner\'s DM or a channel']
  [%& found]
::
::  +timing: a Steward schedule as head job arguments. .prior is the every
::  the job was made from, if any.
::
++  timing
  |=  $:  schedule=cron-schedule:v1:sa
          reminder=?
          message=@t
          runs=(unit @ud)
          now=@da
          prior=(unit cadence:t)
      ==
  ^-  (each timed @t)
  =/  text-key  ?:(reminder 'text' 'prompt')
  ?-  -.schedule
      %every
    ?:  reminder  [%| 'a reminder runs once; give it a time, not an interval']
    ?~  every.schedule  [%| 'schedule.everyMs is required']
    ::  Without an anchor, OpenClaw keeps the one an unchanged interval had,
    ::  and otherwise counts from the edit.
    =/  anchor=@da
      ?^  anchor.schedule  u.anchor.schedule
      ?:  &(?=(^ prior) =(u.every.schedule interval.u.prior))
        anchor.u.prior
      now
    =/  expression  (every-cron u.every.schedule anchor)
    ?:  ?=(%| -.expression)  [%| p.expression]
    :+  %&
      %-  pairs:enjs:format
      %+  weld
        :~  ['schedule' %s p.expression]
            ['timezone' %s 'UTC']
            [text-key %s message]
        ==
      (count runs)
    [~ `[u.every.schedule anchor p.expression]]
  ::
      %at
    ?~  at.schedule  [%| 'schedule.at is required']
    :+  %&
      (pairs:enjs:format ~[['at' %s (stamp u.at.schedule)] [text-key %s message]])
    [~ ~]
  ::
      %cron
    ?:  reminder  [%| 'a reminder runs once; give it a time, not a cron expression']
    ?~  expr.schedule  [%| 'schedule.expr is required']
    =/  zone  (timezone tz.schedule)
    ?:  ?=(%| -.zone)  [%| p.zone]
    :+  %&
      %-  pairs:enjs:format
      %+  weld
        :~  ['schedule' %s u.expr.schedule]
            ['timezone' %s p.zone]
            [text-key %s message]
        ==
      (count runs)
    [~ ~]
  ==
::
::  +every-cron: an interval counted from an anchor as the cron expression
::  that runs at the same instants on the UTC calendar, where there is one:
::  for an interval that divides an hour or a day evenly, or is a week.
::  Cron runs on whole minutes, so the anchor's seconds are dropped.
::
++  every-cron
  |=  [interval=@dr anchor=@da]
  ^-  (each @t @t)
  ?:  (lth interval ~m1)
    :-  %|
    'schedule.everyMs under a minute is not supported; a job runs at most once a minute'
  ?.  =(0 (mod interval ~m1))
    [%| 'schedule.everyMs must be a whole number of minutes']
  =/  minutes  (div interval ~m1)
  =/  =date  (yore anchor)
  =/  minute  (crip (a-co:co m.t.date))
  ?:  =(0 (mod 60 minutes))
    [%& (rap 3 (spread m.t.date minutes 60) ' * * * *' ~)]
  ?:  &(=(0 (mod minutes 60)) =(0 (mod 1.440 minutes)))
    [%& (rap 3 minute ' ' (spread h.t.date (div minutes 60) 24) ' * * *' ~)]
  ?:  =(10.080 minutes)
    =/  hour  (crip (a-co:co h.t.date))
    [%& (rap 3 minute ' ' hour ' * * ' (crip (a-co:co (weekday anchor))) ~)]
  :-  %|
  %+  rap  3
  :~  'schedule.everyMs of '
      (crip (a-co:co minutes))
      ' minutes has no cron schedule; use an interval that divides an hour'
      ' or a day evenly, or a week'
  ==
::
::  +spread: the places of a cycle that a step from .start reaches, as a
::  cron list, such as 5,20,35,50 for 15 minutes from :35. A step of one
::  reaches every place, written *: the scheduler refuses an expression
::  over 128 bytes, which the full minute list is.
::
++  spread
  |=  [start=@ud step=@ud cycle=@ud]
  ^-  @t
  ?:  =(1 step)  '*'
  =/  at  (mod start step)
  =|  out=tape
  |-
  ?:  (gte at cycle)  (crip out)
  =/  place  (a-co:co at)
  $(at (add at step), out ?~(out place :(weld out "," place)))
::
::  +weekday: cron's day of the week, 0 for Sunday. ~2000.1.1 was a
::  Saturday; adding six of its day number keeps the count from going below
::  zero for an earlier instant.
::
++  weekday
  |=  at=@da
  ^-  @ud
  (mod :(add 6 (div at ~d1) (mul 6 (div ~2000.1.1 ~d1))) 7)
::
::  +timezone: the scheduler's timezone for a task's tz. Absent means UTC.
::  A zone name the head's table knows passes through, and the head follows
::  its clock changes. A fixed offset passes through too, as projection
::  shows one, and stays fixed.
::
++  timezone
  |=  zone=(unit @t)
  ^-  (each @t @t)
  ?~  zone  [%& 'UTC']
  ?:  (valid:tz u.zone)  [%& u.zone]
  =/  fixed  (mule |.((offset:reminder u.zone)))
  ?:  ?=(%& -.fixed)  [%& u.zone]
  [%| (cat 3 'unknown timezone: ' u.zone)]
::
::  +stamp: an instant as RFC3339 UTC, to the second
::
++  stamp
  |=  at=@da
  ^-  @t
  =/  =date  (yore at)
  =/  pad
    |=  number=@ud
    ^-  tape
    ?:  (lth number 10)  "0{(a-co:co number)}"
    (a-co:co number)
  %-  crip
  ;:  weld
      (a-co:co y.date)  "-"  (pad m.date)  "-"  (pad d.t.date)
      "T"  (pad h.t.date)  ":"  (pad m.t.date)  ":"  (pad s.t.date)  "Z"
  ==
::
::  +runs: a recurring job's run limit for an edit. Messenger has no count,
::  so a new job runs until it is cancelled and an edited one keeps the
::  limit it has, such as one the bot gave it in conversation. A finished
::  job has none left and gets no count: its edit always names enabled, and
::  the head keeps the count of an edit that names enabled and no runs, so
::  the job stays finished. A one-time job has no run limit to carry: its
::  single run is not one.
::
++  runs
  |=  job=schedule:cr
  ^-  (unit @ud)
  ?:  |((once:schedule job) =(`0 remaining.job))  ~
  remaining.job
::
::  +count: a run limit as the head's runs argument, absent for none
::
++  count
  |=  runs=(unit @ud)
  ^-  (list [@t json])
  ?~  runs  ~
  ~[['runs' %s (crip (a-co:co u.runs))]]
::
::  +rezone: the head edits that move the owner's tasks the head holds at
::  a fixed offset to the zone the hand remembers for them. A job qualifies
::  when it is active and recurring, the zone has its offset in standard or
::  daylight time, the job is not due, and its next run in the zone is its
::  pending run at the same local date and time. An earlier one would run
::  a slot the offset already ran, a later one skip the pending one, so
::  such a job waits for a later load. The head checks that again when it
::  applies the edit, through keepNext. An edit is the job with only its
::  timezone changed, its runs left included; a job a Steward edit in
::  flight names is left to that edit.
::
++  rezone
  |=  $:  schedules=(map @uv schedule:cr)
          names=(map @uv task-names:t)
          edits=(map @uv task-edit:t)
          owner=@p
          now=@da
      ==
  ^-  (list [id=@uv =action:cr])
  ::  An edit's request id is not its job's, and its steps leave as they are
  ::  sent, so only its answer names the job.
  =/  editing=(set @t)
    %-  silt
    %+  murn  ~(val by edits)
    |=  edit=task-edit:t
    ^-  (unit @t)
    ?+  -.answer.edit  ~
      %created  `id.answer.edit
      %updated  `id.answer.edit
      %deleted  `id.answer.edit
    ==
  %+  murn  ~(tap by schedules)
  |=  [id=@uv job=schedule:cr]
  ^-  (unit [id=@uv =action:cr])
  ?.  (owned job owner)  ~
  ?.  &(=(%active state.job) =(%prompt kind.job) !(once:schedule job))  ~
  ?:  (~(has in editing) (scot %uv id))  ~
  =/  kept  (~(get by names) id)
  ?~  kept  ~
  =/  zone  zone.u.kept
  ?~  zone  ~
  =/  every  every.u.kept
  ?:  &(?=(^ every) =(expression.u.every expression.job))  ~
  =/  fixed  (mule |.((offset:reminder timezone.job)))
  ?:  ?=(%| -.fixed)  ~
  =/  rule  (lookup:tz u.zone)
  ?~  rule  ~
  =/  offsets=(list @sd)
    ?~(dst.u.rule ~[std.u.rule] ~[std.u.rule offset.u.dst.u.rule])
  ?.  (lien offsets |=(offset=@sd =(timezone.job (format-offset:tz offset))))  ~
  ?.  (gth next.job now)  ~
  ?.  .=  (next-in-zone:tz pattern.job u.rule now)
      `(kept-next:schedule timezone.job u.zone next.job)
    ~
  :+  ~  id
  :^  %edit  id  (sham job)
  %-  pairs:enjs:format
  %+  weld
    ^-  (list [@t json])
    :~  ['schedule' %s expression.job]
        ['timezone' %s u.zone]
        ['prompt' %s prompt.job]
        ['keepNext' %b &]
    ==
  (count (runs job))
::
::  +resumes: the job .steps turn back on, with an edit that sets enabled
::
++  resumes
  |=  steps=(list action:cr)
  ^-  (unit @uv)
  ?~  steps  ~
  ?.  ?&  ?=(%edit -.i.steps)
          ?=(%o -.args.i.steps)
          =(`[%b &] (~(get by p.args.i.steps) 'enabled'))
      ==
    $(steps t.steps)
  `id.i.steps
::
::  +stops: the task .edit switches off or deletes
::
++  stops
  |=  =edit:v1:sa
  ^-  (unit @t)
  ?:  ?=(%delete -.edit)  `id.edit
  ?.  ?=(%update -.edit)  ~
  ?.  =(`| enabled.task.edit)  ~
  `id.edit
::
::  +job-id: the head schedule id a create makes from its Steward request
::  id. Steward mints a request id from all 512 bits of entropy when the
::  client names none, as Messenger's does not, and the head's binding for
::  the job's runs, schedule- and the id, would pass its 128-byte limit. The
::  low 128 bits keep it short, and a replayed create gets the same id.
::
++  job-id
  |=  request=@uv
  ^-  @uv
  (end [0 128] request)
::
::  +plan: a Steward edit as the head actions that apply it, or the answer
::  that refuses it. .binding names the head binding of the bot's
::  conversation at a destination, one it has or one it can open, or why
::  it can have none. A create waits on its destination's conversation;
::  the hand clears .open when that is already set up.
::
++  plan
  |=  $:  =edit:v1:sa
          request=@uv
          now=@da
          owner=@p
          schedules=(map @uv schedule:cr)
          names=(map @uv task-names:t)
          binding=$-(destination:t (each @t @t))
          can-fail=$-(destination:t (unit @t))
      ==
  ^-  (each task-edit:t refusal)
  =/  invalid  |=(message=@t `(each task-edit:t refusal)`[%| %invalid message])
  ?:  ?=(%create -.edit)
    =/  task  task.edit
    =/  refusal  (unsupported task)
    ?^  refusal  (invalid u.refusal)
    ?~  schedule.task  (invalid 'schedule is required')
    ?~  payload.task  (invalid 'payload.message is required')
    ?~  message.u.payload.task  (invalid 'payload.message is required')
    ?.  |(?=(~ kind.u.payload.task) =(`'agentTurn' kind.u.payload.task))
      (invalid 'payload.kind must be agentTurn')
    =/  to  (deliver delivery.task owner)
    ?:  ?=(%| -.to)  (invalid p.to)
    =/  fail  (failure-deliver delivery.task owner)
    ?:  ?=(%| -.fail)  (invalid p.fail)
    =/  fail-refusal  ?~(p.fail ~ (can-fail u.p.fail))
    ?^  fail-refusal  (invalid u.fail-refusal)
    =/  source  (binding to.p.to)
    ?:  ?=(%| -.source)  (invalid p.source)
    ::  Steward replays an unanswered create with the same request ID.
    ::  An unanchored interval must yield the same cron expression then.
    =/  job=@uv  (job-id request)
    =/  prior  (~(get by schedules) job)
    =/  every=(unit cadence:t)
      ?~  prior  ~
      ?.  (owned u.prior owner)  ~
      every:(~(gut by names) job *task-names:t)
    =/  timed  (timing u.schedule.task | u.message.u.payload.task ~ now every)
    ?:  ?=(%| -.timed)  (invalid p.timed)
    =/  args=json
      ?.  =(%none mode.p.to)  args.p.timed
      ?>  ?=(%o -.args.p.timed)
      [%o (~(put by p.args.p.timed) 'deliveryMode' [%s 'none'])]
    =/  add=action:cr  [%add job p.source (scot %p owner) %prompt args]
    :*  %&
        ?:(=(`| enabled.task) ~[add [%pause job]] ~[add])
        [%created (scot %uv job)]
        `[job zone.p.timed every.p.timed name.task description.task p.fail]
        `to.p.to
        owner
    ==
  =/  id=@t
    ?-  -.edit
      %update  id.edit
      %delete  id.edit
      %test    id.edit
    ==
  =/  key  (slaw %uv id)
  =/  job  ?~(key ~ (~(get by schedules) u.key))
  ?.  &(?=(^ key) ?=(^ job) (owned u.job owner))
    [%| %not-found (cat 3 'no task ' id)]
  ?-  -.edit
    %delete  [%& ~[[%delete u.key]] [%deleted id] ~ ~ owner]
    %test    (invalid 'test runs are not supported by this harness yet')
  ::
      %update
    =/  task  task.edit
    =/  reminder  =(%reminder kind.u.job)
    =/  kept  (~(gut by names) u.key *task-names:t)
    =/  refusal  (unsupported task)
    ?^  refusal  (invalid u.refusal)
    ?:  ?&  ?=(^ payload.task)
            ?=(^ kind.u.payload.task)
            !=(u.kind.u.payload.task ?:(reminder 'systemEvent' 'agentTurn'))
        ==
      (invalid 'the payload kind cannot change')
    ::  The run's conversation was told at creation whether its result posts.
    ?:  ?&  ?=(^ delivery.task)
            ?=(^ mode.u.delivery.task)
            !=(u.mode.u.delivery.task delivery.u.job)
        ==
      %-  invalid
      'a task\'s delivery cannot change between posting and not posting; delete it and create a new one'
    =/  moved=(unit @t)
      ?~  delivery.task  ~
      =/  refused  (transport u.delivery.task)
      ?^  refused  refused
      ::  A task that posts nothing names no conversation, and a patch that
      ::  only sets failureDestination may omit delivery.to.
      ?~  to.u.delivery.task  ~
      =/  to  (deliver delivery.task owner)
      ?:  ?=(%| -.to)  `p.to
      ?:  =((target (address:p to.p.to)) (target destination.u.job))  ~
      `'a task cannot move to another conversation; delete it and create a new one'
    ?^  moved  (invalid u.moved)
    =/  fail  (failure-deliver delivery.task owner)
    ?:  ?=(%| -.fail)  (invalid p.fail)
    =/  fail-refusal  ?~(p.fail ~ (can-fail u.p.fail))
    ?^  fail-refusal  (invalid u.fail-refusal)
    =/  message  ?~(payload.task ~ message.u.payload.task)
    =/  text  (fall message prompt.u.job)
    =/  text-key  ?:(reminder 'text' 'prompt')
    =/  retimed=(each (unit timed) @t)
      ?^  schedule.task
        =/  timed  (timing u.schedule.task reminder text (runs u.job) now every.kept)
        ?:(?=(%| -.timed) [%| p.timed] [%& `p.timed])
      ?~  message  [%& ~]
      ::  A new message alone goes back with the schedule as the head
      ::  stored it.
      =/  args=json
        %-  pairs:enjs:format
        ?:  (once:schedule u.job)
          ~[['at' %s expression.u.job] [text-key %s text]]
        %+  weld
          :~  ['schedule' %s expression.u.job]
              ['timezone' %s timezone.u.job]
              [text-key %s text]
          ==
        (count (runs u.job))
      [%& ~ args zone.kept every.kept]
    ?:  ?=(%| -.retimed)  (invalid p.retimed)
    ::  A task whose switch is left out stays as it is. A plain head edit
    ::  leaves a job active, so an edit names enabled whenever the job is
    ::  not active or is to be switched off, and the head applies both
    ::  together. A switch alone pauses the job or turns it back on as it
    ::  is, never a job rebuilt from the task, whose count +runs would leave
    ::  out.
    =/  active=?  =(%active state.u.job)
    =/  on=?  (fall enabled.task active)
    =/  steps=(list action:cr)
      ?^  p.retimed
        =/  args  args.u.p.retimed
        =?  args  |(!on !active)
          ?>  ?=(%o -.args)
          [%o (~(put by p.args) 'enabled' [%b on])]
        ~[[%edit u.key (sham u.job) args]]
      ?:  =(on active)  ~
      ?.  on  ~[[%pause u.key]]
      ~[[%edit u.key (sham u.job) (pairs:enjs:format ~[['enabled' %b &]])]]
    :*  %&
        steps
        [%updated id]
        :+  ~  u.key
        :*  ?~(p.retimed zone.kept zone.u.p.retimed)
            ?~(p.retimed every.kept every.u.p.retimed)
            ?~(name.task name.kept name.task)
            ?~(description.task description.kept description.task)
            ?~(p.fail failure.kept p.fail)
        ==
        ~
        owner
    ==
  ==
::
::  +note-title: derive a Notes note title from the first non-empty line of a
::  Markdown reply, matching OpenClaw's notesTitle (strip heading hashes,
::  bullet prefix, wrapping bold, default 'Update', cap at 120 chars).
::
++  note-title
  |=  markdown=@t
  ^-  @t
  =/  lines=(list @t)  (to-wain:format markdown)
  =/  first=tape
    |-
    ?~  lines  ~
    =/  trimmed=tape  (trim (trip i.lines))
    ?^(trimmed trimmed $(lines t.lines))
  ?~  first  'Update'
  =/  cleaned=tape  (strip-heading first)
  =?  cleaned  =(cleaned first)  (strip-bullet first)
  =.  cleaned  (strip-bold (trim cleaned))
  =/  cut=tape  (trim (tufa (scag 120 (tuba cleaned))))
  ?~(cut 'Update' (crip cut))
::
::  +note-body: strip a leading Markdown heading line (and blank lines right
::  after it) so the note title is not repeated at the top of the body.
::
++  note-body
  |=  markdown=@t
  ^-  @t
  =/  lines=(list @t)  (to-wain:format markdown)
  =/  prefix=(list @t)  ~
  |-
  ?~  lines  markdown
  =/  trimmed=tape  (trim (trip i.lines))
  ?~  trimmed  $(lines t.lines, prefix [i.lines prefix])
  ?.  (is-heading (trip i.lines))  markdown
  =/  rest=(list @t)  t.lines
  |-
  ?~  rest  ''
  ?.  =(~ (trim (trip i.rest)))
    (of-wain:format rest)
  $(rest t.rest)
::
++  trim
  |=  chars=tape
  ^-  tape
  (flop (strip (flop (strip chars))))
::
++  is-heading
  |=  line=tape
  ^-  ?
  ::  Allow 0..3 leading spaces, 1..6 '#', at least one space/tab, and text.
  =/  spaces=@ud  0
  |-
  ?:  &(?=(^ line) =(' ' i.line) (lth spaces 3))
    $(line t.line, spaces +(spaces))
  =/  hashes=@ud  0
  |-
  ?:  &(?=(^ line) =('#' i.line) (lth hashes 6))
    $(line t.line, hashes +(hashes))
  ?:  =(0 hashes)  |
  ?.  &(?=(^ line) |(=(i.line ' ') =(i.line '\09')))  |
  ?=(^ (trim line))
::
++  strip-heading
  |=  line=tape
  ^-  tape
  =/  rest=tape  line
  =/  hashes=@ud  0
  |-
  ?:  &(?=(^ rest) =('#' i.rest) (lth hashes 6))
    $(rest t.rest, hashes +(hashes))
  ?:  =(0 hashes)  line
  ?.  &(?=(^ rest) |(=(i.rest ' ') =(i.rest '\09')))  line
  (strip rest)
::
++  strip-bullet
  |=  line=tape
  ^-  tape
  ?.  ?=([?(%'-' %'*' %'+') @ *] line)  line
  ?.  |(=(i.t.line ' ') =(i.t.line '\09'))  line
  (strip t.t.line)
::
++  strip-bold
  |=  line=tape
  ^-  tape
  ?.  (gth (lent line) 4)  line
  ?.  &(=('*' (snag 0 line)) =('*' (snag 1 line)))  line
  =/  rev=tape  (flop line)
  ?.  &(=('*' (snag 0 rev)) =('*' (snag 1 rev)))  line
  (trim (scag (sub (lent line) 4) (slag 2 line)))
--
