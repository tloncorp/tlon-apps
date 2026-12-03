/-  *harness-store, h=harness, m=harness-memory, hv=harness-ver
/+  *test, hl=harness, storage=harness-store, policy=harness-defaults, memory=harness-memory,
    browser=harness-memory-browser, j=harness-provider-wire
|%
++  fixture
  ^-  state-m0
  =/  s  *state-m0
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(system memory-migration-system:storage)
  %=  s
    defaults  cfg
    provider-keys  (my ~[['openrouter' 'fixture-key']])
    sessions
      %-  my
      :~  :-  'first'
          [~[[%memory-set 'project' `'Provisioning requires privacy.'] [%config-replaced cfg]] 7]
          :-  'second'
          [~[[%memory-set 'project' `'Delivery requires retry.'] [%config-replaced cfg]] 3]
          ['forgotten' [~[[%memory-set 'secret' ~] [%memory-set 'secret' `'Forgotten text.']] 0]]
      ==
  ==
++  test-memory-migration-preserves-all-fields-and-distinct-live-notes
  =/  old  fixture
  =/  migrated  (envelope:storage !>(old))
  =/  db  knowledge.migrated
  ::  The fixture saves no schedule or corpus; compare in the frozen types.
  =/  frozen  migrated(schedules *(map @uv schedule-s0), corpus *state:corpus:v1:hv)
  ::  Older shapes lack the token-usage ledger and the owner's timezone;
  ::  compare without them.
  =/  frozen  [%0 +>+.frozen]
  ::  Its model settings were the defaults', so each session now uses them.
  =/  following=session-config:h
    [~ default-system:policy tools.defaults.old]
  ;:  weld
      ::  The shape of the logs changes; every other field is kept as it was.
      (expect !>(=(+.old(sessions ~) +>+.frozen(sessions ~))))
      %+  expect-eq
        !>  ^-  (list event:h)
            ~[[%memory-set 'project' `'Delivery requires retry.'] [%config-replaced following]]
      !>  log:(~(got by sessions.migrated) 'second')
      (expect-eq !>(2) !>(~(wyt by records.db)))
      (expect-eq !>(1) !>((lent (choose:memory everything:memory db 'provisioning' 'operator'))))
      (expect-eq !>(1) !>((lent (choose:memory everything:memory db 'delivery' 'operator'))))
      (expect-eq !>(~) !>((choose:memory everything:memory db 'forgotten' 'operator')))
      (expect-eq !>(migrated) !>((envelope:storage !>(migrated))))
  ==
++  test-load-migrates-only-the-builtin-prompt-and-keeps-cursors-aligned
  =/  old  fixture
  =/  migrated  (load:storage !>(old))
  =/  db  knowledge.migrated
  =/  log  log:(~(got by sessions.migrated) 'first')
  =/  custom  (load:storage !>(old(defaults defaults.old(system 'My own instructions.'))))
  ;:  weld
      (expect-eq !>(default-system:policy) !>(system.defaults.migrated))
      (expect-eq !>('My own instructions.') !>(system.defaults.custom))
      (expect-eq !>(log) !>((~(got by cursors.db) 'first')))
      (expect-eq !>(migrated) !>((load:storage !>(migrated))))
  ==
++  test-imported-notes-retain-human-attribution-and-searchable-names
  =/  old  fixture
  =/  log=(list event:h:v1:hv)
    :~  [%memory-set 'favorite-color' `'Amber.']
        :-  %input-received
        [0v7 [%poke ~nec] `~nec ~ ~2026.10.7 [%user '/remember favorite-color Amber.']]
    ==
  =.  old  old(sessions (my ~[['first' [log 0]]]))
  =/  migrated  (envelope:storage !>(old))
  =/  db  knowledge.migrated
  =/  names  (choose:memory everything:memory db 'favorite-color' '~nec')
  ?>  ?=(^ names)
  =/  record  (~(got by records.db) i.names)
  ;:  weld
      (expect-eq !>('~nec') !>(actor.source.value.record))
      (expect-eq !>(0v7) !>(input.source.value.record))
      (expect-eq !>(2) !>(event.source.value.record))
      (expect-eq !>(~2026.10.7) !>(at.source.value.record))
      (expect-eq !>(`'Amber.') !>(body.value.record))
  ==
++  test-prefix-migration-retains-records-history-and-runtime-state
  =/  state  (envelope:storage !>(fixture))
  =/  db  knowledge.state
  =.  index.db
    %-  my
    (skip ~(tap by index.db) |=([term=@t *] =(':' (end [3 1] term))))
  =.  knowledge.state  db
  =/  migrated  (envelope:storage !>(state))
  =/  result  (page:browser knowledge.migrated 'provis' +(revision.knowledge.migrated))
  =/  rows  (need (get:j result 'items'))
  ?>  ?=(%a -.rows)
  ;:  weld
      (expect-eq !>(1) !>((lent p.rows)))
      (expect-eq !>(state) !>(migrated(knowledge knowledge.migrated(index index.db))))
      (expect-eq !>(migrated) !>((envelope:storage !>(migrated))))
  ==
++  test-maintenance-migration-preserves-facts-jobs-and-accounting
  ::  The save before maintenance holds the logs as they were saved then.
  =/  saved=state-1  (state-0-to-1:storage (envelope-0:storage !>(fixture)))
  =/  db  knowledge.saved
  =/  job=job:memory:v1:hv  *job:memory:v1:hv
  =.  job  job(sid 'first', log log:(~(got by sessions.saved) 'first'))
  =.  db
    %=  db
      jobs  (my ~[[7 job]])
      queued  (my ~[['first' 7]])
      head  7
      next  8
      pending  `[7 job builtin-config:policy barrier.db ~2026.10.9 ~]
      usage  [123 45]
      status  'Capture in flight'
    ==
  =.  knowledge.saved  db
  =/  current  (envelope:storage !>(saved))
  =/  frozen  saved(schedules *(map @uv schedule-s0))
  ::  Older shapes lack the token-usage ledger and the owner's timezone;
  ::  compare without them.
  =/  frozen  [%0 +>+.frozen]
  =/  old=state-before-maintenance:storage  [%0 +.db +>+.frozen]
  =/  restored  (envelope:storage !>(old))
  ;:  weld
      (expect-eq !>(knowledge.current) !>(knowledge.restored))
      (expect-eq !>(+>+>+.current) !>(+>+>+.restored))
      (expect-eq !>(restored) !>((envelope:storage !>(restored))))
  ==
++  test-reload-preserves-partial-capture-batches-and-their-log-boundaries
  =/  current  (envelope:storage !>(fixture))
  =/  config  builtin-config:policy
  =/  =job:m  *job:m
  =.  job
    %=  job
      sid  'first'
      log  log:(~(got by sessions.current) 'first')
      stop  ~[[%config-replaced (pin:hl config(system memory-migration-system:storage))]]
    ==
  =.  buffered.dreaming.maintenance.knowledge.current  (my ~[['first' job]])
  =/  restored  (load:storage !>(current))
  =/  buffered  (~(got by buffered.dreaming.maintenance.knowledge.restored) 'first')
  ;:  weld
      (expect-eq !>(log:(~(got by sessions.restored) 'first')) !>(log.buffered))
      %+  expect-eq
        !>(`(list event:h)`~[[%config-replaced (pin:hl builtin-config:policy)]])
      !>(stop.buffered)
      (expect-eq !>(restored) !>((load:storage !>(restored))))
  ==
--
