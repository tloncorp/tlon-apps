::  Opt-in: -test /=harness=/tests-integration/harness-drive
::  Execute one batch against a saved fixture. Inspect cards through
::  test-agent and never deliver them to agents or network services.
/-  h=harness, *harness-store
/+  *test-agent, hl=harness, defaults=harness-defaults, ht=harness-tools
/=  head  /app/harness
|%
++  test-tool-batch-shares-edits-and-preserves-deferred-identities
  (eval-mare tool-batch)
::
++  tool-batch
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved=current-state  *current-state
  =/  config  builtin-config:defaults
  =.  tools.config  ~[%skills %skill-write %author %web]
  =/  calls=(list tool-call:h)
    :~  ['write' 'write_skill' '{"name":"sample","description":"Sample","body":"First body"}']
        ['read-first' 'read_skill' '{"name":"sample"}']
        ['propose' 'propose_skill' '{"name":"sample","description":"Sample","body":"Second body"}']
        ['commit' 'commit_skill' '{"name":"sample"}']
        ['read-second' 'read_skill' '{"name":"sample"}']
        ['delete' 'delete_skill' '{"name":"sample"}']
        ['read-deleted' 'read_skill' '{"name":"sample"}']
        ['stage' 'propose_skill' '{"name":"draft","description":"Draft","body":"Unpublished"}']
        ['discard' 'discard_skill' '{"name":"draft"}']
        ['rejected' 'curl' '{"url":"https://example.com/"}']
        ['fetch' 'http_fetch' '{"url":"https://example.com/"}']
    ==
  =/  log=(list event:h)
    :~  [%llm-completed 6 %tool-calls [0 0] [%assistant '' calls]]
        [%config-replaced (pin:hl config)]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'batch' [log 7])
  ;<  ~  bind:m
    (jab-bowl |=(b=bowl b(our ~zod, src ~zod, dap %harness, now ~2026.10.1)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  result=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%retry 'batch']))
  ;<  =vase  bind:m  get-save
  =/  after  !<(current-state vase)
  =/  session  (~(got by sessions.after) 'batch')
  =/  completed
    %+  murn  (flop log.session)
    |=  event=event:h
    ^-  (unit [id=@t body=@t])
    ?.  ?=(%tool-completed -.event)  ~
    `[call-id.event body.event]
  =/  expected=(list [id=@t body=@t])
    :~  ['write' 'skill \'sample\' written']
        ['read-first' 'First body']
        ['propose' 'skill \'sample\' staged — rehearse it before committing']
        ['commit' 'skill \'sample\' committed to the live library']
        ['read-second' 'Second body']
        ['delete' 'skill \'sample\' deleted']
        ['read-deleted' 'error: no such skill: sample']
        ['stage' 'skill \'draft\' staged — rehearse it before committing']
        ['discard' 'staged skill \'draft\' discarded']
        ['rejected' 'rejected: tool is not granted for this session']
    ==
  =/  requested
    %+  skim  (flop log.session)
    |=(event=event:h ?=(%tool-requested-2 -.event))
  =/  expected-requests=(list event:h)
    :~  [%tool-requested-2 7 'fetch' 'http_fetch']
    ==
  =/  deferred
    %+  murn  result
    |=  =card
    ^-  (unit wire)
    ?.  ?=([%pass * *] card)  ~
    ?.  ?=([%tool-2 *] p.card)  ~
    `p.card
  ;<  ~  bind:m  (ex-equal !>(completed) !>(expected))
  ;<  ~  bind:m  (ex-equal !>(requested) !>(expected-requests))
  ;<  ~  bind:m  (ex-equal !>(skills.after) !>(~))
  ;<  ~  bind:m  (ex-equal !>(staged.after) !>(~))
  ;<  ~  bind:m  (ex-equal !>(next-req.session) !>(7))
  (ex-equal !>(deferred) !>(~[/tool-2/batch/7/fetch]))
::  Run one batch of HTTP tool calls with the given answer to whether the
::  ship is fake. Produce each completed call's text and each Iris request.
::
++  http-batch
  |=  [calls=(list tool-call:h) fake=?]
  =/  m  (mare ,[(list [id=@t body=@t]) (list card)])
  ^-  form:m
  =/  saved=current-state  *current-state
  =/  config  builtin-config:defaults
  =.  tools.config  ~[%web %curl]
  =/  log=(list event:h)
    :~  [%llm-completed 6 %tool-calls [0 0] [%assistant '' calls]]
        [%config-replaced (pin:hl config)]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'batch' [log 7])
  ;<  ~  bind:m
    (jab-bowl |=(b=bowl b(our ~zod, src ~zod, dap %harness, now ~2026.10.1)))
  ;<  ~  bind:m
    (set-scry-gate |=(p=path `!>(&(fake ?=([%j @ %fake @ ~] p)))))
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  result=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%retry 'batch']))
  ;<  =vase  bind:m  get-save
  =/  session  (~(got by sessions:!<(current-state vase)) 'batch')
  =/  completed
    %+  murn  (flop log.session)
    |=  event=event:h
    ^-  (unit [id=@t body=@t])
    ?.  ?=(%tool-completed -.event)  ~
    `[call-id.event body.event]
  =/  requests
    %+  skim  result
    |=  =card
    ?=([%pass * %arvo %i %request *] card)
  (pure:m completed requests)
::
++  test-a-real-ship-sends-http-tools-only-to-dns-names
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  calls=(list tool-call:h)
    :~  ['local' 'curl' '{"url":"https://printer.local/"}']
        ['plain' 'http_fetch' '{"url":"http://example.com:8443/"}']
        ['named' 'curl' '{"url":"https://example.com/"}']
    ==
  ;<  [completed=(list [id=@t body=@t]) requests=(list card)]  bind:m
    (http-batch calls |)
  ;<  ~  bind:m
    %+  ex-equal
      !>(completed)
    !>  ^-  (list [id=@t body=@t])
        :~  ['local' 'error: curl takes an https:// URL whose host is a DNS name; IP addresses, local or reserved names, and credentials in the URL are not accepted']
            ['plain' 'error: http_fetch takes an https:// URL, or http:// on port 80, whose host is a DNS name; IP addresses, local or reserved names, and credentials in the URL are not accepted']
        ==
  %+  ex-equal
    !>(requests)
  !>  ^-  (list card)
      :~  :*  %pass  /tool-2/batch/7/named  %arvo  %i  %request
              [%'GET' 'https://example.com/' ~ ~]
              [0 0]
      ==  ==
::
++  test-http-fetch-pages-a-long-body-and-curl-keeps-its-own-cut
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  body=@t  (rap 3 (reap 1.000 'line 12345\0a'))
  =/  response=client-response:iris
    [%finished [200 ~] `['text/plain; charset=utf-8' (as-octs:mimes:html body)]]
  =/  calls=(list tool-call:h)
    :~  ['first' 'http_fetch' '{"url":"https://example.com/"}']
        ['rest' 'http_fetch' '{"url":"https://example.com/","offset":"8000"}']
        ['raw' 'curl' '{"url":"https://example.com/"}']
    ==
  ;<  *  bind:m  (http-batch calls |)
  ;<  *  bind:m  (do-arvo /tool-2/batch/7/first [%iris %http-response response])
  ;<  *  bind:m  (do-arvo /tool-2/batch/7/rest [%iris %http-response response])
  ;<  *  bind:m  (do-arvo /tool-2/batch/7/raw [%iris %http-response response])
  ;<  =vase  bind:m  get-save
  =/  session  (~(got by sessions:!<(current-state vase)) 'batch')
  =/  completed
    %+  murn  (flop log.session)
    |=  event=event:h
    ^-  (unit [id=@t body=@t])
    ?.  ?=(%tool-completed -.event)  ~
    `[call-id.event body.event]
  %+  ex-equal
    !>(completed)
  !>  ^-  (list [id=@t body=@t])
      :~  :-  'first'
          %+  rap  3
          :~  'HTTP 200\0a\0a'
              (end [3 8.000] body)
              '\0a\0a[bytes 0-7999 of 11000, text/plain; pass offset 8000 to read on]'
          ==
          :-  'rest'
          %+  rap  3
          :~  'HTTP 200\0a\0a'
              (rsh [3 8.000] body)
              '\0a\0a[bytes 8000-10999 of 11000, text/plain; end of body]'
          ==
          ['raw' (response:curl:ht response)]
      ==
++  test-http-fetch-with-an-offset-into-no-body-says-it-is-past-the-end
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  response=client-response:iris  [%finished [200 ~] ~]
  =/  calls=(list tool-call:h)
    :~  ['start' 'http_fetch' '{"url":"https://example.com/"}']
        ['later' 'http_fetch' '{"url":"https://example.com/","offset":"8000"}']
    ==
  ;<  *  bind:m  (http-batch calls |)
  ;<  *  bind:m  (do-arvo /tool-2/batch/7/start [%iris %http-response response])
  ;<  *  bind:m  (do-arvo /tool-2/batch/7/later [%iris %http-response response])
  ;<  =vase  bind:m  get-save
  =/  session  (~(got by sessions:!<(current-state vase)) 'batch')
  =/  completed
    %+  murn  (flop log.session)
    |=  event=event:h
    ^-  (unit [id=@t body=@t])
    ?.  ?=(%tool-completed -.event)  ~
    `[call-id.event body.event]
  %+  ex-equal
    !>(completed)
  !>  ^-  (list [id=@t body=@t])
      :~  ['start' 'HTTP 200\0a\0a']
          :-  'later'
          'HTTP 200\0a\0aerror: offset 8000 is past the end of the body (0 bytes)'
      ==
++  test-a-fake-ship-sends-http-tools-to-local-hosts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [completed=(list [id=@t body=@t]) requests=(list card)]  bind:m
    (http-batch ~[['local' 'curl' '{"url":"http://localhost/"}']] &)
  ;<  ~  bind:m  (ex-equal !>(completed) !>(~))
  %+  ex-equal
    !>(requests)
  !>  ^-  (list card)
      :~  :*  %pass  /tool-2/batch/7/local  %arvo  %i  %request
              [%'GET' 'http://localhost/' ~ ~]
              [0 0]
      ==  ==
--
