::  Native benchmark and correctness check over eight populated segments.
::  Opt-in: -test /=harness=/tests-integration/harness-corpus-benchmark
::  %bout measures the actual production operations, with ordinary jets on.
/-  c=harness-corpus, *harness-store, h=harness, hv=harness-ver
/+  *test, idx=harness-corpus-index, storage=harness-store, policy=harness-defaults
|%
++  test-segmented-index-at-thirty-two-thousand-documents
  =/  db
    ~>  %bout.[1 'corpus-build-32768']
    =/  db  *index:c
    =/  at=@ud  1
    |-  ^-  index:c
        ?:  (gth at 32.768)  db
        =/  scope=@uv  ?:(=(0 (mod at 2)) 0v1 0v2)
        =/  body
          ?:  =(at 16.385)
            'commonalpha sharedword rareevidence'
          'commonalpha sharedword othermaterial'
        $(at +(at), db (put-document:idx db [scope at ~] (add ~2024.1.1 at) 'fixture' ~[body]))
  =/  rare
    ~>  %bout.[1 'corpus-rare-and-query']
    (search:idx db 'rareevidence sharedword' ~ 16)
  =/  common
    ~>  %bout.[1 'corpus-common-first-page']
    (search:idx db 'commonalpha sharedword' ~ 16)
  =/  scoped
    ~>  %bout.[1 'corpus-authorized-first-page']
    (search-scoped:idx db 'commonalpha' ~ 16 `(silt ~[0v1]))
  =/  fuzzy
    ~>  %bout.[1 'corpus-prefix-query']
    (search:idx db 'rareevid' ~ 16)
  ;:  weld
      (expect-eq !>(1) !>((lent hits.rare)))
      (expect-eq !>(16) !>((lent hits.common)))
      (expect-eq !>(16) !>((lent hits.scoped)))
      (expect !>((levy hits.scoped |=(hit=hit:c =(0v1 scope.ref.hit)))))
      (expect-eq !>(1) !>((lent hits.fuzzy)))
      (expect !>(?=(^ next.common)))
  ==
::  Measure on-load upgrade time on a bot-sized state: 100 conversations with
::  100 retained events each (10,000 total events), from both state-2 and state-1.
++  test-load-migration-at-ten-thousand-events
  =/  cfg=config:h  builtin-config:policy
  =/  log-v1=(list event:h:v1:hv)
    =/  i=@ud  0
    =/  acc=(list event:h:v1:hv)  ~[[%config-replaced cfg]]
    |-  ^-  (list event:h:v1:hv)
        ?:  (gte i 99)  acc
        =/  ev=event:h:v1:hv
          [%input-received [(add 0v1 i) [%acp 'bench'] `~zod ~ (add ~2026.1.1 i) [%user 'Benchmark retained turn.']]]
        $(i +(i), acc [ev acc])
  =/  s1=state-1  *state-1
  =.  defaults.s1  cfg
  =/  k=@ud  0
  =.  s1
    |-  ^-  state-1
        ?:  (gte k 100)  s1
        =/  sid=@t  (cat 3 'chat-' (scot %ud k))
        =/  scope=@uv  (add 0v1 k)
        =/  conv=conversation:corpus:v1:hv  *conversation:corpus:v1:hv
        =.  conv  conv(sid sid, seen log-v1, revision.view 100)
        %=  $
          k  +(k)
          sessions.s1  (~(put by sessions.s1) sid [log-v1 1])
          names.corpus.s1  (~(put by names.corpus.s1) sid scope)
          scopes.corpus.s1  (~(put by scopes.corpus.s1) scope conv)
        ==
  =/  s4=state-4
    (state-3-to-4:storage (state-2-to-3:storage (state-1-to-2:storage s1)))
  =/  loaded-from-4=current-state
    ~>  %bout.[1 'load-state-4-to-5-10k-events']
    (load:storage !>(s4))
  =/  loaded-from-1=current-state
    ~>  %bout.[1 'load-state-1-to-5-10k-events']
    (load:storage !>(s1))
  ;:  weld
      (expect-eq !>(100) !>(~(wyt by scopes.corpus.loaded-from-4)))
      (expect-eq !>(100) !>(~(wyt in queued.corpus.loaded-from-4)))
      (expect-eq !>(100) !>(~(wyt by scopes.corpus.loaded-from-1)))
      (expect-eq !>(100) !>(~(wyt in queued.corpus.loaded-from-1)))
  ==
--
