/-  g=groups-ver
/+  *test, wc=harness-tlon-workspace-context, aud=harness-tlon-audience
|%
++  make-channel
  |=  [title=@t readers=(set role-id:g)]
  ^-  channel:v11:g
  [[title '' '' ''] ~2026.10.1 %default readers &]
++  make-group
  |=  [title=@t blob=(unit @t) channels=(map nest:g channel:v11:g)]
  ^-  group:v11:g
  =/  gr=group:v11:g  *group:v11:g
  =.  meta.gr  [title '' '' '']
  =.  blob.gr  blob
  =.  channels.gr  channels
  gr
++  make-scope
  |=  [=flag:g =group:v11:g]
  ^-  scope:aud
  =/  owners=(map nest:g flag:g)
    %-  ~(gas by *(map nest:g flag:g))
    (turn ~(tap in ~(key by channels.group)) |=(n=nest:g [n flag]))
  [(my ~[[flag group]]) |=(n=nest:g (~(get by owners) n)) |=(flag:g ~)]
++  test-workspace-context-names-group-and-omits-restricted-siblings
  =/  general=nest:g  [%chat ~zod %general]
  =/  planning=nest:g  [%chat ~zod %planning]
  =/  notes=nest:g  [%diary ~zod %reading]
  =/  mods=nest:g  [%chat ~zod %mods]
  =/  gr=group:v11:g
    %:  make-group
      'Book Club'
      ~
      %-  my
      :~  [general (make-channel 'General' ~)]
          [planning (make-channel 'Planning' ~)]
          [notes (make-channel 'Reading Notes' ~)]
          [mods (make-channel 'Secret Mods' (silt ~[%mod]))]
      ==
    ==
  =/  sc  (make-scope [~zod %club] gr)
  =/  rendered  (render:wc ~dev `~zod sc general)
  ?>  ?=(^ rendered)
  =/  body=tape  (trip u.rendered)
  ;:  weld
      (expect !>(?=(^ (find "Book Club" body))))
      (expect !>(?=(^ (find "~zod/club" body))))
      (expect !>(?=(^ (find "chat/~zod/general" body))))
      (expect !>(?=(^ (find "Planning" body))))
      (expect !>(?=(^ (find "Reading Notes" body))))
      ::  Restricted sibling channel title and nest must never appear
      (expect !>(?=(~ (find "Secret Mods" body))))
      (expect !>(?=(~ (find "chat/~zod/mods" body))))
  ==
++  test-restricted-channel-describes-itself-without-naming-other-restricted-siblings
  =/  mods=nest:g  [%chat ~zod %mods]
  =/  exec=nest:g  [%chat ~zod %exec]
  =/  gr=group:v11:g
    %:  make-group
      'Book Club'
      ~
      %-  my
      :~  [mods (make-channel 'Mods' (silt ~[%mod]))]
          [exec (make-channel 'Exec' (silt ~[%admin]))]
      ==
    ==
  =/  sc  (make-scope [~zod %club] gr)
  =/  rendered  (render:wc ~dev `~zod sc mods)
  ?>  ?=(^ rendered)
  =/  body=tape  (trip u.rendered)
  ;:  weld
      (expect !>(?=(^ (find "Mods" body))))
      (expect !>(?=(~ (find "Exec" body))))
  ==
++  test-workspace-instructions-inject-only-for-matching-bot-and-version-2
  =/  general=nest:g  [%chat ~zod %general]
  =/  valid-blob
    `'{"version":2,"bot":"~dev","instructions":"Always reply with book page numbers."}'
  =/  other-bot-blob
    `'{"version":2,"bot":"~nec","instructions":"Do not show this."}'
  =/  v1-blob
    `'{"version":1,"bot":"~dev","instructions":"Old version."}'
  =/  gr1  (make-group 'Club' valid-blob (my ~[[general (make-channel 'General' ~)]]))
  =/  gr2  (make-group 'Club' other-bot-blob (my ~[[general (make-channel 'General' ~)]]))
  =/  gr3  (make-group 'Club' v1-blob (my ~[[general (make-channel 'General' ~)]]))
  =/  r1  (need (render:wc ~dev `~zod (make-scope [~zod %club] gr1) general))
  =/  r2  (need (render:wc ~dev `~zod (make-scope [~zod %club] gr2) general))
  =/  r3  (need (render:wc ~dev `~zod (make-scope [~zod %club] gr3) general))
  =/  r4  (need (render:wc ~dev `~bus (make-scope [~zod %club] gr1) general))
  ;:  weld
      (expect !>(?=(^ (find "Always reply with book page numbers." (trip r1)))))
      (expect !>(?=(~ (find "Do not show this." (trip r2)))))
      (expect !>(?=(~ (find "Old version." (trip r3)))))
      ::  Foreign-hosted group instructions are ignored even when bot matches
      (expect !>(?=(~ (find "Always reply with book page numbers." (trip r4)))))
  ==
++  test-placeholder-titles-match-the-app-and-hosting-defaults
  ;:  weld
      (expect !>((placeholder-title:wc 'My agent workspace')))
      (expect !>((placeholder-title:wc '  ')))
      (expect !>((placeholder-title:wc 'Home Group')))
      (expect !>((placeholder-title:wc '~sampel-palnet\'s Group')))
      (expect !>((placeholder-title:wc 'zod’s Group')))
      (expect !>(!(placeholder-title:wc 'My agent workspace notes')))
      (expect !>(!(placeholder-title:wc 'Birthday Party')))
      (expect !>(!(placeholder-title:wc 'Alice\'s Group')))
  ==
++  test-placeholder-workspace-asks-for-a-name-only-in-trusted-groups
  =/  general=nest:g  [%chat ~zod %general]
  =/  blank  (make-group 'My agent workspace' ~ (my ~[[general (make-channel 'General' ~)]]))
  =/  named  (make-group 'Trip to Lisbon' ~ (my ~[[general (make-channel 'General' ~)]]))
  =/  owned  (need (render:wc ~dev `~zod (make-scope [~zod %ws] blank) general))
  =/  own  (need (render:wc ~zod ~ (make-scope [~zod %ws] blank) general))
  =/  kept  (need (render:wc ~dev `~zod (make-scope [~zod %ws] named) general))
  =/  foreign  (need (render:wc ~dev `~bus (make-scope [~zod %ws] blank) general))
  ;:  weld
      (expect !>(?=(^ (find "update_group" (trip owned)))))
      (expect !>(?=(^ (find "nobody has named ~zod/ws" (trip owned)))))
      (expect !>(?=(^ (find "update_group" (trip own)))))
      (expect !>(?=(~ (find "update_group" (trip kept)))))
      (expect !>(?=(~ (find "update_group" (trip foreign)))))
  ==
--
