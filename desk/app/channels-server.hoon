::  channels-server: diary, heap & chat channel storage for groups
::
::    this is the server-side from which /app/channels gets its data.
::
/-  c=channels, cv=channels-ver, chv=chat-ver, g=groups, gv=groups-ver, av=activity-ver,
    h=hooks, m=meta
/+  ccv=channel-conv, utils=channel-utils, imp=import-aid, em=emojimart
/+  default-agent, verb, dbug,
    guard,
    neg=negotiate, discipline, logs, venter
/+  hj=hooks-json
::
%-  %-  discipline
    :+  ::  unchanging marks
        ::
        :~  %channel-venter-command-1
            %channel-venter-response-1
        ==
      ::  facts
      ::
      :~  [/$/$/checkpoint %channel-checkpoint ~]
          [/$/$/create %channel-update ~]
          [/$/$/updates %channel-update %channel-logs ~]
          [/said %channel-said-2 %channel-said-1 %channel-denied ~]
        ::
          [/v0/hooks %hook-response-0 ~]
          [/v0/hooks/full %hook-full ~]
          [/v0/hooks/preview %hook-channel-preview ~]
          [/v0/hooks/template %hook-template ~]
        ::
          [/v1/request/$/$ %channel-venter-response-1 ~]
      ==
    ::  scries
    ::
    :~  [/x/v0/hooks %hook-full]
    ==
::
%-  %-  agent:neg
    :+  notify=|
      (my ~.channels^%4 [protocol:venter %1] ~)
    (my %groups^[~.groups^%3 ~ ~] ~)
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
    $:  %17
        =v-channels:v10:cv
        =hooks:h
        =pimp:imp
        reqs=(state:venter venter-body)
    ==
  --
=|  current-state
=*  state  -
=<
  |_  =bowl:gall
  +*  this  .
      def   ~(. (default-agent this %|) bowl)
      log   ~(. logs [bowl /logs])
      cor   ~(. +> [bowl ~ ~])
  ++  on-init
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:init:cor
    [cards this]
  ::
  ++  on-save  !>(state)
  ++  on-load
    |=  =vase
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(load:cor vase)
    [cards this]
  ::
  ++  on-poke
    |=  [=mark =vase]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(poke:cor mark vase)
    [cards this]
  ::
  ++  on-watch
    |=  =path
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
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(agent:cor wire sign)
    [cards this]
  ::
  ++  on-arvo
    |=  [=wire sign=sign-arvo]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(arvo:cor wire sign)
    [cards this]
  --
::
|_  [=bowl:gall cards=(list card) cards-late=(list card)]
++  abet  [(weld (flop cards) (flop cards-late)) state]
++  cor   .
++  emit  |=(=card cor(cards [card cards]))
++  emil  |=(caz=(list card) cor(cards (welp (flop caz) cards)))
++  emit-late  |=(=card cor(cards-late [card cards-late]))
++  emil-late  |=(caz=(list card) cor(cards-late (welp (flop caz) cards-late)))
++  give  |=(=gift:guard (emit %give gift))
++  log   ~(. logs [bowl /logs])
++  safe-watch
  |=  [=wire =dock =path]
  ~>  %spin.['safe-watch']
  ^+  cor
  ?:  (~(has by wex.bowl) wire dock)  cor
  (emit %pass wire %agent dock %watch path)
::
++  load
  |^  |=  =vase
  ^+  cor
  =+  !<(old=versioned-state vase)
  =?  old  ?=(%0 -.old)  (state-0-to-1 old)
  =?  old  ?=(%1 -.old)  (state-1-to-2 old)
  =?  cor  ?=(%2 -.old)  (emit %pass /trim %agent [our.bowl %chat] %poke %unsafe %chat-trim !>(~))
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
  =?  old  ?=(%12 -.old)  (state-12-to-13 old)
  =?  old  ?=(%13 -.old)  (state-13-to-14 old)
  =?  old  ?=(%14 -.old)  (state-14-to-15 old)
  =?  cor  ?=(%15 -.old)  (emit %pass /load/purge %arvo %b %wait now.bowl)
  =?  old  ?=(%15 -.old)  old(- %16)
  =?  old  ?=(%16 -.old)  (state-16-to-17 old)
  ?>  ?=(%17 -.old)
  =.  state  (recompile-hooks old)
  inflate-io
  ::  we drop hooks cores and state to avoid vase migration shenanigans
  ::
  ++  recompile-hooks
    |=  s=state-17
    ^-  current-state
    %=  s
        hooks.hooks
      %-  ~(run by hooks.hooks.s)
      |=  hb=hook-blind
      =/  =hook:h  hb(compiled `(unit vase)`~, state !>(~))
      =/  result=(each vase tang)
        (compile:utils src.hook)
      ?:  ?=(%| -.result)
        hook  ::TODO  give response?
        :: %-  ho-give-response
        :: [%set id name.hook src.hook meta.hook `p.result]
      =.  compiled.hook  `p.result
      hook
      ::TODO  give response if ?=(~ compiled.hb) ?
      :: %-  ho-give-response
      :: [%set id name.hook src.hook meta.hook ~]
    ::
        waiting.hooks
      %-  ~(run by waiting.hooks.s)
      |=  [=origin:h wb=waiting-hook-blind]
      ::TODO  how sane is it to drop this? should we drop .waiting wholesale?
      [origin wb(data !>(~))]
    ==
  ::
  +$  hooks-blind
    $:  hooks=(map id-hook:h hook-blind)
        order=(map nest:c (list id-hook:h))
        crons=(map id-hook:h cron:h)
        waiting=(map id-wait:h [=origin:h waiting-hook-blind])
    ==
  +$  hook-blind
    $:  id=id-hook:h
        version=%0
        name=@t
        meta=data:m
        src=@t
        compiled=(unit *)
        state=*
        config=(map nest:c config:h)
    ==
  +$  waiting-hook-blind
    $:  id=id-wait:h
        hook=id-hook:h
        data=*
        fires-at=time
    ==
  ::
  +$  versioned-state
    $%  state-17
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
  +$  state-17
    $:  %17
        =v-channels:v10:cv
        hooks=hooks-blind
        =pimp:imp
        reqs=(state:venter venter-body)
    ==
  +$  state-16  _%*(. *state-15 - %16)
  +$  state-15
    $:  %15
        =v-channels:v10:cv
        hooks=hooks-blind
        =pimp:imp
    ==
  +$  state-14  _%*(. *state-15 - %14)
  +$  state-13
    $:  %13
        =v-channels:v9:cv
        hooks=hooks-blind
        =pimp:imp
    ==
  +$  state-12  _%*(. *state-13 - %12)
  +$  state-11  _%*(. *state-12 - %11)
  +$  state-10
    $:  %10
        =v-channels:v9:cv
        hooks=hooks-blind
        =pimp:imp
    ==
  +$  state-9
    $:  %9
        =v-channels:v8:cv
        hooks=hooks-blind
        =pimp:imp
    ==
  +$  state-8
    $:  %8
        =v-channels:v8:cv
        hooks=hooks-blind
        =pimp:imp
    ==
  +$  state-7
    $:  %7
        =v-channels:v7:cv
        hooks=hooks-blind
        =pimp:imp
    ==
  +$  state-6
    $:  %6
      =v-channels:v7:cv
      =pimp:imp
    ==
  ::
  ++  state-16-to-17
    |=  s=state-16
    ~>  %spin.['state-16-to-17']
    ^-  state-17
    [%17 v-channels.s hooks.s pimp.s *(state:venter venter-body)]
  ::
  ++  state-14-to-15
    |=  =state-14
    ~>  %spin.['state-14-to-15']
    ^-  state-15
    %=  state-14  -  %15
      v-channels  (~(run by v-channels.state-14) channel:recover-emoji:utils)
    ==
  ::
  ++  state-13-to-14
    |=  =state-13
    ~>  %spin.['state-13-to-14']
    ^-  state-14
    %=  state-13
      -  %14
      v-channels  (~(run by v-channels.state-13) v10:v-channel:v9:ccv)
    ==
  ::
  ++  state-12-to-13
    |=  s=state-12
    ~>  %spin.['state-12-to-13']
    ^-  state-13
    s(- %13, v-channels (~(run by v-channels.s) channel:drop-bad-links:utils))
  ::
  ++  state-11-to-12
    |=  s=state-11
    ~>  %spin.['state-11-to-12']
    ^-  state-12
    s(- %12)
  ::
  ++  state-10-to-11
    |=  s=state-10
    ~>  %spin.['state-10-to-11']
    ^-  state-11
    ~>  %bout.[0 'repairing all channels']
    s(- %11, v-channels (~(urn by v-channels.s) repair-channel:utils))
  ::
  ++  state-9-to-10
    |=  s=state-9
    ~>  %spin.['state-9-to-10']
    ^-  state-10
    s(- %10, v-channels (v-channels-8-to-9:utils v-channels.s))
  ++  state-8-to-9
    |=  s=state-8
    ~>  %spin.['state-8-to-9']
    ^-  state-9
    =-  s(- %9, v-channels -)
    %-  ~(run by v-channels.s)
    |=  v=v-channel:v8:cv
    ^+  v
    %+  roll  (tap:log-on:v8:cv log.v)
    |=  $:  [t=time u=u-channel:v8:cv]
            chan=_v
        ==
    ?.  ?=([%post * %set ~] u)  chan
    ~?  ?=([~ ~ *] (get:on-v-posts:v8:cv posts.chan id.u))
      %strange-existing-deleted-posts
    =-  chan(posts -)
    (put:on-v-posts:v8:cv posts.chan id.u ~)
  ++  state-7-to-8
    |=  s=state-7
    ~>  %spin.['state-7-to-8']
    ^-  state-8
    s(- %8, v-channels (v-channels-7-to-8:utils v-channels.s))
  ++  state-6-to-7
    |=  state-6
    ~>  %spin.['state-6-to-7']
    ^-  state-7
    [%7 v-channels *hooks:h pimp]
  +$  state-5
    $:  %5
        =v-channels:v6:cv
        =pimp:imp
    ==
  ++  state-5-to-6
    |=  state-5
    ~>  %spin.['state-5-to-6']
    ^-  state-6
    [%6 (v-channels-6-to-7 v-channels) pimp]
  ++  v-channels-6-to-7
    |=  vc=v-channels:v6:cv
    ~>  %spin.['v-channels-6-to-7']
    ^-  v-channels:v7:cv
    %-  ~(run by vc)
    |=  v=v-channel:v6:cv
    ^-  v-channel:v7:cv
    v(pending [pending.v *last-updated:c])
  +$  state-4
    $:  %4
        =v-channels:v6:cv
    ==
  ++  state-4-to-5
    |=  state-4
    ~>  %spin.['state-4-to-5']
    ^-  state-5
    [%5 v-channels *pimp:imp]
  ::
  ++  state-3-to-4
    |=  s=state-3
    ~>  %spin.['state-3-to-4']
    ^-  state-4
    s(- %4, v-channels (~(run by v-channels.s) v-channel-2-to-3))
  ::
  ++  v-channel-2-to-3
    |=  v=v-channel-2
    ~>  %spin.['v-channel-2-to-3']
    ^-  v-channel:v6:cv
    v(future [future.v *pending-messages:v7:cv])
  ++  v-channels-2  (map nest:c v-channel-2)
  ++  v-channel-2
    |^  ,[global:v-channel:v7:cv local]
    +$  local
      $:  =net:c
          =log:v7:cv
          =remark:c
          =window:v-channel:c
          =future:v-channel:v7:cv
      ==
    --
  ::
  +$  state-3  [%3 v-channels=v-channels-2]
  +$  state-2  [%2 v-channels=v-channels-2]
  ++  state-2-to-3
    |=  old=state-2
    ~>  %spin.['state-2-to-3']
    ^-  state-3
    [%3 +.old]
  ::
  ::  %1 to %2
  ::
  +$  state-1
    $:  %1
        v-channels=(map nest:c v-channel-1)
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
    +$  local     [=net:c log=log-1 =remark:c =window =future]
    --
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
    s(- %2, v-channels (~(run by v-channels.s) v-channel-1-to-2))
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
  =.  cor
    %-  emil
    :~  [%pass /migrate %agent [our.bowl %chat] %poke %unsafe %chat-migrate-server !>(~)]
        ::NOTE  we do these here and not in /app/channels, because it's
        ::      important that the server migration happens first, so that
        ::      the client migration may successfully establish subscriptions.
        [%pass /migrate/final %agent [our.bowl %chat] %poke %unsafe %chat-migrate !>(~)]
    ==
  inflate-io
::
++  inflate-io
  watch-groups
::
++  poke
  |=  [=mark =vase]
  ~>  %spin.['poke']
  ^+  cor
  ?+    mark  ~|(bad-poke+mark !!)
      %noun
    ?+  q.vase  !!
        %pimp-ready
      ?>  =(our src):bowl
      ?-  pimp
        ~         cor(pimp `&+~)
        [~ %& *]  cor
        [~ %| *]  (run-import p.u.pimp)
      ==
    ::
        [%send-sequence-numbers *]
      =+  ;;([%send-sequence-numbers =nest:c] q.vase)
      =.  cor
        (emit (unsafe:guard (tell:log %dbug ~[>[%got-poke %send-sequence-numbers nest]<] ~)))
      ?~  can=(~(get by v-channels) nest)  cor
      =;  =rail
        %-  emil
        :~  (unsafe:guard (tell:log %dbug ~[>[%sending-sequence-numbers src.bowl]<] ~))
            [%pass /numbers %agent [src.bowl %channels] %poke rail]
        ==
      :-  %noun
      :^  %sequence-numbers  nest
        count.u.can
      ^-  (list [id-post:c (unit @ud)])
      %+  turn  (tap:on-v-posts:c posts.u.can)
      |=  [i=id-post:c p=(may:c v-post:c)]
      [i ?-(-.p %& `seq.p, %| `seq.p)]
    ::
        [%send-tombstones *]
      =+  ;;([%send-tombstones =nest:c] q.vase)
      =.  cor  (emit (unsafe:guard (tell:log %dbug ~[>[%got-poke %send-tombstones nest]<] ~)))
      ?~  can=(~(get by v-channels) nest)  cor
      =;  =rail
        %-  emil
        :~  (unsafe:guard (tell:log %dbug ~[>[%sending-tombstones src.bowl]<] ~))
            [%pass /tombstones %agent [src.bowl %channels] %poke rail]
        ==
      :-  %noun
      :+  %tombstones  nest
      ^-  (list [id-post:v9:cv tombstone:v9:cv])
      %+  murn  (tap:on-v-posts:c posts.u.can)
      |=  [i=id-post:c p=(may:c v-post:c)]
      ^-  (unit [id-post:v9:cv tombstone:v9:cv])
      ?:(?=(%& -.p) ~ `[i +.p])
    ==
  ::
      %channel-venter-command-1
    =+  !<([rid=request-id:venter =c-channels:v10:cv] vase)
    =/  hres  (host-track:ve src.bowl rid)
    ?:  ?=(%done -.hres)
      =.  reqs  st.hres
      (emit-venter cards.hres)
    =.  reqs  st.hres
    (venter-run-command src.bowl rid c-channels)
  ::
      %channel-command
    =+  !<(=c-channels:c vase)
    ?-    -.c-channels
        %create
      =<  ca-abet
      =/  =nest:c  [kind.create-channel.c-channels our.bowl name.create-channel.c-channels]
      (ca-create:ca-core nest create-channel.c-channels)
    ::
        %channel
      =/  channel-core  (ca-abed:ca-core nest.c-channels)
      ca-abet:(ca-c-channel:channel-core c-channel.c-channels)
    ==
  ::
      %channel-migration
    ?>  =(our src):bowl
    =+  !<(new-channels=v-channels:c vase)
    =.  v-channels  (~(uni by new-channels) v-channels)  ::  existing overrides migration
    %+  roll  ~(tap by v-channels)
    |=  [[=nest:c =v-channel:c] cr=_cor]
    ca-abet:ca-migrate:(ca-abed:ca-core:cr nest)
  ::
      %egg-any
    =+  !<(=egg-any:gall vase)
    ?-  pimp
      ~         cor(pimp `|+egg-any)
      [~ %& *]  (run-import egg-any)
      [~ %| *]  ~&  [dap.bowl %overwriting-pending-import]
                cor(pimp `|+egg-any)
    ==
  ::
      %hook-setup-template
    ?>  =(src our):bowl
    =+  !<([=nest:c =template:h] vase)
    (setup-hook-template nest template)
  ::
      %hook-action-0
    =+  !<(=action:h vase)
    ?>  =(our src):bowl
    ?-  -.action
        %add
      ho-abet:(ho-add:ho-core [name src]:action)
    ::
        %edit
      ho-abet:(ho-edit:(ho-abed:ho-core id.action) +>.action)
    ::
        %del
      ho-abet:ho-del:(ho-abed:ho-core id.action)
    ::
        %order
      =/  seq
        %+  skim
          seq.action
        ~(has by hooks.hooks)
      =.  order.hooks  (~(put by order.hooks) nest.action seq)
      =/  =response:h  [%order nest.action seq]
      (give %fact ~[/v0/hooks] hook-response-0+response)
    ::
        %config
      ho-abet:(ho-configure:(ho-abed:ho-core id.action) +>.action)
    ::
        %cron
      ho-abet:(ho-cron:(ho-abed:ho-core id.action) +>.action)
    ::
        %rest
      ho-abet:(ho-rest:(ho-abed:ho-core id.action) origin.action)
    ==
  ==
::
++  run-import
  |=  =egg-any:gall
  ~>  %spin.['run-import']
  =.  pimp  ~
  =/  =egg:gall  (latest:egg-aid:gall egg-any)
  ?.  ?=(%live -.egg)
    ~&  [dap.bowl %egg-not-live]
    cor
  =/  bak
    (load -:!>(*versioned-state:load) +>.old-state.egg)
  ::  for channels that we're gonna restore, tell previous subscribers to
  ::  try again
  ::
  =.  cor
    =/  ded=(list [=ship =path])
      ~(val by bitt.egg)
    |-  ^+  cor
    ?~  ded                                   cor
    ?:  =(our.bowl ship.i.ded)                $(ded t.ded)
    ?.  ?=([kind:c @ %updates *] path.i.ded)  $(ded t.ded)
    =/  =nest:c  [i.path.i.ded our.bowl i.t.path.i.ded]
    ?.  &((~(has by v-channels:bak) nest) !(~(has by v-channels) nest))
      $(ded t.ded)
    =/  =rail  unsafe+noun+!>([%channel-wake [i i.t]:path.i.ded])
    ::NOTE  this assumes it was their %channels agent subscribing to us,
    ::      which we actually cannot know. but a false positive here should
    ::      be harmless.
    =.  cor  (emit %pass /wake %agent [ship.i.ded %channels] %poke rail)
    $(ded t.ded)
  ::  if both the backup and our latest have a channel, keep only our
  ::  version. we could do a "deep merge" but presently unclear how that
  ::  would affect existing subscribers/what would be the correct behavior
  ::  wrt them.
  ::
  =.  v-channels  (~(uni by v-channels:bak) v-channels)
  (emil (turn (prod-next:imp [our dap]:bowl) unsafe:guard))
::
++  watch
  |=  =(pole knot)
  ~>  %spin.['watch']
  ^+  cor
  ~|  watch-path=`path`pole
  =/  vres  (on-watch:ve pole)
  ?.  ?=(%pass -.vres)
    =.  reqs  st.vres
    (emit-venter cards.vres)
  ?+    pole  ~|(%bad-watch-path !!)
      [%v0 %hooks ~]  cor
  ::
      [%v0 %hooks %full ~]
    =.  cor  (give %fact ~ hook-full+hooks)
    (give %kick ~ ~)
  ::
      [%v0 %hooks %preview =kind:c name=@ ~]
    =/  cp=channel-preview:h
      (get-channel-hooks-preview kind.pole our.bowl name.pole)
    =.  cor  (give %fact ~ hook-channel-preview+cp)
    (give %kick ~ ~)
  ::
      [%v0 %hooks %template =kind:c name=@ ~]
    =/  =template:h
      (get-hook-template kind.pole our.bowl name.pole)
    =.  cor  (give %fact ~ hook-template+template)
    (give %kick ~ ~)
  ::
      [=kind:c name=@ %create ~]
    ?>  =(our src):bowl
    =*  nest  [kind.pole our.bowl name.pole]
    ?.  (~(has by v-channels) nest)  cor
    ca-abet:ca-watch-create:(ca-abed:ca-core nest)
  ::
      [=kind:c name=@ %updates ~]
    =/  ca  (ca-abed:ca-core kind.pole our.bowl name.pole)
    ?.  (can-read:ca-perms:ca src.bowl)
      ~|(%permission-denied !!)
    cor
  ::
      [=kind:c name=@ %updates after=@ ~]
    =<  ca-abet
    %-  ca-watch-updates:(ca-abed:ca-core kind.pole our.bowl name.pole)
    (slav %da after.pole)
  ::
      [=kind:c name=@ %checkpoint %time-range from=@ ~]
    =<  ca-abet
    %-  ca-watch-checkpoint:(ca-abed:ca-core kind.pole our.bowl name.pole)
    [(slav %da from.pole) ~]
  ::
      [=kind:c name=@ %checkpoint %time-range from=@ to=@ ~]
    =<  ca-abet
    %^    ca-watch-checkpoint:(ca-abed:ca-core kind.pole our.bowl name.pole)
        (slav %da from.pole)
      ~
    (slav %da to.pole)
  ::
      [=kind:c name=@ %checkpoint %before n=@ud ~]
    =<  ca-abet
    %-  ca-watch-checkpoint-page:(ca-abed:ca-core kind.pole our.bowl name.pole)
    (slav %ud n.pole)
  ::
      [%said =kind:c host=@ name=@ %post time=@ reply=?(~ [@ ~])]
    =/  host=ship   (slav %p host.pole)
    =/  =nest:c     [kind.pole host name.pole]
    =/  =plan:c     =,(pole [(slav %ud time) ?~(reply ~ `(slav %ud -.reply))])
    ?>  =(our.bowl host)
    ca-abet:(ca-said:(ca-abed:ca-core nest) plan)
  ==
::
++  agent
  |=  [=(pole knot) =sign:guard]
  ~>  %spin.['agent']
  ^+  cor
  ?+    pole  ~|(bad-agent-wire+pole !!)
    [%logs ~]          cor
    [%pimp ~]          cor
    [%wake ~]          cor
    [%numbers ~]       cor
    [%tombstones ~]    cor
    [%request-join ~]  cor
  ::
      [=kind:c *]
    ?+    -.sign  !!
        %poke-ack
      ?~  p.sign  cor
      %-  (slog '%channels-server: poke failure' >wire< u.p.sign)
      cor
    ==
  ::
      [%hooks %effect ~]
    ?+    -.sign  !!
        %poke-ack
      ?~  p.sign  cor
      %-  (slog 'hook effect: poke failure' >wire< u.p.sign)
      cor
    ==
  ::
      [%groups ~]
    ?+    -.sign  !!
        %kick       watch-groups
        %watch-ack
      ?~  p.sign  cor
      =/  =tank
        leaf+"Failed groups subscription in {<dap.bowl>}, unexpected"
      ((slog tank u.p.sign) cor)
    ::
        %fact
      ?>  ?=(%group-response-1 -.rail.sign)
      (take-groups p.rail.sign)
    ==
  ::
      [%migrate ~]
    ?+  -.sign  !!
        %poke-ack
      ?~  p.sign  cor
      %-  (slog 'channels-server: migration poke failure' >wire< u.p.sign)
      cor
    ==
      [%migrate %final ~]
    ?+  -.sign  !!
        %poke-ack
      ?~  p.sign
      (emit %pass /trim %agent [our.bowl %chat] %poke %unsafe %chat-trim !>(~))
      %-  (slog 'channels-server: migration poke failure' >wire< u.p.sign)
      cor
    ==
      [%trim ~]
    ?+  -.sign  !!
        %poke-ack
      cor
    ==
  ==
::
++  peek
  |=  =(pole knot)
  ~>  %spin.['peek']
  %-  peek:un:guard
  ^-  (unit (unit rail))
  =?  +.pole  !?=([%v0 *] +.pole)
    [%v0 +.pole]
  ?+  pole  [~ ~]
      [%x %v0 %v-channels ~]
    ``unsafe+noun+!>(v-channels)
      [%x %v0 %hooks ~]
    ``hook-full+hooks
  ::
      [%u %v0 %v-channels =kind:c ship=@ name=@ ~]
    ``loob+(~(has by v-channels) kind.pole (slav %p ship.pole) name.pole)
  ==
::
++  arvo
  |=  [=(pole knot) sign=sign-arvo]
  ~>  %spin.['arvo']
  ^+  cor
  ?+  pole  ~|(bad-arvo-take/pole !!)
      [%hooks rest=*]
    (wake-hook rest.pole)
  ::
      [%load %purge ~]
    purge-orphans
  ==
::
++  watch-groups  (safe-watch /groups [our.bowl %groups] /v1/groups)
::  +purge: delete the channels .nests, whose group is gone
::
::    %groups leaves a deleted group's channels on every member, but the
::    host's copies would stay here forever and hold their names, so a new
::    channel of the same name would never be made.  subscribers are
::    kicked first: a ship that stayed subscribed would otherwise get the
::    updates of a later channel that reuses the name.
::
++  purge
  |=  nests=(list nest:c)
  ^+  cor
  %+  roll  nests
  |=  [=nest:c =_cor]
  =/  ca  (ca-abed:ca-core:(purge-hooks:cor nest) nest)
  =/  paths  ca-subscription-paths:ca
  =?  ca  ?=(^ paths)  (give:ca %kick paths ~)
  ca-abet:ca(gone &)
::  +purge-hooks: forget the hook order, waits and cron jobs of .nest
::
++  purge-hooks
  |=  =nest:c
  ^+  cor
  =.  order.hooks  (~(del by order.hooks) nest)
  =.  cor
    %+  roll  ~(tap by waiting.hooks)
    |=  [[id=id-wait:h =origin:h *] =_cor]
    ?.  =(nest origin)  cor
    =.  cor  (unschedule-waiting:cor id)
    cor(waiting.hooks (~(del by waiting.hooks.cor) id))
  %+  roll  ~(tap by crons.hooks)
  |=  [[id=id-hook:h =cron:h] =_cor]
  ?~  job=(~(get by cron) nest)  cor
  =.  cor  (unschedule-cron:cor nest u.job)
  cor(crons.hooks (~(put by crons.hooks.cor) id (~(del by cron) nest)))
::  +purge-orphans: delete the channels of groups we host that are gone
::
++  purge-orphans
  ^+  cor
  ?.  .^(? %gu (scry-path %groups /$))
    %-  emit
    %-  unsafe:guard
    (tell:log %warn ~['channels-server: %groups is not running; orphaned channels kept'] ~)
  %-  purge
  %+  murn  ~(tap by v-channels)
  |=  [=nest:c channel=v-channel:c]
  =*  group  group.perm.channel
  ?.  =(our.bowl p.group)  ~
  ?.  (group-gone group)  ~
  `nest
::  +group-gone: whether %groups no longer has the group .flag
::
++  group-gone
  |=  =flag:g
  ^-  ?
  !.^(? %gu (scry-path %groups /groups/(scot %p p.flag)/[q.flag]))
::  +take-groups: process group update
::
++  take-groups
  |=  =r-groups:v9:gv
  ~>  %spin.['take-groups']
  =/  affected=(list nest:c)
    %+  murn  ~(tap by v-channels)
    |=  [=nest:c channel=v-channel:c]
    ?.  =(flag.r-groups group.perm.channel)  ~
    `nest
  =*  r-group  r-group.r-groups
  ?+    r-group  cor
      [%create *]
    (full-recheck-perms affected ~(key by roles.group.r-group))
  ::
  ::  %groups also gives %delete when we leave a group we host, but
  ::  keeps the group, so only a group it no longer has is purged
  ::
      [%delete ~]
    ?.  =(our.bowl p.flag.r-groups)  cor
    ?.  (group-gone flag.r-groups)  cor
    (purge affected)
  ::
        [%seat * %add *]
      (request-join flag.r-groups affected ships.r-group)
    ::
      [%seat * %add-roles *]       (recheck-perms affected ~)
      [%seat * %del-roles *]       (recheck-perms affected ~)
      [%channel * %edit *]         (recheck-perms affected ~)
      [%channel * %add-readers *]  (recheck-perms affected ~)
      [%channel * %del-readers *]  (recheck-perms affected ~)
  ::
      [%role * %del *]
    (recheck-perms affected roles.r-group)
  ::
      [%seat * %del ~]
    ~&  "%channel-server: revoke perms for {<affected>}"
    %+  roll  affected
    |=  [=nest:c =_cor]
    %-  ~(rep in ships.r-group)
    |=  [=ship =_cor]
    =/  ca  (ca-abed:ca-core:cor nest)
    ca-abet:(ca-revoke:ca ship)
  ==
::
++  recheck-perms
  |=  [affected=(list nest:c) sects=(set role-id:v7:gv)]
  ~>  %spin.['recheck-perms']
  ~&  "%channel-server recheck permissions for {<affected>}"
  %+  roll  affected
  |=  [=nest:c co=_cor]
  =/  ca  (ca-abed:ca-core:co nest)
  ca-abet:(ca-recheck:ca sects)
::
++  full-recheck-perms
  |=  [affected=(list nest:c) sects=(set role-id:v7:gv)]
  ~>  %spin.['full-recheck-perms']
  ~&  "%channel-server fully recheck permissions for {<affected>}"
  %+  roll  affected
  |=  [=nest:c co=_cor]
  =/  ca  (ca-abed:ca-core:co nest)
  ca-abet:(ca-full-recheck:ca sects)
::
++  request-join
  |=  [=flag:g affected=(list nest:c) ships=(set ship)]
  ~>  %spin.['request-join']
  %-  emil
  %-  zing
  %+  murn  affected
  |=  =nest:c
  ?.  =(ship.nest our.bowl)  ~
  :-  ~
  %+  turn  ~(tap in ships)
  |=  =ship
  =/  request=[nest:c flag:g]  [nest flag]
  =/  =rail  [%channel-request-join request]
  [%pass /request-join %agent [ship %channels] %poke rail]
::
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
::  +venter-finish: settle a hosted channel request.
::
++  venter-finish
  |=  [who=ship rid=request-id:venter bod=venter-body]
  ^+  cor
  =/  [vcards=(list card:agent:gall) vst=(state:venter venter-body)]
    (host-settle:ve who rid bod)
  =.  reqs  vst
  (emit-venter vcards)
::  +venter-run-command: validate and execute a channel command, settling rid.
::
++  venter-run-command
  |=  [who=ship rid=request-id:venter =c-channels:v10:cv]
  ^+  cor
  ?:  ?=(%create -.c-channels)
    ?.  =(who our.bowl)
      (venter-finish who rid [%error %not-authorized 'only host can create channels'])
    =/  =nest:c  [kind.create-channel.c-channels our.bowl name.create-channel.c-channels]
    ?.  ((sane %tas) name.nest)
      (venter-finish who rid [%error %invalid-input 'invalid channel name'])
    ?:  (~(has by v-channels) nest)
      (venter-finish who rid [%error %conflict 'channel already exists'])
    =/  grps=groups:v9:gv
      .^  groups:v9:gv
        %gx
        /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/noun
      ==
    =/  grp=(unit group:v9:gv)  (~(get by grps) group.create-channel.c-channels)
    =/  can-create=?
      ?~  grp  |
      ?~  seat=(~(get by seats.u.grp) our.bowl)  |
      !=(~ (~(int in admins.u.grp) roles.u.seat))
    ?.  can-create
      (venter-finish who rid [%error %not-authorized 'not authorized to create channel'])
    =.  cor  ca-abet:(ca-create:ca-core nest create-channel.c-channels)
    (venter-finish who rid [%ok ~])
  =/  =nest:c  nest.c-channels
  ?.  (~(has by v-channels) nest)
    (venter-finish who rid [%error %not-found 'channel not found'])
  =/  ca  (ca-abed:ca-core nest)
  =*  cc  c-channel.c-channels
  ?:  ?=(%post -.cc)
    ?.  (can-write:ca-perms:ca who writers.perm.channel.ca)
      (venter-finish who rid [%error %not-authorized 'not authorized to write'])
    =*  cp  c-post.cc
    =/  err=(unit [action-error:venter @t])
      ?-    -.cp
          %add
        ?.  |(=(who our.bowl) =(who (get-author-ship:utils author.essay.cp)))
          `[%not-authorized 'not the author']
        ?.  =(kind.nest -.kind.essay.cp)
          `[%invalid-input 'post kind does not match channel']
        ?:  (gth (met 3 (jam essay.cp)) size-limit)
          `[%request-too-large 'post payload too large']
        ~
      ::
          %edit
        ?.  |(=(who (get-author-ship:utils author.essay.cp)) (is-admin:ca-perms:ca who))
          `[%not-authorized 'not authorized to edit post']
        ?:  (gth (met 3 (jam essay.cp)) size-limit)
          `[%request-too-large 'post payload too large']
        =/  post  (get:on-v-posts:c posts.channel.ca id.cp)
        ?:  ?&  ?=(^ post)
                ?=(%& -.u.post)
                !|(=(who (get-author-ship:utils author.u.post)) (is-admin:ca-perms:ca who))
            ==
          `[%not-authorized 'not authorized to edit post']
        ~
      ::
          %del
        =/  post  (get:on-v-posts:c posts.channel.ca id.cp)
        ?:  ?&  ?=(^ post)
                ?=(%& -.u.post)
                !|(=(who (get-author-ship:utils author.u.post)) (is-admin:ca-perms:ca who))
            ==
          `[%not-authorized 'not authorized to delete post']
        ~
      ::
          ?(%add-react %del-react)
        =/  who-react=author:c
          ?:(?=(%add-react -.cp) p.cp p.cp)
        ?.  |(=(who our.bowl) =(who (get-author-ship:utils who-react)))
          `[%not-authorized 'not authorized to react']
        ~
      ::
          %reply
        =/  post  (get:on-v-posts:c posts.channel.ca id.cp)
        ?:  |(?=(~ post) ?=(%| -.u.post))  ~
        =*  cr  c-reply.cp
        ?-    -.cr
            %add
          ?.  =(who (get-author-ship:utils author.reply-essay.cr))
            `[%not-authorized 'not the author']
          ?:  (gth (met 3 (jam reply-essay.cr)) size-limit)
            `[%request-too-large 'reply payload too large']
          ~
        ::
            %edit
          =/  rep  (get:on-v-replies:c replies.u.post id.cr)
          ?:  |(?=(~ rep) ?=(%| -.u.rep))  ~
          ?.  =(who (get-author-ship:utils author.u.rep))
            `[%not-authorized 'not authorized to edit reply']
          ?:  (gth (met 3 (jam reply-essay.cr)) size-limit)
            `[%request-too-large 'reply payload too large']
          ~
        ::
            %del
          =/  rep  (get:on-v-replies:c replies.u.post id.cr)
          ?:  |(?=(~ rep) ?=(%| -.u.rep))  ~
          ?.  |(=(who (get-author-ship:utils author.u.rep)) (is-admin:ca-perms:ca who))
            `[%not-authorized 'not authorized to delete reply']
          ~
        ::
            ?(%add-react %del-react)
          =/  who-react=author:c
            ?:(?=(%add-react -.cr) p.cr p.cr)
          ?.  |(=(who our.bowl) =(who (get-author-ship:utils who-react)))
            `[%not-authorized 'not authorized to react']
          ~
        ==
      ==
    ?^  err
      (venter-finish who rid [%error -.u.err +.u.err])
    =^  cerr=(unit [action-error:venter @t])  ca
      (ca-c-channel-res:ca cc)
    =.  cor  ca-abet:ca
    ?^  cerr
      (venter-finish who rid [%error -.u.cerr +.u.cerr])
    (venter-finish who rid [%ok ~])
  ?.  (is-admin:ca-perms:ca who)
    (venter-finish who rid [%error %not-authorized 'admin required'])
  ?:  &(?=(%meta -.cc) (gth (met 3 (jam meta.cc)) size-limit))
    (venter-finish who rid [%error %request-too-large 'meta payload too large'])
  =.  cor  ca-abet:(ca-c-channel:ca cc)
  (venter-finish who rid [%ok ~])
::
++  size-limit  256.000  :: 256KB
++  ca-core
  |_  [=nest:c channel=v-channel:c gone=_|]
  +*  ca-posts  ~(. not posts.channel)
  ++  ca-core  .
  ++  emit  |=(=card ca-core(cor (^emit card)))
  ++  emil  |=(caz=(list card) ca-core(cor (^emil caz)))
  ++  give  |=(=gift:guard ca-core(cor (^give gift)))
  ++  ca-perms  ~(. perms:utils our.bowl now.bowl nest group.perm.channel)
  ++  ca-abet
    %_  cor
        v-channels
      ?:(gone (~(del by v-channels) nest) (~(put by v-channels) nest channel))
    ==
  ::
  ++  ca-abed
    |=  n=nest:c
    ~>  %spin.['ca-abed']
    ~|  nest=n
    ca-core(nest n, channel (~(got by v-channels) n))
  ::
  ++  ca-area  `path`/[kind.nest]/[name.nest]
  ++  ca-sub-path  `path`(weld ca-area /updates)
  ++  ca-watch-create
    =/  =update:c  [now.bowl %create +.perm.channel +.meta.channel]
    =/  =path  /[kind.nest]/[name.nest]/create
    =/  =rail  [%channel-update update]
    (give %fact ~[path] rail)
  ::
  ++  ca-watch-updates
    |=  =@da
    ~>  %spin.['ca-watch-updates']
    ^+  ca-core
    ?.  (can-read:ca-perms src.bowl)
      ~|(%permission-denied !!)
    =/  =log:c  (lot:log-on:c log.channel `da ~)
    =.  ca-core  (give %fact ~ %channel-logs log)
    ca-core
  ::
  ++  ca-watch-checkpoint
    |=  [from=@da to=(unit @da)]
    ~>  %spin.['ca-watch-checkpoint']
    ^+  ca-core
    ?.  (can-read:ca-perms src.bowl)
      ~|(%permission-denied !!)
    =/  posts=v-posts:c  (lot:on-v-posts:c posts.channel `from to)
    =/  chk=u-checkpoint:c  -.channel(posts posts)
    =.  ca-core  (give %fact ~ %channel-checkpoint chk)
    (give %kick ~ ~)
  ::
  ++  ca-watch-checkpoint-page
    |=  n=@
    ~>  %spin.['ca-watch-checkpoint-page']
    ^+  ca-core
    ?.  (can-read:ca-perms src.bowl)
      ~|(%permission-denied !!)
    =/  posts=v-posts:c  (gas:on-v-posts:c *v-posts:c (bat:mo-v-posts:c posts.channel ~ n))
    =/  chk=u-checkpoint:c  -.channel(posts posts)
    =.  ca-core  (give %fact ~ %channel-checkpoint chk)
    (give %kick ~ ~)
  ::
  ++  ca-create
    |=  [n=nest:c new=create-channel:c]
    ~>  %spin.['ca-create']
    ^+  ca-core
    |^
    =.  nest  n
    ?:  (~(has by v-channels) n)
      %-  (slog leaf+"channel-server: create already exists: {<n>}" ~)
      ca-core
    ?>  can-nest
    ?>  our-host:ca-perms
    ?>  ((sane %tas) name.nest)
    =.  channel
      %*  .  *v-channel:c
        meta  [0 meta.new]
        perm  [1 writers.new group.new]
      ==
    =.  ca-core
      =/  =update:c  [now.bowl %create +.perm.channel +.meta.channel]
      =/  =rail  [%channel-update update]
      =/  =path  /[kind.nest]/[name.nest]/create
      =.  ca-core  (give %fact ~[path] rail)
      (give %kick ~[path] ~)
    =/  =channel:v2:gv
      :-  [title description '' '']:new
      [now.bowl %default | readers.new]
    =/  =action:v2:gv
      [group.new now.bowl %channel nest %add channel]
    =/  =dock    [our.bowl %groups]
    =/  =wire    (snoc ca-area %create)
    (emit %pass wire %agent dock %poke group-action-3+action)
    ::
    ::  +can-nest: does the group exist, are we an admin
    ::
    ++  can-nest
      ~>  %spin.['can-nest']
      ^-  ?
      =/  groups
        .^  groups:v9:gv
          %gx
          /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/noun
        ==
      =+  group=(~(get by groups) group.new)
      ?~  group  |
      =+  seat=(~(got by seats.u.group) our.bowl)
      !=(~ (~(int in admins.u.group) roles.seat))
    --
  ::
  ++  ca-c-channel
    |=  =c-channel:c
    ~>  %spin.['ca-c-channel']
    ^+  ca-core
    =^  err  ca-core  (ca-c-channel-res c-channel)
    ::  preserve legacy crash when a hook blocks post or reply deletion on
    ::  plain %channel-command (any custom hook reason, not just the default)
    ::
    =/  is-del=?
      ?|  ?=([%post %del *] c-channel)
          ?=([%post %reply @ %del *] c-channel)
      ==
    ?:  ?&(is-del ?=(^ err) =(-.u.err %not-authorized))
      ~|(+.u.err !!)
    ca-core
  ::
  ++  ca-c-channel-res
    |=  =c-channel:c
    ~>  %spin.['ca-c-channel-res']
    ^-  [(unit [action-error:venter @t]) _ca-core]
    ?>  our-host:ca-perms
    ?-    -.c-channel
        %view
      ?>  (is-admin:ca-perms src.bowl)
      =^  changed  view.channel  (next-rev:c view.channel view.c-channel)
      ?.  changed  [~ ca-core]
      [~ (ca-update %view view.channel)]
    ::
        %sort
      ?>  (is-admin:ca-perms src.bowl)
      =^  changed  sort.channel  (next-rev:c sort.channel sort.c-channel)
      ?.  changed  [~ ca-core]
      [~ (ca-update %sort sort.channel)]
    ::
        %order
      ?>  (is-admin:ca-perms src.bowl)
      =^  changed  order.channel  (next-rev:c order.channel order.c-channel)
      ?.  changed  [~ ca-core]
      [~ (ca-update %order order.channel)]
    ::
        %meta
      ?>  (is-admin:ca-perms src.bowl)
      ?>  (lte (met 3 (jam meta.c-channel)) size-limit)
      =^  changed  meta.channel  (next-rev:c meta.channel meta.c-channel)
      ?.  changed  [~ ca-core]
      [~ (ca-update %meta meta.channel)]
    ::
        %add-writers
      ?>  (is-admin:ca-perms src.bowl)
      =/  new-writers  (~(uni in writers.perm.channel) sects.c-channel)
      =^  changed  perm.channel
        (next-rev:c perm.channel new-writers group.perm.channel)
      ?.  changed  [~ ca-core]
      [~ (ca-update %perm perm.channel)]
    ::
        %del-writers
      ?>  (is-admin:ca-perms src.bowl)
      =/  new-writers  (~(dif in writers.perm.channel) sects.c-channel)
      =^  changed  perm.channel
        (next-rev:c perm.channel new-writers group.perm.channel)
      ?.  changed  [~ ca-core]
      [~ (ca-update %perm perm.channel)]
    ::
        %post
      =^  res=(each (unit u-channel:c) [action-error:venter @t])  ca-core
        (ca-c-post c-post.c-channel)
      ?:  ?=(%| -.res)
        [`p.res ca-core]
      ?~  p.res  [~ ca-core]
      [~ (ca-update u.p.res)]
    ==
  ::
  ++  ca-c-post
    |=  =c-post:c
    ~>  %spin.['ca-c-post']
    ^-  [(each (unit u-channel:c) [action-error:venter @t]) _ca-core]
    ?>  (can-write:ca-perms src.bowl writers.perm.channel)
    =*  no-op      [[%& ~] ca-core]
    =*  not-found  [[%| [%not-found 'post not found']] ca-core]
    ?-    -.c-post
        %add
      ?>  |(=(src.bowl our.bowl) =(src.bowl (get-author-ship:utils author.essay.c-post)))
      ?>  =(kind.nest -.kind.essay.c-post)
      ?>  (lte (met 3 (jam essay.c-post)) size-limit)
      =/  id=id-post:c
        |-
        =/  post  (get:on-v-posts:c posts.channel now.bowl)
        ?~  post  now.bowl
        $(now.bowl `@da`(add now.bowl ^~((div ~s1 (bex 16)))))
      =.  count.channel  +(count.channel)
      =/  new=v-post:c  [[id count.channel id ~ ~] 0 essay.c-post]
      =^  result=(each event:h cord)  cor
        =/  =event:h  [%on-post %add new]
        (run-hooks event nest 'post blocked')
      ?:  ?=(%| -.result)
        [[%| [%not-authorized p.result]] ca-core]
      =.  new
        ?>  ?=([%on-post %add *] p.result)
        post.p.result
      :-  [%& `[%post id %set &+new]]
      ca-core(posts.channel (put:on-v-posts:c posts.channel id &+new))
    ::
        %edit
      ?>  |(=(src.bowl (get-author-ship:utils author.essay.c-post)) (is-admin:ca-perms src.bowl))
      ?>  (lte (met 3 (jam essay.c-post)) size-limit)
      =/  post  (get:on-v-posts:c posts.channel id.c-post)
      ?~  post  not-found
      ?:  ?=(%| -.u.post)  not-found
      ?>  |(=(src.bowl (get-author-ship:utils author.u.post)) (is-admin:ca-perms src.bowl))
      =^  result=(each event:h cord)  cor
        =/  =event:h  [%on-post %edit +.u.post essay.c-post]
        (run-hooks event nest 'edit blocked')
      ?:  ?=(%| -.result)
        [[%| [%not-authorized p.result]] ca-core]
      =/  =essay:c
        ?>  ?=([%on-post %edit *] p.result)
        essay.p.result
      ::TODO  could optimize and no-op if the edit is identical to current
      =/  new=v-post:c  [+<.u.post(mod-at now.bowl) +(rev.u.post) essay]
      :-  [%& `[%post id.c-post %set &+new]]
      ca-core(posts.channel (put:on-v-posts:c posts.channel id.c-post &+new))
    ::
        %del
      =/  post  (get:on-v-posts:c posts.channel id.c-post)
      ?~  post  no-op
      ?:  ?=(%| -.u.post)  no-op
      ?>  |(=(src.bowl (get-author-ship:utils author.u.post)) (is-admin:ca-perms src.bowl))
      =^  result=(each event:h cord)  cor
        =/  =event:h  [%on-post %del +.u.post]
        (run-hooks event nest 'delete blocked')
      ?:  ?=(%| -.result)
        [[%| [%not-authorized p.result]] ca-core]
      ::  a deleted post cannot stay pinned or arranged: drop it from
      ::  the order and let subscribers know
      ::
      =/  arranged=arranged-posts:c  +.order.channel
      =?  ca-core  ?=(^ arranged)
        =/  remaining  (skip u.arranged |=(id=id-post:c =(id id.c-post)))
        =/  next=arranged-posts:c  ?~(remaining ~ `remaining)
        =^  changed  order.channel  (next-rev:c order.channel next)
        ?.  changed  ca-core
        (ca-update %order order.channel)
      =/  =tombstone:c
        =,  +.u.post
        [id author seq now.bowl]
      :-  [%& `[%post id.c-post %set |+tombstone]]
      ca-core(posts.channel (put:on-v-posts:c posts.channel id.c-post |+tombstone))
    ::
        ?(%add-react %del-react)
      =/  post  (get:on-v-posts:c posts.channel id.c-post)
      ?~  post  not-found
      ?:  ?=(%| -.u.post)  not-found
      =^  result=(each event:h cord)  cor
        =/  =event:h
          =*  post-author  (get-author-ship:utils p.c-post)
          :*  %on-post  %react  +.u.post
              ?:  ?=(%del-react -.c-post)  [post-author ~]
              [post-author `q.c-post]
          ==
        (run-hooks event nest 'react action blocked')
      ?:  ?=(%| -.result)
        [[%| [%not-authorized p.result]] ca-core]
      =/  new=$>(?(%add-react %del-react) c-post:c)
        ?>  ?=([%on-post %react *] p.result)
        ?~  react.p.result
          [%del-react id.c-post ship.p.result]
        [%add-react id.c-post [ship u.react]:p.result]
      ::  if we get reacts trying to pass shortcodes off as unicode
      ::  (due to non-compliant clients putting garbage in the field)
      ::  detect those and replace the shortcode with its unicode.
      ::  we assume %any to be intentional and leave it untouched.
      ::
      =?  new  ?=(%add-react -.new)
        ?^  q.new                new
        ?~  moj=(kill:em q.new)  new
        new(q u.moj)
      =/  [update=? reacts=v-reacts:c]
        (ca-c-react reacts.u.post new)
      ?.  update  no-op
      :-  [%& `[%post id.c-post %reacts reacts]]
      %=  ca-core
          posts.channel
        %+  put:on-v-posts:c
          posts.channel
        [id.c-post u.post(reacts reacts, mod-at now.bowl)]
      ==
    ::
        %reply
      =/  post  (get:on-v-posts:c posts.channel id.c-post)
      ?~  post  not-found
      ?:  ?=(%| -.u.post)  not-found
      ::  if we get reacts trying to pass shortcodes off as unicode
      ::  (due to non-compliant clients putting garbage in the field)
      ::  detect those and replace the shortcode with its unicode.
      ::  we assume %any to be intentional and leave it untouched.
      ::
      =?  c-reply.c-post  ?=(%add-react -.c-reply.c-post)
        ?^  q.c-reply.c-post                c-reply.c-post
        ?~  moj=(kill:em q.c-reply.c-post)  c-reply.c-post
        c-reply.c-post(q u.moj)
      =/  [res=(each (unit u-post:c) [action-error:venter @t]) replies=v-replies:c next-ca=_ca-core]
        (ca-c-reply +.u.post c-reply.c-post)
      =.  ca-core  next-ca
      =.  replies.u.post  replies
      ?:  ?=(%| -.res)  [res ca-core]
      ?~  p.res  no-op
      :-  [%& `[%post id.c-post u.p.res]]
      %=  ca-core
          posts.channel
        %+  put:on-v-posts:c
          posts.channel
        [id.c-post u.post(mod-at now.bowl)]
      ==
    ==
  ::
  ++  ca-c-reply
    |=  [parent=v-post:c =c-reply:c]
    ~>  %spin.['ca-c-reply']
    ^-  [(each (unit u-post:c) [action-error:venter @t]) v-replies:c _ca-core]
    =*  replies    replies.parent
    =*  no-op      [[%& ~] replies ca-core]
    =*  not-found  [[%| [%not-found 'reply not found']] replies ca-core]
    ?-    -.c-reply
        %add
      ?>  =(src.bowl (get-author-ship:utils author.reply-essay.c-reply))
      ?>  (lte (met 3 (jam reply-essay.c-reply)) size-limit)
      =/  id=id-reply:c
        |-
        =/  reply  (get:on-v-replies:c replies now.bowl)
        ?~  reply  now.bowl
        $(now.bowl `@da`(add now.bowl ^~((div ~s1 (bex 16)))))
      =/  reply-seal=v-reply-seal:c  [id ~]
      =/  new=v-reply:c  [reply-seal 0 reply-essay.c-reply]
      =^  result=(each event:h cord)  cor
        =/  =event:h  [%on-reply %add parent new]
        (run-hooks event nest 'reply blocked')
      ?:  ?=(%| -.result)
        [[%| [%not-authorized p.result]] replies ca-core]
      =.  new
        ?>  ?=([%on-reply %add *] p.result)
        reply.p.result
      :-  [%& `[%reply id %set &+new]]
      [(put:on-v-replies:c replies id &+new) ca-core]
    ::
        %edit
      =/  reply  (get:on-v-replies:c replies id.c-reply)
      ?~  reply  not-found
      ?:  ?=(%| -.u.reply)  not-found
      ?>  =(src.bowl (get-author-ship:utils author.u.reply))
      ?>  (lte (met 3 (jam reply-essay.c-reply)) size-limit)
      =^  result=(each event:h cord)  cor
        =/  =event:h  [%on-reply %edit parent +.u.reply reply-essay.c-reply]
        (run-hooks event nest 'edit blocked')
      ?:  ?=(%| -.result)
        [[%| [%not-authorized p.result]] replies ca-core]
      =/  =reply-essay:c
        ?>  ?=([%on-reply %edit *] p.result)
        reply-essay.p.result
      ::TODO  could optimize and no-op if the edit is identical to current
      =/  new=v-reply:c  [+<.u.reply +(rev.u.reply) reply-essay]
      :-  [%& `[%reply id.c-reply %set &+new]]
      [(put:on-v-replies:c replies id.c-reply &+new) ca-core]
    ::
        %del
      =/  reply  (get:on-v-replies:c replies id.c-reply)
      ?~  reply  no-op
      ?:  ?=(%| -.u.reply)  no-op
      ?>  |(=(src.bowl (get-author-ship:utils author.u.reply)) (is-admin:ca-perms src.bowl))
      =^  result=(each event:h cord)  cor
        =/  =event:h  [%on-reply %del parent +.u.reply]
        (run-hooks event nest 'delete blocked')
      ?:  ?=(%| -.result)
        [[%| [%not-authorized p.result]] replies ca-core]
      =/  =tombstone:c
        =,  +.u.reply
        [id author seq=0 now.bowl]
      :-  [%& `[%reply id.c-reply %set |+tombstone]]
      [(put:on-v-replies:c replies id.c-reply |+tombstone) ca-core]
    ::
        ?(%add-react %del-react)
      =/  reply  (get:on-v-replies:c replies id.c-reply)
      ?~  reply  not-found
      ?:  ?=(%| -.u.reply)  not-found
      =^  result=(each event:h cord)  cor
        =/  =event:h
          :*  %on-reply  %react  parent  +.u.reply
              ?:  ?=(%del-react -.c-reply)  [(get-author-ship:utils p.c-reply) ~]
              [(get-author-ship:utils p.c-reply) `q.c-reply]
          ==
        (run-hooks event nest 'react blocked')
      ?:  ?=(%| -.result)
        [[%| [%not-authorized p.result]] replies ca-core]
      =/  new=$>(?(%add-react %del-react) c-reply:c)
        ?>  ?=([%on-reply %react *] p.result)
        ?~  react.p.result  [%del-react id.c-reply ship.p.result]
        [%add-react id.c-reply [ship u.react]:p.result]
      =/  [update=? reacts=v-reacts:c]
        (ca-c-react reacts.u.reply new)
      ?.  update  no-op
      :-  [%& `[%reply id.c-reply %reacts reacts]]
      [(put:on-v-replies:c replies id.c-reply u.reply(reacts reacts)) ca-core]
    ==
  ::
  ++  ca-c-react
    |=  [reacts=v-reacts:c =c-react:c]
    ~>  %spin.['ca-c-react']
    ^-  [changed=? v-reacts:c]
    =/  =author:c
      ?:  ?=(%add-react -.c-react)
        p.c-react
      p.c-react
    ?>  ?|  =(src.bowl our.bowl)
            =(src.bowl (get-author-ship:utils author))
        ==
    =/  new-react  ?:(?=(%add-react -.c-react) `q.c-react ~)
    =/  [changed=? new-rev=@ud]
      =/  old-react  (~(get by reacts) author)
      ?~  old-react  &+0
      ?:  =(new-react old-react)
        |+rev.u.old-react
      &++(rev.u.old-react)
    ?.  changed  [| reacts]
    &+(~(put by reacts) author new-rev new-react)
  ::
  ++  ca-update
    |=  =u-channel:c
    ~>  %spin.['ca-update']
    ^+  ca-core
    =/  time
      |-
      =/  reply  (get:log-on:c log.channel now.bowl)
      ?~  reply  now.bowl
      $(now.bowl `@da`(add now.bowl ^~((div ~s1 (bex 16)))))
    =/  =update:c  [time u-channel]
    ::
    =.  log.channel  (put:log-on:c log.channel update)
    (ca-give-update update)
  ::
  ++  ca-subscription-paths
    ~>  %spin.['ca-subscription-paths']
    ^-  (list path)
    %+  skim  ~(tap in (~(gas in *(set path)) (turn ~(val by sup.bowl) tail)))
    |=  =path
    =((scag 3 path) ca-sub-path)
  ::
  ++  ca-give-update
    |=  =update:c
    ~>  %spin.['ca-give-update']
    ^+  ca-core
    =/  paths  ca-subscription-paths
    ?:  =(~ paths)
      ca-core
    (give %fact paths %channel-update update)
  ::
  ++  ca-subscriptions
    ~>  %spin.['ca-subscriptions']
    ^-  (set [ship path])
    %+  roll  ~(val by sup.bowl)
    |=  [[=ship =path] out=(set [ship path])]
    ?.  =((scag 3 path) ca-sub-path)
      out
    (~(put in out) [ship path])
  ::
  ++  ca-migrate
    ^+  ca-core
    =/  paths  ca-subscription-paths
    %-  emil
    %+  turn  paths
    |=  =path
    =/  =log:c
      ?.  ?=([@ @ @ @ ~] path)  log.channel
      =/  after  (slaw %da i.t.t.t.path)
      ?~  after  log.channel
      (lot:log-on:c log.channel after ~)
    [%give %fact ~[path] %channel-logs log]
  ::
  ++  ca-revoke
    |=  her=ship
    ~>  %spin.['ca-revoke']
    ^+  ca-core
    %+  roll  ~(tap in ca-subscriptions)
    |=  [[=ship =path] ca=_ca-core]
    ?.  =(ship her)  ca
    (emit:ca %give %kick ~[path] `ship)
  ::
  ++  ca-recheck
    |=  sects=(set sect:v0:gv)
    ~>  %spin.['ca-recheck']
    ::  if we have sects, we need to delete them from writers
    =?  ca-core  !=(sects ~)
      =/  =c-channels:c  [%channel nest %del-writers sects]
      =/  =rail  [%channel-command c-channels]
      (emit %pass ca-area %agent [our.bowl dap.bowl] %poke rail)
    ::  if subs read permissions removed, kick
    %+  roll  ~(tap in ca-subscriptions)
    |=  [[=ship =path] ca=_ca-core]
    ?:  (can-read:ca-perms:ca ship)  ca
    (emit:ca %give %kick ~[path] `ship)
  ::  +ca-full-recheck: sync permissions to current group state
  ::
  ::  nb: here sects is the current set of group roles.
  ::
  ::  +ca-recheck performs incremental book-keeping when prompted
  ::  by a relevant groups response. however, if a group state has been
  ::  reset, we need to perform a deeper permission sync:
  ::  (1) scan our channels and remove any missing group roles from the
  ::      writers set.
  ::  (2) scan the list of subscribers and kick those without
  ::      read permissions.
  ::
  ++  ca-full-recheck
    |=  sects=(set sect:v0:gv)
    ~>  %spin.['ca-full-recheck']
    ::  if we have sects, we need to sync channel writers
    ::  to remove any missing sects.
    ::
    =/  missing=(set sect:v0:gv)
      (~(dif in writers.perm.channel) sects)
    =?  ca-core  !=(missing ~)
      =/  =c-channels:c  [%channel nest %del-writers missing]
      =/  =rail  [%channel-command c-channels]
      (emit %pass ca-area %agent [our.bowl dap.bowl] %poke rail)
    ::  if subs read permissions removed, kick
    %+  roll  ~(tap in ca-subscriptions)
    |=  [[=ship =path] ca=_ca-core]
    ?:  (can-read:ca-perms:ca ship)  ca
    (emit:ca %give %kick ~[path] `ship)
  ::
  ++  ca-said
    |=  =plan:c
    ~>  %spin.['ca-said']
    ^+  ca-core
    =.  ca-core
      %^  give  %fact  ~
      ?.  (can-read:ca-perms src.bowl)
        channel-denied+~
      unsafe+(said-3:utils nest plan posts.channel)
    (give %kick ~ ~)
  --
++  scry-path
  |=  [=dude:gall =path]
  ~>  %spin.['scry-path']
  %+  welp
  /(scot %p our.bowl)/[dude]/(scot %da now.bowl)
  path
++  get-hook-bowl
  |=  [channel=(unit [nest:c v-channel:c]) =config:h]
  ~>  %spin.['get-hook-bowl']
  ^-  bowl:h
  =/  group=(unit group:v9:gv)
    ?~  channel  ~
    =*  flag  group.perm.u.channel
    %-  some
    ?.  .^(? %gu (scry-path %groups /$))  *group:v9:gv
    ?.  .^(? %gu (scry-path %groups /groups/(scot %p p.flag)/[q.flag]))
      *group:v9:gv
    .^(group:v9:gv %gx (scry-path %groups /v2/groups/(scot %p p.flag)/[q.flag]/noun))
  :*  channel
      group
      v-channels
      *hook:h  ::  we default this because each hook will replace with itself
      config
      [now our src eny]:bowl
  ==
::
++  ho-core
  |_  [id=id-hook:h =hook:h gone=_|]
  ++  ho-core  .
  ++  emit  |=(=card ho-core(cor (^emit card)))
  ++  emil  |=(caz=(list card) ho-core(cor (^emil caz)))
  ++  give  |=(=gift:guard ho-core(cor (^give gift)))
  ++  ho-abet
    %_  cor
        hooks.hooks
      ?:(gone (~(del by hooks.hooks) id) (~(put by hooks.hooks) id hook))
    ==
  ::
  ++  ho-abed
    |=  i=id-hook:h
    ~>  %spin.['ho-abed']
    ho-core(id i, hook (~(got by hooks.hooks) i))
  ::
  ++  ho-add
    |=  [name=@t src=@t]
    ~>  %spin.['ho-add']
    ^+  ho-core
    =.  id
      =+  i=(end 7 eny.bowl)
      |-(?:((~(has by hooks.hooks) i) $(i +(i)) i))
    =/  result=(each vase tang)
      (compile:utils src)
    =/  compiled
      ?:  ?=(%| -.result)
        ((slog 'compilation result:' p.result) ~)
      `p.result
    =.  hook  [id %0 name *data:m src compiled !>(~) ~]
    =/  error=(unit tang)
      ?:(?=(%& -.result) ~ `p.result)
    (ho-give-response [%set id name src meta.hook error])
  ++  ho-edit
    |=  [name=(unit @t) src=(unit @t) meta=(unit data:m)]
    ~>  %spin.['ho-edit']
    =?  src.hook  ?=(^ src)  u.src
    =/  result=(each vase tang)
      (compile:utils src.hook)
    ?:  ?=(%| -.result)
      %-  ho-give-response
      [%set id name.hook src.hook meta.hook `p.result]
    =?  name.hook  ?=(^ name)  u.name
    =?  meta.hook  ?=(^ meta)  u.meta
    =.  compiled.hook  `p.result
    %-  ho-give-response
    [%set id name.hook src.hook meta.hook ~]
  ::
  ++  ho-del
    =.  gone  &
    =.  cor
      %+  roll
        ~(tap by (~(gut by crons.hooks) id *cron:h))
      |=  [[=origin:h =job:h] cr=_cor]
      (unschedule-cron:cr origin job)
    =.  crons.hooks  (~(del by crons.hooks) id)
    =.  order.hooks
      %+  roll
        ~(tap by order.hooks)
      |=  [[=nest:c ids=(list id-hook:h)] or=(map nest:c (list id-hook:h))]
      =-  (~(put by or) nest -)
      (skip ids |=(i=id-hook:h =(id i)))
    =.  waiting.hooks
      %+  roll
        ~(tap by waiting.hooks)
      |=  [[=id-wait:h w=[* waiting-hook:h]] wh=_waiting.hooks]
      ?.  =(id hook.w)  wh
      (~(del by wh) id-wait)
    (ho-give-response [%gone id])
  ++  ho-configure
    |=  [=nest:c =config:h]
    ~>  %spin.['ho-configure']
    ^+  ho-core
    =.  config.hook  (~(put by config.hook) nest config)
    (ho-give-response [%config id nest config])
  ++  ho-cron
    |=  [=origin:h schedule=$@(@dr schedule:h) =config:h]
    ~>  %spin.['ho-cron']
    ^+  ho-core
    =?  schedule  ?=(@ schedule)
      [now.bowl schedule]
    ?>  ?=(^ schedule)
    =/  =cron:h  (~(gut by crons.hooks) id *cron:h)
    =/  =job:h  [id schedule config]
    =.  crons.hooks
      =-  (~(put by crons.hooks) id.hook -)
      (~(put by cron) origin job)
    =.  cor  (schedule-cron origin job)
    (ho-give-response [%cron id origin schedule config])
  ++  ho-rest
    |=  =origin:h
    ~>  %spin.['ho-rest']
    ^+  ho-core
    =/  crons  (~(got by crons.hooks) id)
    =/  cron  (~(got by crons) origin)
    =.  crons.hooks
      (~(put by crons.hooks) id (~(del by crons) origin))
    =.  cor  (unschedule-cron origin cron)
    (ho-give-response [%rest id origin])
  ++  ho-run-single
    |=  [=event:h prefix=tape =origin:h =config:h]
    ~>  %spin.['ho-run-single']
    =/  channel
      ?@  origin  ~
      ?~  ch=(~(get by v-channels) origin)  ~
      `[origin u.ch]
    =/  =bowl:h  (get-hook-bowl channel config)
    =/  return=(unit return:h)
      (run-hook:utils [event bowl(hook hook)] hook)
    ?~  return
      %-  (slog (crip "{prefix} {<id>} failed, running on {<origin>}") ~)
      ho-core
    %-  (slog (crip "{prefix} {<id>} ran on {<origin>}") ~)
    =.  hook  hook(state new-state.u.return)
    =.  cor  (run-hook-effects effects.u.return origin)
    ho-core
  ++  ho-give-response
    |=  =response:h
    ~>  %spin.['ho-give-response']
    (give %fact ~[/v0/hooks] hook-response-0+response)
  --
++  run-hooks
  |=  [=event:h =nest:c default=cord]
  ~>  %spin.['run-hooks']
  ^-  [(each event:h cord) _cor]
  =|  effects=(list effect:h)
  =/  order  (~(gut by order.hooks) nest ~)
  =/  channel  `[nest (~(got by v-channels) nest)]
  =/  =bowl:h  (get-hook-bowl channel *config:h)
  |-
  ?~  order
    [&+event (run-hook-effects effects nest)]
  =*  next  $(order t.order)
  =/  hook  (~(got by hooks.hooks) i.order)
  =.  bowl  bowl(hook hook, config (~(gut by config.hook) nest ~))
  =/  return=(unit return:h)
    (run-hook:utils [event bowl] hook)
  ?~  return  next
  =*  result  result.u.return
  =.  effects  (weld effects effects.u.return)
  =.  hooks.hooks  (~(put by hooks.hooks) i.order hook(state new-state.u.return))
  ?:  ?=(%denied -.result)
    =/  reason=cord  (fall msg.result default)
    =.  cor  (run-hook-effects effects nest)
    =.  cor
      %-  emit
      %-  unsafe:guard
      %^  tell:log  %warn
        ~['channels-server: hook denied action' reason]
      ~['nest'^s+(spat /[kind.nest]/(scot %p ship.nest)/[name.nest])]
    [|+reason cor]
  =.  event  event.result
  next
++  wake-hook
  |=  =(pole knot)
  ~>  %spin.['wake-hook']
  ^+  cor
  ?+  pole  ~|(bad-arvo-take+pole !!)
      [%waiting id=@ ~]
    =/  id=id-hook:h  (slav %uv id.pole)
    ?~  wh=(~(get by waiting.hooks) id)  cor
    ::  make sure we clean up
    =.  waiting.hooks  (~(del by waiting.hooks) id)
    ::  ignore premature fires
    ?:  (lth now.bowl fires-at.u.wh)  cor
    =*  origin  origin.u.wh
    =/  hook  (~(got by hooks.hooks) hook.u.wh)
    =/  config  ?@(origin ~ (~(gut by config.hook) origin ~))
    =/  args  [[%wake +.u.wh] "waiting hook" origin config]
    ho-abet:(ho-run-single:(ho-abed:ho-core hook.u.wh) args)
  ::
      [%cron id=@ kind=?(%chat %diary %heap) ship=@ name=@ ~]
    =/  id=id-hook:h  (slav %uv id.pole)
    =/  =origin:h  [kind.pole (slav %p ship.pole) name.pole]
    ::  if unscheduled, ignore
    ?~  cron=(~(get by crons.hooks) id)  cor
    ?~  job=(~(get by u.cron) origin)  cor
    ::  ignore premature fires
    ?:  (lth now.bowl next.schedule.u.job)  cor
    =.  next.schedule.u.job
      ::  we don't want to run the cron for every iteration it would
      ::  have run 'offline', so we check here to make sure that the
      ::  next fire time is in the future
      ::
      =/  next  (add [next repeat]:schedule.u.job)
      |-
      ?:  (gte next now.bowl)  next
      $(next (add next repeat.schedule.u.job))
    =.  crons.hooks
      %+  ~(put by crons.hooks)  id
      (~(put by u.cron) origin u.job)
    =.  cor
      (schedule-cron origin u.job)
    =/  args  [[%cron ~] "cron job" origin config.u.job]
    ho-abet:(ho-run-single:(ho-abed:ho-core id-hook.u.job) args)
  ==
++  schedule-cron
  |=  [=origin:h =job:h]
  ~>  %spin.['schedule-cron']
  ^+  cor
  =/  wire
    %+  welp  /hooks/cron/(scot %uv id-hook.job)
    ?@  origin  ~
    /[kind.origin]/(scot %p ship.origin)/[name.origin]
  (emit [%pass wire %arvo %b %wait next.schedule.job])
++  unschedule-cron
  |=  [=origin:h =job:h]
  ~>  %spin.['unschedule-cron']
  =/  wire
    %+  welp  /hooks/cron/(scot %uv id-hook.job)
    ?@  origin  ~
    /[kind.origin]/(scot %p ship.origin)/[name.origin]
  (emit [%pass wire %arvo %b %rest next.schedule.job])
++  schedule-waiting
  |=  wh=waiting-hook:h
  ~>  %spin.['schedule-waiting']
  =/  =wire  /hooks/waiting/(scot %uv id.wh)
  (emit [%pass wire %arvo %b %wait fires-at.wh])
++  unschedule-waiting
  |=  id=id-hook:h
  ~>  %spin.['unschedule-waiting']
  ^+  cor
  ?~  previous=(~(get by waiting.hooks) id)  cor
  =/  =wire  /hooks/waiting/(scot %uv id.u.previous)
  (emit [%pass wire %arvo %b %rest fires-at.u.previous])
++  run-hook-effects
  |=  [effects=(list effect:h) =origin:h]
  ~>  %spin.['run-hook-effects']
  ^+  cor
  |-
  ?~  effects
    cor
  =/  =effect:h  i.effects
  =;  new-cor=_cor
    =.  cor  new-cor
    $(effects t.effects)
  ?-  -.effect
      %channels
    ::  Run channel effects after normal cards in the same event so the
    ::  originating post update has time to commit/propagate first.
    =/  =rail  channel-action-2+`a-channels:v10:cv`a-channels.effect
    (emit-late [%pass /hooks/effect %agent [our.bowl %channels] %poke rail])
  ::
      %groups
    =/  =rail  !! ::group-action-4+`a-groups:v7:gv`a-groups.effect
    (emit [%pass /hooks/effect %agent [our.bowl %groups] %poke rail])
  ::
      %activity
    =/  =rail  activity-action+`action:v8:av`action.effect
    (emit [%pass /hooks/effect %agent [our.bowl %activity] %poke rail])
  ::
      %dm
    =/  =rail  chat-dm-action+`action:dm:v3:chv`action.effect
    (emit [%pass /hooks/effect %agent [our.bowl %chat] %poke rail])
  ::
      %club
    =/  =rail  chat-club-action+`action:club:v3:chv`action.effect
    (emit [%pass /hooks/effect %agent [our.bowl %chat] %poke rail])
  ::
      %contacts
    =/  =rail  !! ::contacts-action-1+action.effect
    (emit [%pass /hooks/effect %agent [our.bowl %contacts] %poke rail])
  ::
      %wait
    =/  =wire  /hooks/waiting/(scot %uv id.effect)
    =.  cor  (unschedule-waiting id.effect)
    =.  waiting.hooks
      (~(put by waiting.hooks) id.effect [origin +.effect])
    (schedule-waiting +.effect)
  ==
++  get-hook-template
  |=  =nest:c
  ~>  %spin.['get-hook-template']
  ^-  template:h
  =/  order=(list id-hook:h)  (~(got by order.hooks) nest)
  =/  crons=(list [id-hook:h job:h])
    %+  murn  ~(tap by crons.hooks)
    |=  [=id-hook:h =cron:h]
    ?~  job=(~(get by cron) nest)  ~
    `[id-hook u.job]
  =/  ids=(list id-hook:h)  (welp order (turn crons head))
  =/  hooks=(map id-hook:h hook:h)
    %-  ~(gas by *(map id-hook:h hook:h))
    ^-  (list [id-hook:h hook:h])
    %+  turn  ids
    |=  =id-hook:h
    ^-  [id-hook:h hook:h]
    =/  hook  (~(got by hooks.hooks) id-hook)
    =/  config  (~(gut by config.hook) nest ~)
    =/  config-map  (~(put by *(map nest:c config:h)) nest config)
    :-  id-hook
    hook(compiled ~, state !>(~), config config-map)
  :*  nest
      hooks
      order
      crons
  ==
++  setup-hook-template
  |=  [=nest:c =template:h]
  ~>  %spin.['setup-hook-template']
  ^+  cor
  =.  order.hooks
    (~(put by order.hooks) nest order.template)
  =.  crons.hooks
    %-  ~(gas by crons.hooks)
    %+  turn  crons.template
    |=  [=id-hook:h =job:h]
    :-  id-hook
    (~(put by *cron:h) nest job)
  =.  hooks.hooks
    %-  ~(gas by hooks.hooks)
    %+  turn
      ~(tap by hooks.template)
    |=  [=id-hook:h =hook:h]
    =/  result=(each vase tang)
      (compile:utils src.hook)
    =/  compiled
      ?:  ?=(%| -.result)
        ((slog 'compilation result:' p.result) ~)
      `p.result
    ?~  old-config=(~(get by config.hook) from.template)
      [id-hook hook(config ~, compiled compiled)]
    [id-hook hook(config (my [nest u.old-config] ~), compiled compiled)]
  =/  crons  crons.template
  |-
  ?~  crons  cor
  =*  cron  +.i.crons
  =/  fires-at
    ?:  (gth next.schedule.cron now.bowl)
      next.schedule.cron
    (add now.bowl repeat.schedule.cron)
  =.  cor  (schedule-cron nest cron(next.schedule fires-at))
  $(crons t.crons)
++  get-channel-hooks-preview
  |=  =nest:c
  ~>  %spin.['get-channel-hooks-preview']
  ^-  channel-preview:h
  =/  =template:h  (get-hook-template nest)
  %+  turn
    ~(tap by hooks.template)
  |=  [=id-hook:h =hook:h]
  [name.hook meta.hook]
--
