::  The update that made a session's model settings its own: no session
::  changes its model, and the rule applies once.
/-  *harness-store, h=harness
/+  *test, hl=harness, storage=harness-store, policy=harness-defaults
|%
++  fixture-defaults
  ^-  config:h
  =/  cfg  builtin-config:policy
  cfg(model 'default-model', fallbacks ~[['openrouter' 'backup']], zdr &)
++  saved
  ^-  state-f0
  =/  s  *state-f0
  =/  default  fixture-defaults
  %=  s
    defaults  default
    sessions
      %-  my
      :~  ['same' [~[[%config-replaced default(system 'Own.', tools ~[%web])]] 0]]
          ['other' [~[[%config-replaced default(model 'other-model')]] 0]]
          ['no-fallbacks' [~[[%config-replaced default(fallbacks ~)]] 0]]
      ==
  ==
++  recorded
  |=  [s=state-0 sid=@t]
  ^-  session-config:h
  =/  found
    %+  murn  log:(~(got by sessions.s) sid)
    |=(e=event:h ?.(?=(%config-replaced -.e) ~ `config.e))
  ?>(?=(^ found) i.found)
++  test-a-session-on-the-default-model-follows-it-and-any-other-keeps-its-own
  =/  default  fixture-defaults
  =/  loaded  (load:storage !>(saved))
  ;:  weld
      (expect-eq !>(`session-config:h`[~ 'Own.' ~[%web]]) !>((recorded loaded 'same')))
      (expect-eq !>((pin:hl default(model 'other-model'))) !>((recorded loaded 'other')))
      (expect-eq !>((pin:hl default(fallbacks ~))) !>((recorded loaded 'no-fallbacks')))
  ==
::  A later load, with defaults that now equal a pinned session's, leaves
::  every session as the first load did.
++  test-the-rule-applies-only-at-the-update
  =/  default  fixture-defaults
  =/  once  (load:storage !>(saved))
  =.  defaults.once  default(model 'other-model')
  =/  twice  (load:storage !>(once))
  ;:  weld
      (expect-eq !>(sessions.once) !>(sessions.twice))
      (expect-eq !>(twice) !>((load:storage !>(twice))))
  ==
--
