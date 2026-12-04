/-  h=harness, *harness-store
/+  hs=harness-session, *test, welcome=harness-onboarding, storage=harness-store, hl=harness, defaults=harness-defaults
|%
::  A replayed view as a request sees it; the logs here record complete
::  configurations, so no defaults are filled in.
++  replay
  |=  log=(list event:h)
  ^-  view:h
  (resolve-view:hs (play:hl log) *config:h)
++  test-first-open-is-a-normal-assistant-message-without-inference
  =/  saved=current-state  *current-state
  =.  defaults.saved  builtin-config:defaults
  =/  out  (ensure:welcome saved)
  =/  ses  (~(got by sessions.+.out) 'welcome')
  =/  view  (replay log.ses)
  ;:  weld
      (expect-eq !>(`'welcome') !>(-.out))
      (expect-eq !>(~[[%assistant message:welcome ~]]) !>(items.view))
      (expect-eq !>(0) !>(next-req.ses))
      (expect-eq !>(~) !>(pending.view))
      (expect-eq !>(~) !>((decide:hl view 0 fixed-bounds:hl |=(~ 0))))
  ==
++  test-open-is-idempotent-and-deletion-survives-reload
  =/  out  (ensure:welcome (migrate-memory-prefixes:storage *current-state))
  =/  saved  +.out
  =/  again  (ensure:welcome saved)
  =/  deleted  saved(sessions ~)
  =/  reopened  (ensure:welcome (load:storage !>(deleted)))
  ;:  weld
      (expect-eq !>([~ saved]) !>(again))
      (expect-eq !>([~ deleted]) !>(reopened))
  ==
++  test-existing-users-are-not-interrupted
  =/  saved=current-state  *current-state
  =.  peer-budget-resets.saved  (my ~[[~nec 123]])
  =.  sessions.saved  (my ~[['existing' [~[[%config-replaced (pin:hl builtin-config:defaults)]] 0]]])
  =/  out  (ensure:welcome (load:storage !>(saved)))
  ;:  weld
      (expect-eq !>(~) !>(-.out))
      (expect-eq !>(sessions.saved) !>(sessions.+.out))
      (expect-eq !>(peer-budget-resets.saved) !>(peer-budget-resets.+.out))
      (expect-eq !>(1) !>(welcome-seen.+.out))
  ==
--
