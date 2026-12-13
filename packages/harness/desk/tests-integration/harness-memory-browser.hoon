::  Owner ACP memory management through the full head; cards stay local.
/-  *harness-store, h=harness, ac=acp, m=harness-memory
/+  *test-agent, j=harness-provider-wire, admin=harness-admin, mem=harness-memory,
    policy=harness-defaults, hl=harness
/=  head  /app/harness
|%
++  response
  |=  cards=(list card)
  ^-  json
  ?~  cards  !!
  =/  card  i.cards
  ?:  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)
    =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
    =/  action  !<(action:v1:ac data)
    ?>  ?=(%send -.action)
    (need (de:json:html payload.action))
  ?:  ?=([%pass [%admin %result ~] %agent * %poke %harness-admin-result *] card)
    =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
    =/  decoded  !<([@t @t] data)
    (need (de:json:html +.decoded))
  $(cards t.cards)
::  Load saved state at now. Loading opens the ACP subscription that the
::  frames below arrive on.
::
++  setup
  |=  [now=@da saved=current-state]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now now)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
::
++  do-frame
  |=  [connection=@t method=@t params=json]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  b=bowl  bind:m  get-bowl
  =/  frame
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['jsonrpc' %s '2.0']  ['id' %n '1']
        ['method' %s method]  ['params' params]
    ==
  =/  =update:v1:ac  [%messages connection %agent ~[[1 now.b frame]]]
  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::
::  One saved memory whose evidence names ~nec.
::
++  memory-fixture
  ^-  current-state
  =/  saved=current-state  *current-state
  =.  saved  saved(defaults builtin-config:policy, local-mcp-seen 1)
  =/  =source:m  ['evidence' 0v1 7 ~2026.10.7 '~nec']
  =/  seeded  (save:mem everything:mem knowledge.saved 'project' 0 [`'Keep the plan clear.' ~ | | source])
  ?>  ?=(%& -.seeded)
  saved(knowledge p.seeded)
::
++  memory-params
  ^-  json
  %-  pairs:enjs:format
  :~  ['name' %s 'project']  ['revision' %s '1']
      ['text' %s 'Use concrete examples.']  ['actor' %s '~nec']
      ['sessionId' %s 'forged']
  ==
::
++  exercise
  |=  [connection=@t operation=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~                bind:m  (setup ~2026.10.7 memory-fixture)
  ;<  before=current-state   bind:m  get-state
  ;<  caz=(list card)  bind:m
    (do-frame connection (cat 3 'harness/memory/' operation) memory-params)
  ;<  after=current-state    bind:m  get-state
  =/  reply  (response caz)
  =/  denied  ?=(^ (decode:admin connection))
  =/  write  &(!denied |(=('save' operation) =('forget' operation)))
  =/  record  (~(got by records.knowledge.after) 'project')
  ;<  ~  bind:m  (ex-equal !>(sessions.after) !>(sessions.before))
  ;<  ~  bind:m  (ex-equal !>(jobs.knowledge.after) !>(jobs.knowledge.before))
  ;<  ~  bind:m  (ex-equal !>(pending.knowledge.after) !>(pending.knowledge.before))
  ;<  ~  bind:m
    ?.  write
      (ex-equal !>(knowledge.after) !>(knowledge.before))
    ;<  ~  bind:m  (ex-equal !>(revision.record) !>(2))
    ;<  ~  bind:m  (ex-equal !>(actor.source.value.record) !>('~zod'))
    ;<  ~  bind:m  (ex-equal !>(sid.source.value.record) !>(''))
    %+  ex-equal  !>(barrier.knowledge.after)
    !>(?:(=('forget' operation) +(barrier.knowledge.before) barrier.knowledge.before))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (get:j reply 'error'))) !>(denied))
  (ex-equal !>(?=(^ (get:j reply 'result'))) !>(!denied))
::
++  test-owner-list-is-read-only
  (eval-mare (exercise 'memory-owner-fixture' 'list'))
++  test-owner-save-uses-verified-attribution
  (eval-mare (exercise 'memory-owner-fixture' 'save'))
++  test-owner-forget-invalidates-capture
  (eval-mare (exercise 'memory-owner-fixture' 'forget'))
++  test-model-admin-cannot-browse-owner-memory
  (eval-mare (exercise (connection:admin ['model' 1 'tool']) 'list'))
++  test-model-admin-cannot-write-owner-memory
  (eval-mare (exercise (connection:admin ['model' 1 'tool']) 'save'))
::
::  One retained memory; disabling starts from dreaming on with a job pending.
::
++  dreaming-fixture
  |=  [configure=? value=json]
  ^-  current-state
  =/  saved=current-state  *current-state
  =.  saved  saved(defaults builtin-config:policy, local-mcp-seen 1)
  =/  seed
    %:  save:mem
      everything:mem  knowledge.saved
      'retained'
      0
      [`'Retain this saved fact.' ~ | & ['' 0v0 0 ~2026.10.9 '~zod']]
    ==
  ?>  ?=(%& -.seed)
  =.  knowledge.saved  p.seed
  ?.  &(configure =([%b |] value))
    saved
  =/  job  *job:m
  =.  job  job(sid 'first', config builtin-config:policy)
  %=  saved
    enabled.dreaming.maintenance.knowledge  &
    due.dreaming.maintenance.knowledge  `~2026.10.10
    pending.knowledge  `[7 job builtin-config:policy 0 ~2026.10.9..00.02.00 ~]
    jobs.knowledge  (my ~[[7 job]])
    head.knowledge  7
    next.knowledge  8
  ==
::
++  dreaming-case
  |=  [connection=@t configure=? value=json]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~                bind:m  (setup ~2026.10.9 (dreaming-fixture configure value))
  ;<  before=current-state   bind:m  get-state
  =/  params  (pairs:enjs:format ~[['enabled' value]])
  =/  method
    ?:(configure 'harness/memory/dreaming/configure' 'harness/memory/dreaming')
  ;<  caz=(list card)  bind:m  (do-frame connection method params)
  ;<  after=current-state    bind:m  get-state
  ::  Reload the result to check the setting and its wake persist.
  ;<  =agent           bind:m  get-agent
  ;<  *                bind:m  (do-load agent `!>(after))
  ;<  reloaded=current-state  bind:m  get-state
  =/  reply  (response caz)
  =/  denied  |(?=(^ (decode:admin connection)) &(configure !?=(%b -.value)))
  =/  enabled  &(!denied configure =([%b &] value))
  ;<  ~  bind:m  (ex-equal !>(sessions.after) !>(sessions.before))
  ;<  ~  bind:m  (ex-equal !>(records.knowledge.after) !>(records.knowledge.before))
  ;<  ~  bind:m  (ex-equal !>(enabled.dreaming.maintenance.knowledge.after) !>(enabled))
  ;<  ~  bind:m  (ex-equal !>(enabled.dreaming.maintenance.knowledge.reloaded) !>(enabled))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (get:j reply 'error'))) !>(denied))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (get:j reply 'result'))) !>(!denied))
  ;<  ~  bind:m  (ex-equal !>(wake.knowledge.after) !>(?:(enabled `~2026.10.10 ~)))
  ;<  ~  bind:m  (ex-equal !>(wake.knowledge.reloaded) !>(wake.knowledge.after))
  ?.  |(denied !configure)
    (pure:m ~)
  (ex-equal !>(knowledge.after) !>(knowledge.before))
::
++  test-owner-dreaming-read-is-read-only
  (eval-mare (dreaming-case 'owner' | [%b &]))
++  test-owner-enables-global-dreaming-with-a-persisted-daily-wake
  (eval-mare (dreaming-case 'owner' & [%b &]))
++  test-owner-can-disable-dreaming-without-removing-memories
  (eval-mare (dreaming-case 'owner' & [%b |]))
++  test-dreaming-rejects-nonboolean-values
  (eval-mare (dreaming-case 'owner' & [%s 'false']))
++  test-model-admin-cannot-read-dreaming-settings
  (eval-mare (dreaming-case (connection:admin ['model' 1 'tool']) | [%b &]))
++  test-model-admin-cannot-enable-dreaming
  (eval-mare (dreaming-case (connection:admin ['model' 1 'tool']) & [%b &]))
++  test-dreaming-run-flushes-buffered-jobs-for-owner-only
  =/  mm  (mare ,~)
  %-  eval-mare
  ^-  form:mm
  ::  Disabled dreaming refuses run.
  ;<  ~               bind:mm  (setup ~2026.10.9 (dreaming-fixture | [%b |]))
  ;<  caz-off=(list card)  bind:mm  (do-frame 'owner' 'harness/memory/dreaming/run' [%o ~])
  =/  reply-off  (response caz-off)
  ;<  ~  bind:mm  (ex-equal !>(?=(^ (get:j reply-off 'error'))) !>(&))
  ::  Enabled dreaming with a buffered job: model-admin is rejected; owner flushes it.
  =/  ready=current-state  (dreaming-fixture | [%b |])
  =/  job=job:m  *job:m
  =.  job  job(sid 'first', sent ~2026.10.9, barrier 1, config builtin-config:policy)
  =.  ready
    %=  ready
      enabled.dreaming.maintenance.knowledge  &
      due.dreaming.maintenance.knowledge  `~2026.10.10
      buffered.dreaming.maintenance.knowledge  (my ~[['first' job]])
    ==
  ;<  ~               bind:mm  (setup ~2026.10.9 ready)
  ;<  caz-admin=(list card)  bind:mm
    (do-frame (connection:admin ['model' 1 'tool']) 'harness/memory/dreaming/run' [%o ~])
  =/  reply-admin  (response caz-admin)
  ;<  ~  bind:mm  (ex-equal !>(?=(^ (get:j reply-admin 'error'))) !>(&))
  ;<  caz-run=(list card)  bind:mm  (do-frame 'owner' 'harness/memory/dreaming/run' [%o ~])
  ;<  after=current-state  bind:mm  get-state
  =/  reply-run  (response caz-run)
  =/  res  (need (get:j reply-run 'result'))
  ;<  ~  bind:mm  (ex-equal !>((get:j res 'running')) !>(`[%b &]))
  ;<  ~  bind:mm  (ex-equal !>(buffered.dreaming.maintenance.knowledge.after) !>(~))
  ;<  ~  bind:mm  (ex-equal !>((~(has by jobs.knowledge.after) 0)) !>(&))
  (ex-equal !>(?=(^ wake.knowledge.after)) !>(&))
::
::  An administrative call through the head's tool dispatch: conversation
::  .sid makes call .call-id with the parameters +exercise uses, and the
::  head's own request is delivered. Returns that delivery's cards, the state
::  before and after it, and the connection name of the call.
::
++  admin-save
  |=  [sid=@t call-id=@t]
  =/  m  (mare ,[caz=(list card) before=current-state after=current-state name=@t])
  ^-  form:m
  ;<  ~  bind:m  (setup ~2026.10.7 memory-fixture)
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(url 'https://openrouter.ai/api/v1/chat/completions', key 'fixture-key')
  ;<  *  bind:m  (do-poke %harness-action-1 !>(`action:h`[%new sid (pin:hl cfg)]))
  ;<  asked=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send sid 'Save the plan.']))
  =/  args
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['method' %s 'harness/memory/save']
        ['params' %s (en:json:html memory-params)]
    ==
  ;<  called=(list card)  bind:m
    (do-arvo (snag 0 (model-wires asked)) (answer call-id 'harness_admin' args))
  =/  request=vase  (snag 0 (self-pokes called %harness-effect))
  ;<  before=current-state  bind:m  get-state
  ;<  caz=(list card)  bind:m  (do-poke %harness-effect request)
  ;<  after=current-state  bind:m  get-state
  =/  =ticket:admin  [sid next-req:(~(got by sessions.before) sid) call-id]
  (pure:m caz before after (connection:admin ticket))
::  Wires of the provider requests among .cards.
::
++  model-wires
  |=  cards=(list card)
  ^-  (list wire)
  %+  murn  cards
  |=  c=card
  ^-  (unit wire)
  ?.  ?=([%pass [%llm *] %arvo %i %request *] c)  ~
  `p.c
::  Vases of the pokes with .mark the head sends itself among .cards.
::
++  self-pokes
  |=  [cards=(list card) mark=@tas]
  ^-  (list vase)
  %+  murn  cards
  |=  c=card
  ^-  (unit vase)
  ?.  ?=([%pass * %agent * %poke @ *] c)  ~
  ?.  =(mark p.cage.task.q.c)  ~
  `q.cage.task.q.c
::  A chat completion that asks for one tool call.
::
++  answer
  |=  [id=@t name=@t args=@t]
  ^-  sign-arvo
  =/  call
    %-  pairs:enjs:format
    :~  ['id' %s id]  ['type' %s 'function']
        ['function' (pairs:enjs:format ~[['name' %s name] ['arguments' %s args]])]
    ==
  =/  message
    %-  pairs:enjs:format
    ~[['role' %s 'assistant'] ['content' %s ''] ['tool_calls' %a ~[call]]]
  =/  body
    %-  en:json:html
    %-  pairs:enjs:format
    :~  :+  'choices'  %a
        ~[(pairs:enjs:format ~[['message' message] ['finish_reason' %s 'tool_calls']])]
    ==
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
::  Bodies of .call-id's completions in .sid's log.
::
++  completions
  |=  [saved=current-state sid=@t call-id=@t]
  ^-  (list @t)
  %+  murn  log:(~(got by sessions.saved) sid)
  |=  =event:h
  ^-  (unit @t)
  ?.  &(?=(%tool-completed -.event) =(call-id call-id.event))  ~
  `body.event
++  admin-timer
  |=  cards=(list card)
  ^-  ?
  (lien cards |=(c=card ?=([%pass [%admin-timeout *] *] c)))
::  Rejected administrative calls settle once without effects.
::
++  ex-unvalidated-admin-call
  |=  [sid=@t call-id=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) before=current-state after=current-state name=@t]  bind:m
    (admin-save sid call-id)
  ;<  ~  bind:m  (ex-equal !>((gth (met 3 name) 4.096)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((decode:admin name)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(knowledge.after) !>(knowledge.before))
  ;<  ~  bind:m
    %+  ex-equal  !>((completions after sid call-id))
    !>(`(list @t)`~['rejected: administrative call could not be validated'])
  ;<  ~  bind:m  (ex-equal !>((admin-timer caz)) !>(|))
  (ex-equal !>(?=(^ (model-wires caz))) !>(&))
::
++  test-administrative-calls-keep-their-provenance
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  The same request from a client changes memory.
  ;<  ~  bind:m  (exercise 'memory-owner-fixture' 'save')
  ;<  ~  bind:m  (ex-unvalidated-admin-call (crip (reap 3.000 'a')) 'call')
  (ex-unvalidated-admin-call 'owner' (crip (reap 3.000 'c')))
::  A call whose connection name decodes reaches the method, which answers
::  as it does any administrative call, and its result completes the call.
::
++  test-administrative-calls-run-and-return-their-result
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) before=current-state after=current-state name=@t]  bind:m
    (admin-save 'owner' 'call')
  ;<  ~  bind:m  (ex-equal !>(?=(^ (decode:admin name))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((admin-timer caz)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((completions after 'owner' 'call')) !>(`(list @t)`~))
  =/  results  (self-pokes caz %harness-admin-result)
  ;<  ~  bind:m  (ex-equal !>((lent results)) !>(1))
  ;<  answered=(list card)  bind:m  (do-poke %harness-admin-result (snag 0 results))
  ;<  final=current-state  bind:m  get-state
  =/  done  (completions final 'owner' 'call')
  ;<  ~  bind:m  (ex-equal !>((lent done)) !>(1))
  ;<  ~  bind:m
    (ex-equal !>(?=(^ (find "Memory management is owner-only." (trip (snag 0 done))))) !>(&))
  ;<  ~  bind:m  (ex-equal !>(knowledge.final) !>(knowledge.before))
  (ex-equal !>(?=(^ (model-wires answered))) !>(&))
::
::  Conversation 'held' holds an earlier local input from .client; the owner
::  then searches it for the fixture's fact, saved in another conversation.
::  Returns whether the fact is shown, as it is only in the owner's private
::  conversations.
::
++  held-search
  |=  client=@t
  =/  m  (mare ,?)
  ^-  form:m
  =/  saved  memory-fixture
  =/  =event:h
    [%input-received [0v2 [%acp client] `~zod ~ ~2026.10.7 [%user 'Hello']]]
  =.  sessions.saved
    %+  ~(put by sessions.saved)  'held'
    [~[event [%config-replaced (pin:hl defaults.saved)]] 0]
  ;<  ~  bind:m  (setup ~2026.10.7 saved)
  ;<  *  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'held' '/memory project']))
  ;<  after=current-state  bind:m  get-state
  =/  replies
    %+  murn  log:(~(got by sessions.after) 'held')
    |=(=event:h ?.(?=(%command-completed -.event) ~ `body.event))
  ?>  ?=([@ ~] replies)
  (pure:m ?=(^ (find "Keep the plan clear." (trip i.replies))))
::
++  test-recorded-input-preserves-memory-scope
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  client=?  bind:m  (held-search 'harness-web-1')
  ;<  reserved=?  bind:m  (held-search 'admin--client')
  (ex-equal !>([client reserved]) !>([& |]))
--
