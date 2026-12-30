:: harness slash commands
::
:: harness needs to 
:: - declare commands: command name, argument list. each argument
::   list should carry a type and a help string
:: -
/-  c=channels
|%
+$  arg-type
  $~  %line
  $@  $?  %line  :: text
          %word  :: word
          %numb  :: number
          %ship  :: ship
      ==
  $%  [%tell p=@t]  :: word constant
      [%fork p=(list arg-type)]  :: choice
      [%cmd p=(list command-entry)]  :: subcommand
  ==
+$  command-arg-entry  [=arg-type help=@t opt=_|]
+$  command-entry
  $:  name=@tas
      help=@t
      args=(list command-arg-entry)
  ==
::  One argument as read from a message, tagged as its declaration is. A
::  fork gives the alternative that matched.
+$  command-arg
  $~  [%line p='']
  $%  [%line p=@t]  :: text
      [%word p=@t]  :: word
      [%tell p=@t]  :: word constant
      [%numb p=@ud] :: number
      [%ship p=@p]  :: ship
      [%cmd name=@tas args=(list command-arg)]  :: subcommand
  ==
::  A command to carry out. Each case holds one form the command accepts,
::  so text that reads as none of them is not a command.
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
      [%revoke who=@p where=(unit $@(%dm nest:c))]
      [%owner-listen what=$@(%all nest:c) set=(unit ?)]
  ==
::  The line and column where a message stopped reading as a command.
+$  parse-error  hair
::  Why a message is not a command: the declared command it names, if it
::  names one, and where it stopped reading.
+$  command-failure  $%([%fail name=(unit @tas) =parse-error])
::  /model: show it, list the providers, follow the default, put every
::  conversation back on the default (a preview unless .confirm), or pick one.
+$  model
  $@  ?(%show %list %default)
  $%  [%reset confirm=?]
      [%pick id=@t]
  ==
::  /memory: switch it for the conversation, or search it; '' samples.
+$  memory
  $%  [%turn on=?]
      [%find query=@t]
  ==
::  The named actions of /work.
+$  work-action
  $?  %help  %projects  %project  %tasks  %task  %proposals  %proposal
      %artifact  %project-new  %task-new  %task-send  %finish  %more
      %accept  %decline  %result  %confirm  %reject  %details
  ==
::  /work: the overview, a named action with the text after it, or a
::  Workspace action by name with its JSON.
+$  work
  $@  ~
  $%  [work-action text=@t]
      [%act action=@t args=@t]
  ==
::  The request an /allow, /reject or /ban names, and its card's token. With
::  no id it is the only open request.
+$  answer  [id=(unit @t) token=(unit @uv)]
::  What /model default is, and what may follow it: all, which previews
::  putting every conversation back on the default, and then confirm.
++  model-commands
  ^-  (list command-entry)
  :~  :+  %default  'Follow the default model, including later changes'
      ~[[cmd+model-default-commands 'every conversation' &]]
  ==
++  model-default-commands
  ^-  (list command-entry)
  :~  :+  %all  'Preview putting every conversation back on the default'
      ~[[tell+'confirm' 'apply it' &]]
  ==
::  The actions of /work, each with the text it takes.
++  work-commands
  ^-  (list command-entry)
  :~  [%help 'Explain the work commands' ~[[%line 'topic' &]]]
      [%projects 'List projects' ~[[%line 'all, or a JSON filter' &]]]
      [%project 'Open a project' ~[[%line 'project' &]]]
      [%tasks 'List tasks' ~[[%line 'all, or a JSON filter' &]]]
      [%task 'Open a task' ~[[%line 'task' &]]]
      [%proposals 'List drafts waiting for review' ~[[%line 'JSON filter' &]]]
      [%proposal 'Open a draft' ~[[%line 'draft' &]]]
      [%artifact 'Read a saved document' ~[[%line 'document' &]]]
      [%project-new 'Create a project' ~[[%line 'title' &]]]
      [%task-new 'Create a task' ~[[%line 'title' &]]]
      [%task-send 'Prepare sending a task\'s result here' ~[[%line 'task' &]]]
      [%finish 'Mark a task complete' ~[[%line 'task' &]]]
      [%more 'Show a task\'s other actions' ~[[%line 'task' &]]]
      [%accept 'Accept a draft' ~[[%line 'draft' &]]]
      [%decline 'Decline a draft' ~[[%line 'draft' &]]]
      [%result 'Show a prepared change or its receipt' ~[[%line 'request' &]]]
      [%confirm 'Carry out a prepared change' ~[[%line 'request' &]]]
      [%reject 'Cancel a prepared change' ~[[%line 'request' &]]]
      [%details 'Show a prepared change in full' ~[[%line 'request' &]]]
  ==
::  The declared commands: the head's, then the tlon hand's.
++  commands
  ^-  (list command-entry)
  :~  ::  head
      ::
      [%help 'List conversation commands' ~]
    ::
      [%status 'Show model, tool grants and token usage' ~]
    ::
      :+  %model  'Show or change model and provider'
      :~  :+  fork+~[tell+'list' cmd+model-commands %word]
            'model or provider/model'
          &
      ==
    ::
      :+  %models  'List connected providers or a provider\'s models'
      :~  [%word 'provider' &]
          [fork+~[tell+'all' %numb] 'page' &]
      ==
    ::
      :+  %zdr  'Show or set zero data retention routing'
      :~  [fork+~[tell+'on' tell+'off'] 'switch' &]
      ==
    ::
      :+  %context  'Inspect or change the working window'
      :~  [fork+~[tell+'long' tell+'default'] 'window' &]
      ==
    ::
      [%compact 'Summarize older exchanges using the current provider' ~]
    ::
      [%new 'Start a fresh session; settings and history are kept' ~]
    ::
      :+  %memory  'Inspect or control shared memory'
      :~  [fork+~[tell+'on' tell+'off' %line] 'switch or query' &]
      ==
    ::
      :+  %remember  'Save or replace a shared memory'
      :~  [%word 'name' |]
          [%line 'text' |]
      ==
    ::
      :+  %forget  'Forget a memory without erasing source history'
      :~  [%word 'name' |]
      ==
    ::
      :+  %work  'Read work or prepare a human-confirmed change'
      :~  [fork+~[cmd+work-commands %word] 'action' &]
          [%line 'JSON for a Workspace action' &]
      ==
    ::
      :+  %proactive  'Show or set unprompted messages in your DM'
      :~  [fork+~[tell+'on' tell+'off'] 'switch' &]
      ==
    ::
      [%stop 'Cancel current and queued work' ~]
    ::
      ::  tlon hand
      ::
      [%pending 'List the open requests and their ids' ~]
    ::
      [%banned 'List blocked ships' ~]
    ::
      :+  %allow  'Approve a request, giving access where the ship asked'
      :~  [%word 'request id' &]
          [%word 'button token' &]
      ==
    ::
      :+  %reject  'Decline a request; the ship may ask again'
      :~  [%word 'request id' &]
          [%word 'button token' &]
      ==
    ::
      :+  %ban  'Decline a request and block the ship that sent it'
      :~  [%word 'request id' &]
          [%word 'button token' &]
      ==
    ::
      :+  %unban  'Unblock a ship'
      :~  [%ship 'ship' |]
      ==
    ::
      :+  %revoke  'Take back a ship\'s access in one place, dm or a channel'
      :~  [%ship 'ship' |]
          [fork+~[tell+'dm' %word] 'dm or channel nest' &]
      ==
    ::
      :+  %owner-listen
        'Show or set whether the owner is heard without a mention'
      :~  [fork+~[tell+'all' %word] 'channel nest' |]
          [fork+~[tell+'on' tell+'off'] 'switch' &]
      ==
  ==
--
