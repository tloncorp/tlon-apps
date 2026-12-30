/-  reel, gv=groups-ver, meta, c=chat, cv=chat-ver, ch=channels, story
/+  *test-agent, test, s=subscriber, t=contacts, reel-utils=reel
/=  reel-agent  /app/reel
|%
+$  state-7
  $:  %7
      vic=@t
      civ=ship
      our-profile=contact:t
      our-metadata=(map token:reel metadata:reel)
      open-link-requests=(set (pair ship cord))
      open-describes=(map token:reel ?)
      stable-id=(map cord token:reel)
      =^subs:s
  ==
+$  state-8  _%*(. *state-7 - %8)
+$  state-9
  $:  %9
      vic=@t
      civ=ship
      our-profile=contact:t
      our-metadata=(map token:reel metadata:reel)
      open-describes=(map token:reel ?)
      stable-id=(map cord token:reel)
      =^subs:s
      enabled-groups=(set cord)
      served=(map token:reel metadata:reel)
      served-ids=(jug cord token:reel)
      branch-secret=@t
  ==
++  dap  %reel-test
++  provider  ~loshut-lonreg
++  group-invite-meta
  ^~
  ^-  metadata:reel
  :-  %groups-0
  %-  my
  :~  [%'inviterUserId' '~sampel-palnet']
      [%'inviterNickname' 'Sampel Palnet']
      [%'inviterAvatarImage' 'https://sampel-palnet.arvo.network/avatar.png']
      [%'invitedGroupTitle' 'Sunrise']
      [%'invitedGroupDescription' '']
      [%'invitedGroupId' '~sampel-palnet/sunrise']
      [%'invitedGroupIconImageUrl' 'https://sampel-palnet.arvo.network/sunrise.jpg']
      [%'bite-type' '2']
  ==
++  personal-invite-meta
  ^~
  ^-  metadata:reel
  :-  %groups-0
  %-  my
  :~  [%'inviterUserId' '~sampel-palnet']
      [%'inviterNickname' 'Sampel Palnet']
      [%'inviterAvatarImage' 'https://sampel-palnet.arvo.network/avatar.png']
      [%'inviteType' 'user']
      [%'invitedGroupId' '~zod/personal-invite-link']
      [%'bite-type' '2']
  ==
++  my-profile
  ^-  contact:t
  %-  ~(gas by *contact:t)
  :~  %nickname^text+'Sampel Palnet'
  ==
::
++  scry
  |=  =(pole knot)
  ?+  pole  ~|(`path`pole !!)
    [%gu @ %groups @ %groups host=@ term=@ ~]
      `!>(&)
  ::
    [%gx @ %groups @ %v2 %groups host=@ term=@ %group-2 ~]
      `!>(*group:v9:gv)
  ==
++  do-register-invite
  |=  [=token:reel =metadata:reel]
  =/  m  (mare ,(list card))
  ^-  form:m
  =+  nonce=(scot %da ~2025.9.3)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(now ~2025.9.3)))
  ;<  ~  bind:m   (set-src ~sampel-palnet)
  =+  id=(~(got by fields.metadata) %'invitedGroupId')
  ;<  caz=(list card)  bind:m  (do-poke reel-describe+!>([id metadata]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-describe+!>([nonce (v1:metadata:v0:conv:reel-utils metadata)]))
    ==
  ;<  *  bind:m  (set-src provider)
  ;<  caz=(list card)  bind:m  (do-poke reel-confirmation+!>([nonce token]))
  (pure:m caz)
++  get-full-peek
  |*  [=mold =path]
  =/  m  (mare mold)
  ^-  form:m
  |=  =state
  =/  res  ((get-peek path) state)
  ?:  ?=(%| -.res)  res
  =/  peek  out.p.res
  ?~  peek
    |+~['invalid scry path' (spat path)]
  ?~  u.peek
    |+~['unexpected empty result at scry path' (spat path)]
  &+[!<(mold q.u.u.peek) state]
++  get-metadata
  |=  id=@uv
  (get-full-peek metadata:reel /x/(scot %uv id)/metadata)
++  get-metadata-field
  |=  [id=@uv =field:reel]
  =/  m  (mare (unit @t))
  ^-  form:m
  ;<  =metadata:reel  bind:m  (get-metadata id)
  (pure:m (~(get by fields.metadata) field))
::  +ex-poke-wire: assert poke wire
::
++  ex-poke-wire
  |=  =wire
  |=  car=card
  ^-  tang
  =*  fail
    %-  expect-eq:test
    [!>(`card`[%pass wire %agent *gill:gall %poke *mark *vase]) !>(`card`car)]
  ?.  ?=([%pass * %agent * %poke *] car)  fail
  ?.  =(wire p.car)  fail
  ~
::  +ex-kick: expect a kick
::
++  ex-kick
  |=  [paths=(list path) ship=(unit ship)]
  |=  car=card
  ^-  tang
  =*  fail
    %+  expect-eq:test  !>(`card`car)
    !>(`card`[%give %kick paths ship])
  ?.  ?=([%give %kick *] car)  fail
  ?.  =(paths paths.p.car)     fail
  ?.  =(ship ship.p.car)       fail
  ~
::  +ex-fact-paths: expect a fact with paths
::
++  ex-fact-paths
  |=  paths=(list path)
  |=  car=card
  ^-  tang
  =*  fail
    %+  expect-eq:test  !>(`card`car)
    !>(`card`[%give %fact paths *mark *vase])
  ?.  ?=([%give %fact *] car)  fail
  ?.  =(paths paths.p.car)     fail
  ~
::  +test-reel-describe: lure invite registration
::
::  a lure invite with metadata can be requested from the reel agent.
::
::  the reel agent registers the invite upon hearing a confirmation
::  from the bait provider.
::
++  test-reel-describe
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(now ~2025.9.3, our ~sampel-palnet)))
  ;<  ~  bind:m  (set-scry-gate scry)
  ::  a group invite can be requested from reel
  ::
  =/  =nonce:reel  (scot %da ~2025.9.3)
  ;<  ~  bind:m   (set-src ~sampel-palnet)
  ;<  caz=(list card)  bind:m  (do-poke reel-describe+!>(['~sampel-palnet/sunrise' group-invite-meta]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-describe+!>(`[nonce:reel metadata:reel]`[nonce group-invite-meta]))
    ==
  ::  when the agent receives a confirmation, it registers the group invite
  ::  link locally.
  ::
  =+  token=~.0v1
  ;<  *  bind:m  (set-src provider)
  ;<  *  bind:m  (do-poke reel-confirmation+!>([nonce ~.0v1]))
  ;<  =vase  bind:m  get-save
  ;<  =metadata:reel  bind:m  (get-full-peek metadata:reel /x/v1/metadata/~sampel-palnet/sunrise)
  ;<  ~  bind:m
    (ex-equal !>(metadata) !>(group-invite-meta))
  ::  a personal group invite can be requested from reel
  ::
  =+  nonce=(scot %da ~2025.9.3)
  ;<  ~  bind:m   (set-src ~sampel-palnet)
  ;<  caz=(list card)  bind:m  (do-poke reel-describe+!>(['~zod/personal-invite-link' personal-invite-meta]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-describe+!>([nonce personal-invite-meta]))
    ==
  ::  when the agent receives a confirmation, it registers the personal invite
  ::  link locally.
  ::
  =+  token=~.0v2
  ;<  *  bind:m  (set-src provider)
  ;<  *  bind:m  (do-poke reel-confirmation+!>([nonce ~.0v2]))
  ;<  =metadata:reel  bind:m  (get-full-peek metadata:reel /x/v1/metadata/~zod/personal-invite-link)
  ;<  ~  bind:m
    (ex-equal !>(metadata) !>(personal-invite-meta))
  (pure:m ~)
::  +test-groups-update: group metadata update
::
::  a group lure invite metadata are updated by the group host
::  when the group metadata changes.
::
::  when a group is deleted, the group host signals this by setting
::  appropiate field in the link metadata.
::
++  test-groups-update
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  caz=(list card)  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-agent /contacts [~sampel-palnet %contacts] %watch-ack ~)
  ;<  *  bind:m  (do-agent /groups [~sampel-palnet %groups] %watch-ack ~)
  ;<  *  bind:m  (do-register-invite ~.0v1 group-invite-meta)
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/metadata/~sampel-palnet/sunrise)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'invitedGroupTitle'))
    !>(`'Sunrise')
  ::  when the agent receives group metadata update, it asks the
  ::  provider to update the invite link, and also updates its local
  ::  invite.
  ::
  =/  =r-groups:v9:gv
    =/  =data:meta
      :*  'Early Sunrise'
          'Sunrise, sunset.'
          'https://sampel-palnet.arvo.network/early-sunrise.jpg'
          ''
      ==
    [~sampel-palnet^%sunrise %meta data]
  ;<  caz=(list card)  bind:m
    (do-agent /groups [~sampel-palnet %groups] %fact group-response-1+!>(r-groups))
  =/  update=metadata:reel
    :-  %groups-0
    %-  ~(gas by *(map field:reel cord))
    :~  %'invitedGroupTitle'^'Early Sunrise'
        %'invitedGroupDescription'^'Sunrise, sunset.'
        %'invitedGroupIconImageUrl'^'https://sampel-palnet.arvo.network/early-sunrise.jpg'
        %'$og_title'^'Sato: You\'re Invited to Early Sunrise'
        %'$twitter_title'^'Sato: You\'re Invited to Early Sunrise'
    ==
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-update-group+!>([~sampel-palnet^%sunrise update]))
    ==
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/metadata/~sampel-palnet/sunrise)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'invitedGroupTitle'))
    !>(`'Early Sunrise')
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/metadata/~sampel-palnet/sunrise)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'invitedGroupDescription'))
    !>(`'Sunrise, sunset.')
  ::  test open-graph metadata update
  ::
  ;<  *  bind:m
    (do-agent /contacts [~sampel-palnet %contacts] %fact contact-response-0+!>([%self my-profile]))
  =/  =r-groups:v9:gv
    =/  =data:meta
      :*  'Early Sunrise'
          'Sunrise, sunset.'
          'https://sampel-palnet.arvo.network/early-sunrise.jpg'
          ''
      ==
    [~sampel-palnet^%sunrise %meta data]
  ;<  caz=(list card)  bind:m
    (do-agent /groups [~sampel-palnet %groups] %fact group-response-1+!>(r-groups))
  =/  update=metadata:reel
    :-  %groups-0
    %-  ~(gas by *(map field:reel cord))
    :~  %'invitedGroupTitle'^'Early Sunrise'
        %'invitedGroupDescription'^'Sunrise, sunset.'
        %'invitedGroupIconImageUrl'^'https://sampel-palnet.arvo.network/early-sunrise.jpg'
        %'$og_title'^'Sato: Sampel Palnet invited you to Early Sunrise'
        %'$twitter_title'^'Sato: Sampel Palnet invited you to Early Sunrise'
    ==
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-update-group+!>([~sampel-palnet^%sunrise update]))
    ==
  ::  when a group is deleted, the group host updates the provider with
  ::  invitedGroupDeleted set to true.
  ::
  =/  =r-groups:v9:gv
    [~sampel-palnet^%sunrise %delete ~]
  ;<  caz=(list card)  bind:m
    (do-agent /groups [~sampel-palnet %groups] %fact group-response-1+!>(r-groups))
  =/  update=metadata:reel
    :-  %groups-0
    %-  ~(gas by *(map field:reel cord))
    :~  %'invitedGroupDeleted'^'true'
    ==
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-update-group+!>([~sampel-palnet^%sunrise update]))
    ==
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/metadata/~sampel-palnet/sunrise)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'invitedGroupDeleted'))
    !>(`'true')
  (pure:m ~)
::  +test-contacts-update: user profile update
::
::  both group and personal lure invites are updated
::  when the user profile metadata changes.
::
::  if no relevant profile fields has been affected, no updates are
::  emitted.
::
++  test-contacts-update
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  caz=(list card)  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-agent /contacts [~sampel-palnet %contacts] %watch-ack ~)
  ;<  *  bind:m  (do-register-invite ~.0v1 group-invite-meta)
  ;<  *  bind:m  (do-register-invite ~.0v2 personal-invite-meta)
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/metadata/~sampel-palnet/sunrise)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'inviterNickname'))
    !>(`'Sampel Palnet')
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/metadata/~zod/personal-invite-link)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'inviterNickname'))
    !>(`'Sampel Palnet')
  ::  when the agent receives profile metadata update, it asks the
  ::  provider to update the invite link, and also updates its local
  ::  invites.
  ::
  =/  =response:t
    =/  =contact:t
      %-  my
      :~  %nickname^text+'Best Sampel'
          %avatar^look+'https://sampel-palnet.arvo.network/best-sampel.jpg'
          %color^tint+0xff.0000
      ==
    [%self contact]
  ;<  caz=(list card)  bind:m
    (do-agent /contacts [~sampel-palnet %contacts] %fact contact-response-0+!>(response))
  =/  group-update=metadata:reel
    :-  %groups-0
    %-  ~(gas by *(map field:reel cord))
    :~  %'inviterNickname'^'Best Sampel'
        %'inviterAvatarImage'^'https://sampel-palnet.arvo.network/best-sampel.jpg'
        %'inviterColor'^'ff.0000'
        %'$og_title'^'Sato: Best Sampel invited you to Sunrise'
        %'$twitter_title'^'Sato: Best Sampel invited you to Sunrise'
    ==
  =/  personal-update=metadata:reel
    :-  %groups-0
    %-  ~(gas by *(map field:reel cord))
    :~  %'inviterNickname'^'Best Sampel'
        %'inviterAvatarImage'^'https://sampel-palnet.arvo.network/best-sampel.jpg'
        %'inviterColor'^'ff.0000'
        %'$og_title'^'Sato: Best Sampel Sent You an Invite'
        %'$twitter_title'^'Sato: Best Sampel Sent You an Invite'
    ==
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-update+!>([~.0v2 personal-update]))
        (ex-poke /bait [provider %reel] bait-update+!>([~.0v1 group-update]))
    ==
  ::  verify that the personal invite has been updated locally
  ::
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/metadata/~sampel-palnet/sunrise)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'inviterNickname'))
    !>(`'Best Sampel')
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'inviterAvatarImage'))
    !>(`'https://sampel-palnet.arvo.network/best-sampel.jpg')
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'inviterColor'))
    !>(`'ff.0000')
  ::  verify that the group invite has been updated locally
  ::
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/metadata/~sampel-palnet/sunrise)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'inviterNickname'))
    !>(`'Best Sampel')
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'inviterAvatarImage'))
    !>(`'https://sampel-palnet.arvo.network/best-sampel.jpg')
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields.metadata) %'inviterColor'))
    !>(`'ff.0000')
  ::  verify that unrelated profile updates do not trigger an update
  ::
  =/  =response:t
    =/  =contact:t
      %-  my
      :~  %nickname^text+'Best Sampel'
          %avatar^look+'https://sampel-palnet.arvo.network/best-sampel.jpg'
          %color^tint+0xff.0000
          %groups^set+(sy flag+[~sampel-botnet^%my-group] ~)
      ==
    [%self contact]
  ;<  caz=(list card)  bind:m
    (do-agent /contacts [~sampel-palnet %contacts] %fact contact-response-0+!>(response))
  ;<  ~  bind:m
    (ex-cards caz ~)
  (pure:m ~)
::  +titled: metadata with an open-graph title
::
++  titled
  |=  [=metadata:reel title=@t]
  ^-  metadata:reel
  %=  metadata  fields
    (~(gas by fields.metadata) ~[%'$og_title'^title %'$twitter_title'^title])
  ==
::  +profile-update: expected bait update for a profile without avatar
::  or color
::
++  profile-update
  |=  [nickname=@t title=(unit @t)]
  ^-  metadata:reel
  :-  %groups-0
  %-  ~(gas by *(map field:reel cord))
  %+  weld
    ^-  (list [field:reel cord])
    :~  %'inviterNickname'^nickname
        %'inviterAvatarImage'^''
        %'inviterColor'^''
    ==
  ^-  (list [field:reel cord])
  ?~  title  ~
  ~[%'$og_title'^u.title %'$twitter_title'^u.title]
::  +ex-load-timer: expect the profile update timer within a day of .now
::
++  ex-load-timer
  |=  now=@da
  |=  car=card
  ^-  tang
  ?.  ?=([%pass [%load %profile ~] %arvo %b %wait @] car)
    (expect-eq:test !>(`card`[%pass /load/profile %arvo %b %wait now]) !>(car))
  =*  wen  +>+>+.car
  ?:  &((gte wen now) (lth wen (add now ~d1)))  ~
  ['timer outside of a day from now' >wen< ~]
::  +do-migrate-7: load a state-7 and fire the profile update timer
::
++  do-migrate-7
  |=  [=contact:t md=(map token:reel metadata:reel)]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  *  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =(pole knot)
    ?:  ?=([%gx @ %contacts @ %v1 %self %contact-1 ~] pole)
      `!>(contact)
    (scry pole)
  =/  old=state-7
    :*  %7
        'https://tlon.network/lure/'
        provider
        contact
        md
        ~
        ~
        %-  ~(gas by *(map cord token:reel))
        %+  murn  ~(tap by md)
        |=  [=token:reel =metadata:reel]
        ?~  id=(~(get by fields.metadata) %'invitedGroupId')  ~
        `[u.id token]
        ~
    ==
  ;<  =bowl  bind:m  get-bowl
  ;<  caz=(list card)  bind:m  (do-load reel-agent `!>(old))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-load-timer now.bowl)
        (ex-arvo-wire /eyre/connect)
        (ex-arvo-wire /takeover)
    ==
  (do-arvo /load/profile %behn %wake ~)
::  +test-load-7-titles-nickname: v7 -> v8 retitles links
::
::  loading a state-7 schedules the profile update, which rewrites the
::  open-graph title of every group and personal link, whether or not we
::  host the group, and sends each link to the provider. links of an
::  unknown type keep their title.
::
++  test-load-7-titles-nickname
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  forest-meta=metadata:reel
    :-  %groups-0
    %-  my
    :~  [%'inviterUserId' '~sampel-palnet']
        [%'inviteType' 'group']
        [%'invitedGroupTitle' 'Forest']
        [%'invitedGroupId' '~zod/forest']
        [%'bite-type' '2']
    ==
  =/  other-meta=metadata:reel
    :-  %groups-0
    %-  my
    :~  [%'inviterUserId' '~sampel-palnet']
        [%'inviteType' 'other']
        [%'invitedGroupId' '~sampel-palnet/other']
        [%'bite-type' '2']
    ==
  =/  md=(map token:reel metadata:reel)
    %-  my
    :~  :-  ~.0v1
        (titled group-invite-meta 'Tlon Messenger: Sampel Palnet invited you to Sunrise')
        :-  ~.0v2
        (titled personal-invite-meta 'Tlon Messenger: Sampel Palnet Sent You an Invite')
        [~.0v3 forest-meta]
        [~.0v4 (titled other-meta 'Tlon Messenger: Other')]
    ==
  ;<  caz=(list card)  bind:m  (do-migrate-7 my-profile md)
  =/  group-title  'Sato: Sampel Palnet invited you to Sunrise'
  =/  personal-title  'Sato: Sampel Palnet Sent You an Invite'
  =/  forest-title  'Sato: Sampel Palnet invited you to Forest'
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-update+!>([~.0v2 (profile-update 'Sampel Palnet' `personal-title)]))
        (ex-poke /bait [provider %reel] bait-update+!>([~.0v4 (profile-update 'Sampel Palnet' ~)]))
        (ex-poke /bait [provider %reel] bait-update+!>([~.0v1 (profile-update 'Sampel Palnet' `group-title)]))
        (ex-poke /bait [provider %reel] bait-update+!>([~.0v3 (profile-update 'Sampel Palnet' `forest-title)]))
    ==
  ;<  =vase  bind:m  get-save
  =+  !<(new=state-9 vase)
  =/  title
    |=  [=token:reel =field:reel]
    (~(get by fields:(~(got by our-metadata.new) token)) field)
  ;<  ~  bind:m  (ex-equal !>((title ~.0v1 %'$og_title')) !>(`group-title))
  ;<  ~  bind:m  (ex-equal !>((title ~.0v1 %'$twitter_title')) !>(`group-title))
  ;<  ~  bind:m  (ex-equal !>((title ~.0v2 %'$og_title')) !>(`personal-title))
  ;<  ~  bind:m  (ex-equal !>((title ~.0v2 %'$twitter_title')) !>(`personal-title))
  ;<  ~  bind:m  (ex-equal !>((title ~.0v3 %'$og_title')) !>(`forest-title))
  ;<  ~  bind:m  (ex-equal !>((title ~.0v3 %'$twitter_title')) !>(`forest-title))
  ;<  ~  bind:m
    (ex-equal !>((title ~.0v4 %'$og_title')) !>(`'Tlon Messenger: Other'))
  (ex-equal !>(our-profile.new) !>(my-profile))
::  +test-load-7-titles-no-nickname: v7 -> v8 retitles links
::
::  the update runs even though the profile has not changed and has no
::  nickname, avatar or color to compare.
::
++  test-load-7-titles-no-nickname
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  md=(map token:reel metadata:reel)
    %-  my
    :~  [~.0v1 (titled group-invite-meta 'Tlon Messenger: You\'re Invited to Sunrise')]
        [~.0v2 (titled personal-invite-meta 'Tlon Messenger: You\'ve Been Invited')]
    ==
  ;<  caz=(list card)  bind:m  (do-migrate-7 *contact:t md)
  =/  group-title  'Sato: You\'re Invited to Sunrise'
  =/  personal-title  'Sato: You\'ve Been Invited'
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /bait [provider %reel] bait-update+!>([~.0v2 (profile-update '' `personal-title)]))
        (ex-poke /bait [provider %reel] bait-update+!>([~.0v1 (profile-update '' `group-title)]))
    ==
  ;<  =vase  bind:m  get-save
  =+  !<(new=state-9 vase)
  =/  title
    |=  [=token:reel =field:reel]
    (~(get by fields:(~(got by our-metadata.new) token)) field)
  ;<  ~  bind:m  (ex-equal !>((title ~.0v1 %'$og_title')) !>(`group-title))
  ;<  ~  bind:m  (ex-equal !>((title ~.0v1 %'$twitter_title')) !>(`group-title))
  ;<  ~  bind:m  (ex-equal !>((title ~.0v2 %'$og_title')) !>(`personal-title))
  ;<  ~  bind:m  (ex-equal !>((title ~.0v2 %'$twitter_title')) !>(`personal-title))
  (ex-equal !>(our-profile.new) !>(*contact:t))
::  +test-load-8: reloading the current state does not retitle links again
::
++  test-load-8
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  *  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-register-invite ~.0v2 personal-invite-meta)
  ;<  caz=(list card)  bind:m  (do-load reel-agent ~)
  (ex-cards caz ~)
::  +bite-scry: %groups is running and hosts ~sampel-palnet/sunrise
::
++  bite-scry
  |=  =(pole knot)
  ^-  (unit vase)
  ?+  pole  ~
    [%gu @ * @ %$ ~]  `!>(&)
    [%gu @ * @ %groups %~.~sampel-palnet %sunrise ~]  `!>(&)
  ==
::  +bite-dm: the DM a redeemed bite sends the joiner
::
++  bite-dm
  |=  [=bowl joiner=ship]
  ^-  cage
  =/  =id:c  [our now]:bowl
  =/  =memo:ch
    [~[[%inline ~[[%ship joiner] ' has joined the network']]] id]
  =/  =action:dm:v7:cv
    :-  joiner
    [id %add %*(. *essay:ch - memo, kind [%chat %notice ~]) ~]
  chat-dm-action-2+!>(action)
::  +ex-arvo-wire: assert arvo note wire
::
++  ex-arvo-wire
  |=  =wire
  |=  car=card
  ^-  tang
  =*  fail
    %-  expect-eq:test
    [!>(`card`[%pass wire %arvo *note-arvo]) !>(`card`car)]
  ?.  ?=([%pass * %arvo *] car)  fail
  ?.  =(wire p.car)              fail
  ~
++  get-served-field
  |=  [=token:reel =field:reel]
  =/  m  (mare (unit @t))
  ^-  form:m
  ;<  =metadata:reel  bind:m
    (get-full-peek metadata:reel /x/v1/served/[token])
  (pure:m (~(get by fields.metadata) field))
::  +test-load-8-to-9: absorbing %grouper and %bait
::
::  state-8 loads into state-9 with the new roles empty, rebinds /lure
::  and schedules the eyre binding takeover for a later event.
::
++  test-load-8-to-9
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init dap reel-agent)
  =/  old=state-8
    [%8 'https://tlon.network/lure/' provider *contact:t ~ ~ ~ ~ ~]
  ;<  caz=(list card)  bind:m  (do-load reel-agent `!>(old))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo-wire /eyre/connect)
        (ex-arvo-wire /takeover)
    ==
  ;<  save=vase  bind:m  get-save
  =+  !<(new=state-9 save)
  ;<  ~  bind:m  (ex-equal !>(civ.new) !>(provider))
  ;<  ~  bind:m  (ex-equal !>(enabled-groups.new) !>(*(set cord)))
  (ex-equal !>(served.new) !>(*(map token:reel metadata:reel)))
::  +test-load-8-to-9-replays-pending-describes: no stuck nonces
::
::  a describe the old code sent to the provider's %bait after the
::  provider moved to %reel was nacked, leaving its nonce pending. the
::  upgrade sends it again to [civ %reel], and the provider's
::  confirmation then resolves the link as usual.
::
++  test-load-8-to-9-replays-pending-describes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init dap reel-agent)
  =/  nonce=nonce:reel  ~.~2026.12.1
  =/  md=metadata:v1:reel  [%groups-0 (my ~[[%'inviteType' 'group']])]
  =/  old=state-8
    :*  %8  'https://tlon.network/lure/'  provider  *contact:t
        (my ~[[nonce md]])  ~  (my ~[[nonce |]])  (my ~[['~zod/sunrise' nonce]])  ~
    ==
  ;<  caz=(list card)  bind:m  (do-load reel-agent `!>(old))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo-wire /eyre/connect)
        (ex-arvo-wire /takeover)
        (ex-poke /bait [provider %reel] bait-describe+!>([nonce md]))
    ==
  ;<  *  bind:m  (set-src provider)
  ;<  *  bind:m  (do-poke reel-confirmation+!>([nonce ~.0v9]))
  ;<  save=vase  bind:m  get-save
  =+  !<(new=state-9 save)
  ;<  ~  bind:m  (ex-equal !>((~(get by stable-id.new) '~zod/sunrise')) !>(`~.0v9))
  (ex-equal !>(open-describes.new) !>(*(map token:reel ?)))
::  +test-import: %grouper and %bait hand over their old state
::
++  test-import
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  *  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m  (set-src ~sampel-palnet)
  ;<  *  bind:m
    (do-poke %noun !>([%import-grouper (sy 'sunrise' ~)]))
  ;<  *  bind:m
    %+  do-poke  %noun
    !>([%import-bait (my [~.0v1 group-invite-meta] ~) (my ['~sampel-palnet/sunrise' (sy ~.0v1 ~)] ~) 'secret'])
  ;<  save=vase  bind:m  get-save
  =+  !<(new=state-9 save)
  ;<  ~  bind:m  (ex-equal !>(enabled-groups.new) !>((sy 'sunrise' ~)))
  ;<  ~  bind:m  (ex-equal !>(branch-secret.new) !>('secret'))
  ;<  title=(unit @t)  bind:m  (get-served-field ~.0v1 %'invitedGroupTitle')
  ;<  ~  bind:m  (ex-equal !>(title) !>(`'Sunrise'))
  ::  imports only come from our own agents
  ::
  ;<  ~  bind:m  (set-src ~dev)
  (ex-fail (do-poke %noun !>([%import-grouper (sy 'evil' ~)])))
::  +test-personal-bite: redeeming a personal invite
::
::  a bite from the provider for a personal link sends the joiner a DM.
::
++  test-personal-bite
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-scry-gate bite-scry)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m  (do-init dap reel-agent)
  =+  joiner=~sampel-botnet
  =/  =bite:reel  [%bite-2 ~.0v1 joiner personal-invite-meta]
  ;<  ~  bind:m  (set-src provider)
  ;<  caz=(list card)  bind:m  (do-poke reel-bite+!>(bite))
  %+  ex-cards  caz
  :~  (ex-poke /dm/(scot %p joiner)/0v1 [our.bowl %chat] (bite-dm bowl joiner))
  ==
::  +test-group-bite: redeeming a group invite
::
::  a group bite sends the DM and then a group invite, once lure joins
::  are enabled for the group. only the provider may send bites, and
::  only we may enable a group.
::
++  test-group-bite
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-scry-gate bite-scry)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m  (do-init dap reel-agent)
  =+  joiner=~sampel-botnet
  =/  =bite:reel  [%bite-2 ~.0v1 joiner group-invite-meta]
  ;<  ~  bind:m  (ex-fail ((do-as ~dev) (do-poke grouper-enable+!>('sunrise'))))
  ;<  ~  bind:m  (set-src ~sampel-palnet)
  ;<  *  bind:m  (do-poke grouper-enable+!>('sunrise'))
  ;<  ~  bind:m  (ex-fail ((do-as ~dev) (do-poke reel-bite+!>(bite))))
  ;<  ~  bind:m  (set-src provider)
  ;<  caz=(list card)  bind:m  (do-poke reel-bite+!>(bite))
  =/  =a-groups:v8:gv
    =/  note=story:story
      ~[inline+~['lure invite ~.0v1']]
    [%invite ~sampel-palnet^%sunrise (sy joiner ~) [~ `note]]
  ;<  ~  bind:m
    %+  %*(. ex-cards drop-logs |)  caz
    :~  (ex-poke-wire /logs)
        (ex-poke /invite [our.bowl %groups] group-action-4+!>(a-groups))
        (ex-poke /dm/(scot %p joiner)/0v1 [our.bowl %chat] (bite-dm bowl joiner))
    ==
  ::  once disabled, a bite still sends the DM but no group invite
  ::
  ;<  ~  bind:m  (set-src ~sampel-palnet)
  ;<  *  bind:m  (do-poke grouper-disable+!>('sunrise'))
  ;<  ~  bind:m  (set-src provider)
  ;<  caz=(list card)  bind:m  (do-poke reel-bite+!>(bite))
  %+  %*(. ex-cards drop-logs |)  caz
  :~  (ex-poke-wire /logs)
      (ex-poke /dm/(scot %p joiner)/0v1 [our.bowl %chat] (bite-dm bowl joiner))
  ==
::  +test-malformed-bite: bad fields are logged, never crashed on
::
::  a crash would nack the provider's poke and lose the reason. a group
::  id that isn't a flag still sends the DM; an inviter that isn't a @p
::  sends nothing. both are logged.
::
++  test-malformed-bite
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-scry-gate bite-scry)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m  (do-init dap reel-agent)
  =+  joiner=~sampel-botnet
  ;<  ~  bind:m  (set-src provider)
  =/  bad-group=metadata:reel  group-invite-meta
  =.  fields.bad-group  (~(put by fields.bad-group) %'invitedGroupId' 'sunrise')
  ;<  caz=(list card)  bind:m
    (do-poke reel-bite+!>(`bite:reel`[%bite-2 ~.0v1 joiner bad-group]))
  ;<  ~  bind:m
    %+  %*(. ex-cards drop-logs |)  caz
    :~  (ex-poke-wire /logs)
        (ex-poke /dm/(scot %p joiner)/0v1 [our.bowl %chat] (bite-dm bowl joiner))
    ==
  =/  bad-inviter=metadata:reel  group-invite-meta
  =.  fields.bad-inviter  (~(put by fields.bad-inviter) %'inviterUserId' 'nobody')
  ;<  caz=(list card)  bind:m
    (do-poke reel-bite+!>(`bite:reel`[%bite-2 ~.0v1 joiner bad-inviter]))
  %+  %*(. ex-cards drop-logs |)  caz
  :~  (ex-poke-wire /logs)
      (ex-poke-wire /logs)
  ==
::  +test-serve-describe: registering a link as provider
::
::  a group link is indexed by group id; a personal link is not.
::
++  test-serve-describe
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(eny 0v123)))
  =+  nonce=~.0v123.nonce
  ;<  *  bind:m  (set-src ~dev)
  ;<  caz=(list card)  bind:m  (do-poke bait-describe+!>([nonce group-invite-meta]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /confirm/[nonce] [~dev %reel] reel-confirmation+!>([nonce ~.0v123]))
    ==
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(eny 0v456)))
  ;<  caz=(list card)  bind:m  (do-poke bait-describe+!>([nonce personal-invite-meta]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /confirm/[nonce] [~dev %reel] reel-confirmation+!>([nonce ~.0v456]))
    ==
  ;<  save=vase  bind:m  get-save
  =+  !<(new=state-9 save)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by served-ids.new) '~sampel-palnet/sunrise'))
    !>(`(unit (set token:reel))`[~ (sy ~.0v123 ~)])
  %+  ex-equal  !>((~(get by served-ids.new) '~zod/personal-invite-link'))
  !>(`(unit (set token:reel))`~)
::  +test-serve-update: updating served links
::
::  anyone with the token can update one link. the group host updates
::  every link for the group, refreshing branch.io for each.
::
++  test-serve-update
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m  (set-src ~dev)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(eny 0v1)))
  ;<  *  bind:m  (do-poke bait-describe+!>([~.n1 group-invite-meta]))
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(eny 0v2)))
  ;<  *  bind:m  (do-poke bait-describe+!>([~.n2 group-invite-meta]))
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(eny 0v3)))
  ;<  *  bind:m  (do-poke bait-describe+!>([~.n3 group-invite-meta]))
  =/  =metadata:reel
    [%group-0 (my [%'invitedGroupTitle' 'Early Sunrise'] ~)]
  ;<  ~  bind:m  (set-src ~sampel-botnet)
  ;<  caz=(list card)  bind:m  (do-poke bait-update+!>([~.0v1 metadata]))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-arvo-wire /branch/0v1)])
  ;<  title=(unit @t)  bind:m  (get-served-field ~.0v1 %'invitedGroupTitle')
  ;<  ~  bind:m  (ex-equal !>(title) !>(`'Early Sunrise'))
  ;<  title=(unit @t)  bind:m  (get-served-field ~.0v2 %'invitedGroupTitle')
  ;<  ~  bind:m  (ex-equal !>(title) !>(`'Sunrise'))
  ::  a non-host cannot update the group's links
  ::
  ;<  caz=(list card)  bind:m
    (do-poke bait-update-group+!>([~sampel-palnet^%sunrise metadata]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m  (set-src ~sampel-palnet)
  ;<  caz=(list card)  bind:m
    (do-poke bait-update-group+!>([~sampel-palnet^%sunrise metadata]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo-wire /branch/0v2)
        (ex-arvo-wire /branch/0v1)
        (ex-arvo-wire /branch/0v3)
    ==
  ;<  title=(unit @t)  bind:m  (get-served-field ~.0v3 %'invitedGroupTitle')
  (ex-equal !>(title) !>(`'Early Sunrise'))
::  +test-serve-post: redeeming a link over HTTP
::
::  a POST naming the joiner sends a bite to the inviter and answers
::  the request. eyre may watch for the response as a guest.
::
++  test-serve-post
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init dap reel-agent)
  ;<  ~  bind:m  (set-src ~dev)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(eny 0v1)))
  ;<  *  bind:m  (do-poke bait-describe+!>([~.n1 group-invite-meta]))
  ;<  *  bind:m  ((do-as ~sampel-botnet-dozzod-dozzod) (do-watch /http-response/0vabc))
  =/  =request:http
    :*  %'POST'
        '/lure/0v1'
        ~
        `(as-octs:mimes:html 'ship=%7Esampel-botnet')
    ==
  =/  =inbound-request:eyre
    [authenticated=| secure=& ipv4+.127.0.0.1 request]
  ;<  caz=(list card)  bind:m
    %-  (do-as ~sampel-botnet-dozzod-dozzod)
    (do-poke handle-http-request+!>([~.0vabc inbound-request]))
  =/  =bite:reel  [%bite-2 ~.0v1 ~sampel-botnet group-invite-meta]
  ;<  ~  bind:m
    %+  %*(. ex-cards drop-logs |)  caz
    :~  (ex-poke-wire /logs)
        (ex-poke /bite [~sampel-palnet %reel] reel-bite+!>(bite))
        (ex-fact-paths ~[/http-response/0vabc])
        (ex-fact-paths ~[/http-response/0vabc])
        (ex-kick ~[/http-response/0vabc] ~)
    ==
  ::  an inviter refusing the bite is logged
  ::
  ;<  caz=(list card)  bind:m
    (do-agent /bite [~sampel-palnet %reel] %poke-ack `~[leaf+"nope"])
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien caz |=(c=card ?=([%pass [%logs ~] %agent [@ %logs] %poke *] c))))
  ::  a flag-shaped v1 link is answered 200 (ylem's signup relies on
  ::  it) but sends no bite
  ::
  ;<  *  bind:m  ((do-as ~sampel-botnet-dozzod-dozzod) (do-watch /http-response/0vdef))
  =.  url.request.inbound-request  '/lure/~sampel-palnet/sunrise'
  ;<  caz=(list card)  bind:m
    %-  (do-as ~sampel-botnet-dozzod-dozzod)
    (do-poke handle-http-request+!>([~.0vdef inbound-request]))
  =/  bites  (skim caz |=(c=card ?=([%pass [%bite ~] *] c)))
  ;<  ~  bind:m  (ex-equal !>(bites) !>(*(list card)))
  =/  head
    %+  skim  caz
    |=(c=card ?=([%give %fact * %http-response-header *] c))
  ?>  ?=([[%give %fact * %http-response-header *] ~] head)
  %+  ex-equal  !>(200)
  !>(status-code:!<(response-header:http q.cage.p.i.head))
--
