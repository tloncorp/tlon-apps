/-  pv=harness-proactivity
/+  *test, pa=harness-proactivity, ht=harness-tools
|%
++  t0  ~2026.3.11..19.30.00
++  found
  |=  [needle=@t body=@t]
  ^-  tang
  (expect !>((find-sub:ht needle body)))
::  A preview the owner turned on in Chicago, with one earlier decision, a
::  hold and a waiting post.
++  running
  ^-  state:pv
  =|  st=state:pv
  %=  st
    on  &
    owner  `~nec
    wording  'Review the packet.'
    decisions  ~[[t0 %quiet 0v1 ~ 'Nothing new.' 0]]
    holds  ~[['task:cmp-1/0v2' 'Ready for Friday.' ~2026.3.13..15.00.00]]
    reviewed  `[0v3 t0]
    due  (add t0 ~h1)
    waiting
      :~  :*  ~nec  [%channel %chat ~lux %plans]
              [[~bus ~2026.3.11..18.00.00] ~2026.3.11..18.00.00]
              ~  ~2026.3.11..18.00.01  %mention
      ==  ==
  ==
::
++  test-preview-is-off-by-default
  =/  st  *state:pv
  (expect !>(!on.st))
++  chicago  `(unit @t)``'America/Chicago'
::  Without the owner's time zone preview stays off, and the reply asks the
::  owner to say where they are, which the bot saves with its own tool.
++  test-turning-on-needs-the-owners-time-zone
  =/  result  (command:pa *state:pv 'on' t0 ~)
  =/  unknown  (command:pa *state:pv 'on' t0 `'Mars/Olympus_Mons')
  ;:  weld
      (expect !>(!on.st.result))
      (expect !>(!on.st.unknown))
      (found 'Tell me here where you are' body.result)
  ==
++  test-a-known-zone-lets-preview-turn-on
  =/  result  (command:pa *state:pv 'on' t0 chicago)
  ;:  weld
      (expect !>(on.st.result))
      (expect-eq !>((add t0 ~h1)) !>(due.st.result))
  ==
++  test-the-report-shows-the-owners-time-zone
  ;:  weld
      (found 'Time zone: America/Chicago' (report:pa *state:pv t0 chicago))
      (found 'Time zone: not set' (report:pa *state:pv t0 ~))
  ==
++  test-turning-off-clears-decisions-holds-and-the-waiting-list
  =/  result  (command:pa running 'off' t0 chicago)
  ;:  weld
      (expect !>(!on.st.result))
      (expect-eq !>(~) !>(decisions.st.result))
      (expect-eq !>(~) !>(holds.st.result))
      (expect-eq !>(~) !>(reviewed.st.result))
      (expect-eq !>(~) !>(waiting.st.result))
      (found 'No decisions yet.' (report:pa st.result t0 chicago))
  ==
++  test-missing-wording-is-reported
  =/  bare  running
  (found 'not installed, so no review runs' (report:pa bare(wording '') t0 chicago))
::  A preview made before the owner was known is the first owner's.
++  test-a-new-owner-starts-with-preview-off
  =/  next  (follow:pa running `~bus)
  =/  unowned  running
  =.  owner.unowned  ~
  ;:  weld
      (expect !>(!on.next))
      (expect-eq !>(`(unit @p)``~bus) !>(owner.next))
      (expect-eq !>(~) !>(decisions.next))
      (expect-eq !>(~) !>(holds.next))
      (expect-eq !>(~) !>(waiting.next))
      (expect-eq !>('Review the packet.') !>(wording.next))
      (expect-eq !>(running) !>((follow:pa running `~nec)))
      (expect-eq !>(running) !>((follow:pa unowned `~nec)))
  ==
++  test-the-report-shows-the-reach-of-the-review
  (found 'only in channels and group DMs this bot has joined' (report:pa running t0 chicago))
::
++  idle
  ^-  state:pv
  =/  st  running
  st(waiting ~)
++  noted-post
  |=  [at=@da parent=(unit @da)]
  ^-  waiting:pv
  :*  ~nec  [%channel %chat ~lux %plans]  [[~bus at] at]
      (bind parent |=(p=@da [[~nec p] p]))
      at  ?~(parent %mention %reply)
  ==
++  test-a-post-is-noted-only-while-preview-is-on-for-that-owner
  =/  post  (noted-post t0 ~)
  =/  off  running
  =.  on.off  |
  ;:  weld
      (expect-eq !>(post) !>(-:waiting:(noted:pa idle [%waiting post] t0)))
      (expect-eq !>(~) !>(waiting:(noted:pa off(waiting ~) [%waiting post] t0)))
      %+  expect-eq  !>(~)
      !>(waiting:(noted:pa idle [%waiting post(owner ~bus)] t0))
  ==
++  test-the-owner-answering-removes-what-waits-there
  =/  top  (noted-post ~2026.3.11..18.00.00 ~)
  =/  in-thread  (noted-post ~2026.3.11..18.10.00 `~2026.3.11..17.00.00)
  =/  st  idle
  =.  waiting.st  ~[in-thread top]
  =/  place  place.top
  =/  thread-answer  (noted:pa st [%answered ~nec place `[[~nec ~2026.3.11..17.00.00] ~2026.3.11..17.00.00]] t0)
  =/  top-answer  (noted:pa st [%answered ~nec place ~] t0)
  =/  answered-top-thread
    (noted:pa st [%answered ~nec place `key.top] t0)
  ;:  weld
      (expect-eq !>(~[top]) !>(waiting.thread-answer))
      (expect-eq !>(~[in-thread]) !>(waiting.top-answer))
      (expect-eq !>(~[in-thread]) !>(waiting.answered-top-thread))
  ==
++  test-the-waiting-list-keeps-fifty-posts-of-the-last-week
  =/  st  idle
  =.  st
    %+  roll  (gulf 1 60)
    |=  [n=@ud st=_st]
    (noted:pa st [%waiting (noted-post (add ~2026.3.11 (mul n ~m1)) ~)] t0)
  =/  old  (noted-post (sub t0 ~d8) ~)
  =/  later  (noted:pa st(waiting [old waiting.st]) [%waiting (noted-post t0 ~)] t0)
  ;:  weld
      (expect-eq !>(50) !>((lent waiting.st)))
      (expect-eq !>((add ~2026.3.11 ~m60)) !>(at:(head waiting.st)))
      (expect-eq !>(|) !>((lien waiting.later |=(w=waiting:pv =(w old)))))
  ==
--
