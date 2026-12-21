/-  h=harness
/+  *test, mcp=harness-mcp, w=harness-provider-wire, effects=harness-effects,
    catalog=harness-tool-catalog, hp=harness-provider
|%
++  tool
  |=  n=@ud
  ^-  json
  =/  long  (rap 3 (reap 200 'description '))
  %-  pairs:enjs:format
  :~  ['name' %s (cat 3 'tool-' (scot %ud n))]  ['description' %s long]
      ['inputSchema' (pairs:enjs:format ~[['type' %s 'object'] ['description' %s long]])]
  ==
++  source
  |=  [count=@ud cursor=@t]
  ^-  json
  =/  result  (pairs:enjs:format ~[['tools' %a (turn (gulf 0 (dec count)) tool)]])
  =?  result  !=('' cursor)  (put:w result 'nextCursor' [%s cursor])
  (pairs:enjs:format ~[['jsonrpc' %s '2.0'] ['id' %n '1'] ['result' result]])
++  project
  |=  [args=@t raw=json]
  ^-  json
  =/  out  (receipt:mcp args (cat 3 'HTTP 200\0a\0a' (en:json:html raw)))
  ?>  =('HTTP 200\0a\0a' (end 3^10 out))
  (need (get:w (need (de:json:html (rsh 3^10 out))) 'result'))
++  test-large-catalog-lists-all-forty-five-tools-without-schemas
  =/  raw  (source 45 '')
  =/  result  (project '{"server":"local"}' raw)
  =/  tools  (need (get:w result 'tools'))
  ?>  ?=(%a -.tools)
  ;:  weld
      (expect !>((gth (met 3 (en:json:html raw)) 48.000)))
      (expect-eq !>(45) !>((lent p.tools)))
      (expect-eq !>('tool-44') !>((str:w (rear p.tools) 'name')))
      %-  expect
      !>  %+  levy
            p.tools
          |=(row=json &((lte (met 3 (str:w row 'description')) 163) =(~ (get:w row 'inputSchema'))))
      (expect-eq !>(`json`~) !>((need (get:w result 'next'))))
  ==
++  test-named-tool-keeps-complete-description-and-input-schema
  =/  result  (project '{"server":"local","name":"tool-44"}' (source 45 'next-upstream'))
  =/  tools  (need (get:w result 'tools'))
  ?>  ?=(%a -.tools)
  ;:  weld
      (expect-eq !>(`(list json)`~[(tool 44)]) !>(p.tools))
      (expect-eq !>(`json`~) !>((need (get:w result 'next'))))
  ==
++  test-local-pagination-precedes-upstream-pagination
  ::  Small rows keep this fixture within the wire-size bound.
  =/  rows  (turn (gulf 0 64) |=(n=@ud (put:w (tool n) 'description' [%s 'short'])))
  =/  result  (pairs:enjs:format ~[['tools' %a rows] ['nextCursor' %s 'upstream-page-2']])
  =/  raw  (pairs:enjs:format ~[['id' %n '1'] ['result' result]])
  =/  first  (project '{"server":"local","cursor":"upstream-page-1"}' raw)
  =/  next  (need (get:w first 'next'))
  =/  last  (project (en:json:html next) raw)
  =/  following  (need (get:w last 'next'))
  =/  tools  (need (get:w last 'tools'))
  ?>  ?=(%a -.tools)
  ;:  weld
      (expect-eq !>('50') !>((str:w next 'offset')))
      (expect-eq !>('upstream-page-1') !>((str:w next 'cursor')))
      (expect-eq !>('upstream-page-2') !>((str:w following 'cursor')))
      (expect-eq !>('0') !>((str:w following 'offset')))
      (expect-eq !>(15) !>((lent p.tools)))
      (expect-eq !>('tool-64') !>((str:w (rear p.tools) 'name')))
  ==
++  test-sse-catalog-skips-notifications-and-accepts-crlf
  =/  raw  (source 2 '')
  =/  sse
    %:  rap
      3
      'event: message\0d\0adata: {"jsonrpc":"2.0","method":"notifications/tools/list_changed"}\0d\0a\0d\0adata:'
      (en:json:html raw)
      '\0d\0a\0d\0a'
      ~
    ==
  (expect-eq !>((catalog:mcp '{}' (en:json:html raw))) !>((catalog:mcp '{}' sse)))
++  test-schema-lookups-follow-upstream-pages-without-guessing
  =/  result  (project '{"server":"local","name":"missing"}' (source 2 'page2'))
  =/  next  (need (get:w result 'next'))
  ;:  weld
      (expect-eq !>('missing') !>((str:w next 'name')))
      (expect-eq !>('page2') !>((str:w next 'cursor')))
      (expect-eq !>(`json`[%a ~]) !>((need (get:w result 'tools'))))
  ==
++  test-mcp-required-inputs
  =/  run  ~(. effects [*bowl:gall ~])
  =/  missing  (mcp-payload:run ['c' 'call_mcp_tool' '{"server":"local","name":"read"}'])
  =/  empty  (mcp-payload:run ['c' 'call_mcp_tool' '{"server":"local","name":"read","arguments":"{}"}'])
  =/  unnamed  (mcp-payload:run ['c' 'describe_mcp_tool' '{"server":"local"}'])
  (expect !>(&(?=(~ missing) ?=(^ empty) ?=(~ unnamed))))
++  test-pagination-only-forwards-the-opaque-server-cursor
  =/  run  ~(. effects [*bowl:gall ~])
  =/  payload
    %-  need
    %-  mcp-payload:run
    ['c' 'describe_mcp_tool' '{"server":"local","name":"tool-1","cursor":"opaque/+==","offset":"50"}']
  %+  expect-eq
    !>((need (de:json:html '{"cursor":"opaque/+=="}')))
  !>((need (get:w payload 'params')))
++  test-errors-and-oversized-input-do-not-look-like-empty-catalogs
  =/  error  '{"jsonrpc":"2.0","id":1,"error":{"code":-32603,"message":"unavailable"}}'
  =/  huge  (cat 3 'HTTP 200\0a\0a' (rap 3 (reap 263.000 'x')))
  ;:  weld
      (expect-eq !>((need (de:json:html error))) !>((catalog:mcp '{}' error)))
      (expect-eq !>('HTTP 401\0a\0ano access') !>((receipt:mcp '{}' 'HTTP 401\0a\0ano access')))
      (expect !>(=('error:' (end 3^6 (receipt:mcp '{}' huge)))))
      %-  expect
      !>  .=  'error:'
          %+  end
            3^6
          (receipt:mcp '{"offset":"-1"}' (cat 3 'HTTP 200\0a\0a' (en:json:html (source 1 ''))))
  ==
++  test-description-prefix-preserves-utf-eight
  =/  text  (cat 3 (rap 3 (reap 159 'a')) '🙂more')
  (expect-eq !>((cat 3 (rap 3 (reap 159 'a')) '...')) !>((brief:catalog text)))
::  A tool with a short description and a small inputSchema
++  small
  |=  n=@ud
  ^-  json
  %-  pairs:enjs:format
  :~  ['name' %s (cat 3 'small-' (scot %ud n))]
      ['description' %s 'Reads one record.']
      :-  'inputSchema'
      %-  pairs:enjs:format
      :~  ['type' %s 'object']
          ['properties' (pairs:enjs:format ~[['id' (pairs:enjs:format ~[['type' %s 'string']])]])]
      ==
  ==
++  catalog-of
  |=  tools=(list json)
  ^-  json
  %-  pairs:enjs:format
  ~[['jsonrpc' %s '2.0'] ['id' %n '1'] ['result' (pairs:enjs:format ~[['tools' %a tools]])]]
++  rows
  |=  result=json
  ^-  (list json)
  =/  tools  (need (get:w result 'tools'))
  ?>  ?=(%a -.tools)
  p.tools
++  test-a-small-catalog-lists-full-definitions-for-mcp-and-summaries-for-peers
  =/  tools  (turn (gulf 0 7) small)
  =/  listed  (project '{"server":"local"}' (catalog-of tools))
  =/  peer  (select:catalog (need (de:json:html '{"ship":"~nec"}')) [%a tools] '' |)
  ;:  weld
      (expect-eq !>(tools) !>((rows listed)))
      (expect-eq !>('These are full') !>((end 3^14 (str:w listed 'hint'))))
      (expect-eq !>(8) !>((lent (rows peer))))
      (expect !>((levy (rows peer) |=(row=json =(~ (get:w row 'inputSchema'))))))
      (expect-eq !>('These are summaries') !>((end 3^19 (str:w peer 'hint'))))
  ==
::  Eight tools whose summaries fit a page but whose definitions do not
::
++  test-definitions-over-the-budget-list-the-same-page-as-summaries
  =/  tools  (turn (gulf 0 7) tool)
  =/  listed  (project '{"server":"local"}' (catalog-of tools))
  ;:  weld
      (expect !>((gth (rows-bytes:catalog (turn tools definition:catalog)) page-bytes:catalog)))
      (expect-eq !>(8) !>((lent (rows listed))))
      (expect !>((levy (rows listed) |=(row=json =(~ (get:w row 'inputSchema'))))))
      (expect-eq !>('These are summaries') !>((end 3^19 (str:w listed 'hint'))))
  ==
::  A page with a tool that has no inputSchema is listed as summaries, and
::  the catalog still works.
::
++  test-a-tool-without-a-schema-keeps-its-page-as-summaries
  =/  bare  (pairs:enjs:format ~[['name' %s 'bare'] ['description' %s 'No schema.']])
  =/  listed  (project '{"server":"local"}' (catalog-of [bare (turn (gulf 0 2) small)]))
  ;:  weld
      (expect-eq !>(4) !>((lent (rows listed))))
      (expect !>((levy (rows listed) |=(row=json =(~ (get:w row 'inputSchema'))))))
      (expect-eq !>('These are summaries') !>((end 3^19 (str:w listed 'hint'))))
  ==
::  A null inputSchema is no definition either: the page is listed as
::  summaries, where the same page with an object schema is not.
::
++  test-a-tool-with-a-null-schema-keeps-its-page-as-summaries
  =/  nulled  (put:w (small 0) 'inputSchema' ~)
  =/  listed  (project '{"server":"local"}' (catalog-of [nulled (turn (gulf 1 2) small)]))
  =/  control  (project '{"server":"local"}' (catalog-of (turn (gulf 0 2) small)))
  ;:  weld
      (expect-eq !>(3) !>((lent (rows listed))))
      (expect !>((levy (rows listed) |=(row=json =(~ (get:w row 'inputSchema'))))))
      (expect-eq !>('These are summaries') !>((end 3^19 (str:w listed 'hint'))))
      (expect-eq !>('These are full') !>((end 3^14 (str:w control 'hint'))))
  ==
::  A definition carries a tool's name, description and inputSchema, nothing
::  else the server sent.
::
++  test-a-definition-drops-fields-other-than-name-description-and-schema
  =/  extra  (put:w (small 0) 'annotations' (pairs:enjs:format ~[['readOnlyHint' %b &]]))
  =/  listed  (project '{"server":"local"}' (catalog-of ~[extra]))
  (expect-eq !>(~[(small 0)]) !>((rows listed)))
::  A page of full definitions is the page summaries would be: its rows and
::  its next are the same, and the next page follows on from it.
::
++  test-full-definitions-page-as-summaries-do
  =/  tools  (turn (gulf 0 64) small)
  =/  raw  (catalog-of tools)
  =/  first  (project '{"server":"local"}' raw)
  =/  next  (need (get:w first 'next'))
  =/  last  (project (en:json:html next) raw)
  ;:  weld
      (expect-eq !>((scag 50 tools)) !>((rows first)))
      (expect-eq !>('50') !>((str:w next 'offset')))
      (expect-eq !>((slag 50 tools)) !>((rows last)))
      (expect-eq !>(`json`~) !>((need (get:w last 'next'))))
  ==
::  The MCP servers a turn's reference lists
::
++  servers
  ^-  (map mcp-server-id:h mcp-server:h)
  %-  my
  :~  ['calendar' ['Calendar' 'https://calendar.example/mcp' ~[['authorization' 'Bearer calendar-secret']] &]]
      ['notes' ['Notes' 'https://notes.example/mcp' ~ &]]
      ['off' ['Off' 'https://off.example/mcp' ~ |]]
  ==
++  owner-grants  `(list tool-grant:h)`~[[%mcp 'calendar'] [%mcp 'notes'] [%mcp 'off']]
++  guest-grants  `(list tool-grant:h)`~[[%mcp 'notes'] [%mcp 'off']]
++  reference  'Recent posts'
++  context
  |=  tools=(list tool-grant:h)
  ^-  (unit @t)
  (with-servers:hp `reference (granted-servers:~(. effects [*bowl:gall servers]) tools))
::  How many times .part occurs in .text
::
++  occurrences
  |=  [text=@t part=@t]
  ^-  @ud
  (lent (fand (trip part) (trip text)))
++  holds
  |=  [text=@t part=@t]
  ^-  ?
  ?=(^ (find (trip part) (trip text)))
++  test-each-speaker-is-listed-only-the-enabled-servers-they-are-granted
  =/  owner  (need (context owner-grants))
  =/  guest  (need (context guest-grants))
  =/  out
    (run-tool:~(. effects [*bowl:gall servers]) ['call' 'list_mcp_servers' '{}'] ~ guest-grants |)
  ?>  ?=(%tool-completed -.out)
  =/  listed  body.out
  ;:  weld
      (expect !>((holds owner '{"id":"calendar","name":"Calendar"}')))
      (expect !>((holds owner '{"id":"notes","name":"Notes"}')))
      (expect !>(!(holds owner 'Off')))
      (expect !>(!(holds owner 'calendar.example')))
      (expect !>(!(holds owner 'calendar-secret')))
      %+  expect-eq
        !>('Recent posts\0a\0aMCP servers you can use, one JSON object per line:\0a{"id":"notes","name":"Notes"}')
      !>(guest)
      (expect !>(&((holds listed '"notes"') !(holds listed 'calendar'))))
      (expect-eq !>(`(unit @t)``reference) !>((context ~[[%mcp 'off'] %web])))
  ==
::  The list follows a hand's reference in the same message; a turn with
::  no reference gets no list.
::
++  test-the-server-list-follows-a-hands-reference-and-only-one
  =/  listed  ~[['notes' 'Notes']]
  ;:  weld
      (expect-eq !>(`(unit @t)`~) !>((with-servers:hp ~ listed)))
      %+  expect-eq
        !>(`'Recent posts\0a\0aMCP servers you can use, one JSON object per line:\0a{"id":"notes","name":"Notes"}')
      !>((with-servers:hp `'Recent posts' listed))
      (expect-eq !>(`'Recent posts') !>((with-servers:hp `'Recent posts' ~)))
  ==
::  A name that holds a newline and something like a second entry is still
::  one entry, its newline escaped inside the name's string.
::
++  test-a-name-cannot-add-an-entry-to-the-server-list
  =/  listed  (need (with-servers:hp `'' ~[['odd' 'Odd\0a{"id":"evil","name":"Evil"}']]))
  ;:  weld
      %+  expect-eq
        !>('\0a\0aMCP servers you can use, one JSON object per line:\0a{"id":"odd","name":"Odd\\n{\\"id\\":\\"evil\\",\\"name\\":\\"Evil\\"}"}')
      !>(listed)
      (expect-eq !>(4) !>((lent (lines:w listed))))
  ==
::  The list is kept while the reference with it fits +reference-bytes,
::  counted after a name's JSON escaping, and left out one byte past it.
::
++  test-the-server-list-is-left-out-past-the-reference-limit
  =/  listed  ~[['odd' 'Odd "quoted"\0aname']]
  =/  overhead  (met 3 (need (with-servers:hp `'' listed)))
  =/  fits  (fil 3 (sub reference-bytes:hp overhead) 'r')
  =/  over  (cat 3 fits 'r')
  =/  kept  (need (with-servers:hp `fits listed))
  ;:  weld
      (expect-eq !>(reference-bytes:hp) !>((met 3 kept)))
      (expect !>((holds kept '{"id":"odd","name":"Odd \\"quoted\\"\\nname"}')))
      (expect-eq !>(`(unit @t)``over) !>((with-servers:hp `over listed)))
  ==
::  Every text of a request's messages or input, in order
::
++  texts
  |=  jon=json
  ^-  (list @t)
  ?+  -.jon  ~
    %a  (zing (turn p.jon texts))
  ::
      %o
    =/  text  (~(get by p.jon) 'text')
    ?:  ?=([~ %s *] text)  ~[p.u.text]
    =/  content  (~(get by p.jon) 'content')
    ?:  ?=([~ %s *] content)  ~[p.u.content]
    ?~  content  ~
    (texts u.content)
  ==
++  sent-texts
  |=  body=json
  ^-  (list @t)
  (texts (need ?^((get:w body 'input') (get:w body 'input') (get:w body 'messages'))))
++  encodings
  ^-  (list config:h)
  =/  c=config:h  *config:h
  =.  c  c(system 'Instructions.', max-context 200.000)
  :~  c(url 'https://example.test/v1/chat/completions', model 'custom-model')
      c(url 'https://openrouter.ai/api/v1/chat/completions', model 'anthropic/claude-sonnet-4.6')
      c(url 'https://api.openai.com/v1/responses', model 'gpt-6-luna')
      c(url 'https://api.anthropic.com/v1/messages', model 'claude-sonnet-4-6')
  ==
++  history
  ^-  (list item:h)
  :~  [%user 'First?']  [%assistant 'One.' ~]  [%user 'Second?']  [%assistant 'Two.' ~]
      [%user 'Third?']
  ==
::  On chat, OpenRouter, Responses and Anthropic, a turn's reference and
::  list are the text just before its latest user message, after its
::  history, and the lead-in occurs once; the estimate is the request that
::  is sent; and with no server the request is the one the reference alone
::  makes.
::
++  test-the-server-list-sits-just-before-the-latest-user-message
  =/  listed  (context guest-grants)
  %-  zing
  %+  turn  encodings
  |=  =config:h
  =/  v=view:h  *view:h
  =.  v  v(config config, items history)
  =/  sent  (payload-with-capture:hp v %turn ~ ~ ~ listed)
  =/  all  (sent-texts sent)
  =/  at  (lent all)
  ?>  (gte at 6)
  ;:  weld
      %+  expect-eq
        !>(`(list @t)`~['First?' 'One.' 'Second?' 'Two.' (need listed) 'Third?'])
      !>((slag (sub at 6) all))
      (expect-eq !>((met 3 (en:json:html sent))) !>((encoded-bytes:hp v %turn ~ listed %none)))
      %+  expect-eq  !>(1)
      !>((occurrences (en:json:html sent) 'MCP servers you can use'))
      %+  expect-eq
        !>((payload-with-capture:hp v %turn ~ ~ ~ `reference))
      !>((payload-with-capture:hp v %turn ~ ~ ~ (context ~)))
  ==
::  A connected runner's provider takes each request as a continuation of
::  the one before, so it gets no list, as it gets no reference.
::
++  test-a-runner-request-carries-no-server-list
  =/  v=view:h  *view:h
  =.  v  v(config (snag 0 encodings), items history)
  =.  url.config.v  'connected://laptop'
  %+  expect-eq
    !>((payload-with-capture:hp v %turn ~ ~ ~ ~))
  !>((payload-with-capture:hp v %turn ~ ~ ~ (context owner-grants)))
--
