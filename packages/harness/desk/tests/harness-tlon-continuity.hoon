/-  t=harness-tlon, h=harness, cr=harness-cron, hh=harness-hand, ch=channels
/+  *test, c=harness-tlon-continuity
|%
++  test-proof-time-window
  =/  now  ~2026.9.10..10.00.00
  =/  oldest  (sub now ~m10)
  =/  newest  (add now ~m1)
  =/  ok
    |=  [cutoff=@da at=@da]
    ?=(^ (accept-proof:c now cutoff ~ 0v1 at))
  ;:  weld
      (expect-eq !>(&) !>((ok ~2026.9.9 oldest)))
      (expect-eq !>(|) !>((ok ~2026.9.9 (dec oldest))))
      (expect-eq !>(&) !>((ok ~2026.9.9 newest)))
      (expect-eq !>(|) !>((ok ~2026.9.9 +(newest))))
      (expect-eq !>(|) !>((ok now now)))
  ==
::
++  test-receipt-limit-keeps-live-proofs-until-expiry
  =/  now  ~2026.9.10
  =/  full=(map @uv @da)
    %+  roll  (gulf 1 4.096)
    |=  [n=@ saved=(map @uv @da)]
    (~(put by saved) n ?:(=(1 n) now (add now ~m1)))
  =/  next  (need (accept-proof:c +(now) ~2026.9.9 full 0v0 now))
  ;:  weld
      (expect-eq !>(~) !>((accept-proof:c now ~2026.9.9 full 0v0 now)))
      (expect-eq !>(4.096) !>(~(wyt by next)))
      (expect-eq !>(|) !>((~(has by next) 0v1)))
      (expect-eq !>(&) !>((~(has by next) 0v0)))
      (expect-eq !>(~) !>((accept-proof:c +(now) ~2026.9.9 full 0v2 now)))
  ==
::
++  test-detached-route-keeps-receipts-and-starts-a-fresh-conversation
  =/  saved=state-14:t  *state-14:t
  =.  saved
    %=  saved  epoch  7  lanes  (my ~[['s' dm] ['other' dm]])  routes
        (my ~[['s' ['binding' %ready]] ['other' ['other-binding' %ready]]])  identities
        (my ~[[[%dm ~bud ~] 's']])  deliveries  (my ~[[0v1 [1 %send %uncertain 'external' ~]]])
    ==
  =.  jobs.saved  (my ~[[0v1 [[~bud 'event' [%dm ~bud ~] 'Hello'] 's' %observe '']]])
  =/  db=state:hh  *state:hh
  =.  bindings.db
    %-  my
    :~  ['binding' ['tlon' 'dm/~bud' 's' ~['~bud'] |]]
        ['other-binding' ['tlon' 'dm/~bud' 'other' ~['~bud'] &]]
    ==
  =/  next  (detach-routes:c saved db)
  ;:  weld
      (expect-eq !>(8) !>(epoch.next))
      (expect !>(!=('s' (~(got by identities.next) [%dm ~bud ~]))))
      (expect-eq !>(1) !>(~(wyt by identities.next)))
      (expect-eq !>(deliveries.saved) !>(deliveries.next))
      (expect-eq !>(~) !>(jobs.next))
      (expect-eq !>((my ~[['other' dm]])) !>(lanes.next))
      (expect !>(!(~(has by routes.next) 's')))
      (expect-eq !>(next) !>((detach-routes:c next db)))
      (expect !>(!=((binding:c 's' 7) (binding:c 's' epoch.next))))
  ==
++  policy
  ^-  policy:t
  [& `~lux (my ~[[~bud ~[%web]]]) %mentions ~ ~ ~ ~ & ~ ~]
::  The bot is ~zod, and each snapshot's own owner is its only owner.
++  owners
  |=  [before=policy:t after=policy:t]
  ^-  owners:c
  [~zod |=(who=@p =(`who owner.before)) |=(who=@p =(`who owner.after))]
++  affected
  |=  [before=policy:t after=policy:t lane=lane:t]
  (affected:c (owners before after) before after lane)
++  dm
  ^-  lane:t
  [[%dm ~bud ~] 7 ~[%web]]
++  test-unrelated-grant-change-preserves-conversation
  =/  policy  policy
  =/  next  policy(trusted (~(put by trusted.policy) ~zod ~[%skills]))
  (expect !>(!(affected policy next dm)))
++  test-grant-order-is-not-a-revocation
  =/  policy  policy
  =/  before  policy(trusted (my ~[[~bud ~[%web %skills]]]))
  =/  after  policy(trusted (my ~[[~bud ~[%skills %web %web]]]))
  (expect !>(!(affected before after dm)))
++  test-actor-grant-change-retires-its-authorization
  =/  policy  policy
  =/  next  policy(trusted (my ~[[~bud ~[%skills]]]))
  (expect !>((affected policy next dm)))
::  Only the owner can use %tlon, so adding it for a trusted ship is not a
::  permission change. Removing it is, and so is any other grant.
++  test-adding-tlon-is-not-a-permission-change
  =/  policy  policy
  =/  next  policy(trusted (my ~[[~bud ~[%web %tlon]]]))
  (expect !>(&(!(actor-changed:c policy next ~bud) !(affected policy next dm))))
++  test-adding-browser-grant-preserves-the-trusted-conversation
  =/  policy  policy
  =/  next  policy(trusted (my ~[[~bud ~[%web [%mcp 'kernel-browser']]]]))
  =/  cuts  (cutoffs:c policy next ~ ~ (my ~[[~bud ~2026.9.5]]) ~2026.9.6)
  ;:  weld
      (expect !>(!(actor-changed:c policy next ~bud)))
      (expect !>(!(affected policy next dm)))
      (expect-eq !>(~2026.9.5) !>((~(got by cuts) ~bud)))
  ==
++  test-removing-browser-grant-fences-the-trusted-conversation
  =/  policy  policy
  =/  before  policy(trusted (my ~[[~bud ~[%web [%mcp 'kernel-browser']]]]))
  (expect !>(&((actor-changed:c before policy ~bud) (affected before policy dm))))
++  test-removing-tlon-is-a-permission-change
  =/  policy  policy
  =/  tlon  policy(trusted (my ~[[~bud ~[%web %tlon]]]))
  ;:  weld
      (expect !>((actor-changed:c tlon policy ~bud)))
      (expect !>((affected tlon policy dm)))
  ==
++  test-adding-another-grant-is-still-a-permission-change
  =/  policy  policy
  =/  next  policy(trusted (my ~[[~bud ~[%web %workspace]]]))
  (expect !>(&((actor-changed:c policy next ~bud) (affected policy next dm))))
++  test-removal-and-regrant-are-not-the-same-authority
  =/  policy  policy
  =/  revoked  policy(trusted ~)
  (expect !>(&((affected policy revoked dm) (affected revoked policy dm))))
++  test-owner-handoff-preserves-unrelated-trusted-actor
  =/  policy  policy
  (expect !>(!(affected policy policy(owner `~nec) dm)))
++  test-promotion-changes-authority-even-with-same-tools
  =/  policy  policy
  (expect !>((affected policy policy(owner `~bud) dm)))
++  test-mentions-change-affects-channels-not-dms
  =/  policy  policy
  =/  dm  dm
  =/  channel  channel
  =/  next  policy(response %all)
  (expect !>(&(!(affected policy next dm) (affected policy next channel))))
++  channel
  ^-  lane:t
  [[%channel [%chat ~nec %test] ~] 7 ~[%web]]
::  A channel is shared: no one speaker's change resets it, not even the
::  owner's, only its rule or the adapter's enabled switch.
::
++  test-one-speakers-change-never-affects-a-channel
  =/  policy  policy
  =/  channel  channel
  ;:  weld
      (expect !>(!(affected policy policy(trusted ~) channel)))
      (expect !>(!(affected policy policy(owner `~bud) channel)))
      (expect !>(!(affected policy policy(allowed (silt ~[~zod])) channel)))
      (expect !>((affected policy policy(enabled |) channel)))
  ==
++  test-disable-and-enable-fence-all-actors
  =/  policy  policy
  =/  disabled  policy(enabled |)
  (expect !>(&((affected policy disabled dm) (affected disabled policy dm))))
++  test-binding-generation-is-separate-from-identity
  =/  dm  dm
  =/  sid  (identity:c to.dm)
  (expect !>(&(!=((binding:c sid 7) (binding:c sid 8)) =(sid (identity:c to.dm)))))
++  test-unrelated-edit-keeps-existing-admission-cutoff
  =/  policy  policy
  =/  new  policy(trusted (~(put by trusted.policy) ~zod ~[%skills]))
  =/  cuts  (cutoffs:c policy new ~ ~ (my ~[[~bud ~2026.9.5]]) ~2026.9.6)
  (expect !>(&(=(~2026.9.5 (~(got by cuts) ~bud)) =(~2026.9.6 (~(got by cuts) ~zod)))))
++  test-cutoff-tombstones-are-bounded
  =/  cuts  (cutoffs:c policy policy ~ ~ (my ~[[~nec ~2026.9.5]]) ~2026.9.6)
  (expect !>(!(~(has by cuts) ~nec)))
::  A channel identity names no speaker, so a channel speaker's cutoff is
::  kept through its pending input, and a DM partner's through its identity.
::
++  test-cutoffs-keep-dm-partners-and-pending-speakers
  =/  policy  policy
  =.  trusted.policy  (my ~[[~bud ~[%web]] [~nec ~[%web]] [~zod ~[%web]]])
  =/  new  policy(trusted ~)
  =/  known  (my ~[[[%dm ~bud ~] 'dm'] [[%channel [%chat ~nec %test] ~] 'room']])
  =/  prior  (my ~[[~bud ~2026.9.5] [~nec ~2026.9.5]])
  =/  kept  (cutoffs:c policy policy known (silt ~[~nec]) prior ~2026.9.6)
  =/  cut  (cutoffs:c new new known (silt ~[~nec]) prior ~2026.9.6)
  ;:  weld
      (expect-eq !>(prior) !>(kept))
      (expect-eq !>(prior) !>(cut))
      (expect-eq !>(~) !>((cutoffs:c new new ~ ~ prior ~2026.9.6)))
  ==
++  test-a-thread-has-its-own-identity
  =/  dm  dm
  =/  room=$>(%channel destination:t)  [%channel [%chat ~nec %test] ~]
  =/  sid  (identity:c room)
  ;:  weld
      (expect !>(!=(sid (identity:c room(parent `~2026.9.6)))))
      (expect !>(!=(sid (identity:c [%channel [%chat ~nec %other] ~]))))
      (expect !>(!=((identity:c to.dm) (identity:c [%dm ~bud `[~bud ~2026.9.6]]))))
  ==
++  test-dm-identity-is-unchanged
  =/  to=destination:t  [%dm ~bud ~]
  ::  The formula before sessions were keyed by destination, with the partner
  ::  as the actor.
  =/  old
    =/  scope  (scot %uv (end 7^1 (sham [0 ~bud to])))
    (cat 3 (rap 3 (rsh 3^1 (scot %p ~bud)) '-' 'dm' '-' scope ~) '-stable')
  (expect-eq !>(old) !>((identity:c to)))
::  Whether the owner is heard unmentioned in a channel follows the switch
::  and the owner's choice there, and without one whether the bot, the owner
::  or (as the gate decides) a sibling moon hosts it. Changing either is a
::  change where it changes that, and nowhere else. A rule of the channel's
::  own with the value it already had is no change.
::
++  test-the-switch-and-a-choice-change-an-owner-heard-channel-and-a-same-rule-does-not
  =/  policy  policy
  =/  sibling=@p  `@p`0x2.0000.0000
  =/  gate=owners:c
    =/  owned  |=(who=@p |(=(~lux who) =(sibling who)))
    [~zod owned owned]
  =/  changed
    |=  [host=@p change=$-(nest:ch policy:t)]
    =/  nest  [%chat host %test]
    =/  next  (change nest)
    =/  lane=lane:t  [[%channel nest ~] 7 ~[%web]]
    =/  cut  |=([b=policy:t a=policy:t] (~(has by (channel-cutoffs:c gate b a ~ ~2026.9.2)) nest))
    :~  (affected:c gate policy next lane)
        (affected:c gate next policy lane)
        (cut policy next)
        (cut next policy)
    ==
  =/  off  |=(=nest:ch policy(heard (my ~[[nest |]])))
  =/  on  |=(=nest:ch policy(heard (my ~[[nest &]])))
  =/  ruled  |=(=nest:ch policy(channels (my ~[[nest [%mentions |]]])))
  ::  The switch reaches every channel at once; the adapter moves its
  ::  channel-wide cutoff for it.
  =/  switched  |=(* policy(owner-listen |))
  ::  While the switch is off a choice changes nothing, whoever hosts the
  ::  channel.
  =/  still
    |=  [host=@p choice=?]
    =/  nest=nest:ch  [%chat host %test]
    =/  quiet  policy(owner-listen |)
    =/  next  quiet(heard (my ~[[nest choice]]))
    ?|  (affected:c gate quiet next [[%channel nest ~] 7 ~[%web]])
        (~(has by (channel-cutoffs:c gate quiet next ~ ~2026.9.2)) nest)
    ==
  ;:  weld
      (expect-eq !>(~[| | | |]) !>(~[(still ~nec &) (still ~nec |) (still ~lux &) (still ~lux |)]))
      (expect-eq !>(~[& & & &]) !>((changed ~lux off)))
      (expect-eq !>(~[& & & &]) !>((changed ~zod off)))
      (expect-eq !>(~[& & & &]) !>((changed sibling off)))
      (expect-eq !>(~[| | | |]) !>((changed ~nec off)))
      (expect-eq !>(~[| | | |]) !>((changed ~lux on)))
      (expect-eq !>(~[& & & &]) !>((changed ~nec on)))
      (expect-eq !>(~[& & | |]) !>((changed ~lux switched)))
      (expect-eq !>(~[& & | |]) !>((changed sibling switched)))
      (expect-eq !>(~[| | | |]) !>((changed ~nec switched)))
      (expect-eq !>(~[| | | |]) !>((changed ~lux ruled)))
      (expect-eq !>(~[| | | |]) !>((changed ~nec ruled)))
  ==
::  Turning sibling moon owners off or on changes who hosts a sibling moon's
::  channel. Without a choice there, that changes whether the owner is
::  heard unmentioned, so it is a change. With the owner's choice it is a
::  change only in an %off channel, which answers the owner's mention where
::  the bot or an owner hosts it, and with the choice of on, wherever it
::  is. It is none in an %off channel another ship hosts.
::
++  test-a-host-change-is-a-change-where-it-changes-what-the-owner-gets
  =/  policy  policy
  =/  sibling=@p  `@p`0x2.0000.0000
  =/  without  |=(who=@p =(~lux who))
  =/  with  |=(who=@p |(=(~lux who) =(sibling who)))
  =/  changed
    |=  [host=@p =response:t choice=(unit ?)]
    =/  nest  [%chat host %test]
    =/  ruled  policy(channels (my ~[[nest [response |]]]))
    =?  heard.ruled  ?=(^ choice)  (my ~[[nest u.choice]])
    =/  lane=lane:t  [[%channel nest ~] 7 ~[%web]]
    =/  cut
      |=  =owners:c
      (~(has by (channel-cutoffs:c owners ruled ruled ~ ~2026.9.2)) nest)
    :~  (affected:c [~zod with without] ruled ruled lane)
        (affected:c [~zod without with] ruled ruled lane)
        (cut [~zod with without])
        (cut [~zod without with])
    ==
  ;:  weld
      (expect-eq !>(~[& & & &]) !>((changed sibling %mentions ~)))
      (expect-eq !>(~[& & & &]) !>((changed sibling %off `|)))
      (expect-eq !>(~[| | | |]) !>((changed sibling %off `&)))
      (expect-eq !>(~[| | | |]) !>((changed sibling %mentions `|)))
      (expect-eq !>(~[| | | |]) !>((changed sibling %mentions `&)))
      (expect-eq !>(~[| | | |]) !>((changed ~nec %off ~)))
  ==
::  A channel answering %all, by its rule or the default, admits the owner
::  by that, so neither the switch nor the owner's choice there changes it.
::
++  test-the-switch-and-a-choice-do-not-change-an-all-channel
  =/  policy  policy
  =/  gate  (owners policy policy)
  =/  nest  [%chat ~lux %test]
  =/  lane=lane:t  [[%channel nest ~] 7 ~[%web]]
  =/  ruled  policy(channels (my ~[[nest [%all |]]]))
  =/  open  policy(response %all)
  =/  cut  |=([b=policy:t a=policy:t] (~(has by (channel-cutoffs:c gate b a ~ ~2026.9.2)) nest))
  %-  expect  !>
  %+  levy  `(list policy:t)`~[ruled open]
  |=  base=policy:t
  ?&  !(affected:c gate base base(owner-listen |) lane)
      !(affected:c gate base base(heard (my ~[[nest |]])) lane)
      !(cut base base(heard (my ~[[nest |]])))
  ==
++  test-no-owner-rule-change-for-inherited-all-unchanged-saves-or-other-channels
  =/  nest  [%chat ~lux %test]
  =/  lane=lane:t  [[%channel nest ~] 7 ~[%web]]
  =/  policy  policy
  =/  open  policy(response %all)
  =/  ruled  policy(channels (my ~[[nest [%mentions |]]]))
  =/  elsewhere  policy(channels (my ~[[[%chat ~lux %other] [%mentions |]]]))
  =/  gate  (owners policy policy)
  ;:  weld
      (expect !>(!(affected:c gate open open(channels (my ~[[nest [%all |]]])) lane)))
      (expect !>(!(affected:c gate ruled ruled lane)))
      (expect !>(!(affected:c gate policy policy lane)))
      (expect !>(!(affected:c gate policy elsewhere lane)))
      (expect !>(!(~(has by (channel-cutoffs:c gate policy elsewhere ~ ~2026.9.2)) nest)))
  ==
::  A per-place grant and a channel's own rule are separate changes: a grant
::  for another ship in an owner-heard channel changes neither the channel
::  nor its rule, and the channel gaining an open rule changes nothing the
::  grant holder's admission decides there.
::
++  test-channel-grants-and-the-owner-rule-change-separately
  =/  nest  [%chat ~lux %test]
  =/  lane=lane:t  [[%channel nest ~] 7 ~[%web]]
  =/  policy  policy
  =/  granted  policy(channel-grants (my ~[[nest (silt ~[~nec])]]))
  =/  ruled  granted(channels (my ~[[nest [%mentions &]]]))
  =/  gate  (owners policy policy)
  ;:  weld
      (expect !>(!(affected:c gate policy granted lane)))
      (expect !>(!(~(has by (channel-cutoffs:c gate policy granted ~ ~2026.9.2)) nest)))
      (expect !>((place-changed:c policy granted gate ~nec `nest)))
      (expect !>((affected:c gate granted ruled lane)))
      (expect !>(!(place-changed:c granted ruled gate ~nec `nest)))
  ==
--
