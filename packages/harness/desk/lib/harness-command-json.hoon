::  Declared slash commands as the owner's clients read them: each
::  argument as JSON, for completion, and a hint, for a client that shows
::  the command without completing it, and the usage and list lines made
::  from that hint.
/-  c=harness-command
|%
::  +args: the arguments in declared order, each {type, help, optional},
::  and live: true on an argument whose values the bot can list.
++  args
  |=  entries=(list command-arg-entry:c)
  ^-  json
  :-  %a
  %+  turn  entries
  |=  entry=command-arg-entry:c
  %-  pairs:enjs:format
  =/  fields=(list [@t json])
    :~  ['type' (kind arg-type.entry)]
        ['help' s+help.entry]
        ['optional' b+opt.entry]
    ==
  ?.  live.entry  fields
  (snoc fields ['live' b+&])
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
::  +completions: a live argument's values, each {type, value, help}, the
::  type named as the argument's is. A number is a JSON number and a ship
::  has its sig. help is left out when it is ''.
++  completions
  |=  values=completions:c
  ^-  json
  :-  %a
  %+  turn  values
  |=  =completion:c
  %-  pairs:enjs:format
  =*  value  value.completion
  =/  fields=(list [@t json])
    :~  ['type' s+-.value]
        :-  'value'
        ?-  -.value
          ?(%word %line)  s+p.value
          %numb           (numb:enjs:format p.value)
          %ship           s+(scot %p p.value)
        ==
    ==
  ?:  =('' help.completion)  fields
  (snoc fields ['help' s+help.completion])
::  +addressed: the argument a completion path names: the command and any
::  subcommands in .names, then the 1-based .index into the innermost
::  argument list; ~ when the path names none. A subcommand is found among
::  the subcommands any argument of the one before it offers.
++  addressed
  |=  [entries=(list command-entry:c) names=(list @tas) index=@ud]
  ^-  (unit command-arg-entry:c)
  ?~  names  ~
  =/  found  (skim entries |=(=command-entry:c =(i.names name.command-entry)))
  ?~  found  ~
  ?^  t.names
    %=    $
        names  t.names
        entries
      %-  zing
      (turn args.i.found |=(entry=command-arg-entry:c (offered arg-type.entry)))
    ==
  ?:  |(=(0 index) (gth index (lent args.i.found)))  ~
  `(snag (dec index) args.i.found)
::  The subcommands an argument of this type offers, inside a choice too.
++  offered
  |=  =arg-type:c
  ^-  (list command-entry:c)
  ?@  arg-type  ~
  ?-  -.arg-type
    %tell  ~
    %cmd   p.arg-type
    %fork  (zing (turn p.arg-type offered))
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
::  +usage: the reply to text that names command .name among .entries but
::  does not read as it: the name and its hint
++  usage
  |=  [entries=(list command-entry:c) name=@tas]
  ^-  @t
  (cat 3 'Usage: ' (form (skim entries |=(=command-entry:c =(name name.command-entry))) name))
::  +line: a command as a list of commands shows it, its form and what it
::  does
++  line
  |=  =command-entry:c
  ^-  @t
  (rap 3 ~[(form ~[command-entry] name.command-entry) ' — ' help.command-entry])
::  The command as it is typed: its name with a slash and its hint, taken
::  from the first of .found.
++  form
  |=  [found=(list command-entry:c) name=@tas]
  ^-  @t
  =/  hint  ?~(found '' (hint args.i.found))
  (rap 3 ~['/' name ?:(=('' hint) '' (cat 3 ' ' hint))])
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
