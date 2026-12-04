/-  *harness-store, r=harness-runner
/+  *test, storage=harness-store
|%
++  test-runner-migration-preserves-every-persisted-field
  =/  old=state-r0  *state-r0
  =.  old
    %=  old  api-key  'retained'  js-timeouts  (my ~[['channel' ~s45]])  provider-keys
        (my ~[['openai' 'retained-key']])
    ==
  ::  The last %0 shape still holds every field this one saved.
  =/  migrated  (envelope-0:storage !>(old))
  ::  The fixture saves no schedule; compare in the frozen schedule type.
  =/  frozen  migrated(schedules *(map @uv schedule-s0))
  =/  current  (envelope:storage !>(old))
  ;:  weld
      ::  The shape of the logs changes; every saved value is kept.
      (expect !>(=(+.old +>+>+.frozen)))
      (expect-eq !>(*state:r) !>(runners.migrated))
      (expect-eq !>(current) !>((envelope:storage !>(current))))
  ==
--
