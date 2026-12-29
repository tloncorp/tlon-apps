::  Ephemeral presentation, not a work queue. Many actors and threads share
::  one Tlon context, so aggregate first and clear only when all are settled.
::  A short lease expires on crashes. Raw tool fields (names outside the
::  catalog, arguments, results, server IDs) and provider reasoning records
::  never reach the row; the model's own sentence before a tool call does.
/-  t=harness-tlon, pr=presence, h=harness
/+  ht=harness-tools, utf=harness-text
|%
::  Keep system status distinct from model text until the row is combined.
::
+$  caption  $?(%compaction (unit @t))
::  +work: one row's contributors, by session ID. Queued adapter jobs keep
::  a row up without one.
::
+$  work  (map @t [tools=(set @t) commentary=caption])
++  names
  |=  view=view:h
  ^-  (set @t)
  ?:  =(~ wait.view)  ~
  =/  items  (flop items.view)
  |-  ^-  (set @t)
      ?~  items  (silt ~['tools'])
      ?.  ?=(%assistant -.i.items)  $(items t.items)
      ::  Only the latest tool batch can own the current wait IDs. Never export
      ::  arbitrary model-supplied names, arguments, server IDs or result bodies.
      %+  roll  calls.i.items
      |=  [call=tool-call:h tools=(set @t)]
      ^-  (set @t)
      ?.  (~(has in wait.view) id.call)  tools
      (~(put in tools) ?~((tool-family:ht name.call) 'tools' name.call))
::  +commentary: the text beside the current turn's latest tool calls. A
::  final answer has no calls, and nothing before the latest user item
::  counts, so a turn never starts with the last one's text.
::
++  commentary
  |=  view=view:h
  ^-  caption
  ?:  ?=([~ * %compaction] pending.view)  %compaction
  =/  items  (flop items.view)
  |-  ^-  (unit @t)
  ?~  items  ~
  ?:  ?=(%user -.i.items)  ~
  ?.  ?=(%assistant -.i.items)  $(items t.items)
  ?~  calls.i.items  $(items t.items)
  ?.  (lien t.items |=(=item:h ?=(%user -.item)))  ~
  (status body.i.items)
::  +status: one line of at most 80 code points, or none for blank text
::
++  status
  |=  body=@t
  ^-  (unit @t)
  ::  +tuba crashes on an ASCII control other than a newline, so those go
  ::  first, ASCII whitespace becoming a space.
  =/  printable=tape
    %+  murn  (rip 3 (clean:utf body))
    |=  byte=@
    ^-  (unit @tD)
    ?:  &((gte byte 9) (lte byte 13))  `' '
    ?:((lth byte 32) ~ `byte)
  =/  chars=(list @c)  (tuba printable)
  =|  kept=(list @c)
  =/  gap=?  |
  |-
  ?^  chars
    =/  char=@  i.chars
    ::  A no-break space and the Unicode line and paragraph separators
    ::  count as spaces, so the row stays one line.
    ?:  ?|  =(32 char)  =(0xa0 char)
            =(0x2028 char)  =(0x2029 char)
        ==
      $(chars t.chars, gap !=(~ kept))
    ?:  &((gte char 127) (lte char 159))  $(chars t.chars)
    $(chars t.chars, gap |, kept [i.chars ?:(gap [`@c`32 kept] kept)])
  ?~  kept  ~
  =/  line  (flop kept)
  ?:  (lte (lent line) 80)  `(crip (tufa line))
  =/  cut  (flop (scag 79 line))
  =?  cut  &(?=(^ cut) =(32 i.cut))  t.cut
  `(cat 3 (crip (tufa (flop cut))) '…')
::  +shown: what a row's lease remembers. Commentary rides in the tool set
::  under a prefix no catalog tool name can have, so a change of text alone
::  republishes without a new lease field.
::
++  shown
  |=  [tools=(set @t) commentary=(unit @t)]
  ^-  (set @t)
  ?~  commentary  tools
  (~(put in tools) (cat 3 'commentary: ' u.commentary))
++  label
  |=  name=@t
  ^-  @t
  ?+  name  (cat 3 'Using ' name)
    %tools  'Using tools...'
    %'http_fetch'  'Fetching a page'
    %'curl'  'Making an HTTP request'
    %'web_search'  'Searching the web'
    %'read_desk_file'  'Reading a file'
    %'list_desk_files'  'Listing files'
    %'list_desk_scopes'  'Checking file access'
    %'current_time'  'Checking the time'
    %'set_timezone'  'Updating timezone'
    %'tlon_read_history'  'Reading chat history'
    %'tlon_history_page'  'Reading older messages'
    %'tlon_search_history'  'Searching chat history'
    %'tlon_react'  'Adding a reaction'
    %'tlon_unreact'  'Removing a reaction'
    %'tlon_upload_image'  'Uploading an image'
    %'tlon_workspace_plan'  'Proposing a workspace'
    %'tlon_workspace_create'  'Creating a workspace'
    %'tlon_workspace_link'  'Finding a workspace'
    %'cron_add'  'Scheduling a task'
    %'reminder_add'  'Setting a reminder'
    %'cron_list'  'Checking schedules'
    %'cron_remove'  'Cancelling a schedule'
    %'call_mcp_tool'  'Using a connected service'
  ==
++  display
  |=  [tools=(set @t) commentary=(unit @t)]
  ^-  display:pr
  =/  tool-names  ~(tap in tools)
  =/  text=@t
    ?^  commentary  u.commentary
    ?~  tool-names  'Thinking...'
    ?~  t.tool-names  (label i.tool-names)
    'Using tools...'
  =/  blob=json
    %-  pairs:enjs:format
    :~  ['protocol' %s 'tlon.computing-status.v1']
        ::  Only active work reaches here; idle contexts get a %clear. Messenger
        ::  hides a status whose thinking is false, so tools must not unset it.
        ['thinking' %b &]
        :-  'toolCalls'
        :-  %a
        %+  turn  tool-names
        |=  name=@t
        %-  pairs:enjs:format
        :~  ['toolName' %s name]
            ['label' %s (label name)]
        ==
    ==
  [~ `text `(en:json:html blob)]
::  Keep the last estimate available between turns, independently of the
::  computing lease. Only the DM peer receives it.
::
++  usage
  |=  [our=@p peer=@p used=@ud budget=@ud]
  ^-  card:agent:gall
  =/  blob
    %-  pairs:enjs:format
    :~  ['protocol' %s 'tlon.context-usage.v1']
        ['used' (numb:enjs:format used)]
        ['budget' (numb:enjs:format budget)]
    ==
  =/  action=action-1:pr
    :*  %set  (silt ~[peer])  [/dm/(scot %p peer) our %other]
        `~d1  [~ ~ `(en:json:html blob)]
    ==
  [%pass /presence %agent [our %presence] %poke %presence-action-1 !>(action)]
++  context
  |=  to=destination:t
  ^-  path
  ?-  -.to
    %dm  /dm/(scot %p who.to)
    %channel  /channel/[kind.nest.to]/(scot %p ship.nest.to)/[name.nest.to]
    %notes  /notes/(scot %p ship.flag.to)/[name.flag.to]
  ==
::  +merge: a ready session's work joins its row; a queued job passes ~
::
++  merge
  |=  $:  active=(map path work)
          to=destination:t
          from=(unit [sid=@t tools=(set @t) commentary=caption])
      ==
  ^+  active
  =/  target  (context to)
  =/  row  (~(gut by active) target ~)
  %+  ~(put by active)  target
  ?~  from  row
  (~(put by row) sid.u.from [tools commentary]:u.from)
::  +sync: compaction takes precedence across the row. Only a single
::  contributor may supply model commentary. Tools from all remain visible.
::
++  sync
  |=  [our=@p now=@da leases=(map path presence-lease:t) active=(map path work)]
  ^-  (quip card:agent:gall (map path presence-lease:t))
  =/  cards=(list card:agent:gall)  ~
  =/  renewed=(map path presence-lease:t)  ~
  ::  Clear contexts with no remaining work.
  =^  cards  renewed
    %+  roll  ~(tap by leases)
    |=  $:  [target=path lease=presence-lease:t]
            result=[cards=(list card:agent:gall) renewed=(map path presence-lease:t)]
        ==
    ?:  (~(has by active) target)  result
    =/  action=action-1:pr  [%clear target our %computing]
    :_  renewed.result
    :_  cards.result
    [%pass /presence %agent [our %presence] %poke %presence-action-1 !>(action)]
  ::  Retain fresh leases; renew a changed row or a lease at least ten seconds old.
  =/  seed=[cards=(list card:agent:gall) renewed=(map path presence-lease:t)]  [cards renewed]
  %+  roll  ~(tap by active)
  |=  [[target=path row=work] result=_seed]
  =/  each  ~(val by row)
  =/  tools=(set @t)
    %+  roll  each
    |=  [[tools=(set @t) *] all=(set @t)]
    (~(uni in all) tools)
  =/  text=caption
    ?:  (lien each |=([* c=caption] ?=(%compaction c)))  %compaction
    ?.  ?=([* ~] each)  ~
    commentary.i.each
  =/  commentary=(unit @t)  ?:(?=(%compaction text) `'Compacting…' text)
  =/  key  (shown tools commentary)
  =/  previous  (~(get by leases) target)
  ?:  ?&  ?=(^ previous)
          =(key tools.u.previous)
          (lth now (add at.u.previous ~s10))
      ==
    [cards.result (~(put by renewed.result) target u.previous)]
  =/  action=action-1:pr  [%set ~ [target our %computing] `~s30 (display tools commentary)]
  :_  (~(put by renewed.result) target [now key])
  :_  cards.result
  [%pass /presence %agent [our %presence] %poke %presence-action-1 !>(action)]
--
