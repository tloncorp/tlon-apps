/-  g=groups-ver, s=story, dv=channels-ver, n=notes
/+  message-tool=harness-tlon-message-tool, operations=harness-tlon-operations
/+  *test, spec=harness-tlon-tool, hp=harness-tlon-history-page, policy=harness-tlon-group-policy,
    media=harness-tlon-media, story=harness-tlon-story
|%
++  test-full-body-search-retains-a-bounded-preview
  =/  text  (cat 3 (crip (reap 900 'a')) ' needle')
  =/  =row:hp  [~2026.9.9 `['id' ~lux ~2026.9.9 text |]]
  =/  page  (scan:hp ~[row] 'needle')
  ?~  messages.page  (expect !>(|))
  (expect !>(&(=(800 (met 3 text.i.messages.page)) clipped.i.messages.page)))
++  test-make-message-keeps-full-searchable-content
  =/  text  (cat 3 (crip (reap 900 'a')) ' suffix')
  =/  message  (make-message:hp 'id' ~lux ~2026.9.9 ~[[%inline ~[text]]])
  (expect-eq !>(text) !>(text.message))
++  test-directory-pagination-beyond-first-hundred
  =/  rows=(list json)  (turn (gulf 1 205) |=(n=@ud (numb:enjs:format n)))
  =/  args  (pairs:enjs:format ~[['offset' %s '100']])
  =/  page  (directory:spec args rows)
  ?>  ?=(%o -.page)
  (expect-eq !>([%a (scag 100 (slag 100 rows))]) !>((~(got by p.page) 'items')))
++  test-directory-offset-is-strict
  =/  args  (pairs:enjs:format ~[['offset' %s '-1']])
  (expect-eq !>(~) !>((mole |.((offset:spec args)))))
++  test-delete-group-requires-host-and-exact-confirmation
  =/  okay
    %-  pairs:enjs:format
    ~[['action' %s 'delete_group'] ['group' %s '~lux/test'] ['confirm' %s '~lux/test']]
  =/  bad
    %-  pairs:enjs:format
    ~[['action' %s 'delete_group'] ['group' %s '~lux/test'] ['confirm' %s '~lux/other']]
  %-  expect
  !>  ?&  =([%delete ~] (manage:policy okay ~lux [~lux %test] *group:v9:g))
          =(~ (mole |.((manage:policy bad ~lux [~lux %test] *group:v9:g))))
          =(~ (mole |.((manage:policy okay ~nec [~lux %test] *group:v9:g))))
      ==
++  test-ban-protects-group-host
  =/  args
    %-  pairs:enjs:format
    ~[['action' %s 'ban_member'] ['ship' %s '~lux'] ['confirm' %s '~lux']]
  (expect-eq !>(~) !>((mole |.((manage:policy args ~lux [~lux %test] *group:v9:g)))))
++  test-general-files-reject-active-mime-and-oversize
  %-  expect
  !>  ?&  (file-valid:media 'text/plain' [4 'test'])  !(file-valid:media 'text/html' [4 'test'])
          !(file-valid:media 'image/svg+xml' [4 'test'])
          !(file-valid:media 'text/plain' [8.388.609 1])
          !(file-valid:media 'application/pdf' [4 'test'])
      ==
++  test-file-mime-parameters-are-normalized
  (expect-eq !>('text/plain') !>((file-type:media 'Text/Plain; charset=utf-8')))
::  +cite: what resolve_citation translates a citation into
++  cite
  |=  citation=json
  ^-  (each json @t)
  %-  citation-arguments:~(. operations *bowl:gall)
  (pairs:enjs:format ~[['action' %s 'resolve_citation'] ['citation' citation]])
++  read-message
  |=  [channel=@t parent=(unit @da) id=@da]
  ^-  (each json @t)
  :-  %&
  %-  pairs:enjs:format
  %+  weld
    ^-  (list [@t json])
    :~  ['action' %s 'get_message']
        ['channel' %s channel]
        ['offset' %s '0']
    ==
  ^-  (list [@t json])
  ?~  parent  ~[['message_id' %s (scot %da id)]]
  ~[['parent' %s (scot %da u.parent)] ['message_id' %s (scot %da id)]]
++  post-id  `@da`170.141.184.508.278.466.634.988.659.393.695.842.304
++  reply-id  `@da`170.141.184.508.278.466.634.988.659.393.695.842.305
++  invalid
  ^-  (each json @t)
  |+'error: not a supported native reference; pass /1/group/~ship/name, /1/chan/<kind>/~ship/name/msg/<post id>[/<reply id>] or /1/chan/notes/~ship/name/note/<note id>, alone or as the whole [citation: ...] text'
++  test-citation-with-a-plain-decimal-post-id-reads-the-post
  %+  expect-eq
    !>((read-message 'chat/~malmur-halmex/vv9pc3s' ~ post-id))
  !>  %-  cite
      :-  %s
      '/1/chan/chat/~malmur-halmex/vv9pc3s/msg/170141184508278466634988659393695842304'
++  test-plain-and-dotted-post-ids-read-the-same-post
  =/  expected  (read-message 'heap/~lux/test' ~ post-id)
  ;:  weld
      %+  expect-eq  !>(expected)
      !>((cite [%s '/1/chan/heap/~lux/test/curio/170141184508278466634988659393695842304']))
      %+  expect-eq  !>(expected)
      !>((cite [%s '/1/chan/heap/~lux/test/curio/170.141.184.508.278.466.634.988.659.393.695.842.304']))
      ::  Messenger writes /msg/ whatever the channel kind.
      %+  expect-eq  !>(expected)
      !>((cite [%s '/1/chan/heap/~lux/test/msg/170141184508278466634988659393695842304']))
  ==
++  test-reply-citations-read-in-either-id-form
  =/  expected  (read-message 'chat/~lux/test' `post-id reply-id)
  ;:  weld
      %+  expect-eq  !>(expected)
      !>  %-  cite
          :-  %s
          '/1/chan/chat/~lux/test/msg/170141184508278466634988659393695842304/170141184508278466634988659393695842305'
      %+  expect-eq  !>(expected)
      !>  %-  cite
          :-  %s
          '/1/chan/chat/~lux/test/msg/170.141.184.508.278.466.634.988.659.393.695.842.304/170.141.184.508.278.466.634.988.659.393.695.842.305'
  ==
++  test-a-whole-bracketed-citation-is-read-as-its-path
  =/  expected  (read-message 'chat/~lux/test' ~ post-id)
  ;:  weld
      %+  expect-eq  !>(expected)
      !>((cite [%s '[citation: /1/chan/chat/~lux/test/msg/170141184508278466634988659393695842304]']))
      %+  expect-eq  !>(expected)
      !>((cite [%s ' \0a[citation: /1/chan/chat/~lux/test/msg/170141184508278466634988659393695842304] \09']))
      %+  expect-eq  !>(expected)
      !>((cite [%s '  /1/chan/chat/~lux/test/msg/170141184508278466634988659393695842304\0a']))
  ==
++  test-text-around-a-citation-is-refused
  =/  path  '/1/chan/chat/~lux/test/msg/170141184508278466634988659393695842304'
  ;:  weld
      (expect-eq !>(invalid) !>((cite [%s (rap 3 '[citation: ' path '] please read it' ~)])))
      (expect-eq !>(invalid) !>((cite [%s (rap 3 'read ' path ~)])))
      (expect-eq !>(invalid) !>((cite [%s (rap 3 '[citation: ' path '] [citation: ' path ']' ~)])))
      (expect-eq !>(invalid) !>((cite [%s (rap 3 '[citation: [citation: ' path ']]' ~)])))
      (expect-eq !>(invalid) !>((cite [%s (rap 3 '[citation: ' path ~)])))
      (expect-eq !>(invalid) !>((cite [%s (rap 3 path ']' ~)])))
      (expect-eq !>(invalid) !>((cite [%s 'hello'])))
  ==
++  test-a-citation-that-is-not-one-supported-reference-says-what-is
  =/  huge  (scot %p (dec (bex 640)))
  =/  cases=(list json)
    :~  [%n '5']
        [%s '']
        [%s '/']
        [%s (rap 3 '[citation: ' (crip (reap 1.013 'a')) ']' ~)]
        [%s '/1/chan/chat/~lux/test/msg/1/']
        [%s '/1//chan/chat/~lux/test/msg/1']
        [%s '/2/group/~lux/test']
        [%s '/1/desk/~lux/base/app/x']
        [%s '/1/bait/~lux/test/~lux/test']
        [%s '/1/group/~lux']
        [%s '/1/group/~lux/test/extra']
        [%s '/1/group/lux/test']
        [%s '/1/chan/chat/~lux/9test/msg/1']
        [%s '/1/chan/chat/~lux']
        [%s '/1/chan/chat/~lux/test/msg']
        [%s '/1/chan/dm/~lux/test/msg/1']
        [%s '/1/chan/chat/~lux/test/blob/1']
        [%s '/1/chan/chat/~lux/test/msg/1/2/3']
        [%s '/1/chan/notes/~lux/book/msg/5']
        [%s '/1/chan/notes/~lux/book/note/5/6']
        [%s '/1/chan/notes/~lux/book/note']
        ::  A valid but oversized ship makes a target longer than the reads take.
        [%s (rap 3 '/1/group/' huge '/test' ~)]
        [%s (rap 3 '/1/chan/chat/' huge '/test/msg/1' ~)]
    ==
  =/  lib  ~(. operations *bowl:gall)
  ;:  weld
      (expect-eq !>(invalid) !>((citation-arguments:lib [%o ~])))
      %+  expect-eq
        !>((reap (lent cases) invalid))
      !>((turn cases cite))
  ==
++  test-a-whole-channel-citation-points-to-history
  %+  expect-eq
    !>  ^-  (each json @t)
        |+'error: that citation names a whole channel, not a post; read the channel with history'
  !>((cite [%s '/1/chan/chat/~lux/test']))
++  test-an-id-that-is-not-a-positive-number-says-so
  =/  bad-id=(each json @t)
    |+'error: the id in that citation is not a valid post, reply or note id; ids are positive decimal numbers'
  =/  cases=(list @t)
    :~  '/1/chan/chat/~lux/test/msg/abc'
        '/1/chan/chat/~lux/test/msg/1/1.23'
        '/1/chan/chat/~lux/test/msg/0'
        '/1/chan/chat/~lux/test/msg/340282366920938463463374607431768211456'
        '/1/chan/notes/~lux/book/note/1000000001'
    ==
  %+  expect-eq
    !>((reap (lent cases) bad-id))
  !>((turn cases |=(citation=@t (cite [%s citation]))))
++  test-a-malformed-offset-points-to-next-offset
  %+  expect-eq
    !>  ^-  (each json @t)
        |+'error: offset is not usable here; pass next_offset from an earlier read, or leave offset out'
  !>  %-  citation-arguments:~(. operations *bowl:gall)
      %-  pairs:enjs:format
      :~  ['citation' %s '/1/chan/chat/~lux/test/msg/1']
          ['offset' %s '1,000']
      ==
++  test-native-note-ids-read-in-either-form
  =/  expected=(each json @t)
    :-  %&
    %-  pairs:enjs:format
    :~  ['action' %s 'get_note']
        ['notebook' %s '~lux/book']
        ['note_id' %s '1.234']
        ['offset' %s '0']
    ==
  ;:  weld
      (expect-eq !>(expected) !>((cite [%s '/1/chan/notes/~lux/book/note/1234'])))
      (expect-eq !>(expected) !>((cite [%s '/1/chan/notes/~lux/book/note/1.234'])))
  ==
::  +stand-in: native state that resolve_citation's reads see
+$  stand-in
  $:  running=(set @tas)
      joined=?
      posts=paged-posts:v10:dv
      notebooks=(list notebook-summary:n)
      notes=(list note:n)
  ==
++  nothing  `stand-in`[~ | *paged-posts:v10:dv ~ ~]
::  +resolved: resolve_citation's text on stand-in state, ~ when the call fails.
::  A read the stand-in does not answer fails the call, and, as in %notes, so
::  do a notes read of a notebook this ship cannot read and a notebook list
::  read while %groups is not running.
++  resolved
  |=  [citation=@t offset=@t state=stand-in]
  ^-  (unit @t)
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~lux, now ~2026.10.1)
  =/  args  (pairs:enjs:format ~[['citation' %s citation] ['offset' %s offset]])
  =/  attempt  |.((resolve:~(. operations bowl) args))
  =/  checked
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  path  ;;(path raw)
    ?>  ?=([@ @ @ @ *] path)
    =/  rest  t.t.t.t.path
    ?:  =(%gu i.path)
      ?:  =(~[%$] rest)  ``(~(has in running.state) i.t.t.path)
      ``joined.state
    ?:  =(%channel-posts-5 (rear path))  ``posts.state
    ?:  =(/v0/notebooks/noun rest)
      ?.((~(has in running.state) %groups) ~ ``notebooks.state)
    ?:  ?=([%v0 %notes *] rest)  ?~(notebooks.state ~ ``notes.state)
    ~
  ?.  ?=(%0 -.checked)  ~
  `;;(@t product.checked)
++  posted
  |=  text=@t
  ^-  paged-posts:v10:dv
  =/  post  *post:v10:dv
  =.  post  post(id post-id, seq 1, sent post-id, author ~nec, content ~[[%inline ~[text]]])
  =/  page  *paged-posts:v10:dv
  page(posts (put:on-posts:v10:dv posts.page post-id [%& post]))
++  test-an-unreadable-post-says-what-is-missing
  =/  citation  '/1/chan/chat/~nec/test/msg/170141184508278466634988659393695842304'
  =/  running  (silt `(list @tas)`~[%channels])
  ;:  weld
      %+  expect-eq  !>(`'error: native %channels is not running on this ship')
      !>((resolved citation '0' nothing))
      %+  expect-eq
        !>(`'error: this ship has not joined that channel; join it with join_channel, or ask for what it says')
      !>((resolved citation '0' %*(. nothing running running)))
      %+  expect-eq
        !>(`'error: that post is not there; it may have been deleted. Ask for another reference or for the text')
      !>((resolved citation '0' %*(. nothing running running, joined &)))
  ==
++  test-a-stopped-native-agent-is-named
  ;:  weld
      %+  expect-eq  !>(`'error: native %groups is not running on this ship')
      !>((resolved '/1/group/~nec/test' '0' nothing))
      %+  expect-eq  !>(`'error: native %notes is not running on this ship')
      !>((resolved '/1/chan/notes/~nec/book/note/5' '0' %*(. nothing running (silt `(list @tas)`~[%groups %channels]))))
  ==
++  test-a-joined-notebook-this-ship-cannot-read-is-not-read
  =/  state  %*(. nothing running (silt `(list @tas)`~[%notes %groups]), joined &)
  =/  readable  *notebook-summary:n
  =.  flag.readable  [~nec %book]
  ;:  weld
      %+  expect-eq
        !>(`'error: this ship is not allowed to read that notebook; ask for access, or for the text')
      !>((resolved '/1/chan/notes/~nec/book/note/5' '0' state))
      %+  expect-eq
        !>(`'error: that note is not there; it may have been deleted. Ask for another reference or for the text')
      !>((resolved '/1/chan/notes/~nec/book/note/5' '0' state(notebooks ~[readable])))
  ==
++  test-a-notebook-is-not-listed-while-groups-is-stopped
  =/  readable  *notebook-summary:n
  =.  flag.readable  [~nec %book]
  =/  state  %*(. nothing running (silt `(list @tas)`~[%notes]), joined &, notebooks ~[readable])
  %+  expect-eq  !>(`'error: native %groups is not running on this ship')
  !>((resolved '/1/chan/notes/~nec/book/note/5' '0' state))
++  test-a-notes-offset-inside-a-character-or-past-the-end-is-refused
  =/  readable  *notebook-summary:n
  =.  flag.readable  [~nec %book]
  =/  =note:n  *note:n
  =.  note  note(id 5, body-md 'αβ')
  =/  state  %*(. nothing running (silt `(list @tas)`~[%notes %groups]), joined &, notebooks ~[readable], notes ~[note])
  =/  unusable
    `'error: offset is not usable here; pass next_offset from an earlier read, or leave offset out'
  ;:  weld
      %+  expect-eq
        !>(`'error: offset must be on a UTF-8 boundary. Use next_offset or omit offset.')
      !>((resolved '/1/chan/notes/~nec/book/note/5' '1' state))
      (expect-eq !>(unusable) !>((resolved '/1/chan/notes/~nec/book/note/5' '5' state)))
  ==
::  +source: a resolved read's channel, citation and text
++  source
  |=  result=(unit @t)
  ^-  [json json json]
  =/  read  (need (de:json:html (need result)))
  ?>  ?=(%o -.read)
  [(~(got by p.read) 'channel') (~(got by p.read) 'citation') (~(got by p.read) 'text')]
++  test-diary-and-heap-posts-resolve-to-their-canonical-citations
  =/  state  %*(. nothing running (silt `(list @tas)`~[%channels]), joined &, posts (posted 'Gallery text'))
  =/  plain  '170141184508278466634988659393695842304'
  =/  diary  [[%s 'diary/~nec/test'] [%s (cat 3 '/1/chan/diary/~nec/test/note/' plain)] [%s 'Gallery text']]
  =/  heap  [[%s 'heap/~nec/test'] [%s (cat 3 '/1/chan/heap/~nec/test/curio/' plain)] [%s 'Gallery text']]
  ;:  weld
      %+  expect-eq  !>(diary)
      !>((source (resolved (cat 3 '/1/chan/diary/~nec/test/note/' plain) '0' state)))
      %+  expect-eq  !>(heap)
      !>((source (resolved (cat 3 '/1/chan/heap/~nec/test/curio/' plain) '0' state)))
      ::  Messenger cites a gallery post as /msg/; the canonical form is /curio/.
      %+  expect-eq  !>(heap)
      !>((source (resolved (cat 3 '/1/chan/heap/~nec/test/msg/' plain) '0' state)))
  ==
++  test-citations-retain-resolvable-native-identity
  =/  content=story:s  ~[[%block %cite %group ~lux %test]]
  (expect-eq !>('[citation: /1/group/~lux/test]') !>((story-to-text:story content)))
::
++  test-directory-byte-limit-counts-escaped-json-and-keeps-whole-rows
  =/  row=json  [%s (crip (reap 9.000 '"'))]
  =/  first  (directory:spec [%o ~] ~[row row])
  =/  second  (directory:spec (pairs:enjs:format ~[['offset' %s '1']]) ~[row row])
  ?>  ?=(%o -.first)
  ?>  ?=(%o -.second)
  =/  oversized=json  [%s (crip (reap 10.000 '"'))]
  ;:  weld
      (expect-eq !>([%a ~[row]]) !>((~(got by p.first) 'items')))
      (expect-eq !>([%s '1']) !>((~(got by p.first) 'next_offset')))
      (expect-eq !>([%a ~[row]]) !>((~(got by p.second) 'items')))
      (expect-eq !>([%b |]) !>((~(got by p.second) 'has_more')))
      (expect-eq !>(~) !>((mole |.((directory:spec [%o ~] ~[oversized])))))
  ==
::
++  test-offset-is-a-byte-index-on-a-code-point-boundary
  =/  check
    |=  offset=@t
    =/  args  (pairs:enjs:format ~[['offset' %s offset]])
    (chunk-error:spec args 'Good morning, dear ☀️…')
  ;:  weld
      (expect-eq !>(~) !>((check '19')))
      %+  expect-eq
        !>(`'error: offset must be on a UTF-8 boundary. Use next_offset or omit offset.')
      !>((check '20'))
      (expect-eq !>(~) !>((check '22')))
      (expect-eq !>(~) !>((check '25')))
  ==
::
++  test-message-chunks-preserve-utf8-and-reject-interior-byte-offsets
  =/  prefix  (crip (reap 1.999 'x'))
  =/  text  (cat 3 prefix 'éz')
  =/  =message:hp  ['id' ~lux ~2026.10.1 text |]
  =/  lib  ~(. message-tool *bowl:gall)
  =/  first  (render:lib [%o ~] message)
  =/  next  (render:lib (pairs:enjs:format ~[['offset' %s '1.999']]) message)
  ?>  ?=(%o -.first)
  ?>  ?=(%o -.next)
  =/  invalid  (pairs:enjs:format ~[['offset' %s '2.000']])
  ;:  weld
      (expect-eq !>([%s prefix]) !>((~(got by p.first) 'text')))
      (expect-eq !>([%s '1.999']) !>((~(got by p.first) 'next_offset')))
      (expect-eq !>([%s 'éz']) !>((~(got by p.next) 'text')))
      (expect-eq !>(~) !>((~(got by p.next) 'next_offset')))
      (expect-eq !>(~) !>((mole |.((render:lib invalid message)))))
  ==
::
++  edit-args
  |=  parent=(unit @da)
  ^-  json
  %-  pairs:enjs:format
  %+  weld
    :~  ['action' %s 'edit_message']
        ['channel' %s 'chat/~nec/fixture']
        ['message_id' %s (scot %da ?~(parent ~2026.9.6 ~2026.9.7))]
        ['text' %s 'Edited']
    ==
  ?~(parent ~ ~[['parent' %s (scot %da u.parent)]])
++  edit-fixture
  |=  author=author:v10:dv
  ^-  [post:v10:dv reply:v10:dv]
  =/  =post:v10:dv  *post:v10:dv
  =.  +.+.post  +.+.post(author author, sent ~2026.9.6, content ~[[%inline ~['Post']]])
  =/  =reply:v10:dv  *reply:v10:dv
  =.  +.+.reply  +.+.reply(author author, sent ~2026.9.7, content ~[[%inline ~['Reply']]])
  [post reply]
::  +edit: channel command for an edit of the fixture, or ~ when refused
++  edit
  |=  [args=json author=author:v10:dv]
  ^-  (unit *)
  =/  [=post:v10:dv =reply:v10:dv]  (edit-fixture author)
  =/  attempt
    |.
    =/  card  (change:~(. message-tool *bowl:gall) args /fixture)
    ?>  ?=([%pass * %agent [@ %channels] %poke %channel-action-2 *] card)
    =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  card
    !<(a-channels:v10:dv data)
  =/  checked
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  path  ;;(path raw)
    ?:  ?=([%gu *] path)  ``&
    ?:  =(%channel-posts-5 (rear path))
      ``[(put:on-posts:v10:dv ~ ~2026.9.6 [%& post]) ~ ~ 1 1]
    ?:  =(%channel-replies-5 (rear path))
      ``(put:on-replies:v10:dv ~ ~2026.9.7 [%& reply])
    ~
  ?.  ?=(%0 -.checked)  ~
  `product.checked
++  edited
  |=  [parent=(unit @da) author=author:v10:dv]
  ^-  (unit *)
  =/  [=post:v10:dv =reply:v10:dv]  (edit-fixture author)
  =/  edited=story:s  ~[[%inline ~['Edited']]]
  =/  nest=nest:dv  [%chat ~nec %fixture]
  :-  ~
  ^-  a-channels:v10:dv
  ?~  parent
    [%channel nest %post %edit ~2026.9.6 +.+.post(content edited)]
  [%channel nest %post %reply u.parent %edit ~2026.9.7 +.+.reply(content edited)]
++  test-edits-of-the-bots-own-messages-keep-their-author
  ;:  weld
      %+  expect-eq  !>((edited ~ [~zod ~ ~]))
      !>((edit (edit-args ~) [~zod ~ ~]))
      %+  expect-eq  !>((edited `~2026.9.6 [~zod ~ ~]))
      !>((edit (edit-args `~2026.9.6) [~zod ~ ~]))
      %+  expect-eq  !>((edited ~ ~zod))
      !>((edit (edit-args ~) ~zod))
      %+  expect-eq  !>((edited `~2026.9.6 ~zod))
      !>((edit (edit-args `~2026.9.6) ~zod))
  ==
++  test-edits-of-another-authors-message-are-refused
  ;:  weld
      (expect-eq !>(`(unit *)`~) !>((edit (edit-args ~) ~nec)))
      (expect-eq !>(`(unit *)`~) !>((edit (edit-args `~2026.9.6) ~nec)))
      (expect-eq !>(`(unit *)`~) !>((edit (edit-args ~) [~nec ~ ~])))
      (expect-eq !>(`(unit *)`~) !>((edit (edit-args `~2026.9.6) [~nec ~ ~])))
  ==
--
