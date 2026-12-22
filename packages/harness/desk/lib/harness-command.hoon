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
::  Commands only the owner may use: those that change the conversation's
::  model, privacy routing, history, memory or work, and the provider and
::  model lists.
++  changing
  |=  parsed=command
  ^-  ?
  ?+  name.parsed  |
    ?(%compact %new %remember %forget %work %models)  &
    %context  |(=('long' arg.parsed) =('default' arg.parsed))
    %model  !=('' arg.parsed)
    ?(%memory %zdr)  |(=('on' arg.parsed) =('off' arg.parsed))
  ==
::  Whether every form of a listed command is the owner's alone, as the
::  owner's clients show it. A DM partner keeps /work under their own
::  Workspace permissions, and the bare /model and /memory only read.
++  owner-only
  |=  name=@t
  ^-  ?
  &((changing [name '']) !=('work' name))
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
  |=  [count=@ud refused=@ud defaults=config:h]
  ^-  @t
  %+  rap  3
  :~  (scot %ud count)
      ?:(=(1 count) ' conversation' ' conversations')
      ' would go back to the default model: '
      (model-label defaults)
      '.'
      (zdr-kept refused 'would keep')
      ' Send /model default all confirm to apply.'
  ==
++  reset
  |=  [count=@ud refused=@ud defaults=config:h]
  ^-  @t
  %+  rap  3
  :~  'Using the default model, including later changes, in '
      (scot %ud count)
      ?:(=(1 count) ' more conversation: ' ' more conversations: ')
      (model-label defaults)
      '.'
      (zdr-kept refused 'kept')
  ==
++  zdr-kept
  |=  [refused=@ud kept=@t]
  ^-  @t
  ?:  =(0 refused)  ''
  %+  rap  3
  :~  ' '  (scot %ud refused)  ' requiring zero data retention '  kept
      ?:(=(1 refused) ' its model' ' their model')
      ', since the default model is not on OpenRouter.'
      ' If only the conversation requires it, send /zdr off there, then repeat the reset.'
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
      '/models — list connected providers (also /model list)\0a'
      '/models <provider> [page|all] — list a provider\'s models\0a'
      '/zdr [on|off] — show or set whether this conversation requires zero data retention routing (OpenRouter only)\0a'
      '/context [long|default] — inspect or change the working window\0a'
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
      '\0aWorking window: '  (scot %ud max-context.config.view)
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
::  retention, which the conversation's own settings do not hold. .main is
::  the model chosen by the conversation this one is inside, a thread's DM
::  or channel, which it follows in place of the default model.
++  evaluate
  |=  $:  parsed=command  view=view:h  defaults=config:h  main=(unit model-settings:h)
          skills=(map @t skill:h)  log=(list event:h)  tools=(list tool-grant:h)  owner=?
          source=?  has-credential=$-(@t ?)
      ==
  ^-  [events=(list event:h) body=@t]
  |^
    ?:  =('context' name.parsed)
      ?.  |(=('' arg.parsed) (changing parsed))  [~ 'Usage: /context [long|default]']
      [~ (context-report view(tools.config tools) skills log)]
    ?:  =('status' name.parsed)
      [~ ?:(=('' arg.parsed) (status-report view defaults tools owner source) 'Usage: /status')]
    ?:  =('compact' name.parsed)  [~ 'Usage: /compact']
    ?:  =('new' name.parsed)  ?.(=('' arg.parsed) [~ 'Usage: /new'] new-session)
    =/  result  (run parsed view defaults main source has-credential)
    ::  The head checks a hand's model name against the provider's catalog
    ::  before it gets here; any other change applies unchecked.
    =?  body.result  &((choosing parsed) ?=(^ config.result))
      %^  cat  3  body.result
      %-  unchecked
      =/  change  (change-model arg.parsed view defaults main source has-credential)
      ?>  ?=(%& -.change)
      =/  catalog  (catalog-for p.change has-credential)
      ?:(?=(%| -.catalog) p.catalog 'this client cannot check model names')
    [?~(config.result ~ ~[[%config-replaced u.config.result]]) body.result]
  --
::  /new: the reset and its reply. The head records the reset ahead of the
::  command's own input, so the new context begins with this exchange.
++  new-session
  ^-  [events=(list event:h) body=@t]
  [~[[%context-reset ~]] 'New session started.']
++  model-label
  |=  config=config:h
  =/  name
    ?:  =(local-claude-url:auth url.config)  'Claude Code'
    ?:(=(basic-url:hp url.config) 'Tlon Default' (provider-for-url:hp url.config))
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
::  defaults' or its .source, and the model it would follow is not on
::  OpenRouter: the default model, or the model chosen by the conversation
::  it is inside, .main. /model default all keeps such a conversation's model
::  by the same test.
++  refuses-default
  |=  [own=session-config:h defaults=config:h main=(unit model-settings:h) source=?]
  ^-  ?
  ?&  |(zdr.own zdr.defaults source)
      !=('openrouter' (provider-for-url:hp url:(follow:hl defaults main)))
  ==
++  run
  |=  $:  parsed=command  view=view:h  defaults=config:h  main=(unit model-settings:h)
          source=?  has-credential=$-(@t ?)
      ==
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
      %models
    ?:  =('' arg.parsed)  [~ (providers-reply config.view has-credential)]
    ::  Only a hand can deliver a catalog's later reply; the head fetches it
    ::  for hand inputs before evaluating commands.
    =/  request  (models-request arg.parsed view defaults source has-credential)
    ?:  ?=(%| -.request)  [~ p.request]
    :-  ~
    %+  rap  3
    :~  'Listing a provider\'s models is not available in this client. '
        'Send /models to see the connected providers.'
    ==
  ::
      %model
    ?:  =('' arg.parsed)
      :-  ~
      %+  rap  3
      :~  'Model: '  (model-label config.view)
          ?^  model.own.view  ' (set for this conversation)'
          ?~(main ' (the default)' ' (the main conversation\'s)')
          '\0a'  (zdr-line own.view defaults source)
      ==
    ?:  =('list' arg.parsed)  [~ (providers-reply config.view has-credential)]
    ?:  =('default' arg.parsed)
      ?:  (refuses-default own.view defaults main source)  [~ zdr-refusal]
      :-  `own.view(model ~)
      ?~  main
        (cat 3 'Using the default model, including later changes: ' (model-label defaults))
      %^  cat  3
        'Using the main conversation\'s model, including later changes: '
      (model-label (follow:hl defaults main))
    =/  change  (change-model arg.parsed view defaults main source has-credential)
    ?:  ?=(%| -.change)  [~ p.change]
    [`own.p.change (model-set config.p.change)]
  ::
      %zdr
    ?:  =('' arg.parsed)  [~ (zdr-line own.view defaults source)]
    ?:  =('on' arg.parsed)
      ::  Checked against the model settings the conversation would use next.
      =/  next  (fill:hl own.view (follow:hl defaults main))
      ?.  =('openrouter' (provider-for-url:hp url.next))  [~ zdr-refusal]
      [`own.view(zdr &) 'Zero data retention is now on for this conversation.']
    ?.  =('off' arg.parsed)  [~ 'Usage: /zdr, /zdr on or /zdr off']
    :-  `own.view(zdr |)
    %+  rap  3
    :~  'Zero data retention is now off for this conversation.'
        ?:  zdr.defaults  ' Requests here still require it, because the default does.'
        ?.(source '' ' Requests here still require it, because its source does.')
    ==
  ==
::  Whether .parsed sets the conversation's model to one it names.
++  choosing
  |=  parsed=command
  ^-  ?
  ?&  =('model' name.parsed)
      !=('' arg.parsed)
      !=('list' arg.parsed)
      !=('default' arg.parsed)
  ==
::  The provider a /model argument names, or '' for none, and its model id.
++  model-target
  |=  arg=@t
  ^-  [provider=@t model=@t]
  =/  chars  (trip arg)
  =/  slash  (find "/" chars)
  ?~  slash  ['' arg]
  =/  provider  (crip (scag u.slash chars))
  ?:  =('' (endpoint:routing provider))  ['' arg]
  [provider (crip (slag +(u.slash) chars))]
::  /model <id> or /model <provider>/<id>: the provider the choice selects,
::  its model id, the settings it gives and the conversation's new choice,
::  or the reply that refuses it.
+$  model-change  [provider=@t model=@t =config:h own=session-config:h]
++  change-model
  |=  $:  arg=@t  view=view:h  defaults=config:h  main=(unit model-settings:h)
          source=?  has-credential=$-(@t ?)
      ==
  ^-  (each model-change @t)
  ::  A change edits the conversation's own choice, starting from the model
  ::  settings it would use next, never a turn's. The result is its own.
  =/  followed  (follow:hl defaults main)
  =/  =config:h  (fill:hl own.view followed)
  =?  zdr.config  source  &
  =/  [provider=@t model=@t]  (model-target arg)
  =/  qualified  !=('' provider)
  ?.  (selectable model)
    [%| 'Usage: /model <model-id>, /model <provider>/<model-id> or /model default']
  ?:  =('basic' provider)
    [%| 'Tlon Default uses the model selected by hosting.']
  =/  was-basic  =(basic-url:hp url.config)
  ?:  &(was-basic |(!qualified =('openrouter' provider)))
    =/  choice  (personal-model:routing (model-of:hl config) model (has-credential 'openrouter'))
    ?:  ?=(%| -.choice)  [%| p.choice]
    =/  own  own.view(model `p.choice)
    =/  chosen  (fill:hl own followed)
    [%& (provider-for-url:hp url.chosen) model.chosen chosen own]
  =/  switch  |(was-basic &(qualified !=(provider (provider-for-url:hp url.config))))
  =/  on-openrouter  =('openrouter' (provider-for-url:hp url.config))
  =/  hint
    %^  cat  3
      'If this is an OpenRouter model ID copied from settings, send /model openrouter/'
    arg
  ::  Requests also require it when the defaults do, so the provider the
  ::  choice leaves is checked whether or not it changes.
  =/  resulting  ?:(qualified provider (provider-for-url:hp url.config))
  ?:  &(zdr.config !=('openrouter' resulting))
    [%| ?.(on-openrouter zdr-refusal (rap 3 zdr-refusal ' ' hint ~))]
  =?  config  switch
    =?  fallbacks.config  was-basic  ~
    (provider-config provider config defaults has-credential)
  ?:  &(switch !(has-credential (credential-for-config:auth config)))
    =/  refusal  (cat 3 'Connect this provider before selecting its model: ' provider)
    [%| ?.(on-openrouter refusal (rap 3 refusal '. ' hint ~))]
  =.  config
    %=  config
      model  model
      max-context  ?:(&(!switch =(model model.config)) max-context.config fallback-context:policy)
    ==
  [%& resulting model config own.view(model `(model-of:hl config))]
::  Whether .parsed is a /model command that changes the conversation's
::  model against .view, rather than showing it or being refused.
++  changes-model
  |=  $:  parsed=command  view=view:h  defaults=config:h  main=(unit model-settings:h)
          source=?  has-credential=$-(@t ?)
      ==
  ^-  ?
  ?.  =('model' name.parsed)  |
  =/  result  (run parsed view defaults main source has-credential)
  ?=(^ config.result)
++  model-set
  |=  =config:h
  (cat 3 'Model set to: ' (model-label config))
::  The credential whose catalog a change's model name is checked against,
::  or why the name cannot be checked.
++  catalog-for
  |=  [change=model-change has-credential=$-(@t ?)]
  ^-  (each @t @t)
  ?.  (lien listable |=(name=@t =(name provider.change)))
    [%| (cat 3 provider.change ' models cannot be listed here')]
  =/  credential  (credential-for-config:auth config.change)
  ?.  (has-credential credential)  [%| (cat 3 provider.change ' is not connected')]
  [%& credential]
++  unchecked
  |=  reason=@t
  (rap 3 '\0aThe model name was not checked: ' reason '.' ~)
++  catalog-failed
  |=  [provider=@t reason=@t]
  (rap 3 'the ' provider ' model list did not load (' reason ')' ~)
++  unlisted
  |=  provider=@t
  (rap 3 '\0aThe model name is not in the ' provider ' model list.' ~)
++  listable  `(list @t)`~['anthropic' 'openai' 'openrouter' 'xai']
::  A model id /model takes: one word of at most 256 bytes.
++  selectable
  |=  id=@t
  ^-  ?
  !|(=('' id) (gth (met 3 id) 256) (lien (trip id) whitespace))
++  models-usage  'Usage: /models [provider] [page|all]'
::  A provider is connected if either its API key or its subscription is.
++  connected
  |=  [provider=@t has-credential=$-(@t ?)]
  ^-  ?
  |((has-credential provider) (has-credential (cat 3 provider '-device')))
::  A current provider whose models cannot be listed here leads the reply.
++  providers-reply
  |=  [=config:h has-credential=$-(@t ?)]
  ^-  @t
  =/  current  ?:(=(basic-url:hp url.config) 'Tlon Default' (provider-for-url:hp url.config))
  =/  lead=(list @t)
    ?.  (lien listable |=(name=@t =(name current)))
      ~[(cat 3 current ' (current, its models cannot be listed)')]
    ?:  (connected current has-credential)  ~
    ~[(cat 3 current ' (current, not connected)')]
  =/  names  (skim listable |=(name=@t (connected name has-credential)))
  =/  lines=(list @t)
    ?~  names  ~['No providers are connected.']
    :-  'Connected providers:'
    %+  snoc
      %+  turn  names
      |=(name=@t ?:(=(name current) (cat 3 name ' (current)') name))
    'Send /models <provider> to list its models.'
  (rap 3 (join '\0a' (weld lead lines)))
::  /models <provider> [page|all]: the catalog to fetch, with page 0 for
::  all, or the reply that refuses it.
+$  catalog-request  [provider=@t page=@ud credential=@t]
++  models-request
  |=  [arg=@t =view:h defaults=config:h source=? has-credential=$-(@t ?)]
  ^-  (each catalog-request @t)
  =/  words  (split-words arg)
  ?~  words  [%| models-usage]
  ?:  &(?=(^ t.words) ?=(^ t.t.words))  [%| models-usage]
  =/  page=(unit @ud)
    ?~  t.words  `1
    ?:  =('all' i.t.words)  `0
    =/  number  (rush i.t.words dem)
    ?~  number  ~
    ::  The bound keeps the page within the result's hand event id, which
    ::  holds at most 512 bytes.
    ?:  |(=(0 u.number) (gth u.number 1.000.000))  ~
    number
  ?~  page  [%| models-usage]
  =/  provider  i.words
  ?.  (lien listable |=(name=@t =(name provider)))
    :-  %|
    (rap 3 'Unknown provider: ' provider '. Send /models to see the connected providers.' ~)
  ::  Every line of the list is a model /model would select.
  ?:  &(|(zdr.own.view zdr.defaults source) !=('openrouter' provider))  [%| zdr-refusal]
  =/  credential
    (credential-for-config:auth (provider-config provider config.view defaults has-credential))
  ?.  &((connected provider has-credential) (has-credential credential))
    [%| (models-not-connected provider)]
  [%& provider u.page credential]
++  models-not-connected
  |=  provider=@t
  (cat 3 provider ' is not connected. Send /models to see the connected providers.')
++  split-words
  |=  text=@t
  ^-  (list @t)
  =/  chars  (trip text)
  =|  words=(list @t)
  =|  word=tape
  |-  ^-  (list @t)
  ?~  chars
    (flop ?~(word words [(crip (flop word)) words]))
  ?.  (whitespace i.chars)  $(chars t.chars, word [i.chars word])
  $(chars t.chars, word ~, words ?~(word words [(crip (flop word)) words]))
::  One page of a catalog's language models, sorted by id, or all of them
::  for page 0. Each line is what /model takes to select the model, so an
::  id it would not take is left out.
++  models-page-size  20
++  models-reply
  |=  [provider=@t page=@ud ids=(list @t)]
  ^-  @t
  =.  ids  (skim ids selectable)
  ?~  ids  (cat 3 provider ' lists no models.')
  =/  lines
    %+  turn  (sort ids aor)
    |=(id=@t (rap 3 provider '/' id ~))
  =/  count  (lent lines)
  =/  number  |=(n=@ud (crip (a-co:co n)))
  ?:  =(0 page)
    %+  rap  3
    %+  join  '\0a'
    [(rap 3 'Models from ' provider ' (' (number count) '):' ~) lines]
  =/  pages  (div (add count (dec models-page-size)) models-page-size)
  ?:  (gth page pages)
    ?:  =(1 pages)
      (rap 3 provider ' has 1 page. Send /models ' provider '.' ~)
    %+  rap  3
    :~  provider  ' has '  (number pages)  ' pages. Send /models '  provider
        ' 1-'  (number pages)  '.'
    ==
  =/  shown  (scag models-page-size (slag (mul (dec page) models-page-size) lines))
  =/  header
    ?:  =(1 pages)  (rap 3 'Models from ' provider ':' ~)
    (rap 3 'Models from ' provider ', page ' (number page) ' of ' (number pages) ':' ~)
  =/  footer=(list @t)
    ?:  =(page pages)  ~
    ~[(rap 3 'Send /models ' provider ' ' (number +(page)) ' for the next page.' ~)]
  (rap 3 (join '\0a' :(weld ~[header] shown footer)))
++  models-failure
  |=  [provider=@t reason=@t]
  (rap 3 'Could not load models from ' provider ': ' reason ~)
::  The user's command, as recorded with its reply.
++  models-command
  |=  [provider=@t page=@ud]
  ^-  @t
  ?:  =(0 page)  (rap 3 '/models ' provider ' all' ~)
  ?:  =(1 page)  (cat 3 '/models ' provider)
  (rap 3 '/models ' provider ' ' (crip (a-co:co page)) ~)
::  The route selecting .provider would use. The conversation's own provider
::  keeps its current route. Another takes its subscription when that is
::  connected, unless the defaults use its API key and the key is saved.
++  provider-config
  |=  [provider=@t =config:h defaults=config:h has-credential=$-(@t ?)]
  ^-  config:h
  ?:  &(!=(basic-url:hp url.config) =(provider (provider-for-url:hp url.config)))  config
  =/  subscription
    ?&  (has-credential (cat 3 provider '-device'))
        |(!=(provider (credential-for-config:auth defaults)) !(has-credential provider))
    ==
  =/  route  (provider-route:routing provider subscription)
  config(url url.route, headers headers.route, key '')
::  The commands the runtime answers, in the order clients list them.
::  +advertised gives them to ACP clients; %steward mirrors them to the
::  owner's clients.
++  listed
  ^-  (list [name=@t description=@t hint=@t])
  :~  ['help' 'List conversation commands' '']
      ['status' 'Show model, tool grants and token usage' '']
      :*  'model'  'Show or change model and provider'
          'model-id | provider/model-id | openrouter/vendor/model-id | default | default all | default all confirm'
      ==
      :*  'models'  'List connected providers or a provider\'s models'
          '[provider] [page|all]'
      ==
      ['context' 'Inspect or change the working window' '[long|default]']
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
++  advertised
  ^-  json
  %-  pairs:enjs:format
  :~  ['sessionUpdate' %s 'available_commands_update']
      :-  'availableCommands'
      :-  %a
      %+  turn  listed
      |=  [name=@t description=@t hint=@t]
      %-  pairs:enjs:format
      %+  weld  ~[['name' %s name] ['description' %s description]]
      ?:  =('' hint)  ~
      ~[['input' (pairs:enjs:format ~[['hint' %s hint]])]]
  ==
--
