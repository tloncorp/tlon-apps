/-  *harness-store, h=harness, c=harness-corpus, hv=harness-ver
/+  *test, storage=harness-store, corpus=harness-corpus, idx=harness-corpus-index
|%
++  legacy-corpus
  ^-  state:corpus:v3:hv
  =/  log=(list event:h:v3:hv)
    :~  [%tool-completed 'c1' 'web_search' 'Indexed tool output.']
        [%input-received [0v1 [%acp 'test'] `~zod ~ ~2026.5.1 [%user 'Searchable legacy text.']]]
    ==
  =/  conv=conversation:corpus:v3:hv
    :*  'legacy-chat'
        log
        ~
        ~
        ~
        *view:h:v3:hv
        `[%acp 'test']
        ~2026.5.1
        '~zod'
        %-  my
        :~  [1 [%message 'user' 'Searchable legacy text.' `[%acp 'test'] ~2026.5.1 '~zod']]
            :-  2
            [%tool 'tool' 'web_search (c1): Indexed tool output.' `[%acp 'test'] ~2026.5.1 '~zod']
        ==
        2
    ==
  :*  *index:c
      (my ~[['legacy-chat' 0v1]])
      (my ~[[0v1 conv]])
      0v1
      ~
      ~
      ~
      2
  ==
++  drain
  |=  db=state:c
  =/  fuel=@ud  1.000
  |-  ^-  state:c
      ?~  queued.db  db
      ?>  (gth fuel 0)
      $(db (work:corpus db 32 65.536), fuel (dec fuel))
++  test-corpus-facet-migration-preserves-scopes-and-rebuilds-facets
  =/  old=state-4  *state-4
  =.  corpus.old  legacy-corpus
  =/  migrated=current-state  (envelope:storage !>(old))
  =/  rebuilt=state:c  (drain corpus.migrated)
  =/  scope  (~(got by names.rebuilt) 'legacy-chat')
  =/  conv  (~(got by scopes.rebuilt) scope)
  =/  tool-hits=page:c
    (search-filtered:idx index.rebuilt '' [~ ~ `'~zod' `%tool `'web_search'] ~ 10 `(silt ~[scope]))
  ;:  weld
      (expect-eq !>(0v1) !>(scope))
      (expect-eq !>(0v1) !>(next.rebuilt))
      (expect !>((~(has in queued.corpus.migrated) 0v1)))
      (expect-eq !>(2) !>(count.conv))
      (expect-eq !>(`~2026.5.1) !>(first-sent.stats.conv))
      (expect-eq !>(1) !>((fall (~(get by tools.stats.conv) 'web_search') 0)))
      (expect-eq !>(1) !>((lent hits.tool-hits)))
  ==
++  test-corpus-facet-migration-is-idempotent-and-preserves-other-state
  =/  old=state-4  *state-4
  =.  corpus.old  legacy-corpus
  =.  api-key.old  'keep-me'
  =/  migrated=current-state  (envelope:storage !>(old))
  =/  conv  (~(got by scopes.corpus.migrated) 0v1)
  ;:  weld
      (expect-eq !>('keep-me') !>(api-key.migrated))
      (expect-eq !>(0v1) !>((~(got by names.corpus.migrated) 'legacy-chat')))
      (expect-eq !>(2) !>((lent seen.conv)))
      (expect-eq !>(migrated) !>((envelope:storage !>(migrated))))
  ==
--
