/-  g=groups-ver, deputy=steward-deputy
/+  *test, owner-tool=harness-tlon-owner-tool, activity=harness-tlon-activity-tool
|%
::  ~zod is the bot, in ~nec's group taken, which has the roles crew and
::  leads, and ~lux's group test.
::
++  known
  ^-  groups:v9:g
  =/  taken  *group:v9:g
  =.  roles.taken  (~(gas by roles.taken) ~[[%crew *role:v9:g] [%leads *role:v9:g]])
  (my ~[[[~nec %taken] taken] [[~lux %test] *group:v9:g]])
++  volumes  volumes:~(. activity *bowl:gall)
::  +run: the lib on ~zod for the owner ~nec, as a noun; ~ when it crashes
::
++  run
  |=  fields=(list [@t json])
  ^-  (unit *)
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod, src ~zod, now ~2026.10.1)
  =/  attempt  |.((run:~(. owner-tool bowl) (pairs:enjs:format fields) ~nec))
  =/  checked
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  path  ;;(path raw)
    ?:  (lien path |=(part=@ta =(%groups part)))  ``known
    ~
  ?.  ?=(%0 -.checked)  ~
  `product.checked
++  built
  |=  [=command:v1:deputy done=@t]
  ^-  (unit *)
  ``(each [command:v1:deputy @t] @t)`&+[command done]
++  refused
  |=  error=@t
  ^-  (unit *)
  ``(each [command:v1:deputy @t] @t)`|+error
::
++  test-read-and-level-actions-become-owner-commands
  =/  soft  `(volumes %soft)
  ;:  weld
    %+  expect-eq
      !>((built [%read [%dm %ship ~bus]] 'that chat is marked read on your owner\'s account'))
    !>((run ~[['account' %s 'owner'] ['action' %s 'mark_read'] ['ship' %s '~bus']]))
  ::
    %+  expect-eq
      !>((built [%read [%base ~]] 'every chat on your owner\'s account is marked read'))
    !>((run ~[['account' %s 'owner'] ['action' %s 'mark_read'] ['scope' %s 'all']]))
  ::
    %+  expect-eq
      !>  %+  built  [%adjust [%group [~lux %test]] soft]
          'that group is muted on your owner\'s account, except mentions and replies'
    !>((run ~[['account' %s 'owner'] ['action' %s 'mute'] ['group' %s '~lux/test']]))
  ::
    %+  expect-eq
      !>  %+  built  [%adjust [%dm %ship ~bus] ~]
          'that chat follows its inherited level again on your owner\'s account'
    !>((run ~[['account' %s 'owner'] ['action' %s 'unmute'] ['ship' %s '~bus']]))
  ::
    %+  expect-eq
      !>  %+  built  [%adjust [%base ~] soft]
          'the app-wide level on your owner\'s account is now soft (only mentions and replies notify)'
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'set_notification_level']
        ['scope' %s 'base']  ['level' %s 'soft']
    ==
  ==
::
++  test-owner-groups-and-channels-become-owner-commands
  =/  members  (~(put ju *(jug @p @tas)) ~zod %admin)
  ;:  weld
    %+  expect-eq
      !>  %+  built  [%create-group [%trip ['Trip' '' '' ''] %secret [~ ~] members]]
          'the group is on your owner\'s ship, with you invited as an admin'
    !>((run ~[['account' %s 'owner'] ['action' %s 'create_group'] ['name' %s 'trip'] ['title' %s 'Trip']]))
  ::
    %+  expect-eq
      !>((built [%delete-group [~nec %taken]] 'your owner\'s group is deleted, as they confirmed on the card'))
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'delete_group']
        ['group' %s '~nec/taken']  ['confirm' %s '~nec/taken']
    ==
  ::
    %+  expect-eq
      !>  %+  built  [%create-channel [%heap %plans [~nec %taken] 'Plans' '' ~ ~ ~]]
          'your owner\'s ship is making the channel, which exists only once list_channels shows it in the group; say it was requested, not that it exists, until then'
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_channel']  ['group' %s '~nec/taken']
        ['name' %s 'plans']  ['title' %s 'Plans']  ['kind' %s 'heap']
    ==
  ==
::
++  test-account-owner-refuses-the-owner-argument
  %+  expect-eq
    !>((refused 'error: omit owner with account=owner; the group is made on your owner\'s ship, with you as an admin'))
  !>  %-  run
  :~  ['account' %s 'owner']  ['action' %s 'create_group']  ['name' %s 'trip']
      ['title' %s 'Trip']  ['owner' %s '~nec']
  ==
::
++  test-a-name-the-owner-already-uses-is-refused
  %+  expect-eq
    !>  %-  refused
        'error: your owner already has a group named taken; choose a name no group uses. An existing group is not a stand-in for a new one.'
  !>((run ~[['account' %s 'owner'] ['action' %s 'create_group'] ['name' %s 'taken'] ['title' %s 'Taken']]))
::
++  test-account-takes-only-owner-and-only-nine-actions
  ;:  weld
    %+  expect-eq
      !>((refused 'error: account takes only owner, for your owner\'s Tlon account; omit it to act as this ship'))
    !>((run ~[['account' %s 'me'] ['action' %s 'mark_read'] ['scope' %s 'all']]))
  ::
    %+  expect-eq
      !>((refused 'error: account=owner works only with mark_read, mute, unmute, set_notification_level, create_group, delete_group, create_channel, create_notebook and create_bucket'))
    !>((run ~[['account' %s 'owner'] ['action' %s 'send_dm'] ['ship' %s '~bus'] ['text' %s 'hi']]))
  ==
::
++  test-delete-group-needs-confirm-and-an-owner-hosted-group
  ;:  weld
    %+  expect-eq  !>(~)
    !>((run ~[['account' %s 'owner'] ['action' %s 'delete_group'] ['group' %s '~nec/taken']]))
  ::
    %+  expect-eq  !>(~)
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'delete_group']
        ['group' %s '~lux/test']  ['confirm' %s '~lux/test']
    ==
  ==
::
++  test-notes-and-foreign-groups-get-no-owner-channel
  ;:  weld
    %+  expect-eq
      !>((refused 'error: create_channel makes no notes channel on your owner\'s ship; use create_notebook with account=owner and the group'))
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_channel']  ['group' %s '~nec/taken']
        ['title' %s 'Book']  ['kind' %s 'notes']
    ==
  ::
    %+  expect-eq  !>(~)
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_channel']  ['group' %s '~lux/test']
        ['name' %s 'plans']  ['title' %s 'Plans']
    ==
  ==
::
++  test-owner-notebooks-and-buckets-become-owner-commands
  ;:  weld
    %+  expect-eq
      !>  %+  built  [%create-notebook 'Plans' [~nec %taken] ~]
          'the notebook is on your owner\'s ship; once this ship has it, list_channels on the group shows it as a notes channel, whose ID names the notebook'
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_notebook']
        ['group' %s '~nec/taken']  ['title' %s 'Plans']
    ==
  ::
    %+  expect-eq
      !>  %+  built  [%create-bucket %files 'Files' [~nec %taken] ~ ~]
          'the bucket is on your owner\'s ship; list_buckets shows it once this ship has it'
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_bucket']  ['group' %s '~nec/taken']
        ['name' %s 'files']  ['title' %s 'Files']
    ==
  ==
::
++  test-an-owner-notebook-or-bucket-needs-a-group-the-owner-hosts
  ;:  weld
    %+  expect-eq
      !>((refused 'error: invalid_arg(group) account=owner requires an owner-hosted group.'))
    !>((run ~[['account' %s 'owner'] ['action' %s 'create_notebook'] ['title' %s 'Plans']]))
  ::
    %+  expect-eq
      !>((refused 'error: invalid_arg(group) account=owner requires an owner-hosted group.'))
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_notebook']
        ['group' %s '~lux/test']  ['title' %s 'Plans']
    ==
  ::
    %+  expect-eq
      !>((refused 'error: invalid_arg(group) account=owner requires an owner-hosted group.'))
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_bucket']  ['group' %s '~lux/test']
        ['name' %s 'files']  ['title' %s 'Files']
    ==
  ==
::
++  test-an-owner-notebook-or-bucket-in-a-group-not-joined-yet-says-so
  =/  unjoined
    'error: this ship has not joined that group, so nothing was sent. One your owner\'s ship just made takes a moment to arrive: try again shortly, or check the ID with list_groups'
  ;:  weld
    %+  expect-eq  !>((refused unjoined))
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_notebook']
        ['group' %s '~nec/fresh']  ['title' %s 'Plans']
    ==
  ::
    %+  expect-eq  !>((refused unjoined))
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_bucket']  ['group' %s '~nec/fresh']
        ['name' %s 'files']  ['title' %s 'Files']
    ==
  ==
::
++  test-the-owners-own-name-is-not-a-dm-on-the-owners-ship
  =/  mirrored
    'error: with account=owner, ship is the other side of a DM as your owner sees it. Their DM with you is ship=~zod; pass that for this chat'
  ;:  weld
    %+  expect-eq  !>((refused mirrored))
    !>((run ~[['account' %s 'owner'] ['action' %s 'mute'] ['ship' %s '~nec']]))
  ::
    %+  expect-eq  !>((refused mirrored))
    !>((run ~[['account' %s 'owner'] ['action' %s 'mark_read'] ['ship' %s '~nec']]))
  ::
    %+  expect-eq
      !>((built [%read [%dm %ship ~zod]] 'that chat is marked read on your owner\'s account'))
    !>((run ~[['account' %s 'owner'] ['action' %s 'mark_read'] ['ship' %s '~zod']]))
  ==
::
::  A role dropped, or a bucket's readers and writers swapped, would widen
::  access on the owner's ship.
::
++  test-an-owner-notebook-and-bucket-carry-the-roles-they-were-given
  =/  crew=(set @tas)  (silt ~[%crew])
  =/  leads=(set @tas)  (silt ~[%leads])
  ;:  weld
    %+  expect-eq
      !>  %+  built  [%create-notebook 'Plans' [~nec %taken] crew]
          'the notebook is on your owner\'s ship; once this ship has it, list_channels on the group shows it as a notes channel, whose ID names the notebook'
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_notebook']  ['group' %s '~nec/taken']
        ['title' %s 'Plans']  ['readers' %s '["crew"]']
    ==
  ::
    %+  expect-eq
      !>  %+  built  [%create-bucket %files 'Files' [~nec %taken] crew leads]
          'the bucket is on your owner\'s ship; list_buckets shows it once this ship has it'
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_bucket']  ['group' %s '~nec/taken']
        ['name' %s 'files']  ['title' %s 'Files']
        ['readers' %s '["crew"]']  ['writers' %s '["leads"]']
    ==
  ==
::
++  test-an-owner-notebook-or-bucket-takes-only-the-groups-roles
  ;:  weld
    %+  expect-eq  !>(~)
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_notebook']  ['group' %s '~nec/taken']
        ['title' %s 'Plans']  ['readers' %s '["editors"]']
    ==
  ::
    %+  expect-eq
      !>((refused 'error: invalid_arg(writers) supply a JSON-array string of role IDs from list_roles'))
    !>  %-  run
    :~  ['account' %s 'owner']  ['action' %s 'create_bucket']  ['group' %s '~nec/taken']
        ['name' %s 'files']  ['title' %s 'Files']  ['writers' %s '["editors"]']
    ==
  ==
--
