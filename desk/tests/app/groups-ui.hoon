::  groups-ui unit tests
::
::    exercises the %set-order pin reordering added in TLON-5948. the handler is
::    slot-preserving: it reorders only the pins the payload names (deduped, and
::    intersected with the currently-pinned set), substituting them into the
::    slots they already occupy and leaving every omitted pin fixed in place.
::
/-  u=ui, c=chat, cv=chat-ver, av=activity-ver, t=contacts
/+  cj=chat-json, aj=activity-json, tj=contacts-json-1
/+  *test-agent
/=  groups-ui-agent  /app/groups-ui
|%
++  my-agent  %groups-ui
++  whom-a  `whom:u`[%group ~zod %a]
++  whom-b  `whom:u`[%group ~zod %b]
++  whom-c  `whom:u`[%group ~zod %c]
++  whom-z  `whom:u`[%group ~zod %z]
++  whom-d  `whom:u`[%group ~zod %d]
::
++  do-ui-init
  =/  m  (mare ,(list card:agent:gall))
  ^-  form:m
  (do-init my-agent groups-ui-agent)
::
++  do-pins
  |=  =a-pins:u
  =/  m  (mare ,(list card:agent:gall))
  ^-  form:m
  (do-poke ui-action+!>(`action:u`[%pins a-pins]))
::
++  do-add
  |=  =whom:u
  =/  m  (mare ,(list card:agent:gall))
  ^-  form:m
  (do-pins [%add whom])
::
++  do-set-order
  |=  order=(list whom:u)
  =/  m  (mare ,(list card:agent:gall))
  ^-  form:m
  (do-pins [%set-order order])
::
++  do-del
  |=  =whom:u
  =/  m  (mare ,(list card:agent:gall))
  ^-  form:m
  (do-pins [%del whom])
::
++  get-pins
  =/  m  (mare ,(list whom:u))
  ^-  form:m
  ;<  peek=cage  bind:m  (got-peek /x/pins)
  (pure:m !<((list whom:u) q.peek))
::
++  ex-pins
  |=  expected=(list whom:u)
  =/  m  (mare ,~)
  ^-  form:m
  ;<  pins=(list whom:u)  bind:m  get-pins
  (ex-equal !>(pins) !>(expected))
::
++  seed-abc
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  do-ui-init
  ;<  *  bind:m  (do-add whom-a)
  ;<  *  bind:m  (do-add whom-b)
  ;<  *  bind:m  (do-add whom-c)
  ::  %add appends in poke order, so the baseline is [a b c]
  (ex-pins ~[whom-a whom-b whom-c])
::  +test-set-order-swaps-in-place: a named subset is reordered into its own
::  slots, with the unnamed pin held fixed.
::
++  test-set-order-swaps-in-place
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  seed-abc
  ::  reorder only {a,c}; b is unnamed and stays in slot 1
  ;<  *  bind:m  (do-set-order ~[whom-c whom-a])
  (ex-pins ~[whom-c whom-b whom-a])
::  +test-set-order-full-reverse: naming every pin fully reorders the list.
::
++  test-set-order-full-reverse
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  seed-abc
  ;<  *  bind:m  (do-set-order ~[whom-c whom-b whom-a])
  (ex-pins ~[whom-c whom-b whom-a])
::  +test-set-order-ignores-unknown-and-dups: ids not currently pinned are
::  dropped, repeats collapse to their first occurrence, and the surviving
::  named subset still only reshuffles its own slots.
::
++  test-set-order-ignores-unknown-and-dups
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  seed-abc
  ::  z is unpinned (ignored); the second c is a dup (collapsed); {b,c} swap
  ;<  *  bind:m  (do-set-order ~[whom-c whom-z whom-c whom-b])
  (ex-pins ~[whom-a whom-c whom-b])
::  +test-set-order-empty-is-noop: an empty order names nothing, so the list is
::  left untouched.
::
++  test-set-order-empty-is-noop
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  seed-abc
  ;<  *  bind:m  (do-set-order ~)
  (ex-pins ~[whom-a whom-b whom-c])
::  +test-set-order-then-add-appends: a new pin still appends at the tail after a
::  reorder (the %add tail-append path is unaffected by %set-order).
::
++  test-set-order-then-add-appends
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  seed-abc
  ;<  *  bind:m  (do-set-order ~[whom-c whom-a])
  ;<  *  bind:m  (ex-pins ~[whom-c whom-b whom-a])
  ;<  *  bind:m  (do-add whom-d)
  (ex-pins ~[whom-c whom-b whom-a whom-d])
::  +test-set-order-then-del-removes: %del still removes the named pin after a
::  reorder, leaving the rest in their reordered positions.
::
++  test-set-order-then-del-removes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  seed-abc
  ;<  *  bind:m  (do-set-order ~[whom-c whom-a])
  ;<  *  bind:m  (ex-pins ~[whom-c whom-b whom-a])
  ;<  *  bind:m  (do-del whom-b)
  (ex-pins ~[whom-c whom-a])
::  The normal get-peek does not install the scry gate. Run the peek
::  under do and carry its result out as a fact for ex-cards.
::
++  ex-initial-dm
  |=  [=path expected=json]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m
    %-  do
    |=  s=state
    =/  result  (need (need (~(on-peek agent.s bowl.s) path)))
    [~[[%give %fact ~ result]] agent.s]
  (ex-cards caz ~[(ex-fact ~ %json !>(expected))])
::
++  sample-page
  ^-  paged-writs:v7:cv
  =/  msg=writ:v7:cv  *writ:v7:cv
  =.  msg  msg(id.- [~nec ~2026.1.1], time.- ~2026.1.1, seq.- 1, author.+ ~nec)
  [(put:on:writs:v7:cv *writs:v7:cv ~2026.1.1 &+msg) ~ ~ 1 1]
::
++  profile
  ^-  contact:t
  (~(put by *contact:t) %avatar [%look `@ta`'https://example.org/image.png'])
::
++  summary
  ^-  activity:v10:av
  (~(put by *activity:v10:av) [%dm %ship ~nec] *activity-summary:v10:av)
::
++  dm-scries
  |=  =path
  ^-  (unit vase)
  ?+    path  ~
      [%gu @ %chat @ %v1 %accepted-dm @ ~]
    `!>(?=(?(%~.~nec %~.~bud) i.t.t.t.t.t.t.path))
  ::
    [%gx @ %chat @ %blocked %noun ~]  `!>((sy ~[~bud]))
  ::
      [%gx @ %chat @ %v4 %dm %~.~nec %writs %newest %'24' %light %noun ~]
    `!>(sample-page)
  ::
      [%gx @ %chat @ %hidden-messages %noun ~]
    `!>((sy `(list id:c)`~[[~nec ~2026.1.1] [~bud ~2026.1.2]]))
  ::
      [%gx @ %activity @ %v6 %activity %full %noun ~]
    `!>((~(put by summary) [%dm %ship ~bud] *activity-summary:v10:av))
  ::
      [%gu @ %contacts @ %v1 %book %~.~nec ~]
    `!>(&)
  ::
      [%gx @ %contacts @ %v1 %book %~.~nec %noun ~]
    `!>(`page:t`[~ profile])
  ==
::
++  seed-dm
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  do-ui-init
  (set-scry-gate dm-scries)
::
++  test-initial-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  seed-dm
  =/  dir  (~(put by *directory:t) ~nec [& ~ profile])
  %+  ex-initial-dm  /x/v1/initial-dm/~nec
  %-  pairs:enjs:format
  :~  peer/s/(scot %p ~nec)
      page/(paged-writs:v7:enjs:cj sample-page)
      hidden-messages/(hidden-messages:enjs:cj (sy `(list id:c)`~[[~nec ~2026.1.1]]))
      activity/(activity:v10:enjs:aj summary |)
      directory/(directory:enjs:tj dir)
  ==
::
++  test-initial-dm-restricted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  seed-dm
  ;<  ~  bind:m  (ex-initial-dm /x/v1/initial-dm/~bud ~)
  ;<  ~  bind:m  (ex-initial-dm /x/v1/initial-dm/~wes ~)
  ;<  bad=*  bind:m  (get-peek /x/v1/initial-dm/invalid)
  ;<  ~  bind:m  (ex-equal !>(bad) !>(`*`[~ ~]))
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~nec)))
  ;<  remote=*  bind:m  (get-peek /x/v1/initial-dm/~nec)
  (ex-equal !>(remote) !>(`*`[~ ~]))
--
