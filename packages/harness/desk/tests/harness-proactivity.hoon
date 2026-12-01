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
--
