/-  h=harness
/+  *test, provider=harness-provider, hl=harness, w=harness-provider-wire
|%
::  Usage has its own events and can arrive after the final text choice.
::  A missing or malformed counter does not erase the counter already read.
::
++  test-usage-survives-partial-events-after-finish
  =/  body
    %+  rap  3
    :~  'data: {"usage":{"prompt_tokens":12},"choices":[]}\0a'
        'data: {"choices":[{"delta":{"content":"Hello"},"finish_reason":"stop"}]}\0a'
        'data: {"usage":{"completion_tokens":3}}\0a'
        'data: {"usage":{"prompt_tokens":null,"completion_tokens":"bad"}}\0a'
    ==
  =/  result  (parse-chat-sse:provider body)
  ?>  ?=(%& -.result)
  ;:  weld
      (expect-eq !>(`usage:h`[12 3]) !>(u.p.result))
      (expect-eq !>(`item:h`[%assistant 'Hello' ~]) !>(it.p.result))
      (expect-eq !>(`stop-reason:h`%stop) !>(stop.p.result))
  ==
::
++  test-stream-lines-keep-empty-and-unfinished-lines
  =/  body  '\0aone\0d\0a\0d\0atw\0do\0athree\0d'
  ;:  weld
      (expect-eq !>(`wall`~[""]) !>((lines:w '')))
      (expect-eq !>(`wall`~["" "one" "" "two" "three"]) !>((lines:w body)))
      (expect-eq !>(`wall`~["one" ""]) !>((lines:w 'one\0a')))
  ==
::
++  test-dm-preview-after-large-metadata-and-a-split-delta
  =/  body
    %+  rap  3
    :~  'data: {"type":"response.created","padding":"'
        (fil 3 16.384 'a')
        '"}\0d\0a\0d\0a'
        'data: {"type":"response.output_item.added","item":{"type":"message","id":"a","role":"assistant","phase":"final_answer"}}\0d\0a'
        'data: {"type":"response.output_text.delta","item_id":"a","delta":"café'
    ==
  =/  full  (cat 3 body '"}\0d\0a\0d\0a')
  ;:  weld
      (expect-eq !>(`@t`'') !>((reply-prefix:provider body)))
      (expect-eq !>(`@t`'café') !>((reply-prefix:provider full)))
  ==
::
++  test-dm-preview-buffer-retains-the-split-tail
  =/  pad  (fil 3 24.000 'x')
  =/  setup
    %+  rap  3
    :~  'event: response.created\0d\0adata: {"type":"response.created","data":"'
        pad
        '"}\0d\0a\0d\0aevent: response.in_progress\0adata: {"type":"response.in_progress"}\0a'
    ==
  =/  start  '\0aevent: response.output_item.added\0adata: {"type":"response.output_item.added","item":{"type":"message","id":"a","role":"assistant","phase":"final_answer"}}\0a'
  =/  part  'data: {"type":"response.output_text.delta","item_id":"a","delta":"Good '
  =/  tail  'morning"}\0a\0a'
  =/  head  (rap 3 ~[setup start part])
  =/  kept  (preview-buffer:provider head)
  ?>  =((cat 3 start part) kept)
  ?>  =('' (reply-prefix:provider kept))
  =/  all  (cat 3 kept tail)
  ?>  =('Good morning' (reply-prefix:provider all))
  ?>  =((reply-prefix:provider all) (reply-prefix:provider (cat 3 head tail)))
  (expect-eq !>((stream-text:provider (cat 3 head tail) &)) !>((stream-text:provider all &)))
::
++  test-dm-preview-buffer-keeps-incomplete-or-other-data
  =/  pad  (fil 3 24.000 'x')
  =/  part  (rap 3 ~['data: {"type":"response.created","data":"' pad '"}'])
  =/  other  (rap 3 ~['data: {"type":"response.output_text.delta","delta":"' pad '"}\0a\0a'])
  =/  bad  (rap 3 ~['data: {"type":"response.created","data":"' pad '\0a'])
  =/  unknown  (cat 3 'data: null\0a' part)
  =/  second  (rap 3 ~['data: {"type":"response.created"}\0a' part])
  %-  expect
  !>  ?&  =(part (preview-buffer:provider part))
          =(other (preview-buffer:provider other))
          =(bad (preview-buffer:provider bad))
          =(unknown (preview-buffer:provider unknown))
          =(part (preview-buffer:provider second))
          =('' (preview-buffer:provider (cat 3 part '\0a')))
      ==
::
++  test-dm-preview-requires-explicit-final-assistant-item
  =/  body
    %+  rap  3
    :~  'data: {"type":"response.output_text.delta","item_id":"a","delta":"early"}\0a'
        'data: {"type":"response.output_item.added","item":{"type":"message","id":"b","role":"assistant","phase":"commentary"}}\0a'
        'data: {"type":"response.output_text.delta","item_id":"b","delta":"tool preamble"}\0a'
        'data: {"type":"response.output_item.added","item":{"type":"message","id":"c","role":"assistant"}}\0a'
        'data: {"type":"response.output_text.delta","item_id":"c","delta":"no phase"}\0a'
        'data: {"type":"response.output_item.added","item":{"type":"message","id":"d","role":"user","phase":"final_answer"}}\0a'
        'data: {"type":"response.output_text.delta","item_id":"d","delta":"not assistant"}\0a'
    ==
  (expect-eq !>(`@t`'') !>((reply-prefix:provider body)))
::
++  test-dm-preview-only-complete-deltas-on-one-answer
  =/  body
    %+  rap  3
    :~  'data: {"type":"response.output_item.added","item":{"type":"message","id":"a","role":"assistant","phase":"final_answer"}}\0a'
        'data: {"type":"response.output_text.delta","item_id":"a","delta":"Hello "}\0a'
        'data: {"type":"response.reasoning_text.delta","item_id":"a","delta":"reasoning"}\0a'
        'data: {"type":"response.function_call_arguments.delta","item_id":"a","delta":"arguments"}\0a'
        'data: {"type":"response.output_text.delta","item_id":"other","delta":"other answer"}\0a'
        'data: {"type":"response.output_text.delta","item_id":"a","delta":"wo'
    ==
  =/  full  (cat 3 body 'rld"}\0a')
  ;:  weld
      (expect-eq !>(`@t`'Hello ') !>((reply-prefix:provider body)))
      (expect-eq !>(`@t`'Hello world') !>((reply-prefix:provider full)))
  ==
::
++  test-interleaved-call-fragments-keep-their-identities
  =/  body
    %+  rap  3
    :~  'data: {"choices":[{"delta":{"tool_calls":['
        '{"index":0,"id":"clock","function":{"name":"current_","arguments":"{"}},'
        '{"index":1,"id":"sum","function":{"name":"calculate","arguments":"{"}}'
        ']}}]}\0a'
        'data: {"choices":[{"delta":{"tool_calls":['
        '{"index":1,"function":{"arguments":"}"}},'
        '{"index":0,"function":{"name":"time","arguments":"}"}}'
        ']},"finish_reason":"tool_calls"}]}\0a'
    ==
  =/  result  (parse-chat-sse:provider body)
  ?>  ?=(%& -.result)
  ?>  ?=(%assistant -.it.p.result)
  =/  by-id=(map @t [name=@t args=@t])
    %-  ~(gas by *(map @t [name=@t args=@t]))
    %+  turn  calls.it.p.result
    |=  call=tool-call:h
    [id.call [name.call args.call]]
  ;:  weld
      (expect-eq !>(2) !>((lent calls.it.p.result)))
      (expect-eq !>(['current_time' '{}']) !>((~(got by by-id) 'clock')))
      (expect-eq !>(['calculate' '{}']) !>((~(got by by-id) 'sum')))
      (expect-eq !>(`stop-reason:h`%tool-calls) !>(stop.p.result))
  ==
::  Only a clean stop with no text is an empty answer. A stream cut off at
::  its output limit before any text is another failure.
::
++  test-an-empty-chat-stream-is-an-empty-answer-only-on-a-clean-stop
  =/  stopped
    %-  parse-chat-sse:provider
    'data: {"choices":[{"delta":{"content":""},"finish_reason":"stop"}]}\0a'
  =/  cut
    %-  parse-chat-sse:provider
    'data: {"choices":[{"delta":{},"finish_reason":"length"}]}\0a'
  =/  empty=(each [stop=stop-reason:h u=usage:h it=item:h] @t)
    [%| empty-answer:hl]
  =/  other=(each [stop=stop-reason:h u=usage:h it=item:h] @t)
    [%| 'no completed output in response stream']
  (weld (expect-eq !>(empty) !>(stopped)) (expect-eq !>(other) !>(cut)))
::  A refusal carries no answer text. It is a failure on every route, never
::  an empty answer.
::
++  test-a-refusal-is-a-failure-not-an-empty-answer
  =/  refused=(each [stop=stop-reason:h u=usage:h it=item:h] @t)
    [%| refused:provider]
  =/  chat
    %-  parse-chat-sse:provider
    %+  rap  3
    :~  'data: {"choices":[{"delta":{"refusal":"I cannot help with that."}}]}\0a'
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\0a'
    ==
  =/  body
    %-  parse-chat-body:provider
    '{"choices":[{"finish_reason":"stop","message":{"content":null,"refusal":"No."}}]}'
  =/  responses
    %-  parse-responses-sse:provider
    %+  rap  3
    :~  'data: {"type":"response.output_item.done","item":'
        '{"type":"message","content":[{"type":"refusal","refusal":"No."}]}}\0a'
        'data: {"type":"response.completed","response":{}}\0a'
    ==
  ;:  weld
      (expect-eq !>(refused) !>(chat))
      (expect-eq !>(refused) !>(body))
      (expect-eq !>(refused) !>(responses))
  ==
::  Anthropic's end_turn with no text is the same empty answer as a chat
::  stream's clean stop. One that ran out of output is not.
::
++  test-a-clean-empty-anthropic-answer-is-an-empty-answer
  =/  url  'https://api.anthropic.com/v1/messages'
  =/  ended
    %+  digest:provider  url
    '{"type":"message","content":[],"stop_reason":"end_turn","usage":{}}'
  =/  cut
    %+  digest:provider  url
    '{"type":"message","content":[],"stop_reason":"max_tokens","usage":{}}'
  =/  empty=(each [stop=stop-reason:h u=usage:h it=item:h] @t)
    [%| empty-answer:hl]
  =/  limit=(each [stop=stop-reason:h u=usage:h it=item:h] @t)
    [%& %length [0 0] [%assistant '' ~]]
  (weld (expect-eq !>(empty) !>(ended)) (expect-eq !>(limit) !>(cut)))
::  A finished output item is not a finished Responses request.
::
++  test-responses-item-needs-a-terminal-event
  =/  body
    %+  rap  3
    :~  'data: {"type":"response.output_item.done","item":'
        '{"type":"message","content":[{"type":"output_text","text":"Hello"}]}}\0a'
    ==
  =/  result  (parse-responses-sse:provider body)
  =/  expected=(each [stop=stop-reason:h u=usage:h it=item:h] @t)
    [%| 'provider stream ended before completion']
  (expect-eq !>(expected) !>(result))
--
