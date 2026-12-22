::  A local %harness-model request sets or clears one conversation's own
::  model as /model would there, and records nothing else. The head answers
::  on /model-edits/<id> in the request's own event.
/-  h=harness, *harness-store, renew=harness-oauth
/+  *test-agent, hl=harness, command=harness-command
/=  head  /app/harness
/=  dm  /tests-integration/harness-default-model
/=  hm  /tests-integration/harness-models
/=  pins  /tests-integration/harness-model-pins
|%
++  openai-url  'https://api.openai.com/v1/responses'
::  The request .edit of .sid, and the head's answer to it.
::
++  ask
  |=  [sid=@t edit=model-edit:h]
  =/  m  (mare ,[result=(each @t @t) cards=(list card)])
  ^-  form:m
  ;<  cards=(list card)  bind:m
    (do-poke %harness-model !>(`model-request:h`['r1' sid edit]))
  =/  answers
    %+  murn  cards
    |=  =card
    ^-  (unit (each @t @t))
    ?.  ?=([%give %fact * %noun *] card)  ~
    ?.  =(~[/model-edits/r1] paths.p.card)  ~
    `;;((each @t @t) q.q.cage.p.card)
  ;<  ~  bind:m  (ex-equal !>((lent answers)) !>(1))
  ?>  ?=(^ answers)
  (pure:m [i.answers cards])
++  log-of
  |=  sid=@t
  =/  m  (mare ,(list event:h))
  ^-  form:m
  ;<  saved=current-state  bind:m  get-state:dm
  (pure:m log:(~(got by sessions.saved) sid))
::  .edit of .sid is refused with .reason and leaves its log as it was.
::
++  ex-refused
  |=  [sid=@t edit=model-edit:h reason=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  before=(list event:h)  bind:m  (log-of sid)
  ;<  got=[result=(each @t @t) cards=(list card)]  bind:m  (ask sid edit)
  ;<  after=(list event:h)  bind:m  (log-of sid)
  ;<  ~  bind:m  (ex-equal !>(result.got) !>(`(each @t @t)`[%| reason]))
  ;<  ~  bind:m  (ex-equal !>((told:pins cards.got)) !>(|))
  (ex-equal !>(after) !>(before))
::  .own with zero data retention required.
::
++  private
  |=  own=session-config:h
  ^-  session-config:h
  own(zdr &)
::  .own pinned to OpenAI.
::
++  on-openai
  |=  own=session-config:h
  ^-  session-config:h
  own(model (bind model.own |=(s=model-settings:h s(url openai-url, fallbacks ~))))
::
++  test-a-set-pins-the-conversation-and-tells-the-hands
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm following:dm))
  ;<  before=(list event:h)  bind:m  (log-of 'fixture')
  ;<  got=[result=(each @t @t) cards=(list card)]  bind:m
    (ask 'fixture' [%set ['openrouter' 'chosen']])
  ;<  after=(list event:h)  bind:m  (log-of 'fixture')
  ;<  ~  bind:m
    %+  ex-equal  !>(result.got)
    !>(`(each @t @t)`[%& 'Model set to: openrouter / chosen'])
  ;<  ~  bind:m  (ex-equal !>((told:pins cards.got)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(?=([[%config-replaced *] *] after)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((slag 1 after)) !>(before))
  ;<  got=model-pins:h  bind:m  pins:pins
  %+  ex-equal  !>((~(get by pins.got) 'fixture'))
  !>(`(unit model-choice:h)``['openrouter' 'chosen'])
::
++  test-a-clear-unpins-the-conversation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm pinned:dm))
  ;<  got=[result=(each @t @t) cards=(list card)]  bind:m  (ask 'fixture' [%clear ~])
  ;<  ~  bind:m  (ex-equal !>(-.result.got) !>(%&))
  ;<  ~  bind:m  (ex-equal !>((told:pins cards.got)) !>(&))
  ;<  view=view:h  bind:m  (get-head:dm 'fixture')
  (ex-equal !>(model.own.view) !>(`(unit model-settings:h)`~))
::
++  test-a-provider-that-is-not-connected-is-refused-as-model-refuses-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm following:dm))
  %^  ex-refused  'fixture'  [%set ['openai' 'gpt-x']]
  %+  rap  3
  :~  'Connect this provider before selecting its model: openai. '
      'If this is an OpenRouter model ID copied from settings, send '
      '/model openrouter/openai/gpt-x'
  ==
::
++  test-tlon-default-is-refused-as-model-refuses-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm following:dm))
  %^  ex-refused  'fixture'  [%set ['basic' 'managed']]
  'Tlon Default uses the model selected by hosting.'
::
++  test-an-unknown-provider-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm following:dm))
  (ex-refused 'fixture' [%set ['mystery' 'gpt-x']] 'Unknown provider: mystery')
::
++  test-a-conversation-that-does-not-exist-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm following:dm))
  ;<  got=[result=(each @t @t) cards=(list card)]  bind:m
    (ask 'elsewhere' [%set ['openrouter' 'chosen']])
  ;<  ~  bind:m  (ex-equal !>(-.result.got) !>(%|))
  ;<  saved=current-state  bind:m  get-state:dm
  (ex-equal !>((~(has by sessions.saved) 'elsewhere')) !>(|))
::
::  With zero data retention required, a set off OpenRouter and a clear
::  to a default off OpenRouter are refused, as /model refuses them.
::
++  test-zero-data-retention-refuses-a-set-off-openrouter
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture:dm (private pinned:dm))
  ;<  ~  bind:m
    (setup:dm saved(provider-keys (~(put by provider-keys.saved) 'openai' 'fixture-openai')))
  ;<  before=(list event:h)  bind:m  (log-of 'fixture')
  ;<  got=[result=(each @t @t) cards=(list card)]  bind:m
    (ask 'fixture' [%set ['openai' 'gpt-x']])
  ;<  after=(list event:h)  bind:m  (log-of 'fixture')
  ?>  ?=(%| -.result.got)
  =/  prefix  zdr-refusal:command
  ;<  ~  bind:m
    (ex-equal !>((end [3 (met 3 prefix)] p.result.got)) !>(prefix))
  (ex-equal !>(after) !>(before))
::
++  test-zero-data-retention-refuses-a-clear-to-a-default-off-openrouter
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture:dm (private pinned:dm))
  ;<  ~  bind:m  (setup:dm saved(url.defaults openai-url))
  (ex-refused 'fixture' [%clear ~] zdr-refusal:command)
::
::  A thread follows its main conversation's model, so a clear in a thread
::  that requires zero data retention, under a main conversation pinned
::  off OpenRouter, is refused.
::
++  threaded
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness-tlon @ %main %thread %noun ~] path)
    `!>(`(unit @t)``'main')
  ((owned-by:hm ~nec) path)
++  test-a-clear-in-a-thread-under-a-main-conversation-off-openrouter-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture:dm following:dm)
  =.  sessions.saved
    %-  my
    :~  ['main' [~[[%config-replaced (on-openai pinned:dm)]] 0]]
        ['thread' [~[[%config-replaced (private pinned:dm)]] 0]]
    ==
  =.  bindings.hands.saved
    %-  my
    :~  ['main' ['tlon' 'dm/~bus' 'main' ~['~bus'] &]]
        ['thread' ['tlon' 'dm/~bus/~bus/~2026.9.1' 'thread' ~['~bus'] &]]
    ==
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0:dm)))
  ;<  ~  bind:m  (set-scry-gate threaded)
  ;<  *  bind:m  (do-load head `!>(saved))
  (ex-refused 'thread' [%clear ~] zdr-refusal:command)
::
++  test-a-change-to-the-model-it-has-records-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm pinned:dm))
  ;<  before=(list event:h)  bind:m  (log-of 'fixture')
  ;<  got=[result=(each @t @t) cards=(list card)]  bind:m
    (ask 'fixture' [%set ['openrouter' 'old']])
  ;<  after=(list event:h)  bind:m  (log-of 'fixture')
  ;<  ~  bind:m  (ex-equal !>(-.result.got) !>(%&))
  ;<  ~  bind:m  (ex-equal !>((told:pins cards.got)) !>(|))
  (ex-equal !>(after) !>(before))
::
::  A change while a turn waits on a tool leaves that turn on the model it
::  started with, and the next turn uses the new one.
::
++  test-a-change-during-a-turn-moves-the-next-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm pinned:dm))
  ;<  [first=http-card:renew second=http-card:renew next=http-card:renew]  bind:m
    %-  turn-around:dm
    (do-poke %harness-model !>(`model-request:h`['r1' 'fixture' [%set ['openrouter' 'moved']]]))
  ;<  ~  bind:m  (ex-equal !>((model-sent:dm first)) !>('old'))
  ;<  ~  bind:m  (ex-equal !>((model-sent:dm second)) !>('old'))
  (ex-equal !>((model-sent:dm next)) !>('moved'))
::
::  A failed turn stays failed, and the transcript gains nothing: the only
::  record is the settings.
::
++  test-a-change-records-only-the-settings-and-leaves-a-failed-turn-failed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup:dm (fixture:dm pinned:dm))
  ;<  sent=(list card)  bind:m  (do-send:dm 'Reply with hello')
  =/  request  (snag 0 (requests:dm sent))
  =/  refused=client-response:iris
    [%finished [400 ~] `['application/json' (as-octs:mimes:html '{"error":"bad"}')]]
  ;<  retried=(list card)  bind:m  (do-arvo wire.request [%iris %http-response refused])
  ::  The fallback fails too, and the turn ends failed.
  =/  fallback  (snag 0 (requests:dm retried))
  ;<  *  bind:m  (do-arvo wire.fallback [%iris %http-response refused])
  ;<  failed=(list event:h)  bind:m  (log-of 'fixture')
  ;<  ~  bind:m  (ex-equal !>(?=([[%llm-failed *] *] failed)) !>(&))
  ;<  before=(list event:h)  bind:m  (log-of 'fixture')
  ;<  failing=view:h  bind:m  (get-head:dm 'fixture')
  ;<  ~  bind:m  (ex-equal !>(?=(^ err.failing)) !>(&))
  ;<  *  bind:m  (ask 'fixture' [%set ['openrouter' 'moved']])
  ;<  after=(list event:h)  bind:m  (log-of 'fixture')
  ;<  still=view:h  bind:m  (get-head:dm 'fixture')
  ;<  ~  bind:m  (ex-equal !>(err.still) !>(err.failing))
  ;<  ~  bind:m  (ex-equal !>(cancelled.still) !>(cancelled.failing))
  ;<  ~  bind:m  (ex-equal !>(?=([[%config-replaced *] *] after)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((slag 1 after)) !>(before))
  %+  ex-equal  !>((transcript:hl after))
  !>((transcript:hl before))
--
