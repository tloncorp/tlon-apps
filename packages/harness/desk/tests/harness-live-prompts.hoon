::  Live companion prompt resolution via resolve-view, zero-migration support
::  for existing Tlon sessions, usage anchor invalidation, pinning, and /context
::  parity with drive.
/-  hv=harness-ver, *harness-store, h=harness
/+  *test, hl=harness, hp=harness-provider, hs=harness-session,
    cmd=harness-command, failure=harness-failure, policy=harness-defaults,
    storage=harness-store
/=  up  /tests/harness-upgrade
|%
++  base-defaults
  |=  sys=@t
  ^-  config:h
  =/  cfg  builtin-config:policy
  cfg(url 'https://example.test/v1/chat/completions', model 'fixture', max-context 872.000, system sys)
++  test-existing-tlon-session-inherits-live-prompts-and-keeps-place-suffix
  =/  suffix=@t
    'This session is a Tlon conversation with ~zod at dm/~zod. Your final response is published there automatically.'
  =/  legacy-system=@t  (rap 3 'Old creation-time default' '\0a\0a' suffix ~)
  =/  tlon-log=(list event:h)
    ~[[%config-replaced [~ | legacy-system ~[%tlon]]]]
  =/  custom-log=(list event:h)
    ~[[%config-replaced [~ | 'Legacy custom ACP prompt.' ~[%web]]]]
  =/  v-tlon  (resolve-view:hs (play:hl tlon-log) (base-defaults 'Updated SOUL.md\0a\0aUpdated AGENTS.md'))
  =/  v-custom  (resolve-view:hs (play:hl custom-log) (base-defaults 'Updated SOUL.md\0a\0aUpdated AGENTS.md'))
  ;:  weld
      %+  expect-eq
        !>((rap 3 'Updated SOUL.md\0a\0aUpdated AGENTS.md' '\0a\0a' suffix ~))
      !>(system.config.v-tlon)
      (expect-eq !>('Legacy custom ACP prompt.') !>(system.config.v-custom))
  ==
++  test-new-tlon-session-resolves-live-prompts-without-copying-defaults
  =/  suffix=@t
    'This session is a Tlon conversation at chat/~zod/general, shared with everyone in that channel.'
  =/  log=(list event:h)
    :~  [%prompt-suffix suffix]
        [%config-replaced [~ | '' ~[%tlon]]]
    ==
  =/  v1  (resolve-view:hs (play:hl log) (base-defaults 'V1 defaults'))
  =/  v2  (resolve-view:hs (play:hl log) (base-defaults 'V2 defaults'))
  =/  v-empty  (resolve-view:hs (play:hl log) (base-defaults ''))
  ;:  weld
      (expect-eq !>('') !>(system.own.v1))
      (expect-eq !>((rap 3 'V1 defaults' '\0a\0a' suffix ~)) !>(system.config.v1))
      (expect-eq !>((rap 3 'V2 defaults' '\0a\0a' suffix ~)) !>(system.config.v2))
      (expect-eq !>(suffix) !>(system.config.v-empty))
  ==
++  test-prompt-edit-invalidates-stale-reported-usage-anchor
  =/  suffix=@t  'This session is a Tlon conversation with ~zod at dm/~zod.'
  =/  d1  (base-defaults 'Original system prompt')
  =/  d2  (base-defaults (rap 3 'Edited system prompt ' (rap 3 (reap 4.000 'x')) ~))
  =/  routed-cfg  d1(system (rap 3 system.d1 '\0a\0a' suffix ~))
  =/  log=(list event:h)
    :~  [%tool-completed 'call' 'http_fetch' 'ok']
        [%llm-completed 2 %tool-calls [900.146 367] [%assistant '' ~[['call' 'http_fetch' '{}']]]]
        [%llm-routed 2 routed-cfg]
        [%llm-requested 2 %turn]
        [%input-admitted [%user 'Check']]
        [%prompt-suffix suffix]
        [%config-replaced [~ | '' ~[%web]]]
    ==
  =/  v1  (resolve-view:hs (play:hl log) d1)
  =/  v2  (resolve-view:hs (play:hl log) d2)
  %-  expect
  !>  ?&  ?=(^ (reported-usage:hp log config.v1))
          =(~ (reported-usage:hp log config.v2))
          =((estimate:hp v2 %turn ~ ~ %none) (est-tokens:hp v2 ~ log ~ %none))
      ==
++  test-subagent-custom-prompt-stays-pinned-across-default-edits
  =/  log=(list event:h)
    :~  [%input-admitted [%user 'Do the subtask']]
        [%prompt-pinned &]
        [%config-replaced [~ | 'Custom subagent instructions.' ~[%web]]]
    ==
  =/  legacy-tlon-subagent=(list event:h)
    :~  [%input-received [0v1 [%subagent 'parent' 'call-1'] ~ ~ ~2026.10.2 [%user 'Subtask']]]
        :*  %config-replaced
            [~ | 'Old defaults\0a\0aThis session is a Tlon conversation with ~zod. You are a subagent.' ~[%web]]
        ==
    ==
  =/  v1  (resolve-view:hs (play:hl log) (base-defaults 'First defaults'))
  =/  v2  (resolve-view:hs (play:hl log) (base-defaults 'Completely different defaults'))
  =/  v-sub  (resolve-view:hs (play:hl legacy-tlon-subagent) (base-defaults 'Completely different defaults'))
  ;:  weld
      (expect-eq !>('Custom subagent instructions.') !>(system.config.v1))
      (expect-eq !>('Custom subagent instructions.') !>(system.config.v2))
      (expect-eq !>('Old defaults\0a\0aThis session is a Tlon conversation with ~zod. You are a subagent.') !>(system.config.v-sub))
  ==
::  A Tlon conversation saved with the previous default and its place block
::  follows the current default, keeping the block.
++  test-a-tlon-conversation-saved-with-the-previous-default-resolves-to-the-current-one
  =/  suffix=@t
    'This session is a Tlon conversation with ~zod at dm/~zod. Your final response is published there automatically.'
  =/  log=(list event:h)
    ~[[%config-replaced [~ | (rap 3 peer-tools-system:up '\0a\0a' suffix ~) ~[%tlon]]]]
  =/  v  (resolve-view:hs (play:hl log) (base-defaults default-system:policy))
  %+  expect-eq
    !>((rap 3 default-system:policy '\0a\0a' suffix ~))
  !>(system.config.v)
::  A pinned delegated snapshot is its own text, the previous default included.
++  test-a-pinned-delegated-snapshot-of-the-previous-default-keeps-its-text
  =/  snapshot=@t
    (rap 3 peer-tools-system:up '\0a\0aThis session is a Tlon conversation with ~zod. You are a subagent.' ~)
  =/  log=(list event:h)
    :~  [%input-received [0v1 [%subagent 'parent' 'call-1'] ~ ~ ~2026.10.2 [%user 'Subtask']]]
        [%prompt-pinned &]
        [%config-replaced [~ | snapshot ~[%web]]]
    ==
  =/  v  (resolve-view:hs (play:hl log) (base-defaults default-system:policy))
  (expect-eq !>(snapshot) !>(system.config.v))
++  test-context-command-matches-drive-resolved-config-and-tools
  =/  suffix=@t  'This session is a Tlon conversation with ~zod at dm/~zod.'
  =/  defaults  (base-defaults (rap 3 'Live defaults ' (rap 3 (reap 2.000 'a')) ~))
  =/  log=(list event:h)
    :~  [%input-admitted [%user 'Hello']]
        [%prompt-suffix suffix]
        [%config-replaced [~ | '' ~[%web]]]
    ==
  =/  resolved  (resolve-view:hs (play:hl log) defaults)
  =/  live-tools=(list tool-grant:h)  ~[%web %tlon %skills %corpus %subagents]
  =/  drive-view  resolved(tools.config live-tools)
  =/  expected-est  (est-tokens:hp drive-view ~ log ~ %none)
  =/  saved-est  (est-tokens:hp resolved ~ log ~ %none)
  =/  result
    (evaluate:cmd ['context' ''] resolved defaults ~ ~ log live-tools & | |=(@t |))
  %-  expect
  !>  ?&  (gth expected-est saved-est)
          ?=(^ (find (trip (cat 3 'Context estimate: ' (scot %ud expected-est))) (trip body.result)))
      ==
++  test-state-2-to-3-preserves-sessions-and-corpus-views
  =/  s2=state-2  *state-2
  =/  conv=conversation:corpus:v2:hv  *conversation:corpus:v2:hv
  =.  sid.conv  'alpha'
  =.  scopes.corpus.s2  (my ~[[0v1 conv]])
  =.  sessions.s2
    (my ~[['alpha' [~[[%config-replaced [~ 'Old\0a\0aThis session is a Tlon conversation with ~zod' ~[%tlon]]]] 0]]])
  =/  loaded  (load:storage !>(s2))
  =/  cached  (~(got by scopes.corpus.loaded) 0v1)
  %-  expect
  !>  ?&  =(-:*current-state -.loaded)
          (~(has by sessions.loaded) 'alpha')
          =(| prompt-pinned.view.cached)
          =(~ prompt-suffix.view.cached)
      ==
--
