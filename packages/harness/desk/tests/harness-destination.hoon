/-  h=harness
/+  *test, curl=harness-curl, effects=harness-effects, destination=harness-destination
|%
++  args
  |=  url=@t
  (en:json:html (pairs:enjs:format ~[['url' s+url]]))
++  curl-call
  |=  [fake=? arguments=@t]
  (request-card:curl fake 's' 7 ['call' 'curl' arguments])
++  fetch-call
  |=  [fake=? arguments=@t]
  (~(fetch-card effects [*bowl:gall ~]) fake 's' 1 ['call' 'http_fetch' arguments])
::  Rows a call does not answer as expected, so a failure names them.
++  curl-misses
  |=  [fake=? urls=(list @t) expected=$-(@t (each card:agent:gall @t))]
  (skip urls |=(url=@t =((expected url) (curl-call fake (args url)))))
++  fetch-misses
  |=  [fake=? urls=(list @t) expected=$-(@t (each card:agent:gall @t))]
  (skip urls |=(url=@t =((expected url) (fetch-call fake (args url)))))
++  curl-card
  |=  url=@t
  ^-  (each card:agent:gall @t)
  &+[%pass /tool-2/s/7/call %arvo %i %request [%'GET' url ~ ~] [0 0]]
++  fetch-card
  |=  url=@t
  ^-  (each card:agent:gall @t)
  &+[%pass /tool-2/s/1/call %arvo %i %request [%'GET' url ~ ~] [0 0]]
++  curl-refusal
  |=  @t
  ^-  (each card:agent:gall @t)
  |+(refusal:destination %curl)
++  fetch-refusal
  |=  @t
  ^-  (each card:agent:gall @t)
  |+(refusal:destination %http-fetch)
++  control-refusal
  |=  @t
  ^-  (each card:agent:gall @t)
  |+control-refusal:destination
++  bad-arguments
  |=  @t
  ^-  (each card:agent:gall @t)
  |+'error: bad tool arguments'
::  Hosts neither tool takes, whatever the scheme. Each parses.
++  parsed-hosts
  ^-  (list @t)
  :~  'https://127.0.0.1/'
      'https://10.0.0.1/x'
      'https://example/'
      'https://example.c0m/'
      'https://printer.local/'
      'https://api.cluster.local/'
      'https://a.localhost/'
      'https://a.internal/'
      'https://a.lan/'
      'https://a.home/'
      'https://a.arpa/'
      'https://a.svc/'
  ==
::  Hosts neither tool takes that do not parse.
++  unparsed-hosts
  ^-  (list @t)
  :~  'https://[::1]/'
      'https://0x7f.1/'
      'https://127.1/'
      'https://2130706433/'
      'https://example.com./'
      'https://user:secret@example.com/'
      'https://example.org@example.com/'
  ==
++  control-urls
  ^-  (list @t)
  :~  'https://example.com/a%0db'
      'https://example.com/a%0ab'
      'https://example.com/a%00b'
      'https://example.com/a%7fb'
      'https://example.com/x?k=a%0db'
      'https://example.com/x?k=a%0ab'
      'https://example.com/x?k=a%00b'
      'https://example.com/x?k=a%7fb'
  ==
::
++  test-curl-takes-https-urls-with-dns-hosts
  %+  expect-eq  !>(~)
  !>  %^  curl-misses  |
        :~  'https://example.com'
            'https://api.example.com:8443/x'
            'https://API.Example.COM/'
            'https://example.com/x/a@b'
            'https://example.com/x?y=a%40b'
        ==
      curl-card
++  test-curl-refuses-other-schemes-and-hosts
  %+  expect-eq  !>(~)
  !>  %^  curl-misses  |
        :*  'http://example.com/'
            'http://example.com:8443/'
            (weld parsed-hosts unparsed-hosts)
        ==
      curl-refusal
++  test-every-ship-refuses-a-curl-redirect-budget
  ;:  weld
    %+  expect-eq
      !>(|+redirect-refusal:destination)
    !>((curl-call | '{"url":"https://example.com/","redirects":1}'))
  ::
    %+  expect-eq
      !>(|+redirect-refusal:destination)
    !>((curl-call & '{"url":"https://example.com/","redirects":1}'))
  ::
    %+  expect-eq
      !>((curl-card 'https://example.com/'))
    !>((curl-call | '{"url":"https://example.com/","redirects":0}'))
  ==
++  test-every-ship-refuses-the-listed-curl-headers-in-any-case
  %+  expect-eq
    !>  :~  |+header-refusal:destination
            |+header-refusal:destination
            |+header-refusal:destination
        ==
  !>  :~  (curl-call | '{"url":"https://example.com/","headers":{"metadata-FLAVOR":"x"}}')
          (curl-call | '{"url":"https://example.com/","headers":{"X-Google-Metadata-REQUEST":"x"}}')
          (curl-call & '{"url":"https://example.com/","headers":{"Metadata-Flavor":"x"}}')
      ==
++  test-http-fetch-takes-https-and-http-on-port-80-with-dns-hosts
  %+  expect-eq  !>(~)
  !>  %^  fetch-misses  |
        :~  'https://example.com'
            'https://api.example.com:8443/x'
            'https://API.Example.COM/'
            'http://example.com'
            'http://example.com:80/'
        ==
      fetch-card
::  The parse keeps the top-level label first.
++  test-both-tools-take-an-xn-top-level-label
  ;:  weld
    %+  expect-eq
      !>((some `host:eyre`[%& ~['xn--p1ai' 'xn--e1afmkfd']]))
    !>((bind (de-purl:html 'https://xn--e1afmkfd.xn--p1ai/') |=(=purl:eyre r.p.purl)))
  ::
    %+  expect-eq  !>(~)
    !>((curl-misses | ~['https://xn--e1afmkfd.xn--p1ai/'] curl-card))
  ::
    %+  expect-eq  !>(~)
    !>  %^  fetch-misses  |
          :~  'https://xn--e1afmkfd.xn--p1ai/'
              'http://xn--e1afmkfd.xn--p1ai/'
              'http://xn--e1afmkfd.xn--p1ai:80/'
          ==
        fetch-card
  ==
++  test-http-fetch-refuses-other-ports-and-hosts
  %+  expect-eq  !>(~)
  !>  %^  fetch-misses  |
        :*  'http://example.com:8443/'
            (weld parsed-hosts unparsed-hosts)
        ==
      fetch-refusal
++  test-a-fake-ship-skips-the-destination-checks
  ;:  weld
    %+  expect-eq  !>(~)
    !>  %^  curl-misses  &
          ['http://example.com:8443/' parsed-hosts]
        curl-card
  ::
    %+  expect-eq  !>(~)
    !>  %^  fetch-misses  &
          ['http://example.com:8443/' parsed-hosts]
        fetch-card
  ==
::  A fake ship still refuses a URL that does not parse.
++  test-a-fake-ship-refuses-urls-that-do-not-parse
  ;:  weld
    %+  expect-eq  !>(~)
    !>((curl-misses & unparsed-hosts bad-arguments))
  ::
    %+  expect-eq  !>(~)
    !>((fetch-misses & unparsed-hosts bad-arguments))
  ==
++  test-every-ship-refuses-control-characters-in-path-and-query
  ;:  weld
    (expect-eq !>(~) !>((curl-misses | control-urls control-refusal)))
    (expect-eq !>(~) !>((curl-misses & control-urls control-refusal)))
    (expect-eq !>(~) !>((fetch-misses | control-urls control-refusal)))
    (expect-eq !>(~) !>((fetch-misses & control-urls control-refusal)))
    %+  expect-eq  !>(~)
    !>((curl-misses & ~['http://localhost/a%0db' 'http://localhost/x?k=%0a'] control-refusal))
  ==
--
