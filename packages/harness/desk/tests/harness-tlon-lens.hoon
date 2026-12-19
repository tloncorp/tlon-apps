/-  t=harness-tlon, hh=harness-hand, h=harness
/+  providers=harness-fleet-providers, policy=harness-defaults
/+  timer=harness-schedule, hand=harness-hand
/+  *test, lens=harness-tlon-lens, fleet=harness-fleet-lens, migration=harness-tlon-migrate, clock=harness-tlon-clock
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
++  test-run-provider-is-bounded-by-the-attempt-and-never-exports-credentials
  =/  base  builtin-config:policy
  =/  quill  (choose:providers base ~ 'claude-code' 'claude-sonnet' |)
  =/  wayne  (choose:providers base ~ 'xai-device' 'grok-4' |)
  =/  scout  (choose:providers base ~ 'openai-device' 'gpt-x' |)
  =/  latest  wayne(key 'private', headers ~[['X-Example' 'private']])
  =/  log=(list event:h)
    :~  [%llm-requested 4 %turn]
        [%llm-routed 3 latest]
        [%llm-routed 2 quill]
        [%llm-routed 1 scout]
    ==
  =/  short  (recorded-route:fleet 2 log)
  =/  safe  (pairs:enjs:format ~[['provider' %s 'xai-device'] ['model' %s 'grok-4']])
  =/  foreign  scout(url 'https://example.invalid/chat')
  %-  expect
  !>  ?&  =(~ (recorded-route:fleet 0 log))
          =(~ (recorded-route:fleet 1 log))
          =(safe short)
          =(short (recorded-route:fleet 4 log))
          =([%s 'claude-code'] (field (recorded-route:fleet 2 (slag 2 log)) 'provider'))
          =([%s 'openai-device'] (field (recorded-route:fleet 1 (slag 3 log)) 'provider'))
          =(~ (recorded-route:fleet 1 ~[[%llm-routed 5 foreign]]))
      ==
::
++  test-local-command-cards-do-not-displace-or-borrow-model-runs
  =/  input  *admitted-input:h
  =/  history=(list event:h)
    :~  [%command-completed 0vd 'status' 'ready']
        [%input-received input(id 0vd)]
        [%llm-requested 2 %turn]  [%input-received input(id 0vc)]
        [%command-completed 0vb 'work' 'Field notes']
        [%memory-set 'label' `'Sample']  [%input-received input(id 0vb)]
        [%llm-requested 1 %turn]  [%input-received input(id 0va)]
    ==
  =/  all  (frames:fleet ~ history ~)
  ?>  ?=([^ ^ ~] all)
  %-  expect
  !>  ?&  =([0vc 0va] [id.i.all id.i.t.all])
          =(2 size.span.i.all)
          =(2 size.span.i.t.all)
          =((slag 7 history) end.span.i.t.all)
          =(~ (frames:fleet ~ history `0vb))
          =(~ (frames:fleet ~ history `0vd))
          =(~[i.t.all] (frames:fleet ~ history `0va))
      ==
++  test-clock-retries-get-separate-immutable-frames
  =/  sid=@t  'schedule-0v1'
  =/  input  *admitted-input:h
  =.  id.input  0va
  =/  second  (input-id:hand sid (retry-event:timer id.input))
  =/  third  (input-id:hand sid (retry-event:timer second))
  =/  history=(list event:h)
    :~  [%llm-requested 3 %turn]  [%retried ~]
        [%llm-failed 2 'no']  [%llm-requested 2 %turn]  [%retried ~]
        [%llm-failed 1 'no']  [%llm-requested 1 %turn]  [%input-received input]
    ==
  =/  all  (frames:fleet `sid history ~)
  ?>  ?=([^ ^ ^ ~] all)
  %-  expect
  !>  ?&  =([third second id.input] [id.i.all id.i.t.all id.i.t.t.all])
          =(2 size.span.i.all)
          =(3 size.span.i.t.all)
          =(3 size.span.i.t.t.all)
          =((slag 2 history) end.span.i.t.all)
          =((slag 5 history) end.span.i.t.t.all)
          =(~[i.t.all] (frames:fleet `sid history `second))
          =(~ (frames:fleet `'schedule-0v2' history `second))
          =(~ (frames:fleet ~ history `third))
          =(~ (frames:fleet `sid [[%context-reset ~] history] `second))
      ==
++  test-a-slower-moon-remains-visible-after-a-full-page-of-replies
  =/  rows=(list row:fleet)
    %+  turn  (gulf 1 29)
    |=(n=@u [`@da``@`n `@uv``@`n | `json`[%s 'past']])
  =/  active=row:fleet  [`@da``@`0 0v0 & [%s 'running']]
  =/  out  (page:fleet (snoc rows active))
  ?>  ?=([%a ^] out)
  %-  expect
  !>  &(=(24 (lent p.out)) =([%s 'running'] i.p.out))
++  test-native-post-navigation-has-no-invented-targets
  =/  base  (pairs:enjs:format ~[['lensId' %s 'virtual-0v1'] ['botShip' %s '~nec']])
  =/  key
    |=  [to=destination:t event=@t]
    =/  obs=observation:hh  ['binding' event '~bud' 'Question' ~2026.10.2 %completed]
    =/  report  (field (payload:lens ~nec base to obs ~2026.10.2) 'lens')
    (field (field report 'triggerDetails') 'messageId')
  =/  chat=destination:t  [%channel [%chat ~nec %test] ~]
  =/  stamp=json  [%s (scot %ud ~2026.10.2)]
  %-  expect
  !>  ?&  =(stamp (key [%dm ~nec ~] '~bud/~2026.10.2'))
          =(stamp (key chat 'unaddressed/owner/channel-0v1/~2026.10.2'))
          =(stamp (key chat 'guest-channel-0v1/~2026.10.2'))
          =([%s ''] (key chat 'channel-0v1'))
          =([%s ''] (key chat 'channel-signed-0v1'))
          =([%s ''] (key chat 'reaction/~2026.10.2'))
      ==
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
