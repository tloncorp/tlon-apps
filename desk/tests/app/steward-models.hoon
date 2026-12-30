::  steward models: projection, feeds, owner-side mirror, migration, and
::  the relay of a model change to a bot and its answer back
::
/-  s=steward, sm=steward-models, sc=steward-commands, pr=steward-prompts
/-  au=steward-automation, l=steward-lens, g=steward-gateway, lg=logs
/+  *test-agent
/=  agent  /app/steward
/=  action-mark  /mar/steward/models/action-1
/=  command-mark  /mar/steward/models/command-1
/=  dispatch-mark  /mar/steward/models/dispatch-1
/=  response-mark  /mar/steward/models/response-1
/=  update-mark  /mar/steward/models/update-1
/=  catalog-mark  /mar/steward/models/catalog-1
/=  question-mark  /mar/steward/models/question-1
/=  reply-mark  /mar/steward/models/reply-1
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
  ==
::  the shape before the models module, as released, with the commands
::  slice as it was before .args
::
+$  state-7
  $:  %7
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=state:v1:g
      automation=state:v1:au
      prompts=state:v1:pr
      $=  commands
      $:  lists=(map ship (list [@t @t @t ?]))
          rewatch=(map ship [attempt=@ud wake=@da])
      ==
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
        automation.st  prompts.st  [(my ~[[~dev ~]]) ~]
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
      automation.old  prompts.old  commands.st  *state:v1:sm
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
::
::  the catalog
::
++  ask-providers  ^-  inquiry:v1:sm  [%providers 'dm/~zod']
++  ask-models  ^-  inquiry:v1:sm  [%models 'openrouter' 'dm/~zod']
++  claude-entry  ^-  entry:v1:sm  ['anthropic/claude' 'Claude' `['0.000003' '0.000015']]
++  offered  ^-  catalog:v1:sm  [%providers ['openrouter' 'anthropic' ~] &]
++  listed  ^-  catalog:v1:sm  [%models 'openrouter' ~[claude-entry ['x' '' ~]] | |]
++  unavailable  ^-  catalog:v1:sm  [%error %unavailable '']
++  invalid  ^-  catalog:v1:sm  [%error %invalid '']
++  catalog-harness-path  ^-  path  /v1/models/catalog/harness
++  inquiry-tail
  |=  =inquiry:v1:sm
  ^-  path
  ?-  -.inquiry
    %providers  /providers/(scot %t address.inquiry)
    %models     /models/(scot %t provider.inquiry)/(scot %t address.inquiry)
  ==
::  a client's read on the owner
::
++  read-path
  |=  [bot=ship id=request-id:v1:sm =inquiry:v1:sm]
  ^-  path
  (weld /v1/models/catalog/(scot %p bot)/(scot %uv id) (inquiry-tail inquiry))
::  the owner's wire for a read, with the token it minted for the watch
::
++  read-wire
  |=  [bot=ship id=request-id:v1:sm token=@ta =inquiry:v1:sm]
  ^-  wire
  (weld /models/inquiry/(scot %p bot)/(scot %uv id)/[token] (inquiry-tail inquiry))
::  the token in the one watch .caz opens on a bot
::
++  watch-token
  |=  caz=(list card)
  ^-  @ta
  =/  tokens=(list @ta)
    %+  murn  caz
    |=  =card
    ^-  (unit @ta)
    ?.  ?=([%pass [%models %inquiry @ @ @ *] %agent * %watch *] card)  ~
    `i.t.t.t.t.p.card
  ?>  ?=([@ ~] tokens)
  i.tokens
::  a client's read, giving the token of the watch it opened
::
++  do-read
  |=  [bot=ship id=request-id:v1:sm =inquiry:v1:sm]
  =/  m  (mare ,@ta)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (do-watch (read-path bot id inquiry))
  (pure:m (watch-token caz))
::  the owner's read on the bot. a bot-side test's watch .id carries the
::  token +tok, unless the test names another
::
++  tok
  |=  id=request-id:v1:sm
  ^-  @uv
  (mix 0vvvv id)
++  inquiry-path-at
  |=  [id=request-id:v1:sm token=@uv =inquiry:v1:sm]
  ^-  path
  (weld /v1/models/inquiry/(scot %uv id)/(scot %uv token) (inquiry-tail inquiry))
++  inquiry-path
  |=  [id=request-id:v1:sm =inquiry:v1:sm]
  (inquiry-path-at id (tok id) inquiry)
++  ex-read-watch
  |=  [bot=ship id=request-id:v1:sm token=@ta =inquiry:v1:sm]
  %^  ex-task  (read-wire bot id token inquiry)  [bot %steward]
  [%watch (weld /v1/models/inquiry/(scot %uv id)/[token] (inquiry-tail inquiry))]
++  ex-read-leave
  |=  [bot=ship id=request-id:v1:sm token=@ta =inquiry:v1:sm]
  (ex-task (read-wire bot id token inquiry) [bot %steward] %leave ~)
++  do-read-sign
  |=  [bot=ship id=request-id:v1:sm token=@ta =inquiry:v1:sm =sign:agent:gall]
  (do-agent (read-wire bot id token inquiry) [bot %steward] sign)
++  read-fact
  |=  [bot=ship id=request-id:v1:sm token=@ta =inquiry:v1:sm =catalog:v1:sm]
  (do-read-sign bot id token inquiry %fact %steward-models-catalog-1 !>(catalog))
::  an answer is given on .path, which is then closed
::
++  ex-catalog
  |=  [=path =catalog:v1:sm]
  ^-  (list $-(card tang))
  :~  (ex-fact ~[path] %steward-models-catalog-1 !>(catalog))
      (ex-card %give %kick ~[path] ~)
  ==
++  ex-question-at
  |=  =question:v1:sm
  (ex-fact ~[catalog-harness-path] %steward-models-question-1 !>(question))
++  ex-question
  |=  [id=request-id:v1:sm requester=ship =inquiry:v1:sm]
  (ex-question-at [id (tok id) requester inquiry])
++  ask-at
  |=  [id=request-id:v1:sm token=@uv =inquiry:v1:sm]
  ((do-as peer) (do-watch (inquiry-path-at id token inquiry)))
++  ask
  |=  [id=request-id:v1:sm =inquiry:v1:sm]
  (ask-at id (tok id) inquiry)
++  do-reply-at
  |=  [id=request-id:v1:sm token=@uv =catalog:v1:sm]
  (do-poke %steward-models-reply-1 !>(`reply:v1:sm`[id token catalog]))
++  do-reply
  |=  [id=request-id:v1:sm =catalog:v1:sm]
  (do-reply-at id (tok id) catalog)
::  a bot whose owner is +peer and whose harness reads the catalog feed
::
++  setup-catalog-bot
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  *  bind:m  (do-watch catalog-harness-path)
  (pure:m ~)
::  every answer over the limits, and the widest of each kind inside them
::
++  over-limits
  ^-  (list catalog:v1:sm)
  =/  e=entry:v1:sm  claude-entry
  =/  one
    |=  =entry:v1:sm
    ^-  catalog:v1:sm
    [%models 'openrouter' ~[entry] | |]
  :~  [%providers (reap 9 'openrouter') |]
      [%providers ~[''] |]
      [%providers ~[(bytes 65)] |]
      [%models '' ~ | |]
      [%models (bytes 65) ~ | |]
      [%models 'openrouter' (reap 1.025 e) | |]
      (one e(id ''))
      (one e(id (bytes 257)))
      (one e(id 'anthropic/claude sonnet'))
      (one e(id (rap 3 'a' 9 'b' ~)))
      (one e(id (rap 3 'a' 10 'b' ~)))
      (one e(id (rap 3 'a' 13 'b' ~)))
      (one e(name (bytes 129)))
      (one e(price `['' '0.000015']))
      (one e(price `['0.000003' (bytes 33)]))
      [%error %refused (bytes 1.025)]
  ==
++  at-limits
  ^-  (list catalog:v1:sm)
  :~  [%providers (reap 8 (bytes 64)) &]
      :*  %models  (bytes 64)
          (reap 1.024 [(bytes 256) (bytes 128) `[(bytes 32) (bytes 32)]])
          &  &
      ==
      [%models 'openrouter' ~[['m' '' ~]] | |]
      [%error %refused (bytes 1.024)]
  ==
::
::  the catalog, bot side
::
::  the watcher must be the configured owner, before anything else: a
::  ship that is not learns nothing and the harness is asked nothing
::
++  test-models-catalog-inquiry-from-non-owner-crashes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-watch catalog-harness-path)
  ;<  ~  bind:m  (ex-fail (ask rid ask-providers))
  ;<  ~  bind:m  (configure peer)
  ;<  ~  bind:m
    (ex-fail ((do-as ~zod) (do-watch (inquiry-path rid ask-providers))))
  ;<  ~  bind:m  (ex-fail (do-watch (inquiry-path rid ask-providers)))
  ;<  caz=(list card)  bind:m  (ask rid ask-providers)
  (ex-cards caz ~[(ex-question [rid peer ask-providers])])
::
::  with no harness on the feed, a ship that is not the owner is still
::  refused, not answered
::
++  test-models-catalog-non-owner-crashes-without-harness
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  ~  bind:m
    (ex-fail ((do-as ~zod) (do-watch (inquiry-path rid ask-providers))))
  ;<  caz=(list card)  bind:m  (ask rid ask-providers)
  (ex-cards caz (ex-catalog (inquiry-path rid ask-providers) unavailable))
::
::  the owner's read goes to the harness with the owner that asked
::
++  test-models-catalog-inquiry-asks-harness
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  caz=(list card)  bind:m  (ask rid ask-providers)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-question [rid peer ask-providers])])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%dbug 'Catalog Dispatched']]))
  ;<  caz=(list card)  bind:m  (ask rid-2 ask-models)
  (ex-cards caz ~[(ex-question [rid-2 peer ask-models])])
::
::  a read the bot cannot parse, or over the limits, is refused
::
++  test-models-catalog-inquiry-refuses-bad-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  ~  bind:m  (ex-fail (ask rid [%providers '']))
  ;<  ~  bind:m  (ex-fail (ask rid [%providers (bytes 513)]))
  ;<  ~  bind:m  (ex-fail (ask rid [%models '' 'dm/~zod']))
  ;<  ~  bind:m  (ex-fail (ask rid [%models (bytes 65) 'dm/~zod']))
  ;<  ~  bind:m
    %-  ex-fail  %-  (do-as peer)
    (do-watch (weld /v1/models/inquiry/(scot %uv rid) /providers/(scot %t 'dm/~zod')))
  =/  at=path  /v1/models/inquiry/(scot %uv rid)/(scot %uv (tok rid))
  ;<  ~  bind:m
    (ex-fail ((do-as peer) (do-watch (weld at /providers))))
  ;<  ~  bind:m
    (ex-fail ((do-as peer) (do-watch (weld at /other/(scot %t 'dm/~zod')))))
  ;<  ~  bind:m
    %-  ex-fail  %-  (do-as peer)
    (do-watch /v1/models/inquiry/one/(scot %uv (tok rid))/providers/(scot %t 'dm/~zod'))
  ;<  ~  bind:m
    %-  ex-fail  %-  (do-as peer)
    (do-watch /v1/models/inquiry/(scot %uv rid)/two/providers/(scot %t 'dm/~zod'))
  ;<  ~  bind:m
    (ex-fail ((do-as peer) (do-watch (weld at /providers/x))))
  ;<  ~  bind:m
    (ex-fail ((do-as peer) (do-watch (weld at /models/x/(scot %t 'dm/~zod')))))
  ;<  caz=(list card)  bind:m  (ask rid [%models (bytes 64) (bytes 512)])
  (ex-cards caz ~[(ex-question [rid peer [%models (bytes 64) (bytes 512)]])])
::
::  a read whose id is already open is refused, and the open read is
::  still answered and closed alone
::
++  test-models-catalog-inquiry-refuses-open-id
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  *  bind:m  (ask rid ask-providers)
  ;<  ~  bind:m  (ex-fail (ask rid ask-models))
  ;<  caz=(list card)  bind:m  (ask rid-2 ask-models)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-question [rid-2 peer ask-models])])
  ;<  caz=(list card)  bind:m  (do-reply rid offered)
  ;<  ~  bind:m  (ex-cards caz (ex-catalog (inquiry-path rid ask-providers) offered))
  ;<  b=bowl  bind:m  get-bowl
  %+  ex-equal  !>((sort ~(val by sup.b) aor))
  !>((sort ~[[~dev catalog-harness-path] [peer (inquiry-path rid-2 ask-models)]] aor))
::
::  a read whose token another open read holds is refused, and the open
::  read is still answered and closed alone
::
++  test-models-catalog-inquiry-refuses-open-token
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  *  bind:m  (ask-at rid 0v11 ask-providers)
  ;<  ~  bind:m  (ex-fail (ask-at rid-2 0v11 ask-models))
  ;<  caz=(list card)  bind:m  (do-reply-at rid 0v11 offered)
  ;<  ~  bind:m  (ex-cards caz (ex-catalog (inquiry-path-at rid 0v11 ask-providers) offered))
  ;<  b=bowl  bind:m  get-bowl
  (ex-equal !>(~(val by sup.b)) !>(~[[~dev catalog-harness-path]]))
::
::  a reply for a read given up goes nowhere, even when a newer read has
::  since opened under the same id: only the watch with the reply's
::  token is answered
::
++  test-models-catalog-late-reply-skips-newer-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  =/  zod=inquiry:v1:sm  [%models 'openrouter' 'dm/~zod']
  =/  bus=inquiry:v1:sm  [%models 'openrouter' 'dm/~bus']
  =/  stale=catalog:v1:sm  [%models 'openrouter' ~[claude-entry] | |]
  =/  fresh=catalog:v1:sm  [%models 'openrouter' ~[claude-entry] | &]
  ;<  *  bind:m  (ask-at 0v1 0v11 zod)
  ;<  *  bind:m  ((do-as peer) (do-leave (inquiry-path-at 0v1 0v11 zod)))
  ;<  caz=(list card)  bind:m  (ask-at 0v1 0v12 bus)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-question-at [0v1 0v12 peer bus])])
  ;<  caz=(list card)  bind:m  (do-reply-at 0v1 0v11 stale)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(*(list [volume:v1:lg @t])))
  ;<  caz=(list card)  bind:m  (do-reply-at 0v1 0v12 fresh)
  ;<  ~  bind:m  (ex-cards caz (ex-catalog (inquiry-path-at 0v1 0v12 bus) fresh))
  ;<  b=bowl  bind:m  get-bowl
  (ex-equal !>(~(val by sup.b)) !>(~[[~dev catalog-harness-path]]))
::
::  a reply with the read's id but another token emits nothing, and the
::  read is still answered by its own
::
++  test-models-catalog-reply-with-wrong-token-is-dropped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  *  bind:m  (ask rid ask-providers)
  ;<  caz=(list card)  bind:m  (do-reply-at rid 0v99 offered)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(*(list [volume:v1:lg @t])))
  ;<  caz=(list card)  bind:m  (do-reply rid offered)
  (ex-cards caz (ex-catalog (inquiry-path rid ask-providers) offered))
::
::  with no harness on the feed the read is answered %unavailable at once
::  and closed
::
++  test-models-catalog-inquiry-without-harness-is-unavailable
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  (ask rid ask-providers)
  ;<  ~  bind:m
    (ex-cards caz (ex-catalog (inquiry-path rid ask-providers) unavailable))
  (ex-equal !>((got-logs caz)) !>(~[[%info 'Catalog Unavailable']]))
::
::  the harness feed is local only
::
++  test-models-catalog-harness-feed-is-local-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-watch catalog-harness-path)))
  ;<  caz=(list card)  bind:m  (do-watch catalog-harness-path)
  (ex-cards caz ~)
::
::  16 reads may be open at once; the next is refused until one closes
::
++  test-models-catalog-inquiries-are-capped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  =/  ids=(list request-id:v1:sm)  (turn (gulf 1 16) |=(i=@ `@uv`i))
  |-  ^-  form:m
  ?^  ids
    ;<  *  bind:m  (ask i.ids ask-providers)
    $(ids t.ids)
  ;<  ~  bind:m  (ex-fail (ask 0vh ask-providers))
  ;<  *  bind:m  ((do-as peer) (do-leave (inquiry-path 0v1 ask-providers)))
  ;<  caz=(list card)  bind:m  (ask 0vh ask-providers)
  (ex-cards caz ~[(ex-question [0vh peer ask-providers])])
::
::  the harness's answer is given on that read's path alone, which is
::  then closed
::
++  test-models-catalog-reply-answers-and-closes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  *  bind:m  (ask rid ask-providers)
  ;<  *  bind:m  (ask rid-2 ask-models)
  ;<  caz=(list card)  bind:m  (do-reply rid offered)
  ;<  ~  bind:m  (ex-cards caz (ex-catalog (inquiry-path rid ask-providers) offered))
  ;<  b=bowl  bind:m  get-bowl
  ;<  ~  bind:m
    %+  ex-equal  !>((sort ~(val by sup.b) aor))
    !>((sort ~[[~dev catalog-harness-path] [peer (inquiry-path rid-2 ask-models)]] aor))
  ;<  caz=(list card)  bind:m  (do-reply rid-2 listed)
  (ex-cards caz (ex-catalog (inquiry-path rid-2 ask-models) listed))
::
::  a reply for a read the owner gave up, or never made, is dropped
::
++  test-models-catalog-late-reply-is-dropped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  *  bind:m  (ask rid ask-providers)
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-leave (inquiry-path rid ask-providers)))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (do-reply rid offered)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (do-reply rid-2 offered)
  (ex-cards caz ~)
::
::  a reply is local only
::
++  test-models-catalog-reply-is-local-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  *  bind:m  (ask rid ask-providers)
  (ex-fail ((do-as peer) (do-reply rid offered)))
::
::  a reply over the limits reaches the owner as %invalid; one at every
::  limit is given as it is
::
++  test-models-catalog-reply-enforces-limits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  =/  bad  over-limits
  =/  good  at-limits
  =/  id=@uv  0v1
  |-  ^-  form:m
  ?^  bad
    ;<  *  bind:m  (ask id ask-providers)
    ;<  caz=(list card)  bind:m  (do-reply id i.bad)
    ;<  ~  bind:m  (ex-cards caz (ex-catalog (inquiry-path id ask-providers) invalid))
    ;<  ~  bind:m
      (ex-equal !>((got-logs caz)) !>(~[[%warn 'Catalog Reply Rejected']]))
    $(bad t.bad, id +(id))
  ?^  good
    ;<  *  bind:m  (ask id ask-providers)
    ;<  caz=(list card)  bind:m  (do-reply id i.good)
    ;<  ~  bind:m  (ex-cards caz (ex-catalog (inquiry-path id ask-providers) i.good))
    $(good t.good, id +(id))
  (pure:m ~)
::
::  a new owner closes every read still open, alongside the old owner's
::  other feeds
::
++  test-models-catalog-owner-change-kicks-inquiries
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-catalog-bot
  ;<  *  bind:m  (ask rid ask-providers)
  ;<  *  bind:m  (ask rid-2 ask-models)
  ;<  pre=bowl  bind:m  get-bowl
  =/  open=(list path)
    %+  murn  ~(val by sup.pre)
    |=  [ship p=path]
    ?.(?=([%v1 %models %inquiry *] p) ~ `p)
  ;<  ~  bind:m
    %+  ex-equal  !>((silt open))
    !>((silt ~[(inquiry-path rid ask-providers) (inquiry-path rid-2 ask-models)]))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure ~zod]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-card %give %kick open ~)
        (ex-card %give %kick ~[/v1/automation/tasks] `peer)
        (ex-card %give %kick ~[/v1/prompts/files] `peer)
        (ex-card %give %kick ~[/v1/commands] `peer)
        (ex-card %give %kick ~[models-path] `peer)
    ==
  ;<  b=bowl  bind:m  get-bowl
  (ex-equal !>(~(val by sup.b)) !>(~[[~dev catalog-harness-path]]))
::
::  the catalog, owner side
::
::  a client's read becomes one watch on the bot, on a wire naming the
::  bot, the id, a token minted for the watch and the read; a ship that
::  is its own bot watches itself
::
++  test-models-catalog-read-watches-bot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(eny 0v1.23456)))
  ;<  caz=(list card)  bind:m  (do-watch (read-path peer rid ask-providers))
  =/  one  (watch-token caz)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-read-watch peer rid one ask-providers)])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%dbug 'Catalog Read Relayed']]))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(eny 0v7.89abc)))
  ;<  caz=(list card)  bind:m  (do-watch (read-path peer rid-2 ask-models))
  =/  two  (watch-token caz)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-read-watch peer rid-2 two ask-models)])
  ;<  ~  bind:m  (ex-equal !>(=(one two)) !>(|))
  ;<  caz=(list card)  bind:m  (do-watch (read-path ~dev rid ask-providers))
  (ex-cards caz ~[(ex-read-watch ~dev rid (watch-token caz) ask-providers)])
::
::  a read is local only, for a bot this ship manages, and within the
::  limits
::
++  test-models-catalog-read-refuses
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-watch (read-path peer rid ask-providers))))
  ;<  ~  bind:m  (ex-fail (do-watch (read-path ~zod rid ask-providers)))
  ;<  ~  bind:m  (ex-fail (do-watch (read-path peer rid [%providers (bytes 513)])))
  ;<  ~  bind:m  (ex-fail (do-watch (read-path peer rid [%models (bytes 65) 'dm/~zod'])))
  ;<  ~  bind:m
    (ex-fail (do-watch /v1/models/catalog/bus/(scot %uv rid)/providers/(scot %t 'dm/~zod')))
  ;<  ~  bind:m
    (ex-fail (do-watch /v1/models/catalog/(scot %p peer)/one/providers/(scot %t 'dm/~zod')))
  ;<  ~  bind:m
    (ex-fail (do-watch /v1/models/catalog/(scot %p peer)/(scot %uv rid)/providers/x))
  ;<  caz=(list card)  bind:m  (do-watch (read-path peer rid ask-providers))
  (ex-cards caz ~[(ex-read-watch peer rid (watch-token caz) ask-providers)])
::
::  one reader is one watch: a second reader on a read path is refused
::
++  test-models-catalog-read-refuses-second-reader
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(sup (~(put by sup.b) ~[/other/reader] [~dev (read-path peer rid ask-providers)]))
  ;<  ~  bind:m  (ex-fail (do-watch (read-path peer rid ask-providers)))
  ;<  caz=(list card)  bind:m  (do-watch (read-path peer rid-2 ask-providers))
  (ex-cards caz ~[(ex-read-watch peer rid-2 (watch-token caz) ask-providers)])
::
::  the answer is given and the read closed, and the watch on the bot
::  left, all in one event
::
++  test-models-catalog-answer-closes-read-and-leaves
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  t=@ta  bind:m  (do-read peer rid ask-models)
  ;<  caz=(list card)  bind:m  (do-read-sign peer rid t ask-models %watch-ack ~)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (read-fact peer rid t ask-models listed)
  ;<  ~  bind:m
    %+  ex-cards  caz
    %+  weld  (ex-catalog (read-path peer rid ask-models) listed)
    ^-  (list $-(card tang))
    ~[(ex-read-leave peer rid t ask-models)]
  ;<  b=bowl  bind:m  get-bowl
  ;<  ~  bind:m  (ex-equal !>(~(val by sup.b)) !>(*(list [ship path])))
  (ex-equal !>((~(has by wex.b) [(read-wire peer rid t ask-models) peer %steward])) !>(|))
::
::  a refused watch, and a kick before any answer, are %unavailable at
::  once
::
++  test-models-catalog-refused-or-kicked-read-is-unavailable
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  t=@ta  bind:m  (do-read peer rid ask-providers)
  ;<  caz=(list card)  bind:m
    (do-read-sign peer rid t ask-providers %watch-ack `~[leaf+"bad-watch-path"])
  ;<  ~  bind:m
    (ex-cards caz (ex-catalog (read-path peer rid ask-providers) unavailable))
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%info 'Catalog Watch Nacked']]))
  ;<  t=@ta  bind:m  (do-read peer rid-2 ask-providers)
  ;<  *  bind:m  (do-read-sign peer rid-2 t ask-providers %watch-ack ~)
  ;<  caz=(list card)  bind:m  (do-read-sign peer rid-2 t ask-providers %kick ~)
  ;<  ~  bind:m
    (ex-cards caz (ex-catalog (read-path peer rid-2 ask-providers) unavailable))
  (ex-equal !>((got-logs caz)) !>(~[[%info 'Catalog Read Kicked']]))
::
::  a reader that leaves first leaves the watch on the bot
::
++  test-models-catalog-reader-leaving-leaves-bot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  t=@ta  bind:m  (do-read peer rid ask-providers)
  ;<  t-2=@ta  bind:m  (do-read peer rid-2 ask-providers)
  ;<  caz=(list card)  bind:m  (do-leave (read-path peer rid ask-providers))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-read-leave peer rid t ask-providers)])
  ;<  b=bowl  bind:m  get-bowl
  ;<  ~  bind:m
    %+  ex-equal
      !>((~(has by wex.b) [(read-wire peer rid t ask-providers) peer %steward]))
    !>(|)
  %+  ex-equal
    !>((~(has by wex.b) [(read-wire peer rid-2 t-2 ask-providers) peer %steward]))
  !>(&)
::
::  an answer over the limits reaches the client as %invalid; one at
::  every limit is given as it is
::
++  test-models-catalog-read-enforces-limits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  bad  over-limits
  =/  good  at-limits
  =/  id=@uv  0v1
  |-  ^-  form:m
  ?^  bad
    ;<  t=@ta  bind:m  (do-read peer id ask-providers)
    ;<  caz=(list card)  bind:m  (read-fact peer id t ask-providers i.bad)
    ;<  ~  bind:m
      %+  ex-cards  caz
      %+  weld  (ex-catalog (read-path peer id ask-providers) invalid)
      ^-  (list $-(card tang))
      ~[(ex-read-leave peer id t ask-providers)]
    ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Catalog Rejected']]))
    $(bad t.bad, id +(id))
  ?^  good
    ;<  t=@ta  bind:m  (do-read peer id ask-providers)
    ;<  caz=(list card)  bind:m  (read-fact peer id t ask-providers i.good)
    ;<  ~  bind:m
      %+  ex-cards  caz
      %+  weld  (ex-catalog (read-path peer id ask-providers) i.good)
      ^-  (list $-(card tang))
      ~[(ex-read-leave peer id t ask-providers)]
    $(good t.good, id +(id))
  (pure:m ~)
::
::  an untrust answers that bot's open reads %unavailable and leaves
::  their watches, and no other bot's
::
++  test-models-catalog-untrust-closes-reads
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (trust ~zod)
  ;<  t=@ta  bind:m  (do-read peer rid ask-providers)
  ;<  t-2=@ta  bind:m  (do-read ~zod rid-2 ask-providers)
  ;<  caz=(list card)  bind:m  (untrust peer)
  ;<  ~  bind:m
    %+  ex-cards  caz
    ;:  weld
      (ex-other-leaves peer)
      (ex-catalog (read-path peer rid ask-providers) unavailable)
      ^-  (list $-(card tang))
      :~  (ex-read-leave peer rid t ask-providers)
          (ex-entry-leave peer)
      ==
    ==
  ;<  b=bowl  bind:m  get-bowl
  ;<  ~  bind:m
    (ex-equal !>(~(val by sup.b)) !>(~[[~dev (read-path ~zod rid-2 ask-providers)]]))
  %+  ex-equal
    !>((~(has by wex.b) [(read-wire ~zod rid-2 t-2 ask-providers) ~zod %steward]))
  !>(&)
::
::  the catalog's JSON and marks
::
++  test-models-catalog-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal
      !>(json:grow:~(. catalog-mark `catalog:v1:sm`[%providers ~['openrouter'] &]))
    !>  %-  need  %-  de:json:html
    '{"providers": {"providers": ["openrouter"], "zdr": true}}'
  ;<  ~  bind:m
    %+  ex-equal
      !>(json:grow:~(. catalog-mark listed))
    !>  %-  need  %-  de:json:html
    '''
    {
      "models": {
        "provider": "openrouter",
        "models": [
          {
            "id": "anthropic/claude",
            "name": "Claude",
            "price": { "prompt": "0.000003", "completion": "0.000015" }
          },
          { "id": "x", "name": "", "price": null }
        ],
        "partial": false,
        "zdr": false
      }
    }
    '''
  %+  ex-equal
    !>(json:grow:~(. catalog-mark `catalog:v1:sm`[%error %refused 'no key']))
  !>((need (de:json:html '{"error": {"type": "refused", "message": "no key"}}')))
::
++  test-models-catalog-marks-clam
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal  !>((noun:grab:catalog-mark offered))
    !>(offered)
  ;<  ~  bind:m
    %+  ex-equal  !>((noun:grab:question-mark [rid 0v2 peer ask-models]))
    !>(`question:v1:sm`[rid 0v2 peer ask-models])
  %+  ex-equal  !>((noun:grab:reply-mark [rid 0v2 unavailable]))
  !>(`reply:v1:sm`[rid 0v2 unavailable])
--
