::  A small shared-memory interface for human commands and model corrections.
/-  m=harness-memory
/+  memory=harness-memory, idx=harness-memory-index,
    j=harness-provider-wire
|%
++  row
  |=  [name=@t record=record:m]
  ^-  json
  =*  source  source.value.record
  %-  pairs:enjs:format
  :~  ['name' %s name]
      ['revision' (numb:enjs:format revision.record)]
      ['text' ?~(body.value.record ~ [%s u.body.value.record])]
      ['explicit' %b explicit.value.record]
      ['general' %b general.value.record]
      :-  'source'
      %-  pairs:enjs:format
      :~  ['sessionId' %s sid.source]
          ['inputId' %s (scot %uv input.source)]
          ['event' (numb:enjs:format event.source)]
          ['actor' %s actor.source]
          ['at' %s (scot %da at.source)]
      ==
  ==
++  read
  |=  [db=state:m names=(list @t)]
  ^-  json
  :-  %a
  %+  murn  (scag 6 names)
  |=  name=@t
  ^-  (unit json)
  =/  found  (~(get by records.db) name)
  ?~  found  ~
  ?~  body.value.u.found  ~
  `(row name u.found)
++  sample
  |=  [=reach:memory db=state:m]
  ^-  (list @t)
  =/  all  (~(get by index.db) '')
  ?~  all  ~
  =/  filter  (filter:memory reach db)
  =/  picked=(set @t)
    ?~  filter  names:(take:idx rows.u.all [~ 64])
    names:(take-seen:idx rows.u.all u.filter [~ 64 max-walk:idx])
  =/  names
    %+  sort  ~(tap in picked)
    |=  [a=@t b=@t]
    (gth revision:(~(got by records.db) a) revision:(~(got by records.db) b))
  (scag 6 names)
++  operate
  |=  [=reach:memory db=state:m source=source:m args=json]
  (operate-as reach db source args & ~)
::  +operate-as: authorization and masking come from the current engine,
::  never from model arguments. learned writes use one revision check.
::
++  operate-as
  |=  [=reach:memory db=state:m source=source:m args=json explicit=? hidden=(set @t)]
  ^-  (each [db=state:m result=json] @t)
  ?.  (enabled:memory db sid.source)  [%| 'Shared memory is off for this conversation.']
  ?.  ?=(%o -.args)  [%| 'Memory arguments must be an object.']
  =/  operation  (str:j args 'operation')
  =/  name  (str:j args 'name')
  =/  found  (~(get by records.db) name)
  ?:  =('read' operation)
    ?~  found  [%| 'No memory has that name.']
    ?.  &(!(~(has in hidden) name) (sees:memory reach source.value.u.found))
      [%| 'No memory has that name.']
    [%& db (row name u.found)]
  ?:  =('search' operation)
    =/  query  (str:j args 'query')
    ?:  (gth (met 3 query) 512)  [%| 'Search is limited to 512 UTF-8 bytes.']
    =/  names
      ?:  =('' query)  (sample reach db)
      ?:  (seen:memory reach db query)  ~[query]
      ::  The owner's preference priority is recall's alone.
      (choose:memory reach(owner ~) db query actor.source)
    [%& db (read db (skip names |=(key=@t (~(has in hidden) key))))]
  ?.  |(=('save' operation) =('forget' operation))
    [%| 'Use search, read, save or forget.']
  ?:  &(!explicit =('forget' operation))
    [%| 'Only the owner can forget a fact. Use /forget in the DM or edit Private memory.']
  =/  revision  (get:j args 'revision')
  =/  base
    ?~  revision  0
    ?.  ?=(?(%s %n) -.u.revision)  0
    (fall (rush p.u.revision dem) 0)
  =/  result
    ?:  =('forget' operation)  (forget:memory reach db name base source)
    %:  save:memory
      reach  db  name  base
      :*  `(str:j args 'text')  ~
          &(explicit |(=(`[%b &] (get:j args 'general')) =('true' (str:j args 'general'))))
          explicit  source
      ==
    ==
  ?:  ?=(%| -.result)  result
  =/  after  (~(got by records.p.result) name)
  =/  saved  (row name after)
  ?.  &(=('save' operation) ?=(%o -.saved) (narrowed:memory reach found after))
    [%& p.result saved]
  [%& p.result [%o (~(put by p.saved) 'notice' [%s private])]]
::  A save that took a channel's fact out of the channels says so: the
::  channels can no longer use the name.
::
++  private
  ^-  @t
  %+  rap  3
  :~  'Memory saved. It is now private, and channels can no longer use this name. '
      'To share it again, save it in a channel under a new name.'
  ==
++  describe
  |=  result=json
  ^-  @t
  ?.  ?=(%a -.result)  ''
  ?~  p.result  'No matching shared memories.'
  %^  cat  3  'Shared memories:\0a'
  %+  rap  3
  %+  turn  p.result
  |=  row=json
  (rap 3 (str:j row 'name') ': ' (str:j row 'text') '\0a' ~)
++  command
  |=  [=reach:memory db=state:m source=source:m name=@t arg=@t]
  ^-  [db=state:m body=@t edit=(unit [name=@t body=(unit @t)])]
  ?:  &(=('memory' name) |(=('on' arg) =('off' arg)))
    =.  buffered.dreaming.maintenance.db
      (~(del by buffered.dreaming.maintenance.db) sid.source)
    =?  barrier.db  =('off' arg)  +(barrier.db)
    =.  disabled.db
      ?:  =('off' arg)  (~(put in disabled.db) sid.source)
      (~(del in disabled.db) sid.source)
    :*  db
        ?:  =('off' arg)
          'Shared memory is off for this conversation and its subagents.'
        ?:  !(enabled:memory db sid.source)
          'Shared memory is off in the parent conversation.'
        'Shared memory is on. It applies to the next turn.'
        ~
    ==
  =/  chars  (trip arg)
  =/  split
    =|  key=tape
    |-  ^-  [name=@t text=@t]
        ?~  chars  [(crip (flop key)) '']
        ?:  =(' ' i.chars)  [(crip (flop key)) (crip t.chars)]
        $(chars t.chars, key [i.chars key])
  =/  found  (~(get by records.db) name.split)
  =/  operation
    ?:  =('memory' name)  'search'
    ?:  =('remember' name)  'save'
    'forget'
  ?:  &(=('forget' name) !=('' text.split))  [db 'Usage: /forget <name>' ~]
  =/  args
    %-  pairs:enjs:format
    :~  ['operation' %s operation]
        ['query' %s arg]
        ['name' %s name.split]
        ['text' %s text.split]
        ['revision' (numb:enjs:format ?~(found 0 revision.u.found))]
    ==
  =/  result  (operate reach db source args)
  ?:  ?=(%| -.result)  [db p.result ~]
  ?:  =('memory' name)
    :*  db.p.result
        (describe result.p.result)
        ~
    ==
  :*  db.p.result
      ?:  =('forget' name)  'Memory forgotten; source history is retained.'
      ?:  =(private (str:j result.p.result 'notice'))  private
      'Memory saved.'
      `[name.split ?:(=('forget' name) ~ `text.split)]
  ==
--
