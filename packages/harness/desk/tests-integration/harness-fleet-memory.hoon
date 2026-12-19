::  Exercise real private engines. Only the provider answers are simulated.
::  No outgoing card is delivered.
/-  h=harness, vf=harness-fleet
/+  *test-agent, fleet=harness-fleet, lenses=harness-fleet-lens, hd=harness-hand
/=  head  /app/harness
/=  regular  /tests-integration/harness-schedule
/=  hand  /tests-integration/harness-hand
/=  tasks  /tests-integration/harness-fleet-schedule
|%
++  dawn  (fresh:fleet ~nec 'Dawn')
++  thread  (cat 3 '~zod/' (scot %da t0:regular))
++  start
  |=  spec=profile:vf
  =/  m  (mare ,~)
  ^-  form:m
  =/  db  fixture:tasks
  =/  bot  (~(got by bots.db) ~nec)
  =.  tools.defaults.head.bot  (grants-for:fleet spec | |)
  =.  bots.db  (~(put by bots.db) ~nec bot(spec spec))
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(db))
  (pure:m ~)
++  ask
  |=  [event=@t topic=@t text=@t]
  (dm:tasks ~nec event topic text)
++  disable
  |=  [op=@t name=@t]
  =/  args=json
    %-  pairs:enjs:format
    :~  ['bot' %s '~nec']  ['op' %s op]  ['name' %s name]  ['enabled' %b |]
    ==
  (do-poke %harness-fleet-1 !>(args))
++  respond
  |=  [cards=(list card) calls=(list tool-call:h)]
  (reply:tasks cards ?:(=(~ calls) 'Done.' '') calls)
++  run-tools
  |=  [event=@t topic=@t calls=(list tool-call:h)]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  sent=(list card)  bind:m  (ask event topic 'Check the details.')
  ;<  out=(list card)  bind:m  (respond sent calls)
  ;<  *  bind:m  (respond out ~)
  (pure:m out)
++  results
  |=  [bot=saved:vf topic=@t]
  =/  sid  (conversation:fleet spec.bot topic)
  (tool-results:hand log:(~(got by sessions.head.bot) sid))
++  initial
  ^-  tool-call:h
  ['seed' 'memory' '{"operation":"save","name":"trail","text":"Old","revision":"0","general":true}']
++  test-learned-facts-follow-one-bot-across-threads-and-epochs
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (start dawn)
  ;<  *  bind:m  (run-tools 'first' '' ~[initial])
  ;<  *  bind:m  (disable 'tool' 'skills')
  ;<  ~  bind:m  (wait ~s1)
  ;<  *  bind:m
    %^  run-tools  'second'  thread
    :~  ['fix' 'memory' '{"operation":"save","name":"trail","text":"New","revision":"1"}']
        ['late' 'memory' '{"operation":"save","name":"trail","text":"Late","revision":"1"}']
        ['erase' 'memory' '{"operation":"forget","name":"trail","revision":"2"}']
    ==
  ;<  db=archive:vf  bind:m  snapshot:tasks
  =/  bot  (~(got by bots.db) ~nec)
  =/  other  (~(got by bots.db) ~bud)
  =/  rec  (~(got by records.knowledge.head.bot) 'trail')
  =/  sid  (conversation:fleet spec.bot thread)
  =/  replies  (results bot thread)
  ;<  ~  bind:m  (ex-equal !>(epoch.spec.bot) !>(1))
  ;<  ~  bind:m  (ex-equal !>(records.knowledge.head.other) !>(~))
  ;<  ~  bind:m  (ex-equal !>(records.bank.db) !>(~))
  ;<  ~  bind:m  (ex-equal !>([revision.rec body.value.rec]) !>([2 `'New']))
  ;<  ~  bind:m  (ex-equal !>([explicit.value.rec general.value.rec]) !>([| |]))
  ;<  ~  bind:m  (ex-equal !>([actor.source.value.rec sid.source.value.rec]) !>(['~nec' sid]))
  ;<  ~  bind:m  (ex-equal !>((end [3 6] (~(got by replies) 'late'))) !>('error:'))
  ;<  ~  bind:m  (ex-equal !>((end [3 9] (~(got by replies) 'erase'))) !>('rejected:'))
  ::  Only the owner's command can erase this fact. A new model call
  ::  cannot revive it even with the correct revision.
  ;<  *  bind:m  (ask 'forget' '' '/forget trail')
  ;<  *  bind:m
    %^  run-tools  'again'  ''
    ~[['retry' 'memory' '{"operation":"save","name":"trail","text":"Old","revision":"3"}']]
  ;<  after=archive:vf  bind:m  snapshot:tasks
  =/  final  (~(got by bots.after) ~nec)
  =/  removed  (~(got by records.knowledge.head.final) 'trail')
  (ex-equal !>([epoch.spec.final revision.removed body.value.removed]) !>([2 3 ~]))
++  test-delayed-turn-cannot-replace-fresher-evidence-even-at-current-revision
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (start dawn)
  ;<  earlier=(list card)  bind:m  (ask 'earlier' '' 'Take a note.')
  ;<  ~  bind:m  (wait ~s1)
  ;<  *  bind:m  (run-tools 'recent' thread ~[initial])
  ;<  ~  bind:m  (wait ~s1)
  ;<  late=(list card)  bind:m
    %+  respond  earlier
    ~[['late' 'memory' '{"operation":"save","name":"trail","text":"Late","revision":"1"}']]
  ;<  *  bind:m  (respond late ~)
  ;<  db=archive:vf  bind:m  snapshot:tasks
  =/  bot  (~(got by bots.db) ~nec)
  =/  replies  (results bot '')
  =/  rec  (~(got by records.knowledge.head.bot) 'trail')
  ;<  ~  bind:m  (ex-equal !>(revision.rec) !>(1))
  (ex-equal !>((~(got by replies) 'late')) !>('error: The evidence precedes the current memory.'))
++  test-automatic-and-timezone-updates-share-the-private-bank
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (start dawn)
  ;<  sent=(list card)  bind:m  (ask 'first' '' 'My timezone is Europe/Paris.')
  ;<  *  bind:m  (respond sent ~)
  ;<  ~  bind:m  (wait ~s1)
  ;<  next=(list card)  bind:m  (ask 'second' thread 'My timezone is Europe/Rome.')
  ;<  *  bind:m  (respond next ~)
  ;<  ~  bind:m  (wait ~s1)
  ;<  *  bind:m  (run-tools 'change' '' ~[['zone' 'set_timezone' '{"timezone":"UTC"}']])
  ;<  db=archive:vf  bind:m  snapshot:tasks
  =/  bot  (~(got by bots.db) ~nec)
  =/  rec  (~(got by records.knowledge.head.bot) 'timezone')
  ;<  ~  bind:m  (ex-equal !>([revision.rec body.value.rec]) !>([3 `'UTC']))
  ;<  ~  bind:m  (wait ~s1)
  ;<  update=(list card)  bind:m  (ask 'third' '' 'My timezone is Europe/London.')
  ;<  *  bind:m  (respond update ~)
  ;<  *  bind:m  (ask 'override' '' '/private timezone: Europe/Paris')
  ;<  *  bind:m  (run-tools 'again' thread ~[['zone' 'set_timezone' '{"timezone":"UTC"}']])
  ;<  after=archive:vf  bind:m  snapshot:tasks
  =/  final  (~(got by bots.after) ~nec)
  =/  kept  (~(got by records.knowledge.head.final) 'timezone')
  (ex-equal !>([revision.kept body.value.kept]) !>([5 `'Europe/Paris']))
++  test-owner-and-private-memory-tools-follow-the-prompt-masks
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (start dawn)
  ;<  *  bind:m  (run-tools 'first' '' ~[initial])
  ;<  *  bind:m  (ask 'owner' '' '/global trail: Shared')
  ;<  *  bind:m
    %^  run-tools  'inspect'  ''
    :~  ['read' 'memory' '{"operation":"read","name":"trail"}']
        ['find' 'memory' '{"operation":"search","query":"trail"}']
        ['replace' 'memory' '{"operation":"save","name":"trail","text":"Wrong","revision":"1"}']
        ['shared' 'owner_memory' '{"query":"trail"}']
    ==
  ;<  db=archive:vf  bind:m  snapshot:tasks
  =/  replies  (results (~(got by bots.db) ~nec) '')
  ;<  ~  bind:m  (ex-equal !>((~(got by replies) 'read')) !>('error: No memory has that name.'))
  ;<  ~  bind:m  (ex-equal !>((~(got by replies) 'find')) !>('[]'))
  ;<  ~  bind:m  (ex-equal !>((end [3 9] (~(got by replies) 'replace'))) !>('rejected:'))
  ;<  ~  bind:m  (ex-equal !>((~(got by replies) 'shared')) !>('trail (v1): Shared'))
  ;<  *  bind:m  (ask 'override' '' '/private trail: Private')
  ;<  *  bind:m
    %^  run-tools  'confirm'  thread
    :~  ['private' 'memory' '{"operation":"read","name":"trail"}']
        ['owner' 'owner_memory' '{"query":"trail"}']
    ==
  ;<  after=archive:vf  bind:m  snapshot:tasks
  =/  final  (results (~(got by bots.after) ~nec) thread)
  ;<  ~  bind:m  (ex-equal !>((~(got by final) 'owner')) !>(''))
  (ex-equal !>(?=(^ (find "Private" (trip (~(got by final) 'private'))))) !>(&))
++  test-model-file-deletion-clears-matching-focus-and-restores-main-dm
  %-  eval-mare
  =/  m  (mare ,~)
  =/  spec  dawn
  =.  tools.spec  (~(put in tools.spec) 'work')
  =.  files.spec  (my ~[['draft.md' 'Draft'] ['keep.md' 'Keep']])
  =.  contexts.spec  (my ~[['' 'file/draft.md'] [thread 'file/draft.md'] ['other' 'file/keep.md']])
  ;<  ~  bind:m  (start spec)
  ;<  cards=(list card)  bind:m
    %^  run-tools  'remove'  ''
    ~[['del' 'files' '{"operation":"delete","name":"draft.md"}']]
  ;<  db=archive:vf  bind:m  snapshot:tasks
  =/  bot  (~(got by bots.db) ~nec)
  =/  menu  (project-menu:fleet ~zod spec.bot)
  ;<  ~  bind:m  (ex-equal !>(contexts.spec.bot) !>((my ~[['other' 'file/keep.md']])))
  ;<  ~  bind:m  (ex-equal !>(work:(menu-controls:fleet spec.bot)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lien cards |=(c=card =(menu c)))) !>(&))
  ;<  *  bind:m  (ask 'next' '' 'Back in the DM.')
  ;<  after=archive:vf  bind:m  snapshot:tasks
  =/  final  (~(got by bots.after) ~nec)
  =/  main  (input-id:hd (sid:fleet ~nec '') 'next')
  (ex-equal !>(?=(^ (admitted:lenses [head.final spec.final ~] main))) !>(&))
++  snapshot
  =/  m  (mare ,archive-8:vf)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(archive-8:vf vase))
++  test-unavailable-source-fences-once-across-reload
  %-  eval-mare
  =/  m  (mare ,~)
  =/  key  'notes/~zod/removed/42'
  =/  spec  dawn
  =.  grants.spec  (silt ~[key])
  =.  contexts.spec  (my ~[['' key]])
  ;<  ~  bind:m  (start spec)
  ;<  *  bind:m  (do-arvo /resume-moon/~nec [%behn %wake ~])
  ;<  *  bind:m  (add-job:tasks 0v1 '15 * * * *')
  ;<  saved=archive-8:vf  bind:m  snapshot
  =/  db  home.previous.previous.previous.previous.saved
  =/  bot  (~(got by bots.db) ~nec)
  ;<  ~  bind:m  (ex-equal !>([epoch.spec.bot contexts.spec.bot]) !>([1 ~]))
  ;<  ~  bind:m  (ex-equal !>((~(got by blocked.saved) ~nec)) !>(grants.spec))
  =.  history.saved  (my ~[[~nec t0:regular]])
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  ~  bind:m  (wait ~s1)
  ;<  *  bind:m  (do-arvo /resume-moon/~nec [%behn %wake ~])
  ;<  next=archive-8:vf  bind:m  snapshot
  =/  after  home.previous.previous.previous.previous.next
  =/  final  (~(got by bots.after) ~nec)
  ;<  ~  bind:m  (ex-equal !>(epoch.spec.final) !>(1))
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.head.final) 0v1)) !>(%active))
  ;<  ~  bind:m  (ex-equal !>(history.next) !>(history.saved))
  ;<  *  bind:m  (disable 'grant' key)
  ;<  revoked=archive-8:vf  bind:m  snapshot
  (ex-equal !>(blocked.revoked) !>(~))
--
