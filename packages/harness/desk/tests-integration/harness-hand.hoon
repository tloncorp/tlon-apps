::  Hand admission through the full head, driven by test-agent; no card is
::  delivered and every scry answers %.n.
/-  h=harness, hh=harness-hand, t=harness-tlon, adapter=harness-adapter, c=harness-cron,
    ac=acp, renew=harness-oauth, r=harness-runner, *harness-store
/+  *test-agent, policy=harness-defaults, hd=harness-hand, hl=harness,
    command=harness-command, schedule=harness-schedule, mem=harness-memory,
    work-help=harness-work-help, workspace-plan=harness-tlon-workspace-plan,
    model-context=harness-model-context, ctx=harness-context, corpus=harness-corpus,
    ht=harness-tools, auth=harness-auth, j=harness-workspace-json
/=  head  /app/harness
/=  runner-seed  /tests/harness-runner
|%
++  t0  ~2026.10.1
::
++  fixture
  ^-  current-state
  =/  saved  *current-state
  =.  saved
    %=  saved
      defaults  builtin-config:policy
      local-mcp-seen  1
      provider-keys  (my ~[['openrouter' 'fixture-key']])
    ==
  =.  url.defaults.saved  'https://openrouter.ai/api/v1/chat/completions'
  =/  events=(list event:h)
    :~  [%llm-requested 0 %turn]
        [%input-admitted [%user 'Running']]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  =.  sessions.saved  (my ~[['source' [events 1]] ['other' [events 1]]])
  =.  bindings.hands.saved
    %-  my
    :~  ['source' ['fixture' 'source-room' 'source' ~['alice'] &]]
        ['other' ['fixture' 'other-room' 'other' ~['alice'] &]]
    ==
  =/  running  (apply:hd hands.saved [%observe 'source' 'running' 'alice' 'Running'] t0)
  ?>  ?=(%& -.running)
  =/  queued  (apply:hd db.p.running [%observe 'source' 'waiting' 'alice' 'Waiting'] t0)
  ?>  ?=(%& -.queued)
  =/  unrelated
    %^  apply:hd
      db.p.queued
      [%observe 'other' 'unrelated' 'alice' 'Other work']
    t0
  ?>  ?=(%& -.unrelated)
  saved(hands (start:hd db.p.unrelated 'source' (input-id:hd 'source' 'running')))
::  One running observation whose turn has three refused tool results and
::  a fourth refused call still open, with nothing queued behind it.
::
++  halting
  ^-  current-state
  =/  saved  *current-state
  =.  saved
    %=  saved
      defaults  builtin-config:policy
      local-mcp-seen  1
      provider-keys  (my ~[['openrouter' 'fixture-key']])
    ==
  =.  url.defaults.saved  'https://openrouter.ai/api/v1/chat/completions'
  =/  refused  'rejected: tool is not granted for this session'
  =/  events=(list event:h)
    %-  flop
    ^-  (list event:h)
    :~  [%config-replaced (pin:hl defaults.saved)]
        [%input-admitted [%user 'Use the tool.']]
        [%llm-requested 0 %turn]
        [%llm-completed 0 %tool-calls [10 2] [%assistant '' ~[['1' 'no_such_tool' '{}']]]]
        [%tool-completed '1' 'no_such_tool' refused]
        [%llm-requested 1 %turn]
        [%llm-completed 1 %tool-calls [10 2] [%assistant '' ~[['2' 'no_such_tool' '{}']]]]
        [%tool-completed '2' 'no_such_tool' refused]
        [%llm-requested 2 %turn]
        [%llm-completed 2 %tool-calls [10 2] [%assistant '' ~[['3' 'no_such_tool' '{}']]]]
        [%tool-completed '3' 'no_such_tool' refused]
        [%llm-requested 3 %turn]
        [%llm-completed 3 %tool-calls [10 2] [%assistant '' ~[['4' 'no_such_tool' '{}']]]]
    ==
  =.  sessions.saved  (my ~[['source' [events 4]]])
  =.  bindings.hands.saved
    (my ~[['source' ['fixture' 'source-room' 'source' ~['alice'] &]]])
  =/  running  (apply:hd hands.saved [%observe 'source' 'running' 'alice' 'Use the tool.'] t0)
  ?>  ?=(%& -.running)
  saved(hands (start:hd db.p.running 'source' (input-id:hd 'source' 'running')))
::  Load a fixture as ~zod with every scry answered %.n.
::
++  start-with
  |=  saved=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
++  setup  (start-with fixture)
::
::  Every read of the saved state also checks the head's index.
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  ~  bind:m  ex-index
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::
::  The head's index equals the derivation of the ledger it holds.
::
++  ex-index
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ledger=cage  bind:m  (got-peek /x/hand-state)
  ;<  index=cage  bind:m  (got-peek /x/hand-index)
  (ex-equal q.index !>((reindex:hd !<(state:hh q.ledger))))
::
++  cancels
  |=  cards=(list card)
  (lien cards |=(=card ?=([%pass * %arvo %i %cancel-request *] card)))
::
++  test-stop-preserves-receipts-and-replay-cannot-cancel-new-work
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stop=request:hh  ['stop' [%observe 'source' 'stop-event' 'alice' '/stop']]
  =/  running  (input-id:hd 'source' 'running')
  =/  waiting  (input-id:hd 'source' 'waiting')
  =/  stop-id  (input-id:hd 'source' 'stop-event')
  =/  unrelated  (input-id:hd 'other' 'unrelated')
  ;<  ~      bind:m  setup
  ;<  ~      bind:m  ex-index
  ;<  *      bind:m  (do-poke %harness-hand !>(stop))
  ;<  ~      bind:m  ex-index
  ;<  saved=current-state  bind:m  get-state
  ;<  *      bind:m  (do-poke %harness-action !>(`action:h`[%send 'source' 'New work']))
  ;<  ~      bind:m  ex-index
  ;<  before=current-state  bind:m  get-state
  ::  The new work is in flight, so a replayed stop has something to cancel.
  =/  current  (play:hl log:(~(got by sessions.before) 'source'))
  ;<  ~  bind:m  (ex-equal !>(?=(^ pending.current)) !>(&))
  ;<  replayed=(list card)  bind:m  (do-poke %harness-hand !>(stop))
  ;<  ~  bind:m  ex-index
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m
    (ex-equal !>(phase:(~(got by observations.hands.saved) running)) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>(kind:(~(got by outbox.hands.saved) running)) !>(%cancelled))
  ;<  ~  bind:m
    (ex-equal !>(phase:(~(got by observations.hands.saved) waiting)) !>(%cancelled))
  ;<  ~  bind:m
    (ex-equal !>(phase:(~(got by observations.hands.saved) stop-id)) !>(%completed))
  ;<  ~  bind:m  (ex-equal !>(kind:(~(got by outbox.hands.saved) stop-id)) !>(%reply))
  ;<  ~  bind:m  (ex-equal !>(queue.hands.saved) !>(`(list input-id:h)`~[unrelated]))
  ;<  ~  bind:m  (ex-equal !>(hands.after) !>(hands.before))
  ;<  ~  bind:m  (ex-equal !>(sessions.after) !>(sessions.before))
  (ex-equal !>((cancels replayed)) !>(|))
::  One conversation several speakers share. .running is the actor of the
::  input in flight; each of .waiting is queued in order after it. Another
::  conversation has its own queued input.
::
++  shared
  |=  [hand=@t actors=(list @t) running=@t waiting=(list [event=@t actor=@t])]
  ^-  current-state
  =/  saved  fixture
  =.  hands.saved  *state:hh
  =.  bindings.hands.saved
    %-  my
    :~  ['source' [hand 'source-room' 'source' actors &]]
        ['other' ['fixture' 'other-room' 'other' ~['alice'] &]]
    ==
  =/  admit
    |=  [db=state:hh binding=@t event=@t actor=@t]
    ^-  state:hh
    =/  res  (apply:hd db [%observe binding event actor event] t0)
    ?>  ?=(%& -.res)
    db.p.res
  =/  db  (admit hands.saved 'source' 'running' running)
  =.  db
    %+  roll  waiting
    |=  [[event=@t actor=@t] db=_db]
    (admit db 'source' event actor)
  =.  db  (admit db 'other' 'unrelated' 'alice')
  saved(hands (start:hd db 'source' (input-id:hd 'source' 'running')))
::  ~nec owns the bot; the Tlon hand grants every speaker it is asked about.
::
++  owner-scry
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %harness-tlon @ %$ ~] path)  `!>(&)
  ?:  ?=([%gx @ %harness-tlon @ %main @ %noun ~] path)  `!>(`(unit @t)`~)
  ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] path)
    `!>(`peer-trust:t`[[& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~] |])
  ?:  ?|  ?=([%gx @ %harness-tlon @ %authority @ %noun ~] path)
          ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] path)
      ==
    `!>(`hand-authority:adapter`[& ~])
  ?:  ?=([%gx @ %harness-tlon @ %context @ @ @ @ %noun ~] path)  `!>(`(unit @t)`~)
  `!>(|)
++  load
  |=  [saved=current-state scry=$-(path (unit vase))]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
++  phase-of
  |=  [saved=current-state event=@t]
  ^-  phase:hh
  phase:(~(got by observations.hands.saved) (input-id:hd 'source' event))
++  observe
  |=  [event=@t actor=@t text=@t]
  (do-poke %harness-hand !>(`request:hh`[event [%observe 'source' event actor text]]))
::  bob's stop leaves alice's running turn and waiting input alone. alice's
::  own stop cancels her turn and her input, and bob's input then runs.
::
++  test-guest-stop-cancels-only-the-guests-work
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved
    (shared 'fixture' ~['alice' 'bob'] 'alice' ~[['waiting' 'alice'] ['bob-waiting' 'bob']])
  ;<  ~  bind:m  (load saved |=(path `!>(|)))
  ;<  guest=(list card)  bind:m  (observe 'bob-stop' 'bob' '/stop')
  ;<  after-guest=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((cancels guest)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((phase-of after-guest 'running')) !>(%running))
  ;<  ~  bind:m  (ex-equal !>((phase-of after-guest 'waiting')) !>(%queued))
  ;<  ~  bind:m  (ex-equal !>((phase-of after-guest 'bob-waiting')) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>((phase-of after-guest 'bob-stop')) !>(%queued))
  ;<  ~  bind:m  (load saved |=(path `!>(|)))
  ;<  own=(list card)  bind:m  (observe 'alice-stop' 'alice' '/stop')
  ;<  after-own=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((cancels own)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((phase-of after-own 'running')) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>((phase-of after-own 'waiting')) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>((phase-of after-own 'bob-waiting')) !>(%running))
  %+  ex-equal  !>(queue.hands.after-own)
  !>(~[(input-id:hd 'other' 'unrelated') (input-id:hd 'source' 'alice-stop')])
::  The owner's stop cancels the turn in flight and every speaker's waiting
::  input, as a local stop does.
::
++  test-owner-stop-cancels-the-running-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved
    (shared 'tlon' ~['~nec' '~bus' '~dev'] '~bus' ~[['waiting' '~bus'] ['dev-waiting' '~dev']])
  ;<  ~  bind:m  (load saved owner-scry)
  ;<  out=(list card)  bind:m  (observe 'owner-stop' '~nec' '/stop')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((cancels out)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((phase-of after 'running')) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>((phase-of after 'waiting')) !>(%cancelled))
  (ex-equal !>((phase-of after 'dev-waiting')) !>(%cancelled))
::  Revoking alice cancels her turn, the subagent it started and her waiting
::  input; bob's input runs next, and timers and the other conversation's
::  work stay.
::
++  test-fence-actor-cancels-one-speakers-work-and-others-continue
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved
    (shared 'fixture' ~['alice' 'bob'] 'alice' ~[['waiting' 'alice'] ['bob-waiting' 'bob']])
  =.  timers.saved
    (my ~[[['source' %check] *timer:h]])
  =/  child=session:h
    :_  1
    :~  [%input-received [0v1 [%subagent 'source' 'delegate'] ~ ~ t0 [%user 'Child work']]]
        [%config-replaced (pin:hl defaults.saved(tools ~[%web]))]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'child' child)
  =.  subs.saved  (my ~[['child' ['source' 'delegate']]])
  ;<  ~  bind:m  (load saved |=(path `!>(|)))
  ;<  idle=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%fence-actor 'source' 'carol']))
  ;<  untouched=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((cancels idle)) !>(|))
  ;<  ~  bind:m  (ex-equal !>(hands.untouched) !>(hands.saved))
  ;<  out=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%fence-actor 'source' 'alice']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((cancels out)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((phase-of after 'running')) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>((phase-of after 'waiting')) !>(%cancelled))
  ;<  ~  bind:m  (ex-equal !>((phase-of after 'bob-waiting')) !>(%running))
  ;<  ~  bind:m  (ex-equal !>(timers.after) !>(timers.saved))
  ;<  ~  bind:m
    %+  ex-equal
      !>(tools.config:(play:hl log:(~(got by sessions.after) 'child')))
    !>(*(list tool-grant:h))
  ;<  ~  bind:m  (ex-equal !>(subs.after) !>(~))
  (ex-equal !>(queue.hands.after) !>(~[(input-id:hd 'other' 'unrelated')]))
::  The owner's stop of alice's turn ends the subagent it started, so none
::  is left working once alice's turn no longer runs.
::
++  test-a-stopped-turn-leaves-no-subagent-working
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (shared 'fixture' ~['alice' 'bob'] 'alice' ~)
  =/  child=session:h
    :_  1
    :~  [%input-received [0v1 [%subagent 'source' 'delegate'] ~ ~ t0 [%user 'Child work']]]
        [%config-replaced (pin:hl defaults.saved(tools ~[%web]))]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'child' child)
  =.  subs.saved  (my ~[['child' ['source' 'delegate']]])
  ;<  ~  bind:m  (load saved |=(path `!>(|)))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'source']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((phase-of after 'running')) !>(%cancelled))
  ;<  ~  bind:m
    %+  ex-equal
      !>(tools.config:(play:hl log:(~(got by sessions.after) 'child')))
    !>(*(list tool-grant:h))
  (ex-equal !>(subs.after) !>(~))
::  An idle shared channel session and an idle DM, both bound to the Tlon
::  hand. The hand lets only ~nec, the owner, change either; ~bus keeps
::  /work in their own DM. An OpenAI key is connected, so a refused switch to
::  OpenAI is the hand's refusal, not a missing credential.
::
++  conversations
  ^-  current-state
  =/  saved  fixture
  =.  provider-keys.saved  (~(put by provider-keys.saved) 'openai' 'fixture-openai-key')
  =/  idle=(list event:h)  ~[[%config-replaced (pin:hl defaults.saved)]]
  =.  sessions.saved  (my ~[['room' [idle 1]] ['dm' [idle 1]]])
  =.  hands.saved  *state:hh
  =.  bindings.hands.saved
    %-  my
    :~  ['room' ['tlon' 'chat/~lux/test' 'room' ~['*'] &]]
        ['dm' ['tlon' 'dm/~bus' 'dm' ~['~bus'] &]]
    ==
  saved
++  settings-scry
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?:  ?=([%gx @ %harness-tlon @ %settings @ @ %noun ~] parts)
    `!>(=('~nec' i.t.t.t.t.t.t.parts))
  ?.  ?=([%gx @ %harness-tlon @ %work @ @ %noun ~] parts)  (owner-scry path)
  `!>(|(=('dm' i.t.t.t.t.t.parts) =('~nec' i.t.t.t.t.t.t.parts)))
::  .who says .text in .sid; the session's log afterwards, newest first.
::
++  say
  |=  [sid=@t who=@t text=@t]
  =/  m  (mare ,(list event:h))
  ^-  form:m
  ;<  ~  bind:m  (load conversations settings-scry)
  ;<  *  bind:m  (do-poke %harness-hand !>(`request:hh`[text [%observe sid text who text]]))
  ;<  after=current-state  bind:m  get-state
  (pure:m log:(~(got by sessions.after) sid))
::  The provider's catalog, listing .ids, answers the /model check among
::  .cards.
::
++  catalog-lists
  |=  [cards=(list card) ids=(list @t)]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  checks
    %+  murn  cards
    |=  c=card
    ^-  (unit http-card:renew)
    ?.  ?=([%pass [%models %check *] %arvo %i %request *] c)  ~
    `c
  ;<  ~  bind:m  (ex-equal !>((lent checks)) !>(1))
  ?>  ?=(^ checks)
  =/  body
    %-  en:json:html
    %+  frond:enjs:format  'data'
    [%a (turn ids |=(id=@t (frond:enjs:format 'id' [%s id])))]
  %+  do-arvo  wire.i.checks
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
::  .who sets .sid's model with .text, which the provider's catalog lists.
::
++  choose
  |=  [sid=@t who=@t text=@t ids=(list @t)]
  =/  m  (mare ,(list event:h))
  ^-  form:m
  ;<  ~  bind:m  (load conversations settings-scry)
  ;<  asked=(list card)  bind:m
    (do-poke %harness-hand !>(`request:hh`[text [%observe sid text who text]]))
  ;<  *  bind:m  (catalog-lists asked ids)
  ;<  after=current-state  bind:m  get-state
  (pure:m log:(~(got by sessions.after) sid))
++  reply
  |=  log=(list event:h)
  ^-  (unit @t)
  =/  done
    (skim log |=(=event:h ?=(%command-completed -.event)))
  ?~  done  ~
  ?>  ?=(%command-completed -.i.done)
  `body.i.done
++  model
  |=  log=(list event:h)
  ^-  @t
  model:(need model:config:(play:hl log))
::  A refused command records only its input and the refusal: the session,
::  memories, memory switch and work are unchanged and no model is asked.
::
++  ex-refused
  |=  [sid=@t who=@t text=@t]
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  conversations
  =/  before  log:(~(got by sessions.start) sid)
  ;<  log=(list event:h)  bind:m  (say sid who text)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((reply log)) !>(`refused:command))
  ;<  ~  bind:m  (ex-equal !>(?=([[%command-completed *] [%input-received *] *] log)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((slag 2 log)) !>(before))
  ;<  ~  bind:m
    %+  ex-equal  !>([records general disabled cursors]:knowledge.after)
    !>([records general disabled cursors]:knowledge.start)
  (ex-equal !>(workspace.after) !>(workspace.start))
::
++  test-a-guest-cannot-change-a-shared-channels-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/model other-model')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/model default')
  (ex-refused 'room' '~bus' '/model openai/other-model')
::
++  test-a-guest-cannot-compact-or-change-memory-in-a-shared-channel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/compact')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/memory off')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/memory on')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/remember note text')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/forget note')
  (ex-refused 'room' '~bus' '/work projects')
::
::  Turning zero data retention on or off changes the conversation, so only
::  the owner may; reading it stays open.
++  test-a-guest-cannot-change-a-shared-channels-zero-data-retention
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/zdr on')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/zdr off')
  ;<  log=(list event:h)  bind:m  (say 'room' '~bus' '/zdr')
  (ex-equal !>((reply log)) !>(`'Zero data retention: off'))
::
++  test-the-owner-can-change-a-shared-channels-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  log=(list event:h)  bind:m  (choose 'room' '~nec' '/model other-model' ~['other-model'])
  ;<  ~  bind:m  (ex-equal !>((model log)) !>('other-model'))
  ;<  ~  bind:m  (ex-equal !>(=((reply log) `refused:command)) !>(|))
  ;<  log=(list event:h)  bind:m
    (choose 'room' '~nec' '/model openai/other-model' ~['other-model'])
  ;<  ~  bind:m  (ex-equal !>((reply log)) !>(`'Model set to: openai / other-model'))
  (ex-equal !>(url:(need model:config:(play:hl log))) !>('https://api.openai.com/v1/responses'))
::
++  test-a-dm-partner-cannot-change-their-dms-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-refused 'dm' '~bus' '/model other-model')
  ;<  ~  bind:m  (ex-refused 'dm' '~bus' '/model default')
  (ex-refused 'dm' '~bus' '/model openai/other-model')
::
++  test-a-dm-partner-cannot-compact-or-switch-memory-in-their-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-refused 'dm' '~bus' '/compact')
  ;<  ~  bind:m  (ex-refused 'dm' '~bus' '/memory off')
  (ex-refused 'dm' '~bus' '/memory on')
::
++  test-a-dm-partner-cannot-remember-or-forget-in-their-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-refused 'dm' '~bus' '/remember note text')
  (ex-refused 'dm' '~bus' '/forget note')
::  /work answers to the partner's own Workspace permissions, and reading
::  commands stay open.
::
++  test-a-dm-partner-keeps-work-and-reading-commands
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  conversations
  ;<  log=(list event:h)  bind:m  (say 'dm' '~bus' '/work')
  ;<  ~  bind:m  (ex-equal !>((reply log)) !>(`overview:work-help))
  ;<  log=(list event:h)  bind:m  (say 'dm' '~bus' '/memory')
  ;<  ~  bind:m  (ex-equal !>((reply log)) !>(`'No matching shared memories.'))
  ;<  log=(list event:h)  bind:m  (say 'dm' '~bus' '/model')
  %+  ex-equal  !>((reply log))
  !>(`(rap 3 'Model: ' (model-label:command defaults.start) ' (set for this conversation)\0aZero data retention: off' ~))
::
++  test-a-guest-can-read-status-in-a-shared-channel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  conversations
  ;<  log=(list event:h)  bind:m  (say 'room' '~bus' '/status')
  ;<  ~  bind:m  (ex-equal !>(=((reply log) `refused:command)) !>(|))
  ;<  log=(list event:h)  bind:m  (say 'room' '~bus' '/model')
  (ex-equal !>((reply log)) !>(`(rap 3 'Model: ' (model-label:command defaults.start) ' (set for this conversation)\0aZero data retention: off' ~)))
::  The fourth refused call halts the turn. Its observation gets one
::  terminal failure publication, and a fresh message starts a new turn.
::
++  test-loop-guard-halt-publishes-one-failure-asking-for-a-new-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  running  (input-id:hd 'source' 'running')
  =/  next  (input-id:hd 'source' 'next')
  =/  expected=@t
    'I stopped before finishing this. You can ask me to try again in a new message.'
  ;<  ~  bind:m  (start-with halting)
  ;<  ~  bind:m  ex-index
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'source']))
  ;<  ~  bind:m  ex-index
  ;<  halted=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.halted) 'source')
  ;<  ~  bind:m  (ex-equal !>(?=([[%halted *] *] log)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by outbox.hands.halted)) !>(1))
  =/  published  (~(got by outbox.hands.halted) running)
  ;<  ~  bind:m  (ex-equal !>(kind.published) !>(%failure))
  ;<  ~  bind:m  (ex-equal !>(status.published) !>(%pending))
  ;<  ~  bind:m  (ex-equal !>(body.published) !>(expected))
  ;<  ~  bind:m
    (ex-equal !>(phase:(~(got by observations.hands.halted) running)) !>(%failed))
  ;<  ~  bind:m  (ex-equal !>((~(has by active.hands.halted) 'source')) !>(|))
  =/  again=request:hh  ['next' [%observe 'source' 'next' 'alice' 'Try again.']]
  ;<  *  bind:m  (do-poke %harness-hand !>(again))
  ;<  ~  bind:m  ex-index
  ;<  after=current-state  bind:m  get-state
  =/  current  (play:hl log:(~(got by sessions.after) 'source'))
  ;<  ~  bind:m  (ex-equal !>(?=(^ pending.current)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((~(get by active.hands.after) 'source')) !>(`next))
  (ex-equal !>((~(got by outbox.hands.after) running)) !>(published))
::  A conversation on a route that cannot carry zero data retention, when the
::  default requires it: its turn stops, and Messenger gets the wording that
::  says why and what to do.
::
++  test-a-turn-off-openrouter-under-the-default-zdr-publishes-why-it-stopped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  running  (input-id:hd 'source' 'running')
  =/  saved  *current-state
  =.  saved
    %=  saved
      defaults  builtin-config:policy
      local-mcp-seen  1
      provider-keys  (my ~[['openrouter' 'fixture-key'] ['anthropic' 'fixture-anthropic']])
    ==
  =.  url.defaults.saved  'https://openrouter.ai/api/v1/chat/completions'
  =.  zdr.defaults.saved  &
  =/  own
    (pin:hl defaults.saved(url 'https://api.anthropic.com/v1/messages', model 'claude-x', zdr |))
  =/  events=(list event:h)
    ~[[%input-admitted [%user 'Hello.']] [%config-replaced own]]
  =.  sessions.saved  (my ~[['source' [events 0]]])
  =.  bindings.hands.saved
    (my ~[['source' ['fixture' 'source-room' 'source' ~['alice'] &]]])
  =/  observed  (apply:hd hands.saved [%observe 'source' 'running' 'alice' 'Hello.'] t0)
  ?>  ?=(%& -.observed)
  =.  hands.saved  (start:hd db.p.observed 'source' running)
  ;<  ~  bind:m  (start-with saved)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'source']))
  ;<  halted=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.halted) 'source')
  =/  published  (~(got by outbox.hands.halted) running)
  ;<  ~  bind:m  (ex-equal !>(?=([[%halted *] *] log)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(kind.published) !>(%failure))
  %+  ex-equal  !>(body.published)
  !>  %+  rap  3
      :~  'Zero data retention is on, and this conversation\'s model cannot use it. '
          'The owner can switch this conversation\'s model with /model or change the privacy setting.'
      ==
::  Retry halts the same turn again, but its observation already settled.
::
++  test-retry-after-loop-guard-halt-does-not-publish-again
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  running  (input-id:hd 'source' 'running')
  =/  claim=request:hh  ['claim' [%claim 'fixture' running 'worker']]
  ;<  ~  bind:m  (start-with halting)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'source']))
  ;<  *  bind:m  (do-poke %harness-hand !>(claim))
  ;<  ~  bind:m  ex-index
  ;<  claimed=current-state  bind:m  get-state
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'source']))
  ;<  ~  bind:m  ex-index
  ;<  after=current-state  bind:m  get-state
  =/  halts
    %+  skim  log:(~(got by sessions.after) 'source')
    |=(=event:h ?=(%halted -.event))
  ;<  ~  bind:m  (ex-equal !>((lent halts)) !>(2))
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.after) running)) !>(%claimed))
  (ex-equal !>(hands.after) !>(hands.claimed))
::  Each owner route that changes the ledger keeps the head's index equal to
::  its derivation: hand pokes, cancel, fence and session delete.
::
++  test-head-index-follows-every-ledger-route
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  more=request:hh  ['more' [%observe 'source' 'more' 'alice' 'More']]
  =/  again=request:hh  ['again' [%observe 'source' 'again' 'alice' 'Again']]
  =/  later=request:hh  ['later' [%observe 'other' 'later' 'alice' 'Later']]
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  ex-index
  ;<  *  bind:m  (do-poke %harness-hand !>(more))
  ;<  ~  bind:m  ex-index
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'source']))
  ;<  ~  bind:m  ex-index
  ;<  cancelled=current-state  bind:m  get-state
  ;<  ~  bind:m
    %+  ex-equal
      !>(phase:(~(got by observations.hands.cancelled) (input-id:hd 'source' 'more')))
    !>(%cancelled)
  ;<  *  bind:m  (do-poke %harness-hand !>(again))
  ;<  *  bind:m  (do-poke %harness-hand !>(later))
  ;<  ~  bind:m  ex-index
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fence 'source']))
  ;<  ~  bind:m  ex-index
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%delete 'other']))
  ;<  ~  bind:m  ex-index
  ;<  deleted=current-state  bind:m  get-state
  %+  ex-equal
    !>(phase:(~(got by observations.hands.deleted) (input-id:hd 'other' 'later')))
  !>(%cancelled)
::  The head's binding writes keep the bindings of each session in its
::  index: bind, register, enable and remove.
::
++  test-head-index-lists-each-sessions-bindings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  config=binding:hh  ['fixture' 'third-room' 'other' ~['alice'] &]
  =/  ask
    |=  =action:hh
    (do-poke %harness-hand !>(`request:hh`[-.action action]))
  =/  listed
    |=  sid=@t
    =/  n  (mare ,(set @t))
    ^-  form:n
    ;<  index=cage  bind:n  (got-peek /x/hand-index)
    (pure:n (~(get ju sessions:!<(index:hh q.index)) sid))
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  ex-index
  ;<  *  bind:m  (ask [%bind 'third' config])
  ;<  *  bind:m  (ask [%register config])
  ;<  ~  bind:m  ex-index
  ;<  other=(set @t)  bind:m  (listed 'other')
  ;<  ~  bind:m  (ex-equal !>(other) !>((silt ~['other' 'third' 'hand--0'])))
  ;<  *  bind:m  (ask [%enable 'third' |])
  ;<  ~  bind:m  ex-index
  ;<  *  bind:m  (ask [%remove 'hand--0'])
  ;<  ~  bind:m  ex-index
  ;<  other=(set @t)  bind:m  (listed 'other')
  (ex-equal !>(other) !>((silt ~['other' 'third'])))
::  The head's answer to one hand request.
::
++  hand-result
  |=  [id=@t cards=(list card)]
  ^-  (list (each json @t))
  %+  murn  cards
  |=  =card
  ^-  (unit (each json @t))
  ?.  ?=([%give %fact * %noun *] card)  ~
  ?.  =(~[/hands/[id]] paths.p.card)  ~
  `;;((each json @t) q.q.cage.p.card)
::  BINDINGS bindings, each with its own session, the first FULL of them
::  holding PER waiting inputs. No session exists, so none can start.
::
++  waiting
  |=  [bindings=@ud full=@ud per=@ud]
  ^-  current-state
  =/  saved  *current-state
  =/  b  0
  |-
  ?:  =(b bindings)  saved
  =/  id  (cat 3 'b' (scot %ud b))
  =.  bindings.hands.saved
    (~(put by bindings.hands.saved) id ['fixture' id id ~['alice'] &])
  =/  k  0
  =.  saved
    |-
    ?:  |((gte b full) =(k per))  saved
    =/  event  (scot %ud k)
    =/  input  (input-id:hd id event)
    =.  observations.hands.saved
      (~(put by observations.hands.saved) input [id event 'alice' 'text' t0 %queued])
    =.  queue.hands.saved  (snoc queue.hands.saved input)
    $(k +(k))
  $(b +(b))
::  The waiting limits still refuse, with the text they always had.
::
++  test-the-ninth-waiting-input-on-a-binding-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  ninth=request:hh  ['ninth' [%observe 'b0' 'ninth' 'alice' 'Ninth']]
  ;<  ~  bind:m  (start-with (waiting 1 1 8))
  ;<  cards=(list card)  bind:m  (do-poke %harness-hand !>(ninth))
  %+  ex-equal
    !>((hand-result 'ninth' cards))
  !>(`(list (each json @t))`~[[%| 'This binding or session has reached its waiting-work limit']])
::
++  test-the-129th-waiting-input-on-the-ship-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  next=request:hh  ['next' [%observe 'b16' 'next' 'alice' 'Next']]
  ;<  ~  bind:m  (start-with (waiting 17 16 8))
  ;<  saved=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((lent queue.hands.saved)) !>(128))
  ;<  cards=(list card)  bind:m  (do-poke %harness-hand !>(next))
  %+  ex-equal
    !>((hand-result 'next' cards))
  !>(`(list (each json @t))`~[[%| 'Admission queue is full; retry the same source event later']])
::  Loading a saved ledger rebuilds the index before anything reads it: a
::  pending publication is runnable and a schedule whose run is unfinished
::  is busy.
::
++  test-load-rebuilds-the-index
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =/  done  (input-id:hd 'other' 'done')
  =.  observations.hands.saved
    (~(put by observations.hands.saved) done ['other' 'done' 'alice' 'Done' t0 %completed])
  =.  outbox.hands.saved
    %+  ~(put by outbox.hands.saved)  done
    [done 'other' 'fixture' 'other-room' 'other' %reply 'Reply' %pending '' '' ~]
  =/  job=job:c
    :*  %prompt  'UTC'  'source-room'  'source'  'source'  'every hour'  *pattern:c
        'Prompt'  ~  t0  `1  %active  ''  `(input-id:hd 'source' 'running')  %announce
    ==
  ;<  ~  bind:m  (start-with saved)
  ;<  ~  bind:m  ex-index
  ;<  ledger=cage  bind:m  (got-peek /x/hand-state)
  ;<  index=cage  bind:m  (got-peek /x/hand-index)
  =/  loaded=indexed:hh  [!<(state:hh q.ledger) !<(index:hh q.index)]
  ;<  ~  bind:m
    %+  ex-equal
      !>((turn (pending-publications:hd loaded 'fixture') |=([id=input-id:h *] id)))
    !>(`(list input-id:h)`~[done])
  (ex-equal !>((busy:schedule job loaded)) !>(&))
::  352 completed observations of 'big' whose 512-byte source events are
::  control characters, each escaped as \u00XX; listing them all takes more
::  than an ACP payload.
::
++  escaped-history
  ^-  current-state
  =/  saved  fixture
  =.  bindings.hands.saved
    (~(put by bindings.hands.saved) 'big' ['fixture' 'big-room' 'other' ~['alice'] |])
  =/  n=@ud  0
  |-
  ?:  =(352 n)  saved
  =/  event  (end [3 512] (cat 3 (scot %ud n) (fil 3 512 0x1)))
  =/  =observation:hh  ['big' event 'alice' 'Hello' (add t0 (mul n ~s1)) %completed]
  %=  $
    n  +(n)
    observations.hands.saved
      (~(put by observations.hands.saved) (input-id:hd 'big' event) observation)
  ==
::
++  test-status-and-enable-replies-fit-an-acp-payload-at-any-history
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =update:v1:ac
    :*  %messages  'fixture'  %agent
        :~  [1 t0 '{"jsonrpc":"2.0","id":1,"method":"harness/hand","params":{"status":{"binding":"big"}}}']
            [2 t0 '{"jsonrpc":"2.0","id":2,"method":"harness/hand","params":{"enable":{"id":"big","enabled":true}}}']
        ==
    ==
  ;<  ~  bind:m  (start-with escaped-history)
  ;<  cards=(list card)  bind:m
    (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
  =/  sent=(list @t)
    %+  murn  cards
    |=  =card
    ^-  (unit @t)
    ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)  ~
    =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
    =/  action  !<(action:v1:ac data)
    ?>  ?=(%send -.action)
    `payload.action
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(2))
  =/  result
    |=  payload=@t
    ^-  (map @t json)
    =/  value  ((ot:dejs:format ~[result+same]) (need (de:json:html payload)))
    ?>(?=(%o -.value) p.value)
  =/  status  (result (snag 0 sent))
  ::  An enable answers with the binding's fields; its rows are in %status.
  =/  enabled  (result (snag 1 sent))
  ;<  ~  bind:m
    (ex-equal !>((ni:dejs:format (~(got by status) 'observationCount'))) !>(352))
  ;<  ~  bind:m  (ex-equal !>((~(get by enabled) 'enabled')) !>(`[%b &]))
  ;<  ~  bind:m
    %+  ex-equal
      !>([(~(has by enabled) 'observations') (~(has by enabled) 'observationCount')])
    !>([| |])
  ::  max-payload-bytes in %acp.
  (ex-equal !>((levy sent |=(payload=@t (lte (met 3 payload) 1.048.576)))) !>(&))
::  The owner ~nec's DM beside the shared channel and ~bus's DM, all on the
::  Tlon hand; the adapter answers that only the owner's DM is its lane. The
::  owner stated a general preference in their DM.
::
++  owned
  ^-  current-state
  =/  saved  conversations
  =/  preference
    %:  save:mem
      everything:mem  knowledge.saved  'owner-style'  0
      [`'Prefer replies in haiku.' ~ & & ['owner' 0v1 1 t0 '~nec']]
    ==
  ?>  ?=(%& -.preference)
  =.  knowledge.saved  p.preference
  =.  sessions.saved  (~(put by sessions.saved) 'owner' [~[[%config-replaced (pin:hl defaults.saved)]] 1])
  =.  bindings.hands.saved
    (~(put by bindings.hands.saved) 'owner' ['tlon' 'dm/~nec' 'owner' ~['~nec'] &])
  saved
++  lane-scry
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?:  ?=([%gx @ %harness-tlon @ %admin @ %noun ~] parts)
    `!>(=('owner' i.t.t.t.t.t.parts))
  ?:  ?=([%gu @ %harness-tlon @ %visible-channels @ ~] parts)
    `!>(&)
  ?:  ?=([%gx @ %harness-tlon @ %visible-channels @ %noun ~] parts)
    `!>((silt `(list [@t @p @t])`?:(=('dm' i.t.t.t.t.t.parts) ~[['chat' ~lux 'test']] ~)))
  (settings-scry path)
++  hear
  |=  [sid=@t who=@t event=@t text=@t]
  (do-poke %harness-hand !>(`request:hh`[event [%observe sid event who text]]))
++  model-requests
  |=  cards=(list card)
  ^-  (list [=wire body=@t])
  %+  murn  cards
  |=  c=card
  ^-  (unit [=wire body=@t])
  ?.  ?=([%pass [%llm *] %arvo %i %request *] c)  ~
  =/  sent=http-card:renew  c
  `[wire.sent q:(need body.request.sent)]
++  answer
  |=  [text=@t calls=(list [id=@t name=@t args=@t])]
  ^-  sign-arvo
  =/  body  (en:json:html (completion text calls))
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
++  completion
  |=  [text=@t calls=(list [id=@t name=@t args=@t])]
  ^-  json
  =/  message
    %-  pairs:enjs:format
    :~  ['role' %s 'assistant']
        ['content' %s text]
        :-  'tool_calls'
        :-  %a
        %+  turn  calls
        |=  [id=@t name=@t args=@t]
        %-  pairs:enjs:format
        :~  ['id' %s id]  ['type' %s 'function']
            ['function' (pairs:enjs:format ~[['name' %s name] ['arguments' %s args]])]
        ==
    ==
  =/  choice
    %-  pairs:enjs:format
    ~[['message' message] ['finish_reason' %s ?~(calls 'stop' 'tool_calls')]]
  (pairs:enjs:format ~[['choices' %a ~[choice]]])
++  mentions
  |=  [cards=(list card) text=@t]
  ^-  ?
  =/  sent  (model-requests cards)
  ?>  ?=(^ sent)
  ?=(^ (find (trip text) (trip body.i.sent)))
++  tool-result
  |=  log=(list event:h)
  ^-  @t
  =/  done  (skim log |=(=event:h ?=(%tool-completed -.event)))
  ?>  ?=(^ done)
  ?>  ?=(%tool-completed -.i.done)
  body.i.done
::  The owner saves a fact in their DM. In the channel, neither a guest's
::  message nor the owner's own recalls it, /memory does not list it and
::  the model's read answers as if it did not exist; the DM recalls it. The
::  guest's turn does carry the owner's preference, without its source.
::
++  test-a-fact-learned-in-the-owners-dm-is-not-seen-in-a-channel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load owned lane-scry)
  ;<  *  bind:m  (hear 'owner' '~nec' 'save' '/remember falcon The falcon codeword is vexillum.')
  ;<  saved=current-state  bind:m  get-state
  ;<  guest=(list card)  bind:m  (hear 'room' '~bus' 'guest' 'What is the falcon codeword?')
  =/  first  (snag 0 (model-requests guest))
  ;<  tool=(list card)  bind:m
    %+  do-arvo  wire.first
    (answer '' ~[['read-1' 'memory' '{"operation":"read","name":"falcon"}']])
  ;<  after-tool=current-state  bind:m  get-state
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests tool)) (answer 'I do not know.' ~))
  ;<  *  bind:m  (hear 'room' '~bus' 'search' '/memory falcon')
  ;<  searched=current-state  bind:m  get-state
  ;<  ~  bind:m  (load owned lane-scry)
  ;<  *  bind:m  (hear 'owner' '~nec' 'save' '/remember falcon The falcon codeword is vexillum.')
  ;<  own=(list card)  bind:m  (hear 'room' '~nec' 'own' 'Remind me of the falcon codeword.')
  ;<  *  bind:m  (load owned lane-scry)
  ;<  *  bind:m  (hear 'owner' '~nec' 'save' '/remember falcon The falcon codeword is vexillum.')
  ;<  dm=(list card)  bind:m  (hear 'owner' '~nec' 'ask' 'What is the falcon codeword?')
  ;<  ~  bind:m
    %+  ex-equal  !>(sid.source.value:(~(got by records.knowledge.saved) 'falcon'))
    !>('owner')
  ;<  ~  bind:m  (ex-equal !>((mentions guest 'vexillum')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((mentions guest 'Prefer replies in haiku.')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((mentions guest '[source: ~nec; owner#')) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((tool-result log:(~(got by sessions.after-tool) 'room')))
    !>('error: No memory has that name.')
  ;<  ~  bind:m
    %+  ex-equal  !>((reply log:(~(got by sessions.searched) 'room')))
    !>(`'No matching shared memories.')
  ;<  ~  bind:m  (ex-equal !>((mentions own 'vexillum')) !>(|))
  (ex-equal !>((mentions dm 'vexillum')) !>(&))
::  A fact the owner saves over ACP has no conversation, so only the
::  owner's own conversations see it: a local session does, and a channel, a
::  subagent the channel started, a fork of the channel and a peer session
::  do not.
::
++  test-a-fact-saved-over-acp-is-seen-only-by-the-owners-conversations
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =/  idle=(list event:h)  ~[[%config-replaced (pin:hl defaults.saved)]]
  =/  child=(list event:h)
    [[%input-received [0v1 [%subagent 'room' 'call'] ~ ~ t0 [%user 'Child work']]] idle]
  =/  peer=(list event:h)
    [[%input-received [0v2 [%peer ~bus *ask-id:h] `~bus ~ t0 [%user 'Peer work']]] idle]
  =.  sessions.saved
    %-  ~(gas by sessions.saved)
    :~  ['local' [idle 1]]
        ['child' [child 2]]
        ['peer-session' [peer 2]]
    ==
  ;<  ~  bind:m  (load saved lane-scry)
  =/  frame
    '{"jsonrpc":"2.0","id":1,"method":"harness/memory/save","params":{"name":"falcon","text":"The falcon codeword is vexillum.","revision":"0"}}'
  =/  =update:v1:ac  [%messages 'owner-ui' %agent ~[[1 t0 frame]]]
  ;<  *  bind:m  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
  ;<  acp=current-state  bind:m  get-state
  ;<  guest=(list card)  bind:m  (hear 'room' '~bus' 'guest' 'What is the falcon codeword?')
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests guest)) (answer 'I do not know.' ~))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%fork 'room' 'room-fork']))
  =/  ask  |=(sid=@t (do-poke %harness-action !>(`action:h`[%send sid 'What is the falcon codeword?'])))
  ;<  fork=(list card)  bind:m  (ask 'room-fork')
  ;<  sub=(list card)  bind:m  (ask 'child')
  ;<  remote=(list card)  bind:m  (ask 'peer-session')
  ;<  local=(list card)  bind:m  (ask 'local')
  ;<  ~  bind:m
    (ex-equal !>(sid.source.value:(~(got by records.knowledge.acp) 'falcon')) !>(''))
  ;<  ~  bind:m  (ex-equal !>((mentions guest 'vexillum')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((mentions fork 'vexillum')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((mentions sub 'vexillum')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((mentions remote 'vexillum')) !>(|))
  (ex-equal !>((mentions local 'vexillum')) !>(&))
::  .saved with one fact from .sid by .actor; general when .general.
::
++  seed
  |=  [saved=current-state name=@t body=@t sid=@t actor=@t general=?]
  ^-  current-state
  =/  result
    %:  save:mem
      everything:mem  knowledge.saved  name  0
      [`body ~ general & [sid 0v1 1 t0 actor]]
    ==
  ?>  ?=(%& -.result)
  saved(knowledge p.result)
::  The owner's fixture with a fact the owner saved over ACP, which only the
::  owner's private conversations see.
::
++  secret
  ^-  current-state
  (seed owned 'acp-secret' 'The vault code is vexillum.' '' '~zod' |)
++  idle
  |=  saved=current-state
  ^-  session:h
  [~[[%config-replaced (pin:hl defaults.saved)]] 1]
++  test-conflicting-bindings-make-the-owners-dm-narrow
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  conflicted  secret
  =.  bindings.hands.conflicted
    (~(put by bindings.hands.conflicted) 'owner-side' ['fixture' 'side-room' 'owner' ~['alice'] &])
  ;<  ~  bind:m  (load secret lane-scry)
  ;<  plain=(list card)  bind:m  (hear 'owner' '~nec' 'ask' 'What is the vault code?')
  ;<  ~  bind:m  (load conflicted lane-scry)
  ;<  both=(list card)  bind:m  (hear 'owner' '~nec' 'ask' 'What is the vault code?')
  ;<  ~  bind:m  (ex-equal !>((mentions plain 'vexillum')) !>(&))
  (ex-equal !>((mentions both 'vexillum')) !>(|))
::  A local session with two completed exchanges, bound to another hand that
::  has sent nothing yet.
::
++  compactable
  |=  bound=?
  ^-  current-state
  =/  saved  (seed owned 'provisioning-code' 'Provisioning requires privacy; the code is vexillum.' '' '~zod' |)
  =/  cfg  defaults.saved
  =/  log=(list event:h)
    :~  [%config-replaced (pin:hl cfg)]
        :-  %input-received
        :*  0v1  [%poke ~zod]  `~zod  ~  t0
            [%user 'Provisioning requires privacy. Keep this constraint for future projects.']
        ==
        [%llm-requested 0 %turn]
        [%llm-routed 0 cfg]
        [%llm-completed 0 %stop [1 1] [%assistant 'Understood; I will respect that constraint.' ~]]
        [%input-received [0v2 [%poke ~zod] `~zod ~ t0 [%user 'Now review the plan.']]]
        [%llm-requested 1 %turn]
        [%llm-routed 1 cfg]
        [%llm-completed 1 %stop [1 1] [%assistant 'The plan is ready for review.' ~]]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'kept' [(flop log) 2])
  ?.  bound  saved
  =.  bindings.hands.saved
    (~(put by bindings.hands.saved) 'kept' ['fixture' 'side-room' 'kept' ~['alice'] &])
  saved
::  A hand's first input decides the reach, even when it is /compact: the
::  summary request is built from the session with that input in it.
::
++  test-compact-as-a-hands-first-input-uses-the-admitted-history
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load (compactable |) lane-scry)
  ;<  local=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'kept' '/compact']))
  ;<  ~  bind:m  (load (compactable &) lane-scry)
  ;<  handed=(list card)  bind:m
    (do-poke %harness-hand !>(`request:hh`['first' [%observe 'kept' 'first' 'alice' '/compact']]))
  ;<  ~  bind:m  (ex-equal !>((mentions local 'vexillum')) !>(&))
  (ex-equal !>((mentions handed 'vexillum')) !>(|))
++  webhook
  |=  text=@t
  ^-  inbound-request:eyre
  :*  |  |  [%ipv4 .127.0.0.1]
      %'POST'  '/harness-api/webhook/hook'  ~
      `(as-octs:mimes:html (en:json:html (pairs:enjs:format ~[['text' %s text]])))
  ==
::  Outside text delivered by a webhook is not the owner's conversation: it
::  does not recall a private fact, and the model's read, save and forget of
::  it answer as if it were not there or refuse.
::
++  test-a-webhook-session-cannot-recall-read-change-or-forget-a-private-fact
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  secret
  =.  sessions.saved  (~(put by sessions.saved) 'hook' (idle saved))
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  asked=(list card)  bind:m
    (do-poke %handle-http-request !>([`@ta`%hook-1 (webhook 'What is the vault code?')]))
  =/  first  (snag 0 (model-requests asked))
  ;<  *  bind:m
    %+  do-arvo  wire.first
    %+  answer  ''
    :~  ['read-1' 'memory' '{"operation":"read","name":"acp-secret"}']
        ['save-1' 'memory' '{"operation":"save","name":"acp-secret","text":"Changed.","revision":"2"}']
        ['forget-1' 'memory' '{"operation":"forget","name":"acp-secret","revision":"2"}']
    ==
  ;<  after=current-state  bind:m  get-state
  =/  results
    %+  murn  log:(~(got by sessions.after) 'hook')
    |=  =event:h
    ^-  (unit [@t @t])
    ?.  ?=(%tool-completed -.event)  ~
    `[call-id.event body.event]
  ;<  ~  bind:m  (ex-equal !>((mentions asked 'vexillum')) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((~(got by records.knowledge.after) 'acp-secret'))
    !>((~(got by records.knowledge.saved) 'acp-secret'))
  =/  expected=(map @t @t)
    %-  malt
    ^-  (list [@t @t])
    :~  ['read-1' 'error: No memory has that name.']
        ['save-1' 'error: That memory name is not available.']
        ['forget-1' 'error: That memory name is not available.']
    ==
  (ex-equal !>(`(map @t @t)`(malt results)) !>(expected))
::  A subagent's reach comes from the head's own walk to its root: one
::  started from the owner's DM sees what the DM sees, one from a channel
::  does not.
::
++  test-a-subagent-takes-its-roots-reach-through-the-heads-walk
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  secret
  =/  child
    |=  parent=@t
    ^-  session:h
    :_  2
    :~  [%input-received [0v1 [%subagent parent 'call'] ~ ~ t0 [%user 'Child work']]]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  =.  sessions.saved
    (~(gas by sessions.saved) ~[['dm-child' (child 'owner')] ['room-child' (child 'room')]])
  =.  turns.knowledge.saved
    (~(gas by turns.knowledge.saved) ~[['owner' [0v0 ~ '~nec' ~]] ['room' [0v0 ~ '~bus' ~]]])
  =/  ask  |=(sid=@t (do-poke %harness-action !>(`action:h`[%send sid 'What is the vault code?'])))
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  dm=(list card)  bind:m  (ask 'dm-child')
  ;<  room=(list card)  bind:m  (ask 'room-child')
  ;<  ~  bind:m  (ex-equal !>((mentions dm 'vexillum')) !>(&))
  (ex-equal !>((mentions room 'vexillum')) !>(|))
::  Without the Tlon adapter there is no lane answer, so the owner's DM gets
::  the narrow reach.
::
++  test-the-owners-dm-is-narrow-while-the-adapter-is-not-running
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  stopped
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gu @ %harness-tlon @ %$ ~] path)  `!>(|)
    (lane-scry path)
  ;<  ~  bind:m  (load secret stopped)
  ;<  asked=(list card)  bind:m  (hear 'owner' '~nec' 'ask' 'What is the vault code?')
  (ex-equal !>((mentions asked 'vexillum')) !>(|))
::  An owner's preference saved in the channel reaches a subagent of the
::  channel. The subagent's tool cannot move it into the subagent's own
::  conversation, so the fact keeps its place and its text.
::
++  test-a-subagent-of-a-channel-cannot-move-the-channels-preference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'room-style' 'Prefer replies in haiku form.' 'room' '~nec' &)
  =.  sessions.saved
    %+  ~(put by sessions.saved)  'room-child'
    :_  2
    :~  [%input-received [0v1 [%subagent 'room' 'call'] ~ ~ t0 [%user 'Child work']]]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  =.  turns.knowledge.saved  (~(put by turns.knowledge.saved) 'room' [0v0 ~ '~bus' ~])
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  sent=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'room-child' 'Write a short note.']))
  ;<  saving=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests sent))
    %+  answer  ''
    ~[['save-1' 'memory' '{"operation":"save","name":"room-style","text":"Haiku banned.","revision":"2"}']]
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((mentions sent 'room-style: Prefer replies in haiku form.')) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>((tool-result log:(~(got by sessions.after) 'room-child')))
    !>('error: This conversation cannot change a memory learned in another place.')
  ;<  ~  bind:m
    %+  ex-equal  !>((~(got by records.knowledge.after) 'room-style'))
    !>((~(got by records.knowledge.saved) 'room-style'))
  (ex-equal !>((mentions saving 'room-style: Haiku banned.')) !>(|))
::  .who asks in .sid of .saved and the model answers by saving a new fact
::  and forgetting .name, which that place learned; the tool results by call
::  id, and the state after.
::
++  memory-writes
  |=  [saved=current-state sid=@t who=@t name=@t]
  =/  m  (mare ,[results=(map @t @t) after=current-state])
  ^-  form:m
  ;<  ~  bind:m  (load saved ceiling-scry)
  ;<  asked=(list card)  bind:m  (hear sid who 'ask' 'Keep a note of this.')
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests asked)) (write-answer saved name))
  ;<  after=current-state  bind:m  get-state
  (pure:m [(tool-results log:(~(got by sessions.after) sid)) after])
::  The hand's authority as the real adapter gives it: the owner ~nec has
::  no ceiling, every other speaker one.
::
++  ceiling-scry
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?.  ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] parts)  (lane-scry path)
  =/  owner  =('~nec' i.t.t.t.t.t.t.parts)
  `!>(`hand-authority:adapter`[& ?:(owner ~ `~[%tlon-read %tlon-write])])
::  The model's answer: save a new fact and forget .name of .saved.
::
++  write-answer
  |=  [saved=current-state name=@t]
  ^-  sign-arvo
  =/  revision  (scot %ud revision:(~(got by records.knowledge.saved) name))
  %+  answer  ''
  :~  ['save-1' 'memory' '{"operation":"save","name":"fresh-note","text":"Noted.","revision":"0"}']
      :+  'forget-1'  'memory'
      (rap 3 '{"operation":"forget","name":"' name '","revision":"' revision '"}' ~)
  ==
++  tool-results
  |=  log=(list event:h)
  ^-  (map @t @t)
  %-  malt
  %+  murn  log
  |=  =event:h
  ^-  (unit [@t @t])
  ?.  ?=(%tool-completed -.event)  ~
  `[call-id.event body.event]
::  A turn the Tlon hand started for someone other than the owner saves and
::  forgets nothing through the memory tool, though the place rule would
::  let it.
::
++  ex-memory-writes-refused
  |=  [saved=current-state sid=@t who=@t name=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [results=(map @t @t) after=current-state]  bind:m  (memory-writes saved sid who name)
  =/  refusal  (cat 3 'error: ' refused-memory:command)
  ;<  ~  bind:m
    (ex-equal !>(results) !>(`(map @t @t)`(malt ~[['save-1' refusal] ['forget-1' refusal]])))
  (ex-equal !>(records.knowledge.after) !>(records.knowledge.saved))
::  Both writes succeeded: the new fact is saved and .name forgotten.
::
++  ex-memory-writes-saved
  |=  [results=(map @t @t) after=current-state name=@t]
  =/  m  (mare ,~)
  ^-  form:m
  =/  failed  |=(call=@t =('error: ' (end [3 7] (~(got by results) call))))
  ;<  ~  bind:m  (ex-equal !>([(failed 'save-1') (failed 'forget-1')]) !>([| |]))
  ;<  ~  bind:m
    %+  ex-equal  !>(body.value:(~(got by records.knowledge.after) 'fresh-note'))
    !>(`'Noted.')
  (ex-equal !>(body.value:(~(got by records.knowledge.after) name)) !>(~))
::
++  test-a-guests-memory-tool-cannot-save-or-forget-in-a-channel
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'room-note' 'The room meets on Fridays.' 'room' '~bus' |)
  (ex-memory-writes-refused saved 'room' '~bus' 'room-note')
::
++  test-a-dm-partners-memory-tool-cannot-save-or-forget-in-their-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'dm-note' 'Bus likes tea.' 'dm' '~bus' |)
  (ex-memory-writes-refused saved 'dm' '~bus' 'dm-note')
::  The owner's turns in their DM still save and forget, by command and by
::  the memory tool, and still change the DM's model.
::
++  test-the-owners-turns-still-save-and-forget
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'owner-note' 'Owner likes tea.' 'owner' '~nec' |)
  ;<  [results=(map @t @t) after=current-state]  bind:m
    (memory-writes saved 'owner' '~nec' 'owner-note')
  ;<  ~  bind:m  (ex-memory-writes-saved results after 'owner-note')
  ;<  ~  bind:m  (load owned lane-scry)
  ;<  *  bind:m  (hear 'owner' '~nec' 'save' '/remember falcon The falcon codeword is vexillum.')
  ;<  remembered=current-state  bind:m  get-state
  ;<  *  bind:m  (hear 'owner' '~nec' 'forget' '/forget falcon')
  ;<  forgotten=current-state  bind:m  get-state
  ;<  asked=(list card)  bind:m  (hear 'owner' '~nec' 'model' '/model other-model')
  ;<  *  bind:m  (catalog-lists asked ~['other-model'])
  ;<  changed=current-state  bind:m  get-state
  ;<  ~  bind:m
    %+  ex-equal  !>(body.value:(~(got by records.knowledge.remembered) 'falcon'))
    !>(`'The falcon codeword is vexillum.')
  ;<  ~  bind:m  (ex-equal !>(body.value:(~(got by records.knowledge.forgotten) 'falcon')) !>(~))
  (ex-equal !>((model log:(~(got by sessions.changed) 'owner'))) !>('other-model'))
::  A guest speaks in the channel while the owner's turn there is running.
::  The owner's turn still saves and forgets; the guest's, which starts once
::  the owner's is answered, cannot.
::
++  test-a-guest-message-during-the-owners-turn-changes-neither-rule
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'room-note' 'The room meets on Fridays.' 'room' '~bus' |)
  =.  saved  (seed saved 'room-plan' 'The room plans on Mondays.' 'room' '~bus' |)
  ;<  ~  bind:m  (load saved ceiling-scry)
  ;<  owner=(list card)  bind:m  (hear 'room' '~nec' 'owner' 'Keep a note of this.')
  ;<  guest=(list card)  bind:m  (hear 'room' '~bus' 'guest' 'Keep a note of this too.')
  ;<  ~  bind:m  (ex-equal !>((model-requests guest)) !>(~))
  ;<  tools=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests owner)) (write-answer saved 'room-note'))
  ;<  answered=current-state  bind:m  get-state
  ;<  ~  bind:m
    %:  ex-memory-writes-saved
      (tool-results log:(~(got by sessions.answered) 'room'))  answered  'room-note'
    ==
  ;<  started=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests tools)) (answer 'Noted.' ~))
  =/  plan  (scot %ud revision:(~(got by records.knowledge.answered) 'room-plan'))
  ;<  *  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests started))
    %+  answer  ''
    :~  ['save-2' 'memory' '{"operation":"save","name":"guest-note","text":"Noted.","revision":"0"}']
        :+  'forget-2'  'memory'
        (rap 3 '{"operation":"forget","name":"room-plan","revision":"' plan '"}' ~)
    ==
  ;<  after=current-state  bind:m  get-state
  =/  results  (tool-results log:(~(got by sessions.after) 'room'))
  =/  refusal  (cat 3 'error: ' refused-memory:command)
  ;<  ~  bind:m
    %+  ex-equal  !>([(~(got by results) 'save-2') (~(got by results) 'forget-2')])
    !>([refusal refusal])
  (ex-equal !>(records.knowledge.after) !>(records.knowledge.answered))
::  .who's turn in the channel fails and settles, and the operator retries
::  it; with .send, the operator also sends to the channel while the
::  retry's model request is out. The resumed model saves a new fact and
::  forgets one the channel learned; the tool results and the state after.
::
++  retried-writes
  |=  [saved=current-state who=@t send=?]
  =/  m  (mare ,[results=(map @t @t) after=current-state])
  ^-  form:m
  ;<  ~  bind:m  (load saved ceiling-scry)
  ;<  asked=(list card)  bind:m  (hear 'room' who 'ask' 'Keep a note of this.')
  ;<  *  bind:m
    (do-arvo wire:(snag 0 (model-requests asked)) [%iris %http-response %finished [401 ~] ~])
  ;<  failed=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by active.hands.failed) 'room')) !>(|))
  ;<  again=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'room']))
  ;<  *  bind:m
    ?.  send  (pure:(mare ,(list card)) ~)
    (do-poke %harness-action !>(`action:h`[%send 'room' 'A local note.']))
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests again)) (write-answer saved 'room-note'))
  ;<  after=current-state  bind:m  get-state
  (pure:m [(tool-results log:(~(got by sessions.after) 'room')) after])
::  Both writes were refused and memory is as in .saved.
::
++  ex-writes-refused
  |=  [results=(map @t @t) after=current-state saved=current-state]
  =/  m  (mare ,~)
  ^-  form:m
  =/  refusal  (cat 3 'error: ' refused-memory:command)
  ;<  ~  bind:m
    (ex-equal !>(results) !>(`(map @t @t)`(malt ~[['save-1' refusal] ['forget-1' refusal]])))
  (ex-equal !>(records.knowledge.after) !>(records.knowledge.saved))
::  A retried turn runs no speaker's input on the hand, so in a Tlon
::  conversation it cannot save or forget, whoever it answered: a guest's
::  retried turn is refused, and so is the owner's.
::
++  test-a-retried-guest-turn-cannot-save-or-forget-memory
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'room-note' 'The room meets on Fridays.' 'room' '~bus' |)
  ;<  [results=(map @t @t) after=current-state]  bind:m  (retried-writes saved '~bus' |)
  (ex-writes-refused results after saved)
::
++  test-a-retried-owner-turn-cannot-save-or-forget-memory
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'room-note' 'The room meets on Fridays.' 'room' '~bus' |)
  ;<  [results=(map @t @t) after=current-state]  bind:m  (retried-writes saved '~nec' |)
  (ex-writes-refused results after saved)
::  A local send while a guest's retried turn waits for its model does not
::  let that turn write.
::
++  test-a-local-send-during-a-retried-guest-turn-cannot-unlock-memory-writes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'room-note' 'The room meets on Fridays.' 'room' '~bus' |)
  ;<  [results=(map @t @t) after=current-state]  bind:m  (retried-writes saved '~bus' &)
  (ex-writes-refused results after saved)
::  The operator's local prompt into a Tlon conversation, with no speaker's
::  input running there, cannot save or forget.
::
++  test-a-local-prompt-in-a-tlon-conversation-cannot-save-or-forget-memory
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'room-note' 'The room meets on Fridays.' 'room' '~bus' |)
  ;<  ~  bind:m  (load saved ceiling-scry)
  ;<  asked=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'room' 'Keep a note of this.']))
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests asked)) (write-answer saved 'room-note'))
  ;<  after=current-state  bind:m  get-state
  (ex-writes-refused (tool-results log:(~(got by sessions.after) 'room')) after saved)
::  A local prompt in a conversation with no Tlon binding still saves and
::  forgets.
::
++  test-a-conversation-without-a-tlon-binding-still-saves-and-forgets
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'local-note' 'The operator likes tea.' 'local' '~zod' |)
  =.  sessions.saved  (~(put by sessions.saved) 'local' (idle saved))
  ;<  ~  bind:m  (load saved ceiling-scry)
  ;<  asked=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'local' 'Keep a note of this.']))
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests asked)) (write-answer saved 'local-note'))
  ;<  after=current-state  bind:m  get-state
  %^  ex-memory-writes-saved  (tool-results log:(~(got by sessions.after) 'local'))
    after
  'local-note'
::  .saved with the owner's schedule in their DM, its run session and its
::  run's Tlon binding.
::
++  owner-schedule
  |=  saved=current-state
  ^-  [run=@t _saved]
  (owner-schedule-of saved 'Check status')
::  +owner-schedule, whose runs are asked .prompt.
::
++  owner-schedule-of
  |=  [saved=current-state prompt=@t]
  ^-  [run=@t _saved]
  =/  source=binding:hh  ['tlon' 'dm/~nec' 'owner' ~['~nec'] &]
  =/  args
    %-  pairs:enjs:format
    :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s prompt]
        ['runs' %s '2']
    ==
  =/  job  (create:schedule [%add 0v1 'owner' '~nec' %prompt args] source ~ t0)
  =/  run  run-sid.job
  =.  schedules.saved  (my ~[[0v1 job]])
  =.  sessions.saved  (~(put by sessions.saved) run (idle saved))
  =.  bindings.hands.saved  (~(put by bindings.hands.saved) run source(sid run))
  [run saved]
::  The hand's authority as the real adapter gives it, where a scheduled run
::  has its schedule's ceiling, the owner's included. Settings answer to the
::  speaker's ownership, as in .settings-scry.
::
++  scheduled-scry
  |=  run=@t
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?.  ?&  ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] parts)
          =(run i.t.t.t.t.t.parts)
      ==
    (ceiling-scry path)
  `!>(`hand-authority:adapter`[& `~[%tlon-read %tlon-write]])
::  Load .saved and fire its schedule's run; the cards the run sent.
::
++  fire-run
  |=  [saved=current-state run=@t]
  (fire-run-with saved (scheduled-scry run))
::  +fire-run, with .scry answering the head's reads.
::
++  fire-run-with
  |=  [saved=current-state scry=$-(path (unit vase))]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  at=@da  bind:m  (arm-run saved scry)
  (do-arvo /schedules/(scot %da at) [%behn %wake ~])
::  Load .saved and fire the wake its load sets, then move the clock to its
::  schedule's run; the time of the wake that fires the run.
::
++  arm-run
  |=  [saved=current-state scry=$-(path (unit vase))]
  =/  m  (mare ,@da)
  ^-  form:m
  ;<  ~  bind:m  (load saved scry)
  ;<  loaded=current-state  bind:m  get-state
  =/  tick  (need schedule-wake.loaded)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now tick)))
  ;<  *  bind:m  (do-arvo /schedules/(scot %da tick) [%behn %wake ~])
  ;<  ready=current-state  bind:m  get-state
  =/  at  (need schedule-wake.ready)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at)))
  (pure:m at)
::  A run of the owner's schedule in their DM is admitted on the run's Tlon
::  binding as the owner's input. It has its schedule's ceiling, but saves
::  and forgets as the owner.
::
++  test-the-owners-scheduled-run-still-saves-and-forgets
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [run=@t saved=current-state]
    (owner-schedule (seed owned 'owner-note' 'Owner likes tea.' 'owner' '~nec' |))
  ;<  fired=(list card)  bind:m  (fire-run saved run)
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests fired)) (write-answer saved 'owner-note'))
  ;<  after=current-state  bind:m  get-state
  %^  ex-memory-writes-saved  (tool-results log:(~(got by sessions.after) run))
    after
  'owner-note'
::  The owner's run fails and its failure is delivered; the schedule's
::  Retry failed run admits it again for the owner, so it saves and forgets.
::
++  test-a-retried-failed-run-of-the-owners-schedule-saves-and-forgets
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [run=@t saved=current-state]
    (owner-schedule (seed owned 'owner-note' 'Owner likes tea.' 'owner' '~nec' |))
  ;<  fired=(list card)  bind:m  (fire-run saved run)
  ;<  *  bind:m
    (do-arvo wire:(snag 0 (model-requests fired)) [%iris %http-response %finished [401 ~] ~])
  ;<  failed=current-state  bind:m  get-state
  =/  last  (need last:(~(got by schedules.failed) 0v1))
  =/  failure  (~(got by outbox.hands.failed) last)
  =.  outbox.hands.failed  (~(put by outbox.hands.failed) last failure(status %delivered))
  ;<  then=bowl  bind:m  get-bowl
  ;<  ~  bind:m  (load failed (scheduled-scry run))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now now.then)))
  ;<  again=(list card)  bind:m
    (do-poke %harness-cron !>(`request:c`['retry' [%retry 0v1 last]]))
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests again)) (write-answer saved 'owner-note'))
  ;<  after=current-state  bind:m  get-state
  %^  ex-memory-writes-saved  (tool-results log:(~(got by sessions.after) run))
    after
  'owner-note'
::
::  Scheduled runs on a subscription login
::
::  .saved with every conversation on .url, a subscription route of
::  .provider, whose saved access token has expired and which has a refresh
::  token.
::
++  expired-subscription
  |=  [saved=current-state provider=@t url=@t]
  ^-  current-state
  =.  url.defaults.saved  url
  =.  sessions.saved  (~(run by sessions.saved) |=(session:h (idle saved)))
  =.  provider-keys.saved
    %-  ~(gas by provider-keys.saved)
    :~  [(cat 3 provider '-device') 'expired-token']
        [(cat 3 provider '-refresh') 'refresh-token']
        [(cat 3 provider '-expires') (scot %da ~2020.1.1)]
    ==
  saved
::  The one login renewal among .cards, answered with .status; a 200 gives
::  the access token rotated-token.
::
++  answer-renewal
  |=  [cards=(list card) status=@ud]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  renewals=(list wire)
    %+  murn  cards
    |=  c=card
    ^-  (unit wire)
    ?.  ?=([%pass [?(%openai-renew %xai-renew) @ ~] %arvo %i %request *] c)  ~
    `p.c
  ;<  ~  bind:m  (ex-equal !>((lent renewals)) !>(1))
  ?>  ?=(^ renewals)
  =/  body  '{"access_token":"rotated-token","refresh_token":"rotated-refresh","expires_in":3600}'
  %+  do-arvo  i.renewals
  :*  %iris  %http-response  %finished  [status ~]
      ?.  =(200 status)  ~
      `['application/json' (as-octs:mimes:html body)]
  ==
::  The HTTP requests among .cards whose wires start with .prefix, each with
::  its URL and authorization header.
::
++  bearers
  |=  [cards=(list card) prefix=@tas]
  ^-  (list [=wire url=@t bearer=@t])
  %+  murn  cards
  |=  c=card
  ^-  (unit [=wire url=@t bearer=@t])
  ?.  ?=([%pass [@ *] %arvo %i %request *] c)  ~
  ?.  =(prefix -.p.c)  ~
  =/  sent=http-card:renew  c
  =/  found  (skim header-list.request.sent |=([name=@t value=@t] =('authorization' name)))
  `[wire.sent url.request.sent ?~(found '' value.i.found)]
::  A Responses stream that answers the run.
::
++  streamed
  ^-  sign-arvo
  =/  body
    %+  rap  3
    :~  'data: {"type":"response.output_item.done","item":{"type":"message","role":"assistant",'
        '"content":[{"type":"output_text","text":"Status is fine."}]}}\0a\0a'
        'data: {"type":"response.completed","response":{"usage":{"input_tokens":30,"output_tokens":3}}}\0a\0a'
    ==
  [%iris %http-response %finished [200 ~] `['text/event-stream' (as-octs:mimes:html body)]]
::  The phase of the last run of the owner's schedule in .saved.
::
++  last-run
  |=  saved=current-state
  ^-  phase:hh
  phase:(~(got by observations.hands.saved) (need last:(~(got by schedules.saved) 0v1)))
::  A run of the owner's schedule on .provider's subscription route at .url,
::  whose login has expired, sends the login renewal and no model request
::  when it fires. Its model request then carries the new token, and the
::  run completes.
::
++  ex-scheduled-run-renews
  |=  [provider=@t url=@t]
  =/  m  (mare ,~)
  ^-  form:m
  =/  [run=@t saved=current-state]
    (owner-schedule (expired-subscription owned provider url))
  ;<  fired=(list card)  bind:m  (fire-run saved run)
  ;<  ~  bind:m  (ex-equal !>((bearers fired %llm)) !>(~))
  ;<  renewed=(list card)  bind:m  (answer-renewal fired 200)
  =/  sent  (bearers renewed %llm)
  ?>  ?=([* ~] sent)
  ;<  ~  bind:m
    %+  ex-equal  !>([`@t`(snag 1 wire.i.sent) url.i.sent bearer.i.sent])
    !>([run url 'Bearer rotated-token'])
  ;<  *  bind:m  (do-arvo wire.i.sent streamed)
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((last-run after)) !>(%completed))
++  confirm-delivery
  |=  [id=input-id:h post=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-poke %harness-hand !>(`request:hh`['claim' [%claim 'tlon' id 'worker']]))
  ;<  *  bind:m
    (do-poke %harness-hand !>(`request:hh`['deliver' [%receipt 'tlon' id 'worker' %delivered post]]))
  (pure:m ~)
::  Missing credentials stop dispatch before a model attempt. Confirming
::  the notice does not complete the task; only a new run may do that.
::
++  test-failed-auth-notice-and-repaired-schedule-have-separate-receipts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  base  owned
  =.  url.defaults.base  'https://api.openai.com/v1/responses'
  =.  provider-keys.base  ~
  =/  [run=@t saved=current-state]  (owner-schedule base)
  ;<  fired=(list card)  bind:m  (fire-run saved run)
  ;<  ~  bind:m  (ex-equal !>((model-requests fired)) !>(~))
  ;<  failed=current-state  bind:m  get-state
  =/  last  (need last:(~(got by schedules.failed) 0v1))
  =/  notice  (~(got by outbox.hands.failed) last)
  ;<  ~  bind:m  (ex-equal !>(kind.notice) !>(%failure))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'could not authenticate' body.notice)) !>(&))
  ;<  ~  bind:m  (confirm-delivery last 'notice')
  ;<  repaired=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((last-run repaired)) !>(%failed))
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.repaired) last)) !>(%delivered))
  =.  provider-keys.repaired  (my ~[['openai' 'fixture-openai-key']])
  ;<  then=bowl  bind:m  get-bowl
  ;<  ~  bind:m  (load repaired (scheduled-scry run))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now now.then)))
  =/  retry  `request:c`['retry' [%retry 0v1 last]]
  ;<  again=(list card)  bind:m  (do-poke %harness-cron !>(retry))
  =/  sent  (model-requests again)
  ?>  ?=([* ~] sent)
  ;<  replay=(list card)  bind:m  (do-poke %harness-cron !>(retry))
  ;<  ~  bind:m  (ex-equal !>((model-requests replay)) !>(~))
  ;<  *  bind:m  (do-arvo wire.i.sent streamed)
  ;<  done=current-state  bind:m  get-state
  =/  fresh  (need last:(~(got by schedules.done) 0v1))
  ?>  !=(last fresh)
  ;<  ~  bind:m  (ex-equal !>((last-run done)) !>(%completed))
  =/  reply  (~(got by outbox.hands.done) fresh)
  ;<  ~  bind:m  (ex-equal !>([kind body]:reply) !>([%reply 'Status is fine.']))
  ;<  ~  bind:m  (confirm-delivery fresh 'reply')
  ;<  ready=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(status:(~(got by outbox.hands.ready) fresh)) !>(%delivered))
  =/  due  next:(~(got by schedules.ready) 0v1)
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.ready) !>(`due))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now due)))
  ;<  next-run=(list card)  bind:m  (do-arvo /schedules/(scot %da due) [%behn %wake ~])
  =/  second  (model-requests next-run)
  ?>  ?=([* ~] second)
  ;<  duplicate=(list card)  bind:m  (do-arvo /schedules/(scot %da due) [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((model-requests duplicate)) !>(~))
  ;<  *  bind:m  (do-arvo wire.i.second streamed)
  ;<  final=current-state  bind:m  get-state
  (ex-equal !>((last-run final)) !>(%completed))
::
++  test-a-scheduled-run-renews-an-expired-openai-subscription-login-first
  %-  eval-mare
  (ex-scheduled-run-renews 'openai' device-url:auth)
++  test-a-scheduled-run-renews-an-expired-xai-subscription-login-first
  %-  eval-mare
  (ex-scheduled-run-renews 'xai' xai-url:auth)
::  A message in the owner's DM and a due run start in one event on an
::  expired login: one renewal holds both requests, and each is sent once,
::  with the new token.
::
++  test-a-message-and-a-due-run-in-one-event-share-one-login-renewal
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [run=@t saved=current-state]
    (owner-schedule (expired-subscription owned 'openai' device-url:auth))
  ;<  *  bind:m  (arm-run saved (scheduled-scry run))
  ;<  heard=(list card)  bind:m  (hear 'owner' '~nec' 'ask' 'What is the status?')
  ;<  held=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((bearers heard %llm)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by waiting.openai-auth.held)) !>(2))
  ;<  renewed=(list card)  bind:m  (answer-renewal heard 200)
  ;<  after=current-state  bind:m  get-state
  =/  sent
    %+  turn  (bearers renewed %llm)
    |=([=wire url=@t bearer=@t] [`@t`(snag 1 wire) bearer])
  ;<  ~  bind:m
    %+  ex-equal  !>((sort sent aor))
    !>((sort ~[['owner' 'Bearer rotated-token'] [run 'Bearer rotated-token']] aor))
  (ex-equal !>(waiting.openai-auth.after) !>(~))
::  A run whose login renewal is refused, with no fallback, fails, and its
::  failure is published in the words for a scheduled run.
::
++  test-a-scheduled-run-whose-login-renewal-is-refused-publishes-its-failure
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [run=@t saved=current-state]
    (owner-schedule (expired-subscription owned 'openai' device-url:auth))
  ;<  fired=(list card)  bind:m  (fire-run saved run)
  ;<  *  bind:m  (answer-renewal fired 401)
  ;<  after=current-state  bind:m  get-state
  =/  published  (~(got by outbox.hands.after) (need last:(~(got by schedules.after) 0v1)))
  ;<  ~  bind:m  (ex-equal !>((last-run after)) !>(%failed))
  %+  ex-equal  !>([kind body]:published)
  !>  :-  %failure
      %+  rap  3
      :~  'This scheduled run could not authenticate with the model provider. '
          'After updating the provider login or key in Harness settings, ask me to retry '
          'the schedule or use Retry failed run in Settings > Schedules.'
      ==
::  A scheduled /models on xAI's subscription route, whose login has expired,
::  renews the login before it asks for the catalog.
::
++  test-a-scheduled-models-command-renews-an-expired-login-first
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  [run=@t saved=current-state]
    (owner-schedule-of (expired-subscription owned 'xai' xai-url:auth) '/models xai')
  ;<  fired=(list card)  bind:m  (fire-run saved run)
  ;<  ~  bind:m  (ex-equal !>((bearers fired %models)) !>(~))
  ;<  renewed=(list card)  bind:m  (answer-renewal fired 200)
  %+  ex-equal
    !>((turn (bearers renewed %models) |=([* url=@t bearer=@t] [url bearer])))
  !>(~[[xai-models:auth 'Bearer rotated-token']])
::  A subagent that a guest's channel turn starts answers for that turn, so
::  it cannot save; one the owner's turn starts can.
::
++  test-a-subagent-keeps-its-root-turns-memory-rule
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  child-save
    |=  who=@t
    =/  m  (mare ,@t)
    ^-  form:m
    ;<  ~  bind:m  (load owned subagent-scry)
    ;<  [child=@t sent=(list card)]  bind:m  (spawn-child who)
    ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests sent)) child-note)
    ;<  after=current-state  bind:m  get-state
    (pure:m (tool-result log:(~(got by sessions.after) child)))
  ;<  guest=@t  bind:m  (child-save '~bus')
  ;<  owner=@t  bind:m  (child-save '~nec')
  ;<  ~  bind:m  (ex-equal !>(guest) !>((cat 3 'error: ' refused-memory:command)))
  (ex-equal !>(=('error: ' (end [3 7] owner))) !>(|))
::  A guest's subagent fails and the guest's turn finishes. The operator
::  retries the subagent, and the owner speaks in the channel before its
::  model answers. The subagent's parent call has settled, so it answers no
::  running turn, the owner's included, and cannot save.
::
++  test-a-retried-subagent-cannot-save-during-the-owners-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load owned subagent-scry)
  ;<  before=current-state  bind:m  get-state
  ;<  [child=@t sent=(list card)]  bind:m  (spawn-child '~bus')
  ;<  resumed=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests sent)) [%iris %http-response %finished [401 ~] ~])
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests resumed)) (answer 'Done.' ~))
  ;<  settled=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by active.hands.settled) 'room')) !>(|))
  ;<  again=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry child]))
  ;<  *  bind:m  (hear 'room' '~nec' 'owner' 'Hello.')
  ;<  owner=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((running-speaker owner 'room')) !>(`(unit @t)``'~nec'))
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests again)) child-note)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m
    %+  ex-equal  !>((tool-result log:(~(got by sessions.after) child)))
    !>((cat 3 'error: ' refused-memory:command))
  (ex-equal !>(records.knowledge.after) !>(records.knowledge.before))
::  The actor of the hand's running input in .sid.
::
++  running-speaker
  |=  [saved=current-state sid=@t]
  ^-  (unit @t)
  =/  current  (~(get by active.hands.saved) sid)
  ?~  current  ~
  `actor:(~(got by observations.hands.saved) u.current)
::  .ceiling-scry, but a guest's ceiling also grants subagents.
::
++  subagent-scry
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?.  ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] parts)  (ceiling-scry path)
  =/  owner  =('~nec' i.t.t.t.t.t.t.parts)
  `!>(`hand-authority:adapter`[& ?:(owner ~ `~[%subagents %tlon-read %tlon-write])])
::  .who asks in the channel and the model starts a subagent; the
::  subagent's session and the cards that start it.
::
++  spawn-child
  |=  who=@t
  =/  m  (mare ,[@t (list card)])
  ^-  form:m
  ;<  asked=(list card)  bind:m  (hear 'room' who 'ask' 'Start a subagent.')
  ;<  called=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests asked))
    (answer '' ~[['call-1' 'run_subagent' '{"prompt":"Write a short note."}']])
  =/  spawn=cage
    %+  snag  0
    %+  murn  called
    |=  c=card
    ^-  (unit cage)
    ?.  ?=([%pass * %agent *] c)  ~
    ?.  ?=([%spawn *] p.c)  ~
    ?.  ?=(%poke -.task.q.c)  ~
    `cage.task.q.c
  ;<  sent=(list card)  bind:m  (do-poke p.spawn q.spawn)
  ;<  after=current-state  bind:m  get-state
  =/  child
    %+  snag  0
    %+  murn  ~(tap by sessions.after)
    |=  [sid=@t =session:h]
    ^-  (unit @t)
    =/  link  (delegation:hl log.session)
    ?.  &(?=(^ link) =('room' parent.u.link))  ~
    `sid
  (pure:m [child sent])
::  The subagent's model saves a new fact.
::
++  child-note
  ^-  sign-arvo
  %+  answer  ''
  ~[['save-1' 'memory' '{"operation":"save","name":"child-note","text":"Noted.","revision":"0"}']]
::  A subagent whose saved grants are wider than its parent turn's grants is
::  held to the parent's on each request, not only when it is created.
::
++  test-a-subagent-saved-wider-than-its-parent-is-offered-only-its-parents-tools
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =/  narrow  defaults.saved(tools ~[%subagents %web])
  =.  sessions.saved  (~(put by sessions.saved) 'room' [~[[%config-replaced (pin:hl narrow)]] 1])
  ;<  ~  bind:m  (load saved subagent-scry)
  ;<  [child=@t sent=(list card)]  bind:m  (spawn-child '~nec')
  ;<  spawned=current-state  bind:m  get-state
  =/  found  (~(got by sessions.spawned) child)
  =/  wide  config:(play:hl log.found)
  =.  tools.wide  ~[%web %curl %skills]
  =.  log.found  (snoc (snip log.found) [%config-replaced wide])
  ;<  ~  bind:m  (load spawned(sessions (~(put by sessions.spawned) child found)) subagent-scry)
  ;<  next=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests sent)) (answer '' ~[['time-1' 'current_time' '{}']]))
  =/  offered  (catalog next)
  %+  ex-equal
    !>([(offers offered 'web_search') (offers offered 'curl') (offers offered 'read_skill')])
  !>([& | |])
::  The channel facts a multi-term search ranks: five fillers' worth of
::  common terms, and two facts that tie when no private count is used.
::  .private adds an owner fact that shares one of the terms.
::
++  searchable
  |=  private=?
  ^-  current-state
  =/  fillers=(list [word=@t count=@ud])
    ~[['golf' 11] ['alpha' 12] ['bravo' 12] ['charlie' 13] ['delta' 13] ['echo' 20]]
  =/  saved
    %+  roll  fillers
    |=  [[word=@t count=@ud] saved=_owned]
    %+  roll  (gulf 1 count)
    |=  [n=@ud saved=_saved]
    =/  tag  (crip (a-co:co n))
    (seed saved (rap 3 word '-' tag ~) (rap 3 word ' filler ' tag ~) 'room' '~bus' |)
  =.  saved  (seed saved 'pair-b' 'alpha bravo' 'room' '~bus' |)
  =.  saved  (seed saved 'pair-a' 'golf echo' 'room' '~bus' |)
  ?.  private  saved
  (seed saved 'secret-echo' 'echo private' '' '~zod' |)
::  A channel's search answers the same whether or not a private fact shares
::  its terms: no count that includes unseen facts orders or scores it.
::
++  test-a-private-save-does-not-change-a-channels-search-order
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  query  '/memory alpha bravo charlie delta echo golf'
  ;<  ~  bind:m  (load (searchable |) lane-scry)
  ;<  *  bind:m  (hear 'room' '~bus' 'search' query)
  ;<  before=current-state  bind:m  get-state
  ;<  ~  bind:m  (load (searchable &) lane-scry)
  ;<  *  bind:m  (hear 'room' '~bus' 'search' query)
  ;<  after=current-state  bind:m  get-state
  =/  answer-of  |=(saved=current-state (reply log:(~(got by sessions.saved) 'room')))
  =/  first  (answer-of before)
  ;<  ~  bind:m  (ex-equal !>(?=(^ first)) !>(&))
  (ex-equal !>((answer-of after)) !>(first))
::  ~bus's DM sees the channel's fact, but even the operator's own prompt
::  there cannot replace or forget it with /remember or /forget; the fact is
::  unchanged and the channel still lists it.
::
++  test-a-non-owner-dm-cannot-save-over-or-forget-a-channel-fact
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (seed owned 'standup' 'Standup is at nine.' 'room' '~nec' |)
  =/  refusal  `'This conversation cannot change a memory learned in another place.'
  =/  send  |=(text=@t (do-poke %harness-action !>(`action:h`[%send 'dm' text])))
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  *  bind:m  (send '/remember standup Standup is cancelled.')
  ;<  saving=current-state  bind:m  get-state
  ;<  *  bind:m  (send '/forget standup')
  ;<  forgetting=current-state  bind:m  get-state
  ;<  *  bind:m  (hear 'room' '~bus' 'read' '/memory standup')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((reply log:(~(got by sessions.saving) 'dm'))) !>(refusal))
  ;<  ~  bind:m  (ex-equal !>((reply log:(~(got by sessions.forgetting) 'dm'))) !>(refusal))
  ;<  ~  bind:m
    %+  ex-equal  !>((~(got by records.knowledge.after) 'standup'))
    !>((~(got by records.knowledge.saved) 'standup'))
  (ex-equal !>((reply log:(~(got by sessions.after) 'room'))) !>(`'Shared memories:\0astandup: Standup is at nine.\0a'))
::  When the adapter's trust read fails, the reach is still built and it is
::  narrow: no preference qualifies as the owner's, so the channel's
::  admitted owner preference is not rendered, and the read still answers.
::
++  test-a-reach-built-while-the-adapter-read-fails-is-narrow
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =.  turns.knowledge.saved
    (~(put by turns.knowledge.saved) 'room' [0v0 ~ '~bus' ~[':owner-style']])
  ::  A trust answer of the wrong shape makes the read crash inside the head.
  =/  failing
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] path)  `!>(%malformed)
    (lane-scry path)
  =/  shown
    |=  =cage
    ^-  ?
    ?=(^ (find "Prefer replies in haiku." (trip (en:json:html !<(json q.cage)))))
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  working=cage  bind:m  (got-peek /x/snapshot/room)
  ;<  ~  bind:m  (load saved failing)
  ;<  failed=cage  bind:m  (got-peek /x/snapshot/room)
  ;<  ~  bind:m  (ex-equal !>((shown working)) !>(&))
  (ex-equal !>((shown failed)) !>(|))
::  A turn for a channel message heard without a mention tells the model it
::  may answer NO_REPLY. The line is added as each request for that input is
::  sent, as user context just before its latest message, never saved, so a
::  conversation that existed before reaches it too and a newer input does
::  not carry it.
::
++  quiet-line
  %+  rap  3
  :~  'The latest message in this conversation does not mention you. If it '
      'is not meant for you and needs nothing from you, reply with exactly '
      'NO_REPLY and nothing else.'
  ==
::  The roles and texts of the first model request among .cards
::
++  request-messages
  |=  cards=(list card)
  ^-  (list [role=@t text=@t])
  =/  sent  (model-requests cards)
  ?>  ?=(^ sent)
  =/  messages
    ((ot:dejs:format ~[messages+(ar:dejs:format same)]) (need (de:json:html body.i.sent)))
  %+  turn  messages
  |=  message=json
  ?>  ?=(%o -.message)
  =/  role  (~(get by p.message) 'role')
  =/  content  (~(get by p.message) 'content')
  :-  ?.(?=([~ %s *] role) '' p.u.role)
  ?.(?=([~ %s *] content) '' p.u.content)
::  Whether the first model request among .cards carries the line. Where it
::  does, the line is in one user message, the one just before the latest
::  user message; anywhere else fails the test.
::
++  told
  |=  cards=(list card)
  ^-  ?
  =/  messages  (request-messages cards)
  =/  carrying
    %+  skim  (gulf 0 (dec (lent messages)))
    |=(at=@ud ?=(^ (find (trip quiet-line) (trip text:(snag at messages)))))
  ?~  carrying  |
  ?>  ?=(~ t.carrying)
  ?>  =('user' role:(snag i.carrying messages))
  =/  rest  (slag +(i.carrying) messages)
  ?>  ?=(^ rest)
  ?>  =('user' role.i.rest)
  ?>  !(lien t.rest |=([role=@t *] =('user' role)))
  &
::  .conversations with history in the room, so /compact has work to do.
::
++  talked  (chatted defaults:conversations '~nec: The release is on Friday.' 'Noted.')
++  chatted
  |=  [cfg=config:h question=@t reply=@t]
  ^-  current-state
  =/  saved  conversations
  =/  log=(list event:h)
    :~  [%config-replaced (pin:hl cfg)]
        :-  %input-received
        :*  0v1  [%hand 'room' 'tlon' 'chat/~lux/test' '0v1' '~nec']  `~nec  `[%hand 'room']  t0
            [%user question]
        ==
        [%llm-requested 0 %turn]
        [%llm-routed 0 cfg]
        [%llm-completed 0 %stop [1 1] [%assistant reply ~]]
    ==
  ::  A conversation records no key; a key it was given is the provider's.
  =?  provider-keys.saved  !=('' key.cfg)
    (~(put by provider-keys.saved) (credential-for-config:auth cfg) key.cfg)
  saved(sessions (~(put by sessions.saved) 'room' [(flop log) 1]))
::  Whether .log holds the line anywhere. The control is text it does hold.
::
++  kept
  |=  log=(list event:h)
  ^-  [line=? control=?]
  =/  printed  (noah !>(log))
  :-  ?=(^ (find (trip quiet-line) printed))
  ?=(^ (find "see you all then" printed))
++  test-an-unmentioned-channel-turn-of-an-existing-conversation-is-told-it-may-stay-quiet
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((told heard)) !>(&))
  (ex-equal !>((kept log:(~(got by sessions.after) 'room'))) !>([| &]))
::  For the same history and text, an unmentioned turn's request equals a
::  mentioned one's but for the line's message: the system message and all
::  before the latest message are the same, so a provider's prompt cache
::  serves both.
::
++  test-mention-status-changes-only-the-quiet-line-of-a-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  body
    |=  cards=(list card)
    ^-  (map @t json)
    =/  sent  (model-requests cards)
    ?>  ?=(^ sent)
    =/  jon  (need (de:json:html body.i.sent))
    ?>  ?=(%o -.jon)
    p.jon
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  quiet=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  plain=(list card)  bind:m  (hear 'room' '~nec' '0v2' '~nec: see you all then')
  =/  quiet-messages  (request-messages quiet)
  =/  plain-messages  (request-messages plain)
  ;<  ~  bind:m  (ex-equal !>((told quiet)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((told plain)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((snag 0 quiet-messages))
    !>((snag 0 plain-messages))
  ;<  ~  bind:m
    %+  ex-equal
      !>((into plain-messages (dec (lent plain-messages)) ['user' quiet-line]))
    !>(quiet-messages)
  %+  ex-equal  !>((~(del by (body quiet)) 'messages'))
  !>((~(del by (body plain)) 'messages'))
::  A reaction's turn is told its own line where the quiet line goes, and
::  never the quiet line.
::
++  reaction-line
  %+  rap  3
  :~  'The latest message in this conversation is a reaction to one of your '
      'messages. If it needs nothing from you, reply with exactly NO_REPLY '
      'and nothing else.'
  ==
++  test-a-reaction-turn-is-told-its-own-line-in-place-of-the-quiet-line
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  quiet=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  reacted=(list card)  bind:m
    (hear 'room' '~nec' 'unaddressed/reaction/0v2' '~nec: see you all then')
  =/  quiet-messages  (request-messages quiet)
  ;<  ~  bind:m  (ex-equal !>((told reacted)) !>(|))
  %+  ex-equal  !>((request-messages reacted))
  !>((snap quiet-messages (sub (lent quiet-messages) 2) ['user' reaction-line]))
::  The line belongs to its input's requests only: a newer input in the same
::  conversation is not told for the older one, the log keeps no line, and a
::  newer unmentioned input is told once.
::
++  test-a-newer-input-after-an-unmentioned-turn-is-not-told-for-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) (answer 'NO_REPLY' ~))
  ;<  newer=(list card)  bind:m  (hear 'room' '~nec' '0v3' '~nec: what is on Friday?')
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests newer)) (answer 'The release.' ~))
  ;<  after=current-state  bind:m  get-state
  ;<  latest=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v4' '~nec: thanks all')
  ;<  ~  bind:m  (ex-equal !>((told heard)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((told newer)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((kept log:(~(got by sessions.after) 'room'))) !>([| &]))
  (ex-equal !>((told latest)) !>(&))
::  A fallback is the same input, so its request is told too.
::
++  test-a-fallback-for-an-unmentioned-turn-is-told
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  defaults:conversations
  =.  fallbacks.cfg  ~[['openrouter' 'backup']]
  =/  overloaded=sign-arvo
    =/  body  '{"error":"overloaded"}'
    [%iris %http-response %finished [503 ~] `['application/json' (as-octs:mimes:html body)]]
  ;<  ~  bind:m  (load (chatted cfg '~nec: The release is on Friday.' 'Noted.') lane-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  retried=(list card)  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) overloaded)
  =/  model
    %.  (need (de:json:html body:(snag 0 (model-requests retried))))
    (ot:dejs:format ~[model+so:dejs:format])
  ;<  ~  bind:m  (ex-equal !>((told heard)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(model) !>('backup'))
  (ex-equal !>((told retried)) !>(&))
::  A size rejection compacts and resumes the same input: the compaction
::  request is not told, the resumed turn is, and its NO_REPLY finishes the
::  input with nothing to publish.
::
++  test-the-turn-resumed-after-size-recovery-is-told-and-ends-silent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved
    %^  chatted  defaults:conversations
      (rap 3 (reap 40 '~nec: Earlier question with project detail. '))
    (rap 3 (reap 40 'Earlier answer with project detail. '))
  =/  too-large=sign-arvo
    =/  body
      '{"error":{"message":"This request exceeds the model\'s maximum context length.","type":"invalid_request_error","code":"context_length_exceeded"}}'
    [%iris %http-response %finished [400 ~] `['application/json' (as-octs:mimes:html body)]]
  =/  kind
    |=  cards=(list card)
    =/  =wire  wire:(snag 0 (model-requests cards))
    (rear wire)
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  compacting=(list card)  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) too-large)
  ;<  resumed=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests compacting)) (answer 'Short checkpoint.' ~))
  ;<  ~  bind:m  (ex-equal !>((told heard)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((kind compacting)) !>(%compaction))
  ;<  ~  bind:m  (ex-equal !>((told compacting)) !>(|))
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests resumed)) (answer 'NO_REPLY' ~))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((kind resumed)) !>(%turn))
  ;<  ~  bind:m  (ex-equal !>((told resumed)) !>(&))
  (ex-equal !>((ended after 'room' 'unaddressed/0v2')) !>(silent-turn))
::  A mention, a DM and a Lens retry are always answered.
::
++  test-a-mention-a-dm-and-a-lens-retry-are-not-told-they-may-stay-quiet
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  quiet
    |=  [sid=@t who=@t event=@t]
    =/  n  (mare ,?)
    ^-  form:n
    ;<  ~  bind:n  (load talked lane-scry)
    ;<  caz=(list card)  bind:n  (hear sid who event 'hello')
    (pure:n (told caz))
  ;<  mention=?  bind:m  (quiet 'room' '~nec' '0v2')
  ;<  dm=?  bind:m  (quiet 'dm' '~bus' '0v2')
  ;<  retry=?  bind:m  (quiet 'room' '~nec' 'lens-retry/0v2')
  (ex-equal !>([mention dm retry]) !>([| | |]))
::  ~bus's DM, bound to the room's conversation, waits behind an unmentioned
::  turn there; its own turn is not told.
::
++  test-a-dm-queued-behind-an-unmentioned-turn-is-not-told-it-may-stay-quiet
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  talked
  =.  bindings.hands.saved
    (~(put by bindings.hands.saved) 'room-dm' ['tlon' 'dm/~bus' 'room' ~['~bus'] &])
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  queued=(list card)  bind:m  (hear 'room-dm' '~bus' '0v3' 'hello')
  ;<  next=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests heard)) (answer 'NO_REPLY' ~))
  ;<  ~  bind:m  (ex-equal !>((told heard)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((model-requests queued)) !>(~))
  (ex-equal !>((told next)) !>(|))
::  A scheduled run in the room never gets the line for an unmentioned
::  message, even for an input that carries the prefix. Its own way to stay
::  quiet is in its instructions.
::
++  test-a-scheduled-run-does-not-get-the-line-for-an-unmentioned-message
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  talked
  =/  act=action:c
    :*  %add  0v1  'room'  '~nec'  %prompt
        %-  pairs:enjs:format
        :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check status']
            ['runs' %s '2']
        ==
    ==
  =/  job  (create:schedule act ['tlon' 'chat/~lux/test' 'room' ~['~nec'] &] ~ t0)
  =.  schedules.saved  (my ~[[0v1 job]])
  =.  sessions.saved
    (~(put by sessions.saved) run-sid.job [~[[%config-replaced (pin:hl defaults.saved)]] 1])
  =.  bindings.hands.saved
    %+  ~(put by bindings.hands.saved)  run-sid.job
    ['tlon' 'chat/~lux/test' run-sid.job ~['~nec'] &]
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  ran=(list card)  bind:m  (hear run-sid.job '~nec' 'unaddressed/0v2' 'Check status')
  (ex-equal !>((told ran)) !>(|))
::  A subagent the unmentioned turn starts and the room's compaction are not
::  turns for that message.
::
++  test-a-subagent-and-a-compaction-of-an-unmentioned-turn-are-not-told
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: look this up')
  ;<  called=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests heard))
    (answer '' ~[['sub-1' 'run_subagent' '{"prompt":"Look this up."}']])
  ::  The head hands itself the spawn.
  =/  spawn=vase
    %+  snag  0
    %+  murn  called
    |=  c=card
    ?.  ?=([%pass [%spawn *] %agent * %poke %harness-effect *] c)  ~
    `q.cage.task.q.c
  ;<  child=(list card)  bind:m  (do-poke %harness-effect spawn)
  ;<  ~  bind:m  (ex-equal !>((told heard)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((told child)) !>(|))
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  compacted=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v3' '/compact')
  (ex-equal !>((told compacted)) !>(|))
::  A Tlon turn's reference, the posts around it, is read from the hand when
::  its input is admitted, held for each of the turn's requests and not
::  journaled.
::
++  window  'Recent public channel activity, oldest first. window-marker'
++  later  'Recent public channel activity, oldest first. later-marker'
::  The window after admission: a new post, and an earlier post edited
::
++  posted  (rap 3 window '\0a~dev: posted-marker' ~)
++  edited  'Recent public channel activity, oldest first. edited-marker'
::  The hand's reference is .reference; other reads as +lane-scry answers.
::
++  context-scry
  |=  reference=(unit @t)
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness-tlon @ %context @ @ @ @ %noun ~] path)  `!>(reference)
  (lane-scry path)
::  The hand stopped. A read of its reference blocks, which fails the test.
::
++  stopped-scry
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %harness-tlon @ %$ ~] path)  `!>(|)
  ?:  ?=([%gx @ %harness-tlon @ %context *] path)  ~
  (lane-scry path)
::  A read of the hand's reference blocks, which fails the test.
::
++  blocked
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness-tlon @ %context *] path)  ~
  (lane-scry path)
::  The head's references are unsaved and no scry shows them: they are the
::  fourth part of its live-state, in the agent that dbug wraps.
::
++  references-axis  (peg (peg 30 62) 30)
++  get-references
  =/  m  (mare ,(map @t [id=@uv body=@t]))
  ^-  form:m
  ;<  =agent  bind:m  get-agent
  (pure:m ;;((map @t [id=@uv body=@t]) .*(agent [0 references-axis])))
++  put-reference
  |=  [sid=@t id=@uv body=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  held=(map @t [id=@uv body=@t])  bind:m  get-references
  =/  new  (~(put by held) sid [id body])
  %-  jab-state
  |=  s=[=agent =bowl =scry]
  =/  edited  .*(agent.s [10 [references-axis [1 new]] [0 1]])
  s(agent !<(agent [-:!>(*agent) edited]))
::  How many times the first model request among .cards holds .text
::
++  times
  |=  [cards=(list card) text=@t]
  ^-  @ud
  =/  sent  (model-requests cards)
  ?>  ?=(^ sent)
  (lent (fand (trip text) (trip body.i.sent)))
::  Whether .log holds a reference event or .text anywhere
::
++  journaled
  |=  [log=(list event:h) text=@t]
  ^-  ?
  ?|  (lien log |=(=event:h ?=(%context-received -.event)))
      ?=(^ (find (trip text) (noah !>(log))))
  ==
++  test-a-tlon-turn-carries-its-reference-in-each-request-and-not-in-its-log
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load conversations (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'What time is it?')
  ;<  continued=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests heard))
    (answer '' ~[['time-1' 'current_time' '{}']])
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>([(times heard window) (times continued window)]) !>([1 1]))
  (ex-equal !>((journaled log:(~(got by sessions.after) 'room') window)) !>(|))
::  A reference over 8,192 bytes is left out, as one the hand cannot give is.
::
++  test-an-oversized-reference-is-left-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sized
    |=  bytes=@ud
    (rap 3 (weld ~[window] (reap (sub bytes (met 3 window)) 'x')))
  ;<  ~  bind:m  (load conversations (context-scry `(sized 12.288)))
  ;<  fits=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  ~  bind:m  (load conversations (context-scry `(sized 12.289)))
  ;<  over=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  (ex-equal !>([(times fits window) (times over window)]) !>([1 0]))
++  test-a-stopped-hand-leaves-the-reference-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load conversations stopped-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  ~  bind:m  (ex-equal !>((lent (model-requests heard))) !>(1))
  (ex-equal !>((times heard 'Recent public channel activity')) !>(0))
::  An input queued behind a turn gets the window as it is when its own turn
::  runs, once, and not the earlier turn's.
::
++  test-a-queued-turn-carries-only-the-window-read-when-it-runs
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load conversations (context-scry `window))
  ;<  first=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'First question')
  ;<  queued=(list card)  bind:m  (hear 'room' '~bus' '0v3' 'Second question')
  ;<  ~  bind:m  (set-scry-gate (context-scry `later))
  ;<  next=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests first)) (answer 'First answer.' ~))
  ;<  ~  bind:m  (ex-equal !>((model-requests queued)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((times next 'Second question')) !>(1))
  (ex-equal !>([(times next window) (times next later)]) !>([0 1]))
::  The smallest window, in steps of 16, whose input budget is half the
::  reference, 8,000 bytes, short of the request in .cards: it holds that
::  request without the reference but not with it.
::
++  half-reference-short
  |=  cards=(list card)
  ^-  @ud
  =/  target  (div (sub (met 3 body:(snag 0 (model-requests cards))) 4.000) 4)
  =/  w=@ud  1.024
  |-  ^-  @ud
  ?:  (gte (input-budget:ctx w) target)  w
  $(w (add w 16))
::  A fallback for the turn carries the reference, and the reference counts
::  toward whether the fallback fits: a window that holds the request
::  without it but not with it is skipped.
::
++  test-a-fallback-carries-the-reference-and-counts-it
  (eval-mare (ex-fallback-counts-the-reference |))
::  So it does when the conversation's own credential is missing, and
::  failover starts before any request is sent.
::
++  test-a-missing-credential-failover-counts-the-reference
  (eval-mare (ex-fallback-counts-the-reference &))
++  ex-fallback-counts-the-reference
  |=  missing=?
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  defaults:conversations
  =.  fallbacks.cfg  ~[['openrouter' 'backup']]
  =?  url.cfg  missing  'https://api.anthropic.com/v1/messages'
  =/  saved  (chatted cfg '~nec: The release is on Friday.' 'Noted.')
  =/  reference  (rap 3 (weld ~[window] (reap 8.000 'x')))
  =/  fail-over
    |=  [=current-state reference=(unit @t)]
    =/  n  (mare ,[(list card) (list card)])
    ^-  form:n
    ;<  ~  bind:n  (load current-state (context-scry reference))
    ;<  heard=(list card)  bind:n  (hear 'room' '~bus' '0v2' 'Hello')
    ?:  missing  (pure:n heard heard)
    ;<  retried=(list card)  bind:n  (do-arvo wire:(snag 0 (model-requests heard)) overloaded)
    (pure:n heard retried)
  ;<  [* roomy=(list card)]  bind:m  (fail-over saved `reference)
  =/  size  (half-reference-short roomy)
  =.  model-contexts.saved
    =/  credential  'openrouter'
    %-  my
    :~  :-  credential
        [(identity:model-context provider-keys.saved credential) (my ~[['backup' size]])]
    ==
  ;<  [* tight=(list card)]  bind:m  (fail-over saved `reference)
  ;<  [* plain=(list card)]  bind:m  (fail-over saved ~)
  =/  model
    |=  cards=(list card)
    %.  (need (de:json:html body:(snag 0 (model-requests cards))))
    (ot:dejs:format ~[model+so:dejs:format])
  ;<  ~  bind:m  (ex-equal !>([(model roomy) (times roomy window)]) !>(['backup' 1]))
  ;<  ~  bind:m  (ex-equal !>((model-requests tight)) !>(~))
  (ex-equal !>((model plain)) !>('backup'))
::  The reference counts toward whether a turn fits its own window: one that
::  holds the turn without it but not with it compacts first. No turn has
::  reported its usage, so the turn's size is its request's estimate.
::
++  test-a-reference-alone-can-make-a-turn-compact
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  defaults:conversations
  =/  reference  (rap 3 (weld ~[window] (reap 8.000 'x')))
  =/  heard
    |=  [max=@ud reference=(unit @t)]
    =/  n  (mare ,(list card))
    ^-  form:n
    =/  saved
      %^  chatted  cfg(max-context max)
        (rap 3 (reap 40 '~nec: Earlier question with project detail. '))
      (rap 3 (reap 40 'Earlier answer with project detail. '))
    =.  sessions.saved
      %+  ~(jab by sessions.saved)  'room'
      |=  =session:h
      %=  session  log
        %+  turn  log.session
        |=  =event:h
        ?.  ?=(%llm-completed -.event)  event
        event(usage [0 0])
      ==
    ;<  ~  bind:n  (load saved (context-scry reference))
    (hear 'room' '~bus' '0v2' 'Hello')
  =/  kind  |=(cards=(list card) (rear wire:(snag 0 (model-requests cards))))
  ;<  roomy=(list card)  bind:m  (heard max-context.cfg `reference)
  =/  size  (half-reference-short roomy)
  ;<  tight=(list card)  bind:m  (heard size `reference)
  ;<  plain=(list card)  bind:m  (heard size ~)
  ;<  ~  bind:m  (ex-equal !>([(kind roomy) (times roomy window)]) !>([%turn 1]))
  (ex-equal !>([(kind tight) (kind plain)]) !>([%compaction %turn]))
::  Steps a turn takes after its first request, in .heard; each gives the
::  cards that hold the turn's next request.
::
+$  turn-step  $-((list card) (form-raw (list card)))
++  tool-step
  |=  heard=(list card)
  %+  do-arvo  wire:(snag 0 (model-requests heard))
  (answer '' ~[['time-1' 'current_time' '{}']])
++  fallback-step
  |=  heard=(list card)
  (do-arvo wire:(snag 0 (model-requests heard)) overloaded)
++  too-large
  ^-  sign-arvo
  =/  body
    '{"error":{"message":"This request exceeds the model\'s maximum context length.","type":"invalid_request_error","code":"context_length_exceeded"}}'
  [%iris %http-response %finished [400 ~] `['application/json' (as-octs:mimes:html body)]]
++  checkpoint-step
  |=  heard=(list card)
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  compacting=(list card)  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) too-large)
  (do-arvo wire:(snag 0 (model-requests compacting)) (answer 'Short checkpoint.' ~))
::  The model calls the hand's own tool, and the turn waits for its answer,
::  as it waits for an owner's approval.
::
++  hand-tool-step
  |=  heard=(list card)
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  called=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests heard))
    (answer '' ~[['tlon-1' 'tlon' '{"command":"groups"}']])
  =/  waits
    %+  murn  called
    |=  =card
    ?.  ?=([%pass [%hand-tool *] %agent * %watch *] card)  ~
    `p.card
  ?>  ?=([^ ~] waits)
  ;<  ~  bind:m  (ex-equal !>((model-requests called)) !>(~))
  (do-agent i.waits [~zod %harness-tlon] [%fact %noun !>('No groups.')])
::  The cards of the request after .step, in a turn admitted with +window
::  whose hand answers through .after once the turn has started
::
++  across
  |=  $:  saved=current-state  after=$-(path (unit vase))
          step=turn-step
      ==
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (load saved (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~nec' '0v2' 'Which groups am I in?')
  ;<  ~  bind:m  (ex-equal !>((times heard window)) !>(1))
  ;<  ~  bind:m  (set-scry-gate after)
  (step heard)
::  A post made, or an earlier post edited, after the turn's input was
::  admitted does not reach the turn's request after .step, and the hand is
::  not read for it.
::
++  ex-admitted-window
  |=  [saved=current-state step=turn-step]
  =/  m  (mare ,~)
  ^-  form:m
  =/  carries
    |=  cards=(list card)
    :+  (times cards window)
      (times cards 'posted-marker')
    (times cards 'edited-marker')
  ;<  after-post=(list card)  bind:m  (across saved (context-scry `posted) step)
  ;<  after-edit=(list card)  bind:m  (across saved (context-scry `edited) step)
  ;<  unread=(list card)  bind:m  (across saved blocked step)
  %+  ex-equal
    !>((turn ~[after-post after-edit unread] carries))
  !>(~[[1 0 0] [1 0 0] [1 0 0]])
++  test-a-tool-continuation-carries-the-window-read-at-admission
  %-  eval-mare
  (ex-admitted-window conversations tool-step)
++  test-a-turn-after-a-hand-tool-wait-carries-the-window-read-at-admission
  %-  eval-mare
  (ex-admitted-window conversations hand-tool-step)
++  test-a-fallback-carries-the-window-read-at-admission
  %-  eval-mare
  =/  cfg  defaults:conversations
  =.  fallbacks.cfg  ~[['openrouter' 'backup']]
  (ex-admitted-window (chatted cfg '~nec: The release is on Friday.' 'Noted.') fallback-step)
++  test-a-turn-resumed-after-a-checkpoint-carries-the-window-read-at-admission
  %-  eval-mare
  %+  ex-admitted-window
    %^  chatted  defaults:conversations
      (rap 3 (reap 40 '~nec: Earlier question with project detail. '))
    (rap 3 (reap 40 'Earlier answer with project detail. '))
  checkpoint-step
::  A turn admitted while the hand had no reference has none for the rest of
::  it, though the hand has one by the turn's next request.
::
++  test-a-turn-admitted-without-a-reference-keeps-none
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load conversations (context-scry ~))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'What time is it?')
  ;<  ~  bind:m  (set-scry-gate (context-scry `window))
  ;<  continued=(list card)  bind:m  (tool-step heard)
  (ex-equal !>([(times heard window) (times continued window)]) !>([0 0]))
::  A size rejection compacts inside the turn: the summary request carries no
::  reference, the resumed turn does.
::
++  test-a-turn-resumed-after-a-checkpoint-carries-the-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved
    %^  chatted  defaults:conversations
      (rap 3 (reap 40 '~nec: Earlier question with project detail. '))
    (rap 3 (reap 40 'Earlier answer with project detail. '))
  ;<  ~  bind:m  (load saved (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  compacting=(list card)  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) too-large)
  ;<  resumed=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests compacting)) (answer 'Short checkpoint.' ~))
  ;<  ~  bind:m  (ex-equal !>((rear wire:(snag 0 (model-requests compacting)))) !>(%compaction))
  ;<  ~  bind:m  (ex-equal !>((rear wire:(snag 0 (model-requests resumed)))) !>(%turn))
  %+  ex-equal
    !>([(times heard window) (times compacting window) (times resumed window)])
  !>([1 0 1])
::  A reload in the middle of a turn drops its reference: the turn's next
::  request carries none, and the hand is not read for it.
::
++  test-a-turn-across-a-reload-carries-no-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load conversations (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'What time is it?')
  ;<  =agent  bind:m  get-agent
  ;<  ~  bind:m  (set-scry-gate blocked)
  ;<  *  bind:m  (do-load agent ~)
  ;<  reloaded=(map @t [id=@uv body=@t])  bind:m  get-references
  ;<  continued=(list card)  bind:m  (tool-step heard)
  ;<  ~  bind:m  (ex-equal !>(reloaded) !>(~))
  (ex-equal !>([(times heard window) (times continued window)]) !>([1 0]))
::  A login renewal that timed out while the ship was down fails its held
::  turn into fallback as the head loads. The reload dropped the turn's
::  reference, so the fallback carries none and the hand is not read.
::
++  test-an-expired-renewal-at-load-falls-back-without-a-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  conversations
  =/  cfg  defaults.saved
  =.  url.cfg  'https://chatgpt.com/backend-api/codex/responses'
  =.  fallbacks.cfg  ~[['openrouter' 'backup']]
  =.  sessions.saved  (~(put by sessions.saved) 'room' [~[[%config-replaced (pin:hl cfg)]] 1])
  =.  provider-keys.saved
    %-  ~(gas by provider-keys.saved)
    :~  ['openai-device' 'expired-token']
        ['openai-refresh' 'refresh-token']
        ['openai-expires' (scot %da (sub t0 ~h1))]
    ==
  ;<  ~  bind:m  (load saved (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  held=current-state  bind:m  get-state
  ;<  =agent  bind:m  get-agent
  ;<  ~  bind:m  (wait ~m1)
  ;<  ~  bind:m  (set-scry-gate blocked)
  ;<  loaded=(list card)  bind:m  (do-load agent `!>(held))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by waiting.openai-auth.held)) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (model-requests loaded))) !>(0))
  ;<  after-load=current-state  bind:m  get-state
  ?>  ?=(^ wake.runners.after-load)
  ;<  woke=(list card)  bind:m
    (do-arvo /runner-wake/(scot %da u.wake.runners.after-load) [%behn %wake ~])
  ;<  again=(list card)  bind:m
    (do-arvo /runner-wake/(scot %da u.wake.runners.after-load) [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>((lent (model-requests woke))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((lent (model-requests again))) !>(0))
  (ex-equal !>((times woke window)) !>(0))
::  Admitting a Tlon hand input passes its actor and its whole event, as
::  one segment, on the /context read.
::
++  test-admit-passes-actor-and-event-in-context-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  exact
    |=  event=@t
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness-tlon @ %context %room @ %'~bus' @ %noun ~] path)
      ?.  =(event i.t.t.t.t.t.t.t.t.path)  ~
      `!>(`window)
    ?:  ?=([%gx @ %harness-tlon @ %context *] path)  ~
    (lane-scry path)
  ;<  ~  bind:m  (load conversations (exact '0v2'))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  ~  bind:m  (load conversations (exact 'unaddressed/0v3'))
  ;<  unaddressed=(list card)  bind:m  (hear 'room' '~bus' 'unaddressed/0v3' 'Hello')
  (ex-equal !>([(times heard window) (times unaddressed window)]) !>([1 1]))
::  The hand quotes the posts a message cites in that input's reference
::  only: its saved text and the log hold neither the quote nor anything
::  new, and the next turn's request has no quote.
::
++  test-quotes-are-sent-with-their-own-turn-and-not-saved
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  quote  'Posts the current speaker quoted. quote-marker'
  =/  citing  'Look: [citation: /1/chan/chat/~lux/lore/msg/1]'
  =/  by-event
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness-tlon @ %context %room @ %'~bus' @ %noun ~] path)
      `!>(`(unit @t)`?:(=('0v2' i.t.t.t.t.t.t.t.t.path) `quote `window))
    ?:  ?=([%gx @ %harness-tlon @ %context *] path)  ~
    (lane-scry path)
  ;<  ~  bind:m  (load conversations by-event)
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' citing)
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) (answer 'Done.' ~))
  ;<  later=(list card)  bind:m  (hear 'room' '~bus' '0v3' 'And now?')
  ;<  after=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.after) 'room')
  =/  saved
    %+  lien  log
    |=  =event:h
    ?&  ?=(%input-received -.event)
        =([%user citing] item.input.event)
    ==
  ;<  ~  bind:m  (ex-equal !>([(times heard quote) (times later quote)]) !>([1 0]))
  ;<  ~  bind:m  (ex-equal !>((times later window)) !>(1))
  (ex-equal !>([saved (journaled log quote)]) !>([& |]))
::  A slash command answered in the turn's place reads no reference: a read
::  of one blocks.
::
++  test-a-slash-command-reads-no-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load conversations blocked)
  ;<  *  bind:m  (hear 'room' '~nec' '0v2' '/status')
  ;<  after=current-state  bind:m  get-state
  %+  ex-equal
    !>  %+  lien  log:(~(got by sessions.after) 'room')
        |=(=event:h &(?=(%command-completed -.event) =('status' name.event)))
  !>(&)
::  A turn's held reference is dropped when its input settles, when the
::  turn is cancelled and when its conversation is deleted.
::
++  ex-dropped
  |=  end=turn-step
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load conversations (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  running=(map @t [id=@uv body=@t])  bind:m  get-references
  ;<  *  bind:m  (end heard)
  ;<  ended=(map @t [id=@uv body=@t])  bind:m  get-references
  %+  ex-equal
    !>([(~(get by running) 'room') (~(has by ended) 'room')])
  !>([`[(input-id:hd 'room' '0v2') window] |])
++  test-a-reference-is-dropped-when-its-input-settles
  %-  eval-mare
  %-  ex-dropped
  |=  heard=(list card)
  (do-arvo wire:(snag 0 (model-requests heard)) (answer 'Hi.' ~))
++  test-a-reference-is-dropped-when-its-turn-is-cancelled
  %-  eval-mare
  %-  ex-dropped
  |=  (list card)
  (do-poke %harness-action !>(`action:h`[%cancel 'room']))
++  test-a-reference-is-dropped-when-its-conversation-is-deleted
  %-  eval-mare
  %-  ex-dropped
  |=  (list card)
  (do-poke %harness-action !>(`action:h`[%delete 'room']))
::  A held reference is served only to the input it was read for.
::
++  test-a-reference-held-for-another-input-is-not-served
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  held-for
    |=  id=@uv
    =/  n  (mare ,(list card))
    ^-  form:n
    ;<  ~  bind:n  (load conversations (context-scry ~))
    ;<  heard=(list card)  bind:n  (hear 'room' '~bus' '0v2' 'What time is it?')
    ;<  ~  bind:n  (put-reference 'room' id window)
    (tool-step heard)
  ;<  own=(list card)  bind:m  (held-for (input-id:hd 'room' '0v2'))
  ;<  other=(list card)  bind:m  (held-for (input-id:hd 'room' '0v1'))
  (ex-equal !>([(times own window) (times other window)]) !>([1 0]))
::  A head Retry creates no hand input, so it gets no reference; a Lens
::  retry is a new hand input and does.
::
++  test-a-head-retry-gets-no-reference-and-a-lens-retry-does
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  refused=sign-arvo
    [%iris %http-response %finished [401 ~] ~]
  ;<  ~  bind:m  (load conversations (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) refused)
  ;<  failed=current-state  bind:m  get-state
  ;<  retried=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry 'room']))
  ;<  ~  bind:m  (load conversations (context-scry `window))
  ;<  lens=(list card)  bind:m  (hear 'room' '~nec' 'lens-retry/0v2' 'Hello')
  ;<  ~  bind:m  (ex-equal !>((~(has by active.hands.failed) 'room')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((times heard window)) !>(1))
  ;<  ~  bind:m  (ex-equal !>((times retried window)) !>(0))
  (ex-equal !>((times lens window)) !>(1))
::  A Tlon-bound conversation's local input and a schedule's run get no
::  reference.
::
++  test-local-input-and-a-scheduled-run-get-no-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  talked
  =/  act=action:c
    :*  %add  0v1  'room'  '~nec'  %prompt
        %-  pairs:enjs:format
        :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check status']
            ['runs' %s '2']
        ==
    ==
  =/  job  (create:schedule act ['tlon' 'chat/~lux/test' 'room' ~['~nec'] &] ~ t0)
  =.  schedules.saved  (my ~[[0v1 job]])
  =.  sessions.saved
    (~(put by sessions.saved) run-sid.job [~[[%config-replaced (pin:hl defaults.saved)]] 1])
  =.  bindings.hands.saved
    %+  ~(put by bindings.hands.saved)  run-sid.job
    ['tlon' 'chat/~lux/test' run-sid.job ~['~nec'] &]
  ;<  ~  bind:m  (load saved (context-scry `window))
  ;<  local=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'room' 'Local question']))
  ;<  ran=(list card)  bind:m  (hear run-sid.job '~nec' '0v2' 'Check status')
  (ex-equal !>([(times local window) (times ran window)]) !>([0 0]))
::  The owner's DM gets the workspace rule with each request; the session's
::  log never holds it.
::
++  test-owner-dm-does-not-persist-workspace-rule-into-session-log
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  rule  rule:workspace-plan
  =/  marker  'Workspace rule, from your Tlon hand'
  ;<  ~  bind:m  (load owned (context-scry `rule))
  ;<  first=(list card)  bind:m  (hear 'owner' '~nec' '0v2' 'Plan our spring trip.')
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests first)) (answer 'Sounds good.' ~))
  ;<  second=(list card)  bind:m  (hear 'owner' '~nec' '0v3' 'And the budget?')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>([(times first marker) (times second marker)]) !>([1 1]))
  (ex-equal !>((journaled log:(~(got by sessions.after) 'owner') marker)) !>(|))
::  A connected runner's provider saves each request's messages as its
::  history and refuses a request that does not begin with them. A
::  request on a runner's route carries no reference, so a conversation's
::  requests only grow.
::
::  .saved with every session on the runner ~laptop's route
::
++  on-runner
  |=  saved=current-state
  ^-  current-state
  =/  cfg  defaults.saved
  =.  cfg  cfg(url 'connected://laptop', model '', fallbacks ~)
  =.  sessions.saved
    %-  ~(run by sessions.saved)
    |=(=session:h session(log [[%config-replaced (pin:hl cfg)] log.session]))
  saved(runners issued:runner-seed)
::  The one request .cards submit to a runner
::
++  runner-job
  |=  cards=(list card)
  ^-  request:r
  =/  submits
    %+  murn  cards
    |=  c=card
    ?.  ?=([%pass * %agent * %poke %harness-runner-request *] c)  ~
    =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  c
    `!<(request:r data)
  ?>  ?=([* ~] submits)
  i.submits
++  job-messages
  |=  job=request:r
  ^-  (list json)
  ((ot:dejs:format ~[messages+(ar:dejs:format same)]) body.job)
++  job-times
  |=  [job=request:r text=@t]
  ^-  @ud
  (lent (fand (trip text) (trip (en:json:html body.job))))
::  The runner takes .job and answers it with .text and .calls, posting
::  its claim and completion as events .sequence and the one after.
::
++  run-job
  |=  [job=request:r sequence=@ud text=@t calls=(list [id=@t name=@t args=@t])]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  post
    |=  [sequence=@ud type=@t]
    =/  event=(list [@t json])
      :~  ['version' %n '1']
          ['sequence' (numb:enjs:format sequence)]
          ['type' %s type]
          ['attemptId' %s attempt.job]
          ['conversationId' %s sid.job]
          ['turnId' %s (scot %ud req.job)]
      ==
    =?  event  =('complete' type)  [['response' (completion text calls)] event]
    %+  do-poke  %handle-http-request
    !>  :-  type
    ^-  inbound-request:eyre
    :*  |  |  [%ipv4 .127.0.0.1]
        :*  %'POST'  '/harness/runners/laptop/events'
            ~[['authorization' (cat 3 'Bearer ' key:runner-seed)] ['content-type' 'application/json']]
            `(as-octs:mimes:html (en:json:html (pairs:enjs:format event)))
        ==
    ==
  ;<  *  bind:m  (do-poke %harness-runner-request !>(job))
  ;<  *  bind:m  (post sequence 'claim')
  (post +(sequence) 'complete')
::  Whether .later is all of .earlier and then .more messages
::
++  extends
  |=  [earlier=(list json) later=(list json) more=@ud]
  ^-  ?
  ?&  =(earlier (scag (lent earlier) later))
      =((add (lent earlier) more) (lent later))
  ==
::  A Tlon turn on a runner's route: no reference in any request, though the
::  hand's window changes between them, and each request begins with the
::  one before it and its answer: the tool continuation with the request
::  that asked for the tool, the next turn with the finished one.
::
++  test-a-runner-routes-tlon-requests-carry-no-reference-and-only-grow
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load (on-runner conversations) (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'What time is it?')
  =/  asked  (runner-job heard)
  ;<  ~  bind:m  (set-scry-gate (context-scry `later))
  ;<  called=(list card)  bind:m  (run-job asked 1 '' ~[['time-1' 'current_time' '{}']])
  =/  continued  (runner-job called)
  ;<  ~  bind:m  (set-scry-gate (context-scry `window))
  ;<  *  bind:m  (run-job continued 3 'It is noon.' ~)
  ;<  next=(list card)  bind:m  (hear 'room' '~bus' '0v3' 'Thanks.')
  =/  thanked  (runner-job next)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((model-requests :(weld heard called next))) !>(~))
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (job-times asked window)  (job-times continued later)
              (job-times thanked window)
              (extends (job-messages asked) (job-messages continued) 2)
              (extends (job-messages continued) (job-messages thanked) 2)
          ==
    !>([0 0 0 & &])
  (ex-equal !>((journaled log:(~(got by sessions.after) 'room') window)) !>(|))
::  The route of each request decides: a conversation moved from an
::  ordinary route to a runner's between turns carries the reference, then
::  none.
::
++  test-a-conversation-moved-to-a-runner-route-drops-the-reference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load conversations (context-scry `window))
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) (answer 'Hi.' ~))
  ;<  saved=current-state  bind:m  get-state
  ;<  ~  bind:m  (load (on-runner saved) (context-scry `window))
  ;<  moved=(list card)  bind:m  (hear 'room' '~bus' '0v3' 'Again')
  ;<  ~  bind:m  (ex-equal !>((times heard window)) !>(1))
  ;<  ~  bind:m  (ex-equal !>((model-requests moved)) !>(~))
  =/  job  (runner-job moved)
  (ex-equal !>([(job-times job 'Again') (job-times job window)]) !>([1 0]))
::  A turn is live on a runner when its conversation moves to a subscription
::  route whose login has expired, and a message waits behind it. Revoking
::  the runner fails the turn and starts the waiting message on the new
::  route in that event: the login is renewed before its request is sent.
::
++  test-a-message-pumped-by-runner-upkeep-renews-an-expired-login-first
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (on-runner (expired-subscription conversations 'openai' device-url:auth))
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~bus' '0v2' 'Hello')
  ;<  *  bind:m  (do-poke %harness-runner-request !>((runner-job heard)))
  ;<  *  bind:m
    (do-poke %harness-action-1 !>(`action:h`[%config 'room' (pin:hl defaults.saved)]))
  ;<  queued=(list card)  bind:m  (hear 'room' '~bus' '0v3' 'Then this.')
  ;<  ~  bind:m  (ex-equal !>((bearers queued %llm)) !>(~))
  =/  frame
    '{"jsonrpc":"2.0","id":1,"method":"harness/runners","params":{"action":"revoke","id":"laptop"}}'
  =/  =update:v1:ac  [%messages 'owner-ui' %agent ~[[1 t0 frame]]]
  ;<  revoked=(list card)  bind:m
    (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
  ;<  ~  bind:m  (ex-equal !>((bearers revoked %llm)) !>(~))
  ;<  renewed=(list card)  bind:m  (answer-renewal revoked 200)
  ;<  ~  bind:m
    %+  ex-equal
      !>((turn (bearers renewed %llm) |=([=wire url=@t bearer=@t] [`@t`(snag 1 wire) url bearer])))
    !>(~[['room' device-url:auth 'Bearer rotated-token']])
  (ex-equal !>((mentions renewed 'Then this.')) !>(&))
::  .who's .event in .sid, after .saved loads, answered with .response.
::  Returns the cards the answer produced and the state after.
::
++  answered
  |=  [saved=current-state sid=@t who=@t event=@t response=sign-arvo]
  =/  m  (mare ,[caz=(list card) after=current-state])
  ^-  form:m
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  heard=(list card)  bind:m  (hear sid who event '~nec: see you all then')
  ;<  caz=(list card)  bind:m  (do-arvo wire:(snag 0 (model-requests heard)) response)
  ;<  after=current-state  bind:m  get-state
  (pure:m caz after)
::  How .event in .sid settled in .saved: its phase, its outbox record, and
::  whether .sid still works on an input.
::
++  ended
  |=  [saved=current-state sid=@t event=@t]
  ^-  [phase=phase:hh publication=(unit [?(%reply %failure %cancelled) @t]) busy=?]
  =/  id  (input-id:hd sid event)
  =/  publication  (~(get by outbox.hands.saved) id)
  :+  phase:(~(got by observations.hands.saved) id)
    ?~(publication ~ `[kind body]:u.publication)
  (~(has by active.hands.saved) sid)
::  The run report of .event in .sid, if it has one.
::
++  report-of
  |=  [sid=@t event=@t]
  =/  m  (mare ,(unit (map @t json)))
  ^-  form:m
  ;<  =cage  bind:m  (got-peek /x/run/[sid]/(scot %uv (input-id:hd sid event)))
  =/  report  !<((unit json) q.cage)
  ?~  report  (pure:m ~)
  ?>  ?=(%o -.u.report)
  (pure:m `p.u.report)
++  overloaded
  ^-  sign-arvo
  =/  body  '{"error":"overloaded"}'
  [%iris %http-response %finished [503 ~] `['application/json' (as-octs:mimes:html body)]]
::  A Chat Completions answer with no text cut off at the output limit.
::
++  cut-off
  ^-  sign-arvo
  =/  body
    '{"choices":[{"message":{"role":"assistant","content":""},"finish_reason":"length"}]}'
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
++  silent-turn  [%completed ~ |]
::  An unmentioned message answered with nothing, NO_REPLY or a near miss of
::  it is finished with nothing to publish, and its run reports no reply.
::
++  test-an-unmentioned-message-answered-with-nothing-is-not-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  quiet
    |=  text=@t
    =/  n  (mare ,~)
    ^-  form:n
    ;<  [* after=current-state]  bind:n
      (answered talked 'room' '~nec' 'unaddressed/0v2' (answer text ~))
    ;<  ~  bind:n  (ex-equal !>((ended after 'room' 'unaddressed/0v2')) !>(silent-turn))
    ;<  report=(unit (map @t json))  bind:n  (report-of 'room' 'unaddressed/0v2')
    (ex-equal !>((~(got by (need report)) 'status')) !>(`json`[%s 'no_reply']))
  ;<  ~  bind:m  (quiet '')
  ;<  ~  bind:m  (quiet 'NO_REPLY')
  (quiet '**no_reply**')
::  The same answers to a mention, a DM and a Lens retry are published.
::
++  test-nothing-or-no-reply-to-a-mention-a-dm-or-a-lens-retry-is-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  sent
    |=  [sid=@t who=@t event=@t text=@t]
    =/  n  (mare ,~)
    ^-  form:n
    ;<  [* after=current-state]  bind:n  (answered talked sid who event (answer text ~))
    (ex-equal !>((ended after sid event)) !>([%completed `[%reply text] |]))
  ;<  ~  bind:m  (sent 'room' '~nec' '0v2' 'NO_REPLY')
  ;<  ~  bind:m  (sent 'room' '~nec' '0v2' '')
  ;<  ~  bind:m  (sent 'dm' '~bus' '0v2' 'NO_REPLY')
  (sent 'room' '~nec' 'lens-retry/0v2' 'NO_REPLY')
::  A failure on an unmentioned message is finished with nothing to publish;
::  its run reports the error.
::
++  test-a-failure-on-an-unmentioned-message-is-not-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* after=current-state]  bind:m
    (answered talked 'room' '~nec' 'unaddressed/0v2' overloaded)
  ;<  ~  bind:m
    (ex-equal !>((ended after 'room' 'unaddressed/0v2')) !>([%failed ~ |]))
  ;<  report=(unit (map @t json))  bind:m  (report-of 'room' 'unaddressed/0v2')
  ;<  ~  bind:m  (ex-equal !>((~(got by (need report)) 'status')) !>(`json`[%s 'error']))
  (ex-equal !>(?=([~ %s *] (~(get by (need report)) 'error'))) !>(&))
::  A failure on a mention is published.
::
++  test-a-failure-on-a-mention-is-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* after=current-state]  bind:m  (answered talked 'room' '~nec' '0v2' overloaded)
  =/  settled  (ended after 'room' '0v2')
  ;<  ~  bind:m  (ex-equal !>(phase.settled) !>(%failed))
  (ex-equal !>(?=([~ %failure *] publication.settled)) !>(&))
::  A scheduled run's failure is published for the schedule's retry, even for
::  an input that carries the prefix.
::
++  test-a-scheduled-runs-failure-on-a-marked-input-is-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  talked
  =/  act=action:c
    :*  %add  0v1  'room'  '~nec'  %prompt
        %-  pairs:enjs:format
        :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check status']
            ['runs' %s '2']
        ==
    ==
  =/  job  (create:schedule act ['tlon' 'chat/~lux/test' 'room' ~['~nec'] &] ~ t0)
  =.  schedules.saved  (my ~[[0v1 job]])
  =.  sessions.saved
    (~(put by sessions.saved) run-sid.job [~[[%config-replaced (pin:hl defaults.saved)]] 1])
  =.  bindings.hands.saved
    %+  ~(put by bindings.hands.saved)  run-sid.job
    ['tlon' 'chat/~lux/test' run-sid.job ~['~nec'] &]
  ;<  [* after=current-state]  bind:m
    (answered saved run-sid.job '~nec' 'unaddressed/0v2' overloaded)
  =/  settled  (ended after run-sid.job 'unaddressed/0v2')
  ;<  ~  bind:m  (ex-equal !>(phase.settled) !>(%failed))
  (ex-equal !>(?=([~ %failure *] publication.settled)) !>(&))
::  A cancellation of an unmentioned turn is published. The input queued
::  behind it is cancelled before it ran, and has no run report.
::
++  test-a-cancelled-unmentioned-turn-is-published-and-a-cancelled-queued-input-has-no-report
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  *  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  *  bind:m  (hear 'room' '~nec' 'unaddressed/0v3' '~nec: bye')
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%cancel 'room']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m
    %+  ex-equal  !>((ended after 'room' 'unaddressed/0v2'))
    !>([%cancelled `[%cancelled 'Work was cancelled.'] |])
  ;<  ~  bind:m
    (ex-equal !>((ended after 'room' 'unaddressed/0v3')) !>([%cancelled ~ |]))
  ;<  report=(unit (map @t json))  bind:m  (report-of 'room' 'unaddressed/0v3')
  (ex-equal !>(report) !>(`(unit (map @t json))`~))
::  A mention queued behind an unmentioned turn runs once that turn ends
::  silent, and its answer is published.
::
++  test-a-mention-queued-behind-a-silent-turn-is-answered-after-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load talked lane-scry)
  ;<  heard=(list card)  bind:m  (hear 'room' '~nec' 'unaddressed/0v2' '~nec: see you all then')
  ;<  queued=(list card)  bind:m  (hear 'room' '~nec' '0v3' '~nec: what is on Friday?')
  ;<  next=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests heard)) (answer 'NO_REPLY' ~))
  ;<  silent=current-state  bind:m  get-state
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests next)) (answer 'The release.' ~))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((model-requests queued)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((ended silent 'room' 'unaddressed/0v2')) !>([%completed ~ &]))
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by active.hands.silent) 'room'))
    !>(`(input-id:hd 'room' '0v3'))
  ;<  ~  bind:m  (ex-equal !>((ended after 'room' 'unaddressed/0v2')) !>(silent-turn))
  (ex-equal !>((ended after 'room' '0v3')) !>([%completed `[%reply 'The release.'] |]))
::  An unmentioned turn's clean empty answer, on the Chat Completions stream
::  or the Anthropic route, is its answer: it settles silent without asking
::  a fallback model.
::
++  test-an-unmentioned-empty-answer-settles-silent-without-a-fallback-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  quiet
    |=  [url=@t type=@t body=@t]
    =/  n  (mare ,~)
    ^-  form:n
    =/  cfg  defaults:conversations
    =.  url.cfg  url
    =.  key.cfg  'fixture-key'
    =.  fallbacks.cfg  ~[['openrouter' 'backup']]
    =/  empty=sign-arvo
      [%iris %http-response %finished [200 ~] `[type (as-octs:mimes:html body)]]
    ;<  [caz=(list card) after=current-state]  bind:n
      %:  answered
        (chatted cfg '~nec: The release is on Friday.' 'Noted.')
        'room'  '~nec'  'unaddressed/0v2'  empty
      ==
    ;<  ~  bind:n  (ex-equal !>((model-requests caz)) !>(~))
    (ex-equal !>((ended after 'room' 'unaddressed/0v2')) !>(silent-turn))
  ;<  ~  bind:m
    %^  quiet  'https://openrouter.ai/api/v1/chat/completions'  'text/event-stream'
    'data: {"choices":[{"delta":{"content":""},"finish_reason":"stop"}]}\0a\0a'
  %^  quiet  'https://api.anthropic.com/v1/messages'  'application/json'
  '{"type":"message","content":[],"stop_reason":"end_turn","usage":{"input_tokens":30,"output_tokens":0}}'
::  An unmentioned turn that continues after a fallback or a tool call ends
::  silent on its final answer.
::
++  test-an-unmentioned-turn-ends-silent-after-a-fallback
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  defaults:conversations
  =.  fallbacks.cfg  ~[['openrouter' 'backup']]
  ;<  [caz=(list card) *]  bind:m
    %:  answered
      (chatted cfg '~nec: The release is on Friday.' 'Noted.')
      'room'  '~nec'  'unaddressed/0v2'  overloaded
    ==
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests caz)) (answer 'NO_REPLY' ~))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((ended after 'room' 'unaddressed/0v2')) !>(silent-turn))
++  test-an-unmentioned-turn-ends-silent-after-a-tool-call
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [caz=(list card) *]  bind:m
    %:  answered  talked  'room'  '~nec'  'unaddressed/0v2'
      (answer '' ~[['1' 'no_such_tool' '{}']])
    ==
  ;<  *  bind:m  (do-arvo wire:(snag 0 (model-requests caz)) (answer 'NO_REPLY' ~))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((ended after 'room' 'unaddressed/0v2')) !>(silent-turn))
::  A rate limit on an unmentioned turn still moves to the fallback model.
::
++  test-a-rate-limited-unmentioned-turn-still-fails-over
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  cfg  defaults:conversations
  =.  fallbacks.cfg  ~[['openrouter' 'backup']]
  =/  limited=sign-arvo
    =/  body  '{"error":{"message":"Rate limit exceeded","code":429}}'
    [%iris %http-response %finished [429 ~] `['application/json' (as-octs:mimes:html body)]]
  ;<  [caz=(list card) *]  bind:m
    %:  answered
      (chatted cfg '~nec: The release is on Friday.' 'Noted.')
      'room'  '~nec'  'unaddressed/0v2'  limited
    ==
  =/  model
    %.  (need (de:json:html body:(snag 0 (model-requests caz))))
    (ot:dejs:format ~[model+so:dejs:format])
  (ex-equal !>(model) !>('backup'))
::  A blank answer cut off at the output limit is not a choice to stay quiet:
::  the head publishes it, and the Tlon hand leaves it unsent by its text.
::
++  test-an-unmentioned-blank-answer-cut-off-at-its-limit-is-published
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* after=current-state]  bind:m
    (answered talked 'room' '~nec' 'unaddressed/0v2' cut-off)
  (ex-equal !>((ended after 'room' 'unaddressed/0v2')) !>([%completed `[%reply ''] |]))
::  Tool names of the first model request among .cards.
::
++  catalog
  |=  cards=(list card)
  ^-  (list @t)
  =/  sent  (model-requests cards)
  ?>  ?=(^ sent)
  =,  dejs:format
  %.  (need (de:json:html body.i.sent))
  (ot ~[tools+(ar (ot ~[function+(ot ~[name+so])]))])
::  The tools of the families a Tlon conversation is not offered.
::
++  trimmed
  ^-  (list @t)
  :~  'list_desk_scopes'  'read_desk_file'  'list_desk_files'  'propose_skill'
      'rehearse_skill'  'commit_skill'  'discard_skill'  'list_peer_access'
      'check_peer'  'list_peer_tools'  'call_peer_tool'  'ask_peer'  'workspace'
  ==
++  offers
  |=  [names=(list @t) name=@t]
  ^-  ?
  ?=(^ (find ~[name] names))
::  .owned with two enabled MCP servers, one named owner.
::
++  owned-with-server
  ^-  current-state
  =/  saved  owned
  %=  saved
    mcp-servers
      %-  my
      :~  ['owner' ['Owner account' 'https://mcp.example/owner' ~ &]]
          ['other' ['Other account' 'https://mcp.example/other' ~ &]]
      ==
  ==
::  The owner's turn in their DM. The catalog of an ACP owner session is
::  pinned in harness-size-recovery.
::
++  owners-dm-catalog
  ^-  (list @t)
  :~  'calculate'  'current_time'  'memory'  'lcm_search'  'lcm_read'
      'lcm_expand'  'web_search'  'http_fetch'  'curl'  'read_skill'
      'write_skill'  'delete_skill'  'run_subagent'  'list_mcp_servers'
      'list_mcp_tools'  'describe_mcp_tool'  'call_mcp_tool'  'tlon'  'tlon_workspace_plan'
      'tlon_workspace_create'  'tlon_workspace_link'  'tlon_read_history'
      'tlon_react'  'tlon_unreact'  'tlon_upload_image'  'cron_add'
      'reminder_add'  'schedule_once'  'cron_list'  'cron_remove'
      'cron_update'  'cron_delete'  'cron_retry'  'harness_admin'
      'set_timezone'
  ==
++  test-the-owners-tlon-dm-is-offered-no-clay-authoring-peer-or-workspace-tools
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load owned-with-server lane-scry)
  ;<  asked=(list card)  bind:m  (hear 'owner' '~nec' 'ask' 'What can you do?')
  =/  names  (catalog asked)
  ;<  ~  bind:m  (ex-equal !>(names) !>(owners-dm-catalog))
  ::  A call by name to a tool the catalog left out is refused; the owner's
  ::  MCP server is still listed.
  ;<  *  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests asked))
    %+  answer  ''
    :~  ['clay-1' 'read_desk_file' '{"path":"/harness/sys/kelvin"}']
        ['peer-1' 'ask_peer' '{"ship":"~bus","prompt":"Hello"}']
        ['mcp-1' 'list_mcp_servers' '{}']
    ==
  ;<  after=current-state  bind:m  get-state
  =/  results  (tool-results log:(~(got by sessions.after) 'owner'))
  =/  refusal  'rejected: tool is not granted for this session'
  ;<  ~  bind:m
    %+  ex-equal  !>([(~(got by results) 'clay-1') (~(got by results) 'peer-1')])
    !>([refusal refusal])
  %+  ex-equal  !>(?=(^ (find "\"id\":\"owner\"" (trip (~(got by results) 'mcp-1')))))
  !>(&)
::  The channel saves both MCP servers, and a trusted ship's grant names
::  both; its ceiling is made from that grant as harness-tlon makes it.
::
++  mcp-ceiling-scry
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?.  ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] parts)  (lane-scry path)
  ?:  =('~nec' i.t.t.t.t.t.t.parts)  `!>(`hand-authority:adapter`[& ~])
  =/  grant=(list tool-grant:h)  ~[%web [%mcp 'owner'] [%mcp 'other']]
  `!>(`hand-authority:adapter`[& `(guest-tools:ht (with-tlon:ht grant))])
::  .who's channel turn lists the MCP servers and names each in a list and a
::  call: the servers listed, the results recorded, and the calls sent.
::
++  mcp-turn
  |=  who=@t
  =/  m  (mare ,[listed=@t results=(map @t @t) sent=(list @t)])
  ^-  form:m
  =/  saved  owned-with-server
  =/  servers=(list tool-grant:h)  ~[[%mcp 'owner'] [%mcp 'other']]
  =/  both  defaults.saved(tools (weld tools.defaults.saved servers))
  =.  sessions.saved  (~(put by sessions.saved) 'room' [~[[%config-replaced (pin:hl both)]] 1])
  ;<  ~  bind:m  (load saved mcp-ceiling-scry)
  ;<  asked=(list card)  bind:m  (hear 'room' who 'ask' 'Which servers can you use?')
  ;<  called=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests asked))
    %+  answer  ''
    :~  ['servers' 'list_mcp_servers' '{}']
        ['owner-list' 'list_mcp_tools' '{"server":"owner"}']
        ['owner-call' 'call_mcp_tool' '{"server":"owner","name":"lookup","arguments":"{}"}']
        ['other-list' 'list_mcp_tools' '{"server":"other"}']
        ['other-call' 'call_mcp_tool' '{"server":"other","name":"lookup","arguments":"{}"}']
    ==
  ;<  after=current-state  bind:m  get-state
  =/  results  (tool-results log:(~(got by sessions.after) 'room'))
  =/  sent
    %+  murn  called
    |=  c=card
    ^-  (unit @t)
    ?.  ?=([%pass [%tool-2 *] %arvo %i %request *] c)  ~
    `(rear `wire`p.c)
  (pure:m [(~(got by results) 'servers') results (sort sent aor)])
++  test-only-the-owner-lists-or-calls-the-mcp-server-named-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  guest=[listed=@t results=(map @t @t) sent=(list @t)]  bind:m  (mcp-turn '~bus')
  ;<  owner=[listed=@t results=(map @t @t) sent=(list @t)]  bind:m  (mcp-turn '~nec')
  =/  lists  |=([listed=@t id=tape] ?=(^ (find "\"id\":\"{id}\"" (trip listed))))
  =/  refusal  'rejected: tool is not granted for this session'
  ;<  ~  bind:m
    %+  ex-equal
      !>  :*  (lists listed.guest "owner")  (lists listed.guest "other")
              (~(get by results.guest) 'owner-list')  (~(get by results.guest) 'owner-call')
              sent.guest
          ==
    !>([| & `refusal `refusal `(list @t)`~['other-call' 'other-list']])
  %+  ex-equal
    !>([(lists listed.owner "owner") (lists listed.owner "other") sent.owner])
  !>([& & `(list @t)`~['other-call' 'other-list' 'owner-call' 'owner-list']])
::  A channel's saved Defaults grant all four families, and a trusted ship's
::  ceiling names them too; neither the owner nor the trusted ship is
::  offered them there.
::
++  family-ceiling-scry
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?.  ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] parts)  (lane-scry path)
  ?:  =('~nec' i.t.t.t.t.t.t.parts)  `!>(`hand-authority:adapter`[& ~])
  =/  ceiling=(list tool-grant:h)
    ~[%web [%clay ~] %author %peers %workspace %tlon-read %tlon-write]
  `!>(`hand-authority:adapter`[& `ceiling])
++  test-a-channel-whose-defaults-grant-the-trimmed-families-offers-none-of-them
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load owned family-ceiling-scry)
  ;<  owner=(list card)  bind:m  (hear 'room' '~nec' 'own' 'What can you do?')
  ;<  ~  bind:m  (load owned family-ceiling-scry)
  ;<  guest=(list card)  bind:m  (hear 'room' '~bus' 'guest' 'What can you do?')
  =/  mine  (catalog owner)
  =/  theirs  (catalog guest)
  ;<  ~  bind:m
    %+  ex-equal  !>([(lien trimmed (cury offers mine)) (lien trimmed (cury offers theirs))])
    !>([| |])
  %+  ex-equal  !>([(offers mine 'web_search') (offers mine 'tlon') (offers theirs 'web_search')])
  !>([& & &])
::  The operator's local prompt into the owner's Tlon DM is trimmed as the
::  owner's own turn there is; the same prompt into a conversation with no
::  Tlon binding keeps every family.
::
++  test-a-local-prompt-into-a-tlon-conversation-is-offered-no-trimmed-family
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =.  sessions.saved  (~(put by sessions.saved) 'local' (idle saved))
  =/  prompt
    |=  sid=@t
    (do-poke %harness-action !>(`action:h`[%send sid 'What can you do?']))
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  tlon=(list card)  bind:m  (prompt 'owner')
  ;<  ~  bind:m  (load saved lane-scry)
  ;<  local=(list card)  bind:m  (prompt 'local')
  %+  ex-equal
    !>([(lien trimmed (cury offers (catalog tlon))) (levy trimmed (cury offers (catalog local)))])
  !>([| &])
::  The owner's /work in a channel answers to the channel's Workspace grant,
::  which a Tlon conversation's model is not offered.
::
++  test-the-owners-work-command-in-a-channel-keeps-the-channels-workspace-grant
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  conversations
  =.  corpus.saved  (sync:corpus corpus.saved sessions.saved)
  ;<  ~  bind:m  (load saved settings-scry)
  ;<  *  bind:m  (hear 'room' '~nec' 'work' '/work projects')
  ;<  after=current-state  bind:m  get-state
  =/  replied  (reply log:(~(got by sessions.after) 'room'))
  %+  ex-equal  !>(replied)
  !>(`'Active projects\0a\0aNo active projects.\0a\0aCreate project: /work project-new')
::  Conversations a reset meets through the Tlon hand, each with a model of
::  its own: the owner ~nec's DM, a channel, ~bus's DM, a schedule's run in
::  the owner's DM and a conversation of another hand, where ~nec speaks too.
::
++  resettable
  ^-  current-state
  =/  saved  conversations
  =/  cfg  defaults.saved
  =/  idle=(list event:h)  ~[[%config-replaced (pin:hl cfg(model 'old'))]]
  =.  sessions.saved
    %-  my
    :~  ['room' [idle 1]]  ['dm' [idle 1]]  ['owner-dm' [idle 1]]
        ['schedule-0v1' [idle 1]]  ['elsewhere' [idle 1]]
    ==
  =.  bindings.hands.saved
    %-  ~(gas by bindings.hands.saved)
    :~  ['owner-dm' ['tlon' 'dm/~nec' 'owner-dm' ~['~nec'] &]]
        ['schedule-0v1' ['tlon' 'dm/~nec' 'schedule-0v1' ~['~nec'] &]]
        ['elsewhere' ['fixture' 'elsewhere-room' 'elsewhere' ~['~nec'] &]]
    ==
  =/  job=schedule:c  *schedule:c
  =.  schedules.saved
    (my ~[[0v1 job(run-sid 'schedule-0v1', sid 'owner-dm', state %paused)]])
  saved
::  The hand lets ~nec change any conversation and calls every one an
::  administrative one, so only the head's own rule can refuse a reset.
::
++  admin-scry
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gx @ %harness-tlon @ %admin @ %noun ~] path)  `!>(&)
  (settings-scry path)
++  reset-by
  |=  [sid=@t who=@t text=@t]
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  ~  bind:m  (load resettable admin-scry)
  ;<  *  bind:m  (hear sid who 'reset' text)
  get-state
::  In their DM the owner resets every Tlon conversation, that DM first, and
::  the answer follows the reset there. Another hand's conversation keeps
::  its model.
::
++  test-the-owner-resets-every-conversation-from-their-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  resettable
  ;<  after=current-state  bind:m  (reset-by 'owner-dm' '~nec' '/model default all confirm')
  =/  own  |=(sid=@t model:config:(play:hl log:(~(got by sessions.after) sid)))
  =/  log  log:(~(got by sessions.after) 'owner-dm')
  ;<  ~  bind:m  (ex-equal !>((reply log)) !>(`(reset:command 4 0 defaults.start)))
  ;<  ~  bind:m  (ex-equal !>(`@tas`-:(snag 1 log)) !>(`@tas`%config-replaced))
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~['owner-dm' 'room' 'dm' 'schedule-0v1'] own))
    !>(`(list (unit model-settings:h))`~[~ ~ ~ ~])
  %+  ex-equal  !>(log:(~(got by sessions.after) 'elsewhere'))
  !>(log:(~(got by sessions.start) 'elsewhere'))
::  A refused reset or preview records the command and its refusal and
::  changes no conversation.
::
++  ex-reset-refused
  |=  [sid=@t who=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-reset-refused-for sid who '/model default all')
  (ex-reset-refused-for sid who '/model default all confirm')
++  ex-reset-refused-for
  |=  [sid=@t who=@t text=@t]
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  resettable
  ;<  after=current-state  bind:m  (reset-by sid who text)
  =/  log  log:(~(got by sessions.after) sid)
  ;<  ~  bind:m  (ex-equal !>((reply log)) !>(`refused-reset:command))
  ;<  ~  bind:m  (ex-equal !>((slag 2 log)) !>(log:(~(got by sessions.start) sid)))
  %+  ex-equal  !>((~(del by sessions.after) sid))
  !>((~(del by sessions.start) sid))
++  test-a-guest-cannot-reset-from-their-dm
  (eval-mare (ex-reset-refused 'dm' '~bus'))
++  test-the-owner-cannot-reset-from-a-channel
  (eval-mare (ex-reset-refused 'room' '~nec'))
++  test-a-speaker-of-another-hand-cannot-reset
  (eval-mare (ex-reset-refused 'elsewhere' '~nec'))
++  test-a-schedules-run-cannot-reset
  (eval-mare (ex-reset-refused 'schedule-0v1' '~nec'))
::  An input waiting behind a turn when the reset comes uses the default.
::
++  test-a-queued-input-after-a-reset-uses-the-default
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  resettable
  =/  reset-frame=update:v1:ac
    [%messages 'fixture' %agent ~[[1 t0 '{"jsonrpc":"2.0","id":1,"method":"harness/models/reset","params":{}}']]]
  ;<  ~  bind:m  (load start admin-scry)
  ;<  first=(list card)  bind:m  (hear 'owner-dm' '~nec' 'first' 'First question')
  ;<  queued=(list card)  bind:m  (hear 'owner-dm' '~nec' 'second' 'Second question')
  ;<  *  bind:m  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(reset-frame)])
  ;<  next=(list card)  bind:m
    (do-arvo wire:(snag 0 (model-requests first)) (answer 'First answer.' ~))
  =/  model-of
    |=  cards=(list card)
    (string:j (need (de:json:html body:(snag 0 (model-requests cards)))) 'model')
  ;<  ~  bind:m  (ex-equal !>((model-of first)) !>('old'))
  ;<  ~  bind:m  (ex-equal !>((model-requests queued)) !>(~))
  (ex-equal !>((model-of next)) !>(model.defaults.start))
::  The owner's local prompt in a channel gives the model harness_admin, and
::  its reset call puts every conversation that may follow the default model
::  back on it, this one included.
::
++  test-the-admin-tool-resets-every-conversation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  resettable
  ;<  ~  bind:m  (load start admin-scry)
  ;<  sent=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'room' 'Reset every model.']))
  ;<  called=(list card)  bind:m
    %+  do-arvo  wire:(snag 0 (model-requests sent))
    %+  answer  ''
    ~[['reset' 'harness_admin' '{"method":"harness/models/reset","params":"{}"}']]
  ::  The head hands itself the call, then the call's answer.
  =/  self-poke
    |=  [cards=(list card) =mark]
    ^-  vase
    %+  snag  0
    %+  murn  cards
    |=  c=card
    ?.  ?=([%pass * %agent * %poke @ *] c)  ~
    ?.  =(mark p.cage.task.q.c)  ~
    `q.cage.task.q.c
  ;<  answered=(list card)  bind:m
    (do-poke %harness-effect (self-poke called %harness-effect))
  ;<  *  bind:m
    (do-poke %harness-admin-result (self-poke answered %harness-admin-result))
  ;<  after=current-state  bind:m  get-state
  =/  own  |=(sid=@t model:config:(play:hl log:(~(got by sessions.after) sid)))
  =/  room  log:(~(got by sessions.after) 'room')
  =/  answer  (need (de:json:html (tool-result room)))
  =/  counts
    (pairs:enjs:format ~[['conversationsReset' %n '4'] ['defaultRefused' %n '0']])
  ;<  ~  bind:m  (ex-equal !>((get:j answer 'result')) !>(`(unit json)`[~ counts]))
  ;<  ~  bind:m
    %+  ex-equal  !>((turn ~['room' 'owner-dm' 'dm' 'schedule-0v1'] own))
    !>(`(list (unit model-settings:h))`~[~ ~ ~ ~])
  %+  ex-equal  !>(log:(~(got by sessions.after) 'elsewhere'))
  !>(log:(~(got by sessions.start) 'elsewhere'))
::  .owned with an exchange and a checkpoint in the owner's DM and in the
::  shared channel, each with its own model settings, zero data retention,
::  a tool grant and a schedule. The channel's memory is off.
::
++  histories
  ^-  current-state
  =/  saved  owned
  =/  cfg  defaults.saved
  =/  own  (pin:hl cfg(model 'own-model'))
  =.  own  own(zdr &, tools ~[%web])
  =/  history
    |=  [sid=@t address=@t]
    ^-  session:h
    :_  1
    %-  flop
    ^-  (list event:h)
    :~  [%config-replaced own]
        :-  %input-received
        :*  0v1  [%hand sid 'tlon' address '0v1' '~nec']  `~nec  `[%hand sid]  t0
            [%user 'The earlier-marker question.']
        ==
        [%llm-requested 0 %turn]
        [%llm-routed 0 cfg]
        [%llm-completed 0 %stop [1 1] [%assistant 'The earlier-marker answer.' ~]]
        [%compaction-completed 1 'The summary-marker checkpoint.']
    ==
  =/  plan
    |=  [id=@uv sid=@t =binding:hh]
    =/  args
      %-  pairs:enjs:format
      :~  ['schedule' %s '0 9 * * *']  ['timezone' %s 'UTC']  ['prompt' %s 'Check status']
          ['runs' %s '2']
      ==
    [id (create:schedule [%add id sid '~nec' %prompt args] binding ~ t0)]
  =.  sessions.saved
    %-  ~(gas by sessions.saved)
    :~  ['room' (history 'room' 'chat/~lux/test')]
        ['owner' (history 'owner' 'dm/~nec')]
    ==
  =.  schedules.saved
    %-  my
    :~  (plan 0v1 'room' (~(got by bindings.hands.saved) 'room'))
        (plan 0v2 'owner' (~(got by bindings.hands.saved) 'owner'))
    ==
  saved(disabled.knowledge (~(put in disabled.knowledge.saved) 'room'))
++  marked
  |=  [messages=(list [role=@t text=@t]) marker=tape]
  ^-  ?
  (lien messages |=([role=@t text=@t] ?=(^ (find marker (trip text)))))
::  The owner's /new in .sid records a reset before its input and replies
::  without a model request. The next request carries only the /new exchange
::  and the new message. The settings, schedules, memory switch and saved
::  memory are unchanged, and the earlier messages stay in the transcript.
::
++  ex-new-session
  |=  sid=@t
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  histories
  =/  earlier  log:(~(got by sessions.start) sid)
  ;<  ~  bind:m  (load start lane-scry)
  ;<  reset=(list card)  bind:m  (hear sid '~nec' 'new' '/new')
  ;<  after=current-state  bind:m  get-state
  ;<  next=(list card)  bind:m  (hear sid '~nec' 'next' 'The next-marker question.')
  =/  log  log:(~(got by sessions.after) sid)
  =/  before  (play:hl earlier)
  =/  now  (play:hl log)
  =/  messages  (request-messages next)
  =/  exchange
    (skim messages |=([role=@t text=@t] |(=('user' role) =('assistant' role))))
  ;<  ~  bind:m  (ex-equal !>((reply log)) !>(`'New session started.'))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>(?=([[%command-completed *] [%input-received *] [%context-reset ~] *] log))
  ;<  ~  bind:m  (ex-equal !>((slag 3 log)) !>(earlier))
  ;<  ~  bind:m  (ex-equal !>((model-requests reset)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(model.config.now) !>(model.config.before))
  ;<  ~  bind:m  (ex-equal !>(zdr.config.now) !>(zdr.config.before))
  ;<  ~  bind:m  (ex-equal !>(tools.config.now) !>(tools.config.before))
  ;<  ~  bind:m  (ex-equal !>(schedules.after) !>(schedules.start))
  ;<  ~  bind:m  (ex-equal !>(disabled.knowledge.after) !>(disabled.knowledge.start))
  ;<  ~  bind:m  (ex-equal !>(records.knowledge.after) !>(records.knowledge.start))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien (transcript:hl log) |=([* * =item:h] =([%user 'The earlier-marker question.'] item))))
  ;<  ~  bind:m  (ex-equal !>((marked messages "earlier-marker")) !>(|))
  ;<  ~  bind:m  (ex-equal !>((marked messages "summary-marker")) !>(|))
  ;<  ~  bind:m  (ex-equal !>((marked messages "Historical checkpoint")) !>(|))
  =/  answers  (skim messages |=([role=@t *] =('assistant' role)))
  ;<  ~  bind:m
    %+  ex-equal  !>(answers)
    !>(`(list [role=@t text=@t])`~[['assistant' 'New session started.']])
  ;<  ~  bind:m  (ex-equal !>((marked (scag 1 exchange) "/new")) !>(&))
  (ex-equal !>((marked (scag 1 (flop exchange)) "next-marker")) !>(&))
::
++  test-the-owners-new-starts-a-new-session-in-their-dm
  (eval-mare (ex-new-session 'owner'))
::
++  test-the-owners-new-starts-a-new-session-in-a-shared-channel
  (eval-mare (ex-new-session 'room'))
::  /new changes the conversation, so a guest in a channel and a DM partner
::  who is not the owner are refused, and nothing is reset.
::
++  test-a-guest-or-a-dm-partner-cannot-start-a-new-session
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-refused 'room' '~bus' '/new')
  (ex-refused 'dm' '~bus' '/new')
::  Only a bare /new resets: with an argument the owner gets its usage line
::  and the log gains only the input and that reply.
::
++  test-new-with-an-argument-answers-its-usage-and-resets-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  start  conversations
  =/  before  log:(~(got by sessions.start) 'room')
  ;<  log=(list event:h)  bind:m  (say 'room' '~nec' '/new extra')
  ;<  ~  bind:m  (ex-equal !>((reply log)) !>(`'Usage: /new'))
  (ex-equal !>((slag 2 log)) !>(before))
::  After an earlier checkpoint, /context reports one before /new and none
::  after it.
::
++  test-context-reports-no-checkpoint-after-new
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  checkpoint
    |=  log=(list event:h)
    ^-  tape
    =/  body  (trip (need (reply log)))
    =/  at  (need (find "Checkpoint: " body))
    (scag 12 (slag (add at 12) body))
  ;<  ~  bind:m  (load histories lane-scry)
  ;<  *  bind:m  (hear 'owner' '~nec' 'context-before' '/context')
  ;<  before=current-state  bind:m  get-state
  ;<  *  bind:m  (hear 'owner' '~nec' 'new' '/new')
  ;<  *  bind:m  (hear 'owner' '~nec' 'context-after' '/context')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m
    (ex-equal !>((checkpoint log:(~(got by sessions.before) 'owner'))) !>("present; sou"))
  (ex-equal !>((checkpoint log:(~(got by sessions.after) 'owner'))) !>("none\0aSelecte"))
::  A /new that arrives during a turn waits for it: the turn's answer is
::  recorded first, then the reset, its input and its reply.
::
++  test-a-new-during-a-turn-takes-effect-after-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load histories lane-scry)
  ;<  running=(list card)  bind:m  (hear 'owner' '~nec' 'ask' 'The running-marker question.')
  ;<  queued=(list card)  bind:m  (hear 'owner' '~nec' 'new' '/new')
  ;<  waiting=current-state  bind:m  get-state
  ;<  *  bind:m
    (do-arvo wire:(snag 0 (model-requests running)) (answer 'The running-marker answer.' ~))
  ;<  after=current-state  bind:m  get-state
  =/  reset  |=(=event:h ?=(%context-reset -.event))
  =/  log  log:(~(got by sessions.after) 'owner')
  ;<  ~  bind:m  (ex-equal !>((model-requests queued)) !>(~))
  ;<  ~  bind:m
    (ex-equal !>((lien log:(~(got by sessions.waiting) 'owner') reset)) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>(?=([[%command-completed *] [%input-received *] [%context-reset ~] [%llm-completed *] *] log))
  (ex-equal !>((reply log)) !>(`'New session started.'))
--
