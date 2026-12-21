/-  sc=steward-commands
/+  *test, tc=harness-tlon-commands, cmd=harness-command, ask=harness-tlon-approval
::  The list as %steward serves it: the app's contract with the owner's
::  clients reads the same file.
/*  fixture  %json  /tests/fixtures/commands/published/json
|%
::  The fixture, field by field: only the four fields, and a hint left out
::  when it is empty, as %steward encodes it.
++  decoded
  ^-  commands:v1:sc
  %.  fixture
  %-  ar:dejs:format
  |=  jon=json
  ^-  command:v1:sc
  ?>  ?=(%o -.jon)
  =/  fields  p.jon
  ?>  %-  ~(all in ~(key by fields))
      |=(key=@t ?=(?(%name %description %hint %'ownerOnly') key))
  =/  hint  (~(get by fields) 'hint')
  ?>  |(?=(~ hint) !=(`s+'' hint))
  :*  (so:dejs:format (~(got by fields) 'name'))
      (so:dejs:format (~(got by fields) 'description'))
      ?~(hint '' (so:dejs:format u.hint))
      (bo:dejs:format (~(got by fields) 'ownerOnly'))
  ==
::
++  test-the-published-list-is-the-runtime-commands-then-the-orders
  =/  published  published:tc
  =/  runtime  (scag 12 published)
  =/  orders  (slag 12 published)
  ;:  weld
      %+  expect-eq
        !>  ^-  (list @t)
            :~  'help'  'status'  'model'  'models'  'context'  'compact'
                'new'  'memory'  'remember'  'forget'  'work'  'stop'
                'allow'  'reject'  'ban'  'pending'  'banned'  'unban'
                'revoke'  'owner-listen'
            ==
      !>((turn published |=(command:v1:sc name)))
      %+  expect-eq
        !>(listed:cmd)
      !>((turn runtime |=(command:v1:sc [name description hint])))
      %+  expect-eq
        !>((turn orders:ask |=([name=@tas args=@t *] [`@t`name args])))
      !>((turn orders |=(command:v1:sc [name hint])))
      (expect-eq !>('Unblock a ship') !>(description:(snag 17 published)))
      (expect-eq !>(decoded) !>(published))
  ==
::  A runtime command is the owner's alone when every form of it changes
::  the conversation. /work stays open: a DM partner keeps it under their
::  own Workspace permissions. The bare /model and /memory only read.
::
++  test-only-commands-that-always-change-the-conversation-are-owner-only
  =/  published  published:tc
  ;:  weld
      %+  expect-eq
        !>  ^-  (list [@t ?])
            :~  ['help' |]  ['status' |]  ['model' |]  ['models' &]
                ['context' |]  ['compact' &]  ['new' &]  ['memory' |]
                ['remember' &]  ['forget' &]  ['work' |]  ['stop' |]
            ==
      !>((turn (scag 12 published) |=(command:v1:sc [name owner-only])))
      %-  expect
      !>((levy (slag 12 published) |=(command:v1:sc owner-only)))
  ==
::  %steward refuses a whole list outside its v1 limits, so a command added
::  to either table that it would refuse fails here first. This restates
::  +co-valid in its app, which a unit test cannot import.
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
          ==
      ==
--
