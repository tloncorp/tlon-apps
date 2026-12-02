::  Pure session services: compose the head with the chosen budget policy and
::  JSON snapshot projection, with no I/O authority or second scheduler.
::
/-  h=harness
/+  head=harness, provider=harness-provider, codec=harness-json,
    failure=harness-failure, context=harness-context, lcm=harness-lcm
|%
::  What the session's settings are now: its recorded configuration, with the
::  model settings of .defaults when it has none of its own.
::
++  resolve-view
  |=  [stored=stored-view:h defaults=config:h]
  ^-  view:h
  [config.stored stored(config (fill:head config.stored defaults))]
::  The session's settings as everything acting for it now reads them. A
::  turn keeps the model settings its first model request used, whatever was
::  chosen since; a session between turns, and instructions and tools at any
::  time, read as they are now. .own stays the recorded choice.
::
++  resolve-turn
  |=  [stored=stored-view:h defaults=config:h log=(list event:h)]
  ^-  view:h
  =/  view  (resolve-view stored defaults)
  ?.  (in-flight stored)  view
  =/  started  (turn-start log)
  ?~  started  view
  view(config (fill:head own.view(model `(model-of:head u.started)) defaults))
::  Whether a turn is under way: a request or tool is out, or an input or tool
::  result still waits for the model. An answer, a failure or a stop ends it.
::
++  in-flight
  |=  view=stored-view:h
  ^-  ?
  ?:  |(?=(^ pending.view) !=(~ wait.view))  &
  ?:  |(?=(^ err.view) ?=(^ cancelled.view))  |
  ?~  items.view  |
  !?=([%assistant * ~] (rear items.view))
::  The route of the first model request of the turn in flight. The turn
::  began at the newest admitted input or explicit retry made while no turn
::  was under way; one made during a turn joins it. Fallback requests of the
::  turn are newer than its first, so the oldest turn request's route wins.
::
++  turn-start
  |=  log=(list event:h)
  ^-  (unit config:h)
  =|  routes=(map @ud config:h)
  =|  first=(unit config:h)
  |-  ^-  (unit config:h)
  ?~  log  first
  ?:  ?&  ?=(?(%input-received %input-admitted %retried) -.i.log)
          !(in-flight (play:head t.log))
      ==
    first
  ?:  ?=(%llm-routed -.i.log)
    $(log t.log, routes (~(put by routes) req.i.log config.i.log))
  ?.  &(?=(%llm-requested -.i.log) =(%turn kind.i.log))  $(log t.log)
  =/  routed  (~(get by routes) req.i.log)
  $(log t.log, first ?~(routed first routed))
::  Keep provider byte accounting out of the semantic reducer. This gate is
::  evaluated only if replay says inference can run, preserving cheap polls.
::
++  next
  |=  [=view:h skills=(map @t skill:h) log=(list event:h)]
  ^-  (unit step:h)
  ::  The current model's window determines the trigger, including after a
  ::  model switch. Idle polls and tool waits never evaluate the lazy estimate.
  ::
  =/  budget  (input-budget:context max-context.config.view)
  =/  next
    %+  decide:head  view(max-context.config budget)
    |=(~ (est-tokens:provider view skills log))
  ?.  ?=([~ %turn *] next)  next
  ::  Finish a ready hierarchy group before the next real model turn, never
  ::  on idle polling. The per-input attempt budget also bounds this work.
  ::
  ?:  &((lth compact-attempts.view 4) !=(~ (group:lcm lcm.view)))  `[%compact ~]
  ::  After a compaction that followed a size rejection, send the turn again
  ::  only if it shrank; the same request would be refused the same way.
  ::
  =/  rejected  (rejected-size view skills log)
  ?~  rejected  next
  ?:  (lth (estimate:provider view %turn skills) u.rejected)  next
  `[%halt (overflow:head 'compaction did not make the request smaller')]
::  The newest turn request since the last admission or explicit Retry, if a
::  provider rejected it for size, and whether a compaction completed since.
::
++  refused
  |=  log=(list event:h)
  ^-  (unit [req=@ud compacted=?])
  =/  compacted=?  |
  =|  failed=(unit [req=@ud err=@t])
  |-  ^-  (unit [req=@ud compacted=?])
  ?~  log  ~
  ?:  ?=(?(%input-received %input-admitted %retried) -.i.log)  ~
  ?.  &(?=(%llm-requested -.i.log) =(%turn kind.i.log))
    %=  $
      log  t.log
      compacted  |(compacted ?=(%checkpoint-completed -.i.log))
      failed  ?.(?=(%llm-failed -.i.log) failed `[req.i.log err.i.log])
    ==
  ?.  &(?=(^ failed) =(req.i.log req.u.failed) (oversized:failure err.u.failed))
    ~
  `[req.i.log compacted]
::  Estimate the turn request a provider rejected for size, when compaction
::  completed after that rejection and the route has not changed since. An
::  admission or an explicit Retry ends the search, so they always dispatch.
::
++  rejected-size
  |=  [=view:h skills=(map @t skill:h) log=(list event:h)]
  ^-  (unit @ud)
  =/  found  (refused log)
  ?.  &(?=(^ found) compacted.u.found)  ~
  =/  req  req.u.found
  =/  dispatched
    =/  rest  log
    |-  ^-  (list event:h)
    ?~  rest  ~
    ?:  &(?=(%llm-routed -.i.rest) =(req req.i.rest))  rest
    $(rest t.rest)
  ?.  ?=([[%llm-routed *] *] dispatched)  ~
  =*  route  config.i.dispatched
  ?.  &(=(url.route url.config.view) =(model.route model.config.view))  ~
  ::  The request used the routed settings, whatever the session recorded.
  =/  played  (play:head dispatched)
  =/  sent  (resolve-view played(model.config ~) route)
  =.  memory.sent  memory.view
  =.  tools.config.sent  tools.config.view
  `(estimate:provider sent %turn skills)
::
++  inspect
  |=  [=session:h skills=(map @t skill:h) defaults=config:h]
  ^-  [revision=@ud =view:h next=(unit step:h)]
  =/  =view:h  (resolve-turn (play:head log.session) defaults log.session)
  [(lent log.session) view (next view skills log.session)]
::
++  branch
  |=  [from=session-id:h =session:h at=@ud]
  ^-  (each session:h @t)
  ?.  &((gth at 0) (lte at (lent log.session)))
    [%| 'Invalid branch point']
  ::  Retain the noun tail directly; no serialization or history rewriting.
  ::
  =/  prefix  (slag (sub (lent log.session) at) log.session)
  =/  complete=?
    ?~  prefix  |
    ?+  -.i.prefix  |
      %command-completed  &
        %checkpoint-completed
      ?&  ?=(^ reply.i.prefix)
          ?=([~ %reply *] (outcome:head (play:head prefix)))
      ==
      %llm-completed  ?=([%assistant * ~] item.i.prefix)
    ==
  ?.  complete  [%| 'Branch after a completed assistant reply']
  [%& [[%forked from at ~ ~] prefix] next-req.session]
::
++  snapshot
  |=  [=session:h since=(unit @ud) =view:h]
  ^-  json
  =/  revision  revision.view
  =/  phase=@t
    ?^  pending.view
      ?:(=(%compaction kind.u.pending.view) 'compacting' 'thinking')
    ?:  !=(~ wait.view)  'tools'
    ?^  err.view  'error'
    'idle'
  =/  page=[entries=json before=json]
    ?:  &(?=(^ since) =(u.since revision))  [~ ~]
    (history session ~)
  |^
    %-  pairs:enjs:format
    :~  ['revision' (numb:enjs:format revision)]
        ['phase' %s phase]
        ['error' ?~(err.view ~ [%s u.err.view])]
        ['failure' ?~(err.view ~ (json:failure u.err.view))]
        ['model' %s model.config.view]
        ['memory' (memory-json:codec memory.view)]
        ['usage' (usage-json total.view)]
        ['compactionUsage' (usage-json compact-usage.view)]
        ['compactions' (numb:enjs:format compactions)]
        :-  'origin'
        ?~  origin.view  ~
        %-  pairs:enjs:format
        :~  ['sessionId' %s from.u.origin.view]
            ['eventCount' (numb:enjs:format at.u.origin.view)]
        ==
        ['entries' entries.page]
        ['before' before.page]
    ==
  ::  Count completion events in the durable log; the active context only
  ::  contains the retained tail and cannot supply this count.
  ::
  ++  compactions
    %-  lent
    %+  skim  log.session
    |=  =event:h
    ?=(?(%compaction-completed %checkpoint-completed) -.event)
  ::
  ++  usage-json
    |=  =usage:h
    ^-  json
    %-  pairs:enjs:format
    :~  ['prompt' (numb:enjs:format prompt.usage)]
        ['completion' (numb:enjs:format completion.usage)]
    ==
  --
::
++  history
  |=  [=session:h before=(unit @ud)]
  ^-  [entries=json before=json]
  ::  Event addresses are immutable. Keep all rows at an address together,
  ::  including synthetic cancellation receipts; pagination never edits history.
  ::
  ?:  =(`0 before)  [[%a ~] ~]
  =/  revision  (lent log.session)
  =/  at  ?~(before revision (min revision (dec u.before)))
  =/  events  (slag (sub revision at) log.session)
  =/  count=@ud  0
  =/  oldest  at
  =/  bytes=@ud  0
  =|  page=(list json)
  |-  ^-  [entries=json before=json]
      ?~  events  [[%a page] ~]
      =/  rows  (transcript-event:head at events)
      ?~  rows  $(events t.events, at (dec at))
      ?:  |((gte count 40) (gte bytes 262.144))
        [[%a page] (numb:enjs:format oldest)]
      =/  projected  (turn rows transcript-row-json:codec)
      %=  $
        events  t.events
        at  (dec at)
        count  (add count (lent projected))
        oldest  at
        bytes
          %+  add  bytes
          %+  roll  projected
          |=  [row=json size=@ud]
          (add size (met 3 (en:json:html row)))
        page  (weld projected page)
      ==
--
