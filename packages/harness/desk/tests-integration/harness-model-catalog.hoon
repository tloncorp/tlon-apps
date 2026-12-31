::  A local %harness-catalog request reads what one conversation can be
::  switched to, or one provider's models, as /models would list them there.
::  The head answers on /model-catalogs/<id>: the providers in the poke's
::  event, a provider's models when its list returns. Every provider
::  response here is the fixture's.
/-  h=harness, hc=harness-command, mt=harness-memory, renew=harness-oauth, *harness-store
/+  *test-agent, hl=harness, command=harness-command, auth=harness-auth,
    mem=harness-memory, api=harness-memory-json
/=  head  /app/harness
/=  hm  /tests-integration/harness-models
|%
++  router-catalog  'https://openrouter.ai/api/v1/models'
++  eligible-url  'https://openrouter.ai/api/v1/endpoints/zdr'
++  ask
  |=  [id=@t sid=(unit @t) =catalog-inquiry:h]
  (do-poke %harness-catalog !>(`catalog-request:h`[id sid catalog-inquiry]))
::  The answers .cards give on /model-catalogs/<id>.
::
++  answers
  |=  [id=@t cards=(list card)]
  ^-  (list (each model-catalog:h @t))
  %+  murn  cards
  |=  =card
  ^-  (unit (each model-catalog:h @t))
  ?.  ?=([%give %fact * %noun *] card)  ~
  ?.  =(~[/model-catalogs/[id]] paths.p.card)  ~
  `!<((each model-catalog:h @t) q.cage.p.card)
::  The one answer among .cards.
::
++  answered
  |=  [id=@t cards=(list card)]
  =/  m  (mare ,(each model-catalog:h @t))
  ^-  form:m
  =/  got  (answers id cards)
  ;<  ~  bind:m  (ex-equal !>((lent got)) !>(1))
  ?>  ?=(^ got)
  (pure:m i.got)
++  ex-answer
  |=  [id=@t cards=(list card) expected=(each model-catalog:h @t)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(each model-catalog:h @t)  bind:m  (answered id cards)
  (ex-equal !>(got) !>(expected))
::  The requests .cards make for a provider's list and for the eligible
::  endpoints, leaving out the conversation's context-window lookup.
::
++  listings
  |=  cards=(list card)
  ^-  (list http-card:renew)
  (catalog:hm (but-context:hm cards))
++  eligibility
  |=  cards=(list card)
  ^-  (list http-card:renew)
  (skim (requests:hm cards) |=(r=http-card:renew =(eligible-url url.request.r)))
++  one
  |=  sent=(list http-card:renew)
  =/  m  (mare ,http-card:renew)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ?>  ?=(^ sent)
  (pure:m i.sent)
::  The wire of the read's timer among .cards.
::
++  deadline
  |=  cards=(list card)
  ^-  (list wire)
  %+  murn  cards
  |=  =card
  ^-  (unit wire)
  ?.  ?=([%pass [%catalog-deadline *] %arvo %b %wait *] card)  ~
  `p.card
++  cancels
  |=  cards=(list card)
  ^-  (list wire)
  %+  murn  cards
  |=  =card
  ^-  (unit wire)
  ?.  ?=([%pass * %arvo %i %cancel-request *] card)  ~
  `p.card
++  rows
  |=  entries=(list [id=@t name=@t])
  ^-  @t
  %-  en:json:html
  %+  frond:enjs:format  'data'
  :-  %a
  %+  turn  entries
  |=  [id=@t name=@t]
  %-  pairs:enjs:format
  :~  ['id' %s id]  ['name' %s name]
      ['pricing' (pairs:enjs:format ~[['prompt' %s '0.000001'] ['completion' %s '0.000002']])]
  ==
++  endpoints
  |=  ids=(list @t)
  ^-  @t
  %-  en:json:html
  %+  frond:enjs:format  'data'
  [%a (turn ids |=(id=@t (pairs:enjs:format ~[['model_id' %s id] ['provider_name' %s 'Host']])))]
++  priced
  |=  [id=@t name=@t]
  ^-  catalog-entry:h
  [id name `['0.000001' '0.000002']]
::  .saved with zero data retention required by the defaults.
::
++  private
  |=  saved=current-state
  ^-  current-state
  saved(zdr.defaults &)
::  The values .cards give on completion path .path.
::
++  values
  |=  [=path cards=(list card)]
  ^-  (list (each completions:hc @t))
  %+  murn  cards
  |=  =card
  ^-  (unit (each completions:hc @t))
  ?.  ?=([%give %fact * %noun *] card)  ~
  ?.  =(~[path] paths.p.card)  ~
  `!<((each completions:hc @t) q.cage.p.card)
::  .cards answer .path once with .expected, then kick it.
::
++  ex-values
  |=  [=path cards=(list card) expected=(each completions:hc @t)]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (ex-equal !>((values path cards)) !>(~[expected]))
  =/  after
    |-  ^-  (list card)
    ?~  cards  ~
    ?:  ?=([%give %fact * %noun *] i.cards)  t.cards
    $(cards t.cards)
  (ex-equal !>((lien after |=(=card =(card [%give %kick ~[path] ~])))) !>(&))
++  words
  |=  rows=(list [@t @t])
  ^-  (each completions:hc @t)
  [%& (turn rows |=([value=@t help=@t] [[%word value] help]))]
::  The answer to a %providers read of .sid in .saved.
::
++  offer
  |=  [saved=current-state sid=(unit @t)]
  =/  m  (mare ,(each model-catalog:h @t))
  ^-  form:m
  ;<  ~  bind:m  (start:hm saved)
  ;<  caz=(list card)  bind:m  (ask 'r1' sid [%providers ~])
  ;<  ~  bind:m  (ex-equal !>((requests:hm caz)) !>(`(list http-card:renew)`~))
  (answered 'r1' caz)
++  ex-offer
  |=  [saved=current-state sid=(unit @t) providers=(list @t) zdr=?]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  got=(each model-catalog:h @t)  bind:m  (offer saved sid)
  (ex-equal !>(got) !>(`(each model-catalog:h @t)`[%& %providers providers zdr]))
::  .saved on Tlon Default with only the keys .keys.
::
++  on-default
  |=  keys=(map @t @t)
  ^-  current-state
  =/  saved  (keyed:hm keys)
  saved(url.defaults 'tlon://default')
::
::  Providers
::
::  Own keys: each connected provider that can be listed, in /models's
::  order, with or without a conversation.
::
++  test-providers-with-own-keys-are-the-connected-listable-ones
  ;:  weld
    (eval-mare (ex-offer fixture:hm `'local' ~['openai' 'openrouter'] |))
    (eval-mare (ex-offer fixture:hm ~ ~['openai' 'openrouter'] |))
  ==
::  Tlon Default's included key cannot be pinned or listed; a personal
::  OpenRouter key can.
::
++  test-tlon-default-offers-openrouter-only-with-a-personal-key
  ;:  weld
    %-  eval-mare
    (ex-offer (on-default (my ~[['hosted-basic' 'fixture-hosted']])) ~ ~ |)
  ::
    %-  eval-mare
    %:  ex-offer
      (on-default (my ~[['hosted-basic' 'fixture-hosted'] ['openrouter' 'fixture-router-key']]))
      ~
      ~['openrouter']
      |
    ==
  ==
::  A device sign-in alone offers its provider.
::
++  test-a-device-sign-in-alone-offers-its-provider
  %-  eval-mare
  (ex-offer (keyed:hm (my ~[['openai-device' 'fixture-openai-login']])) ~ ~['openai'] |)
::  A custom endpoint is never asked for its models.
::
++  test-a-custom-endpoint-with-nothing-connected-offers-nothing
  %-  eval-mare
  =/  saved  (keyed:hm ~)
  (ex-offer saved(url.defaults custom-url:hm) ~ ~ |)
::  Zero data retention, by the defaults or the conversation's own setting,
::  offers OpenRouter alone and says so; another conversation is not
::  limited by one conversation's setting.
::
++  test-zero-data-retention-offers-openrouter-alone
  =/  saved  fixture:hm
  =/  own  (pin:hl defaults.saved)
  =.  sessions.saved  (~(put by sessions.saved) 'local' [~[[%config-replaced own(zdr &)]] 1])
  ;:  weld
    (eval-mare (ex-offer (private fixture:hm) ~ ~['openrouter'] &))
    (eval-mare (ex-offer (private fixture:hm) `'local' ~['openrouter'] &))
    (eval-mare (ex-offer saved `'local' ~['openrouter'] &))
    (eval-mare (ex-offer saved `'room' ~['openai' 'openrouter'] |))
    (eval-mare (ex-offer saved ~ ~['openai' 'openrouter'] |))
  ==
::  Each kind of bot, read for a conversation, with and without zero data
::  retention: under it only an OpenRouter key offers anything.
::
++  test-each-kind-of-bot-is-offered-for-a-conversation-with-and-without-zdr
  =/  hosted  (on-default (my ~[['hosted-basic' 'fixture-hosted']]))
  =/  personal
    (on-default (my ~[['hosted-basic' 'fixture-hosted'] ['openrouter' 'fixture-router-key']]))
  =/  device  (keyed:hm (my ~[['openai-device' 'fixture-openai-login']]))
  =/  custom  (keyed:hm ~)
  =.  url.defaults.custom  custom-url:hm
  ;:  weld
    (eval-mare (ex-offer hosted `'local' ~ |))
    (eval-mare (ex-offer (private hosted) `'local' ~ &))
    (eval-mare (ex-offer personal `'local' ~['openrouter'] |))
    (eval-mare (ex-offer (private personal) `'local' ~['openrouter'] &))
    (eval-mare (ex-offer device `'local' ~['openai'] |))
    (eval-mare (ex-offer (private device) `'local' ~ &))
    (eval-mare (ex-offer custom `'local' ~ |))
    (eval-mare (ex-offer (private custom) `'local' ~ &))
  ==
::  Each kind of bot under zero data retention with no conversation.
::
++  test-each-kind-of-bot-is-offered-under-zdr-without-a-conversation
  =/  hosted  (on-default (my ~[['hosted-basic' 'fixture-hosted']]))
  =/  personal
    (on-default (my ~[['hosted-basic' 'fixture-hosted'] ['openrouter' 'fixture-router-key']]))
  =/  device  (keyed:hm (my ~[['openai-device' 'fixture-openai-login']]))
  =/  custom  (keyed:hm ~)
  =.  url.defaults.custom  custom-url:hm
  ;:  weld
    (eval-mare (ex-offer (private hosted) ~ ~ &))
    (eval-mare (ex-offer (private personal) ~ ~['openrouter'] &))
    (eval-mare (ex-offer (private device) ~ ~ &))
    (eval-mare (ex-offer (private custom) ~ ~ &))
  ==
::  A thread requires zero data retention when its main conversation does.
::
++  test-zero-data-retention-is-inherited-from-the-source
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture:hm
  =/  own  (pin:hl defaults.saved)
  =.  sessions.saved
    %-  my
    :~  ['main' [~[[%config-replaced own(zdr &)]] 1]]
        ['thread' [~[[%config-replaced own]] 1]]
    ==
  =.  bindings.hands.saved
    %-  my
    :~  ['main' ['tlon' 'dm/~bus' 'main' ~['~bus'] &]]
        ['thread' ['tlon' 'dm/~bus/~bus/~2026.9.1' 'thread' ~['~bus'] &]]
    ==
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now t0:hm)))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ^-  (unit vase)
    ?:  ?=([%gx @ %harness-tlon @ %main %thread %noun ~] path)
      `!>(`(unit @t)``'main')
    ((owned-by:hm ~nec) path)
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  caz=(list card)  bind:m  (ask 'r1' `'thread' [%providers ~])
  (ex-answer 'r1' caz [%& %providers ~['openrouter'] &])
::  A session id the head does not have reads as the defaults.
::
++  test-a-session-the-head-does-not-have-reads-as-the-defaults
  %-  eval-mare
  (ex-offer (private fixture:hm) `'elsewhere' ~['openrouter'] &)
::
::  Listings
::
::  By key: one request to the provider, with its key, answered in a later
::  event, in the provider's order with names and prices, and no read of
::  the eligible endpoints.
::
++  test-a-listing-by-key-keeps-the-providers-order
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  caz=(list card)  bind:m  (ask 'r1' `'local' [%models 'openrouter'])
  ;<  ~  bind:m  (ex-equal !>((answers 'r1' caz)) !>(`(list (each model-catalog:h @t))`~))
  ;<  ~  bind:m  (ex-equal !>((eligibility caz)) !>(`(list http-card:renew)`~))
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  ~  bind:m  (ex-equal !>(url.request.r) !>(router-catalog))
  ;<  ~  bind:m
    (ex-equal !>((has-header:hm r 'authorization' 'Bearer fixture-router-key')) !>(&))
  ;<  ~  bind:m  (ex-equal !>((lent (deadline caz))) !>(1))
  ;<  back=(list card)  bind:m
    (respond:hm r 200 (rows ~[['vendor/zeta' 'Zeta'] ['vendor/alpha' 'Alpha'] ['two words' 'Bad']]))
  %^  ex-answer  'r1'  back
  :+  %&  %models
  ['openrouter' ~[(priced 'vendor/zeta' 'Zeta') (priced 'vendor/alpha' 'Alpha')] | |]
::  By sign-in: the listing goes through the device login's own route,
::  with its token.
::
++  test-a-listing-by-sign-in-goes-through-its-route
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (keyed:hm (my ~[['openai-device' 'fixture-openai-login']]))
  ;<  ~  bind:m  (start:hm saved)
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openai'])
  ;<  fetched=(list card)  bind:m  (answer-release:hm caz)
  ;<  r=http-card:renew  bind:m  (one (listings fetched))
  ;<  ~  bind:m  (ex-equal !>(url.request.r) !>(published-catalog:hm))
  ;<  ~  bind:m
    (ex-equal !>((has-header:hm r 'authorization' 'Bearer fixture-openai-login')) !>(&))
  ;<  back=(list card)  bind:m  (respond:hm r 200 '{"models":[{"slug":"gpt-b"},{"slug":"gpt-a"}]}')
  %^  ex-answer  'r1'  back
  [%& %models 'openai' ~[['gpt-b' '' ~] ['gpt-a' '' ~]] | |]
::  OpenAI's API-key list, as it gives a conversation model and an
::  embedding model.
::
++  openai-mixed
  ^-  @t
  %+  rap  3
  :~  '{"object":"list","data":[{"id":"gpt-4.1","object":"model"},'
      '{"id":"text-embedding-3-small","object":"model"}]}'
  ==
::  By an OpenAI API key, whose list says nothing of what a model does, only
::  conversation models are listed.
::
++  test-an-openai-key-listing-keeps-only-conversation-models
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openai'])
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  ~  bind:m  (ex-equal !>(url.request.r) !>(openai-catalog:hm))
  ;<  back=(list card)  bind:m  (respond:hm r 200 openai-mixed)
  (ex-answer 'r1' back [%& %models 'openai' ~[['gpt-4.1' '' ~]] | |])
::  By an OpenAI API key, the session's current model is not listed when it
::  is not a conversation model: every row is one the owner may pick.
::
++  test-an-openai-key-listing-leaves-out-a-current-model-it-would-not-offer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture:hm
  =.  sessions.saved
    %+  ~(put by sessions.saved)  'local'
    (idle:hm defaults.saved(url openai-url:hm, model 'text-embedding-3-small'))
  ;<  ~  bind:m  (start:hm saved)
  ;<  caz=(list card)  bind:m  (ask 'r1' `'local' [%models 'openai'])
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  ~  bind:m  (ex-equal !>(url.request.r) !>(openai-catalog:hm))
  ;<  back=(list card)  bind:m  (respond:hm r 200 openai-mixed)
  (ex-answer 'r1' back [%& %models 'openai' ~[['gpt-4.1' '' ~]] | |])
::  By sign-in, OpenAI's list is not narrowed to conversation models.
::
++  test-a-sign-in-listing-is-not-narrowed-to-conversation-models
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm (keyed:hm (my ~[['openai-device' 'fixture-openai-login']])))
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openai'])
  ;<  fetched=(list card)  bind:m  (answer-release:hm caz)
  ;<  r=http-card:renew  bind:m  (one (listings fetched))
  ;<  back=(list card)  bind:m
    (respond:hm r 200 '{"models":[{"slug":"gpt-a"},{"slug":"text-embedding-3-small"}]}')
  %^  ex-answer  'r1'  back
  [%& %models 'openai' ~[['gpt-a' '' ~] ['text-embedding-3-small' '' ~]] | |]
::  A turn under way does not choose the listing's route: the listing takes
::  the one the session's next turn would. Here the turn went out by
::  sign-in, and the defaults the session follows are on the API key.
::
++  test-a-listing-during-a-turn-takes-the-next-turns-route
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved
    (keyed:hm (my ~[['openai' 'fixture-openai-key'] ['openai-device' 'fixture-openai-login']]))
  =.  url.defaults.saved  openai-url:hm
  =/  own  (pin:hl defaults.saved)
  =.  sessions.saved
    %+  ~(put by sessions.saved)  'local'
    :_  1
    ^-  (list event:h)
    :~  [%llm-routed 0 defaults.saved(url device-url:auth)]
        [%llm-requested 0 %turn]
        [%config-replaced own(model ~)]
    ==
  ;<  ~  bind:m  (start:hm saved)
  ;<  caz=(list card)  bind:m  (ask 'r1' `'local' [%models 'openai'])
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  ~  bind:m  (ex-equal !>(url.request.r) !>(openai-catalog:hm))
  (ex-equal !>((has-header:hm r 'authorization' 'Bearer fixture-openai-key')) !>(&))
::  A login renewal that fails is the listing's failure, as /models words it.
::
++  test-a-failed-login-renewal-fails-the-listing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  reason
    'authentication_error: Device login can no longer be renewed. Sign in again in provider settings.'
  ;<  ~  bind:m  (start:hm (expired-login:hm (on-route:hm fixture:hm 'source' device-url:auth)))
  ;<  caz=(list card)  bind:m  (ask 'r1' `'source' [%models 'openai'])
  ;<  lookup=(list card)  bind:m  (answer-release:hm caz)
  ;<  back=(list card)  bind:m  (renew-login:hm lookup 401)
  (ex-answer 'r1' back [%| (models-failure:command 'openai' reason)])
::
::  Failures
::
::  Refused as /models refuses them, at once and with no request.
::
++  test-a-listing-is-refused-as-models-refuses-it
  =/  ex-refused
    |=  [saved=current-state provider=@t reason=@t]
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (start:hm saved)
    ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models provider])
    ;<  ~  bind:m  (ex-equal !>((requests:hm caz)) !>(`(list http-card:renew)`~))
    (ex-answer 'r1' caz [%| reason])
  ;:  weld
    %-  eval-mare
    %^  ex-refused  fixture:hm  'mystery'
    'Unknown provider: mystery. Send /models to see the connected providers.'
  ::
    %-  eval-mare
    (ex-refused fixture:hm 'xai' (models-not-connected:command 'xai'))
  ::
    %-  eval-mare
    (ex-refused (private fixture:hm) 'openai' zdr-refusal:command)
  ::
    %-  eval-mare
    %^  ex-refused  fixture:hm  'openrouter 2'
    'Unknown provider: openrouter 2. Send /models to see the connected providers.'
  ==
::  A catalog over 16 MiB, though it is one.
::
++  oversized
  ^-  @t
  =/  pad
    =/  doublings  24
    =/  out=@t  'x'
    |-  ^-  @t
    ?:  =(0 doublings)  out
    $(doublings (dec doublings), out (cat 3 out out))
  (rap 3 '{"data":[{"id":"vendor/a"}],"pad":"' pad '"}' ~)
::  A response that is not a catalog fails the listing with /models's reason.
::
++  test-a-failed-response-fails-the-listing-with-its-reason
  =/  ex-failed
    |=  [response=client-response:iris reason=@t]
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (start:hm fixture:hm)
    ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openrouter'])
    ;<  r=http-card:renew  bind:m  (one (listings caz))
    ;<  back=(list card)  bind:m  (answer-with:hm r response)
    (ex-answer 'r1' back [%| (models-failure:command 'openrouter' reason)])
  ;:  weld
    (eval-mare (ex-failed (finished:hm 500 '{}') 'HTTP 500'))
    (eval-mare (ex-failed [%cancel ~] 'the request was cancelled'))
    (eval-mare (ex-failed (finished:hm 200 'not json') 'the response was not a model catalog'))
    (eval-mare (ex-failed (finished:hm 200 '{"data":[]}') 'the response was not a model catalog'))
    (eval-mare (ex-failed (finished:hm 200 oversized) 'the response was too large'))
  ==
::  At most eight reads wait at once; the ninth is refused and sends
::  nothing.
::
++  pending
  |=  n=@ud
  =/  m  (mare ,~)
  ^-  form:m
  ?:  =(0 n)  (pure:m ~)
  ;<  caz=(list card)  bind:m  (ask (scot %ud n) ~ [%models 'openrouter'])
  ;<  ~  bind:m  (ex-equal !>((lent (listings caz))) !>(1))
  (pending (dec n))
++  test-a-ninth-pending-read-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  ~  bind:m  (pending 8)
  ;<  caz=(list card)  bind:m  (ask '9' ~ [%models 'openrouter'])
  ;<  ~  bind:m  (ex-equal !>((requests:hm caz)) !>(`(list http-card:renew)`~))
  ;<  ~  bind:m
    (ex-answer '9' caz [%| 'The bot is loading too many model lists. Try again shortly.'])
  ::  A read for the providers needs no wait, and is answered.
  ;<  caz=(list card)  bind:m  (ask '10' ~ [%providers ~])
  ;<  got=(each model-catalog:h @t)  bind:m  (answered '10' caz)
  (ex-equal !>(-.got) !>(%&))
::  After 20 seconds a read fails as timed out, and its request is
::  cancelled; its late response is ignored.
::
++  test-a-read-times-out-after-twenty-seconds-and-cancels-its-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openrouter'])
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  =/  timers  (deadline caz)
  ?>  ?=([* ~] timers)
  =/  at  (add t0:hm ~s20)
  ;<  ~  bind:m  (ex-equal !>(i.timers) !>(/catalog-deadline/r1/(scot %da at)))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien caz |=(=card =(card [%pass i.timers %arvo %b %wait at]))))
    !>(&)
  ;<  ~  bind:m  (wait ~s20)
  ;<  back=(list card)  bind:m  (do-arvo i.timers [%behn %wake ~])
  ;<  ~  bind:m
    (ex-answer 'r1' back [%| (models-failure:command 'openrouter' 'timed out')])
  ;<  ~  bind:m  (ex-reported:hm back "harness.models.catalog-failed" ~['openrouter' 'timed out'])
  ;<  ~  bind:m  (ex-equal !>((cancels back)) !>(~[wire.r]))
  ;<  late=(list card)  bind:m  (respond:hm r 200 (rows ~[['vendor/a' 'A']]))
  (ex-equal !>((answers 'r1' late)) !>(`(list (each model-catalog:h @t))`~))
::  A load ends every read: each watcher is kicked, and a late response
::  or timer finds nothing.
::
++  test-a-load-kicks-each-read-and-ignores-its-late-response
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openrouter'])
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  =/  timers  (deadline caz)
  ?>  ?=([* ~] timers)
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(sup (~(put by sup.b) [~[/gall] [~zod /model-catalogs/r1]]))
  ;<  =vase  bind:m  get-save
  ;<  loaded=(list card)  bind:m  (do-load head `vase)
  ;<  ~  bind:m
    %+  ex-equal
      !>((lien loaded |=(=card =(card [%give %kick ~[/model-catalogs/r1] ~]))))
    !>(&)
  ;<  late=(list card)  bind:m  (respond:hm r 200 (rows ~[['vendor/a' 'A']]))
  ;<  ~  bind:m  (ex-equal !>((answers 'r1' late)) !>(`(list (each model-catalog:h @t))`~))
  ;<  ~  bind:m  (wait ~s20)
  ;<  woken=(list card)  bind:m  (do-arvo i.timers [%behn %wake ~])
  (ex-equal !>((answers 'r1' woken)) !>(`(list (each model-catalog:h @t))`~))
::  Over 1,024 models the listing keeps the first in the provider's order,
::  and is partial; the conversation's current model is kept in place of
::  the last when it would be cut. The answer names the provider as
::  /models reads it.
::
++  test-a-listing-over-the-cap-is-cut-and-keeps-the-current-model
  =/  many=(list [@t @t])
    %+  turn  (gulf 1 1.100)
    |=(i=@ud [(cat 3 'vendor/m' (crip (a-co:co i))) ''])
  =/  ids  |=(got=(list catalog-entry:h) (turn got |=(entry=catalog-entry:h id.entry)))
  =/  saved  fixture:hm
  =.  sessions.saved
    %+  ~(put by sessions.saved)  'local'
    [~[[%config-replaced (pin:hl defaults.saved(model 'vendor/m1050'))]] 1]
  =/  ex-cut
    |=  [sid=(unit @t) last=@t spelled=@t]
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (start:hm saved)
    ;<  caz=(list card)  bind:m  (ask 'r1' sid [%models spelled])
    ;<  r=http-card:renew  bind:m  (one (listings caz))
    ;<  back=(list card)  bind:m  (respond:hm r 200 (rows many))
    ;<  got=(each model-catalog:h @t)  bind:m  (answered 'r1' back)
    ?>  ?=([%& %models *] got)
    ;<  ~  bind:m  (ex-equal !>(provider.p.got) !>('openrouter'))
    ;<  ~  bind:m  (ex-equal !>(partial.p.got) !>(&))
    ;<  ~  bind:m  (ex-equal !>((lent models.p.got)) !>(1.024))
    ;<  ~  bind:m
      %+  ex-equal  !>((scag 1.023 (ids models.p.got)))
      !>((scag 1.023 (turn many |=([id=@t *] id))))
    (ex-equal !>((rear (ids models.p.got))) !>(last))
  ;:  weld
    (eval-mare (ex-cut `'local' 'vendor/m1050' 'openrouter'))
    (eval-mare (ex-cut ~ 'vendor/m1024' 'openrouter'))
    ::  A provider sent with a trailing space is the one /models reads.
    (eval-mare (ex-cut `'local' 'vendor/m1050' 'openrouter '))
  ==
::
::  Zero data retention
::
::  Under it, OpenRouter's list of eligible endpoints is read too, with no
::  credential, and only the models it names are listed, in the provider's
::  order, whichever read returns first.
::
++  test-under-zero-data-retention-only-eligible-models-are-listed
  =/  catalog  (rows ~[['vendor/c' 'C'] ['vendor/b' 'B'] ['vendor/a' 'A']])
  =/  eligible  (endpoints ~['vendor/a' 'vendor/c' 'vendor/embed'])
  =/  expected=(each model-catalog:h @t)
    [%& %models 'openrouter' ~[(priced 'vendor/c' 'C') (priced 'vendor/a' 'A')] | &]
  =/  ex-filtered
    |=  catalog-first=?
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (start:hm (private fixture:hm))
    ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openrouter'])
    ;<  r=http-card:renew  bind:m  (one (listings caz))
    ;<  e=http-card:renew  bind:m  (one (eligibility caz))
    ;<  ~  bind:m
      %+  ex-equal  !>(request.e)
      !>(`request:http`[%'GET' eligible-url ~[['accept' 'application/json']] ~])
    =/  [first=http-card:renew first-body=@t second=http-card:renew second-body=@t]
      ?:(catalog-first [r catalog e eligible] [e eligible r catalog])
    ;<  early=(list card)  bind:m  (respond:hm first 200 first-body)
    ;<  ~  bind:m  (ex-equal !>((answers 'r1' early)) !>(`(list (each model-catalog:h @t))`~))
    ;<  back=(list card)  bind:m  (respond:hm second 200 second-body)
    (ex-answer 'r1' back expected)
  ;:  weld
    (eval-mare (ex-filtered &))
    (eval-mare (ex-filtered |))
  ==
::  An eligible list that names none of the models lists none.
::
++  test-an-eligible-list-naming-no-listed-model-lists-none
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm (private fixture:hm))
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openrouter'])
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  e=http-card:renew  bind:m  (one (eligibility caz))
  ;<  *  bind:m  (respond:hm e 200 '{"data":[]}')
  ;<  back=(list card)  bind:m  (respond:hm r 200 (rows ~[['vendor/a' 'A']]))
  (ex-answer 'r1' back [%& %models 'openrouter' ~ | &])
::  An eligible list that fails fails the listing, never the unfiltered
::  list, and the provider's list still out is cancelled.
::
++  test-a-failed-eligible-list-fails-the-listing
  =/  ex-failed
    |=  [response=client-response:iris reason=@t]
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (start:hm (private fixture:hm))
    ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openrouter'])
    ;<  r=http-card:renew  bind:m  (one (listings caz))
    ;<  e=http-card:renew  bind:m  (one (eligibility caz))
    ;<  back=(list card)  bind:m  (answer-with:hm e response)
    =/  text  (rap 3 'could not verify zero data retention models (' reason ')' ~)
    ;<  ~  bind:m  (ex-answer 'r1' back [%| (models-failure:command 'openrouter' text)])
    ;<  ~  bind:m  (ex-equal !>((cancels back)) !>(~[wire.r]))
    ;<  late=(list card)  bind:m  (respond:hm r 200 (rows ~[['vendor/a' 'A']]))
    (ex-equal !>((answers 'r1' late)) !>(`(list (each model-catalog:h @t))`~))
  ;:  weld
    (eval-mare (ex-failed (finished:hm 503 '{}') 'HTTP 503'))
    (eval-mare (ex-failed (finished:hm 200 '{"models":[]}') 'unexpected response format'))
  ==
::  A listing that fails while the eligible list is out cancels that read.
::
++  test-a-failed-listing-cancels-the-eligible-read
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm (private fixture:hm))
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openrouter'])
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  e=http-card:renew  bind:m  (one (eligibility caz))
  ;<  back=(list card)  bind:m  (respond:hm r 500 '{}')
  ;<  ~  bind:m
    (ex-answer 'r1' back [%| (models-failure:command 'openrouter' 'HTTP 500')])
  (ex-equal !>((cancels back)) !>(~[wire.e]))
::
::  The sign-in route
::
::  The listing's request through a device sign-in goes out on a wire that
::  names the login and the catalog release; the deadline cancels it there.
::
++  test-a-sign-in-listing-that-times-out-cancels-its-request
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm (keyed:hm (my ~[['openai-device' 'fixture-openai-login']])))
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openai'])
  =/  timers  (deadline caz)
  ?>  ?=([* ~] timers)
  ;<  fetched=(list card)  bind:m  (answer-release:hm caz)
  ;<  r=http-card:renew  bind:m  (one (listings fetched))
  ;<  ~  bind:m  (wait ~s20)
  ;<  back=(list card)  bind:m  (do-arvo i.timers [%behn %wake ~])
  ;<  ~  bind:m
    (ex-answer 'r1' back [%| (models-failure:command 'openai' 'timed out')])
  ;<  ~  bind:m  (ex-equal !>((lien (cancels back) |=(=wire =(wire wire.r)))) !>(&))
  ::  A refusal that comes late sends no fallback request.
  ;<  late=(list card)  bind:m  (respond:hm r 400 '{}')
  ;<  ~  bind:m  (ex-equal !>((requests:hm late)) !>(`(list http-card:renew)`~))
  (ex-equal !>((answers 'r1' late)) !>(`(list (each model-catalog:h @t))`~))
::  A read that a load ended while the catalog release was being looked up
::  sends no listing request when the lookup answers.
::
++  test-a-release-lookup-for-an-ended-read-sends-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm (keyed:hm (my ~[['openai-device' 'fixture-openai-login']])))
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openai'])
  =/  lookups
    (skim (requests:hm caz) |=(r=http-card:renew =(codex-release-url:auth url.request.r)))
  ?>  ?=([* ~] lookups)
  ;<  =vase  bind:m  get-save
  ;<  *  bind:m  (do-load head `vase)
  ;<  back=(list card)  bind:m  (respond:hm i.lookups 200 '{"version":"2.3.4"}')
  (ex-equal !>((catalog:hm back)) !>(`(list http-card:renew)`~))
::
::  Duplicates
::
::  A second request under an id that is waiting crashes its poke, and the
::  first still gets its listing.
::
++  test-a-duplicate-id-leaves-the-original-to-complete
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openrouter'])
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  ~  bind:m  (ex-fail (ask 'r1' ~ [%models 'openrouter']))
  ;<  back=(list card)  bind:m  (respond:hm r 200 (rows ~[['vendor/a' 'A']]))
  (ex-answer 'r1' back [%& %models 'openrouter' ~[(priced 'vendor/a' 'A')] | |])
::
::  The sign-in route's wires
::
++  ask-acp
  |=  [id=@ud method=@t params=json]
  %+  do-acp-frame:hm  id
  %-  en:json:html
  %-  pairs:enjs:format
  :~  ['jsonrpc' %s '2.0']  ['id' (numb:enjs:format id)]
      ['method' %s method]  ['params' params]
  ==
::  A login that changes while the listing is out leaves the request that
::  was sent as the one the deadline cancels.
::
++  test-a-login-change-mid-request-cancels-the-request-that-was-sent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm (keyed:hm (my ~[['openai-device' 'fixture-openai-login']])))
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openai'])
  =/  timers  (deadline caz)
  ?>  ?=([* ~] timers)
  ;<  fetched=(list card)  bind:m  (answer-release:hm caz)
  ;<  r=http-card:renew  bind:m  (one (listings fetched))
  ;<  *  bind:m
    %^  ask-acp  7  'harness/credential/set'
    (pairs:enjs:format ~[['provider' %s 'openai-device'] ['key' %s 'fixture-other-login']])
  ;<  ~  bind:m  (wait ~s20)
  ;<  back=(list card)  bind:m  (do-arvo i.timers [%behn %wake ~])
  (ex-equal !>((cancels back)) !>(~[wire.r]))
::  With the release cached, a listing goes out on the versioned wire alone,
::  and its timeout cancels that wire and no other.
::
++  test-a-sign-in-timeout-cancels-only-the-wire-it-used
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm (keyed:hm (my ~[['openai-device' 'fixture-openai-login']])))
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openai'])
  ;<  fetched=(list card)  bind:m  (answer-release:hm caz)
  ;<  r=http-card:renew  bind:m  (one (listings fetched))
  ;<  *  bind:m  (respond:hm r 200 '{"models":[{"slug":"gpt-a"}]}')
  ;<  caz=(list card)  bind:m  (ask 'r2' ~ [%models 'openai'])
  =/  timers  (deadline caz)
  ?>  ?=([* ~] timers)
  ;<  r2=http-card:renew  bind:m  (one (listings caz))
  ;<  ~  bind:m  (ex-equal !>(url.request.r2) !>(published-catalog:hm))
  ;<  ~  bind:m  (wait ~s20)
  ;<  back=(list card)  bind:m  (do-arvo i.timers [%behn %wake ~])
  (ex-equal !>((cancels back)) !>(~[wire.r2]))
::  A version rejection for a read still waiting falls back to the bundled
::  release, and the fallback's answer is the listing.
::
++  test-a-sign-in-fallback-delivers-the-listing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm (keyed:hm (my ~[['openai-device' 'fixture-openai-login']])))
  ;<  caz=(list card)  bind:m  (ask 'r1' ~ [%models 'openai'])
  ;<  fetched=(list card)  bind:m  (answer-release:hm caz)
  ;<  r=http-card:renew  bind:m  (one (listings fetched))
  ;<  retried=(list card)  bind:m  (respond:hm r 400 '{"error":"invalid client_version"}')
  ;<  ~  bind:m  (ex-equal !>((answers 'r1' retried)) !>(`(list (each model-catalog:h @t))`~))
  ;<  f=http-card:renew  bind:m  (one (listings retried))
  ;<  ~  bind:m  (ex-equal !>(url.request.f) !>(device-models:auth))
  ;<  back=(list card)  bind:m  (respond:hm f 200 '{"models":[{"slug":"gpt-b"}]}')
  (ex-answer 'r1' back [%& %models 'openai' ~[['gpt-b' '' ~]] | |])
::
::  Completions
::
::  /models offers the providers a %providers read lists, at once; with
::  no session, those the defaults allow.
::
++  test-completion-providers
  ;:  weld
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (start:hm fixture:hm)
    ;<  caz=(list card)  bind:m  (do-watch /completions/local/models/1)
    ;<  ~  bind:m  (ex-equal !>((requests:hm caz)) !>(`(list http-card:renew)`~))
    (ex-values /completions/local/models/1 caz (words ~[['openai' ''] ['openrouter' '']]))
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    ;<  ~  bind:m  (start:hm (private fixture:hm))
    ;<  caz=(list card)  bind:m  (do-watch /completions/fresh/models/1)
    (ex-values /completions/fresh/models/1 caz (words ~[['openrouter' '']]))
  ==
::  A path that names no argument, an argument that is not live, a hand
::  command's argument, or no index is refused.
::
++  test-completion-refusals
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  ~  bind:m  (ex-fail (do-watch /completions/local/mystery/1))
  ;<  ~  bind:m  (ex-fail (do-watch /completions/local/models/3))
  ;<  ~  bind:m  (ex-fail (do-watch /completions/local/models/2))
  ;<  ~  bind:m  (ex-fail (do-watch /completions/local/allow/1))
  (ex-fail (do-watch /completions/local/models))
::  Memory known in 'room' and ~bus's DM, and one 'room' forgot.
::
++  remembered
  ^-  state:mt
  =/  in-room=source:mt  ['room' 0v1 1 t0:hm '~lux']
  =/  in-dm=source:mt  ['dm' 0v2 1 t0:hm '~bus']
  =/  db
    db:(command:api everything:mem *state:mt in-room [%remember 'standup' 'Standup\0ais at nine.'])
  =.  db  db:(command:api everything:mem db in-dm [%remember 'secret' 'Bus only.'])
  =.  db  db:(command:api everything:mem db in-room [%remember 'gone' 'Old.'])
  db:(command:api everything:mem db in-room [%forget 'gone'])
::  /forget offers the names the conversation sees, with their text on
::  one line; a session the head does not have sees none here.
::
++  test-completion-memory
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture:hm
  =.  knowledge.saved  remembered
  ;<  ~  bind:m  (start:hm saved)
  ;<  caz=(list card)  bind:m  (do-watch /completions/room/forget/1)
  ;<  ~  bind:m
    (ex-values /completions/room/forget/1 caz (words ~[['standup' 'Standup is at nine.']]))
  ;<  caz=(list card)  bind:m  (do-watch /completions/fresh/forget/1)
  (ex-values /completions/fresh/forget/1 caz [%& ~])
::  /model offers the models of the session's provider when its list
::  returns, on the completion path and not on /model-catalogs, each as
::  <provider>/<id> so that a vendor in an OpenRouter id is no provider.
::
++  test-completion-models
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =path  /completions/local/model/1
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  caz=(list card)  bind:m  (do-watch path)
  ;<  ~  bind:m  (ex-equal !>((values path caz)) !>(`(list (each completions:hc @t))`~))
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  ~  bind:m  (ex-equal !>(url.request.r) !>(router-catalog))
  ;<  back=(list card)  bind:m
    (respond:hm r 200 (rows ~[['vendor/zeta' 'Zeta'] ['vendor/alpha' 'Alpha']]))
  ;<  ~  bind:m
    %^  ex-values  path  back
    (words ~[['openrouter/vendor/zeta' 'Zeta'] ['openrouter/vendor/alpha' 'Alpha']])
  %+  ex-equal
    !>((lien back |=(=card ?=([%give %fact [[%model-catalogs *] ~] *] card))))
  !>(|)
::  A second watch while the listing is out sends nothing and is answered
::  with the first.
::
++  test-completion-join
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =path  /completions/local/model/1
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  caz=(list card)  bind:m  (do-watch path)
  ;<  r=http-card:renew  bind:m  (one (listings caz))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    =/  first  [%test-sub (scot %p ~zod) path]~
    b(sup (~(put by (~(del by sup.b) first)) ~[/first] [~zod path]))
  ;<  joined=(list card)  bind:m  (do-watch path)
  ;<  ~  bind:m  (ex-equal !>((requests:hm joined)) !>(`(list http-card:renew)`~))
  ;<  ~  bind:m  (ex-equal !>((values path joined)) !>(`(list (each completions:hc @t))`~))
  ;<  back=(list card)  bind:m  (respond:hm r 200 (rows ~[['vendor/a' 'A']]))
  (ex-values path back (words ~[['openrouter/vendor/a' 'A']]))
::  A listing the catalog refuses, at once or when it fails, is a reason.
::
++  test-completion-model-refused
  ;:  weld
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    =/  =path  /completions/local/model/1
    ;<  ~  bind:m  (start:hm (keyed:hm ~))
    ;<  caz=(list card)  bind:m  (do-watch path)
    ;<  ~  bind:m  (ex-equal !>((requests:hm caz)) !>(`(list http-card:renew)`~))
    (ex-values path caz [%| (models-not-connected:command 'openrouter')])
  ::
    %-  eval-mare
    =/  m  (mare ,~)
    ^-  form:m
    =/  =path  /completions/local/model/1
    ;<  ~  bind:m  (start:hm fixture:hm)
    ;<  caz=(list card)  bind:m  (do-watch path)
    ;<  r=http-card:renew  bind:m  (one (listings caz))
    ;<  back=(list card)  bind:m  (respond:hm r 500 '{}')
    (ex-values path back [%| (models-failure:command 'openrouter' 'HTTP 500')])
  ==
::  A load drops the listing and kicks its completion watcher.
::
++  test-completion-load-kicks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  =path  /completions/local/model/1
  ;<  ~  bind:m  (start:hm fixture:hm)
  ;<  *  bind:m  (do-watch path)
  ;<  =vase  bind:m  get-save
  ;<  loaded=(list card)  bind:m  (do-load head `vase)
  %+  ex-equal
    !>((lien loaded |=(=card =(card [%give %kick ~[path] ~]))))
  !>(&)
--
