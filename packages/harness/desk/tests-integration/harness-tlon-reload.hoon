::  Opt-in: -test /=harness=/tests-integration/harness-tlon-reload
::  Keep full-agent construction out of the default 2 GB loom unit suite.
/-  t=harness-tlon, hh=harness-hand, dv=channels-ver
/+  *test-agent, migrate=harness-tlon-migrate
/=  adapter  /app/harness-tlon
/=  up  /tests/harness-upgrade
|%
::  Load saved state with every scry answered %.n, as before.
::
++  load
  |=  saved=vase
  =/  m  (mare ,[(list card) state-10:t])
  ^-  form:m
  ;<  ~                bind:m  (jab-bowl |=(b=bowl b(now ~2026.9.6)))
  ;<  ~                bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  caz=(list card)  bind:m  (do-load adapter `saved)
  ;<  =vase            bind:m  get-save
  (pure:m caz !<(state-10:t vase))
::
++  reload
  |=  phase=?(%fetch %put %grant %hosted-put)
  =/  m  (mare ,state-10:t)
  ^-  form:m
  =/  state=state-10:t  *state-10:t
  =.  uploads.state
    %-  my
    :~  :*  0v1
            ^-  upload:t
            [phase 0v2 'key' 'image/png' 'https://storage.googleapis.com/bucket/key' [2 1]]
        ==
    ==
  =.  tool-receipts.state
    %-  my
    ~[[0v1 `tool-receipt:t`[['s' 1 ['call' 'tlon_upload_image' '{}']] %sending '' ~2026.9.6]]]
  ;<  [caz=(list card) loaded=state-10:t]  bind:m  (load !>(state))
  ::  Reload may cancel the old duct and publish a result, never request HTTP.
  ;<  ~  bind:m
    (ex-equal !>((lien caz |=(c=card ?=([%pass * %arvo %i %request *] c)))) !>(|))
  (pure:m loaded)
::
++  test-reload-retains-pending-browser-form-without-publishing-its-url
  =/  state  *state-10:t
  =.  enabled.policy.state  |
  =/  deadline  (add ~2026.9.6 ~s10)
  =/  form=browser-entry:t  [deadline [%wait [%form 'http://127.0.0.1/credential-result/fixture']]]
  =.  browser-entries.state  (my ~[[0v1 form]])
  =.  tool-receipts.state
    (my ~[[0v1 [['s' 1 ['call' 'browser_secure_entry' '{}']] %sending '' ~2026.9.6]]])
  (expect-browser-form-kept !>(state) browser-entries.state deadline)
::  A form pending when a %4 desk saved survives the upgrade the same way.
::
++  test-version-four-save-keeps-its-pending-browser-form
  =/  old  *state-4:migrate
  =.  enabled.policy.old  |
  =/  deadline  (add ~2026.9.6 ~s10)
  =/  form=browser-entry-4:migrate
    [deadline [%wait [%form 'http://127.0.0.1/credential-result/fixture']]]
  =.  browser-entries.old  (my ~[[0v1 form]])
  =.  tool-receipts.old
    (my ~[[0v1 [['s' 1 ['call' 'browser_secure_entry' '{}']] %sending '' ~2026.9.6]]])
  (expect-browser-form-kept !>(old) browser-entries.old deadline)
::
++  expect-browser-form-kept
  |=  [saved=vase entries=(map @uv browser-entry:t) deadline=@da]
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) loaded=state-10:t]  bind:m  (load saved)
  ;<  watched=(list card)  bind:m  (do-watch /tools/0v1)
  ;<  ~  bind:m  (ex-equal !>(watched) !>(~))
  ;<  ~  bind:m  (ex-equal !>(automation.loaded) !>(*automation:t))
  ;<  ~  bind:m  (ex-equal !>(browser-entries.loaded) !>(entries))
  (ex-equal !>(wake.loaded) !>(`deadline))
::
++  test-version-three-save-loads-as-version-six
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  old  *state-3:migrate
  =.  enabled.policy.old  |
  =.  next-notice.old  17
  ;<  [caz=(list card) saved=state-10:t]  bind:m  (load !>(old))
  ;<  ~  bind:m  (ex-equal !>(=(~ browser-entries.saved)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(automation.saved) !>(*automation:t))
  (ex-equal !>(next-notice.saved) !>(17))
::
++  test-native-download-reload-is-known-not-uploaded
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  state=state-10:t  bind:m  (reload %fetch)
  =/  receipt  (~(got by tool-receipts.state) 0v1)
  %+  ex-equal
    !>  ?&  =(~ uploads.state)  =(%done stage.receipt)
            ?=(^ (find "before any upload" (trip body.receipt)))
        ==
  !>(&)
++  test-hosted-grant-reload-is-uncertain-without-claiming-a-put
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  state=state-10:t  bind:m  (reload %grant)
  =/  receipt  (~(got by tool-receipts.state) 0v1)
  %+  ex-equal
    !>  ?&  =(~ uploads.state)  =(%uncertain stage.receipt)
            ?=(^ (find "no image PUT was sent" (trip body.receipt)))
        ==
  !>(&)
++  test-hosted-put-reload-discards-bytes-without-retrying
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  state=state-10:t  bind:m  (reload %hosted-put)
  %+  ex-equal
    !>(&(=(~ uploads.state) =(%uncertain stage:(~(got by tool-receipts.state) 0v1))))
  !>(&)
::  Per-speaker channel conversations do not survive the upgrade to shared
::  sessions. A ready one's binding may still hold queued input, so loading
::  disables it and fences its session; a kept DM is left alone.
::
++  test-load-disables-and-fences-dropped-channel-bindings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  room=destination:t  [%channel [%chat ~lux %test] ~]
  =/  dm=destination:t  [%dm ~bus ~]
  =/  old  *state-2:migrate
  =.  old
    %=  old
      epoch  5
      identities  (my ~[[[~bus room] 'room'] [[~bus dm] 'dm']])
      lanes  (my ~[['room' [~bus room 4 ~]] ['dm' [~bus dm 4 ~]]])
      routes  (my ~[['room' ['binding-room' %ready]] ['dm' ['binding-dm' %ready]]])
    ==
  ;<  [caz=(list card) loaded=state-10:t]  bind:m  (load !>(old))
  =/  pokes=(list [@tas *])
    %+  murn  caz
    |=  c=card
    ?.  ?=([%pass * %agent * %poke *] c)  ~
    `[p.cage.task.q.c q.q.cage.task.q.c]
  =/  disable  (rap 3 'tlon-disable-' (scot %uv (sham ['room' 5])) ~)
  ;<  ~  bind:m
    %+  ex-equal
      !>  ?&  (lien pokes |=(p=[@tas *] =(p [%harness-hand disable %enable 'binding-room' |])))
              (lien pokes |=(p=[@tas *] =(p [%harness-action %fence 'room'])))
          ==
    !>(&)
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  lien  pokes
          |=  p=[@tas *]
          |(=(p [%harness-action %fence 'dm']) ?=([%harness-hand * %enable %binding-dm *] p))
    !>(|)
  (ex-equal !>(~(key by lanes.loaded)) !>((silt ~['dm'])))
::
::  Each upload is retired into its receipt, and the wake is the unfinished
::  send's timeout. The hand is disabled, so no other deadline applies.
++  test-reload-keeps-populated-state
  (expect-populated-reload !>(populated-10:up) populated-10:up)
::  A populated %9 keeps every field, with the switch on and its %off
::  channel muted.
::
++  test-version-nine-upgrade-keeps-populated-state
  =/  e  populated-10:up
  (expect-populated-reload !>(populated-9:up) e(owner-listen.policy &))
::  A populated %8 keeps every field and starts with no deferred conversations.
::
++  test-version-eight-upgrade-keeps-populated-state
  =/  e  populated-10:up
  =.  owner-listen.policy.e  &
  (expect-populated-reload !>(populated-8:up) e(deferred ~))
::  A populated %7 keeps every field and every request, each for its place.
::
++  test-version-seven-upgrade-keeps-populated-state
  =/  e  populated-10:up
  =.  owner-listen.policy.e  &
  (expect-populated-reload !>(populated-7:up) e(deferred ~, approvals approvals-from-7:up))
::  A populated %6 keeps every field and starts with no approval request.
::
++  test-version-six-upgrade-keeps-populated-state
  =/  e  populated-10:up
  =.  owner-listen.policy.e  &
  (expect-populated-reload !>(populated-6:up) e(deferred ~, approvals *approvals:t))
::  A populated %5 keeps every field and starts with no per-place grant or
::  approval request.
::
++  test-version-five-upgrade-keeps-populated-state
  =/  e  populated-10:up
  =.  owner-listen.policy.e  &
  %+  expect-populated-reload  !>(populated-5:up)
  e(deferred ~, approvals *approvals:t, place-cuts ~, dm-grants.policy ~, channel-grants.policy ~)
::  A populated %4 keeps every field and starts with no automation, per-place
::  grant or approval request.
::
++  test-version-four-upgrade-keeps-populated-state
  =/  e  populated-10:up
  =.  owner-listen.policy.e  &
  %+  expect-populated-reload  !>(populated-4:up)
  %=  e
    deferred  ~
    approvals  *approvals:t
    automation  *automation:t
    place-cuts  ~
    dm-grants.policy  ~
    channel-grants.policy  ~
  ==
::  The reload retires uploads that were in flight; every other field stays.
::
++  expect-populated-reload
  |=  [saved=vase e=state-10:t]
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  retire
    |=  [s=state-10:t id=@uv stage=?(%done %uncertain) body=@t]
    ^-  state-10:t
    =/  receipt  (~(got by tool-receipts.s) id)
    s(tool-receipts (~(put by tool-receipts.s) id receipt(stage stage, body body)))
  =.  e
    %:  retire  e  0v8a  %done
      'failed: image download retired before any upload was dispatched'
    ==
  =.  e
    %:  retire  e  0v8b  %uncertain
      'uncertain: upload was dispatched but its acceptance is not known; do not automatically repeat this action'
    ==
  =.  e
    %:  retire  e  0v8c  %uncertain
      'uncertain: hosted upload-URL request was retired; no image PUT was sent, but allocation may have occurred; do not automatically repeat this action'
    ==
  =.  e
    %:  retire  e  0v8d  %uncertain
      'uncertain: upload was dispatched but its acceptance is not known; do not automatically repeat this action'
    ==
  =.  uploads.e  ~
  =.  wake.e  `(add at:(~(got by tool-receipts.e) 0v8e) ~m1)
  ;<  [* loaded=state-10:t]  bind:m  (load saved)
  (ex-same:up !>(loaded) !>(e))
::  A moon with no explicit owner takes its parent as owner on the first load
::  only, and cuts off the owner's history before then. An owner cleared
::  later stays cleared.
++  test-reload-initializes-owner-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  parent=@p  ~sampel-palnet
  =/  first=@da  ~2026.9.6
  =/  e  unowned:up
  =.  e  e(owner-initialized 1, owner.policy `parent, cuts (my ~[[parent first]]))
  ::  A disabled hand is not watching.
  =.  watching.e  |
  ::  Jael names the moon's parent; every other scry answers %.n, as above.
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our (add parent (bex 32)), now first)))
  ;<  ~  bind:m  (set-scry-gate |=(p=path ?:(?=([%j *] p) `!>(parent) `!>(|))))
  ;<  *  bind:m  (do-load adapter `!>(unowned:up))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  once=vase  bind:m  get-save
  ;<  ~  bind:m  (ex-same:up once !>(e))
  =.  e  e(owner.policy ~)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add first ~d1))))
  ;<  *  bind:m  (do-load adapter `!>(e))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  twice=vase  bind:m  get-save
  (ex-same:up twice !>(e))
::  Loading or initializing the adapter defers boot to a zero-delay timer and
::  performs no scries.
::
++  test-load-defers-boot-and-reads-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  now=@da  ~2026.9.6
  =/  parent=@p  ~sampel-palnet
  =/  forbid
    %-  set-scry-gate
    |=  =path
    ~|([%scry-during-load path] !!)
  =/  boot-card=card  [%pass /boot %arvo %b %wait +(now)]
  ::  on-init emits only the boot deferral and reads nothing.
  ;<  ~  bind:m  forbid
  ;<  init-caz=(list card)  bind:m  (do-init %harness-tlon adapter)
  ;<  init-bowl=bowl  bind:m  get-bowl
  ;<  ~  bind:m
    (ex-equal !>(init-caz) !>(`(list card)`~[[%pass /boot %arvo %b %wait +(now.init-bowl)]]))
  ::  on-load of an enabled, online hand with Lens and watches reads nothing.
  =/  enabled=state-10:t  *state-10:t
  =.  enabled
    %=  enabled
      owner-initialized  1
      policy  [& `~zod ~ %mentions ~ ~ ~ ~ & ~]
      watching  &
      activity-through  ~2026.9.5
      lens  [& `~zod ~2026.9.5 ~ '']
    ==
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    %=  b  wex
      %-  ~(gas by wex.b)
      :~  [[/head ~zod %harness] [& /hand-events]]
          [[/activity ~zod %activity] [& /v6]]
      ==
    ==
  ;<  ~  bind:m  forbid
  ;<  load-caz=(list card)  bind:m  (do-load adapter `!>(enabled))
  ;<  ~  bind:m  (ex-equal !>((lien load-caz |=(c=card =(c boot-card)))) !>(&))
  ::  on-load of an unowned moon defers owner initialization too.
  ;<  ~  bind:m  (set-bowl %*(. *bowl our (add parent (bex 32)), src (add parent (bex 32)), now now))
  ;<  ~  bind:m  forbid
  ;<  moon-caz=(list card)  bind:m  (do-load adapter `!>(unowned:up))
  ;<  ~  bind:m  (ex-equal !>((lien moon-caz |=(c=card =(c boot-card)))) !>(&))
  ::  on-load of a state from before 10 defers its channel mutes to boot.
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m  forbid
  ;<  nine-caz=(list card)  bind:m  (do-load adapter `!>(*state-9:migrate))
  =/  foreign-card=card  [%pass /boot/foreign %arvo %b %wait +(now)]
  (ex-equal !>((lien nine-caz |=(c=card =(c foreign-card)))) !>(&))
::  The bot ~zod has joined a channel it hosts, one its owner ~nec hosts and
::  one ~bus hosts, and holds a stub of ~bus's %stub from a denied first join.
::  Boot answers %channels' channels, whether %channels and %harness run as
::  .running says, and %.n to everything else.
::
++  joined
  ^-  v-channels:v10:dv
  =/  live  *v-channel:v10:dv
  =.  load.net.live  &
  %-  my
  :~  [[%chat ~zod %mine] live]
      [[%chat ~nec %home] live]
      [[%chat ~bus %away] live]
      [[%chat ~bus %stub] *v-channel:v10:dv]
  ==
++  boot-scry
  |=  running=?
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ ?(%channels %harness) @ %$ ~] path)  `!>(running)
  ?:  ?=([%gx @ %channels @ %v5 %v-channels %noun ~] path)  `!>(joined)
  `!>(|)
++  muted-now
  =/  m  (mare ,(set nest:dv))
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m muted.policy:!<(state-10:t vase))
++  muted-at-boot
  |=  [=wire saved=(unit vase)]
  =/  m  (mare ,(set nest:dv))
  ^-  form:m
  =/  now=@da  ~2026.9.6
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m  (set-scry-gate (boot-scry &))
  ;<  *  bind:m  ?~(saved (do-init %harness-tlon adapter) (do-load adapter saved))
  ;<  *  bind:m  (do-arvo wire [%behn %wake ~])
  muted-now
::  An upgrade from before state 10 mutes, at boot, each joined channel that
::  neither the bot nor an owner hosts, besides the channels whose own rule
::  kept the owner out. A stub left by a denied join is not muted. A fresh
::  install and a load of state 10 mute nothing.
::
++  test-an-upgrade-mutes-the-channels-another-ship-hosts-and-nothing-else-does
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  old  *state-9:migrate
  =.  old  old(owner-initialized 1, enabled.policy |, owner.policy `~nec)
  =.  channels.policy.old  (my ~[[[%chat ~zod %quiet] [%mentions |]]])
  ;<  upgraded=(set nest:dv)  bind:m  (muted-at-boot /boot/foreign `!>(old))
  ;<  ~  bind:m
    (ex-equal !>(upgraded) !>((silt `(list nest:dv)`~[[%chat ~bus %away] [%chat ~zod %quiet]])))
  ;<  fresh=(set nest:dv)  bind:m  (muted-at-boot /boot ~)
  ;<  ~  bind:m  (ex-equal !>(fresh) !>(`(set nest:dv)`~))
  =/  ten  *state-10:t
  =.  ten  ten(owner-initialized 1, policy [| `~nec ~ %mentions ~ ~ ~ ~ & ~])
  ;<  loaded=(set nest:dv)  bind:m  (muted-at-boot /boot `!>(ten))
  (ex-equal !>(loaded) !>(`(set nest:dv)`~))
::  With %channels not running at the upgrade's boot, the mutes wait a
::  minute on /boot/mute and are made at the first such wake where it runs.
::  That wake repeats none of boot: it refreshes no peers.
::
++  test-an-upgrade-mutes-once-channels-runs
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  now=@da  ~2026.9.6
  =/  old  *state-9:migrate
  =.  old  old(owner-initialized 1, enabled.policy |, owner.policy `~nec)
  =/  again=card  [%pass /boot/mute %arvo %b %wait (add now ~m1)]
  ;<  ~  bind:m  (set-bowl %*(. *bowl our ~zod, src ~zod, now now))
  ;<  ~  bind:m  (set-scry-gate (boot-scry |))
  ;<  *  bind:m  (do-load adapter `!>(old))
  ;<  boot-caz=(list card)  bind:m  (do-arvo /boot/foreign [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((lien boot-caz |=(c=card =(c again)))) !>(&))
  ;<  before=(set nest:dv)  bind:m  muted-now
  ;<  ~  bind:m  (ex-equal !>(before) !>(`(set nest:dv)`~))
  ;<  ~  bind:m  (set-scry-gate (boot-scry &))
  ;<  mute-caz=(list card)  bind:m  (do-arvo /boot/mute [%behn %wake ~])
  ;<  ~  bind:m
    %+  ex-equal  !>(|)
    !>  %+  lien  mute-caz
        |=  c=card
        |(=(c again) ?=([%pass [%peer-access *] *] c))
  ;<  after=(set nest:dv)  bind:m  muted-now
  (ex-equal !>(after) !>((silt `(list nest:dv)`~[[%chat ~bus %away]])))
--
