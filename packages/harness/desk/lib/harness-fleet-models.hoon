::  one owner watch per editor. never forward foreign catalog metadata.
/-  h=harness
/+  hosted=harness-hosted-auth, auth=harness-auth, j=harness-workspace-json,
    policy=harness-defaults, context=harness-model-context,
    providers=harness-fleet-providers, hp=harness-provider
|%
+$  cache  (map @t [login=@uvH expires=@da choices=(list json)])
++  remember
  |=  [prior=cache slot=@t keys=(map @t @t) now=@da choices=(list json)]
  ^-  cache
  ?~  choices  prior
  ?.  (supported:providers slot)  prior
  (~(put by prior) slot [(identity:context keys slot) (add now ~m5) choices])
++  cached
  |=  [saved=cache slot=@t keys=(map @t @t) now=@da]
  ^-  (list json)
  ?~  entry=(~(get by saved) slot)  ~
  ?.  (lth now expires.u.entry)  ~
  ?.  =(login.u.entry (identity:context keys slot))  ~
  choices.u.entry
::  renewal can rotate tokens during a lookup. require the same account
::  or, if no account id is known, the same login.
++  account
  |=  [keys=(map @t @t) slot=@t]
  ^-  @ta
  =/  sub  (subscription:providers slot)
  ?~  sub  (scot %uv (identity:context keys slot))
  =/  id  (key:auth keys (cat 3 u.sub '-account'))
  (scot %uv ?:(=('' id) (identity:hosted keys u.sub) (sham id)))
++  watch
  |=  [request=@ta slot=@t]
  ^-  path
  ?:  =('openai-device' slot)  /v1/bots/models/[request]
  /v1/bots/models/[slot]/[request]
::  vere reports a truncated HTTP response as a 504 without a body.
++  retry
  |=  [now=@da =wire response=client-response:iris]
  ^-  (unit card:agent:gall)
  ?.  ?=([%models %picker @ @ @ *] wire)  ~
  ?.  ?=([%finished [@ ~] ~] response)  ~
  ?.  =(504 status-code.response-header.response)  ~
  =/  attempts  t.t.t.t.t.wire
  ?.  ?=(?(~ [%once ~]) attempts)  ~
  =/  next=^wire  [%models %picker i.t.t.wire i.t.t.t.wire i.t.t.t.t.wire ?:(=(~ attempts) %once %twice) ~]
  `[%pass next %arvo %b %wait (add now ?:(=(~ attempts) ~s1 ~s2))]
++  catalog
  |=  [slot=@t response=client-response:iris]
  (project slot (catalog-body:context response))
++  project
  |=  [slot=@t body=(unit json)]
  ^-  (list json)
  ?~  body  ~
  ?.  (supported:providers slot)  ~
  =/  rows  (get:j u.body ?:(=('openai-device' slot) 'models' 'data'))
  ?.  ?=([~ %a *] rows)  ~
  %+  murn  (scag 1.024 p.u.rows)
  |=  row=json
  ^-  (unit json)
  =/  item  (mole |.((project-row slot row)))
  ?~  item  ~
  ?~  u.item  ~
  ?.  (valid:providers (string:j u.u.item 'id'))  ~
  ?:  (gth (met 3 (string:j u.u.item 'name')) 256)  ~
  u.item
++  project-row
  |=  [slot=@t row=json]
  ^-  (unit json)
  =/  visibility  (fall (optional:j row 'visibility') 'list')
  ?.  =('list' visibility)  ~
  ?^  provider=(subscription:providers slot)  (subscription-model:hosted u.provider row)
  ?.  (language-model:hp row)  ~
  =/  id  (string:j row 'id')
  ::  the public api lists speech, embedding and image services alongside chat
  ?:  ?&  |(=('openai' slot) =('xai' slot))
          %+  lien
            ^-  (list @t)
            :~  'embedding'  'transcribe'  'whisper'  'tts-'  'moderation'
                'dall-e'  'image'  'video'  'realtime'  'audio'  'sora-'
                'davinci-'  'babbage-'  'search-preview'
            ==
          |=(part=@t ?=(^ (find (trip part) (trip id))))
      ==
    ~
  =/  arch  (get:j row 'architecture')
  =/  outputs  ?~(arch ~ (get:j u.arch 'output_modalities'))
  ?:  &(?=([~ %a *] outputs) !(lien p.u.outputs |=(v=json =(v [%s 'text']))))  ~
  =/  name  (fall (optional:j row 'display_name') (fall (optional:j row 'name') id))
  `(pairs:enjs:format ~[['id' %s id] ['name' %s name]])
++  reply
  |=  [owner=@p cfg=config:h request=@ta slot=@t connected=? models=(list json)]
  ^-  card:agent:gall
  =/  status=@t  ?.(connected 'disconnected' ?:(=(~ models) 'unavailable' 'ready'))
  =/  initial=@t
    ?:  =(slot (credential-for-config:auth cfg))  model.cfg
    ?:  =('openai-device' slot)  model:builtin-config:policy
    ''
  =/  result=json
    %-  pairs:enjs:format
    :~  ['owner' %s (scot %p owner)]
        ['provider' %s slot]
        ['defaultModel' %s initial]
        ['status' %s status]
        ['models' %a ?:(connected models ~)]
    ==
  [%give %fact ~[(watch request slot)] %json !>(result)]
--
