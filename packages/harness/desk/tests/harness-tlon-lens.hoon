/-  t=harness-tlon, hh=harness-hand
/+  *test, lens=harness-tlon-lens, migration=harness-tlon-migrate, clock=harness-tlon-clock
|%
++  field
  |=  [value=json key=@t]
  ^-  json
  ?>  ?=(%o -.value)
  (~(got by p.value) key)
::
++  test-owner-envelope-retains-the-shared-run-content
  =/  base  (pairs:enjs:format ~[['lensId' %s '0v1'] ['context' %s 'private context']])
  =/  =observation:hh  ['binding' 'event' '~bud' 'Question' ~2026.10.2 %completed]
  =/  envelope  (payload:lens ~nec base [%dm ~bud ~] observation ~2026.10.2)
  =/  report  (field envelope 'lens')
  ;:  weld
      (expect-eq !>(`json`[%n '1']) !>((field envelope 'schemaVersion')))
      (expect-eq !>(`json`[%s 'private context']) !>((field report 'context')))
      (expect-eq !>(`json`[%s 'dm']) !>((field report 'chatType')))
      (expect-eq !>(`json`[%s '~bud']) !>((field (field report 'triggerDetails') 'conversationId')))
  ==
::
::  A run the owner rule alone let in is reported as owner-listen; any
::  other channel run, a reaction's and a DM's keep their kind and trigger.
::
++  test-an-owner-listen-run-is-reported-as-owner-listen
  =/  base  (pairs:enjs:format ~[['lensId' %s '0v1']])
  =/  to=destination:t  [%channel [%chat ~nec %test] ~]
  =/  seen
    |=  [to=destination:t event=@t]
    ^-  [@t @t @t]
    =/  report
      %-  field  :_  'lens'
      %:  payload:lens  ~nec  base  to
        ['binding' event '~bud' 'Question' ~2026.10.2 %completed]
        ~2026.10.2
      ==
    =/  trigger  (field report 'trigger')
    =/  run-kind  (field report 'runKind')
    =/  type  (field (field report 'triggerDetails') 'type')
    ?>  &(?=(%s -.trigger) ?=(%s -.run-kind) ?=(%s -.type))
    [p.run-kind p.trigger p.type]
  ;:  weld
      %+  expect-eq  !>(['owner_listen' 'owner-listen' 'owner-listen'])
      !>((seen to 'unaddressed/owner/event'))
      %+  expect-eq  !>(['conversation' 'unknown' 'unknown'])
      !>((seen to 'unaddressed/event'))
      %+  expect-eq  !>(['conversation' 'unknown' 'unknown'])
      !>((seen to 'unaddressed/reaction/0v1'))
      %+  expect-eq  !>(['conversation' 'dm' 'dm'])
      !>((seen [%dm ~bud ~] 'event'))
  ==
::
::  A delivered reply is an output keyed as Messenger keys the post, by the
::  bot ship and the @ud of its send stamp; an undelivered one is none.
::
++  test-a-delivered-dm-reply-is-an-output-keyed-by-its-send-stamp
  =/  delivery
    %-  pairs:enjs:format
    :~  ['status' %s 'delivered']
        ['messageId' %s '~nec/~2026.10.2..00.00.05']
    ==
  =/  base
    %-  pairs:enjs:format
    :~  ['lensId' %s '0v1']
        ['reply' %s 'Answer']
        ['delivery' delivery]
    ==
  =/  =observation:hh  ['binding' 'event' '~bud' 'Question' ~2026.10.2 %completed]
  =/  report  (field (payload:lens ~nec base [%dm ~bud ~] observation ~2026.10.2) 'lens')
  =/  outputs  (field report 'outputs')
  ?>  ?=([%a ^ ~] outputs)
  =/  output  i.p.outputs
  =/  unsent
    %-  pairs:enjs:format
    :~  ['lensId' %s '0v1']
        :-  'delivery'
        %-  pairs:enjs:format
        ~[['status' %s 'abandoned'] ['messageId' %s 'no-reply']]
    ==
  =/  none  (field (payload:lens ~nec unsent [%dm ~bud ~] observation ~2026.10.2) 'lens')
  ;:  weld
      %+  expect-eq
        !>(`json`[%s (rap 3 '~nec/' (scot %ud ~2026.10.2..00.00.05) ~)])
      !>((field output 'messageId'))
      (expect-eq !>(`json`[%s '~bud']) !>((field output 'conversationId')))
      (expect-eq !>(`json`[%s 'dm']) !>((field output 'kind')))
      (expect-eq !>(`json`[%s 'Answer']) !>((field output 'preview')))
      (expect-eq !>(`json`[%a ~]) !>((field none 'outputs')))
  ==
::
::  A channel reply is delivered when the host confirms it, under the
::  channel's address and the host's stamp, which keys the post.
::
++  test-a-confirmed-channel-reply-is-an-output-keyed-by-its-host-stamp
  =/  delivery
    %-  pairs:enjs:format
    :~  ['status' %s 'delivered']
        ['messageId' %s 'chat/~bud/general/~2026.10.2..00.00.07']
    ==
  =/  base
    %-  pairs:enjs:format
    :~  ['lensId' %s '0v1']
        ['reply' %s 'Answer']
        ['delivery' delivery]
    ==
  =/  =observation:hh  ['binding' 'event' '~bud' 'Question' ~2026.10.2 %completed]
  =/  to=destination:t  [%channel [%chat ~bud %general] ~]
  =/  outputs  (field (field (payload:lens ~nec base to observation ~2026.10.2) 'lens') 'outputs')
  ?>  ?=([%a ^ ~] outputs)
  ;:  weld
      %+  expect-eq
        !>(`json`[%s (rap 3 '~nec/' (scot %ud ~2026.10.2..00.00.07) ~)])
      !>((field i.p.outputs 'messageId'))
      (expect-eq !>(`json`[%s 'channel']) !>((field i.p.outputs 'kind')))
  ==
::
++  test-pointer-contains-only-identity-and-preserves-work-controls
  =/  encoded  (pointer:lens ~nec 0v1 `'[{"type":"tlon-a2ui","version":1}]')
  =/  parsed  (need (de:json:html encoded))
  ?>  ?=([%a [* * ~]] parsed)
  =/  pointer  i.p.parsed
  ?>  ?=(%o -.pointer)
  ;:  weld
      (expect-eq !>(`json`[%s 'tlon-context-lens']) !>((field pointer 'type')))
      (expect-eq !>(`json`[%s '0v1']) !>((field pointer 'lensId')))
      (expect-eq !>(`json`[%s '~nec']) !>((field pointer 'botShip')))
      (expect-eq !>(4) !>(~(wyt by p.pointer)))
      (expect-eq !>(`json`[%s 'tlon-a2ui']) !>((field i.t.p.parsed 'type')))
  ==
::
++  test-state-migration-preserves-policy-and-delivery-with-sync-off
  =/  saved  *state-1:migration
  =.  policy.saved  [& `~bud ~ %mentions ~ ~]
  =.  deliveries.saved  (my ~[[0v1 `delivery-10:migration`[2 %send %uncertain 'external']]])
  =/  current  (load:migration !>(saved))
  ;:  weld
      %+  expect-eq  !>(policy.saved)
      !>([enabled owner trusted response allowed channels]:policy.current)
      (expect-eq !>((my ~[[0v1 `delivery:t`[2 %send %uncertain 'external' ~]]])) !>(deliveries.current))
      (expect !>(!enabled.lens.current))
      (expect-eq !>(current) !>((load:migration !>(current))))
  ==
::
++  test-sync-recovery-has-a-bounded-maintenance-deadline
  =/  state  *state-14:t
  =.  policy.state  [& `~bud ~ %mentions ~ ~ ~ ~ & ~ ~]
  =.  watching.state  &
  =.  lens.state  [& `~bud ~2026.10.1 ~ '']
  =.  records.lens.state
    (my ~[[0v1 `lens-record:t`['sid' 0v1 0v1 ~ | %sending 1 `~2026.10.2..00.00.30]]])
  ;:  weld
      (expect-eq !>(`(unit @da)`[~ ~2026.10.2..00.00.30]) !>((deadline:clock ~2026.10.2 state)))
      %+  expect-eq
        !>(`(unit @da)`~)
      !>((deadline:clock ~2026.10.2 state(lens lens.state(enabled |))))
  ==
--
