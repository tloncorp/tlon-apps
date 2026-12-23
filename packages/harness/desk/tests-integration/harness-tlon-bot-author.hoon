::  Full adapter, synthetic scries only; no emitted cards are executed.
::  Admission records whether a channel message's own author has a bot profile,
::  and a ledger refusal or a failed route setup ends its admission without
::  stopping catch-up. A reaction to one of the bot's messages starts a quiet
::  turn.
::  -test /=harness=/tests-integration/harness-tlon-bot-author
/-  t=harness-tlon, hh=harness-hand, a=activity-ver, dv=channels-ver, cv=chat-ver,
    g=groups-ver, h=harness, ad=harness-adapter
/+  *test-agent, policy=harness-tlon-policy, continuity=harness-tlon-continuity,
    codec=harness-acp, hd=harness-hand, workspace-plan=harness-tlon-workspace-plan,
    paths=harness-tlon-paths, onboarding=harness-tlon-onboarding
/=  adapter  /app/harness-tlon
/=  channel-read  /tests-integration/harness-tlon-channel-read
|%
+$  outcome  [cards=(list card) saved=state-14:t]
+$  post-row  [@da (may:v9:dv post:v9:dv)]
+$  reply-row  [@da (may:v9:dv reply:v9:dv)]
::  What local %channels holds. Any %channels read not answered here or by
::  +governed's channel read blocks the test.
+$  native
  $:  up=?
      has=?
      top=@da
      posts=(list post-row)
      replies=(unit (list reply-row))
  ==
++  now  ~2026.10.1..00.00.10
++  parent-at  ~2026.10.1..00.00.02
++  message-at  ~2026.10.1..00.00.05
++  nest  [%chat ~nec %general]
++  bot  `author:v9:dv`[~nec `'Bot' ~]
++  fixture
  ^-  state-14:t
  =/  s=state-14:t  *state-14:t
  %=  s  owner-initialized  1  policy  [& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~]  watching  &
    activity-through  ~2026.10.1
  ==
++  post-event
  |=  actor=@p
  ^-  incoming-event:v8:a
  [%post [[actor message-at] message-at] nest [~nec %home] ~[[%inline ~['hello']]] &]
++  reply-event
  ^-  incoming-event:v8:a
  :*  %reply  [[~nec message-at] message-at]  [[~nec parent-at] parent-at]
      nest  [~nec %home]  ~[[%inline ~['hello']]]  &
  ==
++  dm-event
  ^-  incoming-event:v8:a
  [%dm-post [[~nec message-at] message-at] [%ship ~nec] ~[[%inline ~['hello']]] |]
++  post
  |=  [at=@da who=author:v9:dv]
  ^-  post-row
  =/  p=post:v9:dv  *post:v9:dv
  [at %& p(id at, author who)]
++  reply
  |=  [at=@da who=author:v9:dv]
  ^-  reply-row
  =/  r=reply:v9:dv  *reply:v9:dv
  [at %& r(id at, parent-id parent-at, author who)]
++  tombstone
  |=  at=@da
  ^-  post-row
  [at %| [at bot 1 now]]
++  reply-tombstone
  |=  [at=@da who=author:v9:dv]
  ^-  reply-row
  [at %| [at who 0 now]]
++  base
  /(scot %p ~zod)/channels/(scot %da now)/v4/chat/(scot %p ~nec)/general
++  base-5
  /(scot %p ~zod)/channels/(scot %da now)/v5/chat/(scot %p ~nec)/general
::  A post row as the newer protocol reads it, which reply blobs need.
++  newer-post
  |=  row=post-row
  ^-  [@da (may:v10:dv post:v10:dv)]
  =/  [at=@da value=(may:v9:dv post:v9:dv)]  row
  ?:  ?=(%| -.value)  [at value]
  =/  p=post:v10:dv  *post:v10:dv
  =/  e  +.+.+.value
  [at %& p(id at, content content.e, author author.e, sent sent.e, blob blob.e)]
++  newer-reply
  |=  row=reply-row
  ^-  [@da (may:v10:dv reply:v10:dv)]
  =/  [at=@da value=(may:v9:dv reply:v9:dv)]  row
  ?:  ?=(%| -.value)  [at value]
  =/  r=reply:v10:dv  *reply:v10:dv
  =/  e  +.+.+.value
  [at %& r(id at, parent-id parent-id.+.value, content content.e, author author.e, sent sent.e)]
::  .native as the channel read sees it: .nest, when held, names ~nec/home
::  in its permissions.
++  governed
  |=  =native
  ^-  native:channel-read
  [& up.native ?.(has.native ~ (my ~[[nest [~nec %home]]])) ~]
++  channels
  |=  [=native =path]
  ^-  (unit vase)
  =/  read  (answer:channel-read (governed native) path)
  ?^  read  u.read
  ?:  =(path [%gu (scot %p ~zod) %channels (scot %da now) %$ ~])  `!>(up.native)
  ?.  up.native  ~
  ?:  ?=([%gx @ %channels @ %v5 %v-channels %noun ~] path)
    ?.  has.native  `!>(`v-channels:v10:dv`~)
    =/  chan=v-channel:v10:dv  *v-channel:v10:dv
    =.  load.net.chan  &
    =.  group.perm.chan  [~nec %home]
    `!>(`v-channels:v10:dv`(my ~[[[%chat ~nec %general] chan]]))
  ?:  =(path [%gu base])  `!>(has.native)
  ?.  has.native  ~
  =/  page  /posts/older/(scot %ud +(top.native))/1/outline/channel-posts-4
  ?:  =(path [%gx (weld base page)])
    `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ posts.native) ~ ~ 0 0])
  =/  blob  (blob-read native path)
  ?^  blob  blob
  ?~  replies.native  ~
  =/  page
    %+  weld  base
    /posts/post/id/(scot %ud parent-at)/replies/older/(scot %ud +(message-at))/1/channel-replies-4
  ?.  =(path [%gx page])  ~
  `!>(`replies:v9:dv`(gas:on-replies:v9:dv ~ u.replies.native))
::  The message's own post, read for its blob as the newer protocol reads
::  it: a one-post page, or one reply, at the exclusive bound in .path.
++  blob-read
  |=  [=native =path]
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?:  ?=([%gx @ %channels @ %v5 %chat @ %general %posts %older @ %'1' %outline %channel-posts-5 ~] path)
    =/  at=@da  (dec (slav %ud (snag 10 parts)))
    =/  rows  (skim (turn posts.native newer-post) |=([key=@da *] =(key at)))
    `!>(`paged-posts:v10:dv`[(gas:on-posts:v10:dv ~ rows) ~ ~ 0 0])
  ?.  ?=  [%gx @ %channels @ %v5 %chat @ %general %posts %post %id @ %replies %older @ %'1' %channel-replies-5 ~]
      path
    ~
  =/  at=@da  (dec (slav %ud (snag 14 parts)))
  =/  rows  (skim (turn (fall replies.native ~) newer-reply) |=([key=@da *] =(key at)))
  `!>(`replies:v10:dv`(gas:on-replies:v10:dv ~ rows))
::  No bot-author read: every %channels page blocks, and only the reads of
::  a message's own blob are answered, finding nothing.
++  unread
  ^-  (unit native)
  ~
++  unread-channels
  |=  =path
  ^-  (unit vase)
  =/  read  (answer:channel-read (governed [& & now ~ ~]) path)
  ?^  read  u.read
  ?:  =(path [%gu (scot %p ~zod) %channels (scot %da now) %$ ~])  `!>(&)
  ?:  =(path [%gu base])  `!>(&)
  ?:  ?=([%gx @ %channels @ %v5 %v-channels %noun ~] path)
    =/  chan=v-channel:v10:dv  *v-channel:v10:dv
    =.  load.net.chan  &
    =.  group.perm.chan  [~nec %home]
    `!>(`v-channels:v10:dv`(my ~[[[%chat ~nec %general] chan]]))
  (blob-read [& & now ~ ~] path)
++  defaults
  ^-  json
  %-  pairs:enjs:format
  :~  ['url' s+'']  ['model' s+'']  ['headers' a+~]  ['system' s+'']
      ['max-context' n+'1']  ['tools' a+~]
  ==
::  Our bowl at .now, with the head and Activity watches acknowledged.
++  watched
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  %-  jab-bowl
  |=  b=bowl
  =.  wex.b  (~(put by wex.b) [/head ~zod %harness] [& /hand-events])
  b(wex (~(put by wex.b) [/activity ~zod %activity] [& /v6]))
++  run
  |=  [saved=state-14:t event=incoming-event:v8:a native=(unit native)]
  (run-in ~ saved event native)
::  .run, with Groups holding .groups, whose channels anyone seated may read.
++  run-in
  |=  [=groups:v9:g saved=state-14:t event=incoming-event:v8:a native=(unit native)]
  (run-full groups saved event native ~)
::  .run-in, with ~nec's DM post at .message-at, or his channel reply
::  there, carrying .blob.
++  run-full
  |=  $:  =groups:v9:g  saved=state-14:t  event=incoming-event:v8:a
          native=(unit native)  blob=(unit @t)
      ==
  =/  m  (mare ,outcome)
  ^-  form:m
  =/  =stream:v10:a
    (put:on-stream:v10:a ~ message-at [;;(incoming-event:v10:a event) | |])
  ;<  ~  bind:m  watched
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([@ @ %channels *] path)
      =/  got  ?~(native (unread-channels path) (channels u.native path))
      ::  Older replies carry no blob, so .blob is put on the newer read.
      ?.  &(?=(^ blob) ?=(^ got) ?=([%gx @ %channels @ %v5 @ @ @ %posts %post *] path))
        got
      =/  rows  (tap:on-replies:v10:dv !<(replies:v10:dv u.got))
      =/  with
        %+  turn  rows
        |=  [at=@da value=(may:v10:dv reply:v10:dv)]
        ^-  [@da (may:v10:dv reply:v10:dv)]
        ?.  ?=(%& -.value)  [at value]
        =/  r=reply:v10:dv  +.value
        [at %& r(blob blob)]
      `!>(`replies:v10:dv`(gas:on-replies:v10:dv ~ with))
    ?:  ?=([%gu @ %chat @ %dm @ ~] path)  `!>(&)
    ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
    =/  dm-page
      %+  weld  (dm-writs:~(. paths [~zod now]) ~nec)
      /older/(scot %ud +(message-at))/1/light/chat-paged-writs-4
    ?:  =(path [%gx dm-page])
      =/  w=writ:v7:cv  *writ:v7:cv
      =/  page=paged-writs:v7:cv  *paged-writs:v7:cv
      =/  row  [message-at %& w(id [~nec message-at], author ~nec, blob blob)]
      `!>(page(writs (gas:on:writs:v7:cv ~ ~[row])))
    ?:  ?=([%gx @ %chat @ %v4 %dm @ %writs %older *] path)  `!>(*paged-writs:v7:cv)
    ::  harness-tlon-steward covers the Steward lease.
    ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
    ::  No group is read on its own, so no speaker is alone with the bot.
    ?:  ?=([%gu @ %groups @ %groups @ @ ~] path)  `!>(|)
    ?:  ?=([%gd @ %groups @ %$ ~] path)  `!>(%groups)
    ?:  ?=([%cu @ %groups @ %mar %groups-3 %hoon ~] path)  `!>(&)
    ?:  ?=([%gx @ %groups @ %v3 %groups %noun ~] path)  `!>(*groups:v11:g)
    ?:  =(%$ (rear path))  `!>(&)
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
    ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>(`(set @p)`~)
    ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)  `!>(groups)
    ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([@p *] &))
    ?:  ?=([%gx @ %activity @ %v6 %all %noun ~] path)  `!>(stream)
    ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(*state:hh)
    ?:  ?=([%gx @ %harness @ %cron-session @ %noun ~] path)  `!>(~)
    ?:  ?=([%gx @ %harness @ %proactive-owner %noun ~] path)  `!>(`(unit @p)`~)
    ?:  ?=([%gx @ %harness @ %sessions %json ~] path)  `!>(`json`[%a ~])
    ?:  ?=([%gx @ %harness @ %defaults %json ~] path)  `!>(defaults)
    ~
  ::  Loading an acknowledged Activity watch catches up on the stream.
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
++  kinds
  |=  out=outcome
  ^-  (list @t)
  (turn notices.saved.out |=(n=notice:t kind.n))
::  Admitted with .kind, one job, and catch-up past the row.
++  admitted
  |=  [kind=@t out=(form-raw outcome)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=outcome  bind:m  out
  ;<  ~  bind:m  (ex-equal !>((kinds got)) !>(`(list @t)`~[kind]))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.got)) !>(1))
  (ex-equal !>(activity-through.saved.got) !>(message-at))
::  Refused before admission: no notice, no new job, catch-up past the row.
++  refused
  |=  [jobs=@ud out=(form-raw outcome)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=outcome  bind:m  out
  ;<  ~  bind:m  (ex-equal !>((kinds got)) !>(`(list @t)`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.got)) !>(jobs))
  (ex-equal !>(activity-through.saved.got) !>(message-at))
::
::  +run answers only what a head from before the index serves, as a reload
::  of the desk does while the adapter loads, so loading reads no index.
::
++  test-adapter-loads-and-admits-against-a-head-without-the-index
  %-  eval-mare
  %+  admitted  'message'
  (run fixture (post-event ~nec) `[& & message-at ~[(post message-at ~nec)] ~])
++  test-bot-profile-post-is-a-bot-message
  %-  eval-mare
  %+  admitted  'bot-message'
  (run fixture (post-event ~nec) `[& & message-at ~[(post message-at bot)] ~])
++  test-bare-ship-post-is-a-message
  %-  eval-mare
  %+  admitted  'message'
  (run fixture (post-event ~nec) `[& & message-at ~[(post message-at ~nec)] ~])
++  test-deleted-bot-post-keeps-its-author
  %-  eval-mare
  %+  admitted  'bot-message'
  (run fixture (post-event ~nec) `[& & message-at ~[(tombstone message-at)] ~])
++  test-bot-post-makes-the-same-job-and-route-as-a-person-post
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  bot-out=outcome  bind:m
    (run fixture (post-event ~nec) `[& & message-at ~[(post message-at bot)] ~])
  ;<  person=outcome  bind:m
    (run fixture (post-event ~nec) `[& & message-at ~[(post message-at ~nec)] ~])
  =/  same  |=(s=state-14:t s(notices ~))
  ;<  ~  bind:m  (ex-equal !>((same saved.bot-out)) !>((same saved.person)))
  (ex-equal !>(cards.bot-out) !>(cards.person))
++  test-bot-reply-under-a-person-post-is-a-bot-message
  %-  eval-mare
  %+  admitted  'bot-message'
  %^  run  fixture  reply-event
  `[& & parent-at ~[(post parent-at ~nec)] `~[(reply message-at bot)]]
++  test-person-reply-under-a-bot-post-is-a-message
  %-  eval-mare
  %+  admitted  'message'
  %^  run  fixture  reply-event
  `[& & parent-at ~[(post parent-at bot)] `~[(reply message-at ~nec)]]
++  test-deleted-reply-keeps-its-author
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  admitted  'bot-message'
    %^  run  fixture  reply-event
    `[& & parent-at ~[(post parent-at ~nec)] `~[(reply-tombstone message-at bot)]]
  %+  admitted  'message'
  %^  run  fixture  reply-event
  `[& & parent-at ~[(post parent-at ~nec)] `~[(reply-tombstone message-at ~nec)]]
::
++  test-unreadable-message-is-admitted-as-a-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  %channels is not running.
  ;<  ~  bind:m  (admitted 'message' (run fixture (post-event ~nec) `[| & message-at ~[(post message-at bot)] ~]))
  ::  The bot left the channel.
  (admitted 'message' (run fixture (post-event ~nec) `[& | message-at ~[(post message-at bot)] ~]))
++  test-missing-post-is-a-message-whatever-its-neighbor
  %-  eval-mare
  %+  admitted  'message'
  (run fixture (post-event ~nec) `[& & message-at ~[(post parent-at bot)] ~])
++  test-missing-or-deleted-parent-is-a-message-and-reads-no-replies
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  The replies page would block: only the parent page is answered.
  ;<  ~  bind:m
    %+  admitted  'message'
    (run fixture reply-event `[& & parent-at ~[(post ~2026.10.1..00.00.01 bot)] ~])
  %+  admitted  'message'
  (run fixture reply-event `[& & parent-at ~[(tombstone parent-at)] ~])
++  test-missing-reply-is-a-message-whatever-its-neighbor
  %-  eval-mare
  %+  admitted  'message'
  %^  run  fixture  reply-event
  `[& & parent-at ~[(post parent-at ~nec)] `~[(reply ~2026.10.1..00.00.03 bot)]]
::
++  test-no-read-for-a-message-before-a-channel-cutoff
  %-  eval-mare
  =/  saved  fixture
  (refused 0 (run saved(channel-after now) (post-event ~nec) unread))
++  test-no-read-for-an-input-already-pending
  %-  eval-mare
  =/  event  (post-event ~nec)
  =/  rules=policy:t  policy:fixture
  =/  input=input:t  (need (normalize:policy ~zod now rules event))
  =/  sid  (identity:continuity to.input)
  =/  saved  fixture
  =.  jobs.saved  (my ~[[(sham [0 input]) [input sid %bind '']]])
  =.  routes.saved  (my ~[[sid ['binding' %ready]]])
  (refused 1 (run saved event unread))
::  At the job cap, catch-up stops before the row: no read, no progress.
++  test-no-read-at-the-job-cap
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  jobs.saved
    %-  malt
    %+  turn  (gulf 1 64)
    |=  n=@ud
    ^-  [@uv job:t]
    [`@uv`n [[~bus (scot %ud n) [%dm ~bus ~] 'queued'] 'elsewhere' %error '']]
  ;<  got=outcome  bind:m  (run saved (post-event ~nec) unread)
  ;<  ~  bind:m  (ex-equal !>((kinds got)) !>(`(list @t)`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.got)) !>(64))
  (ex-equal !>(activity-through.saved.got) !>(~2026.10.1))
::  The owner (~nec) hosts .nest. With its conversation full, a post heard
::  only by the owner rule is dropped and catch-up moves past it; a
::  mentioned post waits for room.
::
++  full-room
  ^-  state-14:t
  %+  roll  (gulf 1 8)
  |=  [k=@ud s=_fixture]
  (with-job s `@uv`k ~nec [%channel nest ~] %bind)
++  test-an-owner-rule-post-is-dropped-when-its-conversation-is-full
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  event  (post-event ~nec)
  ?>  ?=(%post -.event)
  ;<  got=outcome  bind:m  (run full-room event(mention |) unread)
  ;<  ~  bind:m  (ex-equal !>((kinds got)) !>(`(list @t)`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.got)) !>(8))
  (ex-equal !>(activity-through.saved.got) !>(message-at))
++  setup-receipt
  '[{"type":"tlon-agent-intro-request","version":1,"groupId":"~nec/home"}]'
++  setup-event
  ^-  incoming-event:v8:a
  =/  event  (post-event ~nec)
  ?>  ?=(%post -.event)
  event(mention |, content ~[[%inline ~['Let\'s get set up.']]])
::  The owner's post at .message-at, by .who, carrying the setup receipt.
++  setup-post
  |=  who=@p
  ^-  post-row
  =/  p=post:v9:dv  *post:v9:dv
  [message-at %& p(id message-at, author who, blob `setup-receipt)]
::  The owner's setup request is addressed to the bot, so it waits like a
::  mention instead of being dropped as heard only by the owner rule.
++  test-a-setup-request-waits-when-its-conversation-is-full
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=outcome  bind:m
    (run full-room setup-event `[& & message-at ~[(setup-post ~nec)] ~])
  ;<  ~  bind:m  (ex-equal !>((kinds got)) !>(`(list @t)`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.got)) !>(8))
  ;<  ~  bind:m  (ex-equal !>(activity-through.saved.got) !>(message-at))
  (ex-equal !>(deferred.saved.got) !>(`(map destination:t [after=@da until=@da])`(my ~[[room [~2026.10.1 message-at]]])))
::  The app posts its setup request with empty text: the receipt alone makes
::  it the request, answered with the setup prompt rather than dropped.
++  test-an-empty-setup-request-starts-the-introduction
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  event  setup-event
  ?>  ?=(%post -.event)
  ;<  got=outcome  bind:m
    %:  run  fixture  event(content ~[[%inline ~['']]])
      `[& & message-at ~[(setup-post ~nec)] ~]
    ==
  ;<  ~  bind:m  (ex-equal !>((kinds got)) !>(`(list @t)`~['message']))
  =/  texts  (turn ~(val by jobs.saved.got) |=(=job:t text.input.job))
  ?>  ?=([@ ~] texts)
  (ex-equal !>(=('The owner opens Sato setup.' (end [3 27] i.texts))) !>(&))
::  A setup message whose post cannot be read, or is missing or another
::  author's, has no receipt: it is an ordinary owner message, not a crash.
++  test-a-setup-message-whose-post-cannot-be-read-is-an-ordinary-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  ordinary
    |=  =native
    =/  m  (mare ,~)
    ^-  form:m
    ;<  got=outcome  bind:m  (run fixture setup-event `native)
    ;<  ~  bind:m  (ex-equal !>((kinds got)) !>(`(list @t)`~['message']))
    ;<  ~  bind:m  (ex-equal !>(activity-through.saved.got) !>(message-at))
    %+  ex-equal
      !>((turn ~(val by jobs.saved.got) |=(=job:t text.input.job)))
    !>(`(list @t)`~['Let\'s get set up.'])
  ;<  ~  bind:m  (ordinary [| & message-at ~ ~])
  ;<  ~  bind:m  (ordinary [& | message-at ~ ~])
  ;<  ~  bind:m  (ordinary [& & message-at ~ ~])
  ;<  ~  bind:m  (ordinary [& & message-at ~[[message-at %| [message-at ~nec 1 now]]] ~])
  (ordinary [& & message-at ~[(setup-post ~bud)] ~])
::  The owner's setup request is addressed to the bot, so its event id is
::  not marked unaddressed; the owner's plain post in the same channel is.
++  test-a-setup-request-is-not-marked-unaddressed-and-a-plain-owner-post-is
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  plain  (post-event ~nec)
  ?>  ?=(%post -.plain)
  =/  events
    |=  out=outcome
    ^-  (list ?)
    (turn ~(val by jobs.saved.out) |=(=job:t (unaddressed:hd event.input.job)))
  ;<  setup=outcome  bind:m
    (run fixture setup-event `[& & message-at ~[(setup-post ~nec)] ~])
  ;<  heard=outcome  bind:m
    (run fixture plain(mention |) `[& & message-at ~[(post message-at ~nec)] ~])
  ;<  ~  bind:m  (ex-equal !>((events setup)) !>(`(list ?)`~[|]))
  (ex-equal !>((events heard)) !>(`(list ?)`~[&]))
++  test-a-mentioned-post-waits-when-its-conversation-is-full
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=outcome  bind:m  (run full-room (post-event ~nec) unread)
  ;<  ~  bind:m  (ex-equal !>((kinds got)) !>(`(list @t)`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.got)) !>(8))
  ;<  ~  bind:m  (ex-equal !>(activity-through.saved.got) !>(message-at))
  (ex-equal !>(deferred.saved.got) !>(`(map destination:t [after=@da until=@da])`(my ~[[room [~2026.10.1 message-at]]])))
::  ~bud may read the channel, so its post opens a request. Only then is the
::  post read, to tell whether its author is a known bot: the card to the
::  owner then names no place to tell it that the bot waits for its owner.
::
++  test-a-denied-post-is-read-when-it-opens-a-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  present=native  [& & message-at ~[(post message-at [~bud `'Bud bot' ~])] ~]
  ;<  got=outcome  bind:m
    (run-in (my ~[[[~nec %home] (group ~bud)]]) fixture (post-event ~bud) `present)
  ;<  ~  bind:m
    (ex-equal !>((kinds got)) !>(`(list @t)`~['approval-request' 'permission-denied']))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.got)) !>(0))
  =/  wires
    %+  murn  cards.got
    |=(c=card ?.(?=([%pass [%approval @ @ @ ~] *] c) ~ `p.c))
  ?>  ?=([[%approval @ @ @ ~] ~] wires)
  %+  ex-equal
    !>(;;((unit destination:t) (cue (slav %uv i.t.t.t.i.wires))))
  !>(`(unit destination:t)`~)
++  test-no-read-for-a-dm
  %-  eval-mare
  (admitted 'message' (run fixture dm-event unread))
::  Attachments ride in the post's blob, read at the message's exact id.
::
++  memo-blob
  ^-  @t
  %-  crip
  %+  weld  "[\{\"type\":\"metadata\",\"version\":1,\"data\":\{\"tlon.client\":\{\"version\":1,\"rendererRevision\":1}}},"
  "\{\"type\":\"voicememo\",\"version\":1,\"fileUri\":\"https://a.example/m.m4a\",\"size\":-1,\"duration\":3.2,\"transcription\":\"see you at noon\"}]"
++  file-blob
  '[{"type":"file","version":1,"fileUri":"https://a.example/f.pdf","size":2048,"name":"f.pdf"}]'
++  texts
  |=  out=outcome
  ^-  (list @t)
  (turn ~(val by jobs.saved.out) |=(=job:t text.input.job))
++  test-an-empty-owner-dm-starts-setup-only-with-the-receipt
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  event=incoming-event:v8:a
    [%dm-post [[~nec message-at] message-at] [%ship ~nec] ~ |]
  ;<  setup=outcome  bind:m  (run-full ~ fixture event ~ `setup-receipt)
  ;<  blank=outcome  bind:m  (run-full ~ fixture event ~ ~)
  =/  prompt  (need (request:onboarding ~nec `setup-receipt))
  ;<  ~  bind:m  (ex-equal !>((texts setup)) !>(`(list @t)`~[prompt]))
  (ex-equal !>((texts blank)) !>(`(list @t)`~))
++  test-a-dm-of-only-a-voice-memo-starts-a-turn-with-its-transcript
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  event=incoming-event:v8:a
    [%dm-post [[~nec message-at] message-at] [%ship ~nec] ~ |]
  ;<  got=outcome  bind:m  (run-full ~ fixture event ~ `memo-blob)
  ;<  ~  bind:m  (admitted 'message' (pure:(mare ,outcome) got))
  %+  ex-equal  !>((texts got))
  !>(`(list @t)`~['[Voice memo (3s): "see you at noon" - https://a.example/m.m4a]'])
++  test-a-channel-post-s-own-attachment-follows-its-text
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  p=post:v9:dv  *post:v9:dv
  =/  own=post-row  [message-at %& p(id message-at, author ~nec, blob `file-blob)]
  ;<  got=outcome  bind:m  (run fixture (post-event ~nec) `[& & message-at ~[own] ~])
  %+  ex-equal  !>((texts got))
  !>(`(list @t)`~['~nec: hello\0a[File: f.pdf (2 KB) - https://a.example/f.pdf]'])
++  test-a-channel-reply-s-own-attachment-follows-its-text
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=outcome  bind:m
    %:  run-full  ~  fixture  reply-event
        `[& & parent-at ~[(post parent-at ~nec)] `~[(reply message-at ~nec)]]
        `file-blob
    ==
  %+  ex-equal  !>((texts got))
  !>(`(list @t)`~['~nec: hello\0a[File: f.pdf (2 KB) - https://a.example/f.pdf]'])
::  The host reports another author's post at the message's id: its blob is
::  not the speaker's and adds nothing.
::
++  test-another-author-s-blob-at-the-id-adds-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  p=post:v9:dv  *post:v9:dv
  =/  other=post-row  [message-at %& p(id message-at, author ~bud, blob `file-blob)]
  ;<  got=outcome  bind:m  (run fixture (post-event ~nec) `[& & message-at ~[other] ~])
  ;<  ~  bind:m  (admitted 'message' (pure:(mare ,outcome) got))
  (ex-equal !>((texts got)) !>(`(list @t)`~['hello']))
::  Refused admissions. ~bus is allowed and has joined the group of .nest.
::
++  guest  ~bus
++  owner-dm  `destination:t`[%dm ~nec ~]
++  guest-dm  `destination:t`[%dm guest ~]
++  room  `destination:t`[%channel nest ~]
++  thread  `destination:t`[%channel nest `parent-at]
++  sentence  'I can\'t answer messages here right now.'
++  ledger-refusal  'This binding or session has reached its waiting-work limit'
++  allowed-fixture
  ^-  state-14:t
  =/  s  fixture
  s(allowed.policy (silt ~[guest]))
::  A ready conversation for .actor at .to.
++  with-lane
  |=  [s=state-14:t actor=@p to=destination:t]
  ^-  state-14:t
  =/  sid  (identity:continuity to)
  %=  s
    lanes  (~(put by lanes.s) sid [to 0 ~])
    routes  (~(put by routes.s) sid ['binding' %ready])
    identities  (~(put by identities.s) to sid)
  ==
::  .with-lane, holding job .id at .stage.
++  with-job
  |=  [s=state-14:t id=@uv actor=@p to=destination:t stage=?(%bind %observe)]
  ^-  state-14:t
  =.  s  (with-lane s actor to)
  =/  sid  (identity:continuity to)
  s(jobs (~(put by jobs.s) id [[actor (scot %uv id) to 'earlier'] sid stage '']))
::  The owner's DM is ready and holds jobs 1 to .n at .stage.
++  stuck
  |=  [n=@ud stage=?(%bind %observe)]
  ^-  state-14:t
  %+  roll  (gulf 1 n)
  |=  [k=@ud s=_allowed-fixture]
  (with-job s `@uv`k ~nec owner-dm stage)
::  The group of .nest, with .who seated.
++  group
  |=  who=@p
  ^-  group:v9:g
  =/  joined  *group:v9:g
  =.  seats.joined  (my ~[[who `seat:v9:g`[~ ~2026.9.9]]])
  joined(channels (my ~[[nest *channel:v9:g]]))
++  gate
  |=  [=stream:v10:a member=?]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([@ @ %channels *] path)  (unread-channels path)
  ?:  ?=([%gu @ %chat @ %dm @ ~] path)  `!>(&)
  ?:  ?=([%gx @ %chat @ %v4 %dm @ %writs %older *] path)  `!>(*paged-writs:v7:cv)
  ::  harness-tlon-steward covers the Steward lease.
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([@p *] member))
  ::  No group is read on its own, so no speaker is alone with the bot.
  ?:  ?=([%gu @ %groups @ %groups @ @ ~] path)  `!>(|)
  ?:  ?=([%gd @ %groups @ %$ ~] path)  `!>(%groups)
  ?:  ?=([%cu @ %groups @ %mar %groups-3 %hoon ~] path)  `!>(&)
  ?:  ?=([%gx @ %groups @ %v3 %groups %noun ~] path)  `!>(*groups:v11:g)
  ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)  `!>((my ~[[[~nec %home] (group guest)]]))
  ?:  =(%$ (rear path))  `!>(&)
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
  ?:  ?=([%gx @ %activity @ %v6 %all %noun ~] path)  `!>(stream)
  ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(*state:hh)
  ?:  ?=([%gx @ %harness @ %hand-index %noun ~] path)  `!>(*index:hh)
  ?:  ?=([%gx @ %harness @ %cron-session @ %noun ~] path)  `!>(~)
  ?:  ?=([%gx @ %harness @ %proactive-owner %noun ~] path)  `!>(`(unit @p)`~)
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)  `!>(`json`[%a ~])
  ?:  ?=([%gx @ %harness @ %defaults %json ~] path)  `!>(defaults)
  ~
::  Load .saved over .rows. Gall keeps the acknowledged Activity watch;
::  loading renews the head watch, which the head then acknowledges.
++  setup
  |=  [saved=state-14:t rows=(list [@da incoming-event:v8:a])]
  (load-with saved (gate (stream-of rows) &))
++  stream-of
  |=  rows=(list [@da incoming-event:v8:a])
  ^-  stream:v10:a
  %+  gas:on-stream:v10:a  ~
  %+  turn  rows
  |=  [at=@da e=incoming-event:v8:a]
  [at [;;(incoming-event:v10:a e) | |]]
::  .setup, answering scries with .scries.
++  load-with
  |=  [saved=state-14:t scries=$-(path (unit vase))]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  watched
  ;<  ~  bind:m  (set-scry-gate scries)
  ;<  loaded=(list card)  bind:m  (do-load adapter `!>(saved))
  ;<  booted=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  head=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  (pure:m (weld (weld loaded booted) head))
::  The head's hand ledger refuses job .id at .phase.
++  refuse
  |=  [phase=?(%bind %observe) id=@uv]
  (hand-result phase id [%| ledger-refusal])
::  The head's hand ledger answers job .id at .phase with .result.
++  hand-result
  |=  [phase=?(%bind %observe) id=@uv result=(each json @t)]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  =wire  /hand/[phase]/(scot %uv id)
  ;<  ~  bind:m
    (jab-bowl |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/x]))))
  (do-agent wire [~zod %harness] [%fact %noun !>(result)])
++  refuse-all
  |=  [phase=?(%bind %observe) ids=(list @uv)]
  =/  m  (mare ,~)
  ^-  form:m
  ?~  ids  (pure:m ~)
  ;<  *  bind:m  (refuse phase i.ids)
  (refuse-all phase t.ids)
++  saved
  =/  m  (mare ,state-14:t)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(state-14:t vase))
::  Hand ledger requests among the emitted cards, in order.
++  hand-requests
  |=  caz=(list card)
  ^-  (list action:hh)
  %+  murn  caz
  |=  =card
  ^-  (unit action:hh)
  ?.  ?=([%pass * %agent * %poke %harness-hand *] card)  ~
  =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  card
  `act:!<(request:hh data)
::  Every poke to Chat or Channels, as [mark noun].
++  messenger-pokes
  |=  caz=(list card)
  ^-  (list [mark noun])
  %+  murn  caz
  |=  =card
  ^-  (unit [mark noun])
  ?.  ?=([%pass * %agent [* ?(%chat %channels)] %poke *] card)  ~
  =/  [pass=* wire=* agent=* who=* poke=* mark=@tas data=vase]  card
  `[mark q.data]
++  dm-notice
  |=  [who=@p sent=@da]
  ^-  [mark noun]
  =/  =memo:v9:dv  [~[[%inline ~[sentence]]] [~zod ~ ~] sent]
  :-  %chat-dm-action-2
  `action:dm:v7:cv`[who [[~zod sent] %add [memo chat+/ ~ ~] `sent]]
++  channel-notice
  |=  [actor=@p parent=(unit @da) sent=@da]
  ^-  [mark noun]
  =/  =memo:v9:dv
    [~[[%inline ~[[%ship actor] (cat 3 ' ' sentence)]]] [~zod ~ ~] sent]
  :-  %channel-action-2
  ?~  parent  `a-channels:v10:dv`[%channel nest %post %add [memo [%chat ~] ~ ~]]
  `a-channels:v10:dv`[%channel nest %post %reply u.parent %add [memo ~]]
::
++  test-a-refused-conversation-does-not-stop-other-conversations
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  t1  ~2026.10.1..00.00.05
  =/  t2  ~2026.10.1..00.00.06
  =/  rows
    :~  [t1 [%dm-post [[~nec t1] t1] [%ship ~nec] ~[[%inline ~['owner again']]] |]]
        [t2 [%dm-post [[guest t2] t2] [%ship guest] ~[[%inline ~['guest hello']]] |]]
    ==
  ;<  first=(list card)  bind:m  (setup (with-lane (stuck 8 %observe) guest guest-dm) rows)
  ;<  before=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.before) !>(t2))
  ;<  ~  bind:m  (ex-equal !>(deferred.before) !>(`(map destination:t [after=@da until=@da])`(my ~[[owner-dm [~2026.10.1 t1]]])))
  =/  first-binds
    %+  murn  (hand-requests first)
    |=(act=action:hh ?.(?=(%bind -.act) ~ `address.config.act))
  ;<  ~  bind:m  (ex-equal !>(first-binds) !>(`(list @t)`~['dm/~bus']))
  ;<  ~  bind:m  (refuse-all %observe (turn (gulf 1 8) |=(k=@ud `@uv`k)))
  ;<  caz=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>(t2))
  ;<  ~  bind:m  (ex-equal !>(deferred.s) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(|))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.s)) !>(2))
  =/  binds
    %+  murn  (hand-requests caz)
    |=(act=action:hh ?.(?=(%bind -.act) ~ `address.config.act))
  (ex-equal !>(binds) !>(`(list @t)`~['dm/~nec']))
++  test-a-refused-admission-tells-its-sender-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  before  (with-job allowed-fixture 0v1 ~nec owner-dm %observe)
  ;<  *  bind:m  (setup before(last-sent now) ~)
  ;<  caz=(list card)  bind:m  (refuse %observe 0v1)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((gth last-sent.s now)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes caz)) !>(~[(dm-notice ~nec last-sent.s)]))
  ;<  ~  bind:m  (ex-equal !>(error.s) !>(ledger-refusal))
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  (ex-equal !>((turn notices.s |=(n=notice:t kind.n))) !>(`(list @t)`~['refusal-notice']))
++  test-a-refused-channel-admission-mentions-its-sender
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  before  (with-job (with-job allowed-fixture 0v1 ~nec room %bind) 0v2 ~nec thread %bind)
  ;<  *  bind:m  (setup before ~)
  ;<  top=(list card)  bind:m  (refuse %bind 0v1)
  ;<  top-state=state-14:t  bind:m  saved
  ;<  ~  bind:m
    %+  ex-equal  !>((messenger-pokes top))
    !>(~[(channel-notice ~nec ~ last-sent.top-state)])
  ;<  reply=(list card)  bind:m  (refuse %bind 0v2)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m
    %+  ex-equal  !>((messenger-pokes reply))
    !>(~[(channel-notice ~nec `parent-at last-sent.s)])
  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
++  test-refusal-notices-are-rate-limited-per-sender-and-conversation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  before
    %+  roll
      ^-  (list [@uv @p destination:t])
      :~  [0v1 ~nec room]  [0v2 ~nec room]  [0v3 guest room]  [0v4 ~nec room]
          [0v5 ~nec owner-dm]  [0v6 guest room]  [0v7 guest room]
      ==
    |=  [[id=@uv actor=@p to=destination:t] s=_allowed-fixture]
    (with-job s id actor to %observe)
  ;<  *  bind:m  (setup before ~)
  =/  at
    |=  delay=@dr
    (jab-bowl |=(b=bowl b(now (add now delay))))
  =/  posted
    |=  [id=@uv kind=@t count=@ud]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  caz=(list card)  bind:n  (refuse %observe id)
    ;<  s=state-14:t  bind:n  saved
    =/  newest  (scag 1 (turn notices.s |=(n=notice:t kind.n)))
    ;<  ~  bind:n  (ex-equal !>([id newest]) !>([id ~[kind]]))
    (ex-equal !>([id (lent (messenger-pokes caz))]) !>([id count]))
  ;<  ~  bind:m  (posted 0v1 'refusal-notice' 1)
  ::  The same sender elsewhere is told.
  ;<  ~  bind:m  (posted 0v5 'refusal-notice' 1)
  ;<  ~  bind:m  (at ~m3)
  ;<  ~  bind:m  (posted 0v2 'refusal' 0)
  ::  Another speaker in the same conversation is told.
  ;<  ~  bind:m  (posted 0v3 'refusal-notice' 1)
  ::  Five minutes after the first notice, while the withheld one is newer.
  ;<  ~  bind:m  (at (add ~m5 ~s1))
  ;<  ~  bind:m  (posted 0v4 'refusal-notice' 1)
  ;<  ~  bind:m  (at ~m9)
  ;<  ~  bind:m  (set-scry-gate (gate ~ |))
  ;<  ~  bind:m  (posted 0v6 'refusal' 0)
  ;<  ~  bind:m  (set-scry-gate (gate ~ &))
  (posted 0v7 'refusal-notice' 1)
++  test-reload-after-a-refusal-sends-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup (with-job allowed-fixture 0v1 ~nec owner-dm %observe) ~)
  ;<  *  bind:m  (refuse %observe 0v1)
  ;<  refused=state-14:t  bind:m  saved
  ;<  caz=(list card)  bind:m  (setup refused ~)
  ;<  ~  bind:m  (ex-equal !>((hand-requests caz)) !>(`(list action:hh)`~))
  (ex-equal !>((messenger-pokes caz)) !>(`(list [mark noun])`~))
++  test-a-refusal-without-its-job-posts-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  Disabling the adapter already dropped job 0v1.
  ;<  *  bind:m  (setup (with-lane allowed-fixture ~nec owner-dm) ~)
  ;<  caz=(list card)  bind:m  (refuse %observe 0v1)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes caz)) !>(`(list [mark noun])`~))
  ;<  ~  bind:m  (ex-equal !>(error.s) !>(ledger-refusal))
  (ex-equal !>(notices.s) !>(`(list notice:t)`~))
::  .s, with job .id's input a reaction's.
++  as-reaction
  |=  [s=state-14:t id=@uv]
  ^-  state-14:t
  =/  =job:t  (~(got by jobs.s) id)
  s(jobs (~(put by jobs.s) id job(event.input (cat 3 reaction-prefix:hd (scot %uv id)))))
::  A refused reaction is noted and posts nothing, and leaves its sender to
::  be told of a message refused next in the same conversation.
++  test-a-refused-reaction-posts-nothing-and-a-refused-message-still-does
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  reacted  (as-reaction (with-job allowed-fixture 0v1 ~nec room %bind) 0v1)
  =/  before  (with-job reacted 0v2 ~nec room %observe)
  ;<  *  bind:m  (setup before ~)
  ;<  quiet=(list card)  bind:m  (refuse %bind 0v1)
  ;<  noted=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes quiet)) !>(`(list [mark noun])`~))
  ;<  ~  bind:m  (ex-equal !>((kinds [quiet noted])) !>(`(list @t)`~['refusal']))
  ;<  told=(list card)  bind:m  (refuse %observe 0v2)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes told)) !>(~[(channel-notice ~nec ~ last-sent.s)]))
  ;<  ~  bind:m  (ex-equal !>((kinds [told s])) !>(`(list @t)`~['refusal-notice' 'refusal']))
  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
++  test-eight-unrefused-admissions-hold-only-their-conversation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  t1  ~2026.10.1..00.00.05
  =/  rows  ~[[t1 [%dm-post [[~nec t1] t1] [%ship ~nec] ~[[%inline ~['owner again']]] |]]]
  ;<  *  bind:m  (setup (stuck 8 %observe) rows)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>(t1))
  ;<  ~  bind:m  (ex-equal !>(deferred.s) !>(`(map destination:t [after=@da until=@da])`(my ~[[owner-dm [~2026.10.1 t1]]])))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  (ex-equal !>(~(wyt by jobs.s)) !>(8))
::  A busy conversation with eight messages queued defers its ninth and tenth
::  messages without delaying the owner's DM, then drains its held messages in
::  order as slots open without losing, reordering or re-admitting anything.
::
++  test-a-full-conversation-does-not-delay-another-and-drains-in-order
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [t1=@da t2=@da t3=@da t4=@da]
    [(second 5) (second 6) (second 7) (second 8)]
  ::  Guest's DM at t2 sits inside owner-dm's deferred stretch [~2026.10.1, t3].
  =/  initial=(list [@da incoming-event:v8:a])
    :~  [t1 [%dm-post [[~nec t1] t1] [%ship ~nec] ~[[%inline ~['ninth']]] |]]
        [t2 [%dm-post [[guest t2] t2] [%ship guest] ~[[%inline ~['guest hello']]] |]]
        [t3 [%dm-post [[~nec t3] t3] [%ship ~nec] ~[[%inline ~['tenth']]] |]]
    ==
  ;<  first=(list card)  bind:m  (setup (with-lane (stuck 8 %observe) guest guest-dm) initial)
  ;<  s1=state-14:t  bind:m  saved
  ::  Guest's DM at t2 is admitted immediately while owner-dm is deferred [~2026.10.1, t3].
  ;<  ~  bind:m  (ex-equal !>(activity-through.s1) !>(t3))
  ;<  ~  bind:m  (ex-equal !>(deferred.s1) !>(`(map destination:t [after=@da until=@da])`(my ~[[owner-dm [~2026.10.1 t3]]])))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s1) !>(&))
  =/  guest-admitted
    %+  murn  (hand-requests first)
    |=(act=action:hh ?.(?=(%bind -.act) ~ `address.config.act))
  ;<  ~  bind:m  (ex-equal !>(guest-admitted) !>(`(list @t)`~['dm/~bus']))
  ::  Acknowledge guest's job so job-id dedup cannot hide a replay during drain.
  =/  guest-jobs=(list @uv)
    (murn ~(tap by jobs.s1) |=([id=@uv j=job:t] ?.(=(guest-dm to.input.j) ~ `id)))
  ?>  ?=([@uv ~] guest-jobs)
  ;<  *  bind:m  (hand-result %observe i.guest-jobs [%& ~])
  ::  An eleventh message arrives for owner-dm while one slot frees up: only
  ::  'ninth' is admitted, preserving chronological order.
  =/  with-t4  (snoc initial [t4 [%dm-post [[~nec t4] t4] [%ship ~nec] ~[[%inline ~['eleventh']]] |]])
  ;<  ~  bind:m  (set-scry-gate (gate (stream-of with-t4) &))
  ;<  *  bind:m  (hand-result %observe 0v1 [%& ~])
  ;<  woke1=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  s2=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.s2) !>(t4))
  ;<  ~  bind:m  (ex-equal !>(deferred.s2) !>(`(map destination:t [after=@da until=@da])`(my ~[[owner-dm [t2 t4]]])))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s2) !>(&))
  =/  texts1=(list @t)
    %+  murn  ~(val by jobs.s2)
    |=  j=job:t
    ?.  =(owner-dm to.input.j)  ~
    ?:  =('earlier' text.input.j)  ~
    `text.input.j
  ;<  ~  bind:m  (ex-equal !>(texts1) !>(`(list @t)`~['ninth']))
  ::  Free remaining owner-dm slots: drain crosses guest's t2 inside the stretch,
  ::  admits 'tenth' and 'eleventh' in order, clears deferred, and never re-admits t2.
  ;<  ~  bind:m  (refuse-all %observe (turn (gulf 2 8) |=(k=@ud `@uv`k)))
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  s3=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(deferred.s3) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s3) !>(|))
  ;<  ~  bind:m
    (ex-equal !>((lent (skim notices.s3 |=(n=notice:t &(=('message' kind.n) =('dm/~bus' address.n)))))) !>(1))
  =/  by-event=(map @t @t)
    %-  malt
    %+  turn  ~(val by jobs.s3)
    |=(j=job:t [event.input.j text.input.j])
  =/  drained=(list @t)
    %+  turn
      %+  sort
        %+  skim  (flop notices.s3)
        |=(n=notice:t &(=('message' kind.n) =('dm/~nec' address.n)))
      |=([a=notice:t b=notice:t] (lth sequence.a sequence.b))
    |=(n=notice:t (fall (~(get by by-event) event.n) ''))
  (ex-equal !>(drained) !>(`(list @t)`~['ninth' 'tenth' 'eleventh']))
::  A turnless approval command inside a deferred DM's [after, until] stretch
::  runs immediately and is not executed a second time when that DM drains.
::
++  test-a-turnless-command-in-a-held-dm-runs-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [t1=@da t2=@da t3=@da]  [(second 5) (second 6) (second 7)]
  =/  rows
    :~  [t1 [%dm-post [[~nec t1] t1] [%ship ~nec] ~[[%inline ~['ninth']]] |]]
        [t2 [%dm-post [[~nec t2] t2] [%ship ~nec] ~[[%inline ~['/pending']]] |]]
        [t3 [%dm-post [[~nec t3] t3] [%ship ~nec] ~[[%inline ~['tenth']]] |]]
    ==
  ;<  first=(list card)  bind:m  (setup (stuck 8 %observe) rows)
  ;<  s1=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.s1) !>(t3))
  ;<  ~  bind:m  (ex-equal !>(deferred.s1) !>(`(map destination:t [after=@da until=@da])`(my ~[[owner-dm [~2026.10.1 t3]]])))
  ;<  ~  bind:m  (ex-equal !>((lent (messenger-pokes first))) !>(1))
  ::  Free two slots and drain across t1..t3 (passing t2 inside the stretch):
  ::  'ninth' and 'tenth' are admitted, and /pending does not reply again.
  ;<  *  bind:m  (hand-result %observe 0v1 [%& ~])
  ;<  *  bind:m  (hand-result %observe 0v2 [%& ~])
  ;<  woke=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  s2=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(deferred.s2) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s2) !>(|))
  (ex-equal !>((messenger-pokes woke)) !>(`(list [mark noun])`~))
::  Deferred draining shares a 64-row scan budget across lanes and caps
::  admissions at 8 per wake, reserving frontier capacity so a fresh DM is
::  still admitted in the same wake.
::
++  test-deferred-draining-charges-a-shared-scan-budget-and-reserves-frontier-work
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  noise=(list [@da incoming-event:v8:a])
    %+  turn  (gulf 1 69)
    |=  k=@ud
    =/  at=@da  (add ~2026.10.1 (mul k ~s1))
    [at [%group-join [~bud %home] ~bud]]
  =/  until-at  (add ~2026.10.1 (mul 70 ~s1))
  =/  frontier-at  (add ~2026.10.1 (mul 71 ~s1))
  =/  rows=(list [@da incoming-event:v8:a])
    %+  weld  noise
    ^-  (list [@da incoming-event:v8:a])
    :~  [until-at [%dm-post [[guest until-at] until-at] [%ship guest] ~[[%inline ~['late guest']]] |]]
        [frontier-at [%dm-post [[~nec frontier-at] frontier-at] [%ship ~nec] ~[[%inline ~['fresh owner dm']]] |]]
    ==
  =/  before  (with-lane allowed-fixture guest guest-dm)
  =.  activity-through.before  until-at
  ;<  *  bind:m  (setup before ~)
  ;<  ~  bind:m  (set-scry-gate (gate (stream-of rows) &))
  ;<  loaded=state-14:t  bind:m  saved
  =.  deferred.loaded
    (my ~[[guest-dm [~2026.10.1 until-at]] [room [(add ~2026.10.1 ~s1) until-at]]])
  =.  catching-up.loaded  &
  ;<  *  bind:m  (do-load adapter `!>(loaded))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s=state-14:t  bind:m  saved
  ::  One catch-up wake: the fresh owner DM at the global frontier is admitted
  ::  immediately, while the shared 64-row scan budget stops after 64 rows on
  ::  the first deferred lane without scanning the second lane.
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>(frontier-at))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  ;<  ~  bind:m
    (ex-equal !>((~(get by deferred.s) guest-dm)) !>(`(unit [after=@da until=@da])``[(add ~2026.10.1 (mul 64 ~s1)) until-at]))
  ;<  ~  bind:m
    (ex-equal !>((~(get by deferred.s) room)) !>(`(unit [after=@da until=@da])``[(add ~2026.10.1 ~s1) until-at]))
  =/  owner-texts=(list @t)
    %+  murn  ~(val by jobs.s)
    |=(j=job:t ?.(=(owner-dm to.input.j) ~ `text.input.j))
  (ex-equal !>(owner-texts) !>(`(list @t)`~['fresh owner dm']))
::  When deferred lanes have more than 8 real messages waiting, one wake admits
::  at most 8 from deferred lanes and still reserves frontier work for a fresh
::  owner DM.
::
++  test-deferred-draining-caps-admissions-at-eight-and-reserves-frontier-work
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  bud-dm=destination:t  [%dm ~bud ~]
  =/  guest-rows=(list [@da incoming-event:v8:a])
    %+  turn  (gulf 1 5)
    |=  k=@ud
    =/  at=@da  (add ~2026.10.1 (mul k ~s1))
    [at [%dm-post [[guest at] at] [%ship guest] ~[[%inline ~[(cat 3 'g' (scot %ud k))]]] |]]
  =/  bud-rows=(list [@da incoming-event:v8:a])
    %+  turn  (gulf 6 10)
    |=  k=@ud
    =/  at=@da  (add ~2026.10.1 (mul k ~s1))
    [at [%dm-post [[~bud at] at] [%ship ~bud] ~[[%inline ~[(cat 3 'b' (scot %ud k))]]] |]]
  =/  frontier-at  (add ~2026.10.1 (mul 11 ~s1))
  =/  rows=(list [@da incoming-event:v8:a])
    ;:  weld
        guest-rows
        bud-rows
        ^-  (list [@da incoming-event:v8:a])
        ~[[frontier-at [%dm-post [[~nec frontier-at] frontier-at] [%ship ~nec] ~[[%inline ~['fresh owner dm']]] |]]]
    ==
  =/  before  (with-lane (with-lane allowed-fixture guest guest-dm) ~bud bud-dm)
  =.  allowed.policy.before  (silt ~[guest ~bud])
  =.  activity-through.before  (add ~2026.10.1 (mul 10 ~s1))
  ;<  *  bind:m  (setup before ~)
  ;<  ~  bind:m  (set-scry-gate (gate (stream-of rows) &))
  ;<  loaded=state-14:t  bind:m  saved
  =.  deferred.loaded
    %-  my
    :~  [guest-dm [~2026.10.1 (add ~2026.10.1 (mul 5 ~s1))]]
        [bud-dm [(add ~2026.10.1 (mul 5 ~s1)) (add ~2026.10.1 (mul 10 ~s1))]]
    ==
  =.  catching-up.loaded  &
  ;<  *  bind:m  (do-load adapter `!>(loaded))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s=state-14:t  bind:m  saved
  ::  5 guest-dm + 3 bud-dm = 8 deferred admissions, plus 1 fresh owner DM = 9 total.
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.s)) !>(9))
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>(frontier-at))
  ;<  ~  bind:m
    (ex-equal !>(deferred.s) !>(`(map destination:t [after=@da until=@da])`(my ~[[bud-dm [(add ~2026.10.1 (mul 8 ~s1)) (add ~2026.10.1 (mul 10 ~s1))]]])))
  =/  owner-texts=(list @t)
    %+  murn  ~(val by jobs.s)
    |=(j=job:t ?.(=(owner-dm to.input.j) ~ `text.input.j))
  (ex-equal !>(owner-texts) !>(`(list @t)`~['fresh owner dm']))
::  Even when a deferred conversation has room (zero jobs queued), a newer
::  frontier message for it is deferred instead of overtaking an older deferred
::  message still waiting behind unrelated rows.
::
++  test-a-newer-frontier-message-does-not-overtake-a-deferred-message-when-lane-has-room
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  noise=(list [@da incoming-event:v8:a])
    %+  turn  (gulf 1 69)
    |=  k=@ud
    =/  at=@da  (add ~2026.10.1 (mul k ~s1))
    [at [%group-join [~bud %home] ~bud]]
  =/  older-at  (add ~2026.10.1 (mul 70 ~s1))
  =/  newer-at  (add ~2026.10.1 (mul 71 ~s1))
  =/  rows=(list [@da incoming-event:v8:a])
    %+  weld  noise
    ^-  (list [@da incoming-event:v8:a])
    :~  [older-at [%dm-post [[~nec older-at] older-at] [%ship ~nec] ~[[%inline ~['older']]] |]]
        [newer-at [%dm-post [[~nec newer-at] newer-at] [%ship ~nec] ~[[%inline ~['newer']]] |]]
    ==
  =/  before  (with-lane allowed-fixture ~nec owner-dm)
  =.  activity-through.before  older-at
  ;<  *  bind:m  (setup before ~)
  ;<  ~  bind:m  (set-scry-gate (gate (stream-of rows) &))
  ;<  loaded=state-14:t  bind:m  saved
  =.  deferred.loaded  (my ~[[owner-dm [~2026.10.1 older-at]]])
  =.  catching-up.loaded  &
  ;<  *  bind:m  (do-load adapter `!>(loaded))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s1=state-14:t  bind:m  saved
  ::  The 64-row scan stops at 64s before reaching older-at (70s). Although
  ::  owner-dm has zero jobs, newer-at (71s) at the frontier is deferred.
  ;<  ~  bind:m  (ex-equal !>(activity-through.s1) !>(newer-at))
  ;<  ~  bind:m  (ex-equal !>(jobs.s1) !>(`(map @uv job:t)`~))
  ;<  ~  bind:m
    (ex-equal !>(deferred.s1) !>(`(map destination:t [after=@da until=@da])`(my ~[[owner-dm [(add ~2026.10.1 (mul 64 ~s1)) newer-at]]])))
  ::  Head watch ack triggers the next catch-up, which finishes scanning and
  ::  admits older then newer in order.
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  s2=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(deferred.s2) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s2) !>(|))
  =/  by-event=(map @t @t)
    %-  malt
    %+  turn  ~(val by jobs.s2)
    |=(j=job:t [event.input.j text.input.j])
  =/  ordered=(list @t)
    %+  turn
      %+  sort
        %+  skim  (flop notices.s2)
        |=(n=notice:t &(=('message' kind.n) =('dm/~nec' address.n)))
      |=([a=notice:t b=notice:t] (lth sequence.a sequence.b))
    |=(n=notice:t (fall (~(get by by-event) event.n) ''))
  (ex-equal !>(ordered) !>(`(list @t)`~['older' 'newer']))
::  Draining a deferred conversation retires its entry at its last deferred row
::  without scanning unrelated rows past it, drops reactions while deferred even
::  when the lane has room, never replays a reaction inside [after, until], and
::  immediately admits a fresh reaction once retired.
::
++  test-a-deferred-conversation-retires-at-its-last-row-and-admits-later-reactions
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [t1=@da t-in=@da t2=@da]
    [(add ~2026.10.1 ~s1) (add ~2026.10.1 ~s2) (add ~2026.10.1 ~s3)]
  =/  noise=(list [@da incoming-event:v10:a])
    %+  turn  (gulf 4 73)
    |=  k=@ud
    [(add ~2026.10.1 (mul k ~s1)) [%group-join [~bud %home] ~bud]]
  =/  t-while-open  (add ~2026.10.1 (mul 74 ~s1))
  =/  t-fresh  (add ~2026.10.1 (mul 75 ~s1))
  ::  t-in sits strictly inside room's deferred stretch [~2026.10.1, t2].
  =/  rows1=(list [@da incoming-event:v10:a])
    %+  weld
      ^-  (list [@da incoming-event:v10:a])
      :~  [t1 [%post [[~nec t1] t1] nest [~nec %home] ~[[%inline ~['deferred 1']]] &]]
          [t-in (in-channel message-at | ~nec '👍')]
          [t2 [%post [[~nec t2] t2] nest [~nec %home] ~[[%inline ~['deferred 2']]] &]]
      ==
    noise
  =/  room-place=place
    [`~[(our-post message-at thumbs) (post t1 ~nec) (post t2 ~nec)] ~ ~]
  ::  Start with room full (8 jobs): defer t1 and t2, drop t-in inside [after, t2],
  ::  and advance activity-through across 70 unrelated rows.
  ;<  ~  bind:m  watched
  ;<  ~  bind:m  (set-scry-gate (react-gate rows1 room-place &))
  ;<  *  bind:m  (do-load adapter `!>(full-room))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  s1=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.s1) !>((add ~2026.10.1 (mul 73 ~s1))))
  ;<  ~  bind:m  (ex-equal !>(deferred.s1) !>(`(map destination:t [after=@da until=@da])`(my ~[[room [~2026.10.1 t2]]])))
  ;<  ~  bind:m  (ex-equal !>((skim notices.s1 |=(n=notice:t =('reaction' kind.n)))) !>(`(list notice:t)`~))
  ::  Verify +react drops a reaction when room has room (0 jobs) but is still
  ::  deferred: put a 65-row noise gap before t1 so wake 1 keeps room deferred
  ::  with 0 jobs, then deliver t-while-open at the frontier.
  =/  gap-rows=(list [@da incoming-event:v10:a])
    %+  weld
      %+  turn  (gulf 1 65)
      |=  k=@ud
      [(add ~2026.10.1 (mul k ~s1)) [%group-join [~bud %home] ~bud]]
    ^-  (list [@da incoming-event:v10:a])
    :~  [(add ~2026.10.1 (mul 66 ~s1)) [%post [[~nec (add ~2026.10.1 (mul 66 ~s1))] (add ~2026.10.1 (mul 66 ~s1))] nest [~nec %home] ~[[%inline ~['late']]] &]]
        [t-while-open (in-channel message-at | ~nec '👍')]
    ==
  =/  gap-state  s1(jobs ~, activity-through (add ~2026.10.1 (mul 66 ~s1)), deferred (my ~[[room [~2026.10.1 (add ~2026.10.1 (mul 66 ~s1))]]]))
  ;<  ~  bind:m  (set-scry-gate (react-gate gap-rows room-place &))
  ;<  *  bind:m  (do-load adapter `!>(gap-state))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s-gap=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.s-gap) !>(t-while-open))
  ;<  ~  bind:m  (ex-equal !>((~(has by deferred.s-gap) room)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((skim notices.s-gap |=(n=notice:t =('reaction' kind.n)))) !>(`(list notice:t)`~))
  ::  Now free room on s1 and wake once: t1 and t2 drain, t-in inside the
  ::  stretch is never replayed, deferred retires immediately at t2 without
  ::  scanning the 70 unrelated rows, and t-fresh at the frontier IS admitted.
  ;<  ~  bind:m  watched
  ;<  ~  bind:m  (set-scry-gate (react-gate (snoc rows1 [t-fresh (in-channel message-at | ~nec '👍')]) room-place &))
  ;<  *  bind:m  (do-load adapter `!>(s1(jobs ~)))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s2=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(deferred.s2) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s2) !>(|))
  ;<  ~  bind:m  (ex-equal !>(activity-through.s2) !>(t-fresh))
  ;<  ~  bind:m  (ex-equal !>((lent (skim notices.s2 |=(n=notice:t =('reaction' kind.n))))) !>(1))
  (ex-equal !>((lent (skim notices.s2 |=(n=notice:t =('message' kind.n))))) !>(2))
::  An unmentioned owner-only post is dropped at the frontier while its
::  conversation is deferred (even with 0 jobs), and an owner-only post inside
::  [after, until] is skipped when the deferred conversation drains.
::
++  test-an-owner-only-post-is-dropped-while-deferred-with-room-and-skipped-on-drain
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  noise=(list [@da incoming-event:v10:a])
    %+  turn  (gulf 1 64)
    |=  k=@ud
    [(add ~2026.10.1 (mul k ~s1)) [%group-join [~bud %home] ~bud]]
  =/  [t-owner-in=@da t-mention=@da t-owner-front=@da]
    :*  (add ~2026.10.1 (mul 65 ~s1))
        (add ~2026.10.1 (mul 66 ~s1))
        (add ~2026.10.1 (mul 67 ~s1))
    ==
  =/  rows=(list [@da incoming-event:v10:a])
    %+  weld  noise
    ^-  (list [@da incoming-event:v10:a])
    :~  [t-owner-in [%post [[~nec t-owner-in] t-owner-in] nest [~nec %home] ~[[%inline ~['owner chatter in stretch']]] |]]
        [t-mention [%post [[~nec t-mention] t-mention] nest [~nec %home] ~[[%inline ~['real mention']]] &]]
        [t-owner-front [%post [[~nec t-owner-front] t-owner-front] nest [~nec %home] ~[[%inline ~['owner chatter at frontier']]] |]]
    ==
  =/  before  (with-lane allowed-fixture ~nec room)
  =.  activity-through.before  t-mention
  ;<  *  bind:m  (setup before ~)
  ;<  ~  bind:m  (set-scry-gate (react-gate rows [`~[(post t-mention ~nec)] ~ ~] &))
  ;<  loaded=state-14:t  bind:m  saved
  =.  deferred.loaded  (my ~[[room [~2026.10.1 t-mention]]])
  =.  catching-up.loaded  &
  ::  Wake 1: drain consumes 64 noise rows (room stays deferred with 0 jobs).
  ::  Frontier sees t-owner-front and drops it (neither admitting nor extending until).
  ;<  *  bind:m  (do-load adapter `!>(loaded))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s1=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.s1) !>(t-owner-front))
  ;<  ~  bind:m  (ex-equal !>(jobs.s1) !>(`(map @uv job:t)`~))
  ;<  ~  bind:m
    (ex-equal !>(deferred.s1) !>(`(map destination:t [after=@da until=@da])`(my ~[[room [(add ~2026.10.1 (mul 64 ~s1)) t-mention]]])))
  ::  Wake 2: drain scans t-owner-in and t-mention, skips t-owner-in, admits
  ::  only t-mention, and retires room from deferred.
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  s2=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(deferred.s2) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s2) !>(|))
  =/  texts=(list @t)
    (turn ~(val by jobs.s2) |=(j=job:t text.input.j))
  (ex-equal !>(texts) !>(`(list @t)`~['real mention']))
::  A ledger past 256 bindings, enabled and disabled, beside the guest DM's
::  binding. The head's replies come from this ledger, not a stand-in.
::
++  crowded
  ^-  state:hh
  =/  db  *state:hh
  =.  bindings.db
    %-  malt
    %+  turn  (gulf 1 300)
    |=  k=@ud
    ^-  [@t binding:hh]
    =/  id  (cat 3 'seeded-' (scot %ud k))
    [id ['tlon' (cat 3 'dm/' id) id ~['*'] =(0 (mod k 2))]]
  =/  sid  (identity:continuity guest-dm)
  db(bindings (~(put by bindings.db) 'binding' ['tlon' 'dm/~bus' sid ~['~bus'] &]))
++  gate-over
  |=  [=stream:v10:a ledger=state:hh]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(ledger)
  ?:  ?=([%gx @ %harness @ %hand-index %noun ~] path)  `!>((reindex:hd ledger))
  ((gate stream &) path)
++  setup-over
  |=  [saved=state-14:t ledger=state:hh]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  watched
  ;<  ~  bind:m  (set-scry-gate (gate-over ~ ledger))
  ;<  loaded=(list card)  bind:m  (do-load adapter `!>(saved))
  ;<  booted=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  head=(list card)  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  (pure:m (weld (weld loaded booted) head))
::  The head applies each request to .ledger.
++  apply-all
  |=  [ledger=state:hh acts=(list action:hh)]
  ^-  state:hh
  %+  roll  acts
  |=  [act=action:hh db=_ledger]
  =/  res  (apply:hd db act now)
  ?>(?=(%& -.res) db.p.res)
::  .who's DM at .at arrives through Activity. The adapter opens its route,
::  the head accepts it, and .ledger answers the bind; the cards are the
::  adapter's answer to that result.
++  converse
  |=  [ledger=state:hh who=@p at=@da]
  =/  m  (mare ,[cards=(list card) ledger=state:hh])
  ^-  form:m
  =/  event=incoming-event:v8:a
    [%dm-post [[who at] at] [%ship who] ~[[%inline ~['hello again']]] |]
  =/  =stream:v10:a
    (put:on-stream:v10:a ~ at [;;(incoming-event:v10:a event) | |])
  =/  sid  (identity:continuity [%dm who ~])
  ;<  ~  bind:m  (set-scry-gate (gate-over stream ledger))
  ::  The head watch is renewed, as on a reload, and its ack catches up.
  ;<  ~  bind:m
    (jab-bowl |=(b=bowl b(wex (~(put by wex.b) [/head ~zod %harness] [| /hand-events]))))
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  admitted=state-14:t  bind:m  saved
  =/  lane  (~(got by lanes.admitted) sid)
  ;<  opened=(list card)  bind:m
    (do-agent /route/[sid]/(scot %ud epoch.lane)/create [~zod %harness] [%poke-ack ~])
  =/  binds  (skim (hand-requests opened) |=(act=action:hh ?=(%bind -.act)))
  ?>  ?=([* ~] binds)
  =/  waiting  (skim ~(tap by jobs.admitted) |=([* =job:t] =(sid sid.job)))
  ?>  ?=([* ~] waiting)
  =/  =wire  /hand/bind/(scot %uv p.i.waiting)
  =/  res  (apply:hd ledger i.binds now)
  ;<  ~  bind:m
    (jab-bowl |=(b=bowl b(wex (~(put by wex.b) [wire ~zod %harness] [& /hands/x]))))
  ;<  caz=(list card)  bind:m
    %^  do-agent  wire  [~zod %harness]
    [%fact %noun !>(`(each json @t)`?:(?=(%& -.res) [%& result.p.res] [%| p.res]))]
  (pure:m caz ?:(?=(%& -.res) db.p.res ledger))
::  The bind led to one observation, on a binding other than .old, that the
::  ledger admits, and to no refusal.
++  admitted-anew
  |=  [out=[cards=(list card) ledger=state:hh] old=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes cards.out)) !>(`(list [mark noun])`~))
  ;<  ~  bind:m  (ex-equal !>(error.s) !>(''))
  ;<  ~  bind:m
    (ex-equal !>((scag 1 (turn notices.s |=(n=notice:t kind.n)))) !>(`(list @t)`~['message']))
  =/  acts  (hand-requests cards.out)
  ?>  ?=([* ~] acts)
  ?>  ?=(%observe -.i.acts)
  ;<  ~  bind:m  (ex-equal !>(=(old binding.i.acts)) !>(|))
  (ex-equal !>(-:(apply:hd ledger.out i.acts now)) !>(%&))
::  A permission change withdraws ~bus's DM route and the head disables its
::  binding. ~bus's next message binds a new one, and the owner's first DM
::  binds its own, both on a ledger past 256 bindings.
::
++  test-conversations-bind-and-are-admitted-past-256-bindings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  (with-lane allowed-fixture guest guest-dm)
  =/  sid  (identity:continuity guest-dm)
  ;<  *  bind:m  (setup-over start crowded)
  =/  next  policy.start
  =.  allowed.next  ~
  =.  trusted.next  (my ~[[guest ~[%web %workspace]]])
  ;<  changed=(list card)  bind:m
    %+  do-poke  %noun
    !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/configure' `(policy-json:policy next)])
  ;<  withdrawn=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((~(has by routes.withdrawn) sid)) !>(|))
  =/  disable  (hand-requests changed)
  ;<  ~  bind:m  (ex-equal !>(disable) !>(`(list action:hh)`~[[%enable 'binding' |]]))
  =/  ledger  (apply-all crowded disable)
  ;<  ~  bind:m  (wait ~s10)
  ;<  again=[cards=(list card) ledger=state:hh]  bind:m
    (converse ledger guest (add now ~s5))
  ;<  ~  bind:m  (admitted-anew again 'binding')
  ;<  ~  bind:m  (wait ~s10)
  ;<  first=[cards=(list card) ledger=state:hh]  bind:m
    (converse ledger.again ~nec (add now ~s15))
  (admitted-anew first 'binding')
::  Runs of bot messages. ~nec writes every message; its author form says
::  whether a bot wrote it. Both conversations start ready, so each admitted
::  message is bound at once.
::
++  bot-room
  ^-  state-14:t
  (with-lane (with-lane fixture ~nec room) ~nec thread)
++  second
  |=  n=@ud
  ^-  @da
  (add ~2026.10.1 (mul n ~s1))
++  top-row
  |=  n=@ud
  ^-  [@da incoming-event:v8:a]
  =/  at  (second n)
  [at [%post [[~nec at] at] nest [~nec %home] ~[[%inline ~['hello']]] &]]
++  thread-row
  |=  n=@ud
  ^-  [@da incoming-event:v8:a]
  =/  at  (second n)
  :-  at
  :*  %reply  [[~nec at] at]  [[~nec parent-at] parent-at]
      nest  [~nec %home]  ~[[%inline ~['hello']]]  &
  ==
++  bot-posts
  |=  ns=(list @ud)
  ^-  (list post-row)
  (turn ns |=(n=@ud (post (second n) bot)))
::  Catch up on .rows, while local %channels holds .posts and the replies
::  under .parent-at.
++  catch-up
  |=  $:  saved=state-14:t
          rows=(list [@da incoming-event:v8:a])
          posts=(list post-row)
          replies=(list reply-row)
      ==
  =/  m  (mare ,outcome)
  ^-  form:m
  =/  =stream:v10:a
    %+  gas:on-stream:v10:a  ~
    %+  turn  rows
    |=  [at=@da e=incoming-event:v8:a]
    [at [;;(incoming-event:v10:a e) | |]]
  =/  post-pages  (weld base /posts/older)
  =/  reply-pages  (weld base /posts/post/id/(scot %ud parent-at)/replies/older)
  ;<  ~  bind:m  watched
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  =(path [%gu (scot %p ~zod) %channels (scot %da now) %$ ~])  `!>(&)
    ?:  =(path [%gu base])  `!>(&)
    ?.  ?=([%gx *] path)  ((gate stream &) path)
    ?:  =(post-pages (scag (lent post-pages) t.path))
      `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ posts) ~ ~ 0 0])
    ?:  =(reply-pages (scag (lent reply-pages) t.path))
      `!>(`replies:v9:dv`(gas:on-replies:v9:dv ~ replies))
    ((gate stream &) path)
  ;<  *  bind:m  (do-load adapter `!>(saved))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  =vase  bind:m  get-save
  (pure:m caz !<(state-14:t vase))
++  hand-kinds
  |=  out=outcome
  ^-  (list @tas)
  (turn (hand-requests cards.out) |=(act=action:hh -.act))
::
++  test-the-fourth-bot-message-in-a-row-in-a-channel-makes-no-job-or-hand-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  out=outcome  bind:m
    (catch-up bot-room (turn (gulf 3 6) top-row) (bot-posts (gulf 3 6)) ~)
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>(`(list @t)`~['bot-limit' 'bot-message' 'bot-message' 'bot-message'])
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.out)) !>(3))
  ;<  ~  bind:m  (ex-equal !>((hand-kinds out)) !>(`(list @tas)`~[%bind %bind %bind]))
  ;<  ~  bind:m  (ex-equal !>(lanes.saved.out) !>(lanes:bot-room))
  ;<  ~  bind:m  (ex-equal !>(routes.saved.out) !>(routes:bot-room))
  ;<  ~  bind:m  (ex-equal !>(identities.saved.out) !>(identities:bot-room))
  (ex-equal !>(activity-through.saved.out) !>((second 6)))
++  test-a-person-message-ends-a-bot-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  out=outcome  bind:m
    %:  catch-up
      bot-room
      (turn (gulf 3 8) top-row)
      (weld (bot-posts (gulf 3 6)) [(post (second 7) ~nec) (bot-posts ~[8])])
      ~
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>  ^-  (list @t)
    ~['bot-message' 'message' 'bot-limit' 'bot-message' 'bot-message' 'bot-message']
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.out)) !>(5))
  (ex-equal !>(activity-through.saved.out) !>((second 8)))
++  test-a-thread-bot-run-does-not-count-toward-the-channel-top-level
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  out=outcome  bind:m
    %:  catch-up
      bot-room
      (weld (turn (gulf 3 5) thread-row) ~[(top-row 6) (thread-row 7)])
      [(post parent-at ~nec) (bot-posts ~[6])]
      (turn `(list @ud)`~[3 4 5 7] |=(n=@ud (reply (second n) bot)))
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>  ^-  (list @t)
    ~['bot-limit' 'bot-message' 'bot-message' 'bot-message' 'bot-message']
  ;<  ~  bind:m
    %+  ex-equal  !>((turn notices.saved.out |=(n=notice:t address.n)))
    !>  ^-  (list @t)
    =/  top  (address:policy room)
    =/  under  (address:policy thread)
    ~[under top under under under]
  (ex-equal !>(~(wyt by jobs.saved.out)) !>(4))
++  test-a-bot-message-whose-author-is-unreadable-is-admitted-after-a-bot-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  Local %channels lacks the fourth post.
  ;<  out=outcome  bind:m
    (catch-up bot-room (turn (gulf 3 6) top-row) (bot-posts (gulf 3 5)) ~)
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>(`(list @t)`~['message' 'bot-message' 'bot-message' 'bot-message'])
  (ex-equal !>(~(wyt by jobs.saved.out)) !>(4))
++  test-a-bot-run-adds-one-bot-limit-notice
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  out=outcome  bind:m
    (catch-up bot-room (turn (gulf 3 7) top-row) (bot-posts (gulf 3 7)) ~)
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>(`(list @t)`~['bot-limit' 'bot-message' 'bot-message' 'bot-message'])
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.out)) !>(3))
  (ex-equal !>(activity-through.saved.out) !>((second 7)))
::  The bot's mention and /owner-listen, a hand command given only in the
::  owner's DM
::
++  command-row
  |=  n=@ud
  ^-  [@da incoming-event:v8:a]
  =/  at  (second n)
  :-  at
  [%post [[~nec at] at] nest [~nec %home] ~[[%inline ~[[%ship ~zod] ' /owner-listen all off']]] &]
::  The replies the hand posts outside a turn, as the DM pointer
::
++  pointers
  |=  caz=(list card)
  ^-  @ud
  (lent (skim caz |=(c=card ?=([%pass [%approval-reply *] *] c))))
::  The bot-run limit drops a fourth bot message before anything answers
::  it, a hand command's pointer included.
::
++  test-a-capped-bots-channel-owner-listen-gets-no-pointer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  out=outcome  bind:m
    %:  catch-up
      bot-room
      (snoc (turn (gulf 3 5) top-row) (command-row 6))
      (bot-posts (gulf 3 6))
      ~
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>(`(list @t)`~['bot-limit' 'bot-message' 'bot-message' 'bot-message'])
  ;<  ~  bind:m  (ex-equal !>((pointers cards.out)) !>(0))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.out)) !>(3))
  (ex-equal !>(activity-through.saved.out) !>((second 6)))
::  Within the limit, a bot's channel /owner-listen gets the pointer and
::  makes no job.
::
++  test-an-uncapped-bots-channel-owner-listen-gets-a-pointer-and-no-job
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  out=outcome  bind:m
    %:  catch-up
      bot-room
      (snoc (turn (gulf 3 4) top-row) (command-row 5))
      (bot-posts (gulf 3 5))
      ~
    ==
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>(`(list @t)`~['bot-message' 'bot-message' 'bot-message'])
  ;<  ~  bind:m  (ex-equal !>((pointers cards.out)) !>(1))
  (ex-equal !>(~(wyt by jobs.saved.out)) !>(2))
::  A pointer counts in a bot run as an admitted bot message does, so a
::  bot's repeated /owner-listen stops being answered at the limit.
::
++  test-a-bots-repeated-channel-owner-listen-stops-being-answered-at-the-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  out=outcome  bind:m
    (catch-up bot-room (turn (gulf 3 6) command-row) (bot-posts (gulf 3 6)) ~)
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>(`(list @t)`~['bot-limit' 'bot-message' 'bot-message' 'bot-message'])
  ;<  ~  bind:m  (ex-equal !>((pointers cards.out)) !>(3))
  (ex-equal !>(~(wyt by jobs.saved.out)) !>(0))
::  Route setup. The head runs and refuses a step of a conversation's
::  setup, or is stopped while it waits.
::
++  guest-sid  (identity:continuity guest-dm)
++  room-sid  (identity:continuity room)
++  dm-row
  |=  [who=@p at=@da]
  ^-  [@da incoming-event:v8:a]
  [at [%dm-post [[who at] at] [%ship who] ~[[%inline ~['hello']]] |]]
::  A live Activity fact wakes the adapter after the initial catch-up.
++  live-dm
  |=  at=@da
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  row  (dm-row ~nec at)
  ;<  ~  bind:m  (set-scry-gate (gate (stream-of ~[row]) &))
  %+  do-agent  /activity
  :+  [~zod %activity]  %fact
  :-  %activity-update-6
  !>(`update:v10:a`[%add [%dm %ship ~nec] at [;;(incoming-event:v10:a +.row) | |]])
::
++  bind-wires
  |=  caz=(list card)
  ^-  (list wire)
  %+  murn  caz
  |=  =card
  ?.  ?=([%pass [%hand %bind @ ~] %agent * %watch *] card)  ~
  `+<.card
::
++  test-a-live-dm-shows-computing-before-binding-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup (with-lane fixture ~nec owner-dm) ~)
  ;<  first=(list card)  bind:m  (live-dm (second 5))
  ;<  s=state-14:t  bind:m  saved
  =/  pending  ~(tap by jobs.s)
  ?>  ?=([* ~] pending)
  =/  id  (scot %uv p.i.pending)
  =/  wake  /wake-job/[id]
  ?>  %+  lien  first
      |=(=card ?=([%pass [%presence ~] %agent [@ %presence] %poke %presence-action-1 *] card))
  ?>  (lien first |=(=card ?=([%pass [%wake-job @ ~] %arvo %b %wait *] card)))
  ;<  ~  bind:m  (ex-equal !>((hand-requests first)) !>(`(list action:hh)`~))
  ;<  woke=(list card)  bind:m  (do-arvo wake [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((bind-wires woke)) !>(`(list wire)`~[/hand/bind/[id]]))
  ;<  again=(list card)  bind:m  (do-arvo wake [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((hand-requests again)) !>(`(list action:hh)`~))
  ;<  denied=(list card)  bind:m  (refuse %bind p.i.pending)
  ?>  (lien denied |=(=card ?=([%pass [%presence ~] %agent *] card)))
  ;<  done=state-14:t  bind:m  saved
  (ex-equal !>(~(wyt by computing.done)) !>(0))
::
++  test-a-second-live-dm-flushes-the-first-bind-in-order
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup (with-lane fixture ~nec owner-dm) ~)
  ;<  *  bind:m  (live-dm (second 5))
  ;<  s=state-14:t  bind:m  saved
  =/  pending  ~(tap by jobs.s)
  ?>  ?=([* ~] pending)
  =/  id  (scot %uv p.i.pending)
  ;<  next=(list card)  bind:m  (live-dm (second 6))
  =/  wires  (bind-wires next)
  ?>  ?=([* * ~] wires)
  ?>  !=(i.wires i.t.wires)
  ;<  ~  bind:m  (ex-equal !>(i.wires) !>(`wire`/hand/bind/[id]))
  ;<  late=(list card)  bind:m  (do-arvo /wake-job/[id] [%behn %wake ~])
  (ex-equal !>((hand-requests late)) !>(`(list action:hh)`~))
::
++  test-reloading-resumes-a-live-dm-without-waiting-for-its-timer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup (with-lane fixture ~nec owner-dm) ~)
  ;<  *  bind:m  (live-dm (second 5))
  ;<  s=state-14:t  bind:m  saved
  =/  pending  ~(tap by jobs.s)
  ?>  ?=([* ~] pending)
  =/  id  (scot %uv p.i.pending)
  ;<  resumed=(list card)  bind:m  (setup s ~)
  ;<  ~  bind:m  (ex-equal !>((bind-wires resumed)) !>(`(list wire)`~[/hand/bind/[id]]))
  ;<  late=(list card)  bind:m  (do-arvo /wake-job/[id] [%behn %wake ~])
  (ex-equal !>((hand-requests late)) !>(`(list action:hh)`~))
::
::  .gate, with the head running when .up and holding sessions .sids.
++  head-gate
  |=  [=stream:v10:a up=? sids=(list @t)]
  =/  rest  (gate stream &)
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %harness @ %$ ~] path)  `!>(up)
  ?:  ?=([%gx @ %harness @ %sessions %json ~] path)
    `!>(`json`[%a (turn sids |=(sid=@t `json`[%s sid]))])
  ?:  ?=([%gx @ %harness @ %head @ %noun ~] path)
    `!>(`[revision=@ud view=view:h next=(unit step:h)]`[0 *view:h ~])
  (rest path)
::  A conversation at .to setting up its route at .phase, with .waiting jobs.
++  setting-up
  |=  [to=destination:t phase=?(%fence %create) waiting=(list [id=@uv actor=@p])]
  ^-  state-14:t
  =/  sid  (identity:continuity to)
  =/  s  allowed-fixture
  =.  s
    %=  s
      lanes  (~(put by lanes.s) sid [to 0 ~])
      routes  (~(put by routes.s) sid ['binding' phase])
      identities  (~(put by identities.s) to sid)
    ==
  %+  roll  waiting
  |=  [[id=@uv actor=@p] s=_s]
  s(jobs (~(put by jobs.s) id [[actor (scot %uv id) to 'hello'] sid %create '']))
::  The head acknowledges conversation .sid's setup step .phase, or refuses it.
++  route-ack
  |=  [sid=@t phase=?(%fence %create %config) refused=?]
  =/  m  (mare ,(list card))
  ^-  form:m
  %^  do-agent  /route/[sid]/(scot %ud 0)/[phase]  [~zod %harness]
  [%poke-ack ?.(refused ~ `~[leaf+"refused"])]
::  Head actions among the emitted cards, as their wire and kind.
++  head-requests
  |=  caz=(list card)
  ^-  (list [path @tas])
  %+  murn  caz
  |=  =card
  ^-  (unit [path @tas])
  ?.  ?=([%pass * %agent * %poke %harness-action-1 *] card)  ~
  =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  card
  `[;;(path wire) -:!<(action:h data)]
++  retry
  |=  id=@uv
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  params  (pairs:enjs:format ~[['id' s+(scot %uv id)]])
  %+  do-poke  %noun
  !>(`request:ad`['fixture' [%n '1'] 'harness/tlon/admission/retry' `params])
++  settled
  %:  acp-error-card:~(. codec ~zod)
    'fixture'  [%n '1']  '-32602'
    'Admission has already settled or been revoked; refresh its state'
  ==
::  Conversation .sid has no job, lane or route, and the newest entry is .kind.
++  ended
  |=  [s=state-14:t sid=@t kind=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    (ex-equal !>((lien ~(val by jobs.s) |=(j=job:t =(sid sid.j)))) !>(|))
  ;<  ~  bind:m
    (ex-equal !>((scag 1 (turn notices.s |=(n=notice:t kind.n)))) !>(`(list @t)`~[kind]))
  ;<  ~  bind:m  (ex-equal !>((~(has by lanes.s) sid)) !>(|))
  (ex-equal !>((~(has by routes.s) sid)) !>(|))
::  Job .id still waits for conversation .sid's setup, at .stage.
++  waiting
  |=  [s=state-14:t sid=@t id=@uv stage=@tas]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>(`(unit @tas)`(bind (~(get by jobs.s) id) |=(j=job:t stage.j))) !>(`stage))
  ;<  ~  bind:m  (ex-equal !>((~(has by lanes.s) sid)) !>(&))
  (ex-equal !>((~(has by routes.s) sid)) !>(&))
::
++  test-a-conversation-whose-route-setup-failed-does-not-stop-other-conversations
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [t1=@da t2=@da t3=@da]  [(second 5) (second 6) (second 7)]
  ;<  *  bind:m  (setup allowed-fixture ~[(dm-row guest t1) (dm-row guest t2) (dm-row ~nec t3)])
  ;<  *  bind:m  (route-ack guest-sid %create &)
  ;<  failed=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ended failed guest-sid 'refusal-notice')
  ;<  ~  bind:m  (ex-equal !>(activity-through.failed) !>(t3))
  ;<  ~  bind:m  (ex-equal !>(deferred.failed) !>(`(map destination:t [after=@da until=@da])`(my ~[[guest-dm [t1 t2]]])))
  ;<  ~  bind:m  (ex-equal !>((~(has by lanes.failed) (identity:continuity owner-dm))) !>(&))
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>(t3))
  ;<  ~  bind:m  (ex-equal !>(deferred.s) !>(`(map destination:t [after=@da until=@da])`~))
  (ex-equal !>((~(has by lanes.s) guest-sid)) !>(&))
++  test-a-failed-route-setup-tells-its-sender-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (setup allowed-fixture ~[(dm-row guest (second 5)) (dm-row guest (second 6))])
  ;<  first=(list card)  bind:m  (route-ack guest-sid %create &)
  ;<  told=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes first)) !>(~[(dm-notice guest last-sent.told)]))
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  again=(list card)  bind:m  (route-ack guest-sid %create &)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes again)) !>(`(list [mark noun])`~))
  (ended s guest-sid 'refusal')
::  A failed setup ends a reaction waiting on it with a note and no post,
::  while a message waiting beside it is still told.
++  test-a-failed-route-setup-posts-nothing-for-a-reaction-and-tells-a-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  (as-reaction (setting-up room %create ~[[0v1 guest] [0v2 ~nec]]) 0v1)
  ;<  *  bind:m  (load-with start (head-gate ~ & ~))
  ;<  caz=(list card)  bind:m  (route-ack room-sid %create &)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes caz)) !>(~[(channel-notice ~nec ~ last-sent.s)]))
  =/  order  |=([a=[@t @p] b=[@t @p]] (aor a b))
  ;<  ~  bind:m
    %+  ex-equal
      !>((sort (turn notices.s |=(n=notice:t `[@t @p]`[kind.n actor.n])) order))
    !>((sort `(list [@t @p])`~[['refusal' guest] ['refusal-notice' ~nec]] order))
  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
::  The room's first route is still being set up for job 0v1. A second post
::  there by the owner, then a DM from the guest, are read over .mention.
::  .off turns the room %off by its own rule.
++  behind-setup
  |=  [mention=? off=?]
  =/  m  (mare ,state-14:t)
  ^-  form:m
  =/  [t1=@da t2=@da]  [(second 5) (second 6)]
  =/  owner=[@da incoming-event:v8:a]
    [t1 [%post [[~nec t1] t1] nest [~nec %home] ~[[%inline ~['hello']]] mention]]
  =/  rows  ~[owner (dm-row guest t2)]
  =/  s  (setting-up room %create ~[[0v1 ~nec]])
  =?  channels.policy.s  off  (my ~[[nest [%off |]]])
  ;<  *  bind:m
    %+  load-with
      s
    (head-gate (stream-of rows) & ~)
  saved
++  room-jobs
  |=  s=state-14:t
  ^-  (list @uv)
  %+  murn  ~(tap by jobs.s)
  |=([id=@uv =job:t] ?.(=(room-sid sid.job) ~ `id))
::  A post heard only by the owner rule is dropped, not held, while its
::  room's first route is pending, so the guest's DM behind it is admitted
::  and the post is never answered later.
++  test-an-owner-rule-post-behind-a-pending-route-is-dropped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  s=state-14:t  bind:m  (behind-setup | |)
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>((second 6)))
  ;<  ~  bind:m  (ex-equal !>((room-jobs s)) !>(~[0v1]))
  ;<  ~  bind:m
    (ex-equal !>((lien ~(val by jobs.s) |=(j=job:t =(guest-sid sid.j)))) !>(&))
  ;<  *  bind:m  (route-ack room-sid %create |)
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  later=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(activity-through.later) !>((second 6)))
  (ex-equal !>((room-jobs later)) !>(~[0v1]))
::  The same holds in a room turned %off, where only the owner rule hears
::  the owner's unmentioned post.
++  test-an-owner-rule-post-in-an-off-room-behind-a-pending-route-is-dropped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  s=state-14:t  bind:m  (behind-setup | &)
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>((second 6)))
  ;<  ~  bind:m  (ex-equal !>(deferred.s) !>(`(map destination:t [after=@da until=@da])`~))
  ;<  ~  bind:m  (ex-equal !>((room-jobs s)) !>(~[0v1]))
  (ex-equal !>((lien ~(val by jobs.s) |=(j=job:t =(guest-sid sid.j)))) !>(&))
::  A mentioned post in the same place waits for its own route without
::  delaying the guest's DM behind it.
++  test-a-mentioned-post-behind-a-pending-route-is-held
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  s=state-14:t  bind:m  (behind-setup & |)
  ;<  ~  bind:m  (ex-equal !>(activity-through.s) !>((second 6)))
  ;<  ~  bind:m  (ex-equal !>(deferred.s) !>(`(map destination:t [after=@da until=@da])`(my ~[[room [~2026.10.1 (second 5)]]])))
  ;<  ~  bind:m  (ex-equal !>(catching-up.s) !>(&))
  ;<  ~  bind:m  (ex-equal !>((room-jobs s)) !>(~[0v1]))
  (ex-equal !>((lien ~(val by jobs.s) |=(j=job:t =(guest-sid sid.j)))) !>(&))
++  test-a-failed-route-setup-tells-each-sender-waiting-in-a-channel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    %+  load-with
      (setting-up room %create ~[[0v1 ~nec] [0v2 guest] [0v3 ~nec]])
    (head-gate ~ & ~)
  ;<  caz=(list card)  bind:m  (route-ack room-sid %create &)
  ;<  s=state-14:t  bind:m  saved
  ::  One entry per message, one notice per sender.
  ;<  ~  bind:m  (ex-equal !>((lent (messenger-pokes caz))) !>(2))
  =/  order  |=([a=[@t @p] b=[@t @p]] (aor a b))
  ;<  ~  bind:m
    %+  ex-equal
      !>((sort (turn notices.s |=(n=notice:t `[@t @p]`[kind.n actor.n])) order))
    !>((sort `(list [@t @p])`~[['refusal-notice' ~nec] ['refusal' ~nec] ['refusal-notice' guest]] order))
  ;<  ~  bind:m  (ex-equal !>(jobs.s) !>(`(map @uv job:t)`~))
  ;<  ~  bind:m  (ex-equal !>((~(has by lanes.s) room-sid)) !>(|))
  (ex-equal !>((~(has by routes.s) room-sid)) !>(|))
++  test-the-next-message-after-a-failed-route-setup-is-bound-and-observed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  rows  ~[(dm-row guest (second 5)) (dm-row guest (second 6)) (dm-row guest (second 7))]
  ;<  *  bind:m  (setup allowed-fixture rows)
  ;<  *  bind:m  (route-ack guest-sid %create &)
  ;<  woke=(list card)  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  ~  bind:m
    %+  ex-equal  !>((head-requests woke))
    !>(`(list [path @tas])`~[[/route/[guest-sid]/(scot %ud 0)/create %new-with-suffix]])
  ;<  ready=(list card)  bind:m  (route-ack guest-sid %create |)
  ;<  ~  bind:m
    (ex-equal !>((turn (hand-requests ready) |=(act=action:hh `@tas`-.act))) !>(`(list @tas)`~[%bind]))
  ;<  bound=state-14:t  bind:m  saved
  =/  id  (snag 0 ~(tap in ~(key by jobs.bound)))
  ;<  observed=(list card)  bind:m  (hand-result %bind id [%& ~])
  ;<  ~  bind:m
    (ex-equal !>((turn (hand-requests observed) |=(act=action:hh `@tas`-.act))) !>(`(list @tas)`~[%observe]))
  ;<  *  bind:m  (do-arvo /poll [%behn %wake ~])
  ;<  s=state-14:t  bind:m  saved
  (ex-equal !>(activity-through.s) !>((second 7)))
++  test-a-refused-fence-ends-the-setup-and-its-retry-has-settled
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (load-with (setting-up guest-dm %fence ~[[0v1 guest]]) (head-gate ~ & ~[guest-sid]))
  ;<  *  bind:m  (route-ack guest-sid %fence &)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ended s guest-sid 'refusal-notice')
  ;<  caz=(list card)  bind:m  (retry 0v1)
  (ex-equal !>((lien caz |=(c=card =(c settled)))) !>(&))
++  test-a-refused-config-ends-the-setup
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (load-with (setting-up guest-dm %fence ~[[0v1 guest]]) (head-gate ~ & ~[guest-sid]))
  ;<  fenced=(list card)  bind:m  (route-ack guest-sid %fence |)
  ;<  ~  bind:m
    %+  ex-equal  !>((head-requests fenced))
    !>(`(list [path @tas])`~[[/route/[guest-sid]/(scot %ud 0)/config %config]])
  ;<  *  bind:m  (route-ack guest-sid %config &)
  ;<  s=state-14:t  bind:m  saved
  (ended s guest-sid 'refusal-notice')
++  test-a-refused-create-with-an-existing-session-restarts-the-setup
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (load-with (setting-up guest-dm %create ~[[0v1 guest]]) (head-gate ~ & ~))
  ;<  ~  bind:m  (set-scry-gate (head-gate ~ & ~[guest-sid]))
  ;<  caz=(list card)  bind:m  (route-ack guest-sid %create &)
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m
    %+  ex-equal  !>((head-requests caz))
    !>(`(list [path @tas])`~[[/route/[guest-sid]/(scot %ud 0)/fence %fence]])
  (waiting s guest-sid 0v1 %create)
++  test-a-setup-on-a-stopped-head-waits-and-is-bound-after-reconnect
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (load-with (setting-up guest-dm %fence ~[[0v1 guest]]) (head-gate ~ | ~))
  ;<  *  bind:m  (retry 0v1)
  ;<  stopped=state-14:t  bind:m  saved
  ;<  ~  bind:m  (waiting stopped guest-sid 0v1 %error)
  ;<  ~  bind:m  (set-scry-gate (head-gate ~ & ~))
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%kick ~])
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  caz=(list card)  bind:m  (route-ack guest-sid %create |)
  =/  binds
    %+  murn  (hand-requests caz)
    |=(act=action:hh ?.(?=(%bind -.act) ~ `address.config.act))
  (ex-equal !>(binds) !>(`(list @t)`~['dm/~bus']))
++  test-a-session-gone-after-its-fence-ends-the-setup
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (load-with (setting-up guest-dm %fence ~[[0v1 guest]]) (head-gate ~ & ~[guest-sid]))
  ;<  ~  bind:m  (set-scry-gate (head-gate ~ & ~))
  ;<  *  bind:m  (route-ack guest-sid %fence |)
  ;<  s=state-14:t  bind:m  saved
  (ended s guest-sid 'refusal-notice')
++  test-a-head-stopped-after-a-fence-leaves-the-setup-waiting
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (load-with (setting-up guest-dm %fence ~[[0v1 guest]]) (head-gate ~ & ~[guest-sid]))
  ;<  ~  bind:m  (set-scry-gate (head-gate ~ | ~[guest-sid]))
  ;<  *  bind:m  (route-ack guest-sid %fence |)
  ;<  s=state-14:t  bind:m  saved
  (waiting s guest-sid 0v1 %error)
::  An unmentioned owner post in the owner's room, as admission names it.
++  heard
  |=  at=@da
  ^-  input:t
  =/  event=incoming-event:v8:a
    [%post [[~nec at] at] nest [~nec %home] ~[[%inline ~['hello']]] |]
  =/  input  (need (normalize:policy ~zod now policy:fixture event))
  ?>  (unaddressed:hd event.input)
  input
::  The room's reference while .waiting jobs are here, the head's ledger is
::  .ledger and local %channels holds .posts at the top level.
++  room-reference
  |=  [waiting=(list input:t) ledger=state:hh posts=(list post-row)]
  =/  m  (mare ,@t)
  ^-  form:m
  =/  s  (with-lane fixture ~nec room)
  =.  jobs.s
    (malt (turn waiting |=(=input:t [(sham input) [input room-sid %observe '']])))
  =/  scries
    |=  =path
    ^-  (unit vase)
    ?:  =(path [%gu (scot %p ~zod) %channels (scot %da now) %$ ~])  `!>(&)
    ?:  =(path [%gu base])  `!>(&)
    ?:  &(?=([%gx *] path) =(base (scag (lent base) t.path)))
      `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ posts) ~ ~ 0 0])
    ((gate-over ~ ledger) path)
  ;<  *  bind:m  (load-with s scries)
  ;<  =cage  bind:m  (got-peek /x/context/[room-sid]/binding/(scot %p ~nec)/event)
  (pure:m (need !<((unit @t) q.cage)))
++  shows
  |=  [reference=@t at=@da]
  ^-  ?
  ?=(^ (find (trip (scot %da at)) (trip reference)))
::  A waiting message is left out of its own reference, though its event id
::  carries the unaddressed prefix.
++  test-an-unmentioned-owner-post-is-not-in-its-own-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [t0=@da t1=@da]  [(second 4) (second 5)]
  ;<  reference=@t  bind:m
    (room-reference ~[(heard t1)] *state:hh ~[(post t0 guest) (post t1 ~nec)])
  (ex-equal !>([(shows reference t0) (shows reference t1)]) !>([& |]))
::  The owner's DM reference while the head's ledger is .ledger and no job
::  waits here, as when the head reads it for a later request of a turn.
++  owner-reference
  |=  ledger=state:hh
  =/  m  (mare ,(unit @t))
  ^-  form:m
  ;<  *  bind:m  (load-with (with-lane fixture ~nec owner-dm) (gate-over ~ ledger))
  ;<  =cage  bind:m
    (got-peek /x/context/(identity:continuity owner-dm)/binding/(scot %p ~nec)/event)
  (pure:m !<((unit @t) q.cage))
::  A card tap the head is running or has queued, its job here gone,
::  still withholds the workspace rule; an ordinary message does not.
++  test-a-card-tap-in-the-heads-ledger-withholds-the-workspace-rule
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  tap  'Create the "Lisbon Trip" workspace\0a[Workspace card: create]'
  =/  observed
    |=  [text=@t =phase:hh]
    ^-  state:hh
    =/  ledger  *state:hh
    ledger(observations (my ~[[0v1 ['binding' 'event' '~nec' text now phase]]]))
  ;<  running=(unit @t)  bind:m  (owner-reference (observed tap %running))
  ;<  queued=(unit @t)  bind:m  (owner-reference (observed tap %queued))
  ;<  plain=(unit @t)  bind:m  (owner-reference (observed 'Plan a trip.' %running))
  (ex-equal !>([running queued plain]) !>([~ ~ `rule:workspace-plan]))
::  Two such posts queued in the head behind a running turn, the one starting
::  and the one after it, are left out of each other's reference.
++  test-unmentioned-owner-posts-queued-in-the-head-are-not-in-each-others-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [t0=@da t1=@da t2=@da]  [(second 4) (second 5) (second 6)]
  =/  observe
    |=  [at=@da =phase:hh]
    ^-  observation:hh
    ['binding' event:(heard at) '~nec' 'hello' at phase]
  =/  ledger  *state:hh
  =.  observations.ledger  (my ~[[0v1 (observe t1 %running)] [0v2 (observe t2 %queued)]])
  ;<  reference=@t  bind:m
    (room-reference ~ ledger ~[(post t0 guest) (post t1 ~nec) (post t2 ~nec)])
  %+  ex-equal
    !>([(shows reference t0) (shows reference t1) (shows reference t2)])
  !>([& | |])
::  The thread's reference while local %channels holds .posts at the top
::  level and one reply under .parent-at. Only the parent's one-post page
::  and the replies page are answered: any other %channels read, the
::  whole-ship v-channels among them, blocks the peek.
++  thread-reference
  |=  posts=(list post-row)
  =/  m  (mare ,(unit @t))
  ^-  form:m
  =/  post-page
    (weld base-5 /posts/older/(scot %ud +(parent-at))/1/outline/channel-posts-5)
  =/  reply-page
    %+  weld  base-5
    /posts/post/id/(scot %ud parent-at)/replies/newest/8/channel-replies-5
  =/  scries
    |=  =path
    ^-  (unit vase)
    ?:  =(path [%gu (scot %p ~zod) %channels (scot %da now) %$ ~])  `!>(&)
    ?:  =(path [%gu base])  `!>(&)
    ?:  =(path [%gx post-page])
      `!>(`paged-posts:v10:dv`[(gas:on-posts:v10:dv ~ (turn posts newer-post)) ~ ~ 0 0])
    ?:  =(path [%gx reply-page])
      `!>(`replies:v10:dv`(gas:on-replies:v10:dv ~ ~[(newer-reply (reply message-at ~nec))]))
    ((gate-over ~ *state:hh) path)
  ;<  *  bind:m  (load-with (with-lane fixture ~nec thread) scries)
  ;<  =cage  bind:m
    (got-peek /x/context/(identity:continuity thread)/binding/(scot %p guest)/event)
  (pure:m !<((unit @t) q.cage))
::  A thread's reference needs its parent, read as one post: a live parent
::  gives the parent and its replies, a missing or deleted one gives none.
++  test-a-thread-reference-reads-only-its-parent-post
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  live=(unit @t)  bind:m  (thread-reference ~[(post parent-at ~nec)])
  ;<  missing=(unit @t)  bind:m
    (thread-reference ~[(post ~2026.10.1..00.00.01 ~nec)])
  ;<  deleted=(unit @t)  bind:m  (thread-reference ~[(tombstone parent-at)])
  ?>  ?=(^ live)
  ;<  ~  bind:m
    (ex-equal !>([(shows u.live parent-at) (shows u.live message-at)]) !>([& &]))
  (ex-equal !>([missing deleted]) !>([~ ~]))
::  Reactions. ~zod, the bot, wrote the message at .message-at; ~nec, the
::  owner, reacts to it at .react-at. ~nec's DM with the bot holds the
::  same message, and the parent at .parent-at is ~nec's.
::
+$  writ-row  [@da (may:v7:cv writ:v7:cv)]
+$  dm-reply-row  [@da (may:v7:cv reply:v7:cv)]
+$  reacts  (list [author:v9:dv react:v9:dv])
++  react-at  ~2026.10.1..00.00.07
++  hello  `story:v9:dv`~[[%inline ~['hello']]]
++  ours  `author:v9:dv`[~zod ~ ~]
++  thumbs  `reacts`~[[~nec '👍']]
++  said-text  'reacted 👍 to your message: "hello"'
::  When the DM messages stored at .message-at and .parent-at were sent:
::  %chat keys a writ by when it was stored, and its id carries when it
::  was sent.
++  sent-at  ~2026.10.1..00.00.04
++  parent-sent  ~2026.10.1..00.00.01
++  our-post
  |=  [at=@da =reacts]
  ^-  post-row
  =/  p=post:v9:dv  *post:v9:dv
  [at %& p(id at, author ours, content hello, reacts (malt reacts))]
++  our-reply
  |=  =reacts
  ^-  reply-row
  =/  r=reply:v9:dv  *reply:v9:dv
  [message-at %& r(id message-at, parent-id parent-at, author ours, content hello, reacts (malt reacts))]
++  writ
  |=  [at=@da sent=@da who=author:v9:dv =reacts replies=(list dm-reply-row)]
  ^-  writ-row
  =/  w=writ:v7:cv  *writ:v7:cv
  :+  at  %&
  %=  w
    id  [?@(who who ship.who) sent]
    time  at
    author  who
    content  hello
    reacts  (malt reacts)
    replies  (gas:on:replies:v7:cv ~ replies)
  ==
++  dm-reply
  |=  =reacts
  ^-  dm-reply-row
  =/  r=reply:v7:cv  *reply:v7:cv
  :+  message-at  %&
  %=  r
    id  [~zod sent-at]
    parent-id  [~nec parent-sent]
    time  message-at
    author  ours
    content  hello
    reacts  (malt reacts)
  ==
::  A reaction row: by .who with .react, to our message keyed at .at, under
::  the message at .parent-at when .threaded.
++  in-channel
  |=  [at=@da threaded=? who=author:v9:dv =react:v9:dv]
  ^-  incoming-event:v10:a
  =/  parent  ?.(threaded ~ `[[~nec parent-at] parent-at])
  [%react [[~zod at] at] parent nest [~nec %home] who react]
++  in-dm
  |=  [threaded=? who=author:v9:dv =react:v9:dv]
  ^-  incoming-event:v10:a
  =/  parent  ?.(threaded ~ `[[~nec parent-sent] parent-at])
  [%dm-react [[~zod sent-at] message-at] parent [%ship ~nec] who react]
::  What local %channels and %chat hold: .posts at the channel's top level,
::  ~ to block every %channels read, .replies under .parent-at, and the
::  writs of ~nec's DM, ~ when there is no such DM.
+$  place
  $:  posts=(unit (list post-row))
      replies=(list reply-row)
      dm=(unit (list writ-row))
  ==
++  nowhere  `place`[~ ~ ~]
++  posted
  |=  =reacts
  ^-  place
  [`~[(our-post message-at reacts)] ~ ~]
++  stream-v10
  |=  rows=(list [@da incoming-event:v10:a])
  ^-  stream:v10:a
  (gas:on-stream:v10:a ~ (turn rows |=([at=@da e=incoming-event:v10:a] [at [e | |]])))
::  The rows of .rows keyed at .at
++  keyed
  |*  [rows=(list [@da *]) at=@da]
  (skim rows |=([key=@da *] =(key at)))
::  .gate, with local %channels and %chat holding .place. Only the reads
::  of one message are answered, each bounded just above a time the test
::  supplies: a channel post's one-post page at a reacted message's
::  top-level key or a post of .place, a reply's one-reply page under
::  .parent-at at a reacted reply or a reply of .place, and a page of
::  ~nec's DM at the time a row of .rows stores its top-level message,
::  light for the message reacted to and heavy for a reacted reply's
::  parent. Any other %channels or ~nec DM page blocks, and the message's
::  own blob read is answered from .place.
++  react-gate
  |=  [rows=(list [@da incoming-event:v10:a]) =place member=?]
  =/  rest  (gate (stream-v10 rows) member)
  =/  dm-reads=(list [at=@da mode=?(%light %heavy)])
    %+  murn  rows
    |=  [* event=incoming-event:v10:a]
    ^-  (unit [@da ?(%light %heavy)])
    ?.  ?=(%dm-react -.event)  ~
    ?~  parent.event  `[time.key.event %light]
    `[time.u.parent.event %heavy]
  =/  post-keys=(list @da)
    %+  murn  rows
    |=  [* event=incoming-event:v10:a]
    ^-  (unit @da)
    ?.  ?=(%react -.event)  ~
    `time:(fall parent.event key.event)
  =/  reply-keys=(list @da)
    %+  murn  rows
    |=  [* event=incoming-event:v10:a]
    ^-  (unit @da)
    ?.  &(?=(%react -.event) ?=(^ parent.event))  ~
    `time.key.event
  =/  dm-pages  (dm-writs:~(. paths [~zod now]) ~nec)
  |=  =path
  ^-  (unit vase)
  ?:  ?=([@ @ %channels *] path)
    ?~  posts.place  ~
    =/  read  (answer:channel-read (governed [& & now ~ ~]) path)
    ?^  read  u.read
    ?:  =(path [%gu (scot %p ~zod) %channels (scot %da now) %$ ~])  `!>(&)
    ?:  =(path [%gu base])  `!>(&)
    =/  post-at
      %+  skim  (weld post-keys (turn u.posts.place head))
      |=  at=@da
      =(path [%gx (weld base /posts/older/(scot %ud +(at))/1/outline/channel-posts-4)])
    ?^  post-at
      `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ (keyed u.posts.place i.post-at)) ~ ~ 0 0])
    =/  reply-at
      %+  skim  (weld reply-keys (turn replies.place head))
      |=  at=@da
      =/  page
        /posts/post/id/(scot %ud parent-at)/replies/older/(scot %ud +(at))/1/channel-replies-4
      =(path [%gx (weld base page)])
    ?^  reply-at
      `!>(`replies:v9:dv`(gas:on-replies:v9:dv ~ (keyed replies.place i.reply-at)))
    (blob-read [& & now u.posts.place `replies.place] path)
  ?:  ?=([%gu @ %chat @ %dm @ ~] path)
    =/  nec  [%gu (scot %p ~zod) %chat (scot %da now) %dm (scot %p ~nec) ~]
    `!>(&(?=(^ dm.place) =(path nec)))
  ?:  ?=([%gx @ %chat @ %v4 %dm @ %writs *] path)
    ?~  dm.place  ~
    =/  read
      %+  skim  dm-reads
      |=  [at=@da mode=?(%light %heavy)]
      =(path [%gx (weld dm-pages /older/(scot %ud +(at))/1/[mode]/chat-paged-writs-4)])
    ?~  read  ~
    `!>(`paged-writs:v7:cv`[(gas:on:writs:v7:cv ~ (keyed u.dm.place at.i.read)) ~ ~ 0 0])
  ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>(`(set @p)`~)
  (rest path)
::  Catch up on .rows from .saved, reading .place.
++  reacting
  |=  [start=state-14:t rows=(list [@da incoming-event:v10:a]) =place]
  =/  m  (mare ,outcome)
  ^-  form:m
  ;<  ~  bind:m  watched
  ;<  ~  bind:m  (set-scry-gate (react-gate rows place &))
  ;<  *  bind:m  (do-load adapter `!>(start))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s=state-14:t  bind:m  saved
  (pure:m caz s)
++  inputs
  |=  out=outcome
  ^-  (list input:t)
  (turn ~(val by jobs.saved.out) |=(=job:t input.job))
::  One quiet reaction job to .to with .text, one `reaction` entry, the
::  cursor past .at, and nothing posted.
++  took
  |=  [out=outcome to=destination:t text=@t at=@da]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>((kinds out)) !>(`(list @t)`~['reaction']))
  =/  got  (inputs out)
  ?>  ?=([* ~] got)
  ;<  ~  bind:m  (ex-equal !>([actor to text]:i.got) !>([~nec to text]))
  ;<  ~  bind:m  (ex-equal !>((reacted:hd event.i.got)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes cards.out)) !>(`(list [mark noun])`~))
  (ex-equal !>(activity-through.saved.out) !>(at))
::  Nothing admitted or noted, no request, nothing posted, the cursor past .at.
++  passed
  |=  [out=outcome at=@da]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>((kinds out)) !>(`(list @t)`~))
  ;<  ~  bind:m  (ex-equal !>(jobs.saved.out) !>(`(map @uv job:t)`~))
  ;<  ~  bind:m  (ex-equal !>(approvals.saved.out) !>(*approvals:t))
  ;<  ~  bind:m  (ex-equal !>((messenger-pokes cards.out)) !>(`(list [mark noun])`~))
  (ex-equal !>(activity-through.saved.out) !>(at))
::
++  test-a-v6-add-fact-wakes-catch-up-for-a-reaction-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  row  [react-at (in-channel message-at | ~nec '👍')]
  =/  fact
    %+  do-agent  /activity
    :+  [~zod %activity]  %fact
    :-  %activity-update-6
    !>(`update:v10:a`[%add [%channel nest [~nec %home]] react-at [+.row | |]])
  ;<  *  bind:m  (reacting fixture ~ (posted thumbs))
  ::  Loading renews the head watch; the head acknowledges it before the row.
  ;<  *  bind:m  (do-agent /head [~zod %harness] [%watch-ack ~])
  ;<  loaded=state-14:t  bind:m  saved
  ;<  ~  bind:m  (ex-equal !>(jobs.loaded) !>(`(map @uv job:t)`~))
  ;<  ~  bind:m  (set-scry-gate (react-gate ~[row] (posted thumbs) &))
  ;<  caz=(list card)  bind:m  fact
  ;<  woke=state-14:t  bind:m  saved
  ;<  ~  bind:m  (took [caz woke] [%channel nest ~] said-text react-at)
  ;<  *  bind:m  fact
  ;<  again=state-14:t  bind:m  saved
  (ex-equal !>(jobs.again) !>(jobs.woke))
::  A reply of ours under ~nec's post, our DM message and our DM reply.
++  test-a-reaction-goes-to-the-reacted-messages-own-conversation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  thread-place  `place`[`~[(post parent-at ~nec)] ~[(our-reply thumbs)] ~]
  ;<  thread=outcome  bind:m
    (reacting fixture ~[[react-at (in-channel message-at & ~nec '👍')]] thread-place)
  ;<  ~  bind:m  (took thread [%channel nest `parent-at] said-text react-at)
  ;<  dm=outcome  bind:m
    %^  reacting  fixture  ~[[react-at (in-dm | ~nec '👍')]]
    [~ ~ `~[(writ message-at sent-at ours thumbs ~)]]
  ;<  ~  bind:m  (took dm [%dm ~nec ~] said-text react-at)
  ;<  dm-thread=outcome  bind:m
    %^  reacting  fixture  ~[[react-at (in-dm & ~nec '👍')]]
    [~ ~ `~[(writ parent-at parent-sent ~nec ~ ~[(dm-reply thumbs)])]]
  (took dm-thread [%dm ~nec `[~nec parent-sent]] said-text react-at)
::  The message must still be there and ours, and still carry this reaction
::  under the reactor's own author key.
++  test-a-reaction-to-a-gone-message-or-a-reaction-since-removed-starts-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  none
    |=  [event=incoming-event:v10:a =place]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  out=outcome  bind:n  (reacting fixture ~[[react-at event]] place)
    (passed out react-at)
  =/  top  (in-channel message-at | ~nec '👍')
  =/  theirs=post-row
    =/  p=post:v9:dv  *post:v9:dv
    [message-at %& p(id message-at, author ~nec, content hello, reacts (malt thumbs))]
  ;<  ~  bind:m  (none top [`~[[message-at %| [message-at ours 1 now]]] ~ ~])
  ;<  ~  bind:m  (none top [`~ ~ ~])
  ;<  ~  bind:m  (none top (posted ~))
  ;<  ~  bind:m  (none top (posted ~[[~nec '👎']]))
  ;<  ~  bind:m  (none top (posted ~[[[~nec `'Nec' ~] '👍']]))
  ;<  ~  bind:m  (none top [`~[theirs] ~ ~])
  ;<  ~  bind:m  (none (in-channel message-at & ~nec '👍') [`~[(tombstone parent-at)] ~ ~])
  ;<  ~  bind:m  (none (in-dm | ~nec '👍') nowhere)
  ;<  ~  bind:m  (none (in-dm & ~nec '👍') [~ ~ `~])
  (none (in-dm | ~nec '👍') [~ ~ `~[[message-at %| [[~zod sent-at] 1 message-at ours now]]]])
++  test-a-bot-profile-reactor-and-an-any-reaction-are-matched-as-written
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  profile  `author:v9:dv`[~nec `'Nec' ~]
  ;<  bot=outcome  bind:m
    %^  reacting  fixture  ~[[react-at (in-channel message-at | profile '👍')]]
    (posted ~[[profile '👍']])
  ;<  ~  bind:m  (took bot [%channel nest ~] said-text react-at)
  ;<  any=outcome  bind:m
    %^  reacting  fixture  ~[[react-at (in-channel message-at | ~nec [%any 'yes'])]]
    (posted ~[[~nec [%any 'yes']]])
  (took any [%channel nest ~] 'reacted yes to your message: "hello"' react-at)
::  ~bus is allowed, but no longer reads the channel: it starts nothing and
::  opens no request.
++  test-a-reactor-without-native-read-starts-nothing-and-is-not-asked-about
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  rows  ~[[react-at (in-channel message-at | guest '👍')]]
  =/  place  (posted ~[[guest '👍']])
  ;<  ~  bind:m  watched
  ;<  ~  bind:m  (set-scry-gate (react-gate rows place |))
  ;<  *  bind:m  (do-load adapter `!>(allowed-fixture))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s=state-14:t  bind:m  saved
  ;<  ~  bind:m  (passed [caz s] react-at)
  ;<  read=outcome  bind:m  (reacting allowed-fixture rows place)
  (ex-equal !>((kinds read)) !>(`(list @t)`~['reaction']))
::  ~bus is allowed, reads the channel and its reaction is still there, but
::  the owner blocked it after Activity retained the row: it starts nothing.
++  test-a-retained-reaction-by-a-since-blocked-ship-starts-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  rows  ~[[react-at (in-channel message-at | guest '👍')]]
  =/  rest  (react-gate rows (posted ~[[guest '👍']]) &)
  ;<  ~  bind:m  watched
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>((silt ~[guest]))
    (rest path)
  ;<  *  bind:m  (do-load adapter `!>(allowed-fixture))
  ;<  caz=(list card)  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  s=state-14:t  bind:m  saved
  (passed [caz s] react-at)
::  The cutoff is judged by when the reaction was added, not by the message.
++  test-a-reaction-is-judged-against-the-cutoff-by-its-own-time
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  rows  ~[[react-at (in-channel message-at | ~nec '👍')]]
  =/  start  fixture
  ;<  after=outcome  bind:m
    (reacting start(channel-after ~2026.10.1..00.00.06) rows (posted thumbs))
  ;<  ~  bind:m  (took after [%channel nest ~] said-text react-at)
  ;<  before=outcome  bind:m
    (reacting start(channel-after react-at) rows (posted thumbs))
  (passed before react-at)
::  A reaction never waits for room: it is dropped before any read, and a
::  DM from ~bus behind it is admitted, or at a global limit waits for room.
++  test-a-reaction-is-dropped-at-every-capacity-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  dm-at  ~2026.10.1..00.00.08
  =/  rows
    :~  [react-at (in-channel message-at | ~nec '👍')]
        [dm-at ;;(incoming-event:v10:a +:(dm-row guest dm-at))]
    ==
  =/  dropped
    |=  start=state-14:t
    =/  n  (mare ,~)
    ^-  form:n
    ;<  out=outcome  bind:n  (reacting start(allowed.policy (silt ~[guest])) rows nowhere)
    ;<  ~  bind:n  (ex-equal !>((kinds out)) !>(`(list @t)`~['message']))
    ;<  ~  bind:n  (ex-equal !>((lien (inputs out) |=(=input:t (reacted:hd event.input)))) !>(|))
    (ex-equal !>(activity-through.saved.out) !>(dm-at))
  ;<  ~  bind:m  (dropped full-room)
  ;<  ~  bind:m  (dropped (setting-up room %create ~[[0v1 ~nec]]))
  ::  At a global limit the DM waits past the dropped reaction; with room,
  ::  it is admitted and the reaction is not read again.
  =/  held
    |=  [start=state-14:t scries=$-(path (unit vase))]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  ~  bind:n  watched
    ;<  ~  bind:n  (set-scry-gate scries)
    ;<  *  bind:n  (do-load adapter `!>(start(allowed.policy (silt ~[guest]))))
    ;<  *  bind:n  (do-arvo /boot [%behn %wake ~])
    ;<  s=state-14:t  bind:n  saved
    ;<  ~  bind:n  (ex-equal !>((kinds [~ s])) !>(`(list @t)`~))
    ;<  ~  bind:n  (ex-equal !>(catching-up.s) !>(&))
    ;<  ~  bind:n  (ex-equal !>(activity-through.s) !>(react-at))
    ;<  out=outcome  bind:n  (reacting s(jobs ~) rows nowhere)
    ;<  ~  bind:n  (ex-equal !>((kinds out)) !>(`(list @t)`~['message']))
    ;<  ~  bind:n  (ex-equal !>((lien (inputs out) |=(=input:t (reacted:hd event.input)))) !>(|))
    (ex-equal !>(activity-through.saved.out) !>(dm-at))
  =/  full  fixture
  =.  jobs.full
    %-  malt
    %+  turn  (gulf 1 64)
    |=  n=@ud
    ^-  [@uv job:t]
    [`@uv`n [[~bud (scot %ud n) [%dm ~bud ~] 'queued'] 'elsewhere' %error '']]
  ;<  ~  bind:m  (held full (react-gate rows nowhere &))
  =/  ids  (turn (gulf 1 128) |=(n=@ud `@uv`n))
  =/  queued  *state:hh
  =.  bindings.queued  (my ~[['elsewhere' ['tlon' 'dm/~bud' 'elsewhere' ~ &]]])
  =.  observations.queued
    %-  malt
    %+  turn  ids
    |=  id=@uv
    ^-  [@uv observation:hh]
    [id ['elsewhere' (scot %uv id) '~bud' 'queued' now %queued]]
  =.  queue.queued  ids
  =/  rest  (react-gate rows nowhere &)
  %+  held  fixture
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(queued)
  (rest path)
::  A reaction between bots' messages neither counts toward their run nor
::  ends it.
++  test-a-reaction-neither-extends-nor-ends-a-bot-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  on-ours  |=(n=@ud [(second n) (in-channel parent-at | ~nec '👍')])
  =/  bot-rows
    |=  ns=(list @ud)
    (turn ns |=(n=@ud [-:(top-row n) ;;(incoming-event:v10:a +:(top-row n))]))
  =/  posts
    |=  bots=(list @ud)
    `place`[`[(our-post parent-at thumbs) (bot-posts bots)] ~ ~]
  ;<  ended=outcome  bind:m
    %^  reacting  bot-room
      :(weld (bot-rows ~[3 4 5]) ~[(on-ours 6)] (bot-rows ~[7]))
    (posts ~[3 4 5 7])
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds ended))
    !>(`(list @t)`~['bot-limit' 'reaction' 'bot-message' 'bot-message' 'bot-message'])
  ;<  extended=outcome  bind:m
    %^  reacting  bot-room
      :(weld (bot-rows ~[3 4]) ~[(on-ours 5)] (bot-rows ~[6]))
    (posts ~[3 4 6])
  %+  ex-equal  !>((kinds extended))
  !>(`(list @t)`~['bot-message' 'reaction' 'bot-message' 'bot-message'])
++  test-three-reactions-in-a-row-start-turns-and-the-fourth-is-noted-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  rows
    %+  turn  (gulf 6 10)
    |=(n=@ud [(second n) (in-channel message-at | ~nec '👍')])
  ;<  out=outcome  bind:m  (reacting (with-lane fixture ~nec room) rows (posted thumbs))
  ;<  ~  bind:m
    %+  ex-equal  !>((kinds out))
    !>(`(list @t)`~['reaction-limit' 'reaction' 'reaction' 'reaction'])
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.saved.out)) !>(3))
  (ex-equal !>(activity-through.saved.out) !>((second 10)))
::  Only a person's message ends a run of reactions; a capped reaction is
::  not read at all, as every %channels read here would block.
++  test-only-a-persons-message-resets-the-reaction-cap
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  rows  ~[[react-at (in-channel message-at | ~nec '👍')]]
  =/  noted
    |=  before=(list @t)
    =/  s  fixture
    s(notices (turn before |=(kind=@t `notice:t`[0 now kind ~nec (address:policy room) ''])))
  =/  capped
    |=  [before=(list @t) new=(list @t)]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  out=outcome  bind:n  (reacting (noted before) rows nowhere)
    ;<  ~  bind:n  (ex-equal !>((kinds out)) !>((weld new before)))
    ;<  ~  bind:n  (ex-equal !>(jobs.saved.out) !>(`(map @uv job:t)`~))
    (ex-equal !>(activity-through.saved.out) !>(react-at))
  ;<  ~  bind:m  (capped ~['reaction' 'reaction' 'reaction'] ~['reaction-limit'])
  ;<  ~  bind:m  (capped ~['reaction-limit' 'reaction' 'reaction' 'reaction'] ~)
  ;<  ~  bind:m  (capped ~['reaction' 'bot-message' 'reaction' 'reaction'] ~['reaction-limit'])
  ;<  reset=outcome  bind:m
    (reacting (noted ~['message' 'reaction' 'reaction' 'reaction']) rows (posted thumbs))
  (ex-equal !>((scag 1 (kinds reset))) !>(`(list @t)`~['reaction']))
::  A channel whose first checkpoint has not arrived (load.net = |) is excluded
::  from visible-channels even when its local perm.group names the group.
++  test-unloaded-channel-is-excluded-from-visible-channels
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  other-nest=nest:g  [%chat ~nec %notes]
  =/  grp=group:v11:g  *group:v11:g
  =.  privacy.admissions.grp  %private
  =.  admins.grp  (silt ~[%admin])
  =.  seats.grp
    %-  my
    :~  [~nec [(silt ~[%admin]) ~2026.9.1]]
        [~zod [(silt ~[%admin]) ~2026.9.1]]
    ==
  =.  channels.grp
    %-  my
    :~  [[%chat ~nec %general] *channel:v11:g]
        [other-nest *channel:v11:g]
    ==
  =/  gr=groups:v11:g  (my ~[[[~nec %home] grp]])
  =/  make-chan
    |=  loaded=?
    =/  c=v-channel:v10:dv  *v-channel:v10:dv
    =.  load.net.c  loaded
    =.  group.perm.c  [~nec %home]
    c
  =/  probe
    |=  other-loaded=?
    =/  n  (mare ,(set [@t @p @t]))
    ^-  form:n
    =/  chans=v-channels:v10:dv
      %-  my
      :~  [[%chat ~nec %general] (make-chan &)]
          [[%chat ~nec %notes] (make-chan other-loaded)]
      ==
    =/  scries
      |=  =path
      ^-  (unit vase)
      ?:  ?=([%gd @ %groups @ %$ ~] path)  `!>(%groups)
      ?:  ?=([%cu @ %groups @ %mar %groups-3 %hoon ~] path)  `!>(&)
      ?:  ?=([%gx @ %groups @ %v3 %groups %noun ~] path)  `!>(gr)
      ?:  ?=([%gu @ %groups @ %groups @ @ ~] path)  `!>(&)
      ?:  ?=([%gx @ %channels @ %v5 %v-channels %noun ~] path)  `!>(chans)
      ((gate-over ~ *state:hh) path)
    ;<  *  bind:n  (load-with (with-lane fixture ~nec room) scries)
    ;<  =cage  bind:n  (got-peek /x/visible-channels/(identity:continuity room))
    (pure:n !<((set [@t @p @t]) q.cage))
  ;<  unloaded=(set [@t @p @t])  bind:m  (probe |)
  ;<  loaded=(set [@t @p @t])    bind:m  (probe &)
  ;<  ~  bind:m
    %+  ex-equal
      !>([(~(has in unloaded) [%chat ~nec %general]) (~(has in unloaded) [%chat ~nec %notes])])
    !>([& |])
  %+  ex-equal
    !>([(~(has in loaded) [%chat ~nec %general]) (~(has in loaded) [%chat ~nec %notes])])
  !>([& &])
::  Recent activity from another readable channel is omitted from owner DMs and
::  owner-spoken channel turns, and included for non-owner DMs and channel turns.
++  test-recent-activity-excluded-from-owner-turns-and-shown-to-non-owners
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  other-nest=nest:g  [%chat ~nec %notes]
  =/  other-dest=destination:t  [%channel [%chat ~nec %notes] ~]
  =/  owner-dm=destination:t  [%dm ~nec ~]
  =/  guest-dm=destination:t  [%dm ~bus ~]
  =/  grp=group:v11:g  *group:v11:g
  =.  privacy.admissions.grp  %private
  =.  admins.grp  (silt ~[%admin])
  =.  seats.grp
    %-  my
    :~  [~nec [(silt ~[%admin]) ~2026.9.1]]
        [~zod [(silt ~[%admin]) ~2026.9.1]]
        [~bus [~ ~2026.9.1]]
    ==
  =.  channels.grp
    %-  my
    :~  [[%chat ~nec %general] *channel:v11:g]
        [other-nest *channel:v11:g]
    ==
  =/  gr=groups:v11:g  (my ~[[[~nec %home] grp]])
  =/  make-chan
    =/  c=v-channel:v10:dv  *v-channel:v10:dv
    =.  load.net.c  &
    =.  group.perm.c  [~nec %home]
    c
  =/  chans=v-channels:v10:dv
    %-  my
    :~  [[%chat ~nec %general] make-chan]
        [[%chat ~nec %notes] make-chan]
    ==
  =/  fresh-post=post-row
    =/  p=post:v9:dv  *post:v9:dv
    =.  id.p  message-at
    =.  author.p  ~bus
    =.  sent.p  message-at
    =.  content.p  ~[[%inline ~['Fresh note from bus']]]
    [message-at %& p]
  =/  other-base
    /(scot %p ~zod)/channels/(scot %da now)/v4/chat/(scot %p ~nec)/notes
  =/  other-page
    (weld other-base /posts/newest/4/outline/channel-posts-4)
  =/  probe
    |=  $:  dest=destination:t  allowed=@p  queued=(unit @p)
            path-actor=@t  path-event=@t
        ==
    =/  n  (mare ,?)
    ^-  form:n
    =/  base-state  (with-lane (with-lane fixture ~nec other-dest) allowed dest)
    =/  ledger=state:hh  *state:hh
    =?  observations.ledger  ?=(^ queued)
      %-  my
      ~[[0v1 ['binding' 'ev-1' (scot %p u.queued) 'Hi' now %queued]]]
    =/  scries
      |=  =path
      ^-  (unit vase)
      ?:  ?=([%gd @ %groups @ %$ ~] path)  `!>(%groups)
      ?:  ?=([%cu @ %groups @ %mar %groups-3 %hoon ~] path)  `!>(&)
      ?:  ?=([%gx @ %groups @ %v3 %groups %noun ~] path)  `!>(gr)
      ?:  ?=([%gu @ %groups @ %groups @ @ ~] path)  `!>(&)
      ?:  ?=([%gx @ %channels @ %v5 %v-channels %noun ~] path)  `!>(chans)
      ?:  =(path [%gu other-base])  `!>(&)
      ?:  =(path [%gx other-page])
        `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ ~[fresh-post]) ~ ~ 0 0])
      ?:  ?=([%gx @ %channels @ %v4 %chat @ %general %posts %newest *] path)
        `!>(*paged-posts:v9:dv)
      ((gate-over ~ ledger) path)
    ;<  *  bind:n  (load-with base-state scries)
    =/  peek-path=path
      /x/context/(identity:continuity dest)/binding/[path-actor]/[path-event]
    ;<  =cage  bind:n  (got-peek peek-path)
    =/  got  !<((unit @t) q.cage)
    (pure:n &(?=(^ got) ?=(^ (find "Fresh note from bus" (trip u.got)))))
  ;<  in-owner-dm=?         bind:m  (probe owner-dm ~nec ~ '~nec' '0vdm')
  ;<  in-guest-dm=?         bind:m  (probe guest-dm ~bus ~ '~bus' '0vdm')
  ::  An actor that is not a ship leaves the queued message to decide.
  ;<  in-owner-chan=?       bind:m  (probe room ~nec `~nec 'unknown' 'ev-1')
  ;<  in-guest-chan=?       bind:m  (probe room ~bus `~bus 'unknown' 'ev-1')
  ::  A Lens retry: idle queues, the actor and the retry's event on the path.
  ;<  in-owner-retry=?      bind:m  (probe room ~nec ~ '~nec' 'lens-retry/0v2')
  ;<  in-guest-retry=?      bind:m  (probe room ~bus ~ '~bus' 'lens-retry/0v2')
  ::  Path actor wins over an owner message queued behind a guest turn whose
  ::  event waits nowhere here.
  ;<  in-guest-ahead=?      bind:m  (probe room ~bus `~nec '~bus' '0vgone')
  ::  With an event that waits nowhere, the path actor still decides.
  ;<  in-owner-gone=?       bind:m  (probe room ~nec ~ '~nec' '0vgone')
  %+  ex-equal
    !>  :*  in-owner-dm  in-guest-dm  in-owner-chan  in-guest-chan  in-owner-retry
            in-guest-retry  in-guest-ahead  in-owner-gone
        ==
  !>([| & | & | & & |])
::  Quoted posts. ~bus, a guest seated in ~nec/home, cites posts in
::  chat/~nec/lore, which ~nec/home lists beside the room.
::
++  lore  `nest:g`[%chat ~nec %lore]
++  cited-at  ~2026.10.1..00.00.03
++  cited-reply-at  ~2026.10.1..00.00.04
++  cited-words  'the cited words'
::  What the bot holds for a quote: .native the agents running and the
::  channels held, each with the group its permissions name, .groups its
::  copies of those groups, .posts and .replies the messages in held
::  channels, .blocked the owner's block list, .sealed the channels whose
::  message reads block the test, and .audience the groups as the
::  workspace and recent-activity sections read them.
::
+$  world
  $:  =native:channel-read
      groups=(map flag:g group:v9:g)
      posts=(list [nest:g post-row])
      replies=(list [nest:g @da reply-row])
      blocked=(set @p)
      sealed=(set nest:g)
      audience=groups:v11:g
  ==
::  A channel post by .who that says .text
::
++  said
  |=  [at=@da who=author:v9:dv text=@t]
  ^-  post-row
  =/  p=post:v9:dv  *post:v9:dv
  [at %& p(id at, author who, sent at, content ~[[%inline ~[text]]])]
::  A reply under .parent by .who that says .text
::
++  replied
  |=  [parent=@da at=@da who=author:v9:dv text=@t]
  ^-  reply-row
  =/  r=reply:v9:dv  *reply:v9:dv
  [at %& r(id at, parent-id parent, author who, sent at, content ~[[%inline ~[text]]])]
::  The text a message shows for a native reference into .chan at .where
::
++  cite-of
  |=  [chan=nest:g where=path]
  ^-  @t
  =/  full=path  (weld /1/chan/[p.chan]/(scot %p p.q.chan)/[q.q.chan] where)
  (rap 3 '[citation: ' (spat full) ']' ~)
++  digits  |=(at=@da `@ta`(crip (a-co:co at)))
++  holds
  |=  [text=@t needle=tape]
  ^-  ?
  ?=(^ (find needle (trip text)))
::  A group listing .chans and seating .ships
::
++  listing
  |=  [chans=(list nest:g) ships=(list @p)]
  ^-  group:v9:g
  =/  group  *group:v9:g
  =.  seats.group  (malt (turn ships |=(=ship [ship `seat:v9:g`[~ ~2026.9.9]])))
  group(channels (malt (turn chans |=(chan=nest:g [chan *channel:v9:g]))))
::  ~nec/home, listing the room and lore and seating ~nec and ~bus
::
++  home-group  (listing ~[nest lore] ~[~nec guest])
::  ~bus may read lore, which holds ~nec's post at .cited-at.
::
++  readable
  ^-  world
  :*  [& & (my ~[[nest [~nec %home]] [lore [~nec %home]]]) ~]
      (my ~[[[~nec %home] home-group]])
      ~[[lore (said cited-at ~nec cited-words)]]
      ~
      ~
      ~
      ~
  ==
::  .readable with lore's messages sealed: a read of one blocks the test.
::
++  sealed-lore
  |=  w=world
  ^-  world
  w(sealed (~(put in sealed.w) lore))
::  A group's read gate as %groups answers it from the group: never for a
::  banned ship, always for an admin, for anyone seated in a channel
::  without reader roles, and otherwise for a seat holding a reader role.
::
++  group-gate
  |=  =group:v9:g
  |=  [who=@p chan=nest:g]
  ^-  ?
  =/  channel  (~(get by channels.group) chan)
  ?~  channel  |
  ?:  (~(has in ships.banned.admissions.group) who)  |
  =/  seat  (~(get by seats.group) who)
  ?:  &(?=(^ seat) !=(~ (~(int in roles.u.seat) admins.group)))  &
  =/  open  =(~ readers.u.channel)
  ?:  &(open |(?=(%public privacy.admissions.group) ?=(^ seat)))  &
  ?~  seat  |
  !=(~ (~(int in readers.u.channel) roles.u.seat))
::  .w's native state, the head's ledger .ledger, and otherwise +gate-over
::
++  world-scries
  |=  [w=world ledger=state:hh]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %channels @ %v5 %v-channels %noun ~] path)
    ?.  channels.native.w  ~
    =;  =v-channels:v10:dv  `!>(v-channels)
    %-  malt
    %+  murn  ~(tap by held.native.w)
    |=  [chan=nest:g =flag:g]
    ?.  ?=(?(%chat %diary %heap) p.chan)  ~
    =/  held=v-channel:v10:dv  *v-channel:v10:dv
    =.  load.net.held  !(~(has in waiting.native.w) chan)
    `[[p.chan p.q.chan q.q.chan] held(group.perm flag)]
  =/  native  (answer:channel-read native.w path)
  ?^  native  u.native
  ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)
    ?.  groups.native.w  ~
    `!>(groups.w)
  ?:  ?=([%gx @ %groups @ %v2 %groups @ @ %channels %can-read %noun ~] path)
    ?.  groups.native.w  ~
    =/  =flag:g  [(slav %p i.t.t.t.t.t.t.path) i.t.t.t.t.t.t.t.path]
    =/  group  (~(get by groups.w) flag)
    ?~  group  ~
    `!>((group-gate u.group))
  ?:  ?=([%gx @ %groups @ %v3 %groups %noun ~] path)  `!>(audience.w)
  ?:  ?=([%gu @ %groups @ %groups @ @ ~] path)  `!>(?=(^ audience.w))
  ?:  ?=([%gx @ %chat @ %blocked %ships ~] path)  `!>(blocked.w)
  ?:  ?=([%gx @ %channels @ ?(%v4 %v5) @ @ @ *] path)  (message-read w path)
  ((gate-over ~ ledger) path)
::  A held channel's newest posts, or one message page. A read in a sealed
::  channel, or any other read, blocks.
::
++  message-read
  |=  [w=world =path]
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  =/  chan=nest:g  [(snag 5 parts) (slav %p (snag 6 parts)) (snag 7 parts)]
  ?:  (~(has in sealed.w) chan)  ~
  =/  rest=(list @ta)  (slag 8 parts)
  =/  rows=(list post-row)
    (murn posts.w |=([in=nest:g row=post-row] ?.(=(in chan) ~ `row)))
  ::  A thread reads its parent and replies at %v5, everything else at %v4.
  ?:  =(%v5 (snag 4 parts))
    ?:  ?=([%posts %older @ %'1' %outline %channel-posts-5 ~] rest)
      =/  at=@da  (dec (slav %ud i.t.t.rest))
      =.  rows  (skim rows |=(row=post-row =(-.row at)))
      `!>(`paged-posts:v10:dv`[(gas:on-posts:v10:dv ~ (turn rows newer-post)) ~ ~ 0 0])
    ?.  ?=([%posts %post %id @ %replies %newest @ %channel-replies-5 ~] rest)  ~
    =/  parent=@da  (slav %ud i.t.t.t.rest)
    =/  under=(list reply-row)
      %+  murn  replies.w
      |=  [in=nest:g top=@da row=reply-row]
      ?.(&(=(in chan) =(top parent)) ~ `row)
    `!>(`replies:v10:dv`(gas:on-replies:v10:dv ~ (turn under newer-reply)))
  ?:  ?=([%posts %newest @ %outline %channel-posts-4 ~] rest)
    `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ rows) ~ ~ 0 0])
  ?:  ?=([%posts %older @ %'1' %outline %channel-posts-4 ~] rest)
    =/  at=@da  (dec (slav %ud i.t.t.rest))
    =.  rows  (skim rows |=(row=post-row =(-.row at)))
    `!>(`paged-posts:v9:dv`[(gas:on-posts:v9:dv ~ rows) ~ ~ 0 0])
  ?.  ?=([%posts %post %id @ %replies *] rest)  ~
  =/  parent=@da  (slav %ud i.t.t.t.rest)
  =/  under=(list reply-row)
    %+  murn  replies.w
    |=  [in=nest:g top=@da row=reply-row]
    ?.(&(=(in chan) =(top parent)) ~ `row)
  =/  window  t.t.t.t.t.rest
  ?:  ?=([%newest @ %channel-replies-4 ~] window)
    `!>(`replies:v9:dv`(gas:on-replies:v9:dv ~ under))
  ?:  ?=([%older @ %'1' %channel-replies-4 ~] window)
    =/  at=@da  (dec (slav %ud i.t.window))
    =.  under  (skim under |=(row=reply-row =(-.row at)))
    `!>(`replies:v9:dv`(gas:on-replies:v9:dv ~ under))
  ~
::  The reference read on .peek while .waiting messages wait here as jobs
::  and the head's ledger is .ledger
::
++  quoted-peek
  |=  $:  w=world
          to=destination:t
          waiting=(list [actor=@p event=@t text=@t])
          ledger=state:hh
          peek=path
      ==
  (quoted-peek-from (with-lane fixture ~nec to) w to waiting ledger peek)
::  +quoted-peek, from the adapter state .s
::
++  quoted-peek-from
  |=  $:  s=state-14:t
          w=world
          to=destination:t
          waiting=(list [actor=@p event=@t text=@t])
          ledger=state:hh
          peek=path
      ==
  =/  m  (mare ,(unit @t))
  ^-  form:m
  =/  sid  (identity:continuity to)
  =.  jobs.s
    %-  malt
    %+  turn  waiting
    |=  [actor=@p event=@t text=@t]
    [(sham event) [[actor event to text] sid %observe '']]
  ;<  *  bind:m  (load-with s (world-scries w ledger))
  ;<  =cage  bind:m  (got-peek peek)
  (pure:m !<((unit @t) q.cage))
::  The reference read for .actor's message .text at .to, waiting here as a
::  job, with the event passed on the read
::
++  quoted-reference
  |=  [w=world to=destination:t actor=@p text=@t]
  =/  sid  (identity:continuity to)
  %:  quoted-peek  w  to  ~[[actor '0vquoted' text]]  *state:hh
    (peek-at sid actor '0vquoted')
  ==
::  Whether .reference quotes ~nec's post in lore
::
++  quotes-lore
  |=  reference=(unit @t)
  ^-  ?
  ?~  reference  |
  ?&  (holds u.reference "Posts the current speaker quoted.")
      (holds u.reference "\"author\":\"~nec\"")
      (holds u.reference "\"channel\":\"chat/~nec/lore\"")
      (holds u.reference "\"text\":\"the cited words\"")
  ==
::  Whether .reference has a quote section at all
::
++  quotes-any
  |=  reference=(unit @t)
  ^-  ?
  ?~  reference  |
  (holds u.reference "Posts the current speaker quoted.")
++  lore-post  (cite-of lore /msg/(digits cited-at))
::  The four-segment read of .sid's reference for .who's event .event
::
++  peek-at
  |=  [sid=@t who=@p event=@t]
  ^-  path
  /x/context/[sid]/binding/(scot %p who)/[event]
++  test-a-guest-is-shown-a-post-it-cited-in-a-channel-it-can-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  text  (rap 3 'look: ' lore-post ~)
  ;<  got=(unit @t)  bind:m  (quoted-reference readable room guest text)
  (ex-equal !>((quotes-lore got)) !>(&))
::  Each case seals lore, so a read of the cited post blocks the test.
::
++  test-a-guest-that-cannot-read-the-cited-channel-is-shown-no-quote-and-the-post-is-not-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  (sealed-lore readable)
  =/  text  (rap 3 'look: ' lore-post ~)
  =/  case
    |=  =group:v9:g
    (quoted-reference w(groups (my ~[[[~nec %home] group]])) room guest text)
  ;<  unseated=(unit @t)  bind:m  (case (listing ~[nest lore] ~[~nec]))
  ;<  pending=(unit @t)  bind:m
    =/  group  home-group
    (case group(seats (~(put by seats.group) guest [~ `@da`0])))
  ;<  banned=(unit @t)  bind:m
    =/  group  home-group
    (case group(ships.banned.admissions (silt ~[guest])))
  ;<  roleless=(unit @t)  bind:m
    =/  group  home-group
    =/  chan  (~(got by channels.group) lore)
    (case group(channels (~(put by channels.group) lore chan(readers (silt ~[%crew])))))
  %+  ex-equal
    !>((turn ~[unseated pending banned roleless] quotes-any))
  !>(~[| | | |])
::  A reader role the guest holds lets the cited channel's post be quoted.
::
++  test-a-reader-role-the-guest-holds-shows-the-quote
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  group  home-group
  =/  chan  (~(got by channels.group) lore)
  =.  channels.group  (~(put by channels.group) lore chan(readers (silt ~[%crew])))
  =.  seats.group  (~(put by seats.group) guest [(silt ~[%crew]) ~2026.9.9])
  =/  w  readable
  ;<  got=(unit @t)  bind:m
    (quoted-reference w(groups (my ~[[[~nec %home] group]])) room guest lore-post)
  (ex-equal !>((quotes-lore got)) !>(&))
::  Lore names ~nec/club in its permissions. ~nec/home lists lore and
::  seats ~bus; ~nec/club does not seat ~bus.
::
++  test-a-guest-the-cited-channels-own-group-refuses-is-shown-no-quote-whatever-another-group-says
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  (sealed-lore readable)
  =.  held.native.w  (~(put by held.native.w) lore [~nec %club])
  =.  groups.w  (~(put by groups.w) [~nec %club] (listing ~[lore] ~[~nec]))
  ;<  got=(unit @t)  bind:m  (quoted-reference w room guest lore-post)
  (ex-equal !>((quotes-any got)) !>(|))
::  The owner is checked as anyone is, in its own DM too. ~dev/den, which
::  ~dev hosts, lists den and seats ~bus but not the owner; den's messages
::  are sealed.
::
++  test-the-owner-is-quoted-only-from-a-channel-it-can-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  seated=(unit @t)  bind:m  (quoted-reference readable owner-dm ~nec lore-post)
  =/  den  `nest:g`[%chat ~dev %den]
  =/  w  readable
  =.  held.native.w  (~(put by held.native.w) den [~dev %den])
  =.  groups.w  (~(put by groups.w) [~dev %den] (listing ~[den] ~[~dev guest]))
  =.  posts.w  (snoc posts.w [den (said cited-at ~dev 'the den words')])
  =.  sealed.w  (~(put in sealed.w) den)
  =/  den-post  (cite-of den /msg/(digits cited-at))
  ;<  unseated=(unit @t)  bind:m  (quoted-reference w owner-dm ~nec den-post)
  ;<  in-room=(unit @t)  bind:m  (quoted-reference w room ~nec den-post)
  %+  ex-equal
    !>([(quotes-lore seated) (quotes-any unseated) (quotes-any in-room)])
  !>([& | |])
::  ~bus cites lore's post, then a post in vault, a channel of ~nec/vault,
::  which does not seat ~bus; vault's messages are sealed.
::
++  test-a-message-citing-a-readable-and-a-sealed-post-is-shown-only-the-readable-one
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  vault  `nest:g`[%chat ~nec %vault]
  =/  w  readable
  =.  held.native.w  (~(put by held.native.w) vault [~nec %vault])
  =.  groups.w  (~(put by groups.w) [~nec %vault] (listing ~[vault] ~[~nec]))
  =.  posts.w  (snoc posts.w [vault (said cited-at ~nec 'the vault words')])
  =.  sealed.w  (~(put in sealed.w) vault)
  =/  text  (rap 3 lore-post ' and ' (cite-of vault /msg/(digits cited-at)) ~)
  ;<  got=(unit @t)  bind:m  (quoted-reference w room guest text)
  ?>  ?=(^ got)
  %+  ex-equal
    !>  :*  (quotes-lore got)
            (lent (fand "\"citation\":" (trip u.got)))
            (holds u.got "vault words")
        ==
  !>([& 1 |])
++  test-a-reply-is-quoted-only-under-its-own-parent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  readable
  =.  replies.w  ~[[lore cited-at (replied cited-at cited-reply-at ~nec 'the reply words')]]
  =.  posts.w  (snoc posts.w [lore (said parent-at ~nec 'another post')])
  =/  own  (cite-of lore /msg/(digits cited-at)/(digits cited-reply-at))
  =/  wrong  (cite-of lore /msg/(digits parent-at)/(digits cited-reply-at))
  ;<  under=(unit @t)  bind:m  (quoted-reference w room guest own)
  ;<  elsewhere=(unit @t)  bind:m  (quoted-reference w room guest wrong)
  ?>  ?=(^ under)
  %+  ex-equal
    !>([(holds u.under "\"text\":\"the reply words\"") (quotes-any elsewhere)])
  !>([& |])
::  A citation typed into a sentence, with ids grouped by dots as @ud
::  prints them, reads as the app's own does.
::
++  test-a-citation-typed-in-a-sentence-with-dotted-ids-is-quoted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  typed  (cite-of lore /msg/(scot %ud cited-at))
  =/  text  (rap 3 'see ' typed ' and tell me' ~)
  ;<  got=(unit @t)  bind:m  (quoted-reference readable room guest text)
  (ex-equal !>((quotes-lore got)) !>(&))
::  A citation whose kind names another channel than the one held stays
::  text. An opener with no path and close after it is passed over, so the
::  citation after it is quoted, and an opener left open at the end is not
::  read.
::
++  test-a-mismatched-kind-is-not-quoted-and-a-stray-opener-is-passed-over
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  mismatched  (cite-of [%diary ~nec %lore] /note/(digits cited-at))
  =/  stray  (rap 3 '[citation: ' lore-post '] [citation: /1/chan' ~)
  ;<  kind=(unit @t)  bind:m  (quoted-reference readable room guest mismatched)
  ;<  after=(unit @t)  bind:m  (quoted-reference readable room guest stray)
  ?>  ?=(^ after)
  %+  ex-equal
    !>([(quotes-any kind) (quotes-lore after) (lent (fand "\"citation\":" (trip u.after)))])
  !>([| & 1])
++  test-a-post-by-a-blocked-author-is-not-quoted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  readable
  ;<  got=(unit @t)  bind:m  (quoted-reference w(blocked (silt ~[~nec])) room guest lore-post)
  (ex-equal !>((quotes-any got)) !>(|))
::  Each case still gives the reference, with no quote.
::
++  test-a-quote-that-cannot-be-made-leaves-the-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  readable
  =/  case
    |=  w=world
    =/  n  (mare ,?)
    ^-  form:n
    ;<  got=(unit @t)  bind:n  (quoted-reference w owner-dm ~nec lore-post)
    (pure:n &(?=(^ got) !(quotes-any got)))
  ;<  no-groups=?  bind:m  (case (sealed-lore w(groups.native |)))
  ;<  no-channels=?  bind:m  (case (sealed-lore w(channels.native |)))
  ;<  unheld=?  bind:m  (case (sealed-lore w(held.native (my ~[[nest [~nec %home]]]))))
  ;<  unloaded=?  bind:m  (case (sealed-lore w(waiting.native (silt ~[lore]))))
  ;<  deleted=?  bind:m  (case w(posts ~[[lore (tombstone cited-at)]]))
  ;<  orphaned=?  bind:m
    =/  reply  (cite-of lore /msg/(digits cited-at)/(digits cited-reply-at))
    =/  gone
      %=  w
        posts  ~[[lore (tombstone cited-at)]]
        replies  ~[[lore cited-at (replied cited-at cited-reply-at ~nec 'orphan')]]
      ==
    =/  n  (mare ,?)
    ^-  form:n
    ;<  got=(unit @t)  bind:n  (quoted-reference gone owner-dm ~nec reply)
    (pure:n &(?=(^ got) !(quotes-any got)))
  %+  ex-equal
    !>(~[no-groups no-channels unheld unloaded deleted orphaned])
  !>(~[& & & & & &])
::  Only the event named is read: one gone from here and from the head, and
::  a Lens retry of a message, are given the reference without quotes.
::
++  test-an-event-not-waiting-or-a-lens-retry-gets-no-quote
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sid  (identity:continuity room)
  =/  w  readable
  =.  posts.w  (snoc posts.w [`nest:g`nest (said parent-at ~nec 'the room post')])
  ;<  gone=(unit @t)  bind:m
    %:  quoted-peek  w  room  ~[[guest '0vother' lore-post]]  *state:hh
      (peek-at sid ~bus '0vquoted')
    ==
  =/  ledger  *state:hh
  =.  observations.ledger
    (my ~[[0v1 ['binding' 'lens-retry/0v9' '~bus' lore-post now %queued]]])
  ;<  lens=(unit @t)  bind:m
    %:  quoted-peek  w  room  ~  ledger
      (peek-at sid ~bus 'lens-retry/0v9')
    ==
  %+  ex-equal
    !>([&(?=(^ gone) !(quotes-any gone)) &(?=(^ lens) !(quotes-any lens))])
  !>([& &])
::  A message the head has queued or is running is found in its ledger.
::
++  test-a-message-the-head-holds-is-quoted-from-its-ledger
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sid  (identity:continuity room)
  =/  held
    |=  =phase:hh
    =/  ledger  *state:hh
    =.  observations.ledger
      (my ~[[0v1 ['binding' '0vheld' '~bus' lore-post now phase]]])
    (quoted-peek readable room ~ ledger (peek-at sid ~bus '0vheld'))
  ;<  queued=(unit @t)  bind:m  (held %queued)
  ;<  running=(unit @t)  bind:m  (held %running)
  (ex-equal !>([(quotes-lore queued) (quotes-lore running)]) !>([& &]))
::  ~bus and ~nec wait in the room, each citing another post.
::
++  test-two-queued-speakers-each-get-their-own-quotes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sid  (identity:continuity room)
  =/  later  ~2026.10.1..00.00.06
  =/  w  readable
  =.  posts.w  (snoc posts.w [lore (said later ~nec 'the later words')])
  =/  waiting
    :~  [guest '0vbus' lore-post]
        [~nec '0vnec' (cite-of lore /msg/(digits later))]
    ==
  ;<  bus=(unit @t)  bind:m
    (quoted-peek w room waiting *state:hh (peek-at sid ~bus '0vbus'))
  ;<  nec=(unit @t)  bind:m
    (quoted-peek w room waiting *state:hh (peek-at sid ~nec '0vnec'))
  ?>  &(?=(^ bus) ?=(^ nec))
  %+  ex-equal
    !>  :*  (holds u.bus "the cited words")  (holds u.bus "the later words")
            (holds u.nec "the cited words")  (holds u.nec "the later words")
        ==
  !>([& | | &])
::  A message heard without a mention and a reaction are not read for
::  citations.
::
++  test-unaddressed-messages-and-reactions-get-no-quote
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sid  (identity:continuity room)
  =/  unaddressed  (cat 3 unaddressed-prefix:hd '0vquiet')
  =/  reaction  (cat 3 reaction-prefix:hd '0vreact')
  =/  waiting
    :~  [guest unaddressed lore-post]
        [guest reaction lore-post]
        [guest '0vquoted' lore-post]
    ==
  =/  read
    |=  peek=path
    (quoted-peek readable room waiting *state:hh peek)
  ;<  quiet=(unit @t)  bind:m  (read (peek-at sid ~bus unaddressed))
  ;<  react=(unit @t)  bind:m  (read (peek-at sid ~bus reaction))
  ;<  addressed=(unit @t)  bind:m  (read (peek-at sid ~bus '0vquoted'))
  %+  ex-equal
    !>((turn ~[quiet react addressed] quotes-any))
  !>(~[| | &])
::  A DM's citation is quoted for its partner in a guest's DM, the owner's
::  DM and the owner's DM thread.
::
++  test-a-dm-citation-is-quoted-in-each-dm-branch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  owner-thread=destination:t  [%dm ~nec `[~nec parent-at]]
  ;<  guest-got=(unit @t)  bind:m  (quoted-reference readable guest-dm guest lore-post)
  ;<  owner-got=(unit @t)  bind:m  (quoted-reference readable owner-dm ~nec lore-post)
  ;<  thread-got=(unit @t)  bind:m
    (quoted-reference readable owner-thread ~nec lore-post)
  ?>  ?=(^ owner-got)
  ;<  ~  bind:m
    (ex-equal !>((turn ~[guest-got owner-got thread-got] quotes-lore)) !>(~[& & &]))
  ::  The owner's DM keeps its workspace rule ahead of the quotes.
  %+  ex-equal
    !>((find (trip rule:workspace-plan) (trip u.owner-got)))
  !>(`0)
::  A notebook note and a gallery item are quoted; a native Notes note and
::  a group stay citations.
::
++  test-notebook-and-gallery-posts-are-quoted-and-notes-and-groups-are-not
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  log  `nest:g`[%diary ~nec %log]
  =/  pics  `nest:g`[%heap ~nec %pics]
  =/  w  readable
  =.  held.native.w  (~(gas by held.native.w) ~[[log [~nec %home]] [pics [~nec %home]]])
  =.  groups.w  (my ~[[[~nec %home] (listing ~[nest lore log pics] ~[~nec guest])]])
  =.  posts.w
    :~  [log (said cited-at ~nec 'the note words')]
        [pics (said cited-at ~nec 'the item words')]
    ==
  ;<  note=(unit @t)  bind:m
    (quoted-reference w room guest (cite-of log /note/(digits cited-at)))
  ;<  item=(unit @t)  bind:m
    (quoted-reference w room guest (cite-of pics /curio/(digits cited-at)))
  ;<  notes=(unit @t)  bind:m
    (quoted-reference w room guest '[citation: /1/chan/notes/~nec/book/note/1]')
  ;<  group=(unit @t)  bind:m
    (quoted-reference w room guest '[citation: /1/group/~nec/home]')
  ?>  &(?=(^ note) ?=(^ item))
  %+  ex-equal
    !>  :*  (holds u.note "\"text\":\"the note words\"")
            (holds u.item "\"text\":\"the item words\"")
            (quotes-any notes)
            (quotes-any group)
        ==
  !>([& & | |])
::  Eleven posts cited: the first ten are quoted.
::
++  test-the-first-ten-citations-are-quoted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  at  |=(n=@ud (add cited-at (mul n ~s1)))
  =/  words  |=(n=@ud (cat 3 'words-' (scot %ud n)))
  =/  w  readable
  =.  posts.w
    %+  turn  (gulf 0 10)
    |=(n=@ud [lore (said (at n) ~nec (words n))])
  =/  text
    %-  of-wain:format
    (turn (gulf 0 10) |=(n=@ud (cite-of lore /msg/(digits (at n)))))
  ;<  got=(unit @t)  bind:m  (quoted-reference w room guest text)
  ?>  ?=(^ got)
  %+  ex-equal
    !>((turn (gulf 0 10) |=(n=@ud (holds u.got (trip (rap 3 '"text":"' (words n) '"' ~))))))
  !>((snoc (reap 10 &) |))
::  In a top-level conversation the quotes come first; in a thread, after
::  the thread's base.
::
++  test-quotes-lead-a-channel-reference-and-follow-a-threads-base
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  readable
  =.  posts.w  (snoc posts.w [`nest:g`nest (said parent-at ~nec 'the room post')])
  =.  replies.w  ~[[nest parent-at (replied parent-at message-at guest 'a room reply')]]
  ;<  top=(unit @t)  bind:m  (quoted-reference w room guest lore-post)
  ;<  reply=(unit @t)  bind:m  (quoted-reference w thread guest lore-post)
  ?>  &(?=(^ top) ?=(^ reply))
  =/  at
    |=  [text=@t needle=tape]
    (need (find needle (trip text)))
  %+  ex-equal
    !>  :-  (lth (at u.top "Posts the current speaker quoted.") (at u.top "Recent public channel activity"))
        (lth (at u.reply "Public thread reference.") (at u.reply "Posts the current speaker quoted."))
  !>([& &])
::  The room's twenty posts fill their budget, six other channels give
::  recent activity, the workspace has rules, and ~bus cites three long
::  posts. The quotes are kept, the result is within the head's limit, and
::  recent activity, which no longer fits, is left out whole.
::
++  test-a-full-reference-keeps-its-quotes-and-leaves-a-later-section-out-whole
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  others=(list [%chat @p @tas])
    %+  turn  (gulf 1 6)
    |=(n=@ud [%chat ~nec `@tas`(crip "other-{(a-co:co n)}")])
  =/  chans=(list nest:g)  (weld `(list nest:g)`~[nest lore] `(list nest:g)`others)
  =/  at  |=(n=@ud (sub now (mul ~m1 n)))
  =/  long  |=([c=@t n=@ud] (crip (reap n c)))
  =/  grp=group:v11:g  *group:v11:g
  =.  privacy.admissions.grp  %private
  =.  admins.grp  (silt ~[%admin])
  =.  seats.grp
    %-  my
    :~  [~nec [(silt ~[%admin]) ~2026.9.1]]
        [~zod [(silt ~[%admin]) ~2026.9.1]]
        [guest [~ ~2026.9.1]]
    ==
  =.  channels.grp  (malt (turn chans |=(c=nest:g [c *channel:v11:g])))
  =/  w=world
    :*  [& & (malt (turn chans |=(c=nest:g [c [~nec %home]]))) ~]
        (my ~[[[~nec %home] (listing chans ~[~nec guest])]])
        =/  rows
          |=  [c=nest:g count=@ud char=@t size=@ud]
          ^-  (list [nest:g post-row])
          (turn (gulf 1 count) |=(n=@ud [c (said (at n) ~nec (long char size))]))
        %-  zing
        ;:  weld
          ~[(rows nest 20 'r' 800) (rows lore 3 'q' 1.000)]
          (turn others |=(c=nest:g (rows c 4 'o' 200)))
        ==
        ~
        ~
        ~
        (my ~[[[~nec %home] grp]])
    ==
  =/  sid  (identity:continuity room)
  =/  s  (with-lane fixture ~nec room)
  =.  s  (roll others |=([c=[%chat @p @tas] s=_s] (with-lane s ~nec [%channel c ~])))
  =.  lanes.s  (~(jab by lanes.s) sid |=(=lane:t lane(tools ~[%tlon])))
  =/  citing
    %-  of-wain:format
    (turn (gulf 1 3) |=(n=@ud (cite-of lore /msg/(digits (at n)))))
  =/  read
    |=  text=@t
    %:  quoted-peek-from  s  w  room  ~[[guest '0vquoted' text]]  *state:hh
      (peek-at sid guest '0vquoted')
    ==
  ;<  with=(unit @t)  bind:m  (read citing)
  ;<  without=(unit @t)  bind:m  (read 'no citations here')
  ?>  &(?=(^ with) ?=(^ without))
  =/  recent  "[Recent activity in other Tlon conversations"
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (lte (met 3 u.with) 12.288)
              (lent (fand "\"citation\":" (trip u.with)))
              (holds u.with "Recent public channel activity")
              (holds u.with recent)
          ==
    !>([& 3 & |])
  (ex-equal !>((holds u.without recent)) !>(&))
--
