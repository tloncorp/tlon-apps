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
  =/  =request:http
    [%'GET' (rap 3 '/apps/groups/~/fetch/' mode '/' (scot %uw url) ~) hes ~]
  handle-http-request+!>([id `inbound-request:eyre`[& & ipv4+.127.0.0.1 request]])
::  +request-card: the one outbound request among a poke's cards
::
::    /lib/verb adds its own facts, so pick the request out by shape.
::
++  request-card
  |=  caz=(list card)
  ^-  [=wire =request:http]
  =/  reqs
    %+  murn  caz
    |=  car=card
    ?.  ?=([%pass * %arvo %i %request *] car)  ~
    `[p.car request.q.car]
  ?>  ?=([* ~] reqs)
  i.reqs
::  +finished: an iris response with no body
::
++  finished
  |=  [status=@ud hes=header-list:http]
  ^-  sign-arvo
  [%iris %http-response %finished [status hes] ~]
::  +status: the status code a response card sequence gives
::
++  status
  |=  caz=(list card)
  ^-  (unit @ud)
  |-
  ?~  caz  ~
  ?.  ?=([%give %fact * %http-response-header *] i.caz)  $(caz t.caz)
  `status-code:!<(response-header:http q.cage.p.i.caz)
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
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 %meta safe ~))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(url.request.out) !>(safe))
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 302 ['location' lan]~))
  ::  %meta reports the upstream outcome in the body, over a 200
  ::
  ;<  ~  bind:m  (ex-equal !>(?=(^ (find "\"status\":500" (body caz)))) !>(&))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 %meta safe ~))
  ;<  ~  bind:m  (ex-equal !>(url.request:(request-card caz)) !>(safe))
  ::  and a private target asked for directly is refused outright
  ::
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e3 %meta lan ~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`400))
  ::  shared address space (cgnat, tailscale) is private too
  ::
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e4 %meta 'http://100.64.0.1/' ~))
  (ex-equal !>((status caz)) !>(`400))
::  +test-raw-retired: the relay endpoints are gone, not silently relaying
::
++  test-raw-retired
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 %raw safe ~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`404))
  =/  =request:http
    [%'GET' (rap 3 '/apps/groups/~/proxy/' (scot %uw safe) ~) ~ ~]
  ;<  caz=(list card)  bind:m
    %+  do-poke  %handle-http-request
    !>([~.e2 `inbound-request:eyre`[& & ipv4+.127.0.0.1 request]])
  (ex-equal !>((status caz)) !>(`404))
::  +test-metagrab-alias: the legacy endpoint still serves %meta
::
++  test-metagrab-alias
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  =/  =request:http
    [%'GET' (rap 3 '/apps/groups/~/metagrab/' (scot %uw safe) ~) ~ ~]
  ;<  caz=(list card)  bind:m
    %+  do-poke  %handle-http-request
    !>([~.e1 `inbound-request:eyre`[& & ipv4+.127.0.0.1 request]])
  (ex-equal !>(url.request:(request-card caz)) !>(safe))
::  +image: an iris response carrying a body of a given type
::
++  image
  |=  [status=@ud hes=header-list:http typ=@t =octs]
  ^-  sign-arvo
  [%iris %http-response %finished [status hes] `[typ octs]]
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
  =/  hes=header-list:http
    ~[['cookie' 'urbauth-~zod=secret'] ['authorization' 'Basic eA=='] ['referer' 'https://ship/']]
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 %image png hes))
  =/  out  (request-card caz)
  ;<  ~  bind:m  (ex-equal !>(url.request.out) !>(png))
  ;<  ~  bind:m
    %+  ex-equal  !>(header-list.request.out)
    !>(`header-list:http`~[['accept' 'image/*'] ['user-agent' 'chrome/123.0.0.0']])
  =/  up=header-list:http
    ~[['set-cookie' 'urbauth-~zod=evil'] ['strict-transport-security' 'max-age=1']]
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (image 200 up 'image/PNG; charset=binary' (as-octs:mimes:html 'png!')))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`200))
  ;<  ~  bind:m  (ex-equal !>((body caz)) !>("png!"))
  %+  ex-equal  !>((response-headers caz))
  !>  ^-  header-list:http
  :~  ['content-type' 'image/png']
      ['x-content-type-options' 'nosniff']
      ['content-security-policy' 'sandbox']
  ==
::  +test-image-refuses-documents: svg and html never come back
::
++  test-image-refuses-documents
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 %image safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (image 200 ~ 'image/svg+xml' (as-octs:mimes:html '<svg/>')))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`415))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 %image safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (image 200 ~ 'text/html' (as-octs:mimes:html '<p>')))
  (ex-equal !>((status caz)) !>(`415))
::  +test-image-redirects-are-guarded: each hop passes the address guard
::
++  test-image-redirects-are-guarded
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 %image safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 302 ['location' lan]~))
  ;<  ~  bind:m  (ex-equal !>((status caz)) !>(`400))
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e2 %image safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m  (do-arvo wire.out (finished 302 ['location' '/b.png']~))
  (ex-equal !>(url.request:(request-card caz)) !>('https://example.com/b.png'))
::  +test-image-size-cap: a body over the cap is refused
::
++  test-image-size-cap
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap fetch-agent)
  ;<  caz=(list card)  bind:m  (do-poke (get ~.e1 %image safe ~))
  =/  out  (request-card caz)
  ;<  caz=(list card)  bind:m
    (do-arvo wire.out (image 200 ~ 'image/png' [+((mul 10 (bex 20))) 0]))
  (ex-equal !>((status caz)) !>(`413))
--
