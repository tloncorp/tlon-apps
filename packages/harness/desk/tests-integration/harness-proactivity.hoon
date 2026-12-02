::  Owner proactivity through the full head, driven by test-agent. ~nec
::  owns the bot; 'owner' is their DM, 'room' a channel and 'guest' another
::  ship's DM. No card is delivered.
/-  l=logs, h=harness, hh=harness-hand, t=harness-tlon, adapter=harness-adapter,
    pv=harness-proactivity, work=harness-workspace, renew=harness-oauth, *harness-store
/+  *test-agent, policy=harness-defaults, hl=harness, ht=harness-tools, pa=harness-proactivity
/=  head  /app/harness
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
  =/  idle=(list event:h)  ~[[%config-replaced defaults.saved]]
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
  ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] parts)
    `!>(`peer-trust:t`[[& `~nec ~ %mentions ~ ~ ~ ~] |])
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
++  start
  |=  [saved=current-state gate=$-(path (unit vase))]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate gate)
  (do-load head `!>(saved))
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
  ;<  *  bind:m  (hear 'guest' '~bus' 'guest-on' '/proactive on')
  ;<  *  bind:m  (hear 'room' '~nec' 'room-on' '/proactive on')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(proactivity.saved) !>(proactivity.after))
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
  =.  wording.proactivity.saved  'Review the packet.'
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
  ;<  ~  bind:m  (ex-equal !>(wording.proactivity.after) !>('Review the packet.'))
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
      wording  'Review the packet and reply with the decision JSON.'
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
  =/  body  (en:json:html (pairs:enjs:format ~[['choices' %a ~[choice]]]))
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
::  The due check sends one tool-free request built from the packet; its
::  reply is kept as a decision, and the message it selects is handed to
::  the owner's DM binding as one pending reply.
++  test-a-selected-message-is-posted-to-the-owners-dm
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  caz=(list card)  bind:m  (start reviewing scry)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  asked=current-state  bind:m  get-state
  ;<  told=(list card)  bind:m  (do-arvo wire.i.sent (answer selection))
  ;<  after=current-state  bind:m  get-state
  =/  decided  decisions.proactivity.after
  ?>  ?=([* ~] decided)
  =/  logged=(list a-log:l)
    %+  murn  told
    |=  c=card
    ?:(?=([%pass [%telemetry ~] %agent * %poke %log-action-1 *] c) `!<(a-log:l +127.c) ~)
  ?>  ?=([* ~] logged)
  =/  entry  i.logged
  ?>  ?=(%log -.entry)
  ;<  ~  bind:m
    %+  ex-equal  !>((turn data.entry |=([key=@t *] key)))
    !>(`(list @t)`~['src' 'session' 'outcome' 'wording' 'prompt_tokens' 'completion_tokens' 'cited'])
  ;<  ~  bind:m
    %+  ex-equal  !>((find-sub:ht 'venue' (en:json:html (pairs:enjs:format data.entry))))
    !>(|)
  ;<  ~  bind:m  (ex-equal !>(wire.i.sent) !>(`wire`[%llm ~.~proactive ~.0 %memory ~]))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht 'Compare the two venue quotes' body.i.sent)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((find-sub:ht '"tools"' body.i.sent)) !>(|))
  ;<  ~  bind:m  (ex-equal !>(?=(^ pending.proactivity.asked)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(outcome.i.decided) !>(%selected))
  ;<  ~  bind:m  (ex-equal !>(wording.i.decided) !>((sham wording:proactivity:reviewing)))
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
::  Proactivity is on by default: a ship that never heard /proactive reviews
::  once the reviewer's wording is installed.
++  test-installing-the-wording-starts-the-reviews-without-a-command
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  owned
  =.  owner-timezone.saved  `'America/Chicago'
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
  ;<  *  bind:m  (do-arvo wire.i.sent (answer selection))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(decisions.proactivity.after) !>(~))
  ;<  ~  bind:m  (ex-equal !>(reviewed.proactivity.after) !>(~))
  (ex-equal !>(skips.counts.proactivity.after) !>((my ~[[%changed 1]])))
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
  =.  wording.proactivity.unworded  ''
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
