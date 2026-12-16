::  stretches: a group's activity, grouped into bursts of talk
::
::    listens to %activity for posts and replies in our groups, and
::    groups each channel's or thread's posts into stretches. a stretch
::    closes once +quiet passes without a post in its stream; closed
::    stretches, and posts that mention us, are kept per group for good.
::    see docs/backend/desk/app/stretches.md.
::
/-  st=stretches, av=activity-ver, gv=groups-ver, s=story
/+  default-agent, dbug, verb, logs, mp=mop-extensions
|%
+$  card  card:agent:gall
+$  stream   stream:v1:st
+$  stretch  stretch:v1:st
+$  item     item:v1:st
+$  items    items:v1:st
++  on-items  on-items:v1:st
++  ex-items  ((mp @da item) lte)
::  +quiet: how long a stream is silent before its stretch closes
::
++  quiet  ~m15
::  +batch: how many %activity events one backfill step reads
::
++  batch  500
::  +retry: how long to wait before watching %activity again
::
++  retry  ~s30
::  $post: what a stretch needs from an %activity event
::
+$  post
  $:  key=message-key:av
      =stream
      group=flag:gv
      content=story:s
      mention=?
  ==
::  $state-0: open stretches, each group's feed, and backfill progress
::
::    .seen is the newest %activity event handled: after a resubscribe
::    we read only the events added since. posts in .pending wait for
::    the next arvo event, to be grouped in the order they were sent. while .filling,
::    the backfill reads events before .before, newest first, keeping
::    the stretch at each stream's oldest edge in .reverse, and each
::    stream's newest stretch in .heads until it can be settled against
::    the live one.
::
+$  state-0
  $:  %0
      open=(map stream stretch)
      feeds=(map flag:gv items)
      seen=@da
      next=(unit @da)
      filling=?
      before=@da
      reverse=(map stream stretch)
      heads=(map stream stretch)
      pending=(list post)
  ==
+$  versioned-state  $%(state-0)
--
=|  state-0
=*  state  -
%-  agent:dbug
%^  verb  |  %warn
^-  agent:gall
=<
  |_  =bowl:gall
  +*  this  .
      def   ~(. (default-agent this |) bowl)
      cor   ~(. +> [bowl ~])
  ++  on-init
    ^-  (quip card _this)
    =^  cards  state  abet:init:cor
    [cards this]
  ++  on-save  !>(state)
  ++  on-load
    |=  =vase
    ^-  (quip card _this)
    =^  cards  state  abet:(load:cor vase)
    [cards this]
  ++  on-poke  on-poke:def
  ++  on-watch
    |=  =path
    ^-  (quip card _this)
    =^  cards  state  abet:(watch:cor path)
    [cards this]
  ++  on-peek
    |=  =path
    ^-  (unit (unit cage))
    (peek:cor path)
  ++  on-agent
    |=  [=wire =sign:agent:gall]
    ^-  (quip card _this)
    =^  cards  state  abet:(agent:cor wire sign)
    [cards this]
  ++  on-arvo
    |=  [=wire sign=sign-arvo]
    ^-  (quip card _this)
    =^  cards  state  abet:(arvo:cor wire sign)
    [cards this]
  ++  on-leave  |=(path `this)
  ++  on-fail
    |=  [=term =tang]
    ^-  (quip card _this)
    :_  this
    [(~(on-fail logs bowl /logs) term tang)]~
  --
|_  [=bowl:gall cards=(list card)]
+*  log  ~(. logs [bowl /logs])
++  cor   .
++  abet  [(flop cards) state]
++  emit  |=(=card cor(cards [card cards]))
++  give  |=(=gift:agent:gall (emit %give gift))
::
::  +init: watch %activity for new events, and backfill from what it
::  already holds
::
++  init
  ^+  cor
  =.  seen  now.bowl
  =.  filling  &
  =.  before  now.bowl
  =.  cor  (emit watch-activity)
  (emit %pass /backfill %arvo %b %wait now.bowl)
::
++  load
  |=  =vase
  ^+  cor
  =/  old  !<(versioned-state vase)
  ?>  ?=(%0 -.old)
  =.  state  old
  cor
::
++  watch
  |=  =(pole knot)
  ^+  cor
  ?>  =(our src):bowl
  ?+  pole  ~|(bad-watch-path+pole !!)
    [%v1 ~]  cor
  ==
::
++  peek
  |=  =(pole knot)
  ^-  (unit (unit cage))
  ?+    pole  [~ ~]
  ::  the newest .count items filed before .before, newest first
  ::
      [%x %v1 %feed host=@ name=@ count=@ before=@ ~]
    =/  feed  (~(gut by feeds) [(slav %p host.pole) name.pole] *items)
    =/  page=filed:v1:st
      (flop (bat:ex-items feed `(slav %da before.pole) (slav %ud count.pole)))
    ``stretches-items-1+!>(page)
  ::  the items filed from .from to .to, oldest first
  ::
      [%x %v1 %range host=@ name=@ from=@ to=@ ~]
    =/  feed  (~(gut by feeds) [(slav %p host.pole) name.pole] *items)
    =/  from  (slav %da from.pole)
    =/  to  (slav %da to.pole)
    =/  span=filed:v1:st
      (tap:on-items (lot:on-items feed `(sub from 1) `+(to)))
    ``stretches-items-1+!>(span)
  ::  the group's open stretches, each at when it will close
  ::
      [%x %v1 %open host=@ name=@ ~]
    =/  =flag:gv  [(slav %p host.pole) name.pole]
    =/  live=filed:v1:st
      %+  murn  ~(val by open)
      |=  =stretch
      ?.  =(flag group.stretch)  ~
      `[(add end.stretch quiet) [%stretch stretch]]
    ``stretches-items-1+!>(live)
  ==
::
++  agent
  |=  [=wire =sign:agent:gall]
  ^+  cor
  ?+    wire  cor
      [%activity ~]
    ?-    -.sign
        %poke-ack  cor
    ::
        %watch-ack
      ?~  p.sign  cor
      =.  cor
        (emit (fail:log %error ~['activity watch nacked'] u.p.sign ~))
      (emit resubscribe)
    ::
        %kick
      (emit resubscribe)
    ::
        %fact
      ?.  ?=(%activity-update-6 p.cage.sign)  cor
      =+  !<(=update:v10:av q.cage.sign)
      ?.  ?=(%add -.update)  cor
      (defer time.update event.update)
    ==
  ==
::
++  arvo
  |=  [=wire sign=sign-arvo]
  ^+  cor
  ?.  ?=([%behn %wake *] sign)  cor
  ?+  wire  cor
    [%close ~]        close-due
    [%flush ~]        flush
    [%backfill ~]     backfill
    [%resubscribe ~]  catch-up:(emit watch-activity)
  ==
::
++  watch-activity
  ^-  card
  [%pass /activity %agent [our.bowl %activity] %watch /v6]
::
++  resubscribe
  ^-  card
  [%pass /resubscribe %arvo %b %wait (add now.bowl retry)]
::
++  give-update
  |=  =update:v1:st
  ^+  cor
  (give %fact ~[/v1] stretches-update-1+!>(update))
::
++  activity-running
  .^(? %gu /(scot %p our.bowl)/activity/(scot %da now.bowl)/$)
::
::  +activity-before: up to +batch %activity events before .when
::
++  activity-before
  |=  when=@da
  ^-  stream:v10:av
  =/  base  /(scot %p our.bowl)/activity/(scot %da now.bowl)
  =/  rest  /v6/all/(scot %ud batch)/(scot %da when)/activity-stream-2
  .^(stream:v10:av %gx (weld base rest))
::
::  +post-of: the post an %activity event is about, if it is one
::
++  post-of
  |=  =event:v10:av
  ^-  (unit post)
  =/  inc  -.event
  ?+  -.inc  ~
      %post
    `[key.inc [channel.inc ~] group.inc content.inc mention.inc]
  ::
      %reply
    `[key.inc [channel.inc `parent.inc] group.inc content.inc mention.inc]
  ==
::
::  +defer: a live %activity event, held until the next arvo event
::
::    events added in one arvo event can reach us newest first, so we
::    group them together once they have all arrived.
::
++  defer
  |=  [=time =event:v10:av]
  ^+  cor
  =.  seen  (max seen time)
  =/  pos  (post-of event)
  ?~  pos  cor
  =?  cor  =(~ pending)  (emit %pass /flush %arvo %b %wait now.bowl)
  =.  pending  [u.pos pending]
  cor
::
++  flush
  ^+  cor
  =/  posts
    (sort pending |=([a=post b=post] (lth time.key.a time.key.b)))
  =.  pending  ~
  =.  cor
    %+  roll  posts
    |=  [=post core=_cor]
    (add-post:core post)
  rearm
::
::  +on-event: an %activity event read after a resubscribe
::
++  on-event
  |=  [=time =event:v10:av]
  ^+  cor
  =.  seen  (max seen time)
  =/  pos  (post-of event)
  ?~  pos  cor
  =.  cor  (add-post u.pos)
  rearm
::
++  add-post
  |=  =post
  ^+  cor
  ?:  mention.post
    (file-and-tell group.post time.key.post (mention-item post))
  =/  cur  (~(get by open) stream.post)
  ?:  &(?=(^ cur) (near u.cur time.key.post))
    =/  grown  (extend u.cur post)
    =.  open  (~(put by open) stream.post grown)
    (give-update [%open (add end.grown quiet) grown])
  ::  a post that arrived late, well before the open stretch, closed
  ::  long ago on its own
  ::
  ?:  &(?=(^ cur) (lth time.key.post start.u.cur))
    (file-and-tell group.post (add time.key.post quiet) [%stretch (begin post)])
  =?  cor  ?=(^ cur)  (close stream.post)
  =/  fresh  (begin post)
  =.  open  (~(put by open) stream.post fresh)
  (give-update [%open (add end.fresh quiet) fresh])
::
::  +close: file a stream's open stretch
::
++  close
  |=  =stream
  ^+  cor
  =/  cur  (~(get by open) stream)
  ?~  cur  cor
  =.  open  (~(del by open) stream)
  (file-and-tell group.u.cur (add end.u.cur quiet) [%stretch u.cur])
::
++  close-due
  ^+  cor
  =.  next  ~
  =/  due=(list stream)
    %+  murn  ~(tap by open)
    |=  [=stream =stretch]
    ?.  (lte (add end.stretch quiet) now.bowl)  ~
    `stream
  =.  cor
    %+  roll  due
    |=  [=stream core=_cor]
    (close:core stream)
  rearm
::
::  +rearm: set the close timer for the open stretch due soonest
::
++  rearm
  ^+  cor
  =/  due=(unit @da)
    %+  roll  ~(val by open)
    |=  [=stretch soonest=(unit @da)]
    =/  at  (add end.stretch quiet)
    ?~  soonest  `at
    `(min at u.soonest)
  ?~  due  cor
  ?:  &(?=(^ next) (lte u.next u.due))  cor
  =.  next  due
  (emit %pass /close %arvo %b %wait u.due)
::
::  +file: add an item to a group's feed, at .at or just after it
::
++  file
  |=  [=flag:gv at=@da =item]
  ^-  [@da _cor]
  =/  feed  (~(gut by feeds) flag *items)
  =/  key  |-(?.((has:on-items feed at) at $(at +(at))))
  =.  feeds  (~(put by feeds) flag (put:on-items feed key item))
  [key cor]
::
++  file-and-tell
  |=  [=flag:gv at=@da =item]
  ^+  cor
  =^  key  cor  (file flag at item)
  (give-update [%close key item])
::
++  mention-item
  |=  =post
  ^-  item
  [%mention key.post stream.post group.post content.post]
::
++  begin
  |=  =post
  ^-  stretch
  :*  stream.post
      group.post
      key.post
      key.post
      1
      ~[p.id.key.post]
      time.key.post
      time.key.post
      content.post
  ==
::
::  +near: whether .when is within +quiet of a stretch, either side
::
++  near
  |=  [cur=stretch when=@da]
  ^-  ?
  ?:  (gte when end.cur)  (lth (sub when end.cur) quiet)
  ?:  (lte when start.cur)  (lth (sub start.cur when) quiet)
  &
::
::  +extend: add a post to a stretch, whether it is newer or older
::
++  extend
  |=  [cur=stretch =post]
  ^-  stretch
  =/  when  time.key.post
  =/  who  p.id.key.post
  =/  newest  (gte when end.cur)
  =/  others  (skip authors.cur |=(=ship =(who ship)))
  %=  cur
    count    +(count.cur)
    start    (min start.cur when)
    end      (max end.cur when)
    first    ?:((lth when start.cur) key.post first.cur)
    last     ?:(newest key.post last.cur)
    preview  ?:(newest content.post preview.cur)
    authors
      ?:  newest  [who others]
      ?:  (lien authors.cur |=(=ship =(who ship)))  authors.cur
      (snoc authors.cur who)
  ==
::
::  +backfill: group the next +batch older %activity events
::
::    events are read newest first, so each stream's stretch grows at
::    its oldest edge, and is filed once an older post falls outside it.
::
++  backfill
  ^+  cor
  ?.  filling  cor
  ?.  activity-running  finish-backfill
  =/  page=(list [=time =event:v10:av])
    (flop (tap:on-stream:v10:av (activity-before before)))
  =.  cor
    %+  roll  page
    |=  [[=time =event:v10:av] core=_cor]
    =/  pos  (post-of:core event)
    ?~  pos  core
    (back-post:core u.pos)
  ?:  (lth (lent page) batch)  finish-backfill
  =.  before  time:(rear page)
  (emit %pass /backfill %arvo %b %wait now.bowl)
::
++  back-post
  |=  =post
  ^+  cor
  ?:  mention.post
    +:(file group.post time.key.post (mention-item post))
  =/  cur  (~(get by reverse) stream.post)
  ?:  &(?=(^ cur) (near u.cur time.key.post))
    =.  reverse  (~(put by reverse) stream.post (extend u.cur post))
    cor
  =?  cor  ?=(^ cur)  (back-close stream.post u.cur)
  =.  reverse  (~(put by reverse) stream.post (begin post))
  cor
::
::  +back-close: a stream's newest stretch waits in .heads; older ones
::  are filed
::
++  back-close
  |=  [=stream =stretch]
  ^+  cor
  ?.  (~(has by heads) stream)
    =.  heads  (~(put by heads) stream stretch)
    cor
  +:(file group.stretch (add end.stretch quiet) [%stretch stretch])
::
::  +finish-backfill: file the stretches the backfill still holds
::
::    each stream's newest stretch joins the live one if it ended within
::    +quiet of it, stays open if +quiet has not passed, and is filed
::    otherwise.
::
++  finish-backfill
  ^+  cor
  =.  cor
    %+  roll  ~(tap by reverse)
    |=  [[=stream =stretch] core=_cor]
    (back-close:core stream stretch)
  =.  cor
    %+  roll  ~(tap by heads)
    |=  [[=stream =stretch] core=_cor]
    (settle:core stream stretch)
  =.  reverse  ~
  =.  heads  ~
  =.  filling  |
  =.  cor  (give-update [%ready ~])
  rearm
::
++  settle
  |=  [=stream old=stretch]
  ^+  cor
  =/  live  (~(get by open) stream)
  ?:  &(?=(^ live) (near u.live end.old))
    =.  open  (~(put by open) stream (combine old u.live))
    cor
  ?:  &(?=(~ live) (gth (add end.old quiet) now.bowl))
    =.  open  (~(put by open) stream old)
    cor
  +:(file group.old (add end.old quiet) [%stretch old])
::
::  +combine: one stretch from an older and a newer one
::
++  combine
  |=  [old=stretch new=stretch]
  ^-  stretch
  =/  later  authors.new
  %=  new
    first    first.old
    start    (min start.old start.new)
    count    (add count.old count.new)
    authors  (weld later (skip authors.old |=(=ship (lien later |=(w=@p =(w ship))))))
  ==
::
::  +catch-up: after watching %activity again, handle the events added
::  while we were not watching
::
++  catch-up
  ^+  cor
  ?.  activity-running  cor
  =|  missed=(list [=time =event:v10:av])
  =/  when  now.bowl
  |-
  =/  page=(list [=time =event:v10:av])
    (flop (tap:on-stream:v10:av (activity-before when)))
  =/  fresh  (skim page |=([=time *] (gth time seen)))
  =.  missed  (weld missed fresh)
  ?.  ?&  =(batch (lent page))
          =((lent fresh) (lent page))
      ==
    %+  roll  (flop missed)
    |=  [[=time =event:v10:av] core=_cor]
    (on-event:core time event)
  $(when time:(rear page))
--
