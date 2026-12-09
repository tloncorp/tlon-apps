::  Tlon actions this ship's Steward relays to its owner's ship, which runs
::  them as the owner. Chats are named through what this ship can see.
/-  a=activity-ver, deputy=steward-deputy
/+  spec=harness-tlon-tool, activity=harness-tlon-activity-tool,
    group-tool=harness-tlon-group-tool, policy=harness-tlon-group-policy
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
    |+'error: account=owner works only with mark_read, mute, unmute, set_notification_level, create_group, delete_group and create_channel'
  ?:  &(=('create_group' action) (has:spec args 'owner'))
    |+'error: omit owner with account=owner; the group is made on your owner\'s ship, with you as an admin'
  ?:  &(=('create_channel' action) =('notes' (string:spec args 'kind' '' 16)))
    |+'error: a notes channel cannot be made on your owner\'s ship; use chat, diary or heap'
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
  =/  act=action:v10:a  -:(command:~(. activity bowl) args action)
  ?+  -.act  !!
    %read  [%read +<.act]
    %adjust  [%adjust +<.act +>.act]
  ==
::  +done: what a success reports, from .args alone: the answer comes after
::  this ship's view of the chats and groups may have changed. A channel is
::  only requested: the owner's channel host checks its group after the ack.
::
++  done
  |=  args=json
  ^-  @t
  =/  action  (required:spec args 'action' 32)
  ?:  =('create_group' action)
    'the group is on your owner\'s ship, with you invited as an admin'
  ?:  =('delete_group' action)  'your owner\'s group is deleted'
  ?:  =('create_channel' action)
    'your owner\'s ship is making the channel, which exists only once list_channels shows it in the group; say it was requested, not that it exists, until then'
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
