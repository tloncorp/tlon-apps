::  steward commands: projection, feed, owner-side mirror and migration
::
/-  s=steward, sc=steward-commands, pr=steward-prompts, au=steward-automation
/-  sm=steward-models
/-  l=steward-lens, g=steward-gateway, lg=logs
/+  *test-agent
/=  agent  /app/steward
/=  action-mark  /mar/steward/commands/action-1
/=  update-mark  /mar/steward/commands/update-1
/=  commands-mark  /mar/steward/commands-1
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
::  the shape before commands carried their arguments
::
+$  state-8
  $:  %8
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=state:v1:g
      automation=state:v1:au
      prompts=state:v1:pr
      $=  commands
      $:  lists=(map ship (list [name=@t description=@t hint=@t owner-only=?]))
          rewatch=(map ship [attempt=@ud wake=@da])
      ==
      models=state:v1:sm
  ==
::  the shape before the commands module, as released
::
+$  state-6
  $:  %6
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=state:v1:g
      automation=state:v1:au
      prompts=state:v1:pr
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
::  an owner that already watches +peer's list
::
++  setup-owner
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (trust peer)
  (pure:m ~)
++  got-state
  =/  m  (mare ,state-9)
  ^-  form:m
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  (pure:m !<(state-9 !<(vase q.res)))
++  got-lists
  =/  m  (mare ,(map ship commands:v1:sc))
  ^-  form:m
  ;<  st=state-9  bind:m  got-state
  (pure:m lists.commands.st)
++  advance-clock
  |=  by=@dr
  (jab-bowl |=(b=bowl b(now (add now.b by))))
::
++  model  ^-  command:v1:sc
  :*  'model'  'Show or change model and provider'
      'model-id | provider/model-id'  |
      (need (de:json:html '[{"type":"word","help":"model","optional":true}]'))
      5
  ==
++  allow  ^-  command:v1:sc
  :*  'allow'  'Approve a request'  '<id>'  &
      (need (de:json:html '[{"type":"word","help":"id","optional":false}]'))
      0
  ==
++  help  ^-  command:v1:sc
  ['help' 'Show the commands' '' | [%a ~] 0]
++  listed  ^-  commands:v1:sc  ~[model allow]
::
++  project
  |=  =commands:v1:sc
  (do-poke %steward-commands-action-1 !>(`action:v1:sc`[%project commands]))
++  commands-path  ^-  path  /v1/commands
++  lists-path  ^-  path  /v1/commands/lists
++  list-wire
  |=  bot=ship
  ^-  wire
  /commands/list/(scot %p bot)
::  this ship's own list changing goes out on both paths, a mirrored one
::  only on the local path
::
++  ex-update
  |=  =update:v1:sc
  (ex-fact ~[commands-path lists-path] %steward-commands-update-1 !>(update))
++  ex-local
  |=  =update:v1:sc
  (ex-fact ~[lists-path] %steward-commands-update-1 !>(update))
++  ex-initial
  |=  =update:v1:sc
  (ex-fact ~ %steward-commands-update-1 !>(update))
++  ex-list-watch
  |=  bot=ship
  (ex-task (list-wire bot) [bot %steward] %watch commands-path)
++  ex-list-leave
  |=  bot=ship
  (ex-task (list-wire bot) [bot %steward] %leave ~)
++  ex-rewatch-timer
  |=  [bot=ship at=@da]
  (ex-card %pass /commands/rewatch/(scot %p bot)/(scot %da at) %arvo %b %wait at)
::  the models mirror follows every trust change too
::
++  ex-models-watch
  (ex-task /models/entry/(scot %p peer) [peer %steward] %watch /v1/models)
++  ex-models-leave
  (ex-task /models/entry/(scot %p peer) [peer %steward] %leave ~)
++  ex-eyre-connect
  (ex-card %pass /eyre/steward %arvo %e %connect [~ /steward] %steward)
++  do-bot-sign
  |=  [bot=ship =sign:agent:gall]
  (do-agent (list-wire bot) [bot %steward] sign)
++  bot-update
  |=  =update:v1:sc
  (do-bot-sign peer %fact %steward-commands-update-1 !>(update))
++  do-rewatch-wake-at
  |=  [bot=ship at=@da]
  (do-arvo /commands/rewatch/(scot %p bot)/(scot %da at) [%behn %wake ~])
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
::  a new list is stored under our ship and given once; the same list
::  again is silent
::
++  test-commands-project-stores-and-gives-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (project listed)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-update [%set ~dev listed])])
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  ;<  ~  bind:m  (ex-equal !>(lists) !>((my ~[[~dev listed]])))
  ;<  caz=(list card)  bind:m  (project listed)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (project ~[help])
  (ex-cards caz ~[(ex-update [%set ~dev ~[help]])])
::
::  an empty list is a statement, not an absence: the first one is stored
::  and given
::
++  test-commands-project-empty-list-is-present
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (project ~)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-update [%set ~dev ~])])
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  (ex-equal !>((~(get by lists) ~dev)) !>(`*commands:v1:sc))
::
++  test-commands-project-rejects-foreign-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  ~  bind:m  (ex-fail ((do-as peer) (project listed)))
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  (ex-equal !>(lists) !>(*(map ship commands:v1:sc)))
::
::  each limit refuses the whole list and keeps the stored one; a list at
::  every limit is taken
::
++  test-commands-project-enforces-limits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (project listed)
  =/  h=command:v1:sc  help
  =/  invalid=(list commands:v1:sc)
    :~  ~[h(name '')]
        ~[h(name (bytes 33))]
        ~[h(name 'Help')]
        ~[h(name '1help')]
        ~[h(name '-help')]
        ~[h(name 'he_lp')]
        ~[h(name '/help')]
        ~[h(description '')]
        ~[h(description (bytes 257))]
        ~[h(hint (bytes 257))]
        ~[h(args s+(bytes 8.192))]
        ~[h h]
        (turn (gulf 1 65) |=(i=@ud h(name (crip "c{(a-co:co i)}"))))
    ==
  |-  ^-  form:m
  ?^  invalid
    ;<  ~  bind:m  (ex-fail (project i.invalid))
    $(invalid t.invalid)
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  ;<  ~  bind:m  (ex-equal !>(lists) !>((my ~[[~dev listed]])))
  =/  widest=commands:v1:sc
    :-  %=  h
          name  (bytes 32)
          description  (bytes 256)
          hint  (bytes 256)
          args  s+(bytes 8.180)
        ==
    (turn (gulf 1 63) |=(i=@ud h(name (crip "c-{(a-co:co i)}"))))
  ;<  caz=(list card)  bind:m  (project widest)
  (ex-cards caz ~[(ex-update [%set ~dev widest])])
::
::  a watcher gets this ship's list, or %gone without one, so an owner
::  drops what it kept for a bot that has since been wiped
::
++  test-commands-watch-without-list-gives-gone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-watch commands-path))
  (ex-cards caz ~[(ex-initial [%gone ~dev])])
::
++  test-commands-watch-with-list-gives-set
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  *  bind:m  (project listed)
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-watch commands-path))
  (ex-cards caz ~[(ex-initial [%set ~dev listed])])
::
::  the feed carries only this ship's own list, never a mirrored one
::
++  test-commands-watch-gives-only-own-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer listed])
  ;<  caz=(list card)  bind:m  (do-watch commands-path)
  (ex-cards caz ~[(ex-initial [%gone ~dev])])
::
++  test-commands-watch-admits-our-and-owner-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  *  bind:m  (do-watch commands-path)
  ;<  *  bind:m  ((do-as peer) (do-watch commands-path))
  (ex-fail ((do-as ~zod) (do-watch commands-path)))
::
::  the lists path admits only the local ship, the owner included, and
::  gives nothing on subscribe
::
++  test-commands-lists-watch-is-local-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure peer)
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-watch lists-path)))
  ;<  caz=(list card)  bind:m  (do-watch lists-path)
  (ex-cards caz ~)
::
::  a replaced owner is kicked from the feed, with the other two
::
++  test-commands-owner-change-kicks-old-owner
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
      (ex-card %give %kick ~[commands-path] `peer)
      (ex-card %give %kick ~[/v1/models] `peer)
  ==
::
::  trusting a bot watches its list; trusting our own ship watches nothing
::
++  test-commands-trust-watches-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (trust peer)
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-task /automation/tasks/(scot %p peer) [peer %steward] %watch /v1/automation/tasks)
        (ex-task /prompts/files/(scot %p peer) [peer %steward] %watch /v1/prompts/files)
        (ex-list-watch peer)
        ex-models-watch
    ==
  ;<  caz=(list card)  bind:m  (trust peer)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (trust ~dev)
  (ex-cards caz ~)
::
++  test-commands-mirror-applies-bot-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (bot-update [%set peer listed])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-local [%set peer listed])])
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  ;<  ~  bind:m  (ex-equal !>(lists) !>((my ~[[peer listed]])))
  ;<  caz=(list card)  bind:m  (bot-update [%set peer ~])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-local [%set peer ~])])
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  (ex-equal !>(lists) !>((my ~[[peer ~]])))
::
::  a re-watch replays the list already held, which gives nothing
::
++  test-commands-mirror-same-list-is-silent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer listed])
  ;<  caz=(list card)  bind:m  (bot-update [%set peer listed])
  (ex-cards caz ~)
::
++  test-commands-mirror-gone-deletes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer listed])
  ;<  caz=(list card)  bind:m  (bot-update [%gone peer])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-local [%gone peer])])
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  ;<  ~  bind:m  (ex-equal !>(lists) !>(*(map ship commands:v1:sc)))
  ;<  caz=(list card)  bind:m  (bot-update [%gone peer])
  (ex-cards caz ~)
::
::  a bot speaks only for itself: an update naming another ship is
::  dropped with a log line
::
++  test-commands-mirror-ignores-other-ship
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer listed])
  ;<  caz=(list card)  bind:m  (bot-update [%set ~zod ~[help]])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Mirror Fact Rejected']]))
  ;<  caz=(list card)  bind:m  (bot-update [%gone ~zod])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Mirror Fact Rejected']]))
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  (ex-equal !>(lists) !>((my ~[[peer listed]])))
::
::  a list this ship's limits refuse is dropped and logged, never a crash:
::  a crash would replay the fact on the re-watch
::
++  test-commands-mirror-drops-invalid-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer listed])
  ;<  caz=(list card)  bind:m  (bot-update [%set peer ~[['Bad Name' 'x' '' | [%a ~] 0]]])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Mirror Fact Rejected']]))
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  (ex-equal !>(lists) !>((my ~[[peer listed]])))
::
++  test-commands-untrust-drops-entry-retry-and-watch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (bot-update [%set peer listed])
  ;<  *  bind:m  (do-bot-sign peer [%watch-ack `~[leaf+"denied"]])
  ;<  caz=(list card)  bind:m  (untrust peer)
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-task /automation/tasks/(scot %p peer) [peer %steward] %leave ~)
        (ex-task /prompts/files/(scot %p peer) [peer %steward] %leave ~)
        (ex-list-leave peer)
        (ex-local [%gone peer])
        ex-models-leave
    ==
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>(commands.st) !>(*state:v1:sc))
::
::  a bot that never sent a list leaves no entry to report gone
::
++  test-commands-untrust-without-list-gives-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (untrust peer)
  %+  ex-cards  caz
  :~  (ex-task /automation/tasks/(scot %p peer) [peer %steward] %leave ~)
      (ex-task /prompts/files/(scot %p peer) [peer %steward] %leave ~)
      (ex-list-leave peer)
      ex-models-leave
  ==
::
::  a kick arms the backoff, and its wake watches again
::
++  test-commands-kick-rewatches-after-backoff
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (do-bot-sign peer %kick ~)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-rewatch-timer peer (add ~2024.1.1 ~m1))])
  ;<  ~  bind:m  (advance-clock ~m1)
  ;<  caz=(list card)  bind:m  (do-rewatch-wake-at peer (add ~2024.1.1 ~m1))
  (ex-cards caz ~[(ex-list-watch peer)])
::
::  an untrust before the wake cancels the retry
::
++  test-commands-kick-retry-dropped-on-untrust
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-bot-sign peer %kick ~)
  ;<  *  bind:m  (untrust peer)
  ;<  ~  bind:m  (advance-clock ~m1)
  ;<  caz=(list card)  bind:m  (do-rewatch-wake-at peer (add ~2024.1.1 ~m1))
  (ex-cards caz ~)
::
::  a nack arms one retry on a backoff, and the retry watches again; a
::  positive ack clears it
::
++  test-commands-nack-arms-retry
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
  ;<  ~  bind:m  (ex-cards caz ~[(ex-list-watch peer)])
  ;<  caz=(list card)  bind:m  (do-bot-sign peer nack)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-rewatch-timer peer (add ~2024.1.1 ~m3))])
  ;<  ~  bind:m  (advance-clock ~m2)
  ;<  *  bind:m  (do-rewatch-wake-at peer (add ~2024.1.1 ~m3))
  ;<  *  bind:m  (do-bot-sign peer [%watch-ack ~])
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>(rewatch.commands.st) !>(*(map ship [attempt=@ud wake=@da])))
::
::  a %trust-bot re-poked during the backoff watches again, and that
::  watch's nack arms the next retry; the first wake is then stale
::
++  test-commands-stale-rewatch-wake-is-ignored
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
::  a load leaves a retry still ahead to its timer
::
++  test-commands-reload-leaves-pending-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-bot-sign peer [%watch-ack `~[leaf+"bad-watch-path"]])
  ;<  caz=(list card)  bind:m  (do-load agent ~)
  ;<  ~  bind:m  (ex-cards caz ~[ex-eyre-connect])
  ;<  ~  bind:m  (advance-clock ~m2)
  ;<  caz=(list card)  bind:m  (do-load agent ~)
  (ex-cards caz ~[ex-eyre-connect (ex-list-watch peer)])
::
::  a %6 state loads as %9 with every other slice as it was, and the bots
::  it already trusted get their watch. our own ship gets none
::
++  test-commands-migrate-state-6-watches-trusted-bots
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  st=state-9  bind:m  got-state
  =/  old=state-6
    [%6 `peer (sy ~[peer ~dev]) lens.st gateway.st automation.st prompts.st]
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  ex-eyre-connect
        (ex-task /automation/tasks/(scot %p peer) [peer %steward] %watch /v1/automation/tasks)
        (ex-task /prompts/files/(scot %p peer) [peer %steward] %watch /v1/prompts/files)
        (ex-list-watch peer)
        ex-models-watch
    ==
  ;<  after=state-9  bind:m  got-state
  %+  ex-equal  !>(after)
  !>  ^-  state-9
  [%9 owner.old bots.old lens.old gateway.old automation.old prompts.old *state:v1:sc *state:v1:sm]
::
::  a %8 state loads as %9 with every list and retry kept, each command
::  given an empty .args, and every other slice as it was
::
++  test-commands-migrate-state-8-keeps-lists
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  st=state-9  bind:m  got-state
  =/  retry  (my ~[[peer [2 ~2024.1.2]]])
  =/  old=state-8
    :*  %8  owner.st  bots.st  lens.st  gateway.st  automation.st
        prompts.st
        :_  retry
        %-  my
        :~  [~dev ~[['help' 'Show the commands' '' |]]]
            [peer ~[['allow' 'Approve a request' '<id>' &]]]
            [~zod ~]
        ==
        models.st
    ==
  ;<  *  bind:m  (do-load agent `!>(old))
  ;<  after=state-9  bind:m  got-state
  %+  ex-equal  !>(after)
  !>  ^-  state-9
  :*  %9  owner.st  bots.st  lens.st  gateway.st  automation.st
      prompts.st
      :_  retry
      %-  my
      :~  [~dev ~[['help' 'Show the commands' '' | [%a ~] 0]]]
          [peer ~[['allow' 'Approve a request' '<id>' & [%a ~] 0]]]
          [~zod ~]
      ==
      models.st
  ==
::
::  .args is carried unread: whatever a bot declares reaches the scry
::  json and the feed as it was given
::
++  test-commands-args-reach-scry-and-feed-unchanged
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  args=json
    %-  need  %-  de:json:html
    '[{"type":{"fork":[{"tell":"on"},{"cmd":[{"name":"x","description":"y","args":[]}]}]},"help":"h","optional":true},{"future":1}]'
  =/  h=command:v1:sc  help
  =/  cmd=command:v1:sc  h(args args)
  ;<  caz=(list card)  bind:m  (project ~[cmd])
  ;<  ~  bind:m  (ex-cards caz ~[(ex-update [%set ~dev ~[cmd]])])
  =/  encoded=json
    %-  pairs:enjs:format
    :~  ['name' s+'help']
        ['description' s+'Show the commands']
        ['ownerOnly' b+|]
        ['args' args]
        ['weight' (numb:enjs:format 0)]
    ==
  ;<  ~  bind:m
    %+  ex-equal
      !>(json:grow:~(. update-mark `update:v1:sc`[%set ~dev ~[cmd]]))
    !>  %+  frond:enjs:format  'set'
        (pairs:enjs:format ~[['ship' s+'~dev'] ['commands' a+~[encoded]]])
  ;<  res=cage  bind:m  (got-peek /x/v1/commands)
  =/  lists  !<((map ship commands:v1:sc) q.res)
  %+  ex-equal  !>(json:grow:~(. commands-mark lists))
  !>((pairs:enjs:format ~[['~dev' a+~[encoded]]]))
::
::  a command whose .args jams to more than the bound is refused on
::  %project, and drops a mirrored list with a log line
::
++  test-commands-args-over-bound-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  h=command:v1:sc  help
  =/  big=command:v1:sc  h(args s+(bytes 8.192))
  ;<  ~  bind:m  (ex-fail (project ~[big]))
  ;<  *  bind:m  (bot-update [%set peer listed])
  ;<  caz=(list card)  bind:m  (bot-update [%set peer ~[big]])
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Mirror Fact Rejected']]))
  ;<  lists=(map ship commands:v1:sc)  bind:m  got-lists
  (ex-equal !>(lists) !>((my ~[[peer listed]])))
::
::  the scry serves every list under its own mark; its json is keyed by
::  ship, keeps each list's order and leaves an empty hint out
::
++  test-commands-scry-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (project ~[help model])
  ;<  *  bind:m  (bot-update [%set peer ~[allow]])
  ;<  res=cage  bind:m  (got-peek /x/v1/commands)
  ;<  ~  bind:m  (ex-equal !>(p.res) !>(%steward-commands-1))
  =/  lists  !<((map ship commands:v1:sc) q.res)
  ;<  ~  bind:m
    (ex-equal !>(lists) !>((my ~[[~dev ~[help model]] [peer ~[allow]]])))
  %+  ex-equal
    !>(json:grow:~(. commands-mark lists))
  !>  %-  need  %-  de:json:html
  '''
  {
    "~dev": [
      { "name": "help", "description": "Show the commands", "ownerOnly": false, "args": [], "weight": 0 },
      {
        "name": "model",
        "description": "Show or change model and provider",
        "hint": "model-id | provider/model-id",
        "ownerOnly": false,
        "args": [{ "type": "word", "help": "model", "optional": true }],
        "weight": 5
      }
    ],
    "~bus": [
      {
        "name": "allow",
        "description": "Approve a request",
        "hint": "<id>",
        "ownerOnly": true,
        "args": [{ "type": "word", "help": "id", "optional": false }],
        "weight": 0
      }
    ]
  }
  '''
::
++  test-commands-scry-empty
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  res=cage  bind:m  (got-peek /x/v1/commands)
  =/  lists  !<((map ship commands:v1:sc) q.res)
  ;<  ~  bind:m  (ex-equal !>(lists) !>(*(map ship commands:v1:sc)))
  (ex-equal !>(json:grow:~(. commands-mark lists)) !>(`json`[%o ~]))
::
::  an update grows to a single-key object per variant; its commands
::  encode as the scry's do
::
++  test-commands-update-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal
      !>(json:grow:~(. update-mark `update:v1:sc`[%set peer ~[help allow]]))
    !>  %-  need  %-  de:json:html
    '''
    {
      "set": {
        "ship": "~bus",
        "commands": [
          { "name": "help", "description": "Show the commands", "ownerOnly": false, "args": [], "weight": 0 },
          {
            "name": "allow",
            "description": "Approve a request",
            "hint": "<id>",
            "ownerOnly": true,
            "args": [{ "type": "word", "help": "id", "optional": false }],
            "weight": 0
          }
        ]
      }
    }
    '''
  %+  ex-equal
    !>(json:grow:~(. update-mark `update:v1:sc`[%gone peer]))
  !>((need (de:json:html '{"gone":{"ship":"~bus"}}')))
::
::  the noun marks clam to the v1 types
::
++  test-commands-marks-clam
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal  !>((noun:grab:action-mark [%project listed]))
    !>(`action:v1:sc`[%project listed])
  %+  ex-equal  !>((noun:grab:update-mark [%gone peer]))
  !>(`update:v1:sc`[%gone peer])
--
