::  Saved headers and provider credentials through harness_admin, by the
::  full head: the model asks for the call, the head dispatches it, and its
::  result completes the call as the model receives it.
/-  h=harness, ac=acp, *harness-store
/+  *test-agent, policy=harness-defaults, hl=harness, hj=harness-json,
    corpus-json=harness-corpus-json, peer-policy=harness-peer-policy,
    j=harness-provider-wire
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
::  on .saved. Produces the completed tool result and the state after it.
::
++  admin-call
  |=  [saved=current-state method=@t params=json]
  =/  m  (mare ,[body=@t after=current-state])
  ^-  form:m
  ;<  ~  bind:m  (setup saved)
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
  ;<  sent=(list card)  bind:m
    (do-poke %harness-effect (snag 0 (self-pokes called %harness-effect)))
  ;<  *  bind:m
    (do-poke %harness-admin-result (snag 0 (self-pokes sent %harness-admin-result)))
  ;<  after=current-state  bind:m  get-state
  =/  done  (completions after 'admin' 'call')
  ?>  ?=([@ ~] done)
  (pure:m i.done after)
::  The same call from the owner's client, on .saved: its JSON-RPC response.
::
++  owner-call
  |=  [saved=current-state method=@t params=json]
  =/  m  (mare ,[reply=json after=current-state])
  ^-  form:m
  ;<  ~  bind:m  (setup saved)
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
  (pure:m (response caz) after)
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
--
