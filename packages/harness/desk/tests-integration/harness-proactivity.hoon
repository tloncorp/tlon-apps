::  Owner proactivity through the full head, driven by test-agent. ~nec
::  owns the bot; 'owner' is their DM, 'room' a channel and 'guest' another
::  ship's DM. No card is delivered.
/-  h=harness, hh=harness-hand, t=harness-tlon, adapter=harness-adapter,
    pv=harness-proactivity, work=harness-workspace, renew=harness-oauth, *harness-store
/+  *test-agent, policy=harness-defaults, hl=harness, ht=harness-tools, pa=harness-proactivity,
    j=harness-provider-wire, auth=harness-auth
/=  head  /app/harness
/=  acp-test  /tests-integration/harness-acp
/=  hand  /tests-integration/harness-hand
/=  observed  /tests/harness-observe
|%
++  t0  ~2026.3.11..19.30.00
++  owned
  ^-  current-state
  =/  saved  *current-state
  =.  saved
    %=  saved
      defaults  builtin-config:policy
      local-mcp-seen  1
      provider-keys  (my ~[['openrouter' 'fixture-key']])
    ==
  =.  url.defaults.saved  'https://openrouter.ai/api/v1/chat/completions'
  =/  idle=(list event:h)  ~[[%config-replaced (pin:hl defaults.saved)]]
  =.  sessions.saved  (my ~[['owner' [idle 1]] ['room' [idle 1]] ['guest' [idle 1]]])
  =.  bindings.hands.saved
    %-  my
    :~  ['owner' ['tlon' 'dm/~nec' 'owner' ~['~nec'] &]]
        ['room' ['tlon' 'chat/~lux/plans' 'room' ~['*'] &]]
        ['guest' ['tlon' 'dm/~bus' 'guest' ~['~bus'] &]]
    ==
  saved
::  The Tlon hand: ~nec owns the bot, 'owner' is their DM, and every
::  speaker may speak and configure where they are.
++  scry  (scry-with dm)
++  dm
  ^-  (list message:pv)
  :~  ['~nec/~2026.03.09..15.00.00' ~nec ~2026.3.9..15.00.00 'Compare the two venue quotes, please.']
      ['~zod/~2026.03.09..15.01.00' ~zod ~2026.3.9..15.01.00 'On it.']
  ==
++  scry-with
  |=  messages=(list message:pv)
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?:  ?=([%gx @ %harness-tlon @ %proactive-dm %noun ~] parts)
    `!>(`(unit [sid=@t dm=(list message:pv)])``['owner' messages])
  ?:  ?=([%gu @ %harness-tlon @ %$ ~] parts)  `!>(&)
  ?:  ?=([%gx @ %harness-tlon @ %main @ %noun ~] parts)  `!>(`(unit @t)`~)
  ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] parts)
    `!>(`peer-trust:t`[[& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~] |])
  ?:  ?=([%gx @ %harness-tlon @ %admin @ %noun ~] parts)
    `!>(=('owner' i.t.t.t.t.t.parts))
  ?:  ?|  ?=([%gx @ %harness-tlon @ %authority @ %noun ~] parts)
          ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] parts)
      ==
    `!>(`hand-authority:adapter`[& ~])
  ?:  ?=([%gx @ %harness-tlon @ %context @ @ %noun ~] parts)  `!>(`(unit @t)`~)
  `!>(&)
++  load
  |=  saved=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (start saved scry)
  (pure:m ~)
::  A reload arms upkeep a tick ahead, so a check that is due runs when that
::  wake fires.
++  start
  |=  [saved=current-state gate=$-(path (unit vase))]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  loaded=(list card)  bind:m  (reload saved gate)
  ;<  woken=(list card)  bind:m  wake
  (pure:m (weld loaded woken))
++  reload
  |=  [saved=current-state gate=$-(path (unit vase))]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate gate)
  (do-load head `!>(saved))
++  wake  (do-arvo /schedules/(scot %da +(t0)) [%behn %wake ~])
++  hear
  |=  [sid=@t who=@t event=@t text=@t]
  (do-poke %harness-hand !>(`request:hh`[event [%observe sid event who text]]))
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
++  reply
  |=  [saved=current-state sid=@t]
  ^-  @t
  =/  done
    %+  skim  log:(~(got by sessions.saved) sid)
    |=(=event:h ?=(%command-completed -.event))
  ?>  ?=([[%command-completed *] *] done)
  body.i.done
::
++  test-only-the-owner-in-their-dm-can-use-proactive
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =.  owner-timezone.saved  `'America/Chicago'
  ;<  ~  bind:m  (load saved)
  ;<  before=current-state  bind:m  get-state
  ;<  *  bind:m  (hear 'guest' '~bus' 'guest-on' '/proactive on')
  ;<  *  bind:m  (hear 'room' '~nec' 'room-on' '/proactive on')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(proactivity.before) !>(proactivity.after))
  ;<  ~  bind:m  (ex-equal !>((reply after 'guest')) !>(refused:pa))
  (ex-equal !>((reply after 'room')) !>(refused:pa))
::  The owner turns proactivity on in their DM, then off; off leaves nothing
::  of the earlier review readable.
++  test-the-owner-turns-proactivity-on-and-off-in-their-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =.  owner-timezone.saved  `'America/Chicago'
  =.  wording.proactivity.saved  `'Review the packet.'
  ;<  ~  bind:m  (load saved)
  ;<  *  bind:m  (hear 'owner' '~nec' 'on' '/proactive on')
  ;<  on=current-state  bind:m  get-state
  =/  reviewed  on
  =.  decisions.proactivity.reviewed  ~[[t0 %quiet 0v1 ~ 'Nothing new.' 0]]
  =.  holds.proactivity.reviewed  ~[['dm:~nec/1' 'A question for Friday' 'Ask Friday.' ~2026.3.13]]
  ;<  ~  bind:m  (load reviewed)
  ;<  *  bind:m  (hear 'owner' '~nec' 'off' '/proactive off')
  ;<  off=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(on.proactivity.on) !>(&))
  ;<  ~  bind:m  (ex-equal !>(`(unit @p)``~nec) !>(owner.proactivity.on))
  ;<  ~  bind:m  (ex-equal !>(on.proactivity.off) !>(|))
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.off) !>(~))
  (ex-equal !>(holds.proactivity.off) !>(~))
::  The reviewer's wording is ship configuration beside the prompt layers;
::  it does not change what readers of the layers see.
++  test-the-wording-is-stored-without-changing-the-prompt-layers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load owned)
  ;<  caz=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%proactive-wording 'Review the packet.']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((need wording.proactivity.after)) !>('Review the packet.'))
  ;<  ~  bind:m  (ex-equal !>(prompts.after) !>(prompts:owned))
  %+  ex-equal  !>(&)
  !>  %+  levy  caz
      |=(=card !?=([%give %fact * %harness-prompts-1 *] card))
::  The owner's /work message creates a task, which keeps that message
::  through a reload. Deleted and created again under its ID by the owner's
::  settings, the new task has no origin.
++  test-a-task-keeps-its-owner-message-until-it-is-deleted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (load owned)
  ;<  *  bind:m  (hear 'owner' '~nec' 'ask' '/work task-new Compare the two drafts')
  ::  A replay of the same message is one message that created one task.
  ;<  *  bind:m  (hear 'owner' '~nec' 'ask' '/work task-new Compare the two drafts')
  ;<  made=current-state  bind:m  get-state
  =/  tasks  ~(tap by tasks.workspace.made)
  ?>  ?=([[@ *] ~] tasks)
  =/  id=@t  p.i.tasks
  ;<  ~  bind:m  (load made)
  ;<  reloaded=current-state  bind:m  get-state
  =/  version  version:(~(got by tasks.workspace.reloaded) id)
  =/  owner-request
    |=  [request=@t action=@t args=json]
    (do-poke %harness-workspace !>(`request:work`[request action args]))
  ;<  *  bind:m
    %^  owner-request  'del'  'task-delete'
    (pairs:enjs:format ~[['id' %s id] ['version' (numb:enjs:format version)]])
  ;<  *  bind:m
    %^  owner-request  'make'  'task-create'
    (pairs:enjs:format ~[['id' %s id] ['title' %s 'Something else']])
  ;<  remade=current-state  bind:m  get-state
  =/  origin  (~(got by origins.proactivity.made) id)
  ;<  ~  bind:m  (ex-equal !>(text.origin) !>('/work task-new Compare the two drafts'))
  ;<  ~  bind:m  (ex-equal !>(origins.proactivity.reloaded) !>(origins.proactivity.made))
  ;<  ~  bind:m  (ex-equal !>(tasks.counts.proactivity.made) !>(1))
  ;<  ~  bind:m  (ex-equal !>(messages.counts.proactivity.made) !>(1))
  ;<  ~  bind:m  (ex-equal !>(title:(~(got by tasks.workspace.remade) id)) !>('Something else'))
  (ex-equal !>((~(has by origins.proactivity.remade) id)) !>(|))
::
::  Proactivity on for ~nec, with wording, and its hourly check due now.
++  reviewing
  ^-  current-state
  =/  saved  owned
  =.  owner-timezone.saved  `'America/Chicago'
  =.  proactivity.saved
    %=  proactivity.saved
      on  &
      owner  `~nec
      wording  `'Review the packet and reply with the decision JSON.'
      due  t0
    ==
  saved
++  requests
  |=  cards=(list card)
  ^-  (list [=wire body=@t])
  %+  murn  cards
  |=  c=card
  ^-  (unit [=wire body=@t])
  ?.  ?=([%pass [%llm *] %arvo %i %request *] c)  ~
  =/  sent=http-card:renew  c
  `[wire.sent q:(need body.request.sent)]
++  answer
  |=  text=@t
  ^-  sign-arvo
  =/  message  (pairs:enjs:format ~[['role' %s 'assistant'] ['content' %s text]])
  =/  choice  (pairs:enjs:format ~[['message' message] ['finish_reason' %s 'stop']])
  (completion choice 23 7)
++  completion
  |=  [choice=json prompt=@ud completion=@ud]
  ^-  sign-arvo
  =/  usage
    %-  pairs:enjs:format
    :~  ['prompt_tokens' (numb:enjs:format prompt)]
        ['completion_tokens' (numb:enjs:format completion)]
    ==
  =/  body  (en:json:html (pairs:enjs:format ~[['choices' %a ~[choice]] ['usage' usage]]))
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
::  Identified log lines include a per-operation suffix.
++  records
  |=  [name=@t cards=(list card)]
  ^-  (list (map @t json))
  %+  murn  (told:observed cards)
  |=  [line=@t fields=(map @t json)]
  ?:(=(name (end [3 (met 3 name)] line)) `fields ~)
++  record
  |=  [name=@t cards=(list card)]
  =/  matching  (records name cards)
  ?>  ?=([* ~] matching)
  i.matching
++  reviewed
  |=  cards=(list card)
  (record 'harness.proactive.reviewed' cards)
::  The newest tool result a model request carries.
++  tool-result
  |=  body=@t
  ^-  @t
  =/  parsed  (need (de:json:html body))
  ?>  ?=(%o -.parsed)
  =/  messages  (~(got by p.parsed) 'messages')
  ?>  ?=(%a -.messages)
  %-  rear
  %+  murn  p.messages
  |=  message=json
  ^-  (unit @t)
  ?>  ?=(%o -.message)
  ?.  =(`[%s 'tool'] (~(get by p.message) 'role'))  ~
  =/  content  (~(got by p.message) 'content')
  ?>(?=(%s -.content) `p.content)
::  The model asks for one tool before it answers.
++  calls
  |=  [name=@t args=@t]
  ^-  sign-arvo
  =/  call
    %-  pairs:enjs:format
    :~  ['id' %s 'call-1']  ['type' %s 'function']
        ['function' (pairs:enjs:format ~[['name' %s name] ['arguments' %s args]])]
    ==
  =/  message
    (pairs:enjs:format ~[['role' %s 'assistant'] ['content' %s ''] ['tool_calls' %a ~[call]]])
  =/  choice  (pairs:enjs:format ~[['message' message] ['finish_reason' %s 'tool_calls']])
  (completion choice 13 4)
::  An Anthropic answer that calls calculate, as +calls does on OpenRouter.
++  anthropic-calls
  ^-  sign-arvo
  =/  body
    %+  rap  3
    :~  '{"type":"message","role":"assistant","content":[{"type":"tool_use",'
        '"id":"call-1","name":"calculate","input":{"operation":"sum","values":[2,2]}}],'
        '"stop_reason":"tool_use","usage":{"input_tokens":4,"output_tokens":1}}'
    ==
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
++  selection
  ^-  @t
  %-  en:json:html
  %-  pairs:enjs:format
  :~  :-  'select'
      %-  pairs:enjs:format
      :~  ['text' %s 'The venue comparison is ready.']
          ['cites' %a ~[s+'dm:~nec/~2026.03.09..15.00.00']]
          ['timing' %s 'The review is Friday.']
      ==
      ['holds' %a ~]
      ['reason' %s 'A result the owner asked for.']
  ==
++  quiet
  ^-  @t
  %-  en:json:html
  %-  pairs:enjs:format
  ~[['select' ~] ['holds' %a ~] ['reason' %s 'Nothing needs them now.']]
::  The due check starts one turn built from the packet, in a conversation
::  of its own that offers read-only tools. Its answer is kept as a
::  decision, the message it selects is handed to the owner's DM binding as
::  one pending reply, and the conversation is gone.
++  test-a-selected-message-is-posted-to-the-owners-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  asked=current-state  bind:m  get-state
  ;<  listed=cage  bind:m  (got-peek /x/sessions)
  =/  ids  !<(json q.listed)
  ?>  ?=(%a -.ids)
  ;<  ~  bind:m  (ex-equal !>((lien p.ids |=(id=json =([%s 'owner'] id)))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lien p.ids |=(id=json =([%s '~proactive'] id)))) !>(|))
  ;<  told=(list card)  bind:m  (do-arvo wire.i.sent (answer selection))
  ;<  after=current-state  bind:m  get-state
  =/  decided  decisions.proactivity.after
  ?>  ?=([* ~] decided)
  =/  data  (reviewed told)
  ;<  ~  bind:m
    %+  ex-equal  !>(~(key by (~(del by data) 'reason')))
    !>  %-  silt
        ^-  (list @t)
        :~  'src'  'session'  'outcome'  'wording'  'prompt_tokens'  'completion_tokens'
            'tool_calls'  'cited'  'trigger'  'trace_id'  'delivery_trace_id'  'duration_ms'
        ==
  ;<  ~  bind:m
    (ex-equal !>((find-sub:ht 'venue' (en:json:html [%o data]))) !>(|))
  ;<  ~  bind:m  (ex-equal !>(wire.i.sent) !>(`wire`[%llm ~.~proactive ~.0 %turn ~]))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'Compare the two venue quotes' body.i.sent)) !>(&))
  =/  offers  |=(name=@t (find-sub:ht (rap 3 '"name":"' name '"' ~) body.i.sent))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((levy `(list @t)`~['lcm_search' 'workspace' 'tlon'] offers))
  ;<  ~  bind:m
    %+  ex-equal  !>(|)
    !>  %+  lien
          ^-  (list @t)
          :~  'tlon_workspace_plan'  'tlon_react'  'cron_add'  'harness_admin'
              'call_mcp_tool'  'run_js'  'run_subagent'  'write_skill'  'web_search'  'http_fetch'
          ==
        offers
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.asked) '~proactive')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((~(has by names.corpus.asked) '~proactive')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.after) '~proactive')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(has by turns.knowledge.after) '~proactive')) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>(|)
    !>((~(has by buffered.dreaming.maintenance.knowledge.after) '~proactive'))
  ;<  ~  bind:m  (ex-equal !>((~(has by names.corpus.after) '~proactive')) !>(|))
  ;<  ~  bind:m  (ex-equal !>(?=(^ pending.proactivity.asked)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(outcome.i.decided) !>(%selected))
  ;<  ~  bind:m  (ex-equal !>(wording.i.decided) !>((sham (need wording:proactivity:reviewing))))
  ;<  ~  bind:m  (ex-equal !>(pending.proactivity.after) !>(~))
  ;<  ~  bind:m  (ex-equal !>(?=(^ reviewed.proactivity.after)) !>(&))
  =/  posted  ~(val by outbox.hands.after)
  ?>  ?=([* ~] posted)
  ;<  ~  bind:m
    %+  ex-equal  !>([binding hand address sid kind body status]:i.posted)
    !>(['owner' 'tlon' 'dm/~nec' 'owner' %reply 'The venue comparison is ready.' %pending])
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien told |=(c=card ?=([%give %fact [[%hand-events ~] ~] *] c))))
  (ex-equal !>(checks.counts.proactivity.after) !>(1))
++  test-a-selected-review-links-its-execution-to-the-owner-dm-receipt
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  sent=(list card)  bind:m  (start reviewing scry)
  =/  request  (snag 0 (requests sent))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add now.b ~s4))))
  ;<  answered=(list card)  bind:m  (do-arvo wire.request (answer selection))
  =/  data  (reviewed answered)
  =/  root  (record 'harness.run.settled' answered)
  ;<  ~  bind:m  (ex-equal !>((~(got by root) 'trigger')) !>(s+'proactive'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'trace_id')) !>((~(got by root) 'trace_id')))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'duration_ms')) !>((numb:enjs:format 4.000)))
  ;<  after=current-state  bind:m  get-state
  =/  effect  (snag 0 ~(tap in ~(key by outbox.hands.after)))
  ;<  *  bind:m
    (do-poke %harness-hand !>(`request:hh`['claim' [%claim 'tlon' effect 'harness-tlon']]))
  ;<  receipts=(list card)  bind:m
    %+  do-poke  %harness-hand
    !>(`request:hh`['receipt' [%receipt-at 'tlon' effect 'harness-tlon' 1 %delivered 'post']])
  =/  delivered  (record 'harness.delivery' receipts)
  ;<  ~  bind:m  (ex-equal !>((~(got by delivered) 'delivery')) !>(s+'delivered'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'delivery_trace_id')) !>((~(got by delivered) 'trace_id')))
  (ex-equal !>(=((~(got by root) 'trace_id') (~(got by delivered) 'trace_id'))) !>(|))
::  A ship upgraded with a conversation of this name keeps its whole turn.
++  test-an-existing-proactive-conversation-survives-the-hourly-check-and-settlement
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  reviewing
  =/  sid=@t  '~proactive'
  =/  legacy  (~(got by sessions.saved) 'owner')
  =.  sessions.saved  (~(put by sessions.saved) sid legacy)
  ;<  caz=(list card)  bind:m  (start saved scry)
  ;<  checked=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((~(got by sessions.checked) sid)) !>(legacy))
  ;<  ~  bind:m
    (ex-equal !>((~(got by skips.counts.proactivity.checked) %session-in-use)) !>(1))
  ;<  sent=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send sid 'Continue the ordinary conversation.']))
  =/  turn  (snag 0 (requests sent))
  ;<  *  bind:m  (do-arvo wire.turn (answer 'Ordinary reply.'))
  ;<  after=current-state  bind:m  get-state
  =/  kept  (~(got by sessions.after) sid)
  ;<  listed=cage  bind:m  (got-peek /x/sessions)
  =/  ids  !<(json q.listed)
  ?>  ?=(%a -.ids)
  ;<  ~  bind:m  (ex-equal !>((lien p.ids |=(id=json =([%s sid] id)))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((~(has by names.corpus.after) sid)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.after) !>(~))
  %+  ex-equal  !>(&)
  !>((lien log.kept |=(e=event:h ?=([%llm-completed * %stop * [%assistant * ~]] e))))
::
::  Each index wake processes one phase of one conversation's backlog.
++  drain-corpus
  |=  fuel=@ud
  =/  m  (mare ,~)
  ^-  form:m
  ;<  saved=current-state  bind:m  get-state
  ?~  queued.corpus.saved  (pure:m ~)
  ?>  (gth fuel 0)
  =/  at  (need corpus-wake.saved)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now at)))
  ;<  *  bind:m  (do-arvo /corpus-index/(scot %da at) [%behn %wake ~])
  (drain-corpus (dec fuel))
::  The model searches the retained conversations before it answers: the
::  search runs, the turn goes on, and the decision counts the call.
++  test-a-review-can-search-retained-conversations-before-deciding
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  reviewing
  =/  room  (~(got by sessions.saved) 'room')
  =/  evidence  'The archive records a deposit of five doubloons.'
  =.  preferences.proactivity.saved  'Keep the archive password private.'
  =.  log.room  [[%input-received [0v1 [%acp 'fixture'] `~zod ~ t0 [%user evidence]]] log.room]
  =.  sessions.saved  (~(put by sessions.saved) 'room' room)
  ;<  caz=(list card)  bind:m  (start saved scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht evidence body.i.sent)) !>(|))
  ;<  ~  bind:m  (drain-corpus 32)
  ::  The pending packet and the room both say "archive"; an ordinary
  ::  owner search must return just the room's record.
  ;<  queried=(list card)  bind:m
    %-  do-update:acp-test
    :*  %messages  'fixture'  %agent
        :~  [1 t0 '{"jsonrpc":"2.0","id":1,"method":"harness/corpus/search","params":{"query":"archive"}}']
        ==
    ==
  =/  frames  (frames:acp-test queried)
  ?>  ?=([* ~] frames)
  =/  hits  (need (get:j (need (get:j i.frames 'result')) 'hits'))
  ?>  ?=([%a [* ~]] hits)
  ;<  ~  bind:m  (ex-equal !>((get:j i.p.hits 'snippet')) !>(`(unit json)``[%s evidence]))
  ;<  searched=(list card)  bind:m
    (do-arvo wire.i.sent (calls 'lcm_search' '{"query":"archive"}'))
  =/  next  (requests searched)
  ?>  ?=([* ~] next)
  ;<  told=(list card)  bind:m  (do-arvo wire.i.next (answer selection))
  ;<  after=current-state  bind:m  get-state
  =/  decided  decisions.proactivity.after
  ?>  ?=([* ~] decided)
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht evidence (tool-result body.i.next))) !>(&))
  ;<  ~  bind:m  (ex-equal !>(outcome.i.decided) !>(%selected))
  ;<  ~  bind:m
    (ex-equal !>((~(get by (reviewed told)) 'tool_calls')) !>(`(unit json)``n+'1'))
  (ex-equal !>(~(wyt by outbox.hands.after)) !>(1))
::  A review uses the owner's pinned DM model, even when the ship enabled
::  zero data retention after that conversation was created.
++  test-the-default-zdr-floor-reaches-the-review-and-its-tool-followup
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  reviewing
  =.  zdr.defaults.saved  &
  ;<  caz=(list card)  bind:m  (start saved scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  called=(list card)  bind:m
    (do-arvo wire.i.sent (calls 'calculate' '{"operation":"sum","values":[2,2]}'))
  =/  next  (requests called)
  ?>  ?=([* ~] next)
  =/  routing
    |=  body=@t
    (get:j (need (de:json:html body)) 'provider')
  =/  required  (de:json:html '{"zdr":true,"data_collection":"deny"}')
  ;<  ~  bind:m  (ex-equal !>((routing body.i.sent)) !>(required))
  (ex-equal !>((routing body.i.next)) !>(required))
::  The review on a subscription route whose login has expired renews the
::  login before its model request.
::
++  test-the-review-renews-an-expired-subscription-login-before-its-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (expired-subscription:hand reviewing 'openai' device-url:auth)
  ;<  caz=(list card)  bind:m  (start saved scry)
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  ;<  renewed=(list card)  bind:m  (answer-renewal:hand caz 200)
  %+  ex-equal  !>((bearers:hand renewed %llm))
  !>(~[[`wire`[%llm ~.~proactive ~.0 %turn ~] device-url:auth 'Bearer rotated-token']])
::  The review searches every conversation, so it requires zero data
::  retention when any conversation's own record does, with the default off.
::  Off OpenRouter it is skipped before a review conversation exists.
::
++  private-room
  |=  saved=current-state
  ^-  current-state
  =/  own=session-config:h  (pin:hl defaults.saved)
  =.  zdr.own  &
  saved(sessions (~(put by sessions.saved) 'room' [~[[%config-replaced own]] 1]))
++  test-a-review-requires-zdr-when-a-conversation-does
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (private-room reviewing)
  ;<  caz=(list card)  bind:m  (start saved scry)
  ;<  after=current-state  bind:m  get-state
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  =/  review  config:(play:hl log:(~(got by sessions.after) '~proactive'))
  =/  required  (de:json:html '{"zdr":true,"data_collection":"deny"}')
  ;<  ~  bind:m  (ex-equal !>(zdr.review) !>(&))
  (ex-equal !>((get:j (need (de:json:html body.i.sent)) 'provider')) !>(required))
++  test-a-review-off-openrouter-is-skipped-when-a-conversation-requires-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (private-room reviewing)
  =/  anthropic  defaults.saved(url 'https://api.anthropic.com/v1/messages', model 'claude-x')
  =.  sessions.saved
    (~(put by sessions.saved) 'owner' [~[[%config-replaced (pin:hl anthropic)]] 1])
  =.  provider-keys.saved  (~(put by provider-keys.saved) 'anthropic' 'fixture-anthropic')
  ;<  caz=(list card)  bind:m  (start saved scry)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.after) '~proactive')) !>(|))
  ;<  ~  bind:m  (ex-equal !>(running.proactivity.after) !>(|))
  (ex-equal !>(skips.counts.proactivity.after) !>((my ~[[%zdr 1]])))
::  A live peer conversation under peer defaults that require zero data
::  retention makes the review require it.
++  peer-room
  |=  saved=current-state
  ^-  current-state
  =/  input=admitted-input:h
    [0v1 [%peer ~bus 0v1] `~bus `[%peer ~bus 0v1] t0 [%user 'Do the work.']]
  =/  own=session-config:h  (pin:hl defaults.saved)
  =/  peer  defaults.saved
  %=  saved
    peer-base  `peer(zdr &)
    sessions
      %+  ~(put by sessions.saved)  'peer--~bus'
      [~[[%input-received input] [%config-replaced own]] 1]
  ==
++  test-a-review-requires-zdr-when-a-peer-conversation-follows-peer-defaults-that-do
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start (peer-room reviewing) scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  =/  required  (de:json:html '{"zdr":true,"data_collection":"deny"}')
  (ex-equal !>((get:j (need (de:json:html body.i.sent)) 'provider')) !>(required))
::  While reviews skip with zdr, /proactive names what requires it: the
::  default setting, the peer defaults, or the conversations whose own
::  setting does.
::
++  off-openrouter
  |=  saved=current-state
  ^-  current-state
  =/  anthropic  defaults.saved(url 'https://api.anthropic.com/v1/messages', model 'claude-x', fallbacks ~)
  =.  sessions.saved
    (~(put by sessions.saved) 'owner' [~[[%config-replaced (pin:hl anthropic)]] 1])
  saved(provider-keys (~(put by provider-keys.saved) 'anthropic' 'fixture-anthropic'))
::  Proactivity on, as it is by default, with reviewer wording installed, so
::  an hourly check would run.
++  worded
  |=  saved=current-state
  ^-  current-state
  saved(wording.proactivity `'Review the packet.')
++  proactive-report
  |=  saved=current-state
  =/  m  (mare ,@t)
  ^-  form:m
  ;<  ~  bind:m  (load saved)
  ;<  *  bind:m  (hear 'owner' '~nec' 'report' '/proactive')
  ;<  after=current-state  bind:m  get-state
  (pure:m (reply after 'owner'))
++  test-proactive-names-the-default-setting-when-it-requires-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (worded (off-openrouter owned))
  =.  zdr.defaults.saved  &
  ;<  shown=@t  bind:m  (proactive-report saved)
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'required by the default setting.' shown)) !>(&))
  (ex-equal !>((find-sub:ht '/zdr off' shown)) !>(|))
++  test-proactive-names-the-peer-defaults-when-a-peer-conversation-follows-them
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  shown=@t  bind:m  (proactive-report (worded (off-openrouter (peer-room owned))))
  =/  named  'required by the peer defaults, which the peer settings change.'
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht named shown)) !>(&))
  (ex-equal !>((find-sub:ht 'peer--~bus' shown)) !>(|))
++  test-proactive-names-the-conversations-whose-own-setting-requires-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  shown=@t  bind:m  (proactive-report (worded (off-openrouter (private-room owned))))
  ;<  ~  bind:m
    (ex-equal !>((find-sub:ht 'required by the conversation room, where /zdr off' shown)) !>(&))
  ;<  on=@t  bind:m  (proactive-report (worded (private-room owned)))
  (ex-equal !>((find-sub:ht 'Reviews cannot run while' on)) !>(|))
::  No check runs while proactivity is off or has no reviewer wording, so
::  /proactive does not say that reviews skip.
++  test-proactive-names-no-zdr-cause-when-no-check-would-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  blocked  (worded (off-openrouter (private-room owned)))
  =/  off  blocked
  =.  on.proactivity.off  |
  =/  bare  blocked
  =.  wording.proactivity.bare  `''
  ;<  stopped=@t  bind:m  (proactive-report off)
  ;<  unworded=@t  bind:m  (proactive-report bare)
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'Proactive messages: off' stopped)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'Reviews cannot run while' stopped)) !>(|))
  (ex-equal !>((find-sub:ht 'Reviews cannot run while' unworded)) !>(|))
::  A conversation that turns zero data retention on while a review runs makes
::  the review's next request require it. Off OpenRouter, no request goes out
::  without it.
::
++  turn-room-private
  =/  m  (mare ,~)
  ^-  form:m
  ;<  before=current-state  bind:m  get-state
  =/  own=session-config:h  config:(play:hl log:(~(got by sessions.before) 'room'))
  ;<  *  bind:m  (do-poke %harness-action-1 !>(`action:h`[%config 'room' own(zdr &)]))
  (pure:m ~)
++  test-a-running-review-requires-zdr-once-a-conversation-does
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  ~  bind:m  turn-room-private
  ;<  called=(list card)  bind:m
    (do-arvo wire.i.sent (calls 'calculate' '{"operation":"sum","values":[2,2]}'))
  =/  next  (requests called)
  ?>  ?=([* ~] next)
  =/  routing
    |=  body=@t
    (get:j (need (de:json:html body)) 'provider')
  =/  required  (de:json:html '{"zdr":true,"data_collection":"deny"}')
  ;<  ~  bind:m  (ex-equal !>((routing body.i.sent)) !>(~))
  (ex-equal !>((routing body.i.next)) !>(required))
++  test-a-running-review-off-openrouter-sends-nothing-once-a-conversation-requires-zdr
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  reviewing
  =/  anthropic  defaults.saved(url 'https://api.anthropic.com/v1/messages', model 'claude-x', fallbacks ~)
  =.  sessions.saved
    (~(put by sessions.saved) 'owner' [~[[%config-replaced (pin:hl anthropic)]] 1])
  =.  provider-keys.saved  (~(put by provider-keys.saved) 'anthropic' 'fixture-anthropic')
  ;<  caz=(list card)  bind:m  (start saved scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  ~  bind:m  turn-room-private
  ;<  called=(list card)  bind:m  (do-arvo wire.i.sent anthropic-calls)
  ::  The review's conversation is gone once it settles, so the tool's result
  ::  is read from the events it published.
  =/  tool-ran
    %+  lien  called
    |=  =card
    ?.  ?=([%give %fact [[%session %'~proactive' ~] ~] %harness-update *] card)  |
    =/  =update:h  !<(update:h q.cage.p.card)
    ?=([%event * %tool-completed * %'calculate' *] update)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(tool-ran) !>(&))
  ;<  ~  bind:m  (ex-equal !>((requests called)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(running.proactivity.after) !>(|))
  %+  ex-equal  !>((turn decisions.proactivity.after |=(=decision:pv outcome.decision)))
  !>(`(list outcome:pv)`~[%failed])
::  The review reads memory as the owner's private conversations do: a fact
::  saved in the owner's DM answers its read.
++  test-a-review-reads-a-fact-saved-in-the-owners-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  reviewing
  =.  due.proactivity.saved  (add t0 ~h1)
  ;<  *  bind:m  (start saved scry)
  ;<  *  bind:m  (hear 'owner' '~nec' 'keep' '/remember deposit The venue deposit is due Friday.')
  ;<  kept=current-state  bind:m  get-state
  ?>  (~(has by records.knowledge.kept) 'deposit')
  =/  wake  (need schedule-wake.kept)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now wake)))
  ;<  caz=(list card)  bind:m  (do-arvo /schedules/(scot %da wake) [%behn %wake ~])
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  read=(list card)  bind:m
    (do-arvo wire.i.sent (calls 'memory' '{"operation":"read","name":"deposit"}'))
  =/  next  (requests read)
  ?>  ?=([* ~] next)
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'No memory has that name' body.i.next)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'Shared memory is off' body.i.next)) !>(|))
  (ex-equal !>((find-sub:ht '"role":"tool"' body.i.next)) !>(&))
::  The review cannot act: a writing action of a tool it reads through is
::  refused before it is dispatched, and so are a workspace change and a
::  memory write.
++  test-a-review-cannot-post-change-the-workspace-or-write-memory
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  posted=(list card)  bind:m
    (do-arvo wire.i.sent (calls 'tlon' '{"action":"send_dm","ship":"~bus","text":"Hello."}'))
  =/  second  (requests posted)
  ?>  ?=([* ~] second)
  ;<  made=(list card)  bind:m
    %+  do-arvo  wire.i.second
    (calls 'workspace' '{"action":"task-create","args":{"title":"A new task"}}')
  =/  third  (requests made)
  ?>  ?=([* ~] third)
  ;<  saved=(list card)  bind:m
    %+  do-arvo  wire.i.third
    (calls 'memory' '{"operation":"save","name":"venue","text":"A fact.","revision":"0"}')
  =/  fourth  (requests saved)
  ?>  ?=([* ~] fourth)
  ;<  after=current-state  bind:m  get-state
  =/  refusal  'rejected: a review only reads'
  =/  dispatched
    |=  cards=(list card)
    (lien cards |=(c=card ?=([%pass * %agent * %poke %harness-tool *] c)))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht refusal body.i.second)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht refusal body.i.third)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht refusal body.i.fourth)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(|((dispatched posted) (dispatched made))) !>(|))
  ;<  ~  bind:m  (ex-equal !>(tasks.workspace.after) !>(tasks:workspace:reviewing))
  ;<  ~  bind:m  (ex-equal !>(outbox.hands.after) !>(outbox:hands:reviewing))
  (ex-equal !>(records.knowledge.after) !>(records:knowledge:reviewing))
::  The owner's DM with a link in it.
++  linked
  ^-  (list message:pv)
  :_  dm
  ['~nec/~2026.03.09..15.02.00' ~nec ~2026.3.9..15.02.00 'The quotes are at https://example.com/quotes today.']
::  Reading the owner's link does not authorize sending an HTTP request to it.
++  test-a-review-cannot-fetch-a-given-link-or-search-the-web
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing (scry-with linked))
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  fetched=(list card)  bind:m
    (do-arvo wire.i.sent (calls 'http_fetch' '{"url":"https://example.com/quotes"}'))
  =/  next  (requests fetched)
  ?>  ?=([* ~] next)
  ;<  searched=(list card)  bind:m
    (do-arvo wire.i.next (calls 'web_search' '{"query":"venue quotes"}'))
  =/  last  (requests searched)
  ?>  ?=([* ~] last)
  =/  refusal  'rejected: a review only reads'
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht refusal (tool-result body.i.next))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht refusal (tool-result body.i.last))) !>(&))
  %+  ex-equal  !>(|)
  !>((lien (weld fetched searched) |=(c=card ?=([%pass [?(%tool %tool-2) *] %arvo %i %request *] c))))
::  A Tlon read goes to the Tlon hand, and the workspace read uses the owner's view.
++  test-a-review-reads-tlon-and-the-workspace
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  first  (requests caz)
  ?>  ?=([* ~] first)
  ;<  listed=(list card)  bind:m
    (do-arvo wire.i.first (calls 'tlon' '{"action":"list_groups"}'))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>  %+  lien  listed
        |=(c=card ?=([%pass * %agent [@ %harness-tlon] %poke %harness-tool *] c))
  ;<  fresh=(list card)  bind:m  (start reviewing scry)
  =/  begun  (requests fresh)
  ?>  ?=([* ~] begun)
  ;<  asked=(list card)  bind:m
    (do-arvo wire.i.begun (calls 'workspace' '{"action":"tasks","args":{}}'))
  =/  pokes
    %+  murn  asked
    |=  c=card
    ?.  ?=([%pass * %agent [@ %harness] %poke %harness-tool *] c)  ~
    `q.cage.task.q.c
  ?>  ?=([* ~] pokes)
  ;<  answered=(list card)  bind:m  (do-poke %harness-tool i.pokes)
  =/  next  (requests answered)
  ?>  ?=([* ~] next)
  =/  result  (tool-result body.i.next)
  ;<  ~  bind:m  (ex-equal !>((end [3 8] result)) !>('{"items"'))
  (ex-equal !>((find-sub:ht 'error' result)) !>(|))
::  At 04:30 in the owner's time no review runs.
++  test-no-review-runs-outside-nine-to-nine-in-the-owners-time
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  asleep  reviewing
  =.  owner-timezone.asleep  `'Asia/Tokyo'
  ;<  caz=(list card)  bind:m  (start asleep scry)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  =/  skipped  (record 'harness.proactive.skipped' caz)
  ;<  ~  bind:m  (ex-equal !>((~(got by skipped) 'reason')) !>(s+'quiet-hours'))
  ;<  ~  bind:m  (ex-equal !>((~(has by skipped) 'trace_id')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((records 'harness.proactive.reviewed' caz)) !>(~))
  (ex-equal !>(skips.counts.proactivity.after) !>((my ~[[%quiet-hours 1]])))
::  A review still running at the next check is recorded as failed and its
::  turn is cancelled; the review that follows numbers its request after
::  the cancelled one, so a late response to that one matches nothing.
++  test-a-review-still-running-at-the-next-check-is-failed-and-replaced
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  tools=(list card)  bind:m
    (do-arvo wire.i.sent (calls 'calculate' '{"operation":"sum","values":[2,2]}'))
  =/  waiting  (snag 0 (requests tools))
  ;<  asked=current-state  bind:m  get-state
  =/  wake  (need schedule-wake.asked)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now wake)))
  ;<  later=(list card)  bind:m  (do-arvo /schedules/(scot %da wake) [%behn %wake ~])
  ;<  after=current-state  bind:m  get-state
  ;<  late=(list card)  bind:m  (do-arvo wire.waiting (answer selection))
  ;<  end=current-state  bind:m  get-state
  =/  decided  decisions.proactivity.after
  ?>  ?=([* ~] decided)
  =/  again  (requests later)
  ?>  ?=([* ~] again)
  =/  data  (reviewed later)
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'outcome')) !>(s+'failed'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'reason')) !>(s+'timeout'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'prompt_tokens')) !>(n+'13'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'completion_tokens')) !>(n+'4'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'tool_calls')) !>(n+'1'))
  ;<  ~  bind:m  (ex-equal !>((records 'harness.proactive.reviewed' late)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(outcome.i.decided) !>(%failed))
  ;<  ~  bind:m  (ex-equal !>(reason.i.decided) !>('The review timed out.'))
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien later |=(c=card ?=([%pass [%llm *] %arvo %i %cancel-request *] c))))
  ;<  ~  bind:m  (ex-equal !>(wire.i.again) !>(`wire`[%llm ~.~proactive ~.2 %turn ~]))
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.end) !>(decided))
  ;<  ~  bind:m  (ex-equal !>(outbox.hands.end) !>(outbox:hands:reviewing))
  ;<  finished=(list card)  bind:m  (do-arvo wire.i.again (answer quiet))
  =/  trace
    |=  [name=@t cards=(list card)]
    (~(got by (record name cards)) 'trace_id')
  =/  expired  (~(got by data) 'trace_id')
  =/  replacement  (trace 'harness.run.stage.admitted' later)
  ;<  ~  bind:m  (ex-equal !>(=(expired replacement)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((trace 'harness.model.attempt' tools)) !>(expired))
  =/  cancelled  (record 'harness.model.attempt' later)
  ;<  ~  bind:m  (ex-equal !>((~(got by cancelled) 'outcome')) !>(s+'cancelled'))
  ;<  ~  bind:m  (ex-equal !>((~(got by cancelled) 'trace_id')) !>(expired))
  ;<  ~  bind:m  (ex-equal !>((trace 'harness.run.settled' later)) !>(expired))
  ;<  ~  bind:m  (ex-equal !>((trace 'harness.run.stage.waiting_on_model' later)) !>(replacement))
  ;<  ~  bind:m  (ex-equal !>((trace 'harness.model.attempt' finished)) !>(replacement))
  ;<  ~  bind:m  (ex-equal !>((trace 'harness.run.settled' finished)) !>(replacement))
  (ex-equal !>((trace 'harness.proactive.reviewed' finished)) !>(replacement))
::  The owner turns proactivity off while the model is working: the answer
::  decides nothing and posts nothing, and the conversation is gone.
++  test-turning-proactivity-off-mid-review-discards-its-answer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  *  bind:m  (hear 'owner' '~nec' 'off' '/proactive off')
  ;<  completed=(list card)  bind:m  (do-arvo wire.i.sent (answer selection))
  =/  data  (reviewed completed)
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'outcome')) !>(s+'discarded'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'reason')) !>(s+'withdrawn'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'prompt_tokens')) !>(n+'23'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'completion_tokens')) !>(n+'7'))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.after) !>(~))
  ;<  ~  bind:m
    %+  ex-equal  !>(|)
    !>  %+  lien  ~(val by outbox.hands.after)
        |=(=publication:hh =('The venue comparison is ready.' body.publication))
  (ex-equal !>((~(has by sessions.after) '~proactive')) !>(|))
::  Removing the wording is how proactivity is stopped without a release, so
::  a review already running sends nothing either.
++  test-removing-the-wording-mid-review-discards-its-answer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%proactive-wording '']))
  ;<  *  bind:m  (do-arvo wire.i.sent (answer selection))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.after) !>(~))
  ;<  ~  bind:m
    %+  ex-equal  !>(|)
    !>  %+  lien  ~(val by outbox.hands.after)
        |=(=publication:hh =('The venue comparison is ready.' body.publication))
  (ex-equal !>((~(has by sessions.after) '~proactive')) !>(|))
::  A review answers for the wording it ran on: one replaced meanwhile, as
::  an operator does to correct it, leaves the answer undelivered.
++  test-replacing-the-wording-mid-review-discards-its-answer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  *  bind:m
    (do-poke %harness-action !>(`action:h`[%proactive-wording 'Review more carefully.']))
  ;<  *  bind:m  (do-arvo wire.i.sent (answer selection))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.after) !>(~))
  %+  ex-equal  !>(|)
  !>  %+  lien  ~(val by outbox.hands.after)
      |=(=publication:hh =('The venue comparison is ready.' body.publication))
::  The bot changes hands while a review runs: its answer was for the owner
::  before, and nothing is sent.
++  test-an-owner-change-mid-review-discards-its-answer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?.  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] path)  (scry path)
    `!>(`peer-trust:t`[[& `~bus ~ %mentions ~ ~ ~ ~ & ~ ~] |])
  ;<  *  bind:m  (do-arvo wire.i.sent (answer selection))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.after) !>(~))
  %+  ex-equal  !>(|)
  !>  %+  lien  ~(val by outbox.hands.after)
      |=(=publication:hh =('The venue comparison is ready.' body.publication))
++  owner-history-fixture
  ^-  current-state
  =/  saved  reviewing
  %=  saved
    preferences.proactivity  'Never raise venue quotes.'
    holds.proactivity  ~[['dm:~nec/1' 'Venue question' 'Ask Friday.' ~2026.3.13]]
    decisions.proactivity  ~[[t0 %quiet 0v1 ~ 'Nothing new.' 0]]
  ==
++  test-an-owner-hand-outage-preserves-the-next-reviews-preferences
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owner-history-fixture
  =/  offline
    |=  =path
    ?:  ?=([%gu @ %harness-tlon @ %$ ~] path)  `!>(|)
    (scry path)
  ;<  skipped=(list card)  bind:m  (start saved offline)
  ;<  during=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests skipped)) !>(~))
  ;<  ~  bind:m  (ex-equal !>(outbox.hands.during) !>(outbox.hands.saved))
  ;<  ~  bind:m
    %+  ex-equal  !>([owner preferences holds decisions]:proactivity.during)
    !>([owner preferences holds decisions]:proactivity.saved)
  ;<  ~  bind:m
    (ex-equal !>(skips.counts.proactivity.during) !>((my ~[[%owner-unavailable 1]])))
  =/  next  (need schedule-wake.during)
  ;<  ~  bind:m  (ex-equal !>(next) !>((add t0 ~h1)))
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now next)))
  ;<  resumed=(list card)  bind:m  (do-arvo /schedules/(scot %da next) [%behn %wake ~])
  =/  sent  (requests resumed)
  ?>  ?=([* ~] sent)
  (ex-equal !>((find-sub:ht preferences.proactivity.saved body.i.sent)) !>(&))
++  test-a-confirmed-new-owner-reviews-without-the-old-owners-state
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owner-history-fixture
  =/  changed
    |=  =path
    ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] path)
      `!>(`peer-trust:t`[[& `~bus ~ %mentions ~ ~ ~ ~ & ~ ~] |])
    ?:  ?=([%gx @ %harness-tlon @ %proactive-dm %noun ~] path)
      `!>(`(unit [sid=@t dm=(list message:pv)])``['guest' ~])
    (scry path)
  ;<  caz=(list card)  bind:m  (start saved changed)
  ;<  after=current-state  bind:m  get-state
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  ~  bind:m
    (ex-equal !>([owner preferences holds decisions]:proactivity.after) !>([`~bus '' ~ ~]))
  (ex-equal !>((find-sub:ht preferences.proactivity.saved body.i.sent)) !>(|))
++  test-a-hand-confirming-the-owner-was-removed-clears-review-state
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  removed
    |=  =path
    ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] path)
      `!>(`peer-trust:t`[[& ~ ~ %mentions ~ ~ ~ ~ & ~ ~] |])
    ?:  ?=([%gx @ %harness-tlon @ %proactive-dm %noun ~] path)
      `!>(`(unit [sid=@t dm=(list message:pv)])`~)
    (scry path)
  ;<  caz=(list card)  bind:m  (start owner-history-fixture removed)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  (ex-equal !>([owner preferences holds decisions]:proactivity.after) !>([~ '' ~ ~]))
::  A reload happens while the desk's agents load one by one, so a check that
::  is due then waits a tick for the Tlon hand instead of reading it.
++  test-a-check-due-at-reload-waits-for-the-wake
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  loaded=(list card)  bind:m  (reload reviewing scry)
  ;<  held=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((lent (requests loaded))) !>(0))
  ;<  ~  bind:m  (ex-equal !>(checks.counts.proactivity.held) !>(0))
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.held) !>(`(unit @da)``+(t0)))
  ;<  woken=(list card)  bind:m  wake
  (ex-equal !>((lent (requests woken))) !>(1))
::  Removing the wording disarms the hourly wake, which nothing else would
::  until it fired.
++  test-removing-the-wording-disarms-the-wake
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (start reviewing scry)
  ;<  armed=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.armed) !>(`(unit @da)``(add t0 ~h1)))
  ;<  caz=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%proactive-wording '']))
  ;<  idle=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.idle) !>(`(unit @da)`~))
  %+  ex-equal  !>(&)
  !>((lien caz |=(c=card ?=([%pass [%schedules @ ~] %arvo %b %rest *] c))))
::  A review that selects nothing posts nothing.
++  test-a-quiet-review-posts-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  *  bind:m  (do-arvo wire.i.sent (answer quiet))
  ;<  after=current-state  bind:m  get-state
  =/  decided  decisions.proactivity.after
  ?>  ?=([* ~] decided)
  ;<  ~  bind:m  (ex-equal !>(outcome.i.decided) !>(%quiet))
  (ex-equal !>(outbox.hands.after) !>(outbox:hands:reviewing))
::  The owner's DM binding is disabled while the model is working: the
::  message is not posted, the review is recorded as failed and the next
::  check does not review, since there is nowhere to send.
++  test-a-message-the-dm-cannot-take-is-a-failed-review
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  *  bind:m  (do-poke %harness-hand !>(`request:hh`['unbind' [%enable 'owner' |]]))
  ;<  *  bind:m  (do-arvo wire.i.sent (answer selection))
  ;<  answered=current-state  bind:m  get-state
  =/  decided  decisions.proactivity.answered
  ?>  ?=([* ~] decided)
  =/  wake  (need schedule-wake.answered)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now wake)))
  ;<  later=(list card)  bind:m  (do-arvo /schedules/(scot %da wake) [%behn %wake ~])
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(outcome.i.decided) !>(%failed))
  ;<  ~  bind:m  (ex-equal !>(reviewed.proactivity.answered) !>(~))
  ;<  ~  bind:m  (ex-equal !>(outbox.hands.answered) !>(outbox:hands:reviewing))
  ;<  ~  bind:m  (ex-equal !>((requests later)) !>(~))
  (ex-equal !>(skips.counts.proactivity.after) !>((my ~[[%no-dm 1]])))
::  An hour later nothing has changed, so no model call is made.
++  test-an-unchanged-packet-makes-no-model-call
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  *  bind:m  (do-arvo wire.i.sent (answer selection))
  ;<  answered=current-state  bind:m  get-state
  =/  wake  (need schedule-wake.answered)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now wake)))
  ;<  later=(list card)  bind:m  (do-arvo /schedules/(scot %da wake) [%behn %wake ~])
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(wake) !>((add t0 ~h1)))
  ;<  ~  bind:m  (ex-equal !>((requests later)) !>(~))
  (ex-equal !>(skips.counts.proactivity.after) !>((my ~[[%unchanged 1]])))
++  test-the-built-in-reviewer-runs-without-an-install-or-owner-command
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =.  owner-timezone.saved  `'America/Chicago'
  ;<  caz=(list card)  bind:m  (start saved scry)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((lent (requests caz))) !>(1))
  =/  req  (snag 0 (requests caz))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'Should the owner hear from you now?' body.req)) !>(&))
  =/  review  (need pending.proactivity.after)
  (ex-equal !>(wording.review) !>((sham default-wording:pa)))
++  test-restoring-the-desk-reviewer-keeps-the-hourly-limit
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  req  (snag 0 (requests caz))
  ;<  *  bind:m  (do-arvo wire.req (answer quiet))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%proactive-wording '']))
  ;<  cleared=current-state  bind:m  get-state
  ;<  ~  bind:m  (load cleared)
  ;<  idle=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(schedule-wake.idle) !>(~))
  ;<  *  bind:m
    (do-poke %harness-action !>(`action:h`[%proactive-wording default-wording:pa]))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(wording.proactivity.after) !>(~))
  ;<  ~  bind:m  (ex-equal !>(checks.counts.proactivity.after) !>(1))
  (ex-equal !>(schedule-wake.after) !>(`(unit @da)``(add t0 ~h1)))
++  test-installing-the-wording-starts-the-reviews-without-a-command
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =.  owner-timezone.saved  `'America/Chicago'
  =.  wording.proactivity.saved  `''
  =.  due.proactivity.saved  (add t0 ~h1)
  ;<  ~  bind:m  (load saved)
  ;<  quiet=current-state  bind:m  get-state
  ;<  caz=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%proactive-wording 'Review the packet.']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(checks.counts.proactivity.quiet) !>(0))
  ;<  ~  bind:m  (ex-equal !>((lent (requests caz))) !>(1))
  (ex-equal !>(owner.proactivity.after) !>(`(unit @p)``~nec))
::  The owner writes while the model is working: the reply is dropped and
::  the next check reviews the new evidence.
++  test-a-message-during-the-call-drops-the-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  =/  newer  (snoc dm ['~nec/~2026.03.11..19.00.00' ~nec ~2026.3.11..19.00.00 'Never mind.'])
  ;<  ~  bind:m  (set-scry-gate (scry-with newer))
  ;<  completed=(list card)  bind:m  (do-arvo wire.i.sent (answer selection))
  =/  data  (reviewed completed)
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'outcome')) !>(s+'discarded'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'reason')) !>(s+'changed'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'prompt_tokens')) !>(n+'23'))
  ;<  ~  bind:m  (ex-equal !>((~(got by data) 'completion_tokens')) !>(n+'7'))
  ;<  ~  bind:m  (ex-equal !>((~(has by data) 'delivery_trace_id')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((records 'harness.proactive.skipped' completed)) !>(~))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.after) !>(~))
  ;<  ~  bind:m  (ex-equal !>(reviewed.proactivity.after) !>(~))
  ;<  ~  bind:m  (ex-equal !>(skips.counts.proactivity.after) !>(~))
  (ex-equal !>(decisions.counts.proactivity.after) !>((my ~[[%discarded 1]])))
::  A reply of another shape selects nothing; /proactive shows why.
++  test-a-malformed-reply-is-recorded-as-invalid
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  *  bind:m  (do-arvo wire.i.sent (answer 'Send them the comparison now.'))
  ;<  after=current-state  bind:m  get-state
  =/  decided  decisions.proactivity.after
  ?>  ?=([* ~] decided)
  ;<  ~  bind:m  (ex-equal !>(outcome.i.decided) !>(%invalid))
  ;<  ~  bind:m  (ex-equal !>(select.i.decided) !>(~))
  %+  ex-equal
    !>((find-sub:ht 'not a JSON object' (report:pa proactivity.after t0 owner-timezone.after)))
  !>(&)
::  A malformed reply is not a review: the next check asks again.
++  test-a-malformed-reply-is-reviewed-again-at-the-next-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  *  bind:m  (do-arvo wire.i.sent (answer 'Send them the comparison now.'))
  ;<  answered=current-state  bind:m  get-state
  =/  wake  (need schedule-wake.answered)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now wake)))
  ;<  later=(list card)  bind:m  (do-arvo /schedules/(scot %da wake) [%behn %wake ~])
  ;<  ~  bind:m  (ex-equal !>(reviewed.proactivity.answered) !>(~))
  (ex-equal !>((lent (requests later))) !>(1))
::  No review runs while memory is off for the DM or the owner has no time
::  zone, and without wording nothing is checked at all.
++  test-no-review-runs-with-memory-off-or-without-a-time-zone-or-wording
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  forgetful  reviewing
  =.  disabled.knowledge.forgetful  (sy ~['owner'])
  =/  zoneless  reviewing
  =.  owner-timezone.zoneless  ~
  =/  unworded  reviewing
  =.  wording.proactivity.unworded  `''
  ;<  off=(list card)  bind:m  (start forgetful scry)
  ;<  off-state=current-state  bind:m  get-state
  ;<  lost=(list card)  bind:m  (start zoneless scry)
  ;<  lost-state=current-state  bind:m  get-state
  ;<  bare=(list card)  bind:m  (start unworded scry)
  ;<  bare-state=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests off)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((requests lost)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((requests bare)) !>(~))
  ;<  ~  bind:m
    (ex-equal !>(skips.counts.proactivity.off-state) !>((my ~[[%memory-off 1]])))
  ;<  ~  bind:m
    (ex-equal !>(skips.counts.proactivity.lost-state) !>((my ~[[%no-timezone 1]])))
  ;<  ~  bind:m  (ex-equal !>(checks.counts.proactivity.bare-state) !>(0))
  (ex-equal !>(schedule-wake.bare-state) !>(~))
--
