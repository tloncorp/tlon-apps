::  steward commands: a bot's slash commands, mirrored to its owner
::
|%
::  $command: one slash command a bot answers
::
::    .name: without the leading slash
::    .hint: what the command takes, '' for nothing
::    .owner-only: every form of the command is the owner's alone
::    .args: the bot runtime's description of the command's arguments.
::    steward carries it unread and bounds only its size
::    .weight: its priority in a client's list: a heavier command is
::    listed earlier
::
+$  command
  $:  name=@t
      description=@t
      hint=@t
      owner-only=?
      args=json
      weight=@ud
  ==
::  $commands: a bot's whole list, in the order it shows them
::
+$  commands  (list command)
::  $state: .lists holds the local list under our ship and each trusted
::  bot's under that bot. an absent entry means never synced, a present
::  empty one means no commands
::
::    .rewatch: per trusted bot whose commands watch was nacked or kicked,
::    the count of consecutive retries and when the armed one wakes. a
::    wake for any other time is stale and ignored. cleared by a positive
::    watch-ack or an untrust
::
+$  state
  $:  lists=(map ship commands)
      rewatch=(map ship [attempt=@ud wake=@da])
  ==
::  $action: local only. %project replaces this ship's list
::
+$  action
  $%  [%project =commands]
  ==
::  $update: a ship's own list, or its absence
::
+$  update
  $%  [%set =ship =commands]
      [%gone =ship]
  ==
::  $answer: the values a bot offers for one argument of a command, or
::  why there are none
::
::    .values: the bot runtime's list. steward carries it unread and
::    bounds only its size
::    %unavailable: the bot or its runtime did not answer
::    %invalid: the answer was over the size limit
::
+$  answer
  $%  [%values values=json]
      [%error reason=?(%unavailable %invalid)]
  ==
++  v1  .
--
