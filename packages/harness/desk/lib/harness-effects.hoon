::  Concrete effect bindings: ship reads, HTTP/MCP, timers and peer/self pokes.
::  This door receives a bowl and the MCP registry, never the session store.
::  Callers must authorize tools and record intent before emitting these cards;
::  result handlers in the agent fence late receipts before appending events.
::  Sync reads return a result noun; async helpers describe cards, not a loop.
/-  h=harness, hc=harness-command
/+  ht=harness-tools, local-mcp=harness-local-mcp,
    calculator=harness-calculate, mcp=harness-mcp, pages=harness-pages,
    tz=harness-timezone, tg=harness-tlon-guide, command=harness-command,
    ask=harness-tlon-approval, destination=harness-destination,
    command-json=harness-command-json
|_  [=bowl:gall mcp-servers=(map mcp-server-id:h mcp-server:h)]
+$  card  card:agent:gall
::  +rehearse-poke: a rehearse_skill tool call becomes a poke to ourselves
::
++  rehearse-poke
  |=  [sid=session-id:h generation=@ud call-id=@t name=@t input=@t]
  ^-  card
  :*  %pass  `wire`[%reh `@ta`sid `@ta`call-id ~]
      %agent  [our.bowl dap.bowl]  %poke
      %harness-effect  !>(`effect:h`[generation [%rehearse sid call-id name input]])
  ==
::
++  wait-card
  |=  [sid=session-id:h name=@ta at=@da]
  ^-  card
  [%pass `wire`[%timer `@ta`sid name ~] %arvo %b %wait at]
::
++  rest-card
  |=  [sid=session-id:h name=@ta at=@da]
  ^-  card
  [%pass `wire`[%timer `@ta`sid name ~] %arvo %b %rest at]
++  browser-call
  |=  call=tool-call:h
  ^-  (unit browser-operation:ht)
  ?.  =('call_mcp_tool' name.call)  ~
  =/  input  (de:json:html args.call)
  ?~  input  ~
  ?.  ?=(%o -.u.input)  ~
  =/  key  (~(get by p.u.input) 'server')
  ?.  ?=([~ %s *] key)  ~
  =/  server  (~(get by mcp-servers) p.u.key)
  =/  local  &(?=(^ server) =((url:local-mcp our.bowl) url.u.server))
  (browser-operation-for:ht u.input local)
++  call-granted
  |=  [call=tool-call:h tools=(list tool-grant:h)]
  (call-granted:ht call tools (browser-call call))
::  Synchronous tools return their completion event immediately.
::  The supplied skill library includes earlier writes in the same batch.
::  .guide is the head's +guide-due for the turn.
::
++  run-tool
  |=  [call=tool-call:h skills=(map @t skill:h) tools=(list tool-grant:h) guide=?]
  ^-  event:h
  ?.  (call-granted call tools)
    [%tool-completed id.call name.call 'rejected: tool or path is not granted for this session']
  =/  body=@t
    ?+  name.call  (cat 3 'unknown tool: ' name.call)
      %'calculate'  (evaluate:calculator args.call)
      %'current_time'  (current-time now.bowl)
      %'read_desk_file'  (read-desk-file args.call)
      %'list_desk_files'  (list-desk-files args.call)
      %'read_skill'  (read-skill args.call skills tools guide)
        %'list_desk_scopes'
      %-  en:json:html
      :-  %a
      %+  turn  (clay-scopes:ht tools)
      |=  scope=path
      ^-  json
      [%s (crip (spud scope))]
    ::
        %'list_mcp_servers'
      %-  en:json:html
      :-  %a
      %+  turn  (granted-servers tools)
      |=  [id=mcp-server-id:h name=@t]
      (pairs:enjs:format ~[['id' %s id] ['name' %s name]])
    ==
  [%tool-completed id.call name.call body]
::  +granted-servers: the id and name of each enabled server .tools grants:
::  what list_mcp_servers answers and what a turn's context lists
::
++  granted-servers
  |=  tools=(list tool-grant:h)
  ^-  (list [id=mcp-server-id:h name=@t])
  %+  murn  ~(tap by mcp-servers)
  |=  [id=mcp-server-id:h server=mcp-server:h]
  ?.  &(enabled.server (mcp-granted:ht id tools))  ~
  `[id name.server]
::  +inspector-served: whether .tools reach the document inspector through
::  a server +granted-servers lists: its own, or this ship's MCP proxy. A
::  grant saved for a server that is now disabled, or one registered under
::  the proxy's id at another URL, does not count.
::
++  inspector-served
  |=  tools=(list tool-grant:h)
  ^-  ?
  %+  lien  (granted-servers tools)
  |=  [id=mcp-server-id:h name=@t]
  ?|  =('doc-inspector' id)
      (aggregate:local-mcp our.bowl id (~(got by mcp-servers) id))
  ==
::
++  current-time
  |=  now=@da
  ^-  @t
  =/  =date  (yore now)
  =/  pad
    |=  number=@ud
    ^-  tape
    ?:  (lth number 10)  "0{(a-co:co number)}"
    (a-co:co number)
  =/  utc=@t
    %-  crip
    "{(a-co:co y.date)}-{(pad m.date)}-{(pad d.t.date)}T{(pad h.t.date)}:{(pad m.t.date)}:{(pad s.t.date)}Z"
  =/  seconds  (div (sub now ~1970.1.1) ~s1)
  =/  weekdays=(list @t)
    ~['Sunday' 'Monday' 'Tuesday' 'Wednesday' 'Thursday' 'Friday' 'Saturday']
  =/  weekday  (snag (mod (add (div seconds 86.400) 4) 7) weekdays)
  %-  en:json:html
  %-  pairs:enjs:format
  :~  ['utc' %s utc]
      ['timezone' %s 'UTC']
      ['unixSeconds' (numb:enjs:format seconds)]
      ['weekday' %s weekday]
  ==
::  +current-time-in: include owner local clock when an IANA zone is configured
::
++  current-time-in
  |=  [now=@da zone=(unit @t)]
  ^-  @t
  ?~  zone  (current-time now)
  =/  clk  (clock:tz u.zone now)
  ?~  clk  (current-time now)
  =/  =date  (yore now)
  =/  pad
    |=  number=@ud
    ^-  tape
    ?:  (lth number 10)  "0{(a-co:co number)}"
    (a-co:co number)
  =/  utc=@t
    %-  crip
    "{(a-co:co y.date)}-{(pad m.date)}-{(pad d.t.date)}T{(pad h.t.date)}:{(pad m.t.date)}:{(pad s.t.date)}Z"
  =/  seconds  (div (sub now ~1970.1.1) ~s1)
  =/  weekdays=(list @t)
    ~['Sunday' 'Monday' 'Tuesday' 'Wednesday' 'Thursday' 'Friday' 'Saturday']
  =/  utc-weekday  (snag (mod (add (div seconds 86.400) 4) 7) weekdays)
  %-  en:json:html
  %-  pairs:enjs:format
  :~  ['utc' %s utc]
      ['local' %s local.u.clk]
      ['date' %s date.u.clk]
      ['time' %s time.u.clk]
      ['utcOffset' %s offset.u.clk]
      ['timezone' %s u.zone]
      ['weekday' %s weekday.u.clk]
      ['utcWeekday' %s utc-weekday]
      ['unixSeconds' (numb:enjs:format seconds)]
  ==
::  +read-skill: a skill in .skills by name. With .guide, a name it lacks
::  may resolve to the product guide or another skill on this desk.
::  Those follow the turn's grants, as +granted-skills:ht finds them; the
::  document inspector's also needs +inspector-served, as in the catalog.
::  The guide's page on the bot, read from the desk, ends with +bot-commands.
::
++  read-skill
  |=  [args=@t skills=(map @t skill:h) tools=(list tool-grant:h) guide=?]
  ^-  @t
  =/  name  (tool-str args 'name')
  ?~  name  'error: bad name argument'
  =/  skill  (~(get by skills) u.name)
  ?^  skill  body.u.skill
  =/  missing  (cat 3 'error: no such skill: ' u.name)
  ?.  guide  missing
  =/  file=(unit path)
    ?:  (~(has by (granted-skills:ht tools (inspector-served tools))) u.name)
      `/skills/[`@ta`u.name]/txt
    (guide-file u.name)
  ?~  file  missing
  =/  at=path  (weld /(scot %p our.bowl)/[q.byk.bowl]/(scot %da now.bowl) u.file)
  =/  body
    %-  mole
    |.
    ?.  .^(? %cu at)  ~
    `(clay-text:ht %txt .^(noun %cq at))
  =/  text=(unit @t)  ?~(body ~ u.body)
  ?~  text  missing
  ?.  =(bot-page u.name)  u.text
  (rap 3 ~[u.text '\0a' bot-commands])
::  +bot-page: the guide's page on the bot, which names OpenClaw's commands
::
++  bot-page  (cat 3 name:tg '/product/tlonbot.md')
::  +bot-commands: the commands this bot has, from the text /help prints and
::  the approval commands the Tlon hand reads, so the page's reader tells
::  people about these and not the ones the page names
::
++  bot-commands
  ^-  @t
  %+  rap  3
  :~  '## Commands on this bot\0a\0a'
      'The slash commands this page lists are the OpenClaw runtime\'s; this '
      'bot runs Harness and has the commands below, so tell people only about '
      'these.\0a\0a'
      help:command
      '\0a\0aThe owner\'s approval commands, which count only in their DM '
      'with the bot:\0a'
      %+  rap  3
      %+  turn  hand-commands:ask
      |=  =command-entry:hc
      =/  args  (hint:command-json args.command-entry)
      =*  name  name.command-entry
      (rap 3 ~['/' name ?:(=('' args) '' (cat 3 ' ' args)) ' — ' help.command-entry '\0a'])
  ==
::  +guide-file: the desk file under +root:tg that a guide skill name reads:
::  skill.txt for the guide itself, and for a name the guide gives a file,
::  tlon-product-guide/<path>.md, <path>.txt. Every segment of <path> must
::  be a term, so no other name, and no file outside +root:tg, is read.
::
++  guide-file
  |=  name=@t
  ^-  (unit path)
  ?:  =(name name:tg)  `(weld root:tg /skill/txt)
  =/  prefix  (cat 3 name:tg '/')
  =/  start  (met 3 prefix)
  ?.  =(prefix (end [3 start] name))  ~
  =/  rest  (rsh [3 start] name)
  =/  size  (met 3 rest)
  ?.  &((gth size 3) =('.md' (rsh [3 (sub size 3)] rest)))  ~
  =/  segments  (rush (end [3 (sub size 3)] rest) (more fas sym))
  ?~  segments  ~
  ?~  u.segments  ~
  `(weld root:tg (snoc `path`u.segments %txt))
::  +tool-str: pull a string field out of tool-call arguments
::
++  tool-str
  |=  [args=@t key=@t]
  ^-  (unit @t)
  =/  parsed  (de:json:html args)
  ?~  parsed  ~
  ?.  ?=([%o *] u.parsed)  ~
  =/  value  (~(get by p.u.parsed) key)
  ?:(?=([~ %s *] value) `p.u.value ~)
::  +tool-path: pull a clay path out of tool-call arguments
::
++  tool-path
  |=  args=@t
  ^-  (unit path)
  =/  text  (tool-str args 'path')
  ?~  text  ~
  (rush u.text stap)
::
++  read-desk-file
  |=  args=@t
  ^-  @t
  =/  target  (tool-path args)
  ?~  target  'error: bad path argument'
  ?.  ?=([@ @ *] u.target)  'error: path must be /desk/spur/file/ext'
  =/  base=path  /(scot %p our.bowl)/[i.u.target]/(scot %da now.bowl)
  =*  spur  t.u.target
  =/  result
    %-  mole
    |.
    ?.  .^(? %cu (weld base spur))  'error: no such file'
    =/  ext  (rear spur)
    ::  %q reads the stored noun without invoking desk-defined marks. Scoped
    ::  reads must not gain authority through a mark's conversion/import code.
    =/  body  (clay-text:ht ext .^(noun %cq (weld base spur)))
    =/  input  (need (de:json:html args))
    =/  revision  (str:w:pages input 'revision')
    ?.  |(=('' revision) =(revision (scot %uv (sham body))))
      'error: file changed; restart at offset 0 to read its current revision'
    =/  page  (text:pages body (number:pages input 'offset'))
    (en:json:html (put:w:pages page 'revision' [%s (scot %uv (sham body))]))
  ?~  result  'error: could not read file'
  u.result
::
++  list-desk-files
  |=  args=@t
  ^-  @t
  =/  target  (tool-path args)
  ?~  target  'error: bad path argument'
  ?~  u.target  'error: need at least /desk'
  =/  base=path  /(scot %p our.bowl)/[i.u.target]/(scot %da now.bowl)
  =/  result
    %-  mole
    |.
    =/  paths  .^((list path) %ct (weld base t.u.target))
    =/  input  (need (de:json:html args))
    =/  names  (sort (turn paths |=(entry=path (crip (spud entry)))) aor)
    (en:json:html (directory:pages names (number:pages input 'offset')))
  ?~  result  'error: could not list directory'
  u.result
::  MCP discovery and calls target stateless Streamable HTTP servers. Identity
::  and credentials remain agent configuration; only results enter the log.
::
++  mcp-payload
  |=  call=tool-call:h
  ^-  (unit json)
  =/  discovery  (mcp-discovery:ht name.call)
  =/  tool-name  (tool-str args.call 'name')
  ?:  &(=('describe_mcp_tool' name.call) =('' (fall tool-name '')))  ~
  =/  method=@t  ?:(discovery 'tools/list' 'tools/call')
  =/  params=(unit json)
    ?:  discovery
      `(params:mcp args.call)
    ?.  &(?=(^ tool-name) !=('' u.tool-name))  ~
    =/  arguments  (tool-str args.call 'arguments')
    ?~  arguments  ~
    =/  parsed  (de:json:html u.arguments)
    ?.  ?=([~ %o *] parsed)  ~
    :-  ~
    %-  pairs:enjs:format
    :~  ['name' %s u.tool-name]
        ['arguments' u.parsed]
    ==
  ?~  params  ~
  :-  ~
  ^-  json
  %-  pairs:enjs:format
  :~  ['jsonrpc' %s '2.0']
      ['id' (numb:enjs:format 1)]
      ['method' %s method]
      ['params' u.params]
  ==
++  mcp-card
  |=  [sid=session-id:h generation=@ud call=tool-call:h tools=(list tool-grant:h)]
  ^-  (unit card)
  ?.  (call-granted call tools)  ~
  =/  server-id  (tool-str args.call 'server')
  ?~  server-id  ~
  =/  configured  (~(get by mcp-servers) u.server-id)
  ?~  configured  ~
  ?.  enabled.u.configured  ~
  =/  payload  (mcp-payload call)
  ?~  payload  ~
  ?:  =((url:local-mcp our.bowl) url.u.configured)
    :-  ~
    :*  %pass  /local-mcp-request/[sid]/(scot %ud generation)/[id.call]
        %agent  [our.bowl dap.bowl]  %poke  %harness-effect
        !>(`effect:h`[generation [%local-mcp sid id.call]])
    ==
  =/  headers=header-list:http
    :~  ['content-type' 'application/json']
        ['accept' 'application/json, text/event-stream']
    ==
  =.  headers  (weld headers.u.configured headers)
  =/  =request:http
    [%'POST' url.u.configured headers `(as-octs:mimes:html (en:json:html u.payload))]
  ::  [redirects retries]: no redirects, the default retries.
  :-  ~
  :*  %pass  `wire`[%tool-2 `@ta`sid (scot %ud generation) `@ta`id.call ~]
      %arvo  %i  %request  request  [0 3]
  ==
::  +fetch-card: an http_fetch tool call becomes an iris request, or the
::  error it completes with. A fake ship skips the destination checks.
::
++  fetch-card
  |=  [fake=? sid=session-id:h generation=@ud call=tool-call:h]
  ^-  (each card @t)
  =/  bad  |+'error: bad tool arguments'
  =/  parsed  (de:json:html args.call)
  ?~  parsed  bad
  ?.  ?=([%o *] u.parsed)  bad
  =/  url  (~(get by p.u.parsed) 'url')
  ?.  ?=([~ %s *] url)  bad
  ?.  ?&  (lte (met 3 p.u.url) 8.192)
          |(=('http://' (end [3 7] p.u.url)) =('https://' (end [3 8] p.u.url)))
      ==
    bad
  =/  forbidden
    %+  lien  (trip p.u.url)
    |=  char=@t
    |((lte char 32) (gte char 127) =(char '#') =(char 92))
  ?:  forbidden  bad
  =/  refused  (check:destination %http-fetch fake p.u.url)
  ?^  refused  |+u.refused
  ?:  (lien (trip p.u.url) |=(char=@t =(char '@')))  bad
  ?~  (de-purl:html p.u.url)  bad
  =/  method  (~(get by p.u.parsed) 'method')
  ?:  &(?=(^ method) !=([%s 'GET'] u.method))  bad
  ?:  (~(has by p.u.parsed) 'body')  bad
  ?~  (fetch-offset args.call)  bad
  =/  =request:http  [%'GET' p.u.url ~ ~]
  :-  %&
  :*  %pass  `wire`[%tool-2 `@ta`sid (scot %ud generation) `@ta`id.call ~]
      %arvo  %i  %request  request  [0 0]
  ==
::  +fetch-offset: the byte offset an http_fetch call reads from, or ~ when
::  its offset is not a decimal string. A number would otherwise read as 0.
::
++  fetch-offset
  |=  args=@t
  ^-  (unit @ud)
  =/  parsed  (de:json:html args)
  ?.  ?=([~ %o *] parsed)  ~
  =/  offset  (~(get by p.u.parsed) 'offset')
  ?.  |(?=(~ offset) ?=([~ %s *] offset))  ~
  (mole |.((number:pages u.parsed 'offset')))
::  +fetch-result: an http_fetch body is one page, the first 8,000 bytes or
::  up to 24,000 from the call's offset.
::
++  fetch-result
  |=  [args=@t file=mime-data:iris]
  ^-  @t
  =/  at  (fall (fetch-offset args) 0)
  (plain:pages data.file at ?:(=(0 at) 8.000 24.000) type.file)
::  +answer-card: send a typed answer back over ames
::
++  answer-card
  |=  [=ship id=ask-id:h result=(each @t @t)]
  ^-  card
  :*  %pass  `wire`[%a2a %answer (scot %uv id) ~]
      %agent  [ship dap.bowl]  %poke
      %harness-a2a-0  !>(`a2a:h`[%answer id result])
  ==
::  +ask-peer-card: an ask_peer tool call becomes a poke to ourselves
::
++  ask-peer-card
  |=  [sid=session-id:h generation=@ud call=tool-call:h]
  ^-  (unit card)
  =/  ship-text  (tool-str args.call 'ship')
  =/  input  (tool-str args.call 'prompt')
  ?~  ship-text  ~
  ?~  input  ~
  =/  who=(unit @p)
    %+  slaw  %p
    ?:(=('~' (end [3 1] u.ship-text)) u.ship-text (cat 3 '~' u.ship-text))
  ?~  who  ~
  =/  fields  (de:json:html args.call)
  ?.  ?=([~ %o *] fields)  ~
  =/  task  (~(get by p.u.fields) 'task')
  =/  prompt=@t
    ?~  task  u.input
    ?.  ?=([%s *] u.task)  ''
    ?.  &((gth (met 3 p.u.task) 0) (lte (met 3 p.u.task) 200))  ''
    =/  reference
      %-  en:json:html
      %-  pairs:enjs:format
      :~  ['home' %s (scot %p our.bowl)]
          ['id' %s p.u.task]
      ==
    %+  rap  3
    :~  'Internal work reference: '  reference
        '\0aRead, claim, and update this task on its home ship through call_peer_tool(workspace). Do not create a duplicate. This reference grants no access; current mutual grants still apply.\0a\0aWork brief:\0a'
        u.input
    ==
  ?:  =('' prompt)  ~
  :-  ~
  :*  %pass  `wire`[%aski `@ta`sid `@ta`id.call ~]
      %agent  [our.bowl dap.bowl]  %poke
      %harness-effect  !>(`effect:h`[generation [%ask-peer sid id.call u.who prompt]])
  ==
++  check-peer-card
  |=  [sid=session-id:h generation=@ud call=tool-call:h]
  ^-  (unit card)
  =/  ship-text  (tool-str args.call 'ship')
  ?~  ship-text  ~
  =/  who  (slaw %p u.ship-text)
  ?~  who  ~
  :-  ~
  :*  %pass  /peer-check/[sid]/[id.call]
      %agent  [our.bowl dap.bowl]  %poke  %harness-effect
      !>(`effect:h`[generation [%check-peer sid id.call u.who]])
  ==
++  peer-rpc-card
  |=  [sid=session-id:h generation=@ud call=tool-call:h]
  ^-  (unit card)
  =/  ship  (tool-str args.call 'ship')
  ?~  ship  ~
  =/  who  (slaw %p u.ship)
  ?~  who  ~
  =/  name  (tool-str args.call 'name')
  ?:  &(=('call_peer_tool' name.call) ?=(~ name))  ~
  =/  args
    ^-  (unit @t)
    ?:  =('list_peer_tools' name.call)  `args.call
    =/  parsed  (de:json:html args.call)
    ?.  ?=([~ %o *] parsed)  ~
    =/  value  (~(get by p.u.parsed) 'arguments')
    ?.  ?=([~ %o *] value)  ~
    `(en:json:html u.value)
  ?~  args  ~
  :-  ~
  :*  %pass  /peer-rpc-request/[sid]/(scot %ud generation)/[id.call]
      %agent  [our.bowl dap.bowl]  %poke  %harness-effect
      !>  ^-  effect:h
          :*  generation
              [%peer-rpc sid id.call u.who ?:(=('list_peer_tools' name.call) ~ name) u.args]
          ==
  ==
++  admin-card
  |=  [sid=session-id:h generation=@ud call=tool-call:h]
  ^-  (unit card)
  =/  method  (tool-str args.call 'method')
  ?~  method  ~
  =/  raw  (fall (tool-str args.call 'params') '{}')
  ?:  (gth (met 3 raw) 65.536)  ~
  =/  params  (de:json:html raw)
  ?.  &(?=(^ params) ?=(%o -.u.params))  ~
  :-  ~
  :*  %pass  /admin-request/[sid]/(scot %ud generation)/[id.call]
      %agent  [our.bowl dap.bowl]  %poke  %harness-effect
      !>(`effect:h`[generation [%admin-call sid id.call u.method u.params]])
  ==
::  +spawn-card: a run_subagent tool call becomes a poke to ourselves
::
++  spawn-card
  |=  [sid=session-id:h generation=@ud call=tool-call:h]
  ^-  (unit card)
  =/  parsed  (de:json:html args.call)
  ?~  parsed  ~
  ?.  ?=([%o *] u.parsed)  ~
  =/  prompt  (~(get by p.u.parsed) 'prompt')
  ?.  ?=([~ %s *] prompt)  ~
  =/  system=(unit @t)
    =/  value  (~(get by p.u.parsed) 'system')
    ?:(?=([~ %s *] value) `p.u.value ~)
  :-  ~
  :*  %pass  `wire`[%spawn `@ta`sid `@ta`id.call ~]
      %agent  [our.bowl dap.bowl]  %poke
      %harness-effect  !>(`effect:h`[generation [%spawn sid id.call p.u.prompt system]])
  ==
::
++  give-http
  |=  [eyre-id=@ta [status=@ud headers=header-list:http] body=(unit octs)]
  ^-  (list card)
  =/  target=path  /http-response/[eyre-id]
  :~  :*  %give  %fact  ~[target]
          %http-response-header  !>(`response-header:http`[status headers])
      ==
      [%give %fact ~[target] %http-response-data !>(body)]
      [%give %kick ~[target] ~]
  ==
--
