/-  t=harness-tlon, c=harness-cron, hh=harness-hand, sa=steward-automation
/+  *test, automation=harness-tlon-automation, schedule=harness-schedule,
    cron=harness-cron, p=harness-tlon-policy
|%
++  now  ~2026.11.23..12.00.00
::  A recurring job of the owner's in the owner DM, on the Tlon hand.
::
++  job
  |=  [id=@uv hand=@t actor=@t address=@t]
  ^-  schedule:c
  =/  source=binding:hh  [hand address 'source' ~[actor] &]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * 1-5']  ['timezone' %s '-06:00']
        ['prompt' %s '  Morning brief\0aRead the overnight channels.']  ['runs' %s '7']
    ==
  (create:schedule [%add id 'owner-dm' actor %prompt args] source ~[%web] now)
::
++  once
  ^-  schedule:c
  =/  source=binding:hh  ['tlon' 'chat/~bus/general' 'source' ~['~nec'] &]
  =/  args=json
    (pairs:enjs:format ~[['at' %s '2026-11-24T09:00:00Z'] ['text' %s 'Stand up']])
  (create:schedule [%add 0v4 'general' '~nec' %reminder args] source ~ now)
::
++  schedules
  ^-  (map @uv schedule:c)
  %-  my
  :~  [0v1 (job 0v1 'tlon' '~nec' 'dm/~nec')]
      [0v2 (job 0v2 'tlon' '~bus' 'dm/~bus')]
      [0v3 (job 0v3 'web' '~nec' 'room/launch')]
      [0v4 once]
  ==
::  The owner has a ready conversation in his DM and in notes/~bus/plans.
::
++  binding
  |=  to=destination:t
  ^-  (each @t @t)
  ?:  =(to [%dm ~nec ~])  [%& 'owner-dm']
  ?:  =(to [%notes [~bus %plans]])  [%& 'notes-plans']
  [%| 'the bot cannot post there']
::  Failures may go to the owner's DM or chat/~bus/ops.
::
++  can-fail
  |=  to=destination:t
  ^-  (unit @t)
  ?:  |(=(to [%dm ~nec ~]) =(to [%channel [%chat ~bus %ops] ~]))  ~
  `'the bot cannot post there'
::
++  plan
  |=  [=edit:v1:sa names=(map @uv task-names:t)]
  (plan:automation edit 0v9 now ~nec schedules names binding can-fail)
::
++  refused
  |=  [=edit:v1:sa type=action-error:v1:sa]
  ^-  tang
  =/  planned  (plan edit ~)
  %+  weld
    (expect !>(?=(%| -.planned)))
  ?.  ?=(%| -.planned)  ~
  (expect-eq !>(type) !>(type.p.planned))
::
::  An edit the hand refuses as invalid, with a message naming .field.
::
++  refused-naming
  |=  [=edit:v1:sa field=@t]
  ^-  tang
  =/  planned  (plan edit ~)
  ?.  ?=(%| -.planned)  ~[leaf+"expected {(trip field)} to be refused"]
  %+  weld
    (expect-eq !>(`action-error:v1:sa`%invalid) !>(type.p.planned))
  (expect !>(?=(^ (find (trip field) (trip message.p.planned)))))
::  A field the hand cannot honor refuses a create and an update alike.
::
++  refuses-field
  |=  [field=@t change=$-(task:v1:sa task:v1:sa)]
  ^-  tang
  =/  base  (create [%cron `'0 9 * * *' ~ ~] `'Brief' ~)
  ?>  ?=(%create -.base)
  %+  weld
    (refused-naming [%create (change task.base)] field)
  (refused-naming [%update '0v1' (change *task:v1:sa)] field)
::
++  create
  |=  [schedule=cron-schedule:v1:sa message=(unit @t) to=(unit @t)]
  ^-  edit:v1:sa
  =/  =task:v1:sa  *task:v1:sa
  =:  name.task  `'Brief'
      schedule.task  `schedule
      payload.task  `[`'agentTurn' message ~]
      delivery.task  ?~(to ~ `[`%announce `'tlon' to ~ ~])
    ==
  [%create task]
::
++  test-the-projection-holds-exactly-the-owners-tlon-schedules
  =/  tasks  (project:automation schedules ~ ~nec)
  =/  recurring  (job 0v1 'tlon' '~nec' 'dm/~nec')
  ;:  weld
      (expect-eq !>(~['0v1' '0v4']) !>((turn tasks |=(i=identified-task:v1:sa id.i))))
      %+  expect-eq
        !>  ^-  task:v1:sa
            :*  ~  `'Morning brief'  ~  `&
                `[%cron `'0 9 * * 1-5' `'-06:00' ~]
                ~  ~  `[`'agentTurn' `'  Morning brief\0aRead the overnight channels.' ~]
                `[`%announce `'tlon' `'~nec' ~ ~]  ~  ~
            ==
      !>(task:(snag 0 tasks))
      %+  expect-eq
        !>  ^-  task:v1:sa
            :*  ~  `'Stand up'  ~  `&  `[%at `~2026.11.24..09.00.00]
                ~  ~  `[`'systemEvent' `'Stand up' ~]
                `[`%announce `'tlon' `'chat/~bus/general' ~ ~]  ~  ~
            ==
      !>(task:(snag 1 tasks))
  ==
::  A cancelled or finished job stays listed, disabled, so it can be deleted.
::
++  test-a-settled-job-projects-disabled-with-its-steward-names
  =/  names  (my ~[[0v1 [`'America/Chicago' ~ `'Brief' `'Weekdays' ~]]])
  =/  cancelled  (~(jab by schedules) 0v1 |=(j=schedule:c j(state %cancelled)))
  =/  =task:v1:sa  task:(snag 0 (project:automation cancelled names ~nec))
  ;:  weld
      (expect-eq !>(`|) !>(enabled.task))
      (expect-eq !>(`'Brief') !>(name.task))
      (expect-eq !>(`'Weekdays') !>(description.task))
      (expect-eq !>(`'America/Chicago') !>(?>(?=([~ %cron *] schedule.task) tz.u.schedule.task)))
  ==
::
++  test-a-create-with-a-zone-name-runs-at-that-zones-offset
  =/  planned  (plan (create [%cron `'0 9 * * *' `'Asia/Kolkata' ~] `'Brief me' `'~nec') ~)
  ?>  ?=(%& -.planned)
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s '+05:30']
        ['prompt' %s 'Brief me']
    ==
  ;:  weld
      (expect-eq !>(~[[%add 0v9 'owner-dm' '~nec' %prompt args]]) !>(steps.p.planned))
      (expect-eq !>([%created '0v9']) !>(answer.p.planned))
      (expect-eq !>(`[0v9 `'Asia/Kolkata' ~ `'Brief' ~ ~]) !>(names.p.planned))
  ==
::
++  test-a-create-without-delivery-or-zone-goes-to-the-owner-dm-at-utc
  =/  planned  (plan (create [%at `~2026.11.25..08.30.00] `'Ping' ~) ~)
  ?>  ?=(%& -.planned)
  =/  args=json
    (pairs:enjs:format ~[['at' %s '2026-11-25T08:30:00Z'] ['prompt' %s 'Ping']])
  (expect-eq !>(~[[%add 0v9 'owner-dm' '~nec' %prompt args]]) !>(steps.p.planned))
::
++  test-an-unsupported-create-is-invalid-and-creates-nothing
  ;:  weld
      (refused (create [%cron `'0 9 * * *' `'Mars/Olympus' ~] `'Brief' ~) %invalid)
      (refused (create [%cron `'0 9 * * *' ~ ~] ~ ~) %invalid)
      (refused (create [%cron `'0 9 * * *' ~ ~] `'Brief' `'chat/~bus/general') %invalid)
      (refused (create [%cron `'0 9 * * *' ~ ~] `'Brief' `'~bus') %invalid)
      (refused (create [%cron `'0 9 * * *' ~ ~] `'Brief' `'not a target') %invalid)
  ==
::
++  test-an-unknown-or-foreign-task-is-not-found
  ;:  weld
      (refused [%update '0v77' *task:v1:sa] %not-found)
      (refused [%delete '0v77'] %not-found)
      (refused [%delete 'job-1'] %not-found)
      (refused [%delete '0v2'] %not-found)
      (refused [%update '0v3' *task:v1:sa] %not-found)
  ==
::
++  test-pausing-cancels-and-a-paused-task-cannot-resume
  =/  pause  (plan [%update '0v1' %*(. *task:v1:sa enabled `|)] ~)
  =/  cancelled  (~(jab by schedules) 0v1 |=(j=schedule:c j(state %cancelled)))
  =/  resume  (plan:automation [%update '0v1' %*(. *task:v1:sa enabled `&)] 0v9 now ~nec cancelled ~ binding can-fail)
  ?>  ?=(%& -.pause)
  ;:  weld
      (expect-eq !>(~[[%cancel 0v1]]) !>(steps.p.pause))
      (expect-eq !>([%updated '0v1']) !>(answer.p.pause))
      (expect !>(?=(%| -.resume)))
  ==
::
++  test-editing-a-finished-task-does-not-turn-it-back-on
  =/  finished  (~(jab by schedules) 0v1 |=(j=schedule:c j(state %complete)))
  =/  edit  [%update '0v1' %*(. *task:v1:sa payload `[`'agentTurn' `'New brief' ~])]
  =/  planned  (plan:automation edit 0v9 now ~nec finished ~ binding can-fail)
  ?>  ?=(%& -.planned)
  ?>  ?=([[%edit *] [%cancel *] ~] steps.p.planned)
  (expect-eq !>([%cancel 0v1]) !>(i.t.steps.p.planned))
::
++  test-a-new-message-edits-the-job-at-its-stored-schedule
  =/  old  (~(got by schedules) 0v1)
  =/  planned  (plan [%update '0v1' %*(. *task:v1:sa payload `[`'agentTurn' `'New brief' ~])] ~)
  ?>  ?=(%& -.planned)
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * 1-5']  ['timezone' %s '-06:00']
        ['prompt' %s 'New brief']  ['runs' %s '7']
    ==
  (expect-eq !>(~[[%edit 0v1 (sham old) args]]) !>(steps.p.planned))
::  The screen has no run count, so an edit from it keeps a limit the bot
::  gave a job in conversation and adds none to a job without one.
::
++  test-an-edit-keeps-a-jobs-run-limit-and-adds-none
  =/  edit  [%update '0v1' %*(. *task:v1:sa schedule `[%cron `'0 7 * * *' ~ ~])]
  =/  limited  (plan:automation edit 0v9 now ~nec schedules ~ binding can-fail)
  =/  open  (~(jab by schedules) 0v1 |=(j=schedule:c j(remaining ~)))
  =/  unlimited  (plan:automation edit 0v9 now ~nec open ~ binding can-fail)
  ?>  ?=(%& -.limited)
  ?>  ?=(%& -.unlimited)
  =/  args
    |=  runs=(list [@t json])
    ^-  json
    %-  pairs:enjs:format
    %+  weld
      :~  ['schedule' %s '0 7 * * *']  ['timezone' %s 'UTC']
          ['prompt' %s '  Morning brief\0aRead the overnight channels.']
      ==
    runs
  ;:  weld
      %+  expect-eq
        !>(~[[%edit 0v1 (sham (~(got by schedules) 0v1)) (args ~[['runs' %s '7']])]])
      !>(steps.p.limited)
      %+  expect-eq
        !>(~[[%edit 0v1 (sham (~(got by open) 0v1)) (args ~)]])
      !>(steps.p.unlimited)
  ==
::
++  test-a-rename-needs-no-head-action
  =/  planned  (plan [%update '0v1' %*(. *task:v1:sa name `'Renamed')] ~)
  ?>  ?=(%& -.planned)
  ;:  weld
      (expect-eq !>(`(list action:c)`~) !>(steps.p.planned))
      (expect-eq !>(`[0v1 ~ ~ `'Renamed' ~ ~]) !>(names.p.planned))
  ==
::
++  test-a-task-cannot-move-to-another-conversation
  =/  move  %*(. *task:v1:sa delivery `[`%announce `'tlon' `'chat/~bus/general' ~ ~])
  =/  stay  %*(. *task:v1:sa delivery `[`%announce `'tlon' `'~nec' ~ ~])
  =/  kept  (plan [%update '0v1' stay] ~)
  ;:  weld
      (refused [%update '0v1' move] %invalid)
      (expect !>(?=(%& -.kept)))
  ==
::
++  test-delete-removes-and-test-runs-are-refused
  =/  planned  (plan [%delete '0v1'] ~)
  ?>  ?=(%& -.planned)
  ;:  weld
      (expect-eq !>(~[[%delete 0v1]]) !>(steps.p.planned))
      (expect-eq !>([%deleted '0v1']) !>(answer.p.planned))
      (refused [%test '0v1'] %invalid)
  ==
::
++  test-a-title-is-the-first-line-bounded
  ;:  weld
      (expect-eq !>(`'Line one') !>((title:automation '\0a  Line one  \0aLine two')))
      (expect-eq !>(64) !>((lent (tuba (trip (need (title:automation (rap 3 (reap 80 'é')))))))))
      (expect-eq !>(`(unit @t)`~) !>((title:automation '   ')))
  ==
::  Each field the hand cannot honor is refused, never dropped.
::
++  test-an-agent-id-is-refused
  (refuses-field 'agentId ops' |=(t=task:v1:sa t(agent-id `'ops')))
++  test-a-session-target-is-refused
  (refuses-field 'sessionTarget main' |=(t=task:v1:sa t(session-target `'main')))
++  test-a-wake-mode-is-refused
  %+  refuses-field  'wakeMode next-heartbeat'
  |=(t=task:v1:sa t(wake-mode `'next-heartbeat'))
++  test-a-stagger-is-refused
  (refuses-field 'staggerMs' |=(t=task:v1:sa t(schedule `[%cron `'0 9 * * *' ~ `~s30])))
++  test-a-tool-allow-list-is-refused
  (refuses-field 'toolsAllow' |=(t=task:v1:sa t(payload `[`'agentTurn' `'Brief' `~['web']])))
++  test-webhook-delivery-is-refused
  (refuses-field 'webhook' |=(t=task:v1:sa t(delivery `[`%webhook ~ `'https://x.example' ~ ~])))
++  test-invalid-failure-destinations-are-refused
  ;:  weld
      %+  refuses-field  'failureDestination'
      |=  t=task:v1:sa
      t(delivery `[`%announce `'tlon' `'~nec' ~ `[`%webhook ~ `'https://x.example' ~]])
      %+  refuses-field  'failureDestination'
      |=  t=task:v1:sa
      t(delivery `[`%announce `'tlon' `'~nec' ~ `[`%announce `'tlon' `'~nec' `'default']])
      %+  refuses-field  'failureDestination'
      |=  t=task:v1:sa
      t(delivery `[`%announce `'tlon' `'~nec' ~ `[`%announce `'tlon' `'notes/~bus/plans' ~]])
      %+  refuses-field  'failureDestination'
      |=  t=task:v1:sa
      t(delivery `[`%announce `'tlon' `'~nec' ~ `[`%announce `'tlon' `'~bus' ~]])
  ==
++  test-a-delivery-account-is-refused
  %+  refuses-field  'accountId'
  |=(t=task:v1:sa t(delivery `[`%announce `'tlon' `'~nec' `'default' ~]))
::  The host's timestamps are its own record, and no stagger is the hand's
::  own behavior, so neither refuses an edit.
::
++  test-host-timestamps-and-a-zero-stagger-are-accepted
  =/  base  (create [%cron `'0 9 * * *' ~ `~s0] `'Brief' ~)
  ?>  ?=(%create -.base)
  =/  stamped  task.base(created-at `~2026.1.1, updated-at `~2026.1.2)
  =/  created  (plan [%create stamped] ~)
  =/  updated  (plan [%update '0v1' stamped(schedule ~)] ~)
  ;:  weld
      (expect !>(?=(%& -.created)))
      (expect !>(?=(%& -.updated)))
  ==
::  every schedules become cron on UTC where some expression runs at the
::  same instants.
::
++  every-cron
  |=  [interval=@dr anchor=@da expected=@t]
  ^-  tang
  %+  expect-eq  !>(`(each @t @t)`[%& expected])
  !>((every-cron:automation interval anchor))
::
++  every-refused
  |=  [interval=@dr words=tape]
  ^-  tang
  =/  made  (every-cron:automation interval ~2026.11.23..10.05.00)
  ?.  ?=(%| -.made)  ~[leaf+"expected {<interval>} to be refused"]
  (expect !>(?=(^ (find words (trip p.made)))))
::
++  test-an-every-that-divides-an-hour-is-a-minute-list
  ;:  weld
      (every-cron ~m15 ~2026.11.23..10.05.00 '5,20,35,50 * * * *')
      (every-cron ~m30 ~2026.11.23..10.50.00 '20,50 * * * *')
      (every-cron ~h1 ~2026.11.23..10.07.00 '7 * * * *')
  ==
::
++  test-an-every-of-whole-hours-that-divides-a-day-is-an-hour-list
  ;:  weld
      (every-cron ~h4 ~2026.11.23..02.15.00 '15 2,6,10,14,18,22 * * *')
      (every-cron ~h4 ~2026.11.23..13.15.00 '15 1,5,9,13,17,21 * * *')
      (every-cron ~h12 ~2026.11.23..00.00.00 '0 0,12 * * *')
      (every-cron ~d1 ~2026.11.23..07.30.00 '30 7 * * *')
  ==
::  2026-11-23 is a Monday and 1999-12-31 a Friday.
::
++  test-an-every-of-a-week-runs-on-the-anchors-weekday
  ;:  weld
      (every-cron ~d7 ~2026.11.23..09.00.00 '0 9 * * 1')
      (every-cron ~d7 ~1999.12.31..23.59.00 '59 23 * * 5')
  ==
::  Cron runs on whole minutes, so an anchor's seconds are dropped.
::
++  test-an-anchor-off-the-minute-is-truncated-to-it
  (every-cron ~m15 ~2026.11.23..10.05.59..8000 '5,20,35,50 * * * *')
::
++  test-an-every-with-no-cron-schedule-is-refused
  ;:  weld
      (every-refused ~s30 "under a minute")
      (every-refused ~s90 "whole number of minutes")
      (every-refused (add ~m5 ~s0..8000) "whole number of minutes")
      (every-refused ~m45 "45 minutes")
      (every-refused ~m90 "90 minutes")
      (every-refused ~h7 "420 minutes")
      (every-refused ~h36 "2160 minutes")
      (every-refused ~d10 "14400 minutes")
  ==
::
++  test-a-create-from-an-every-runs-its-cron-on-utc-and-keeps-the-every
  =/  anchor  ~2026.11.20..02.15.00
  =/  planned  (plan (create [%every `~h4 `anchor] `'Check in' ~) ~)
  ?>  ?=(%& -.planned)
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '15 2,6,10,14,18,22 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s 'Check in']
    ==
  ;:  weld
      (expect-eq !>(~[[%add 0v9 'owner-dm' '~nec' %prompt args]]) !>(steps.p.planned))
      %+  expect-eq
        !>(`[0v9 ~ `[~h4 anchor '15 2,6,10,14,18,22 * * *'] `'Brief' ~ ~])
      !>(names.p.planned)
  ==
::  As in OpenClaw, an every without an anchor counts from its creation.
::
++  test-an-every-without-an-anchor-counts-from-now
  =/  planned  (plan (create [%every `~h4 ~] `'Check in' ~) ~)
  ?>  ?=(%& -.planned)
  ?>  ?=([[%add *] ~] steps.p.planned)
  =/  args  args.i.steps.p.planned
  ?>  ?=([%o *] args)
  ;:  weld
      %+  expect-eq  !>(`(unit json)``[%s '0 0,4,8,12,16,20 * * *'])
      !>((~(get by p.args) 'schedule'))
      %+  expect-eq  !>(`(unit cadence:t)``[~h4 now '0 0,4,8,12,16,20 * * *'])
      !>(?~(names.p.planned ~ every.task-names.u.names.p.planned))
  ==
::  An update to the same interval with no anchor keeps the one it had.
::
++  test-an-every-update-without-an-anchor-keeps-its-anchor
  =/  anchor  ~2026.11.1..02.15.00
  =/  names  (my ~[[0v1 [~ `[~h4 anchor '0 9 * * 1-5'] ~ ~ ~]]])
  =/  planned  (plan [%update '0v1' %*(. *task:v1:sa schedule `[%every `~h4 ~])] names)
  ?>  ?=(%& -.planned)
  %+  expect-eq  !>(`(unit cadence:t)``[~h4 anchor '15 2,6,10,14,18,22 * * *'])
  !>(?~(names.p.planned ~ every.task-names.u.names.p.planned))
::
++  test-an-every-update-with-no-cron-schedule-or-a-reminder-is-invalid
  =/  hourly  [%update '0v4' %*(. *task:v1:sa schedule `[%every `~h1 ~])]
  =/  reminder  (plan:automation hourly 0v9 now ~nec schedules ~ binding can-fail)
  ;:  weld
      (refused [%update '0v1' %*(. *task:v1:sa schedule `[%every `~m45 ~])] %invalid)
      (refused (create [%every `~m45 ~] `'Brief' ~) %invalid)
      (refused (create [%every ~ ~] `'Brief' ~) %invalid)
      (expect !>(?=(%| -.reminder)))
  ==
::  A job shows the every it was made from while it runs that expression,
::  and its cron once the expression has changed.
::
++  test-a-job-made-from-an-every-projects-as-that-every
  =/  anchor  ~2026.11.1..09.00.00
  =/  same  (my ~[[0v1 [~ `[~d7 anchor '0 9 * * 1-5'] ~ ~ ~]]])
  =/  moved  (my ~[[0v1 [~ `[~d7 anchor '0 9 * * 1'] ~ ~ ~]]])
  ;:  weld
      %+  expect-eq  !>(`(unit cron-schedule:v1:sa)``[%every `~d7 `anchor])
      !>(schedule:task:(snag 0 (project:automation schedules same ~nec)))
      %+  expect-eq  !>(`(unit cron-schedule:v1:sa)``[%cron `'0 9 * * 1-5' `'-06:00' ~])
      !>(schedule:task:(snag 0 (project:automation schedules moved ~nec)))
  ==
::  Every interval the translation accepts gives an expression the head's
::  parser takes, whose runs from the anchor's minute are one interval apart
::  for a full cycle.
::
++  cadence-holds
  |=  [interval=@dr anchor=@da span=@dr]
  ^-  tang
  =/  made  (every-cron:automation interval anchor)
  ?.  ?=(%& -.made)  ~[leaf+"{<interval>} from {<anchor>} is refused"]
  =/  expression  p.made
  =/  parsed  (mule |.((parse:cron expression)))
  ?.  ?=(%& -.parsed)  ~[leaf+"{(trip expression)} does not parse"]
  =/  start  (sub anchor (mod anchor ~m1))
  ?.  =(`start (next:cron p.parsed (sub start ~s1)))
    ~[leaf+"{(trip expression)} does not run at {<start>}"]
  =/  at  start
  |-  ^-  tang
  ?:  (gte at (add start span))  ~
  =/  following  (next:cron p.parsed at)
  ?.  =(`(add at interval) following)
    ~[leaf+"{(trip expression)} runs at {<following>} after {<at>}"]
  $(at (add at interval))
::
++  test-each-accepted-every-parses-and-runs-one-interval-apart
  =/  minutes=(list @dr)
    %+  turn  `(list @ud)`~[1 2 3 4 5 6 10 12 15 20 30 60]
    |=(n=@ud (mul n ~m1))
  =/  hours=(list @dr)
    %+  turn  `(list @ud)`~[1 2 3 4 6 8 12 24]
    |=(n=@ud (mul n ~h1))
  ::  Minute 0 at hour 0, minute 59 at hour 23, and an odd minute with
  ::  seconds; for a week, each weekday.
  =/  anchors=(list @da)
    ~[~2026.11.23..00.00.00 ~2026.11.23..23.59.00 ~2026.11.23..13.37.29]
  =/  weekdays=(list @da)
    (turn (gulf 0 6) |=(n=@ud (add ~2026.11.23..09.41.00 (mul n ~d1))))
  =/  daily=tang
    %+  roll  (weld minutes hours)
    |=  [interval=@dr out=tang]
    %+  roll  anchors
    |=  [anchor=@da out=_out]
    (weld out (cadence-holds interval anchor ~d1))
  %+  roll  weekdays
  |=  [anchor=@da out=_daily]
  (weld out (cadence-holds ~d7 anchor ~d21))
::  A one-minute every is made as *, and the job the head stores from it
::  still shows as that every.
::
++  test-a-one-minute-every-is-a-star-and-projects-back
  =/  anchor  ~2026.11.23..10.05.00
  =/  planned  (plan (create [%every `~m1 `anchor] `'Tick' ~) ~)
  ?>  ?=(%& -.planned)
  ?>  ?=([[%add *] ~] steps.p.planned)
  ?>  ?=(^ names.p.planned)
  =/  source=binding:hh  ['tlon' 'dm/~nec' 'source' ~['~nec'] &]
  =/  made  (create:schedule i.steps.p.planned source ~ now)
  =/  names  (my ~[[0v9 task-names.u.names.p.planned]])
  =/  tasks  (project:automation (my ~[[0v9 made]]) names ~nec)
  ;:  weld
      (expect-eq !>('* * * * *') !>(expression.made))
      %+  expect-eq  !>(`(unit cron-schedule:v1:sa)``[%every `~m1 `anchor])
      !>(schedule:task:(snag 0 tasks))
  ==
::  The values that say what a job here does are accepted: the default
::  agent, a session of its own, a run at its time.
::
++  test-the-default-agent-an-isolated-session-and-wake-now-are-accepted
  =/  base  (create [%cron `'0 9 * * *' ~ ~] `'Brief' ~)
  ?>  ?=(%create -.base)
  =/  defaults
    task.base(agent-id `'main', session-target `'isolated', wake-mode `'now')
  =/  created  (plan [%create defaults] ~)
  =/  updated  (plan [%update '0v1' defaults(schedule ~)] ~)
  ;:  weld
      (expect !>(?=(%& -.created)))
      (expect !>(?=(%& -.updated)))
  ==
::
++  test-a-notes-channel-and-failure-destination-are-accepted-and-projected
  =/  base  (create [%cron `'0 9 * * *' ~ ~] `'Brief' `'notes/~bus/plans')
  ?>  ?=(%create -.base)
  =/  with-fail=task:v1:sa
    task.base(delivery `[`%announce `'tlon' `'notes/~bus/plans' ~ `[`%announce `'tlon' `'chat/~bus/ops' ~]])
  =/  planned  (plan [%create with-fail] ~)
  ?>  ?=(%& -.planned)
  =/  nb-sched  (job 0v9 'tlon' '~nec' 'notes/~bus/plans')
  =/  names  (my ~[[0v9 task-names:(need names.p.planned)]])
  =/  projected  task:(snag 0 (project:automation (my ~[[0v9 nb-sched]]) names ~nec))
  ;:  weld
      (expect-eq !>(`[0v9 ~ ~ `'Brief' ~ `[%channel [%chat ~bus %ops] ~]]) !>(names.p.planned))
      (expect-eq !>(`[%notes [~bus %plans]]) !>(open.p.planned))
      %+  expect-eq
        !>(`[`%announce `'tlon' `'notes/~bus/plans' ~ `[`%announce `'tlon' `'chat/~bus/ops' ~]])
      !>(delivery.projected)
  ==
::
++  test-note-title-and-body-derivation
  ;:  weld
      (expect-eq !>('Daily Briefing') !>((note-title:automation '# Daily Briefing\0a\0aLine one')))
      (expect-eq !>('Line one') !>((note-body:automation '# Daily Briefing\0a\0aLine one')))
      (expect-eq !>('Bold Title') !>((note-title:automation '**Bold Title**\0aBody')))
      (expect-eq !>('**Bold Title**\0aBody') !>((note-body:automation '**Bold Title**\0aBody')))
      (expect-eq !>('Bullet item') !>((note-title:automation '- Bullet item\0aMore')))
      (expect-eq !>('Update') !>((note-title:automation '   \0a  ')))
  ==
::  Steward mints a request id from 512 bits of entropy when Messenger names
::  none. The job's id keeps its run binding, schedule- and the id, within
::  the head's 128-byte binding limit, and the same request makes the same id.
::
++  test-a-create-from-a-minted-request-id-fits-the-heads-binding-limit
  =/  request=@uv  (shax 'request')
  =.  request  (cat 9 request request)
  =/  edit  (create [%cron `'0 9 * * *' ~ ~] `'Brief' ~)
  =/  planned  (plan:automation edit request now ~nec schedules ~ binding can-fail)
  =/  again  (plan:automation edit request now ~nec schedules ~ binding can-fail)
  ?>  ?=(%& -.planned)
  ?>  ?=([[%add *] ~] steps.p.planned)
  =/  id  id.i.steps.p.planned
  ;:  weld
      (expect !>((gth (met 3 (cat 3 'schedule-' (scot %uv request))) 128)))
      (expect !>((lte (met 3 (cat 3 'schedule-' (scot %uv id))) 128)))
      (expect-eq !>([%created (scot %uv id)]) !>(answer.p.planned))
      (expect-eq !>(p.planned) !>(?>(?=(%& -.again) p.again)))
  ==
::  Mode none makes a job that posts nothing, run in the owner's DM, where
::  its failures post. A task that names any other conversation is refused.
::
++  test-a-task-that-delivers-nowhere-runs-silent-in-the-owners-dm
  =/  base  (create [%cron `'0 9 * * *' ~ ~] `'Brief' ~)
  ?>  ?=(%create -.base)
  =/  nowhere
    |=  to=(unit @t)
    ^-  edit:v1:sa
    [%create task.base(delivery `[`%none ~ to ~ ~])]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Brief']
        ['deliveryMode' %s 'none']
    ==
  =/  planned  (plan (nowhere ~) ~)
  ?>  ?=(%& -.planned)
  ;:  weld
      (expect-eq !>(~[[%add 0v9 'owner-dm' '~nec' %prompt args]]) !>(steps.p.planned))
      (expect-eq !>(`[%dm ~nec ~]) !>(open.p.planned))
      (expect-eq !>(planned) !>((plan (nowhere `'~nec') ~)))
      (expect-eq !>(planned) !>((plan (nowhere `'dm/~nec') ~)))
      (refused-naming (nowhere `'chat/~bus/general') 'runs in your DM; leave delivery.to out')
      (refused-naming (nowhere `'~bus') 'runs in your DM; leave delivery.to out')
  ==
::  A schedule's destination comes back from the address the policy writes
::  for it, a thread's parent included.
::
++  test-a-place-reads-back-every-address-the-policy-writes
  =/  sent  ~2026.1.5..10.00.00..8000
  =/  places=(list destination:t)
    :~  [%dm ~nec ~]
        [%dm ~nec `[~nec sent]]
        [%dm ~nec `[~zod sent]]
        [%channel [%chat ~bus %general] ~]
        [%channel [%chat ~bus %general] `sent]
        [%channel [%heap ~bus %pictures] ~]
        [%channel [%heap ~bus %pictures] `sent]
        [%channel [%diary ~bus %notebook] ~]
        [%channel [%diary ~bus %notebook] `sent]
    ==
  =/  written=(list [@t destination:t])
    :-  ['~nec' [%dm ~nec ~]]
    (turn places |=(to=destination:t [(address:p to) to]))
  %-  zing
  %+  turn  written
  |=  [address=@t to=destination:t]
  (expect-eq !>(`to) !>((place:automation address)))
::
++  test-a-malformed-thread-address-is-no-place
  %-  zing
  %+  turn
    ^-  (list @t)
    :~  'dm/~nec/~nec'
        'dm/~nec/~2026.11.20'
        'dm/~nec/nec/~2026.11.20'
        'dm/~nec/~nec/2026.11.20'
        'dm/nec/~nec/~2026.11.20'
        'chat/~bus/general/2026.11.20'
        'chat/~bus/general/~nec'
        'chat/bus/general/~2026.11.20'
        'notes/~bus/plans/~2026.11.20'
        'chat/~bus/general/~2026.11.20/~2026.11.21'
        'dm/~nec/~nec/~2026.01.05..00.00.00..0001.0002.0003.0004.0005'
        'chat/~bus/general/~2026.01.05..00.00.00..0001.0002.0003.0004.0005'
    ==
  |=  address=@t
  (expect-eq !>(`(unit destination:t)`~) !>((place:automation address)))
::  Kernels print a date's month and day with or without padding.
::
++  test-a-thread-date-padded-or-not-is-one-place
  ;:  weld
      %+  expect-eq  !>((place:automation 'dm/~nec/~zod/~2026.1.5..03.04.05'))
      !>((place:automation 'dm/~nec/~zod/~2026.01.05..03.04.05'))
      %+  expect-eq  !>((place:automation 'chat/~bus/general/~2026.1.5..03.04.05'))
      !>((place:automation 'chat/~bus/general/~2026.01.05..03.04.05'))
      %+  expect-eq  !>(`(unit destination:t)``[%dm ~nec `[~zod ~2026.1.5..03.04.05]])
      !>((place:automation 'dm/~nec/~zod/~2026.01.05..03.04.05'))
  ==
::  A Steward edit names the conversation, never the thread, so a job in a
::  thread is edited in place, and projected without its thread.
::
++  dm-thread  'dm/~nec/~zod/~2026.11.20..10.00.00'
++  room-thread  'chat/~bus/general/~2026.11.20..10.00.00'
++  threaded
  ^-  (map @uv schedule:c)
  %-  ~(gas by schedules)
  :~  [0v5 (job 0v5 'tlon' '~nec' dm-thread)]
      [0v6 (job 0v6 'tlon' '~nec' room-thread)]
  ==
++  delivered
  |=  [to=@t timing=(unit cron-schedule:v1:sa) enabled=(unit ?)]
  ^-  task:v1:sa
  %*  .  *task:v1:sa
    delivery  `[`%announce `'tlon' `to ~ ~]
    schedule  timing
    enabled  enabled
  ==
++  edited
  |=  [id=@uv =task:v1:sa]
  ^-  (each task-edit:t refusal:automation)
  (plan:automation [%update (scot %uv id) task] 0v9 now ~nec threaded ~ binding can-fail)
::
++  test-an-edit-naming-a-threads-conversation-keeps-the-thread
  =/  timing  `(unit cron-schedule:v1:sa)``[%cron `'0 7 * * *' ~ ~]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 7 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s '  Morning brief\0aRead the overnight channels.']  ['runs' %s '7']
    ==
  =/  steps
    |=  [id=@uv =task:v1:sa]
    ^-  (list action:c)
    =/  planned  (edited id task)
    ?>  ?=(%& -.planned)
    steps.p.planned
  =/  revision  |=(id=@uv (sham (~(got by threaded) id)))
  ;:  weld
      %+  expect-eq  !>(`(list action:c)`~[[%edit 0v5 (revision 0v5) args]])
      !>((steps 0v5 (delivered '~nec' timing ~)))
      %+  expect-eq  !>(`(list action:c)`~[[%edit 0v5 (revision 0v5) args] [%cancel 0v5]])
      !>((steps 0v5 (delivered '~nec' timing `|)))
      %+  expect-eq  !>(`(list action:c)`~[[%edit 0v6 (revision 0v6) args]])
      !>((steps 0v6 (delivered 'chat/~bus/general' timing ~)))
      %+  expect-eq  !>(`(list action:c)`~[[%cancel 0v6]])
      !>((steps 0v6 (delivered 'chat/~bus/general' ~ `|)))
  ==
::
++  test-an-edit-naming-another-conversation-refuses-to-move-a-thread
  =/  moved
    |=  [id=@uv to=@t]
    ^-  tang
    =/  planned  (edited id (delivered to ~ ~))
    ?.  ?=(%| -.planned)  ~[leaf+"expected {(trip to)} to be refused"]
    %+  expect-eq
      !>  ^-  refusal:automation
      [%invalid 'a task cannot move to another conversation; delete it and create a new one']
    !>(p.planned)
  ;:  weld
      (moved 0v5 'chat/~bus/general')
      (moved 0v6 '~nec')
      (moved 0v6 'chat/~bus/random')
  ==
::
++  test-a-thread-job-projects-its-conversation
  =/  to
    |=  id=@uv
    delivery:(task:automation (~(got by threaded) id) *task-names:t)
  =/  at
    |=  to=@t
    ^-  (unit delivery:v1:sa)
    `[`%announce `'tlon' `to ~ ~]
  ;:  weld
      (expect-eq !>((at '~nec')) !>((to 0v5)))
      (expect-eq !>((at 'chat/~bus/general')) !>((to 0v6)))
  ==
::  The owner's schedules with .id posting nothing.
::
++  silenced
  |=  id=@uv
  ^-  (map @uv schedule:c)
  (~(jab by schedules) id |=(j=schedule:c j(delivery %none)))
::
++  test-a-job-that-posts-nothing-projects-as-delivering-nowhere
  =/  tasks  (project:automation (silenced 0v1) ~ ~nec)
  (expect-eq !>(`[`%none `'tlon' ~ ~ ~]) !>(delivery.task:(snag 0 tasks)))
::  An update with no delivery, or one with no mode, keeps a silent task
::  silent, and its edit does not name the mode.
::
++  test-an-update-without-a-mode-keeps-a-silent-task-silent
  =/  jobs  (silenced 0v1)
  =/  timing  %*(. *task:v1:sa schedule `[%cron `'0 7 * * *' ~ ~])
  =/  plain  (plan:automation [%update '0v1' timing] 0v9 now ~nec jobs ~ binding can-fail)
  =/  modeless
    %:  plan:automation
      [%update '0v1' timing(delivery `[~ `'tlon' ~ ~ ~])]
      0v9  now  ~nec  jobs  ~  binding  can-fail
    ==
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 7 * * *']  ['timezone' %s 'UTC']
        ['prompt' %s '  Morning brief\0aRead the overnight channels.']  ['runs' %s '7']
    ==
  ?>  ?=(%& -.plain)
  ;:  weld
      %+  expect-eq
        !>(~[[%edit 0v1 (sham (~(got by jobs) 0v1)) args]])
      !>(steps.p.plain)
      (expect-eq !>(plain) !>(modeless))
  ==
::  A task cannot switch between posting and not posting.
::
++  test-an-update-naming-the-other-mode-is-refused
  =/  to-mode
    |=  mode=?(%announce %none)
    %*(. *task:v1:sa delivery `[`mode `'tlon' ~ ~ ~])
  =/  silent
    (plan:automation [%update '0v1' (to-mode %announce)] 0v9 now ~nec (silenced 0v1) ~ binding can-fail)
  =/  posting  (plan [%update '0v1' (to-mode %none)] ~)
  =/  says
    |=  planned=(each task-edit:t refusal:automation)
    ?.  ?=(%| -.planned)  |
    ?=(^ (find "cannot change between posting and not posting" (trip message.p.planned)))
  ;:  weld
      (expect !>((says silent)))
      (expect !>((says posting)))
  ==
::  An update to a silent task with no destination still names a Tlon
::  transport, or none; another is refused, as on a create.
::
++  test-a-silent-tasks-update-checks-its-transport
  =/  update
    |=  [channel=(unit @t) mode=(unit ?(%announce %none %webhook))]
    %:  plan:automation
      [%update '0v1' %*(. *task:v1:sa delivery `[mode channel ~ ~ ~])]
      0v9  now  ~nec  (silenced 0v1)  ~  binding  can-fail
    ==
  =/  says
    |=  planned=(each task-edit:t refusal:automation)
    ?.  ?=(%| -.planned)  |
    =(message.p.planned 'only Tlon delivery is supported')
  ;:  weld
      (expect !>((says (update `'slack' ~))))
      (expect !>((says (update `'slack' `%none))))
      (expect-eq !>(&) !>(-:(update `'tlon' ~)))
      (expect-eq !>(&) !>(-:(update `'tlon' `%none)))
  ==
::  A new prompt alone on a silent task edits it without naming the mode,
::  which the head keeps.
::
++  test-a-prompt-update-keeps-a-silent-task-silent
  =/  jobs  (silenced 0v1)
  =/  edit  [%update '0v1' %*(. *task:v1:sa payload `[`'agentTurn' `'New brief' ~])]
  =/  planned  (plan:automation edit 0v9 now ~nec jobs ~ binding can-fail)
  ?>  ?=(%& -.planned)
  =/  args=json
    %-  pairs:enjs:format
    :~  ['schedule' %s '0 9 * * 1-5']  ['timezone' %s '-06:00']
        ['prompt' %s 'New brief']  ['runs' %s '7']
    ==
  (expect-eq !>(~[[%edit 0v1 (sham (~(got by jobs) 0v1)) args]]) !>(steps.p.planned))
--
