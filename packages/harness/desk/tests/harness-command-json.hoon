/-  c=harness-command
/+  *test, cj=harness-command-json
|%
::  +one: the JSON of a single optional argument of type .t, helped 'h'
::
++  one
  |=  t=arg-type:c
  ^-  json
  (args:cj ~[[t 'h' &]])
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
    !>((one cmd+~[[%go 'Go' 0 ~] [%set 'Set it' 0 ~[[%word 'value' |]]]]))
  ==
::
++  test-no-arguments-encode-as-an-empty-array
  (expect-eq !>(`json`[%a ~]) !>((args:cj ~)))
::
++  test-arguments-keep-their-declared-order
  %+  expect-eq
    !>  %-  parsed
        '[{"type":"word","help":"name","optional":false},{"type":"line","help":"text","optional":false}]'
  !>((args:cj ~[[%word 'name' |] [%line 'text' |]]))
::  An optional argument is bracketed, a required one angle-bracketed
::  unless it is a fixed word, a choice lists its alternatives, and a
::  subcommand shows its own arguments
::
++  test-the-hint-reads-the-arguments
  ;:  weld
    (expect-eq !>('') !>((hint:cj ~)))
    (expect-eq !>('[on|off]') !>((hint:cj ~[[fork+~[tell+'on' tell+'off'] 'switch' &]])))
    %+  expect-eq  !>('[provider] [all|page]')
    !>((hint:cj ~[[%word 'provider' &] [fork+~[tell+'all' %numb] 'page' &]]))
    (expect-eq !>('<name> <text>') !>((hint:cj ~[[%word 'name' |] [%line 'text' |]])))
    (expect-eq !>('confirm') !>((hint:cj ~[[tell+'confirm' 'apply' |]])))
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
    (expect-eq !>('[action]') !>((hint:cj ~[[fork+~[cmd+many %word] 'action' &]])))
    %+  expect-eq  !>('<s1|s2|s3|s4>')
    !>((hint:cj ~[[cmd+(scag 4 many) 'action' |]]))
    %+  expect-eq  !>('[action] [JSON for a Workspace action]')
    !>((hint:cj args:(snag 11 commands:c)))
  ==
--
