/-  h=harness
/+  *test, failure=harness-failure, hl=harness
|%
++  test-http-errors-have-safe-categories
  %-  expect
  !>  ?&  =('authentication' kind:(describe:failure 'http error 401: secret'))
          =('credits' kind:(describe:failure 'http error 402: secret'))
          =('rate-limit' kind:(describe:failure 'http error 429: secret'))
          =('permission' kind:(describe:failure 'http error 403: secret'))
      ==
++  test-upgrade-is-owner-actionable-without-repeating-the-provider-body
  =/  msg  (public-message:failure 'http error 426: Grok CLI outdated private-payload')
  =/  kind  (need (kind-of:failure msg))
  %-  expect
  !>  ?&  =('upgrade' kind)
          (~(has in lasting-kinds:failure) kind)
          (~(has in owner-kinds:failure) kind)
          !(contains:failure msg 'private-payload')
          !(contains:failure msg 'sign in')
      ==
++  test-an-empty-answer-is-described-as-a-response-failure
  (expect-eq !>('response') !>(kind:(describe:failure empty-answer:hl)))
++  test-private-provider-error-is-not-published
  =/  body  (public-message:failure 'http error 401: credential=TOP_SECRET private prompt')
  %-  expect
  !>  ?&  !(contains:failure body 'top_secret')  !(contains:failure body 'private prompt')
          (contains:failure body 'authenticate')
      ==
++  test-structured-provider-error-retains-private-diagnostic
  =/  jon  (need (de:json:html '{"error":{"type":"authentication_error","message":"fixture"}}'))
  =/  raw  (need (wire-error:failure jon))
  (expect-eq !>('authentication') !>(kind:(describe:failure raw)))
::  OpenRouter streams an image it cannot read as an error event inside a
::  200 response; its code counts as the status.
::
++  test-status-reads-an-http-error-or-the-code-of-a-provider-error
  =/  provider
    |=  event=@t
    ^-  @t
    (need (wire-error:failure (need (de:json:html event))))
  ;:  weld
      (expect-eq !>(415) !>((status:failure 'http error 415: Unsupported media type')))
      %+  expect-eq  !>(400)
      !>  %-  status:failure
          %-  provider
          '{"id":"gen-1796251835-eRXDwFetsAalX8SabHhO","object":"chat.completion.chunk","created":1796251835,"model":"unknown","provider":"BaseTen","choices":[],"error":{"code":400,"message":"image_decode_failed: Image decode: The image format could not be determined","metadata":{"error_type":"invalid_request","provider_code":"400"}}}'
      %+  expect-eq  !>(415)
      !>  %-  status:failure
          %-  provider
          '{"id":"gen-1796251835-eRXDwFetsAalX8SabHhO","object":"chat.completion.chunk","created":1796251835,"model":"unknown","provider":"CoreWeave","choices":[],"error":{"code":415,"message":"Unsupported media type","metadata":{"error_type":"unmapped"}}}'
      %+  expect-eq  !>(0)
      !>((status:failure (provider '{"error":{"code":"415","message":"Unsupported media type"}}')))
      (expect-eq !>(0) !>((status:failure 'provider stream ended before completion')))
  ==
::  Size rejections in the shapes each provider route sends. Bodies arrive
::  as an HTTP error, or as a provider error inside a successful response.
::
++  anthropic
  ^-  (list @t)
  :~  'http error 413: {"type":"error","error":{"type":"invalid_request_error","message":"Payload too large"}}'
      'http error 400: {"type":"error","error":{"type":"request_too_large","message":"Request exceeds the maximum size"}}'
      'http error 400: {"type":"error","error":{"type":"invalid_request_error","message":"prompt is too long: 210000 tokens > 200000 maximum"}}'
      'http error 400: {"type":"error","error":{"type":"invalid_request_error","message":"input length and `max_tokens` exceed context limit: 198000 + 8192 > 200000"}}'
      'http error 400: {"type":"error","error":{"type":"invalid_request_error","message":"Request size exceeds model context window"}}'
  ==
++  openai
  ^-  (list @t)
  :~  'http error 400: {"error":{"message":"Your input is too long.","type":"invalid_request_error","code":"context_length_exceeded"}}'
      'http error 400: {"error":{"message":"Context length exceeded for this model."}}'
      'http error 400: {"error":{"message":"This model\'s maximum context length is 128000 tokens.","code":null}}'
      'http error 400: {"error":{"message":"Your input exceeds the context window of this model.","code":null}}'
      'provider error: {"code":"context_length_exceeded","message":"Your input exceeds the context window of this model."}'
  ==
++  openrouter
  ^-  (list @t)
  :~  'http error 400: {"error":{"message":"This endpoint\'s maximum context length is 131072 tokens.","code":400}}'
      'http error 400: {"error":{"message":"Input exceeds the maximum allowed input length.","code":400}}'
      'http error 400: {"error":{"message":"Input exceeds maximum allowed input length","code":400}}'
      'http error 400: {"error":{"message":"The input token count (1200000) exceeds the maximum number of tokens allowed (1048576).","code":400}}'
      'http error 400: {"error":{"message":"Exceeded model token limit: 262144","code":400}}'
      'http error 400: {"error":{"message":"Input validation error: inputs tokens + max_new_tokens is longer than the model\'s context length.","code":400}}'
      'http error 400: {"error":{"message":"Upstream error","code":"context_window_exceeded"}}'
  ==
++  all-sizes
  :(weld anthropic openai openrouter ~[chatgpt xai])
++  chatgpt
  'provider error: {"type":"error","error":{"message":"Your input ran out of room in the model\'s context window."}}'
++  xai
  'http error 400: {"code":"Client specified an invalid argument","error":"This model\'s maximum prompt length is 131072 but the request contains 140000 tokens."}'
++  test-anthropic-size-rejections
  (expect !>((levy anthropic oversized:failure)))
::  A Responses response.failed reaches the failure text as a provider error.
::
++  test-openai-size-rejections
  =/  failed
    %-  need
    %-  de:json:html
    '{"type":"response.failed","response":{"status":"failed","error":{"code":"context_length_exceeded","message":"Your input exceeds the context window of this model."}}}'
  =/  raw  (need (wire-error:failure failed))
  %-  expect
  !>  ?&  (levy openai oversized:failure)
          =('provider error: ' (end 3^16 raw))
          (oversized:failure raw)
      ==
++  test-chatgpt-ran-out-of-room
  %-  expect
  !>  ?&  (oversized:failure chatgpt)
          (oversized:failure 'provider error: {"message":"The context window ran out of space."}')
          !(oversized:failure 'provider error: {"message":"The disk ran out of space."}')
      ==
++  test-xai-prompt-length
  (expect !>((oversized:failure xai)))
++  test-openrouter-upstream-size-rejections
  (expect !>((levy openrouter oversized:failure)))
::  Groq sends its tokens-per-minute rate limit as a 413.
::
++  test-tpm-413-is-not-a-size-rejection
  %-  expect
  !>  ?&  !(oversized:failure 'http error 413: {"error":{"message":"Request too large for model `llama-3.3-70b-versatile` on tokens per minute (TPM): Limit 6000, Requested 9000.","type":"tokens","code":"rate_limit_exceeded"}}')
          !(oversized:failure 'http error 413: {"error":{"message":"Request too large: on TPM (tpm) limit 6000"}}')
      ==
++  test-window-too-small-is-a-request-error
  =/  raw  'http error 400: {"error":{"message":"The model context window too small for this request."}}'
  %-  expect
  !>  ?&  !(oversized:failure raw)
          =('request' kind:(describe:failure raw))
      ==
++  test-describe-uses-the-shared-predicate
  %-  expect
  !>  %+  levy  all-sizes
      |=(raw=@t =('context' kind:(describe:failure raw)))
::  A marked provider error still carries its size wording; the marker's
::  wording wins, because the message was left out.
::
++  test-marked-provider-error-gets-left-out-wording
  =/  raw  (overflow:hl 'http error 400: {"error":{"message":"This model\'s maximum context length is exceeded."}}')
  =/  info  (describe:failure raw)
  %-  expect
  !>  ?&  =('context' kind.info)
          (contains:failure message.info 'this message was left out')
          (contains:failure message.info 'if short messages are left out too, a model with a larger context window may be needed.')
          !=(message.info message:(describe:failure 'http error 413: too large'))
          =('context' kind:(describe:failure (overflow:hl 'context budget: no cut')))
          (contains:failure message:(describe:failure (overflow:hl 'context budget: no cut')) 'left out')
      ==
::  A loop-guard halt reaches a hand as this text, from either guard.
::
++  asks-again
  ^-  (unit [kind=@t message=@t])
  `['loop-guard' 'I stopped before finishing this. You can ask me to try again in a new message.']
::  .count tool rounds after one input, newest event first, each answer
::  calling .name and getting .body back.
::
++  rounds
  |=  [count=@ud name=@t body=@t]
  ^-  (list event:h)
  =/  log=(list event:h)  ~[[%input-admitted [%user 'Use the tool.']]]
  =/  n=@ud  0
  |-  ^-  (list event:h)
  ?:  =(n count)  log
  =/  id  (scot %ud n)
  %=  $
    n  +(n)
    log
      :*  [%tool-completed id name body]
          [%llm-completed n %tool-calls [0 0] [%assistant '' ~[[id name '{}']]]]
          log
      ==
  ==
++  halted
  |=  log=(list event:h)
  ^-  (unit [kind=@t message=@t])
  =/  v=view:h  *view:h
  =/  step  (decide:hl v(items items:(play:hl log)) (steps-since-input:hl log) |=(~ 0))
  ?.  ?=([~ %halt *] step)  ~
  `(describe:failure reason.u.step)
++  refused  'rejected: tool is not granted for this session'
++  past-limit  'rejected: this turn reached its step limit, so the call was not run'
++  test-four-failed-tool-calls-halt-asks-for-a-new-message
  ;:  weld
    (expect-eq !>(asks-again) !>((halted (rounds 4 'no_such_tool' refused))))
    (expect-eq !>(~) !>((halted (rounds 3 'no_such_tool' refused))))
  ==
::  Completed successful rounds, ending on a result with no open call.
::
++  test-step-limit-halt-asks-for-a-new-message
  %+  expect-eq  !>(asks-again)
  !>((halted (rounds +(max-steps:hl) 'current_time' '2026-10-01T00:00:00Z')))
::  The calls of a turn's last step are refused, and either guard halts it
::  with the same text: the step guard for one call, the failure guard for
::  four.
::
++  test-calls-made-at-the-last-step-halt-asks-for-a-new-message
  =/  done  (rounds max-steps:hl 'current_time' '2026-10-01T00:00:00Z')
  =/  last
    |=  count=@ud
    ^-  (list event:h)
    =/  calls=(list tool-call:h)
      (turn (gulf 1 count) |=(n=@ud [(cat 3 'last-' (scot %ud n)) 'current_time' '{}']))
    %+  weld
      (flop (turn calls |=(c=tool-call:h `event:h`[%tool-completed id.c name.c past-limit])))
    `(list event:h)`[[%llm-completed 99 %tool-calls [0 0] [%assistant '' calls]] done]
  ;:  weld
    (expect-eq !>(asks-again) !>((halted (last 1))))
    (expect-eq !>(asks-again) !>((halted (last 4))))
  ==
::  Saved sessions keep these reasons; reads describe them again.
::
++  test-saved-loop-guard-reasons-ask-for-a-new-message
  ;:  weld
    %+  expect-eq  !>((need asks-again))
    !>  (describe:failure 'loop guard: 4 tool calls in a row failed. stopping so you can rethink or ask for help — send a new message to continue.')
    %+  expect-eq  !>((need asks-again))
    !>  (describe:failure 'loop guard: 24 turns without resolving the request. stopping to avoid a runaway — send a new message to continue.')
  ==
++  test-loop-guard-wording-inside-another-error-is-not-a-halt
  %-  expect
  !>  !=('loop-guard' kind:(describe:failure 'provider error: loop guard: 4 tool calls'))
::  A raw example for each of +describe's branches, with the kind and text it
::  is described with.
::
++  described
  ^-  (list [raw=@t kind=@t message=@t])
  :~  :+  (overflow:hl 'http error 400: {"error":{"message":"maximum context length"}}')  'context'
      'The request was too large for the model, so this message was left out. Send a new message to continue. If short messages are left out too, a model with a larger context window may be needed.'
      :+  'loop guard: 4 tool calls in a row failed. stopping so you can rethink or ask for help — send a new message to continue.'  'loop-guard'
      'I stopped before finishing this. You can ask me to try again in a new message.'
      :+  'Zero data retention routing requires OpenRouter. Change the provider or privacy setting.'  'privacy'
      'Zero data retention is on, and this conversation\'s model cannot use it. The owner can switch this conversation\'s model with /model or change the privacy setting.'
      :+  'http error 404: {"error":{"message":"No endpoints found matching your data policy (Zero data retention)","code":404}}'  'privacy'
      'Zero data retention is on, and no provider for this conversation\'s model offers it. The owner can switch this conversation\'s model with /model or change the privacy setting.'
      :+  'http error 401: secret'  'authentication'
      'I could not authenticate with the model provider. The owner needs to update this provider\'s API key or sign in again in Harness settings, then send a new message.'
      :+  'http error 413: too large'  'context'
      'The model provider rejected the request size or context length. Try a shorter message or a model with a larger context window.'
      :+  'http error 402: secret'  'credits'
      'The model provider reports insufficient credits or a billing/spending limit. The owner needs to check the provider account, add credits or adjust its limit, then send a new message.'
      :+  'http error 429: secret'  'rate-limit'
      'The model provider has reached a rate or usage limit. Wait before sending another message; if this continues, the owner should check the account\'s usage limits.'
      :+  'http error 403: secret'  'permission'
      'The model provider refused this request. The owner should check model access, account permissions and provider policy in Harness settings.'
      :+  'http error 404: secret'  'model'
      'The selected model or inference endpoint was not found. The owner should check the conversation\'s provider and model in Harness settings.'
      :+  'context budget: no cut'  'context'
      'The conversation cannot fit safely in this model\'s context budget. Try a larger-context model or a shorter request. The source transcript was retained.'
      :+  'compaction: no checkpoint'  'compaction'
      'I could not produce a safe context checkpoint. The previous context and full transcript were retained. The owner can inspect the details; no retry was started automatically.'
      :+  'http error 504: secret'  'timeout'
      'The request timed out or the connection was interrupted. Try sending another message. No retry has been started automatically.'
      :+  'http error 500: secret'  'unavailable'
      'The model provider is temporarily unavailable or overloaded. Try again later, or select another configured provider/model.'
      :+  'openai login renewal: refused'  'unavailable'
      'OpenAI login renewal could not finish. Wait a minute and send another message. If this continues, the owner should check OpenAI settings.'
      :+  'http error 400: secret'  'request'
      'The model provider rejected the request format or options. The owner can inspect the session details and check model compatibility.'
      :+  empty-answer:hl  'response'
      'The model provider returned an empty, incomplete or unreadable response. Try another message; if it repeats, the owner should check provider compatibility.'
      :+  'something else broke'  'unknown'
      'The Harness could not complete this request. The owner can inspect the session details for the cause.'
  ==
++  test-every-branch-has-its-kind-and-text
  %+  expect-eq
    !>((turn described |=([raw=@t *] [raw (describe:failure raw)])))
  !>(described)
::  The texts do not collide, so each names its own kind.
::
++  test-every-public-text-has-the-kind-it-is-described-with
  ;:  weld
    %+  expect-eq  !>(18)  !>(~(wyt in (silt (turn described |=([* * message=@t] message)))))
    %+  expect-eq
      !>((turn described |=([* kind=@t *] `(unit @t)``kind)))
    !>((turn described |=([* * message=@t] (kind-of:failure message))))
  ==
++  test-a-text-that-is-not-a-public-text-has-no-kind
  ;:  weld
    (expect-eq !>(`(unit @t)`~) !>((kind-of:failure 'The model provider failed.')))
    (expect-eq !>(`(unit @t)`~) !>((kind-of:failure '')))
  ==
++  test-every-lasting-kind-is-one-only-the-owner-can-fix
  %+  expect-eq  !>(lasting-kinds:failure)
  !>((~(int in lasting-kinds:failure) owner-kinds:failure))
::  A summary model's refusal names the model after the same reason.
::
++  test-a-summary-models-zdr-refusal-has-the-privacy-text
  %+  expect-eq
    !>  :-  'privacy'
        'Zero data retention is on, and this conversation\'s model cannot use it. The owner can switch this conversation\'s model with /model or change the privacy setting.'
  !>  %-  describe:failure
      %+  rap  3
      :~  'Zero data retention routing requires OpenRouter. Change the provider or privacy setting.'
          ' This applies to the summary model summary, not the conversation\'s own.'
      ==
::  OpenRouter's 404 when no provider for the model offers zero data
::  retention names the privacy setting, not a missing model; another 404
::  still names the model.
::
++  test-a-data-policy-404-for-zero-data-retention-has-the-privacy-text
  =/  policy
    %+  rap  3
    :~  'http error 404: '
        '{"error":{"message":"No endpoints found matching your data policy (Zero data retention)","code":404}}'
    ==
  =/  plain  'http error 404: {"error":{"message":"No endpoints found that support image input","code":404}}'
  ;:  weld
    %+  expect-eq
      !>  :-  'privacy'
          'Zero data retention is on, and no provider for this conversation\'s model offers it. The owner can switch this conversation\'s model with /model or change the privacy setting.'
    !>((describe:failure policy))
    (expect-eq !>('model') !>(kind:(describe:failure plain)))
  ==
--
