::  Saved headers and provider credentials through harness_admin, by the
::  full head: the model asks for the call, the head dispatches it, and its
::  result completes the call as the model receives it.
/-  h=harness, ac=acp, *harness-store, renew=harness-oauth
/+  *test-agent, policy=harness-defaults, hl=harness, hj=harness-json,
    corpus-json=harness-corpus-json, peer-policy=harness-peer-policy,
    j=harness-provider-wire, auth=harness-auth, admin=harness-admin,
    command=harness-command
/=  head  /app/harness
|%
++  saved-defaults  'http://127.0.0.1:11434/v1/chat/completions'
++  saved-session  'http://192.168.1.20:8000/v1/chat/completions'
++  saved-compaction  'http://127.0.0.1:9001/v1/chat/completions'
++  saved-lcm  'http://127.0.0.1:9002/v1/chat/completions'
++  saved-peer  'http://127.0.0.1:9003/v1/chat/completions'
++  saved-mcp  'http://127.0.0.1:7000/mcp'
++  provider-model  'https://openrouter.ai/api/v1/chat/completions'
::  Each place holds header values of its own. The defaults repeat a name,
::  and the two summary models share one with different values.
::
++  defaults-headers
  ^-  (list [@t @t])
  :~  ['x-repeat' 'hv-defaults-first']
      ['x-repeat' 'hv-defaults-second']
      ['x-defaults' 'hv-defaults-third']
  ==
++  session-headers  `(list [@t @t])`~[['x-session' 'hv-session']]
++  mcp-headers  `(list [@t @t])`~[['x-mcp' 'hv-mcp']]
++  peer-headers  `(list [@t @t])`~[['x-peer' 'hv-peer']]
++  compaction-headers  `(list [@t @t])`~[['x-summary' 'hv-compaction']]
++  lcm-headers  `(list [@t @t])`~[['x-summary' 'hv-lcm']]
++  header-values
  ^-  (list @t)
  %+  turn
    ;:  weld
      defaults-headers  session-headers  mcp-headers
      peer-headers  compaction-headers  lcm-headers
    ==
  |=([name=@t value=@t] value)
::
++  fixture
  ^-  current-state
  =/  saved=current-state  *current-state
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(model 'local', system '')
  %=  saved
    defaults  cfg(url saved-defaults, headers defaults-headers)
    local-mcp-seen  1
    peers  (my ~[[~nec *peer-grant:h]])
    peer-base  `cfg(url saved-peer, headers peer-headers, tools ~)
  ::
      summary-models
    :-  `cfg(url saved-compaction, headers compaction-headers)
    `cfg(url saved-lcm, headers lcm-headers)
  ::
      sessions
    %-  my
    :~  ['s' [~[[%config-replaced (pin:hl cfg(url saved-session, headers session-headers))]] 0]]
    ==
  ::
      mcp-servers
    %-  my
    :~  ['local-tools' ['Local tools' saved-mcp mcp-headers &]]
        ['docs' ['Docs' 'https://mcp.example.com/mcp' ~ &]]
    ==
  ::
      provider-keys
    %-  my
    :~  ['openrouter' 'k-openrouter']  ['openai' 'k-openai']
        ['openai-device' 'k-openai-device']  ['openai-refresh' 'k-refresh']
        ['openai-account' 'k-account']  ['custom' 'k-custom']
    ==
  ==
::  Load .saved as ~zod; every scry answers %.n.
::
++  setup
  |=  saved=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.12.11)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::  .method with .params as a harness_admin call from conversation 'admin',
::  on .saved. Produces the completed tool result, the state after it, the
::  cards the call emitted and the state before it.
::
++  admin-call
  |=  [saved=current-state method=@t params=json]
  =/  m  (mare ,[body=@t after=current-state sent=(list card) before=current-state])
  ^-  form:m
  ;<  ~  bind:m  (setup saved)
  (admin-call-loaded method params)
::  The same call on the state already loaded.
::
++  admin-call-loaded
  |=  [method=@t params=json]
  =/  m  (mare ,[body=@t after=current-state sent=(list card) before=current-state])
  ^-  form:m
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(url provider-model)
  ;<  *  bind:m  (do-poke %harness-action-1 !>(`action:h`[%new 'admin' (pin:hl cfg)]))
  ;<  asked=(list card)  bind:m
    (do-poke %harness-action !>(`action:h`[%send 'admin' 'Change the settings.']))
  =/  args
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['method' %s method]
        ['params' %s (en:json:html params)]
    ==
  ;<  called=(list card)  bind:m
    (do-arvo (snag 0 (model-wires asked)) (answer 'call' 'harness_admin' args))
  ;<  before=current-state  bind:m  get-state
  ;<  sent=(list card)  bind:m
    (do-poke %harness-effect (snag 0 (self-pokes called %harness-effect)))
  ::  The call's result is the frame with its request id; a prompt's
  ::  notifications come first.
  =/  results
    %+  skim  (self-pokes sent %harness-admin-result)
    |=  =vase
    =/  frame  (de:json:html +:!<([@t @t] vase))
    &(?=(^ frame) =(`[%s 'admin-result'] (get:j u.frame 'id')))
  ;<  *  bind:m  (do-poke %harness-admin-result (snag 0 results))
  ;<  after=current-state  bind:m  get-state
  =/  done  (completions after 'admin' 'call')
  ?>  ?=([@ ~] done)
  (pure:m i.done after sent before)
::  The same call from the owner's client, on .saved: its JSON-RPC response,
::  the state after it and the cards it emitted.
::
++  owner-call
  |=  [saved=current-state method=@t params=json]
  =/  m  (mare ,[reply=json after=current-state sent=(list card)])
  ^-  form:m
  ;<  ~  bind:m  (setup saved)
  (owner-call-loaded method params)
::  The same call on the state already loaded.
::
++  owner-call-loaded
  |=  [method=@t params=json]
  =/  m  (mare ,[reply=json after=current-state sent=(list card)])
  ^-  form:m
  ;<  b=bowl  bind:m  get-bowl
  =/  frame
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['jsonrpc' %s '2.0']  ['id' %n '1']
        ['method' %s method]  ['params' params]
    ==
  =/  =update:v1:ac  [%messages 'owner' %agent ~[[1 now.b frame]]]
  ;<  caz=(list card)  bind:m
    (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
  ;<  after=current-state  bind:m  get-state
  (pure:m (response caz) after caz)
::  The JSON-RPC response to the owner among .cards.
::
++  response
  |=  cards=(list card)
  ^-  json
  ?~  cards  !!
  =/  card  i.cards
  ?.  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)
    $(cards t.cards)
  =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
  =/  action  !<(action:v1:ac data)
  ?>  ?=(%send -.action)
  (need (de:json:html payload.action))
::  Wires of the provider requests among .cards.
::
++  model-wires
  |=  cards=(list card)
  ^-  (list wire)
  %+  murn  cards
  |=  c=card
  ^-  (unit wire)
  ?.  ?=([%pass [%llm *] %arvo %i %request *] c)  ~
  `p.c
::  Vases of the pokes with .mark the head sends itself among .cards.
::
++  self-pokes
  |=  [cards=(list card) mark=@tas]
  ^-  (list vase)
  %+  murn  cards
  |=  c=card
  ^-  (unit vase)
  ?.  ?=([%pass * %agent * %poke @ *] c)  ~
  ?.  =(mark p.cage.task.q.c)  ~
  `q.cage.task.q.c
::  A chat completion that asks for one tool call.
::
++  answer
  |=  [id=@t name=@t args=@t]
  ^-  sign-arvo
  =/  call
    %-  pairs:enjs:format
    :~  ['id' %s id]  ['type' %s 'function']
        ['function' (pairs:enjs:format ~[['name' %s name] ['arguments' %s args]])]
    ==
  =/  message
    %-  pairs:enjs:format
    ~[['role' %s 'assistant'] ['content' %s ''] ['tool_calls' %a ~[call]]]
  =/  body
    %-  en:json:html
    %-  pairs:enjs:format
    :~  :+  'choices'  %a
        ~[(pairs:enjs:format ~[['message' message] ['finish_reason' %s 'tool_calls']])]
    ==
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
::  Bodies of .call-id's completions in .sid's log.
::
++  completions
  |=  [saved=current-state sid=@t call-id=@t]
  ^-  (list @t)
  %+  murn  log:(~(got by sessions.saved) sid)
  |=  =event:h
  ^-  (unit @t)
  ?.  &(?=(%tool-completed -.event) =(call-id call-id.event))  ~
  `body.event
::  The result of a completed call, which must not be an error.
::
++  result
  |=  body=@t
  ^-  json
  =/  reply  (need (de:json:html body))
  ?>  ?=(~ (get:j reply 'error'))
  (need (get:j reply 'result'))
::  Entries of every headers array in .value.
::
++  header-entries
  |=  value=json
  ^-  (list json)
  ?+  value  ~
    [%a *]  (zing (turn p.value header-entries))
  ::
      [%o *]
    %-  zing
    %+  turn  ~(tap by p.value)
    |=  [key=@t item=json]
    ^-  (list json)
    ?:  &(=('headers' key) ?=([%a *] item))  p.item
    (header-entries item)
  ==
::  .body holds no saved header value, and its headers are .names, each
::  with set true and no value.
::
++  ex-withheld
  |=  [body=@t names=(list @t)]
  =/  m  (mare ,~)
  ^-  form:m
  =/  text  (trip body)
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim header-values |=(value=@t ?=(^ (find (trip value) text)))))
    !>(`(list @t)`~)
  =/  entries  (header-entries (result body))
  ;<  ~  bind:m
    %+  ex-equal
      !>((sort (turn entries |=(entry=json (str:j entry 'name'))) aor))
    !>((sort names aor))
  %+  ex-equal
    !>  %+  levy  entries
        |=  entry=json
        ?&  ?=([%o *] entry)
            =((sy ~['name' 'set']) ~(key by p.entry))
            =(`[%b &] (~(get by p.entry) 'set'))
        ==
  !>(&)
::  A config:h as the configure methods read it, with an empty key.
::
++  config-params
  |=  =config:h
  ^-  json
  =/  raw  (config-json:hj config)
  ?>  ?=(%o -.raw)
  [%o (~(put by p.raw) 'key' [%s ''])]
::  The peer settings revision the owner's client reads from .saved.
::
++  peer-revision
  |=  saved=current-state
  =/  m  (mare ,@t)
  ^-  form:m
  ;<  [reply=json *]  bind:m  (owner-call saved 'harness/peers' [%o ~])
  (pure:m (str:j (need (get:j reply 'result')) 'revision'))
::
++  peer-params
  |=  [revision=@t config=json]
  ^-  json
  %-  pairs:enjs:format
  :~  ['revision' %s revision]
      ['grants' %a (turn ~(tap by peers:fixture) grant-json:peer-policy)]
      ['config' config]
  ==
::
::  The error message of a completed call, or ~.
::
++  error-message
  |=  body=@t
  ^-  (unit @t)
  =/  error  (get:j (need (de:json:html body)) 'error')
  ?~  error  ~
  =/  message  (get:j u.error 'message')
  ?.  ?=([~ %s *] message)  ~
  `p.u.message
++  header-refusal
  %+  rap  3
  :~  'Through harness_admin a header sent without a value keeps its saved value, '
      'which needs a saved header of that name and an unchanged URL; '
      'send the value or leave the header out'
  ==
::  The saved headers of every place.
::
++  saved-headers
  |=  s=current-state
  :*  headers.defaults.s
      =/  own  config:(play:hl log:(~(got by sessions.s) 's'))
      ?~(model.own ~ headers.u.model.own)
      (turn ~(tap by mcp-servers.s) |=([id=@t server=mcp-server:h] [id headers.server]))
      ?~(peer-base.s ~ headers.u.peer-base.s)
      ?~(compaction.summary-models.s ~ headers.u.compaction.summary-models.s)
      ?~(lcm.summary-models.s ~ headers.u.lcm.summary-models.s)
  ==
::  The saved settings the configure methods write.
::
++  settings
  |=  s=current-state
  :*  (~(got by sessions.s) 's')  defaults.s  provider-keys.s  summary-models.s
      peers.s  peer-base.s  peer-limits.s  mcp-servers.s
  ==
++  test-empty-skill-list-explains-built-ins-only-to-the-model
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [body=@t *]  bind:m  (admin-call fixture 'harness/skills' [%o ~])
  =/  frame  (need (de:json:html body))
  ;<  ~  bind:m  (ex-equal !>((result body)) !>([%a ~]))
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find "read_skill" (trip (str:j frame 'note'))))) !>(&))
  ;<  [reply=json *]  bind:m  (owner-call fixture 'harness/skills' [%o ~])
  (ex-equal !>([(get:j reply 'result') (get:j reply 'note')]) !>([`[%a ~] ~]))
::
::  .method with .params, read back from a result as the tool returned it.
::
++  reread
  |=  [method=@t params=json]
  =/  m  (mare ,json)
  ^-  form:m
  ;<  [body=@t *]  bind:m  (admin-call fixture method params)
  (pure:m (result body))
::  .method with .params is accepted, and the state after it.
::
++  accepted
  |=  [method=@t params=json]
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  [body=@t after=current-state *]  bind:m  (admin-call fixture method params)
  ;<  ~  bind:m  (ex-equal !>((error-message body)) !>(~))
  (pure:m after)
::  Each call is refused with .message and changes no saved setting.
::
++  refused
  |=  [calls=(list [method=@t params=json]) message=@t]
  =/  m  (mare ,~)
  ^-  form:m
  |-
  ^-  form:m
  ?~  calls  (pure:m ~)
  ;<  [body=@t after=current-state *]  bind:m  (admin-call fixture i.calls)
  ;<  ~  bind:m  (ex-equal !>((error-message body)) !>(`message))
  ;<  ~  bind:m  (ex-equal !>((settings after)) !>((settings fixture)))
  $(calls t.calls)
::  A configuration with .url and .headers, each given as [name value]
::  or, with no value, as [name ~].
::
++  edited
  |=  [config=json url=(unit @t) headers=(list [@t (unit @t)])]
  ^-  json
  ?>  ?=([%o *] config)
  =/  entries
    %+  turn  headers
    |=  [name=@t value=(unit @t)]
    ^-  json
    %-  pairs:enjs:format
    ?~  value  ~[['name' %s name]]
    ~[['name' %s name] ['value' %s u.value]]
  =/  edited  (~(put by p.config) 'headers' [%a entries])
  [%o ?~(url edited (~(put by edited) 'url' [%s u.url]))]
::
::  The provider credentials and logins.
::
++  credentials
  |=  s=current-state
  [provider-keys.s api-key.s hosted.s]
::  The same with the renewal state of the logins.
::
++  logins
  |=  s=current-state
  [(credentials s) openai-auth.s xai-auth.s]
::  HTTP requests among .cards.
::
++  requests
  |=  cards=(list card)
  ^-  (list http-card:renew)
  %+  murn  cards
  |=  c=card
  ^-  (unit http-card:renew)
  ?.  ?=([%pass * %arvo %i %request *] c)  ~
  `c
::
++  test-an-admin-read-lists-header-names-without-values
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  ;<  revision=@t  bind:m  (peer-revision saved)
  =/  session-config=json
    %-  pairs:enjs:format
    :~  ['url' %s saved-session]  ['model' %s 'local']
        ['headers' (headers-json:hj session-headers)]
        ['max-context' (numb:enjs:format 64.000)]  ['tools' %a ~]
    ==
  =/  calls=(list [method=@t params=json names=(list @t)])
    :~  ['harness/defaults' [%o ~] ~['x-repeat' 'x-repeat' 'x-defaults']]
      ::
        :+  'harness/defaults/configure'
          (frond:enjs:format 'config' (config-params defaults.saved))
        ~['x-repeat' 'x-repeat' 'x-defaults']
      ::
        ['harness/mcp/servers' [%o ~] ~['x-mcp']]
      ::
        :+  'harness/mcp/configure'
          %+  frond:enjs:format  'servers'
          [%a (turn ~(tap by mcp-servers.saved) mcp-server-json:hj)]
        ~['x-mcp']
      ::
        :+  'harness/session/config'
          (frond:enjs:format 'sessionId' [%s 's'])
        ~['x-session']
      ::
        :+  'harness/session/configure'
          %-  pairs:enjs:format
          ~[['sessionId' %s 's'] ['config' session-config]]
        ~['x-session']
      ::
        :+  'harness/session/use-default-model'
          (frond:enjs:format 'sessionId' [%s 's'])
        ~
      ::
        ['harness/summary-models' [%o ~] ~['x-summary' 'x-summary']]
      ::
        :+  'harness/summary-models/configure'
          (frond:enjs:format 'models' (models-json:corpus-json summary-models.saved))
        ~['x-summary' 'x-summary']
      ::
        ['harness/peers' [%o ~] ~['x-peer']]
      ::
        :+  'harness/peers/configure'
          (peer-params revision (config-params (need peer-base.saved)))
        ~['x-peer']
      ::
        :+  'harness/peers/reset'
          (pairs:enjs:format ~[['ship' %s '~nec'] ['revision' %s revision]])
        ~['x-peer']
    ==
  |-
  ^-  form:m
  ?^  calls
    ;<  [body=@t *]  bind:m  (admin-call saved [method params]:i.calls)
    ;<  ~  bind:m  (ex-withheld body names.i.calls)
    $(calls t.calls)
  ::  The owner's client reads the values.
  =/  reads=(list [method=@t params=json])
    :~  ['harness/defaults' [%o ~]]
        ['harness/mcp/servers' [%o ~]]
        ['harness/session/config' (frond:enjs:format 'sessionId' [%s 's'])]
        ['harness/summary-models' [%o ~]]
        ['harness/peers' [%o ~]]
    ==
  =|  shown=(list @t)
  |-
  ^-  form:m
  ?^  reads
    ;<  [reply=json *]  bind:m  (owner-call saved [method params]:i.reads)
    =/  text  (trip (en:json:html reply))
    %=  $
      reads  t.reads
      shown  (weld shown (skim header-values |=(value=@t ?=(^ (find (trip value) text)))))
    ==
  (ex-equal !>((sort shown aor)) !>((sort header-values aor)))
::
++  test-an-admin-edit-without-a-value-keeps-the-saved-header
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  expected  (saved-headers fixture)
  ::  Each place's settings, sent back as the tool read them.
  ::  harness/defaults returns no key.
  ;<  read=json  bind:m  (reread 'harness/defaults' [%o ~])
  ;<  after=current-state  bind:m
    (accepted 'harness/defaults/configure' (frond:enjs:format 'config' read))
  ;<  ~  bind:m  (ex-equal !>((saved-headers after)) !>(expected))
  =/  sid  (frond:enjs:format 'sessionId' [%s 's'])
  ;<  session=json  bind:m  (reread 'harness/session/config' sid)
  ;<  after=current-state  bind:m
    %+  accepted  'harness/session/configure'
    (pairs:enjs:format ~[['sessionId' %s 's'] ['config' session]])
  ;<  ~  bind:m  (ex-equal !>((saved-headers after)) !>(expected))
  ;<  servers=json  bind:m  (reread 'harness/mcp/servers' [%o ~])
  ;<  after=current-state  bind:m
    (accepted 'harness/mcp/configure' (frond:enjs:format 'servers' servers))
  ;<  ~  bind:m  (ex-equal !>((saved-headers after)) !>(expected))
  ;<  models=json  bind:m  (reread 'harness/summary-models' [%o ~])
  ;<  after=current-state  bind:m
    (accepted 'harness/summary-models/configure' (frond:enjs:format 'models' models))
  ;<  ~  bind:m  (ex-equal !>((saved-headers after)) !>(expected))
  ;<  peers=json  bind:m  (reread 'harness/peers' [%o ~])
  =/  field  |=(key=@t (need (get:j peers key)))
  ;<  after=current-state  bind:m
    %+  accepted  'harness/peers/configure'
    %-  pairs:enjs:format
    :~  ['revision' (field 'revision')]  ['grants' (field 'grants')]
        ['config' (field 'config')]  ['limits' (field 'limits')]
    ==
  ;<  ~  bind:m  (ex-equal !>((saved-headers after)) !>(expected))
  ::  A repeated name is kept by its place: with the first entry given a
  ::  value, the second sent without one keeps the second saved value.
  ;<  after=current-state  bind:m
    %+  accepted  'harness/defaults/configure'
    %+  frond:enjs:format  'config'
    %^  edited  (config-params defaults:fixture)  ~
    ~[['x-repeat' `'hv-updated'] ['x-repeat' ~] ['x-defaults' ~]]
  ;<  ~  bind:m
    %+  ex-equal  !>(headers.defaults.after)
    !>  ^-  (list [@t @t])
    :~  ['x-repeat' 'hv-updated']
        ['x-repeat' 'hv-defaults-second']
        ['x-defaults' 'hv-defaults-third']
    ==
  ::  A header sent with a value is written as sent, and one left out is
  ::  removed.
  ;<  after=current-state  bind:m
    %+  accepted  'harness/defaults/configure'
    %+  frond:enjs:format  'config'
    %^  edited  (config-params defaults:fixture)  ~
    ~[['x-repeat' ~] ['x-defaults' `'hv-new']]
  %+  ex-equal  !>(headers.defaults.after)
  !>(`(list [@t @t])`~[['x-repeat' 'hv-defaults-first'] ['x-defaults' 'hv-new']])
::
++  test-an-admin-edit-to-another-url-needs-header-values
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  (config-params defaults:fixture)
  =/  defaults-with
    |=  [url=(unit @t) headers=(list [@t (unit @t)])]
    ^-  json
    (frond:enjs:format 'config' (edited saved url headers))
  =/  servers-with
    |=  extra=(list json)
    ^-  json
    %+  frond:enjs:format  'servers'
    [%a (weld (turn ~(tap by mcp-servers:fixture) mcp-server-json:hj) extra)]
  =/  local  (mcp-server-json:hj 'local-tools' (~(got by mcp-servers:fixture) 'local-tools'))
  =/  session
    %-  pairs:enjs:format
    :~  ['url' %s provider-model]  ['model' %s 'local']
        ['headers' %a ~[(frond:enjs:format 'name' [%s 'x-session'])]]
        ['max-context' (numb:enjs:format 64.000)]  ['tools' %a ~]
    ==
  %+  refused
    :~  :-  'harness/mcp/configure'
        %-  servers-with
        ~[(edited local `'https://tools.example.org/mcp' ~[['x-mcp' ~]])]
      ::
        ['harness/defaults/configure' (defaults-with `provider-model ~[['x-defaults' ~]])]
      ::
        :-  'harness/session/configure'
        (pairs:enjs:format ~[['sessionId' %s 's'] ['config' session]])
      ::
        ['harness/defaults/configure' (defaults-with ~ ~[['x-other' ~]])]
        ['harness/defaults/configure' (defaults-with ~ ~[['X-Defaults' ~]])]
        ['harness/defaults/configure' (defaults-with ~ ~[['x-defaults' ~] ['x-defaults' ~]])]
      ::
        :-  'harness/mcp/configure'
        %-  servers-with
        :~  %-  pairs:enjs:format
            :~  ['id' %s 'fresh']  ['name' %s 'Fresh']
                ['url' %s 'https://tools.example.org/mcp']  ['enabled' %b &]
                ['headers' %a ~[(frond:enjs:format 'name' [%s 'x-mcp'])]]
            ==
        ==
    ==
  header-refusal
::
++  test-the-admin-tool-is-refused-provider-credentials
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  session
    %-  pairs:enjs:format
    :~  ['url' %s saved-session]  ['model' %s 'local']
        ['headers' (headers-json:hj session-headers)]
        ['max-context' (numb:enjs:format 64.000)]  ['tools' %a ~]
        ['key' %s 'k-new']
    ==
  =/  defaults  (config-params defaults:fixture)
  ?>  ?=([%o *] defaults)
  =/  login
    |=  [action=@t provider=@t]
    ^-  json
    %-  pairs:enjs:format
    :~  ['action' %s action]  ['provider' %s provider]
        ['requestId' %s 'login-1']  ['flowId' %s 'login-1']
    ==
  =/  calls=(list [method=@t params=json])
    :~  ['harness/credential/set' (pairs:enjs:format ~[['provider' %s 'openai'] ['key' %s 'k-new']])]
        ['harness/credential/set' (pairs:enjs:format ~[['provider' %s 'openrouter'] ['key' %s '']])]
        ['harness/session/configure' (pairs:enjs:format ~[['sessionId' %s 's'] ['config' session]])]
      ::
        :-  'harness/defaults/configure'
        (frond:enjs:format 'config' [%o (~(put by p.defaults) 'key' [%s 'k-new'])])
      ::
        ['harness/provider/login' (login 'start' 'xai')]
        ['harness/provider/login' (login 'start' 'openai')]
        ['harness/provider/login' (login 'flow' 'openai')]
        ['harness/provider/login' (login 'disconnect' 'openai')]
    ==
  |-
  ^-  form:m
  ?^  calls
    ;<  [body=@t after=current-state sent=(list card) before=current-state]  bind:m
      (admin-call fixture i.calls)
    ;<  ~  bind:m
      (ex-equal !>((error-message body)) !>(`'Provider credentials are owner-only'))
    ;<  ~  bind:m  (ex-equal !>((credentials after)) !>((credentials fixture)))
    ;<  ~  bind:m  (ex-equal !>((logins after)) !>((logins before)))
    ;<  ~  bind:m  (ex-equal !>((settings after)) !>((settings fixture)))
    ;<  ~  bind:m  (ex-equal !>((requests sent)) !>(~))
    $(calls t.calls)
  ::  An empty key still configures, and status still answers.
  ?>  ?=([%o *] session)
  =/  keyless  [%o (~(put by p.session) 'key' [%s ''])]
  ;<  after=current-state  bind:m
    %+  accepted  'harness/session/configure'
    %-  pairs:enjs:format
    :~  ['sessionId' %s 's']
        ['config' (edited keyless `provider-model ~[['x-session' `'hv-new']])]
    ==
  =/  own  config:(play:hl log:(~(got by sessions.after) 's'))
  ;<  ~  bind:m  (ex-equal !>(?~(model.own '' url.u.model.own)) !>(provider-model))
  ;<  ~  bind:m  (ex-equal !>((credentials after)) !>((credentials fixture)))
  ;<  after=current-state  bind:m
    %+  accepted  'harness/defaults/configure'
    (frond:enjs:format 'config' (edited defaults `provider-model ~[['x-defaults' `'hv-new']]))
  ;<  ~  bind:m  (ex-equal !>(url.defaults.after) !>(provider-model))
  ;<  ~  bind:m  (ex-equal !>((credentials after)) !>((credentials fixture)))
  ;<  [body=@t after=current-state *]  bind:m
    (admin-call fixture 'harness/provider/login' (login 'status' 'openai'))
  =/  status  (result body)
  ;<  ~  bind:m  (ex-equal !>((get:j status 'status')) !>(`[%n '200']))
  ;<  ~  bind:m
    (ex-equal !>(?=([~ %a *] (get:j (need (get:j status 'body')) 'providers'))) !>(&))
  (ex-equal !>((credentials after)) !>((credentials fixture)))
::
++  test-the-owner-client-sets-credentials-as-before
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [reply=json after=current-state *]  bind:m
    %^  owner-call  fixture  'harness/credential/set'
    (pairs:enjs:format ~[['provider' %s 'openai'] ['key' %s 'k-owner-set']])
  ;<  ~  bind:m  (ex-equal !>((get:j reply 'error')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((key:auth provider-keys.after 'openai')) !>('k-owner-set'))
  =/  session
    %-  pairs:enjs:format
    :~  ['url' %s saved-session]  ['model' %s 'local']  ['headers' %a ~]
        ['max-context' (numb:enjs:format 64.000)]  ['tools' %a ~]
        ['key' %s 'k-owner-session']
    ==
  ;<  [reply=json after=current-state *]  bind:m
    %^  owner-call  fixture  'harness/session/configure'
    (pairs:enjs:format ~[['sessionId' %s 's'] ['config' session]])
  ;<  ~  bind:m  (ex-equal !>((get:j reply 'error')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((key:auth provider-keys.after 'custom')) !>('k-owner-session'))
  =/  defaults  (config-params defaults:fixture)
  ?>  ?=([%o *] defaults)
  ;<  [reply=json after=current-state *]  bind:m
    %^  owner-call  fixture  'harness/defaults/configure'
    (frond:enjs:format 'config' [%o (~(put by p.defaults) 'key' [%s 'k-owner-defaults'])])
  ;<  ~  bind:m  (ex-equal !>((get:j reply 'error')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((key:auth provider-keys.after 'custom')) !>('k-owner-defaults'))
  ;<  [reply=json after=current-state sent=(list card)]  bind:m
    %^  owner-call  fixture  'harness/provider/login'
    %-  pairs:enjs:format
    ~[['action' %s 'start'] ['provider' %s 'xai'] ['requestId' %s 'login-1']]
  ;<  ~  bind:m  (ex-equal !>((get:j reply 'error')) !>(~))
  ;<  ~  bind:m  (ex-equal !>((lent (requests sent))) !>(1))
  (ex-equal !>(=(hosted.after hosted:fixture)) !>(|))
::
::  session/prompt parameters with .text for .sid.
::
++  prompt-params
  |=  [sid=@t text=@t]
  ^-  json
  %-  pairs:enjs:format
  :~  ['sessionId' %s sid]
      ['prompt' %a ~[(pairs:enjs:format ~[['type' %s 'text'] ['text' %s text]])]]
  ==
++  prompt-refusal  'Session prompting is owner-only'
::  Bodies of the model requests for .sid among .cards.
::
++  model-bodies
  |=  [cards=(list card) sid=@t]
  ^-  (list @t)
  %+  murn  (requests cards)
  |=  c=http-card:renew
  ^-  (unit @t)
  ?.  ?=([%llm @ *] wire.c)  ~
  ?.  =(sid i.t.wire.c)  ~
  `q:(need body.request.c)
::  Whether a model request body offers harness_admin among its tools.
::
++  offers-admin
  |=  body=@t
  ^-  ?
  =/  tools  (get:j (need (de:json:html body)) 'tools')
  ?.  ?=([~ %a *] tools)  |
  %+  lien  p.u.tools
  |=  tool=json
  =/  function  (get:j tool 'function')
  &(?=(^ function) =(`[%s 'harness_admin'] (get:j u.function 'name')))
::
++  test-a-prompt-on-an-administrative-connection-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [body=@t after=current-state sent=(list card) *]  bind:m
    (admin-call fixture 'session/prompt' (prompt-params 's' 'Hello.'))
  ;<  ~  bind:m  (ex-equal !>((error-message body)) !>(`prompt-refusal))
  ;<  ~  bind:m
    %+  ex-equal  !>(log:(~(got by sessions.after) 's'))
    !>(log:(~(got by sessions:fixture) 's'))
  ;<  ~  bind:m  (ex-equal !>((model-bodies sent 's')) !>(`(list @t)`~))
  (ex-equal !>((~(has by acp-prompts.after) 's')) !>(|))
::  A /stop prompt through harness_admin is refused too: the turn the owner's
::  client started keeps its request, its log and its prompt.
::
++  test-a-stop-on-an-administrative-connection-leaves-the-running-turn
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup fixture)
  ;<  [* running=current-state started=(list card)]  bind:m
    (owner-call-loaded 'session/prompt' (prompt-params 's' 'Hello.'))
  ;<  ~  bind:m  (ex-equal !>((lent (model-bodies started 's'))) !>(1))
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.running) 's')) !>(&))
  ;<  [body=@t after=current-state sent=(list card) *]  bind:m
    (admin-call-loaded 'session/prompt' (prompt-params 's' '/stop'))
  ;<  ~  bind:m  (ex-equal !>((error-message body)) !>(`prompt-refusal))
  ;<  ~  bind:m
    %+  ex-equal  !>(log:(~(got by sessions.after) 's'))
    !>(log:(~(got by sessions.running) 's'))
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim sent |=(c=card ?=([%pass [%llm *] %arvo %i %cancel-request ~] c))))
    !>(`(list card)`~)
  %+  ex-equal  !>((~(get by acp-prompts.after) 's'))
  !>((~(get by acp-prompts.running) 's'))
::  The owner's client prompts as before: the prompt is admitted, and its
::  turn is offered harness_admin.
::
++  test-the-owner-client-prompts-as-before
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  [* after=current-state sent=(list card)]  bind:m
    (owner-call fixture 'session/prompt' (prompt-params 's' 'Hello.'))
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 's')) !>(&))
  =/  bodies  (model-bodies sent 's')
  ;<  ~  bind:m  (ex-equal !>((lent bodies)) !>(1))
  (ex-equal !>((offers-admin (snag 0 bodies))) !>(&))
::  The session methods harness_admin describes still answer through it.
::
++  test-the-admin-tool-keeps-its-session-methods
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =/  replied=(list event:h)
    :~  [%llm-completed 0 %stop [0 0] [%assistant 'Earlier answer.' ~]]
        [%input-admitted [%user 'Earlier question.']]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  =.  sessions.saved  (~(put by sessions.saved) 'replied' [replied 1])
  =/  call
    |=  [method=@t params=json]
    =/  m  (mare ,current-state)
    ^-  form:m
    ;<  [body=@t after=current-state *]  bind:m  (admin-call saved method params)
    ;<  ~  bind:m  (ex-equal !>((error-message body)) !>(~))
    (pure:m after)
  ;<  after=current-state  bind:m
    (call 'session/new' (frond:enjs:format 'name' [%s 'made']))
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.after) 'made')) !>(&))
  ;<  after=current-state  bind:m
    (call 'session/delete' (frond:enjs:format 'sessionId' [%s 's']))
  ;<  ~  bind:m  (ex-equal !>((~(has by sessions.after) 's')) !>(|))
  ::  Cancelling a turn the owner's client started stops its request and
  ::  settles its prompt.
  ;<  ~  bind:m  (setup saved)
  ;<  *  bind:m  (owner-call-loaded 'session/prompt' (prompt-params 's' 'Hello.'))
  ;<  running=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.running) 's')) !>(&))
  ;<  [body=@t after=current-state sent=(list card) *]  bind:m
    (admin-call-loaded 'session/cancel' (frond:enjs:format 'sessionId' [%s 's']))
  ;<  ~  bind:m  (ex-equal !>((error-message body)) !>(~))
  ;<  ~  bind:m
    %+  ex-equal
      !>((lent (skim sent |=(c=card ?=([%pass [%llm %s *] %arvo %i %cancel-request ~] c)))))
    !>(1)
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 's')) !>(|))
  ;<  after=current-state  bind:m
    %+  call  'harness/session/rename'
    (pairs:enjs:format ~[['sessionId' %s 's'] ['name' %s 'renamed']])
  ;<  ~  bind:m
    %+  ex-equal  !>([(~(has by sessions.after) 's') (~(has by sessions.after) 'renamed')])
    !>([| &])
  ;<  after=current-state  bind:m
    %+  call  'harness/session/fork'
    %-  pairs:enjs:format
    :~  ['sessionId' %s 'replied']  ['name' %s 'branch']
        ['eventCount' (numb:enjs:format 3)]
    ==
  (ex-equal !>((~(has by sessions.after) 'branch')) !>(&))
::
::  A connection name the head gives a harness_admin call.
::
++  admin-name  (connection:admin ['admin' 0 'call'])
::  An ACP prompt of .text from .client, as the ship.
::
++  prompted
  |=  [client=@t text=@t]
  ^-  admitted-input:h
  [0v1 [%acp client] `~zod `[%acp client] ~2026.12.11 [%user text]]
::  .fixture with conversation 'held', prompted by .client, whose model has
::  asked for harness_admin.
::
++  held
  |=  client=@t
  ^-  current-state
  =/  saved  fixture
  =/  call=tool-call:h  ['call' 'harness_admin' '{"method":"harness/defaults","params":"{}"}']
  =/  log=(list event:h)
    :~  [%tool-requested-2 1 'call' 'harness_admin']
        [%llm-completed 0 %tool-calls [0 0] [%assistant '' ~[call]]]
        [%llm-requested 0 %turn]
        [%input-received (prompted client 'Change the settings.')]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  saved(sessions (~(put by sessions.saved) 'held' [log 1]))
::  .fixture with conversation 'settled', prompted by .client and answered.
::
++  settled
  |=  client=@t
  ^-  current-state
  =/  saved  fixture
  =/  log=(list event:h)
    :~  [%llm-completed 0 %stop [0 0] [%assistant 'Done.' ~]]
        [%input-received (prompted client 'Hello.')]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  saved(sessions (~(put by sessions.saved) 'settled' [log 1]))
::  .fixture with conversation 'held', prompted by .client through an ACP
::  prompt still attached, and its model request in flight.
::
++  asking
  |=  client=@t
  ^-  current-state
  =/  saved  fixture
  =/  log=(list event:h)
    :~  [%llm-requested 0 %turn]
        [%input-received (prompted client 'Change the settings.')]
        [%config-replaced (pin:hl defaults.saved)]
    ==
  %=  saved
    sessions  (~(put by sessions.saved) 'held' [log 1])
    acp-prompts  (my ~[['held' [client [%n '1'] 0]]])
  ==
::  A chat completion that answers .text and stops.
::
++  said
  |=  text=@t
  ^-  sign-arvo
  =/  message  (pairs:enjs:format ~[['role' %s 'assistant'] ['content' %s text]])
  =/  body
    %-  en:json:html
    %-  pairs:enjs:format
    :~  :+  'choices'  %a
        ~[(pairs:enjs:format ~[['message' message] ['finish_reason' %s 'stop']])]
    ==
  [%iris %http-response %finished [200 ~] `['application/json' (as-octs:mimes:html body)]]
::  The body of the latest command reply in .log.
::
++  command-reply
  |=  log=(list event:h)
  ^-  @t
  ?~  log  !!
  ?:  ?=(%command-completed -.i.log)  body.i.log
  $(log t.log)
::
++  test-an-administrative-connection-input-gives-no-administrative-authority
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup (held admin-name))
  ;<  refused=cage  bind:m  (got-peek /x/admin-call/held/1/call)
  ;<  ~  bind:m  (setup (held 'client'))
  ;<  allowed=cage  bind:m  (got-peek /x/admin-call/held/1/call)
  (ex-equal !>([;;(? q.q.refused) ;;(? q.q.allowed)]) !>([| &]))
::  /model default all needs a conversation whose every input is the owner's
::  own; one recorded on an administrative connection is not.
::
++  test-an-administrative-connection-input-is-not-the-owners-history
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  answered
    |=  client=@t
    =/  m  (mare ,@t)
    ^-  form:m
    ;<  ~  bind:m  (setup (settled client))
    ;<  *  bind:m
      (do-poke %harness-action !>(`action:h`[%send 'settled' '/model default all']))
    ;<  after=current-state  bind:m  get-state
    (pure:m (command-reply log:(~(got by sessions.after) 'settled')))
  ;<  refused=@t  bind:m  (answered admin-name)
  ;<  allowed=@t  bind:m  (answered 'client')
  %+  ex-equal
    !>([=(refused-reset:command refused) =(refused-reset:command allowed)])
  !>([& |])
::  A turn in flight from an input recorded on an administrative connection
::  continues when its response arrives, without harness_admin, and settles
::  its prompt. The same turn from a client is given the call.
::
++  test-a-running-administrative-connection-turn-continues-without-the-admin-tool
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  args  '{"method":"harness/defaults","params":"{}"}'
  ;<  ~  bind:m  (setup (asking admin-name))
  ;<  next=(list card)  bind:m
    (do-arvo /llm/held/0/turn (answer 'call' 'harness_admin' args))
  ;<  mid=current-state  bind:m  get-state
  ;<  ~  bind:m
    %+  ex-equal  !>((completions mid 'held' 'call'))
    !>(`(list @t)`~['rejected: tool is not granted for this session'])
  =/  bodies  (model-bodies next 'held')
  ;<  ~  bind:m  (ex-equal !>((lent bodies)) !>(1))
  =/  tools  (get:j (need (de:json:html (snag 0 bodies))) 'tools')
  ;<  ~  bind:m  (ex-equal !>(?=([~ %a ^] tools)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((offers-admin (snag 0 bodies))) !>(|))
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.mid) 'held')) !>(&))
  ;<  *  bind:m  (do-arvo /llm/held/1/turn (said 'Done.'))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((~(has by acp-prompts.after) 'held')) !>(|))
  ;<  ~  bind:m  (setup (asking 'client'))
  ;<  granted=(list card)  bind:m
    (do-arvo /llm/held/0/turn (answer 'call' 'harness_admin' args))
  %+  ex-equal
    !>([(lent (self-pokes granted %harness-effect)) (lent (model-bodies granted 'held'))])
  !>([1 0])
--
