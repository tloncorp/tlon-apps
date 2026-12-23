::  A private, independently revisioned Harness workspace for each bot.
::  Only the head can accept a write, after its live tool and review checks.
::  The model tool gets the current files, never old revisions or publish.
/-  w=harness-workspace
/+  docs=harness-workspace
|%
++  doc-id
  |=  [moon=@p name=@t]
  ^-  @t
  (cat 3 'file-' (crip (a-co:co (sham [moon name]))))
++  version
  |=  [db=state:w moon=@p name=@t]
  ^-  @ud
  =/  found  (~(get by artifacts.db) (doc-id moon name))
  ?~  found  0
  ?:(archived.u.found 0 head.u.found)
++  heads
  |=  [db=state:w moon=@p files=(map @t @t)]
  ^-  json
  %-  pairs:enjs:format
  %+  turn  ~(tap in ~(key by files))
  |=  name=@t
  :-  name
  %-  pairs:enjs:format
  :~  ['id' %s (doc-id moon name)]
      ['revision' %s (crip (a-co:co (version db moon name)))]
  ==
::  Resolve the owner-selected version inside this one bot. The caller
::  gets one revision, never a combined document history or a public link.
++  read
  |=  [db=state:w owner=@p moon=@p id=@t rev=@ud]
  ^-  (unit json)
  =/  doc  (~(get by artifacts.db) id)
  ?~  doc  ~
  ?:  archived.u.doc  ~
  ?.  =(id (doc-id moon label.u.doc))  ~
  =/  item  (~(get by revisions.u.doc) rev)
  ?~  item  ~
  :-  ~
  %-  pairs:enjs:format
  :~  ['owner' %s (scot %p owner)]
      ['bot' %s (scot %p moon)]
      ['id' %s id]
      ['revision' %s (crip (a-co:co rev))]
      ['author' %s label.by.u.item]
      ['at' %s (scot %da at.u.item)]
      ['body' %s body.value.u.item]
  ==
++  writer
  |=  [moon=@p label=@t]
  ^-  authority:w
  =/  scope  (sham [%virtual moon])
  [& [scope label] scope]
::  The old demo kept only the latest body. Preserve it as revision one
::  when it is edited for the first time, with no invented author.
++  commit
  |=  $:  db=state:w  files=(map @t @t)  moon=@p  actor=@p
          name=@t  next=(unit @t)  expected=(unit @ud)  now=@da
      ==
  ^-  (each state:w @t)
  =/  id  (doc-id moon name)
  =/  current  (~(get by files) name)
  ?:  &(?=(^ expected) !=(u.expected (version db moon name)))
    [%| 'This file changed. Reload the current revision before editing.']
  ?:  =(current next)  [%& db]
  ?:  &(?=(^ next) (gth (met 3 u.next) 32.768))  [%| 'File exceeds 32768 bytes.']
  =/  who  (writer moon (scot %p actor))
  =/  seeded=(each state:w @t)
    ?:  |(?=(~ current) (~(has by artifacts.db) id))  [%& db]
    ?>  ?=(^ current)
    %:  apply:docs
      db  (writer moon 'Imported')  [%artifact-create id ~ name u.current ~]  now
    ==
  ?:  ?=(%| -.seeded)  seeded
  =.  db  p.seeded
  =/  found  (~(get by artifacts.db) id)
  ?~  found
    ?~  next  [%| 'No such file.']
    (apply:docs db who [%artifact-create id ~ name u.next ~] now)
  ?.  =(name label.u.found)  [%| 'File identity mismatch.']
  =/  base  head.u.found
  ?~  next  (apply:docs db who [%artifact-archive id base &] now)
  =/  active=(each state:w @t)
    ?.  archived.u.found  [%& db]
    (apply:docs db who [%artifact-archive id base |] now)
  ?:  ?=(%| -.active)  active
  (apply:docs p.active who [%artifact-save id base ~ name u.next ~] now)
--
