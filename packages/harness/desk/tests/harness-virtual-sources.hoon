::  Only the synthetic scries below are served. Any unexpected read, such as
::  a message body for a revoked grant, fails the virtualized run.
/-  g=groups-ver, d=channels-ver, n=notes, b=buckets
/+  *test, sources=harness-virtual-sources
/+  spec=harness-tlon-tool
|%
++  group
  ^-  group:v9:g
  =/  row  *group:v9:g
  =.  seats.row  (my ~[[~lux *seat:v9:g]])
  =/  channel  *channel:v9:g
  =.  channels.row
    %-  my
    :~  [[%chat ~lux %project-log] channel(meta ['Project log' '' '' ''])]
        [[%chat ~lux %hidden] channel(meta ['Hidden' '' '' ''])]
        [[%buckets ~lux %files] channel(meta ['Files' '' '' ''])]
    ==
  row(active-channels ~(key by channels.row))
::
++  page
  ^-  paged-posts:v9:d
  =/  row  *paged-posts:v9:d
  =/  post  *post:v9:d
  =.  id.post  ~2026.9.8
  =.  +.+.post
    %*  .  +.+.post
      sent  ~2026.9.8
      author  ~bud
      content  ~[[%inline ~['Onboarding lead ' [%bold ~['Mina']]]]]
      blob  `'do-not-copy-blob'
    ==
  =.  posts.row  (put:on-posts:v9:d posts.row id.post [%& post])
  =.  posts.row  (put:on-posts:v9:d posts.row ~2026.9.9 [%| *tombstone:v9:d])
  row
::
++  reply-time  ~2026.9.8..00.00.01
++  found
  ^-  scam:v10:d
  =/  row  *simple-reply:v10:d
  =.  row  row(id reply-time, parent-id ~2026.9.8)
  =.  +.row
    +.row(author ~nec, sent reply-time, content ~[[%inline ~['Feedback goes to the red notebook.']]])
  [~ ~[[%reply ~2026.9.8 %& row]]]
::
++  replies
  ^-  replies:v9:d
  =/  row  *reply:v9:d
  =.  row  row(id reply-time, parent-id ~2026.9.8)
  =.  +.+.row
    +.+.row(author ~nec, sent reply-time, content ~[[%inline ~['Feedback goes to the red notebook.']]])
  (put:on-replies:v9:d *replies:v9:d reply-time [%& row])
::
++  notebook
  ^-  notebook-summary:n
  =/  book  *notebook:n
  [[~lux %book] book(title 'Manual') %private]
::
++  entries
  ^-  (list note:n)
  =/  note  *note:n
  =.  note  note(id 2, updated-at ~2026.9.9, updated-by ~nec, title 'Team', revision 4)
  :~  note(body-md 'Send feedback to the **orchard**.')
      note(id 3, body-md 'Send feedback to a different destination.', updated-at ~2026.9.8)
  ==
::
++  manifest
  ^-  bucket-state:b
  =/  state  *bucket-state:b
  =.  group.state  [~lux %team]
  =.  title.bucket.state  'Shared files'
  =/  ready=entry:b
    [1 ~ 'launch.pdf' ~lux ~2026.9.1 ~lux ~2026.9.2 %file 'application/pdf' 123 `'checksum' 'secret-key' %ready]
  =/  pending=entry:b
    [2 ~ 'launch-draft.pdf' ~lux ~2026.9.1 ~lux ~2026.9.2 %file 'application/pdf' 122 ~ 'upload-key' %pending]
  =/  brief=entry:b
    :*  3  ~  'brief.md'  ~lux  ~2026.9.1  ~lux  ~2026.9.2
        %file  'text/markdown'  (met 3 preview-text)  ~  'object-secret'  %ready
    ==
  state(entries (my ~[[1 ready] [2 pending] [3 brief]]))
++  preview-text  'Rainbow trout have a rose-colored stripe.'
++  preview-id  'buckets/~lux/files/3'
::
++  read
  |=  [mode=@tas grants=(list @t) query=@t]
  ^-  @t
  =/  bowl  *bowl:gall
  =.  bowl  bowl(our ~lux, src ~lux, now ~2026.10.1)
  =/  lib  ~(. sources bowl)
  =/  attempt
    |.
    ?:  =('{' (end [3 1] query))
      =/  args  (need (de:json:html query))
      =/  action  (required:spec args 'action' 64)
      (project-read:lib grants ~ action args)
    ?:  =(%list mode)  (en:json:html available:lib)
    ?:  =('check-availability' query)
      ?:(?=(~ (unavailable:lib (silt grants))) 'ok' 'withdrawn')
    ?:  =('preview-check' (end [3 13] query))
      =/  updated  (crip (a-co:co (unt:chrono:userlib ~2026.9.2)))
      =/  text  ?:(=('preview-check-size' query) 'short' preview-text)
      =/  title  ?:(=('preview-check-title' query) 'old.md' 'brief.md')
      =/  id  ?:(=('preview-check-folder' query) 'buckets/~lux/files' preview-id)
      =/  saved  (attach:lib id title updated text)
      ?~  saved  'refused'
      =/  preview  u.saved
      =?  preview  =('preview-check-stale' query)  preview(stamp +(stamp.preview))
      =/  clips  (my ~[[preview-id preview]])
      ?:  =('preview-check-stale' query)
        ?.  (~(has in (outdated:lib clips)) preview-id)  'stale entry was not detected'
        (retrieve-with:lib grants 'brief' clips)
      ?^  (outdated:lib clips)  'unexpected expiry'
      (retrieve-with:lib grants 'trout' clips)
    (retrieve:lib grants query)
  =/  checked
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    ?:  =(%empty mode)  ~
    =/  path  ;;(path raw)
    ?:  ?=([%gu @ ?(%groups %notes %buckets) @ %$ ~] path)  ``&
    ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)
      =/  row  group
      =?  row  =(%inactive mode)
        row(active-channels ~, channels (~(put by channels.row) [%notes ~lux %book] *channel:v9:g))
      ``(my ~[[[~lux %team] row]])
    ?:  ?=([%gx @ %groups @ %v2 %groups @ %team %channels %can-read %noun ~] path)
      ``|=([who=@p nest=nest:g] &(=(~lux who) !=(%deny mode) !=(%hidden q.q.nest)))
    ?:  ?=([%gx @ %notes @ %v0 %notebooks %noun ~] path)
      =/  remote  notebook
      ``~[notebook remote(flag [~bud %unsynced])]
    ?:  ?=([%gx @ %buckets @ %v1 %buckets %noun ~] path)
      =/  state  manifest
      ``~[[[~lux %files] bucket.state [~lux %team] ~ 7]]
    ?:  ?=(?(%deny %list %directory %inactive) mode)  ~
    ?:  ?=([%gu @ %notes @ %joined @ %book ~] path)  ``!=(%gone mode)
    ?:  ?=([%gu @ %buckets @ %joined @ %files ~] path)  ``&
    ?:  ?=([%gx @ %notes @ %v0 %notes @ %book %noun ~] path)
      ?.  =(%notes mode)  ~
      ``entries
    ?:  ?=([%gx @ %buckets @ %v1 %buckets @ %files %noun ~] path)
      ?.  =(%files mode)  ~
      ``[%snapshot [~lux %files] manifest]
    ?:  ?=([%gu @ %channels @ %$ ~] path)  ``&
    ?:  ?=([%gu @ %channels @ %v4 %chat @ %project-log ~] path)  ``&
    ?:  ?=([%gx @ %channels @ %v5 %v-channels %noun ~] path)
      =/  channel  *v-channel:v10:d
      ``(my ~[[[%chat ~lux %project-log] channel(load.net !=(%stub mode))]])
    ?:  ?=([%gx @ %channels @ %chat @ %project-log %perm %channel-perm ~] path)
      ``[~ ~lux ?:(=(%stale mode) %other %team)]
    ?:  ?=([%gx @ %channels @ %v1 %hidden-posts %noun ~] path)
      ``?:(=(%hidden mode) (silt ~[~2026.9.8]) ~)
    ?.  ?=(?(%chat %hidden %deep %narrow) mode)  ~
    =/  search=?  ?=([%gx @ %channels @ %v5 %chat @ %project-log %search %bounded %text %$ @ @ %noun ~] path)
    ?:  search
      ?.  =((snag 6 path) (scot %p ~lux))  ~
      ?.  =((snag 12 path) (scot %ud 500))  ~
      ?:  &(=(%chat mode) =((snag 13 path) (scot %t 'sunflowers')))  ``*scam:v10:d
      ?.  &(?=(?(%deep %hidden) mode) =((snag 13 path) (scot %t 'feedback')))  ~
      ``found
    ?:  ?=([%gx @ %channels @ %v4 %chat @ %project-log %posts %post %id @ %replies *] path)
      ?.  =(%narrow mode)  ~
      ``replies
    ?:  ?=([%gx @ %channels @ %v4 %chat @ %project-log %posts @ *] path)  ``page
    ~
  ?>  ?=(%0 -.checked)
  ;;(@t product.checked)
::
++  has
  |=  [text=@t needle=@t]
  ?=(^ (find (trip needle) (trip text)))
::
++  test-directory-only-advertises-readable-projects
  =/  listing  (read %list ~ '')
  %-  expect
  !>  ?&  (has listing 'chat/~lux/project-log')
          (has listing 'notes/~lux/book')
          (has listing 'buckets/~lux/files')
          !(has listing 'hidden')
          !(has listing 'unsynced')
          !(has listing 'orchard')
          !(has listing 'dm/')
      ==
::
++  test-empty-unknown-and-invalid-grants-cannot-read-bodies
  =/  invalid
    :~  'dm/~bud'  'chat/~lux/hidden'  'chat/~lux/project'  'chat/~lux/project-log/'
        'notes/~lux/book/2/other'  'notes/~lux/bookcase'  'buckets/~lux/files/name'
    ==
  %-  expect
  !>  ?&  =('' (read %empty ~ 'project'))
          =('' (read %directory invalid 'project'))
          =('' (read %gone ~['notes/~lux/book'] 'project'))
      ==
::
++  test-denied-stub-and-wrong-governing-group-skip-content
  =/  grants  ~['chat/~lux/project-log' 'buckets/~lux/files']
  %-  expect
  !>  ?&  =('' (read %deny grants 'project'))
          =('' (read %inactive ['notes/~lux/book' grants] 'project'))
          =('' (read %stub ~['chat/~lux/project-log'] 'project'))
          =('' (read %stale ~['chat/~lux/project-log'] 'project'))
      ==
::
++  test-project-post-rich-text-and-provenance
  =/  chat  'chat/~lux/project-log'
  =/  result  (read %chat ~[chat] 'Who leads onboarding?')
  =/  id  (rap 3 chat '/' (scot %da ~2026.9.8) ~)
  %-  expect
  !>  ?&  (has result 'Onboarding lead Mina')
          (has result id)
          (has result '~bud')
          !(has result 'do-not-copy-blob')
          =(result (read %chat ~[id] 'Who leads onboarding?'))
          =('' (read %hidden ~[id] 'project'))
          =('' (read %hidden ~[chat] 'project'))
          =('' (read %chat ~[chat] 'sunflowers'))
      ==
::
++  test-targeted-search-finds-reply-without-expanding-an-item-grant
  =/  chat  'chat/~lux/project-log'
  =/  parent  (rap 3 chat '/' (scot %da ~2026.9.8) ~)
  =/  reply  (rap 3 parent '/' (scot %da reply-time) ~)
  =/  question  'Where does feedback go?'
  =/  result  (read %deep ~[chat] question)
  %-  expect
  !>  ?&  (has result 'red notebook')
          (has result reply)
          (has result '~nec')
          !(has result 'Mina')
          =(result (read %narrow ~[reply] question))
          =('' (read %narrow ~[parent] question))
          =('' (read %hidden ~[chat] question))
          =('' (read %hidden ~[reply] question))
      ==
::
++  test-note-id-never-widens-to-neighbor
  =/  result  (read %notes ~['notes/~lux/book/2'] 'Where does feedback go?')
  =/  all  (read %notes ~['notes/~lux/book'] 'Where does feedback go?')
  %-  expect
  !>  ?&  (has result 'notes/~lux/book/2')
          (has result 'revision 4')
          (has result '~nec')
          (has result '**orchard**')
          !(has result 'different destination')
          (has all 'different destination')
          (lth (need (find "orchard" (trip all))) (need (find "different" (trip all))))
          =('' (read %notes ~['notes/~lux/book/9'] 'project'))
      ==
::
++  test-ready-bucket-metadata-without-storage-identifiers
  =/  result  (read %files ~['buckets/~lux/files'] 'Find launch')
  %-  expect
  !>  ?&  (has result 'launch.pdf')
          (has result '123 bytes')
          (has result 'Metadata only')
          !(has result 'checksum')
          !(has result 'secret-key')
          !(has result 'upload-key')
          !(has result 'draft')
          =('' (read %files ~['buckets/~lux/files/2'] 'project'))
      ==
::
++  test-byte-budget-skips-whole-records
  =/  lib  ~(. sources *bowl:gall)
  =/  long=@t  (crip (reap 1.100 'x'))
  =/  hits=(list hit:lib)  (reap 20 [1 ~2026.9.9 long])
  =/  result  (render:lib hits)
  %-  expect
  !>  ?&  (lte (met 3 result) 4.000)
          (gth (met 3 result) 3.000)
          !(has result 'truncated')
      ==
++  test-source-fence-detects-stale-membership-and-deleted-individual-items
  =/  chat=(list @t)  ~['chat/~lux/project-log']
  =/  note=(list @t)  ~['notes/~lux/book/2']
  =/  file=(list @t)  ~['buckets/~lux/files/1']
  =/  test  'check-availability'
  %-  expect
  !>  ?&  =('ok' (read %chat chat test))
          =('ok' (read %notes note test))
          =('ok' (read %files file test))
          =('withdrawn' (read %deny chat test))
          =('withdrawn' (read %stale chat test))
          =('withdrawn' (read %stub chat test))
          =('withdrawn' (read %gone note test))
          =('withdrawn' (read %notes ~['notes/~lux/book/9'] test))
          =('withdrawn' (read %files ~['buckets/~lux/files/2'] test))
      ==
++  test-owner-approved-text-follows-one-live-ready-bucket-entry
  =/  grants  ~[preview-id]
  =/  exact  (read %files grants 'preview-check')
  =/  replaced  (read %files grants 'preview-check-stale')
  %-  expect
  !>  ?&  (has exact 'rose-colored')
          (has exact 'brief.md')
          !(has exact 'object-secret')
          !(has exact 'launch.pdf')
          !(has replaced 'rose-colored')
          (has replaced 'Metadata only')
          =('refused' (read %files grants 'preview-check-size'))
          =('refused' (read %files grants 'preview-check-title'))
          =('refused' (read %files grants 'preview-check-folder'))
          =('refused' (read %deny grants 'preview-check'))
          =('' (read %files ~['buckets/~lux/files/1'] 'preview-check'))
          =('' (read %files ~ 'preview-check'))
      ==
++  test-typed-reader-intersects-each-item-with-live-grants
  =/  grant=(list @t)  ~['notes/~lux/book/2']
  =/  books  (read %notes grant '{"action":"list_notebooks"}')
  =/  notes  (read %notes grant '{"action":"list_notes","notebook":"~lux/book"}')
  =/  body  (read %notes grant '{"action":"get_note","notebook":"~lux/book","note_id":"2"}')
  =/  next  (read %notes grant '{"action":"get_note","notebook":"notes/~lux/book","note_id":"2","offset":"5"}')
  =/  miss  (read %notes grant '{"action":"get_note","notebook":"~lux/book","note_id":"3"}')
  =/  found  (read %notes grant '{"action":"search_notes","query":"ORCHARD"}')
  =/  hide  (read %notes grant '{"action":"search_notes","query":"destination"}')
  %-  expect
  !>  ?&  (has books 'Manual')  !(has books 'orchard')
          (has notes 'orchard')  !(has notes 'different')
          (has body 'Send feedback')  !(has next 'Send feedback')  (has next 'feedback')
          (has miss 'error:')  !(has miss 'different')
          (has found 'orchard')  !(has hide 'different')
      ==
++  test-typed-reader-shares-only-ready-metadata-and-no-capability
  =/  grant=(list @t)  ~['buckets/~lux/files/1']
  =/  files  (read %files grant '{"action":"list_bucket_files","bucket":"~lux/files"}')
  =/  found  (read %files grant '{"action":"search_bucket_files","bucket":"~lux/files","query":"pdf"}')
  =/  one  (read %files grant '{"action":"get_bucket_file","bucket":"~lux/files","entry_id":"1"}')
  =/  link  (read %files grant '{"action":"bucket_file_url","bucket":"~lux/files","entry_id":"1"}')
  =/  other  (read %files grant '{"action":"get_bucket_file","bucket":"~lux/files","entry_id":"3"}')
  %-  expect
  !>  ?&  (has files 'launch.pdf')  !(has files 'draft')  !(has files 'brief.md')
          (has found 'launch.pdf')  (has one '123 bytes')
          !(has one 'secret-key')  !(has one 'checksum')
          (has link 'error:')  (has other 'error:')  !(has other 'brief.md')
      ==
++  test-typed-reader-never-routes-as-owner-or-through-a-sibling
  =/  id  (scot %da ~2026.9.8)
  =/  grant  ~[(cat 3 'chat/~lux/project-log/' id)]
  =/  start  '{"action":"get_message","channel":"chat/~lux/project-log","message_id":"'
  =/  one  (read %narrow grant (rap 3 start id '"}' ~))
  =/  denied  (read %narrow grant (rap 3 start (scot %da reply-time) '","parent":"' id '"}' ~))
  =/  send  (read %narrow grant '{"action":"send_dm","ship":"~nec","text":"hi"}')
  =/  owner  (read %narrow grant '{"action":"list_groups","account":"owner"}')
  %-  expect
  !>  ?&  (has one 'Mina')  !(has one 'do-not-copy-blob')
          (has denied 'error:')  !(has denied 'Feedback')
          (has send 'error:')  (has owner 'error:')
      ==
++  test-paged-reads-preserve-utf8-bytes-without-inserting-a-suffix
  =/  lib  ~(. sources *bowl:gall)
  =/  src=source:lib  [[%notes ~lux %book] 'Manual' ~]
  =/  body  (cat 3 (crip (reap 1.999 'q')) 'éclair')
  =/  row=item:lib  ['1' ~lux ~2026.12.3 'Page' body]
  =/  left  (en:json:html (projection:lib src row `0))
  =/  right  (en:json:html (projection:lib src row `1.999))
  %-  expect
  !>  ?&  (has left '"next_offset":"1.999"')
          !(has left 'truncated')
          (has right '"text":"éclair"')
          (has right '"next_offset":null')
      ==
--
