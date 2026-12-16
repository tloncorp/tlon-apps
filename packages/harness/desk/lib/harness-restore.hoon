::  A cold import keeps history but owns none of the source pier's effects.
/-  *harness-store, h=harness, hh=harness-hand, cr=harness-cron,
    wc=harness-work-control, runner=harness-runner, t=harness-tlon
/+  local=harness-local-mcp
/+  hl=harness, hd=harness-hand, policy=harness-defaults, calendar=harness-schedule
|%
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
  |=  [db=state:hh now=@da]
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
  =/  attempt  attempt:(get-control:hd acc id)
  =/  result
    %:  resolve:hd  acc
      [%resolve hand.pub id attempt %uncertain external.pub interrupted]
      now
    ==
  ~|  %cannot-fence-publication
  ?>  ?=(%& -.result)
  db.p.result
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
      =('' preferences.proactivity.live)
      on.proactivity.live
      =(~ project-clients.live)
      =(~ registry.runners.live)
      ::  Peer refresh discovers the same-ship proxy even on a fresh install.
      |(=(~ mcp-servers.live) =(mcp-servers.live registry:(ensure:local ~ 0 our &)))
      =(~ flows.hosted.live)
      =(~ owner-timezone.live)
      !model-defaults-set.live
      =(prompts.live (my ~[[%'AGENTS.md' default-system:policy]]))
  ==
::
++  head
  |=  [live=current-state bak=current-state our=@p now=@da]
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
  =.  sessions.bak  (~(run by sessions.bak) close-turn)
  =.  hands.bak  (fence hands.bak now)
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
  =.  registry.runners.bak
    %-  ~(run by registry.runners.bak)
    |=  r=runner:runner
    r(stream ~, events ~, acknowledged (dec next.r))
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
    running.proactivity  |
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
++  hand
  |=  [bak=state-13:t schedules=schedules:cr now=@da]
  ^+  bak
  ::  Head history is authoritative. The next Activity fact starts at the
  ::  restore boundary, and Steward gets the head's current schedule set.
  %=  bak
    deferred  ~
    activity-through  now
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
