/-  sc=steward-commands, hc=harness-command
/+  *test, tc=harness-tlon-commands
::  The list as %steward serves it: the app's contract with the owner's
::  clients reads the same file.
/*  fixture  %json  /tests/fixtures/commands/published/json
|%
::  The list as %steward's commands JSON encodes it: a hint left out when
::  it is empty, the arguments as given.
++  encoded
  ^-  json
  :-  %a
  %+  turn  published:tc
  |=  =command:v1:sc
  %-  pairs:enjs:format
  =/  fields=(list [@t json])
    :~  ['name' s+name.command]
        ['description' s+description.command]
        ['ownerOnly' b+owner-only.command]
        ['args' args.command]
        ['weight' (numb:enjs:format weight.command)]
    ==
  ?:  =('' hint.command)  fields
  [['hint' s+hint.command] fields]
::
++  test-the-published-list-matches-its-fixture
  (expect-eq !>(fixture) !>(encoded))
::
++  test-the-published-names-are-the-declared-names
  %+  expect-eq
    !>((turn commands:hc |=(command-entry:hc `@t`name)))
  !>((turn published:tc |=(command:v1:sc name)))
::
++  test-the-published-command-says-what-its-declaration-does
  %+  expect-eq
    !>((turn commands:hc |=(command-entry:hc help)))
  !>((turn published:tc |=(command:v1:sc description)))
::  A runtime command is the owner's alone when every form of it changes
::  the conversation. /work stays open: a DM partner keeps it under their
::  own Workspace permissions. The bare /model, /memory, /zdr and
::  /proactive only read. Every Tlon hand command is the owner's.
::
++  test-only-commands-that-always-change-the-conversation-are-owner-only
  %+  expect-eq
    !>  ^-  (list [@t ?])
        :~  ['help' |]  ['status' |]  ['model' |]  ['models' &]
            ['zdr' |]  ['context' |]  ['compact' &]  ['new' &]
            ['memory' |]  ['remember' &]  ['forget' &]  ['work' |]
            ['proactive' |]  ['stop' |]
            ['pending' &]  ['banned' &]  ['allow' &]  ['reject' &]
            ['ban' &]  ['unban' &]  ['revoke' &]  ['owner-listen' &]
        ==
  !>((turn published:tc |=(command:v1:sc [name owner-only])))
::  %steward refuses a whole list outside its v1 limits, so a declared
::  command it would refuse fails here first. This restates +co-valid and
::  +co-args-max in its app, which a unit test cannot import.
::
++  test-the-published-list-is-inside-the-limits-steward-checks
  =/  published  published:tc
  =/  names  (turn published |=(command:v1:sc name))
  %-  expect
  !>  ?&  (lte (lent published) 64)
          =((lent names) ~(wyt in (silt names)))
          %+  levy  published
          |=  =command:v1:sc
          ?&  (gte (met 3 name.command) 1)
              (lte (met 3 name.command) 32)
              ((sane %tas) name.command)
              (gte (met 3 description.command) 1)
              (lte (met 3 description.command) 256)
              (lte (met 3 hint.command) 256)
              (lte (met 3 (jam args.command)) 8.192)
              (lte weight.command 1.000)
          ==
      ==
--
