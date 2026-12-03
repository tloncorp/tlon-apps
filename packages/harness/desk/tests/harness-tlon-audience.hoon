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
++  fixture-groups
  ^-  groups:v11:g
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
  (my ~[[[~zod %club] club] [[~bus %pub] pub] [[~nec %other] other]])
++  test-can-read-respects-host-seats-bans-and-roles
  =/  gr  (~(got by fixture-groups) [~zod %club])
  =/  general  (~(got by channels.gr) [%chat ~zod %general])
  =/  mods  (~(got by channels.gr) [%chat ~zod %mods])
  =/  banned-gr  gr(ships.banned.admissions (silt ~[~bud]))
  ;:  weld
      ::  Host bypasses empty seats and role restrictions
      (expect !>((can-read:aud ~zod [~zod %club] gr mods)))
      ::  Seated member with matching role reads restricted channel
      (expect !>((can-read:aud ~nec [~zod %club] gr mods)))
      ::  Seated member without matching role cannot read restricted channel
      (expect !>(!(can-read:aud ~bud [~zod %club] gr mods)))
      ::  Seated member reads open channel
      (expect !>((can-read:aud ~bud [~zod %club] gr general)))
      ::  Banned ship cannot read even if seated
      (expect !>(!(can-read:aud ~bud [~zod %club] banned-gr general)))
      ::  Non-member cannot read
      (expect !>(!(can-read:aud ~bus [~zod %club] gr general)))
  ==
++  test-restricted-channel-reads-open-sibling-but-not-vice-versa
  =/  groups  fixture-groups
  =/  general=surface:aud  [%channel %chat ~zod %general]
  =/  mods=surface:aud  [%channel %chat ~zod %mods]
  ;:  weld
      (expect !>((audience-contains:aud ~dev groups mods general)))
      (expect !>(!(audience-contains:aud ~dev groups general mods)))
  ==
++  test-dm-sees-only-channels-its-peer-can-read
  =/  groups  fixture-groups
  =/  nec-channels  (visible-channels:aud ~dev groups [%dm ~nec])
  =/  bud-channels  (visible-channels:aud ~dev groups [%dm ~bud])
  =/  bus-channels  (visible-channels:aud ~dev groups [%dm ~bus])
  ;:  weld
      ::  ~nec has %mod in club, is in pub and other
      (expect !>((~(has in nec-channels) ['chat' ~zod 'general'])))
      (expect !>((~(has in nec-channels) ['chat' ~zod 'mods'])))
      (expect !>((~(has in nec-channels) ['chat' ~nec 'other'])))
      ::  ~bud is in club (no %mod), not in other
      (expect !>((~(has in bud-channels) ['chat' ~zod 'general'])))
      (expect !>(!(~(has in bud-channels) ['chat' ~zod 'mods'])))
      (expect !>(!(~(has in bud-channels) ['chat' ~nec 'other'])))
      ::  ~bus is only in pub, not in club or other
      (expect !>(!(~(has in bus-channels) ['chat' ~zod 'general'])))
      (expect !>(!(~(has in bus-channels) ['chat' ~nec 'other'])))
  ==
++  test-public-group-and-unknown-channel-fail-closed
  =/  groups  fixture-groups
  =/  pub-chat=surface:aud  [%channel %chat ~bus %lobby]
  =/  general=surface:aud  [%channel %chat ~zod %general]
  =/  unknown=surface:aud  [%channel %chat ~marzod %ghost]
  ;:  weld
      ::  Public group cannot pull from another channel
      (expect !>(!(audience-contains:aud ~dev groups pub-chat general)))
      ::  Public group still sees itself
      (expect !>((audience-contains:aud ~dev groups pub-chat pub-chat)))
      ::  Unknown channel cannot pull from any other channel
      (expect !>(!(audience-contains:aud ~dev groups unknown general)))
      (expect !>(!(audience-contains:aud ~dev groups general unknown)))
  ==
++  test-invited-member-blocks-dm-context-from-entering-group
  =/  solo=nest:g  [%chat ~nec %solo]
  =/  without-invite=group:v11:g
    (make-group %secret (my ~[[~nec ~] [~dev (silt ~[%admin])]]) ~ ~ ~ (my ~[[solo (make-channel 'Solo' ~)]]))
  =.  admins.without-invite  (silt ~[%admin])
  =/  with-invite=group:v11:g
    (make-group %secret (my ~[[~nec ~] [~dev (silt ~[%admin])]]) ~ (silt ~[~bud]) ~ (my ~[[solo (make-channel 'Solo' ~)]]))
  =.  admins.with-invite  (silt ~[%admin])
  =/  g1=groups:v11:g  (my ~[[[~nec %solo] without-invite]])
  =/  g2=groups:v11:g  (my ~[[[~nec %solo] with-invite]])
  ;:  weld
      ::  2-person group of ~nec + admin bot (~dev): ~nec DM can flow into it
      (expect !>((audience-contains:aud ~dev g1 [%channel solo] [%dm ~nec])))
      ::  Once ~bud is invited, ~nec DM is blocked from entering the group
      (expect !>(!(audience-contains:aud ~dev g2 [%channel solo] [%dm ~nec])))
  ==
++  test-admin-role-member-is-included-in-restricted-channel-audience
  =/  mods=nest:g  [%chat ~nec %mods]
  =/  gr=group:v11:g
    (make-group %private (my ~[[~nec ~] [~bud (silt ~[%admin])] [~dev (silt ~[%admin])]]) ~ ~ ~ (my ~[[mods (make-channel 'Mods' (silt ~[%mod]))]]))
  =.  admins.gr  (silt ~[%admin])
  =/  groups=groups:v11:g  (my ~[[[~nec %club] gr]])
  =/  can-r=?  (can-read:aud ~bud [~nec %club] gr (~(got by channels.gr) mods))
  =/  contains=?  (audience-contains:aud ~dev groups [%channel mods] [%dm ~nec])
  (expect-eq !>([& |]) !>([can-r contains]))
++  test-ambiguous-nest-in-two-groups-fails-closed
  =/  shared=nest:g  [%chat ~zod %secret]
  =/  real=group:v11:g
    (make-group %secret (my ~[[~zod ~] [~dev ~]]) ~ ~ ~ (my ~[[shared (make-channel 'Secret' (silt ~[%admin]))]]))
  =/  spoof=group:v11:g
    (make-group %private (my ~[[~bus ~] [~dev ~]]) ~ ~ ~ (my ~[[shared (make-channel 'Spoof' ~)]]))
  =/  groups=groups:v11:g  (my ~[[[~bus %aaa] spoof] [[~zod %zzz] real]])
  ;:  weld
      (expect-eq !>(~) !>((find-group:aud groups shared)))
      (expect !>(!(audience-contains:aud ~dev groups [%dm ~bus] [%channel shared])))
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
  ;:  weld
      (expect !>(!(audience-contains:aud ~dev (my ~[[[~nec %solo] with-forever]]) [%channel solo] [%dm ~nec])))
      (expect !>(!(audience-contains:aud ~dev (my ~[[[~nec %solo] with-personal]]) [%channel solo] [%dm ~nec])))
      (expect !>(!(audience-contains:aud ~dev (my ~[[[~nec %solo] non-admin-bot]]) [%channel solo] [%dm ~nec])))
  ==
--
