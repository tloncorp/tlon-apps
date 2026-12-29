::  channels: diary, heap & chat channels for groups
::
::    this is the client side that pulls data from the channels-server.
::
::  XX  chat thread entries can no longer be edited.  maybe fix before
::      release?
::
::    note: all subscriptions are handled by the subscriber library so
::    we can have resubscribe loop protection.
::
/-  c=channels, cv=channels-ver, g=groups, gv=groups-ver, a=activity, av=activity-ver, story
/-  meta, se=search
/+  sh=search
/+  default-agent, verb, dbug,
    guard,
    neg=negotiate, discipline, logs, venter,
    sparse, kol, imp=import-aid
/+  utils=channel-utils, volume, s=subscriber,
    em=emojimart, ccv=channel-conv
::  performance, keep warm
/+  cj=channel-json, signer=channel-sign
::
%-  %-  discipline
    :+  ::  unchanging marks
        ::
        :~  %channel-heads
            %channel-heads-2
            %channel-heads-3
            %channel-heads-4
            %channel-perm
            %channel-post-2
            %channel-post-3
            %channel-post-4
            %channel-posts-2
            %channel-posts-3
            %channel-replies
            %channel-replies-2
            %channel-replies-3
            %channel-replies-4
            %channel-reply
            %channel-reply-2
            %channel-response
            %channel-response-2
            %channel-response-3
            %channel-response-4
            %channel-said
            %channel-said-1
            %channel-said-2
            %channel-scan
            %channel-scan-2
            %channel-scan-3
            %channel-scam
            %channel-scam-2
            %channel-scam-3
            %channel-simple-post
            %channel-simple-posts
            %channel-simple-replies
            %channel-simple-reply
            %channel-unread-update
            %channel-unreads
            %channels
            %channels-3
            %channels-4
            %hidden-posts
            %hook-channel-preview
            %toggle-post
        ==
      ::  facts
      ::
      :~  [/ %channel-response %toggle-post ~]
          [/unreads %channel-unread-update ~]
        ::
          [/v0 %channel-response %toggle-post ~]
          [/v0/unreads %channel-unread-update ~]
        ::
          [/v1 %channel-response-2 %toggle-post ~]
          [/v1/hooks/preview %hook-channel-preview ~]  ::REVIEW
          [/v1/unreads %channel-unread-update ~]
        ::
          [/v2 %channel-response-3 ~]
          [/v3 %channel-response-4 ~]
          [/v4 %channel-response-5 ~]
        ::
          [/said %channel-said %channel-denied ~]
          [/v0/said %channel-said %channel-denied ~]
          [/v1/said %channel-said %channel-denied ~]
          [/v2/said %channel-said-1 %channel-denied ~]
          [/v3/said %channel-said-1 %channel-denied ~]
          [/v4/said %channel-said-2 %channel-denied ~]
          [/v5/said %channel-said-3 %channel-denied ~]
        ::
          [/http-response/$ ~]
          [/v1/request/$ %channel-venter-response-1 ~]
      ==
    ::  scries
    ::
    :~  [/x/$/$/$/perm %channel-perm]
        [/x/$/$/$/posts %channel-posts]
        [/x/$/$/$/search %channel-scan]
        [/x/$/$/$/search/bounded %channel-scam]
        [/x/$/init %noun]
        [/x/channels %channels]
        [/x/init %noun]
        [/x/v1/search-entry %noun]
        [/x/v1/search-backfill %noun]
        [/x/pins %channel-pins]
        [/x/unreads %channel-unreads]
      ::
        [/x/v0/$/$/$/posts %channel-simple-posts]
        [/x/v0/$/$/$/posts/post %channel-simple-post]
        [/x/v0/$/$/$/posts/post/id/$/replies %channel-simple-replies]
        [/x/v0/$/$/$/posts/post/id/$/replies/reply %channel-simple-reply]
        [/x/v0/channels %channels]
        [/x/v0/hidden-posts %hidden-posts]
        [/x/v0/unreads %channel-unreads]
      ::
        [/x/v1/$/$/$/posts %channel-posts]
        [/x/v1/$/$/$/posts/post %channel-post]
        [/x/v1/$/$/$/posts/post/id/$/replies %channel-replies]
        [/x/v1/$/$/$/posts/post/id/$/replies/reply %channel-reply]
        [/x/v1/channels %channels]
        [/x/v1/hidden-posts %hidden-posts]
        [/x/v1/unreads %channel-unreads]
      ::
        [/x/v2/$/$/$/posts %channel-posts-2]
        [/x/v2/$/$/$/posts/post %channel-post-2]
        [/x/v2/$/$/$/posts/post/id/$/replies %channel-replies-2]
        [/x/v2/$/$/$/posts/post/id/$/replies/reply %channel-reply]
        [/x/v2/channels %channels-2]
        [/x/v2/heads %channel-heads]
      ::
        [/x/v3/$/$/$/posts %channel-posts-3]
        [/x/v3/$/$/$/posts/post %channel-post-3]
        [/x/v3/$/$/$/posts/post/id/$/replies %channel-replies-3]
        [/x/v3/$/$/$/posts/post/id/$/replies/reply %channel-reply-2]
        [/x/v3/channels %channels-3]
        [/x/v3/heads %channel-heads-2]
        [/x/v3/said %noun]
        [/x/v3/v-channels %noun]
      ::
        [/x/v4/channels %channels-4]
        [/x/v4/said %channel-said-2]
        [/x/v4/heads %channel-heads-3]
        [/x/v4/$/$/$/perm %channel-perm]
        [/x/v4/$/$/$/posts %channel-posts-4]
        [/x/v4/$/$/$/posts/post %channel-post-4]
        [/x/v4/$/$/$/posts/post/id/$/replies %channel-replies-4]
        [/x/v4/$/$/$/posts/post/id/$/replies/reply %channel-reply-2]
      ::
        [/x/v5/channels %channels-5]
        [/x/v5/said %channel-said-3]
        [/x/v5/heads %channel-heads-4]
        [/x/v5/$/$/$/posts %channel-posts-5]
        [/x/v5/$/$/$/posts/post %channel-post-5]
        [/x/v5/$/$/$/posts/post/id/$/replies %channel-replies-5]
        [/x/v5/$/$/$/posts/post/id/$/replies/reply %channel-reply-3]
      ::
        [/x/v5/changes %channel-changed-posts]
        [/x/v6/changes %channel-changed-posts-1]
      ::
        [/x/v5/init-posts %channel-changed-posts]
        [/x/v6/init-posts %channel-changed-posts-1]
    ==
::
=/  verbose  |
%-  %-  agent:neg
    :+  notify=&
      [~.channels^%4 ~ ~]
    %-  my
    :~  %groups^[~.groups^%3 ~ ~]
        %channels-server^[~.channels^%4 ~ ~]
    ==
%-  agent:dbug
%^  verb  |  %warn
::
^-  agent:gall
=>
  |%
  +$  card  card:guard
  +$  rail  rail:guard
  +$  venter-body  (body:venter ~)
  +$  current-state
    $:  %20
        =v-channels:v10:cv
        voc=(map [nest:cv plan:cv] (unit said:v10:cv))
        hidden-posts=(set id-post:cv)
        debounce=(jug nest:cv @da)  ::  temporary bandaid
        last-updated=(list [=nest:cv =time])  ::  newest first, one-per-nest
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:v9:cv name=term])
        :: delayed resubscribes
        =^subs:s
        =pimp:imp
        reqs=(state:venter venter-body)
        ::  channels being created for a request, settled by +ca-take-create
        creating=(map nest:cv request-id:venter)
        ::  debounced post requests so duplicate retries share the original outcome
        debounced=(map [nest:cv @da] [orig=request-id:venter dupes=(list request-id:venter)])
    ==
  --
=|  current-state
=*  state  -
=<
  |_  =bowl:gall
  +*  this  .
      def   ~(. (default-agent this %|) bowl)
      log   ~(. logs [bowl /logs])
      cor   ~(. +> [bowl ~])
  ++  on-init
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:init:cor
    [cards this]
  ::
  ++  on-save  !>([state])
  ++  on-load
    |=  =vase
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(load:cor vase)
    [cards this]
  ::
  ++  on-poke
    %-  on-poke:guard
    |=  =rail
    ~|  [%on-poke -.rail]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(poke:cor rail)
    [cards this]
  ::
  ++  on-watch
    |=  =path
    ~|  [%on-watch ?~(path %$ i.path)]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(watch:cor path)
    [cards this]
  ::
  ++  on-peek    peek:cor
  ++  on-leave   on-leave:def
  ++  on-fail
    |=  [=term =tang]
    %-  step:un:guard
    ^-  (quip card _this)
    :_  this
    [(unsafe:guard (~(on-fail logs bowl /logs) term tang))]~
  ::
  ++  on-agent
    %-  on-agent:guard
    |=  [=wire =sign:guard]
    ~|  [%on-agent ?~(wire %$ i.wire) -.sign src.bowl]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(agent:cor wire sign)
    [cards this]
  ::
  ++  on-arvo
    |=  [=wire sign=sign-arvo]
    ~|  [%on-arvo ?~(wire %$ i.wire)]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(arvo:cor wire sign)
    [cards this]
  --
|_  [=bowl:gall cards=(list card)]
+*  ol    (kol gte)
++  abet  [(flop cards) state]
++  cor   .
++  plog  ~(. logs [bowl /logs])
++  tell-plog  (cork tell:plog unsafe:guard)
++  emit  |=(=card cor(cards [card cards]))
++  emil  |=(caz=(list card) cor(cards (welp (flop caz) cards)))
++  give  |=(=gift:guard (emit %give gift))
::  +search-running: is the local index agent installed?
::
++  search-running  .^(? %gu (scry-path %search /$))
::  +submit-search: hand %search a reference to what changed
::
::    the poke names the change and stops there; %search tokenizes and
::    indexes it in a later event, so a post never pays for indexing.
::
::    %search-action-1 isn't in /lib/rail's mark table, so the poke rides
::    out as an unsafe cage; it arrives at %search as an ordinary poke.
::
++  submit-search
  |=  =action:v1:se
  ^+  cor
  ?.  search-running  cor
  (emit (unsafe:guard (submit:sh our.bowl action)))
::  +search-rebuild: resubmit every post and reply we hold
::
++  search-rebuild
  ^+  cor
  ?.  search-running  cor
  =/  nests=(list nest:c)  ~(tap in ~(key by v-channels))
  |-  ^+  cor
  ?~  nests  cor
  =.  cor  ca-abet:ca-index-all:(ca-abed:ca-core i.nests)
  $(nests t.nests)
::
++  server  (cat 3 dap.bowl '-server')
++  log
  |=  msg=(trap tape)
  ~>  %spin.['log']
  ?.  verbose  same
  (slog leaf+"%{(trip dap.bowl)} {(msg)}" ~)
::
::  does not overwite if wire and dock exist.  maybe it should
::  leave/rewatch if the path differs?
::
++  safe-watch
  |=  [=wire =dock =path]
  ~>  %spin.['safe-watch']
  |=  delay=?
  ^+  cor
  ?:  (~(has by wex.bowl) wire dock)  cor
  =^  caz=(list card:agent:gall)  subs
    (~(subscribe s [subs bowl]) wire dock path delay)
  (emil (turn caz unsafe:guard))
::
++  load
  |^  |=  =vase
  ^+  cor
  =+  !<(old=versioned-state vase)
  =?  old  ?=(%0 -.old)  (state-0-to-1 old)
  =?  old  ?=(%1 -.old)  (state-1-to-2 old)
  =?  old  ?=(%2 -.old)  (state-2-to-3 old)
  =?  old  ?=(%3 -.old)  (state-3-to-4 old)
  =?  old  ?=(%4 -.old)  (state-4-to-5 old)
  =?  old  ?=(%5 -.old)  (state-5-to-6 old)
  =?  old  ?=(%6 -.old)  (state-6-to-7 old)
  =?  old  ?=(%7 -.old)  (state-7-to-8 old)
  =?  old  ?=(%8 -.old)  (state-8-to-9 old)
  =?  old  ?=(%9 -.old)  (state-9-to-10 old)
  =?  old  ?=(%10 -.old)  (state-10-to-11 old)
  =?  old  ?=(%11 -.old)  (state-11-to-12 old)
  =^  caz-12=(list card)  old
    ?.  ?=(%12 -.old)  [~ old]
    :_  (state-12-to-13 old)
    ::NOTE  we used to do this during 9-to-10, and later during 11-to-12,
    ::      but we still had bad data, so now we do it again for those who had
    ::      already done it, and kick it off fresh for those coming from older
    ::      versions. see also the similar note below.
    %-  zing
    %+  turn  ~(tap in ~(key by v-channels.old))
    |=  =nest:c
    ^-  (list card)
    =/  =wire
      /[kind.nest]/(scot %p ship.nest)/[name.nest]
    =/  duration  (~(rad og (sham our.bowl nest)) ~m15)
    =/  note=note-arvo
      ::  slightly staggered to spread load. might not be strictly necessary
      ::  for this, but good practice.
      ::
      [%b %wait (add now.bowl duration)]
    ::NOTE  we used to do the /numbers ones during 8-to-9 migration,
    ::      but the logic for handling those timer events was flawed initially,
    ::      so we re-set those timers here to retry. if this results in
    ::      duplicate timers, so be it. doing the work twice is wasteful but
    ::      harmless.
    :~  [%pass [%numbers wire] %arvo note]
        [%pass [%tombstones wire] %arvo note]
        (tell-plog %dbug ~[>[wire `@dr`duration %fires-at `@da`(add now.bowl duration)]<] ~)
    ==
  =.  cor  (emil caz-12)
  =?  old  ?=(%13 -.old)  (state-13-to-14 old)
  =?  old  ?=(%14 -.old)  (state-14-to-15 old)
  =?  old  ?=(%15 -.old)  (state-15-to-16 old)
  =?  old  ?=(%16 -.old)  (state-16-to-17 old)
  =?  old  ?=(%17 -.old)  (state-17-to-18 old)
  ::  18-to-19: no data change. the version bump makes the one-time notes-desk
  ::  reconcile (suspend a standalone %notes desk, rein our %notes agent on)
  ::  fire exactly once per existing ship, on the upgrade to this version.
  ::  fresh installs get it from +init instead.
  ::
  =^  caz-19=(list card)  old
    ?.  ?=(%18 -.old)  [~ old]
    [reconcile-notes-cards (state-18-to-19 old)]
  =.  cor  (emil caz-19)
  =?  old  ?=(%19 -.old)  (state-19-to-20 old)
  ?>  ?=(%20 -.old)
  ::  periodically clear .debounce/.debounced to avoid space leak
  ::
  =.  state  old(debounce ~, debounced ~)
  inflate-io
  ::
  +$  versioned-state
    $%  state-20
        state-19
        state-18
        state-17
        state-16
        state-15
        state-14
        state-13
        state-12
        state-11
        state-10
        state-9
        state-8
        state-7
        state-6
        state-5
        state-4
        state-3
        state-2
        state-1
        state-0
    ==
  +$  state-20  current-state
  +$  state-19
    $:  %19
        =v-channels:v10:cv
        voc=(map [nest:cv plan:cv] (unit said:v10:cv))
        hidden-posts=(set id-post:cv)
        debounce=(jug nest:cv @da)
        last-updated=(list [=nest:cv =time])
        pending-ref-edits=(jug ship [=kind:v9:cv name=term])
        =^subs:s
        =pimp:imp
    ==
  +$  state-18  _%*(. *state-19 - %18)
  +$  state-17  _%*(. *state-18 - %17)
  +$  state-16
    $:  %16
        =v-channels:v9:cv
        voc=(map [nest:v9:cv plan:v9:cv] (unit said:v9:cv))
        hidden-posts=(set id-post:v9:cv)
        debounce=(jug nest:v9:cv @da)
        last-updated=(list [=nest:v9:cv =time])
        pending-ref-edits=(jug ship [=kind:c name=term])
        =^subs:s
        =pimp:imp
    ==
  +$  state-15
    $:  %15
        =v-channels:v9:cv
        voc=(map [nest:v9:cv plan:v9:cv] (unit said:v9:cv))
        hidden-posts=(set id-post:v9:cv)
        debounce=(jug nest:v9:cv @da)
        pending-ref-edits=(jug ship [=kind:v9:cv name=term])
        =^subs:s
        =pimp:imp
    ==
  +$  state-14  _%*(. *state-15 - %14)
  +$  state-13  _%*(. *state-14 - %13)
  +$  state-12  _%*(. *state-13 - %12)
  +$  state-11  _%*(. *state-12 - %11)
  +$  state-10
    $:  %10
        =v-channels:v9:cv
        voc=(map [nest:v9:cv plan:v9:cv] (unit said:v9:cv))
        hidden-posts=(set id-post:v9:cv)
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:v9:cv name=term])
        :: delayed resubscribes
        =^subs:s
        =pimp:imp
    ==
  +$  state-9
    $:  %9  ::NOTE  otherwise identical to state-8
        =v-channels:v8:cv
        voc=(map [nest:c plan:c] (unit said:v8:cv))
        hidden-posts=(set id-post:c)
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:c name=term])
        :: delayed resubscribes
        =^subs:s
        =pimp:imp
    ==
  +$  state-8
    $:  %8
        =v-channels:v8:cv
        voc=(map [nest:c plan:c] (unit said:v8:cv))
        hidden-posts=(set id-post:c)
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:c name=term])
        :: delayed resubscribes
        =^subs:s
        =pimp:imp
    ==
  +$  state-7
    $:  %7
        =v-channels:v7:cv
        voc=(map [nest:c plan:c] (unit said:v7:cv))
        hidden-posts=(set id-post:c)
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:c name=term])
        :: delayed resubscribes
        =^subs:s
        =pimp:imp
    ==
  +$  state-6
    $:  %6
        =v-channels:v6:cv
        voc=(map [nest:c plan:c] (unit said:v7:cv))
        hidden-posts=(set id-post:c)
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:c name=term])
        :: delayed resubscribes
        =^subs:s
        =pimp:imp
    ==
  ::
  ++  state-19-to-20
    |=  s=state-19
    ^-  state-20
    :*  %20
        v-channels.s
        voc.s
        hidden-posts.s
        debounce.s
        last-updated.s
        pending-ref-edits.s
        subs.s
        pimp.s
        *(state:venter venter-body)
        ~
        ~
    ==
  ::
  ++  state-18-to-19
    |=  =state-18
    ^-  state-19
    ::  identical fields; the bump is only a trigger (see +load, +init)
    %=(state-18 - %19)
  ::
  ++  state-17-to-18
    |=  =state-17
    ^-  state-18
    %=  state-17  -  %18
      v-channels  (~(run by v-channels.state-17) channel:recover-emoji:utils)
    ==
  ::
  ++  state-16-to-17
    |=  =state-16
    ~>  %spin.['state-16-to-17']
    ^-  state-17
    %=  state-16
      -  %17
      v-channels  (~(run by v-channels.state-16) v10:v-channel:v9:ccv)
      voc         (~(run by voc.state-16) (curr bind v10:said:v9:ccv))
    ==
  ::
  ++  state-15-to-16
    |=  state-15
    ~>  %spin.['state-15-to-16']
    ^-  state-16
    [%16 v-channels voc hidden-posts debounce last-updated=~ pending-ref-edits subs pimp]
  ::
  ++  state-14-to-15
    |=  s=state-14
    ~>  %spin.['state-14-to-15']
    ^-  state-15
    %=  s  -  %15
      v-channels  (~(run by v-channels.s) channel:drop-bad-links:utils)
      voc         (~(run by voc.s) (curr bind said:drop-bad-links:utils))
    ==
  ::
  ++  state-13-to-14
    |=  s=state-13
    ~>  %spin.['state-13-to-14']
    s(- %14)
  ::
  ++  state-12-to-13
    |=  s=state-12
    ~>  %spin.['state-12-to-13']
    =-  s(- %13, v-channels (~(run by v-channels.s) -))
    |=  v=v-channel:v9:cv
    ^+  v
    v(posts (drop-bad-tombstones:utils posts.v))
  ::
  ++  state-11-to-12
    |=  s=state-11
    ~>  %spin.['state-11-to-12']
    ::NOTE  this used to do the +state-12-to-13 logic,
    ::      but we moved that down the line.
    s(- %12)
  ::
  ++  state-10-to-11
    |=  state-10
    ~>  %spin.['state-10-to-11']
    ^-  state-11
    [%11 v-channels voc hidden-posts debounce=~ pending-ref-edits subs pimp]
  ::
  ++  state-9-to-10
    |=  s=state-9
    ~>  %spin.['state-9-to-10']
    ^-  state-10
    %=  s  -  %10
      v-channels  (v-channels-8-to-9:utils v-channels.s)
    ::
        voc
      %-  ~(run by voc.s)
      |=  s=(unit said:v8:cv)
      ?~(s ~ `(v9:said:v8:ccv u.s))
    ==
  ::
  ++  state-8-to-9
    |=  s=state-8
    ~>  %spin.['state-8-to-9']
    ^-  state-9
    s(- %9)
  ::
  ++  state-7-to-8
    |=  s=state-7
    ~>  %spin.['state-7-to-8']
    ^-  state-8
    %=  s  -  %8
      v-channels  (v-channels-7-to-8:utils v-channels.s)
      voc  (~(run by voc.s) |=(s=(unit said:v7:cv) ?~(s ~ `(v8:said:v7:ccv u.s))))
    ==
  ::
  ++  state-6-to-7
    |=  s=state-6
    ~>  %spin.['state-6-to-7']
    ^-  state-7
    s(- %7, v-channels (v-channels-6-to-7 v-channels.s))
  ++  v-channels-6-to-7
    |=  vc=v-channels:v6:cv
    ~>  %spin.['v-channels-6-to-7']
    ^-  v-channels:v7:cv
    %-  ~(run by vc)
    |=  v=v-channel:v6:cv
    v(pending [pending.v *last-updated:c])
  ::
  +$  state-5
    $:  %5
        =v-channels:v6:cv
        voc=(map [nest:c plan:c] (unit said:v7:cv))
        hidden-posts=(set id-post:c)
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:c name=term])
        :: delayed resubscribes
        =^subs:s
    ==
  ::
  ++  state-5-to-6
    |=  state-5
    ~>  %spin.['state-5-to-6']
    ^-  state-6
    [%6 v-channels voc hidden-posts pending-ref-edits subs *pimp:imp]
  ::
  +$  state-4
    $:  %4
        =v-channels:v6:cv
        voc=(map [nest:c plan:c] (unit said:v7:cv))
        pins=(list nest:c)
        hidden-posts=(set id-post:c)
        pending-ref-edits=(jug ship [=kind:c name=term])
        =^subs:s
    ==
  ::
  ++  state-4-to-5
    |=  state-4
    ~>  %spin.['state-4-to-5']
    ^-  state-5
    [%5 v-channels voc hidden-posts pending-ref-edits subs]
  ::
  +$  state-3
    $:  %3
        v-channels=(map nest:c v-channel-2)
        voc=(map [nest:c plan:c] (unit said:v7:cv))
        pins=(list nest:c)  ::TODO  vestigial, in groups-ui now, remove me
        hidden-posts=(set id-post:c)
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:c name=term])
        :: delayed resubscribes
        =^subs:s
    ==
  ::
  +$  state-2
    $:  %2
        v-channels=(map nest:c v-channel-2)
        voc=(map [nest:c plan:c] (unit said:v7:cv))
        pins=(list nest:c)  ::TODO  vestigial, in groups-ui now, remove me
        hidden-posts=(set id-post:c)
      ::
        ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
        ::
        pending-ref-edits=(jug ship [=kind:c name=term])
    ==
  +$  state-1
    $:  %1
        v-channels=(map nest:c v-channel-1)
        voc=(map [nest:c plan:c] (unit said:v7:cv))
        pins=(list nest:c)
        hidden-posts=(set id-post:c)
    ==
  ++  state-3-to-4
    |=  s=state-3
    ~>  %spin.['state-3-to-4']
    ^-  state-4
    s(- %4, v-channels (~(run by v-channels.s) v-channel-2-to-3))
  ++  state-2-to-3
    |=  s=state-2
    ~>  %spin.['state-2-to-3']
    ^-  state-3
    %=  s  -  %3
        pending-ref-edits  [pending-ref-edits.s *^subs:^s]
    ==
  ++  v-channel-1
    |^  ,[global local]
    +$  global
      $:  posts=v-posts-1
          order=(rev:c order=arranged-posts:c)
          view=(rev:c =view:c)
          sort=(rev:c =sort:c)
          perm=(rev:c =perm:c)
      ==
    +$  window    window:v-channel:c
    +$  future    [=window diffs=(jug id-post:c u-post-1)]
    +$  local     [=net:c log=log-1 =remark:v7:cv =window =future]
    --
  ::
  ++  v-channel-2
    |^  ,[global:v-channel:v7:cv local]
    +$  local
      $:  =net:c
          =log:v7:cv
          =remark:v7:cv
          =window:v-channel:c
          =future:v-channel:v7:cv
      ==
    --
  ::
  +$  log-1           ((mop time u-channel-1) lte)
  ++  log-on-1        ((on time u-channel-1) lte)
  +$  u-channel-1     $%  $<(%post u-channel:v7:cv)
                          [%post id=id-post:c u-post=u-post-1]
                      ==
  +$  u-post-1        $%  $<(?(%set %reply) u-post:v7:cv)
                          [%set post=(unit v-post-1)]
                          [%reply id=id-reply:c u-reply=u-reply-1]
                      ==
  +$  u-reply-1       $%  $<(%set u-reply:v7:cv)
                          [%set reply=(unit v-reply-1)]
                      ==
  +$  v-posts-1       ((mop id-post:c (unit v-post-1)) lte)
  ++  on-v-posts-1    ((on id-post:c (unit v-post-1)) lte)
  +$  v-post-1        [v-seal-1 (rev:c essay:v7:cv)]
  +$  v-seal-1        [id=id-post:c replies=v-replies-1 reacts=v-reacts:v7:cv]
  +$  v-replies-1     ((mop id-reply:c (unit v-reply-1)) lte)
  ++  on-v-replies-1  ((on id-reply:c (unit v-reply-1)) lte)
  +$  v-reply-1       [v-reply-seal:v7:cv memo:v7:cv]
  ++  state-1-to-2
    |=  s=state-1
    ~>  %spin.['state-1-to-2']
    ^-  state-2
    =/  pend=(jug ship [=kind:c name=term])
      %-  ~(gas ju *(jug ship [kind:c term]))
      %+  turn  ~(tap in ~(key by v-channels.s))
      |=(nest:c [ship kind name])
    %=  s
      -  %2
      v-channels    (~(run by v-channels.s) v-channel-1-to-2)
      hidden-posts  [hidden-posts.s pend]
    ==
  ++  v-channel-2-to-3
    |=  v=v-channel-2
    ~>  %spin.['v-channel-2-to-3']
    ^-  v-channel:v6:cv
    v(future [future.v *pending-messages:v7:cv])
  ++  v-channel-1-to-2
    |=  v=v-channel-1
    ~>  %spin.['v-channel-1-to-2']
    ^-  v-channel-2
    %=  v
      posts   (v-posts-1-to-2 posts.v)
      log     (log-1-to-2 log.v)
      future  (future-1-to-2 future.v)
    ==
  ++  log-1-to-2
    |=  l=log-1
    ~>  %spin.['log-1-to-2']
    (run:log-on-1 l u-channel-1-to-2)
  ++  u-channel-1-to-2
    |=  u=u-channel-1
    ~>  %spin.['u-channel-1-to-2']
    ^-  u-channel:v7:cv
    ?.  ?=([%post *] u)  u
    u(u-post (u-post-1-to-2 u-post.u))
  ++  future-1-to-2
    |=  f=future:v-channel-1
    ~>  %spin.['future-1-to-2']
    ^-  future:v-channel:v7:cv
    f(diffs (~(run by diffs.f) |=(s=(set u-post-1) (~(run in s) u-post-1-to-2))))
  ++  u-post-1-to-2
    |=  u=u-post-1
    ~>  %spin.['u-post-1-to-2']
    ^-  u-post:v7:cv
    ?+  u  u
      [%set ~ *]           u(u.post (v-post-1-to-2 u.post.u))
      [%reply * %set ~ *]  u(u.reply.u-reply (v-reply-1-to-2 u.reply.u-reply.u))
    ==
  ++  v-posts-1-to-2
    |=  p=v-posts-1
    ~>  %spin.['v-posts-1-to-2']
    %+  run:on-v-posts-1  p
    |=(p=(unit v-post-1) ?~(p ~ `(v-post-1-to-2 u.p)))
  ++  v-post-1-to-2
    |=(p=v-post-1 p(replies (v-replies-1-to-2 replies.p)))
  ++  v-replies-1-to-2
    |=  r=v-replies-1
    ~>  %spin.['v-replies-1-to-2']
    %+  run:on-v-replies-1  r
    |=(r=(unit v-reply-1) ?~(r ~ `(v-reply-1-to-2 u.r)))
  ++  v-reply-1-to-2
    |=(r=v-reply-1 `v-reply:v7:cv`[-.r 0 +.r])
  ::
  ::  %0 to %1
  ::
  +$  state-0
    $:  %0
        v-channels=(map nest:c v-channel-0)
        voc=(map [nest:c plan:c] (unit said:v7:cv))
        pins=(list nest:c)
        hidden-posts=(set id-post:c)
    ==
  ++  v-channel-0
    |^  ,[global:v-channel-1 local]
    +$  window    window:v-channel:c
    +$  future    [=window diffs=(jug id-post:c u-post-1)]
    +$  local     [=net:c log=log-1 remark=remark-0 =window =future]
    --
  +$  remark-0  [last-read=time watching=_| unread-threads=(set id-post:c)]
  ::
  ++  state-0-to-1
    |=  s=state-0
    ~>  %spin.['state-0-to-1']
    ^-  state-1
    s(- %1, v-channels (~(run by v-channels.s) v-channel-0-to-1))
  ++  v-channel-0-to-1
    |=  v=v-channel-0
    ~>  %spin.['v-channel-0-to-1']
    ^-  v-channel-1
    =/  recency=time
      ?~(tim=(ram:on-v-posts-1 posts.v) *time key.u.tim)
    v(remark [recency remark.v])
  --
::
++  init
  ^+  cor
  ::NOTE  poking diary/heap/chat with %*-migrate is done by channels-server,
  ::      because it is important the server migration happens before those
  ::      happen. that way, local subs get established without issue.
  =.  cor  (emil reconcile-notes-cards)
  inflate-io
::  +reconcile-notes-cards: %notes ships as its own gall agent but is kept OUT
::  of desk.bill, so installing %groups never trips gall's "can't run from two
::  desks" against a user's standalone %notes desk. Instead we suspend that
::  desk (a no-op if it isn't installed) and rein our %notes agent on. Fired
::  once on install (+init) and once on upgrade (state-18-to-19).
::
++  reconcile-notes-cards
  ^-  (list card)
  ::  %agent %poke cards must be wrapped into the guard card type (unsafe:guard);
  ::  step:un:guard unwraps them back to the real mark when they're emitted.
  %+  turn
    ^-  (list card:agent:gall)
    :~  [%pass /kiln/suspend-notes %agent [our.bowl %hood] %poke %kiln-suspend !>(`@tas`%notes)]
        :*  %pass  /kiln/rein-notes  %agent  [our.bowl %hood]  %poke
            %kiln-rein  !>(`[@tas (map @tas ?)]`[%groups (~(put by *(map @tas ?)) %notes &)])
        ==
    ==
  unsafe:guard
::
++  unsubscribe
  |=  [=wire =dock]
  ~>  %spin.['unsubscribe']
  ^+  cor
  =^  caz=(list card:agent:gall)  subs
    (~(unsubscribe s [subs bowl]) wire dock)
  (emil (turn caz unsafe:guard))
++  inflate-io
  ::  leave all subscriptions we don't recognize
  ::
  =.  cor
    %+  roll
      ~(tap by wex.bowl)
    |=  [[[=(pole knot) sub-ship=ship =dude:gall] acked=? =path] core=_cor]
    =.  cor  core
    =/  keep=?
      ?+    pole  |
          [%groups *]
        &(=(%groups dude) =(our.bowl sub-ship) =(/v1/groups path))
      ::
          [%~.~ %venter *]
        &
      ::
          [=kind:c ship=@ name=@ %create ~]
        ?.  =(server dude)  |
        ?.  =((scot %p our.bowl) ship.pole)  |
        ?.  =(our.bowl sub-ship)  |
        ?.  (~(has by creating) kind.pole our.bowl name.pole)  |
        =([kind.pole name.pole %create ~] path)
      ::
          [=kind:c ship=@ name=@ %updates ~]
        ?.  =(server dude)  |
        ?.  =((scot %p sub-ship) ship.pole)  |
        ?~  diary=(~(get by v-channels) kind.pole sub-ship name.pole)  |
        ?.  ?=([kind:c @ %updates ?(~ [@ ~])] path)  |
        ?.  =(kind.pole i.path)  |
        =(name.pole i.t.path)
      ::
          [=kind:c ship=@ name=@ %checkpoint ~]
        ?.  =(server dude)  |
        ?.  =((scot %p sub-ship) ship.pole)  |
        ?~  diary=(~(get by v-channels) kind.pole sub-ship name.pole)  |
        ?.  ?=([kind:c @ %checkpoint %before @] path)  |
        ?.  =(kind.pole i.path)  |
        =(name.pole i.t.path)
      ::
          [%said =kind:c ship=@ name=@ %post time=@ reply=?(~ [@ ~])]
        ?.  =(server dude)  |
        ?.  =((scot %p sub-ship) ship.pole)  |
        ?~  pplan=(slaw %ud time.pole)  |
        =/  qplan=(unit (unit time))
          ?~  reply.pole  `~
          ?~  q=(slaw %ud -.reply.pole)  ~
          ``u.q
        ?~  qplan  |
        ?.  (~(has by voc) [kind.pole sub-ship name.pole] u.pplan u.qplan)  |
        =(wire path)
      ==
    ?:  keep  cor
    (unsubscribe pole [sub-ship dude])
  ::
  ::  watch all the subscriptions we expect to have
  ::
  =.  cor  (watch-groups |)
  =.  cor
    (emit (unsafe:guard [%pass /eyre/venter %arvo %e %connect [~ /channels/~/v1] dap.bowl]))
  ::
  =.  cor
    %+  roll
      ~(tap by v-channels)
    |=  [[=nest:c *] core=_cor]
    ca-abet:(ca-safe-sub:(ca-abed:ca-core:core nest) |)
  ::
  cor
::
++  poke
  |=  =rail
  ~>  %spin.['poke']
  ^+  cor
  ?+    -.rail  ~|(bad-poke+mark !!)
      %noun
    ?+  p.rail  !!
        [%channel-wake @ @]
      =+  ;;([=kind:c name=term] +.p.rail)
      =/  =nest:c  [kind src.bowl name]
      ?.  (~(has by v-channels) nest)  cor
      ca-abet:(ca-safe-sub:(ca-abed:ca-core nest) |)
    ::
        %pimp-ready
      ?>  =(our src):bowl
      ?-  pimp
        ~         cor(pimp `&+~)
        [~ %& *]  cor
        [~ %| *]  (run-import p.u.pimp)
      ==
    ::
        [?(%request-seqs %request-tombs) nest:c]
      ::NOTE  if the poke we send from this gets nacked, we will set a timer
      ::      to retry. if the ship/situation is healthy there will likely
      ::      already be a timer for retrying this poke. having multiple timers
      ::      isn't the end of the world, it will just do the same work twice,
      ::      with any subsequent invocations being no-ops. nonetheless,
      ::      probably best to not run this indiscriminately. check for
      ::      presence of the relevant timers for this agent first! patience.
      ::NOTE  we set the timer instead of sending the poke right away. timer
      ::      handling will check lib negotiate before poking.
      =+  ;;(=nest:c +.p.rail)
      %-  emit
      =/  =wire  /[kind.nest]/(scot %p ship.nest)/[name.nest]
      :+  %pass
        :_  wire
        [?-(-.p.rail %request-seqs %numbers, %request-tombs %tombstones)]
      [%arvo %b %wait now.bowl]
    ::
        [%sequence-numbers * @ *]
      =+  ;;([%sequence-numbers =nest:c count=@ud seqs=(list [id=id-post:c seq=(unit @ud)])] p.rail)
      ?>  =(src.bowl ship.nest)
      =.  cor  (emit (tell-plog %info ~['receiving sequence nrs' >nest< >count<] ~))
      ?.  (~(has by v-channels) nest)  cor
      =.  v-channels
        %+  ~(jab by v-channels)  nest
        |=  channel=v-channel:c
        =.  count.channel  count
        |-
        ?~  seqs  channel
        =*  next  $(seqs t.seqs)
        ?~  seq.i.seqs
          ::  don't touch tombstones, we will request those separately
          next
        ?~  p=(get:on-v-posts:c posts.channel id.i.seqs)  next
        =.  u.p
          ?-  -.u.p
            %&  u.p(seq u.seq.i.seqs)
            %|  u.p(seq u.seq.i.seqs)
          ==
        =.  posts.channel
          (put:on-v-posts:c posts.channel id.i.seqs u.p)
        next
      cor
    ::
        [%tombstones * *]
      =+  ;;([%tombstones =nest:c tombs=(list [id=id-post:v9:cv tomb=tombstone:v9:cv])] p.rail)
      ?>  =(src.bowl ship.nest)
      =.  cor  (emit (tell-plog %info ~['receiving tombstones' >nest< >(lent tombs)<] ~))
      ?.  (~(has by v-channels) nest)  cor
      =.  v-channels
        %+  ~(jab by v-channels)  nest
        |=  channel=v-channel:c
        ?~  tombs  channel
        =.  posts.channel
          ::NOTE  this will insert deleted posts that we didn't previously know
          ::      about, potentially resulting in a "gapped" backlog.
          ::      you'd expect to track that in window.channel, except that is
          ::      not filled _anywhere at all_, so it's safe to ignore here too.
          ~?  >>>  =(0 seq.tomb.i.tombs)  [%bad-tombstone-for nest id=id.i.tombs]
          (put:on-v-posts:c posts.channel [id |+tomb]:i.tombs)
        $(tombs t.tombs)
      cor
    ==
  ::
      %channel-action
    =/  a-channels
      (v9:a-channels:v7:ccv p.rail)
    $(+< channel-action-1+a-channels)
  ::
      %channel-action-1
    =/  a-channels
      (v10:a-channels:v9:ccv p.rail)
    $(+< channel-action-2+a-channels)
  ::
      %channel-venter-action-1
    ?>  from-self
    =/  [rid=request-id:venter =a-channels:v10:cv]  p.rail
    =/  lres  (local-track:ve rid)
    =.  reqs  st.lres
    =.  cor  (emit-venter cards.lres)
    ?:  ?=(%done -.lres)  cor
    (venter-dispatch-action rid a-channels)
  ::
      %channel-action-2
    =/  =a-channels:v10:cv  p.rail
    ?:  ?=(%create -.a-channels)
      ca-abet:(ca-create:ca-core create-channel.a-channels)
    ?:  ?=(%pin -.a-channels)
      ~&  %channels-vestigial-pin-action
      ?>  from-self
      cor
    ?:  ?=(%toggle-post -.a-channels)
      ?>  from-self
      (toggle-post toggle.a-channels)
    ?:  ?=(%join -.a-channel.a-channels)
      ca-abet:(ca-join:ca-core [nest group.a-channel]:a-channels)
    ca-abet:(ca-a-channel:(ca-abed:ca-core nest.a-channels) a-channel.a-channels ~)
  ::
      %channel-request-join
    ca-abet:(ca-join:ca-core p.rail)
  ::
      %egg-any
    =*  egg-any=egg-any:gall  p.rail
    ?-  pimp
      ~         cor(pimp `|+egg-any)
      [~ %& *]  (run-import egg-any)
      [~ %| *]  ~&  [dap.bowl %overwriting-pending-import]
                cor(pimp `|+egg-any)
    ==
  ::
      %unsafe
    ?+  p.cage.rail  ~|(bad-poke+mark !!)
        %handle-http-request
      ?>  =(our.bowl src.bowl)
      =+  !<([id=@ta req=inbound-request:eyre] q.cage.rail)
      =/  vres
        %.  [id req ~['channels' '~' 'v1'] authenticated:venter a-channels:v10:dejs:cj]
        (handle-http:ve a-channels:v10:cv)
      ?-    -.vres
          %pass  cor
          %done
        =.  reqs  st.vres
        (emit-venter cards.vres)
      ::
          %action
        =.  reqs  st.vres
        =.  cor  (emit-venter cards.vres)
        (venter-dispatch-action id.vres act.vres)
      ==
    ::
        %search-action-1
      ::  %search asking us to resubmit everything we hold. it sends the
      ::  whole action type; %rebuild is the only variant meant for us.
      ?>  =(our src):bowl
      =+  !<(act=action:v1:se q.cage.rail)
      ?.  ?=(%rebuild -.act)  cor
      search-rebuild
    ::
        %channel-migration
      ?>  =(our src):bowl
      =+  !<(new-channels=v-channels:c q.cage.rail)
      =.  v-channels
        %+  roll  ~(tap by new-channels)
        |=  [[n=nest:c c=v-channel:c] =_v-channels]
        ?~  hav=(~(get by v-channels) n)
          (~(put by v-channels) n c)
        ::  if we already have the channel, only replace it with the import if
        ::  the one we have right now is empty. otherwise, keep what we already
        ::  have, lest we lose newer data.
        ::
        ?.  =(~ posts.u.hav)  v-channels
        (~(put by v-channels) n c)
      ::  after migration, references to chat msgs have changed. we want to
      ::  notify the host about these edits, but not right now: we aren't sure
      ::  they have migrated yet. store affected channels in state, we will send
      ::  edits on a per-host basis when handling %negotiate-notification below.
      ::
      =.  pending-ref-edits
        %-  ~(gas ju pending-ref-edits)
        ^-  (list [ship kind:c term])
        %+  turn  ~(tap in ~(key by new-channels))
        |=(nest:c [ship kind name])
      inflate-io
    ::
        %channel-migration-pins
      ?>  =(our src):bowl
      =+  !<(new-pins=(list nest:c) q.cage.rail)
      cor
    ::
        %negotiate-notification
      ::  during migration, references to chat msgs were changed. we want to
      ::  notify channel hosts about these edits, but not before they themselves
      ::  have migrated (lest we risk front-running their internal migration
      ::  pokes, causing our edits to fail).
      ::  a version negotiation notification guarantees that they have migrated,
      ::  so based off that we trigger the editing of our messages that changed.
      ::  (see also %*-migrate-refs poke handling in the old agents.)
      ::
      ?>  =(our src):bowl
      =+  !<([match=? =gill:gall] q.cage.rail)
      ?.  match
        cor
      ?.  =(%channels-server q.gill)
        cor
      =*  host  p.gill
      ?~  pend=(~(get by pending-ref-edits) host)
        cor
      =.  pending-ref-edits
        (~(del by pending-ref-edits) host)
      %-  emil
      %+  murn  ~(tap by u.pend)
      |=  [=kind:c name=term]
      ^-  (unit card)
      ::NOTE  to migrate other olds agents (heap, diary), use 828f5ed or earlier
      ?.  ?=(%chat kind)  ~
      %-  some
      :+  %pass   /migrate
      :+  %agent  [our.bowl %chat]
      :+  %poke   %unsafe
      [%chat-migrate-refs !>([host name])]
    ==
  ==
  ++  toggle-post
    |=  toggle=post-toggle:c
    ~>  %spin.['toggle-post']
    ^+  cor
    =.  hidden-posts
      ?-  -.toggle
        %hide  (~(put in hidden-posts) id-post.toggle)
        %show  (~(del in hidden-posts) id-post.toggle)
      ==
    (give %fact ~[/ /v0 /v1] toggle-post+toggle)
  ::
::
++  run-import
  |=  =egg-any:gall
  ~>  %spin.['run-import']
  ^+  cor
  =.  pimp  ~
  =/  =egg:gall  (latest:egg-aid:gall egg-any)
  ?.  ?=(%live -.egg)
    ~&  [dap.bowl %egg-not-live]
    cor
  =/  bak
    (load -:!>(*versioned-state:load) +>.old-state.egg)
  ::  restore as much data as we can. we don't restart subscriptions here,
  ::  we wait for the groups agent to tell us which ones to re-join.
  ::
  =.  v-channels    (~(uni by v-channels:bak) v-channels)
  =.  voc           (~(uni by voc:bak) voc)
  =.  hidden-posts  (~(uni in hidden-posts:bak) hidden-posts)
  (emil (turn (prod-next:imp [our dap]:bowl) unsafe:guard))
++  venter-enjs
  ((enjs-response:venter ,~) |=(~ ~))
::
++  ve
  ~(. (core:venter venter-body) bowl reqs |=(r=(response:venter venter-body) channel-venter-response-1+!>(r)) ((default-hooks:venter ,~) venter-enjs))
::
++  emit-venter
  |=  cards=(list card:agent:gall)
  ^+  cor
  (emil (turn cards unsafe:guard))
::  +venter-settle-dupes: propagate a settled outcome to any debounced duplicates.
::
++  venter-settle-dupes
  |=  [orig-id=request-id:venter bod=venter-body]
  ^+  cor
  =/  dupes=(list request-id:venter)
    %+  roll  ~(tap by debounced)
    |=  $:  [k=[nest:c @da] orig=request-id:venter ds=(list request-id:venter)]
            acc=(list request-id:venter)
        ==
    ?.  =(orig orig-id)  acc
    (weld acc ds)
  ?:  =(~ dupes)  cor
  ?:  ?=(%pending -.bod)
    |-
    ?~  dupes  cor
    =/  [dcards=(list card:agent:gall) dst=(state:venter venter-body)]
      (settle-pending:ve i.dupes)
    =.  reqs  dst
    =.  cor  (emit-venter dcards)
    $(dupes t.dupes)
  =.  debounced
    %-  ~(run by debounced)
    |=  [orig=request-id:venter ds=(list request-id:venter)]
    ?.  =(orig orig-id)  [orig ds]
    [orig ~]
  |-
  ?~  dupes  cor
  =/  [dcards=(list card:agent:gall) dst=(state:venter venter-body)]
    (settle:ve i.dupes bod)
  =.  reqs  dst
  =.  cor  (emit-venter dcards)
  $(dupes t.dupes)
::  +venter-settle: settle a local channel request and any debounced duplicates.
::
++  venter-settle
  |=  [rid=request-id:venter bod=venter-body]
  ^+  cor
  =/  [vcards=(list card:agent:gall) vst=(state:venter venter-body)]
    (settle:ve rid bod)
  =.  reqs  vst
  =.  cor  (emit-venter vcards)
  (venter-settle-dupes rid bod)
::  +venter-await: watch for the host's answer to a request we poke it with.
::
++  venter-await
  |=  [rid=request-id:venter =dock]
  ^+  cor
  =/  [vcards=(list card:agent:gall) vst=(state:venter venter-body)]
    (await:ve rid dock venter-timeout)
  =.  reqs  vst
  (emit-venter vcards)
::  +venter-probe: learn whether a host answers requests, for the next one.
::
++  venter-probe
  |=  =dock
  ^+  cor
  =/  [vcards=(list card:agent:gall) vst=(state:venter venter-body)]
    (probe:ve dock)
  =.  reqs  vst
  (emit-venter vcards)
::  +venter-timeout: how long an http request waits on a remote host.
::
::  past this the client is told the request is still pending, as it would
::  have assumed of a plain poke.
::
++  venter-timeout  ~s15
::  +venter-dispatch-action: run a channel action, settling rid.
::
::  everything goes through the arms the plain %channel-action poke uses.
::  rid only decides how the outcome is reported.
::
++  venter-dispatch-action
  |=  [rid=request-id:venter =a-channels:v10:cv]
  ^+  cor
  ?:  ?=(%create -.a-channels)
    =*  create  create-channel.a-channels
    ?.  ((sane %tas) name.create)
      (venter-settle rid [%error %invalid-input 'invalid channel name'])
    =/  =nest:c  [kind.create our.bowl name.create]
    ?:  (~(has by v-channels) nest)
      (venter-settle rid [%error %conflict 'channel already exists'])
    =.  creating  (~(put by creating) nest rid)
    ca-abet:(ca-create:ca-core create)
  ?:  ?=(%pin -.a-channels)
    (venter-settle rid [%ok ~])
  ?:  ?=(%toggle-post -.a-channels)
    =.  cor  (toggle-post toggle.a-channels)
    (venter-settle rid [%ok ~])
  ?:  ?=(%join -.a-channel.a-channels)
    =.  cor  ca-abet:(ca-join:ca-core [nest group.a-channel]:a-channels)
    (venter-settle rid [%ok ~])
  ?.  (~(has by v-channels) nest.a-channels)
    (venter-settle rid [%error %not-found 'channel not found'])
  =/  ca  (ca-abed:ca-core nest.a-channels)
  ?:  ?=(?(%leave %read %read-at %watch %unwatch) -.a-channel.a-channels)
    =.  cor  ca-abet:(ca-a-channel:ca a-channel.a-channels ~)
    (venter-settle rid [%ok ~])
  ca-abet:(ca-a-channel:ca a-channel.a-channels `rid)
::
++  watch
  |=  =(pole knot)
  ~>  %spin.['watch']
  ^+  cor
  =/  vres  (on-watch:ve pole)
  ?.  ?=(%pass -.vres)
    =.  reqs  st.vres
    (emit-venter cards.vres)
  =?  pole  !?=([?(%v0 %v1 %v2 %v3 %v4 %v5) *] pole)
    [%v0 pole]
  ?+  pole  ~|(bad-watch-path+`path`pole !!)
    [?(%v0 %v1 %v2 %v3 %v4) ~]  ?>(from-self cor)
    [?(%v0 %v1) %unreads ~]  ?>(from-self cor)
    [?(%v0 %v1 %v2 %v3 %v4) =kind:c ship=@ name=@ ~]  ?>(from-self cor)
  ::
      [%v1 %hooks %preview =kind:c host=@ name=@ ~]
    =/  host=ship   (slav %p host.pole)
    =/  =path  /v0/hooks/preview/[kind.pole]/[name.pole]
    ((safe-watch pole [host %channels-server] path) |)
  ::
      [?(%v0 %v1 %v2) %said =kind:c host=@ name=@ %post time=@ reply=?(~ [@ ~])]
    =/  host=ship   (slav %p host.pole)
    =/  =nest:c     [kind.pole host name.pole]
    =/  =plan:c     =,(pole [(slav %ud time) ?~(reply ~ `(slav %ud -.reply))])
    (watch-said host nest plan -.pole)
  ::
      [version=?(%v3 %v4 %v5) %said ask=@ =kind:c host=@ name=@ %post time=@ reply=?(~ [@ ~])]
    ::NOTE  best used through /ted/contact-pins or similar
    =/  ask=ship    (slav %p ask.pole)
    =/  host=ship   (slav %p host.pole)
    =/  =nest:c     [kind.pole host name.pole]
    =/  =plan:c     =,(pole [(slav %ud time) ?~(reply ~ `(slav %ud -.reply))])
    (watch-said ask nest plan version.pole)
  ==
::
++  watch-said
  |=  [ask=ship =nest:c =plan:c ver=?(%v0 %v1 %v2 %v3 %v4 %v5)]
  ~>  %spin.['watch-said']
  ^+  cor
  ::  if we have the data locally, give it
  ::
  ?:  ?&  (~(has by v-channels) nest)
          (ca-know-said:(ca-abed:ca-core nest) plan)
      ==
    ?-  ver
      ?(%v0 %v1)  ca-abet:(ca-said-1:(ca-abed:ca-core nest) plan)
      ?(%v2 %v3 %v4 %v5)  ca-abet:(ca-said:(ca-abed:ca-core nest) plan ver)
    ==
  ::  if we don't have the data locally, ask the target for latest,
  ::  but don't go over the network on behalf of someone else.
  ::  if the target is the host, ask channels-server, if not, ask channels.
  ::  we don't give the response from cache here. if the subscriber wanted
  ::  an instant response from cache, they could've scried for it.
  ::
  ?>  |(from-self =(ask our.bowl))
  =/  [=wire =dude:gall =path]
    =/  base=path  (said-path nest plan)
    ::  v3 subscriptions will _always_ ask the client agent,
    ::  because they want to hit the logic that circumvents channel permissions
    ::  for pinned posts
    ::
    ?:  &(=(ask ship.nest) !?=(?(%v3 %v4 %v5) ver))
      [base server base]
    ::NOTE  attention! we subscribe to other "client agent" instances here.
    ::      uncommon pattern, very "soft". expect subscription failure and
    ::      handle it gracefully.
    [base dap.bowl [%v5 base]]
  ((safe-watch wire [ask dude] path) |)
::
++  said-path
  |=  [=nest:c =plan:c]
  ~>  %spin.['said-path']
  ^-  path
  %+  welp
    /said/[kind.nest]/(scot %p ship.nest)/[name.nest]/post/(scot %ud p.plan)
  ?~(q.plan / /(scot %ud u.q.plan))
::
++  take-said
  |=  [=nest:c =plan:c =sign:guard]
  ~>  %spin.['take-said']
  =/  =path  (said-path nest plan)
  ^+  cor
  ?+    -.sign  !!
      %watch-ack
    ?~  p.sign  cor
    %-  (slog leaf+"Preview failed" u.p.sign)
    ::  treat subscription failures as if we received a %channel-denied
    ::
    $(sign [%fact %channel-denied ~])
  ::
      %kick
    ?:  (~(has by voc) nest plan)
      cor  :: subscription ended politely
    (give %kick ~[path v0+path v1+path v2+path] ~)
  ::
      %fact
    ::  we update state only if we learn anything new
    ::
    =/  had=(unit said:c)
      (~(gut by voc) [nest plan] ~)
    =/  got=(unit said:c)
      ?+  -.rail.sign  ~|(funny-mark+-.rail.sign !!)
        %channel-denied  ~
      ::
          %channel-said
        %-  some
        %-  v10:said:v9:ccv
        %-  v9:said:v8:ccv
        (v8:said:v7:ccv p.rail.sign)
      ::
          %channel-said-1
        `(v10:said:v9:ccv (v9:said:v8:ccv p.rail.sign))
      ::
        %channel-said-2  `(v10:said:v9:ccv p.rail.sign)
        %channel-said-3  ``said:v10:cv`p.rail.sign
      ==
    =.  voc
      %+  ~(put by voc)  [nest plan]
      %^  clap  had  got
      |=  [h=said:c g=said:c]
      g  ::TODO  can we pick the "latest" version? we have no .rev numbers...
    ::
    =.  cor
      %^  give  %fact
        ~[path v0+path v1+path]
      ?~  got  rail.sign
      channel-said+(v7:said:v9:ccv (v9:said:v10:ccv u.got))
    =/  suffix=^path
      [%said (scot %p src.bowl) (tail path)]
    =.  cor
      %^  give  %fact
        ~[v2+path v3+suffix]
      ?~  got  rail.sign
      channel-said-1+(v8:said:v9:ccv (v9:said:v10:ccv u.got))
    =.  cor
      %^  give  %fact
        ~[v4+suffix]
      ?~  got  rail.sign
      channel-said-2+(v9:said:v10:ccv u.got)
    =.  cor
      %^  give  %fact
        ~[v5+suffix]
      ?~  got  rail.sign
      channel-said-3+`said:v10:cv`u.got
    ::  they all got their responses, so kick their subscriptions,
    ::  and make sure we leave ours so we can do another fetch later.
    ::  (we don't know what agent we subscribed to, but it's fine, we can
    ::  just leave both.)
    ::
    =/  kick-paths
      ~[path v0+path v1+path v2+path v3+suffix v4+suffix v5+suffix]
    =.  cor  (give %kick kick-paths ~)
    %-  emil
    :~  [%pass path %agent [src.bowl dap.bowl] %leave ~]
        [%pass path %agent [src.bowl server] %leave ~]
    ==
  ==
::
++  agent
  |=  [=(pole knot) =sign:guard]
  ~>  %spin.['agent']
  ^+  cor
  ~|  `wire`pole
  =?  cor  !=(/logs pole)
    (emit (tell-plog %dbug ~[>[src.bowl (spat pole) -.sign]<] ~))
  ?+    pole  ~|(bad-agent-wire+pole !!)
      ~          cor
      [%pimp ~]  cor
      [%logs ~]  cor
  ::
      [%~.~ %venter *]
    =/  gall-sign=sign:agent:gall
      ?.  ?=(%fact -.sign)  sign
      [%fact (de-rail:guard rail.sign)]
    =/  vres  (on-agent:ve pole gall-sign)
    ?-    -.vres
        %pass  cor
        %done
      =.  reqs  st.vres
      =.  cor  (emit-venter cards.vres)
      =/  fids=(list request-id:venter)  failed.vres
      |-
      ?~  fids  cor
      ?~  rec=(~(get by requests.reqs) i.fids)
        $(fids t.fids)
      ?~  result.u.rec
        $(fids t.fids)
      =.  cor  (venter-settle-dupes i.fids u.result.u.rec)
      $(fids t.fids)
    ::
        %fact
      ?.  =(%channel-venter-response-1 p.cage.vres)
        cor
      =+  !<(res=(response:venter venter-body) q.cage.vres)
      =/  acc  (accept:ve dock.vres id.res)
      ?:  ?=(%pass -.acc)  cor
      =.  reqs  st.acc
      =.  cor  (emit-venter cards.acc)
      (venter-settle id.res body.res)
    ==
  ::
      [%kiln *]
    ::  ack from a notes-desk reconcile poke to %hood (+reconcile-notes-cards).
    ::  fire-and-forget; just log a nack (e.g. rein/suspend refused).
    ?>  ?=(%poke-ack -.sign)
    ?~  p.sign  cor
    %-  (slog leaf+"{<dap.bowl>} notes-desk reconcile poke nacked" u.p.sign)
    cor
  ::
      [?(%numbers %tombstones) *]
    ?>  ?=(%poke-ack -.sign)
    ?~  p.sign
      ::  they accepted, we will receive the sequence numbers or tombstones
      ::
      cor
    ::  they refused, we will retry again later
    ::
    =/  stagger=@dr
      (~(rad og (sham our.bowl pole)) ~m15)
    (emit [%pass pole %arvo %b %wait :(add now.bowl ~h1 stagger)])
  ::
      [%search %submit ~]
    ?>  ?=(%poke-ack -.sign)
    ?~  p.sign  cor
    %-  emit
    %-  unsafe:guard
    (fail:plog %error ~['search submission failed'] u.p.sign ~)
  ::
      [%activity %submit ~]
    ?>  ?=(%poke-ack -.sign)
    ?~  p.sign  cor
    %-  (slog leaf+"{<dap.bowl>} failed to submit activity" u.p.sign)
    cor
  ::
      [%contacts @ ~]
    ?>  ?=(%poke-ack -.sign)
    ?~  p.sign  cor
    %-  (slog leaf+"Failed to add contacts" u.p.sign)
    cor
  ::
      [=kind:c ship=@ name=@ rest=*]
    =/  =ship  (slav %p ship.pole)
    ca-abet:(ca-agent:(ca-abed:ca-core kind.pole ship name.pole) rest.pole sign)
  ::
      [%said =kind:c host=@ name=@ %post time=@ reply=?(~ [@ ~])]
    =/  host=ship   (slav %p host.pole)
    =/  =nest:c     [kind.pole host name.pole]
    =/  =plan:c     =,(pole [(slav %ud time) ?~(reply ~ `(slav %ud -.reply))])
    (take-said nest plan sign)
  ::
      [%groups ~]
    ?+    -.sign  !!
        %kick       (watch-groups &)
        %watch-ack
      ?~  p.sign
        cor
      =/  =tank
        leaf+"Failed groups subscription in {<dap.bowl>}, unexpected"
      ((slog tank u.p.sign) cor)
    ::
        %fact
      ?>  ?=(%group-response-1 -.rail.sign)  ::REVIEW
      (take-groups p.rail.sign)
    ==
  ::
      [%migrate ~]
    ?+  -.sign  !!
        %poke-ack
      ?~  p.sign  cor
      %-  (slog 'channels: migration poke failure' >wire< u.p.sign)
      cor
    ==
  ::
      [%v1 %hooks %preview =kind:c host=@ name=@ ~]
    ?+  -.sign  !!
        %kick  cor
        %fact
      =.  cor  (give %fact ~[pole] rail.sign)
      (emit %pass pole %agent [host.pole %channels] %leave ~)
    ::
        %watch-ack
      ?~  p.sign  cor
      ((slog leaf+"Preview failed" u.p.sign) cor)
    ==
  ==
::
++  watch-groups  (safe-watch /groups [our.bowl %groups] /v1/groups)
::  +take-groups: process group update
::
++  take-groups
  |=  =r-groups:v9:gv
  ~>  %spin.['take-groups']
  =*  flag  flag.r-groups
  =/  affected=(list nest:c)
    %+  murn  ~(tap by v-channels)
    |=  [=nest:c channel=v-channel:c]
    ?.  =(flag group.perm.channel)  ~
    `nest
  =*  r-group  r-group.r-groups
  ?+    r-group  cor
      [%seat * %add-roles *]       (recheck-perms affected ~)
      [%seat * %del-roles *]       (recheck-perms affected ~)
      [%channel * %edit *]         (recheck-perms affected ~)
      [%channel * %add-readers *]  (recheck-perms affected ~)
      [%channel * %del-readers *]  (recheck-perms affected ~)
  ::
      [%role * %del *]
    (recheck-perms affected roles.r-group)
  ==
::
++  recheck-perms
  |=  [affected=(list nest:c) sects=(set sect:v0:gv)]
  ~>  %spin.['recheck-perms']
  ~&  "%channel recheck permissions for {<affected>}"
  %+  roll  affected
  |=  [=nest:c co=_cor]
  =/  ca  (ca-abed:ca-core:co nest)
  ca-abet:(ca-recheck:ca sects)
::
::  +can-search: check our current seat before searching a retained channel
::
++  can-search
  |=  [g=flag:gv n=nest:c]
  ^-  ?
  =/  base  (scry-path %groups /)
  ?.  .^(? %gu (weld base /groups/(scot %p p.g)/[q.g]))  |
  =/  pax  (weld base /v2/groups/(scot %p p.g)/[q.g]/channels/can-read/noun)
  =/  allowed  .^($-([ship nest:gv] ?) %gx pax)
  (allowed our.bowl n)
::
::  +search-entry: check scope and return a lazy entry + group perm check
::
++  search-entry
  ^-  resolver:v1:se
  |=  sc=scope:v1:se
  ?:  ?=(?(%note %bad) -.sc)
    |=(target:v1:se ~)
  |=  t=target:v1:se
  ^-  (unit resolved:v1:se)
  ?.  ?=(%channel -.t)  ~
  ?.  ?=(?(%chat %heap %diary) kind.nest.t)  ~
  =/  n=nest:c  [kind.nest.t host.nest.t name.nest.t]
  ?~  ch=(~(get by v-channels) n)  ~
  =/  g  group.perm.u.ch
  ?.  ?-  -.sc
        %all      &
        %group    =(group.sc g)
        %channel  =(nest.sc nest.t)
      ==
    ~
  ?:  (~(has in hidden-posts) post.t)  ~
  ?~  pm=(get:on-v-posts:c posts.u.ch post.t)  ~
  ?:  ?=(%| -.u.pm)  ~
  =*  p  +.u.pm
  ?~  reply.t
    :-  ~
    :-  `[%can-read g n]
    |.
    =/  ca  (ca-abed:ca-core n)
    (ca-entry:ca post.t ~ (ca-title:ca meta.p) content.p author.p sent.p)
  ?:  (~(has in hidden-posts) u.reply.t)  ~
  ?~  rm=(get:on-v-replies:c replies.p u.reply.t)  ~
  ?:  ?=(%| -.u.rm)  ~
  =*  r  +.u.rm
  :-  ~
  :-  `[%can-read g n]
  |.
  =/  ca  (ca-abed:ca-core n)
  (ca-entry:ca post.t reply.t '' content.r author.r sent.r)
::
::  +search-backfill: newest-first batched history export for %search
::
++  search-backfill
  ^-  backfill:v1:se
  :-  |.
      %+  murn  ~(tap by v-channels)
      |=  [n=nest:c ch=v-channel:c]
      ^-  (unit frontier:v1:se)
      ?~  latest=(ram:on-v-posts:c posts.ch)  ~
      `[key.u.latest [%channel n ~ ~]]
  |=  [cur=cursor:v1:se limit=@ud]
  ^-  batch:v1:se
  ?.  ?=(%channel -.cur)  [~ ~]
  ?.  ?=(?(%chat %heap %diary) kind.nest.cur)  [~ ~]
  ?:  =(0 limit)  [~ ~]
  =/  n=nest:c  [kind.nest.cur host.nest.cur name.nest.cur]
  ?~  ch=(~(get by v-channels) n)  [~ ~]
  =/  ca  (ca-abed:ca-core n)
  =/  older-after
    |=  id=id-post:c
    ^-  (unit frontier:v1:se)
    =/  more  (bat:mo-v-posts:c posts.u.ch `id 1)
    ?~  more  ~
    `[-.i.more [%channel nest.cur `id ~]]
  ::  continue mid-thread if .reply is set
  ?^  reply.cur
    ?~  before.cur  [~ ~]
    =/  pid=id-post:c  u.before.cur
    ?~  pm=(get:on-v-posts:c posts.u.ch pid)  [~ (older-after pid)]
    ?:  ?=(%| -.u.pm)  [~ (older-after pid)]
    =*  p  +.u.pm
    =/  rls  (tab:on-v-replies:c replies.p reply.cur limit)
    ?~  rls  [~ (older-after pid)]
    =/  entries=(list entry:v1:se)
      %+  murn  rls
      |=  [rid=id-reply:c mr=(may:c v-reply:c)]
      ^-  (unit entry:v1:se)
      ?:  ?=(%| -.mr)  ~
      =*  r  +.mr
      `(ca-entry:ca id.p `id.r '' content.r author.r sent.r)
    =/  last-rid=id-reply:c  -:(rear rls)
    =/  more-r  (tab:on-v-replies:c replies.p `last-rid 1)
    ?^  more-r
      [entries `[pid [%channel nest.cur `pid `last-rid]]]
    [entries (older-after pid)]
  =/  ls=(list [id=id-post:c m=(may:c v-post:c)])
    %-  flop
    ?~  before.cur
      (top:mo-v-posts:c posts.u.ch limit)
    (bat:mo-v-posts:c posts.u.ch before.cur limit)
  ?~  ls  [~ ~]
  =/  out=(list entry:v1:se)  ~
  =/  rem=@ud  limit
  =/  last=id-post:c  id.i.ls
  =/  ps=(list [id=id-post:c m=(may:c v-post:c)])  ls
  |-  ^-  batch:v1:se
  ?~  ps  [(flop out) (older-after last)]
  ?:  =(0 rem)  [(flop out) (older-after last)]
  =.  last  id.i.ps
  ?:  ?=(%| -.m.i.ps)  $(ps t.ps)
  =*  p  +.m.i.ps
  =.  out  [(ca-entry:ca id.p ~ (ca-title:ca meta.p) content.p author.p sent.p) out]
  =.  rem  (dec rem)
  ?:  =(0 rem)
    ?^  (pry:on-v-replies:c replies.p)
      [(flop out) `[id.i.ps [%channel nest.cur `id.i.ps `*@da]]]
    [(flop out) (older-after id.i.ps)]
  =/  rls  (tab:on-v-replies:c replies.p ~ rem)
  ?~  rls  $(ps t.ps)
  =/  rentries=(list entry:v1:se)
    %+  murn  rls
    |=  [rid=id-reply:c mr=(may:c v-reply:c)]
    ^-  (unit entry:v1:se)
    ?:  ?=(%| -.mr)  ~
    =*  r  +.mr
    `(ca-entry:ca id.p `id.r '' content.r author.r sent.r)
  =.  out  (weld (flop rentries) out)
  =.  rem  (sub rem (lent rls))
  =/  last-rid=id-reply:c  -:(rear rls)
  =/  more-r  (tab:on-v-replies:c replies.p `last-rid 1)
  ?^  more-r
    [(flop out) `[id.i.ps [%channel nest.cur `id.i.ps `last-rid]]]
  $(ps t.ps)
::
++  peek
  |=  =(pole knot)
  ~>  %spin.['peek']
  %-  peek:un:guard
  ^-  (unit (unit rail))
  ?>  ?=(^ pole)
  ?:  ?=([%x %v1 %search-entry ~] pole)  ``unsafe+noun+!>(search-entry)
  ?:  ?=([%x %v1 %search-backfill ~] pole)  ``unsafe+noun+!>(search-backfill)
  =?  +.pole  !?=([?(%v0 %v1 %v2 %v3 %v4 %v5 %v6) *] +.pole)
    [%v0 +.pole]
  ?+    pole  [~ ~]
    ::
    ::    /x/v/channels: get unversioned channels
    ::
      [%x ?(%v0 %v1) %channels ~]
    ``channels+`channels-0:v7:cv`(uv-channels-1:utils v-channels)
    ::
      [%x %v2 %channels full=?(~ [%full ~])]
    ``channels-2+`channels:v1:cv`(uv-channels:utils v-channels ?=(^ full.pole))
    ::
      [%x %v3 %v-channels ~]
    =+  v-channels-9=(v9:v-channels:v10:ccv v-channels)
    ``unsafe+noun+!>(`v-channels:v8:cv`(v8:v-channels:v9:ccv v-channels-9))
    ::
      [%x %v4 %v-channels ~]
    ``unsafe+noun+!>((v9:v-channels:v10:ccv v-channels))
    ::
      [%x %v5 %v-channels ~]
    ``unsafe+noun+!>(`v-channels:v10:cv`v-channels)
    ::
      [%x %v3 %channels full=?(~ [%full ~])]
    ``channels-3+`channels:v8:cv`(uv-channels-2:utils v-channels ?=(^ full.pole))
    ::
      [%x %v4 %channels full=?(~ [%full ~])]
    ``channels-4+`channels:v9:cv`(uv-channels-3:utils v-channels ?=(^ full.pole))
    ::
      [%x %v5 %channels full=?(~ [%full ~])]
    ``channels-5+`channels:v10:cv`(uv-channels-4:utils v-channels ?=(^ full.pole))
    ::
    ::  /x/v/init: get unreads and unversioned channels
    ::
      [%x ?(%v0 %v1) %init ~]
    ``unsafe+noun+!>([unreads (uv-channels:utils v-channels |)])
    ::
      [%x %v2 %init ~]
    ``unsafe+noun+!>([unreads (uv-channels:utils v-channels |)])
    ::
      [%x %v3 %init ~]
    =/  init  [(uv-channels:utils v-channels |) hidden-posts]
    ``unsafe+noun+!>(`[channels:v1:cv (set id-post:c)]`init)
    ::
      [%x %v4 %init ~]
    =/  init  [(uv-channels-2:utils v-channels |) hidden-posts]
    ``unsafe+noun+!>(`[channels:v8:cv (set id-post:c)]`init)
    ::
      [%x %v5 %init ~]
    =/  init  [(uv-channels-3:utils v-channels |) hidden-posts]
    ``unsafe+noun+!>(`[channels:v9:cv (set id-post:c)]`init)
    ::
      [%x %v6 %init ~]
    =/  init  [(uv-channels-4:utils v-channels |) hidden-posts]
    ``unsafe+noun+!>(`[channels:v10:cv (set id-post:c)]`init)
    ::
      [%x ver=?(%v5 %v6) %changes since=@ rest=*]
    =+  since=(slav %da since.pole)
    =/  changes=(map nest:cv (unit posts:c))
      (changes since)
    ?+  rest.pole  [~ ~]
        ~
      ?-    ver.pole
          %v5
        =/  changes-9=(map nest:c (unit posts:v9:cv))
          %-  ~(run by changes)
          |=  posts=(unit posts:c)
          ?~  posts  ~
          `(~(run by u.posts) (curr mind:c v9:post:v10:ccv))
        ``channel-changed-posts+changes-9
      ::
          %v6
        =/  changes-10=(map nest:c (unit posts:v10:cv))  changes
        ``channel-changed-posts-1+changes-10
      ==
    ::
        [%count ~]
      ::REVIEW  really necessary?
      :^  ~  ~  %json
      ^-  json
      %-  numb:enjs:format
      %-  ~(rep by changes)
      |=  [[* p=(unit posts:c)] sum=@ud]
      ?~  p  sum
      (add sum (wyt:on-posts:c u.p))
    ==
  ::
    ::  /init-posts:
    ::    .channels: amount of most-recently-active channels to include
    ::    .context:  amount of latest msgs, or msgs %around unread marker
    ::
      [%x ver=?(%v5 %v6) %init-posts channels=@ context=@ ~]
    =+  channels=(slav %ud channels.pole)
    =+  context=(slav %ud context.pole)
    =/  changes=(map nest:c (unit posts:c))
      (init-posts channels context)
    ?-    ver.pole
        %v5
      =/  changes-9=(map nest:c (unit posts:v9:cv))
        %-  ~(run by changes)
        |=  posts=(unit posts:c)
        ?~  posts  ~
        `(~(run by u.posts) (curr mind:c v9:post:v10:ccv))
      ``channel-changed-posts+changes-9
    ::
        %v6
      =/  changes-10=(map nest:c (unit posts:v10:cv))  changes
      ``channel-changed-posts-1+changes-10
    ==
  ::
  ::
      [%x ?(%v0 %v1) %hidden-posts ~]  ``hidden-posts+hidden-posts
      [%x ?(%v0 %v1) %unreads ~]  ``channel-unreads+unreads
      [%x v=?(%v0 %v1 %v2 %v3 %v4 %v5) =kind:c ship=@ name=@ rest=*]
    =/  =ship  (slav %p ship.pole)
    (ca-peek:(ca-abed:ca-core kind.pole ship name.pole) rest.pole v.pole)
  ::
      [%u ?(%v0 %v1 %v2 %v3 %v4 %v5) =kind:c ship=@ name=@ ~]
    =/  =ship  (slav %p ship.pole)
    ``loob+(~(has by v-channels) kind.pole ship name.pole)
  ::
      [%x %v3 %said =kind:c host=@ name=@ %post time=@ reply=?(~ [@ ~])]
    =/  host=ship   (slav %p host.pole)
    =/  =nest:c     [kind.pole host name.pole]
    =/  =plan:c     =,(pole [(slav %ud time) ?~(reply ~ `(slav %ud -.reply))])
    =;  output=(unit (unit said:v8:cv))
      ``unsafe+noun+!>(output)
    =/  said=(unit (unit said:c))  (~(get by voc) nest plan)
    ?~  said  ~
    ?~  u.said  [~ ~]
    ``(v8:said:v9:ccv (v9:said:v10:ccv u.u.said))
  ::
      [%x %v4 %said =kind:c host=@ name=@ %post time=@ reply=?(~ [@ ~])]
    =/  host=ship   (slav %p host.pole)
    =/  =nest:c     [kind.pole host name.pole]
    =/  =plan:c     =,(pole [(slav %ud time) ?~(reply ~ `(slav %ud -.reply))])
    =;  output=(unit (unit said:v9:cv))
      ``unsafe+noun+!>(output)
    =/  said=(unit (unit said:c))  (~(get by voc) nest plan)
    ?~  said  ~
    ?~  u.said  [~ ~]
    ``(v9:said:v10:ccv u.u.said)
  ::
      [%x %v5 %said =kind:c host=@ name=@ %post time=@ reply=?(~ [@ ~])]
    =/  host=ship   (slav %p host.pole)
    =/  =nest:c     [kind.pole host name.pole]
    =/  =plan:c     =,(pole [(slav %ud time) ?~(reply ~ `(slav %ud -.reply))])
    =;  output=(unit (unit said:v10:cv))
      ``unsafe+noun+!>(output)
    =/  said=(unit (unit said:c))  (~(get by voc) nest plan)
    ?~  said  ~
    ?~  u.said  [~ ~]
    ```said:v10:cv`u.u.said
  ::
    ::  /x/v/heads: get the latest post in each channel
    ::
      [%x ver=?(%v2 %v3 %v4 %v5) %heads since=?(~ [u=@ ~])]
    (heads since.pole ver.pole)
  ==
::  +changes: return changes in channels since specified time
::
++  changes
  |=  since=@da
  ^-  (map nest:c (unit posts:c))
  =/  changes
    %-  ~(gas by *(map nest:c (unit posts:c)))
    %+  murn  ~(tap by v-channels)
    |=  [=nest:c ch=v-channel:c]
    ^-  (unit [nest:c (unit posts:c)])
    ?:  (gte since key:(fall (ram:updated-on:c last-updated.ch) [key=since ~]))
      ~
    ?~  posts.ch  ~
    =/  updated
      %-  tap:updated-on:c
      (lot:updated-on:c last-updated.ch `since ~)
    ?:  =(~ updated)  ~
    %-  some
    :-  nest
    ::NOTE  slightly faster than +put-ing continuously
    =-  `(gas:on-posts:c ~ -)
    %+  roll  updated
    |=  [[@da changed=id-post:c] out=(list [id-post:c (may:c post:c)])]
    ?~  post=(get:on-v-posts:c posts.ch changed)
      out
    [[changed (mind:c u.post uv-post-4:utils)] out]
  =.  changes
    %+  roll  (~(top ol last-updated) since)
    |=  [[=nest:c @da] =_changes]
    ?.  (~(has by v-channels) nest)
      (~(put by changes) nest ~)  ::  include deletions
    ?.  (~(has by changes) nest)
      (~(put by changes) nest `~)  ::  include additions
    changes
  changes
:: +init-posts: generate posts init package
::
:: .channels: amount of most-recently-active channels to include
:: .context:  amount of latest msgs, or msgs %around unread marker
::
++  init-posts
  |=  [channels=@ud context=@ud]
  ^-  (map nest:c (unit posts:c))
  =/  =activity:v8:av
    ?.  .^(? %gu (scry-path %activity /$))
      *activity:v8:av
    %-  ~(gas by *activity:v8:av)
    .^  (list [source:v8:av activity-summary:v8:av])  %gx
      (scry-path %activity /v4/activity/unreads/activity-summary-pairs-4)
    ==
  %-  ~(gas by *(map nest:c (unit posts:c)))
  %+  turn
    %+  scag  channels
    %+  sort  ~(tap by v-channels)
    |=  [[* a=v-channel:c] [* b=v-channel:c]]
    (gth recency.remark.a recency.remark.b)
  |=  [=nest:c chan=v-channel:c]
  ^-  [_nest (unit posts:c)]
  :-  nest
  %-  some
  %-  uv-posts-4:utils
  %+  gas:on-v-posts:c  ~
  =/  around=(unit id-post:c)
    ?~  act=(~(get by activity) [%channel nest group.perm.chan])  ~
    ?~(unread.u.act ~ `time.u.unread.u.act)
  ?~  around
    ::NOTE  equivalent of /newest scry
    (top:mo-v-posts:c posts.chan context)
  ::NOTE  analogous to /around scry
  =/  older  (bat:mo-v-posts:c posts.chan `+(u.around) context)
  =/  newer  (tab:on-v-posts:c posts.chan `u.around context)
  (weld older newer)
++  heads
  |=  [since=?(~ [u=@ ~]) ver=?(%v2 %v3 %v4 %v5)]
  ~>  %spin.['heads']
  =/  since=(unit id-post:c)
    ?~  since  ~
    ?^  tim=(slaw %da u.since)  `u.tim
    `(slav %ud u.since)
  =/  heads
    (murn ~(tap by v-channels) (cury channel-head:utils since))
  :+  ~  ~
  ?-  ver
      %v2
    :-  %channel-heads
    ^-  channel-heads:v7:cv
    %+  turn  heads
    |=  head=[=nest:c recency=time latest=(may:c post:c)]
    head(latest ((may-bind:utils v7:post:v10:ccv) latest.head))
  ::
      %v3
    :-  %channel-heads-2
    ^-  channel-heads:v8:cv
    %+  turn  heads
    |=  head=[=nest:c recency=time latest=(may:c post:c)]
    head(latest ((may-bind:utils v8:post:v10:ccv) latest.head))
  ::
      %v4
    :-  %channel-heads-3
    ^-  channel-heads:v9:cv
    %+  turn  heads
    |=  head=[=nest:c recency=time latest=(may:c post:c)]
    head(latest (mind:v9:cv latest.head v9:post:v10:ccv))
  ::
      %v5
    :-  %channel-heads-4
    ^-  channel-heads:v10:cv
    heads
  ==
::
++  arvo
  |=  [=(pole knot) sign=sign-arvo]
  ~>  %spin.['arvo']
  ^+  cor
  ?+  pole  ~|(bad-arvo-take/pole !!)
      [%eyre %venter ~]  cor
  ::
      [%~.~ %venter *]
    =/  vres  (on-arvo:ve pole sign %pending)
    ?:  ?=(%pass -.vres)  cor
    =.  reqs  st.vres
    =.  cor  (emit-venter cards.vres)
    ?~  parsed=(parse-wire:venter pole)  cor
    ?~  rec=(~(get by requests.reqs) id.u.parsed)  cor
    ?~  result.u.rec  cor
    (venter-settle-dupes id.u.parsed u.result.u.rec)
  ::
      [%~.~ %cancel-retry rest=*]  cor
  ::
      [%~.~ %retry rest=*]
    =^  caz=(list card:agent:gall)  subs
      (~(handle-wakeup s [subs bowl]) pole)
    (emil (turn caz unsafe:guard))
  ::
      [?(%numbers %tombstones) kind=?(%chat %diary %heap) ship=@ name=@ ~]
    =/  host=ship  (slav %p ship.pole)
    =.  cor
      (emit (tell-plog %dbug ~[>[(spat pole) %waking-up]<] ~))
    =/  =nest:c    [kind.pole host name.pole]
    ?.  (~(has by v-channels) nest)  cor
    ?.  (can-poke:neg bowl host %channels-server)
      =/  duration  (add ~h12 (~(rad og eny.bowl) ~h12))
      =/  wait=card
        [%pass pole %arvo %b %wait (add now.bowl duration)]
      =/  =tang
        ~[>[%cant-poke (spat pole) %fires-in `@dr`duration]<]
      (emil wait (tell-plog %dbug tang ~) ~)
    ?-  -.pole
        %numbers
      =/  =rail  [%unsafe %noun !>([%send-sequence-numbers nest])]
      %-  emil
      :~  (tell-plog %dbug ~[>[%asking-numbers host nest]<] ~)
          [%pass pole %agent [host %channels-server] %poke rail]
      ==
    ::
        %tombstones
      =/  =rail  [%unsafe %noun !>([%send-tombstones nest])]
      %-  emil
      :~  (tell-plog %dbug ~[>[%asking-tombstones host nest]<] ~)
          [%pass pole %agent [host %channels-server] %poke rail]
      ==
    ==
  ==
::
++  unreads
  ~>  %spin.['unreads']
  ^-  unreads:c
  %-  ~(gas by *unreads:c)
  %+  turn  ~(tap in ~(key by v-channels))
  |=  =nest:c
  [nest ca-unread:(ca-abed:ca-core nest)]
::
++  from-self  =(our src):bowl
::
++  scry-path
  |=  [agent=term =path]
  ~>  %spin.['scry-path']
  ^-  ^path
  (welp /(scot %p our.bowl)/[agent]/(scot %da now.bowl) path)
++  get-seat
  |=  [=flag:g =ship]
  ~>  %spin.['get-seat']
  ^-  (unit seat:v7:gv)
  =/  base-path
    (scry-path %groups /)
  =>  [flag=flag ship=ship base-path=base-path seat=seat:v7:gv ..zuse]  ~+
  =/  groups-running
    .^(? %gu (weld base-path /$))
  ?.  groups-running  ~
  =/  group-exists
    .^(? %gu (weld base-path /groups/(scot %p p.flag)/[q.flag]))
  ?.  group-exists  ~
  .^  (unit seat)  %gx
    %+  weld  base-path
    /groups/(scot %p p.flag)/[q.flag]/seats/(scot %p ship)/noun
  ==
++  size-limit  256.000  :: 256KB
++  ca-core
  |_  [=nest:c channel=v-channel:c gone=_|]
  ++  ca-core  .
  ++  emit  |=(=card ca-core(cor (^emit card)))
  ++  emil  |=(caz=(list card) ca-core(cor (^emil caz)))
  ++  give  |=(=gift:guard ca-core(cor (^give gift)))
  ++  ca-perms  ~(. perms:utils our.bowl now.bowl nest group.perm.channel)
  ++  safe-watch
    |=  [=wire =dock =path]
    ~>  %spin.['safe-watch']
    |=  delay=?
    ca-core(cor ((^safe-watch wire dock path) delay))
  ++  unsubscribe
    |=  [=wire =dock]
    ~>  %spin.['unsubscribe']
    ca-core(cor (^unsubscribe wire dock))
  ++  ca-abet
    =?  last-updated  |(gone !(~(has by v-channels) nest))
      (~(put ol last-updated) nest now.bowl)
    %_    cor
        v-channels
      ?:(gone (~(del by v-channels) nest) (~(put by v-channels) nest channel))
    ==
  ++  ca-abed
    |=  n=nest:c
    ~>  %spin.['ca-abed']
    ca-core(nest n, channel (~(got by v-channels) n))
  ::
  ++  ca-area  `path`/[kind.nest]/(scot %p ship.nest)/[name.nest]
  ++  ca-sub-wire  (weld ca-area /updates)
  ++  ca-give-unread
    (give %fact ~[/unreads /v0/unreads /v1/unreads] channel-unread-update+[nest ca-unread])
  ::  +ca-entry: an index submission for one post or reply
  ::
  ::    .context is the channel slug; the target already carries the nest,
  ::    so this only has to be good enough to label a result.
  ::
  ++  ca-entry
    |=  $:  id=id-post:c
            reply=(unit id-reply:c)
            title=@t
            =story:c
            =author:c
            sent=time
        ==
    ^-  entry:v1:se
    :*  `target:v1:se`[%channel nest id reply]
        title
        name.nest
        (flatten:utils story)
        `?@(author author ship.author)
        sent
        `group.perm.channel
    ==
  ::
  ++  ca-title
    |=  meta=(unit data:meta)
    ^-  @t
    ?~(meta '' title.u.meta)
  ::  +ca-index: mirror a channel change into the search index
  ::
  ++  ca-index
    |=  =r-channel:c
    ^+  ca-core
    ?.  ?|  ?=([%post * %set *] r-channel)
            ?=([%post * %essay *] r-channel)
            ?=([%post * %reply * * %set *] r-channel)
            ?=([%leave ~] r-channel)
            ?=([%posts *] r-channel)
        ==
      ca-core
    ?.  search-running  ca-core
    =/  acts=(list action:v1:se)  (ca-index-acts r-channel)
    ?~  acts  ca-core
    %-  emil
    (turn acts |=(a=action:v1:se (unsafe:guard (submit:sh our.bowl a))))
  ::  +ca-index-acts: which submissions a response implies
  ::
  ::    a tombstone retracts the document; anything else (re)indexes it.
  ::    reacts and metadata changes carry no text, so they are ignored.
  ::
  ++  ca-index-acts
    |=  =r-channel:c
    ^-  (list action:v1:se)
    ?+    r-channel  ~
        [%post * %set *]
      =*  m  post.r-post.r-channel
      ?:  ?=(%| -.m)
        ~[[%erase ~[`target:v1:se`[%channel nest id.r-channel ~]]]]
      =*  p  +.m
      ~[[%touch ~[(ca-entry id.p ~ (ca-title meta.p) content.p author.p sent.p)]]]
    ::
        [%post * %essay *]
      =*  e  essay.r-post.r-channel
      :_  ~
      :-  %touch
      ~[(ca-entry id.r-channel ~ (ca-title meta.e) content.e author.e sent.e)]
    ::
        [%post * %reply * * %set *]
      =*  m  reply.r-reply.r-post.r-channel
      =/  rid  id.r-post.r-channel
      ?:  ?=(%| -.m)
        ~[[%erase ~[`target:v1:se`[%channel nest id.r-channel `rid]]]]
      =*  r  +.m
      :_  ~
      :-  %touch
      ~[(ca-entry id.r-channel `rid '' content.r author.r sent.r)]
    ::
        [%leave ~]
      =/  ids  (tap:on-v-posts:c posts.channel)
      ?~  ids  ~
      :_  ~
      :-  %erase
      %+  turn  ids
      |=  [id=id-post:c m=(may:c v-post:c)]
      `target:v1:se`[%channel nest id ~]
    ::
        [%posts *]
      %-  zing
      %+  turn  (tap:on-posts:c posts.r-channel)
      |=  [id=id-post:c m=(may:c post:c)]
      ^-  (list action:v1:se)
      ?:  ?=(%| -.m)
        ~[[%erase ~[`target:v1:se`[%channel nest id ~]]]]
      =*  p  +.m
      :-  [%touch ~[(ca-entry id ~ (ca-title meta.p) content.p author.p sent.p)]]
      %+  turn  (tap:on-replies:c replies.p)
      |=  [rid=id-reply:c mr=(may:c reply:c)]
      ^-  action:v1:se
      ?:  ?=(%| -.mr)
        [%erase ~[`target:v1:se`[%channel nest id `rid]]]
      =*  r  +.mr
      [%touch ~[(ca-entry id `rid '' content.r author.r sent.r)]]
    ==
  ::  +ca-index-all: submit every post and reply in this channel
  ::
  ++  ca-index-all
    ^+  ca-core
    =/  entries=(list entry:v1:se)
      %-  zing
      %+  turn  (tap:on-v-posts:c posts.channel)
      |=  [id=id-post:c m=(may:c v-post:c)]
      ^-  (list entry:v1:se)
      ?:  ?=(%| -.m)  ~
      =*  p  +.m
      :-  (ca-entry id.p ~ (ca-title meta.p) content.p author.p sent.p)
      %+  murn  (tap:on-v-replies:c replies.p)
      |=  [rid=id-reply:c mr=(may:c v-reply:c)]
      ^-  (unit entry:v1:se)
      ?:  ?=(%| -.mr)  ~
      =*  r  +.mr
      `(ca-entry id.p `id.r '' content.r author.r sent.r)
    ?~  entries  ca-core
    (emit (unsafe:guard (submit:sh our.bowl [%touch entries])))
  ::
  ++  ca-activity
    =,  v9:av
    |%
    ++  blocked
      |=  who=ship
      =;  blocks=(set ship)
        (~(has in blocks) who)
      =+  p=(scry-path %chat /blocked/ships)
      =>  [p=p set=set]  ~+  ::  cache best we can
      .^((set @p) %gx p)
    ++  running
      =+  p=(scry-path %activity /$)
      =>  p=p  ~+
      .^(? %gu p)
    ::
    ++  on-post
      |=  v-post:d
      ~>  %spin.['on-post']
      ^+  ca-core
      =*  author-ship  (get-author-ship:utils author)
      ?.  running
        ca-core
      ?:  =(author-ship our.bowl)
        =/  =source  [%channel nest group.perm.channel]
        (send [%read source [%all `now.bowl |]] ~)
      ?:  (blocked author-ship)
        ca-core
      =/  seat=(unit seat:v7:gv)  (get-seat group.perm.channel our.bowl)
      =/  mention=?  (was-mentioned:utils content our.bowl seat)
      =/  action
        [%add %post [[author-ship id] id] nest group.perm.channel content mention]
      (send ~[action])
    ::
    ++  on-post-react
      |=  [post=v-post:d new=reacts:d old=reacts:d]
      ~>  %spin.['on-post-react']
      ^+  ca-core
      ?.  running
        ca-core
      =*  post-author  (get-author-ship:utils author.post)
      =/  =message-key
        [[post-author id.post] id.post]
      =/  =source  [%channel nest group.perm.channel]
      =/  post-is-ours  =(post-author our.bowl)
      =/  del-actions=(list action)
        ?.  post-is-ours  ~
        %+  roll  ~(tap by old)
        |=  [[=author:d =react:d] actions=(list action)]
        =/  new-react=(unit react:d)  (~(get by new) author)
        ?:  =(new-react `react)  actions
        :_  actions
        [%del-event source [%react message-key ~ nest group.perm.channel author react]]
      =/  add-actions=(list action)
        %+  roll  ~(tap by new)
        |=  [[=author:d =react:d] actions=(list action)]
        =/  old-react=(unit react:d)  (~(get by old) author)
        ?:  =(old-react `react)  actions
        =/  author-ship  (get-author-ship:utils author)
        ?:  =(author-ship our.bowl)
          :_  actions
          [%read source [%all `now.bowl |]]
        ?.  post-is-ours  actions
        ?:  (blocked author-ship)  actions
        :_  actions
        [%add %react message-key ~ nest group.perm.channel author react]
      =/  actions=(list action)  (welp del-actions add-actions)
      ?~  actions  ca-core
      (send actions)
    ::
    ++  on-post-delete
      |=  v-post:d
      ~>  %spin.['on-post-delete']
      ^+  ca-core
      ::  remove any activity that might've happened under this post
      ::
      =*  group  group.perm.channel
      =/  chan=source  [%channel nest group]
      =/  key=message-key
        [[(get-author-ship:utils author) id] id]
      =/  thread=source  [%thread key nest group]
      =/  seat=(unit seat:v7:gv)  (get-seat group.perm.channel our.bowl)
      =/  mention  (was-mentioned:utils content our.bowl seat)
      =/  =incoming-event  [%post key nest group content mention]
      (send [%del thread] [%del-event chan incoming-event] ~)
    ::
    ++  on-reply
      |=  [parent=v-post:d v-reply:d]
      ~>  %spin.['on-reply']
      =*  parent-author  (get-author-ship:utils author.parent)
      =*  reply-author   (get-author-ship:utils author)
      ^+  ca-core
      ?.  running
        ca-core
      =/  parent-key=message-key
        [[parent-author id.parent] id.parent]
      ?:  =(reply-author our.bowl)
        =/  =source  [%thread parent-key nest group.perm.channel]
        (send [%read source [%all `now.bowl |]] ~)
      ?:  (blocked reply-author)
        ca-core
      =/  seat=(unit seat:v7:gv)  (get-seat group.perm.channel our.bowl)
      =/  mention=?  (was-mentioned:utils content our.bowl seat)
      =/  in-replies
          %+  lien  (tap:on-v-replies:d replies.parent)
          |=  [=time reply=(may:d v-reply:d)]
          ?:  ?=(%| -.reply)  |
          =((get-author-ship:utils author.reply) our.bowl)
      =/  =action
        :*  %add  %reply
            [[reply-author id] id]
            parent-key
            nest
            group.perm.channel
            content
            mention
        ==
      ::  only follow thread if we haven't adjusted settings already
      ::  and if we're the author of the post, mentioned, or in the replies.
      ::
      =/  thread=source  [%thread parent-key nest group.perm.channel]
      =/  =path  (scry-path %activity /v5/volume-settings/noun)
      =+  .^(settings=volume-settings:v9:av %gx path)
      ?.  ?&  !(~(has by settings) thread)
              ?|  mention
                  in-replies
                  =(parent-author our.bowl)
              ==
          ==
        (send ~[action])
      =/  vm=volume-map  [[%reply & &] ~ ~]
      (send ~[[%adjust thread `vm] action])
    ::
    ++  on-reply-react
      |=  [post=v-post:d reply=v-reply:d new=reacts:d old=reacts:d]
      ~>  %spin.['on-reply-react']
      ^+  ca-core
      ?.  running
        ca-core
      =*  parent-author  (get-author-ship:utils author.post)
      =/  parent-key=message-key
        [[parent-author id.post] id.post]
      =*  reply-author  (get-author-ship:utils author.reply)
      =/  reply-key
        [[reply-author id.reply] id.reply]
      =/  =source  [%thread parent-key nest group.perm.channel]
      =/  reply-is-ours  =(reply-author our.bowl)
      =/  del-actions=(list action)
        ?.  reply-is-ours  ~
        %+  roll  ~(tap by old)
        |=  [[=author:d =react:d] actions=(list action)]
        =/  new-react=(unit react:d)  (~(get by new) author)
        ?:  =(new-react `react)  actions
        :_  actions
        [%del-event source [%react reply-key `parent-key nest group.perm.channel author react]]
      =/  add-actions=(list action)
        %+  roll  ~(tap by new)
        |=  [[=author:d =react:d] actions=(list action)]
        =/  old-react=(unit react:d)  (~(get by old) author)
        ?:  =(old-react `react)  actions
        =/  author-ship  (get-author-ship:utils author)
        ?:  =(author-ship our.bowl)
          :_  actions
          [%read source [%all `now.bowl |]]
        ?.  reply-is-ours  actions
        ?:  (blocked author-ship)  actions
        :_  actions
        [%add %react reply-key `parent-key nest group.perm.channel author react]
      =/  actions=(list action)  (welp del-actions add-actions)
      ?~  actions  ca-core
      (send actions)
    ::
    ++  on-reply-delete
      |=  [parent=v-post:d reply=v-reply:d]
      ~>  %spin.['on-reply-delete']
      ^+  ca-core
      =*  parent-author  (get-author-ship:utils author.parent)
      =*  reply-author   (get-author-ship:utils author.reply)
      ::  remove any activity that might've happened under this post
      ::
      =*  group  group.perm.channel
      =/  key=message-key
        [[reply-author id.reply] id.reply]
      =/  top=message-key
        [[parent-author id.parent] id.parent]
      =/  thread=source  [%thread top nest group]
      =/  seat=(unit seat:v7:gv)  (get-seat group.perm.channel our.bowl)
      =/  mention  (was-mentioned:utils content.reply our.bowl seat)
      =/  =incoming-event  [%reply key top nest group content.reply mention]
      (send [%del-event thread incoming-event] ~)
    ::
    ++  send
      |=  actions=(list action)
      ~>  %spin.['send']
      ^+  ca-core
      ?.  running
        ca-core
      %-  emil
      %+  turn  actions
      |=  =action
      =/  =rail  activity-action-1+action
      [%pass /activity/submit %agent [our.bowl %activity] %poke rail]
    --
  ::
  ::  handle creating a channel
  ::
  ++  ca-create
    |=  create=create-channel:c
    ~>  %spin.['ca-create']
    ?>  from-self
    =.  nest  [kind.create our.bowl name.create]
    ?<  (~(has by v-channels) nest)
    =.  channel  *v-channel:c
    =.  group.perm.channel  group.create
    =.  meta.channel  [0 meta.create]
    =.  last-read.remark.channel  now.bowl
    =.  ca-core  (send:ca-activity [%add %chan-init nest group.create] ~)
    =/  =rail  [%channel-command [%create create]]
    (emit %pass (weld ca-area /create) %agent [our.bowl server] %poke rail)
  ::
  ::  handle joining a channel
  ::
  ++  ca-join
    |=  [n=nest:c group=flag:g]
    ~>  %spin.['ca-join']
    =.  nest  n
    =/  =path  (scry-path %groups /v2/groups/(scot %p p.group)/[q.group]/noun)
    =+  .^(grp=group:v9:gv %gx path)
    =/  is-group-host=?  =(p.group src.bowl)
    =/  is-channel-host=?
      ?&  =(src.bowl ship.n)
          (~(has by channels.grp) n)
      ==
    ?>  |(from-self is-group-host is-channel-host)
    ?:  (~(has by v-channels) nest)
      ::  we should already be in, but make sure our subscriptions still exist
      ::  just in case. still answer with %join: the client's join waits for
      ::  it, and %groups relies on it to repair a stale .active-channels.
      ::
      =.  channel  (~(got by v-channels) nest)
      =.  ca-core  (ca-response %join group.perm.channel)
      (ca-safe-sub |)
    =.  channel  *v-channel:c
    =.  group.perm.channel  group
    =.  last-read.remark.channel  now.bowl
    =.  ca-core  ca-give-unread
    =.  ca-core  (ca-response %join group)
    =.  ca-core  (send:ca-activity ~[[%add %chan-init n group]])
    (ca-safe-sub |)
  ::
  ::  handle an action from the client
  ::
  ::    typically this will either handle the action directly (for local
  ::    things like marking channels read) or proxy the request to the
  ::    host (for global things like posting a post).
  ::
  ++  ca-a-channel
    |=  [=a-channel:c rid=(unit request-id:venter)]
    ~>  %spin.['ca-a-channel']
    ?>  from-self
    ?+  -.a-channel  (ca-send-command [%channel nest a-channel] rid)
      %join       !!  ::  handled elsewhere
      %leave      ca-leave
      ?(%read %read-at %watch %unwatch)  (ca-a-remark a-channel)
    ::
        %post
      ::  the client retries very aggressively. as a temporary bandaid,
      ::  track the post we've sent, and deduplicate retries (based on the
      ::  .sent timestamp). venter retries share the original request's outcome.
      ::
      ?:  ?&  ?=(%add -.c-post.a-channel)
              (~(has ju debounce) nest sent.essay.c-post.a-channel)
          ==
        ?~  rid  ca-core
        =/  key=[nest:c @da]  [nest sent.essay.c-post.a-channel]
        ?~  deb=(~(get by debounced) key)
          =.  cor  (venter-settle u.rid [%ok ~])
          ca-core
        ?~  orig-rec=(~(get by requests.reqs) orig.u.deb)
          =.  cor  (venter-settle u.rid [%ok ~])
          ca-core
        ?~  result.u.orig-rec
          =.  debounced
            (~(put by debounced) key [orig.u.deb [u.rid dupes.u.deb]])
          ca-core
        ?:  ?=(%pending -.u.result.u.orig-rec)
          =.  debounced
            (~(put by debounced) key [orig.u.deb [u.rid dupes.u.deb]])
          =/  [pcards=(list card:agent:gall) pst=(state:venter venter-body)]
            (settle-pending:ve u.rid)
          =.  reqs  pst
          =.  cor  (emit-venter pcards)
          ca-core
        =.  cor  (venter-settle u.rid u.result.u.orig-rec)
        ca-core
      ::  bad clients may submit shortcode strings as reactions,
      ::  as opposed to the direct unicode emoji.
      ::  reject their action when they do.
      ::
      ?:  ?&  ?=(^ rid)
              ?|  ?&  ?=([%add-react * * @] c-post.a-channel)
                      (gth (met 3 q.c-post.a-channel) 1)
                      =(':' (end 3^1 q.c-post.a-channel))
                  ==
                  ?&  ?=([%reply * %add-react * * @] c-post.a-channel)
                      (gth (met 3 q.c-reply.c-post.a-channel) 1)
                      =(':' (end 3^1 q.c-reply.c-post.a-channel))
          ==  ==  ==
        =/  msg=@t  'shortcode reactions not allowed'
        =.  cor  (venter-settle u.rid [%error %invalid-input msg])
        ca-core
      ?<  ?|  ?&  ?=([%add-react * * @] c-post.a-channel)
                  (gth (met 3 q.c-post.a-channel) 1)
                  =(':' (end 3^1 q.c-post.a-channel))
              ==
              ?&  ?=([%reply * %add-react * * @] c-post.a-channel)
                  (gth (met 3 q.c-reply.c-post.a-channel) 1)
                  =(':' (end 3^1 q.c-reply.c-post.a-channel))
              ==
          ==
      ::  reject oversized posts/replies for venter before bumping activity,
      ::  writing debounce, signing, or hitting hard assertions in ca-send-command.
      ::
      ?:  ?&  ?=(^ rid)
              ?|  &(?=(%add -.c-post.a-channel) (gth (met 3 (jam essay.c-post.a-channel)) size-limit))
                  &(?=(%edit -.c-post.a-channel) (gth (met 3 (jam essay.c-post.a-channel)) size-limit))
                  ?&  ?=(%reply -.c-post.a-channel)
                      ?|  &(?=(%add -.c-reply.c-post.a-channel) (gth (met 3 (jam reply-essay.c-reply.c-post.a-channel)) size-limit))
                          &(?=(%edit -.c-reply.c-post.a-channel) (gth (met 3 (jam reply-essay.c-reply.c-post.a-channel)) size-limit))
                      ==
                  ==
              ==
          ==
        =.  cor  (venter-settle u.rid [%error %request-too-large 'post payload too large'])
        ca-core
      =?  debounce  ?=(%add -.c-post.a-channel)
        (~(put ju debounce) nest sent.essay.c-post.a-channel)
      =?  debounced  &(?=(^ rid) ?=(%add -.c-post.a-channel))
        (~(put by debounced) [nest sent.essay.c-post.a-channel] [u.rid ~])
      =/  source=(unit source:v9:av)
        ?.  ?=(%reply -.c-post.a-channel)
          `[%channel nest group.perm.channel]
        =/  id  id.c-post.a-channel
        =/  post  (got:on-v-posts:c posts.channel id)
        ?:  ?=(%| -.post)  ~
        =/  =message-key:av
          [[(get-author-ship:utils author.post) id] id]
        `[%thread [message-key nest group.perm.channel]]
      =?  ca-core  ?=(^ source)  (send:ca-activity [%bump u.source] ~)
      (ca-send-command [%channel nest a-channel] rid)
    ==
  ::
  ++  ca-a-remark
    |=  =a-remark:c
    ~>  %spin.['ca-a-remark']
    ^+  ca-core
    =.  remark.channel
      ?-    -.a-remark
          %watch    remark.channel(watching &)
          %unwatch  remark.channel(watching |)
          %read-at  !!  ::TODO
          %read
        ::  set read marker at time of latest content. conveniently, we can use
        ::  the always-up-to-date recency for that.
        ::  we don't use now.bowl, because we may still receive content
        ::  with ids before now.bowl
        ::
        %_  remark.channel
          last-read       (add recency.remark.channel (div ~s1 100))
          unread-threads  ~
        ==
      ==
    =.  ca-core  ca-give-unread
    ::TODO  %read activity-action?
    (ca-response a-remark)
  ::
  ::  proxy command to host
  ::
  ++  ca-send-command
    |=  [command=c-channels:c rid=(unit request-id:venter)]
    ~>  %spin.['ca-send-command']
    ^+  ca-core
    ?>  ?=(%channel -.command)
    ::  don't allow anyone else to proxy through us
    ?.  =(src.bowl our.bowl)
      ~|("%channel-action poke failed: only allowed from self" !!)
    ::  if we're interacting with a channel that means we've read it
    =?  remark.channel  ?=(%post -.c-channel.command)
      %=  remark.channel
        last-read       `@da`(add now.bowl (div ~s1 100))
        unread-threads  *(set id-post:c)
      ==
    =?  c-channel.command  ?=(%post -.c-channel.command)
      [%post (command:signer our.bowl now.bowl nest size-limit c-post.c-channel.command)]
    =^  new-pending  ca-core
      =*  pending  pending.channel
      ?+  -.c-channel.command  [pending ca-core]
          %post
        =/  rest  c-post.c-channel.command
        ?+  -.rest  [pending ca-core]
            %add
          =/  essay  essay.rest
          ?>  (lte (met 3 (jam essay)) size-limit)
          =/  client-id
            [(get-author-ship:utils author.essay) sent.essay]
          =/  new-posts  (~(put by posts.pending) client-id essay)
          :-  [new-posts replies.pending]
          (ca-response %pending client-id [%post essay])
        ::
            %reply
          ?+  -.c-reply.rest  [pending ca-core]
              %add
            =/  reply-essay  reply-essay.c-reply.rest
            ?>  (lte (met 3 (jam reply-essay)) size-limit)
            =/  post  (get:on-v-posts:c posts.channel id.rest)
            ?~  post  [pending ca-core]
            ?:  ?=(%| -.u.post)  [pending ca-core]
            =/  client-id
              [(get-author-ship:utils author.reply-essay) sent.reply-essay]
            =/  new-replies
              (~(put by replies.pending) [id.rest client-id] reply-essay)
            =/  old  (get-reply-meta:utils +.u.post)
            =/  meta
              %=  old
                reply-count    +(reply-count.old)
                last-repliers  (get-last-repliers:utils +.u.post `our.bowl)
                last-reply     `now.bowl
              ==
            :-  [posts.pending new-replies]
            %-  ca-response
            :*  %pending
                client-id
                :*  %reply
                    id.rest
                    meta
                    reply-essay.c-reply.rest
                ==
            ==
          ==
        ==
      ==
    =.  pending.channel  new-pending
    =/  host=dock  [ship.nest.command server]
    ::  a request is sent as one only to a host known to answer it. either
    ::  way it goes out on the wire commands always have, to keep their
    ::  order. a host a release behind gets the command it knows, and the
    ::  request settles as soon as that is sent.
    ::
    ?:  &(?=(^ rid) (answers:ve host))
      =.  cor  (venter-await u.rid host)
      =/  =rail  [%channel-venter-command-1 u.rid `c-channels:v10:cv`command]
      (emit %pass ca-area %agent host %poke rail)
    =?  cor  ?=(^ rid)
      (venter-probe:(venter-settle u.rid [%ok ~]) host)
    =/  =rail  [%channel-command command]
    ::  NB: we must have already subscribed to something from this ship,
    ::  so that we have negotiated a matching version.  If we want to do
    ::  anything in particular on a mismatched version, we can call
    ::  +can-poke:neg.
    ::
    (emit %pass ca-area %agent [ship.nest.command server] %poke rail)
  ::
  ++  ca-know-said
    |=  =plan:c
    ~>  %spin.['ca-know-said']
    ^-  ?
    (have-plan:utils nest plan posts.channel)
  ::
  ::  handle a said (previews) request where we have the data to respond
  ::
  ++  ca-said-1
    |=  =plan:c
    ~>  %spin.['ca-said-1']
    ^+  ca-core
    =.  ca-core
      %^  give  %fact  ~
      ?.  (can-read:ca-perms src.bowl)
        channel-denied+~
      unsafe+(said-1:utils nest plan posts.channel)  ::TODO  rail the lib?
    (give %kick ~ ~)
  ::
  ++  ca-said
    |=  [=plan:c version=?(%v2 %v3 %v4 %v5)]
    ~>  %spin.['ca-said']
    ^+  ca-core
    =.  ca-core
      %^  give  %fact  ~
      ::  give result if it's readable by the requester,
      ::  or if we pinned it intentionally
      ::
      =;  share=?
        ?.  share
          channel-denied+~
        ?-  version
          %v5         unsafe+(said-4:utils nest plan posts.channel)
          %v4         unsafe+(said-3:utils nest plan posts.channel)
          ?(%v2 %v3)  unsafe+(said-2:utils nest plan posts.channel)
        ==
      ?:  (can-read:ca-perms src.bowl)  &
      ?^  q.plan  |  ::NOTE  expose/+grab-post doesn't support replies
      ::  we need to grab the post first before we can check whether it's
      ::  pinned, because its kind appears in the reference path...
      ::
      ?~  post=(get:on-v-posts:c posts.channel p.plan)  |
      ?:  ?=(%| -.u.post)  |
      ?.  .^(? %gu (scry-path %expose /$))  |
      =/  =cite:ci:utils
        (from-post:cite:utils nest p.plan kind.u.post)
      .^(? %gu (scry-path %expose [%show (print:ci:utils cite)]))
    (give %kick ~ ~)
  ::
  ++  ca-has-sub
    ~>  %spin.['ca-has-sub']
    ^-  ?
    (~(has by wex.bowl) [ca-sub-wire ship.nest server])
  ::
  ++  ca-safe-sub
    |=  delay=?
    ~>  %spin.['ca-safe-sub']
    ?:  ca-has-sub  ca-core
    ?^  posts.channel  (ca-start-updates delay)
    =.  load.net.channel  |
    %.  delay
    %^  safe-watch  (weld ca-area /checkpoint)  [ship.nest server]
    ?.  =(our.bowl ship.nest)
      =/  count  ?:(=(%diary kind.nest) '20' '100')
      /[kind.nest]/[name.nest]/checkpoint/before/[count]
    /[kind.nest]/[name.nest]/checkpoint/time-range/(scot:h136 %da *@da)
  ::
  ++  ca-start-updates
    |=  delay=?
    ~>  %spin.['ca-start-updates']
    ::  not most optimal time, should maintain last heard time instead
    =/  tim=(unit time)
      (bind (ram:on-v-posts:c posts.channel) head)
    %.  delay
    %^  safe-watch  ca-sub-wire  [ship.nest server]
    /[kind.nest]/[name.nest]/updates/(scot:h136 %da (fall tim *@da))
  ::
  ++  ca-agent
    |=  [=wire =sign:guard]
    ~>  %spin.['ca-agent']
    ^+  ca-core
    =?  last-updated  ?=(%fact -.sign)
      (~(put ol last-updated) nest now.bowl)
    ?+    wire  ~|(channel-strange-agent-wire+wire !!)
        ~
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  ca-core
      ((slog %ca-agent u.p.sign) ca-core)
      :: ca-core  :: no-op wire, should only send pokes
      [%create ~]       (ca-take-create sign)
      [%updates ~]      (ca-take-update sign)
      [%backlog ~]      (ca-take-backlog sign)
      [%checkpoint ~]   (ca-take-checkpoint sign)
    ==
  ::
  ::  +ca-settle-create: answer the request that asked for this channel
  ::
  ++  ca-settle-create
    |=  bod=venter-body
    ^+  ca-core
    ?~  rid=(~(get by creating) nest)  ca-core
    =.  creating  (~(del by creating) nest)
    =.  cor  (venter-settle u.rid bod)
    ca-core
  ::
  ++  ca-take-create
    |=  =sign:guard
    ~>  %spin.['ca-take-create']
    ^+  ca-core
    ?-    -.sign
        %poke-ack
      ?^  p.sign
        %-  (slog leaf+"{<dap.bowl>}: Failed creation (poke)" u.p.sign)
        =.  ca-core  (ca-settle-create [%error %unknown 'channel creation failed'])
        ca-core(gone &)
      =/  =path  /[kind.nest]/[name.nest]/create
      =/  =wire  (weld ca-area /create)
      ((safe-watch wire [our.bowl server] path) |)
    ::
        %kick
      =.  ca-core  (ca-settle-create [%error %unknown 'channel creation interrupted'])
      (ca-safe-sub &)
        %watch-ack
      ?~  p.sign  ca-core
      %-  (slog leaf+"{<dap.bowl>}: Failed creation" u.p.sign)
      =.  ca-core  (ca-settle-create [%error %unknown 'channel creation failed'])
      ca-core(gone &)
    ::
        %fact
      =*  rail  rail.sign
      ?.  ?=(%channel-update -.rail)
        ~|(diary-strange-fact+-.rail !!)
      =/  =update:c  p.rail
      =?  meta.channel  ?=(%create -.u-channel.update)
        [0 meta.u-channel.update]
      =.  ca-core  (ca-u-channels update)
      =.  ca-core  ca-give-unread
      =.  ca-core  (unsubscribe (weld ca-area /create) [ship.nest server])
      =.  ca-core  (ca-safe-sub |)
      (ca-settle-create [%ok ~])
    ==
  ::
  ++  ca-take-update
    |=  =sign:guard
    ~>  %spin.['ca-take-update']
    ^+  ca-core
    ?+    -.sign  ca-core
        %kick
      =.  ca-core  (ca-settle-create [%error %unknown 'channel creation interrupted'])
      (ca-safe-sub &)
        %watch-ack
      ?~  p.sign  ca-core
      %-  (slog leaf+"{<dap.bowl>}: Failed subscription" u.p.sign)
      ca-core
    ::
        %fact
      =*  rail  rail.sign
      ?+  -.rail  ~|(channel-strange-fact+-.rail !!)
        %channel-logs    (ca-apply-logs p.rail)
        %channel-update  (ca-u-channels p.rail)
      ==
    ==
  ::
  ++  ca-take-checkpoint
    |=  =sign:guard
    ~>  %spin.['ca-take-checkpoint']
    ^+  ca-core
    ?+    -.sign  ca-core
        :: only if kicked prematurely
        %kick       ?:(load.net.channel ca-core (ca-safe-sub &))
        %watch-ack
      ?~  p.sign  ca-core
      %-  (slog leaf+"{<dap.bowl>}: Failed partial checkpoint" u.p.sign)
      ca-core
    ::
        %fact
      =*  rail  rail.sign
      ?+    -.rail  ~|(diary-strange-fact+-.rail !!)
          %channel-checkpoint
        (ca-ingest-checkpoint p.rail)
      ==
    ==
  ::
  ++  ca-take-backlog
    |=  =sign:guard
    ~>  %spin.['ca-take-backlog']
    ^+  ca-core
    ?+    -.sign  ca-core
        ::  only hit if kicked prematurely (we %leave after the first %fact)
        %kick  (ca-sync-backlog &)
        %watch-ack
      ?~  p.sign  ca-core
      %-  (slog leaf+"{<dap.bowl>}: Failed backlog" u.p.sign)
      ca-core
    ::
        %fact
      =*  rail  rail.sign
      ?+    -.rail  ~|(diary-strange-fact+-.rail !!)
          %channel-checkpoint
        (ca-ingest-backlog p.rail)
      ==
    ==
  ::
  ++  ca-ingest-checkpoint
    |=  chk=u-checkpoint:c
    ~>  %spin.['ca-ingest-checkpoint']
    ^+  ca-core
    =.  load.net.channel  &
    =.  ca-core  (ca-apply-checkpoint chk &)
    =.  ca-core  (ca-start-updates |)
    =.  ca-core  (ca-fetch-contacts chk)
    =.  ca-core  (ca-sync-backlog |)
    =/  wire  (weld ca-area /checkpoint)
    (unsubscribe wire [ship.nest server])
  ::
  ++  ca-fetch-contacts
    |=  chk=u-checkpoint:c
    ~>  %spin.['ca-fetch-contacts']
    =/  authors=(list author:c)
      %~  tap  in  %-  sy
      %+  murn  ~(val by posts.chk)
      |=  up=(may:c v-post:c)
      ?:  ?=(%| -.up)  ~
      `author.up
    (ca-heed authors)
  ::
  ++  ca-apply-checkpoint
    |=  [chk=u-checkpoint:c send=?]
    ~>  %spin.['ca-apply-checkpoint']
    =^  changed  order.channel  (apply-rev:c order.channel order.chk)
    =?  ca-core  &(changed send)  (ca-response %order +.order.channel)
    =^  changed  view.channel  (apply-rev:c view.channel view.chk)
    =?  ca-core  &(changed send)  (ca-response %view +.view.channel)
    =^  changed  sort.channel  (apply-rev:c sort.channel sort.chk)
    =?  ca-core  &(changed send)  (ca-response %sort +.sort.channel)
    =^  changed  perm.channel  (apply-rev:c perm.channel perm.chk)
    =?  ca-core  &(changed send)  (ca-response %perm +.perm.channel)
    =^  changed  meta.channel  (apply-rev:c meta.channel meta.chk)
    =?  ca-core  &(changed send)  (ca-response %meta +.meta.channel)
    =/  old  posts.channel
    =.  posts.channel
      ((uno:mo-v-posts:c posts.channel posts.chk) ca-apply-may-post)
    =.  count.channel  count.chk
    =?  ca-core  &(send !=(old posts.channel))
      %+  ca-response  %posts
      %+  gas:on-posts:c  *posts:c
      %+  murn  (turn (tap:on-v-posts:c posts.chk) head)
      |=  id=id-post:c
      ^-  (unit [id-post:c (may:c post:c)])
      =/  post  (got:on-v-posts:c posts.channel id)
      =/  old   (get:on-v-posts:c old id)
      ?:  =(old `post)  ~
      %+  some  id
      ?:  ?=(%| -.post)  post
      &+(uv-post-4:utils +.post)
    ca-core
  ::
  ++  ca-sync-backlog
    |=  delay=?
    ~>  %spin.['ca-sync-backlog']
    =/  checkpoint-start  (pry:on-v-posts:c posts.channel)
    ?~  checkpoint-start  ca-core
    %.  delay
    %^  safe-watch  (weld ca-area /backlog)  [ship.nest server]
    %+  welp
      /[kind.nest]/[name.nest]/checkpoint/time-range
    ~|  `*`key.u.checkpoint-start
    /(scot:h136 %da *@da)/(scot:h136 %da key.u.checkpoint-start)
  ::
  ++  ca-ingest-backlog
    |=  chk=u-checkpoint:c
    ~>  %spin.['ca-ingest-backlog']
    =.  ca-core  (ca-apply-checkpoint chk |)
    =/  wire  (weld ca-area /backlog)
    (unsubscribe wire [ship.nest server])
  ::
  ++  ca-apply-logs
    |=  =log:c
    ~>  %spin.['ca-apply-logs']
    ^+  ca-core
    %+  roll  (tap:log-on:c log)
    |=  [[=time =u-channel:c] ca=_ca-core]
    (ca-u-channels:ca time u-channel)
  ::
  ::  +ca-u-* functions ingest updates and execute them
  ::
  ::    often this will modify the state and emit a "response" to our
  ::    own subscribers.  it may also emit unreads.
  ::
  ++  ca-u-channels
    |=  [=time =u-channel:c]
    ~>  %spin.['ca-u-channels']
    ?>  ca-from-host
    ^+  ca-core
    =?  last-updated.channel  ?=(%post -.u-channel)
      =/  id  id.u-channel
      =-  (put:updated-on:c - time id.u-channel)
      ::  delete old entry so we don't have two entries for the same post
      %+  gas:updated-on:c  *last-updated:c
      %+  murn
        (tap:updated-on:c last-updated.channel)
      |=  [=^time =id-post:c]
      ?:  =(id id-post)  ~
      `[time id-post]
    ?-    -.u-channel
        %create
      ?.  =(0 rev.perm.channel)  ca-core
      =.  +.perm.channel  perm.u-channel
      (ca-response %create perm.u-channel)
    ::
        %order
      =^  changed  order.channel  (apply-rev:c order.channel +.u-channel)
      ?.  changed  ca-core
      (ca-response %order +.order.channel)
    ::
        %view
      =^  changed  view.channel  (apply-rev:c view.channel +.u-channel)
      ?.  changed  ca-core
      (ca-response %view +.view.channel)
    ::
        %sort
      =^  changed  sort.channel  (apply-rev:c sort.channel +.u-channel)
      ?.  changed  ca-core
      (ca-response %sort +.sort.channel)
    ::
        %perm
      =^  changed  perm.channel  (apply-rev:c perm.channel +.u-channel)
      ?.  changed  ca-core
      (ca-response %perm +.perm.channel)
    ::
        %meta
      =^  changed  meta.channel  (apply-rev:c meta.channel +.u-channel)
      ?.  changed  ca-core
      (ca-response %meta +.meta.channel)
    ::
        %post
      =/  old  posts.channel
      =.  ca-core  (ca-u-post id.u-channel u-post.u-channel)
      =?  ca-core  !=(old posts.channel)  ca-give-unread
      ca-core
    ==
  ::
  ++  ca-u-post
    |=  [=id-post:c =u-post:c]
    ~>  %spin.['ca-u-post']
    ^+  ca-core
    =/  post  (get:on-v-posts:c posts.channel id-post)
    ::  never update already-deleted posts
    ::
    ?:  ?=([~ %| *] post)  ca-core
    ?:  ?=(%set -.u-post)
      =?  recency.remark.channel  ?=(%& -.post.u-post)
        (max recency.remark.channel id-post)
      =?  ca-core  ?&  ?=(%& -.post.u-post)
                       ?=(~ post)
                   ==
        ::  only send activity events for new posts
        (on-post:ca-activity +.post.u-post)
      ?~  post
        =/  post=(may:c post:c)
          ?-  -.post.u-post
            %&  &+(uv-post-4:utils +.post.u-post)
            %|  post.u-post
          ==
        =?  ca-core  ?=(%& -.post.u-post)
          (ca-heed ~[author.post.u-post])
        =.  posts.channel  (put:on-v-posts:c posts.channel id-post post.u-post)
        =.  count.channel
          %+  max  count.channel
          ?-  -.post.u-post
            %&  seq.post.u-post
            %|  seq.post.u-post
          ==
        =?  pending.channel  ?=(%& -.post.u-post)
          =/  =client-id:c
            :_  sent.post.u-post
            (get-author-ship:utils author.post.u-post)
          pending.channel(posts (~(del by posts.pending.channel) client-id))
        (ca-response %post id-post %set post)
      ::
      ?:  ?=(%| -.post.u-post)
        =.  ca-core  (on-post-delete:ca-activity +.u.post)
        =.  posts.channel  (put:on-v-posts:c posts.channel id-post post.u-post)
        (ca-response %post id-post %set post.u-post)
      ::
      =.  ca-core  (ca-heed ~[author.post.u-post])
      =*  old  +.u.post
      =*  new  +.post.u-post
      =/  merged  (ca-apply-post id-post old new)
      ?:  =(merged old)  ca-core
      =.  posts.channel  (put:on-v-posts:c posts.channel id-post &+merged)
      (ca-response %post id-post %set &+(uv-post-4:utils merged))
    ::
    ?~  post
      =.  diffs.future.channel
        ::  if the item affected by the update is not in the window we
        ::  care about, ignore it. otherwise, put it in the pending
        ::  diffs set.
        ::
        ?.  (~(has as:sparse window.future.channel) id-post)
          diffs.future.channel
        (~(put ju diffs.future.channel) id-post u-post)
      ca-core
    ::
    ?-    -.u-post
        %reply
      (ca-u-reply id-post +.u.post id.u-post u-reply.u-post)
    ::
        %reacts
      =.  ca-core  (ca-heed ~(tap in ~(key by reacts.u.post)))
      =/  merged  (ca-apply-reacts reacts.u.post reacts.u-post)
      ?:  =(merged reacts.u.post)  ca-core
      =.  ca-core
        %^  on-post-react:ca-activity
            +.u.post
          (uv-reacts:utils merged)
        (uv-reacts:utils reacts.u.post)
      =.  posts.channel
        (put:on-v-posts:c posts.channel id-post u.post(reacts merged))
      (ca-response %post id-post %reacts (uv-reacts:utils merged))
    ::
        %essay
      =.  ca-core  (ca-heed ~[author.u.post])
      =^  changed  +>.u.post  (apply-rev:c +>.u.post +.u-post)
      ?.  changed  ca-core
      =.  posts.channel  (put:on-v-posts:c posts.channel id-post u.post)
      (ca-response %post id-post %essay +>+.u.post)
    ==
  ::
  ++  ca-heed
    |=  authors=(list author:c)
    ~>  %spin.['ca-heed']
    %^    emit
        %pass
      /contacts/heed
    :*  %agent
        [our.bowl %contacts]
        %poke
        contact-action-0+[%heed (turn authors get-author-ship:utils)]
    ==
  ++  ca-u-reply
    |=  [=id-post:c post=v-post:c =id-reply:c =u-reply:c]
    ~>  %spin.['ca-u-reply']
    ^+  ca-core
    |^
    =/  reply  (get:on-v-replies:c replies.post id-reply)
    ::  never update already-deleted replies
    ::
    ?:  ?=([~ %| *] reply)  ca-core
    ?:  ?=(%set -.u-reply)
      ?~  reply
        =/  reply=(may:c reply:c)
          ?:  ?=(%| -.reply.u-reply)  reply.u-reply
          &+(uv-reply-4:utils id-post +.reply.u-reply)
        =?  ca-core  ?=(%& -.reply.u-reply)
          (on-reply:ca-activity post +.reply.u-reply)
        =?  pending.channel  ?=(%& -.reply.u-reply)
          =/  reply-essay  +>+.reply.u-reply
          =/  =client-id:c
            :_  sent.reply-essay
            (get-author-ship:utils author.reply-essay)
          =/  new-replies  (~(del by replies.pending.channel) [id-post client-id])
          pending.channel(replies new-replies)
        (put-reply reply.u-reply %set reply)
      ::
      ?:  ?=(%| -.reply.u-reply)
        =.  ca-core
          (on-reply-delete:ca-activity post +.u.reply)
        (put-reply reply.u-reply %set reply.u-reply)
      =*  old  u.reply
      =*  new  reply.u-reply
      =/  merged  (ca-apply-reply id-reply old new)
      ?>  ?=(%& -.merged)
      ?:  =(merged old)  ca-core
      =.  ca-core  (ca-heed ~[author.new])
      (put-reply merged %set &+(uv-reply-4:utils id-post +.merged))
    ::  reacts
    ::
    ?~  reply  ca-core
    =.  ca-core  (ca-heed ~(tap in ~(key by reacts.u.reply)))
    =/  merged  (ca-apply-reacts reacts.u.reply reacts.u-reply)
    ?:  =(merged reacts.u.reply)  ca-core
    =.  ca-core
      %:  on-reply-react:ca-activity
        post
        +.u.reply
        (uv-reacts:utils merged)
        (uv-reacts:utils reacts.u.reply)
      ==
    (put-reply u.reply(reacts merged) %reacts (uv-reacts:utils merged))
    ::
    ::  put a reply into a post by id
    ::
    ++  put-reply
      |=  [reply=(may:c v-reply:c) =r-reply:c]
      ~>  %spin.['put-reply']
      ^+  ca-core
      =/  post  (get:on-v-posts:c posts.channel id-post)
      ?~  post  ca-core
      ?:  ?=(%| -.u.post)  ca-core
      =?  recency.remark.channel  ?=(%& -.reply)
        (max recency.remark.channel id-reply)
      =?  unread-threads.remark.channel
          ?&  ?=(%& -.reply)
              !=(our.bowl (get-author-ship:utils author.reply))
              (gth id-reply last-read.remark.channel)
          ==
        (~(put in unread-threads.remark.channel) id-post)
      =.  replies.u.post  (put:on-v-replies:c replies.u.post id-reply reply)
      =.  posts.channel  (put:on-v-posts:c posts.channel id-post u.post)
      =/  meta=reply-meta:c  (get-reply-meta:utils +.u.post)
      (ca-response %post id-post %reply id-reply meta r-reply)
    --
  ::
  ::  +ca-apply-* functions apply new copies of data to old copies,
  ::  keeping the most recent versions of each sub-piece of data
  ::
  ++  ca-apply-may-post
    |=  [=id-post:c old=(may:c v-post:c) new=(may:c v-post:c)]
    ~>  %spin.['ca-apply-may-post']
    ^-  (may:c v-post:c)
    ?:  ?=(%| -.old)  old
    ?:  ?=(%| -.new)  new
    &+(ca-apply-post id-post +.old +.new)
  ::
  ++  ca-apply-post
    |=  [=id-post:c old=v-post:c new=v-post:c]
    ~>  %spin.['ca-apply-post']
    ^-  v-post:c
    %_  old
      replies  (ca-apply-replies replies.old replies.new)
      reacts   (ca-apply-reacts reacts.old reacts.new)
      +        +:(apply-rev:c +.old +.new)
    ==
  ::
  ++  ca-apply-reacts
    |=  [old=v-reacts:c new=v-reacts:c]
    ~>  %spin.['ca-apply-reacts']
    ^-  v-reacts:c
    %-  (~(uno by old) new)
    |=  [* a=(rev:c (unit react:c)) b=(rev:c (unit react:c))]
    =/  [changed=? rac=(rev:c (unit react:c))]
      (apply-rev:c a b)
    ?.  changed  rac
    ::  if the received react is a shortcode, sanitize it into its unicode.
    ::  (ones in state were already migrated, and channels-server sanitizes
    ::  on-ingress too... but old servers might not!)
    ::
    (react:recover-emoji:utils rac)
  ::
  ++  ca-apply-replies
    |=  [old=v-replies:c new=v-replies:c]
    ~>  %spin.['ca-apply-replies']
    ((uno:mo-v-replies:c old new) ca-apply-reply)
  ::
  ++  ca-apply-reply
    |=  [=id-reply:c old=(may:c v-reply:c) new=(may:c v-reply:c)]
    ~>  %spin.['ca-apply-reply']
    ^-  (may:c v-reply:c)
    ?:  ?=(%| -.old)  old
    ?:  ?=(%| -.new)  new
    %=  old
      reacts  (ca-apply-reacts reacts.old reacts.new)
      +>      +>.new
    ==
  ::
  ::  give a "response" to our subscribers
  ::
  ++  ca-response
    |=  =r-channel:c
    ~>  %spin.['ca-response']
    ::  every content change funnels through here, so this is the one
    ::  place the index has to be told about
    ::
    =.  ca-core  (ca-index r-channel)
    =/  r-channels-10=r-channels:v10:cv
      [nest r-channel]
    =.  ca-core
      %^  give  %fact
        ~[/v4 v4+ca-area]
      channel-response-5+r-channels-10
    =+  r-channel-9=(v9:r-channel:v10:ccv r-channel)
    =/  r-channels-9
      [nest r-channel-9]
    =.  ca-core
      %^  give  %fact
        ~[/v3 v3+ca-area]
      channel-response-4+r-channels-9
    =.  ca-core
      %^  give  %fact
        ~[/v2 v2+ca-area]
      =/  rc=r-channels:v8:cv
        (v8:r-channels:v9:ccv r-channels-9)
      channel-response-3+rc
    ::
    ::  omit %meta response in previous versions
    ?:  ?=(%meta -.r-channel-9)  ca-core
    =.  ca-core
      %^  give  %fact
        ~[/v1 v1+ca-area]
      channel-response-2+(v7:r-channels:v9:ccv r-channels-9)
    =;  r-simple=r-channels-simple-post:v7:cv
      %^  give  %fact
        ~[/ ca-area /v0 v0+ca-area]
      channel-response+r-simple
    =*  r-channel  r-channel-9
    :-  nest
    ?+    r-channel  r-channel
        [%posts *]
      r-channel(posts (s-posts-1:utils posts.r-channel))
    ::
        [%post * %set *]
      ^-  r-channel-simple-post:v7:cv
      ?:  ?=(%| -.post.r-post.r-channel)
        r-channel(post.r-post ~)
      r-channel(post.r-post `(s-post-1:utils +.post.r-post.r-channel))
    ::
        [%post * %reply * * %set *]
      ^-  r-channel-simple-post:v7:cv
      %=    r-channel
          ::
          reply.r-reply.r-post
        ?:  ?=(%| -.reply.r-reply.r-post.r-channel)  ~
        `(s-reply-1:utils +.reply.r-reply.r-post.r-channel)
        ::
          reply-meta.r-post
        (v7:reply-meta:v9:ccv reply-meta.r-post.r-channel)
      ==
    ::
        [%post * %reply * * %reacts *]
      %=    r-channel
          ::
          reply-meta.r-post
        (v7:reply-meta:v9:ccv reply-meta.r-post.r-channel)
        ::
          reacts.r-reply.r-post
        (v7:reacts:v9:ccv reacts.r-reply.r-post.r-channel)
      ==
    ::
        [%post * %reacts *]
      r-channel(reacts.r-post (v7:reacts:v9:ccv reacts.r-post.r-channel))
    ::
        [%post id-post:c %essay *]
      r-channel(essay.r-post (v7:essay:v9:ccv essay.r-post.r-channel))
    ::
        [%pending client-id:c %post *]
      %=    r-channel
          essay.r-pending
        (v7:essay:v9:ccv essay.r-pending.r-channel)
      ==
    ::
        [%pending client-id:c %reply *]
      %=    r-channel
          ::
          reply-meta.r-pending
        (v7:reply-meta:v9:ccv reply-meta.r-pending.r-channel)
        ::
          memo.r-pending
        (v7:memo:v9:ccv memo.r-pending.r-channel)
      ==
    ==
  ::
  ::  produce an up-to-date unread state
  ::
  ++  ca-unread
    ~>  %spin.['ca-unread']
    ^-  unread:c
    :-  recency.remark.channel
    =/  unreads
      %+  skim
        %-  bap:on-v-posts:c
        (lot:on-v-posts:c posts.channel `last-read.remark.channel ~)
      |=  [tim=time post=(may:c v-post:c)]
      ?&  ?=(%& -.post)
          !=((get-author-ship:utils author.post) our.bowl)
      ==
    =/  count  (lent unreads)
    =/  unread=(unit [id-post:c @ud])
      ::TODO  in the ~ case, we could traverse further up, to better handle
      ::      cases where the most recent message was deleted.
      ?~  unreads  ~
      (some -:(rear unreads) count)
    ::  now do the same for all unread threads
    ::
    =/  [sum=@ud threads=(map id-post:c [id-reply:c @ud])]
      %+  roll  ~(tap in unread-threads.remark.channel)
      |=  [id=id-post:c sum=@ud threads=(map id-post:c [id-reply:c @ud])]
      =/  parent             (get:on-v-posts:c posts.channel id)
      ?~  parent             [sum threads]
      ?:  ?=(%| -.u.parent)  [sum threads]
      =/  unreads
        %+  skim
          %-  bap:on-v-replies:c
          (lot:on-v-replies:c replies.u.parent `last-read.remark.channel ~)
        |=  [tim=time reply=(may:c v-reply:c)]
        ?&  ?=(%& -.reply)
            !=((get-author-ship:utils author.reply) our.bowl)
        ==
      =/  count=@ud  (lent unreads)
      :-  (add sum count)
      ?~  unreads  threads
      (~(put by threads) id -:(rear unreads) count)
    [(add count sum) unread threads]
  ::
  ::  handle scries
  ::
  ++  ca-peek
    |=  [=(pole knot) ver=?(%v0 %v1 %v2 %v3 %v4 %v5)]
    ~>  %spin.['ca-peek']
    ^-  (unit (unit rail))
    ?+    pole  [~ ~]
    ::
        [%posts rest=*]
      ?:  ?=(%v0 ver)  (ca-peek-posts-0 rest.pole)
      (ca-peek-posts rest.pole ver)
    ::
        [%perm ~]        ``channel-perm++.perm.channel
    ::
        [%search %bounded kind=?(%text %mention) from=@ tries=@ nedl=@ ~]
      :+  ~  ~
      =;  =scam:v10:cv
        ?-  ver
          ?(%v0 %v1 %v2)  channel-scam+`scam:v7:cv`(v7:scam:v10:ccv scam)
          %v3  channel-scam-2+`scam:v8:cv`(v8:scam:v10:ccv scam)
          %v4  channel-scam-3+`scam:v9:cv`(v9:scam:v10:ccv scam)
          %v5  channel-scam-4+`scam:v10:cv`scam
        ==
      %^    ?-  kind.pole
              %text     text:tries-bound:ca-search
              %mention  mention:tries-bound:ca-search
            ==
          ?:  =(%$ from.pole)  ~
          `(slav %ud from.pole)
        (slav %ud tries.pole)
      ?-  kind.pole
        %text     (fall (slaw %t nedl.pole) nedl.pole)
        %mention  (slav %p nedl.pole)
      ==
    ::
        [%search %text skip=@ count=@ nedl=@ ~]
      :+  ~  ~
      =;  =scan:v10:cv
        ?-  ver
          ?(%v0 %v1 %v2)  channel-scan+`scan:v7:cv`(v7:scan:v10:ccv scan)
          %v3  channel-scan-2+`scan:v8:cv`(v8:scan:v10:ccv scan)
          %v4  channel-scan-3+`scan:v9:cv`(v9:scan:v10:ccv scan)
          %v5  channel-scan-4+`scan:v10:cv`scan
        ==
      %^    text:hits-bound:ca-search
          (slav %ud skip.pole)
        (slav %ud count.pole)
      (fall (slaw %t nedl.pole) nedl.pole)
    ::
        [%search %mention skip=@ count=@ nedl=@ ~]
      :+  ~  ~
      =;  =scan:v10:cv
        ?-  ver
          ?(%v0 %v1 %v2)  channel-scan+`scan:v7:cv`(v7:scan:v10:ccv scan)
          %v3  channel-scan-2+`scan:v8:cv`(v8:scan:v10:ccv scan)
          %v4  channel-scan-3+`scan:v9:cv`(v9:scan:v10:ccv scan)
          %v5  channel-scan-4+`scan:v10:cv`scan
        ==
      %^    mention:hits-bound:ca-search
          (slav %ud skip.pole)
        (slav %ud count.pole)
      (slav %p nedl.pole)
    ==
  ::
  ++  give-posts-0
    |=  [mode=?(%outline %post) ls=(list [time (may:c v-post:c)])]
    ~>  %spin.['give-posts-0']
    ^-  (unit (unit rail))
    =/  posts=v-posts:c  (gas:on-v-posts:c *v-posts:c ls)
    =;  paged-posts=paged-simple-posts:v7:cv
      ``channel-simple-posts+paged-posts
    ?:  =(0 (lent ls))  [*simple-posts:v7:cv ~ ~ 0]
    =/  posts=simple-posts:v7:cv
      ?:  =(%post mode)  (suv-posts-1:utils posts)
      (suv-posts-without-replies-1:utils posts)
    =/  newer=(unit time)
      =/  more  (tab:on-v-posts:c posts.channel `-:(rear ls) 1)
      ?~(more ~ `-:(head more))
    =/  older=(unit time)
      =/  more  (bat:mo-v-posts:c posts.channel `-:(head ls) 1)
      ?~(more ~ `-:(head more))
    :*  posts
        newer
        older
        (wyt:on-v-posts:c posts.channel)
    ==
  ::
  ++  give-posts
    |=  $:  mode=?(%outline %post)
            version=?(%v1 %v2 %v3 %v4 %v5)
            ls=(list [time (may:c v-post:c)])
        ==
    ~>  %spin.['give-posts']
    =/  posts=v-posts:c  (gas:on-v-posts:c *v-posts:c ls)
    =/  newer=(unit time)
      ?~  ls  ~
      =/  more  (tab:on-v-posts:c posts.channel `-:(rear ls) 1)
      ?~(more ~ `-:(head more))
    =/  older=(unit time)
      ?~  ls  ~
      =/  more  (bat:mo-v-posts:c posts.channel `-:(head ls) 1)
      ?~(more ~ `-:(head more))
    =/  count  (wyt:on-v-posts:c posts.channel)
    ?-  version
        %v1
      =;  =paged-posts:v1:cv
        ``channel-posts+paged-posts
      :_  [newer older count]
      ?:  =(%post mode)  (uv-posts:utils posts)
      (uv-posts-without-replies:utils posts)
    ::
        %v2
      =;  =paged-posts:v7:cv
        ``channel-posts-2+paged-posts
      :_  [newer older count]
      ?:  =(%post mode)  (uv-posts-1:utils posts)
      (uv-posts-without-replies-1:utils posts)
    ::
        %v3
      =;  =paged-posts:v8:cv
        ``channel-posts-3+paged-posts
      :_  [newer older (wyt:on-v-posts:c posts.channel)]
      ?:  =(%post mode)  (uv-posts-2:utils posts)
      (uv-posts-without-replies-2:utils posts)
    ::
        %v4
      =;  =paged-posts:v9:cv
        ``channel-posts-4+paged-posts
      =/  latest=@ud
        ?~  latest=(ram:on-v-posts:c posts.channel)  0
        ?-  -.val.u.latest
          %&  seq.val.u.latest
          %|  seq.val.u.latest
        ==
      :_  [newer older latest (wyt:on-v-posts:c posts.channel)]
      ?:  =(%post mode)  (uv-posts-3:utils posts)
      (uv-posts-without-replies-3:utils posts)
    ::
        %v5
      =;  =paged-posts:v10:cv
        ``channel-posts-5+paged-posts
      =/  latest=@ud
        ?~  latest=(ram:on-v-posts:c posts.channel)  0
        ?-  -.val.u.latest
          %&  seq.val.u.latest
          %|  seq.val.u.latest
        ==
      :_  [newer older latest (wyt:on-v-posts:c posts.channel)]
      ?:  =(%post mode)  (uv-posts-4:utils posts)
      (uv-posts-without-replies-4:utils posts)
    ==
  ++  ca-peek-posts-0
    |=  =(pole knot)
    ~>  %spin.['ca-peek-posts-0']
    ^-  (unit (unit rail))
    =*  on   on-v-posts:c
    ?+    pole  [~ ~]
        [%newest count=@ mode=?(%outline %post) ~]
      =/  count  (slav %ud count.pole)
      =/  ls     (top:mo-v-posts:c posts.channel count)
      (give-posts-0 mode.pole ls)
    ::
        [%older start=@ count=@ mode=?(%outline %post) ~]
      =/  count  (slav %ud count.pole)
      =/  start  (slav %ud start.pole)
      =/  ls     (bat:mo-v-posts:c posts.channel `start count)
      (give-posts-0 mode.pole ls)
    ::
        [%newer start=@ count=@ mode=?(%outline %post) ~]
      =/  count  (slav %ud count.pole)
      =/  start  (slav %ud start.pole)
      =/  ls     (tab:on posts.channel `start count)
      (give-posts-0 mode.pole ls)
    ::
        [%around time=@ count=@ mode=?(%outline %post) ~]
      =/  count  (slav %ud count.pole)
      =/  time  (slav %ud time.pole)
      =/  older  (bat:mo-v-posts:c posts.channel `time count)
      =/  newer  (tab:on posts.channel `time count)
      =/  post   (get:on posts.channel time)
      =/  posts
          ?~  post  (welp older newer)
          (welp (snoc older [time u.post]) newer)
      (give-posts-0 mode.pole posts)
    ::
        [%post time=@ ~]
      =/  time  (slav %ud time.pole)
      =/  post  (get:on posts.channel time)
      ?~  post  ~
      ?:  ?=(%| -.u.post)  `~
      ``channel-simple-post+(suv-post:utils +.u.post)
    ::
        [%post %id time=@ %replies rest=*]
      =/  time  (slav %ud time.pole)
      =/  post  (get:on posts.channel `@da`time)
      ?~  post  ~
      ?:  ?=(%| -.u.post)  `~
      (ca-peek-replies-0 id.u.post replies.u.post rest.pole)
    ==
  ::
  ++  ca-peek-posts
    |=  [=(pole knot) version=?(%v1 %v2 %v3 %v4 %v5)]
    ~>  %spin.['ca-peek-posts']
    ^-  (unit (unit rail))
    =*  on   on-v-posts:c
    =*  mo   mo-v-posts:c
    ?+    pole  [~ ~]
        [%newest count=@ mode=?(%outline %post) ~]
      =/  count  (slav %ud count.pole)
      %^  give-posts  mode.pole  version
      (top:mo-v-posts:c posts.channel count)
    ::
        [%older start=@ count=@ mode=?(%outline %post) ~]
      =/  count  (slav %ud count.pole)
      =/  start  (slav %ud start.pole)
      %^  give-posts  mode.pole  version
      (bat:mo-v-posts:c posts.channel `start count)
    ::
        [%newer start=@ count=@ mode=?(%outline %post) ~]
      =/  count  (slav %ud count.pole)
      =/  start  (slav %ud start.pole)
      %^  give-posts  mode.pole  version
      (tab:on posts.channel `start count)
    ::
        [%around time=@ count=@ mode=?(%outline %post) ~]
      =/  count  (slav %ud count.pole)
      =/  time  (slav %ud time.pole)
      =/  older  (bat:mo-v-posts:c posts.channel `time count)
      =/  newer  (tab:on posts.channel `time count)
      %^  give-posts  mode.pole  version
      ?~  post=(get:on posts.channel time)  (welp older newer)
      (welp (snoc older [time u.post]) newer)
    ::
        [%changes start=@ end=@ after=@ ~]
      =/  start=id-post:c
        ?^  tim=(slaw %da start.pole)  u.tim
        (slav %ud start.pole)
      =/  end=id-post:c
        ?^  tim=(slaw %da end.pole)  u.tim
        (slav %ud end.pole)
      =/  after=id-post:c
        ?^  tim=(slaw %da after.pole)  u.tim
        (slav %ud after.pole)
      =;  posts=v-posts:c
        =/  newer
          ?~  newer=(tab:on-v-posts:c posts.channel `end 1)
            ~
          `key:(head newer)
        =/  older
          ?~  older=(bat:mo-v-posts:c posts.channel `start 1)
            ~
          `key:(head older)
        =/  count  (wyt:on-v-posts:c posts)
        =/  latest=@ud
          ?~  latest=(ram:on-v-posts:c posts.channel)  0
          ?-  -.val.u.latest
            %&  seq.val.u.latest
            %|  seq.val.u.latest
          ==
        ?-  version
        ::
            %v1
          =/  =paged-posts:v1:cv
            [(uv-posts:utils posts) newer older count]
          ``channel-posts+paged-posts
        ::
            %v2
            =/  =paged-posts:v7:cv
              [(uv-posts-1:utils posts) newer older count]
            ``channel-posts-2+paged-posts
        ::
            %v3
            =/  =paged-posts:v8:cv
              [(uv-posts-2:utils posts) newer older count]
            ``channel-posts-3+paged-posts
        ::
            %v4
            =/  =paged-posts:v9:cv
              [(uv-posts-3:utils posts) newer older latest count]
            ``channel-posts-4+paged-posts
        ::
            %v5
            =/  =paged-posts:v10:cv
              [(uv-posts-4:utils posts) newer older latest count]
            ``channel-posts-5+paged-posts
        ==
      ::  walk both posts and logs, in chronological order, newest-first,
      ::  until we accumulate the desired amount of results
      ::
      ::NOTE  would manually walk the tree, but logic gets rather confusing,
      ::      so we just eat the conversion overhead here
      =/  posts  (lot:on-v-posts:c posts.channel `(sub start 1) `(add end 1))
      =/  updated  (tap:updated-on:c (lot:updated-on:c last-updated.channel `after ~))
      %-  (log |.("posts: {<(lent posts)>}"))
      %-  (log |.("updated: {<(lent updated)>}"))
      %-  (log |.("start: {<start>}"))
      %-  (log |.("end: {<end>}"))
      =|  out=v-posts:c
      |-  ^+  out
      ::  no posts in this range
      ?~  posts  ~
      ::  no changes after this point
      ?~  updated  out
      =*  changed  val.i.updated
      %-  (log |.("changed post: {<changed>}"))
      %-  (log |.("  gte start: {<(gte changed start)>}"))
      %-  (log |.("  lte end: {<(lte changed end)>}"))
      ::  if the post is not in our subset, skip
      ?~  post=(get:on-v-posts:c posts changed)
        $(updated t.updated)
      =.  out  (put:on-v-posts:c out changed u.post)
      $(updated t.updated)
    ::
        [%range start=@ end=@ mode=?(%outline %post) ~]
      ::TODO  support @da format in path for id (or timestamp) ranges?
      =/  start=@ud
        ?:  =(%$ start.pole)  1
        (slav %ud start.pole)
      =/  end=@ud
        ?.  =(%$ end.pole)
          (slav %ud end.pole)
        ?~  latest=(ram:on posts.channel)  1
        ?-  -.val.u.latest
          %&  seq.val.u.latest
          %|  seq.val.u.latest
        ==
      %-  give-posts
      :+  mode.pole  version
      ::  queries near end more common, so we make a newest-first list,
      ::  and walk it "backwards" until we extract our desired range
      ::
      =/  posts=(list [id-post:c p=(may:c v-post:c)])
        ::  if no end was specified, we know we just take from the end,
        ::  so only listify the max amount of msgs we might process.
        ::  (this assumes sequence nrs increment parallel to post ids!)
        ::
        ?:  =(%$ end.pole)
          (bat:mo posts.channel ~ +((sub end start)))
        (bap:on posts.channel)
      =|  out=(list [id-post:c (may:c v-post:c)])
      |-
      ?~  posts  ~
      =/  seq=@ud
        ?-  -.p.i.posts
          %&  seq.p.i.posts
          %|  seq.p.i.posts
        ==
      ?:  (gth seq end)    $(posts t.posts)
      ?:  &(!=(0 seq) (lth seq start))  ~  ::  done
      [i.posts $(posts t.posts)]
    ::
        [%post time=@ ~]
      =/  time  (slav %ud time.pole)
      =/  post  (get:on posts.channel time)
      ?~  post  ~
      ?:  ?=(%| -.u.post)  `~
      ?-  version
        %v1  ``channel-post+`post:v1:cv`(uv-post:utils +.u.post)
        %v2  ``channel-post-2+`post:v7:cv`(uv-post-1:utils +.u.post)
        %v3  ``channel-post-3+`post:v8:cv`(uv-post-2:utils +.u.post)
        %v4  ``channel-post-4+`post:v9:cv`(uv-post-3:utils +.u.post)
        %v5  ``channel-post-5+`post:v10:cv`(uv-post-4:utils +.u.post)
      ==
    ::
        [%post %id time=@ %replies rest=*]
      =/  time  (slav %ud time.pole)
      =/  post  (get:on posts.channel `@da`time)
      ?~  post  ~
      ?:  ?=(%| -.u.post)  `~
      (ca-peek-replies id.u.post replies.u.post rest.pole version)
    ==
  ::
  ++  ca-peek-replies-0
    |=  [parent-id=id-post:c replies=v-replies:c =(pole knot)]
    ~>  %spin.['ca-peek-replies-0']
    ^-  (unit (unit rail))
    =*  on   on-v-replies:c
    ?+    pole  [~ ~]
        [%all ~]
      ``channel-simple-replies+(suv-replies-1:utils parent-id replies)
        [%newest count=@ ~]
      =/  count  (slav %ud count.pole)
      =/  reply-map  (gas:on *v-replies:c (top:mo-v-replies:c replies count))
      ``channel-simple-replies+(suv-replies-1:utils parent-id reply-map)
    ::
        [%older start=@ count=@ ~]
      =/  count  (slav %ud count.pole)
      =/  start  (slav %ud start.pole)
      =/  reply-map  (gas:on *v-replies:c (bat:mo-v-replies:c replies `start count))
      ``channel-simple-replies+(suv-replies-1:utils parent-id reply-map)
    ::
        [%newer start=@ count=@ ~]
      =/  count  (slav %ud count.pole)
      =/  start  (slav %ud start.pole)
      =/  reply-map  (gas:on *v-replies:c (tab:on replies `start count))
      ``channel-simple-replies+(suv-replies-1:utils parent-id reply-map)
    ::
        [%reply %id time=@ ~]
      =/  time  (slav %ud time.pole)
      =/  reply  (get:on-v-replies:c replies `@da`time)
      ?~  reply  ~
      ?:  ?=(%| -.u.reply)  `~
      ``channel-simple-reply+`simple-reply:v7:cv`(suv-reply-1:utils parent-id +.u.reply)
    ==
  ::
  ++  ca-peek-replies
    |=  [parent-id=id-post:c replies=v-replies:c =(pole knot) version=?(%v1 %v2 %v3 %v4 %v5)]
    ~>  %spin.['ca-peek-replies']
    ^-  (unit (unit rail))
    =*  on   on-v-replies:c
    ?:  ?=([%reply %id time=@ ~] pole)
      =/  time  (slav %ud time.pole)
      =/  reply  (get:on-v-replies:c replies `@da`time)
      ?~  reply  ~
      ?:  ?=(%| -.u.reply)  `~
      ?:  ?=(%v1 version)
        ``channel-reply+`reply:v7:cv`(uv-reply-1:utils parent-id +.u.reply)
      ``channel-reply-2+`reply:v8:cv`(uv-reply-2:utils parent-id +.u.reply)
    =;  vr=(unit v-replies:c)
      ?~  vr  [~ ~]
      =*  id  parent-id
      ?-  version
          %v1
        ``channel-replies+`replies:v1:cv`(uv-replies:utils id u.vr)
          %v2
        ``channel-replies-2+`replies:v7:cv`(uv-replies-1:utils id u.vr)
          %v3
        ``channel-replies-3+`replies:v8:cv`(uv-replies-2:utils id u.vr)
          %v4
        ``channel-replies-4+`replies:v9:cv`(uv-replies-3:utils id u.vr)
          %v5
        ``channel-replies-5+`replies:v10:cv`(uv-replies-4:utils id u.vr)
      ==
    ?+    pole  ~
        [%all ~]  `replies
    ::
        [%newest count=@ ~]
      =/  count  (slav %ud count.pole)
      `(gas:on *v-replies:c (top:mo-v-replies:c replies count))
    ::
        [%older start=@ count=@ ~]
      =/  count  (slav %ud count.pole)
      =/  start  (slav %ud start.pole)
      `(gas:on *v-replies:c (bat:mo-v-replies:c replies `start count))
    ::
        [%newer start=@ count=@ ~]
      =/  count  (slav %ud count.pole)
      =/  start  (slav %ud start.pole)
      `(gas:on *v-replies:c (tab:on replies `start count))
    ==
  ::
  ++  ca-search
    |^  |%
        ::NOTE  largely considered deprecated in favor of +tries-bound,
        ::      which (when used sanely) delivers better performance and ux.
        ++  hits-bound  ::  searches until len results
          |%
          ++  mention
            |=  [sip=@ud len=@ud nedl=ship]
            ~>  %spin.['mention']
            ^-  scan:c
            (scour-count sip len %mention nedl)
          ::
          ++  text
            |=  [sip=@ud len=@ud nedl=@t]
            ~>  %spin.['text']
            ^-  scan:c
            (scour-count sip len %text nedl)
          --
        ::
        ++  tries-bound  ::  searches until sum messages searched
          |%
          ++  mention
            |=  [fro=(unit id-post:c) sum=@ud nedl=ship]
            ~>  %spin.['mention']
            ^-  [(unit id-post:c) scan:c]
            (scour-tries fro sum %mention nedl)
          ::
          ++  text
            |=  [fro=(unit id-post:c) sum=@ud nedl=@t]
            ~>  %spin.['text']
            ^-  [(unit id-post:c) scan:c]
            (scour-tries fro sum %text nedl)
          --
        --
    ::
    +$  match-type
      $%  [%mention nedl=ship]
          [%text nedl=@t]
      ==
    ::
    ++  scour-tries
      |=  [from=(unit id-post:c) tries=@ud =match-type]
      ~>  %spin.['scour-tries']
      ?.  (can-search group.perm.channel nest)  [~ ~]
      =*  posts  posts.channel
      =.  posts  (lot:on-v-posts:c posts ~ from)  ::  verified correct
      =|  s=[tries=_tries last=(unit id-post:c) =scan:c]
      =<  [last scan]
      |-  ^+  s
      ?~  posts  s
      ?:  =(0 tries.s)  s
      =.  s  $(posts r.posts)  ::  process latest first
      ?:  =(0 tries.s)  s
      ::
      =.  scan.s
        ?:  ?=(%| -.val.n.posts)  scan.s
        ?.  (match +.val.n.posts match-type)  scan.s
        :_  scan.s
        =/  =simple-post:v10:cv
          (suv-post-without-replies-4:utils +.val.n.posts)
        [%post %& simple-post]
      ::
      =.  scan.s
        ?:  ?=(%| -.val.n.posts)  scan.s
        =*  id-post  id.val.n.posts
        =*  replies  replies.val.n.posts
        |-  ^+  scan.s
        ?~  replies  scan.s
        =.  scan.s  $(replies r.replies)
        ::
        =.  scan.s
          ?:  ?=(%| -.val.n.replies)  scan.s
          ?.  (match-reply +.val.n.replies match-type)  scan.s
          :_  scan.s
          =/  =simple-reply:v10:cv
            (suv-reply-4:utils id-post +.val.n.replies)
          [%reply id-post %& simple-reply]
        ::
        $(replies l.replies)
      ::
      =.  last.s  `key.n.posts
      =.  tries.s  (dec tries.s)
      $(posts l.posts)
    ::
    ++  scour-count
      |=  [skip=@ud len=@ud =match-type]
      ~>  %spin.['scour-count']
      ?.  (can-search group.perm.channel nest)  ~
      =*  posts  posts.channel
      ?>  (gth len 0)
      =+  s=[skip=skip len=len *=scan:c]
      =-  (flop scan)
      ::NOTE  yes, walking the tree manually is faster than using built-ins.
      ::      +dop:mo gets closest, but is still slower.
      ::      should re-evaluate the implementation here is mops ever get jets.
      |-  ^+  s
      ?~  posts  s
      ?:  =(0 len.s)  s
      =.  s  $(posts r.posts)
      ?:  =(0 len.s)  s
      ::
      =.  s
        ?:  ?=(%| -.val.n.posts)  s
        ?.  (match +.val.n.posts match-type)  s
        ?:  (gth skip.s 0)
          s(skip (dec skip.s))
        =/  res
          [%post %& (suv-post-without-replies-4:utils +.val.n.posts)]
        s(len (dec len.s), scan [res scan.s])
      ::
      =.  s
        ?:  ?=(%| -.val.n.posts)  s
        (scour-replys s id.val.n.posts replies.val.n.posts match-type)
      ::
      $(posts l.posts)
    ::
    ++  scour-replys
      |=  [s=[skip=@ud len=@ud =scan:c] =id-post:c replies=v-replies:c =match-type]
      ~>  %spin.['scour-replys']
      |-  ^+  s
      ?~  replies  s
      ?:  =(0 len.s)  s
      =.  s  $(replies r.replies)
      ?:  =(0 len.s)  s
      ::
      =.  s
        ?:  ?=(%| -.val.n.replies)  s
        ?.  (match-reply +.val.n.replies match-type)  s
        ?:  (gth skip.s 0)
          s(skip (dec skip.s))
        =/  res
          [%reply id-post %& (suv-reply-4:utils id-post +.val.n.replies)]
        s(len (dec len.s), scan [res scan.s])
      ::
      $(replies l.replies)
    ::
    ++  match
      |=  [post=v-post:c =match-type]
      ~>  %spin.['match']
      ^-  ?
      ?-  -.match-type
        %mention  (match-post-mention nedl.match-type post)
        %text     (match-post-text nedl.match-type post)
      ==
    ::
    ++  match-reply
      |=  [reply=v-reply:c =match-type]
      ~>  %spin.['match-reply']
      ?-  -.match-type
        %mention  (match-story-mention nedl.match-type content.reply)
        %text     (match-story-text nedl.match-type content.reply)
      ==
    ::
    ++  match-post-mention
      |=  [nedl=ship post=v-post:c]
      ~>  %spin.['match-post-mention']
      ^-  ?
      ?:  ?=([%chat %notice ~] kind.post)  |
      (match-story-mention nedl content.post)
    ::
    ++  match-story-mention
      |=  [nedl=ship =story:c]
      ~>  %spin.['match-story-mention']
      %+  lien  story
      |=  =verse:^story
      ?.  ?=(%inline -.verse)  |
      %+  lien  p.verse
      |=  =inline:^story
      ?+  -.inline  |
        %ship                                  =(nedl p.inline)
        ?(%bold %italics %strike %blockquote)  ^$(p.verse p.inline)
      ==
    ::
    ++  match-post-text
      |=  [nedl=@t post=v-post:c]
      ~>  %spin.['match-post-text']
      ^-  ?
      ?:  ?=([%chat %notice ~] kind.post)  |
      ::
      ?~  meta.post
        (match-story-text nedl content.post)
      %+  match-story-text  nedl
      :*  ~[%inline title.u.meta.post]
          ~[%inline description.u.meta.post]
          content.post
      ==
    ::
    ++  match-story-text
      |=  [nedl=@t =story:c]
      ~>  %spin.['match-story-text']
      %+  lien  story
      |=  =verse:^story
      ?.  ?=(%inline -.verse)  |
      %+  lien  p.verse
      |=  =inline:^story
      ?@  inline
        (find nedl inline |)
      ?+  -.inline  |
        ?(%bold %italics %strike %blockquote)  ^$(p.verse p.inline)
        ?(%code %inline-code)                  $(inline p.inline)
        %ship                                  $(inline (scot %p p.inline))
      ::
          %sect
        ?~  p.inline  $(inline '@all')
        $(inline (cat 3 '@' p.inline))
      ::
          %link
        ?|  $(inline p.inline)
        ?&  !=(p.inline q.inline)
            $(inline q.inline)
        ==  ==
      ==
    ::
    ++  find
      |=  [nedl=@t hay=@t case=?]
      ~>  %spin.['find']
      ^-  ?
      =/  nlen  (met 3 nedl)
      =/  hlen  (met 3 hay)
      ?:  (lth hlen nlen)
        |
      =?  nedl  !case
        (cass nedl)
      =/  pos  0
      =/  lim  (sub hlen nlen)
      |-
      ?:  (gth pos lim)
        |
      ?:  .=  nedl
          ?:  case
            (cut 3 [pos nlen] hay)
          (cass (cut 3 [pos nlen] hay))
        &
      $(pos +(pos))
    ::
    ::NOTE  :(cork trip ^cass crip) may be _very slightly_ faster,
    ::      but not enough to matter
    ++  cass
      |=  text=@t
      ~>  %spin.['cass']
      ^-  @t
      %^    run
          3
        text
      |=  dat=@
      ^-  @
      ?.  &((gth dat 64) (lth dat 91))
        dat
      (add dat 32)
    --
  ::
  ::  when we receive an update from the group we're in, check if we
  ::  need to change anything
  ::
  ++  ca-recheck
    |=  sects=(set sect:v0:gv)
    ~>  %spin.['ca-recheck']
    =/  =flag:g  group.perm.channel
    =/  exists-path
      (scry-path %groups /groups/(scot %p p.flag)/[q.flag])
    =+  .^(exists=? %gu exists-path)
    ?.  exists  ca-core
    =/  =path
      %+  scry-path  %groups
      /v2/groups/(scot %p p.flag)/[q.flag]/noun
    =+  .^(group=group:v9:gv %gx path)
    ?.  (~(has by channels.group) nest)  ca-core
    ::  toggle the volume based on permissions
    =/  =source:v8:av  [%channel nest flag]
    ?.  (can-read:ca-perms our.bowl)
      (send:ca-activity [%adjust source ~] ~)
    =/  setting=(unit volume-map:v9:av)
      ?.  running:ca-activity  ~
      =+  .^(=volume-settings:v9:av %gx (scry-path %activity /v5/volume-settings/noun))
      (~(get by volume-settings) source)
    =.  ca-core
      ::  if we don't have a setting, no-op
      ?~  setting  ca-core
      ::  if they have a setting that's not mute, retain it. otherwise
      ::  delete setting if it's mute so it defaults
      ?:  !=(u.setting mute:v8:av)  ca-core
      (send:ca-activity [%adjust source ~] ~)
    ::  if our read permissions restored, re-subscribe
    (ca-safe-sub |)
  ::
  ::  assorted helpers
  ::
  ++  ca-from-host  |(=(ship.nest src.bowl) =(p.group.perm.channel src.bowl))
  ::
  ::  leave the subscriptions only
  ::
  ++  ca-simple-leave
    =.  ca-core  (unsubscribe (weld ca-area /backlog) [ship.nest server])
    =.  ca-core  (unsubscribe (weld ca-area /checkpoint) [ship.nest server])
    (unsubscribe ca-sub-wire [ship.nest server])
  ::
  ::  leave the subscription, tell people about it, and delete our local
  ::  state for the channel
  ::
  ++  ca-leave
    =.  ca-core  ca-simple-leave
    =.  ca-core  (ca-response %leave ~)
    =.  ca-core  (send:ca-activity [%del %channel nest group.perm.channel] ~)
    =.  gone  &
    ca-core
  --
--
