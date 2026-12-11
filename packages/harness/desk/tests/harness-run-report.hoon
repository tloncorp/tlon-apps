/-  h=harness, hh=harness-hand
/+  *test, report=harness-run-report, failure=harness-failure, hl=harness
|%
++  fixture
  ^-  session:h
  =/  config  *config:h
  =.  config
    %=  config  system  'System evidence'  key  'private-key'  headers
        ~[['Authorization' 'private-header']]  model  'test-model'
    ==
  :-  %-  flop
      ^-  (list event:h)
      :~  [%config-replaced (pin:hl config)]
          [%input-received [0v1 [%acp 'owner'] ~ ~ ~2026.10.2 [%user 'First question']]]
          [%context-received 0v1 'Thread evidence']
          [%llm-requested 1 %turn]
          [%llm-reasoning 1 'endpoint' 'test-model' 'private-reasoning']
          :*  %llm-completed  1  %tool-calls  [10 5]
              [%assistant '' ~[['call' 'read_file' '{"path":"notes"}']]]
          ==
          [%tool-requested-2 2 'call' 'read_file']
          [%tool-completed 'call' 'read_file' 'Tool evidence']
          [%llm-requested 2 %turn]
          [%llm-completed 2 %stop [20 8] [%assistant 'First answer' ~]]
          [%input-received [0v2 [%acp 'owner'] ~ ~ ~2026.10.3 [%user 'Second question']]]
          [%llm-requested 3 %turn]
      ==
  4
::
++  field
  |=  [value=json key=@t]
  ^-  json
  ?>  ?=(%o -.value)
  (~(got by p.value) key)
::
++  test-input-boundary-keeps-completed-run-stable
  =/  found  (need (read:report | fixture 0v1 *config:h))
  ;:  weld
      (expect-eq !>(`json`[%s 'completed']) !>((field found 'status')))
      (expect-eq !>(`json`[%s 'First answer']) !>((field found 'reply')))
      (expect-eq !>(`json`[%s 'dispatching']) !>((field (need (read:report | fixture 0v2 *config:h)) 'status')))
      (expect-eq !>(`(unit json)`~) !>((read:report | fixture 0v99 *config:h)))
  ==
::  /new records its reset before its own input, and the reset closes the
::  run before it, so that run still reports its reply.
::
++  test-a-context-reset-keeps-the-completed-run-before-it-stable
  =/  base=session:h  fixture
  =/  completed  (slag 2 log.base)
  =/  log=(list event:h)
    :*  [%command-completed 0v3 'new' 'New session started.']
        [%input-received [0v3 [%acp 'owner'] ~ ~ ~2026.10.3 [%user '/new']]]
        [%context-reset ~]
        completed
    ==
  =/  found  (need (read:report | [log 4] 0v1 *config:h))
  =/  new  (need (read:report | [log 4] 0v3 *config:h))
  ;:  weld
      (expect-eq !>(`json`[%s 'completed']) !>((field found 'status')))
      (expect-eq !>(`json`[%s 'First answer']) !>((field found 'reply')))
      (expect-eq !>(`json`[%s 'completed']) !>((field new 'status')))
      (expect-eq !>(`json`[%s 'New session started.']) !>((field new 'reply')))
  ==
::
++  test-context-uses-first-dispatch-and-excludes-transport-secrets
  =/  found  (need (read:report | fixture 0v1 *config:h))
  =/  context  (field found 'context')
  =/  sources  (field context 'sources')
  ?>  ?=(%a -.sources)
  =/  previews  (turn p.sources |=(value=json (field value 'preview')))
  =/  contains
    |=  text=@t
    (lien previews |=(value=json =(value [%s text])))
  ;:  weld
      (expect !>((contains 'System evidence')))
      (expect !>((contains 'Thread evidence')))
      (expect !>(!(contains 'Tool evidence')))
      (expect !>(!(contains 'private-reasoning')))
      (expect !>(!(contains 'private-key')))
      (expect !>(!(contains 'private-header')))
  ==
::
++  test-tool-detail-and-unknown-timing
  =/  found  (need (read:report | fixture 0v1 *config:h))
  =/  tools  (field found 'tools')
  =/  runs  (field tools 'runs')
  ?>  ?=([%a ^] runs)
  ;:  weld
      (expect-eq !>(`json`[%n '1']) !>((field tools 'callCount')))
      (expect-eq !>(`json`[%s 'Tool evidence']) !>((field i.p.runs 'resultSummary')))
      (expect-eq !>(`json`~) !>((field i.p.runs 'durationMs')))
      (expect-eq !>(`json`~) !>((field (field found 'lifecycle') 'completedAt')))
  ==
::
++  test-provider-error-does-not-export-echoed-secrets
  =/  session  fixture
  =/  raw  'http error 401: private-key private-header private-provider-body'
  =.  log.session  [[%llm-failed 3 raw] log.session]
  =/  found  (need (read:report | session 0v2 *config:h))
  (expect-eq !>(`json`[%s (public-message:failure raw)]) !>((field found 'error')))
::
::  The Tlon hand abandons a failure notice for a channel message that did
::  not mention the bot; the run still reports its error.
::
++  test-an-abandoned-failure-notice-keeps-the-error
  =/  session  fixture
  =/  raw  'http error 400: unsupported option'
  =.  log.session  [[%llm-failed 3 raw] log.session]
  =/  text  (public-message:failure raw)
  =/  =publication:hh
    [0v2 'room' 'tlon' 'chat/~lux/test' 'room' %failure text %abandoned 'harness-tlon' '' ~]
  =/  found  (with-delivery:report (need (read:report | session 0v2 *config:h)) `publication)
  ;:  weld
      (expect-eq !>(`json`[%s 'error']) !>((field found 'status')))
      (expect-eq !>(`json`[%s text]) !>((field found 'error')))
      (expect-eq !>(`json`[%s 'abandoned']) !>((field (field found 'delivery') 'status')))
  ==
::
::  The receipt that settled a run's publication is its end: a delivered
::  reply counts one message, and an undelivered run counts none.
::
++  test-a-settled-delivery-dates-the-run-and-counts-its-message
  =/  base  (need (read:report | fixture 0v1 *config:h))
  =/  =publication:hh
    :*  0v1  'room'  'tlon'  'dm/~lux'  'room'  %reply  'First answer'  %delivered
        'harness-tlon'  '~zod/~2026.10.2..00.00.05'
        :~  [~2026.10.2..00.00.05 %delivered 'harness-tlon' '~zod/~2026.10.2..00.00.05']
            [~2026.10.2..00.00.01 %claimed 'harness-tlon' '']
        ==
    ==
  =/  delivered  (field (with-delivery:report base `publication) 'lifecycle')
  =/  pending  (field (with-delivery:report base `publication(status %claimed)) 'lifecycle')
  ;:  weld
      (expect-eq !>(`json`[%n '5000']) !>((field delivered 'durationMs')))
      (expect-eq !>(`json`[%n '1']) !>((field delivered 'deliveredMessageCount')))
      (expect-eq !>(`json`~) !>((field pending 'durationMs')))
      (expect-eq !>(`json`[%n '0']) !>((field pending 'deliveredMessageCount')))
  ==
::
::  A run settled silent is final as no_reply, with no reply and no error,
::  whichever way its provider reported no text.
::
++  test-a-silent-run-reports-no-reply-with-no-reply-text-or-error
  =/  said  fixture
  =.  log.said  [[%llm-completed 3 %stop [5 2] [%assistant 'NO_REPLY' ~]] log.said]
  =/  empty  fixture
  =.  log.empty  [[%llm-failed 3 empty-answer:hl] log.empty]
  =/  quiet  (need (read:report & said 0v2 *config:h))
  =/  stopped  (need (read:report & empty 0v2 *config:h))
  ;:  weld
      (expect-eq !>(`json`[%s 'no_reply']) !>((field quiet 'status')))
      (expect-eq !>(`json`~) !>((field quiet 'reply')))
      (expect-eq !>(`json`[%s 'no_reply']) !>((field stopped 'status')))
      (expect-eq !>(`json`~) !>((field stopped 'error')))
      (expect-eq !>(`json`[%s 'NO_REPLY']) !>((field (need (read:report | said 0v2 *config:h)) 'reply')))
      (expect-eq !>(`json`[%s 'error']) !>((field (need (read:report | empty 0v2 *config:h)) 'status')))
  ==
::
++  test-recent-page-uses-immutable-cursor
  =/  page  (recent:report fixture ~)
  =/  runs  (field page 'runs')
  ?>  ?=([%a ^] runs)
  =/  older  (recent:report fixture `11)
  =/  older-runs  (field older 'runs')
  ?>  ?=([%a ^] older-runs)
  ;:  weld
      (expect-eq !>(`json`[%s '0v2']) !>((field i.p.runs 'lensId')))
      (expect-eq !>(`json`[%s '0v1']) !>((field i.p.older-runs 'lensId')))
  ==
::
++  test-reused-tool-id-keeps-results-in-their-exchange
  =/  session  fixture
  =.  log.session
    %-  flop
    ^-  (list event:h)
    :~  [%input-received [0v1 [%acp 'owner'] ~ ~ ~2026.10.2 [%user 'Question']]]
        [%llm-requested 1 %turn]
        [%llm-completed 1 %tool-calls [0 0] [%assistant '' ~[['call' 'read' '{}']]]]
        [%tool-completed 'call' 'read' 'First result']
        [%llm-requested 2 %turn]
        [%llm-completed 2 %tool-calls [0 0] [%assistant '' ~[['call' 'read' '{}']]]]
        [%tool-completed 'call' 'read' 'error: Second result']
    ==
  =/  tools  (field (need (read:report | session 0v1 *config:h)) 'tools')
  =/  runs  (field tools 'runs')
  ?>  ?=([%a [* * ~]] runs)
  ;:  weld
      (expect-eq !>(`json`[%s 'First result']) !>((field i.p.runs 'resultSummary')))
      (expect-eq !>(`json`[%s 'error']) !>((field i.t.p.runs 'status')))
      (expect-eq !>(`json`[%n '2']) !>((field i.t.p.runs 'callIndex')))
      (expect !>(!=((field i.p.runs 'id') (field i.t.p.runs 'id'))))
  ==
::
++  test-missing-tool-receipt-cannot-borrow-reused-id-result
  =/  session  fixture
  =.  log.session
    %-  flop
    ^-  (list event:h)
    :~  [%input-received [0v1 [%acp 'owner'] ~ ~ ~2026.10.2 [%user 'Question']]]
        [%llm-requested 1 %turn]
        [%llm-completed 1 %tool-calls [0 0] [%assistant '' ~[['call' 'read' '{}']]]]
        [%llm-requested 2 %turn]
        [%llm-completed 2 %tool-calls [0 0] [%assistant '' ~[['call' 'read' '{}']]]]
        [%tool-completed 'call' 'read' 'Second result']
    ==
  =/  tools  (field (need (read:report | session 0v1 *config:h)) 'tools')
  =/  runs  (field tools 'runs')
  ?>  ?=([%a [* * ~]] runs)
  ;:  weld
      (expect-eq !>(`json`~) !>((field i.p.runs 'resultSummary')))
      (expect-eq !>(`json`[%s 'Second result']) !>((field i.t.p.runs 'resultSummary')))
  ==
::
++  test-tool-projection-is-bounded-with-complete-count
  =/  session  fixture
  =/  calls=(list tool-call:h)
    %+  turn  (gulf 1 13)
    |=(index=@ud [(scot %ud index) 'read' '{}'])
  =.  log.session
    %-  flop
    ^-  (list event:h)
    :~  [%input-received [0v1 [%acp 'owner'] ~ ~ ~2026.10.2 [%user 'Question']]]
        [%llm-requested 1 %turn]
        [%llm-completed 1 %tool-calls [0 0] [%assistant '' calls]]
    ==
  =/  found  (need (read:report | session 0v1 *config:h))
  =/  tools  (field found 'tools')
  =/  runs  (field tools 'runs')
  =/  called  (field tools 'called')
  ?>  ?=(%a -.runs)
  ?>  ?=(%a -.called)
  ;:  weld
      (expect-eq !>(`json`[%n '13']) !>((field tools 'callCount')))
      (expect-eq !>(`json`[%b &]) !>((field found 'truncated')))
      (expect-eq !>(12) !>((lent p.runs)))
      (expect-eq !>(12) !>((lent p.called)))
  ==
::
++  test-context-lens-uses-routed-and-resolved-system-instructions
  =/  suffix=@t  'This session is a Tlon conversation with ~zod at dm/~zod.'
  =/  routed-cfg  *config:h
  =.  routed-cfg  routed-cfg(model 'test-model', system (rap 3 'Routed defaults' '\0a\0a' suffix ~))
  =/  later-defaults  *config:h
  =.  later-defaults  later-defaults(model 'test-model', system 'Later defaults')
  =/  session=session:h
    :-  %-  flop
        ^-  (list event:h)
        :~  [%config-replaced [~ | '' ~[%tlon]]]
            [%prompt-suffix suffix]
            [%input-received [0v1 [%acp 'owner'] ~ ~ ~2026.10.2 [%user 'Dispatched']]]
            [%llm-requested 1 %turn]
            [%llm-routed 1 routed-cfg]
            [%llm-completed 1 %stop [10 5] [%assistant 'Done' ~]]
            [%input-received [0v2 [%acp 'owner'] ~ ~ ~2026.10.3 [%user 'Undispatched']]]
        ==
    2
  =/  system-preview
    |=  id=input-id:h
    ^-  json
    =/  found  (need (read:report | session id later-defaults))
    =/  sources  (field (field found 'context') 'sources')
    ?>  ?=([%a ^] sources)
    (field i.p.sources 'preview')
  ;:  weld
      %+  expect-eq
        !>(`json`[%s (rap 3 'Routed defaults' '\0a\0a' suffix ~)])
      !>((system-preview 0v1))
      %+  expect-eq
        !>(`json`[%s (rap 3 'Later defaults' '\0a\0a' suffix ~)])
      !>((system-preview 0v2))
  ==
--
