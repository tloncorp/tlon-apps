/-  t=harness-tlon, h=harness, g=groups-ver
/+  *test, p=harness-tlon-policy, c=harness-tlon-continuity, permissions=harness-tlon-permissions
|%
++  policy
  ^-  policy:t
  [& `~nec ~ %mentions (silt ~[~bud]) ~ ~ ~ & ~ ~]
::  The bot is ~zod, and each snapshot's own owner is its only owner.
++  owners
  |=  [before=policy:t after=policy:t]
  ^-  owners:c
  [~zod |=(who=@p =(`who owner.before)) |=(who=@p =(`who owner.after))]
::  Admission for a ship that owns nothing.
++  nobody  |=(@p |)
++  test-allowed-ships-have-web-without-peer-trust
  ;:  weld
      (expect-eq !>(`(unit (list tool-grant:h))`[~ ~[%web]]) !>((grants:p policy ~bud ~)))
      (expect !>(!(~(has by (peer-grants:p policy)) ~bud)))
      (expect-eq !>(`(unit (list tool-grant:h))`~) !>((grants:p policy ~zod ~)))
  ==
++  test-channel-only-access-does-not-grant-dms
  =/  policy  policy
  =.  policy  policy(channels (my ~[[[%chat ~nec %test] [%mentions &]]]))
  ;:  weld
      (expect !>(?=(^ (destination-grants:p ~zod policy ~zod [%channel [%chat ~nec %test] ~] ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod policy ~zod [%dm ~zod ~] ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod policy ~zod [%channel [%chat ~nec %elsewhere] ~] ~ nobody))))
  ==
::  The bot is ~zod and ~nec owns the ship. Owner-listen is on where the
::  bot or the owner hosts the channel and off where ~wes does, until the
::  owner chooses either way for the channel, and only while the switch is
::  on.
::
++  test-owner-listen-defaults-by-host-and-follows-the-owners-choice
  =/  policy  policy
  =/  owns  |=(who=@p =(~nec who))
  =/  hosts=(list @p)  ~[~zod ~nec ~wes]
  =/  row
    |=  [switch=? choice=(unit ?)]
    ^-  (list ?)
    %+  turn  hosts
    |=  host=@p
    =/  nest  [%chat host %test]
    =/  cfg  policy(owner-listen switch)
    =?  heard.cfg  ?=(^ choice)  (my ~[[nest u.choice]])
    (owner-channel:p ~zod cfg nest owns)
  ;:  weld
      (expect-eq !>(~[& & |]) !>((row & ~)))
      (expect-eq !>(~[& & &]) !>((row & `&)))
      (expect-eq !>(~[| | |]) !>((row & `|)))
      (expect-eq !>(~[| | |]) !>((row | ~)))
      (expect-eq !>(~[| | |]) !>((row | `&)))
  ==
::  An %off channel answers the owner where the bot or the owner hosts it,
::  whatever owner-listen says there, and where another ship hosts it only
::  while owner-listen is on there. It answers nobody else: not a trusted
::  ship, an allowed one or one with a grant for the channel.
::
++  test-off-answers-only-the-owner-where-hosted-or-heard
  =/  policy  policy
  =/  owns  |=(who=@p =(~nec who))
  =/  off
    %=  policy
      trusted  (my ~[[~bus ~[%web]]])
      channels  (my ~[[[%chat ~nec %test] [%off &]] [[%chat ~zod %test] [%off &]] [[%chat ~wes %test] [%off &]]])
      channel-grants  (my ~[[[%chat ~nec %test] (silt ~[~dev])]])
    ==
  =/  at  |=(host=@p `destination:t`[%channel [%chat host %test] ~])
  ::  Owner-listen off where the owner hosts, and on where ~wes does.
  =/  quiet  off(heard (my ~[[[%chat ~nec %test] |]]))
  =/  chosen  off(heard (my ~[[[%chat ~wes %test] &]]))
  ;:  weld
      (expect !>(?=(^ (destination-grants:p ~zod off ~nec (at ~nec) ~ owns))))
      (expect !>(?=(^ (destination-grants:p ~zod off ~nec (at ~zod) ~ owns))))
      (expect !>(?=(~ (destination-grants:p ~zod off ~nec (at ~wes) ~ owns))))
      (expect !>(?=(~ (destination-grants:p ~zod off ~bud (at ~nec) ~ owns))))
      (expect !>(?=(~ (destination-grants:p ~zod off ~bus (at ~nec) ~ owns))))
      (expect !>(?=(~ (destination-grants:p ~zod off ~dev (at ~nec) ~ owns))))
      (expect !>(?=(~ (destination-grants:p ~zod off ~bus (at ~zod) ~ owns))))
      (expect !>(?=(^ (destination-grants:p ~zod off ~bud [%dm ~bud ~] ~ owns))))
      (expect !>(?=(^ (destination-grants:p ~zod quiet ~nec (at ~nec) ~ owns))))
      (expect !>(?=(^ (destination-grants:p ~zod quiet(owner-listen |) ~nec (at ~nec) ~ owns))))
      (expect !>(?=(^ (destination-grants:p ~zod chosen ~nec (at ~wes) ~ owns))))
      (expect !>(?=(~ (destination-grants:p ~zod chosen ~bus (at ~wes) ~ owns))))
      (expect !>(?=(~ (destination-grants:p ~zod chosen(owner-listen |) ~nec (at ~wes) ~ owns))))
  ==
++  test-a-channel-rule-change-resets-that-channel-only
  =/  policy  policy
  =/  next  policy(channels (my ~[[[%chat ~nec %test] [%off |]]]))
  ;:  weld
      (expect !>((affected:c (owners policy next) policy next [[%channel [%chat ~nec %test] ~] 1 ~[%web]])))
      (expect !>((affected:c (owners policy next) policy next [[%channel [%chat ~nec %test] `~2026.9.1] 1 ~[%web]])))
      (expect !>(!(affected:c (owners policy next) policy next [[%channel [%chat ~nec %elsewhere] ~] 1 ~[%web]])))
      (expect !>(!(affected:c (owners policy next) policy next [[%dm ~bud ~] 1 ~[%web]])))
  ==
++  test-policy-roundtrip
  =/  policy  policy
  =.  policy  policy(channels (my ~[[[%chat ~nec %test] [%all &]]]))
  (expect-eq !>(policy) !>((json-policy:p *policy:t (policy-json:p policy))))
++  test-channel-cutoffs-preserve-unrelated-input
  =/  policy  policy
  =/  next  policy(channels (my ~[[[%chat ~nec %test] [%off |]]]))
  =/  cuts  (channel-cutoffs:c (owners policy next) policy next (my ~[[[%chat ~nec %other] ~2026.9.1]]) ~2026.9.2)
  ;:  weld
      (expect-eq !>(`@da`~2026.9.1) !>((~(got by cuts) [%chat ~nec %other])))
      (expect-eq !>(`@da`~2026.9.2) !>((~(got by cuts) [%chat ~nec %test])))
      (expect !>(!(~(has by cuts) [%chat ~nec %untouched])))
  ==
++  test-permission-save-rejects-stale-revisions
  =/  args  (pairs:enjs:format ~[['revision' %s 'stale']])
  =/  result  (apply:permissions policy 1 args)
  ?>  ?=(%| -.result)
  (expect-eq !>(409) !>(status.p.result))
++  test-permission-save-preserves-explicit-tools-without-granting-new-peer-access
  =/  policy  policy
  =.  policy  policy(trusted (my ~[[~bud ~[%skills]]]))
  =/  args
    %-  pairs:enjs:format
    :~  ['revision' %s (revision:permissions policy 1)]  ['enabled' %b &]
        ['allowedShips' %a ~[[%s '~bud'] [%s '~zod']]]  ['response' %s 'mentions']
        ['channels' %a ~]
    ==
  =/  result  (apply:permissions policy 1 args)
  ?>  ?=(%& -.result)
  ;:  weld
      (expect-eq !>(~[%skills]) !>((~(got by trusted.p.result) ~bud)))
      (expect !>(!(~(has by trusted.p.result) ~zod)))
      (expect !>((~(has in allowed.p.result) ~zod)))
  ==
++  test-mobile-format-reads-and-saves-the-native-policy
  =/  policy  policy
  =/  initial  policy(allowed (silt ~[~nec ~bud]), channels (my ~[[[%chat ~nec %test] [%all |]]]))
  =/  body  (chat-view:permissions initial)
  ?>  ?=(%o -.body)
  =.  p.body  (~(del by p.body) 'fromDefaults')
  =/  result  (chat-apply:permissions initial body)
  ?>  ?=(%& -.result)
  (expect-eq !>(initial) !>(p.result))
++  test-mobile-removal-disables-channel-and-keeps-unrelated-policy
  =/  policy  policy
  =/  initial  policy(channels (my ~[[[%chat ~nec %test] [%all |]]]))
  =/  result  (chat-apply:permissions initial (pairs:enjs:format ~[['channelRules' %o ~]]))
  ?>  ?=(%& -.result)
  (expect-eq !>(initial(channels (my ~[[[%chat ~nec %test] [%off |]]]))) !>(p.result))
++  test-mobile-does-not-promote-channel-only-ships-to-global-access
  =/  body
    %-  need
    %-  de:json:html
    '{"channelRules":{"chat/~nec/test":{"mode":"allowlist","allowedShips":["~zod"]}}}'
  =/  result  (chat-apply:permissions policy body)
  (expect !>(?=(%| -.result)))
++  test-mobile-does-not-pretend-to-save-independent-lists
  =/  body  (need (de:json:html '{"dmAllowlist":["~nec"],"defaultAuthorizedShips":["~zod"]}'))
  =/  result  (chat-apply:permissions policy body)
  (expect !>(?=(%| -.result)))
++  test-mobile-channel-update-retains-modes-and-disables-omissions
  =/  initial  policy
  =.  channels.initial
    %-  my
    :~  [[%chat ~nec %retained] [%all |]]
        [[%chat ~nec %omitted] [%mentions &]]
    ==
  =/  open-rule  (pairs:enjs:format ~[['mode' %s 'open']])
  =/  allow-rule
    %-  pairs:enjs:format
    :~  ['mode' %s 'allowlist']
        ['allowedShips' %a ~[[%s '~nec'] [%s '~bud']]]
    ==
  =/  rules
    %-  pairs:enjs:format
    :~  ['chat/~nec/retained' open-rule]
        ['chat/~nec/new' allow-rule]
    ==
  =/  result  (chat-apply:permissions initial (pairs:enjs:format ~[['channelRules' rules]]))
  ?>  ?=(%& -.result)
  =/  expected  initial
  =.  channels.expected
    %-  my
    :~  [[%chat ~nec %retained] [%all &]]
        [[%chat ~nec %omitted] [%off &]]
        [[%chat ~nec %new] [%mentions |]]
    ==
  (expect-eq !>(expected) !>(p.result))
++  test-mobile-omitted-channel-rules-preserve-policy
  =/  initial  policy
  =.  channels.initial
    (my ~[[[%chat ~nec %test] [%all |]]])
  =/  result  (chat-apply:permissions initial [%o ~])
  ?>  ?=(%& -.result)
  (expect-eq !>(initial) !>(p.result))
++  test-mobile-invalid-channel-rules-fail-closed
  =/  cases=(list @t)
    :~
      '{"channelRules":[]}'
      '{"channelRules":{"chat/~nec/test":{"mode":"unknown"}}}'
      '{"channelRules":{"chat/~nec/test":{"mode":"allowlist"}}}'
      '{"channelRules":{"chat/~nec/test":{"mode":"allowlist","allowedShips":["~zod"]}}}'
      '{"channelRules":{"chat/~nec":{"mode":"open"}}}'
      '{"channelRules":{"other/~nec/test":{"mode":"open"}}}'
    ==
  %-  zing
  %+  turn  cases
  |=  body=@t
  =/  result  (chat-apply:permissions policy (need (de:json:html body)))
  ?>  ?=(%| -.result)
  (expect-eq !>(400) !>(status.p.result))
::  ~zod has a grant for chat/~nec/test only, ~bus for its DM only. Neither
::  is on a ship-wide list.
::
++  placed
  ^-  policy:t
  =/  placed  policy
  %=  placed
    dm-grants  (silt ~[~bus])
    channel-grants  (my ~[[[%chat ~nec %test] (silt ~[~zod])]])
  ==
++  room  `destination:t`[%channel [%chat ~nec %test] ~]
::  ~nec, the explicit owner, owns the ship before and after; the bot is ~zod.
::
++  owned
  ^-  owners:c
  [~zod |=(who=@p =(~nec who)) |=(who=@p =(~nec who))]
++  test-a-channel-grant-answers-there-and-nowhere-else
  ;:  weld
      (expect !>(?=(^ (destination-grants:p ~zod placed ~zod room ~ nobody))))
      (expect !>(?=(^ (destination-grants:p ~zod placed ~zod [%channel [%chat ~nec %test] `~2026.9.1] ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod placed ~zod [%channel [%chat ~nec %other] ~] ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod placed ~zod [%dm ~zod ~] ~ nobody))))
  ==
++  test-a-dm-grant-answers-in-the-dm-and-in-no-channel
  ;:  weld
      (expect !>(?=(^ (destination-grants:p ~zod placed ~bus [%dm ~bus ~] ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod placed ~bus room ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod placed ~bus [%channel [%chat ~nec %other] ~] ~ nobody))))
  ==
++  test-a-place-grant-is-not-ship-wide-or-peer-access
  ;:  weld
      (expect-eq !>(`(unit (list tool-grant:h))`~) !>((grants:p placed ~zod ~)))
      (expect-eq !>(`(unit (list tool-grant:h))`~) !>((grants:p placed ~bus ~)))
      (expect !>(!(~(has by (peer-grants:p placed)) ~zod)))
      (expect !>(!(~(has by (peer-grants:p placed)) ~bus)))
  ==
++  test-an-off-channel-answers-nobody-and-an-open-one-everybody-despite-grants
  =/  placed  placed
  =/  off  placed(channels (my ~[[[%chat ~nec %test] [%off |]]]))
  =/  open  placed(channels (my ~[[[%chat ~nec %test] [%mentions &]]]))
  ;:  weld
      (expect !>(?=(~ (destination-grants:p ~zod off ~zod room ~ nobody))))
      (expect !>(?=(^ (destination-grants:p ~zod open ~dev room ~ nobody))))
  ==
++  test-a-channel-grant-moves-only-that-place-cutoff
  =/  placed  placed
  =/  next  placed(channel-grants (~(put by channel-grants.placed) [%chat ~nec %other] (silt ~[~bus])))
  =/  prior  (my ~[[[~bus ~] ~2026.9.1]])
  =/  ship-cuts  (my ~[[~bus ~2026.9.1]])
  =/  place-cuts  (place-cutoffs:c placed next owned prior ~2026.9.2)
  ;:  weld
      (expect-eq !>(`~2026.9.2) !>((~(get by place-cuts) [~bus `[%chat ~nec %other]])))
      (expect-eq !>(`~2026.9.1) !>((~(get by place-cuts) [~bus ~])))
      %+  expect-eq  !>(ship-cuts)
      !>((cutoffs:c placed next ~ (silt ~[~bus]) ship-cuts ~2026.9.2))
  ==
++  test-a-dm-grant-does-not-move-a-channel-cutoff
  =/  placed  placed
  =/  next  placed(dm-grants (~(put in dm-grants.placed) ~zod))
  =/  prior  (my ~[[[~zod `[%chat ~nec %test]] ~2026.9.1]])
  =/  place-cuts  (place-cutoffs:c placed next owned prior ~2026.9.2)
  ;:  weld
      (expect-eq !>(`~2026.9.2) !>((~(get by place-cuts) [~zod ~])))
      (expect-eq !>(`~2026.9.1) !>((~(get by place-cuts) [~zod `[%chat ~nec %test]])))
      (expect-eq !>(~) !>((cutoffs:c placed next ~ (silt ~[~zod]) ~ ~2026.9.2)))
  ==
++  test-removing-a-dm-grant-changes-that-dm-only
  =/  placed  placed
  =/  next  placed(dm-grants ~)
  ;:  weld
      (expect !>((place-changed:c placed next owned ~bus ~)))
      (expect !>(!(place-changed:c placed next owned ~zod `[%chat ~nec %test])))
  ==
++  test-removing-a-place-grant-beside-ship-wide-access-changes-nothing
  =/  placed  placed
  =/  wide  placed(allowed (silt ~[~zod ~bud]))
  =/  next  wide(channel-grants ~)
  ;:  weld
      (expect !>(!(place-changed:c wide next owned ~zod `[%chat ~nec %test])))
      (expect-eq !>(~) !>((place-cutoffs:c wide next owned ~ ~2026.9.2)))
  ==
::  An open channel already answers every reader.
::
++  test-a-grant-for-an-open-channels-reader-changes-nothing
  =/  policy  policy
  =/  open  policy(channels (my ~[[[%chat ~nec %test] [%mentions &]]]))
  =/  granted  open(channel-grants (my ~[[[%chat ~nec %test] (silt ~[~zod])]]))
  ;:  weld
      (expect !>(!(place-changed:c open granted owned ~zod `[%chat ~nec %test])))
      (expect-eq !>(~) !>((place-cutoffs:c open granted owned ~ ~2026.9.2)))
      ::  The removal mirror.
      (expect !>(!(place-changed:c granted open owned ~zod `[%chat ~nec %test])))
      (expect-eq !>(~) !>((place-cutoffs:c granted open owned ~ ~2026.9.2)))
  ==
::  ~bud owns the ship as a sibling moon, not as the explicit owner.
::
++  test-a-dm-grant-for-a-sibling-owner-changes-nothing
  =/  siblings=owners:c
    [~zod |=(who=@p |(=(~nec who) =(~bud who))) |=(who=@p |(=(~nec who) =(~bud who)))]
  =/  policy  policy
  =/  bare  policy(allowed ~)
  =/  bare-granted  bare(dm-grants (silt ~[~bud]))
  ;:  weld
      (expect !>(!(place-changed:c bare bare-granted siblings ~bud ~)))
      (expect-eq !>(~) !>((place-cutoffs:c bare bare-granted siblings ~ ~2026.9.2)))
      (expect !>(!(place-changed:c bare-granted bare siblings ~bud ~)))
      ::  Without sibling ownership the same grant is a change.
      (expect !>((place-changed:c bare bare-granted owned ~bud ~)))
  ==
++  test-a-channel-grant-with-no-ships-is-not-saved
  =/  policy  policy
  =/  encoded  (policy-json:p policy)
  ?>  ?=(%o -.encoded)
  =/  row  (pairs:enjs:format ~[['channel' %s 'chat/~nec/test'] ['ships' %a ~]])
  =/  saved  (json-policy:p *policy:t [%o (~(put by p.encoded) 'channelGrants' [%a ~[row]])])
  (expect-eq !>(~) !>(channel-grants.saved))
++  test-place-grants-roundtrip-through-policy-json
  (expect-eq !>(placed) !>((json-policy:p *policy:t (policy-json:p placed))))
++  test-configure-json-without-place-grants-keeps-them
  =/  encoded  (policy-json:p policy)
  ?>  ?=(%o -.encoded)
  =/  older  [%o (~(del by (~(del by p.encoded) 'dmGrants')) 'channelGrants')]
  =/  emptied
    [%o (~(put by (~(put by p.encoded) 'dmGrants' [%a ~])) 'channelGrants' [%a ~])]
  ;:  weld
      (expect-eq !>(placed) !>((json-policy:p placed older)))
      (expect-eq !>(policy) !>((json-policy:p placed emptied)))
  ==
++  many-ships
  ^-  (list @p)
  (turn (gulf 0 99) |=(n=@ud `@p`(add ~marzod n)))
++  test-more-than-64-allowed-ships-save-and-are-enforced
  =/  policy  policy
  =/  wide  policy(allowed (silt many-ships))
  =/  saved  (json-policy:p *policy:t (policy-json:p wide))
  =/  last  (add ~marzod 99)
  ;:  weld
      (expect-eq !>(100) !>(~(wyt in allowed.saved)))
      (expect !>(?=(^ (destination-grants:p ~zod saved last [%dm last ~] ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod saved (add ~marzod 100) [%dm (add ~marzod 100) ~] ~ nobody))))
  ==
++  test-more-than-64-ships-save-through-both-settings-formats
  =/  ships=json  [%a (turn many-ships |=(who=@p [%s (scot %p who)]))]
  =/  native
    %-  pairs:enjs:format
    :~  ['revision' %s (revision:permissions policy 1)]  ['enabled' %b &]
        ['allowedShips' ships]  ['response' %s 'mentions']  ['channels' %a ~]
    ==
  =/  first  (apply:permissions policy 1 native)
  =/  second  (chat-apply:permissions policy (pairs:enjs:format ~[['dmAllowlist' ships]]))
  ?>  ?=(%& -.first)
  ?>  ?=(%& -.second)
  ;:  weld
      (expect-eq !>(100) !>(~(wyt in allowed.p.first)))
      (expect-eq !>(100) !>(~(wyt in allowed.p.second)))
  ==
++  test-saving-the-app-settings-keeps-place-grants
  =/  placed  placed
  =/  initial  placed(allowed (silt ~[~nec ~bud]))
  =/  body  (chat-view:permissions initial)
  ?>  ?=(%o -.body)
  =.  p.body  (~(del by p.body) 'fromDefaults')
  =/  same  (chat-apply:permissions initial body)
  =/  fewer
    (chat-apply:permissions initial (pairs:enjs:format ~[['dmAllowlist' %a ~[[%s '~nec']]]]))
  =/  rules  (chat-apply:permissions initial (pairs:enjs:format ~[['channelRules' %o ~]]))
  ?>  ?=(%& -.same)
  ?>  ?=(%& -.fewer)
  ?>  ?=(%& -.rules)
  ;:  weld
      (expect-eq !>(initial) !>(p.same))
      %+  expect-eq  !>([dm-grants channel-grants]:initial)
      !>([dm-grants channel-grants]:p.fewer)
      %+  expect-eq  !>([dm-grants channel-grants]:initial)
      !>([dm-grants channel-grants]:p.rules)
      ::  The app's format reports the ship-wide list alone.
      %+  expect-eq  !>((chat-view:permissions initial(dm-grants ~, channel-grants ~)))
      !>((chat-view:permissions initial))
  ==
::  ~nec owns the ship and ~bud is allowed. chat/~nec/private has an
::  allowlist rule and chat/~nec/public an open one.
::
++  fenced
  ^-  policy:t
  =/  fenced  policy
  %=  fenced
    allowed  (silt ~[~nec ~bud])
    channels
      %-  my
      :~  [[%chat ~nec %private] [%mentions |]]
          [[%chat ~nec %public] [%mentions &]]
      ==
  ==
++  private  `destination:t`[%channel [%chat ~nec %private] ~]
++  ship-list
  |=  ships=(list @p)
  ^-  json
  [%a (turn ships |=(who=@p [%s (scot %p who)]))]
::  +app-save: what the app's bot settings send for .initial after the DM
::  and default lists are set to .ships: the invite list and every channel
::  rule as loaded, a rule with the list .initial had.
::
++  app-save
  |=  [initial=policy:t ships=(list @p)]
  ^-  json
  =/  body  (chat-view:permissions initial)
  ?>  ?=(%o -.body)
  =.  p.body  (~(del by p.body) 'fromDefaults')
  =.  p.body  (~(put by p.body) 'dmAllowlist' (ship-list ships))
  =.  p.body  (~(put by p.body) 'defaultAuthorizedShips' (ship-list ships))
  body
::  +rule-ships: .body with the allowlist rule of .name carrying .ships
::
++  rule-ships
  |=  [body=json name=@t ships=(list @p)]
  ^-  json
  ?>  ?=(%o -.body)
  =/  rules  (~(got by p.body) 'channelRules')
  ?>  ?=(%o -.rules)
  =/  rule
    %-  pairs:enjs:format
    :~  ['mode' %s 'allowlist']
        ['allowedShips' (ship-list ships)]
    ==
  [%o (~(put by p.body) 'channelRules' [%o (~(put by p.rules) name rule)])]
++  test-the-app-adds-a-ship-beside-an-allowlist-rule-it-did-not-touch
  =/  result  (chat-apply:permissions fenced (app-save fenced ~[~nec ~bud ~zod]))
  ?>  ?=(%& -.result)
  ;:  weld
      (expect !>(?=(^ (destination-grants:p ~zod p.result ~zod private ~ nobody))))
      (expect !>(?=(^ (destination-grants:p ~zod p.result ~zod [%dm ~zod ~] ~ nobody))))
      (expect-eq !>(channels:fenced) !>(channels.p.result))
  ==
++  test-the-app-removes-a-ship-beside-an-allowlist-rule-it-did-not-touch
  =/  result  (chat-apply:permissions fenced (app-save fenced ~[~nec]))
  ?>  ?=(%& -.result)
  ;:  weld
      (expect !>(?=(~ (destination-grants:p ~zod p.result ~bud private ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod p.result ~bud [%dm ~bud ~] ~ nobody))))
      (expect-eq !>(channels:fenced) !>(channels.p.result))
      ::  As any ship-wide removal does, it moves the ship's cutoff.
      %+  expect-eq  !>((my ~[[~bud ~2026.9.2]]))
      !>((cutoffs:c fenced p.result ~ ~ (my ~[[~bud ~2026.9.1]]) ~2026.9.2))
  ==
++  test-a-ship-the-app-removes-keeps-its-channel-grant
  =/  fenced  fenced
  =/  initial  fenced(channel-grants (my ~[[[%chat ~nec %private] (silt ~[~bud])]]))
  =/  result  (chat-apply:permissions initial (app-save initial ~[~nec]))
  ?>  ?=(%& -.result)
  ;:  weld
      (expect !>(?=(^ (destination-grants:p ~zod p.result ~bud private ~ nobody))))
      (expect !>(?=(~ (destination-grants:p ~zod p.result ~bud [%dm ~bud ~] ~ nobody))))
      %-  expect  !>
      ?=(~ (destination-grants:p ~zod p.result ~bud [%channel [%chat ~nec %elsewhere] ~] ~ nobody))
      (expect-eq !>(channel-grants.initial) !>(channel-grants.p.result))
  ==
++  test-the-app-adding-a-ship-keeps-trust-and-grants-no-peer-trust
  =/  fenced  fenced
  =/  initial  fenced(allowed (silt ~[~nec]), trusted (my ~[[~bud ~[%skills]]]))
  =/  result  (chat-apply:permissions initial (app-save initial ~[~nec ~bud ~zod]))
  ?>  ?=(%& -.result)
  ;:  weld
      (expect-eq !>(~[%skills]) !>((~(got by trusted.p.result) ~bud)))
      (expect !>(!(~(has by trusted.p.result) ~zod)))
      (expect !>(!(~(has by (peer-grants:p p.result)) ~zod)))
      (expect !>((~(has in allowed.p.result) ~zod)))
  ==
++  test-an-allowlist-rule-may-carry-the-new-ship-list
  =/  body  (rule-ships (app-save fenced ~[~nec ~bud ~zod]) 'chat/~nec/private' ~[~nec ~bud ~zod])
  =/  result  (chat-apply:permissions fenced body)
  ?>  ?=(%& -.result)
  ;:  weld
      (expect !>(?=(^ (destination-grants:p ~zod p.result ~zod private ~ nobody))))
      (expect-eq !>(channels:fenced) !>(channels.p.result))
  ==
++  test-an-allowlist-rule-with-a-list-of-its-own-is-refused
  =/  body  (rule-ships (app-save fenced ~[~nec ~bud ~zod]) 'chat/~nec/private' ~[~nec ~bus])
  =/  result  (chat-apply:permissions fenced body)
  ?>  ?=(%| -.result)
  (expect-eq !>(400) !>(status.p.result))
++  test-an-app-save-that-changes-no-list-keeps-the-policy
  =/  result  (chat-apply:permissions fenced (app-save fenced ~[~nec ~bud]))
  ?>  ?=(%& -.result)
  (expect-eq !>(fenced) !>(p.result))
::  The approvals import writes a mention-only rule for a channel, an open
::  rule for an open one and grants a ship a channel.
::
++  test-the-app-changes-the-ship-list-after-an-approvals-import
  =/  imported  policy
  =.  channels.imported
    %-  my
    :~  [[%chat ~nec %quiet] [%mentions |]]
        [[%chat ~nec %public] [%mentions &]]
    ==
  =.  channel-grants.imported  (my ~[[[%chat ~nec %quiet] (silt ~[~bus])]])
  =/  result  (chat-apply:permissions imported (app-save imported ~[~nec ~bud ~zod]))
  ?>  ?=(%& -.result)
  ;:  weld
      (expect-eq !>(channels.imported) !>(channels.p.result))
      (expect-eq !>(channel-grants.imported) !>(channel-grants.p.result))
      %-  expect  !>
      ?=(^ (destination-grants:p ~zod p.result ~zod [%channel [%chat ~nec %quiet] ~] ~ nobody))
  ==
::  With no per-place grant a ship-wide change moves the ship's cutoff
::  everywhere, as before.
::
++  test-a-ship-wide-change-without-place-grants-moves-every-cutoff
  =/  policy  policy
  =/  next  policy(allowed ~)
  ;:  weld
      (expect-eq !>(~) !>((place-cutoffs:c policy next owned ~ ~2026.9.2)))
      %+  expect-eq  !>((my ~[[~bud ~2026.9.2]]))
      !>((cutoffs:c policy next ~ ~ (my ~[[~bud ~2026.9.1]]) ~2026.9.2))
  ==
++  test-reordering-a-trusted-ships-tools-is-no-place-change
  =/  policy  policy
  =/  before  policy(trusted (my ~[[~zod ~[%web %skills]]]), dm-grants (silt ~[~zod]))
  =/  after  before(trusted (my ~[[~zod ~[%skills %web]]]))
  ;:  weld
      (expect !>(!(place-changed:c before after owned ~zod ~)))
      (expect !>(!(actor-changed:c before after ~zod)))
  ==
::  groups' can-write answer is nothing for a ship without a seat or a
::  banned one, else whether it is an admin and its roles.
::
++  test-the-bot-can-write-only-where-it-is-a-member-with-a-writer-role-or-admin
  =/  seat
    |=  [admin=? roles=(list @tas)]
    ^-  (unit [admin=? roles=(set @tas)])
    `[admin (silt roles)]
  ;:  weld
      ::  member, empty writers
      (expect !>((writable:permissions ~ (seat | ~))))
      ::  member without, and with, a writer role
      (expect !>(!(writable:permissions (silt ~[%poster]) (seat | ~[%member]))))
      (expect !>((writable:permissions (silt ~[%poster]) (seat | ~[%member %poster]))))
      ::  admin
      (expect !>((writable:permissions (silt ~[%poster]) (seat & ~))))
  ==
::  A banned bot keeps its seat, but groups answers nothing for it.
::
++  test-a-banned-bot-cannot-write-even-where-anyone-may
  ;:  weld
      (expect !>(!(writable:permissions ~ ~)))
      (expect !>(!(writable:permissions (silt ~[%poster]) ~)))
  ==
::  ~nec owns the ship; owner-listen is off, and the owner chose it off in
::  one channel and on in another.
::
++  listening
  ^-  policy:t
  =/  listening  policy
  %=  listening
    owner-listen  |
    heard  (my `(list [p=[?(%chat %diary %heap) @p @tas] q=?])`~[[[%chat ~nec %test] |] [[%heap ~wes %pics] &]])
  ==
++  test-owner-listen-roundtrips-through-policy-json
  =/  encoded  (policy-json:p listening)
  ?>  ?=(%o -.encoded)
  ;:  weld
      (expect-eq !>(listening) !>((json-policy:p *policy:t encoded)))
      %+  expect-eq
        !>  `json`[%o (my ~[['chat/~nec/test' %b |] ['heap/~wes/pics' %b &]])]
      !>  (~(got by p.encoded) 'ownerListenChannels')
  ==
++  test-configure-json-without-owner-listen-keeps-it-and-an-empty-object-clears-the-choices
  =/  listening  listening
  =/  encoded  (policy-json:p policy)
  ?>  ?=(%o -.encoded)
  =/  older  [%o (~(del by (~(del by p.encoded) 'ownerListen')) 'ownerListenChannels')]
  =/  cleared  [%o (~(put by p.encoded) 'ownerListenChannels' [%o ~])]
  =/  switched  [%o (~(del by (~(put by p.encoded) 'ownerListen' [%b |])) 'ownerListenChannels')]
  =/  listed
    [%o (~(put by p.encoded) 'ownerListenChannels' [%a ~[[%s 'chat/~nec/test']]])]
  ;:  weld
      (expect-eq !>(listening) !>((json-policy:p listening older)))
      (expect-eq !>(policy) !>((json-policy:p listening cleared)))
      (expect-eq !>(listening(owner-listen |)) !>((json-policy:p listening(owner-listen &) switched)))
      (expect !>(?=(~ (mole |.((json-policy:p listening listed))))))
  ==
::  Neither settings format shows owner-listen, and saving either, a channel
::  turned off included, keeps it as saved.
::
++  test-settings-saves-keep-owner-listen-and-its-choices
  =/  listening  listening
  =/  initial  listening(channels (my ~[[[%chat ~nec %test] [%all |]]]))
  =/  native
    %-  pairs:enjs:format
    :~  ['revision' %s (revision:permissions initial 1)]  ['enabled' %b &]
        ['allowedShips' %a ~[[%s '~bud'] [%s '~zod']]]  ['response' %s 'all']
        ['channels' %a ~]
    ==
  =/  first  (apply:permissions initial 1 native)
  =/  second  (chat-apply:permissions initial (pairs:enjs:format ~[['channelRules' %o ~]]))
  ?>  ?=(%& -.first)
  ?>  ?=(%& -.second)
  ;:  weld
      (expect-eq !>([owner-listen heard]:initial) !>([owner-listen heard]:p.first))
      (expect-eq !>([owner-listen heard]:initial) !>([owner-listen heard]:p.second))
      (expect-eq !>((chat-view:permissions policy)) !>((chat-view:permissions listening)))
      (expect-eq !>((shown policy)) !>((shown listening)))
      ::  The revision covers them, so a save from before a change is refused.
      (expect !>(!=((revision:permissions policy 1) (revision:permissions listening 1))))
  ==
++  shown
  |=  =policy:t
  ^-  (map @t json)
  =/  view  (view:permissions policy 1)
  ?>  ?=(%o -.view)
  (~(del by p.view) 'revision')
::  ~nec owns the ship, ~bud is allowed and ~wes is on the group invite
::  list.
::
++  inviting
  ^-  policy:t
  =/  inviting  fenced
  inviting(invite-allowed (silt ~[~wes]))
::  +invite-save: .body with the group invite list set to .ships
::
++  invite-save
  |=  [body=json ships=(list @p)]
  ^-  json
  ?>  ?=(%o -.body)
  [%o (~(put by p.body) 'groupInviteAllowlist' (ship-list ships))]
::  +listed: the ships .view reports under .key
::
++  listed
  |=  [view=json key=@t]
  ^-  (set @p)
  ?>  ?=(%o -.view)
  (silt ((ar:dejs:format (se:dejs:format %p)) (~(got by p.view) key)))
++  test-the-app-shows-the-owner-and-the-invite-list-as-who-may-invite
  =/  inviting  inviting
  ;:  weld
      %+  expect-eq  !>((silt ~[~nec ~wes]))
      !>((listed (chat-view:permissions inviting) 'groupInviteAllowlist'))
      %+  expect-eq  !>((silt ~[~wes]))
      !>((listed (chat-view:permissions inviting(owner ~)) 'groupInviteAllowlist'))
      ::  The DM and default lists show the ship-wide list alone.
      %+  expect-eq  !>((silt ~[~nec ~bud]))
      !>((listed (chat-view:permissions inviting) 'dmAllowlist'))
      %+  expect-eq  !>((silt ~[~nec ~bud]))
      !>((listed (chat-view:permissions inviting) 'defaultAuthorizedShips'))
  ==
++  test-an-app-save-that-changes-only-the-invite-list-saves-it-and-leaves-the-ship-wide-list
  =/  body  (invite-save (app-save inviting ~[~nec ~bud]) ~[~nec ~wes ~dev])
  =/  result  (chat-apply:permissions inviting body)
  ?>  ?=(%& -.result)
  =/  inviting  inviting
  (expect-eq !>(inviting(invite-allowed (silt ~[~wes ~dev]))) !>(p.result))
++  test-an-app-save-that-changes-the-ship-wide-list-leaves-the-invite-list
  =/  result  (chat-apply:permissions inviting (app-save inviting ~[~nec ~bud ~zod]))
  ?>  ?=(%& -.result)
  ;:  weld
      (expect-eq !>((silt ~[~wes])) !>(invite-allowed.p.result))
      (expect !>((~(has in allowed.p.result) ~zod)))
  ==
::  As the DM and default lists must stay one list, a save that changes the
::  DM list alone is refused, whatever the invite list says.
::
++  test-an-app-save-that-changes-only-the-dm-list-is-refused
  =/  body  (app-save inviting ~[~nec ~bud ~zod])
  ?>  ?=(%o -.body)
  =.  p.body  (~(put by p.body) 'defaultAuthorizedShips' (ship-list ~[~nec ~bud]))
  =/  result  (chat-apply:permissions inviting body)
  ?>  ?=(%| -.result)
  (expect-eq !>(400) !>(status.p.result))
::  The owner the app shows on the invite list is not stored there.
::
++  test-the-owner-on-the-invite-list-is-not-stored
  =/  saved  (chat-apply:permissions inviting (app-save inviting ~[~nec ~bud]))
  =/  dropped  (chat-apply:permissions inviting (invite-save (app-save inviting ~[~nec ~bud]) ~[~wes]))
  ?>  ?=(%& -.saved)
  ?>  ?=(%& -.dropped)
  ;:  weld
      (expect-eq !>(inviting) !>(p.saved))
      (expect-eq !>((silt ~[~wes])) !>(invite-allowed.p.dropped))
      %+  expect-eq  !>((silt ~[~nec ~wes]))
      !>((listed (chat-view:permissions p.dropped) 'groupInviteAllowlist'))
  ==
::  Removing a ship from either list leaves it on the other.
::
++  test-removing-a-ship-from-one-list-leaves-it-on-the-other
  =/  inviting  inviting
  =/  both  inviting(invite-allowed (silt ~[~bud ~wes]))
  =/  off-dm  (chat-apply:permissions both (app-save both ~[~nec]))
  =/  off-invites  (chat-apply:permissions both (invite-save (app-save both ~[~nec ~bud]) ~[~nec ~wes]))
  ?>  ?=(%& -.off-dm)
  ?>  ?=(%& -.off-invites)
  ;:  weld
      (expect !>(!(~(has in allowed.p.off-dm) ~bud)))
      (expect-eq !>((silt ~[~bud ~wes])) !>(invite-allowed.p.off-dm))
      (expect !>((~(has in allowed.p.off-invites) ~bud)))
      (expect-eq !>((silt ~[~wes])) !>(invite-allowed.p.off-invites))
  ==
::  A save without the invite list, such as one with the DM list alone,
::  keeps it.
::
++  test-a-save-without-the-invite-list-keeps-it
  =/  partial  (chat-apply:permissions inviting (pairs:enjs:format ~[['dmAllowlist' (ship-list ~[~nec ~bud ~zod])]]))
  ?>  ?=(%& -.partial)
  ;:  weld
      (expect-eq !>((silt ~[~wes])) !>(invite-allowed.p.partial))
      (expect !>((~(has in allowed.p.partial) ~zod)))
  ==
++  test-an-invite-list-with-an-entry-that-is-no-ship-refuses-the-whole-save
  =/  body  (app-save inviting ~[~nec ~bud ~zod])
  ?>  ?=(%o -.body)
  =.  p.body  (~(put by p.body) 'groupInviteAllowlist' [%a ~[[%s '~wes'] [%s 'wes']]])
  =/  result  (chat-apply:permissions inviting body)
  ?>  ?=(%| -.result)
  (expect-eq !>(400) !>(status.p.result))
::  A channel allowlist rule answers the ship-wide list, so one carrying the
::  invite list is a list of its own.
::
++  test-an-allowlist-rule-carrying-the-invite-list-is-refused
  =/  body  (rule-ships (app-save inviting ~[~nec ~bud]) 'chat/~nec/private' ~[~nec ~wes])
  =/  result  (chat-apply:permissions inviting body)
  ?>  ?=(%| -.result)
  (expect-eq !>(400) !>(status.p.result))
++  test-the-invite-list-roundtrips-through-policy-json-and-configure-without-it-keeps-it
  =/  inviting  inviting
  =/  encoded  (policy-json:p inviting)
  ?>  ?=(%o -.encoded)
  =/  older  [%o (~(del by p.encoded) 'inviteAllowed')]
  =/  emptied  [%o (~(put by p.encoded) 'inviteAllowed' [%a ~])]
  =/  owned  [%o (~(put by p.encoded) 'inviteAllowed' (ship-list ~[~nec ~wes]))]
  ;:  weld
      (expect-eq !>(inviting) !>((json-policy:p *policy:t encoded)))
      (expect-eq !>(inviting) !>((json-policy:p inviting older)))
      (expect-eq !>(fenced) !>((json-policy:p inviting emptied)))
      ::  An owner sent on the list is stored as sent, and reported back.
      =/  stored  (json-policy:p fenced owned)
      ;:  weld
        (expect-eq !>(inviting(invite-allowed (silt ~[~nec ~wes]))) !>(stored))
        (expect-eq !>(stored) !>((json-policy:p fenced (policy-json:p stored))))
      ==
  ==
--
