::  Tlon's product guide, which the desk ships, and the Tlon paragraph: what a
::  request the head marks for them carries, what its estimate counts, and
::  what read_skill reads.
/-  h=harness
/+  *test, hp=harness-provider, w=harness-provider-wire, ht=harness-tools,
    effects=harness-effects, tg=harness-tlon-guide, command=harness-command
|%
++  t0  ~2026.12.9
++  base
  ^-  view:h
  =/  =view:h  *view:h
  =.  config.view
    %=  config.view
      system  'Configured instructions.'
      tools  ~[%skills]
      url  'https://openrouter.ai/api/v1/chat/completions'
      model  'openai/gpt-5.6-luna'
    ==
  =.  items.view  ~[[%user 'What is Tlon?']]
  view
++  notes  (my ~[['notes' ['Taking notes.' 'Notes body.']]])
::  This ship's MCP proxy server id, which a marked request carries
::
++  proxy  '~zod-mcp'
++  guide-line  (rap 3 ~['- ' name:tg ': ' description:tg '\0a'])
++  listed
  |=  [jon=json key=@t]
  ^-  (list json)
  =/  entries  (need (get:w jon key))
  ?>  ?=(%a -.entries)
  p.entries
::  Every text a request sends, so a count of one line is a count over the
::  whole request.
::
++  occurrences
  |=  [needle=@t body=json]
  ^-  @ud
  =/  hay  (trip (en:json:html body))
  =/  want  (trip (en:json:html [%s needle]))
  =.  want  (snip (slag 1 want))
  =|  count=@ud
  |-  ^-  @ud
  =/  at  (find want hay)
  ?~  at  count
  $(count +(count), hay (slag +(u.at) hay))
++  sent
  |=  [=view:h skills=(map @t skill:h) =guide:hp]
  ^-  json
  =^  shown  view  (with-guide:hp view skills guide)
  (payload:hp view %turn shown)
::
++  test-a-marked-request-ends-its-instructions-with-the-tlon-paragraph
  =/  marked  view:(with-guide:hp base notes [%private proxy])
  =/  plain  view:(with-guide:hp base notes %none)
  ;:  weld
      %+  expect-eq
        !>((rap 3 ~['Configured instructions.' '\0a\0a' (tlon-paragraph:hp &)]))
      !>(system.config.marked)
      (expect-eq !>('Configured instructions.') !>(system.config.plain))
      (expect !>((find-sub:ht 'You are your owner\'s Sato: an AI agent in the Sato app' (tlon-paragraph:hp &))))
  ==
::  The two forms differ only in how to catch someone up: the owner's
::  private conversations from the inbox and every chat, a shared one from
::  its own history.
::
++  ship-wide  'check the activity inbox and unreads, then the newest page of each channel\'s history'
++  scoped  'report what other people posted in this channel or thread: read the newest page of its own history. Don\'t read the activity inbox or other chats for it unless your owner names one.'
++  test-the-paragraph-s-shared-form-catches-up-from-this-conversation-only
  =/  private  system.config:view:(with-guide:hp base notes [%private proxy])
  =/  shared  system.config:view:(with-guide:hp base notes [%shared proxy])
  ::  What is left of .text with the first occurrence of .part cut out
  =/  without
    |=  [text=@t part=@t]
    ^-  @t
    =/  at  (find (trip part) (trip text))
    ?>  ?=(^ at)
    (cat 3 (end [3 u.at] text) (rsh [3 (add u.at (met 3 part))] text))
  =/  private-only  (rap 3 ~['Asked to catch someone up ("did I miss anything", "what\'s new"), report what other people posted in their groups and chats: ' ship-wide '. Don\'t page further back or search with filler words; that is enough to summarize. This conversation isn\'t news to them and your own earlier replies aren\'t events; when the tools show nothing new, say so plainly. '])
  =/  shared-only  (rap 3 ~['Asked to catch someone up here ("did I miss anything", "what\'s new"), ' scoped ' Don\'t page further back or search with filler words; when nothing is new, say so plainly. '])
  ;:  weld
      (expect !>((find-sub:ht ship-wide private)))
      (expect !>(!(find-sub:ht scoped private)))
      (expect !>((find-sub:ht scoped shared)))
      (expect !>(!(find-sub:ht ship-wide shared)))
      (expect-eq !>((without private private-only)) !>((without shared shared-only)))
      %+  expect-eq
        !>((rap 3 ~['Configured instructions.' '\0a\0a' (tlon-paragraph:hp |)]))
      !>(shared)
  ==
++  test-the-catalog-lists-the-guide-once-for-a-marked-request
  ;:  weld
      (expect-eq !>(1) !>((occurrences guide-line (sent base notes [%private proxy]))))
      (expect-eq !>(1) !>((occurrences '- notes: Taking notes.\0a' (sent base notes [%private proxy]))))
      (expect-eq !>(0) !>((occurrences guide-line (sent base notes %none))))
      ::  A request whose catalog would be empty gets one with the guide.
      (expect-eq !>(1) !>((occurrences guide-line (sent base ~ [%private proxy]))))
      (expect-eq !>(0) !>((occurrences 'library of skills' (sent base ~ %none))))
  ==
++  test-a-visible-skill-of-the-guide-s-name-is-listed-instead
  =/  own  (~(put by notes) name:tg ['My own guide.' 'Mine.'])
  =/  body  (sent base own [%private proxy])
  ;:  weld
      (expect-eq !>(0) !>((occurrences guide-line body)))
      (expect-eq !>(1) !>((occurrences '- tlon-product-guide: My own guide.\0a' body)))
  ==
++  test-an-installed-browser-skill-keeps-its-catalog-entry
  =/  own  (my ~[['kernel-browser' ['My browser instructions.' 'Mine.']]])
  =/  v=view:h  base
  =.  tools.config.v  ~[%skills [%mcp 'kernel-browser']]
  %+  expect-eq  !>(1)
  !>((occurrences '- kernel-browser: My browser instructions.\0a' (sent v own [%private proxy])))
++  test-the-estimate-counts-the-paragraph-and-the-catalog-entry
  ;:  weld
      %+  expect-eq
        !>((met 3 (en:json:html (sent base ~ [%private proxy]))))
      !>((encoded-bytes:hp base %turn ~ ~ [%private proxy]))
      %+  expect-eq
        !>((met 3 (en:json:html (sent base ~ %none))))
      !>((encoded-bytes:hp base %turn ~ ~ %none))
      %-  expect
      !>  %+  gth  (encoded-bytes:hp base %turn ~ ~ [%private proxy])
          (add (met 3 (tlon-paragraph:hp &)) (encoded-bytes:hp base %turn ~ ~ %none))
      (expect !>((gth (est-tokens:hp base ~ ~ ~ [%private proxy]) (est-tokens:hp base ~ ~ ~ %none))))
      ::  The shared form is counted as the one sent.
      %+  expect-eq
        !>((met 3 (en:json:html (sent base ~ [%shared proxy]))))
      !>((encoded-bytes:hp base %turn ~ ~ [%shared proxy]))
      %-  expect
      !>  .=  (sub (encoded-bytes:hp base %turn ~ ~ [%private proxy]) (encoded-bytes:hp base %turn ~ ~ [%shared proxy]))
          (sub (met 3 (tlon-paragraph:hp &)) (met 3 (tlon-paragraph:hp |)))
      %+  expect-eq
        !>((div (add 3 (encoded-bytes:hp base %turn ~ ~ [%shared proxy])) 4))
      !>((estimate:hp base %turn ~ ~ [%shared proxy]))
  ==
::  +base granted .tools
::
++  granted
  |=  tools=(list tool-grant:h)
  ^-  view:h
  =/  v=view:h  base
  v(tools.config tools)
++  inspector-line
  '- document-inspector: Read before reading a large or binary document (PDF, Office, ZIP) by URL.\0a'
++  test-the-document-inspector-is-listed-with-its-server-or-this-ship-s-proxy
  =/  count
    |=  tools=(list tool-grant:h)
    (occurrences inspector-line (sent (granted tools) ~ [%private proxy]))
  ;:  weld
      (expect-eq !>(1) !>((count ~[%skills [%mcp 'doc-inspector']])))
      (expect-eq !>(1) !>((count ~[%skills [%mcp proxy]])))
      (expect-eq !>(0) !>((count ~[%skills])))
      (expect-eq !>(0) !>((count ~[%skills [%mcp '~nec-mcp']])))
      (expect-eq !>(0) !>((occurrences inspector-line (sent (granted ~[%skills [%mcp proxy]]) ~ %none))))
  ==
++  test-a-saved-document-inspector-skill-is-listed-instead
  =/  own  (my ~[['document-inspector' ['My inspector.' 'Mine.']]])
  =/  body  (sent (granted ~[%skills [%mcp proxy]]) own [%private proxy])
  ;:  weld
      (expect-eq !>(1) !>((occurrences '- document-inspector: ' body)))
      (expect-eq !>(1) !>((occurrences '- document-inspector: My inspector.\0a' body)))
  ==
++  test-the-estimate-counts-the-document-inspector-entry
  =/  v=view:h  (granted ~[%skills [%mcp proxy]])
  %+  expect-eq
    !>((met 3 (en:json:html (sent v ~ [%private proxy]))))
  !>((encoded-bytes:hp v %turn ~ ~ [%private proxy]))
::  A catalog that only the guide fills takes the places a catalog has: on
::  Anthropic's route the system mark moves to it, and on the Responses
::  route it is a developer message.
::
++  test-a-catalog-of-only-the-guide-is-marked-and-sent-as-any-other
  =/  v=view:h  base
  =/  native  v(url.config 'https://api.anthropic.com/v1/messages', model.config 'claude-sonnet-4-6')
  =/  blocks  (listed (sent native ~ [%private proxy]) 'system')
  =/  responses  v(url.config 'https://api.openai.com/v1/responses', model.config 'gpt-6-luna')
  =/  input  (listed (sent responses ~ [%private proxy]) 'input')
  ?>  ?=(^ input)
  ;:  weld
      (expect-eq !>(2) !>((lent blocks)))
      %+  expect-eq  !>(~[| &])
      !>((turn blocks |=(block=json ?=(^ (get:w block 'cache_control')))))
      (expect-eq !>('developer') !>((str:w i.input 'role')))
      (expect-eq !>(1) !>((occurrences guide-line i.input)))
  ==
::  +read: read_skill .name through the effects door, with a desk in which
::  every file exists and holds the path it was read at, so any read shows
::  in the result. A path through a directory named missing has no file.
::
++  read
  |=  [name=@t skills=(map @t skill:h) guide=?]
  (read-with name skills ~[%skills] guide)
++  read-with
  |=  [name=@t skills=(map @t skill:h) tools=(list tool-grant:h) guide=?]
  ^-  @t
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod, now t0, byk [~zod %harness [%da t0]])
  =/  run  ~(. effects [bowl ~])
  =/  args  (en:json:html (pairs:enjs:format ~[['name' %s name]]))
  =/  attempt  |.((run-tool:run ['call' 'read_skill' args] skills tools guide))
  =/  out
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  at  ;;(path raw)
    ?:  (lien at |=(part=@ta =(%missing part)))  ``|
    ?:  ?=([%cu *] at)  ``&
    ```wain`~[(crip (spud at))]
  ?>  ?=(%0 -.out)
  body:;;([%tool-completed id=@t name=@t body=@t] product.out)
++  read-at
  |=  file=path
  ^-  @t
  (crip (spud (weld /cq/(scot %p ~zod)/harness/(scot %da t0) (weld root:tg file))))
++  missing
  |=  name=@t
  (cat 3 'error: no such skill: ' name)
::
++  test-read-skill-reads-the-guide-and-its-files-from-this-desk
  ;:  weld
      (expect-eq !>((read-at /skill/txt)) !>((read name:tg ~ &)))
      %+  expect-eq  !>((read-at /references/index/txt))
      !>((read 'tlon-product-guide/references/index.md' ~ &))
      %+  expect-eq  !>((read-at /product/privacy-and-hosting/txt))
      !>((read 'tlon-product-guide/product/privacy-and-hosting.md' ~ &))
  ==
++  test-a-visible-skill-of-the-guide-s-name-is-read-instead
  =/  own  (my ~[[name:tg ['My own guide.' 'Mine.']]])
  (expect-eq !>('Mine.') !>((read name:tg own &)))
++  test-read-skill-reads-no-file-outside-the-guide
  =/  names=(list @t)
    :~  'notes'
        '../app/harness.md'
        'tlon-product-guide/../app/harness.md'
        'tlon-product-guide//app/harness.md'
        'tlon-product-guide/References/index.md'
        'tlon-product-guide/references/index.txt'
        'tlon-product-guide/references/index'
        'tlon-product-guide/'
        'tlon-product-guide/.md'
        'tlon-product-guide/references/missing.md'
    ==
  %+  expect-eq
    !>((turn names missing))
  !>((turn names |=(name=@t (read name ~ &))))
++  test-read-skill-reads-the-desk-only-when-the-turn-may
  (expect-eq !>((missing name:tg)) !>((read name:tg ~ |)))
::  The document inspector skill is read from the desk on a guide turn
::  granted its server or this ship's proxy; a saved skill is read instead.
::
++  test-read-skill-reads-the-document-inspector-only-when-granted
  =/  name  'document-inspector'
  =/  file  (crip (spud /cq/(scot %p ~zod)/harness/(scot %da t0)/skills/[name]/txt))
  =/  own  (my ~[[name ['My inspector.' 'Mine.']]])
  ;:  weld
      (expect-eq !>(file) !>((read-with name ~ ~[%skills [%mcp 'doc-inspector']] &)))
      (expect-eq !>(file) !>((read-with name ~ ~[%skills [%mcp proxy]] &)))
      (expect-eq !>((missing name)) !>((read-with name ~ ~[%skills] &)))
      (expect-eq !>((missing name)) !>((read-with name ~ ~[%skills [%mcp '~nec-mcp']] &)))
      (expect-eq !>((missing name)) !>((read-with name ~ ~[%skills [%mcp proxy]] |)))
      (expect-eq !>('Mine.') !>((read-with name own ~[%skills [%mcp 'doc-inspector']] &)))
  ==
::  The guide's page on the bot, read from the desk, ends with the commands
::  this bot has: the text /help prints and the owner's approval commands.
::
++  bot-page  'tlon-product-guide/product/tlonbot.md'
++  commands  bot-commands:~(. effects [*bowl:gall ~])
++  test-the-page-on-the-bot-ends-with-this-bot-s-commands
  =/  read-page  (read bot-page ~ &)
  =/  file  (read-at /product/tlonbot/txt)
  =/  start  (met 3 file)
  ;:  weld
      (expect-eq !>(file) !>((end [3 start] read-page)))
      (expect-eq !>((rap 3 ~[file '\0a' commands])) !>(read-page))
      (expect !>((find-sub:ht help:command read-page)))
      (expect !>((find-sub:ht '/revoke <ship> [place] — ' read-page)))
      (expect !>((find-sub:ht '/pending — ' read-page)))
  ==
++  test-another-page-of-the-guide-is-read-as-it-is
  %+  expect-eq  !>((read-at /product/privacy-and-hosting/txt))
  !>((read 'tlon-product-guide/product/privacy-and-hosting.md' ~ &))
::  A visible skill named for the page itself is read instead, with nothing
::  added; one named for the guide alone leaves the page to the desk.
::
++  test-a-visible-skill-of-the-page-s-name-is-read-without-the-commands
  =/  page  (my ~[[bot-page ['My own page.' 'Mine.']]])
  =/  entry  (my ~[[name:tg ['My own guide.' 'Mine.']]])
  ;:  weld
      (expect-eq !>('Mine.') !>((read bot-page page &)))
      %+  expect-eq
        !>((rap 3 ~[(read-at /product/tlonbot/txt) '\0a' commands]))
      !>((read bot-page entry &))
  ==
--
