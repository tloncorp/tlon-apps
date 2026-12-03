/-  g=groups-ver
/+  *test, rc=harness-tlon-recent, aud=harness-tlon-audience,
    hp=harness-tlon-history-page
|%
++  make-channel
  |=  [title=@t readers=(set role-id:g)]
  ^-  channel:v11:g
  [[title '' '' ''] ~2026.10.1 %default readers &]
++  make-group
  |=  [privacy=privacy:v11:g title=@t seats=(map @p (set role-id:g)) channels=(map nest:g channel:v11:g)]
  ^-  group:v11:g
  =/  gr=group:v11:g  *group:v11:g
  =.  meta.gr  [title '' '' '']
  =.  privacy.admissions.gr  privacy
  =.  seats.gr
    (~(run by seats) |=(roles=(set role-id:g) [roles ~2026.10.1]))
  =.  channels.gr  channels
  gr
++  msg
  |=  [author=@p sent=@da text=@t]
  ^-  message:hp
  ['id' author sent text |]
++  no-name  |=(@p `(unit @t)`~)
++  test-dm-receives-recent-activity-from-readable-group-and-excludes-unreadable
  =/  now=@da  ~2026.11.3..12.00.00
  =/  general=nest:g  [%chat ~zod %general]
  =/  mods=nest:g  [%chat ~zod %mods]
  =/  club=group:v11:g
    %:  make-group
      %private  'Book Club'
      (my ~[[~zod (silt ~[%admin])] [~nec (silt ~[%mod])] [~bud ~] [~dev ~]])
      (my ~[[general (make-channel 'General' ~)] [mods (make-channel 'Mods' (silt ~[%mod]))]])
    ==
  =/  groups=groups:v11:g  (my ~[[[~zod %club] club]])
  =/  candidates=(list candidate:rc)
    :~  [[%channel general] ~[(msg ~nec (sub now ~m10) 'Booked the November venue')]]
        [[%channel mods] ~[(msg ~nec (sub now ~m5) 'Secret mod discussion')]]
        [[%dm ~bud] ~[(msg ~bud (sub now ~m2) 'My own DM line')]]
    ==
  ::  ~bud's DM sees General (open), NOT Mods (restricted), NOT its own DM
  =/  bud-out  (render:rc now ~dev groups [%dm ~bud] candidates no-name)
  ?>  ?=(^ bud-out)
  =/  bud-text=tape  (trip u.bud-out)
  ::  ~nec's DM sees both General and Mods
  =/  nec-out  (render:rc now ~dev groups [%dm ~nec] candidates no-name)
  ?>  ?=(^ nec-out)
  =/  nec-text=tape  (trip u.nec-out)
  ;:  weld
      (expect !>(?=(^ (find "Booked the November venue" bud-text))))
      (expect !>(?=(~ (find "Secret mod discussion" bud-text))))
      (expect !>(?=(~ (find "My own DM line" bud-text))))
      (expect !>(?=(^ (find "Booked the November venue" nec-text))))
      (expect !>(?=(^ (find "Secret mod discussion" nec-text))))
  ==
++  test-public-group-receives-no-cross-conversation-activity
  =/  now=@da  ~2026.11.3..12.00.00
  =/  lobby=nest:g  [%chat ~bus %lobby]
  =/  general=nest:g  [%chat ~zod %general]
  =/  pub=group:v11:g
    (make-group %public 'Public' (my ~[[~bus ~] [~nec ~] [~dev ~]]) (my ~[[lobby (make-channel 'Lobby' ~)]]))
  =/  club=group:v11:g
    (make-group %private 'Club' (my ~[[~zod ~] [~nec ~] [~dev ~]]) (my ~[[general (make-channel 'General' ~)]]))
  =/  groups=groups:v11:g  (my ~[[[~bus %pub] pub] [[~zod %club] club]])
  =/  candidates=(list candidate:rc)
    ~[[[%channel general] ~[(msg ~nec (sub now ~m5) 'Private note')]]]
  =/  out  (render:rc now ~dev groups [%channel lobby] candidates no-name)
  (expect-eq !>(~) !>(out))
++  test-messages-older-than-24-hours-or-in-the-future-are-excluded
  =/  now=@da  ~2026.11.3..12.00.00
  =/  general=nest:g  [%chat ~zod %general]
  =/  club=group:v11:g
    (make-group %private 'Club' (my ~[[~zod ~] [~nec ~] [~dev ~]]) (my ~[[general (make-channel 'General' ~)]]))
  =/  groups=groups:v11:g  (my ~[[[~zod %club] club]])
  =/  candidates=(list candidate:rc)
    :~  [[%channel general] ~[(msg ~nec (sub now (add ~d1 ~m1)) 'Stale message') (msg ~nec (add now ~d30) 'Future spoof')]]
    ==
  =/  out  (render:rc now ~dev groups [%dm ~nec] candidates no-name)
  (expect-eq !>(~) !>(out))
--
