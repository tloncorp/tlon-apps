::  /models through the full head, driven by test-agent. A provider's catalog
::  request is found among the emitted cards by its URL and answered on its
::  own wire; no other card is delivered.
/-  h=harness, hh=harness-hand, c=harness-cron, l=logs, t=harness-tlon,
    adapter=harness-adapter, ac=acp, renew=harness-oauth, *harness-store
/+  *test-agent, policy=harness-defaults, hd=harness-hand, hl=harness,
    command=harness-command, schedule=harness-schedule, auth=harness-auth,
    ht=harness-tools, mc=harness-model-context, transport=harness-acp
/=  head  /app/harness
|%
++  t0  ~2026.10.1
++  router-url  'https://openrouter.ai/api/v1/chat/completions'
++  openai-url  'https://api.openai.com/v1/responses'
++  anthropic-url  'https://api.anthropic.com/v1/messages'
++  custom-url  'https://models.example.test/v1/chat/completions'
++  openai-catalog  'https://api.openai.com/v1/models'
++  device-catalog  'https://chatgpt.com/backend-api/codex/models'
++  xai-catalog  'https://api.x.ai/v1/models'
++  xai-device-catalog  'https://cli-chat-proxy.grok.com/v1/models'
++  refusal  'Only the owner can change this conversation\'s settings.'
++  usage  'Usage: /models [provider] [page|all]'
++  unavailable
  'Listing a provider\'s models is not available in this client. Send /models to see the connected providers.'
::
::  Idle conversations on the default OpenRouter route, with OpenRouter and
::  OpenAI API keys. 'source' is on a hand other than Tlon, which alice and
::  bob share; 'room' is a Tlon channel and 'dm' ~bus's Tlon DM; 'local' has
::  no hand.
::
++  idle
  |=  cfg=config:h
  ^-  session:h
  [~[[%config-replaced (pin:hl cfg)]] 1]
++  fixture
  ^-  current-state
  =/  saved  *current-state
  =.  saved
    %=  saved
      defaults  builtin-config:policy
      local-mcp-seen  1
      provider-keys  (my ~[['openrouter' 'fixture-router-key'] ['openai' 'fixture-openai-key']])
    ==
  =.  url.defaults.saved  router-url
  =.  sessions.saved
    %-  my
    :~  ['source' (idle defaults.saved)]
        ['room' (idle defaults.saved)]
        ['dm' (idle defaults.saved)]
        ['local' (idle defaults.saved)]
    ==
  =.  bindings.hands.saved
    %-  my
    :~  ['source' ['fixture' 'source-room' 'source' ~['alice' 'bob'] &]]
        ['room' ['tlon' 'chat/~lux/test' 'room' ~['*'] &]]
        ['dm' ['tlon' 'dm/~bus' 'dm' ~['~bus'] &]]
    ==
  saved
++  default-config
  ^-  config:h
  =/  saved  fixture
  defaults.saved
::  +fixture with only the credentials .keys.
::
++  keyed
  |=  keys=(map @t @t)
  ^-  current-state
  =/  saved  fixture
  saved(provider-keys keys)
::  .saved with .sid on the route .url.
::
++  on-route
  |=  [saved=current-state sid=@t url=@t]
  ^-  current-state
  saved(sessions (~(put by sessions.saved) sid (idle defaults.saved(url url))))
::  The Tlon hand is running and .owner owns the bot: it lets only .owner
::  change a conversation, and answers every other question as the hand's
::  integration tests do.
::
++  owned-by
  |=  owner=@p
  |=  =path
  ^-  (unit vase)
  =/  parts=(list @ta)  path
  ?:  ?=([%gu @ %harness-tlon @ %$ ~] parts)  `!>(&)
  ?:  ?=([%gx @ %harness-tlon @ %main @ %noun ~] parts)  `!>(`(unit @t)`~)
  ::  Telemetry is emitted only while the ship's log agent runs.
  ?:  ?=([%gu @ %logs @ %$ ~] parts)  `!>(&)
  ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] parts)
    `!>(`peer-trust:t`[[& `owner ~ %mentions ~ ~ ~ ~ & ~ ~] |])
  ?:  ?|  ?=([%gx @ %harness-tlon @ %authority @ %noun ~] parts)
          ?=([%gx @ %harness-tlon @ %authority @ @ %noun ~] parts)
      ==
    `!>(`hand-authority:adapter`[& ~])
  ?:  ?=([%gx @ %harness-tlon @ %context @ @ %noun ~] parts)  `!>(`(unit @t)`~)
  ?:  ?=([%gx @ %harness-tlon @ %settings @ @ %noun ~] parts)
    `!>(=((scot %p owner) i.t.t.t.t.t.t.parts))
  ?:  ?=([%gx @ %harness-tlon @ %work @ @ %noun ~] parts)
    `!>(|(=('dm' i.t.t.t.t.t.parts) =((scot %p owner) i.t.t.t.t.t.t.parts)))
  `!>(|)
::  Load .saved as ~zod, with ~nec owning the bot.
::
++  start
  |=  saved=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate (owned-by ~nec))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::  .who says .text in .sid's binding, as hand event .event.
::
++  hear
  |=  [sid=@t who=@t event=@t text=@t]
  (do-poke %harness-hand !>(`request:hh`[event [%observe sid event who text]]))
::  The head's answer to hand request .id.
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
++  send
  |=  [sid=@t text=@t]
  (do-poke %harness-action !>(`action:h`[%send sid text]))
++  do-acp-frame
  |=  [id=@ud payload=@t]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  =bowl  bind:m  get-bowl
  =/  =update:v1:ac  [%messages 'fixture' %agent ~[[id now.bowl payload]]]
  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
++  prompt
  |=  [id=@ud sid=@t text=@t]
  %+  do-acp-frame  id
  %-  en:json:html
  %-  pairs:enjs:format
  :~  ['jsonrpc' %s '2.0']  ['id' (numb:enjs:format id)]  ['method' %s 'session/prompt']
      :-  'params'
      %-  pairs:enjs:format
      :~  ['sessionId' %s sid]
          ['prompt' %a ~[(pairs:enjs:format ~[['type' %s 'text'] ['text' %s text]])]]
      ==
  ==
::
::  HTTP requests among .cards: all of them, those for a model catalog, and
::  those for a model turn.
::
++  requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn  cards
  |=  c=card
  ^-  (unit http-card:renew)
  ?.  ?=([%pass * %arvo %i %request *] c)  ~
  `c
++  catalog-url
  |=  url=@t
  ?=(^ (find "/models" (trip url)))
++  catalog
  |=  cards=(list card)
  ^-  (list http-card:renew)
  (skim (requests cards) |=(r=http-card:renew (catalog-url url.request.r)))
++  turns
  |=  cards=(list card)
  ^-  (list http-card:renew)
  (skim (requests cards) |=(r=http-card:renew ?=([%llm *] wire.r)))
::  The one catalog request among .cards.
::
++  one
  |=  cards=(list card)
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  =/  sent  (catalog cards)
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ?>  ?=(^ sent)
  (pure:m i.sent)
++  starts
  |=  [text=@t prefix=@t]
  ^-  ?
  =(prefix (end [3 (met 3 prefix)] text))
::  Answer catalog request .r with .response.
::
++  answer-with
  |=  [r=http-card:renew response=client-response:iris]
  (do-arvo wire.r [%iris %http-response response])
++  respond
  |=  [r=http-card:renew status=@ud body=@t]
  (answer-with r [%finished [status ~] `['application/json' (as-octs:mimes:html body)]])
::  A catalog of language models with .ids, in the order given.
::
++  rows
  |=  ids=(list @t)
  ^-  @t
  %-  en:json:html
  %+  frond:enjs:format  'data'
  [%a (turn ids |=(id=@t (frond:enjs:format 'id' [%s id])))]
::  .ids, and rows the model picker leaves out: an image backend and a
::  multi-agent model.
::
++  mixed
  |=  ids=(list @t)
  ^-  @t
  %-  en:json:html
  %+  frond:enjs:format  'data'
  :-  %a
  %+  weld
    (turn ids |=(id=@t (frond:enjs:format 'id' [%s id])))
  :~  (pairs:enjs:format ~[['id' %s 'gpt-image'] ['api_backend' %s 'images']])
      (frond:enjs:format 'id' [%s 'gpt-multi-agent'])
  ==
::  m00 to m(n-1), newest first.
::
++  ids
  |=  n=@ud
  ^-  (list @t)
  %-  flop
  %+  turn  (gulf 0 (dec n))
  |=  i=@ud
  ?:((lth i 10) (cat 3 'm0' (scot %ud i)) (cat 3 'm' (scot %ud i)))
++  lines
  |=  rows=(list @t)
  ^-  @t
  ?~  rows  ''
  (rap 3 [i.rows (turn t.rows |=(row=@t (cat 3 '\0a' row)))])
::  .provider's lines for models .from to .to of (ids n).
::
++  listed
  |=  [provider=@t n=@ud from=@ud to=@ud]
  ^-  (list @t)
  %+  turn  (swag [from +((sub to from))] (flop (ids n)))
  |=(id=@t (rap 3 provider '/' id ~))
::
::  What a conversation holds: its transcript items, the users' messages
::  among them, and the replies its hands were given to post.
::
++  items-of
  |=  [saved=current-state sid=@t]
  ^-  (list item:h)
  ?.  (~(has by sessions.saved) sid)  ~
  %+  turn  (transcript:hl log:(~(got by sessions.saved) sid))
  |=([* * =item:h] item)
++  said
  |=  [saved=current-state sid=@t]
  ^-  (list @t)
  %+  murn  (items-of saved sid)
  |=(=item:h ?.(?=(%user -.item) ~ `body.item))
++  last-reply
  |=  [saved=current-state sid=@t]
  ^-  (unit @t)
  =/  items  (items-of saved sid)
  ?~  items  ~
  =/  last  (rear items)
  ?.(?=(%assistant -.last) ~ `body.last)
++  posts
  |=  [saved=current-state sid=@t]
  ^-  (list @t)
  %+  murn  ~(val by outbox.hands.saved)
  |=  p=publication:hh
  ?.  &(=(sid sid.p) =(%reply kind.p))  ~
  `body.p
::  Model lists anywhere: in a transcript, or among the hands' replies.
::
++  lists-said
  |=  [saved=current-state sid=@t]
  ^-  (list @t)
  (skim (said saved sid) |=(text=@t (starts text '/models')))
++  lists-posted
  |=  saved=current-state
  ^-  (list [address=@t body=@t])
  %+  murn  ~(val by outbox.hands.saved)
  |=  p=publication:hh
  ?.  (starts body.p 'Models from')  ~
  `[address.p body.p]
::  The conversation shows .text as an ordinary command exchange, its last,
::  answered by .reply, and its hand was given .reply to post.
::
++  ex-exchange
  |=  [saved=current-state sid=@t text=@t reply=@t]
  =/  m  (mare ,~)
  ^-  form:m
  =/  items  (items-of saved sid)
  =/  n  (lent items)
  ;<  ~  bind:m  (ex-equal !>((gte n 2)) !>(&))
  ;<  ~  bind:m
    %+  ex-equal  !>((slag (sub n 2) items))
    !>(`(list item:h)`~[[%user text] [%assistant reply ~]])
  (ex-equal !>((lien (posts saved sid) |=(body=@t =(reply body)))) !>(&))
::  Nothing of a model list was recorded in .sid or posted anywhere.
::
++  ex-no-list
  |=  [saved=current-state sid=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>((lists-said saved sid)) !>(`(list @t)`~))
  (ex-equal !>((lists-posted saved)) !>(`(list [@t @t])`~))
::
::  Telemetry among .cards.
::
++  reports
  |=  cards=(list card)
  ^-  (list [vol=volume:l name=tape data=log-data:l])
  %+  murn  cards
  |=  c=card
  ^-  (unit [vol=volume:l name=tape data=log-data:l])
  ?.  ?=([%pass [%telemetry ~] %agent * %poke %log-action-1 *] c)  ~
  =/  act  !<(a-log:l +127.c)
  ?.  ?=(%log -.act)  ~
  ?.  ?=(%tell -.event.act)  ~
  ?.  ?=([[%leaf *] ~] echo.event.act)  ~
  `[vol.event.act p.i.echo.event.act data.act]
++  model-reports
  |=  cards=(list card)
  (skim (reports cards) |=([* name=tape *] =("harness.models." (scag 15 name))))
::  One report .name at %warn, whose data holds each of .values.
::
++  ex-reported
  |=  [cards=(list card) name=tape values=(list @t)]
  =/  m  (mare ,~)
  ^-  form:m
  =/  found  (skim (reports cards) |=([* n=tape *] =(n name)))
  ;<  ~  bind:m  (ex-equal !>((lent found)) !>(1))
  ?>  ?=(^ found)
  ;<  ~  bind:m  (ex-equal !>(vol.i.found) !>(`volume:l`%warn))
  %+  ex-equal
    !>  %+  levy  values
        |=(v=@t (lien data.i.found |=([* j=json] =(j [%s v]))))
  !>(&)
::  A model turn's answer.
::
++  completion
  |=  text=@t
  ^-  client-response:iris
  =/  message  (pairs:enjs:format ~[['role' %s 'assistant'] ['content' %s text]])
  =/  choice  (pairs:enjs:format ~[['message' message] ['finish_reason' %s 'stop']])
  =/  body  (en:json:html (pairs:enjs:format ~[['choices' %a ~[choice]]]))
  [%finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
++  finish
  |=  [cards=(list card) text=@t]
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  sent  (turns cards)
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ?>  ?=(^ sent)
  (do-arvo wire.i.sent [%iris %http-response (completion text)])
::  .who asks for .text in .sid; the catalog answers .body, and the
::  conversation's last reply follows.
::
++  listing
  |=  [sid=@t who=@t event=@t text=@t body=@t]
  =/  m  (mare ,[reply=(unit @t) saved=current-state cards=(list card)])
  ^-  form:m
  ;<  asked=(list card)  bind:m  (hear sid who event text)
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  back=(list card)  bind:m  (respond r 200 body)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-exchange after sid text (fall (last-reply after sid) ''))
  (pure:m [(last-reply after sid) after back])
::  .who's .text in .sid is answered at once with .reply, with no request.
::
++  ex-at-once
  |=  [sid=@t who=@t event=@t text=@t reply=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  out=(list card)  bind:m  (hear sid who event text)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests out)) !>(`(list http-card:renew)`~))
  (ex-exchange after sid text reply)
::
::  Bare /models
::
++  test-models-names-the-connected-providers-in-order-and-marks-the-current
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  provider-keys.saved
    %-  my
    :~  ['xai-device' 'fixture-xai-login']  ['openrouter' 'fixture-router-key']
        ['anthropic' 'fixture-anthropic-key']  ['openai-device' 'fixture-openai-login']
    ==
  =/  want
    %-  lines
    :~  'Connected providers:'  'anthropic'  'openai'  'openrouter (current)'  'xai'
        'Send /models <provider> to list its models.'
    ==
  ;<  ~  bind:m  (start saved)
  (ex-at-once 'room' '~nec' 'list' '/models' want)
::
++  test-model-list-answers-as-models-and-keeps-the-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want
    %-  lines
    :~  'Connected providers:'  'openai'  'openrouter (current)'
        'Send /models <provider> to list its models.'
    ==
  ;<  ~  bind:m  (start fixture)
  ;<  ~  bind:m  (ex-at-once 'room' '~nec' 'list' '/model list' want)
  ;<  after=current-state  bind:m  get-state
  %+  ex-equal
    !>(model:(fill:hl config:(play:hl log:(~(got by sessions.after) 'room')) defaults.after))
  !>(model:default-config)
++  test-help-lists-models
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  *  bind:m  (hear 'source' 'alice' 'help' '/help')
  ;<  after=current-state  bind:m  get-state
  %+  ex-equal
    !>((find-sub:ht '/models' (fall (last-reply after 'source') '')))
  !>(&)
::  The local client may list the providers.
::
++  test-models-from-the-local-client-names-the-connected-providers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want
    %-  lines
    :~  'Connected providers:'  'openai'  'openrouter (current)'
        'Send /models <provider> to list its models.'
    ==
  ;<  ~  bind:m  (start fixture)
  ;<  out=(list card)  bind:m  (send 'local' '/models')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests out)) !>(`(list http-card:renew)`~))
  (ex-equal !>((last-reply after 'local')) !>(`want))
++  test-a-custom-current-provider-gets-its-own-line-when-none-is-connected
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (on-route fixture 'local' custom-url)
  =.  provider-keys.saved  ~
  ;<  ~  bind:m  (start saved)
  ;<  *  bind:m  (send 'local' '/models')
  ;<  after=current-state  bind:m  get-state
  %+  ex-equal  !>((last-reply after 'local'))
  !>(`(lines ~['custom (current, its models cannot be listed)' 'No providers are connected.']))
++  test-a-current-provider-without-a-credential-is-listed-as-not-connected
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (on-route fixture 'local' anthropic-url)
  =.  provider-keys.saved  (my ~[['openai' 'fixture-openai-key']])
  =/  want
    %-  lines
    :~  'anthropic (current, not connected)'  'Connected providers:'  'openai'
        'Send /models <provider> to list its models.'
    ==
  ;<  ~  bind:m  (start saved)
  ;<  *  bind:m  (send 'local' '/models')
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((last-reply after 'local')) !>(`want))
::  The OpenAI API route is current but no credential is, and nothing else
::  is connected.
::
++  test-a-current-provider-without-a-credential-and-nothing-connected-is-two-lines
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (on-route fixture 'local' openai-url)
  =.  provider-keys.saved  ~
  ;<  ~  bind:m  (start saved)
  ;<  *  bind:m  (send 'local' '/models')
  ;<  after=current-state  bind:m  get-state
  %+  ex-equal  !>((last-reply after 'local'))
  !>(`(lines ~['openai (current, not connected)' 'No providers are connected.']))
::  A custom current provider's line comes first, before the connected ones.
::
++  test-a-custom-current-provider-line-comes-before-the-connected-providers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (on-route fixture 'local' custom-url)
  =.  provider-keys.saved  (my ~[['openai' 'fixture-openai-key']])
  =/  want
    %-  lines
    :~  'custom (current, its models cannot be listed)'  'Connected providers:'  'openai'
        'Send /models <provider> to list its models.'
    ==
  ;<  ~  bind:m  (start saved)
  ;<  *  bind:m  (send 'local' '/models')
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((last-reply after 'local')) !>(`want))
::
::  Replies that need no catalog
::
++  test-models-arguments-not-understood-get-the-usage-line-at-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  ~  bind:m  (ex-at-once 'source' 'alice' 'a' '/models openai all 2' usage)
  ;<  ~  bind:m  (ex-at-once 'source' 'alice' 'b' '/models openai 2 all' usage)
  ;<  ~  bind:m  (ex-at-once 'source' 'alice' 'c' '/models openai 0' usage)
  ;<  ~  bind:m  (ex-at-once 'source' 'alice' 'd' '/models openai two' usage)
  ;<  ~  bind:m  (ex-at-once 'source' 'alice' 'e' '/models openai -1' usage)
  (ex-at-once 'source' 'alice' 'f' '/models openai 1 more' usage)
++  test-an-unknown-provider-is-named-at-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  %:  ex-at-once  'source'  'alice'  'a'  '/models mistral'
    'Unknown provider: mistral. Send /models to see the connected providers.'
  ==
++  test-a-provider-without-a-credential-is-not-connected-at-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  %:  ex-at-once  'source'  'alice'  'a'  '/models xai'
    'xai is not connected. Send /models to see the connected providers.'
  ==
::  The conversation is on the OpenAI subscription, but only an API key is
::  connected.
::
++  test-the-conversations-route-without-a-credential-is-not-connected-at-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (on-route fixture 'source' device-url:auth))
  %:  ex-at-once  'source'  'alice'  'a'  '/models openai'
    'openai is not connected. Send /models to see the connected providers.'
  ==
::  Zero data retention keeps /model on OpenRouter, so another provider's
::  list is refused the same way, whether the default or the conversation's
::  own settings ask for it.
::
++  test-with-zero-data-retention-only-openrouter-is-listed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  zdr.defaults.saved  &
  ;<  ~  bind:m  (start saved)
  ;<  ~  bind:m  (ex-at-once 'source' 'alice' 'a' '/models openai' zdr-refusal:command)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'b' '/models openrouter')
  ;<  r=http-card:renew  bind:m  (one asked)
  (ex-equal !>((starts url.request.r 'https://openrouter.ai/')) !>(&))
++  test-the-conversations-own-zero-data-retention-refuses-the-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =/  own  (pin:hl defaults.saved)
  =.  sessions.saved
    (~(put by sessions.saved) 'source' [~[[%config-replaced own(zdr &)]] 1])
  ;<  ~  bind:m  (start saved)
  (ex-at-once 'source' 'alice' 'a' '/models openai' zdr-refusal:command)
::
::  Listing a provider's models through a hand
::
++  test-a-listing-posts-nothing-and-leaves-the-conversation-free-while-fetching
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  after=current-state  bind:m  get-state
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  ~  bind:m  (ex-equal !>((starts url.request.r openai-catalog)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((turns asked)) !>(`(list http-card:renew)`~))
  ;<  ~  bind:m  (ex-equal !>((items-of after 'source')) !>(`(list item:h)`~))
  ;<  ~  bind:m  (ex-equal !>(~(wyt by outbox.hands.after)) !>(0))
  ;<  hello=(list card)  bind:m  (hear 'source' 'alice' 'hello' 'Hello')
  (ex-equal !>((lent (turns hello))) !>(1))
::
++  test-a-returned-catalog-is-an-ordinary-command-exchange-and-is-posted
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want  (lines ~['Models from openai:' 'openai/gpt-a' 'openai/gpt-b' 'openai/gpt-c'])
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'ask' '/models openai' (mixed ~['gpt-c' 'gpt-a' 'gpt-b']))
  ;<  ~  bind:m  (ex-equal !>(reply.got) !>(`want))
  ;<  ~  bind:m  (ex-equal !>((turns cards.got)) !>(`(list http-card:renew)`~))
  ::  The entry that carries the list has an event id Harness reserves.
  =/  carrier
    %+  skim  ~(val by outbox.hands.saved.got)
    |=(p=publication:hh =(want body.p))
  ;<  ~  bind:m  (ex-equal !>((lent carrier)) !>(1))
  ?>  ?=(^ carrier)
  =/  observation  (~(get by observations.hands.saved.got) input.i.carrier)
  ;<  ~  bind:m  (ex-equal !>(?=(^ observation)) !>(&))
  ?>  ?=(^ observation)
  ;<  ~  bind:m  (ex-equal !>(binding.u.observation) !>('source'))
  ;<  ~  bind:m  (ex-equal !>((starts event.u.observation 'models/')) !>(&))
  =/  reported  (skim (reports cards.got) |=([* n=tape *] =(n "harness.models.delivered")))
  ;<  ~  bind:m  (ex-equal !>((lent reported)) !>(1))
  ?>  ?=(^ reported)
  ;<  ~  bind:m  (ex-equal !>(vol.i.reported) !>(`volume:l`%info))
  (ex-equal !>((lien data.i.reported |=([* j=json] =(j [%s 'openai'])))) !>(&))
::  Ids the provider returns are text it controls. One /model would not take,
::  empty, with whitespace or over 256 bytes, is left out rather than offered.
::
++  test-an-id-model-would-not-take-is-left-out
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  long  (rap 3 (reap 257 'x'))
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    %:  listing  'source'  'alice'  'ask'  '/models openai'
      (rows ~['gpt-b' '' 'two words' 'with\0anewline' long 'gpt-a'])
    ==
  (ex-equal !>(reply.got) !>(`(lines ~['Models from openai:' 'openai/gpt-a' 'openai/gpt-b'])))
::  Each line is the string to send to /model: OpenRouter's keep their
::  vendor.
::
++  test-an-openrouter-listing-names-each-model-as-model-takes-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want
    (lines ~['Models from openrouter:' 'openrouter/anthropic/claude-x' 'openrouter/openai/gpt-y'])
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'ask' '/models openrouter' (rows ~['openai/gpt-y' 'anthropic/claude-x']))
  (ex-equal !>(reply.got) !>(`want))
++  test-a-listing-is-paged-by-twenty-in-id-order
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  body  (rows (ids 45))
  =/  first
    %-  lines
    :(weld ~['Models from openai, page 1 of 3:'] (listed 'openai' 45 0 19) ~['Send /models openai 2 for the next page.'])
  =/  second
    %-  lines
    :(weld ~['Models from openai, page 2 of 3:'] (listed 'openai' 45 20 39) ~['Send /models openai 3 for the next page.'])
  =/  final
    (lines (weld ~['Models from openai, page 3 of 3:'] (listed 'openai' 45 40 44)))
  ;<  ~  bind:m  (start fixture)
  ;<  p1=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'p1' '/models openai' body)
  ;<  ~  bind:m  (ex-equal !>(reply.p1) !>(`first))
  ;<  p2=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'p2' '/models openai 2' body)
  ;<  ~  bind:m  (ex-equal !>(reply.p2) !>(`second))
  ;<  p3=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'p3' '/models openai 3' body)
  (ex-equal !>(reply.p3) !>(`final))
++  test-all-lists-every-model-in-one-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want  (lines (weld ~['Models from openai (45):'] (listed 'openai' 45 0 44)))
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'all' '/models openai all' (rows (ids 45)))
  (ex-equal !>(reply.got) !>(`want))
++  test-a-page-out-of-range-names-the-pages
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  single=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'one' '/models openai 2' (rows (ids 3)))
  ;<  ~  bind:m
    (ex-equal !>(reply.single) !>(`'openai has 1 page. Send /models openai.'))
  ;<  many=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'many' '/models openai 4' (rows (ids 45)))
  %+  ex-equal  !>(reply.many)
  !>(`'openai has 3 pages. Send /models openai 1-3.')
++  test-a-page-over-a-million-is-not-understood-and-a-million-is-fetched
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  ~  bind:m
    (ex-at-once 'source' 'alice' 'huge' (crip (weld "/models openai " (reap 600 '9'))) usage)
  ;<  ~  bind:m  (ex-at-once 'source' 'alice' 'over' '/models openai 1000001' usage)
  ;<  cap=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'cap' '/models openai 1000000' (rows (ids 45)))
  %+  ex-equal  !>(reply.cap)
  !>(`'openai has 3 pages. Send /models openai 1-3.')
++  test-a-catalog-of-no-language-model-lists-no-models
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'ask' '/models openai' (mixed ~))
  (ex-equal !>(reply.got) !>(`'openai lists no models.'))
::  Each failed request is the recorded and posted reply, and is reported.
::
++  ex-failed
  |=  [response=client-response:iris text=@t reason=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' text)
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  back=(list card)  bind:m  (answer-with r response)
  ;<  after=current-state  bind:m  get-state
  =/  reply  (cat 3 'Could not load models from openai: ' reason)
  ;<  ~  bind:m  (ex-exchange after 'source' text reply)
  (ex-reported back "harness.models.catalog-failed" ~['openai' reason])
++  finished
  |=  [status=@ud body=@t]
  ^-  client-response:iris
  [%finished [status ~] `['application/json' (as-octs:mimes:html body)]]
++  test-a-catalog-http-error-is-the-reply-and-is-reported
  %-  eval-mare
  (ex-failed (finished 500 '{"error":"down"}') '/models openai' 'HTTP 500')
++  test-a-cancelled-catalog-request-is-the-reply-and-is-reported
  %-  eval-mare
  (ex-failed [%cancel ~] '/models openai' 'the request was cancelled')
++  test-a-response-that-is-not-a-catalog-is-the-reply-and-is-reported
  =/  reason  'the response was not a model catalog'
  ;:  weld
    %-  eval-mare
    (ex-failed (finished 200 'not json') '/models openai' reason)
  ::
    %-  eval-mare
    (ex-failed [%finished [200 ~] ~] '/models openai' reason)
  ::
    %-  eval-mare
    (ex-failed (finished 200 '{"data":[]}') '/models openai' reason)
  ::
    %-  eval-mare
    (ex-failed (finished 200 '{"object":"list"}') '/models openai' reason)
  ==
::  A catalog over 16 MiB, though it is one.
::
++  test-a-response-over-sixteen-mebibytes-is-too-large
  %-  eval-mare
  ::  16 MiB of x, by doubling.
  =/  pad
    =/  doublings  24
    =/  out=@t  'x'
    |-  ^-  @t
    ?:  =(0 doublings)  out
    $(doublings (dec doublings), out (cat 3 out out))
  =/  body  (rap 3 '{"data":[{"id":"gpt-a"}],"pad":"' pad '"}' ~)
  (ex-failed (finished 200 body) '/models openai' 'the response was too large')
::  300 models of 250 bytes: any page fits, all of them do not.
::
++  test-a-list-too-long-to-post-asks-for-pages
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  long
    %+  turn  (ids 300)
    |=(id=@t (cat 3 id (fil 3 247 'x')))
  ;<  ~  bind:m  (ex-failed (finished 200 (rows long)) '/models openai all' 'the list is too long to post; use pages')
  ;<  got=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'source' 'alice' 'paged' '/models openai' (rows long))
  (ex-equal !>((starts (fall reply.got '') 'Models from openai, page 1 of 15:')) !>(&))
++  test-the-same-listing-twice-sends-two-requests-and-gives-two-lists
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want  (lines ~['Models from openai:' 'openai/gpt-a'])
  ;<  ~  bind:m  (start fixture)
  ;<  first=(list card)  bind:m  (hear 'source' 'alice' 'first' '/models openai')
  ;<  second=(list card)  bind:m  (hear 'source' 'alice' 'second' '/models openai')
  ;<  a=http-card:renew  bind:m  (one first)
  ;<  b=http-card:renew  bind:m  (one second)
  ;<  *  bind:m  (respond a 200 (rows ~['gpt-a']))
  ;<  *  bind:m  (respond b 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m
    (ex-equal !>((lists-said after 'source')) !>(~['/models openai' '/models openai']))
  (ex-equal !>((posts after 'source')) !>(~[want want]))
::  The catalog returns during Hello's turn, with Queued waiting. The list
::  follows both; After, sent once it had returned, follows the list.
::
++  test-a-list-that-returns-during-a-turn-waits-for-it-and-the-waiting-messages
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want  (lines ~['Models from openai:' 'openai/gpt-a'])
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  hello=(list card)  bind:m  (hear 'source' 'alice' 'hello' 'Hello')
  ;<  *  bind:m  (hear 'source' 'bob' 'queued' 'Queued')
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  returned=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said returned 'source')) !>(~['Hello']))
  ;<  ~  bind:m  (ex-equal !>((lists-posted returned)) !>(`(list [@t @t])`~))
  ;<  *  bind:m  (hear 'source' 'alice' 'after' 'After')
  ;<  queued=(list card)  bind:m  (finish hello 'Hi')
  ;<  between=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said between 'source')) !>(~['Hello' 'Queued']))
  ;<  ~  bind:m  (ex-equal !>((lists-posted between)) !>(`(list [@t @t])`~))
  ;<  later=(list card)  bind:m  (finish queued 'Done')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m
    (ex-equal !>((said after 'source')) !>(~['Hello' 'Queued' '/models openai' 'After']))
  ;<  ~  bind:m  (ex-equal !>((lent (turns later))) !>(1))
  =/  items  (items-of after 'source')
  ::  Hello, Hi, Queued, Done, /models openai, the list, After.
  ;<  ~  bind:m  (ex-equal !>((lent items)) !>(7))
  ;<  ~  bind:m  (ex-equal !>((snag 5 items)) !>(`item:h`[%assistant want ~]))
  (ex-equal !>((lists-posted after)) !>(~[['source-room' want]]))
::
::  /stop
::
++  test-the-speakers-stop-during-the-fetch-prevents-the-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (hear 'source' 'alice' 'stop' '/stop')
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said after 'source')) !>(~['/stop']))
  ;<  ~  bind:m  (ex-no-list after 'source')
  (ex-equal !>((model-reports back)) !>(~))
++  test-another-speakers-stop-does-not-prevent-the-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (hear 'source' 'bob' 'stop' '/stop')
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-exchange after 'source' '/models openai' (lines ~['Models from openai:' 'openai/gpt-a']))
++  test-a-local-stop-on-the-conversation-prevents-the-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (send 'source' '/stop')
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-no-list after 'source')
++  test-an-acp-stop-on-the-conversation-prevents-the-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (prompt 1 'source' '/stop')
  ;<  stopped=current-state  bind:m  get-state
  ::  The client's /stop reached the conversation; each ACP text block ends
  ::  with a newline.
  ;<  ~  bind:m  (ex-equal !>((said stopped 'source')) !>(~['/stop\0a']))
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-no-list after 'source')
++  test-a-stop-between-two-listings-prevents-only-the-first
  ;:  weld
    %-  eval-mare
    (stop-between |)
  ::
    %-  eval-mare
    (stop-between &)
  ==
::  /models, /stop, /models, with the catalogs answered in order, or the
::  second first when .reversed. The two catalogs differ, so the list
::  delivered is known to be the second command's.
::
++  stop-between
  |=  reversed=?
  =/  m  (mare ,~)
  ^-  form:m
  =/  want  (lines ~['Models from openai:' 'openai/gpt-b'])
  ;<  ~  bind:m  (start fixture)
  ;<  first=(list card)  bind:m  (hear 'source' 'alice' 'first' '/models openai')
  ;<  *  bind:m  (hear 'source' 'alice' 'stop' '/stop')
  ;<  second=(list card)  bind:m  (hear 'source' 'alice' 'second' '/models openai')
  ;<  a=http-card:renew  bind:m  (one first)
  ;<  b=http-card:renew  bind:m  (one second)
  ;<  *  bind:m  ?.(reversed (respond a 200 (rows ~['gpt-a'])) (respond b 200 (rows ~['gpt-b'])))
  ;<  *  bind:m  ?.(reversed (respond b 200 (rows ~['gpt-b'])) (respond a 200 (rows ~['gpt-a'])))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((lists-said after 'source')) !>(~['/models openai']))
  (ex-equal !>((lists-posted after)) !>(~[['source-room' want]]))
::  The list returned during Hello's turn; the speaker's /stop cancels the
::  turn and the list waiting behind it.
::
++  test-a-stop-cancels-a-list-waiting-for-the-turn-to-end
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (hear 'source' 'alice' 'hello' 'Hello')
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  *  bind:m  (hear 'source' 'alice' 'stop' '/stop')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by active.hands.after) 'source')) !>(|))
  (ex-no-list after 'source')
::  bob's turn runs while alice's catalog is fetched; alice's /stop waits
::  behind bob's turn when the catalog returns.
::
++  test-a-speakers-stop-waiting-behind-another-turn-prevents-their-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  hello=(list card)  bind:m  (hear 'source' 'bob' 'hello' 'Hello')
  ;<  *  bind:m  (hear 'source' 'alice' 'stop' '/stop')
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  *  bind:m  (finish hello 'Hi')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said after 'source')) !>(~['Hello' '/stop']))
  (ex-no-list after 'source')
::
::  Tlon
::
++  test-the-owners-listing-in-a-tlon-channel-is-posted-there
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want  (lines ~['Models from openai:' 'openai/gpt-a'])
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=(unit @t) saved=current-state cards=(list card)]  bind:m
    (listing 'room' '~nec' 'ask' '/models openai' (rows ~['gpt-a']))
  ;<  ~  bind:m  (ex-equal !>(reply.got) !>(`want))
  (ex-equal !>((lists-posted saved.got)) !>(~[['chat/~lux/test' want]]))
::  A refused command records only its input and the refusal, and sends no
::  request.
::
++  ex-refused
  |=  [sid=@t who=@t event=@t text=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  before=current-state  bind:m  get-state
  ;<  out=(list card)  bind:m  (hear sid who event text)
  ;<  after=current-state  bind:m  get-state
  =/  log  log:(~(got by sessions.after) sid)
  ;<  ~  bind:m  (ex-equal !>((requests out)) !>(`(list http-card:renew)`~))
  ;<  ~  bind:m  (ex-equal !>(?=([[%command-completed *] [%input-received *] *] log)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((slag 2 log)) !>(log:(~(got by sessions.before) sid)))
  ?>  ?=([[%command-completed *] *] log)
  (ex-equal !>(body.i.log) !>(refusal))
++  test-in-tlon-only-the-owner-may-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  ~  bind:m  (ex-refused 'room' '~bus' 'a' '/models')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' 'b' '/models openai')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' 'c' '/models openai 2')
  ;<  ~  bind:m  (ex-refused 'room' '~bus' 'd' '/model list')
  ;<  ~  bind:m  (ex-refused 'dm' '~bus' 'e' '/models')
  ;<  ~  bind:m  (ex-refused 'dm' '~bus' 'f' '/models openai all')
  (ex-refused 'dm' '~bus' 'g' '/model list')
++  test-the-owners-stop-in-tlon-prevents-the-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'room' '~nec' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (hear 'room' '~nec' 'stop' '/stop')
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-no-list after 'room')
++  test-a-non-owners-stop-in-tlon-does-not-prevent-the-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'room' '~nec' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (hear 'room' '~bus' 'stop' '/stop')
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-exchange after 'room' '/models openai' (lines ~['Models from openai:' 'openai/gpt-a']))
++  test-a-list-whose-speaker-is-no-longer-the-owner-is-dropped-unreported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'room' '~nec' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  ~  bind:m  (set-scry-gate (owned-by ~bud))
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-no-list after 'room')
  (ex-equal !>((model-reports back)) !>(~))
::
::  Clients that cannot wait for a list
::
++  test-the-local-client-is-told-listing-is-not-available
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  out=(list card)  bind:m  (send 'local' '/models openai')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests out)) !>(`(list http-card:renew)`~))
  %+  ex-equal  !>((items-of after 'local'))
  !>(`(list item:h)`~[[%user '/models openai'] [%assistant unavailable ~]])
++  test-an-acp-client-is-told-listing-is-not-available
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  out=(list card)  bind:m  (prompt 1 'local' '/models openai 2')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests out)) !>(`(list http-card:renew)`~))
  %+  ex-equal  !>((items-of after 'local'))
  !>(`(list item:h)`~[[%user '/models openai 2\0a'] [%assistant unavailable ~]])
::
::  Routes
::
++  published-catalog  (cat 3 catalog-prefix:auth '2.3.4')
++  answer-release
  |=  cards=(list card)
  =/  m  (mare ,(list card))
  ^-  form:m
  =/  lookups  (skim (requests cards) |=(r=http-card:renew =(codex-release-url:auth url.request.r)))
  ?~  lookups  (pure:m cards)
  ;<  ~  bind:m  (ex-equal !>((lent lookups)) !>(1))
  ;<  ~  bind:m  (ex-equal !>(header-list.request.i.lookups) !>(~))
  (respond i.lookups 200 '{"version":"2.3.4"}')
++  ex-requested
  |=  [saved=current-state text=@t prefix=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start saved)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' text)
  ;<  fetched=(list card)  bind:m  (answer-release asked)
  ;<  r=http-card:renew  bind:m  (one fetched)
  (ex-equal !>((starts url.request.r prefix)) !>(&))
::  On its own provider a conversation lists through the route it is on.
::
++  test-the-conversations-own-provider-is-listed-through-its-route
  =/  both  (my ~[['openai' 'fixture-openai-key'] ['openai-device' 'fixture-openai-login']])
  =/  saved  (keyed both)
  ;:  weld
    %-  eval-mare
    (ex-requested (on-route saved 'source' openai-url) '/models openai' openai-catalog)
  ::
    %-  eval-mare
    (ex-requested (on-route saved 'source' device-url:auth) '/models openai' published-catalog)
  ==
++  test-chat-model-check-reuses-the-version-from-listing-and-retries-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (keyed (my ~[['openai-device' 'fixture-openai-login']]))
  ;<  ~  bind:m  (start (on-route saved 'source' device-url:auth))
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'list' '/models openai')
  ;<  listed=(list card)  bind:m  (answer-release asked)
  ;<  first=http-card:renew  bind:m  (one listed)
  ;<  *  bind:m  (respond first 200 '{"models":[{"slug":"gpt-a"}]}')
  ;<  ~  bind:m  (wait ~h1)
  ;<  checked=(list card)  bind:m  (hear 'source' 'alice' 'check' '/model gpt-a')
  ;<  ~  bind:m  (ex-equal !>((lent (requests checked))) !>(1))
  ;<  next=http-card:renew  bind:m  (one checked)
  ;<  ~  bind:m  (ex-equal !>(url.request.next) !>(published-catalog))
  ;<  retried=(list card)  bind:m  (respond next 400 '{"error":"invalid client_version"}')
  ;<  fallback=http-card:renew  bind:m  (one retried)
  ;<  ~  bind:m  (ex-equal !>(url.request.fallback) !>(device-models:auth))
  ;<  done=(list card)  bind:m  (respond fallback 400 '{}')
  ;<  ~  bind:m  (ex-equal !>((catalog done)) !>(~))
  ;<  cached=(list card)  bind:m  (hear 'source' 'alice' 'again' '/models openai')
  ;<  bundled=http-card:renew  bind:m  (one cached)
  ;<  ~  bind:m  (ex-equal !>(url.request.bundled) !>(device-models:auth))
  ;<  ~  bind:m  (wait ~h5)
  ;<  expired=(list card)  bind:m  (hear 'source' 'alice' 'later' '/models openai')
  (ex-equal !>((turn (requests expired) |=(r=http-card:renew url.request.r))) !>(~[codex-release-url:auth]))
::  Another provider is listed through the route /model would select: here,
::  its one connected credential.
::
++  test-another-provider-is-listed-through-the-route-model-would-select
  ;:  weld
    %-  eval-mare
    (ex-requested (keyed (my ~[['xai' 'fixture-xai-key']])) '/models xai' xai-catalog)
  ::
    %-  eval-mare
    %^  ex-requested
      (keyed (my ~[['xai-device' 'fixture-xai-login']]))
    '/models xai'  xai-device-catalog
  ::
    %-  eval-mare
    %^  ex-requested
      (keyed (my ~[['openai-device' 'fixture-openai-login']]))
    '/models openai'  device-catalog
  ==
::  On Tlon Default, OpenRouter is listed through the personal OpenRouter
::  key, whether or not Tlon Default's hosted key is saved, and the hosted
::  key is never sent.
::
++  test-on-tlon-default-openrouter-is-listed-with-the-personal-key
  =/  personal  (my ~[['openrouter' 'fixture-router-key']])
  =/  ex-personal
    |=  keys=(map @t @t)
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (start (on-route (keyed keys) 'source' 'tlon://default'))
    ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openrouter')
    ;<  r=http-card:renew  bind:m  (one asked)
    ;<  ~  bind:m  (ex-equal !>(url.request.r) !>('https://openrouter.ai/api/v1/models'))
    %+  ex-equal
      !>((skim header-list.request.r |=([name=@t value=@t] =('authorization' name))))
    !>(`header-list:http`~[['authorization' 'Bearer fixture-router-key']])
  ;:  weld
    (eval-mare (ex-personal personal))
    (eval-mare (ex-personal (~(put by personal) 'hosted-basic' 'fixture-hosted-key')))
  ==
::
::  The reserved event id prefix
::
::  Whether .results is one refusal that names the reserved prefix.
::
++  reserved
  |=  results=(list (each json @t))
  ^-  ?
  ?.  ?=([[%| @] ~] results)  |
  ?=(^ (find "models/ event prefix is reserved" (trip p.i.results)))
++  test-a-hand-cannot-observe-or-notify-under-the-reserved-prefix
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  before=current-state  bind:m  get-state
  ;<  observed=(list card)  bind:m
    (do-poke %harness-hand !>(`request:hh`['o' [%observe 'source' 'models/0v1' 'alice' 'Hello']]))
  ;<  notified=(list card)  bind:m
    (do-poke %harness-hand !>(`request:hh`['n' [%notify 'source' 'models/0v2' 'alice' 'Hello']]))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((reserved (hand-result 'o' observed))) !>(&))
  ;<  ~  bind:m  (ex-equal !>((reserved (hand-result 'n' notified))) !>(&))
  ;<  ~  bind:m  (ex-equal !>(hands.after) !>(hands.before))
  ::  Other event ids are still accepted.
  ;<  plain=(list card)  bind:m
    (do-poke %harness-hand !>(`request:hh`['p' [%observe 'source' 'model/0v1' 'alice' 'Hello']]))
  (ex-equal !>(?=([[%& *] ~] (hand-result 'p' plain))) !>(&))
::
::  Deleted and retired things
::
++  test-a-list-for-a-deleted-conversation-is-dropped-and-reported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%delete 'source']))
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.after) 'source')) !>(|))
  ;<  ~  bind:m  (ex-no-list after 'source')
  (ex-reported back "harness.models.result-orphaned" ~['openai'])
++  test-a-new-conversation-under-a-deleted-ones-id-gets-no-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%delete 'source']))
  ;<  *  bind:m
    (do-poke %harness-action-1 !>(`action:h`[%new 'source' (pin:hl default-config)]))
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.after) 'source')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((items-of after 'source')) !>(`(list item:h)`~))
  (ex-no-list after 'source')
++  test-a-list-for-a-retired-binding-is-dropped-and-reported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  ask
    |=  [id=@t =action:hh]
    (do-poke %harness-hand !>(`request:hh`[id action]))
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (ask 'off' [%enable 'source' |])
  ;<  archived=(list card)  bind:m  (ask 'archive' [%archive 'source'])
  =/  exported  (hand-result 'archive' archived)
  ;<  ~  bind:m  (ex-equal !>(?=([[%& %o *] ~] exported)) !>(&))
  ?>  ?=([[%& %o *] ~] exported)
  =/  digest  (slav %uv (so:dejs:format (~(got by p.p.i.exported) 'digest')))
  ;<  retired=(list card)  bind:m  (ask 'retire' [%retire 'source' digest 'fixture://archive'])
  ;<  ~  bind:m  (ex-equal !>(?=([[%& *] ~] (hand-result 'retire' retired))) !>(&))
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-no-list after 'source')
  (ex-reported back "harness.models.result-orphaned" ~['openai'])
::  A list refused because its binding was disabled is not reported.
::
++  test-a-list-for-a-disabled-binding-is-dropped-unreported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (do-poke %harness-hand !>(`request:hh`['off' [%enable 'source' |]]))
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-no-list after 'source')
  (ex-equal !>((model-reports back)) !>(~))
::  Hello's turn runs and eight inputs wait, the binding's limit.
::
++  test-a-list-past-the-waiting-limit-is-refused-and-reported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (hear 'source' 'alice' 'hello' 'Hello')
  ;<  *  bind:m  (hear 'source' 'bob' 'q1' 'One')
  ;<  *  bind:m  (hear 'source' 'bob' 'q2' 'Two')
  ;<  *  bind:m  (hear 'source' 'bob' 'q3' 'Three')
  ;<  *  bind:m  (hear 'source' 'bob' 'q4' 'Four')
  ;<  *  bind:m  (hear 'source' 'bob' 'q5' 'Five')
  ;<  *  bind:m  (hear 'source' 'bob' 'q6' 'Six')
  ;<  *  bind:m  (hear 'source' 'bob' 'q7' 'Seven')
  ;<  *  bind:m  (hear 'source' 'bob' 'q8' 'Eight')
  ;<  full=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((lent queue.hands.full)) !>(8))
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-no-list after 'source')
  %^  ex-reported  back  "harness.models.result-refused"
  ~['openai' 'This binding or session has reached its waiting-work limit']
::
::  Scheduled runs
::
::  A schedule in 'source' whose prompt lists OpenAI's models, due a day ago,
::  running in 'schedule-0v1' on the same hand and address.
::
++  listing-job
  ^-  schedule:c
  =/  act=action:c
    :*  %add  0v1  'source-binding'  'alice'  %prompt
        %-  pairs:enjs:format
        :~  ['schedule' %s '* * * * *']  ['timezone' %s 'UTC']  ['prompt' %s '/models openai']
            ['runs' %s '2']
        ==
    ==
  (create:schedule act ['fixture-chat' 'room' 'source' ~['alice'] &] ~ t0)
++  scheduled  (scheduled-on openai-url)
++  scheduled-on
  |=  url=@t
  ^-  current-state
  =/  s=current-state  *current-state
  =/  cfg  builtin-config:policy
  =.  defaults.s  cfg(tools ~, url url)
  =.  provider-keys.s  (my ~[['openai' 'fixture-openai-key']])
  =.  sessions.s
    %-  my
    :~  ['source' [~[[%config-replaced (pin:hl defaults.s)]] 1]]
        ['schedule-0v1' [~[[%config-replaced (pin:hl defaults.s)]] 2]]
    ==
  =.  bindings.hands.s
    %-  my
    :~  ['source-binding' ['fixture-chat' 'room' 'source' ~['alice'] &]]
        ['schedule-0v1' ['fixture-chat' 'room' 'schedule-0v1' ~['alice'] &]]
    ==
  s(schedules (my ~[[0v1 listing-job]]))
::  Load .saved a day late and fire the schedule's wake; the cards emitted.
::
++  wake-schedule
  |=  saved=current-state
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  ~  bind:m  (wait ~d1)
  ;<  =bowl  bind:m  get-bowl
  ;<  loaded=(list card)  bind:m  (do-load head `!>(saved))
  ;<  ~  bind:m  (wait ~s1)
  ;<  woken=(list card)  bind:m
    (do-arvo /schedules/(scot %da +(now.bowl)) [%behn %wake ~])
  ;<  ran=current-state  bind:m  get-state
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien ~(val by observations.hands.ran) |=(o=observation:hh =('schedule-0v1' binding.o))))
    !>(&)
  (pure:m (weld loaded woken))
::  .cards without the conversation's context-window lookup, which on an
::  OpenAI route asks the same catalog URL.
::
++  but-context
  |=  cards=(list card)
  ^-  (list card)
  (skip cards |=(=card ?=([%pass ?([%model-context *] [%codex-release %model-context *]) *] card)))
::  The scheduled run's catalog request.
::
++  run-schedule
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  ;<  cards=(list card)  bind:m  (wake-schedule scheduled)
  (one (but-context cards))
++  test-a-scheduled-listing-is-delivered-to-the-schedules-conversation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want  (lines ~['Models from openai:' 'openai/gpt-a'])
  ;<  r=http-card:renew  bind:m  run-schedule
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((lists-posted after)) !>(~[['room' want]]))
++  test-a-stop-in-the-conversation-does-not-prevent-a-scheduled-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  want  (lines ~['Models from openai:' 'openai/gpt-a'])
  ;<  r=http-card:renew  bind:m  run-schedule
  ;<  *  bind:m
    (do-poke %harness-hand !>(`request:hh`['stop' [%observe 'source-binding' 'stop' 'alice' '/stop']]))
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((lists-posted after)) !>(~[['room' want]]))
++  test-a-cancelled-schedule-gets-no-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  r=http-card:renew  bind:m  run-schedule
  ;<  *  bind:m  (do-poke %harness-cron !>(`request:c`['cancel' [%cancel 0v1]]))
  ;<  cancelled=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.cancelled) 0v1)) !>(%cancelled))
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((lists-posted after)) !>(`(list [@t @t])`~))
  (ex-equal !>((model-reports back)) !>(~))
::  Disabling the schedule's source binding pauses it.
::
++  test-a-paused-schedule-gets-no-list
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  r=http-card:renew  bind:m  run-schedule
  ;<  *  bind:m
    (do-poke %harness-hand !>(`request:hh`['off' [%enable 'source-binding' |]]))
  ;<  paused=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(state:(~(got by schedules.paused) 0v1)) !>(%paused))
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((lists-posted after)) !>(`(list [@t @t])`~))
  (ex-equal !>((model-reports back)) !>(~))
::
::  Saved before the feature
::
::  A waiting input saved with an id under the reserved prefix (it can no
::  longer arrive through a hand) is dropped when its turn comes, and the
::  next waiting message goes ahead.
::
++  test-a-saved-waiting-input-under-the-reserved-prefix-is-dropped-and-the-next-runs
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  hello=(list card)  bind:m  (hear 'source' 'alice' 'hello' 'Hello')
  ;<  *  bind:m  (hear 'source' 'bob' 'queued' 'Queued')
  ;<  busy=current-state  bind:m  get-state
  =/  old  (input-id:hd 'source' 'models/42')
  =.  observations.hands.busy
    %+  ~(put by observations.hands.busy)  old
    `observation:hh`['source' 'models/42' 'alice' 'Saved before' t0 %queued]
  =.  queue.hands.busy  [old queue.hands.busy]
  ;<  =agent  bind:m  get-agent
  ;<  *  bind:m  (do-load agent `!>(busy))
  ;<  next=(list card)  bind:m  (finish hello 'Hi')
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said after 'source')) !>(~['Hello' 'Queued']))
  ;<  ~  bind:m  (ex-equal !>((lent (turns next))) !>(1))
  (ex-equal !>((~(has by outbox.hands.after) old)) !>(|))
::
::  The existing model picker request
::
++  header-named
  |=  [r=http-card:renew name=@t]
  ^-  ?
  (lien header-list.request.r |=([n=@t v=@t] =(name n)))
++  has-header
  |=  [r=http-card:renew name=@t value=@t]
  ^-  ?
  (lien header-list.request.r |=([n=@t v=@t] &(=(name n) =(value v))))
++  ask-picker
  |=  [id=@ud provider=@t url=@t]
  %+  do-acp-frame  id
  %-  en:json:html
  %-  pairs:enjs:format
  :~  ['jsonrpc' %s '2.0']  ['id' (numb:enjs:format id)]
      ['method' %s 'harness/provider/models']
      ['params' (pairs:enjs:format ~[['provider' %s provider] ['url' %s url]])]
  ==
::  The picker's HTTP requests after answering any registry lookup.
::
++  picker
  |=  [id=@ud provider=@t url=@t]
  =/  m  (mare ,(list http-card:renew))
  ^-  form:m
  ;<  cards=(list card)  bind:m  (ask-picker id provider url)
  ;<  fetched=(list card)  bind:m  (answer-release cards)
  (pure:m (requests fetched))
++  test-a-temporary-error-and-a-late-rejection-preserve-the-current-version
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (keyed (my ~[['openai-device' 'fixture-token']])))
  ;<  first=(list http-card:renew)  bind:m  (picker 1 'openai' device-models:auth)
  ?>  ?=([* ~] first)
  ;<  retry=(list card)  bind:m  (respond i.first 503 '{}')
  ;<  bundled=http-card:renew  bind:m  (one retry)
  ;<  ~  bind:m  (ex-equal !>(url.request.bundled) !>(device-models:auth))
  ;<  pending=(list http-card:renew)  bind:m  (picker 2 'openai' device-models:auth)
  ?>  ?=([* ~] pending)
  ;<  ~  bind:m  (ex-equal !>(url.request.i.pending) !>(published-catalog))
  ;<  ~  bind:m  (wait ~h6)
  ;<  fresh=(list card)  bind:m  (ask-picker 3 'openai' device-models:auth)
  =/  lookup  (requests fresh)
  ?>  ?=([* ~] lookup)
  ;<  ~  bind:m  (ex-equal !>(url.request.i.lookup) !>(codex-release-url:auth))
  ;<  *  bind:m  (respond i.lookup 200 '{"version":"3.4.5"}')
  ;<  *  bind:m  (respond i.pending 426 '{}')
  ;<  current=(list http-card:renew)  bind:m  (picker 4 'openai' device-models:auth)
  ?>  ?=([* ~] current)
  (ex-equal !>(url.request.i.current) !>((cat 3 catalog-prefix:auth '3.4.5')))
++  test-the-model-picker-sends-the-chatgpt-account-only-to-the-subscription-catalog
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  provider-keys.saved
    %-  ~(gas by provider-keys.saved)
    :~  ['openai-device' 'device-token']  ['openai-account' 'fixture-account']
        ['openai-expires' (scot %da (add t0 ~d30))]
    ==
  ;<  ~  bind:m  (start saved)
  ;<  own=(list http-card:renew)  bind:m  (picker 1 'openai' device-models:auth)
  ;<  ~  bind:m
    %+  ex-equal
      !>((turn own |=(r=http-card:renew (has-header r 'chatgpt-account-id' 'fixture-account'))))
    !>(~[&])
  =/  names=(list @t)
    ~['openai' 'openai-device' 'openai-account' 'chatgpt' 'anthropic' 'xai' 'openrouter']
  =/  id  2
  |-  ^-  form:m
  ?~  names  (pure:m ~)
  ::  Each name is asked for its own catalog; a name with none sends nothing.
  =/  url  (endpoint:mc i.names)
  ;<  sent=(list http-card:renew)  bind:m
    (picker id i.names (fall url 'https://models.example.test/v1/models'))
  ;<  ~  bind:m
    %+  ex-equal
      !>([i.names (turn sent |=(r=http-card:renew (header-named r 'chatgpt-account-id')))])
    !>([i.names ?~(url ~ ~[=(u.url device-models:auth)])])
  $(names t.names, id +(id))
::
::  Subscription logins
::
++  token-url  'https://auth.openai.com/oauth/token'
::  .saved with a ChatGPT login whose access token has expired and which has
::  a refresh token.
::
++  expired-login
  |=  saved=current-state
  ^-  current-state
  %=  saved
    provider-keys
      %-  ~(gas by provider-keys.saved)
      :~  ['openai-device' 'expired-token']  ['openai-refresh' 'refresh-token']
          ['openai-expires' (scot %da (sub t0 ~h1))]  ['openai-account' 'fixture-account']
      ==
  ==
::  No catalog request among .cards yet, but one login renewal, answered
::  with .status.
::
++  renew-login
  |=  [cards=(list card) status=@ud]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m
    (ex-equal !>((catalog (but-context cards))) !>(`(list http-card:renew)`~))
  =/  renewals  (skim (requests cards) |=(r=http-card:renew =(token-url url.request.r)))
  ;<  ~  bind:m  (ex-equal !>((lent renewals)) !>(1))
  ?>  ?=(^ renewals)
  %^  respond  i.renewals  status
  '{"access_token":"rotated-token","refresh_token":"rotated-refresh","expires_in":3600}'
::  Once the login is renewed, the subscription catalog is requested with
::  the new token.
::
++  ex-listed-after-renewal
  |=  cards=(list card)
  =/  m  (mare ,~)
  ^-  form:m
  ;<  lookup=(list card)  bind:m  (answer-release cards)
  ;<  renewed=(list card)  bind:m  (renew-login lookup 200)
  ;<  r=http-card:renew  bind:m  (one (but-context renewed))
  ;<  ~  bind:m  (ex-equal !>(url.request.r) !>(published-catalog))
  ;<  ~  bind:m  (ex-equal !>((has-header r 'authorization' 'Bearer rotated-token')) !>(&))
  ;<  retried=(list card)  bind:m  (respond r 400 '{}')
  ;<  bundled=http-card:renew  bind:m  (one retried)
  (ex-equal !>(url.request.bundled) !>(device-models:auth))
++  test-an-expired-subscription-login-is-renewed-before-the-catalog-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (expired-login (on-route fixture 'source' device-url:auth)))
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  (ex-listed-after-renewal asked)
++  test-a-failed-login-renewal-is-the-reply-and-is-reported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  reason
    'authentication_error: Device login can no longer be renewed. Sign in again in provider settings.'
  ;<  ~  bind:m  (start (expired-login (on-route fixture 'source' device-url:auth)))
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/models openai')
  ;<  lookup=(list card)  bind:m  (answer-release asked)
  ;<  back=(list card)  bind:m  (renew-login lookup 401)
  ;<  after=current-state  bind:m  get-state
  =/  reply  (cat 3 'Could not load models from openai: ' reason)
  ;<  ~  bind:m  (ex-exchange after 'source' '/models openai' reply)
  (ex-reported back "harness.models.catalog-failed" ~['openai' reason])
::
::  /model <id> from a hand, checked against the provider's catalog
::
++  router-catalog  'https://openrouter.ai/api/v1/models'
::  The model settings .sid's conversation chose for itself.
::
++  chosen
  |=  [saved=current-state sid=@t]
  ^-  model-settings:h
  (need model:config:(play:hl log:(~(got by sessions.saved) sid)))
::  .who's /model .text in .sid fetches one catalog, from .url, and records
::  and posts nothing until the catalog answers .response; then the reply.
::
++  checking
  |=  [sid=@t who=@t text=@t url=@t response=client-response:iris]
  =/  m  (mare ,[reply=@t saved=current-state cards=(list card)])
  ^-  form:m
  ;<  before=current-state  bind:m  get-state
  ;<  asked=(list card)  bind:m  (hear sid who text text)
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  ~  bind:m  (ex-equal !>((starts url.request.r url)) !>(&))
  ;<  fetching=current-state  bind:m  get-state
  ;<  ~  bind:m
    (ex-equal !>(log:(~(got by sessions.fetching) sid)) !>(log:(~(got by sessions.before) sid)))
  ;<  ~  bind:m  (ex-equal !>((posts fetching sid)) !>((posts before sid)))
  ;<  back=(list card)  bind:m  (answer-with r response)
  ;<  after=current-state  bind:m  get-state
  =/  reply  (fall (last-reply after sid) '')
  ;<  ~  bind:m  (ex-exchange after sid text reply)
  (pure:m [reply after back])
++  catalog-of
  |=  ids=(list @t)
  ^-  client-response:iris
  (finished 200 (rows ids))
++  test-a-listed-model-id-is-set-and-reported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  text  '/model openrouter/openai/gpt-5.6-luna'
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=@t saved=current-state cards=(list card)]  bind:m
    (checking 'source' 'alice' text router-catalog (catalog-of ~['anthropic/claude-x' 'openai/gpt-5.6-luna']))
  ;<  ~  bind:m  (ex-equal !>(reply.got) !>('Model set to: openrouter / openai/gpt-5.6-luna'))
  ;<  ~  bind:m  (ex-equal !>(model:(chosen saved.got 'source')) !>('openai/gpt-5.6-luna'))
  =/  reported  (skim (reports cards.got) |=([* n=tape *] =(n "harness.models.model-checked")))
  ;<  ~  bind:m  (ex-equal !>((lent reported)) !>(1))
  ?>  ?=(^ reported)
  ;<  ~  bind:m  (ex-equal !>(vol.i.reported) !>(`volume:l`%info))
  (ex-equal !>((lien data.i.reported |=([* j=json] =(j [%s 'listed'])))) !>(&))
::  A refusal records an ordinary command exchange without a settings event.
::
++  ex-unlisted
  |=  [got=[reply=@t saved=current-state cards=(list card)] before=current-state]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %+  ex-equal  !>(reply.got)
    !>  %+  rap  3
        :~  'Model unchanged. The model name is not in the openrouter model list.'
            ' Send /models openrouter to see available models.'
        ==
  ;<  ~  bind:m  (ex-equal !>((chosen saved.got 'source')) !>((chosen before 'source')))
  =/  log  log:(~(got by sessions.saved.got) 'source')
  (ex-equal !>(?=([[%command-completed *] [%input-received *] *] log)) !>(&))
++  test-an-unlisted-model-id-is-refused-and-reported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=@t saved=current-state cards=(list card)]  bind:m
    (checking 'source' 'alice' '/model gpt-unknown' router-catalog (catalog-of ~['openai/gpt-5.6-luna']))
  ;<  ~  bind:m  (ex-unlisted got fixture)
  =/  reported  (skim (reports cards.got) |=([* n=tape *] =(n "harness.models.model-checked")))
  ;<  ~  bind:m  (ex-equal !>((lent reported)) !>(1))
  ?>  ?=(^ reported)
  (ex-equal !>((lien data.i.reported |=([* j=json] =(j [%s 'unlisted'])))) !>(&))
::  OpenRouter's ids keep their vendor, so a name without it is not listed.
::
++  test-an-openrouter-model-named-without-its-vendor-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=@t saved=current-state cards=(list card)]  bind:m
    %:  checking  'source'  'alice'  '/model openrouter/gpt-5.6-luna'  router-catalog
      (catalog-of ~['openai/gpt-5.6-luna'])
    ==
  (ex-unlisted got fixture)
::  OpenRouter takes a variant suffix on any model and does not list it.
::
++  test-an-openrouter-model-with-a-variant-suffix-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=@t saved=current-state cards=(list card)]  bind:m
    %:  checking  'source'  'alice'  '/model openrouter/openai/gpt-5.6-luna:nitro'  router-catalog
      (catalog-of ~['openai/gpt-5.6-luna'])
    ==
  (ex-unlisted got fixture)
++  test-a-provider-switch-checks-the-new-providers-catalog
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=@t saved=current-state cards=(list card)]  bind:m
    (checking 'source' 'alice' '/model openai/gpt-a' openai-catalog (catalog-of ~['gpt-a']))
  ;<  ~  bind:m  (ex-equal !>(reply.got) !>('Model set to: openai / gpt-a'))
  ;<  ~  bind:m  (ex-equal !>(url:(chosen saved.got 'source')) !>(openai-url))
  ;<  switched=[reply=@t saved=current-state cards=(list card)]  bind:m
    (checking 'source' 'alice' '/model openrouter/gpt-a' router-catalog (catalog-of ~['openai/gpt-a']))
  (ex-unlisted switched saved.got)
::  A catalog failure leaves the previous settings in force and is reported.
::
++  ex-unchecked-after
  |=  [response=client-response:iris reason=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[reply=@t saved=current-state cards=(list card)]  bind:m
    (checking 'source' 'alice' '/model openai/gpt-a' openai-catalog response)
  ;<  ~  bind:m
    %+  ex-equal  !>(reply.got)
    !>  %+  rap  3
        :~  'Model unchanged. Could not check the model name because '
            'the openai model list did not load ('  reason  ').'
        ==
  ;<  ~  bind:m  (ex-equal !>((chosen saved.got 'source')) !>((chosen fixture 'source')))
  (ex-reported cards.got "harness.models.catalog-failed" ~['openai' reason])
++  test-a-failed-catalog-request-keeps-the-model-and-reports-the-failure
  ;:  weld
    %-  eval-mare
    (ex-unchecked-after (finished 500 '{"error":"down"}') 'HTTP 500')
  ::
    %-  eval-mare
    (ex-unchecked-after [%cancel ~] 'the request was cancelled')
  ::
    %-  eval-mare
    (ex-unchecked-after (finished 200 'not json') 'the response was not a model catalog')
  ==
++  test-a-custom-endpoint-refuses-a-model-change-at-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  before  (on-route fixture 'source' custom-url)
  ;<  ~  bind:m  (start before)
  ;<  ~  bind:m
    %:  ex-at-once  'source'  'alice'  'model'  '/model vendor/other'
      'Model unchanged. Could not check the model name because custom models cannot be listed here.'
    ==
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((chosen after 'source')) !>((chosen before 'source')))
++  test-a-provider-without-a-credential-refuses-a-model-change-at-once
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (keyed (my ~[['openai' 'fixture-openai-key']])))
  ;<  ~  bind:m
    %:  ex-at-once  'source'  'alice'  'model'  '/model gpt-a'
      'Model unchanged. Could not check the model name because openrouter is not connected.'
    ==
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((chosen after 'source')) !>((chosen fixture 'source')))
::  Direct commands use the provider catalog without a hand observation.
::
++  direct-check
  |=  [cards=(list card) before=current-state]
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  r=http-card:renew  bind:m  (one cards)
  ;<  ~  bind:m  (ex-equal !>(method.request.r) !>(%'GET'))
  ;<  ~  bind:m  (ex-equal !>(url.request.r) !>(openai-catalog))
  ;<  ~  bind:m  (ex-equal !>(?=([%models %direct %local @ %openai @ ~] wire.r)) !>(&))
  ;<  waiting=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((chosen waiting 'local')) !>((chosen before 'local')))
  ;<  *  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  get-state
++  test-the-local-and-acp-clients-check-catalogs-before-changing-models
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  local=(list card)  bind:m  (send 'local' '/model openai/gpt-a')
  ;<  set=current-state  bind:m  (direct-check local fixture)
  ;<  ~  bind:m  (ex-equal !>(model:(chosen set 'local')) !>('gpt-a'))
  ;<  ~  bind:m  (ex-equal !>(url:(chosen set 'local')) !>(openai-url))
  ;<  acp=(list card)  bind:m  (prompt 1 'local' '/model openai/gpt-b')
  ;<  after=current-state  bind:m  (direct-check acp set)
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 'local')) !>(|))
  ;<  ~  bind:m
    %+  ex-equal  !>((items-of after 'local'))
    !>  ^-  (list item:h)
        :~  [%user '/model openai/gpt-a']
            [%assistant 'Model set to: openai / gpt-a' ~]
            [%user '/model openai/gpt-b\0a']
            :+  %assistant
              'Model unchanged. The model name is not in the openai model list.'
            ~
        ==
  (ex-equal !>((chosen after 'local')) !>((chosen set 'local')))
++  ex-prompt-finished
  |=  [cards=(list card) id=@ud reason=@t]
  =/  result  (pairs:enjs:format ~[['stopReason' %s reason]])
  =/  finish  (acp-result-card:~(. transport ~zod) 'fixture' (numb:enjs:format id) result)
  (ex-equal !>((lent (skim cards |=(c=card =(c finish))))) !>(1))
++  ex-native-busy
  |=  text=@t
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (prompt 17 'local' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  ~  bind:m  (ex-fail (send 'local' text))
  ;<  done=(list card)  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  ;<  ~  bind:m  (ex-prompt-finished done 17 'end_turn')
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>(model:(chosen after 'local')) !>('gpt-a'))
++  test-native-status-cannot-answer-an-acp-model-check
  (eval-mare (ex-native-busy '/status'))
++  test-a-native-model-choice-cannot-answer-an-acp-model-check
  (eval-mare (ex-native-busy '/model openai/gpt-b'))
++  test-native-text-cannot-interrupt-an-acp-model-check
  (eval-mare (ex-native-busy 'Hello'))
++  test-native-stop-cancels-the-acp-model-check-and-fences-its-reply
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (prompt 23 'local' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  stopped=(list card)  bind:m  (send 'local' '/stop')
  ;<  ~  bind:m  (ex-prompt-finished stopped 23 'cancelled')
  ;<  late=(list card)  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  ;<  ~  bind:m  (ex-equal !>(late) !>(`(list card)`~))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>((chosen after 'local')) !>((chosen fixture 'local')))
++  test-a-failed-acp-catalog-lookup-finishes-the-prompt-and-keeps-the-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  cards=(list card)  bind:m  (prompt 1 'local' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one cards)
  ;<  *  bind:m  (answer-with r [%cancel ~])
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 'local')) !>(|))
  ;<  ~  bind:m  (ex-equal !>((chosen after 'local')) !>((chosen fixture 'local')))
  =/  reply
    %+  rap  3
    :~  'Model unchanged. Could not check the model name because '
        'the openai model list did not load (the request was cancelled).'
    ==
  (ex-equal !>((last-reply after 'local')) !>(`reply))
++  settings-rpc
  |=  [method=@t params=@t]
  %+  do-acp-frame  2
  %-  en:json:html
  %-  pairs:enjs:format
  :~  ['jsonrpc' %s '2.0']  ['id' %n '2']  ['method' %s method]
      ['params' (need (de:json:html params))]
  ==
++  test-a-settings-edit-cannot-send-a-pending-model-command-to-inference
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  cards=(list card)  bind:m  (prompt 1 'local' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one cards)
  ;<  edited=(list card)  bind:m
    %+  settings-rpc  'harness/session/configure'
    '{"sessionId":"local","config":{"system":"Updated","tools":["web"],"headers":[]}}'
  ;<  ~  bind:m  (ex-equal !>((turns edited)) !>(~))
  ;<  waiting=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.waiting) 'local')) !>(&))
  ;<  *  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 'local')) !>(|))
  =/  view  (play:hl log:(~(got by sessions.after) 'local'))
  ;<  ~  bind:m  (ex-equal !>(system.config.view) !>('Updated'))
  ;<  ~  bind:m  (ex-equal !>(prompt-pinned.view) !>(&))
  ;<  ~  bind:m  (ex-equal !>(tools.config.view) !>(~[%web]))
  ;<  ~  bind:m  (ex-equal !>(model:(chosen after 'local')) !>('gpt-a'))
  ;<  *  bind:m  (prompt 3 'local' '/model')
  ;<  done=current-state  bind:m  get-state
  (ex-equal !>((lent (items-of done 'local'))) !>(4))
++  ex-settings-win
  |=  reset=?
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  cards=(list card)  bind:m  (prompt 1 'local' '/model vendor/old')
  ;<  r=http-card:renew  bind:m  (one cards)
  ;<  *  bind:m
    ?:  reset
      (settings-rpc 'harness/session/use-default-model' '{"sessionId":"local"}')
    %+  settings-rpc  'harness/session/configure'
    '{"sessionId":"local","config":{"model":"vendor/new","tools":[]}}'
  ;<  edited=current-state  bind:m  get-state
  =/  selected  model:config:(play:hl log:(~(got by sessions.edited) 'local'))
  ;<  ~  bind:m  (ex-equal !>(?~(selected '' model.u.selected)) !>(?:(reset '' 'vendor/new')))
  ;<  *  bind:m  (answer-with r (catalog-of ~['vendor/old']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 'local')) !>(|))
  (ex-equal !>(model:config:(play:hl log:(~(got by sessions.after) 'local'))) !>(selected))
++  test-a-late-catalog-respects-a-reset-from-settings
  (eval-mare (ex-settings-win &))
++  test-a-late-catalog-respects-a-new-model-on-the-same-provider
  (eval-mare (ex-settings-win |))
++  test-a-local-choice-supersedes-a-chat-check-on-the-same-provider
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  chat=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/model openai/gpt-a')
  ;<  older=http-card:renew  bind:m  (one chat)
  ;<  local=(list card)  bind:m  (send 'source' '/model openai/gpt-b')
  ;<  newer=http-card:renew  bind:m  (one local)
  ;<  *  bind:m  (answer-with newer (catalog-of ~['gpt-b']))
  ;<  *  bind:m  (answer-with older (catalog-of ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>(model:(chosen after 'source')) !>('gpt-b'))
++  ex-replaced-key
  |=  chat=?
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  =/  sid  ?:(chat 'source' 'local')
  ;<  asked=(list card)  bind:m
    ?:  chat  (hear sid 'alice' 'ask' '/model openai/gpt-a')
    (prompt 1 sid '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m
    (settings-rpc 'harness/credential/set' '{"provider":"openai","key":"replacement"}')
  ;<  *  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) sid)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((chosen after sid)) !>((chosen fixture sid)))
  =/  reason  (unchecked:command 'the credential changed while its models loaded')
  (ex-equal !>((last-reply after sid)) !>(`reason))
++  test-an-acp-check-cannot-use-the-previous-accounts-catalog
  (eval-mare (ex-replaced-key |))
++  test-a-chat-check-cannot-use-the-previous-accounts-catalog
  (eval-mare (ex-replaced-key &))
++  test-reset-all-also-supersedes-a-pending-pin-while-following-defaults
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  fixture
  =/  cfg  (pin:hl defaults.s)
  =.  sessions.s
    (~(put by sessions.s) 'local' [~[[%config-replaced cfg(model ~)]] 1])
  ;<  ~  bind:m  (start s)
  ;<  asked=(list card)  bind:m  (prompt 1 'local' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (settings-rpc 'harness/models/reset' '{}')
  ;<  *  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 'local')) !>(|))
  (ex-equal !>(model:config:(play:hl log:(~(got by sessions.after) 'local'))) !>(~))
++  test-a-stale-chat-refusal-cannot-answer-a-newer-acp-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  chat=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/model openai/gpt-a')
  ;<  older=http-card:renew  bind:m  (one chat)
  ;<  *  bind:m  (settings-rpc 'harness/credential/set' '{"provider":"openai","key":""}')
  ;<  acp=(list card)  bind:m  (prompt 3 'source' '/model vendor/new')
  ;<  newer=http-card:renew  bind:m  (one acp)
  ;<  *  bind:m  (answer-with older (catalog-of ~['gpt-a']))
  ;<  waiting=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.waiting) 'source')) !>(&))
  ;<  *  bind:m  (answer-with newer (catalog-of ~['vendor/new']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 'source')) !>(|))
  (ex-equal !>(model:(chosen after 'source')) !>('vendor/new'))
++  test-a-late-catalog-cannot-undo-a-local-reset
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  cards=(list card)  bind:m  (send 'local' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one cards)
  ;<  *  bind:m  (send 'local' '/model default')
  ;<  reset=current-state  bind:m  get-state
  ;<  *  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>(sessions.after) !>(sessions.reset))
++  test-the-speakers-stop-during-the-check-drops-the-change
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'model' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (hear 'source' 'alice' 'stop' '/stop')
  ;<  back=(list card)  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said after 'source')) !>(~['/stop']))
  ;<  ~  bind:m  (ex-equal !>((chosen after 'source')) !>((chosen fixture 'source')))
  (ex-equal !>((model-reports back)) !>(~))
++  test-a-change-whose-speaker-is-no-longer-the-owner-is-dropped
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'room' '~nec' 'model' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  ~  bind:m  (set-scry-gate (owned-by ~bud))
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said after 'room')) !>(`(list @t)`~))
  ;<  ~  bind:m  (ex-equal !>((posts after 'room')) !>(`(list @t)`~))
  (ex-equal !>((chosen after 'room')) !>((chosen fixture 'room')))
::  The OpenAI key is removed while its catalog loads: the change is refused
::  as it would be now, though the catalog lists the model.
::
++  test-a-refusal-that-became-true-during-the-check-wins
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'model' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  fetching=current-state  bind:m  get-state
  =.  provider-keys.fetching  (~(del by provider-keys.fetching) 'openai')
  ;<  =agent  bind:m  get-agent
  ;<  *  bind:m  (do-load agent `!>(fetching))
  ;<  *  bind:m  (respond r 200 (rows ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  =/  refusal
    %+  rap  3
    :~  'Connect this provider before selecting its model: openai. '
        'If this is an OpenRouter model ID copied from settings, send /model openrouter/openai/gpt-a'
    ==
  ;<  ~  bind:m  (ex-exchange after 'source' '/model openai/gpt-a' refusal)
  (ex-equal !>((chosen after 'source')) !>((chosen fixture 'source')))
::  The conversation moved to OpenAI while OpenRouter's catalog loaded, so
::  OpenRouter's verdict does not decide an OpenAI name.
::
++  test-a-verdict-for-a-provider-the-conversation-left-does-not-decide
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'model' '/model gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  local=(list card)  bind:m  (send 'source' '/model openai/gpt-b')
  ;<  direct=http-card:renew  bind:m  (one local)
  ;<  *  bind:m  (answer-with direct (catalog-of ~['gpt-b']))
  ;<  switched=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(model:(chosen switched 'source')) !>('gpt-b'))
  ;<  *  bind:m  (respond r 200 (rows ~['openai/gpt-c']))
  ;<  after=current-state  bind:m  get-state
  =/  reply
    %^  cat  3  'Model unchanged. Could not check the model name because '
    'the provider changed while its models loaded.'
  ;<  ~  bind:m  (ex-exchange after 'source' '/model gpt-a' reply)
  (ex-equal !>((chosen after 'source')) !>((chosen switched 'source')))
::  Two /model commands in flight: the newest one that changes the model wins.
::
++  first-model  '/model openrouter/openai/gpt-a'
++  second-model  '/model openai/gpt-b'
::  .who's .first-model in .sid fetches a catalog; a second later .later
::  says .second there. The first catalog request, and what the second sent.
::
++  then-later
  |=  [sid=@t who=@t later=@t second=@t]
  =/  m  (mare ,[r=http-card:renew sent=(list card)])
  ^-  form:m
  ;<  asked=(list card)  bind:m  (hear sid who 'first' first-model)
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(now (add now.bowl ~s1))))
  ;<  sent=(list card)  bind:m  (hear sid later 'second' second)
  (pure:m [r sent])
::  Both catalogs answer, the second command's first when .reverse; only the
::  second command is recorded, replied to and applied.
::
++  ex-second-wins
  |=  reverse=?
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[r=http-card:renew sent=(list card)]  bind:m
    (then-later 'source' 'alice' 'alice' second-model)
  ;<  r=http-card:renew  bind:m  (one sent.got)
  =/  a=[http-card:renew client-response:iris]  [r.got (catalog-of ~['openai/gpt-a'])]
  =/  b=[http-card:renew client-response:iris]  [r (catalog-of ~['gpt-b'])]
  =/  order  ?:(reverse [b a] [a b])
  ;<  *  bind:m  (answer-with -.order)
  ;<  *  bind:m  (answer-with +.order)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said after 'source')) !>(~[second-model]))
  ;<  ~  bind:m  (ex-equal !>((posts after 'source')) !>(~['Model set to: openai / gpt-b']))
  =/  log  log:(~(got by sessions.after) 'source')
  ;<  ~  bind:m
    %+  ex-equal  !>((lent (skim log |=(e=event:h ?=(%config-replaced -.e)))))
    !>(2)
  ;<  ~  bind:m  (ex-equal !>(model:(chosen after 'source')) !>('gpt-b'))
  (ex-equal !>(url:(chosen after 'source')) !>(openai-url))
++  test-a-model-check-answered-after-a-newer-ones-is-dropped
  (eval-mare (ex-second-wins &))
::  When the first catalog answers, the second command has already been
::  heard, so the first change is dropped though its answer came first.
::
++  test-a-model-check-answered-first-is-dropped-for-a-newer-command
  (eval-mare (ex-second-wins |))
::  .second, from .later, is answered at once with .reply; the first change
::  is then made when its catalog answers, as no newer command changed the
::  model.
::
++  ex-first-stands
  |=  [sid=@t who=@t later=@t second=@t reply=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[r=http-card:renew sent=(list card)]  bind:m  (then-later sid who later second)
  ;<  ~  bind:m  (ex-equal !>((requests sent.got)) !>(`(list http-card:renew)`~))
  ;<  heard=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-exchange heard sid second reply)
  ;<  *  bind:m  (answer-with r.got (catalog-of ~['openai/gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-exchange after sid first-model 'Model set to: openrouter / openai/gpt-a')
  (ex-equal !>(model:(chosen after sid)) !>('openai/gpt-a'))
++  test-a-newer-model-from-a-speaker-who-is-not-the-owner-does-not-drop-the-change
  (eval-mare (ex-first-stands 'room' '~nec' '~bud' second-model refusal))
++  test-a-newer-refused-model-does-not-drop-the-change
  %-  eval-mare
  %:  ex-first-stands  'source'  'alice'  'alice'  '/model xai/grok-a'
    %+  rap  3
    :~  'Connect this provider before selecting its model: xai. '
        'If this is an OpenRouter model ID copied from settings, send /model openrouter/xai/grok-a'
    ==
  ==
++  test-a-newer-uncheckable-model-does-not-drop-the-change
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (on-route fixture 'source' custom-url))
  ;<  got=[r=http-card:renew sent=(list card)]  bind:m
    (then-later 'source' 'alice' 'alice' '/model other')
  ;<  *  bind:m  (answer-with r.got (catalog-of ~['openai/gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>(model:(chosen after 'source')) !>('openai/gpt-a'))
++  test-a-newer-model-default-drops-the-change
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  got=[r=http-card:renew sent=(list card)]  bind:m
    (then-later 'source' 'alice' 'alice' '/model default')
  ;<  *  bind:m  (answer-with r.got (catalog-of ~['openai/gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((said after 'source')) !>(~['/model default']))
  %+  ex-equal
    !>(model:config:(play:hl log:(~(got by sessions.after) 'source')))
  !>(`(unit model-settings:h)`~)
++  test-model-default-show-and-list-make-no-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  default
    (cat 3 'Using the default model, including later changes: ' (model-label:command default-config))
  ;<  ~  bind:m  (start fixture)
  ;<  ~  bind:m  (ex-at-once 'source' 'alice' 'default' '/model default' default)
  ;<  shown=(list card)  bind:m  (hear 'source' 'alice' 'show' '/model')
  ;<  listed=(list card)  bind:m  (hear 'source' 'alice' 'list' '/model list')
  (ex-equal !>((requests (weld shown listed))) !>(`(list http-card:renew)`~))
++  test-a-renewed-subscription-accepts-a-model-listed-by-the-new-token
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (expired-login (on-route fixture 'source' device-url:auth)))
  ;<  asked=(list card)  bind:m  (hear 'source' 'alice' 'ask' '/model gpt-a')
  ;<  lookup=(list card)  bind:m  (answer-release asked)
  ;<  renewed=(list card)  bind:m  (renew-login lookup 200)
  ;<  r=http-card:renew  bind:m  (one (but-context renewed))
  ;<  ~  bind:m  (ex-equal !>((has-header r 'authorization' 'Bearer rotated-token')) !>(&))
  ;<  *  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  (ex-equal !>(model:(chosen after 'source')) !>('gpt-a'))
++  test-an-older-hand-list-cannot-answer-a-pending-acp-model-check
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start fixture)
  ;<  first=(list card)  bind:m  (hear 'source' 'alice' 'list' '/models openai')
  ;<  prior=http-card:renew  bind:m  (one first)
  ;<  asked=(list card)  bind:m  (prompt 1 'source' '/model openai/gpt-a')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  *  bind:m  (answer-with prior (catalog-of ~['gpt-a']))
  ;<  waiting=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.waiting) 'source')) !>(&))
  ;<  *  bind:m  (answer-with r (catalog-of ~['gpt-a']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 'source')) !>(|))
  ;<  ~  bind:m  (ex-equal !>(model:(chosen after 'source')) !>('gpt-a'))
  (ex-exchange after 'source' '/models openai' (lines ~['Models from openai:' 'openai/gpt-a']))
++  test-a-replaced-openrouter-key-cannot-use-the-previous-catalog
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start (keyed ~))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%set-key 'first-key']))
  ;<  asked=(list card)  bind:m  (prompt 1 'local' '/model vendor/model')
  ;<  r=http-card:renew  bind:m  (one asked)
  ;<  ~  bind:m  (ex-equal !>((has-header r 'authorization' 'Bearer first-key')) !>(&))
  ;<  *  bind:m  (do-poke %harness-action !>(`action:h`[%set-key 'second-key']))
  ;<  *  bind:m  (answer-with r (catalog-of ~['vendor/model']))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>(api-key.after) !>('second-key'))
  (ex-equal !>(model:(chosen after 'local')) !>(model:(chosen fixture 'local')))
--
