/-  h=harness, c=harness-corpus
/+  *test, cj=harness-corpus-json, corpus=harness-corpus, codec=harness-workspace-json
|%
++  ready
  ^-  state:c
  =/  events=(list event:h)  ~[[%input-admitted [%user 'Searchable original evidence.']]]
  =/  db  (capture:corpus *state:c 'first' events)
  |-  ^-  state:c
      ?~  queued.db  db
      $(db (work:corpus db 32 65.536))
++  test-authority-is-required-for-point-read
  =/  result  (read:cj ready ~ 0v1 1 0)
  (expect !>(?=(%| -.result)))
++  test-authorized-source-is-readable
  =/  result  (read:cj ready (silt ~[0v1]) 0v1 1 0)
  (expect !>(?=(%& -.result)))
++  test-cursor-is-query-and-authority-fenced
  =/  token  (cursor-json:cj 'first' [~2024.1.1 1])
  =/  result  (search:cj ready (silt ~[0v1]) 'evidence' `token 16)
  ;:  weld
      (expect-eq !>(`cursor:c`[~2024.1.1 1]) !>((need (parse-cursor:cj token 'first'))))
      (expect-eq !>(~) !>((parse-cursor:cj token 'changed')))
      (expect !>(?=(%| -.result)))
  ==
++  test-query-and-page-bounds
  =/  large  (search:cj ready ~ 'query' ~ 65)
  =/  empty  (search:cj ready ~ 'query' ~ 0)
  (expect !>(&(?=(%| -.large) ?=(%| -.empty))))
++  test-model-recall-explains-spelling-expansion
  =/  result  (search:cj ready (silt ~[0v1]) 'searhable' ~ 1)
  ?>  ?=(%& -.result)
  =/  hits  (need (get:codec p.result 'hits'))
  ?>  ?=([%a ^] hits)
  ;:  weld
      (expect-eq !>('approximate') !>((string:codec i.p.hits 'matchType')))
      (expect-eq !>(`json`[%a ~[[%s 'searchable']]]) !>((need (get:codec i.p.hits 'matchedTerms'))))
      (expect-eq !>('Searchable original evidence.') !>((string:codec i.p.hits 'snippet')))
  ==
++  test-source-chunks-preserve-utf8
  =/  body  (cat 3 (rap 3 (reap 11.999 'a')) 'é end')
  =/  first  (need (chunk:cj body 0))
  =/  rest  (need (chunk:cj body (need next.first)))
  ;:  weld
      (expect-eq !>(body) !>((cat 3 text.first text.rest)))
      (expect-eq !>(~) !>((chunk:cj body 12.000)))
      (expect-eq !>(~) !>((chunk:cj body 99.999)))
  ==
++  test-unset-summary-models-explain-the-defaults
  =/  info  (models-json:cj *summary-models:h)
  ?>  ?=(%o -.info)
  (expect !>(?=([~ %s *] (~(get by p.info) 'note'))))
::
++  test-optional-models-roundtrip-without-secrets
  =/  cfg  *config:h
  =.  cfg  cfg(key 'secret', system 'private', model 'summary-model')
  =/  models=summary-models:h  [`cfg ~]
  =/  decoded  (json-models:cj (models-json:cj models))
  ?>  ?=(^ compaction.decoded)
  ;:  weld
      (expect-eq !>('') !>(key.u.compaction.decoded))
      (expect-eq !>('summary-model') !>(model.u.compaction.decoded))
      (expect-eq !>(~) !>(lcm.decoded))
      %+  expect-eq
        !>(`summary-models:h`*summary-models:h)
      !>((json-models:cj (models-json:cj *summary-models:h)))
  ==
::
++  rich-corpus
  ^-  state:c
  =/  first-log=(list event:h)
    :~  [%tool-completed 'c1' 'web_search' 'Found release notes.']
        [%input-received [0v1 [%acp 'test'] `~zod ~ ~2026.4.10 [%user 'Check release notes.']]]
    ==
  =/  second-log=(list event:h)
    :~  [%llm-completed 0 %stop [1 1] [%assistant 'Confirmed the schedule.' ~]]
        [%input-received [0v2 [%acp 'test'] `~nec ~ ~2026.4.15 [%user 'Confirm the schedule.']]]
    ==
  =/  db  (capture:corpus *state:c 'alpha' first-log)
  =.  db  (capture:corpus db 'beta' second-log)
  |-  ^-  state:c
      ?~  queued.db  db
      $(db (work:corpus db 32 65.536))
::
++  test-filtered-search-cursor-is-filter-and-scope-fenced
  =/  db  rich-corpus
  =/  allowed  ~(key by scopes.db)
  =/  first-page
    (search-filtered:cj db allowed '' [~ ~ ~ `%message ~] ~ ~ 1)
  ?>  ?=(%& -.first-page)
  =/  cursor  (string:codec p.first-page 'cursor')
  =/  wrong-filter
    (search-filtered:cj db allowed '' [~ ~ ~ `%tool ~] ~ `cursor 1)
  =/  same-filter
    (search-filtered:cj db allowed '' [~ ~ ~ `%message ~] ~ `cursor 1)
  ;:  weld
      (expect !>(?=(%| -.wrong-filter)))
      (expect !>(?=(%& -.same-filter)))
  ==
::
++  test-filtered-search-rejects-unauthorized-scope-and-invalid-inputs
  =/  db  rich-corpus
  =/  first-scope  (~(got by names.db) 'alpha')
  =/  second-scope  (~(got by names.db) 'beta')
  =/  denied
    (search-filtered:cj db (silt ~[first-scope]) 'schedule' *search-filter:c `second-scope ~ 16)
  =/  empty-all
    (search-filtered:cj db (silt ~[first-scope]) '' *search-filter:c ~ ~ 16)
  ;:  weld
      (expect !>(?=(%| -.denied)))
      (expect !>(?=(%| -.empty-all)))
  ==
::
++  test-range-read-returns-consecutive-events-within-byte-and-count-bounds
  =/  db  rich-corpus
  =/  scope  (~(got by names.db) 'alpha')
  =/  allowed  (silt ~[scope])
  =/  ok  (read-range:cj db allowed scope 1 2)
  =/  too-wide  (read-range:cj db allowed scope 1 33)
  =/  inverted  (read-range:cj db allowed scope 3 2)
  ?>  ?=(%& -.ok)
  =/  entries  (need (get:codec p.ok 'entries'))
  ?>  ?=(%a -.entries)
  ;:  weld
      (expect-eq !>(2) !>((lent p.entries)))
      (expect !>(?=(%| -.too-wide)))
      (expect !>(?=(%| -.inverted)))
  ==
::
++  test-range-read-requires-scope-authority
  =/  db  rich-corpus
  =/  scope  (~(got by names.db) 'alpha')
  =/  denied  (read-range:cj db ~ scope 1 2)
  (expect !>(?=(%| -.denied)))
::
++  test-conversations-list-respects-authority-date-filters-and-pagination
  =/  db  rich-corpus
  =/  first-scope  (~(got by names.db) 'alpha')
  =/  all-scopes  ~(key by scopes.db)
  =/  scoped  (conversations:cj db (silt ~[first-scope]) ~ ~ 0 16)
  =/  dated
    %:  conversations:cj
      db  all-scopes
      (parse-time:cj '2026-04-12' |)
      ~  0  16
    ==
  =/  paged  (conversations:cj db all-scopes ~ ~ 0 1)
  ?>  &(?=(%& -.scoped) ?=(%& -.dated) ?=(%& -.paged))
  =/  scoped-rows  (need (get:codec p.scoped 'conversations'))
  =/  dated-rows  (need (get:codec p.dated 'conversations'))
  =/  paged-rows  (need (get:codec p.paged 'conversations'))
  ?>  &(?=(%a -.scoped-rows) ?=([%a ^] dated-rows) ?=(%a -.paged-rows))
  ;:  weld
      (expect-eq !>(1) !>((lent p.scoped-rows)))
      (expect-eq !>(1) !>((lent p.dated-rows)))
      (expect-eq !>('beta') !>((string:codec i.p.dated-rows 'sessionId')))
      (expect-eq !>(1) !>((lent p.paged-rows)))
      (expect-eq !>(1) !>((number:codec p.paged 'nextOffset' 0)))
  ==
::
++  test-schema-reports-counts-and-fields-for-permitted-scope
  =/  db  rich-corpus
  =/  first-scope  (~(got by names.db) 'alpha')
  =/  all-scopes  ~(key by scopes.db)
  =/  one  (schema:cj db all-scopes `first-scope)
  =/  all  (schema:cj db all-scopes ~)
  ?>  &(?=(%& -.one) ?=(%& -.all))
  =/  kinds-one  (need (get:codec p.one 'kinds'))
  =/  tools-one  (need (get:codec p.one 'tools'))
  ?>  &(?=(%o -.kinds-one) ?=(%a -.tools-one))
  ;:  weld
      (expect-eq !>(1) !>((number:codec p.one 'scopes' 0)))
      (expect-eq !>(2) !>((number:codec p.one 'eventCount' 0)))
      (expect-eq !>(1) !>((number:codec kinds-one 'tool' 0)))
      (expect-eq !>(1) !>((number:codec kinds-one 'message' 0)))
      (expect-eq !>(1) !>((lent p.tools-one)))
      (expect-eq !>(2) !>((number:codec p.all 'scopes' 0)))
      (expect-eq !>(4) !>((number:codec p.all 'eventCount' 0)))
  ==
::
++  test-schema-rejects-unauthorized-scope
  =/  db  rich-corpus
  =/  first-scope  (~(got by names.db) 'alpha')
  =/  second-scope  (~(got by names.db) 'beta')
  =/  denied  (schema:cj db (silt ~[first-scope]) `second-scope)
  (expect !>(?=(%| -.denied)))
::
++  test-soft-and-fallback-labels-hits-approximate
  =/  db  rich-corpus
  =/  all-scopes  ~(key by scopes.db)
  ::  'release' is only in 'alpha', 'schedule' is only in 'beta': both terms
  ::  exist in the index, so soft-AND fires and must label hits approximate.
  =/  result  (search:cj db all-scopes 'release schedule' ~ 10)
  ?>  ?=(%& -.result)
  =/  hits  (need (get:codec p.result 'hits'))
  ?>  ?=([%a ^] hits)
  (expect-eq !>('approximate') !>((string:codec i.p.hits 'matchType')))
--
