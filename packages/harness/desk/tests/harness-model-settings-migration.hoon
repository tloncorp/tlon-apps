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
::  A record pinned to .cfg's model settings, requiring zero data retention
::  when .zdr.
++  pinned
  |=  [cfg=config:h zdr=?]
  ^-  session-config:h
  =/  own  (pin:hl cfg)
  own(zdr zdr)
++  recorded
  |=  [s=current-state sid=@t]
  ^-  session-config:h
  =/  found
    %+  murn  log:(~(got by sessions.s) sid)
    |=(e=event:h ?.(?=(%config-replaced -.e) ~ `config.e))
  ?>(?=(^ found) i.found)
::  A session whose model settings equal the default's follows it, and any
::  other stays pinned to its own. Every pinned model here is off OpenRouter,
::  so each loads without the default's zero data retention.
++  test-a-session-on-the-default-model-follows-it-and-any-other-keeps-its-own
  =/  default  fixture-defaults
  =/  loaded  (load:storage !>(saved))
  ;:  weld
      (expect-eq !>(`session-config:h`[~ | 'Own.' ~[%web]]) !>((recorded loaded 'same')))
      (expect-eq !>((pinned default(model 'other-model') |)) !>((recorded loaded 'other')))
      (expect-eq !>((pinned default(fallbacks ~) |)) !>((recorded loaded 'no-fallbacks')))
      %+  expect-eq  !>((pinned default(headers ~[['x-session' 'own']]) |))
      !>((recorded loaded 'headers'))
      (expect-eq !>((pinned default(url endpoint) |)) !>((recorded loaded 'endpoint')))
      (expect-eq !>((pinned default(max-context 123.456) |)) !>((recorded loaded 'context')))
  ==
::  A session whose full configuration requires zero data retention where
::  the default does not stays pinned, and loads without the requirement, its
::  model being off OpenRouter.
++  test-a-session-with-zero-data-retention-the-default-lacks-stays-pinned
  =/  default  fixture-defaults
  =.  zdr.default  |
  =/  s  *state-1
  =.  s
    %=  s
      defaults  default
      sessions  (my ~[['private' [~[[%config-replaced default(zdr &)]] 0]]])
    ==
  =/  loaded  (load:storage !>(s))
  (expect-eq !>((pinned default |)) !>((recorded loaded 'private')))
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
::  model settings as folding its loaded log gives them. At that update the
::  turn's settings held the zero data retention of its first request.
++  test-a-cached-view-mid-turn-loads-with-its-turns-model-settings
  (weld (expect-cached-turn |) (expect-cached-turn &))
++  expect-cached-turn
  |=  zdr=?
  =/  default  fixture-defaults
  =/  routed  default(model 'routed-model', url 'https://api.openai.com/v1/chat/completions', zdr zdr)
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
  =/  expected  `[zdr (model-of:hl routed(url 'https://api.openai.com/v1/responses'))]
  =/  expected-2=(unit model-settings:h:v2:hv)
    :-  ~
    :*  zdr  ~[['openrouter' 'backup']]  'https://api.openai.com/v1/responses'
        'routed-model'  headers.default  max-context.default
    ==
  ;:  weld
      (expect-eq !>(expected-2) !>(turn.view.cached-2))
      (expect-eq !>(expected) !>(turn.view.cached))
      (expect-eq !>(turn:(play:hl seen.cached)) !>(turn.view.cached))
  ==
::
::  The update that moved zero data retention from a session's model settings
::  to its own record. Each settings record converts by itself, in a log and
::  in every copy of one: a record with a model keeps the model's value, and
::  one without is off.
++  openrouter  'https://openrouter.ai/api/v1/chat/completions'
++  model-2
  |=  [zdr=? model=@t]
  ^-  model-settings:h:v2:hv
  [zdr ~ openrouter model ~ 64.000]
++  model-8
  |=  model=@t
  ^-  model-settings:h
  [~ openrouter model ~ 64.000]
++  record-6
  |=  model=(unit model-settings:h:v2:hv)
  ^-  event:h:v3:hv
  [%config-replaced model 'Own.' ~[%web]]
++  record-8
  |=  [model=(unit model-settings:h) zdr=?]
  ^-  event:h
  [%config-replaced model zdr 'Own.' ~[%web]]
::  An earlier record that requires it and a later one that does not.
++  history-6
  ^-  (list event:h:v3:hv)
  :~  (record-6 `(model-2 | 'later'))
      [%input-admitted [%user 'Hi']]
      (record-6 `(model-2 & 'earlier'))
  ==
++  history-8
  ^-  (list event:h)
  :~  (record-8 `(model-8 'later') |)
      [%input-admitted [%user 'Hi']]
      (record-8 `(model-8 'earlier') &)
  ==
++  saved-6
  ^-  state-6
  =/  s  *state-6
  =/  job=job:memory:v3:hv  *job:memory:v3:hv
  =.  job  job(sid 'history', log history-6, stop ~[(record-6 `(model-2 & 'private'))])
  =/  conversation=conversation:corpus:v4:hv  *conversation:corpus:v4:hv
  =.  conversation
    %=  conversation
      sid  'history'
      seen  history-6
      reverse  history-6
      config.view  [`(model-2 & 'earlier') 'Own.' ~[%web]]
      turn.view  `(model-2 & 'turn')
    ==
  %=  s
    sessions
      %-  my
      :~  ['private' [~[(record-6 `(model-2 & 'private'))] 0]]
          ['pinned' [~[(record-6 `(model-2 | 'pinned'))] 0]]
          ['unpinned' [~[(record-6 ~)] 0]]
          ['history' [history-6 0]]
      ==
    jobs.knowledge  (my ~[[1 job]])
    cursors.knowledge  (my ~[['history' history-6]])
    scopes.corpus  (my ~[[0v1 conversation] [0v2 conversation(sid 'other', turn.view `(model-2 | 'turn'))]])
  ==
++  test-zero-data-retention-moves-to-each-records-own-setting
  =/  loaded  (load:storage !>(saved-6))
  =/  job  (~(got by jobs.knowledge.loaded) 1)
  =/  cached  (~(got by scopes.corpus.loaded) 0v1)
  ;:  weld
      %+  expect-eq  !>(~[(record-8 `(model-8 'private') &)])
      !>(log:(~(got by sessions.loaded) 'private'))
      %+  expect-eq  !>(~[(record-8 `(model-8 'pinned') |)])
      !>(log:(~(got by sessions.loaded) 'pinned'))
      %+  expect-eq  !>(~[(record-8 ~ |)])
      !>(log:(~(got by sessions.loaded) 'unpinned'))
      (expect-eq !>(history-8) !>(log:(~(got by sessions.loaded) 'history')))
      (expect-eq !>(history-8) !>(log.job))
      (expect-eq !>(~[(record-8 `(model-8 'private') &)]) !>(stop.job))
      (expect-eq !>(history-8) !>((~(got by cursors.knowledge.loaded) 'history')))
      (expect-eq !>(history-8) !>(seen.cached))
      (expect-eq !>(history-8) !>(reverse.cached))
      %+  expect-eq  !>(`session-config:h`[`(model-8 'earlier') & 'Own.' ~[%web]])
      !>(config.view.cached)
      (expect-eq !>(`[& (model-8 'turn')]) !>(turn.view.cached))
      %+  expect-eq  !>(`[| (model-8 'turn')])
      !>(turn.view:(~(got by scopes.corpus.loaded) 0v2))
  ==
--
