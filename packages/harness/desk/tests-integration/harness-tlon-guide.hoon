::  Tlon's paragraph and product guide against the real /app/harness head:
::  the turns of a Tlon conversation that can read skills carry both and
::  read the guide from the desk; other conversations and requests do not.
::  -test /=harness=/tests-integration/harness-tlon-guide
/-  h=harness, adapter=harness-adapter, t=harness-tlon, renew=harness-oauth,
    *harness-store
/+  *test-agent, defaults=harness-defaults, hl=harness, hp=harness-provider,
    w=harness-provider-wire, tg=harness-tlon-guide, local-mcp=harness-local-mcp
/=  head  /app/harness
|%
++  t0  ~2026.12.9..12.00.00
::  Every file in any desk exists and holds the path it was read at, so a
::  read the guide does not allow would show in a tool result.
::
++  scries
  |=  =path
  ^-  (unit vase)
  ?:  ?=([%gu @ %harness-tlon @ %$ ~] path)  `!>(&)
  ?:  ?=([%gx @ %harness-tlon @ %main @ %noun ~] path)  `!>(`(unit @t)`~)
  ?:  ?=([%gx @ %harness-tlon @ %peer-trust %noun ~] path)
    `!>(`peer-trust:t`[[& `~nec ~ %mentions ~ ~ ~ ~ & ~ ~] |])
  ?:  ?=([%gx @ %harness-tlon @ %authority *] path)
    `!>(`hand-authority:adapter`[& ~])
  ?:  ?=([%gx @ %harness-tlon @ %admin @ %noun ~] path)
    `!>(=('owner-dm' i.t.t.t.t.t.path))
  ?:  ?=([%gx @ %harness-tlon @ %browser-owner %owner-dm %noun ~] path)
    `!>(`(unit [@t @t @t])`[~ 'b-owner-dm' 'dm/~nec' '~nec'])
  ?:  ?=([%cu *] path)  `!>(&)
  ?:  ?=([%cq *] path)  `!>(`wain`~[(crip (spud path))])
  `!>(|)
++  base-config
  ^-  config:h
  =/  cfg  builtin-config:defaults
  %=  cfg
    url  'http://127.0.0.1:1/completions'
    key  ''
    model  'fixture'
    system  'Fixture instructions.'
  ==
++  base-state
  ^-  current-state
  =/  s=current-state  *current-state
  =.  defaults.s  base-config
  =.  bindings.hands.s
    %-  my
    :~  ['b-owner-dm' ['tlon' 'dm/~nec' 'owner-dm' ~['~nec'] &]]
        ['b-guest-dm' ['tlon' 'dm/~bus' 'guest-dm' ~['~bus'] &]]
        ['b-owner-hand' ['custom' 'room/owner' 'owner-hand' ~['~nec'] &]]
        ['b-channel' ['tlon' 'chat/~zod/room' 'channel' ~['~nec' '~bus'] &]]
    ==
  s
++  owner-dm  ^-  input-source:h  [%hand 'b-owner-dm' 'tlon' 'dm/~nec' 'ev1' '~nec']
++  guest-dm  ^-  input-source:h  [%hand 'b-guest-dm' 'tlon' 'dm/~bus' 'ev1' '~bus']
++  owner-hand  ^-  input-source:h  [%hand 'b-owner-hand' 'custom' 'room/owner' 'ev1' '~nec']
++  channel  ^-  input-source:h  [%hand 'b-channel' 'tlon' 'chat/~zod/room' 'ev1' '~nec']
++  read-call
  |=  [id=@t name=@t]
  ^-  tool-call:h
  [id 'read_skill' (en:json:html (pairs:enjs:format ~[['name' %s name]]))]
::  A conversation whose model has asked to read the guide's entry skill.
::
++  asking
  |=  [source=input-source:h actor=@p tools=(list tool-grant:h)]
  ^-  session:h
  =/  cfg=config:h  base-config
  =.  tools.cfg  tools
  =/  input=admitted-input:h  [0v1 source `actor ~ t0 [%user 'What is Tlon?']]
  =/  log=(list event:h)
    :~  [%llm-completed 1 %tool-calls [1 1] [%assistant '' ~[(read-call 'c1' name:tg)]]]
        [%llm-requested 1 %turn]
        [%input-received input]
        [%config-replaced (pin:hl cfg)]
    ==
  [log 2]
++  start
  |=  saved=current-state
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m
    (jab-bowl |=(b=bowl b(our ~zod, src ~zod, dap %harness, now t0, byk [~zod %harness [%da t0]])))
  ;<  ~  bind:m  (set-scry-gate scries)
  ;<  *  bind:m  (do-load head `!>(saved))
  (pure:m ~)
++  requests
  |=  caz=(list card)
  ^-  (list http-card:renew)
  %+  murn  caz
  |=  c=card
  ^-((unit http-card:renew) ?:(?=([%pass [%llm *] %arvo %i %request *] c) `c ~))
++  body
  |=  c=http-card:renew
  ^-  json
  (need (de:json:html q:(need body.request.c)))
++  kind
  |=  c=http-card:renew
  ^-  @t
  ?>  ?=([%llm @ @ @ ~] wire.c)
  i.t.t.t.wire.c
::  The system messages of a chat request: its instructions, then any
::  catalog.
::
++  systems
  |=  c=http-card:renew
  ^-  (list @t)
  =/  messages  (need (get:w (body c) 'messages'))
  ?>  ?=(%a -.messages)
  %+  murn  p.messages
  |=  message=json
  ?.  =('system' (str:w message 'role'))  ~
  `(str:w message 'content')
++  tool-results
  |=  sid=@t
  =/  m  (mare ,(list @t))
  ^-  form:m
  ;<  =vase  bind:m  get-save
  =/  log  log:(~(got by sessions:!<(current-state vase)) sid)
  %-  pure:m
  %-  flop
  %+  murn  log
  |=  =event:h
  ?.  ?=(%tool-completed -.event)  ~
  `body.event
::  Retry .sid's turn, which runs its read_skill call and sends the next
::  request.
::
++  run
  |=  [saved=current-state sid=@t]
  =/  m  (mare ,[read=@t sent=http-card:renew])
  ^-  form:m
  ;<  ~  bind:m  (start saved)
  ;<  caz=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%retry sid]))
  ;<  results=(list @t)  bind:m  (tool-results sid)
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ?>  ?=(^ results)
  (pure:m [(rear results) i.sent])
++  has
  |=  [needle=@t hay=@t]
  ^-  ?
  ?=(^ (find (trip needle) (trip hay)))
++  guide-line  (rap 3 ~['- ' name:tg ': ' description:tg '\0a'])
++  read-at
  |=  file=path
  ^-  @t
  (crip (spud (weld /cq/(scot %p ~zod)/harness/(scot %da t0) (weld root:tg file))))
::  Which form of the paragraph a request's instructions end with, if any,
::  and whether its catalog lists the guide
::
++  carries-guide
  |=  sent=http-card:renew
  ^-  [paragraph=?(%none %private %shared) listed=?]
  =/  texts  (systems sent)
  ?>  ?=(^ texts)
  =/  ends  |=(private=? (has (rap 3 ~['Fixture instructions.\0a\0a' (tlon-paragraph:hp private)]) i.texts))
  :_  (lien t.texts |=(text=@t (has guide-line text)))
  ?:  (ends &)  %private
  ?:  (ends |)  %shared
  %none
::  A model's answer that reads one of the guide's files
::
++  reading
  |=  name=@t
  ^-  client-response:iris
  =/  call=json
    %-  pairs:enjs:format
    :~  ['id' %s 'c2']
        ['type' %s 'function']
        :-  'function'
        %-  pairs:enjs:format
        :~  ['name' %s 'read_skill']
            ['arguments' %s (en:json:html (pairs:enjs:format ~[['name' %s name]]))]
        ==
    ==
  =/  answer=json
    %-  pairs:enjs:format
    :~  :-  'choices'
        :-  %a
        :_  ~
        %-  pairs:enjs:format
        :~  ['message' (pairs:enjs:format ~[['role' %s 'assistant'] ['content' %s ''] ['tool_calls' %a ~[call]]])]
            ['finish_reason' %s 'tool_calls']
        ==
        ['usage' (pairs:enjs:format ~[['prompt_tokens' (numb:enjs:format 4)] ['completion_tokens' (numb:enjs:format 1)]])]
    ==
  [%finished [200 ~] `['application/json' (as-octs:mimes:html (en:json:html answer))]]
::
::  The owner's DM turn ends its instructions with the paragraph, lists the
::  guide, and reads its files from this desk; the next turn's instructions
::  and catalog are the same.
::
++  test-an-owner-tlon-turn-carries-the-guide-and-reads-it-from-the-desk
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  base-state
  =.  sessions.s  (my ~[['owner-dm' (asking owner-dm ~nec ~[%web %tlon])]])
  ;<  [read=@t sent=http-card:renew]  bind:m  (run s 'owner-dm')
  ;<  ~  bind:m  (ex-equal !>(read) !>((read-at /skill/txt)))
  ;<  ~  bind:m  (ex-equal !>((carries-guide sent)) !>([%private &]))
  ;<  caz=(list card)  bind:m
    (do-arvo wire.sent [%iris %http-response (reading 'tlon-product-guide/references/index.md')])
  ;<  results=(list @t)  bind:m  (tool-results 'owner-dm')
  ;<  ~  bind:m  (ex-equal !>((rear results)) !>((read-at /references/index/txt)))
  =/  next  (requests caz)
  ?>  ?=([* ~] next)
  (ex-equal !>((systems i.next)) !>((systems sent)))
++  test-browser-skills-follow-the-owner-dm-browser-grant
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  base-state
  =.  mcp-servers.s  (my ~[['kernel-browser' ['Kernel' 'https://kernel.test/mcp' ~ &]]])
  =.  sessions.s
    %-  my
    :~  ['owner-dm' (asking owner-dm ~nec ~[%skills])]
        ['guest-dm' (asking guest-dm ~bus ~[%skills])]
    ==
  =/  name  'kernel-browser-secure-entry'
  ;<  [read=@t sent=http-card:renew]  bind:m  (run s 'owner-dm')
  =/  catalog  (rap 3 (systems sent))
  ;<  ~  bind:m  (ex-equal !>((has '- kernel-browser: ' catalog)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((has '- kernel-browser-secure-entry: ' catalog)) !>(&))
  ;<  ~  bind:m  (ex-equal !>((has '- kernel-browser-payments: ' catalog)) !>(&))
  ;<  caz=(list card)  bind:m  (do-arvo wire.sent [%iris %http-response (reading name)])
  ;<  results=(list @t)  bind:m  (tool-results 'owner-dm')
  ;<  ~  bind:m  (ex-equal !>((has '/skills/kernel-browser-secure-entry/txt' (rear results))) !>(&))
  ;<  [other=@t guest=http-card:renew]  bind:m  (run s 'guest-dm')
  ;<  ~  bind:m  (ex-equal !>((has '- kernel-browser' (rap 3 (systems guest)))) !>(|))
  ;<  caz=(list card)  bind:m  (do-arvo wire.guest [%iris %http-response (reading name)])
  ;<  results=(list @t)  bind:m  (tool-results 'guest-dm')
  (ex-equal !>((rear results)) !>((cat 3 'error: no such skill: ' name)))
::  The owner's turn may use this ship's MCP proxy, so it lists the document
::  inspector and reads it from the desk; a guest granted only skills does
::  neither.
::
++  test-the-document-inspector-follows-the-proxy-grant
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  base-state
  =/  proxy  (id:local-mcp ~zod)
  =.  mcp-servers.s  (my ~[[proxy [proxy (url:local-mcp ~zod) ~ &]]])
  =.  sessions.s
    %-  my
    :~  ['owner-dm' (asking owner-dm ~nec ~[%skills])]
        ['guest-dm' (asking guest-dm ~bus ~[%skills])]
    ==
  =/  name  'document-inspector'
  ;<  [read=@t sent=http-card:renew]  bind:m  (run s 'owner-dm')
  ;<  ~  bind:m  (ex-equal !>((has '- document-inspector: ' (rap 3 (systems sent)))) !>(&))
  ;<  caz=(list card)  bind:m  (do-arvo wire.sent [%iris %http-response (reading name)])
  ;<  results=(list @t)  bind:m  (tool-results 'owner-dm')
  ;<  ~  bind:m  (ex-equal !>((has '/skills/document-inspector/txt' (rear results))) !>(&))
  ;<  [other=@t guest=http-card:renew]  bind:m  (run s 'guest-dm')
  ;<  ~  bind:m  (ex-equal !>((has '- document-inspector' (rap 3 (systems guest)))) !>(|))
  ;<  caz=(list card)  bind:m  (do-arvo wire.guest [%iris %http-response (reading name)])
  ;<  results=(list @t)  bind:m  (tool-results 'guest-dm')
  (ex-equal !>((rear results)) !>((cat 3 'error: no such skill: ' name)))
::  A guest's turn granted .tools with .servers registered: whether its
::  catalog lists the document inspector, and what reading it answers
::
++  inspector-turn
  |=  [servers=(map mcp-server-id:h mcp-server:h) tools=(list tool-grant:h)]
  =/  m  (mare ,[listed=? read=@t])
  ^-  form:m
  =/  s  base-state
  =.  mcp-servers.s  servers
  =.  sessions.s  (my ~[['guest-dm' (asking guest-dm ~bus tools)]])
  ;<  [* sent=http-card:renew]  bind:m  (run s 'guest-dm')
  ;<  *  bind:m  (do-arvo wire.sent [%iris %http-response (reading 'document-inspector')])
  ;<  results=(list @t)  bind:m  (tool-results 'guest-dm')
  (pure:m [(has '- document-inspector: ' (rap 3 (systems sent))) (rear results)])
::  A saved grant counts only while its server is enabled, and a server
::  under the proxy's id counts only at the proxy's URL.
::
++  test-the-document-inspector-needs-an-enabled-server-that-serves-it
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  proxy  (id:local-mcp ~zod)
  =/  missing  'error: no such skill: document-inspector'
  =/  server=mcp-server:h  ['Documents' 'https://inspector.example/mcp' ~ &]
  =/  doc  ~[%skills [%mcp 'doc-inspector']]
  ;<  served=[listed=? read=@t]  bind:m  (inspector-turn (my ~[['doc-inspector' server]]) doc)
  ;<  ~  bind:m  (ex-equal !>(listed.served) !>(&))
  ;<  ~  bind:m  (ex-equal !>((has '/skills/document-inspector/txt' read.served)) !>(&))
  ;<  off=[listed=? read=@t]  bind:m  (inspector-turn (my ~[['doc-inspector' server(enabled |)]]) doc)
  ;<  ~  bind:m  (ex-equal !>(off) !>([| missing]))
  =/  impostor  (my ~[[proxy [proxy 'https://proxy.example/mcp' ~ &]]])
  ;<  other=[listed=? read=@t]  bind:m  (inspector-turn impostor ~[%skills [%mcp proxy]])
  (ex-equal !>(other) !>([| missing]))
::  A guest's DM is a Tlon conversation too: with skills granted it gets the
::  guide, with the paragraph's shared form as it is not the owner's, and
::  without them neither the paragraph nor the catalog entry.
::
++  test-a-tlon-turn-gets-the-guide-only-with-skills
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  granted  base-state
  =.  sessions.granted  (my ~[['guest-dm' (asking guest-dm ~bus ~[%web %tlon %skills])]])
  ;<  [read=@t sent=http-card:renew]  bind:m  (run granted 'guest-dm')
  ;<  ~  bind:m  (ex-equal !>(read) !>((read-at /skill/txt)))
  ;<  ~  bind:m  (ex-equal !>((carries-guide sent)) !>([%shared &]))
  =/  ungranted  base-state
  =.  sessions.ungranted  (my ~[['guest-dm' (asking guest-dm ~bus ~[%web %tlon])]])
  ;<  [read=@t sent=http-card:renew]  bind:m  (run ungranted 'guest-dm')
  ;<  ~  bind:m  (ex-equal !>((has 'not granted' read)) !>(&))
  (ex-equal !>((carries-guide sent)) !>([%none |]))
::  The owner's conversation through another hand can read skills, but it is
::  not a Tlon conversation: no paragraph, no entry, and no desk read.
::
++  test-a-conversation-outside-tlon-gets-no-guide
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  base-state
  =.  sessions.s  (my ~[['owner-hand' (asking owner-hand ~nec ~[%web %skills])]])
  ;<  [read=@t sent=http-card:renew]  bind:m  (run s 'owner-hand')
  ;<  ~  bind:m  (ex-equal !>(read) !>('error: no such skill: tlon-product-guide'))
  ;<  ~  bind:m  (ex-equal !>((has 'library of skills' (rap 3 (systems sent)))) !>(|))
  (ex-equal !>((carries-guide sent)) !>([%none |]))
::  The same question from the owner in their DM and in a channel others
::  share: the DM's paragraph catches up from the owner's groups and chats,
::  the channel's from that channel alone.
::
++  test-the-owner-s-question-in-a-shared-channel-gets-the-shared-form
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  base-state
  =.  sessions.s
    %-  my
    :~  ['owner-dm' (asking owner-dm ~nec ~[%web %tlon %skills])]
        ['channel' (asking channel ~nec ~[%web %tlon %skills])]
    ==
  ;<  [@t dm=http-card:renew]  bind:m  (run s 'owner-dm')
  ;<  [@t room=http-card:renew]  bind:m  (run s 'channel')
  ;<  ~  bind:m  (ex-equal !>((carries-guide dm)) !>([%private &]))
  (ex-equal !>((carries-guide room)) !>([%shared &]))
::  A checkpoint of the owner's DM has neither.
::
++  test-a-tlon-checkpoint-gets-no-guide
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  s  base-state
  =/  cfg=config:h  base-config
  =.  tools.cfg  ~[%web %tlon]
  =/  log=(list event:h)
    :~  [%llm-completed 0 %stop [0 0] [%assistant (rap 3 (reap 40 'Earlier answer. ')) ~]]
        [%input-admitted [%user (rap 3 (reap 40 'Earlier question. '))]]
        [%llm-completed 0 %stop [0 0] [%assistant 'Another answer.' ~]]
        [%input-admitted [%user 'Another question.']]
        [%config-replaced (pin:hl cfg)]
    ==
  =.  sessions.s  (my ~[['owner-dm' [log 1]]])
  ;<  ~  bind:m  (start s)
  ;<  caz=(list card)  bind:m  (do-poke %harness-action !>(`action:h`[%compact 'owner-dm']))
  =/  sent  (requests caz)
  ?>  ?=([* ~] sent)
  ;<  ~  bind:m  (ex-equal !>((kind i.sent)) !>('compaction'))
  =/  text  (en:json:html (body i.sent))
  ;<  ~  bind:m  (ex-equal !>((has 'You are your owner\'s Sato' text)) !>(|))
  (ex-equal !>((has 'library of skills' text)) !>(|))
--
