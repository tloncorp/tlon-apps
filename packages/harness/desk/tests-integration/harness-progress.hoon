::  Progress checks through the head: model and decision requests are
::  captured separately and answered in either order.
/-  h=harness, l=logs, *harness-store, renew=harness-oauth
/+  *test-agent, policy=harness-defaults, hl=harness, w=harness-provider-wire
/=  head  /app/harness
/=  continuation  /tests-integration/harness-provider-continuation
/=  default-model  /tests-integration/harness-default-model
|%
++  router  'https://openrouter.ai/api/v1/chat/completions'
++  routed
  ^-  config:h
  =/  cfg  builtin-config:policy
  cfg(url router, model 'fixture-model', tools ~[%web], key '')
++  keyed  (my ~[['openrouter' 'fixture-key']])
++  request-text  'Audit the catalog.'
++  refused  'rejected: this turn reached its step limit, so the call was not run'
::  .count answers after one input, newest event first, each calling
::  current_time and getting its result, and the request for the next
::  answer in flight
::
++  turn-log
  |=  [count=@ud =config:h]
  ^-  (list event:h)
  =/  log=(list event:h)
    :~  [%input-received [0v1 [%poke ~zod] `~zod ~ ~2026.12.4 [%user request-text]]]
        [%config-replaced (pin:hl config)]
    ==
  =/  n=@ud  0
  |-  ^-  (list event:h)
  ?:  =(n count)  [[%llm-routed n config] [%llm-requested n %turn] log]
  =/  id  (cat 3 'r' (scot %ud n))
  %=  $
    n  +(n)
    log
      :*  [%tool-completed id 'current_time' 'ok']
          [%llm-completed n %tool-calls [0 0] [%assistant '' ~[[id 'current_time' '{}']]]]
          [%llm-routed n config]
          [%llm-requested n %turn]
          log
      ==
  ==
::  Load a turn .count answers in, with the request for the next in flight.
::
++  start
  |=  [count=@ud =config:h keys=(map @t @t)]
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved=current-state  *current-state
  =.  saved
    %=  saved
      defaults  config
      local-mcp-seen  1
      provider-keys  keys
      sessions  (my ~[['fixture' [(turn-log count config) +(count)]]])
    ==
  (setup:continuation ~2026.12.4 saved)
++  model-wire
  |=  req=@ud
  ^-  wire
  [%llm 'fixture' (scot %ud req) %turn ~]
::  The turn requests among .cards
::
++  turns
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  skim  (requests:continuation cards)
  |=(c=http-card:renew ?=([%llm @ @ %turn ~] wire.c))
++  checks
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn  cards
  |=  c=card
  ^-  (unit http-card:renew)
  ?.(?=([%pass [%decisions *] %arvo %i %request *] c) ~ `c)
++  reports
  |=  cards=(list card)
  ^-  (list a-log:l)
  %+  murn  cards
  |=  c=card
  ?:(?=([%pass [%telemetry ~] %agent * %poke %log-action-1 *] c) `!<(a-log:l +127.c) ~)
::  The value of .key in the one progress check report among .cards
::
++  reported
  |=  [cards=(list card) key=@t]
  ^-  (unit json)
  =/  found
    %+  murn  (reports cards)
    |=  report=a-log:l
    ?.  ?=([%log [%tell *] *] report)  ~
    ?.  =(~[leaf+"harness.progress.check"] echo.event.report)  ~
    `data.report
  ?>  ?=([* ~] found)
  (~(get by (malt i.found)) key)
::  What comes after answer .id: a current_time call answering the request
::  .model; the head runs it and sends the next request, and maybe a check.
::
+$  sent  [model=http-card:renew checks=(list http-card:renew) cards=(list card)]
++  step
  |=  [model=http-card:renew id=@t]
  =/  m  (mare ,sent)
  ^-  form:m
  ;<  cards=(list card)  bind:m
    (do-arvo wire.model [%iris %http-response (chat-reply:continuation '' `id)])
  =/  next  (turns cards)
  ?>  ?=([* ~] next)
  (pure:m [i.next (checks cards) cards])
::  Answer each request from the one for answer +(.from) until the head
::  has .to answers; no check goes out on the way and no request forbids
::  tools. The request for answer +(.to) and the checks sent with it.
::
++  run
  |=  [model=http-card:renew from=@ud to=@ud]
  =/  m  (mare ,sent)
  ^-  form:m
  ;<  next=sent  bind:m  (step model (cat 3 'r' (scot %ud from)))
  ?:  =(+(from) to)  (pure:m next)
  ;<  ~  bind:m  (ex-equal !>(checks.next) !>(~))
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-last:continuation model.next)))
  (run model.next +(from) to)
::  The one check among .checks
::
++  one
  |=  checks=(list http-card:renew)
  ^-  http-card:renew
  ?>  ?=([* ~] checks)
  i.checks
++  verdict
  |=  [choice=@t wrap-up=@t]
  ^-  client-response:iris
  =/  text
    %+  rap  3
    :~  '{"answers":{"action":{"type":"choice","choice":"'  choice
        '","probabilities":{"continue":0.5,"wrap_up":'  wrap-up  '}}},'
        '"usage":{"input_tokens":800,"output_tokens":2,"cost":0.0001}}'
    ==
  [%finished [200 ~] `['application/json' (as-octs:mimes:html text)]]
++  continue  (verdict 'continue' '0.1')
++  answer
  |=  [check=http-card:renew response=client-response:iris]
  =/  m  (mare ,(list card))
  ^-  form:m
  (do-arvo wire.check [%iris %http-response response])
::  The turn from 46 answers to its first check: after 47 completed
::  answers, the request for answer 48 goes out with the check for
::  checkpoint 48.
::
++  to-first-check
  |=  [=config:h keys=(map @t @t)]
  =/  m  (mare ,sent)
  ^-  form:m
  ;<  ~  bind:m  (start 46 config keys)
  ;<  first=sent  bind:m  (step [%pass (model-wire 46) %arvo %i %request *request:http *outbound-config:iris] 'r46')
  ;<  ~  bind:m  (ex-equal !>(1) !>((lent checks.first)))
  (pure:m first)
++  fixture-log  fixture-log:continuation
++  results-of
  |=  [log=(list event:h) ids=(list @t)]
  ^-  (list [@t @t])
  %+  murn  log
  |=  e=event:h
  ?.  &(?=(%tool-completed -.e) ?=(^ (find ~[call-id.e] ids)))  ~
  `[call-id.e body.e]
++  down
  ^-  client-response:iris
  [%finished [500 ~] `['application/json' (as-octs:mimes:html '{"error":"down"}')]]
::  A chat completion answer with .text and a current_time call for each of
::  .ids
::
++  calling
  |=  [text=@t ids=(list @t)]
  ^-  client-response:iris
  =/  calls=json
    :-  %a
    %+  turn  ids
    |=  id=@t
    %-  pairs:enjs:format
    :~  ['id' %s id]
        ['type' %s 'function']
        ['function' (pairs:enjs:format ~[['name' %s 'current_time'] ['arguments' %s '{}']])]
    ==
  =/  message
    (pairs:enjs:format ~[['role' %s 'assistant'] ['content' %s text] ['tool_calls' calls]])
  =/  reply=json
    %-  pairs:enjs:format
    :~  ['choices' [%a ~[(pairs:enjs:format ~[['finish_reason' %s 'tool_calls'] ['message' message]])]]]
        ['usage' (pairs:enjs:format ~[['prompt_tokens' (numb:enjs:format 4)] ['completion_tokens' (numb:enjs:format 2)]])]
    ==
  [%finished [200 ~] `['application/json' (as-octs:mimes:html (en:json:html reply))]]
++  halted-by-guard
  |=  log=(list event:h)
  ^-  ?
  =/  reason  (outcome:hl (play:hl log))
  ?.  ?=([~ %failure *] reason)  |
  (guarded:hl reason.u.reason)
::  After 47 completed answers, a check goes out with the turn's next
::  request, to the decisions endpoint with the OpenRouter key, asking
::  about a digest of the latest 24 steps. Two timely "continue"s carry
::  the turn to 96 answers, and the request after them is its last step;
::  calls in that step's answer are refused and the turn halts.
::
++  test-two-continues-reach-the-cap-and-then-the-last-step
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  =/  check  (one checks.first)
  =/  body  (body:continuation check)
  ;<  ~  bind:m  (ex-equal !>('https://openrouter.ai/api/alpha/decisions') !>(url.request.check))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien header-list.request.check |=([k=@t v=@t] &(=('authorization' k) =('Bearer fixture-key' v)))))
  ;<  ~  bind:m  (ex-equal !>((get:w body 'model')) !>(`[%s 'typesafe/jev-1.14']))
  ;<  ~  bind:m
    (ex-equal !>((get:w body 'provider')) !>(`(pairs:enjs:format ~[['zdr' %b &]])))
  =/  state  (str:w body 'state')
  ;<  ~  bind:m
    (ex-equal !>(&) !>(?=(^ (find "STEPS SO FAR (24 steps):" (trip state)))))
  ;<  ~  bind:m
    (ex-equal !>(&) !>(=('USER REQUEST:\0aAudit the catalog.\0a' (end [3 33] state))))
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-last:continuation model.first)))
  ;<  told=(list card)  bind:m  (answer check continue)
  ;<  ~  bind:m  (ex-equal !>((turns told)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((reported told 'timing')) !>(`[%s 'in-time']))
  ;<  ~  bind:m  (ex-equal !>((reported told 'verdict')) !>(`[%s 'continue']))
  ;<  ~  bind:m
    %+  ex-equal  !>(|)
    !>(?=(^ (find (trip request-text) (noah !>((reports told))))))
  ;<  past=sent  bind:m  (step model.first 'r47')
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-last:continuation model.past)))
  ;<  ~  bind:m  (ex-equal !>(checks.past) !>(~))
  ;<  second=sent  bind:m  (run model.past 48 71)
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-last:continuation model.second)))
  ;<  *  bind:m  (answer (one checks.second) continue)
  ;<  later=sent  bind:m  (step model.second 'r71')
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-last:continuation model.later)))
  ;<  final=sent  bind:m  (run model.later 72 96)
  ;<  ~  bind:m  (ex-equal !>(checks.final) !>(~))
  ;<  ~  bind:m  (ex-equal !>(&) !>((is-last:continuation model.final)))
  ;<  ran=(list card)  bind:m
    (do-arvo wire.model.final [%iris %http-response (chat-reply:continuation '' `'over')])
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m  (ex-equal !>((results-of log ~['over'])) !>(~[['over' refused]]))
  ;<  ~  bind:m  (ex-equal !>((turns ran)) !>(~))
  (ex-equal !>(&) !>((halted-by-guard log)))
::  Without a verdict by the time the head chooses the request at 48, that
::  request is the last step.
::
++  test-no-verdict-at-the-checkpoint-makes-the-next-request-the-last
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  ;<  next=sent  bind:m  (step model.first 'r47')
  ;<  ~  bind:m  (ex-equal !>(checks.next) !>(~))
  (ex-equal !>(&) !>((is-last:continuation model.next)))
::  A "continue" that comes after the last step's request went out changes
::  nothing: an answer mixing text with a direct and a deferred call runs
::  neither, and the turn halts.
::
++  test-a-late-continue-does-not-reopen-a-turn-at-its-last-step
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  ;<  last=sent  bind:m  (step model.first 'r47')
  ;<  ~  bind:m  (ex-equal !>(&) !>((is-last:continuation model.last)))
  ;<  told=(list card)  bind:m  (answer (one checks.first) continue)
  ;<  ~  bind:m  (ex-equal !>((turns told)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((reported told 'timing')) !>(`[%s 'late']))
  =/  mixed=client-response:iris
    :*  %finished  [200 ~]  ~  'application/json'
        %-  as-octs:mimes:html
        '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"Here is what I have so far.","tool_calls":[{"id":"fetch","type":"function","function":{"name":"http_fetch","arguments":"{\\"url\\":\\"https://example.com\\"}"}},{"id":"time","type":"function","function":{"name":"current_time","arguments":"{}"}}]}}],"usage":{"prompt_tokens":4,"completion_tokens":2}}'
    ==
  ;<  cards=(list card)  bind:m  (do-arvo wire.model.last [%iris %http-response mixed])
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m
    %+  ex-equal  !>((results-of log ~['time' 'fetch']))
    !>(~[['time' refused] ['fetch' refused]])
  ;<  ~  bind:m
    (ex-equal !>(|) !>((lien log |=(e=event:h ?=(?(%tool-requested %tool-requested-2) -.e)))))
  ;<  ~  bind:m  (ex-equal !>((turns cards)) !>(~))
  ;<  ~  bind:m
    %+  ex-equal  !>(|)
    !>  %+  lien  cards
        |=  c=card
        ?|  ?=([%pass [%tool *] *] c)
            ?=([%pass [%tool-2 *] *] c)
            ?=([%pass [%decisions *] *] c)
        ==
  (ex-equal !>(&) !>((halted-by-guard log)))
::  A reload drops the grant. When the request in flight then answers with
::  a call past 48, the call is refused and the next request is the last
::  step, whose text answer ends the turn without a halt.
::
++  test-a-reload-past-the-checkpoint-ends-the-turn-with-a-last-step
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  ;<  *  bind:m  (answer (one checks.first) continue)
  ;<  past=sent  bind:m  (step model.first 'r47')
  ;<  pending=sent  bind:m  (run model.past 48 59)
  ;<  *  bind:m  (do-load head ~)
  ;<  next=sent  bind:m  (step model.pending 'r59')
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m  (ex-equal !>((results-of log ~['r59'])) !>(~[['r59' refused]]))
  ;<  ~  bind:m  (ex-equal !>(checks.next) !>(~))
  ;<  ~  bind:m  (ex-equal !>(&) !>((is-last:continuation model.next)))
  ;<  *  bind:m
    (do-arvo wire.model.next [%iris %http-response (chat-reply:continuation 'Done so far.' ~)])
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m  (ex-equal !>(|) !>((lien log |=(e=event:h ?=(%halted -.e)))))
  %+  ex-equal  !>(`(unit outcome:h)``[%reply 'Done so far.'])
  !>((outcome:hl (play:hl log)))
::  A turn halted for calling tools at its last step stays halted through
::  a compaction asked for directly, after its settings were saved again:
::  the compaction clears the failure, and the head halts it again rather
::  than asking once more.
::
++  test-a-refused-last-step-stays-halted-through-a-compaction
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  ;<  last=sent  bind:m  (step model.first 'r47')
  ;<  ran=(list card)  bind:m
    (do-arvo wire.model.last [%iris %http-response (chat-reply:continuation '' `'over')])
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m  (ex-equal !>(&) !>((halted-by-guard log)))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%config 'fixture' (pin:hl routed)]))
  ;<  compacting=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%compact 'fixture']))
  =/  summary
    %+  skim  (requests:continuation compacting)
    |=(c=http-card:renew ?=([%llm @ @ %compaction ~] wire.c))
  ;<  ~  bind:m  (ex-equal !>(1) !>((lent summary)))
  ;<  after=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 summary)
    [%iris %http-response (chat-reply:continuation 'Summary of the audit so far.' ~)]
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m  (ex-equal !>(&) !>((lien log |=(e=event:h ?=(%checkpoint-completed -.e)))))
  ;<  ~  bind:m  (ex-equal !>((turns after)) !>(~))
  (ex-equal !>(&) !>((halted-by-guard log)))
::  A key only in the hosted slot authorizes a check.
::
++  test-a-hosted-openrouter-key-authorizes-the-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed (my ~[['hosted-openrouter' 'hosted-key']]))
  %+  ex-equal  !>(&)
  !>  %+  lien  header-list.request:(one checks.first)
      |=([k=@t v=@t] &(=('authorization' k) =('Bearer hosted-key' v)))
::  Eligibility is the turn's own route's: a fallback to another provider
::  after the grant moved past 48 sends an ordinary request, whose calls run.
::
++  test-a-fallback-keeps-the-grant-of-the-turns-route
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  config=config:h  routed
  =.  fallbacks.config  ~[['anthropic' 'claude-fixture']]
  =/  keys  (my ~[['openrouter' 'fixture-key'] ['anthropic' 'anthropic-key']])
  ;<  first=sent  bind:m  (to-first-check config keys)
  ;<  *  bind:m  (answer (one checks.first) continue)
  ;<  past=sent  bind:m  (step model.first 'r47')
  ;<  cards=(list card)  bind:m  (do-arvo wire.model.past [%iris %http-response down])
  =/  fallback  (turns cards)
  ?>  ?=([* ~] fallback)
  ;<  ~  bind:m  (ex-equal !>('https://api.anthropic.com/v1/messages') !>(url.request.i.fallback))
  ;<  ~  bind:m
    (ex-equal !>((get:w (body:continuation i.fallback) 'tool_choice')) !>(`(unit json)`~))
  =/  reply=client-response:iris
    :*  %finished  [200 ~]  ~  'application/json'
        %-  as-octs:mimes:html
        '{"id":"m","type":"message","role":"assistant","content":[{"type":"tool_use","id":"fb","name":"current_time","input":{}}],"stop_reason":"tool_use","usage":{"input_tokens":4,"output_tokens":2}}'
    ==
  ;<  *  bind:m  (do-arvo wire.i.fallback [%iris %http-response reply])
  ;<  log=(list event:h)  bind:m  fixture-log
  =/  result  (results-of log ~['fb'])
  ?>  ?=([* ~] result)
  (ex-equal !>(|) !>((is-error:hl +.i.result)))
::  A stop withdraws the check, and its answer after a retry is ignored:
::  the retried request carries a check of its own, and without its answer
::  the request at 48 is the last step.
::
++  test-a-stopped-turns-check-answer-is-ignored-after-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  =/  old  (one checks.first)
  ;<  stopped=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'fixture']))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien stopped |=(c=card =(c [%pass wire.old %arvo %i %cancel-request ~]))))
  ;<  retried=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'fixture']))
  =/  again  (turns retried)
  ?>  ?=([* ~] again)
  =/  new  (one (checks retried))
  ;<  ~  bind:m  (ex-equal !>(|) !>(=(wire.old wire.new)))
  ;<  told=(list card)  bind:m  (answer old continue)
  ;<  ~  bind:m  (ex-equal !>((reported told 'timing')) !>(`[%s 'stale']))
  ;<  next=sent  bind:m  (step i.again 'r47')
  (ex-equal !>(&) !>((is-last:continuation model.next)))
::  A check answered after its conversation was deleted and a new one made
::  under its name is ignored, and its usage still counted.
::
++  test-a-deleted-conversations-check-answer-is-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  =/  old  (one checks.first)
  ;<  deleted=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%delete 'fixture']))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien deleted |=(c=card =(c [%pass wire.old %arvo %i %cancel-request ~]))))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%new 'fixture' (pin:hl routed)]))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%send 'fixture' 'Hello.']))
  ;<  before=current-state  bind:m  get-state:continuation
  ;<  told=(list card)  bind:m  (answer old continue)
  ;<  after=current-state  bind:m  get-state:continuation
  ;<  ~  bind:m  (ex-equal !>((reported told 'timing')) !>(`[%s 'stale']))
  ;<  ~  bind:m  (ex-equal !>(sessions.before) !>(sessions.after))
  %+  ex-equal  !>([(add 800 prompt.usage.token-usage.before) (add 2 completion.usage.token-usage.before)])
  !>(usage.token-usage.after)
::  A check's usage is counted with the ship's model tokens.
::
++  test-a-checks-usage-is-counted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  ;<  before=current-state  bind:m  get-state:continuation
  ;<  *  bind:m  (answer (one checks.first) continue)
  ;<  after=current-state  bind:m  get-state:continuation
  %+  ex-equal  !>([(add 800 prompt.usage.token-usage.before) (add 2 completion.usage.token-usage.before)])
  !>(usage.token-usage.after)
::  A turn on another provider's route sends no check and has its usual
::  limit; one on OpenRouter without a key sends none either, so it too
::  wraps up at 48.
::
++  test-a-turn-that-is-not-eligible-sends-no-check
  =/  other=config:h  routed
  =.  other  other(url 'https://example.test/v1/chat/completions', key 'fixture-key')
  =/  cases=(list [=config:h keys=(map @t @t)])
    ~[[other ~] [routed ~]]
  %-  zing
  %+  turn  cases
  |=  [=config:h keys=(map @t @t)]
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start 46 config keys)
  ;<  first=sent  bind:m
    (step [%pass (model-wire 46) %arvo %i %request *request:http *outbound-config:iris] 'r46')
  ;<  ~  bind:m  (ex-equal !>(checks.first) !>(~))
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-last:continuation model.first)))
  ;<  next=sent  bind:m  (step model.first 'r47')
  ;<  ~  bind:m  (ex-equal !>(checks.next) !>(~))
  (ex-equal !>(&) !>((is-last:continuation model.next)))
::  A reload drops the grant. When the request in flight then fails and
::  falls back, the fallback is the last step; the calls its answer makes
::  are refused and the turn halts with no further request.
::
++  test-a-fallback-sent-as-the-last-step-after-a-reload-halts-on-calls
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  config=config:h  routed
  =.  fallbacks.config  ~[['anthropic' 'claude-fixture']]
  =/  keys  (my ~[['openrouter' 'fixture-key'] ['anthropic' 'anthropic-key']])
  ;<  first=sent  bind:m  (to-first-check config keys)
  ;<  *  bind:m  (answer (one checks.first) continue)
  ;<  past=sent  bind:m  (step model.first 'r47')
  ;<  pending=sent  bind:m  (run model.past 48 59)
  ;<  *  bind:m  (do-load head ~)
  ;<  cards=(list card)  bind:m  (do-arvo wire.model.pending [%iris %http-response down])
  =/  fallback  (turns cards)
  ?>  ?=([* ~] fallback)
  ;<  ~  bind:m  (ex-equal !>('https://api.anthropic.com/v1/messages') !>(url.request.i.fallback))
  ;<  ~  bind:m
    %+  ex-equal  !>((get:w (body:continuation i.fallback) 'tool_choice'))
    !>(`(unit json)``(pairs:enjs:format ~[['type' %s 'none']]))
  =/  reply=client-response:iris
    :*  %finished  [200 ~]  ~  'application/json'
        %-  as-octs:mimes:html
        '{"id":"m","type":"message","role":"assistant","content":[{"type":"text","text":"Here is what I have so far."},{"type":"tool_use","id":"a","name":"current_time","input":{}},{"type":"tool_use","id":"b","name":"current_time","input":{}}],"stop_reason":"tool_use","usage":{"input_tokens":4,"output_tokens":2}}'
    ==
  ;<  ran=(list card)  bind:m  (do-arvo wire.i.fallback [%iris %http-response reply])
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m
    (ex-equal !>((results-of log ~['a' 'b'])) !>(~[['b' refused] ['a' refused]]))
  ;<  ~  bind:m  (ex-equal !>((turns ran)) !>(~))
  (ex-equal !>(&) !>((halted-by-guard log)))
::  The cap does not depend on the credential. With the OpenRouter key
::  cleared while a granted turn's request is in flight, the calls in its
::  answer run under the grant, no check goes out at the next checkpoint,
::  and the request after 72 answers is the last step, whose text answer
::  ends the turn.
::
++  test-a-turn-keeps-its-grant-when-the-key-is-cleared
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  ;<  *  bind:m  (answer (one checks.first) continue)
  ;<  past=sent  bind:m  (step model.first 'r47')
  ;<  pending=sent  bind:m  (run model.past 48 59)
  ;<  *  bind:m
    (do-rpc:default-model 1 'harness/credential/set' '{"provider":"openrouter","key":""}')
  ;<  next=sent  bind:m  (step model.pending 'r59')
  ;<  log=(list event:h)  bind:m  fixture-log
  =/  result  (results-of log ~['r59'])
  ?>  ?=([* ~] result)
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-error:hl +.i.result)))
  ;<  ~  bind:m  (ex-equal !>(checks.next) !>(~))
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-last:continuation model.next)))
  ;<  checkpoint=sent  bind:m  (run model.next 60 71)
  ;<  ~  bind:m  (ex-equal !>(checks.checkpoint) !>(~))
  ;<  ~  bind:m  (ex-equal !>((reported cards.checkpoint 'reason')) !>(`[%s 'no-key']))
  ;<  ~  bind:m  (ex-equal !>(|) !>((is-last:continuation model.checkpoint)))
  ;<  last=sent  bind:m  (step model.checkpoint 'r71')
  ;<  ~  bind:m  (ex-equal !>(checks.last) !>(~))
  ;<  ~  bind:m  (ex-equal !>(&) !>((is-last:continuation model.last)))
  ;<  *  bind:m
    (do-arvo wire.model.last [%iris %http-response (chat-reply:continuation 'Done so far.' ~)])
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m  (ex-equal !>(|) !>((lien log |=(e=event:h ?=(%halted -.e)))))
  %+  ex-equal  !>(`(unit outcome:h)``[%reply 'Done so far.'])
  !>((outcome:hl (play:hl log)))
::  A reload drops the grant. When the request in flight then answers with
::  four calls, all are refused, and the next request is the last step
::  rather than the halt for a run of failed calls; its text answer ends
::  the turn.
::
++  test-four-refused-calls-after-a-reload-get-the-last-step
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  first=sent  bind:m  (to-first-check routed keyed)
  ;<  *  bind:m  (answer (one checks.first) continue)
  ;<  past=sent  bind:m  (step model.first 'r47')
  ;<  pending=sent  bind:m  (run model.past 48 59)
  ;<  *  bind:m  (do-load head ~)
  ;<  cards=(list card)  bind:m
    %+  do-arvo  wire.model.pending
    [%iris %http-response (calling '' ~['c1' 'c2' 'c3' 'c4'])]
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m
    %+  ex-equal  !>((results-of log ~['c1' 'c2' 'c3' 'c4']))
    !>(~[['c4' refused] ['c3' refused] ['c2' refused] ['c1' refused]])
  ;<  ~  bind:m  (ex-equal !>(|) !>((lien log |=(e=event:h ?=(%halted -.e)))))
  =/  next  (turns cards)
  ?>  ?=([* ~] next)
  ;<  ~  bind:m  (ex-equal !>(&) !>((is-last:continuation i.next)))
  ;<  *  bind:m
    (do-arvo wire.i.next [%iris %http-response (chat-reply:continuation 'Done so far.' ~)])
  ;<  log=(list event:h)  bind:m  fixture-log
  ;<  ~  bind:m  (ex-equal !>(|) !>((lien log |=(e=event:h ?=(%halted -.e)))))
  %+  ex-equal  !>(`(unit outcome:h)``[%reply 'Done so far.'])
  !>((outcome:hl (play:hl log)))
--
