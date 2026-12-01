/-  h=harness
/+  *test, cmd=harness-command, hl=harness, hs=harness-session, hj=harness-json,
    policy=harness-defaults, ht=harness-tools
|%
++  test-command-whitespace-and-model-path
  =/  want=(unit command:cmd)  `['model' 'vendor/model']
  (expect-eq !>(want) !>((parse:cmd ' \09/model vendor/model\0a')))
++  test-paths-and-prose-are-not-commands
  %-  expect
  !>  ?&  ?=(~ (parse:cmd '/tmp/file'))
          ?=(~ (parse:cmd '//status'))
          ?=(~ (parse:cmd 'please /stop'))
          ?=(~ (parse:cmd '/'))
      ==
++  test-only-exact-stop-interrupts
  (expect !>(&((stopping:cmd '/stop\0a') !(stopping:cmd '/stop now') !(stopping:cmd '/stopping'))))
++  test-unknown-command-is-local
  =/  parsed  (need (parse:cmd '/unknown'))
  =/  result  (run:cmd parsed *view:h builtin-config:policy)
  %-  expect
  !>(&(=(~ config.result) =('Unknown command. Send /help for the available commands.' body.result)))
++  test-model-command-pins-the-model-in-use-and-keeps-instructions-and-tools
  =/  defaults=config:h  builtin-config:policy
  =.  defaults
    %=  defaults
      headers  ~[['x-test' 'private']]
      fallbacks  ~[['openrouter' 'backup']]
      zdr  &
    ==
  =/  own=session-config:h  [~ 'Keep me' ~[%clay]]
  =/  v=view:h  *view:h
  =/  result  (run:cmd ['model' 'vendor/other'] v(own own, config (fill:hl own defaults)) defaults)
  =/  pinned  (model-of:hl defaults(model 'vendor/other', max-context 800.000))
  (expect-eq !>(`own(model `pinned)) !>(config.result))
++  test-model-default-unpins-and-keeps-instructions-and-tools
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(system 'Keep me', tools ~[%clay], model 'old', fallbacks ~[['openrouter' 'old']])
  =/  defaults  cfg(url 'https://example.test/api', model 'new', max-context 123.456)
  =/  v=view:h  *view:h
  =/  result  (run:cmd ['model' 'default'] v(own (pin:hl cfg), config cfg) defaults)
  (expect-eq !>(`[~ 'Keep me' ~[%clay]]) !>(config.result))
++  test-model-says-whether-the-conversation-set-it
  =/  cfg=config:h  builtin-config:policy
  =/  v=view:h  *view:h
  =.  config.v  cfg
  =/  following  (run:cmd ['model' ''] v(own [~ system.cfg tools.cfg]) cfg)
  =/  pinned  (run:cmd ['model' ''] v(own (pin:hl cfg)) cfg)
  ;:  weld
      (expect !>((find-sub:ht '(the default)' body.following)))
      (expect !>((find-sub:ht '(set for this conversation)' body.pinned)))
  ==
++  test-status-reports-the-turns-tools-not-the-saved-grants
  =/  cfg=config:h  builtin-config:policy
  =/  v=view:h  *view:h
  =.  config.v  cfg(tools ~[%clay])
  =/  granted=(list tool-grant:h)  ~[%clay %web %admin]
  =/  owner  (evaluate:cmd ['status' ''] v cfg ~ ~ granted &)
  =/  other  (evaluate:cmd ['status' ''] v cfg ~ ~ ~ |)
  =/  line  'Tool grants: 3 (owner turn: saved grants do not limit it, except Run JS)\0a'
  ;:  weld
      (expect-eq !>(~) !>(events.owner))
      (expect !>((find-sub:ht line body.owner)))
      (expect !>((find-sub:ht 'Tool grants: 0\0a' body.other)))
  ==
++  test-model-change-saves-the-saved-grants-not-the-turns-tools
  =/  cfg=config:h  builtin-config:policy
  =/  v=view:h  *view:h
  =.  config.v  cfg(tools ~[%clay])
  =.  own.v  (pin:hl config.v)
  =/  result  (evaluate:cmd ['model' 'vendor/other'] v cfg ~ ~ ~[%clay %web %admin] &)
  ?>  ?=([[%config-replaced *] ~] events.result)
  (expect-eq !>(`(list tool-grant:h)`~[%clay]) !>(tools.config.i.events.result))
++  test-command-model-validation
  =/  result  (run:cmd ['model' 'two names'] *view:h builtin-config:policy)
  (expect-eq !>(`(unit session-config:h)`~) !>(config.result))
++  test-command-replay-has-no-inference-or-usage
  =/  log=(list event:h)
    :~  [%command-completed 0v1 'help' help:cmd]
        [%input-received [0v1 [%acp 'fixture'] ~ ~ ~2000.1.1 [%user '/help']]]
        [%config-replaced (pin:hl builtin-config:policy)]
    ==
  ?>  ?=(^ log)
  =/  v  (play:hl log)
  =/  branch  (branch:hs 'fixture' [log 0] 3)
  =/  projected  (event-json:hj i.log)
  %-  expect
  !>  ?&  =(~ (next:hs (resolve-view:hs v builtin-config:policy) ~ log))
          =([0 0] total.v)  =(2 (lent (transcript:hl log)))
          ?=([~ %reply *] (outcome:hl v))  ?=(%& -.branch)  ?=(%o -.projected)
      ==
--
