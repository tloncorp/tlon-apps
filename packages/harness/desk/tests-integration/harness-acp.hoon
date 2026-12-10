::  ACP admission and response ordering through the full head. Cards are
::  inspected through test-agent and never delivered to other agents.
/-  *harness-store, h=harness, ac=acp
/+  *test-agent, policy=harness-defaults, hl=harness, j=harness-workspace-json
/=  head  /app/harness
|%
++  t0  ~2026.10.1
::
++  fixture
  ^-  current-state
  =/  saved  *current-state
  saved(defaults builtin-config:policy, local-mcp-seen 1)
::  Loading opens the ACP subscription that the frames below arrive on.
::
++  setup
  |=  saved=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
::
++  do-update
  |=  =update:v1:ac
  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::  JSON-RPC frames sent to the connection, among the other cards.
::
++  frames
  |=  cards=(list card)
  ^-  (list json)
  %+  murn  cards
  |=  =card
  ^-  (unit json)
  ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
  =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
  =/  action  !<(action:v1:ac data)
  ?>  ?=(%send -.action)
  (de:json:html payload.action)
::
++  acknowledgements
  |=  cards=(list card)
  %+  skim  cards
  |=(=card ?=([%pass [%acp %ack ~] %agent * %poke %acp-action-1 *] card))
::
++  test-a-client-cannot-create-the-reserved-review-session
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup fixture)
  ;<  admitted=(list card)  bind:m
    %-  do-update
    :*  %messages  'fixture'  %agent
        :~  [1 t0 '{"jsonrpc":"2.0","id":1,"method":"session/new","params":{"name":"~proactive"}}']
        ==
    ==
  ;<  saved=current-state  bind:m  get-state
  =/  replies  (frames admitted)
  ?>  ?=([* ~] replies)
  ;<  ~  bind:m  (ex-equal !>(?=(^ (get:j i.replies 'error'))) !>(&))
  (ex-equal !>((~(has by sessions.saved) '~proactive')) !>(|))
::
++  test-a-preferences-write-during-a-hand-outage-preserves-the-owners-state
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  proactivity.saved
    %=  proactivity.saved
      owner  `~nec
      preferences  'Never raise venue quotes.'
      decisions  ~[[t0 %quiet 0v1 ~ 'Nothing new.' 0]]
    ==
  ;<  ~  bind:m  (setup saved)
  ;<  refused=(list card)  bind:m
    %-  do-update
    :*  %messages  'fixture'  %agent
        :~  :*  1  t0
                '{"jsonrpc":"2.0","id":1,"method":"harness/proactive/configure","params":{"preferences":"Bring venue quotes."}}'
            ==
        ==
    ==
  ;<  after=current-state  bind:m  get-state
  =/  replies  (frames refused)
  ?>  ?=([* ~] replies)
  ;<  ~  bind:m
    %+  ex-equal  !>((need (get:j (need (get:j i.replies 'error')) 'code')))
    !>(`json`[%n '-32603'])
  (ex-equal !>(proactivity.after) !>(proactivity.saved))
::
++  test-batch-admits-requests-in-order-and-ignores-replay
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =update:v1:ac
    :*  %messages  'fixture'  %agent
        :~  [1 t0 '{']
            [2 t0 '{"jsonrpc":"2.0","method":"session/new","params":{"name":"ignored"}}']
            :*  3  t0
                '{"jsonrpc":"2.0","id":1,"method":"session/new","params":{"name":"alpha"}}'
            ==
            [4 t0 '{"jsonrpc":"2.0","id":2,"method":"unknown"}']
            [5 t0 '{"jsonrpc":"2.0","id":3,"method":"session/list"}']
        ==
    ==
  ;<  ~                     bind:m  (setup fixture)
  ;<  admitted=(list card)  bind:m  (do-update update)
  ;<  saved=current-state         bind:m  get-state
  =/  replies  (frames admitted)
  ;<  ~                     bind:m  (ex-equal !>((lent replies)) !>(4))
  ;<  replayed=(list card)  bind:m  (do-update update)
  ;<  ~  bind:m  (ex-equal !>(~(wyt by sessions.saved)) !>(1))
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.saved) 'alpha')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((~(got by acp-through.saved) 'fixture')) !>(5))
  ;<  ~  bind:m  (ex-equal !>((lent (acknowledgements admitted))) !>(5))
  ;<  ~  bind:m  (ex-equal !>((need (get:j (snag 0 replies) 'id'))) !>(`json`[%n '1']))
  ;<  ~  bind:m
    %+  ex-equal
      !>((string:j (need (get:j (snag 0 replies) 'result')) 'sessionId'))
    !>('alpha')
  ;<  ~  bind:m
    (ex-equal !>((string:j (snag 1 replies) 'method')) !>('session/update'))
  ;<  ~  bind:m
    %+  ex-equal
      !>((need (get:j (need (get:j (snag 2 replies) 'error')) 'code')))
    !>(`json`[%n '-32601'])
  ;<  ~  bind:m  (ex-equal !>((need (get:j (snag 3 replies) 'id'))) !>(`json`[%n '3']))
  (ex-cards replayed ~)
::
++  test-cancel-notification-needs-no-id-and-null-id-gets-a-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =/  events=(list event:h)
    :~  [%llm-requested 0 %turn]
        [%input-admitted [%user 'Pending']]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'alpha' [events 1])
  =/  =update:v1:ac
    :*  %messages  'fixture'  %agent
        :~  :*  1  t0
                '{"jsonrpc":"2.0","method":"session/cancel","params":{"sessionId":"alpha"}}'
            ==
            [2 t0 '{"jsonrpc":"2.0","id":null,"method":"initialize"}']
        ==
    ==
  ;<  ~                      bind:m  (setup saved)
  ;<  cancelled=(list card)  bind:m  (do-update update)
  ;<  after=current-state          bind:m  get-state
  =/  replies  (frames cancelled)
  ;<  ~  bind:m  (ex-equal !>((lent replies)) !>(1))
  =/  view  (play:hl log:(~(got by sessions.after) 'alpha'))
  ;<  ~  bind:m  (ex-equal !>(?=(^ cancelled.view)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(pending.view) !>(~))
  ;<  ~  bind:m  (ex-equal !>((need (get:j (snag 0 replies) 'id'))) !>(`json`~))
  (ex-equal !>(?=(^ (get:j (snag 0 replies) 'result'))) !>(&))
::
::  Connection names starting with admin-- are reserved. On one that does
::  not decode, a request gets an error, a notification nothing, and a
::  cancellation cancels nothing.
::
++  test-reserved-connection-names-are-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =/  events=(list event:h)
    :~  [%llm-requested 0 %turn]
        [%input-admitted [%user 'Pending']]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'alpha' [events 1])
  =/  =update:v1:ac
    :*  %messages  'admin--client'  %agent
        :~  :*  1  t0
                '{"jsonrpc":"2.0","id":1,"method":"session/new","params":{"name":"beta"}}'
            ==
            [2 t0 '{"jsonrpc":"2.0","method":"session/new","params":{"name":"gamma"}}']
            :*  3  t0
                '{"jsonrpc":"2.0","method":"session/cancel","params":{"sessionId":"alpha"}}'
            ==
            :*  4  t0
                '{"jsonrpc":"2.0","id":2,"method":"session/cancel","params":{"sessionId":"alpha"}}'
            ==
        ==
    ==
  ;<  ~                     bind:m  (setup saved)
  ;<  refused=(list card)   bind:m  (do-update update)
  ;<  after=current-state         bind:m  get-state
  =/  replies  (frames refused)
  ;<  ~  bind:m  (ex-equal !>(sessions.after) !>(sessions.saved))
  ;<  ~  bind:m  (ex-equal !>((lent replies)) !>(2))
  ;<  ~  bind:m
    %+  ex-equal
      !>((turn replies |=(reply=json (need (get:j reply 'id')))))
    !>(`(list json)`~[[%n '1'] [%n '2']])
  %+  ex-equal
    !>  %+  turn  replies
        |=  reply=json
        (string:j (need (get:j reply 'error')) 'message')
  !>  ^-  (list @t)
      :~  'Connection names starting with admin-- are reserved'
          'Connection names starting with admin-- are reserved'
      ==
--
