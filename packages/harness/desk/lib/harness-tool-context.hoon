::  Keep the journal, recall, and checkpoint inputs lossless. Only project
::  the copy of a tool result sent back to the model on a turn.
/-  h=harness
/+  hl=harness, ht=harness-tools, text=harness-text, ctx=harness-context, runner=harness-runner
|%
++  preview-size  12.000
::  +transient: large web and browser observations age out. Other MCP
::  results, such as receipts for actions, keep their previews.
::
++  transient
  |=  [name=@t id=@t calls=(list tool-call:h)]
  ^-  ?
  ?:  |(=('http_fetch' name) =('web_search' name))  &
  ?.  =('call_mcp_tool' name)  |
  %+  lien  calls
  |=  call=tool-call:h
  ?.  &(=(id id.call) =(name name.call))  |
  =/  input  (de:json:html args.call)
  ?~  input  |
  ::  Direct registration or the local aggregate's prefixed operation.
  =/  op  (browser-operation-for:ht u.input |)
  ?^  op  (ordinary-browser-call:ht u.op)
  =/  local  (browser-operation-for:ht u.input &)
  &(?=(^ local) (ordinary-browser-call:ht u.local))
::  +stale: protect the active exchange and latest completed one, including
::  inputs received mid-turn. Walk oldest first in complete batches so a
::  small addition leaves the cached prefix alone. Count savings against
::  previews, not raw results.
::
++  stale
  |=  [items=(list item:h) positions=(list @ud)]
  ^-  (set @ud)
  =/  cuts  (flop (boundaries:ctx items))
  ?.  ?=([@ @ *] cuts)  ~
  =.  items  (scag i.t.cuts items)
  =|  calls=(list tool-call:h)
  =|  selected=(set @ud)
  =|  pending=(list @ud)
  =|  savings=@ud
  |-
  ?~  items  selected
  ?~  positions  selected
  =/  it  i.items
  =/  at  i.positions
  =?  calls  ?=(%assistant -.it)  calls.it
  ?.  ?=(%tool -.it)  $(items t.items, positions t.positions)
  =/  bytes  (min preview-size (met 3 body.it))
  ?.  ?&  (gte bytes 2.048)
          !(is-error:hl body.it)
          (transient name.it call-id.it calls)
      ==
    $(items t.items, positions t.positions)
  =.  pending  [at pending]
  =.  savings  (add savings (sub bytes 128))
  ?:  (lth savings 32.768)  $(items t.items, positions t.positions)
  %=  $
    items  t.items
    positions  t.positions
    selected  (~(gas in selected) pending)
    pending  ~
    savings  0
  ==
::
++  project
  |=  =view:h
  ^-  (list item:h)
  ::  Connected agents require each request to extend the exact saved prefix.
  ?^  (route:runner url.config.view)  items.view
  ?.  (tool-granted:ht 'lcm_read' tools.config.view)  items.view
  ::  Proactivity can read other conversations but has no corpus of its own.
  ?:  (lien tools.config.view |=(g=tool-grant:h =(%review g)))  items.view
  =/  items  items.view
  =/  positions  positions.view
  =/  omit  (stale items positions)
  |-  ^-  (list item:h)
      ?~  items  ~
      ?~  positions  items
      =/  it  i.items
      =/  at  i.positions
      :-  ?.  ?=(%tool -.it)  it
          ::  Never truncate a recovery page or a skill's instructions.
          ?:  |(=('lcm_read' name.it) =('read_skill' name.it))  it
          =/  old  (~(has in omit) at)
          ?.  |(old (gth (met 3 body.it) 16.384))  it
          =/  prefix  ?:(old '' (clip-plain:text body.it preview-size))
          =/  body
            %+  rap  3
            :~  prefix  '\0a[Shortened tool result. Use lcm_read eventCount="'
                (scot %ud at)  '" for the original and follow nextOffset.]'
            ==
          it(body body)
      $(items t.items, positions t.positions)
--
