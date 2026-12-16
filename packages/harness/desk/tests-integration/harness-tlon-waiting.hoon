::  The Tlon hand notes, for owner proactivity, where a post
::  that may be waiting on the owner is, and reads it again only while the
::  owner may. Full adapter, synthetic scries; no card is executed.
/-  t=harness-tlon, a=activity-ver, dv=channels-ver, g=groups-ver, h=harness,
    hh=harness-hand, pv=harness-proactivity, d=story, chat=chat-ver
/+  *test-agent
/=  adapter  /app/harness-tlon
|%
+$  post-row  [@da (may:v9:dv post:v9:dv)]
++  now  ~2026.10.1..00.00.10
++  parent-at  ~2026.10.1..00.00.02
++  message-at  ~2026.10.1..00.00.05
++  nest  [%chat ~nec %general]
++  fixture
  ^-  state-13:t
  =/  s=state-13:t  *state-13:t
  %=  s  owner-initialized  1  policy  [& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~]  watching  &
    activity-through  ~2026.10.1
  ==
++  asking
  ^-  story:d
  ~[[%inline ~[[%ship ~nec] ' could you check the venue list?']]]
++  mention
  ^-  incoming-event:v8:a
  [%post [[~bus message-at] message-at] nest [~nec %home] asking |]
++  answer-to-owner
  ^-  incoming-event:v8:a
  :*  %reply  [[~bus message-at] message-at]  [[~nec parent-at] parent-at]
      nest  [~nec %home]  ~[[%inline ~['Sounds good.']]]  |
  ==
++  owner-reply
  ^-  incoming-event:v8:a
  :*  %reply  [[~nec message-at] message-at]  [[~bus parent-at] parent-at]
      nest  [~nec %home]  ~[[%inline ~['On it.']]]  |
  ==
++  seated
  |=  who=@p
  ^-  group:v9:g
  =/  joined  *group:v9:g
  =.  seats.joined  (my ~[[who `seat:v9:g`[~ ~2026.9.9]]])
  joined(channels (my ~[[nest *channel:v9:g]]))
::  Groups where .who is seated, proactivity on or off, the owner able to read
::  the channel or not, and local %channels holding .posts.
++  gate
  |=  [who=@p on=? reader=? event=incoming-event:v8:a posts=(list post-row)]
  =/  =stream:v10:a
    (put:on-stream:v10:a ~ message-at [;;(incoming-event:v10:a event) | |])
  |=  =path
  ^-  (unit vase)
  =/  base
    /(scot %p ~zod)/channels/(scot %da now)/v4/chat/(scot %p ~nec)/general
  ?:  =(path [%gu base])  `!>(&)
  =/  last  (rear path)
  ::  The hand reads a channel message it was sent in the newer page format.
  ?:  =(%channel-posts-5 last)  `!>(*paged-posts:v10:dv)
  ?:  &(?=([%gx *] path) =(base (scag (lent base) t.path)))
    ?:  =(%channel-posts-4 last)
      `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ posts) ~ ~ 0 0])
    ?.  =(%channel-replies-4 last)  ~
    `!>(*replies:v9:dv)
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  =(%$ (rear path))  `!>(&)
  ::  The channel is held and loaded, and its permissions name the group.
  ?:  ?=([%gu @ %channels @ %v0 %chat @ %general ~] path)  `!>(&)
  ?:  ?=([%gx @ %channels @ %v5 %v-channels %noun ~] path)
    =/  held  *v-channel:v10:dv
    `!>(`v-channels:v10:dv`(my ~[[nest held(load.net &)]]))
  ?:  ?=([%gx @ %channels @ %chat @ %general %perm %channel-perm ~] path)
    `!>(`perm:v9:dv`[~ [~nec %home]])
  ?:  ?=([@ @ %channels *] path)  ~
  ?:  ?=([%gx @ %harness @ %proactive-owner %noun ~] path)
    `!>(`(unit @p)`?:(on `~nec ~))
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
  ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>(`(set @p)`~)
  ?:  ?=([%gu @ %groups @ %groups @ @ ~] path)  `!>(|)
  ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)
    `!>((my ~[[[~nec %home] (seated who)]]))
  ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([@p *] reader))
  ?:  ?=([%gx @ %activity @ %v6 %all %noun ~] path)  `!>(stream)
  ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(*state:hh)
  ?:  ?=([%gx @ %harness @ %cron-session @ %noun ~] path)  `!>(~)
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)  `!>(`json`[%a ~])
  ?:  ?=([%gx @ %harness @ %defaults %json ~] path)
    =/  defaults=json
      %-  pairs:enjs:format
      :~  ['url' s+'']  ['model' s+'']  ['headers' a+~]  ['system' s+'']
          ['max-context' n+'1']  ['tools' a+~]
      ==
    `!>(defaults)
  ~
++  watched
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  %-  jab-bowl
  |=  b=bowl
  =.  wex.b  (~(put by wex.b) [/head ~zod %harness] [& /hand-events])
  b(wex (~(put by wex.b) [/activity ~zod %activity] [& /v6]))
::  What the hand told the head about .event.
++  notes
  |=  [who=@p on=? reader=? event=incoming-event:v8:a]
  =/  m  (mare ,(list note:pv))
  ^-  form:m
  ;<  ~  bind:m  watched
  ;<  ~  bind:m  (set-scry-gate (gate who on reader event ~))
  ;<  *  bind:m  (do-load adapter `!>(fixture))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  %-  pure:m
  %+  murn  caz
  |=  =card
  ^-  (unit note:pv)
  ?.  ?=([%pass [%proactive ~] %agent * %poke %harness-action-1 *] card)  ~
  =/  =action:h  !<(action:h q.cage.task.q.card)
  ?.  ?=(%proactive-note -.action)  ~
  `note.action
::  The text the hand reads for a noted post.
++  read
  |=  [reader=? posts=(list post-row)]
  =/  m  (mare ,(unit @t))
  ^-  form:m
  =/  =waiting:pv
    [~nec [%channel nest] [[~bus message-at] message-at] ~ now %mention]
  ;<  ~  bind:m  watched
  ;<  ~  bind:m  (set-scry-gate (gate ~nec & reader mention posts))
  ;<  *  bind:m  (do-load adapter `!>(fixture))
  ;<  =cage  bind:m  (got-peek /x/proactive-post/(scot %uv (jam waiting)))
  (pure:m !<((unit @t) q.cage))
++  asked
  ^-  post-row
  =/  p=post:v9:dv  *post:v9:dv
  [message-at %& p(id message-at, author ~bus, content asking)]
::
++  test-a-mention-of-the-owner-is-noted-without-its-text
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(list note:pv)  bind:m  (notes ~nec & & mention)
  %+  ex-equal  !>(got)
  !>  ^-  (list note:pv)
  ~[[%waiting ~nec [%channel nest] [[~bus message-at] message-at] ~ now %mention]]
++  test-a-reply-to-the-owners-post-is-noted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(list note:pv)  bind:m  (notes ~nec & & answer-to-owner)
  %+  ex-equal  !>(got)
  !>  ^-  (list note:pv)
  :~  :*  %waiting  ~nec  [%channel nest]  [[~bus message-at] message-at]
          `[[~nec parent-at] parent-at]  now  %reply
  ==  ==
++  test-the-owners-reply-answers-its-thread
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(list note:pv)  bind:m  (notes ~nec & & owner-reply)
  %+  ex-equal  !>(got)
  !>(`(list note:pv)`~[[%answered ~nec [%channel nest] `[[~bus parent-at] parent-at]]])
++  test-nothing-is-noted-where-the-owner-cannot-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  outside=(list note:pv)  bind:m  (notes ~bus & & mention)
  ;<  unread=(list note:pv)  bind:m  (notes ~nec & | mention)
  ;<  ~  bind:m  (ex-equal !>(outside) !>(`(list note:pv)`~))
  (ex-equal !>(unread) !>(`(list note:pv)`~))
++  test-nothing-is-noted-while-proactivity-is-off
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(list note:pv)  bind:m  (notes ~nec | & mention)
  (ex-equal !>(got) !>(`(list note:pv)`~))
::  A noted post is read while the owner may read it, and not after their
::  reader role is removed or the post is deleted.
++  test-a-noted-post-is-read-only-while-the-owner-may
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  deleted=post-row  [message-at %| [message-at [~bus ~ ~] 1 now]]
  ;<  open=(unit @t)  bind:m  (read & ~[asked])
  ;<  removed=(unit @t)  bind:m  (read | ~[asked])
  ;<  gone=(unit @t)  bind:m  (read & ~[deleted])
  ;<  ~  bind:m
    (ex-equal !>(open) !>(`(unit @t)``'~nec could you check the venue list?'))
  ;<  ~  bind:m  (ex-equal !>(removed) !>(`(unit @t)`~))
  (ex-equal !>(gone) !>(`(unit @t)`~))
++  test-an-unopened-owner-dm-skips-the-history-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  base  (gate ~nec & & mention ~)
  ;<  ~  bind:m  watched
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gu @ %chat @ %dm %'~nec' ~] path)  `!>(|)
    (base path)
  ;<  *  bind:m  (do-load adapter `!>(fixture))
  ;<  =cage  bind:m  (got-peek /x/proactive-dm)
  =/  read  !<((unit [sid=@t dm=(list message:pv)]) q.cage)
  (ex-equal !>(?=(~ read)) !>(&))
::  The owner's DM as the review reads it: a request the owner wrote as a
::  reply in a thread is there beside its parent, under its own ID.
++  test-an-owner-request-in-a-dm-thread-is-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  parent-at  ~2026.9.30..10.00.00
  =/  reply-at  ~2026.9.30..11.00.00
  =/  answer=reply:v7:chat  *reply:v7:chat
  =.  answer
    %=  answer
      id  [~nec reply-at]
      parent-id  [~zod parent-at]
      time  reply-at
      content  ~[[%inline ~['Please also compare the parking costs.']]]
      author  ~nec
      sent  reply-at
    ==
  =/  post=writ:v7:chat  *writ:v7:chat
  =.  post
    %=  post
      id  [~zod parent-at]
      time  parent-at
      content  ~[[%inline ~['The venue comparison is ready.']]]
      author  ~zod
      sent  parent-at
      replies  (put:on:replies:v7:chat *replies:v7:chat reply-at [%& answer])
    ==
  =/  =paged-writs:v7:chat
    [(put:on:writs:v7:chat *writs:v7:chat parent-at [%& post]) ~ ~ 0 0]
  =/  base  (gate ~nec & & mention ~)
  ;<  ~  bind:m  watched
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gu @ %chat @ %dm %'~nec' ~] path)  `!>(&)
    ?:  ?=([%gx @ %chat @ %v4 %dm @ %writs %newest %'50' %heavy %chat-paged-writs-4 ~] path)
      `!>(paged-writs)
    (base path)
  ;<  *  bind:m  (do-load adapter `!>(fixture))
  ;<  =cage  bind:m  (got-peek /x/proactive-dm)
  =/  read  !<((unit [sid=@t dm=(list message:pv)]) q.cage)
  ?>  ?=(^ read)
  %+  ex-equal  !>((turn dm.u.read |=(=message:pv [id author text]:message)))
  !>  ^-  (list [@t @p @t])
  :~  ['~zod/~2026.09.30..10.00.00' ~zod 'The venue comparison is ready.']
      :*  '~zod/~2026.09.30..10.00.00/~nec/~2026.09.30..11.00.00'  ~nec
          'Please also compare the parking costs.'
      ==
  ==
--
