::  Tlon actions this ship's Steward relays to its owner's ship, which runs
::  them as the owner. Chats are named through what this ship can see.
/-  a=activity-ver, deputy=steward-deputy
/+  spec=harness-tlon-tool, activity=harness-tlon-activity-tool,
    group-tool=harness-tlon-group-tool, policy=harness-tlon-group-policy,
    notes-tool=harness-tlon-notes-tool, bucket-tool=harness-tlon-bucket-tool
|_  bowl=bowl:gall
::
++  handles
  |=  action=@t
  =/  actions=(list @t)
    :~  'mark_read'
        'mute'
        'unmute'
        'set_notification_level'
        'create_group'
        'delete_group'
        'create_channel'
        'create_notebook'
        'create_bucket'
    ==
  (lien actions |=(value=@t =(value action)))
::  +run: the command .args ask of .owner's ship and what its success
::  reports, or why there is none
::
++  run
  |=  [args=json owner=@p]
  ^-  (each [command:v1:deputy done=@t] @t)
  ?.  =('owner' (string:spec args 'account' '' 16))
    |+'error: account takes only owner, for your owner\'s Tlon account; omit it to act as this ship'
  =/  action  (required:spec args 'action' 32)
  ?.  (handles action)
    |+'error: account=owner works only with mark_read, mute, unmute, set_notification_level, create_group, delete_group, create_channel, create_notebook and create_bucket'
  ?:  &(=('create_group' action) (has:spec args 'owner'))
    |+'error: omit owner with account=owner; the group is made on your owner\'s ship, with you as an admin'
  ?:  &(=('create_channel' action) =('notes' (string:spec args 'kind' '' 16)))
    |+'error: create_channel makes no notes channel on your owner\'s ship; use create_notebook with account=owner and the group'
  ::  A DM is named by its other side. On the owner's ship the owner's name
  ::  is their DM with themselves, which %activity would skip as unknown.
  ?:  =(`owner (mole |.((ship:spec (required:spec args 'ship' 128)))))
    :-  %|
    %+  rap  3
    :~  'error: with account=owner, ship is the other side of a DM as your owner sees it. Their DM with you is ship='
        (scot %p our.bowl)
        '; pass that for this chat'
    ==
  ::  The roles a notebook or bucket names are checked against this ship's
  ::  copy of the group, which trails a group the owner's ship just made.
  =/  group  (mole |.((flag:spec (required:spec args 'group' 256))))
  ?:  &(=('create_notebook' action) ?~(group & !=(owner -.u.group)))
    |+'error: invalid_arg(group) account=owner requires an owner-hosted group.'
  ?:  ?&  |(=('create_notebook' action) =('create_bucket' action))
          ?=(^ group)
          =(owner -.u.group)
          !(~(has by groups:~(. group-tool bowl)) u.group)
      ==
    |+'error: this ship has not joined that group, so nothing was sent. One your owner\'s ship just made takes a moment to arrive: try again shortly, or check the ID with list_groups'
  ::  The policy refuses a taken name outright; say why, as the group tool does.
  ?:  ?&  =('create_group' action)
          (~(has by groups:~(. group-tool bowl)) [owner (slug:spec (required:spec args 'name' 64))])
      ==
    :-  %|
    %+  rap  3
    :~  'error: your owner already has a group named '  (required:spec args 'name' 64)
        '; choose a name no group uses. An existing group is not a stand-in for a new one.'
    ==
  &+[(command args action owner) (done args)]
::
++  admin-ready
  |=  flag=[@p @tas]
  =/  group  (~(get by groups:~(. group-tool bowl)) flag)
  ?~  group  |
  (admin:policy our.bowl -.flag u.group)
::
++  command
  |=  [args=json action=@t owner=@p]
  ^-  command:v1:deputy
  ?:  =('create_group' action)
    =/  members  (~(put ju *(jug @p @tas)) our.bowl %admin)
    [%create-group (create-hosted:policy args owner groups:~(. group-tool bowl) members)]
  ?:  =('delete_group' action)
    =/  flag  (flag:spec (required:spec args 'group' 256))
    ?>  =(owner -.flag)
    ?>  =((required:spec args 'confirm' 256) (required:spec args 'group' 256))
    [%delete-group flag]
  ?:  =('create_channel' action)
    =/  flag  (flag:spec (required:spec args 'group' 256))
    ?>  =(owner -.flag)
    [%create-channel (channel:policy args flag)]
  ?:  =('create_notebook' action)
    =/  flag  (flag:spec (required:spec args 'group' 256))
    ?>  =(owner -.flag)
    =/  group  (~(got by groups:~(. group-tool bowl)) flag)
    =/  readers  (readers:~(. notes-tool bowl) args)
    ?>  (levy ~(tap in readers) |=(role=@tas (~(has by roles.group) role)))
    [%create-notebook (required:spec args 'title' 128) flag readers]
  ?:  =('create_bucket' action)
    =/  flag  (flag:spec (required:spec args 'group' 256))
    ?>  =(owner -.flag)
    =/  group  (~(got by groups:~(. group-tool bowl)) flag)
    =/  roles  roles:~(. bucket-tool bowl)
    :*  %create-bucket
        (slug:spec (required:spec args 'name' 63))
        (required:spec args 'title' 128)
        flag
        (need (roles (string:spec args 'readers' '[]' 4.096) group))
        (need (roles (string:spec args 'writers' '[]' 4.096) group))
    ==
  =/  act=action:v10:a  -:(command:~(. activity bowl) args action)
  ?+  -.act  !!
    %read  [%read +<.act]
    %adjust  [%adjust +<.act +>.act]
  ==
::  +done: what a success reports, from .args alone: the answer comes after
::  this ship's view of the chats and groups may have changed. A channel is
::  only requested: the owner's channel host checks its group after the ack.
::  A notebook and a bucket exist by then, and reach this ship afterwards.
::
++  done
  |=  args=json
  ^-  @t
  =/  action  (required:spec args 'action' 32)
  ?:  =('create_group' action)
    'the group is on your owner\'s ship, with you invited as an admin'
  ?:  =('delete_group' action)  'your owner\'s group is deleted, as they confirmed on the card'
  ?:  =('create_channel' action)
    'your owner\'s ship is making the channel, which exists only once list_channels shows it in the group; say it was requested, not that it exists, until then'
  ?:  =('create_notebook' action)
    'the notebook is on your owner\'s ship; once this ship has it, list_channels on the group shows it as a notes channel, whose ID names the notebook'
  ?:  =('create_bucket' action)
    'the bucket is on your owner\'s ship; list_buckets shows it once this ship has it'
  =/  scope  (string:spec args 'scope' '' 8)
  ?:  =('mark_read' action)
    ?:  =('all' scope)  'every chat on your owner\'s account is marked read'
    'that chat is marked read on your owner\'s account'
  ?:  =('mute' action)
    ?:  (has:spec args 'group')
      'that group is muted on your owner\'s account, except mentions and replies'
    'that chat is muted on your owner\'s account'
  =/  tool  ~(. activity bowl)
  =/  level  ?:(=('unmute' action) %default (preset:tool (required:spec args 'level' 16)))
  ?:  ?=(%default level)
    'that chat follows its inherited level again on your owner\'s account'
  ?:  =('base' scope)
    (cat 3 'the app-wide level on your owner\'s account is now ' (describe:tool level))
  (rap 3 'that chat is now ' (describe:tool level) ' on your owner\'s account' ~)
--
