/-  *harness-store, r=harness-runner, hv=harness-ver
/+  *test, storage=harness-store
|%
++  test-runner-migration-preserves-every-persisted-field
  =/  old=state-r0  *state-r0
  =.  old
    %=  old  api-key  'retained'  js-timeouts  (my ~[['channel' ~s45]])  provider-keys
        (my ~[['openai' 'retained-key']])
    ==
  ::  The memory index marker is added by the load after the upgrade.
  =/  migrated  (migrate-memory-prefixes:storage (envelope:storage !>(old)))
  ::  The fixture saves no schedule or corpus; compare in the frozen types.
  =/  frozen  migrated(schedules *(map @uv schedule-s0), corpus *state:corpus:v1:hv)
  ::  Older shapes lack the token-usage ledger and the owner's timezone;
  ::  compare without them.
  =/  frozen  [%0 +>+.frozen]
  ;:  weld
      ::  The shape of the logs changes; every saved value is kept.
      (expect !>(=(+.old +>+>+.frozen)))
      (expect-eq !>(*state:r) !>(runners.migrated))
      (expect-eq !>(migrated) !>((envelope:storage !>(migrated))))
  ==
--
