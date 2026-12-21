::  A thread in a DM or channel is its own conversation, inside its main
::  conversation: the Tlon hand says which that is, and the real head runs
::  the thread on its main conversation's model, unless the thread has its
::  own, and takes its main conversation as its source. Scries stand in for
::  the hand where the head runs; no emitted card is executed.
::  -test /=harness=/tests-integration/harness-tlon-threads
/-  h=harness, adapter=harness-adapter, t=harness-tlon, renew=harness-oauth,
    *harness-store
/+  *test-agent, policy=harness-defaults, hl=harness, j=harness-workspace-json,
    command=harness-command
/=  head  /app/harness
/=  hand  /app/harness-tlon
/=  sched  /tests-integration/harness-schedule
/=  heard  /tests-integration/harness-hand
|%
++  t0  ~2026.12.9..12.00.00
++  sent  ~2026.12.9..11.00.00
++  openrouter-url  'https://openrouter.ai/api/v1/chat/completions'
++  openai-url  'https://api.openai.com/v1/responses'
::
::  The hand: the owner's DM and a thread in it, a channel and a thread in
::  it, a notebook, a thread in a DM the bot never opened, and a thread in
::  the owner's DM whose route was withdrawn, so it has no lane.
::
++  owner-dm  `destination:t`[%dm ~nec ~]
++  owner-thread  `destination:t`[%dm ~nec `[~nec sent]]
++  room  `destination:t`[%channel [%chat ~lux %room] ~]
++  room-thread  `destination:t`[%channel [%chat ~lux %room] `sent]
++  hand-state
  ^-  state-14:t
  =/  s  *state-14:t
  =/  opened=(list [destination:t @t])
    :~  [owner-dm 'nec-dm']
        [owner-thread 'nec-thread']
        [room 'room']
        [room-thread 'room-thread']
        [[%notes [~lux %briefs]] 'notes']
        [[%dm ~bus `[~bus sent]] 'bus-thread']
    ==
  %=  s
    identities  (~(put by (malt opened)) [%dm ~nec `[~nec (add sent ~s1)]] 'withdrawn-thread')
    lanes  (malt (turn opened |=([to=destination:t sid=@t] [sid `lane:t`[to 0 ~]])))
  ==
::  What the hand answers for .sids, read from the real hand.
::
++  hand-says
  |=  sids=(list @t)
  =/  m  (mare ,(map @t (unit @t)))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load hand `!>(hand-state))
  =|  said=(map @t (unit @t))
  |-  ^-  form:m
  ?~  sids  (pure:m said)
  ;<  =cage  bind:m  (got-peek /x/main/[i.sids])
  $(sids t.sids, said (~(put by said) i.sids !<((unit @t) q.cage)))
::
++  test-the-hand-names-the-conversation-a-thread-is-in
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sids=(list @t)
    :~  'nec-thread'  'room-thread'  'withdrawn-thread'  'nec-dm'  'room'  'notes'
        'bus-thread'  'unknown'
    ==
  ;<  said=(map @t (unit @t))  bind:m  (hand-says sids)
  %+  ex-equal  !>((turn sids ~(got by said)))
  !>  ^-  (list (unit @t))
      ~[`'nec-dm' `'room' `'nec-dm' ~ ~ ~ ~ ~]
::
::  The head: the owner's DM, 'nec-dm', and a thread in it, 'nec-thread',
::  both on the Tlon hand, which answers for them as +hand-says does. The
::  defaults are on OpenRouter, and OpenAI is connected too.
::
++  defaults
  ^-  config:h
  =/  cfg  builtin-config:policy
  cfg(url openrouter-url, key '', model 'default-model', fallbacks ~, system 'Default.', tools ~)
++  following  ^-  session-config:h  [~ | 'Session.' ~]
++  pinned
  |=  [url=@t model=@t zdr=?]
  ^-  session-config:h
  =/  cfg  defaults
  =/  own  (pin:hl cfg(url url, model model))
  own(zdr zdr, system 'Session.', tools ~)
++  fixture
  |=  [main=session-config:h thread=session-config:h]
  ^-  current-state
  =/  s  *current-state
  %=  s
    defaults  defaults
    local-mcp-seen  1
    welcome-seen  1
    provider-keys  (my ~[['openrouter' 'fixture-key'] ['openai' 'fixture-openai-key']])
    sessions
      %-  my
      :~  ['nec-dm' [~[[%config-replaced main]] 0]]
          ['nec-thread' [~[[%config-replaced thread]] 0]]
          ['owner' [~[[%config-replaced following]] 0]]
      ==
    bindings.hands
      %-  my
      :~  ['b-nec-dm' ['tlon' 'dm/~nec' 'nec-dm' ~['~nec'] &]]
          ['b-nec-thread' ['tlon' 'dm/~nec' 'nec-thread' ~['~nec'] &]]
      ==
  ==
::  The hand's other answers: ~nec owns the bot and may do anything.
::
++  scries
  |=  [live=? said=(map @t (unit @t))]
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %harness-tlon @ %$ ~] path)  `!>(live)
  ?:  ?=([%gx @ %harness-tlon @ %main @ %noun ~] path)
    `!>((~(gut by said) i.t.t.t.t.t.path ~))
  ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] path)
    `!>(`peer-trust:t`[[& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~] |])
  ?:  ?=([%gx @ %harness-tlon @ %authority *] path)
    `!>(`hand-authority:adapter`[& ~])
  ?:  ?=([%gx @ %harness-tlon @ %context *] path)  `!>(`(unit @t)`~)
  `!>(|)
::  The hand is read first, then the head loads with its answers.
::
++  start
  |=  [saved=current-state live=?]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  said=(map @t (unit @t))  bind:m  (hand-says ~['nec-dm' 'nec-thread'])
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, dap %harness, now t0)))
  ;<  ~  bind:m  (set-scry-gate (scries live said))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
++  send
  |=  [sid=@t text=@t]
  (do-poke %harness-action !>(`action:h`[%send sid text]))
++  configure
  |=  [sid=@t own=session-config:h]
  (do-poke %harness-action-1 !>(`action:h`[%config sid own]))
++  cancel
  |=  sid=@t
  (do-poke %harness-action !>(`action:h`[%cancel sid]))
++  requests
  |=  caz=(list card)
  ^-  (list http-card:renew)
  %+  murn  caz
  |=  c=card
  ^-((unit http-card:renew) ?:(?=([%pass [%llm *] %arvo %i %request *] c) `c ~))
++  body
  |=  c=http-card:renew
  ^-  json
  (need (de:json:html q:(need body.request.c)))
::  The endpoint and model of the one model request among .caz.
::
++  sent-to
  |=  caz=(list card)
  ^-  [@t @t]
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  [url.request.i.sent (string:j (body i.sent) 'model')]
::  The provider routing of the one model request among .caz.
::
++  routing
  |=  caz=(list card)
  ^-  (unit json)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  (get:j (body i.sent) 'provider')
++  zdr-routing
  `(need (de:json:html '{"zdr":true,"data_collection":"deny"}'))
::  The reply to the newest command in .sid.
::
++  reply
  |=  sid=@t
  =/  m  (mare ,@t)
  ^-  form:m
  ;<  saved=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.saved) sid)
  |-  ^-  form:m
  ?~  log  !!
  ?:  ?=(%command-completed -.i.log)  (pure:m body.i.log)
  $(log t.log)
::  Whether the newest event of .sid halted its turn with .why.
::
++  halted
  |=  [sid=@t why=@t]
  =/  m  (mare ,?)
  ^-  form:m
  ;<  saved=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.saved) sid)
  ?~  log  (pure:m |)
  (pure:m =(`event:h`[%halted why] i.log))
++  refusal
  'Zero data retention routing requires OpenRouter. Change the provider or privacy setting.'
::
::  A thread with no model of its own runs on the defaults while its main
::  conversation has none, on its main conversation's model from the turn
::  after that conversation chose one, on each later choice there, and on
::  the defaults again once the main conversation goes back to them.
::
++  test-a-thread-follows-its-main-conversations-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (fixture following following) &)
  ;<  first=(list card)  bind:m  (send 'nec-thread' 'One')
  ;<  *  bind:m  (cancel 'nec-thread')
  ;<  *  bind:m  (configure 'nec-dm' (pinned openai-url 'gpt-main' |))
  ;<  second=(list card)  bind:m  (send 'nec-thread' 'Two')
  ;<  *  bind:m  (cancel 'nec-thread')
  ;<  *  bind:m  (configure 'nec-dm' (pinned openrouter-url 'later' |))
  ;<  third=(list card)  bind:m  (send 'nec-thread' 'Three')
  ;<  *  bind:m  (cancel 'nec-thread')
  ;<  *  bind:m  (configure 'nec-dm' following)
  ;<  fourth=(list card)  bind:m  (send 'nec-thread' 'Four')
  ;<  ~  bind:m  (ex-equal !>((sent-to first)) !>([openrouter-url 'default-model']))
  ;<  ~  bind:m  (ex-equal !>((sent-to second)) !>([openai-url 'gpt-main']))
  ;<  ~  bind:m  (ex-equal !>((sent-to third)) !>([openrouter-url 'later']))
  (ex-equal !>((sent-to fourth)) !>([openrouter-url 'default-model']))
::
::  A thread's own model wins. /model default there returns it to its main
::  conversation's model and says so, and /model then names it.
::
++  test-a-threads-own-model-wins-until-model-default-returns-it-to-the-main-conversations
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture (pinned openai-url 'gpt-main' |) (pinned openrouter-url 'own' |))
  ;<  ~  bind:m  (start saved &)
  ;<  own=(list card)  bind:m  (send 'nec-thread' 'One')
  ;<  *  bind:m  (cancel 'nec-thread')
  ;<  *  bind:m  (send 'nec-thread' '/model default')
  ;<  reset=@t  bind:m  (reply 'nec-thread')
  ;<  *  bind:m  (send 'nec-thread' '/model')
  ;<  shown=@t  bind:m  (reply 'nec-thread')
  ;<  followed=(list card)  bind:m  (send 'nec-thread' 'Two')
  ;<  ~  bind:m  (ex-equal !>((sent-to own)) !>([openrouter-url 'own']))
  ;<  ~  bind:m
    %+  ex-equal  !>(reset)
    !>('Using the main conversation\'s model, including later changes: openai / gpt-main')
  ;<  ~  bind:m
    %+  ex-equal  !>((snag 0 (to-wain:format shown)))
    !>('Model: openai / gpt-main (the main conversation\'s)')
  (ex-equal !>((sent-to followed)) !>([openai-url 'gpt-main']))
::
::  A new thread's first command is judged against the model it follows,
::  its main conversation's.
::
++  test-a-threads-first-command-is-judged-against-the-model-it-follows
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (fixture (pinned openai-url 'gpt-main' |) following) &)
  ;<  *  bind:m  (send 'nec-thread' '/zdr on')
  ;<  refused=@t  bind:m  (reply 'nec-thread')
  (ex-equal !>(refused) !>('Zero data retention routing requires OpenRouter.'))
::
::  A thread's main conversation is its source: its settings reach the
::  thread's next request, and a command in the thread says so.
::
++  test-thread-request-follows-main-conversation-settings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (fixture following following) &)
  ;<  plain=(list card)  bind:m  (send 'nec-thread' 'One')
  ;<  *  bind:m  (cancel 'nec-thread')
  ;<  *  bind:m  (configure 'nec-dm' [~ & 'Session.' ~])
  ;<  private=(list card)  bind:m  (send 'nec-thread' 'Two')
  ;<  *  bind:m  (cancel 'nec-thread')
  ;<  *  bind:m  (send 'nec-thread' '/zdr')
  ;<  shown=@t  bind:m  (reply 'nec-thread')
  ;<  *  bind:m  (send 'nec-thread' '/zdr off')
  ;<  off=@t  bind:m  (reply 'nec-thread')
  ;<  still=(list card)  bind:m  (send 'nec-thread' 'Three')
  ;<  ~  bind:m  (ex-equal !>((routing plain)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((routing private)) !>(zdr-routing))
  ;<  ~  bind:m  (ex-equal !>(shown) !>('Zero data retention: on (its source)'))
  ;<  ~  bind:m
    %+  ex-equal  !>(off)
    !>('Zero data retention is now off for this conversation. Requests here still require it, because its source does.')
  (ex-equal !>((routing still)) !>(zdr-routing))
::
::  A thread with its own model on a provider its main conversation's
::  settings do not allow sends nothing and halts.
::
++  test-a-thread-on-another-provider-halts-under-its-main-conversations-settings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (fixture (pinned openrouter-url 'main' &) (pinned openai-url 'own' |)) &)
  ;<  caz=(list card)  bind:m  (send 'nec-thread' 'One')
  ;<  stopped=?  bind:m  (halted 'nec-thread' refusal)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list http-card:renew)`~))
  (ex-equal !>(stopped) !>(&))
::
::  A thread whose own settings the model it follows cannot meet, once its
::  main conversation changes model, sends nothing and halts.
::
++  test-a-thread-halts-when-the-model-it-follows-cannot-meet-its-settings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (fixture following [~ & 'Session.' ~]) &)
  ;<  *  bind:m  (configure 'nec-dm' (pinned openai-url 'gpt-main' |))
  ;<  caz=(list card)  bind:m  (send 'nec-thread' 'One')
  ;<  stopped=?  bind:m  (halted 'nec-thread' refusal)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(`(list http-card:renew)`~))
  (ex-equal !>(stopped) !>(&))
::
::  A schedule's run made in the main conversation is not what the thread
::  follows; a run made in the thread follows the thread, and through it
::  the main conversation.
::
++  test-a-schedule-does-not-change-what-a-thread-follows
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture (pinned openrouter-url 'main' &) following)
  =/  made  job:sched
  =.  schedules.saved
    %-  my
    :~  [0v1 made(sid 'nec-dm', run-sid 'main-run', state %paused)]
        [0v2 made(sid 'nec-thread', run-sid 'thread-run', state %paused)]
    ==
  =.  sessions.saved
    %-  ~(gas by sessions.saved)
    :~  ['main-run' [~[[%config-replaced following]] 0]]
        ['thread-run' [~[[%config-replaced following]] 0]]
    ==
  ;<  ~  bind:m  (start saved &)
  ;<  thread=(list card)  bind:m  (send 'nec-thread' 'One')
  ;<  run=(list card)  bind:m  (send 'thread-run' 'Two')
  ;<  ~  bind:m  (ex-equal !>((routing thread)) !>(zdr-routing))
  (ex-equal !>((routing run)) !>(zdr-routing))
::
::  A subagent of a thread with no model of its own runs on the thread's,
::  its main conversation's.
::
++  test-a-subagent-of-a-thread-runs-on-the-threads-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture (pinned openai-url 'gpt-main' |) following)
  =/  call=tool-call:h  ['call-1' 'run_subagent' '{"prompt":"Do it"}']
  =/  parent=(list event:h)
    :~  [%tool-requested 'call-1' 'run_subagent']
        [%llm-completed 0 %tool-calls [0 0] [%assistant '' ~[call]]]
        [%llm-requested 0 %turn]
        [%input-received [0v1 [%poke ~zod] `~zod ~ t0 [%user 'Delegate this.']]]
        [%config-replaced [~ | 'Session.' ~[%subagents]]]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'nec-thread' [parent 1])
  ;<  ~  bind:m  (start saved &)
  ;<  caz=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%spawn 'nec-thread' 'call-1' 'Do it' ~]))
  (ex-equal !>((sent-to caz)) !>([openai-url 'gpt-main']))
::
::  A turn that started on its main conversation's model keeps it when that
::  conversation moves to another provider mid-turn, and so does the
::  subagent the turn starts.
::
++  test-a-subagent-takes-the-model-its-threads-turn-runs-on
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture (pinned openrouter-url 'router-main' |) [~ | 'Session.' ~[%subagents]])
  ;<  ~  bind:m  (start saved &)
  ;<  first=(list card)  bind:m  (send 'nec-thread' 'Delegate this.')
  ;<  *  bind:m  (configure 'nec-dm' (pinned openai-url 'gpt-main' |))
  ;<  called=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 (requests first))
    (answer:heard '' ~[['call-1' 'run_subagent' '{"prompt":"Do it"}']])
  ::  The head hands itself the spawn.
  =/  spawn=vase
    %+  snag  0
    %+  murn  called
    |=  c=card
    ?.  ?=([%pass [%spawn *] %agent * %poke %harness-effect *] c)  ~
    `q.cage.task.q.c
  ;<  child=(list card)  bind:m  (do-poke %harness-effect spawn)
  ;<  ~  bind:m  (ex-equal !>((sent-to first)) !>([openrouter-url 'router-main']))
  (ex-equal !>((sent-to child)) !>([openrouter-url 'router-main']))
::
::  /model default all judges a thread against its main conversation's
::  model as the reset leaves it. The owner's DM goes back to the defaults,
::  here on another provider, which the thread's own settings do not allow,
::  so the thread keeps its own model; the preview counts the same.
::
++  test-a-reset-judges-a-thread-by-its-main-conversation-after-the-reset
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved
    (fixture (pinned openrouter-url 'main' |) (pinned openrouter-url 'own' &))
  =.  defaults.saved  defaults.saved(url openai-url, model 'gpt-default')
  ;<  ~  bind:m  (start saved &)
  ;<  *  bind:m  (send 'owner' '/model default all')
  ;<  preview=@t  bind:m  (reply 'owner')
  ;<  *  bind:m  (send 'owner' '/model default all confirm')
  ;<  applied=@t  bind:m  (reply 'owner')
  ;<  after=current-state  bind:m  get-state
  =/  model-of
    |=(sid=@t model.config:(play:hl log:(~(got by sessions.after) sid)))
  ;<  ~  bind:m  (ex-equal !>(preview) !>((preview-reset:command 1 1 defaults.saved)))
  ;<  ~  bind:m  (ex-equal !>(applied) !>((reset:command 1 1 defaults.saved)))
  ;<  ~  bind:m  (ex-equal !>((model-of 'nec-dm')) !>(`(unit model-settings:h)`~))
  (ex-equal !>(?=(^ (model-of 'nec-thread'))) !>(&))
::
::  The owner's DM keeps its own model through the reset, since its own
::  settings refuse the defaults, here on another provider. A thread whose
::  requests take those settings from it is judged against that kept model,
::  so it goes back to following it; the preview counts the same.
::
++  test-a-reset-judges-a-thread-by-the-model-its-main-conversation-keeps
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved
    (fixture (pinned openrouter-url 'main' &) (pinned openrouter-url 'own' |))
  =.  defaults.saved  defaults.saved(url openai-url, model 'gpt-default')
  ;<  ~  bind:m  (start saved &)
  ;<  *  bind:m  (send 'owner' '/model default all')
  ;<  preview=@t  bind:m  (reply 'owner')
  ;<  *  bind:m  (send 'owner' '/model default all confirm')
  ;<  applied=@t  bind:m  (reply 'owner')
  ;<  after=current-state  bind:m  get-state
  =/  model-of
    |=(sid=@t model.config:(play:hl log:(~(got by sessions.after) sid)))
  ;<  followed=(list card)  bind:m  (send 'nec-thread' 'One')
  ;<  ~  bind:m  (ex-equal !>(preview) !>((preview-reset:command 1 1 defaults.saved)))
  ;<  ~  bind:m  (ex-equal !>(applied) !>((reset:command 1 1 defaults.saved)))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (model-of 'nec-dm'))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((model-of 'nec-thread')) !>(`(unit model-settings:h)`~))
  ;<  ~  bind:m  (ex-equal !>((sent-to followed)) !>([openrouter-url 'main']))
  (ex-equal !>((routing followed)) !>(zdr-routing))
::
::  Without a running hand there is no main conversation: a thread runs on
::  the defaults.
::
++  test-a-thread-follows-the-defaults-while-the-hand-is-stopped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (fixture (pinned openai-url 'gpt-main' &) following) |)
  ;<  caz=(list card)  bind:m  (send 'nec-thread' 'One')
  ;<  ~  bind:m  (ex-equal !>((sent-to caz)) !>([openrouter-url 'default-model']))
  (ex-equal !>((routing caz)) !>(~))
::
::  The head reloads, as on an upgrade, while the hand runs and serves no
::  main conversation yet: the load reads nothing from it about threads.
::
++  test-the-head-reloads-while-the-hand-serves-no-main-conversation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (fixture (pinned openai-url 'gpt-main' |) following)
  =/  older
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness-tlon @ %main *] path)  ~
    ((scries & ~) path)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, dap %harness, now t0)))
  ;<  ~  bind:m  (set-scry-gate older)
  ;<  caz=(list card)  bind:m  (do-load head `!>(saved))
  (ex-equal !>(?=(^ caz)) !>(&))
--
