/-  av=activity-ver, gv=groups-ver, cv=channels-ver
::  steward deputy module: a trusted bot's commands, run as its owner
::
|%
::  $id: the bot's name for one command, echoed in its response
::
+$  id  @uv
::  $command: what a trusted bot may have done on its owner's ship. the
::  owner's steward pokes each case at a local agent as the owner, and
::  relays nothing else.
::
::    %read: mark everything under a source read, the base source being
::           every chat
::    %adjust: set a source's notification levels, or clear them with ~
::    %create-group: make a group the owner hosts
::    %delete-group: delete a group the owner hosts
::    %create-channel: make a channel the owner hosts
::    %create-notebook: make a notebook in a group the owner hosts
::    %create-bucket: make a bucket in a group the owner hosts
::
+$  command
  $%  [%read =source:v10:av]
      [%adjust =source:v10:av volume=(unit volume-map:v10:av)]
      [%create-group =create-group:v8:gv]
      [%delete-group =flag:gv]
      [%create-channel =create-channel:v10:cv]
      [%create-notebook title=@t group=flag:gv readers=(set @tas)]
      $:  %create-bucket
          name=@tas
          title=@t
          group=flag:gv
          readers=(set @tas)
          writers=(set @tas)
      ==
  ==
::  $action: bot-side request from the local harness. local only.
::
::    %run: relay .command to .owner, which must be the configured owner:
::          the harness keeps its own owner, and a command it built for
::          one ship must not run on another. the answer is facted on
::          /v1/deputy/[id].
::
+$  action
  $%  [%run =id owner=ship =command]
  ==
::  $request: a command on its way from a bot to its owner, with the
::  bot's time as it left. the owner drops one that arrives too long
::  after, so a command the harness gave up on does not run once an
::  unreachable owner is back.
::
+$  request  [=id sent=@da =command]
::  $result: how a command ended.
::
::    %done: the owner's agent took the command
::    %failed: the owner's agent refused the command
::    %refused: the owner's steward refused the command, so no agent was
::              poked: this ship is not one of its trusted bots, or the
::              command names a group the owner does not host
::    %unsupported: the owner's steward did not take the command at all:
::                  its desk predates the module or the command
::    %expired: the command reached the owner's steward too long after
::              the bot sent it, and no agent was poked
::
+$  result
  $%  [%done ~]
      [%failed =tang]
      [%refused =tang]
      [%unsupported =tang]
      [%expired ~]
  ==
::  $response: the answer to one command, sent owner to bot and facted
::  to the harness
::
+$  response  [=id =result]
++  v1  .
--
