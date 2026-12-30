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
      creating=(map nest:c request-id:venter)
      debounced=(map [nest:c @da] [orig=request-id:venter dupes=(list request-id:venter)])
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
    [%gu ship=@t %search @ ~ ~]  `!>(|)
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
        [%20 chans ~ ~ ~ ~ ~ *^subs:s *pimp:imp *(state:venter (body:venter ~)) ~ ~]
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
        [%20 chans ~ ~ ~ ~ ~ *^subs:s *pimp:imp *(state:venter (body:venter ~)) ~ ~]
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
        [%20 chans ~ ~ ~ ~ ~ *^subs:s *pimp:imp *(state:venter (body:venter ~)) ~ ~]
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
        [%20 chans ~ ~ ~ ~ ~ *^subs:s *pimp:imp *(state:venter (body:venter ~)) ~ ~]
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
    [& | [%ipv4 .127.0.0.1] [%'POST' '/channels/~/v1' ~[['content-type' 'application/json']] `(as-octs:mimes:html body-txt)]]
  ;<  caz-post=(list card)  bind:m
    (do-poke %handle-http-request !>([`@ta`'eyre-post' post-req]))
  =/  get-req=inbound-request:eyre
    [& | [%ipv4 .127.0.0.1] [%'GET' (crip "/channels/~/v1/request/{(scow %uv rid)}") ~ ~]]
  ;<  caz-get=(list card)  bind:m
    (do-poke %handle-http-request !>([`@ta`'eyre-get' get-req]))
  ;<  ~  bind:m
    (ex-equal !>(&) !>((lien caz-post |=(c=card ?=([%give %fact [[%http-response %eyre-post ~] ~] %http-response-header *] c)))))
  (ex-equal !>(&) !>((lien caz-get |=(c=card ?=([%give %fact [[%http-response %eyre-get ~] ~] %http-response-header *] c)))))
::
++  rid-1  `request-id:venter`0v1.11111
++  rid-2  `request-id:venter`0v2.22222
++  rid-3  `request-id:venter`0v3.33333
::  posts are signed with our key, and the poster here is ~dev
::
++  dev-scry
  |=  =(pole knot)
  ?.  ?=([%j @ %vile @ ~] pole)  (scry pole)
  =/  key  sec:ex:(pit:nu:cric:crypto 8 ~dev %b ~)
  `!>((jam `feed:jael`[[%2 ~] ~dev 0 [1 key] ~]))
++  probe-wire  (weld negotiate (probe-wire:venter the-dock))
++  venter-sub-wire  (weld negotiate (sub-wire:venter the-dock))
++  a-post
  |=  sent=@da
  ^-  a-channels:v10:cv
  [%channel the-nest %post %add [[*story:c ~dev sent] /chat ~ ~]]
++  is-answer
  |=  res=(response:venter (body:venter ~))
  (is-fact (local-path:venter id.res) %channel-venter-response-1 res)
::  a host that has not said it answers requests gets the command every
::  release understands, on the channel's own wire, and is asked for next time
::
++  test-venter-post-to-unknown-host
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate dev-scry)
  ;<  *  bind:m  channel-join
  ;<  caz=(list card)  bind:m
    (do-poke %channel-venter-action-1 !>([rid-1 (a-post ~2025.8.7)]))
  ;<  ~  bind:m
    (ex-some "legacy command" caz (is-poke sub-wire the-dock %channel-command))
  ;<  ~  bind:m
    (ex-none "request" caz (is-poke sub-wire the-dock %channel-venter-command-1))
  ;<  ~  bind:m
    (ex-some "ok" caz (is-answer rid-1 %ok ~))
  ;<  ~  bind:m
    %^  ex-some  "probe"  caz
    (is-watch probe-wire the-dock /~/negotiate/version/[protocol:venter])
  ::  an older host refuses the probe, so the next post is sent the same way
  ::  without asking again
  ::
  ;<  *  bind:m  (do-agent probe-wire the-dock %watch-ack `~['no'])
  ;<  caz=(list card)  bind:m
    (do-poke %channel-venter-action-1 !>([rid-2 (a-post ~2025.8.8)]))
  ;<  ~  bind:m
    (ex-some "legacy command" caz (is-poke sub-wire the-dock %channel-command))
  ;<  ~  bind:m
    (ex-some "ok" caz (is-answer rid-2 %ok ~))
  %^  ex-none  "probe"  caz
  (is-watch probe-wire the-dock /~/negotiate/version/[protocol:venter])
::  a host that answers gets the request on the same wire as every other
::  command to the channel, and its answer settles the request
::
++  test-venter-post-to-answering-host
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate dev-scry)
  ;<  *  bind:m  channel-join
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-1 (a-post ~2025.8.7)]))
  ;<  caz=(list card)  bind:m  (do-agent probe-wire the-dock %watch-ack ~)
  ;<  ~  bind:m
    %^  ex-some  "probe leave"  caz
    |=(car=card ?=([%pass * %agent * %leave *] car))
  ;<  ~  bind:m
    %^  ex-some  "standing sub"  caz
    (is-watch venter-sub-wire the-dock (host-path:venter ~dev))
  ;<  *  bind:m  (do-agent venter-sub-wire the-dock %watch-ack ~)
  ;<  caz=(list card)  bind:m
    (do-poke %channel-venter-action-1 !>([rid-2 (a-post ~2025.8.8)]))
  ;<  ~  bind:m
    (ex-some "request" caz (is-poke sub-wire the-dock %channel-venter-command-1))
  ;<  ~  bind:m
    (ex-none "legacy command" caz (is-poke sub-wire the-dock %channel-command))
  ;<  ~  bind:m
    %^  ex-none  "no per-write watch"  caz
    |=(car=card ?=([%pass * %agent * %watch *] car))
  ;<  ~  bind:m
    (ex-none "early answer" caz (is-answer rid-2 %ok ~))
  ::  a resend of the same post is dropped without settling early, and shares
  ::  the original request's outcome when the host responds
  ::
  ;<  caz=(list card)  bind:m
    (do-poke %channel-venter-action-1 !>([rid-3 (a-post ~2025.8.8)]))
  ;<  ~  bind:m
    (ex-none "second request" caz (is-poke sub-wire the-dock %channel-venter-command-1))
  ;<  ~  bind:m
    (ex-none "no early ok for resend" caz (is-answer rid-3 %ok ~))
  ::  the host refuses the post; both original and duplicate receive the refusal
  ::
  =/  no=(response:venter (body:venter ~))
    [rid-2 %error %not-authorized 'not authorized']
  ;<  caz=(list card)  bind:m
    %^  do-agent  venter-sub-wire  the-dock
    [%fact %channel-venter-response-1 !>(no)]
  ;<  ~  bind:m
    (ex-some "host's answer" caz (is-answer no))
  (ex-some "duplicate gets refusal" caz (is-answer rid-3 %error %not-authorized 'not authorized'))
::  when the standing response sub is rejected or closed, any queued debounced
::  duplicate settles with the same terminal error
::
++  test-venter-debounced-watch-rejection-and-close
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate dev-scry)
  ;<  *  bind:m  channel-join
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-1 (a-post ~2025.8.7)]))
  ;<  *  bind:m  (do-agent probe-wire the-dock %watch-ack ~)
  ;<  *  bind:m  (do-agent venter-sub-wire the-dock %watch-ack ~)
  ::  case 1: standing sub %kick settles both original and debounced duplicate
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-2 (a-post ~2025.8.8)]))
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-3 (a-post ~2025.8.8)]))
  ;<  caz-kick=(list card)  bind:m
    (do-agent venter-sub-wire the-dock %kick ~)
  ;<  ~  bind:m
    (ex-some "orig settled on kick" caz-kick (is-answer rid-2 %error %unknown 'remote host closed request'))
  ;<  ~  bind:m
    (ex-some "dupe settled on kick" caz-kick (is-answer rid-3 %error %unknown 'remote host closed request'))
  ::  case 2: reconnect acks, then a standing sub %watch-ack nack settles both
  ;<  *  bind:m  (do-arvo (resub-wire:venter the-dock) %behn %wake ~)
  ;<  *  bind:m  (do-agent venter-sub-wire the-dock %watch-ack ~)
  =/  rid-4=request-id:venter  0v4.44444
  =/  rid-5=request-id:venter  0v5.55555
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-4 (a-post ~2025.8.9)]))
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-5 (a-post ~2025.8.9)]))
  ;<  caz-nack=(list card)  bind:m
    (do-agent venter-sub-wire the-dock %watch-ack `~[leaf+"no"])
  ;<  ~  bind:m
    (ex-some "orig settled on watch nack" caz-nack (is-answer rid-4 %error %unknown 'remote watch rejected'))
  (ex-some "dupe settled on watch nack" caz-nack (is-answer rid-5 %error %unknown 'remote watch rejected'))
::  a host that is slow to answer leaves the request pending, not failed,
::  and its answer still settles it
::
++  test-venter-slow-host-is-pending
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate dev-scry)
  ;<  *  bind:m  channel-join
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-1 (a-post ~2025.8.7)]))
  ;<  *  bind:m  (do-agent probe-wire the-dock %watch-ack ~)
  ;<  *  bind:m  (do-agent venter-sub-wire the-dock %watch-ack ~)
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-2 (a-post ~2025.8.8)]))
  ;<  caz=(list card)  bind:m
    (do-arvo (wake-wire:venter the-dock rid-2) %behn %wake ~)
  ;<  ~  bind:m
    (ex-some "pending" caz (is-answer rid-2 %pending %sending))
  ;<  caz=(list card)  bind:m
    %^  do-agent  venter-sub-wire  the-dock
    [%fact %channel-venter-response-1 !>(`(response:venter (body:venter ~))`[rid-2 %ok ~])]
  (ex-some "late ok" caz (is-answer rid-2 %ok ~))
::  creating a channel on its host goes through the usual create flow, and
::  the request is answered once the host has made it
::
++  test-venter-create
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-init dap channels-agent)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod)))
  =/  act=a-channels:v10:cv
    [%create %chat %test the-group 'title' 'desc' ~ ~ ~]
  ;<  caz=(list card)  bind:m  (do-poke %channel-venter-action-1 !>([rid-1 act]))
  ;<  ~  bind:m
    (ex-some "create command" caz (is-poke (weld sub-wire /create) the-dock %channel-command))
  ;<  ~  bind:m
    (ex-none "early answer" caz (is-answer rid-1 %ok ~))
  ::  a second create for the same channel conflicts
  ::
  ;<  caz=(list card)  bind:m  (do-poke %channel-venter-action-1 !>([rid-2 act]))
  ;<  ~  bind:m
    %^  ex-some  "conflict"  caz
    (is-answer rid-2 %error %conflict 'channel already exists')
  ;<  *  bind:m  (do-agent (weld sub-wire /create) the-dock %poke-ack ~)
  ;<  *  bind:m  (do-agent (weld negotiate-wire /create) the-dock %watch-ack ~)
  ;<  caz=(list card)  bind:m
    %^  do-agent  (weld negotiate-wire /create)  the-dock
    [%fact %channel-update !>(`update:c`[~2025.8.6 %create [~ the-group] ~])]
  (ex-some "ok" caz (is-answer rid-1 %ok ~))
::  a creation poke nack rolls back the provisional channel, does not watch
::  /create, and allows creating the same name again
::
++  test-venter-create-nack-rolls-back
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-init dap channels-agent)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod)))
  =/  act=a-channels:v10:cv
    [%create %chat %test the-group 'title' 'desc' ~ ~ ~]
  ;<  *  bind:m  (do-poke %channel-venter-action-1 !>([rid-1 act]))
  ;<  caz-nack=(list card)  bind:m
    (do-agent (weld sub-wire /create) the-dock %poke-ack `~[leaf+"denied"])
  ;<  ~  bind:m
    %^  ex-some  "create failed"  caz-nack
    (is-answer rid-1 %error %unknown 'channel creation failed')
  ;<  ~  bind:m
    %^  ex-none  "no watch after nack"  caz-nack
    (is-watch (weld negotiate-wire /create) the-dock /chat/test/create)
  ::  retrying the same channel name is not blocked by a phantom channel
  ::
  ;<  caz-retry=(list card)  bind:m
    (do-poke %channel-venter-action-1 !>([rid-2 act]))
  (ex-some "retry create command" caz-retry (is-poke (weld sub-wire /create) the-dock %channel-command))
::  eyre watches for the response before it sends the request, and a
::  request to a remote host is answered once the host answers
::
++  test-venter-http-remote-post
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  (set-scry-gate dev-scry)
  ;<  *  bind:m  channel-join
  ;<  *  bind:m
    (do-poke %channel-venter-action-1 !>([rid-1 (a-post ~2025.8.7)]))
  ;<  *  bind:m  (do-agent probe-wire the-dock %watch-ack ~)
  ;<  *  bind:m  (do-agent venter-sub-wire the-dock %watch-ack ~)
  ;<  *  bind:m  (do-watch /http-response/eyre-post)
  =/  body-txt=@t
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['requestId' s+(scot %uv rid-2)]
        :-  'action'
        %+  frond:enjs:format  'channel'
        %-  pairs:enjs:format
        :~  ['nest' s+'chat/~zod/test']
            ['action' (frond:enjs:format 'meta' s+'m')]
        ==
    ==
  =/  req=inbound-request:eyre
    [& | [%ipv4 .127.0.0.1] [%'POST' '/channels/~/v1' ~[['content-type' 'application/json']] `(as-octs:mimes:html body-txt)]]
  ;<  caz=(list card)  bind:m
    (do-poke %handle-http-request !>([`@ta`'eyre-post' req]))
  ;<  ~  bind:m
    (ex-some "request" caz (is-poke sub-wire the-dock %channel-venter-command-1))
  ;<  ~  bind:m
    %^  ex-none  "early http response"  caz
    |=(car=card ?=([%give %fact [[%http-response *] ~] *] car))
  ;<  caz=(list card)  bind:m
    %^  do-agent  venter-sub-wire  the-dock
    [%fact %channel-venter-response-1 !>(`(response:venter (body:venter ~))`[rid-2 %ok ~])]
  %^  ex-some  "http response"  caz
  |=(car=card ?=([%give %fact [[%http-response %eyre-post ~] ~] %http-response-header *] car))
--
