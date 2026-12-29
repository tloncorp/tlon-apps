/+  *test-agent, test
/=  fetch-agent  /app/fetch
|%
++  dap  %fetch-test
++  safe  'https://example.com/'
++  lan   'http://192.168.1.1/'
::  +get: an inbound request for one of our endpoints
::
++  get
  |=  [id=@ta mode=@ta url=@t hes=header-list:http]
  ^-  cage
  (get-path id (rap 3 '/apps/groups/~/' mode '/' (scot %uw url) ~) hes)
::
++  get-path
  |=  [id=@ta pax=@t hes=header-list:http]
  ^-  cage
  =/  =request:http  [%'GET' pax hes ~]
  handle-http-request+!>([id `inbound-request:eyre`[& & ipv4+.127.0.0.1 request]])
::  +requests: the outbound requests among a poke's cards
::
::    /lib/verb adds its own facts, so pick the requests out by shape.
::
++  requests
  |=  caz=(list card)
  ^-  (list [=wire =request:http])
  %+  murn  caz
  |=  car=card
  ?.  ?=([%pass * %arvo %i %request *] car)  ~
  `[p.car request.q.car]
::  +request-card: the one outbound request among a poke's cards
::
++  request-card
  |=  caz=(list card)
  ^-  [=wire =request:http]
  =/  reqs  (requests caz)
  ?>  ?=([* ~] reqs)
  i.reqs
::  +finished: an iris response with no body
::
++  finished
  |=  [status=@ud hes=header-list:http]
  ^-  sign-arvo
  [%iris %http-response %finished [status hes] ~]
::  +with-body: an iris response carrying a body of a given type
::
++  with-body
  |=  [status=@ud hes=header-list:http typ=@t =octs]
  ^-  sign-arvo
  [%iris %http-response %finished [status hes] `[typ octs]]
::  +status: the status code a response card sequence gives
::
++  status
  |=  caz=(list card)
  ^-  (unit @ud)
  |-
  ?~  caz  ~
  ?.  ?=([%give %fact * %http-response-header *] i.caz)  $(caz t.caz)
  `status-code:!<(response-header:http q.cage.p.i.caz)
::  +answered: the eyre requests a card sequence answers
::
++  answered
  |=  caz=(list card)
  ^-  (set path)
  =|  out=(set path)
  |-
  ?~  caz  out
  ?.  ?=([%give %fact * %http-response-header *] i.caz)  $(caz t.caz)
  $(caz t.caz, out (~(gas in out) paths.p.i.caz))
::  +body: the response body a response card sequence gives, as text
::
++  body
  |=  caz=(list card)
  ^-  tape
  |-
  ?~  caz  ~
  ?.  ?=([%give %fact * %http-response-data *] i.caz)  $(caz t.caz)
  =+  !<(dat=(unit octs) q.cage.p.i.caz)
  ?~(dat ~ (trip q.u.dat))
::  +response-headers: the headers a response card sequence gives
::
++  response-headers
  |=  caz=(list card)
  ^-  header-list:http
  |-
  ?~  caz  ~
  ?.  ?=([%give %fact * %http-response-header *] i.caz)  $(caz t.caz)
  headers:!<(response-header:http q.cage.p.i.caz)
::
++  has
  |=  [caz=(list card) txt=tape]
  ^-  ?
  ?=(^ (find txt (body caz)))
::  +test-bindings: both endpoints are bound to us on install
::
++  test-bindings
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  caz=(list card)  bind:m  (do-init dap fetch-agent)
  ;<  ~  bind:m
    %+  ex-equal
      !>((skim caz |=(c=card ?=([%pass [%eyre *] *] c))))
    !>  ^-  (list card)
    :~  [%pass /eyre/bind/fetch %arvo %e %connect [~ /apps/groups/~/fetch] dap]
        [%pass /eyre/bind/metagrab %arvo %e %connect [~ /apps/groups/~/metagrab] dap]
    ==
  ::  and the old path serves %meta
  ::
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 %metagrab safe ~))
  (ex-equal !>(url.request:(request-card caz)) !>(safe))
::  +test-only-our-ship: nobody else can make us fetch
::
++  test-only-our-ship
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(src ~nec)))
  (ex-fail (do-poke (get ~.e1 'fetch/meta' safe ~)))
::  +test-refusal-status: a refused target is a 403, a malformed one a 400
::
++  test-refusal-status
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/meta' lan ~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`403))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 'fetch/image' lan ~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`403))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e3 'fetch/meta' 'https://en.wikipedia.org/wiki/Urbit#History' ~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`400))
  ;<  caz=(list card)  bind:m  (do-poke (get-path ~.e4 '/apps/groups/~/fetch/meta/nope' ~))
  (ex-equal !>((status caz)) !>(`400))
::  +test-unsafe-redirect-not-cached: a refused redirect stays refused
::
::  a safe target that redirects into private space is answered with a
::  500 result, and is not cached: asking again fetches the safe target anew
::  rather than following a cached redirect to the private one.
::
++  test-unsafe-redirect-not-cached
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/meta' safe ~))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(url.request.out) !>(safe))
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 302 ['location' lan]~))
  ::  %meta reports the upstream outcome in the body, over a 200
  ::
  ;<  ~  bind:m  (ex-equal !>((has caz "\"status\":500")) !>(&))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 'fetch/meta' safe ~))
  (ex-equal !>(url.request:(request-card caz)) !>(safe))
::  +test-meta-shares-and-caches: two callers share one fetch, and a third
::  is served from the cache
::
++  test-meta-shares-and-caches
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/meta' safe ~))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(method.request.out) !>(%'HEAD'))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 'fetch/meta' safe ~))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  ::  an html page is fetched in full and parsed
  ::
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (finished 200 ['content-type' 'text/html']~))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(method.request.out) !>(%'GET'))
  =/  page  '<html><head><title>Hello there</title></head></html>'
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (with-body 200 ~ 'text/html' (as-octs:mimes:html page)))
  ;<  ~  bind:m
    %+  ex-equal  !>((answered caz))
    !>((silt `(list path)`~[/http-response/e1 /http-response/e2]))
  ;<  ~  bind:m  (ex-equal !>((has caz "Hello there")) !>(&))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e3 'fetch/meta' safe ~))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  (ex-equal !>((has caz "Hello there")) !>(&))
::  +test-meta-redirect-loop: a redirect back onto the trail is an error
::
++  test-meta-redirect-loop
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  =/  a  'https://a.example.com/'
  =/  b  'https://b.example.com/'
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/meta' a ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 302 ['location' b]~))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(url.request.out) !>(b))
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 302 ['location' a]~))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  (ex-equal !>((has caz "redirection loop")) !>(&))
::  +test-raw-retired: the relay endpoint is gone, not silently relaying
::
++  test-raw-retired
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/raw' safe ~))
  (ex-equal !>((status caz)) !>(`404))
::  +test-image-serves-only-our-headers: nothing of the caller's goes out,
::  nothing of upstream's headers comes back
::
++  test-image-serves-only-our-headers
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  =/  png  'https://example.com/a.png'
  =/  ours=header-list:http
    ~[['accept' 'image/*'] ['user-agent' 'chrome/123.0.0.0']]
  =/  hes=header-list:http
    ~[['cookie' 'urbauth-~zod=secret'] ['authorization' 'Basic eA=='] ['referer' 'https://ship/']]
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/image' png hes))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(request.out) !>(`request:http`[%'HEAD' png ours ~]))
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (finished 200 ~[['content-type' 'image/png'] ['content-length' '4']]))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(request.out) !>(`request:http`[%'GET' png ours ~]))
  =/  up=header-list:http
    ~[['set-cookie' 'urbauth-~zod=evil'] ['strict-transport-security' 'max-age=1']]
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (with-body 200 up 'image/PNG; charset=binary' (as-octs:mimes:html 'png!')))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`200))
  ;<  ~  bind:m  (ex-equal !>((body caz)) !>("png!"))
  %+  ex-equal  !>((response-headers caz))
  !>  ^-  header-list:http
  :~  ['content-type' 'image/png']
      ['x-content-type-options' 'nosniff']
      ['content-security-policy' 'sandbox']
  ==
::  +test-image-refuses-documents: svg and html never come back, whether
::  the HEAD probe says so or only the body does
::
++  test-image-refuses-documents
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/image' safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (finished 200 ['content-type' 'image/svg+xml']~))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`415))
  ::  a host that refuses HEAD gets the GET, and the body is checked
  ::
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 'fetch/image' safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 405 ~))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(method.request.out) !>(%'GET'))
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (with-body 200 ~ 'text/html' (as-octs:mimes:html '<p>')))
  (ex-equal !>((status caz)) !>(`415))
::  +test-image-redirects-are-guarded: each hop passes the address guard,
::  and the hops are capped
::
++  test-image-redirects-are-guarded
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/image' safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 302 ['location' lan]~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`403))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 'fetch/image' safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 302 ['location' '/b.png']~))
  =/  out  (request-card caz)
  ;<  ~  bind:m
    (ex-equal !>([method url]:request.out) !>([%'HEAD' 'https://example.com/b.png']))
  ::  a url redirecting to itself stops at the hop cap
  ::
  =/  last=wire  /image/e2/5/head/(scot %t safe)
  ;<  caz=(list card)  bind:m  (do-arvo last (finished 302 ['location' safe]~))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  (ex-equal !>((status caz)) !>(`502))
::  +test-image-size-cap: an image over the cap is refused, before the GET
::  when the HEAD probe gives its length, and after it otherwise
::
++  test-image-size-cap
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  =/  big  +((mul 10 (bex 20)))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 'fetch/image' safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (finished 200 ~[['content-type' 'image/gif'] ['content-length' (crip (a-co:co big))]]))
  ;<  ~  bind:m  (ex-equal !>((requests caz)) !>(~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`413))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 'fetch/image' safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 200 ['content-type' 'image/gif']~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (with-body 200 ~ 'image/gif' [big 0]))
  (ex-equal !>((status caz)) !>(`413))
--
