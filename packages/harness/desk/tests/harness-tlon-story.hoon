/-  d=story
/+  *test, story=harness-tlon-story
|%
++  test-group-and-channel-cards-survive-a-round-trip
  =/  cards=story:d
    :~  [%block %cite %group ~zod %work]
        [%block %cite %chan [%chat ~nec %general] ~]
        [%block %cite %chan [%diary ~zod %blog] ~]
        [%block %cite %chan [%heap ~zod %gallery] ~]
        [%block %cite %chan [%notes ~zod %book] ~]
    ==
  =/  text
    %+  rap  3
    :~  '/1/group/~zod/work\0aref:/1/chan/chat/~nec/general\0a'
        '/1/chan/diary/~zod/blog\0a/1/chan/heap/~zod/gallery\0a/1/chan/notes/~zod/book'
    ==
  ;:  weld
      (expect-eq !>(cards) !>((text-to-story:story text)))
      (expect-eq !>(cards) !>((text-to-story:story (story-to-text:story cards))))
  ==
++  test-channel-references-keep-the-post-and-reply-they-name
  =/  cards=story:d
    :~  [%block %cite %chan [%chat ~nec %general] /msg/123/456]
        [%block %cite %chan [%heap ~zod %gallery] /curio/1.234]
        [%block %cite %chan [%diary ~zod %blog] /note/123]
    ==
  (expect-eq !>(cards) !>((text-to-story:story (story-to-text:story cards))))
++  test-prose-around-a-group-or-channel-keeps-real-mentions
  =/  expected=story:d
    :~  [%inline ~[[%ship ~bud] ', join']]
        [%block %cite %group ~zod %work]
        [%inline ~['then open']]
        [%block %cite %chan [%chat ~zod %general] ~]
    ==
  %+  expect-eq  !>(expected)
  !>((text-to-story:story '~bud, join ref:/1/group/~zod/work then open /1/chan/chat/~zod/general/'))
++  test-a-note-path-is-a-cite-not-a-mention-of-its-host
  =/  expected=story:d  ~[[%block %cite %chan [%notes ~zod %work] /note/42]]
  =/  forms=(list @t)
    :~  '/1/chan/notes/~zod/work/note/42'
        'ref:/1/chan/notes/~zod/work/note/42'
        'Ref: /1/chan/notes/~zod/work/note/42'
        (story-to-text:story expected)
    ==
  %+  expect-eq
    !>((reap (lent forms) expected))
  !>((turn forms text-to-story:story))
++  test-a-note-card-keeps-the-text-and-styling-around-it
  =/  expected=story:d
    :~  [%inline ~[[%bold ~['Saved']] ' here:']]
        [%block %cite %chan [%notes ~nec %trip] /note/1.234]
        [%inline ~['Next steps']]
    ==
  %+  expect-eq  !>(expected)
  !>((text-to-story:story '**Saved** here: ref:/1/chan/notes/~nec/trip/note/1.234\0a\0aNext steps'))
++  test-malformed-citations-and-web-addresses-stay-text
  =/  cases=(list @t)
    :~  'ref:/this/that/note'
        '/1/group/~zod/work/extra'
        'ref:/1/group/~zod/9work'
        '/1/chan/chat/~zod'
        '/1/chan/2chat/~zod/general'
        '/1/chan/chat/~zod/general/msg/0'
        '/1/chan/chat/~zod/general/msg/1/2/3'
        '[citation: /1/chan/chat/~zod/general'
        '/1/chan/notes/~zod/work/note/0'
        '/1/chan/notes/~zod/work/note/3/4'
        '/1/chan/notes/~zod/work/note/1.2'
        '/1/chan/notes/~zod/9work/note/42'
        '/1/chan/notes/~notaship/work/note/42'
        'https://'
        'https://user:pass@example.com/path'
        'https://example.com:80800/test'
        'prefixhttps://example.com'
        'javascript:alert(1)'
    ==
  %-  zing
  %+  turn  cases
  |=  text=@t
  (expect-eq !>(`story:d`~[[%inline ~[text]]]) !>((text-to-story:story text)))
++  test-a-url-on-its-own-line-is-a-link-card
  =/  url  'https://linear.app/tlon/issue/TLON-7712/harness-bot-written-note-references'
  =/  expected=story:d
    :~  [%inline ~['Here is the issue link:']]
        [%block %link url ~]
        [%inline ~[[%bold ~['TLON-7712']]]]
    ==
  %+  expect-eq  !>(expected)
  !>((text-to-story:story (rap 3 'Here is the issue link:\0a\0a' url '\0a\0a**TLON-7712**' ~)))
++  test-adjacent-cards-keep-their-place-between-lines
  =/  url  'https://example.com:8080/path_(section)?key=abc==#part'
  =/  text  (rap 3 '## First\0a  /1/chan/notes/~zod/work/note/42 \0a' url '\0d\0aLast' ~)
  =/  expected=story:d
    :~  [%block %header %h2 ~['First']]
        [%block %cite %chan [%notes ~zod %work] /note/42]
        [%block %link url ~]
        [%inline ~['Last']]
    ==
  (expect-eq !>(expected) !>((text-to-story:story text)))
++  test-only-sentence-punctuation-is-left-out-of-a-link
  =/  url  'https://en.wikipedia.org/wiki/Yahoo!'
  =/  other  'https://example.com/page'
  =/  expected=story:d  ~[[%block %link url ~] [%inline ~['See ' [%link other other] '.']]]
  %+  expect-eq  !>(expected)
  !>((text-to-story:story (rap 3 url '\0aSee ' other '.' ~)))
++  test-a-url-in-prose-keeps-its-destination-and-leaves-punctuation-outside
  =/  url  'http://example.com/1/chan/notes/~zod/work/note/42?q[]=yes#top'
  =/  text  (rap 3 'See (' url '), please.' ~)
  =/  expected=story:d  ~[[%inline ~['See (' [%link url url] '), please.']]]
  ;:  weld
      (expect-eq !>(expected) !>((text-to-story:story text)))
      (expect-eq !>(text) !>((story-to-text:story expected)))
  ==
++  test-code-examples-do-not-create-cards
  =/  sample  '/1/group/~zod/work\0a/1/chan/chat/~zod/general\0aref:/1/chan/notes/~zod/work/note/42\0ahttps://example.com\0aend'
  =/  expected=story:d
    ~[[%inline ~[[%inline-code sample]]] [%block %code (cat 3 sample '\0a') 'md']]
  %+  expect-eq  !>(expected)
  !>((text-to-story:story (rap 3 '`' sample '`\0a\0a```md\0a' sample '\0a```' ~)))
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
++  test-image-whose-query-holds-a-raw-at-and-dollar-is-shown-encoded
  %+  expect-eq
    !>('[Image: https://storage.example/@zod/a.png?sig=a%40b%24c&exp=1%3D2#top]')
  !>((pictured '' 'https://storage.example/@zod/a.png?sig=a@b$c&exp=1=2#top'))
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
      !>('https://s.example/a/b+c?d=e&f=g;h:i%40j,k!l%24m\'n(o)p*q~r#s%2f%2F%7e')
    !>((encode-url:story 'https://s.example/a/b+c?d=e&f=g;h:i@j,k!l$m\'n(o)p*q~r#s%2f%2F%7e' |))
    (expect-eq !>('https://s.example/a%20%2312') !>((encode-url:story 'https://s.example/a #12' &)))
    (expect-eq !>('https://s.example/%251%252g') !>((encode-url:story 'https://s.example/%1%2g' |)))
  ==
++  test-encode-url-encodes-what-a-query-may-not-hold-raw
  ;:  weld
    %+  expect-eq
      !>('https://s.example/a.pdf?x=a%40b')
    !>((encode-url:story 'https://s.example/a.pdf?x=a@b' |))
    %+  expect-eq
      !>('https://s.example/a.pdf?x=a%24b')
    !>((encode-url:story 'https://s.example/a.pdf?x=a$b' |))
    %+  expect-eq
      !>('https://s.example/a.pdf?x=a%3Db%3D&y=c;z=d%3D')
    !>((encode-url:story 'https://s.example/a.pdf?x=a=b=&y=c;z=d=' |))
    %+  expect-eq
      !>('https://s.example/a.pdf?x%40=a%40')
    !>((encode-url:story 'https://s.example/a.pdf?x@=a@' |))
    %+  expect-eq
      !>('https://s.example?x=%40')
    !>((encode-url:story 'https://s.example?x=@' |))
    ::  A ? inside the query starts nothing new.
    %+  expect-eq
      !>('https://s.example/a?x=b?c%3D%40')
    !>((encode-url:story 'https://s.example/a?x=b?c=@' |))
    ::  The path keeps @ and $, where they parse.
    %+  expect-eq
      !>('https://s.example/@a$b/c.pdf')
    !>((encode-url:story 'https://s.example/@a$b/c.pdf' |))
    ::  Separators, an empty pair and a leading = are left as they are.
    %+  expect-eq
      !>('https://s.example/a?&x=1&&=y;')
    !>((encode-url:story 'https://s.example/a?&x=1&&=y;' |))
    ::  Without .hash a fragment ends the query; with it, # is query text.
    %+  expect-eq
      !>('https://s.example/a?x=%40#y=@=')
    !>((encode-url:story 'https://s.example/a?x=@#y=@=' |))
    %+  expect-eq
      !>('https://s.example/a?x=%40%23y%3D%40%3D')
    !>((encode-url:story 'https://s.example/a?x=@#y=@=' &))
    ::  A # before the query, without .hash, starts the fragment.
    %+  expect-eq
      !>('https://s.example/a#b?x=@')
    !>((encode-url:story 'https://s.example/a#b?x=@' |))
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
        'https://storage.example/@a$b.pdf?sig=a@b$c=d&e=f=g;h#i@j=k'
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
