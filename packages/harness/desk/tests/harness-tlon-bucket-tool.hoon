/-  b=buckets, g=groups-ver
/+  *test, bucket=harness-tlon-bucket-tool
|%
++  lib  ~(. bucket *bowl:gall)
++  args
  |=  fields=(list [@t json])
  (pairs:enjs:format fields)
++  group
  ^-  group:v9:g
  %*(. *group:v9:g roles (my ~[[%admin *role:v9:g] [%editor *role:v9:g]]))
++  item
  |=  [id=@ud parent=(unit @ud) name=@t kind=entry-kind:b]
  ^-  [@ud entry:b]
  [id `entry:b`[id parent name ~nec ~2026.9.1 ~nec ~2026.9.2 kind]]
++  state
  ^-  bucket-state:b
  %*  .  *bucket-state:b
    entries
      %-  my
      :~  (item 1 ~ 'Plans' [%folder ~])
          (item 2 `1 'roadmap.pdf' [%file 'application/pdf' 10 ~ 'k' %ready])
          (item 3 ~ 'Empty' [%folder ~])
          (item 4 ~ 'notes.txt' [%file 'text/plain' 3 ~ 'j' %ready])
          (item 5 `1 'draft.pdf' [%file 'application/pdf' 0 ~ 'p' %pending])
      ==
  ==
++  change
  |=  [fields=(list [@t json]) action=@t]
  (entry-change:lib (args fields) action [~nec %files] state)
++  test-bucket-errors-name-the-invalid-field
  =/  bad-name  (args ~[['name' %s 'Bad Name'] ['title' %s 'Files']])
  =/  bad-role  (args ~[['name' %s 'files'] ['title' %s 'Files'] ['readers' %s '["missing"]']])
  %-  expect
  !>  ?&  =(|+'error: invalid_arg(name) supply a lowercase slug up to 63 bytes, e.g. design-files' (creation:lib bad-name group))
          =(|+'error: invalid_arg(readers) supply a JSON-array string of role IDs from list_roles' (creation:lib bad-role group))
      ==
++  test-roles-must-exist-in-the-group
  %-  expect
  !>  ?&  =(`(silt ~[%admin]) (roles:lib '["admin"]' group))
          =(`~ (roles:lib '[]' group))
          =(~ (roles:lib '["admin","nobody"]' group))
          =(~ (roles:lib '"admin"' group))
      ==
++  test-folders
  =/  in-plans  ~[['name' %s 'Q3'] ['folder_id' %s '1']]
  =/  in-file  ~[['name' %s 'Q3'] ['folder_id' %s '2']]
  =/  into-plans  ~[['entry_id' %s '4'] ['new_parent' %s '1']]
  %-  expect
  !>  ?&  =([%& %create-folder `1 'Q3'] (change in-plans 'create_bucket_folder'))
          ::  A file is not a folder to create in.
          ?=([%| *] (change in-file 'create_bucket_folder'))
          =([%& %entry 4 %move `1] (change into-plans 'move_bucket_entry'))
          =([%& %entry 2 %move ~] (change ~[['entry_id' %s '2']] 'move_bucket_entry'))
      ==
++  test-delete-only-empty-folders
  %-  expect
  !>  ?&  =([%& %entry 3 %delete |] (change ~[['entry_id' %s '3']] 'delete_bucket_folder'))
          ?=([%| *] (change ~[['entry_id' %s '1']] 'delete_bucket_folder'))
          ?=([%| *] (change ~[['entry_id' %s '4']] 'delete_bucket_folder'))
          ?=([%| *] (change ~[['entry_id' %s '9']] 'delete_bucket_folder'))
      ==
++  test-listing-and-search
  =/  root  (files:lib (args ~) 'list_bucket_files' state)
  =/  found  (files:lib (args ~[['query' %s 'PDF']]) 'search_bucket_files' state)
  =/  names
    |=  listing=json
    =/  text  (en:json:html listing)
    :~  ?=(^ (find "roadmap.pdf" (trip text)))
        ?=(^ (find "notes.txt" (trip text)))
        ?=(^ (find "Plans" (trip text)))
    ==
  %-  expect
  !>  ?&  =(~[| & &] (names root))
          =(~[& | |] (names found))
      ==
++  report
  ^-  [entry:b file:b]
  =/  =file:b  ['application/pdf' 2.048 ~ 'files/report 1.pdf' %ready]
  [`entry:b`[7 ~ 'report.pdf' ~nec ~2026.9.1 ~nec ~2026.9.2 [%file file]] file]
++  answer
  |=  [code=@ud body=@t]
  =/  [=entry:b =file:b]  report
  (grant-answer:lib entry file (print-of:lib 'tok') code `(as-octs:mimes:html body))
++  test-the-read-grant-request-is-the-apps
  =/  =request:http
    (grant-request:lib 'https://storage.example/v2/buckets' 'tok' [~zod %files] report)
  %-  expect
  !>  ?&  =(%'POST' method.request)
          ::  The object key is one path segment.
          =('https://storage.example/v2/buckets/objects/files%2Freport%201.pdf/read-grant' url.request)
          =(~[['Authorization' 'Bearer tok'] ['Content-Type' 'application/json']] header-list.request)
          .=  (de:json:html q:(need body.request))
          `(pairs:enjs:format ~[['host' %s 'zod'] ['displayFilename' %s 'report.pdf']])
      ==
++  test-a-good-answer-is-the-file-and-its-link
  =/  got
    %-  de:json:html
    (answer 200 '{"objectId":"o","readUrl":"https://storage.example/o?sig=1","expiresAt":"2026-12-17T10:00:00Z","acceptRanges":true}')
  ?>  ?=([~ %o *] got)
  =/  field  |=(key=@t (~(got by p.u.got) key))
  %-  expect
  !>  ?&  =([%s 'report.pdf'] (field 'name'))
          =([%s 'application/pdf'] (field 'mime'))
          =([%n '2048'] (field 'size'))
          =([%s 'https://storage.example/o?sig=1'] (field 'url'))
          =([%s '2026-12-17T10:00:00Z'] (field 'expires'))
          ?=([%s *] (field 'note'))
      ==
++  test-only-a-bounded-https-link-is-answered
  =/  failed  'failed: storage answered without a usable https link. Nothing was read.'
  =/  long  (crip (weld "https://storage.example/" (reap 8.170 'a')))
  =/  link  |=(url=@t (rap 3 '{"readUrl":"' url '","expiresAt":"2026-12-17T10:00:00Z"}' ~))
  %-  expect
  !>  ?&  =(failed (answer 200 (link 'http://storage.example/o')))
          =(failed (answer 200 (link long)))
          =(failed (answer 200 '{"readUrl":"https://storage.example/o"}'))
          =(failed (answer 200 '[]'))
          =(failed (answer 200 (crip (reap 16.385 ' '))))
          ?=([~ %o *] (de:json:html (answer 200 (link (end [3 8.192] long)))))
          =(failed (answer 200 (link 'https://storage.example/a b')))
          =(failed (answer 200 (link 'https://storage.example/a\\u0001b')))
      ==
++  test-an-answer-repeating-the-token-or-free-text-is-refused
  =/  failed  'failed: storage answered without a usable https link. Nothing was read.'
  =/  link
    |=  [url=@t expires=@t]
    (rap 3 '{"readUrl":"' url '","expiresAt":"' expires '"}' ~)
  =/  good  'https://storage.example/o?sig=1'
  %-  expect
  !>  ?&  =(failed (answer 200 (link good 'Bearer tok')))
          =(failed (answer 200 (link good 'tok')))
          =(failed (answer 200 (link good 'in ten minutes')))
          =(failed (answer 200 (link good (crip (reap 41 '1')))))
          =(failed (answer 200 (link 'https://storage.example/tok' '2026-12-17T10:00:00Z')))
          ?=([~ %o *] (de:json:html (answer 200 (link good '2026-12-17T10:00:00.000+00:00'))))
      ==
++  test-a-refusal-says-why-and-gives-no-link
  %-  expect
  !>  ?&  .=  (answer 403 '{"readUrl":"https://storage.example/o"}')
          'failed: storage refused this ship\'s read token (HTTP 403); this ship may not read this bucket. Nothing was read.'
          .=  (answer 401 '')
          'failed: storage refused this ship\'s read token (HTTP 401); this ship may not read this bucket. Nothing was read.'
          .=  (answer 404 '{"readUrl":"https://storage.example/o"}')
          'failed: storage answered HTTP 404 and gave no link. Nothing was read.'
      ==
++  test-only-a-ready-file-is-read
  =/  notes  (item 4 ~ 'notes.txt' [%file 'text/plain' 3 ~ 'j' %ready])
  %-  expect
  !>  ?&  =([%& +.notes ['text/plain' 3 ~ 'j' %ready]] (ready-file:lib state 4))
          .=  (ready-file:lib state 9)
          [%| 'error: no entry with that entry_id; use list_bucket_files']
          .=  (ready-file:lib state 1)
          [%| 'error: that entry is a folder; list its files with list_bucket_files(bucket,folder_id)']
          .=  (ready-file:lib state 5)
          [%| 'error: that file is still uploading; it can be read once list_bucket_files shows it ready']
      ==
--
