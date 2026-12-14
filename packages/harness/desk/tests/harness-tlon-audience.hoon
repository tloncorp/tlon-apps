/-  g=groups-ver
/+  *test, aud=harness-tlon-audience
|%
++  make-channel
  |=  [title=@t readers=(set role-id:g)]
  ^-  channel:v11:g
  [[title '' '' ''] ~2026.10.1 %default readers &]
++  make-group
  |=  $:  privacy=privacy:v11:g
          seats=(map @p (set role-id:g))
          pending=(jug @p role-id:g)
          invited=(set @p)
          banned=(set @p)
          channels=(map nest:g channel:v11:g)
      ==
  ^-  group:v11:g
  =/  gr=group:v11:g  *group:v11:g
  =.  privacy.admissions.gr  privacy
  =.  ships.banned.admissions.gr  banned
  =.  pending.admissions.gr  pending
  =.  invited.admissions.gr
    %-  ~(gas by *(map @p [at=@da token=(unit token:v11:g)]))
    (turn ~(tap in invited) |=(who=@p [who [~2026.10.1 ~]]))
  =.  seats.gr
    %-  ~(run by seats)
    |=(roles=(set role-id:g) [roles ~2026.10.1])
  =.  channels.gr  channels
  gr
::  Build a pure test scope whose gate-of mirrors %groups +go-can-read.
::
++  make-scope
  |=  [=groups:v11:g owners=(map nest:g flag:g)]
  ^-  scope:aud
  =/  owner-of  |=(=nest:g (~(get by owners) nest))
  =/  gate-of
    |=  =flag:g
    ^-  (unit $-([@p nest:g] ?))
    =/  gr  (~(get by groups) flag)
    ?~  gr  ~
    :-  ~
    |=  [who=@p =nest:g]
    ^-  ?
    =/  ch  (~(get by channels.u.gr) nest)
    ?~  ch  |
    (can-read:aud who flag u.gr u.ch)
  [groups owner-of gate-of]
++  fixture-scope
  ^-  scope:aud
  =/  general=nest:g  [%chat ~zod %general]
  =/  mods=nest:g  [%chat ~zod %mods]
  =/  pub-chat=nest:g  [%chat ~bus %lobby]
  =/  other-chat=nest:g  [%chat ~nec %other]
  =/  club=group:v11:g
    %:  make-group
      %private
      (my ~[[~zod (silt ~[%admin])] [~nec (silt ~[%mod])] [~bud ~] [~dev ~]])
      ~
      ~
      ~
      (my ~[[general (make-channel 'General' ~)] [mods (make-channel 'Mods' (silt ~[%mod]))]])
    ==
  =/  pub=group:v11:g
    %:  make-group
      %public
      (my ~[[~bus ~] [~nec ~] [~dev ~]])
      ~
      ~
      ~
      (my ~[[pub-chat (make-channel 'Lobby' ~)]])
    ==
  =/  other=group:v11:g
    %:  make-group
      %secret
      (my ~[[~nec ~] [~dev ~]])
      ~
      ~
      ~
      (my ~[[other-chat (make-channel 'Other' ~)]])
    ==
  %:  make-scope
    (my ~[[[~zod %club] club] [[~bus %pub] pub] [[~nec %other] other]])
    (my ~[[general [~zod %club]] [mods [~zod %club]] [pub-chat [~bus %pub]] [other-chat [~nec %other]]])
  ==
++  test-can-read-checks-bans-before-host-admin-and-roles
  =/  sc  fixture-scope
  =/  gr  (~(got by groups.sc) [~zod %club])
  =/  general  (~(got by channels.gr) [%chat ~zod %general])
  =/  mods  (~(got by channels.gr) [%chat ~zod %mods])
  =/  banned-bud  gr(ships.banned.admissions (silt ~[~bud]))
  =/  banned-host  gr(ships.banned.admissions (silt ~[~zod]))
  ;:  weld
      (expect !>((can-read:aud ~zod [~zod %club] gr mods)))
      (expect !>(!(can-read:aud ~zod [~zod %club] banned-host mods)))
      (expect !>((can-read:aud ~nec [~zod %club] gr mods)))
      (expect !>(!(can-read:aud ~bud [~zod %club] gr mods)))
      (expect !>((can-read:aud ~bud [~zod %club] gr general)))
      (expect !>(!(can-read:aud ~bud [~zod %club] banned-bud general)))
      (expect !>(!(can-read:aud ~bus [~zod %club] gr general)))
  ==
++  test-restricted-channel-reads-open-sibling-but-not-vice-versa
  =/  sc  fixture-scope
  =/  general=surface:aud  [%channel %chat ~zod %general]
  =/  mods=surface:aud  [%channel %chat ~zod %mods]
  ;:  weld
      (expect !>((audience-contains:aud ~dev sc mods general)))
      (expect !>(!(audience-contains:aud ~dev sc general mods)))
  ==
++  test-dm-sees-only-channels-its-peer-can-read
  =/  sc  fixture-scope
  =/  nec-channels  (visible-channels:aud ~dev sc [%dm ~nec])
  =/  bud-channels  (visible-channels:aud ~dev sc [%dm ~bud])
  =/  bus-channels  (visible-channels:aud ~dev sc [%dm ~bus])
  ;:  weld
      (expect !>((~(has in nec-channels) ['chat' ~zod 'general'])))
      (expect !>((~(has in nec-channels) ['chat' ~zod 'mods'])))
      (expect !>((~(has in nec-channels) ['chat' ~nec 'other'])))
      (expect !>((~(has in bud-channels) ['chat' ~zod 'general'])))
      (expect !>(!(~(has in bud-channels) ['chat' ~zod 'mods'])))
      (expect !>(!(~(has in bud-channels) ['chat' ~nec 'other'])))
      (expect !>(!(~(has in bus-channels) ['chat' ~zod 'general'])))
      (expect !>(!(~(has in bus-channels) ['chat' ~nec 'other'])))
  ==
++  test-dm-visibility-uses-each-verified-owner-even-in-a-cross-listing
  =/  sc  fixture-scope
  =/  club  (~(got by groups.sc) [~zod %club])
  ::  The guest can read an open channel in the club, but not in %other.
  ::  The duplicate listing must not let the club's gate authorize %other.
  =.  channels.club
    (~(put by channels.club) [%chat ~nec %other] (make-channel 'Duplicate' ~))
  =.  groups.sc  (~(put by groups.sc) [~zod %club] club)
  =/  rebuilt
    %:  make-scope
      groups.sc
      %-  my
      :~  [[%chat ~zod %general] [~zod %club]]
          [[%chat ~zod %mods] [~zod %club]]
          [[%chat ~nec %other] [~nec %other]]
      ==
    ==
  =/  visible  (visible-channels:aud ~dev rebuilt [%dm ~bud])
  (expect-eq !>((silt ~[['chat' ~zod 'general']])) !>(visible))
++  test-a-dm-rechecks-the-gate-and-each-channel-on-every-read
  =/  sc  fixture-scope
  =/  missing  sc(gate-of |=(flag:g ~))
  =/  unknown  sc(owner-of |=(nest:g ~))
  =/  read
    |=  scope=scope:aud
    (visible-channels:aud ~dev scope [%dm ~nec])
  =/  visible  (read sc)
  =/  unavailable  (read missing)
  ;:  weld
      (expect !>((~(has in visible) ['chat' ~zod 'general'])))
      (expect !>((~(has in visible) ['chat' ~zod 'mods'])))
      (expect !>(!(~(has in unavailable) ['chat' ~zod 'general'])))
      (expect !>(!(~(has in unavailable) ['chat' ~zod 'mods'])))
      ::  A channel's own host can still read it, but only after resolution.
      (expect !>((~(has in unavailable) ['chat' ~nec 'other'])))
      (expect-eq !>(~) !>((read unknown)))
      (expect-eq !>(visible) !>((read sc)))
  ==
++  test-public-group-and-unknown-channel-fail-closed
  =/  sc  fixture-scope
  =/  pub-chat=surface:aud  [%channel %chat ~bus %lobby]
  =/  general=surface:aud  [%channel %chat ~zod %general]
  =/  unknown=surface:aud  [%channel %chat ~marzod %ghost]
  ;:  weld
      (expect !>(!(audience-contains:aud ~dev sc pub-chat general)))
      (expect !>((audience-contains:aud ~dev sc pub-chat pub-chat)))
      (expect !>(!(audience-contains:aud ~dev sc unknown general)))
      (expect !>(!(audience-contains:aud ~dev sc general unknown)))
  ==
++  test-invited-member-and-third-party-channel-host-block-dm-context
  =/  solo=nest:g  [%chat ~nec %solo]
  =/  foreign-host=nest:g  [%chat ~bus %solo]
  =/  without-invite=group:v11:g
    (make-group %secret (my ~[[~nec ~] [~dev (silt ~[%admin])]]) ~ ~ ~ (my ~[[solo (make-channel 'Solo' ~)] [foreign-host (make-channel 'Foreign' ~)]]))
  =.  admins.without-invite  (silt ~[%admin])
  =/  with-invite=group:v11:g
    (make-group %secret (my ~[[~nec ~] [~dev (silt ~[%admin])]]) ~ (silt ~[~bud]) ~ (my ~[[solo (make-channel 'Solo' ~)]]))
  =.  admins.with-invite  (silt ~[%admin])
  =/  sc1  (make-scope (my ~[[[~nec %solo] without-invite]]) (my ~[[solo [~nec %solo]] [foreign-host [~nec %solo]]]))
  =/  sc2  (make-scope (my ~[[[~nec %solo] with-invite]]) (my ~[[solo [~nec %solo]]]))
  ;:  weld
      ::  2-person group of ~nec + admin bot (~dev): ~nec DM can flow into ~nec's channel
      (expect !>((audience-contains:aud ~dev sc1 [%channel solo] [%dm ~nec])))
      ::  Channel hosted by ~bus always lets ~bus read it, so ~nec's DM is blocked
      (expect !>(!(audience-contains:aud ~dev sc1 [%channel foreign-host] [%dm ~nec])))
      ::  Once ~bud is invited, ~nec DM is blocked from entering the group
      (expect !>(!(audience-contains:aud ~dev sc2 [%channel solo] [%dm ~nec])))
  ==
++  test-admin-role-member-is-included-in-restricted-channel-audience
  =/  mods=nest:g  [%chat ~nec %mods]
  =/  gr=group:v11:g
    (make-group %private (my ~[[~nec ~] [~bud (silt ~[%admin])] [~dev (silt ~[%admin])]]) ~ ~ ~ (my ~[[mods (make-channel 'Mods' (silt ~[%mod]))]]))
  =.  admins.gr  (silt ~[%admin])
  =/  sc  (make-scope (my ~[[[~nec %club] gr]]) (my ~[[mods [~nec %club]]]))
  =/  can-r=?  (can-read:aud ~bud [~nec %club] gr (~(got by channels.gr) mods))
  =/  contains=?  (audience-contains:aud ~dev sc [%channel mods] [%dm ~nec])
  (expect-eq !>([& |]) !>([can-r contains]))
++  test-governing-group-beats-second-group-listing
  =/  shared=nest:g  [%chat ~zod %secret]
  =/  real=group:v11:g
    (make-group %secret (my ~[[~zod ~] [~dev ~]]) ~ ~ ~ (my ~[[shared (make-channel 'Secret' (silt ~[%admin]))]]))
  =/  spoof=group:v11:g
    (make-group %private (my ~[[~bus ~] [~dev ~]]) ~ ~ ~ (my ~[[shared (make-channel 'Spoof' ~)]]))
  =/  sc
    %:  make-scope
      (my ~[[[~bus %aaa] spoof] [[~zod %zzz] real]])
      (my ~[[shared [~zod %zzz]]])
    ==
  =/  resolved  (resolve-channel:aud sc shared)
  ;:  weld
      ::  Governing group is ~zod/zzz even though ~bus/aaa also lists the nest
      (expect !>(&(?=(^ resolved) =(flag.u.resolved [~zod %zzz]))))
      ::  ~bus cannot read via the spoofed group
      (expect !>(!(audience-contains:aud ~dev sc [%dm ~bus] [%channel shared])))
      ::  ~zod (host of real governing group) still reads it
      (expect !>((audience-contains:aud ~dev sc [%dm ~zod] [%channel shared])))
  ==
++  test-reusable-invite-token-and-personal-token-and-non-admin-bot-fail-closed
  =/  solo=nest:g  [%chat ~nec %solo]
  =/  base=group:v11:g
    (make-group %secret (my ~[[~nec ~] [~dev (silt ~[%admin])]]) ~ ~ ~ (my ~[[solo (make-channel 'Solo' ~)]]))
  =.  admins.base  (silt ~[%admin])
  =/  with-forever=group:v11:g
    base(tokens.admissions (my ~[[0v1 [[%forever ~] ~2027.1.1 ~]]]))
  =/  with-personal=group:v11:g
    base(tokens.admissions (my ~[[0v2 [[%personal ~bud] ~2027.1.1 ~]]]))
  =/  non-admin-bot=group:v11:g
    (make-group %secret (my ~[[~nec ~] [~dev ~]]) ~ ~ ~ (my ~[[solo (make-channel 'Solo' ~)]]))
  =/  owners  (my ~[[solo [~nec %solo]]])
  ;:  weld
      (expect !>(!(audience-contains:aud ~dev (make-scope (my ~[[[~nec %solo] with-forever]]) owners) [%channel solo] [%dm ~nec])))
      (expect !>(!(audience-contains:aud ~dev (make-scope (my ~[[[~nec %solo] with-personal]]) owners) [%channel solo] [%dm ~nec])))
      (expect !>(!(audience-contains:aud ~dev (make-scope (my ~[[[~nec %solo] non-admin-bot]]) owners) [%channel solo] [%dm ~nec])))
  ==
--
