/-  d=story
/+  *test, story=harness-tlon-story
|%
++  test-inline-parser-preserves-plain-text-and-empty-input
  ;:  weld
      (expect-eq !>(`(list inline:d)`~) !>((parse-inlines:story '')))
      (expect-eq !>(`(list inline:d)`~['Plain text.']) !>((parse-inlines:story 'Plain text.')))
  ==
++  test-inline-parser-flushes-text-around-each-kind
  =/  expected=(list inline:d)
    :~  'a '  [%ship ~zod]  ' '  [%bold ~['b']]  ' '  [%italics ~['i']]  ' '
        [%strike ~['s']]  ' '  [%inline-code 'c']  ' '  [%link 'https://example.com' 'l']
        [%break ~]  'z'
    ==
  %+  expect-eq
    !>(expected)
  !>((parse-inlines:story 'a ~zod **b** *i* ~~s~~ `c` [l](https://example.com)\0az'))
++  test-inline-parser-preserves-unclosed-markers-as-text
  =/  examples=(list @t)
    :~  '[label'  '[label](url'  '**open'  '*open'  '~~open'  '`open'  '~notaship'
    ==
  %-  zing
  %+  turn  examples
  |=  text=@t
  (expect-eq !>(`(list inline:d)`~[text]) !>((parse-inlines:story text)))
++  test-inline-parser-retains-paired-marker-precedence
  =/  cases=(list [text=@t expected=(list inline:d)])
    :~  ['**open*' ~['*' [%italics ~['open']]]]
        ['~~zod' ~['~' [%ship ~zod]]]
        ['***bold***' ~[[%bold ~['*bold']] '*']]
    ==
  %-  zing
  %+  turn  cases
  |=  [text=@t expected=(list inline:d)]
  (expect-eq !>(expected) !>((parse-inlines:story text)))
++  test-inline-parser-keeps-styled-and-code-bodies-literal
  =/  expected=(list inline:d)
    ~[[%bold ~['a *b* ~zod']] ' ' [%inline-code '**bold** ~zod']]
  %+  expect-eq
    !>(expected)
  !>((parse-inlines:story '**a *b* ~zod** `**bold** ~zod`'))
++  test-inline-parser-retains-empty-delimited-values-and-breaks
  =/  expected=(list inline:d)
    :~  [%bold ~['']]  [%strike ~['']]  [%inline-code '']  [%link '' '']
        [%break ~]  [%break ~]
    ==
  (expect-eq !>(expected) !>((parse-inlines:story '****~~~~``[]()\0a\0a')))
++  test-inline-recognizer-returns-the-unconsumed-tail
  =/  expected=(unit [value=inline:d rest=tape])  `[[%bold ~['b']] "tail"]
  ;:  weld
      (expect-eq !>(expected) !>((parse-inline:story "**b**tail")))
      (expect-eq !>(`(unit [inline:d tape])`~) !>((parse-inline:story "plain")))
      (expect-eq !>(`(unit [inline:d tape])`~) !>((parse-inline:story "")))
  ==
++  pictured
  |=  [alt=@t src=@t]
  ^-  @t
  (story-to-text:story `story:d`~[[%block [%image src 0 0 alt]]])
++  test-image-with-a-space-in-its-address-is-shown-encoded
  ;:  weld
    %+  expect-eq
      !>('[Image: https://storage.example/~sampel-palnet/hot%20dog.png]')
    !>((pictured '' 'https://storage.example/~sampel-palnet/hot dog.png'))
    %+  expect-eq
      !>('[Image: lunch - https://storage.example/~sampel-palnet/hot%20dog.png]')
    !>((pictured 'lunch' 'https://storage.example/~sampel-palnet/hot dog.png'))
    %+  expect-eq
      !>('[Image: https://storage.example/hot%20dog.png?size=2#top]')
    !>((pictured '' 'https://storage.example/hot dog.png?size=2#top'))
  ==
++  test-encode-url-encodes-only-after-the-authority
  ;:  weld
    %+  expect-eq
      !>('https://storage.example:8443/a%20b')
    !>((encode-url:story 'https://storage.example:8443/a b' |))
    %+  expect-eq
      !>('https://user name@storage example')
    !>((encode-url:story 'https://user name@storage example' |))
    %+  expect-eq
      !>('https://user name@storage.example/a%20b')
    !>((encode-url:story 'https://user name@storage.example/a b' |))
    (expect-eq !>('not a url') !>((encode-url:story 'not a url' |)))
    (expect-eq !>('/a b') !>((encode-url:story '/a b' |)))
    (expect-eq !>('a b://c/d e') !>((encode-url:story 'a b://c/d e' |)))
  ==
++  test-encode-url-encodes-unsafe-bytes-and-keeps-escapes
  ;:  weld
    %+  expect-eq
      !>('https://s.example/%01%09%20%7F%C3%A9%22%3C%3E%5B%5D%5C%5E%60%7B%7C%7D%25')
    !>((encode-url:story (rap 3 'https://s.example/' 1 '\09 ' 127 'é"<>[]\\^`{|}%' ~) |))
    %+  expect-eq
      !>('https://s.example/a/b+c?d=e&f=g;h:i@j,k!l$m\'n(o)p*q~r#s%2f%2F%7e')
    !>((encode-url:story 'https://s.example/a/b+c?d=e&f=g;h:i@j,k!l$m\'n(o)p*q~r#s%2f%2F%7e' |))
    (expect-eq !>('https://s.example/a%20%2312') !>((encode-url:story 'https://s.example/a #12' &)))
    (expect-eq !>('https://s.example/%251%252g') !>((encode-url:story 'https://s.example/%1%2g' |)))
  ==
++  test-encode-url-leaves-a-url-holding-a-zero-byte-as-it-is
  =/  host=@t  (can 3 ~[[17 'https://s.example'] [1 0] [8 '/a b.png']])
  =/  scheme=@t  (can 3 ~[[2 'ht'] [1 0] [23 'tps://s.example/a b.png']])
  =/  path=@t  (can 3 ~[[19 'https://s.example/a'] [1 0] [5 'b.png']])
  ;:  weld
    (expect-eq !>(host) !>((encode-url:story host |)))
    (expect-eq !>(host) !>((encode-url:story host &)))
    (expect-eq !>(`@t`(rap 3 '[Image: ' host ']' ~)) !>((pictured '' host)))
    (expect-eq !>(scheme) !>((encode-url:story scheme |)))
    (expect-eq !>(path) !>((encode-url:story path |)))
  ==
++  test-encode-url-is-idempotent
  =/  urls=(list @t)
    :~  'https://storage.example/50% off #1/é [x].pdf?q=a b'
        'https://storage.example/report%20final.pdf'
        'https://storage.example'
    ==
  %-  zing
  %+  turn  urls
  |=  url=@t
  =/  once  (encode-url:story url &)
  =/  kept  (encode-url:story url |)
  %+  weld
    (expect-eq !>(once) !>((encode-url:story once &)))
  (expect-eq !>(kept) !>((encode-url:story kept |)))
--
