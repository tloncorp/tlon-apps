/-  c=channels, cv=channels-ver, gv=groups-ver, h=hooks
/+  *test-agent, imp=import-aid, venter, utils=channel-utils
/=  agent  /app/channels-server
::
|%
++  dap  %channels-server
::
+$  current-state
  [%17 =v-channels:v10:cv =hooks:h =pimp:imp reqs=(state:venter (body:venter ~))]
+$  state-15
  [%15 =v-channels:v10:cv =hooks:h =pimp:imp]
+$  state-8
  [%8 =v-channels:v8:cv =hooks:h =pimp:imp]
--
::
|%
::  channels agent will send pokes requesting sequence nrs, we must respond
::
++  test-send-sequence-nrs
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ::  channel doesn't exist, should no-op
  ::
  ;<  caz=(list card)  bind:m
    ((do-as ~fun) (do-poke %noun !>([%send-sequence-numbers *nest:c])))
  ;<  ~  bind:m  (ex-cards caz ~)
  ::  channel exists, should send list of seqs nrs
  ::
  =/  state=state-8
    =+  c=v8:cv
    =;  chan=v-channel:c
      [%8 (~(put by *v-channels:c) *nest:c chan) *hooks:h *pimp:imp]
    =;  posts
      :_  *local:v-channel:c
      ^-  global:v-channel:c
      [posts count=333 *(rev:c arranged-posts:c) *(rev:c view:c) *(rev:c sort:c) *(rev:c perm:c) *(rev:c (unit @t))]
    %+  gas:on-v-posts:c  ~
    =*  k  ~2025.8.4
    =;  p=v-post:c
      [k `p]~
    :*  [id=k seq=777 mod-at=k replies=~ reacts=~]
        rev=0
        [content=[[%inline 'a' ~] ~] author=~zod sent=k]
        [kind=/chat meta=~ blob=~]
    ==
  ::  edit carefully to work around lib negotiate state.
  ::
  ;<  save=vase  bind:m  get-save
  =.  save
    ;:  slop
      (slot 2 save)  ::  lib discipline
      (slot 6 save)  ::  lib negotiate
      !>(state)
    ==
  ;<  *  bind:m  (do-load agent `save)
  ;<  caz=(list card)  bind:m
    ((do-as ~fun) (do-poke %noun -:!>(**) [%send-sequence-numbers *nest:c]))
  %+  ex-cards  caz
  =/  =vase
    !>  :^  %sequence-numbers  *nest:c
      1
    ^-  (list [id-post:c (unit @ud)])
    :~  [~2025.8.4 `1]
    ==
  :~  (ex-poke /numbers [~fun %channels] %noun vase)
  ==
::  migration 7->8 used to drop message tombstones.
::  if we're in that state, we must recover them from the log.
::
++  test-tombstone-rescue
  |^  test
  ++  tombstone-rescue-key
    ~2025.6.25..14.41.13..585b
  ++  tombstone-rescue-test-channel-old
    =+  c=v8:cv
    ^-  v-channel:c
    :-  ^-  global:v-channel:c
        :*  ^=  posts
            %+  gas:on-v-posts:c  ~
            :~  :*  key=~2025.6.25..14.41.11..9300
                    ~
                    [id=~2025.6.25..14.41.11..9300 seq=1 mod-at=~2025.6.25..14.41.11..9300 replies=~ reacts=~]
                    rev=0
                    :*  content=[[%inline 'one' [%break ~] ~] ~]
                          author=~zod
                          sent=~2025.6.25..14.41.11..9062.4dd2.f1a9.fbe7
                    ==
                    [kind=/chat meta=~ blob=~]
                ==
                :*  key=tombstone-rescue-key
                    ~
                ==
                :*  key=~2025.6.25..14.41.14..84fa
                    ~
                    [id=~2025.6.25..14.41.14..84fa seq=3 mod-at=~2025.6.25..14.41.14..84fa replies=~ reacts=~]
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
      ::
        ^=  log
        %+  gas:log-on:c  ~
        :~  :*  key=~2025.6.25..14.41.11..9300
                %post
                id=~2025.6.25..14.41.11..9300
                %set
                ~
                [id=~2025.6.25..14.41.11..9300 seq=1 mod-at=~2025.6.25..14.41.11..9300 replies=~ reacts=~]
                rev=0
                :*  content=[[%inline 'one' [%break ~] ~] ~]
                    author=~zod
                    sent=~2025.6.25..14.41.11..9062.4dd2.f1a9.fbe7
                ==
                [kind=/chat meta=~ blob=~]
            ==
            :*  key=tombstone-rescue-key
                %post
                id=tombstone-rescue-key
                %set
                ~
                [id=tombstone-rescue-key seq=2 mod-at=~2025.6.25..14.41.13..585b replies=~ reacts=~]
                rev=0
                :*  content=[[%inline 'two' [%break ~] ~] ~]
                    author=~zod
                    sent=~2025.6.25..14.41.13..54bc.6a7e.f9db.22d0
                ==
                [kind=/chat meta=~ blob=~]
            ==
            :*  key=~2025.6.25..14.41.14..84fa
                %post
                id=~2025.6.25..14.41.14..84fa
                %set
                ~
                [id=~2025.6.25..14.41.14..84fa seq=3 mod-at=~2025.6.25..14.41.14..84fa replies=~ reacts=~]
                rev=0
                :*  content=[[%inline 'three' [%break ~] ~] ~]
                    author=~zod
                    sent=~2025.6.25..14.41.14..6ccc.cccc.cccc.cccc
                ==
                [kind=/chat meta=~ blob=~]
            ==
            :*  key=~2025.6.25..14.41.25..8ccf
                [%post id=tombstone-rescue-key u-post=[%set post=~]]
            ==
        ==
      ::
        *remark:c
        *window:v-channel:c
        *future:v-channel:c
        *pending-messages:c
        *last-updated:c
    ==
  ++  tombstone-rescue-test-channel-new
    ^-  v-channel:c
    :-  ^-  global:v-channel:c
        :*  ^=  posts
            %+  gas:on-v-posts:c  ~
            :~  :*  key=~2025.6.25..14.41.11..9300
                    %&
                    [id=~2025.6.25..14.41.11..9300 seq=1 mod-at=~2025.6.25..14.41.11..9300 replies=~ reacts=~]
                    rev=0
                    :*  content=[[%inline 'one' [%break ~] ~] ~]
                          author=~zod
                          sent=~2025.6.25..14.41.11..9062.4dd2.f1a9.fbe7
                    ==
                    [kind=/chat meta=~ blob=~]
                ==
                :*  key=tombstone-rescue-key
                    [%| id=tombstone-rescue-key author=~zod seq=2 del-at=~2025.6.25..14.41.25..8ccf]
                ==
                :*  key=~2025.6.25..14.41.14..84fa
                    %&
                    [id=~2025.6.25..14.41.14..84fa seq=3 mod-at=~2025.6.25..14.41.14..84fa replies=~ reacts=~]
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
      ::
        ^=  log
        %+  gas:log-on:c  ~
        :~  :*  key=~2025.6.25..14.41.11..9300
                %post
                id=~2025.6.25..14.41.11..9300
                %set
                %&
                [id=~2025.6.25..14.41.11..9300 seq=1 mod-at=~2025.6.25..14.41.11..9300 replies=~ reacts=~]
                rev=0
                :*  content=[[%inline 'one' [%break ~] ~] ~]
                    author=~zod
                    sent=~2025.6.25..14.41.11..9062.4dd2.f1a9.fbe7
                ==
                [kind=/chat meta=~ blob=~]
            ==
            :*  key=tombstone-rescue-key
                %post
                id=tombstone-rescue-key
                %set
                %&
                [id=tombstone-rescue-key seq=2 mod-at=~2025.6.25..14.41.13..585b replies=~ reacts=~]
                rev=0
                :*  content=[[%inline 'two' [%break ~] ~] ~]
                    author=~zod
                    sent=~2025.6.25..14.41.13..54bc.6a7e.f9db.22d0
                ==
                [kind=/chat meta=~ blob=~]
            ==
            :*  key=~2025.6.25..14.41.14..84fa
                %post
                id=~2025.6.25..14.41.14..84fa
                %set
                %&
                [id=~2025.6.25..14.41.14..84fa seq=3 mod-at=~2025.6.25..14.41.14..84fa replies=~ reacts=~]
                rev=0
                :*  content=[[%inline 'three' [%break ~] ~] ~]
                    author=~zod
                    sent=~2025.6.25..14.41.14..6ccc.cccc.cccc.cccc
                ==
                [kind=/chat meta=~ blob=~]
            ==
            :*  key=~2025.6.25..14.41.25..8ccf
                [%post id=tombstone-rescue-key u-post=[%set post=[%| id=tombstone-rescue-key author=~zod seq=2 del-at=~2025.6.25..14.41.25..8ccf]]]
            ==
        ==
      ::
        *remark:c
        *window:v-channel:c
        *future:v-channel:c
        *pending-messages:c
        *last-updated:c
    ==
  ++  test
    %-  eval-mare
    =/  m  (mare ,~)
    =/  bad-state=state-8
      =+  c=v8:cv
      =;  chans=v-channels:c
        [%8 chans *hooks:h *pimp:imp]
      =/  chan=v-channel:c
        tombstone-rescue-test-channel-old
      ::  state has post deletion in the log but no matching tombstone
      ::  due to bad 7->8 migration in old code
      ::
      =.  posts.chan
        +:(del:on-v-posts:c posts.chan tombstone-rescue-key)
      (~(put by *v-channels:c) *nest:c chan)
    ;<  *  bind:m  (do-init dap agent)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gu @ %groups @ *] path)  `!>(|)
    ~
    ::  edit carefully to work around lib negotiate state.
    ::
    ;<  save=vase  bind:m  get-save
    =.  save
      ;:  slop
        (slot 2 save)      ::  lib discipline
        (slot 6 save)      ::  lib negotiate
        !>(bad-state)
      ==
    ;<  caz=(list card:agent:gall)  bind:m  (do-load agent `save)
    ::
    ;<  =bowl:gall  bind:m  get-bowl
    ;<  ~  bind:m  (ex-cards caz (ex-arvo /load/purge %b %wait now.bowl) ~)
    ;<  save=vase  bind:m  get-save
    =/  fixed-state=current-state
      =;  chans=v-channels:c
        [%17 chans *hooks:h *pimp:imp *(state:venter (body:venter ~))]
      =/  chan=v-channel:c
        tombstone-rescue-test-channel-new
      (~(put by *v-channels:c) *nest:c chan)
    ::  again, carefully work around lib negotiate state.
    ::
    =.  save  (slot 3 save)  ::  lib discipline
    =.  save  (slot 3 save)  ::  lib negotiate
    (ex-equal save !>(fixed-state))
  --
::  deleting a post that is pinned (arranged) must also drop it from
::  the channel order
::
++  test-del-post-removes-from-order
  %-  eval-mare
  =/  m  (mare ,~)
  =/  =nest:c  [%chat ~zod %test]
  =/  post-id=id-post:c  ~2025.6.25..14.41.11..9300
  =/  now=@da  ~2025.7.1
  =/  post=v-post:c
    :*  [id=post-id seq=1 mod-at=post-id replies=~ reacts=~]
        rev=0
        [content=[[%inline 'pinned' ~] ~] author=~zod sent=post-id]
        [kind=/chat meta=~ blob=~]
    ==
  =/  chan=v-channel:c
    %*  .  *v-channel:c
      posts  (gas:on-v-posts:c ~ [post-id %& post] ~)
      count  1
      order  [rev=1 `~[post-id]]
    ==
  ;<  *  bind:m  (do-init dap agent)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gu @ %groups @ *] path)  `!>(|)
    ~
  ::  install state containing the channel with the arranged post.
  ::  edit carefully to work around lib negotiate state.
  ::
  ;<  save=vase  bind:m  get-save
  =.  save
    ;:  slop
      (slot 2 save)  ::  lib discipline
      (slot 6 save)  ::  lib negotiate
      !>  ^-  current-state
      [%17 (~(put by *v-channels:c) nest chan) *hooks:h *pimp:imp *(state:venter (body:venter ~))]
    ==
  ;<  *  bind:m  (do-load agent `save)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl:gall b(now now)))
  ::  hooks want a group scry when running; pretend %groups is gone
  ::  so they fall back to a bunt
  ::
  ;<  ~  bind:m  %-  set-scry-gate
                 |=  =path
                 ?:  ?=([%gu @ %groups @ *] path)
                   `!>(|)
                 ~
  ::  delete the post as its author
  ::
  ;<  caz=(list card)  bind:m
    %+  do-poke  %channel-command
    !>(`c-channels:c`[%channel nest %post %del post-id])
  ;<  ~  bind:m  (ex-cards caz ~)
  ::  the post must be tombstoned and dropped from the order, with
  ::  both changes on the log
  ::
  =/  eps=@dr  (div ~s1 (bex 16))
  =/  =tombstone:c  [post-id ~zod 1 now]
  =/  expected=v-channel:c
    %=  chan
      posts  (gas:on-v-posts:c ~ [post-id %| tombstone] ~)
      order  [rev=2 ~]
      log    %+  gas:log-on:c  ~
             :~  [now %order rev=2 ~]
                 [(add now eps) %post post-id %set %| tombstone]
             ==
    ==
  ;<  save=vase  bind:m  get-save
  =.  save  (slot 3 save)  ::  lib discipline
  =.  save  (slot 3 save)  ::  lib negotiate
  %+  ex-equal  save
  !>  ^-  current-state
  [%17 (~(put by *v-channels:c) nest expected) *hooks:h *pimp:imp *(state:venter (body:venter ~))]
::
++  test-venter-command-errors-and-create
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  =/  rid-nf=request-id:venter  0v1.23456.789ab
  =/  rid-un=request-id:venter  0v2.34567.89abc
  =/  rid-ok=request-id:venter  0v3.45678.9abcd
  =/  grp=group:v9:gv
    =/  g=group:v9:gv  *group:v9:gv
    %=  g
      admins  (sy %admin ~)
      seats   (my [~zod [(sy %admin ~) *time]] ~)
    ==
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gu @ %groups @ *] path)  `!>(|)
    ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)
      `!>(`groups:v9:gv`(my [[~zod %g] grp] ~))
    ~
  =/  =nest:c  [%chat ~zod %general]
  ::  missing channel settles with %not-found
  ;<  caz-nf=(list card)  bind:m
    ((do-as ~zod) (do-poke %channel-venter-command-1 !>([rid-nf `c-channels:c`[%channel nest %order ~]])))
  ::  non-host create settles with %not-authorized
  =/  cre=create-channel:c  [%chat %general [~zod %g] 'General' '' ~ ~ ~]
  ;<  caz-un=(list card)  bind:m
    ((do-as ~dev) (do-poke %channel-venter-command-1 !>([rid-un `c-channels:c`[%create cre]])))
  ::  host create settles with %ok and late watch replays cached answer + kick
  ;<  caz-ok=(list card)  bind:m
    ((do-as ~zod) (do-poke %channel-venter-command-1 !>([rid-ok `c-channels:c`[%create cre]])))
  ;<  w-ok=(list card)  bind:m
    ((do-as ~zod) (do-watch (host-path:venter ~zod rid-ok)))
  ;<  ~  bind:m
    %+  ex-cards  caz-nf
    :~  (ex-fact ~[(host-path:venter ~zod rid-nf)] %channel-venter-response-1 !>(`(response:venter (body:venter ~))`[rid-nf [%error %not-found 'channel not found']]))
        (ex-card [%give %kick ~[(host-path:venter ~zod rid-nf)] ~])
    ==
  ;<  ~  bind:m
    %+  ex-cards  caz-un
    :~  (ex-fact ~[(host-path:venter ~dev rid-un)] %channel-venter-response-1 !>(`(response:venter (body:venter ~))`[rid-un [%error %not-authorized 'only host can create channels']]))
        (ex-card [%give %kick ~[(host-path:venter ~dev rid-un)] ~])
    ==
  ;<  ~  bind:m
    %+  ex-cards  w-ok
    :~  (ex-fact ~ %channel-venter-response-1 !>(`(response:venter (body:venter ~))`[rid-ok [%ok ~]]))
        (ex-card [%give %kick ~ ~])
    ==
  ::  editing a missing post settles with %not-found instead of %ok
  ::
  =/  rid-ep=request-id:venter  0v4.56789.abcde
  =/  =essay:c  [[*story:c ~zod ~2025.8.7] /chat ~ ~]
  ;<  caz-ep=(list card)  bind:m
    ((do-as ~zod) (do-poke %channel-venter-command-1 !>([rid-ep `c-channels:c`[%channel nest %post %edit ~2025.8.7 essay]])))
  %+  ex-cards  caz-ep
  :~  (ex-fact ~[(host-path:venter ~zod rid-ep)] %channel-venter-response-1 !>(`(response:venter (body:venter ~))`[rid-ep [%error %not-found 'post not found']]))
      (ex-card [%give %kick ~[(host-path:venter ~zod rid-ep)] ~])
  ==
::  hook-denied post and reply deletions record the reason via lib/logs
::  and return the hook's explanation instead of crashing or returning %ok
::
++  test-venter-hook-denied-deletes-logged
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  save=vase  bind:m  get-save
  =/  =nest:c  [%chat ~zod %general]
  =/  pid=id-post:c   ~2025.8.7
  =/  rid=id-reply:c  ~2025.8.8
  =/  =reply-essay:c  *reply-essay:c
  =.  author.reply-essay  ~zod
  =.  sent.reply-essay    rid
  =/  =v-reply:c  [[rid ~] 0 reply-essay]
  =/  =essay:c  [[*story:c ~zod pid] /chat ~ ~]
  =/  =v-post:c
    [[pid 1 pid (put:on-v-replies:c *v-replies:c rid &+v-reply) ~] 0 essay]
  =/  =v-channel:c
    =|  chan=v-channel:c
    %=  chan
      group.perm  [~zod %g]
      posts       (put:on-v-posts:c *v-posts:c pid &+v-post)
    ==
  =/  hid=id-hook:h  0v1.11111
  =/  src=@t  '|=  =args:h  [%& [[%denied `\'no deletes allowed\'] ~] !>(~)]'
  =/  compiled=(each vase tang)
    (compile:utils src)
  ?>  ?=(%& -.compiled)
  =/  =hook:h  *hook:h
  =.  id.hook        hid
  =.  name.hook      'deny-del'
  =.  src.hook       src
  =.  compiled.hook  `p.compiled
  =/  =hooks:h
    =|  hs=hooks:h
    %=  hs
      hooks  (my [hid hook] ~)
      order  (my [nest ~[hid]] ~)
    ==
  =/  state=vase
    !>(`current-state`[%17 (my [nest v-channel] ~) hooks *pimp:imp *(state:venter (body:venter ~))])
  ;<  *  bind:m
    (do-load agent `:(slop (slot 2 save) (slot 6 save) state))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gu @ %groups @ *] path)  `!>(|)
    ~
  =/  rid-post=request-id:venter   0v5.11111.22222
  =/  rid-reply=request-id:venter  0v6.22222.33333
  ;<  caz-post=(list card)  bind:m
    ((do-as ~zod) (do-poke %channel-venter-command-1 !>([rid-post `c-channels:c`[%channel nest %post %del pid]])))
  ;<  caz-reply=(list card)  bind:m
    ((do-as ~zod) (do-poke %channel-venter-command-1 !>([rid-reply `c-channels:c`[%channel nest %post %reply pid %del rid]])))
  =/  has-log
    |=  caz=(list card)
    ^-  ?
    %+  lien  caz
    |=  =card
    ?=([%pass [%logs ~] %agent [@ %logs] %poke [%log-action-1 *]] card)
  =/  has-err
    |=  [caz=(list card) id=request-id:venter]
    ^-  ?
    %+  lien  caz
    |=  =card
    ?.  ?=([%give %fact * %channel-venter-response-1 *] card)  |
    =/  res  !<((response:venter (body:venter ~)) q.cage.p.card)
    =(res [id %error %not-authorized 'no deletes allowed'])
  ;<  ~  bind:m  (ex-equal !>(&) !>((has-log caz-post)))
  ;<  ~  bind:m  (ex-equal !>(&) !>((has-err caz-post rid-post)))
  ;<  ~  bind:m  (ex-equal !>(&) !>((has-log caz-reply)))
  ;<  ~  bind:m  (ex-equal !>(&) !>((has-err caz-reply rid-reply)))
  ::  plain %channel-command still nacks on custom hook-denied deletions
  ::
  ;<  ~  bind:m
    (ex-fail ((do-as ~zod) (do-poke %channel-command !>(`c-channels:c`[%channel nest %post %del pid]))))
  (ex-fail ((do-as ~zod) (do-poke %channel-command !>(`c-channels:c`[%channel nest %post %reply pid %del rid]))))
::  a channel in .group, as its host keeps it
::
++  in-group
  |=  group=flag:gv
  ^-  v-channel:c
  =|  chan=v-channel:c
  chan(group.perm group)
::  load .chans into the agent, as .state-version
::
++  load-channels
  |=  [old=? chans=v-channels:c]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  *  bind:m  (do-init dap agent)
  ;<  save=vase  bind:m  get-save
  =/  state=vase
    ?:  old
      !>(`state-15`[%15 chans *hooks:h *pimp:imp])
    !>(`current-state`[%17 chans *hooks:h *pimp:imp *(state:venter (body:venter ~))])
  (do-load agent `:(slop (slot 2 save) (slot 6 save) state))
++  got-channels
  =/  m  (mare ,v-channels:c)
  ^-  form:m
  ;<  state=current-state  bind:m  got-state
  (pure:m v-channels.state)
++  got-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  save=vase  bind:m  get-save
  (pure:m !<(current-state (slot 3 (slot 3 save))))
::  +plans-wait: a hook's wait on %plans, a channel of ~zod/old
::
++  plans-wait
  ^-  [id-wait:h origin:h waiting-hook:h]
  [0v1 [%chat ~zod %plans] [0v1 0v2 !>(~) ~2030.1.1]]
::  +take-delete: %groups gives %delete for ~zod/old, which it .has
::  still or not, while ~bus is subscribed to its channel %plans and a
::  hook waits to run on it
::
++  take-delete
  |=  has=?
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  *  bind:m  (do-init dap agent)
  ;<  save=vase  bind:m  get-save
  =/  chans=v-channels:c
    %-  malt
    ^-  (list [nest:c v-channel:c])
    :~  [[%chat ~zod %plans] (in-group ~zod %old)]
        [[%chat ~zod %general] (in-group ~zod %club)]
    ==
  =/  =hooks:h
    =|  =hooks:h
    =/  [id=id-wait:h wait=[origin:h waiting-hook:h]]  plans-wait
    hooks(waiting (my [id wait] ~))
  =/  state=vase  !>(`current-state`[%17 chans hooks *pimp:imp *(state:venter (body:venter ~))])
  ;<  *  bind:m
    (do-load agent `:(slop (slot 2 save) (slot 6 save) state))
  ::  lib negotiate watches /groups once %groups says its version
  ::
  =/  heed=wire  /~/negotiate/heed/~zod/groups/groups
  =/  sub=wire  /~/negotiate/inner-watch/~zod/groups/groups
  ;<  *  bind:m  (do-agent heed [~zod %groups] %watch-ack ~)
  ;<  *  bind:m  (do-agent heed [~zod %groups] %fact %noun !>(%3))
  ;<  *  bind:m  (do-agent sub [~zod %groups] %watch-ack ~)
  ;<  ~  bind:m
    %-  jab-bowl
    |=  =bowl:gall
    =/  =path  /chat/plans/updates
    =/  =duct  [%test-sub (scot %p ~bus) path]~
    bowl(sup (~(put by sup.bowl) duct [~bus path]))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?+  path  ~
      [%gu @ %groups @ %groups @ %old ~]  `!>(has)
    ==
  %^  do-agent  sub  [~zod %groups]
  [%fact %group-response-1 !>(`r-groups:v9:gv`[[~zod %old] %delete ~])]
::  deleting a group we host deletes its channels, so their names can
::  be used again, and kicks a member still subscribed to them
::
++  test-group-delete-purges-its-channels
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  caz=(list card)  bind:m  (take-delete |)
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo /hooks/waiting/0v1 %b %rest ~2030.1.1)
        (ex-card [%give %kick ~[/chat/plans/updates] ~])
    ==
  ;<  state=current-state  bind:m  got-state
  ;<  ~  bind:m  (ex-equal !>(waiting.hooks.state) !>(~))
  %+  ex-equal  !>(~(key by v-channels.state))
  !>((sy [%chat ~zod %general] ~))
::  leaving a group we host gives %delete too, but the group and its
::  channels stay
::
++  test-host-leave-keeps-its-channels
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  caz=(list card)  bind:m  (take-delete &)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  state=current-state  bind:m  got-state
  ;<  ~  bind:m  (ex-equal !>(~(wyt by waiting.hooks.state)) !>(1))
  %+  ex-equal  !>(~(key by v-channels.state))
  !>((sy [%chat ~zod %plans] [%chat ~zod %general] ~))
::  the channels of groups deleted before purging existed are purged
::  once, after the upgrade
::
++  test-load-purges-channels-of-deleted-groups
  %-  eval-mare
  =/  m  (mare ,~)
  =/  orphan=nest:c  [%chat ~zod %plans]
  =/  kept=nest:c  [%chat ~zod %general]
  =/  joined=nest:c  [%chat ~bus %news]
  ;<  caz=(list card)  bind:m
    %+  load-channels  &
    %-  malt
    :~  [orphan (in-group ~zod %old)]
        [kept (in-group ~zod %club)]
        [joined (in-group ~bus %news)]
    ==
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  ~  bind:m  (ex-cards caz (ex-arvo /load/purge %b %wait now.bowl) ~)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?+  path  ~
      [%gu @ %groups @ %$ ~]  `!>(&)
      [%gu @ %groups @ %groups @ %club ~]  `!>(&)
      [%gu @ %groups @ %groups @ @ ~]  `!>(|)
    ==
  ;<  *  bind:m  (do-arvo /load/purge %behn %wake ~)
  ;<  chans=v-channels:c  bind:m  got-channels
  (ex-equal !>(~(key by chans)) !>((sy kept joined ~)))
--
