::  +start connects an empty planet slot. selecting a model never updates
::  credentials and starting a connection never changes an engine's route.
/-  h=harness, hosted=harness-hosted
/+  providers=harness-fleet-providers, auth=harness-auth, login=harness-hosted-auth,
    context=harness-model-context, j=harness-workspace-json
|%
+$  checks  (map @t [id=@ta expires=@da token=@t])
+$  result  [db=state:hosted tests=checks cards=(list card:agent:gall)]
++  request-id
  |=  id=@t
  ?&  =('bot-' (end [3 4] id))
      (lte (met 3 id) 64)
      (gth (met 3 id) 12)
      %+  levy  (trip id)
      |=  c=@
      |(=(c '-') &((gte c 'a') (lte c 'z')) &((gte c '0') (lte c '9')))
  ==
++  start
  |=  [db=state:hosted tests=checks keys=(map @t @t) args=json now=@da]
  ^-  result
  =/  slot  (string:j args 'provider')
  =/  id=@ta  `@ta`(string:j args 'id')
  ?>  &((request-id id) (supported:providers slot) =('' (key:auth keys slot)))
  =/  secret  (fall (optional:j args 'secret') '')
  ?>  ?&  (lte (met 3 secret) 8.192)
          (levy (trip secret) |=(c=@ &((gth c 32) (lth c 127))))
      ==
  ?>  !=('anthropic-device' slot)
  ::  A distinct, local-only pairing key, never a Claude token.
  =/  local  =('tlon-local-' (end [3 11] secret))
  ?>  =(local =('claude-code' slot))
  ?>  !=('sk-ant-oat01-' (end [3 13] secret))
  ?>  |(!local =(75 (met 3 secret)))
  =/  provider  (subscription:providers slot)
  ?^  provider
    ?>  =('' secret)
    =/  init  (pairs:enjs:format ~[['provider' %s u.provider] ['requestId' %s id]])
    =/  started  (run:login db keys 'start' init now)
    ?>  (lth (number:j response.started 'status' 500) 300)
    [db.started tests cards.started]
  ::  verify only at the provider's own endpoint. a public openrouter
  ::  catalog does not establish that an api key is valid.
  ?>  &(!=('' secret) |(!=('openai' slot) !(jwt-shaped:auth secret)))
  =/  cfg  (choose:providers *config:h ~ slot 'verify' |)
  =/  endpoint=@t
    ?:  =('openrouter' slot)  'https://openrouter.ai/api/v1/key'
    (need (endpoint:context slot))
  =/  headers  (request-headers:auth ~ cfg secret)
  =/  dest=wire  /bot-key/[slot]/[id]
  =/  expires  (add now ~s30)
  :+  db  (~(put by tests) slot [id expires secret])
  :~  [%pass dest %arvo %i %request [%'GET' endpoint [['accept' 'application/json'] headers] ~] [0 0]]
      [%pass dest %arvo %b %wait expires]
  ==
++  receive
  |=  $:  tests=checks  keys=(map @t @t)  slot=@t  id=@ta
          now=@da  sign=sign-arvo
      ==
  ^-  [checks (map @t @t)]
  =/  attempt  (~(get by tests) slot)
  ?~  attempt  [tests keys]
  ?.  =(id id.u.attempt)  [tests keys]
  ?:  ?=([%iris %http-response %progress *] sign)  [tests keys]
  =.  tests  (~(del by tests) slot)
  ?.  ?&  ?=([%iris %http-response %finished *] sign)
          (lth now expires.u.attempt)
          =('' (key:auth keys slot))
      ==
    [tests keys]
  =/  body  (catalog-body:context client-response.sign)
  ?~  body  [tests keys]
  =/  data  (get:j u.body 'data')
  ?.  ?:(=('openrouter' slot) ?=([~ %o *] data) ?=([~ %a *] data))  [tests keys]
  [tests (put-key:auth keys slot token.u.attempt)]
++  status
  |=  $:  owner=@p  db=state:hosted  tests=checks  keys=(map @t @t)
          slot=@t  id=@ta  now=@da
      ==
  ^-  json
  ?>  &((supported:providers slot) (request-id id))
  =/  connected  !=('' (key:auth keys slot))
  =/  pending  (~(get by tests) slot)
  =/  active  &(?=(^ pending) =(id id.u.pending) (lth now expires.u.pending))
  =/  flow  (~(get by flows.db) id)
  =/  visible=json
    ?:  connected  ~
    ?~  flow  ~
    ?.  &(=(slot (slot:login provider.u.flow)) (lth now expires.u.flow))  ~
    (public-flow:login id u.flow now)
  =/  phase=@t
    ?:  connected  'complete'
    ?:  active  'authenticating'
    ?~  visible  'error'
    (string:j visible 'status')
  =/  browser  =('awaiting_browser' phase)
  %-  pairs:enjs:format
  :~  ['owner' %s (scot %p owner)]
      ['provider' %s slot]
      ['id' %s id]
      ['status' %s phase]
      ['code' %s ?:(browser (string:j visible 'userCode') '')]
      ['url' %s ?:(browser (string:j visible 'verificationUrl') '')]
  ==
--
