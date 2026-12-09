/-  st=stretches, av=activity-ver, gv=groups-ver, cv=channels-ver
/+  *test-agent
/=  agent  /app/stretches
|%
++  dap   %stretches
::  +t0: the time +do-init runs at, since it starts from a fresh bowl
::
++  t0    ~2000.1.1
++  far   ~2100.1.1
++  flag  `flag:gv`[~zod %kitchen]
++  chat  `nest:cv`[%chat ~zod %contractors]
++  idea  `nest:cv`[%heap ~zod %ideas]
::
++  key
  |=  [who=ship at=@da]
  ^-  message-key:av
  [[who at] at]
::
++  post
  |=  [where=nest:cv who=ship at=@da mention=?]
  ^-  event:v10:av
  [[%post (key who at) where flag ~ mention] | |]
::
++  reply
  |=  [where=nest:cv parent=@da who=ship at=@da]
  ^-  event:v10:av
  [[%reply (key who at) (key ~bus parent) where flag ~ |] | |]
::
::  +stream-of: what %activity's /v6/all scry returns for .events
::
++  stream-of
  |=  events=(list [@da event:v10:av])
  ^-  stream:v10:av
  (gas:on-stream:v10:av *stream:v10:av events)
::
::  +activity-scries: %activity is running and holds .events, read in
::  pages of at most .count before .before, as its /v6/all scry does
::
++  activity-scries
  |=  events=(list [@da event:v10:av])
  |=  pax=path
  ^-  (unit vase)
  ?:  ?=([%gu @ %activity @ %$ ~] pax)  `!>(&)
  ?.  ?=([%gx @ %activity @ %v6 %all @ @ %activity-stream-2 ~] pax)  ~
  =/  count  (slav %ud i.t.t.t.t.t.t.pax)
  =/  before  (slav %da i.t.t.t.t.t.t.t.pax)
  =/  older  (skim events |=([at=@da *] (lth at before)))
  =/  page  (flop (scag count (flop older)))
  `!>((stream-of page))
::
++  setup
  |=  events=(list [@da event:v10:av])
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-scry-gate (activity-scries events))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  *  bind:m  (do-init dap agent)
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(wex (~(put by wex.b) [/activity ~zod %activity] [& /v6]))
  (pure:m ~)
::
++  backfill
  (do-arvo /backfill [%behn %wake ~])
::
::  +fact: an %activity update reaching us, held until +flush
::
++  fact
  |=  [at=@da =event:v10:av]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at)))
  %+  do-agent  /activity
  :-  [~zod %activity]
  :+  %fact  %activity-update-6
  !>(`update:v10:av`[%add [%channel chat flag] at event])
::
++  flush
  (do-arvo /flush [%behn %wake ~])
::
::  +live: a fact, then the next arvo event handling it
::
++  live
  |=  [at=@da =event:v10:av]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  *  bind:m  (fact at event)
  flush
::
++  feed
  =/  m  (mare ,(list [@da item:v1:st]))
  ^-  form:m
  ;<  =cage  bind:m
    (got-peek /x/v1/feed/~zod/kitchen/100/(scot %da far))
  (pure:m !<((list [@da item:v1:st]) q.cage))
::
++  open
  =/  m  (mare ,(list [@da item:v1:st]))
  ^-  form:m
  ;<  =cage  bind:m  (got-peek /x/v1/open/~zod/kitchen)
  (pure:m !<((list [@da item:v1:st]) q.cage))
::
::  +shape: each item as its kind, post count and when it was filed
::
++  shape
  |=  items=(list [@da item:v1:st])
  ^-  (list [@da ?(%mention %stretch) @ud])
  %+  turn  items
  |=  [at=@da =item:v1:st]
  ?-  -.item
    %mention  [at %mention 1]
    %stretch  [at %stretch count.stretch.item]
  ==
::
++  test-init-watches-and-backfills
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-scry-gate (activity-scries ~))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  caz=(list card)  bind:m  (do-init dap agent)
  %+  ex-cards  caz
  :~  (ex-task /activity [~zod %activity] %watch /v6)
      (ex-arvo /backfill [%b %wait t0])
  ==
::
++  test-posts-a-minute-apart-share-a-stretch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~)
  ;<  *  bind:m  (live (add t0 ~m1) (post chat ~ten (add t0 ~m1) |))
  ;<  *  bind:m  (live (add t0 ~m2) (post chat ~bus (add t0 ~m2) |))
  ;<  items=(list [@da item:v1:st])  bind:m  open
  ;<  ~  bind:m
    (ex-equal !>((shape items)) !>(~[[(add t0 ~m17) %stretch 2]]))
  ?>  ?=([[@ %stretch *] ~] items)
  (ex-equal !>(authors.stretch.+.i.items) !>(~[~bus ~ten]))
::
++  test-a-quiet-gap-files-the-stretch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~)
  ;<  *  bind:m  (live (add t0 ~m1) (post chat ~ten (add t0 ~m1) |))
  ;<  *  bind:m  (live (add t0 ~m20) (post chat ~ten (add t0 ~m20) |))
  ;<  filed=(list [@da item:v1:st])  bind:m  feed
  ;<  ~  bind:m
    (ex-equal !>((shape filed)) !>(~[[(add t0 ~m16) %stretch 1]]))
  ;<  live=(list [@da item:v1:st])  bind:m  open
  (ex-equal !>((shape live)) !>(~[[(add t0 ~m35) %stretch 1]]))
::
++  test-a-thread-is-its-own-stream
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~)
  ;<  *  bind:m  (live (add t0 ~m1) (post chat ~ten (add t0 ~m1) |))
  ;<  *  bind:m  (live (add t0 ~m2) (reply chat t0 ~ten (add t0 ~m2)))
  ;<  items=(list [@da item:v1:st])  bind:m  open
  (ex-equal !>((lent items)) !>(2))
::
++  test-a-mention-is-its-own-item
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~)
  ;<  *  bind:m  (live (add t0 ~m1) (post chat ~ten (add t0 ~m1) |))
  ;<  *  bind:m  (live (add t0 ~m2) (post chat ~bus (add t0 ~m2) &))
  ;<  filed=(list [@da item:v1:st])  bind:m  feed
  ;<  ~  bind:m
    (ex-equal !>((shape filed)) !>(~[[(add t0 ~m2) %mention 1]]))
  ;<  live=(list [@da item:v1:st])  bind:m  open
  (ex-equal !>((shape live)) !>(~[[(add t0 ~m16) %stretch 1]]))
::
++  test-the-timer-closes-due-stretches-and-rearms
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~)
  ;<  caz=(list card)  bind:m
    (live (add t0 ~m1) (post chat ~ten (add t0 ~m1) |))
  ;<  ~  bind:m
    (ex-cards ~[(rear caz)] ~[(ex-arvo /close [%b %wait (add t0 ~m16)])])
  ;<  *  bind:m  (live (add t0 ~m5) (post idea ~ten (add t0 ~m5) |))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0 ~m16))))
  ;<  caz=(list card)  bind:m  (do-arvo /close [%behn %wake ~])
  ;<  ~  bind:m
    (ex-cards ~[(rear caz)] ~[(ex-arvo /close [%b %wait (add t0 ~m20)])])
  ;<  filed=(list [@da item:v1:st])  bind:m  feed
  (ex-equal !>((shape filed)) !>(~[[(add t0 ~m16) %stretch 1]]))
::
::  events added in one arvo event can reach us newest first
::
++  test-newest-first-facts-group-the-same
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~)
  ;<  caz=(list card)  bind:m  (fact (add t0 ~h1) (post chat ~ten (add t0 ~m42) |))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-arvo /flush [%b %wait (add t0 ~h1)])])
  ;<  *  bind:m  (fact (add t0 ~h1) (post chat ~bus (add t0 ~m41) |))
  ;<  *  bind:m  (fact (add t0 ~h1) (post chat ~ten (add t0 ~m40) |))
  ;<  *  bind:m  (fact (add t0 ~h1) (post chat ~bus (add t0 ~m2) |))
  ;<  *  bind:m  (fact (add t0 ~h1) (post chat ~ten (add t0 ~m1) |))
  ;<  *  bind:m  flush
  ;<  filed=(list [@da item:v1:st])  bind:m  feed
  ;<  ~  bind:m
    (ex-equal !>((shape filed)) !>(~[[(add t0 ~m17) %stretch 2]]))
  ;<  live=(list [@da item:v1:st])  bind:m  open
  (ex-equal !>((shape live)) !>(~[[(add t0 ~m57) %stretch 3]]))
::
::  a late wake files a stretch under when it closed, not when we woke
::
++  test-a-late-wake-keeps-the-close-time
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup ~)
  ;<  *  bind:m  (live (add t0 ~m1) (post chat ~ten (add t0 ~m1) |))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0 ~h3))))
  ;<  *  bind:m  (do-arvo /close [%behn %wake ~])
  ;<  filed=(list [@da item:v1:st])  bind:m  feed
  (ex-equal !>((shape filed)) !>(~[[(add t0 ~m16) %stretch 1]]))
::
::  history before install is grouped, and a stretch still running at
::  install joins the live one
::
++  test-backfill-groups-history-and-joins-live
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  history
    :~  [(sub t0 ~h2) (post chat ~ten (sub t0 ~h2) |)]
        [(sub t0 ~m119) (post chat ~bus (sub t0 ~m119) |)]
        [(sub t0 ~m5) (post chat ~ten (sub t0 ~m5) |)]
        [(sub t0 ~m3) (post chat ~bus (sub t0 ~m3) &)]
    ==
  ;<  ~  bind:m  (setup history)
  ;<  *  bind:m  (live (add t0 ~m1) (post chat ~nec (add t0 ~m1) |))
  ;<  caz=(list card)  bind:m  backfill
  ;<  ~  bind:m
    %+  ex-cards
      (skim caz |=(=card ?=([%give %fact [[%v1 ~] ~] *] card)))
    ~[(ex-fact ~[/v1] %stretches-update-1 !>(`update:v1:st`[%ready ~]))]
  ;<  filed=(list [@da item:v1:st])  bind:m  feed
  ;<  ~  bind:m
    %+  ex-equal  !>((shape filed))
    !>(~[[(sub t0 ~m3) %mention 1] [(sub t0 ~m104) %stretch 2]])
  ;<  live=(list [@da item:v1:st])  bind:m  open
  ;<  ~  bind:m
    (ex-equal !>((shape live)) !>(~[[(add t0 ~m16) %stretch 2]]))
  ?>  ?=([[@ %stretch *] ~] live)
  (ex-equal !>(start.stretch.+.i.live) !>((sub t0 ~m5)))
::
::  read newest first, an older post by someone already counted leaves
::  the authors in the order of their latest posts
::
++  test-backfill-keeps-authors-newest-first
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  history
    :~  [(sub t0 ~m50) (post chat ~ten (sub t0 ~m50) |)]
        [(sub t0 ~m49) (post chat ~bus (sub t0 ~m49) |)]
        [(sub t0 ~m48) (post chat ~ten (sub t0 ~m48) |)]
    ==
  ;<  ~  bind:m  (setup history)
  ;<  *  bind:m  backfill
  ;<  filed=(list [@da item:v1:st])  bind:m  feed
  ?>  ?=([[@ %stretch *] ~] filed)
  (ex-equal !>(authors.stretch.+.i.filed) !>(~[~ten ~bus]))
::
::  after a kick we watch again and handle what we missed, once
::
++  test-catch-up-after-a-kick
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  missed
    :~  [(add t0 ~m1) (post chat ~ten (add t0 ~m1) |)]
        [(add t0 ~m2) (post chat ~bus (add t0 ~m2) |)]
    ==
  ;<  ~  bind:m  (setup missed)
  ;<  *  bind:m  (live (add t0 ~m1) (post chat ~ten (add t0 ~m1) |))
  ;<  caz=(list card)  bind:m
    (do-agent /activity [~zod %activity] [%kick ~])
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-arvo /resubscribe [%b %wait (add t0 ~m1.s30)])])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0 ~m3))))
  ;<  *  bind:m  (do-arvo /resubscribe [%behn %wake ~])
  ;<  live=(list [@da item:v1:st])  bind:m  open
  (ex-equal !>((shape live)) !>(~[[(add t0 ~m17) %stretch 2]]))
--
