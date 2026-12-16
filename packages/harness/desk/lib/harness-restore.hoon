::  A cold import keeps history but owns none of the source pier's effects.
/-  *harness-store, h=harness, hh=harness-hand, cr=harness-cron,
    wc=harness-work-control, runner=harness-runner, t=harness-tlon
/+  local=harness-local-mcp, pa=harness-proactivity, wire=harness-provider-wire
/+  automation=harness-tlon-automation, tlon=harness-tlon-policy
/+  hl=harness, hd=harness-hand, policy=harness-defaults, calendar=harness-schedule
|%
+$  plan  [pauses=(map @uv @p) sends=(map @uv delivery:t)]
++  unpack
  |=  [=bowl:gall payload=vase]
  ^-  vase
  ?>  =(our.bowl src.bowl)
  =/  =egg:gall  (latest:egg-aid:gall !<(egg-any:gall payload))
  ~|  %expected-live-harness-egg-from-this-ship
  ?>  ?=(%live -.egg)
  ?>  =([our.bowl q.byk.bowl] [p.beak.egg q.beak.egg])
  +.old-state.egg
::
++  interrupted  'Interrupted by backup restore. Check the outcome before retrying.'
++  detached-reply  [%native 'restore']
++  close-turn
  |=  ses=session:h
  ^+  ses
  =/  view  (play:hl log.ses)
  ?:  &(?=(~ pending.view) =(~ wait.view) |(?=(~ turn.view) ?=(^ err.view)))  ses
  =/  req=(unit @ud)  ?~(pending.view ~ `req.u.pending.view)
  =/  stop=event:h  [%cancelled req wait.view interrupted]
  ses(log [stop log.ses])
::
::  Even a pending publication may have been sent since the snapshot.
::  Advance its attempt and leave the outcome to explicit reconciliation.
++  fence
  |=  [db=state:hh now=@da sends=(map @uv delivery:t)]
  ^+  db
  =.  queue.db  ~
  =.  active.db  ~
  =.  observations.db
    %-  ~(run by observations.db)
    |=  obs=observation:hh
    ?:(?=(?(%queued %running) phase.obs) obs(phase %cancelled) obs)
  %+  roll  ~(tap by outbox.db)
  |=  [[id=@uv pub=publication:hh] acc=_db]
  ?.  ?=(?(%pending %claimed) status.pub)  acc
  ::  A restore invalidates the old worker without consuming a manual
  ::  resolution, even when the operator has used the last one.
  =/  control  (get-control:hd acc id)
  ::  The hand can have dispatched before the head gets its receipt.
  ::  Copy evidence only for the claiming worker's exact attempt. Keep the
  ::  original binding address even when a failure went somewhere else.
  =/  sent  (~(get by sends) id)
  =/  [external=@t evidence=@t]
    ?.  ?&  ?=(^ sent)
            =(%claimed status.pub)
            =('tlon' hand.pub)
            =('harness-tlon' worker.pub)
            =(attempt.control attempt.u.sent)
            ?=(?(%send %receipt) stage.u.sent)
            !=('' external.u.sent)
        ==
      [external.pub external.pub]
    :-  external.u.sent
    ?~  target.u.sent  external.u.sent
    (rap 3 (address:tlon u.target.u.sent) ' ' external.u.sent ~)
  =.  controls.acc  (~(put by controls.acc) id control(attempt +(attempt.control)))
  =/  updated=publication:hh
    %=  pub
      status  %uncertain
      worker  ''
      external  external
      receipts  [[now %uncertain '' evidence] receipts.pub]
    ==
  acc(outbox (~(put by outbox.acc) id updated))
::
++  drop-review
  |=  bak=current-state
  ^+  bak
  ?.  running.proactivity.bak  bak
  =/  sid  review-sid:pa
  =/  review  (~(get by sessions.bak) sid)
  =?  next.proactivity.bak  ?=(^ review)  (max next.proactivity.bak next-req.u.review)
  %=  bak
    sessions  (~(del by sessions.bak) sid)
    cursors.knowledge  (~(del by cursors.knowledge.bak) sid)
    buffered.dreaming.maintenance.knowledge
      (~(del by buffered.dreaming.maintenance.knowledge.bak) sid)
    running.proactivity  |
  ==
::
++  cancel-runner
  |=  r=runner:runner
  ^+  r
  ::  A runner resumes from its journal and requires contiguous event IDs.
  ::  Keep the IDs and attempt identities, replacing prompts with cancels.
  =.  stream.r  ~
  =.  events.r
    %-  ~(run by events.r)
    |=  event=json
    (put:wire (put:wire event 'type' [%s 'cancel']) 'request' ~)
  r
::
++  schedule
  |=  [job=schedule:cr now=@da]
  ^+  job
  ?:  |(!=(%active state.job) (gth next.job now))  job
  ::  A one-shot or bounded run may already have completed.
  =/  next  ?^(remaining.job ~ (zone-next:calendar pattern.job timezone.job now))
  ?~  next  job(state %paused, reason interrupted)
  job(next u.next)
::
++  fresh
  |=  [live=current-state our=@p]
  ^-  ?
  ?&  =(~ sessions.live)
      =(~ schedules.live)
      =(~ timers.live)
      =(*state:hh hands.live)
      =(~ skills.live)
      =(~ staged.live)
      =(~ records.knowledge.live)
      =(0 writes.workspace.live)
      =(~ book.workspace-notes.live)
      =(~ pending.workspace-notes.live)
      =(~ peers.live)
      =(~ peer-base.live)
      =(~ peer-limits.live)
      =(~ compaction.summary-models.live)
      =(~ lcm.summary-models.live)
      =([%brave ''] search-config.live)
      =('' wording.proactivity.live)
      =('' preferences.proactivity.live)
      on.proactivity.live
      =(~ project-clients.live)
      =(~ registry.runners.live)
      ::  Peer refresh discovers the same-ship proxy even on a fresh install.
      ?:  =(~ mcp-servers.live)
        =(0 local-mcp-seen.live)
      =(mcp-servers.live registry:(ensure:local ~ 0 our &))
      =(~ flows.hosted.live)
      =(~ owner-timezone.live)
      !model-defaults-set.live
      =(prompts.live (my ~[[%'AGENTS.md' default-system:policy]]))
  ==
::
++  head
  |=  [live=current-state bak=current-state our=@p now=@da sends=(map @uv delivery:t)]
  ^+  bak
  ~|  %restore-requires-fresh-harness
  ?>  (fresh live our)
  ::  Keep a destination's provider configuration together, including
  ::  its refresh identity. No OAuth request survives a cold import.
  =?  bak  |(!=('' api-key.live) !=(~ provider-keys.live))
    %=  bak
      api-key  api-key.live
      provider-keys  provider-keys.live
      openai-auth  openai-auth.live
      xai-auth  xai-auth.live
      model-contexts  model-contexts.live
    ==
  =.  bak  (drop-review bak)
  =.  sessions.bak  (~(run by sessions.bak) close-turn)
  =.  hands.bak  (fence hands.bak now sends)
  =.  schedules.bak  (~(run by schedules.bak) |=(job=schedule:cr (schedule job now)))
  =.  timers.bak
    %-  malt
    %+  murn  ~(tap by timers.bak)
    |=  [key=[@t @ta] timer=timer:h]
    ^-  (unit [[@t @ta] timer:h])
    ?:  (gth at.timer now)  `[key timer]
    ?~  every.timer  ~
    `[key timer(at (add now u.every.timer))]
  =.  requests.work-controls.bak
    %-  ~(run by requests.work-controls.bak)
    |=  r=request:wc
    ?.  ?=(?(%pending %running) status.r)  r
    r(status %failed, result `[%| interrupted])
  =.  peer-receipts.bak
    %-  ~(run by peer-receipts.bak)
    |=  r=peer-receipt:h
    ?^(result.r r r(result `[%| interrupted]))
  =.  registry.runners.bak  (~(run by registry.runners.bak) cancel-runner)
  %=  bak
    acp-through  acp-through.live
    acp-prompts  ~
    active.openai-auth  ~
    waiting.openai-auth  ~
    active.xai-auth  ~
    waiting.xai-auth  ~
    hosted  hosted.live
    model-requests  ~
    jobs.runners  ~
    wake.runners  ~
    search-requests  ~
    local-mcp  ~
    streams  ~
    asks  ~
    serving  ~
    peer-active  ~
    subs  ~
    ::  The source can dispatch after export, even if its watch is still
    ::  opening. Only observe the result on this pier.
    pending.workspace-notes
      ?~  pending.workspace-notes.bak  ~
      =/  prior  u.pending.workspace-notes.bak
      `prior(sent &, uncertain &, reply detached-reply)
    connected.workspace-notes  |
    schedule-wake  ~
    wake.knowledge  ~
    pending.knowledge  ~
    compactions.maintenance.knowledge  ~
    turns.knowledge  ~
    pending.proactivity  ~
    waiting.proactivity  ~
  ==
::
++  fresh-hand
  |=  live=state-13:t
  ^-  ?
  ?&  =(~ lanes.live)
      =(~ routes.live)
      =(~ jobs.live)
      =(~ deliveries.live)
      =(~ by-id.approvals.live)
      =(~ tool-receipts.live)
      =(~ edits.automation.live)
      =(~ trusted.policy.live)
      =(~ allowed.policy.live)
      =(~ invite-allowed.policy.live)
      =(~ channels.policy.live)
      =(~ dm-grants.policy.live)
      =(~ channel-grants.policy.live)
      =(0 epoch.live)
  ==
::
::  Creating a disabled task takes an add and a pause. If the head has
::  the job but the hand still owes the pause, apply it before the first
::  schedule wake, even if Steward has yet to replay the command.
++  holds
  |=  bak=state-13:t
  ^-  (map @uv @p)
  %-  malt
  %+  murn  ~(val by edits.automation.bak)
  |=  edit=task-edit:t
  ^-  (unit [@uv @p])
  ?.  &(=(owner.policy.bak `owner.edit) ?=([[%pause @] ~] steps.edit))  ~
  `[id.i.steps.edit owner.edit]
::
++  held
  |=  [jobs=schedules:cr pending=(map @uv @p)]
  ^-  (list @uv)
  %+  murn  ~(tap by pending)
  |=  [id=@uv owner=@p]
  ^-  (unit @uv)
  =/  job  (~(get by jobs) id)
  ?~  job  ~
  ?.  (owned:automation u.job owner)  ~
  ?.  |(=(%active state.u.job) &(=(%paused state.u.job) =(reason.u.job interrupted)))  ~
  `id
::
++  hand
  |=  [bak=state-13:t schedules=schedules:cr now=@da]
  ^+  bak
  ::  A replayed interval create needs its original anchor to reproduce
  ::  the head's request fingerprint, even before the first result arrived.
  =.  names.automation.bak
    %+  roll  ~(tap by edits.automation.bak)
    |=  [[request=@uv edit=task-edit:t] acc=_names.automation.bak]
    ?.  ?&  ?=(%created -.answer.edit)
            ?=(~ open.edit)
            ?=(^ names.edit)
            =(owner.policy.bak `owner.edit)
        ==
      acc
    =/  id  (job-id:automation request)
    =/  job  (~(get by schedules) id)
    ?~  job  acc
    ?.  &((owned:automation u.job owner.edit) =(id id.u.names.edit))  acc
    (~(put by acc) id task-names.u.names.edit)
  ::  Head history is authoritative. The next Activity fact starts at the
  ::  restore boundary, and Steward gets the head's current schedule set.
  %=  bak
    deferred  ~
    activity-through  now
    ::  Invitation catch-up reads Chat directly, outside the Activity feed.
    after  (max after.bak now)
    catching-up  |
    watching  |
    busy.approvals  ~
    schedules.automation  schedules
    edits.automation  ~
    projected.automation  |
    after.lens  now
    records.lens  ~
    deliveries  ~
    jobs  ~
    computing  ~
    listeners  ~
    uploads  ~
    browser-entries  ~
    tool-receipts
      %-  ~(run by tool-receipts.bak)
      |=  r=tool-receipt:t
      ?:(=(%sending stage.r) r(stage %uncertain, body interrupted) r)
    wake  ~
  ==
--
