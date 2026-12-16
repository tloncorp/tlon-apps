::  Exercise the actual %egg-any entry points without delivering their effects.
/-  *harness-store, t=harness-tlon, hh=harness-hand, cr=harness-cron, n=notes
/+  *test-agent, restore=harness-restore, hd=harness-hand, local=harness-local-mcp
/=  ledger  /tests/harness-hand
/=  notes  /tests-integration/harness-notes
/=  head  /app/harness
/=  hand  /app/harness-tlon
|%
++  today  ~2026.12.16
++  egg
  |=  old=vase
  ^-  vase
  =/  live  *$>(%live egg:gall)
  !>(`egg-any:gall`[%20 live(+.old-state old)])
::
++  backup
  ^-  current-state
  =/  bak  *current-state
  =.  sessions.bak  (my ~[['dm' [~[[%llm-requested 1 %turn]] 2]]])
  =.  timers.bak  (my ~[[['dm' %wake] [(add today ~h1) ~ 'hello']]])
  =.  acp-through.bak  (my ~[['harness' 500]])
  =.  book.workspace-notes.bak  `[~zod %notes]
  =.  connected.workspace-notes.bak  &
  =.  skills.bak  (my ~[['test' ['description' 'body']]])
  =.  api-key.bak  'old'
  bak
::
++  start
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init %harness head)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now today)))
  %-  set-scry-gate
  |=  p=path
  ?:  ?=([%gx @ %harness-tlon @ %restore %noun ~] p)  `!>(`(unit @uv)``0v42)
  `!>(|)
::
++  test-no-head-effects-until-the-hand-commits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  before=vase  bind:m  get-save
  ;<  sent=(list card)  bind:m  (do-poke %egg-any (egg !>(backup)))
  ;<  ~  bind:m  (ex-cards sent ~[(ex-poke-wire /restore/0v42)])
  ;<  staged=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal staged before)
  ;<  cards=(list card)  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  ;<  saved=vase  bind:m  get-save
  ;<  receipt=cage  bind:m  (got-peek /x/restore)
  ;<  ~  bind:m  (ex-equal q.receipt !>(`(unit @uv)``0v42))
  =/  db  !<(current-state saved)
  =/  ses  (~(got by sessions.db) 'dm')
  ;<  ~  bind:m
    %+  ex-equal
      !>  ?&  =(skills.db skills:backup)
              ?=([[%cancelled *] *] log.ses)
              =(~ acp-through.db)
              =('old' api-key.db)
              !connected.workspace-notes.db
              (lien cards |=(c=card ?=([%pass [%timer %dm %wake ~] %arvo %b %wait *] c)))
              (lien cards |=(c=card ?=([%pass [%artifact-notes %book ~] %agent * %watch *] c)))
              (lien cards |=(c=card ?=([%pass [%acp %watch ~] %agent * %watch *] c)))
          ==
    !>(&)
  (ex-fail (do-poke %egg-any (egg !>(backup))))
::
++  test-refusal-keeps-the-live-head
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  before=vase  bind:m  get-save
  ;<  *  bind:m  (do-poke %egg-any (egg !>(backup)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack `~[leaf+"refused"]])
  ;<  saved=vase  bind:m  get-save
  (ex-equal saved before)
::
++  test-remote-wrong-agent-and-unpaired-eggs-are-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  =/  dead  !>(`egg-any:gall`[%20 %nuke ~ ~])
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any dead))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~nec, src ~nec)))
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any (egg !>(backup))))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod)))
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any (egg !>(backup))))
  ;<  ~  bind:m  (set-src ~zod)
  ;<  ~  bind:m  (ex-fail (do-poke %egg-any (egg !>(*state-13:t))))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(`(unit @uv)`~)))
  (ex-fail (do-poke %egg-any (egg !>(backup))))
::
++  test-tlon-reboots-from-the-restore-boundary
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init %harness-tlon hand)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now today)))
  ;<  before=vase  bind:m  get-save
  =/  bak  *state-13:t
  =.  invite-allowed.policy.bak  (silt ~[~bus])
  ;<  ~  bind:m  (ex-equal !>((fresh-hand:restore bak)) !>(|))
  =.  enabled.policy.bak  &
  =.  watching.bak  &
  =.  listeners.bak  (silt ~['old'])
  =.  projected.automation.bak  &
  =.  owner.policy.bak  `~nec
  ;<  staged=(list card)  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  ~  bind:m  (ex-cards staged ~)
  ;<  saved=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-equal saved before)
  ;<  cg=cage  bind:m  (got-peek /x/restore)
  =/  ticket  (need !<((unit @uv) q.cg))
  =/  commit  !>([ticket *schedules:cr])
  ;<  ~  bind:m  (ex-fail (do-poke %harness-restore !>([+(ticket) *schedules:cr])))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  ~  bind:m  (ex-fail (do-poke %harness-restore commit))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(&)))
  ;<  cards=(list card)  bind:m  (do-poke %harness-restore commit)
  ;<  saved=vase  bind:m  get-save
  =/  db  !<(state-13:t saved)
  ;<  ~  bind:m
    %+  ex-equal
      !>  ?&  =(policy.db policy.bak)
              =(activity-through.db today)
              !watching.db
              !projected.automation.db
              =(~ listeners.db)
              (lien cards |=(c=card ?=([%pass [%boot ~] %arvo %b %wait *] c)))
          ==
    !>(&)
  (ex-fail (do-poke %harness-restore commit))
::
++  test-no-automatic-retry-of-outstanding-publications
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  id  id:ledger
  =/  pending  (fence:restore completed:ledger today)
  =/  claimed  (fence:restore claimed:ledger today)
  =/  queued  (fence:restore admitted:ledger today)
  =/  late  (apply:hd claimed [%receipt-at 'chat' id 'worker-1' 1 %delivered 'post'] today)
  %+  ex-equal
    !>  ?&  =(%uncertain status:(~(got by outbox.pending) id))
            =(%uncertain status:(~(got by outbox.claimed) id))
            ?=(%| -.late)
            =(~ queue.queued)
            =(%cancelled phase:(~(got by observations.queued) id))
            =(claimed (fence:restore claimed today))
        ==
  !>(&)
::
++  test-local-mcp-discovery-and-credentials-survive-the-import
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  saved=vase  bind:m  get-save
  =/  live  !<(current-state saved)
  =.  api-key.live  'local'
  =.  acp-through.live  (my ~[['client' 7]])
  =.  mcp-servers.live  registry:(ensure:local ~ 0 ~zod &)
  =/  db  (head:restore live backup ~zod today)
  =/  pending  (head:restore live fixture:notes ~zod today)
  =/  write  (need pending.workspace-notes.pending)
  %+  ex-equal
    !>  ?&  =('local' api-key.db)
            =(acp-through.live acp-through.db)
            !(fresh:restore db ~zod)
            sent.write
            uncertain.write
        ==
  !>(&)
::
++  test-a-watch-open-at-export-cannot-dispatch-on-restore
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  =/  bak  fixture:notes
  =/  prior  (need pending.workspace-notes.bak)
  =.  pending.workspace-notes.bak  `prior(sent |)
  ;<  *  bind:m  (do-poke %egg-any (egg !>(bak)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  =/  wire  /artifact-notes/request/(scot %uv request-id:notes)
  ;<  cards=(list card)  bind:m  (do-agent wire notes-gill:notes [%watch-ack ~])
  ;<  db=current-state  bind:m  get-state:notes
  =/  pending  (need pending.workspace-notes.db)
  %+  ex-equal
    !>  ?&  =(id.prior id.pending)
            sent.pending
            uncertain.pending
            =(~ cards)
        ==
  !>(&)
::
++  test-restored-book-confirmation-cannot-start-another-note-write
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  start
  ;<  *  bind:m  (do-poke %egg-any (egg !>(fixture:notes)))
  ;<  *  bind:m  (do-agent /restore/0v42 [~zod %harness-tlon] [%poke-ack ~])
  =/  book  *notebook-summary:n
  =/  reply=response:v1:n  [request-id:notes %notebook book(flag [~zod %docs])]
  =/  wire  /artifact-notes/request/(scot %uv request-id:notes)
  ;<  cards=(list card)  bind:m
    (do-agent wire notes-gill:notes [%fact %notes-response-1 !>(reply)])
  ;<  db=current-state  bind:m  get-state:notes
  =/  pending  (need pending.workspace-notes.db)
  %+  ex-equal
    !>  ?&  =(book.workspace-notes.db `[~zod %docs])
            =(%book stage.pending)
            uncertain.pending
            =(~ (sends:notes cards))
            !(lien cards |=(c=card ?=([%pass [%artifact-notes %request *] %agent * %watch *] c)))
        ==
  !>(&)
::
++  test-overdue-reminders-pause-and-future-runs-keep-their-deadline
  %-  eval-mare
  =/  job  *schedule:cr
  =.  job  job(kind %reminder, state %active, next today, remaining `1)
  =/  future  job(next (add today ~s1))
  %+  ex-equal
    !>  ?&  =(%paused state:(schedule:restore job today))
            =(future (schedule:restore future today))
        ==
  !>(&)
--
