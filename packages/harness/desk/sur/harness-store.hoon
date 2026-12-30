::  Gall persistence envelope. Runtime bookkeeping is not session semantics.
/-  h=harness, hh=harness-hand, ac=acp, oauth=harness-oauth, corpus=harness-corpus,
    cron=harness-cron, work=harness-workspace
/-  hn=harness-notes
/-  ws=harness-workspace-search
/-  pc=harness-project-client
/-  wc=harness-work-control
/-  hosted=harness-hosted
/-  runner=harness-runner, memory=harness-memory
/-  hv=harness-ver
::
::  Every saved shape has its own version tag and is written out in full, in
::  the frozen types of sur/harness-ver. A change to the saved shape, or to a
::  type it embeds, adds the next state-N under the next tag, moves
::  +current-state to it and adds one step from the shape it replaces to
::  lib/harness-store. A shape, once released, is never edited.
|%
+$  current-state  state-13
+$  any-state  $%(state-13 state-12 state-11 state-10 state-9 state-8 state-7 state-6 state-5 state-4 state-3 state-2 state-1 state-0)
::  Records saved under earlier tags with their own model off OpenRouter were
::  converted once to not require zero data retention, a fork's excepted.
+$  state-13
  $:  %13
      model-defaults=model-contexts:h:v1:hv
      long-contexts=(set @t)
      schedule-checkpoints=(map @t (unit [checked=@da report=@t]))
      basic-preset=(unit hosted-preset:h:v6:hv)
      proactivity=state:pv:v10:hv
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v8:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v9:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v8:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v8:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  The reviewer follows the desk unless the ship overrides it.
+$  state-12
  $:  %12
      model-defaults=model-contexts:h:v1:hv
      long-contexts=(set @t)
      schedule-checkpoints=(map @t (unit [checked=@da report=@t]))
      basic-preset=(unit hosted-preset:h:v6:hv)
      proactivity=state:pv:v10:hv
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v8:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v9:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v8:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v8:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  Provider working windows, long-context opt-ins and isolated schedule state.
+$  state-11
  $:  %11
      model-defaults=model-contexts:h:v1:hv
      long-contexts=(set @t)
      schedule-checkpoints=(map @t (unit [checked=@da report=@t]))
      basic-preset=(unit hosted-preset:h:v6:hv)
      proactivity=state:pv:v5:hv
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v8:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v9:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v8:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v8:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  A schedule says whether a run's reply is posted.
+$  state-10
  $:  %10
      basic-preset=(unit hosted-preset:h:v6:hv)
      proactivity=state:pv:v5:hv
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v8:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v9:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v8:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v8:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  A session's log may hold a context reset.
+$  state-9
  $:  %9
      basic-preset=(unit hosted-preset:h:v6:hv)
      proactivity=state:pv:v5:hv
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v8:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v8:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v8:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  A conversation's own record says whether it requires zero data
::  retention, and its model settings no longer do.
+$  state-8
  $:  %8
      basic-preset=(unit hosted-preset:h:v6:hv)
      proactivity=state:pv:v5:hv
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v7:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v7:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v7:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  Managed model preset and owner proactivity.
+$  state-7
  $:  %7
      basic-preset=(unit hosted-preset:h:v6:hv)
      proactivity=state:pv:v5:hv
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v3:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v4:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v3:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  Owner proactivity.
+$  state-6
  $:  %6
      proactivity=state:pv:v5:hv
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v3:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v4:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v3:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  Corpus records gained tool names and conversations gained per-scope stats.
+$  state-5
  $:  %5
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v3:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v4:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v3:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  run_js is gone, and with it its running jobs and per-conversation time
::  limits.
+$  state-4
  $:  %4
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v3:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v3:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v3:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
  ==
::  Sessions can resolve live default prompts with a session-local suffix or
::  pin custom instructions; the corpus's cached view holds prompt-pinned and
::  prompt-suffix.
+$  state-3
  $:  %3
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v3:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v3:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v3:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      jobs=(map @ta [sid=session-id:h:v1:hv call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
      js-timeouts=(map session-id:h:v1:hv @dr)
  ==
::  A session records its own model settings only when they were chosen in
::  it, and the corpus's cached view holds the model settings of the turn
::  under way.
+$  state-2
  $:  %2
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v2:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v2:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v2:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      jobs=(map @ta [sid=session-id:h:v1:hv call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
      js-timeouts=(map session-id:h:v1:hv @dr)
  ==
+$  state-1
  $:  %1
      token-usage=month-usage:h:v1:hv
      owner-timezone=(unit @t)
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v1:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v1:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v1:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      jobs=(map @ta [sid=session-id:h:v1:hv call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
      js-timeouts=(map session-id:h:v1:hv @dr)
  ==
::  The last shape saved under %0, and the only one of them +any-state
::  holds. The shapes after it in this file were also saved under %0, before
::  shapes had their own tags, and are told apart by their fields. No shape
::  joins them.
+$  state-0
  $:  %0
      prompts=prompts:h:v1:hv
      knowledge=state:memory:v1:hv
      model-contexts=model-contexts:h:v1:hv
      runners=state:runner:v1:hv
      model-defaults-set=$~(| ?)
      xai-auth=state:oauth:v1:hv
      hosted=state:hosted:v1:hv
      workspace=state:work:v1:hv
      work-controls=state:wc:v1:hv
      project-clients=state:pc:v1:hv
      workspace-search=state:ws:v1:hv
      workspace-notes=state:hn:v1:hv
      schedules=(map @uv schedule:cron:v1:hv)
      schedule-wake=(unit @da)
      local-mcp-seen=@ud
      local-mcp=(map [session-id:h:v1:hv @t] local-mcp-progress:h:v1:hv)
      peer-receipts=(map [@p ask-id:h:v1:hv] peer-receipt:h:v1:hv)
      peer-active=(map session-id:h:v1:hv [ship=@p id=ask-id:h:v1:hv])
      remote-access=(map @p peer-access:h:v1:hv)
      announced-access=(map @p peer-grant:h:v1:hv)
      welcome-seen=@ud
      peer-budget-resets=(map @p @ud)
      peer-limits=(map @p @ud)
      summary-models=summary-models:h:v1:hv
      corpus=state:corpus:v1:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h:v1:hv @da)
      sessions=(map session-id:h:v1:hv session:h:v1:hv)
      timers=(map [session-id:h:v1:hv @ta] timer:h:v1:hv)
      subs=(map session-id:h:v1:hv [parent=session-id:h:v1:hv call-id=@t])
      skills=(map @t skill:h:v1:hv)
      staged=(map @t skill:h:v1:hv)
      rehearsals=(map session-id:h:v1:hv @t)
      peers=(map ship peer-grant:h:v1:hv)
      peer-base=(unit config:h:v1:hv)
      asks=(map ask-id:h:v1:hv [sid=session-id:h:v1:hv call-id=@t =ship])
      serving=(map session-id:h:v1:hv (list [=ship id=ask-id:h:v1:hv]))
      jobs=(map @ta [sid=session-id:h:v1:hv call-id=@t deadline=@da])
      api-key=@t
      acp-prompts=(map session-id:h:v1:hv [connection=connection-id:ac:v1:hv request-id=json cursor=@ud])
      acp-through=(map connection-id:ac:v1:hv @ud)
      provider-keys=(map @t @t)
      model-requests=(map @ud [connection=connection-id:ac:v1:hv request-id=json])
      next-model-request=@ud
      defaults=config:h:v1:hv
      mcp-servers=(map mcp-server-id:h:v1:hv mcp-server:h:v1:hv)
      streams=(map [session-id:h:v1:hv @ud] stream-progress:store:v1:hv)
      hands=state:hh:v1:hv
      openai-auth=state:oauth:v1:hv
      search-config=search-config:h:v1:hv
      search-requests=search-requests:h:v1:hv
      js-timeouts=(map session-id:h:v1:hv @dr)
  ==
::  Persisted envelope accepted only by prompt-layer migration.
+$  state-p0
  $:  %0
      knowledge=state:memory:v1:hv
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
      schedules=(map @uv schedule:cron:v1:hv)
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
      corpus=state:corpus:v1:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session:h:v1:hv)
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
  $_  [%0 knowledge=*state:memory:v1:hv =>(*state-m0 +)]
::  The head's shape before the capture scheduler, which added bookkeeping
::  without rewriting saved facts, jobs, requests, usage or conversation
::  state.
+$  state-before-maintenance
  $_  [%0 knowledge==>(*state:memory:v1:hv +) =>(*state-m0 +)]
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
      corpus=state:corpus:v1:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session:h:v1:hv)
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
      corpus=state:corpus:v1:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session:h:v1:hv)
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
      corpus=state:corpus:v1:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session:h:v1:hv)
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
      corpus=state:corpus:v1:hv
      corpus-wake=(unit @da)
      modified=(map session-id:h @da)
      sessions=(map session-id:h session:h:v1:hv)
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
