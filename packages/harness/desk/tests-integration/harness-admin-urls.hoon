::  URLs the configure methods take from the administrative tool and from the
::  owner, and the catalog route, through the full head. Emitted network
::  cards are inspected, never delivered.
/-  h=harness, ac=acp, *harness-store, renew=harness-oauth
/+  *test-agent, admin=harness-admin, policy=harness-defaults, hl=harness,
    hj=harness-json, corpus-json=harness-corpus-json, peer-policy=harness-peer-policy,
    j=harness-provider-wire, auth=harness-auth,
    effects=harness-effects, local-mcp=harness-local-mcp
/=  head  /app/harness
|%
++  admin-call  (connection:admin ['model' 1 'tool'])
++  owner-call  'owner'
::  Saved fixture URLs: each place holds a local endpoint of its own.
::
++  saved-defaults  'http://127.0.0.1:11434/v1/chat/completions'
++  saved-session  'http://192.168.1.20:8000/v1/chat/completions'
++  saved-compaction  'http://127.0.0.1:9001/v1/chat/completions'
++  saved-lcm  'http://127.0.0.1:9002/v1/chat/completions'
++  saved-peer  'http://127.0.0.1:9003/v1/chat/completions'
++  saved-mcp  'http://127.0.0.1:7000/mcp'
++  saved-search  'http://127.0.0.1:8888'
++  provider-model  'https://openrouter.ai/api/v1/chat/completions'
::  Model URLs that are not a provider's endpoint.
::
++  custom-models
  ^-  (list @t)
  :~  'http://127.0.0.1:7777/v1/chat/completions'
      'https://10.0.0.5/v1/chat/completions'
      'http://models.example.com/v1/chat/completions'
      'https://models.example.com/v1/chat/completions'
  ==
::  URLs that fail the curl destination test.
::
++  non-public-urls
  ^-  (list @t)
  :~  'http://127.0.0.1:7100/mcp'
      'https://10.0.0.5/mcp'
      'https://localhost/mcp'
      'http://tools.example.org/mcp'
  ==
++  model-refusal
  'Through harness_admin a model URL must be a known provider\'s endpoint or the URL already saved'
++  mcp-refusal
  'Through harness_admin a server URL must be https:// with a DNS-named host, this ship\'s MCP proxy, or the URL already saved for that server'
++  search-refusal
  'Through harness_admin an instance URL must be https:// with a DNS-named host, or the URL already saved'
++  catalog-refusal  'Invalid catalog route'
::
++  fixture
  ^-  current-state
  =/  saved=current-state  *current-state
  =/  cfg=config:h  builtin-config:policy
  =.  cfg  cfg(model 'local', system '')
  %=  saved
    defaults  cfg(url saved-defaults)
    local-mcp-seen  1
    summary-models  [`cfg(url saved-compaction) `cfg(url saved-lcm)]
    peer-base  `cfg(url saved-peer, tools ~)
    search-config  [%searxng saved-search]
  ::
      sessions
    %-  my
    :~  ['s' [~[[%config-replaced (pin:hl cfg(url saved-session))]] 0]]
        ['follows' [~[[%config-replaced *session-config:h]] 0]]
    ==
  ::
      mcp-servers
    %-  my
    :~  ['local-tools' ['Local tools' saved-mcp ~ &]]
        ['docs' ['Docs' 'https://mcp.example.com/mcp' ~ &]]
    ==
  ::
      provider-keys
    %-  my
    :~  ['openai' 'k-openai']  ['anthropic' 'k-anthropic']
        ['openrouter' 'k-openrouter']  ['xai' 'k-xai']
        ['openai-device' 'k-openai-device']  ['xai-device' 'k-xai-device']
        ['custom' 'k-custom']  ['brave' 'k-brave']  ['openai-account' 'k-account']
    ==
  ==
::  Load .saved as ~zod; every scry answers %.n. Loading opens the ACP
::  subscription that frames arrive on.
::
++  setup
  |=  saved=current-state
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod, now ~2026.12.11)))
  ;<  ~  bind:m  (set-scry-gate |=(path `!>(|)))
  (do-load head `!>(saved))
::
++  get-state
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  =vase  bind:m  get-save
  (pure:m !<(current-state vase))
::
++  do-frame
  |=  [connection=@t method=@t params=json]
  =/  m  (mare ,(list card))
  ^-  form:m
  ;<  b=bowl  bind:m  get-bowl
  =/  frame
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['jsonrpc' %s '2.0']  ['id' %n '1']
        ['method' %s method]  ['params' params]
    ==
  =/  =update:v1:ac  [%messages connection %agent ~[[1 now.b frame]]]
  (do-agent /acp/watch [~zod %acp] [%fact %acp-update-1 !>(update)])
::  The JSON-RPC response among .cards, to the owner or the admin tool.
::
++  response
  |=  cards=(list card)
  ^-  json
  ?~  cards  !!
  =/  card  i.cards
  ?:  ?=([%pass [%acp %send ~] %agent * %poke %acp-action-1 *] card)
    =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
    =/  action  !<(action:v1:ac data)
    ?>  ?=(%send -.action)
    (need (de:json:html payload.action))
  ?:  ?=([%pass [%admin %result ~] %agent * %poke %harness-admin-result *] card)
    =/  [pass=* wire=* agent=* target=* poke=* mark=* data=vase]  card
    =/  decoded  !<([@t @t] data)
    (need (de:json:html +.decoded))
  $(cards t.cards)
::
++  error-message
  |=  reply=json
  ^-  (unit @t)
  =/  error  (get:j reply 'error')
  ?~  error  ~
  =/  message  (get:j u.error 'message')
  ?.  ?=([~ %s *] message)  ~
  `p.u.message
++  error-code
  |=  reply=json
  ^-  (unit json)
  =/  error  (get:j reply 'error')
  ?~  error  ~
  (get:j u.error 'code')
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
::  The saved settings the configure methods write.
::
++  settings
  |=  s=current-state
  :*  sessions.s  defaults.s  prompts.s  provider-keys.s  summary-models.s
      peers.s  peer-base.s  peer-limits.s  mcp-servers.s  search-config.s
  ==
::  Each call is refused with .message and changes no saved setting.
::
++  refuses
  |=  [connection=@t method=@t calls=(list json) message=@t]
  =/  m  (mare ,~)
  ^-  form:m
  ?~  calls  (pure:m ~)
  ;<  *  bind:m  (setup fixture)
  ;<  before=current-state  bind:m  get-state
  ;<  caz=(list card)  bind:m  (do-frame connection method i.calls)
  ;<  after=current-state  bind:m  get-state
  =/  reply  (response caz)
  ;<  ~  bind:m  (ex-equal !>((error-message reply)) !>(`message))
  ;<  ~  bind:m  (ex-equal !>((error-code reply)) !>(`[%n '-32602']))
  ;<  ~  bind:m  (ex-equal !>((settings after)) !>((settings before)))
  $(calls t.calls)
::  The call succeeds; produces the state after it.
::
++  accepts
  |=  [connection=@t method=@t params=json]
  =/  m  (mare ,current-state)
  ^-  form:m
  ;<  *  bind:m  (setup fixture)
  ;<  caz=(list card)  bind:m  (do-frame connection method params)
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((error-message (response caz))) !>(~))
  (pure:m after)
::
++  model-config
  |=  url=@t
  ^-  config:h
  =/  cfg=config:h  builtin-config:policy
  cfg(url url, model 'chosen', system '')
::  A config:h as the configure methods read it, with an empty key.
::
++  config-params
  |=  =config:h
  ^-  json
  =/  raw  (config-json:hj config)
  ?>  ?=(%o -.raw)
  [%o (~(put by p.raw) 'key' [%s ''])]
::
++  session-params
  |=  url=@t
  ^-  json
  (keyed-session-params url '')
++  keyed-session-params
  |=  [url=@t key=@t]
  ^-  json
  %-  pairs:enjs:format
  :~  ['sessionId' %s 's']
      :-  'config'
      %-  pairs:enjs:format
      :~  ['url' %s url]  ['model' %s 'chosen']  ['headers' %a ~]
          ['max-context' (numb:enjs:format 64.000)]  ['tools' %a ~]
          ['key' %s key]
      ==
  ==
++  session-url
  |=  s=current-state
  ^-  @t
  (own-url s 's')
::  The model URL session .sid holds as its own, or '' when it follows the
::  defaults.
::
++  own-url
  |=  [s=current-state sid=@t]
  ^-  @t
  =/  own  config:(play:hl log:(~(got by sessions.s) sid))
  ?~(model.own '' url.u.model.own)
::  A partial edit of session .sid: a new model, no url.
::
++  model-edit
  |=  sid=@t
  ^-  json
  %-  pairs:enjs:format
  :~  ['sessionId' %s sid]
      ['config' (pairs:enjs:format ~[['model' %s 'edited'] ['tools' %a ~]])]
  ==
::
++  defaults-params
  |=  url=@t
  ^-  json
  (pairs:enjs:format ~[['config' (config-params (model-config url))]])
::
++  summary-params
  |=  [compaction=@t lcm=@t]
  ^-  json
  =/  models=summary-models:h  [`(model-config compaction) `(model-config lcm)]
  (pairs:enjs:format ~[['models' (models-json:corpus-json models)]])
++  summary-urls
  |=  s=current-state
  ^-  [@t @t]
  [url:(need compaction.summary-models.s) url:(need lcm.summary-models.s)]
::
++  peer-params
  |=  url=@t
  ^-  json
  =/  saved  fixture
  %-  pairs:enjs:format
  :~  ['revision' %s (revision:peer-policy peers.saved ~ peer-base.saved peer-limits.saved)]
      ['grants' %a ~]
      ['config' (config-params (model-config url))]
  ==
::
++  mcp-params
  |=  servers=(list [id=@t url=@t enabled=?])
  ^-  json
  %+  frond:enjs:format  'servers'
  :-  %a
  %+  turn  servers
  |=  [id=@t url=@t enabled=?]
  %-  pairs:enjs:format
  :~  ['id' %s id]  ['name' %s id]  ['url' %s url]
      ['headers' %a ~]  ['enabled' %b enabled]
  ==
::  The fixture's servers as saved, then .extra.
::
++  mcp-with
  |=  extra=(list [id=@t url=@t enabled=?])
  ^-  json
  %-  mcp-params
  (weld `(list [@t @t ?])`~[['local-tools' saved-mcp &] ['docs' 'https://mcp.example.com/mcp' &]] extra)
::
++  search-params
  |=  [provider=@t url=@t]
  ^-  json
  %+  frond:enjs:format  'config'
  (pairs:enjs:format ~[['provider' %s provider] ['instance-url' %s url]])
::
++  catalog-params
  |=  [provider=@t url=@t]
  ^-  json
  (pairs:enjs:format ~[['provider' %s provider] ['url' %s url]])
::
::  Model endpoints
::
++  test-the-admin-tool-sets-only-a-known-or-saved-session-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %:  refuses
      admin-call  'harness/session/configure'
      (turn custom-models session-params)
      model-refusal
    ==
  ;<  known=current-state  bind:m
    (accepts admin-call 'harness/session/configure' (session-params provider-model))
  ;<  ~  bind:m  (ex-equal !>((session-url known)) !>(provider-model))
  ;<  kept=current-state  bind:m
    (accepts admin-call 'harness/session/configure' (session-params saved-session))
  (ex-equal !>((session-url kept)) !>(saved-session))
::
++  test-the-admin-tool-edits-a-model-on-a-saved-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  after=current-state  bind:m
    (accepts admin-call 'harness/session/configure' (model-edit 's'))
  ;<  ~  bind:m  (ex-equal !>((own-url after 's')) !>(saved-session))
  =/  own  config:(play:hl log:(~(got by sessions.after) 's'))
  (ex-equal !>(?~(model.own '' model.u.model.own)) !>('edited'))
::
++  test-the-admin-tool-edits-a-model-on-the-defaults-saved-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  after=current-state  bind:m
    (accepts admin-call 'harness/session/configure' (model-edit 'follows'))
  ;<  ~  bind:m  (ex-equal !>((own-url after 'follows')) !>(saved-defaults))
  =/  own  config:(play:hl log:(~(got by sessions.after) 'follows'))
  (ex-equal !>(?~(model.own '' model.u.model.own)) !>('edited'))
::
++  test-the-owner-sets-any-session-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  url  (snag 0 custom-models)
  ;<  after=current-state  bind:m
    (accepts owner-call 'harness/session/configure' (keyed-session-params url 'k-new'))
  ;<  ~  bind:m  (ex-equal !>((session-url after)) !>(url))
  (ex-equal !>((key:auth provider-keys.after 'custom')) !>('k-new'))
::
++  test-the-admin-tool-sets-only-a-known-or-saved-default-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %:  refuses
      admin-call  'harness/defaults/configure'
      (turn custom-models defaults-params)
      model-refusal
    ==
  ;<  known=current-state  bind:m
    (accepts admin-call 'harness/defaults/configure' (defaults-params provider-model))
  ;<  ~  bind:m  (ex-equal !>(url.defaults.known) !>(provider-model))
  ;<  kept=current-state  bind:m
    (accepts admin-call 'harness/defaults/configure' (defaults-params saved-defaults))
  ;<  ~  bind:m  (ex-equal !>(url.defaults.kept) !>(saved-defaults))
  (ex-equal !>(model.defaults.kept) !>('chosen'))
::
++  test-the-owner-sets-any-default-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  url  (snag 0 custom-models)
  ;<  after=current-state  bind:m
    (accepts owner-call 'harness/defaults/configure' (defaults-params url))
  (ex-equal !>(url.defaults.after) !>(url))
::
++  test-the-admin-tool-checks-each-summary-model-against-its-own-slot
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  compaction-calls
    (turn custom-models |=(url=@t (summary-params url saved-lcm)))
  =/  lcm-calls
    (turn custom-models |=(url=@t (summary-params saved-compaction url)))
  ;<  ~  bind:m
    (refuses admin-call 'harness/summary-models/configure' compaction-calls model-refusal)
  ;<  ~  bind:m
    (refuses admin-call 'harness/summary-models/configure' lcm-calls model-refusal)
  ::  A URL saved in the other slot is not this slot's.
  ;<  ~  bind:m
    %:  refuses
      admin-call  'harness/summary-models/configure'
      ~[(summary-params saved-lcm saved-compaction)]
      model-refusal
    ==
  ;<  kept=current-state  bind:m
    %^  accepts  admin-call  'harness/summary-models/configure'
    (summary-params saved-compaction saved-lcm)
  ;<  ~  bind:m  (ex-equal !>((summary-urls kept)) !>([saved-compaction saved-lcm]))
  ;<  known=current-state  bind:m
    %^  accepts  admin-call  'harness/summary-models/configure'
    (summary-params provider-model saved-lcm)
  (ex-equal !>((summary-urls known)) !>([provider-model saved-lcm]))
::
++  test-the-owner-sets-any-summary-model-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  url  (snag 0 custom-models)
  ;<  after=current-state  bind:m
    (accepts owner-call 'harness/summary-models/configure' (summary-params url url))
  (ex-equal !>((summary-urls after)) !>([url url]))
::
++  test-the-admin-tool-sets-only-a-known-or-saved-peer-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    %:  refuses
      admin-call  'harness/peers/configure'
      (turn custom-models peer-params)
      model-refusal
    ==
  ;<  known=current-state  bind:m
    (accepts admin-call 'harness/peers/configure' (peer-params provider-model))
  ;<  ~  bind:m  (ex-equal !>(url:(need peer-base.known)) !>(provider-model))
  ;<  kept=current-state  bind:m
    (accepts admin-call 'harness/peers/configure' (peer-params saved-peer))
  (ex-equal !>(url:(need peer-base.kept)) !>(saved-peer))
::
++  test-the-owner-sets-any-peer-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  url  (snag 0 custom-models)
  ;<  after=current-state  bind:m
    (accepts owner-call 'harness/peers/configure' (peer-params url))
  (ex-equal !>(url:(need peer-base.after)) !>(url))
::
::  MCP servers
::
++  test-the-admin-tool-registers-only-public-proxy-or-saved-mcp-servers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ::  One failing entry refuses the whole list.
  ;<  ~  bind:m
    %:  refuses
      admin-call  'harness/mcp/configure'
      (turn non-public-urls |=(url=@t (mcp-with ~[['new' url &]])))
      mcp-refusal
    ==
  ::  A saved URL counts only for the server with the same id.
  ;<  ~  bind:m
    %:  refuses
      admin-call  'harness/mcp/configure'
      ~[(mcp-params ~[['local-tools' saved-mcp &] ['docs' saved-mcp &]])]
      mcp-refusal
    ==
  =/  proxy  (url:local-mcp ~zod)
  ;<  proxied=current-state  bind:m
    (accepts admin-call 'harness/mcp/configure' (mcp-with ~[['ship' proxy &]]))
  ;<  ~  bind:m  (ex-equal !>(url:(~(got by mcp-servers.proxied) 'ship')) !>(proxy))
  ;<  public=current-state  bind:m
    %^  accepts  admin-call  'harness/mcp/configure'
    (mcp-with ~[['public' 'https://tools.example.org/mcp' &]])
  ;<  ~  bind:m
    (ex-equal !>(url:(~(got by mcp-servers.public) 'public')) !>('https://tools.example.org/mcp'))
  ::  A server the owner registered can still be turned off.
  ;<  toggled=current-state  bind:m
    %^  accepts  admin-call  'harness/mcp/configure'
    (mcp-params ~[['local-tools' saved-mcp |] ['docs' 'https://mcp.example.com/mcp' &]])
  =/  local  (~(got by mcp-servers.toggled) 'local-tools')
  (ex-equal !>([url enabled]:local) !>([saved-mcp |]))
::
::  Saved URLs come from the registry as it was before the call, not from
::  an earlier entry of the same list.
::
++  test-the-admin-tool-checks-a-repeated-server-id-against-the-saved-registry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  %:  refuses
    admin-call  'harness/mcp/configure'
    :~  (mcp-with ~[['fresh' 'https://tools.example.org/mcp' &] ['fresh' 'http://127.0.0.1:7100/mcp' &]])
      ::
        %-  mcp-params
        :~  ['local-tools' saved-mcp &]
            ['docs' 'https://mcp.example.com/mcp' &]
            ['local-tools' 'http://127.0.0.1:7200/mcp' &]
        ==
    ==
    mcp-refusal
  ==
::
++  test-the-owner-registers-any-mcp-server
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  url  (snag 0 non-public-urls)
  ;<  after=current-state  bind:m
    (accepts owner-call 'harness/mcp/configure' (mcp-with ~[['new' url &]]))
  (ex-equal !>(url:(~(got by mcp-servers.after) 'new')) !>(url))
::
::  Search instance
::
++  test-the-admin-tool-sets-only-a-public-or-saved-search-instance
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  instances  (turn non-public-urls |=(url=@t (cat 3 url '/search-root')))
  ;<  ~  bind:m
    %:  refuses
      admin-call  'harness/search/configure'
      (turn instances |=(url=@t (search-params 'searxng' url)))
      search-refusal
    ==
  ;<  ~  bind:m
    %:  refuses
      admin-call  'harness/search/configure'
      (turn instances |=(url=@t (search-params 'brave' url)))
      search-refusal
    ==
  ;<  brave=current-state  bind:m
    (accepts admin-call 'harness/search/configure' (search-params 'brave' ''))
  ;<  ~  bind:m  (ex-equal !>(search-config.brave) !>([%brave '']))
  ;<  kept=current-state  bind:m
    (accepts admin-call 'harness/search/configure' (search-params 'searxng' saved-search))
  ;<  ~  bind:m  (ex-equal !>(search-config.kept) !>([%searxng saved-search]))
  ;<  public=current-state  bind:m
    %^  accepts  admin-call  'harness/search/configure'
    (search-params 'searxng' 'https://search.example.org')
  (ex-equal !>(search-config.public) !>([%searxng 'https://search.example.org']))
::
++  test-the-owner-sets-any-search-instance
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  after=current-state  bind:m
    (accepts owner-call 'harness/search/configure' (search-params 'searxng' 'http://127.0.0.1:9999'))
  (ex-equal !>(search-config.after) !>([%searxng 'http://127.0.0.1:9999']))
::
::  Catalog route
::
::  Each call is refused, emits no request and records none.
::
++  catalog-refused
  |=  [connection=@t calls=(list [@t @t])]
  =/  m  (mare ,~)
  ^-  form:m
  ?~  calls  (pure:m ~)
  ;<  *  bind:m  (setup fixture)
  ;<  before=current-state  bind:m  get-state
  ;<  caz=(list card)  bind:m
    (do-frame connection 'harness/provider/models' (catalog-params i.calls))
  ;<  after=current-state  bind:m  get-state
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((error-message (response caz))) !>(`catalog-refusal))
  ;<  ~  bind:m  (ex-equal !>(model-requests.after) !>(model-requests.before))
  $(calls t.calls)
::  The registry lookup carries no credentials. A failed lookup selects
::  the bundled version so the catalog URL and wire are deterministic.
::
++  catalog-cards
  |=  [url=@t cards=(list card)]
  =/  m  (mare ,(list card))
  ^-  form:m
  ?.  =(url device-models:auth)  (pure:m cards)
  =/  sent  (requests cards)
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ?>  ?=(^ sent)
  ;<  ~  bind:m  (ex-equal !>(url.request.i.sent) !>(codex-release-url:auth))
  ;<  ~  bind:m  (ex-equal !>(header-list.request.i.sent) !>(~))
  ;<  ~  bind:m  (ex-equal !>(outbound-config.i.sent) !>([0 0]))
  (do-arvo wire.i.sent [%iris %http-response %finished [503 ~] ~])
::  Each call sends one catalog GET to its URL on a %models wire, with .header.
::
++  catalog-sent
  |=  [connection=@t calls=(list [provider=@t url=@t header=[@t @t]])]
  =/  m  (mare ,~)
  ^-  form:m
  ?~  calls  (pure:m ~)
  ;<  *  bind:m  (setup fixture)
  ;<  caz=(list card)  bind:m
    (do-frame connection 'harness/provider/models' (catalog-params [provider url]:i.calls))
  ;<  fetched=(list card)  bind:m  (catalog-cards url.i.calls caz)
  =/  sent  (requests fetched)
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ?>  ?=(^ sent)
  ;<  ~  bind:m  (ex-equal !>(wire.i.sent) !>(`wire`/models/0))
  ;<  ~  bind:m  (ex-equal !>([method url]:request.i.sent) !>([%'GET' url.i.calls]))
  =/  name  -.header.i.calls
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim header-list.request.i.sent |=([key=@t value=@t] =(key name))))
    !>(~[header.i.calls])
  ;<  ~  bind:m  (ex-equal !>(outbound-config.i.sent) !>([0 3]))
  $(calls t.calls)
::
++  wrong-catalogs
  ^-  (list [@t @t])
  :~  ['openai' 'https://api.anthropic.com/v1/models?limit=1000']
      ['anthropic' 'https://api.openai.com/v1/models']
      ['openrouter' 'https://models.example.com/v1/models']
      ['xai' 'https://api.openai.com/v1/models']
      ['openai' device-url:auth]
      ['openai' (cat 3 catalog-prefix:auth '1.2.3&extra=yes')]
      ['openai' (cat 3 catalog-prefix:auth '1.2.3-beta')]
      ['anthropic' (cat 3 catalog-prefix:auth '1.2.3')]
      ['openai-device' 'https://models.example.com/v1/models']
      ['xai-device' 'https://api.x.ai/v1/models']
      ['anthropic' xai-url:auth]
      ['anthropic' xai-models:auth]
      ['openai' xai-models:auth]
  ==
::  Slot names with no catalog endpoint.
::
++  uncatalogued
  ^-  (list [@t @t])
  :~  ['custom' 'https://models.example.com/v1/models']
      ['brave' 'https://api.search.brave.com/res/v1/web/search']
      ['openai-refresh' 'https://api.openai.com/v1/models']
      ['openai-account' 'https://api.openai.com/v1/models']
      ['hosted-basic' 'https://openrouter.ai/api/v1/models']
      ['hosted-basic' xai-models:auth]
      ['custom' xai-models:auth]
  ==
++  own-catalogs
  ^-  (list [@t @t [@t @t]])
  :~  ['openai' 'https://api.openai.com/v1/models' ['authorization' 'Bearer k-openai']]
      ['anthropic' 'https://api.anthropic.com/v1/models?limit=1000' ['x-api-key' 'k-anthropic']]
      ['openrouter' 'https://openrouter.ai/api/v1/models' ['authorization' 'Bearer k-openrouter']]
      ['xai' 'https://api.x.ai/v1/models' ['authorization' 'Bearer k-xai']]
      ['openai' device-models:auth ['authorization' 'Bearer k-openai-device']]
      ['xai' xai-models:auth ['authorization' 'Bearer k-xai-device']]
  ==
::
++  test-a-catalog-request-goes-only-to-its-providers-endpoint
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (catalog-refused owner-call wrong-catalogs)
  (catalog-refused admin-call wrong-catalogs)
::
++  test-a-catalog-request-needs-a-credential-with-a-catalog
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (catalog-refused owner-call uncatalogued)
  (catalog-refused admin-call uncatalogued)
::
++  test-a-providers-own-catalog-gets-its-key-without-redirects
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (catalog-sent owner-call own-catalogs)
  (catalog-sent admin-call own-catalogs)
::
::  Redirects
::
++  test-a-context-catalog-request-does-not-follow-redirects
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  saved  fixture
  =.  url.defaults.saved  'https://api.openai.com/v1/responses'
  ;<  loaded=(list card)  bind:m  (setup saved)
  =/  sent
    %+  skim  (requests loaded)
    |=(r=http-card:renew ?=([%model-context %openai *] wire.r))
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ?>  ?=(^ sent)
  ;<  ~  bind:m  (ex-equal !>(url.request.i.sent) !>('https://api.openai.com/v1/models'))
  (ex-equal !>(outbound-config.i.sent) !>([0 3]))
::
++  test-an-mcp-request-does-not-follow-redirects
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  registry=(map mcp-server-id:h mcp-server:h)
    (my ~[['docs' ['Docs' 'https://mcp.example.com/mcp' ~ &]]])
  =/  b=bowl:gall  *bowl:gall
  =/  call=tool-call:h  ['c' 'call_mcp_tool' '{"server":"docs","name":"search","arguments":"{}"}']
  =/  made  (~(mcp-card effects [b(our ~zod) registry]) 's' 1 call ~[[%mcp 'docs']])
  =/  sent  (requests (drop made))
  ;<  ~  bind:m  (ex-equal !>((lent sent)) !>(1))
  ?>  ?=(^ sent)
  ;<  ~  bind:m  (ex-equal !>(url.request.i.sent) !>('https://mcp.example.com/mcp'))
  (ex-equal !>(outbound-config.i.sent) !>([0 3]))
--
