::  Parsers for slash commands, made from their declarations.
/-  c=harness-command
|%
::  A character between a command's words, and any other character.
++  white  (mask ~[' ' `@`9 `@`10 `@`13])
++  black  ;~(less white next)
::  The end of a word: the message ends here, or whitespace follows.
++  stop  ;~(less black (easy ~))
::  The whitespace before an argument.
++  space  (plus white)
::  A word: the characters up to whitespace.
++  word  (cook crip (plus black))
::  The rest of the message, up to the whitespace that ends it. The trailing
::  whitespace is cut once after reading, as testing for the end before each
::  character would rescan every run of whitespace inside the text.
++  rest
  %+  cook
    |=  chars=tape
    =.  chars  (flop chars)
    |-  ^-  @t
    ?~  chars  ''
    =/  edge  (white [[1 1] chars])
    ?~  q.edge  (crip (flop chars))
    $(chars t.chars)
  ;~(plug black (star next))
::  A ship, with or without its sig and in any case.
++  who
  %+  sear
    |=  text=@t
    ^-  (unit @p)
    =/  chars  (cass (trip text))
    (slaw %p (crip ?:(=("~" (scag 1 chars)) chars ['~' chars])))
  word
::  A command or subcommand called .name, whole.
++  called
  |=  name=@tas
  ;~(sfix (cold name (jest name)) stop)
::  One argument of the declared type. A subcommand is one of its entries
::  with its arguments. A fork inside a fork takes its first alternative that
::  reads.
++  arg
  |=  =arg-type:c
  ^-  $-(nail (like command-arg:c))
  ?@  arg-type
    ?-  arg-type
      %line  (stag %line rest)
      %word  (stag %word word)
      %numb  (stag %numb ;~(sfix dum:ag stop))
      %ship  (stag %ship who)
    ==
  ?-    -.arg-type
      %tell
    (cold arg-type ;~(sfix (jest p.arg-type) stop))
  ::
      %cmd
    (stag %cmd (parts p.arg-type))
  ::
      %fork
    =/  types  p.arg-type
    |-  ^-  $-(nail (like command-arg:c))
    ?~  types  fail
    ::  ;~ reads its first rule's sample, which a cast rule does not show.
    =/  first  ^$(arg-type i.types)
    ;~(pose |=(tub=nail (first tub)) $(types t.types))
  ==
::  Nothing more: only whitespace is left.
++  end  (cold ~ ;~(plug (star white) ;~(less next (easy ~))))
::  The declared arguments in order, each after whitespace, up to the end of
::  the message. An argument reads only if those after it read too: a fork
::  takes its first alternative for which they do, and an optional one is
::  left out when none does.
++  args
  |=  entries=(list command-arg-entry:c)
  ^-  $-(nail (like (list command-arg:c)))
  ?~  entries  end
  =/  rest  $(entries t.entries)
  =/  types=(list arg-type:c)
    =/  type  arg-type.i.entries
    ?:(?=([%fork *] type) p.type ~[type])
  =/  here
    |-  ^-  $-(nail (like (list command-arg:c)))
    ?~  types  fail
    ;~(pose ;~(plug ;~(pfix space (arg i.types)) rest) $(types t.types))
  ?.  opt.i.entries  here
  ::  ;~ reads its first rule's sample, which a cast rule does not show.
  ;~(pose |=(tub=nail (here tub)) rest)
::  A declared command as its parts: its name, whole, then its arguments.
++  parts
  |=  entries=(list command-entry:c)
  ^-  $-(nail (like [name=@tas args=(list command-arg:c)]))
  ?~  entries  fail
  ;~  pose
    ;~(plug (called name.i.entries) (args args.i.entries))
    $(entries t.entries)
  ==
::  The command that a name and its arguments make, if they are one of its
::  forms.
++  parse-command
  |=  [name=@tas args=(list command-arg:c)]
  ^-  (unit command:c)
  ?+    name  ~
      ?(%help %status %compact %new %stop %pending %banned)
    ?^  args  ~
    ?-  name
      %help     `[%help ~]
      %status   `[%status ~]
      %compact  `[%compact ~]
      %new      `[%new ~]
      %stop     `[%stop ~]
      %pending  `[%pending ~]
      %banned   `[%banned ~]
    ==
  ::
      %zdr
    (bind (switch args) |=(set=(unit ?) [%zdr set]))
  ::
      %proactive
    (bind (switch args) |=(set=(unit ?) [%proactive set]))
  ::
      %context
    ?+  args  ~
      ~                     `[%context ~]
      [[%tell %long] ~]     `[%context `%long]
      [[%tell %default] ~]  `[%context `%default]
    ==
  ::
      %model
    ?+  args  ~
      ~                      `[%model %show]
      [[%tell %list] ~]      `[%model %list]
      [[%word *] ~]          `[%model %pick p.i.args]
      [[%cmd %default *] ~]  (parse-command-model args.i.args)
    ==
  ::  a provider alone is its first page, and no page is all of them
  ::
      %models
    ?+    args  ~
        ~
      `[%models ~]
    ::
        [[%word *] ~]
      `[%models ~ p.i.args `1]
    ::
        [[%word *] [%tell %all] ~]
      `[%models ~ p.i.args ~]
    ::
        [[%word *] [%numb *] ~]
      =/  page  p.i.t.args
      ::  the bound keeps the page within the result's hand event id, which
      ::  holds at most 512 bytes
      ?:  |(=(0 page) (gth page 1.000.000))  ~
      `[%models ~ p.i.args `page]
    ==
  ::  with nothing after it, a search for '', which samples
  ::
      %memory
    ?+  args  ~
      ~                 `[%memory %find '']
      [[%tell %on] ~]   `[%memory %turn &]
      [[%tell %off] ~]  `[%memory %turn |]
      [[%line *] ~]     `[%memory %find p.i.args]
    ==
  ::
      %remember
    ?.  ?=([[%word *] [%line *] ~] args)  ~
    `[%remember p.i.args p.i.t.args]
  ::
      %forget
    ?.  ?=([[%word *] ~] args)  ~
    `[%forget p.i.args]
  ::
      %work
    (bind (parse-command-work args) |=(p=work:c [%work p]))
  ::  a card's button sends its request's token after the id
  ::
      ?(%allow %reject %ban)
    =/  answer=(unit answer:c)
      ?+    args  ~
          ~
        `[~ ~]
      ::
          [[%word *] ~]
        `[`p.i.args ~]
      ::
          [[%word *] [%word *] ~]
        =/  token  (slaw %uv p.i.t.args)
        ?~(token ~ `[`p.i.args token])
      ==
    ?~  answer  ~
    ?-  name
      %allow   `[%allow u.answer]
      %reject  `[%reject u.answer]
      %ban     `[%ban u.answer]
    ==
  ::
      %unban
    ?.  ?=([[%ship *] ~] args)  ~
    `[%unban p.i.args]
  ::
      %revoke
    ?+    args  ~
        [[%ship *] ~]
      `[%revoke p.i.args ~]
    ::
        [[%ship *] [%tell %dm] ~]
      `[%revoke p.i.args `%dm]
    ::
        [[%ship *] [%word *] ~]
      =/  where  (rush p.i.t.args nest)
      ?~(where ~ `[%revoke p.i.args where])
    ==
  ::
      %owner-listen
    ?~  args  ~
    =/  flag  (switch t.args)
    ?~  flag  ~
    ?:  ?=([%tell %all] i.args)  `[%owner-listen %all u.flag]
    ?.  ?=([%word *] i.args)  ~
    =/  what  (rush p.i.args nest)
    ?~(what ~ `[%owner-listen u.what u.flag])
  ==
::  What follows /model default: nothing, all, or all and confirm.
++  parse-command-model
  |=  args=(list command-arg:c)
  ^-  (unit command:c)
  ?+  args  ~
    ~                                     `[%model %default]
    [[%cmd %all ~] ~]                     `[%model %reset |]
    [[%cmd %all [[%tell %confirm] ~]] ~]  `[%model %reset &]
  ==
::  A channel as its nest is written: kind/~host/name.
++  nest
  ;~((glue fas) (perk %chat %diary %heap ~) ;~(pfix sig fed:ag) sym)
::  What /work is asked to do: nothing, which is its overview; one of its
::  actions, with the text after it; or a Workspace action by name, a term,
::  with its JSON.
++  parse-command-work
  |=  args=(list command-arg:c)
  ^-  (unit work:c)
  ?+    args  ~
      ~
    `~
  ::
  ::  a Workspace action is named by a term
  ::
      [[%word *] ~]
    ?.  ((sane %tas) p.i.args)  ~
    `[%act p.i.args '']
  ::
      [[%word *] [%line *] ~]
    ?.  ((sane %tas) p.i.args)  ~
    `[%act p.i.args p.i.t.args]
  ::
      [[%cmd *] ~]
    =/  inner  args.i.args
    =/  text=(unit @t)
      ?+  inner  ~
        ~              `''
        [[%line *] ~]  `p.i.inner
      ==
    ?~  text  ~
    =/  action  name.i.args
    ?.  ?=(work-action:c action)  ~
    `[action u.text]
  ==
::  An optional on or off, or ~ when .args is anything else.
++  switch
  |=  args=(list command-arg:c)
  ^-  (unit (unit ?))
  ?+  args  ~
    ~                 `~
    [[%tell %on] ~]   ``&
    [[%tell %off] ~]  ``|
  ==
::  A declared command in one of its forms.
++  command
  |=  entries=(list command-entry:c)
  (sear parse-command (parts entries))
::  A whole message that is a declared command.
++  message
  |=  entries=(list command-entry:c)
  ;~(pfix (star white) fas (command entries))
::  The declared command a message names, whatever follows the name.
++  named
  |=  [entries=(list command-entry:c) text=@t]
  ^-  (unit @tas)
  =/  any
    |-  ^-  $-(nail (like @tas))
    ?~  entries  fail
    ;~(pose (called name.i.entries) $(entries t.entries))
  =/  vex  (;~(pfix (star white) fas any) [[1 1] (trip text)])
  ?~(q.vex ~ `p.u.q.vex)
::  The slash word a message starts with, declared or not: a lower-case
::  letter, then letters and hyphens, up to whitespace or the end. A path,
::  a URL or a // escape has none.
++  slashed
  |=  text=@t
  ^-  (unit @tas)
  =/  name
    %+  cook  |=(chars=tape ^-(@tas (rap 3 chars)))
    ;~(plug low (star ;~(pose low hep)))
  =/  vex  (;~(pfix (star white) fas ;~(sfix name stop)) [[1 1] (trip text)])
  ?~(q.vex ~ `p.u.q.vex)
::  The command a message is, or the command it names and where it stopped
::  reading as one.
++  read
  |=  [entries=(list command-entry:c) text=@t]
  ^-  (each command:c command-failure:c)
  =/  vex  ((message entries) [[1 1] (trip text)])
  ?~  q.vex  [%| %fail (named entries text) p.vex]
  [%& p.u.q.vex]
--
