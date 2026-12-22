::  The owner holds service registrations. A bot holds only permissions.
/-  vf=harness-fleet
/+  *test-agent, fleet=harness-fleet
/=  head  /app/harness
/=  regular  /tests-integration/harness-schedule
/=  tasks  /tests-integration/harness-fleet-schedule
|%
++  edit
  |=  command=json
  (do-poke %harness-fleet-1 !>(command))
++  test-new-services-default-to-everyone-and-an-exclusion-survives-reload
  %-  eval-mare
  =/  m  (mare ,~)
  ;<  ~  bind:m  start:tasks
  ;<  *  bind:m
    %-  edit
    %-  need
    (de:json:html '{"op":"register-mcp","id":"custom-test","name":"Board","url":"https://example.org/mcp","secret":"test-only"}')
  ;<  original=vase  bind:m  get-save
  ;<  *  bind:m  (do-load head `original)
  ;<  current=vase  bind:m  get-save
  =/  record  !<(archive-9:vf current)
  =/  saved  home.previous.previous.previous.previous.previous.record
  =/  id  'custom-test'
  =/  entry  (~(got by mcp-servers.primary.saved) id)
  =/  key  (need (connector:fleet id entry))
  ;<  ~  bind:m  (ex-equal !>((~(has in everyone.services.record) key)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(destinations.services.record) !>(~))
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec:(~(got by bots.saved) ~nec) key)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec:(~(got by bots.saved) ~bud) key)) !>(&))
  =/  grant
    %-  pairs:enjs:format
    :~  ['op' %s 'connector']  ['bot' %s '~bud']  ['name' %s id]
        ['permission' %s key]  ['enabled' %b |]
    ==
  ;<  *  bind:m  (edit grant)
  ;<  =vase  bind:m  get-save
  ;<  *  bind:m  (do-load head `vase)
  ;<  live=archive:vf  bind:m  snapshot:tasks
  =/  dawn  (~(got by bots.live) ~nec)
  =/  dusk  (~(got by bots.live) ~bud)
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec.dawn key)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec.dusk key)) !>(|))
  ;<  ~  bind:m  (ex-equal !>([mcp-servers.head.dawn mcp-servers.head.dusk]) !>([~ ~]))
  ;<  *  bind:m
    %-  edit
    %-  pairs:enjs:format
    ~[['op' %s 'remove-mcp'] ['id' %s id] ['permission' %s key]]
  ;<  done=archive:vf  bind:m  snapshot:tasks
  =/  next  (~(got by bots.done) ~nec)
  ;<  ~  bind:m  (ex-equal !>((~(has by mcp-servers.primary.done) id)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec.next key)) !>(|))
  ;<  ~  bind:m  (ex-equal !>(epoch.spec.next) !>(+(epoch.spec.dawn)))
  (ex-equal !>(spec:(~(got by bots.done) ~bud)) !>(spec.dusk))
::  The owner's existing subscription survives a reload.
::
++  watch-oauth
  %-  jab-bowl
  |=  bowl=bowl:gall
  bowl(wex (~(put by wex.bowl) [/fleet-oauth ~zod %oauth] [& /grants]))
++  test-renewal-keeps-bot-and-workspace-grants-but-a-new-login-clears-both
  %-  eval-mare
  =/  m  (mare ,~)
  =/  key  'oauth/docs/key'
  =/  other  'oauth/docs-extra/key'
  =/  home  fixture:tasks
  =/  dawn  (~(got by bots.home) ~nec)
  =.  tools.spec.dawn  (~(put in tools.spec.dawn) key)
  =.  bots.home  (~(put by bots.home) ~nec dawn)
  =/  saved  *archive-9:vf
  =.  home.previous.previous.previous.previous.previous.saved  home
  =/  room  (my ~[['~zod/team' 0v1]])
  =.  destinations.services.saved  (my ~[[key room] [other room]])
  =.  accounts.services.saved  (my ~[['docs' ~2026.1.1]])
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  ~  bind:m  watch-oauth
  ;<  *  bind:m
    (do-agent /fleet-oauth [~zod %oauth] [%fact %oauth-update !>([%grant-refreshed %docs 'ignored'])])
  ;<  first=vase  bind:m  get-save
  =/  renewed  !<(archive-9:vf first)
  =*  live  home.previous.previous.previous.previous.previous.renewed
  ;<  ~  bind:m  (ex-equal !>(services.renewed) !>(services.saved))
  ;<  ~  bind:m  (ex-equal !>(spec:(~(got by bots.live) ~nec)) !>(spec.dawn))
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec:(~(got by bots.live) ~bud) key)) !>(|))
  ::  A replacement can arrive with no removal and identical scopes.
  ;<  *  bind:m
    (do-agent /fleet-oauth [~zod %oauth] [%fact %oauth-update !>([%grant-added %docs 'ignored'])])
  ;<  last=vase  bind:m  get-save
  =/  changed  !<(archive-9:vf last)
  =*  next  home.previous.previous.previous.previous.previous.changed
  ;<  ~  bind:m  (ex-equal !>(destinations.services.changed) !>((my ~[[other room]])))
  ;<  ~  bind:m  (ex-equal !>((~(got by accounts.services.changed) 'docs')) !>(t0:regular))
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec:(~(got by bots.next) ~nec) key)) !>(|))
  (ex-equal !>(spec:(~(got by bots.next) ~bud)) !>(spec:(~(got by bots.home) ~bud)))
++  test-oauth-removal-fences-only-affected-bots
  %-  eval-mare
  =/  m  (mare ,~)
  =/  saved  fixture:tasks
  =/  dawn  (~(got by bots.saved) ~nec)
  =/  a  'oauth/docs/key'
  =/  b  'oauth/docs-extra/key'
  =.  tools.spec.dawn  (~(gas in tools.spec.dawn) ~[a b])
  =.  bots.saved  (~(put by bots.saved) ~nec dawn)
  ;<  ~  bind:m  prepare:regular
  ;<  *  bind:m  (do-load head `!>(saved))
  ;<  ~  bind:m  watch-oauth
  ;<  *  bind:m
    (do-agent /fleet-oauth [~zod %oauth] [%fact %oauth-update !>([%grant-refreshed %docs 'ignored'])])
  ;<  renewed=archive:vf  bind:m  snapshot:tasks
  ;<  ~  bind:m  (ex-equal !>(spec:(~(got by bots.renewed) ~nec)) !>(spec.dawn))
  ;<  *  bind:m
    (do-agent /fleet-oauth [~zod %oauth] [%fact %oauth-update !>([%grant-removed %docs])])
  ;<  removed=vase  bind:m  get-save
  =/  marker  !<(archive-9:vf removed)
  ;<  ~  bind:m  (ex-equal !>((~(has by accounts.services.marker) 'docs')) !>(&))
  ;<  *  bind:m  (do-load head `removed)
  ;<  restored=vase  bind:m  get-save
  =/  reloaded  !<(archive-9:vf restored)
  ;<  ~  bind:m  (ex-equal !>(accounts.services.reloaded) !>(accounts.services.marker))
  =/  done  home.previous.previous.previous.previous.previous.reloaded
  =/  next  (~(got by bots.done) ~nec)
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec.next a)) !>(|))
  ;<  ~  bind:m  (ex-equal !>((permitted:fleet spec.next b)) !>(&))
  ;<  ~  bind:m  (ex-equal !>(epoch.spec.next) !>(+(epoch.spec.dawn)))
  ;<  ~  bind:m  (ex-equal !>(epoch.spec:(~(got by bots.done) ~bud)) !>(0))
  ;<  *  bind:m  (do-agent /fleet-oauth [~zod %oauth] [%kick ~])
  ;<  latest=vase  bind:m  get-save
  =/  disconnected  !<(archive-9:vf latest)
  =/  lost  home.previous.previous.previous.previous.previous.disconnected
  ;<  ~  bind:m  (ex-equal !>((~(has by accounts.services.disconnected) 'docs')) !>(&))
  (ex-equal !>((permitted:fleet spec:(~(got by bots.lost) ~nec) b)) !>(|))
--
