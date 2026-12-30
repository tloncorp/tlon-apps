::  Declared slash commands as the owner's clients read them: each
::  argument as JSON, for completion, and a hint, for a client that shows
::  the command without completing it.
/-  c=harness-command
|%
::  +args: the arguments in declared order, each {type, help, optional}.
++  args
  |=  entries=(list command-arg-entry:c)
  ^-  json
  :-  %a
  %+  turn  entries
  |=  entry=command-arg-entry:c
  %-  pairs:enjs:format
  :~  ['type' (kind arg-type.entry)]
      ['help' s+help.entry]
      ['optional' b+opt.entry]
  ==
::  +kind: a free type by its name, a fixed word as {tell}, a choice as
::  {fork}, and subcommands as {cmd}, each {name, description, args}.
++  kind
  |=  =arg-type:c
  ^-  json
  ?@  arg-type  s+arg-type
  ?-  -.arg-type
    %tell  (frond:enjs:format 'tell' s+p.arg-type)
    %fork  (frond:enjs:format 'fork' a+(turn p.arg-type kind))
  ::
      %cmd
    %+  frond:enjs:format  'cmd'
    :-  %a
    %+  turn  p.arg-type
    |=  =command-entry:c
    %-  pairs:enjs:format
    :~  ['name' s+name.command-entry]
        ['description' s+help.command-entry]
        ['args' (args args.command-entry)]
    ==
  ==
::  +hint: the arguments as one line, '' for none. An optional argument
::  is in brackets and a required one in angle brackets, except a fixed
::  word, which stands as itself. Inside, a free value is its help, a
::  choice its alternatives between bars, and a subcommand its name and
::  its own arguments. An argument offering more than +few subcommands is
::  summarised by its help.
++  hint
  |=  entries=(list command-arg-entry:c)
  ^-  @t
  %+  join-by  ' '
  (turn entries hint-arg)
++  few  4
++  hint-arg
  |=  entry=command-arg-entry:c
  ^-  @t
  =/  body=@t
    ?:  (crowded arg-type.entry)  help.entry
    (hint-body arg-type.entry help.entry)
  ?:  opt.entry  (rap 3 ~['[' body ']'])
  ?:  ?=([%tell *] arg-type.entry)  body
  (rap 3 ~['<' body '>'])
++  hint-body
  |=  [=arg-type:c help=@t]
  ^-  @t
  ?@  arg-type  help
  ?-  -.arg-type
    %tell  p.arg-type
    %fork  (join-by '|' (turn p.arg-type |=(alt=arg-type:c (hint-body alt help))))
  ::
      %cmd
    %+  join-by  '|'
    %+  turn  p.arg-type
    |=  =command-entry:c
    ?~  args.command-entry  name.command-entry
    (rap 3 ~[name.command-entry ' ' (hint args.command-entry)])
  ==
::  Whether a type offers more subcommands than a hint can list.
++  crowded
  |=  =arg-type:c
  ^-  ?
  ?@  arg-type  |
  ?-  -.arg-type
    %tell  |
    %fork  (lien p.arg-type crowded)
    %cmd   (gth (lent p.arg-type) few)
  ==
++  join-by
  |=  [sep=@t parts=(list @t)]
  ^-  @t
  ?~  parts  ''
  %+  rap  3
  :-  i.parts
  (zing (turn t.parts |=(part=@t ~[sep part])))
--
