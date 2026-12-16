::  Every saved Tlon hand value survives each accepted upgrade path, or
::  changes by a named transformation.
/-  t=harness-tlon, h=harness, cr=harness-cron
/+  *test, migrate=harness-tlon-migrate, p=harness-tlon-policy
/=  up  /tests/harness-upgrade
|%
::  Historical shapes, each a projection of the populated hand state.
::
++  project-1
  ^-  state-1:migrate
  =/  p  populated-2:up
  [%1 +>.p]
::  The first shape kept one mention flag in place of a response mode.
++  project-0
  ^-  state-0:migrate
  =/  p  populated-2:up
  :*  %0
      owner-initialized.p  sibling-moon-owners.p  sibling-owner-after.p  activity-through.p
      catching-up.p  identities.p  routes.p  cuts.p  channel-after.p  uploads.p  last-sent.p
      tool-receipts.p  computing.p
      [enabled.policy.p owner.policy.p trusted.policy.p =(%mentions response.policy.p)]
      epoch.p  after.p  lanes.p  jobs.p  deliveries.p  notices.p  next-notice.p
      listeners.p  watching.p  wake.p  error.p
  ==
::  The same shape when the hand answered only mentions.
++  project-0-mentions
  ^-  state-0:migrate
  =/  p  project-0
  p(mentions.policy &)
::
::  Expected values, one per path: the input with the path's transformations.
::
++  expected-13
  ^-  state-14:t
  without-proofs:up
::  The group invite list starts empty; the ship-wide lists are kept.
++  expected-12
  ^-  state-14:t
  (before-13:up expected-13)
::  Saved schedules before %12 have no separate failure destination and saved
::  deliveries have no pinned send target.
++  expected-11
  ^-  state-14:t
  =/  e  expected-12
  =/  clear-names
    |=(n=task-names:t n(failure ~))
  =/  clear-edit
    |=  ed=task-edit:t
    ed(names (bind names.ed |=([id=@uv n=task-names:t] [id (clear-names n)])))
  =/  clear-delivery  |=(d=delivery:t d(target ~))
  %=  e
    names.automation  (~(run by names.automation.e) clear-names)
    edits.automation  (~(run by edits.automation.e) clear-edit)
    deliveries  (~(run by deliveries.e) clear-delivery)
  ==
::  Each snapshot row posts its runs' replies; names, edits in flight and
::  the projection flag are kept.
++  expected-10
  ^-  state-14:t
  expected-11
::  The switch is on, and owner-listen is off in the %off channel.
++  expected-9
  ^-  state-14:t
  =/  e  (before-10:up expected-10)
  e(owner-listen.policy &)
::  Held conversation cursors start empty.
++  expected-8
  ^-  state-14:t
  =/  e  expected-9
  e(deferred ~)
::  Each request is for its place, and none waits on %groups.
++  expected-7
  ^-  state-14:t
  =/  e  expected-8
  e(approvals approvals-from-7:up)
::  Approval requests start empty.
++  expected-6
  ^-  state-14:t
  =/  e  expected-7
  e(approvals *approvals:t)
::  Per-place grants and their cutoffs start empty; the ship-wide lists and
::  channel rules are kept.
++  expected-5
  ^-  state-14:t
  =/  e  expected-6
  e(place-cuts ~, dm-grants.policy ~, channel-grants.policy ~)
::  Steward names, edits and the schedule snapshot start empty.
++  expected-4
  ^-  state-14:t
  =/  e  expected-5
  e(automation *automation:t)
::  No browser handoff is pending.
++  expected-3
  ^-  state-14:t
  =/  e  expected-4
  e(browser-entries ~)
::  The channel's per-speaker conversation is dropped; the DM is kept.
++  expected-2
  ^-  state-14:t
  expected-3
::  Lens sync starts unconfigured.
++  expected-1
  ^-  state-14:t
  =/  e  expected-2
  e(lens *lens-sync:t)
::  Channel cuts and the allowed and channel policies start empty. The
::  fixture's %all response survives conversion through mentions=|.
++  expected-0
  ^-  state-14:t
  =/  e  expected-1
  e(channel-cuts ~, allowed.policy ~, channels.policy ~, heard.policy ~)
++  expected-0-mentions
  ^-  state-14:t
  =/  e  expected-0
  e(response.policy %mentions)
::
++  test-tlon-state-0-upgrade-keeps-every-field
  (expect-reload !>(project-0) expected-0)
++  test-tlon-state-0-mentions-upgrade-keeps-every-field
  (expect-reload !>(project-0-mentions) expected-0-mentions)
++  test-tlon-state-1-upgrade-keeps-every-field
  (expect-reload !>(project-1) expected-1)
++  test-tlon-state-2-upgrade-keeps-every-field
  (expect-reload !>(populated-2:up) expected-2)
++  test-tlon-state-3-upgrade-keeps-every-field-with-no-automation-or-handoff
  (expect-reload !>(populated-3:up) expected-3)
++  test-tlon-state-4-upgrade-keeps-every-field-with-no-automation
  (expect-reload !>(populated-4:up) expected-4)
++  test-tlon-state-5-upgrade-keeps-every-field-with-no-place-grants
  (expect-reload !>(populated-5:up) expected-5)
++  test-tlon-state-6-upgrade-keeps-every-field-and-opens-no-requests
  (expect-reload !>(populated-6:up) expected-6)
++  test-tlon-state-7-upgrade-keeps-every-request-as-a-place-request
  (expect-reload !>(populated-7:up) expected-7)
++  test-tlon-state-8-upgrade-keeps-every-field-with-no-held-conversations
  (expect-reload !>(populated-8:up) expected-8)
++  test-tlon-state-9-upgrade-keeps-every-field-and-turns-owner-listen-off-in-ruled-channels
  (expect-reload !>(populated-9:up) expected-9)
++  test-tlon-state-10-upgrade-posts-every-snapshot-row-and-keeps-every-field
  =/  loaded  (load:migrate !>(populated-10:up))
  ;:  weld
      (expect-reload !>(populated-10:up) expected-10)
      (expect-eq !>(%14) !>(-.loaded))
      %+  expect-eq  !>(`(list ?(%announce %none))`~[%announce %announce])
      !>((turn ~(val by schedules.automation.loaded) |=(job=schedule:cr delivery.job)))
      %+  expect-eq  !>(`(unit @ud)`~)
      !>(remaining:(~(got by schedules.automation.loaded) 0v7e))
      (expect-eq !>(projected.automation:populated-10:up) !>(projected.automation.loaded))
  ==
++  test-tlon-state-11-upgrade-keeps-every-field
  (expect-reload !>(populated-11:up) expected-11)
++  test-tlon-state-12-upgrade-keeps-every-field-and-starts-an-empty-group-invite-list
  =/  loaded  (load:migrate !>(populated-12:up))
  ;:  weld
      (expect-reload !>(populated-12:up) expected-12)
      (expect-eq !>(%14) !>(-.loaded))
      (expect-eq !>(`(set @p)`~) !>(invite-allowed.policy.loaded))
      %+  expect-eq  !>([allowed trusted dm-grants heard]:policy:populated-12:up)
      !>([allowed trusted dm-grants heard]:policy.loaded)
  ==
++  test-tlon-state-13-upgrade-starts-without-receipts
  (expect-reload !>(populated-13:up) expected-13)
++  test-tlon-state-14-reload-keeps-every-field
  (expect-reload !>(populated-14:up) populated-14:up)
::  run_js is gone: a saved %code grant is dropped from trusted ships and
::  lanes, on %8 and %12 upgrade alike, so the next policy save passes
::  its tool check.
++  test-tlon-reload-drops-saved-code-grants-and-policy-saves-pass
  =/  code  |=(tools=(list tool-grant:h) (snoc tools %code))
  =/  saved-8  populated-8:up
  =.  trusted.policy.saved-8  (~(run by trusted.policy.saved-8) code)
  =.  lanes.saved-8  (~(run by lanes.saved-8) |=(=lane:t lane(tools (code tools.lane))))
  =/  loaded-8  (load:migrate !>(saved-8))
  =/  saved-12  populated-12:up
  =.  trusted.policy.saved-12  (~(run by trusted.policy.saved-12) code)
  =.  lanes.saved-12  (~(run by lanes.saved-12) |=(=lane:t lane(tools (code tools.lane))))
  =/  loaded-12  (load:migrate !>(saved-12))
  ;:  weld
      (expect-reload !>(saved-8) expected-8)
      %+  expect-eq  !>(trusted.policy.loaded-8)
      !>(trusted:(json-policy:p policy.loaded-8 (policy-json:p policy.loaded-8)))
      (expect-reload !>(saved-12) expected-12)
      %+  expect-eq  !>(trusted.policy.loaded-12)
      !>(trusted:(json-policy:p policy.loaded-12 (policy-json:p policy.loaded-12)))
  ==
::  Only the upgrade to shared sessions drops conversations, so a saved %3..%14
::  state leaves every route running.
++  test-tlon-state-3-to-14-upgrades-drop-no-conversation
  ;:  weld
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-3:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-4:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-5:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-6:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-7:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-8:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-9:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-10:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-11:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-12:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-13:up))))
      (expect-eq !>(`(list [@t @t])`~) !>((dropped:migrate !>(populated-14:up))))
  ==
::
++  expect-reload
  |=  [saved=vase expected=state-14:t]
  ^-  tang
  =/  once  (load:migrate saved)
  %+  weld  (expect-same:up !>(expected) !>(once))
  (expect-same:up !>(once) !>((load:migrate !>(once))))
--
