/+  *test, pages=harness-pages, w=harness-provider-wire, tlon=harness-tlon-tool,
    utf=harness-text
|%
++  large
  (rap 3 (reap 5.000 'hello 🙂 '))
++  test-text-pages-cover-the-complete-utf-eight-body
  =/  body  large
  =/  offset=@ud  0
  =/  rebuilt=@t  ''
  |-  ^-  tang
      =/  page  (text:pages body offset)
      =.  rebuilt  (cat 3 rebuilt (str:w page 'text'))
      =/  next  (need (get:w page 'nextOffset'))
      ?:  =(~ next)  (expect-eq !>(body) !>(rebuilt))
      $(offset (number:pages page 'nextOffset'))
::  Split a plain page into its text and the offset its last line passes on.
++  read-on
  |=  page=@t
  ^-  [text=@t next=(unit @ud)]
  =/  chars  (trip page)
  =/  at  (rear (fand "\0a\0a[bytes " chars))
  =/  last  (slag at chars)
  =/  pass  (find "pass offset " last)
  :-  (crip (scag at chars))
  ?~  pass  ~
  =/  rest  (slag (add u.pass 12) last)
  `(rash (crip (scag (need (find " " rest)) rest)) dem)
++  test-plain-first-page-that-fits-is-the-body-alone
  =/  body  'héllo 🙂'
  ;:  weld
      (expect-eq !>(body) !>((plain:pages (as-octs:mimes:html body) 0 8.000 'text/plain')))
      (expect-eq !>((clean:utf `@t`0xff)) !>((plain:pages [1 0xff] 0 8.000 '')))
  ==
++  test-plain-cuts-move-back-to-a-character-start-at-both-page-sizes
  =/  first  (as-octs:mimes:html (rap 3 (rap 3 (reap 7.998 'a')) '🐛tail' ~))
  =/  later  (as-octs:mimes:html (rap 3 'z' (rap 3 (reap 23.999 'a')) '🐛b' ~))
  ;:  weld
      %+  expect-eq
        !>  %+  rap  3
            :~  (rap 3 (reap 7.998 'a'))
                '\0a\0a[bytes 0-7997 of 8006, text/csv; pass offset 7998 to read on]'
            ==
      !>((plain:pages first 0 8.000 'text/csv; charset=utf-8'))
      %+  expect-eq
        !>('🐛tail\0a\0a[bytes 7998-8005 of 8006, text/csv; end of body]')
      !>((plain:pages first 7.999 24.000 'text/csv'))
      %+  expect-eq
        !>  %+  rap  3
            :~  (rap 3 (reap 23.999 'a'))
                '\0a\0a[bytes 1-23999 of 24005; pass offset 24000 to read on]'
            ==
      !>((plain:pages later 1 24.000 ''))
  ==
++  test-plain-pages-of-invalid-bytes-are-clean-and-move-forward
  =/  body=octs  [10.000 (rep 3 (reap 10.000 0x80))]
  =/  replacement  (clean:utf `@t`0x80)
  ;:  weld
      %+  expect-eq
        !>  %+  rap  3
            :~  (rap 3 (reap 8.000 replacement))
                '\0a\0a[bytes 0-7999 of 10000; pass offset 8000 to read on]'
            ==
      !>((plain:pages body 0 8.000 ''))
      %+  expect-eq
        !>  %+  rap  3
            :~  (rap 3 (reap 2.000 replacement))
                '\0a\0a[bytes 8000-9999 of 10000; end of body]'
            ==
      !>((plain:pages body 8.000 24.000 ''))
  ==
++  test-plain-offset-past-the-end-names-the-total
  %+  expect-eq
    !>('error: offset 3 is past the end of the body (3 bytes)')
  !>((plain:pages (as-octs:mimes:html 'abc') 3 24.000 'text/plain'))
++  test-plain-pages-rebuild-the-whole-body
  =/  body  (rap 3 (reap 5.000 'héllo 🙂 '))
  =/  file  (as-octs:mimes:html body)
  =/  at=@ud  0
  =/  rebuilt=@t  ''
  =/  pages-left  10
  |-  ^-  tang
      ?:  =(0 pages-left)  ~[leaf+"paging did not reach the end"]
      =/  page  (read-on (plain:pages file at ?:(=(0 at) 8.000 24.000) 'text/plain'))
      =.  rebuilt  (cat 3 rebuilt text.page)
      ?~  next.page  (expect-eq !>(body) !>(rebuilt))
      $(at u.next.page, pages-left (dec pages-left))
++  test-directory-pages-and-help-keep-discovery-light
  =/  rows  (turn (gulf 0 149) |=(n=@ud (scot %ud n)))
  =/  first  (directory:pages rows 0)
  =/  second  (directory:pages rows (number:pages first 'nextOffset'))
  =/  items  (need (get:w second 'items'))
  ?>  ?=(%a -.items)
  =/  fun  (need (get:w schema:tlon 'function'))
  ;:  weld
      (expect-eq !>(50) !>((lent p.items)))
      (expect-eq !>(`json`~) !>((need (get:w second 'nextOffset'))))
      (expect !>((lth (met 3 (str:w fun 'description')) 1.000)))
      (expect !>((lth (met 3 (help:tlon '')) 1.000)))
      (expect !>((lth (met 3 (help:tlon 'messages')) (met 3 (help:tlon 'notes')))))
  ==
--
