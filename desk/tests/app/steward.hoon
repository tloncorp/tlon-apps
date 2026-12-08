::  tests for %steward agent modules
::
/-  s=steward, a=activity, av=activity-ver
/-  l=steward-lens, g=steward-gateway, au=steward-automation, pr=steward-prompts
/-  cv=chat-ver, st=story, c=contacts
/-  chv=channels-ver, gv=groups-ver
/-  lg=logs
/-  pd=steward-presence
/+  ts=steward-thinking-stream
/+  *test-agent, aj=steward-automation-json
/=  presence-mark  /mar/steward/presence/event-1
/=  agent  /app/steward
|%
++  dap  %steward
::  state-9 mirrors the current agent state. Persisted shapes below support
::  the on-load migration tests. `bots` is the owner-side trusted set.
::
+$  state-9
  $:  %9
      journals=journals:ts
      diagnostics=state:v1:pd
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=state:v1:g
      automation=state:v1:au
      prompts=state:v1:pr
  ==
+$  state-4
  $:  %4
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=state:v1:g
      automation=automation-4
  ==
+$  automation-4
  $:  tasks=(map ship tasks:v1:au)
      requests=requests:v1:au
      pending=pending:v1:au
  ==
+$  state-3
  $:  %3
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=state:v1:g
      automation=state:v0:au
  ==
+$  state-2
  $:  %2
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=gateway-1
      automation=state:v0:au
  ==
+$  state-1
  $:  %1
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=gateway-1
  ==
+$  state-0
  $:  %0
      owner=(unit ship)
      bots=(set ship)
      lens=state:v1:l
      gateway=gateway-0
  ==
+$  gateway-1
  [notify-on-start=? last-interaction=@da gateway-0]
+$  gateway-0
  $:  last-owner-msg=@da
      last-owner-msg-id=(unit message-key:a)
      status=status:v1:g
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
::  lens run payloads are opaque $json; a simple value suffices for tests
::
++  payload   ^-  json  s+'run-record'
++  payload2  ^-  json  s+'partial'
++  automation-task
  |=  name=@t
  ^-  task:v1:au
  =/  =task:v1:au  *task:v1:au
  task(name `name, enabled `&)
++  project-automation
  |=  tasks=(list identified-task:v1:au)
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-project tasks)
  (pure:m ~)
++  parse-json
  |=  body=@t
  ^-  json
  (need (de:json:html body))
::  the %project variant's task list, parsed through the production codec
::
++  project-tasks-json
  |=  body=@t
  ^-  (list identified-task:v1:au)
  =/  action=action:v1:au  (action:dejs:aj (parse-json body))
  ?>  ?=(%project -.action)
  tasks.action
++  project-automation-json
  |=  body=@t
  (project-automation (project-tasks-json body))
++  trace-project-json
  ^-  @t
  '''
  {
    "project": {
      "tasks": [
        {
          "id": "trace-at-1",
          "agentId": "dev",
          "name": "Captured one-shot reminder",
          "enabled": true,
          "schedule": {
            "kind": "at",
            "at": 1785734301000
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send a short reminder."
          },
          "createdAtMs": 1785734006665,
          "updatedAtMs": 1785734006665
        },
        {
          "id": "trace-every-1",
          "agentId": "dev",
          "name": "Captured interval reminder",
          "enabled": true,
          "schedule": {
            "kind": "every",
            "everyMs": 120000,
            "anchorMs": 1785735243782
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send a playful reminder."
          },
          "createdAtMs": 1785735243782,
          "updatedAtMs": 1785740230441
        }
      ]
    }
  }
  '''
++  trace-tasks-json
  ^-  @t
  '''
  {
      "~dev": {
        "trace-at-1": {
          "agentId": "dev",
          "name": "Captured one-shot reminder",
          "enabled": true,
          "schedule": {
            "kind": "at",
            "at": 1785734301000
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send a short reminder."
          },
          "createdAtMs": 1785734006665,
          "updatedAtMs": 1785734006665
        },
        "trace-every-1": {
          "agentId": "dev",
          "name": "Captured interval reminder",
          "enabled": true,
          "schedule": {
            "kind": "every",
            "everyMs": 120000,
            "anchorMs": 1785735243782
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send a playful reminder."
          },
          "createdAtMs": 1785735243782,
          "updatedAtMs": 1785740230441
        }
      }
  }
  '''
++  reconcile-initial-project-json
  ^-  @t
  '''
  {
    "project": {
      "tasks": [
        {
          "id": "daily-status",
          "agentId": "main",
          "name": "Daily status",
          "enabled": true,
          "schedule": {
            "kind": "cron",
            "expr": "0 9 * * *",
            "tz": "UTC",
            "staggerMs": 0
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send the daily status."
          },
          "createdAtMs": 1785734000000,
          "updatedAtMs": 1785734000000
        },
        {
          "id": "disabled-reminder",
          "agentId": "main",
          "name": "Paused reminder",
          "enabled": false,
          "schedule": {
            "kind": "every",
            "everyMs": 120000,
            "anchorMs": 1785735243782
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send the paused reminder."
          },
          "createdAtMs": 1785735243782,
          "updatedAtMs": 1785735243782
        }
      ]
    }
  }
  '''
++  reconcile-initial-tasks-json
  ^-  @t
  '''
  {
      "~dev": {
        "daily-status": {
          "agentId": "main",
          "name": "Daily status",
          "enabled": true,
          "schedule": {
            "kind": "cron",
            "expr": "0 9 * * *",
            "tz": "UTC",
            "staggerMs": 0
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send the daily status."
          },
          "createdAtMs": 1785734000000,
          "updatedAtMs": 1785734000000
        },
        "disabled-reminder": {
          "agentId": "main",
          "name": "Paused reminder",
          "enabled": false,
          "schedule": {
            "kind": "every",
            "everyMs": 120000,
            "anchorMs": 1785735243782
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send the paused reminder."
          },
          "createdAtMs": 1785735243782,
          "updatedAtMs": 1785735243782
        }
      }
  }
  '''
++  reconcile-current-project-json
  ^-  @t
  '''
  {
    "project": {
      "tasks": [
        {
          "id": "daily-status",
          "agentId": "main",
          "name": "Daily status updated",
          "enabled": true,
          "schedule": {
            "kind": "cron",
            "expr": "30 9 * * *",
            "tz": "UTC",
            "staggerMs": 0
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send the updated daily status."
          },
          "createdAtMs": 1785734000000,
          "updatedAtMs": 1785740000000
        },
        {
          "id": "one-shot-reminder",
          "agentId": "main",
          "name": "One-shot reminder",
          "enabled": true,
          "schedule": {
            "kind": "at",
            "at": 1785740301000
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send the one-shot reminder."
          },
          "createdAtMs": 1785740000000,
          "updatedAtMs": 1785740000000
        }
      ]
    }
  }
  '''
++  reconcile-current-tasks-json
  ^-  @t
  '''
  {
      "~dev": {
        "daily-status": {
          "agentId": "main",
          "name": "Daily status updated",
          "enabled": true,
          "schedule": {
            "kind": "cron",
            "expr": "30 9 * * *",
            "tz": "UTC",
            "staggerMs": 0
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send the updated daily status."
          },
          "createdAtMs": 1785734000000,
          "updatedAtMs": 1785740000000
        },
        "one-shot-reminder": {
          "agentId": "main",
          "name": "One-shot reminder",
          "enabled": true,
          "schedule": {
            "kind": "at",
            "at": 1785740301000
          },
          "sessionTarget": "isolated",
          "wakeMode": "now",
          "payload": {
            "kind": "agentTurn",
            "message": "Send the one-shot reminder."
          },
          "createdAtMs": 1785740000000,
          "updatedAtMs": 1785740000000
        }
      }
  }
  '''
::
::  our ship in tests is ~dev (set via +setup below). +moon stands in for a
::  remote bot ship; the %entry gate is now an explicit trusted-bots set
::  (not sponsorship), so tests that fan in from it call +trust-moon first.
::
++  moon  ^-  ship  ~doznec-dozzod-dozdev
::
++  scries
  |=  =path
  ^-  (unit vase)
  ?+  path  ~
    [%gu @ %activity @ %$ ~]  `!>(&)
  ==
::
++  setup
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  ;<  *  bind:m  (do-init dap agent)
  ::  do-init resets the bowl, so set the clock after it. on-init armed
  ::  the sweeps against the bunt clock; a reload re-arms them against
  ::  this one, as a real ship's on-init would have
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now ~2024.1.1)))
  ;<  *  bind:m  (do-load agent ~)
  (pure:m ~)
::
++  configure
  |=  owner=ship
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure owner]))
  (pure:m ~)
::
++  trust
  |=  bot=ship
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot bot]))
  (pure:m ~)
::
++  trust-moon
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (trust moon)
  (pure:m ~)
::  an owner ship that already trusts +moon, for edit-loop tests
::
++  setup-owner
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  (pure:m ~)
::
::  automation sync fixtures: ~dev doubles as the bot under test (with
::  ~bus configured as its owner) and as the owner mirroring +moon
::
++  moon-tasks-wire  ^-  wire  /automation/tasks/(scot %p moon)
::
++  got-state
  =/  m  (mare ,state-9)
  ^-  form:m
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  (pure:m !<(state-9 !<(vase q.res)))
::
::  the local projection: the local ship's entry, read as empty while
::  the harness has never projected
::
++  local-automation-tasks
  |=  st=state-9
  ^-  tasks:v1:au
  (~(gut by tasks.automation.st) ~dev *tasks:v1:au)
::
++  task-map-of
  |=  entries=(list identified-task:v1:au)
  ^-  tasks:v1:au
  (~(gas by *tasks:v1:au) entries)
::
++  ship-tasks-of
  |=  entries=(list [ship tasks:v1:au])
  ^-  (map ship tasks:v1:au)
  (~(gas by *(map ship tasks:v1:au)) entries)
::
++  do-project
  |=  tasks=(list identified-task:v1:au)
  (do-poke %steward-automation-action-1 !>(`action:v1:au`[%project tasks]))
::
++  do-moon-tasks-sign
  |=  =sign:agent:gall
  (do-agent moon-tasks-wire [moon %steward] sign)
::
++  give-moon-update
  |=  =update:v1:au
  (do-moon-tasks-sign %fact %steward-automation-update-1 !>(update))
::
++  ex-moon-automation-watch
  (ex-task moon-tasks-wire [moon %steward] %watch /v1/automation/tasks)
::
++  ex-moon-automation-leave
  (ex-task moon-tasks-wire [moon %steward] %leave ~)
::  trust changes drive the prompts mirror alongside the automation one,
::  so every trust-bot/untrust-bot card list carries both
::
++  moon-files-wire  ^-  wire  /prompts/files/(scot %p moon)
++  ex-moon-prompts-watch
  (ex-task moon-files-wire [moon %steward] %watch /v1/prompts/files)
::
++  ex-moon-prompts-leave
  (ex-task moon-files-wire [moon %steward] %leave ~)
::
++  ex-prompts-cleanup-timer
  |=  at=@da
  =/  wake=@da  (add at ~m5)
  (ex-card %pass /prompts/cleanup/(scot %da wake) %arvo %b %wait wake)
::
++  ex-tasks-fact
  |=  =update:v1:au
  (ex-fact ~[/v1/automation/tasks] %steward-automation-update-1 !>(update))
::
::  initial watch facts go out on empty paths (new subscriber only)
::
++  ex-tasks-snapshot-fact
  |=  tasks=(map ship tasks:v1:au)
  (ex-fact ~ %steward-automation-update-1 !>(`update:v1:au`[%tasks tasks]))
::
::  the expected delta facts for one ship's entry change, in the
::  agent's emission order: %set per added or changed ID in new-map
::  iteration order, then %del per removed ID in old-map order.
::  deterministic because equal map contents give equal nouns and thus
::  equal +tap order
::
++  ex-delta-facts
  |=  [who=ship old=tasks:v1:au new=tasks:v1:au]
  ^-  (list $-(card tang))
  %+  weld
    ^-  (list $-(card tang))
    %+  murn  ~(tap by new)
    |=  [id=@t t=task:v1:au]
    ^-  (unit $-(card tang))
    ?:  =((~(get by old) id) `t)  ~
    `(ex-tasks-fact %set who id t)
  ^-  (list $-(card tang))
  %+  murn  ~(tap by old)
  |=  [id=@t t=task:v1:au]
  ^-  (unit $-(card tang))
  ?:  (~(has by new) id)  ~
  `(ex-tasks-fact %del who id)
::
++  ga-configure
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%configure ~m5 ~m5]))
  (pure:m ~)
::
++  make-dm-fact
  |=  [sender=ship t=@da]
  ^-  [wire gill:gall sign:agent:gall]
  =/  =message-key:a  [[sender t] t]
  =/  source=source:v9:av  [%dm %ship sender]
  =/  event=event:v9:av
    [[%dm-post message-key [%ship sender] ~[[%inline ~['hello']]] %.n] %.n %.n]
  =/  update=update:v9:av  [%add source t event]
  [/activity [~dev %activity] [%fact %activity-update-5 !>(update)]]
::
++  populate-released-slices
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (configure ~bus)
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%configure 17]))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'migrated-run' payload &]))
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%configure ~m7 ~m9]))
  ;<  *  bind:m
    %+  do-poke  %steward-gateway-action-1
    !>(`action:v1:g`[%gateway-start 'migrated-boot' (add ~2024.1.1 ~m3)])
  ;<  *  bind:m  (do-agent (make-dm-fact ~bus (add ~2024.1.1 ~s10)))
  (pure:m ~)
::
::  the %3 shape of an automation slice: drop .delivery and .tools-allow.
::  lossless for a task that has neither, which is what the fixtures build
::
++  as-v0-automation
  |=  current=state:v1:au
  ^-  state:v0:au
  :+  (~(run by tasks.current) |=(e=tasks:v1:au (~(run by e) narrow-task)))
    requests.current
  %-  ~(run by pending.current)
  |=  pen=pending-command:v1:au
  ^-  pending-command:v0:au
  [id.pen requester.pen (narrow-edit edit.pen) sent-at.pen]
++  narrow-edit
  |=  =edit:v1:au
  ^-  edit:v0:au
  ?-  -.edit
    %delete  [%delete id.edit]
    %create  [%create (narrow-task task.edit)]
    %update  [%update id.edit (narrow-task task.edit)]
    ::  test runs arrived after %3; no fixture pends one
    %test    ~|(%test-has-no-v0-form !!)
  ==
++  narrow-task
  |=  t=task:v1:au
  ^-  task:v0:au
  :*  agent-id.t
      name.t
      description.t
      enabled.t
      schedule.t
      session-target.t
      wake-mode.t
      ?~(payload.t ~ `[kind.u.payload.t message.u.payload.t])
      created-at.t
      updated-at.t
  ==
::  the released %1 shape of the current state: everything but automation
::
++  as-released-state
  |=  current=state-9
  ^-  state-1
  [%1 owner.current bots.current lens.current +.gateway.current]
::
++  assert-migrated-state
  |=  [old=state-1 current=state-9]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>(owner.current) !>(owner.old))
  ;<  ~  bind:m  (ex-equal !>(bots.current) !>(bots.old))
  ;<  ~  bind:m  (ex-equal !>(lens.current) !>(lens.old))
  ;<  ~  bind:m  (ex-equal !>(gateway.current) !>([& gateway.old]))
  (ex-equal !>(tasks.automation.current) !>(*(map ship tasks:v1:au)))
::
::  ==========================================================
::  released state migration tests
::  ==========================================================
::
++  test-migration-preserves-populated-released-state
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  populate-released-slices
  ;<  before-res=cage  bind:m  (got-peek /x/dbug/state)
  =/  before=state-9  !<(state-9 !<(vase q.before-res))
  =/  old=state-1  (as-released-state before)
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  ::  +moon is already subscribed from the populate step, so the migration
  ::  re-watches nothing
  ::
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  ex-eyre-connect
        (ex-cleanup-timer ~2024.1.1)
        (ex-prompts-cleanup-timer ~2024.1.1)
    ==
  ;<  after-res=cage  bind:m  (got-peek /x/dbug/state)
  =/  after=state-9  !<(state-9 !<(vase q.after-res))
  (assert-migrated-state old after)
::
++  test-migration-persists-through-current-save-load
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  populate-released-slices
  ;<  before-res=cage  bind:m  (got-peek /x/dbug/state)
  =/  old=state-1
    (as-released-state !<(state-9 !<(vase q.before-res)))
  ;<  *  bind:m  (do-load agent `!>(old))
  ;<  *  bind:m  (do-load agent ~)
  ;<  after-res=cage  bind:m  (got-peek /x/dbug/state)
  =/  after=state-9  !<(state-9 !<(vase q.after-res))
  (assert-migrated-state old after)
::
::  reloading a current state rebinds eyre and nothing else: the sweep
::  chain already runs
::
++  test-migration-current-state-reload-rebinds-eyre-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (do-load agent ~)
  (ex-cards caz ~[ex-eyre-connect])
::
++  test-migration-malformed-state-fails-without-reset
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  populate-released-slices
  ;<  before-res=cage  bind:m  (got-peek /x/dbug/state)
  =/  before=state-9  !<(state-9 !<(vase q.before-res))
  ;<  ~  bind:m  (ex-fail (do-load agent `!>([%0 'malformed'])))
  ;<  after-res=cage  bind:m  (got-peek /x/dbug/state)
  =/  after=state-9  !<(state-9 !<(vase q.after-res))
  (ex-equal !>(after) !>(before))
::
::  ==========================================================
::  automation module tests
::  ==========================================================
::
++  test-automation-project-populates-id-keyed-map
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  ;<  ~  bind:m  setup
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m
    (ex-equal !>(tasks.automation.st) !>(*(map ship tasks:v1:au)))
  ;<  ~  bind:m
    (project-automation ~[['task-a' task-a] ['task-b' task-b]])
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  =/  expected=(map @t task:v1:au)
    %-  ~(gas by *(map @t task:v1:au))
    ~[['task-a' task-a] ['task-b' task-b]]
  (ex-equal !>((local-automation-tasks st)) !>(expected))
::
++  test-automation-project-repeats-omits-and-clears
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  both=(list identified-task:v1:au)
    ~[['task-a' task-a] ['task-b' task-b]]
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation both)
  ;<  ~  bind:m  (project-automation both)
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  =/  expected=(map @t task:v1:au)
    %-  ~(gas by *(map @t task:v1:au))
    both
  ;<  ~  bind:m  (ex-equal !>((local-automation-tasks st)) !>(expected))
  ;<  ~  bind:m  (project-automation ~[['task-b' task-b]])
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  =/  expected=(map @t task:v1:au)
    (~(put by *(map @t task:v1:au)) 'task-b' task-b)
  ;<  ~  bind:m  (ex-equal !>((local-automation-tasks st)) !>(expected))
  ;<  ~  bind:m  (project-automation ~)
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ::  a projected-empty entry still exists; +got proves its presence
  (ex-equal !>((~(got by tasks.automation.st) ~dev)) !>(*tasks:v1:au))
::
++  test-automation-project-rejects-duplicate-without-mutation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  initial=(list identified-task:v1:au)  ~[['task-a' task-a]]
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation initial)
  ;<  ~  bind:m
    (ex-fail (project-automation ~[['duplicate' task-a] ['duplicate' task-b]]))
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  =/  expected=(map @t task:v1:au)
    (~(put by *(map @t task:v1:au)) 'task-a' task-a)
  (ex-equal !>((local-automation-tasks st)) !>(expected))
::
++  test-automation-project-rejects-foreign-without-mutation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  initial=(list identified-task:v1:au)  ~[['task-a' task-a]]
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation initial)
  ;<  ~  bind:m
    %-  ex-fail
    %-  (do-as ~zod)
    (project-automation-json trace-project-json)
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  =/  expected=(map @t task:v1:au)
    (~(put by *(map @t task:v1:au)) 'task-a' task-a)
  (ex-equal !>((local-automation-tasks st)) !>(expected))
::
::  the scry serves its dedicated mark carrying the bare ship-keyed
::  map, the empty state growing to {}
::
++  test-automation-tasks-scry-empty
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  res=cage  bind:m  (got-peek /x/v1/automation/tasks)
  ;<  ~  bind:m
    (ex-equal !>(p.res) !>(%steward-automation-tasks-1))
  =/  actual=(map ship tasks:v1:au)  !<((map ship tasks:v1:au) q.res)
  ;<  ~  bind:m
    (ex-equal !>(actual) !>(*(map ship tasks:v1:au)))
  (ex-equal !>((ship-tasks:enjs:aj actual)) !>((parse-json '{}')))
::
++  test-automation-tasks-scry-populated-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  projected=(list identified-task:v1:au)
    (project-tasks-json trace-project-json)
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation-json trace-project-json)
  ;<  res=cage  bind:m  (got-peek /x/v1/automation/tasks)
  ;<  ~  bind:m
    (ex-equal !>(p.res) !>(%steward-automation-tasks-1))
  =/  actual=(map ship tasks:v1:au)  !<((map ship tasks:v1:au) q.res)
  =/  expected=(map ship tasks:v1:au)
    (ship-tasks-of ~[[~dev (~(gas by *tasks:v1:au) projected)]])
  ;<  ~  bind:m  (ex-equal !>(actual) !>(expected))
  %+  ex-equal
    !>((ship-tasks:enjs:aj actual))
  !>((parse-json trace-tasks-json))
::
++  test-automation-project-persists-through-save-load
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  projected=(list identified-task:v1:au)
    (project-tasks-json trace-project-json)
  =/  expected=(map ship tasks:v1:au)
    (ship-tasks-of ~[[~dev (~(gas by *tasks:v1:au) projected)]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation-json trace-project-json)
  ;<  *  bind:m  (do-load agent ~)
  ;<  res=cage  bind:m  (got-peek /x/v1/automation/tasks)
  ;<  ~  bind:m
    (ex-equal !>(p.res) !>(%steward-automation-tasks-1))
  =/  actual=(map ship tasks:v1:au)  !<((map ship tasks:v1:au) q.res)
  (ex-equal !>(actual) !>(expected))
::
++  assert-automation-tasks-json
  |=  expected=@t
  =/  m  (mare ,~)
  ^-  form:m
  ;<  res=cage  bind:m  (got-peek /x/v1/automation/tasks)
  ;<  ~  bind:m
    (ex-equal !>(p.res) !>(%steward-automation-tasks-1))
  =/  actual=(map ship tasks:v1:au)  !<((map ship tasks:v1:au) q.res)
  (ex-equal !>((ship-tasks:enjs:aj actual)) !>((parse-json expected)))
::
++  test-automation-json-scry-reconciles-and-persists
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m
    (project-automation-json reconcile-initial-project-json)
  ;<  ~  bind:m
    (assert-automation-tasks-json reconcile-initial-tasks-json)
  ;<  *  bind:m  (do-load agent ~)
  ;<  ~  bind:m
    (project-automation-json reconcile-current-project-json)
  ;<  ~  bind:m
    (assert-automation-tasks-json reconcile-current-tasks-json)
  ;<  *  bind:m  (do-load agent ~)
  (assert-automation-tasks-json reconcile-current-tasks-json)
::
::  ==========================================================
::  automation sync tests: bot-side broadcast
::  ==========================================================
::
::  a local subscriber gets exactly one initial snapshot fact, on empty
::  paths, even while the stored projection is empty
::
++  test-automation-tasks-watch-gives-empty-snapshot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (do-watch /v1/automation/tasks)
  (ex-cards caz ~[(ex-tasks-snapshot-fact *(map ship tasks:v1:au))])
::
++  test-automation-tasks-watch-gives-populated-snapshot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a]])
  ;<  caz=(list card)  bind:m  (do-watch /v1/automation/tasks)
  %+  ex-cards  caz
  ~[(ex-tasks-snapshot-fact (ship-tasks-of ~[[~dev (task-map-of ~[['task-a' task-a]])]]))]
::
::  a %project that adds, changes, and removes tasks emits exactly the
::  matching %set/%del delta facts naming ~dev on the feed
::
++  test-automation-project-emits-deltas
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-a2=task:v1:au  (automation-task 'Task A changed')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  task-c=task:v1:au  (automation-task 'Task C')
  =/  old=tasks:v1:au
    (task-map-of ~[['task-a' task-a] ['task-b' task-b]])
  =/  new=tasks:v1:au
    (task-map-of ~[['task-a' task-a2] ['task-c' task-c]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a] ['task-b' task-b]])
  ;<  caz=(list card)  bind:m
    (do-project ~[['task-a' task-a2] ['task-c' task-c]])
  ;<  ~  bind:m  (ex-cards caz (ex-delta-facts ~dev old new))
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((local-automation-tasks st)) !>(new))
::
::  an equal %project emits no facts and leaves state identical
::
++  test-automation-equal-project-emits-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a]])
  ;<  before=state-9  bind:m  got-state
  ;<  caz=(list card)  bind:m  (do-project ~[['task-a' task-a]])
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  after=state-9  bind:m  got-state
  (ex-equal !>(after) !>(before))
::
::  the first accepted %project creates the local entry, which is
::  inexpressible as task deltas: subscribers get one fresh full-map
::  snapshot fact on the feed instead
::
++  test-automation-first-project-emits-snapshot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (do-project ~[['task-a' task-a]])
  %+  ex-cards  caz
  ~[(ex-tasks-fact %tasks (ship-tasks-of ~[[~dev (task-map-of ~[['task-a' task-a]])]]))]
::
::  a first empty %project still creates the local entry, announced to
::  subscribers as a full-map snapshot in which it is present and empty
::
++  test-automation-first-empty-project-creates-local-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (do-project ~)
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-tasks-fact %tasks (ship-tasks-of ~[[~dev *tasks:v1:au]]))])
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(got by tasks.automation.st) ~dev)) !>(*tasks:v1:au))
::
::  watch auth: the configured owner is admitted cross-ship and gets the
::  initial snapshot
::
++  test-automation-tasks-watch-admits-configured-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m
    %-  (do-as ~bus)
    (do-watch /v1/automation/tasks)
  (ex-cards caz ~[(ex-tasks-snapshot-fact *(map ship tasks:v1:au))])
::
::  watch auth: a ship that is neither local nor the owner is rejected
::
++  test-automation-tasks-watch-rejects-stranger
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  %-  ex-fail
  %-  (do-as ~zod)
  (do-watch /v1/automation/tasks)
::
::  watch auth: with no owner configured every remote source is rejected
::  (the local baseline is +test-automation-tasks-watch-gives-empty-snapshot)
::
++  test-automation-tasks-watch-rejects-remote-without-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m
    %-  ex-fail
    %-  (do-as ~bus)
    (do-watch /v1/automation/tasks)
  ::  the same owner-less ship still accepts a local subscription
  ::
  ;<  caz=(list card)  bind:m  (do-watch /v1/automation/tasks)
  (ex-cards caz ~[(ex-tasks-snapshot-fact *(map ship tasks:v1:au))])
::
::  replacing the owner kicks the previous owner off the projection feed
::
++  test-automation-configure-kicks-replaced-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-watch /v1/automation/tasks)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure ~zod]))
  %+  ex-cards  caz
  :~  (ex-card %give %kick ~[/v1/automation/tasks] `~bus)
      (ex-card %give %kick ~[/v1/prompts/files] `~bus)
  ==
::
++  test-automation-configure-same-owner-no-kick
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure ~bus]))
  (ex-cards caz ~)
::
::  the local ship is always permitted, so replacing a self-owner kicks
::  nobody
::
++  test-automation-configure-replacing-self-owner-no-kick
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure ~bus]))
  (ex-cards caz ~)
::
::  the bots scry returns the owner-side trusted set, and tracks
::  untrust
::
++  test-bots-scry-returns-trusted-set
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  res=cage  bind:m  (got-peek /x/v1/bots)
  ;<  ~  bind:m  (ex-equal !>(p.res) !>(%steward-bots-1))
  ;<  ~  bind:m  (ex-equal q.res !>(*(set ship)))
  ;<  ~  bind:m  trust-moon
  ;<  res=cage  bind:m  (got-peek /x/v1/bots)
  ;<  ~  bind:m  (ex-equal q.res !>((sy moon ~)))
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot moon]))
  ;<  res=cage  bind:m  (got-peek /x/v1/bots)
  (ex-equal q.res !>(*(set ship)))
::
::  ==========================================================
::  automation sync tests: owner-side mirror
::  ==========================================================
::
::  %trust-bot subscribes to the bot's projection feed; no mirror entry
::  exists until the first snapshot arrives
::
++  test-automation-trust-bot-subscribes-without-mirror-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot moon]))
  ;<  ~  bind:m
    (ex-cards caz ~[ex-moon-automation-watch ex-moon-prompts-watch])
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(has by tasks.automation.st) moon)) !>(|))
::
::  re-poking %trust-bot while the subscription is live in wex does not
::  duplicate it
::
++  test-automation-trust-repoke-live-sub-no-duplicate
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot moon]))
  (ex-cards caz ~)
::
::  a nacked watch leaves wex empty, so a %trust-bot re-poke repairs the
::  subscription
::
++  test-automation-trust-repoke-after-nack-resubscribes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  caz=(list card)  bind:m
    (do-moon-tasks-sign %watch-ack `~[leaf+"denied"])
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot moon]))
  (ex-cards caz ~[ex-moon-automation-watch])
::
::  trusting the local ship never self-subscribes; the our entry is
::  %project-owned and untouched
::
++  test-automation-trust-local-ship-no-subscription
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a]])
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot ~dev]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  st=state-9  bind:m  got-state
  ;<  ~  bind:m
    (ex-equal !>((local-automation-tasks st)) !>((task-map-of ~[['task-a' task-a]])))
  ;<  b=bowl  bind:m  get-bowl
  %+  ex-equal
    !>((~(has by wex.b) [/automation/tasks/(scot %p ~dev) ~dev %steward]))
  !>(|)
::
::  %untrust-bot of a mirrored bot leaves the subscription, deletes the
::  entry, and tells clients it is gone
::
++  test-automation-untrust-leaves-clears-and-gones
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  tasks=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon tasks]]))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot moon]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  ex-moon-automation-leave
        (ex-tasks-fact %gone moon)
        ex-moon-prompts-leave
    ==
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(has by tasks.automation.st) moon)) !>(|))
::
::  untrust before the first snapshot: leave, but no entry was ever
::  created, so no %gone
::
++  test-automation-untrust-before-snapshot-leaves-without-gone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot moon]))
  ;<  ~  bind:m
    (ex-cards caz ~[ex-moon-automation-leave ex-moon-prompts-leave])
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(has by tasks.automation.st) moon)) !>(|))
::
::  untrusting the local ship is an automation no-op: no leave, no
::  %gone, the our entry untouched
::
++  test-automation-untrust-local-ship-noop
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a]])
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot ~dev]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((local-automation-tasks st)) !>((task-map-of ~[['task-a' task-a]])))
::
::  a snapshot fact creates the entry (announced to subscribers as a
::  fresh full-map snapshot) and a later snapshot atomically replaces
::  it, dropping tasks absent from the snapshot and re-emitting the
::  change as deltas naming the bot
::
++  test-automation-snapshot-creates-and-replaces-entry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  initial=tasks:v1:au
    (task-map-of ~[['task-a' task-a] ['task-b' task-b]])
  =/  replaced=tasks:v1:au  (task-map-of ~[['task-b' task-b]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  caz=(list card)  bind:m
    (give-moon-update %tasks (ship-tasks-of ~[[moon initial]]))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-tasks-fact %tasks (ship-tasks-of ~[[moon initial]]))])
  ;<  st=state-9  bind:m  got-state
  ;<  ~  bind:m
    (ex-equal !>((~(got by tasks.automation.st) moon)) !>(initial))
  ;<  caz=(list card)  bind:m
    (give-moon-update %tasks (ship-tasks-of ~[[moon replaced]]))
  ;<  ~  bind:m  (ex-cards caz (ex-delta-facts moon initial replaced))
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(got by tasks.automation.st) moon)) !>(replaced))
::
::  an unchanged snapshot produces no client facts
::
++  test-automation-unchanged-snapshot-emits-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  tasks=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon tasks]]))
  ;<  caz=(list card)  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon tasks]]))
  (ex-cards caz ~)
::
::  %set upserts and %del removes, each re-emitted to clients attributed
::  to the bot; the mirror converges on the bot's projection
::
++  test-automation-bot-deltas-converge-mirror
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-a2=task:v1:au  (automation-task 'Task A changed')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  initial=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon initial]]))
  ;<  caz=(list card)  bind:m  (give-moon-update %set moon 'task-b' task-b)
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-tasks-fact %set moon 'task-b' task-b)])
  ;<  caz=(list card)  bind:m  (give-moon-update %set moon 'task-a' task-a2)
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-tasks-fact %set moon 'task-a' task-a2)])
  ;<  caz=(list card)  bind:m  (give-moon-update %del moon 'task-a')
  ;<  ~  bind:m  (ex-cards caz ~[(ex-tasks-fact %del moon 'task-a')])
  ;<  st=state-9  bind:m  got-state
  %+  ex-equal
    !>((~(got by tasks.automation.st) moon))
  !>((task-map-of ~[['task-b' task-b]]))
::
::  %del of an ID that is not mirrored is a no-op with no facts
::
++  test-automation-del-unknown-id-is-noop
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  tasks=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon tasks]]))
  ;<  caz=(list card)  bind:m  (give-moon-update %del moon 'missing')
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(got by tasks.automation.st) moon)) !>(tasks))
::
::  a delta for a bot with no mirror entry (no snapshot yet) is ignored
::  rather than creating one
::
++  test-automation-unexpected-mark-fact-crashes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  %-  ex-fail
  (do-moon-tasks-sign %fact %steward-gateway-update-1 !>(0))
::
++  test-automation-delta-before-snapshot-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  caz=(list card)  bind:m  (give-moon-update %set moon 'task-a' task-a)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (give-moon-update %del moon 'task-a')
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(has by tasks.automation.st) moon)) !>(|))
::
::  a kick while the bot is still trusted resubscribes, and the fresh
::  snapshot repairs the mirror
::
++  test-automation-kick-while-trusted-resubscribes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  initial=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  =/  repaired=tasks:v1:au  (task-map-of ~[['task-b' task-b]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon initial]]))
  ;<  caz=(list card)  bind:m  (do-moon-tasks-sign %kick ~)
  ;<  ~  bind:m  (ex-cards caz ~[ex-moon-automation-watch])
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon repaired]]))
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(got by tasks.automation.st) moon)) !>(repaired))
::
::  a kick for a no-longer-trusted bot does not resubscribe. the leave
::  already cleared the harness's wex, so restore the entry to model a
::  kick that raced the leave
::
++  test-automation-kick-after-untrust-no-resubscribe
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot moon]))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    %_  b
      wex  %+  ~(put by wex.b)
             [/automation/tasks/(scot %p moon) moon %steward]
           [& /v1/automation/tasks]
    ==
  ;<  caz=(list card)  bind:m  (do-moon-tasks-sign %kick ~)
  (ex-cards caz ~)
::
::  a watch-nack neither crashes nor disturbs mirrored state (the slog
::  itself is not assertable)
::
++  test-automation-watch-nack-preserves-mirror
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  tasks=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon tasks]]))
  ;<  caz=(list card)  bind:m
    (do-moon-tasks-sign %watch-ack `~[leaf+"denied"])
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(got by tasks.automation.st) moon)) !>(tasks))
::
::  a snapshot lacking the bot's entry deletes it — the wiped-bot
::  repair after kick/resubscribe — re-emitted to subscribers as %gone
::
++  test-automation-snapshot-lacking-entry-clears-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  tasks=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon tasks]]))
  ;<  caz=(list card)  bind:m
    (give-moon-update %tasks *(map ship tasks:v1:au))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-tasks-fact %gone moon)])
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(has by tasks.automation.st) moon)) !>(|))
::
::  a %gone fact naming the wire bot deletes its entry and re-emits
::
++  test-automation-bot-gone-deletes-and-reemits
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  tasks=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon tasks]]))
  ;<  caz=(list card)  bind:m  (give-moon-update %gone moon)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-tasks-fact %gone moon)])
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((~(has by tasks.automation.st) moon)) !>(|))
::
::  content attributed to any ship other than the wire bot is ignored:
::  deltas naming another ship touch neither state nor the feed
::
++  test-automation-foreign-attributed-deltas-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  tasks=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon tasks]]))
  ;<  caz=(list card)  bind:m  (give-moon-update %set ~zod 'task-b' task-b)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (give-moon-update %del ~zod 'task-a')
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (give-moon-update %gone ~zod)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  st=state-9  bind:m  got-state
  ;<  ~  bind:m
    (ex-equal !>((~(got by tasks.automation.st) moon)) !>(tasks))
  (ex-equal !>((~(has by tasks.automation.st) ~zod)) !>(|))
::
::  a received snapshot mentioning another ship never creates that
::  ship's entry: only the wire bot's entry is taken from the map
::
++  test-automation-foreign-snapshot-entry-not-created
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  moon-tasks=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  =/  zod-tasks=tasks:v1:au  (task-map-of ~[['task-b' task-b]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  caz=(list card)  bind:m
    (give-moon-update %tasks (ship-tasks-of ~[[moon moon-tasks] [~zod zod-tasks]]))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-tasks-fact %tasks (ship-tasks-of ~[[moon moon-tasks]]))])
  ;<  st=state-9  bind:m  got-state
  ;<  ~  bind:m
    (ex-equal !>((~(got by tasks.automation.st) moon)) !>(moon-tasks))
  (ex-equal !>((~(has by tasks.automation.st) ~zod)) !>(|))
::
::  a subscriber gets exactly one initial fact carrying the complete
::  ship-keyed state, local and mirrored entries alike
::
++  test-automation-tasks-watch-gives-complete-state
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  =/  task-b=task:v1:au  (automation-task 'Task B')
  =/  local=tasks:v1:au  (task-map-of ~[['task-a' task-a]])
  =/  remote=tasks:v1:au  (task-map-of ~[['task-b' task-b]])
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a]])
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m  (give-moon-update %tasks (ship-tasks-of ~[[moon remote]]))
  ;<  caz=(list card)  bind:m  (do-watch /v1/automation/tasks)
  %+  ex-cards  caz
  ~[(ex-tasks-snapshot-fact (ship-tasks-of ~[[~dev local] [moon remote]]))]
::
::  self-owned bot: the local projection appears in the initial
::  snapshot under ~dev, with no subscription from the ship to itself
::
++  test-automation-tasks-watch-self-owned-serves-local
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a]])
  ;<  caz=(list card)  bind:m  (do-watch /v1/automation/tasks)
  ;<  ~  bind:m
    %+  ex-cards  caz
    ~[(ex-tasks-snapshot-fact (ship-tasks-of ~[[~dev (task-map-of ~[['task-a' task-a]])]]))]
  ;<  b=bowl  bind:m  get-bowl
  %+  ex-equal
    !>((~(has by wex.b) [/automation/tasks/(scot %p ~dev) ~dev %steward]))
  !>(|)
::
::  the retired per-bot mirror surface stays gone: the watch path is
::  unknown (a crash even for a local source) and the scry binds no data
::
++  test-automation-mirror-surface-gone
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (ex-fail (do-watch /v1/automation/mirror))
  ;<  res=(unit (unit cage))  bind:m  (get-peek /x/v1/automation/mirror)
  (ex-equal !>(?=([~ ~] res)) !>(&))
::  a group post or thread reply as the bot's %activity feed reports it.
::  .mention says the bot was @-mentioned; for replies .parent is the
::  thread root's author (a reply in the bot's own thread when it's ~dev).
::
++  make-post-fact
  |=  [author=ship t=@da mention=?]
  ^-  [wire gill:gall sign:agent:gall]
  =/  =message-key:a  [[author t] t]
  =/  =nest:chv  [%chat ~dev %general]
  =/  =flag:gv  [~dev %group]
  =/  source=source:v9:av  [%channel nest flag]
  =/  event=event:v9:av
    [[%post message-key nest flag ~[[%inline ~['hi']]] mention] %.n %.n]
  =/  update=update:v9:av  [%add source t event]
  [/activity [~dev %activity] [%fact %activity-update-5 !>(update)]]
::
++  make-reply-fact
  |=  [author=ship parent=ship t=@da mention=?]
  ^-  [wire gill:gall sign:agent:gall]
  =/  =message-key:a  [[author t] t]
  =/  parent-key=message-key:a  [[parent (sub t ~m1)] (sub t ~m1)]
  =/  =nest:chv  [%chat ~dev %general]
  =/  =flag:gv  [~dev %group]
  =/  source=source:v9:av  [%thread parent-key nest flag]
  =/  event=event:v9:av
    [[%reply message-key parent-key nest flag ~[[%inline ~['hi']]] mention] %.n %.n]
  =/  update=update:v9:av  [%add source t event]
  [/activity [~dev %activity] [%fact %activity-update-5 !>(update)]]
::
++  make-dm-reply-fact
  |=  [sender=ship t=@da]
  ^-  [wire gill:gall sign:agent:gall]
  =/  =message-key:a  [[sender t] t]
  =/  parent-key=message-key:a  [[~dev (sub t ~m1)] (sub t ~m1)]
  =/  source=source:v9:av  [%dm-thread parent-key %ship sender]
  =/  event=event:v9:av
    [[%dm-reply message-key parent-key [%ship sender] ~[[%inline ~['hi']]] %.n] %.n %.n]
  =/  update=update:v9:av  [%add source t event]
  [/activity [~dev %activity] [%fact %activity-update-5 !>(update)]]
::
::  the exact %contacts %self poke the gateway module emits on every
::  liveness transition (bot-liveness claim; see docs/bot-liveness.md)
::
++  liveness-poke
  |=  up=?
  =/  claim=@t
    ?:  up  '{"v":1,"state":"online"}'
    '{"v":1,"state":"offline"}'
  =/  con=contact:c
    (~(gas by *contact:c) ~[[%bot-liveness [%text claim]]])
  %-  ex-poke
  :*  /gateway/liveness
      [~dev %contacts]
      %contact-action-1
      !>(`action:c`[%self con])
  ==
::
::  the exact owner-notice DM (mirrors +ga-send-dm in the app) sent to the
::  configured owner ~bus at .at
::
++  dm-poke
  |=  [text=@t at=@da]
  =/  content=story:st  ~[[%inline ~[text]]]
  =/  =essay:v7:cv  [[content ~dev at] chat+/ ~ ~]
  =/  =diff:dm:v7:cv  [[~dev at] %add essay `at]
  =/  =action:dm:v7:cv  [~bus diff]
  %-  ex-poke
  :*  /gateway/dm/send
      [~dev %chat]
      %chat-dm-action-2
      !>(action)
  ==
::
++  restart-text  'Your Tlon bot is restarting. I should be back shortly. 🔧'
++  model-text
  'Your Tlon bot is restarting to switch models. I should be back shortly. 🔧'
++  online-text  'Your Tlon bot is back online and ready to chat again. ✅'
::
::  ==========================================================
::  LENS MODULE TESTS
::  ==========================================================
::
++  test-configure-sets-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure ~bus]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  (ex-equal !>(owner.st) !>(`(unit ship)``~bus))
::
::  a completely foreign ship (not ourselves) must crash the local-only
::  %steward-action-1 (configure) gate
::
++  test-configure-from-foreign-ship-crashes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as ~zod)
  (do-poke %steward-action-1 !>(`action:v1:s`[%configure ~zod]))
::
::  %configure is local-only: a foreign ship must not be able to repoint
::  the owner
::
++  test-configure-from-moon-crashes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as moon)
  (do-poke %steward-action-1 !>(`action:v1:s`[%configure ~bus]))
::
::  a lens run from an untrusted ship crashes the %entry gate
::
++  presence-event
  |=  [bot=@p kind=origin:v1:pd phase=@tas runs=(list @t) detail=json]
  ^-  event:v1:pd
  [bot 'episode-1' runs kind phase ~2026.12.8 detail]
::
++  browser-publication
  |=  [pub=@ud epoch=@ud runs=(list @t)]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  detail
    %-  pairs:enjs:format
    ~[['sequence' (numb:enjs:format pub)] ['membershipSequence' (numb:enjs:format epoch)]]
  %-  (do-as moon)
  (do-poke %steward-presence-event-1 !>((presence-event moon %harness %update runs detail)))
::
++  browser-label
  |=  [client=@t seq=@ud pub=@ud epoch=@ud step=@tas text=@t platform=@t]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  detail
    %-  pairs:enjs:format
    :~  ['client' s+client]  ['seq' (numb:enjs:format seq)]
        ['sequence' (numb:enjs:format pub)]
        ['membershipSequence' (numb:enjs:format epoch)]
        ['surface' s+'conversation']  ['platform' s+platform]  ['text' s+text]
    ==
  (do-poke %steward-presence-event-1 !>((presence-event moon %client step ~ detail)))
::
++  lens-replace
  |=  [run=@t final=? data=json]
  %-  (do-as moon)
  (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry run data final]))
::
++  stream-entry
  |=  run=@t
  =/  m  (mare ,run:v1:l)
  ^-  form:m
  ;<  rec=cage  bind:m  (got-peek /x/v1/lens/run/(scot %p moon)/[run])
  =/  upd  !<(update:v1:l q.rec)
  ?>  ?=(%entry -.upd)
  (pure:m run.entry.upd)
::
++  thinking-rows
  |=  data=json
  ^-  (list json)
  ?>  ?=([%o *] data)
  =/  lens  (~(gut by p.data) 'lens' data)
  ?>  ?=([%o *] lens)
  =/  stream  (~(gut by p.lens) 'thinkingStream' `json`[%a ~])
  ?>  ?=([%a *] stream)
  p.stream
::
++  field
  |=  [row=json key=@t]
  ?>  ?=([%o *] row)
  (~(gut by p.row) key `json`~)
::
++  many-browser-labels
  |=  n=@ud
  =/  m  (mare ,~)
  ^-  form:m
  ?~  n  (pure:m ~)
  ;<  *  bind:m  (browser-label 'browser-A' n 1 1 %shown (scot %ud n) 'web')
  $(n (dec n))
::
++  test-thinking-stream-outlives-raw-ring-and-remote-replacements
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  input  (parse-json '{"schemaVersion":1,"lens":{"toolCalls":[],"thinkingStream":["spoof"]}}')
  ::  All 257 rows arrive before both the private binding and the first run.
  ;<  ~  bind:m  (many-browser-labels 257)
  ;<  pre=state-9  bind:m  got-state
  =/  pending  (~(got by (~(got by diagnostics.pre) moon)) 'episode-1')
  ;<  ~  bind:m  (ex-equal !>((gth display-trimmed.pending 0)) !>(&))
  ;<  *  bind:m  (browser-publication 1 1 ~['r'])
  ;<  *  bind:m  (lens-replace 'r' | input)
  ;<  first=run:v1:l  bind:m  (stream-entry 'r')
  =/  rows  (thinking-rows payload.first)
  ;<  ~  bind:m  (ex-equal !>((lent rows)) !>(257))
  ;<  ~  bind:m  (ex-equal !>((field (snag 0 rows) 'text')) !>(s+'1'))
  ;<  ~  bind:m  (ex-equal !>((field (snag 256 rows) 'text')) !>(s+'257'))
  ;<  *  bind:m  (lens-replace 'r' & input)
  ;<  old=run:v1:l  bind:m  (stream-entry 'r')
  ::  Replayed row #257 fell out of the raw ring. Duplicate late finals and
  ::  older partials also cannot erase or append to the owner's transcript.
  ;<  *  bind:m  (browser-label 'browser-A' 257 1 1 %shown '257' 'web')
  ;<  *  bind:m  (lens-replace 'r' | (parse-json '{}'))
  ;<  final=run:v1:l  bind:m  (stream-entry 'r')
  ;<  ~  bind:m  (ex-equal !>(old) !>(final))
  ;<  updated=(list card)  bind:m  (browser-label 'browser-A' 258 1 1 %hidden '' 'web')
  ;<  last=run:v1:l  bind:m  (stream-entry 'r')
  ;<  ~  bind:m  (ex-equal !>(complete.last) !>(&))
  ;<  ~  bind:m  (ex-equal !>((gth received.last received.old)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lent (thinking-rows payload.last))) !>(258))
  ;<  ~  bind:m
    %+  ex-cards  updated
    ~[(ex-fact ~[/v1/lens] %steward-lens-update-1 !>(`update:v1:l`[%entry [moon 'r'] last]))]
  ;<  *  bind:m  (lens-replace 'r' & input)
  ;<  final=run:v1:l  bind:m  (stream-entry 'r')
  ;<  ~  bind:m  (ex-equal !>(payload.final) !>(payload.last))
  ;<  *  bind:m  (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot moon]))
  ;<  scrubbed=run:v1:l  bind:m  (stream-entry 'r')
  ;<  ~  bind:m  (ex-equal !>((thinking-rows payload.scrubbed)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((gth received.scrubbed received.final)) !>(&))
  ;<  *  bind:m  (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot moon]))
  ;<  *  bind:m  (lens-replace 'r' & input)
  ;<  after=run:v1:l  bind:m  (stream-entry 'r')
  (ex-equal !>((thinking-rows payload.after)) !>(~))
::
++  test-thinking-stream-associates-each-display-with-its-own-publication
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ::  A final direct payload and a native envelope, one already finalized.
  ;<  *  bind:m  (lens-replace 'a' & (parse-json '{"runKind":"conversation"}'))
  ;<  *  bind:m  (lens-replace 'b' | (parse-json '{"lens":{"kind":"conversation"}}'))
  ;<  *  bind:m  (browser-label 'first' 1 1 1 %shown 'Only A' 'web')
  ;<  *  bind:m  (browser-label 'second' 1 9 7 %shown 'Shared' 'web')
  ;<  *  bind:m  (browser-label 'first' 2 11 11 %shown 'Only B' 'web')
  ;<  *  bind:m  (browser-label 'phone' 1 1 1 %shown 'Phone only' 'ios')
  ::  Private receipts arrive out of presentation order. The browser
  ::  legitimately observed sequence 9 before its sender receipt arrived.
  ;<  *  bind:m  (browser-publication 11 11 ~['b'])
  ;<  *  bind:m  (browser-publication 1 1 ~['a'])
  ;<  *  bind:m  (browser-publication 7 7 ~['a' 'b'])
  ;<  *  bind:m  (browser-publication 9 7 ~['a' 'b'])
  ;<  *  bind:m  (browser-label 'second' 1 9 7 %shown 'Shared' 'web')
  ;<  a=run:v1:l  bind:m  (stream-entry 'a')
  ;<  b=run:v1:l  bind:m  (stream-entry 'b')
  =/  texts  |=(rows=(list json) (sy (turn rows |=(row=json (field row 'text')))))
  ;<  ~  bind:m  (ex-equal !>((texts (thinking-rows payload.a))) !>((sy `(list json)`~[s+'Only A' s+'Shared'])))
  ;<  ~  bind:m  (ex-equal !>((texts (thinking-rows payload.b))) !>((sy `(list json)`~[s+'Only B' s+'Shared'])))
  ;<  ~  bind:m  (ex-equal !>((lent (thinking-rows payload.b))) !>(2))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl:gall b(src moon)))
  ;<  direct=(unit (unit cage))  bind:m  (get-peek /x/v1/lens/run/(scot %p moon)/a)
  ;<  recent=(unit (unit cage))  bind:m  (get-peek /x/v1/lens/recent)
  (ex-equal !>([direct recent]) !>([[~ ~] [~ ~]]))
::
::  Previous preview ships can have arbitrarily large pending pages. Keep
::  the newest lines, remember loss until the actual run arrives, and leave
::  unrelated later membership intervals alone.
++  test-thinking-budget-upgrades-early-page-and-keeps-late-web-label
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  st=state-9  bind:m  got-state
  =/  pad  (rap 3 (reap 2.000 '猫'))
  =/  pg=page-8:ts  *page-8:ts
  =.  lines.pg
    =/  n  180
    =|  acc=(map @uv line:ts)
    |-
    ?~  n  acc
    =/  text  (cat 3 pad (scot %ud n))
    =/  d  (pairs:enjs:format ~[['platform' s+'web'] ['surface' s+'thread'] ['client' s+'web-A'] ['seq' (numb:enjs:format n)] ['sequence' n+'9'] ['membershipSequence' n+'9'] ['text' s+text]])
    =/  l  (need (transition:ts 'episode-1' %shown ~2026.12.8 d))
    $(n (dec n), acc (~(put by acc) id.l l))
  =/  j=journal-8:ts  [(~(put by *(map @t page-8:ts)) 'episode-1' pg) ~ ~]
  =/  old=journals-8:ts  (~(put by *journals-8:ts) moon j)
  ;<  *  bind:m  (do-load agent `!>([%8 old +>.st]))
  ;<  converted=state-9  bind:m  got-state
  =/  converted-j  (~(got by journals.converted) moon)
  =/  pending  (~(got by pages.converted-j) 'episode-1')
  ;<  ~  bind:m  (ex-equal !>([(lte bytes.pending staging-limit:ts) ?=(^ lost.pending)]) !>([& &]))
  ;<  *  bind:m  (browser-publication 9 9 ~['r'])
  ;<  *  bind:m  (lens-replace 'r' & (parse-json '{"lens":{"name":"preserved"}}'))
  ;<  r=run:v1:l  bind:m  (stream-entry 'r')
  =/  h  (history:ts payload.r)
  ;<  ~  bind:m  (ex-equal !>([truncated.h (lth (lent rows.h) 180) (gth (lent rows.h) 1) (lte (met 3 (jam payload.r)) payload-limit:ts)]) !>([& & & &]))
  ;<  ~  bind:m  (ex-equal !>((field (rear rows.h) 'text')) !>(s+(cat 3 pad '180')))
  ;<  *  bind:m  (browser-publication 10 10 ~['s'])
  ;<  *  bind:m  (lens-replace 's' & (parse-json '{}'))
  ;<  other=run:v1:l  bind:m  (stream-entry 's')
  ;<  ~  bind:m  (ex-equal !>((history:ts payload.other)) !>([`(list json)`~ |]))
  ;<  *  bind:m  (browser-label 'web-Z' 181 9 9 %shown 'late 猫' 'web')
  ;<  later=run:v1:l  bind:m  (stream-entry 'r')
  =/  h  (history:ts payload.later)
  ;<  ~  bind:m  (ex-equal !>([complete.later truncated.h (field (rear rows.h) 'text')]) !>([& & s+'late 猫']))
  ;<  *  bind:m  (do-load agent ~)
  ;<  *  bind:m  (lens-replace 'r' & (parse-json '{"lens":{"name":"replaced","thinkingStreamTruncated":false}}'))
  ;<  replay=run:v1:l  bind:m  (stream-entry 'r')
  (ex-equal !>((history:ts payload.replay)) !>(h))
::
++  test-thinking-budget-jammed-byte-boundaries
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  base  (parse-json '{"lens":{"model":"preserved"}}')
  =/  rows
    |=  n=@ud
    ^-  (list json)
    ~[[%s `@t`(lsh [3 n] '猫')] s+'newest 猫']
  =/  size  |=(r=(list json) (met 3 (jam (write-stream:ts base r |))))
  ::  Calibrate the atom against the complete jammed envelope, covering
  ::  its JSON map, stream key, list cells and backreferences.
  =/  n  (sub (mul 2 payload-limit:ts) (size (rows payload-limit:ts)))
  =/  below  (rows (dec n))
  =/  exact  (rows n)
  =/  above  (rows +(n))
  ;<  ~  bind:m  (ex-equal !>([(size below) (size exact) (size above)]) !>([1.048.575 1.048.576 1.048.577]))
  ;<  ~  bind:m  (ex-equal !>((project:ts base below |)) !>((write-stream:ts base below |)))
  ;<  ~  bind:m  (ex-equal !>((project:ts base exact |)) !>((write-stream:ts base exact |)))
  =/  clipped  (project:ts base above |)
  (ex-equal !>(clipped) !>((write-stream:ts base ~[s+'newest 猫'] &)))
::
++  test-thinking-budget-retires-epochs-and-unlinked-episodes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  st=state-9  bind:m  got-state
  =/  d  (parse-json '{"platform":"web","surface":"thread","client":"A","seq":1,"sequence":1,"text":"early"}')
  =/  initial  (need (transition:ts 'episode-1' %shown ~2026.1.1 d))
  =/  early=page-8:ts  [~ ~ (~(put by *(map @uv line:ts)) id.initial initial)]
  =/  j=journal-8:ts  [(~(put by *(map @t page-8:ts)) 'episode-1' early) ~ ~]
  =/  spans=(map @ud membership:ts)
    =/  n  129
    =|  acc=(map @ud membership:ts)
    |-
    ?~  n  acc
    $(n (dec n), acc (~(put by acc) n [n (sy ~['shared'])]))
  =.  j
    =/  n  128
    |-
    ?~  n  j
    =/  ep  (scot %ud n)
    =/  pg=page-8:ts  [(sy ~['shared']) ?:(=(n 1) spans ~) ~]
    =.  pages.j  (~(put by pages.j) ep pg)
    =.  pending.j  (~(put by pending.j) ep (add ~2026.1.2 n))
    $(n (dec n))
  =/  old  (~(put by *journals-8:ts) moon j)
  ;<  *  bind:m  (do-load agent `!>([%8 old +>.st]))
  ;<  after=state-9  bind:m  got-state
  =/  journal  (~(got by journals.after) moon)
  =/  pg  (~(got by pages.journal) '1')
  ;<  ~  bind:m  (ex-equal !>([~(wyt by pages.journal) ~(wyt by members.pg) floor.pg]) !>([128 128 `1]))
  ;<  ~  bind:m  (ex-equal !>((~(has by retired.journal) 'episode-1')) !>(&))
  ;<  *  bind:m  (browser-publication 2 2 ~['later'])
  ;<  *  bind:m  (lens-replace 'later' & (parse-json '{}'))
  ;<  complete=run:v1:l  bind:m  (stream-entry 'later')
  ;<  ~  bind:m  (ex-equal !>((history:ts payload.complete)) !>([`(list json)`~ |]))
  ;<  *  bind:m  (browser-publication 1 1 ~['early'])
  ;<  *  bind:m  (lens-replace 'early' & (parse-json '{}'))
  ;<  partial=run:v1:l  bind:m  (stream-entry 'early')
  (ex-equal !>((history:ts payload.partial)) !>([`(list json)`~ &]))
::
++  test-thinking-budget-v8-marker-and-opaque-replacement
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (browser-publication 1 1 ~['r'])
  ;<  *  bind:m  (lens-replace 'r' & (parse-json '{"kind":"direct"}'))
  ;<  *  bind:m  (browser-label 'browser' 1 1 1 %shown 'Before migration' 'web')
  ;<  st=state-9  bind:m  got-state
  =/  r  (~(got by runs.lens.st) [moon 'r'])
  =/  h  (history:ts payload.r)
  =.  payload.r  (write-stream:ts payload.r rows.h &)
  =.  runs.lens.st  (~(put by runs.lens.st) [moon 'r'] r)
  ;<  *  bind:m  (do-load agent `!>([%8 *journals-8:ts +>.st]))
  ;<  converted=run:v1:l  bind:m  (stream-entry 'r')
  ;<  ~  bind:m  (ex-equal !>((history:ts payload.converted)) !>(h))
  ;<  *  bind:m  (lens-replace 'r' & s+'opaque')
  ;<  opaque=run:v1:l  bind:m  (stream-entry 'r')
  ;<  ~  bind:m  (ex-equal !>(payload.opaque) !>(s+'opaque'))
  ;<  *  bind:m  (do-load agent ~)
  ;<  *  bind:m  (lens-replace 'r' & (parse-json '{"kind":"restored","thinkingStreamTruncated":true}'))
  ;<  restored=run:v1:l  bind:m  (stream-entry 'r')
  ;<  ~  bind:m  (ex-equal !>((history:ts payload.restored)) !>(h))
  ;<  *  bind:m  (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot moon]))
  ;<  clean=run:v1:l  bind:m  (stream-entry 'r')
  (ex-equal !>(payload.clean) !>((parse-json '{"kind":"restored"}')))
::
++  test-thinking-stream-reserved-field-migrates-owner-data
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  before=state-9  bind:m  got-state
  =/  forged  (parse-json '{"lens":{"thinkingStream":["supplied"],"model":"undertest"}}')
  =.  runs.lens.before  (~(put by runs.lens.before) [moon 'v6'] [& ~2026.1.1 forged])
  ;<  *  bind:m  (do-load agent `!>([%6 +>+.before]))
  ;<  after=run:v1:l  bind:m  (stream-entry 'v6')
  (ex-equal !>(payload.after) !>((parse-json '{"lens":{"model":"undertest"}}')))
::
++  test-presence-joins-early-and-late-receipts-to-final-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  shown  (presence-event moon %client %shown ~ s+'Original tool commentary')
  =/  issued  (presence-event moon %harness %set ~['run-1' 'run-2'] s+'Original tool commentary')
  =/  accepted  (presence-event moon %host %accepted ~ s+'Original tool commentary')
  ;<  *  bind:m  (do-poke %steward-presence-event-1 !>(shown))
  ;<  *  bind:m  ((do-as moon) (do-poke %steward-presence-event-1 !>(issued)))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'run-1' payload &]))
  ;<  *  bind:m  (do-poke %steward-presence-event-1 !>(accepted))
  ;<  *  bind:m  (do-poke %steward-presence-event-1 !>(accepted))
  ;<  one=cage  bind:m  (got-peek /x/v1/lens/presence/(scot %p moon)/run-1)
  ;<  two=cage  bind:m  (got-peek /x/v1/lens/presence/(scot %p moon)/run-2)
  ;<  ~  bind:m  (ex-equal q.one q.two)
  =/  body  !<(json q.one)
  ?>  ?=([%o *] body)
  =/  episodes  (~(got by p.body) 'episodes')
  ?>  ?=([%a ^ ~] episodes)
  =/  one-row  i.p.episodes
  ?>  ?=([%o *] one-row)
  =/  raw  (~(got by p.one-row) 'events')
  ?>  ?=([%a *] raw)
  ;<  ~  bind:m  (ex-equal !>((lent p.raw)) !>(3))
  ;<  st=state-9  bind:m  got-state
  =/  bucket  (~(got by diagnostics.st) moon)
  =/  row  (~(got by bucket) 'episode-1')
  ;<  ~  bind:m  (ex-equal !>((lent events.row)) !>(3))
  =/  events=(list observation:v1:pd)  (turn (flop events.row) |=(e=sample:v1:pd data.e))
  ;<  ~  bind:m  (ex-equal !>(events) !>(~[[source step at detail]:shown [source step at detail]:issued [source step at detail]:accepted]))
  =/  saved  (~(got by runs.lens.st) [moon 'run-1'])
  ;<  ~  bind:m  (ex-equal !>(complete.saved) !>(&))
  (ex-equal !>(trimmed.row) !>(0))
::
++  test-presence-rejects-impersonation-and-foreign-device-receipts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  spoof  (presence-event ~zod %harness %set ~['r'] ~)
  =/  foreign  (presence-event moon %client %shown ~ ~)
  =/  unauthorized  (presence-event moon %host %accepted ~['r'] ~)
  ;<  ~  bind:m  (ex-fail ((do-as ~zod) (do-poke %steward-presence-event-1 !>(spoof))))
  ;<  ~  bind:m  (ex-fail ((do-as moon) (do-poke %steward-presence-event-1 !>(spoof))))
  ;<  ~  bind:m  (ex-fail ((do-as moon) (do-poke %steward-presence-event-1 !>(foreign))))
  ;<  ~  bind:m  (ex-fail (do-poke %steward-presence-event-1 !>(unauthorized)))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl:gall b(src moon)))
  ;<  read=(unit (unit cage))  bind:m  (get-peek /x/v1/lens/presence/(scot %p moon)/r)
  ;<  trust=(unit (unit cage))  bind:m  (get-peek /x/v1/lens/presence/trusted/(scot %p moon))
  (ex-equal !>([read trust]) !>([[~ ~] [~ ~]]))
::
++  test-presence-local-producer-cannot-follow-owner-reconfiguration
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  =/  bound  (presence-event ~dev %harness %set ~['r'] (parse-json '{"recipient":"~dev","sequence":1}'))
  =/  old  (presence-event ~dev %transport %dispatch ~ ~)
  ;<  a=(list card)  bind:m  (do-poke %steward-presence-event-1 !>(bound))
  ;<  b=(list card)  bind:m  (do-poke %steward-presence-event-1 !>(old))
  ;<  ~  bind:m  (ex-cards (welp a b) ~)
  ;<  pre=state-9  bind:m  got-state
  ;<  ~  bind:m  (ex-equal !>(diagnostics.pre) !>(~))
  ;<  ~  bind:m  (configure ~dev)
  ;<  *  bind:m  (do-poke %steward-presence-event-1 !>(bound))
  ;<  post=state-9  bind:m  got-state
  (ex-equal !>((~(has by diagnostics.post) ~dev)) !>(&))
::
++  presence-renewals
  |=  count=@ud
  =/  m  (mare ,~)
  ^-  form:m
  ?~  count  (pure:m ~)
  =/  detail  (frond:enjs:format 'sequence' (numb:enjs:format count))
  =/  evt  (presence-event moon %transport %renew ~ detail)
  ;<  *  bind:m  ((do-as moon) (do-poke %steward-presence-event-1 !>(evt)))
  $(count (dec count))
::
++  test-presence-heartbeats-preserve-shown-history-and-untrust-purges
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  shown  (presence-event moon %client %shown ~ s+'The original commentary')
  =/  issued  (presence-event moon %harness %set ~['r'] ~)
  ;<  *  bind:m  (do-poke %steward-presence-event-1 !>(shown))
  ;<  *  bind:m  ((do-as moon) (do-poke %steward-presence-event-1 !>(issued)))
  ;<  ~  bind:m  (presence-renewals 129)
  ;<  st=state-9  bind:m  got-state
  =/  row  (~(got by (~(got by diagnostics.st) moon)) 'episode-1')
  ;<  ~  bind:m  (ex-equal !>([trimmed display-trimmed]:row) !>([2 0]))
  ;<  ~  bind:m  (ex-equal !>((lent events.row)) !>(129))
  =/  oldest  (snag 128 events.row)
  ;<  ~  bind:m  (ex-equal !>(detail.data.oldest) !>(s+'The original commentary'))
  ;<  *  bind:m  (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot moon]))
  ;<  path-read=(unit (unit cage))  bind:m  (get-peek /x/v1/lens/presence/(scot %p moon)/r)
  ;<  ~  bind:m  (ex-equal !>(path-read) !>([~ ~]))
  ;<  after=state-9  bind:m  got-state
  (ex-equal !>((~(has by diagnostics.after) moon)) !>(|))
::
++  test-presence-json-input
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  evt  (presence-event ~dev %client %shown ~ s+'Checking...')
  =/  encoded
    %-  parse-json
    '{"bot":"~dev","episode":"episode-1","runs":[],"source":"client","step":"shown","at":"~2026.12.8","detail":"Checking..."}'
  (ex-equal !>((json:grab:~(. presence-mark evt) encoded)) !>(evt))
::
++  test-presence-state-6-migration
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  before=state-9  bind:m  got-state
  ;<  *  bind:m  (do-load agent `!>([%6 +>+.before]))
  ;<  after=state-9  bind:m  got-state
  (ex-equal !>(before) !>(after))
::
++  test-current-state-reload-preserves-browser-history
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (browser-publication 1 1 ~['r'])
  ;<  *  bind:m  (browser-label 'web-A' 1 1 1 %shown 'Reading' 'web')
  ;<  *  bind:m  (lens-replace 'r' & (parse-json '{"lens":{}}'))
  ;<  before=state-9  bind:m  got-state
  ;<  *  bind:m  (do-load agent ~)
  ;<  after=state-9  bind:m  got-state
  (ex-equal !>(before) !>(after))
::
++  test-lens-from-foreign-ship-crashes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as ~zod)
  (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-x' payload &]))
::
::  a trusted bot's run is accepted; stored keyed by src (the bot)
::
++  test-lens-from-trusted-bot-accepted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  caz=(list card)  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-moon' payload &]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  %-  ex-fact
        :*  ~[/v1/lens]
            %steward-lens-update-1
            !>(`update:v1:l`[%entry [moon 'lens-moon'] [& ~2024.1.1 payload]])
        ==
    ==
  ;<  res=cage  bind:m  (got-peek /x/v1/lens/run/(scot %p moon)/lens-moon)
  =+  !<(=update:v1:l q.res)
  (ex-equal !>(update) !>(`update:v1:l`[%entry [moon 'lens-moon'] [& ~2024.1.1 payload]]))
::
::  an untrusted ship's %entry is rejected — sponsorship is not auto-trust
::
++  test-entry-from-untrusted-rejected
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as moon)
  (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'no-trust' payload &]))
::
::  %untrust-bot revokes trust; a later %entry from that ship is rejected
::
++  test-untrust-bot-removes-trust
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'while-trusted' payload &]))
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot moon]))
  %-  ex-fail
  %-  (do-as moon)
  (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'after-untrust' payload &]))
::
::  %trust-bot is self-only — a foreign ship cannot grant itself trust
::
++  test-trust-bot-rejects-foreign-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as ~zod)
  (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot ~zod]))
::
::  %untrust-bot is also self-only
::
++  test-untrust-bot-rejects-foreign-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as ~zod)
  (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot ~zod]))
::
::  sending to a non-self owner emits a %steward-lens-action-1 poke
::
++  test-run-final-sends-to-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-1' payload &]))
  %+  ex-cards  caz
  :~  %-  ex-poke
      :*  /lens/send/(scot %p ~bus)/(scot %t 'lens-1')
          [~bus %steward]
          %steward-lens-action-1
          !>(`action:v1:l`[%entry 'lens-1' payload &])
      ==
  ==
::
::  self-owned bot stores directly without a network hop
::
++  test-self-owner-stores-without-network-hop
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-1' payload &]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  %-  ex-fact
        :*  ~[/v1/lens]
            %steward-lens-update-1
            !>(`update:v1:l`[%entry [~dev 'lens-1'] [& ~2024.1.1 payload]])
        ==
    ==
  ;<  res=cage  bind:m  (got-peek /x/v1/lens/run/(scot %p ~dev)/lens-1)
  =+  !<(=update:v1:l q.res)
  (ex-equal !>(update) !>(`update:v1:l`[%entry [~dev 'lens-1'] [& ~2024.1.1 payload]]))
::
::  a poke from a trusted bot is stored keyed by src.bowl (the bot)
::
++  test-action-stores-keyed-by-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  caz=(list card)  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-2' payload |]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  %-  ex-fact
        :*  ~[/v1/lens]
            %steward-lens-update-1
            !>(`update:v1:l`[%entry [moon 'lens-2'] [| ~2024.1.1 payload]])
        ==
    ==
  ;<  res=cage  bind:m  (got-peek /x/v1/lens/run/(scot %p moon)/lens-2)
  =+  !<(=update:v1:l q.res)
  (ex-equal !>(update) !>(`update:v1:l`[%entry [moon 'lens-2'] [| ~2024.1.1 payload]]))
::
::  final=& marks the run complete
::
++  test-final-marks-run-complete
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-3' payload |]))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-3' payload &]))
  ;<  res=cage  bind:m  (got-peek /x/v1/lens/run/(scot %p moon)/lens-3)
  =+  !<(=update:v1:l q.res)
  ?>  ?=(%entry -.update)
  (ex-equal !>(complete.run.entry.update) !>(&))
::
::  a late partial (final=|) arriving after a final (final=&) is dropped
::
++  test-late-event-after-final-is-dropped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-4' payload &]))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now ~2024.1.2)))
  ;<  caz=(list card)  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'lens-4' payload2 |]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  res=cage  bind:m  (got-peek /x/v1/lens/run/(scot %p moon)/lens-4)
  =+  !<(=update:v1:l q.res)
  ?>  ?=(%entry -.update)
  (ex-equal !>(run.entry.update) !>(`run:v1:l`[& ~2024.1.1 payload]))
::
::  retention is count-only: with the cap at 2, a third run for the same bot
::  drops the oldest, regardless of age
::
++  test-runs-pruned-by-count
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%configure 2]))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'run-a' payload &]))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add ~2024.1.1 ~m1))))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'run-b' payload &]))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add ~2024.1.1 ~m2))))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'run-c' payload &]))
  ;<  res=cage  bind:m  (got-peek /x/v1/lens/recent)
  =+  !<(=update:v1:l q.res)
  ?>  ?=(%recent -.update)
  ;<  ~  bind:m  (ex-equal !>((lent entries.update)) !>(2))
  ::  oldest (run-a) dropped; newest first
  =/  ids  (turn entries.update |=(=entry:v1:l id.entry))
  (ex-equal !>(ids) !>(`(list @t)`~['run-c' 'run-b']))
::
::  %configure sets the per-bot cap and prunes every bot immediately
::
++  test-configure-cap-prunes-existing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'run-a' payload &]))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add ~2024.1.1 ~m1))))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'run-b' payload &]))
  ;<  *  bind:m
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%configure 1]))
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  (ex-equal !>(~(wyt by runs.lens.st)) !>(1))
::
::  /x/v1/lens/since/[da] returns entries with received >= cutoff, newest
::  first
::
++  test-since-scry-filters-by-cutoff
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'run-a' payload &]))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add ~2024.1.1 ~m1))))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'run-b' payload &]))
  ;<  res=cage  bind:m
    (got-peek /x/v1/lens/since/(scot %da (add ~2024.1.1 ~m1)))
  =+  !<(=update:v1:l q.res)
  ?>  ?=(%recent -.update)
  ;<  ~  bind:m  (ex-equal !>((lent entries.update)) !>(1))
  ?>  ?=(^ entries.update)
  (ex-equal !>(id.i.entries.update) !>('run-b'))
::
::  a lens run payload attributed to cron job .job, as the gateway stamps it
::
++  cron-payload
  |=  job=@t
  ^-  json
  =,  enjs:format
  %-  pairs
  :~  ['schemaVersion' (numb 1)]
      :-  'lens'
      (pairs ~[['runKind' s+'cron'] ['cron' (frond 'jobId' s+job)]])
  ==
::  a cron run recorded before the gateway stamped .cron: only its trigger
::  preview names the job
::
++  legacy-cron-payload
  |=  job=@t
  ^-  json
  =,  enjs:format
  %-  pairs
  :~  ['schemaVersion' (numb 1)]
      :-  'lens'
      %-  pairs
      :~  ['runKind' s+'cron']
          ['triggerDetails' (frond 'preview' s+(cat 3 'cron job ' job))]
      ==
  ==
::  +moon sends one finalized run, a minute after the last
::
++  moon-run
  |=  [=id:v1:l jon=json]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~m1))))
  ;<  *  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry id jon &]))
  (pure:m ~)
::
++  page-ids
  |=  =update:v1:l
  ^-  [total=@ud ids=(list id:v1:l)]
  ?>  ?=(%page -.update)
  [total.update (turn entries.update |=(=entry:v1:l id.entry))]
::
::  the cron scry pages one job's runs, newest first, matching stamped and
::  legacy records and nothing else, and counts every run of the job
::
++  test-cron-scry-pages-runs-of-one-job
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  ;<  ~  bind:m  (moon-run 'run-a' (cron-payload 'job-1'))
  ;<  ~  bind:m  (moon-run 'run-b' (legacy-cron-payload 'job-1'))
  ;<  ~  bind:m  (moon-run 'run-c' (cron-payload 'job-2'))
  ;<  ~  bind:m  (moon-run 'run-d' payload)
  ;<  ~  bind:m  (moon-run 'run-e' (cron-payload 'job-1'))
  =/  base  /x/v1/lens/cron/(scot %p moon)/job-1
  ;<  res=cage  bind:m  (got-peek (weld base /2))
  ;<  ~  bind:m
    %+  ex-equal  !>((page-ids !<(update:v1:l q.res)))
    !>(`[@ud (list id:v1:l)]`[3 ~['run-e' 'run-b']])
  ::  run-b arrived at ~2024.1.1..00.02.00
  ;<  res=cage  bind:m
    (got-peek (weld base /2/(scot %da (add ~2024.1.1 ~m2))))
  ;<  ~  bind:m
    %+  ex-equal  !>((page-ids !<(update:v1:l q.res)))
    !>(`[@ud (list id:v1:l)]`[3 ~['run-a']])
  ;<  res=cage  bind:m  (got-peek /x/v1/lens/cron/(scot %p ~dev)/job-1/2)
  (ex-equal !>((page-ids !<(update:v1:l q.res))) !>(`[@ud (list id:v1:l)]`[0 ~]))
::
::  an oversized payload (jam > 512KB) is dropped, not stored or facted
::
++  test-oversized-payload-dropped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  trust-moon
  =/  big=json  [%s `@t`(rap 3 (reap 530.000 'x'))]
  ;<  caz=(list card)  bind:m
    %-  (do-as moon)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%entry 'big' big &]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  run=(unit (unit cage))  bind:m
    (get-peek /x/v1/lens/run/(scot %p moon)/big)
  (ex-equal !>(?=([~ ~] run)) !>(&))
::
::  a retry for a run we host locally (bot == our) emits a %retry-requested
::  fact on /v1/lens for the local gateway to pick up
::
++  test-retry-local-emits-fact
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%retry ~dev 'lens-r']))
  %+  ex-cards  caz
  :~  %-  ex-fact
      :*  ~[/v1/lens]
          %steward-lens-update-1
          !>(`update:v1:l`[%retry-requested 'lens-r' ~dev])
      ==
  ==
::
::  a retry for a bot we own (bot != our) relays cross-ship to that bot's
::  steward
::
++  test-retry-relays-cross-ship
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%retry moon 'lens-r']))
  %+  ex-cards  caz
  :~  %-  ex-poke
      :*  /lens/retry/(scot %p moon)/(scot %t 'lens-r')
          [moon %steward]
          %steward-lens-action-1
          !>(`action:v1:l`[%retry moon 'lens-r'])
      ==
  ==
::
::  a retry from the configured owner (cross-ship) for one of our bots is
::  accepted and emits the local fact
::
++  test-retry-from-owner-accepted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m
    %-  (do-as ~bus)
    (do-poke %steward-lens-action-1 !>(`action:v1:l`[%retry ~dev 'lens-r']))
  %+  ex-cards  caz
  :~  %-  ex-fact
      :*  ~[/v1/lens]
          %steward-lens-update-1
          !>(`update:v1:l`[%retry-requested 'lens-r' ~bus])
      ==
  ==
::
::  a cross-ship retry (from the owner) must target us — it is never proxied
::  on to a third ship
::
++  test-retry-cross-ship-no-proxy
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  %-  ex-fail
  %-  (do-as ~bus)
  (do-poke %steward-lens-action-1 !>(`action:v1:l`[%retry ~zod 'lens-r']))
::
::  a retry from a foreign ship (neither us nor the configured owner) crashes
::
++  test-retry-from-foreign-crashes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  %-  ex-fail
  %-  (do-as ~zod)
  (do-poke %steward-lens-action-1 !>(`action:v1:l`[%retry ~dev 'lens-r']))
::
::  fresh initialization starts every module and seeds current state
::
++  test-migration-fresh-initialization
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (set-scry-gate scries)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  ;<  caz=(list card)  bind:m  (do-init dap agent)
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-task /activity [~dev %activity] %watch /v5)
        (ex-task /journey/chat [~dev %chat] %watch /v4)
        (ex-task /journey/channels [~dev %channels] %watch /v4)
        ex-eyre-connect
        (ex-cleanup-timer ~2000.1.1)
        (ex-prompts-cleanup-timer ~2000.1.1)
    ==
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(-.st) !>(%9))
  ;<  ~  bind:m
    (ex-equal !>(max-runs-per-bot.lens.st) !>(`@ud`3.000))
  (ex-equal !>(tasks.automation.st) !>(*(map ship tasks:v1:au)))
::
++  test-watch-rejects-foreign-ship
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as ~zod)
  (do-watch /v1/lens)
::  the gateway path's local-only guard is per-path code since the
::  automation change; it needs its own rejection coverage
::
++  test-watch-rejects-foreign-ship-gateway
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as ~zod)
  (do-watch /v1/gateway)
::  ==========================================================
::  GATEWAY MODULE TESTS
::  ==========================================================
::
::  after setup+configure+ga-configure the gateway has an owner and timing.
::  lifecycle pokes use %steward-gateway-action-1.
::
++  setup-gateway
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  ~  bind:m  ga-configure
  (pure:m ~)
::
++  test-gw-configure-sets-timing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(active-window.gateway.st) !>(~m5))
  (ex-equal !>(reply-cooldown.gateway.st) !>(~m5))
::
++  test-gw-lifecycle-poke-crashes-without-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  ga-configure
  (ex-fail (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' (add ~2024.1.1 ~m2)])))
::
::
++  status-messages
  |=  enabled=?
  (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%status-messages enabled]))
::
++  test-gw-status-messages-default-enabled
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  res=cage  bind:m  (got-peek /x/v1/gateway/status-messages)
  (ex-equal q.res !>(&))
::
++  test-gw-status-messages-setting-persists
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  caz=(list card)  bind:m  (status-messages |)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  *  bind:m  (do-load agent ~)
  ;<  res=cage  bind:m  (got-peek /x/v1/gateway/status-messages)
  ;<  ~  bind:m  (ex-equal q.res !>(|))
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%configure ~m7 ~m9]))
  ;<  res=cage  bind:m  (got-peek /x/v1/gateway/status-messages)
  ;<  ~  bind:m  (ex-equal q.res !>(|))
  ;<  caz=(list card)  bind:m  (status-messages &)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  res=cage  bind:m  (got-peek /x/v1/gateway/status-messages)
  (ex-equal q.res !>(&))
::
++  test-gw-status-messages-rejects-remote-poke
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  ~  bind:m  (ex-fail ((do-as ~bus) (status-messages |)))
  ;<  res=cage  bind:m  (got-peek /x/v1/gateway/status-messages)
  (ex-equal q.res !>(&))
::
++  test-gw-disabled-offline-reply-preserves-bookkeeping
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  *  bind:m  (status-messages |)
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~bus ~2024.1.1))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-fact-paths ~[/v1/gateway])])
  ;<  st=state-9  bind:m  got-state
  ;<  ~  bind:m  (ex-equal !>(last-owner-msg.gateway.st) !>(~2024.1.1))
  ;<  ~  bind:m  (ex-equal !>(last-auto-reply.gateway.st) !>(~))
  ;<  ~  bind:m  (ex-equal !>(last-auto-reply-to.gateway.st) !>(~))
  ;<  *  bind:m  (status-messages &)
  ;<  caz=(list card)  bind:m
    (do-agent (make-dm-fact ~bus (add ~2024.1.1 ~s1)))
  %+  ex-cards  caz
  :~  (ex-fact-paths ~[/v1/gateway])
      (ex-poke-wire /gateway/dm/send)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
++  test-gw-disabled-restart-messages-preserve-liveness
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  *  bind:m  (status-messages |)
  =/  lease  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease]))
  ;<  *  bind:m  (do-agent (make-dm-fact ~bus ~2024.1.1))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'model-change']))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-arvo /gateway/lease-check %b %rest lease) (liveness-poke |) (ex-fact-paths ~[/v1/gateway])])
  ;<  st=state-9  bind:m  got-state
  ;<  ~  bind:m  (ex-equal !>(status.gateway.st) !>(%down))
  ;<  ~  bind:m  (ex-equal !>(notify-on-start.gateway.st) !>(|))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-2' lease]))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-arvo /gateway/lease-check %b %rest lease) (ex-arvo /gateway/lease-check %b %wait lease) (liveness-poke &) (ex-fact-paths ~[/v1/gateway])])
  ;<  ~  bind:m  (wait ~m3)
  ;<  caz=(list card)  bind:m  (do-arvo /gateway/lease-check [%behn %wake ~])
  ;<  ~  bind:m
    (ex-cards caz ~[(liveness-poke |) (ex-fact-paths ~[/v1/gateway])])
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>(status.gateway.st) !>(%down))
::
++  test-gw-disabling-clears-owner-notice-latch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease]))
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'model-change']))
  ;<  *  bind:m  (status-messages |)
  ;<  *  bind:m  (status-messages &)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-2' lease]))
  (ex-cards caz ~[(ex-arvo /gateway/lease-check %b %rest lease) (ex-arvo /gateway/lease-check %b %wait lease) (liveness-poke &) (ex-fact-paths ~[/v1/gateway])])
::
++  test-migration-state-2-preserves-all-slices
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  populate-released-slices
  ;<  ~  bind:m  (project-automation ~[['task' (automation-task 'Saved task')]])
  ;<  before=state-9  bind:m  got-state
  =/  old=state-2
    :*  %2
      owner.before
      bots.before
      lens.before
      +.gateway.before
      (as-v0-automation automation.before)
  ==
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  ::  crossing %4 -> %5 records both sweep times, so both are armed;
  ::  +moon is already watched from the populate step, so it is not
  ::  watched again
  ::
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  ex-eyre-connect
        (ex-cleanup-timer ~2024.1.1)
        (ex-prompts-cleanup-timer ~2024.1.1)
    ==
  ;<  after=state-9  bind:m  got-state
  (ex-equal !>(after) !>(before))
::
::  %4 was the last shape before the prompts module: every populated slice
::  crosses into the current state unchanged, and the new sweep times are
::  armed rather than carried
::
++  test-migration-state-4-preserves-all-slices
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  populate-released-slices
  ;<  ~  bind:m  (project-automation ~[['task' (automation-task 'Saved task')]])
  ;<  before=state-9  bind:m  got-state
  =/  old=state-4
    :*  %4
        owner.before
        bots.before
        lens.before
        gateway.before
        [tasks requests pending]:automation.before
    ==
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  ex-eyre-connect
        (ex-cleanup-timer ~2024.1.1)
        (ex-prompts-cleanup-timer ~2024.1.1)
    ==
  ;<  after=state-9  bind:m  got-state
  (ex-equal !>(after) !>(before))
::
::  %3 → %4 widens every stored task: the new fields start empty and the
::  rest of the slice is carried across untouched
::
++  test-migration-state-3-widens-tasks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  populate-released-slices
  ;<  ~  bind:m  (project-automation ~[['task' (automation-task 'Saved task')]])
  ;<  before=state-9  bind:m  got-state
  =/  old=state-3
    :*  %3
        owner.before
        bots.before
        lens.before
        gateway.before
        (as-v0-automation automation.before)
    ==
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  ::  a %3 load also crosses %4 -> %5, which arms both sweeps; +moon is
  ::  already watched from the populate step
  ::
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  ex-eyre-connect
        (ex-cleanup-timer ~2024.1.1)
        (ex-prompts-cleanup-timer ~2024.1.1)
    ==
  ;<  after=state-9  bind:m  got-state
  ;<  ~  bind:m  (ex-equal !>(after) !>(before))
  =/  widened  (~(got by (~(got by tasks.automation.after) ~dev)) 'task')
  ;<  ~  bind:m  (ex-equal !>(delivery.widened) !>(*(unit delivery:v1:au)))
  (ex-equal !>(name.widened) !>(`'Saved task'))
::
++  test-gw-start-sets-status-up
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~s90)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo /gateway/lease-check %b %wait lease-time)
        (liveness-poke &)
        (ex-fact-paths ~[/v1/gateway])
    ==
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(status.gateway.st) !>(%up))
  (ex-equal !>(lease-until.gateway.st) !>(`lease-time))
::
++  test-gw-heartbeat-restores-up-after-expiry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~s90)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  ~  bind:m  (wait ~s91)
  ;<  *  bind:m  (do-arvo /gateway/lease-check [%behn %wake ~])
  =/  new-lease  (add ~2024.1.1 ~m5)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-heartbeat 'boot-1' new-lease]))
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(status.gateway.st) !>(%up))
  ;<  ~  bind:m  (ex-equal !>(pending-restart.gateway.st) !>(|))
  (ex-equal !>(lease-until.gateway.st) !>(`new-lease))
::
++  test-gw-stop-sets-down
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'test']))
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(status.gateway.st) !>(%down))
  (ex-equal !>(pending-restart.gateway.st) !>(&))
::
::  a stop for a stale boot-id is a no-op even when it carries an
::  owner-initiated reason: no DM, no liveness poke, no fact, no latch
::
++  test-gw-stale-stop-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-old' 'model-change']))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(status.gateway.st) !>(%up))
  ;<  ~  bind:m  (ex-equal !>(boot-id.gateway.st) !>(`'boot-1'))
  ;<  ~  bind:m  (ex-equal !>(notify-on-start.gateway.st) !>(|))
  (ex-equal !>(pending-restart.gateway.st) !>(|))
::
++  test-gw-stale-heartbeat-after-stop-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'shutdown']))
  =/  new-lease  (add ~2024.1.1 ~m5)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-heartbeat 'boot-1' new-lease]))
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(status.gateway.st) !>(%down))
  ;<  ~  bind:m  (ex-equal !>(boot-id.gateway.st) !>(~))
  (ex-equal !>(pending-restart.gateway.st) !>(&))
::
++  test-gw-lease-expiry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~s90)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  ~  bind:m  (wait ~s91)
  ;<  *  bind:m  (do-arvo /gateway/lease-check [%behn %wake ~])
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(status.gateway.st) !>(%down))
  (ex-equal !>(pending-restart.gateway.st) !>(&))
::
++  test-gw-owner-dm-while-down-sends-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ::  gateway is %down (never started)
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~bus ~2024.1.1))
  %+  ex-cards  caz
  :~  (ex-fact-paths ~[/v1/gateway])
      (ex-poke-wire /gateway/dm/send)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
++  test-gw-owner-dm-while-healthy-no-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~bus ~2024.1.1))
  %+  ex-cards  caz
  :~  (ex-fact-paths ~[/v1/gateway])
  ==
::
::  a non-owner DM never gets the offline auto-reply or an owner-activity
::  fact (it does count as an interaction — see the activity-window tests)
::
++  test-gw-non-owner-dm-no-cards
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~zod ~2024.1.1))
  (ex-cards caz ~)
::
::  the bot's own messages are neither owner activity nor an interaction
::
++  test-gw-self-message-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  ~  bind:m  ga-configure
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~dev ~2024.1.1))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(last-owner-msg.gateway.st) !>(*@da))
  (ex-equal !>(last-interaction.gateway.st) !>(*@da))
::
++  test-gw-dedupe-same-message-key
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~bus ~2024.1.1))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-fact-paths ~[/v1/gateway])
        (ex-poke-wire /gateway/dm/send)
        (ex-fact-paths ~[/v1/gateway])
    ==
  ;<  ~  bind:m  (wait ~m6)
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~bus ~2024.1.1))
  %+  ex-cards  caz
  :~  (ex-fact-paths ~[/v1/gateway])
  ==
::
++  test-gw-cooldown-suppresses-second-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~bus ~2024.1.1))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-fact-paths ~[/v1/gateway])
        (ex-poke-wire /gateway/dm/send)
        (ex-fact-paths ~[/v1/gateway])
    ==
  ;<  ~  bind:m  (wait ~s1)
  =/  t2  (add ~2024.1.1 ~s1)
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~bus t2))
  %+  ex-cards  caz
  :~  (ex-fact-paths ~[/v1/gateway])
  ==
::
++  test-gw-start-clears-pending-restart
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'test']))
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(pending-restart.gateway.st) !>(&))
  =/  lease-time-2  (add ~2024.1.1 ~m4)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-2' lease-time-2]))
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(status.gateway.st) !>(%up))
  (ex-equal !>(pending-restart.gateway.st) !>(|))
::
++  test-gw-scry-status
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  res=cage  bind:m  (got-peek /x/v1/gateway/status)
  =+  !<([=status:v1:g lut=(unit @da)] q.res)
  ;<  ~  bind:m  (ex-equal !>(status) !>(%up))
  (ex-equal !>(lut) !>(`lease-time))
::
::  ==========================================================
::  automation edit loop
::  ==========================================================
::
::  ~dev is the bot when ~bus is its configured owner, and the owner
::  when editing +moon's tasks. .rid is a fixed request id; every edit
::  creates one task
::
++  rid  ^-  request-id:v1:au  `@uv`0x1234.5678
++  edit-create  ^-  edit:v1:au  [%create (automation-task 'New task')]
++  created  ^-  response-body:v1:au  [%created 'job-1']
++  req-wire
  |=  [bot=ship kind=@ta]
  ^-  wire
  /automation/req/(scot %p bot)/(scot %uv rid)/[kind]
++  req-path
  |=  requester=ship
  ^-  path
  /v1/automation/request/(scot %p requester)/(scot %uv rid)
++  local-req-path  ^-  path  /v1/automation/request/(scot %uv rid)
++  harness-path  ^-  path  /v1/automation/harness
::
++  do-edit
  |=  [bot=ship =edit:v1:au]
  (do-poke %steward-automation-action-1 !>(`action:v1:au`[%edit rid bot edit]))
++  do-command
  |=  =edit:v1:au
  (do-poke %steward-automation-command-1 !>(`c-automation:v1:au`[%edit rid edit]))
++  do-finalize
  |=  body=response-body:v1:au
  (do-poke %steward-automation-action-1 !>(`action:v1:au`[%finalize rid body]))
++  do-req-watch-sign
  |=  [bot=ship =sign:agent:gall]
  (do-agent (req-wire bot %watch) [bot %steward] sign)
++  do-req-poke-sign
  |=  [bot=ship =sign:agent:gall]
  (do-agent (req-wire bot %poke) [bot %steward] sign)
++  do-req-wake
  |=  bot=ship
  (do-arvo (req-wire bot %wake) [%behn %wake ~])
::  wakes the armed sweep: its wire carries the time the agent recorded
::
++  do-cleanup-wake
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  st=state-9  bind:m  got-state
  %+  do-arvo  /automation/cleanup/(scot %da sweep.automation.st)
  [%behn %wake ~]
++  response-fact
  |=  body=response-body:v1:au
  ^-  sign:agent:gall
  [%fact %steward-automation-response-1 !>(`response:v1:au`[rid body])]
::
++  ex-req-watch
  |=  bot=ship
  (ex-task (req-wire bot %watch) [bot %steward] %watch (req-path ~dev))
++  ex-req-poke
  |=  [bot=ship =edit:v1:au]
  %^  ex-task  (req-wire bot %poke)  [bot %steward]
  [%poke %steward-automation-command-1 !>(`c-automation:v1:au`[%edit rid edit])]
++  ex-req-wake
  |=  [bot=ship at=@da]
  (ex-card %pass (req-wire bot %wake) %arvo %b %wait (add at ~s20))
++  ex-req-leave
  |=  bot=ship
  (ex-task (req-wire bot %watch) [bot %steward] %leave ~)
++  ex-local-response
  |=  body=response-body:v1:au
  %^  ex-fact  ~[local-req-path]  %steward-automation-response-1
  !>(`response:v1:au`[rid body])
++  ex-bot-response
  |=  [requester=ship body=response-body:v1:au]
  %^  ex-fact  ~[(req-path requester)]  %steward-automation-response-1
  !>(`response:v1:au`[rid body])
++  ex-dispatch
  |=  [paths=(list path) =edit:v1:au]
  (ex-fact paths %steward-automation-dispatch-1 !>(`dispatch:v1:au`[rid edit]))
++  ex-cleanup-timer
  |=  at=@da
  =/  wake=@da  (add at ~m5)
  (ex-card %pass /automation/cleanup/(scot %da wake) %arvo %b %wait wake)
++  ex-eyre-connect
  (ex-card %pass /eyre/steward %arvo %e %connect [~ /steward] %steward)
++  ex-relay
  |=  [bot=ship =edit:v1:au at=@da]
  ^-  (list $-(card tang))
  ~[(ex-req-watch bot) (ex-req-poke bot edit) (ex-req-wake bot at)]
::
++  got-request
  =/  m  (mare ,incoming-request:v1:au)
  ^-  form:m
  ;<  st=state-9  bind:m  got-state
  (pure:m (~(got by requests.automation.st) rid))
++  got-requests
  =/  m  (mare ,requests:v1:au)
  ^-  form:m
  ;<  st=state-9  bind:m  got-state
  (pure:m requests.automation.st)
++  got-pending
  =/  m  (mare ,pending:v1:au)
  ^-  form:m
  ;<  st=state-9  bind:m  got-state
  (pure:m pending.automation.st)
++  advance-clock
  |=  by=@dr
  (jab-bowl |=(b=bowl b(now (add now.b by))))
::
::  HTTP fixtures
::
::  a request with a body declares it JSON, as every real client does;
::  +http-request-typed sets the content-type explicitly
::
++  http-request
  |=  [authenticated=? method=method:http url=@t body=(unit @t)]
  ^-  inbound-request:eyre
  =/  ct=(unit @t)  ?~(body ~ `'application/json')
  (http-request-typed authenticated method url body ct)
++  http-request-typed
  |=  [authenticated=? method=method:http url=@t body=(unit @t) ct=(unit @t)]
  ^-  inbound-request:eyre
  :*  authenticated
      |
      [%ipv4 .127.0.0.1]
      :^  method  url
        ?~(ct ~ ~[['content-type' u.ct]])
      ?~(body ~ `(as-octs:mimes:html u.body))
  ==
++  do-http
  |=  [eyre-id=@ta req=inbound-request:eyre]
  (do-poke %handle-http-request !>([eyre-id req]))
++  ex-http
  |=  [eyre-id=@ta code=@ud ct=@t body=@t]
  ^-  (list $-(card tang))
  =/  paths=(list path)  ~[/http-response/[eyre-id]]
  :~  %^  ex-fact  paths  %http-response-header
      !>(`response-header:http`[code ~[['content-type' ct]]])
      (ex-fact paths %http-response-data !>(`(unit octs)``(as-octs:mimes:html body)))
      (ex-card %give %kick paths ~)
  ==
++  ex-http-response
  |=  [eyre-id=@ta body=response-body:v1:au]
  ^-  (list $-(card tang))
  %-  ex-http
  :^  eyre-id  200  'application/json'
  (en:json:html (response:enjs:aj [rid body]))
++  edit-url  ^-  @t  '/steward/~/v1/automation'
++  request-url
  ^-  @t
  (crip "/steward/~/v1/automation/request/{(scow %uv rid)}")
++  tasks-url  ^-  @t  '/steward/~/v1/automation/tasks'
++  finalize-url  ^-  @t  '/steward/~/v1/automation/finalize'
::  +got-logs: the [volume event] of every report steward sent to %logs.
::  ex-cards drops these cards, so the reports are asserted on their own
::
++  got-logs
  |=  caz=(list card)
  ^-  (list [volume:v1:lg @t])
  %+  murn  caz
  |=  =card
  ^-  (unit [volume:v1:lg @t])
  ?.  ?=([%pass [%logs ~] %agent [@ %logs] %poke %log-action-1 *] card)
    ~
  =+  !<(=a-log:v1:lg q.cage.task.q.card)
  ?.  ?=(%log -.a-log)  ~
  =/  vol=volume:v1:lg
    ?-  -.event.a-log
      %fail  vol.event.a-log
      %tell  vol.event.a-log
    ==
  =/  named  (skim data.a-log |=([k=@t *] =('event' k)))
  ?~  named  ~
  ?.  ?=([%s *] q.i.named)  ~
  `[vol p.q.i.named]
++  finalize-post-body
  |=  body=response-body:v1:au
  ^-  @t
  (en:json:html (response:enjs:aj [rid body]))
++  ex-http-finalized
  |=  [eyre-id=@ta finalized=?]
  ^-  (list $-(card tang))
  %-  ex-http
  :^  eyre-id  200  'application/json'
  %-  en:json:html
  %-  pairs:enjs:format
  ~[['requestId' (request-id:enjs:aj rid)] ['finalized' b+finalized]]
++  edit-post-body
  |=  with-rid=?
  ^-  @t
  =/  fields=(list [@t json])
    :~  ['bot' s+(scot %p moon)]
        ['action' (edit:enjs:aj edit-create)]
    ==
  =?  fields  with-rid  [['requestId' s+(scot %uv rid)] fields]
  (en:json:html (pairs:enjs:format fields))
::
::  ----------------------------------------------------------
::  owner side
::  ----------------------------------------------------------
::
::  an edit registers a request and relays it: watch first, then the
::  command poke, then the pending wake
::
++  test-automation-edit-registers-and-relays
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (do-edit moon edit-create)
  ;<  ~  bind:m  (ex-cards caz (ex-relay moon edit-create ~2024.1.1))
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(bot.req) !>(moon))
  ;<  ~  bind:m  (ex-equal !>(http-id.req) !>(*(unit @ta)))
  ;<  ~  bind:m  (ex-equal !>(poke-status.req) !>(%sending))
  (ex-equal !>(result.req) !>(*(unit response-body:v1:au)))
::
++  test-automation-edit-rejects-foreign-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m
    %-  ex-fail
    %-  (do-as ~zod)
    (do-edit moon edit-create)
  ;<  reqs=requests:v1:au  bind:m  got-requests
  (ex-equal !>(reqs) !>(*requests:v1:au))
::
::  a nacked per-request watch is a typed not-authorized response
::
++  test-automation-edit-watch-nack-is-not-authorized
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  why=tang  ~[leaf+"denied"]
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m  (do-req-watch-sign moon %watch-ack `why)
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-local-response [%error %not-authorized why])])
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(result.req) !>(`[%error %not-authorized why]))
::
++  test-automation-edit-poke-ack-marks-acked
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m  (do-req-poke-sign moon %poke-ack ~)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(poke-status.req) !>(%acked))
::
::  a nacked command is a typed unknown response, and the watch is left
::
++  test-automation-edit-poke-nack-is-unknown
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  why=tang  ~[leaf+"crash"]
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m  (do-req-poke-sign moon %poke-ack `why)
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-local-response [%error %unknown why]) (ex-req-leave moon)])
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(poke-status.req) !>(%nacked))
  (ex-equal !>(result.req) !>(`[%error %unknown why]))
::
::  the bot's response finalizes the request on the client's path and
::  leaves the bot watch
::
++  test-automation-edit-response-finalizes-and-leaves
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-local-response created) (ex-req-leave moon)])
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(result.req) !>(`created))
  (ex-equal !>(final-at.req) !>(`~2024.1.1))
::
::  a response naming another request is ignored
::
++  test-automation-edit-response-for-other-id-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  other=response:v1:au  [`@uv`0xdead created]
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m
    (do-req-watch-sign moon %fact %steward-automation-response-1 !>(other))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(result.req) !>(*(unit response-body:v1:au)))
::
::  the wake marks the request pending; a late response still lands
::
++  test-automation-edit-wake-pends-then-late-response-lands
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m  (do-req-wake moon)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-local-response [%pending %sending])])
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(result.req) !>(`[%pending %sending]))
  ;<  caz=(list card)  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-local-response created) (ex-req-leave moon)])
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(result.req) !>(`created))
::
::  an ack after the wake refreshes the stored pending status
::
++  test-automation-edit-ack-after-wake-refreshes-pending-status
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  *  bind:m  (do-req-wake moon)
  ;<  caz=(list card)  bind:m  (do-req-poke-sign moon %poke-ack ~)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(result.req) !>(`[%pending %acked]))
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'GET' request-url ~))
  (ex-cards caz (ex-http-response 'eyre-1' [%pending %acked]))
::
++  test-automation-edit-wake-after-terminal-is-silent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  *  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  caz=(list card)  bind:m  (do-req-wake moon)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(result.req) !>(`created))
::
::  a client subscribing after the result landed gets it at once; before
::  it lands, nothing; a foreign ship never gets it
::
++  test-automation-edit-local-request-watch-replays-result
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m  (do-watch local-req-path)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  *  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  *  bind:m  (do-leave local-req-path)
  ;<  caz=(list card)  bind:m  (do-watch local-req-path)
  %+  ex-cards  caz
  ~[(ex-fact ~ %steward-automation-response-1 !>(`response:v1:au`[rid created]))]
::
++  test-automation-edit-local-request-watch-rejects-foreign
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  %-  ex-fail
  %-  (do-as ~zod)
  (do-watch local-req-path)
::
::  sweep: a recent unfetched terminal record survives; an aged one, a
::  pending one past its hour, and a fetched one are evicted; an
::  in-flight record is left for its wake
::
++  test-automation-edit-cleanup-keeps-recent-terminal
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  *  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  caz=(list card)  bind:m  do-cleanup-wake
  ;<  ~  bind:m  (ex-cards caz ~[(ex-cleanup-timer ~2024.1.1)])
  ;<  reqs=requests:v1:au  bind:m  got-requests
  (ex-equal !>((~(has by reqs) rid)) !>(&))
::
++  test-automation-edit-cleanup-evicts-aged-terminal
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  *  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  ~  bind:m  (advance-clock ~d2)
  ;<  caz=(list card)  bind:m  do-cleanup-wake
  ;<  ~  bind:m  (ex-cards caz ~[(ex-cleanup-timer (add ~2024.1.1 ~d2))])
  ;<  reqs=requests:v1:au  bind:m  got-requests
  (ex-equal !>(reqs) !>(*requests:v1:au))
::
++  test-automation-edit-cleanup-evicts-pending-after-hour
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  *  bind:m  (do-req-wake moon)
  ;<  ~  bind:m  (advance-clock ~m30)
  ;<  *  bind:m  do-cleanup-wake
  ;<  reqs=requests:v1:au  bind:m  got-requests
  ;<  ~  bind:m  (ex-equal !>((~(has by reqs) rid)) !>(&))
  ;<  ~  bind:m  (advance-clock ~m31)
  ;<  *  bind:m  do-cleanup-wake
  ;<  reqs=requests:v1:au  bind:m  got-requests
  (ex-equal !>(reqs) !>(*requests:v1:au))
::
++  test-automation-edit-cleanup-keeps-in-flight
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  ~  bind:m  (advance-clock ~d2)
  ;<  *  bind:m  do-cleanup-wake
  ;<  reqs=requests:v1:au  bind:m  got-requests
  (ex-equal !>((~(has by reqs) rid)) !>(&))
::
::  ----------------------------------------------------------
::  bot side
::  ----------------------------------------------------------
::
::  only the configured owner may command; a local poke is not the owner
::  unless the owner is this ship
::
++  test-automation-command-requires-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m
    %-  ex-fail
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  ~  bind:m  (configure ~bus)
  ;<  ~  bind:m
    %-  ex-fail
    %-  (do-as ~zod)
    (do-command edit-create)
  ;<  ~  bind:m  (ex-fail (do-command edit-create))
  ;<  pen=pending:v1:au  bind:m  got-pending
  (ex-equal !>(pen) !>(*pending:v1:au))
::
::  with no harness subscribed the bot refuses at once
::
++  test-automation-command-harness-offline-fails-fast
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-bot-response ~bus [%error %harness-offline ~])])
  ;<  pen=pending:v1:au  bind:m  got-pending
  (ex-equal !>(pen) !>(*pending:v1:au))
::
::  with a harness subscribed the command is recorded and dispatched
::
++  test-automation-command-dispatches-to-harness
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m  (do-watch harness-path)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-dispatch ~[harness-path] edit-create)])
  ;<  pen=pending:v1:au  bind:m  got-pending
  =/  expected=pending-command:v1:au  [rid ~bus edit-create ~2024.1.1]
  (ex-equal !>((~(get by pen) rid)) !>(`expected))
::
++  test-automation-finalize-responds-and-drops-pending
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  caz=(list card)  bind:m  (do-finalize created)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-bot-response ~bus created)])
  ;<  pen=pending:v1:au  bind:m  got-pending
  (ex-equal !>(pen) !>(*pending:v1:au))
::
::  the harness's HTTP finalize answers the requester and reports whether
::  the id was still pending, so a retried finalize is harmless
::
++  test-automation-http-finalize-answers-and-drops-pending
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  caz=(list card)  bind:m
    %+  do-http  'eyre-1'
    (http-request & %'POST' finalize-url `(finalize-post-body created))
  ;<  ~  bind:m
    %+  ex-cards  caz
    [(ex-bot-response ~bus created) (ex-http-finalized 'eyre-1' &)]
  ;<  pen=pending:v1:au  bind:m  got-pending
  ;<  ~  bind:m  (ex-equal !>(pen) !>(*pending:v1:au))
  ;<  caz=(list card)  bind:m
    %+  do-http  'eyre-2'
    (http-request & %'POST' finalize-url `(finalize-post-body created))
  (ex-cards caz (ex-http-finalized 'eyre-2' |))
::
++  test-automation-http-finalize-rejects-malformed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'POST' finalize-url `'nope'))
  ;<  ~  bind:m  (ex-cards caz (ex-http 'eyre-1' 400 'text/plain' 'invalid json'))
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-2' (http-request & %'POST' finalize-url `'{"requestId": "0v1234.5678"}'))
  ;<  ~  bind:m
    (ex-cards caz (ex-http 'eyre-2' 400 'text/plain' 'malformed response'))
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-3' (http-request & %'GET' finalize-url ~))
  (ex-cards caz (ex-http 'eyre-3' 405 'text/plain' 'method not allowed'))
::
::  a late finalize, long after the owner's wake, still answers
::
++  test-automation-finalize-late-still-responds
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  ~  bind:m  (advance-clock ~m10)
  ;<  caz=(list card)  bind:m  (do-finalize created)
  (ex-cards caz ~[(ex-bot-response ~bus created)])
::
::  a command the harness never answers is closed out at the sweep
::
++  test-automation-command-swept-answers-harness-offline
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  ~  bind:m  (advance-clock ~h2)
  ;<  caz=(list card)  bind:m  do-cleanup-wake
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-bot-response ~bus [%error %harness-offline ~])
        (ex-cleanup-timer (add ~2024.1.1 ~h2))
    ==
  ;<  pen=pending:v1:au  bind:m  got-pending
  (ex-equal !>(pen) !>(*pending:v1:au))
::
++  test-automation-finalize-unknown-id-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m  (do-finalize created)
  (ex-cards caz ~)
::
++  test-automation-finalize-rejects-foreign-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  %-  ex-fail
  %-  (do-as ~bus)
  (do-finalize created)
::
::  a harness (re)subscribing receives every outstanding command; a
::  foreign ship cannot subscribe
::
++  test-automation-harness-watch-replays-pending
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  *  bind:m  (do-leave harness-path)
  ;<  caz=(list card)  bind:m  (do-watch harness-path)
  (ex-cards caz ~[(ex-dispatch ~ edit-create)])
::
++  test-automation-harness-watch-rejects-foreign
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  %-  ex-fail
  %-  (do-as ~bus)
  (do-watch harness-path)
::
::  the bot's per-request path admits only the owner, on its own path
::
++  test-automation-request-watch-admits-owner-requester-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m
    %-  (do-as ~bus)
    (do-watch (req-path ~bus))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m
    %-  ex-fail
    %-  (do-as ~zod)
    (do-watch (req-path ~zod))
  %-  ex-fail
  %-  (do-as ~bus)
  (do-watch (req-path ~zod))
::
::  the edit loop never touches the task map
::
++  test-automation-edit-loop-leaves-tasks-untouched
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a]])
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  *  bind:m  (do-finalize created)
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>((local-automation-tasks st)) !>((task-map-of ~[['task-a' task-a]])))
::
::  a self-owned bot: the owner still pokes the bot (itself); gall would
::  loop the watch and poke back, which the test delivers by hand
::
++  test-automation-self-owned-edit-round-trip
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  caz=(list card)  bind:m  (do-edit ~dev edit-create)
  ;<  ~  bind:m  (ex-cards caz (ex-relay ~dev edit-create ~2024.1.1))
  ;<  caz=(list card)  bind:m  (do-watch (req-path ~dev))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m  (do-command edit-create)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-dispatch ~[harness-path] edit-create)])
  ;<  caz=(list card)  bind:m  (do-finalize created)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-bot-response ~dev created)])
  ;<  caz=(list card)  bind:m  (do-req-watch-sign ~dev (response-fact created))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-local-response created) (ex-req-leave ~dev)])
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(result.req) !>(`created))
  ;<  pen=pending:v1:au  bind:m  got-pending
  (ex-equal !>(pen) !>(*pending:v1:au))
::
::  a test run rides the same loop: the harness answers %started with the
::  lens run that records it, and the task map is never touched
::
++  test-automation-self-owned-test-round-trip
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  test=edit:v1:au  [%test 'job-1']
  =/  started=response-body:v1:au  [%started 'job-1' 'lens-1']
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  caz=(list card)  bind:m  (do-edit ~dev test)
  ;<  ~  bind:m  (ex-cards caz (ex-relay ~dev test ~2024.1.1))
  ;<  *  bind:m  (do-watch (req-path ~dev))
  ;<  caz=(list card)  bind:m  (do-command test)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-dispatch ~[harness-path] test)])
  ;<  caz=(list card)  bind:m  (do-finalize started)
  ;<  ~  bind:m  (ex-cards caz ~[(ex-bot-response ~dev started)])
  ;<  caz=(list card)  bind:m  (do-req-watch-sign ~dev (response-fact started))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-local-response started) (ex-req-leave ~dev)])
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(result.req) !>(`started))
  ;<  st=state-9  bind:m  got-state
  (ex-equal !>(tasks.automation.st) !>(*(map ship tasks:v1:au)))
::
::  ----------------------------------------------------------
::  HTTP surface
::  ----------------------------------------------------------
::
::  eyre subscribes to /http-response/<id> before poking the request
::
++  test-automation-http-response-watch-accepted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (do-watch /http-response/eyre-1)
  (ex-cards caz ~)
::
::  a remote ship cannot forge an eyre request or attach to a response path
::
++  test-automation-http-rejects-remote-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m
    %-  ex-fail
    %-  (do-as ~zod)
    (do-http 'eyre-1' (http-request & %'POST' edit-url `(edit-post-body &)))
  ;<  ~  bind:m
    %-  ex-fail
    %-  (do-as ~zod)
    (do-watch /http-response/eyre-1)
  ;<  reqs=requests:v1:au  bind:m  got-requests
  (ex-equal !>(reqs) !>(*requests:v1:au))
::
::  the owner only edits bots it trusts (or itself)
::
++  test-automation-edit-rejects-untrusted-bot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'POST' edit-url `(edit-post-body &)))
  ;<  ~  bind:m  (ex-cards caz (ex-http 'eyre-1' 403 'text/plain' 'bot is not trusted'))
  ;<  ~  bind:m  (ex-fail (do-edit moon edit-create))
  ;<  reqs=requests:v1:au  bind:m  got-requests
  (ex-equal !>(reqs) !>(*requests:v1:au))
::
::  eyre forwards a guest session's request as the guest's made-up ship,
::  unauthenticated, and the poke's source check refuses it (eyre then
::  answers 500). an expired session never reaches us: eyre answers 401
::
++  test-automation-http-guest-session-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  %-  ex-fail
  %-  (do-as ~sampel-palnet)
  (do-http 'eyre-1' (http-request | %'POST' edit-url `(edit-post-body &)))
::
::  a POST registers the request with its eyre id and relays it; the
::  held request completes when the response lands
::
++  test-automation-http-post-holds-then-completes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'POST' edit-url `(edit-post-body &)))
  ;<  ~  bind:m  (ex-cards caz (ex-relay moon edit-create ~2024.1.1))
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(http-id.req) !>(`'eyre-1'))
  ;<  caz=(list card)  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  ~  bind:m
    %+  ex-cards  caz
    ;:  weld
      `(list $-(card tang))`~[(ex-local-response created)]
      (ex-http-response 'eyre-1' created)
      `(list $-(card tang))`~[(ex-req-leave moon)]
    ==
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(http-id.req) !>(*(unit @ta)))
::
::  the wake completes the held request with pending; the late response
::  is stored but does not complete it a second time
::
++  test-automation-http-post-pending-completes-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m
    (do-http 'eyre-1' (http-request & %'POST' edit-url `(edit-post-body &)))
  ;<  caz=(list card)  bind:m  (do-req-wake moon)
  ;<  ~  bind:m
    %+  ex-cards  caz
    %+  weld  `(list $-(card tang))`~[(ex-local-response [%pending %sending])]
    (ex-http-response 'eyre-1' [%pending %sending])
  ;<  caz=(list card)  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-local-response created) (ex-req-leave moon)])
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(result.req) !>(`created))
::
::  a retried request id is answered from the stored record: pending while
::  the first POST is held, the result once it lands, and never re-relayed
::
++  test-automation-http-retried-request-id-answers-without-redispatch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'POST' edit-url `(edit-post-body &)))
  ;<  ~  bind:m  (ex-cards caz (ex-relay moon edit-create ~2024.1.1))
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-2' (http-request & %'POST' edit-url `(edit-post-body &)))
  ;<  ~  bind:m  (ex-cards caz (ex-http-response 'eyre-2' [%pending %sending]))
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(http-id.req) !>(`'eyre-1'))
  ;<  *  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-3' (http-request & %'POST' edit-url `(edit-post-body &)))
  (ex-cards caz (ex-http-response 'eyre-3' created))
::
++  test-automation-http-post-mints-request-id
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m
    (do-http 'eyre-1' (http-request & %'POST' edit-url `(edit-post-body |)))
  ;<  reqs=requests:v1:au  bind:m  got-requests
  ;<  ~  bind:m  (ex-equal !>(~(wyt by reqs)) !>(1))
  =/  req=incoming-request:v1:au  q:(head ~(tap by reqs))
  ;<  ~  bind:m  (ex-equal !>(bot.req) !>(moon))
  (ex-equal !>(http-id.req) !>(`'eyre-1'))
::
++  test-automation-http-post-malformed-is-400
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'POST' edit-url `'nope'))
  ;<  ~  bind:m  (ex-cards caz (ex-http 'eyre-1' 400 'text/plain' 'invalid json'))
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-2' (http-request & %'POST' edit-url `'{"bot": "~zod"}'))
  ;<  ~  bind:m
    (ex-cards caz (ex-http 'eyre-2' 400 'text/plain' 'missing `action` field'))
  ;<  caz=(list card)  bind:m
    %+  do-http  'eyre-3'
    (http-request & %'POST' edit-url `'{"bot": "~zod", "action": {"explode": {}}}')
  ;<  ~  bind:m  (ex-cards caz (ex-http 'eyre-3' 400 'text/plain' 'malformed action'))
  ;<  reqs=requests:v1:au  bind:m  got-requests
  (ex-equal !>(reqs) !>(*requests:v1:au))
::
::  a cross-site form can send only text/plain, urlencoded or multipart, so
::  an edit must declare JSON. a refused edit records no request and relays
::  nothing; a charset parameter is still JSON
::
++  test-automation-http-edit-requires-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  =/  forged
    (http-request-typed & %'POST' edit-url `(edit-post-body &) `'text/plain')
  ;<  caz=(list card)  bind:m  (do-http 'eyre-1' forged)
  ;<  ~  bind:m
    %+  ex-cards  caz
    (ex-http 'eyre-1' 415 'text/plain' 'content-type must be application/json')
  ;<  caz=(list card)  bind:m
    %+  do-http  'eyre-2'
    (http-request-typed & %'POST' edit-url `(edit-post-body &) ~)
  ;<  ~  bind:m
    %+  ex-cards  caz
    (ex-http 'eyre-2' 415 'text/plain' 'content-type must be application/json')
  ;<  reqs=requests:v1:au  bind:m  got-requests
  ;<  ~  bind:m  (ex-equal !>(reqs) !>(*requests:v1:au))
  =/  charset
    %:  http-request-typed  &  %'POST'  edit-url  `(edit-post-body &)
        `'application/json; charset=utf-8'
    ==
  ;<  caz=(list card)  bind:m  (do-http 'eyre-3' charset)
  (ex-cards caz (ex-relay moon edit-create ~2024.1.1))
::
::  the same holds for the harness's finalize: a refused one answers no
::  requester and leaves the command pending
::
++  test-automation-http-finalize-requires-json
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  =/  forged
    %:  http-request-typed  &  %'POST'  finalize-url
        `(finalize-post-body created)  `'text/plain'
    ==
  ;<  caz=(list card)  bind:m  (do-http 'eyre-1' forged)
  ;<  ~  bind:m
    %+  ex-cards  caz
    (ex-http 'eyre-1' 415 'text/plain' 'content-type must be application/json')
  ;<  pen=pending:v1:au  bind:m  got-pending
  ;<  ~  bind:m  (ex-equal !>((~(has by pen) rid)) !>(&))
  =/  charset
    %:  http-request-typed  &  %'POST'  finalize-url
        `(finalize-post-body created)  `'application/json; charset=utf-8'
    ==
  ;<  caz=(list card)  bind:m  (do-http 'eyre-2' charset)
  %+  ex-cards  caz
  [(ex-bot-response ~bus created) (ex-http-finalized 'eyre-2' &)]
::
++  test-automation-http-wrong-method-is-405
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'GET' edit-url ~))
  (ex-cards caz (ex-http 'eyre-1' 405 'text/plain' 'method not allowed'))
::
::  GET by id returns the record and marks it fetched; unknown is 404
::
++  test-automation-http-get-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'GET' request-url ~))
  ;<  ~  bind:m
    (ex-cards caz (ex-http 'eyre-1' 404 'text/plain' 'request not found'))
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-2' (http-request & %'GET' request-url ~))
  ;<  ~  bind:m  (ex-cards caz (ex-http-response 'eyre-2' [%pending %sending]))
  ::  a pending read does not count as fetched
  ;<  req=incoming-request:v1:au  bind:m  got-request
  ;<  ~  bind:m  (ex-equal !>(fetched.req) !>(|))
  ;<  *  bind:m  (do-req-watch-sign moon (response-fact created))
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-3' (http-request & %'GET' request-url ~))
  ;<  ~  bind:m  (ex-cards caz (ex-http-response 'eyre-3' created))
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(fetched.req) !>(&))
::
++  test-automation-http-get-tasks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  task-a=task:v1:au  (automation-task 'Task A')
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (project-automation ~[['task-a' task-a]])
  ;<  st=state-9  bind:m  got-state
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'GET' tasks-url ~))
  %+  ex-cards  caz
  %-  ex-http
  :^  'eyre-1'  200  'application/json'
  (en:json:html (ship-tasks:enjs:aj tasks.automation.st))
::
++  test-automation-http-unknown-route-is-404
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'GET' '/steward/~/v1/nope' ~))
  (ex-cards caz (ex-http 'eyre-1' 404 'text/plain' 'not found'))
::
::  a retried request id on the action path is not relayed a second time:
::  a duplicate watch crashes the poke and a duplicate command applies the
::  edit twice. the first request's record stands
::
++  test-automation-edit-duplicate-id-is-not-relayed-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  (do-edit moon edit-create)
  ;<  ~  bind:m  (ex-cards caz (ex-relay moon edit-create ~2024.1.1))
  ;<  caz=(list card)  bind:m  (do-edit moon edit-create)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m  (ex-equal !>((got-logs caz)) !>(~[[%info 'Edit Duplicate']]))
  ;<  reqs=requests:v1:au  bind:m  got-requests
  ;<  ~  bind:m  (ex-equal !>(~(wyt by reqs)) !>(1))
  ;<  req=incoming-request:v1:au  bind:m  got-request
  (ex-equal !>(poke-status.req) !>(%sending))
::
::  LOG REPORTING
::  ==========================================================
::
::  a nacked command poke is a fault: it reports as a %fail, which is what
::  the crash dashboards count
::
++  test-logs-edit-nack-reports-a-fail
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  why=tang  ~[leaf+"crash"]
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  (do-edit moon edit-create)
  ;<  caz=(list card)  bind:m  (do-req-poke-sign moon %poke-ack `why)
  (ex-equal !>((got-logs caz)) !>(~[[%error 'Edit Failed']]))
::
::  a nacked prompts mirror watch is expected during a rollout, so it is
::  reported at %info, but as a %fail: the nack's trace says why, and
::  severity is the volume, not the choice of %fail over %tell
::
++  test-logs-mirror-nack-is-a-fail-at-info
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  why=tang  ~[leaf+"bad-watch-path"]
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    (do-agent moon-files-wire [moon %steward] [%watch-ack `why])
  =/  events=(list log-event:v1:lg)
    %+  murn  caz
    |=  =card
    ^-  (unit log-event:v1:lg)
    ?.  ?=([%pass [%logs ~] %agent [@ %logs] %poke %log-action-1 *] card)
      ~
    =+  !<(=a-log:v1:lg q.cage.task.q.card)
    ?.  ?=(%log -.a-log)  ~
    `event.a-log
  %+  ex-equal  !>(events)
  !>(`(list log-event:v1:lg)`~[[%fail %info ~['prompts mirror watch nacked'] why]])
::
::  a bot with no harness subscribed is an expected outcome, not a fault:
::  refusing the edit must not report as a crash on either ship
::
++  test-logs-harness-offline-is-not-a-fail
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  caz=(list card)  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  (ex-equal !>((got-logs caz)) !>(~[[%info 'Command Refused']]))
::
::  a command the harness never answered is swept an hour later; that is a
::  lost edit, so it reports at %warn on the bot
::
++  test-logs-command-sweep-warns
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~bus)
  ;<  *  bind:m  (do-watch harness-path)
  ;<  *  bind:m
    %-  (do-as ~bus)
    (do-command edit-create)
  ;<  ~  bind:m  (advance-clock ~h2)
  ;<  caz=(list card)  bind:m  do-cleanup-wake
  (ex-equal !>((got-logs caz)) !>(~[[%warn 'Command Expired']]))
::
::  every HTTP refusal reports once, with its status as a property
::
++  test-logs-http-error-reports
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-http 'eyre-1' (http-request & %'GET' '/steward/~/v1/nope' ~))
  ::  the catch-all 404 is reachable by any scanner, so it is reported at
  ::  %dbug rather than as a fleet-wide %info event
  ::
  (ex-equal !>((got-logs caz)) !>(~[[%dbug 'HTTP Error']]))
::
::  OWNER-INITIATED RESTART NOTICES + LIVENESS PUBLICATION
::  ==========================================================
::
::  a %gateway-stop with an owner-initiated reason ('model-change') sends the
::  specific 🔧 notice even though the owner never messaged, and latches
::  notify-on-start. card order: %rest, DM, liveness poke, status fact.
::
++  test-gw-model-change-stop-notifies-without-activity
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'model-change']))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
        (dm-poke model-text ~2024.1.1)
        (liveness-poke |)
        (ex-fact-paths ~[/v1/gateway])
    ==
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(notify-on-start.gateway.st) !>(&))
  (ex-equal !>(pending-restart.gateway.st) !>(&))
::
::  a generic stop with no recent owner activity stays silent (today's
::  behaviour): no DM, but the offline liveness claim still goes out
::
++  test-gw-generic-stop-silent-without-activity
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
        (liveness-poke |)
        (ex-fact-paths ~[/v1/gateway])
    ==
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  (ex-equal !>(notify-on-start.gateway.st) !>(|))
::
::  the start after an owner-initiated stop sends ✅ without owner activity
::  and clears the latch. the stale lease's %rest precedes the new %wait.
::
++  test-gw-start-after-model-change-notifies-without-activity
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'model-change']))
  ;<  ~  bind:m  (wait ~s13)
  =/  t2  (add ~2024.1.1 ~s13)
  =/  lease-time-2  (add t2 ~m2)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-2' lease-time-2]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
        (ex-arvo /gateway/lease-check %b %wait lease-time-2)
        (dm-poke online-text t2)
        (liveness-poke &)
        (ex-fact-paths ~[/v1/gateway])
    ==
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(notify-on-start.gateway.st) !>(|))
  (ex-equal !>(pending-restart.gateway.st) !>(|))
::
::  a latch older than the 15-minute window no longer forces ✅; the start
::  falls back to the (absent) activity gate and still clears the latch
::
++  test-gw-latch-expires
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'model-change']))
  ;<  ~  bind:m  (wait ~m16)
  =/  lease-time-2  (add ~2024.1.1 ~m18)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-2' lease-time-2]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
        (ex-arvo /gateway/lease-check %b %wait lease-time-2)
        (liveness-poke &)
        (ex-fact-paths ~[/v1/gateway])
    ==
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  (ex-equal !>(notify-on-start.gateway.st) !>(|))
::
::  regression guard for today's generic notices: a recently active owner
::  gets 🔧 on a generic stop and ✅ on the following start
::
++  test-gw-generic-restart-notifies-after-activity
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ::  owner DM while the gateway is up: activity only, no auto-reply
  ;<  *  bind:m  (do-agent (make-dm-fact ~bus ~2024.1.1))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
        (dm-poke restart-text ~2024.1.1)
        (liveness-poke |)
        (ex-fact-paths ~[/v1/gateway])
    ==
  =/  lease-time-2  (add ~2024.1.1 ~m4)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-2' lease-time-2]))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (ex-arvo /gateway/lease-check %b %wait lease-time-2)
      (dm-poke online-text ~2024.1.1)
      (liveness-poke &)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  lease expiry publishes offline; a heartbeat that revives the lease
::  publishes online again
::
++  test-gw-lease-expiry-advertises-offline
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~s90)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  ~  bind:m  (wait ~s91)
  ;<  caz=(list card)  bind:m  (do-arvo /gateway/lease-check [%behn %wake ~])
  %+  ex-cards  caz
  :~  (liveness-poke |)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
++  test-gw-heartbeat-restore-advertises-online
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~s90)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  ~  bind:m  (wait ~s91)
  ;<  *  bind:m  (do-arvo /gateway/lease-check [%behn %wake ~])
  =/  new-lease  (add ~2024.1.1 ~m5)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-heartbeat 'boot-1' new-lease]))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (ex-arvo /gateway/lease-check %b %wait new-lease)
      (liveness-poke &)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  a heartbeat while already up is not a transition: no liveness poke
::
++  test-gw-heartbeat-while-up-no-liveness-poke
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~s90)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  =/  new-lease  (add ~2024.1.1 ~m5)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-heartbeat 'boot-1' new-lease]))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (ex-arvo /gateway/lease-check %b %wait new-lease)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  an upgrade from before journey observation preserves the liveness seed
::  while installing both missing subscriptions
::
++  test-on-load-migration-adds-journey-watches
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(wex ~)))
  =/  g=gateway-0  *gateway-0
  =.  status.g  %up
  =/  old=state-0  [%0 `~bus (sy ~[moon]) *state:v1:l g]
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  %+  ex-cards  caz
  :~  (liveness-poke &)
      (ex-task /activity [~dev %activity] %watch /v5)
      (ex-task /journey/chat [~dev %chat] %watch /v4)
      (ex-task /journey/channels [~dev %channels] %watch /v4)
      ex-eyre-connect
      (ex-cleanup-timer ~2024.1.1)
      ex-moon-automation-watch
      (ex-prompts-cleanup-timer ~2024.1.1)
      ex-moon-prompts-watch
  ==
::
::  current-state upgrades install missing watches once, without a migration
::  liveness seed or duplicate subscriptions on the next load
::
++  test-on-load-state-1-adds-journey-watches-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(wex ~)))
  ;<  caz=(list card)  bind:m  (do-load agent ~)
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-task /activity [~dev %activity] %watch /v5)
        (ex-task /journey/chat [~dev %chat] %watch /v4)
        (ex-task /journey/channels [~dev %channels] %watch /v4)
        ex-eyre-connect
    ==
  ;<  caz=(list card)  bind:m  (do-load agent ~)
  (ex-cards caz ~[ex-eyre-connect])
::
::  on-load migrates a %0 state: every gateway field survives and the new
::  notify-on-start flag starts cleared
::
++  test-on-load-migrates-state-0
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  g=gateway-0  *gateway-0
  =.  last-owner-msg.g  ~2024.1.1
  =.  pending-restart.g  &
  =.  reply-cooldown.g  ~m3
  =.  active-window.g  ~m5
  =.  status.g  %up
  =/  old=state-0  [%0 `~bus (sy ~[moon]) *state:v1:l g]
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  ::  an already-up gateway seeds the liveness claim it predates
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (liveness-poke &)
        ex-eyre-connect
        (ex-cleanup-timer ~2024.1.1)
        ex-moon-automation-watch
        (ex-prompts-cleanup-timer ~2024.1.1)
        ex-moon-prompts-watch
    ==
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  ;<  ~  bind:m  (ex-equal !>(owner.st) !>(`(unit ship)``~bus))
  ;<  ~  bind:m  (ex-equal !>((~(has in bots.st) moon)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(notify-on-start.gateway.st) !>(|))
  ;<  ~  bind:m  (ex-equal !>(last-interaction.gateway.st) !>(*@da))
  ;<  ~  bind:m  (ex-equal !>(last-owner-msg.gateway.st) !>(~2024.1.1))
  ;<  ~  bind:m  (ex-equal !>(pending-restart.gateway.st) !>(&))
  ;<  ~  bind:m  (ex-equal !>(reply-cooldown.gateway.st) !>(~m3))
  (ex-equal !>(active-window.gateway.st) !>(~m5))
::
::  a migrated bot whose gateway is down seeds offline
::
++  test-on-load-migration-seeds-offline-when-down
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  g=gateway-0  *gateway-0
  =.  status.g  %down
  =/  old=state-0  [%0 `~bus (sy ~[moon]) *state:v1:l g]
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  %+  ex-cards  caz
  :~  (liveness-poke |)
      ex-eyre-connect
      (ex-cleanup-timer ~2024.1.1)
      ex-moon-automation-watch
      (ex-prompts-cleanup-timer ~2024.1.1)
      ex-moon-prompts-watch
  ==
::
::  no seed without an owner (%steward runs on every ship) ...
::
++  test-on-load-migration-seeds-nothing-without-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  g=gateway-0  *gateway-0
  =.  status.g  %up
  =/  old=state-0  [%0 ~ (sy ~[moon]) *state:v1:l g]
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  %+  ex-cards  caz
  :~  ex-eyre-connect
      (ex-cleanup-timer ~2024.1.1)
      ex-moon-automation-watch
      (ex-prompts-cleanup-timer ~2024.1.1)
      ex-moon-prompts-watch
  ==
::
::  ... or for a gateway that never registered
::
++  test-on-load-migration-seeds-nothing-when-unknown
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  old=state-0  [%0 `~bus (sy ~[moon]) *state:v1:l *gateway-0]
  ;<  caz=(list card)  bind:m  (do-load agent `!>(old))
  %+  ex-cards  caz
  :~  ex-eyre-connect
      (ex-cleanup-timer ~2024.1.1)
      ex-moon-automation-watch
      (ex-prompts-cleanup-timer ~2024.1.1)
      ex-moon-prompts-watch
  ==
::
::  ==========================================================
::  ACTIVITY WINDOW: ANYONE ENGAGING THE BOT COUNTS
::  ==========================================================
::
::  a group @-mention of the bot by a non-owner puts it in the notice window:
::  the next generic stop sends 🔧 although the owner never DM'd
::
++  test-gw-group-mention-widens-notice-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  caz=(list card)  bind:m  (do-agent (make-post-fact ~zod ~2024.1.1 &))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (dm-poke restart-text ~2024.1.1)
      (liveness-poke |)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  a group post that merely passes through a channel the bot watches does
::  not count: no notice on the following generic stop
::
++  test-gw-group-post-without-mention-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m  (do-agent (make-post-fact ~zod ~2024.1.1 |))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
        (liveness-poke |)
        (ex-fact-paths ~[/v1/gateway])
    ==
  ;<  res=cage  bind:m  (got-peek /x/dbug/state)
  =/  st  !<(state-9 !<(vase q.res))
  (ex-equal !>(last-interaction.gateway.st) !>(*@da))
::
::  a reply in one of the bot's own threads counts even without a mention
::
++  test-gw-reply-in-bot-thread-widens-notice-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m  (do-agent (make-reply-fact ~zod ~dev ~2024.1.1 |))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (dm-poke restart-text ~2024.1.1)
      (liveness-poke |)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  a reply in someone else's thread, with no mention, does not count
::
++  test-gw-reply-in-other-thread-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m  (do-agent (make-reply-fact ~zod ~bus ~2024.1.1 |))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (liveness-poke |)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  an @-mention in a reply counts even when the thread isn't the bot's
::
++  test-gw-reply-mention-elsewhere-widens-notice-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m  (do-agent (make-reply-fact ~zod ~bus ~2024.1.1 &))
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (dm-poke restart-text ~2024.1.1)
      (liveness-poke |)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  a DM thread reply from a non-owner counts like a DM post
::
++  test-gw-non-owner-dm-reply-widens-notice-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-reply-fact ~zod ~2024.1.1))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (dm-poke restart-text ~2024.1.1)
      (liveness-poke |)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  a DM from a non-owner counts too (while up it triggers no auto-reply
::  and no owner-activity fact, only the interaction timestamp)
::
++  test-gw-non-owner-dm-widens-notice-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m2)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  caz=(list card)  bind:m  (do-agent (make-dm-fact ~zod ~2024.1.1))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (dm-poke restart-text ~2024.1.1)
      (liveness-poke |)
      (ex-fact-paths ~[/v1/gateway])
  ==
::
::  an interaction older than the window no longer counts
::
++  test-gw-stale-interaction-outside-window
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-gateway
  =/  lease-time  (add ~2024.1.1 ~m10)
  ;<  *  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-start 'boot-1' lease-time]))
  ;<  *  bind:m  (do-agent (make-post-fact ~zod ~2024.1.1 &))
  ;<  ~  bind:m  (wait ~m6)
  ;<  caz=(list card)  bind:m
    (do-poke %steward-gateway-action-1 !>(`action:v1:g`[%gateway-stop 'boot-1' 'gateway stopping']))
  %+  ex-cards  caz
  :~  (ex-arvo /gateway/lease-check %b %rest lease-time)
      (liveness-poke |)
      (ex-fact-paths ~[/v1/gateway])
  ==
--
