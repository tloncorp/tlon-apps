::  A cold import keeps history but owns none of the source pier's effects.
/-  *harness-store, h=harness, hh=harness-hand, cr=harness-cron,
    wc=harness-work-control, runner=harness-runner, t=harness-tlon
/+  local=harness-local-mcp, pa=harness-proactivity, wire=harness-provider-wire
/+  automation=harness-tlon-automation, tlon=harness-tlon-policy, transport=harness-runner
/+  hl=harness, hd=harness-hand, policy=harness-defaults, calendar=harness-schedule
/+  corpus-lib=harness-corpus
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
++  drop-temporary
  |=  [sid=session-id:h bak=current-state]
  ^+  bak
  %=  bak
    sessions  (~(del by sessions.bak) sid)
    modified  (~(del by modified.bak) sid)
    corpus  (retire:corpus-lib corpus.bak sid)
    cursors.knowledge  (~(del by cursors.knowledge.bak) sid)
    buffered.dreaming.maintenance.knowledge
      (~(del by buffered.dreaming.maintenance.knowledge.bak) sid)
  ==
::
++  drop-review
  |=  bak=current-state
  ^+  bak
  ?.  running.proactivity.bak  bak
  =/  sid  review-sid:pa
  =/  review  (~(get by sessions.bak) sid)
  =?  next.proactivity.bak  ?=(^ review)  (max next.proactivity.bak next-req.u.review)
  (drop-temporary sid bak(running.proactivity |))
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
++  cancel-runners
  |=  db=state:runner
  ^+  db
  =.  registry.db  (~(run by registry.db) cancel-runner)
  ::  A runner can journal and claim a prompt before its acknowledgement
  ::  arrives. A claimed attempt needs a cancel beyond that journal cursor.
  =.  registry.db
    %+  roll  ~(val by jobs.db)
    |=  [job=job:runner acc=_registry.db]
    =/  id  runner.request.job
    =/  r  (~(got by acc) id)
    =/  buffered
      %+  lien  ~(val by events.r)
      |=(event=json =(attempt.request.job (str:wire event 'attemptId')))
    ?:  &(!claimed.job buffered)  acc
    =/  value  (envelope:transport request.job(body ~) 'cancel')
    =/  queued  (enqueue:transport r value)
    ?>  ?=(%& -.queued)
    (~(put by acc) id p.queued)
  db(jobs ~, wake ~)
::
++  schedule
  |=  [job=schedule:cr now=@da pause=(unit @p)]
  ^+  job
  ?:  &(?=(^ pause) (owned:automation job u.pause))
    job(state %paused, reason 'Paused by the owner')
  ?:  (gth next.job now)  job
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
      !enabled.dreaming.maintenance.knowledge.live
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
  ::  Only rehearsals are disposable. Keep ordinary subagent transcripts.
  =.  bak
    %+  roll  ~(tap in ~(key by rehearsals.bak))
    |=  [sid=session-id:h acc=_bak]
    (drop-temporary sid acc)
  =.  sessions.bak  (~(run by sessions.bak) close-turn)
  =.  hands.bak  (fence hands.bak now sends)
  =.  timers.bak
    %-  malt
    %+  murn  ~(tap by timers.bak)
    |=  [key=[@t @ta] timer=timer:h]
    ^-  (unit [[@t @ta] timer:h])
    ?:  (gth at.timer now)  `[key timer]
    ?~  every.timer  ~
    `[key timer(at (add now u.every.timer))]
  ::  A Notes receipt can still settle a confirmed work request. Detach
  ::  client replies but keep this local result route through observation.
  =/  linked=(unit @uv)
    ?~  pending.workspace-notes.bak  ~
    =/  reply  reply.u.pending.workspace-notes.bak
    ?.(?=(%work -.reply) ~ `id.reply)
  =.  requests.work-controls.bak
    %-  malt
    %+  turn  ~(tap by requests.work-controls.bak)
    |=  [id=@uv r=request:wc]
    :-  id
    ?.  ?=(?(%pending %running) status.r)  r
    ::  Surface the interruption until a receipt replaces it. Only the
    ::  linked request stays open to a result from Notes.
    =.  result.r  `[%| interrupted]
    ?:  &(=(%running status.r) =(`id linked))  r
    r(status %failed)
  =.  peer-receipts.bak
    %-  ~(run by peer-receipts.bak)
    |=  r=peer-receipt:h
    ?^(result.r r r(result `[%| interrupted]))
  =.  runners.bak  (cancel-runners runners.bak)
  %=  bak
    acp-through  acp-through.live
    acp-prompts  ~
    active.openai-auth  ~
    waiting.openai-auth  ~
    active.xai-auth  ~
    waiting.xai-auth  ~
    hosted  hosted.live
    model-requests  ~
    search-requests  ~
    local-mcp  ~
    streams  ~
    asks  ~
    serving  ~
    peer-active  ~
    subs  ~
    rehearsals  ~
    ::  The source can dispatch after export, even if its watch is still
    ::  opening. Only observe the result on this pier.
    pending.workspace-notes
      ?~  pending.workspace-notes.bak  ~
      =/  prior  u.pending.workspace-notes.bak
      `prior(sent &, uncertain &, reply ?^(linked reply.prior detached-reply))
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
  |=  live=state-14:t
  ^-  ?
  ?&  =(~ lanes.live)
      =(~ routes.live)
      =(~ jobs.live)
      =(~ deliveries.live)
      =(~ by-id.approvals.live)
      =(~ tool-receipts.live)
      =(~ post-proofs.live)
      =(~ edits.automation.live)
      ::  An explicit Lens opt-out records the owner and cutoff even
      ::  when the automatically seeded owner leaves the epoch at zero.
      =(*lens-sync:t lens.live)
      =(~ trusted.policy.live)
      =(~ allowed.policy.live)
      =(~ invite-allowed.policy.live)
      =(~ channels.policy.live)
      =(~ dm-grants.policy.live)
      =(~ channel-grants.policy.live)
      =(0 epoch.live)
  ==
::
::  Fence a stop before the first wake, even if Steward has yet to
::  replay the command. A disabled create ends in a pause after the add.
++  holds
  |=  bak=state-14:t
  ^-  (map @uv @p)
  %-  malt
  %+  murn  ~(val by edits.automation.bak)
  |=  edit=task-edit:t
  ^-  (unit [@uv @p])
  ?.  =(owner.policy.bak `owner.edit)  ~
  ?~  steps.edit  ~
  =/  step  (rear steps.edit)
  ?:  ?=(?(%pause %delete) -.step)  `[id.step owner.edit]
  ?.  ?&  ?=(%edit -.step)
          ?=(%o -.args.step)
          =(`[%b |] (~(get by p.args.step) 'enabled'))
      ==
    ~
  `[id.step owner.edit]
::
++  hand
  |=  [bak=state-14:t schedules=schedules:cr now=@da]
  ^+  bak
  ::  A replayed interval create needs its original anchor to reproduce
  ::  the head's request fingerprint, even before the first result arrived.
  =.  names.automation.bak
    %+  roll  ~(tap by edits.automation.bak)
    |=  [[request=@uv edit=task-edit:t] acc=_names.automation.bak]
    ?.  &(?=(~ open.edit) ?=(^ names.edit) =(owner.policy.bak `owner.edit))  acc
    =/  id  id.u.names.edit
    =/  job  (~(get by schedules) id)
    ?~  job  acc
    ?.  (owned:automation u.job owner.edit)  acc
    ?:  ?=(%created -.answer.edit)
      ?.  =(id (job-id:automation request))  acc
      (~(put by acc) id task-names.u.names.edit)
    ::  The head can apply the edit before the hand sees its result.
    ::  Keep only the cadence confirmed by the head, so a replay of an
    ::  unanchored interval counts from the edit, not the restore.
    ?.  ?=(%updated -.answer.edit)  acc
    =/  every  every.task-names.u.names.edit
    ?.  ?&  =(id.answer.edit (scot %uv id))
            ?=(^ every)
            =('UTC' timezone.u.job)
            =(expression.u.every expression.u.job)
        ==
      acc
    =/  prior  (~(gut by acc) id *task-names:t)
    (~(put by acc) id prior(every every))
  ::  Treat a posted form or wallet request as an expired card. Its
  ::  timeout can only revoke it. Keep the server identity until then.
  =.  browser-entries.bak
    %-  malt
    %+  murn  ~(tap by browser-entries.bak)
    |=  [id=@uv entry=browser-entry:t]
    ^-  (unit [@uv browser-entry:t])
    ?.  ?=(?(%post %wait %check) -.phase.entry)  ~
    `[id now %post result.phase.entry]
  ::  Head history is authoritative. The next Activity fact starts at the
  ::  restore boundary. Preserve projection ownership so an empty head
  ::  clears our own Steward mirror but leaves another runtime's tasks.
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
    after.lens  now
    records.lens  ~
    deliveries  ~
    jobs  ~
    computing  ~
    listeners  ~
    uploads  ~
    tool-receipts
      %-  malt
      %+  turn  ~(tap by tool-receipts.bak)
      |=  [id=@uv r=tool-receipt:t]
      :-  id
      ?:  (~(has by browser-entries.bak) id)  r
      ?:(=(%sending stage.r) r(stage %uncertain, body interrupted) r)
    wake  ~
  ==
--
