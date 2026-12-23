::  Real chat wire shapes. Test the owner boundary before touching any
::  prompt, memory, tool or provider.
/-  vb=harness-virtual, sr=steward-roster, cv=chat-ver, c=chat, dv=channels-ver
/+  *test, virtual=harness-tlon-virtual, hist=harness-tlon-history, scope=harness-fleet-history
|%
++  fixture
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~sampel-sampel, src ~sampel-sampel, now ~2026.12.17)
  ~(. virtual bowl)
++  moon  `@p`(add 0x1.0000.0000 ~sampel-sampel)
++  owner-id  `id:v7:cv`[~sampel-sampel ~2026.12.16]
++  parent-id  `id:v7:cv`[moon ~2026.12.15]
++  body
  ^-  memo:v9:dv
  [~[[%inline ~[' hello ']]] ~sampel-sampel ~2026.12.16]
++  test-heard-files-must-match-the-receipt-and-visible-row
  =/  hist  ~(. scope *bowl:gall)
  =/  plain  (stamp:fixture content:body ~)
  =/  with-file  (stamp:fixture content:body `'file')
  %-  expect
  !>  ?&  =(plain (sham content:body))
          !=(plain with-file)
          !=(with-file (stamp:fixture content:body `'edit'))
          (matches:hist 'original' ' original ')
          (matches:hist 'Message with attachments: \0aVoice' 'Voice')
          (matches:hist 'Message with formatting: quote' 'quote')
          !(matches:hist 'original' 'edited')
          !(matches:hist 'original' 'Message with formatting: original')
      ==
++  event
  ^-  response:fixture
  [[%ship ~sampel-sampel] owner-id %add [body chat+/ ~ ~] 1 ~2026.12.16]
++  poked
  |=  =card:agent:gall
  ^-  vase
  ?>  ?=([%pass * %agent * %poke *] card)
  =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  card
  data
++  test-dm-defers-only-the-message-reference-and-keeps-its-thread
  =/  reply=response:fixture
    [[%ship ~sampel-sampel] parent-id %reply owner-id ~ %add [body ~] ~2026.12.16]
  =/  first  (message:fixture moon `@da`0 event)
  =/  thread  (message:fixture moon `@da`0 reply)
  ?>  &(?=([* ~] first) ?=([* ~] thread))
  =/  ref=pending:fixture  [moon owner-id ~ (sham content:body)]
  =/  one  (scot %uv (jam ref))
  =/  two  (scot %uv (jam ref(parent `parent-id)))
  %-  expect
  !>  ?&  =([%pass /virtual/read/[one] %arvo %b %wait +(~2026.12.17)] i.first)
          =([%pass /virtual/read/[two] %arvo %b %wait +(~2026.12.17)] i.thread)
          =(~ (resume:fixture one ~2026.12.16))
          =(~ (resume:fixture two ~2026.12.16))
      ==
++  test-owner-dm-has-stable-event-and-separate-thread-keys
  =/  first  (incoming:fixture moon `@da`0 owner-id ~ ~sampel-sampel content:body ~)
  =/  thread  (incoming:fixture moon `@da`0 owner-id `parent-id ~sampel-sampel content:body ~)
  ?>  &(?=([* ~] first) ?=([* ~] thread))
  =/  msg=input:vb  [moon ~sampel-sampel (dm-id:hist owner-id) '' 'hello']
  ;:  weld
      %+  expect-eq
        !>(`action:vb`[%input msg])
      !>(!<(action:vb (poked i.first)))
      %+  expect-eq
        !>(`action:vb`[%input msg(thread (dm-id:hist parent-id))])
      !>(!<(action:vb (poked i.thread)))
  ==
++  test-reject-foreign-peer-echo-mismatched-id-mutations-and-old-messages
  =/  original  event
  =/  memo  body
  =/  other  original(who [%ship ~nec])
  =/  forged  original(id.writ [~nec ~2026.12.16])
  =/  echo  memo(author [moon ~ ~])
  =/  shadow  memo(author [~sampel-sampel ~ ~])
  =/  deleted=response:fixture  [[%ship ~sampel-sampel] owner-id %del ~]
  =/  bot=response:fixture
    [[%ship ~sampel-sampel] owner-id %add [echo chat+/ ~ ~] 1 ~2026.12.16]
  =/  disguised=response:fixture
    [[%ship ~sampel-sampel] owner-id %add [shadow chat+/ ~ ~] 1 ~2026.12.16]
  %-  expect
  !>  ?&  =(~ (message:fixture moon `@da`0 other))
          =(~ (message:fixture moon `@da`0 forged))
          =(~ (message:fixture moon `@da`0 bot))
          =(~ (message:fixture moon `@da`0 disguised))
          =(~ (message:fixture moon `@da`0 deleted))
          =(~ (message:fixture moon ~2026.12.16 event))
      ==
++  test-publish-as-vouched-moon-and-reply-to-parent
  =/  pub=publication:vb  [moon 0v1 (dm-id:hist parent-id) 'hello']
  =/  delivery  (send:fixture pub)
  ?>  ?=([%pass * %agent [@ %chat] %poke %chat-dm-vouched-action-2 *] delivery)
  =/  memo=memo:v9:dv  [~[[%inline ~['hello']]] [moon ~ ~] ~2026.12.17]
  %+  expect-eq
    !>  ^-  vouched-action:dm:c
        [moon ~sampel-sampel parent-id %reply [moon ~2026.12.17] ~ %add [memo ~] `~2026.12.17]
  !>(!<(vouched-action:dm:c (poked delivery)))
++  test-disabled-hand-refuses-with-a-negative-receipt
  =/  cards  (publish:fixture [moon 0v2 '' 'hello'] |)
  ?>  ?=([* ~] cards)
  (expect-eq !>(`action:vb`[%receipt moon 0v2 | '']) !>(!<(action:vb (poked i.cards))))
++  test-older-groups-without-vouch-needs-no-virtual-watches
  =/  attempt  |.(boot:fixture)
  =/  out
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  path  ;;(path raw)
    ?.  =(%$ (rear path))  ~
    ``!(lien path |=(part=@ta =(%vouch part)))
  ?>  ?=(%0 -.out)
  (expect !>(=(~ product.out)))
++  test-non-harness-roster-entry-and-unknown-peer-are-ignored
  =/  profile  *bot:v2:sr
  =.  harness.profile  'another-runner'
  =/  cards  (register:fixture moon profile | `@da`0)
  %-  expect
  !>  ?&  =(~ cards)
          !(hosting:fixture moon)
          !(active:fixture moon)
      ==
::  Gall can keep watches through a desk replacement. Replay and outbound
::  publication still have to recheck the live roster and classification.
++  current
  |=  [status=?(%unknown %real %bot) runner=@t listed=?]
  ^-  ?
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~sampel-sampel, src ~sampel-sampel, now ~2026.12.17)
  =.  wex.bowl  (~(put by wex.bowl) [/virtual/roster our.bowl %steward] [& /v1/roster])
  =.  wex.bowl
    (~(put by wex.bowl) [(inbox:fixture moon) our.bowl %chat] [& /v4/vouched/(scot %p moon)])
  =/  profile  *bot:v2:sr
  =.  harness.profile  runner
  =/  roster=update:v2:sr  [%init ?:(listed (my ~[[moon profile]]) ~)]
  =/  attempt  |.((active:~(. virtual bowl) moon))
  =/  out
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  path  ;;(path raw)
    ?:  =(%$ (rear path))  ``&
    ?:  (lien path |=(part=@ta =(%status part)))  ``status
    ?:  (lien path |=(part=@ta =(%roster part)))  ``roster
    ~
  ?>  ?=(%0 -.out)
  ;;(? product.out)
++  test-stale-watches-cannot-authorize-a-real-retired-or-reassigned-moon
  %-  expect
  !>  ?&  (current %bot 'harness' &)
          !(current %real 'harness' &)
          !(current %unknown 'harness' &)
          !(current %bot 'harness' |)
          !(current %bot 'another-runner' &)
      ==
++  test-reaction-ingress-is-only-the-bare-owner-and-a-moon-target
  =/  valid=response:fixture  [[%ship ~sampel-sampel] parent-id %add-react ~sampel-sampel '👍']
  =/  foreign=response:fixture  [[%ship ~net] parent-id %add-react ~sampel-sampel '👍']
  =/  echo=response:fixture  [[%ship ~sampel-sampel] parent-id %add-react moon '👍']
  =/  self=response:fixture  [[%ship ~sampel-sampel] owner-id %add-react ~sampel-sampel '👍']
  =/  removed=response:fixture  [[%ship ~sampel-sampel] parent-id %del-react ~sampel-sampel]
  %-  expect
  !>  ?&  ?=(^ (message:fixture moon ~2026.12.16 valid))
          =(~ (message:fixture moon ~2026.12.16 foreign))
          =(~ (message:fixture moon ~2026.12.16 echo))
          =(~ (message:fixture moon ~2026.12.16 self))
          =(~ (message:fixture moon ~2026.12.16 removed))
      ==
--
