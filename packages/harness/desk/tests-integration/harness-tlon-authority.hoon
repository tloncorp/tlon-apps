::  Full adapter, synthetic scries only; no emitted cards are executed.
::  -test /=harness=/tests-integration/harness-tlon-authority
/-  t=harness-tlon, c=harness-cron, ad=harness-adapter, h=harness, g=groups-ver,
    a=activity-ver, hh=harness-hand, ac=acp, dv=channels-ver
/+  *test-agent
/=  adapter  /app/harness-tlon
/=  channel-read  /tests-integration/harness-tlon-channel-read
|%
++  fixture
  ^-  state-13:t
  =/  s=state-13:t  *state-13:t
  =.  owner-initialized.s  1
  =.  policy.s  [& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~]
  =.  lanes.s  (my ~[['source' [[%dm ~nec ~] 1 ~[%web]]]])
  s(routes (my ~[['source' ['binding' %ready]]]))
++  job
  ^-  schedule:c
  =/  j=schedule:c  *schedule:c
  j(sid 'source', run-sid 'run', binding 'binding', kind %prompt, actor '~nec')
::  Gall holds an acknowledged head subscription. Loading leaves and
::  re-watches it; the fixture keeps it acknowledged, as Gall would once the
::  head answers, so authority reads see a live head.
::
++  head-connected
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [/head ~zod %harness] [& /hand-events]))
::  Each read starts from a fresh bowl and a fresh load of .saved.
::
++  read
  |=  [saved=state-13:t sid=@t job=(unit schedule:c) allowed=? admin=?]
  (read-as saved sid job allowed admin ~)
::  With .speaker, ask for that speaker's authority rather than the lane's.
::
++  read-as
  |=  [saved=state-13:t sid=@t job=(unit schedule:c) allowed=? admin=? speaker=(unit @p)]
  %^  peek-with  saved  job
  :-  allowed
  ?:  admin  /x/admin/[sid]
  ?~  speaker  /x/authority/[sid]
  /x/authority/[sid]/(scot %p u.speaker)
::  Whether .who may change .sid's settings.
::
++  read-settings
  |=  [saved=state-13:t sid=@t job=(unit schedule:c) allowed=? who=@p]
  (peek-with saved job allowed /x/settings/[sid]/(scot %p who))
++  peek-with
  |=  [saved=state-13:t job=(unit schedule:c) allowed=? peek=path]
  (peek-through saved peek (fixture-scries job allowed))
::  The scries a fixture load answers, with .job the cron session and
::  .allowed the cron authority.
::
++  fixture-scries
  |=  [job=(unit schedule:c) allowed=?]
  |=  =path
  ^-  (unit vase)
  =/  native  (answer:channel-read room-held path)
  ?^  native  u.native
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
  ::  ~bus has joined the group of chat/~lux/test and may read it; ~dev
  ::  may not.
  ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([who=@p *] !=(~dev who)))
  ?:  (lien path |=(part=@ta =(%groups part)))  `!>((my ~[[[~lux %test] room-group]]))
  ?:  (lien path |=(part=@ta =(%cron-session part)))  `!>(job)
  ?:  (lien path |=(part=@ta =(%cron-authority part)))  `!>(allowed)
  ?:  =(%$ (rear path))  `!>(&)
  ::  Native Chat is installed and has no pending invitations.
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
  ~
::  Peek .peek at a fresh load of .saved, with .scries answering.
::
++  peek-through
  |=  [saved=state-13:t peek=path scries=$-(path (unit vase))]
  =/  m  (mare ,vase)
  ^-  form:m
  ;<  ~  bind:m  (load-through saved scries)
  ;<  =cage  bind:m  (got-peek peek)
  (pure:m q.cage)
++  load-through
  |=  [saved=state-13:t scries=$-(path (unit vase))]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now ~2026.9.10))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (do-load adapter `!>(saved))
  head-connected
::  The bot holds chat/~lux/test, which names ~lux/test in its permissions.
::
++  room-held  (holding:channel-read [%chat ~lux %test] [~lux %test])
::  Compare nouns only, as before: the peeked vase carries the agent's type.
::
++  equal
  |=  [expected=vase actual=(form-raw vase)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  =vase  bind:m  actual
  (ex-equal !>(q.vase) !>(q.expected))
++  test-owner-is-unlimited-but-reminders-and-schedules-are-bounded
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  j  job
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[& ~]) (read s 'source' ~ & |))
  ;<  ~  bind:m
    (equal !>(`hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]) (read s 'run' `j & |))
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[& `~]) (read s 'run' `j(kind %reminder) & |))
  ;<  ~  bind:m  (equal !>(&) (read s 'source' ~ & &))
  (equal !>(|) (read s 'run' `j & &))
++  test-revocation-and-source-binding-changes-are-fresh-on-each-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  j  job
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[| ~]) (read s 'run' `j | |))
  ;<  ~  bind:m
    (equal !>(`hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]) (read s 'run' `j & |))
  ;<  ~  bind:m
    (equal !>(`hand-authority:ad`[| ~]) (read s 'run' `j(binding 'replaced') & |))
  ;<  ~  bind:m
    (equal !>(`hand-authority:ad`[| ~]) (read s(enabled.policy |) 'run' `j & |))
  %+  equal
    !>(`hand-authority:ad`[| ~])
  (read s(routes (my ~[['source' ['binding' %config]]])) 'run' `j & |)
++  test-trusted-lanes-keep-tool-ceilings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =.  policy.s  [& ~ (my ~[[~nec ~[%web]]]) %mentions ~ ~ ~ ~ & ~ ~]
  =/  ceiling  `hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]
  ;<  ~  bind:m  (equal !>(ceiling) (read-as s 'source' ~ & | `~nec))
  ;<  ~  bind:m  (equal !>(ceiling) (read s 'source' ~ & |))
  ;<  ~  bind:m  (equal !>(|) (read s 'source' ~ & &))
  (equal !>(`hand-authority:ad`[| ~]) (read-as s(trusted.policy ~) 'source' ~ & | `~nec))
::  Scheduling follows the ceiling: the owner's conversations have none, and
::  no other actor's ceiling carries %cron, whatever its policy grants.
::
++  room-group
  ^-  group:v9:g
  =/  group  *group:v9:g
  =.  seats.group  (my ~[[~bus `seat:v9:g`[~ ~2026.9.9]]])
  group(channels (my ~[[[%chat ~lux %test] *channel:v9:g]]))
++  with-lanes
  |=  [s=state-13:t actor=@p tools=(list tool-grant:h)]
  ^-  state-13:t
  =/  lanes=(list [@t lane:t])
    :~  ['dm' [[%dm actor ~] 1 tools]]
        ['room' [[%channel [%chat ~lux %test] ~] 1 tools]]
        ['thread' [[%channel [%chat ~lux %test] `~2026.9.9] 1 tools]]
    ==
  %=  s
    lanes   (~(gas by lanes.s) lanes)
    routes  (~(gas by routes.s) (turn lanes |=([sid=@t *] [sid ['binding' %ready]])))
  ==
::  Each lane is read as its own actor, the speaker a turn would carry.
::
++  ex-ceilings
  |=  [s=state-13:t actor=@p ceiling=(unit (list tool-grant:h))]
  =/  m  (mare ,~)
  ^-  form:m
  =/  expected  `hand-authority:ad`[& ceiling]
  ;<  ~  bind:m  (equal !>(expected) (read-as s 'dm' ~ & | `actor))
  ;<  ~  bind:m  (equal !>(expected) (read-as s 'room' ~ & | `actor))
  (equal !>(expected) (read-as s 'thread' ~ & | `actor))
++  test-owner-conversations-have-no-ceiling
  %-  eval-mare
  (ex-ceilings (with-lanes fixture ~nec ~[%web]) ~nec ~)
++  test-trusted-ship-ceiling-never-carries-cron-whatever-its-grants
  %-  eval-mare
  =/  grants  `(list tool-grant:h)`~[%cron %admin %tlon]
  =/  s  (with-lanes fixture ~bus grants)
  =.  trusted.policy.s  (my ~[[~bus grants]])
  (ex-ceilings s ~bus `~[%admin %tlon-read %tlon-write])
::  %tlon and the MCP server named owner are the owner's alone. Saved grants
::  that list them, as state saved before this rule did, leave every other
::  grant in place, another MCP server's among them.
::
++  test-trusted-ship-ceiling-never-carries-tlon-or-the-owner-mcp-server-whatever-its-grants
  %-  eval-mare
  =/  grants  `(list tool-grant:h)`~[%tlon %web %workspace [%mcp 'owner'] [%mcp 'other']]
  =/  s  (with-lanes fixture ~bus grants)
  =.  trusted.policy.s  (my ~[[~bus grants]])
  (ex-ceilings s ~bus `~[%web %workspace [%mcp 'other'] %tlon-read %tlon-write])
++  test-replaced-owner-loses-tlon-on-the-next-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  grants  `(list tool-grant:h)`~[%tlon %web]
  =/  s  (with-lanes fixture ~bus grants)
  ;<  ~  bind:m  (ex-ceilings s(owner.policy `~bus) ~bus ~)
  (ex-ceilings s(trusted.policy (my ~[[~bus grants]])) ~bus `~[%web %tlon-read %tlon-write])
++  test-owner-scheduled-run-keeps-tlon
  %-  eval-mare
  =/  s  fixture
  =.  lanes.s  (my ~[['source' [[%dm ~nec ~] 1 ~[%web %tlon]]]])
  %+  equal
    !>(`hand-authority:ad`[& `~[%web %tlon %tlon-read %tlon-write]])
  (read s 'run' `job & |)
++  test-allowed-ship-ceiling-never-carries-cron
  %-  eval-mare
  =/  s  (with-lanes fixture ~bus ~[%web])
  =.  allowed.policy.s  (silt ~[~bus])
  (ex-ceilings s ~bus `~[%web %tlon-read %tlon-write])
++  test-channel-open-to-everyone-gives-a-ceiling-without-cron
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (with-lanes fixture ~bus ~[%web])
  =.  channels.policy.s  (my ~[[[%chat ~lux %test] [%mentions &]]])
  =/  expected  `hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]
  ;<  ~  bind:m  (equal !>(expected) (read-as s 'room' ~ & | `~bus))
  (equal !>(expected) (read-as s 'thread' ~ & | `~bus))
::  One channel lane saved with the owner's tools. Any member may speak there.
::
++  shared-room
  ^-  state-13:t
  =/  s  fixture
  =.  channels.policy.s  (my ~[[[%chat ~lux %test] [%mentions &]]])
  =.  lanes.s
    (my ~[['source' [[%channel [%chat ~lux %test] ~] 1 ~[%web %tlon]]]])
  s
++  test-second-speaker-never-gets-the-owners-tools
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  shared-room
  =/  guest  `hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[& ~]) (read-as s 'source' ~ & | `~nec))
  ;<  ~  bind:m  (equal !>(guest) (read-as s 'source' ~ & | `~bus))
  (equal !>(`hand-authority:ad`[| ~]) (read-as s 'source' ~ & | `~dev))
::  The Tlon floor: read and write in this conversation, nothing else.
::
++  floor
  ^-  hand-authority:ad
  [& `~[%tlon-read %tlon-write]]
++  test-shared-session-without-a-speaker-never-answers-as-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  shared-room
  ;<  ~  bind:m  (equal !>(floor) (read s 'source' ~ & |))
  ::  Still the floor once the channel is closed to everyone but the owner.
  =.  channels.policy.s  (my ~[[[%chat ~lux %test] [%mentions |]]])
  (equal !>(floor) (read s 'source' ~ & |))
++  test-operators-local-prompt-in-a-channel-gets-owner-authority
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[& ~]) (read-as shared-room 'source' ~ & | `~zod))
  ::  Whoever else spoke there first.
  =/  s  (with-lanes fixture ~bus ~[%web])
  =.  trusted.policy.s  (my ~[[~bus ~[%web]]])
  (equal !>(`hand-authority:ad`[& ~]) (read-as s 'room' ~ & | `~zod))
++  test-operators-local-prompt-in-a-dm-gets-the-partners-authority
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (with-lanes fixture ~bus ~[%web])
  =.  trusted.policy.s  (my ~[[~bus ~[%web]]])
  =/  partner  `hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]
  ;<  ~  bind:m  (equal !>(partner) (read-as s 'dm' ~ & | `~zod))
  ;<  ~  bind:m  (equal !>(partner) (read-as s 'dm' ~ & | `~bus))
  (equal !>(partner) (read s 'dm' ~ & |))
++  test-dm-authority-refuses-a-speaker-who-is-not-its-partner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (with-lanes fixture ~bus ~[%web])
  =.  trusted.policy.s  (my ~[[~bus ~[%web]] [~dev ~[%web]]])
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[| ~]) (read-as s 'dm' ~ & | `~nec))
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[| ~]) (read-as s 'dm' ~ & | `~dev))
  (equal !>(`hand-authority:ad`[| ~]) (read-as fixture 'source' ~ & | `~bus))
++  test-shared-channel-never-administers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  (with-lanes fixture ~nec ~[%web])
  ;<  ~  bind:m  (equal !>(|) (read shared-room 'source' ~ & &))
  ;<  ~  bind:m  (equal !>(|) (read s 'room' ~ & &))
  ;<  ~  bind:m  (equal !>(|) (read s 'thread' ~ & &))
  (equal !>(&) (read s 'dm' ~ & &))
::  Context and lens sync ask whether the conversation runs, not whether the
::  actor that opened it is still granted.
::
++  test-lane-stays-live-for-context-and-lens-when-no-speaker-is-known
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  ~dev opened the room and has since lost access to it.
  =/  s  (with-lanes fixture ~dev ~[%web])
  ;<  ~  bind:m  (equal !>(floor) (read s 'room' ~ & |))
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[| ~]) (read-as s 'room' ~ & | `~dev))
  =/  closed  s(channels.policy (my ~[[[%chat ~lux %test] [%off |]]]))
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[| ~]) (read closed 'room' ~ & |))
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[| ~]) (read s(enabled.policy |) 'room' ~ & |))
  (equal !>(`hand-authority:ad`[| ~]) (read s(routes ~) 'room' ~ & |))
++  test-scheduled-run-ceiling-follows-the-asked-speaker
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  shared-room
  =/  j  job
  ;<  ~  bind:m
    %+  equal
      !>(`hand-authority:ad`[& `~[%web %tlon %tlon-read %tlon-write]])
    (read-as s 'run' `j & | `~nec)
  ;<  ~  bind:m
    %+  equal
      !>(`hand-authority:ad`[& `~[%web %tlon-read %tlon-write]])
    (read-as s 'run' `j & | `~bus)
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[| ~]) (read-as s 'run' `j & | `~dev))
  (equal !>(`hand-authority:ad`[& `~]) (read-as s 'run' `j(kind %reminder) & | `~bus))
++  test-scheduled-run-without-a-speaker-answers-for-its-actor
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  shared-room
  =/  j  job
  ;<  ~  bind:m
    %+  equal
      !>(`hand-authority:ad`[& `~[%web %tlon-read %tlon-write]])
    (read s 'run' `j(actor '~bus') & |)
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[| ~]) (read s 'run' `j(actor '~dev') & |))
  (equal !>(`hand-authority:ad`[| ~]) (read s 'run' `j(actor 'nobody') & |))
::  A scheduled run's ceiling is its schedule's, the owner's included, so
::  its settings and memory answer to its actor's ownership instead: the
::  owner's live run may change them, a guest's run may not, and neither
::  may once the schedule's authority is gone.
::
++  test-only-the-owners-live-scheduled-run-may-change-settings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  shared-room
  =/  j  job
  ;<  ~  bind:m  (equal !>(&) (read-settings s 'run' `j & ~nec))
  ;<  ~  bind:m  (equal !>(|) (read-settings s 'run' `j(actor '~bus') & ~bus))
  (equal !>(|) (read-settings s 'run' `j | ~nec))
::  One mention in chat/~lux/test from .who, after the room's route is ready.
::  The room's one identity leads to its shared session.
::
++  admit
  |=  who=@p
  (post who & ~2026.9.10 room-group)
::  One post in chat/~lux/test from .who, read at .now. The room is in a
::  group that .who hosts, which is .group. The post is stamped noon on
::  ~2026.9.9.
::
++  post
  |=  [who=@p mention=? now=@da group=group:v9:g]
  =/  m  (mare ,state-13:t)
  ^-  form:m
  =/  s  shared-room
  =/  to=destination:t  [%channel [%chat ~lux %test] ~]
  =.  identities.s  (my ~[[to 'source']])
  =.  activity-through.s  ~2026.9.9
  =/  posted  ~2026.9.9..12.00.00
  =/  event=incoming-event:v8:a
    [%post [[who posted] posted] [%chat ~lux %test] [who %den] ~[[%inline ~['hello']]] mention]
  =/  stream=stream:v10:a  (put:on-stream:v10:a *stream:v10:a posted [event | |])
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m  head-connected
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    =/  native  (answer:channel-read room-held path)
    ?^  native  u.native
    ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
    ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
    ?:  (lien path |=(part=@ta =(%can-read part)))  `!>(|=([who=@p *] !=(~dev who)))
    ?:  ?=([%gu @ %groups @ ?(~ [%$ ~])] path)  `!>(&)
    ?:  =(path /gu/~zod/groups/(scot %da now)/groups/(scot %p who)/den)  `!>(&)
    ?:  =(path /gx/~zod/groups/(scot %da now)/v2/groups/(scot %p who)/den/seats/ships/ships)
      `!>(~(key by seats.group))
    ?:  (lien path |=(part=@ta =(%groups part)))  `!>((my ~[[[~lux %test] group]]))
    ?:  (lien path |=(part=@ta =(%cron-session part)))  `!>(~)
    ?:  ?=([%gx @ %harness @ %proactive-owner %noun ~] path)  `!>(`(unit @p)`~)
    ::  Local %channels holds the channel but not the message, so no author
    ::  is known.
    ?:  ?=([%gx @ %channels @ %v4 %chat %'~lux' %test %posts *] path)
      `!>(*paged-posts:v9:dv)
    ?:  ?=([%gx @ %channels @ %v5 %chat %'~lux' %test %posts *] path)
      `!>(*paged-posts:v10:dv)
    ?:  =(%$ (rear path))  `!>(&)
    ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
    ?:  ?=([%gx @ %activity @ %v6 %all %noun ~] path)  `!>(stream)
    ?:  (lien path |=(part=@ta =(%hand-state part)))  `!>(*state:hh)
    ~
  ;<  *  bind:m  (do-load adapter `!>(s))
  ;<  ~  bind:m  head-connected
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  head-connected
  ;<  *  bind:m  (do-agent /activity [~zod %activity] [%watch-ack ~])
  ;<  =vase  bind:m  get-save
  (pure:m !<(state-13:t vase))
++  test-speaker-who-cannot-read-the-channel-is-not-admitted-to-a-ready-route
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  member=state-13:t  bind:m  (admit ~bus)
  ;<  outsider=state-13:t  bind:m  (admit ~dev)
  =/  messages
    |=  saved=state-13:t
    (skim notices.saved |=(n=notice:t =('message' kind.n)))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.member)) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (messages member))) !>(1))
  ;<  ~  bind:m  (ex-equal !>(jobs.outsider) !>(*(map @uv job:t)))
  (ex-equal !>((messages outsider)) !>(*(list notice:t)))
++  test-unmentioned-post-is-admitted-only-when-recent-and-its-speaker-and-the-bot-hold-the-only-seats
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  seated
    |=  ships=(list @p)
    =/  group  room-group
    group(seats (~(gas by *(map ship seat:v9:g)) (turn ships |=(=ship [ship *seat:v9:g]))))
  =/  soon  ~2026.9.9..12.05.00
  ;<  pair=state-13:t  bind:m  (post ~nec | soon (seated ~[~zod ~nec]))
  ;<  crowd=state-13:t  bind:m  (post ~nec | soon (seated ~[~zod ~nec ~bus]))
  ;<  late=state-13:t  bind:m  (post ~nec | ~2026.9.10 (seated ~[~zod ~nec]))
  ::  ~bus is not the owner.
  ;<  guest=state-13:t  bind:m  (post ~bus | soon (seated ~[~zod ~bus]))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.pair)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by jobs.guest)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(jobs.crowd) !>(*(map @uv job:t)))
  (ex-equal !>(jobs.late) !>(*(map @uv job:t)))
::  The room's session is saved with the owner's Defaults, %tlon among
::  them. A guest speaking there is offered only its own grants.
::
++  test-guest-turn-in-a-session-saved-with-owner-tools-is-offered-only-guest-tools
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  shared-room
  =.  lanes.s
    (my ~[['source' [[%channel [%chat ~lux %test] ~] 1 ~[%web %workspace %tlon]]]])
  =.  trusted.policy.s  (my ~[[~bus ~[%web]]])
  ;<  ~  bind:m
    (equal !>(`hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]) (read-as s 'source' ~ & | `~bus))
  (equal !>(`hand-authority:ad`[& ~]) (read-as s 'source' ~ & | `~nec))
::  Each check reads the owner afresh, so a replaced owner speaking in the
::  shared room is a guest there on its next turn.
::
++  test-ex-owner-loses-owner-tools-in-the-shared-session-on-the-next-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  ~bus, a member of the room's group, owned the ship and is replaced.
  =/  s  shared-room
  =.  owner.policy.s  `~bus
  =/  guest  `hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[& ~]) (read-as s 'source' ~ & | `~bus))
  =.  owner.policy.s  `~nec
  ;<  ~  bind:m  (equal !>(guest) (read-as s 'source' ~ & | `~bus))
  (equal !>(`hand-authority:ad`[& ~]) (read-as s 'source' ~ & | `~nec))
::  The owner's schedule in the room runs with the owner's ceiling. A guest
::  who spoke there since, with a message still pending, changes nothing.
::
++  test-owner-schedule-in-a-shared-session-runs-with-the-owners-ceiling-not-the-last-speakers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  shared-room
  =.  trusted.policy.s  (my ~[[~bus ~[%web]]])
  =.  jobs.s
    (my ~[[0v1 [[~bus 'event' [%channel [%chat ~lux %test] ~] 'hi'] 'source' %bind '']]])
  %+  equal
    !>(`hand-authority:ad`[& `~[%web %tlon %tlon-read %tlon-write]])
  (read s 'run' `job & |)
::  Scheduling follows the speaker's ceiling: the owner has none, and a
::  guest's never carries %cron, even one its grants list.
::
++  test-guest-cannot-schedule-in-a-shared-session-the-owner-schedules-in
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  shared-room
  =.  trusted.policy.s  (my ~[[~bus ~[%web %cron]]])
  ;<  ~  bind:m  (equal !>(`hand-authority:ad`[& ~]) (read-as s 'source' ~ & | `~nec))
  %+  equal
    !>(`hand-authority:ad`[& `~[%web %tlon-read %tlon-write]])
  (read-as s 'source' ~ & | `~bus)
::
::  Connection names starting with admin-- are reserved: a request on one
::  that does not decode is not authorized, while the same request on a
::  client's name is answered.
::
++  test-reserved-connection-names-are-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sent
    |=  cards=(list card)
    ^-  (list json)
    %+  murn  cards
    |=  =card
    ^-  (unit json)
    ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
    =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
    =/  action  !<(action:v1:ac data)
    ?>  ?=(%send -.action)
    (de:json:html payload.action)
  =/  ask
    |=  connection=@t
    =/  m  (mare ,(list json))
    ^-  form:m
    ;<  ~  bind:m  (load-through fixture (fixture-scries ~ &))
    ;<  caz=(list card)  bind:m
      (do-poke %noun !>(`request:ad`[connection [%n '1'] 'harness/tlon/owner' ~]))
    (pure:m (sent caz))
  ;<  client=(list json)  bind:m  (ask 'fixture')
  ;<  reserved=(list json)  bind:m  (ask 'admin--client')
  ;<  ~  bind:m  (ex-equal !>((lent client)) !>(1))
  =/  answered  (snag 0 client)
  ?>  ?=(%o -.answered)
  ;<  ~  bind:m  (ex-equal !>((~(has by p.answered) 'result')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lent reserved)) !>(1))
  =/  reply  (snag 0 reserved)
  ?>  ?=(%o -.reply)
  =/  error  (~(got by p.reply) 'error')
  ?>  ?=(%o -.error)
  %+  ex-equal  !>((~(get by p.error) 'message'))
  !>(`(unit json)``[%s 'Administrative authority is no longer current'])
::  Whether a ship other than the owner may read a channel is asked of the
::  channel's own group, the one %channels names in its permissions. Each
::  case reads ~bus's authority in chat/~lux/test, where ~bus is trusted.
::
++  room  `nest:g`[%chat ~lux %test]
++  answered  `hand-authority:ad`[& `~[%web %tlon-read %tlon-write]]
++  refused  `hand-authority:ad`[| ~]
::  The native state a read of the room is decided from: .native, the bot's
::  copies of its groups, and the ships each group's read gate admits.
::
+$  world
  $:  =native:channel-read
      groups=(map flag:g group:v9:g)
      readers=(map flag:g (set @p))
  ==
::  A group that lists the room and gives each of .ships a joined seat.
::
++  listing
  |=  ships=(list @p)
  ^-  group:v9:g
  =/  group  *group:v9:g
  =.  seats.group  (malt (turn ships |=(=ship [ship `seat:v9:g`[~ ~2026.9.9]])))
  group(channels (my ~[[room *channel:v9:g]]))
::  The room held under ~lux/test, which lists it, seats ~bus and admits it.
::
++  governed
  ^-  world
  :+  (holding:channel-read room [~lux %test])
    (my ~[[[~lux %test] (listing ~[~bus])]])
  (my ~[[[~lux %test] (silt ~[~bus])]])
::  The groups map and each group's read gate are answered only while
::  %groups runs: otherwise a read of either blocks the test.
::
++  world-scries
  |=  w=world
  |=  =path
  ^-  (unit vase)
  =/  native  (answer:channel-read native.w path)
  ?^  native  u.native
  ?:  ?=([%gx @ %groups @ %v2 %groups %noun ~] path)
    ?.  groups.native.w  ~
    `!>(groups.w)
  ?:  ?=([%gx @ %groups @ %v2 %groups @ @ %channels %can-read %noun ~] path)
    ?.  groups.native.w  ~
    =/  =flag:g  [(slav %p i.t.t.t.t.t.t.path) i.t.t.t.t.t.t.t.path]
    =/  admitted  (~(gut by readers.w) flag ~)
    `!>(|=([who=@p *] (~(has in admitted) who)))
  ?:  ?=([%gu @ %contacts @ %$ ~] path)  `!>(|)
  ?:  ?=([%gu @ %steward @ %$ ~] path)  `!>(|)
  ?:  (lien path |=(part=@ta =(%cron-session part)))  `!>(~)
  ?:  =(%$ (rear path))  `!>(&)
  ?:  ?=([%gx @ %chat @ %dm %invited %ships ~] path)  `!>(~)
  ~
::  ~bus's authority in the room, with .w the native state.
::
++  read-in
  |=  w=world
  =/  s  (with-lanes fixture ~bus ~[%web])
  =.  trusted.policy.s  (my ~[[~bus ~[%web]]])
  (peek-through s /x/authority/room/~bus (world-scries w))
++  test-a-ship-the-channels-own-group-admits-is-answered
  %-  eval-mare
  (equal !>(answered) (read-in governed))
++  test-a-ship-the-channels-own-group-refuses-is-not-answered-whatever-other-group-lists-the-channel
  %-  eval-mare
  =/  w  governed
  =.  groups.w  (~(put by groups.w) [~nec %other] (listing ~[~bus]))
  =.  readers.w  (my ~[[[~lux %test] ~] [[~nec %other] (silt ~[~bus])]])
  (equal !>(refused) (read-in w))
++  test-a-ship-the-channels-own-group-admits-is-answered-whatever-other-group-refuses
  %-  eval-mare
  =/  w  governed
  =.  groups.w  (~(put by groups.w) [~nec %other] (listing ~[~bus]))
  =.  readers.w  (~(put by readers.w) [~nec %other] ~)
  (equal !>(answered) (read-in w))
++  test-a-ship-is-not-answered-unless-the-channels-own-group-lists-it-and-seats-the-ship
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  governed
  ::  The bot does not have the group the channel names; another group
  ::  that lists the channel and admits ~bus does not stand in for it.
  =/  absent
    %=  w
      held.native  (my ~[[room [~lux %gone]]])
      groups  (my ~[[[~nec %other] (listing ~[~bus])]])
      readers  (my ~[[[~nec %other] (silt ~[~bus])] [[~lux %gone] (silt ~[~bus])]])
    ==
  ;<  ~  bind:m  (equal !>(refused) (read-in absent))
  =/  unlisted
    =/  group  (listing ~[~bus])
    w(groups (my ~[[[~lux %test] group(channels ~)]]))
  ;<  ~  bind:m  (equal !>(refused) (read-in unlisted))
  =/  unseated  w(groups (my ~[[[~lux %test] (listing ~)]]))
  ;<  ~  bind:m  (equal !>(refused) (read-in unseated))
  =/  pending
    =/  group  (listing ~)
    w(groups (my ~[[[~lux %test] group(seats (my ~[[~bus `seat:v9:g`[~ `@da`0]]]))]]))
  ;<  ~  bind:m  (equal !>(refused) (read-in pending))
  (equal !>(refused) (read-in w(readers ~)))
::  A missing agent or channel is a refusal reached without the read that
::  depends on it: those reads are left unanswered, and an attempt at one
::  would block the test.
::
++  test-a-ship-is-not-answered-in-a-channel-whose-native-state-is-missing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  governed
  ;<  ~  bind:m  (equal !>(refused) (read-in w(groups.native |)))
  ;<  ~  bind:m  (equal !>(refused) (read-in w(channels.native |)))
  (equal !>(refused) (read-in w(held.native ~)))
::  A held channel's permissions are trusted only after its checkpoint has
::  loaded, so until then no group is asked.
::
++  test-a-channel-that-has-not-loaded-is-not-readable
  %-  eval-mare
  =/  w  governed
  (equal !>(refused) (read-in w(waiting.native (silt ~[room]))))
++  test-a-channel-that-has-loaded-is-readable-as-its-group-answers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  w  governed
  ;<  ~  bind:m  (equal !>(answered) (read-in w))
  (equal !>(refused) (read-in w(readers ~)))
::  Feed a local progress fact to the full adapter. Only outgoing presence
::  cards count. The fixture never delivers them to another ship.
::
++  preview-count
  |=  [saved=state-13:t obs=observation:hh active=@uv]
  =/  m  (mare ,vase)
  ^-  form:m
  =/  ledger  *state:hh
  =.  active.ledger  (my ~[['source' active]])
  =.  observations.ledger  (my ~[[0v1 obs]])
  ;<  ~  bind:m
    %+  load-through  saved
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness @ %hand-state %noun ~] path)  `!>(ledger)
    ((fixture-scries ~ &) path)
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(wex (~(put by wex.b) [/preview ~zod %harness] [& /v1/hand-progress]))
  =/  update=preview:hh  ['source' 0v1 1 'First words']
  ;<  caz=(list card)  bind:m  (do-agent /preview [~zod %harness] [%fact %noun !>(update)])
  =/  rows
    %+  skim  caz
    |=  =card
    ?=([%pass * %agent * %poke %presence-action-1 *] card)
  (pure:m !>((lent rows)))
::
++  preview-observation
  ^-  observation:hh
  ['binding' 'event' '~nec' 'Hi' ~2026.9.9 %running]
::
++  test-dm-preview-rechecks-active-input-actor-and-grant-cutoff
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  o  preview-observation
  ;<  ~  bind:m  (equal !>(1) (preview-count s o 0v1))
  ;<  ~  bind:m  (equal !>(0) (preview-count s o 0v2))
  ;<  ~  bind:m  (equal !>(0) (preview-count s o(phase %completed) 0v1))
  ;<  ~  bind:m  (equal !>(0) (preview-count s o(actor '~bus') 0v1))
  ;<  ~  bind:m  (equal !>(0) (preview-count s o(binding 'old') 0v1))
  ;<  ~  bind:m  (equal !>(0) (preview-count s(owner.policy ~) o 0v1))
  =.  cuts.s  (my ~[[~nec ~2026.9.10]])
  (equal !>(0) (preview-count s o 0v1))
::
++  test-dm-preview-excludes-threads-channels-and-unready-routes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  o  preview-observation
  =/  thread  `lane:t`[[%dm ~nec `[~nec ~2026.9.8]] 1 ~]
  =/  channel  `lane:t`[[%channel [%chat ~lux %test] ~] 1 ~]
  ;<  ~  bind:m  (equal !>(0) (preview-count s(enabled.policy |) o 0v1))
  ;<  ~  bind:m  (equal !>(0) (preview-count s(routes ~) o 0v1))
  =.  lanes.s  (my ~[['source' thread]])
  ;<  ~  bind:m  (equal !>(0) (preview-count s o 0v1))
  =.  lanes.s  (my ~[['source' channel]])
  (equal !>(0) (preview-count s o 0v1))
--
