/-  *harness-store, hn=harness-notes, runner=harness-runner
::  Opt-in full-agent evaluation: -test /=harness=/tests-integration/harness-reload
/+  *test-agent, notes=harness-notes
/=  head  /app/harness
/=  up  /tests/harness-upgrade
/=  observed  /tests/harness-observe
|%
::  Existing agents are live, but their new endpoints are not loaded yet.
::  A data scry during reload must fail rather than be silently stubbed.
::
++  live-only
  (set-scry-gate |=(p=path ?:(?=([%gu *] p) `!>(&) ~)))
++  reload
  |=  saved=vase
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod)))
  ;<  ~  bind:m  live-only
  (do-load head `saved)
++  watches
  |=  cards=(list card)
  (skim cards |=(c=card ?=([%pass * %agent * %watch *] c)))
++  test-reload-opens-missing-subscriptions
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (reload !>(*current-state))
  (ex-equal !>((lent (watches caz))) !>(1))
++  test-reload-reopens-acp-and-leaves-retired-mirror
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  Gall kept both subscriptions across the code reload.
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    =.  wex.b  (~(put by wex.b) [/acp/watch ~zod %acp] [& /v1/agent])
    =.  wex.b  (~(put by wex.b) [/harness-grub/sessions ~zod %harness-grub] [& /client/sessions])
    b
  =/  saved=current-state  *current-state
  =.  sessions.saved  (my ~[['peer--~nec' [~ 1]]])
  ;<  caz=(list card)  bind:m  (reload !>(saved))
  ;<  ~  bind:m  (ex-equal !>((lent (watches caz))) !>(1))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien caz |=(c=card ?=([%pass [%acp %watch ~] %agent * %leave ~] c))))
    !>(&)
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien caz |=(c=card ?=([%pass [%acp %watch ~] %agent * %watch *] c))))
    !>(&)
  ::  An earlier release mirrored sessions into a second agent.
  %+  ex-equal
    !>((lien caz |=(c=card ?=([%pass [%harness-grub %sessions ~] %agent * %leave ~] c))))
  !>(&)
++  test-reload-reobserves-sent-notes-write-without-dispatching-it-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  now=@da  ~2026.9.12
  =/  saved=current-state  *current-state
  =/  args=json
    %-  pairs:enjs:format
    ~[['title' %s 'Reload fixture'] ['body' %s 'Already dispatched']]
  =/  prepared
    %:  prepare:notes
      workspace.saved
      workspace-notes.saved
      [%native 'reload']
      'artifact-create'
      args
      'doc'
      now
      0v42
    ==
  ?>  ?=(%& -.prepared)
  =.  pending.workspace-notes.saved  `p.prepared(sent &)
  =/  rid  (request-id:notes p.prepared)
  ::  These cards are inspected, never delivered to the installed Notes agent.
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now now)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  loaded=(list card)  bind:m  (do-load head `!>(saved))
  ;<  after-load=vase  bind:m  get-save
  ;<  acked=(list card)  bind:m
    (do-agent /artifact-notes/request/(scot %uv rid) [~zod %notes] [%watch-ack ~])
  ;<  after-ack=vase  bind:m  get-save
  =/  emitted=(list card)  (weld loaded acked)
  ;<  ~  bind:m
    %+  ex-equal
      !>(pending.workspace-notes:!<(current-state after-load))
    !>(pending.workspace-notes.saved)
  ;<  ~  bind:m
    %+  ex-equal
      !>(pending.workspace-notes:!<(current-state after-ack))
    !>(pending.workspace-notes.saved)
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien loaded |=(c=card ?=([%pass [%artifact-notes %request *] %agent * %watch *] c))))
    !>(&)
  %+  ex-equal
    !>((lien emitted |=(c=card ?=([%pass * %agent * %poke %notes-action-1 *] c))))
  !>(|)
::  The reload clears the saved wakes and runner streams, then re-arms each
::  wake from the populated work: the queued corpus scope and pending memory
::  capture, plus one-tick wakes for the parked runner job and active schedule
::  so both run once every agent on the desk has loaded.
++  test-reload-keeps-populated-state
  (expect-populated-reload !>(populated:up) expected-current:up)
::  A save from before schedules had a delivery mode reloads with each
::  schedule posting its runs and the active one's wake armed, as above.
++  test-the-delivery-update-keeps-populated-state
  (expect-populated-reload !>(head-9:up) expected-9:up)
::  A save from before corpus records gained tool names and scope stats
::  reloads with its scopes queued for rebuild and every other field intact.
++  test-the-corpus-update-keeps-populated-state
  (expect-populated-reload !>(head-4:up) expected-4:up)
::  A save from before model settings became optional reloads as the
::  corpus update does, its parked runner job included.
++  test-the-model-settings-update-keeps-populated-state
  (expect-populated-reload !>(populated-1:up) expected-4:up)
::  A load that converts a save from before tag 13 reports its count once,
::  at the first event that may log; a load of a current save reports none.
++  test-a-converting-load-reports-its-count-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stale  (configured:up (pinned-to:up openai-url:up &))
  =/  saved  (saved-12:up ~[['stale' ~[stale]]])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.11.15)))
  ;<  ~  bind:m  (set-scry-gate |=(p=path `!>(?=([%gu @ %logs @ %$ ~] p))))
  ;<  loaded=(list card)  bind:m  (do-load head `!>(saved))
  ;<  first=(list card)  bind:m  bound
  ;<  second=(list card)  bind:m  bound
  ;<  current=vase  bind:m  get-save
  ;<  reloaded=(list card)  bind:m  (do-load head `current)
  ;<  after=(list card)  bind:m  bound
  ;<  ~  bind:m  (ex-equal !>((counts loaded)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((counts first)) !>(~[[%n '1']]))
  ;<  ~  bind:m  (ex-equal !>((counts second)) !>(~))
  (ex-equal !>((counts (weld reloaded after))) !>(~))
::  A settled event that changes nothing.
++  bound
  (do-arvo /eyre/connect [%eyre %bound & [~ /harness-api]])
++  counts
  |=  cards=(list card)
  ^-  (list json)
  %+  murn  (told:observed cards)
  |=  [name=@t fields=(map @t json)]
  ?.  =('harness.zdr.cleared' name)  ~
  (~(get by fields) 'conversations')
++  expect-populated-reload
  |=  [saved=vase e=current-state]
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  now=@da  ~2026.11.15
  =.  registry.runners.e
    (~(run by registry.runners.e) |=(r=runner:runner r(stream ~)))
  =.  wake.runners.e  `+(now)
  =.  schedule-wake.e  `+(now)
  =.  corpus-wake.e  `(add now (div ~s1 10))
  =.  wake.knowledge.e  `(add now ~s1)
  ::  Every load fences capture and compaction work sent before it.
  =.  barrier.knowledge.e  +(barrier.knowledge.e)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now now)))
  ;<  ~  bind:m  live-only
  ;<  *  bind:m  (do-load head `saved)
  ;<  reloaded=vase  bind:m  get-save
  (ex-same:up reloaded !>(e))
--
