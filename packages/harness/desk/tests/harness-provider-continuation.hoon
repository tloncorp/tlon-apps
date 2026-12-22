/-  h=harness
/+  *test, hp=harness-provider, a=harness-anthropic, w=harness-provider-wire, auth=harness-auth,
    store=harness-store, hl=harness
|%
++  native  'https://api.anthropic.com/v1/messages'
++  router  'https://openrouter.ai/api/v1/chat/completions'
++  cfg
  ^-  config:h
  =/  c=config:h  *config:h
  c(url native, model 'claude-sonnet-4-6', tools ~)
++  native-body
  '{"type":"message","role":"assistant","content":[{"type":"thinking","thinking":"Plan","signature":"SIGNED"},{"type":"redacted_thinking","data":"OPAQUE"},{"type":"text","text":"Checking."},{"type":"tool_use","id":"call_time","name":"current_time","input":{}}],"stop_reason":"tool_use","usage":{"input_tokens":10,"cache_read_input_tokens":20,"cache_creation_input_tokens":3,"output_tokens":5}}'
++  native-stream
  %+  rap  3
  :~
    'data: {"type":"message_start","message":{"type":"message","role":"assistant","content":[],"stop_reason":null,"usage":{"input_tokens":10,"cache_read_input_tokens":20,"cache_creation_input_tokens":3,"output_tokens":0}}}\0a\0a'
    'data: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":"","signature":""}}\0a\0a'
    'data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"Plan"}}\0a\0a'
    'data: {"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"SIG"}}\0a\0a'
    'data: {"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"NED"}}\0a\0a'
    'data: {"type":"content_block_stop","index":0}\0a\0a'
    'data: {"type":"content_block_start","index":1,"content_block":{"type":"redacted_thinking","data":"OPAQUE"}}\0a\0a'
    'data: {"type":"content_block_stop","index":1}\0a\0a'
    'data: {"type":"content_block_start","index":2,"content_block":{"type":"text","text":""}}\0a\0a'
    'data: {"type":"content_block_delta","index":2,"delta":{"type":"text_delta","text":"Checking."}}\0a\0a'
    'data: {"type":"content_block_stop","index":2}\0a\0a'
    'data: {"type":"content_block_start","index":3,"content_block":{"type":"tool_use","id":"call_time","name":"current_time","input":{}}}\0a\0a'
    'data: {"type":"content_block_delta","index":3,"delta":{"type":"input_json_delta","partial_json":"{"}}\0a\0a'
    'data: {"type":"content_block_delta","index":3,"delta":{"type":"input_json_delta","partial_json":"}"}}\0a\0a'
    'data: {"type":"content_block_stop","index":3}\0a\0a'
    'data: {"type":"message_delta","delta":{"stop_reason":"tool_use"},"usage":{"output_tokens":5}}\0a\0a'
    'data: {"type":"message_stop"}\0a\0a'
  ==
++  chat-body
  '{"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":"Checking.","reasoning":"Plan","reasoning_details":[{"type":"reasoning.text","text":"Plan","signature":"SIGNED","index":0},{"type":"reasoning.encrypted","data":"OPAQUE","index":1}],"tool_calls":[{"id":"call_time","type":"function","function":{"name":"current_time","arguments":"{}"}}]}}]}'
++  chat-stream
  %+  rap  3
  :~
    'data: {"choices":[{"delta":{"reasoning_details":[{"type":"reasoning.text","text":"Pl","signature":"SIG","index":0}]}}]}\0a\0a'
    'data: {"choices":[{"delta":{"reasoning_details":[{"type":"reasoning.text","text":"an","signature":"NED","index":0},{"type":"reasoning.encrypted","data":"OPA","index":1}]}}]}\0a\0a'
    'data: {"choices":[{"delta":{"reasoning_details":[{"type":"reasoning.encrypted","data":"QUE","index":1}]}}]}\0a\0a'
    'data: {"choices":[{"delta":{"content":"Checking.","tool_calls":[{"index":0,"id":"call_time","function":{"name":"current_time","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}\0a\0a'
    'data: [DONE]\0a\0a'
  ==
++  test-native-stream-reassembles-signed-blocks-and-usage
  =/  parsed  (digest:hp native native-stream)
  ?>  ?=(%& -.parsed)
  =/  direct  (digest:hp native native-body)
  ?>  ?=(%& -.direct)
  ;:  weld
      (expect-eq !>((need (de:json:html native-body))) !>((response:a native-stream)))
      (expect-eq !>(p.direct) !>(p.parsed))
      (expect-eq !>([33 5]) !>(u.p.parsed))
      (expect-eq !>('Checking.') !>((display-text:hp native native-stream)))
      %+  expect-eq
        !>((continuation:hp native native-body))
      !>((continuation:hp native native-stream))
  ==
++  test-anthropic-cache-counters-are-separate-from-ordinary-input
  =/  expected
    :~  ['cache_read_tokens' %n '20']
        ['cache_write_tokens' %n '3']
        ['uncached_input_tokens' %n '10']
    ==
  ;:  weld
      (expect-eq !>(expected) !>(cache:(response-metadata:hp native native-body)))
      (expect-eq !>(expected) !>(cache:(response-metadata:hp native native-stream)))
  ==
++  test-openrouter-cache-and-cost-are-reported-once-from-partial-usage
  =/  body
    %+  rap  3
    :~  'data: {"usage":{"prompt_tokens":20,"prompt_tokens_details":{"cached_tokens":3}}}\0a'
        'data: {"provider":"DeepInfra","usage":{"prompt_tokens_details":{"cached_tokens":5}}}\0a'
        'data: {"usage":{"cost":0.002,"prompt_tokens_details":{"cache_write_tokens":2}}}\0a'
        'data: {"usage":{"prompt_tokens":null,"cost":"bad"},"choices":[]}\0a'
        'data: [DONE]\0a'
    ==
  =/  expected
    :~  ['cache_read_tokens' %n '5']
        ['cache_write_tokens' %n '2']
        ['uncached_input_tokens' %n '15']
        ['cost_usd' %n '0.002']
    ==
  =/  summary  (response-details:hp router body |)
  ;:  weld
      (expect-eq !>(expected) !>(cache.summary))
      (expect-eq !>('DeepInfra') !>(inference-provider.summary))
      (expect-eq !>(~) !>(cache:(response-metadata:hp 'https://example.test' body)))
  ==
++  test-chat-and-responses-use-their-own-cache-details-and-keep-zero-reads
  =/  chat
    %^  cat  3
      '{"usage":{"prompt_tokens":15,"cost":0.4,'
    '"prompt_tokens_details":{"cached_tokens":0}}}'
  =/  stream
    %+  rap  3
    :~  'data: {"type":"response.completed","response":{"usage":{"input_tokens":15,'
        '"input_tokens_details":{"cached_tokens":0}}}}\0a'
    ==
  =/  expected  ~[['cache_read_tokens' %n '0'] ['uncached_input_tokens' %n '15']]
  =/  check
    |=  [url=@t body=@t]
    (expect-eq !>(expected) !>(cache:(response-metadata:hp url body)))
  ;:  weld
      (check 'https://api.openai.com/v1/chat/completions' chat)
      (check 'https://api.x.ai/v1/chat/completions' chat)
      (check 'https://api.openai.com/v1/responses' stream)
      (check 'https://cli-chat-proxy.grok.com/v1/responses' stream)
  ==
++  test-unknown-usage-stays-absent-and-zero-cost-is-reported
  =/  bad
    %+  rap  3
    :~  '{"usage":{"prompt_tokens":4,"cost":"private","prompt_tokens_details":'
        '{"cached_tokens":"private","cache_write_tokens":-1}}}'
    ==
  =/  zero  '{"usage":{"prompt_tokens":4,"cost":0}}'
  ;:  weld
      (expect-eq !>(~) !>(cache:(response-metadata:hp router bad)))
      (expect-eq !>(~[['cost_usd' %n '0']]) !>(cache:(response-metadata:hp router zero)))
  ==
++  test-chat-details-reassemble-without-duplicating-text-projection
  ;:  weld
      (expect-eq !>((continuation:hp router chat-body)) !>((continuation:hp router chat-stream)))
      (expect-eq !>((digest:hp router chat-body)) !>((digest:hp router chat-stream)))
  ==
++  test-only-openrouter-routing-labels-are-observed
  =/  stream  'data: {"choices":[]}\0a\0adata: {"provider":"Hyperbolic","choices":[]}\0a\0adata: [DONE]\0a'
  =/  bad  '{"provider":"bad/token","choices":[{"message":{"provider":"private"}}]}'
  ;:  weld
      (expect-eq !>('Hyperbolic') !>(inference-provider:(response-metadata:hp router stream)))
      (expect-eq !>('') !>(inference-provider:(response-metadata:hp 'https://example.test' stream)))
      (expect-eq !>('') !>(inference-provider:(response-metadata:hp router bad)))
  ==
++  test-generic-chat-reasoning-fields-are-optional-and-streamable
  %-  zing
  %+  turn  `(list @t)`~['reasoning' 'reasoning_content']
  |=  field=@t
  =/  body
    %:  rap
      3
      'data: {"choices":[{"delta":{"'
      field
      '":"one "}}]}\0adata: {"choices":[{"delta":{"'
      field
      '":"two"}}]}\0a'
      ~
    ==
  ;:  weld
      %+  expect-eq
        !>((en:json:html (pairs:enjs:format ~[[field %s 'one two']])))
      !>((continuation:hp 'https://example.test/chat/completions' body))
      %+  expect-eq
        !>('')
      !>((continuation:hp router '{"choices":[{"message":{"content":"hello"}}]}'))
  ==
++  test-details-use-ids-without-indices-and-retain-signatures
  =/  first
    %-  need
    (de:json:html '{"type":"reasoning.text","id":"r1","text":"one ","signature":"SIGNED"}')
  =/  second
    %-  need
    (de:json:html '{"type":"reasoning.text","id":"r1","text":"two","signature":null}')
  =/  expected
    %-  need
    %-  de:json:html
    '{"type":"reasoning.text","id":"r1","text":"one two","signature":"SIGNED"}'
  (expect-eq !>(`(list json)`~[expected]) !>((details:w ~[first] ~[second])))
++  test-native-open-block-and-truncated-tool-cannot-complete
  =/  open
    'data: {"type":"message_start","message":{"type":"message","content":[]}}\0adata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"c","name":"current_time","input":{}}}\0adata: {"type":"message_stop"}\0a'
  =/  limited  (put:w (need (de:json:html native-body)) 'stop_reason' [%s 'max_tokens'])
  ;:  weld
      (expect-eq !>(~) !>((mole |.((digest:hp native open)))))
      (expect-eq !>(~) !>((mole |.((digest:hp native (en:json:html limited))))))
  ==
++  continued
  |=  [url=@t raw=@t]
  ^-  view:h
  =/  cfg=config:h  cfg
  =/  parsed  (digest:hp url raw)
  ?>  ?=(%& -.parsed)
  =/  v=view:h  *view:h
  %=  v  config  cfg(url url)  items
      :~  [%user 'Time?']  [%reasoning url model.cfg (continuation:hp url raw)]  it.p.parsed
          [%tool 'call_time' 'current_time' '12:00 UTC']
      ==
  ==
++  test-native-request-preserves-content-and-maps-tools
  =/  v  (continued native native-stream)
  =/  body  (payload:hp v %turn ~)
  =/  messages  (need (get:w body 'messages'))
  ?>  ?=(%a -.messages)
  =/  original  (need (de:json:html native-body))
  =/  tools  (need (get:w body 'tools'))
  ?>  ?=([%a ^] tools)
  =/  result  (need (get:w (snag 2 p.messages) 'content'))
  ?>  ?=([%a ^] result)
  ;:  weld
      (expect-eq !>((get:w original 'content')) !>((get:w (snag 1 p.messages) 'content')))
      (expect-eq !>('tool_result') !>((str:w i.p.result 'type')))
      (expect-eq !>('call_time') !>((str:w i.p.result 'tool_use_id')))
      (expect !>(?=(^ (get:w i.p.tools 'input_schema'))))
      (expect-eq !>(~) !>((get:w i.p.tools 'function')))
      (expect !>(?=(^ (get:w body 'system'))))
  ==
++  test-native-turn-shows-the-answered-message-images-after-its-text
  =/  hotdog  'https://storage.example.com/hotdog.png'
  =/  v=view:h  *view:h
  =.  config.v  cfg
  =.  items.v  ~[[%user (rap 3 '[Image: ' hotdog ']' ~)]]
  =/  messages
    (need (get:w (payload-with-capture:hp v %turn ~ ~ ~ `'Recent posts') 'messages'))
  =/  expected
    %-  need
    %-  de:json:html
    %+  rap  3
    :~  '[{"role":"user","content":[{"type":"text","text":"Recent posts"},'
        '{"type":"text","text":"[Image: '  hotdog  ']"},'
        '{"type":"image","source":{"type":"url","url":"'  hotdog  '"}}]}]'
    ==
  (expect-eq !>(expected) !>(messages))
++  test-continuations-do-not-cross-routes-models-or-compaction
  ^-  tang
  =/  cfg=config:h  cfg
  =/  v  (continued router chat-stream)
  =/  messages  (need (get:w (payload:hp v %turn ~) 'messages'))
  ?>  ?=(%a -.messages)
  =/  assistant  (snag 2 p.messages)
  =/  others=(list json)
    :~  (payload:hp v(config cfg(url router, model 'different')) %turn ~)
        (payload:hp v(config cfg(url 'https://example.test/chat/completions')) %turn ~)
        (payload:hp v %compaction ~)
    ==
  =/  checks=tang
    %-  zing
    %+  turn  others
    |=  body=json
    ^-  tang
    =/  messages  (need (get:w body 'messages'))
    ?>  ?=(%a -.messages)
    (expect !>((levy p.messages |=(msg=json =(~ (get:w msg 'reasoning_details'))))))
  (weld (expect !>(?=(^ (get:w assistant 'reasoning_details')))) checks)
++  test-parallel-tool-results-share-one-user-message
  =/  v  (continued native native-body)
  =.  items.v  (snoc items.v [%tool 'second' 'calculate' '42'])
  =/  messages  (need (get:w (payload:hp v %turn ~) 'messages'))
  ?>  ?=(%a -.messages)
  =/  content  (need (get:w (rear p.messages) 'content'))
  ?>  ?=(%a -.content)
  ;:  weld
      (expect-eq !>(3) !>((lent p.messages)))
      (expect-eq !>(2) !>((lent p.content)))
  ==
++  test-native-incomplete-stream-and-unsigned-thinking-are-rejected
  =/  incomplete
    %^  cat
      3
      'data: {"type":"message_start","message":{"type":"message","content":[]}}\0a'
    ''
  =/  unsigned
    '{"type":"message","content":[{"type":"thinking","thinking":"plan","signature":""}]}'
  =/  error
    %+  digest:hp
      native
    'data: {"type":"error","error":{"type":"overloaded_error","message":"busy"}}\0a'
  ;:  weld
      (expect-eq !>(~) !>((mole |.((response:a incomplete)))))
      (expect-eq !>(~) !>((mole |.((continuation:hp native unsigned)))))
      (expect !>(?=(%| -.error)))
  ==
++  test-native-auth-separates-api-key-and-subscription
  =/  cfg=config:h  cfg
  =/  api
    %^  request-headers:auth
      ~
      cfg(headers ~[['authorization' 'stale'] ['x-api-key' 'stale']])
    'API'
  =/  sub  (request-headers:auth ~ cfg(headers ~[['anthropic-beta' 'oauth-2025-04-20']]) 'TOKEN')
  ;:  weld
      (expect !>((lien api |=([name=@t value=@t] =(['x-api-key' 'API'] [name value])))))
      (expect !>((levy api |=([name=@t value=@t] !=('authorization' name)))))
      %-  expect
      !>((lien api |=([name=@t value=@t] =(['anthropic-version' '2023-06-01'] [name value]))))
      %-  expect
      !>((lien sub |=([name=@t value=@t] =(['authorization' 'Bearer TOKEN'] [name value]))))
      (expect !>((levy sub |=([name=@t value=@t] !=('x-api-key' name)))))
  ==
++  test-anthropic-endpoint-migration-preserves-config
  =/  cfg=config:h  cfg
  =/  old
    %=  cfg  url  'https://api.anthropic.com/v1/chat/completions'  key  'PRIVATE'  headers
        ~[['anthropic-beta' 'oauth-2025-04-20']]
    ==
  =/  migrated  (migrate-config:store old)
  ;:  weld
      (expect-eq !>(old(url native)) !>(migrated))
      (expect-eq !>(migrated) !>((migrate-config:store migrated)))
  ==
::  How each encoding decodes an answer that is empty, blank, only reasoning
::  or cut off at its output limit, as a turn's last step may give: a failure,
::  or the stop reason and text recorded.
::
++  test-odd-answers-decode-as-each-encoding-does
  =/  responses  'https://api.openai.com/v1/responses'
  =/  chat  'https://example.test/v1/chat/completions'
  =/  done  'data: {"type":"response.completed","response":{"usage":{"input_tokens":1,"output_tokens":1}}}\0a\0a'
  =/  start  'data: {"type":"message_start","message":{"type":"message","role":"assistant","content":[],"stop_reason":null,"usage":{"input_tokens":1,"output_tokens":0}}}\0a\0a'
  =/  stop
    |=  reason=@t
    (rap 3 'data: {"type":"message_delta","delta":{"stop_reason":"' reason '"},"usage":{"output_tokens":1}}\0a\0adata: {"type":"message_stop"}\0a\0a' ~)
  =/  text
    |=  body=@t
    %+  rap  3
    :~  'data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\0a\0a'
        'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"'  body  '"}}\0a\0a'
        'data: {"type":"content_block_stop","index":0}\0a\0a'
    ==
  =/  said
    |=  [url=@t body=@t]
    ^-  (each [stop-reason:h @t] @t)
    =/  parsed  (digest:hp url body)
    ?:  ?=(%| -.parsed)  parsed
    ?>  ?=(%assistant -.it.p.parsed)
    [%& stop.p.parsed body.it.p.parsed]
  =/  cases=(list [url=@t body=@t expected=(each [stop-reason:h @t] @t)])
    :~  [chat 'data: {"choices":[{"delta":{"content":""},"finish_reason":"stop"}]}\0a\0adata: [DONE]\0a\0a' [%| empty-answer:hl]]
        [chat 'data: {"choices":[{"delta":{"content":"  "},"finish_reason":"stop"}]}\0a\0adata: [DONE]\0a\0a' [%& %stop '  ']]
        [chat 'data: {"choices":[{"delta":{"reasoning":"Thinking."}}]}\0a\0adata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\0a\0adata: [DONE]\0a\0a' [%| empty-answer:hl]]
        [chat 'data: {"choices":[{"delta":{"content":"Partial"},"finish_reason":"length"}]}\0a\0adata: [DONE]\0a\0a' [%& %length 'Partial']]
        [native (rap 3 start (stop 'end_turn') ~) [%| empty-answer:hl]]
        [native (rap 3 start (text '  ') (stop 'end_turn') ~) [%& %stop '  ']]
        :+  native
          %+  rap  3
          :~  start
              'data: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":"","signature":""}}\0a\0a'
              'data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"Plan"}}\0a\0a'
              'data: {"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"SIGNED"}}\0a\0a'
              'data: {"type":"content_block_stop","index":0}\0a\0a'
              (stop 'end_turn')
          ==
        [%| empty-answer:hl]
        [native (rap 3 start (text 'Partial') (stop 'max_tokens') ~) [%& %length 'Partial']]
        [responses done [%& %stop '']]
        :+  responses
          (rap 3 'data: {"type":"response.output_item.done","item":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"  "}]}}\0a\0a' done ~)
        [%& %stop '  ']
        :+  responses
          (rap 3 'data: {"type":"response.output_item.done","item":{"type":"reasoning","id":"rs","summary":[],"encrypted_content":"OPAQUE"}}\0a\0a' done ~)
        [%& %stop '']
        :+  responses
          (rap 3 'data: {"type":"response.output_item.done","item":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"Partial"}]}}\0a\0adata: {"type":"response.incomplete","response":{}}\0a\0a' ~)
        [%& %length 'Partial']
    ==
  %+  expect-eq
    !>((turn cases |=([url=@t body=@t expected=(each [stop-reason:h @t] @t)] expected)))
  !>((turn cases |=([url=@t body=@t *] (said url body))))
--
