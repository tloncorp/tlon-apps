/-  h=harness
/+  *test, effects=harness-effects
|%
++  fetch
  |=  args=@t
  (~(fetch-card effects [*bowl:gall ~]) | 's' 1 ['call' 'http_fetch' args])
++  test-fetch-is-get-with-no-body-headers-redirects-or-retries
  =/  got  (fetch '{"url":"https://example.com/"}')
  =/  expected=(each card:agent:gall @t)
    &+[%pass /tool-2/s/1/call %arvo %i %request [%'GET' 'https://example.com/' ~ ~] [0 0]]
  (expect-eq !>(expected) !>(got))
++  test-fetch-accepts-explicit-get-for-older-clients
  %+  expect-eq
    !>((fetch '{"url":"https://example.com/"}'))
  !>((fetch '{"url":"https://example.com/","method":"GET"}'))
++  test-fetch-with-an-offset-sends-the-same-request
  =/  plain  (fetch '{"url":"https://example.com/"}')
  ;:  weld
      (expect-eq !>(plain) !>((fetch '{"url":"https://example.com/","offset":"8000"}')))
      (expect-eq !>(plain) !>((fetch '{"url":"https://example.com/","offset":"0"}')))
  ==
++  test-fetch-refuses-an-offset-that-is-not-a-decimal-string
  =/  args=(list @t)
    :~  '{"url":"https://example.com/","offset":8000}'
        '{"url":"https://example.com/","offset":"-1"}'
        '{"url":"https://example.com/","offset":"08000"}'
        '{"url":"https://example.com/","offset":"8.000"}'
        '{"url":"https://example.com/","offset":"abc"}'
    ==
  %+  expect-eq
    !>((turn args |=(* `(each card:agent:gall @t)`|+'error: bad tool arguments')))
  !>((turn args fetch))
++  test-fetch-rejects-mutations-and-bodies-before-dispatch
  =/  args=(list @t)
    :~  '{"url":"https://example.com/","method":"POST"}'
        '{"url":"https://example.com/","method":"DELETE"}'
        '{"url":"https://example.com/","method":1}'
        '{"url":"https://example.com/","body":""}'
        '{"url":"https://example.com/","body":{"x":1}}'
        '{"url":"file:///private"}'
        '{"url":"http://127.0.0.1/test\\n"}'
        '{"url":"https://user:secret@example.com/"}'
        '{"url":"https://example.com/#fragment"}'
        '{"url":"https://example.com/a@b"}'
        '{"url":"http://"}'
    ==
  (expect !>((levy args |=(arg=@t =(%| -:(fetch arg))))))
--
