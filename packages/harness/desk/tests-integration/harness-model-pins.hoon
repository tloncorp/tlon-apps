::  The head names the default model and each pinned conversation's own at
::  /model-pins, and tells its hands on /hand-events when one of them
::  changes, whichever path changed it.
/-  h=harness, *harness-store
/+  *test-agent, hl=harness, hp=harness-provider
/=  head  /app/harness
/=  dm  /tests-integration/harness-default-model
/=  hm  /tests-integration/harness-models
|%
++  pins
  =/  m  (mare ,model-pins:h)
  ^-  form:m
  ;<  =cage  bind:m  (got-peek /x/model-pins)
  (pure:m !<(model-pins:h q.cage))
::  Whether .cards tell the hands that a model changed.
::
++  told
  |=  cards=(list card)
  ^-  ?
  %+  lien  cards
  |=  =card
  ?.  ?=([%give %fact * %noun *] card)  |
  &(=(~[/hand-events] paths.p.card) =(%models q.q.cage.p.card))
++  action
  |=  =action:h
  (do-poke %harness-action-1 !>(action))
::  .own on Tlon Default's route, with the model hosting picked.
::
++  on-basic
  |=  own=session-config:h
  ^-  session-config:h
  own(model (bind model.own |=(s=model-settings:h s(url basic-url:hp, model 'managed'))))
::  'fixture' follows the default; 'pinned' chose its own model, and
::  'basic' chose Tlon Default's.
::
++  three
  ^-  current-state
  =/  saved  (fixture:dm following:dm)
  %=  saved
      sessions
    %-  my
    :~  ['fixture' [~[[%config-replaced following:dm]] 0]]
        ['pinned' [~[[%config-replaced pinned:dm]] 0]]
        ['basic' [~[[%config-replaced (on-basic pinned:dm)]] 0]]
    ==
  ==
::
++  test-model-pins-names-the-default-and-each-pinned-conversations-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm three)
  ;<  got=model-pins:h  bind:m  pins
  ;<  ~  bind:m  (ex-equal !>(default.got) !>(`model-choice:h`['openrouter' 'first']))
  %+  ex-equal  !>(pins.got)
  !>  %-  ~(gas by *(map session-id:h model-choice:h))
      :~  ['pinned' ['openrouter' 'old']]
          ['basic' ['basic' 'managed']]
      ==
::
++  test-model-pins-names-a-tlon-default-default-basic
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture:dm following:dm)
  ;<  ~  bind:m  (setup:dm saved(url.defaults basic-url:hp, model.defaults 'managed'))
  ;<  got=model-pins:h  bind:m  pins
  ;<  ~  bind:m  (ex-equal !>(default.got) !>(`model-choice:h`['basic' 'managed']))
  (ex-equal !>(pins.got) !>(`(map session-id:h model-choice:h)`~))
::
++  test-a-model-command-tells-the-hands
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm following:dm))
  ;<  cards=(list card)  bind:m  (do-send:dm '/model chosen')
  ;<  ~  bind:m  (ex-equal !>((told cards)) !>(&))
  ;<  got=model-pins:h  bind:m  pins
  (ex-equal !>((~(get by pins.got) 'fixture')) !>(`(unit model-choice:h)``['openrouter' 'chosen']))
::
++  test-a-catalog-verdict-tells-the-hands
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  text  '/model openrouter/openai/gpt-5.6-luna'
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  got=[reply=@t saved=current-state cards=(list card)]  bind:m
    %:  checking:hm  'source'  'alice'  text  router-catalog:hm
      (catalog-of:hm ~['openai/gpt-5.6-luna'])
    ==
  (ex-equal !>((told cards.got)) !>(&))
::
++  test-a-reset-tells-the-hands
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm pinned:dm))
  ;<  cards=(list card)  bind:m  (do-send:dm '/model default all confirm')
  ;<  ~  bind:m  (ex-equal !>((told cards)) !>(&))
  ;<  got=model-pins:h  bind:m  pins
  (ex-equal !>(pins.got) !>(`(map session-id:h model-choice:h)`~))
::
++  test-a-default-change-tells-the-hands
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm following:dm))
  ;<  cards=(list card)  bind:m  set-defaults:dm
  (ex-equal !>((told cards)) !>(&))
::
++  test-a-new-pinned-conversation-tells-the-hands-and-an-unpinned-one-does-not
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm following:dm))
  ;<  unpinned=(list card)  bind:m  (action [%new 'plain' following:dm])
  ;<  ~  bind:m  (ex-equal !>((told unpinned)) !>(|))
  ;<  pinned=(list card)  bind:m  (action [%new 'chosen' pinned:dm])
  (ex-equal !>((told pinned)) !>(&))
::
++  test-deleting-a-pinned-conversation-tells-the-hands
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm pinned:dm))
  ;<  cards=(list card)  bind:m  (action [%delete 'fixture'])
  ;<  ~  bind:m  (ex-equal !>((told cards)) !>(&))
  ;<  got=model-pins:h  bind:m  pins
  (ex-equal !>(pins.got) !>(`(map session-id:h model-choice:h)`~))
::
++  test-an-ordinary-turn-tells-the-hands-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm pinned:dm))
  ;<  sent=(list card)  bind:m  (do-send:dm 'Reply with hello')
  ;<  ~  bind:m  (ex-equal !>((told sent)) !>(|))
  =/  request  (snag 0 (requests:dm sent))
  ;<  answered=(list card)  bind:m
    (do-arvo wire.request [%iris %http-response answers:dm])
  (ex-equal !>((told answered)) !>(|))
::
++  test-loading-tells-the-hands-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0:dm)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  cards=(list card)  bind:m  (do-load head `!>(three))
  (ex-equal !>((told cards)) !>(|))
--
