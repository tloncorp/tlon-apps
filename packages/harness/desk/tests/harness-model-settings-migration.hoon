::  The update that made a session's model settings its own: no session
::  changes its model, and the rule applies once.
/-  hv=harness-ver, *harness-store, h=harness, c=harness-corpus
/+  *test, hl=harness, storage=harness-store, policy=harness-defaults, corpus=harness-corpus
|%
++  fixture-defaults
  ^-  config:h
  =/  cfg  builtin-config:policy
  cfg(model 'default-model', fallbacks ~[['openrouter' 'backup']], zdr &)
++  saved
  ^-  state-1
  =/  s  *state-1
  =/  default  fixture-defaults
  %=  s
    defaults  default
    sessions
      %-  my
      :~  ['same' [~[[%config-replaced default(system 'Own.', tools ~[%web])]] 0]]
          ['other' [~[[%config-replaced default(model 'other-model')]] 0]]
          ['no-fallbacks' [~[[%config-replaced default(fallbacks ~)]] 0]]
          ['headers' [~[[%config-replaced default(headers ~[['x-session' 'own']])]] 0]]
          ['endpoint' [~[[%config-replaced default(url endpoint)]] 0]]
          ['context' [~[[%config-replaced default(max-context 123.456)]] 0]]
      ==
  ==
::  An endpoint the load's URL upgrade leaves as it is.
++  endpoint  'https://models.example.com/v1/chat/completions'
++  recorded
  |=  [s=current-state sid=@t]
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
      %+  expect-eq  !>((pin:hl default(headers ~[['x-session' 'own']])))
      !>((recorded loaded 'headers'))
      (expect-eq !>((pin:hl default(url endpoint))) !>((recorded loaded 'endpoint')))
      (expect-eq !>((pin:hl default(max-context 123.456))) !>((recorded loaded 'context')))
  ==
::  A session that asked for zero data retention where the default does not
::  keeps asking for it.
++  test-a-session-with-zero-data-retention-the-default-lacks-keeps-it
  =/  default  fixture-defaults
  =.  zdr.default  |
  =/  s  *state-1
  =.  s
    %=  s
      defaults  default
      sessions  (my ~[['private' [~[[%config-replaced default(zdr &)]] 0]]])
    ==
  =/  loaded  (load:storage !>(s))
  (expect-eq !>((pin:hl default(zdr &))) !>((recorded loaded 'private')))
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
::  The corpus caches a view per conversation. One cached with a turn under
::  way, routed to a legacy URL the load rewrites, loads holding that turn's
::  model settings as folding its loaded log gives them.
++  test-a-cached-view-mid-turn-loads-with-its-turns-model-settings
  =/  default  fixture-defaults
  =/  routed  default(model 'routed-model', url 'https://api.openai.com/v1/chat/completions', zdr |)
  =/  seen=(list event:h:v1:hv)
    :~  [%llm-routed 0 routed]
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Hi']]
        [%config-replaced default]
    ==
  =/  old  saved
  =/  conversation=conversation:corpus:v1:hv  *conversation:corpus:v1:hv
  =.  conversation  conversation(sid 'same', seen seen, revision.view 4)
  =.  scopes.corpus.old  (my ~[[0v1 conversation]])
  =/  step2=state-2  (state-1-to-2:storage old)
  =/  cached-2  (~(got by scopes.corpus.step2) 0v1)
  =/  loaded  (load:storage !>(old))
  =/  rebuilt=state:c
    =/  db=state:c  corpus.loaded
    =/  fuel=@ud  64
    |-  ^-  state:c
        ?~  queued.db  db
        ?>  (gth fuel 0)
        $(db (work:corpus db 32 65.536), fuel (dec fuel))
  =/  cached  (~(got by scopes.rebuilt) 0v1)
  =/  expected  `(model-of:hl routed(url 'https://api.openai.com/v1/responses'))
  ;:  weld
      (expect-eq !>(expected) !>(turn.view.cached-2))
      (expect-eq !>(expected) !>(turn.view.cached))
      (expect-eq !>(turn:(play:hl seen.cached)) !>(turn.view.cached))
  ==
--
