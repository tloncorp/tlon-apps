::  The owner proactivity preview through the full head, driven by
::  test-agent. ~nec owns the bot; 'owner' is their DM, 'room' a channel and
::  'guest' another ship's DM. No card is delivered.
/-  h=harness, hh=harness-hand, t=harness-tlon, adapter=harness-adapter,
    pv=harness-proactivity, work=harness-workspace, *harness-store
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
++  scry
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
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
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate scry)
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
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
::  The owner turns preview on in their DM, then off; off leaves nothing
::  of the earlier review readable.
++  test-the-owner-turns-preview-on-and-off-in-their-dm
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
  =.  holds.proactivity.reviewed  ~[['dm:~nec/1' 'Ask Friday.' ~2026.3.13]]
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
--
