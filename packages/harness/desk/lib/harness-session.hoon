::  Pure session services: compose the head with the chosen budget policy and
::  JSON snapshot projection, with no I/O authority or second scheduler.
::
/-  h=harness
/+  head=harness, provider=harness-provider, codec=harness-json,
    failure=harness-failure, context=harness-context, lcm=harness-lcm
|%
::  What the session's settings are now: the model settings of the turn
::  under way, else its recorded configuration's, else those of .defaults;
::  instructions resolved from .defaults + prompt-suffix unless pinned; tools
::  as recorded. A failure stops the turn's settings applying; the next input
::  or retry starts a turn afresh.
::
++  resolve-view
  |=  [stored=stored-view:h defaults=config:h]
  ^-  view:h
  (resolve-with stored defaults ?~(err.stored turn.stored ~))
::  As +resolve-view, for work that continues the turn its failure belongs
::  to: size recovery runs after the turn's request failed.
::
++  resolve-for-turn
  |=  [stored=stored-view:h defaults=config:h]
  ^-  view:h
  (resolve-with stored defaults turn.stored)
++  legacy-hand-marker  '\0a\0aThis session is a Tlon conversation '
++  join-nonempty
  |=  [a=@t b=@t]
  ^-  @t
  ?:  =('' a)  b
  ?:  =('' b)  a
  (rap 3 a '\0a\0a' b ~)
++  extract-legacy-suffix
  |=  text=@t
  ^-  (unit @t)
  =/  found  (find (trip legacy-hand-marker) (trip text))
  ?~  found  ~
  `(rsh [3 (add u.found 2)] text)
++  resolve-system
  |=  [stored=stored-view:h default-system=@t]
  ^-  @t
  ?:  prompt-pinned.stored  system.config.stored
  ?^  prompt-suffix.stored
    (join-nonempty default-system u.prompt-suffix.stored)
  =/  legacy  (extract-legacy-suffix system.config.stored)
  ?^  legacy
    (join-nonempty default-system u.legacy)
  ?:  =('' system.config.stored)  default-system
  system.config.stored
++  resolve-with
  |=  [stored=stored-view:h defaults=config:h turn=(unit [zdr=? =model-settings:h])]
  ^-  view:h
  =/  own  config.stored
  =/  model  ?~(turn model.own `model-settings.u.turn)
  =/  filled=config:h  (fill:head own(model model) defaults)
  =.  system.filled  (resolve-system stored system.defaults)
  ::  A turn under way keeps the zero data retention its first request was
  ::  routed with, after the defaults stop requiring it.
  =?  zdr.filled  ?=(^ turn)  |(zdr.filled zdr.u.turn)
  [own stored(config filled)]
::  Keep provider byte accounting out of the semantic reducer. This gate is
::  evaluated only if replay says inference can run, preserving cheap polls.
::  .reference is the request's transient source material, counted as the
::  request will carry it, and .guide its +with-guide:provider additions.
::
++  next
  |=  $:  =view:h  skills=(map @t skill:h)  log=(list event:h)
          reference=(unit @t)  guide=guide:provider
      ==
  (next-within view skills log reference guide max-context.config.view)
++  next-within
  |=  $:  =view:h  skills=(map @t skill:h)  log=(list event:h)
          reference=(unit @t)  guide=guide:provider  window=@ud
      ==
  ^-  (unit step:h)
  ::  The current model's window determines the trigger, including after a
  ::  model switch. Idle polls and tool waits never evaluate the lazy estimate.
  ::
  =/  budget  (input-budget:context window)
  =/  next
    %^  decide:head  view(max-context.config budget)
      (steps-since-input:head log)
    |=(~ (est-tokens:provider view skills log reference guide))
  ::  A fresh, indivisible request can exceed the working target. Only the
  ::  provider budget can make that a hard stop.
  =?  next
    ?&  ?=([~ %compact ~] next)
        (lth window max-context.config.view)
        ?=(~ (tool-boundaries:context items.view))
    ==
    %^  decide:head  view(max-context.config (input-budget:context max-context.config.view))
      (steps-since-input:head log)
    |=(~ (est-tokens:provider view skills log reference guide))
  ?.  ?=([~ %turn *] next)  next
  ::  Finish a ready hierarchy group before the next real model turn, never
  ::  on idle polling. The per-input attempt budget also bounds this work.
  ::
  ?:  &((lth compact-attempts.view 4) !=(~ (group:lcm lcm.view)))  `[%compact ~]
  ::  After a compaction that followed a size rejection, send the turn again
  ::  only if it shrank; the same request would be refused the same way.
  ::  Compare bytes: the token estimate rounds, so a shrink of a few bytes
  ::  could count as none.
  ::
  =/  rejected  (rejected-size view skills log reference guide)
  ?~  rejected  next
  ?:  (lth (encoded-bytes:provider view %turn skills reference guide) u.rejected)  next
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
::  Measure the turn request a provider rejected for size, when compaction
::  completed after that rejection and the route has not changed since. An
::  admission or an explicit Retry ends the search, so they always dispatch.
::  Both sides carry the current request's transient memory, tools and
::  reference, which the rejected request's log does not hold.
::
++  rejected-size
  |=  $:  =view:h  skills=(map @t skill:h)  log=(list event:h)
          reference=(unit @t)  guide=guide:provider
      ==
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
  =/  sent  (resolve-with played(model.config ~) route ~)
  =.  system.config.sent  system.route
  =.  memory.sent  memory.view
  =.  tools.config.sent  tools.config.view
  `(encoded-bytes:provider sent %turn skills reference guide)
::
++  inspect
  |=  [=session:h skills=(map @t skill:h) defaults=config:h window=$-(config:h @ud)]
  ^-  [revision=@ud =view:h next=(unit step:h)]
  =/  =view:h  (resolve-view (play:head log.session) defaults)
  [(lent log.session) view (next-within view skills log.session ~ %none (window config.view))]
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
