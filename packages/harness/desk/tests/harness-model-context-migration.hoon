/-  *harness-store, h=harness
/+  *test, storage=harness-store, policy=harness-defaults
|%
++  test-model-capacity-cache-migration-preserves-all-saved-fields
  =/  old=state-c0  *state-c0
  =/  config  builtin-config:policy
  =.  config  config(max-context 123.456, zdr &, fallbacks ~[['openrouter' 'backup']])
  =.  old
    %=  old
      defaults  config
      sessions  %-  my
                :~  :*  'retained'
                        [~[[%input-admitted [%user 'Keep my work']] [%config-replaced config]] 7]
                    ==
                ==
      provider-keys  (my ~[['openrouter' 'fixture-key']])
      js-timeouts  (my ~[['retained' ~s45]])
    ==
  ::  The last %0 shape still holds every field this one saved.
  =/  migrated  (envelope-0:storage !>(old))
  ::  The fixture saves no schedule; compare in the frozen schedule type.
  =/  frozen  migrated(schedules *(map @uv schedule-s0))
  =/  current  (envelope:storage !>(old))
  ;:  weld
      ::  The shape of the logs changes; every other field is kept as it was.
      (expect !>(=(+.old(sessions ~) +>+>.frozen(sessions ~))))
      ::  Its model settings were the defaults', so it now uses the defaults.
      %+  expect-eq
        !>  ^-  (list event:h)
            :~  [%input-admitted [%user 'Keep my work']]
                [%config-replaced ~ | system.config tools.config]
            ==
      !>  log:(~(got by sessions.current) 'retained')
      (expect-eq !>(~) !>(model-contexts.migrated))
      (expect-eq !>(current) !>((envelope:storage !>(current))))
  ==
--
