::  Headless demo ships have Eyre and Groups, but no Docket. Serve the
::  unmodified Messenger build from our own Clay desk behind Eyre login.
/+  default-agent, bundle=messenger-assets
|%
+$  card  card:agent:gall
++  answer
  |=  [id=@ta code=@ud headers=header-list:http data=(unit octs)]
  ^-  (list card)
  =/  target=path  /http-response/[id]
  :~  [%give %fact ~[target] %http-response-header !>(`response-header:http`[code headers])]
      [%give %fact ~[target] %http-response-data !>(data)]
      [%give %kick ~[target] ~]
  ==
++  serve
  |=  [our=@p now=@da id=@ta req=inbound-request:eyre]
  ^-  (list card)
  =/  no-store=header-list:http  ~[['cache-control' 'no-store']]
  ?.  ?=(?(%'GET' %'HEAD') method.request.req)
    (answer id 405 [['allow' 'GET, HEAD'] no-store] ~)
  =/  url  (trip url.request.req)
  =/  route  (crip (scag (fall (find "?" url) (lent url)) url))
  =/  root  '/apps/groups/'
  =/  main  |(=('/apps/groups' route) =(root (end [3 (met 3 root)] route)))
  ?.  |(main =('/session.js' route))  (answer id 404 no-store ~)
  ?.  authenticated.req
    ?.  main  (answer id 401 no-store ~)
    =/  login  (cat 3 '/~/login?redirect=' (crip (en-urlt:html url)))
    (answer id 302 [['location' login] no-store] ~)
  =/  headers=header-list:http
    :~  ['content-security-policy' csp:bundle]
        ['x-content-type-options' 'nosniff']
        ['referrer-policy' 'same-origin']
        ['cross-origin-opener-policy' 'same-origin']
        ['cross-origin-embedder-policy' 'credentialless']
        ['cross-origin-resource-policy' 'same-origin']
    ==
  =/  initial  =(%'GET' method.request.req)
  ?:  |(=('/session.js' route) =('/apps/groups/desk.js' route))
    =/  js=@t
      ?:  =('/apps/groups/desk.js' route)  'window.desk="groups";'
      =/  name  (scot %p our)
      (rap 3 'window.ship="' (rsh 3 name) '";window.our="' name '";' ~)
    %:  answer  id  200
      [['content-type' 'text/javascript; charset=utf-8'] (weld no-store headers)]
      ?:(initial `(as-octs:mimes:html js) ~)
    ==
  ::  Vite emits absolute asset paths. Missing chunks must fail as 404s.
  ::  Navigation and refresh of a profile, DM, artifact or thread get HTML.
  =/  got  (~(get by files:bundle) route)
  =/  asset=(unit file:bundle)
    ?^  got  got
    ?:  =('/apps/groups/assets/' (end [3 20] route))  ~
    =/  html
      %+  lien  header-list.request.req
      |=  [k=@t v=@t]
      &(=('accept' (crip (cass (trip k)))) ?=(^ (find "text/html" (trip v))))
    ?.  |(html =(~ (find "." (trip route))))  ~
    (~(get by files:bundle) '/apps/groups/index.html')
  ?~  asset  (answer id 404 no-store ~)
  =/  dest  (en-beam [our %messenger da+now] /web/[key.u.asset]/webasset)
  ?.  .^(? %cu dest)  (answer id 404 no-store ~)
  =/  cache  ?:(hashed.u.asset 'private, max-age=31536000, immutable' 'private, no-cache')
  =.  headers  [['content-type' mime.u.asset] ['cache-control' cache] headers]
  =?  headers  |(=('/apps/groups/sw-1.js' route) =('/apps/groups/sw.js' route))
    [['service-worker-allowed' root] headers]
  (answer id 200 headers ?:(initial `.^(octs %cx dest) ~))
--
^-  agent:gall
|_  =bowl:gall
+*  this  .
    def  ~(. (default-agent this %.n) bowl)
++  on-init
  :_  this
  :~  [%pass /eyre/groups %arvo %e %connect [~ /apps/groups] dap.bowl]
      [%pass /eyre/session %arvo %e %connect [~ /session] dap.bowl]
      [%pass /eyre/script %arvo %e %connect [~ ~[`@ta`'session.js']] dap.bowl]
  ==
++  on-save  !>(~)
++  on-load
  |=  old=vase
  on-init
++  on-poke
  |=  [=mark =vase]
  ^-  (quip card _this)
  ?.  =(%handle-http-request mark)  (on-poke:def mark vase)
  ::  Eyre uses a guest identity for both the watch and the request before
  ::  sign-in. A reply must have just one listener, the requesting identity.
  ::  Only the authenticated owner can receive the app, assets or session JS.
  =/  [id=@ta req=inbound-request:eyre]  !<([@ta inbound-request:eyre] vase)
  =/  target=path  /http-response/[id]
  =/  watchers
    %+  skim  ~(val by sup.bowl)
    |=([who=@p at=path] =(target at))
  ?>  =(~[[src.bowl target]] watchers)
  =.  authenticated.req  &(=(src.bowl our.bowl) authenticated.req)
  [(serve our.bowl now.bowl id req) this]
++  on-watch
  |=  =path
  ^-  (quip card _this)
  ?>  ?=([%http-response @ ~] path)
  `this
++  on-arvo
  |=  [=wire =sign-arvo]
  ?.  ?=([%eyre %bound *] sign-arvo)  (on-arvo:def wire sign-arvo)
  ~?  !accepted.sign-arvo  [dap.bowl %eyre-binding-unavailable binding.sign-arvo]
  `this
++  on-leave  on-leave:def
++  on-agent  on-agent:def
++  on-peek  on-peek:def
++  on-fail  on-fail:def
--
