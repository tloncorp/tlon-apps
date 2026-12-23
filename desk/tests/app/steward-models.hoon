::  steward models: projection, feeds, owner-side mirror, migration, and
::  the relay of a model change to a bot and its answer back
::
/-  s=steward, sm=steward-models, sc=steward-commands, pr=steward-prompts
/-  au=steward-automation, l=steward-lens, g=steward-gateway, lg=logs
/-  r=steward-roster
/+  *test-agent
/=  agent  /app/steward
/=  action-mark  /mar/steward/models/action-1
/=  command-mark  /mar/steward/models/command-1
/=  dispatch-mark  /mar/steward/models/dispatch-1
/=  response-mark  /mar/steward/models/response-1
/=  update-mark  /mar/steward/models/update-1
/=  models-mark  /mar/steward/models-1
|%
+$  state-9
  $:  %9
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=state:v1:g
      automation=state:v1:au
      prompts=state:v1:pr
      commands=state:v1:sc
      models=state:v1:sm
      roster=state:v2:r
  ==
::  the shape before the models module, as released
::
+$  state-7
  $:  %7
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=state:v1:g
      automation=state:v1:au
      prompts=state:v1:pr
      commands=state:v1:sc
  ==
::  the other ship in every two-party test: the managed bot when ~dev is
::  the owner, and the owner when ~dev is the bot
::
++  peer  ^-  ship  ~bus
::  the bowl is set before do-init so on-init's watches are recorded under
::  our real ship; otherwise every reload re-emits them as missing
::
++  setup
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  ;<  *  bind:m  (do-init %steward agent)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now ~2024.1.1)))
  ;<  *  bind:m  (do-load agent ~)
  (pure:m ~)
++  configure
  |=  owner=ship
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure owner]))
  (pure:m ~)
++  trust
  |=  bot=ship
  (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot bot]))
++  untrust
  |=  bot=ship
  (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot bot]))
::  an owner that already watches +peer's entry
::
++  setup-owner
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (trust peer)
  (pure:m ~)
::  a bot whose owner is +peer
::
++  setup-bot
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  (configure peer)
++  got-state
  =/  m  (mare ,state-9)
  ^-  form:m
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  (pure:m !<(state-9 !<(vase q.res)))
++  got-entries
  =/  m  (mare ,(map ship models:v1:sm))
  ^-  form:m
  ;<  st=state-9  bind:m  got-state
  (pure:m entries.models.st)
++  got-unacked
  =/  m  (mare ,(map ship (list request-id:v1:sm)))
  ^-  form:m
  ;<  st=state-9  bind:m  got-state
  %-  pure:m
  (~(run by unacked.models.st) |=(q=(qeu request-id:v1:sm) ~(tap to q)))
++  advance-clock
  |=  by=@dr
  (jab-bowl |=(b=bowl b(now (add now.b by))))
::  +got-logs: the [volume event] of every report sent to %logs. ex-cards
::  drops these cards, so the reports are asserted on their own
::
++  got-logs
  |=  caz=(list card)
  ^-  (list [volume:v1:lg @t])
  %+  murn  caz
  |=  =card
  ^-  (unit [volume:v1:lg @t])
  ?.  ?=([%pass [%logs ~] %agent [@ %logs] %poke %log-action-1 *] card)
    ~
  =+  !<(=a-log:v1:lg q.cage.task.q.card)
  ?.  ?=(%log -.a-log)  ~
  =/  vol=volume:v1:lg
    ?-  -.event.a-log
      %fail  vol.event.a-log
      %tell  vol.event.a-log
    ==
  =/  named  (skim data.a-log |=([k=@t *] =('event' k)))
  ?~  named  ~
  ?.  ?=([%s *] q.i.named)  ~
  `[vol p.q.i.named]
::  a cord of .n bytes
::
++  bytes
  |=  n=@ud
  ^-  @t
  (crip (reap n 'a'))
::
++  gpt  ^-  choice:v1:sm  ['openai' 'gpt-5']
++  claude  ^-  choice:v1:sm  ['anthropic' 'claude-sonnet']
++  bare  ^-  models:v1:sm  [gpt ~ |]
++  pinned  ^-  models:v1:sm  [gpt (my ~[['dm/~zod' claude]]) |]
::
++  project
  |=  =models:v1:sm
  (do-poke %steward-models-action-1 !>(`action:v1:sm`[%project models]))
++  models-path  ^-  path  /v1/models
++  entries-path  ^-  path  /v1/models/entries
++  harness-path  ^-  path  /v1/models/harness
++  entry-wire
  |=  bot=ship
  ^-  wire
  /models/entry/(scot %p bot)
::  this ship's own entry changing goes out on both paths, a mirrored one
::  only on the local path
::
++  ex-update
  |=  =update:v1:sm
  (ex-fact ~[models-path entries-path] %steward-models-update-1 !>(update))
++  ex-local
  |=  =update:v1:sm
  (ex-fact ~[entries-path] %steward-models-update-1 !>(update))
++  ex-initial
  |=  =update:v1:sm
  (ex-fact ~ %steward-models-update-1 !>(update))
++  ex-entry-watch
  |=  bot=ship
  (ex-task (entry-wire bot) [bot %steward] %watch models-path)
++  ex-entry-leave
  |=  bot=ship
  (ex-task (entry-wire bot) [bot %steward] %leave ~)
++  ex-rewatch-timer
  |=  [bot=ship at=@da]
  (ex-card %pass /models/rewatch/(scot %p bot)/(scot %da at) %arvo %b %wait at)
++  ex-eyre-connect
  (ex-card %pass /eyre/steward %arvo %e %connect [~ /steward] %steward)
++  do-bot-sign
  |=  [bot=ship =sign:agent:gall]
  (do-agent (entry-wire bot) [bot %steward] sign)
++  bot-update
  |=  =update:v1:sm
  (do-bot-sign peer %fact %steward-models-update-1 !>(update))
++  do-rewatch-wake-at
  |=  [bot=ship at=@da]
  (do-arvo /models/rewatch/(scot %p bot)/(scot %da at) [%behn %wake ~])
::  the other three mirrors also follow every trust change
::
++  ex-trust-watches
  |=  bot=ship
  ^-  (list $-(card tang))
  :~  (ex-task /automation/tasks/(scot %p bot) [bot %steward] %watch /v1/automation/tasks)
      (ex-task /prompts/files/(scot %p bot) [bot %steward] %watch /v1/prompts/files)
      (ex-task /commands/list/(scot %p bot) [bot %steward] %watch /v1/commands)
      (ex-entry-watch bot)
  ==
++  ex-other-leaves
  |=  bot=ship
  ^-  (list $-(card tang))
  :~  (ex-task /automation/tasks/(scot %p bot) [bot %steward] %leave ~)
      (ex-task /prompts/files/(scot %p bot) [bot %steward] %leave ~)
      (ex-task /commands/list/(scot %p bot) [bot %steward] %leave ~)
  ==
::
::  the relay
::
++  rid  ^-  request-id:v1:sm  0v1
++  rid-2  ^-  request-id:v1:sm  0v2
++  set-edit  ^-  edit:v1:sm  [%set 'dm/~zod' claude]
++  clear-edit  ^-  edit:v1:sm  [%clear 'chat/~zod/general']
++  do-edit
  |=  [id=request-id:v1:sm bot=ship =edit:v1:sm]
  %+  do-poke  %steward-models-action-1
  !>(`action:v1:sm`[%edit id bot edit])
++  command-wire
  |=  bot=ship
  ^-  wire
  /models/command/(scot %p bot)
++  ex-command
  |=  [bot=ship id=request-id:v1:sm sent=@da =edit:v1:sm]
  %^  ex-poke  (command-wire bot)  [bot %steward]
  [%steward-models-command-1 !>(`command:v1:sm`[id sent edit])]
++  do-command-sign
  |=  [bot=ship =sign:agent:gall]
  (do-agent (command-wire bot) [bot %steward] sign)
++  req-path
  |=  [bot=ship id=request-id:v1:sm]
  ^-  path
  /v1/models/request/(scot %p bot)/(scot %uv id)
::  the owner gives the answer to the waiting client, then closes the path
::
++  ex-answer
  |=  [bot=ship =response:v1:sm]
  ^-  (list $-(card tang))
  =/  =path  (req-path bot id.response)
  :~  (ex-fact ~[path] %steward-models-response-1 !>(response))
      (ex-card %give %kick ~[path] ~)
  ==
++  do-response
  |=  =response:v1:sm
  (do-poke %steward-models-response-1 !>(response))
++  do-command
  |=  [id=request-id:v1:sm sent=@da =edit:v1:sm]
  (do-poke %steward-models-command-1 !>(`command:v1:sm`[id sent edit]))
++  ex-reply
  |=  [to=ship =response:v1:sm]
  %^  ex-poke  /models/response  [to %steward]
  [%steward-models-response-1 !>(response)]
++  ex-dispatch
  |=  =dispatch:v1:sm
  (ex-fact ~[harness-path] %steward-models-dispatch-1 !>(dispatch))
++  do-finalize
  |=  [id=request-id:v1:sm requester=ship =body:v1:sm]
  %+  do-poke  %steward-models-action-1
  !>(`action:v1:sm`[%finalize id requester body])
::
::  projection and feeds
::
::  a new entry is stored under our ship and given once on both paths; the
::  same entry again is silent
::
++  test-models-project-stores-and-gives-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (project pinned)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-update [%set ~dev pinned])])
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  ;<  ~  bind:m  (ex-equal !>(entries) !>((my ~[[~dev pinned]])))
  ;<  caz=(list card)  bind:m  (project pinned)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (project bare)
  (ex-cards caz ~[(ex-update [%set ~dev bare])])
::
::  every action is local only, the configured owner's included
::
++  test-models-actions-reject-foreign-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  *  bind:m  (trust peer)
  ;<  ~  bind:m  (ex-fail ((do-as peer) (project pinned)))
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-edit rid peer set-edit)))
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-finalize rid peer [%ok ''])))
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  (ex-equal !>(entries) !>(*(map ship models:v1:sm)))
::
::  each limit refuses the whole entry and keeps the stored one; an entry
::  at every limit is taken
::
++  test-models-project-enforces-limits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (project pinned)
  =/  p=models:v1:sm  pinned
  =/  invalid=(list models:v1:sm)
    :~  p(default ['' 'gpt-5'])
        p(default [(bytes 65) 'gpt-5'])
        p(default ['openai' ''])
        p(default ['openai' (bytes 257)])
        p(pinned (my ~[['' claude]]))
        p(pinned (my ~[[(bytes 513) claude]]))
        p(pinned (my ~[['dm/~zod' [(bytes 65) 'x']]]))
        p(pinned (my ~[['dm/~zod' ['anthropic' (bytes 257)]]]))
        p(pinned (malt (turn (gulf 1 257) |=(i=@ud [(crip "dm/{(a-co:co i)}") gpt]))))
    ==
  |-  ^-  form:m
  ?^  invalid
    ;<  ~  bind:m  (ex-fail (project i.invalid))
    $(invalid t.invalid)
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  ;<  ~  bind:m  (ex-equal !>(entries) !>((my ~[[~dev pinned]])))
  =/  widest=models:v1:sm
    :+  [(bytes 64) (bytes 256)]
      %.  [(bytes 512) [(bytes 64) (bytes 256)]]
      %~  put  by
      (malt (turn (gulf 1 255) |=(i=@ud [(crip "dm/{(a-co:co i)}") gpt])))
    &
  ;<  caz=(list card)  bind:m  (project widest)
  (ex-cards caz ~[(ex-update [%set ~dev widest])])
::
::  a watcher gets this ship's entry, or %gone without one, so an owner
::  drops what it kept for a bot that has since been wiped
::
++  test-models-watch-without-entry-gives-gone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-watch models-path))
  (ex-cards caz ~[(ex-initial [%gone ~dev])])
::
++  test-models-watch-with-entry-gives-set
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  *  bind:m  (project pinned)
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-watch models-path))
  (ex-cards caz ~[(ex-initial [%set ~dev pinned])])
::
::  the feed carries only this ship's own entry, never a mirrored one
::
++  test-models-watch-gives-only-own-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer pinned])
  ;<  caz=(list card)  bind:m  (do-watch models-path)
  (ex-cards caz ~[(ex-initial [%gone ~dev])])
::
++  test-models-watch-admits-our-and-owner-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  *  bind:m  (do-watch models-path)
  ;<  *  bind:m  ((do-as peer) (do-watch models-path))
  (ex-fail ((do-as ~zod) (do-watch models-path)))
::
::  the entries path admits only the local ship, the owner included, and
::  gives nothing on subscribe
::
++  test-models-entries-watch-is-local-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-watch entries-path)))
  ;<  caz=(list card)  bind:m  (do-watch entries-path)
  (ex-cards caz ~)
::
::  a replaced owner is kicked from the feed, with the other three
::
++  test-models-owner-change-kicks-old-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure ~zod]))
  %+  ex-cards  caz
  :~  (ex-card %give %kick ~[/v1/automation/tasks] `peer)
      (ex-card %give %kick ~[/v1/prompts/files] `peer)
      (ex-card %give %kick ~[/v1/commands] `peer)
      (ex-card %give %kick ~[models-path] `peer)
  ==
::
::  the mirror
::
::  trusting a bot watches its entry once; trusting our own ship watches
::  nothing
::
++  test-models-trust-watches-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (trust peer)
  ;<  ~  bind:m  (ex-cards caz (ex-trust-watches peer))
  ;<  caz=(list card)  bind:m  (trust peer)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (trust ~dev)
  (ex-cards caz ~)
::
::  a mirrored change is given to local clients only, never on the feed
::
++  test-models-mirror-applies-bot-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (bot-update [%set peer pinned])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-local [%set peer pinned])])
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  ;<  ~  bind:m  (ex-equal !>(entries) !>((my ~[[peer pinned]])))
  ;<  caz=(list card)  bind:m  (bot-update [%set peer bare])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-local [%set peer bare])])
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  (ex-equal !>(entries) !>((my ~[[peer bare]])))
::
::  a re-watch replays the entry already held, which gives nothing
::
++  test-models-mirror-same-entry-is-silent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer pinned])
  ;<  caz=(list card)  bind:m  (bot-update [%set peer pinned])
  (ex-cards caz ~)
::
++  test-models-mirror-gone-deletes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer pinned])
  ;<  caz=(list card)  bind:m  (bot-update [%gone peer])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-local [%gone peer])])
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  ;<  ~  bind:m  (ex-equal !>(entries) !>(*(map ship models:v1:sm)))
  ;<  caz=(list card)  bind:m  (bot-update [%gone peer])
  (ex-cards caz ~)
::
::  a bot speaks only for itself: an update naming another ship is
::  dropped with a log line
::
++  test-models-mirror-ignores-other-ship
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer pinned])
  ;<  caz=(list card)  bind:m  (bot-update [%set ~zod bare])
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Mirror Fact Rejected']]))
  ;<  caz=(list card)  bind:m  (bot-update [%gone ~zod])
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Mirror Fact Rejected']]))
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  (ex-equal !>(entries) !>((my ~[[peer pinned]])))
::
::  an entry this ship's limits refuse is dropped and logged, never a
::  crash: a crash would replay the fact on the re-watch
::
++  test-models-mirror-drops-invalid-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer pinned])
  ;<  caz=(list card)  bind:m
    (bot-update [%set peer [[(bytes 65) 'gpt-5'] ~ |]])
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Mirror Fact Rejected']]))
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  (ex-equal !>(entries) !>((my ~[[peer pinned]])))
::
::  an untrust leaves the watch, drops the entry and its retry, and gives
::  %gone
::
++  test-models-untrust-drops-entry-retry-and-watch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer pinned])
  ;<  *  bind:m  (do-bot-sign peer [%watch-ack `~[leaf+"denied"]])
  ;<  caz=(list card)  bind:m  (untrust peer)
  ;<  ~  bind:m
    %+  ex-cards  caz
    %+  weld  (ex-other-leaves peer)
    ^-  (list $-(card tang))
    :~  (ex-entry-leave peer)
        (ex-local [%gone peer])
    ==
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>(models.st) !>(*state:v1:sm))
::
::  a bot that never sent an entry leaves nothing to report gone
::
++  test-models-untrust-without-entry-gives-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (untrust peer)
  %+  ex-cards  caz
  %+  weld  (ex-other-leaves peer)
  ^-  (list $-(card tang))
  ~[(ex-entry-leave peer)]
::
::  the local entry is the projection's: trusting or untrusting our own
::  ship leaves it alone
::
++  test-models-trust-changes-on-local-ship-keep-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (project pinned)
  ;<  caz=(list card)  bind:m  (trust ~dev)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (untrust ~dev)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  entries=(map ship models:v1:sm)  bind:m  got-entries
  (ex-equal !>(entries) !>((my ~[[~dev pinned]])))
::
::  a kick arms the backoff, and its wake watches again
::
++  test-models-kick-rewatches-after-backoff
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (do-bot-sign peer %kick ~)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-rewatch-timer peer (add ~2024.1.1 ~m1))])
  ;<  ~  bind:m  (advance-clock ~m1)
  ;<  caz=(list card)  bind:m  (do-rewatch-wake-at peer (add ~2024.1.1 ~m1))
  (ex-cards caz ~[(ex-entry-watch peer)])
::
::  a nack arms one retry on a backoff, and the retry watches again; a
::  positive ack clears it
::
++  test-models-nack-arms-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  nack=sign:agent:gall  [%watch-ack `~[leaf+"bad-watch-path"]]
  ;<  caz=(list card)  bind:m  (do-bot-sign peer nack)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-rewatch-timer peer (add ~2024.1.1 ~m1))])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%info 'Mirror Watch Nacked']]))
  ;<  ~  bind:m  (advance-clock ~m1)
  ;<  caz=(list card)  bind:m  (do-rewatch-wake-at peer (add ~2024.1.1 ~m1))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-entry-watch peer)])
  ;<  caz=(list card)  bind:m  (do-bot-sign peer nack)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-rewatch-timer peer (add ~2024.1.1 ~m3))])
  ;<  ~  bind:m  (advance-clock ~m2)
  ;<  *  bind:m  (do-rewatch-wake-at peer (add ~2024.1.1 ~m3))
  ;<  *  bind:m  (do-bot-sign peer [%watch-ack ~])
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>(rewatch.models.st) !>(*(map ship [attempt=@ud wake=@da])))
::
::  a %trust-bot re-poked during the backoff watches again, and that
::  watch's nack arms the next retry; the first wake is then stale
::
++  test-models-stale-rewatch-wake-is-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  nack=sign:agent:gall  [%watch-ack `~[leaf+"bad-watch-path"]]
  ;<  *  bind:m  (do-bot-sign peer nack)
  ;<  *  bind:m  (trust peer)
  ;<  *  bind:m  (do-bot-sign peer nack)
  ;<  ~  bind:m  (advance-clock ~m1)
  ;<  caz=(list card)  bind:m  (do-rewatch-wake-at peer (add ~2024.1.1 ~m1))
  (ex-cards caz ~)
::
::  a %7 state loads as %9 with every other slice as it was, and the bots
::  it already trusted get their watch. our own ship gets none
::
++  test-models-migrate-state-7-watches-trusted-bots
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-poke %steward-commands-action-1 !>(`action:v1:sc`[%project ~]))
  ;<  st=state-9  bind:m  got-state
  =/  old=state-7
    :*  %7  `peer  (sy ~[peer ~dev])  lens.st  gateway.st
        automation.st  prompts.st  commands.st
    ==
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  ;<  ~  bind:m
    %+  ex-cards  caz
    (weld `(list $-(card tang))`~[ex-eyre-connect] (ex-trust-watches peer))
  ;<  after=state-9  bind:m  got-state
  ;<  ~  bind:m  (ex-equal !>(commands.after) !>(commands.st))
  %+  ex-equal  !>(after)
  !>  ^-  state-9
  :*  %9  owner.old  bots.old  lens.old  gateway.old
      automation.old  prompts.old  commands.old  *state:v1:sm  *state:v2:r
  ==
::
::  the scry serves every entry under its own mark; its json is keyed by
::  ship and says whether the pinned list is partial
::
++  test-models-scry-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (project pinned)
  ;<  *  bind:m  (bot-update [%set peer [gpt ~ &]])
  ;<  res=cage  bind:m  (got-peek /x/v1/models)
  ;<  ~  bind:m  (ex-equal !>(p.res) !>(%steward-models-1))
  =/  entries  !<((map ship models:v1:sm) q.res)
  ;<  ~  bind:m
    (ex-equal !>(entries) !>((my ~[[~dev pinned] [peer [gpt ~ &]]])))
  %+  ex-equal
    !>(json:grow:~(. models-mark entries))
  !>  %-  need  %-  de:json:html
  '''
  {
    "~dev": {
      "default": { "provider": "openai", "model": "gpt-5" },
      "pinned": { "dm/~zod": { "provider": "anthropic", "model": "claude-sonnet" } },
      "partial": false
    },
    "~bus": {
      "default": { "provider": "openai", "model": "gpt-5" },
      "pinned": {},
      "partial": true
    }
  }
  '''
::
++  test-models-scry-empty
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  res=cage  bind:m  (got-peek /x/v1/models)
  =/  entries  !<((map ship models:v1:sm) q.res)
  ;<  ~  bind:m  (ex-equal !>(entries) !>(*(map ship models:v1:sm)))
  (ex-equal !>(json:grow:~(. models-mark entries)) !>(`json`[%o ~]))
::
::  an update grows to a single-key object per variant
::
++  test-models-update-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal
      !>(json:grow:~(. update-mark `update:v1:sm`[%set peer pinned]))
    !>  %-  need  %-  de:json:html
    '''
    {
      "set": {
        "ship": "~bus",
        "models": {
          "default": { "provider": "openai", "model": "gpt-5" },
          "pinned": { "dm/~zod": { "provider": "anthropic", "model": "claude-sonnet" } },
          "partial": false
        }
      }
    }
    '''
  %+  ex-equal
    !>(json:grow:~(. update-mark `update:v1:sm`[%gone peer]))
  !>((need (de:json:html '{"gone":{"ship":"~bus"}}')))
::
::  a response names its request and types its body; a client's edit
::  parses from JSON
::
++  test-models-response-and-edit-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal
      !>(json:grow:~(. response-mark `response:v1:sm`[rid %ok 'not checked']))
    !>  %-  need  %-  de:json:html
    '{"requestId":"0v1","body":{"type":"ok","message":"not checked"}}'
  ;<  ~  bind:m
    %+  ex-equal
      !>(json:grow:~(. response-mark `response:v1:sm`[rid %error %refused 'no']))
    !>  %-  need  %-  de:json:html
    '{"requestId":"0v1","body":{"type":"error","errorType":"refused","message":"no"}}'
  ;<  ~  bind:m
    %+  ex-equal
      !>  %-  json:grab:action-mark
          %-  need  %-  de:json:html
          '''
          {
            "edit": {
              "requestId": "0v2",
              "bot": "~bus",
              "action": {
                "set": {
                  "address": "dm/~zod",
                  "choice": { "provider": "anthropic", "model": "claude-sonnet" }
                }
              }
            }
          }
          '''
    !>(`action:v1:sm`[%edit rid-2 peer set-edit])
  %+  ex-equal
    !>  %-  json:grab:action-mark
        %-  need  %-  de:json:html
        '''
        {
          "edit": {
            "requestId": "0v1",
            "bot": "~bus",
            "action": { "clear": { "address": "chat/~zod/general" } }
          }
        }
        '''
  !>(`action:v1:sm`[%edit rid peer clear-edit])
::
::  the noun marks clam to the v1 types
::
++  test-models-marks-clam
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal  !>((noun:grab:action-mark [%project pinned]))
    !>(`action:v1:sm`[%project pinned])
  ;<  ~  bind:m
    %+  ex-equal  !>((noun:grab:command-mark [rid ~2024.1.1 clear-edit]))
    !>(`command:v1:sm`[rid ~2024.1.1 clear-edit])
  ;<  ~  bind:m
    %+  ex-equal  !>((noun:grab:dispatch-mark [rid peer clear-edit]))
    !>(`dispatch:v1:sm`[rid peer clear-edit])
  ;<  ~  bind:m
    %+  ex-equal  !>((noun:grab:response-mark [rid %ok '']))
    !>(`response:v1:sm`[rid %ok ''])
  ;<  ~  bind:m
    %+  ex-equal  !>((noun:grab:update-mark [%gone peer]))
    !>(`update:v1:sm`[%gone peer])
  %+  ex-equal  !>((noun:grab:models-mark (my ~[[peer bare]])))
  !>((my ~[[peer bare]]))
::
::  the relay, owner side
::
::  every edit to one bot goes on that bot's one command wire, and waits
::  there for its ack
::
++  test-models-edit-pokes-bot-on-its-wire
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (do-edit rid peer set-edit)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-command peer rid ~2024.1.1 set-edit)])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%dbug 'Edit Relayed']]))
  ;<  caz=(list card)  bind:m  (do-edit rid-2 peer clear-edit)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-command peer rid-2 ~2024.1.1 clear-edit)])
  ;<  unacked=(map ship (list request-id:v1:sm))  bind:m  got-unacked
  (ex-equal !>(unacked) !>((my ~[[peer ~[rid rid-2]]])))
::
::  only a bot this ship manages is sent an edit: itself, or a trusted bot
::
++  test-models-edit-refuses-unmanaged-bot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (ex-fail (do-edit rid ~zod set-edit))
  ;<  caz=(list card)  bind:m  (do-edit rid ~dev set-edit)
  (ex-cards caz ~[(ex-command ~dev rid ~2024.1.1 set-edit)])
::
::  an edit over a limit crashes and sends nothing; one at every limit
::  goes
::
++  test-models-edit-refuses-oversized-edit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  invalid=(list edit:v1:sm)
    :~  [%clear '']
        [%clear (bytes 513)]
        [%set 'dm/~zod' ['' 'x']]
        [%set 'dm/~zod' [(bytes 65) 'x']]
        [%set 'dm/~zod' ['openai' '']]
        [%set 'dm/~zod' ['openai' (bytes 257)]]
    ==
  |-  ^-  form:m
  ?^  invalid
    ;<  ~  bind:m  (ex-fail (do-edit rid peer i.invalid))
    $(invalid t.invalid)
  =/  widest=edit:v1:sm  [%set (bytes 512) [(bytes 64) (bytes 256)]]
  ;<  caz=(list card)  bind:m  (do-edit rid peer widest)
  (ex-cards caz ~[(ex-command peer rid ~2024.1.1 widest)])
::
::  a bot that acks nothing holds 64 edits, and the next crashes until
::  an ack makes room
::
++  test-models-edit-queue-is-capped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  ids=(list request-id:v1:sm)  (turn (gulf 1 64) |=(i=@ `@uv`i))
  |-  ^-  form:m
  ?^  ids
    ;<  *  bind:m  (do-edit i.ids peer clear-edit)
    $(ids t.ids)
  ;<  ~  bind:m  (ex-fail (do-edit 0v65 peer clear-edit))
  ;<  *  bind:m  (do-command-sign peer %poke-ack ~)
  ;<  caz=(list card)  bind:m  (do-edit 0v65 peer clear-edit)
  (ex-cards caz ~[(ex-command peer 0v65 ~2024.1.1 clear-edit)])
::
::  acks settle the oldest command first, and a nack answers only the
::  command it settles: an earlier command's answer still arrives after it
::
++  test-models-nack-answers-only-its-command
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-watch (req-path peer rid))
  ;<  *  bind:m  (do-watch (req-path peer rid-2))
  ;<  *  bind:m  (do-edit rid peer set-edit)
  ;<  *  bind:m  (do-edit rid-2 peer clear-edit)
  ;<  caz=(list card)  bind:m  (do-command-sign peer %poke-ack ~)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  unacked=(map ship (list request-id:v1:sm))  bind:m  got-unacked
  ;<  ~  bind:m  (ex-equal !>(unacked) !>((my ~[[peer ~[rid-2]]])))
  ;<  caz=(list card)  bind:m
    (do-command-sign peer %poke-ack `~[leaf+"bad-mark"])
  ;<  ~  bind:m  (ex-cards caz (ex-answer peer [rid-2 %error %unsupported '']))
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Edit Unsupported']]))
  ;<  unacked=(map ship (list request-id:v1:sm))  bind:m  got-unacked
  ;<  ~  bind:m  (ex-equal !>(unacked) !>(*(map ship (list request-id:v1:sm))))
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-response [rid %ok '']))
  (ex-cards caz (ex-answer peer [rid %ok '']))
::
::  an ack with no command waiting changes nothing
::
++  test-models-ack-with-nothing-unacked-is-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    (do-command-sign peer %poke-ack `~[leaf+"bad-mark"])
  (ex-cards caz ~)
::
::  a command keeps its place until its ack arrives, across an untrust
::  and a re-trust
::
++  test-models-unacked-survives-untrust
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit rid peer set-edit)
  ;<  *  bind:m  (untrust peer)
  ;<  *  bind:m  (trust peer)
  ;<  unacked=(map ship (list request-id:v1:sm))  bind:m  got-unacked
  ;<  ~  bind:m  (ex-equal !>(unacked) !>((my ~[[peer ~[rid]]])))
  ;<  caz=(list card)  bind:m
    (do-command-sign peer %poke-ack `~[leaf+"bad-mark"])
  (ex-cards caz (ex-answer peer [rid %error %unsupported '']))
::
::  an answer goes on the path under the name of the bot that sent it,
::  which is then closed
::
++  test-models-response-given-under-sender-and-kicked
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-watch (req-path peer rid))
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-response [rid %ok 'not checked']))
  ;<  ~  bind:m  (ex-cards caz (ex-answer peer [rid %ok 'not checked']))
  ;<  b=bowl  bind:m  get-bowl
  %+  ex-equal  !>(~(val by sup.b))
  !>(*(list [ship path]))
::
::  only this ship or a trusted bot may answer
::
++  test-models-response-from-untrusted-ship-crashes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (ex-fail ((do-as ~zod) (do-response [rid %ok ''])))
  ;<  caz=(list card)  bind:m  (do-response [rid %ok ''])
  (ex-cards caz (ex-answer ~dev [rid %ok '']))
::
::  an answer over the message limit reaches the client as %invalid
::
++  test-models-oversized-response-is-invalid
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-response [rid %error %refused (bytes 1.025)]))
  ;<  ~  bind:m  (ex-cards caz (ex-answer peer [rid %error %invalid '']))
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Response Rejected']]))
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-response [rid-2 %ok (bytes 1.024)]))
  (ex-cards caz (ex-answer peer [rid-2 %ok (bytes 1.024)]))
::
::  an untrust lets go a client still waiting on that bot, and no other
::
++  test-models-untrust-kicks-open-requests
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (trust ~zod)
  ;<  *  bind:m  (do-watch (req-path peer rid))
  ;<  *  bind:m  (do-watch (req-path ~zod rid-2))
  ;<  caz=(list card)  bind:m  (untrust peer)
  ;<  ~  bind:m
    %+  ex-cards  caz
    %+  weld  (ex-other-leaves peer)
    ^-  (list $-(card tang))
    :~  (ex-card %give %kick ~[(req-path peer rid)] ~)
        (ex-entry-leave peer)
    ==
  ;<  b=bowl  bind:m  get-bowl
  %+  ex-equal  !>(~(val by sup.b))
  !>(~[[~dev (req-path ~zod rid-2)]])
::
::  a client's wait is local only, and a malformed path is refused
::
++  test-models-request-watch-is-local-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-watch (req-path peer rid))))
  ;<  ~  bind:m  (ex-fail (do-watch /v1/models/request/bus/(scot %uv rid)))
  ;<  caz=(list card)  bind:m  (do-watch (req-path peer rid))
  (ex-cards caz ~)
::
::  the relay, bot side
::
::  only the configured owner's command is taken; a crash nacks it
::
++  test-models-command-from-non-owner-crashes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-command rid ~2024.1.1 set-edit)))
  ;<  ~  bind:m  (configure peer)
  ;<  ~  bind:m  (ex-fail ((do-as ~zod) (do-command rid ~2024.1.1 set-edit)))
  (ex-fail (do-command rid ~2024.1.1 set-edit))
::
::  with no harness watching, the owner is told so at once
::
++  test-models-command-without-harness-answers-offline
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command rid ~2024.1.1 set-edit))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-reply peer [rid %error %harness-offline ''])])
  (ex-equal !>((got-logs caz)) !>(~[[%info 'Command Refused']]))
::
::  a command that took longer than 45 seconds to arrive is not handed on
::
++  test-models-old-command-answers-expired
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  *  bind:m  (do-watch harness-path)
  ;<  ~  bind:m  (advance-clock ~s46)
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command rid ~2024.1.1 set-edit))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-reply peer [rid %error %expired ''])])
  ;<  ~  bind:m  (advance-clock ~s1)
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command rid-2 (sub (add ~2024.1.1 ~s47) ~s45) set-edit))
  (ex-cards caz ~[(ex-dispatch [rid-2 peer set-edit])])
::
::  an edit over the limits is answered %invalid, not handed on
::
++  test-models-command-over-limits-answers-invalid
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  *  bind:m  (do-watch harness-path)
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command rid ~2024.1.1 [%clear (bytes 513)]))
  (ex-cards caz ~[(ex-reply peer [rid %error %invalid ''])])
::
::  a harness gets each command as it arrives, with the owner that sent it
::
++  test-models-harness-gets-dispatches-in-order
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  (do-watch harness-path)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command rid ~2024.1.1 set-edit))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-dispatch [rid peer set-edit])])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%dbug 'Command Dispatched']]))
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command rid-2 ~2024.1.1 clear-edit))
  (ex-cards caz ~[(ex-dispatch [rid-2 peer clear-edit])])
::
::  the harness's answer goes to the requester it names, also once the
::  owner has changed; a message over the limit crashes
::
++  test-models-finalize-pokes-requester
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  (do-finalize rid peer [%ok 'not checked'])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-reply peer [rid %ok 'not checked'])])
  ;<  ~  bind:m  (configure ~zod)
  ;<  caz=(list card)  bind:m
    (do-finalize rid-2 peer [%error %refused 'not your bot'])
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-reply peer [rid-2 %error %refused 'not your bot'])])
  ;<  ~  bind:m  (ex-fail (do-finalize rid peer [%ok (bytes 1.025)]))
  ;<  caz=(list card)  bind:m  (do-finalize rid peer [%ok (bytes 1.024)])
  (ex-cards caz ~[(ex-reply peer [rid %ok (bytes 1.024)])])
::
::  a ship that is its own bot
::
::  test-agent delivers no card, so each hop is played by hand as gall
::  would loop it back: the command and the answer both come from this
::  ship
::
++  test-models-self-owned-bot-goes-round
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m  (do-watch (req-path ~dev rid))
  ;<  caz=(list card)  bind:m  (do-edit rid ~dev set-edit)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-command ~dev rid ~2024.1.1 set-edit)])
  ;<  caz=(list card)  bind:m  (do-command rid ~2024.1.1 set-edit)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-dispatch [rid ~dev set-edit])])
  ;<  caz=(list card)  bind:m  (do-command-sign ~dev %poke-ack ~)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (do-finalize rid ~dev [%ok ''])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-reply ~dev [rid %ok ''])])
  ;<  caz=(list card)  bind:m  (do-response [rid %ok ''])
  (ex-cards caz (ex-answer ~dev [rid %ok '']))
--
