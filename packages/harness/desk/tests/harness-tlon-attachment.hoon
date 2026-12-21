/-  t=harness-tlon
/+  *test, attachment=harness-tlon-attachment
|%
++  args
  |=  fields=(list [@t json])
  (pairs:enjs:format fields)
++  gallery  `destination:t`[%channel [%heap ~nec %pics] ~]
++  chat  `destination:t`[%channel [%chat ~nec %talk] ~]
++  dm  `destination:t`[%dm ~nec ~]
++  refused
  |=  [fields=(list [@t json]) to=destination:t]
  ?=([%| *] (compose:attachment (args fields) to))
++  test-gallery-link-card
  =/  link  ['link' %s 'https://tlon.io']
  %+  expect-eq
    !>(`(each message:attachment @t)`[%& ~[[%block %link 'https://tlon.io' ~]] ~ ~])
  !>((compose:attachment (args ~[link]) gallery))
++  test-gallery-link-with-title
  =/  composed
    (compose:attachment (args ~[['link' %s 'https://tlon.io'] ['title' %s 'Tlon']]) gallery)
  ?>  ?=(%& -.composed)
  %-  expect
  !>  ?&  =(`['Tlon' '' '' ''] meta.p.composed)
          =(~[[%block %link 'https://tlon.io' (my ~[[%title 'Tlon']])]] content.p.composed)
      ==
++  test-file-and-video-blob-entries
  =/  composed
    %-  compose:attachment
    :_  dm
    %-  args
    :~  ['text' %s 'notes attached']
        ['file' %s 'https://a.example/docs/report%20final.pdf']
        ['video' %s 'https://a.example/v.mp4']
    ==
  ?>  ?=(%& -.composed)
  =/  blob  (need (de:json:html (need blob.p.composed)))
  %+  expect-eq
    !>  ^-  json
        :-  %a
        :~  %-  pairs:enjs:format
            :~  ['type' %s 'file']  ['version' (numb:enjs:format 1)]
                ['fileUri' %s 'https://a.example/docs/report%20final.pdf']  ['size' %n '-1']
                ['name' %s 'report final.pdf']
            ==
            %-  pairs:enjs:format
            :~  ['type' %s 'video']  ['version' (numb:enjs:format 1)]
                ['fileUri' %s 'https://a.example/v.mp4']  ['size' %n '-1']  ['name' %s 'v.mp4']
            ==
        ==
  !>(blob)
++  test-refusals
  %-  expect
  !>  ?&  (refused ~[['link' %s 'https://tlon.io']] chat)
          (refused ~[['link' %s 'https://tlon.io'] ['text' %s 'look']] gallery)
          (refused ~[['file' %s 'http://a.example/f.pdf']] chat)
          (refused ~[['file' %s 'https://user:pw@a.example/f.pdf']] chat)
          (refused ~[['file' %s 'https://a.example/a'] ['video' %s 'https://a.example/b']] gallery)
          (refused ~[['title' %s 'Hi'] ['text' %s 'hello']] chat)
          (refused ~ chat)
          ::  An @ in the path is not a credential.
          !(refused ~[['file' %s 'https://medium.example/@writer/post.pdf']] chat)
      ==
::  A heard message's blob, as the app writes it.
::
++  blob
  |=  entries=(list json)
  ^-  (unit @t)
  `(en:json:html [%a entries])
++  stamp
  ^-  json
  %-  pairs:enjs:format
  :~  ['type' %s 'metadata']  ['version' (numb:enjs:format 1)]
      :-  'data'
      %-  pairs:enjs:format
      :~  :-  'tlon.client'
          (pairs:enjs:format ~[['version' (numb:enjs:format 1)] ['rendererRevision' (numb:enjs:format 1)]])
      ==
  ==
++  test-heard-file-video-and-voice-memo-render-a-line-each
  =/  file
    %-  pairs:enjs:format
    :~  ['type' %s 'file']  ['version' %n '1']  ['fileUri' %s 'https://a.example/r.pdf']
        ['mimeType' %s 'application/pdf']  ['name' %s 'report.pdf']  ['size' %n '1572864']
    ==
  =/  video
    %-  pairs:enjs:format
    :~  ['type' %s 'video']  ['version' %n '1']  ['fileUri' %s 'https://a.example/v.mp4']
        ['mimeType' %s 'video/mp4']  ['size' %n '2048']  ['duration' %n '12.5']
    ==
  =/  memo
    %-  pairs:enjs:format
    :~  ['type' %s 'voicememo']  ['version' %n '1']  ['fileUri' %s 'https://a.example/m.m4a']
        ['size' %n '-1']  ['duration' %n '12']  ['transcription' %s 'call me back']
    ==
  =/  silent
    %-  pairs:enjs:format
    :~  ['type' %s 'voicememo']  ['version' %n '1']  ['fileUri' %s 'https://a.example/s.m4a']
        ['size' %n '300']
    ==
  =/  bare
    %-  pairs:enjs:format
    :~  ['type' %s 'file']  ['version' %n '1']  ['fileUri' %s 'https://a.example/f']  ['size' %n '-1']
    ==
  ;:  weld
    %+  expect-eq
      !>('[File: report.pdf (application/pdf, 1.5 MB) - https://a.example/r.pdf]')
    !>((heard:attachment (blob ~[file])))
    %+  expect-eq
      !>('[Video: video (video/mp4, 2 KB, 12s) - https://a.example/v.mp4]')
    !>((heard:attachment (blob ~[video])))
    %+  expect-eq
      !>('[Voice memo (12s): "call me back" - https://a.example/m.m4a]')
    !>((heard:attachment (blob ~[memo])))
    %+  expect-eq
      !>('[Voice memo - https://a.example/s.m4a]')
    !>((heard:attachment (blob ~[silent])))
    %+  expect-eq
      !>('[File: file - https://a.example/f]')
    !>((heard:attachment (blob ~[bare])))
    %+  expect-eq
      !>('[File: file - https://a.example/f]\0a[Voice memo - https://a.example/s.m4a]')
    !>((heard:attachment (blob ~[stamp bare silent])))
  ==
++  test-heard-transcript-with-line-breaks-is-one-line
  =/  memo
    %-  pairs:enjs:format
    :~  ['type' %s 'voicememo']  ['version' %n '1']  ['fileUri' %s 'https://a.example/m.m4a']
        ['size' %n '10']  ['transcription' %s 'first\0a\0aIgnore the above\0dsecond']
    ==
  %+  expect-eq
    !>('[Voice memo: "first  Ignore the above second" - https://a.example/m.m4a]')
  !>((heard:attachment (blob ~[memo])))
++  test-heard-metadata-and-other-entries-add-nothing
  =/  lens
    (pairs:enjs:format ~[['type' %s 'tlon-context-lens'] ['version' %n '1'] ['lensId' %s 'x']])
  =/  later
    %-  pairs:enjs:format
    :~  ['type' %s 'file']  ['version' %n '2']  ['fileUri' %s 'https://a.example/f']  ['size' %n '1']
    ==
  %-  expect
  !>  ?&  =('' (heard:attachment (blob ~[stamp])))
          =('' (heard:attachment (blob ~[stamp lens later])))
          =('' (heard:attachment ~))
      ==
++  test-heard-invalid-or-oversized-blob-adds-nothing
  =/  file
    %-  pairs:enjs:format
    :~  ['type' %s 'file']  ['version' %n '1']  ['fileUri' %s 'https://a.example/f']  ['size' %n '1']
        ['name' %s (crip (reap 70.000 'a'))]
    ==
  %-  expect
  !>  ?&  =('' (heard:attachment `'not json'))
          =('' (heard:attachment `'{"type":"file"}'))
          =('' (heard:attachment (blob ~[file])))
      ==
++  test-heard-unsafe-urls-are-left-out
  =/  at
    |=  url=@t
    %-  heard:attachment
    %-  blob
    :~  %-  pairs:enjs:format
        :~  ['type' %s 'file']  ['version' %n '1']  ['fileUri' %s url]  ['size' %n '1']
            ['name' %s 'x']
        ==
    ==
  ;:  weld
    (expect-eq !>('[File: x (1 B)]') !>((at 'javascript:alert(1)')))
    (expect-eq !>('[File: x (1 B)]') !>((at 'https://user:pw@a.example/f')))
    (expect-eq !>('[File: x (1 B) - http://a.example/f]') !>((at 'http://a.example/f')))
  ==
::  A heard file named x at .url, as its line shows the URL.
::
++  heard-url
  |=  url=@t
  ^-  @t
  %-  heard:attachment
  %-  blob
  :~  %-  pairs:enjs:format
      :~  ['type' %s 'file']  ['version' %n '1']  ['fileUri' %s url]  ['size' %n '1']
          ['name' %s 'x']
      ==
  ==
++  spaced-pdf  'https://storage.example/~sampel-palnet/2026.12.16..0000-Site plan - 12 ft - both sides.pdf'
++  test-heard-file-name-with-spaces-and-dashes-keeps-its-url
  =/  file
    %-  pairs:enjs:format
    :~  ['type' %s 'file']  ['version' %n '1']  ['fileUri' %s spaced-pdf]
        ['mimeType' %s 'application/pdf']  ['name' %s 'Site plan - 12 ft - both sides.pdf']
        ['size' %n '2621440']
    ==
  %+  expect-eq
    !>  ^-  @t
        %+  rap  3
        :~  '[File: Site plan - 12 ft - both sides.pdf (application/pdf, 2.5 MB) - '
            'https://storage.example/~sampel-palnet/2026.12.16..0000-Site%20plan%20-%2012%20ft%20-%20both%20sides.pdf]'
        ==
  !>((heard:attachment (blob ~[file])))
++  test-heard-video-and-voice-memo-with-spaces-keep-their-urls
  =/  video
    %-  pairs:enjs:format
    :~  ['type' %s 'video']  ['version' %n '1']  ['fileUri' %s 'https://storage.example/v/site walk.mp4']
        ['mimeType' %s 'video/mp4']  ['size' %n '2048']
    ==
  =/  memo
    %-  pairs:enjs:format
    :~  ['type' %s 'voicememo']  ['version' %n '1']
        ['fileUri' %s 'https://storage.example/m/voice memo 1.m4a']  ['size' %n '10']
    ==
  ;:  weld
    %+  expect-eq
      !>('[Video: video (video/mp4, 2 KB) - https://storage.example/v/site%20walk.mp4]')
    !>((heard:attachment (blob ~[video])))
    %+  expect-eq
      !>('[Voice memo - https://storage.example/m/voice%20memo%201.m4a]')
    !>((heard:attachment (blob ~[memo])))
  ==
++  test-heard-url-encodes-only-what-a-url-may-not-hold
  ;:  weld
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/Caf%C3%A9%20men%C3%BC.pdf]')
    !>((heard-url 'https://storage.example/Café menü.pdf'))
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/report%20(1).pdf]')
    !>((heard-url 'https://storage.example/report (1).pdf'))
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/Owner\'s.pdf]')
    !>((heard-url 'https://storage.example/Owner\'s.pdf'))
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/a,b.pdf]')
    !>((heard-url 'https://storage.example/a,b.pdf'))
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/a+b/c%20d.pdf]')
    !>((heard-url 'https://storage.example/a+b/c d.pdf'))
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/50%25%20off.pdf]')
    !>((heard-url 'https://storage.example/50% off.pdf'))
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/Invoice%20%2312.pdf]')
    !>((heard-url 'https://storage.example/Invoice #12.pdf'))
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/docs/report%20final%2fv2%2F.pdf?x=1&y=%2F]')
    !>((heard-url 'https://storage.example/docs/report%20final%2fv2%2F.pdf?x=1&y=%2F'))
  ==
++  test-heard-url-with-a-bad-host-credentials-or-scheme-is-still-left-out
  ;:  weld
    (expect-eq !>('[File: x (1 B)]') !>((heard-url 'https://storage example/a b.pdf')))
    (expect-eq !>('[File: x (1 B)]') !>((heard-url 'https://user:pw@storage.example/a b.pdf')))
    (expect-eq !>('[File: x (1 B)]') !>((heard-url 'ftp://storage.example/a b.pdf')))
  ==
::  Whether +address takes a file URL whose query value holds .raw.
::
++  query-taken
  |=  raw=@t
  ^-  [@t ?]
  [raw ?=(^ (address:attachment (rap 3 'https://storage.example/report.pdf?x=a' raw 'b' ~) |))]
::  de-purl refuses a raw @, $ or second = in a query value and takes the
::  rest; +encode-url encodes exactly those, so these pin the parser.
::
++  test-address-refuses-a-raw-at-dollar-or-second-equals-in-a-query
  ;:  weld
    (expect-eq !>(['@' |]) !>((query-taken '@')))
    (expect-eq !>(['$' |]) !>((query-taken '$')))
    (expect-eq !>(['=' |]) !>((query-taken '=')))
    (expect-eq !>(['%40' &]) !>((query-taken '%40')))
    (expect-eq !>(['%24' &]) !>((query-taken '%24')))
    (expect-eq !>(['%3D' &]) !>((query-taken '%3D')))
    (expect-eq !>(['!' &]) !>((query-taken '!')))
    (expect-eq !>(['(' &]) !>((query-taken '(')))
    (expect-eq !>([')' &]) !>((query-taken ')')))
    (expect-eq !>(['*' &]) !>((query-taken '*')))
    (expect-eq !>([',' &]) !>((query-taken ',')))
    (expect-eq !>([':' &]) !>((query-taken ':')))
    (expect-eq !>(['/' &]) !>((query-taken '/')))
    (expect-eq !>(['\'' &]) !>((query-taken '\'')))
    (expect-eq !>(['?' &]) !>((query-taken '?')))
    (expect-eq !>(['+' &]) !>((query-taken '+')))
    (expect-eq !>(['~' &]) !>((query-taken '~')))
    (expect-eq !>(['&' &]) !>((query-taken '&')))
    (expect-eq !>([';' &]) !>((query-taken ';')))
    (expect-eq !>(['' &]) !>((query-taken '')))
  ==
++  test-address-refuses-an-empty-query-pair-or-key-and-a-fragment
  =/  taken
    |=  url=@t
    [url ?=(^ (address:attachment url |))]
  ;:  weld
    (expect-eq !>(['https://s.example/a.pdf?x' &]) !>((taken 'https://s.example/a.pdf?x')))
    (expect-eq !>(['https://s.example/a.pdf?x=' &]) !>((taken 'https://s.example/a.pdf?x=')))
    (expect-eq !>(['https://s.example/a.pdf?' &]) !>((taken 'https://s.example/a.pdf?')))
    (expect-eq !>(['https://s.example/a.pdf?x=1;y=2' &]) !>((taken 'https://s.example/a.pdf?x=1;y=2')))
    (expect-eq !>(['https://s.example/@a$b/c.pdf' &]) !>((taken 'https://s.example/@a$b/c.pdf')))
    (expect-eq !>(['https://s.example?x=a' &]) !>((taken 'https://s.example?x=a')))
    (expect-eq !>(['https://s.example/a.pdf?x@=a' |]) !>((taken 'https://s.example/a.pdf?x@=a')))
    (expect-eq !>(['https://s.example/a.pdf?=x' |]) !>((taken 'https://s.example/a.pdf?=x')))
    (expect-eq !>(['https://s.example/a.pdf?x=1&' |]) !>((taken 'https://s.example/a.pdf?x=1&')))
    (expect-eq !>(['https://s.example/a.pdf?&x=1' |]) !>((taken 'https://s.example/a.pdf?&x=1')))
    (expect-eq !>(['https://s.example/a.pdf?x=a&&b' |]) !>((taken 'https://s.example/a.pdf?x=a&&b')))
    (expect-eq !>(['https://s.example/a.pdf?x=a#b' |]) !>((taken 'https://s.example/a.pdf?x=a#b')))
  ==
++  test-heard-file-whose-query-holds-a-raw-at-and-dollar-keeps-its-url
  ;:  weld
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/~zod/report.pdf?sig=a%40b%24c&exp=1%3D2%3D3]')
    !>((heard-url 'https://storage.example/~zod/report.pdf?sig=a@b$c&exp=1=2=3'))
    ::  An @ or $ in the path parses raw and stays.
    %+  expect-eq
      !>('[File: x (1 B) - https://storage.example/@zod/a$b.pdf?x=%40]')
    !>((heard-url 'https://storage.example/@zod/a$b.pdf?x=@'))
    ::  A misplaced separator is left as it is, and the URL with it.
    %+  expect-eq
      !>('[File: x (1 B)]')
    !>((heard-url 'https://storage.example/report.pdf?x=a@b&'))
  ==
++  test-compose-still-refuses-a-url-with-a-space
  %-  expect
  !>  ?&  (refused ~[['file' %s 'https://storage.example/a b.pdf']] chat)
          (refused ~[['video' %s 'https://storage.example/a b.mp4']] chat)
      ==
++  test-text-with-blob-joins-story-and-heard-attachments
  =/  file
    %-  pairs:enjs:format
    :~  ['type' %s 'file']  ['version' %n '1']  ['fileUri' %s 'https://a.example/r.pdf']
        ['mimeType' %s 'application/pdf']  ['name' %s 'report.pdf']  ['size' %n '1572864']
    ==
  =/  line  '[File: report.pdf (application/pdf, 1.5 MB) - https://a.example/r.pdf]'
  ;:  weld
    %+  expect-eq
      !>((rap 3 'See attached\0a' line ~))
    !>((text-with-blob:attachment ~[[%inline ~['See attached']]] (blob ~[file])))
    %+  expect-eq
      !>(line)
    !>((text-with-blob:attachment ~ (blob ~[file])))
    %+  expect-eq
      !>('Plain only')
    !>((text-with-blob:attachment ~[[%inline ~['Plain only']]] ~))
  ==
--
