::  Gall persistence envelope. Runtime bookkeeping is not session semantics.
/-  h=harness, hh=harness-hand, ac=acp, oauth=harness-oauth, corpus=harness-corpus,
    cron=harness-cron, work=harness-workspace
/-  hn=harness-notes
/-  ws=harness-workspace-search
/-  pc=harness-project-client
/-  wc=harness-work-control
/-  hosted=harness-hosted
/-  runner=harness-runner, memory=harness-memory
/-  l=harness-lcm
|%
+$  state-0
  $:  %0
      prompts=prompts:h
      knowledge=state:memory
      model-contexts=model-contexts:h
      runners=state:runner
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth
      hosted=state:hosted
      workspace=state:work
      work-controls=state:wc
      project-clients=state:pc
      workspace-search=state:ws
      workspace-notes=state:hn
      schedules=(map @uv schedule:cron)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h @t] local-mcp-progress:h)
      peer-receipts=(map [@p ask-id:h] peer-receipt:h)
      peer-active=(map session-id:h [ship=@p id=ask-id:h])
      remote-access=(map @p peer-access:h)
      announced-access=(map @p peer-grant:h)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h
      corpus=state:corpus
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session:h)
      timers=(map [session-id:h @ta] timer:h)
      subs=(map session-id:h [parent=session-id:h call-id=@t])
      skills=(map @t skill:h)
      staged=(map @t skill:h)
      rehearsals=(map session-id:h @t)
      peers=(map ship peer-grant:h)
      peer-base=(unit config:h)
      asks=(map ask-id:h [sid=session-id:h call-id=@t =ship])
      serving=(map session-id:h (list [=ship id=ask-id:h]))
      jobs=(map @ta [sid=session-id:h call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h [connection=connection-id:v1:ac request-id=json cursor=@ud])
      acp-through=(map connection-id:v1:ac @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:v1:ac request-id=json])
      next-model-request=@ud
      defaults=config:h
      mcp-servers=(map mcp-server-id:h mcp-server:h)
      streams=(map [session-id:h @ud] stream-progress)
      hands=state:hh
      openai-auth=state:oauth
      search-config=search-config:h
      search-requests=search-requests:h
      js-timeouts=(map session-id:h @dr)
  ==
::  The shape saved before a session's model settings became its own and
::  optional: every recorded configuration was a full one. Frozen, with the
::  parts of the head's state that hold session logs.
+$  state-f0
  $:  %0
      prompts=prompts:h
      knowledge=memory-f0
      model-contexts=model-contexts:h
      runners=state:runner
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth
      hosted=state:hosted
      workspace=state:work
      work-controls=state:wc
      project-clients=state:pc
      workspace-search=state:ws
      workspace-notes=state:hn
      schedules=(map @uv schedule:cron)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h @t] local-mcp-progress:h)
      peer-receipts=(map [@p ask-id:h] peer-receipt:h)
      peer-active=(map session-id:h [ship=@p id=ask-id:h])
      remote-access=(map @p peer-access:h)
      announced-access=(map @p peer-grant:h)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h
      corpus=corpus-f0
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session-f0)
      timers=(map [session-id:h @ta] timer:h)
      subs=(map session-id:h [parent=session-id:h call-id=@t])
      skills=(map @t skill:h)
      staged=(map @t skill:h)
      rehearsals=(map session-id:h @t)
      peers=(map ship peer-grant:h)
      peer-base=(unit config:h)
      asks=(map ask-id:h [sid=session-id:h call-id=@t =ship])
      serving=(map session-id:h (list [=ship id=ask-id:h]))
      jobs=(map @ta [sid=session-id:h call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h [connection=connection-id:v1:ac request-id=json cursor=@ud])
      acp-through=(map connection-id:v1:ac @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:v1:ac request-id=json])
      next-model-request=@ud
      defaults=config:h
      mcp-servers=(map mcp-server-id:h mcp-server:h)
      streams=(map [session-id:h @ud] stream-progress)
      hands=state:hh
      openai-auth=state:oauth
      search-config=search-config:h
      search-requests=search-requests:h
      js-timeouts=(map session-id:h @dr)
  ==
+$  event-f0  (event-of:h config:h)
+$  session-f0  [log=(list event-f0) next-req=@ud]
+$  job-f0
  $:  sid=@t
      input=@uv
      log=(list event-f0)
      stop=(list event-f0)
      at=@ud
      sent=@da
      barrier=@ud
      config=config:h
      evidence=(list evidence:memory)
      bytes=@ud
      attempts=@ud
  ==
+$  pending-f0
  [id=@ud job=job-f0 config=config:h barrier=@ud deadline=@da bases=(map @t @ud)]
+$  dreaming-f0
  $:  enabled=$~(| ?)
      due=(unit @da)
      buffered=(map @t job-f0)
      last=(unit @da)
      changes=@ud
  ==
+$  memory-f0
  $:  maintenance=[dreaming=dreaming-f0 compactions=(map @t pending-f0)]
      records=(map @t record:memory)
      index=(map @t bucket:memory)
      general=(map @t (list @t))
      revision=@ud
      barrier=@ud
      disabled=(set @t)
      turns=(map @t selection:memory)
      cursors=(map @t (list event-f0))
      jobs=(map @ud job-f0)
      queued=(map @t @ud)
      head=@ud
      next=@ud
      pending=(unit pending-f0)
      wake=(unit @da)
      usage=usage:h
      status=@t
  ==
+$  conversation-f0
  $:  sid=session-id:h
      seen=(list event-f0)
      reverse=(list event-f0)
      forward=(list event-f0)
      incoming=(list event-f0)
      view=view-f0
      source=(unit input-source:h)
      sent=@da
      author=@t
      records=(map @ud record:corpus)
      count=@ud
  ==
::  The corpus's cached view as saved then: a full configuration, and no
::  turn of its own.
+$  view-f0
  $:  config=config:h
      route=(unit [req=@ud =config:h])
      summary=(unit @t)
      items=(list item:h)
      pending=(unit [req=@ud kind=request-kind:h])
      wait=(set @t)
      total=usage:h
      err=(unit @t)
      cancelled=(unit @t)
      origin=(unit [from=session-id:h at=@ud])
      compaction=(unit compaction-plan:h)
      compact-usage=usage:h
      compact-attempts=@ud
      memory=(map @t @t)
      revision=@ud
      positions=(list @ud)
      lcm=forest:l
      lcm-plan=(unit lcm-plan:h)
  ==
+$  corpus-f0
  $:  index=index:corpus
      names=(map session-id:h scope:corpus)
      scopes=(map scope:corpus conversation-f0)
      next=@uv
      front=(list scope:corpus)
      back=(list scope:corpus)
      queued=(set scope:corpus)
      count=@ud
  ==
::  Persisted envelope accepted only by prompt-layer migration.
+$  state-p0
  $:  %0
      knowledge=memory-f0
      model-contexts=model-contexts:h
      runners=state:runner
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth
      hosted=state:hosted
      workspace=state:work
      work-controls=state:wc
      project-clients=state:pc
      workspace-search=state:ws
      workspace-notes=state:hn
      schedules=(map @uv schedule:cron)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h @t] local-mcp-progress:h)
      peer-receipts=(map [@p ask-id:h] peer-receipt:h)
      peer-active=(map session-id:h [ship=@p id=ask-id:h])
      remote-access=(map @p peer-access:h)
      announced-access=(map @p peer-grant:h)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h
      corpus=corpus-f0
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session-f0)
      timers=(map [session-id:h @ta] timer:h)
      subs=(map session-id:h [parent=session-id:h call-id=@t])
      skills=(map @t skill:h)
      staged=(map @t skill:h)
      rehearsals=(map session-id:h @t)
      peers=(map ship peer-grant:h)
      peer-base=(unit config:h)
      asks=(map ask-id:h [sid=session-id:h call-id=@t =ship])
      serving=(map session-id:h (list [=ship id=ask-id:h]))
      jobs=(map @ta [sid=session-id:h call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h [connection=connection-id:v1:ac request-id=json cursor=@ud])
      acp-through=(map connection-id:v1:ac @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:v1:ac request-id=json])
      next-model-request=@ud
      defaults=config:h
      mcp-servers=(map mcp-server-id:h mcp-server:h)
      streams=(map [session-id:h @ud] stream-progress)
      hands=state:hh
      openai-auth=state:oauth
      search-config=search-config:h
      search-requests=search-requests:h
      js-timeouts=(map session-id:h @dr)
  ==
::  The head's shape before a recurring schedule's run count became
::  optional. Persisted envelope accepted only by schedule migration.
+$  state-s0
  $_  [%0 knowledge=*memory-f0 =>(*state-m0 +)]
::  The schedule record saved by every shape before state-p0: remaining was a
::  bare count. Frozen, so a change to the current record cannot change what
::  an older save decodes as.
+$  job-s0
  $:  kind=?(%prompt %reminder)
      timezone=@t
      destination=@t
      sid=@t
      run-sid=@t
      expression=@t
      pattern=pattern:cron
      prompt=@t
      tools=(list tool-grant:h)
      next=@da
      remaining=@ud
      state=?(%active %paused %cancelled %complete)
      reason=@t
      last=(unit @uv)
  ==
+$  schedule-s0
  $:  binding=@t
      actor=@t
      hand=@t
      fingerprint=@uvH
      job-s0
  ==
::  Persisted envelope accepted only by memory migration.
+$  state-m0
  $:  %0
      model-contexts=model-contexts:h
      runners=state:runner
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth
      hosted=state:hosted
      workspace=state:work
      work-controls=state:wc
      project-clients=state:pc
      workspace-search=state:ws
      workspace-notes=state:hn
      schedules=(map @uv schedule-s0)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h @t] local-mcp-progress:h)
      peer-receipts=(map [@p ask-id:h] peer-receipt:h)
      peer-active=(map session-id:h [ship=@p id=ask-id:h])
      remote-access=(map @p peer-access:h)
      announced-access=(map @p peer-grant:h)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h
      corpus=corpus-f0
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session-f0)
      timers=(map [session-id:h @ta] timer:h)
      subs=(map session-id:h [parent=session-id:h call-id=@t])
      skills=(map @t skill:h)
      staged=(map @t skill:h)
      rehearsals=(map session-id:h @t)
      peers=(map ship peer-grant:h)
      peer-base=(unit config:h)
      asks=(map ask-id:h [sid=session-id:h call-id=@t =ship])
      serving=(map session-id:h (list [=ship id=ask-id:h]))
      jobs=(map @ta [sid=session-id:h call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h [connection=connection-id:v1:ac request-id=json cursor=@ud])
      acp-through=(map connection-id:v1:ac @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:v1:ac request-id=json])
      next-model-request=@ud
      defaults=config:h
      mcp-servers=(map mcp-server-id:h mcp-server:h)
      streams=(map [session-id:h @ud] stream-progress)
      hands=state:hh
      openai-auth=state:oauth
      search-config=search-config:h
      search-requests=search-requests:h
      js-timeouts=(map session-id:h @dr)
  ==
::  Persisted envelope accepted only by state migration.
+$  state-c0
  $:  %0
      runners=state:runner
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth
      hosted=state:hosted
      workspace=state:work
      work-controls=state:wc
      project-clients=state:pc
      workspace-search=state:ws
      workspace-notes=state:hn
      schedules=(map @uv schedule-s0)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h @t] local-mcp-progress:h)
      peer-receipts=(map [@p ask-id:h] peer-receipt:h)
      peer-active=(map session-id:h [ship=@p id=ask-id:h])
      remote-access=(map @p peer-access:h)
      announced-access=(map @p peer-grant:h)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h
      corpus=corpus-f0
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session-f0)
      timers=(map [session-id:h @ta] timer:h)
      subs=(map session-id:h [parent=session-id:h call-id=@t])
      skills=(map @t skill:h)
      staged=(map @t skill:h)
      rehearsals=(map session-id:h @t)
      peers=(map ship peer-grant:h)
      peer-base=(unit config:h)
      asks=(map ask-id:h [sid=session-id:h call-id=@t =ship])
      serving=(map session-id:h (list [=ship id=ask-id:h]))
      jobs=(map @ta [sid=session-id:h call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h [connection=connection-id:v1:ac request-id=json cursor=@ud])
      acp-through=(map connection-id:v1:ac @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:v1:ac request-id=json])
      next-model-request=@ud
      defaults=config:h
      mcp-servers=(map mcp-server-id:h mcp-server:h)
      streams=(map [session-id:h @ud] stream-progress)
      hands=state:hh
      openai-auth=state:oauth
      search-config=search-config:h
      search-requests=search-requests:h
      js-timeouts=(map session-id:h @dr)
  ==
::  Persisted envelope accepted only by state migration.
+$  state-r0
  $:  %0
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth
      hosted=state:hosted
      workspace=state:work
      work-controls=state:wc
      project-clients=state:pc
      workspace-search=state:ws
      workspace-notes=state:hn
      schedules=(map @uv schedule-s0)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h @t] local-mcp-progress:h)
      peer-receipts=(map [@p ask-id:h] peer-receipt:h)
      peer-active=(map session-id:h [ship=@p id=ask-id:h])
      remote-access=(map @p peer-access:h)
      announced-access=(map @p peer-grant:h)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h
      corpus=corpus-f0
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session-f0)
      timers=(map [session-id:h @ta] timer:h)
      subs=(map session-id:h [parent=session-id:h call-id=@t])
      skills=(map @t skill:h)
      staged=(map @t skill:h)
      rehearsals=(map session-id:h @t)
      peers=(map ship peer-grant:h)
      peer-base=(unit config:h)
      asks=(map ask-id:h [sid=session-id:h call-id=@t =ship])
      serving=(map session-id:h (list [=ship id=ask-id:h]))
      jobs=(map @ta [sid=session-id:h call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h [connection=connection-id:v1:ac request-id=json cursor=@ud])
      acp-through=(map connection-id:v1:ac @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:v1:ac request-id=json])
      next-model-request=@ud
      defaults=config:h
      mcp-servers=(map mcp-server-id:h mcp-server:h)
      streams=(map [session-id:h @ud] stream-progress)
      hands=state:hh
      openai-auth=state:oauth
      search-config=search-config:h
      search-requests=search-requests:h
      ::  per-session run_js CPU-time bound; absent = the default, 0 = no limit
      js-timeouts=(map session-id:h @dr)
  ==
::  state-le: the pre-js-timeouts shape, used only to migrate old state.
+$  state-le
  $:  %0
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth
      hosted=state:hosted
      workspace=state:work
      work-controls=state:wc
      project-clients=state:pc
      workspace-search=state:ws
      workspace-notes=state:hn
      schedules=(map @uv schedule-s0)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h @t] local-mcp-progress:h)
      peer-receipts=(map [@p ask-id:h] peer-receipt:h)
      peer-active=(map session-id:h [ship=@p id=ask-id:h])
      remote-access=(map @p peer-access:h)
      announced-access=(map @p peer-grant:h)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h
      corpus=corpus-f0
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session-f0)
      timers=(map [session-id:h @ta] timer:h)
      subs=(map session-id:h [parent=session-id:h call-id=@t])
      skills=(map @t skill:h)
      staged=(map @t skill:h)
      rehearsals=(map session-id:h @t)
      peers=(map ship peer-grant:h)
      peer-base=(unit config:h)
      asks=(map ask-id:h [sid=session-id:h call-id=@t =ship])
      serving=(map session-id:h (list [=ship id=ask-id:h]))
      jobs=(map @ta [sid=session-id:h call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h [connection=connection-id:v1:ac request-id=json cursor=@ud])
      acp-through=(map connection-id:v1:ac @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:v1:ac request-id=json])
      next-model-request=@ud
      defaults=config:h
      mcp-servers=(map mcp-server-id:h mcp-server:h)
      streams=(map [session-id:h @ud] stream-progress)
      hands=state:hh
      openai-auth=state:oauth
      search-config=search-config:h
      search-requests=search-requests:h
  ==
+$  stream-progress  [body=@t sent=@ud]
--
