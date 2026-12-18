::  Opt-in: -test /=harness=/tests-integration/harness-tlon-reload
::  Keep full-agent construction out of the default 2 GB loom unit suite.
/-  t=harness-tlon, hh=harness-hand
/+  *test-agent, migrate=harness-tlon-migrate
/=  adapter  /app/harness-tlon
/=  up  /tests/harness-upgrade
|%
::  Load saved state with every scry answered %.n, as before.
::
++  load
  |=  saved=vase
  =/  m  (mare ,[(list card) state-14:t])
  ^-  form:m
  ;<  ~                bind:m  (jab-bowl |=(b=bowl b(now ~2026.9.6)))
  ;<  ~                bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  caz=(list card)  bind:m  (do-load adapter `saved)
  ;<  =vase            bind:m  get-save
  (pure:m caz !<(state-14:t vase))
::
++  reload
  |=  phase=?(%fetch %put %grant %hosted-put)
  =/  m  (mare ,state-14:t)
  ^-  form:m
  =/  state=state-14:t  *state-14:t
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
  ;<  [caz=(list card) loaded=state-14:t]  bind:m  (load !>(state))
  ::  Reload may cancel the old duct and publish a result, never request HTTP.
  ;<  ~  bind:m
    (ex-equal !>((lien caz |=(c=card ?=([%pass * %arvo %i %request *] c)))) !>(|))
  (pure:m loaded)
::
++  test-reload-retains-pending-browser-form-without-publishing-its-url
  =/  state  *state-14:t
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
  ;<  [caz=(list card) loaded=state-14:t]  bind:m  (load saved)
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
  ;<  [caz=(list card) saved=state-14:t]  bind:m  (load !>(old))
  ;<  ~  bind:m  (ex-equal !>(=(~ browser-entries.saved)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(automation.saved) !>(*automation:t))
  (ex-equal !>(next-notice.saved) !>(17))
::
++  test-native-download-reload-is-known-not-uploaded
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  state=state-14:t  bind:m  (reload %fetch)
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
  ;<  state=state-14:t  bind:m  (reload %grant)
  =/  receipt  (~(got by tool-receipts.state) 0v1)
  %+  ex-equal
    !>  ?&  =(~ uploads.state)  =(%uncertain stage.receipt)
            ?=(^ (find "Tlon hand reloaded" (trip body.receipt)))
            ?=(^ (find "No image PUT was sent" (trip body.receipt)))
        ==
  !>(&)
++  test-hosted-put-reload-discards-bytes-without-retrying
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  state=state-14:t  bind:m  (reload %hosted-put)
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
  ;<  [caz=(list card) loaded=state-14:t]  bind:m  (load !>(old))
  =/  pokes=(list [@tas *])
    %+  murn  caz
    |=  c=card
    ?.  ?=([%pass * %agent * %poke *] c)  ~
    `[p.cage.task.q.c q.q.cage.task.q.c]
  =/  disable  (rap 3 'tlon-disable-' (scot %uv (sham ['room' 5])) ~)
  ;<  ~  bind:m
    %+  ex-equal
      !>  ?&  (lien pokes |=(p=[@tas *] =(p [%harness-hand disable %enable 'binding-room' |])))
              (lien pokes |=(p=[@tas *] =(p [%harness-action-1 %fence 'room'])))
          ==
    !>(&)
  ;<  ~  bind:m
    %+  ex-equal
      !>  %+  lien  pokes
          |=  p=[@tas *]
          |(=(p [%harness-action-1 %fence 'dm']) ?=([%harness-hand * %enable %binding-dm *] p))
    !>(|)
  (ex-equal !>(~(key by lanes.loaded)) !>((silt ~['dm'])))
::
::  Each upload is retired into its receipt, and the wake is the unfinished
::  send's timeout. The hand is disabled, so no other deadline applies. A
::  schedule of each delivery mode reloads as it was saved, through the
::  agent's load, which also asks the migration what it drops.
++  from-eleven
  ^-  state-14:t
  =/  e  (before-13:up without-proofs:up)
  =/  clear-names  |=(n=task-names:t n(failure ~))
  =/  clear-edit
    |=  ed=task-edit:t
    ed(names (bind names.ed |=([id=@uv n=task-names:t] [id (clear-names n)])))
  =/  clear-delivery  |=(d=delivery:t d(target ~))
  %=  e
    names.automation  (~(run by names.automation.e) clear-names)
    edits.automation  (~(run by edits.automation.e) clear-edit)
    deliveries  (~(run by deliveries.e) clear-delivery)
  ==
++  test-reload-keeps-populated-state
  =/  e  populated-14:up
  =/  row  (~(got by schedules.automation.e) 0v7a)
  =.  schedules.automation.e
    (~(put by schedules.automation.e) 0v7f row(delivery %none))
  (expect-populated-reload !>(e) e)
++  test-version-thirteen-upgrade-keeps-both-delivery-modes-and-invite-list
  =/  old  populated-13:up
  =/  row  (~(got by schedules.automation.old) 0v7a)
  =.  schedules.automation.old
    (~(put by schedules.automation.old) 0v7f row(delivery %none))
  (expect-populated-reload !>(old) [%14 ~ +.old])
::  A populated %12 keeps every field and starts with no ship on the group
::  invite list.
::
++  test-version-twelve-upgrade-keeps-populated-state
  (expect-populated-reload !>(populated-12:up) (before-13:up without-proofs:up))
::  A populated %11 keeps every field, with no failure destinations or pinned targets.
::
++  test-version-eleven-upgrade-keeps-populated-state
  (expect-populated-reload !>(populated-11:up) from-eleven)
::  A populated %10 keeps every field, and each snapshot row posts its
::  runs' replies.
::
++  test-version-ten-upgrade-keeps-populated-state
  (expect-populated-reload !>(populated-10:up) from-eleven)
::  A populated %9 keeps every field, with the switch on and owner-listen
::  off in its %off channel.
::
++  test-version-nine-upgrade-keeps-populated-state
  =/  e  (before-10:up from-eleven)
  (expect-populated-reload !>(populated-9:up) e(owner-listen.policy &))
::  A populated %8 keeps every field and starts with no deferred conversations.
::
++  test-version-eight-upgrade-keeps-populated-state
  =/  e  (before-10:up from-eleven)
  =.  owner-listen.policy.e  &
  (expect-populated-reload !>(populated-8:up) e(deferred ~))
::  A populated %7 keeps every field and every request, each for its place.
::
++  test-version-seven-upgrade-keeps-populated-state
  =/  e  (before-10:up from-eleven)
  =.  owner-listen.policy.e  &
  (expect-populated-reload !>(populated-7:up) e(deferred ~, approvals approvals-from-7:up))
::  A populated %6 keeps every field and starts with no approval request.
::
++  test-version-six-upgrade-keeps-populated-state
  =/  e  (before-10:up from-eleven)
  =.  owner-listen.policy.e  &
  (expect-populated-reload !>(populated-6:up) e(deferred ~, approvals *approvals:t))
::  A populated %5 keeps every field and starts with no per-place grant or
::  approval request.
::
++  test-version-five-upgrade-keeps-populated-state
  =/  e  (before-10:up from-eleven)
  =.  owner-listen.policy.e  &
  %+  expect-populated-reload  !>(populated-5:up)
  e(deferred ~, approvals *approvals:t, place-cuts ~, dm-grants.policy ~, channel-grants.policy ~)
::  A populated %4 keeps every field and starts with no automation, per-place
::  grant or approval request.
::
++  test-version-four-upgrade-keeps-populated-state
  =/  e  (before-10:up from-eleven)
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
  |=  [saved=vase e=state-14:t]
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  retire
    |=  [s=state-14:t id=@uv stage=?(%done %uncertain) body=@t]
    ^-  state-14:t
    =/  receipt  (~(got by tool-receipts.s) id)
    s(tool-receipts (~(put by tool-receipts.s) id receipt(stage stage, body body)))
  =.  e
    %:  retire  e  0v8a  %done
      'failed: download stopped before any upload was dispatched (Tlon hand reloaded)'
    ==
  =.  e
    %:  retire  e  0v8b  %uncertain
      'uncertain: upload was dispatched but acceptance is unknown (Tlon hand reloaded). Do not automatically repeat this action.'
    ==
  =.  e
    %:  retire  e  0v8c  %uncertain
      'uncertain: hosted upload-URL request (Tlon hand reloaded). No image PUT was sent, but allocation may have occurred. Do not automatically repeat this action.'
    ==
  =.  e
    %:  retire  e  0v8d  %uncertain
      'uncertain: upload was dispatched but acceptance is unknown (Tlon hand reloaded). Do not automatically repeat this action.'
    ==
  =.  uploads.e  ~
  =.  wake.e  `(add at:(~(got by tool-receipts.e) 0v8e) ~m1)
  ;<  [* loaded=state-14:t]  bind:m  (load saved)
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
++  test-reload-ignores-the-previous-heartbeat
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start=@da  ~2026.9.6
  =/  old=@da  (add start ~h1)
  =/  due=@da  (add old ~m1)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now start)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load adapter `!>(*state-14:t))
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  saved=vase  bind:m  get-save
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add start ~m1))))
  ;<  *  bind:m  (do-load adapter `saved)
  ;<  *  bind:m  (do-arvo /boot [%behn %wake ~])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now old)))
  ;<  stale=(list card)  bind:m  (do-arvo /telemetry/heartbeat/(scot %da old) [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>(stale) !>(~))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now due)))
  ;<  live=(list card)  bind:m  (do-arvo /telemetry/heartbeat/(scot %da due) [%behn %wake ~])
  =/  next=@da  (add due ~h1)
  =/  wait=card  [%pass /telemetry/heartbeat/(scot %da next) %arvo %b %wait next]
  (ex-equal !>(live) !>(~[wait]))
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
  =/  enabled=state-14:t  *state-14:t
  =.  enabled
    %=  enabled
      owner-initialized  1
      policy  [& `~zod ~ %mentions ~ ~ ~ ~ & ~ ~]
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
  (ex-equal !>((lien moon-caz |=(c=card =(c boot-card)))) !>(&))
--
