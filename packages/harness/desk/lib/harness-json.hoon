::  Client-facing JSON projections and command decoding, shared by native
::  JSON marks, ACP and snapshots. These are views of nouns, not stored state.
::  Provider wire messages live separately in harness-provider.
/-  h=harness
/+  hl=harness, routing=harness-model-routing, text=harness-text,
    policy=harness-defaults
|%
++  transcript-json
  |=  log=(list event:h)
  ^-  json
  [%a (turn (transcript:hl log) transcript-row-json)]
++  transcript-row-json
  |=  [at=@ud input-id=(unit input-id:h) =item:h]
  ^-  json
  =/  row  (item-ui-json item)
  ?>  ?=(%o -.row)
  ::  Synthetic cancellation rows share an event position; the call ID separates them.
  =/  row-id
    ?:  &(?=(%tool -.item) (is-cancelled:hl body.item))
      (rap 3 (scot %ud at) ':' call-id.item ~)
    (scot %ud at)
  :-  %o
  %-  ~(gas by p.row)
  :~  ['eventCount' (numb:enjs:format at)]
      ['id' %s row-id]
      ['inputId' ?~(input-id ~ [%s (scot %uv u.input-id)])]
      ['cancelled' %b ?:(?=(%tool -.item) (is-cancelled:hl body.item) %.n)]
  ==
::  +skills-json: the catalog for the ui (bodies withheld)
::
++  skills-json
  |=  skills=(map @t skill:h)
  ^-  json
  :-  %a
  %+  turn  ~(tap by skills)
  |=  [name=@t skill=skill:h]
  ^-  json
  %-  pairs:enjs:format
  :~  ['name' %s name]
      ['desc' %s desc.skill]
  ==
++  skill-json
  |=  [name=@t skill=skill:h]
  ^-  json
  %-  pairs:enjs:format
  :~  ['name' %s name]
      ['desc' %s desc.skill]
      ['body' %s body.skill]
      ['revision' %s (scot %uv (sham skill))]
  ==
::  json for configuration surfaces (key withheld)
::
++  config-json
  |=  config=config:h
  ^-  json
  %-  pairs:enjs:format
  :~  ['zdr' %b zdr.config]
      :-  'fallbacks'
      :-  %a
      %+  turn  fallbacks.config
      |=  choice=model-choice:h
      %-  pairs:enjs:format
      :~  ['provider' %s provider.choice]
          ['model' %s model.choice]
      ==
      ['url' %s url.config]
      ['model' %s model.config]
      ['headers' (headers-json headers.config)]
      ['system' %s system.config]
      ['max-context' (numb:enjs:format max-context.config)]
      ['tools' %a (turn tools.config grant-json)]
  ==
::  A session's configuration as a client reads and sends it back. The model
::  fields are its own choice, and left out without one, so sending the
::  record back does not pin it; model-in-use names the model in use, which a
::  turn under way keeps until it ends. zdr is the session's own setting, so
::  sending the record back does not copy the defaults'.
::
++  session-config-json
  |=  [own=session-config:h in-use=config:h]
  ^-  json
  =/  filled  (fill:hl own in-use)
  =/  base  (config-json filled(system system.in-use, zdr zdr.own))
  ?>  ?=(%o -.base)
  =?  p.base  ?=(~ model.own)
    %-  malt
    %+  skip  ~(tap by p.base)
    |=  [key=@t *]
    ?=(?(%fallbacks %url %model %headers %max-context) key)
  :-  %o
  %+  ~(put by p.base)  'model-in-use'
  %-  pairs:enjs:format
  :~  ['url' %s url.in-use]
      ['model' %s model.in-use]
  ==
::  json for the ui: full session view (key withheld)
::
++  view-json
  |=  view=view:h
  ^-  json
  ::  Configuration has one projection, including its credential redaction.
  =/  base  (session-config-json own.view config.view)
  ?>  ?=(%o -.base)
  :-  %o
  %-  ~(gas by p.base)
  :~  ['summary' ?~(summary.view ~ [%s u.summary.view])]
      ['memory' (memory-json memory.view)]
      :-  'items'
      :-  %a
      %+  turn  (skim items.view |=(item=item:h !?=(%reasoning -.item)))
      item-ui-json
      ['pending' %b !=(~ pending.view)]
      ['wait' %a (turn ~(tap in wait.view) |=(id=@t `json`[%s id]))]
      ['err' ?~(err.view ~ [%s u.err.view])]
      :-  'origin'
      ?~  origin.view  ~
      %-  pairs:enjs:format
      :~  ['sessionId' %s from.u.origin.view]
          ['eventCount' (numb:enjs:format at.u.origin.view)]
      ==
      ['usage' (usage-json total.view)]
  ==
++  headers-json
  |=  headers=(list [name=@t value=@t])
  ^-  json
  :-  %a
  %+  turn  headers
  |=  [name=@t value=@t]
  %-  pairs:enjs:format
  :~  ['name' %s name]
      ['value' %s value]
  ==
::  .value with each object entry of a headers array giving its name and
::  set true in place of its value: the administrative tool's view.
::
++  withhold-headers
  |=  value=json
  ^-  json
  ?+  value  value
    [%a *]  [%a (turn p.value withhold-headers)]
  ::
      [%o *]
    :-  %o
    %-  ~(urn by p.value)
    |=  [key=@t item=json]
    ^-  json
    ?.  &(=('headers' key) ?=([%a *] item))
      (withhold-headers item)
    :-  %a
    %+  turn  p.item
    |=  entry=json
    ^-  json
    ?.  ?=([%o *] entry)  entry
    [%o (~(put by (~(del by p.entry) 'value')) 'set' [%b &])]
  ==
::  .config, a model configuration or an MCP server entry from the
::  administrative tool, with each header sent without a value given the
::  .saved value of that name at the same place among the entries of that
::  name, whether or not the others carry a value. ~ when there is none, or
::  when .config names a URL other than the saved one. Entries the decoders
::  refuse are left to them.
::
++  keep-headers
  |=  [config=json saved=(unit [url=@t headers=(list [name=@t value=@t])])]
  ^-  (unit json)
  ?.  ?=([%o *] config)  `config
  =/  raw  (~(get by p.config) 'headers')
  ?.  ?=([~ %a *] raw)  `config
  =/  url  (~(get by p.config) 'url')
  =/  same-url=?
    ?~  saved  |
    |(?=(~ url) =(url `[%s url.u.saved]))
  =|  used=(map @t @ud)
  =|  kept=(list json)
  =/  entries=(list json)  p.u.raw
  |-
  ^-  (unit json)
  ?~  entries
    `[%o (~(put by p.config) 'headers' [%a (flop kept)])]
  =/  entry=json  i.entries
  ?.  ?=([%o *] entry)
    $(entries t.entries, kept [entry kept])
  =/  name  (~(get by p.entry) 'name')
  ?.  ?=([~ %s *] name)
    $(entries t.entries, kept [entry kept])
  =/  count  (~(gut by used) p.u.name 0)
  =.  used  (~(put by used) p.u.name +(count))
  ?:  (~(has by p.entry) 'value')
    $(entries t.entries, kept [entry kept])
  ?.  &(same-url ?=(^ saved))  ~
  =/  matches  (skim headers.u.saved |=([key=@t *] =(key p.u.name)))
  ?:  (lte (lent matches) count)  ~
  %=  $
    entries  t.entries
    kept  [[%o (~(put by p.entry) 'value' [%s value:(snag count matches)])] kept]
  ==
++  usage-json
  |=  usage=usage:h
  ^-  json
  %-  pairs:enjs:format
  :~  ['prompt' (numb:enjs:format prompt.usage)]
      ['completion' (numb:enjs:format completion.usage)]
  ==
++  memory-json
  |=  notes=(map @t @t)
  ^-  json
  :-  %a
  %+  turn  ~(tap by notes)
  |=  [name=@t body=@t]
  %-  pairs:enjs:format
  :~  ['name' %s name]
      ['body' %s body]
  ==
::
++  item-ui-json
  |=  item=item:h
  ^-  json
  ?-  -.item
    %reasoning  ~
      %user
    %-  pairs:enjs:format
    :~  ['role' %s 'user']
        ['body' %s body.item]
    ==
  ::
      %assistant
    %-  pairs:enjs:format
    :~  ['role' %s 'assistant']
        ['body' %s body.item]
        :-  'calls'
        :-  %a
        %+  turn  calls.item
        |=  call=tool-call:h
        %-  pairs:enjs:format
        :~  ['id' %s id.call]
            ['name' %s name.call]
            ['args' %s args.call]
        ==
    ==
  ::
      %tool
    %-  pairs:enjs:format
    :~  ['role' %s 'tool']
        ['callId' %s call-id.item]
        ['name' %s name.item]
        ['body' %s (clean:text body.item)]
    ==
  ==
::  json for the ui: one event
::
++  event-json
  |=  event=event:h
  ^-  json
  ?-  -.event
      ?(%input-admitted %input-received %command-completed %memory-set %context-received)
    (input-event-json event)
      ?(%llm-reasoning %llm-requested %llm-routed %llm-completed %llm-failed)
    (llm-event-json event)
      ?(%tool-requested %tool-requested-2 %tool-completed)
    (tool-event-json event)
      $?  %compaction-completed  %lcm-planned  %compaction-planned
          %checkpoint-completed  %compaction-failed
      ==
    (compaction-event-json event)
      %config-replaced
    %-  pairs:enjs:format
    :~  ['type' %s 'config']
        ::  Null while the session uses the default model.
        ['model' ?~(model.config.event ~ [%s model.u.model.config.event])]
    ==
      %prompt-pinned
    %-  pairs:enjs:format
    :~  ['type' %s 'prompt-pinned']
        ['pinned' %b pinned.event]
    ==
      %prompt-suffix
    %-  pairs:enjs:format
    :~  ['type' %s 'prompt-suffix']
        ['suffix' %s suffix.event]
    ==
      %cancelled
    %-  pairs:enjs:format
    :~  ['type' %s 'cancelled']
        ['reason' %s reason.event]
    ==
      %forked
    %-  pairs:enjs:format
    :~  ['type' %s 'forked']
        ['from' %s from.event]
        ['eventCount' (numb:enjs:format at.event)]
    ==
      %retried
    %-  pairs:enjs:format
    :~  ['type' %s 'retried']
    ==
      %halted
    %-  pairs:enjs:format
    :~  ['type' %s 'halted']
        ['reason' %s reason.event]
    ==
      %context-reset
    %-  pairs:enjs:format
    :~  ['type' %s 'context-reset']
    ==
  ==
::
++  input-event-json
  |=  event=event:h
  ^-  json
  ?>  ?=  ?(%input-admitted %input-received %command-completed %memory-set %context-received)
      -.event
  ?-  -.event
      %input-admitted
    %-  pairs:enjs:format
    :~  ['type' %s 'input']
        ['item' (item-ui-json item.event)]
    ==
      %input-received
    %-  pairs:enjs:format
    :~  ['type' %s 'input']
        ['id' %s (scot %uv id.input.event)]
        ['source' (input-source-json source.input.event)]
        ['item' (item-ui-json item.input.event)]
    ==
      %command-completed
    %-  pairs:enjs:format
    :~  ['type' %s 'command-completed']
        ['inputId' %s (scot %uv input-id.event)]
        ['name' %s name.event]
        ['body' %s (clean:text body.event)]
    ==
      %memory-set
    %-  pairs:enjs:format
    :~  ['type' %s 'memory-set']
        ['name' %s name.event]
        ['body' ?~(body.event ~ [%s u.body.event])]
    ==
      %context-received
    %-  pairs:enjs:format
    :~  ['type' %s 'context-received']
        ['inputId' %s (scot %uv input-id.event)]
        ['body' %s body.event]
    ==
  ==
::
++  llm-event-json
  |=  event=event:h
  ^-  json
  ?>  ?=(?(%llm-reasoning %llm-requested %llm-routed %llm-completed %llm-failed) -.event)
  ?-  -.event
      %llm-reasoning
    %-  pairs:enjs:format
    :~  ['type' %s 'llm-reasoning']
        ['req' (numb:enjs:format req.event)]
    ==
      %llm-requested
    %-  pairs:enjs:format
    :~  ['type' %s 'llm-requested']
        ['req' (numb:enjs:format req.event)]
        ['kind' %s kind.event]
    ==
      %llm-routed
    %-  pairs:enjs:format
    :~  ['type' %s 'llm-routed']
        ['model' %s model.config.event]
    ==
      %llm-completed
    %-  pairs:enjs:format
    :~  ['type' %s 'llm-completed']
        ['stop' %s stop.event]
        ['item' (item-ui-json item.event)]
        ['usage' (usage-json usage.event)]
    ==
      %llm-failed
    %-  pairs:enjs:format
    :~  ['type' %s 'llm-failed']
        ['err' %s err.event]
    ==
  ==
::
++  tool-event-json
  |=  event=event:h
  ^-  json
  ?>  ?=(?(%tool-requested %tool-requested-2 %tool-completed) -.event)
  ?-  -.event
      %tool-requested
    %-  pairs:enjs:format
    :~  ['type' %s 'tool-requested']
        ['name' %s name.event]
    ==
      %tool-requested-2
    %-  pairs:enjs:format
    :~  ['type' %s 'tool-requested']
        ['name' %s name.event]
        ['generation' (numb:enjs:format generation.event)]
    ==
      %tool-completed
    %-  pairs:enjs:format
    :~  ['type' %s 'tool']
        ['name' %s name.event]
        ['body' %s body.event]
    ==
  ==
::
++  compaction-event-json
  |=  event=event:h
  ^-  json
  ?>  ?=  $?  %compaction-completed  %lcm-planned  %compaction-planned
              %checkpoint-completed  %compaction-failed
          ==
      -.event
  ?-  -.event
      %compaction-completed
    %-  pairs:enjs:format
    :~  ['type' %s 'compaction']
        ['summary' %s summary.event]
    ==
      %lcm-planned
    (event-json [%compaction-planned req.event checkpoint.plan.event])
      %compaction-planned
    %-  pairs:enjs:format
    :~  ['type' %s 'compaction-planned']
        ['req' (numb:enjs:format req.event)]
        ['through' (numb:enjs:format through.plan.event)]
        ['count' (numb:enjs:format count.plan.event)]
        ['source' %s (scot %uv source.plan.event)]
        ['inputEstimate' (numb:enjs:format input.plan.event)]
        ['outputReserve' (numb:enjs:format output.plan.event)]
        ['model' %s model.plan.event]
    ==
      %checkpoint-completed
    %-  pairs:enjs:format
    :~  ['type' %s 'compaction']
        ['summary' %s summary.event]
        ['reply' ?~(reply.event ~ [%s body.u.reply.event])]
        ['usage' (usage-json usage.event)]
    ==
      %compaction-failed
    %-  pairs:enjs:format
    :~  ['type' %s 'compaction-failed']
        ['err' %s err.event]
        ['usage' (usage-json usage.event)]
    ==
  ==
::  A deliberately compact JSON projection. Native clients can consume the
::  typed event and retain every face without this projection.
::
++  input-source-json
  |=  source=input-source:h
  ^-  json
  ?-  -.source
      %work
    %-  pairs:enjs:format
    :~  ['kind' %s 'work']
        ['request' %s (scot %uv request.source)]
    ==
  ::
      %hand
    %-  pairs:enjs:format
    :~  ['kind' %s 'hand']
        ['binding' %s binding.source]
        ['hand' %s hand.source]
        ['address' %s address.source]
        ['event' %s event.source]
        ['actor' %s actor.source]
    ==
  ::
      %acp
    %-  pairs:enjs:format
    :~  ['kind' %s 'acp']
        ['client' %s client.source]
    ==
  ::
      %poke
    %-  pairs:enjs:format
    :~  ['kind' %s 'poke']
        ['ship' %s (scot %p ship.source)]
    ==
  ::
      %timer
    %-  pairs:enjs:format
    :~  ['kind' %s 'timer']
        ['name' %s name.source]
    ==
  ::
      %webhook
    %-  pairs:enjs:format
    :~  ['kind' %s 'webhook']
        ['path' %s path.source]
    ==
  ::
      %peer
    %-  pairs:enjs:format
    :~  ['kind' %s 'peer']
        ['ship' %s (scot %p ship.source)]
    ==
  ::
      %subagent
    %-  pairs:enjs:format
    :~  ['kind' %s 'subagent']
        ['parent' %s parent.source]
    ==
  ::
      %rehearsal
    %-  pairs:enjs:format
    :~  ['kind' %s 'rehearsal']
        ['parent' %s parent.source]
        ['skill' %s skill.source]
    ==
  ==
::
++  update-json
  |=  update=update:h
  ^-  json
  ?-  -.update
      %event
    %-  pairs:enjs:format
    :~  ['sid' %s sid.update]
        ['event' (event-json event.update)]
    ==
  ==
::  pokes from json (eyre channel / ui)
::
++  json-action
  |=  input=json
  ^-  action:h
  =,  dejs:format
  =/  duration  (cu |=(seconds=@ud `@dr`(mul seconds ~s1)) ni)
  %.  input
  %-  of
  :~  new+(json-session-record |)
      send+(ot ~[sid+so text+so])
      fork+(ot ~[from+so to+so])
      fork-at+(ot ~[from+so to+so at+ni])
      compact+(ot ~[sid+so])
      cancel+(ot ~[sid+so])
      delete+(ot ~[sid+so])
      retry+(ot ~[sid+so])
      config+(json-session-record &)
      timer-set+(ot ~[sid+so name+(su sym) in+duration every+(mu duration) prompt+so])
      timer-cancel+(ot ~[sid+so name+(su sym)])
      skill-add+(ot ~[name+so desc+so body+so])
      skill-del+(ot ~[name+so])
      set-key+(ot ~[key+so])
      commit-skill+(ot ~[name+so])
      discard-skill+(ot ~[name+so])
  ==
::  Without the session at hand, a model change names every model field.
::  A record replacing a conversation's settings must state zdr; a new
::  conversation's may leave it out, as off.
::
++  json-session-record
  |=  replacing=?
  |=  object=json
  ^-  [session-id:h session-config:h]
  ?>  ?=(%o -.object)
  ?>  |(!replacing (~(has by p.object) 'zdr'))
  =/  [key=@t config=session-config:h]  (json-session-config object ~ ~)
  ::  These actions carry no credential; harness/credential/set does.
  ?>  =('' key)
  [(so:dejs:format (~(got by p.object) 'sid')) config]
::  Pokes from JSON on the published %harness-action mark. Its settings
::  records hold zero data retention in their model settings: a record
::  with no model field follows the defaults' model and carries none, and
::  one that names zdr without a model field is refused.
::
++  json-action-0
  |=  input=json
  ^-  action-0:h
  ?.  ?=([%o [[?(%new %config) *] ~ ~]] input)
    =/  act  (json-action input)
    ?<  ?=(?(%new %new-with-suffix %config) -.act)
    act
  =/  object  q.n.p.input
  ?>  ?=(%o -.object)
  ?:  ?&  (~(has by p.object) 'zdr')
          !(lien model-fields |=(field=@t (~(has by p.object) field)))
      ==
    ~|  '%harness-action takes zdr only in a complete model record; set the zero data retention of a conversation with %harness-action-1, ACP harness/session/configure or /zdr.'
    !!
  =/  [sid=session-id:h config=session-config:h]  ((json-session-record |) object)
  =/  published
    :+  (bind model.config |=(model=model-settings:h [zdr.config model]))
      system.config
    tools.config
  ?-  p.n.p.input
    %new     [%new sid published]
    %config  [%config sid published]
  ==
::  The fields of a session record that choose its model.
::
++  model-fields
  ^-  (list @t)
  ~['fallbacks' 'url' 'model' 'headers' 'max-context']
::
++  json-config
  |=  input=json
  ^-  config:h
  =,  dejs:format
  ?>  ?=(%o -.input)
  =/  zdr  (~(get by p.input) 'zdr')
  =/  decode
    %-  ot
    :~  url+so
        model+so
        key+so
        headers+(ar (ot ~[name+so value+so]))
        system+so
        max-context+ni
        tools+(ar json-grant)
    ==
  =/  fallbacks  (~(get by p.input) 'fallbacks')
  :+  ?~(zdr | (bo u.zdr))
    ?~(fallbacks ~ (parse:routing u.fallbacks))
  (decode input)
::  A session's configuration from a client, with any key it sends. A call
::  with url, model, headers and max-context is complete and taken as
::  written: no fallbacks is none. A call with only some model fields edits
::  .in-use, the model settings the session uses now: it keeps the fields it
::  leaves out, may not name another endpoint, and keeps the context size
::  only for the same model, as /model does. Without .in-use a call must be
::  complete. With no model field the session uses the defaults' model
::  settings and takes no key. zdr is not a model field: left out, it keeps
::  .current's setting, or is off without .current, and a call with only zdr
::  keeps the rest of .current as it is.
::
++  json-session-config
  |=  [input=json in-use=(unit model-settings:h) current=(unit session-config:h)]
  ^-  [key=@t session-config:h]
  =,  dejs:format
  ?>  ?=(%o -.input)
  =/  given  |=(field=@t (~(get by p.input) field))
  =/  raw-zdr  (given 'zdr')
  =/  zdr=?
    ?^  raw-zdr  (bo u.raw-zdr)
    ?~(current | zdr.u.current)
  ?:  &(?=(^ current) =((sy ~['zdr']) ~(key by p.input)))
    ['' u.current(zdr zdr)]
  =/  key=@t
    =/  raw  (given 'key')
    ?~(raw '' (so u.raw))
  =/  raw-system  (given 'system')
  =/  system=@t
    ?^  raw-system  (so u.raw-system)
    ?>  ?=(^ in-use)
    ''
  =/  tools=(list tool-grant:h)  ((ar json-grant) (~(got by p.input) 'tools'))
  =/  own  [system tools]
  =/  pinned  (lien model-fields |=(field=@t (~(has by p.input) field)))
  ?.  pinned
    ?>  =('' key)
    [key `session-config:h`[~ zdr own]]
  =/  url  (given 'url')
  =/  complete
    (levy `(list @t)`~['url' 'model' 'headers' 'max-context'] |=(f=@t (~(has by p.input) f)))
  =/  base=model-settings:h
    ?:  complete  *model-settings:h
    ?>  ?&  ?=(^ in-use)
            |(?=(~ url) =(url.u.in-use (so u.url)))
        ==
    u.in-use
  =/  fallbacks  (given 'fallbacks')
  =/  model  (given 'model')
  =/  headers  (given 'headers')
  =/  max-context  (given 'max-context')
  =/  chosen=@t  ?~(model model.base (so u.model))
  =/  settings=model-settings:h
    :*  ?~(fallbacks fallbacks.base (parse:routing u.fallbacks))
        ?~(url url.base (so u.url))
        chosen
        ?~(headers headers.base ((ar (ot ~[name+so value+so])) u.headers))
        ?^  max-context  (ni u.max-context)
        ?:(=(chosen model.base) max-context.base fallback-context:policy)
    ==
  [key `settings zdr own]
++  grant-json
  |=  grant=tool-grant:h
  ^-  json
  ?:  ?=(@ grant)  [%s grant]
  ?:  ?=(%clay -.grant)
    %-  pairs:enjs:format
    :~  ['clay' %s (crip (spud prefix.grant))]
    ==
  %-  pairs:enjs:format
  :~  ['mcp' %s server.grant]
  ==
++  json-grant
  |=  input=json
  ^-  tool-grant:h
  =,  dejs:format
  ?:  ?=(%s -.input)
    =/  family  ((su sym) input)
    ~|  'MCP grants must name a server; Clay grants must name a path prefix.'
    ?>  &(!=(%mcp family) !=(%clay family))
    family
  ?>  ?=(%o -.input)
  ?>  =(1 ~(wyt by p.input))
  =/  clay  (~(get by p.input) 'clay')
  ?^  clay
    ?>  ?=(%s -.u.clay)
    ?>  (lte (met 3 p.u.clay) 2.048)
    =/  prefix  (need (rush p.u.clay stap))
    ?>  !(lien prefix |=(segment=@ta |(=('.' segment) =('..' segment))))
    [%clay prefix]
  =/  server  (~(get by p.input) 'mcp')
  ?>  ?=([~ %s *] server)
  ?>  &(!=('' p.u.server) (lte (met 3 p.u.server) 256))
  [%mcp p.u.server]
++  mcp-server-json
  |=  [id=mcp-server-id:h server=mcp-server:h]
  ^-  json
  %-  pairs:enjs:format
  :~  ['id' %s id]
      ['name' %s name.server]
      ['url' %s url.server]
      ['headers' (headers-json headers.server)]
      ['enabled' %b enabled.server]
  ==
++  json-mcp-servers
  =,  dejs:format
  ^-  $-(json (list [id=mcp-server-id:h server=mcp-server:h]))
  %-  ar
  %-  ot
  :~  id+so
      name+so
      url+so
      headers+(ar (ot ~[name+so value+so]))
      enabled+bo
  ==
--
