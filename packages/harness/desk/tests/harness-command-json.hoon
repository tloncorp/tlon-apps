/-  c=harness-command
/+  *test, cj=harness-command-json
|%
::  +one: the JSON of a single optional argument of type .t, helped 'h'
::
++  one
  |=  t=arg-type:c
  ^-  json
  (args:cj ~[[t 'h' & |]])
++  parsed
  |=  text=@t
  ^-  json
  (need (de:json:html text))
::
++  test-each-argument-type-encodes-as-declared
  ;:  weld
    %+  expect-eq  !>((parsed '[{"type":"line","help":"h","optional":true}]'))
    !>((one %line))
    %+  expect-eq  !>((parsed '[{"type":"word","help":"h","optional":true}]'))
    !>((one %word))
    %+  expect-eq  !>((parsed '[{"type":"numb","help":"h","optional":true}]'))
    !>((one %numb))
    %+  expect-eq  !>((parsed '[{"type":"ship","help":"h","optional":true}]'))
    !>((one %ship))
    %+  expect-eq
      !>((parsed '[{"type":{"tell":"on"},"help":"h","optional":true}]'))
    !>((one tell+'on'))
    %+  expect-eq
      !>((parsed '[{"type":{"fork":[{"tell":"all"},"numb"]},"help":"h","optional":true}]'))
    !>((one fork+~[tell+'all' %numb]))
    %+  expect-eq
      !>  %-  parsed
          '''
          [ { "type": { "cmd": [
                { "name": "go", "description": "Go", "args": [] },
                { "name": "set", "description": "Set it",
                  "args": [ { "type": "word", "help": "value", "optional": false } ] }
              ] },
              "help": "h", "optional": true } ]
          '''
    !>((one cmd+~[[%go 'Go' 0 ~] [%set 'Set it' 0 ~[[%word 'value' | |]]]]))
  ==
::
++  test-no-arguments-encode-as-an-empty-array
  (expect-eq !>(`json`[%a ~]) !>((args:cj ~)))
::
++  test-arguments-keep-their-declared-order
  %+  expect-eq
    !>  %-  parsed
        '[{"type":"word","help":"name","optional":false},{"type":"line","help":"text","optional":false}]'
  !>((args:cj ~[[%word 'name' | |] [%line 'text' | |]]))
::  An optional argument is bracketed, a required one angle-bracketed
::  unless it is a fixed word, a choice lists its alternatives, and a
::  subcommand shows its own arguments
::
++  test-the-hint-reads-the-arguments
  ;:  weld
    (expect-eq !>('') !>((hint:cj ~)))
    (expect-eq !>('[on|off]') !>((hint:cj ~[[fork+~[tell+'on' tell+'off'] 'switch' & |]])))
    %+  expect-eq  !>('[provider] [all|page]')
    !>((hint:cj ~[[%word 'provider' & |] [fork+~[tell+'all' %numb] 'page' & |]]))
    (expect-eq !>('<name> <text>') !>((hint:cj ~[[%word 'name' | |] [%line 'text' | |]])))
    (expect-eq !>('confirm') !>((hint:cj ~[[tell+'confirm' 'apply' | |]])))
    %+  expect-eq  !>('[list|default [all [confirm]]|model or provider/model]')
    !>((hint:cj args:(snag 2 commands:c)))
  ==
::  A choice of more subcommands than a hint can list is summarised by its
::  help, as /work's nineteen are
::
++  test-the-hint-summarises-many-subcommands
  =/  many=(list command-entry:c)
    (turn (gulf 1 5) |=(i=@ud [(cat 3 's' (crip (a-co:co i))) 'S' 0 ~]))
  ;:  weld
    (expect-eq !>('[action]') !>((hint:cj ~[[fork+~[cmd+many %word] 'action' & |]])))
    %+  expect-eq  !>('<s1|s2|s3|s4>')
    !>((hint:cj ~[[cmd+(scag 4 many) 'action' | |]]))
    %+  expect-eq  !>('[action] [JSON for a Workspace action]')
    !>((hint:cj args:(snag 11 commands:c)))
  ==
::  a live argument says so, and any other leaves the key out
::
++  test-live
  ;:  weld
    %+  expect-eq
      !>((parsed '[{"type":"word","help":"h","optional":false,"live":true}]'))
    !>((args:cj ~[[%word 'h' | &]]))
    %+  expect-eq
      !>((parsed '[{"type":"word","help":"h","optional":false}]'))
    !>((args:cj ~[[%word 'h' | |]]))
  ==
::  each kind of value is typed as its argument, with its help when it
::  has one
::
++  test-values
  ;:  weld
    (expect-eq !>(`json`[%a ~]) !>((completions:cj ~)))
    %+  expect-eq
      !>  %-  parsed
          '''
          [ { "type": "word", "value": "claude", "help": "Claude" },
            { "type": "word", "value": "gpt" },
            { "type": "numb", "value": 42, "help": "answer" },
            { "type": "numb", "value": 7 },
            { "type": "ship", "value": "~sampel-palnet", "help": "a ship" },
            { "type": "ship", "value": "~zod" },
            { "type": "line", "value": "two words", "help": "a line" },
            { "type": "line", "value": "more words" } ]
          '''
    !>  %-  completions:cj
        :~  [[%word 'claude'] 'Claude']
            [[%word 'gpt'] '']
            [[%numb 42] 'answer']
            [[%numb 7] '']
            [[%ship ~sampel-palnet] 'a ship']
            [[%ship ~zod] '']
            [[%line 'two words'] 'a line']
            [[%line 'more words'] '']
        ==
  ==
::  +at: the declared argument a path names, among every command
::
++  at
  |=  [names=(list @tas) index=@ud]
  (addressed:cj commands:c names index)
::  a command's own argument
::
++  test-addressed
  ;:  weld
    (expect-eq !>(`[%word 'name' | &]) !>((at ~[%forget] 1)))
    (expect-eq !>(`[%word 'button token' & |]) !>((at ~[%allow] 2)))
  ==
::  a subcommand behind a choice, one level down and two
::
++  test-addressed-fork
  ;:  weld
    (expect-eq !>(`[%line 'task' & |]) !>((at ~[%work %task] 1)))
    (expect-eq !>(`[tell+'confirm' 'apply it' & |]) !>((at ~[%model %default %all] 1)))
  ==
::  an index outside the list, and a name nothing declares there
::
++  test-addressed-none
  ;:  weld
    (expect-eq !>(~) !>((at ~[%forget] 0)))
    (expect-eq !>(~) !>((at ~[%forget] 2)))
    (expect-eq !>(~) !>((at ~[%help] 1)))
    (expect-eq !>(~) !>((at ~[%nope] 1)))
    (expect-eq !>(~) !>((at ~[%model %nope] 1)))
    (expect-eq !>(~) !>((at ~[%forget %default] 1)))
    (expect-eq !>(~) !>((at ~ 1)))
  ==
--
