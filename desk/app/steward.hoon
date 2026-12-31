::  steward: harness-agnostic umbrella agent
::
::    an agent that manages our harnesses. it currently tracks the state of the
::    harness gateway and execution runs, and emits message-delivery telemetry.
::
::    the bot itself runs steward as well as the bot's owner, so that things
::    like lens data can be scried locally by the owner.
::
::    modules keep their own sur
::    (sur/steward/{lens,gateway,automation,prompts,deputy,commands,models}.hoon)
::    and mark families;
::    %steward-action-1 carries only cross-cutting config (the shared owner).
::
/-  s=steward, a=activity, av=activity-ver, c=chat, ch=channels, co=contacts
/-  cv=chat-ver, chv=channels-ver, gv=groups-ver, st=story
/-  sl=steward-lens, sg=steward-gateway, sa=steward-automation, sp=steward-prompts
/-  sd=steward-deputy, sc=steward-commands, sm=steward-models, n=notes
/-  b=buckets
/-  lg=logs
/+  default-agent, verb, dbug, server, logs, utils=channel-utils
/+  aj=steward-automation-json, pj=steward-prompts-json
|%
+$  card  card:agent:gall
::  state is versioned; +on-load migrates older shapes forward.
::
::    .owner: shared owner ship (lens send target, gateway owner-DM tracking)
::    .bots:  owner-side trusted bots — ships allowed to send lens %entry
::            pokes cross-ship. explicit and ship-class-agnostic; an empty
::            set means only local pokes are accepted.
::
+$  state-9
  $:  %9
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=state:v1:sg
      automation=state:v1:sa
      prompts=state:v1:sp
      commands=state:v1:sc
      models=state:v1:sm
  ==
::  Persisted shapes used only by +on-load migrations. state-8 is the shape
::  before commands carried their arguments and weight, state-7 the shape
::  before the models module, state-6 the shape before the commands mirror,
::  state-4 the shape before the prompt-file projection; commands-8 is the
::  commands slice before .args and .weight, gateway-1 has the notification
::  latch and interaction timestamp, and gateway-0 omits them.
::
+$  state-8
  $:  %8
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=state:v1:sg
      automation=state:v1:sa
      prompts=state:v1:sp
      commands=commands-8
      models=state:v1:sm
  ==
+$  state-7
  $:  %7
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=state:v1:sg
      automation=state:v1:sa
      prompts=state:v1:sp
      commands=commands-8
  ==
+$  commands-8
  $:  lists=(map ship (list command-8))
      rewatch=(map ship [attempt=@ud wake=@da])
  ==
+$  command-8
  $:  name=@t
      description=@t
      hint=@t
      owner-only=?
  ==
+$  state-6
  $:  %6
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=state:v1:sg
      automation=state:v1:sa
      prompts=state:v1:sp
  ==
+$  state-5
  $:  %5
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=state:v1:sg
      automation=state:v1:sa
      prompts=state:v1:sp
  ==
+$  state-4
  $:  %4
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=state:v1:sg
      automation=automation-4
  ==
::  the automation slice before it recorded its sweep time
::
+$  automation-4
  $:  tasks=(map ship tasks:v1:sa)
      requests=requests:v1:sa
      pending=pending:v1:sa
  ==
+$  state-3
  $:  %3
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=state:v1:sg
      automation=state:v0:sa
  ==
+$  state-2
  $:  %2
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=gateway-1
      automation=state:v0:sa
  ==
::
+$  state-1
  $:  %1
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=gateway-1
  ==
+$  state-0
  $:  %0
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:sl
      gateway=gateway-0
  ==
+$  gateway-1
  [notify-on-start=? last-interaction=@da gateway-0]
+$  gateway-0
  $:  last-owner-msg=@da
      last-owner-msg-id=(unit message-key:a)
      status=status:v1:sg
      boot-id=(unit @t)
      lease-until=(unit @da)
      last-heartbeat=(unit @da)
      last-stop=(unit @da)
      last-start=(unit @da)
      pending-restart=?
      last-auto-reply=(unit @da)
      last-auto-reply-to=(unit message-key:a)
      reply-cooldown=@dr
      active-window=@dr
  ==
+$  versioned-state
  $%(state-0 state-1 state-2 state-3 state-4 state-5 state-6 state-7 state-8 state-9)
::  default cap on first install. conservative against the per-run ceiling:
::  3.000 runs * 512KB worst-case = ~1.5GB per bot, while typical runs are far
::  smaller. ships wanting more or less can poke %steward-lens-action-1
::  %configure.
::
++  default-max-runs-per-bot  3.000
--
=|  state-9
=*  state  -
%-  agent:dbug
%^  verb  |  %warn
^-  agent:gall
=<
  |_  =bowl:gall
  +*  this  .
      def   ~(. (default-agent this %.n) bowl)
      cor   ~(. +> [bowl ~])
  ++  on-init
    ^-  (quip card _this)
    =.  max-runs-per-bot.lens.state  default-max-runs-per-bot
    =^  cards  state  abet:reconcile:cor
    [cards this]
  ++  on-save  !>(state)
  ++  on-load
    |=  =vase
    ^-  (quip card _this)
    =^  cards  state  abet:(load:cor vase)
    [cards this]
  ++  on-poke
    |=  [=mark =vase]
    ^-  (quip card _this)
    =^  cards  state  abet:(poke:cor mark vase)
    [cards this]
  ++  on-watch
    |=  =path
    ^-  (quip card _this)
    =^  cards  state  abet:(watch:cor path)
    [cards this]
  ++  on-peek
    |=  =path
    ^-  (unit (unit cage))
    (peek:cor path)
  ++  on-agent
    |=  [=wire =sign:agent:gall]
    ^-  (quip card _this)
    =^  cards  state  abet:(agent:cor wire sign)
    [cards this]
  ++  on-arvo
    |=  [=wire sign=sign-arvo]
    ^-  (quip card _this)
    =^  cards  state  abet:(arvo:cor wire sign)
    [cards this]
  ++  on-leave
    |=  =path
    ^-  (quip card _this)
    =^  cards  state  abet:(leave:cor path)
    [cards this]
  ++  on-fail
    |=  [=term =tang]
    ^-  (quip card _this)
    :_  this
    [(~(on-fail logs bowl /logs) term tang)]~
  --
|_  [=bowl:gall cards=(list card)]
+*  log  ~(. logs [bowl /logs])
++  cor   .
++  abet  [(flop cards) state]
++  emit  |=(=card cor(cards [card cards]))
++  emil  |=(caz=(list card) cor(cards (welp (flop caz) cards)))
++  give  |=(=gift:agent:gall (emit %give gift))
::  +log-tell, +log-fail: report to %logs, which forwards at or above its
::  volume threshold to PostHog and to OTLP (docs/backend/desk/app/steward.md).
::  .event names the event and .extra rides along as properties, so a
::  fleet-wide question has an answer without reading slogs on one ship.
::
::    +log-fail is for anything with a trace worth keeping, a nack or a
::    crash: %logs fingerprints every %fail so dashboards group by cause.
::    its volume says how serious it is, the same as a tell's: %error for
::    a fault, %info for an expected failure we still want to see. a
::    +log-tell is an event with no trace.
::
++  log-tell
  |=  [vol=volume:v1:lg event=@t =echo:v1:lg extra=log-data:v1:lg]
  ^+  cor
  (emit (tell:log vol echo ['event'^s+event extra]))
++  log-fail
  |=  [vol=volume:v1:lg event=@t =echo:v1:lg =tang extra=log-data:v1:lg]
  ^+  cor
  (emit (fail:log vol echo tang ['event'^s+event extra]))
::
::  +load: progressive migration, one version per step, with cards emitted
::  at the version they belong to (the shape of +load in %activity).
::
++  load
  |=  =vase
  ^+  cor
  =+  !<(old=versioned-state vase)
  =/  from-5  ?=(%5 -.old)
  =?  cor  ?=(%0 -.old)  (seed-migrated-liveness old)
  =?  old  ?=(%0 -.old)  (state-0-to-1 old)
  =?  old  ?=(%1 -.old)  (state-1-to-2 old)
  =?  old  ?=(%2 -.old)  (state-2-to-3 old)
  =?  old  ?=(%3 -.old)  (state-3-to-4 old)
  =?  old  ?=(%4 -.old)  (state-4-to-5 old)
  =?  old  ?=(%5 -.old)  (state-5-to-6 old)
  =?  old  ?=(%6 -.old)  (state-6-to-7 old)
  =?  old  ?=(%7 -.old)  (state-7-to-8 old)
  =?  old  ?=(%8 -.old)  (state-8-to-9 old)
  ?>  ?=(%9 -.old)
  =.  state  old
  ::  only a %5 owner can have dropped mirror snapshots for carrying
  ::  MEMORY.md: earlier shapes had no mirror, and anything they migrate
  ::  into is subscribed fresh by +reconcile
  ::
  =?  cor  from-5  po-refresh-prompts:po-core
  reconcile
::  +reconcile: restore what state cannot carry, on init and on every
::  load. subscriptions and timers live outside it: a suspended agent's
::  due behn wakes are dropped, a crashed sweep discards its own re-arm,
::  and a mirror watch can be lost to a nack or a kick nobody saw. each
::  step acts only on what is missing, so a load with everything live
::  emits just the eyre binding, which is harmless to re-connect
::
++  reconcile
  ^+  cor
  =.  cor  (emil init-subs)
  =.  cor  (emit au-eyre-card:au-core)
  =.  cor  au-reconcile:au-core
  =.  cor  po-reconcile:po-core
  =.  cor  co-reconcile:co-core
  mo-reconcile:mo-core
::  %0 → %1: the gateway slice gained leading .notify-on-start and
::  .last-interaction fields
++  state-0-to-1
  |=  old=state-0
  ^-  state-1
  [%1 owner.old bots.old lens.old [| *@da gateway.old]]
::  %1 → %2: the automation module arrives with an empty slice
++  state-1-to-2
  |=  old=state-1
  ^-  state-2
  [%2 owner.old bots.old lens.old gateway.old *state:v0:sa]
::  %2 → %3: the gateway slice gained a leading presence-messages toggle,
::  on by default
++  state-2-to-3
  |=  old=state-2
  ^-  state-3
  [%3 owner.old bots.old lens.old [& gateway.old] automation.old]
::  %3 → %4: tasks gain .delivery and payloads gain .tools-allow. both
::  start empty and the harness's next projection supplies them; pending
::  commands carry a task too, so they are widened rather than dropped
::
++  state-3-to-4
  |=  old=state-3
  ^-  state-4
  =/  tasks=(map ship tasks:v1:sa)
    %-  ~(run by tasks.automation.old)
    |=(entry=(map @t task:v0:sa) (~(run by entry) widen-task:v1:sa))
  =/  pending=pending:v1:sa
    %-  ~(run by pending.automation.old)
    |=  pen=pending-command:v0:sa
    ^-  pending-command:v1:sa
    [id.pen requester.pen (widen-edit:v1:sa edit.pen) sent-at.pen]
  :*  %4
      owner.old
      bots.old
      lens.old
      gateway.old
      [tasks requests.automation.old pending]
  ==
::  %4 → %5: the prompts module arrives with an empty slice, and the
::  automation slice records its sweep time. both sweep times start in
::  the past, so +reconcile arms them; a %4 sweep wake still in flight
::  carries no time and is ignored
++  state-4-to-5
  |=  old=state-4
  ^-  state-5
  =,  automation.old
  [%5 owner.old bots.old lens.old gateway.old [tasks requests pending *@da] *state:v1:sp]
::  %5 -> %6: the prompts allowlist gains MEMORY.md. the shape is
::  unchanged.
++  state-5-to-6
  |=  old=state-5
  ^-  state-6
  [%6 +.old]
::  %6 -> %7: the commands module arrives with an empty slice. +reconcile
::  watches the bots already trusted
++  state-6-to-7
  |=  old=state-6
  ^-  state-7
  :*  %7
      owner.old
      bots.old
      lens.old
      gateway.old
      automation.old
      prompts.old
      *commands-8
  ==
::  %7 -> %8: the models module arrives with an empty slice. +reconcile
::  watches the bots already trusted
++  state-7-to-8
  |=  old=state-7
  ^-  state-8
  :*  %8
      owner.old
      bots.old
      lens.old
      gateway.old
      automation.old
      prompts.old
      commands.old
      *state:v1:sm
  ==
::  %8 -> %9: each command gains .args, an empty array until its bot
::  projects again, and .weight, zero until then
++  state-8-to-9
  |=  old=state-8
  ^-  state-9
  =/  lists=(map ship commands:v1:sc)
    %-  ~(run by lists.commands.old)
    |=  cs=(list command-8)
    %+  turn  cs
    |=(c=command-8 `command:v1:sc`[name.c description.c hint.c owner-only.c [%a ~] 0])
  :*  %9
      owner.old
      bots.old
      lens.old
      gateway.old
      automation.old
      prompts.old
      [lists rewatch.commands.old]
      models.old
  ==
::  a %0 bot's gateway registered before the liveness claim existed, and
::  heartbeats only advertise on an up transition: seed the claim from the
::  migrated status, or an already-up gateway stays unknown until its next
::  restart. no owner means no bot (%steward runs on every ship); %unknown
::  means the gateway never registered.
++  seed-migrated-liveness
  |=  old=state-0
  ^+  cor
  ?.  &(?=(^ owner.old) !?=(%unknown status.gateway.old))  cor
  (ga-advertise-liveness:ga-core =(%up status.gateway.old))
::
++  poke
  |=  [=mark =vase]
  ^+  cor
  ?+  mark  ~|(bad-poke-mark+mark !!)
  ::
  ::  steward-core config + trusted-bots management: local only.
  ::
      %steward-action-1
    ?>  =(src.bowl our.bowl)
    =+  !<(=action:v1:s vase)
    ?-  -.action
        %configure
      ::  a replaced owner may still hold an automation subscription
      ::  it is no longer permitted; kick it. the local ship is
      ::  always permitted, so it is never kicked
      ::
      =/  old  owner.state
      =.  owner.state  `owner.action
      ?~  old  cor
      ?:  =(u.old owner.action)  cor
      ::  every open catalog and completion read is the old owner's,
      ::  this ship's included, and none may be answered once it is
      ::  replaced
      ::
      =.  cor  mo-kick-inquiries:mo-core
      =.  cor  co-kick-inquiries:co-core
      ?:  =(u.old our.bowl)  cor
      =.  cor  (give %kick ~[/v1/automation/tasks] `u.old)
      =.  cor  (give %kick ~[/v1/prompts/files] `u.old)
      =.  cor  (give %kick ~[/v1/commands] `u.old)
      (give %kick ~[/v1/models] `u.old)
    ::
      %trust-bot
      =.  bots.state  (~(put in bots.state) ship.action)
      =.  cor  (au-trust-bot:au-core ship.action)
      =.  cor  (po-trust-bot:po-core ship.action)
      =.  cor  (co-trust-bot:co-core ship.action)
      (mo-trust-bot:mo-core ship.action)
    ::
      %untrust-bot
      =.  bots.state  (~(del in bots.state) ship.action)
      =.  cor  (au-untrust-bot:au-core ship.action)
      =.  cor  (po-untrust-bot:po-core ship.action)
      =.  cor  (co-untrust-bot:co-core ship.action)
      (mo-untrust-bot:mo-core ship.action)
    ==
  ::
  ::  lens module actions. auth is per-variant (each shape expects a
  ::  different src), so it's enforced inside le-poke-action rather than here.
  ::
      %steward-lens-action-1
    (le-poke-action:le-core !<(action:v1:sl vase))
  ::
  ::  gateway liveness: local only (enforced in ga-poke-action).
  ::
      %steward-gateway-action-1
    (ga-poke-action:ga-core !<(action:v1:sg vase))
  ::
  ::  automation actions: all local-only, enforced in au-poke-action
  ::
      %steward-automation-action-1
    (au-poke-action:au-core !<(action:v1:sa vase))
  ::
  ::  owner → bot edit command: only the configured owner, enforced in
  ::  au-poke-command
  ::
      %steward-automation-command-1
    (au-poke-command:au-core !<(c-automation:v1:sa vase))
  ::
  ::  prompts actions and owner-to-bot commands follow the same relay shape.
  ::
      %steward-prompts-action-1
    (po-poke-action:po-core !<(action:v1:sp vase))
  ::
      %steward-prompts-command-1
    (po-poke-command:po-core !<(c-prompts:v1:sp vase))
  ::
  ::  the local harness's command list: local only, enforced in
  ::  co-poke-action
  ::
      %steward-commands-action-1
    (co-poke-action:co-core !<(action:v1:sc vase))
  ::
  ::  models module: the local harness's projection and answers and a
  ::  local client's edit (both sides), a command from the owner (bot
  ::  side) and a bot's answer (owner side). each expects a different
  ::  src, enforced in mo-core
  ::
      %steward-models-action-1
    (mo-poke-action:mo-core !<(action:v1:sm vase))
  ::
      %steward-models-command-1
    (mo-poke-command:mo-core !<(command:v1:sm vase))
  ::
      %steward-models-response-1
    (mo-poke-response:mo-core !<(response:v1:sm vase))
  ::
  ::  the local harness's answer to a catalog read (bot side): local
  ::  only, enforced in mo-poke-reply
  ::
      %steward-models-reply-1
    (mo-poke-reply:mo-core !<(reply:v1:sm vase))
  ::
  ::  deputy module: the local harness's request (bot side), a trusted
  ::  bot's command (owner side) and the owner's answer (bot side). each
  ::  expects a different src, enforced in de-core
  ::
      %steward-deputy-action-1
    (de-poke-action:de-core !<(action:v1:sd vase))
  ::
      %steward-deputy-command-1
    (de-poke-command:de-core !<(request:v1:sd vase))
  ::
      %steward-deputy-response-1
    (de-poke-response:de-core !<(response:v1:sd vase))
  ::
      %notes-response-1
    =/  res  !<(response:v1:n vase)
    ?>  =(`src.bowl owner.state)
    ?>  ?=(%notebook -.body.res)
    ?>  =(src.bowl ship.flag.summary.body.res)
    (give %fact ~[(snoc (de-path:de-core id.res) %notebook)] %notes-response-1 vase)
  ::
  ::  the HTTP surface for both modules. this is also the auth check:
  ::  eyre pokes as our ship only for a session logged in as us. a guest
  ::  session pokes as its own made-up ship and crashes here (eyre answers
  ::  500), and eyre answers an expired session 401 without asking us. a
  ::  remote poke of this mark could forge a request, which this also
  ::  stops
  ::
      %handle-http-request
    ?>  =(src.bowl our.bowl)
    (handle-http !<([eyre-id=@ta =inbound-request:eyre] vase))
  ==
::
::  watch auth is per-path: the automation, prompts, commands and models
::  feeds admit the configured owner cross-ship, a bot's per-request
::  paths, catalog reads and completion reads admit only that owner, and
::  every other path, /v1/commands/lists and /v1/models/entries
::  included, is local-only.
::
++  watch
  |=  =path
  ^+  cor
  ?+  path  ~|(bad-watch-path+path !!)
  ::
  ::  eyre subscribes here for each inbound HTTP request before it pokes
  ::  %handle-http-request; the response facts go out on this path
  ::
      [%http-response *]
    ?>  =(src.bowl our.bowl)
    cor
  ::
      [%v1 %lens *]
    ?>  =(src.bowl our.bowl)
    (le-watch:le-core [%v1 t.t.path])
  ::
      [%v1 %gateway *]
    ?>  =(src.bowl our.bowl)
    (ga-watch:ga-core [%v1 t.t.path])
  ::
      [%v1 %automation %tasks ~]
    ?>  |(=(src.bowl our.bowl) =(`src.bowl owner.state))
    au-watch-tasks:au-core
  ::
  ::  the harness's pending-command feed (bot side): local only
  ::
      [%v1 %automation %harness ~]
    ?>  =(src.bowl our.bowl)
    au-watch-harness:au-core
  ::
  ::  a client's per-request stream (owner side): local only
  ::
      [%v1 %automation %request @ ~]
    ?>  =(src.bowl our.bowl)
    (au-watch-local-request:au-core (slav %uv i.t.t.t.path))
  ::
  ::  the owner's per-request stream (bot side): only the requester named
  ::  in the path, and only when it is the configured owner
  ::
      [%v1 %automation %request @ @ ~]
    =/  requester  (slav %p i.t.t.t.path)
    ?>  ?&  =(src.bowl requester)
            ?=(^ owner.state)
            =(src.bowl u.owner.state)
        ==
    cor
  ::
      [%v1 %prompts %files ~]
    ?>  |(=(src.bowl our.bowl) =(`src.bowl owner.state))
    po-watch-files:po-core
  ::
      [%v1 %prompts %harness ~]
    ?>  =(src.bowl our.bowl)
    po-watch-harness:po-core
  ::
      [%v1 %prompts %request @ ~]
    ?>  =(src.bowl our.bowl)
    (po-watch-local-request:po-core (slav %uv i.t.t.t.path))
  ::
      [%v1 %prompts %request @ @ ~]
    =/  requester  (slav %p i.t.t.t.path)
    ?>  ?&  =(src.bowl requester)
            ?=(^ owner.state)
            =(src.bowl u.owner.state)
        ==
    (po-watch-bot-request:po-core (slav %uv i.t.t.t.t.path))
  ::
      [%v1 %commands ~]
    ?>  |(=(src.bowl our.bowl) =(`src.bowl owner.state))
    co-watch:co-core
  ::
  ::  every change to the command lists this ship holds, its own and
  ::  each trusted bot's: local only, and nothing on subscribe, since a
  ::  client subscribes here first, then reads the lists at
  ::  /x/v1/commands and applies what arrived meanwhile on top
  ::
      [%v1 %commands %lists ~]
    ?>  =(src.bowl our.bowl)
    cor
  ::
  ::  a client's completion read from one bot (owner side): local only
  ::
      [%v1 %commands %completions @ *]
    ?>  =(src.bowl our.bowl)
    (co-watch-read:co-core [i.t.t.t t.t.t.t]:path)
  ::
  ::  the owner's completion read (bot side): only the configured owner,
  ::  enforced first in co-watch-inquiry
  ::
      [%v1 %commands %inquiry *]
    (co-watch-inquiry:co-core t.t.t.path)
  ::
      [%v1 %models ~]
    ?>  |(=(src.bowl our.bowl) =(`src.bowl owner.state))
    mo-watch:mo-core
  ::
  ::  every change to the models entries this ship holds, given as for
  ::  /v1/commands/lists: local only, and nothing on subscribe
  ::
      [%v1 %models %entries ~]
    ?>  =(src.bowl our.bowl)
    cor
  ::
  ::  the harness's model changes (bot side): local only, and nothing on
  ::  subscribe, since a command is never kept
  ::
      [%v1 %models %harness ~]
    ?>  =(src.bowl our.bowl)
    cor
  ::
  ::  a client's wait for one bot's answer (owner side): local only
  ::
      [%v1 %models %request @ @ ~]
    ?>  =(src.bowl our.bowl)
    ?>  ?=(^ (slaw %p i.t.t.t.path))
    ?>  ?=(^ (slaw %uv i.t.t.t.t.path))
    cor
  ::
  ::  the harness's catalog reads (bot side): local only, and nothing on
  ::  subscribe, since a read is never kept
  ::
      [%v1 %models %catalog %harness ~]
    ?>  =(src.bowl our.bowl)
    cor
  ::
  ::  a client's catalog read from one bot (owner side): local only
  ::
      [%v1 %models %catalog @ @ *]
    ?>  =(src.bowl our.bowl)
    (mo-watch-read:mo-core [i.t.t.t i.t.t.t.t t.t.t.t.t]:path)
  ::
  ::  the owner's catalog read (bot side): only the configured owner,
  ::  enforced first in mo-watch-inquiry
  ::
      [%v1 %models %inquiry @ @ *]
    (mo-watch-inquiry:mo-core [i.t.t.t i.t.t.t.t t.t.t.t.t]:path)
  ::
  ::  the harness's answer to one deputy command (bot side): local only
  ::
      [%v1 %deputy @ ?(~ [%notebook ~])]
    ?>  =(src.bowl our.bowl)
    cor
  ==
::
++  peek
  |=  =path
  ^-  (unit (unit cage))
  ?+  path  [~ ~]
    [%x %v1 %bots ~]        ``steward-bots-1+!>(bots.state)
    [%x %v1 %lens *]        (le-peek:le-core [%v1 t.t.t.path])
    [%x %v1 %gateway *]     (ga-peek:ga-core [%v1 t.t.t.path])
    [%x %v1 %automation *]  (au-peek:au-core [%v1 t.t.t.path])
    [%x %v1 %prompts *]     (po-peek:po-core [%v1 t.t.t.path])
    [%x %v1 %commands ~]    ``steward-commands-1+!>(lists.commands.state)
    [%x %v1 %models ~]      ``steward-models-1+!>(entries.models.state)
  ==
::
++  agent
  |=  [=wire =sign:agent:gall]
  ^+  cor
  ?+  wire  cor
      [%lens %send *]
    ?+  -.sign  cor
        %poke-ack
      ?~  p.sign  cor
      (log-fail %error 'Lens Fan-out Nacked' ~['lens fan-out nacked'] u.p.sign ~)
    ==
  ::
      [%lens %retry *]
    ?+  -.sign  cor
        %poke-ack
      ?~  p.sign  cor
      (log-fail %error 'Lens Retry Nacked' ~['lens retry relay nacked'] u.p.sign ~)
    ==
  ::
      [%activity ~]
    ?+    -.sign  cor
        %fact
      ?.  ?=(%activity-update-5 p.cage.sign)  cor
      ?:  ?=(~ owner.state)  cor
      =+  !<(=update:v9:av q.cage.sign)
      ?.  ?=(%add -.update)  cor
      (ga-handle-activity-add:ga-core source.update event.update)
    ::
        %kick
      ::TODO resubscription loop
      (emit watch-activity)
    ::
        %watch-ack
      ?~  p.sign  cor
      %:  log-fail  %error  'Activity Watch Nacked'
          ~['activity watch nacked']  u.p.sign  ~
      ==
    ==
  ::
      [%journey %chat ~]
    ?+    -.sign  cor
        %fact
      ?.  =(%writ-response-4 p.cage.sign)  cor
      =/  payload=[whom:c response:writs:c]
        !<([whom:c response:writs:c] q.cage.sign)
      (jo-observe-chat:jo-core payload)
    ::
        %kick
      (emit watch-journey-chat)
    ::
        %watch-ack
      ?~  p.sign  cor
      ((slog 'steward: journey chat watch nacked' u.p.sign) cor)
    ==
  ::
      [%journey %channels ~]
    ?+    -.sign  cor
        %fact
      ?.  =(%channel-response-5 p.cage.sign)  cor
      =/  response=r-channels:v10:chv
        !<(r-channels:v10:chv q.cage.sign)
      (jo-observe-channel:jo-core response)
    ::
        %kick
      (emit watch-journey-channels)
    ::
        %watch-ack
      ?~  p.sign  cor
      ((slog 'steward: journey channels watch nacked' u.p.sign) cor)
    ==
  ::
      [%journey %logs ~]
    ?+  -.sign  cor
        %poke-ack
      ?~  p.sign  cor
      ((slog 'steward: journey log poke nacked' u.p.sign) cor)
    ==
  ::
      [%gateway %dm %send ~]
    ?+  -.sign  cor
        %poke-ack
      ?~  p.sign  cor
      %:  log-fail  %error  'Gateway DM Send Failed'
          ~['gateway dm send failed']  u.p.sign  ~
      ==
    ==
  ::
      [%gateway %liveness ~]
    ?+  -.sign  cor
        %poke-ack
      ?~  p.sign  cor
      %:  log-fail  %error  'Gateway Liveness Nacked'
          ~['liveness publish nacked']  u.p.sign  ~
      ==
    ==
  ::
  ::  a trusted bot's automation feed: only content the payload
  ::  attributes to the wire's ship is ever applied
  ::
      [%automation %tasks @ ~]
    (au-handle-bot-sign:au-core (slav %p i.t.t.wire) sign)
  ::
  ::  the owner's per-request relay to a bot: wire carries bot and id
  ::
      [%automation %req @ @ %watch ~]
    %-  au-handle-req-watch-sign:au-core
    [(slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) sign]
  ::
      [%automation %req @ @ %poke ~]
    %-  au-handle-req-poke-sign:au-core
    [(slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) sign]
  ::
      [%prompts %files @ ~]
    (po-handle-bot-sign:po-core (slav %p i.t.t.wire) sign)
  ::
      [%prompts %req @ @ %watch ~]
    %-  po-handle-req-watch-sign:po-core
    [(slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) sign]
  ::
      [%prompts %req @ @ %poke ~]
    %-  po-handle-req-poke-sign:po-core
    [(slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) sign]
  ::
      [%commands %list @ ~]
    (co-handle-bot-sign:co-core (slav %p i.t.t.wire) sign)
  ::
  ::  a completion read relayed to one bot (owner side): wire carries the
  ::  bot and the read's tail
  ::
      [%commands %read @ *]
    (co-handle-read-sign:co-core [i.t.t t.t.t]:wire sign)
  ::
  ::  a completion read handed to %harness-tlon (bot side): wire carries
  ::  the read's tail
  ::
      [%commands %hand *]
    (co-handle-hand-sign:co-core t.t.wire sign)
  ::
      [%models %entry @ ~]
    (mo-handle-bot-sign:mo-core (slav %p i.t.t.wire) sign)
  ::
  ::  every model change sent to one bot (owner side): wire carries the bot
  ::
      [%models %command @ ~]
    (mo-handle-command-sign:mo-core (slav %p i.t.t.wire) sign)
  ::
  ::  a catalog read relayed to one bot (owner side): wire carries the
  ::  read's bot, id, the watch's token and the inquiry
  ::
      [%models %inquiry @ @ @ *]
    %-  mo-handle-read-sign:mo-core
    [[i.t.t i.t.t.t i.t.t.t.t t.t.t.t.t]:wire sign]
  ::
      [%models %response ~]
    ?+  -.sign  cor
        %poke-ack
      ?~  p.sign  cor
      %:  mo-fail:mo-core  %warn  'Response Nacked'
          ~['the owner refused the answer to a model change']  u.p.sign  ~
      ==
    ==
  ::
  ::  a command relayed to the owner (bot side): wire carries the id
  ::
      [%deputy %command @ ~]
    (de-handle-command-sign:de-core (slav %uv i.t.t.wire) sign)
  ::
  ::  a trusted bot's command at a local agent (owner side): wire
  ::  carries bot and id
  ::
      [%deputy %run @ @ ~]
    %-  de-handle-run-sign:de-core
    [(slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) sign]
  ::
      [%deputy %notebook @ @ ~]
    %-  de-handle-notebook-sign:de-core
    [(slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) sign]
  ::
  ::  a trusted bot's bucket at %buckets (owner side), which answers on
  ::  a subscription: wire carries bot and id
  ::
      [%deputy %bucket @ @ ~]
    %-  de-handle-bucket-sign:de-core
    [(slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) sign]
  ::
      [%deputy %denial ~]
    cor
  ::
      [%deputy %response ~]
    ?+  -.sign  cor
        %poke-ack
      ?~  p.sign  cor
      %:  de-fail:de-core  %error  'Response Nacked'
          ~['bot refused the answer to its command']  u.p.sign  ~
      ==
    ==
  ==
::
::  +leave: only a catalog or completion reader's leave does anything.
::  gall has already taken the leaving subscriber out of sup.bowl
::
++  leave
  |=  =path
  ^+  cor
  ?+  path  cor
      [%v1 %commands %completions @ *]
    (co-leave-read:co-core [i.t.t.t t.t.t.t]:path)
  ::
      [%v1 %commands %inquiry *]
    (co-leave-inquiry:co-core t.t.t.path)
  ::
      [%v1 %models %catalog @ @ *]
    (mo-leave-read:mo-core [i.t.t.t i.t.t.t.t t.t.t.t.t]:path)
  ==
::
++  arvo
  |=  [=wire sign=sign-arvo]
  ^+  cor
  ?+  wire  cor
      [%gateway %lease-check ~]
    ?.  ?=([%behn %wake *] sign)  cor
    ga-lease-check:ga-core
  ::
      [%eyre %steward ~]
    cor
  ::
      [%deputy %notebook @ @ ~]
    ?.  ?=([%behn %wake *] sign)  cor
    ?.  (~(has by wex.bowl) wire our.bowl %notes)  cor
    =.  cor  (emit %pass wire %agent [our.bowl %notes] %leave ~)
    (de-answer:de-core (slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) %done ~)
  ::
      [%automation %cleanup @ ~]
    ?.  ?=([%behn %wake *] sign)  cor
    ?.  =(`sweep.automation.state (slaw %da i.t.t.wire))  cor
    au-cleanup:au-core
  ::
      [%automation %req @ @ %wake ~]
    ?.  ?=([%behn %wake *] sign)  cor
    (au-finalize-pending:au-core (slav %uv i.t.t.t.wire))
  ::
      [%prompts %cleanup @ ~]
    ?.  ?=([%behn %wake *] sign)  cor
    ?.  =(`sweep.prompts.state (slaw %da i.t.t.wire))  cor
    po-cleanup:po-core
  ::
      [%prompts %req @ @ %wake ~]
    ?.  ?=([%behn %wake *] sign)  cor
    (po-finalize-pending:po-core (slav %uv i.t.t.t.wire))
  ::
      [%prompts %rewatch @ @ ~]
    ?.  ?=([%behn %wake *] sign)  cor
    (po-rewatch:po-core (slav %p i.t.t.wire) (slav %da i.t.t.t.wire))
  ::
      [%commands %rewatch @ @ ~]
    ?.  ?=([%behn %wake *] sign)  cor
    (co-rewatch:co-core (slav %p i.t.t.wire) (slav %da i.t.t.t.wire))
  ::
      [%models %rewatch @ @ ~]
    ?.  ?=([%behn %wake *] sign)  cor
    (mo-rewatch:mo-core (slav %p i.t.t.wire) (slav %da i.t.t.t.wire))
  ==
::
::  +rewatch-delay: how long a nacked mirror watch waits before its next
::  try. 1, 2, 4 … minutes, capped at an hour: each retry crashes the
::  bot's on-watch until it upgrades, and an upgrade takes minutes
::
++  rewatch-delay
  |=  attempt=@ud
  ^-  @dr
  (min ~h1 (mul ~m1 (bex (min 6 (dec attempt)))))
::
++  watch-activity
  ^-  card
  [%pass /activity %agent [our.bowl %activity] %watch /v5]
::
::  +handle-http: route the shared /steward binding to a module. the
::  catch-all 404 is answered here, so each module sees only its own
::  routes, and logged at %dbug: a scanner must not turn into one
::  fleet-wide log event per request. auth was settled by the poke's
::  source check
::
++  handle-http
  |=  [eyre-id=@ta =inbound-request:eyre]
  ^+  cor
  =/  =request-line:server
    (parse-request-line:server url.request.inbound-request)
  =*  site  site.request-line
  ?:  ?=([%steward %~.~ %v1 %automation *] site)
    (au-handle-http:au-core eyre-id inbound-request)
  ?:  ?=([%steward %~.~ %v1 %prompts *] site)
    (po-handle-http:po-core eyre-id inbound-request)
  (quiet-http-error eyre-id 404 'not found')
::
++  quiet-http-error
  |=  [eyre-id=@ta code=@ud message=@t]
  ^+  cor
  =.  cor
    %:  log-tell  %dbug  'HTTP Error'
        ~[(cat 3 'http error: ' message)]
        ~['status'^n+(scot %ud code) 'detail'^s+message]
    ==
  (http-error eyre-id code message)
::
++  give-http
  |=  [eyre-id=@ta code=@ud ct=@t body=@t]
  ^+  cor
  =/  paths=(list path)  ~[/http-response/[eyre-id]]
  =/  header=response-header:http  [code ~[['content-type' ct]]]
  =.  cor  (give %fact paths %http-response-header !>(header))
  =/  data=(unit octs)  `(as-octs:mimes:html body)
  =.  cor  (give %fact paths %http-response-data !>(data))
  (give %kick paths ~)
::
++  http-error
  |=  [eyre-id=@ta code=@ud message=@t]
  ^+  cor
  (give-http eyre-id code 'text/plain' message)
::
::  +json-request: whether a request declares a JSON body
::
::  every module refuses a POST without one. a cross-site form can only
::  send text/plain, urlencoded or multipart, and eyre's session cookie
::  has no SameSite, so without this a page the owner visits could forge
::  an edit or a finalize; requiring application/json forces a CORS
::  preflight
::
++  json-request
  |=  =inbound-request:eyre
  ^-  ?
  =/  ct  (get-header:http 'content-type' header-list.request.inbound-request)
  ?~  ct  |
  =(`0 (find "application/json" (cass (trip u.ct))))
::
++  watch-journey-chat
  ^-  card
  [%pass /journey/chat %agent [our.bowl %chat] %watch /v4]
::
++  watch-journey-channels
  ^-  card
  [%pass /journey/channels %agent [our.bowl %channels] %watch /v4]
::
++  init-subs
  ^-  (list card)
  =/  subs=(list card)  ~
  =?  subs  !(~(has by wex.bowl) [/activity our.bowl %activity])
    [watch-activity subs]
  =?  subs  !(~(has by wex.bowl) [/journey/chat our.bowl %chat])
    [watch-journey-chat subs]
  =?  subs  !(~(has by wex.bowl) [/journey/channels our.bowl %channels])
    [watch-journey-channels subs]
  (flop subs)
::  |jo-core: content-free backend journey telemetry for OpenClaw messages
::
::  this module is deliberately stateless. a DM or group post is eligible only
::  when the relevant %contacts profile already contains bot-info JSON
::  identifying an OpenClaw harness. missing or malformed markers fail closed.
::
++  jo-core
  |%
  ++  jo-contact
    |=  who=ship
    ^-  (unit contact:co)
    =/  base=path  /(scot %p our.bowl)/contacts/(scot %da now.bowl)
    ?.  .^(? %gu (weld base /$))
      ~
    ?:  =(who our.bowl)
      `.^(contact:co %gx (weld base /v1/self/contact-1))
    =/  peer=path  (weld base /v1/contact/(scot %p who))
    ?.  .^(? %gu peer)
      ~
    `.^(contact:co %gx (weld peer /contact-1))
  ::
  ++  jo-valid-text
    |=  jon=(unit json)
    ^-  ?
    ?~  jon  |
    ?.  ?=([%s *] u.jon)  |
    ?:  =('' p.u.jon)  |
    =/  length=(unit @ud)  (mole |.((lent (tuba (trip p.u.jon)))))
    ?~  length  |
    (lte u.length 64)
  ::
  ++  jo-is-openclaw
    |=  who=ship
    ^-  ?
    =/  con=(unit contact:co)  (jo-contact who)
    ?~  con  |
    ?~  info=(~(get by u.con) %bot-info)  |
    ?.  ?=([%text *] u.info)  |
    ?.  (lte (met 3 p.u.info) 512)  |
    ?~  jon=(de:json:html p.u.info)  |
    ?.  ?=([%o *] u.jon)  |
    ?~  schema-version=(~(get by p.u.jon) 'v')  |
    ?.  ?=([%n *] u.schema-version)  |
    ?.  =(.~1 (ne:dejs:format u.schema-version))  |
    ?~  harness=(~(get by p.u.jon) 'harness')  |
    ?.  ?=([%s *] u.harness)  |
    ?.  (jo-valid-text harness)  |
    ?.  =('openclaw' p.u.harness)  |
    =/  claim-ver=(unit json)  (~(get by p.u.jon) 'version')
    ?.  (jo-valid-text claim-ver)  |
    =/  harness-ver=(unit json)  (~(get by p.u.jon) 'harnessVersion')
    ?~  harness-ver  &
    (jo-valid-text harness-ver)
  ::
  ++  jo-chat-message
    |=  response=response:writs:c
    ^-  (unit [id=id:c author=author:c])
    ?-  -.response.response
      %add
        `[id.response author.essay.response.response]
      %del  ~
      %reply
        =*  delta  delta.response.response
        ?.  ?=(%add -.delta)  ~
        `[id.response.response author.reply-essay.delta]
      %add-react  ~
      %del-react  ~
    ==
  ::
  ::  channel IDs belong to the host; the plugin knows the sender timestamp.
  ::
  ++  jo-channel-message
    |=  response=r-channels:v10:chv
    ^-  (unit [nest=nest:ch id=id:c author=ship])
    =*  nest  nest.response
    ?.  ?|(?=(%chat kind.nest) ?=(%heap kind.nest))  ~
    =*  r-channel  r-channel.response
    ?.  ?=(%post -.r-channel)  ~
    =*  r-post  r-post.r-channel
    ?-  -.r-post
      %set
        ?:  ?=(%| -.post.r-post)  ~
        =/  post=post:v10:chv  +.post.r-post
        ?.  =(0 rev.post)  ~
        =/  author=ship  (get-author-ship:utils author.post)
        `[nest [author sent.post] author]
      %reply
        =*  r-reply  r-reply.r-post
        ?.  ?=(%set -.r-reply)  ~
        ?:  ?=(%| -.reply.r-reply)  ~
        =/  reply=reply:v10:chv  +.reply.r-reply
        ?.  =(0 rev.reply)  ~
        =/  author=ship  (get-author-ship:utils author.reply)
        `[nest [author sent.reply] author]
      %reacts  ~
      %essay   ~
    ==
  ::
  ++  jo-log
    |=  [stage=@t =id:c owner=ship bot=ship destination=@t]
    ^+  cor
    =/  message-id=@t
      (rap 3 (scot %p p.id) '/' (scot %ud q.id) ~)
    =/  id-key=@t
      ?:  ?|  =(stage 'bot_message_sent')
              =(stage 'owner_message_received')
              =(stage 'group_host_message_received')
              =(stage 'owner_group_message_received')
          ==
        'tlon.message_journey.output_message_id'
      'tlon.message_journey.input_message_id'
    =/  data=log-data:logs
      :~  `(pair @t json)`['tlon.message_journey.schema_version' [%n '1']]
          'tlon.message_journey.event'^s+stage
          'tlon.message_journey.message_id'^s+message-id
          id-key^s+message-id
          'tlon.message_journey.owner_ship'^s+(scot %p owner)
          'tlon.message_journey.bot_ship'^s+(scot %p bot)
          'tlon.message_journey.destination_kind'^s+destination
          'tlon.message_journey.source'^s+'steward/journey'
      ==
    =/  body=@t  (cat 3 'tlon.message_journey.' stage)
    =/  echo=echo:logs  ~[`tank`body]
    (emit (~(tell logs bowl /journey/logs) %info echo data))
  ::
  ++  jo-observe-chat
    |=  [=whom:c response=response:writs:c]
    ^+  cor
    ?.  ?=(%ship -.whom)  cor
    =/  peer=ship  p.whom
    ?~  msg=(jo-chat-message response)  cor
    =/  author=author:c  author.u.msg
    =/  author-ship=ship  (get-author-ship:utils author)
    =/  peer-is-child=?
      (moon:title our.bowl peer)
    =/  peer-is-owner=?
      ?~  owner.state  |
      =(peer u.owner.state)
    ?:  =(author-ship our.bowl)
      ?:  peer-is-child
        ?.  (jo-is-openclaw peer)  cor
        (jo-log 'owner_message_sent' id.u.msg our.bowl peer 'dm')
      ?.  peer-is-owner  cor
      ?.  (jo-is-openclaw our.bowl)  cor
      (jo-log 'bot_message_sent' id.u.msg peer our.bowl 'dm')
    ?:  peer-is-child
      ?.  (jo-is-openclaw peer)  cor
      (jo-log 'owner_message_received' id.u.msg our.bowl peer 'dm')
    ?.  peer-is-owner  cor
    ?.  (jo-is-openclaw our.bowl)  cor
    (jo-log 'bot_message_received' id.u.msg peer our.bowl 'dm')
  ::
  ++  jo-observe-channel
    |=  response=r-channels:v10:chv
    ^+  cor
    ?~  msg=(jo-channel-message response)  cor
    =/  bot=ship  author.u.msg
    =/  host=ship  ship.nest.u.msg
    ?:  =(our.bowl host)
      ?.  (jo-is-openclaw bot)  cor
      =/  owner=ship
        ?:  ?=(%earl (clan:title bot))
          (end 5 bot)
        (sein:title our.bowl now.bowl bot)
      =.  cor
        (jo-log 'group_host_message_received' id.u.msg owner bot 'group_channel')
      ?:  =(our.bowl owner)
        (jo-log 'owner_group_message_received' id.u.msg owner bot 'group_channel')
      cor
    ?.  (moon:title our.bowl bot)
      cor
    ?.  (jo-is-openclaw bot)  cor
    (jo-log 'owner_group_message_received' id.u.msg our.bowl bot 'group_channel')
  --
::  |le-core: lens module
::
++  le-core
  |%
  ++  recent-count  50
  ::  retention is count-bounded only; the cap lives in state and is set by
  ::  %configure (default in default-max-runs-per-bot on init / migration).
  ::  No time-based expiry — lens runs are durable memory, not transient logs.
  ::
  ::  payloads are opaque $json relayed verbatim, but a sponsored moon could
  ::  send an arbitrarily large one. cap the serialized (jammed) size so a
  ::  misbehaving or compromised gateway can't blow up loom with one poke;
  ::  the gateway-side truncates to ~50KB, this is a hard ceiling.
  ::
  ++  max-payload-bytes  524.288
  ::
  ::  lens-action auth is per-variant, since each shape expects a different
  ::  src:
  ::    %entry: src=our (the bot's own gateway pokes locally) or a ship in the
  ::            owner-side trusted-bots set (a bot we've explicitly trusted via
  ::            %trust-bot, fanning a run to us as its owner). ship-class-
  ::            agnostic — moon sponsorship is NOT an auto-trust.
  ::    %retry: src=our (a local client, or an owner-side relay forwarding to
  ::            its own bot when bot==our) or the configured owner (relaying a
  ::            retry to its bot moon).
  ::    %configure: src=our only.
  ::
  ++  le-poke-action
    |=  =action:v1:sl
    ^+  cor
    ?-  -.action
        %entry
      ?>  ?|  =(src.bowl our.bowl)
              (~(has in bots.state) src.bowl)
          ==
      (le-handle-entry id.action payload.action final.action)
    ::
        %retry
      ?>  ?|  =(src.bowl our.bowl)
              ?&  ?=(^ owner.state)
                  =(src.bowl u.owner.state)
              ==
          ==
      (le-handle-retry bot.action id.action src.bowl)
    ::
        %configure
      ?>  =(src.bowl our.bowl)
      (le-handle-configure max-runs-per-bot.action)
    ==
  ::
  ++  le-handle-configure
    |=  cap=@ud
    ^+  cor
    =.  max-runs-per-bot.lens.state  cap
    ::  the new cap takes effect on every bot immediately
    le-prune-all
  ::
  ::  the same %entry action arrives in two roles:
  ::    - bot role (src==our): our own gateway poked us; fan the run out to
  ::      our configured owner.
  ::    - owner role (src is a sponsored moon): one of our bots sent us its
  ::      run; store it keyed by src.bowl so we can serve it to clients.
  ::
  ++  le-handle-entry
    |=  [=id:v1:sl payload=json final=?]
    ^+  cor
    ::  drop oversized payloads to keep loom usage bounded
    ?:  (gth (met 3 (jam payload)) max-payload-bytes)
      %:  log-tell  %warn  'Lens Payload Oversized'
          ~['lens payload oversized, dropping']
          ~['ship'^s+(scot %p src.bowl)]
      ==
    ?:  =(src.bowl our.bowl)
      (le-send id payload final)
    (le-store src.bowl id payload final)
  ::
  ::  retry: route based on whether we are the targeted bot or the owner-side
  ::  relay.
  ::    bot == our: we run the bot's gateway locally; emit the retry fact on
  ::                /v1/lens for the gateway to pick up. .requester is whoever
  ::                first poked (the local client, or the cross-ship owner).
  ::    bot != our: we are the owner forwarding a retry to a bot moon we own;
  ::                cross-ship poke that bot's steward, which will recognize
  ::                bot == our.bowl there and emit the fact for its gateway.
  ::  retry never mutates stored state — the gateway creates a new run with a
  ::  fresh id and pokes us back via %entry.
  ::
  ++  le-handle-retry
    |=  [bot=ship =id:v1:sl requester=ship]
    ^+  cor
    ::  only a local poke (requester==our) triggers cross-ship relay. a
    ::  retry that arrived from elsewhere (the owner) must target us — assert
    ::  bot==our so we never proxy a non-local retry on to a third ship.
    ::
    ?>  ?|(=(requester our.bowl) =(bot our.bowl))
    ?:  =(bot our.bowl)
      ::  we host the bot: hand the retry to the local gateway
      %+  give  %fact
      :*  ~[/v1/lens]
          %steward-lens-update-1
          !>(`update:v1:sl`[%retry-requested id requester])
      ==
    ::  local request for one of our remote bots: relay to its steward
    %-  emit
    :^    %pass
        /lens/retry/(scot %p bot)/(scot %t id)
      %agent
    [[bot %steward] %poke %steward-lens-action-1 !>(`action:v1:sl`[%retry bot id])]
  ::
  ++  le-watch
    |=  =path
    ^+  cor
    ?+  path  ~|(bad-lens-watch-path+path !!)
      ::  no initial fact — clients backfill via /x/v1/lens/recent
      [%v1 ~]  cor
    ==
  ::
  ++  le-peek
    |=  =path
    ^-  (unit (unit cage))
    ?+  path  [~ ~]
        [%v1 %recent ~]
      ``steward-lens-update-1+!>(`update:v1:sl`[%recent (le-recent recent-count)])
    ::
        [%v1 %recent @ ~]
      =/  count  (slav %ud i.t.t.path)
      ``steward-lens-update-1+!>(`update:v1:sl`[%recent (le-recent count)])
    ::
        [%v1 %since @ ~]
      =/  cutoff  (slav %da i.t.t.path)
      ``steward-lens-update-1+!>(`update:v1:sl`[%recent (le-since cutoff)])
    ::
        [%v1 %run @ @ ~]
      =/  bot  (slav %p i.t.t.path)
      =/  =id:v1:sl  i.t.t.t.path
      ?~  r=(~(get by runs.lens.state) [bot id])  [~ ~]
      ``steward-lens-update-1+!>(`update:v1:sl`[%entry [bot id] u.r])
    ::
        [%v1 %cron @ @ @ ~]
      =/  bot  (slav %p i.t.t.path)
      =*  job  i.t.t.t.path
      =/  count  (slav %ud i.t.t.t.t.path)
      =/  =update:v1:sl  (le-cron-page bot job count ~)
      ``steward-lens-update-1+!>(update)
    ::
        [%v1 %cron @ @ @ @ ~]
      =/  bot  (slav %p i.t.t.path)
      =*  job  i.t.t.t.path
      =/  count  (slav %ud i.t.t.t.t.path)
      =/  before  (slav %da i.t.t.t.t.t.path)
      =/  =update:v1:sl  (le-cron-page bot job count `before)
      ``steward-lens-update-1+!>(update)
    ==
  ::
  ++  le-send
    |=  [=id:v1:sl payload=json final=?]
    ^+  cor
    ?~  owner.state  cor
    ?:  =(u.owner.state our.bowl)
      ::  self-owned bot: store directly, no network hop
      (le-store our.bowl id payload final)
    %-  emit
    :^    %pass
        /lens/send/(scot %p u.owner.state)/(scot %t id)
      %agent
    :+  [u.owner.state %steward]
      %poke
    [%steward-lens-action-1 !>(`action:v1:sl`[%entry id payload final])]
  ::
  ++  le-store
    |=  [bot=ship =id:v1:sl payload=json final=?]
    ^+  cor
    ::  drop late partials once a run is finalized: overwriting would pair
    ::  complete=& with a stale partial payload (and fact it out)
    ::
    =/  prev  (~(get by runs.lens.state) [bot id])
    ?:  &(?=(^ prev) complete.u.prev !final)
      cor
    =/  =run:v1:sl  [final now.bowl payload]
    =.  runs.lens.state  (~(put by runs.lens.state) [bot id] run)
    =.  cor  (le-prune bot)
    %+  give  %fact
    :*  ~[/v1/lens]
        %steward-lens-update-1
        !>(`update:v1:sl`[%entry [bot id] run])
    ==
  ::
  ::  trim a single bot's records to .max-runs-per-bot, dropping the oldest
  ::  by .received first. invoked on every insert and on %configure.
  ::
  ++  le-prune
    |=  who=ship
    ^+  cor
    =/  mine
      %+  skim  ~(tap by runs.lens.state)
      |=  [[bot=ship *] *]
      =(bot who)
    ?:  (lte (lent mine) max-runs-per-bot.lens.state)
      cor
    =/  sorted
      %+  sort  mine
      |=  [a=[* =run:v1:sl] b=[* =run:v1:sl]]
      (lth received.run.a received.run.b)
    =/  to-drop
      (scag (sub (lent mine) max-runs-per-bot.lens.state) sorted)
    =/  keys  (turn to-drop |=([k=[bot=ship =id:v1:sl] *] k))
    |-  ^+  cor
    ?~  keys  cor
    =.  runs.lens.state  (~(del by runs.lens.state) i.keys)
    $(keys t.keys)
  ::
  ++  le-prune-all
    ^+  cor
    =/  bots=(list ship)
      %~  tap  in
      %-  ~(gas in *(set ship))
      (turn ~(tap by runs.lens.state) |=([[bot=ship *] *] bot))
    |-  ^+  cor
    ?~  bots  cor
    =.  cor  (le-prune i.bots)
    $(bots t.bots)
  ::
  ::  newest .count entries across all bots
  ::
  ++  le-recent
    |=  count=@ud
    ^-  (list entry:v1:sl)
    =/  sorted
      %+  sort  ~(tap by runs.lens.state)
      |=  [a=[* =run:v1:sl] b=[* =run:v1:sl]]
      (gth received.run.a received.run.b)
    %+  turn  (scag count sorted)
    |=  [[bot=ship =id:v1:sl] =run:v1:sl]
    `entry:v1:sl`[[bot id] run]
  ::
  ::  every entry with .received >= cutoff, newest first. the cutoff is what
  ::  lets a client page backward through history (it re-scries with the
  ::  oldest .received from the previous page); the agent itself just filters.
  ::
  ++  le-since
    |=  cutoff=@da
    ^-  (list entry:v1:sl)
    =/  fresh
      %+  skim  ~(tap by runs.lens.state)
      |=  [* =run:v1:sl]
      (gte received.run cutoff)
    =/  sorted
      %+  sort  fresh
      |=  [a=[* =run:v1:sl] b=[* =run:v1:sl]]
      (gth received.run.a received.run.b)
    %+  turn  sorted
    |=  [[bot=ship =id:v1:sl] =run:v1:sl]
    `entry:v1:sl`[[bot id] run]
  ::
  ::  one page of the runs .bot recorded for cron job .job, newest first:
  ::  the newest .count, or with .before the newest .count older than it.
  ::  a client pages back by passing the oldest .received it has
  ::
  ++  le-cron-page
    |=  [bot=ship job=@t count=@ud before=(unit @da)]
    ^-  update:v1:sl
    =/  runs
      %+  skim  ~(tap by runs.lens.state)
      |=  [[who=ship *] =run:v1:sl]
      &(=(who bot) (le-is-cron-run job payload.run))
    =/  sorted
      %+  sort  runs
      |=  [a=[* =run:v1:sl] b=[* =run:v1:sl]]
      (gth received.run.a received.run.b)
    =/  older
      ?~  before  sorted
      %+  skim  sorted
      |=([* =run:v1:sl] (lth received.run u.before))
    :+  %page  (lent sorted)
    %+  turn  (scag count older)
    |=  [[who=ship =id:v1:sl] =run:v1:sl]
    `entry:v1:sl`[[who id] run]
  ::
  ::  whether a run record is a run of cron job .job. the gateway stamps
  ::  .cron.jobId; a record from before it did is matched by the trigger
  ::  preview it has always written for cron runs, "cron job <id>"
  ::
  ++  le-is-cron-run
    |=  [job=@t payload=json]
    ^-  ?
    ?.  ?=([%o *] payload)  |
    =/  rec  (~(get by p.payload) 'lens')
    ?.  ?=([~ %o *] rec)  |
    =/  cron  (~(get by p.u.rec) 'cron')
    ?:  ?=([~ %o *] cron)
      =(`s+job (~(get by p.u.cron) 'jobId'))
    =/  details  (~(get by p.u.rec) 'triggerDetails')
    ?.  ?=([~ %o *] details)  |
    ?&  =(`s+'cron' (~(get by p.u.rec) 'runKind'))
        =(`s+(cat 3 'cron job ' job) (~(get by p.u.details) 'preview'))
    ==
  --
::  |ga-core: gateway module
::
::  liveness + offline auto-replies. owner is the shared top-level
::  (unit ship). single-owner: notices/auto-replies target it.
::
++  ga-core
  |%
  ++  ga-has-owner  ^-  ?  ?=(^ owner.state)
  ::
  ++  ga-is-gateway-live
    ^-  ?
    ?&  ?=(%up status.gateway.state)
        ?=(^ lease-until.gateway.state)
        (gth u.lease-until.gateway.state now.bowl)
    ==
  ::
  ++  ga-is-owner-recently-active
    |=  now=@da
    ^-  ?
    ?&  (gth last-owner-msg.gateway.state *@da)
        (lth (sub now last-owner-msg.gateway.state) active-window.gateway.state)
    ==
  ::
  ::  the restart-notice window: the owner DM'd the bot, or anyone engaged it
  ::  (see +ga-note-interaction), within .active-window
  ::
  ++  ga-is-recently-active
    |=  now=@da
    ^-  ?
    ?|  (ga-is-owner-recently-active now)
        ?&  (gth last-interaction.gateway.state *@da)
            (lth (sub now last-interaction.gateway.state) active-window.gateway.state)
        ==
    ==
  ::
  ::  anyone engaging the bot counts as it being in use: an @-mention or a
  ::  reply in one of its threads in a group, or a DM from anyone but itself.
  ::  plain channel traffic the bot merely observes does not.
  ::
  ++  ga-note-interaction
    |=  =event:a
    ^+  cor
    =/  engaged=?
      ?+  -<.event  |
        %post      mention.event
        %reply     |(mention.event =(our.bowl p.id.parent.event))
        %dm-post   !=(our.bowl p.id.key.event)
        %dm-reply  !=(our.bowl p.id.key.event)
      ==
    ?.  engaged  cor
    cor(last-interaction.gateway.state now.bowl)
  ::
  ::  owner-initiated stop reasons (the owner just asked for this restart in
  ::  the app) get a specific notice regardless of owner activity; every other
  ::  reason keeps the activity-gated generic notice. the reason arrives from
  ::  the harness via %gateway-stop (docs/backend/desk/app/steward.md, "stop-reason marker").
  ::
  ++  ga-owner-notice
    |=  reason=@t
    ^-  (unit @t)
    ?:  =('model-change' reason)
      `'Sato is restarting to switch models. I should be back shortly. 🔧'
    ~
  ::
  ::  an owner-initiated stop latches .notify-on-start so the next start
  ::  sends ✅ unconditionally. the latch only counts while the stop is
  ::  recent; a restart that takes much longer falls back to the activity
  ::  gate. evaluated lazily at start — no timer.
  ::
  ++  ga-latch-window  ~m15
  ++  ga-is-latch-fresh
    |=  now=@da
    ^-  ?
    =/  ls  last-stop.gateway.state
    ?~  ls  |
    (lth (sub now u.ls) ga-latch-window)
  ::
  ++  ga-cancel-lease-timer
    |=  lease=(unit @da)
    ^+  cor
    ?~  lease  cor
    (emit %pass /gateway/lease-check %arvo %b %rest u.lease)
  ::
  ++  ga-give-status-update
    ^+  cor
    %+  give  %fact
    :*  ~[/v1/gateway]
        %steward-gateway-update-1
        !>(`update:v1:sg`[%status status.gateway.state lease-until.gateway.state])
    ==
  ::
  ++  ga-give-update
    |=  =update:v1:sg
    ^+  cor
    (give %fact ~[/v1/gateway] %steward-gateway-update-1 !>(update))
  ::
  ++  ga-send-dm
    |=  [target=ship text=@t]
    ^+  cor
    ?.  status-messages-enabled.gateway.state  cor
    =/  content=story:st  ~[[%inline ~[text]]]
    =/  =essay:v7:cv  [[content our.bowl now.bowl] chat+/ ~ ~]
    =/  =diff:dm:v7:cv  [[our.bowl now.bowl] %add essay `now.bowl]
    =/  =action:dm:v7:cv  [target diff]
    (emit %pass /gateway/dm/send %agent [our.bowl %chat] %poke %chat-dm-action-2 !>(action))
  ::
  ::  restart/back-online notices go to the currently configured owner,
  ::  not whoever last messaged (which may be a since-replaced owner).
  ::
  ++  ga-notice-target
    ^-  (unit ship)
    owner.state
  ::
  ::  publish liveness into our own %contacts profile as a `bot-liveness`
  ::  %text claim, so peers who have met this bot see when its gateway is
  ::  down (docs/harness/bot-liveness.md). %contacts merges %self and drops an
  ::  unchanged edit, so emitting on every transition costs one local poke.
  ::
  ++  ga-advertise-liveness
    |=  up=?
    ^+  cor
    =/  claim=@t
      ?:  up  '{"v":1,"state":"online"}'
      '{"v":1,"state":"offline"}'
    =/  con=contact:co
      (~(gas by *contact:co) ~[[%bot-liveness [%text claim]]])
    =/  =action:co  [%self con]
    %-  emit
    :^    %pass  /gateway/liveness
        %agent
    [[our.bowl %contacts] %poke contact-action-1+!>(action)]
  ::
  ++  ga-poke-action
    |=  =action:v1:sg
    ^+  cor
    ?>  =(src.bowl our.bowl)
    ?-  -.action
      %configure          (ga-handle-configure active-window.action reply-cooldown.action)
      %status-messages    (ga-handle-status-messages enabled.action)
      %gateway-start      (ga-handle-start boot-id.action lease-until.action)
      %gateway-heartbeat  (ga-handle-heartbeat boot-id.action lease-until.action)
      %gateway-stop       (ga-handle-stop boot-id.action reason.action)
    ==
  ::
  ++  ga-watch
    |=  =path
    ^+  cor
    ?+  path  ~|(bad-gateway-watch-path+path !!)
      [%v1 ~]  ga-give-status-update
    ==
  ::
  ++  ga-peek
    |=  =path
    ^-  (unit (unit cage))
    ?+  path  [~ ~]
        [%v1 %status ~]          ``noun+!>([status.gateway.state lease-until.gateway.state])
        [%v1 %status-messages ~]  ``noun+!>(status-messages-enabled.gateway.state)
        [%v1 %owner-activity ~]  ``noun+!>(last-owner-msg.gateway.state)
    ==
  ::
  ++  ga-handle-status-messages
    |=  enabled=?
    ^+  cor
    =.  status-messages-enabled.gateway.state  enabled
    =?  notify-on-start.gateway.state  !enabled  |
    cor
  ::
  ++  ga-handle-configure
    |=  [win=@dr orc=@dr]
    ^+  cor
    =.  active-window.gateway.state  win
    =.  reply-cooldown.gateway.state  orc
    ga-give-status-update
  ::
  ++  ga-handle-start
    |=  [bid=@t lut=@da]
    ^+  cor
    ?>  ga-has-owner
    =.  status.gateway.state  %up
    =.  boot-id.gateway.state  `bid
    =.  cor  (ga-cancel-lease-timer lease-until.gateway.state)
    =.  lease-until.gateway.state  `lut
    =.  last-start.gateway.state  `now.bowl
    =.  cor  (emit %pass /gateway/lease-check %arvo %b %wait lut)
    =/  latched
      &(notify-on-start.gateway.state (ga-is-latch-fresh now.bowl))
    =?  cor
        ?&  pending-restart.gateway.state
            |((ga-is-recently-active now.bowl) latched)
        ==
      =/  tgt  ga-notice-target
      ?~  tgt  cor
      (ga-send-dm u.tgt 'Sato is back online and ready to chat again. ✅')
    =.  pending-restart.gateway.state  |
    =.  notify-on-start.gateway.state  |
    =.  cor  (ga-advertise-liveness &)
    ga-give-status-update
  ::
  ++  ga-handle-heartbeat
    |=  [bid=@t lut=@da]
    ^+  cor
    ?>  ga-has-owner
    ?.  =(boot-id.gateway.state `bid)  cor
    =/  was-up  =(%up status.gateway.state)
    =.  status.gateway.state  %up
    =.  pending-restart.gateway.state  |
    =.  cor  (ga-cancel-lease-timer lease-until.gateway.state)
    =.  lease-until.gateway.state  `lut
    =.  last-heartbeat.gateway.state  `now.bowl
    =.  cor  (emit %pass /gateway/lease-check %arvo %b %wait lut)
    ::  a heartbeat that revives an expired lease is an up transition
    =?  cor  !was-up  (ga-advertise-liveness &)
    ga-give-status-update
  ::
  ++  ga-handle-stop
    |=  [bid=@t reason=@t]
    ^+  cor
    ?>  ga-has-owner
    ?.  =(boot-id.gateway.state `bid)  cor
    =.  status.gateway.state  %down
    =.  boot-id.gateway.state  ~
    =.  cor  (ga-cancel-lease-timer lease-until.gateway.state)
    =.  last-stop.gateway.state  `now.bowl
    =.  pending-restart.gateway.state  &
    =/  owner-notice  (ga-owner-notice reason)
    =?  notify-on-start.gateway.state
      &(status-messages-enabled.gateway.state ?=(^ owner-notice))
      &
    =/  notice=(unit @t)
      ?^  owner-notice  owner-notice
      ?.  (ga-is-recently-active now.bowl)  ~
      `'Sato is restarting. I should be back shortly. 🔧'
    =?  cor  ?=(^ notice)
      =/  tgt  ga-notice-target
      ?~  tgt  cor
      (ga-send-dm u.tgt u.notice)
    =.  cor  (ga-advertise-liveness |)
    ga-give-status-update
  ::
  ++  ga-lease-check
    ^+  cor
    =/  st  status.gateway.state
    ?.  ?=(%up st)  cor
    =/  lut  lease-until.gateway.state
    ?~  lut  cor
    ?.  (lte u.lut now.bowl)  cor
    =.  cor
      %:  log-tell  %warn  'Gateway Lease Expired'
          ~['gateway lease expired, transitioning to down']
          ~
      ==
    =.  status.gateway.state  %down
    =.  pending-restart.gateway.state  &
    =.  cor  (ga-advertise-liveness |)
    ga-give-status-update
  ::
  ++  ga-should-auto-reply
    |=  current-key=message-key:a
    ^-  ?
    ?.  status-messages-enabled.gateway.state  |
    ?:  ga-is-gateway-live  |
    ?:  ?&  ?=(^ last-auto-reply-to.gateway.state)
            =(u.last-auto-reply-to.gateway.state current-key)
        ==
      |
    ?:  ?&  ?=(^ last-auto-reply.gateway.state)
            (lth (sub now.bowl u.last-auto-reply.gateway.state) reply-cooldown.gateway.state)
        ==
      |
    &
  ::
  ++  ga-handle-activity-add
    |=  [=source:a =event:a]
    ^+  cor
    =.  cor  (ga-note-interaction event)
    =/  mkey=(unit message-key:a)
      ?+  -<.event  ~
        %dm-post   `key.event
        %dm-reply  `key.event
      ==
    ?~  mkey  cor
    =*  sender  p.id.u.mkey
    ?.  =(`sender owner.state)  cor
    ?:  =(sender our.bowl)  cor
    =.  last-owner-msg.gateway.state  now.bowl
    =.  last-owner-msg-id.gateway.state  `u.mkey
    =.  cor  (ga-give-update [%owner-activity now.bowl])
    =+  should-reply=(ga-should-auto-reply u.mkey)
    =?  last-auto-reply.gateway.state  should-reply  `now.bowl
    =?  last-auto-reply-to.gateway.state  should-reply  `u.mkey
    ?.  should-reply  cor
    =.  cor
      (ga-send-dm sender 'Sato is offline right now, so replies are paused. I\'ll let you know when I\'m back. 🛰️')
    (ga-give-update [%auto-reply sender now.bowl])
  --
::  |de-core: deputy module
::
++  de-core
  |%
  ++  de-tell
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg extra=log-data:v1:lg]
    ^+  cor
    (log-tell vol event echo ['flow'^s+'steward-deputy' extra])
  ++  de-fail
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg =tang extra=log-data:v1:lg]
    ^+  cor
    (log-fail vol event echo tang ['flow'^s+'steward-deputy' extra])
  ++  de-log-props
    |=  [=id:v1:sd key=@t who=ship]
    ^-  log-data:v1:lg
    ~['commandId'^s+(scot %uv id) key^s+(scot %p who)]
  ++  de-path
    |=  =id:v1:sd
    ^-  path
    /v1/deputy/(scot %uv id)
  ::
  ::  bot side
  ::
  ::  +de-poke-action: relay the local harness's command to the owner
  ::
  ::    the owner is always poked, and gall loops the poke back when the
  ::    owner is this ship. with no owner, or an owner other than the one
  ::    the harness built the command for, there is nobody to act for, and
  ::    the crash tells the harness so.
  ::
  ++  de-poke-action
    |=  =action:v1:sd
    ^+  cor
    ?>  =(src.bowl our.bowl)
    =/  own  owner.state
    ?>  ?=(^ own)
    ?-  -.action
        %run
      ?>  =(owner.action u.own)
      =.  cor
        %:  de-tell  %dbug  'Command Relayed'
            ~['relaying command to the owner']
            (de-log-props id.action 'owner' u.own)
        ==
      %-  emit
      :*  %pass  /deputy/command/(scot %uv id.action)
          %agent  [u.own %steward]
          %poke  %steward-deputy-command-1
          !>(`request:v1:sd`[id.action now.bowl command.action])
      ==
    ==
  ::  +de-handle-command-sign: the owner's steward took a command or did not
  ::
  ::    an ack is not the answer, which follows as a poke: a refusal from
  ::    the owner's steward, or its agent's ack. a nack is: an owner that
  ::    knows the command acks it, so this one's desk predates it.
  ::
  ++  de-handle-command-sign
    |=  [=id:v1:sd =sign:agent:gall]
    ^+  cor
    ?.  ?=(%poke-ack -.sign)  cor
    ?~  p.sign  cor
    =.  cor
      %:  de-fail  %warn  'Command Nacked'
          ~['the owner did not take the command']  u.p.sign
          ~['commandId'^s+(scot %uv id)]
      ==
    (de-give-response id %unsupported u.p.sign)
  ::  +de-poke-response: the owner's answer to a command
  ::
  ::    only the configured owner may answer, or any ship could settle a
  ::    command the owner never ran.
  ::
  ++  de-poke-response
    |=  =response:v1:sd
    ^+  cor
    =/  own  owner.state
    ?>  ?&(?=(^ own) =(src.bowl u.own))
    (de-give-response response)
  ::  +de-give-response: hand the harness its answer and close the path
  ::
  ::    a harness no longer watching has given the command up, and the
  ::    answer is dropped.
  ::
  ++  de-give-response
    |=  =response:v1:sd
    ^+  cor
    =/  route  (de-path id.response)
    =.  cor  (give %fact ~[route] %steward-deputy-response-1 !>(response))
    (give %kick ~[route (snoc route %notebook)] ~)
  ::
  ::  owner side
  ::
  ::  +de-poke-command: run a trusted bot's command as this ship
  ::
  ::    only a ship in the trusted-bots set is obeyed, or this ship when
  ::    it is its own bot: its own owner. a local poke on a ship owned by
  ::    another would otherwise run, with nobody to take the answer. a
  ::    command this ship will not run is acked and
  ::    answered %refused, which tells the bot it was understood and turned
  ::    down, where a nack says only that it was not taken. one that took
  ::    longer than +de-shelf to arrive is answered %expired: ames holds a
  ::    poke for an unreachable ship, and the bot's harness has by then
  ::    told its model that nothing is known to have happened. every
  ::    command run is logged with the bot that sent it.
  ::
  ++  de-poke-command
    |=  [=id:v1:sd sent=@da =command:v1:sd]
    ^+  cor
    ?.  ?|  (~(has in bots.state) src.bowl)
            &(=(src.bowl our.bowl) =(`our.bowl owner.state))
        ==
      =.  cor
        %:  de-tell  %info  'Command Denied'
            ~['refusing a command from a ship that is not a trusted bot']
            ['command'^s+-.command (de-log-props id 'bot' src.bowl)]
        ==
      ::  any ship can earn this answer, so its nack is not followed
      ::
      %-  emit
      :*  %pass  /deputy/denial
          %agent  [src.bowl %steward]
          %poke  %steward-deputy-response-1
          !>  ^-  response:v1:sd
          :+  id  %refused
          :_  ~
          %+  rap  3
          :~  (scot %p our.bowl)  ' does not trust '
              (scot %p src.bowl)  ' as its bot'
          ==
      ==
    ?:  (gth now.bowl (add sent de-shelf))
      (de-answer src.bowl id %expired ~)
    ?^  bar=(de-bar command)
      (de-answer src.bowl id %refused ~[u.bar])
    =.  cor
      %:  de-tell  %info  'Command Run'
          ~[(cat 3 'running a bot\'s command: ' -.command)]
          ['command'^s+-.command (de-log-props id 'bot' src.bowl)]
      ==
    ?:  ?=(%create-notebook -.command)
      %-  emit
      :*  %pass  /deputy/notebook/(scot %p src.bowl)/(scot %uv id)
          %agent  (de-task id command)
      ==
    ?.  ?=(%create-bucket -.command)
      %-  emit
      :*  %pass  /deputy/run/(scot %p src.bowl)/(scot %uv id)
          %agent  (de-task id command)
      ==
    ::  %buckets acks a create it goes on to refuse, and says which on its
    ::  request path. listen there first: both cards are local, so the
    ::  watch is in place before the poke runs.
    ::
    =/  =wire  /deputy/bucket/(scot %p src.bowl)/(scot %uv id)
    =.  cor  (emit %pass wire %agent [our.bowl %buckets] %watch /v1/requests)
    (emit %pass wire %agent (de-task id command))
  ::  +de-shelf: how long after a bot sent a command it is still run
  ::
  ::    shorter than the minute the harness waits for an answer, so a
  ::    command it has given up on is not run afterwards.
  ::
  ++  de-shelf  ~s45
  ::  +de-task: a command as the local poke that carries it out
  ::
  ::    groups are made and deleted by the group server's own command, so
  ::    its ack says the work is done. a channel has no such poke: %channels
  ::    acks, keeps the channel and only then asks %channels-server. %notes
  ::    makes a notebook as it takes the poke, then lists it in the group.
  ::    a notebook's and a bucket's requests carry the command's id.
  ::
  ++  de-task
    |=  [=id:v1:sd =command:v1:sd]
    ^-  [dock task:agent:gall]
    ?-  -.command
        %read
      :-  [our.bowl %activity]
      :+  %poke  %activity-action-2
      !>(`action:v10:av`[%read source.command %all ~ &])
    ::
        %adjust
      :-  [our.bowl %activity]
      :+  %poke  %activity-action-2
      !>(`action:v10:av`[%adjust source.command volume.command])
    ::
        %create-group
      :-  [our.bowl %groups]
      :+  %poke  %group-command
      !>(`c-groups:v11:gv`[%create create-group.command])
    ::
        %delete-group
      :-  [our.bowl %groups]
      :+  %poke  %group-command
      !>(`c-groups:v11:gv`[%group flag.command %delete ~])
    ::
        %create-channel
      :-  [our.bowl %channels]
      :+  %poke  %channel-action-2
      !>(`a-channels:v10:chv`[%create create-channel.command])
    ::
        %create-notebook
      :-  [our.bowl %notes]
      :+  %poke  %notes-action-1
      !>  ^-  action:v1:n
      [id %create-group-notebook [title group readers]:command]
    ::
        %create-bucket
      :-  [our.bowl %buckets]
      :+  %poke  %buckets-action-1
      !>  ^-  command:b
      [id %create [name title group readers writers]:command]
    ==
  ::  +de-bar: why a command is refused before any agent is poked, if it is
  ::
  ::    a command that names a group takes only one this ship hosts and
  ::    has. a group hosted elsewhere is not the owner's to change through
  ::    a bot, whatever its seat there, and %channels would keep a channel
  ::    whose group is missing.
  ::
  ::    a channel's name is unique on its host across all its groups, and
  ::    %channels crashes on a name it already has, so a taken name is
  ::    refused in words the bot can act on.
  ::
  ++  de-bar
    |=  =command:v1:sd
    ^-  (unit @t)
    =/  group=(unit flag:gv)
      ?+  -.command  ~
        %delete-group     `flag.command
        %create-channel   `group.create-channel.command
        %create-notebook  `group.command
        %create-bucket    `group.command
      ==
    ?~  group  ~
    =/  who=@t  (scot %p our.bowl)
    ?.  =(p.u.group our.bowl)  `(cat 3 who ' does not host that group')
    ?.  ?&  .^(? %gu (de-scry %groups /$))
            .^(? %gu (de-scry %groups /groups/(scot %p p.u.group)/[q.u.group]))
        ==
      `(cat 3 who ' has no such group')
    ?.  ?=(%create-channel -.command)  ~
    =*  name  name.create-channel.command
    =/  nest=path  /[kind.create-channel.command]/(scot %p our.bowl)/[name]
    =/  has
      |=  [=dude:gall =path]
      ^-  ?
      ?&  .^(? %gu (de-scry dude /$))
          .^(? %gu (de-scry dude path))
      ==
    ?.  ?|  (has %channels (weld /v1 nest))
            (has %channels-server (weld /v0/v-channels nest))
        ==
      ~
    `(rap 3 who ' already has a channel named ' name ~)
  ::  +de-scry: a scry path into a local agent
  ::
  ++  de-scry
    |=  [=dude:gall =path]
    ^-  ^path
    (weld /(scot %p our.bowl)/[dude]/(scot %da now.bowl) path)
  ::  +de-handle-run-sign: the local agent's ack is the command's answer
  ::
  ++  de-handle-run-sign
    |=  [bot=ship =id:v1:sd =sign:agent:gall]
    ^+  cor
    ?.  ?=(%poke-ack -.sign)  cor
    (de-answer bot id ?~(p.sign [%done ~] [%failed u.p.sign]))
  ::  Notes caches the new flag and root on the request path before
  ::  it acks. Forward that receipt before closing the deputy request.
  ::
  ++  de-handle-notebook-sign
    |=  [bot=ship =id:v1:sd =sign:agent:gall]
    ^+  cor
    =/  =wire  /deputy/notebook/(scot %p bot)/(scot %uv id)
    ?-  -.sign
        %poke-ack
      ?^  p.sign  (de-answer bot id %failed u.p.sign)
      ::  The ack confirms creation even if the receipt never arrives.
      =.  cor  (emit %pass wire %agent [our.bowl %notes] %watch /v1/request/(scot %uv id))
      (emit %pass wire %arvo %b %wait (add now.bowl ~s5))
    ::
        %watch-ack
      ?~  p.sign  cor
      =.  cor
        %:  de-fail  %warn  'Notebook Watch Nacked'
            ~['could not listen for the notebook receipt']  u.p.sign
            (de-log-props id 'bot' bot)
        ==
      (de-answer bot id %done ~)
    ::
        %kick  (de-answer bot id %done ~)
        %fact
      ?>  =(%notes-response-1 p.cage.sign)
      =/  res  !<(response:v1:n q.cage.sign)
      ?>  =(id id.res)
      =.  cor  (emit %pass wire %agent [our.bowl %notes] %leave ~)
      =?  cor  ?=(%notebook -.body.res)
        (emit %pass /deputy/response %agent [bot %steward] %poke cage.sign)
      (de-answer bot id %done ~)
    ==
  ::  +de-handle-bucket-sign: %buckets' answer to a bot's bucket
  ::
  ::    the request path carries every local request's answer, so only the
  ::    one with this command's id ends it. a %pending answer is not the
  ::    last. a kick is not followed: the bot reports no answer.
  ::
  ++  de-handle-bucket-sign
    |=  [bot=ship =id:v1:sd =sign:agent:gall]
    ^+  cor
    =/  leave=card
      :*  %pass  /deputy/bucket/(scot %p bot)/(scot %uv id)
          %agent  [our.bowl %buckets]  %leave  ~
      ==
    ?+    -.sign  cor
        %watch-ack
      ?~  p.sign  cor
      %:  de-fail  %warn  'Bucket Watch Nacked'
          ~['could not listen for a bucket\'s answer']  u.p.sign
          (de-log-props id 'bot' bot)
      ==
    ::
        %poke-ack
      ?~  p.sign  cor
      =.  cor  (emit leave)
      (de-answer bot id %failed u.p.sign)
    ::
        %fact
      ?.  =(%buckets-req-response-1 p.cage.sign)  cor
      =+  !<(res=req-response:b q.cage.sign)
      ?.  =(id request-id.res)  cor
      ?:  ?=(%pending -.body.res)  cor
      =.  cor  (emit leave)
      ?.  ?=(%error -.body.res)  (de-answer bot id %done ~)
      (de-answer bot id %failed ~[message.body.res])
    ==
  ::  +de-answer: send a bot the answer to its command
  ::
  ++  de-answer
    |=  [bot=ship =id:v1:sd =result:v1:sd]
    ^+  cor
    =?  cor  ?=(%failed -.result)
      %:  de-fail  %warn  'Command Failed'
          ~['a local agent refused a bot\'s command']  tang.result
          (de-log-props id 'bot' bot)
      ==
    =?  cor  ?=(%refused -.result)
      %:  de-tell  %info  'Command Barred'
          ~['refusing a bot\'s command about a group this ship does not host or have, or a channel name it uses']
          (de-log-props id 'bot' bot)
      ==
    =?  cor  ?=(%expired -.result)
      %:  de-tell  %info  'Command Expired'
          ~['dropping a bot\'s command that arrived too long after it was sent']
          (de-log-props id 'bot' bot)
      ==
    %-  emit
    :*  %pass  /deputy/response
        %agent  [bot %steward]
        %poke  %steward-deputy-response-1
        !>(`response:v1:sd`[id result])
    ==
  --
::  |au-core: automation module
::
++  au-core
  |%
  ::  every automation event carries the same flow, so one PostHog or Loki
  ::  query covers the whole edit loop across owner and bot
  ::
  ++  au-tell
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg extra=log-data:v1:lg]
    ^+  cor
    (log-tell vol event echo ['flow'^s+'steward-automation' extra])
  ++  au-fail
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg =tang extra=log-data:v1:lg]
    ^+  cor
    (log-fail vol event echo tang ['flow'^s+'steward-automation' extra])
  ++  au-log-props
    |=  [rid=request-id:v1:sa key=@t who=ship]
    ^-  log-data:v1:lg
    ~['requestId'^s+(scot %uv rid) key^s+(scot %p who)]
  ::
  ++  au-poke-action
    |=  =action:v1:sa
    ^+  cor
    ?>  =(src.bowl our.bowl)
    ?-  -.action
        %project
      =/  projected  (au-build-task-map tasks.action)
      ::  .old reads absent-as-empty for the diff; .had keeps the
      ::  absent/empty distinction for the no-op and creation checks
      ::
      =/  old  (~(gut by tasks.automation.state) our.bowl *tasks:v1:sa)
      =/  had  (~(has by tasks.automation.state) our.bowl)
      ?:  &(=(projected old) had)  cor
      =.  tasks.automation.state
        (~(put by tasks.automation.state) our.bowl projected)
      ::  entry creation is inexpressible as task deltas: the first
      ::  accepted projection goes out as a full snapshot instead
      ::
      ?.  had  au-give-snapshot
      (au-give-deltas our.bowl old projected)
    ::
        %edit
      ?>  (au-bot-editable bot.action)
      (au-handle-edit request-id.action bot.action edit.action ~)
    ::
        %finalize
      (au-handle-finalize [request-id body]:action)
    ==
  ::
  ++  au-watch-tasks
    ^+  cor
    %+  give  %fact
    :*  ~
        %steward-automation-update-1
        !>(`update:v1:sa`[%tasks tasks.automation.state])
    ==
  ::
  ++  au-give-update
    |=  =update:v1:sa
    ^+  cor
    (give %fact ~[/v1/automation/tasks] %steward-automation-update-1 !>(update))
  ::
  ++  au-give-snapshot
    ^+  cor
    (au-give-update [%tasks tasks.automation.state])
  ::
  ++  au-give-deltas
    |=  [who=ship old=tasks:v1:sa new=tasks:v1:sa]
    ^+  cor
    =.  cor
      =/  entries  ~(tap by new)
      |-  ^+  cor
      ?~  entries  cor
      =?  cor  !=((~(get by old) p.i.entries) `q.i.entries)
        (au-give-update [%set who p.i.entries q.i.entries])
      $(entries t.entries)
    =/  entries  ~(tap by old)
    |-  ^+  cor
    ?~  entries  cor
    =?  cor  !(~(has by new) p.i.entries)
      (au-give-update [%del who p.i.entries])
    $(entries t.entries)
  ::
  ::  the local ship never gets a watch: its entry is written by
  ::  %project, not a subscription. guarding on wex.bowl (not
  ::  trust-set membership) makes a re-poke an idempotent repair
  ::  after a nacked watch without duplicating a live subscription
  ::
  ++  au-trust-bot
    |=  bot=ship
    ^+  cor
    ?:  =(bot our.bowl)  cor
    ?:  (~(has by wex.bowl) [/automation/tasks/(scot %p bot) bot %steward])
      cor
    (emit (au-watch-card bot))
  ::
  ::  the local ship is a set-only no-op: there is never a
  ::  self-subscription and the our entry is %project-owned,
  ::  untouched by trust changes
  ::
  ++  au-untrust-bot
    |=  bot=ship
    ^+  cor
    ?:  =(bot our.bowl)  cor
    =.  cor
      (emit %pass /automation/tasks/(scot %p bot) %agent [bot %steward] %leave ~)
    ?.  (~(has by tasks.automation.state) bot)  cor
    =.  tasks.automation.state  (~(del by tasks.automation.state) bot)
    (au-give-update [%gone bot])
  ::
  ++  au-watch-card
    |=  bot=ship
    ^-  card
    [%pass /automation/tasks/(scot %p bot) %agent [bot %steward] %watch /v1/automation/tasks]
  ::
  ++  au-handle-bot-sign
    |=  [bot=ship =sign:agent:gall]
    ^+  cor
    ?+  -.sign  cor
        %fact
      ::  an unexpected mark on this wire is protocol drift: crash
      ::  loudly rather than drop the fact
      ::
      ?>  ?=(%steward-automation-update-1 p.cage.sign)
      (au-apply-bot-update bot !<(update:v1:sa q.cage.sign))
    ::
    ::  the fresh subscription's snapshot repairs anything missed
    ::  while unsubscribed
    ::
        %kick
      ?.  (~(has in bots.state) bot)  cor
      (emit (au-watch-card bot))
    ::
        %watch-ack
      ?~  p.sign  cor
      %:  au-fail  %error  'Mirror Watch Nacked'
          ~['automation mirror watch nacked']  u.p.sign
          ~['bot'^s+(scot %p bot)]
      ==
    ==
  ::
  ++  au-apply-bot-update
    |=  [bot=ship =update:v1:sa]
    ^+  cor
    ?-  -.update
    ::  a snapshot is the bot's complete statement: replace the bot's
    ::  entry with its entry in the snapshot, deleting ours when the
    ::  snapshot lacks it (wiped-bot repair). content for any other
    ::  ship is ignored — the receiver-side transitive-relay guard
    ::
        %tasks
      =/  theirs  (~(get by tasks.update) bot)
      =/  ours  (~(get by tasks.automation.state) bot)
      ?:  =(theirs ours)  cor
      ?~  theirs
        =.  tasks.automation.state
          (~(del by tasks.automation.state) bot)
        (au-give-update [%gone bot])
      ?~  ours
        =.  tasks.automation.state
          (~(put by tasks.automation.state) bot u.theirs)
        au-give-snapshot
      =.  tasks.automation.state
        (~(put by tasks.automation.state) bot u.theirs)
      (au-give-deltas bot u.ours u.theirs)
    ::
    ::  deltas naming any other ship are ignored (relay guard), and a
    ::  delta never creates an entry: mirroring starts at the first
    ::  snapshot containing the bot
    ::
        %set
      ?.  =(ship.update bot)  cor
      ?~  entry=(~(get by tasks.automation.state) bot)  cor
      =.  tasks.automation.state
        %+  ~(put by tasks.automation.state)  bot
        (~(put by u.entry) id.update task.update)
      (au-give-update [%set bot id.update task.update])
    ::
        %del
      ?.  =(ship.update bot)  cor
      ?~  entry=(~(get by tasks.automation.state) bot)  cor
      ?.  (~(has by u.entry) id.update)  cor
      =.  tasks.automation.state
        %+  ~(put by tasks.automation.state)  bot
        (~(del by u.entry) id.update)
      (au-give-update [%del bot id.update])
    ::
        %gone
      ?.  =(ship.update bot)  cor
      ?.  (~(has by tasks.automation.state) bot)  cor
      =.  tasks.automation.state
        (~(del by tasks.automation.state) bot)
      (au-give-update [%gone bot])
    ==
  ::
  ++  au-peek
    |=  =path
    ^-  (unit (unit cage))
    ?+  path  [~ ~]
        [%v1 %tasks ~]
      ``steward-automation-tasks-1+!>(tasks.automation.state)
    ==
  ::  build the complete replacement before mutating state. a payload
  ::  with a duplicate ID crashes here, leaving the previous projection
  ::  untouched.
  ::
  ++  au-build-task-map
    |=  entries=(list identified-task:v1:sa)
    ^-  tasks:v1:sa
    =/  projected=tasks:v1:sa  *tasks:v1:sa
    |-
    ?~  entries  projected
    =/  entry=identified-task:v1:sa  i.entries
    ?>  ?=(~ (~(get by projected) id.entry))
    %=  $
      entries    t.entries
      projected  (~(put by projected) id.entry task.entry)
    ==
  ::
  ::  edit loop: client → owner → bot → harness, with the response
  ::  walking back the same way. steward never touches the task map on
  ::  an edit; the change becomes visible through the harness's next
  ::  %project. see docs/backend/desk/app/steward.md
  ::
  ++  au-eyre-card
    ^-  card
    [%pass /eyre/steward %arvo %e %connect [~ /steward] %steward]
  ::  the wire carries the wake time, so a stale wake can be told apart
  ::
  ++  au-arm-sweep
    ^+  cor
    =/  at=@da  (add now.bowl ~m5)
    =.  sweep.automation.state  at
    (emit %pass /automation/cleanup/(scot %da at) %arvo %b %wait at)
  ::
  ::  a sweep whose wake has passed was dropped or lost with a crashed
  ::  sweep; one still ahead is live. every trusted bot without a live
  ::  mirror watch is subscribed again, since automation has no retry of
  ::  its own after a nack
  ::
  ++  au-reconcile
    ^+  cor
    =?  cor  (lte sweep.automation.state now.bowl)  au-arm-sweep
    %+  roll  ~(tap in bots.state)
    |=  [bot=ship =_cor]
    (au-trust-bot:au-core:cor bot)
  ::
  ++  au-harness-path  `path`/v1/automation/harness
  ::  the owner edits its own bots: the local ship, or a trusted one
  ::
  ++  au-bot-editable
    |=  bot=ship
    ^-  ?
    |(=(bot our.bowl) (~(has in bots.state) bot))
  ++  au-req-wire
    |=  [bot=ship rid=request-id:v1:sa kind=@ta]
    ^-  wire
    /automation/req/(scot %p bot)/(scot %uv rid)/[kind]
  ++  au-req-path
    |=  [requester=ship rid=request-id:v1:sa]
    ^-  path
    /v1/automation/request/(scot %p requester)/(scot %uv rid)
  ++  au-local-req-path
    |=  rid=request-id:v1:sa
    ^-  path
    /v1/automation/request/(scot %uv rid)
  ::
  ::  owner side
  ::
  ::  watch the bot's per-request path first so the response cannot be
  ::  missed, then poke the command, then arm the pending wake. the
  ::  owner always pokes the bot; gall loops the poke back when the bot
  ::  is this ship
  ::
  ::    both entry points land here, so the retry guard lives here: a
  ::    second watch on a live wire crashes the poke, and a second command
  ::    applies the edit twice. the HTTP handler answers a retried id from
  ::    its record before calling; a client on the action path is watching
  ::    the per-request path, which replays a stored result on subscribe
  ::
  ++  au-handle-edit
    |=  [rid=request-id:v1:sa bot=ship =edit:v1:sa http-id=(unit @ta)]
    ^+  cor
    ?:  (~(has by requests.automation.state) rid)
      %:  au-tell  %info  'Edit Duplicate'
          ~['request id already in flight, not relaying again']
          (au-log-props rid 'bot' bot)
      ==
    =.  requests.automation.state
      %+  ~(put by requests.automation.state)  rid
      [rid bot http-id %sending ~ ~ |]
    =.  cor
      %:  au-tell  %dbug  'Edit Relayed'
          ~['relaying edit to bot']
          (au-log-props rid 'bot' bot)
      ==
    =.  cor
      %-  emit
      :*  %pass  (au-req-wire bot rid %watch)
          %agent  [bot %steward]
          %watch  (au-req-path our.bowl rid)
      ==
    =.  cor
      %-  emit
      :*  %pass  (au-req-wire bot rid %poke)
          %agent  [bot %steward]
          %poke  %steward-automation-command-1
          !>(`c-automation:v1:sa`[%edit rid edit])
      ==
    %-  emit
    [%pass (au-req-wire bot rid %wake) %arvo %b %wait (add now.bowl ~s20)]
  ::
  ++  au-leave-req
    |=  [bot=ship rid=request-id:v1:sa]
    ^+  cor
    (emit %pass (au-req-wire bot rid %watch) %agent [bot %steward] %leave ~)
  ::
  ++  au-handle-req-watch-sign
    |=  [bot=ship rid=request-id:v1:sa =sign:agent:gall]
    ^+  cor
    ?+  -.sign  cor
        %watch-ack
      ?~  p.sign  cor
      (au-finalize-request rid [%error %not-authorized u.p.sign])
    ::
        %fact
      ?>  ?=(%steward-automation-response-1 p.cage.sign)
      =+  !<(=response:v1:sa q.cage.sign)
      ?.  =(id.response rid)  cor
      =.  cor  (au-finalize-request rid body.response)
      (au-leave-req bot rid)
    ==
  ::
  ++  au-handle-req-poke-sign
    |=  [bot=ship rid=request-id:v1:sa =sign:agent:gall]
    ^+  cor
    ?.  ?=(%poke-ack -.sign)  cor
    ?~  req=(~(get by requests.automation.state) rid)  cor
    ?~  p.sign
      ::  a wake that already stored %pending reads its status from the
      ::  result, so refresh that too or a poller reads %sending forever
      ::
      =/  next  u.req(poke-status %acked)
      =?  result.next  ?=([~ %pending *] result.next)  `[%pending %acked]
      =.  requests.automation.state
        (~(put by requests.automation.state) rid next)
      cor
    =.  requests.automation.state
      (~(put by requests.automation.state) rid u.req(poke-status %nacked))
    =.  cor  (au-finalize-request rid [%error %unknown u.p.sign])
    (au-leave-req bot rid)
  ::
  ::  store the terminal body, fact it on the client's per-request path,
  ::  and complete a held HTTP request exactly once
  ::
  ++  au-finalize-request
    |=  [rid=request-id:v1:sa body=response-body:v1:sa]
    ^+  cor
    ?~  req=(~(get by requests.automation.state) rid)  cor
    =/  =response:v1:sa  [rid body]
    =.  cor  (au-report-result rid bot.u.req body)
    =.  requests.automation.state
      %+  ~(put by requests.automation.state)  rid
      u.req(http-id ~, result `body, final-at `now.bowl)
    =.  cor
      %-  give
      [%fact ~[(au-local-req-path rid)] %steward-automation-response-1 !>(response)]
    ?~  http-id.u.req  cor
    (au-give-http-response u.http-id.u.req response)
  ::  +au-report-result: one report per settled edit. only a fault is a
  ::  %fail: harness-offline is the bot telling us its plugin is down, and
  ::  invalid or not-found is the client's own input coming back
  ::
  ++  au-report-result
    |=  [rid=request-id:v1:sa bot=ship body=response-body:v1:sa]
    ^+  cor
    =/  props  (au-log-props rid 'bot' bot)
    ?.  ?=(%error -.body)
      (au-tell %dbug 'Edit Settled' ~['edit settled'] props)
    =/  vol=?(%info %warn %error)
      ?+  type.body        %warn
        %harness-offline   %info
        %not-authorized    %error
        %harness-error     %error
        %unknown           %error
      ==
    =.  props  ['errorType'^s+type.body props]
    =/  =echo:v1:lg  ~[(cat 3 'edit failed: ' type.body)]
    ?:  ?=(%error vol)
      (au-fail %error 'Edit Failed' echo message.body props)
    (au-tell vol 'Edit Failed' echo props)
  ::
  ::  the pending wake: close a held HTTP request with %pending and keep
  ::  the record for the late answer. a request already terminal is
  ::  untouched. final-at is stamped so a never-answered request ages
  ::  out in au-cleanup
  ::
  ++  au-finalize-pending
    |=  rid=request-id:v1:sa
    ^+  cor
    ?~  req=(~(get by requests.automation.state) rid)  cor
    ?:  ?=(^ result.u.req)  cor
    =/  body=response-body:v1:sa  [%pending poke-status.u.req]
    =/  =response:v1:sa  [rid body]
    =.  cor
      %:  au-tell  %dbug  'Edit Pending'
          ~['pending wake fired before the bot answered']
          (au-log-props rid 'bot' bot.u.req)
      ==
    =.  requests.automation.state
      %+  ~(put by requests.automation.state)  rid
      u.req(http-id ~, result `body, final-at `now.bowl)
    =.  cor
      %-  give
      [%fact ~[(au-local-req-path rid)] %steward-automation-response-1 !>(response)]
    ?~  http-id.u.req  cor
    (au-give-http-response u.http-id.u.req response)
  ::
  ::  a client subscribing after the result landed gets it immediately
  ::
  ++  au-watch-local-request
    |=  rid=request-id:v1:sa
    ^+  cor
    ?~  req=(~(get by requests.automation.state) rid)  cor
    ?~  result.u.req  cor
    %-  give
    [%fact ~ %steward-automation-response-1 !>(`response:v1:sa`[rid u.result.u.req])]
  ::
  ::  bot side
  ::
  ++  au-harness-online
    ^-  ?
    %+  lien  ~(val by sup.bowl)
    |=  [=ship =path]
    &(=(ship our.bowl) =(path au-harness-path))
  ::
  ::  an accepted command is handed to the harness when one is
  ::  subscribed, and refused at once when none is. the pending record
  ::  carries no deadline: a late answer still completes the request
  ::
  ++  au-poke-command
    |=  =c-automation:v1:sa
    ^+  cor
    ::  narrow a local, not the state field: narrowing .owner in place
    ::  would retype the core and fight the +cor assignments below
    ::
    =/  own  owner.state
    ?>  ?&(?=(^ own) =(src.bowl u.own))
    ?-  -.c-automation
        %edit
      =*  rid  request-id.c-automation
      ?.  au-harness-online
        =.  cor
          %:  au-tell  %info  'Command Refused'
              ~['no harness subscribed, refusing edit']
              (au-log-props rid 'requester' src.bowl)
          ==
        (au-give-response src.bowl [rid %error %harness-offline ~])
      =.  pending.automation.state
        %+  ~(put by pending.automation.state)  rid
        [rid src.bowl edit.c-automation now.bowl]
      =.  cor
        %:  au-tell  %dbug  'Command Dispatched'
            ~['handing edit to the harness']
            (au-log-props rid 'requester' src.bowl)
        ==
      (au-give-dispatch ~[au-harness-path] [rid edit.c-automation])
    ==
  ::
  ++  au-give-dispatch
    |=  [paths=(list path) =dispatch:v1:sa]
    ^+  cor
    (give %fact paths %steward-automation-dispatch-1 !>(dispatch))
  ::
  ++  au-give-response
    |=  [requester=ship =response:v1:sa]
    ^+  cor
    %-  give
    :*  %fact  ~[(au-req-path requester id.response)]
        %steward-automation-response-1  !>(response)
    ==
  ::
  ::  a finalize for an id no longer pending is ignored
  ::
  ++  au-handle-finalize
    |=  [rid=request-id:v1:sa body=response-body:v1:sa]
    ^+  cor
    ?~  pen=(~(get by pending.automation.state) rid)
      %:  au-tell  %dbug  'Finalize Unknown'
          ~['finalize names no pending command']
          ~['requestId'^s+(scot %uv rid)]
      ==
    =.  pending.automation.state  (~(del by pending.automation.state) rid)
    (au-give-response requester.u.pen [rid body])
  ::
  ::  A restored command can predate the configured owner. Only replay
  ::  that owner's commands, oldest first.
  ::
  ++  au-watch-harness
    ^+  cor
    =/  entries=(list pending-command:v1:sa)
      %+  sort  ~(val by pending.automation.state)
      |=([a=pending-command:v1:sa b=pending-command:v1:sa] (lth sent-at.a sent-at.b))
    |-  ^+  cor
    ?~  entries  cor
    =.  cor
      ?.  =(`requester.i.entries owner.state)
        (au-handle-finalize id.i.entries [%error %not-authorized ~])
      (au-give-dispatch ~ [id edit]:i.entries)
    $(entries t.entries)
  ::
  ::  sweep: terminal records go once fetched or after a day; a pending
  ::  result and a pending command each live an hour; a record with no
  ::  result yet is left for its wake
  ::
  ++  au-cleanup
    ^+  cor
    ::  a request that aged out still holding a %pending result was never
    ::  answered by the bot: the client asked for something and nothing
    ::  ever came back, so it is the one sweep case worth reporting
    ::
    =/  stranded
      %+  skim  ~(val by requests.automation.state)
      |=  req=incoming-request:v1:sa
      ?&  ?=([~ %pending *] result.req)
          ?=(^ final-at.req)
          (gte now.bowl u.final-at.req)
          (gth (sub now.bowl u.final-at.req) ~h1)
      ==
    =.  cor
      |-  ^+  cor
      ?~  stranded  cor
      =.  cor
        %:  au-tell  %warn  'Request Expired'
            ~['request expired without an answer']
            (au-log-props id.i.stranded 'bot' bot.i.stranded)
        ==
      $(stranded t.stranded)
    =.  requests.automation.state
      %-  ~(rep by requests.automation.state)
      |=  [[id=request-id:v1:sa req=incoming-request:v1:sa] out=requests:v1:sa]
      ?~  final-at.req  (~(put by out) id req)
      ?:  (lth now.bowl u.final-at.req)  (~(put by out) id req)
      =/  age  (sub now.bowl u.final-at.req)
      ?:  ?=([~ %pending *] result.req)
        ?:((gth age ~h1) out (~(put by out) id req))
      ?:  |(fetched.req (gth age ~d1))  out
      (~(put by out) id req)
    ::  a command the harness never answered is closed out to its
    ::  requester as harness-offline, so the owner's record finalizes
    ::  instead of ageing out as pending
    ::
    =/  expired
      |=  pen=pending-command:v1:sa
      &((gte now.bowl sent-at.pen) (gth (sub now.bowl sent-at.pen) ~h1))
    =/  dropped  (skim ~(val by pending.automation.state) expired)
    =.  cor
      |-  ^+  cor
      ?~  dropped  cor
      =.  cor
        %:  au-tell  %warn  'Command Expired'
            ~['command expired without a harness answer']
            (au-log-props id.i.dropped 'requester' requester.i.dropped)
        ==
      =.  cor
        (au-give-response requester.i.dropped [id.i.dropped %error %harness-offline ~])
      $(dropped t.dropped)
    =.  pending.automation.state
      %-  ~(rep by pending.automation.state)
      |=  [[id=request-id:v1:sa pen=pending-command:v1:sa] out=pending:v1:sa]
      ?:  (expired pen)  out
      (~(put by out) id pen)
    au-arm-sweep
  ::
  ::  HTTP surface on the owner ship, bound at /steward. only a session
  ::  logged in as us reaches it (see the %handle-http-request poke), so
  ::  a request id is not a capability and GET is gated like POST
  ::
  ++  au-handle-http
    |=  [eyre-id=@ta =inbound-request:eyre]
    ^+  cor
    =/  =request-line:server
      (parse-request-line:server url.request.inbound-request)
    =*  site  site.request-line
    =*  ext   ext.request-line
    =/  method=@tas  method.request.inbound-request
    ?:  ?&  =(%'POST' method)
            !(json-request inbound-request)
        ==
      (au-http-error eyre-id 415 'content-type must be application/json')
    ?:  =(site ~[%steward %~.~ %v1 %automation])
      ?.  =(%'POST' method)  (au-http-error eyre-id 405 'method not allowed')
      (au-handle-http-edit eyre-id inbound-request)
    ?:  =(site ~[%steward %~.~ %v1 %automation %tasks])
      ?.  =(%'GET' method)  (au-http-error eyre-id 405 'method not allowed')
      %^  au-give-http  eyre-id  200
      ['application/json' (en:json:html (ship-tasks:enjs:aj tasks.automation.state))]
    ?:  ?=([%steward %~.~ %v1 %automation %request @ ~] site)
      ?.  =(%'GET' method)  (au-http-error eyre-id 405 'method not allowed')
      ::  a @uv carries dots; apat split its last dot-group off as a
      ::  file extension, so glue it back before parsing
      ::
      =/  rid-knot=@t
        ?~  ext  i.t.t.t.t.t.site
        (rap 3 i.t.t.t.t.t.site '.' u.ext ~)
      (au-handle-http-get-request eyre-id rid-knot)
    ::  the harness answers a dispatch here (bot side): the reply is the
    ::  acknowledgement a channel poke never gives it
    ::
    ?:  =(site ~[%steward %~.~ %v1 %automation %finalize])
      ?.  =(%'POST' method)  (au-http-error eyre-id 405 'method not allowed')
      (au-handle-http-finalize eyre-id inbound-request)
    (au-http-error eyre-id 404 'not found')
  ::
  ::  POST body: { requestId?, bot, action }. malformed input is a 400,
  ::  never a crash. a client-supplied id is honored when it parses;
  ::  otherwise one is minted and rides back in the envelope. the record
  ::  is registered with the eyre id so the request is held open
  ::
  ++  au-handle-http-edit
    |=  [eyre-id=@ta =inbound-request:eyre]
    ^+  cor
    ?~  body.request.inbound-request
      (au-http-error eyre-id 400 'missing body')
    ?~  jon=(de:json:html q.u.body.request.inbound-request)
      (au-http-error eyre-id 400 'invalid json')
    ?.  ?=([%o *] u.jon)
      (au-http-error eyre-id 400 'body must be a json object')
    =/  bot-j=(unit json)  (~(get by p.u.jon) 'bot')
    ?.  ?&(?=(^ bot-j) ?=([%s *] u.bot-j))
      (au-http-error eyre-id 400 'missing `bot` field')
    =/  bot-res=(each ship tang)  (mule |.((slav %p p.u.bot-j)))
    ?:  ?=(%| -.bot-res)
      (au-http-error eyre-id 400 'malformed bot')
    ?~  act-j=(~(get by p.u.jon) 'action')
      (au-http-error eyre-id 400 'missing `action` field')
    =/  edit-res=(each edit:v1:sa tang)  (mule |.((edit:dejs:aj u.act-j)))
    ?:  ?=(%| -.edit-res)
      (au-http-error eyre-id 400 'malformed action')
    ::  a well-formed body is authorized last, so malformed input stays 400
    ::
    ?.  (au-bot-editable p.bot-res)
      (au-http-error eyre-id 403 'bot is not trusted')
    =/  rid=request-id:v1:sa
      =/  rj=(unit json)  (~(get by p.u.jon) 'requestId')
      ?.  ?&(?=(^ rj) ?=([%s *] u.rj))
        `@uv`eny.bowl
      =/  parsed=(each @uv tang)  (mule |.((slav %uv p.u.rj)))
      ?:(?=(%& -.parsed) p.parsed `@uv`eny.bowl)
    ::  a retried id is answered from its record and never re-dispatched:
    ::  a second watch on the same wire would crash the poke, and a second
    ::  command would apply the edit twice
    ::
    =/  existing  (~(get by requests.automation.state) rid)
    ?^  existing
      %+  au-give-http-response  eyre-id
      ?~  result.u.existing  [rid %pending poke-status.u.existing]
      [rid u.result.u.existing]
    (au-handle-edit rid p.bot-res p.edit-res `eyre-id)
  ::
  ::  POST body: the response JSON, { requestId, body }. answers
  ::  { requestId, finalized }, with finalized false for an id no longer
  ::  pending, so a retry after a lost reply is harmless
  ::
  ++  au-handle-http-finalize
    |=  [eyre-id=@ta =inbound-request:eyre]
    ^+  cor
    ?~  body.request.inbound-request
      (au-http-error eyre-id 400 'missing body')
    ?~  jon=(de:json:html q.u.body.request.inbound-request)
      (au-http-error eyre-id 400 'invalid json')
    =/  parsed=(each response:v1:sa tang)
      %-  mule  |.
      %.  u.jon
      (ot:dejs:format 'requestId'^request-id:dejs:aj body+response-body:dejs:aj ~)
    ?:  ?=(%| -.parsed)
      (au-http-error eyre-id 400 'malformed response')
    =/  finalized  (~(has by pending.automation.state) id.p.parsed)
    =.  cor  (au-handle-finalize id.p.parsed body.p.parsed)
    %^  au-give-http  eyre-id  200
    :-  'application/json'
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['requestId' (request-id:enjs:aj id.p.parsed)]
        ['finalized' b+finalized]
    ==
  ::
  ++  au-handle-http-get-request
    |=  [eyre-id=@ta rid-knot=@t]
    ^+  cor
    =/  parsed=(each @uv tang)  (mule |.((slav %uv rid-knot)))
    ?:  ?=(%| -.parsed)
      (au-http-error eyre-id 400 'malformed request id')
    ?~  req=(~(get by requests.automation.state) p.parsed)
      (au-http-error eyre-id 404 'request not found')
    =/  body=response-body:v1:sa
      ?~  result.u.req  [%pending poke-status.u.req]
      u.result.u.req
    ::  only a terminal body counts as fetched; a poller that saw %pending
    ::  must still find the late result before the sweep evicts it
    ::
    =?  requests.automation.state  !?=(%pending -.body)
      (~(put by requests.automation.state) p.parsed u.req(fetched &))
    (au-give-http-response eyre-id [p.parsed body])
  ::
  ++  au-give-http
    |=  [eyre-id=@ta code=@ud ct=@t body=@t]
    ^+  cor
    =/  paths=(list path)  ~[/http-response/[eyre-id]]
    =/  header=response-header:http  [code ~[['content-type' ct]]]
    =.  cor  (give %fact paths %http-response-header !>(header))
    =/  data=(unit octs)  `(as-octs:mimes:html body)
    =.  cor  (give %fact paths %http-response-data !>(data))
    (give %kick paths ~)
  ::
  ++  au-http-error
    |=  [eyre-id=@ta code=@ud message=@t]
    ^+  cor
    =.  cor
      %:  au-tell  %info  'HTTP Error'
          ~[(cat 3 'http error: ' message)]
          ~['status'^n+(scot %ud code) 'detail'^s+message]
      ==
    (au-give-http eyre-id code 'text/plain' message)
  ::
  ++  au-give-http-response
    |=  [eyre-id=@ta =response:v1:sa]
    ^+  cor
    %^  au-give-http  eyre-id  200
    ['application/json' (en:json:html (response:enjs:aj response))]
  --
::  |po-core: prompt-file projection module
::
++  po-core
  |%
  ++  po-tell
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg extra=log-data:v1:lg]
    ^+  cor
    (log-tell vol event echo ['flow'^s+'steward-prompts' extra])
  ++  po-fail
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg =tang extra=log-data:v1:lg]
    ^+  cor
    (log-fail vol event echo tang ['flow'^s+'steward-prompts' extra])
  ++  po-log-props
    |=  [rid=request-id:v1:sp key=@t who=ship]
    ^-  log-data:v1:lg
    ~['requestId'^s+(scot %uv rid) key^s+(scot %p who)]
  ::
  ::  the six prompt files whose contents are Tlon's, and MEMORY.md, which
  ::  Tlon seeds and the bot grows. served at /x/v1/prompts/names so a
  ::  harness can ask before it projects: a name off this list fails the
  ::  whole projection, and a harness newer than its desk must leave it out
  ::
  ++  po-prompt-names
    ^~
    %-  silt
    ^-  (list @t)
    :~  'AGENTS.md'
        'SOUL.md'
        'TOOLS.md'
        'IDENTITY.md'
        'USER.md'
        'BOOTSTRAP.md'
        'MEMORY.md'
    ==
  ::
  ++  po-valid-edit
    |=  =edit:v1:sp
    ^-  ?
    ?&  (lte (met 3 text.edit) 65.536)
        (~(has in po-prompt-names) name.edit)
    ==
  ::
  ::  every file allowlisted and within the per-file cap. with fixed set of
  ::  names that also bounds the whole map, so there is no separate total
  ::  cap
  ::
  ++  po-valid-files
    |=  files=prompts:v1:sp
    ^-  ?
    %+  levy  ~(tap by files)
    |=  [name=@t text=@t]
    (po-valid-edit [%set name text])
  ::
  ++  po-poke-action
    |=  =action:v1:sp
    ^+  cor
    ?>  =(src.bowl our.bowl)
    ?-  -.action
        %project
      ?>  (po-valid-files prompts.action)
      (po-project prompts.action)
    ::
        %edit
      ?>  (po-bot-editable bot.action)
      (po-handle-edit [request-id bot edit]:action)
    ::
        %finalize
      (po-handle-finalize [request-id body]:action)
    ==
  ::
  ::  +po-project: store a validated projection of the local workspace.
  ::  callers validate first: the poke crashes on invalid input, the HTTP
  ::  route answers 400
  ::
  ++  po-project
    |=  projected=prompts:v1:sp
    ^+  cor
    ::  .old reads absent-as-empty for the diff; .had keeps the
    ::  absent/empty distinction for the no-op and creation checks
    ::
    =/  old  (~(gut by files.prompts.state) our.bowl *prompts:v1:sp)
    =/  had  (~(has by files.prompts.state) our.bowl)
    ?:  &(=(projected old) had)  cor
    =.  files.prompts.state
      (~(put by files.prompts.state) our.bowl projected)
    ::  entry creation is inexpressible as file deltas: the first
    ::  accepted projection goes out as a full snapshot instead
    ::
    ?.  had  po-give-snapshot
    (po-give-deltas our.bowl old projected)
  ::
  ++  po-watch-files
    ^+  cor
    %+  give  %fact
    :*  ~
        %steward-prompts-update-1
        !>(`update:v1:sp`[%files files.prompts.state])
    ==
  ::
  ++  po-give-update
    |=  =update:v1:sp
    ^+  cor
    (give %fact ~[/v1/prompts/files] %steward-prompts-update-1 !>(update))
  ::
  ++  po-give-snapshot
    ^+  cor
    (po-give-update [%files files.prompts.state])
  ::
  ++  po-give-deltas
    |=  [who=ship old=prompts:v1:sp new=prompts:v1:sp]
    ^+  cor
    =.  cor
      =/  entries  ~(tap by new)
      |-  ^+  cor
      ?~  entries  cor
      =?  cor  !=((~(get by old) p.i.entries) `q.i.entries)
        (po-give-update [%set who p.i.entries q.i.entries])
      $(entries t.entries)
    =/  entries  ~(tap by old)
    |-  ^+  cor
    ?~  entries  cor
    =?  cor  !(~(has by new) p.i.entries)
      (po-give-update [%del who p.i.entries])
    $(entries t.entries)
  ::
  ::  the local ship never gets a watch: its entry is written by
  ::  %project, not a subscription. guarding on wex.bowl (not
  ::  trust-set membership) makes a re-poke an idempotent repair
  ::  after a nacked watch without duplicating a live subscription
  ::
  ++  po-trust-bot
    |=  bot=ship
    ^+  cor
    ?:  =(bot our.bowl)  cor
    ?:  (~(has by wex.bowl) [/prompts/files/(scot %p bot) bot %steward])
      cor
    (emit (po-watch-card bot))
  ::
  ::  the local ship is a set-only no-op: there is never a
  ::  self-subscription and the our entry is %project-owned,
  ::  untouched by trust changes
  ::
  ++  po-untrust-bot
    |=  bot=ship
    ^+  cor
    ?:  =(bot our.bowl)  cor
    =.  cor
      (emit %pass /prompts/files/(scot %p bot) %agent [bot %steward] %leave ~)
    =.  rewatch.prompts.state  (~(del by rewatch.prompts.state) bot)
    ?.  (~(has by files.prompts.state) bot)  cor
    =.  files.prompts.state  (~(del by files.prompts.state) bot)
    (po-give-update [%gone bot])
  ::
  ::  the wire carries the wake time and .rewatch the one armed last, so a
  ::  re-poked %trust-bot or a re-trust cannot leave two retry chains
  ::  running
  ::
  ++  po-arm-rewatch
    |=  bot=ship
    ^+  cor
    =/  attempt=@ud
      +(attempt:(~(gut by rewatch.prompts.state) bot [attempt=0 wake=*@da]))
    =/  wake=@da  (add now.bowl (rewatch-delay attempt))
    =.  rewatch.prompts.state
      (~(put by rewatch.prompts.state) bot [attempt wake])
    (emit %pass /prompts/rewatch/(scot %p bot)/(scot %da wake) %arvo %b %wait wake)
  ::
  ++  po-rewatch
    |=  [bot=ship wake=@da]
    ^+  cor
    ?~  retry=(~(get by rewatch.prompts.state) bot)  cor
    ?.  =(wake wake.u.retry)  cor
    (po-trust-bot bot)
  ::
  ++  po-watch-card
    |=  bot=ship
    ^-  card
    [%pass /prompts/files/(scot %p bot) %agent [bot %steward] %watch /v1/prompts/files]
  ::
  ++  po-handle-bot-sign
    |=  [bot=ship =sign:agent:gall]
    ^+  cor
    ?+  -.sign  cor
        %fact
      ::  an unexpected mark on this wire is protocol drift: crash
      ::  loudly rather than drop the fact
      ::
      ?>  ?=(%steward-prompts-update-1 p.cage.sign)
      (po-apply-bot-update bot !<(update:v1:sp q.cage.sign))
    ::
    ::  the fresh subscription's snapshot repairs anything missed
    ::  while unsubscribed
    ::
        %kick
      ?.  (~(has in bots.state) bot)  cor
      (emit (po-watch-card bot))
    ::
    ::  a nacked watch is retried on a backoff while the bot stays
    ::  trusted. the common cause is an upgrade race: this ship reached the
    ::  prompts module before the bot did, so the bot's %steward has no
    ::  files path yet, and gall drops a nacked wire for good. the last
    ::  good projection is kept meanwhile rather than wiped
    ::
        %watch-ack
      ?~  p.sign
        =.  rewatch.prompts.state  (~(del by rewatch.prompts.state) bot)
        cor
      ::  expected during a rollout and repeated on every retry, so %info;
      ::  a %fail all the same, since the nack's trace is what says why
      ::
      =.  cor
        %:  po-fail  %info  'Mirror Watch Nacked'
            ~['prompts mirror watch nacked']  u.p.sign
            ~['bot'^s+(scot %p bot)]
        ==
      ?.  (~(has in bots.state) bot)  cor
      (po-arm-rewatch bot)
    ==
  ::
  ::  content this ship's allowlist or size cap rejects is dropped and the
  ::  mirror kept as it was. crashing instead would leave and kick the
  ::  watch, and the immediate re-watch would replay the same snapshot:
  ::  a loop on every owner older than its bot, the first time a release
  ::  widens either limit
  ::
  ++  po-reject-fact
    |=  [bot=ship kind=@tas]
    ^+  cor
    %:  po-tell  %warn  'Mirror Fact Rejected'
        ~['prompts mirror fact rejected: unsupported file or oversized text']
        ~['bot'^s+(scot %p bot) 'update'^s+kind]
    ==
  ::
  ++  po-apply-bot-update
    |=  [bot=ship =update:v1:sp]
    ^+  cor
    ?.  (~(has in bots.state) bot)  cor
    ?-  -.update
    ::  a snapshot is the bot's complete statement: replace the bot's
    ::  entry with its entry in the snapshot, deleting ours when the
    ::  snapshot lacks it (wiped-bot repair). content for any other
    ::  ship is ignored — the receiver-side transitive-relay guard
    ::
        %files
      =/  theirs  (~(get by files.update) bot)
      =/  ours  (~(get by files.prompts.state) bot)
      ?:  =(theirs ours)  cor
      ?~  theirs
        =.  files.prompts.state
          (~(del by files.prompts.state) bot)
        (po-give-update [%gone bot])
      ?.  (po-valid-files u.theirs)  (po-reject-fact bot %files)
      ?~  ours
        =.  files.prompts.state
          (~(put by files.prompts.state) bot u.theirs)
        po-give-snapshot
      =.  files.prompts.state
        (~(put by files.prompts.state) bot u.theirs)
      (po-give-deltas bot u.ours u.theirs)
    ::
    ::  deltas naming any other ship are ignored (relay guard), and a
    ::  delta never creates an entry: mirroring starts at the first
    ::  snapshot containing the bot
    ::
        %set
      ?.  =(ship.update bot)  cor
      ?~  entry=(~(get by files.prompts.state) bot)  cor
      ?.  (po-valid-edit [%set name text]:update)  (po-reject-fact bot %set)
      =/  next  (~(put by u.entry) name.update text.update)
      ?:  =(next u.entry)  cor
      =.  files.prompts.state
        (~(put by files.prompts.state) bot next)
      (po-give-update [%set bot name.update text.update])
    ::
        %del
      ?.  =(ship.update bot)  cor
      ?~  entry=(~(get by files.prompts.state) bot)  cor
      ?.  (~(has by u.entry) name.update)  cor
      =.  files.prompts.state
        %+  ~(put by files.prompts.state)  bot
        (~(del by u.entry) name.update)
      (po-give-update [%del bot name.update])
    ::
        %gone
      ?.  =(ship.update bot)  cor
      ?.  (~(has by files.prompts.state) bot)  cor
      =.  files.prompts.state
        (~(del by files.prompts.state) bot)
      (po-give-update [%gone bot])
    ==
  ::
  ++  po-peek
    |=  =path
    ^-  (unit (unit cage))
    ?+  path  [~ ~]
        [%v1 %files ~]
      ``steward-prompts-files-1+!>(files.prompts.state)
        [%v1 %names ~]
      ``steward-prompts-names-1+!>(po-prompt-names)
    ==
  ::  edit loop: client → owner → bot → harness, with the response
  ::  walking back the same way. steward never touches the file map on
  ::  an edit; the change becomes visible through the harness's next
  ::  %project. see docs/backend/desk/app/steward.md
  ::
  ++  po-arm-sweep
    ^+  cor
    =/  at=@da  (add now.bowl ~m5)
    =.  sweep.prompts.state  at
    (emit %pass /prompts/cleanup/(scot %da at) %arvo %b %wait at)
  ::
  ::  as +au-reconcile, with one exception: a bot whose watch was nacked
  ::  has no wire until its retry wakes. a retry still ahead will
  ::  re-watch it; one whose wake has passed was dropped, so watch now
  ::  and let a further nack arm the next retry. this also subscribes the
  ::  trusted set on the upgrade into %5
  ::
  ++  po-reconcile
    ^+  cor
    =?  cor  (lte sweep.prompts.state now.bowl)  po-arm-sweep
    %+  roll  ~(tap in bots.state)
    |=  [bot=ship =_cor]
    =/  retry  (~(get by rewatch.prompts.state.cor) bot)
    ?:  &(?=(^ retry) (gth wake.u.retry now.bowl))  cor
    (po-trust-bot:po-core:cor bot)
  ::
  ::  for a load after which this ship accepts more than it did. kick the
  ::  local harness feed: a harness reads the names scry only when it
  ::  projects, and its watch survives a load, so its re-watch is what
  ::  projects the workspace again under the wider allowlist. then leave
  ::  and re-watch every live mirror, so each bot replays its snapshot: a
  ::  snapshot dropped under the old rules left no entry, and no delta
  ::  creates one. a mirror with no wire is +po-reconcile's
  ::
  ++  po-refresh-prompts
    ^+  cor
    =.  cor  (give %kick ~[po-harness-path] ~)
    %+  roll  ~(tap in bots.state)
    |=  [bot=ship =_cor]
    ?:  =(bot our.bowl)  cor
    =/  =wire  /prompts/files/(scot %p bot)
    ?.  (~(has by wex.bowl) [wire bot %steward])  cor
    =.  cor  (emit:cor %pass wire %agent [bot %steward] %leave ~)
    (emit:cor (po-watch-card:po-core:cor bot))
  ::
  ::  an edit may only be relayed to a bot this ship manages: the local
  ::  ship, or one in the trusted set. without this a client could drive
  ::  a workspace edit on any ship that names us as its owner
  ::
  ++  po-bot-editable
    |=  bot=ship
    ^-  ?
    |(=(bot our.bowl) (~(has in bots.state) bot))
  ::
  ++  po-harness-path  `path`/v1/prompts/harness
  ++  po-req-wire
    |=  [bot=ship rid=request-id:v1:sp kind=@ta]
    ^-  wire
    /prompts/req/(scot %p bot)/(scot %uv rid)/[kind]
  ++  po-req-path
    |=  [requester=ship rid=request-id:v1:sp]
    ^-  path
    /v1/prompts/request/(scot %p requester)/(scot %uv rid)
  ++  po-local-req-path
    |=  rid=request-id:v1:sp
    ^-  path
    /v1/prompts/request/(scot %uv rid)
  ::
  ::  owner side
  ::
  ::  watch the bot's per-request path, poke the command, then arm the
  ::  pending wake. the watch and the poke travel on different wires, so
  ::  the command can arrive first; the bot stores its answer and replays
  ::  it to the watch. the owner always pokes the bot; gall loops the poke
  ::  back when the bot is this ship
  ::
  ++  po-handle-edit
    |=  [rid=request-id:v1:sp bot=ship =edit:v1:sp]
    ^+  cor
    ?>  (po-valid-edit edit)
    ?^  old=(~(get by requests.prompts.state) rid)
      ?>  =([bot edit] [bot edit]:u.old)
      cor
    =.  requests.prompts.state
      %+  ~(put by requests.prompts.state)  rid
      [rid bot edit ~ %sending ~ ~ |]
    (po-send-edit rid bot edit)
  ::
  ++  po-send-edit
    |=  [rid=request-id:v1:sp bot=ship =edit:v1:sp]
    ^+  cor
    =.  cor
      %-  emit
      :*  %pass  (po-req-wire bot rid %watch)
          %agent  [bot %steward]
          %watch  (po-req-path our.bowl rid)
      ==
    =.  cor
      %-  emit
      :*  %pass  (po-req-wire bot rid %poke)
          %agent  [bot %steward]
          %poke  %steward-prompts-command-1
          !>(`c-prompts:v1:sp`[%edit rid edit])
      ==
    %-  emit
    [%pass (po-req-wire bot rid %wake) %arvo %b %wait (add now.bowl ~s20)]
  ::
  ++  po-leave-req
    |=  [bot=ship rid=request-id:v1:sp]
    ^+  cor
    (emit %pass (po-req-wire bot rid %watch) %agent [bot %steward] %leave ~)
  ::
  ++  po-handle-req-watch-sign
    |=  [bot=ship rid=request-id:v1:sp =sign:agent:gall]
    ^+  cor
    ?~  req=(~(get by requests.prompts.state) rid)  cor
    ?.  =(bot bot.u.req)  cor
    ?+  -.sign  cor
        %watch-ack
      ?~  p.sign  cor
      (po-finalize-request rid [%error %not-authorized u.p.sign])
    ::
    ::  a kick with the edit still in flight would leave the response with
    ::  no subscriber, and the record would then age out as %pending even
    ::  though the bot answered. re-watch; a result the bot already stored
    ::  is replayed to the fresh subscription. a terminal record is left
    ::  alone: every path that finalizes one also leaves the subscription,
    ::  so this only guards a future path that does not. nor is a bot this
    ::  ship stopped managing watched again: an untrust leaves an edit
    ::  already sent to settle on its open watch, but never re-opens one.
    ::  editable, not trusted: a self-edit's loopback watch is re-opened
    ::
        %kick
      ?:  ?&(?=(^ result.u.req) !?=(%pending -.u.result.u.req))  cor
      ?.  (po-bot-editable bot)  cor
      %-  emit
      :*  %pass  (po-req-wire bot rid %watch)
          %agent  [bot %steward]
          %watch  (po-req-path our.bowl rid)
      ==
    ::
        %fact
      ?>  ?=(%steward-prompts-response-1 p.cage.sign)
      =+  !<(=response:v1:sp q.cage.sign)
      ?.  =(id.response rid)  cor
      ?:  ?=(%pending -.body.response)  cor
      =.  cor  (po-finalize-request rid body.response)
      (po-leave-req bot rid)
    ==
  ::
  ++  po-handle-req-poke-sign
    |=  [bot=ship rid=request-id:v1:sp =sign:agent:gall]
    ^+  cor
    ?.  ?=(%poke-ack -.sign)  cor
    ?~  req=(~(get by requests.prompts.state) rid)  cor
    ?.  =(bot bot.u.req)  cor
    ?~  p.sign
      ::  a wake that already stored %pending reads its status from the
      ::  result, so refresh that too or a poller reads %sending forever
      ::
      =/  next  u.req(poke-status %acked)
      =?  result.next  ?=([~ %pending *] result.next)  `[%pending %acked]
      =.  requests.prompts.state
        (~(put by requests.prompts.state) rid next)
      cor
    =.  requests.prompts.state
      (~(put by requests.prompts.state) rid u.req(poke-status %nacked))
    =.  cor  (po-finalize-request rid [%error %unknown u.p.sign])
    (po-leave-req bot rid)
  ::
  ::  store the terminal body, fact it on the client's per-request path,
  ::  and complete a held HTTP request exactly once
  ::
  ++  po-finalize-request
    |=  [rid=request-id:v1:sp body=response-body:v1:sp]
    ^+  cor
    ?~  req=(~(get by requests.prompts.state) rid)  cor
    ?:  ?&(?=(^ result.u.req) !?=(%pending -.u.result.u.req))  cor
    =/  =response:v1:sp  [rid body]
    =.  requests.prompts.state
      %+  ~(put by requests.prompts.state)  rid
      u.req(http-id ~, result `body, final-at `now.bowl)
    =.  cor
      %-  give
      [%fact ~[(po-local-req-path rid)] %steward-prompts-response-1 !>(response)]
    ?~  http-id.u.req  cor
    (po-give-http-response u.http-id.u.req response)
  ::
  ::  the pending wake: close a held HTTP request with %pending and keep
  ::  the record for the late answer. a request already terminal is
  ::  untouched. final-at is stamped so a never-answered request ages
  ::  out in po-cleanup
  ::
  ++  po-finalize-pending
    |=  rid=request-id:v1:sp
    ^+  cor
    ?~  req=(~(get by requests.prompts.state) rid)  cor
    ?:  ?=(^ result.u.req)  cor
    =/  body=response-body:v1:sp  [%pending poke-status.u.req]
    =/  =response:v1:sp  [rid body]
    =.  requests.prompts.state
      %+  ~(put by requests.prompts.state)  rid
      u.req(http-id ~, result `body, final-at `now.bowl)
    =.  cor
      %-  give
      [%fact ~[(po-local-req-path rid)] %steward-prompts-response-1 !>(response)]
    ?~  http-id.u.req  cor
    (po-give-http-response u.http-id.u.req response)
  ::
  ::  the owner re-subscribing after a kick gets a result the harness has
  ::  already reported, so a dropped subscription cannot lose it
  ::
  ++  po-watch-bot-request
    |=  rid=request-id:v1:sp
    ^+  cor
    ?~  pen=(~(get by pending.prompts.state) rid)  cor
    ?.  =(src.bowl requester.u.pen)  cor
    ?~  result.u.pen  cor
    %-  give
    :*  %fact  ~  %steward-prompts-response-1
        !>(`response:v1:sp`[rid u.result.u.pen])
    ==
  ::
  ::  a client subscribing after the result landed gets it immediately
  ::
  ++  po-watch-local-request
    |=  rid=request-id:v1:sp
    ^+  cor
    ?~  req=(~(get by requests.prompts.state) rid)  cor
    ?~  result.u.req  cor
    %-  give
    [%fact ~ %steward-prompts-response-1 !>(`response:v1:sp`[rid u.result.u.req])]
  ::
  ::  bot side
  ::
  ++  po-harness-online
    ^-  ?
    %+  lien  ~(val by sup.bowl)
    |=  [=ship =path]
    &(=(ship our.bowl) =(path po-harness-path))
  ::
  ::  an accepted command is handed to the harness when one is
  ::  subscribed, and refused at once when none is. an unanswered command
  ::  lives an hour, then the sweep closes it out as harness-offline; a
  ::  finalize after that finds nothing to settle
  ::
  ++  po-poke-command
    |=  =c-prompts:v1:sp
    ^+  cor
    ?>  ?&(?=(^ owner.state) =(src.bowl u.owner.state))
    ?-  -.c-prompts
        %edit
      =*  rid  request-id.c-prompts
      ?^  old=(~(get by pending.prompts.state) rid)
        ?>  =([src.bowl edit.c-prompts] [requester edit]:u.old)
        ?~  result.u.old  cor
        (po-give-response src.bowl [rid u.result.u.old])
      ?.  (po-valid-edit edit.c-prompts)
        (po-give-response src.bowl [rid %error %invalid ~])
      ::  the owner's watch and this poke travel on separate flows, and
      ::  ames orders messages only within a flow, so the watch can land
      ::  after this answer. store it as an already-terminal command so a
      ::  late watch replays it (+po-watch-bot-request) and a resend is
      ::  answered from the record. %invalid is not stored: a healthy owner
      ::  validates before sending, and the text could be oversized
      ::
      ?.  po-harness-online
        =/  body=outcome:v1:sp  [%error %harness-offline ~]
        =.  pending.prompts.state
          %+  ~(put by pending.prompts.state)  rid
          [rid src.bowl edit.c-prompts now.bowl `body]
        (po-give-response src.bowl [rid body])
      =.  pending.prompts.state
        %+  ~(put by pending.prompts.state)  rid
        [rid src.bowl edit.c-prompts now.bowl ~]
      (po-give-dispatch ~[po-harness-path] [rid src.bowl edit.c-prompts])
    ==
  ::
  ++  po-give-dispatch
    |=  [paths=(list path) =dispatch:v1:sp]
    ^+  cor
    (give %fact paths %steward-prompts-dispatch-1 !>(dispatch))
  ::
  ++  po-give-response
    |=  [requester=ship =response:v1:sp]
    ^+  cor
    %-  give
    :*  %fact  ~[(po-req-path requester id.response)]
        %steward-prompts-response-1  !>(response)
    ==
  ::
  ::  a finalize for an id no longer pending is ignored. the response goes
  ::  to the requester captured on the command, not the current owner: the
  ::  harness refuses a replay authorized by a previous owner as
  ::  %not-authorized, and that verdict has to settle the command — the
  ::  finalize is local, so there is nobody to gate here
  ::
  ++  po-handle-finalize
    |=  [rid=request-id:v1:sp body=outcome:v1:sp]
    ^+  cor
    ?~  pen=(~(get by pending.prompts.state) rid)  cor
    ?^  result.u.pen  cor
    =.  pending.prompts.state
      (~(put by pending.prompts.state) rid u.pen(result `body))
    (po-give-response requester.u.pen [rid body])
  ::
  ::  a (re)subscribing harness receives every unanswered command the
  ::  current owner authorized, oldest first, so a restart resumes
  ::  in-flight work without replaying a previous owner's edits
  ::
  ++  po-watch-harness
    ^+  cor
    =/  entries=(list pending-command:v1:sp)
      %+  sort  ~(val by pending.prompts.state)
      |=([a=pending-command:v1:sp b=pending-command:v1:sp] (lth sent-at.a sent-at.b))
    |-  ^+  cor
    ?~  entries  cor
    =?  cor
        &(?=(~ result.i.entries) =(`requester.i.entries owner.state))
      (po-give-dispatch ~ [id requester edit]:i.entries)
    $(entries t.entries)
  ::
  ::  sweep, every five minutes. owner side: a terminal record goes once
  ::  fetched or after a day, a %pending one after two hours, and one with
  ::  no result yet is left for its wake. bot side: a command lives an
  ::  hour from sending, closed out as harness-offline if never answered
  ::
  ++  po-cleanup
    ^+  cor
    =.  cor
      %+  roll  ~(tap by requests.prompts.state)
      |=  [[id=request-id:v1:sp req=incoming-request:v1:sp] =_cor]
      ?~  final-at.req  cor
      ?:  (lth now.bowl u.final-at.req)  cor
      =/  age  (sub now.bowl u.final-at.req)
      =/  waiting  ?=([~ %pending *] result.req)
      ::  a waiting record outlives the bot's own ~h1 command expiry by more
      ::  than a sweep period, so the bot's %harness-offline can still land
      ::
      ?.  ?:  waiting
            (gth age ~h2)
          |(fetched.req (gth age ~d1))
        cor
      =.  requests.prompts.state.cor
        (~(del by requests.prompts.state.cor) id)
      ::  a still-pending record means the bot never answered, usually
      ::  because it was unreachable. its command may yet be applied when
      ::  the bot returns; this only stops waiting for the answer
      ::
      =?  cor  waiting
        =.  cor
          %:  po-tell:po-core:cor  %warn  'Request Expired'
              ~['request expired without an answer']
              (po-log-props:po-core:cor id 'bot' bot.req)
          ==
        (po-leave-req:po-core:cor bot.req id)
      (give:cor %kick ~[(po-local-req-path id)] ~)
    ::  a command the harness never answered is closed out to its
    ::  requester, so the owner's record finalizes instead of ageing out
    ::  as pending: harness-offline, or not-authorized when the requester
    ::  is no longer the owner, since a reconnecting harness is never
    ::  handed a previous owner's command
    ::
    =/  expired
      |=  pen=pending-command:v1:sp
      ?&  ?=(~ result.pen)
          (gte now.bowl sent-at.pen)
          (gth (sub now.bowl sent-at.pen) ~h1)
      ==
    =/  dropped  (skim ~(val by pending.prompts.state) expired)
    =.  cor
      |-  ^+  cor
      ?~  dropped  cor
      =.  cor
        %:  po-tell  %warn  'Command Expired'
            ~['command expired without a harness answer']
            (po-log-props id.i.dropped 'requester' requester.i.dropped)
        ==
      =/  =action-error:v1:sp
        ?:  =(`requester.i.dropped owner.state)  %harness-offline
        %not-authorized
      =.  cor
        (po-give-response requester.i.dropped [id.i.dropped %error action-error ~])
      $(dropped t.dropped)
    =.  pending.prompts.state
      %-  ~(rep by pending.prompts.state)
      |=  [[id=request-id:v1:sp pen=pending-command:v1:sp] out=pending:v1:sp]
      ?:  (lth now.bowl sent-at.pen)  (~(put by out) id pen)
      ?:  (gth (sub now.bowl sent-at.pen) ~h1)  out
      (~(put by out) id pen)
    po-arm-sweep
  ::
  ::  HTTP surface, bound at /steward: the owner's edit and request
  ::  routes, the files GET, and the bot's harness routes /finalize and
  ::  /project. only a session logged in as us reaches it (see the
  ::  %handle-http-request poke), so a request id is never a capability
  ::
  ++  po-handle-http
    |=  [eyre-id=@ta =inbound-request:eyre]
    ^+  cor
    =/  =request-line:server
      (parse-request-line:server url.request.inbound-request)
    =*  site  site.request-line
    =*  ext   ext.request-line
    =/  method=@tas  method.request.inbound-request
    ?:  ?&  =(%'POST' method)
            !(json-request inbound-request)
        ==
      (po-http-error eyre-id 415 'content-type must be application/json')
    ?:  =(site ~[%steward %~.~ %v1 %prompts])
      ?.  =(%'POST' method)  (po-http-error eyre-id 405 'method not allowed')
      (po-handle-http-edit eyre-id inbound-request)
    ?:  =(site ~[%steward %~.~ %v1 %prompts %files])
      ?.  =(%'GET' method)  (po-http-error eyre-id 405 'method not allowed')
      %^  give-http  eyre-id  200
      ['application/json' (en:json:html (ship-files:enjs:pj files.prompts.state))]
    ::  the harness answers a dispatch here (bot side): the reply is the
    ::  acknowledgement a channel poke never gives it
    ::
    ?:  =(site ~[%steward %~.~ %v1 %prompts %finalize])
      ?.  =(%'POST' method)  (po-http-error eyre-id 405 'method not allowed')
      (po-handle-http-finalize eyre-id inbound-request)
    ::  the harness projects here (bot side) for the same reason: the reply
    ::  confirms the projection was stored or rejected, where a rejected
    ::  channel poke is only a log line
    ::
    ?:  =(site ~[%steward %~.~ %v1 %prompts %project])
      ?.  =(%'POST' method)  (po-http-error eyre-id 405 'method not allowed')
      (po-handle-http-project eyre-id inbound-request)
    ?:  ?=([%steward %~.~ %v1 %prompts %request @ ~] site)
      ?.  =(%'GET' method)  (po-http-error eyre-id 405 'method not allowed')
      ::  a @uv carries dots; apat split its last dot-group off as a
      ::  file extension, so glue it back before parsing
      ::
      =/  rid-knot=@t
        ?~  ext  i.t.t.t.t.t.site
        (rap 3 i.t.t.t.t.t.site '.' u.ext ~)
      (po-handle-http-get-request eyre-id rid-knot)
    (po-http-error eyre-id 404 'not found')
  ::
  ::  POST body: { requestId?, bot, action }. malformed input is a 400,
  ::  never a crash. a client-supplied id is honored when it parses;
  ::  absent IDs are minted; malformed IDs are rejected. the record
  ::  is registered with the eyre id so the request is held open
  ::
  ++  po-handle-http-edit
    |=  [eyre-id=@ta =inbound-request:eyre]
    ^+  cor
    ?~  body.request.inbound-request
      (po-http-error eyre-id 400 'missing body')
    ?:  (gth p.u.body.request.inbound-request 524.288)
      (po-http-error eyre-id 413 'request body too large')
    ?~  jon=(de:json:html q.u.body.request.inbound-request)
      (po-http-error eyre-id 400 'invalid json')
    ?.  ?=([%o *] u.jon)
      (po-http-error eyre-id 400 'body must be a json object')
    =/  bot-j=(unit json)  (~(get by p.u.jon) 'bot')
    ?.  ?&(?=(^ bot-j) ?=([%s *] u.bot-j))
      (po-http-error eyre-id 400 'missing `bot` field')
    =/  bot-res=(each ship tang)  (mule |.((slav %p p.u.bot-j)))
    ?:  ?=(%| -.bot-res)
      (po-http-error eyre-id 400 'malformed bot')
    ?~  act-j=(~(get by p.u.jon) 'action')
      (po-http-error eyre-id 400 'missing `action` field')
    =/  edit-res=(each edit:v1:sp tang)  (mule |.((edit:dejs:pj u.act-j)))
    ?:  ?=(%| -.edit-res)
      (po-http-error eyre-id 400 'malformed action')
    ?.  (po-valid-edit p.edit-res)
      (po-http-error eyre-id 400 'unsupported file or oversized text')
    =/  rj  (~(get by p.u.jon) 'requestId')
    =/  parsed=(each request-id:v1:sp tang)
      ?~  rj  [%& `@uv`eny.bowl]
      (mule |.((request-id:dejs:pj u.rj)))
    ?:  ?=(%| -.parsed)
      (po-http-error eyre-id 400 'malformed request id')
    ::  a well-formed body is authorized last, so malformed input stays 400
    ::
    ?.  (po-bot-editable p.bot-res)
      (po-http-error eyre-id 403 'bot is not trusted')
    =/  rid  p.parsed
    ?^  old=(~(get by requests.prompts.state) rid)
      ?.  =([p.bot-res p.edit-res] [bot edit]:u.old)
        (po-http-error eyre-id 409 'request id already used for another edit')
      =/  body=response-body:v1:sp
        ?~  result.u.old  [%pending poke-status.u.old]
        u.result.u.old
      (po-give-http-response eyre-id [rid body])
    =.  requests.prompts.state
      %+  ~(put by requests.prompts.state)  rid
      [rid p.bot-res p.edit-res `eyre-id %sending ~ ~ |]
    (po-send-edit rid p.bot-res p.edit-res)
  ::
  ++  po-handle-http-get-request
    |=  [eyre-id=@ta rid-knot=@t]
    ^+  cor
    =/  parsed=(each @uv tang)  (mule |.((slav %uv rid-knot)))
    ?:  ?=(%| -.parsed)
      (po-http-error eyre-id 400 'malformed request id')
    ?~  req=(~(get by requests.prompts.state) p.parsed)
      (po-http-error eyre-id 404 'request not found')
    =/  body=response-body:v1:sp
      ?~  result.u.req  [%pending poke-status.u.req]
      u.result.u.req
    ::  only a terminal body counts as fetched; a poller that saw %pending
    ::  must still find the late result before the sweep evicts it
    ::
    =?  requests.prompts.state  !?=(%pending -.body)
      (~(put by requests.prompts.state) p.parsed u.req(fetched &))
    (po-give-http-response eyre-id [p.parsed body])
  ::
  ::  POST body: { requestId, body }. The harness uses this instead of a
  ::  channel poke so its reply confirms that steward consumed the result.
  ::  Retrying a lost reply is harmless: an already-settled id returns
  ::  finalized=false.
  ::
  ++  po-handle-http-finalize
    |=  [eyre-id=@ta =inbound-request:eyre]
    ^+  cor
    ?~  body.request.inbound-request
      (po-http-error eyre-id 400 'missing body')
    ::  an outcome is a name or a short error; anything near this is not one
    ::
    ?:  (gth p.u.body.request.inbound-request 65.536)
      (po-http-error eyre-id 413 'request body too large')
    ?~  jon=(de:json:html q.u.body.request.inbound-request)
      (po-http-error eyre-id 400 'invalid json')
    =/  parsed=(each [request-id:v1:sp outcome:v1:sp] tang)
      %-  mule  |.
      %.  u.jon
      (ot:dejs:format 'requestId'^request-id:dejs:pj body+result:dejs:pj ~)
    ?:  ?=(%| -.parsed)
      (po-http-error eyre-id 400 'malformed response')
    =/  [rid=request-id:v1:sp =outcome:v1:sp]  p.parsed
    ::  Terminal responses stay in pending for replay/deduplication, so
    ::  only an unresolved entry was actually finalized by this request.
    =/  finalized
      ?~  pen=(~(get by pending.prompts.state) rid)  |
      ?~  result.u.pen  &
      |
    =.  cor  (po-handle-finalize rid outcome)
    %^  give-http  eyre-id  200
    :-  'application/json'
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['requestId' (request-id:enjs:pj rid)]
        ['finalized' b+finalized]
    ==
  ::
  ::  every prompts 4xx is reported as 'HTTP Error', the way automation's
  ::  are; the dispatcher reports its own 401 and 404
  ::
  ++  po-http-error
    |=  [eyre-id=@ta code=@ud message=@t]
    ^+  cor
    =.  cor
      %:  po-tell  %info  'HTTP Error'
          ~[(cat 3 'http error: ' message)]
          ~['status'^n+(scot %ud code) 'detail'^s+message]
      ==
    (http-error eyre-id code message)
  ::
  ::  POST body: the %project action's own JSON, { project: { name: text } }.
  ::  a wrapper over the poke: same decode, same arm, but an invalid
  ::  projection is a 400 rather than a crash. the cap only bounds the
  ::  read before decoding: sized from the per-file caps at JSON's worst
  ::  escape (six bytes per control character, about 2.7 MiB for seven
  ::  full files), so every projection the poke accepts also fits here
  ::
  ++  po-handle-http-project
    |=  [eyre-id=@ta =inbound-request:eyre]
    ^+  cor
    ?~  body.request.inbound-request
      (po-http-error eyre-id 400 'missing body')
    ?:  (gth p.u.body.request.inbound-request 4.194.304)
      (po-http-error eyre-id 413 'request body too large')
    ?~  jon=(de:json:html q.u.body.request.inbound-request)
      (po-http-error eyre-id 400 'invalid json')
    =/  parsed=(each action:v1:sp tang)
      (mule |.((action:dejs:pj u.jon)))
    ?.  ?=([%& %project *] parsed)
      (po-http-error eyre-id 400 'malformed projection')
    =*  projected  prompts.p.parsed
    ?.  (po-valid-files projected)
      (po-http-error eyre-id 400 'unsupported file or oversized text')
    =.  cor  (po-project projected)
    %^  give-http  eyre-id  200
    ['application/json' (en:json:html (frond:enjs:format 'projected' b+&))]
  ::
  ++  po-give-http-response
    |=  [eyre-id=@ta =response:v1:sp]
    ^+  cor
    %^  give-http  eyre-id  200
    ['application/json' (en:json:html (response:enjs:pj response))]
  --
::  |co-core: slash command mirror
::
::    the local harness projects this ship's command list, and an owner
::    watches each trusted bot's list and keeps it for its clients. the
::    feed carries only this ship's own list, so nothing mirrored is
::    republished; local clients follow every change to .lists on
::    /v1/commands/lists
::
::    completions relay a local client's read of the values a bot offers
::    for one argument: the owner watches the bot's steward, which
::    watches its %harness-tlon
::
++  co-core
  |%
  ++  co-tell
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg extra=log-data:v1:lg]
    ^+  cor
    (log-tell vol event echo ['flow'^s+'steward-commands' extra])
  ++  co-fail
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg =tang extra=log-data:v1:lg]
    ^+  cor
    (log-fail vol event echo tang ['flow'^s+'steward-commands' extra])
  ::
  ::  v1's limits. an owner with narrower ones drops a bot's whole list,
  ::  so widening any of them needs every mirror refreshed, as
  ::  +po-refresh-prompts does. .args is not read, only its jammed size
  ::  bounded
  ::
  ++  co-valid
    |=  =commands:v1:sc
    ^-  ?
    =/  names=(list @t)  (turn commands |=(=command:v1:sc name.command))
    ?&  (lte (lent commands) 64)
        =((lent names) ~(wyt in (silt names)))
        %+  levy  commands
        |=  =command:v1:sc
        ?&  (gte (met 3 name.command) 1)
            (lte (met 3 name.command) 32)
            ((sane %tas) name.command)
            (gte (met 3 description.command) 1)
            (lte (met 3 description.command) 256)
            (lte (met 3 hint.command) 256)
            (lte (met 3 (jam args.command)) co-args-max)
            (lte weight.command 1.000)
        ==
    ==
  ::
  ::  +co-args-max: the most bytes one command's jammed .args may take
  ::
  ++  co-args-max  8.192
  ::
  ++  co-poke-action
    |=  =action:v1:sc
    ^+  cor
    ?>  =(src.bowl our.bowl)
    ?-  -.action
        %project
      ?>  (co-valid commands.action)
      ?:  =(`commands.action (~(get by lists.commands.state) our.bowl))
        cor
      =.  lists.commands.state
        (~(put by lists.commands.state) our.bowl commands.action)
      %+  co-give  ~[/v1/commands /v1/commands/lists]
      [%set our.bowl commands.action]
    ==
  ::
  ++  co-give
    |=  [paths=(list path) =update:v1:sc]
    ^+  cor
    (give %fact paths %steward-commands-update-1 !>(update))
  ::
  ::  a change to a mirrored entry, for local clients only
  ::
  ++  co-give-local
    |=  =update:v1:sc
    ^+  cor
    (co-give ~[/v1/commands/lists] update)
  ::
  ::  a watcher gets this ship's list, or %gone when it has none, so an
  ::  owner drops the list it kept for a bot that has since been wiped
  ::
  ++  co-watch
    ^+  cor
    =/  =update:v1:sc
      ?~  own=(~(get by lists.commands.state) our.bowl)
        [%gone our.bowl]
      [%set our.bowl u.own]
    (co-give ~ update)
  ::
  ++  co-wire
    |=  bot=ship
    ^-  wire
    /commands/list/(scot %p bot)
  ::
  ++  co-watch-card
    |=  bot=ship
    ^-  card
    [%pass (co-wire bot) %agent [bot %steward] %watch /v1/commands]
  ::
  ::  as +po-trust-bot: the local list is %project's, and the watch is
  ::  guarded on wex.bowl so a re-poke repairs a nacked watch without
  ::  duplicating a live one
  ::
  ++  co-trust-bot
    |=  bot=ship
    ^+  cor
    ?:  =(bot our.bowl)  cor
    ?:  (~(has by wex.bowl) [(co-wire bot) bot %steward])  cor
    (emit (co-watch-card bot))
  ::
  ++  co-untrust-bot
    |=  bot=ship
    ^+  cor
    ?:  =(bot our.bowl)  cor
    =.  cor  (co-close-reads bot)
    =.  cor  (emit %pass (co-wire bot) %agent [bot %steward] %leave ~)
    =.  rewatch.commands.state  (~(del by rewatch.commands.state) bot)
    ?.  (~(has by lists.commands.state) bot)  cor
    =.  lists.commands.state  (~(del by lists.commands.state) bot)
    (co-give-local [%gone bot])
  ::
  ::  as +po-arm-rewatch: one retry chain per bot, armed by a nacked or
  ::  kicked watch
  ::
  ++  co-arm-rewatch
    |=  bot=ship
    ^+  cor
    =/  attempt=@ud
      +(attempt:(~(gut by rewatch.commands.state) bot [attempt=0 wake=*@da]))
    =/  wake=@da  (add now.bowl (rewatch-delay attempt))
    =.  rewatch.commands.state
      (~(put by rewatch.commands.state) bot [attempt wake])
    (emit %pass /commands/rewatch/(scot %p bot)/(scot %da wake) %arvo %b %wait wake)
  ::
  ++  co-rewatch
    |=  [bot=ship wake=@da]
    ^+  cor
    ?~  retry=(~(get by rewatch.commands.state) bot)  cor
    ?.  =(wake wake.u.retry)  cor
    (co-trust-bot bot)
  ::
  ++  co-handle-bot-sign
    |=  [bot=ship =sign:agent:gall]
    ^+  cor
    ?+  -.sign  cor
        %fact
      ::  an unexpected mark on this wire is protocol drift: crash
      ::  loudly rather than drop the fact
      ::
      ?>  ?=(%steward-commands-update-1 p.cage.sign)
      (co-apply-bot-update bot !<(update:v1:sc q.cage.sign))
    ::
    ::  a kicked watch waits out the backoff like a nacked one, so a bot
    ::  that kicks every watch is not re-watched in a tight loop
    ::
        %kick
      ?.  (~(has in bots.state) bot)  cor
      (co-arm-rewatch bot)
    ::
    ::  as for prompts: the usual nack is a bot whose desk predates the
    ::  module, so retry on a backoff while the bot stays trusted and
    ::  keep the list we have meanwhile
    ::
        %watch-ack
      ?~  p.sign
        =.  rewatch.commands.state  (~(del by rewatch.commands.state) bot)
        cor
      =.  cor
        %:  co-fail  %info  'Mirror Watch Nacked'
            ~['commands mirror watch nacked']  u.p.sign
            ~['bot'^s+(scot %p bot)]
        ==
      ?.  (~(has in bots.state) bot)  cor
      (co-arm-rewatch bot)
    ==
  ::
  ::  as +po-reject-fact: a crash would kick the watch into a re-watch
  ::  that replays the same fact
  ::
  ++  co-reject-fact
    |=  [bot=ship kind=@tas why=@t]
    ^+  cor
    %:  co-tell  %warn  'Mirror Fact Rejected'
        ~[(cat 3 'commands mirror fact rejected: ' why)]
        ~['bot'^s+(scot %p bot) 'update'^s+kind]
    ==
  ::
  ::  only the wire's bot's own list is applied, and only a change is
  ::  given: every re-watch replays the list we already hold
  ::
  ++  co-apply-bot-update
    |=  [bot=ship =update:v1:sc]
    ^+  cor
    ?-  -.update
        %set
      ?.  =(ship.update bot)  (co-reject-fact bot %set 'another ship')
      ?.  (co-valid commands.update)  (co-reject-fact bot %set 'invalid list')
      ?:  =(`commands.update (~(get by lists.commands.state) bot))  cor
      =.  lists.commands.state
        (~(put by lists.commands.state) bot commands.update)
      (co-give-local update)
    ::
        %gone
      ?.  =(ship.update bot)  (co-reject-fact bot %gone 'another ship')
      ?.  (~(has by lists.commands.state) bot)  cor
      =.  lists.commands.state  (~(del by lists.commands.state) bot)
      (co-give-local update)
    ==
  ::
  ::  as +po-reconcile: a bot with no live watch and no retry still ahead
  ::  is watched. this also subscribes the trusted set on the upgrade
  ::  into %7
  ::
  ++  co-reconcile
    ^+  cor
    %+  roll  ~(tap in bots.state)
    |=  [bot=ship =_cor]
    =/  retry  (~(get by rewatch.commands.state.cor) bot)
    ?:  &(?=(^ retry) (gth wake.u.retry now.bowl))  cor
    (co-trust-bot:co-core:cor bot)
  ::
  ::  completions
  ::
  ::    a read asks a bot for the values it offers for one argument of
  ::    one of its commands. it is a subscription answered once, and
  ::    addressed by its tail alone, the same on every hop:
  ::    <address>/<command>/<sub>.../<index>. a hop's readers of one
  ::    tail share one watch on the hop below, on a wire built from the
  ::    tail, and the answer is given to all of them, who are kicked,
  ::    and the watch below left, in one event. nothing is kept: gall
  ::    holds the subscriptions
  ::
  ::  +co-answer-max: the most bytes an answer's jammed values may take
  ::
  ++  co-answer-max  524.288
  ::
  ::  +co-valid-tail: an address, 1 to 8 names, then the argument's
  ::  1-based index. a name cannot start with a digit, so the index is
  ::  the first numeric segment
  ::
  ++  co-valid-tail
    |=  tail=path
    ^-  ?
    ?.  ?=([@ ^] tail)  |
    =/  address  (slaw %t i.tail)
    =/  names=path  (snip `path`t.tail)
    =/  index  (slaw %ud (rear t.tail))
    ?&  ?=(^ address)
        (mo-valid-address:mo-core u.address)
        (gte (lent names) 1)
        (lte (lent names) 8)
        %+  levy  names
        |=  name=@ta
        &((gte (met 3 name) 1) (lte (met 3 name) 64) ((sane %tas) name))
        ?=(^ index)
        (gte u.index 1)
        (lte u.index 32)
    ==
  ::
  ++  co-valid-answer
    |=  =answer:v1:sc
    ^-  ?
    ?.  ?=(%values -.answer)  &
    (lte (met 3 (jam values.answer)) co-answer-max)
  ::
  ::  the answer goes on .paths, which are then closed
  ::
  ++  co-give-answer
    |=  [paths=(list path) =answer:v1:sc]
    ^+  cor
    ?~  paths  cor
    =.  cor  (give %fact paths %steward-commands-answer-1 !>(answer))
    (give %kick paths ~)
  ::
  ++  co-watched
    |=  =path
    ^-  ?
    (lien ~(val by sup.bowl) |=([ship p=^path] =(p path)))
  ::
  ::  owner side
  ::
  ++  co-read-path
    |=  [bot=@ta tail=path]
    ^-  path
    [%v1 %commands %completions bot tail]
  ::
  ++  co-read-wire
    |=  [bot=@ta tail=path]
    ^-  wire
    [%commands %read bot tail]
  ::
  ::  +co-watch-read: relay a local client's read to a bot this ship
  ::  manages, or join the read already out for its path
  ::
  ++  co-watch-read
    |=  [bot=@ta tail=path]
    ^+  cor
    =/  who  (slav %p bot)
    ?>  |(=(who our.bowl) (~(has in bots.state) who))
    ?>  (co-valid-tail tail)
    =/  =wire  (co-read-wire bot tail)
    ?:  (~(has by wex.bowl) [wire who %steward])  cor
    =.  cor
      %:  co-tell  %dbug  'Completion Read Relayed'
          ~['relaying a completion read to a bot']
          ~['bot'^s+bot]
      ==
    (emit %pass wire %agent [who %steward] %watch (co-inquiry-path tail))
  ::
  ::  +co-handle-read-sign: the bot's answer, or why there is none
  ::
  ::    a refused watch, or a kick before any answer, is %unavailable at
  ::    once rather than at the client's deadline
  ::
  ++  co-handle-read-sign
    |=  [[bot=@ta tail=path] =sign:agent:gall]
    ^+  cor
    =/  who  (slav %p bot)
    =/  props=log-data:v1:lg  ~['bot'^s+bot]
    =/  read=path  (co-read-path bot tail)
    ?+  -.sign  cor
        %watch-ack
      ?~  p.sign  cor
      =.  cor
        %:  co-fail  %info  'Completion Watch Nacked'
            ~['the bot did not take a completion read']  u.p.sign  props
        ==
      (co-give-answer ~[read] [%error %unavailable])
    ::
        %kick
      =.  cor
        %:  co-tell  %info  'Completion Read Kicked'
            ~['the bot closed a completion read before answering']  props
        ==
      (co-give-answer ~[read] [%error %unavailable])
    ::
        %fact
      ?>  ?=(%steward-commands-answer-1 p.cage.sign)
      =+  !<(=answer:v1:sc q.cage.sign)
      =/  valid  (co-valid-answer answer)
      =?  cor  !valid
        %:  co-tell  %warn  'Completion Rejected'
            ~['a bot\'s completion answer is over the size limit']  props
        ==
      =.  cor  (co-give-answer ~[read] ?:(valid answer [%error %invalid]))
      (emit %pass (co-read-wire bot tail) %agent [who %steward] %leave ~)
    ==
  ::
  ::  the last reader to leave gives the read up
  ::
  ++  co-leave-read
    |=  [bot=@ta tail=path]
    ^+  cor
    ?:  (co-watched (co-read-path bot tail))  cor
    =/  who  (slav %p bot)
    =/  =wire  (co-read-wire bot tail)
    ?.  (~(has by wex.bowl) [wire who %steward])  cor
    (emit %pass wire %agent [who %steward] %leave ~)
  ::
  ::  +co-handle-read-sign does not check trust, so leaving the watch is
  ::  what keeps an untrusted bot's answer from its readers, who are
  ::  answered %unavailable at once
  ::
  ++  co-close-reads
    |=  bot=ship
    ^+  cor
    =/  reads=(list [bot=@ta tail=path])
      %~  tap  in
      %-  silt
      %+  murn  ~(val by sup.bowl)
      |=  [=ship =path]
      ^-  (unit [bot=@ta tail=^path])
      ?.  ?=([%v1 %commands %completions @ *] path)  ~
      ?.  =(`bot (slaw %p i.t.t.t.path))  ~
      `[i.t.t.t t.t.t.t]:path
    %+  roll  reads
    |=  [read=[bot=@ta tail=path] =_cor]
    =.  cor
      (co-give-answer:co-core:cor ~[(co-read-path read)] [%error %unavailable])
    =/  =wire  (co-read-wire read)
    ?.  (~(has by wex.bowl) [wire bot %steward])  cor
    (emit:cor %pass wire %agent [bot %steward] %leave ~)
  ::
  ::  bot side
  ::
  ++  co-inquiry-path
    |=  tail=path
    ^-  path
    [%v1 %commands %inquiry tail]
  ::
  ++  co-hand-wire
    |=  tail=path
    ^-  wire
    [%commands %hand tail]
  ::
  ::  +co-watch-inquiry: hand the owner's read to the bot runtime, or
  ::  answer why not
  ::
  ::    the watcher must be the configured owner, checked before anything
  ::    else. at most 16 reads are open at once; gall has already put the
  ::    new one in sup.bowl, so the count includes it. gall queues a watch
  ::    on an agent that has not started, so one not running is checked
  ::    for first, and the read is then answered %unavailable at once
  ::
  ++  co-watch-inquiry
    |=  tail=path
    ^+  cor
    =/  own  owner.state
    ?>  ?&(?=(^ own) =(src.bowl u.own))
    ?>  (co-valid-tail tail)
    ?>  %+  lte
          %-  lent
          %+  skim  ~(val by sup.bowl)
          |=([ship =path] ?=([%v1 %commands %inquiry *] path))
        16
    =/  props=log-data:v1:lg  ~['requester'^s+(scot %p src.bowl)]
    ?.  .^(? %gu /(scot %p our.bowl)/harness-tlon/(scot %da now.bowl)/$)
      =.  cor
        %:  co-tell  %info  'Completions Unavailable'
            ~['no bot runtime to take a completion read']  props
        ==
      (co-give-answer ~[(co-inquiry-path tail)] [%error %unavailable])
    =/  =wire  (co-hand-wire tail)
    ?:  (~(has by wex.bowl) [wire our.bowl %harness-tlon])  cor
    =.  cor
      %:  co-tell  %dbug  'Completion Dispatched'
          ~['handing a completion read to the bot runtime']  props
      ==
    %-  emit
    :*  %pass  wire  %agent  [our.bowl %harness-tlon]
        %watch  [%completions (scot %p src.bowl) tail]
    ==
  ::
  ::  +co-handle-hand-sign: the bot runtime's values, or why there are
  ::  none
  ::
  ::    the runtime refuses a read by nacking it and gives up by kicking
  ::    it. its values are carried unread, bounded only in size
  ::
  ++  co-handle-hand-sign
    |=  [tail=path =sign:agent:gall]
    ^+  cor
    =/  inquiry=path  (co-inquiry-path tail)
    ?+  -.sign  cor
        %watch-ack
      ?~  p.sign  cor
      =.  cor
        %:  co-fail  %info  'Completion Hand Nacked'
            ~['the bot runtime refused a completion read']  u.p.sign  ~
        ==
      (co-give-answer ~[inquiry] [%error %unavailable])
    ::
        %kick
      =.  cor
        %:  co-tell  %info  'Completion Hand Kicked'
            ~['the bot runtime closed a completion read before answering']  ~
        ==
      (co-give-answer ~[inquiry] [%error %unavailable])
    ::
        %fact
      ?>  ?=(%json p.cage.sign)
      =/  =answer:v1:sc  [%values !<(json q.cage.sign)]
      =/  valid  (co-valid-answer answer)
      =?  cor  !valid
        %:  co-tell  %warn  'Completion Reply Rejected'
            ~['the bot runtime\'s completion answer is over the size limit']  ~
        ==
      =.  cor  (co-give-answer ~[inquiry] ?:(valid answer [%error %invalid]))
      (emit %pass (co-hand-wire tail) %agent [our.bowl %harness-tlon] %leave ~)
    ==
  ::
  ::  the owner's leave gives the read up once no watcher remains
  ::
  ++  co-leave-inquiry
    |=  tail=path
    ^+  cor
    ?:  (co-watched (co-inquiry-path tail))  cor
    =/  =wire  (co-hand-wire tail)
    ?.  (~(has by wex.bowl) [wire our.bowl %harness-tlon])  cor
    (emit %pass wire %agent [our.bowl %harness-tlon] %leave ~)
  ::
  ::  a new owner closes every read still open, so no answer reaches the
  ::  owner it replaced
  ::
  ++  co-kick-inquiries
    ^+  cor
    =/  paths=(list path)
      %~  tap  in
      %-  silt
      %+  murn  ~(val by sup.bowl)
      |=  [ship =path]
      ^-  (unit ^path)
      ?.(?=([%v1 %commands %inquiry *] path) ~ `path)
    =?  cor  ?=(^ paths)  (give %kick paths ~)
    %-  emil
    %+  murn  ~(tap in ~(key by wex.bowl))
    |=  [=wire =ship =term]
    ^-  (unit card)
    ?.  &(=(our.bowl ship) =(%harness-tlon term) ?=([%commands %hand *] wire))  ~
    `[%pass wire %agent [ship term] %leave ~]
  --
::  |mo-core: models module
::
::    the mirror is the commands module's with another value: the local
::    harness projects this ship's default and pinned models, and an
::    owner watches each trusted bot's entry and keeps it for its
::    clients. the feed carries only this ship's own entry; local clients
::    follow every change to .entries on /v1/models/entries
::
::    the relay is shaped like the deputy module's: a client's edit goes
::    to the bot as a poke and the answer comes back as one, so nothing
::    is kept but the ids of the commands whose poke is not yet acked
::
++  mo-core
  |%
  ++  mo-tell
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg extra=log-data:v1:lg]
    ^+  cor
    (log-tell vol event echo ['flow'^s+'steward-models' extra])
  ++  mo-fail
    |=  [vol=volume:v1:lg event=@t =echo:v1:lg =tang extra=log-data:v1:lg]
    ^+  cor
    (log-fail vol event echo tang ['flow'^s+'steward-models' extra])
  ++  mo-log-props
    |=  [id=request-id:v1:sm key=@t who=ship]
    ^-  log-data:v1:lg
    ~['requestId'^s+(scot %uv id) key^s+(scot %p who)]
  ::
  ::  v1's limits. as for +co-valid, an owner with narrower ones drops a
  ::  bot's whole entry, so widening any of them needs every mirror
  ::  refreshed
  ::
  ++  mo-valid-choice
    |=  =choice:v1:sm
    ^-  ?
    ?&  (mo-valid-provider provider.choice)
        (gte (met 3 model.choice) 1)
        (lte (met 3 model.choice) 256)
    ==
  ::
  ++  mo-valid-address
    |=  address=@t
    ^-  ?
    &((gte (met 3 address) 1) (lte (met 3 address) 512))
  ::
  ++  mo-valid
    |=  =models:v1:sm
    ^-  ?
    ?&  (mo-valid-choice default.models)
        (lte ~(wyt by pinned.models) 256)
        %+  levy  ~(tap by pinned.models)
        |=  [address=@t =choice:v1:sm]
        &((mo-valid-address address) (mo-valid-choice choice))
    ==
  ::
  ++  mo-valid-edit
    |=  =edit:v1:sm
    ^-  ?
    ?-  -.edit
      %clear  (mo-valid-address address.edit)
      %set    &((mo-valid-address address.edit) (mo-valid-choice choice.edit))
    ==
  ::
  ++  mo-valid-body
    |=  =body:v1:sm
    ^-  ?
    =/  message=@t
      ?-  -.body
        %ok     message.body
        %error  message.body
      ==
    (lte (met 3 message) 1.024)
  ::
  ::  the catalog's limits, checked on a read's inquiry at both ends and
  ::  on its answer at both ends
  ::
  ++  mo-valid-provider
    |=  provider=@t
    ^-  ?
    &((gte (met 3 provider) 1) (lte (met 3 provider) 64))
  ::
  ++  mo-valid-inquiry
    |=  =inquiry:v1:sm
    ^-  ?
    ?-  -.inquiry
      %providers  (mo-valid-address address.inquiry)
      %models     &((mo-valid-provider provider.inquiry) (mo-valid-address address.inquiry))
    ==
  ::
  ::  a model id is one word, as the harness takes it in an edit
  ::
  ++  mo-valid-entry
    |=  =entry:v1:sm
    ^-  ?
    =/  price-valid
      |=  price=@t
      &((gte (met 3 price) 1) (lte (met 3 price) 32))
    ?&  (gte (met 3 id.entry) 1)
        (lte (met 3 id.entry) 256)
        !(lien (rip 3 id.entry) |=(c=@ |(=(9 c) =(10 c) =(13 c) =(32 c))))
        (lte (met 3 name.entry) 128)
        ?~  price.entry  &
        &((price-valid prompt.u.price.entry) (price-valid completion.u.price.entry))
    ==
  ::
  ++  mo-valid-catalog
    |=  =catalog:v1:sm
    ^-  ?
    ?-  -.catalog
        %providers
      ?&  (lte (lent providers.offer.catalog) 8)
          (levy providers.offer.catalog mo-valid-provider)
      ==
    ::
        %models
      ?&  (mo-valid-provider provider.catalog)
          (lte (lent models.listing.catalog) 1.024)
          (levy models.listing.catalog mo-valid-entry)
      ==
    ::
        %error
      (lte (met 3 message.catalog) 1.024)
    ==
  ::
  ++  mo-poke-action
    |=  =action:v1:sm
    ^+  cor
    ?>  =(src.bowl our.bowl)
    ?-  -.action
        %project
      ?>  (mo-valid models.action)
      ?:  =(`models.action (~(get by entries.models.state) our.bowl))
        cor
      =.  entries.models.state
        (~(put by entries.models.state) our.bowl models.action)
      %+  mo-give  ~[/v1/models /v1/models/entries]
      [%set our.bowl models.action]
    ::
        %edit
      (mo-send-edit [id bot edit]:action)
    ::
        %finalize
      ?>  (mo-valid-body body.action)
      (mo-send-response requester.action [id body]:action)
    ==
  ::
  ++  mo-give
    |=  [paths=(list path) =update:v1:sm]
    ^+  cor
    (give %fact paths %steward-models-update-1 !>(update))
  ::
  ::  a change to a mirrored entry, for local clients only
  ::
  ++  mo-give-local
    |=  =update:v1:sm
    ^+  cor
    (mo-give ~[/v1/models/entries] update)
  ::
  ::  as +co-watch: this ship's entry, or %gone when it has none
  ::
  ++  mo-watch
    ^+  cor
    =/  =update:v1:sm
      ?~  own=(~(get by entries.models.state) our.bowl)
        [%gone our.bowl]
      [%set our.bowl u.own]
    (mo-give ~ update)
  ::
  ++  mo-wire
    |=  bot=ship
    ^-  wire
    /models/entry/(scot %p bot)
  ::
  ++  mo-watch-card
    |=  bot=ship
    ^-  card
    [%pass (mo-wire bot) %agent [bot %steward] %watch /v1/models]
  ::
  ::  as +co-trust-bot
  ::
  ++  mo-trust-bot
    |=  bot=ship
    ^+  cor
    ?:  =(bot our.bowl)  cor
    ?:  (~(has by wex.bowl) [(mo-wire bot) bot %steward])  cor
    (emit (mo-watch-card bot))
  ::
  ::  as +co-untrust-bot, and a client still waiting on the bot is let
  ::  go, since its answer would now be refused: an edit's wait is kicked,
  ::  and a catalog read is answered %unavailable and its watch left.
  ::  .unacked is kept: those acks still arrive on the command wire,
  ::  whatever the trust
  ::
  ++  mo-untrust-bot
    |=  bot=ship
    ^+  cor
    ?:  =(bot our.bowl)  cor
    =.  cor  (mo-kick-requests bot)
    =.  cor  (mo-close-reads bot)
    =.  cor  (emit %pass (mo-wire bot) %agent [bot %steward] %leave ~)
    =.  rewatch.models.state  (~(del by rewatch.models.state) bot)
    ?.  (~(has by entries.models.state) bot)  cor
    =.  entries.models.state  (~(del by entries.models.state) bot)
    (mo-give-local [%gone bot])
  ::
  ++  mo-kick-requests
    |=  bot=ship
    ^+  cor
    =/  paths=(list path)
      %~  tap  in
      %-  ~(gas in *(set path))
      %+  murn  ~(val by sup.bowl)
      |=  [=ship =path]
      ^-  (unit ^path)
      ?.  ?=([%v1 %models %request @ @ ~] path)  ~
      ?.  =(`bot (slaw %p i.t.t.t.path))  ~
      `path
    ?~  paths  cor
    (give %kick paths ~)
  ::
  ::  as +co-arm-rewatch
  ::
  ++  mo-arm-rewatch
    |=  bot=ship
    ^+  cor
    =/  attempt=@ud
      +(attempt:(~(gut by rewatch.models.state) bot [attempt=0 wake=*@da]))
    =/  wake=@da  (add now.bowl (rewatch-delay attempt))
    =.  rewatch.models.state
      (~(put by rewatch.models.state) bot [attempt wake])
    (emit %pass /models/rewatch/(scot %p bot)/(scot %da wake) %arvo %b %wait wake)
  ::
  ++  mo-rewatch
    |=  [bot=ship wake=@da]
    ^+  cor
    ?~  retry=(~(get by rewatch.models.state) bot)  cor
    ?.  =(wake wake.u.retry)  cor
    (mo-trust-bot bot)
  ::
  ::  as +co-handle-bot-sign
  ::
  ++  mo-handle-bot-sign
    |=  [bot=ship =sign:agent:gall]
    ^+  cor
    ?+  -.sign  cor
        %fact
      ?>  ?=(%steward-models-update-1 p.cage.sign)
      (mo-apply-bot-update bot !<(update:v1:sm q.cage.sign))
    ::
        %kick
      ?.  (~(has in bots.state) bot)  cor
      (mo-arm-rewatch bot)
    ::
        %watch-ack
      ?~  p.sign
        =.  rewatch.models.state  (~(del by rewatch.models.state) bot)
        cor
      =.  cor
        %:  mo-fail  %info  'Mirror Watch Nacked'
            ~['models mirror watch nacked']  u.p.sign
            ~['bot'^s+(scot %p bot)]
        ==
      ?.  (~(has in bots.state) bot)  cor
      (mo-arm-rewatch bot)
    ==
  ::
  ::  as +co-reject-fact
  ::
  ++  mo-reject-fact
    |=  [bot=ship kind=@tas why=@t]
    ^+  cor
    %:  mo-tell  %warn  'Mirror Fact Rejected'
        ~[(cat 3 'models mirror fact rejected: ' why)]
        ~['bot'^s+(scot %p bot) 'update'^s+kind]
    ==
  ::
  ::  as +co-apply-bot-update
  ::
  ++  mo-apply-bot-update
    |=  [bot=ship =update:v1:sm]
    ^+  cor
    ?-  -.update
        %set
      ?.  =(ship.update bot)  (mo-reject-fact bot %set 'another ship')
      ?.  (mo-valid models.update)  (mo-reject-fact bot %set 'invalid entry')
      ?:  =(`models.update (~(get by entries.models.state) bot))  cor
      =.  entries.models.state
        (~(put by entries.models.state) bot models.update)
      (mo-give-local update)
    ::
        %gone
      ?.  =(ship.update bot)  (mo-reject-fact bot %gone 'another ship')
      ?.  (~(has by entries.models.state) bot)  cor
      =.  entries.models.state  (~(del by entries.models.state) bot)
      (mo-give-local update)
    ==
  ::
  ::  as +co-reconcile: this also subscribes the trusted set on the
  ::  upgrade into %8
  ::
  ++  mo-reconcile
    ^+  cor
    %+  roll  ~(tap in bots.state)
    |=  [bot=ship =_cor]
    =/  retry  (~(get by rewatch.models.state.cor) bot)
    ?:  &(?=(^ retry) (gth wake.u.retry now.bowl))  cor
    (mo-trust-bot:mo-core:cor bot)
  ::
  ::  owner side
  ::
  ++  mo-req-path
    |=  [bot=ship id=request-id:v1:sm]
    ^-  path
    /v1/models/request/(scot %p bot)/(scot %uv id)
  ::
  ::  +mo-send-edit: relay a local client's edit to a bot this ship manages
  ::
  ::    every command to one bot goes on the same wire, one flow, so the
  ::    bot takes them in the order they were made and acks them in that
  ::    order. a bot that is offline acks nothing, so at most 64 wait for
  ::    their ack, and past that an edit crashes until the bot answers
  ::
  ++  mo-send-edit
    |=  [id=request-id:v1:sm bot=ship =edit:v1:sm]
    ^+  cor
    ?>  |(=(bot our.bowl) (~(has in bots.state) bot))
    ?>  (mo-valid-edit edit)
    =/  queue=(qeu request-id:v1:sm)
      (~(gut by unacked.models.state) bot ~)
    ?>  (lth (lent ~(tap to queue)) 64)
    =.  unacked.models.state
      (~(put by unacked.models.state) bot (~(put to queue) id))
    =.  cor
      %:  mo-tell  %dbug  'Edit Relayed'
          ~['relaying a model change to a bot']
          (mo-log-props id 'bot' bot)
      ==
    %-  emit
    :*  %pass  /models/command/(scot %p bot)
        %agent  [bot %steward]
        %poke  %steward-models-command-1
        !>(`command:v1:sm`[id now.bowl edit])
    ==
  ::
  ::  +mo-handle-command-sign: settle the oldest command sent to .bot
  ::
  ::    an ack is not the answer, which follows as a poke. a nack is: a
  ::    bot whose desk predates the module, or that has another owner,
  ::    did not take the command
  ::
  ++  mo-handle-command-sign
    |=  [bot=ship =sign:agent:gall]
    ^+  cor
    ?.  ?=(%poke-ack -.sign)  cor
    =/  queue=(qeu request-id:v1:sm)
      (~(gut by unacked.models.state) bot ~)
    ?~  queue  cor
    =/  [id=request-id:v1:sm rest=(qeu request-id:v1:sm)]
      ~(get to queue)
    =.  unacked.models.state
      ?~  rest  (~(del by unacked.models.state) bot)
      (~(put by unacked.models.state) bot rest)
    ?~  p.sign  cor
    =.  cor
      %:  mo-fail  %warn  'Edit Unsupported'
          ~['the bot did not take a model change']  u.p.sign
          (mo-log-props id 'bot' bot)
      ==
    (mo-give-response bot [id %error %unsupported ''])
  ::
  ::  +mo-poke-response: a bot's answer to a model change
  ::
  ::    only this ship or a trusted bot may answer, and the answer goes on
  ::    the path under the sender's name, so a bot settles only what was
  ::    sent to it. an answer over the message limit is given as %invalid
  ::
  ++  mo-poke-response
    |=  =response:v1:sm
    ^+  cor
    ?>  |(=(src.bowl our.bowl) (~(has in bots.state) src.bowl))
    ?:  (mo-valid-body body.response)
      (mo-give-response src.bowl response)
    =.  cor
      %:  mo-tell  %warn  'Response Rejected'
          ~['a bot\'s answer to a model change is over the message limit']
          (mo-log-props id.response 'bot' src.bowl)
      ==
    (mo-give-response src.bowl [id.response %error %invalid ''])
  ::
  ::  a client no longer watching has given the edit up, and the answer
  ::  is dropped
  ::
  ++  mo-give-response
    |=  [bot=ship =response:v1:sm]
    ^+  cor
    =/  route  (mo-req-path bot id.response)
    =.  cor  (give %fact ~[route] %steward-models-response-1 !>(response))
    (give %kick ~[route] ~)
  ::
  ::  bot side
  ::
  ++  mo-harness-path  `path`/v1/models/harness
  ::
  ++  mo-harness-online
    |=  feed=path
    ^-  ?
    %+  lien  ~(val by sup.bowl)
    |=  [=ship =path]
    &(=(ship our.bowl) =(path feed))
  ::
  ::  +mo-poke-command: hand the owner's edit to the harness, or answer
  ::  why not
  ::
  ::    only the configured owner is obeyed. a command that took longer
  ::    than +de-shelf to arrive is answered %expired, so a change is not
  ::    applied long after the owner stopped waiting. nothing is kept, so
  ::    a harness that connects later is not handed it
  ::
  ++  mo-poke-command
    |=  =command:v1:sm
    ^+  cor
    =/  own  owner.state
    ?>  ?&(?=(^ own) =(src.bowl u.own))
    ?:  (gth now.bowl (add sent.command de-shelf:de-core))
      (mo-refuse id.command %expired)
    ?.  (mo-valid-edit edit.command)
      (mo-refuse id.command %invalid)
    ?.  (mo-harness-online mo-harness-path)
      (mo-refuse id.command %harness-offline)
    =.  cor
      %:  mo-tell  %dbug  'Command Dispatched'
          ~['handing a model change to the harness']
          (mo-log-props id.command 'requester' src.bowl)
      ==
    %-  give
    :*  %fact  ~[mo-harness-path]  %steward-models-dispatch-1
        !>(`dispatch:v1:sm`[id.command src.bowl edit.command])
    ==
  ::
  ++  mo-refuse
    |=  [id=request-id:v1:sm =error:v1:sm]
    ^+  cor
    =.  cor
      %:  mo-tell  %info  'Command Refused'
          ~[(cat 3 'refusing a model change: ' error)]
          ['reason'^s+error (mo-log-props id 'requester' src.bowl)]
      ==
    (mo-send-response src.bowl [id %error error ''])
  ::
  ::  the answer goes to the requester the harness names, whoever the
  ::  owner is by then: the harness refuses an edit from a previous
  ::  owner, and that refusal has to reach it
  ::
  ++  mo-send-response
    |=  [requester=ship =response:v1:sm]
    ^+  cor
    %-  emit
    :*  %pass  /models/response
        %agent  [requester %steward]
        %poke  %steward-models-response-1
        !>(response)
    ==
  ::
  ::  the catalog
  ::
  ::    a read is a subscription the bot answers once. a client's read on
  ::    its own ship is one watch on the bot, and both close with the
  ::    answer. nothing is kept: gall holds the subscriptions. a read's
  ::    local path, its wire and its path on the bot carry the same
  ::    segments after their prefixes, as the client wrote them. the
  ::    wire and the bot's path also carry a token minted for the watch,
  ::    since a client may reuse an id while the harness still works on
  ::    the answer to its first read
  ::
  ++  mo-catalog-harness-path  `path`/v1/models/catalog/harness
  ::
  ++  mo-read-path
    |=  [bot=@ta id=@ta tail=path]
    ^-  path
    [%v1 %models %catalog bot id tail]
  ::
  ++  mo-read-wire
    |=  [bot=@ta id=@ta token=@ta tail=path]
    ^-  wire
    [%models %inquiry bot id token tail]
  ::
  ::  the open watch for a read, found from its local path's segments
  ::
  ++  mo-find-read-wire
    |=  [who=ship bot=@ta id=@ta tail=path]
    ^-  (unit wire)
    =/  wires=(list wire)
      %+  murn  ~(tap in ~(key by wex.bowl))
      |=  [=wire =ship =term]
      ^-  (unit ^wire)
      ?.  &(=(who ship) =(%steward term))  ~
      ?.  ?=([%models %inquiry @ @ @ *] wire)  ~
      ?.  &(=(bot i.t.t.wire) =(id i.t.t.t.wire) =(tail t.t.t.t.t.wire))  ~
      `wire
    ?~(wires ~ `i.wires)
  ::
  ++  mo-inquiry
    |=  tail=path
    ^-  inquiry:v1:sm
    ?+  tail  ~|(bad-inquiry+tail !!)
      [%providers @ ~]  [%providers (slav %t i.t.tail)]
      [%models @ @ ~]   [%models (slav %t i.t.tail) (slav %t i.t.t.tail)]
    ==
  ::
  ::  the answer goes on .paths, which are then closed
  ::
  ++  mo-give-catalog
    |=  [paths=(list path) =catalog:v1:sm]
    ^+  cor
    ?~  paths  cor
    =.  cor  (give %fact paths %steward-models-catalog-1 !>(catalog))
    (give %kick paths ~)
  ::
  ::  owner side
  ::
  ::  +mo-watch-read: relay a local client's read to a bot this ship
  ::  manages
  ::
  ::    one reader is one watch: a second reader on a path that already
  ::    has one is refused. gall has already put this reader in sup.bowl
  ::
  ++  mo-watch-read
    |=  [bot=@ta id=@ta tail=path]
    ^+  cor
    =/  who  (slav %p bot)
    =/  rid  (slav %uv id)
    ?>  |(=(who our.bowl) (~(has in bots.state) who))
    ?>  (mo-valid-inquiry (mo-inquiry tail))
    =/  read=path  (mo-read-path bot id tail)
    ?>  =(1 (lent (skim ~(val by sup.bowl) |=([ship =path] =(path read)))))
    =/  token=@ta  (scot %uv (end [3 16] eny.bowl))
    =/  =wire  (mo-read-wire bot id token tail)
    =.  cor
      %:  mo-tell  %dbug  'Catalog Read Relayed'
          ~['relaying a catalog read to a bot']
          (mo-log-props rid 'bot' who)
      ==
    %-  emit
    [%pass wire %agent [who %steward] %watch [%v1 %models %inquiry id token tail]]
  ::
  ::  +mo-handle-read-sign: the bot's answer, or why there is none
  ::
  ::    the answer is given to the reader and the watch left, so
  ::    nothing outlives the read. a refused watch, or a kick before any
  ::    answer, is %unavailable at once rather than at the client's
  ::    deadline
  ::
  ++  mo-handle-read-sign
    |=  [[bot=@ta id=@ta token=@ta tail=path] =sign:agent:gall]
    ^+  cor
    =/  who  (slav %p bot)
    =/  props  (mo-log-props (slav %uv id) 'bot' who)
    =/  read=path  (mo-read-path bot id tail)
    ?+  -.sign  cor
        %watch-ack
      ?~  p.sign  cor
      =.  cor
        %:  mo-fail  %info  'Catalog Watch Nacked'
            ~['the bot did not take a catalog read']  u.p.sign  props
        ==
      (mo-give-catalog ~[read] [%error %unavailable ''])
    ::
        %kick
      =.  cor
        %:  mo-tell  %info  'Catalog Read Kicked'
            ~['the bot closed a catalog read before answering']  props
        ==
      (mo-give-catalog ~[read] [%error %unavailable ''])
    ::
        %fact
      ?>  ?=(%steward-models-catalog-1 p.cage.sign)
      =+  !<(=catalog:v1:sm q.cage.sign)
      =/  valid  (mo-valid-catalog catalog)
      =?  cor  !valid
        %:  mo-tell  %warn  'Catalog Rejected'
            ~['a bot\'s catalog answer is over the limits']  props
        ==
      =.  cor  (mo-give-catalog ~[read] ?:(valid catalog [%error %invalid '']))
      (emit %pass (mo-read-wire bot id token tail) %agent [who %steward] %leave ~)
    ==
  ::
  ::  a reader that leaves first gives the read up
  ::
  ++  mo-leave-read
    |=  [bot=@ta id=@ta tail=path]
    ^+  cor
    =/  who  (slav %p bot)
    ?~  wire=(mo-find-read-wire who bot id tail)  cor
    (emit %pass u.wire %agent [who %steward] %leave ~)
  ::
  ++  mo-close-reads
    |=  bot=ship
    ^+  cor
    =/  reads=(list [bot=@ta id=@ta tail=path])
      %+  murn  ~(val by sup.bowl)
      |=  [=ship =path]
      ^-  (unit [bot=@ta id=@ta tail=^path])
      ?.  ?=([%v1 %models %catalog @ @ *] path)  ~
      ?.  =(`bot (slaw %p i.t.t.t.path))  ~
      `[i.t.t.t i.t.t.t.t t.t.t.t.t]:path
    %+  roll  reads
    |=  [read=[bot=@ta id=@ta tail=path] =_cor]
    =.  cor
      (mo-give-catalog:mo-core:cor ~[(mo-read-path read)] [%error %unavailable ''])
    ?~  wire=(mo-find-read-wire bot read)  cor
    (emit:cor %pass u.wire %agent [bot %steward] %leave ~)
  ::
  ::  bot side
  ::
  ::  every open read, or every one with .id, and .token when given
  ::
  ++  mo-inquiry-paths
    |=  [id=(unit request-id:v1:sm) token=(unit @uv)]
    ^-  (list path)
    %+  murn  ~(val by sup.bowl)
    |=  [=ship =path]
    ^-  (unit ^path)
    ?.  ?=([%v1 %models %inquiry @ @ *] path)  ~
    ?:  &(?=(^ id) !=(id (slaw %uv i.t.t.t.path)))  ~
    ?:  &(?=(^ token) !=(token (slaw %uv i.t.t.t.t.path)))  ~
    `path
  ::
  ::  +mo-watch-inquiry: hand the owner's read to the harness, or answer
  ::  why not
  ::
  ::    the watcher must be the configured owner, checked before
  ::    anything else. a read's id is its own, and so is its watch's
  ::    token: a read already open with either refuses the new one. the
  ::    question carries the token, and the harness echoes it, so a reply
  ::    reaches only the watch that asked. at most 16 reads are open at
  ::    once. gall has already put the new
  ::    one in sup.bowl, so both counts include it. with no harness on
  ::    the feed the read is answered %unavailable at once and closed
  ::
  ++  mo-watch-inquiry
    |=  [id=@ta token=@ta tail=path]
    ^+  cor
    =/  own  owner.state
    ?>  ?&(?=(^ own) =(src.bowl u.own))
    =/  rid  (slav %uv id)
    =/  tok  (slav %uv token)
    ?>  =(1 (lent (mo-inquiry-paths `rid ~)))
    ?>  =(1 (lent (mo-inquiry-paths ~ `tok)))
    =/  =inquiry:v1:sm  (mo-inquiry tail)
    ?>  (mo-valid-inquiry inquiry)
    ?>  %+  lte
          %-  lent
          %+  skim  ~(val by sup.bowl)
          |=([ship =path] ?=([%v1 %models %inquiry @ @ *] path))
        16
    =/  props  (mo-log-props rid 'requester' src.bowl)
    ?.  (mo-harness-online mo-catalog-harness-path)
      =.  cor
        %:  mo-tell  %info  'Catalog Unavailable'
            ~['no harness to take a catalog read']  props
        ==
      %+  mo-give-catalog  ~[[%v1 %models %inquiry id token tail]]
      [%error %unavailable '']
    =.  cor
      %:  mo-tell  %dbug  'Catalog Dispatched'
          ~['handing a catalog read to the harness']  props
      ==
    %-  give
    :*  %fact  ~[mo-catalog-harness-path]  %steward-models-question-1
        !>(`question:v1:sm`[rid tok src.bowl inquiry])
    ==
  ::
  ::  +mo-poke-reply: the harness's answer to a read
  ::
  ::    it goes only on the open watch with both its id and its token. a
  ::    reply matching none, for a read given up, closed or replaced by a
  ::    newer one under the same id, is dropped. an answer over the
  ::    limits is given as %invalid
  ::
  ++  mo-poke-reply
    |=  =reply:v1:sm
    ^+  cor
    ?>  =(src.bowl our.bowl)
    =/  paths  (mo-inquiry-paths `id.reply `token.reply)
    ?~  paths  cor
    ?:  (mo-valid-catalog catalog.reply)
      (mo-give-catalog paths catalog.reply)
    =.  cor
      %:  mo-tell  %warn  'Catalog Reply Rejected'
          ~['the harness\'s catalog answer is over the limits']
          ~['requestId'^s+(scot %uv id.reply)]
      ==
    (mo-give-catalog paths [%error %invalid ''])
  ::
  ::  a new owner closes every read still open, so no answer reaches the
  ::  owner it replaced
  ::
  ++  mo-kick-inquiries
    ^+  cor
    =/  paths  (mo-inquiry-paths ~ ~)
    ?~  paths  cor
    (give %kick paths ~)
  --
--
