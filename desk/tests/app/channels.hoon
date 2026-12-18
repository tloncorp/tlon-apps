/-  g=groups, gv=groups-ver, c=channels, cv=channels-ver
/+  *test-agent, test, utils=channel-utils, s=subscriber, imp=import-aid, venter
/=  channels-agent  /app/channels
|%
+$  current-state
  $:  %20
      =v-channels:c
      voc=(map [nest:c plan:c] (unit said:c))
      hidden-posts=(set id-post:c)
      debounce=(jug nest:c @da)  ::  temporary bandaid
      last-updated=(list [=nest:c =time])  ::  newest first, one-per-nest
    ::
      ::  .pending-ref-edits: for migration, see also +poke %negotiate-notif
      ::
      pending-ref-edits=(jug ship [=kind:c name=term])
      :: delayed resubscribes
      =^subs:s
      =pimp:imp
      reqs=(state:venter (body:venter ~))
  ==
::
++  dap  %channels-test
++  server-dap  %channels-test-server
++  negotiate  /~/negotiate/inner-watch/~zod/[server-dap]
++  sub-wire  /chat/(scot %p ~zod)/test
++  negotiate-wire  (weld negotiate /chat/(scot %p ~zod)/test)
++  chk-wire  (weld negotiate-wire /checkpoint)
++  chk-path  /chat/test/checkpoint/before/100
++  the-dock  [~zod server-dap]
++  the-nest  [%chat ~zod %test]
++  the-group  [~zod %test]
++  scry
  |=  =(pole knot)
  ?+  pole  ~|(`path`pole !!)
    [%j @ %vile @ ~]
      =/  key  sec:ex:(pit:nu:cric:crypto 8 ~zod %b ~)
      `!>((jam `feed:jael`[[%2 ~] ~zod 0 [1 key] ~]))
    [%gu ship=@t %activity @ ~ ~]  `!>(|)
    [%gx @ %groups @ %v2 %groups host=@ term=@ %noun ~]  `!>(*group:v9:gv)
  ==
::
++  test-checkpoint-sub
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  channel-join
  =/  retry  (weld /~/retry (weld sub-wire /checkpoint))
  (check-subscription-loop chk-wire chk-wire the-dock chk-path retry)
++  test-updates-sub
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  channel-join
  ::  get checkpoint and start updates
  =/  =cage  [%channel-checkpoint !>(*u-checkpoint:c)]
  ;<  *  bind:m  (do-agent chk-wire the-dock %fact cage)
  =/  updates-wire  (weld negotiate-wire /updates)
  ::  kicking updates retries back to checkpoint
  =/  updates-retry  (weld /~/retry (weld sub-wire /checkpoint))
  ;<  *  bind:m  (do-agent updates-wire the-dock %watch-ack ~)
  (check-subscription-loop updates-wire chk-wire the-dock chk-path updates-retry)
++  test-backlog-sub
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  channel-join
  ;<  bw=bowl  bind:m  get-bowl
  ::  get checkpoint and start updates
  =/  last-post-time  (add now.bw 1)
  =/  last-post=v-post:c
    :-  [last-post-time 1 last-post-time ~ ~]
    [0 [[~ ~dev last-post-time] /chat ~ ~]]
  =/  posts=v-posts:c
    (gas:on-v-posts:c *v-posts:c ~[[last-post-time &+last-post]])
  =/  checkpoint  *u-checkpoint:c
  =/  =cage  [%channel-checkpoint !>(checkpoint(posts posts))]
  ;<  *  bind:m  (do-agent chk-wire the-dock %fact cage)
  =/  backlog-wire  (weld negotiate-wire /backlog)
  =/  backlog-path
    %+  welp  /chat/test/checkpoint/time-range
    /(scot:h136 %da *@da)/(scot:h136 %da last-post-time)
  =/  backlog-retry  (weld /~/retry (weld sub-wire /backlog))
  ;<  *  bind:m  (do-agent backlog-wire the-dock %watch-ack ~)
  (check-subscription-loop backlog-wire backlog-wire the-dock backlog-path backlog-retry)
++  check-subscription-loop
  |=  [sub=wire resub=wire =dock =path retry-wire=wire]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  bw=bowl  bind:m  get-bowl
  =/  now=time  now.bw
  ::  kick & resubscribe with delay
  ;<  caz=(list card)  bind:m  (do-agent sub dock %kick ~)
  =/  next=time  (add now ~s30)
  ;<  *  bind:m
  (ex-cards caz (ex-arvo retry-wire %b %wait next) ~)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(now next)))
  ::  wakeup & resubscribe no delay
  ;<  caz=(list card)  bind:m  (do-arvo retry-wire %behn %wake ~)
  (ex-cards caz (ex-task resub dock %watch path) ~)
++  channel-join
  =/  m  (mare ,(list card))
  ^-  form:m
  ::  join channel
  ;<  *  bind:m  (do-init dap channels-agent)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  ;<  *  bind:m  (do-poke %channel-action-1 !>([%channel the-nest %join the-group]))
  (do-agent chk-wire the-dock %watch-ack ~)
::
::  joining a channel we already hold must still give the %join response:
::  the client's join is a tracked poke waiting on it (else it times out and
::  rolls back), and %groups repairs .active-channels from it.
::
++  test-rejoin-gives-join-response
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-init dap channels-agent)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  =/  act=a-channels:v9:cv  [%channel the-nest %join the-group]
  ;<  caz=(list card)  bind:m  (do-poke %channel-action-1 !>(act))
  ;<  ~  bind:m  (ex-join-response "the join" caz)
  ;<  *  bind:m  (do-agent chk-wire the-dock %watch-ack ~)
  ;<  caz=(list card)  bind:m  (do-poke %channel-action-1 !>(act))
  ;<  ~  bind:m  (ex-join-response "the rejoin" caz)
  ::  a rejoin confirms the join, it doesn't redo it
  ::
  ^-  form:m
  |=  s=state
  ?.  (has-fact caz /unreads)  &+[~ s]
  |+['rejoin re-initialized the channel (gave unreads)']~
::
++  ex-join-response
  |=  [what=tape caz=(list card)]
  =/  m  (mare ,~)
  ^-  form:m
  |=  s=state
  =/  want  [the-nest %join the-group]
  ?:  ?&  (has-fact-noun caz /v4 %channel-response-5 want)
          (has-fact-noun caz /v1 %channel-response-2 want)
      ==
    &+[~ s]
  |+[leaf+"expected a %join response on /v4 and /v1 after {what}"]~
::
++  has-fact
  |=  [caz=(list card) =path]
  ^-  ?
  %+  lien  caz
  |=  car=card
  ?&  ?=([%give %fact *] car)
      !=(~ (find ~[path] paths.p.car))
  ==
::
++  has-fact-noun
  |=  [caz=(list card) =path =mark want=*]
  ^-  ?
  %+  lien  caz
  |=  car=card
  ?&  ?=([%give %fact *] car)
      !=(~ (find ~[path] paths.p.car))
      =(mark p.cage.p.car)
      =(want q.q.cage.p.car)
  ==
::
::  should have a temporary debounce bandaid in place that prevents messages
::  with the same sent-at timestamp from being sent repeatedly
::
++  test-debounce
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-init %channels channels-agent)
  ;<  *  bind:m
    %+  do-poke  %channel-action-1
    !>  ^-  a-channels:v9:cv
    [%create %chat %test *flag:gv:c 'title' 'desc' ~ ~ ~]
  ;<  save-1=vase  bind:m  get-save
  =/  send=a-channels:v9:cv
    =;  =essay:c
      [%channel [%chat ~zod %test] %post %add essay]
    [[*story:c ~zod sent=~2025.8.7] /chat ~ ~]
  ::  first time posting should process as normal:
  ::  give facts, update state.
  ::
  ;<  caz=(list card)  bind:m  (do-poke %channel-action-1 !>(send))
  ;<  ~  bind:m  (ex-cards caz [. . . . . . ~]:|=(* ~))
  ;<  save-2=vase  bind:m  get-save
  ;<  ~  bind:m
    ^-  form:m
    |=  s=state
    ?.  =(q.save-1 q.save-2)  &+[~ s]
    |+['expected state to change, it did not']~
  ::  second time posting should no-op:
  ::  no cards, state unchanged.
  ::
  ;<  caz=(list card)  bind:m  (do-poke %channel-action-1 !>(send))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  save-3=vase  bind:m  get-save
  ^-  form:m
  |=  s=state
  ?:  =(q.save-2 q.save-3)  &+[~ s]
  |+['expected state to be unchanged, but it changed']~
::
::  migration 7->8 used to drop message tombstones.
::  if we're in that state, we must recover them from the log.
::
++  test-sequence-fix
  |^  test
  ++  missing-key
    ~2025.6.25..14.41.11..9300
  ++  tombstone-key
    ~2025.6.25..14.41.13..585b
  ++  misnumber-key
    ~2025.6.25..14.41.14..84fa
  ++  sequence-fix-test-channel
    ^-  v-channel:c
    :-  ^-  global:v-channel:c
        :*  ^=  posts
            %+  gas:on-v-posts:c  ~
            :~  :*  key=missing-key
                    %&
                    [id=missing-key seq=1 mod-at=~2025.6.25..14.41.11..9300 replies=~ reacts=~]
                    rev=0
                    :*  content=[[%inline 'one' [%break ~] ~] ~]
                          author=~zod
                          sent=~2025.6.25..14.41.11..9062.4dd2.f1a9.fbe7
                    ==
                    [kind=/chat meta=~ blob=~]
                ==
                :*  key=tombstone-key
                    [%| *tombstone:c]
                ==
                :*  key=misnumber-key
                    %&
                    [id=misnumber-key seq=3 mod-at=~2025.6.25..14.41.14..84fa replies=~ reacts=~]
                    rev=0
                    :*  content=[[%inline 'three' [%break ~] ~] ~]
                          author=~zod
                          sent=~2025.6.25..14.41.14..6ccc.cccc.cccc.cccc
                    ==
                    [kind=/chat meta=~ blob=~]
                ==
            ==
          ::
            count=3
            *(rev:c arranged-posts:c)
            *(rev:c view:c)
            *(rev:c sort:c)
            *(rev:c perm:c)
            *(rev:c (unit @t))
        ==
    ^-  local:v-channel:c
    :*  *net:c
        *log:c
        *remark:c
        *window:v-channel:c
        *future:v-channel:c
        *pending-messages:c
        *last-updated:c
    ==
  ++  test
    %-  eval-mare
    =/  m  (mare ,~)
    =/  bad-state=current-state
      =;  chans=v-channels:c
        [%20 chans ~ ~ ~ ~ ~ *^subs:s *pimp:imp *(state:venter (body:venter ~))]
      =/  chan=v-channel:c
        sequence-fix-test-channel
      ::  bad 7->8 migration in old code had dropped the tombstone
      ::
      =.  posts.chan
        +:(del:on-v-posts:c posts.chan tombstone-key)
      ::  client has partial backlog, missing the first message
      ::
      =.  posts.chan
        +:(del:on-v-posts:c posts.chan missing-key)
      ::  client has consequently misnumbered the 3rd msg as the 2nd
      ::
      =.  count.chan  2
      =.  posts.chan
        %+  put:on-v-posts:c  posts.chan
        :-  misnumber-key
        =+  (got:on-v-posts:c posts.chan misnumber-key)
        ?>  ?=(%& -<)
        -(seq 2)
      (~(put by *v-channels:c) *nest:c chan)
    ::TODO  annoying, can't do +do-load directly, but it always calls
    ::      +on-save, even if we provide a vase
    :: ;<  *  bind:m  (do-init dap channels-agent)
    ;<  *  bind:m  (do-load channels-agent `!>(bad-state))
    ;<  caz=(list card)  bind:m
      =;  seqs=(list [id-post:c (unit @ud)])
        (do-poke %noun `vase`[-:!>(**) %sequence-numbers *nest:c 3 seqs])
      :~  [missing-key `1]
          [tombstone-key ~]
          [misnumber-key `3]
      ==
    ::
    ;<  ~  bind:m  (ex-cards caz ~)
    ;<  save=vase  bind:m  get-save
    =/  fixed-state=current-state
      =;  chans=v-channels:c
        [%20 chans ~ ~ ~ ~ ~ *^subs:s *pimp:imp *(state:venter (body:venter ~))]
      =/  chan=v-channel:c
        sequence-fix-test-channel
      ::  missing message will not have magically recovered,
      ::  but everything else should've been patched up
      ::
      =.  posts.chan
        +:(del:on-v-posts:c posts.chan missing-key)
      ::  now (after this test was initially written) we changed the behavior
      ::  ignore tombstones, those get requested separately, see below
      ::
      =.  posts.chan
        +:(del:on-v-posts:c posts.chan tombstone-key)
      (~(put by *v-channels:c) *nest:c chan)
    ::
    =.  save  (slot 3 save)  ::  move "through" discipline state
    =.  save  (slot 3 save)  ::  move "through" negotiate state
    (ex-equal save !>(fixed-state))
  --
::
::  migration 8->9 adds tombstone metadata. hosts can retrieve the metadata
::  from the log, but clients cannot, so they must ask the host.
::  this test checks whether clients apply the response from the host correctly.
::
++  test-tombstones-fix
  |^  test
  ++  missing-key
    ~2025.6.25..14.41.11..9300
  ++  tombstone-key
    ~2025.6.25..14.41.13..585b
  ++  overwrite-key
    ~2025.6.25..14.41.14..84fa
  ++  tombstone-fix-test-channel
    ^-  v-channel:c
    :-  ^-  global:v-channel:c
        :*  ^=  posts
            %+  gas:on-v-posts:c  ~
            :~  :*  key=missing-key
                    [%| missing-key ~sul seq=1 del-at=~2025.7.23..09.10.11]
                ==
                :*  key=tombstone-key
                    [%| tombstone-key ~syx seq=2 del-at=~2025.7.23..08.07.06]
                ==
                :*  key=overwrite-key
                    [%| overwrite-key ~fun seq=3 del-at=~2025.7.23..11.12.13]
                ==
            ==
          ::
            count=3
            *(rev:c arranged-posts:c)
            *(rev:c view:c)
            *(rev:c sort:c)
            *(rev:c perm:c)
            *(rev:c (unit @t))
        ==
    ^-  local:v-channel:c
    :*  *net:c
        *log:c
        *remark:c
        *window:v-channel:c
        *future:v-channel:c
        *pending-messages:c
        *last-updated:c
    ==
  ++  test
    %-  eval-mare
    =/  m  (mare ,~)
    =/  bad-state=current-state
      =;  chans=v-channels:c
        [%20 chans ~ ~ ~ ~ ~ *^subs:s *pimp:imp *(state:venter (body:venter ~))]
      =/  chan=v-channel:c
        tombstone-fix-test-channel
      ::  client had just bunted tombstones
      ::
      =.  posts.chan
        (put:on-v-posts:c posts.chan tombstone-key %| *tombstone:c)
      ::  client has partial backlog, missing the first message
      ::
      =.  posts.chan
        +:(del:on-v-posts:c posts.chan missing-key)
      ::  client is behind on updates somehow, has a live post,
      ::  but will receive a tombstone for it, must overwrite
      ::
      =.  posts.chan
        %^  put:on-v-posts:c  posts.chan
          overwrite-key
        :*  %&
            [id=overwrite-key seq=3 mod-at=~2025.6.25..14.41.11..9300 replies=~ reacts=~]
            rev=0
            :*  content=[[%inline 'one' [%break ~] ~] ~]
                  author=~zod
                  sent=~2025.6.25..14.41.11..9062.4dd2.f1a9.fbe7
            ==
            [kind=/chat meta=~ blob=~]
        ==
      (~(put by *v-channels:c) *nest:c chan)
    ::TODO  annoying, can't do +do-load directly, but it always calls
    ::      +on-save, even if we provide a vase
    :: ;<  *  bind:m  (do-init dap channels-agent)
    ::  edit carefully to work around lib negotiate state.
    ::  yes, the inner state is double-vased!
    ::
    :: ;<  save=vase  bind:m  get-save
    :: =.  save  (slop (slot 2 save) !>(!>(bad-state)))
    ;<  *  bind:m  (do-load channels-agent `!>(bad-state))
    ;<  caz=(list card)  bind:m
      =;  tombs=(list [id-post:v9:cv tombstone:v9:cv])
        (do-poke %noun -:!>(**) [%tombstones *nest:c tombs])
      :~  :*  key=missing-key
              [missing-key ~sul seq=1 del-at=~2025.7.23..09.10.11]
          ==
          :*  key=tombstone-key
              [tombstone-key ~syx seq=2 del-at=~2025.7.23..08.07.06]
          ==
          :*  key=overwrite-key
              [overwrite-key ~fun seq=3 del-at=~2025.7.23..11.12.13]
          ==
      ==
    ::
    ;<  ~  bind:m  (ex-cards caz ~)
    ;<  save=vase  bind:m  get-save
    =/  fixed-state=current-state
      =;  chans=v-channels:c
        [%20 chans ~ ~ ~ ~ ~ *^subs:s *pimp:imp *(state:venter (body:venter ~))]
      =/  chan=v-channel:c
        tombstone-fix-test-channel
      (~(put by *v-channels:c) *nest:c chan)
    ::
    =.  save  (slot 3 save)  ::  lib discipline
    =.  save  (slot 3 save)  ::  lib negotiate
    (ex-equal save !>(fixed-state))
  --
::
++  test-drop-bad-links
  =/  =story:c
    :~  [%block %image 'https://good.com/' 1 2 'alt']
        [%block %image 'data:image/png;bad' 1 2 'alt']
        [%block %image '#good' 1 2 'alt']
        [%block %link 'data:image/png;bad' ~]
        :-  %inline
        :~  [%link 'http://good.net/' 'txt']
            [%link 'data:image/png;bad' 'txt']
            [%link '#good' 'txt']
            [%link '/good' 'txt']
        ==
    ==
  %+  expect-eq:test
    !>  ^-  story:c
    :~  [%block %image 'https://good.com/' 1 2 'alt']
        [%block %image '' 1 2 'alt']
        [%block %image '#good' 1 2 'alt']
        [%block %link '' ~]
        :-  %inline
        :~  [%link 'http://good.net/' 'txt']
            [%link '' 'txt']
            [%link '#good' 'txt']
            [%link '/good' 'txt']
        ==
    ==
  !>((story:drop-bad-links:utils story))
::
++  test-venter-http-post-and-get
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap channels-agent)
  =/  rid=request-id:venter  0v1.23456.789ab
  =/  body-txt=@t
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['requestId' s+(scot %uv rid)]
        ['action' (frond:enjs:format 'pin' a+~)]
    ==
  =/  post-req=inbound-request:eyre
    [& | [%ipv4 .127.0.0.1] [%'POST' '/channels/~/v1' ~ `(as-octs:mimes:html body-txt)]]
  ;<  caz-post=(list card)  bind:m
    (do-poke %handle-http-request !>([`@ta`'eyre-post' post-req]))
  =/  get-req=inbound-request:eyre
    [& | [%ipv4 .127.0.0.1] [%'GET' (crip "/channels/~/v1/request/{(scow %uv rid)}") ~ ~]]
  ;<  caz-get=(list card)  bind:m
    (do-poke %handle-http-request !>([`@ta`'eyre-get' get-req]))
  ;<  ~  bind:m
    (ex-equal !>(&) !>((lien caz-post |=(c=card ?=([%give %fact [[%http-response %eyre-post ~] ~] %http-response-header *] c)))))
  (ex-equal !>(&) !>((lien caz-get |=(c=card ?=([%give %fact [[%http-response %eyre-get ~] ~] %http-response-header *] c)))))
--
