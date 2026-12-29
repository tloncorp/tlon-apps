::  groups subscriber unit tests
::
/-  g=groups, gv=groups-ver, cv=channels-ver, meta, s=story
/+  *test, *test-negotiate-agent
/+  gc=groups-conv, venter
/=  groups-agent  /app/groups
|%
::NOTE  do not adjust agent name, as this will break lib-negotiate.
::
++  my-agent  %groups
++  my-flag  `flag:g`[~zod %my-test-group]
++  my-area  `path`/groups/~zod/my-test-group
++  my-group
  ^-  group:g
  :*  meta=[title='My Test Group' description='A testing group' image='' cover='']
    ::
      blob=~
    ::
      ^=  admissions
      :*  privacy=%public
          banned=[ships=~ ranks=~]
          pending=~
          requests=~
          tokens=~
          referrals=~
          invited=~
      ==
    ::
      seats=[n=[p=~zod q=[roles=[n=%admin l=~ r=~] joined=~2000.1.1]] l=~ r=~]
    ::
      ^=  roles
      :-
      :-  p=%admin
          :_  ~
          :*  title='Admin'
              description='Admins can add and remove channels and edit metadata'
              image=''
              cover=''
          ==
      [~ ~]
    ::
      admins=[n=%admin l=~ r=~]
    ::
      channels=~
    ::
      active-channels=~
    ::
      ^=  sections
      :-  :-  p=%default
          :-  meta=[title='Sectionless' description='' image='' cover='']
              order=~
      [~ ~]
    ::
      section-order=[i=%default t=~]
    ::
      flagged-content=~
  ==
++  tick  ^~((div ~s1 (bex 16)))
::
++  my-scry-gate
  |=  =path
  ^-  (unit vase)
  ?+    path  ~
    [%gu ship=@ %activity now=@ rest=*]         `!>(|)
    [%gx ship=@ %chat now=@ %blocked %ships ~]  `!>(~)
  ::
      [%gx ship=@ %groups now=@ %~.~ %negotiate %status ship=@ agent=@ %noun ~]
    `!>(%match)
  ==
::  +clash-scry-gate: like +my-scry-gate, but .who is a known version mismatch
::
++  clash-scry-gate
  |=  who=ship
  |=  =path
  ^-  (unit vase)
  =/  =(pole knot)  path
  ?.  ?=([%gx @ %groups @ %~.~ %negotiate %status ship=@ @ %noun ~] pole)
    (my-scry-gate path)
  ?.  =(ship.pole (scot %p who))
    (my-scry-gate path)
  `!>(%clash)
++  do-groups-init
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (set-scry-gate my-scry-gate)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~dev)))
  (do-init my-agent groups-agent)
:: ++  ex-res
::   |=  [caz=(list card) us-groups=(list u-group:v7:gv)]
::   =/  m  (mare ,~)
::   ^-  form:m
::   ;<  =bowl:gall  bind:m  get-bowl
::   %+  ex-cards  caz
::   (turn us-groups (cury ex-update now.bowl))
::
:: ++  ex-update
::   |=  [=time =u-group:v7:gv]
::   %+  ex-fact
::     ~[/server/groups/~zod/my-test-group/updates/~zod/(scot:h136 %da *@da)]
::   group-update+!>(`update:g`[time u-group])
++  go-area  /groups/(scot %p p:my-flag)/[q:my-flag]
++  fi-area  /foreigns/(scot %p p:my-flag)/[q:my-flag]
::
++  ex-c-group
  |=  =c-group:g
  (ex-poke (weld go-area /command/[-.c-group]) [~zod my-agent] group-command+!>([%group my-flag c-group]))
::
++  ex-gang-response
  |=  =foreign:g
  =/  =gang:v2:gv
    %-  gang:v2:foreign:v7:gc
    (v7:foreign:v10:gc foreign)
  (ex-fact ~[/gangs/updates] gangs+!>(`gangs:v2:gv`(my my-flag^gang ~)))
::
++  ex-foreign-response
  |=  =foreign:g
  =/  foreign-8  (v8:foreign:v10:gc foreign)
  (ex-fact ~[/v1/foreigns] foreigns-1+!>(`foreigns:v8:gv`(my my-flag^foreign-8 ~)))
::
++  do-a-groups
  |=  =a-groups:g
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (wait ~m1)
  (do-poke group-action-5+!>(`a-groups:v11:gv`a-groups))
::
++  do-a-group
  |=  =a-group:g
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (wait ~m1)
  =/  =a-groups:g  [%group my-flag a-group]
  (do-poke group-action-5+!>(`a-groups:v11:gv`a-groups))
::
++  do-a-foreigns
  |=  =a-foreigns:g
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (wait ~m1)
  (do-poke group-foreign-2+!>(`a-foreigns:v9:gv`a-foreigns))
::
++  do-a-foreign
  |=  =a-foreign:g
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (wait ~m1)
  =/  =a-foreigns:g  [%foreign my-flag a-foreign]
  (do-poke group-foreign-2+!>(`a-foreigns:v9:gv`a-foreigns))
::
++  ex-r-groups
  |=  [caz=(list card) rs-groups=(list r-groups:g)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  peek=cage  bind:m  (got-peek /x/v3/groups/~zod/my-test-group)
  =+  !<(=group:g q.peek)
  %+  ex-cards  caz
  %-  zing
  %+  turn  rs-groups
  |=  =r-groups:g
  ^-  (list $-(card tang))
  =/  r-group-10=(unit r-group:v10:gv)
    (v10:r-group:v11:gc r-group.r-groups)
  =/  r-group-9=(unit r-group:v9:gv)
    (v9:r-group:v11:gc r-group.r-groups)
  =/  actions-2=(list action:v2:gv)
    ?~  r-group-9  ~
    %+  turn
      (diff:v2:r-group:v9:gc u.r-group-9 [seats admissions]:group)
    |=  =diff:v2:gv
    [flag.r-groups now.bowl diff]
  ;:  welp
    :_  ~
    %+  ex-fact  ~[/v3/groups /v3/groups/~zod/my-test-group]
    group-response-3+!>(`r-groups:v11:gv`r-groups)
  ::
    ?~  r-group-10  ~
    :_  ~
    %+  ex-fact  ~[/v2/groups /v2/groups/~zod/my-test-group]
    group-response-2+!>(`r-groups:v10:gv`[flag.r-groups u.r-group-10])
  ::
    ?~  r-group-9  ~
    :_  ~
    %+  ex-fact  ~[/v1/groups /v1/groups/~zod/my-test-group]
    group-response-1+!>(`r-groups:v9:gv`[flag.r-groups u.r-group-9])
  ::
    %+  turn  actions-2
    |=  =action:v2:gv
    (ex-fact ~[/groups/ui] group-action-3+!>(action))
  ==
::
++  ex-cards-r-groups
  |=  $:  caz=(list card)
          exes=(list (each $-(card tang) r-groups:g))
      ==
  =/  m  (mare ,~)
  ^-  form:m
  ::  extract group - it is needed for facts down-conversion
  ::
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  peek=cage  bind:m  (got-peek /x/v3/groups/~zod/my-test-group)
  =+  !<(=group:g q.peek)
  ::  assemble expected
  ::
  %+  ex-cards  caz
  %-  flop
  %+  roll  exes
  |=  [exe=(each $-(card tang) r-groups:g) out=(list $-(card tang))]
  ?:  ?=(%& -.exe)
    ::  expected card
    ::
    [p.exe out]
  ::  expected r-groups
  ::
  =*  r-groups  p.exe
  =/  r-group-10=(unit r-group:v10:gv)
    (v10:r-group:v11:gc r-group.r-groups)
  =/  r-group-9=(unit r-group:v9:gv)
    (v9:r-group:v11:gc r-group.r-groups)
  =/  actions-2=(list action:v2:gv)
    ?~  r-group-9  ~
    %+  turn
      (diff:v2:r-group:v9:gc u.r-group-9 [seats admissions]:group)
    |=  =diff:v2:gv
    [flag.r-groups now.bowl diff]
  ;:  welp
    %+  turn  actions-2
    |=  =action:v2:gv
    (ex-fact ~[/groups/ui] group-action-3+!>(action))
  ::
    ?~  r-group-9  ~
    :_  ~
    %+  ex-fact  ~[/v1/groups /v1/groups/~zod/my-test-group]
    group-response-1+!>(`r-groups:v9:gv`[flag.r-groups u.r-group-9])
  ::
    ?~  r-group-10  ~
    :_  ~
    %+  ex-fact  ~[/v2/groups /v2/groups/~zod/my-test-group]
    group-response-2+!>(`r-groups:v10:gv`[flag.r-groups u.r-group-10])
  ::
    :_  out
    %+  ex-fact  ~[/v3/groups /v3/groups/~zod/my-test-group]
    group-response-3+!>(`r-groups:v11:gv`r-groups)
  ==
::
++  get-invite
  |=  tok=(unit token:g)
  =/  m  (mare ,invite:v8:gv)
  ^-  form:m
  ;<  =bowl  bind:m  get-bowl
  ;<  peek=cage  bind:m  (got-peek /x/groups/(scot %p p:my-flag)/[q:my-flag]/preview)
  =+  preview=!<(preview:g q.peek)
  =/  =invite:v8:gv
    :*  my-flag
        now.bowl
        our.bowl
        tok
        ~        ::  note
        preview  ::  preview
        &
    ==
  (pure:m invite)
::
++  do-join-group  (do-join-this-group my-group)
::
++  do-join-this-group
  |=  =group:g
  =/  m  (mare (list card))
  ^-  form:m
  ;<  caz=(list card)  bind:m  (do-a-foreigns [%foreign my-flag %join ~])
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke (weld fi-area /join/public) [~zod my-agent] group-command+!>([%join my-flag ~]))
        (ex-foreign-response %*(. *foreign:g progress `%join))
        (ex-gang-response %*(. *foreign:g progress `%join))
    ==
  ;<  caz=(list card)  bind:m
    %-  (do-as ~zod)
    %^  do-agent  (weld fi-area /join/public)
      my-flag
    [%poke-ack ~]
  ;<  ~  bind:m
    =/  =wire  (weld go-area /updates)
    =/  sub=path
      %+  weld  `path`[%server go-area]
      /updates/~dev/(scot:h136 %da *@da)
    %+  ex-cards  caz
    :~  (ex-task wire [~zod my-agent] %watch sub)
        (ex-foreign-response %*(. *foreign:g progress `%watch))
        (ex-gang-response %*(. *foreign:g progress `%watch))
    ==
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m
    %^  do-agent  (weld go-area /updates)
      [~zod my-agent]
    [%watch-ack ~]
  =/  init-log=log:g
    %+  gas:log-on:g  *log:g
    ^-  (list [@da u-group:g])
    :~  now.bowl^[%create group]
    ==
  ;<  caz=(list card)  bind:m
    %^  do-agent  (weld go-area /updates)
      [~zod my-agent]
    [%fact group-log+!>(init-log)]
  (pure:m caz)
::
::  +test-can-write-resolves-for-a-non-member: a ship holding no seat must
::  make this scry resolve to ~, not to no-such-path.
::
::  Both readers of it use .^ and then ?~ on a unit -- lib/channel-utils
::  +can-write, and %buckets +group-can-write. A scry that resolves to nothing
::  does not hand them ~, it crashes the event. So answering [~ ~] here meant
::  a stranger or an ex-member writing to any channel took the event down
::  instead of being denied.
::
++  test-can-write-resolves-for-a-non-member
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ::  the group's only seat is ~zod, so ~fun holds none
  ;<  stranger=cage  bind:m
    (got-peek /x/v2/groups/~zod/my-test-group/channels/chat/~zod/general/can-write/~fun)
  ;<  seated=cage  bind:m
    (got-peek /x/v2/groups/~zod/my-test-group/channels/chat/~zod/general/can-write/~zod)
  =/  perms
    |=  caz=cage
    ^-  (unit [admin=? roles=(set role-id:v7:gv)])
    !<((unit [admin=? roles=(set role-id:v7:gv)]) q.caz)
  =/  absent  (perms stranger)
  =/  present  (perms seated)
  (ex-equal !>([absent ?~(present | admin.u.present)]) !>([~ &]))
::
++  test-join-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  do-groups-init
  ;<  caz=(list card)  bind:m  do-join-group
  ;<  ~  bind:m
    %+  ex-r-groups  caz
    :~  [my-flag %create my-group]
    ==
  (pure:m ~)
::  +test-light-scries-count-every-seat: the init and changes scries
::  truncate a big group's seats, but still report its full member count
::
::  +drop-seats keeps ours and 14 others. The changes scries built their
::  group-ui from that light group, and the init scries' recount read the
::  light group too (the group-ui's own .group face shadowed the full one),
::  so a group of 20 reported 15.
::
++  test-light-scries-count-every-seat
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =group:g  my-group
  =.  seats.group
    %-  ~(gas by seats.group)
    %+  turn  (gulf 1 19)
    |=(i=@ [`ship`i [~ ~2000.1.1]])
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  (do-join-this-group group)
  =/  since=@ta  (scot %da *@da)
  ;<  in-2=cage  bind:m  (got-peek /x/v2/init)
  ;<  in-3=cage  bind:m  (got-peek /x/v3/init)
  ;<  in-4=cage  bind:m  (got-peek /x/v4/init)
  ;<  ch-1=cage  bind:m  (got-peek /x/v1/changes/[since])
  ;<  ch-2=cage  bind:m  (got-peek /x/v2/changes/[since])
  ;<  ch-3=cage  bind:m  (got-peek /x/v3/changes/[since])
  =/  init-2
    %.  my-flag
    %~  got  by
    -:!<([(map flag:v7:gv group-ui:v7:gv) foreigns:v8:gv] q.in-2)
  =/  init-3
    %.  my-flag
    %~  got  by
    -:!<([(map flag:v9:gv group-ui:v9:gv) foreigns:v8:gv] q.in-3)
  =/  init-4
    %.  my-flag
    %~  got  by
    -:!<([(map flag:v11:gv group-ui:v11:gv) foreigns:v8:gv] q.in-4)
  =/  ui-1  (~(got by !<((map flag:v5:gv group-ui:v5:gv) q.ch-1)) my-flag)
  =/  ui-2  (~(got by !<((map flag:v9:gv group-ui:v9:gv) q.ch-2)) my-flag)
  =/  ui-3  (~(got by !<((map flag:v11:gv group-ui:v11:gv) q.ch-3)) my-flag)
  ::  the seats are still dropped; only the count covers them all
  ::
  ;<  ~  bind:m
    %+  ex-equal
      !>([~(wyt by seats.group.init-4) ~(wyt by seats.group.ui-3)])
    !>([15 15])
  %+  ex-equal
    !>  :*  init-2=member-count.init-2
            init-3=member-count.init-3
            init-4=member-count.init-4
            changes-1=count.ui-1
            changes-2=member-count.ui-2
            changes-3=member-count.ui-3
        ==
  !>([init-2=20 init-3=20 init-4=20 changes-1=20 changes-2=20 changes-3=20])
::  +initial-nest: a channel the test group arrives with
::
++  initial-nest  ^-(nest:g [%chat ~zod %general])
::
++  set-channels-joined
  |=  joined=?
  %-  set-scry-gate
  |=  =path
  ?:  ?=([%gu @ %channels @ *] path)  `!>(joined)
  (my-scry-gate path)
::
++  do-channels-response
  |=  =r-channel:v7:cv
  %^  do-agent  /channels
    [~dev %channels]
  =/  =r-channels:v7:cv  [[%chat ~zod %general] r-channel]
  [%fact channel-response-2+!>(r-channels)]
::  +do-join-initial-channel: join a group that arrives with
::  +initial-nest, which %channels then joins
::
++  do-join-initial-channel
  =/  m  (mare ,~)
  ^-  form:m
  =/  =channel:g
    :*  meta=[title='General' description='' image='' cover='']
        added=~2000.1.1
        section=%default
        readers=~
        join=&
    ==
  =/  =group:g  my-group
  ;<  *  bind:m  do-groups-init
  ;<  ~  bind:m  (set-channels-joined |)
  ;<  *  bind:m
    (do-join-this-group group(channels (my initial-nest^channel ~)))
  ;<  *  bind:m  (do-channels-response %join my-flag)
  (set-channels-joined &)
::
++  ex-left-initial-channel
  |=  caz=(list card)
  %+  ex-cards  caz
  :~  %+  ex-fact  ~[/v2/groups]
      group-response-2+!>(`r-groups:v10:gv`[my-flag %active-channel initial-nest |])
    ::
      %+  ex-fact  ~[/v3/groups]
      group-response-3+!>(`r-groups:v11:gv`[my-flag %active-channel initial-nest |])
  ==
::  +test-leave-initial-channel: leaving a channel the group arrived with
::  takes it out of .active-channels and tells subscribers so.
::
::  Such a channel was only ever indexed when added after the join, so
::  %channels' %leave for it was dropped: %groups kept it active, and a
::  client's next init marked the channel joined again.
::
++  test-leave-initial-channel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  do-join-initial-channel
  ;<  caz=(list card)  bind:m  (do-channels-response %leave ~)
  (ex-left-initial-channel caz)
::  +test-leave-initial-channel-after-reload: a group joined before its
::  initial channels were indexed has them indexed on reload.
::
++  test-leave-initial-channel-after-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  do-join-initial-channel
  ::  drop the index, as a ship that joined before the fix has it
  ::
  ;<  save=vase  bind:m  get-save
  =.  save
    ;:  slop
      (slot 2 save)  ::  lib discipline
      (slot 6 save)  ::  lib negotiate
      (slap (slot 7 save) (ream '.(channels-index ~)'))
    ==
  ;<  *  bind:m  (do-load groups-agent `save)
  ;<  *  bind:m  (do-arvo /load/active-channels %behn %wake ~)
  ;<  caz=(list card)  bind:m  (do-channels-response %leave ~)
  (ex-left-initial-channel caz)
::  +test-a-foreigns-revoke: test invite revocation
::
++  test-a-foreigns-revoke
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ::  receive a public and a private group invitation from ~fun
  ::
  ;<  =bowl:gall  bind:m  get-bowl
  =/  public=invite:v8:gv
    :*  ~nec^%nec-public
        now.bowl
        ~fun
        ~               ::  token
        ~               ::  note
        *preview:v8:gv  ::  preview
        &
    ==
  =/  private=invite:v8:gv
    :*  ~nec^%nec-private
        now.bowl
        ~fun
        `0v123          ::  token
        ~               ::  note
        *preview:v8:gv  ::  preview
        &
    ==
  ;<  *  bind:m
    %-  (do-as ~fun)
    (do-poke group-foreign-2+!>([%invite public]))
  ;<  *  bind:m
    %-  (do-as ~fun)
    (do-poke group-foreign-2+!>([%invite private]))
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns/~nec/nec-public)
    =+  foreign=!<(foreign:v8:gv q.peek)
    %+  ex-equal  !>(invites.foreign)
    !>(~[public])
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns/~nec/nec-private)
    =+  foreign=!<(foreign:v8:gv q.peek)
    %+  ex-equal  !>(invites.foreign)
    !>(~[private])
  ::  verify that the invitations can't be revoked by a third-party
  ::
  ;<  *  bind:m
    %-  (do-as ~fed)
    (do-poke group-foreign-2+!>([%revoke ~nec^%nec-public ~]))
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns/~nec/nec-public)
    =+  foreign=!<(foreign:v8:gv q.peek)
    %+  ex-equal  !>(invites.foreign)
    !>(~[public])
  ;<  *  bind:m
    %-  (do-as ~fed)
    (do-poke group-foreign-2+!>([%revoke ~nec^%nec-private `0v123]))
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns/~nec/nec-private)
    =+  foreign=!<(foreign:v8:gv q.peek)
    %+  ex-equal  !>(invites.foreign)
    !>(~[private])
  ::  a revocation for a group we hold no invites to is ignored
  ::
  ;<  caz=(list card)  bind:m
    %-  (do-as ~fun)
    (do-poke group-foreign-2+!>([%revoke ~nec^%nec-other ~]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns)
    =+  foreigns=!<(foreigns:v8:gv q.peek)
    %+  ex-equal  !>(~(key by foreigns))
    !>((sy ~nec^%nec-public ~nec^%nec-private ~))
  ::  verify that the invitations can be revoked by the inviter
  ::
  ;<  *  bind:m
    %-  (do-as ~fun)
    (do-poke group-foreign-2+!>([%revoke ~nec^%nec-public ~]))
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns/~nec/nec-public)
    =+  foreign=!<(foreign:v8:gv q.peek)
    %+  ex-equal  !>(invites.foreign)
    !>(~[public(valid |)])
  ;<  *  bind:m
    %-  (do-as ~fun)
    (do-poke group-foreign-2+!>([%revoke ~nec^%nec-private `0v123]))
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns/~nec/nec-private)
    =+  foreign=!<(foreign:v8:gv q.peek)
    %+  ex-equal  !>(invites.foreign)
    !>(~[private(valid |)])
  (pure:m ~)
::  +test-public-invites: test public group invitations
::
::  a group member can send an invite to a public group
::  without requiring a token.
::
::  the invitee is recorded on the invited list.
::
::  when another invite is sent to the same ship,
::  the previous invite is revoked first.
::
++  test-public-invites
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ::  invite ~fun to a public group
  ::
  ;<  caz=(list card)  bind:m
    (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~])
  ::  verify invite is sent
  ::
  ;<  =bowl  bind:m  get-bowl
  ;<  peek=cage  bind:m  (got-peek /x/groups/(scot %p p:my-flag)/[q:my-flag]/preview)
  =+  preview=!<(preview:g q.peek)
  ;<  ~  bind:m
    =/  =invite:v8:gv
      :*  my-flag
          now.bowl
          our.bowl
          ~        ::  token
          ~        ::  note
          preview  ::  preview
          &
      ==
    =/  a-foreigns-7-fun=a-foreigns:v7:gv
      [%invite (v7:invite:v8:gc invite)]
    =/  a-foreigns-8-fun=a-foreigns:v8:gv
      [%invite invite]
    %+  ex-cards  caz
    :~  (ex-poke (weld go-area /invite/send/~fun) [~fun my-agent] group-foreign-2+!>(a-foreigns-8-fun))
    ==
  ::  verify the invitee is recorded on the invited list
  ::
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ::  verify records on the invited list
  ::
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by invited.admissions.group) ~fun))
    !>(`[now.bowl ~])
  ::  repeat the invite
  ::
  ;<  caz=(list card)  bind:m
    (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~])
  ;<  =^bowl  bind:m  get-bowl
  ;<  peek=cage  bind:m  (got-peek /x/groups/(scot %p p:my-flag)/[q:my-flag]/preview)
  =+  preview=!<(preview:g q.peek)
  ;<  ~  bind:m
    =/  =invite:v8:gv
      :*  my-flag
          now.bowl
          our.bowl
          ~        ::  token
          ~        ::  note
          preview  ::  preview
          &
      ==
    =/  a-foreigns-7-fun=a-foreigns:v7:gv
      [%invite (v7:invite:v8:gc invite(time now.bowl))]
    =/  a-foreigns-8-fun=a-foreigns:v8:gv
      [%invite invite(time now.bowl)]
    %+  ex-cards  caz
    :~  (ex-poke (weld go-area /invite/revoke/~fun) [~fun my-agent] group-foreign-2+!>([%revoke my-flag ~]))
        (ex-poke (weld go-area /invite/send/~fun) [~fun my-agent] group-foreign-2+!>(a-foreigns-8-fun))
    ==
  ::  verify records on the invited list
  ::
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by invited.admissions.group) ~fun))
    !>(`[now.bowl ~])
  (pure:m ~)
::  +test-private-invites: test private group invitations
::
::  an admin group member can send an invite.
::
::  the invitee is recorded on the invited list.
::
::  when another invite is sent to the same ship,
::  the previous invite is revoked first.
::
::  when the invitee joins, she is removed from the invited list.
::
++  test-private-invites
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  invite ~fun to a private group
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ::  receive generated token
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  caz=(list card)  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v123))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ::  verify invites are sent
  ::
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  =invite:g  bind:m  (get-invite `0v123)
  ;<  ~  bind:m
    =/  a-foreigns-7-fun=a-foreigns:v7:gv
      [%invite (v7:invite:v8:gc invite)]
    =/  a-foreigns-8-fun=a-foreigns:v8:gv
      [%invite invite]
    %+  ex-cards  caz
    :~  (ex-poke (weld go-area /invite/send/~fun) [~fun my-agent] group-foreign-2+!>(a-foreigns-8-fun))
    ==
  ::  verify the invitee is recorded on the invited list
  ::
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ::  verify records on the invited list
  ::
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by invited.admissions.group) ~fun))
    !>(`[now.bowl `0v123])
  ::  repeat the invite
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ;<  caz=(list card)  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v125))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  =invite:g  bind:m  (get-invite `0v125)
  ;<  ~  bind:m
    =/  a-foreigns-7-fun=a-foreigns:v7:gv
      [%invite (v7:invite:v8:gc invite)]
    =/  a-foreigns-8-fun=a-foreigns:v8:gv
      [%invite invite]
    %+  ex-cards  caz
    :~  (ex-poke (weld go-area /invite/revoke/~fun) [~fun my-agent] group-foreign-2+!>([%revoke my-flag `0v123]))
        (ex-c-group %entry %token %del 0v123)
        (ex-poke (weld go-area /invite/send/~fun) [~fun my-agent] group-foreign-2+!>(a-foreigns-8-fun))
    ==
  ::  verify records on the invited list
  ::
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by invited.admissions.group) ~fun))
    !>(`[now.bowl `0v125])
  ::  the host seats ~fun on an admin's behalf, with a null joined
  ::  time. ~fun has not joined yet and stays on the invited list.
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %seat (sy ~fun ~) %add `seat:v7:gv`[~ *@da]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by invited.admissions.group) ~fun))
    !>(`[now.bowl `0v125])
  ::  ~fun joins. she is removed from the invited list.
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %seat (sy ~fun ~) %add `seat:v7:gv`[~ now.bowl]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    (ex-equal !>((~(has by invited.admissions.group) ~fun)) !>(|))
  (pure:m ~)
::  +test-invites-banned: test invite revocation for banned ships
::
++  test-invites-banned
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  invite ~fun to a private group
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ::  receive generated token
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  caz=(list card)  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v123))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ::  verify invites are sent
  ::
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  =invite:g  bind:m  (get-invite `0v123)
  ;<  ~  bind:m
    =/  a-foreigns-7-fun=a-foreigns:v7:gv
      [%invite (v7:invite:v8:gc invite)]
    =/  a-foreigns-8-fun=a-foreigns:v8:gv
      [%invite invite]
    %+  ex-cards  caz
    :~  (ex-poke (weld go-area /invite/send/~fun) [~fun my-agent] group-foreign-2+!>(a-foreigns-8-fun))
    ==
  ::  ban ~fun. verify the invitation is revoked and the token deleted.
  ::
  ;<  caz=(list card)  bind:m
    =/  =update:g
      [now.bowl %entry %ban %add-ships (sy ~fun ~)]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  ~  bind:m
    %+  ex-cards-r-groups  caz
    :~  |+[my-flag [%entry %ban %add-ships (sy ~fun ~)]]
        &+(ex-poke (weld go-area /invite/revoke/~fun) [~fun my-agent] group-foreign-2+!>([%revoke my-flag `0v123]))
        &+(ex-c-group %entry %token %del 0v123)
    ==
  ::  verify records on the invited list
  ::
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by invited.admissions.group) ~fun))
    !>(~)
  (pure:m ~)
::  +test-invites-deleted-token: test invites are revoked when a token is deleted
::
++  test-invites-deleted-token
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  invite ~fun to a private group
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ::  receive generated token
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  caz=(list card)  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v123))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ::  verify invites are sent
  ::
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  =invite:g  bind:m  (get-invite `0v123)
  ;<  ~  bind:m
    =/  a-foreigns-7-fun=a-foreigns:v7:gv
      [%invite (v7:invite:v8:gc invite)]
    =/  a-foreigns-8-fun=a-foreigns:v8:gv
      [%invite invite]
    %+  ex-cards  caz
    :~  (ex-poke (weld go-area /invite/send/~fun) [~fun my-agent] group-foreign-2+!>(a-foreigns-8-fun))
    ==
  ::  token is deleted. verify the invitation is revoked and the token deleted.
  ::
  ;<  caz=(list card)  bind:m
    =/  =update:g
      [now.bowl %entry %token %del 0v123]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  ~  bind:m
    %+  ex-cards-r-groups  caz
    :~  |+[my-flag [%entry %token %del 0v123]]
        &+(ex-poke (weld go-area /invite/revoke/~fun) [~fun my-agent] group-foreign-2+!>([%revoke my-flag `0v123]))
    ==
  ::  verify records on the invited list
  ::
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by invited.admissions.group) ~fun))
    !>(~)
  (pure:m ~)
::  +test-invites-deleted-token-clash: no revocation for a mismatching ship
::
::  lib negotiate crashes on a poke to a ship we know mismatches. were we
::  to send the revocation, the update would fail, the subscription would
::  close, and we would be stuck on the same update on every retry.
::
++  test-invites-deleted-token-clash
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  invite ~fun to a private group
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v123))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ::  ~fun becomes a known mismatch
  ::
  ;<  ~  bind:m  (set-scry-gate (clash-scry-gate ~fun))
  ::  token is deleted. the record is dropped, but ~fun is not poked.
  ::
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  caz=(list card)  bind:m
    =/  =update:g
      [now.bowl %entry %token %del 0v123]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  ~  bind:m
    %+  ex-cards-r-groups  caz
    :~  |+[my-flag [%entry %token %del 0v123]]
    ==
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m  (ex-equal !>(invited.admissions.group) !>(~))
  (pure:m ~)
::  +test-invites-banned-clash: no revocation for a banned mismatching ship
::
++  test-invites-banned-clash
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  invite ~fun to a private group
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v123))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ::  ~fun becomes a known mismatch
  ::
  ;<  ~  bind:m  (set-scry-gate (clash-scry-gate ~fun))
  ::  ban ~fun. the personal token is deleted, but ~fun is not poked.
  ::
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  caz=(list card)  bind:m
    =/  =update:g
      [now.bowl %entry %ban %add-ships (sy ~fun ~)]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  ~  bind:m
    %+  ex-cards-r-groups  caz
    :~  |+[my-flag [%entry %ban %add-ships (sy ~fun ~)]]
        &+(ex-c-group %entry %token %del 0v123)
    ==
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by invited.admissions.group) ~fun))
    !>(~)
  (pure:m ~)
::  +test-invites-deleted-token-joined: a joined ship is still sent a revocation
::
::  an invite to a ship that has already joined is revoked like any
::  other when its token is deleted.
::
++  test-invites-deleted-token-joined
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ::  ~fun has joined the group before we did. nb: ~2000.1.1 is the
  ::  bunt of @da, which marks a seat that has not joined yet.
  ::
  =/  gr=group:g  my-group
  ;<  *  bind:m
    (do-join-this-group gr(seats (~(put by seats.gr) ~fun [~ ~2020.1.1])))
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  invite ~fun to a private group
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v123))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>(invited.admissions.group)
    !>((my ~[[~fun [now.bowl `0v123]]]))
  ::  token is deleted. the record is dropped and ~fun is poked.
  ::
  ;<  caz=(list card)  bind:m
    =/  =update:g
      [now.bowl %entry %token %del 0v123]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  ~  bind:m
    %+  ex-cards-r-groups  caz
    :~  |+[my-flag [%entry %token %del 0v123]]
        &+(ex-poke (weld go-area /invite/revoke/~fun) [~fun my-agent] group-foreign-2+!>([%revoke my-flag `0v123]))
    ==
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m  (ex-equal !>(invited.admissions.group) !>(~))
  (pure:m ~)
::  +test-join-spends-admin-token: a second admin's token is spent on join
::
::  the host and we both invite ~fun. when she joins, the host seats
::  her and then deletes both personal tokens. the seat update drops
::  our invite record, both tokens are removed, and nothing is revoked.
::
++  test-join-spends-admin-token
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  the host invites ~fun. we only learn of her token.
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v456 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  we invite ~fun as well
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v123))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>(invited.admissions.group)
    !>((my ~[[~fun [now.bowl `0v123]]]))
  ;<  ~  bind:m
    (ex-equal !>(~(key by tokens.admissions.group)) !>((sy 0v123 0v456 ~)))
  ::  ~fun joins. her seat update drops our invite record.
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %seat (sy ~fun ~) %add `seat:v7:gv`[~ now.bowl]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m  (ex-equal !>(invited.admissions.group) !>(~))
  ::  both tokens are deleted. neither deletion revokes anything.
  ::
  ;<  caz=(list card)  bind:m
    =/  =update:g
      [(add now.bowl tick) %entry %token %del 0v456]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  ~  bind:m
    %+  ex-cards-r-groups  caz
    :~  |+[my-flag [%entry %token %del 0v456]]
    ==
  ;<  caz=(list card)  bind:m
    =/  =update:g
      [(add now.bowl (mul tick 2)) %entry %token %del 0v123]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  ~  bind:m
    %+  ex-cards-r-groups  caz
    :~  |+[my-flag [%entry %token %del 0v123]]
    ==
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m  (ex-equal !>(tokens.admissions.group) !>(~))
  (pure:m ~)
::  +test-invite-personal-token-owner: a personal token goes to its owner only
::
++  test-invite-personal-token-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  ~fun's token can not be used to invite ~fed
  ::
  ;<  ~  bind:m
    (ex-fail ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fed ~) `0v123 ~])))
  ::  but it can be used to invite ~fun
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) `0v123 ~]))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>(invited.admissions.group)
    !>((my ~[[~fun [now.bowl `0v123]]]))
  (pure:m ~)
::  +test-invite-during-join: an invite is kept until the join completes,
::  and dropped once we hold the group
::
++  test-invite-during-join
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  (do-a-foreigns [%foreign my-flag %join ~])
  ;<  =bowl:gall  bind:m  get-bowl
  =/  =invite:v8:gv
    :*  my-flag
        now.bowl
        ~fun
        ~               ::  token
        ~               ::  note
        *preview:v8:gv  ::  preview
        &
    ==
  ::  before the poke-ack: the invite is stored
  ::
  ;<  *  bind:m
    %-  (do-as ~fun)
    (do-poke group-foreign-2+!>([%invite invite]))
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns/~zod/my-test-group)
    =+  foreign=!<(foreign:v8:gv q.peek)
    (ex-equal !>(invites.foreign) !>(~[invite]))
  ;<  *  bind:m
    %-  (do-as ~zod)
    (do-agent (weld fi-area /join/public) my-flag [%poke-ack ~])
  ::  after the poke-ack: the invite is dropped
  ::
  ;<  *  bind:m
    %-  (do-as ~fun)
    (do-poke group-foreign-2+!>([%invite invite]))
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns/~zod/my-test-group)
    =+  foreign=!<(foreign:v8:gv q.peek)
    (ex-equal !>(invites.foreign) !>(~[invite]))
  ;<  *  bind:m
    (do-agent (weld go-area /updates) [~zod my-agent] [%watch-ack ~])
  ;<  =bowl:gall  bind:m  get-bowl
  =/  init-log=log:g
    %+  gas:log-on:g  *log:g
    ^-  (list [@da u-group:g])
    :~  now.bowl^[%create my-group]
    ==
  ;<  *  bind:m
    %^  do-agent  (weld go-area /updates)
      [~zod my-agent]
    [%fact group-log+!>(init-log)]
  ::  the join completed: the foreign record and its invites are gone
  ::
  ;<  ~  bind:m
    ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns)
    =+  foreigns=!<(foreigns:v8:gv q.peek)
    (ex-equal !>((~(has by foreigns) my-flag)) !>(|))
  ::  after the join: the invite is dropped without a trace
  ::
  ;<  caz=(list card)  bind:m
    %-  (do-as ~fun)
    (do-poke group-foreign-2+!>([%invite invite]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  peek=cage  bind:m  (got-peek /x/v1/foreigns)
  =+  foreigns=!<(foreigns:v8:gv q.peek)
  (ex-equal !>((~(has by foreigns) my-flag)) !>(|))
::  +test-invites-pruned-on-create: a %create snapshot drops invites
::  of ships it seats as joined
::
++  test-invites-pruned-on-create
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  *  bind:m
    (do-a-groups [%invite my-flag (sy ~fun ~fed ~nec ~) ~ ~])
  ;<  =bowl:gall  bind:m  get-bowl
  =/  at=@da  now.bowl
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  ;<  ~  bind:m
    %+  ex-equal  !>(invited.admissions.group)
    !>((my ~[[~fun [at ~]] [~fed [at ~]] [~nec [at ~]]]))
  ::  ~fun joined, ~fed is a placeholder seat, ~nec has no seat
  ::
  ;<  *  bind:m
    =/  gr=group:g  my-group
    =.  seats.gr
      %-  ~(gas by seats.gr)
      :~  [~fun `seat:v7:gv`[~ now.bowl]]
          [~fed `seat:v7:gv`[~ *@da]]
      ==
    =/  =update:g  [now.bowl %create gr]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  peek=cage  bind:m
    (got-peek /x/v3/groups/(scot %p p:my-flag)/[q:my-flag])
  =+  group=!<(group:g q.peek)
  %+  ex-equal  !>(invited.admissions.group)
  !>((my ~[[~fed [at ~]] [~nec [at ~]]]))
::  +test-invites-group-deleted: test that invites are revoked when a group is deleted
::
++  test-invites-group-deleted
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~dev)))
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %privacy %private]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ::  invite ~fun to a private group
  ::
  ;<  *  bind:m  ((do-as ~dev) (do-a-groups [%invite my-flag (sy ~fun ~) ~ ~]))
  ::  receive generated token
  ::
  ;<  *  bind:m
    =/  =update:g
      [now.bowl %entry %token %add 0v123 [personal+~fun (add now.bowl ~d365) ~]]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  caz=(list card)  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %fact group-token+!>(`0v123))
  ;<  *  bind:m
    (do-agent (weld go-area /invite/~fun/token) [~zod my-agent] %kick ~)
  ::  verify invites are sent
  ::
  ;<  =bowl:gall  bind:m  get-bowl
  ;<  =invite:g  bind:m  (get-invite `0v123)
  ;<  ~  bind:m
    =/  a-foreigns-7-fun=a-foreigns:v7:gv
      [%invite (v7:invite:v8:gc invite)]
    =/  a-foreigns-8-fun=a-foreigns:v8:gv
      [%invite invite]
    %+  ex-cards  caz
    :~  (ex-poke (weld go-area /invite/send/~fun) [~fun my-agent] group-foreign-2+!>(a-foreigns-8-fun))
    ==
  ::  group is deleted. verify the invitation is revoked.
  ::
  ;<  caz=(list card)  bind:m
    =/  =update:g
      [now.bowl %delete ~]
    (do-agent (weld go-area /updates) [~zod my-agent] %fact group-update+!>(update))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke (weld go-area /invite/revoke/~fun) [~fun my-agent] group-foreign-2+!>([%revoke my-flag `0v123]))
        (ex-fact-paths ~[/v3/groups /v3/groups/(scot %p p:my-flag)/[q:my-flag]])
        (ex-fact-paths ~[/v2/groups /v2/groups/(scot %p p:my-flag)/[q:my-flag]])
        (ex-fact-paths ~[/v1/groups /v1/groups/(scot %p p:my-flag)/[q:my-flag]])
        (ex-fact-paths ~[/groups/ui])
        (ex-task (weld go-area /updates) [~zod my-agent] %leave ~)
    ==
  (pure:m ~)
::  +big-group: +my-group with 20 more seats, the first 3 holding %admin
::
++  big-group
  ^-  group:g
  =/  =group:g  my-group
  %=    group
      seats
    %-  ~(gas by seats.group)
    %+  turn  (gulf 1 20)
    |=  i=@
    ^-  [ship seat:g]
    :-  ;;(ship i)
    :_  ~2000.1.1
    ?:((lte i 3) (sy %admin ~) ~)
  ==
::
::  +big-pages: every page after .after, following .next
::
++  big-pages
  |=  [base=path after=(unit ship)]
  =/  m  (mare ,(list seats-page:v11:gv))
  ^-  form:m
  ;<  =cage  bind:m
    (got-peek ?~(after base (snoc base (scot %p u.after))))
  =+  page=!<(seats-page:v11:gv q.cage)
  ?~  next.page  (pure:m ~[page])
  ;<  rest=(list seats-page:v11:gv)  bind:m  (big-pages base next.page)
  (pure:m [page rest])
::
::  +test-seats-pages-walk-the-roster: following .next from the first
::  page visits every seat once, in ship order
::
++  test-seats-pages-walk-the-roster
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  (do-join-this-group big-group)
  ;<  pages=(list seats-page:v11:gv)  bind:m
    (big-pages /x/v3/groups/~zod/my-test-group/seats/page/8 ~)
  =/  walked=(list [=ship =seat:g])  (zing (turn pages |=(seats-page:v11:gv seats)))
  ;<  ~  bind:m
    %+  ex-equal
      !>  :-  sizes=(turn pages |=(seats-page:v11:gv (lent seats)))
          totals=(turn pages |=(seats-page:v11:gv total))
    !>([sizes=~[8 8 5] totals=~[21 21 21]])
  ;<  ~  bind:m
    %+  ex-equal  !>((turn walked head))
    !>((sort ~(tap in ~(key by seats:big-group)) lth))
  (ex-equal !>((malt walked)) !>(seats:big-group))
::
::  +test-seats-role-page: a role page holds only that role's holders
::
++  test-seats-role-page
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  (do-join-this-group big-group)
  ;<  =cage  bind:m
    (got-peek /x/v3/groups/~zod/my-test-group/seats/role/admin/page/10)
  =+  page=!<(seats-page:v11:gv q.cage)
  %+  ex-equal
    !>([total.page (turn seats.page head) next.page])
  !>([4 ~[~zod ~nec ~bud ~wes] ~])
::
::  +test-light-group: the light group drops seats like init does, but
::  counts every seat
::
++  test-light-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  (do-join-this-group big-group)
  ;<  light=cage  bind:m
    (got-peek /x/v3/ui/groups/~zod/my-test-group/light)
  ;<  full=cage  bind:m
    (got-peek /x/v3/ui/groups/~zod/my-test-group)
  =+  light-ui=!<(group-ui:v11:gv q.light)
  =+  full-ui=!<(group-ui:v11:gv q.full)
  %+  ex-equal
    !>  :*  light-seats=~(wyt by seats.group.light-ui)
            light-count=member-count.light-ui
            full-seats=~(wyt by seats.group.full-ui)
            full-count=member-count.full-ui
        ==
  !>([light-seats=15 light-count=21 full-seats=21 full-count=21])
::
++  rid-1  `request-id:venter`0v1.11111
++  rid-2  `request-id:venter`0v2.22222
++  host  `dock`[~zod my-agent]
++  meta-wire  (weld go-area /command/meta)
++  is-answer
  |=  res=(response:venter (body:venter ~))
  (is-fact (local-path:venter id.res) %group-venter-response-1 res)
++  do-venter-meta
  |=  [rid=request-id:venter title=@t]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (wait ~m1)
  =/  =a-groups:v11:gv  [%group my-flag %meta [title '' '' '']]
  ((do-as ~dev) (do-poke group-venter-action-1+!>([rid a-groups])))
::  a host that has not said it answers requests gets the command every
::  release understands, on the usual wire, and is asked for next time
::
++  test-venter-command-to-unknown-host
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  caz=(list card)  bind:m  (do-venter-meta rid-1 'one')
  ;<  ~  bind:m  (ex-some "legacy command" caz (is-poke meta-wire host %group-command))
  ;<  ~  bind:m  (ex-none "request" caz (is-poke meta-wire host %group-venter-command-1))
  ;<  ~  bind:m  (ex-some "ok" caz (is-answer rid-1 %ok ~))
  ;<  ~  bind:m
    %^  ex-some  "probe"  caz
    (is-watch (probe-wire:venter host) host /~/negotiate/version/[protocol:venter])
  ;<  *  bind:m  (do-agent (probe-wire:venter host) host %watch-ack `~['no'])
  ;<  caz=(list card)  bind:m  (do-venter-meta rid-2 'two')
  ;<  ~  bind:m  (ex-some "legacy command" caz (is-poke meta-wire host %group-command))
  ;<  ~  bind:m  (ex-some "ok" caz (is-answer rid-2 %ok ~))
  %^  ex-none  "probe"  caz
  (is-watch (probe-wire:venter host) host /~/negotiate/version/[protocol:venter])
::  a host that answers opens one standing response sub and receives
::  subsequent requests without opening a new watch per write
::
++  test-venter-command-to-answering-host
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  *  bind:m  (do-venter-meta rid-1 'one')
  ;<  caz-p=(list card)  bind:m  (do-agent (probe-wire:venter host) host %watch-ack ~)
  ;<  ~  bind:m
    %^  ex-some  "standing sub"  caz-p
    (is-watch (sub-wire:venter host) host (host-path:venter ~dev))
  ;<  *  bind:m  (do-agent (sub-wire:venter host) host %watch-ack ~)
  ;<  caz=(list card)  bind:m  (do-venter-meta rid-2 'two')
  =/  req-wire=wire  (snoc meta-wire (scot %uv rid-2))
  ;<  ~  bind:m  (ex-some "request" caz (is-poke req-wire host %group-venter-command-1))
  ;<  ~  bind:m  (ex-none "legacy command" caz (is-poke meta-wire host %group-command))
  ;<  ~  bind:m
    %^  ex-none  "no per-write watch"  caz
    |=(car=card ?=([%pass * %agent * %watch *] car))
  ;<  ~  bind:m  (ex-none "early answer" caz (is-answer rid-2 %ok ~))
  =/  no=(response:venter (body:venter ~))
    [rid-2 %error %not-authorized 'not authorized']
  ;<  caz=(list card)  bind:m
    %^  do-agent  (sub-wire:venter host)  host
    [%fact %group-venter-response-1 !>(no)]
  (ex-some "host's answer" caz (is-answer no))
::  a nacked group venter command settles immediately with an error instead
::  of waiting 15 seconds for %pending
::
++  test-venter-command-nack-settles-error
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  *  bind:m  (do-venter-meta rid-1 'one')
  ;<  *  bind:m  (do-agent (probe-wire:venter host) host %watch-ack ~)
  ;<  *  bind:m  (do-agent (sub-wire:venter host) host %watch-ack ~)
  ;<  *  bind:m  (do-venter-meta rid-2 'two')
  =/  req-wire=wire  (snoc meta-wire (scot %uv rid-2))
  ;<  caz=(list card)  bind:m
    (do-agent req-wire host %poke-ack `~[leaf+"se-c-seat-delete-channel-host"])
  (ex-some "nack error" caz (is-answer rid-2 %error %unknown 'command rejected by host'))
::  retrying a local venter action with the same request id skips
::  re-dispatch and replays the cached answer
::
++  test-venter-local-action-dedup
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  do-groups-init
  ;<  *  bind:m  do-join-group
  ;<  caz-1=(list card)  bind:m  (do-venter-meta rid-1 'one')
  ;<  ~  bind:m  (ex-some "first dispatch" caz-1 (is-poke meta-wire host %group-command))
  ;<  ~  bind:m  (ex-some "first ok" caz-1 (is-answer rid-1 %ok ~))
  ;<  caz-2=(list card)  bind:m  (do-venter-meta rid-1 'one')
  ;<  ~  bind:m  (ex-none "no second dispatch" caz-2 (is-poke meta-wire host %group-command))
  (ex-some "replayed ok" caz-2 (is-answer rid-1 %ok ~))
--
