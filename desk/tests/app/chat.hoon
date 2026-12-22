/-  c=chat, cv=chat-ver, ch=channels, contacts, av=activity-ver, meta
/+  *test-agent, cc=chat-conv
/=  agent  /app/chat
|%
++  dap  %chat-test
::  ~doznec-sampel-palnet is a real moon sponsored by ~sampel-palnet.
++  moon  ~doznec-sampel-palnet
++  owner  ~sampel-palnet
::  a dm-message with a correctly-authored essay (unlike +dm-message,
::  which hardcodes ~zod as the author)
++  vouched-message
  |=  [author=ship =time =verse:ch]
  ^-  diff:dm:c
  [[author time] %add [[~[verse] author time] chat+/ ~ ~] `time]
::  the five writ-response facts +di-give-writs-diff emits for an %add,
::  for a dm keyed by .moon (the common case)
++  ex-writ-facts
  |=  [author=ship =time =verse:ch seq=@ud]
  (ex-writ-facts-for moon author time verse seq)
::  like +ex-writ-facts, but for a dm keyed by an arbitrary partner --
::  needed when the agent under test is acting AS a moon (its partner is
::  the human, not .moon)
++  ex-writ-facts-for
  |=  [who=ship author=ship =time =verse:ch seq=@ud]
  ^-  (list $-(card tang))
  =/  =whom:c  [%ship who]
  =/  =essay:c  [[~[verse] author time] chat+/ ~ ~]
  =/  =response:writs:c  [[author time] %add essay seq time]
  =/  old-response-3=[whom:v3:cv response:writs:v3:cv]
    :-  whom
    %-  v3:response-writs:v5:cc
    (v5:response-writs:v7:cc response)
  =/  old-response-4=[whom:v4:cv response:writs:v4:cv]
    [whom (v4:response-writs:v7:cc response)]
  =/  old-response-5=[whom:v5:cv response:writs:v5:cv]
    [whom (v5:response-writs:v7:cc response)]
  =/  old-response-6=[whom:c response:writs:v6:cv]
    [whom (v6:response-writs:v7:cc response)]
  =/  mp=@ta  (scot %p who)
  :~  (ex-fact ~[/ /dm/[mp] /dm/[mp]/writs] writ-response+!>(old-response-3))
      (ex-fact ~[/v1 /v1/dm/[mp] /v1/dm/[mp]/writs] writ-response-1+!>(old-response-4))
      (ex-fact ~[/v2 /v2/dm/[mp] /v2/dm/[mp]/writs] writ-response-2+!>(old-response-5))
      (ex-fact ~[/v3 /v3/dm/[mp] /v3/dm/[mp]/writs] writ-response-3+!>(old-response-6))
      (ex-fact ~[/v4 /v4/dm/[mp] /v4/dm/[mp]/writs] writ-response-4+!>([whom response]))
  ==
::  the single writ-response fact +di-give-writs-diff emits for a bot dm we
::  host: on the moon's per-identity firehose, keyed by the counterparty
++  ex-bot-fact
  |=  [bot=ship who=ship author=ship =time =verse:ch seq=@ud]
  ^-  $-(card tang)
  =/  =whom:c  [%ship who]
  =/  =essay:c  [[~[verse] author time] chat+/ ~ ~]
  =/  =response:writs:c  [[author time] %add essay seq time]
  (ex-fact ~[/v4/vouched/(scot %p bot)] writ-response-4+!>([whom response]))
::  the writ +di-ingest-diff stores for a bot dm we host, as it appears from a
::  newest/1 paged scry of the bot's inbox
++  bot-inbox-newest
  |=  [author=ship =time =verse:ch]
  ^-  paged-writs:v7:cv
  =/  =writ:c
    :-  [[author time] 1 time ~ ~ [0 ~ ~]]
    [[~[verse] author time] chat+/ ~ ~]
  =/  =writs:c  (gas:on:writs:c *writs:c ~[[time &+writ]])
  [writs ~ ~ 1 1]
::  a human DMs a bot moon: the conversation is a normal dm keyed by the
::  moon (normal facts), with delivery routed to the moon's host. a
::  follow-up send through the plain dm-action path routes the same way.
++  test-vouched-dm-human-send
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~bus, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi bot']]
  =/  =diff:dm:c  (vouched-message ~bus now.bw verse)
  ;<  caz=(list card)  bind:m
    %+  do-poke  %chat-dm-vouched-action-2
    !>(`vouched-action:dm:c`[moon moon diff])
  ;<  ~  bind:m
    %+  ex-cards  caz
    %+  welp
      ::  the counterparty is met; contacts resolves the moon via its host
      :~  %+  ex-poke  /contacts/(scot %p moon)
          [[~bus %contacts] contact-action-1+!>([%meet ~[moon]])]
      ==
    %+  welp  (ex-writ-facts ~bus now.bw verse 1)
    :~  %+  ex-poke  /dm/(scot %p moon)/proxy/diff
        [[owner dap] chat-dm-vouched-diff-2+!>(`vouched-diff:dm:c`[moon diff])]
        (ex-fact ~[/v4] %chat-dm-status !>(`status:dm:c`[moon `%inviting]))
    ==
  ::  a second message through the PLAIN dm path still routes to the host
  ::
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  diff-2=diff:dm:c  (vouched-message ~bus now.bw verse)
  ;<  caz=(list card)  bind:m
    (do-poke %chat-dm-action-2 !>(`action:dm:c`[moon diff-2]))
  =/  =whom:c  [%ship moon]
  %+  ex-cards  caz
  %+  welp
    :~  %+  ex-poke  /contacts/(scot %p moon)
        [[~bus %contacts] contact-action-1+!>([%meet ~[moon]])]
        ::  recency moved, so this send updates the unread summary
        (ex-fact ~[/unreads] %chat-unread-update !>([whom [now.bw 0 ~ ~]]))
    ==
  %+  welp  (ex-writ-facts ~bus now.bw verse 2)
  :~  %+  ex-poke  /dm/(scot %p moon)/proxy/diff
      [[owner dap] chat-dm-vouched-diff-2+!>(`vouched-diff:dm:c`[moon diff-2])]
  ==
::  the moon's OWN host can also DM its bot as a human: even though we
::  sponsor the moon, a message addressed to the moon itself is stored as a
::  normal dm and routed to the host (ourselves), not mistaken for a relay.
++  test-vouched-dm-host-self-send
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our owner, src owner)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi my own bot']]
  =/  =diff:dm:c  (vouched-message owner now.bw verse)
  ;<  caz=(list card)  bind:m
    %+  do-poke  %chat-dm-vouched-action-2
    !>(`vouched-action:dm:c`[moon moon diff])
  %+  ex-cards  caz
  %+  welp
    :~  %+  ex-poke  /contacts/(scot %p moon)
        [[owner %contacts] contact-action-1+!>([%meet ~[moon]])]
    ==
  %+  welp  (ex-writ-facts owner now.bw verse 1)
  :~  %+  ex-poke  /dm/(scot %p moon)/proxy/diff
      [[owner dap] chat-dm-vouched-diff-2+!>(`vouched-diff:dm:c`[moon diff])]
      (ex-fact ~[/v4] %chat-dm-status !>(`status:dm:c`[moon `%inviting]))
  ==
::  a host can receive its own moon's reply under the moon's id. neither
::  another transport source nor a reply id belonging to the host may pass.
::
++  test-vouched-dm-host-receives-reply-as-moon
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our owner, src owner)))
  ;<  *  bind:m  (set-scry-gate bot-scries)
  ;<  *  bind:m  (do-init dap agent)
  ;<  bw=bowl  bind:m  get-bowl
  =/  top=id:c  [owner now.bw]
  =/  post  (vouched-message owner now.bw [%inline ~['question']])
  ;<  *  bind:m
    (do-poke %chat-dm-vouched-action-2 !>(`vouched-action:dm:c`[moon moon post]))
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['answer']]
  =/  reply=id:c  [moon now.bw]
  =/  diff=diff:dm:c
    [top %reply reply ~ %add [[~[verse] [moon ~ ~] now.bw] ~] `now.bw]
  =/  fact  !>(`vouched-diff:dm:c`[moon diff])
  ;<  *  bind:m  (set-src ~ten)
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-vouched-diff-2 fact))
  ;<  *  bind:m  (set-src owner)
  =/  wrong=diff:dm:c
    [top %reply [owner now.bw] ~ %add [[~[verse] [moon ~ ~] now.bw] ~] `now.bw]
  ;<  *  bind:m
    %-  ex-fail
    (do-poke %chat-dm-vouched-diff-2 !>(`vouched-diff:dm:c`[moon wrong]))
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-vouched-diff-2 fact)
  ;<  *  bind:m
    %^  ex-response  caz  top
    |=  d=response-delta:writs:c
    ?&  ?=([%reply * * %add *] d)
        =(reply id.d)
        =(~[verse] content.reply-essay.delta.d)
        =([moon ~ ~] author.reply-essay.delta.d)
    ==
  =/  remove=diff:dm:c  [top %reply reply ~ %del ~]
  ;<  caz=(list card)  bind:m
    (do-poke %chat-dm-vouched-diff-2 !>(`vouched-diff:dm:c`[moon remove]))
  %^  ex-response  caz  top
  |=  d=response-delta:writs:c
  &(?=([%reply * * %del ~] d) =(reply id.d))
::  the host relays its bot's outbound message to the human AND stores it in
::  the bot's own inbox (keyed by [moon, human]), giving it on the moon's
::  firehose; the stored writ is scryable by the bot runner.
++  test-vouched-dm-host-relay-outbound
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our owner, src owner)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi from bot']]
  =/  =diff:dm:c  (vouched-message moon now.bw verse)
  ;<  caz=(list card)  bind:m
    %+  do-poke  %chat-dm-vouched-action-2
    !>(`vouched-action:dm:c`[moon ~bus diff])
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  %+  ex-poke  /vouched-dm/(scot %p moon)/(scot %p ~bus)
        [[~bus dap] chat-dm-vouched-diff-2+!>(`vouched-diff:dm:c`[moon diff])]
        (ex-bot-fact moon ~bus moon now.bw verse 1)
    ==
  %+  ex-scry-result
    /x/v4/vouched/(scot %p moon)/dm/(scot %p ~bus)/writs/newest/(scot %ud 1)/light
  !>((bot-inbox-newest moon now.bw verse))
::  the host stores an inbound vouched dm in the bot's inbox (keyed by
::  [moon, human]) and gives it on the moon's firehose; the stored writ is
::  scryable by the bot runner.
++  test-vouched-dm-host-relay-inbound
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ::  %vouch must actually classify the moon %bot for this to file into its
  ::  inbox -- anything else (including %unknown) now forwards instead, see
  ::  +test-vouched-dm-fwd-to-real-moon.
  ::
  ;<  *  bind:m  (set-scry-gate bot-scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our owner, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi bot']]
  =/  =diff:dm:c  (vouched-message ~bus now.bw verse)
  ;<  caz=(list card)  bind:m
    %+  do-poke  %chat-dm-vouched-diff-2
    !>(`vouched-diff:dm:c`[moon diff])
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-bot-fact moon ~bus ~bus now.bw verse 1)
    ==
  %+  ex-scry-result
    /x/v4/vouched/(scot %p moon)/dm/(scot %p ~bus)/writs/newest/(scot %ud 1)/light
  !>((bot-inbox-newest ~bus now.bw verse))
::  a bot-initiated dm arrives as a normal dm invite keyed by the moon
++  test-vouched-dm-human-receive
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~bus, src owner)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi human']]
  =/  =diff:dm:c  (vouched-message moon now.bw verse)
  ;<  caz=(list card)  bind:m
    %+  do-poke  %chat-dm-vouched-diff-2
    !>(`vouched-diff:dm:c`[moon diff])
  =/  invite-action=action:v9:av  [%add %dm-invite [%ship moon]]
  %+  ex-cards  caz
  %+  welp
    :~  (ex-poke /activity/submit [~bus %activity] activity-action-1+!>(invite-action))
        %+  ex-poke  /contacts/(scot %p moon)
        [[~bus %contacts] contact-action-1+!>([%meet ~[moon]])]
        (ex-fact ~[/ /dm/invited /v1 /v2 /v3] ships+!>(`(set ship)`(silt ~[moon])))
    ==
  %+  welp  (ex-writ-facts moon now.bw verse 1)
  :~  (ex-fact ~[/v4] %chat-dm-status !>(`status:dm:c`[moon `%invited]))
  ==
::  a vouched diff from a ship that does not sponsor the moon is rejected
++  test-vouched-dm-rejects-unvouched
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~bus, src ~ten)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =diff:dm:c  (vouched-message moon now.bw [%inline ~['spoof']])
  %-  ex-fail
  (do-poke %chat-dm-vouched-diff-2 !>(`vouched-diff:dm:c`[moon diff]))
::  a stale %bot classification must not black-hole a message once the
::  moon has actually booted: the host forwards it straight to the moon,
::  and pushes %vouch-real back to the sender -- never files it into the
::  (now-defunct) bot inbox.
::
++  test-vouched-dm-fwd-to-real-moon
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate real-scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our owner, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi bot, but you booted for real']]
  =/  =diff:dm:c  (vouched-message ~bus now.bw verse)
  ;<  caz=(list card)  bind:m
    %+  do-poke  %chat-dm-vouched-diff-2
    !>(`vouched-diff:dm:c`[moon diff])
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  %^  ex-poke  /vouched-fwd/(scot %p moon)/(scot %p ~bus)
          [moon dap]
        chat-dm-vouched-diff-2+!>(`vouched-diff:dm:c`[moon diff])
        %^  ex-poke  /vouched-real/(scot %p moon)  [~bus %vouch]
        vouch-real+!>(moon)
    ==
  ::  never filed into the bot's inbox
  ::
  %+  ex-scry-result
    /x/v4/vouched/(scot %p moon)/dm/(scot %p ~bus)/writs/newest/(scot %ud 1)/light
  !>(*paged-writs:v7:cv)
::  first contact with a moon we know NOTHING about routes via its sponsor
::  (never direct, which would strand the message if it's a never-booting
::  bot): the host handles it if the moon is its bot, or forwards it to the
::  real moon and pushes %vouch-real back. no message is lost to not-knowing.
::
++  test-unknown-moon-first-contact-routes-via-host
  (first-contact scries)
++  test-first-contact-without-vouch-routes-via-host
  %-  first-contact
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %vouch @ %$ ~] path)  `!>(|)
  ?:  ?=([%gx @ %vouch @ *] path)  ~
  (scries path)
++  first-contact
  |=  gate=scry
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate gate)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~bus, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hello, whoever you are']]
  =/  =diff:dm:c  (vouched-message ~bus now.bw verse)
  ;<  caz=(list card)  bind:m
    (do-poke %chat-dm-action-2 !>(`action:dm:c`[moon diff]))
  %+  ex-cards  caz
  %+  welp
    :~  %+  ex-poke  /contacts/(scot %p moon)
        [[~bus %contacts] contact-action-1+!>([%meet ~[moon]])]
    ==
  %+  welp  (ex-writ-facts ~bus now.bw verse 1)
  :~  %+  ex-poke  /dm/(scot %p moon)/proxy/diff
      [[owner dap] chat-dm-vouched-diff-2+!>(`vouched-diff:dm:c`[moon diff])]
      (ex-fact ~[/v4] %chat-dm-status !>(`status:dm:c`[moon `%inviting]))
  ==
::  a nacked via-host send to an unknown moon must NOT trigger the archaic
::  (pre-2024 protocol) fallback, which would resend the message directly
::  at a possibly never-booting moon.
::
++  test-vouched-nack-no-archaic-fallback
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~bus, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =diff:dm:c  (vouched-message ~bus now.bw [%inline ~['anyone home?']])
  ;<  *  bind:m
    (do-poke %chat-dm-action-2 !>(`action:dm:c`[moon diff]))
  ::  the host nacks (it doesn't know the moon either): no retry cards at
  ::  all, and in particular no archaic-protocol poke at the moon itself
  ::
  ;<  caz=(list card)  bind:m
    %^  do-agent  /dm/(scot %p moon)/proxy/diff
      [owner dap]
    [%poke-ack `~[leaf+"vouched-dm-moon-unclassified"]]
  (ex-cards caz ~)
::  a vouched dm for a sponsored moon we have NOT classified nacks: we're
::  the authority on our own moons, so we neither guess-forward (stranding
::  a never-booting bot's message) nor push %vouch-real without knowledge.
::
++  test-vouched-dm-unclassified-nacks
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our owner, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =diff:dm:c  (vouched-message ~bus now.bw [%inline ~['hi?']])
  %-  ex-fail
  (do-poke %chat-dm-vouched-diff-2 !>(`vouched-diff:dm:c`[moon diff]))
::  when we ARE the moon named in a forward, we accept our own sponsor's
::  word on who authored it and file it as a normal dm; from anyone else,
::  the forward is rejected.
::
++  test-vouched-dm-fwd-received-as-moon
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our moon, src owner)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['forwarded from the host']]
  =/  =diff:dm:c  (vouched-message ~bus now.bw verse)
  ;<  caz=(list card)  bind:m
    %+  do-poke  %chat-dm-vouched-diff-2
    !>(`vouched-diff:dm:c`[moon diff])
  =/  invite-action=action:v9:av  [%add %dm-invite [%ship ~bus]]
  ;<  ~  bind:m
    %+  ex-cards  caz
    %+  welp
      :~  (ex-poke /activity/submit [moon %activity] activity-action-1+!>(invite-action))
          %+  ex-poke  /contacts/(scot %p ~bus)
          [[moon %contacts] contact-action-1+!>([%meet ~[~bus]])]
          (ex-fact ~[/ /dm/invited /v1 /v2 /v3] ships+!>(`(set ship)`(silt ~[~bus])))
      ==
    %+  welp  (ex-writ-facts-for ~bus ~bus now.bw verse 1)
    :~  (ex-fact ~[/v4] %chat-dm-status !>(`status:dm:c`[~bus `%invited]))
    ==
  ::  a "forward" claiming .as == our.bowl from a non-sponsor is rejected
  ::
  ;<  *  bind:m  (set-src ~ten)
  %-  ex-fail
  (do-poke %chat-dm-vouched-diff-2 !>(`vouched-diff:dm:c`[moon diff]))
::  once %vouch reports a moon real, +di-proxy must drop any cached
::  .vouched-dms route to it so the next send goes direct -- otherwise the
::  cache would keep proxying through the old host forever.
::
++  test-vouch-real-clears-cached-route
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate bot-scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~bus, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi bot']]
  =/  =diff:dm:c  (vouched-message ~bus now.bw verse)
  ::  seed a cached route to the host via the normal vouched send path
  ::
  ;<  *  bind:m
    %+  do-poke  %chat-dm-vouched-action-2
    !>(`vouched-action:dm:c`[moon moon diff])
  ::  the moon has since booted for real
  ::
  ;<  *  bind:m  (set-scry-gate real-scries)
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  diff-2=diff:dm:c  (vouched-message ~bus now.bw verse)
  ;<  caz=(list card)  bind:m
    (do-poke %chat-dm-action-2 !>(`action:dm:c`[moon diff-2]))
  %+  ex-cards  caz
  %+  welp
    :~  %+  ex-poke  /contacts/(scot %p moon)
        [[~bus %contacts] contact-action-1+!>([%meet ~[moon]])]
        (ex-fact ~[/unreads] %chat-unread-update !>([[%ship moon] [now.bw 0 ~ ~]]))
        ::  the conversation is already %done (a vouched send forces this,
        ::  same as a bot auto-accept), so this self-authored second message
        ::  also submits %read and %bump activity -- not asserting the exact
        ::  payloads here, since they're incidental to what this test checks.
        (ex-poke-wire /activity/submit)
        (ex-poke-wire /activity/submit)
    ==
  %+  welp  (ex-writ-facts ~bus now.bw verse 2)
  ::  DIRECT to the moon -- not proxied through the host
  ::
  :~  %+  ex-poke  /dm/(scot %p moon)/proxy/diff
      [[moon dap] chat-dm-diff-2+!>(diff-2)]
  ==
::  "any traffic from a moon is real": a plain dm diff arriving directly
::  from a foreign moon we don't yet have a %vouch record for makes us
::  learn it %real, alongside the normal first-contact machinery.
::
++  test-dm-diff-from-moon-learns-real
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~bus, src moon)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi from a real moon']]
  =/  =diff:dm:c  (vouched-message moon now.bw verse)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  =/  invite-action=action:v9:av  [%add %dm-invite [%ship moon]]
  %+  ex-cards  caz
  %+  welp
    :~  (ex-poke /vouch-learn [our.bw %vouch] vouch-learn+!>([moon %real]))
        (ex-poke /activity/submit [~bus %activity] activity-action-1+!>(invite-action))
        %+  ex-poke  /contacts/(scot %p moon)
        [[~bus %contacts] contact-action-1+!>([%meet ~[moon]])]
        (ex-fact ~[/ /dm/invited /v1 /v2 /v3] ships+!>(`(set ship)`(silt ~[moon])))
    ==
  %+  welp  (ex-writ-facts moon now.bw verse 1)
  :~  (ex-fact ~[/v4] %chat-dm-status !>(`status:dm:c`[moon `%invited]))
  ==
++  test-dm-notification-clearing
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~zod)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi ' [%ship ~dev]]]
  =/  =diff:dm:c  (dm-message ~zod now.bw verse)
  ::  start a dm from zod
  :: ~&  'starting dm from zod'
  ;<  *  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  ;<  *  bind:m  (set-src ~dev)
  ::  accept the dm and set read
  :: ~&  'accepting dm from zod'
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  ;<  *  bind:m  (do-poke %chat-dm-rsvp !>([~zod &]))
  ;<  *  bind:m  (do-poke %chat-remark-action !>([[%ship ~zod] %read ~]))
  ::  send another dm from zod with a notification
  ;<  *  bind:m  (set-src ~zod)
  :: ~&  'sending dm from zod with notification'
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  =diff:dm:c  (dm-message ~zod now.bw verse)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  ::  expect a notification and an unread dm
  =/  =whom:c  [%ship ~zod]
  =/  =unread:unreads:c  [now.bw 1 `[[[~zod now.bw] now.bw] 1] ~]
  =/  =unreads:c  (malt [whom unread] ~)
  =/  =essay:c
    [[~[verse] ~zod now.bw] chat+/ ~ ~]
  =/  =response:writs:c  [[~zod now.bw] %add essay 3 now.bw]
  =/  old-response-3=[whom:v3:cv response:writs:v3:cv]
    :-  whom
    %-  v3:response-writs:v5:cc
    (v5:response-writs:v7:cc response)
  =/  old-response-4=[whom:v4:cv response:writs:v4:cv]
    [whom (v4:response-writs:v7:cc response)]
  =/  old-response-5=[whom:v5:cv response:writs:v5:cv]
    [whom (v5:response-writs:v7:cc response)]
  =/  old-response-6=[whom:v6:cv response:writs:v6:cv]
    [whom (v6:response-writs:v7:cc response)]
  =/  activity-action=action:v9:av
    [%add %dm-post [[~zod now.bw] now.bw] [%ship ~zod] ~[verse] &]
  ;<  *  bind:m  (ex-scry-result /x/unreads !>(unreads))
  :: ~&  'have unreads'
  ;<  *  bind:m
    %+  ex-cards  caz
    :~  (ex-poke /contacts/~zod [~dev %contacts] contact-action-1+!>([%meet ~[~zod]]))
        (ex-fact ~[/unreads] %chat-unread-update !>([whom unread]))
        (ex-poke /activity/submit [~dev %activity] activity-action-1+!>(activity-action))
        (ex-fact ~[/ /dm/~zod /dm/~zod/writs] writ-response+!>(old-response-3))
        (ex-fact ~[/v1 /v1/dm/~zod /v1/dm/~zod/writs] writ-response-1+!>(old-response-4))
        (ex-fact ~[/v2 /v2/dm/~zod /v2/dm/~zod/writs] writ-response-2+!>(old-response-5))
        (ex-fact ~[/v3 /v3/dm/~zod /v3/dm/~zod/writs] writ-response-3+!>(old-response-6))
        (ex-fact ~[/v4 /v4/dm/~zod /v4/dm/~zod/writs] writ-response-4+!>([whom response]))
    ==
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  =unread:unreads:c  [(sub now.bw ~s1) 0 ~ ~]
  :: ~&  'marked read and notification cleared'
  ;<  *  bind:m  (set-src ~dev)
  ;<  caz=(list card)  bind:m  (do-poke %chat-remark-action !>([[%ship ~zod] %read ~]))
  %+  ex-cards  caz
  :~  (ex-fact ~[/unreads] %chat-unread-update !>([whom unread]))
  ==
::  a plain DM to a moon %vouch classifies as a bot opens accepted (%done),
::  not as a pending message request -- bots auto-accept, no handshake.
++  test-bot-dm-auto-accepts
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate bot-scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~bus, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =diff:dm:c  (vouched-message ~bus now.bw [%inline ~['hi bot']])
  ;<  *  bind:m  (do-poke %chat-dm-action-2 !>(`action:dm:c`[moon diff]))
  ::  accepted, and NOT sitting in the pending/requests list
  ;<  *  bind:m  (ex-scry-result /x/dm !>(`(set ship)`(silt ~[moon])))
  (ex-scry-result /x/dm/invited !>(`(set ship)`~))
::  like +scries but %vouch classifies .moon as a bot
++  bot-scries
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %vouch @ %status @ *] path)
    `!>(`?(%unknown %real %bot)`%bot)
  (scries path)
::  like +scries but %vouch classifies .moon as real
++  real-scries
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %vouch @ %status @ *] path)
    `!>(`?(%unknown %real %bot)`%real)
  (scries path)
::  a dm we start ourselves (as %grouper does for the reciprocal dm when
::  a personal invite is redeemed) never touches /dm/invited, so the only
::  way a /v4 subscriber learns the dm exists is the %chat-dm-status fact.
::
++  test-dm-status-facts-for-dm-we-start
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi']]
  ::  we start the dm: it's %inviting until ~zod accepts
  =/  =action:dm:c  [~zod (dm-message-from ~dev now.bw verse)]
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-action-2 !>(action))
  ;<  *  bind:m  (ex-dm-status caz [~zod `%inviting] ~)
  ::  ~zod accepts
  ;<  *  bind:m  (set-src ~zod)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-rsvp !>([~zod &]))
  ;<  *  bind:m  (ex-dm-status caz [~zod `%done] ~)
  ::  a message in an existing dm doesn't re-announce it
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  =diff:dm:c  (dm-message ~zod now.bw verse)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  ;<  *  bind:m  (ex-dm-status caz ~)
  ::  we archive it
  ;<  *  bind:m  (set-src ~dev)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-archive !>(~zod))
  (ex-dm-status caz [~zod `%archive] ~)
::
++  test-dm-status-facts-for-dm-we-receive
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~zod)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi']]
  ::  ~zod starts a dm with us: it's a pending invite
  =/  =diff:dm:c  (dm-message ~zod now.bw verse)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  ;<  *  bind:m  (ex-dm-status caz [~zod `%invited] ~)
  ::  we decline: the dm is gone
  ;<  *  bind:m  (set-src ~dev)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-rsvp !>([~zod |]))
  ;<  *  bind:m  (ex-dm-status caz [~zod ~] ~)
  ::  ~zod tries again and this time we accept
  ;<  *  bind:m  (set-src ~zod)
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  =diff:dm:c  (dm-message ~zod now.bw verse)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  ;<  *  bind:m  (ex-dm-status caz [~zod `%invited] ~)
  ;<  *  bind:m  (set-src ~dev)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-rsvp !>([~zod &]))
  (ex-dm-status caz [~zod `%done] ~)
::  a dm whose newest message was deleted heads with the newest live one,
::  for unbounded and since-bounded requests alike
::
++  test-dm-heads-skip-deleted-latest
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  =/  =verse:ch  [%inline ~['hi']]
  ;<  bw=bowl  bind:m  get-bowl
  =/  first=id:c  [~dev now.bw]
  =/  =action:dm:c  [~zod (dm-message-from ~dev now.bw verse)]
  ;<  *  bind:m  (do-poke %chat-dm-action-2 !>(action))
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  second=id:c  [~dev now.bw]
  =/  =action:dm:c  [~zod (dm-message-from ~dev now.bw verse)]
  ;<  *  bind:m  (do-poke %chat-dm-action-2 !>(action))
  ::  a live latest message older than .since is not given
  ::
  ;<  *  bind:m  (ex-head-ids /x/v4/heads/(scot %da now.bw) ~)
  =/  =action:dm:c  [~zod second %del ~]
  ;<  *  bind:m  (do-poke %chat-dm-action-2 !>(action))
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  ;<  *  bind:m  (ex-head-ids /x/v4/heads [ship+~zod first]~)
  (ex-head-ids /x/v4/heads/(scot %da now.bw) [ship+~zod first]~)
::
++  test-club-heads-skip-deleted-latest
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  =/  =verse:ch  [%inline ~['hi']]
  =/  =id:club:c  0v1
  ;<  *  bind:m  (do-poke %chat-club-create !>(`create:club:c`[id (sy ~zod ~)]))
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  first=id:c  [~dev now.bw]
  ;<  *  bind:m  (club-poke id 0v0 %writ (dm-message-from ~dev now.bw verse))
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  second=id:c  [~dev now.bw]
  ;<  *  bind:m  (club-poke id 0v0 %writ (dm-message-from ~dev now.bw verse))
  ;<  *  bind:m  (club-poke id 0v0 %writ second %del ~)
  (ex-head-ids /x/v4/heads [club+id first]~)
::  +club-poke: poke .action into its club as a new event
::
::    gall gives every event fresh entropy, and +cu-uid hashes it into the
::    action's uid. without it, a repeated uid is dropped as already heard.
::
++  club-poke
  |=  =action:club:c
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(eny (shax eny.b))))
  (do-poke %chat-club-action-2 !>(action))
::  +ex-head-ids: the heads at .path are exactly .exes, by latest message id
::
++  ex-head-ids
  |=  [=path exes=(list [whom:c id:c])]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  =cage  bind:m  (got-peek path)
  =+  !<(heads=chat-heads:v7:cv q.cage)
  %+  ex-equal
    !>  %+  turn  heads
        |=([=whom:c * latest=(unit writ:c)] [whom id:(need latest)])
  !>(exes)
::  each subscription path gets club actions with the mark it declares. the
::  client watches /v4, and waits there for the %meta action of a rename.
::
++  test-club-action-facts
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  =/  =create:club:c  [0v1 (sy ~zod ~)]
  ;<  caz=(list card)  bind:m  (do-poke %chat-club-create !>(create))
  =/  marks=(list mark)
    ~[%chat-club-action %chat-club-action-1 %chat-club-action-2]
  =/  facts=(list [(list path) mark])
    %+  murn  caz
    |=  =card
    ?.  ?=([%give %fact *] card)  ~
    ?~  (find ~[p.cage.p.card] marks)  ~
    `[paths p.cage]:p.card
  =/  exes=(list [(list path) mark])
    :~  [~[/ /clubs] %chat-club-action]
        [~[/v1 /v1/clubs /v2 /v2/clubs] %chat-club-action-1]
        [~[/v3 /v3/clubs] %chat-club-action-1]
        [~[/v4 /v4/clubs] %chat-club-action-2]
    ==
  (ex-equal !>(facts) !>(exes))
::  club actions are gossiped, so we take them from any member of the
::  club, whoever wrote them, but never from a ship outside it.
::
++  test-club-writ-from-non-member
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  =/  =create:club:c  [0v1 (sy ~zod ~)]
  ;<  *  bind:m  (do-poke %chat-club-create !>(create))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi']]
  ::  ~bus is not in the club
  ;<  *  bind:m  (set-src ~bus)
  =/  =action:club:c  [0v1 0v10 %writ (dm-message-from ~bus now.bw verse)]
  ;<  *  bind:m  (ex-fail (do-poke %chat-club-action-2 !>(action)))
  ::  ~zod is invited, so it may post
  ;<  *  bind:m  (set-src ~zod)
  =/  =action:club:c  [0v1 0v11 %writ (dm-message-from ~zod now.bw verse)]
  ;<  caz=(list card)  bind:m  (do-poke %chat-club-action-2 !>(action))
  ;<  *  bind:m  (ex-post caz [~zod now.bw] ~[verse])
  ::  and forward a message we created
  =/  =action:club:c
    [0v1 0v12 %writ (dm-message-from ~dev (add now.bw ~s1) verse)]
  ;<  caz=(list card)  bind:m  (do-poke %chat-club-action-2 !>(action))
  (ex-post caz [~dev (add now.bw ~s1)] ~[verse])
::  we only learn of a club through an %init that invites us, sent by a
::  ship in the club.
::
++  test-club-init-from-non-member
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~bus)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi']]
  =/  init=action:club:c  [0v2 0v10 %init (sy ~zod ~) (sy ~dev ~) *data:meta]
  ::  ~bus is not in the club it claims to invite us to
  ;<  *  bind:m  (ex-fail (do-poke %chat-club-action-2 !>(init)))
  ::  ~zod can't invite only others
  ;<  *  bind:m  (set-src ~zod)
  =/  other=action:club:c  [0v2 0v11 %init (sy ~zod ~) (sy ~nec ~) *data:meta]
  ;<  *  bind:m  (ex-fail (do-poke %chat-club-action-2 !>(other)))
  ::  nor post to a club we don't know yet
  =/  =action:club:c  [0v2 0v12 %writ (dm-message-from ~zod now.bw verse)]
  ;<  *  bind:m  (ex-fail (do-poke %chat-club-action-2 !>(action)))
  ::  once ~zod invites us, it can post
  ;<  *  bind:m  (do-poke %chat-club-action-2 !>(init))
  ;<  caz=(list card)  bind:m  (do-poke %chat-club-action-2 !>(action))
  (ex-post caz [~zod now.bw] ~[verse])
::  we may hold a club entry with no crew yet, left by an action that
::  reached us before the club's %init. that %init must still get in.
::
++  test-club-init-for-empty-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi']]
  ::  a writ for a club we don't know leaves an entry with an empty crew
  =/  =action:club:c  [0v3 0v10 %writ (dm-message-from ~dev now.bw verse)]
  ;<  *  bind:m  (do-poke %chat-club-action-2 !>(action))
  ;<  peek=(unit (unit cage))  bind:m  (get-peek /x/clubs)
  =/  clubs  ;;((map id:club:c *) q.q:(need (need peek)))
  ;<  *  bind:m  (ex-equal !>((~(has by clubs) 0v3)) !>(&))
  ::  ~bus still can't post there
  ;<  *  bind:m  (set-src ~bus)
  =/  =action:club:c  [0v3 0v11 %writ (dm-message-from ~bus now.bw verse)]
  ;<  *  bind:m  (ex-fail (do-poke %chat-club-action-2 !>(action)))
  ::  but ~zod's %init gets in, and then ~zod can post
  ;<  *  bind:m  (set-src ~zod)
  =/  init=action:club:c  [0v3 0v12 %init (sy ~zod ~) (sy ~dev ~) *data:meta]
  ;<  *  bind:m  (do-poke %chat-club-action-2 !>(init))
  =/  =action:club:c  [0v3 0v13 %writ (dm-message-from ~zod now.bw verse)]
  ;<  caz=(list card)  bind:m  (do-poke %chat-club-action-2 !>(action))
  (ex-post caz [~zod now.bw] ~[verse])
::  creating clubs and marking chats read are for our own client only
::
++  test-club-create-from-self-only
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  =/  =create:club:c  [0v1 (sy ~zod ~)]
  ;<  *  bind:m  (do-poke %chat-club-create !>(create))
  ::  ~bus can't recreate it with itself in it
  ;<  *  bind:m  (set-src ~bus)
  =/  =create:club:c  [0v1 (sy ~bus ~)]
  ;<  *  bind:m  (ex-fail (do-poke %chat-club-create !>(create)))
  ;<  peek=(unit (unit cage))  bind:m  (get-peek /x/clubs)
  =/  clubs  ;;((map id:club:c crew:club:c) q.q:(need (need peek)))
  =/  =crew:club:c  (~(got by clubs) 0v1)
  (ex-equal !>([team hive]:crew) !>([(sy ~dev ~) (sy ~zod ~)]))
::
++  test-remark-action-from-self-only
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  =/  =create:club:c  [0v1 (sy ~zod ~)]
  ;<  *  bind:m  (do-poke %chat-club-create !>(create))
  =/  act=remark-action:c  [[%club 0v1] %read ~]
  ;<  *  bind:m  (set-src ~bus)
  ;<  *  bind:m  (ex-fail (do-poke %chat-remark-action !>(act)))
  ;<  *  bind:m  (set-src ~dev)
  ;<  *  bind:m  (do-poke %chat-remark-action !>(act))
  (pure:m ~)
::  a dm partner can only send us its own messages and reactions
::
++  test-dm-diff-author
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~zod)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi']]
  ::  ~zod can't post as ~bus
  =/  =diff:dm:c  (dm-message-from ~bus now.bw verse)
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-diff-2 !>(diff)))
  ::  not even under its own message id
  =/  =essay:c  [[~[verse] ~bus now.bw] chat+/ ~ ~]
  =/  =diff:dm:c  [[~zod now.bw] %add essay ~]
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-diff-2 !>(diff)))
  ::  its own message goes through
  =/  =diff:dm:c  (dm-message-from ~zod now.bw verse)
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  ;<  *  bind:m  (ex-post caz [~zod now.bw] ~[verse])
  ::  ~zod can't react as ~bus, but can react as itself
  =/  =diff:dm:c  [[~zod now.bw] %add-react ~bus 'x']
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-diff-2 !>(diff)))
  =/  =diff:dm:c  [[~zod now.bw] %add-react ~zod 'x']
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  %^  ex-response  caz  [~zod now.bw]
  |=(d=response-delta:writs:c =(d [%add-react ~zod 'x']))
::  a reply's parent may be ours: the reply id is what names the sender
::
++  test-dm-reply-author
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi']]
  =/  top=@da  now.bw
  =/  =action:dm:c  [~zod (dm-message-from ~dev top verse)]
  ;<  *  bind:m  (do-poke %chat-dm-action-2 !>(action))
  ;<  *  bind:m  (set-src ~zod)
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  ::  ~zod can't delete our message, or our reaction to it
  =/  =diff:dm:c  [[~dev top] %del ~]
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-diff-2 !>(diff)))
  =/  =diff:dm:c  [[~dev top] %del-react ~dev]
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-diff-2 !>(diff)))
  ::  nor a reply that isn't its own
  =/  =diff:dm:c  [[~dev top] %reply [~dev now.bw] ~ %del ~]
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-diff-2 !>(diff)))
  ::  ~zod can't reply as ~bus
  =/  =diff:dm:c
    [[~dev top] %reply [~bus now.bw] ~ %add [[~[verse] ~bus now.bw] ~] ~]
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-diff-2 !>(diff)))
  ::  not even under its own reply id
  =/  =diff:dm:c
    [[~dev top] %reply [~zod now.bw] ~ %add [[~[verse] ~bus now.bw] ~] ~]
  ;<  *  bind:m  (ex-fail (do-poke %chat-dm-diff-2 !>(diff)))
  ::  but can reply to our message as itself
  =/  =diff:dm:c
    [[~dev top] %reply [~zod now.bw] ~ %add [[~[verse] ~zod now.bw] ~] ~]
  ;<  caz=(list card)  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  %^  ex-response  caz  [~dev top]
  |=  d=response-delta:writs:c
  ?&  ?=([%reply * * %add *] d)
      =([~zod now.bw] id.d)
      =(~[verse] content.reply-essay.delta.d)
      =(~zod author.reply-essay.delta.d)
  ==
::  our dm thread reply marks the dm read and leaves the thread read,
::  whether we write it as ourselves or as our bot
::
++  test-dm-own-thread-reply-is-read
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  *  bind:m  (do-init dap agent)
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~zod)))
  ;<  bw=bowl  bind:m  get-bowl
  =/  =verse:ch  [%inline ~['hi']]
  =/  top=@da  now.bw
  ;<  *  bind:m  (do-poke %chat-dm-diff-2 !>((dm-message-from ~zod top verse)))
  ;<  *  bind:m  (set-src ~dev)
  ;<  *  bind:m  (do-poke %chat-dm-rsvp !>([~zod &]))
  ::  our reply as ourselves
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  =action:dm:c
    [~zod [~zod top] %reply [~dev now.bw] ~ %add [[~[verse] ~dev now.bw] ~] ~]
  ;<  *  bind:m  (do-poke %chat-dm-action-2 !>(action))
  ;<  *  bind:m  (ex-dm-remark ~zod (add now.bw (div ~s1 100)) ~)
  ::  our reply as our bot
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  =/  =author:c  [~dev `'bot' ~]
  =/  =action:dm:c
    [~zod [~zod top] %reply [~dev now.bw] ~ %add [[~[verse] author now.bw] ~] ~]
  ;<  *  bind:m  (do-poke %chat-dm-action-2 !>(action))
  =/  read=@da  (add now.bw (div ~s1 100))
  ;<  *  bind:m  (ex-dm-remark ~zod read ~)
  ::  ~zod's reply is unread
  ;<  *  bind:m  (wait ~s1)
  ;<  bw=bowl  bind:m  get-bowl
  ;<  *  bind:m  (set-src ~zod)
  =/  =diff:dm:c
    [[~zod top] %reply [~zod now.bw] ~ %add [[~[verse] ~zod now.bw] ~] ~]
  ;<  *  bind:m  (do-poke %chat-dm-diff-2 !>(diff))
  (ex-dm-remark ~zod read (sy [~zod top] ~))
::  +ex-dm-remark: our dm with .who was last read at .last-read and has
::  .unread-threads
::
++  ex-dm-remark
  |=  [who=ship last-read=@da unread-threads=(set id:c)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  save=vase  bind:m  get-save
  ::  past lib discipline and lib negotiate, our state and its dms
  =+  ;;([[%15 dms=(map ship *) *] *] q:(slot 7 save))
  =/  =remark:c  ;;(remark:c +<:(~(got by dms) who))
  %+  ex-equal
    !>([last-read unread-threads]:remark)
  !>([last-read unread-threads])
::  +ex-response: .caz gives a %writ-response-4 for .id that .ok accepts
::
++  ex-response
  |=  [caz=(list card) =id:c ok=$-(response-delta:writs:c ?)]
  =/  m  (mare ,~)
  ^-  form:m
  %+  ex-equal
    !>  %+  lien  caz
        |=  =card
        ?.  ?=([%give %fact * %writ-response-4 *] card)  |
        =+  !<([=whom:c =response:writs:c] q.cage.p.card)
        &(=(id id.response) (ok response.response))
  !>(&)
::  +ex-post: .caz gives the top-level post .id with .content
::
++  ex-post
  |=  [caz=(list card) =id:c content=story:ch]
  %^  ex-response  caz  id
  |=  d=response-delta:writs:c
  &(?=(%add -.d) =(content content.essay.d) =(p.id author.essay.d))
::  +ex-dm-status: the %chat-dm-status facts in .caz are exactly .exes
::
++  ex-dm-status
  |=  [caz=(list card) exes=(list status:dm:c)]
  =/  m  (mare ,~)
  ^-  form:m
  %+  ex-cards
    %+  skim  caz
    |=(=card ?=([%give %fact * %chat-dm-status *] card))
  %+  turn  exes
  |=  =status:dm:c
  (ex-fact ~[/v4] %chat-dm-status !>(status))
::
++  scries
  |=  =path
  ^-  (unit vase)
  ?+    path  ~
    [%gu @ %activity @ %$ ~]         `!>(&)
    [%gu @ %vouch @ %$ ~]            `!>(&)
    [%gu @ %search @ %$ ~]           `!>(|)
    [%gu @ %groups @ *]           `!>(&)
    [%gx @ %groups @ %volume *]   `!>(%soft)
  ::  di-proxy scrys %vouch to classify a moon target; these tests drive the
  ::  vouched relay via sein, so leave the moon %unknown (routing unaffected).
    [%gx @ %vouch @ %status @ *]  `!>(`?(%unknown %real %bot)`%unknown)
  ::
      [%gx @ %chat-test @ %~.~ %negotiate %status %~.~zod %chat-test *]
    `!>(%match)
  ==
++  dm-message
  |=  [author=ship =time =verse:ch]
  ^-  diff:dm:c
  =/  =essay:c
    [[~[verse] ~zod time] chat+/ ~ ~]
  [[author time] %add essay `time]
::  +dm-message-from: like +dm-message, but .author also writes the essay
::
++  dm-message-from
  |=  [author=ship =time =verse:ch]
  ^-  diff:dm:c
  =/  =essay:c
    [[~[verse] author time] chat+/ ~ ~]
  [[author time] %add essay ~]
--
