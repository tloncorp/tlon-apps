::  Real local tool execution through the head, with provider-wire fixtures.
/-  h=harness, *harness-store, renew=harness-oauth
/+  hs=harness-session, *test-agent, policy=harness-defaults, hl=harness, w=harness-provider-wire, hp=harness-provider,
    hj=harness-json
/=  head  /app/harness
/=  fixture  /tests/harness-provider-continuation
/=  guards  /tests/harness-failure
/=  observed  /tests/harness-observe
|%
::  Load saved state as ~zod; every scry answers %.n, as the old sandbox did.
::
++  setup
  |=  [now=@da saved=current-state]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now now)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::
++  test-chat-and-native-tools-preserve-continuations-through-reload
  %-  zing
  %+  turn  `(list @t)`~[native:fixture router:fixture 'https://example.test/v1/chat/completions']
  |=(url=@t (eval-mare (exchange url)))
++  requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn
    cards
  |=  c=card
  ^-((unit http-card:renew) ?:(?=([%pass [%llm *] %arvo %i %request *] c) `c ~))
++  test-failed-history-retries-with-valid-utf8-without-repeating-tools
  (eval-mare retry-text)
++  retry-text
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  builtin-config:policy
  =.  cfg
    %=  cfg  url  'https://chatgpt.com/backend-api/codex/responses'  model  'fixture'  tools
        ~[%web]  key  ''
    ==
  =/  broken=@t  (cat 3 (end [3 2] '🐛') ' ...(truncated)')
  =/  log=(list event:h)
    :~  [%llm-failed 1 'http error 400: Bad Request']
        [%llm-requested 1 %turn]
        [%tool-completed 'fetch' 'http_fetch' broken]
        [%tool-requested 'fetch' 'http_fetch']
        :*  %llm-completed  0  %tool-calls  [0 0]
            [%assistant '' ~[['fetch' 'http_fetch' '{"url":"https://example.com"}']]]
        ==
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Read this page']]
        [%config-replaced (pin:hl cfg)]
    ==
  =/  saved=current-state  *current-state
  =.  saved
    %=  saved  local-mcp-seen  1  provider-keys  (my ~[['openai-device' 'fixture-token']])  sessions
        (my ~[['fixture' [log 2]]])
    ==
  ;<  ~  bind:m  (setup ~2026.9.29 saved)
  ;<  retried=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'fixture']))
  ;<  retained=current-state  bind:m  get-state
  =/  sent  (requests retried)
  =/  raw  q:(need body.request:(snag 0 sent))
  =/  input  (need (get:w (body (snag 0 sent)) 'input'))
  ?>  ?=(%a -.input)
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ;<  ~  bind:m  (ex-equal !>((sune:de:json:html raw)) !>(&))
  ;<  ~  bind:m
    (ex-equal !>((get:w (rear p.input) 'output')) !>(`[%s '�� ...(truncated)']))
  ;<  ~  bind:m
    %+  ex-equal
      !>(items:(play:hl log:(~(got by sessions.retained) 'fixture')))
    !>(items:(play:hl log))
  %+  ex-equal
    !>(!(lien retried |=(c=card ?=([%pass [%tool-2 *] %arvo %i %request *] c))))
  !>(&)
++  body
  |=  c=http-card:renew
  (need (de:json:html q:(need body.request.c)))
++  exchange
  |=  url=@t
  =/  m  (mare ,~)
  ^-  form:m
  =/  native=?  =(url native:fixture)
  =/  saved=current-state  *current-state
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(url url, model 'fixture-model', tools ~, key 'fixture-key')
  =.  saved
    %=  saved  defaults  cfg  local-mcp-seen  1  sessions
        (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]])
    ==
  ;<  ~  bind:m  (setup ~2026.9.24 saved)
  ;<  sent=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'fixture' 'What time is it?']))
  =/  first  (snag 0 (requests sent))
  =/  raw  ?:(native native-stream:fixture chat-stream:fixture)
  =/  response=client-response:iris
    [%finished [200 ~] `['text/event-stream' (as-octs:mimes:html raw)]]
  ;<  executed=(list card)  bind:m  (do-arvo wire.first [%iris %http-response response])
  =/  next  (snag 0 (requests executed))
  =/  messages  (need (get:w (body next) 'messages'))
  ?>  ?=(%a -.messages)
  =/  assistant  (snag ?:(native 1 2) p.messages)
  =/  fields  (need (de:json:html (continuation:hp url raw)))
  ?>  ?=(%o -.fields)
  ::  Reload a fresh head from the saved state before the final reply lands.
  ;<  *  bind:m  (do-load head ~)
  ;<  restored=current-state  bind:m  get-state
  =/  view  (resolve-view:hs (play:hl log:(~(got by sessions.restored) 'fixture')) defaults.restored)
  =/  final-text
    ?:  native
      '{"type":"message","role":"assistant","content":[{"type":"text","text":"Done."}],"stop_reason":"end_turn","usage":{"input_tokens":4,"output_tokens":2}}'
    '{"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"Done."}}],"usage":{"prompt_tokens":4,"completion_tokens":2}}'
  =/  final=client-response:iris
    [%finished [200 ~] `['application/json' (as-octs:mimes:html final-text)]]
  ;<  *  bind:m  (do-arvo wire.next [%iris %http-response final])
  ;<  retained=current-state  bind:m  get-state
  =/  v  (play:hl log:(~(got by sessions.retained) 'fixture'))
  =/  display  (need (get:w (view-json:hj view) 'items'))
  ?>  ?=(%a -.display)
  ;<  ~  bind:m  (ex-equal !>(url.request.next) !>(url))
  ;<  ~  bind:m
    %+  ex-equal
      !>((levy ~(tap by p.fields) |=([key=@t value=json] =(`value (get:w assistant key)))))
    !>(&)
  ;<  ~  bind:m
    %+  ex-equal
      !>((get:w (body next) 'messages'))
    !>((get:w (payload:hp (identify:hp view %turn ~zod ~ |) %turn ~) 'messages'))
  ;<  ~  bind:m  (ex-equal !>((lent p.display)) !>(3))
  ;<  ~  bind:m
    (ex-equal !>((lien items.view |=(it=item:h &(?=(%tool -.it) !=('' body.it))))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((rear items.v)) !>(`item:h`[%assistant 'Done.' ~]))
  ;<  ~  bind:m  (ex-equal !>(pending.v) !>(~))
  (ex-equal !>(total.v) !>(?:(native [37 7] [4 2])))
::  The note a request at the step limit ends with.
::
++  last-note
  'You have reached the step limit for this turn and cannot call more tools. Write your final answer now from what you have gathered. Say plainly what is unfinished or unverified.'
++  limit-url  'https://example.test/v1/chat/completions'
++  limit-config
  ^-  config:h
  =/  cfg  builtin-config:policy
  cfg(url limit-url, model 'fixture-model', tools ~[%web], key 'fixture-key')
::  A turn one step short of the limit, newest event first: every earlier
::  answer called current_time and has its result, and the request for the
::  last step is in flight.
::
++  limit-log
  ^-  (list event:h)
  =/  last  (dec max-steps:hl)
  :*  [%llm-routed last limit-config]
      [%llm-requested last %turn]
      %+  weld  (rounds:guards last 'current_time' 'ok')
      `(list event:h)`~[[%config-replaced (pin:hl limit-config)]]
  ==
::  A chat completion: .text, and a current_time call with ID .call if given.
::
++  chat-reply
  |=  [text=@t call=(unit @t)]
  ^-  client-response:iris
  =/  calls=json
    :-  %a
    ?~  call  ~
    :_  ~
    %-  pairs:enjs:format
    :~  ['id' %s u.call]
        ['type' %s 'function']
        ['function' (pairs:enjs:format ~[['name' %s 'current_time'] ['arguments' %s '{}']])]
    ==
  =/  message
    (pairs:enjs:format ~[['role' %s 'assistant'] ['content' %s text] ['tool_calls' calls]])
  =/  reply=json
    %-  pairs:enjs:format
    :~  :-  'choices'
        :-  %a
        :_  ~
        %-  pairs:enjs:format
        ~[['finish_reason' %s ?~(call 'stop' 'tool_calls')] ['message' message]]
        ['usage' (pairs:enjs:format ~[['prompt_tokens' (numb:enjs:format 4)] ['completion_tokens' (numb:enjs:format 2)]])]
    ==
  [%finished [200 ~] `['application/json' (as-octs:mimes:html (en:json:html reply))]]
++  limit-wire
  ^-  wire
  [%llm 'fixture' (scot %ud (dec max-steps:hl)) %turn ~]
::  The last step's tool round is followed by one more request, which keeps
::  the tools, lets the model call none, and ends with the note. Its text
::  answer is delivered, with no halt, and the next turn carries no note.
::
++  test-a-turn-at-the-step-limit-is-asked-for-a-final-answer
  (eval-mare at-the-limit)
::  Load the turn one step short of the limit and answer its request with a
::  tool call; the head runs it and sends the last step's request.
::
++  to-the-limit
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  ;<  ~  bind:m  (limit-loaded limit-log max-steps:hl)
  ;<  ran=(list card)  bind:m
    (do-arvo limit-wire [%iris %http-response (chat-reply '' `'last')])
  =/  sent  (requests ran)
  ?>  ?=([* ~] sent)
  (pure:m i.sent)
::  Load .log, whose next request is .next, as the fixture conversation on
::  the limit's configuration.
::
++  limit-loaded
  |=  [log=(list event:h) next=@ud]
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved=current-state  *current-state
  =.  saved
    %=  saved  defaults  limit-config  local-mcp-seen  1  sessions
        (my ~[['fixture' [log next]]])
    ==
  ;<  ~  bind:m  (setup ~2026.12.4 saved)
  ::  The logs agent is running, so the telemetry tests see its records.
  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
::  Whether .c is a request at a turn's last step: no tool may be called and
::  the note comes last.
::
++  is-last
  |=  c=http-card:renew
  ^-  ?
  =/  messages  (need (get:w (body c) 'messages'))
  ?>  ?=(%a -.messages)
  ?&  =(`[%s 'none'] (get:w (body c) 'tool_choice'))
      =(last-note (str:w (rear p.messages) 'content'))
  ==
++  fixture-log
  =/  m  (mare ,(list event:h))
  ^-  form:m
  ;<  saved=current-state  bind:m  get-state
  (pure:m log:(~(got by sessions.saved) 'fixture'))
++  at-the-limit
  =/  m  (mare ,~)
  ^-  form:m
  ;<  last=http-card:renew  bind:m  to-the-limit
  =/  final  (body last)
  =/  messages  (need (get:w final 'messages'))
  ?>  ?=(%a -.messages)
  ;<  ~  bind:m  (ex-equal !>((get:w final 'tool_choice')) !>(`(unit json)``[%s 'none']))
  ;<  ~  bind:m  (ex-equal !>(?=([~ %a ^] (get:w final 'tools'))) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>((rear p.messages))
    !>((pairs:enjs:format ~[['role' %s 'user'] ['content' %s last-note]]))
  =/  result  (snag (sub (lent p.messages) 2) p.messages)
  ;<  ~  bind:m
    (ex-equal !>([(str:w result 'role') (str:w result 'tool_call_id')]) !>(['tool' 'last']))
  ;<  *  bind:m
    (do-arvo wire.last [%iris %http-response (chat-reply 'Here is what I found.' ~)])
  ;<  log=(list event:h)  bind:m  fixture-log
  =/  v  (play:hl log)
  ;<  ~  bind:m  (ex-equal !>((rear items.v)) !>(`item:h`[%assistant 'Here is what I found.' ~]))
  ;<  ~  bind:m  (ex-equal !>((lien log |=(e=event:h ?=(%halted -.e)))) !>(|))
  ;<  ~  bind:m
    (ex-equal !>((outcome:hl v)) !>(`(unit outcome:h)``[%reply 'Here is what I found.']))
  ;<  next=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'fixture' 'Thanks.']))
  =/  later  (body (snag 0 (requests next)))
  =/  again  (need (get:w later 'messages'))
  ?>  ?=(%a -.again)
  ;<  ~  bind:m  (ex-equal !>((get:w later 'tool_choice')) !>(`(unit json)`~))
  %+  ex-equal
    !>((lien p.again |=(message=json =(last-note (str:w message 'content')))))
  !>(|)
::  Calls in the last step's answer are refused without being run, deferred
::  ones included, and the loop guard halts the turn.
::
++  test-calls-at-the-last-step-are-refused-and-the-turn-halts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  last=http-card:renew  bind:m  to-the-limit
  =/  answer=client-response:iris
    :*  %finished  [200 ~]  ~  'application/json'
        %-  as-octs:mimes:html
        '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"","tool_calls":[{"id":"fetch","type":"function","function":{"name":"http_fetch","arguments":"{\\"url\\":\\"https://example.com\\"}"}},{"id":"time","type":"function","function":{"name":"current_time","arguments":"{}"}}]}}],"usage":{"prompt_tokens":4,"completion_tokens":2}}'
    ==
  ;<  cards=(list card)  bind:m  (do-arvo wire.last [%iris %http-response answer])
  ;<  log=(list event:h)  bind:m  fixture-log
  =/  results
    %+  murn  log
    |=(e=event:h ?.(&(?=(%tool-completed -.e) |(=('time' call-id.e) =('fetch' call-id.e))) ~ `[call-id.e body.e]))
  =/  refused  'rejected: this turn reached its step limit, so the call was not run'
  ;<  ~  bind:m  (ex-equal !>(results) !>(~[['time' refused] ['fetch' refused]]))
  ;<  ~  bind:m  (ex-equal !>((lien log |=(e=event:h ?=(?(%tool-requested %tool-requested-2) -.e)))) !>(|))
  ;<  ~  bind:m  (ex-equal !>((requests cards)) !>(~))
  ;<  ~  bind:m
    (ex-equal !>((lien cards |=(c=card ?=([%pass [%tool-2 *] *] c)))) !>(|))
  =/  reason  (outcome:hl (play:hl log))
  ?>  ?=([~ %failure *] reason)
  (ex-equal !>((guarded:hl reason.u.reason)) !>(&))
::  The head's Retry of a failed last-step request sends it again as a last
::  step.
::
++  test-a-retried-last-step-is-still-the-last-step
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  last=http-card:renew  bind:m  to-the-limit
  =/  failed=client-response:iris
    [%finished [500 ~] `['application/json' (as-octs:mimes:html '{"error":"down"}')]]
  ;<  *  bind:m  (do-arvo wire.last [%iris %http-response failed])
  ;<  retried=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'fixture']))
  =/  again  (requests retried)
  ;<  ~  bind:m  (ex-equal !>((lent again)) !>(1))
  (ex-equal !>((is-last (snag 0 again))) !>(&))
::  A message sent while the last step's request is in flight starts the
::  count again, so calls in that answer run and the next request may call
::  tools.
::
++  test-input-during-the-last-step-releases-the-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  last=http-card:renew  bind:m  to-the-limit
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%send 'fixture' 'Also check the date.']))
  ;<  ran=(list card)  bind:m
    (do-arvo wire.last [%iris %http-response (chat-reply '' `'after')])
  ;<  log=(list event:h)  bind:m  fixture-log
  =/  result
    %+  murn  log
    |=(e=event:h ?.(&(?=(%tool-completed -.e) =('after' call-id.e)) ~ `body.e))
  =/  next  (requests ran)
  ;<  ~  bind:m  (ex-equal !>((lent result)) !>(1))
  ;<  ~  bind:m  (ex-equal !>((is-error:hl (snag 0 result))) !>(|))
  ;<  ~  bind:m  (ex-equal !>((lent next)) !>(1))
  (ex-equal !>((get:w (body (snag 0 next)) 'tool_choice')) !>(`(unit json)`~))
::  A last-step answer that is empty, blank, only reasoning or cut off at its
::  output limit is handled as such an answer always is on a streamed chat
::  route: an empty or reasoning-only answer fails as the empty answer, a
::  blank or cut-off one is the reply. The loop guard does not halt the turn.
::
++  test-odd-last-step-answers-are-handled-as-always
  =/  cases=(list [body=@t outcome=(unit outcome:h)])
    :~  :-  'data: {"choices":[{"delta":{"content":""},"finish_reason":"stop"}]}\0a\0adata: [DONE]\0a\0a'
        `[%failure empty-answer:hl]
        :-  'data: {"choices":[{"delta":{"content":"  "},"finish_reason":"stop"}]}\0a\0adata: [DONE]\0a\0a'
        `[%reply '  ']
        :-  'data: {"choices":[{"delta":{"reasoning":"Thinking."}}]}\0a\0adata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\0a\0adata: [DONE]\0a\0a'
        `[%failure empty-answer:hl]
        :-  'data: {"choices":[{"delta":{"content":"Partial"},"finish_reason":"length"}]}\0a\0adata: [DONE]\0a\0a'
        `[%reply 'Partial']
    ==
  %-  zing
  %+  turn  cases
  |=  [answer=@t expected=(unit outcome:h)]
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  last=http-card:renew  bind:m  to-the-limit
  ;<  *  bind:m
    %+  do-arvo  wire.last
    [%iris %http-response [%finished [200 ~] `['text/event-stream' (as-octs:mimes:html answer)]]]
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m  (ex-equal !>((lien log |=(e=event:h ?=(%halted -.e)))) !>(|))
  (ex-equal !>(expected) !>((outcome:hl (play:hl log))))
::  Telemetry tells a turn that ended past the step limit from any other:
::  the last step's answer is the 49th, and every record that ends the turn
::  there says so. A last step that failed or was cancelled is at the limit
::  with 48 answers; a compaction or a running tool after the 48th is not.
::  Retry continues the count and a new input starts it again.
::
++  test-telemetry-tells-a-turn-that-ended-at-the-step-limit
  ;:  weld
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  last=http-card:renew  bind:m  to-the-limit
    ;<  done=(list card)  bind:m
      (do-arvo wire.last [%iris %http-response (chat-reply 'Here is what I found.' ~)])
    (ex-equal !>((progress-of:observed 'harness.turn.completed' done)) !>(~[[49 & |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  last=http-card:renew  bind:m  to-the-limit
    =/  cut=@t
      'data: {"choices":[{"delta":{"content":"Partial"},"finish_reason":"length"}]}\0a\0adata: [DONE]\0a\0a'
    ;<  done=(list card)  bind:m
      %+  do-arvo  wire.last
      [%iris %http-response [%finished [200 ~] `['text/event-stream' (as-octs:mimes:html cut)]]]
    =/  records  (told:observed done)
    ?>  ?=([* ~] records)
    ;<  ~  bind:m  (ex-equal !>((~(got by fields.i.records) 'stop')) !>(`json`[%s 'length']))
    (ex-equal !>((progress-of:observed 'harness.turn.completed' done)) !>(~[[49 & |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  last=http-card:renew  bind:m  to-the-limit
    ;<  halted=(list card)  bind:m
      (do-arvo wire.last [%iris %http-response (chat-reply '' `'late')])
    =/  names  (turn (told:observed halted) |=([name=@t *] name))
    ;<  ~  bind:m  (ex-equal !>(names) !>(`(list @t)`~['harness.turn.halted']))
    (ex-equal !>((progress-of:observed 'harness.turn.halted' halted)) !>(~[[49 & |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  last=http-card:renew  bind:m  to-the-limit
    ;<  halted=(list card)  bind:m  (do-arvo wire.last [%iris %http-response four-calls])
    ;<  log=(list event:h)  bind:m  fixture-log
    =/  reason  (outcome:hl (play:hl log))
    ?>  ?=([~ %failure *] reason)
    =/  guard  'loop guard: 4 tool calls'
    ;<  ~  bind:m  (ex-equal !>((end [3 (met 3 guard)] reason.u.reason)) !>(guard))
    (ex-equal !>((progress-of:observed 'harness.turn.halted' halted)) !>(~[[49 & |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  last=http-card:renew  bind:m  to-the-limit
    =/  down=client-response:iris
      [%finished [500 ~] `['application/json' (as-octs:mimes:html '{"error":"down"}')]]
    ;<  failed=(list card)  bind:m  (do-arvo wire.last [%iris %http-response down])
    ;<  retried=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'fixture']))
    =/  again  (snag 0 (requests retried))
    ;<  done=(list card)  bind:m
      (do-arvo wire.again [%iris %http-response (chat-reply 'Here is what I found.' ~)])
    ;<  ~  bind:m
      (ex-equal !>((progress-of:observed 'harness.inference.failed' failed)) !>(~[[48 & |]]))
    (ex-equal !>((progress-of:observed 'harness.turn.completed' done)) !>(~[[49 & |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  last=http-card:renew  bind:m  to-the-limit
    ;<  cancelled=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'fixture']))
    (ex-equal !>((progress-of:observed 'harness.turn.cancelled' cancelled)) !>(~[[48 & |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (limit-loaded limit-log max-steps:hl)
    ;<  ran=(list card)  bind:m  (do-arvo limit-wire [%iris %http-response fetch-call])
    ;<  ~  bind:m  (ex-equal !>((requests ran)) !>(~))
    ;<  cancelled=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'fixture']))
    (ex-equal !>((progress-of:observed 'harness.turn.cancelled' cancelled)) !>(~[[48 | |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (limit-loaded compacting-log +(max-steps:hl))
    =/  down=client-response:iris
      [%finished [500 ~] `['application/json' (as-octs:mimes:html '{"error":"down"}')]]
    ;<  failed=(list card)  bind:m  (do-arvo compacting-wire [%iris %http-response down])
    (ex-equal !>((progress-of:observed 'harness.compaction.failed' failed)) !>(~[[48 | |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (limit-loaded compacting-log +(max-steps:hl))
    ;<  cancelled=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'fixture']))
    (ex-equal !>((progress-of:observed 'harness.turn.cancelled' cancelled)) !>(~[[48 | |]]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  last=http-card:renew  bind:m  to-the-limit
    ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%send 'fixture' 'Also check the date.']))
    ;<  ran=(list card)  bind:m
      (do-arvo wire.last [%iris %http-response (chat-reply '' `'after')])
    =/  next  (snag 0 (requests ran))
    ;<  done=(list card)  bind:m
      (do-arvo wire.next [%iris %http-response (chat-reply 'It is the fourth.' ~)])
    ::  Only conversation records carry progress; the tool's trace span does not.
    =/  progressed
      (skim (told:observed ran) |=([* fields=(map @t json)] (~(has by fields) 'steps')))
    ;<  ~  bind:m  (ex-equal !>(progressed) !>(~))
    (ex-equal !>((progress-of:observed 'harness.turn.completed' done)) !>(~[[2 | |]]))
  ==
::  The 48th answer with a deferred call, so its tool is still running and
::  no last-step request is in flight.
::
++  fetch-call
  ^-  client-response:iris
  :*  %finished  [200 ~]  ~  'application/json'
      %-  as-octs:mimes:html
      '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"","tool_calls":[{"id":"fetch","type":"function","function":{"name":"http_fetch","arguments":"{\\"url\\":\\"https://example.com\\"}"}}]}}],"usage":{"prompt_tokens":4,"completion_tokens":2}}'
  ==
::  48 answers, each with its tool result, and a compaction request in
::  flight rather than the last step.
::
++  compacting-log
  ^-  (list event:h)
  :*  [%llm-routed max-steps:hl limit-config]
      [%llm-requested max-steps:hl %compaction]
      %+  weld  (rounds:guards max-steps:hl 'current_time' 'ok')
      `(list event:h)`~[[%config-replaced (pin:hl limit-config)]]
  ==
++  compacting-wire
  ^-  wire
  [%llm 'fixture' (scot %ud max-steps:hl) %compaction ~]
::  An answer at the last step with four calls, all refused, so the failed
::  calls guard is the one that halts the turn.
::
++  four-calls
  ^-  client-response:iris
  =/  call
    |=  id=@t
    %-  pairs:enjs:format
    :~  ['id' %s id]
        ['type' %s 'function']
        ['function' (pairs:enjs:format ~[['name' %s 'current_time'] ['arguments' %s '{}']])]
    ==
  =/  message
    %-  pairs:enjs:format
    :~  ['role' %s 'assistant']
        ['content' %s '']
        ['tool_calls' %a (turn `(list @t)`~['a' 'b' 'c' 'd'] call)]
    ==
  =/  reply=json
    %-  pairs:enjs:format
    :~  ['choices' %a ~[(pairs:enjs:format ~[['finish_reason' %s 'tool_calls'] ['message' message]])]]
        ['usage' (pairs:enjs:format ~[['prompt_tokens' (numb:enjs:format 4)] ['completion_tokens' (numb:enjs:format 2)]])]
    ==
  [%finished [200 ~] `['application/json' (as-octs:mimes:html (en:json:html reply))]]
--
