::  Prompt-cache marks through the head's dispatch: what one request marks
::  reappears unchanged in the next request of its conversation.
/-  h=harness, *harness-store, renew=harness-oauth
/+  *test-agent, hl=harness, w=harness-provider-wire, policy=harness-defaults
/=  head  /app/harness
/=  hand  /tests-integration/harness-hand
/=  fixture  /tests/harness-provider-continuation
/=  cache  /tests/harness-prompt-cache
|%
++  native  native:fixture
++  router  router:fixture
::  The model requests among .cards, oldest first
::
++  sent
  |=  cards=(list card)
  ^-  (list [=wire url=@t body=json])
  %+  murn  cards
  |=  c=card
  ^-  (unit [=wire url=@t body=json])
  ?.  ?=([%pass [%llm *] %arvo %i %request *] c)  ~
  =/  http=http-card:renew  c
  `[wire.http url.request.http (need (de:json:html q:(need body.request.http)))]
++  request-of
  |=  cards=(list card)
  ^-  [=wire url=@t body=json]
  =/  requests  (sent cards)
  ?>  ?=(^ requests)
  i.requests
++  messages
  |=  body=json
  ^-  (list json)
  (listed:cache body 'messages')
++  holds
  |=  [body=json text=@t]
  ^-  ?
  ?=(^ (find (trip text) (trip (en:json:html body))))
::  A complete Messages answer of .text
::
++  native-answer
  |=  text=@t
  ^-  sign-arvo
  =/  body
    %+  rap  3
    :~  '{"type":"message","role":"assistant","content":[{"type":"text","text":"'
        text
        '"}],"stop_reason":"end_turn","usage":{"input_tokens":4,"output_tokens":2}}'
    ==
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
::  The fixture's signed thinking and its current_time call, as a stream
::
++  native-call
  ^-  sign-arvo
  :*  %iris  %http-response  %finished  [200 ~]
      `['text/event-stream' (as-octs:mimes:html native-stream:fixture)]
  ==
::  Whether .body is marked as the model it is sent to requires: marks for
::  an Anthropic model, none for any other
::
++  marked-for
  |=  [url=@t body=json]
  ^-  ?
  =/  model  (str:w body 'model')
  =/  anthropic
    ?|  =(native url)
        &(=(router url) =('anthropic/' (end [3 10] model)))
    ==
  =(anthropic (gth (marks:cache body) 0))
::  A local conversation, 'fixture', on .cfg after .log, newest first
::
++  local
  |=  [cfg=config:h log=(list event:h)]
  ^-  current-state
  =/  saved=current-state  *current-state
  %=  saved
    defaults  cfg
    local-mcp-seen  1
    provider-keys  (my ~[['anthropic' 'fixture-key'] ['openrouter' 'fixture-key']])
    sessions  (my ~[['fixture' [(snoc log [%config-replaced (pin:hl cfg)]) 0]]])
  ==
++  setup
  |=  saved=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.9.24)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
++  send
  |=  text=@t
  (do-poke %harness-action !>(`action:h`[%send 'fixture' text]))
++  cfg
  ^-  config:h
  =/  c  builtin-config:policy
  c(url native, model 'claude-sonnet-4-6', tools ~, key '')
::  One channel turn with a reference, recalled memory and the quiet line,
::  then, after midnight, the next turn with another reference and no quiet
::  line, the channel granted an MCP server when .server. The two requests.
::
++  midnight
  |=  server=?
  =/  m  (mare ,[one=[=wire url=@t body=json] two=[=wire url=@t body=json]])
  ^-  form:m
  =/  cfg  defaults:conversations:hand
  =.  cfg  cfg(url native, model 'claude-sonnet-4-6')
  =?  tools.cfg  server  (snoc tools.cfg [%mcp 'fixture'])
  =/  saved  owned:hand
  =?  mcp-servers.saved  server  (my ~[['fixture' ['Fixture' 'https://example.test/mcp' ~ &]]])
  =.  sessions.saved
    %+  ~(put by sessions.saved)  'room'
    (~(got by sessions:(chatted:hand cfg '~nec: The release is on Friday.' 'Noted.')) 'room')
  =.  provider-keys.saved  (~(put by provider-keys.saved) 'anthropic' 'fixture-key')
  ;<  ~  bind:m  (load:hand saved (context-scry:hand `window:hand))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0:hand ~h23.m55))))
  ;<  heard=(list card)  bind:m
    (hear:hand 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  =/  one  (request-of heard)
  ;<  *  bind:m  (do-arvo wire.one (native-answer 'See you.'))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0:hand ~d1.m5))))
  ;<  ~  bind:m  (set-scry-gate (context-scry:hand `later:hand))
  ;<  next=(list card)  bind:m  (hear:hand 'room' '~nec' '0v3' '~nec: what comes next?')
  (pure:m [one (request-of next)])
::  The second request of +midnight repeats the first's tools, system and
::  every message up to its history mark: nothing in that prefix changes
::  from turn to turn, at any layer, or the marks would only add cost.
::
++  test-the-marked-prefix-reappears-in-the-next-turn-after-midnight
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [one=[=wire url=@t body=json] two=[=wire url=@t body=json]]  bind:m  (midnight |)
  =/  earlier  (messages body.one)
  =/  later  (messages body.two)
  =/  boundary  (marked-at:cache earlier)
  ?>  ?=([@ ~] boundary)
  =/  prefix  +(i.boundary)
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (holds body.one window:hand)
              (holds body.one 'Prefer replies in haiku.')
              (holds body.one 'does not mention you')
              (holds body.two later:hand)
              (holds body.two window:hand)
          ==
    !>([& & & & |])
  ::  The turn's reference, memory and quiet line come after the mark.
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (holds [%a (scag prefix earlier)] window:hand)
              (holds [%a (scag prefix earlier)] 'Prefer replies in haiku.')
              (holds [%a (scag prefix earlier)] 'does not mention you')
          ==
    !>([| | |])
  ;<  ~  bind:m  (ex-equal !>((get:w body.one 'tools')) !>((get:w body.two 'tools')))
  ;<  ~  bind:m  (ex-equal !>((get:w body.one 'system')) !>((get:w body.two 'system')))
  ;<  ~  bind:m
    %+  ex-equal
      !>((unmarked:cache [%a (scag prefix earlier)]))
    !>((unmarked:cache [%a (scag prefix later)]))
  ::  The next turn's previous boundary is the first turn's mark.
  (ex-equal !>(`(list @ud)`~[i.boundary (add 2 i.boundary)]) !>((marked-at:cache later)))
::  With a server, each turn's reference carries the list, after the
::  history mark; the marks fall where they do without one, and the system
::  text is the same.
::
++  test-a-reference-with-a-server-list-keeps-the-history-marks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [one=[=wire url=@t body=json] two=[=wire url=@t body=json]]  bind:m  (midnight &)
  ;<  [bare=[=wire url=@t body=json] next=[=wire url=@t body=json]]  bind:m  (midnight |)
  =/  earlier  (messages body.one)
  =/  boundary  (marked-at:cache earlier)
  ?>  ?=([@ ~] boundary)
  =/  entry  '{\\"id\\":\\"fixture\\",\\"name\\":\\"Fixture\\"}'
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (holds body.one entry)
              (holds body.two entry)
              (holds [%a (scag +(i.boundary) earlier)] entry)
          ==
    !>([& & |])
  ;<  ~  bind:m  (ex-equal !>((get:w body.one 'system')) !>((get:w body.bare 'system')))
  %+  ex-equal
    !>([(marked-at:cache earlier) (marked-at:cache (messages body.two))])
  !>([(marked-at:cache (messages body.bare)) (marked-at:cache (messages body.next))])
::  Two turns of a local conversation, granted the fixture server when
::  .server
::
++  two-turns
  |=  server=?
  =/  m  (mare ,[one=json two=json])
  ^-  form:m
  =/  granted=config:h  cfg
  =?  tools.granted  server  ~[[%mcp 'fixture']]
  =/  saved  (local granted ~)
  =?  mcp-servers.saved  server  (my ~[['fixture' ['Fixture' 'https://example.test/mcp' ~ &]]])
  ;<  ~  bind:m  (setup saved)
  ;<  first=(list card)  bind:m  (send 'First?')
  =/  one  (request-of first)
  ;<  *  bind:m  (do-arvo wire.one (native-answer 'One.'))
  ;<  second=(list card)  bind:m  (send 'Second?')
  (pure:m [body.one body:(request-of second)])
::  A local conversation has no reference, so a server changes nothing in
::  its requests but the tools they offer.
::
++  test-a-server-without-a-reference-leaves-requests-unchanged
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [one=json two=json]  bind:m  (two-turns &)
  ;<  [bare-one=json bare-two=json]  bind:m  (two-turns |)
  %+  ex-equal
    !>([(untooled:cache one) (untooled:cache two)])
  !>([(untooled:cache bare-one) (untooled:cache bare-two)])
::  A tool step repeats the step before it and adds to it; a new user turn
::  then carries the signed continuation unmarked and repeats the turn.
::
++  test-tool-steps-and-the-next-turn-repeat-the-requests-before-them
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (local cfg ~))
  ;<  asked=(list card)  bind:m  (send 'What time is it?')
  =/  one  (request-of asked)
  ;<  called=(list card)  bind:m  (do-arvo wire.one native-call)
  =/  two  (request-of called)
  ;<  *  bind:m  (do-arvo wire.two (native-answer 'Done.'))
  ;<  thanked=(list card)  bind:m  (send 'Thanks.')
  =/  three  (request-of thanked)
  =/  step  (messages body.one)
  =/  tool  (messages body.two)
  =/  thanks  (messages body.three)
  =/  continuation  (listed:cache (snag 1 thanks) 'content')
  ;<  ~  bind:m  (ex-equal !>((get:w body.one 'system')) !>((get:w body.two 'system')))
  ;<  ~  bind:m  (ex-equal !>((get:w body.two 'system')) !>((get:w body.three 'system')))
  ;<  ~  bind:m  (ex-equal !>(step) !>((scag (lent step) tool)))
  ;<  ~  bind:m  (ex-equal !>(tool) !>((scag (lent tool) thanks)))
  ;<  ~  bind:m  (ex-equal !>(`(list @ud)`~[3]) !>((marked-at:cache thanks)))
  %+  ex-equal
    !>  :*  (lien continuation |=(b=json =('SIGNED' (str:w b 'signature'))))
            (lien continuation |=(b=json =('tool_use' (str:w b 'type'))))
        ==
  !>([& &])
::  An image is shown while its message is the latest; the next turn still
::  repeats every block up to the image turn's mark.
::
++  test-an-image-turn-leaves-the-prefix-before-its-mark-unchanged
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  log=(list event:h)
    :~  [%llm-completed 0 %stop [1 1] [%assistant 'Earlier.' ~]]
        [%llm-routed 0 cfg]
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Earlier?']]
    ==
  =/  saved  (local cfg log)
  =.  sessions.saved  (~(jab by sessions.saved) 'fixture' |=(=session:h session(next-req 1)))
  ;<  ~  bind:m  (setup saved)
  ;<  shown=(list card)  bind:m
    (send 'Look: [Image: https://storage.example.com/hotdog.png]')
  =/  one  (request-of shown)
  ;<  *  bind:m  (do-arvo wire.one (native-answer 'A hot dog.'))
  ;<  asked=(list card)  bind:m  (send 'And now?')
  =/  two  (request-of asked)
  =/  earlier  (messages body.one)
  =/  later  (messages body.two)
  =/  image  |=(b=json =('image' (str:w b 'type')))
  =/  blocks=(list json)
    (zing (turn later |=(b=json `(list json)`(listed:cache b 'content'))))
  ;<  ~  bind:m  (ex-equal !>(`(list @ud)`~[1]) !>((marked-at:cache earlier)))
  ;<  ~  bind:m  (ex-equal !>(`(list @ud)`~[1 3]) !>((marked-at:cache later)))
  ;<  ~  bind:m  (ex-equal !>((scag 2 earlier)) !>((scag 2 later)))
  %+  ex-equal
    !>  :*  (lien (listed:cache (rear earlier) 'content') image)
            (lien blocks image)
        ==
  !>([& |])
::  A fallback from an Anthropic model to another, and from another model
::  to an Anthropic one, then the next turn back on the conversation's own
::  model: each request is marked by the model it is sent to.
::
++  test-a-fallback-request-is-marked-by-the-model-it-is-sent-to
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg=config:h  cfg
  =/  away  cfg(fallbacks ~[['openrouter' 'backup']])
  =/  toward
    %=  cfg
      url  router
      model  'openai/gpt-5.6-luna'
      fallbacks  ~[['openrouter' 'anthropic/claude-sonnet-4.6']]
    ==
  ;<  ~  bind:m  (setup (local away ~))
  ;<  asked=(list card)  bind:m  (send 'Hi')
  =/  one  (request-of asked)
  ;<  failed=(list card)  bind:m  (do-arvo wire.one overloaded:hand)
  =/  two  (request-of failed)
  ;<  *  bind:m  (do-arvo wire.two (answer:hand 'Hello.' ~))
  ;<  back=(list card)  bind:m  (send 'Again')
  =/  five  (request-of back)
  ;<  ~  bind:m  (setup (local toward ~))
  ;<  routed=(list card)  bind:m  (send 'Hi')
  =/  three  (request-of routed)
  ;<  over=(list card)  bind:m  (do-arvo wire.three overloaded:hand)
  =/  four  (request-of over)
  ;<  *  bind:m  (do-arvo wire.four (answer:hand 'Hello.' ~))
  ;<  returned=(list card)  bind:m  (send 'Again')
  =/  six  (request-of returned)
  ;<  ~  bind:m
    %+  ex-equal
      !>  :~  [url.one (str:w body.one 'model')]  [url.two (str:w body.two 'model')]
              [url.five (str:w body.five 'model')]
              [url.three (str:w body.three 'model')]  [url.four (str:w body.four 'model')]
              [url.six (str:w body.six 'model')]
          ==
    !>  :~  [native 'claude-sonnet-4-6']  [router 'backup']  [native 'claude-sonnet-4-6']
            [router 'openai/gpt-5.6-luna']  [router 'anthropic/claude-sonnet-4.6']
            [router 'openai/gpt-5.6-luna']
        ==
  %+  ex-equal
    !>  :~  (marked-for url.one body.one)  (marked-for url.two body.two)
            (marked-for url.five body.five)
            (marked-for url.three body.three)  (marked-for url.four body.four)
            (marked-for url.six body.six)
            (gth (marks:cache body.one) 0)  (gth (marks:cache body.four) 0)
            (gth (marks:cache body.five) 0)
        ==
  !>(~[& & & & & & & & &])
--
