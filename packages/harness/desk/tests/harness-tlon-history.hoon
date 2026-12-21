/-  t=harness-tlon, cv=chat-ver, dv=channels-ver
/+  *test, h=harness-tlon-history, hp=harness-tlon-history-page,
    io=harness-tlon-io, read=harness-tlon-history-read,
    message-tool=harness-tlon-message-tool
|%
++  dm-fixture
  =/  post=writ:v7:cv  *writ:v7:cv
  =.  id.post  [~lux ~2026.9.6]
  =.  +.post  +.post(author ~lux, sent ~2026.9.6, content ~[[%inline ~['parent']]])
  =/  count=@ud  30
  |-
  ?:  =(0 count)  post
  =/  =reply:v7:cv  *reply:v7:cv
  =.  id.reply  [~bud (add ~2026.9.6 count)]
  =.  +.reply  +.reply(author ~bud, sent (add ~2026.9.6 count), content ~[[%inline ~['reply']]])
  %=  $  count  (dec count)  post
      post(replies (put:on:replies:v7:cv replies:-.post (add ~2026.9.6 count) [%& reply]))
  ==
++  test-dm-thread-keeps-parent-and-bounds-newest-replies
  =/  rows  (dm-thread:h dm-fixture)
  ?>  ?=([* * *] rows)
  %-  expect
  !>  ?&  =(20 (lent rows))  =('parent' text.i.rows)  =(~lux author.i.rows)  =(~bud author.i.t.rows)
          =((add ~2026.9.6 12) sent.i.t.rows)  =((add ~2026.9.6 30) sent:(rear rows))
      ==
++  test-dm-thread-skips-deleted-replies
  =/  post  dm-fixture
  =.  replies.post  (put:on:replies:v7:cv replies.post (add ~2026.9.6 30) [%| *tombstone:v7:cv])
  (expect-eq !>(19) !>((lent (dm-thread:h post))))
++  test-channel-thread-keeps-parent-and-skips-tombstones
  =/  =post:v10:dv  *post:v10:dv
  =.  id.post  ~2026.9.6
  =.  +.+.post  +.+.post(author ~lux, sent ~2026.9.6, content ~[[%inline ~['channel parent']]])
  =/  =reply:v10:dv  *reply:v10:dv
  =.  id.reply  ~2026.9.6..00.00.01
  =.  +.+.reply
    +.+.reply(author ~bud, sent ~2026.9.6..00.00.01, content ~[[%inline ~['channel reply']]])
  =/  =replies:v10:dv  (put:on-replies:v10:dv *replies:v10:dv ~2026.9.6..00.00.01 [%& reply])
  =.  replies  (put:on-replies:v10:dv replies ~2026.9.6..00.00.02 [%| *tombstone:v10:dv])
  =/  rows  (channel-thread:h post replies)
  ?>  ?=([* * *] rows)
  %-  expect
  !>  ?&  =(2 (lent rows))  =('channel parent' text.i.rows)  =('channel reply' text.i.t.rows)
          =((scot %da ~2026.9.6..00.00.01) id.i.t.rows)
      ==
++  test-channel-thread-reply-shows-its-file-attachment
  =/  =post:v10:dv  *post:v10:dv
  =.  id.post  ~2026.9.6
  =.  +.+.post  +.+.post(author ~lux, sent ~2026.9.6, content ~[[%inline ~['parent']]])
  =/  =reply:v10:dv  *reply:v10:dv
  =.  id.reply  ~2026.9.6..00.00.01
  =.  +.+.reply
    %=  +.+.reply
      author  ~bud
      sent  ~2026.9.6..00.00.01
      content  ~[[%inline ~['see attached']]]
      blob  `'[{"type":"file","version":1,"fileUri":"https://storage.example/report.pdf","name":"report.pdf","size":2048}]'
    ==
  =/  =replies:v10:dv  (put:on-replies:v10:dv *replies:v10:dv ~2026.9.6..00.00.01 [%& reply])
  =/  rows  (channel-thread:h post replies)
  ?>  ?=([* * ~] rows)
  %+  expect-eq
    !>('see attached\0a[File: report.pdf (2 KB) - https://storage.example/report.pdf]')
  !>(text.i.t.rows)
::  A channel thread as local %channels serves it: a parent, a reply with
::  a file in its blob and a reply without one. Only the %v5 reads are
::  answered, so a read at an older version fails the call.
::
++  thread-parent  ~2026.9.6
++  filed-at  ~2026.9.6..00.00.01
++  plain-at  ~2026.9.6..00.00.02
++  file-line  '[File: report.pdf (2 KB) - https://storage.example/report.pdf]'
++  thread-to  `destination:t`[%channel [%chat ~nec %general] `thread-parent]
++  thread-bowl
  ^-  bowl:gall
  =/  =bowl:gall  *bowl:gall
  bowl(our ~zod, now ~2026.10.1)
++  thread-post
  ^-  post:v10:dv
  =/  =post:v10:dv  *post:v10:dv
  =.  id.post  thread-parent
  post(author ~lux, sent thread-parent, content ~[[%inline ~['parent']]])
++  thread-reply
  |=  [at=@da text=@t blob=(unit @t)]
  ^-  [@da (may:v10:dv reply:v10:dv)]
  =/  =reply:v10:dv  *reply:v10:dv
  =.  reply  reply(id at, parent-id thread-parent)
  [at %& reply(author ~bud, sent at, content ~[[%inline ~[text]]], blob blob)]
++  thread-replies
  ^-  replies:v10:dv
  %+  gas:on-replies:v10:dv  ~
  :~  %^  thread-reply  filed-at  'see attached'
      `'[{"type":"file","version":1,"fileUri":"https://storage.example/report.pdf","name":"report.pdf","size":2048}]'
      (thread-reply plain-at 'plain reply' ~)
  ==
++  thread-read
  |=  attempt=(trap *)
  =/  base=path
    /(scot %p ~zod)/channels/(scot %da ~2026.10.1)/v5/chat/(scot %p ~nec)/general/posts
  =/  checked
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  =path  ;;(path raw)
    ?.  ?=([%gx *] path)  ~
    ?.  =(base (scag (lent base) t.path))  ~
    =/  rest=(list @)  (slag (lent base) t.path)
    ?:  ?=([%older @ %'1' %outline %channel-posts-5 ~] rest)
      ``[(put:on-posts:v10:dv ~ thread-parent [%& thread-post]) ~ ~ 1 1]
    ?:  ?=([%post %id @ %replies @ *] rest)
      ?.  =(%channel-replies-5 (rear `(list @)`rest))  ~
      ``thread-replies
    ~
  ?>  ?=(%0 -.checked)
  product.checked
++  test-a-channel-thread-read-shows-a-reply-s-file-and-keeps-a-plain-reply
  =/  rows
    ;;  (list [id=@t author=@p sent=@da text=@t])
    (thread-read |.((history:~(. io thread-bowl) thread-to)))
  %+  expect-eq
    !>(`(list @t)`~['parent' (rap 3 'see attached\0a' file-line ~) 'plain reply'])
  !>((turn rows |=([* * * text=@t] text)))
++  test-a-channel-thread-history-page-shows-a-reply-s-file-and-keeps-a-plain-reply
  =/  snapshot
    ;;  [parent=(unit message:hp) rows=(list row:hp)]
    (thread-read |.((load:~(. read thread-bowl) thread-to ~ 20)))
  ;:  weld
    %+  expect-eq  !>(`(unit @t)``'parent')
    !>((bind parent.snapshot |=(=message:hp text.message)))
    %+  expect-eq
      !>(`(list (unit @t))`~[`(rap 3 'see attached\0a' file-line ~) `'plain reply'])
    !>((turn rows.snapshot |=(=row:hp (bind message.row |=(=message:hp text.message)))))
  ==
++  test-history-around-a-channel-reply-shows-a-reply-s-file
  =/  focus=message:hp  [(scot %da plain-at) ~bud plain-at 'plain reply' |]
  =/  found
    ;;  json
    (thread-read |.((around:~(. message-tool thread-bowl) thread-to focus)))
  =/  text  (en:json:html found)
  %-  expect
  !>  ?&  ?=(^ (find (trip file-line) (trip text)))
          ?=(^ (find "plain reply" (trip text)))
      ==
--
