::  groups: agent for managing group membership, metadata and permissions
::
::  groups agent can act both as a group server and
::  as a subscriber to remote groups. unlike channels, this agent is
::  not separated into two distinct subscriber and server agents, but
::  rather achieves the functional separation with two distinct cores:
::  the server core +se-core and client core +go-core.
::
/-  g=groups, gv=groups-ver, c=chat, d=channels, dv=channels-ver, s=story,
    av=activity-ver
/-  meta
/+  default-agent, verb, dbug,
    guard
/+  gc=groups-conv, cu=channel-utils, v=volume, s=subscriber, imp=import-aid, logs,
    t=contacts
/+  of
/+  neg=negotiate, discipline, venter
::  performance, keep warm
/+  gj=groups-json
/=  create-thread          /ted/group/create
::
/*  commit  %txt  /commit/txt
::
%-  %-  discipline
  :+  ::  unchanging marks
      ::
      :~  %group
          %group-1
          %group-2
          %group-3
          %group-ui
          %group-ui-1
          %group-ui-2
          %group-ui-3
          %groups
          %groups-1
          %groups-2
          %groups-3
          %groups-ui
          %groups-ui-1
          %groups-ui-2
          %group-changed-groups-1
          %group-changed-groups-2
          %group-changed-groups-3
          %group-preview
          %group-preview
          %group-preview-3
          %group-previews
          %group-previews-1
          %group-token
          %channel-preview
          %channel-preview-1
          %group-response-1
          %group-response-2
          %group-response-3
          %group-seats-page-1
          %group-action-3
          %group-action-4
          %group-action-5
          %group-channel-active
          %group-channel-join
          %group-channel-leave
          %gangs
          %foreign-1
          %foreigns-1
      ==
    ::  facts
    ::
    :~  [/server/groups/$/$/updates/$/$ %group-update %group-log ~]
        [/server/groups/$/$/token/$ %group-token ~]
        [/server/groups/$/$/ask/$ %group-token ~]
        [/server/groups/$/$/preview %group-preview-3 ~]
        [/server/groups/index %group-previews-1 ~]
      ::
        [/v1/groups %group-response-1 ~]
        [/v2/groups %group-response-2 ~]
        [/v3/groups %group-response-3 ~]
        [/groups/ui %group-action-3 ~]
      ::
        [/v1/channels/$/$/$/preview %channel-preview-1 ~]
      ::
        [/gangs/index/$ %group-previews ~]
        [/gangs/updates %gangs ~]
        [/gangs/$/$/preview %group-preview ~]
      ::
        [/v1/foreigns %foreigns-1 ~]
        [/v1/foreigns/$/$/preview %group-preview-3 ~]
        [/v1/foreigns/index/$ %group-previews-1 ~]
      ::
        [/http-response/$ ~]
        [/v1/request/$ %group-venter-response-1 ~]
        [/v1/responses/$ %group-venter-response-1 ~]
    ==
  ::  scries
  ::
  :~  [/x/init/v1 %noun]
      [/x/v2/init %noun]
      [/x/v3/init %noun]
      [/x/v4/init %noun]
    ::
      [/x/v0/groups %groups]
      [/x/v1/groups %groups-1]
      [/x/v2/groups %groups-2]
      [/x/v3/groups %groups-3]
    ::
      [/x/v1/changes %group-changed-groups-1]
      [/x/v2/changes %group-changed-groups-2]
      [/x/v3/changes %group-changed-groups-3]
    ::
      [/x/v2/groups/$/$/channels/can-read %noun]
      [/x/v2/groups/$/$/channels/$/$/$/can-write %noun]
      [/x/v2/groups/$/$/channels/$/$/$/readers %ships]
      [/x/v2/groups/$/$/channels/$/$/$/writers %ships]
      [/x/groups/$/$/seats/$ %noun]
      [/x/v2/groups/$/$/seats/ships %ships]
      [/x/v3/groups/$/$/seats/page %group-seats-page-1]
      [/x/v3/groups/$/$/seats/role %group-seats-page-1]
    ::
      [/x/groups/light %groups]
      [/x/v0/light/groups %groups]
      [/x/v1/light/groups %groups-1]
      [/x/v2/light/groups %groups-2]
    ::
      [/x/v0/ui/groups/$/$ %group-ui]
      [/x/v1/ui/groups/$/$ %group-ui-1]
      [/x/v2/ui/groups/$/$ %group-ui-2]
      [/x/v3/ui/groups/$/$ %group-ui-3]
    ::
      [/x/v0/groups/$/$ %group]
      [/x/v1/groups/$/$ %group-1]
      [/x/v2/groups/$/$ %group-2]
      [/x/v3/groups/$/$ %group-3]
    ::
      [/x/v1/foreigns %foreigns-1]
      [/x/v1/foreigns/$/$ %foreign-1]
    ::
      [/x/groups/$/$/v1 %group-ui]  ::  deprecated
    ::
      [/x/groups/$/$/preview %noun]
  ==
=/  verbose  |
::
::
%-  %-  agent:neg
    :+  notify=&
      (my ~.groups^%3 [protocol:venter %1] ~)
    %-  my
    :~  %groups^[~.groups^%3 ~ ~]
        %channels^[~.channels^%4 ~ ~]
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
    $:  %13
        groups=net-groups:v11:gv
        =channels-index:v7:gv
        =foreigns:v10:gv
        leaves=(set flag:gv)
        =^subs:s
        =pimp:imp
        reqs=(state:venter venter-body)
    ==
  ++  commit
    ^~
    =+  ?~(^commit 'unknown' -.^commit)
    `@t`(rap 3 'commit ' - ~)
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
  ++  on-save  !>([state ~])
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
    ~|  [%on-poke mark]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(poke:cor mark vase)
    [cards this]
  ++  on-watch
    |=  =path
    ~|  [%on-watch ?~(path %$ i.path)]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(watch:cor path)
    [cards this]
  ::
  ++  on-peek   peek:cor
  ::
  ++  on-leave   on-leave:def
  ++  on-fail
    |=  [=term =tang]
    %-  step:un:guard
    ^-  (quip card _this)
    :_  this
    [(unsafe:guard (~(on-fail logs bowl /logs) term tang))]~
  ::
  ++  on-agent
    |=  [=wire =sign:agent:gall]
    ~|  [%on-agent ?~(wire %$ i.wire) -.sign src.bowl]
    %-  step:un:guard
    ^-  (quip card _this)
    =^  cards  state
      abet:(agent:cor wire sign)
    [cards this]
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
++  abet  [(flop cards) state]
++  cor   .
++  emit  |=(=card cor(cards [card cards]))
++  emil  |=(caz=(list card) cor(cards (welp (flop caz) cards)))
++  give  |=(=gift:guard (emit %give gift))
++  server  dap.bowl
::
++  submit-activity
  |=  =action:v9:av
  ~>  %spin.['submit-activity']
  ^+  cor
  ?.  .^(? %gu /(scot %p our.bowl)/activity/(scot %da now.bowl)/$)
    cor
  %-  emit
  =/  =rail  activity-action-1+`action:v9:av`action
  [%pass /activity/submit %agent [our.bowl %activity] %poke rail]
::  |l: logging core
::
++  l
  |_  flow=(unit @t)
  ++  fail
    |=  [vol=volume:logs =echo:logs =tang]
    =/  =card
      %-  unsafe:guard
      (~(fail logs bowl /logs) vol echo tang deez)
    (emit card)
  ::
  ++  tell
    |=  [vol=volume:logs =echo:logs]
    =/  =card
      %-  unsafe:guard
      (~(tell logs bowl /logs) vol echo deez)
    (emit card)
  ::
  ++  deez
    ~>  %spin.['deez']
    ^-  (list (pair @t json))
    =;  l=(list (unit (pair @t json)))
      (murn l same)
    :~  ?~(flow ~ `%flow^s+u.flow)
    ==
  --
++  poke
  |=  [=mark =vase]
  ~>  %spin.['poke']
  ^+  cor
  ~|  commit
  ?+    mark  ~|(bad-mark+mark !!)
      %noun
    ?+    q.vase  !!
        [%group-wake flag:g]
      =+  ;;(=flag:g +.q.vase)
      ?.  |(=(our src):bowl =(p.flag src.bowl))
        cor
      ?.  (~(has by groups) flag)  cor
      go-abet:(go-safe-sub:(go-abed:go-core flag) |)
    ::
        %pimp-ready
      ?-  pimp
        ~         cor(pimp `&+~)
        [~ %& *]  cor
        [~ %| *]  (run-import p.u.pimp)
      ==
    ::
        %fix-duplicate-groups
      %-  emit
      [%pass /load/fix-duplicate-groups %arvo %b %wait now.bowl]
    ==
    ::
        %group-venter-command-1
      =+  !<([rid=request-id:venter =c-groups:v11:gv] vase)
      =/  hres  (host-track:ve src.bowl rid)
      ?:  ?=(%done -.hres)
        =.  reqs  st.hres
        (emit-venter cards.hres)
      =.  reqs  st.hres
      (venter-run-command src.bowl rid c-groups |)
    ::
        %group-venter-action-1
      =+  !<([rid=request-id:venter =a-groups:v11:gv] vase)
      ?>  from-self
      =/  lres  (local-track:ve rid)
      =.  reqs  st.lres
      =.  cor  (emit-venter cards.lres)
      ?:  ?=(%done -.lres)  cor
      (venter-dispatch-action rid a-groups)
    ::
        %group-command
      =+  !<(=c-groups:v11:gv vase)
      ?-    -.c-groups
          %create
        =/  =flag:g  [our.bowl name.create-group.c-groups]
        ?<  (~(has by groups) flag)
        =.  cor  se-abet:(se-c-create:se-core flag create-group.c-groups)
        fi-abet:(fi-join:(fi-abed:fi-core flag) ~)
      ::
          %group
        =/  se-core  (se-abed:se-core flag.c-groups)
        ?:  (se-is-banned:se-core src.bowl)
          ~|(%se-is-banned !!)
        se-abet:(se-c-group:se-core c-group.c-groups)
      ::
          %join
        =/  se-core  (se-abed:se-core flag.c-groups)
        ?:  (se-is-banned:se-core src.bowl)
          ~|(%se-is-banned !!)
        se-abet:(se-c-join:se-core token.c-groups)
      ::
          %ask
        =/  se-core  (se-abed:se-core flag.c-groups)
        ?:  (se-is-banned:se-core src.bowl)
          ~|(%se-is-banned !!)
        se-abet:(se-c-ask:se-core story.c-groups)
      ::
          %leave
        =/  se-core  (se-abed:se-core flag.c-groups)
        ?:  (se-is-banned:se-core src.bowl)
          ~|(%se-is-banned !!)
        se-abet:se-c-leave:se-core
      ==
    ::
        %group-action-5
      =+  !<(=a-groups:v11:gv vase)
      ?>  from-self
      ?-    -.a-groups
          %group
        =/  group-core  (go-abed:go-core flag.a-groups)
        go-abet:(go-a-group:group-core a-group.a-groups)
      ::
          %invite
        =/  group-core  (go-abed:go-core flag.a-groups)
        go-abet:(go-a-invite:group-core [ships a-invite]:a-groups)
      ::
          %leave
        =/  group-core  (go-abed:go-core flag.a-groups)
        go-abet:(go-leave:group-core &)
      ==
    ::
        %group-action-4
      =+  !<(=a-groups:v8:gv vase)
      $(+< group-action-5+!>(`a-groups:v11:gv`a-groups))
    ::
        ::  deprecated
        %group-action-3
      ?>  from-self
      =+  !<(=action:v2:gv vase)
      =*  flag  p.action
      =*  diff  q.q.action
      ?:  ?=(%del -.diff)
        ?>  =(p.flag our.bowl)
        =/  =c-groups:g
          [%group flag [%delete ~]]
        $(+< group-command+!>(c-groups))
      ?:  ?=(%secret -.diff)
        =/  =group:g  +:(~(got by groups) flag)
        ?:  p.diff
          ::  enable group secrecy
          ::
          =/  =a-groups:v8:gv  [%group flag [%entry %privacy %secret]]
          $(+< group-action-4+!>(a-groups))
        ::  disable group secrecy
        ::
        ?:  ?=(?(%public %private) privacy.admissions.group)  cor
        ::  group is secret, make it private
        =/  =a-groups:v8:gv  [%group flag [%entry %privacy %private]]
        $(+< group-action-4+!>(a-groups))
      ::  translate the shut cordon poke:
      ::  1. pending operations translate into entry pending commands.
      ::  2. ask operations translate into foreign ask actions, if it is
      ::     a client request, or into entry ask commands if it is an
      ::     admin request.
      ::
      ?:  ?=([%cordon %shut *] diff)
        =*  cordon-diff  p.p.diff
        ?-  -.cordon-diff
            %add-ships
          ?-    p.cordon-diff
              %ask
            ::  only allow client ask requests
            ?>  =(q.cordon-diff (silt our.bowl ~))
            =/  =a-foreigns:v8:gv
              [%foreign flag %ask ~]
            $(+< group-foreign-1+!>(a-foreigns))
          ::
              %pending
            =/  =a-group:v8:gv
              [%entry %pending q.cordon-diff %add ~]
            $(+< group-action-4+!>(`a-groups:v8:gv`[%group flag a-group]))
          ==
        ::
            %del-ships
          ?-    p.cordon-diff
              %ask
            ?:  =(q.cordon-diff (silt our.bowl ~))
              ::  client: cancel our own ask request
              ::
              =/  =a-foreigns:v8:gv
              [%foreign flag %cancel ~]
              $(+< group-foreign-1+!>(a-foreigns))
            ::  admin: deny ask requests
            ::
            =/  =a-group:v8:gv
              [%entry %ask q.cordon-diff %deny]
            $(+< group-action-4+!>([%group flag a-group]))
          ::
              %pending
            =/  =a-group:v8:gv
              [%entry %pending q.cordon-diff %del ~]
            $(+< group-action-4+!>(`a-groups:v8:gv`[%group flag a-group]))
          ==
        ==
      =/  a-group-list=(list a-group:v8:gv)
        (a-group:v7:diff:v2:gc diff)
      ?:  =(~ a-group-list)  cor
      %+  roll  a-group-list
      |=  [=a-group:v8:gv =_cor]
      =/  =a-groups:v8:gv  [%group flag a-group]
      ^$(+< group-action-4+!>(a-groups))
    ::
        ::  deprecated
        %group-leave
      ?>  from-self
      =+  !<(=flag:g vase)
      ?<  =(our.bowl p.flag)
      go-abet:(go-leave:(go-abed:go-core flag) &)
    ::
    ::  foreign group interface  v2
    ::
        %group-foreign-2
    =+  !<(=a-foreigns:v9:gv vase)
      ?-    -.a-foreigns
          %foreign
        =/  foreign-core  (fi-abed:fi-core flag.a-foreigns)
        fi-abet:(fi-a-foreign:foreign-core a-foreign.a-foreigns)
      ::
          %invite
        ::  an invite to a group we hold is stale. checked here rather
        ::  than in +fi-invite, so +fi-abet does not store a blank record.
        ::
        ::  nb: this also drops an invite sent after a kick that has not
        ::  reached us yet. we can not tell the two apart; the inviter
        ::  has to invite again.
        ::
        ?:  (~(has by groups) flag.invite.a-foreigns)  cor
        =/  foreign-core  (fi-abed:fi-core flag.invite.a-foreigns)
        fi-abet:(fi-invite:foreign-core invite.a-foreigns)
      ::
          %revoke
        ::  nothing to revoke for a group we hold no invites to
        ::
        ?.  (~(has by foreigns) flag.a-foreigns)  cor
        =/  foreign-core  (fi-abed:fi-core flag.a-foreigns)
        fi-abet:(fi-revoke:foreign-core token.a-foreigns)
      ::
          %reject
        =/  foreign-core  (fi-abed:fi-core flag.a-foreigns)
        fi-abet:fi-reject:foreign-core
      ==
    ::
    ::  foreign groups interface v1
    ::
        %group-foreign-1
      =+  !<(a-foreigns-7=a-foreigns:v7:gv vase)
      =/  =a-foreigns:v8:gv
        ?.  ?=(%invite -.a-foreigns-7)  a-foreigns-7
        [%invite (v8:invite:v7:gc invite.a-foreigns-7)]
      $(+< group-foreign-2+!>(a-foreigns))
    ::
    ::  deprecated gang interface
    ::
        %group-join
      ?>  from-self
      =+  !<(=join:v0:gv vase)
      =/  far=(unit foreign:g)  (~(get by foreigns) flag.join)
      =/  tok=(unit token:g)
        ?~  far  ~
        =*  invites  invites.u.far
        |-
        ?~  invites  ~
        ?.  valid.i.invites  $(invites t.invites)
        token.i.invites.u.far
      fi-abet:(fi-join:(fi-abed:fi-core flag.join) tok)
    ::
    ::  allows third-party agents (e.g. %notes) to report channel join/leave
    ::  for active-channels bookkeeping.
    ::
        %group-channel-active
      ?>  =(our src):bowl
      =+  !<([=flag:g =nest:g joined=?] vase)
      (update-active-channel flag nest joined)
    ::
        %group-knock
      ?>  from-self
      =+  !<(=flag:g vase)
      =/  =a-foreigns:v7:gv
        [%foreign flag %ask ~]
      $(+< group-foreign-1+!>(a-foreigns))
    ::
        %group-rescind
      ?>  from-self
      =+  !<(=flag:g vase)
      =/  =a-foreigns:v7:gv
        [%foreign flag %cancel ~]
      $(+< group-foreign-1+!>(a-foreigns))
    ::
        %group-cancel
      ?>  from-self
      =+  !<(=flag:g vase)
      fi-abet:fi-cancel:(fi-abed:fi-core flag)
    ::
        %group-invite
      ?>  from-self
      =+  !<(invite-0=invite:v0:gv vase)
      ?:  =(q.invite-0 our.bowl)
        ::  invitee, deprecated
        ::
        ~|(group-invite-deprecated+%invitee !!)
      :: inviter
      ::
      ?>  (~(has by groups) p.invite-0)
      =/  =a-invite:v8:gv  [~ ~]
      =/  =a-groups:v8:gv
        [%invite p.invite-0 (sy q.invite-0 ~) a-invite]
      $(+< group-action-4+!>(a-groups))
    ::
        %invite-decline
      =+  !<(=flag:g vase)
      ?>  from-self
      ~|  f=flag
      =/  =foreign:g  (~(got by foreigns) flag)
      ::  backward compatibility: decline all invites
      ::
      %+  roll  invites.foreign
      |=  [=invite:g =_cor]
      =/  =a-foreigns:v7:gv
        [%foreign flag %decline token.invite]
      (poke:cor group-foreign-1+!>(a-foreigns))
    ::
        %negotiate-notification
      =+  !<([match=? =gill:gall] vase)
      ?.  match  cor
      ?.  =(%groups q.gill)  cor
      =/  lev=(list flag:g)
        %+  skim  ~(tap in leaves)
        |=(=flag:g =(p.flag p.gill))
      %+  roll  lev
      |=  [=flag:g =_cor]
      fi-abet:fi-leave:(fi-abed:fi-core:cor flag)
  ::
    %reset-all-perms  reset-all-perms
  ::
      %reset-group-perms
    =+  !<(=flag:g vase)
    =/  val  (~(get by groups) flag)
    ?~  val
      cor
    ((reset-group-perms cor) [flag u.val] cor)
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
      %handle-http-request
    ::  serve /groups/~/v1 venter HTTP API; redirect everything else
    ::  back into the web app.
    ::
    ?>  =(our.bowl src.bowl)
    =+  !<([id=@ta req=inbound-request:eyre] vase)
    =/  vres
      %.  [id req ~['groups' '~' 'v1'] authenticated:venter a-groups:v11:dejs:gj]
      (handle-http:ve a-groups:v11:gv)
    ?-    -.vres
        %done
      =.  reqs  st.vres
      (emit-venter cards.vres)
    ::
        %action
      =.  reqs  st.vres
      =.  cor  (emit-venter cards.vres)
      (venter-dispatch-action id.vres act.vres)
    ::
        %pass
      =/  pax=path                 /http-response/[id]
      =/  pay=simple-payload:http  [[307 ['location' '/apps/groups/']~] ~]
      %-  emil
      :~  [%give %fact ~[pax] [%unsafe %http-response-header !>(response-header.pay)]]
          [%give %fact ~[pax] [%unsafe %http-response-data !>(data.pay)]]
          [%give %kick ~[pax] ~]
      ==
    ==
  ==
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
  =/  bak  (load -:!>([*any-state:load ~]) +>.old-state.egg)
  ::  restore any previews & invites we might've had
  ::
  =.  foreigns
    %+  roll  ~(tap by foreigns:bak)
    |=  [[=flag:g far=foreign:g] =_foreigns]
    %+  ~(put by foreigns)  flag
    ?.  (~(has by foreigns) flag)
      far(lookup ~, progress ~, token ~)
    =/  hav  (~(got by foreigns) flag)
    ::  merge foreign:
    ::  1. join invite lists
    ::  2. preserve current lookup, progress and token
    ::  3. prefer current preview
    ::
    :*  (weld invites.hav invites.far)
        lookup.hav
        ?~(preview.hav preview.far preview.hav)
        progress.hav
        token.hav
    ==
  ::  restore the groups we were in, taking care to re-establish
  ::  subscriptions to the group, and to tell %channels to re-establish
  ::  its subscriptions to the groups' channels as well.
  ::
  %+  roll  ~(tap by groups:bak)
  |=  [[=flag:g gr=[=net:g =group:g]] =_cor]
  ?:  (~(has by groups.cor) flag)
    cor
  =.  groups.cor  (~(put by groups.cor) flag gr)
  =+  goc=(go-abed:go-core:cor flag)
  =.  goc  (go-safe-sub:goc |)
  =.  cor  go-abet:goc
  ::  wake our members if we are the host
  ::
  =?  cor  =(p.flag our.bowl)
    (emil:cor go-wake-members:go-pass:goc)
  %-  emil:cor
  %-  join-channels:go-pass:goc
  ~(tap in ~(key by channels.group.gr))
::
++  channels-scry
  |=  =nest:g
  ~>  %spin.['channels-scry']
  ^-  path
  /(scot %p our.bowl)/channels/(scot %da now.bowl)/[p.nest]/(scot %p p.q.nest)/[q.q.nest]
::
::  +channels-index-of: .channels-index entries for a group's channels
::
++  channels-index-of
  |=  [=flag:g =group:g]
  ^-  (map nest:g flag:g)
  %-  ~(gas by *(map nest:g flag:g))
  (turn ~(tap in ~(key by channels.group)) (late flag))
::
::  +is-joined: are we subscribed to (or host of) this channel?
::
::  built-in channels kinds scry %channels; any other kind uses the generic
::  channel-host convention — the nest kind names the backing agent and we
::  %gu its /joined/<host>/<name> path. An unsupported kind reads as |.
::
++  is-joined
  |=  =nest:g
  ^-  ?
  ?:  ?=(kind:d p.nest)
    .^(? %gu (channels-scry nest))
  ::  generic channel-host: the kind agent answers a /joined/<host>/<name>
  ::  scry with a loob. guard on liveness first so an uninstalled backing
  ::  agent reads as not joined instead of crashing the scry.
  ?.  .^(? %gu /(scot %p our.bowl)/[p.nest]/(scot %da now.bowl)/$)
    |
  =/  =path
    /(scot %p our.bowl)/[p.nest]/(scot %da now.bowl)/joined/(scot %p p.q.nest)/[q.q.nest]
  .^(? %gu path)
::
++  reset-all-perms
  (~(rep by groups) (reset-group-perms cor))
::
++  reset-group-perms
  |=  core=_cor
  ~>  %spin.['reset-group-perms']
  |=  [[=flag:g [=net:g =group:g]] cr=_core]
  ?.  =(our.bowl p.flag)  cr
  (~(rep by channels.group) (reset-channel-perms flag cr))
::
++  reset-channel-perms
  |=  [=flag:g cr=_cor]
  ~>  %spin.['reset-channel-perms']
  |=  [[=nest:g =channel:g] core=_cr]
  ?.  ?=(?(%diary %heap %chat) p.nest)  core
  =.  cards.core
    :_
    :_  cards.core
      ^-  card
      =/  wire  /groups
      =/  dock  [our.bowl dap.bowl]
      =/  =c-groups:g  [%group flag [%channel nest %del-readers readers.channel]]
      =/  =rail  group-command+c-groups
      [%pass wire %agent dock %poke rail]
    ^-  card
    =/  =path  (welp (channels-scry nest) /perm/noun)
    =/  perms  .^(perm:d %gx path)
    =/  =c-channels:d  [%channel nest %del-writers writers.perms]
    =/  =wire  /channels/command
    =/  =dock  [our.bowl %channels-server]
    =/  =rail  channel-command+c-channels
    [%pass wire %agent dock %poke rail]
  core
::  +init: initialize agent
++  init
  ^+  cor
  inflate-io
::  +load: load next state
++  load
  |^  |=  =vase
  ^+  cor
  =+  !<([old=any-state *] vase)
  =?  old  ?=(%0 -.old)  (state-0-to-1 old)
  =?  old  ?=(%1 -.old)  (state-1-to-2 old)
  =?  old  ?=(%2 -.old)  (state-2-to-3 old)
  =?  old  ?=(%3 -.old)  (state-3-to-4 old)
  ::
  ::  v4 -> v5: leave all /epic subscriptions
  ::
  =?  cor  ?=(%4 -.old)
    %+  roll  ~(tap by wex.bowl)
    |=  [[[=wire =dock] *] =_cor]
    ?.  ?=([%epic ~] wire)  cor
    =^  caz=(list card:agent:gall)  subs.cor
      (~(unsubscribe s [subs bowl]) wire dock)
    (emil:cor (turn caz unsafe:guard))
  =?  old  ?=(%4 -.old)  (state-4-to-5 old)
  =?  old  ?=(%5 -.old)  (state-5-to-6 old)
  =^  caz-6-to-7=(list card)  old
    ?.  ?=(%6 -.old)  [~ old]
    (state-6-to-7 old)
  =?  cor  !=(~ caz-6-to-7)  (emil caz-6-to-7)
  =?  old  ?=(%7 -.old)  (state-7-to-8 old)
  ::  v8 -> v9: leave all /contact subscriptions
  ::
  =?  cor  ?=(%8 -.old)
    =/  =dock  [our.bowl %contacts]
    =^  caz=(list card:agent:gall)  subs.cor
      (~(unsubscribe s [subs bowl]) /contact dock)
    (emil:cor (turn caz unsafe:guard))
  =?  old  ?=(%8 -.old)  (state-8-to-9 old)
  =^  caz-9-to-10=(list card)  old
    ?.  ?=(%9 -.old)  [~ old]
    :_  old(- %10)
    [%pass /load/fix-duplicate-groups %arvo %b %wait now.bowl]~
  =?  cor  !=(~ caz-9-to-10)  (emil caz-9-to-10)
  =?  old  ?=(%10 -.old)  (state-10-to-11 old)
  =?  old  ?=(%11 -.old)  (state-11-to-12 old)
  =?  old  ?=(%12 -.old)  (state-12-to-13 old)
  ?>  ?=(%13 -.old)
  =.  state  old
  ::  initialize .active-channels on each reload
  =.  cor
    (emit [%pass /load/active-channels %arvo %b %wait now.bowl])
  =.  cor  inflate-io
  ::  until client bugs are fixed and data validation happens on-ingress,
  ::  always trawl our groups for raw image data (or really, metadata of a
  ::  size that could be raw image data) and unset those.
  ::
  =.  foreigns
    %-  ~(run by foreigns)
    |=  =foreign:g
    ?~  preview.foreign
      ::  no preview, nothing to do
      ::
      foreign
    =*  meta  meta.u.preview.foreign
    ?:  ?|  =('' image.meta)
            =('http' (end 3^4 image.meta))
            =('#' (end 3 image.meta))
        ==
      ::  no raw image data, nothing to do
      ::
      foreign
    ::  strip out raw image data
    ::
    foreign(image.meta.u.preview '')
  =.  cor
    %+  roll  ~(tap by groups)
    |=  [[=flag:g =net:g =group:g] =_cor]
    ?:  ?|  =('' image.meta.group)
            =('http' (end 3^4 image.meta.group))
            =('#' (end 3 image.meta.group))
        ==
      cor
    ?:  =(p.flag our.bowl)
      ::  if it's our group, edit the metadata and send out updates about it
      ::
      se-abet:(se-c-group:(se-abed:se-core:cor flag) %meta meta.group(image ''))
    ::  if it's not ours, just clean it up locally so it doesn't clog our pipes
    ::
    cor(groups (~(put by groups) flag net group(image.meta '')))
  ::  prune expired tokens and revoke associated invites
  ::
  =.  cor
    %+  roll  ~(tap by groups)
    |=  [[=flag:g *] =_cor]
    ?.  =(p.flag our.bowl)  cor
    se-abet:se-prune-tokens:(se-abed:se-core:cor flag)
  cor
  ::
  +$  any-state
    $%  state-13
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
  +$  state-0
    $:  %0
        groups=net-groups:v0:gv
        xeno=gangs:v0:gv
        shoal=(map flag:g dude:gall)
    ==
  ::
  +$  state-1
    $:  %1
      groups=net-groups:v0:gv
      ::
        $=  volume
        $:  base=level:v
            area=(map flag:g level:v)  ::  override per group
            chan=(map nest:g level:v)  ::  override per channel
        ==
      ::
        xeno=gangs:v0:gv
        ::  graph -> agent
        shoal=(map flag:g dude:gall)
    ==
  ::
  +$  state-2
    $:  %2
        groups=net-groups:v2:gv
      ::
        $=  volume
        $:  base=level:v
            area=(map flag:g level:v)  ::  override per group
            chan=(map nest:g level:v)  ::  override per channel
        ==
      ::
        xeno=gangs:v2:gv
        ::  graph -> agent
        shoal=(map flag:g dude:gall)
    ==
  ::
  +$  state-3
    $:  %3
        groups=net-groups:v2:gv
        =volume:v
        xeno=gangs:v2:gv
        ::  graph -> agent
        shoal=(map flag:g dude:gall)
        =^subs:s
    ==
  ::
  +$  state-4
    $:  %4
        groups=net-groups:v2:gv
        =volume:v
        xeno=gangs:v2:gv
        ::  graph -> agent
        shoal=(map flag:g dude:gall)
        =^subs:s
        =pimp:imp
    ==
  ::
  +$  state-5
    $:  %5
        groups=net-groups:v5:gv
        =volume:v
        xeno=gangs:v5:gv
        ::  graph -> agent
        shoal=(map flag:g dude:gall)
        =^subs:s
        =pimp:imp
    ==
  ::
  +$  state-6
    $:  %6
        groups=net-groups:v5:gv
        =volume:v
        xeno=gangs:v6:gv
        =^subs:s
        =pimp:imp
    ==
  +$  state-7
    $:  %7
        groups=net-groups:v7:gv
        =channels-index:v7:gv
        =foreigns:v7:gv
        =^subs:s
        =pimp:imp
    ==
  +$  state-8
    $:  %8
        groups=net-groups:v7:gv
        =channels-index:v7:gv
        =foreigns:v8:gv
        =^subs:s
        =pimp:imp
    ==
  ::
  +$  state-9
    $:  %9
        groups=net-groups:v9:gv
        =channels-index:v7:gv
        =foreigns:v8:gv
        =^subs:s
        =pimp:imp
    ==
  +$  state-10
    $:  %10
        groups=net-groups:v9:gv
        =channels-index:v7:gv
        =foreigns:v8:gv
        =^subs:s
        =pimp:imp
    ==
  +$  state-11
    $:  %11
        groups=net-groups:v9:gv
        =channels-index:v7:gv
        =foreigns:v10:gv
        leaves=(set flag:gv)
        =^subs:s
        =pimp:imp
    ==
  +$  state-12
    $:  %12
        groups=net-groups:v11:gv
        =channels-index:v7:gv
        =foreigns:v10:gv
        leaves=(set flag:gv)
        =^subs:s
        =pimp:imp
    ==
  +$  state-13  current-state
  ::
  ++  state-0-to-1
    |=  state-0
    ~>  %spin.['state-0-to-1']
    ^-  state-1
    [%1 groups [*level:v ~ ~] xeno shoal]
  ::
  ++  state-1-to-2
    |=  state-1
    ~>  %spin.['state-1-to-2']
    ^-  state-2
    [%2 (v2:groups:v0:gc groups) volume xeno shoal]
  ::
  ++  state-2-to-3
    |=  state-2
    ~>  %spin.['state-2-to-3']
    ^-  state-3
    [%3 groups volume xeno shoal *^subs:s]
  ::
  ++  state-3-to-4
    |=  state-3
    ~>  %spin.['state-3-to-4']
    ^-  state-4
    [%4 groups volume xeno shoal subs ~]
  ::
  ++  state-4-to-5
    |=  state-4
    ~>  %spin.['state-4-to-5']
    ^-  state-5
    :*  %5
        (~(run by groups) v5:net-group:v2:gc)
        volume
        (~(run by xeno) v5:gang:v2:gc)
        shoal
        subs
        ~
    ==
  ::
  ++  state-5-to-6
    |=  state-5
    ~>  %spin.['state-5-to-6']
    ^-  state-6
    :*  %6
        groups
        volume
        (~(run by xeno) v6:gang:v5:gc)
        subs
        ~
    ==
  ::
  ++  state-6-to-7
    |=  state-6
    ~>  %spin.['state-6-to-7']
    ^-  (quip card state-7)
    ::  clean up old /cast subscriptions
    ::
    =|  caz=(list card)
    =.  caz
      %+  roll  ~(tap by wex.bowl)
      |=  [[[=wire =dock] *] =_caz]
      ?.  ?=([%cast @ @ ~] wire)  caz
      :_  caz
      [%pass wire %agent dock %leave ~]
    ::  clean up old /contact subscription
    ::
    =.  caz
      %+  roll  ~(tap by wex.bowl)
      |=  [[[=wire =dock] *] =_caz]
      ?.  ?=([%contact ~] wire)  caz
      :_  caz
      [%pass wire %agent dock %leave ~]
    ::  clean up old group updates subscriptions
    ::
    =.  caz
      %+  roll  ~(tap by wex.bowl)
      |=  [[[=wire =dock] *] =_caz]
      ?.  ?=([%groups @ @ %updates ~] wire)  caz
      :_  caz
      [%pass wire %agent dock %leave ~]
    ::  schedule foreigns, admissions and groups subscription migrations
    ::
    =.  caz
      :-  [%pass /load/v7/foreigns %arvo %b %wait now.bowl]
      :-  [%pass /load/v7/admissions %arvo %b %wait now.bowl]
      :-  [%pass /load/v7/subscriptions %arvo %b %wait now.bowl]
      caz
    =/  channels-index=(map nest:g flag:g)
      %-  ~(gas by *(map nest:g flag:g))
      %-  zing
      %+  turn  ~(tap by groups)
      |=  [=flag:g [* =group:v6:gv]]
      ^-  (list [nest:g flag:g])
      (turn ~(tap in ~(key by channels.group)) (late flag))
    ::  clean up stray gangs caused by invite poke response
    ::  in old groups.
    ::
    =.  xeno
      %-  my
      %+  murn  ~(tap by xeno)
      |=  [=flag:g =gang:v6:gv]
      ^-  (unit (pair flag:g gang:v6:gv))
      ?~  group=(~(get by groups) flag)
        `[flag gang]
      =*  net  -.u.group
      ?:  ?=(%pub -.net)  ~
      ::  drop gang for groups that are already initialized,
      ::  otherwise we risk losing user data during migration
      ::  of group join flows. see /load/v7/foreigns case in +arvo.
      ::
      ?:  load.net  ~
      `[flag gang]
    :-  caz
    :*  %7
        (~(run by groups) v7:net-group:v5:gc)
        channels-index
        (~(run by xeno) v7:gang:v6:gc)
        subs
        ~  ::  pimp
    ==
  ::
  ++  state-7-to-8
    |=  =state-7
    ~>  %spin.['state-7-to-8']
    ^-  state-8
    %=  state-7
      -  %8
      foreigns  (~(run by foreigns.state-7) v8:foreign:v7:gc)
    ==
  ::
  ++  state-8-to-9
    |=  =state-8
    ~>  %spin.['state-8-to-9']
    ^-  state-9
    %=  state-8
      -  %9
      groups  (~(run by groups.state-8) v9:net-group:v7:gc)
    ==
  ++  state-10-to-11
    |=  state-10
    ~>  %spin.['state-10-to-11']
    ^-  state-11
    :*  %11
        groups
        channels-index
        foreigns  ::  implicit $foreign migration v8 -> v10
        ~  ::  leaves
        subs
        pimp
    ==
  ::
  ++  state-11-to-12
    |=  =state-11
    ~>  %spin.['state-11-to-12']
    ^-  state-12
    %=  state-11
      -  %12
      groups  (~(run by groups.state-11) v11:net-group:v9:gc)
    ==
  ::
  ++  state-12-to-13
    |=  s=state-12
    ~>  %spin.['state-12-to-13']
    ^-  state-13
    :*  %13
        groups.s
        channels-index.s
        foreigns.s
        leaves.s
        subs.s
        pimp.s
        *(state:venter venter-body)
    ==
  --
::
++  venter-enjs
  ((enjs-response:venter ,~) |=(~ ~))
::
++  ve
  ~(. (core:venter venter-body) bowl reqs |=(r=(response:venter venter-body) group-venter-response-1+!>(r)) ((default-hooks:venter ,~) venter-enjs))
::
++  emit-venter
  |=  cards=(list card:agent:gall)
  ^+  cor
  (emil (turn cards unsafe:guard))
::  +venter-finish: settle a local or hosted request.
::
++  venter-finish
  |=  [who=ship rid=request-id:venter bod=venter-body local=?]
  ^+  cor
  =/  [vcards=(list card:agent:gall) vst=(state:venter venter-body)]
    ?:  local
      (settle:ve rid bod)
    (host-settle:ve who rid bod)
  =.  reqs  vst
  (emit-venter vcards)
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
::  +venter-dispatch-action: run a local or remote group action and settle rid.
::
++  venter-dispatch-action
  |=  [rid=request-id:venter =a-groups:v11:gv]
  ^+  cor
  =/  =flag:g
    ?-  -.a-groups
      %group   flag.a-groups
      %invite  flag.a-groups
      %leave   flag.a-groups
    ==
  ?.  (~(has by groups) flag)
    (venter-finish our.bowl rid [%error %not-found 'group not found'] &)
  ?-    -.a-groups
      %invite
    =.  cor  go-abet:(go-a-invite:(go-abed:go-core flag) [ships a-invite]:a-groups)
    (venter-finish our.bowl rid [%ok ~] &)
  ::
      %leave
    =.  cor  go-abet:(go-leave:(go-abed:go-core flag) &)
    (venter-finish our.bowl rid [%ok ~] &)
  ::
      %group
    ?:  ?=(%navigation -.a-group.a-groups)
      =.  cor  go-abet:(go-a-group:(go-abed:go-core flag) a-group.a-groups)
      (venter-finish our.bowl rid [%ok ~] &)
    =/  cmd=c-groups:v11:gv  [%group flag `c-group:g`a-group.a-groups]
    ?:  =(p.flag our.bowl)
      (venter-run-command our.bowl rid cmd &)
    =<  go-abet
    %-  go-send-request:(go-abed:go-core flag)
    [rid /command/[-.a-group.a-groups] `c-group:g`a-group.a-groups]
  ==
::  +venter-run-command: validate and execute a group command, settling rid.
::
++  venter-run-command
  |=  [who=ship rid=request-id:venter =c-groups:v11:gv local=?]
  ^+  cor
  ?:  ?=(%create -.c-groups)
    ?.  =(who our.bowl)
      (venter-finish who rid [%error %not-authorized 'only host can create groups'] local)
    ?.  ((sane %tas) name.create-group.c-groups)
      (venter-finish who rid [%error %invalid-input 'invalid group name'] local)
    =/  =flag:g  [our.bowl name.create-group.c-groups]
    ?:  (~(has by groups) flag)
      (venter-finish who rid [%error %conflict 'group already exists'] local)
    ?:  (gth (met 3 (jam create-group.c-groups)) size-limit)
      (venter-finish who rid [%error %request-too-large 'group payload too large'] local)
    =.  cor  se-abet:(se-c-create:se-core flag create-group.c-groups)
    =.  cor  fi-abet:(fi-join:(fi-abed:fi-core flag) ~)
    (venter-finish who rid [%ok ~] local)
  =/  =flag:g
    ?-  -.c-groups
      %group  flag.c-groups
      %join   flag.c-groups
      %ask    flag.c-groups
      %leave  flag.c-groups
    ==
  ?.  &(=(p.flag our.bowl) ?=([~ [%pub *] *] (~(get by groups) flag)))
    (venter-finish who rid [%error %not-found 'group not found'] local)
  =/  sc  (se-abed:se-core flag)
  ?:  (se-is-banned:sc who)
    (venter-finish who rid [%error %not-authorized 'banned from group'] local)
  ?:  ?=(%group -.c-groups)
    =*  cg  c-group.c-groups
    =/  permitted=?
      ?:  ?=(%delete -.cg)
        =(who our.bowl)
      ?:  ?=(%flag-content -.cg)
        (se-is-member:sc who)
      (se-is-admin:sc who)
    ?.  permitted
      (venter-finish who rid [%error %not-authorized 'not authorized'] local)
    ?:  ?|  &(?=(%meta -.cg) (gth (met 3 (jam meta.cg)) size-limit))
            &(?=(%blob -.cg) (gth (met 3 (jam blob.cg)) size-limit))
        ==
      (venter-finish who rid [%error %request-too-large 'payload too large'] local)
    =.  cor  se-abet:(se-c-group:sc cg)
    (venter-finish who rid [%ok ~] local)
  ?:  ?=(%join -.c-groups)
    =/  [access=? *]  (se-admit:sc who token.c-groups)
    ?.  access
      (venter-finish who rid [%error %not-authorized 'access denied'] local)
    =.  cor  se-abet:(se-c-join:sc token.c-groups)
    (venter-finish who rid [%ok ~] local)
  ?:  ?=(%ask -.c-groups)
    ?:  ?=(%secret privacy.admissions.group.sc)
      (venter-finish who rid [%error %not-authorized 'group is secret'] local)
    ?:  (gth (met 3 (jam story.c-groups)) size-limit)
      (venter-finish who rid [%error %request-too-large 'ask payload too large'] local)
    =.  cor  se-abet:(se-c-ask:sc story.c-groups)
    (venter-finish who rid [%ok ~] local)
  =.  cor  se-abet:se-c-leave:sc
  (venter-finish who rid [%ok ~] local)
::
++  inflate-io
  ^+  cor
  =.  cor
    (emit (unsafe:guard [%pass /eyre/venter %arvo %e %connect [~ /groups/~/v1] dap.bowl]))
  =.  cor  (watch-contacts |)
  =.  cor  (watch-channels |)
  =.  cor
    %+  roll
      ~(tap by groups)
    |=  [[=flag:g [=net:g *]] =_cor]
    go-abet:(go-safe-sub:(go-abed:go-core:cor flag) |)
  cor
::
++  watch
  |=  =(pole knot)
  ~>  %spin.['watch']
  ^+  cor
  ~|  commit
  ~|  watch-path=`path`pole
  =/  vres  (on-watch:ve pole)
  ?.  ?=(%pass -.vres)
    =.  reqs  st.vres
    (emit-venter cards.vres)
  ?+  pole  ~|(bad-watch-path+pole !!)
  ::
    ::
    ::  server paths
    ::
  ::
      [%server %groups ship=@ name=@ %preview ~]
    =+  ship=(slav %p ship.pole)
    ?>  =(our.bowl ship)
    ?:  (~(has by groups) our.bowl name.pole)
      =/  se-core  (se-abed:se-core [our.bowl name.pole])
      ?:  (se-is-banned:se-core src.bowl)
        =/  =preview-update:v7:gv  ~
        =.  cor
          (emit %give %fact ~ group-preview-3+preview-update)
        (emit %give %kick ~ ~)
      se-abet:(se-watch:(se-abed:se-core [our.bowl name.pole]) /preview)
    =/  =preview-update:v7:gv  ~
    =.  cor
      (emit %give %fact ~ group-preview-3+preview-update)
    (emit %give %kick ~ ~)
  ::
      [%server %groups ship=@ name=@ rest=*]
    =+  ship=(slav %p ship.pole)
    ?>  =(our.bowl ship)
    =/  se-core  (se-abed:se-core [our.bowl name.pole])
    ?:  (se-is-banned:se-core src.bowl)
      ~|(%se-is-banned !!)
    se-abet:(se-watch:se-core rest.pole)
  ::
    [%server %groups %index ~]  server-watch-index
  ::
    ::
    ::  client paths
    ::
  ::
    [%v1 %groups ~]  ?>(from-self cor)
  ::
    [%v2 %groups ~]  ?>(from-self cor)
  ::
    [%v3 %groups ~]  ?>(from-self cor)
  ::
      [ver=%v1 %channels app=@ ship=@ name=@ %preview ~]
    =/  ship=@p  (slav %p ship.pole)
    =/  =nest:g  [app.pole ship name.pole]
    (watch-channel-preview ver.pole nest)
  ::
    ::  deprecated
    [%groups %ui ~]  ?>(from-self cor)
  ::
      [%v1 %foreigns %index ship=@ ~]
    =+  ship=(slav %p ship.pole)
    fi-abet:(fi-watch-index:fi-core %v1 ship)
  ::
      [%v1 %foreigns ship=@ name=@ rest=*]
    =+  ship=(slav %p ship.pole)
    fi-abet:(fi-watch:(fi-abed:fi-core ship name.pole) %v1 rest.pole)
  ::
      [%v1 %foreigns ~]  ?>(from-self cor)
  ::
      ::  deprecated
      [%gangs ship=@ name=@ %preview ~]
    ?>  from-self
    $(pole /v1/foreigns/[ship.pole]/[name.pole]/preview)
  ::
      ::  deprecated
      [%gangs %index ship=@ ~]
    ?>  from-self
    $(pole /v1/foreigns/index/[ship.pole])
  ::
    ::  deprecated
    [%gangs %updates ~]  ?>(from-self cor)
  ::
    :: deprecated
    [%epic ~]  (give %fact ~ epic+okay:g)
  ==
::  +server-watch-index: handle groups index watch request
::
++  server-watch-index
  ^+  cor
  =;  =rail
    =.  se-core  (emit %give %fact ~ rail)
    (emit %give %kick ~ ~)
  :-  %group-previews-1
  ^-  previews:v7:gv
  %-  ~(gas by *previews:v7:gv)
  %+  murn  ~(tap by groups)
  |=  [=flag:g =net:g =group:g]
  ^-  (unit [flag:g preview:v7:gv])
  ?.  &(=(our.bowl p.flag) !?=(%secret privacy.admissions.group))
    ~
  =/  se-core  (se-abed:se-core flag)
  ?:  (se-is-banned:se-core src.bowl)  ~
  `[flag se-preview:se-core]
::  +watch-channel-preview: handle channel preview request
::
++  watch-channel-preview
  |=  [ver=%v1 =nest:g]
  ^+  cor
  ?.  =(p.q.nest our.bowl)
    (emil (pass-preview-channel nest))
  =+  flag=(~(got by channels-index) nest)
  (go-watch-channel-preview:(go-abed:go-core flag) ver nest)
::
++  pass-preview-channel
  |=  =nest:g
  ^-  (list card)
  =*  ship  p.q.nest
  =/  =wire  /channels/[p.nest]/(scot %p ship)/[q.q.nest]/preview
  =/  =dock  [ship %groups]
  =/  =path
    /v1/channels/[p.nest]/(scot %p ship)/[q.q.nest]/preview
  :~  [%pass wire %agent dock %leave ~]
      [%pass wire %agent dock %watch path]
  ==
::
++  peek
  |=  =(pole knot)
  ~>  %spin.['peek']
  %-  peek:un:guard
  |^  ^-  (unit (unit rail))
  ?+    pole  [~ ~]
  ::
    ::
    ::  client paths
    ::
  ::
      ::  deprecated
      [%x %init %v1 ~]
    =/  groups-light-ui-2
      %-  ~(urn by groups)
      |=  [=flag:g =net:g =group:g]
      =*  light-group  (drop-seats:group:v11:gc group our.bowl)
      =/  =status:neg
        (read-status:neg bowl [p.flag %groups])
      (group-ui:v2:group:v11:gc status net light-group)
    ::  we filter out foreigns which are %done,
    ::  since completed gangs are removed after
    ::  the group join in old groups.
    ::
    =/  gangs-2
      %-  ~(gas by *(map flag:g gang:v2:gv))
      %+  murn  ~(tap by foreigns)
      |=  [=flag:g =foreign:g]
      ?:  ?&  ?=(^ progress.foreign)
              ?=(%done u.progress.foreign)
          ==
        ~
      %-  some
      :-  flag
      %-  gang:v2:foreign:v7:gc
      (v7:foreign:v10:gc foreign)
    ``unsafe+noun+!>([groups-light-ui-2 gangs-2])
  ::
      [%x %v2 %init ~]
    =/  groups-light-ui-7=(map flag:v7:gv group-ui:v7:gv)
      %-  ~(urn by groups)
      |=  [=flag:g =net:g =group:g]
      =*  light-group  (drop-seats:group:v11:gc group our.bowl)
      =/  ui=group-ui:v7:gv  (group-ui:v7:group:v11:gc net light-group)
      ::  restore member count after dropping seats. faced as .ui,
      ::  its light .group can't shadow the full one
      ::
      ui(member-count ~(wyt by seats.group))
    =/  foreigns-8=foreigns:v8:gv
      (~(run by foreigns) v8:foreign:v10:gc)
    ``unsafe+noun+!>([groups-light-ui-7 foreigns-8])
  ::
      [%x %v3 %init ~]
    =/  groups-light-ui-9=(map flag:v9:gv group-ui:v9:gv)
      %-  ~(urn by groups)
      |=  [=flag:g =net:g =group:g]
      =*  light-group  (drop-seats:group:v11:gc group our.bowl)
      =/  ui=group-ui:v9:gv  (group-ui:v9:group:v11:gc net light-group)
      ::  restore member count after dropping seats. faced as .ui,
      ::  its light .group can't shadow the full one
      ::
      ui(member-count ~(wyt by seats.group))
    =/  foreigns-8=foreigns:v8:gv
      (~(run by foreigns) v8:foreign:v10:gc)
    ``unsafe+noun+!>([groups-light-ui-9 foreigns-8])
  ::
      [%x %v4 %init ~]
    =/  groups-light-ui-11=(map flag:v11:gv group-ui:v11:gv)
      %-  ~(urn by groups)
      |=  [=flag:g =net:g =group:g]
      =*  light-group  (drop-seats:group:v11:gc group our.bowl)
      =/  ui=group-ui:v11:gv  (group-ui:group:v11:gc net light-group)
      ::  restore member count after dropping seats. faced as .ui,
      ::  its light .group can't shadow the full one
      ::
      ui(member-count ~(wyt by seats.group))
    =/  foreigns-8=foreigns:v8:gv
      (~(run by foreigns) v8:foreign:v10:gc)
    ``unsafe+noun+!>([groups-light-ui-11 foreigns-8])
  ::
       [%x ver=?(%v0 %v1 %v2 %v3) %groups ~]
    =/  groups-11=groups:v11:gv  (~(run by groups) tail)
    =*  groups-9  (~(run by groups-11) v9:group:v11:gc)
    ?-    ver.pole
        %v0  ``groups+(~(run by groups-9) v2:group:v9:gc)
        %v1  ``groups-1+(~(run by groups-9) v5:group:v9:gc)
        %v2  ``groups-2+groups-9
        %v3  ``groups-3+groups-11
    ==
  ::
      [%x ver=?(%v0 %v1 %v2) %light %groups ~]
    =/  groups-9=groups:v9:gv
      %-  ~(run by groups)
      |=  [=net:g =group:g]
      (v9:group:v11:gc (drop-seats:group:v11:gc group our.bowl))
    ?-    ver.pole
        %v0  ``groups+(~(run by groups-9) v2:group:v9:gc)
        %v1  ``groups-1+(~(run by groups-9) v5:group:v9:gc)
        %v2  ``groups-2+groups-9
    ==
  ::
    ::  deprecated
    [%x %groups ~]  $(pole /x/v0/groups)
    ::  deprecated
    [%x %groups %light ~]  $(pole /x/v0/light/groups)
  ::
      [%x %v1 %changes since=@ rest=*]
    =+  since=(slav %da since.pole)
    :^  ~  ~
      %group-changed-groups-1
    %-  ~(run by (changes since))
    |=  [=net:g =group:g]
    =*  light-group  (drop-seats:group:v11:gc group our.bowl)
    =/  ui=group-ui:v5:gv  (group-ui:v5:group:v11:gc net light-group)
    ::  restore member count after dropping seats
    ::
    ui(count ~(wyt by seats.group))
  ::
      [%x %v2 %changes since=@ rest=*]
    =+  since=(slav %da since.pole)
    :^  ~  ~
      %group-changed-groups-2
    %-  ~(run by (changes since))
    |=  [=net:g =group:g]
    =*  light-group  (drop-seats:group:v11:gc group our.bowl)
    =/  ui=group-ui:v9:gv  (group-ui:v9:group:v11:gc net light-group)
    ::  restore member count after dropping seats
    ::
    ui(member-count ~(wyt by seats.group))
  ::
      [%x %v3 %changes since=@ rest=*]
    =+  since=(slav %da since.pole)
    :^  ~  ~
      %group-changed-groups-3
    %-  ~(run by (changes since))
    |=  [=net:g =group:g]
    =*  light-group  (drop-seats:group:v11:gc group our.bowl)
    =/  ui=group-ui:v11:gv  (group-ui:group:v11:gc net light-group)
    ::  restore member count after dropping seats
    ::
    ui(member-count ~(wyt by seats.group))
  ::
      [%x ver=?(%v0 %v1 %v2 %v3) %groups ship=@ name=@ rest=*]
    =+  ship=(slav %p ship.pole)
    =/  =flag:g  [ship name.pole]
    =+  net-group=(~(get by groups) flag)
    ?~  net-group  [~ ~]
    ?.  ?=(~ rest.pole)
      (go-peek:(go-abed:go-core ship name.pole) ver.pole rest.pole)
    ?-    ver.pole
        %v0
      ``group+(v2:group:v11:gc +.u.net-group)
    ::
        %v1
      ``group-1+(v5:group:v11:gc +.u.net-group)
    ::
        %v2
      ``group-2+(v9:group:v11:gc +.u.net-group)
    ::
        %v3
      =/  gr  +.u.net-group
      ``group-3+gr
    ==
  ::
      [%x ver=?(%v0 %v1 %v2 %v3) %ui %groups ship=@ name=@ rest=*]
    =+  ship=(slav %p ship.pole)
    =/  =flag:g  [ship name.pole]
    =+  net-group=(~(get by groups) flag)
    ?~  net-group  [~ ~]
    ?.  ?=(~ rest.pole)
      ?:  ?=([%v1 ~] rest.pole)
        ::  deprecated
        $(pole [%x ver %ui %groups ship name ~]:pole)
      ?:  &(?=(%v3 ver.pole) ?=([%light ~] rest.pole))
        ::  the group as init carries it: ours plus 14 other seats,
        ::  for rosters too big to send whole, but counting every seat
        ::
        =/  [=net:g =group:g]  u.net-group
        =/  ui=group-ui:v11:gv
          (group-ui:group:v11:gc net (drop-seats:group:v11:gc group our.bowl))
        ``group-ui-3+ui(member-count ~(wyt by seats.group))
      $(pole [%x ver %groups ship name rest]:pole)
    ?-    ver.pole
        %v0
      =/  =status:neg
        (read-status:neg bowl [p.flag %groups])
      ``group-ui+(group-ui:v2:group:v11:gc status u.net-group)
    ::
        %v1
      ``group-ui-1+(group-ui:v5:group:v11:gc u.net-group)
    ::
        %v2
      ``group-ui-2+(group-ui:v9:group:v11:gc u.net-group)
    ::
        %v3
      ``group-ui-3+(group-ui:group:v11:gc u.net-group)
    ==
  ::
      ::  deprecated
      [%x %groups ship=@ name=@ rest=*]
    $(pole [%x %v0 %ui %groups ship.pole name.pole rest.pole])
  ::
      [%u %groups ship=@ name=@ ~]
    =+  ship=(slav %p ship.pole)
    ``loob+(~(has by groups) [ship name.pole])
  ::
      [%x ver=?(%v1 %v2) %foreigns ~]
    ?-    ver.pole
        %v1
      =/  foreigns-8=foreigns:v8:gv
        (~(run by foreigns) v8:foreign:v10:gc)
      ``foreigns-1+foreigns-8
    ::
        %v2
      =/  foreigns-10=foreigns:v10:gv  foreigns
      ``foreigns-2+foreigns-10
    ==
  ::
      [%x ver=?(%v1 %v2) %foreigns ship=@ name=@ ~]
    =+  ship=(slav %p ship.pole)
    =/  =flag:g  [ship name.pole]
    ?~  far=(~(get by foreigns) flag)  [~ ~]
    ?-    ver.pole
        %v1
      ``foreign-1+(v8:foreign:v10:gc u.far)
    ::
        %v2
      ``foreign-2+`foreign:v10:gv`u.far
    ==
  ==
  ++  changes
    |=  since=time
    ~>  %spin.['changes']
    ^-  (map flag:v11:gv [net:v11:gv group:v11:gv])
    %-  ~(gas by *(map flag:v11:gv [net:v11:gv group:v11:gv]))
    %+  murn  ~(tap in groups)
    |=  [=flag:g =net:g =group:g]
    ^-  (unit [flag:v11:gv [net:v11:gv group:v11:gv]])
    =/  fresh=?
      %+  lth  since
      ?-  -.net
        %sub  time.net
        %pub  key:(fall (ram:log-on:g log.net) [key=now.bowl ~])
      ==
    ?.  fresh  ~
    ::  callers drop the seats, after counting them
    ::
    `[flag net group]
  --
::
++  agent
  |=  [=(pole knot) =sign:agent:gall]
  ~>  %spin.['agent']
  ^+  cor
  ~|  `wire`pole
  ?+    pole  ~|(bad-agent-take+pole !!)
      [%~.~ %venter *]
    =/  vres  (on-agent:ve pole sign)
    ?-    -.vres
        %pass  cor
        %done
      =.  reqs  st.vres
      (emit-venter cards.vres)
    ::
        %fact
      ?.  =(%group-venter-response-1 p.cage.vres)
        cor
      =+  !<(res=[id=request-id:venter body=venter-body] q.cage.vres)
      =/  acc  (accept:ve dock.vres id.res)
      ?:  ?=(%pass -.acc)  cor
      =.  reqs  st.acc
      =.  cor  (emit-venter cards.acc)
      (venter-finish our.bowl id.res body.res &)
    ==
  ::
      ~   cor
      [%epic ~]  cor
      [%logs ~]  cor
      [%groups ~]  cor
      [%activity %submit *]  cor
  ::
      [%server %groups ship=@ name=@ rest=*]
    =+  ship=(slav %p ship.pole)
    ::  ignore responses after group has been deleted
    ::
    ?:  ?&  !(~(has by groups) ship name.pole)
            ?|  &(?=(%poke-ack -.sign) ?=([%invite %revoke ship=@ ~] rest.pole))
                &(?=(%poke-ack -.sign) ?=([%invite %send ship=@ ~] rest.pole))
            ==
        ==
      cor
    se-abet:(se-agent:(se-abed:se-core ship name.pole) rest.pole sign)
  ::
      [%groups ship=@ name=@ rest=*]
    =/  =ship  (slav %p ship.pole)
    ::  ignore responses after we have left the group
    ::
    ?:  ?&  !(~(has by groups) ship name.pole)
            ?|  ?=(%kick -.sign)
              ::
                ?=([%command %leave *] rest.pole)
                ?=([%command %delete *] rest.pole)
                ?=([%leave-channels ~] rest.pole)
                ?=([%invite %revoke @ ~] rest.pole)
                ?=([%invite %send @ ~] rest.pole)
            ==
        ==
      cor
    go-abet:(go-agent:(go-abed:go-core ship name.pole) rest.pole sign)
  ::
      [%foreigns %index ship=@ ~]
    =+  ship=(slav %p ship.pole)
    fi-abet:(fi-take-index:fi-core ship sign)
  ::
      [%foreigns ship=@ name=@ rest=*]
    =/  ship  (slav %p ship.pole)
    ::  ignore responses after foreign group has been deleted
    ::
    ?:  ?&  !(~(has by foreigns) ship name.pole)
            ?|  ?=(%kick -.sign)
              ::
                ?=([%command %leave ~] rest.pole)
            ==
        ==
      cor
    fi-abet:(fi-agent:(fi-abed:fi-core ship name.pole) rest.pole sign)
    ::
      ::  requested a channel preview
      [%channels app=@ ship=@ name=@ %preview ~]
    =+  ship=(slav %p ship.pole)
    =/  =nest:g  [app.pole ship name.pole]
    (take-channel-preview nest sign)
  ::
      [%channels ~]
    (take-channels sign)
  ::
    [%channels %command ~]  cor
  ::
    [%channels %perms ~]  cor
  ::
      [%contacts ~]
    (take-contacts sign)
  ::
    ::  deprecated
    [%gangs *]  cor
  ::
    ::  deprecated
    [%helm *]  cor
  ::
      ::  deprecated
      [%chan app=@ ship=@ name=@ rest=*]
    ::  we got a sign on this old-style channel preview wire,
    ::  likely indicating the last breath of a lingering preview sub.
    ::  we could clean up but probably don't need to. no-op.
    ::
    ~&  [%groups-stale-preview `wire`pole -.sign]
    (~(tell l ~) %info 'sign on old wire' >[wire=`wire`pole sign=-.sign]< ~)
  ==
::  +take-channel-preview: handel channels preview response
::
++  take-channel-preview
  |=  [=nest:g =sign:agent:gall]
  ^+  cor
  ?+    -.sign  ~|(take-channel-preview+-.sign !!)
      %kick
    =/  path-1=path
      /v1/channels/[p.nest]/(scot %p p.q.nest)/[q.q.nest]/preview
    (emit %give %kick ~[path-1] ~)
  ::
      %watch-ack
    ?~  p.sign  cor
    (fail:l %error ~['channel preview request failed'] u.p.sign)
  ::
      %fact
    ::  we use the same subscription path for client and agent subscriptions.
    ::  here we only process the most recent mark coming from the
    ::  channel host.
    ::
    ?.  =(p.cage.sign %channel-preview-1)  cor
    =+  !<(=channel-preview:v7:gv q.cage.sign)
    (give-channel-preview %v1 channel-preview)
  ==
::  +give-channel-preview: give channel preview to subscribers
::
++  give-channel-preview
  |=  [ver=?(%v1) =channel-preview:g]
  ^+  cor
  =*  nest  nest.channel-preview
  ::  v1
  ::
  =/  preview-7=channel-preview:v7:gv  channel-preview
  =/  path-1=path
    /v1/channels/[p.nest]/(scot %p p.q.nest)/[q.q.nest]/preview
  =.  cor  (emit %give %fact ~[path-1] channel-preview-1+preview-7)
  =.  cor  (emit %give %kick ~[path-1] ~)
  cor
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
    (emit-venter cards.vres)
  ::
      [%~.~ %cancel-retry rest=*]  cor
  ::
      [%~.~ %retry rest=*]
    =^  caz=(list card:agent:gall)  subs
      (~(handle-wakeup s [subs bowl]) pole)
    (emil (turn caz unsafe:guard))
  ::
      :: initialize .active-channels in $group
      ::
      [%load %active-channels ~]
    ::  backfill .channels-index, which subscribers did not fill from the
    ::  channels a group arrived with. a group's own channels win over
    ::  an entry left pointing elsewhere.
    ::
    =.  channels-index
      %+  roll  ~(tap by groups)
      |=  [[=flag:g =net:g =group:g] =_channels-index]
      (~(uni by channels-index) (channels-index-of flag group))
    =.  groups
      %-  ~(run by groups)
      |=  [=net:g =group:g]
      =/  nests
        ~(tap in ~(key by channels.group))
      :-  net
      %_  group  active-channels
        %-  silt
        %+  skim  nests
        |=  =nest:g
        (is-joined nest)
      ==
    cor
  ::
      ::  v6 -> v7 migrate .foreigns
      [%load %v7 %foreigns ~]
    ::  refresh preview for each foreign group
    ::
    =.  cor
      %+  roll  ~(tap in ~(key by foreigns))
      |=  [=flag:g =_cor]
      =/  fc  (fi-abed:fi-core:cor flag)
      fi-abet:(fi-safe-preview:fc |)
    ::  for each group join in progress:
    ::  %ask: we have requested an entry, repeat the request.
    ::  %join: we have poked to join the group, repeat the request
    ::         if an invitation is present. otherwise set error.
    ::  %watch: we have issued a watch to the group. there should already
    ::          be a group entry. if there is, resubscribe. if there is
    ::          not, set error.
    ::  %leave: do nothing
    ::  %done: do nothing
    ::  %error: do nothing
    ::
    %+  roll  ~(tap by foreigns)
    |=  [[=flag:g far=foreign:g] =_cor]
    ?~  progress.far  cor
    ?:  ?=(?(%done %leave %error) u.progress.far)  cor
    =*  fc  (fi-abed:fi-core:cor flag)
    ::
    =.  cor  fi-abet:fi-cancel:fc
    =<  fi-abet
    ?-    u.progress.far
      %ask  (fi-ask:fc ~)
    ::
        %join
      ?~  invites.far  fi-error:fc
      (fi-join:fc token.i.invites.far)
    ::
        %watch
      ?.  (~(has by groups) flag)
        ::  group is not found
        fi-error:fc
      =.  cor
        go-abet:(go-safe-sub:(go-abed:go-core:cor flag) |)
      ::NB  cor has changed, we need to resolve +fi-core anew
      (fi-abed:fc flag)
    ==
  ::
      ::  v6 -> v7 migrate each .groups
      ::
      [%load %v7 %admissions ~]
    ::  host: send an invite to each ship on the pending list in
    ::  .admissions.$group.
    ::
    ::
    %+  roll  ~(tap by groups)
    |=  [[=flag:g [=net:g =group:g]] =_cor]
    ?.  ?=(%pub -.net)  cor
    =<  se-abet
    %-  se-compat-send-invites:(se-abed:se-core:cor flag)
    ~(key by pending.admissions.group)
  ::
      ::  v6 -> v7 migrate invitations
      ::
      ::  some ships might be behind at the time of migration.
      ::  we give them a chance to update and resend an invitation
      ::
      [%server host=@ name=@ %invite %retry ship=@ retry=@ delay=@ ~]
    =+  host=(slav %p host.pole)
    =+  name=name.pole
    =/  =flag:g  [host name]
    ?.  (~(has by groups) flag)  cor
    =/  ship=@p    (slav %p ship.pole)
    =/  retry=@ud  (slav %ud retry.pole)
    =/  delay=@dr  (slav %dr delay.pole)
    ?:  =(0 retry)  cor
    ?:  (can-poke:neg bowl ship %groups)
      =<  se-abet
      (se-send-invites:(se-abed:se-core flag) (sy ship ~))
    =.  retry  (dec retry)
    =.  delay  (mul 2 delay)
    =/  =wire  ^~
      %+  weld  /server/(scot %p our.bowl)/[q.flag]
      /invite/retry/(scot %p ship)/(scot %ud retry)/(scot %dr delay)
    (emit [%pass wire %arvo %b %wait (add now.bowl delay)])
  ::
      ::  v6 -> v7 migrate group subscriptions
      ::
      ::  the group updates subscription path has changed,
      ::  so we must re-subscribe on the new path post load.
      ::
      [%load %v7 %subscriptions ~]
    inflate-io
  ::
      ::  delete expired token
      ::
      [%server %groups ship=@ name=@ %tokens token=@uv %expire ~]
    ?>  ?=([%behn %wake ~] sign)
    =+  ship=(slav %p ship.pole)
    =/  =flag:g  [ship name.pole]
    =/  =token:g  (slav %uv token.pole)
    se-abet:(se-expire-token:(se-abed:se-core flag) token)
  ::
      ::  v9 -> v10
      ::
      ::  fix overwritten groups.
      ::
      ::  there was a bug which caused groups hosted on the same group host
      ::  to be overwritten in certain situations. we fix this surely by detecting
      ::  any groups hosted at the same ship and performing a full resync.
      ::
      [%load %fix-duplicate-groups ~]
    =|  hosts=(map ship ?)
    ::  detect ships hosting multiple groups
    ::
    =+  flags=~(tap in ~(key by groups))
    =.  hosts
      %+  roll  flags
      |=  [=flag:g =_hosts]
      =+  net-group=(~(got by groups) flag)
      =*  net  -.net-group
      ?.  ?=(%sub -.net)  hosts
      ?:  (~(has by hosts) p.flag)
        (~(put by hosts) p.flag &)
      (~(put by hosts) p.flag |)
    %-  ~(rep by hosts)
    |=  [[=ship many=?] =_cor]
    ?.  many  cor
    =/  groups=(list flag:g)
      (skim flags |=(=flag:g =(p.flag ship)))
    ::
    %+  roll  groups
    |=  [=flag:g =_cor]
    =.  cor  (tell:l:cor %info leaf+"Restoring group {<flag>}" ~)
    go-abet:(go-restart-updates:(go-abed:go-core:cor flag) ~)
  ==
::  +safe-watch: safely watch a subscription path
::
::  nb: this will not resubscribe if the subscription is
::  still in the state, despite a leave card that might be in the
::  queue.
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
::  +eager-leave: eagerly unsubscribe from a path
::
::  deletes the subscription entry from wex.bowl
::  to enable a subsequent safe-watch and cancels
::  a possible resubscription timer.
::
++  eager-leave
  |=  [=wire =dock]
  ~>  %spin.['eager-leave']
  ^+  cor
  =.  wex.bowl  (~(del by wex.bowl) wire dock)
  =^  caz=(list card:agent:gall)  subs
    (~(unsubscribe s [subs bowl]) wire dock)
  (emil (turn caz unsafe:guard))
::
++  watch-channels
  (safe-watch /channels [our.bowl %channels] /v1)
::
++  update-active-channel
  |=  [=flag:g =nest:g joined=?]
  ^+  cor
  ?~  net-group=(~(get by groups) flag)  cor
  =/  [=net:g =group:g]  u.net-group
  ?:  =(joined (~(has in active-channels.group) nest))  cor
  =.  active-channels.group
    ?:  joined
      (~(put in active-channels.group) nest)
    (~(del in active-channels.group) nest)
  =.  groups  (~(put by groups) flag net group)
  =/  r-groups-10=r-groups:v10:gv  [flag [%active-channel nest joined]]
  =.  cor  (give %fact ~[/v2/groups] group-response-2+r-groups-10)
  =/  r-groups-11=r-groups:v11:gv  [flag [%active-channel nest joined]]
  (give %fact ~[/v3/groups] group-response-3+r-groups-11)
::
++  take-channels
  |=  =sign:agent:gall
  ~>  %spin.['take-channels']
  ?+    -.sign  cor
  ::
      %kick
    (watch-channels &)
  ::
      %fact
    ?.  =(%channel-response-2 p.cage.sign)  cor
    =+  !<(=r-channels:v7:dv q.cage.sign)
    =*  rc  r-channel.r-channels
    ?+    -.rc  cor
        %create
      (update-active-channel group.perm.rc nest.r-channels &)
    ::
        %join
      (update-active-channel group.rc nest.r-channels &)
    ::
        %leave
      ?~  flag=(~(get by channels-index) nest.r-channels)
        cor
      (update-active-channel u.flag nest.r-channels |)
    ==
  ==
::
++  watch-contacts
  (safe-watch /contacts [our.bowl %contacts] /v1/news)
::  +take-contacts: get favourite group previews for a contact
::
++  take-contacts
  |=  =sign:agent:gall
  ~>  %spin.['take-contacts']
  ^+  cor
  ?+  -.sign  cor
      %kick
    (watch-contacts &)
  ::
      %watch-ack
    cor
  ::
      %fact
    =+  !<(=response:t q.cage.sign)
    ?.  ?=(%peer -.response)  cor
    =/  groups=(unit (set $>(%flag value:t)))
      (~(ges cy:t con.response) groups+%flag)
    ?:  |(?=(~ groups) =(~ u.groups))  cor  ::TMI
    %+  roll  ~(tap in u.groups)
    |=  [val=value:t =_cor]
    ?>  ?=(%flag -.val)
    fi-abet:(fi-watch:(fi-abed:fi-core:cor p.val) %v1 /preview)
  ==
::  +server-invites-timer: periodically prune expired tokens
++  server-tokens-timer  ~d1
::
++  set-timer
  |=  [=wire when=@da]
  ~>  %spin.['set-timer']
  ^-  card
  [%pass wire %arvo %b %wait when]
::
++  from-self  =(our src):bowl
::  +se-core: group server core
::
++  size-limit  256.000  :: 256KB
++  se-core
  |_  [=flag:g group-log=log:g =group:g gone=_|]
  ::
  +*  ad   admissions.group
      log  ~(. l `'se-core')
  ::
  ++  se-core  .
  ++  emit  |=(=card se-core(cor cor(cards [card cards])))
  ++  give  |=(=gift:guard (emit %give gift))
  ::  +se-abed: init
  ::
  ++  se-abed
    |=  =flag:g
    ~>  %spin.['se-abed']
    ^+  se-core
    ?>  =(p.flag our.bowl)
    ~|  flag=flag
    =+  gru=(~(get by groups) flag)
    ?~  gru  ~|(%se-abed-group-not-found !!)
    =/  [=net:g =group:g]  u.gru
    ?>  ?=(%pub -.net)
    se-core(flag flag, group-log log.net, group group)
  ::  +se-abet: final
  ::
  ++  se-abet
    ^+  cor
    ?>  =(p.flag our.bowl)
    =?  se-core  gone
      (se-update [%delete ~])
    ::  if the group is about to be deleted, this our only
    ::  chance to trigger +go-core update.
    ::
    =?  cor  gone
      ::NB  this fires even if we are not self-subscribed
      go-abet:(go-u-group:(go-abed:go-core flag) now.bowl %delete ~)
    ::  make sure we clean up a possible leftover foreigns entry
    ::  when the group is deleted.
    ::
    =?  foreigns  gone  (~(del by foreigns) flag)
    %_  cor  groups
      ?:  gone
        (~(del by groups) flag)
      (~(put by groups) flag [%pub group-log] group)
    ==

  ::  +se-area: group base path
  ++  se-area  `path`/server/groups/(scot %p p.flag)/[q.flag]
  ::  +se-sub-path: group updates path
  ++  se-sub-path  `path`(weld se-area /updates)
  ::
  ++  se-subscription-paths
    ~>  %spin.['se-subscription-paths']
    ^-  (list path)
    %+  skim  ~(tap in (~(gas in *(set path)) (turn ~(val by sup.bowl) tail)))
    |=  =path
    =((scag ^~((lent se-sub-path)) path) se-sub-path)
  ::
  ++  se-admin-subscription-paths
    ~>  %spin.['se-admin-subscription-paths']
    ^-  (list path)
    %+  skim  ~(tap in (~(gas in *(set path)) (turn ~(val by sup.bowl) tail)))
    |=  =path
    =*  sub-len  ^~((lent se-sub-path))
    ?.  =((scag sub-len path) se-sub-path)  |
    =/  rest=^path  (slag sub-len path)
    ?.  ?=([ship=@ time=@ ~] rest)  |
    =/  ship  (slav %p i.rest)
    ::XX cache this with ~+?
    (se-is-admin ship)
  ::
  ++  se-ships-subscription-paths
    |=  ships=(list ship)
    ~>  %spin.['se-ships-subscription-paths']
    %+  skim  ~(tap in (~(gas in *(set path)) (turn ~(val by sup.bowl) tail)))
    |=  =path
    =*  sub-len  ^~((lent se-sub-path))
    ?.  =((scag sub-len path) se-sub-path)  |
    =.  path  (slag ^~((lent se-sub-path)) path)
    ?.  ?=([ship=@ time=@ ~] path)  |
    ?=(^ (find [(slav %p i.path)]~ ships))
  ::  +se-update: record and send group update
  ::
  ++  se-update
    |=  =u-group:g
    ~>  %spin.['se-update']
    ^+  se-core
    =/  time
      |-
      =/  update  (get:log-on:g group-log now.bowl)
      ?~  update  now.bowl
      $(now.bowl `@da`(add now.bowl ^~((div ~s1 (bex 16)))))
    =/  =update:g  [time u-group]
    =.  group-log  (put:log-on:g group-log update)
    (se-give-update update)
  ::  +se-pass: server cards core
  ::
  ++  se-pass
    |%
    ++  send-invite
      |=  [=ship =invite:v9:gv]
      ~>  %spin.['send-invite']
      =/  =wire  (weld se-area /invite/send/(scot %p ship))
      =/  =a-foreigns:v9:gv
        [%invite invite]
      [%pass wire %agent [ship dap.bowl] %poke group-foreign-2+a-foreigns]
    ++  send-old-invite
      |=  [=ship =invite:v7:gv]
      ~>  %spin.['send-old-invite']
      =/  =wire  (weld se-area /invite/send/(scot %p ship)/old)
      =/  =a-foreigns:v7:gv
        [%invite invite]
      [%pass wire %agent [ship dap.bowl] %poke group-foreign-1+a-foreigns]
    ++  revoke-invite
      |=  [=ship tok=(unit token:g)]
      ~>  %spin.['revoke-invite']
      =/  =wire  (weld se-area /invite/revoke/(scot %p ship))
      =/  =a-foreigns:v9:gv  [%revoke flag tok]
      [%pass wire %agent [ship dap.bowl] %poke group-foreign-2+a-foreigns]
    ++  reject-ask
      |=  =ship
      ~>  %spin.['reject-ask']
      =/  =wire  (weld se-area /ask/reject/(scot %p ship))
      =/  =a-foreigns:v9:gv  [%reject flag]
      [%pass wire %agent [ship dap.bowl] %poke group-foreign-2+a-foreigns]
    --
  ::  +se-is-joined: check if the ship has already joined the group
  ::
  ++  se-is-joined
    |=  =ship
    ~>  %spin.['se-is-joined']
    ^-  ?
    ?~  seat=(~(get by seats.group) ship)  |
    ?:  =(*@da joined.u.seat)  |
    &
  ::  +se-is-admin: check whethert the ship has admin rights
  ::
  ++  se-is-admin
    |=  =ship
    ~>  %spin.['se-is-admin']
    ^-  ?
    ?:  =(ship p.flag)  &
    ?~  seat=(~(get by seats.group) ship)  |
    !=(~ (~(int in roles.u.seat) admins.group))
  ::  +se-admins: the set of members with admin rights
  ::
  ++  se-admins
    =-  (~(put in -) our.bowl)
    %+  roll  ~(tap by seats.group)
    |=  [[who=ship =seat:g] out=(set ship)]
    ?:  =(~ (~(int in roles.seat) admins.group))
      out
    (~(put in out) who)
 ::
 ++  se-is-banned
    |=  =ship
    ~>  %spin.['se-is-banned']
    ?:  =(our.bowl ship)  |
    =*  banned  banned.admissions.group
    ?|  (~(has in ships.banned) ship)
        ?&  !(se-is-admin ship)
            (~(has in ranks.banned) (clan:title ship))
        ==
    ==
  ::  +se-channel-hosts: set of ships hosting a group channel
  ::
  ++  se-channel-hosts
    ~>  %spin.['se-channel-hosts']
    ^-  (set ship)
    %-  ~(gas in *(set ship))
    %+  turn
      ~(tap by channels.group)
    |=  [=nest:g *]
    p.q.nest
  ::  +se-is-member: check whether the ship has a seat
  ::
  ++  se-is-member  ~(has by seats.group)
  ::  +se-give-update: send an update to subscribers
  ::
  ++  se-give-update
    |=  =update:g
    ~>  %spin.['se-give-update']
    ^+  se-core
    ::  update subscribers: either everyone
    ::  or admins only.
    ::
    =/  paths
      ?:  (se-is-admin-update u-group.update)
        se-admin-subscription-paths
      se-subscription-paths
    ?:  =(~ paths)  se-core
    (give %fact paths group-update+update)
  ::  +se-c-create: create a group
  ::
  ++  se-c-create
    |=  [=flag:g create=create-group:g]
    ~>  %spin.['se-c-create']
    ?>  from-self
    ?>  ((sane %tas) name.create)
    ?>  (lte (met 3 (jam create)) size-limit)
    =.  cor  (tell:l %info leaf+"se-c-create {<flag>} create={<create>}" ~)
    =/  =flag:g  [our.bowl name.create]
    =/  =admissions:g
      %*  .  *admissions:g
        privacy  privacy.create
        banned   banned.create
      ==
    =/  =group:g
      %*  .  *group:g
        meta  meta.create
        admissions  admissions
      ==
    =.  roles.group
      %+  ~(put by roles.group)  %admin
      ^-  role:g
      =;  meta=data:meta
        [meta ~]
      :*  'Admin'
          'Admins can add and remove channels and edit metadata'
          ''
          ''
      ==
    =.  admins.group  (~(put in admins.group) %admin)
    =.  sections.group
      %+  ~(put by sections.group)  %default
      ^-  section:g
      :-  ['Sectionless' '' '' '']
      %+  murn  (sort ~(tap by channels.group) aor)
      |=  [=nest:g =channel:g]
      ^-  (unit nest:g)
      ?.  =(section.channel %default)
        ~
      `nest
    =.  section-order.group  (~(push of section-order.group) %default)
    ::TODO now that we have pending ships, we should add members
    ::     to the pending list rather than artificially creating their
    ::     seats.
    ::
    ::  populate group members and their roles
    ::
    ::  TODO  this should use +se-c-seat to create new seats
    ::        so that any new logic implemented there is also
    ::        executed at the group creation. likewise, to populate the roles
    ::        we should use +se-c-role.
    ::
    =.  group
      %+  roll  ~(tap by members.create)
      |=  [[=ship roles=(set role-id:g)] =_group]
      =/  =seat:g  (~(gut by seats.group) ship *seat:g)
      =.  joined.seat  now.bowl
      =.  roles.seat  roles
      =.  seats.group  (~(put by seats.group) ship seat)
      =.  roles.group
        %-  ~(gas by roles.group)
        %+  turn  ~(tap in roles)
        |=  =role-id:g
        [role-id (~(gut by roles.group) role-id *role:g)]
      group
    ::  populate the admin seat. nb this must follow group member
    ::  seats population above, otherwise the group host might lose the
    ::  admin role.
    ::
    =/  =seat:g  (~(gut by seats.group) our.bowl *seat:g)
    =.  roles.seat  (~(put in roles.seat) %admin)
    =.  seats.group  (~(put by seats.group) our.bowl seat)
    ::
    =.  groups  (~(put by groups) flag [%pub *log:g] group)
    =+  se-core=(se-abed flag)
    =.  se-core  (se-update:se-core [%create group])
    (se-send-invites:se-core ~(key by members.create))
  ::  +se-c-delete: delete the group
  ::
  ++  se-c-delete
    ^+  se-core
    =.  channels-index
      %+  roll  ~(tap in ~(key by channels.group))
      |=  [=nest:g =_channels-index]
      (~(del by channels-index) nest)
    ::  revoke all invitations
    ::
    =.  se-core
      %+  roll  ~(tap by invited.ad)
      |=  [[=ship [at=@da tok=(unit token:g)]] =_se-core]
      =+  status=(read-status:neg bowl [ship dap.bowl])
      ?:  ?=(%clash status)  se-core
      (emit:se-core (revoke-invite:se-pass ship tok))
    se-core(gone &)
  ::  +se-join: handle group join request
  ::
  ::  a ship can join the group if she has a valid token.
  ::  for a public group no token is required for entry.
  ::  a private or secret group requires a valid token issued by
  ::  the group host. a ship already holding a seat, given to her by
  ::  an admin, needs no token.
  ::
  ::  a banned ship can not enter the group.
  ::
  ::  re-joining the group, or joining with a seat given at group
  ::  creation, spends the ship's tokens. the existing seat is
  ::  updated only if there are tokens to spend.
  ::
  ++  se-c-join
    |=  tok=(unit token:g)
    ~>  %spin.['se-c-join']
    ^+  se-core
    =^  access=?  ad
      (se-admit src.bowl tok)
    ~|  %se-c-join-access-denied
    ?>  access
    =.  invited.ad  (~(del by invited.ad) src.bowl)
    ::  the seat update must precede the token deletions, so that
    ::  admins prune their invited lists before revoking invites.
    ::  a ship already holding a joined seat, from group creation or
    ::  an earlier join, gets her seat updated all the same when
    ::  personal tokens are about to be spent. without any, her
    ::  join is vacuous.
    ::
    =/  spends=?
      %+  lien  ~(tap by tokens.ad)
      |=  [* meta=token-meta:g]
      ?&  ?=(%personal -.scheme.meta)
          =(src.bowl ship.scheme.meta)
      ==
    =?  se-core  |(!(se-is-joined src.bowl) spends)
      (se-c-seat (sy src.bowl ~) [%add ~])
    (se-spend-tokens src.bowl tok)
  ::  +se-spend-tokens: delete the tokens spent by a joining .ship
  ::
  ::  every personal token issued to the ship is spent, whoever
  ::  issued it. a limited token is spent by its last claim.
  ::
  ++  se-spend-tokens
    |=  [=ship tok=(unit token:g)]
    ~>  %spin.['se-spend-tokens']
    ^+  se-core
    =.  se-core
      %+  roll  ~(tap by tokens.ad)
      |=  [[=token:g meta=token-meta:g] =_se-core]
      ?.  ?&  ?=(%personal -.scheme.meta)
              =(ship ship.scheme.meta)
          ==
        se-core
      +:(se-c-entry-token:se-core %del token)
    ?~  tok  se-core
    =+  meta=(~(get by tokens.ad) u.tok)
    ?~  meta  se-core
    ?.  ?&  ?=(%limited -.scheme.u.meta)
            =(0 count.scheme.u.meta)
        ==
      se-core
    +:(se-c-entry-token %del u.tok)
  ::  +se-c-ask: handle a group ask request
  ::
  ::  a ship can request to join the group. for a public group,
  ::  the request is automatically approved. for a private group,
  ::  the request is visible to admins, who can then approve or deny.
  ::  denying an ask request does not result in the ship ban.
  ::
  ::  if a user has already joined the group, the ask request is vacuous.
  ::
  ++  se-c-ask
    |=  story=(unit story:s:g) ::XX something is messed up with story imports
    ~>  %spin.['se-c-ask']
    ^+  se-core
    ?<  ?=(%secret privacy.ad)
    ?>  (lte (met 3 (jam story)) size-limit)
    =/  joined=?  (se-is-joined src.bowl)
    ?:  joined  se-core
    ?:  ?=(%public privacy.ad)
      ::  public group: wait until we receive the ask watch
      se-core
    ::  private group: record in requests
    ::
    =.  requests.ad  (~(put by requests.ad) src.bowl [now.bowl story])
    (se-update %entry %ask [%add src.bowl now.bowl story])
  ::  +se-c-leave: handle a group leave request
  ::
  ::  a client is considered registered by the group host
  ::  in the following cases:
  ::  (1) he has already joined group,
  ::  (2) he is in the process of joining the group and has registered a seat,
  ::  (3) he has a record in the requests set.
  ::  (4) he has a record in the pending set.
  ::
  ::  if the client then wishes to forfeit that registration,
  ::  he can issue a group leave request. the group host then:
  ::  1. removes all channels hosted by the client and subsequently
  ::     deletes the client's seat and kicks any outstanding group subscriptions.
  ::     the host also cleans up the pending and request records.
  ::     (this is handled in +se-c-seat.)
  ::  2. deletes the client's ask request and kicks
  ::     any outstanding ask subscriptions.
  ::  3. delete the client's pending record.
  ::
  ++  se-c-leave
    ^+  se-core
    ::  delete the seat of the leaving member, unless he is the host
    ::
    ?:  &((~(has by seats.group) src.bowl) !=(p.flag src.bowl))
      =.  se-core
        %+  roll  ~(tap by channels.group)
        |=  [[=nest:g *] =_se-core]
        ?.  =(p.q.nest src.bowl)  se-core
        (se-c-channel:se-core nest %del ~)
      (se-c-seat (sy src.bowl ~) [%del ~])
    =?  se-core  (~(has by pending.ad) src.bowl)
      =.  pending.ad  (~(del by pending.ad) src.bowl)
      (se-update %entry %pending %del (sy src.bowl ~))
    =?  se-core  (~(has by requests.ad) src.bowl)
      =.  requests.ad  (~(del by requests.ad) src.bowl)
      =.  se-core  (se-update %entry %ask %del (sy src.bowl ~))
      (give %kick ~[(weld se-area /ask/(scot %p src.bowl))] ~)
    se-core
  ::  +se-admit: verify and register .ship entry with .token
  ::
  ++  se-admit
    |=  [=ship tok=(unit token:g)]
    ~>  %spin.['se-admit']
    ^-  [? _ad]
    =*  deny   [| ad]
    ?:  =(p.flag ship)  [& ad]
    ?:  (se-is-banned ship)  deny
    ?:  (se-is-member ship)  [& ad]
    ?:  &(=(~ tok) ?=(%public privacy.ad))
      [& ad]
    ::XX  this is a special case to enable robust v6 -> v7 migration
    ::    of private group invitations. the shut cordon pending set
    ::    is migrated, but at the time of migration of the group host
    ::    the recipient might not have updated yet, thus the newly minted
    ::    invitation is going to be lost. the recipient will
    ::    subsequently attempt to join the group with an empty token, which we allow
    ::    here, but only if the user is in the pending set. once the migration
    ::    sets in the network this should be removed.
    ::
    ?:  &(=(~ tok) (~(has by pending.ad) ship))
      [& ad]
    ?~  tok  deny
    ::TODO referrals
    =/  meta=(unit token-meta:g)  (~(get by tokens.ad) u.tok)
    ?~  meta  deny
    ?:  (gth now.bowl expiry.u.meta)  deny
    ?-    -.scheme.u.meta
      %forever  [& ad]
    ::
        %limited
      ?.  (gth count.scheme.u.meta 0)  deny
      =/  =claim-scheme:g  [%limited (dec count.scheme.u.meta)]
      :-  &
      %_  ad  tokens
        (~(put by tokens.ad) u.tok u.meta(scheme claim-scheme))
      ==
    ::
        %personal
      ?.  =(ship ship.scheme.u.meta)  deny
      [& ad]
    ==
  ::  +se-c-group: execute the group command
  ::
  ++  se-c-group
    |=  =c-group:g
    ~>  %spin.['se-c-group']
    ^+  se-core
    ::TODO  commands that change permissions/seats should re-evaluate
    ::      subscriptions, and kick subscriptions from people that are
    ::      no longer allowed.
    ::
    =*  se-src-is-admin   (se-is-admin src.bowl)
    =*  se-src-is-member  (se-is-member src.bowl)
    ::
    ?-    -.c-group
        %meta
      ?>  se-src-is-admin
      ?>  (lte (met 3 (jam meta.c-group)) size-limit)
      ?:  =(meta.group meta.c-group)  se-core
      =.  meta.group  meta.c-group
      (se-update %meta meta.group)
    ::
        %blob
      ?>  se-src-is-admin
      ?>  (lte (met 3 (jam blob.c-group)) size-limit)
      ?:  =(blob.group blob.c-group)  se-core
      =.  blob.group  blob.c-group
      (se-update %blob blob.group)
    ::
        %entry
      ?>  se-src-is-admin
      (se-c-entry c-entry.c-group)
    ::
        %seat
      ?>  se-src-is-admin
      (se-c-seat [ships c-seat]:c-group)
    ::
        %role
      ?>  se-src-is-admin
      (se-c-role [roles c-role]:c-group)
    ::
        %channel
      ?>  se-src-is-admin
      (se-c-channel [nest c-channel]:c-group)
    ::
        %section
      ?>  se-src-is-admin
      (se-c-section [section-id c-section]:c-group)
    ::
        %section-order
      ?>  se-src-is-admin
      (se-c-section-order order.c-group)
    ::
        %flag-content
      ?>  se-src-is-member
      (se-c-flag-content [nest plan src]:c-group)
    ::
        %delete
      ?>  from-self
      se-c-delete
  ==
  ::  +se-c-entry: execute an entry command
  ::
  ++  se-c-entry
    |=  =c-entry:g
    ~>  %spin.['se-c-entry']
    ^+  se-core
    ?-  -.c-entry
      %privacy  (se-c-entry-privacy privacy.c-entry)
      %ban      (se-c-entry-ban c-ban.c-entry)
      %token    +:(se-c-entry-token c-token.c-entry)
      %pending  (se-c-entry-pending [ships c-pending]:c-entry)
      %ask      (se-c-entry-ask [ships c-ask]:c-entry)
    ==
  ::  +se-c-entry-privacy: execute a privacy command
  ::
  ++  se-c-entry-privacy
    |=  =privacy:g
    ~>  %spin.['se-c-entry-privacy']
    ^+  se-core
    =.  privacy.ad  privacy
    (se-update [%entry %privacy privacy])
  ::  +se-c-entry-ban: execute an entry ban command
  ::
  ::  the entry ban command is used to forbid a ship or a class of
  ::  ships of specified rank from joining the group, requesting to join
  ::  the group, or executing any commands on the group host.
  ::
  ::  the ship and rank blacklists do not affect the group host.
  ::  it is forbidden to execute any $c-ban commands that affect
  ::  the group host in any way.
  ::
  ::  the rank blacklist does not affect admins. it is illegal
  ::  for an admin to execute a $c-ban command that affects
  ::  another admin ship.
  ::
  ::
  ++  se-c-entry-ban
    |=  =c-ban:g
    ~>  %spin.['se-c-entry-ban']
    ^+  se-core
    ::  disallow operations affecting the host
    ?<  ?|  ?&  ?=(?(%add-ships %del-ships) -.c-ban)
                (~(has in ships.c-ban) our.bowl)
            ==
            ?&  ?=(%set -.c-ban)
                (~(has in ships.c-ban) our.bowl)
            ==
        ==
    ::  disallow operations on admins unless executed by the host
    ?>  ?|  =(p.flag src.bowl)
        ?!  ?|  ?&  ?=(?(%add-ships %del-ships) -.c-ban)
                !=(~ (~(int in se-admins) ships.c-ban))
                ==
                ?&  ?=(%set -.c-ban)
                    !=(~ (~(int in se-admins) ships.c-ban))
                ==
            ==
        ==
    =*  banned  banned.ad
    ?-    -.c-ban
        %set
      =.  ships.banned  ships.c-ban
      =.  ranks.banned  ranks.c-ban
      =.  se-core  se-enforce-banned
      (se-update [%entry %ban %set [ships ranks]:c-ban])
    ::
        %add-ships
      =.  ships.banned
        (~(uni in ships.banned) ships.c-ban)
      =.  se-core  se-enforce-banned
      (se-update [%entry %ban %add-ships ships.c-ban])
    ::
        %del-ships
      =.  ships.banned
        (~(dif in ships.banned) ships.c-ban)
      (se-update [%entry %ban %del-ships ships.c-ban])
    ::
        %add-ranks
      =.  ranks.banned
        (~(uni in ranks.banned) ranks.c-ban)
      =.  se-core  se-enforce-banned
      (se-update [%entry %ban %add-ranks ranks.c-ban])
    ::
        %del-ranks
      =.  ranks.banned
        (~(dif in ranks.banned) ranks.c-ban)
      (se-update [%entry %ban %del-ranks ranks.c-ban])
    ==
  ::  +se-enforce-banned: enforce bans
  ::
  ::  when the banned list has been updated, we must make sure
  ::  it comes into effect. in particular, we must:
  ::  1. delete and kick banned group members
  ::  2. deny outstanding ask requests
  ::  3. deny pending requests
  ::  4. prune the invited list and revoke invites
  ::  5. delete any personal tokens issued for banned ships
  ::
  ++  se-enforce-banned
    ^+  se-core
    ::  delete banned members
    ::
    =/  del-ships=(set ship)
      %+  roll  ~(tap in ~(key by seats.group))
      |=  [=ship ships=(set ship)]
      ?.  (se-is-banned ship)  ships
      (~(put in ships) ship)
    =?  se-core  !=(~ del-ships)
      (se-c-seat del-ships [%del ~])
    ::  deny ask requests
    ::
    =/  ask-ships=(set ship)
      %+  roll  ~(tap in ~(key by requests.ad))
      |=  [=ship ships=(set ship)]
      ?.  (se-is-banned ship)  ships
      (~(put in ships) ship)
    =?  se-core  !=(~ ask-ships)
      (se-c-entry-ask ask-ships %deny)
    ::  prune pending requests
    ::
    =/  pending-ships=(set ship)
      %+  roll  ~(tap in ~(key by pending.ad))
      |=  [=ship ships=(set ship)]
      ?.  (se-is-banned ship)  ships
      (~(put in ships) ship)
    =?  se-core  !=(~ pending-ships)
      (se-c-entry-pending pending-ships %del ~)
    ::  prune the invited list and revoke invites
    ::
    =.  se-core
      %+  roll  ~(tap by invited.ad)
      |=  [[=ship *] =_se-core]
      ?.  (se-is-banned:se-core ship)  se-core
      (se-revoke-invite:se-core ship)
    ::  delete any personal tokens issued for banned ships
    ::
    =.  se-core
      %+  roll  ~(tap by tokens.ad)
      |=  [[=token:g meta=token-meta:g] =_se-core]
      ?.  ?&  ?=(%personal -.scheme.meta)
              (se-is-banned:se-core ship.scheme.meta)
          ==
        se-core
      +:(se-c-entry-token:se-core %del token)
    se-core
  ::  +se-c-entry-token: execute an entry token command
  ::
  ++  se-c-entry-token
    |=  =c-token:g
    ~>  %spin.['se-c-entry-token']
    ^-  [(unit token:g) _se-core]
    ?-    -.c-token
        %add
      =*  c-token-add  c-token-add.c-token
      ~|  %se-c-entry-token-no-claims
      ?<  ?=([%limited %0] scheme.c-token-add)
      =/  =token:g
        |-
        =+  i=(end 7 (shas %entry-token eny.bowl))
        ?.  (~(has by tokens.ad) i)  i
        $(eny.bowl +(eny.bowl))
      =/  =token-meta:g
        =,  c-token-add
        :*  scheme
            (add now.bowl (fall expiry ~d365))
            label
        ==
      =.  se-core
        =/  =wire  (weld se-area /tokens/(scot %uv token)/expire)
        (emit (set-timer wire expiry.token-meta))
      ::TODO implement referrals
      :: =?  referrals.ad  referral.c-token-add
      ::   (~(put ju referrals.ad) src.bowl)
      ::
      =.  tokens.ad
        (~(put by tokens.ad) token token-meta)
      :-  `token
      (se-update [%entry %token %add token token-meta])
    ::
        %del
      =/  meta=token-meta:g  (~(got by tokens.ad) token.c-token)
      =.  tokens.ad
        (~(del by tokens.ad) token.c-token)
      =.  se-core  (se-revoke-token-invites token.c-token meta)
      :-  ~
      (se-update [%entry %token %del token.c-token])
    ==
  ::  +se-expire-token: delete an expired token
  ::
  ++  se-expire-token
    |=  =token:g
    ~>  %spin.['se-expire-token']
    ^+  se-core
    ?.  (~(has by tokens.ad) token)  se-core
    +:(se-c-entry-token %del token)
  ::  +se-revoke-token-invites: revoke any invites associated with a token
  ::
  ++  se-revoke-token-invites
    |=  [=token:g meta=token-meta:g]
    ~>  %spin.['se-revoke-token-invites']
    ^+  se-core
    ::  a personal token can only be carried by its owner's invite
    ::
    ?:  ?=(%personal -.scheme.meta)
      =/  owner  ship.scheme.meta
      =/  invited  (~(get by invited.ad) owner)
      ?~  invited  se-core
      ?.  =(`token token.u.invited)  se-core
      =.  invited.ad  (~(del by invited.ad) owner)
      (emit (revoke-invite:se-pass owner `token))
    %+  roll  ~(tap by invited.ad)
    |=  [[=ship [at=@da tok=(unit token:g)]] =_se-core]
    ?~  tok  se-core
    ?.  =(u.tok token)  se-core
    =.  invited.admissions.group.se-core
      (~(del by invited.admissions.group.se-core) ship)
    (emit:se-core (revoke-invite:se-pass:se-core ship tok))
  ::  +se-prune-tokens: delete any expired tokens and revoke invites
  ::
  ::
  ++  se-prune-tokens
    ^+  se-core
    %+  roll  ~(tap by tokens.ad)
    |=  [[=token:g meta=token-meta:g] =_se-core]
    ?.  (gte now.bowl expiry.meta)  se-core
    +:(se-c-entry-token:se-core %del token)
  ::  +se-c-entry-pending: add or delete ships from the pending set
  ::
  ::  a ship can be granted entry to the group by virtue of its record
  ::  in the pending ships set. the pending set allows for pre-assigning
  ::  member roles that are assigned when the ship joins the group.
  ::
  ::  currently, if a ship is in the pending set, it is granted entry with an
  ::  empty token - see the logic and comment in +se-admit. this is to
  ::  enable better compatibility with old groups.
  ::
  ::  if a ship is added to the pending list but is already recorded
  ::  in the requests list, her request is first approved. nonetheless,
  ::  we still send an invitation to be robust against requesters losing
  ::  the ask subscription. TODO is that even possible?
  ::
  ::  a ship that is banned can not be added to the pending list.
  ::
  ++  se-c-entry-pending
    |=  [ships=(set ship) =c-pending:g]
    ~>  %spin.['se-c-entry-pending']
    ^+  se-core
    ?<  ?&  ?=(%add -.c-pending)
            (~(any in ships) se-is-banned)
        ==
    ?-    -.c-pending
        %add
      =.  ad
        %+  roll  ~(tap in ships)
        |=  [=ship =_ad]
        =/  roles=(set role-id:g)
          (~(gut by pending.ad) ship *(set role-id:g))
        =.  pending.ad
          (~(put by pending.ad) ship (~(uni in roles) roles.c-pending))
        ad
      ::  approve outstanding ask requests for pending ships
      =.  se-core  (se-c-entry-ask ships %approve)
      =.  se-core  (se-send-invites ships)
      (se-update [%entry %pending %add ships roles.c-pending])
    ::
        %edit
      =.  pending.ad
        %+  roll  ~(tap in ships)
        |=  [=ship =_pending.ad]
        =/  roles=(unit (set role-id:g))
          (~(get by pending) ship)
        ?~  roles  pending
        (~(put by pending) ship roles.c-pending)
      (se-update [%entry %pending %add ships roles.c-pending])
    ::
        %del
      =.  se-core
        %+  roll  ~(tap in ships)
        |=  [=ship =_se-core]
        =.  se-core
          (se-revoke-invite:se-core ship)
        =.  pending.admissions.group.se-core
          (~(del by pending.admissions.group.se-core) ship)
        se-core
      (se-update [%entry %pending %del ships])
    ==
  ::  +se-c-entry-ask: approve or deny a set of ask request
  ::
  ::  an admin can approve or deny ask requests.
  ::
  ::  if a request is approved the host issues
  ::  an access token to the requester.
  ::
  ::  if a request is denied the host kicks the requester
  ::  and deletes the request.
  ::
  ::
  ++  se-c-entry-ask
    |=  [ships=(set ship) c-ask=?(%approve %deny)]
    ~>  %spin.['se-c-entry-ask']
    ^+  se-core
    =/  request-ships=(set ship)  ~(key by requests.ad)
    ?-    c-ask
        %approve
      =/  reqs=(set ship)
        (~(int in ~(key by requests.ad)) ships)
      ?:  =(~ reqs)  se-core
      =.  se-core
        %+  roll  ~(tap in reqs)
        |=  [=ship =_se-core]
        =.  requests.admissions.group.se-core
          (~(del by requests.admissions.group.se-core) ship)
        =^  tok=(unit token:g)  se-core
          (se-c-entry-token:se-core %add [personal+ship ~ ~ |])
        =/  =rail  group-token+tok
        =/  =path  (weld se-area /ask/(scot %p ship))
        =.  se-core
          (give:se-core %fact ~[path] rail)
        (give:se-core %kick ~[path] ~)
      (se-update [%entry %ask %del reqs])
    ::
        %deny
      =/  reqs=(set ship)
        (~(int in ~(key by requests.ad)) ships)
      ?:  =(~ reqs)  se-core
      =.  se-core
        %+  roll  ~(tap in reqs)
        |=  [=ship =_se-core]
        =.  requests.admissions.group.se-core
          (~(del by requests.admissions.group.se-core) ship)
        =?  se-core  (can-poke:neg bowl ship %groups)
          (emit:se-core (reject-ask:se-pass ship))
        (give:se-core %kick ~[(weld se-area /ask/(scot %p ship))] ~)
      (se-update [%entry %ask %del reqs])
    ==
  ::  +se-c-seat: execute a seat command
  ::
  ::  seats are used to manage group membership.
  ::  seats can be created in two ways: when a user joins
  ::  the group or when group members are manually added
  ::  by a group admin.
  ::
  ::  the case of a user join can be detected by verifying
  ::  that the ship set contains only the ship originating
  ::  the request. the joined time for a user join is .now.bowl.
  ::
  ::  group seats can also be added manually by a group admin. this
  ::  is indended only as an escape hatch - pre-populating group
  ::  members should be done using the %pending variant of $c-entry.
  ::
  ::
  ++  se-c-seat
    |=  [ships=(set ship) =c-seat:g]
    ~>  %spin.['se-c-seat']
    ^+  se-core
    =/  user-join  =(ships (sy src.bowl ~))
    ::
    ?-    -.c-seat
        %add
      =.  seats.group
        %-  ~(uni by seats.group)
        %-  malt
        ^-  (list [ship seat:g])
        %+  turn  ~(tap in ships)
        |=  =ship
        ::  ships added by admins have default joined time
        =/  joined  ?:(user-join now.bowl *time)
        :-  ship
        %*(. (~(gut by seats.group) ship *seat:g) joined joined)
      ::
      =.  se-core
        ::  create a seat for each ship.
        ::
        ::  we first delete the ship from requests.
        ::  next, we check whether the ship has pre-assigned
        ::  roles in .pending.ad, use those, and remove the ship
        ::  from the pending set. finally, a new seat is created.
        ::  the roles set of the seat is a union of existing and
        ::  pre-assigned roles.
        ::
        %+  roll  ~(tap in ships)
        |=  [=ship =_se-core]
        =*  ad  admissions.group.se-core
        ::TODO kick from /ask sub
        =.  requests.ad
          (~(del by requests.ad) ship)
        =/  roles  (~(get by pending.ad) ship)
        =?  pending.ad  ?=(^ roles)
          (~(del by pending.ad) ship)
        =+  seat=(~(got by seats.group.se-core) ship)
        =?  roles.seat  ?=(^ roles)
          (~(uni in roles.seat) u.roles)
        =.  seats.group.se-core
          (~(put by seats.group.se-core) ship seat)
        (se-update:se-core %seat (sy ship ~) [%add seat])
      ::  send invites to manually added ships
      ::
      =?  se-core  !user-join  (se-send-invites ships)
      se-core
    ::
        %del
      ~|  %se-c-seat-delete-channel-host
      ?<  ?|  (~(has in ships) our.bowl)
              !=(~ (~(int in ships) se-channel-hosts))
          ==
      ::  clean up ask and pending record
      ::
      =.  pending.ad
        %-  ~(rep in ships)
        |=  [=ship =_pending.ad]
        (~(del by pending) ship)
      ::TODO kick from /ask  sub
      =.  requests.ad
        %-  ~(rep in ships)
        |=  [=ship =_requests.ad]
        (~(del by requests) ship)
      ::TODO if any of the ships was pending and invited,
      ::     cancel their tokens.
      ::
      =.  seats.group
        %-  ~(rep in ships)
        |=  [=ship =_seats.group]
        (~(del by seats) ship)
      ::  kick out deleted members from /updates subscription
      ::
      =/  kicks
        %+  roll  ~(tap by sup.bowl)
        |=  [[* [=ship =path]] paths=(list path)]
        ?.  (~(has in ships) ship)  paths
        ?.  ?=([%server %groups ship=@ name=@ %updates time=@ ~] path)
          paths
        [path paths]
      ::  nb: we send seat deletion update before kicking,
      ::  so that deleted members will not attempt to re-establish
      ::  the subscription.
      ::
      =?  se-core  !=(~ kicks)  (emit [%give %kick kicks ~])
      (se-update %seat ships [%del ~])
    ::
        %add-roles
      =.  roles.c-seat
        (~(int in ~(key by roles.group)) roles.c-seat)
      ?:  =(~ roles.c-seat)  se-core
      ::  add roles to seats and determine the set of new admins
      ::
      =^  new-admins  seats.group
        %-  ~(rep in ships)
        |=  [=ship new-admins=(list ship) =_seats.group]
        =+  seat=(~(got by seats) ship)
        =/  new-admin=?
          &(!(se-is-admin ship) !=(~ (~(int in admins.group) roles.c-seat)))
        =.  seat
          seat(roles (~(uni in roles.seat) roles.c-seat))
        :_  (~(put by seats) ship seat)
        ?.  new-admin  new-admins
        [ship new-admins]
      =.  se-core  (se-update %seat ships [%add-roles roles.c-seat])
      ?:  =(~ new-admins)  se-core
      ::  when a ship acquires admin rights it receives the full view of
      ::  the group, including information restricted to admins.
      ::
      =+  paths=(se-ships-subscription-paths new-admins)
      ?:  =(~ paths)  se-core
      =/  time
        ?~  update=(ram:log-on:g group-log)  now.bowl
        -.u.update
      =/  gr=group:g  group
      ::  clear local state for the update
      ::
      =.  invited.admissions.gr  ~
      =.  active-channels.gr     ~
      =/  =update:g  [time %create gr]
      (give %fact paths group-update+update)
    ::
        %del-roles
      =.  seats.group
        %-  ~(rep in ships)
        |=  [=ship =_seats.group]
        =+  seat=(~(got by seats) ship)
        =.  seat
          seat(roles (~(dif in roles.seat) roles.c-seat))
        (~(put by seats) ship seat)
      (se-update:se-core %seat ships [%del-roles roles.c-seat])
    ==
  ::  +se-send-invites: invite ships
  ::
  ++  se-send-invites
    |=  ships=(set ship)
    ~>  %spin.['se-send-invites']
    ^+  se-core
    %+  roll  ~(tap in ships)
    |=  [=ship =_se-core]
    =/  =wire  (weld se-area /invite/send/(scot %p ship))
    =^  tok=(unit token:g)  se-core
      ?:  ?=(%public privacy.ad)
        [~ se-core]
      (se-c-entry-token:se-core [%add personal+ship ~ ~ |])
    =/  =invite:g
        :*  flag
            now.bowl
            our.bowl
            tok
            ~  ::  note
            se-preview
            &  ::  valid
        ==
    (se-send-invite:se-core ship invite)
  ::  +se-send-invite: invite a ship with token
  ::
  ::  if a ship had been previously invited, we first
  ::  revoke the invite before sending a new one.
  ::
  ++  se-send-invite
    |=  [=ship =invite:g]
    ~>  %spin.['se-send-invite']
    ^+  se-core
    =.  se-core  (se-revoke-invite ship)
    =.  invited.ad
      (~(put by invited.ad) ship [now.bowl token.invite])
    (emit (send-invite:se-pass ship invite))
  ::  +se-revoke-invite: revoke a previously issued invite for a .ship
  ::
  ::  if the ship has been issued a personal invite, the token is
  ::  revoked.
  ++  se-revoke-invite
    |=  =ship
    ~>  %spin.['se-revoke-invite']
    ^+  se-core
    ::  delete from the ship from the invited list
    ::
    =+  invited=(~(get by invited.ad) ship)
    =.  invited.ad  (~(del by invited.ad) ship)
    ::  revoke invitation if found
    ::
    ?~  invited  se-core
    =*  token  token.u.invited
    =.  se-core  (emit (revoke-invite:se-pass ship token))
    ::  delete personal token if found
    ::
    ?~  token  se-core
    =+  token-meta=(~(get by tokens.ad) u.token)
    =?  se-core  &(?=(^ token-meta) ?=(%personal -.scheme.u.token-meta))
      +:(se-c-entry-token %del u.token)
    se-core
  ::  +se-compat-send-invites: send invites in compatible manner
  ::
  ::  if a ship is in sync, we send the invitation as usual.
  ::  if a ship is behind, we schedule a retry with a number
  ::  of trials and increasing delay time.
  ::
  ++  se-compat-send-invites
    |=  ships=(set ship)
    ~>  %spin.['se-compat-send-invites']
    =^  ivl=(list ship)  se-core
      %+  roll  ~(tap in ships)
      |=  [=ship ivl=(list ship) =_se-core]
      ?.  (can-poke:neg bowl ship %groups)
        =.  se-core
          (emit:se-core (unsafe:guard (initiate:neg [ship dap.bowl])))
        ::  retry .retry times with doubling .delay
        ::
        =+  delay=~h1
        =+  retry=8
        =/  =wire  ^~
          %+  weld  /server/(scot %p our.bowl)/[q.flag]
          /invite/retry/(scot %p ship)/(scot %ud retry)/(scot %dr delay)
        :-  ivl
        (emit:se-core [%pass wire %arvo %b %wait (add now.bowl delay)])
      :-  [ship ivl]
      se-core
    ?:  =(~ ivl)  se-core
    (se-send-invites (sy ivl))
  ::  +se-c-role: execute a role command
  ::
  ::  roles determine member permissions. there are currently
  ::  three kinds of permissions in groups:
  ::
  ::  1. permission to read a channel, stored in .readers in a $channel
  ::  2. permission to write to a channel, stored in the channels agent
  ::  3. admin permissions to manage the group, stored in .admins in a $group
  ::
  ::  these permissions do not affect the group host, who always
  ::  possesses full power to access and administer the group.
  ::
  ::  only the group host can change the set of admin roles.
  ::
  ++  se-c-role
    |=  [roles=(set role-id:g) =c-role:g]
    ~>  %spin.['se-c-role']
    ^+  se-core
    ::  forbid duplicate roles
    ?<  ?&  ?=(%add -.c-role)
            =(roles (~(int in ~(key by roles.group)) roles))
        ==
    ::  forbid anyone but the group host to change admin roles
    ?<  ?&  !=(p.flag src.bowl)
            ?=(?(%set-admin %del-admin) -.c-role)
        ==
    ?-    -.c-role
        %add
      =/  =role:g
        [meta.c-role ~]
      =.  roles.group
        %-  ~(rep in roles)
        |=  [=role-id:g =_roles.group]
        (~(put by roles) role-id role)
      (se-update %role roles [%add meta.c-role])
    ::
        %edit
      =.  roles.group
        %-  ~(rep in roles)
        |=  [=role-id:g =_roles.group]
        =+  role=(~(got by roles) role-id)
        =.  role  role(meta meta.c-role)
        (~(put by roles) role-id role)
      (se-update %role roles [%edit meta.c-role])
    ::
        %del
      =.  roles.group
        %-  ~(rep in roles)
        |=  [=role-id:g =_roles.group]
        (~(del by roles) role-id)
      =.  seats.group
        %-  ~(urn by seats.group)
        |=  [* =seat:g]
        seat(roles (~(dif in roles.seat) roles))
      ::  remove roles from channels
      ::
      =/  channels  ~(tap by channels.group)
      =.  se-core
        |-
        ?~  channels  se-core
        =*  next  $(channels t.channels)
        =/  [=nest:g =channel:g]  i.channels
        ::  repair readers as needed
        =.  se-core  (se-channel-del-roles nest roles)
        next
      (se-update %role roles [%del ~])
    ::
        %set-admin
      =/  new-admins=(list ship)
        %+  roll  ~(tap by seats.group)
        |=  [[=ship =seat:g] new-admins=(list ship)]
        ?.  ?&  !(se-is-admin ship)
                !=(~ (~(int in roles.seat) roles))
            ==
          new-admins
        [ship new-admins]
      =.  admins.group  (~(uni in admins.group) roles)
      =.  se-core  (se-update %role roles [%set-admin ~])
      =+  paths=(se-ships-subscription-paths new-admins)
      ?:  =(~ paths)  se-core
      =/  time
        ?~  update=(ram:log-on:g group-log)  now.bowl
        -.u.update
      =/  gr=group:g  group
      ::  clear local state
      ::
      =.  invited.admissions.gr  ~
      =.  active-channels.gr     ~
      =/  =update:g  [time %create gr]
      (give %fact paths group-update+update)
    ::
        %del-admin
      =.  admins.group  (~(dif in admins.group) roles)
      (se-update %role roles [%del-admin ~])
    ==
  ::  +se-c-channel: execute a channel command
  ::
  ++  se-c-channel
    |=  [=nest:g =c-channel:g]
    ~>  %spin.['se-c-channel']
    ^+  se-core
    =*  by-ch  ~(. by channels.group)
    =*  chan  channel.c-channel
    ::TODO the client should stop trying to add duplicate channels.
    ::     this should be an assertion, but is currently triggered on
    ::     wayfinding group creation.
    ::
    ?:  &(?=(%add -.c-channel) (has:by-ch nest))  se-core
    ?-    -.c-channel
        %add
      ?>  (lte (met 3 (jam chan)) size-limit)
      =.  added.chan  now.bowl
      =.  sections.group  (se-section-add-channel nest chan)
      =.  channels.group  (put:by-ch nest chan)
      =.  channels-index
        (~(put by channels-index) nest flag)
      (se-update %channel nest [%add chan])
    ::
        %edit
      ?>  (lte (met 3 (jam chan)) size-limit)
      =/  old=channel:g  (got:by-ch nest)
      ::  preserve original timestamp
      =.  added.chan  added.old
      =.  sections.group  (se-section-add-channel nest chan)
      =.  channels.group  (put:by-ch nest chan)
      (se-update %channel nest [%edit chan])
    ::
        %del
      =/  =channel:g   (got:by-ch nest)
      =.  sections.group
        ?.  (~(has by sections.group) section.channel)
          sections.group
        %+  ~(jab by sections.group)  section.channel
        |=(=section:g section(order (~(del of order.section) nest)))
      =.  channels.group  (del:by-ch nest)
      =.  channels-index
        (~(del by channels-index) nest)
      (se-update %channel nest [%del ~])
    ::
        %add-readers
      ::  forbid adding non-existent roles as readers
      ::
      ?>  =(~ (~(dif in roles.c-channel) ~(key by roles.group)))
      =/  =channel:g  (got:by-ch nest)
      =.  readers.channel  (~(uni in readers.channel) roles.c-channel)
      =.  channels.group  (put:by-ch nest channel)
      (se-update %channel nest [%add-readers roles.c-channel])
    ::
        %del-readers
      =.  se-core  (se-channel-del-roles nest roles.c-channel)
      (se-update %channel nest [%del-readers roles.c-channel])
    ::
        %section
      =/  =channel:g  (got:by-ch nest)
      ?>  (~(has by sections.group) section-id.c-channel)
      =.  sections.group
        %+  ~(jab by sections.group)  section.channel
        |=(=section:g section(order (~(del of order.section) nest)))
      =.  section.channel   section-id.c-channel
      =.  channels.group  (put:by-ch nest channel)
      =.  sections.group
        %+  ~(jab by sections.group)  section.channel
        |=(=section:g section(order (~(push of order.section) nest)))
      (se-update %channel nest [%section section-id.c-channel])
    ::
        %join
      =.  channels.group
        %+  ~(jab by channels.group)  nest
        |=  =channel:g
        channel(join join.c-channel)
      (se-update %channel nest [%join join.c-channel])
    ==
  ::  +se-channel-del-roles: remove roles from channel readers
  ::
  ++  se-channel-del-roles
    |=  [=nest:g roles=(set role-id:g)]
    ~>  %spin.['se-channel-del-roles']
    ^+  se-core
    =.  channels.group
      %+  ~(jab by channels.group)  nest
      |=  =channel:g
      channel(readers (~(dif in readers.channel) roles))
    se-core
  ::  +se-section-add-channel: add channel to section
  ::
  ++  se-section-add-channel
    |=  [=nest:g =channel:g]
    ~>  %spin.['se-section-add-channel']
    ^+  sections.group
    ?.  (~(has by sections.group) section.channel)
      sections.group
    %+  ~(jab by sections.group)  section.channel
    |=(=section:g section(order (~(push of order.section) nest)))
  ::  +se-c-section: execute a section command
  ::
  ++  se-c-section
    |=  [=section-id:g =c-section:g]
    ~>  %spin.['se-c-section']
    ^+  se-core
    ?-    -.c-section
        %add
      ?>  (lte (met 3 (jam meta.c-section)) size-limit)
      =/  =section:g  [meta.c-section ~]
      =.  sections.group  (~(put by sections.group) section-id section)
      =.  section-order.group  (~(push of section-order.group) section-id)
      (se-update %section section-id [%add meta.c-section])
    ::
        %edit
      ?>  (lte (met 3 (jam meta.c-section)) size-limit)
      =.  sections.group
        %+  ~(jab by sections.group)  section-id
        |=  =section:g
        section(meta meta.c-section)
      (se-update %section section-id [%edit meta.c-section])
    ::
        %del
      ?<  =(%default section-id)
      =.  sections.group
        (~(del by sections.group) section-id)
      =.  section-order.group
        (~(del of section-order.group) section-id)
      =.  channels.group
        %-  ~(run by channels.group)
        |=  =channel:g
        %_  channel  section
          ?:  =(section-id section.channel)
            %default
          section.channel
        ==
      (se-update %section section-id [%del ~])
    ::
        %move
      =.  section-order.group
        (~(into of section-order.group) idx.c-section section-id)
      (se-update %section section-id [%move idx.c-section])
    ::
        %move-nest
      ?.  (~(has by sections.group) section-id)  se-core
      =/  =section:g  (~(got by sections.group) section-id)
      ?.  (~(has of order.section) nest.c-section)  se-core
      =.  order.section
        (~(into of order.section) [idx nest]:c-section)
      =.  sections.group  (~(put by sections.group) section-id section)
      (se-update %section section-id [%move-nest [nest idx]:c-section])
    ::
        ::
        :: order channels in the section to achieve the target order
        %set
      ?~  section=(~(get by sections.group) section-id)
        se-core
      =*  order  order.c-section
      =.  order  (skim order ~(has by channels.group))
      ::  assign all channels in the target order to the section
      ::
      =.  se-core
        %+  roll  order
        |=  [=nest:g =_se-core]
        =+  chan=(~(got by channels.group) nest)
        ?:  =(section.chan section-id)  se-core
        (se-c-channel:se-core nest [%section section-id])
      ::  assign all channels not found in the target order
      ::  to the default section.
      ::
      =.  se-core
        %+  roll  order.u.section
        |=  [=nest:g =_se-core]
        ?:  (~(has of order) nest)  se-core
        (se-c-channel nest [%section %default])
      =.  sections.group
        %+  ~(put by sections.group)  section-id
        u.section(order order)
      (se-update [%section section-id %set order])
    ==
  ++  se-c-section-order
    |=  order=(list section-id:g)
    ~>  %spin.['se-c-section-order']
    =.  order
      (skim order ~(has by sections.group))
    =.  section-order.group  order
    (se-update [%section-order order])
  ++  se-c-flag-content
    |=  [=nest:g =plan:g src=ship]
    ~>  %spin.['se-c-flag-content']
    ^+  se-core
    =/  posts
      (~(gut by flagged-content.group) nest *(jug plan:g ship))
    =/  channel-flagged
      (~(put ju posts) plan src)
    =.  flagged-content.group
      (~(put by flagged-content.group) nest channel-flagged)
    (se-update %flag-content nest plan src)
  ::
  ++  se-watch
    |=  =path
    ~>  %spin.['se-watch']
    ^+  se-core
    ?+    path  ~|(se-watch-bad+path !!)
        ::  receive updates since .time
        ::
        [%updates ship=@ time=@ ~]
      =/  ship   (slav %p i.t.path)
      =/  time   (slav %da i.t.t.path)
      ?>  =(ship src.bowl)
      ?>  (se-is-member src.bowl)
      (se-watch-updates ship time)
    ::
      ::  fetch group preview
      ::
      [%preview rest=*]  (se-watch-preview t.path)
    ::
        ::  request token for a ship
        ::
        [%token ship=@ ~]
      =+  ship=(slav %p i.t.path)
      ?>  (se-is-admin src.bowl)
      (se-watch-token ship)
    ::
        ::  ask for access token
        ::
        [%ask ship=@ ~]
      =+  ship=(slav %p i.t.path)
      ?>  =(ship src.bowl)
      (se-watch-ask ship)
    ==
  ::
  ++  se-watch-updates
    |=  [=ship =@da]
    ~>  %spin.['se-watch-updates']
    ^+  se-core
    ::  for initial subscriptions, give a "flattened" log
    ::
    ?:  =(*@da da)
      ::  filter out admin data
      ::
      =/  gr=group:g
        ?:  (se-is-admin ship)  group
        ::  only admins receive state updates regarding
        ::  tokens, pending ships and requests.
        ::
        %_  group
          tokens.admissions    ~
          pending.admissions   ~
          requests.admissions  ~
        ==
      ::  clear local state
      ::
      =.  invited.admissions.gr  ~
      =.  active-channels.gr     ~
      (give %fact ~ group-log+`log:g`[now.bowl^[%create gr] ~ ~])
    ::
    =/  =log:g  (lot:log-on:g group-log `da ~)
    ::  filter out admin updates
    ::
    =?  log  !(se-is-admin ship)
      (se-log-exclude log se-is-admin-update)
    (give %fact ~ group-log+log)
  ::  +se-log-exclude: exclusively filter update log
  ::
  ++  se-log-exclude
    |=  [=log:g fit=$-(u-group:g ?)]
    ~>  %spin.['se-log-exclude']
    ^+  log
    %+  gas:log-on:g  *log:g
    %+  skip  (tap:log-on:g log)
    |=  [=time =u-group:g]
    (fit u-group)
  ::  +se-is-admin-u-group: check if group update is restricted
  ::
  ++  se-is-admin-update
    |=  =u-group:g
    ~>  %spin.['se-is-admin-update']
    ?+  u-group  |
      [%entry %token *]    &
      [%entry %pending *]  &
      [%entry %ask *]      &
    ==
  ::
  ::
  ++  se-watch-preview
    |=  =path
    ~>  %spin.['se-watch-preview']
    ^+  se-core
    =/  allow=?
      ?.  ?=(%secret privacy.ad)  &
      ::
      ?:  ?=(~ path)  |
      ?>  ?=([token=@ ~] path)
      =+  token=(slav %uv i.path)
      ::  TODO a secret group requires an access token.
      ::       for now, reject as in old %groups
      ::
      |
    =/  =preview-update:g
      ?.  allow  ~
      `se-preview
    =.  se-core
      (give %fact ~ group-preview-3+`preview-update:v7:gv`preview-update)
    (give %kick ~ ~)
  ::  +se-preview: the group preview
  ::
  ++  se-preview
    =,  group
    :*  flag
        meta
        now.bowl
        ~(wyt by seats)
        privacy.admissions
    ==
  ::  +se-watch-token: ask for a personal token for a ship
  ::
  ++  se-watch-token
    |=  =ship
    ~>  %spin.['se-watch-token']
    ^+  se-core
    :: prevent inviting banned
    =^  tok=(unit token:g)  se-core
      (se-c-entry-token %add [personal+ship ~ ~ &])
    =.  se-core  (give %fact ~ group-token+tok)
    (give %kick ~ ~)
  ::  +se-watch-ask: handle a group ask request
  ::
  ++  se-watch-ask
    |=  =ship
    ~>  %spin.['se-watch-ask']
    ^+  se-core
    ?.  =(%public privacy.ad)  ::TMI
      :: for a private group we wait until the request is approved
      se-core
    ::  for a public group we send back an null token
    ::
    =.  se-core  (give %fact ~ group-token+~)
    (give %kick ~ ~)
  ::  +se-agent: handle server signs
  ::
  ++  se-agent
    |=  [=wire =sign:agent:gall]
    ~>  %spin.['se-agent']
    ^+  se-core
    ?+    wire  ~|(se-agent-bad+wire !!)
        [%invite %send ship=@ ~]
      =/  ship=@p  (slav %p i.t.t.wire)
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  se-core
      =.  cor  
        %^  fail:l  %error
          ~[leaf+"failed to invite {<ship>}"] 
        u.p.sign
      se-core
    ::
        [%invite %revoke ship=@ ~]
      =+  ship=(slav %p i.t.t.wire)
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  se-core
      =.  cor
        %^  fail:l  %error
          ~[leaf+"failed to revoke invite for {<ship>}"]
        u.p.sign
      se-core
    ::
        [%ask %reject ship=@ ~]
      =+  ship=(slav %p i.t.t.wire)
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  se-core
      =.  cor
        %^  fail:l  %error
          ~[leaf+"failed to signal ask rejection to {<ship>}"]
        u.p.sign
      se-core
    ==
  --
::  +go-core: group client core
::
++  go-core
  |_  [=flag:g =net:g =group:g gone=_|]
  +*  ad   admissions.group
      log  ~(. l `'go-core')
  ::
  ++  go-core  .
  ++  emit  |=(=card go-core(cor cor(cards [card cards])))
  ::  +go-abed: init
  ::
  ++  go-abed
    |=  =flag:g
    ~>  %spin.['go-abed']
    ^+  go-core
    ~|  flag=flag
    =+  gru=(~(get by groups) flag)
    ?~  gru  ~|(%go-abed-group-not-found !!)
    =/  [=net:g =group:g]  u.gru
    go-core(flag flag, group group, net net)
  ::  +go-abet: final
  ::
  ++  go-abet
    ^+  cor
    =.  groups
      ?:  gone
        ?:  go-our-host  groups
        (~(del by groups) flag)
      (~(put by groups) flag net group)
    ?.  gone  cor
    =.  go-core  (go-response [%delete ~])
    =.  go-core  go-leave-subs
    cor
  ::  +go-area: group base path
  ++  go-area  `path`/groups/(scot %p p.flag)/[q.flag]
  ::  go-server-path: group server base path
  ++  go-server-path  `path`/server/groups/(scot %p p.flag)/[q.flag]
  ::  +go-sub-wire: group updates wire
  ++  go-sub-wire  `path`(weld go-area /updates)
  ::  +go-activity: notify about a group event
  ::
  ++  go-activity
    =,  v8:av
    |=  $=  concern
        $%  [%join =ship]
            [%kick =ship]
            [%flag-post key=message-key =nest:d group=flag:g]
            [%flag-reply key=message-key parent=message-key =nest:d group=flag:g]
            [%role =ship roles=(set role-id:g)]
            [%ask =ship]
        ==
    ^+  go-core
    =.  cor
      %-  submit-activity
      ^-  action
      =,  concern
      ::TODO port %activity to new %groups types
      :-  %add
      ?-  -.concern
        %ask   [%group-ask ^^flag ship]
        %join  [%group-join ^^flag ship]
        %kick  [%group-kick ^^flag ship]
        %role  [%group-role ^^flag ship (~(run in roles) |=(=role-id:g `sect:v0:gv`role-id))]
        %flag-post  [%flag-post key nest group]
        %flag-reply  [%flag-reply key parent nest group]
      ==
    go-core
  ::  +go-is-init: check if group is initialized
  ++  go-is-init  |(?=(%pub -.net) init.net)
  ::  +go-is-admin: check whether the ship has admin rights
  ::
  ++  go-is-admin
    |=  =ship
    ~>  %spin.['go-is-admin']
    ^-  ?
    ?:  =(ship p.flag)  &
    ?~   tea=(~(get by seats.group) ship)  |
    =*  seat  u.tea
    !=(~ (~(int in roles.seat) admins.group))
  ::  +go-is-banned: check whether the ship is banned
  ::
  ++  go-is-banned
    |=  =ship
    ~>  %spin.['go-is-banned']
    =*  banned  banned.admissions.group
    ?|  (~(has in ranks.banned) (clan:title ship))
        (~(has in ships.banned) ship)
    ==
  ::  go-our-host: check whether we are the host
  ::
  ++  go-our-host  ?=(%pub -.net)
  ::  +go-channel-hosts: set of ships hosting a group channel
  ::
  ++  go-channel-hosts
    ~>  %spin.['go-channel-hosts']
    ^-  (set ship)
    %-  ~(gas in *(set ship))
    %+  turn
      ~(tap by channels.group)
    |=  [=nest:g *]
    p.q.nest
  ::  +go-pass: cards core
  ::
  ++  go-pass
    |%
    ++  send-invite
      |=  [=ship =invite:v8:gv]
      ~>  %spin.['send-invite']
      =/  =wire  (weld go-area /invite/send/(scot %p ship))
      =/  =a-foreigns:v8:gv
        [%invite invite]
      [%pass wire %agent [ship dap.bowl] %poke group-foreign-2+a-foreigns]
    ++  send-old-invite
      |=  [=ship =invite:v7:gv]
      ~>  %spin.['send-old-invite']
      =/  =wire  (weld go-area /invite/send/(scot %p ship)/old)
      =/  =a-foreigns:v7:gv
        [%invite invite]
      [%pass wire %agent [ship dap.bowl] %poke group-foreign-1+a-foreigns]
    ++  revoke-invite
      |=  [=ship tok=(unit token:g)]
      ~>  %spin.['revoke-invite']
      =/  =wire  (weld go-area /invite/revoke/(scot %p ship))
      =/  =a-foreigns:v8:gv
        [%revoke flag tok]
      [%pass wire %agent [ship dap.bowl] %poke group-foreign-2+a-foreigns]
    ++  request-token
      |=  =ship
      ~>  %spin.['request-token']
      ^-  card
      =/  =wire  (weld go-area /invite/(scot %p ship)/token)
      =/  =dock  [p.flag server]
      =/  =path  (weld go-server-path /token/(scot %p ship))
      [%pass wire %agent dock %watch path]
    ::
    ++  leave-group
      ~>  %spin.['leave-group']
      ^-  card
      =/  =wire  (weld go-area /command/leave)
      =/  =dock  [p.flag server]
      [%pass wire %agent dock %poke group-command+`c-groups:g`[%leave flag]]
    ::
    ++  leave-channels
      |=  nests=(list nest:g)
      ~>  %spin.['leave-channels']
      ^-  (list card)
      %+  murn
          nests
      |=  nes=nest:g
      ^-  (unit card)
      =/  =wire  (snoc go-area %leave-channels)
      ?:  ?=(?(%chat %diary %heap) p.nes)
        =/  =dock  [our.bowl %channels]
        =/  action=a-channels:v9:dv  [%channel nes %leave ~]
        =/  =rail  channel-action-1+action
        `[%pass wire %agent dock %poke rail]
      ::  generic channel-host: the nest kind names the backing agent on our ship.
      ::
      =/  =dock  [our.bowl p.nes]
      =/  =rail  group-channel-leave+`channel-leave:g`[nes]
      `[%pass wire %agent dock %poke rail]
    ::
    ++  join-channels
      |=  nests=(list nest:g)
      ~>  %spin.['join-channels']
      ^-  (list card)
      %+  murn
          nests
      |=  nes=nest:g
      ^-  (unit card)
      =/  =wire  (snoc go-area %join-channels)
      ?:  ?=(?(%chat %diary %heap) p.nes)
        =/  =dock  [our.bowl %channels]
        =/  action=a-channels:v9:dv  [%channel nes %join flag]
        =/  =rail  channel-action-1+action
        `[%pass wire %agent dock %poke rail]
      ::  generic channel-host: the nest kind names the backing agent on our ship.
      ::
      =/  =dock  [our.bowl p.nes]
      =/  =rail  group-channel-join+`channel-join:g`[nes flag]
      `[%pass wire %agent dock %poke rail]
    ::
    ++  go-wake-members
      ~>  %spin.['go-wake-members']
      ^-  (list card)
      %+  turn
        ~(tap in (~(del in ~(key by seats.group)) our.bowl))
      |=  who=ship
      ^-  card
      =/  =wire  (snoc go-area %wake)
      =/  =rail  noun+[%group-wake flag]
      [%pass wire %agent [who dap.bowl] %poke rail]
    --
  ::  +go-has-sub: check if we are subscribed to the group
  ::
  ++  go-has-sub
    (~(has by wex.bowl) [(snoc go-area %updates) p.flag server])
  ::  +go-safe-sub: safely subscribe to the group for updates
  ::
  ++  go-safe-sub
    |=  delay=?
    ~>  %spin.['go-safe-sub']
    ^+  go-core
    =*  log  ~(. l `'group-join')
    ?:  go-has-sub  go-core
    =.  cor  (tell:log %dbug leaf+"+go-safe-sub subscribing to {<flag>}" ~)
    (go-start-updates delay)
  ::  +go-leave-subs: leave group subscriptions
  ::
  ++  go-leave-subs
    ^+  go-core
    =.  cor  (eager-leave go-sub-wire [p.flag dap.bowl])
    go-core
  ::  +go-start-updates: subscribe to the group for updates
  ::
  ++  go-start-updates
    |=  delay=?
    ~>  %spin.['go-start-updates']
    ^+  go-core
    =/  sub-time=@da
      ?:  ?=(%pub -.net)  *@da
      time.net
    =/  sub-path=path
      (weld go-server-path /updates/(scot %p our.bowl)/(scot:h136 %da sub-time))
    =.  cor
      %.  delay
      (safe-watch go-sub-wire [p.flag server] sub-path)
    go-core
  ::  +go-restart-updates: resubscribe to the group, fetching full state
  ::
  ::    call this when encountering inconsistent state that suggests we need
  ::    to get back in proper sync with the group host.
  ::
  ::    when .why is not null, the restart is considered abnormal and
  ::    logged as a critical error.
  ::
  ++  go-restart-updates
    |=  error=(unit @t)
    ~>  %spin.['go-restart-updates']
    ^+  go-core
    =.  cor  ?~  error  cor
      (~(tell l ~) %error 'fully restarting updates' u.error ~)
    =.  go-core   go-leave-subs
    ::  if this gets called on the group host, something is horribly wrong
    ::  and we should not mask over it by trying to clean it up: there's no
    ::  sane source to clean up from, anyway.
    ::
    ?<  ?=(%pub -.net)
    ::  since we are trying to re-establish group state from scratch,
    ::  consider it uninitialized.
    ::
    =.  net  [%sub *@da |]
    (go-start-updates &)
  ::  +go-lost-admin: adjust the group state when admin rights were revoked
  ::
  ++  go-lost-admin
    %_  go-core
        pending.admissions.group   ~
        requests.admissions.group  ~
    ==
  ::
  ::  +go-leave: leave the group and all channel subscriptions
  ::
  ++  go-leave
    |=  send-leave=?
    ~>  %spin.['go-leave']
    ^+  go-core
    =.  cor
      (submit-activity [%del %group flag])
    ::NOTE  we leave all channels, not just those that
    ::      are joined, as this is robust to bugs
    ::      in active channels tracking.
    ::
    =/  channels  ~(tap in ~(key by channels.group))
    =.  cor  (emil (leave-channels:go-pass channels))
    =.  channels-index
      %+  roll  ~(tap in ~(key by channels.group))
      |=  [=nest:g =_channels-index]
      (~(del by channels-index) nest)
    =?  cor  send-leave
      ?:  (can-poke:neg bowl [p.flag server])
        =.  go-core  (emit leave-group:go-pass)
        cor
      fi-abet:fi-mismatch-leave:(fi-abed:fi-core flag)
    ?:  go-our-host  go-core(gone &)
    ::  revoke all invitations
    ::
    =.  go-core
      %+  roll  ~(tap by invited.ad)
      |=  [[=ship [at=@da tok=(unit token:g)]] =_go-core]
      (go-pass-revoke:go-core ship tok)
    go-core(gone &)
  ::  +go-preview: generate the preview of the group
  ::
  ++  go-preview
    ~>  %spin.['go-preview']
    ^-  preview:v7:gv
    :*  flag
        meta.group
        now.bowl
        ~(wyt by seats.group)
        privacy.ad
    ==
  ::  +go-a-invite: send an invite
  ::
  ++  go-a-invite
    |=  [ships=(set ship) =a-invite:g]
    ~>  %spin.['go-a-invite']
    %+  roll
      ~(tap in ships)
    |=  [=ship =_go-core]
    ?:  =(ship src.bowl)  go-core
    ::TODO prevent inviting banned, here and in +se-core
    ?:  &(?=(~ token.a-invite) !?=(%public privacy.ad))
      ::  if we don't have a suitable token for a non-public group,
      ::  we are going to request it
      ::
      ::  TODO: this loses the note.a-invite.
      ::
      :: TODO: crash on non-admins trying to send invites for a secret or
      ::       private group
      ::
      =.  go-core  (emit:go-core (request-token:go-pass:go-core ship))
      go-core
    ::  a personal token is only sent to its owner
    ::
    =/  meta=(unit token-meta:g)
      ?~  token.a-invite  ~
      (~(get by tokens.ad) u.token.a-invite)
    ~|  %go-a-invite-not-token-owner
    ?<  ?&  ?=(^ meta)
            ?=(%personal -.scheme.u.meta)
            !=(ship ship.scheme.u.meta)
        ==
    =/  =invite:v8:gv
      :*  flag
          now.bowl
          our.bowl
          token.a-invite
          note.a-invite
          go-preview
          &  :: valid
      ==
    (go-send-invite:go-core ship invite)
  ::  +go-send-invite: invite a ship with token and record
  ::
  ::  if a ship had been previously invited, we first
  ::  revoke the invite before sending a new one.
  ::
  ++  go-send-invite
    |=  [=ship =invite:g]
    ~>  %spin.['go-send-invite']
    ^+  go-core
    =.  go-core  (go-revoke-invite ship)
    =.  invited.ad
      (~(put by invited.ad) ship [now.bowl token.invite])
    (emit (send-invite:go-pass ship invite))
  ::  +go-pass-revoke: tell a ship its invite is revoked, if it can hear it
  ::
  ::  lib negotiate crashes on a poke to a ship we know mismatches. most
  ::  revocations are sent while applying a group update, where a crash
  ::  closes the subscription and leaves us retrying the same update
  ::  forever. a mismatching ship could not act on the revocation anyway,
  ::  so we skip it.
  ::
  ++  go-pass-revoke
    |=  [=ship tok=(unit token:g)]
    ^+  go-core
    ?:  ?=(%clash (read-status:neg bowl [ship dap.bowl]))  go-core
    (emit (revoke-invite:go-pass ship tok))
  ::  +go-revoke-invite: revoke a previously issued invite
  ::
  ::  if the ship has been issued a personal invite, we
  ::  ask the group host to revoke it.
  ::
  ++  go-revoke-invite
    |=  =ship
    ~>  %spin.['go-revoke-invite']
    ^+  go-core
    =+  invited=(~(get by invited.ad) ship)
    =.  invited.ad  (~(del by invited.ad) ship)
    ::  revoke invitation if found
    ::
    ?~  invited  go-core
    =*  token  token.u.invited
    =.  go-core  (go-pass-revoke ship token)
    ::  request to delete personal token if found
    ::
    ?~  token  go-core
    =+  token-meta=(~(get by tokens.ad) u.token)
    =?  go-core  &(?=(^ token-meta) ?=(%personal -.scheme.u.token-meta))
      (go-send-command /command/entry %entry %token %del u.token)
    go-core
  ::  +go-a-group: execute group action
  ::
  ++  go-a-group
    |=  =a-group:g
    ~>  %spin.['go-a-group']
    ^+  go-core
    ?:  ?=(%navigation -.a-group)
      (go-a-navigation a-navigation.a-group)
    (go-send-command /command/[-.a-group] `c-group:g`a-group)
  ::  +go-send-command:  send command to the group host
  ::
  ++  go-send-command
    |=  [=wire =c-group:g]
    ~>  %spin.['go-send-command']
    ^+  go-core
    =/  =^wire  (weld go-area wire)
    =/  =rail  group-command+`c-groups:g`[%group flag c-group]
    (emit %pass wire %agent [p.flag server] %poke rail)
  ::  +go-send-request: send command to the group host, settling rid
  ::
  ::    a request is sent as one only to a host known to answer it, and on
  ::    the wire that command always goes out on. a host a release behind
  ::    gets the command it knows, and the request settles as soon as that
  ::    is sent.
  ::
  ++  go-send-request
    |=  [rid=request-id:venter =wire =c-group:g]
    ~>  %spin.['go-send-request']
    ^+  go-core
    =/  host=dock  [p.flag server]
    ?.  (answers:ve host)
      =.  cor  (venter-probe:(venter-finish our.bowl rid [%ok ~] &) host)
      (go-send-command wire c-group)
    =.  cor  (venter-await rid host)
    =/  =^wire  (snoc (weld go-area wire) (scot %uv rid))
    =/  =rail  [%group-venter-command-1 rid `c-groups:g`[%group flag c-group]]
    (emit %pass wire %agent host %poke rail)
  ::  +go-a-navigation: process navigation action
  ::
  ++  go-a-navigation
    |=  =a-navigation:g
    ~>  %spin.['go-a-navigation']
    ^+  go-core
    =*  sections  sections.a-navigation
    ::  update sections
    ::
    =.  go-core
      %+  roll  ~(tap by sections)
      |=  [[=section-id:g =section:g] =_go-core]
      =/  section-old
        (~(gut by sections.group) section-id *section:g)
      ::  create a section if it does not exist
      ::
      =+  exists=(~(has by sections.group) section-id)
      =?  go-core  !exists
        %+  go-send-command:go-core  /command/section
        [%section section-id %add meta.section]
      ::  update metadata
      ::
      =?  go-core  &(exists !=(meta.section-old meta.section))
        %+  go-send-command:go-core  /command/section
        [%section section-id %edit meta.section]
      %+  go-send-command:go-core  /command/section
      [%section section-id %set order.section]
    %+  go-send-command:go-core  /command/section-order
    [%section-order order.a-navigation]
  ::  +go-watch-channel-preview: handle channel preview request
  ::
  ++  go-watch-channel-preview
    |=  [ver=?(%v1) =nest:g]
    ?<  (go-is-banned src.bowl)
    =*  ship  p.q.nest
    ?>  =(ship our.bowl)
    =+  chan=(~(get by channels.group) nest)
    ?~  chan  ~|(go-watch-bad-channel-preview+nest !!)
    ?>  (go-can-read src.bowl u.chan)
    =/  =channel-preview:g
      :*  nest
          meta.u.chan
          go-preview
      ==
    ::NOTE we send out the fact on a subscription path,
    ::     rather than to present subscriber. however, given
    ::     that we always clean up the subscription by kicking,
    ::     these are equivalent.
    ::
    (give-channel-preview ver channel-preview)
  ::  +go-agent: handle group response
  ::
  ::  when adding a new response, always consider
  ::  whether the group ignore list in +agent needs to be updated.
  ::
  ++  go-agent
    |=  [=wire =sign:agent:gall]
    ~>  %spin.['go-agent']
    ^+  go-core
    ?+    wire  ~|(go-agent-bad+wire !!)
        ::  waked up subscribers after an import
        ::
        [%wake ~]
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  go-core
      =.  cor  (fail:l %error ~['failed subscriber wake'] u.p.sign)
      go-core
    ::
      [%updates ~]  (go-take-update sign)
    ::
        ::  poked group host with a command
        ::
        [%command cmd=@t ~]
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  go-core
      =.  cor  (fail:l %error ~[leaf+"group command {<cmd.i.t.wire>} failed"] u.p.sign)
      go-core
    ::
        [%command cmd=@t rid=@t ~]
      ?>  ?=(%poke-ack -.sign)
      =/  id=request-id:venter  (slav %uv i.t.t.wire)
      ?~  p.sign
        =.  reqs  (set-poke-status:ve id %acked)
        go-core
      =.  cor  (fail:l %error ~[leaf+"group command {<cmd.i.t.wire>} failed"] u.p.sign)
      =.  reqs  (set-poke-status:ve id %nacked)
      =.  cor  (venter-finish our.bowl id [%error %unknown 'command rejected by host'] &)
      go-core
    ::
        ::  invited a ship to the group
        ::
        [%invite %send ship=@ ~]
      =/  ship=@p  (slav %p i.t.t.wire)
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  go-core
      =.  cor  (fail:l %error ~[leaf+"failed to invite {<ship>}"] u.p.sign)
      go-core
    ::
        ::  revoked invitation
        ::
        [%invite %revoke ship=@ ~]
      =+  ship=(slav %p i.t.t.wire)
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  go-core
      =.  cor  (fail:l %error ~[leaf+"failed to revoke invite for {<ship>}"] u.p.sign)
      go-core
    ::
        ::  requested a personal invite token for a ship
        ::
        [%invite ship=@ %token ~]
      ~|  go-agent-bad-invite+-.sign
      ?+    -.sign  !!
        %kick       go-core  ::  single-shot watch
      ::
          %watch-ack
        ?~  p.sign  go-core
        =.  cor  (fail:l %error ~['failed invite token request'] u.p.sign)
        go-core
      ::
          %fact
        =*  cage  cage.sign
        ?>  ?=(%group-token p.cage)
        =+  !<(tok=(unit token:g) q.cage)
        =+  ship=(slav %p i.t.wire)
        (go-a-invite (sy ship ~) [tok ~])
      ==
    ::
        ::  joined or left channels
        ::
        [?(%join-channels %leave-channels) ~]
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  go-core
      ?-    i.wire
        ::
            %join-channels
          =.  cor  (fail:l %error ~['failed to join channels'] u.p.sign)
          go-core
        ::
            %leave-channels
          ::  this error is reported at a warning, not a failure level,
          ::  because we proactively leave all channels when leaving the
          ::  group.
          ::
          =.  cor  (fail:l %warn ~['failed to leave channels'] u.p.sign)
          go-core
      ==
    ==
  ::
  ++  go-take-update
    |=  =sign:agent:gall
    ~>  %spin.['go-take-update']
    ^+  go-core
    ?+   -.sign  ~|(go-take-update-bad+-.sign !!)
      %kick  (go-safe-sub &)
    ::
        %watch-ack
      =*  log  ~(. l `'group-join')
      =?  cor  (~(has by foreigns) flag)
        fi-abet:(fi-watched:(fi-abed:fi-core flag) p.sign)
      ?^  p.sign
        =.  cor  (fail:log %error ~['group watch failed'] u.p.sign)
        ::  set foreign error and leave the group if
        ::  it has not been initialized to allow re-joining.
        ::
        =.  cor  fi-abet:fi-error:(fi-abed:fi-core flag)
        ?.  &(?=(%sub -.net) init.net)
          (go-leave &)
        go-core
      go-core
    ::
        %fact
      =*  cage  cage.sign
      ?+  p.cage  ~|(go-take-update-bad-fact+p.cage !!)
        %group-log     (go-apply-log !<(log:g q.cage))
        %group-update  (go-u-group !<(update:g q.cage))
      ==
    ==
  ::  +go-apply-log: apply group log
  ::
  ++  go-apply-log
    |=  =log:g
    ~>  %spin.['go-apply-log']
    ?~  log  go-core
    =+  was-init=go-is-init
    =.  go-core
      %+  roll  (tap:log-on:g log)
      |=  [=update:g =_go-core]
      (go-u-group:go-core update)
    =?  net  ?=(%sub -.net)
      [%sub time.net &]
    =?  go-core  !was-init
      ::  initialize active-channels on group init
      ::
      =/  nests
        ~(tap in ~(key by channels.group))
      =?  active-channels.group  !=(~ nests)
        %-  silt
        %+  skim  nests
        |=  =nest:g
        (is-joined nest)
      (go-response [%create group])
    ::  join the channels upon initial group log,
    ::  if this group hadn't been initialized yet
    ::
    =/  readable-channels
      %-  ~(gas in *(set nest:g))
      %+  murn  ~(tap in channels.group)
      |=  [=nest:g =channel:g]
      ?.  (go-can-read our.bowl channel)  ~
      `nest
    =?  cor  !was-init
      (emil (join-channels:go-pass ~(tap in readable-channels)))
    go-core
  ::  +go-u-group: apply group update
  ::
  ++  go-u-group
    |=  =update:g
    ~>  %spin.['go-u-group']
    ^+  go-core
    ?:  ?&(?=(%sub -.net) (lth time.update time.net))
      =+  delta=`@dr`(sub time.net time.update)
      =.  cor
        %+  ~(tell l ~)  %error
        :~  'update out of order'
            leaf+"client: {<time.net>}, host: {<time.update>}, delta: {<delta>}"
        ==
      (go-restart-updates `'update out of order')
    =?  net  ?=(%sub -.net)
      ?>  (gte time.update time.net)
      [%sub time.update init.net]
    =*  u-group  u-group.update
    ?-  -.u-group
      %create         (go-u-create group.u-group)
      %meta           (go-u-meta data.u-group)
      %blob           (go-u-blob blob.u-group)
      %entry          (go-u-entry u-entry.u-group)
      %seat           (go-u-seat [ships u-seat]:u-group)
      %role           (go-u-role [roles u-role]:u-group)
      %channel        (go-u-channel [nest u-channel]:u-group)
      %section        (go-u-section [section-id u-section]:u-group)
      %section-order  (go-u-section-order order.u-group)
      %flag-content   (go-u-flag-content [nest plan src]:u-group)
      %delete         (go-leave |)
    ==
  ::  +go-u-create: apply initial update
  ::
  ++  go-u-create
    |=  gr=group:g
    ~>  %spin.['go-u-create']
    ^+  go-core
    ?:  go-our-host
      ::  use the full server state for sending the response
      (go-response %create group)
    ::
    ?>  ?=(%sub -.net)
    ::  update group while preserving local state
    ::
    =.  group
      %_  gr
        invited.admissions  invited.admissions.group
        active-channels     active-channels.group
      ==
    ::  a snapshot after a subscription restart carries no seat or
    ::  token events, so drop invites of ships that joined in the gap.
    ::
    =.  invited.ad
      %+  roll  ~(tap by invited.ad)
      |=  [[=ship *] =_invited.ad]
      ?~  seat=(~(get by seats.group) ship)  invited
      ?:  =(*@da joined.u.seat)  invited
      (~(del by invited) ship)
    ::  index the channels the group arrives with. +go-u-channel only
    ::  indexes channels added later, and a %channels %leave for a nest
    ::  missing from .channels-index is dropped, leaving it active here.
    ::
    =.  channels-index
      (~(uni by channels-index) (channels-index-of flag group))
    (go-response %create group)
  ::  +go-u-meta: apply meta update
  ::
  ++  go-u-meta
    |=  meta=data:meta
    ~>  %spin.['go-u-meta']
    ^+  go-core
    =.  go-core  (go-response [%meta meta])
    ?:  go-our-host  go-core
    ::
    =.  meta.group  meta
    go-core
  ::  +go-u-blob: apply custom payload update
  ::
  ++  go-u-blob
    |=  blob=(unit @t)
    ~>  %spin.['go-u-blob']
    ^+  go-core
    =.  go-core  (go-response [%blob blob])
    ?:  go-our-host  go-core
    ::
    =.  blob.group  blob
    go-core
  ::  +go-u-entry: apply entry update
  ::
  ++  go-u-entry
    |=  =u-entry:g
    ~>  %spin.['go-u-entry']
    ^+  go-core
    ?-  -.u-entry
      %privacy  (go-u-entry-privacy privacy.u-entry)
      %ban      (go-u-entry-ban u-ban.u-entry)
      %token    (go-u-entry-token u-token.u-entry)
      %pending  (go-u-entry-pending u-pending.u-entry)
      %ask      (go-u-entry-ask u-ask.u-entry)
    ==
  ::  +go-u-entry-privacy: apply privacy update
  ::
  ++  go-u-entry-privacy
    |=  =privacy:g
    ~>  %spin.['go-u-entry-privacy']
    ^+  go-core
    =.  go-core  (go-response [%entry %privacy privacy])
    ?:  go-our-host  go-core
    ::
    =.  privacy.admissions.group  privacy
    go-core
  ::  +go-u-entry-ban: apply entry ban update
  ::
  ++  go-u-entry-ban
    |=  =u-ban:g
    ~>  %spin.['go-u-entry-ban']
    ^+  go-core
    =.  go-core  (go-response [%entry %ban u-ban])
    ?:  go-our-host  go-core
    ::
    =*  banned  banned.admissions.group
    ?-    -.u-ban
        %set
      =.  ships.banned  ships.u-ban
      =.  ranks.banned  ranks.u-ban
      go-enforce-banned
    ::
        %add-ships
      =.  ships.banned
        (~(uni in ships.banned) ships.u-ban)
      go-enforce-banned
    ::
        %del-ships
      =.  ships.banned
        (~(dif in ships.banned) ships.u-ban)
      go-core
    ::
        %add-ranks
      =.  ranks.banned
        (~(uni in ranks.banned) ranks.u-ban)
      go-enforce-banned
    ::
        %del-ranks
      =.  ranks.banned
        (~(dif in ranks.banned) ranks.u-ban)
      go-core
    ==
  ::  +go-enforce-banned: enforce bans
  ::
  ::  when the banned list has been updated, we must make sure
  ::  it comes into effect. in particular, we must prune
  ::  our invited list.
  ::
  ++  go-enforce-banned
    ^+  go-core
    ::  prune the invited list and revoke invites
    ::
    =.  go-core
      %+  roll  ~(tap by invited.ad)
      |=  [[=ship *] =_go-core]
      ?.  (go-is-banned:go-core ship)  go-core
      (go-revoke-invite:go-core ship)
    go-core
  ::  +go-u-entry-token: apply entry token update
  ::
  ++  go-u-entry-token
    |=  =u-token:g
    ~>  %spin.['go-u-entry-token']
    ^+  go-core
    =.  go-core  (go-response [%entry %token u-token])
    ?:  go-our-host  go-core
    ::
    ?-    -.u-token
        %add
      =.  tokens.ad
        (~(put by tokens.ad) [token meta]:u-token)
      go-core
    ::
        %del
      =/  meta  (~(get by tokens.ad) token.u-token)
      ?~  meta
        (go-restart-updates `'missing deleted token')
      =.  tokens.ad  (~(del by tokens.ad) token.u-token)
      (go-revoke-token-invites token.u-token u.meta)
    ==
  ::  +go-revoke-token-invites: revoke all invites associated with a token
  ::
  ++  go-revoke-token-invites
    |=  [=token:g meta=token-meta:g]
    ~>  %spin.['go-revoke-token-invites']
    ^+  go-core
    ::  a personal token can only be carried by its owner's invite
    ::
    ?:  ?=(%personal -.scheme.meta)
      =/  owner  ship.scheme.meta
      =/  invited  (~(get by invited.ad) owner)
      ?~  invited  go-core
      ?.  =(`token token.u.invited)  go-core
      =.  invited.ad  (~(del by invited.ad) owner)
      (go-pass-revoke owner `token)
    %+  roll  ~(tap by invited.ad)
    |=  [[=ship [at=@da tok=(unit token:g)]] =_go-core]
    ?~  tok  go-core
    ?.  =(u.tok token)  go-core
    =.  invited.admissions.group.go-core
      (~(del by invited.admissions.group.go-core) ship)
    (go-pass-revoke:go-core ship tok)
  ::  +go-u-entry-pending: apply entry pending update
  ::
  ++  go-u-entry-pending
    |=  =u-pending:g
    ~>  %spin.['go-u-entry-pending']
    ^+  go-core
    =.  go-core  (go-response [%entry %pending u-pending])
    ?:  go-our-host  go-core
    ?-    -.u-pending
        %add
      =.  pending.ad
        %+  roll  ~(tap in ships.u-pending)
        |=  [=ship =_pending.ad]
        =/  roles=(set role-id:g)
          (~(gut by pending) ship *(set role-id:g))
        (~(put by pending) ship (~(uni in roles) roles.u-pending))
      go-core
    ::
        %edit
      =.  pending.ad
        %+  roll  ~(tap in ships.u-pending)
        |=  [=ship =_pending.ad]
        =/  roles=(unit (set role-id:g))
          (~(get by pending) ship)
        ::TODO consider crashing?
        ?~  roles  pending
        (~(put by pending) ship roles.u-pending)
      go-core
    ::
        %del
      =.  pending.ad
        %+  roll  ~(tap in ships.u-pending)
        |=  [=ship =_pending.ad]
        (~(del by pending) ship)
      go-core
    ==
  ::  +go-u-entry-ask: apply entry requests update
  ::
  ++  go-u-entry-ask
    |=  =u-ask:g
    ~>  %spin.['go-u-entry-ask']
    ^+  go-core
    =.  go-core  (go-response [%entry %ask u-ask])
    =?  go-core  &(?=(%add -.u-ask) (go-is-admin our.bowl))
      (go-activity %ask ship.u-ask)
    ?:  go-our-host  go-core
    ?-    -.u-ask
        %add
      =.  requests.ad  (~(put by requests.ad) ship.u-ask [at story]:u-ask)
      go-core
    ::
        %del
      =.  requests.ad
        %+  roll  ~(tap in ships.u-ask)
        |=  [=ship =_requests.ad]
        (~(del by requests.ad) ship)
      go-core
    ==
  ::  +go-u-seat: apply seat update
  ::
  ++  go-u-seat
    |=  [ships=(set ship) =u-seat:g]
    ~>  %spin.['go-u-seat']
    ^+  go-core
    ?-    -.u-seat
        %add
      =.  go-core  (go-response %seat ships [%add seat.u-seat])
      =?  go-core  !=(joined.seat.u-seat *@da)
        %-  ~(rep in ships)
        |=  [=ship =_go-core]
        (go-activity:go-core %join ship)
      ?:  go-our-host  go-core
      =?  invited.ad  !=(joined.seat.u-seat *@da)
        %-  ~(rep in ships)
        |=  [=ship =_invited.ad]
        (~(del by invited) ship)
      ::
      =.  seats.group
        %-  ~(rep in ships)
        |=  [=ship =_seats.group]
        (~(put by seats) ship seat.u-seat)
      go-core
    ::
        %del
      =+  leave=(~(has in ships) our.bowl)
      =.  go-core  (go-response %seat ships [%del ~])
      =.  go-core
        %-  ~(rep in ships)
        |=  [=ship =_go-core]
        ::  only notify about ships leaving which had actually joined the group
        ::
        ?~  seat=(~(get by seats.group) ship)  go-core
        ?:  =(*@da joined.u.seat)  go-core
        (go-activity:go-core %kick ship)
      ?:  go-our-host  go-core
      ::
      =.  seats.group
        %-  ~(rep in ships)
        |=  [=ship =_seats.group]
        (~(del by seats.group) ship)
      ::  leave the group if our seat has been deleted, but
      ::  only if the group has been already initialized.
      ::  otherwise any past kicks stored in the group log
      ::  would kick us out on a subsequent rejoin.
      ::
      =?  go-core  &(leave go-is-init)  (go-leave |)
      go-core
    ::
        %add-roles
      =.  go-core  (go-response %seat ships [%add-roles roles.u-seat])
      =.  go-core
        %-  ~(rep in ships)
        |=  [=ship =_go-core]
        ?~  tea=(~(get by seats.group) ship)  go-core
        =*  seat  u.tea
        ?:  =(~ (~(dif in roles.u-seat) roles.seat))  go-core
        (go-activity:go-core %role ship roles.u-seat)
      ?:  go-our-host  go-core
      ::
      =.  seats.group
        %-  ~(rep in ships)
        |=  [=ship =_seats.group]
        ?~  tea=(~(get by seats.group) ship)  seats
        =*  seat  u.tea
        =.  seat
          seat(roles (~(uni in roles.seat) roles.u-seat))
        (~(put by seats) ship seat)
      go-core
    ::
        %del-roles
      =.  go-core  (go-response %seat ships [%del-roles roles.u-seat])
      =.  go-core
        %-  ~(rep in ships)
        |=  [=ship =_go-core]
        ?~  tea=(~(get by seats.group) ship)  go-core
        =*  seat  u.tea
        ?:  =(~ (~(int in roles.u-seat) roles.seat))  go-core
        (go-activity:go-core %role ship roles.u-seat)
      ?:  go-our-host  go-core
      ::
      =+  was-admin=(go-is-admin our.bowl)
      =.  seats.group
        %-  ~(rep in ships)
        |=  [=ship =_seats.group]
        ?~  tea=(~(get by seats.group) ship)  seats
        =*  seat  u.tea
        =.  seat
          seat(roles (~(dif in roles.seat) roles.u-seat))
        (~(put by seats) ship seat)
      ::  a role was revoked and our admin status has changed,
      ::  which means we lost admin rights.
      ::
      ?:  !=(was-admin (go-is-admin our.bowl))
        go-lost-admin
      go-core
    ==
  ::  +go-u-role: apply role update
  ::
  ::  group roles enable members to acquire permissions to read
  ::  or write to group channels. a role can also be granted admin rights,
  ::  which enables any member to administer the group.
  ::
  ::  when a user acquires or loses admin rights, his group subscription
  ::  must be restarted in order to receive or prune admin-restricted
  ::  group data.
  ::
  ++  go-u-role
    |=  [roles=(set role-id:g) =u-role:g]
    ~>  %spin.['go-u-role']
    ^+  go-core
    ?-    -.u-role
        %add
      =.  go-core  (go-response %role roles [%add meta.u-role])
      ?:  go-our-host  go-core
      ::
      =/  =role:g
        [meta.u-role ~]
      =.  roles.group
        %-  ~(rep in roles)
        |=  [=role-id:g =_roles.group]
        (~(put by roles) role-id role)
      go-core
    ::
        %edit
      =.  go-core  (go-response %role roles [%edit meta.u-role])
      ?:  go-our-host  go-core
      ::
      ?.  =(~ (~(dif in roles) ~(key by roles.group)))
        (go-restart-updates `'missing roles edited')
      =.  roles.group
        %-  ~(rep in roles)
        |=  [=role-id:g =_roles.group]
        =+  role=(~(got by roles) role-id)
        =.  role  role(meta meta.u-role)
        (~(put by roles) role-id role)
      go-core
    ::
        %del
      =.  go-core  (go-response %role roles [%del ~])
      ?:  go-our-host  go-core
      ::
      =+  was-admin=(go-is-admin our.bowl)
      =.  roles.group
        %-  ~(rep in roles)
        |=  [=role-id:g =_roles.group]
        (~(del by roles) role-id)
      =.  seats.group
        %-  ~(urn by seats.group)
        |=  [* =seat:g]
        seat(roles (~(dif in roles.seat) roles))
      ::  remove roles from readers
      ::
      =/  channels  ~(tap by channels.group)
      ::  nb: this used to sent pokes to the local channels-server
      ::  to delete the role from the writers set of a hosted channel.
      ::  however, channels-server already listens to updates from groups
      ::  and updates permissions accordingly.
      ::
      =.  go-core
        |-
        ?~  channels  go-core
        =*  next  $(channels t.channels)
        =/  [=nest:g =channel:g]  i.channels
        ::  repair readers as needed
        =.  go-core  (go-channel-del-roles nest roles)
        next
      ::  a role was deleted and our admin status has changed,
      ::  which means we lost admin rights.
      ::
      ?:  !=(was-admin (go-is-admin our.bowl))
        go-lost-admin
      go-core
    ::
        %set-admin
      =.  go-core  (go-response %role roles [%set-admin ~])
      ?:  go-our-host  go-core
      ::
      =.  admins.group  (~(uni in admins.group) roles)
      go-core
    ::
        %del-admin
      =.  go-core  (go-response %role roles [%del-admin ~])
      ?:  go-our-host  go-core
      ::
      =+  was-admin=(go-is-admin our.bowl)
      =.  admins.group  (~(dif in admins.group) roles)
      ::  a role lost admin rights and our admin status has changed,
      ::  which means we lost admin rights.
      ::
      ?:  !=(was-admin (go-is-admin our.bowl))
        go-lost-admin
      go-core
    ==
  ::  +go-u-channel: apply channel update
  ::
  ++  go-u-channel
    |=  [=nest:g =u-channel:g]
    ~>  %spin.['go-u-channel']
    ^+  go-core
    =*  by-ch  ~(. by channels.group)
    =*  chan  channel.u-channel
    ?-    -.u-channel
        %add
      =.  go-core  (go-response %channel nest [%add chan])
      =.  cor  (emil (join-channels:go-pass nest ~))
      ::  repair .active-channels; we might be already joined,
      ::  and thus never hear the join response. this happens when
      ::  a previously created channel is added to a new group.
      ::
      ::  TODO: the whole "listen to channels events to sync" strategy
      ::  is too brittle.
      ::
      =?  active-channels.group  (is-joined nest)
        (~(put in active-channels.group) nest)
      ?:  go-our-host  go-core
      ::TODO handle duplicate channel add properly. either
      ::     should restart updates, or remove the channel from existing
      ::     section first.
      ::
      ?:  (has:by-ch nest)  go-core
      =.  sections.group  (go-section-add-channel nest chan)
      =.  channels.group  (put:by-ch nest chan)
      =.  channels-index
        (~(put by channels-index) nest flag)
      go-core
    ::
        %edit
      =.  go-core  (go-response %channel nest [%edit chan])
      ?:  go-our-host  go-core
      ::
      =.  sections.group  (go-section-add-channel nest chan)
      =.  channels.group  (put:by-ch nest chan)
      go-core
    ::
        %del
      =.  go-core  (go-response %channel nest [%del ~])
      =.  cor  (emil (leave-channels:go-pass nest ~))
      ::  NB: when a channel is deleted we must
      ::      update .active-channels manually without waiting
      ::      for leave response. this is because the channel
      ::      is already gone from the .channels-index and can't
      ::      be correlated with the group anymore.
      ::
      ::      TODO: this could be remedied if the channels %leave
      ::      response would carry the associated group.
      ::
      =.  active-channels.group
        (~(del in active-channels.group) nest)
      ?:  go-our-host  go-core
      ::
      ?.  (has:by-ch nest)
        ::  we must make sure we properly delete the channel
        ::  to clean it up from sections.
        ::
        (go-restart-updates `'missing deleted channel')
      =/  =channel:g   (got:by-ch nest)
      =.  sections.group
        ?.  (~(has by sections.group) section.channel)
          sections.group
        %+  ~(jab by sections.group)  section.channel
        |=(=section:g section(order (~(del of order.section) nest)))
      =.  channels.group  (del:by-ch nest)
      =.  channels-index
        (~(del by channels-index) nest)
      go-core
    ::
        %add-readers
      ?.  =(~ (~(dif in roles.u-channel) ~(key by roles.group)))
        (go-restart-updates `'missing channel added readers')
      =.  go-core  (go-response %channel nest [%add-readers roles.u-channel])
      ?:  go-our-host  go-core
      ::
      =.  channels.group
        %+  ~(jab by channels.group)  nest
        |=  =channel:g
        channel(readers (~(uni in readers.channel) roles.u-channel))
      go-core
    ::
        %del-readers
      =.  go-core  (go-response %channel nest [%del-readers roles.u-channel])
      ?:  go-our-host  go-core
      ::
      ?.  (has:by-ch nest)
        (go-restart-updates `'missing channel deleted readers')
      =.  go-core  (go-channel-del-roles nest roles.u-channel)
      go-core
    ::
        %section
      =.  go-core  (go-response %channel nest [%section section.u-channel])
      ?:  go-our-host  go-core
      ::
      ?.  (has:by-ch nest)
        (go-restart-updates `'missing channel modified section')
      =/  =channel:g  (got:by-ch nest)
      ?.  (~(has by sections.group) section.u-channel)
        (go-restart-updates `'missing channel updated section')
      =+  section=(~(get by sections.group) section.channel)
      =?  sections.group  ?=(^ section)
        %+  ~(put by sections.group)  section.channel
        u.section(order (~(del of order.u.section) nest))
      =.  section.channel   section.u-channel
      =.  channels.group  (put:by-ch nest channel)
      =.  sections.group
        %+  ~(jab by sections.group)  section.channel
        |=(=section:g section(order (~(push of order.section) nest)))
      go-core
    ::
        %join
      =.  go-core  (go-response %channel nest [%join join.u-channel])
      ?:  go-our-host  go-core
      =.  channels.group
        %+  ~(jab by channels.group)  nest
        |=  =channel:g
        channel(join join.u-channel)
      go-core
    ==
  ::  +go-channel-del-roles: remove roles from channel readers
  ::
  ++  go-channel-del-roles
    |=  [=nest:g roles=(set role-id:g)]
    ~>  %spin.['go-channel-del-roles']
    ^+  go-core
    =.  channels.group
      %+  ~(jab by channels.group)  nest
      |=  =channel:g
      channel(readers (~(dif in readers.channel) roles))
    go-core
  ::  +go-section-add-channel: add channel to section
  ::
  ++  go-section-add-channel
    |=  [=nest:g =channel:g]
    ~>  %spin.['go-section-add-channel']
    ^+  sections.group
    ?.  (~(has by sections.group) section.channel)
      sections.group
    %+  ~(jab by sections.group)  section.channel
    |=(=section:g section(order (~(push of order.section) nest)))
  ::  +go-u-section: apply section update
  ::
  ++  go-u-section
    |=  [=section-id:g =u-section:g]
    ~>  %spin.['go-u-section']
    ^+  go-core
    ?-    -.u-section
        %add
      =.  go-core  (go-response %section section-id [%add meta.u-section])
      ?:  go-our-host  go-core
      ::
      =/  =section:g  [meta.u-section ~]
      =.  sections.group  (~(put by sections.group) section-id section)
      =.  section-order.group  (~(push of section-order.group) section-id)
      go-core
    ::
        %edit
      =.  go-core  (go-response %section section-id [%edit meta.u-section])
      ?:  go-our-host  go-core
      ::
      ?.  (~(has by sections.group) section-id)
        (go-restart-updates `'missing edited section')
      =.  sections.group
        %+  ~(jab by sections.group)  section-id
        |=  =section:g
        section(meta meta.u-section)
      go-core
    ::
        %del
      =.  go-core  (go-response %section section-id [%del ~])
      ?:  go-our-host  go-core
      ::
      ?<  =(%default section-id)
      =.  sections.group
        (~(del by sections.group) section-id)
      =.  section-order.group
        (~(del of section-order.group) section-id)
      =.  channels.group
        %-  ~(run by channels.group)
        |=  =channel:g
        %_  channel  section
          ?:  =(section-id section.channel)
            %default
          section.channel
        ==
      go-core
    ::
        %move
      =.  go-core
        (go-response %section section-id [%move idx.u-section])
      ?:  go-our-host  go-core
      ::
      =.  section-order.group
        (~(into of section-order.group) idx.u-section section-id)
      go-core
    ::
        %move-nest
      =.  go-core
        (go-response %section section-id [%move-nest [nest idx]:u-section])
      ?:  go-our-host  go-core
      ::
      ?.  (~(has by sections.group) section-id)
        (go-restart-updates `'missing channel section')
      =/  =section:g  (~(got by sections.group) section-id)
      ?.  (~(has of order.section) nest.u-section)  go-core
      =.  order.section
        (~(into of order.section) [idx nest]:u-section)
      =.  sections.group  (~(put by sections.group) section-id section)
      go-core
    ::
        %set
      ?~  section=(~(get by sections.group) section-id)
        (go-restart-updates `'missing ordered section')
      ?:  go-our-host  go-core
      =*  order  order.u-section
      =.  order  (skim order ~(has by channels.group))
      =.  sections.group
        %+  ~(put by sections.group)  section-id
        u.section(order order)
      (go-response %section section-id [%set order.u-section])
    ==
  ::  +go-u-section-order: apply section order update
  ::
  ++  go-u-section-order
    |=  order=(list section-id:g)
    ~>  %spin.['go-u-section-order']
    ^+  go-core
    =.  go-core  (go-response %section-order order)
    ?:  go-our-host  go-core
    ?:  !=(~ (skip order ~(has by sections.group)))
      (go-restart-updates `'missing sections in order')
    =.  section-order.group  order
    go-core
  ::  +go-u-flag-content: apply flag content update
  ::
  ++  go-u-flag-content
    |=  [=nest:g =plan:g src=ship]
    ~>  %spin.['go-u-flag-content']
    ^+  go-core
    =.  go-core  (go-response %flag-content nest plan src)
    ?:  go-our-host  go-core
    ::
    =/  posts
      (~(gut by flagged-content.group) nest *(jug plan:g ship))
    =/  channel-flagged
      (~(put ju posts) plan src)
    =.  flagged-content.group
      (~(put by flagged-content.group) nest channel-flagged)
    ::  only notify about flagged contant if it has been reported
    ::  by someone else and we are an admin
    ::
    ?.  &(!from-self (go-is-admin our.bowl))  go-core
    =/  new-message-id  [src p.plan]
    =/  kind-from-nest=kind:d
      ?:  =(p.nest %chat)  %chat
      ?:  =(p.nest %heap)  %heap
      ?:  =(p.nest %diary)  %diary
      ~|  "Invalid nest kind"  !!
    =/  converted-nest=nest:d  [kind-from-nest p.q.nest q.q.nest]
    =.  go-core
       ?~  q.plan
          %+  go-activity  %flag-post
          :*  [new-message-id p.plan]
              converted-nest
              flag
          ==
        =/  new-reply-message-id=message-id:av  [src u.q.plan]
        %+  go-activity  %flag-reply
        :*  [new-reply-message-id u.q.plan]
            [new-message-id p.plan]
            converted-nest
            flag
        ==
    go-core
  ::  +go-response: send response to our subscribers
  ::
  ++  go-response
    |=  =r-group:g
    ~>  %spin.['go-response']
    ^+  go-core
    ::  do not sent out responses until group log
    ::  has been applied, and the group initialized.
    ::
    ?.  go-is-init  go-core
    ::  v3 response
    ::
    =/  r-groups-11=r-groups:v11:gv  [flag r-group]
    =/  v3-paths  ~[/v3/groups [%v3 go-area]]
    =.  cor  (give %fact v3-paths group-response-3+r-groups-11)
    ::  v2 response: %blob is v3-only
    ::
    =/  r-group-10=(unit r-group:v10:gv)  (v10:r-group:v11:gc r-group)
    ?~  r-group-10  go-core
    =/  r-groups-10=r-groups:v10:gv  [flag u.r-group-10]
    =/  v2-paths  ~[/v2/groups [%v2 go-area]]
    =.  cor  (give %fact v2-paths group-response-2+r-groups-10)
    ::  v1 response: %blob and %active-channel are absent
    ::
    =/  r-group-9=(unit r-group:v9:gv)  (v9:r-group:v11:gc r-group)
    ?~  r-group-9  go-core
    =/  r-groups-9=r-groups:v9:gv  [flag u.r-group-9]
    =/  v1-paths  ~[/v1/groups [%v1 go-area]]
    =.  cor  (give %fact v1-paths group-response-1+r-groups-9)
    ::  v0 backcompat
    ::
    =/  diffs-2=(list diff:v2:gv)
      (diff:v2:r-group:v9:gc u.r-group-9 [seats admissions]:group)
    =.  cor
      %+  roll  diffs-2
      |=  [=diff:v2:gv =_cor]
      =/  action-2=action:v2:gv  [flag now.bowl diff]
      (give:cor %fact ~[/groups/ui] group-action-3+action-2)
    go-core
  ::  +go-peek: handle group scry request
  ::
  ++  go-peek
    |=  [ver=?(%v0 %v1 %v2 %v3) =(pole knot)]
    ~>  %spin.['go-peek']
    ^-  (unit (unit rail))
    ::TODO some of these should be versioned, at least
    ::     those used by the client.
    ::
    ?+    pole  ~|(go-peek-bad+pole !!)
    ::
      ::  local preview
      [%preview ~]
    ``unsafe+noun+!>(go-preview)
    ::
      ::
      ::  seats queries
      ::
        [%seats %page limit=@ rest=*]
      ?.  ?=(%v3 ver)  [~ ~]
      (go-seats-page ~ limit.pole rest.pole)
    ::
        [%seats %role role=@ %page limit=@ rest=*]
      ?.  ?=(%v3 ver)  [~ ~]
      (go-seats-page `(slav %tas role.pole) limit.pole rest.pole)
    ::
        [%seats %ships ~]
      ``ships+~(key by seats.group)
    ::
        [%seats ship=@ ~]
      =+  ship=(slav %p ship.pole)
      ``unsafe+noun+!>((~(get by seats.group) ship))
    ::
        [%seats ship=@ %is-admin ~]
      =+  ship=(slav %p ship.pole)
      ``loob+(go-is-admin ship)
    ::
        [%seats ship=@ %is-banned ~]
      =+  ship=(slav %p ship.pole)
      ``loob+(go-is-banned ship)
    ::
      ::
      ::  channels queries
      ::
        [%channels app=@ ship=@ name=@ rest=*]
      =/  =nest:g  [app.pole (slav %p ship.pole) name.pole]
      ?+    rest.pole  [~ ~]
          [%can-read ship=@ ~]
        ?~  channel=(~(get by channels.group) nest)
          ``loob+|
        =+  ship=(slav %p ship.rest.pole)
        ``loob+(go-can-read ship u.channel)
      ::
          [%can-write ship=@ ~]
        =+  ship=(slav %p ship.rest.pole)
        ^-  (unit (unit rail))
        ?~  seat=(~(get by seats.group) ship)  ``unsafe+noun+!>(~)
        ?:  (go-is-banned ship)  ``unsafe+noun+!>(~)
        =-  ``unsafe+noun+!>(-)
        %-  some
        :-  admin=(go-is-admin ship)
        roles=roles.u.seat
      ::
          [%readers ~]
        ?~  channel=(~(get by channels.group) nest)
          [~ ~]
        =;  ships=(set ship)
          ``ships+ships
        %-  silt
        ^-  (list ship)
        %+  skim  ~(tap in ~(key by seats.group))
        |=(=ship (go-can-read ship u.channel))
      ::
          ::  important: keep the logic here in sync with +can-write in /lib/channels-utils.hoon
          ::
          [%writers ~]
        ?~  channel=(~(get by channels.group) nest)
          [~ ~]
        =/  channels-scry=path
          /(scot %p our.bowl)/channels/(scot %da now.bowl)/[app.pole]/[ship.pole]/[name.pole]
        =+  .^(=perm:d %gx (weld channels-scry /perm/noun))
        =;  ships=(set ship)
          ``ships+ships
        %-  ~(rep by seats.group)
        |=  [[=ship =seat:g] writers=(set ship)]
        ::  if we can't read the channel, we will not receive
        ::  any updates about channel permissions. To avoid false
        ::  positives we must assume lack of write permissions.
        ::
        ?.  (go-can-read ship u.channel)  writers
        ?:  |((go-is-admin ship) =(~ writers.perm))
          (~(put in writers) ship)
        ?:  =(~ (~(int in writers.perm) roles.seat))
          writers
        (~(put in writers) ship)
      ==
    ::
        [%channels %can-read ~]
      =-  ``unsafe+noun+!>(-)
      ^-  $-([ship nest:gv] ?)
      |=  [=ship =nest:gv]
      ?~  chan=(~(get by channels.group) nest)  |
      (go-can-read ship u.chan)
    ::
      ::
      ::  admissions queries
      ::
        [%entry %tokens ~]
      ``unsafe+noun+!>(tokens.ad)
    ==
  ::  +go-seats-page: a page of seats in ship order
  ::
  ::    for rosters too big to send whole. .role keeps to that role's
  ::    holders. .rest is empty for the first page, or holds the ship
  ::    to continue after, so seats added or removed between requests
  ::    don't shift the pages that follow.
  ::
  ++  go-seats-page
    |=  [role=(unit role-id:g) limit=@ta rest=(pole knot)]
    ~>  %spin.['go-seats-page']
    ^-  (unit (unit rail))
    =/  count=@ud  (slav %ud limit)
    ?>  (gth count 0)
    =/  after=(unit ship)
      ?~  rest  ~
      ?>  ?=([after=@ ~] rest)
      `(slav %p after.rest)
    =/  ships=(list ship)
      %+  sort
        %+  murn  ~(tap by seats.group)
        |=  [=ship =seat:g]
        ?.  |(?=(~ role) (~(has in roles.seat) u.role))  ~
        `ship
      lth
    =/  left=(list ship)
      ?~  after  ships
      (skim ships |=(=ship (gth ship u.after)))
    =/  page=(list ship)  (scag count left)
    =/  next=(unit ship)
      ?:  (lte (lent left) count)  ~
      `(rear page)
    =/  =seats-page:v11:gv
      :+  (lent ships)
        (turn page |=(=ship [ship (~(got by seats.group) ship)]))
      next
    ``group-seats-page-1+seats-page
  ::
  ++  go-can-read
    |=  [=ship =channel:g]
    ~>  %spin.['go-can-read']
    ^-  ?
    =/  public=?  ?=(%public privacy.admissions.group)
    =/  open  =(~ readers.channel)
    =/  seat  (~(get by seats.group) ship)
    ?:  (go-is-banned ship)  |
    ::  allow to read the channel in case:
    ::  (1) the ship is admin
    ::  (2) the channel is public and open
    ::  (3) the ship is a member and the channel is open
    ::  (4) the ship has a reader role explicitly
    ::
    ?:  ?|  (go-is-admin ship)
            &(public open)
            &(!=(~ seat) open)
        ==
      &
    ?~  seat  |
    !=(~ (~(int in readers.channel) roles.u.seat))
  --
::  +fi-core: foreign group and invites core
::
++  fi-core
  |_  [=flag:g foreign:g]
  +*  foreign  +<+
  ::
  ++  fi-core  .
  ::  +fi-abed: init
  ::
  ++  fi-abed
    |=  f=flag:g
    ~>  %spin.['fi-abed']
    ^+  fi-core
    ~|  flag=f
    =/  far=foreign:g  (~(gut by foreigns) f [~ ~ ~ ~ ~])
    fi-core(flag f, +<+ far)
  ::  +fi-abet: final
  ::
  ++  fi-abet
    ^+  cor
    =+  old-foreign=(~(get by foreigns) flag)
    =.  foreigns  (~(put by foreigns) flag foreign)
    =+  done=?=([~ %done] progress)
    =?  foreigns  done
      (~(del by foreigns) flag)
    ::  cancel a possible preview
    ::
    =?  cor  done
      =^  caz=(list card:agent:gall)  subs
        =/  =dock  [p.flag dap.bowl]
        (~(unsubscribe s [subs bowl]) (weld fi-area /preview) dock)
      (emil (turn caz unsafe:guard))
    =?  fi-core  |(?=(~ old-foreign) !=(u.old-foreign foreign))
      fi-give-update
    cor
  ::  +fi-give-update: give foreigns update
  ::
  ++  fi-give-update
    =/  gang-2
      %-  gang:v2:foreign:v7:gc
      (v7:foreign:v10:gc foreign)
    =/  foreign-8  (v8:foreign:v10:gc foreign)
    =.  cor  (give %fact ~[/v1/foreigns] foreigns-1+`foreigns:v8:gv`(my flag^foreign-8 ~))
    =.  cor  (give %fact ~[/gangs/updates] gangs+`gangs:v2:gv`(my flag^gang-2 ~))
    fi-core
  ::
  ++  fi-activity
    |=  concern=[%group-invite =ship]
    ^+  fi-core
    =.  cor
      %-  submit-activity
      ^-  action:v9:av
      [%add %group-invite flag ship.concern]
    fi-core
  ::  +fi-area: foreign base path
  ++  fi-area  `path`/foreigns/(scot %p p.flag)/[q.flag]
  ::  +fi-server-path: groups server base path
  ++  fi-server-path  `path`/server/groups/(scot %p p.flag)/[q.flag]
  ::  +fi-preview-path: groups server preview path
  ++  fi-preview-path  `path`/server/groups/(scot %p p.flag)/[q.flag]/preview
  ::  +fi-pass: cards core
  ::
  ++  fi-pass
    |%
    ++  leave-group
      ~>  %spin.['leave-group']
      ^-  card
      =/  =wire  (weld fi-area /command/leave)
      =/  =dock  [p.flag server]
      [%pass wire %agent dock %poke group-command+`c-groups:g`[%leave flag]]
    ::
    ++  join
      |=  tok=(unit token:g)
      ~>  %spin.['join']
      ^-  card
      =/  =wire  (weld fi-area /join/[?~(tok %public (scot %uv u.tok))])
      =/  =rail
        group-command+`c-groups:g`[%join flag tok]
      [%pass wire %agent [p.flag server] %poke rail]
    ::
    ++  ask
      |=  story=(unit story:s:g)  ::XX something is broken with story import
      ~>  %spin.['ask']
      ^-  (list card)
      =/  =wire  (weld fi-area /ask)
      =/  =path  (weld fi-server-path /ask/(scot %p our.bowl))
      =/  =rail
        group-command+`c-groups:g`[%ask flag story]
      ::  NOTE: because of poke and watch transmitted over different
      ::  flows, the group ask flow is vulnerable to race conditions,
      ::  where an ask request is approved before subscription is
      ::  established.
      ::
      :~  [%pass wire %agent [p.flag server] %poke rail]
          [%pass wire %agent [p.flag server] %watch path]
      ==
    ::
    ++  leave-ask
      ~>  %spin.['leave-ask']
      ^-  card
      =/  =wire  (weld fi-area /ask)
      [%pass wire %agent [p.flag server] %leave ~]
    ::
    ++  get-index
      |=  =ship
      ~>  %spin.['get-index']
      ^-  (list card)
      =/  =wire  /foreigns/index/(scot %p ship)
      =/  =dock  [ship server]
      =/  =path  /server/groups/index
      ::  clean up the old sub before watching again
      :~  [%pass wire %agent dock %leave ~]
          [%pass wire %agent dock %watch path]
      ==
    --
  ::  +fi-a-foreign: execute foreign group action
  ::
  ++  fi-a-foreign
    |=  =a-foreign:g
    ~>  %spin.['fi-a-foreign']
    ^+  fi-core
    ?>  from-self
    ?-  -.a-foreign
      %join     (fi-join token.a-foreign)
      %ask      (fi-ask story.a-foreign)
      %cancel   fi-cancel
      %decline  (fi-decline token.a-foreign)
    ==
  ::  +fi-join: join the group
  ::
  ::
  ++  fi-join
    |=  tok=(unit token:g)
    ~>  %spin.['fi-join']
    ^+  fi-core
    =*  log  ~(. l `%group-join)
    =.  cor  (emit (unsafe:guard (initiate:neg [p.flag server])))
    ::  leave the ask subscription in case it has not yet closed
    ::
    =?  cor  ?=([~ %ask] progress)
      (emit leave-ask:fi-pass)
    ?:  ?&  ?=(^ progress)
            ?=(?(%join %watch %done) u.progress)
        ==
      ::  join already in progress
      fi-core
    ::  clean-up a leaves entry
    =.  leaves  (~(del in leaves) flag)
    =.  token  tok
    =+  status=(read-status:neg bowl [p.flag server])
    ?:  ?=(%clash status)
      =.  cor  (tell:log %warn leaf+"+fi-join to {<flag>} failed: protocol mismatch" ~)
      =.  progress  `%error
      fi-core
    =.  progress  `%join
    =.  cor  (emit (join:fi-pass tok))
    =.  cor
      %-  submit-activity
      [%read [%group flag] %all ~ |]
    fi-core
  ::  +fi-ask: ask to join the group
  ::
  ++  fi-ask
    |=  story=(unit story:s:g)
    ~>  %spin.['fi-ask']
    ^+  fi-core
    =.  cor  (emit (unsafe:guard (initiate:neg [p.flag server])))
    ?:  (~(has by groups) flag)  fi-core
    ?:  ?&  ?=(^ progress)
            ?=(?(%ask %join %watch %done) u.progress)
        ==
      ::  join already in progress
      fi-core
    ::  clean-up a leaves entry
    =.  leaves  (~(del in leaves) flag)
    =.  progress  `%ask
    =.  token  ~
    =.  cor  (emil (ask:fi-pass story))
    fi-core
  ::  +fi-watched: complete group subscription
  ::
  ++  fi-watched
    |=  p=(unit tang)
    ~>  %spin.['fi-watched']
    ^+  fi-core
    =*  log  ~(. l `'group-join')
    ?~  progress
      ::NOTE  the $foreign in state might be "stale", if it's no longer
      ::      tracking progress it's safe for it to ignore $group subscription
      ::      updates.
      fi-core
    ?^  p
      =.  cor  (fail:log %error ~['group join failed'] u.p)
      =.  progress  `%error
      fi-core
    =.  progress  `%done
    fi-core
  ::  +fi-error: end a foreign sequence with an error
  ::  TODO log based on progress
  ::
  ++  fi-error
    ^+  fi-core
    =.  progress  `%error
    fi-core
  ::  +fi-cancel: cancel a group join in progress
  ::
  ++  fi-cancel
    ^+  fi-core
    =+  pro=progress  ::TMI
    ?:  ?=(~ pro)  fi-core
    ?-    u.pro
        %ask
      =.  cor  (emit leave-ask:fi-pass)
      =.  cor  (emit leave-group:fi-pass)
      =.  progress  ~
      fi-core
    ::
        %join
      =.  cor  (emit leave-group:fi-pass)
      =.  progress  ~
      fi-core
    ::
        %watch
      =?  cor  (~(has by groups) flag)
        go-abet:(go-leave:(go-abed:go-core flag) &)
      =.  progress  ~
      fi-core
    ::
        ::NB  should never be hit as long as we delete
        ::    foreigns on done.
        %done
      =.  cor  (tell:l %warn 'cancel invoked on a %done foreign group' ~)
      fi-core
    ::
        %leave
      =.  leaves  (~(del in leaves) flag)
      =.  progress  ~
      fi-core
    ::
        %error
      =.  progress  ~
      fi-core
    ==
  ::  +fi-invite: receive a group invitation
  ::
  ++  fi-invite
    |=  =invite:g
    ~>  %spin.['fi-invite']
    ^+  fi-core
    ::  guard against invite spoofing
    ?>  =(from.invite src.bowl)
    ::  drop invites received from user-blocked ships
    ::
    ?:  =;  blocked  (~(has in blocked) src.bowl)
        .^((set ship) %gx /(scot %p our.bowl)/chat/(scot %da now.bowl)/blocked/ships)
      fi-core
    =.  invites  [invite(time now.bowl) invites]
    ::  make sure we keep the latest preview
    ::
    =.  preview
      ?~  preview  `preview.invite
      ?:  (gte time.preview.invite time.u.preview)
        `preview.invite
      preview
    =.  fi-core  (fi-activity %group-invite src.bowl)
    fi-core
  ::  fi-revoke: revoke a group invitation
  ::
  ++  fi-revoke
    |=  tok=(unit token:g)
    ~>  %spin.['fi-revoke']
    ^+  fi-core
    %_  fi-core  invites
      %+  turn  invites
      |=  =invite:g
      ?.  =(tok token.invite)  invite
      ?.  =(src.bowl from.invite)  invite
      invite(valid |)
    ==
  ::  +fi-reject: handle ask request rejection
  ::
  ++  fi-reject
    ^+  fi-core
    ?.  ?=([~ %ask] progress)  fi-core
    fi-cancel
  ::  +fi-decline: reject a group invitation
  ::
  ++  fi-decline
    |=  tok=(unit token:g)
    ~>  %spin.['fi-decline']
    ^+  fi-core
    =.  invites
      %+  skip  invites
      |=(=invite:g =(token.invite tok))
    =.  cor
      %-  submit-activity
      [%read [%group flag] %all ~ |]
    fi-core
  ::  +fi-mismatch-leave: schedule a mismatched group leave
  ::
  ++  fi-mismatch-leave
    ^+  fi-core
    =.  leaves  (~(put in leaves) flag)
    =.  progress  `%leave
    fi-core
  ::  +fi-leave: leave the group
  ::
  ++  fi-leave
    ^+  fi-core
    =.  leaves  (~(del in leaves) flag)
    =.  cor  (emit leave-group:fi-pass)
    =.  progress  `%done
    fi-core
  ::  +fi-watch: handle watch request
  ::
  ++  fi-watch
    |=  [ver=?(%v1) =(pole knot)]
    ~>  %spin.['fi-watch']
    ?>  from-self
    ^+  fi-core
    ?+    pole  ~|(bad-fi-watch+pole !!)
    ::
        [%preview ~]
      =.  lookup  `%preview
      (fi-safe-preview |)
    ==
  ::  +fi-safe-preview: safely subscribe for a group preview
  ::
  ++  fi-safe-preview
    |=  delay=?
    ~>  %spin.['fi-safe-preview']
    ^+  fi-core
    =.  lookup  `%preview
    =/  =wire  (weld fi-area /preview)
    =/  =dock  [p.flag dap.bowl]
    =.  cor  (eager-leave wire dock)
    =.  cor  %.  delay
      (safe-watch (weld fi-area /preview) [p.flag dap.bowl] fi-preview-path)
    fi-core
  ::  +fi-watch-index: handle index watch request
  ::
  ++  fi-watch-index
    |=  [ver=?(%v0 %v1) =ship]
    ~>  %spin.['fi-watch-index']
    ^+  fi-core
    ?>  from-self
    =.  cor  (emil (get-index:fi-pass ship))
    fi-core
  ::  +fi-agent: receive foreign sign
  ::
  ++  fi-agent
    |=  [=(pole knot) =sign:agent:gall]
    ~>  %spin.['fi-agent']
    ^+  fi-core
    ?+    pole  ~|(fi-agent-bad+pole !!)
    ::
        ::  sent an invite to .ship with .token
        ::
        [%invite ship=@ token=@ ~]
      =/  ship  (slav %p ship.pole)
      =/  token  (slav %uv token.pole)
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  fi-core
      %-  (slog u.p.sign)
      fi-core
    ::
        ::  poked with token to join the group
        ::
        [%join token=@ ~]
      =*  log  ~(. l `'group-join')
      ?>  ?=(%poke-ack -.sign)
      ::  we aren't joining anymore, ignore
      ?.  &(?=(^ progress) =(%join u.progress))  fi-core
      ?^  p.sign
        =.  cor  (fail:log %error ~['group join with token failed'] u.p.sign)
        =.  progress  `%error
        fi-core
      =.  progress  `%watch
      ?:  (~(has by groups) flag)
        ::  accomodate rejoin, useful particularly for joining
        ::  a self-hosted group. a live subscription has already
        ::  been acked: the join is done.
        ::
        =/  go  (go-abed:go-core flag)
        ?:  go-has-sub:go  (fi-watched ~)
        =.  cor  go-abet:(go-safe-sub:go |)
        fi-core
      =/  =net:g  [%sub *@da |]
      =|  =group:g
      =?  meta.group  ?=(^ preview)  meta.u.preview
      ?<  (~(has by groups) flag)
      =.  groups  (~(put by groups) flag [net group])
      =.  cor
        go-abet:(go-safe-sub:(go-abed:go-core flag) |)
      fi-core
    ::
        ::  asked to join the group
        ::
        [%ask ~]
      =*  log  ~(. l `'group-join')
      ?.  &(?=(^ progress) =(%ask u.progress))
        ::  we aren't asking anymore, ignore
        fi-core
      ?-    -.sign
          %poke-ack
        ?^  p.sign
          =.  cor  (fail:log %error ~['group ask failed'] u.p.sign)
          =.  progress  `%error
          fi-core
        fi-core
      ::
          %kick
        =.  cor  (tell:log %warn 'group ask kicked, retrying' ~)
        =/  =wire  (weld fi-area /ask)
        =/  =path  (weld fi-server-path /ask/(scot %p our.bowl))
        =.  cor
          ((safe-watch wire [p.flag server] path) &)
        fi-core
      ::
          %watch-ack
        ?~  p.sign  fi-core
        =.  cor  (fail:log %error ~['group ask watch'] u.p.sign)
        =.  progress  `%error
        fi-core
      ::
          %fact
        ?>  =(%group-token p.cage.sign)
        =+  !<(tok=(unit token:g) q.cage.sign)
        (fi-join tok)
      ==
    ::
        ::  requested a group preview
        ::
        [%preview ~]
      =*  log  ~(. l `'group-preview')
      ?+    -.sign  ~|(fi-agent-bad-preview+[pole -.sign] !!)
          %kick
        ?~  lookup
          =.  cor  (tell:log %warn 'unexpected preview kick' ~)
          fi-core
        ?:  ?=(%preview u.lookup)
          =.  cor  (tell:log %info 'retrying preview after kick' ~)
          (fi-safe-preview &)
        fi-core
      ::
          %watch-ack
        =+  lok=lookup
        =?  cor  !?=([~ %preview] lok)
          (tell:log %warn 'invalid preview watch-ack' leaf+"lookup: {<lok>}")
        ?>  ?=([~ %preview] lok)
        ?~  p.sign  fi-core
        =.  lookup  `%error
        =.  cor  (fail:log %error ~['group preview watch'] u.p.sign)
        fi-core
      ::
          %fact
        ?>  ?=(%group-preview-3 p.cage.sign)
        =+  !<(=preview-update:v7:gv q.cage.sign)
        =+  lok=lookup
        ?>  ?=([~ %preview] lok)
        =.  lookup  `%done
        =.  preview  preview-update
        =.  cor
          =/  path-0  /gangs/(scot %p p.flag)/[q.flag]/preview
          =/  path-1  [%v1 (snoc fi-area %preview)]
          =?  cor  ?=(^ preview)
            %-  emil
            :~  :: v0
                ::
                [%give %fact ~[path-0] group-preview+(v2:preview:v7:gc u.preview)]
                [%give %kick ~[path-0] ~]
            ==
          %-  emil
          :~  ::  v1
              ::
              :^  %give  %fact
                ~[path-1]
              group-preview-3+`preview-update:v7:gv`preview-update
              [%give %kick ~[path-1] ~]
          ==
        fi-core
      ==
    ::
        :: command poke
        [%command *]
      =*  log  ~(. l `'foreign-group-command')
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  fi-core
      =.  cor  (fail:log %error ~['foreign group command failed'] u.p.sign)
      fi-core
    ==
  ::  +fi-take-index: receive ship index
  ::
  ++  fi-take-index
    |=  [=ship =sign:agent:gall]
    ~>  %spin.['fi-take-index']
    ^+  fi-core
    ?+    -.sign  ~|(fi-take-index-bad+-.sign !!)
      %kick  fi-core  ::  single-shot subscription
    ::
        %watch-ack
      ?~  p.sign  fi-core
      %-  (slog u.p.sign)
      fi-core
    ::
        %fact
      ?>  ?=(%group-previews-1 p.cage.sign)
      =+  !<(=previews:v7:gv q.cage.sign)
      =.  foreigns
        %+  roll  ~(tap by previews)
        |=  [[=flag:gv =preview:v7:gv] =_foreigns]
        =+  far=(~(gut by foreigns) flag *foreign:v8:gv)
        (~(put by foreigns) flag far(preview `preview))
      ::  v1
      ::
      =/  path-1  /v1/foreigns/index/(scot %p ship)
      =.  cor  %-  emil
        :~  :^  %give  %fact
              ~[path-1]
            group-previews-1+`previews:v7:gv`previews
          ::
            [%give %kick ~[path-1] ~]
        ==
      ::  v0
      ::
      =/  path-0  /gangs/index/(scot %p ship)
      =/  previews-2=previews:v2:gv
        (~(run by previews) v2:preview:v7:gc)
      =.  cor  %-  emil
        :~  :^  %give  %fact
              ~[path-0]
            group-previews+previews-2
          ::
            [%give %kick ~[path-0] ~]
        ==
      fi-core
    ==
  --
--
