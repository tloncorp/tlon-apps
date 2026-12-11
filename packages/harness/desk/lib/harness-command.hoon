::  Human conversation commands: pure parsing, policy changes and replies.
::  Only ingress calls this module. Tool output and model-generated text are
::  never interpreted as commands. No credentials, I/O or execution authority.
/-  h=harness
/+  hl=harness, hp=harness-provider, failure=harness-failure, context=harness-context,
    memory=harness-memory, policy=harness-defaults, routing=harness-model-routing,
    auth=harness-auth
|%
+$  command  [name=@t arg=@t]
++  whitespace
  |=(c=@tD |(=(32 c) =(9 c) =(10 c) =(13 c)))
++  trim
  |=  text=tape
  ^-  tape
  =/  left
    |-  ^-  tape
        ?~  text  ~
        ?.((whitespace i.text) text $(text t.text))
  %-  flop
  =/  right  (flop left)
  |-  ^-  tape
      ?~  right  ~
      ?.  (whitespace i.right)  right
      $(right t.right)
++  parse
  |=  text=@t
  ^-  (unit command)
  =/  chars  (trim (trip text))
  ?~  chars  ~
  ?.  =('/' i.chars)  ~
  =/  tail  t.chars
  =|  reversed-name=tape
  |-  ^-  (unit command)
      ?:  |(?=(~ tail) (whitespace i.tail))
        ?~  reversed-name  ~
        `[(rap 3 (flop reversed-name)) (rap 3 (trim tail))]
      ::  Paths, URLs and // escapes are ordinary text, not unknown commands.
      ?.  |(&(=('-' i.tail) !=(~ reversed-name)) &((gte i.tail 'a') (lte i.tail 'z')))  ~
      $(tail t.tail, reversed-name [i.tail reversed-name])
++  stopping
  |=  text=@t
  =(`[name='stop' arg=''] (parse text))
::  Commands that change the conversation rather than read it: its model,
::  privacy routing, history, memory or work.
++  changing
  |=  parsed=command
  ^-  ?
  ?+  name.parsed  |
    ?(%compact %new %remember %forget %work)  &
    %model  !=('' arg.parsed)
    ?(%memory %zdr)  |(=('on' arg.parsed) =('off' arg.parsed))
  ==
++  refused
  ^-  @t
  'Only the owner can change this conversation\'s settings.'
++  refused-memory
  ^-  @t
  'Only the owner can change shared memory.'
::  /model default all previews putting every conversation that may follow
::  the default model back on it, and /model default all confirm does it.
::  The head handles both apart from the commands above. Gives whether the
::  command only previews, or ~ for any other command.
++  resetting
  |=  parsed=command
  ^-  (unit ?)
  ?.  =('model' name.parsed)  ~
  ?:  =('default all' arg.parsed)  `&
  ?:  =('default all confirm' arg.parsed)  `|
  ~
++  refused-reset
  ^-  @t
  'Only the owner can put every conversation on the default model, from their DM with the bot.'
++  preview-reset
  |=  [count=@ud zdr=@ud defaults=config:h]
  ^-  @t
  %+  rap  3
  :~  (scot %ud count)
      ?:(=(1 count) ' conversation' ' conversations')
      ' would go back to the default model: '
      (model-label defaults)
      '.'
      (zdr-kept zdr 'would keep')
      ' Send /model default all confirm to apply.'
  ==
++  reset
  |=  [count=@ud zdr=@ud defaults=config:h]
  ^-  @t
  %+  rap  3
  :~  'Using the default model, including later changes, in '
      (scot %ud count)
      ?:(=(1 count) ' more conversation: ' ' more conversations: ')
      (model-label defaults)
      '.'
      (zdr-kept zdr 'kept')
  ==
++  zdr-kept
  |=  [zdr=@ud kept=@t]
  ^-  @t
  ?:  =(0 zdr)  ''
  %+  rap  3
  :~  ' '  (scot %ud zdr)  ' requiring zero data retention '  kept
      ?:(=(1 zdr) ' its model' ' their model')
      ', since the default model is not on OpenRouter.'
  ==
++  help
  ^-  @t
  %+  rap  3
  :~  '/help — list commands\0a'
      '/status — model, tool grants and token usage\0a'
      '/model — show this conversation\'s model\0a'
      '/model <id> — set this conversation\'s model within the current provider\0a'
      '/model <provider>/<id> — set this conversation\'s provider and model\0a'
      '/model openrouter/<vendor>/<id> — set an OpenRouter model\0a'
      '/model default — follow the default provider and model, including later changes\0a'
      '/model default all — preview putting every conversation back on the default model; add confirm to apply (owner only)\0a'
      '/zdr [on|off] — show or set whether this conversation requires zero data retention routing (OpenRouter only)\0a'
      '/context — inspect context budgets and checkpoint usage\0a'
      '/compact — summarize older exchanges, keeping the recent turn\0a'
      '/new — start a new session: earlier messages stay in history but are no longer sent to the model\0a'
      '/memory [query|on|off] — inspect or control shared memory\0a'
      '/remember <name> <text> — save or replace a shared memory\0a'
      '/forget <name> — forget a memory (source history is retained)\0a'
      '/work — manage projects, tasks and artifact review in this conversation\0a'
      '/proactive [on|off] — in your DM with the bot: turn its unprompted messages off and on, or read what it decided\0a'
      '/stop — cancel current and queued work\0a\0a'
      'Only /compact calls a model (to summarize history). '
      'Only /stop interrupts active work. '
      'Model changes preserve instructions and tool permissions.'
  ==
++  context-report
  |=  [view=view:h skills=(map @t skill:h) log=(list event:h)]
  ^-  @t
  %+  rap  3
  :~  'Context estimate: '
      (scot %ud (est-tokens:hp view skills log ~ %none))
      ?:  ?=(^ (reported-usage:hp log config.view))
        ' tokens (reported usage plus unmeasured context reserve)'
      ' tokens (encoded bytes / 4; no matching usage report)'
      '\0aConfigured model window: '  (scot %ud max-context.config.view)  ' (catalog or fallback)'
      '\0aInput budget: '  (scot %ud (input-budget:context max-context.config.view))
      '\0aRetained-tail target: '
      (scot %ud (tail-budget:context max-context.config.view))
      ' (complete exchanges; approximate)'
      '\0aOutput reserve: '  (scot %ud (output-budget:context max-context.config.view))
      '\0aEstimation margin: '  (scot %ud (div max-context.config.view 10))
      '\0aActive items: '  (scot %ud (lent items.view))
      '\0aCheckpoint: '  ?~(summary.view 'none' 'present; source transcript retained')
      '\0aSelected memories: '  (scot %ud (lent ~(tap by memory.view)))  '/6, '
      %+  scot
        %ud
      %-  bytes:memory
      memory.view
      ' bytes'
      '\0aCompaction tokens: '  (scot %ud prompt.compact-usage.view)  ' input, '
      (scot %ud completion.compact-usage.view)  ' output'
  ==
::  .tools are those a turn here would get, which an owner's administrative
::  turn takes from its own catalog rather than the saved grants in .view.
++  status-report
  |=  [view=view:h defaults=config:h tools=(list tool-grant:h) owner=? source=?]
  ^-  @t
  %+  rap  3
  :~  'Model: '  (model-label config.view)
      '\0a'  (zdr-line own.view defaults source)
      '\0aTool grants: '  (scot %ud (lent tools))
      ?:(owner ' (owner turn: saved grants do not limit it)' '')
      '\0aRecorded tokens: '  (scot %ud prompt.total.view)  ' input, '
      (scot %ud completion.total.view)  ' output'
      ?~(err.view '' (cat 3 '\0aLast failure: ' (public-message:failure u.err.view)))
  ==
::  Command effects are nouns, not agent actions. The head records these and
::  the acknowledgement in one admission; all hands get the same semantics.
::  .source says whether the conversation's source requires zero data
::  retention, which the conversation's own settings do not hold.
++  evaluate
  |=  $:  parsed=command  view=view:h  defaults=config:h  skills=(map @t skill:h)
          log=(list event:h)  tools=(list tool-grant:h)  owner=?  source=?
          has-credential=$-(@t ?)
      ==
  ^-  [events=(list event:h) body=@t]
  |^
    ?:  =('context' name.parsed)
      [~ ?:(=('' arg.parsed) (context-report view(tools.config tools) skills log) 'Usage: /context')]
    ?:  =('status' name.parsed)
      [~ ?:(=('' arg.parsed) (status-report view defaults tools owner source) 'Usage: /status')]
    ?:  =('compact' name.parsed)  [~ 'Usage: /compact']
    ?:  =('new' name.parsed)  ?.(=('' arg.parsed) [~ 'Usage: /new'] new-session)
    =/  result  (run parsed view defaults source has-credential)
    [?~(config.result ~ ~[[%config-replaced u.config.result]]) body.result]
  --
::  /new: the reset and its reply. The head records the reset ahead of the
::  command's own input, so the new context begins with this exchange.
++  new-session
  ^-  [events=(list event:h) body=@t]
  [~[[%context-reset ~]] 'New session started.']
++  model-label
  |=  config=config:h
  =/  name  ?:(=(basic-url:hp url.config) 'Tlon Default' (provider-for-url:hp url.config))
  (rap 3 name ' / ' model.config ~)
::  Whether the conversation's next request requires zero data retention, and
::  whose setting asks for it.
++  zdr-line
  |=  [own=session-config:h defaults=config:h source=?]
  ^-  @t
  %^  cat  3  'Zero data retention: '
  ?:  &(zdr.own zdr.defaults)  'on'
  ?:  zdr.own  'on (this conversation)'
  ?:  zdr.defaults  'on (default)'
  ?:(source 'on (its source)' 'off')
++  zdr-refusal  'Zero data retention routing requires OpenRouter.'
::  Whether /model default is refused in a conversation with own settings
::  .own: its requests require zero data retention, by its own setting, the
::  defaults' or its .source, and the default model is not on OpenRouter.
::  /model default all keeps such a conversation's model by the same test.
++  refuses-default
  |=  [own=session-config:h defaults=config:h source=?]
  ^-  ?
  ?&  |(zdr.own zdr.defaults source)
      !=('openrouter' (provider-for-url:hp url.defaults))
  ==
++  run
  |=  [parsed=command view=view:h defaults=config:h source=? has-credential=$-(@t ?)]
  ^-  [config=(unit session-config:h) body=@t]
  ?+  name.parsed  [~ 'Unknown command. Send /help for the available commands.']
    %help  [~ ?:(=('' arg.parsed) help 'Usage: /help')]
      %stop
    :*  ~
        ?:  =('' arg.parsed)
          'Stopped. External actions already started may still have taken effect.'
        'Usage: /stop'
    ==
  ::
      %model
    ?:  =('' arg.parsed)
      :-  ~
      %+  rap  3
      :~  'Model: '  (model-label config.view)
          ?~(model.own.view ' (the default)' ' (set for this conversation)')
          '\0a'  (zdr-line own.view defaults source)
      ==
    ?:  =('default' arg.parsed)
      ?:  (refuses-default own.view defaults source)  [~ zdr-refusal]
      :-  `own.view(model ~)
      (cat 3 'Using the default model, including later changes: ' (model-label defaults))
    ::  A change edits the conversation's own choice, starting from the model
    ::  settings it would use next, never a turn's. The result is its own.
    =/  =config:h  (fill:hl own.view defaults)
    =?  zdr.config  source  &
    =/  chars  (trip arg.parsed)
    =/  slash  (find "/" chars)
    =/  provider  ?~(slash '' (crip (scag u.slash chars)))
    =/  qualified  !=('' (endpoint:routing provider))
    =/  model
      ?~  slash  arg.parsed
      ?:(qualified (crip (slag +(u.slash) chars)) arg.parsed)
    ?:  |(=('' model) (gth (met 3 model) 256) (lien chars whitespace))
      [~ 'Usage: /model <model-id>, /model <provider>/<model-id> or /model default']
    ?:  =('basic' provider)
      [~ 'Tlon Default uses the model selected by hosting.']
    =/  was-basic  =(basic-url:hp url.config)
    ?:  &(was-basic |(!qualified =('openrouter' provider)))
      =/  choice  (personal-model:routing (model-of:hl config) model (has-credential 'openrouter'))
      ?:  ?=(%| -.choice)  [~ p.choice]
      =/  own  own.view(model `p.choice)
      [`own (cat 3 'Model set to: ' (model-label (fill:hl own defaults)))]
    =/  switch  |(was-basic &(qualified !=(provider (provider-for-url:hp url.config))))
    =/  on-openrouter  =('openrouter' (provider-for-url:hp url.config))
    =/  hint
      %^  cat  3
        'If this is an OpenRouter model ID copied from settings, send /model openrouter/'
      arg.parsed
    ::  Requests also require it when the defaults do, so the provider the
    ::  choice leaves is checked whether or not it changes.
    =/  resulting  ?:(qualified provider (provider-for-url:hp url.config))
    ?:  &(zdr.config !=('openrouter' resulting))
      [~ ?.(on-openrouter zdr-refusal (rap 3 zdr-refusal ' ' hint ~))]
    =?  config  switch
      =/  device  (cat 3 provider '-device')
      =/  subscription
        ?&  (has-credential device)
            |(!=(provider (credential-for-config:auth defaults)) !(has-credential provider))
        ==
      =/  route  (provider-route:routing provider subscription)
      =?  fallbacks.config  was-basic  ~
      config(url url.route, headers headers.route, key '')
    ?:  &(switch !(has-credential (credential-for-config:auth config)))
      =/  refusal  (cat 3 'Connect this provider before selecting its model: ' provider)
      [~ ?.(on-openrouter refusal (rap 3 refusal '. ' hint ~))]
    =.  config
      %=  config
        model  model
        max-context  ?:(&(!switch =(model model.config)) max-context.config fallback-context:policy)
      ==
    [`own.view(model `(model-of:hl config)) (cat 3 'Model set to: ' (model-label config))]
  ::
      %zdr
    ?:  =('' arg.parsed)  [~ (zdr-line own.view defaults source)]
    ?:  =('on' arg.parsed)
      ::  Checked against the model settings the conversation would use next.
      ?.  =('openrouter' (provider-for-url:hp url:(fill:hl own.view defaults)))
        [~ zdr-refusal]
      [`own.view(zdr &) 'Zero data retention is now on for this conversation.']
    ?.  =('off' arg.parsed)  [~ 'Usage: /zdr, /zdr on or /zdr off']
    :-  `own.view(zdr |)
    %+  rap  3
    :~  'Zero data retention is now off for this conversation.'
        ?:  zdr.defaults  ' Requests here still require it, because the default does.'
        ?.(source '' ' Requests here still require it, because its source does.')
    ==
  ==
++  advertised
  ^-  json
  %-  pairs:enjs:format
  :~  ['sessionUpdate' %s 'available_commands_update']
      :-  'availableCommands'
      :-  %a
      %+  turn
        ^-  (list [name=@t description=@t hint=@t])
        :~  ['help' 'List conversation commands' '']
            ['status' 'Show model, tool grants and token usage' '']
            :*  'model'  'Show or change model and provider'
                'model-id | provider/model-id | openrouter/vendor/model-id | default | default all | default all confirm'
            ==
            ['context' 'Inspect context budgets and checkpoint usage' '']
            ['compact' 'Summarize older exchanges using the current provider' '']
            ['new' 'Start a fresh session; settings and history are kept' '']
            ['memory' 'Inspect or control shared memory' '[query|on|off]']
            ['remember' 'Save or replace a shared memory' 'name text']
            ['forget' 'Forget a memory without erasing source history' 'name']
            :*  'work'  'Read work or prepare a human-confirmed change'
                'action JSON | confirm id | reject id | result id'
            ==
            ['stop' 'Cancel current and queued work' '']
        ==
      |=  [name=@t description=@t hint=@t]
      %-  pairs:enjs:format
      %+  weld  ~[['name' %s name] ['description' %s description]]
      ?:  =('' hint)  ~
      ~[['input' (pairs:enjs:format ~[['hint' %s hint]])]]
  ==
--
