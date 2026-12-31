::  harness slash commands: how each one is declared, and what a message
::  that is one reads as
::
::    every command is declared once in +commands, with its arguments.
::    lib/harness-command-parser builds a parser from those declarations
::    and reads a message into a $command, which the harness carries out
::
/-  c=channels
|%
::  $arg-type: what one argument of a command may be
::
+$  arg-type
  $~  %line
  $@  $?  %line                                  ::  the rest of the message
          %word                                  ::  one word
          %numb                                  ::  a number
          %ship                                  ::  a ship, sig or not
      ==
  $%  [%tell p=@t]                               ::  this exact word
      [%fork p=(list arg-type)]                  ::  one of these
      [%cmd p=(list command-entry)]              ::  one of these subcommands
  ==
::  $command-arg-entry: one declared argument
::
::    .help: what the argument is, in a few words
::    .opt: it may be left out
::    .live: the bot can list the values this argument may take right now
::
+$  command-arg-entry  [=arg-type help=@t opt=_| live=_|]
::  $command-entry: one declared command or subcommand
::
::    .name: without the leading slash
::    .help: what it does, in one line
::    .weight: its priority in a listing: a heavier one is listed earlier
::    .args: its arguments in order, which run to the end of the message
::
+$  command-entry
  $:  name=@tas
      help=@t
      weight=@ud
      args=(list command-arg-entry)
  ==
::  $command-arg: one argument as read from a message, tagged as its
::  declaration is
::
::    a fork gives the alternative that read, and a subcommand its name
::    with its own arguments
::
+$  command-arg
  $~  [%line p='']
  $%  [%line p=@t]
      [%word p=@t]
      [%tell p=@t]
      [%numb p=@ud]
      [%ship p=@p]
      [%cmd name=@tas args=(list command-arg)]
  ==
::  $completion: one value a live argument may take right now
::
::    .value: typed as the argument it fills
::    .help: what the value is, in a few words, or ''
::
+$  completion
  $:  value=$>(?(%word %numb %ship %line) command-arg)
      help=@t
  ==
::  $completions: the values a live argument may take right now, which
::  only suggest: a value not among them still reads
::
+$  completions  (list completion)
::  $command: a command to carry out
::
::    each case holds one form the command accepts, so text that reads as
::    none of them is not a command
::
+$  command
  $%  ::  head
      ::
      [%help ~]
      [%status ~]
      [%model p=model]
      ::  the providers, or one provider's models: a page of them, or all
      [%models p=(unit [provider=@t page=(unit @ud)])]
      [%zdr set=(unit ?)]
      [%context set=(unit ?(%long %default))]
      [%compact ~]
      [%new ~]
      [%memory p=memory]
      [%remember name=@t text=@t]
      [%forget name=@t]
      [%work p=work]
      [%proactive set=(unit ?)]
      [%stop ~]
      ::  tlon hand
      ::
      [%pending ~]
      [%banned ~]
      [%allow =answer]
      [%reject =answer]
      [%ban =answer]
      [%unban who=@p]
      ::  with no place, the ship's only grant
      [%revoke who=@p where=(unit $@(%dm nest:c))]
      [%owner-listen what=$@(%all nest:c) set=(unit ?)]
  ==
::  $model: what /model asks for
::
::    show it, list the providers, follow the default, put every
::    conversation back on the default (a preview unless .confirm), or
::    pick one
::
+$  model
  $@  ?(%show %list %default)
  $%  [%reset confirm=?]
      [%pick id=@t]
  ==
::  $memory: switch shared memory for the conversation, or search it; ''
::  samples
::
+$  memory
  $%  [%turn on=?]
      [%find query=@t]
  ==
::  $work-action: the named actions of /work
::
+$  work-action
  $?  %help  %projects  %project  %tasks  %task  %proposals  %proposal
      %artifact  %project-new  %task-new  %task-send  %finish  %more
      %accept  %decline  %result  %confirm  %reject  %details
  ==
::  $work: the overview, a named action with the text after it, or a
::  Workspace action by name with its JSON
::
+$  work
  $@  ~
  $%  [work-action text=@t]
      [%act action=@t args=@t]
  ==
::  $answer: the request an /allow, /reject or /ban names, and its card's
::  token. with no id it is the only open request
::
+$  answer  [id=(unit @t) token=(unit @uv)]
::  $parse-error: the line and column where a message stopped reading as a
::  command
::
+$  parse-error  hair
::  $command-failure: why a message is not a command: the declared command
::  it names, if it names one, and where it stopped reading
::
+$  command-failure  $%([%fail name=(unit @tas) =parse-error])
::  +model-commands: what /model default is, and what may follow it: all,
::  which previews putting every conversation back on the default, and
::  then confirm
::
++  model-commands
  ^-  (list command-entry)
  :~  :^  %default  'Follow the default model, including later changes'  0
      ~[[cmd+model-default-commands 'every conversation' & |]]
  ==
++  model-default-commands
  ^-  (list command-entry)
  :~  :^  %all  'Preview putting every conversation back on the default'  0
      ~[[tell+'confirm' 'apply it' & |]]
  ==
::  +work-commands: the actions of /work, each with the text it takes
::
++  work-commands
  ^-  (list command-entry)
  :~  [%help 'Explain the work commands' 0 ~[[%line 'topic' & |]]]
      [%projects 'List projects' 0 ~[[%line 'all, or a JSON filter' & |]]]
      [%project 'Open a project' 0 ~[[%line 'project' & |]]]
      [%tasks 'List tasks' 0 ~[[%line 'all, or a JSON filter' & |]]]
      [%task 'Open a task' 0 ~[[%line 'task' & |]]]
      [%proposals 'List drafts waiting for review' 0 ~[[%line 'JSON filter' & |]]]
      [%proposal 'Open a draft' 0 ~[[%line 'draft' & |]]]
      [%artifact 'Read a saved document' 0 ~[[%line 'document' & |]]]
      [%project-new 'Create a project' 0 ~[[%line 'title' & |]]]
      [%task-new 'Create a task' 0 ~[[%line 'title' & |]]]
      [%task-send 'Prepare sending a task\'s result here' 0 ~[[%line 'task' & |]]]
      [%finish 'Mark a task complete' 0 ~[[%line 'task' & |]]]
      [%more 'Show a task\'s other actions' 0 ~[[%line 'task' & |]]]
      [%accept 'Accept a draft' 0 ~[[%line 'draft' & |]]]
      [%decline 'Decline a draft' 0 ~[[%line 'draft' & |]]]
      [%result 'Show a prepared change or its receipt' 0 ~[[%line 'request' & |]]]
      [%confirm 'Carry out a prepared change' 0 ~[[%line 'request' & |]]]
      [%reject 'Cancel a prepared change' 0 ~[[%line 'request' & |]]]
      [%details 'Show a prepared change in full' 0 ~[[%line 'request' & |]]]
  ==
::  +commands: every declared command: the head's, then the tlon hand's
::
++  commands
  ^-  (list command-entry)
  (weld head-commands hand-commands)
::  +head-commands: the commands the harness carries out itself
::
++  head-commands
  ^-  (list command-entry)
  :~  [%help 'List conversation commands' 7 ~]
    ::
      [%status 'Show model, tool grants and token usage' 6 ~]
    ::
      :^  %model  'Show or change model and provider'  5
      :~  :^  fork+~[tell+'list' cmd+model-commands %word]
            'model or provider/model'
          &
        &
      ==
    ::
      :^  %models  'List connected providers or a provider\'s models'  4
      :~  [%word 'provider' & &]
          [fork+~[tell+'all' %numb] 'page' & |]
      ==
    ::
      :^  %zdr  'Show or set zero data retention routing'  0
      :~  [fork+~[tell+'on' tell+'off'] 'switch' & |]
      ==
    ::
      :^  %context  'Inspect or change the working window'  3
      :~  [fork+~[tell+'long' tell+'default'] 'window' & |]
      ==
    ::
      [%compact 'Summarize older exchanges using the current provider' 2 ~]
    ::
      [%new 'Start a fresh session; settings and history are kept' 1 ~]
    ::
      :^  %memory  'Inspect or control shared memory'  0
      :~  [fork+~[tell+'on' tell+'off' %line] 'switch or query' & |]
      ==
    ::
      :^  %remember  'Save or replace a shared memory'  0
      :~  [%word 'name' | |]
          [%line 'text' | |]
      ==
    ::
      :^  %forget  'Forget a memory without erasing source history'  0
      :~  [%word 'name' | &]
      ==
    ::
      :^  %work  'Read work or prepare a human-confirmed change'  0
      :~  [fork+~[cmd+work-commands %word] 'action' & |]
          [%line 'JSON for a Workspace action' & |]
      ==
    ::
      :^  %proactive  'Show or set unprompted messages in your DM'  0
      :~  [fork+~[tell+'on' tell+'off'] 'switch' & |]
      ==
    ::
      [%stop 'Cancel current and queued work' 0 ~]
  ==
::  +hand-commands: the commands the tlon hand carries out, in the owner's
::  dm with the bot
::
++  hand-commands
  ^-  (list command-entry)
  :~  [%pending 'List the open requests and their ids' 0 ~]
    ::
      [%banned 'List blocked ships' 0 ~]
    ::
      :^  %allow  'Approve a request, giving access where the ship asked'  0
      :~  [%word 'request id' & &]
          [%word 'button token' & |]
      ==
    ::
      :^  %reject  'Decline a request; the ship may ask again'  0
      :~  [%word 'request id' & &]
          [%word 'button token' & |]
      ==
    ::
      :^  %ban  'Decline a request and block the ship that sent it'  0
      :~  [%word 'request id' & &]
          [%word 'button token' & |]
      ==
    ::
      :^  %unban  'Unblock a ship'  0
      :~  [%ship 'ship' | &]
      ==
    ::
      :^  %revoke  'Take back a ship\'s access in one place, dm or a channel'  0
      :~  [%ship 'ship' | &]
          [fork+~[tell+'dm' %word] 'dm or channel nest' & |]
      ==
    ::
      :^    %owner-listen
          'Show or set whether the owner is heard without a mention'
        0
      :~  [fork+~[tell+'all' %word] 'channel nest' | |]
          [fork+~[tell+'on' tell+'off'] 'switch' & |]
      ==
  ==
--
