::  steward commands JSON boundary: encoding only, since no client sends
::  these marks as JSON
::
/-  c=steward-commands
|%
++  enjs
  =,  enjs:format
  |%
  ::  a command with no hint leaves the field out; its args pass through
  ::  as the bot gave them
  ::
  ++  command
    |=  =command:v1:c
    ^-  json
    %-  pairs
    =/  fields=(list [@t json])
      :~  ['name' s+name.command]
          ['description' s+description.command]
          ['ownerOnly' b+owner-only.command]
          ['args' args.command]
          ['weight' (numb weight.command)]
      ==
    ?:  =('' hint.command)  fields
    [['hint' s+hint.command] fields]
  ::
  ++  commands
    |=  =commands:v1:c
    ^-  json
    [%a (turn commands command)]
  ::
  ++  lists
    |=  lists=(map @p commands:v1:c)
    ^-  json
    %-  pairs
    %+  turn  ~(tap by lists)
    |=  [who=@p cs=commands:v1:c]
    [(scot %p who) (commands cs)]
  ::
  ++  update
    |=  =update:v1:c
    ^-  json
    ?-  -.update
        %set
      %+  frond  'set'
      %-  pairs
      :~  ['ship' s+(scot %p ship.update)]
          ['commands' (commands commands.update)]
      ==
    ::
        %gone
      (frond 'gone' (frond 'ship' s+(scot %p ship.update)))
    ==
  --
--
