::  Ephemeral presentation, not a work queue. Many actors and threads share
::  one Tlon context, so aggregate first and clear only when all are settled.
::  A short lease expires on crashes. Raw tool fields (names outside the
::  catalog, arguments, results, server IDs) and provider reasoning records
::  never reach the row; the model's own sentence before a tool call does.
/-  t=harness-tlon, pr=presence, h=harness
/+  ht=harness-tools, utf=harness-text
|%
::  +work: one row's contributors, by session ID. Queued adapter jobs keep
::  a row up without one.
::
+$  work  (map @t [tools=(set @t) commentary=(unit @t)])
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
  ^-  (unit @t)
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
::  The stream and the eventual Messenger post can arrive out of order.
::  Scope their common identifier to this turn, across model requests.
::
++  reply-id
  |=  input=input-id:h
  ^-  @t
  (scot %uv (sham [%tlon-dm-reply input]))
::
::  Keep cards and Lens pointers intact. Older clients ignore metadata.
::
++  reply-blob
  |=  [input=input-id:h blob=(unit @t)]
  ^-  (unit @t)
  =/  parsed=(unit json)  ?~(blob `[%a ~] (de:json:html u.blob))
  ?.  ?=([~ %a *] parsed)  blob
  =/  data  (pairs:enjs:format ~[['tlon.harness.reply' %s (reply-id input)]])
  =/  entry
    %-  pairs:enjs:format
    :~  ['type' %s 'metadata']
        ['version' %n '1']
        ['data' data]
    ==
  `(en:json:html [%a (snoc p.u.parsed entry)])
::
::  Restrict the payload to a single DM counterparty. The same ordered
::  presence wire and computing lease clear both label and prefix.
::
++  preview-card
  |=  [our=@p peer=@p input=input-id:h req=@ud text=@t]
  ^-  card:agent:gall
  =/  prefix=json
    %-  pairs:enjs:format
    :~  ['id' %s (reply-id input)]
        ['request' %s (scot %ud req)]
        ['text' %s text]
    ==
  =/  blob=json
    %-  pairs:enjs:format
    :~  ['protocol' %s 'tlon.computing-status.v1']
        ['thinking' %b &]
        ['toolCalls' %a ~]
        ['replyPreview' prefix]
    ==
  =/  key=key:pr  [(context [%dm peer ~]) our %computing]
  =/  display=display:pr  [~ `'Thinking...' `(en:json:html blob)]
  ::  The client drops the text at eight seconds. Keep the status alive
  ::  through the ten-second renewal so a paused stream falls back to the
  ::  normal thinking label without an empty row.
  =/  action=action-1:pr  [%set (silt ~[peer]) key `~s12 display]
  [%pass /presence %agent [our %presence] %poke %presence-action-1 !>(action)]
::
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
          from=(unit [sid=@t tools=(set @t) commentary=(unit @t)])
      ==
  ^+  active
  =/  target  (context to)
  =/  row  (~(gut by active) target ~)
  %+  ~(put by active)  target
  ?~  from  row
  (~(put by row) sid.u.from [tools commentary]:u.from)
::  +sync: commentary shows only while one conversation works on the row;
::  otherwise the row shows every contributor's tools.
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
  =/  tools=(set @t)
    %+  roll  ~(val by row)
    |=  [[tools=(set @t) *] all=(set @t)]
    (~(uni in all) tools)
  =/  commentary=(unit @t)
    =/  each  ~(val by row)
    ?.  ?=([* ~] each)  ~
    commentary.i.each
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
