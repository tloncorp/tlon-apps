::  Both MCP transports project catalogs before recording model-visible receipts.
::  A turn with a hand's reference lists the servers its speaker may use
::  with it; a small catalog's tools come back as definitions.
/-  h=harness, *harness-store, adapter=harness-adapter, hh=harness-hand,
    renew=harness-oauth
/+  *test-agent, policy=harness-defaults, hl=harness, w=harness-provider-wire, mcp=harness-mcp,
    hp=harness-provider
/=  head  /app/harness
/=  fixture  /tests/harness-mcp-discovery
/=  hand  /tests-integration/harness-hand
/=  sched  /tests-integration/harness-schedule
|%
::  Load saved state with src as given; every scry answers %.n, as the old
::  sandbox did.
::
++  setup
  |=  [src=ship saved=current-state]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src src, now ~2026.9.25)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::
::  Each name is asked of a freshly loaded agent.
::
++  test-peer-discovery-is-paged-and-does-not-create-transcript-events
  %-  zing
  %+  turn  `(list @t)`~['' 'read_skill' 'harness_admin']
  |=(name=@t (eval-mare (peer-discovery name)))
++  peer-discovery
  |=  name=@t
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved=current-state  *current-state
  =.  saved  saved(local-mcp-seen 1, peers (my ~[[~nec [~[%skills] ~ 0 ~]]]))
  ;<  ~  bind:m  (setup ~nec saved)
  =/  args  (en:json:html (pairs:enjs:format ~[['name' %s name]]))
  ;<  response=(list card)  bind:m
    (do-poke %harness-rpc-0 !>(`peer-rpc:h`[%tools 0v1 args]))
  ;<  stored=current-state  bind:m  get-state
  =/  replies
    %+  murn
      response
    |=  c=card
    ?:(?=([%pass * %agent * %poke %harness-rpc-0 *] c) `!<(peer-rpc:h +127.c) ~)
  =/  reply  (snag 0 replies)
  ?>  ?=(%result -.reply)
  ?>  ?=(%& -.result.reply)
  =/  catalog  (need (de:json:html p.result.reply))
  =/  rows  (need (get:w catalog 'tools'))
  ?>  ?=(%a -.rows)
  =/  correct
    ?:  =('' name)
      (levy p.rows |=(row=json =(~ (get:w row 'inputSchema'))))
    ?:  =('harness_admin' name)  =(~ p.rows)
    &(=(1 (lent p.rows)) ?=(^ (get:w (snag 0 p.rows) 'inputSchema')))
  ;<  ~  bind:m  (ex-equal !>(sessions.stored) !>(sessions.saved))
  (ex-equal !>(correct) !>(&))
++  test-tool-transports-preserve-results-and-page-discovery
  ^-  tang
  %-  zing
  %+  turn
    ^-  (list [? @t])
    :~  [& '']  [& 'tool-44']  [| '']  [| 'tool-44']  [& 'large']  [| 'large']  [& 'schema']
        [| 'schema']  [| 'peer']
    ==
  |=  [local=? name=@t]
  (eval-mare (exchange local name))
::  The mcp-proxy response subscription a saved local call is waiting on.
::
++  local-sub
  |=  [sid=@t generation=@ud call-id=@t]
  =/  m  (mare ,~)
  ^-  form:m
  =/  =wire  /local-mcp/[sid]/(scot %ud generation)/[call-id]
  =/  request-id=@ta  (cat 3 'harness-' (scot %uv (sham [sid generation call-id])))
  %-  jab-bowl
  |=  b=bowl
  b(wex (~(put by wex.b) [wire ~zod %mcp-proxy] [& /http-response/[request-id]]))
++  exchange
  |=  [local=? name=@t]
  =/  m  (mare ,~)
  ^-  form:m
  =/  peer=?  =('peer' name)
  =/  cfg  builtin-config:policy
  =.  cfg
    %=  cfg  key  'fixture-key'  url  'https://example.test/v1/chat/completions'  tools
        ~[[%mcp 'fixture']]
    ==
  =?  cfg  peer  cfg(tools ~[%peers])
  =/  server=mcp-server:h  ['Fixture' 'https://example.test/mcp' ~ &]
  =/  large=?  |(peer =('large' name) =('schema' name))
  =/  tool  ?:(&(large !=('schema' name)) 'call_mcp_tool' 'describe_mcp_tool')
  =?  tool  peer  'call_peer_tool'
  =/  args  (en:json:html (pairs:enjs:format ~[['server' %s 'fixture'] ['name' %s name]]))
  =?  args  peer  '{"ship":"~nec","name":"read_skill","arguments":{}}'
  =/  log=(list event:h)
    :~  [%tool-requested-2 1 'call' tool]
        [%llm-completed 0 %tool-calls [1 1] [%assistant '' ~[['call' tool args]]]]
        [%llm-requested 0 %turn]
        [%input-admitted [%user 'Find a tool.']]
        [%config-replaced (pin:hl cfg)]
    ==
  =/  raw  (en:json:html (source:fixture 45 ''))
  =?  raw  =('schema' name)
    =/  def  (put:w (tool:fixture 0) 'name' [%s 'schema'])
    =.  def  (put:w def 'description' [%s (rap 3 (reap 60.000 'x'))])
    %-  en:json:html
    (pairs:enjs:format ~[['id' %n '1'] ['result' (pairs:enjs:format ~[['tools' %a ~[def]]])]])
  =/  saved=current-state  *current-state
  =.  saved
    %=  saved  defaults  cfg  local-mcp-seen  1  mcp-servers  (my ~[['fixture' server]])  sessions
        (my ~[['fixture' [log 1]]])
    ==
  =?  saved  peer
    saved(peers (my ~[[~nec [~[%skills] ~ 0 ~]]]), asks (my ~[[0v1 ['fixture' 'call' ~nec]]]))
  =?  saved  local
    saved(local-mcp (my ~[[['fixture' 'call'] [1 'fixture' (sham server) 200 raw]]]))
  ;<  ~  bind:m  (setup ?:(peer ~nec ~zod) saved)
  ;<  *  bind:m
    ?:  peer
      (do-poke %harness-rpc-0 !>(`peer-rpc:h`[%result 0v1 [%& raw]]))
    ?:  local
      ;<  ~  bind:(mare ,(list card))  (local-sub 'fixture' 1 'call')
      (do-agent /local-mcp/fixture/1/call [~zod %mcp-proxy] [%kick ~])
    =/  response=client-response:iris
      [%finished [200 ~] `['application/json' (as-octs:mimes:html raw)]]
    (do-arvo /tool-2/fixture/1/call [%iris %http-response response])
  ;<  retained=current-state  bind:m  get-state
  =/  view  (play:hl log:(~(got by sessions.retained) 'fixture'))
  =/  receipt  (rear items.view)
  ?>  ?=(%tool -.receipt)
  ?:  large
    =/  expected  (cat 3 'HTTP 200\0a\0a' raw)
    =?  expected  =('schema' name)  (receipt:mcp args expected)
    =?  expected  peer  raw
    ;<  ~  bind:m  (ex-equal !>((gth (met 3 body.receipt) 48.000)) !>(&))
    ;<  ~  bind:m  (ex-equal !>(body.receipt) !>(expected))
    (ex-equal !>(~(wyt by local-mcp.retained)) !>(0))
  =/  rpc  (need (de:json:html (rsh 3^10 body.receipt)))
  =/  result  (need (get:w rpc 'result'))
  =/  tools  (need (get:w result 'tools'))
  ?>  ?=(%a -.tools)
  ;<  ~  bind:m  (ex-equal !>((lent p.tools)) !>(?:(=('' name) 45 1)))
  ;<  ~  bind:m  (ex-equal !>((str:w (rear p.tools) 'name')) !>('tool-44'))
  ;<  ~  bind:m
    (ex-equal !>(?=(^ (get:w (rear p.tools) 'inputSchema'))) !>(!=('' name)))
  (ex-equal !>(~(wyt by local-mcp.retained)) !>(0))
::  The shared channel of +conversations:hand and ~bus's DM, granted every
::  server of +servers:fixture. ~nec, the owner, has no ceiling; ~bus may use
::  the notes server and the disabled one; anyone else no server.
::
++  channel
  ^-  current-state
  =/  saved  conversations:hand
  =/  cfg  defaults.saved
  =.  tools.cfg  (weld tools.cfg owner-grants:fixture)
  =.  mcp-servers.saved  servers:fixture
  =/  idle=(list event:h)  ~[[%config-replaced (pin:hl cfg)]]
  =.  sessions.saved  (~(put by (~(put by sessions.saved) 'room' [idle 1])) 'dm' [idle 1])
  saved
++  posts  'Recent public channel activity, oldest first. posts-marker'
::  +speaker-scry, with .reference as the hand's reference for each input
::
++  reference-scry
  |=  reference=(unit @t)
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness-tlon @ %context @ @ @ @ %noun ~] path)  `!>(reference)
  (speaker-scry path)
++  speaker-scry
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?.  ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] parts)  (settings-scry:hand path)
  =/  who  i.t.t.t.t.t.t.parts
  =/  ceiling=(unit (list tool-grant:h))
    ?:  =('~nec' who)  ~
    ?:  =('~bus' who)  `guest-grants:fixture
    `~[%tlon]
  `!>(`hand-authority:adapter`[& ceiling])
::  The body of the first model request .who's message in the channel
::  makes, with the channel's posts as its reference
::
++  first-request
  |=  who=@t
  =/  m  (mare ,@t)
  ^-  form:m
  ;<  ~  bind:m  (load:hand channel (reference-scry `posts))
  ;<  heard=(list card)  bind:m  (hear:hand 'room' who 'ask' 'What is planned?')
  =/  sent  (model-requests:hand heard)
  ?>  ?=(^ sent)
  (pure:m body.i.sent)
++  holds
  |=  [text=@t part=@t]
  ^-  ?
  ?=(^ (find (trip part) (trip text)))
::  The texts of a chat request's messages, in order
::
++  sent-texts
  |=  body=@t
  ^-  (list @t)
  (sent-texts:fixture (need (de:json:html body)))
::  The lead-in of a server list
::
++  lead  'MCP servers you can use, one JSON object per line:'
::  How many times the lead-in occurs in a request's messages
::
++  leads
  |=  body=@t
  ^-  @ud
  (lent (fand (trip lead) (trip (rap 3 (sent-texts body)))))
::  The text of a chat request's system messages
::
++  system-of
  |=  body=@t
  ^-  @t
  =/  messages  (need (get:w (need (de:json:html body)) 'messages'))
  ?>  ?=(%a -.messages)
  %+  rap  3
  %-  zing
  %+  turn  (skim p.messages |=(message=json =('system' (str:w message 'role'))))
  texts:fixture
::  Whether a request's messages list the server .id named .name
::
++  lists
  |=  [body=@t id=@t name=@t]
  ^-  ?
  (holds (rap 3 (sent-texts body)) (rap 3 ~['{"id":"' id '","name":"' name '"}']))
::  In a channel each speaker's reference carries the servers they may use;
::  the system text lists none. It is the same for speakers without skills;
::  the owner's also has the Tlon paragraph and the product guide's catalog
::  entry, which a turn with skills gets.
::
++  test-each-speaker-in-a-channel-is-listed-the-servers-they-may-use
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  owner=@t  bind:m  (first-request '~nec')
  ;<  guest=@t  bind:m  (first-request '~bus')
  ;<  other=@t  bind:m  (first-request '~dev')
  =/  owner-texts  (flop (sent-texts owner))
  =/  guest-texts  (flop (sent-texts guest))
  =/  other-texts  (flop (sent-texts other))
  ?>  &(?=([* * *] owner-texts) ?=([* * *] guest-texts) ?=([* * *] other-texts))
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  =((system-of guest) (system-of other))
              (holds (system-of owner) (tlon-paragraph:hp |))
              (holds (system-of guest) (tlon-paragraph:hp |))
              (holds (system-of owner) lead)
              (holds (system-of guest) lead)
              (leads owner)
              (leads guest)
              (leads other)
          ==
    !>([& & | | | 1 1 0])
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (holds i.t.owner-texts (rap 3 posts '\0a\0a' lead ~))
              (holds i.t.owner-texts '{"id":"calendar","name":"Calendar"}')
              (holds i.t.owner-texts '{"id":"notes","name":"Notes"}')
              (holds i.t.guest-texts (rap 3 posts '\0a\0a' lead ~))
              (holds i.t.guest-texts '{"id":"notes","name":"Notes"}')
              (holds i.t.guest-texts 'calendar')
              =(posts i.t.other-texts)
              (holds i.owner-texts 'What is planned?')
              (holds i.guest-texts 'What is planned?')
          ==
    !>([& & & & & | & & &])
  %+  ex-equal
    !>  %+  turn  ~[owner guest other]
        |=  body=@t
        =/  all  (rap 3 (sent-texts body))
        :*  (holds all '"id":"off"')
            (holds all 'calendar.example')
            (holds all 'calendar-secret')
        ==
  !>(~[[| | |] [| | |] [| | |]])
::  A DM turn with a reference carries the list after it; the next turn,
::  with none, carries no list anywhere and the same system text.
::
++  test-a-turn-without-a-reference-carries-no-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load:hand channel (reference-scry `'Contact: ~bus, a friend.'))
  ;<  heard=(list card)  bind:m  (hear:hand 'dm' '~bus' 'one' 'Hello?')
  =/  one  (model-sent heard)
  ?>  ?=([* ~] one)
  ;<  *  bind:m  (do-arvo wire.i.one (answer:hand 'Hi.' ~))
  ;<  ~  bind:m  (set-scry-gate (reference-scry ~))
  ;<  again=(list card)  bind:m  (hear:hand 'dm' '~bus' 'two' 'Again?')
  =/  two  (model-sent again)
  ?>  ?=([* ~] two)
  %+  ex-equal
    !>  :*  (holds (rap 3 (sent-texts body.i.one)) 'Contact: ~bus, a friend.\0a\0aMCP servers')
            (lists body.i.one 'notes' 'Notes')
            (leads body.i.one)
            (holds (rap 3 (sent-texts body.i.two)) 'Contact: ~bus')
            (leads body.i.two)
            =((system-of body.i.one) (system-of body.i.two))
        ==
  !>([& & 1 | 0 &])
::  A server granted to a local conversation, and its small catalog
::
++  server  `mcp-server:h`['Fixture' 'https://example.test/mcp' ~ &]
++  small-catalog  (en:json:html (catalog-of:fixture (turn (gulf 0 7) small:fixture)))
++  model
  |=  cfg=config:h
  ^-  config:h
  %=  cfg
    url  'https://example.test/v1/chat/completions'
    model  'custom-model'
    key  'fixture-key'
    tools  ~[[%mcp 'fixture']]
  ==
++  direct
  ^-  current-state
  =/  cfg  (model builtin-config:policy)
  =/  saved=current-state  *current-state
  %=  saved
    defaults  cfg
    local-mcp-seen  1
    mcp-servers  (my ~[['fixture' server]])
    sessions  (my ~[['fixture' [~[[%config-replaced (pin:hl cfg)]] 0]]])
  ==
++  model-sent
  |=  cards=(list card)
  ^-  (list [=wire body=@t])
  (model-requests:hand cards)
++  mcp-sent
  |=  cards=(list card)
  ^-  (list [=wire body=@t])
  %+  murn  cards
  |=  c=card
  ^-  (unit [=wire body=@t])
  ?.  ?=([%pass [%tool-2 *] %arvo %i %request *] c)  ~
  =/  sent=http-card:renew  c
  `[wire.sent q:(need body.request.sent)]
++  replied
  |=  body=@t
  ^-  sign-arvo
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
++  call-args
  |=  server=@t
  (rap 3 '{"server":"' server '","name":"small-3","arguments":"{}"}' ~)
::  The model, at .first, asks which servers there are when .ask, then asks
::  .server for its tools and calls one from the definitions that came
::  back. The call's request and the number of model requests the turn
::  made up to it.
::
++  walk
  |=  [first=[=wire body=@t] server=@t ask=?]
  =/  m  (mare ,[call=[=wire body=@t] requests=@ud])
  ^-  form:m
  ;<  first=[=wire body=@t]  bind:m
    ?.  ask  (pure:(mare ,[=wire body=@t]) first)
    ;<  listed=(list card)  bind:(mare ,[=wire body=@t])
      (do-arvo wire.first (answer:hand '' ~[['servers' 'list_mcp_servers' '{}']]))
    =/  next  (model-sent listed)
    ?>  ?=([* ~] next)
    (pure:(mare ,[=wire body=@t]) i.next)
  =/  before=@ud  ?:(ask 1 0)
  ;<  listed=(list card)  bind:m
    %+  do-arvo  wire.first
    (answer:hand '' ~[['list' 'list_mcp_tools' (rap 3 '{"server":"' server '"}' ~)]])
  =/  discovery  (mcp-sent listed)
  ?>  &(=(~ (model-sent listed)) ?=([* ~] discovery))
  ;<  defined=(list card)  bind:m  (do-arvo wire.i.discovery (replied small-catalog))
  =/  second  (model-sent defined)
  ?>  ?=([* ~] second)
  ;<  ~  bind:m  (ex-equal !>((listed-row body.i.second 'small-3')) !>(`(small:fixture 3)))
  ;<  called=(list card)  bind:m
    (do-arvo wire.i.second (answer:hand '' ~[['call' 'call_mcp_tool' (call-args server)]]))
  =/  calls  (mcp-sent called)
  ?>  &(=(~ (model-sent called)) ?=([* ~] calls))
  (pure:m [i.calls (add before 2)])
::  The row for .name in the list_mcp_tools result that .body carries as the
::  receipt of the call 'list'
::
++  listed-row
  |=  [body=@t name=@t]
  ^-  (unit json)
  =/  messages  (need (get:w (need (de:json:html body)) 'messages'))
  ?>  ?=(%a -.messages)
  =/  receipts  (skim p.messages |=(message=json =('list' (str:w message 'tool_call_id'))))
  ?.  ?=([* ~] receipts)  ~
  =/  reply  (need (de:json:html (rsh 3^10 (str:w i.receipts 'content'))))
  =/  rows  (need (get:w (need (get:w reply 'result')) 'tools'))
  ?>  ?=(%a -.rows)
  =/  found  (skim p.rows |=(row=json =(name (str:w row 'name'))))
  ?~(found ~ `i.found)
++  ex-call
  |=  call=[=wire body=@t]
  %+  ex-equal
    !>([(holds body.call '"tools/call"') (holds body.call '"small-3"')])
  !>([& &])
::  A local conversation has no reference, so no list: the model asks which
::  servers there are, lists one's tools and calls from their definitions.
::
++  test-a-direct-servers-tool-is-called-after-three-model-requests
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.9.25)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(direct))
  ;<  asked=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'fixture' 'Read record a.']))
  =/  first  (model-sent asked)
  ?>  ?=([* ~] first)
  ;<  ~  bind:m  (ex-equal !>((leads body.i.first)) !>(0))
  ;<  [call=[=wire body=@t] requests=@ud]  bind:m  (walk i.first 'fixture' &)
  ;<  ~  bind:m  (ex-call call)
  (ex-equal !>(requests) !>(3))
::  A Tlon turn with a reference lists its servers, so the model goes
::  straight to the server's tools and calls from their definitions.
::
++  test-a-tlon-turn-with-a-reference-calls-after-two-model-requests
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load:hand channel (reference-scry `'Contact: ~bus, a friend.'))
  ;<  heard=(list card)  bind:m  (hear:hand 'dm' '~bus' 'one' 'Read record a.')
  =/  first  (model-sent heard)
  ?>  ?=([* ~] first)
  ;<  ~  bind:m
    (ex-equal !>([(lists body.i.first 'notes' 'Notes') (leads body.i.first)]) !>([& 1]))
  ;<  [call=[=wire body=@t] requests=@ud]  bind:m  (walk i.first 'notes' |)
  ;<  ~  bind:m  (ex-call call)
  (ex-equal !>(requests) !>(2))
::  +job:sched, granted the fixture server, with its conversations on a
::  model that takes the fixture key
::
++  scheduled
  ^-  current-state
  =/  s  fixture:sched
  =/  cfg  (model defaults.s)
  =.  defaults.s  cfg
  =.  mcp-servers.s  (my ~[['fixture' server]])
  =.  local-mcp-seen.s  1
  =.  sessions.s
    %-  my
    :~  ['source' [~[[%config-replaced (pin:hl cfg)]] 1]]
        ['schedule-0v1' [~[[%config-replaced (pin:hl cfg)]] 2]]
    ==
  =/  j  job:sched
  =.  tools.j  ~[[%mcp 'fixture']]
  =.  schedules.s  (my ~[[0v1 j]])
  s
::  Deliver the run that just answered and fire the schedule's next wake,
::  found among .cards, the cards so far
::
++  next-run
  |=  cards=(list card)
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ran=current-state  bind:m  get-state:sched
  =/  run  (need last:(~(got by schedules.ran) 0v1))
  ;<  *  bind:m
    (do-poke %harness-hand !>(`request:hh`['claim' [%claim 'fixture-chat' run 'worker']]))
  ;<  delivered=(list card)  bind:m
    %+  do-poke  %harness-hand
    !>(`request:hh`['receipt' [%receipt 'fixture-chat' run 'worker' %delivered 'post']])
  =/  next  (wake (weld cards delivered))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at.next)))
  (do-arvo wire.next [%behn %wake ~])
::  The schedule wake among .cards
::
++  wake
  |=  cards=(list card)
  ^-  [=wire at=@da]
  =/  waits
    %+  murn  cards
    |=  c=card
    ^-  (unit [=wire at=@da])
    ?.  ?=([%pass [%schedules @ ~] %arvo %b %wait @] c)  ~
    `[;;(wire +6.c) ;;(@da +63.c)]
  ?>  ?=(^ waits)
  (rear waits)
::  A schedule's runs share one conversation and have no reference. The
::  first run reaches the fixture's tool in three model requests; the
::  second still has the definition and calls the tool from its first.
::
++  test-a-schedules-next-run-reuses-a-definition-from-the-last
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  scheduled
  ;<  ~  bind:m  prepare:sched
  ;<  ~  bind:m  (wait ~d1)
  ;<  woken=(list card)  bind:m  (reload:sched s)
  =/  first  (model-sent woken)
  ?>  ?=([* ~] first)
  ;<  ~  bind:m  (ex-equal !>((leads body.i.first)) !>(0))
  ;<  [call=[=wire body=@t] requests=@ud]  bind:m  (walk i.first 'fixture' &)
  ;<  ~  bind:m  (ex-call call)
  ;<  ~  bind:m  (ex-equal !>(requests) !>(3))
  ;<  answered=(list card)  bind:m
    (do-arvo wire.call (replied '{"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"a: ready"}]}}'))
  =/  third  (model-sent answered)
  ?>  ?=([* ~] third)
  ;<  done=(list card)  bind:m  (do-arvo wire.i.third (answer:hand 'Record a is ready.' ~))
  ;<  again=(list card)  bind:m  (next-run :(weld woken answered done))
  =/  second-run  (model-sent again)
  ?>  ?=([* ~] second-run)
  ::  The first run's listing, with the definition it then called from
  ;<  ~  bind:m
    %+  ex-equal
      !>([(listed-row body.i.second-run 'small-3') (leads body.i.second-run)])
    !>([`(small:fixture 3) 0])
  ;<  called=(list card)  bind:m
    (do-arvo wire.i.second-run (answer:hand '' ~[['again' 'call_mcp_tool' (call-args 'fixture')]]))
  =/  calls  (mcp-sent called)
  ?>  &(=(~ (model-sent called)) ?=([* ~] calls))
  (ex-call i.calls)
--
